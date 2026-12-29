import { safeStorage } from './safeStorage';

/** Tiny synthesised sound effects: no audio files. */
let ctx: AudioContext | null = null;
let muted = safeStorage.getItem('ss_pfl_muted') === '1';
let visBound = false;

function bindAudioVisibility(): void {
  if (visBound || typeof document === 'undefined') return;
  visBound = true;
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) {
      if (ctx.state === 'running') void ctx.suspend();
    } else if (!muted && ctx.state === 'suspended') {
      void ctx.resume();
    }
  });
}

function audio(): AudioContext | null {
  if (muted) return null;
  if (typeof document !== 'undefined' && document.hidden) return null;
  try {
    ctx ??= new AudioContext();
    bindAudioVisibility();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** The shared audio context, or null while sound is off. */
export function audioContext(): AudioContext | null {
  return audio();
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'square', gain = 0.06, slideTo?: number) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + start;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(start: number, dur: number, gain = 0.12) {
  const a = audio();
  if (!a) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = a.createBufferSource();
  const g = a.createGain();
  g.gain.value = gain;
  src.buffer = buf;
  src.connect(g).connect(a.destination);
  src.start(a.currentTime + start);
}

export const sfx = {
  click: () => tone(520, 0, 0.05),
  clang: () => {
    tone(196, 0, 0.5, 'square', 0.05, 150);
    tone(1180, 0, 0.22, 'triangle', 0.05, 900);
    noise(0, 0.08, 0.08);
  },
  paid: () => {
    tone(660, 0, 0.08);
    tone(990, 0.08, 0.14);
  },
  stiffed: () => tone(180, 0, 0.22, 'sawtooth', 0.05, 110),
  /** A leak opening: a drip for a small one, a gush for a large one (with a rush of water under it). */
  leak: (size: 'S' | 'M' | 'L' = 'M') => {
    if (size === 'S') {
      tone(520, 0, 0.09, 'triangle', 0.05, 380);
      tone(470, 0.14, 0.07, 'triangle', 0.035, 340);
      return;
    }
    tone(size === 'L' ? 220 : 300, 0, size === 'L' ? 0.3 : 0.16, 'triangle', size === 'L' ? 0.1 : 0.08, size === 'L' ? 120 : 200);
    if (size === 'L') noise(0, 0.55, 0.08);
  },
  burst: () => {
    noise(0, 0.45);
    tone(140, 0, 0.4, 'sawtooth', 0.07, 50);
  },
  sink: () => {
    noise(0, 0.9, 0.14);
    tone(220, 0, 1.1, 'sawtooth', 0.07, 40);
  },
  chopper: () => {
    for (let i = 0; i < 6; i++) tone(90, i * 0.07, 0.05, 'square', 0.05);
  },
  port: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.18)),
};

export function isMuted(): boolean {
  return muted;
}

export function toggleMute(): boolean {
  muted = !muted;
  safeStorage.setItem('ss_pfl_muted', muted ? '1' : '0');
  return muted;
}

// ------------------------------------------------------------------ title screen: rain, thunder, theme

let titleBed: { stop: () => void } | null = null;

function noiseBuffer(a: AudioContext, seconds: number): AudioBuffer {
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * seconds), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

export const titleAudio = {
  /** Steady rain under the title (the music itself lives in music.ts). Safe to call repeatedly. */
  start(): void {
    if (titleBed) return;
    const a = audio();
    if (!a) return;
    const master = a.createGain();
    master.gain.setValueAtTime(0, a.currentTime);
    master.gain.linearRampToValueAtTime(1, a.currentTime + 2.5);
    master.connect(a.destination);

    const rain = a.createBufferSource();
    rain.buffer = noiseBuffer(a, 2);
    rain.loop = true;
    const high = a.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 1500;
    const low = a.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 6500;
    const rainGain = a.createGain();
    rainGain.gain.value = 0.022;
    rain.connect(high).connect(low).connect(rainGain).connect(master);
    rain.start();

    titleBed = {
      stop: () => {
        master.gain.cancelScheduledValues(a.currentTime);
        master.gain.setValueAtTime(master.gain.value, a.currentTime);
        master.gain.linearRampToValueAtTime(0, a.currentTime + 0.5);
        window.setTimeout(() => {
          try {
            rain.stop();
          } catch {
            /* already stopped */
          }
          master.disconnect();
        }, 700);
      },
    };
  },
  stop(): void {
    titleBed?.stop();
    titleBed = null;
  },
  /** A long low rumble. Only plays while the title bed is running. */
  thunder(): void {
    if (!titleBed) return;
    const a = audio();
    if (!a) return;
    const src = a.createBufferSource();
    src.buffer = noiseBuffer(a, 3);
    const low = a.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 170;
    const g = a.createGain();
    const t0 = a.currentTime;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.12);
    g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.8);
    src.connect(low).connect(g).connect(a.destination);
    src.start(t0);
  },
};
