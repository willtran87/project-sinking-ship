export class SoundFX {
  private ctx: AudioContext | null = null;
  public muted = false;

  private titleAmbienceWanted = false;
  private titleAmbienceNodes: {
    masterGain: GainNode;
    sources: AudioScheduledSourceNode[];
  } | null = null;
  private unlockListenerBound = false;

  private visBound = false;

  private bindVisibilityOnce(): void {
    if (this.visBound || typeof document === 'undefined') return;
    this.visBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) {
        if (this.ctx.state === 'running') void this.ctx.suspend();
      } else if (!this.muted && this.titleAmbienceWanted && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    });
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (typeof document !== 'undefined' && document.hidden) return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        this.ctx = new AudioCtor();
        this.bindVisibilityOnce();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private bindUnlockListenerOnce(): void {
    if (this.unlockListenerBound || typeof window === 'undefined') return;
    this.unlockListenerBound = true;
    const tryUnlock = () => {
      if (this.titleAmbienceWanted && !this.muted && !this.titleAmbienceNodes) {
        this.startTitleAmbience();
      }
    };
    window.addEventListener('pointerdown', tryUnlock, { passive: true });
    window.addEventListener('keydown', tryUnlock, { passive: true });
  }

  /**
   * Gentle procedural Night-Ocean Surf & Distant Helicopter Rotor Soundbed for TitleScreen.
   * Respects `this.muted` and browser autoplay policies cleanly with zero external audio files.
   */
  public startTitleAmbience(): void {
    this.titleAmbienceWanted = true;
    this.bindUnlockListenerOnce();
    if (this.muted || typeof window === 'undefined') {
      this.stopTitleAmbience(true);
      return;
    }
    if (this.titleAmbienceNodes) return;

    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!this.ctx) {
      this.ctx = new AudioCtor();
      this.bindVisibilityOnce();
    }
    if (this.ctx.state === 'suspended') {
      // Wait for first user gesture via bindUnlockListenerOnce so browser console stays 100% clean
      return;
    }

    const ctx = this.ctx;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 1.2);
    masterGain.connect(ctx.destination);

    const sources: AudioScheduledSourceNode[] = [];

    // 1. Soft Pink-Noise Atlantic Ocean Swell Wash (looped 4s stereo-warmed buffer)
    const sampleRate = ctx.sampleRate;
    const len = sampleRate * 4;
    const noiseBuf = ctx.createBuffer(1, len, sampleRate);
    const data = noiseBuf.getChannelData(0);
    let b0 = 0,
      b1 = 0,
      b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      // Crossfade loop ends smoothly
      const u = i / len;
      const env = Math.sin(u * Math.PI);
      data[i] = (b0 + b1 + b2 + white * 0.18) * 0.08 * (0.55 + 0.45 * env);
    }

    const surfSrc = ctx.createBufferSource();
    surfSrc.buffer = noiseBuf;
    surfSrc.loop = true;

    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.setValueAtTime(240, ctx.currentTime);

    // Slow 0.17 Hz wave-swell LFO sweeping the surf filter cutoff (160 Hz .. 350 Hz)
    const swellLfo = ctx.createOscillator();
    swellLfo.type = 'sine';
    swellLfo.frequency.setValueAtTime(0.17, ctx.currentTime);
    const swellLfoGain = ctx.createGain();
    swellLfoGain.gain.setValueAtTime(95, ctx.currentTime);
    swellLfo.connect(swellLfoGain);
    swellLfoGain.connect(surfFilter.frequency);

    const surfGain = ctx.createGain();
    surfGain.gain.setValueAtTime(0.042, ctx.currentTime);

    surfSrc.connect(surfFilter);
    surfFilter.connect(surfGain);
    surfGain.connect(masterGain);

    surfSrc.start();
    swellLfo.start();
    sources.push(surfSrc, swellLfo);

    // 2. Subtle Distant Muffled Helicopter Rotor Thrum (56 Hz modulated at 10.5 Hz blade pass)
    const rotorOsc = ctx.createOscillator();
    rotorOsc.type = 'triangle';
    rotorOsc.frequency.setValueAtTime(56, ctx.currentTime);

    const rotorFilter = ctx.createBiquadFilter();
    rotorFilter.type = 'lowpass';
    rotorFilter.frequency.setValueAtTime(105, ctx.currentTime);

    const rotorGain = ctx.createGain();
    rotorGain.gain.setValueAtTime(0.009, ctx.currentTime);

    const bladeLfo = ctx.createOscillator();
    bladeLfo.type = 'sine';
    bladeLfo.frequency.setValueAtTime(10.5, ctx.currentTime);
    const bladeDepth = ctx.createGain();
    bladeDepth.gain.setValueAtTime(0.006, ctx.currentTime);
    bladeLfo.connect(bladeDepth);
    bladeDepth.connect(rotorGain.gain);

    rotorOsc.connect(rotorFilter);
    rotorFilter.connect(rotorGain);
    rotorGain.connect(masterGain);

    rotorOsc.start();
    bladeLfo.start();
    sources.push(rotorOsc, bladeLfo);

    this.titleAmbienceNodes = { masterGain, sources };
  }

  public stopTitleAmbience(keepWanted = false): void {
    if (!keepWanted) this.titleAmbienceWanted = false;
    if (!this.titleAmbienceNodes) return;
    const { masterGain, sources } = this.titleAmbienceNodes;
    this.titleAmbienceNodes = null;
    try {
      if (this.ctx) {
        masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
      setTimeout(() => {
        for (const s of sources) {
          try {
            s.stop();
            s.disconnect();
          } catch {
            // Ignore already-stopped nodes
          }
        }
        try {
          masterGain.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }, 220);
    } catch {
      // Safe cleanup
    }
  }

  public playShipHornLaunch(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    // Warm resonant twin-brass ocean liner horn + bright launch fanfare!
    const playBrass = (freq: number, vol: number) => {
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 0.98, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(freq, ctx.currentTime + 0.08);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(380, ctx.currentTime);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.56);
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.58);
    };
    playBrass(98, 0.085);
    playBrass(146.83, 0.065);
    this.playTitleFanfare();
  }

  public playCashChip(comboStep = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const base = 587 * Math.pow(1.06, Math.min(8, comboStep));
    this.tone(ctx, base, base * 1.5, 0.09, 'triangle', 0.13);
    setTimeout(() => this.tone(ctx, base * 1.5, base * 2, 0.12, 'sine', 0.11), 55);
  }

  public playMultUp(multValue = 1.25): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const pitchBoost = Math.min(1.6, 0.85 + (multValue - 1) * 0.35);
    this.tone(ctx, 440 * pitchBoost, 660 * pitchBoost, 0.11, 'triangle', 0.13);
    setTimeout(() => this.tone(ctx, 660 * pitchBoost, 990 * pitchBoost, 0.15, 'triangle', 0.12), 65);
  }

  public playStampSlam(stampCount = 1): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.tone(ctx, 150, 58, 0.09, 'square', 0.14);
    const note = stampCount >= 3 ? 1046 : stampCount === 2 ? 880 : 740;
    setTimeout(() => this.tone(ctx, note, note * 1.25, 0.18, 'triangle', 0.14), 55);
  }

  public playVestBell(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    [659, 831, 988, 1318].forEach((freq, idx) => {
      setTimeout(() => this.tone(ctx, freq, freq * 1.01, 0.22, 'triangle', 0.12), idx * 65);
    });
  }

  public playFix(): void {
    this.playMultUp(1.25);
  }

  public playGrift(): void {
    this.playCashChip(1);
  }

  public playSplash(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.tone(ctx, 220, 75, 0.22, 'sawtooth', 0.12);
  }

  public playChopperSiren(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.tone(ctx, 580, 860, 0.2, 'square', 0.09);
    setTimeout(() => this.tone(ctx, 860, 580, 0.2, 'square', 0.09), 200);
  }

  public playEscapeChime(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    [523, 659, 784, 1046, 1318].forEach((freq, idx) => {
      setTimeout(() => this.tone(ctx, freq, freq * 1.02, 0.17, 'triangle', 0.13), idx * 75);
    });
  }

  public playTitleFanfare(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const notes = [
      { f: 392, delay: 0, dur: 0.13 },
      { f: 523.25, delay: 75, dur: 0.13 },
      { f: 659.25, delay: 150, dur: 0.15 },
      { f: 783.99, delay: 230, dur: 0.32 },
    ];
    for (const n of notes) {
      setTimeout(() => {
        this.tone(ctx, n.f, n.f * 1.01, n.dur, 'triangle', 0.13);
        this.tone(ctx, n.f * 0.5, n.f * 0.5, n.dur * 0.9, 'square', 0.05);
      }, n.delay);
    }
  }

  public playAlarm(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.tone(ctx, 320, 180, 0.24, 'sawtooth', 0.12);
  }

  public playClick(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.tone(ctx, 740, 520, 0.04, 'sine', 0.07);
  }

  private tone(
    ctx: AudioContext,
    fStart: number,
    fEnd: number,
    dur: number,
    type: OscillatorType,
    vol: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }
}

export const sfx = new SoundFX();
