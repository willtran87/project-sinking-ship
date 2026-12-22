import './coldOpen.css';
import { audioContext, isMuted, sfx, toggleMute } from './sound';
import { music } from './music';
import { TitleParallaxBackdrop } from '../visuals/TitleParallaxBackdrop';
import { FrameTaskQueue, shouldShowColdOpen } from './prefs';

export { shouldShowColdOpen };


/** Base pixel art frame dimensions matching TitleSplashAnimator (1376 x 768). */
const SCENE_W = 1376;
const SCENE_H = 768;

/** Unhurried cinematic scene durations across all 5 exhibits so captions, art, and gags have room to breathe. */
const SCENE_DUR = 7.4;
const BRIDGE_SCENE_DUR = 11.4;
const DIRECTIVE_SCENE_DUR = 8.8;
/** Scene 4's own timeline starts this late, so the escalated alert has the monitor to itself first. */
const S4_LEAD = 1.0;
const S1_SHATTER_AT = 2.25;
const S2_GRAZE_AT = 6.1;
const S2_CENTER_CRASH_AT = 9.15;
const S3_FAIL_AT = 3.65;
const S4_OVERRIDE_AT = 3.15;
const S4_BUZZ_AT = 5.75;

interface SceneMeta {
  exhibit: string;
  kicker: string;
  caption: string;
  dur: number;
}

const SCENES: readonly SceneMeta[] = [
  {
    exhibit: 'ARCHIVE 01 // HARBOR KEYNOTE',
    kicker: 'Q1 LAUNCH DAY',
    caption: 'The S.S. Synergy ships ahead of schedule. Engineering headcount reduced to zero.',
    dur: SCENE_DUR,
  },
  {
    exhibit: 'ARCHIVE 02 // AUTOPILOT BRIDGE',
    kicker: '23:58 UTC · NORTH ATLANTIC',
    caption: 'Bridge crew replaced by a one-line prompt. Night watch delegated to chat.',
    dur: BRIDGE_SCENE_DUR,
  },
  {
    exhibit: 'ARCHIVE 03 // SUB-SURFACE TELEMETRY',
    kicker: '00:04 UTC · HULL INSPECTION',
    caption: 'Known issue: water. Closed as Won’t Fix — held in the demo.',
    dur: SCENE_DUR,
  },
  {
    exhibit: 'ARCHIVE 04 // BOARD DIRECTIVE',
    kicker: '01:12 UTC · #C-LEVEL-RISING',
    caption: 'SOS closed as off-roadmap. Management pivots to a liquidity event: every leak pays a hazard bonus, and the chopper makes one bailout.',
    dur: DIRECTIVE_SCENE_DUR + S4_LEAD,
  },
  {
    exhibit: 'ARCHIVE 05 // EXECUTIVE WAR ROOM',
    kicker: '02:14 UTC · EMERGENCY VOTE',
    caption: 'Eight managers. Three hull points. One extraction chopper.',
    dur: SCENE_DUR,
  },
];

const TOTAL_DUR = SCENES.reduce((sum, s) => sum + s.dur, 0);

/** The dive from the bridge (scene 2) down to the keel (scene 3): centred on the cut, this long each side. */
const PLUNGE_CUT = SCENES[0].dur + SCENES[1].dur;
const PLUNGE_HALF = 1.15;
/**
 * The keel (scene 3) to the stateroom (scene 4): a zoom-through. The camera rushes into the keel's
 * HULLUCINATION DETECTED card, gathering speed; at the cut the stateroom opens just as close on the
 * monitor's red SEV-0 FLOODING badge and rushes back out at that same speed, easing to rest. The zoom
 * is eased in log scale, and the two durations and depths are matched so its speed never jumps.
 */
const ALERT_CUT = PLUNGE_CUT + SCENES[2].dur;
const ZOOM_IN_DUR = 0.8;
const ZOOM_IN_DEPTH = 5;
const ZOOM_OUT_DUR = 1.1;
/** Deep enough that the zoom out leaves the cut at the zoom in's speed (equal log-scale rate). */
const ZOOM_OUT_DEPTH = Math.pow(ZOOM_IN_DEPTH, ZOOM_OUT_DUR / ZOOM_IN_DUR);
/** Where each zoom heads: the keel's card at the keel's end, and the stateroom monitor's SEV-0 badge. */
const KEEL_CARD_END = { x: 1047, y: 500 };
const SEV0_BADGE = { x: 1120, y: 245 };
/** A zoom blur and red alarm flash this long each side of the cut. */
const ZOOM_BLUR_HALF = 0.3;
/** The stateroom (scene 4) tears into the war room (scene 5) through an archive-tape glitch. */
const ALARM_CUT = ALERT_CUT + SCENES[3].dur;
const ALARM_HALF = 0.6;
/** Every cut that has a crafted transition; the caption dips out and back in across each. */
const CRAFTED_CUTS = [PLUNGE_CUT, ALERT_CUT, ALARM_CUT];
const easeInOut = (u: number) => u * u * (3 - 2 * u);
const easeOut = (u: number) => 1 - (1 - u) * (1 - u);

function sceneAt(rawT: number): { idx: number; localT: number; dur: number } {
  const t = Math.max(0, rawT);
  let acc = 0;
  for (let i = 0; i < SCENES.length; i++) {
    const dur = SCENES[i].dur;
    if (t < acc + dur || i === SCENES.length - 1) {
      return { idx: i, localT: Math.min(dur, t - acc), dur };
    }
    acc += dur;
  }
  return { idx: 0, localT: 0, dur: SCENES[0].dur };
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  col: string;
  phase: number;
}

interface SplashDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  col: string;
  life: number;
  maxLife: number;
}

interface FlashPop {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

interface Bubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  fore: boolean;
}

/**
 * True when the Cold Open should appear before the Title Screen: every time the game loads (a first
 * visit, a refresh or a new tab), unless the address asks to skip it (`?intro=0`) or goes straight
 * to a screen (`?preview=` or `?seed=`). It opens on its "Press to board" plaque, which also offers
 * a skip straight to the Title Screen.
 */
const S3_HANDS_X = 435;
const S3_HANDS_Y = 205;
const S3_HANDS_W = 430;
const S3_HANDS_H = 285;

/**
 * Cinematic 3-Scene Multi-Layered Cold Open ("The Keynote vs. The Keel"):
 *  - Mode 'gate': riveted brass archive plaque ("▶ PRESS TO BOARD") over a calm night sea with a
 *    lullaby, shown every time the opening is (every load, or a replay); boarding unlocks WebAudio
 *  - Mode 'playing': 3 multi-plane 1376x768 pixel-art scenes + live 60fps Canvas FX & procedural score
 *  - Handoff: lightning flash whites out Scene 3 and reveals TitleScreen's live chopper crane-down (Beat 4)
 */
export class ColdOpen {
  private rootEl: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null = null;
  private workQueue = new FrameTaskQueue(6);
  private mode: 'hidden' | 'gate' | 'playing' | 'handoff' = 'hidden';
  private rafId: number | null = null;
  private lastNow = 0;
  private elapsed = 0;
  private gateTime = 0;
  /** The gate's sea and sky (the title's own, without the distress flare). */
  private gateSea = (() => {
    const sea = new TitleParallaxBackdrop();
    sea.showFlare = false;
    return sea;
  })();
  private currentSceneIdx = -1;
  private reducedMotion = false;

  // Loaded WebP layers
  private imgs: Record<string, HTMLImageElement> = {};
  private loaded: Record<string, boolean> = {};
  /** Extracted dark silhouette pixels in front of Scene 3's projector screen so raised hands occlude the chart. */
  private s3HandsMask: HTMLCanvasElement | null = null;
  /** Half-res (688x384 = exact 2x2 pixel grid) offscreen buffer for hull-masked woven caustics (#9). */
  private s2CausticCanvas: HTMLCanvasElement | null = null;
  /** Half-res (688x384 = exact 2x2 pixel grid) cached steel instrument housings for Scene 2 bridge. */
  private sbPanelsCanvas: HTMLCanvasElement | null = null;
  /** Extracted steering wheel central AI lens + bezel ring recolored for crimson impact & amber alert. */
  private sbWheelRedHub: HTMLCanvasElement | null = null;
  private sbWheelAmberHub: HTMLCanvasElement | null = null;
  /** Half-res (688x384 = exact 2x2 pixel grid) offscreen buffer for floodwater-masked specular reflections. */
  private s3ReflCanvas: HTMLCanvasElement | null = null;
  /** Extracted emerald-green recolored smartphone screen mask for Scene 4 (Board Directive) bonus buzz. */
  private sdPhoneGreenCanvas: HTMLCanvasElement | null = null;
  /** Half-res (688x384 = exact 2x2 pixel grid) offscreen buffer for porthole wave caustics in Scene 4. */
  private sdCausticCanvas: HTMLCanvasElement | null = null;

  // Scene 4 (Board Directive) FX state
  private directiveWaveSlamPlayed = false;
  private directiveOverridePlayed = false;
  private directiveBuzzPlayed = false;
  private directiveReactCount = 0;

  // Scene 1 FX state
  private confetti: ConfettiPiece[] = [];
  private splashDrops: SplashDrop[] = [];
  private flashPops: FlashPop[] = [];
  private bottleShattered = false;

  // Scene 2 (Bridge) FX state
  private bridgeScrapePlayed = false;
  private bridgeCenterCrashPlayed = false;
  private plungeSfxPlayed = false;
  private alertSfxPlayed = false;
  private alarmSfxPlayed = false;

  // Scene 3 (Keel) FX state
  private bubbles: Bubble[] = [];
  private ticketChimePlayed = false;

  // Scene 4 (Incident Room) FX state
  private lastKlaxonBeat = -1;
  private sparkBurst1Played = false;
  private sparkBurst2Played = false;
  private lightningTriggered = false;

  // Procedural WebAudio cleanup handles
  private audioCleanup: Array<() => void> = [];

  // Cached playing-HUD refs & measurements (eliminates 60 Hz querySelector + offsetHeight forced layout thrash)
  private topBarEl: HTMLElement | null = null;
  private botBarEl: HTMLElement | null = null;
  private topBarH = 56;
  private botBarH = 76;
  private exhibitEl: HTMLElement | null = null;
  private kickerEl: HTMLElement | null = null;
  private capTxtEl: HTMLElement | null = null;
  private capWrapEl: HTMLElement | null = null;
  private pipEls: HTMLElement[] = [];
  private pipLastRatio: number[] = [];
  private lastCaptionChars = -1;
  private lastCaptionScene = -1;
  private lastWrapOpacity = '';
  private onKeyBound: (e: KeyboardEvent) => void;
  private onResizeBound: () => void;

  constructor(
    parent: HTMLElement,
    private onComplete: (kind: 'handoff' | 'skip') => void,
    private onMuteChanged: () => void = () => undefined,
    private onPlaybackStart: () => void = () => undefined,
  ) {
    this.rootEl = document.createElement('section');
    this.rootEl.className = 'co-overlay hidden';
    this.rootEl.setAttribute('aria-label', 'Opening sequence');
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'co-canvas';
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    parent.appendChild(this.rootEl);

    this.onKeyBound = (e) => this.onKey(e);
    this.onResizeBound = () => this.visible && this.syncCanvasSize();
    window.addEventListener('keydown', this.onKeyBound, true);
    window.addEventListener('resize', this.onResizeBound);
  }

  public dispose(): void {
    this.hide();
    this.workQueue.dispose();
    window.removeEventListener('keydown', this.onKeyBound, true);
    window.removeEventListener('resize', this.onResizeBound);
    for (const c of [
      this.s3HandsMask,
      this.s2CausticCanvas,
      this.sbPanelsCanvas,
      this.sbWheelRedHub,
      this.sbWheelAmberHub,
      this.s3ReflCanvas,
      this.sdPhoneGreenCanvas,
      this.sdCausticCanvas,
      this.canvas,
    ]) {
      if (c) {
        c.width = 0;
        c.height = 0;
      }
    }
    this.s3HandsMask = null;
    this.s2CausticCanvas = null;
    this.sbPanelsCanvas = null;
    this.sbWheelRedHub = null;
    this.sbWheelAmberHub = null;
    this.s3ReflCanvas = null;
    this.sdPhoneGreenCanvas = null;
    this.sdCausticCanvas = null;
    this.rootEl.remove();
  }

  public get visible(): boolean {
    return this.mode !== 'hidden';
  }

  private preloadKeys(names: readonly string[]): void {
    for (const key of names) {
      if (this.imgs[key]) continue;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.loaded[key] = true;
        if (key === 's3_room') this.workQueue.enqueue(() => this.buildScene3HandsMask(img));
        if (key === 'sb_bridge') this.workQueue.enqueue(() => this.buildBridgeWheelAlertMasks(img));
        if (key === 'sd_cabin') this.workQueue.enqueue(() => this.buildCabinPhoneMask(img));
      };
      img.src = `assets/intro/${key}.webp?v=15`;
      this.imgs[key] = img;
    }
  }

  /** Gate only preloads Scene 1 so players skipping straight to Title don't download Scenes 2–5. */
  private preloadGateAssets(): void {
    this.preloadKeys(['s1_sky', 's1_ship', 's1_crowd']);
  }

  /** Called on Board so Scenes 2–5 stream in during the 950ms plaque fade & Scene 1. */
  private preloadRemainingAssets(): void {
    this.preloadKeys([
      'sb_icebergs',
      'sb_bridge',
      'sb_mug',
      's2_abyss',
      's2_hull',
      's2_girders',
      'sd_cabin',
      'sd_picture',
      's3_storm',
      's3_room',
      's3_flood',
    ]);
  }

  /**
   * Extracts manager silhouette pixels (luma < 32) overlapping the projector screen region
   * tightly cropped to 430x285 (88% less backing store than a full 1376x768 canvas) so
   * animated green/red chart lines pass cleanly behind raised hands and heads.
   */
  private buildScene3HandsMask(roomImg: HTMLImageElement): void {
    const c = document.createElement('canvas');
    c.width = S3_HANDS_W;
    c.height = S3_HANDS_H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(roomImg, S3_HANDS_X, S3_HANDS_Y, S3_HANDS_W, S3_HANDS_H, 0, 0, S3_HANDS_W, S3_HANDS_H);
    const imgData = ctx.getImageData(0, 0, S3_HANDS_W, S3_HANDS_H);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) {
        d[i + 3] = 0;
        continue;
      }
      const luma = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      // Keep only dark silhouette pixels (hands, heads, laptop backs); clear teal screen pixels
      if (luma > 26 || d[i + 1] > d[i] + 18) {
        d[i + 3] = 0;
      } else {
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    this.s3HandsMask = c;
  }

  /**
   * Extracts the cyan pixels of the steering wheel's central AI lens & segmented bezel ring
   * around (687.5, 573.5) so impact cleanly shifts the wheel light from cyan -> crimson -> amber.
   */
  private buildBridgeWheelAlertMasks(bridgeImg: HTMLImageElement): void {
    const rx = 656;
    const ry = 542;
    const rw = 64;
    const rh = 64;
    const srcC = document.createElement('canvas');
    srcC.width = rw;
    srcC.height = rh;
    const sctx = srcC.getContext('2d', { willReadFrequently: true });
    if (!sctx) return;
    sctx.drawImage(bridgeImg, rx, ry, rw, rh, 0, 0, rw, rh);
    const src = sctx.getImageData(0, 0, rw, rh).data;

    const makeTinted = (mode: 'red' | 'amber'): HTMLCanvasElement => {
      const c = document.createElement('canvas');
      c.width = rw;
      c.height = rh;
      const ctx = c.getContext('2d')!;
      const out = ctx.createImageData(rw, rh);
      const d = out.data;
      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) {
          const wx = rx + x;
          const wy = ry + y;
          if (Math.hypot(wx - 687.5, wy - 573.5) > 25.5) continue;
          const i = (y * rw + x) * 4;
          const r = src[i];
          const g = src[i + 1];
          const b = src[i + 2];
          const a = src[i + 3];
          if (a < 200 || b <= r + 20 || g <= r + 20) continue;
          const peak = Math.max(g, b) / 255;
          if (mode === 'red') {
            d[i] = Math.min(255, Math.round(135 + peak * 120));
            d[i + 1] = Math.round(peak * peak * 88);
            d[i + 2] = Math.round(peak * peak * 76);
          } else {
            d[i] = Math.min(255, Math.round(145 + peak * 110));
            d[i + 1] = Math.min(255, Math.round(58 + peak * 168));
            d[i + 2] = Math.round(peak * peak * 56);
          }
          d[i + 3] = 255;
        }
      }
      ctx.putImageData(out, 0, 0);
      return c;
    };

    this.sbWheelRedHub = makeTinted('red');
    this.sbWheelAmberHub = makeTinted('amber');
  }

  /**
   * Extracts the angled cyan smartphone screen on the desk in `sd_cabin.webp` (x=494..660, y=636..706)
   * so when the Board Directive lands, the manager's phone lights up bright payout emerald green.
   */
  private buildCabinPhoneMask(cabinImg: HTMLImageElement): void {
    const rx = 494;
    const ry = 636;
    const rw = 168;
    const rh = 72;
    const c = document.createElement('canvas');
    c.width = rw;
    c.height = rh;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(cabinImg, rx, ry, rw, rh, 0, 0, rw, rh);
    const imgData = ctx.getImageData(0, 0, rw, rh);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const a = d[i + 3];
      if (a < 200 || g < 165 || b < 165 || r > 150) {
        d[i + 3] = 0;
        continue;
      }
      const peak = Math.max(g, b) / 255;
      d[i] = Math.round(36 + peak * 58);
      d[i + 1] = Math.min(255, Math.round(165 + peak * 90));
      d[i + 2] = Math.round(88 + peak * 62);
      d[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    this.sdPhoneGreenCanvas = c;
  }

  /**
   * Show the Cold Open. It always opens on its "Press to board" plaque, on every load and when
   * replayed from the Title Screen's 🎬 Intro button alike, and plays when that is pressed.
   */
  public show(): void {
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.preloadGateAssets();
    this.stopAudio();
    this.canvas.style.opacity = '';
    this.rootEl.classList.remove('hidden', 'flash-handoff');
    this.mode = 'gate';
    this.gateTime = 0;
    this.renderGateDom();
    this.syncCanvasSize();
    this.startLoop();
    // A calm lullaby while the gate waits (heard once the browser allows sound: after any click or
    // key press, so straight away on a replay from the Title Screen).
    music.play('gate');
  }

  public hide(): void {
    this.stopLoop();
    this.stopAudio();
    this.mode = 'hidden';
    this.topBarEl = null;
    this.botBarEl = null;
    this.exhibitEl = null;
    this.kickerEl = null;
    this.capTxtEl = null;
    this.capWrapEl = null;
    this.pipEls = [];
    this.pipLastRatio = [];
    this.rootEl.classList.add('hidden');
    this.rootEl.classList.remove('flash-handoff');
    this.canvas.style.opacity = '';
    this.rootEl.innerHTML = '';
  }

  /**
   * Board: the plaque fades and sinks away while the sea dims to black and the lullaby fades out, then
   * the first scene fades up from black (see coldOpen.css). Straight in with reduced motion.
   */
  private board(): void {
    if (this.mode !== 'gate' || this.rootEl.classList.contains('boarding')) return;
    sfx.click();
    music.stop();
    this.preloadRemainingAssets();
    if (this.reducedMotion) {
      this.beginPlayback();
      return;
    }
    this.rootEl.classList.add('boarding');
    window.setTimeout(() => {
      if (this.mode === 'gate') this.beginPlayback();
    }, 950);
  }

  private beginPlayback(): void {
    // The opening has its own score.
    music.stop();
    this.mode = 'playing';
    this.elapsed = 0;
    this.currentSceneIdx = -1;
    this.initParticles();
    this.renderPlayingDom();
    this.syncCanvasSize();
    this.startLoop();
    this.onPlaybackStart();
    this.rootEl.querySelector<HTMLButtonElement>('#co-btn-skip')?.focus({ preventScroll: true });
  }

  private skip(): void {
    if (this.mode === 'hidden' || this.mode === 'handoff') return;
    sfx.click();
    this.hide();
    this.onComplete('skip');
  }

  private triggerLightningHandoff(): void {
    if (this.mode === 'handoff') return;
    this.mode = 'handoff';
    this.stopAudio();
    // Play crisp thunderclap as lightning bridges Scene 3 into TitleScreen's hovering chopper!
    this.playThunderBridge();
    this.rootEl.classList.add('flash-handoff');
    // Remove letterbox bars so only the fading white lightning canvas sits over the live Title Screen
    this.rootEl.querySelectorAll('.co-bar').forEach((el) => el.remove());

    // Mount TitleScreen underneath at peak white-out with chopper crane-down active!
    this.onComplete('handoff');

    // Fill the opaque canvas white once and fade via compositor-only CSS opacity (zero per-frame canvas redraws).
    const ctx = this.ctx ?? this.canvas.getContext('2d', { alpha: false });
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#f0f9ff';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    this.canvas.style.opacity = '1';

    const fadeDur = this.reducedMotion ? 180 : 520;
    const t0 = performance.now();
    const fadeTick = (now: number) => {
      if (this.mode !== 'handoff') return;
      const u = Math.min(1, (now - t0) / fadeDur);
      const alpha = (1 - u) * (1 - u);
      this.canvas.style.opacity = alpha.toFixed(3);
      if (u < 1) {
        this.rafId = window.requestAnimationFrame(fadeTick);
      } else {
        this.hide();
      }
    };
    this.stopLoop();
    this.rafId = window.requestAnimationFrame(fadeTick);
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.visible || this.mode === 'handoff' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      e.stopPropagation();
      this.handleMuteToggle();
      return;
    }
    if (this.mode === 'gate') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        this.board();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.skip();
      }
      return;
    }
    if (this.mode === 'playing' && (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      e.stopPropagation();
      this.skip();
    }
  }

  private handleMuteToggle(): void {
    const nowMuted = toggleMute();
    if (nowMuted) this.stopAudio();
    this.onMuteChanged();
    const btn = this.rootEl.querySelector<HTMLButtonElement>('#co-btn-mute');
    if (btn) {
      btn.classList.toggle('muted', nowMuted);
      btn.textContent = nowMuted ? '🔇 Muted' : '🔊 Audio';
    }
  }

  // ------------------------------------------------------------------ DOM

  private renderGateDom(): void {
    const muted = isMuted();
    this.rootEl.dataset.mode = 'gate';
    this.rootEl.classList.remove('boarding');
    this.rootEl.innerHTML = '';
    this.rootEl.appendChild(this.canvas);

    const topUtils = document.createElement('div');
    topUtils.className = 'ts-top-utils';
    topUtils.innerHTML = `<button class="ts-util-pill ${muted ? 'muted' : ''}" id="co-btn-mute">${muted ? '🔇 Muted' : '🔊 Audio'}</button>`;
    this.rootEl.appendChild(topUtils);

    const gate = document.createElement('div');
    gate.className = 'co-gate-stage';
    gate.innerHTML = `
      <div class="co-plaque">
        <span class="ts-rivet tl"></span><span class="ts-rivet tr"></span>
        <span class="ts-rivet bl"></span><span class="ts-rivet br"></span>
        <div class="co-plaque-kicker">★ SYNERGY CRUISE LINES · INCIDENT ARCHIVE ★</div>
        <h1 class="co-plaque-title"><span class="co-ini">L</span>ARGE <span class="co-ini">L</span>EAKAGE <span class="co-ini">M</span>ODEL</h1>
        <div class="co-plaque-sub">Exhibit A — How the world’s first 100% vibe-coded cruise ship met the North Atlantic.</div>
        <button class="co-board-btn" id="co-btn-board">▶ PRESS TO BOARD</button>
        <button class="co-skip-link" id="co-btn-gate-skip">Skip straight to Title Screen ⏭</button>
      </div>`;
    this.rootEl.appendChild(gate);

    this.rootEl.querySelector('#co-btn-mute')?.addEventListener('click', () => this.handleMuteToggle());
    const boardBtn = this.rootEl.querySelector<HTMLButtonElement>('#co-btn-board');
    boardBtn?.addEventListener('click', () => this.board());
    this.rootEl.querySelector('#co-btn-gate-skip')?.addEventListener('click', () => this.skip());
    boardBtn?.focus({ preventScroll: true });
  }

  private renderPlayingDom(): void {
    const muted = isMuted();
    this.rootEl.dataset.mode = 'playing';
    this.rootEl.classList.remove('boarding');
    this.rootEl.dataset.scene = '0';
    this.rootEl.innerHTML = '';
    this.rootEl.appendChild(this.canvas);

    const topBar = document.createElement('div');
    topBar.className = 'co-bar co-bar-top';
    topBar.innerHTML = `
      <div class="co-exhibit-tag">
        <span class="co-rec-dot" aria-hidden="true"></span>
        <span id="co-exhibit-txt">${SCENES[0].exhibit}</span>
      </div>
      <div class="co-top-actions">
        <button class="ts-util-pill ${muted ? 'muted' : ''}" id="co-btn-mute">${muted ? '🔇 Muted' : '🔊 Audio'}</button>
        <button class="ts-util-pill" id="co-btn-skip" title="Skip opening sequence (Esc / Space)">⏭ Skip</button>
      </div>`;
    this.rootEl.appendChild(topBar);

    const botBar = document.createElement('div');
    botBar.className = 'co-bar co-bar-bottom';
    botBar.innerHTML = `
      <div class="co-caption-wrap" aria-live="polite">
        <span class="co-caption-kicker" id="co-cap-kicker">${SCENES[0].kicker}</span>
        <div class="co-caption-text" id="co-cap-txt">${SCENES[0].caption}</div>
      </div>
      <div class="co-pips" aria-hidden="true">
        ${SCENES.map((_, i) => `<div class="co-pip"><div class="co-pip-fill" data-pip="${i}"></div></div>`).join('')}
      </div>`;
    this.rootEl.appendChild(botBar);

    // Cache HUD references & bar heights once instead of querying/measuring DOM every rAF tick.
    this.topBarEl = topBar;
    this.botBarEl = botBar;
    this.exhibitEl = topBar.querySelector<HTMLElement>('#co-exhibit-txt');
    this.kickerEl = botBar.querySelector<HTMLElement>('#co-cap-kicker');
    this.capTxtEl = botBar.querySelector<HTMLElement>('#co-cap-txt');
    this.capWrapEl = botBar.querySelector<HTMLElement>('.co-caption-wrap');
    this.pipEls = Array.from(botBar.querySelectorAll<HTMLElement>('[data-pip]'));
    this.pipLastRatio = this.pipEls.map(() => -1);
    this.lastCaptionChars = -1;
    this.lastCaptionScene = -1;
    this.lastWrapOpacity = '';
    this.measureLetterboxBars();

    this.rootEl.querySelector('#co-btn-mute')?.addEventListener('click', () => this.handleMuteToggle());
    this.rootEl.querySelector('#co-btn-skip')?.addEventListener('click', () => this.skip());
  }

  private measureLetterboxBars(): void {
    this.topBarH = this.topBarEl?.offsetHeight || 56;
    this.botBarH = this.botBarEl?.offsetHeight || 76;
  }

  private updateHudForTime(rawT: number): void {
    const { idx, localT, dur } = sceneAt(rawT);

    if (idx !== this.currentSceneIdx) {
      this.currentSceneIdx = idx;
      this.rootEl.dataset.scene = String(idx);
      const meta = SCENES[idx];
      if (this.exhibitEl) this.exhibitEl.textContent = meta.exhibit;
      if (this.kickerEl) this.kickerEl.textContent = meta.kicker;
      this.onEnterScene(idx);
    }

    // Typewriter reveal: only touch textContent when the visible character count actually advances.
    const typeSpan = idx === 1 || idx === 3 ? 2.85 : 2.4;
    const fullText = SCENES[idx].caption;
    const chars = this.reducedMotion ? fullText.length : Math.min(fullText.length, Math.floor((localT / typeSpan) * fullText.length) + 1);
    if (this.capTxtEl && (chars !== this.lastCaptionChars || idx !== this.lastCaptionScene)) {
      this.lastCaptionChars = chars;
      this.lastCaptionScene = idx;
      this.capTxtEl.textContent = fullText.slice(0, chars);
    }

    // The caption dips out and back in across each crafted transition.
    if (this.capWrapEl) {
      let fromCut = Infinity;
      for (let i = 0; i < CRAFTED_CUTS.length; i++) {
        const d = Math.abs(rawT - CRAFTED_CUTS[i]);
        if (d < fromCut) fromCut = d;
      }
      const nextOp = fromCut < 0.55 ? (fromCut / 0.55).toFixed(2) : '';
      if (nextOp !== this.lastWrapOpacity) {
        this.lastWrapOpacity = nextOp;
        this.capWrapEl.style.opacity = nextOp;
      }
    }

    // Update scene progress pips via compositor-only scaleX (zero layout invalidation per frame).
    for (let i = 0; i < this.pipEls.length; i++) {
      const ratio = i < idx ? 1 : i > idx ? 0 : Math.min(1, Math.max(0, localT / dur));
      const quant = Math.round(ratio * 1000) / 1000;
      if (quant !== this.pipLastRatio[i]) {
        this.pipLastRatio[i] = quant;
        this.pipEls[i].style.transform = `scaleX(${quant})`;
      }
    }
  }

  // ------------------------------------------------------------------ PARTICLES & SCENE EVENTS

  private initParticles(): void {
    this.bottleShattered = false;
    this.bridgeScrapePlayed = false;
    this.bridgeCenterCrashPlayed = false;
    this.plungeSfxPlayed = false;
    this.alertSfxPlayed = false;
    this.alarmSfxPlayed = false;
    this.ticketChimePlayed = false;
    this.directiveWaveSlamPlayed = false;
    this.directiveOverridePlayed = false;
    this.directiveBuzzPlayed = false;
    this.directiveReactCount = 0;
    this.lastKlaxonBeat = -1;
    this.sparkBurst1Played = false;
    this.sparkBurst2Played = false;
    this.lightningTriggered = false;
    this.splashDrops = [];

    const cols = ['#fde047', '#38bdf8', '#f472b6', '#34d399', '#fb923c', '#ffffff'];
    this.confetti = Array.from({ length: 64 }, (_, i) => ({
      x: (i * 197) % SCENE_W,
      y: ((i * 113) % SCENE_H) - 120,
      vx: -12 + (i % 7) * 4,
      vy: 22 + (i % 5) * 8,
      w: i % 3 === 0 ? 6 : 4,
      h: 4,
      col: cols[i % cols.length],
      phase: i * 0.7,
    }));

    // Smartphone camera flash coordinates across s1_crowd bottom silhouette band
    const flashXs = [74, 424, 594, 756, 862, 1018, 1126, 1272];
    this.flashPops = flashXs.map((x, i) => ({
      x,
      y: 652 + (i % 3) * 16,
      life: (i * 0.55) % 1.9,
      maxLife: 1.9,
    }));

    // Scene 2 rising bubbles (crack stream + deep foreground drift)
    this.bubbles = Array.from({ length: 84 }, (_, i) => {
      const fore = i < 16;
      return {
        x: fore ? (i * 97) % SCENE_W : 685 + ((i * 29) % 70) - 25,
        y: fore ? (i * 67) % SCENE_H : 395 - ((i * 41) % 360),
        vx: fore ? 8 + (i % 4) * 3.5 : 32 + (i % 7) * 6,
        vy: fore ? -46 - (i % 5) * 11 : -78 - (i % 6) * 15,
        r: fore ? 7 + (i % 4) * 3 : 2 + (i % 5) * 2,
        fore,
      };
    });
  }

  private spawnChampagneSplash(): void {
    const ox = 1082;
    const oy = 308;
    const cols = ['#ffffff', '#fef9c3', '#fde68a', '#22c55e'];
    for (let i = 0; i < 28; i++) {
      const ang = -2.6 + (i / 28) * 3.8 + (i % 5) * 0.08;
      const spd = 46 + (i % 7) * 24;
      const isGlass = i % 7 === 0;
      this.splashDrops.push({
        x: ox + Math.cos(ang) * 12,
        y: oy + Math.sin(ang) * 12,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 44,
        size: i % 3 === 0 ? 8 : 4,
        col: isGlass ? '#22c55e' : cols[i % 3],
        life: 0,
        maxLife: 1.05 + (i % 5) * 0.22,
      });
    }
  }

  private onEnterScene(idx: number): void {
    this.stopAudio();
    if (idx === 0) this.playScene1Audio();
    else if (idx === 1) this.playSceneBridgeAudio();
    else if (idx === 2) this.playScene2Audio();
    else if (idx === 3) this.playSceneDirectiveAudio();
    else if (idx === 4) this.playScene3Audio();
  }

  // ------------------------------------------------------------------ RENDER LOOP

  private syncCanvasSize(): void {
    const cssW = Math.max(320, window.innerWidth);
    const cssH = Math.max(240, window.innerHeight);
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const fbW = Math.round(cssW * dpr);
    const fbH = Math.round(cssH * dpr);
    if (this.canvas.width !== fbW || this.canvas.height !== fbH) {
      this.canvas.width = fbW;
      this.canvas.height = fbH;
    }
    if (this.mode === 'playing') this.measureLetterboxBars();
  }

  private startLoop(): void {
    this.stopLoop();
    this.lastNow = performance.now();
    const tick = (now: number) => {
      if (this.mode !== 'gate' && this.mode !== 'playing') return;
      const dt = Math.max(0, Math.min(0.05, (now - this.lastNow) / 1000));
      this.lastNow = Math.max(this.lastNow, now);

      if (this.mode === 'gate') {
        this.gateTime += dt;
        this.drawGateBackdrop(this.gateTime, dt);
      } else if (this.mode === 'playing') {
        this.elapsed += dt;
        if (this.elapsed >= TOTAL_DUR) {
          this.triggerLightningHandoff();
          return;
        }
        this.updateHudForTime(this.elapsed);
        this.drawPlayingScene(this.elapsed, dt);
      }
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /**
   * The gate's backdrop: the game's own night at sea (moon, aurora, clouds, icebergs and rolling
   * waves), calm and clear: no rain, lightning, flare or ship.
   */
  private drawGateBackdrop(t: number, dt: number): void {
    const ctx = this.ctx ?? (this.ctx = this.canvas.getContext('2d', { alpha: false }));
    if (!ctx) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const cssW = w / dpr;
    const cssH = h / dpr;
    // The painted scene is 1376 x 768, fitted to the window's height with the sea along the bottom edge.
    const { scale, offX, offY } = TitleParallaxBackdrop.frame(cssW, cssH);
    const sea = this.gateSea;
    sea.setExtents(-offX / scale - 40, -offY / scale - 40, (cssW - offX) / scale + 40);
    const tr = sea.stepAndComputeTransform(t, dt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#040814';
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
    ctx.imageSmoothingEnabled = false;
    sea.drawBackgroundAndBehindShipOcean(ctx, t, tr);
    sea.drawHullContactAndForegroundWaves(ctx, t, tr, false);
  }

  private drawPlayingScene(rawT: number, dt: number): void {
    const ctx = this.ctx ?? (this.ctx = this.canvas.getContext('2d', { alpha: false }));
    if (!ctx) return;

    const t = Math.max(0, rawT);
    const fbW = this.canvas.width;
    const fbH = this.canvas.height;
    const dpr = fbW / Math.max(1, window.innerWidth);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, fbW, fbH);

    // Frame the 1376x768 cinema canvas inside the aperture between the cached top and bottom letterbox bars
    const topPx = this.topBarH * dpr;
    const botPx = this.botBarH * dpr;
    const availH = Math.max(120, fbH - topPx - botPx);

    // Fitted whole inside the aperture, like a film: a wider window shows dark bars at the sides, a
    // taller one (a phone) dark bars above and below, and no part of the scene is ever cut off.
    const scale = Math.min(fbW / SCENE_W, availH / SCENE_H);
    const offX = (fbW - SCENE_W * scale) * 0.5;
    const offY = topPx + (availH - SCENE_H * scale) * 0.5;
    const clipX = Math.max(0, Math.floor(offX));
    const clipY = Math.max(topPx, Math.floor(offY));

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, clipY, fbW - 2 * clipX, Math.min(availH, Math.ceil(SCENE_H * scale)));
    ctx.clip();
    ctx.translate(offX, offY);
    ctx.scale(scale, scale);
    ctx.imageSmoothingEnabled = false;

    const { idx, localT } = sceneAt(t);

    // The dive from the Autopilot Bridge (scene 2) to Below the Keel (scene 3): p runs -1..1 across
    // the cut. The camera tilts down through it, so both scenes drift upward and are slightly enlarged.
    const p = (t - PLUNGE_CUT) / PLUNGE_HALF;
    const diving = Math.abs(p) < 1;
    if (diving && !this.reducedMotion) {
      const along = p < 0 ? -easeInOut(1 + p) : 1 - easeOut(p); // -1 at the cut from above, +1 just after
      const camY = along * 48;
      const zoom = 1 + 0.08 * (1 - Math.abs(p));
      ctx.save();
      ctx.translate(SCENE_W / 2, SCENE_H / 2 + camY);
      ctx.scale(zoom, zoom);
      ctx.translate(-SCENE_W / 2, -SCENE_H / 2);
    }

    // The zoom-through from the keel to the stateroom (see ZOOM_IN_DUR).
    const toAlert = t - ALERT_CUT;
    let zoom = 1;
    let focus = KEEL_CARD_END;
    let depth = 1;
    if (!this.reducedMotion && idx === 2 && toAlert > -ZOOM_IN_DUR) {
      const u = (toAlert + ZOOM_IN_DUR) / ZOOM_IN_DUR;
      depth = u * u; // gathering speed
      zoom = Math.pow(ZOOM_IN_DEPTH, depth);
    } else if (!this.reducedMotion && idx === 3 && toAlert < ZOOM_OUT_DUR) {
      const v = toAlert / ZOOM_OUT_DUR;
      depth = (1 - v) * (1 - v); // leaving at speed, easing to rest
      zoom = Math.pow(ZOOM_OUT_DEPTH, depth);
      focus = SEV0_BADGE;
    }
    const zooming = zoom > 1.0001;
    if (zooming) {
      ctx.save();
      ctx.translate(SCENE_W / 2, SCENE_H / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-(SCENE_W / 2 + (focus.x - SCENE_W / 2) * depth), -(SCENE_H / 2 + (focus.y - SCENE_H / 2) * depth));
    }

    if (idx === 0) this.renderScene1Keynote(ctx, localT, dt);
    else if (idx === 1) this.renderSceneBridgeAutopilot(ctx, localT, dt);
    else if (idx === 2) this.renderScene2Keel(ctx, localT, dt);
    else if (idx === 3) this.renderSceneDirective(ctx, localT - S4_LEAD, dt);
    else this.renderScene3Incident(ctx, localT, dt);
    if (zooming) ctx.restore();

    if (diving) {
      if (!this.reducedMotion) ctx.restore();
      if (p >= -0.45 && !this.plungeSfxPlayed) {
        this.plungeSfxPlayed = true;
        this.playWaterPlungeSfx();
      }
      this.drawDiveTransition(ctx, p, t);
    }

    if (idx === 2 && toAlert > -ZOOM_IN_DUR && !this.alertSfxPlayed) {
      this.alertSfxPlayed = true;
      this.playZoomThroughSfx();
    }

    // With reduced motion, the two later transitions are a plain fade through the dark.
    if (this.reducedMotion) {
      const d = Math.min(Math.abs(t - ALERT_CUT), Math.abs(t - ALARM_CUT));
      if (d < 0.5) {
        ctx.fillStyle = `rgba(3, 7, 18, ${(1 - d / 0.5).toFixed(3)})`;
        ctx.fillRect(-40, -40, SCENE_W + 80, SCENE_H + 80);
      }
    }

    ctx.restore();

    // Keel -> stateroom: a radial zoom blur and red alarm flash hide the cut at the zoom's fastest.
    const blur = 1 - Math.abs(t - ALERT_CUT) / ZOOM_BLUR_HALF;
    if (!this.reducedMotion && blur > 0) this.drawZoomBlur(ctx, blur, topPx, availH, fbW);

    // Stateroom -> war room: the archive tape tears, flashes red and settles (in screen pixels).
    const g = (t - ALARM_CUT) / ALARM_HALF;
    if (!this.reducedMotion && Math.abs(g) < 1) {
      if (g >= -0.5 && !this.alarmSfxPlayed) {
        this.alarmSfxPlayed = true;
        this.playTapeGlitchSfx();
      }
      this.drawAlarmGlitch(ctx, g, t, topPx, availH, fbW);
    }
  }

  /**
   * The zoom-through's blur (b: 1 at the cut, 0 at ZOOM_BLUR_HALF either side): the frame smeared
   * outward from its centre in a few faint enlarged copies, washed with the alarm's red. Drawn in
   * screen pixels over the cinema aperture.
   */
  private drawZoomBlur(ctx: CanvasRenderingContext2D, b: number, top: number, h: number, w: number): void {
    const e = b * b * (3 - 2 * b);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(0, top, w, h);
    ctx.clip();
    const cx = w / 2;
    const cy = top + h / 2;
    for (let i = 1; i <= 3; i++) {
      const k = 1 + 0.045 * i * e;
      ctx.globalAlpha = 0.3 * e;
      ctx.drawImage(this.canvas, 0, top, w, h, cx - (w / 2) * k, cy - (h / 2) * k, w * k, h * k);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(239, 68, 68, ${(0.38 * Math.pow(e, 1.5)).toFixed(3)})`;
    ctx.fillRect(0, top, w, h);
    ctx.restore();
  }

  /**
   * The archive tape tears between the stateroom and the war room: g runs -1..1 across the cut. Slices
   * of the picture shear sideways, scanlines and static build to a red alarm flash at the cut, and
   * the war room settles out of the red wash. Drawn in screen pixels over the cinema aperture.
   */
  private drawAlarmGlitch(ctx: CanvasRenderingContext2D, g: number, t: number, top: number, h: number, w: number): void {
    const I = Math.pow(1 - Math.abs(g), 1.6);
    const frame = Math.floor(t * 24);
    const rnd = (n: number) => {
      const x = Math.sin(n * 127.1 + frame * 311.7) * 43758.5453;
      return x - Math.floor(x);
    };
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(0, top, w, h);
    ctx.clip();
    ctx.imageSmoothingEnabled = false;
    // Torn slices.
    for (let i = 0; i < 16; i++) {
      if (rnd(i) > I * 1.1) continue;
      const sh = Math.max(2, Math.round((4 + rnd(i + 40) * 46) * (h / 640)));
      const y = Math.round(top + rnd(i + 80) * (h - sh));
      const dx = Math.round((rnd(i + 120) - 0.5) * 2 * I * w * 0.09);
      ctx.drawImage(this.canvas, 0, y, w, sh, dx, y, w, sh);
    }
    // Red alarm wash: building into the cut, then draining off the war room.
    const red = g < 0 ? 0.3 * I * (0.7 + 0.3 * Math.sin(t * 40)) : 0.5 * Math.pow(1 - g, 1.4);
    ctx.fillStyle = `rgba(220, 38, 38, ${red.toFixed(3)})`;
    ctx.globalCompositeOperation = 'screen';
    ctx.fillRect(0, top, w, h);
    ctx.globalCompositeOperation = 'source-over';
    // Scanlines.
    const step = Math.max(3, Math.round(h / 180));
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.32 * I).toFixed(3)})`;
    for (let y = top; y < top + h; y += step * 2) ctx.fillRect(0, y, w, step);
    // Static right around the cut.
    const snow = Math.max(0, 1 - Math.abs(g) / 0.3);
    if (snow > 0) {
      const b = Math.max(3, Math.round(w / 260));
      for (let i = 0; i < 900; i++) {
        const v = Math.floor(rnd(i + 200) * 255);
        ctx.fillStyle = `rgba(${v}, ${v}, ${v}, ${(0.55 * snow).toFixed(3)})`;
        ctx.fillRect(Math.floor(rnd(i + 1300) * w), Math.floor(top + rnd(i + 2600) * h), b * (1 + Math.floor(rnd(i + 3900) * 4)), b);
      }
      ctx.fillStyle = `rgba(254, 226, 226, ${(0.35 * snow).toFixed(3)})`;
      ctx.fillRect(0, top, w, h);
    }
    ctx.restore();
  }

  /**
   * The dive between the bridge and the keel. Before the cut (p < 0) the sea rises up the frame over
   * the bridge, its surface rolling, the bridge dimming behind murky water. At the cut the frame is
   * fully under. After it (p > 0) the murk clears onto the keel while bubbles stream up past. With
   * reduced motion it is a plain fade through deep blue.
   */
  private drawDiveTransition(ctx: CanvasRenderingContext2D, p: number, t: number): void {
    ctx.save();
    if (this.reducedMotion) {
      ctx.fillStyle = `rgba(3, 17, 36, ${(1 - Math.abs(p)).toFixed(3)})`;
      ctx.fillRect(-40, -40, SCENE_W + 80, SCENE_H + 80);
      ctx.restore();
      return;
    }
    // Where the surface is: from below the frame up to above it at the cut, then gone.
    const line = p < 0 ? SCENE_H + 40 - easeInOut(1 + p) * (SCENE_H + 140) : -100;
    const murk = p < 0 ? 0.35 + 0.57 * easeInOut(1 + p) : 0.92 * (1 - easeOut(p));
    const top = Math.max(-40, line);
    if (top < SCENE_H + 40) {
      const g = ctx.createLinearGradient(0, top, 0, SCENE_H + 40);
      g.addColorStop(0, `rgba(14, 116, 144, ${(murk * 0.7).toFixed(3)})`);
      g.addColorStop(0.35, `rgba(8, 47, 73, ${murk.toFixed(3)})`);
      g.addColorStop(1, `rgba(3, 17, 36, ${Math.min(1, murk + 0.06).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(-40, top, SCENE_W + 80, SCENE_H + 80 - top);
    }
    // The rolling surface: 8px pixel columns with a light crest and a darker trough under it.
    if (p < 0 && line > -40) {
      for (let x = -40; x < SCENE_W + 40; x += 8) {
        const y = Math.round((line + Math.sin(x * 0.018 + t * 5.2) * 9 + Math.sin(x * 0.047 - t * 3.1) * 4) / 2) * 2;
        ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
        ctx.fillRect(x, y - 4, 8, 4);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.fillRect(x, y, 8, 6);
      }
    }
    // Bubbles streaming up through the water (only below the surface).
    const fade = p < 0 ? 1 : 1 - easeOut(p) * 0.85;
    for (let i = 0; i < 46; i++) {
      const speed = 260 + ((i * 53) % 220);
      const x = ((i * 97) % (SCENE_W + 60)) - 30 + Math.sin(t * 3 + i) * 6;
      const y = SCENE_H + 40 - ((t * speed + i * 131) % (SCENE_H + 120));
      if (y < top + 8) continue;
      const s = 4 + (i % 3) * 2;
      ctx.fillStyle = `rgba(186, 230, 253, ${(0.55 * fade).toFixed(3)})`;
      ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, s, s);
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.7 * fade).toFixed(3)})`;
      ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, 2, 2);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ SCENE 1: MAIDEN KEYNOTE

  private renderScene1Keynote(ctx: CanvasRenderingContext2D, t: number, dt: number): void {
    const u = Math.min(1, t / SCENE_DUR);
    const motion = this.reducedMotion ? 0 : 1;

    // Trigger champagne shatter at S1_SHATTER_AT so viewers watch the bottle swing unhurriedly into the prow
    const shatterAt = S1_SHATTER_AT;
    if (t >= shatterAt && !this.bottleShattered) {
      this.bottleShattered = true;
      this.spawnChampagneSplash();
      this.playChampagneImpactSfx();
    }

    // Micro camera jolt right at bottle impact
    const impactAge = t - shatterAt;
    const jolt =
      motion && impactAge >= 0 && impactAge < 0.26
        ? Math.sin(impactAge * 65) * (1 - impactAge / 0.26) * 4.5
        : 0;

    // Heroic upward camera tilt + gentle zoom
    const zoom = 1 + u * 0.055 * motion;
    const camPanY = (18 - u * 36) * motion;

    ctx.save();
    ctx.translate(SCENE_W * 0.5 + jolt, SCENE_H * 0.5 + jolt * 0.6);
    ctx.scale(zoom, zoom);
    ctx.translate(-SCENE_W * 0.5, -SCENE_H * 0.5);

    // 1. Background Sky & Harbor Cranes (0.28x parallax)
    const skyY = Math.round(camPanY * 0.28);
    if (this.loaded.s1_sky) {
      ctx.drawImage(this.imgs.s1_sky, 0, skyY);
    }

    // 1b. Living Harbor Sunset Water Reflection Ribbons (behind ship & dock crowd, y = 612..742)
    for (let r = 0; r < 16; r++) {
      const ry = 614 + r * 8 + skyY;
      const phase = t * 2.4 + r * 0.65;
      const rx = 560 + Math.sin(phase) * (28 + r * 3.5);
      const rw = 190 + Math.cos(phase * 0.8) * 65 + r * 12;
      ctx.fillStyle = r % 3 === 0 ? 'rgba(254, 249, 195, 0.42)' : 'rgba(251, 191, 36, 0.28)';
      ctx.fillRect(Math.round(rx / 2) * 2, Math.round(ry / 2) * 2, Math.round(rw / 2) * 2, 2);
    }

    // 1c. Gently Pivoting Golden Sky Searchlight Cones
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const drawSearchlight = (bx: number, by: number, baseAng: number, swaySpd: number) => {
      const ang = baseAng + Math.sin(t * swaySpd) * 0.14 * motion;
      const tx = bx + Math.sin(ang) * 900;
      const ty = by - Math.cos(ang) * 900;
      const sg = ctx.createLinearGradient(bx, by, tx, ty);
      sg.addColorStop(0, 'rgba(254, 240, 138, 0.16)');
      sg.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(bx - 12, by);
      ctx.lineTo(tx - 95, ty);
      ctx.lineTo(tx + 95, ty);
      ctx.lineTo(bx + 12, by);
      ctx.closePath();
      ctx.fill();
    };
    drawSearchlight(210, 620 + skyY, 0.34, 1.3);
    drawSearchlight(1220, 610 + skyY, -0.38, 1.05);
    ctx.restore();

    // 1c-ii. Celebratory 2x2-Grid Pixel-Art Harbor Fireworks (mortars, double-ring bursts, strobe crackle & water reflections)
    this.drawScene1PixelFireworks(ctx, t, skyY, motion);

    // 1d. Warm Sunset Funnel Steam rising from the two smokestacks
    this.drawScene1FunnelSteam(ctx, t, Math.round(camPanY * 0.85), motion);

    // Drifting celebration confetti behind & around the ship
    for (const c of this.confetti) {
      c.x += (c.vx + Math.sin(t * 3 + c.phase) * 14) * dt * motion;
      c.y += c.vy * dt * motion;
      if (c.y > SCENE_H + 20) c.y = -20;
      if (c.x < -20) c.x += SCENE_W + 40;
      if (c.x > SCENE_W + 20) c.x -= SCENE_W + 40;
      ctx.fillStyle = c.col;
      ctx.fillRect(Math.round(c.x / 2) * 2, Math.round(c.y / 2) * 2, c.w, c.h);
    }

    // 2. Midground S.S. Synergy Hull & Glowing "AI" Sign (0.85x parallax, moored in harbor water)
    const shipY = Math.round(camPanY * 0.85);
    this.drawScene1HullWaterlineReflection(ctx, t, shipY, motion);
    if (this.loaded.s1_ship) {
      ctx.drawImage(this.imgs.s1_ship, 0, shipY);
    }

    // Gentle lapping sunset water highlights along the white boot-top waterline
    this.drawScene1WaterlineLap(ctx, t, shipY, motion);

    // Neon cyan/magenta pulse over the "AI" sign atop the bridge (~x=564, y=152)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const aiGlow = ctx.createRadialGradient(564, 152 + shipY, 8, 564, 152 + shipY, 96);
    const pulse = 0.16 + 0.08 * Math.sin(t * 6.2);
    aiGlow.addColorStop(0, `rgba(56, 189, 248, ${pulse.toFixed(3)})`);
    aiGlow.addColorStop(0.55, `rgba(244, 114, 182, ${(pulse * 0.55).toFixed(3)})`);
    aiGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = aiGlow;
    ctx.fillRect(460, 52 + shipY, 210, 200);
    ctx.restore();

    // 2b. Pixel Sunset Bow Rim-Glint & Optical Sunburst Lens Flare (#1)
    this.drawScene1LensFlareAndRim(ctx, t, u, shipY, motion);

    // 2c. Grid-Matched 2x2-Texel Bow Christening + Lingering Champagne Foam Trickle (#3)
    this.drawScene1RibbonAndBottle(ctx, t, dt, shipY);

    // 2d. Warm Stage Footlight Uplighting behind Keynote Podium & Press Risers (#4)
    const crowdY = Math.round(camPanY * 1.48 + u * 16 * motion);
    this.drawScene1StageFootlights(ctx, t, crowdY);

    // 3. Foreground Keynote Podium & Press Crowd Silhouettes (1.48x parallax — drops faster for towering scale)
    if (this.loaded.s1_crowd) {
      ctx.drawImage(this.imgs.s1_crowd, 0, crowdY);
    }

    // 3b. Slow-Drifting Golden Sunset Bokeh Motes in the Harbor Breeze (#4)
    this.drawScene1GoldenBokeh(ctx, t, motion);

    // Smartphone camera flash pops along the press crowd
    for (const f of this.flashPops) {
      f.life += dt;
      if (f.life >= f.maxLife) f.life -= f.maxLife;
      if (f.life < 0.11) {
        const a = 1 - f.life / 0.11;
        const fy = f.y + crowdY;
        ctx.fillStyle = `rgba(255, 255, 255, ${(a * 0.92).toFixed(3)})`;
        ctx.fillRect(f.x - 10, fy - 2, 20, 4);
        ctx.fillRect(f.x - 2, fy - 10, 4, 20);
        ctx.fillStyle = `rgba(254, 240, 138, ${(a * 0.55).toFixed(3)})`;
        ctx.fillRect(f.x - 5, fy - 5, 10, 10);
      }
    }

    // Brief warm white flash at champagne shatter
    if (impactAge >= 0 && impactAge < 0.16 && !this.reducedMotion) {
      ctx.fillStyle = `rgba(254, 249, 195, ${((1 - impactAge / 0.16) * 0.28).toFixed(3)})`;
      ctx.fillRect(0, 0, SCENE_W, SCENE_H);
    }

    // Fade in gently from black over first 0.5s, and Sunset-to-Starlight Match Dissolve (#17) over last 0.95s
    if (t < 0.5) {
      ctx.fillStyle = `rgba(3, 7, 18, ${(1 - t / 0.5).toFixed(3)})`;
      ctx.fillRect(0, 0, SCENE_W, SCENE_H);
    } else if (t > SCENE_DUR - 0.95) {
      this.drawStarlightMatchDissolve(ctx, (t - (SCENE_DUR - 0.95)) / 0.95, t);
    }

    ctx.restore();
  }

  private drawScene1PixelFireworks(
    ctx: CanvasRenderingContext2D,
    t: number,
    skyY: number,
    motion: number,
  ): void {
    const PX = 2;
    const snap = (v: number) => Math.round(v / PX) * PX;

    // Deterministic celebratory shells framed in the open twilight sky pockets (left harbor & right of AI sign),
    // with a synchronized 3-shell christening salvo detonating right as the champagne bottle shatters (2.25s)!
    const shells: ReadonlyArray<{
      launchAt: number;
      burstAt: number;
      x0: number;
      x: number;
      y: number;
      maxR: number;
      rays: number;
      coreHex: string;
      mainRgb: string;
      secRgb: string;
      willow?: boolean;
    }> = [
      // Opening warm-up shells
      { launchAt: 0.08, burstAt: 0.62, x0: 884, x: 866, y: 128, maxR: 82, rays: 16, coreHex: '#ffffff', mainRgb: '254, 240, 138', secRgb: '251, 146, 60' },
      { launchAt: 0.68, burstAt: 1.26, x0: 138, x: 154, y: 178, maxR: 74, rays: 14, coreHex: '#ffffff', mainRgb: '103, 232, 249', secRgb: '56, 189, 248' },
      { launchAt: 1.12, burstAt: 1.72, x0: 1278, x: 1264, y: 246, maxR: 72, rays: 14, coreHex: '#ffffff', mainRgb: '253, 224, 71', secRgb: '244, 114, 182' },
      // Grand Christening Salvo at S1_SHATTER_AT (2.25s)
      { launchAt: 1.66, burstAt: 2.26, x0: 792, x: 774, y: 108, maxR: 96, rays: 18, coreHex: '#ffffff', mainRgb: '244, 114, 182', secRgb: '254, 240, 138' },
      { launchAt: 1.84, burstAt: 2.44, x0: 984, x: 968, y: 136, maxR: 82, rays: 16, coreHex: '#ffffff', mainRgb: '74, 222, 128', secRgb: '103, 232, 249' },
      { launchAt: 2.02, burstAt: 2.64, x0: 116, x: 128, y: 136, maxR: 84, rays: 16, coreHex: '#ffffff', mainRgb: '254, 240, 138', secRgb: '249, 115, 22', willow: true },
      { launchAt: 2.22, burstAt: 2.84, x0: 1296, x: 1282, y: 196, maxR: 78, rays: 16, coreHex: '#ffffff', mainRgb: '103, 232, 249', secRgb: '192, 132, 252' },
      // Sustained finale volley across harbor twilight
      { launchAt: 3.16, burstAt: 3.76, x0: 1262, x: 1248, y: 132, maxR: 76, rays: 16, coreHex: '#ffffff', mainRgb: '192, 132, 252', secRgb: '56, 189, 248' },
      { launchAt: 3.78, burstAt: 4.40, x0: 856, x: 842, y: 114, maxR: 92, rays: 18, coreHex: '#ffffff', mainRgb: '254, 240, 138', secRgb: '245, 158, 11', willow: true },
      { launchAt: 4.42, burstAt: 5.02, x0: 174, x: 188, y: 188, maxR: 74, rays: 14, coreHex: '#ffffff', mainRgb: '251, 113, 133', secRgb: '254, 240, 138' },
      { launchAt: 4.96, burstAt: 5.56, x0: 1008, x: 992, y: 122, maxR: 88, rays: 18, coreHex: '#ffffff', mainRgb: '103, 232, 249', secRgb: '254, 240, 138' },
      { launchAt: 5.38, burstAt: 5.98, x0: 1288, x: 1274, y: 238, maxR: 76, rays: 16, coreHex: '#ffffff', mainRgb: '254, 240, 138', secRgb: '74, 222, 128' },
    ];

    // Quantize animation time slightly (24fps pixel-step feel) while keeping smooth camera parallax
    const animT = motion ? Math.floor(t * 24) / 24 : 2.95;
    const parallaxY = Math.round(skyY * 1.35);

    for (let sIdx = 0; sIdx < shells.length; sIdx++) {
      const sh = shells[sIdx];
      const by = sh.y + parallaxY;
      const startY = 612 + skyY;

      // 1. Rising Pixel Rocket Mortar & Stepped Gold Ember Trail
      if (motion && animT >= sh.launchAt && animT < sh.burstAt) {
        const ru = (animT - sh.launchAt) / (sh.burstAt - sh.launchAt);
        const ease = 1 - Math.pow(1 - ru, 2.1);
        const rx = sh.x0 + (sh.x - sh.x0) * ease + Math.sin(ru * 10 + sIdx) * 3;
        const ry = startY + (by - startY) * ease;

        // Trailing 2x2 pixel sparks dropping behind the mortar
        for (let k = 1; k <= 8; k++) {
          const tu = Math.max(0, ru - k * 0.045);
          if (tu <= 0) continue;
          const te = 1 - Math.pow(1 - tu, 2.1);
          const tx = snap(sh.x0 + (sh.x - sh.x0) * te + Math.sin(tu * 10 + sIdx + k * 0.4) * 3);
          const ty = snap(startY + (by - startY) * te + k * 2);
          const ta = (1 - k / 9) * 0.92;
          ctx.fillStyle = k <= 3 ? `rgba(254, 249, 195, ${ta.toFixed(2)})` : `rgba(251, 146, 60, ${(ta * 0.8).toFixed(2)})`;
          ctx.fillRect(tx, ty, PX, PX);
        }

        // Bright 4x4 / 2x6 pixel rocket head
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(snap(rx) - PX, snap(ry), PX * 2, PX * 2);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(snap(rx), snap(ry) + PX * 2, PX, PX);
      }

      // 2. Pixel-Art Chrysanthemum / Peony / Willow Detonation
      const burstDur = sh.willow ? 2.0 : 1.72;
      const age = animT - sh.burstAt;
      if (age < 0 || age > burstDur) continue;
      const p = age / burstDur;

      // Subtle atmospheric twilight glow behind the pixel burst
      if (p < 0.78) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const glowA = (1 - p / 0.78) * 0.24;
        const bg = ctx.createRadialGradient(sh.x, by, 2, sh.x, by, sh.maxR * 1.18);
        bg.addColorStop(0, `rgba(${sh.mainRgb}, ${glowA.toFixed(3)})`);
        bg.addColorStop(0.55, `rgba(${sh.secRgb}, ${(glowA * 0.5).toFixed(3)})`);
        bg.addColorStop(1, `rgba(${sh.mainRgb}, 0)`);
        ctx.fillStyle = bg;
        const gr = sh.maxR * 1.22;
        ctx.fillRect(sh.x - gr, by - gr, gr * 2, gr * 2);
        ctx.restore();
      }

      // Crisp pixel-art cross/star flash on the first 4 animation frames of detonation
      if (age < 0.16) {
        const fa = 1 - age / 0.16;
        const cx = snap(sh.x);
        const cy = snap(by);
        const arm = snap(14 + (1 - fa) * 18);
        ctx.fillStyle = `rgba(255, 255, 255, ${(fa * 0.98).toFixed(2)})`;
        ctx.fillRect(cx - arm, cy, arm * 2 + PX, PX);
        ctx.fillRect(cx, cy - arm, PX, arm * 2 + PX);
        ctx.fillStyle = `rgba(${sh.mainRgb}, ${(fa * 0.9).toFixed(2)})`;
        ctx.fillRect(cx - PX * 3, cy - PX * 3, PX * 7, PX * 7);
      }

      // Outer & inner concentric pixel burst rings with stepped comet tails + late-stage pixel crackle
      const rings: ReadonlyArray<{ count: number; scale: number; rgb: string; rot: number }> = [
        { count: sh.rays, scale: 1.0, rgb: sh.mainRgb, rot: sIdx * 0.41 },
        { count: Math.floor(sh.rays * 0.5), scale: 0.56, rgb: sh.secRgb, rot: sIdx * 0.41 + Math.PI / sh.rays },
      ];

      const grav = sh.willow ? 74 : 46;
      for (let rIdx = 0; rIdx < rings.length; rIdx++) {
        const ring = rings[rIdx];
        for (let i = 0; i < ring.count; i++) {
          const ang = (i / ring.count) * Math.PI * 2 + ring.rot;
          const jitter = 0.92 + ((i * 7 + sIdx * 3) % 5) * 0.04;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);

          const tailSteps = sh.willow ? 6 : rIdx === 0 ? 5 : 3;
          for (let step = tailSteps - 1; step >= 0; step--) {
            const sp = Math.max(0, p - step * 0.038);
            if (sp <= 0 && step > 0) continue;

            // Late-stage pixel strobe/crackle: individual sparks twinkle on/off on the 24fps grid
            if (p > 0.64 && step === 0) {
              const strobe = (Math.floor(animT * 24) + i * 3 + rIdx) % 3;
              if (strobe === 0) continue;
            }

            const drag = 1 - Math.pow(1 - sp, 2.7);
            const dist = sh.maxR * ring.scale * jitter * drag;
            const droop = grav * sp * sp * (0.75 + 0.25 * ring.scale);
            const px = snap(sh.x + ca * dist);
            const py = snap(by + sa * dist + droop);

            const fade = p < 0.62 ? 1 : Math.max(0, 1 - (p - 0.62) / 0.38);
            const segAlpha = fade * (1 - step / (tailSteps + 0.8));
            if (segAlpha <= 0.06) continue;

            if (step === 0 && p < 0.82) {
              // Crisp 4x4 luminous pixel star head with white-hot center pixel block!
              ctx.fillStyle = `rgba(${ring.rgb}, ${Math.min(1, segAlpha * 1.2).toFixed(2)})`;
              ctx.fillRect(px - PX, py, PX * 3, PX);
              ctx.fillRect(px, py - PX, PX, PX * 3);
              if (p < 0.58) {
                ctx.fillStyle = sh.coreHex;
                ctx.fillRect(px, py, PX, PX);
              }
            } else {
              const tailRgb = step >= tailSteps - 2 ? sh.secRgb : ring.rgb;
              ctx.fillStyle = `rgba(${tailRgb}, ${(segAlpha * 0.9).toFixed(2)})`;
              ctx.fillRect(px, py, PX, PX);
            }
          }
        }
      }

      // 3. Matching Pixel Reflection Shimmer on the Open Harbor Water (x > 520)
      if (sh.x > 520 && p < 0.8) {
        const wa = (1 - p / 0.8) * 0.42;
        for (let w = 0; w < 4; w++) {
          const wy = snap(654 + w * 10 + skyY);
          const wx = snap(sh.x - 18 + Math.sin(animT * 5 + w * 1.7 + sIdx) * 12);
          const ww = snap(28 - w * 4);
          ctx.fillStyle = w % 2 === 0 ? `rgba(${sh.mainRgb}, ${wa.toFixed(2)})` : `rgba(${sh.secRgb}, ${(wa * 0.8).toFixed(2)})`;
          ctx.fillRect(wx, wy, ww, PX);
        }
      }
    }
  }

  private drawScene1HullWaterlineReflection(
    ctx: CanvasRenderingContext2D,
    t: number,
    shipY: number,
    motion: number,
  ): void {
    const PX = 2;
    // Rippling submerged crimson keel sheen & hull reflection beneath the harbor waterline (x = 120..1090)
    for (let row = 0; row < 11; row++) {
      const depth = (row + 1) * PX;
      const fade = 1 - row / 11;
      const wave = Math.sin(t * 2.8 * motion + row * 0.9) * (2 + row * 1.4);
      const x0 = Math.round((140 + row * 14 + wave) / PX) * PX;
      const x1 = Math.round((1018 - row * 6 + wave * 1.4) / PX) * PX;
      for (let x = x0; x < x1; x += 28) {
        if (((row * 7 + Math.floor(x / 28)) % 5) === 0 && row > 3) continue;
        const wy = Math.round((644 + Math.max(0, x - 80) * (22 / 960) + shipY + depth) / PX) * PX;
        const segW = row < 4 ? 26 : 20;
        // First few rows show faint submerged crimson anti-fouling paint under golden water; deeper rows blend into dark harbor shadow
        ctx.fillStyle =
          row < 4
            ? `rgba(124, 29, 38, ${(0.34 * fade).toFixed(3)})`
            : `rgba(28, 24, 48, ${(0.26 * fade).toFixed(3)})`;
        ctx.fillRect(x, wy, segW, PX);
      }
    }
  }

  private drawScene1WaterlineLap(
    ctx: CanvasRenderingContext2D,
    t: number,
    shipY: number,
    motion: number,
  ): void {
    const PX = 2;
    // Sparkling 2px golden-hour harbor ripples lapping along the hull waterline
    for (let i = 0; i < 24; i++) {
      const baseX = 120 + i * 38;
      const slide = Math.sin(t * 2.2 * motion + i * 1.37) * 8;
      const x = Math.round((baseX + slide) / PX) * PX;
      if (x > 1016) continue;
      const pulse = 0.35 + 0.65 * Math.max(0, Math.sin(t * 3.1 * motion + i * 0.95));
      if (pulse < 0.45) continue;
      const wy = Math.round((644 + Math.max(0, x - 80) * (22 / 960) + shipY) / PX) * PX;
      const w = i % 3 === 0 ? 14 : 8;
      ctx.fillStyle = i % 2 === 0
        ? `rgba(254, 249, 195, ${(0.55 * pulse).toFixed(3)})`
        : `rgba(251, 191, 36, ${(0.45 * pulse).toFixed(3)})`;
      ctx.fillRect(x, wy, w, PX);
    }
  }

  private drawScene1FunnelSteam(
    ctx: CanvasRenderingContext2D,
    t: number,
    shipY: number,
    motion: number,
  ): void {
    const PX = 2;
    // Warm-lit 2px-grid pixel steam puffs drifting aft-left from S.S. Synergy's two smokestack mouths
    const stacks: ReadonlyArray<[number, number]> = [
      [216, 248 + shipY],
      [288, 198 + shipY],
    ];
    for (let sIdx = 0; sIdx < stacks.length; sIdx++) {
      const [fx0, fy0] = stacks[sIdx];
      for (let p = 0; p < 6; p++) {
        const cycle = ((t * 0.46 * (0.25 + 0.75 * motion) + p / 6 + sIdx * 0.37) % 1);
        const px = fx0 - cycle * 84 - Math.sin(cycle * 5 + p) * 6;
        const py = fy0 - cycle * 54 - Math.pow(cycle, 0.7) * 14;
        const rad = Math.round((5 + cycle * 12) / PX) * PX;
        const alpha = (1 - cycle) * (0.15 + 0.24 * Math.min(1, cycle * 4));
        if (alpha <= 0.01) continue;
        const gx = Math.round(px / PX) * PX;
        const gy = Math.round(py / PX) * PX;
        ctx.fillStyle = `rgba(251, 191, 36, ${(alpha * 0.65).toFixed(3)})`;
        ctx.fillRect(gx - rad, gy - rad * 0.5, rad * 2, rad);
        ctx.fillStyle = `rgba(254, 243, 199, ${alpha.toFixed(3)})`;
        ctx.fillRect(gx - rad * 0.4, gy - rad * 0.75, rad * 1.3, rad * 0.9);
      }
    }
  }

  private drawScene1LensFlareAndRim(
    ctx: CanvasRenderingContext2D,
    t: number,
    u: number,
    shipY: number,
    motion: number,
  ): void {
    const PX = 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Golden Specular Rim-Glint crawling down S.S. Synergy's raked prow (y=196..430)
    const hotY = 210 + u * 168 * motion + Math.sin(t * 3.2) * 10 * motion;
    for (let y = 196; y <= 430; y += PX) {
      const prowX = Math.round((1266 - (y - 194) * 0.5625) / PX) * PX;
      const py = Math.round((y + shipY) / PX) * PX;
      const dist = Math.abs(y - hotY);
      if (dist > 96) continue;
      const k = 1 - dist / 96;
      ctx.fillStyle = `rgba(254, 240, 138, ${(k * k * 0.62).toFixed(3)})`;
      ctx.fillRect(prowX - PX, py, PX * 2, PX);
      if (dist < 26) {
        ctx.fillStyle = `rgba(255, 255, 255, ${((1 - dist / 26) * 0.72).toFixed(3)})`;
        ctx.fillRect(prowX, py, PX, PX);
      }
    }

    // 2. Pixel Sunset Sunburst & Diagonal Optical Bokeh Flare peeking past upper bow flare (1266, 192)
    const sx = 1266;
    const sy = Math.round((192 + shipY * 0.7) / PX) * PX;
    const pulse = 0.78 + 0.22 * Math.sin(t * 3.8);

    const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, 92);
    g.addColorStop(0, `rgba(255, 251, 235, ${(0.42 * pulse).toFixed(3)})`);
    g.addColorStop(0.45, `rgba(251, 191, 36, ${(0.2 * pulse).toFixed(3)})`);
    g.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - 96, sy - 96, 192, 192);

    // Crisp 2px-stepped cross/starburst spikes at sun peek point
    ctx.fillStyle = `rgba(254, 249, 195, ${(0.55 * pulse).toFixed(3)})`;
    ctx.fillRect(sx - 28, sy - PX, 56, PX);
    ctx.fillRect(sx - PX, sy - 24, PX, 48);

    // Stepped pixel bokeh diamonds along the optical axis toward lower-left
    const ghosts: ReadonlyArray<[number, number, number, string]> = [
      [0.24, 10, 0.16, '254, 240, 138'],
      [0.46, 18, 0.11, '251, 146, 60'],
      [0.68, 12, 0.13, '244, 114, 182'],
      [0.88, 22, 0.09, '253, 224, 71'],
    ];
    const axisDx = -430;
    const axisDy = 248;
    for (const [f, rad, a, rgb] of ghosts) {
      const bx = Math.round((sx + axisDx * f) / PX) * PX;
      const by = Math.round((sy + axisDy * f) / PX) * PX;
      ctx.fillStyle = `rgba(${rgb}, ${(a * pulse).toFixed(3)})`;
      for (let dy = -rad; dy <= rad; dy += PX) {
        const span = rad - Math.abs(dy);
        ctx.fillRect(bx - span, by + dy, span * 2 + PX, PX);
      }
    }
    ctx.restore();
  }

  private drawScene1StageFootlights(ctx: CanvasRenderingContext2D, t: number, crowdY: number): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const spots: ReadonlyArray<[number, number, number]> = [
      [248, 648 + crowdY, 138], // Keynote podium warm uplight
      [620, 704 + crowdY, 112],
      [964, 708 + crowdY, 116],
    ];
    for (let i = 0; i < spots.length; i++) {
      const [lx, ly, r] = spots[i];
      const a = 0.15 + 0.04 * Math.sin(t * 3.1 + i * 1.7);
      const fg = ctx.createRadialGradient(lx, ly, 6, lx, ly - 38, r);
      fg.addColorStop(0, `rgba(253, 224, 71, ${a.toFixed(3)})`);
      fg.addColorStop(0.55, `rgba(245, 158, 11, ${(a * 0.45).toFixed(3)})`);
      fg.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(lx - r, ly - r - 38, r * 2, r * 1.6);
    }
    ctx.restore();
  }

  private drawScene1GoldenBokeh(ctx: CanvasRenderingContext2D, t: number, motion: number): void {
    const PX = 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 18; i++) {
      const bx = ((i * 173 + Math.sin(t * 0.9 + i) * 22 * motion + t * 11 * motion) % SCENE_W + SCENE_W) % SCENE_W;
      const by = ((SCENE_H - ((i * 89 + t * (16 + (i % 4) * 5) * motion) % (SCENE_H - 80))) + 40);
      const gx = Math.round(bx / PX) * PX;
      const gy = Math.round(by / PX) * PX;
      const tw = 0.14 + 0.14 * Math.max(0, Math.sin(t * 2.6 + i * 1.3));
      ctx.fillStyle = i % 3 === 0 ? `rgba(254, 249, 195, ${tw.toFixed(3)})` : `rgba(251, 191, 36, ${tw.toFixed(3)})`;
      if (i % 4 === 0) {
        // Tiny 6x6 hollow/soft pixel diamond
        ctx.fillRect(gx, gy - PX, PX, PX);
        ctx.fillRect(gx - PX, gy, PX * 3, PX);
        ctx.fillRect(gx, gy + PX, PX, PX);
      } else {
        ctx.fillRect(gx, gy, PX * 2, PX * 2);
      }
    }
    ctx.restore();
  }

  private drawStarlightMatchDissolve(ctx: CanvasRenderingContext2D, u: number, t: number): void {
    const PX = 2;
    const ease = u * u * (3 - 2 * u);
    const ng = ctx.createLinearGradient(0, 0, 0, SCENE_H);
    ng.addColorStop(0, `rgba(3, 8, 22, ${Math.min(1, ease * 1.12).toFixed(3)})`);
    ng.addColorStop(0.55, `rgba(4, 11, 28, ${Math.min(1, ease * 1.02).toFixed(3)})`);
    ng.addColorStop(1, `rgba(3, 8, 22, ${ease.toFixed(3)})`);
    ctx.fillStyle = ng;
    ctx.fillRect(-20, -20, SCENE_W + 40, SCENE_H + 40);

    // Emerging North Atlantic starfield matching Scene 2's panoramic night sky (#17)
    const starAlpha = Math.min(1, Math.max(0, (u - 0.12) / 0.75));
    if (starAlpha > 0) {
      this.drawArcticStarfield(ctx, t, starAlpha * (1 - Math.max(0, (u - 0.88) / 0.12) * 0.25), PX);
    }
  }

  private drawArcticStarfield(ctx: CanvasRenderingContext2D, t: number, alpha: number, PX = 2): void {
    for (let s = 0; s < 26; s++) {
      const sx = Math.round((((s * 199 + 64) % (SCENE_W - 120)) + 60) / PX) * PX;
      const sy = Math.round((((s * 83 + 38) % 310) + 42) / PX) * PX;
      const tw = 0.45 + 0.55 * Math.sin(t * 3.4 + s * 1.9);
      const a = alpha * tw * 0.85;
      if (a <= 0.04) continue;
      ctx.fillStyle =
        s % 5 === 0
          ? `rgba(253, 230, 138, ${a.toFixed(3)})`
          : s % 2 === 0
            ? `rgba(224, 242, 254, ${a.toFixed(3)})`
            : `rgba(125, 211, 252, ${a.toFixed(3)})`;
      ctx.fillRect(sx, sy, PX, PX);
      if (s % 6 === 0 && tw > 0.82) {
        ctx.fillRect(sx - PX, sy, PX * 3, PX);
        ctx.fillRect(sx, sy - PX, PX, PX * 3);
      }
    }
  }

  // ------------------------------------------------------------------ SCENE 2: THE AUTOPILOT BRIDGE

  private renderSceneBridgeAutopilot(ctx: CanvasRenderingContext2D, t: number, _dt: number): void {
    const u = Math.min(1, t / BRIDGE_SCENE_DUR);
    const motion = this.reducedMotion ? 0 : 1;
    const grazeAt = S2_GRAZE_AT;
    const centerCrashAt = S2_CENTER_CRASH_AT;

    if (t >= grazeAt && !this.bridgeScrapePlayed) {
      this.bridgeScrapePlayed = true;
      this.playBridgeScrapeSfx();
    }
    if (t >= centerCrashAt && !this.bridgeCenterCrashPlayed) {
      this.bridgeCenterCrashPlayed = true;
      this.playBridgeCenterCrashSfx();
    }

    // 1st impact (starboard graze on the right) -> 2nd heavier head-on crash dead center!
    const grazeAge = t - grazeAt;
    const centerCrashAge = t - centerCrashAt;
    const centerCrashed = centerCrashAge >= 0;

    let shudderX = Math.sin(t * 11) * 0.25 * motion;
    let shudderY = shudderX * 0.65;
    if (motion && grazeAge >= 0) {
      const s1 = Math.sin(grazeAge * 42) * Math.exp(-grazeAge * 1.9) * 8.5;
      shudderX += s1;
      shudderY += s1 * 0.65;
    }
    if (motion && centerCrashed) {
      const s2x = Math.sin(centerCrashAge * 54) * Math.exp(-centerCrashAge * 1.55) * 14.5;
      const s2y =
        Math.cos(centerCrashAge * 46) * Math.exp(-centerCrashAge * 1.45) * 15.5 +
        Math.exp(-centerCrashAge * 5.5) * 12;
      shudderX += s2x;
      shudderY += s2y;
    }

    const camZoom = 1.01 + u * 0.032 * motion;
    ctx.save();
    ctx.translate(SCENE_W * 0.5 + shudderX, SCENE_H * 0.5 + shudderY);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-SCENE_W * 0.5, -SCENE_H * 0.5);

    // 1. Exterior Arctic Bow & Looming Iceberg Vista (creeps relentlessly into the central iceberg, halting on head-on slam)
    if (this.loaded.sb_icebergs) {
      ctx.save();
      const approachU = Math.min(1, t / centerCrashAt);
      const bergZoom = 1.0 + (approachU * 0.09 + Math.pow(approachU, 3) * 0.045) * motion;
      const swayY = Math.sin(t * 0.72) * 3.5 * motion;
      ctx.translate(688, 330 + swayY);
      ctx.scale(bergZoom, bergZoom);
      ctx.translate(-688, -330);
      ctx.drawImage(this.imgs.sb_icebergs, 0, 0);
      ctx.restore();
    }

    // 1a-bis. Undulating Emerald/Teal Aurora Borealis & Matching Starfield (#5, #17)
    this.drawBridgeAurora(ctx, t, motion);

    // 1b. Windshield Holographic AI Autopilot Target Reticle (drawn behind bridge mullions & wheel!)
    this.drawBridgeWindshieldHud(ctx, t, grazeAge, centerCrashAge);

    // 1c. Slow, gentle nocturnal Arctic snow/sleet drifting past the panoramic windows
    ctx.fillStyle = 'rgba(186, 230, 253, 0.32)';
    for (let r = 0; r < 28; r++) {
      const rx = ((r * 179 - t * 56 * motion) % SCENE_W + SCENE_W) % SCENE_W;
      const ry = ((r * 97 + t * 112 * motion) % 480) + 120;
      ctx.fillRect(Math.round(rx / 2) * 2, Math.round(ry / 2) * 2, 2, 8);
      ctx.fillRect(Math.round(rx / 2) * 2 - 2, Math.round(ry / 2) * 2 + 6, 2, 6);
    }

    // 1d. Exterior Starboard Ice-Powder Spray on 1st Graze + Massive Center Ice Explosion & Glass Cracks on 2nd Crash!
    if (grazeAge >= 0) {
      this.drawBridgeGrazeSpray(ctx, grazeAge, motion);
    }
    if (centerCrashed) {
      this.drawBridgeCenterCrashSpray(ctx, centerCrashAge, motion);
    }

    // 1e. Crystalline Windshield Corner Frost Creep & Cyan-Lit Sleet Glass Beads (#6)
    this.drawBridgeFrostAndBeads(ctx, t, u, motion);

    // 2. Unattended Darkened Steel Bridge Interior (`sb_bridge.webp`) + Pixel-Art Telemetry Panels
    if (this.loaded.sb_bridge) {
      ctx.drawImage(this.imgs.sb_bridge, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.ensureBridgePanelsLayer(), 0, 0, SCENE_W, SCENE_H);
      ctx.restore();
    }

    // 2b. AI Hub Light on the Unattended Wheel (687, 574): calm cyan -> red crunch -> amber -> urgent flashing crimson on center crash!
    const grazed = grazeAge >= 0;
    const isRedCrunch =
      (grazed && grazeAge < 0.38) ||
      (centerCrashed && (centerCrashAge < 0.65 || Math.sin(centerCrashAge * 18) > -0.25));
    if (grazed) {
      const hubSprite = isRedCrunch ? this.sbWheelRedHub : this.sbWheelAmberHub;
      if (hubSprite) {
        ctx.drawImage(hubSprite, 656, 542);
      }
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const hubPulse = centerCrashed
      ? 0.32 + 0.14 * Math.abs(Math.sin(t * 16))
      : grazed
        ? 0.26 + 0.11 * Math.sin(t * 11)
        : 0.2 + 0.08 * Math.sin(t * 2.4);
    const hg = ctx.createRadialGradient(687, 574, 4, 687, 574, 72);
    if (isRedCrunch) {
      hg.addColorStop(0, `rgba(248, 113, 113, ${(hubPulse * 1.2).toFixed(3)})`);
      hg.addColorStop(0.55, `rgba(220, 38, 38, ${(hubPulse * 0.55).toFixed(3)})`);
      hg.addColorStop(1, 'rgba(220, 38, 38, 0)');
    } else if (grazed) {
      hg.addColorStop(0, `rgba(253, 224, 71, ${hubPulse.toFixed(3)})`);
      hg.addColorStop(0.55, `rgba(245, 158, 11, ${(hubPulse * 0.5).toFixed(3)})`);
      hg.addColorStop(1, 'rgba(245, 158, 11, 0)');
    } else {
      hg.addColorStop(0, `rgba(103, 232, 249, ${hubPulse.toFixed(3)})`);
      hg.addColorStop(0.55, `rgba(14, 165, 233, ${(hubPulse * 0.45).toFixed(3)})`);
      hg.addColorStop(1, 'rgba(14, 165, 233, 0)');
    }
    ctx.fillStyle = hg;
    ctx.fillRect(615, 502, 144, 144);
    ctx.restore();

    // 2c. Unhurried Rotating Green/Cyan Radar Sweep on Left Console Screen (328, 566)
    this.drawBridgeRadarScreen(ctx, t, grazeAge >= 0);

    // 2d. Ceramic Coffee Mug (`sb_mug.webp`): slides halfway on 1st graze, then jolts further right on 2nd center crash!
    const slide1 = grazeAge > 0 ? Math.min(1, 1 - Math.exp(-grazeAge * 2.6)) : 0;
    const slide2 = centerCrashAge > 0 ? Math.min(1, 1 - Math.exp(-centerCrashAge * 4.2)) : 0;
    const mugX = Math.round(920 + (slide1 * 22 + slide2 * 18) * motion);
    const mugY = Math.round(510 + (slide1 * 5 + slide2 * 4) * motion);

    // 2e. Live Signal Waveforms, Spectrum Bars, Repeater Data, Floor Reflections & Mug Steam
    this.drawBridgeConsoleLife(ctx, t, mugX, mugY, grazeAge, centerCrashAge, hubPulse, motion);

    if (this.loaded.sb_mug) {
      ctx.drawImage(this.imgs.sb_mug, mugX, mugY);

      for (const splashAge of [grazeAge, centerCrashAge]) {
        if (splashAge > 0 && splashAge < 0.85 && motion) {
          ctx.fillStyle = '#451a03';
          for (let d = 0; d < 6; d++) {
            const dx = mugX + 26 + (d - 2.5) * 10 * splashAge * 1.9;
            const dy = mugY + 4 - Math.sin((splashAge / 0.85) * Math.PI) * (18 + (d % 3) * 8);
            ctx.fillRect(Math.round(dx / 2) * 2, Math.round(dy / 2) * 2, 4, 4);
          }
        }
      }
    }

    if (t < 0.38) {
      const fIn = 1 - t / 0.38;
      ctx.fillStyle = `rgba(3, 8, 22, ${(fIn * 0.65).toFixed(3)})`;
      ctx.fillRect(0, 0, SCENE_W, SCENE_H);
      this.drawArcticStarfield(ctx, SCENE_DUR + t, fIn * 0.75, 2);
    }

    ctx.restore();
  }

  private drawBridgeAurora(ctx: CanvasRenderingContext2D, t: number, motion: number): void {
    const PX = 2;
    ctx.save();
    // Clip to panoramic window band so aurora stays strictly in exterior sky space
    ctx.beginPath();
    ctx.rect(72, 198, 1232, 168);
    ctx.clip();

    // Subtle twinkling stars matching Scene 1's match-dissolve
    this.drawArcticStarfield(ctx, t, 0.48, PX);

    ctx.globalCompositeOperation = 'lighter';
    // Two undulating 2px-stepped pixel curtains (seafoam emerald -> teal -> Arctic indigo-violet)
    for (let band = 0; band < 2; band++) {
      const baseOffY = band === 0 ? 276 : 244;
      const spd = band === 0 ? 0.62 : -0.44;
      // Solid 2px columns (a gap between columns read as hatching across the glass).
      for (let x = 76; x <= 1296; x += PX) {
        // Taper gently around central peak (688) so the looming iceberg crest remains crisp
        const centerDist = Math.abs(x - 688);
        const crestMask = centerDist < 145 ? 0.32 + (centerDist / 145) * 0.68 : 1;
        const wave =
          Math.sin(x * 0.0085 + t * spd * motion + band * 1.9) * 18 +
          Math.cos(x * 0.021 - t * 0.38 * motion + band) * 9;
        const shim = 0.52 + 0.48 * Math.sin(x * 0.036 + t * 1.5 * motion + band * 2.4);
        const colH = Math.round((34 + shim * 36) / PX) * PX;
        const yBot = Math.round((baseOffY + wave) / PX) * PX;
        // Half the old strength: the columns are now solid, so the same light covers twice the area.
        const baseA = (band === 0 ? 0.13 : 0.085) * shim * crestMask * 0.5;
        if (baseA < 0.01) continue;

        // Bright lower emerald hem
        ctx.fillStyle = `rgba(52, 211, 153, ${(baseA * 1.55).toFixed(3)})`;
        ctx.fillRect(x, yBot - PX * 4, PX, PX * 4);
        // Mid aquamarine curtain body
        ctx.fillStyle = `rgba(45, 212, 191, ${baseA.toFixed(3)})`;
        ctx.fillRect(x, yBot - Math.round(colH * 0.62), PX, Math.round(colH * 0.62) - PX * 4);
        // Upper violet-indigo fade tip
        ctx.fillStyle = `rgba(129, 140, 248, ${(baseA * 0.58).toFixed(3)})`;
        ctx.fillRect(x, yBot - colH, PX, Math.round(colH * 0.38));
      }
    }
    ctx.restore();
  }

  private drawBridgeFrostAndBeads(ctx: CanvasRenderingContext2D, t: number, u: number, motion: number): void {
    const PX = 2;
    const creep = Math.round((26 + u * 14 * motion) / PX) * PX;
    // The glass corners, measured from the transparent window holes in sb_bridge.webp:
    // [cornerX, cornerY, dirX, dirY], dir pointing into the glass. Each frost patch starts a few pixels
    // behind its corner, under the frame, so it grows out of the corner instead of floating near it.
    const corners: ReadonlyArray<[number, number, number, number]> = [
      [77, 191, 1, 1],
      [367, 233, -1, 1],
      [132, 488, 1, -1],
      [402, 460, -1, -1],
      [457, 236, 1, 1],
      [920, 237, -1, 1],
      [1006, 235, 1, 1],
      [1299, 191, -1, 1],
      [973, 461, 1, -1],
      [1244, 486, -1, -1],
    ];
    const TUCK = 6;

    for (const [cx0, cy0, dx, dy] of corners) {
      const cx = cx0 - dx * TUCK;
      const cy = cy0 - dy * TUCK;
      for (let oy = 0; oy < creep; oy += PX) {
        for (let ox = 0; ox < creep - oy; ox += PX) {
          const dist = ox + oy;
          // Dithered crystalline ice-fern pattern
          const hash = ((ox * 17 + oy * 31 + cx) >> 1) & 3;
          if (dist > creep * 0.45 && hash > 1) continue;
          if (dist > creep * 0.72 && hash !== 0) continue;
          const px = Math.round((cx + ox * dx) / PX) * PX;
          const py = Math.round((cy + oy * dy) / PX) * PX;
          ctx.fillStyle = dist < creep * 0.35 ? 'rgba(224, 242, 254, 0.42)' : 'rgba(125, 211, 252, 0.25)';
          ctx.fillRect(px, py, PX, PX);
        }
      }
    }

    // 22 tiny exterior sleet/condensation beads catching cyan HUD light on the 3 glass panes
    const panes: ReadonlyArray<[number, number]> = [
      [118, 366],
      [476, 900],
      [996, 1246],
    ];
    for (let b = 0; b < 22; b++) {
      const [xMin, xMax] = panes[b % 3];
      const bx = Math.round((xMin + ((b * 89 + 17) % (xMax - xMin))) / PX) * PX;
      const slide = (t * (5 + (b % 4) * 2.5) * motion + b * 29) % 210;
      const by = Math.round((244 + slide) / PX) * PX;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.38)';
      ctx.fillRect(bx, by, PX, PX * 2);
      ctx.fillStyle = 'rgba(240, 249, 255, 0.68)';
      ctx.fillRect(bx, by, PX, PX);
    }
  }

  private drawBridgeGrazeSpray(ctx: CanvasRenderingContext2D, grazeAge: number, motion: number): void {
    if (!motion || grazeAge > 1.85) return;
    const PX = 2;
    ctx.save();
    // Clip strictly to starboard & upper-right exterior glass region
    ctx.beginPath();
    ctx.rect(968, 212, 330, 274);
    ctx.clip();

    const env = Math.min(1, grazeAge * 7) * Math.max(0, 1 - grazeAge / 1.85);

    // Billowing moonlit ice-powder mist & chunks kicked up outside the starboard window
    for (let i = 0; i < 38; i++) {
      const birth = (i % 7) * 0.06;
      const age = grazeAge - birth;
      if (age < 0) continue;
      const vx = -115 - (i % 9) * 24;
      const vy = -175 - (i % 6) * 28;
      const px = 1278 + vx * age;
      const py = 468 + vy * age + 185 * age * age;
      const gx = Math.round(px / PX) * PX;
      const gy = Math.round(py / PX) * PX;
      const sz = i % 4 === 0 ? PX * 3 : PX * 2;
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(255, 255, 255, ${(env * 0.85).toFixed(3)})`
          : `rgba(186, 230, 253, ${(env * 0.68).toFixed(3)})`;
      ctx.fillRect(gx, gy, sz, sz);
    }

    // Bright steel-on-ice friction sparks streaking past the starboard pane
    for (let s = 0; s < 16; s++) {
      const age = grazeAge - (s % 4) * 0.04;
      if (age < 0 || age > 0.78) continue;
      const sx = Math.round((1266 - (160 + (s % 5) * 38) * age) / PX) * PX;
      const sy = Math.round((452 - (190 + (s % 6) * 32) * age + 240 * age * age) / PX) * PX;
      ctx.fillStyle = s % 2 === 0 ? '#fde047' : '#fb923c';
      ctx.fillRect(sx, sy, PX * 2, PX);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, PX, PX);
    }
    ctx.restore();
  }

  /**
   * Massive head-on center-window ice chunk & spark eruption + windshield stress fractures
   * right after the AI finishes announcing "... DELETING ICEBERG"!
   */
  private drawBridgeCenterCrashSpray(ctx: CanvasRenderingContext2D, crashAge: number, motion: number): void {
    const PX = 2;
    ctx.save();
    // Clip strictly to the center panoramic window glass (x=453..923, y=236..432)
    ctx.beginPath();
    ctx.rect(453, 236, 470, 196);
    ctx.clip();

    // Brief cold-white impact flash across the center windshield on head-on slam
    if (crashAge < 0.18 && motion) {
      ctx.fillStyle = `rgba(224, 242, 254, ${((1 - crashAge / 0.18) * 0.52).toFixed(3)})`;
      ctx.fillRect(453, 236, 470, 196);
    }

    if (motion && crashAge < 2.2) {
      const env = Math.min(1, crashAge * 9) * Math.max(0, 1 - crashAge / 2.2);

      // Fountain of moonlit ice chunks & frost powder erupting radially upward across the center window
      for (let i = 0; i < 64; i++) {
        const birth = (i % 6) * 0.035;
        const age = crashAge - birth;
        if (age < 0) continue;
        const spread = ((i * 37) % 100) / 100 - 0.5; // -0.5 .. +0.5
        const vx = spread * (380 + (i % 5) * 55);
        const vy = -245 - (i % 7) * 34;
        const px = 688 + spread * 140 + vx * age;
        const py = 438 + vy * age + 230 * age * age;
        const gx = Math.round(px / PX) * PX;
        const gy = Math.round(py / PX) * PX;
        const sz = i % 5 === 0 ? PX * 4 : i % 2 === 0 ? PX * 3 : PX * 2;
        ctx.fillStyle =
          i % 3 === 0
            ? `rgba(255, 255, 255, ${(env * 0.92).toFixed(3)})`
            : i % 3 === 1
              ? `rgba(224, 242, 254, ${(env * 0.82).toFixed(3)})`
              : `rgba(125, 211, 252, ${(env * 0.72).toFixed(3)})`;
        ctx.fillRect(gx, gy, sz, sz);
      }

      // Bright white/amber bow-steel friction sparks spraying outward from center-bottom
      for (let s = 0; s < 26; s++) {
        const age = crashAge - (s % 4) * 0.03;
        if (age < 0 || age > 0.9) continue;
        const ang = -Math.PI * 0.88 + (s / 25) * Math.PI * 0.76;
        const spd = 220 + (s % 6) * 42;
        const sx = Math.round((688 + Math.cos(ang) * spd * age) / PX) * PX;
        const sy = Math.round((434 + Math.sin(ang) * spd * age + 250 * age * age) / PX) * PX;
        ctx.fillStyle = s % 2 === 0 ? '#fde047' : '#fb923c';
        ctx.fillRect(sx, sy, PX * 2, PX * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, sy, PX, PX);
      }
    }

    // Persistent 2px crystalline stress fractures spiderwebbing up from the center-bottom window sill!
    const crackGrow = Math.min(1, crashAge * 8);
    const rays: ReadonlyArray<[number, number, number]> = [
      [-0.68, 86, 0.3],
      [-0.32, 112, -0.25],
      [0.08, 94, 0.28],
      [0.44, 106, -0.22],
      [0.76, 78, 0.2],
    ];
    for (const [baseAng, maxL, forkOff] of rays) {
      const len = maxL * crackGrow;
      for (let d = 0; d < len; d += PX * 1.4) {
        const kink = Math.sin(d * 0.16) * 3;
        const cx = Math.round((688 + Math.sin(baseAng) * d + kink) / PX) * PX;
        const cy = Math.round((430 - Math.cos(baseAng) * d) / PX) * PX;
        ctx.fillStyle = d < len * 0.5 ? 'rgba(240, 249, 255, 0.85)' : 'rgba(125, 211, 252, 0.65)';
        ctx.fillRect(cx, cy, PX, PX);

        if (d > 36 && d < 68) {
          const fd = d - 36;
          const fx = Math.round((cx + Math.sin(baseAng + forkOff * 2.2) * fd) / PX) * PX;
          const fy = Math.round((cy - Math.cos(baseAng + forkOff * 2.2) * fd) / PX) * PX;
          ctx.fillStyle = 'rgba(186, 230, 253, 0.62)';
          ctx.fillRect(fx, fy, PX, PX);
        }
      }
    }

    ctx.restore();
  }

  /**
   * Builds a cached 688x384 offscreen pixel-art canvas (1px = exact 2x2 screen texels) containing four
   * riveted dark-teal steel bridge instrument housings matching sb_bridge.webp's radar bezel palette:
   *  1. Overhead Bridge Telemetry Repeater Rack (x=576..800, y=172..214) where ceiling cables terminate
   *  2. Port-Center Desk Nav-Bus Pad (x=468..538, y=554..596) between radar housing and wheel handle
   *  3. Center-Right Riser Annunciator Module (x=792..888, y=498..524) balancing the left indicator lamps
   *  4. Starboard Raised Dual-CRT Signal & Telemetry Console (x=1032..1252, y=504..626) on the right desk
   */
  private ensureBridgePanelsLayer(): HTMLCanvasElement {
    if (this.sbPanelsCanvas) return this.sbPanelsCanvas;
    const cw = SCENE_W >> 1; // 688
    const ch = SCENE_H >> 1; // 384
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;

    const px = (x: number, y: number, w: number, h: number, col: string) => {
      g.fillStyle = col;
      g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };

    const drawBoxBezel = (x: number, y: number, w: number, h: number) => {
      px(x, y, w, h, '#050e1c'); // 2px outer dark outline
      px(x + 1, y + 1, w - 2, h - 2, '#163a48'); // main teal-steel body
      px(x + 1, y + 1, w - 2, 1, '#34626f'); // top specular highlight
      px(x + 1, y + 2, 1, h - 4, '#27515f'); // left bevel highlight
      px(x + 1, y + h - 2, w - 2, 1, '#0c2434'); // bottom shadow bevel
      // Corner rivets
      for (const [rx, ry] of [
        [x + 2, y + 2],
        [x + w - 3, y + 2],
        [x + 2, y + h - 3],
        [x + w - 3, y + h - 3],
      ]) {
        px(rx, ry, 1, 1, '#081926');
      }
    };

    const drawScreenWell = (x: number, y: number, w: number, h: number) => {
      px(x, y, w, h, '#050f1d'); // outer recess rim
      px(x + 1, y + 1, w - 2, h - 2, '#0b3946'); // dark phosphor CRT glass
      px(x + 1, y + 1, w - 2, 1, '#07222c'); // top inner shadow
      px(x + 1, y + h - 1, w - 2, 1, '#2a5866'); // bottom bezel catch-light
    };

    // --- 1. OVERHEAD BRIDGE TELEMETRY REPEATER RACK (logical 288..400, 86..107 -> screen 576..800, 172..214)
    drawBoxBezel(288, 86, 112, 21);
    drawScreenWell(293, 90, 31, 13); // Heading tape repeater
    drawScreenWell(327, 90, 38, 13); // AI neural-sync matrix
    drawScreenWell(368, 90, 27, 13); // Hydrophone/sonar pulse meter
    // Subtle graticule centerlines inside overhead wells
    px(308, 91, 1, 11, '#165564');
    px(328, 96, 36, 1, '#134c5a');
    px(369, 96, 25, 1, '#134c5a');

    // --- 2. PORT-CENTER DESK NAV-BUS PAD (logical 234..269, 277..298 -> screen 468..538, 554..596)
    for (let dy = 0; dy < 21; dy++) {
      const sh = Math.round(dy * 0.14);
      const rowX = 234 + sh;
      const rowY = 277 + dy;
      const rowW = 34;
      px(rowX, rowY, rowW, 1, '#050e1c');
      if (dy > 0 && dy < 20) {
        px(rowX + 1, rowY, rowW - 2, 1, dy === 1 ? '#2e5b68' : dy === 19 ? '#0c2434' : '#153847');
      }
      // Upper recessed signal strip well (dy = 3..11)
      if (dy >= 3 && dy <= 11) {
        px(rowX + 3, rowY, rowW - 6, 1, dy === 3 || dy === 11 ? '#050f1d' : '#0b3946');
      }
      // Three recessed switch sockets along lower half (dy = 14..18)
      if (dy >= 14 && dy <= 18) {
        for (const sx of [rowX + 5, rowX + 14, rowX + 23]) {
          px(sx, rowY, 6, 1, dy === 14 || dy === 18 ? '#050f1d' : '#092230');
        }
      }
    }

    // --- 3. CENTER-RIGHT RISER ANNUNCIATOR MODULE (logical 396..444, 249..262 -> screen 792..888, 498..524)
    drawBoxBezel(396, 249, 48, 13);
    // Two square backlit indicator housings matching left-side buttons + horizontal 5-bar meter well
    drawScreenWell(399, 251, 9, 9);
    drawScreenWell(410, 251, 9, 9);
    drawScreenWell(421, 252, 20, 7);

    // --- 4. STARBOARD RAISED DUAL-CRT SIGNAL & TELEMETRY CONSOLE (screen 1032..1252, 504..626)
    // Skewed 3D prism sitting flush on the starboard sloped desk:
    // Top face corners in 688x384 logical space: TL=(530,252), TR=(626,268), BR=(612,306), BL=(516,290)
    const facePt = (u: number, v: number): [number, number] => [
      530 + u * 96 - v * 14,
      252 + u * 16 + v * 38,
    ];

    // 4a. Contact shadow on desk to the left & front of housing
    for (let s = 0; s <= 48; s++) {
      const [bx, by] = facePt(0, s / 48);
      px(bx - 2, by + 6, 3, 2, 'rgba(4, 11, 22, 0.72)');
    }
    for (let s = 0; s <= 110; s++) {
      const [bx, by] = facePt(s / 110, 1);
      px(bx - 1, by + 7, 2, 2, 'rgba(4, 11, 22, 0.75)');
    }

    // 4b. Front vertical steel apron (height = 7 logical = 14px screen) & right shadow cheek
    for (let s = 0; s <= 120; s++) {
      const u = s / 120;
      const [fx, fy] = facePt(u, 1);
      const rx = Math.round(fx);
      const ry = Math.round(fy);
      px(rx, ry, 2, 8, '#050e1c');
      px(rx, ry + 1, 1, 6, u < 0.02 || u > 0.98 ? '#050e1c' : '#102e3d');
      px(rx, ry + 1, 1, 1, '#2b5866');
    }
    for (let s = 0; s <= 60; s++) {
      const v = s / 60;
      const [cx, cy] = facePt(1, v);
      const rx = Math.round(cx);
      const ry = Math.round(cy);
      px(rx, ry, 2, 8, '#050e1c');
      px(rx, ry + 1, 1, 6, '#0b2230');
    }

    // 4c. Sloped steel top face rasterized strictly on the integer logical grid
    const faceSet = new Set<number>();
    const wellLeft = new Set<number>();
    const wellRight = new Set<number>();
    const ledSockets = new Set<number>();

    for (let sv = 0; sv <= 96; sv++) {
      const v = sv / 96;
      for (let su = 0; su <= 220; su++) {
        const u = su / 220;
        const [fx, fy] = facePt(u, v);
        const ix = Math.round(fx);
        const iy = Math.round(fy);
        const key = iy * 1024 + ix;
        faceSet.add(key);

        if (v >= 0.25 && v <= 0.87) {
          if (u >= 0.07 && u <= 0.46) wellLeft.add(key);
          else if (u >= 0.53 && u <= 0.92) wellRight.add(key);
        } else if (v >= 0.09 && v <= 0.17) {
          for (const lu of [0.11, 0.21, 0.31, 0.61, 0.71, 0.81]) {
            if (Math.abs(u - lu) < 0.026) ledSockets.add(key);
          }
        }
      }
    }

    // 2px dark outline around entire top face
    for (const key of faceSet) {
      const ix = key & 1023;
      const iy = key >> 10;
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const nk = (iy + dy) * 1024 + (ix + dx);
        if (!faceSet.has(nk)) px(ix + dx, iy + dy, 1, 1, '#050e1c');
      }
    }

    // Steel face fill + top/left specular bevel
    for (const key of faceSet) {
      const ix = key & 1023;
      const iy = key >> 10;
      const topEdge = !faceSet.has((iy - 1) * 1024 + ix);
      const leftEdge = !faceSet.has(iy * 1024 + (ix - 1));
      const botEdge = !faceSet.has((iy + 1) * 1024 + ix);
      px(ix, iy, 1, 1, topEdge ? '#34626f' : leftEdge ? '#26515f' : botEdge ? '#285461' : '#163b49');
    }

    // Paint recessed Left & Right CRT phosphor wells + subtle graticules
    const paintWell = (well: Set<number>, crosshair: boolean) => {
      for (const key of well) {
        const ix = key & 1023;
        const iy = key >> 10;
        const rim =
          !well.has((iy - 1) * 1024 + ix) ||
          !well.has((iy + 1) * 1024 + ix) ||
          !well.has(iy * 1024 + (ix - 1)) ||
          !well.has(iy * 1024 + (ix + 1));
        if (rim) {
          px(ix, iy, 1, 1, !well.has((iy + 1) * 1024 + ix) ? '#275260' : '#05101e');
        } else {
          const grid = crosshair ? (ix % 8 === 0 || iy % 6 === 0) : iy % 5 === 0;
          px(ix, iy, 1, 1, grid ? '#134d5b' : '#0b3946');
        }
      }
    };
    paintWell(wellLeft, false);
    paintWell(wellRight, true);

    // Recessed dark sockets for the 6 status LEDs along the top rail
    for (const key of ledSockets) {
      const ix = key & 1023;
      const iy = key >> 10;
      px(ix, iy, 1, 1, '#061322');
    }

    this.sbPanelsCanvas = c;
    return c;
  }

  private drawBridgeConsoleLife(
    ctx: CanvasRenderingContext2D,
    t: number,
    mugX: number,
    mugY: number,
    grazeAge: number,
    centerCrashAge: number,
    hubPulse: number,
    motion: number,
  ): void {
    const PX = 2;
    const grazed = grazeAge >= 0;
    const centerCrashed = centerCrashAge >= 0;
    const snap = (v: number) => Math.round(v / PX) * PX;

    // 1. Subtle AI helm (cyan -> amber on 1st graze -> crimson on 2nd center crash), radar & CRT reflections
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const helmReflRgb = centerCrashed
      ? '239, 68, 68'
      : grazed
        ? grazeAge < 0.38
          ? '239, 68, 68'
          : '245, 158, 11'
        : '56, 189, 248';
    for (let r = 0; r < 6; r++) {
      const ry = 674 + r * 12;
      const rw = 88 - r * 8 + Math.sin(t * 2.4 + r) * 10 * motion;
      const rx = snap(687 - rw * 0.5);
      ctx.fillStyle = `rgba(${helmReflRgb}, ${(hubPulse * (0.36 - r * 0.045)).toFixed(3)})`;
      ctx.fillRect(rx, ry, snap(rw), PX * 2);
    }
    const radGlint = 0.08 + 0.05 * Math.sin(t * 2.1);
    ctx.fillStyle = `rgba(74, 222, 128, ${radGlint.toFixed(3)})`;
    ctx.fillRect(292, 626, 74, PX * 2);
    ctx.fillRect(306, 632, 48, PX);
    // Soft cyan -> amber -> crimson glow cast onto the starboard desk lip in front of the Dual-CRT console
    ctx.fillStyle = centerCrashed
      ? 'rgba(239, 68, 68, 0.15)'
      : grazed
        ? 'rgba(251, 191, 36, 0.11)'
        : 'rgba(56, 189, 248, 0.09)';
    ctx.fillRect(1054, 608, 92, PX * 2);
    ctx.fillRect(1136, 622, 74, PX * 2);
    ctx.restore();

    // 2. OVERHEAD BRIDGE REPEATER RACK LIVE TELEMETRY (screen x=586..790, y=180..206)
    {
      // (a) Left well (588..646, 182..204): Scrolling heading compass ticks + center lubber triangle
      ctx.save();
      ctx.beginPath();
      ctx.rect(588, 182, 58, 22);
      ctx.clip();
      const scroll = t * 14 * motion;
      for (let i = -2; i < 10; i++) {
        const tx = snap(588 + (((i * 10 - scroll) % 80 + 80) % 80) - 10);
        const major = i % 2 === 0;
        ctx.fillStyle = grazed ? '#fbbf24' : '#38bdf8';
        ctx.fillRect(tx, 194, PX, major ? 8 : 4);
      }
      ctx.fillStyle = grazed ? '#ef4444' : '#4ade80';
      ctx.fillRect(616, 184, PX * 2, 6);
      ctx.restore();

      // (b) Center well (656..728, 182..204): AI neural-sync data packet stream
      for (let c = 0; c < 8; c++) {
        const px = 660 + c * 8;
        const activeTop = ((Math.floor(t * 6 * (0.3 + 0.7 * motion)) + c) % 4) !== 0;
        const activeBot = ((Math.floor(t * 5 * (0.3 + 0.7 * motion)) + (7 - c)) % 3) === 0;
        if (activeTop) {
          ctx.fillStyle = grazed ? (c % 2 === 0 ? '#ef4444' : '#fde047') : '#38bdf8';
          ctx.fillRect(px, 186, 6, 4);
        }
        if (activeBot) {
          ctx.fillStyle = grazed ? '#fb923c' : '#34d399';
          ctx.fillRect(px, 196, 6, 4);
        }
      }

      // (c) Right well (738..788, 182..204): Sonar return ping pulse bars (synced with 0.45, 2.55, 4.65s pings)
      const pingAges = [t - 0.45, t - 2.55, t - 4.65].filter((a) => a >= 0 && a < 1.05);
      const pingEnv = pingAges.length > 0 ? 1 - pingAges[pingAges.length - 1] / 1.05 : 0.25;
      for (let b = 0; b < 5; b++) {
        const bh = grazed
          ? 6 + ((Math.floor(t * 14) + b) % 4) * 4
          : snap(4 + Math.sin(b * 0.8 + t * 3) * 3 + pingEnv * 10);
        ctx.fillStyle = grazed ? (b >= 3 ? '#ef4444' : '#fde047') : pingEnv > 0.5 ? '#67e8f9' : '#2dd4bf';
        ctx.fillRect(743 + b * 8, 202 - bh, 6, bh);
      }
    }

    // 3. PORT-CENTER DESK NAV-BUS PAD (screen x=474..532, y=560..592)
    {
      // Scrolling data pulse inside mini phosphor strip
      for (let i = 0; i < 6; i++) {
        const lit = ((Math.floor(t * 4.5 * (0.3 + 0.7 * motion)) - i + 12) % 6) < 2;
        ctx.fillStyle = grazed ? (lit ? '#fde047' : '#451a03') : lit ? '#4ade80' : '#0e4856';
        ctx.fillRect(478 + i * 8, 564, 6, 8);
      }
      // Three illuminated switch indicators below
      const swCols = grazed ? ['#ef4444', '#fde047', '#ef4444'] : ['#4ade80', '#38bdf8', '#155e75'];
      for (let s = 0; s < 3; s++) {
        ctx.fillStyle = swCols[s];
        ctx.fillRect(482 + s * 18, 584, 8, 4);
      }
    }

    // 4. CENTER-RIGHT RISER ANNUNCIATOR MODULE (screen x=798..882, y=502..520)
    {
      const blink = Math.sin(t * 9) > 0;
      // Left backlit square lamp (AI Helm Lock)
      ctx.fillStyle = grazed ? (blink ? '#ef4444' : '#7f1d1d') : '#22d3ee';
      ctx.fillRect(801, 505, 12, 12);
      ctx.fillStyle = grazed ? '#fecaca' : '#cffafe';
      ctx.fillRect(804, 508, 6, 6);

      // Second backlit square lamp (Vibe Trim)
      ctx.fillStyle = grazed ? '#fbbf24' : '#34d399';
      ctx.fillRect(823, 505, 12, 12);
      ctx.fillStyle = grazed ? '#fef08a' : '#a7f3d0';
      ctx.fillRect(826, 508, 6, 6);

      // Recessed 5-segment signal-bus meter (845..879)
      for (let m = 0; m < 5; m++) {
        const on = grazed ? m <= 4 : m < 3 + Math.round(Math.sin(t * 2.2) * 0.8);
        ctx.fillStyle = !on ? '#0a2e3b' : grazed && m >= 3 ? '#ef4444' : m === 4 ? '#fbbf24' : '#38bdf8';
        ctx.fillRect(845 + m * 7, 507, 5, 8);
      }
    }

    // 5. STARBOARD RAISED DUAL-CRT CONSOLE LIVE SCREENS & FRAMED LED RAIL
    {
      const faceScreenPt = (u: number, v: number): [number, number] => [
        1060 + u * 192 - v * 28,
        504 + u * 32 + v * 76,
      ];

      // (a) Top Rail: 6 framed status LEDs sitting inside their recessed dark sockets (v = 0.13)
      const ledUs = [0.11, 0.21, 0.31, 0.61, 0.71, 0.81];
      for (let i = 0; i < ledUs.length; i++) {
        const [lx, ly] = faceScreenPt(ledUs[i], 0.13);
        const on = Math.sin(t * (2.5 + i * 0.65) + i * 1.8) > -0.25;
        if (!on) continue;
        ctx.fillStyle = grazed
          ? i % 2 === 0
            ? '#ef4444'
            : '#fde047'
          : i < 3
            ? i === 2
              ? '#fbbf24'
              : '#4ade80'
            : '#38bdf8';
        ctx.fillRect(snap(lx) - PX, snap(ly) - PX, PX * 2, PX * 2);
      }

      // (b) Left Starboard CRT Bay (u = 0.10..0.43, v = 0.30..0.83): 7-Band Signal Spectrum Equalizer
      for (let b = 0; b < 7; b++) {
        const bu = 0.115 + b * 0.048;
        const level = grazed
          ? 0.45 + 0.5 * Math.abs(Math.sin(t * 16 + b * 1.7))
          : 0.22 + 0.52 * (0.5 + 0.5 * Math.sin(t * 2.8 * (0.3 + 0.7 * motion) + b * 0.95));
        const segs = Math.max(1, Math.round(level * 7));
        for (let s = 0; s < segs; s++) {
          const sv = 0.81 - s * 0.072;
          const [bx, by] = faceScreenPt(bu, sv);
          ctx.fillStyle = grazed
            ? s >= 5
              ? '#ef4444'
              : '#fbbf24'
            : s >= 5
              ? '#67e8f9'
              : '#2dd4bf';
          ctx.fillRect(snap(bx), snap(by), PX * 3, PX * 2);
        }
      }

      // (c) Right Starboard CRT Bay (u = 0.56..0.89, v = 0.30..0.83): Dual-Trace Telemetry Oscilloscope
      for (let step = 0; step < 24; step++) {
        const wu = 0.565 + (step / 23) * 0.32;
        const phase = step * 0.48 - t * (grazed ? 15 : 4.2) * motion;
        const wave1 = grazed
          ? Math.sin(phase) * 0.19 + Math.cos(phase * 2.7) * 0.08
          : Math.sin(phase) * 0.14;
        const wave2 = grazed
          ? -Math.cos(phase * 1.9) * 0.16
          : Math.cos(phase * 0.75 + 1.2) * 0.09;

        const [x1, y1] = faceScreenPt(wu, 0.56 + wave1);
        const [x2, y2] = faceScreenPt(wu, 0.56 + wave2);
        ctx.fillStyle = grazed ? '#ef4444' : '#34d399';
        ctx.fillRect(snap(x2), snap(y2), PX, PX);
        ctx.fillStyle = grazed ? '#fde047' : '#67e8f9';
        ctx.fillRect(snap(x1), snap(y1), PX, PX * 2);
      }
    }

    // 6. Delicate warm steam wisps curling upward from the #1 CEO coffee mug before it slides
    const steamFade = grazeAge > 0 ? Math.max(0, 1 - grazeAge * 3.5) : 1;
    if (steamFade > 0.02) {
      for (let s = 0; s < 7; s++) {
        const prog = ((t * 0.42 * (0.25 + 0.75 * motion) + s / 7) % 1);
        const sx = mugX + 32 + Math.sin(prog * Math.PI * 2 + s * 0.9 + t * 1.6) * (3 + prog * 5);
        const sy = mugY + 2 - prog * 34;
        const a = steamFade * Math.sin(prog * Math.PI) * 0.34;
        if (a <= 0.02) continue;
        ctx.fillStyle = `rgba(241, 245, 249, ${a.toFixed(3)})`;
        ctx.fillRect(snap(sx), snap(sy), PX * 2, PX * 2);
      }
    }
  }

  private drawBridgeWindshieldHud(
    ctx: CanvasRenderingContext2D,
    t: number,
    grazeAge: number,
    centerCrashAge: number,
  ): void {
    const grazed = grazeAge >= 0;
    const centerCrashed = centerCrashAge >= 0;
    const hudJitter =
      centerCrashed && centerCrashAge < 0.55 && !this.reducedMotion
        ? Math.round(Math.sin(centerCrashAge * 85) * 5)
        : 0;
    const cx = 688 + hudJitter;
    const cy = 334;
    const hw = 148;
    const hh = 86;
    const col = centerCrashed
      ? Math.sin(t * 22) > 0
        ? '#fca5a5'
        : '#ef4444'
      : grazed
        ? '#fbbf24'
        : '#4ade80';

    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.5;
    const corner = 18;
    // Four HUD corner brackets around the looming central iceberg
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const bx = cx + sx * hw;
        const by = cy + sy * hh;
        ctx.beginPath();
        ctx.moveTo(bx - sx * corner, by);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx, by - sy * corner);
        ctx.stroke();
      }
    }

    // Projected course arrow pointing straight into the iceberg!
    ctx.strokeStyle = centerCrashed ? '#ef4444' : grazed ? '#fbbf24' : '#4ade80';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -t * 12;
    ctx.beginPath();
    ctx.moveTo(cx, 456);
    ctx.lineTo(cx, cy + 16);
    ctx.stroke();
    ctx.setLineDash([]);

    // HUD Telemetry Banner inside the upper center window glass (below the top steel bezel at y=236)
    const boxW = 414;
    const boxH = 50;
    const boxX = cx - boxW * 0.5;
    const boxY = 244;
    ctx.fillStyle = centerCrashed ? 'rgba(28, 7, 14, 0.9)' : 'rgba(4, 12, 28, 0.86)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.fillStyle = grazed ? '#fde047' : '#4ade80';
    ctx.fillText(
      grazed ? "⚠ YOU'RE ABSOLUTELY RIGHT! MY APOLOGIES." : 'PROMPT: "FULL VIBES AHEAD. DO NOT MAKE MISTAKES."',
      boxX + 13,
      boxY + 21,
    );

    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    if (!grazed) {
      ctx.fillStyle = '#bae6fd';
      ctx.fillText('VISION: OPEN WATER (99.4% CONFIDENCE)', boxX + 13, boxY + 40);
    } else {
      const baseLine = 'THAT WAS INDEED AN ICEBERG.';
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(baseLine, boxX + 13, boxY + 40);
      if (grazeAge >= 0.55) {
        const prefixW = ctx.measureText(`${baseLine} `).width;
        ctx.fillStyle = '#fca5a5';
        ctx.fillText('... DELETING ICEBERG', boxX + 13 + prefixW, boxY + 40);
      }
    }
    ctx.restore();
  }

  private drawBridgeRadarScreen(ctx: CanvasRenderingContext2D, t: number, grazed: boolean): void {
    ctx.save();
    ctx.translate(328, 566);
    ctx.scale(1.18, 0.82);
    const sweepAng = t * 1.05;
    const sx = Math.cos(sweepAng) * 46;
    const sy = Math.sin(sweepAng) * 46;

    ctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(sx, sy);
    ctx.stroke();

    // Massive 12-o'clock iceberg radar blip right ahead!
    const blipBlink = Math.sin(t * 4.8) > -0.35;
    if (blipBlink) {
      ctx.fillStyle = grazed ? '#ef4444' : '#fde047';
      ctx.fillRect(-6, -32, 12, 8);
    }
    ctx.restore();
  }

  /**
   * Draws a high-resolution 2x2-pixel dark-outlined hemp rope matching the ship's 2px outline weight.
   */
  private drawHiresRope(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void {
    const PX = 2;
    const gx0 = Math.round(x0 / PX);
    const gy0 = Math.round(y0 / PX);
    const gx1 = Math.round(x1 / PX);
    const gy1 = Math.round(y1 / PX);
    const steps = Math.max(1, Math.abs(gx1 - gx0), Math.abs(gy1 - gy0));
    const rope = new Map<number, string>();

    for (let s = 0; s <= steps; s++) {
      const gx = Math.round(gx0 + ((gx1 - gx0) * s) / steps);
      const gy = Math.round(gy0 + ((gy1 - gy0) * s) / steps);
      rope.set(gy * 2048 + gx, s % 3 !== 0 ? '#d6b270' : '#a8824a');
      rope.set(gy * 2048 + (gx + 1), '#a8824a');
    }

    ctx.fillStyle = '#161826';
    for (const key of rope.keys()) {
      const gx = key % 2048;
      const gy = Math.floor(key / 2048);
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const nk = (gy + dy) * 2048 + (gx + dx);
        if (!rope.has(nk)) ctx.fillRect((gx + dx) * PX, (gy + dy) * PX, PX, PX);
      }
    }

    for (const [key, col] of rope.entries()) {
      const gx = key % 2048;
      const gy = Math.floor(key / 2048);
      ctx.fillStyle = col;
      ctx.fillRect(gx * PX, gy * PX, PX, PX);
    }
  }

  /**
   * High-resolution 2x2-pixel champagne bottle (smooth sloped emerald shoulders, mint dither highlight,
   * tapered gold-foil neck, hemp rope collar, and clean parchment label) matching s1_ship.webp's 2px grid.
   */
  private drawHiresBottle(
    ctx: CanvasRenderingContext2D,
    neckX: number,
    neckY: number,
    angleRad: number,
    brokenOnly: boolean,
  ): void {
    const PX = 2;
    const ca = Math.cos(angleRad);
    const sa = Math.sin(angleRad);
    const cx = neckX - sa * (15 * PX);
    const cy = neckY + ca * (15 * PX);
    const gxC = Math.round(cx / PX);
    const gyC = Math.round(cy / PX);
    const span = 40;
    const cells = new Map<number, string>();

    for (let gy = gyC - span; gy <= gyC + span; gy++) {
      for (let gx = gxC - span; gx <= gxC + span; gx++) {
        const wx = (gx + 0.5) * PX - cx;
        const wy = (gy + 0.5) * PX - cy;
        const u = (wx * ca + wy * sa) / PX;
        const v = (-wx * sa + wy * ca) / PX;

        if (brokenOnly) {
          const jag = ((Math.trunc(u * 5 + 40) * 7) % 6) - 3;
          if (v < -26 || v > -3 + jag) continue;
        } else if (v < -26 || v > 29) {
          continue;
        }

        let hw: number;
        if (v < -21) hw = 3.1;
        else if (v < -11) hw = 2.5 + (v + 21) * 0.14;
        else if (v < 4) hw = 3.9 + (1 - Math.cos(((v + 11) / 15) * Math.PI * 0.5)) * 6.4;
        else if (v < 26) hw = 10.3;
        else hw = 10.3 - (v - 26) * 1.5;

        if (Math.abs(u) > hw) continue;

        const normU = u / Math.max(1, hw);
        const dither = ((gx + gy) & 1) === 0;
        let col: string;

        if (v >= -16.5 && v <= -13.5) {
          col = normU < 0.2 ? '#d6b270' : '#926c38';
        } else if (v < -21) {
          col = normU < 0 ? '#2a8a44' : '#145226';
        } else if (v < -7) {
          col = normU < -0.35 ? '#fef08a' : normU < 0.25 ? (dither || normU < 0.05 ? '#eab308' : '#ca8a04') : '#a16207';
        } else if (!brokenOnly && v >= 7.5 && v <= 18.5 && Math.abs(u) <= hw - 0.8) {
          col =
            v < 9 || v > 17
              ? '#d9b382'
              : normU < -0.35
                ? '#f5e6cc'
                : normU < 0.35
                  ? '#d6ba94'
                  : '#a88a66';
        } else {
          col =
            normU < -0.58
              ? '#4ac462'
              : normU < -0.32
                ? normU < -0.42 || dither
                  ? '#bbf7d0'
                  : '#4ac462'
                : normU < 0.28
                  ? '#227a38'
                  : normU < 0.65
                    ? !dither
                      ? '#145328'
                      : '#227a38'
                    : '#0c3018';
        }
        cells.set(gy * 2048 + gx, col);
      }
    }

    ctx.fillStyle = '#0b1020';
    for (const key of cells.keys()) {
      const gx = key % 2048;
      const gy = Math.floor(key / 2048);
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const nk = (gy + dy) * 2048 + (gx + dx);
        if (!cells.has(nk)) ctx.fillRect((gx + dx) * PX, (gy + dy) * PX, PX, PX);
      }
    }

    for (const [key, col] of cells.entries()) {
      const gx = key % 2048;
      const gy = Math.floor(key / 2048);
      ctx.fillStyle = col;
      ctx.fillRect(gx * PX, gy * PX, PX, PX);
    }
  }

  /**
   * Outline-free high-resolution 2x2-pixel champagne starburst splash:
   * Sharp needle-tapered liquid plumes, forked wisps, and fine 2px mist droplets that break into
   * falling champagne beads cleanly on the 2px grid (matching concept_scene1_keynote).
   */
  private drawHiresSplash(ctx: CanvasRenderingContext2D, ox: number, oy: number, post: number): void {
    const PX = 2;
    const cells = new Map<number, number>(); // key -> 0 (#eab308), 1 (#fde68a), 2 (#fffcf0)

    const stampDisc = (cx: number, cy: number, r: number, tone: number) => {
      const gxC = Math.round(cx / PX);
      const gyC = Math.round(cy / PX);
      if (r <= 1.6) {
        const key = gyC * 2048 + gxC;
        if ((cells.get(key) ?? -1) < tone) cells.set(key, tone);
        return;
      }
      const radG = Math.ceil(r / PX);
      for (let dy = -radG; dy <= radG; dy++) {
        for (let dx = -radG; dx <= radG; dx++) {
          const wx = (gxC + dx + 0.5) * PX - cx;
          const wy = (gyC + dy + 0.5) * PX - cy;
          if (wx * wx + wy * wy <= r * r) {
            const tLocal =
              wx - wy * 0.8 < -r * 0.22 && tone >= 1
                ? 2
                : wx + wy > r * 0.45 && tone === 1
                  ? 0
                  : tone;
            const key = (gyC + dy) * 2048 + (gxC + dx);
            if ((cells.get(key) ?? -1) < tLocal) cells.set(key, tLocal);
          }
        }
      }
    };

    const jets: ReadonlyArray<[number, number, number, number, number, number, number]> = [
      [-156, 112, 9.0, -12, 18, 0.86, -18],
      [-138, 128, 11.0, -8, 14, 0.92, 16],
      [-118, 84, 7.0, -4, 10, 0.74, 0],
      [-98, 106, 8.5, 2, 8, 0.82, -14],
      [-76, 92, 7.5, 6, 10, 0.78, 0],
      [-54, 122, 8.5, 14, 16, 0.9, 18],
      [-32, 86, 6.5, 12, 18, 0.72, 0],
      [-10, 104, 7.5, 16, 24, 0.84, -15],
      [8, 126, 8.5, 18, 32, 0.9, 14],
      [26, 94, 7.0, 12, 34, 0.8, 0],
      [46, 128, 10.5, 14, 38, 0.96, -16],
      [68, 104, 8.5, 6, 36, 0.88, 0],
      [92, 96, 8.0, -2, 38, 0.84, 15],
      [114, 116, 9.5, -10, 34, 0.92, -14],
      [138, 124, 11.5, -16, 28, 0.94, 16],
      [158, 92, 8.5, -14, 22, 0.8, 0],
      [176, 78, 7.0, -12, 18, 0.72, 0],
    ];

    for (let j = 0; j < jets.length; j++) {
      const [angDeg, maxLen, r0, cxOff, cyOff, baseDur, forkDeg] = jets[j];
      const dur = baseDur * 1.95;
      if (post > dur) continue;
      const uT = post / dur;
      const reach = Math.min(1, Math.pow(uT * 1.85, 0.32)) * (maxLen * 1.12);
      const tail = Math.max(0, (uT - 0.44) / 0.56) * maxLen * 0.78;
      if (reach <= tail + 4) continue;

      const rad = (angDeg * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      const steps = Math.max(14, Math.floor((reach - tail) / 1.8));

      for (let s = 0; s <= steps; s++) {
        if (uT > 0.58 && ((s + j * 3) % 6) < Math.floor((uT - 0.58) * 9)) continue;

        const frac = s / steps;
        const dist = tail + (reach - tail) * frac;
        const along = dist / (maxLen * 1.12);
        const px = ox + dx * dist + cxOff * along * along;
        const py = oy + dy * dist + cyOff * along * along + 92 * post * post;
        const lifeThick = uT < 0.52 ? 1 : Math.max(0.38, 1 - (uT - 0.52) * 1.15);
        const taper = Math.pow(Math.max(0, 1 - along * 0.94), 1.2) * lifeThick;
        const r = r0 * 1.18 * taper;
        if (r < 1.3 && uT > 0.55) continue;
        stampDisc(px, py, r, along > 0.64 ? 2 : 1);

        if (forkDeg !== 0 && along > 0.48 && along < 0.86 && uT < 0.72) {
          const fAlong = (along - 0.48) / 0.38;
          const fRad = ((angDeg + forkDeg * 1.8) * Math.PI) / 180;
          stampDisc(
            px + Math.cos(fRad) * (fAlong * 24),
            py + Math.sin(fRad) * (fAlong * 24),
            Math.max(1.5, 3.6 * (1 - fAlong) * lifeThick),
            2,
          );
        }
      }
    }

    // Lush frothy golden-cream impact core lingering over the first 0.85s
    if (post < 0.85) {
      const k = 1 - Math.pow(post / 0.85, 1.35);
      const coreBlobs: ReadonlyArray<[number, number, number, number]> = [
        [0, 0, 26, 1],
        [-12, -8, 19, 2],
        [10, 8, 18, 0],
        [-8, 12, 18, 1],
        [8, -10, 16, 2],
        [0, 16, 15, 1],
      ];
      for (const [bx, by, br, bt] of coreBlobs) {
        stampDisc(ox + bx * k, oy + by * k + 52 * post * post, br * k + 2, bt);
      }
    }

    const palette = ['#eab308', '#fde68a', '#fffcf0'];
    for (const [key, tone] of cells.entries()) {
      const gx = key % 2048;
      const gy = Math.floor(key / 2048);
      ctx.fillStyle = palette[tone];
      ctx.fillRect(gx * PX, gy * PX, PX, PX);
    }

    // Fine 2x2 & directional 4x2 spray droplets & tiny emerald glass shards
    for (let i = 0; i < 52; i++) {
      const ang = ((i * 137.5 + 19) % 360) * (Math.PI / 180);
      const dur = 0.68 + (i % 7) * 0.18;
      if (post > dur) continue;
      const spd = 102 + (i % 8) * 24;
      const dist = 16 + spd * Math.pow(post, 0.68);
      const px = ox + Math.cos(ang) * dist;
      const py = oy + Math.sin(ang) * dist + 155 * post * post;
      const gx = Math.round(px / PX);
      const gy = Math.round(py / PX);
      const isShard = i % 11 === 0;
      ctx.fillStyle = isShard ? '#229e44' : i % 3 !== 0 ? '#fffcf0' : '#fde68a';
      ctx.fillRect(gx * PX, gy * PX, PX, PX);
      if (i % 3 === 0 && post < dur * 0.7) {
        ctx.fillRect((gx + Math.round(Math.cos(ang))) * PX, (gy + Math.round(Math.sin(ang))) * PX, PX, PX);
      }
    }
  }

  private drawScene1RibbonAndBottle(ctx: CanvasRenderingContext2D, t: number, _dt: number, shipY: number): void {
    const PX = 2;
    const pivotX = 1054;
    const pivotY = Math.round((144 + shipY) / PX) * PX;
    // Exact hull point where the swinging bottle's glass belly strikes at theta = -0.34
    const impactX = 1082;
    const impactY = Math.round((308 + shipY) / PX) * PX;
    const shatterAt = S1_SHATTER_AT;
    const ropeLen = 136;

    // 2px-grid brass rail tie-point on the bow gunwale
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(pivotX - 6, pivotY - 4, 14, 8);
    ctx.fillStyle = '#d6b270';
    ctx.fillRect(pivotX - 4, pivotY - 2, 10, 4);

    if (!this.bottleShattered) {
      const swingU = Math.min(1, t / shatterAt);
      const easeIn = swingU * swingU * (0.35 + 0.65 * swingU);
      const theta = -1.12 + easeIn * 0.78;
      const neckX = pivotX - Math.sin(theta) * ropeLen;
      const neckY = pivotY + Math.cos(theta) * ropeLen;

      this.drawHiresRope(ctx, pivotX, pivotY, neckX, neckY);
      this.drawHiresBottle(ctx, neckX, neckY, -(theta - 0.16), false);
    } else {
      const post = t - shatterAt;

      // High-res 2x2-pixel needle-tapered champagne starburst & spray at exact bottle belly impact
      if (post < 3.1) {
        this.drawHiresSplash(ctx, impactX, impactY, post * 0.78);
      }

      // Continuous damped recoil starting smoothly from impact angle theta = -0.34 (no position jump)
      const recoilTheta =
        -0.2 - Math.exp(-post * 1.75) * (0.14 * Math.cos(post * 5.2) + 0.16 * Math.sin(post * 5.2));
      const stubX = pivotX - Math.sin(recoilTheta) * ropeLen;
      const stubY = pivotY + Math.cos(recoilTheta) * ropeLen;
      const stubAngle = -(recoilTheta - 0.16);

      // Exact pixel center of the broken bottle neck's jagged open bottom (v = -3 in drawHiresBottle)
      const mouthX = stubX - Math.sin(stubAngle) * 24;
      const mouthY = stubY + Math.cos(stubAngle) * 24;

      this.drawHiresRope(ctx, pivotX, pivotY, stubX, stubY);
      // Pour residual champagne directly out of the swinging broken bottle neck before drawing the glass rim over it
      this.drawBottleNeckStream(ctx, mouthX, mouthY, stubAngle, post);
      this.drawHiresBottle(ctx, stubX, stubY, stubAngle, true);
    }
  }

  private drawBottleNeckStream(
    ctx: CanvasRenderingContext2D,
    mouthX: number,
    mouthY: number,
    stubAngle: number,
    post: number,
  ): void {
    if (post > 3.8) return;
    const PX = 2;
    const sa = Math.sin(stubAngle);
    const ca = Math.cos(stubAngle);
    const fade = Math.max(0, 1 - Math.max(0, post - 2.1) / 1.7);
    if (fade <= 0.02) return;

    // Cohesive 2px champagne stream pouring from inside the broken glass mouth and arcing down under gravity
    const exitSpd = 38 * (0.35 + 0.65 * fade);
    const maxArc = Math.min(0.62, post * 1.45) * (0.45 + 0.55 * fade);
    for (let s = 0; s <= maxArc; s += 0.018) {
      // Slight lateral slosh wave propagating down the falling stream
      const wave = Math.sin(s * 22 - post * 16) * (s * 5);
      const px = mouthX - sa * exitSpd * s + ca * wave;
      const py = mouthY + ca * exitSpd * s + 225 * s * s;
      const gx = Math.round(px / PX) * PX;
      const gy = Math.round(py / PX) * PX;

      // Upper stream is a solid 4px->2px frothy ribbon; lower half breaks into sparkling 2px beads
      const breakup = s > maxArc * 0.62 && ((Math.floor((s - post * 0.6) * 45) & 1) === 1);
      if (breakup) continue;

      const nearMouth = s < 0.16;
      ctx.fillStyle = nearMouth
        ? `rgba(255, 252, 240, ${(0.92 * fade).toFixed(3)})`
        : ((gx + gy) & 2) === 0
          ? `rgba(254, 249, 195, ${(0.84 * fade).toFixed(3)})`
          : `rgba(251, 191, 36, ${(0.68 * fade).toFixed(3)})`;
      ctx.fillRect(gx - (nearMouth ? PX : 0), gy, nearMouth ? PX * 2 : PX, PX);
    }

    // Individual trailing drips falling from the jagged glass lip as the stream tapers off
    for (let d = 0; d < 5; d++) {
      const dripAge = ((post * 1.7 + d * 0.23) % 0.75);
      if (post < d * 0.12) continue;
      const lateral = (d - 2) * 2.2;
      const dx = mouthX + ca * lateral - sa * (16 * dripAge);
      const dy = mouthY + sa * lateral + ca * (16 * dripAge) + 235 * dripAge * dripAge;
      ctx.fillStyle = d % 2 === 0
        ? `rgba(255, 255, 255, ${(0.85 * fade).toFixed(3)})`
        : `rgba(253, 230, 138, ${(0.75 * fade).toFixed(3)})`;
      ctx.fillRect(Math.round(dx / PX) * PX, Math.round(dy / PX) * PX, PX, PX);
    }
  }

  // ------------------------------------------------------------------ SCENE 2: BELOW THE KEEL

  private renderScene2Keel(ctx: CanvasRenderingContext2D, t: number, dt: number): void {
    const u = Math.min(1, t / SCENE_DUR);
    const motion = this.reducedMotion ? 0 : 1;

    if (t >= S3_FAIL_AT && !this.ticketChimePlayed) {
      this.ticketChimePlayed = true;
      this.playHullAlarmBeeps();
    }

    // Gentle, heavy sub-surface hull tremor + unhurried push-in on the buckling seam (705, 395)
    const shakeAmp = motion * (0.7 + u * 2.4);
    const shakeX = Math.sin(t * 32) * shakeAmp;
    const shakeY = Math.cos(t * 27) * shakeAmp * 0.8;
    const zoom = 1.03 + u * 0.085 * motion;

    ctx.save();
    ctx.translate(705 + shakeX, 395 + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-705, -395);

    // 1. Abyssal Background & Sinking Champagne Flute shifted +84px right so the flute & sun shafts
    // sit cleanly in the open water to the right of the continuous upward-sweeping bow!
    ctx.fillStyle = '#031124';
    ctx.fillRect(-40, -40, SCENE_W + 80, SCENE_H + 80);
    const bgShiftX = Math.round(84 + (u - 0.5) * 20 * motion);
    const bgShiftY = Math.round(-12 + (u - 0.5) * 14 * motion);
    if (this.loaded.s2_abyss) {
      ctx.drawImage(this.imgs.s2_abyss, bgShiftX, bgShiftY, SCENE_W + 24, SCENE_H + 24);
    }

    // 1b. Multi-Band Bubble-Reactive Abyssal God-Rays in the open water ahead of the bow (#10)
    this.drawScene2GodRays(ctx, t, motion);

    // 1c. Startled Abyssal Fish Silhouettes drifting near the flute before darting at rivet pop (#12)
    this.drawScene2AbyssalFish(ctx, t, motion);

    // 2. Midground Riveted Crimson-and-Navy Hull Plate & Silver Duct Tape
    if (this.loaded.s2_hull) {
      ctx.drawImage(this.imgs.s2_hull, 0, 0);
      // 2a. Diegetic waterlogged "✦ POWERED BY VIBES" vinyl sticker slapped onto the left crimson hull plate
      this.drawScene2VibesSticker(ctx, t, motion);
      // 2a-bis. Woven 2x2-Pixel Underwater Caustic Light Lattice wrapped strictly onto the hull & sticker (#9)
      this.drawScene2HullCausticMesh(ctx, t, motion);
    }

    // 2a-ter. Clean 2x2-Grid Pixel-Art Tumbling Champagne Flute & Ray-Lit Drifting Confetti in the open water!
    {
      const fluteX = 1246 + Math.sin(t * 1.1) * 12 * motion;
      const fluteY = 205 + u * 165 * (0.35 + 0.65 * motion);
      const fluteAngle = 0.72 + t * 0.38 * motion;
      this.drawHiresChampagneFlute(ctx, fluteX, fluteY, fluteAngle, t, motion);

      // Tiny sinking confetti flecks brightening as they cross abyssal god-rays (#10)
      const fleckCols = ['#38bdf8', '#fb923c', '#fde047', '#f472b6'];
      for (let f = 0; f < 8; f++) {
        const fx = 1190 + ((f * 31) % 120) + Math.sin(t * 2 + f) * 8 * motion;
        const fy = 125 + f * 38 + u * 140 * (0.35 + 0.65 * motion);
        const rayBoost = this.godRayIntensityAt(fx, fy, t, motion);
        ctx.fillStyle = rayBoost > 0.35 ? '#ffffff' : fleckCols[f % fleckCols.length];
        ctx.fillRect(Math.round(fx / 2) * 2, Math.round(fy / 2) * 2, 6, 4);
      }
    }

    // 2b. Live Glitching Neon Cyan/Magenta AI Wireframe Patch, Peeling Tape & Scanline (#11)
    this.drawScene2HologramAndLeak(ctx, t, dt, motion);

    // 2c. Diegetic Telemetry HUD Callout pinned to the failing patch
    this.drawScene2HudBadge(ctx, t);

    // 3. Foreground Underwater Trench Girders (1.42x parallax — expands outward on zoom)
    if (this.loaded.s2_girders) {
      ctx.save();
      const fgScale = 1 + u * 0.09 * motion;
      ctx.translate(SCENE_W * 0.5, SCENE_H * 0.5);
      ctx.scale(fgScale, fgScale);
      ctx.translate(-SCENE_W * 0.5, -SCENE_H * 0.5);
      ctx.drawImage(this.imgs.s2_girders, 0, 0);
      ctx.restore();
    }

    // Foreground shaded round 2x2-pixel underwater bubbles & bioluminescent marine-snow motes
    for (let m = 0; m < 26; m++) {
      const mx = ((m * 163 + t * 14 * motion) % SCENE_W);
      const my = ((m * 97 - t * 22 * motion) % SCENE_H + SCENE_H) % SCENE_H;
      const lit = this.godRayIntensityAt(mx, my, t, motion);
      ctx.fillStyle =
        lit > 0.3
          ? 'rgba(224, 242, 254, 0.82)'
          : m % 3 === 0
            ? 'rgba(103, 232, 249, 0.48)'
            : 'rgba(186, 230, 253, 0.28)';
      ctx.fillRect(Math.round(mx / 2) * 2, Math.round(my / 2) * 2, 2, 2);
    }

    for (const b of this.bubbles) {
      if (!b.fore) continue;
      b.x += (b.vx + Math.sin(t * 3 + b.y * 0.02) * 16) * dt * (0.3 + 0.7 * motion);
      b.y += b.vy * dt * (0.3 + 0.7 * motion);
      if (b.y < -24) {
        b.y = SCENE_H + 24;
        b.x = (b.x + 211) % SCENE_W;
      }
      const rayLit = this.godRayIntensityAt(b.x, b.y, t, motion);
      this.drawPixelSphereBubble(ctx, b.x, b.y, b.r, 0.36 + rayLit * 0.38, rayLit);
    }

    // Subtle deep-trench indigo vignette framing the abyss (#10)
    const vg = ctx.createRadialGradient(740, 384, 340, 688, 384, 820);
    vg.addColorStop(0, 'rgba(2, 8, 23, 0)');
    vg.addColorStop(1, 'rgba(2, 6, 20, 0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(-40, -40, SCENE_W + 80, SCENE_H + 80);

    ctx.restore();
  }

  private godRayIntensityAt(x: number, y: number, t: number, motion: number): number {
    const rays: ReadonlyArray<[number, number, number]> = [
      [1156, 46, 0.0],
      [1272, 62, 1.7],
      [1374, 40, 3.1],
    ];
    let best = 0;
    for (const [topX, halfW, ph] of rays) {
      const sway = Math.sin(t * 1.15 * motion + ph) * 18 * motion;
      const centerAtY = topX + sway - y * 0.31;
      const d = Math.abs(x - centerAtY);
      if (d < halfW) {
        const k = (1 - d / halfW) * (0.65 + 0.35 * Math.sin(t * 2.1 + ph));
        if (k > best) best = k;
      }
    }
    return best;
  }

  private drawScene2GodRays(ctx: CanvasRenderingContext2D, t: number, motion: number): void {
    const rays: ReadonlyArray<[number, number, number]> = [
      [1156, 46, 0.0],
      [1272, 62, 1.7],
      [1374, 40, 3.1],
    ];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [topX, halfW, ph] of rays) {
      const sway = Math.sin(t * 1.15 * motion + ph) * 18 * motion;
      const tx = topX + sway;
      const bx = tx - 808 * 0.31;
      const pulse = 0.055 + 0.03 * Math.sin(t * 2.1 + ph);
      const rg = ctx.createLinearGradient(tx, -20, bx, 788);
      rg.addColorStop(0, `rgba(103, 232, 249, ${(pulse * 1.35).toFixed(3)})`);
      rg.addColorStop(0.55, `rgba(34, 211, 238, ${pulse.toFixed(3)})`);
      rg.addColorStop(1, 'rgba(14, 116, 144, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(tx - halfW, -20);
      ctx.lineTo(tx + halfW, -20);
      ctx.lineTo(bx + halfW * 1.25, 788);
      ctx.lineTo(bx - halfW * 1.25, 788);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawScene2HullCausticMesh(ctx: CanvasRenderingContext2D, t: number, motion: number): void {
    const cw = SCENE_W >> 1; // 688 -> 1px here = exact 2x2 screen pixel grid!
    const ch = SCENE_H >> 1; // 384
    if (!this.s2CausticCanvas) {
      this.s2CausticCanvas = document.createElement('canvas');
      this.s2CausticCanvas.width = cw;
      this.s2CausticCanvas.height = ch;
    }
    const cctx = this.s2CausticCanvas.getContext('2d');
    if (!cctx) return;

    cctx.globalCompositeOperation = 'source-over';
    cctx.clearRect(0, 0, cw, ch);
    cctx.imageSmoothingEnabled = false;

    // Intersecting undulating underwater caustic filaments (brighter near upper water surface)
    cctx.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) {
      const alpha = Math.max(0.08, 0.36 - i * 0.02);
      cctx.strokeStyle = `rgba(125, 211, 252, ${alpha.toFixed(3)})`;
      cctx.beginPath();
      const baseY = 14 + i * 27;
      for (let x = 0; x <= 640; x += 12) {
        const y =
          baseY +
          Math.sin(x * 0.032 + t * 1.85 * motion + i * 0.85) * 9 +
          Math.cos(x * 0.017 - t * 1.25 * motion + i) * 5;
        if (x === 0) cctx.moveTo(x, y);
        else cctx.lineTo(x, y);
      }
      cctx.stroke();
    }
    for (let j = 0; j < 13; j++) {
      cctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
      cctx.beginPath();
      const baseX = 24 + j * 48;
      for (let y = 0; y <= ch; y += 12) {
        const x =
          baseX -
          y * 0.18 +
          Math.sin(y * 0.038 - t * 1.6 * motion + j * 1.1) * 11;
        if (y === 0) cctx.moveTo(x, y);
        else cctx.lineTo(x, y);
      }
      cctx.stroke();
    }

    // Mask strictly to s2_hull's opaque silhouette so zero caustics bleed into open abyssal water
    cctx.globalCompositeOperation = 'destination-in';
    cctx.drawImage(this.imgs.s2_hull, 0, 0, cw, ch);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.24;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.s2CausticCanvas, 0, 0, SCENE_W, SCENE_H);
    ctx.restore();
  }

  /**
   * Artifact-free 2x2-pixel crystal champagne flute locked to the screen's 2px grid at any tumble angle
   * (replaces the noisy s2_flute.webp cutout that carried stray diagonal sun-ray stripes).
   */
  private drawHiresChampagneFlute(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    angleRad: number,
    t: number,
    motion: number,
  ): void {
    const PX = 2;
    const ca = Math.cos(angleRad);
    const sa = Math.sin(angleRad);
    const gxC = Math.round(cx / PX);
    const gyC = Math.round(cy / PX);
    const span = 24;
    const cells = new Map<number, string>();

    for (let gy = gyC - span; gy <= gyC + span; gy++) {
      for (let gx = gxC - span; gx <= gxC + span; gx++) {
        const wx = (gx + 0.5) * PX - cx;
        const wy = (gy + 0.5) * PX - cy;
        const u = (wx * ca + wy * sa) / PX;
        const v = (-wx * sa + wy * ca) / PX;

        if (v < -18 || v > 17.4) continue;

        let hw: number;
        if (v <= 2) {
          // Tapered tulip crystal bowl (v = -18 rim down to v = +2 stem collar)
          hw = 1.3 + 4.9 * Math.sin(((2 - v) / 20) * Math.PI * 0.62);
        } else if (v < 14.6) {
          // Slender stem + subtle collar/base flare
          hw = v < 3.4 || v > 13.4 ? 1.65 : 1.05;
        } else {
          // Elliptical crystal foot disc
          const nv = (v - 16.0) / 1.45;
          if (Math.abs(nv) > 1) continue;
          hw = 5.8 * Math.sqrt(1 - nv * nv);
        }

        if (Math.abs(u) > hw) continue;

        const key = gy * 2048 + gx;
        const normU = u / Math.max(1, hw);
        const dither = ((gx + gy) & 1) === 0;

        if (v > 2) {
          // Stem & foot crystal shading
          cells.set(key, normU < 0 ? '#e0f2fe' : '#7dd3fc');
          continue;
        }

        // Rim lip & outer crystal wall
        if (v < -16.7 || v > 0.7 || Math.abs(u) > hw - 1.15) {
          cells.set(key, normU < 0.15 ? '#e0f2fe' : '#7dd3fc');
          continue;
        }

        // Left crystal specular glint ribbon
        if (normU > -0.7 && normU < -0.35 && v > -15.5 && v < -1.2) {
          cells.set(key, '#ffffff');
          continue;
        }

        // Residual golden champagne sloshing in the lower half of the bowl
        const meniscus = -6.2 + Math.sin(angleRad) * u * 0.35;
        if (v >= meniscus) {
          if (v < meniscus + 1.3) {
            cells.set(key, '#fef9c3');
          } else {
            cells.set(key, normU < -0.15 ? '#fde047' : dither ? '#eab308' : '#ca8a04');
          }
        } else {
          // Translucent crystal interior letting abyssal water & sun-rays show through
          cells.set(key, 'rgba(125, 211, 252, 0.36)');
        }
      }
    }

    // Crisp 2px dark abyssal outline around the entire glass silhouette
    ctx.fillStyle = '#051626';
    for (const key of cells.keys()) {
      const gx = key % 2048;
      const gy = Math.floor(key / 2048);
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const nk = (gy + dy) * 2048 + (gx + dx);
        if (!cells.has(nk)) ctx.fillRect((gx + dx) * PX, (gy + dy) * PX, PX, PX);
      }
    }

    for (const [key, col] of cells.entries()) {
      ctx.fillStyle = col;
      ctx.fillRect((key % 2048) * PX, Math.floor(key / 2048) * PX, PX, PX);
    }

    // Tiny effervescent 2x2 bubbles escaping upward from the open flute rim
    const rimX = cx + sa * 36;
    const rimY = cy - ca * 36;
    for (let b = 0; b < 3; b++) {
      const age = ((t * 0.85 * (0.3 + 0.7 * motion) + b * 0.33) % 1);
      const bx = rimX + Math.sin(t * 3 + b * 2) * 4 - b * 2;
      const by = rimY - age * 28;
      ctx.fillStyle = `rgba(224, 242, 254, ${((1 - age) * 0.8).toFixed(3)})`;
      ctx.fillRect(Math.round(bx / PX) * PX, Math.round(by / PX) * PX, PX, PX);
    }
  }

  /**
   * Draws a diegetic, slightly waterlogged "✦ POWERED BY VIBES" vinyl tech badge slapped flush
   * (+27.7° seam angle) onto the upper-left riveted crimson hull plate, with an authentic dog-ear corner curl.
   */
  private drawScene2VibesSticker(ctx: CanvasRenderingContext2D, t: number, motion: number): void {
    const PX = 2;
    const cx = 236;
    const cy = 268;
    const ang = 0.484; // Matches the +27.7° riveted crimson hull plate seam
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const hw = 45; // 90px half-width -> 180px wide
    const hh = 14; // 28px half-height -> 56px tall
    const cornerR = 5;

    // Diagonal peel crease u - v = creaseC; k breathes gently as underwater current lifts the curled corner
    const creaseC = 37.5;
    const curlK = 0.78 + Math.sin(t * 6.2 * motion) * 0.1 * motion;

    const pillSdf = (u: number, v: number): number => {
      const qx = Math.abs(u) - (hw - cornerR);
      const qy = Math.abs(v) - (hh - cornerR);
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - cornerR;
    };

    const bodyCells = new Map<number, string>();
    const residueCells = new Set<number>();
    const flapCells = new Map<number, string>();

    const spanX = 54;
    const spanY = 38;
    const gxC = Math.round(cx / PX);
    const gyC = Math.round(cy / PX);

    for (let gy = gyC - spanY; gy <= gyC + spanY; gy++) {
      for (let gx = gxC - spanX; gx <= gxC + spanX; gx++) {
        const wx = (gx + 0.5) * PX - cx;
        const wy = (gy + 0.5) * PX - cy;
        const u = (wx * ca + wy * sa) / PX;
        const v = (-wx * sa + wy * ca) / PX;
        const key = gy * 2048 + gx;

        const dist = pillSdf(u, v);
        if (dist <= 0) {
          if (u - v > creaseC) {
            // Lifted upper-right corner exposes faint dark adhesive residue on the crimson hull plate
            residueCells.add(key);
          } else {
            // Adhered sticker body
            if (dist > -2.1) {
              bodyCells.set(key, v < 0 ? '#cbd5e1' : '#94a3b8');
            } else {
              const holoBand = Math.sin(u * 0.22 + v * 0.35 - t * 1.6 * motion);
              const col =
                holoBand > 0.55
                  ? '#164e63'
                  : holoBand < -0.55
                    ? '#31255a'
                    : v < 0
                      ? '#112642'
                      : '#0b192e';
              bodyCells.set(key, col);
            }
          }
        }

        // Exact reflected dog-ear curl across the diagonal crease (u - v = creaseC)
        if (u - v <= creaseC) {
          const delta = (creaseC - (u - v)) / curlK;
          if (delta >= 0 && delta <= 26) {
            const uOrig = u + (1 + curlK) * 0.5 * delta;
            const vOrig = v - (1 + curlK) * 0.5 * delta;
            if (pillSdf(uOrig, vOrig) <= 0) {
              // Cylindrical specular roll near crease -> matte pale adhesive backing toward tip
              const flapCol = delta < 2.2 ? '#f1f5f9' : delta < 6.5 ? '#cbd5e1' : '#94a3b8';
              flapCells.set(key, flapCol);
            }
          }
        }
      }
    }

    // 1. Subtle wet glue ghost on crimson hull where the corner lifted away
    ctx.fillStyle = 'rgba(8, 10, 20, 0.28)';
    for (const key of residueCells) {
      ctx.fillRect((key % 2048) * PX, Math.floor(key / 2048) * PX, PX, PX);
    }

    // 2. Crisp 2px dark outline around adhered sticker body
    ctx.fillStyle = '#07101f';
    for (const key of bodyCells.keys()) {
      const gx = key % 2048;
      const gy = Math.floor(key / 2048);
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const nk = (gy + dy) * 2048 + (gx + dx);
        if (!bodyCells.has(nk)) ctx.fillRect((gx + dx) * PX, (gy + dy) * PX, PX, PX);
      }
    }

    // 3. Adhered sticker vinyl border & holographic fill
    for (const [key, col] of bodyCells.entries()) {
      ctx.fillStyle = col;
      ctx.fillRect((key % 2048) * PX, Math.floor(key / 2048) * PX, PX, PX);
    }

    // 4. Rotated diegetic sparkle emblem + "POWERED BY / VIBES™" typography (clipped to adhered body)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);

    const sx = -54;
    const sy = 0;
    ctx.fillStyle = '#fde047';
    ctx.fillRect(sx - 2, sy - 12, 4, 24);
    ctx.fillRect(sx - 12, sy - 2, 24, 4);
    ctx.fillRect(sx - 6, sy - 6, 12, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx - 2, sy - 2, 4, 4);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(sx + 8, sy - 10, 4, 4);

    ctx.textBaseline = 'middle';
    ctx.font = '800 9px "JetBrains Mono", monospace';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('POWERED BY', -32, -10);

    ctx.font = '900 18px "JetBrains Mono", monospace';
    ctx.fillStyle = '#06101e';
    ctx.fillText('VIBES™', -32, 10);
    ctx.fillStyle = '#fde047';
    ctx.fillText('VIBES™', -33, 8);

    // Subtle underwater depth tint across the sticker face
    ctx.fillStyle = 'rgba(6, 28, 52, 0.22)';
    ctx.fillRect(-84, -24, 146, 48);
    ctx.restore();

    // 5. Drop shadow + 2px-outlined reflected dog-ear corner flap on the exact 2x2 pixel grid
    ctx.fillStyle = 'rgba(4, 9, 20, 0.55)';
    for (const key of flapCells.keys()) {
      const gx = (key % 2048) - 1;
      const gy = Math.floor(key / 2048) + 2;
      const sk = gy * 2048 + gx;
      if (!flapCells.has(sk) && bodyCells.has(sk)) {
        ctx.fillRect(gx * PX, gy * PX, PX, PX);
      }
    }

    ctx.fillStyle = '#07101f';
    for (const key of flapCells.keys()) {
      const gx = key % 2048;
      const gy = Math.floor(key / 2048);
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const nk = (gy + dy) * 2048 + (gx + dx);
        if (!flapCells.has(nk)) ctx.fillRect((gx + dx) * PX, (gy + dy) * PX, PX, PX);
      }
    }

    for (const [key, col] of flapCells.entries()) {
      ctx.fillStyle = col;
      ctx.fillRect((key % 2048) * PX, Math.floor(key / 2048) * PX, PX, PX);
    }
  }

  private drawScene2AbyssalFish(ctx: CanvasRenderingContext2D, t: number, motion: number): void {
    const PX = 2;
    const popAt = S3_FAIL_AT; // School swims calmly for 3.65s until hull hallucination triggers!
    const startled = t >= popAt && motion > 0;
    const sAge = Math.max(0, t - popAt);

    // Positioned in the lower-right open-water wedge (x=1145..1245, y=525..635) below the sinking flute
    const school: ReadonlyArray<[number, number, number]> = [
      [1156, 548, 0.0],
      [1184, 532, 0.8],
      [1198, 566, 1.5],
      [1226, 546, 2.1],
      [1172, 588, 2.9],
      [1214, 584, 3.6],
      [1242, 564, 4.2],
    ];

    for (let i = 0; i < school.length; i++) {
      const [bx, by, ph] = school[i];
      let fx: number;
      let fy: number;
      let dir: 1 | -1;
      if (!startled) {
        fx = bx - t * 12 * motion + Math.sin(t * 2.4 + ph) * 5 * motion;
        fy = by + Math.cos(t * 2.1 + ph) * 6 * motion;
        dir = -1; // Swimming peacefully leftward in the open abyss
      } else {
        const preX = bx - popAt * 12 + Math.sin(popAt * 2.4 + ph) * 5;
        const preY = by + Math.cos(popAt * 2.1 + ph) * 6;
        const dartSpd = 155 + (i % 4) * 26;
        fx = preX + sAge * sAge * 95 + sAge * dartSpd;
        fy = preY + (i - 3) * 12 * sAge + Math.sin(sAge * 24 + ph) * 4;
        dir = 1; // Darting rightward into the abyss!
      }

      if (fx > SCENE_W + 40) continue;
      const gx = Math.round(fx / PX) * PX;
      const gy = Math.round(fy / PX) * PX;
      const tailWag = Math.round(Math.sin(t * (startled ? 34 : 9) + ph)) * PX;

      // Crisp 2px-grid abyssal teal silhouette + bioluminescent dorsal ridge & eye
      ctx.fillStyle = '#083344';
      ctx.fillRect(gx - PX * 3, gy, PX * 6, PX * 2);
      ctx.fillRect(gx + dir * PX * 3, gy, PX, PX * 2);
      ctx.fillRect(gx - dir * PX * 4, gy - PX + tailWag, PX, PX * 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(gx - PX, gy - PX, PX * 3, PX);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(gx + (dir > 0 ? PX * 2 : -PX * 2), gy, PX, PX);

      // Tiny startle turn-bubble right as the school pivots
      if (startled && sAge < 0.4 && i % 2 === 0) {
        ctx.fillStyle = `rgba(186, 230, 253, ${(1 - sAge / 0.4).toFixed(3)})`;
        ctx.fillRect(gx - PX * 5, gy - Math.round((sAge * 24) / PX) * PX, PX, PX);
      }
    }
  }

  private drawPixelSphereBubble(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    alpha: number,
    rayLit = 0,
  ): void {
    const PX = 2;
    const gxC = Math.round(cx / PX);
    const gyC = Math.round(cy / PX);
    const rg = Math.max(1, Math.round(r / PX));
    const bright = rayLit > 0.28;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    for (let dy = -rg; dy <= rg; dy++) {
      for (let dx = -rg; dx <= rg; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > rg * rg + 0.4) continue;
        const isRim = d2 >= (rg - 1) * (rg - 1);
        const isSpec = dx === -Math.max(1, rg - 1) && dy === -Math.max(1, rg - 1);
        ctx.fillStyle = isSpec
          ? '#ffffff'
          : isRim
            ? bright
              ? '#e0f2fe'
              : '#7dd3fc'
            : bright
              ? 'rgba(125, 211, 252, 0.58)'
              : 'rgba(56, 189, 248, 0.42)';
        ctx.fillRect((gxC + dx) * PX, (gyC + dy) * PX, PX, PX);
      }
    }
    ctx.restore();
  }

  private drawScene2HologramAndLeak(
    ctx: CanvasRenderingContext2D,
    t: number,
    dt: number,
    motion: number,
  ): void {
    const glitch = Math.sin(t * 29) > 0.78 || (t > 2.5 && Math.sin(t * 47) > 0.45);
    const jitterX = glitch && motion ? Math.round(Math.sin(t * 91) * 7) : 0;

    // Rotated neon wireframe mesh centered over the jagged seam
    ctx.save();
    ctx.translate(698 + jitterX, 404);
    ctx.rotate(-0.62);
    ctx.globalCompositeOperation = 'lighter';

    const cols = 8;
    const rows = 8;
    const spanW = 210;
    const spanH = 220;

    const gridPt = (gx: number, gy: number): [number, number] => {
      const nx = gx / cols - 0.5;
      const ny = gy / rows - 0.5;
      const dist = Math.hypot(nx, ny);
      const bulge = Math.max(0, 1 - dist * 2.1) * (18 + Math.sin(t * 9) * 6);
      return [nx * spanW + bulge * 0.7, ny * spanH - bulge];
    };

    ctx.lineWidth = 2;
    for (let r = 0; r <= rows; r++) {
      ctx.strokeStyle = glitch && r % 2 === 0 ? 'rgba(244, 114, 182, 0.85)' : 'rgba(34, 211, 238, 0.72)';
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const [px, py] = gridPt(c, r);
        if (c === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    for (let c = 0; c <= cols; c++) {
      ctx.strokeStyle = c % 3 === 0 ? 'rgba(232, 121, 249, 0.65)' : 'rgba(56, 189, 248, 0.62)';
      ctx.beginPath();
      for (let r = 0; r <= rows; r++) {
        const [px, py] = gridPt(c, r);
        if (r === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Fluttering peeled silver duct-tape corner vibrating in the pressurized water jet (#11)
    {
      const PX = 2;
      const flap = Math.sin(t * 38 * motion) * 6 * motion + Math.cos(t * 23 * motion) * 3 * motion;
      const tx0 = 716;
      const ty0 = 358;
      // Dark peeled shadow underneath
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(tx0, ty0 - 4, 20, 14);
      // Vibrating curled silver tape tab on 2px grid
      for (let s = 0; s < 9; s++) {
        const px = Math.round((tx0 + s * PX + flap * (s / 9) * 0.6) / PX) * PX;
        const py = Math.round((ty0 - s * 0.9 - Math.abs(flap) * (s / 9)) / PX) * PX;
        ctx.fillStyle = s > 5 ? '#f8fafc' : s % 2 === 0 ? '#cbd5e1' : '#94a3b8';
        ctx.fillRect(px, py, PX * 2, PX * 5);
      }
    }

    // Diagnostic cyan/magenta holographic laser scanline sweeping unhurriedly across the fracture before failure (#11)
    if (t >= 1.85 && t <= S3_FAIL_AT + 0.15) {
      const scanU = (t - 1.85) / (S3_FAIL_AT + 0.15 - 1.85);
      const pingPong = scanU < 0.5 ? scanU * 2 : (1 - scanU) * 2;
      const scanY = Math.round((288 + pingPong * 214) / 2) * 2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const sg = ctx.createLinearGradient(596, scanY, 816, scanY);
      sg.addColorStop(0, 'rgba(56, 189, 248, 0)');
      sg.addColorStop(0.25, t > S3_FAIL_AT - 0.25 ? 'rgba(244, 114, 182, 0.88)' : 'rgba(103, 232, 249, 0.85)');
      sg.addColorStop(0.75, t > S3_FAIL_AT - 0.25 ? 'rgba(239, 68, 68, 0.88)' : 'rgba(56, 189, 248, 0.85)');
      sg.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(596, scanY, 220, 4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.fillRect(636, scanY, 140, 2);
      ctx.restore();
    }

    // Pressurized pixel water jet shooting up-right from the seam (706, 388)
    ctx.save();
    for (let s = 0; s < 18; s++) {
      const prog = ((t * 2.4 + s / 18) % 1);
      const jx = 704 + prog * 145 + Math.sin(s * 2.1 + t * 18) * (4 + prog * 16);
      const jy = 392 - prog * 245;
      const sz = Math.max(2, Math.round((1 - prog) * 9));
      ctx.fillStyle = s % 2 === 0 ? 'rgba(224, 242, 254, 0.85)' : 'rgba(56, 189, 248, 0.72)';
      ctx.fillRect(Math.round(jx), Math.round(jy), sz, sz);
    }
    ctx.restore();

    // Dense stream of crisp pixel bubbles rising from the fracture (brightening inside god-rays #10)
    for (const b of this.bubbles) {
      if (b.fore) continue;
      b.x += (b.vx + Math.sin(t * 7 + b.y * 0.05) * 18) * dt * (0.35 + 0.65 * motion);
      b.y += b.vy * dt * (0.35 + 0.65 * motion);
      if (b.y < -15 || b.x > 1050) {
        b.x = 682 + ((b.r * 19 + Math.floor(t * 60)) % 46);
        b.y = 365 + (b.r * 13) % 65;
      }
      const rayLit = this.godRayIntensityAt(b.x, b.y, t, motion);
      this.drawPixelSphereBubble(ctx, b.x, b.y, b.r + 1, 0.82, rayLit);
    }
  }

  private drawScene2HudBadge(ctx: CanvasRenderingContext2D, t: number): void {
    const failing = t >= S3_FAIL_AT;
    const failAge = t - S3_FAIL_AT;
    // Flash in exact lockstep with the three evenly spaced chimes (0.0s, 1.32s, 2.64s) right up to the 7.4s scene cut
    const pulseBright =
      failing &&
      ((failAge >= 0 && failAge < 0.68) ||
        (failAge >= 1.32 && failAge < 2.0) ||
        (failAge >= 2.64 && failAge < 3.62));

    const ax = 742;
    const ay = 424;
    const bx = 836;
    const by = 456;
    const bw = 352;
    const bh = 66;
    const borderCol = failing ? (pulseBright ? '#fca5a5' : '#ef4444') : '#38bdf8';

    ctx.save();
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by + 22);
    ctx.stroke();
    ctx.fillStyle = borderCol;
    ctx.fillRect(ax - 4, ay - 4, 8, 8);

    ctx.fillStyle = failing ? 'rgba(28, 7, 14, 0.92)' : 'rgba(4, 12, 28, 0.92)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx, by, bw, bh);

    ctx.font = '800 12.5px "JetBrains Mono", monospace';
    ctx.fillStyle = failing ? (pulseBright ? '#ffffff' : '#fca5a5') : '#67e8f9';
    ctx.fillText(failing ? '⚠ HULLUCINATION DETECTED' : '✓ AI HOTFIX #404 APPLIED', bx + 14, by + 26);

    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillStyle = failing ? '#fde047' : '#cbd5e1';
    ctx.fillText(
      failing ? 'STATUS: CLOSED (HELD IN DEMO)' : 'MODEL CONFIDENCE: 99.8%',
      bx + 14,
      by + 48,
    );
    ctx.restore();
  }

  // ------------------------------------------------------------------ SCENE 4: BOARD DIRECTIVE (VIP STATEROOM TERMINAL)

  /** Envelope (0..1) of a heavy ocean swell surging up across the outside of the cabin porthole. */
  private directiveWaveWash(t: number): number {
    for (const start of [1.55, 6.25]) {
      const dt = t - start;
      if (dt >= 0 && dt <= 1.55) {
        // Fast surge up (0.42s), brief foamy hold, slower drain down (1.13s)
        return dt < 0.42 ? Math.sin(((dt / 0.42) * Math.PI) / 2) : Math.pow(1 - (dt - 0.42) / 1.13, 1.35);
      }
    }
    return 0;
  }

  private renderSceneDirective(ctx: CanvasRenderingContext2D, t: number, _dt: number): void {
    const PX = 2;
    const snap = (v: number) => Math.round(v / PX) * PX;
    const u = Math.min(1, t / DIRECTIVE_SCENE_DUR);
    const motion = this.reducedMotion ? 0 : 1;
    const overridden = t >= S4_OVERRIDE_AT;
    const buzzed = t >= S4_BUZZ_AT;
    const waveWash = motion ? this.directiveWaveWash(t) : 0;

    if (t >= 1.68 && !this.directiveWaveSlamPlayed) {
      this.directiveWaveSlamPlayed = true;
      this.playPortholeWaveSfx();
    }
    if (overridden && !this.directiveOverridePlayed) {
      this.directiveOverridePlayed = true;
      this.playDirectiveOverrideSfx();
    }
    if (buzzed && !this.directiveBuzzPlayed) {
      this.directiveBuzzPlayed = true;
      this.playPhoneBuzzSfx();
    }

    const reactSteps = [5.75, 6.25, 6.75].filter((at) => t >= at).length;
    if (reactSteps > this.directiveReactCount) {
      this.directiveReactCount = reactSteps;
      this.playReactionTickSfx(reactSteps);
    }

    // Slow creeping zoom + ocean roll + subtle hull shudder when the wave slams the porthole
    const waveJolt = t >= 1.68 && t < 2.15 && motion ? Math.sin((t - 1.68) * 38) * Math.exp(-(t - 1.68) * 6) * 3 : 0;
    const zoom = 1.02 + u * 0.052 * motion;
    const rollRad = (-0.008 + Math.sin(t * 1.25) * 0.012 + waveJolt * 0.0012) * motion;

    ctx.save();
    ctx.translate(SCENE_W * 0.5 + snap(waveJolt), SCENE_H * 0.5);
    ctx.scale(zoom, zoom);
    ctx.rotate(rollRad);
    ctx.translate(-SCENE_W * 0.5, -SCENE_H * 0.5);

    ctx.fillStyle = '#040812';
    ctx.fillRect(-80, -80, SCENE_W + 160, SCENE_H + 160);

    // 1. Exterior Storm Sea, Lightning & Heavy Wave Wash clipped strictly inside the brass porthole (x=181..297, y=241..443)
    const sheetFlash =
      !this.reducedMotion && ((t > 1.12 && t < 1.44) || (t > 5.32 && t < 5.68))
        ? t < 2
          ? 0.5
          : 0.62
        : 0;
    ctx.save();
    ctx.beginPath();
    ctx.rect(168, 228, 144, 228);
    ctx.clip();
    if (this.loaded.s3_storm) {
      const stormX = Math.round(62 + Math.sin(t * 1.05) * 10 * motion - u * 18 * motion);
      const stormY = Math.round(188 + Math.cos(t * 1.35) * 8 * motion);
      ctx.drawImage(this.imgs.s3_storm, stormX, stormY, 440, 290);
    }
    // Forked mini lightning bolt on the distant horizon inside the porthole during sheetFlash
    if (sheetFlash > 0) {
      ctx.fillStyle = `rgba(224, 242, 254, ${(sheetFlash * 0.55).toFixed(3)})`;
      ctx.fillRect(168, 228, 144, 228);
      ctx.fillStyle = '#ffffff';
      let lx = 224;
      for (let ly = 244; ly < 336; ly += 6) {
        lx += ((ly * 7) % 5) - 2;
        ctx.fillRect(snap(lx), ly, 2, 6);
      }
    }
    // 2x2 pixel raindrops streaking down the porthole glass
    ctx.fillStyle = 'rgba(186, 230, 253, 0.52)';
    for (let pr = 0; pr < 10; pr++) {
      const rx = snap(186 + ((pr * 13) % 104));
      const ry = snap(244 + ((pr * 29 + t * 150 * motion) % 192));
      ctx.fillRect(rx, ry, PX, 8);
    }

    // Heavy North Atlantic swell surging up across the porthole glass (bridging underwater Scene 3 -> interior Scene 5)
    if (waveWash > 0.01) {
      const baseCrestY = snap(448 - waveWash * 164);
      for (let wx = 168; wx < 312; wx += 4) {
        const slosh = snap(Math.sin(wx * 0.055 + t * 7.5) * 10 + Math.cos(wx * 0.11 - t * 5.2) * 4);
        const wy = baseCrestY + slosh;
        // Deep translucent ocean body pressing against the glass
        ctx.fillStyle = 'rgba(8, 51, 68, 0.86)';
        ctx.fillRect(wx, wy + 8, 4, 460 - wy);
        ctx.fillStyle = 'rgba(14, 116, 144, 0.78)';
        ctx.fillRect(wx, wy + 4, 4, 14);
        // Crisp 2x2 dark-outlined white/cyan boiling foam lip
        ctx.fillStyle = '#050e1c';
        ctx.fillRect(wx, wy - 2, 4, 2);
        ctx.fillStyle = '#f0f9ff';
        ctx.fillRect(wx, wy, 4, 4);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(wx, wy + 4, 4, 2);
      }
      // Rising 2x2 pixel air bubbles trapped in the wave wash against the glass
      for (let b = 0; b < 9; b++) {
        const bx = snap(190 + ((b * 17 + Math.sin(t * 4 + b) * 6) % 96));
        const by = snap(baseCrestY + 18 + (((b * 23 - t * 65) % 120 + 120) % 120));
        if (by < 442) {
          ctx.fillStyle = '#050e1c';
          ctx.fillRect(bx - 2, by - 2, 6, 6);
          ctx.fillStyle = b % 2 === 0 ? '#ffffff' : '#bae6fd';
          ctx.fillRect(bx, by, 2, 2);
        }
      }
    }

    // Clinging 2x2 water beads trickling down the glass after the wave washes over
    const afterWave = (t > 2.2 && t < 5.0) || t > 6.9;
    if (afterWave && motion) {
      for (let d = 0; d < 8; d++) {
        const dx = snap(192 + d * 12 + Math.sin(d * 2.3) * 4);
        const dy = snap(268 + (((t * (22 + (d % 3) * 8) + d * 31) % 156)));
        ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
        ctx.fillRect(dx, dy, 2, 4);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.fillRect(dx, dy - 6, 2, 6);
      }
    }
    ctx.restore();

    // 2. VIP Stateroom Bulkhead, Brass Porthole, ID Badge & Mahogany Desk + Rocking Framed Wave Painting
    if (this.loaded.sd_cabin) {
      ctx.drawImage(this.imgs.sd_cabin, 0, 0);
    }
    this.drawDirectiveRockingPicture(ctx, t, motion);

    // 3. Woven Underwater Porthole Caustics, Multi-Lamp Halos, Dust Motes, Ceiling Drip & Sloshing Whiskey!
    this.drawDirectiveCabinLife(ctx, t, waveWash, sheetFlash, overridden, buzzed, motion);

    // 4. Live Shipboard Cutaway Schematic & Board Directive UI inside Monitor (x=694..1203, y=229..558)
    this.drawDirectiveMonitorUi(ctx, Math.max(0, t), motion);

    // 5. Desk Reflection under Monitor + Perspective Smartphone UI & Emerald Haptic Buzz
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const monGlowCol = overridden ? '74, 222, 128' : '239, 68, 68';
    const monGlowA = overridden ? 0.12 : 0.1 + 0.04 * Math.sin(t * 6.2);
    const dg = ctx.createRadialGradient(948, 616, 14, 948, 646, 250);
    dg.addColorStop(0, `rgba(${monGlowCol}, ${monGlowA.toFixed(3)})`);
    dg.addColorStop(1, `rgba(${monGlowCol}, 0)`);
    ctx.fillStyle = dg;
    ctx.fillRect(680, 575, 540, 150);
    ctx.restore();

    // Monitor bezel power LED shifts crimson during SOS -> bright emerald on Board Directive
    ctx.fillStyle = overridden ? '#4ade80' : Math.sin(t * 12) > 0 ? '#ef4444' : '#7f1d1d';
    ctx.fillRect(1188, 576, 10, 4);

    this.drawDirectiveSmartphone(ctx, t, buzzed, motion);

    ctx.restore();
  }

  private drawDirectiveRockingPicture(ctx: CanvasRenderingContext2D, t: number, motion: number): void {
    if (!this.loaded.sd_picture) return;
    // `sd_picture.webp` bbox in 1376x768 space is (471, 257) — we anchor via the nail pivot (533, 263),
    // which sits 6px down from the top and (533 - picLeft) from the left of `sd_picture.webp`!
    const img = this.imgs.sd_picture;
    const nailX = 533;
    const nailY = 263;
    // `decouple_sd_picture.py` prints exact crop origin; keep pivot locked to (nailX - cropX, nailY - cropY)
    const cropX = 470;
    const cropY = 257;

    // Rhythmic North Atlantic sea-swell pendulum swing + extra whip when the porthole wave slams at t = 1.68s!
    const baseSwing = Math.sin(t * 2.25) * 0.125 + Math.sin(t * 1.05 + 0.8) * 0.04;
    const slamImpulse =
      t >= 1.68
        ? Math.exp(-(t - 1.68) * 1.45) * Math.sin((t - 1.68) * 5.6) * 0.19
        : 0;
    const swingRad = (baseSwing + slamImpulse) * motion;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(nailX, nailY);
    ctx.rotate(swingRad);
    ctx.drawImage(img, cropX - nailX, cropY - nailY);
    ctx.restore();

    // Stationary 2x2-grid silver/brass wall nail pinned over the wire apex so the wire visibly pivots around it
    ctx.fillStyle = '#0b1320';
    ctx.fillRect(530, 260, 6, 6);
    ctx.fillStyle = '#cbc3b6';
    ctx.fillRect(531, 261, 4, 4);
    ctx.fillStyle = '#f1ece1';
    ctx.fillRect(531, 261, 2, 2);
  }

  /**
   * Brings the physical VIP stateroom alive around the monitor:
   *  - Half-res (2x2 pixel-locked) ocean caustics rippling across the left bulkhead & crooked wave painting
   *  - Volumetric porthole beam, red emergency strobe, and warm brass sconce + 3 overhead caged lamp halos
   *  - Floating 2x2 dust motes catching each light cone
   *  - Ceiling rivet-seam seawater drip splashing onto the brass/mahogany desk rail
   *  - Sloshing golden bourbon, bobbing ice cube & monitor rim-glints inside the crystal whiskey glass
   */
  private drawDirectiveCabinLife(
    ctx: CanvasRenderingContext2D,
    t: number,
    waveWash: number,
    sheetFlash: number,
    overridden: boolean,
    buzzed: boolean,
    motion: number,
  ): void {
    const PX = 2;
    const snap = (v: number) => Math.round(v / PX) * PX;

    // 1. 2x2 pixel-locked woven sea caustics cast from the porthole across the left bulkhead & wave painting
    const causticStrength = 0.055 + waveWash * 0.16 + sheetFlash * 0.08;
    if (causticStrength > 0.02) {
      const cw = SCENE_W >> 1;
      const ch = SCENE_H >> 1;
      if (!this.sdCausticCanvas) {
        this.sdCausticCanvas = document.createElement('canvas');
        this.sdCausticCanvas.width = cw;
        this.sdCausticCanvas.height = ch;
      }
      const cctx = this.sdCausticCanvas.getContext('2d');
      if (cctx) {
        cctx.clearRect(0, 0, cw, ch);
        for (let gy = 96; gy < 292; gy += 2) {
          for (let gx = 152; gx < 326; gx += 2) {
            // Keep outside the porthole opening itself (centered around gx=119, gy=171)
            const w1 = Math.sin(gx * 0.13 + gy * 0.09 - t * 2.8 * motion);
            const w2 = Math.cos(gx * 0.09 - gy * 0.14 + t * 2.2 * motion);
            const ridge = w1 + w2;
            if (ridge > 1.32) {
              const fadeX = Math.max(0, 1 - (gx - 152) / 176);
              const fadeY = 1 - Math.abs(gy - 188) / 110;
              const a = Math.max(0, causticStrength * fadeX * Math.max(0, fadeY) * (ridge > 1.62 ? 1.35 : 0.85));
              if (a > 0.015) {
                cctx.fillStyle = `rgba(103, 232, 249, ${a.toFixed(3)})`;
                cctx.fillRect(gx, gy, 2, 1);
              }
            }
          }
        }
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.sdCausticCanvas, 0, 0, SCENE_W, SCENE_H);
        ctx.restore();
      }
    }

    // 2. Volumetric porthole beam (shifts icy moonlight -> deep cyan-teal when wave submerges porthole!)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // The light rises from nothing at the porthole's glass (no seam across it), peaks just clear of the
    // brass rim and fades into the cabin. Its edges are feathered by stacking slightly wider, fainter
    // copies, so there is no hard outline on the rim or the wall.
    const shaftA = 0.05 + sheetFlash * 0.2 + waveWash * 0.08;
    const beamRgb = waveWash > 0.25 ? '34, 211, 238' : '186, 230, 253';
    const FEATHER = 6;
    for (let k = 0; k < FEATHER; k++) {
      const spread = k * 9;
      const a = (shaftA * 1.15) / FEATHER;
      const pg = ctx.createLinearGradient(250, 340, 660, 500);
      pg.addColorStop(0, `rgba(${beamRgb}, 0)`);
      pg.addColorStop(0.16, `rgba(${beamRgb}, ${a.toFixed(4)})`);
      pg.addColorStop(0.55, `rgba(${beamRgb}, ${(a * 0.4).toFixed(4)})`);
      pg.addColorStop(1, `rgba(${beamRgb}, 0)`);
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(262, 262 - spread * 0.5);
      ctx.lineTo(665, 392 - spread);
      ctx.lineTo(620, 576 + spread);
      ctx.lineTo(262, 424 + spread * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    // The glass itself glows evenly with the outside light (a lightning flash or the wave's teal).
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(239, 342, 58, 101, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = `rgba(${beamRgb}, ${(shaftA * 0.6).toFixed(3)})`;
    ctx.fillRect(181, 241, 116, 202);
    ctx.restore();

    // Red emergency bulkhead strobe (111, 128) + rotating crimson sweep cone
    const strobeStrength = overridden
      ? 0.055 + 0.045 * Math.max(0, Math.sin(t * 3.6))
      : 0.13 + 0.13 * Math.max(0, Math.sin(t * 6.4));
    const strobeSweep = Math.sin(t * 3.2) * 90 * motion;
    const sg = ctx.createRadialGradient(111, 128, 6, 130 + strobeSweep, 185, 310);
    sg.addColorStop(0, `rgba(254, 160, 160, ${(strobeStrength * 1.75).toFixed(3)})`);
    sg.addColorStop(0.42, `rgba(220, 38, 38, ${strobeStrength.toFixed(3)})`);
    sg.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, 480, 480);

    // Warm brass wall sconce (408, 256) + 3 overhead caged ceiling lamps
    const lamps: ReadonlyArray<[number, number, number, number]> = [
      [408, 258, 135, 0.075],
      [688, 36, 150, 0.055],
      [1099, 34, 150, 0.055],
      [1026, 130, 125, 0.05],
    ];
    for (let i = 0; i < lamps.length; i++) {
      const [lx, ly, rad, baseA] = lamps[i];
      const la = baseA + 0.018 * Math.sin(t * (6.2 + i * 1.3) + i * 2.1);
      const lg = ctx.createRadialGradient(lx, ly, 4, lx, ly, rad);
      lg.addColorStop(0, `rgba(254, 240, 138, ${(la * 1.4).toFixed(3)})`);
      lg.addColorStop(0.5, `rgba(245, 158, 11, ${(la * 0.55).toFixed(3)})`);
      lg.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = lg;
      ctx.fillRect(lx - rad, ly - rad, rad * 2, rad * 2);
    }

    // 3. Floating 2x2 cabin dust motes drifting through the porthole & sconce light beams
    for (let m = 0; m < 20; m++) {
      const mx = snap(190 + ((m * 47 + t * (6 + (m % 4) * 2) * motion + Math.sin(t * 1.4 + m) * 10 * motion) % 470));
      const my = snap(170 + (((m * 53 - t * (8 + (m % 3) * 3) * motion) % 380 + 380) % 380));
      const nearSconce = Math.hypot(mx - 408, my - 258) < 120;
      const inBeam = mx > 240 && mx < 620 && my > 250 && my < 540;
      if (!nearSconce && !inBeam) continue;
      const twinkle = 0.25 + 0.22 * Math.sin(t * 3.1 + m * 1.7);
      ctx.fillStyle = nearSconce
        ? `rgba(254, 240, 138, ${twinkle.toFixed(3)})`
        : `rgba(186, 230, 253, ${(twinkle * 0.85).toFixed(3)})`;
      ctx.fillRect(mx, my, PX, PX);
    }
    ctx.restore();

    // 4. Overhead Rivet-Seam Seawater Drip (316, 24 -> splashes onto left mahogany desk edge at 316, 698)
    if (motion) {
      const dripPeriod = 2.35;
      const dt = (t + 0.55) % dripPeriod;
      const dripX = 316;
      const ceilY = 24;
      const deskY = 698;
      if (dt < 0.45) {
        // Gathering droplet clinging to overhead girder seam
        const grow = dt / 0.45;
        ctx.fillStyle = '#050e1c';
        ctx.fillRect(dripX - 2, ceilY, 6, snap(4 + grow * 4));
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(dripX, ceilY + 2, 2, snap(2 + grow * 4));
      } else if (dt < 1.08) {
        // Accelerating falling 2x2 pixel droplet
        const fallU = (dt - 0.45) / 0.63;
        const dy = snap(ceilY + fallU * fallU * (deskY - ceilY));
        ctx.fillStyle = '#050e1c';
        ctx.fillRect(dripX - 2, dy - 2, 6, 10);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(dripX, dy, 2, 6);
      } else if (dt < 1.55) {
        // Crisp 2x2 splash crown & expanding wet specular ring on the mahogany desk!
        const spU = (dt - 1.08) / 0.47;
        const spread = snap(4 + spU * 18);
        ctx.fillStyle = `rgba(186, 230, 253, ${((1 - spU) * 0.65).toFixed(3)})`;
        ctx.fillRect(dripX - spread, deskY, spread * 2, 2);
        if (spU < 0.55) {
          const arcY = snap(deskY - Math.sin((spU / 0.55) * Math.PI) * 12);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(dripX - snap(spU * 14), arcY, 2, 2);
          ctx.fillRect(dripX + snap(spU * 14), arcY, 2, 2);
        }
      }
    }

    // 5. Animated Sloshing Bourbon, Bobbing Ice Cube & Monitor Rim-Glints inside Crystal Glass (x=1204..1298, y=662..712)
    {
      const sloshTilt = Math.sin(t * 2.9 * motion) * 4 * motion + (t >= 1.68 && t < 2.4 ? Math.sin((t - 1.68) * 22) * 5 * motion : 0);
      // Sloshing bright golden-amber meniscus across the interior of the lowball glass
      for (let s = 0; s < 20; s++) {
        const uG = s / 19;
        const gx = snap(1208 + uG * 84);
        // Glass naturally tilts ~7deg down-right in sd_cabin.webp + live slosh wave
        const gy = snap(669 - uG * 6 + (uG - 0.5) * sloshTilt * 2.2 + Math.sin(uG * 5 + t * 5 * motion) * 1.5 * motion);
        ctx.fillStyle = 'rgba(254, 243, 199, 0.78)';
        ctx.fillRect(gx, gy, 4, 2);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.42)';
        ctx.fillRect(gx, gy + 2, 4, 4);
      }
      // Bobbing translucent pixel ice-cube facet floating near center of glass
      const iceX = snap(1244 + sloshTilt * 1.4);
      const iceY = snap(662 + Math.sin(t * 3.4 * motion) * 2 * motion);
      ctx.fillStyle = 'rgba(240, 249, 255, 0.72)';
      ctx.fillRect(iceX, iceY, 14, 2);
      ctx.fillRect(iceX - 2, iceY + 2, 4, 6);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.36)';
      ctx.fillRect(iceX + 2, iceY + 2, 12, 6);

      // Dynamic monitor rim-light glinting down the left cut-crystal edge of the glass (crimson -> emerald/gold)
      const rimCol = buzzed
        ? 'rgba(74, 222, 128, 0.55)'
        : overridden
          ? 'rgba(253, 224, 71, 0.5)'
          : 'rgba(248, 113, 113, 0.52)';
      ctx.fillStyle = rimCol;
      for (let r = 0; r < 8; r++) {
        ctx.fillRect(snap(1188 + r * 1.4), 618 + r * 12, 2, 8);
      }
    }
  }

  /**
   * Renders perspective-aligned lockscreen / Slack notification bars directly on the angled desk phone
   * (top=(591,640), right=(655,654), left=(498,683), bot=(561,701)), plus 2x2 pixel haptic arcs & toast!
   */
  private drawDirectiveSmartphone(
    ctx: CanvasRenderingContext2D,
    t: number,
    buzzed: boolean,
    motion: number,
  ): void {
    const PX = 2;
    const snap = (v: number) => Math.round(v / PX) * PX;
    // Perspective basis of the cyan phone screen: P_tl=(591,640), eu=(64,14) across width, ev=(-93,43) down length
    const mapPhone = (u: number, v: number, jx = 0): [number, number] => [
      snap(591 + u * 64 - v * 93 + jx),
      snap(640 + u * 14 + v * 43),
    ];

    if (!buzzed) {
      // Idle lockscreen status bars pulsing softly on the angled cyan display
      const pulse = 0.35 + 0.15 * Math.sin(t * 3.2);
      ctx.fillStyle = `rgba(12, 42, 58, ${pulse.toFixed(3)})`;
      for (let s = 0; s < 10; s++) {
        const [px, py] = mapPhone(0.18 + (s / 10) * 0.62, 0.24);
        ctx.fillRect(px, py, 4, 2);
      }
      for (let s = 0; s < 7; s++) {
        const [px, py] = mapPhone(0.24 + (s / 7) * 0.48, 0.44);
        ctx.fillRect(px, py, 4, 2);
      }
      return;
    }

    const buzzAge = t - S4_BUZZ_AT;
    const buzzJitter = buzzAge < 0.48 && motion ? snap(Math.sin(buzzAge * 85) * 2) : 0;
    if (this.sdPhoneGreenCanvas) {
      ctx.drawImage(this.sdPhoneGreenCanvas, 494 + buzzJitter, 636);
    }

    // Perspective-aligned incoming Slack bonus banners drawn right across the lit emerald phone glass!
    for (const vRow of [0.22, 0.48, 0.72]) {
      for (let s = 0; s < 12; s++) {
        const uP = 0.14 + (s / 12) * 0.72;
        const [px, py] = mapPhone(uP, vRow, buzzJitter);
        ctx.fillStyle = s < 3 ? '#fef08a' : '#064e3b';
        ctx.fillRect(px, py, 4, 2);
      }
    }

    // Crisp 2x2 pixel haptic vibration arcs (( )) flanking the phone on the desk during the buzz!
    if (buzzAge < 0.85 && motion) {
      const waveFade = 1 - buzzAge / 0.85;
      ctx.save();
      ctx.globalAlpha = waveFade;
      ctx.fillStyle = '#4ade80';
      for (let ring = 0; ring < 2; ring++) {
        const expand = snap(((buzzAge * 26 + ring * 8) % 14));
        // Left vibration arc near (492, 676)
        ctx.fillRect(490 - expand, 672, 2, 8);
        ctx.fillRect(492 - expand, 670, 2, 2);
        ctx.fillRect(492 - expand, 680, 2, 2);
        // Right vibration arc near (662, 658)
        ctx.fillRect(662 + expand, 654, 2, 8);
        ctx.fillRect(660 + expand, 652, 2, 2);
        ctx.fillRect(660 + expand, 662, 2, 2);
      }
      ctx.restore();
    }

    // Floating 2x2 dark-outlined "BONUS POOL OPEN!" callout card with pixel pointer stem
    const popU = Math.min(1, buzzAge / 0.24);
    const liftY = snap((1 - popU) * 10 + Math.sin(t * 3.5) * 2 * motion);
    const px0 = 482 + buzzJitter;
    const py0 = 588 + liftY;
    const pw = 192;
    const ph = 34;
    ctx.save();
    ctx.globalAlpha = popU;
    // Pointer stem down to phone screen
    ctx.fillStyle = '#050e1c';
    ctx.fillRect(px0 + 90, py0 + ph, 8, 12);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(px0 + 92, py0 + ph, 4, 10);

    ctx.fillStyle = '#050e1c';
    ctx.fillRect(px0 - 2, py0 - 2, pw + 4, ph + 4);
    ctx.fillStyle = '#052e22';
    ctx.fillRect(px0, py0, pw, ph);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(px0, py0, pw, 2);
    ctx.fillRect(px0, py0 + ph - 2, pw, 2);
    ctx.fillRect(px0, py0, 4, ph);

    // Crisp 2x2 pixel greenback bill icon inside toast
    const bx = px0 + 10;
    const by = py0 + 9;
    ctx.fillStyle = '#050e1c';
    ctx.fillRect(bx - 2, by - 2, 22, 18);
    ctx.fillStyle = '#bbf7d0';
    ctx.fillRect(bx, by, 18, 14);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(bx + 2, by + 2, 14, 10);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(bx + 8, by + 4, 2, 6);

    ctx.font = '900 11.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('BONUS POOL OPEN!', px0 + 36, py0 + 21);

    // Emerald light cast onto desk leather & white ID badge
    ctx.globalCompositeOperation = 'lighter';
    const bg = ctx.createRadialGradient(576, 668, 6, 576, 668, 145);
    bg.addColorStop(0, 'rgba(74, 222, 128, 0.3)');
    bg.addColorStop(1, 'rgba(74, 222, 128, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(420, 575, 290, 165);
    ctx.restore();
  }

  /** Draws a tiny 2x2-grid pixel-art icon ('vibe' | 'fix' | 'heli' | 'bill' | 'crown') inside the CRT UI. */
  private drawMonitorMiniIcon(
    ctx: CanvasRenderingContext2D,
    kind: 'vibe' | 'fix' | 'heli' | 'bill' | 'crown',
    x: number,
    y: number,
  ): void {
    const p = (dx: number, dy: number, w: number, h: number, col: string) => {
      ctx.fillStyle = col;
      ctx.fillRect(x + dx * 2, y + dy * 2, w * 2, h * 2);
    };
    if (kind === 'vibe') {
      // 8x8 logical (16x16 px) AI Bot Visor
      p(3, 0, 2, 1, '#fde047');
      p(1, 1, 6, 6, '#050e1c');
      p(2, 2, 4, 4, '#94a3b8');
      p(1, 3, 6, 2, '#0f172a');
      p(2, 3, 4, 2, '#38bdf8');
      p(2, 3, 1, 1, '#ffffff');
    } else if (kind === 'fix') {
      // 8x8 logical Steel Pipe Wrench
      p(4, 0, 3, 3, '#cbd5e1');
      p(5, 1, 1, 1, '#0b172a');
      p(3, 2, 2, 2, '#94a3b8');
      p(1, 4, 3, 3, '#34d399');
      p(0, 6, 2, 2, '#059669');
    } else if (kind === 'heli') {
      // 9x8 logical Rescue Chopper
      p(1, 0, 6, 1, '#e2e8f0');
      p(3, 1, 2, 1, '#64748b');
      p(1, 2, 5, 3, '#0284c7');
      p(1, 2, 2, 2, '#bae6fd');
      p(6, 3, 3, 1, '#38bdf8');
      p(2, 4, 3, 1, '#fde047');
      p(1, 6, 5, 1, '#94a3b8');
    } else if (kind === 'bill') {
      // 9x6 logical $100K Greenback Bill
      p(0, 1, 8, 5, '#052e16');
      p(1, 2, 6, 3, '#bbf7d0');
      p(2, 2, 4, 3, '#22c55e');
      p(3, 3, 2, 1, '#fef08a');
    } else if (kind === 'crown') {
      // 8x7 logical Gold Board Crown
      p(0, 2, 1, 3, '#facc15');
      p(3, 1, 2, 4, '#fde047');
      p(7, 2, 1, 3, '#f59e0b');
      p(0, 4, 8, 2, '#facc15');
      p(1, 4, 1, 1, '#ef4444');
      p(4, 4, 1, 1, '#34d399');
      p(0, 6, 8, 1, '#b45309');
    }
  }

  private drawDirectiveMonitorUi(ctx: CanvasRenderingContext2D, t: number, motion: number): void {
    const PX = 2;
    const snap = (v: number) => Math.round(v / PX) * PX;
    const sx = 696;
    const sy = 231;
    const sw = 506;
    const sh = 326;
    const overridden = t >= S4_OVERRIDE_AT;

    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, sy, sw, sh);
    ctx.clip();

    // Rich CRT phosphor radial depth + 2px scanlines
    const crtBg = ctx.createRadialGradient(sx + sw * 0.5, sy + sh * 0.45, 20, sx + sw * 0.5, sy + sh * 0.5, 310);
    crtBg.addColorStop(0, overridden ? 'rgba(16, 58, 66, 0.36)' : 'rgba(40, 14, 24, 0.34)');
    crtBg.addColorStop(1, 'rgba(3, 10, 18, 0.55)');
    ctx.fillStyle = crtBg;
    ctx.fillRect(sx, sy, sw, sh);

    ctx.fillStyle = 'rgba(4, 12, 20, 0.25)';
    for (let y = sy; y < sy + sh; y += 4) {
      ctx.fillRect(sx, y, sw, 2);
    }

    // 1. Top Shipboard Telemetry Status Header
    ctx.fillStyle = 'rgba(6, 18, 28, 0.92)';
    ctx.fillRect(sx, sy, sw, 32);
    ctx.fillStyle = overridden ? '#fbbf24' : '#ef4444';
    ctx.fillRect(sx, sy + 30, sw, 2);

    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#67e8f9';
    ctx.fillText('⚓ S.S. SYNERGY // NAVAL TELEMETRY', sx + 12, sy + 20);

    const badgePulse = Math.sin(t * 10) > -0.2 || this.reducedMotion;
    ctx.fillStyle = overridden ? '#064e3b' : '#7f1d1d';
    ctx.fillRect(sx + sw - 148, sy + 5, 136, 20);
    ctx.fillStyle = overridden ? '#4ade80' : '#ef4444';
    ctx.fillRect(sx + sw - 148, sy + 5, 136, 2);
    ctx.font = '800 10px "JetBrains Mono", monospace';
    ctx.fillStyle = overridden ? '#bbf7d0' : badgePulse ? '#ffffff' : '#fca5a5';
    ctx.fillText(overridden ? '● SPRINT ACTIVE' : '▲ SEV-0 FLOODING', sx + sw - 138, sy + 19);

    // 2. Naval Cutaway Ship Silhouette of the S.S. Synergy (funnels, bridge, stern helipad, raked bow + 9 rooms!)
    const shipLeft = sx + 26;
    const shipTop = sy + 64;
    const hullW = 454;
    const hullH = 166;

    // 2a. Superstructure silhouette above main deck: stern helipad + chopper, twin funnels, forward bridge
    // Stern helipad deck & hovering mini chopper (left)
    ctx.fillStyle = '#164e63';
    ctx.fillRect(shipLeft + 8, shipTop - 6, 74, 6);
    this.drawMonitorMiniIcon(ctx, 'heli', shipLeft + 28, shipTop - 22);
    // Twin raked funnels venting pixel steam
    for (const fx of [shipLeft + 118, shipLeft + 166]) {
      ctx.fillStyle = '#0e7490';
      ctx.fillRect(fx, shipTop - 24, 24, 24);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(fx, shipTop - 18, 24, 8);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(fx, shipTop - 20, 24, 2);
      if (motion) {
        const puff = snap((t * 18 + fx) % 24);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
        ctx.fillRect(fx - 6 - puff, shipTop - 28 - snap(puff * 0.25), 6, 4);
      }
    }
    // Forward bridge superstructure (right)
    ctx.fillStyle = '#155e75';
    ctx.fillRect(shipLeft + 268, shipTop - 18, 96, 18);
    ctx.fillStyle = '#67e8f9';
    ctx.fillRect(shipLeft + 338, shipTop - 14, 20, 6);

    // 2b. Outer steel hull silhouette with raked starboard bow prow & crimson keel stripe
    ctx.fillStyle = 'rgba(8, 34, 48, 0.85)';
    ctx.beginPath();
    ctx.moveTo(shipLeft, shipTop);
    ctx.lineTo(shipLeft + hullW, shipTop);
    ctx.lineTo(shipLeft + hullW - 28, shipTop + hullH);
    ctx.lineTo(shipLeft + 12, shipTop + hullH);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = overridden ? '#38bdf8' : '#ef4444';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Animated external ocean waterline rising along the hull exterior
    const extWaterY = snap(shipTop + hullH - 36 - Math.min(28, t * 8));
    ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
    for (let wx = sx + 6; wx < sx + sw - 10; wx += 8) {
      const wy = extWaterY + snap(Math.sin(wx * 0.06 + t * 4.2 * motion) * 3);
      ctx.fillRect(wx, wy, 6, 2);
    }

    // 2c. 3x3 9-Room Cutaway Grid nestled inside the hull silhouette
    const roomNames = [
      ['ROADMAP', 'AI LOUNGE', 'NETWORK'],
      ['SERVER', 'KITCHEN', 'PLATFORM'],
      ['INFRA', 'PIPELINE', 'PRODUCT'],
    ];
    const gx0 = shipLeft + 18;
    const gy0 = shipTop + 8;
    const cellW = 132;
    const cellH = 46;
    const gapX = 8;
    const gapY = 6;

    let litCount = 0;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const idx = r * 3 + c;
        const litAt = 0.14 + idx * 0.2;
        const leaking = t >= litAt;
        if (leaking) litCount++;
        const cx = gx0 + c * (cellW + gapX);
        const cy = gy0 + r * (cellH + gapY);

        ctx.fillStyle = leaking ? 'rgba(127, 29, 29, 0.62)' : 'rgba(12, 46, 58, 0.72)';
        ctx.fillRect(cx, cy, cellW, cellH);
        ctx.fillStyle = leaking ? '#ef4444' : '#1e5b70';
        ctx.fillRect(cx, cy, cellW, 2);
        ctx.fillRect(cx, cy + cellH - 2, cellW, 2);
        ctx.fillRect(cx, cy, 2, cellH);
        ctx.fillRect(cx + cellW - 2, cy, 2, cellH);

        if (leaking) {
          const waterH = snap(Math.min(12, 4 + (t - litAt) * 4));
          ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
          ctx.fillRect(cx + 2, cy + cellH - 2 - waterH, cellW - 4, waterH);
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(cx + 2, cy + cellH - 2 - waterH, cellW - 4, 2);
        }

        ctx.font = '800 9.5px "JetBrains Mono", monospace';
        ctx.fillStyle = leaking ? '#fecaca' : '#64748b';
        ctx.fillText(roomNames[r][c], cx + 7, cy + 14);

        ctx.font = '900 10px "JetBrains Mono", monospace';
        ctx.fillStyle = leaking ? (overridden ? '#fde047' : '#f87171') : '#38bdf8';
        ctx.fillText(leaking ? (overridden ? 'BONUS OPEN' : '⚠ LEAK!') : 'DRY', cx + 7, cy + 28);
      }
    }

    // Live hull telemetry ticker strip right below the keel (`sy + 238`)
    ctx.font = '800 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(
      `BREACHES: ${litCount}/9  ·  INTAKE: ${(litCount * 540).toLocaleString()} L/MIN  ·  ENGINEERS ABOARD: 0`,
      sx + 26,
      sy + 252,
    );

    // 3. Bottom Coast Guard Auto-SOS Bar with live VHF waveform (aborted at S4_OVERRIDE_AT = 3.15s!)
    const sosY = sy + 268;
    ctx.fillStyle = overridden ? 'rgba(69, 10, 10, 0.94)' : 'rgba(30, 12, 20, 0.94)';
    ctx.fillRect(sx + 18, sosY, sw - 36, 46);
    ctx.fillStyle = overridden ? '#f87171' : '#ef4444';
    ctx.fillRect(sx + 18, sosY, sw - 36, 2);
    ctx.fillRect(sx + 18, sosY + 44, sw - 36, 2);

    if (!overridden) {
      const sosPct = Math.min(0.88, Math.max(0, (t - 0.22) / (S4_OVERRIDE_AT - 0.22)) * 0.88);
      ctx.font = '800 10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#fecaca';
      ctx.fillText(`TRANSMITTING COAST GUARD SOS … ${Math.round(sosPct * 100)}%`, sx + 30, sosY + 18);

      // Progress bar + live VHF radio waveform bars on the right
      const barW = sw - 166;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(sx + 30, sosY + 26, barW, 12);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(sx + 30, sosY + 26, snap(barW * sosPct), 12);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(sx + 30, sosY + 26, snap(barW * sosPct), 2);

      for (let w = 0; w < 10; w++) {
        const wh = snap(4 + Math.abs(Math.sin(t * 16 + w * 0.9)) * 14 * motion);
        ctx.fillStyle = w % 2 === 0 ? '#f87171' : '#fde047';
        ctx.fillRect(sx + sw - 118 + w * 9, sosY + 36 - wh, 6, wh);
      }
    } else {
      const cancelFlash = t - S4_OVERRIDE_AT < 0.35 && Math.floor((t - S4_OVERRIDE_AT) * 20) % 2 === 0;
      ctx.font = '900 11px "JetBrains Mono", monospace';
      ctx.fillStyle = cancelFlash ? '#ffffff' : '#fca5a5';
      ctx.fillText('✕ COAST GUARD SOS CANCELLED — "NOT ON THE Q1 ROADMAP"', sx + 30, sosY + 28);
    }

    // 4. Dim background cutaway & slam in Executive #all-managers Board Directive Broadcast!
    if (overridden) {
      const modAge = Math.max(0, t - (S4_OVERRIDE_AT + 0.16));
      const pop = this.reducedMotion ? 1 : Math.min(1, modAge / 0.22);
      if (pop > 0) {
        ctx.fillStyle = `rgba(3, 9, 18, ${(0.76 * pop).toFixed(3)})`;
        ctx.fillRect(sx, sy + 32, sw, 234);

        const mw = 470;
        const mh = 222;
        const mx = sx + (sw - mw) * 0.5;
        const my = sy + 38 + snap((1 - pop) * 16 * motion);

        ctx.save();
        ctx.globalAlpha = pop;

        // Crisp 4px dark drop shadow + double-lined brass/navy executive broadcast frame
        ctx.fillStyle = '#020617';
        ctx.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
        ctx.fillStyle = '#0b172a';
        ctx.fillRect(mx, my, mw, mh);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(mx, my, mw, 2);
        ctx.fillRect(mx, my + mh - 2, mw, 2);
        ctx.fillRect(mx, my, 2, mh);
        ctx.fillRect(mx + mw - 2, my, 2, mh);

        // Channel header strip with 2x2 pixel Gold Board Crown icon
        ctx.fillStyle = '#172554';
        ctx.fillRect(mx + 2, my + 2, mw - 4, 28);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(mx + 2, my + 30, mw - 4, 2);
        this.drawMonitorMiniIcon(ctx, 'crown', mx + 12, my + 8);
        ctx.font = '900 11.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#fde047';
        ctx.fillText('#c-level-rising · BOARD DIRECTIVE', mx + 34, my + 20);
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(mx + mw - 68, my + 6, 56, 18);
        ctx.font = '800 9.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#93c5fd';
        ctx.fillText('PINNED', mx + mw - 58, my + 19);

        // Directive headline
        ctx.font = '900 12.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('"TAKING ON WATER REBRANDED AS LIQUIDITY EVENT"', mx + 14, my + 52);

        // Staggered incentive breakdown rows with bespoke 2x2 pixel-art icons
        const rows: ReadonlyArray<{
          at: number;
          ico: 'vibe' | 'fix' | 'heli';
          label: string;
          val: string;
          col: string;
          bg: string;
        }> = [
          {
            at: 3.65,
            ico: 'vibe',
            label: 'VIBE',
            val: 'LIQUID HAZARD BONUS',
            col: '#4ade80',
            bg: 'rgba(20, 83, 45, 0.56)',
          },
          {
            at: 4.25,
            ico: 'fix',
            label: 'ENGINEER',
            val: 'STANDARD PAY - VESTING AT PORT',
            col: '#94a3b8',
            bg: 'rgba(30, 41, 59, 0.68)',
          },
          {
            at: 4.85,
            ico: 'heli',
            label: 'EXTRACTION CHOPPER',
            val: 'ONE TRIP ONLY',
            col: '#7dd3fc',
            bg: 'rgba(12, 74, 110, 0.58)',
          },
        ];

        rows.forEach((r, i) => {
          if (t < r.at && !this.reducedMotion) return;
          const rowAge = this.reducedMotion ? 1 : Math.min(1, (t - r.at) / 0.16);
          const ry = my + 64 + i * 34 + snap((1 - rowAge) * 6 * motion);
          ctx.save();
          ctx.globalAlpha *= rowAge;
          ctx.fillStyle = r.bg;
          ctx.fillRect(mx + 14, ry, mw - 28, 28);
          ctx.fillStyle = r.col;
          ctx.fillRect(mx + 14, ry, 4, 28);
          this.drawMonitorMiniIcon(ctx, r.ico, mx + 24, ry + 6);
          ctx.font = '800 11.5px "JetBrains Mono", monospace';
          ctx.fillStyle = '#f1f5f9';
          ctx.fillText(r.label, mx + 48, ry + 19);
          ctx.font = '900 12px "JetBrains Mono", monospace';
          ctx.fillStyle = r.col;
          const vw = ctx.measureText(r.val).width;
          ctx.fillText(r.val, mx + mw - 24 - vw, ry + 19);
          ctx.restore();
        });

        // Live manager Slack reaction pills with bespoke 2x2 pixel icons (5.75s, 6.25s, 6.75s)
        const pills: ReadonlyArray<{ at: number; ico: 'vibe' | 'bill' | 'heli'; tag: string; col: string }> = [
          { at: 5.75, ico: 'vibe', tag: 'SHIP IT ×8', col: '#fde047' },
          { at: 6.25, ico: 'bill', tag: 'LIQUID ×8', col: '#4ade80' },
          { at: 6.75, ico: 'heli', tag: 'BAIL OUT ×8', col: '#7dd3fc' },
        ];
        let pxCursor = mx + 14;
        const pyPill = my + 180;
        for (const p of pills) {
          if (t < p.at && !this.reducedMotion) continue;
          const pAge = this.reducedMotion ? 1 : Math.max(0, t - p.at);
          const count = this.reducedMotion ? 8 : Math.min(8, 1 + Math.floor(pAge * 14));
          const text = p.tag.replace('×8', `×${count}`);
          ctx.font = '800 10.5px "JetBrains Mono", monospace';
          const tw = Math.ceil(ctx.measureText(text).width) + 42;
          ctx.fillStyle = '#132038';
          ctx.fillRect(pxCursor, pyPill, tw, 26);
          ctx.fillStyle = p.col;
          ctx.fillRect(pxCursor, pyPill, tw, 2);
          ctx.fillRect(pxCursor, pyPill + 24, tw, 2);
          ctx.fillRect(pxCursor, pyPill, 2, 26);
          ctx.fillRect(pxCursor + tw - 2, pyPill, 2, 26);
          this.drawMonitorMiniIcon(ctx, p.ico, pxCursor + 8, pyPill + 5);
          ctx.fillStyle = p.col;
          ctx.fillText(text, pxCursor + 30, pyPill + 17);
          pxCursor += tw + 10;
        }

        ctx.restore();
      }
    }

    // 5. Curved CRT Glass Specular Diagonal Reflection & Inner Bezel Rim Bounce
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glassSheen = ctx.createLinearGradient(sx, sy, sx + 220, sy + 190);
    glassSheen.addColorStop(0, 'rgba(224, 242, 254, 0.08)');
    glassSheen.addColorStop(0.45, 'rgba(224, 242, 254, 0.03)');
    glassSheen.addColorStop(0.5, 'rgba(224, 242, 254, 0)');
    ctx.fillStyle = glassSheen;
    ctx.fillRect(sx, sy, 260, 220);
    ctx.restore();

    ctx.restore();
  }

  // ------------------------------------------------------------------ SCENE 5: THE INCIDENT ROOM

  private renderScene3Incident(ctx: CanvasRenderingContext2D, t: number, _dt: number): void {
    const u = Math.min(1, t / SCENE_DUR);
    const motion = this.reducedMotion ? 0 : 1;

    // Periodic emergency klaxon horn every 1.55s
    const beat = Math.floor(t / 1.55);
    if (beat !== this.lastKlaxonBeat && t < SCENE_DUR - 0.65) {
      this.lastKlaxonBeat = beat;
      this.playKlaxonPulseSfx();
    }

    // Slow creeping zoom + heavy ocean ship roll
    const zoom = 1.03 + u * 0.075 * motion;
    const rollRad = Math.sin(t * 1.45) * 0.022 * motion;

    ctx.save();
    ctx.translate(SCENE_W * 0.5, SCENE_H * 0.5);
    ctx.scale(zoom, zoom);
    ctx.rotate(rollRad);
    ctx.translate(-SCENE_W * 0.5, -SCENE_H * 0.5);

    // 1a. Deep Ship-Interior Cutaway Shadow on Left & Top (matching server.jpg's cross-section framing!)
    ctx.fillStyle = '#040812';
    ctx.fillRect(-100, -100, SCENE_W + 200, SCENE_H + 200);

    // Subtle dark structural deck girders & corridor pipes in the left/top interior cross-section void
    ctx.save();
    ctx.rotate(-0.105);
    ctx.fillStyle = '#0a1524';
    ctx.fillRect(-120, 82, 760, 18);
    ctx.fillRect(38, -80, 22, 820);
    ctx.fillRect(420, -80, 20, 180);
    ctx.fillRect(780, -80, 20, 180);
    ctx.fillStyle = '#122438';
    ctx.fillRect(-120, 96, 760, 4);
    ctx.fillRect(56, -80, 4, 820);
    ctx.restore();

    // 1b. Exterior Storm Sky, Iceberg & Waves clipped STRICTLY inside the circular brass porthole glass
    // (clean elliptical opening x=1134..1164, y=248..336 surrounded by opaque brass frame; zero exterior bleed!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(1124, 238, 52, 110);
    ctx.clip();

    if (this.loaded.s3_storm) {
      // Draw at exact 0.5x integer ratio (688x384) so 2x2 pixel-art lines never sub-sample into black noise
      const stormX = Math.round(674 + Math.sin(t * 1.1) * 10 * motion - u * 14 * motion);
      const stormY = Math.round(118 + Math.cos(t * 1.4) * 6 * motion);
      ctx.drawImage(this.imgs.s3_storm, stormX, stormY, 688, 384);
    }

    // Rain droplets streaking down the porthole glass
    ctx.fillStyle = 'rgba(186, 230, 253, 0.52)';
    for (let pr = 0; pr < 7; pr++) {
      const rx = 1136 + ((pr * 7) % 26);
      const ry = 248 + (((pr * 23 + t * 145 * motion) % 84));
      ctx.fillRect(rx, Math.round(ry / 2) * 2, 2, 8);
    }

    // Sheet lightning flash visible strictly through the porthole glass
    const sheetFlash =
      !this.reducedMotion && ((t > 2.85 && t < 3.18) || t > SCENE_DUR - 0.7)
        ? t > SCENE_DUR - 0.7
          ? (t - (SCENE_DUR - 0.7)) / 0.7
          : 0.65
        : 0;
    if (sheetFlash > 0) {
      ctx.fillStyle = `rgba(224, 242, 254, ${(sheetFlash * 0.65).toFixed(3)})`;
      ctx.fillRect(1124, 238, 52, 110);
    }
    ctx.restore();

    // 2. Midground Cutaway Tilted War Room & Manager Silhouettes
    if (this.loaded.s3_room) {
      ctx.drawImage(this.imgs.s3_room, 0, 0);
    }

    // 2a-bis. Cold Volumetric Porthole Moonlight Shaft piercing into the smoky war room on lightning!
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const shaftAlpha = 0.045 + sheetFlash * 0.22;
    const mg = ctx.createLinearGradient(1152, 292, 760, 470);
    mg.addColorStop(0, `rgba(186, 230, 253, ${shaftAlpha.toFixed(3)})`);
    mg.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.moveTo(1152, 252);
    ctx.lineTo(740, 410);
    ctx.lineTo(760, 520);
    ctx.lineTo(1154, 336);
    ctx.closePath();
    ctx.fill();

    // Shimmering cyan laptop glow on the tilted conference table surface
    const lapSpots: ReadonlyArray<[number, number]> = [
      [562, 608],
      [698, 588],
      [810, 572],
      [898, 585],
    ];
    for (let l = 0; l < lapSpots.length; l++) {
      const [lx, ly] = lapSpots[l];
      const la = 0.07 + 0.04 * Math.sin(t * 8 + l * 1.9);
      ctx.fillStyle = `rgba(56, 189, 248, ${la.toFixed(3)})`;
      ctx.fillRect(lx - 26, ly, 52, 6);
    }
    ctx.restore();

    // 2a-ter. Overhead Strained Conduit Electrical Sparks & Lingering Pixel Smoke (#15) at (434, 214)
    for (const [spAt, flagKey] of [
      [1.65, 'sparkBurst1Played'],
      [4.55, 'sparkBurst2Played'],
    ] as const) {
      if (t >= spAt && !this[flagKey]) {
        this[flagKey] = true;
        this.playSparkZapSfx();
      }
      const spAge = t - spAt;
      if (spAge >= 0 && spAge < 0.68 && motion) {
        for (let s = 0; s < 14; s++) {
          const sang = -0.4 + (s / 14) * 3.9;
          const sspd = 38 + (s % 5) * 22;
          const sx = 434 + Math.cos(sang) * sspd * spAge;
          const sy = 214 + Math.sin(sang) * sspd * spAge + 240 * spAge * spAge;
          ctx.fillStyle = s % 2 === 0 ? '#ffffff' : '#fde047';
          ctx.fillRect(Math.round(sx / 2) * 2, Math.round(sy / 2) * 2, 4, 4);
        }
      }
      // Lingering curling pixel smoke wisps rising toward the ceiling beams after conduit arc (#15)
      if (spAge >= 0.05 && spAge < 2.6) {
        const PX = 2;
        for (let p = 0; p < 7; p++) {
          const pAge = spAge - p * 0.14;
          if (pAge < 0 || pAge > 1.85) continue;
          const uSmk = pAge / 1.85;
          const sx = 434 + Math.sin(pAge * 3.6 + p * 1.4) * (6 + uSmk * 16) * motion + uSmk * 18 * motion;
          const sy = 210 - uSmk * 64;
          const rad = Math.round((4 + uSmk * 9) / PX) * PX;
          const a = (1 - uSmk) * 0.32;
          ctx.fillStyle = p % 2 === 0 ? `rgba(148, 163, 184, ${a.toFixed(3)})` : `rgba(248, 113, 113, ${(a * 0.45).toFixed(3)})`;
          ctx.fillRect(Math.round(sx / PX) * PX - rad * 0.5, Math.round(sy / PX) * PX - rad * 0.5, rad, rad);
        }
      }
    }

    // 2b. Live Animated Chart on the Rear Bulkhead Screen, occluded by raised manager hands!
    this.drawScene3ProjectorChart(ctx, t);
    if (this.s3HandsMask) {
      ctx.drawImage(this.s3HandsMask, S3_HANDS_X, S3_HANDS_Y);
    }

    // 2c. Sweeping Crimson Emergency Klaxon Cones from ceiling cage beacons
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const klaxonAlpha = 0.08 + 0.09 * Math.max(0, Math.sin(t * 3.8));
    const drawBeacon = (lx: number, ly: number, phase: number) => {
      const sweep = Math.sin(t * 2.5 + phase) * 140 * motion;
      const g = ctx.createRadialGradient(lx, ly, 6, lx + sweep, ly + 260, 340);
      g.addColorStop(0, `rgba(239, 68, 68, ${(klaxonAlpha * 1.7).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(220, 38, 38, ${klaxonAlpha.toFixed(3)})`);
      g.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(lx - 520, ly - 100, 1040, 720);
    };
    drawBeacon(224, 152, 0);
    drawBeacon(1092, 42, 1.8);
    ctx.restore();

    // 3. Foreground Sloshing & Rising Storm Floodwater + Specular Reflections (#13)
    if (this.loaded.s3_flood) {
      const surgeY = Math.round(188 - u * 108 * (0.4 + 0.6 * motion) + Math.sin(t * 2.1) * 10 * motion);
      const sloshX = Math.round(Math.sin(t * 1.5) * 22 * motion);
      ctx.drawImage(this.imgs.s3_flood, sloshX - 18, surgeY, SCENE_W + 36, SCENE_H);
      this.drawScene3WaterReflections(ctx, t, surgeY, sloshX, klaxonAlpha, sheetFlash, motion);
    }

    ctx.restore();

    // Final climax lightning white-out over the last 0.46s bridging straight into Beat 4!
    if (t > SCENE_DUR - 0.46) {
      if (!this.lightningTriggered) this.lightningTriggered = true;
      const wU = (t - (SCENE_DUR - 0.46)) / 0.46;
      ctx.fillStyle = `rgba(240, 249, 255, ${Math.min(1, wU * wU * 1.15).toFixed(3)})`;
      ctx.fillRect(-60, -60, SCENE_W + 120, SCENE_H + 120);
    }
  }

  /** Approximate live floodwater crest Y across X matching s3_flood.webp's tilted wave profile. */
  private floodCrestAt(x: number, surgeY: number, sloshX: number): number {
    const sx = Math.max(0, Math.min(SCENE_W, x - sloshX));
    // Piecewise linear fit to s3_flood.webp's measured opaque crest: (80,522)->(560,495)->(880,441)->(1200,359)
    let baseTop: number;
    if (sx < 560) baseTop = 524 - ((sx - 60) / 500) * 29;
    else if (sx < 880) baseTop = 495 - ((sx - 560) / 320) * 54;
    else baseTop = 441 - ((sx - 880) / 320) * 82;
    return baseTop + surgeY;
  }

  private drawScene3WaterReflections(
    ctx: CanvasRenderingContext2D,
    t: number,
    surgeY: number,
    sloshX: number,
    klaxonAlpha: number,
    sheetFlash: number,
    motion: number,
  ): void {
    const cw = SCENE_W >> 1; // 688 -> 1px here = exact 2x2 screen texel grid
    const ch = SCENE_H >> 1; // 384
    if (!this.s3ReflCanvas) {
      this.s3ReflCanvas = document.createElement('canvas');
      this.s3ReflCanvas.width = cw;
      this.s3ReflCanvas.height = ch;
    }
    const rctx = this.s3ReflCanvas.getContext('2d');
    if (!rctx) return;

    rctx.globalCompositeOperation = 'source-over';
    rctx.clearRect(0, 0, cw, ch);
    rctx.imageSmoothingEnabled = false;

    const reflSources: ReadonlyArray<[number, number, string, number]> = [
      [236, 118, '239, 68, 68', klaxonAlpha * 2.4], // Left crimson klaxon reflection
      [608, 92, '74, 222, 128', 0.22], // Green VIBE BONUS chart reflection
      [748, 86, '248, 113, 113', 0.24], // Red BUOYANCY chart reflection
      [1086, 124, '239, 68, 68', klaxonAlpha * 2.5], // Right crimson klaxon reflection
    ];

    if (sheetFlash > 0) {
      for (let r = 0; r < 11; r++) {
        const rx = 1090 + Math.sin(t * 7 + r * 1.3) * 22 * motion;
        const ry = this.floodCrestAt(rx, surgeY, sloshX) + 18 + r * 14;
        if (ry > SCENE_H + 16) continue;
        const rw = Math.max(16, 68 - r * 4);
        rctx.fillStyle = `rgba(224, 242, 254, ${(sheetFlash * (0.48 - r * 0.035)).toFixed(3)})`;
        rctx.fillRect(Math.round((rx - rw * 0.5) * 0.5), Math.round(ry * 0.5), Math.round(rw * 0.5), 2);
      }
    }

    for (let s = 0; s < reflSources.length; s++) {
      const [cx, baseW, rgb, strength] = reflSources[s];
      for (let r = 0; r < 12; r++) {
        const wig = Math.sin(t * 3.8 * motion + r * 1.15 + s * 2) * (10 + r * 2.2) * motion;
        const rx = cx + wig;
        const ry = this.floodCrestAt(rx, surgeY, sloshX) + 8 + r * 13;
        if (ry > SCENE_H + 16) continue;
        const rw = Math.max(14, baseW - r * 6 + Math.cos(t * 2.8 + r) * 12 * motion);
        const a = Math.max(0, strength * (1 - r / 12.5));
        if (a <= 0.015) continue;
        rctx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
        rctx.fillRect(Math.round((rx - rw * 0.5) * 0.5), Math.round(ry * 0.5), Math.round(rw * 0.5), 2);
      }
    }

    // Mask strictly to s3_flood's exact opaque water silhouette (plus 8px below the white foam lip)
    // so zero reflection pixels can ever appear outside the water layer!
    const fx = (sloshX - 18) * 0.5;
    const fw = (SCENE_W + 36) * 0.5;
    rctx.globalCompositeOperation = 'destination-in';
    rctx.drawImage(this.imgs.s3_flood, fx, surgeY * 0.5, fw, ch);
    rctx.drawImage(this.imgs.s3_flood, fx, (surgeY + 8) * 0.5, fw, ch);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.s3ReflCanvas, 0, 0, SCENE_W, SCENE_H);
    ctx.restore();
  }

  private drawScene3ProjectorChart(ctx: CanvasRenderingContext2D, t: number): void {
    // Tilted screen coordinate basis matching s3_room.webp's cyan grid:
    // Origin (bottom-left of grid) = (534, 424), X-axis right-up = (272, -30), Y-axis up-left = (-16, -142)
    const mapPt = (nx: number, ny: number): [number, number] => [
      534 + nx * 272 - ny * 16,
      424 - nx * 30 - ny * 142,
    ];

    const drawProg = Math.min(1, t / 4.0);
    const bonusPts: Array<[number, number]> = [
      [0.02, 0.08],
      [0.2, 0.32],
      [0.36, 0.24],
      [0.54, 0.56],
      [0.72, 0.68],
      [0.95, 0.94],
    ];
    const hullPts: Array<[number, number]> = [
      [0.02, 0.86],
      [0.22, 0.62],
      [0.4, 0.68],
      [0.6, 0.38],
      [0.78, 0.28],
      [0.95, 0.08],
    ];

    const strokeTrend = (pts: Array<[number, number]>, col: string, glowCol: string) => {
      const totalSegs = pts.length - 1;
      const maxSeg = drawProg * totalSegs;
      ctx.save();
      ctx.lineCap = 'square';
      ctx.lineJoin = 'miter';
      for (const pass of [
        { w: 9, c: glowCol },
        { w: 4.5, c: col },
      ]) {
        ctx.strokeStyle = pass.c;
        ctx.lineWidth = pass.w;
        ctx.beginPath();
        let tip: [number, number] = mapPt(pts[0][0], pts[0][1]);
        ctx.moveTo(tip[0], tip[1]);
        for (let i = 0; i < totalSegs; i++) {
          if (i >= maxSeg) break;
          const segU = Math.min(1, maxSeg - i);
          const nx = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * segU;
          const ny = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * segU;
          tip = mapPt(nx, ny);
          ctx.lineTo(tip[0], tip[1]);
        }
        ctx.stroke();

        if (pass.w < 6 && drawProg > 0.15) {
          ctx.fillStyle = col;
          ctx.fillRect(Math.round(tip[0] - 5), Math.round(tip[1] - 5), 10, 10);
        }
      }
      ctx.restore();
    };

    strokeTrend(hullPts, '#f87171', 'rgba(239, 68, 68, 0.26)');
    strokeTrend(bonusPts, '#4ade80', 'rgba(74, 222, 128, 0.26)');

    // Crisp tilted diegetic labels inside the upper-left & right of the projector screen
    ctx.save();
    ctx.translate(534, 282);
    ctx.rotate(-0.108);
    ctx.font = '800 11.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#4ade80';
    ctx.fillText('VIBE BONUS ↗', 8, 14);
    if (Math.sin(t * 14) > -0.5) {
      ctx.fillStyle = '#f87171';
      ctx.fillText('BUOYANCY: CRITICAL ↘', 8, 31);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ PROCEDURAL WEBAUDIO SCORE & SFX

  private stopAudio(): void {
    while (this.audioCleanup.length) {
      try {
        this.audioCleanup.pop()?.();
      } catch {
        /* ignore stopped nodes */
      }
    }
  }

  private scheduleNote(
    a: AudioContext,
    out: AudioNode,
    freq: number,
    startOffset: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    slideTo?: number,
  ): void {
    const t0 = a.currentTime + startOffset;
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
    this.audioCleanup.push(() => osc.stop());
  }

  /** Scene 1: Bright corporate keynote synth fanfare (Fmaj7 -> G6 -> Am7 -> Cmaj9). */
  private playScene1Audio(): void {
    const a = audioContext();
    if (!a) return;
    const master = a.createGain();
    master.gain.value = 0.85;
    master.connect(a.destination);
    this.audioCleanup.push(() => master.disconnect());

    const chords = [
      { at: 0.04, dur: 1.72, notes: [174.6, 261.6, 329.6, 440.0, 523.3] },
      { at: 1.84, dur: 1.76, notes: [196.0, 293.7, 392.0, 493.9, 587.3] },
      { at: 3.68, dur: 1.72, notes: [220.0, 329.6, 440.0, 523.3, 659.3] },
      { at: 5.48, dur: 1.95, notes: [261.6, 392.0, 493.9, 587.3, 784.0] },
    ];
    for (const ch of chords) {
      ch.notes.forEach((f, i) => {
        this.scheduleNote(a, master, f, ch.at + i * 0.045, ch.dur, i === 0 ? 'sawtooth' : 'triangle', i === 0 ? 0.035 : 0.03);
      });
    }

    // Distant harbor firework mortar pops & sparkling crackle accents synced to Scene 1 shell bursts
    const burstTimes = [0.68, 1.36, 2.28, 2.48, 2.70, 3.78, 4.44, 5.08, 5.62];
    for (let idx = 0; idx < burstTimes.length; idx++) {
      const bt = burstTimes[idx];
      // Soft low-end distant harbor thump
      this.scheduleNote(a, master, 118 - (idx % 3) * 12, bt, 0.22, 'sine', 0.045, 42);
      // High crystalline sparkle crackle
      this.scheduleNote(a, master, 1760 + (idx % 4) * 260, bt + 0.04, 0.11, 'triangle', 0.014, 1120);
      this.scheduleNote(a, master, 2340 + (idx % 3) * 310, bt + 0.09, 0.09, 'sine', 0.011, 1480);
    }
  }

  private playChampagneImpactSfx(): void {
    const a = audioContext();
    if (!a) return;
    const out = a.createGain();
    out.gain.value = 0.9;
    out.connect(a.destination);
    this.audioCleanup.push(() => out.disconnect());

    // Crisp glass clink/shatter + effervescent high-passed fizz
    [2349, 3136, 4186, 2793].forEach((f, i) => {
      this.scheduleNote(a, out, f, i * 0.022, 0.14, 'sine', 0.045);
    });

    const len = Math.floor(a.sampleRate * 0.55);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.5);
    const src = a.createBufferSource();
    src.buffer = buf;
    const hp = a.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2800;
    const g = a.createGain();
    g.gain.value = 0.12;
    src.connect(hp).connect(g).connect(out);
    src.start();
    this.audioCleanup.push(() => src.stop());
  }

  /** Scene 2 (Autopilot Bridge): Nocturnal telemetry pulse + radar sonar pings. */
  private playSceneBridgeAudio(): void {
    const a = audioContext();
    if (!a) return;
    const master = a.createGain();
    master.gain.value = 0.88;
    // As the sea rises over the bridge in the dive to the keel, the bridge goes muffled and quiet
    // instead of cutting off.
    const muffle = a.createBiquadFilter();
    muffle.type = 'lowpass';
    const under = a.currentTime + BRIDGE_SCENE_DUR - PLUNGE_HALF;
    muffle.frequency.setValueAtTime(18000, under);
    muffle.frequency.exponentialRampToValueAtTime(320, a.currentTime + BRIDGE_SCENE_DUR);
    master.gain.setValueAtTime(0.88, under);
    master.gain.linearRampToValueAtTime(0.0001, a.currentTime + BRIDGE_SCENE_DUR - 0.03);
    master.connect(muffle).connect(a.destination);
    this.audioCleanup.push(() => {
      master.disconnect();
      muffle.disconnect();
    });

    // Low nocturnal engine hum across the slower 7.4s bridge scene
    this.scheduleNote(a, master, 55.0, 0, BRIDGE_SCENE_DUR, 'triangle', 0.042);
    // Spaced, unhurried maritime radar sonar pings across the 6.4s glide
    [0.45, 2.55, 4.65].forEach((at) => {
      this.scheduleNote(a, master, 1318.5, at, 0.26, 'sine', 0.035);
      this.scheduleNote(a, master, 659.25, at + 0.1, 0.22, 'sine', 0.02);
    });
  }

  private playBridgeScrapeSfx(): void {
    const a = audioContext();
    if (!a) return;
    // Deep ice-graze hull crunch + shudder
    this.scheduleNote(a, a.destination, 92, 0, 0.75, 'sawtooth', 0.09, 38);
    const len = Math.floor(a.sampleRate * 0.65);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 0.8);
    const src = a.createBufferSource();
    src.buffer = buf;
    const bp = a.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 340;
    const g = a.createGain();
    g.gain.value = 0.16;
    src.connect(bp).connect(g).connect(a.destination);
    src.start();
    this.audioCleanup.push(() => src.stop());
  }

  private playBridgeCenterCrashSfx(): void {
    const a = audioContext();
    if (!a) return;
    // Heavy head-on sub-bass bow collision + shattering ice roar + groaning steel plates
    this.scheduleNote(a, a.destination, 128, 0, 1.05, 'sawtooth', 0.14, 29);
    this.scheduleNote(a, a.destination, 74, 0.02, 1.25, 'triangle', 0.16, 26);

    const len = Math.floor(a.sampleRate * 0.95);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 0.65);
    }
    const src = a.createBufferSource();
    src.buffer = buf;
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1650, a.currentTime);
    lp.frequency.exponentialRampToValueAtTime(220, a.currentTime + 0.9);
    const g = a.createGain();
    g.gain.value = 0.24;
    src.connect(lp).connect(g).connect(a.destination);
    src.start();
    this.audioCleanup.push(() => src.stop());
  }

  private playWaterPlungeSfx(): void {
    const a = audioContext();
    if (!a) return;
    // A slow wash as the surface closes overhead: swells in, then sinks into a low muffled roar.
    const dur = 1.9;
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.min(1, u * 3) * Math.pow(1 - u, 1.4);
    }
    const src = a.createBufferSource();
    src.buffer = buf;
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1800, a.currentTime);
    lp.frequency.exponentialRampToValueAtTime(160, a.currentTime + dur * 0.7);
    const g = a.createGain();
    g.gain.value = 0.16;
    src.connect(lp).connect(g).connect(a.destination);
    src.start();
    // A soft low "whump" as the camera goes under.
    this.scheduleNote(a, a.destination, 74, 0.45, 0.9, 'sine', 0.07, 41);
  }

  /** The zoom-through: a whoosh that rises into the cut and falls away after it, with a thump at the cut. */
  private playZoomThroughSfx(): void {
    const a = audioContext();
    if (!a) return;
    const dur = ZOOM_IN_DUR + ZOOM_OUT_DUR;
    const peak = ZOOM_IN_DUR / dur;
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const env = u < peak ? Math.pow(u / peak, 2) : Math.pow((1 - u) / (1 - peak), 1.6);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = a.createBufferSource();
    src.buffer = buf;
    const bp = a.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.1;
    const t0 = a.currentTime;
    bp.frequency.setValueAtTime(280, t0);
    bp.frequency.exponentialRampToValueAtTime(2800, t0 + ZOOM_IN_DUR);
    bp.frequency.exponentialRampToValueAtTime(320, t0 + dur);
    const g = a.createGain();
    g.gain.value = 0.11;
    src.connect(bp).connect(g).connect(a.destination);
    src.start();
    this.scheduleNote(a, a.destination, 82, ZOOM_IN_DUR - 0.02, 0.5, 'sine', 0.09, 38);
  }

  /** The archive tape tearing: a stuttering crackle and a tape-stop drop into the war room's alarm. */
  private playTapeGlitchSfx(): void {
    const a = audioContext();
    if (!a) return;
    const dur = 0.7;
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const stutter = Math.floor(u * 22) % 3 === 0 ? 0.25 : 1;
      d[i] = (Math.random() * 2 - 1) * stutter * Math.sin(u * Math.PI);
    }
    const src = a.createBufferSource();
    src.buffer = buf;
    const bp = a.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    bp.Q.value = 0.8;
    const g = a.createGain();
    g.gain.value = 0.11;
    src.connect(bp).connect(g).connect(a.destination);
    src.start();
    this.scheduleNote(a, a.destination, 220, 0.05, 0.4, 'sawtooth', 0.04, 55);
  }

  private playSparkZapSfx(): void {
    const a = audioContext();
    if (!a) return;
    this.scheduleNote(a, a.destination, 1980, 0, 0.07, 'sawtooth', 0.032, 620);
  }

  /** Scene 3 (Keel): Sub-bass smash cut + groaning steel hull under ocean pressure. */
  private playScene2Audio(): void {
    const a = audioContext();
    if (!a) return;
    const master = a.createGain();
    master.gain.value = 0.95;
    // Eases out as the keel closes into the porthole, instead of cutting off.
    master.gain.setValueAtTime(0.95, a.currentTime + SCENE_DUR - 0.6);
    master.gain.linearRampToValueAtTime(0.0001, a.currentTime + SCENE_DUR - 0.02);
    master.connect(a.destination);
    this.audioCleanup.push(() => master.disconnect());

    // A soft underwater swell as the murk clears (the dive from the bridge has already gone under)
    this.scheduleNote(a, master, 98, 0, 1.1, 'sine', 0.07, 41);
    // Low metallic hull groan across the full 7.4s scene
    this.scheduleNote(a, master, 65.4, 0.2, SCENE_DUR - 0.3, 'sawtooth', 0.032, 55.0);
    this.scheduleNote(a, master, 98.0, 0.35, SCENE_DUR - 0.5, 'triangle', 0.028, 82.4);

    // Muffled underwater pressure rumble
    const len = Math.floor(a.sampleRate * SCENE_DUR);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource();
    src.buffer = buf;
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 190;
    const g = a.createGain();
    // The rumble swells in as the murk clears rather than starting at full.
    g.gain.setValueAtTime(0.03, a.currentTime);
    g.gain.linearRampToValueAtTime(0.11, a.currentTime + PLUNGE_HALF);
    src.connect(lp).connect(g).connect(master);
    src.start();
    this.audioCleanup.push(() => src.stop());
  }

  private playHullAlarmBeeps(): void {
    const a = audioContext();
    if (!a) return;
    // Spaced across the full 3.75s post-fail window (3.65s -> 7.40s) so the 3rd chime resolves right into Scene 4
    [0, 1.32, 2.64].forEach((at, i) => {
      this.scheduleNote(a, a.destination, 587.3, at, 0.16, 'sine', 0.055);
      this.scheduleNote(a, a.destination, 880.0, at + 0.14, i === 2 ? 0.72 : 0.58, 'triangle', 0.06, 311.1);
    });
  }

  /** Scene 4 (Board Directive): Urgent 9-room telemetry blips + tense synth bed before corporate override. */
  private playSceneDirectiveAudio(): void {
    const a = audioContext();
    if (!a) return;
    const master = a.createGain();
    master.gain.value = 0.88;
    // Drains away under the tape glitch into the war room, instead of cutting off.
    master.gain.setValueAtTime(0.88, a.currentTime + S4_LEAD + DIRECTIVE_SCENE_DUR - ALARM_HALF);
    master.gain.linearRampToValueAtTime(0.0001, a.currentTime + S4_LEAD + DIRECTIVE_SCENE_DUR - 0.02);
    master.connect(a.destination);
    this.audioCleanup.push(() => master.disconnect());

    // Low cabin engine drone across the 8.8s scene
    this.scheduleNote(a, master, 55.0, 0, S4_LEAD + DIRECTIVE_SCENE_DUR, 'triangle', 0.036);

    // 9 compartment telemetry alert blips lighting up across 0.16s..1.84s
    for (let i = 0; i < 9; i++) {
      const at = S4_LEAD + 0.16 + i * 0.21;
      this.scheduleNote(a, master, 784 + (i % 3) * 104, at, 0.11, 'sine', 0.028);
    }

    // Upbeat corporate synth pad warming in after Board Directive reclassifies the disaster (3.35s+)
    [261.63, 329.63, 392.0, 493.88].forEach((f, i) => {
      this.scheduleNote(a, master, f, S4_LEAD + S4_OVERRIDE_AT + 0.25 + i * 0.06, 4.8, 'triangle', 0.02);
    });
  }

  private playDirectiveOverrideSfx(): void {
    const a = audioContext();
    if (!a) return;
    // SOS cancel buzz + bright two-note executive Slack knock-brush chime!
    this.scheduleNote(a, a.destination, 196.0, 0, 0.16, 'sawtooth', 0.05, 130.8);
    this.scheduleNote(a, a.destination, 587.33, 0.16, 0.14, 'triangle', 0.06);
    this.scheduleNote(a, a.destination, 880.0, 0.28, 0.32, 'sine', 0.065);
  }

  private playPhoneBuzzSfx(): void {
    const a = audioContext();
    if (!a) return;
    // Double haptic desk-buzz + cash chime
    this.scheduleNote(a, a.destination, 110.0, 0, 0.14, 'sawtooth', 0.055);
    this.scheduleNote(a, a.destination, 110.0, 0.19, 0.14, 'sawtooth', 0.055);
    this.scheduleNote(a, a.destination, 1046.5, 0.08, 0.18, 'sine', 0.045);
    this.scheduleNote(a, a.destination, 1318.5, 0.18, 0.28, 'sine', 0.05);
  }

  private playReactionTickSfx(step: number): void {
    const a = audioContext();
    if (!a) return;
    this.scheduleNote(a, a.destination, 660 + step * 110, 0, 0.08, 'sine', 0.032);
  }

  private playPortholeWaveSfx(): void {
    const a = audioContext();
    if (!a) return;
    // Muffled heavy ocean swell slamming & sloshing across the thick brass porthole glass
    this.scheduleNote(a, a.destination, 96, 0, 0.55, 'sine', 0.085, 42);
    const len = Math.floor(a.sampleRate * 0.72);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.sin(u * Math.PI) * (1 - u * 0.45);
    }
    const src = a.createBufferSource();
    src.buffer = buf;
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, a.currentTime);
    lp.frequency.exponentialRampToValueAtTime(190, a.currentTime + 0.68);
    const g = a.createGain();
    g.gain.value = 0.12;
    src.connect(lp).connect(g).connect(a.destination);
    src.start();
    this.audioCleanup.push(() => src.stop());
  }

  /** Scene 3: Storm wind & tense low bass pulse under emergency klaxons. */
  private playScene3Audio(): void {
    const a = audioContext();
    if (!a) return;
    const master = a.createGain();
    master.gain.value = 0.9;
    master.connect(a.destination);
    this.audioCleanup.push(() => master.disconnect());

    for (let i = 0; i < 11; i++) {
      this.scheduleNote(a, master, i % 2 === 0 ? 55.0 : 58.27, i * 0.66, 0.58, 'sawtooth', 0.045);
    }
  }

  private playKlaxonPulseSfx(): void {
    const a = audioContext();
    if (!a) return;
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1150;
    lp.connect(a.destination);
    this.scheduleNote(a, lp, 466.16, 0, 0.24, 'sawtooth', 0.048, 415.3);
    this.scheduleNote(a, lp, 311.13, 0.22, 0.28, 'sawtooth', 0.042, 277.18);
  }

  private playThunderBridge(): void {
    const a = audioContext();
    if (!a) return;
    const len = Math.floor(a.sampleRate * 2.6);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource();
    src.buffer = buf;
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(950, a.currentTime);
    lp.frequency.exponentialRampToValueAtTime(140, a.currentTime + 0.55);
    const g = a.createGain();
    const t0 = a.currentTime;
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(0.32, t0 + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.5);
    src.connect(lp).connect(g).connect(a.destination);
    src.start(t0);
  }
}
