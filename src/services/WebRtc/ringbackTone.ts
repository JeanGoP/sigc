/**
 * Generador ligero de tono de timbrado saliente (ringback tone) usando Web Audio API.
 * Cadencia telefónica estándar (425 Hz, 1.0s encendido / 3.5s silencio) sin archivos externos.
 */

const RINGBACK_FREQ_HZ = 425;
const RINGBACK_GAIN = 0.11;
const RING_ON_MS = 1000;
const RING_CYCLE_MS = 4500;

let sharedCtx: AudioContext | null = null;
let cycleTimer: ReturnType<typeof setInterval> | null = null;
let activeOsc: OscillatorNode | null = null;
let activeGain: GainNode | null = null;
let isPlaying = false;

function getOrCreateContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

export function unlockRingbackAudio(): void {
  try {
    const ctx = getOrCreateContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  } catch {
    // Ignore autoplay unlock errors
  }
}

function stopCurrentBurst(): void {
  try {
    if (activeOsc) {
      activeOsc.stop();
      activeOsc.disconnect();
    }
  } catch {}
  try {
    activeGain?.disconnect();
  } catch {}
  activeOsc = null;
  activeGain = null;
}

function playSingleRingBurst(): void {
  if (!isPlaying) return;
  const ctx = getOrCreateContext();
  if (!ctx) return;

  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }

  stopCurrentBurst();

  try {
    const now = ctx.currentTime;
    const durationSec = RING_ON_MS / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(RINGBACK_FREQ_HZ, now);

    // Envolvente suave para evitar "clicks" al iniciar/detener el tono
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(RINGBACK_GAIN, now + 0.03);
    gain.gain.setValueAtTime(RINGBACK_GAIN, now + durationSec - 0.04);
    gain.gain.linearRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);

    activeOsc = osc;
    activeGain = gain;
  } catch {
    stopCurrentBurst();
  }
}

export function startRingbackTone(): void {
  if (isPlaying) return;
  isPlaying = true;
  playSingleRingBurst();
  cycleTimer = setInterval(() => {
    if (isPlaying) {
      playSingleRingBurst();
    }
  }, RING_CYCLE_MS);
}

export function stopRingbackTone(): void {
  if (!isPlaying && !cycleTimer && !activeOsc) return;
  isPlaying = false;
  if (cycleTimer) {
    clearInterval(cycleTimer);
    cycleTimer = null;
  }
  stopCurrentBurst();
}
