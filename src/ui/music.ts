/**
 * Background music, synthesised in the browser: no audio files.
 *
 * Four pieces in a chiptune style, each a short chord loop played by a step sequencer:
 *  - title    slow and moody
 *  - voyage   a tense minor groove that adds layers as the ship gets into trouble (tension 0 to 3)
 *  - victory  fast and bright
 *  - defeat   slow and falling
 */
import { audioContext, isMuted } from './sound';

export type Track = 'title' | 'voyage' | 'victory' | 'defeat';

interface Chord {
  /** Root as a MIDI note number. */
  root: number;
  minor?: boolean;
}

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);
const triad = (c: Chord): number[] => [c.root, c.root + (c.minor ? 3 : 4), c.root + 7];

const SONGS: Record<Track, { bpm: number; chords: Chord[] }> = {
  // A minor, F, C, G
  title: { bpm: 66, chords: [{ root: 45, minor: true }, { root: 41 }, { root: 48 }, { root: 43 }] },
  // D minor, B flat, F, C
  voyage: { bpm: 100, chords: [{ root: 38, minor: true }, { root: 34 }, { root: 41 }, { root: 36 }] },
  // C, G, A minor, F
  victory: { bpm: 138, chords: [{ root: 48 }, { root: 43 }, { root: 45, minor: true }, { root: 41 }] },
  // A minor, F, D minor, E
  defeat: { bpm: 56, chords: [{ root: 45, minor: true }, { root: 41 }, { root: 38, minor: true }, { root: 40 }] },
};

let wanted: Track | null = null;
let tension = 0;
let playing: { track: Track; out: GainNode; timer: number } | null = null;
let waitingForGesture = false;

function tone(a: AudioContext, out: AudioNode, freq: number, at: number, dur: number, type: OscillatorType, peak: number, attack = 0.01): void {
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.03);
}

let noiseBuf: AudioBuffer | null = null;
function hiss(a: AudioContext, out: AudioNode, at: number, dur: number, peak: number, cutoff: number, kind: BiquadFilterType): void {
  if (!noiseBuf || noiseBuf.sampleRate !== a.sampleRate) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = kind;
  f.frequency.value = cutoff;
  const g = a.createGain();
  g.gain.setValueAtTime(peak, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(out);
  src.start(at, Math.random() * 0.5, dur + 0.02);
}

function kick(a: AudioContext, out: AudioNode, at: number, peak: number): void {
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.frequency.setValueAtTime(130, at);
  osc.frequency.exponentialRampToValueAtTime(44, at + 0.13);
  g.gain.setValueAtTime(peak, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.17);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + 0.2);
}

/** Play one sixteenth-note step of a piece. `sixteenth` is that step's length in seconds. */
function playStep(a: AudioContext, out: AudioNode, track: Track, step: number, at: number, sixteenth: number): void {
  const song = SONGS[track];
  const pos = step % 16;
  const bar = Math.floor(step / 16);
  const chord = song.chords[bar % song.chords.length];
  const notes = triad(chord);

  if (track === 'title') {
    if (pos === 0) {
      for (const n of notes) {
        tone(a, out, hz(n), at, sixteenth * 17, 'triangle', 0.028, 0.6);
        tone(a, out, hz(n) * 1.004, at, sixteenth * 17, 'sine', 0.018, 0.6);
      }
      tone(a, out, hz(chord.root - 12), at, sixteenth * 14, 'triangle', 0.05, 0.05);
    }
    if (pos % 4 === 0) tone(a, out, hz(notes[[2, 1, 0, 1][pos / 4]] + 12), at + 0.02, sixteenth * 5, 'sine', 0.03);
    // A little answering phrase every fourth bar.
    if (bar % 4 === 3 && (pos === 8 || pos === 11 || pos === 14)) {
      tone(a, out, hz(notes[(pos - 8) / 3] + 24), at, sixteenth * 3, 'triangle', 0.022);
    }
    return;
  }

  if (track === 'defeat') {
    if (pos === 0) {
      for (const n of notes) tone(a, out, hz(n), at, sixteenth * 17, 'triangle', 0.03, 0.8);
      tone(a, out, hz(chord.root - 12), at, sixteenth * 16, 'sine', 0.07, 0.2);
    }
    // A slow line that steps downward through the chord.
    if (pos === 0 || pos === 6 || pos === 12) {
      tone(a, out, hz(notes[2 - pos / 6] + 12), at, sixteenth * 6, 'sine', 0.045, 0.04);
    }
    return;
  }

  if (track === 'victory') {
    if (pos % 2 === 0) tone(a, out, hz(chord.root - 12), at, sixteenth * 1.6, 'triangle', 0.09);
    tone(a, out, hz(notes[[0, 1, 2, 1][pos % 4]] + 12), at, sixteenth * 0.9, 'square', 0.02);
    if (pos % 4 === 0) kick(a, out, at, 0.22);
    if (pos % 4 === 2) hiss(a, out, at, 0.04, 0.035, 7000, 'highpass');
    if (pos === 4 || pos === 12) hiss(a, out, at, 0.11, 0.07, 1800, 'bandpass');
    // Fanfare: a rising figure, then held.
    const lead = [0, -1, 1, -1, 2, -1, 1, 2, 3, -1, -1, -1, 2, -1, 1, -1][pos];
    if (lead >= 0) tone(a, out, hz([notes[0], notes[1], notes[2], notes[0] + 12][lead] + 24), at, sixteenth * 2.4, 'square', 0.035);
    return;
  }

  // Voyage: layers come in as tension rises.
  if ([0, 3, 6, 8, 11, 14].includes(pos)) tone(a, out, hz(chord.root - 12), at, sixteenth * 1.8, 'triangle', 0.1);
  if (pos === 0) for (const n of notes) tone(a, out, hz(n + 12), at, sixteenth * 15, 'triangle', 0.018, 0.3);
  if (tension >= 1 && pos % 2 === 0) {
    tone(a, out, hz(notes[[0, 1, 2, 1, 2, 1, 0, 1][pos / 2]] + 24), at, sixteenth * 1.1, 'square', 0.02);
  }
  if (tension >= 2) {
    if (pos === 0 || pos === 8 || (tension >= 3 && pos % 4 === 0)) kick(a, out, at, 0.2);
    if (pos % 4 === 2) hiss(a, out, at, 0.035, 0.03, 7000, 'highpass');
    if (pos === 4 || pos === 12) hiss(a, out, at, 0.1, 0.055, 1700, 'bandpass');
  }
  // Doomed: a two-note alarm over the top.
  if (tension >= 3 && (pos === 0 || pos === 2 || pos === 8 || pos === 10)) {
    tone(a, out, hz(chord.root + 36 + (pos % 4 === 0 ? 0 : 1)), at, sixteenth * 1.6, 'square', 0.026);
  }
}

function stopPlaying(): void {
  if (!playing) return;
  const { out, timer } = playing;
  window.clearInterval(timer);
  const a = out.context;
  out.gain.cancelScheduledValues(a.currentTime);
  out.gain.setValueAtTime(out.gain.value, a.currentTime);
  out.gain.linearRampToValueAtTime(0, a.currentTime + 0.6);
  window.setTimeout(() => out.disconnect(), 900);
  playing = null;
}

function begin(track: Track): void {
  const a = audioContext();
  if (!a) return;
  const out = a.createGain();
  out.gain.setValueAtTime(0, a.currentTime);
  out.gain.linearRampToValueAtTime(0.8, a.currentTime + 1.2);
  // A gentle low-pass keeps the square waves from sounding harsh.
  const soften = a.createBiquadFilter();
  soften.type = 'lowpass';
  soften.frequency.value = 5200;
  out.connect(soften).connect(a.destination);

  let step = 0;
  let next = a.currentTime + 0.1;
  const tick = () => {
    // Doomed voyages speed up.
    const bpm = SONGS[track].bpm + (track === 'voyage' && tension >= 3 ? 16 : 0);
    const sixteenth = 60 / bpm / 4;
    while (next < a.currentTime + 0.3) {
      playStep(a, out, track, step, next, sixteenth);
      next += sixteenth;
      step++;
    }
  };
  tick();
  playing = { track, out, timer: window.setInterval(tick, 80) };
}

export const music = {
  /** Switch to a piece (a no-op if it is already playing). `level` is the voyage's tension, 0 to 3. */
  play(track: Track, level = 0): void {
    wanted = track;
    tension = Math.max(0, Math.min(3, level));
    this.refresh();
  },
  /** Start, stop or swap to match what is wanted and whether sound is on. Call after toggling mute. */
  refresh(): void {
    if (isMuted() || !wanted) return stopPlaying();
    if (playing?.track === wanted) return;
    // Browsers hold sound back until the first click or key press.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) {
      if (!waitingForGesture) {
        waitingForGesture = true;
        const go = () => {
          waitingForGesture = false;
          this.refresh();
        };
        // Capture phase, so this still fires when a screen's own key handler stops the event.
        window.addEventListener('pointerdown', go, { once: true, capture: true });
        window.addEventListener('keydown', go, { once: true, capture: true });
      }
      return;
    }
    stopPlaying();
    begin(wanted);
  },
  stop(): void {
    wanted = null;
    stopPlaying();
  },
};
