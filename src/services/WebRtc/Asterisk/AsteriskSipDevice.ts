import {
  UserAgent,
  Registerer,
  RegistererState,
  TransportState,
  Inviter,
  Invitation,
  Session,
  SessionState,
  URI,
} from "sip.js";
import { AsteriskWsAudioClient } from "./AsteriskWsAudioClient";

export interface AsteriskSipConfig {
  wssUrl: string;
  domain: string;
  extension: string;
  password?: string;
  displayName?: string;
  iceServers?: RTCIceServer[];
  audioBridgeUrl?: string;
  authToken?: string;
  tenantId?: string;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

function normalizePhoneDigits(raw: string): string {
  const digits = String(raw || "").replace(/[^\d]/g, "");
  if (digits.startsWith("57") && digits.length === 12) {
    return digits.substring(2);
  }
  return digits;
}

export interface AsteriskCallSession {
  callSid: string;
  direction: "outbound-client" | "inbound-client";
  from: string;
  to: string;
  disconnect: () => Promise<void>;
  mute: (isMuted: boolean) => void;
  sendDigits: (tones: string) => void;
  on: (event: "accept" | "disconnect" | "ringing" | "cancel" | "reject" | "error" | string, listener: (...args: any[]) => void) => void;
  off: (event: "accept" | "disconnect" | "ringing" | "cancel" | "reject" | "error" | string, listener: (...args: any[]) => void) => void;
  parameters: Record<string, string>;
}

export interface AsteriskIncomingCall {
  callSid: string;
  from: string;
  to: string;
  accept: () => Promise<AsteriskCallSession>;
  reject: () => Promise<void>;
  disconnect?: () => Promise<void>;
  mute?: (isMuted: boolean) => void;
  parameters: Record<string, string>;
  on: (event: "accept" | "disconnect" | "ringing" | "cancel" | "reject" | "error" | string, listener: (...args: any[]) => void) => void;
  off: (event: "accept" | "disconnect" | "ringing" | "cancel" | "reject" | "error" | string, listener: (...args: any[]) => void) => void;
}

type EventListener = (...args: any[]) => void;

export class AsteriskSipDevice {
  private config: AsteriskSipConfig;
  private wsAudioClient: AsteriskWsAudioClient | null = null;
  private userAgent: UserAgent | null = null;
  private registerer: Registerer | null = null;
  private currentSession: Session | null = null;
  private remoteAudioElement: HTMLAudioElement | null = null;
  private listeners: Map<string, Set<EventListener>> = new Map();
  private pendingAutoAnswer: { expectedCallerDigits: string; expiresAtMs: number } | null = null;
  public isRegistered = false;
  public isPausedByState = false;

  constructor(config: AsteriskSipConfig) {
    this.config = { ...config };
    if (this.config.audioBridgeUrl) {
      this.wsAudioClient = new AsteriskWsAudioClient(this.config);
      this.wireWsAudioClientEvents(this.wsAudioClient);
    } else {
      this.ensureAudioElement();
    }
  }

  private wireWsAudioClientEvents(client: AsteriskWsAudioClient): void {
    client.on("registered", () => {
      this.isRegistered = true;
      this.isPausedByState = false;
      this.emit("registered");
    });
    client.on("unregistered", () => {
      this.isRegistered = false;
      this.emit("unregistered");
    });
    client.on("paused", () => {
      this.isRegistered = false;
      this.isPausedByState = true;
      this.emit("paused");
    });
    client.on("incoming", (incoming: AsteriskIncomingCall) => {
      this.emit("incoming", incoming);
    });
    client.on("outbound_leg_bridged", (session: AsteriskCallSession) => {
      this.emit("outbound_leg_bridged", session);
    });
    client.on("error", (err: any) => {
      this.emit("error", err);
    });
  }

  public get identity(): string {
    return this.config.extension;
  }

  private ensureAudioElement(): HTMLAudioElement {
    if (typeof document === "undefined") return null as any;

    let audio = document.getElementById("asterisk-remote-audio") as HTMLAudioElement | null;
    if (!audio) {
      audio = document.createElement("audio");
      audio.id = "asterisk-remote-audio";
      document.body.appendChild(audio);
    }
    audio.autoplay = true;
    audio.muted = false;
    audio.volume = 1.0;
    audio.setAttribute("playsinline", "true");
    // CRUCIAL: Do NOT use display: none; in Chromium it silences/suspends WebRTC audio rendering.
    audio.style.position = "fixed";
    audio.style.bottom = "-9999px";
    audio.style.right = "-9999px";
    audio.style.width = "1px";
    audio.style.height = "1px";
    audio.style.opacity = "0.01";
    audio.style.pointerEvents = "none";
    audio.style.display = "block";

    this.remoteAudioElement = audio;
    return audio;
  }

  public on(
    event: "registered" | "unregistered" | "paused" | "incoming" | "outbound_leg_bridged" | "error",
    listener: EventListener
  ): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(listener);
  }

  public off(event: string, listener: EventListener): void {
    this.listeners.get(event)?.delete(listener);
  }

  private emit(event: string, ...args: any[]): void {
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.forEach((fn) => {
        try {
          fn(...args);
        } catch (e) {
          console.error(`[AsteriskSipDevice] Error en listener de '${event}':`, e);
        }
      });
    }
  }

  public async register(): Promise<void> {
    if (this.wsAudioClient) {
      this.isPausedByState = false;
      await this.wsAudioClient.register();
      this.isRegistered = this.wsAudioClient.isRegistered;
      return;
    }

    const domain = this.config.domain || "mch.lab.nethexa.com";
    const extension = this.config.extension || "200";
    const password = this.config.password || "";
    const websocket = this.config.wssUrl || "wss://mch.lab.nethexa.com/ws";

    // Request microphone permission first
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        stream.getTracks().forEach((track) => track.stop());
      } catch (e) {
        console.warn("[AsteriskSipDevice] Advertencia de permiso de micrófono:", e);
      }
    }

    const uri = UserAgent.makeURI(`sip:${extension}@${domain}`);
    if (!uri) {
      throw new Error(`URI SIP inválido: sip:${extension}@${domain}`);
    }

    const iceServers =
      this.config.iceServers && this.config.iceServers.length > 0
        ? this.config.iceServers
        : DEFAULT_ICE_SERVERS;

    this.isPausedByState = false;
    this.userAgent = new UserAgent({
      uri,
      authorizationUsername: extension,
      authorizationPassword: password,
      reconnectionAttempts: 10,
      reconnectionDelay: 2,
      transportOptions: {
        server: websocket,
        keepAliveInterval: 25,
      },
      sessionDescriptionHandlerFactoryOptions: {
        peerConnectionConfiguration: {
          iceServers,
        },
      },
      delegate: {
        onInvite: (invitation: Invitation) => {
          this.handleIncomingInvitation(invitation);
        },
      },
    });

    this.userAgent.transport.stateChange.addListener((tState: TransportState) => {
      if (tState === TransportState.Disconnected) {
        this.isRegistered = false;
        if (!this.isPausedByState) {
          this.emit("unregistered");
        }
      } else if (tState === TransportState.Connected) {
        if (!this.isPausedByState && !this.isRegistered && this.registerer) {
          void this.sendRegisterAndAwait().catch((err) => {
            console.warn("[AsteriskSipDevice] Error re-registrando tras reconexión WebSocket:", err);
          });
        }
      }
    });

    this.registerer = new Registerer(this.userAgent);
    this.registerer.stateChange.addListener((state: RegistererState) => {
      if (state === RegistererState.Registered) {
        this.isRegistered = true;
        this.emit("registered");
      } else if (state === RegistererState.Unregistered || state === RegistererState.Terminated) {
        this.isRegistered = false;
        this.emit("unregistered");
      }
    });

    await this.userAgent.start();
    await this.sendRegisterAndAwait();
  }

  private async sendRegisterAndAwait(timeoutMs = 10000): Promise<void> {
    if (!this.userAgent || !this.registerer) {
      throw new Error("Registerer SIP no inicializado.");
    }
    if (!this.userAgent.isConnected()) {
      await this.userAgent.reconnect();
    }
    if (this.isRegistered && this.userAgent.isConnected()) {
      return;
    }

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        fn();
      };

      const timer = setTimeout(() => {
        finish(() =>
          reject(new Error(`Tiempo de espera agotado registrando la extensión ${this.config.extension} en Asterisk.`))
        );
      }, timeoutMs);

      this.registerer!
        .register({
          requestDelegate: {
            onAccept: () => {
              this.isRegistered = true;
              finish(resolve);
            },
            onReject: (response) => {
              const code = response?.message?.statusCode ?? 0;
              const reason = response?.message?.reasonPhrase ?? "Rejected";
              finish(() =>
                reject(new Error(`Registro SIP rechazado para extensión ${this.config.extension}: ${code} ${reason}`))
              );
            },
          },
        })
        .catch((err) => {
          finish(() => reject(err));
        });
    });
  }

  public async unregister(): Promise<void> {
    if (this.wsAudioClient) {
      await this.wsAudioClient.unregister();
      this.isRegistered = false;
      this.isPausedByState = false;
      return;
    }

    if (this.currentSession) {
      await this.hangupCurrentSession();
    }
    if (this.registerer) {
      try {
        await this.registerer.unregister();
      } catch {}
    }
    if (this.userAgent) {
      try {
        await this.userAgent.stop();
      } catch {}
    }
    this.userAgent = null;
    this.registerer = null;
    this.isRegistered = false;
    this.isPausedByState = false;
    this.pendingAutoAnswer = null;
    this.emit("unregistered");
  }

  public disconnectAll(): void {
    if (this.wsAudioClient) {
      this.wsAudioClient.disconnectAll();
      return;
    }
    void this.hangupCurrentSession();
  }

  public destroy(): void {
    if (this.wsAudioClient) {
      this.wsAudioClient.destroy();
      return;
    }
    void this.unregister();
  }

  public async setQueueAvailability(shouldBeRegistered: boolean): Promise<void> {
    if (this.wsAudioClient) {
      await this.wsAudioClient.setQueueAvailability(shouldBeRegistered);
      this.isRegistered = this.wsAudioClient.isRegistered;
      this.isPausedByState = this.wsAudioClient.isPausedByState;
      return;
    }

    if (!shouldBeRegistered) {
      if (this.currentSession) {
        return;
      }
      this.isPausedByState = true;
      if (this.registerer && this.isRegistered) {
        try {
          await this.registerer.unregister();
          this.isRegistered = false;
          this.emit("paused");
        } catch (e) {
          console.warn("[AsteriskSipDevice] Error al pausar registro SIP:", e);
        }
      }
      return;
    }

    this.isPausedByState = false;
    if (!this.userAgent) {
      await this.register();
      return;
    }
    if (!this.userAgent.isConnected()) {
      this.isRegistered = false;
      await this.userAgent.reconnect();
    }
    if (!this.isRegistered && this.registerer) {
      await this.sendRegisterAndAwait();
    }
  }

  public prepareOutboundAutoAnswer(expectedDestination: string, windowMs = 15000): void {
    if (this.wsAudioClient) {
      this.wsAudioClient.prepareOutboundAutoAnswer(expectedDestination, windowMs);
      return;
    }

    const audio = this.ensureAudioElement();
    if (audio) {
      audio.play().catch(() => {});
    }
    const cleanDigits = normalizePhoneDigits(expectedDestination);
    this.pendingAutoAnswer = {
      expectedCallerDigits: cleanDigits,
      expiresAtMs: Date.now() + windowMs,
    };
  }

  public clearOutboundAutoAnswer(): void {
    if (this.wsAudioClient) {
      this.wsAudioClient.clearOutboundAutoAnswer();
      return;
    }
    this.pendingAutoAnswer = null;
  }

  private shouldAutoAnswerOutboundLeg(fromNumber: string): boolean {
    if (!this.pendingAutoAnswer) {
      return false;
    }
    if (Date.now() > this.pendingAutoAnswer.expiresAtMs) {
      this.pendingAutoAnswer = null;
      return false;
    }
    if (this.currentSession) {
      return false;
    }

    const expected = this.pendingAutoAnswer.expectedCallerDigits;
    const incomingDigits = normalizePhoneDigits(fromNumber);
    if (!expected || !incomingDigits) {
      return false;
    }

    if (expected === incomingDigits) {
      return true;
    }

    const suffixLen = Math.min(7, expected.length, incomingDigits.length);
    return (
      suffixLen >= 7 &&
      expected.slice(-suffixLen) === incomingDigits.slice(-suffixLen)
    );
  }

  public async connect(options: { to?: string; callerId?: string; tenantId?: string; params?: Record<string, string> }): Promise<AsteriskCallSession> {
    if (this.wsAudioClient) {
      return await this.wsAudioClient.connect(options);
    }

    if (!this.userAgent || !this.isRegistered) {
      throw new Error("El cliente WebRTC no está conectado o registrado en Asterisk.");
    }

    // Pre-unlock audio playback within the user click gesture
    const audio = this.ensureAudioElement();
    if (audio) {
      audio.play().catch(() => {});
    }

    const rawTo = options.to || options.params?.to || "";
    let destination = rawTo.replace(/[^\d]/g, "");
    if (destination.startsWith("57") && destination.length === 12) {
      destination = destination.substring(2);
    }

    const domain = this.config.domain || "mch.lab.nethexa.com";
    const target = UserAgent.makeURI(`sip:${destination}@${domain}`);
    if (!target) {
      throw new Error(`Destino SIP inválido: sip:${destination}@${domain}`);
    }

    const sessionOptions = {
      sessionDescriptionHandlerOptions: {
        constraints: { audio: true, video: false },
      },
    };

    const inviter = new Inviter(this.userAgent, target, sessionOptions);
    this.currentSession = inviter;

    const callSid = `sip-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const sessionWrapper = this.createSessionWrapper(inviter, "outbound-client", this.config.extension, destination, callSid);

    await inviter.invite(sessionOptions);
    return sessionWrapper;
  }

  private handleIncomingInvitation(invitation: Invitation): void {
    const fromNumber = invitation.remoteIdentity.uri.user || invitation.remoteIdentity.displayName || "Desconocido";
    const rawToUser = invitation.localIdentity.uri.user || "";
    const toNumber = /^\d+$/.test(rawToUser)
      ? rawToUser
      : (this.config.extension || rawToUser);
    const callSid = invitation.request.callId || `sip-in-${Date.now()}`;

    if (this.shouldAutoAnswerOutboundLeg(fromNumber)) {
      this.pendingAutoAnswer = null;
      this.currentSession = invitation;
      const bridgedWrapper = this.createSessionWrapper(
        invitation,
        "outbound-client",
        this.config.extension,
        fromNumber,
        callSid
      );
      this.ensureAudioElement();
      invitation
        .accept({
          sessionDescriptionHandlerOptions: {
            constraints: { audio: true, video: false },
          },
        })
        .then(() => {
          this.emit("outbound_leg_bridged", bridgedWrapper);
        })
        .catch((err) => {
          console.error("[AsteriskSipDevice] Error auto-aceptando pata AgentFirst:", err);
          this.emit("error", err);
        });
      return;
    }

    if (!this.currentSession) {
      this.currentSession = invitation;
    }
    const wrapper = this.createSessionWrapper(invitation, "inbound-client", fromNumber, toNumber, callSid);

    const incoming: AsteriskIncomingCall = {
      callSid,
      from: fromNumber,
      to: toNumber,
      parameters: {
        CallSid: callSid,
        From: fromNumber,
        To: toNumber,
      },
      on: (event: string, listener: (...args: any[]) => void) => {
        wrapper.on(event, listener);
      },
      off: (event: string, listener: (...args: any[]) => void) => {
        wrapper.off(event, listener);
      },
      disconnect: async () => {
        await wrapper.disconnect();
      },
      mute: (isMuted: boolean) => {
        wrapper.mute(isMuted);
      },
      accept: async () => {
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            "El navegador bloqueó el micrófono (contexto HTTP no seguro). Abre SIGC por HTTPS o localhost."
          );
        }
        this.ensureAudioElement();
        await invitation.accept({
          sessionDescriptionHandlerOptions: {
            constraints: { audio: true, video: false },
          },
        });
        return wrapper;
      },
      reject: async () => {
        (wrapper as any).__markRejectedByLocal?.();
        try {
          await invitation.reject();
        } catch {}
      },
    };

    this.emit("incoming", incoming);
  }

  private createSessionWrapper(
    session: Session,
    direction: "outbound-client" | "inbound-client",
    from: string,
    to: string,
    callSid: string
  ): AsteriskCallSession {
    const sessionListeners = new Map<string, Set<EventListener>>();

    const emitSession = (event: string, ...args: any[]) => {
      sessionListeners.get(event)?.forEach((fn) => {
        try {
          fn(...args);
        } catch (e) {
          console.error(`[AsteriskCallSession] Error en listener de '${event}':`, e);
        }
      });
    };

    const wrapper: AsteriskCallSession = {
      callSid,
      direction,
      from,
      to,
      parameters: {
        CallSid: callSid,
        From: from,
        To: to,
      },
      on: (event, listener) => {
        if (!sessionListeners.has(event)) sessionListeners.set(event, new Set());
        sessionListeners.get(event)!.add(listener);
      },
      off: (event, listener) => {
        sessionListeners.get(event)?.delete(listener);
      },
      disconnect: async () => {
        await this.hangupCurrentSession();
      },
      mute: (isMuted: boolean) => {
        const sdh = session.sessionDescriptionHandler as any;
        const pc: RTCPeerConnection = sdh?.peerConnection;
        if (pc) {
          pc.getSenders().forEach((sender) => {
            if (sender.track && sender.track.kind === "audio") {
              sender.track.enabled = !isMuted;
            }
          });
        }
      },
      sendDigits: (tones: string) => {
        (session as any).dtmf?.(tones);
      },
    };

    const monitorPeerConnection = () => {
      try {
        const sdh = session.sessionDescriptionHandler as any;
        const pc: RTCPeerConnection = sdh?.peerConnection;
        if (!pc) return;

        // Monitor RTCPeerConnection tracks
        pc.addEventListener("track", (event: RTCTrackEvent) => {
          console.log("[AsteriskSipDevice] Evento 'track' recibido en RTCPeerConnection:", event.track.kind, event.track.id);
          if (event.track.kind === "audio") {
            const audio = this.ensureAudioElement();
            if (audio) {
              if (event.streams && event.streams[0]) {
                audio.srcObject = event.streams[0];
              } else {
                audio.srcObject = new MediaStream([event.track]);
              }
              audio.play().catch((err) => console.warn("[AsteriskSipDevice] Error en play() al recibir track:", err));
            }

            event.track.addEventListener("unmute", () => {
              console.log("[AsteriskSipDevice] Track de audio remoto desmuteado (flujo RTP activo)");
              audio?.play().catch(() => {});
            });
          }
        });

        // Monitor ICE connection status
        pc.addEventListener("iceconnectionstatechange", () => {
          console.log(`[AsteriskSipDevice] WebRTC ICE State: ${pc.iceConnectionState}`);
          if (pc.iceConnectionState === "failed" || pc.iceConnectionState === "disconnected") {
            console.warn(`[AsteriskSipDevice] WebRTC ICE ${pc.iceConnectionState}. Verifica si la VPN Nethexa está activa.`);
          }
        });

        pc.addEventListener("connectionstatechange", () => {
          console.log(`[AsteriskSipDevice] WebRTC PeerConnection State: ${pc.connectionState}`);
        });
      } catch (err) {
        console.warn("[AsteriskSipDevice] Error configurando monitoreo de PeerConnection:", err);
      }
    };

    let wasEstablished = false;
    let wasRejectedByLocal = false;
    (wrapper as any).__markRejectedByLocal = () => {
      wasRejectedByLocal = true;
    };

    session.stateChange.addListener((state: SessionState) => {
      console.log(`[AsteriskSipDevice] Estado de sesión SIP: ${state}`);
      if (state === SessionState.Establishing) {
        monitorPeerConnection();
        emitSession("ringing", wrapper);
      } else if (state === SessionState.Established) {
        wasEstablished = true;
        monitorPeerConnection();
        this.attachRemoteAudio(session);
        emitSession("accept", wrapper);
      } else if (state === SessionState.Terminated) {
        this.detachRemoteAudio();
        if (this.currentSession === session) {
          this.currentSession = null;
        }
        if (!wasEstablished && direction === "inbound-client") {
          emitSession(wasRejectedByLocal ? "reject" : "cancel", wrapper);
        } else {
          emitSession("disconnect", wrapper);
        }
      }
    });

    return wrapper;
  }

  private attachRemoteAudio(session: Session): void {
    try {
      const sdh = session.sessionDescriptionHandler as any;
      const pc: RTCPeerConnection = sdh?.peerConnection;
      const audio = this.ensureAudioElement();
      if (!audio) return;

      const playAudio = () => {
        audio.play().then(() => {
          console.log("[AsteriskSipDevice] Reproductor de audio remoto activo.");
        }).catch((e) => {
          console.warn("[AsteriskSipDevice] Autoplay de audio diferido por el navegador:", e);
        });
      };

      // 1. Prioritize sdh.remoteMediaStream maintained by SIP.js
      if (sdh?.remoteMediaStream && sdh.remoteMediaStream.getAudioTracks().length > 0) {
        console.log("[AsteriskSipDevice] Adjuntando sdh.remoteMediaStream con", sdh.remoteMediaStream.getAudioTracks().length, "pistas de audio");
        audio.srcObject = sdh.remoteMediaStream;
        playAudio();
        return;
      }

      // 2. Fallback: collect receivers from peerConnection
      if (pc) {
        const stream = new MediaStream();
        pc.getReceivers().forEach((receiver) => {
          if (receiver.track && receiver.track.kind === "audio") {
            stream.addTrack(receiver.track);
          }
        });

        if (stream.getAudioTracks().length > 0) {
          console.log("[AsteriskSipDevice] Adjuntando stream desde pc.getReceivers():", stream.getAudioTracks().length, "pistas");
          audio.srcObject = stream;
          playAudio();
        } else {
          console.log("[AsteriskSipDevice] Aún no hay pistas en receivers; se activarán vía evento 'track'.");
        }
      }
    } catch (e) {
      console.error("[AsteriskSipDevice] Error adjuntando audio remoto:", e);
    }
  }

  private detachRemoteAudio(): void {
    if (this.remoteAudioElement) {
      try {
        this.remoteAudioElement.pause();
        this.remoteAudioElement.srcObject = null;
      } catch {}
    }
  }

  private async hangupCurrentSession(): Promise<void> {
    if (!this.currentSession) return;
    const session = this.currentSession;
    this.currentSession = null;

    try {
      if (session.state === SessionState.Initial || session.state === SessionState.Establishing) {
        if (session instanceof Inviter) {
          await session.cancel();
        } else if (session instanceof Invitation) {
          await session.reject();
        }
      } else if (session.state === SessionState.Established) {
        await session.bye();
      }
    } catch (e) {
      console.warn("[AsteriskSipDevice] Error al colgar sesión:", e);
    } finally {
      this.detachRemoteAudio();
    }
  }
}
