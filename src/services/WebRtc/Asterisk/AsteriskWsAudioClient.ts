import type {
  AsteriskCallSession,
  AsteriskIncomingCall,
  AsteriskSipConfig,
} from "./AsteriskSipDevice";

type EventListener = (...args: any[]) => void;

const TARGET_SAMPLE_RATE = 8000;
const FRAME_SAMPLES = 160; // 20 ms @ 8 kHz

function normalizePhoneDigits(raw: string): string {
  const digits = String(raw || "").replace(/[^\d]/g, "");
  if (digits.startsWith("57") && digits.length === 12) {
    return digits.substring(2);
  }
  return digits;
}

// Inline AudioWorklet processor: downsamples mic -> 8 kHz PCMU & plays 8 kHz PCMU -> speaker
const WORKLET_PROCESSOR_CODE = `
class SigcPcmBridgeProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetRate = 8000;
    this.frameSize = 160;
    this.inResamplePos = 0;
    this.inAccum = new Uint8Array(160);
    this.inAccumLen = 0;
    this.isMuted = false;

    // Ring buffer for incoming 8kHz Float32 samples (max ~240ms = 1920 samples)
    this.ringCap = 2400;
    this.ring = new Float32Array(this.ringCap);
    this.ringRead = 0;
    this.ringWrite = 0;
    this.ringCount = 0;
    this.outPhase = 0;
    this.lastSample = 0;
    this.currSample = 0;

    this.port.onmessage = (e) => {
      const data = e.data;
      if (!data) return;
      if (data.type === 'mute') {
        this.isMuted = !!data.muted;
        return;
      }
      if (data.type === 'clear') {
        this.ringRead = 0;
        this.ringWrite = 0;
        this.ringCount = 0;
        return;
      }
      if (data.type === 'rx' && data.bytes) {
        const u8 = data.bytes;
        // If buffer grows beyond ~140ms (1120 samples), drop oldest to keep latency low
        const maxLag = 1120;
        if (this.ringCount + u8.length > maxLag) {
          const drop = (this.ringCount + u8.length) - 480; // keep ~60ms
          if (drop > 0 && drop <= this.ringCount) {
            this.ringRead = (this.ringRead + drop) % this.ringCap;
            this.ringCount -= drop;
          }
        }
        for (let i = 0; i < u8.length; i++) {
          if (this.ringCount >= this.ringCap) break;
          this.ring[this.ringWrite] = this.muLawDecode(u8[i]);
          this.ringWrite = (this.ringWrite + 1) % this.ringCap;
          this.ringCount++;
        }
      }
    };
  }

  muLawDecode(uVal) {
    uVal = (~uVal) & 0xff;
    let t = ((uVal & 0x0f) << 3) + 0x84;
    t <<= (uVal & 0x70) >> 4;
    const pcm = (uVal & 0x80) !== 0 ? (0x84 - t) : (t - 0x84);
    return pcm / 32768.0;
  }

  muLawEncode(sample) {
    let pcm = Math.max(-1, Math.min(1, sample)) * 32767;
    pcm = pcm | 0;
    const bias = 0x84;
    const clip = 32635;
    let sign = (pcm >> 8) & 0x80;
    if (sign !== 0) pcm = -pcm;
    if (pcm > clip) pcm = clip;
    pcm += bias;
    let exp = 7;
    for (let mask = 0x4000; (pcm & mask) === 0 && exp > 0; exp--, mask >>= 1) {}
    const mant = (pcm >> (exp + 3)) & 0x0f;
    return (~(sign | (exp << 4) | mant)) & 0xff;
  }

  process(inputs, outputs) {
    const ratio = sampleRate / this.targetRate;

    // 1. Capture mic -> downsample to 8kHz -> 160-byte PCMU frames
    const input = inputs[0] && inputs[0][0];
    if (input && input.length > 0) {
      let pos = this.inResamplePos;
      while (pos < input.length) {
        const idx = Math.floor(pos);
        const s = this.isMuted ? 0 : input[idx];
        this.inAccum[this.inAccumLen++] = this.muLawEncode(s);
        if (this.inAccumLen >= this.frameSize) {
          const outFrame = this.inAccum.slice(0, this.frameSize);
          this.port.postMessage({ type: 'tx', bytes: outFrame }, [outFrame.buffer]);
          this.inAccumLen = 0;
        }
        pos += ratio;
      }
      this.inResamplePos = pos - input.length;
    }

    // 2. Play 8kHz ring buffer -> upsample to AudioContext sampleRate
    const output = outputs[0] && outputs[0][0];
    if (output && output.length > 0) {
      const step = this.targetRate / sampleRate;
      for (let i = 0; i < output.length; i++) {
        this.outPhase += step;
        while (this.outPhase >= 1.0) {
          this.outPhase -= 1.0;
          this.lastSample = this.currSample;
          if (this.ringCount > 0) {
            this.currSample = this.ring[this.ringRead];
            this.ringRead = (this.ringRead + 1) % this.ringCap;
            this.ringCount--;
          } else {
            this.currSample = 0;
          }
        }
        output[i] = this.lastSample + (this.currSample - this.lastSample) * this.outPhase;
      }
    }

    return true;
  }
}

registerProcessor('sigc-pcm-bridge-processor', SigcPcmBridgeProcessor);
`;

interface ActiveSessionHandle {
  callSid: string;
  direction: "outbound-client" | "inbound-client";
  from: string;
  to: string;
  wrapper: AsteriskCallSession;
  emitSession: (event: string, ...args: any[]) => void;
  disconnected: boolean;
}

export class AsteriskWsAudioClient {
  private config: AsteriskSipConfig;
  private ws: WebSocket | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private destroyed = false;

  private listeners: Map<string, Set<EventListener>> = new Map();
  private pendingAutoAnswer: { expectedCallerDigits: string; expiresAtMs: number } | null = null;
  private activeSession: ActiveSessionHandle | null = null;
  private pendingRegisterResolve: (() => void) | null = null;
  private pendingRegisterReject: ((err: Error) => void) | null = null;

  // Audio pipeline
  private audioCtx: AudioContext | null = null;
  private preUnlockedAudioCtx: AudioContext | null = null;
  private startingAudioPromise: Promise<void> | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private workletBlobUrl: string | null = null;
  private isMuted = false;

  public isRegistered = false;
  public isPausedByState = false;

  constructor(config: AsteriskSipConfig) {
    this.config = { ...config };
  }

  public on(event: string, listener: EventListener): void {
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
          console.error(`[AsteriskWsAudioClient] Error en listener de '${event}':`, e);
        }
      });
    }
  }

  private buildBridgeWsUrl(): string {
    const base = (this.config.audioBridgeUrl || "").trim();
    const url = new URL(base);
    if (this.config.authToken) {
      url.searchParams.set("token", this.config.authToken);
    }
    if (this.config.tenantId) {
      url.searchParams.set("tenantId", this.config.tenantId);
    }
    return url.toString();
  }

  public async register(): Promise<void> {
    this.destroyed = false;
    this.isPausedByState = false;

    // Request microphone permission upfront
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        stream.getTracks().forEach((t) => t.stop());
      } catch (e) {
        console.warn("[AsteriskWsAudioClient] Advertencia de permiso de micrófono:", e);
      }
    }

    await this.openWebSocketAndRegister();
  }

  private async openWebSocketAndRegister(timeoutMs = 15000): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.isRegistered) {
      return;
    }

    this.closeSocketOnly();

    return await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.pendingRegisterResolve = null;
        this.pendingRegisterReject = null;
        fn();
      };

      const timer = setTimeout(() => {
        finish(() =>
          reject(
            new Error(
              `Tiempo de espera agotado registrando extensión ${this.config.extension} por puente de audio WebSocket.`
            )
          )
        );
      }, timeoutMs);

      this.pendingRegisterResolve = () => finish(resolve);
      this.pendingRegisterReject = (err: Error) => finish(() => reject(err));

      const wsUrl = this.buildBridgeWsUrl();
      const ws = new WebSocket(wsUrl);
      ws.binaryType = "arraybuffer";
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.startKeepAlive();
        console.log("[AsteriskWsAudioClient] Conectado al puente de audio WebSocket.");
      };

      ws.onmessage = (ev: MessageEvent) => {
        if (ev.data instanceof ArrayBuffer) {
          this.handleIncomingAudio(new Uint8Array(ev.data));
          return;
        }
        if (typeof ev.data === "string") {
          this.handleControlMessage(ev.data);
        }
      };

      ws.onerror = () => {
        if (!settled) {
          finish(() =>
            reject(new Error("No se pudo conectar al puente de audio WebSocket del servidor."))
          );
        }
      };

      ws.onclose = () => {
        this.stopKeepAlive();
        const wasRegistered = this.isRegistered;
        this.isRegistered = false;
        this.stopAudioPipeline();

        if (this.activeSession && !this.activeSession.disconnected) {
          this.finalizeActiveSession("ws_closed");
        }

        if (!settled) {
          finish(() => reject(new Error("Conexión cerrada antes de completar el registro SIP.")));
        }

        if (wasRegistered && !this.isPausedByState && !this.destroyed) {
          this.emit("unregistered");
          this.scheduleReconnect();
        }
      };
    });
  }

  private scheduleReconnect(): void {
    if (this.destroyed || this.isPausedByState || this.reconnectTimer) return;
    if (this.reconnectAttempts >= 10) return;

    this.reconnectAttempts++;
    const delayMs = Math.min(2000 * this.reconnectAttempts, 10000);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.destroyed || this.isPausedByState) return;
      void this.openWebSocketAndRegister().catch((err) => {
        console.warn("[AsteriskWsAudioClient] Reintento de reconexión falló:", err);
        this.scheduleReconnect();
      });
    }, delayMs);
  }

  private startKeepAlive(): void {
    this.stopKeepAlive();
    this.pingTimer = setInterval(() => {
      this.sendJson({ type: "ping" });
    }, 20000);
  }

  private stopKeepAlive(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private sendJson(obj: Record<string, any>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(obj));
      } catch {}
    }
  }

  private handleControlMessage(raw: string): void {
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    switch (msg?.type) {
      case "pong":
        break;

      case "registered":
        this.isRegistered = true;
        this.pendingRegisterResolve?.();
        this.emit("registered");
        break;

      case "paused":
        this.isRegistered = false;
        this.emit("paused");
        break;

      case "unregistered":
        this.isRegistered = false;
        this.emit("unregistered");
        break;

      case "error": {
        const errMsg = msg.message || "Error en puente de audio Asterisk.";
        console.error("[AsteriskWsAudioClient] Error desde servidor:", errMsg);
        const err = new Error(errMsg);
        if (this.pendingRegisterReject) {
          this.pendingRegisterReject(err);
        } else {
          this.emit("error", err);
        }
        break;
      }

      case "incoming":
        this.handleIncomingEvent(
          String(msg.callSid || `sip-in-${Date.now()}`),
          String(msg.from || "Desconocido"),
          String(msg.to || this.config.extension)
        );
        break;

      case "ringing":
        this.activeSession?.emitSession("ringing");
        break;

      case "accepted":
        void this.startAudioPipeline().catch((err) => {
          console.error("[AsteriskWsAudioClient] Error iniciando micrófono/audio:", err);
          this.emit("error", err);
        });
        this.activeSession?.emitSession("accept");
        break;

      case "disconnected":
        this.finalizeActiveSession(String(msg.reason || "disconnected"));
        break;
    }
  }

  private handleIncomingEvent(callSid: string, fromNumber: string, toNumber: string): void {
    if (this.shouldAutoAnswerOutboundLeg(fromNumber)) {
      this.pendingAutoAnswer = null;
      const handle = this.createSessionHandle(
        callSid,
        "outbound-client",
        this.config.extension,
        fromNumber
      );
      this.activeSession = handle;

      void this.startAudioPipeline()
        .then(() => {
          this.sendJson({ type: "accept", callSid });
          this.emit("outbound_leg_bridged", handle.wrapper);
        })
        .catch((err) => {
          console.error("[AsteriskWsAudioClient] Error auto-aceptando llamada saliente:", err);
          this.emit("error", err);
        });
      return;
    }

    const handle = this.createSessionHandle(callSid, "inbound-client", fromNumber, toNumber);
    if (!this.activeSession) {
      this.activeSession = handle;
    }

    const incoming: AsteriskIncomingCall = {
      callSid,
      from: fromNumber,
      to: toNumber,
      parameters: {
        CallSid: callSid,
        From: fromNumber,
        To: toNumber,
      },
      on: (event, listener) => handle.wrapper.on(event, listener),
      off: (event, listener) => handle.wrapper.off(event, listener),
      disconnect: async () => handle.wrapper.disconnect(),
      mute: (m) => handle.wrapper.mute(m),
      accept: async () => {
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            "El navegador bloqueó el micrófono (contexto HTTP no seguro). Abre SIGC por HTTPS o localhost."
          );
        }
        await this.startAudioPipeline();
        this.sendJson({ type: "accept", callSid });
        return handle.wrapper;
      },
      reject: async () => {
        this.sendJson({ type: "reject", callSid });
        this.finalizeActiveSession("rejected");
      },
    };

    this.emit("incoming", incoming);
  }

  private createSessionHandle(
    callSid: string,
    direction: "outbound-client" | "inbound-client",
    from: string,
    to: string
  ): ActiveSessionHandle {
    const sessionListeners = new Map<string, Set<EventListener>>();

    const emitSession = (event: string, ...args: any[]) => {
      sessionListeners.get(event)?.forEach((fn) => {
        try {
          fn(...args);
        } catch (e) {
          console.error(`[AsteriskWsAudioClient] Error en listener de sesión '${event}':`, e);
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
        if (!sessionListeners.has(event)) {
          sessionListeners.set(event, new Set());
        }
        sessionListeners.get(event)!.add(listener);
      },
      off: (event, listener) => {
        sessionListeners.get(event)?.delete(listener);
      },
      disconnect: async () => {
        this.sendJson({ type: "hangup" });
        this.finalizeActiveSession("local_hangup");
      },
      mute: (muted: boolean) => {
        this.isMuted = !!muted;
        this.workletNode?.port.postMessage({ type: "mute", muted: this.isMuted });
        this.sendJson({ type: "mute", muted: this.isMuted });
      },
      sendDigits: (tones: string) => {
        if (tones) {
          this.sendJson({ type: "dtmf", digits: tones });
        }
      },
    };

    return {
      callSid,
      direction,
      from,
      to,
      wrapper,
      emitSession,
      disconnected: false,
    };
  }

  private finalizeActiveSession(reason: string): void {
    this.stopAudioPipeline();
    const session = this.activeSession;
    this.activeSession = null;
    if (session && !session.disconnected) {
      session.disconnected = true;
      if (reason === "rejected") {
        session.emitSession("reject");
      } else if (reason === "cancelled") {
        session.emitSession("cancel");
      }
      session.emitSession("disconnect");
    }
  }

  private preUnlockAudioContextFromUserGesture(): void {
    if (typeof window === "undefined") return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.preUnlockedAudioCtx || this.preUnlockedAudioCtx.state === "closed") {
        this.preUnlockedAudioCtx = new AudioCtx();
      }
      if (this.preUnlockedAudioCtx.state === "suspended") {
        void this.preUnlockedAudioCtx.resume().catch(() => {});
      }
    } catch {}
  }

  private async startAudioPipeline(): Promise<void> {
    if (this.workletNode && this.audioCtx && this.micStream) {
      if (this.audioCtx.state === "suspended") {
        await this.audioCtx.resume();
      }
      return;
    }

    if (this.startingAudioPromise) {
      return await this.startingAudioPromise;
    }

    this.startingAudioPromise = this.startAudioPipelineInternal();
    try {
      await this.startingAudioPromise;
    } finally {
      this.startingAudioPromise = null;
    }
  }

  private async startAudioPipelineInternal(): Promise<void> {
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "El navegador bloqueó el micrófono (contexto HTTP no seguro). Abre SIGC por HTTPS o localhost."
      );
    }

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    let ctx: AudioContext;
    if (this.preUnlockedAudioCtx && this.preUnlockedAudioCtx.state !== "closed") {
      ctx = this.preUnlockedAudioCtx;
      this.preUnlockedAudioCtx = null;
    } else {
      ctx = new AudioCtx();
    }

    if (ctx.state === "suspended") {
      await ctx.resume();
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
      video: false,
    });

    const blob = new Blob([WORKLET_PROCESSOR_CODE], { type: "application/javascript" });
    const blobUrl = URL.createObjectURL(blob);
    await ctx.audioWorklet.addModule(blobUrl);

    const worklet = new AudioWorkletNode(ctx, "sigc-pcm-bridge-processor", {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });

    worklet.port.onmessage = (ev: MessageEvent) => {
      if (ev.data?.type === "tx" && ev.data.bytes) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN && !this.isMuted) {
          this.ws.send(ev.data.bytes);
        }
      }
    };

    const source = ctx.createMediaStreamSource(stream);
    source.connect(worklet);
    worklet.connect(ctx.destination);

    this.audioCtx = ctx;
    this.micStream = stream;
    this.micSource = source;
    this.workletNode = worklet;
    this.workletBlobUrl = blobUrl;
    this.isMuted = false;

    console.log(
      `[AsteriskWsAudioClient] Pipeline AudioWorklet activo (${ctx.sampleRate} Hz <-> ${TARGET_SAMPLE_RATE} Hz PCMU ${FRAME_SAMPLES}B).`
    );
  }

  private handleIncomingAudio(pcmuBytes: Uint8Array): void {
    if (!this.workletNode || pcmuBytes.length === 0) return;
    this.workletNode.port.postMessage({ type: "rx", bytes: pcmuBytes }, [pcmuBytes.buffer]);
  }

  private stopAudioPipeline(): void {
    try {
      this.workletNode?.port.postMessage({ type: "clear" });
      this.workletNode?.disconnect();
    } catch {}
    try {
      this.micSource?.disconnect();
    } catch {}
    try {
      this.micStream?.getTracks().forEach((t) => t.stop());
    } catch {}
    try {
      void this.audioCtx?.close();
    } catch {}
    if (this.workletBlobUrl) {
      try {
        URL.revokeObjectURL(this.workletBlobUrl);
      } catch {}
    }

    this.workletNode = null;
    this.micSource = null;
    this.micStream = null;
    this.audioCtx = null;
    this.workletBlobUrl = null;
    this.isMuted = false;
  }

  public prepareOutboundAutoAnswer(expectedDestination: string, windowMs = 15000): void {
    // Desbloquear AudioContext dentro del clic del botón "Llamar" para evitar silencio en la primera llamada
    this.preUnlockAudioContextFromUserGesture();
    const cleanDigits = normalizePhoneDigits(expectedDestination);
    this.pendingAutoAnswer = {
      expectedCallerDigits: cleanDigits,
      expiresAtMs: Date.now() + windowMs,
    };
  }

  public clearOutboundAutoAnswer(): void {
    this.pendingAutoAnswer = null;
  }

  private shouldAutoAnswerOutboundLeg(fromNumber: string): boolean {
    if (!this.pendingAutoAnswer) return false;
    if (Date.now() > this.pendingAutoAnswer.expiresAtMs) {
      this.pendingAutoAnswer = null;
      return false;
    }
    if (this.activeSession) return false;

    const expected = this.pendingAutoAnswer.expectedCallerDigits;
    const incomingDigits = normalizePhoneDigits(fromNumber);
    if (!expected || !incomingDigits) return false;
    if (expected === incomingDigits) return true;

    const suffixLen = Math.min(7, expected.length, incomingDigits.length);
    return suffixLen >= 7 && expected.slice(-suffixLen) === incomingDigits.slice(-suffixLen);
  }

  public async connect(options: {
    to?: string;
    callerId?: string;
    tenantId?: string;
    params?: Record<string, string>;
  }): Promise<AsteriskCallSession> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.isRegistered) {
      throw new Error("El puente de audio WebSocket no está conectado o registrado en Asterisk.");
    }

    const rawTo = options.to || options.params?.to || "";
    const destination = normalizePhoneDigits(rawTo);
    const callSid = `sip-out-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    const handle = this.createSessionHandle(
      callSid,
      "outbound-client",
      this.config.extension,
      destination
    );
    this.activeSession = handle;

    await this.startAudioPipeline();
    this.sendJson({ type: "call", to: destination });
    return handle.wrapper;
  }

  public async setQueueAvailability(shouldBeRegistered: boolean): Promise<void> {
    if (!shouldBeRegistered) {
      if (this.activeSession) return;
      this.isPausedByState = true;
      this.sendJson({ type: "unregister" });
      this.isRegistered = false;
      this.emit("paused");
      return;
    }

    this.isPausedByState = false;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      await this.openWebSocketAndRegister();
      return;
    }
    if (!this.isRegistered) {
      this.sendJson({ type: "register" });
    }
  }

  public async unregister(): Promise<void> {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.activeSession) {
      await this.activeSession.wrapper.disconnect();
    }
    this.sendJson({ type: "unregister" });
    this.closeSocketOnly();
    this.stopAudioPipeline();
    this.isRegistered = false;
    this.isPausedByState = false;
    this.pendingAutoAnswer = null;
    this.emit("unregistered");
  }

  public disconnectAll(): void {
    if (this.activeSession) {
      void this.activeSession.wrapper.disconnect();
    }
  }

  public destroy(): void {
    void this.unregister();
  }

  private closeSocketOnly(): void {
    this.stopKeepAlive();
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {}
      this.ws = null;
    }
  }
}
