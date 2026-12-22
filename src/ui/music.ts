/**
 * Background music, synthesised in the browser: no audio files.
 *
 * Four pieces, each played by a step sequencer. Together they tell one story about the ship's band:
 *  - gate     the night before it all: a calm lullaby on a music box over soft organ chords and the
 *             slow breathing of the sea, for the opening's "Press to board" screen
 *  - title    corporate hold music on a sinking ship: a moody minor lounge tune coming through a
 *             waterlogged speaker (muffled, warbling, with broken notes and dropouts)
 *  - voyage   the cruise lounge band: a sunny calypso that, from the first burst, is heard as if from
 *             underwater (muffled, swaying, echoing, full of bubbles), warping, dragging and sinking
 *             deeper with each burst (tension 0 to 3)
 *  - victory  a brass fanfare over the beat of helicopter rotors: you got out with the money
 *  - defeat   the band's last song: the hymn "Nearer, My God, to Thee" (Lowell Mason's 1856 tune
 *             Bethany, public domain) on the band's steel drum, over soft organ chords
 */
import { audioContext, isMuted } from './sound';

export type Track = 'gate' | 'title' | 'voyage' | 'victory' | 'defeat';

interface Chord {
  /** Root as a MIDI note number. */
  root: number;
  minor?: boolean;
  /** Adds a seventh: a major seventh, or the flat seventh of a dominant or minor-seventh chord. */
  seventh?: 'major' | 'flat';
}

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);
const triad = (c: Chord): number[] => [c.root, c.root + (c.minor ? 3 : 4), c.root + 7];
/** The chord's notes, with its seventh on top when it has one. */
const voicing = (c: Chord): number[] =>
  c.seventh ? [...triad(c), c.root + (c.seventh === 'major' ? 11 : 10)] : triad(c);

const SONGS: Record<Track, { bpm: number; chords: Chord[] }> = {
  // A night watch, calm and a little wistful: D major 7, B minor 7, G major 7, A (back home to D)
  gate: {
    bpm: 60,
    chords: [
      { root: 50, seventh: 'major' },
      { root: 47, minor: true, seventh: 'flat' },
      { root: 43, seventh: 'major' },
      { root: 45 },
    ],
  },
  // Hold music, late at night: A minor 7, F major 7, D minor 7, E7 (which leans back into A minor)
  title: {
    bpm: 84,
    chords: [
      { root: 45, minor: true, seventh: 'flat' },
      { root: 41, seventh: 'major' },
      { root: 50, minor: true, seventh: 'flat' },
      { root: 52, seventh: 'flat' },
    ],
  },
  // A calypso in F: F, B flat, C, F, then F, D minor, G minor, C
  voyage: {
    bpm: 112,
    chords: [
      { root: 41 }, { root: 46 }, { root: 48 }, { root: 41 },
      { root: 41 }, { root: 38, minor: true }, { root: 43, minor: true }, { root: 48 },
    ],
  },
  // Fanfare: C, F, G, C
  victory: { bpm: 126, chords: [{ root: 48 }, { root: 41 }, { root: 43 }, { root: 48 }] },
  // The hymn sets its own harmony (see HYMN); the tempo is a slow walk.
  defeat: { bpm: 66, chords: [{ root: 41 }] },
};

let wanted: Track | null = null;
let tension = 0;
/**
 * The piece now playing: its output, its scheduler, and for a voyage the underwater sound's sweep
 * oscillator and echo (stopped and faded out with it).
 */
let playing: {
  track: Track;
  out: GainNode;
  timer: number;
  extras?: AudioScheduledSourceNode[];
  tail?: GainNode | null;
} | null = null;
let waitingForGesture = false;

function tone(
  a: AudioContext,
  out: AudioNode,
  freq: number,
  at: number,
  dur: number,
  type: OscillatorType,
  peak: number,
  attack = 0.01,
  cents = 0,
): void {
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  osc.detune.value = cents;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.03);
}

let noiseBuf: AudioBuffer | null = null;

/** A second of white noise, made once and shared. */
function noise(a: AudioContext): AudioBuffer {
  if (!noiseBuf || noiseBuf.sampleRate !== a.sampleRate) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

/** The sea breathing: a low, soft swell of noise that rises and falls away over `dur` seconds. */
function seaBreath(a: AudioContext, out: AudioNode, at: number, dur: number, peak: number): void {
  const src = a.createBufferSource();
  src.buffer = noise(a);
  src.loop = true;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(260, at);
  f.frequency.linearRampToValueAtTime(620, at + dur * 0.45);
  f.frequency.linearRampToValueAtTime(240, at + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + dur * 0.45);
  g.gain.linearRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(out);
  src.start(at, Math.random() * 0.5);
  src.stop(at + dur + 0.05);
}

/** A music-box note: a soft, clear bell that rings on, with a faint high shimmer above it. */
function musicBox(a: AudioContext, out: AudioNode, freq: number, at: number, peak: number): void {
  tone(a, out, freq, at, 2.6, 'sine', peak, 0.004);
  tone(a, out, freq * 2, at, 1.2, 'sine', peak * 0.22, 0.004, 4);
  tone(a, out, freq * 4.01, at, 0.35, 'sine', peak * 0.08, 0.002);
}

/**
 * An echo off the end of a sound chain: what comes out of `from` returns `time` seconds later, darker
 * (above `cutoff` is lost each time) and quieter (`feedback`) at every repeat. Returns its level.
 */
function addEcho(a: AudioContext, from: AudioNode, time: number, feedback: number, cutoff: number, level: number): GainNode {
  const delay = a.createDelay(1);
  delay.delayTime.value = time;
  const back = a.createGain();
  back.gain.value = feedback;
  const dark = a.createBiquadFilter();
  dark.type = 'lowpass';
  dark.frequency.value = cutoff;
  const wet = a.createGain();
  wet.gain.value = level;
  from.connect(delay);
  delay.connect(dark).connect(back).connect(delay);
  dark.connect(wet).connect(a.destination);
  return wet;
}
function hiss(a: AudioContext, out: AudioNode, at: number, dur: number, peak: number, cutoff: number, kind: BiquadFilterType): void {
  const src = a.createBufferSource();
  src.buffer = noise(a);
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

/** A steel drum: a bright struck tone whose overtones fade fast, with a tiny pitch dip on the strike. */
function pan(a: AudioContext, out: AudioNode, freq: number, at: number, peak: number, cents: number): void {
  for (const [ratio, level, decay] of [
    [1, 1, 0.55],
    [2, 0.42, 0.3],
    [3.02, 0.14, 0.16],
  ] as const) {
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = 'sine';
    osc.detune.value = cents;
    osc.frequency.setValueAtTime(freq * ratio * 1.012, at);
    osc.frequency.exponentialRampToValueAtTime(freq * ratio, at + 0.04);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak * level, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + decay + 0.03);
  }
}

/** A soft electric piano: a round tone with a faint bell an octave up, fading slowly. */
function epiano(a: AudioContext, out: AudioNode, freq: number, at: number, dur: number, peak: number, cents = 0): void {
  tone(a, out, freq, at, dur, 'sine', peak, 0.008, cents);
  tone(a, out, freq * 2, at, dur * 0.45, 'sine', peak * 0.22, 0.004, cents);
  tone(a, out, freq * 1.003, at, dur, 'sine', peak * 0.4, 0.008, cents);
}

/** The title's speaker is taking on water: a slow warble in the pitch, as if the tape is wet. */
function speakerWarble(at: number): number {
  return Math.sin(at * Math.PI * 2 * 0.27) * 20 + Math.sin(at * Math.PI * 2 * 1.3) * 5 + (Math.random() * 2 - 1) * 9;
}

/** A note that sags flat as it rings, like a tape slowing on a wet capstan. */
function saggingTone(a: AudioContext, out: AudioNode, freq: number, at: number, dur: number, peak: number, cents: number): void {
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  osc.detune.setValueAtTime(cents, at);
  osc.detune.linearRampToValueAtTime(cents - 70 - Math.random() * 50, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.03);
}

/** A brass note: a buzzy tone whose filter opens as it is blown, so it swells into the note. */
function brass(a: AudioContext, out: AudioNode, freq: number, at: number, dur: number, peak: number): void {
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(700, at);
  f.frequency.linearRampToValueAtTime(2600, at + 0.06);
  f.frequency.exponentialRampToValueAtTime(1400, at + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + 0.03);
  g.gain.setValueAtTime(peak * 0.8, at + Math.max(0.05, dur - 0.08));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  for (const [type, cents] of [
    ['sawtooth', -6],
    ['square', 6],
  ] as const) {
    const osc = a.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = cents;
    osc.connect(f);
    osc.start(at);
    osc.stop(at + dur + 0.03);
  }
  f.connect(g).connect(out);
}

/** A soft organ chord tone: a steady sine with a quieter octave, slow to swell and slow to fade. */
function organ(a: AudioContext, out: AudioNode, freq: number, at: number, dur: number, peak: number): void {
  tone(a, out, freq, at, dur, 'sine', peak, 0.25);
  tone(a, out, freq * 2, at, dur, 'triangle', peak * 0.25, 0.3);
}

/**
 * The hymn, a beat at a time: "Nearer, My God, to Thee" (Bethany, Lowell Mason, 1856, public
 * domain), in F. Each note is [MIDI note, beats]; each line's harmony is one chord root per three
 * beats, matching its 24 beats. Two lines, each sung twice, make the loop.
 */
const HYMN: { melody: [number, number][]; harmony: { root: number; minor?: boolean }[] }[] = [
  {
    // "Nearer, my God, to Thee, nearer to Thee"
    melody: [[69, 2], [69, 1], [67, 2], [65, 1], [65, 3], [62, 3], [60, 2], [65, 1], [69, 3], [67, 6]],
    harmony: [{ root: 53 }, { root: 48 }, { root: 53 }, { root: 50, minor: true }, { root: 53 }, { root: 53 }, { root: 48 }, { root: 48 }],
  },
  {
    // "E'en though it be a cross that raiseth me"
    melody: [[69, 2], [69, 1], [67, 2], [65, 1], [65, 3], [62, 3], [60, 2], [65, 1], [67, 3], [65, 6]],
    harmony: [{ root: 53 }, { root: 48 }, { root: 53 }, { root: 50, minor: true }, { root: 53 }, { root: 48 }, { root: 53 }, { root: 53 }],
  },
];
/** The loop: line one, line two, line one, line two. */
const HYMN_ORDER = [0, 1, 0, 1];
const HYMN_LINE_BEATS = 24;

/** A bubble rising through the water: a short sine that sweeps upwards. */
function bubble(a: AudioContext, out: AudioNode, at: number): void {
  const osc = a.createOscillator();
  const g = a.createGain();
  const from = 260 + Math.random() * 220;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(from * 2.6, at + 0.09);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(0.035, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + 0.12);
}

/**
 * How far out of tune the lounge band has drifted, in cents, at a given moment: a slow seasick wobble
 * plus a little random wavering, both growing with each burst.
 */
function bandDrift(at: number): number {
  const depth = [0, 26, 34, 44][tension];
  const wobble = Math.sin(at * Math.PI * 2 * 0.33) * depth;
  const waver = (Math.random() * 2 - 1) * depth * 0.4;
  return wobble + waver;
}

/** The voyage band's tempo: it drags as the ship takes on water. */
const VOYAGE_DRAG = [0, 4, 10, 20];

/**
 * How open the band's sound is: full on a sound ship, then from the first breach plainly underwater,
 * sinking deeper with each one.
 */
const VOYAGE_CUTOFF = [5200, 1100, 750, 500];
/** How boxy (resonant) the muffle is: none above water, a hollow ring below it. */
const VOYAGE_RING = [0.7, 3.2, 3.8, 4.5];
/** How far the muffle sweeps up and down, in Hz, as if water were moving overhead. */
const VOYAGE_SWAY = [0, 280, 210, 150];
/** How loud the dark echo off the flooded hull is. */
const VOYAGE_ECHO = [0, 0.38, 0.44, 0.5];
/** How often a bubble rises through the music, per sixteenth note. */
const VOYAGE_BUBBLES = [0, 0.09, 0.15, 0.22];

/** Play one sixteenth-note step of a piece. `sixteenth` is that step's length in seconds. */
function playStep(a: AudioContext, out: AudioNode, track: Track, step: number, at: number, sixteenth: number): void {
  const song = SONGS[track];
  const pos = step % 16;
  const bar = Math.floor(step / 16);
  const chord = song.chords[bar % song.chords.length];
  const notes = triad(chord);

  if (track === 'gate') {
    // Soft organ chords for the whole bar, a low root beneath, and every other bar the sea breathes.
    if (pos === 0) {
      const barSec = (60 / song.bpm) * 4;
      for (const n of voicing(chord)) organ(a, out, hz(n + 12), at, barSec * 1.15, 0.014);
      organ(a, out, hz(chord.root - 12), at, barSec * 1.1, 0.02);
      if (bar % 2 === 0) seaBreath(a, out, at, barSec * 2, 0.05);
    }
    // The music box: a few notes from the chord, high and unhurried, a different phrase each bar.
    const phrases = [
      [[0, 2], [6, 1], [10, 3]],
      [[2, 3], [8, 2], [12, 1]],
      [[0, 1], [4, 2], [8, 3], [14, 2]],
      [[2, 2], [10, 1]],
    ];
    const tones = voicing(chord);
    for (const [at16, which] of phrases[bar % phrases.length]) {
      if (pos === at16) musicBox(a, out, hz(tones[which % tones.length] + 24), at, 0.05);
    }
    return;
  }

  if (track === 'title') {
    // Corporate hold music on a sinking ship: a moody lounge tune through a waterlogged speaker (the
    // muffling is the piece's filter, set in begin(); the warble is here). Soft electric piano: the
    // full chord on the bar, a syncopated stab later.
    const chord7 = voicing(chord);
    const cents = speakerWarble(at);
    // The recording is damaged: some notes never sound, some come out wrong, sag or stutter.
    const lost = () => Math.random() < 0.14;
    if (pos === 0) for (const n of chord7) if (!lost()) epiano(a, out, hz(n + 12), at, sixteenth * 12, 0.026, cents);
    if (pos === 10) for (const n of chord7) if (!lost()) epiano(a, out, hz(n + 12), at, sixteenth * 5, 0.015, cents);
    // Speaker crackle.
    if (Math.random() < 0.07) hiss(a, out, at + Math.random() * sixteenth, 0.02, 0.03, 3200, 'highpass');
    // Walking bass: root, fifth, then a step leading into the next chord.
    if (pos === 0) tone(a, out, hz(chord.root - 12), at, sixteenth * 5, 'triangle', 0.09, 0.01, cents);
    if (pos === 6) tone(a, out, hz(chord.root - 5), at, sixteenth * 3, 'triangle', 0.07, 0.01, cents);
    if (pos === 12) tone(a, out, hz(chord.root - 10), at, sixteenth * 3, 'triangle', 0.06, 0.01, cents);
    // Brushes: a soft swish on the off-beats.
    if (pos % 4 === 2) hiss(a, out, at, 0.09, 0.012, 2600, 'bandpass');
    // The vibraphone tune: a wistful figure falling through the chord.
    const tune =
      bar % 2 === 0
        ? [[0, 3, 3], [4, 2, 2], [6, 1, 2], [8, 0, 6]]
        : [[0, 1, 2], [2, 2, 2], [4, 3, 4], [10, 2, 4]];
    for (const [at16, which, len] of tune) {
      if (pos !== at16 || lost()) continue;
      // Now and then the note comes out a semitone off.
      const wrong = Math.random() < 0.08 ? (Math.random() < 0.5 ? 1 : -1) : 0;
      const f = hz(chord7[which] + 24 + wrong);
      const roll = Math.random();
      if (roll < 0.1) {
        // A stutter: the note catches and repeats, like a skipping disc.
        for (let k = 0; k < 3; k++) tone(a, out, f, at + k * sixteenth * 0.33, sixteenth * 0.3, 'sine', 0.03, 0.003, cents);
      } else if (roll < 0.28) {
        saggingTone(a, out, f, at, sixteenth * len, 0.036, cents);
      } else {
        tone(a, out, f, at, sixteenth * len, 'sine', 0.036, 0.005, cents);
      }
    }
    return;
  }

  if (track === 'defeat') {
    // The band's last song: the hymn on its steel drum, slightly unsteady, over organ and bass.
    if (pos % 4 !== 0) return;
    const beat = step / 4;
    const loopBeats = HYMN_ORDER.length * HYMN_LINE_BEATS;
    const inLoop = beat % loopBeats;
    const line = HYMN[HYMN_ORDER[Math.floor(inLoop / HYMN_LINE_BEATS)]];
    const inLine = inLoop % HYMN_LINE_BEATS;
    const beatLen = sixteenth * 4;
    const cents = (Math.random() * 2 - 1) * 6;
    // Melody: start any note that falls on this beat.
    let t = 0;
    for (const [note, beats] of line.melody) {
      if (t === inLine) {
        pan(a, out, hz(note), at, 0.06, cents);
        // A held note rings on: strike it again softly, as a steel drum roll would.
        for (let k = 1; k < beats; k++) pan(a, out, hz(note), at + k * beatLen, 0.025, cents);
      }
      t += beats;
    }
    // Harmony: a new organ chord and bass note every three beats.
    if (inLine % 3 === 0) {
      const h = line.harmony[inLine / 3];
      for (const n of triad(h)) organ(a, out, hz(n), at, beatLen * 3.2, 0.016);
      tone(a, out, hz(h.root - 12), at, beatLen * 3, 'sine', 0.07, 0.08);
    }
    return;
  }

  if (track === 'victory') {
    // A brass fanfare over helicopter rotors: you got out with the money.
    // Rotors: a low "whup" every eighth note, pulsing like blades cutting the air.
    if (pos % 2 === 0) hiss(a, out, at, 0.08, pos % 4 === 0 ? 0.11 : 0.07, 320, 'lowpass');
    // Timpani on the beat, a snare on the backbeat.
    if (pos === 0 || pos === 8) kick(a, out, at, 0.24);
    if (pos === 4 || pos === 12) hiss(a, out, at, 0.12, 0.06, 1900, 'bandpass');
    // Bass brass: the root, pushing ahead.
    if (pos === 0 || pos === 6 || pos === 8) brass(a, out, hz(chord.root - 12), at, sixteenth * 1.8, 0.05);
    // The fanfare: a rising call on even bars, a held answer on odd ones.
    const call =
      bar % 2 === 0
        ? [[0, 0, 2], [2, 1, 2], [4, 2, 2], [6, 3, 6], [12, 2, 2], [14, 3, 2]]
        : [[0, 3, 8], [8, 2, 4], [12, 3, 4]];
    const tones = [notes[0], notes[1], notes[2], notes[0] + 12];
    for (const [at16, which, len] of call) {
      if (pos === at16) brass(a, out, hz(tones[which] + 24), at, sixteenth * len, 0.04);
    }
    return;
  }

  // Voyage: the cruise lounge band, playing on. It starts sunny and in tune; from the first burst it is
  // heard as if from underwater (muffled, swaying, echoing and full of bubbles: see begin()), and every
  // burst knocks it further out of tune and off its notes.
  const cents = bandDrift(at);
  // Missed notes: the band loses its place more often as the water rises.
  const misses = [0, 0.08, 0.18, 0.3][tension];
  const plays = () => Math.random() >= misses;

  // Calypso bass: root on the beat, fifth pushing ahead, root again.
  if (pos === 0 || pos === 6 || pos === 8 || pos === 14) {
    const n = pos === 6 || pos === 14 ? chord.root - 12 + 7 : chord.root - 12;
    tone(a, out, hz(n), at, sixteenth * 2.2, 'triangle', 0.11, 0.008, cents);
  }
  // Off-beat chord stabs, like a strummed guitar.
  if (pos % 4 === 2 && plays()) {
    for (const n of notes) tone(a, out, hz(n + 12), at, sixteenth * 1.2, 'triangle', 0.016, 0.004, cents);
  }
  // Steel-drum melody: a sunny figure through the chord, with a different answer every other bar.
  const tune =
    bar % 2 === 0
      ? [0, -1, 2, -1, 1, 2, -1, 0, -1, 2, 1, -1, 0, -1, 1, -1]
      : [2, -1, 1, 0, -1, 1, -1, 2, 3, -1, 2, -1, 1, -1, -1, -1];
  const which = tune[pos];
  if (which >= 0 && plays()) {
    const n = [notes[0], notes[1], notes[2], notes[0] + 12][which] + 24;
    pan(a, out, hz(n), at, 0.05, cents);
  }
  // Light percussion: shaker on the off-sixteenths, a soft kick, and a conga answering it.
  // (Under water, the crisp shaker is the first thing lost.)
  if (pos % 2 === 1 && tension < 1) hiss(a, out, at, 0.03, 0.02, 8000, 'highpass');
  if (pos === 0 || pos === 8) kick(a, out, at, 0.12);
  if ((pos === 6 || pos === 7) && plays()) tone(a, out, hz(chord.root + 7), at, sixteenth * 0.9, 'sine', 0.05, 0.003, cents);
  // Under water: bubbles rise through the music, more of them with every burst.
  if (Math.random() < VOYAGE_BUBBLES[tension]) bubble(a, out, at + Math.random() * sixteenth);
}

function stopPlaying(): void {
  if (!playing) return;
  const { out, timer, extras, tail } = playing;
  window.clearInterval(timer);
  const a = out.context;
  out.gain.cancelScheduledValues(a.currentTime);
  out.gain.setValueAtTime(out.gain.value, a.currentTime);
  out.gain.linearRampToValueAtTime(0, a.currentTime + 0.6);
  if (tail) {
    tail.gain.cancelScheduledValues(a.currentTime);
    tail.gain.setValueAtTime(tail.gain.value, a.currentTime);
    tail.gain.linearRampToValueAtTime(0, a.currentTime + 0.6);
  }
  window.setTimeout(() => {
    out.disconnect();
    tail?.disconnect();
    for (const n of extras ?? []) {
      try {
        n.stop();
      } catch {
        /* already stopped */
      }
    }
  }, 900);
  playing = null;
}

function begin(track: Track): void {
  const a = audioContext();
  if (!a) return;
  const out = a.createGain();
  out.gain.setValueAtTime(0, a.currentTime);
  out.gain.linearRampToValueAtTime(0.8, a.currentTime + 1.2);
  // A gentle low-pass keeps the square waves from sounding harsh. On a voyage it is also the water:
  // it closes as the ship takes on water, until the band sounds as if heard from underwater.
  const soften = a.createBiquadFilter();
  soften.type = 'lowpass';
  // The title's hold music comes through a waterlogged speaker: heavily muffled, with a boxy ring.
  soften.frequency.value = track === 'voyage' ? VOYAGE_CUTOFF[tension] : track === 'title' ? 1050 : track === 'gate' ? 3000 : 5200;
  soften.Q.value = track === 'voyage' ? VOYAGE_RING[tension] : track === 'title' ? 2.6 : 0.7;
  const startedAt = a.currentTime;
  out.connect(soften).connect(a.destination);

  // Under water (a voyage after a burst): the muffle sways slowly up and down, and a dark echo comes
  // back off the flooded hull. Both are silent on a sound ship and ease in with the water.
  let sway: GainNode | null = null;
  let echo: GainNode | null = null;
  const underwaterNodes: AudioScheduledSourceNode[] = [];
  if (track === 'voyage') {
    const lfo = a.createOscillator();
    lfo.frequency.value = 0.23;
    sway = a.createGain();
    sway.gain.value = VOYAGE_SWAY[tension];
    lfo.connect(sway).connect(soften.frequency);
    lfo.start();
    underwaterNodes.push(lfo);
    echo = addEcho(a, soften, 0.27, 0.42, 600, VOYAGE_ECHO[tension]);
  }
  // The gate's lullaby rings out across the water: a slow, soft echo.
  if (track === 'gate') echo = addEcho(a, soften, 0.46, 0.38, 2200, 0.32);

  let step = 0;
  let next = a.currentTime + 0.1;
  const tick = () => {
    // Skip note scheduling while tab is hidden / AudioContext suspended, and resync on resume so
    // returning to the tab never fires a burst of catch-up notes.
    if ((typeof document !== 'undefined' && document.hidden) || a.state !== 'running') {
      next = a.currentTime + 0.08;
      return;
    }
    if (next < a.currentTime - 0.15) next = a.currentTime + 0.05;
    if (track === 'voyage') {
      // Ease towards the current level's sound rather than jumping.
      soften.frequency.setTargetAtTime(VOYAGE_CUTOFF[tension], a.currentTime, 0.8);
      soften.Q.setTargetAtTime(VOYAGE_RING[tension], a.currentTime, 0.8);
      sway?.gain.setTargetAtTime(VOYAGE_SWAY[tension], a.currentTime, 0.8);
      echo?.gain.setTargetAtTime(VOYAGE_ECHO[tension], a.currentTime, 0.8);
    }
    // The title's speaker now and then cuts out for a moment (once the fade-in is done). This runs
    // about twelve times a second, so this works out at roughly one dropout every 12 to 15 seconds.
    if (track === 'title' && a.currentTime > startedAt + 2 && Math.random() < 0.006) {
      const t0 = a.currentTime + 0.05;
      const dip = 0.15 + Math.random() * 0.25;
      out.gain.cancelScheduledValues(t0);
      out.gain.setValueAtTime(0.8, t0);
      out.gain.linearRampToValueAtTime(0.08, t0 + 0.03);
      out.gain.setValueAtTime(0.08, t0 + dip);
      out.gain.linearRampToValueAtTime(0.8, t0 + dip + 0.05);
    }
    // The voyage band drags as the ship takes on water.
    const bpm = SONGS[track].bpm - (track === 'voyage' ? VOYAGE_DRAG[tension] : 0);
    const sixteenth = 60 / bpm / 4;
    while (next < a.currentTime + 0.3) {
      playStep(a, out, track, step, next, sixteenth);
      next += sixteenth;
      step++;
    }
  };
  tick();
  playing = { track, out, timer: window.setInterval(tick, 80), extras: underwaterNodes, tail: echo };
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
