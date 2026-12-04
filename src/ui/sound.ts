/** Tiny synthesised sound effects: no audio files. */
let ctx: AudioContext | null = null;
let muted = localStorage.getItem('ss_pfl_muted') === '1';

function audio(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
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
  paid: () => {
    tone(660, 0, 0.08);
    tone(990, 0.08, 0.14);
  },
  stiffed: () => tone(180, 0, 0.22, 'sawtooth', 0.05, 110),
  leak: () => tone(300, 0, 0.16, 'triangle', 0.08, 200),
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
  localStorage.setItem('ss_pfl_muted', muted ? '1' : '0');
  return muted;
}
