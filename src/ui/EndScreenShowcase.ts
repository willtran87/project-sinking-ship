import { RIVAL_PROFILES } from '../content/satire';
import { ManagerId } from '../core/types';
import { sfx } from './SoundFX';

export interface EndScreenArtMeta {
  artPath: string;
  fallbackArtPath: string;
  animBadge: string;
  caption: string;
  accentCss: string;
}

export const END_SCREEN_META: Record<
  ManagerId,
  { win: EndScreenArtMeta; lose: EndScreenArtMeta }
> = {
  justin: {
    win: {
      artPath: 'assets/world/end_win_justin.png',
      fallbackArtPath: 'assets/world/title_splash.png',
      animBadge: '🔥 1:1 CALENDAR PURGE & STAFF IC ESCAPE',
      caption:
        '🚁 Justin tosses his Q4 1:1 binder overboard — keyboard glowing, coffee hot, zero direct reports!',
      accentCss: '#2dd4bf',
    },
    lose: {
      artPath: 'assets/world/end_lose_justin.png',
      fallbackArtPath: 'assets/world/ocean_bg.png',
      animBadge: '📟 47 SEV-1 PAGERDUTY MELTDOWN',
      caption:
        '📸 All rescue choppers gone — Justin is left stranded on the bow with 47 SEV-1s & Q4 calibration!',
      accentCss: '#f87171',
    },
  },
  brian: {
    win: {
      artPath: 'assets/world/end_win_brian.png',
      fallbackArtPath: 'assets/world/title_splash.png',
      animBadge: '📸 14-PART VIRAL HELIPAD SELFIE',
      caption:
        '🚁 Brian snaps an aerial selfie for his 14-part LinkedIn thread as $TC offers swirl in the rotor wash!',
      accentCss: '#60a5fa',
    },
    lose: {
      artPath: 'assets/world/end_lose_brian.png',
      fallbackArtPath: 'assets/world/ocean_bg.png',
      animBadge: '📵 ZERO BARS & SPARKING AI SIGN',
      caption:
        '📸 Zero bars at sea — Brian’s farewell thread fails to post beneath a short-circuiting AI sign!',
      accentCss: '#f87171',
    },
  },
  michael: {
    win: {
      artPath: 'assets/world/end_win_michael.png',
      fallbackArtPath: 'assets/world/title_splash.png',
      animBadge: '🚀 10X GOLDEN BRIEFCASE PARACHUTE',
      caption:
        '🚁 Michael rides the chopper skid hoisting a gleaming $TC SVP briefcase in a storm of $100 bills!',
      accentCss: '#f59e0b',
    },
    lose: {
      artPath: 'assets/world/end_lose_michael.png',
      fallbackArtPath: 'assets/world/ocean_bg.png',
      animBadge: '💥 10X WRAPPER MELTDOWN & STRANDED ON-CALL',
      caption:
        '📸 10x AI wrapper servers short-circuit on the bow as the final rescue chopper disappears!',
      accentCss: '#f87171',
    },
  },
  travis: {
    win: {
      artPath: 'assets/world/end_win_travis.png',
      fallbackArtPath: 'assets/world/title_splash.png',
      animBadge: '🛠 DRY BOOTS & THERMOS TOAST',
      caption:
        '🚁 Travis shoulders his pipe wrench and raises a hot thermos toast with dry boots above the steam!',
      accentCss: '#a78bfa',
    },
    lose: {
      artPath: 'assets/world/end_lose_travis.png',
      fallbackArtPath: 'assets/world/ocean_bg.png',
      animBadge: '🌊 BURST PIPE & PEELING AI STICKER',
      caption:
        '📸 A rainbow "Powered by AI" sticker peels off a gushing pipe while Travis holds the wrench!',
      accentCss: '#f87171',
    },
  },
};

interface PixParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  maxLife: number;
  kind:
    | 'calendar_page'
    | 'ember'
    | 'steam'
    | 'code_chip'
    | 'pager_popup'
    | 'sweat'
    | 'dollar'
    | 'metric_chip'
    | 'flash_star'
    | 'spark'
    | 'signal_chip'
    | 'confetti'
    | 'rocket_spark'
    | 'smoke'
    | 'lock_chip'
    | 'gleam'
    | 'geyser_drop'
    | 'rainbow_sticker'
    | 'sea_spray';
  label?: string;
  color: string;
  color2?: string;
  phase: number;
  size: number;
}

const LOGICAL_W = 480;
const LOGICAL_H = 270;

/**
 * Renders uncropped 16:9 high-resolution pixel art end-screen scenes paired with a quantized
 * 480x270 retro pixel-grid `<canvas>` animation layer and animated character sprite vignette.
 * Provides 8 distinct animations across all 4 selectable managers (Justin, Brian, Michael, Travis)
 * for both Victory and Defeat, plus an interactive Full-HD Art & Animation Previewer.
 */
export class EndScreenShowcase {
  private rafId: number | null = null;
  private particles: PixParticle[] = [];
  private spawnAccum = 0;
  private pulseTimer = 0;
  private flashAlpha = 0;
  private startTime = 0;
  private stylesInjected = false;
  private fullscreenEl: HTMLElement | null = null;
  private escHandler: ((e: KeyboardEvent) => void) | null = null;

  public ensureStyles(): void {
    if (this.stylesInjected) return;
    this.stylesInjected = true;
    const style = document.createElement('style');
    style.textContent = `
      .es-showcase-card {
        position: relative;
        width: 100%;
        aspect-ratio: 16 / 9;
        border-radius: 10px;
        overflow: hidden;
        border: 2px solid var(--es-accent, #c59237);
        background: #040814;
        box-shadow:
          0 14px 34px rgba(0, 0, 0, 0.75),
          inset 0 1px 0 rgba(255, 255, 255, 0.16);
        user-select: none;
      }
      .es-motion-stage {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        transform-origin: center center;
      }
      .es-showcase-card.is-win .es-motion-stage {
        animation: esChopperHover 5.2s ease-in-out infinite alternate;
      }
      .es-showcase-card.is-lose .es-motion-stage {
        animation: esShipSwell 4.4s ease-in-out infinite alternate;
      }
      @keyframes esChopperHover {
        0% { transform: scale(1.018) translate3d(-2px, -2px, 0); }
        50% { transform: scale(1.032) translate3d(2px, 2px, 0); }
        100% { transform: scale(1.022) translate3d(-1px, 2px, 0); }
      }
      @keyframes esShipSwell {
        0% { transform: scale(1.02) rotate(-0.35deg) translate3d(0, -1px, 0); }
        50% { transform: scale(1.034) rotate(0.45deg) translate3d(-2px, 2px, 0); }
        100% { transform: scale(1.024) rotate(-0.2deg) translate3d(2px, 2px, 0); }
      }

      .es-art-img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
        image-rendering: pixelated;
        filter: contrast(1.04) saturate(1.06);
      }

      .es-pixel-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        image-rendering: pixelated;
        pointer-events: none;
        z-index: 2;
      }

      .es-top-hud {
        position: absolute;
        top: 7px;
        left: 8px;
        right: 8px;
        z-index: 4;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        pointer-events: none;
      }
      .es-anim-pill {
        background: rgba(6, 11, 25, 0.84);
        backdrop-filter: blur(5px);
        border: 1px solid var(--es-accent, #fde047);
        color: #fef9c3;
        font-family: 'JetBrains Mono', monospace;
        font-size: 9px;
        font-weight: 800;
        letter-spacing: 0.04em;
        padding: 3px 8px;
        border-radius: 999px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.65);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .es-showcase-card.mode-compact .es-anim-pill {
        font-size: 8px;
        padding: 2px 7px;
      }
      .es-expand-btn {
        pointer-events: auto;
        background: rgba(9, 16, 34, 0.88);
        backdrop-filter: blur(5px);
        border: 1px solid rgba(226, 232, 240, 0.5);
        color: #f8fafc;
        font-family: 'JetBrains Mono', monospace;
        font-size: 9px;
        font-weight: 800;
        padding: 3px 9px;
        border-radius: 999px;
        cursor: pointer;
        transition: transform 0.12s ease, border-color 0.12s ease, color 0.12s ease;
        white-space: nowrap;
      }
      .es-expand-btn:hover {
        transform: translateY(-1px);
        border-color: #fde047;
        color: #fef08a;
      }

      /* Animated Character Pixel Sprite Reaction Pod */
      .es-sprite-pod {
        position: absolute;
        left: 8px;
        bottom: 24px;
        z-index: 4;
        width: 46px;
        height: 58px;
        border-radius: 8px;
        background: radial-gradient(circle at 50% 35%, rgba(30, 41, 59, 0.88), rgba(6, 10, 22, 0.94));
        border: 1.5px solid var(--es-accent, #fde047);
        box-shadow: 0 8px 18px rgba(0, 0, 0, 0.75);
        display: flex;
        align-items: flex-end;
        justify-content: center;
        overflow: hidden;
        padding-bottom: 2px;
        pointer-events: none;
      }
      .es-showcase-card.mode-compact .es-sprite-pod {
        width: 36px;
        height: 46px;
        bottom: 20px;
      }
      .es-sprite-actor {
        height: 50px;
        width: auto;
        image-rendering: pixelated;
        transform-origin: bottom center;
      }
      .es-showcase-card.mode-compact .es-sprite-actor {
        height: 40px;
      }

      /* Distinct Character Sprite Motions for Win & Lose */
      .es-sprite-actor.win-justin { animation: sprWinJustin 0.82s steps(2, end) infinite; }
      .es-sprite-actor.win-brian { animation: sprWinBrian 1.15s ease-in-out infinite; }
      .es-sprite-actor.win-michael { animation: sprWinMichael 0.62s cubic-bezier(0.28, 1.4, 0.4, 1) infinite alternate; }
      .es-sprite-actor.win-travis { animation: sprWinTravis 1.45s ease-in-out infinite alternate; }

      .es-sprite-actor.lose-justin { animation: sprLoseShiver 0.2s steps(2, end) infinite; }
      .es-sprite-actor.lose-brian { animation: sprLoseTilt 1.05s ease-in-out infinite alternate; }
      .es-sprite-actor.lose-michael { animation: sprLoseFume 0.34s ease-in-out infinite alternate; }
      .es-sprite-actor.lose-travis { animation: sprLoseSink 1.5s ease-in-out infinite alternate; }

      @keyframes sprWinJustin {
        0% { transform: translateY(0) rotate(-2deg); }
        50% { transform: translateY(-5px) rotate(3deg); }
        100% { transform: translateY(0) rotate(-2deg); }
      }
      @keyframes sprWinBrian {
        0%, 100% { transform: translateY(0) scale(1) rotate(-3deg); filter: brightness(1); }
        45% { transform: translateY(-4px) scale(1.06) rotate(4deg); filter: brightness(1.32); }
      }
      @keyframes sprWinMichael {
        from { transform: translateY(0) scale(1); }
        to { transform: translateY(-7px) scale(1.08) rotate(-3deg); }
      }
      @keyframes sprWinTravis {
        from { transform: translateY(0) rotate(-1.5deg); }
        to { transform: translateY(-3px) rotate(2deg); }
      }
      @keyframes sprLoseShiver {
        0% { transform: translate(-2px, 1px) rotate(-2deg); }
        50% { transform: translate(2px, 2px) rotate(2deg); }
        100% { transform: translate(-2px, 1px) rotate(-2deg); }
      }
      @keyframes sprLoseTilt {
        from { transform: translateY(2px) rotate(-7deg); }
        to { transform: translateY(5px) rotate(6deg); }
      }
      @keyframes sprLoseFume {
        from { transform: translateY(0) scaleY(0.97) rotate(-4deg); }
        to { transform: translateY(-3px) scaleY(1.04) rotate(4deg); }
      }
      @keyframes sprLoseSink {
        from { transform: translateY(1px) rotate(-2deg); }
        to { transform: translateY(6px) rotate(3deg); }
      }

      .es-sprite-water {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 16px;
        background: linear-gradient(180deg, rgba(56, 189, 248, 0.64) 0%, rgba(14, 116, 144, 0.92) 100%);
        border-top: 1.5px solid #bae6fd;
        animation: esPodWave 1.05s ease-in-out infinite alternate;
      }
      @keyframes esPodWave {
        from { height: 13px; }
        to { height: 20px; }
      }

      .es-caption-bar {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 3;
        padding: 14px 10px 5px;
        background: linear-gradient(180deg, rgba(4, 8, 20, 0) 0%, rgba(4, 8, 20, 0.94) 68%);
        color: #fef08a;
        font-size: 9.5px;
        font-weight: 800;
        letter-spacing: 0.02em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .es-showcase-card.mode-compact .es-caption-bar {
        font-size: 8.5px;
        padding: 10px 8px 4px;
      }

      /* Fullscreen HD Pixel Art & Character Animation Inspector */
      .es-fullscreen-overlay {
        position: fixed;
        inset: 0;
        z-index: 95;
        background: rgba(3, 6, 15, 0.95);
        backdrop-filter: blur(8px);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 20px;
        gap: 12px;
      }
      .es-fs-frame {
        width: min(1140px, 94vw);
        max-height: 78vh;
      }
      .es-fs-frame .es-sprite-pod {
        width: 64px;
        height: 82px;
        left: 14px;
        bottom: 34px;
      }
      .es-fs-frame .es-sprite-actor {
        height: 70px;
      }
      .es-fs-frame .es-caption-bar {
        font-size: 11.5px;
        padding: 20px 16px 8px;
      }
      .es-fs-frame .es-anim-pill {
        font-size: 10.5px;
        padding: 5px 12px;
      }
      .es-fs-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        width: min(1140px, 94vw);
        background: rgba(11, 19, 38, 0.94);
        border: 1.5px solid #334155;
        border-radius: 10px;
        padding: 8px 14px;
        color: #e2e8f0;
        font-size: 11px;
      }
      .es-fs-tabs {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .es-char-tab {
        background: #162038;
        border: 1px solid #475569;
        color: #cbd5e1;
        font-family: 'JetBrains Mono', monospace;
        font-size: 10px;
        font-weight: 800;
        padding: 5px 10px;
        border-radius: 999px;
        cursor: pointer;
      }
      .es-char-tab:hover {
        border-color: #94a3b8;
        color: #ffffff;
      }
      .es-char-tab.active {
        background: #1e293b;
        border-color: #fde047;
        color: #fef08a;
      }
    `;
    document.head.appendChild(style);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.closeFullscreen();
    this.particles = [];
  }

  public closeFullscreen(): void {
    if (this.escHandler) {
      window.removeEventListener('keydown', this.escHandler, true);
      this.escHandler = null;
    }
    if (this.fullscreenEl) {
      this.fullscreenEl.remove();
      this.fullscreenEl = null;
    }
  }

  public mountInto(
    hostEl: HTMLElement,
    opts: {
      managerId: ManagerId;
      isWin: boolean;
      mode: 'hero' | 'compact';
      customCaption?: string;
    },
  ): void {
    this.ensureStyles();
    this.destroy();

    const { managerId, isWin, mode } = opts;
    const meta = isWin ? END_SCREEN_META[managerId].win : END_SCREEN_META[managerId].lose;
    const prof = RIVAL_PROFILES[managerId];
    const caption = opts.customCaption ?? meta.caption;

    hostEl.innerHTML = `
      <div class="es-showcase-card mode-${mode} ${isWin ? 'is-win' : 'is-lose'}"
           style="--es-accent:${isWin ? meta.accentCss : '#ef4444'}">
        <div class="es-motion-stage">
          <img src="${meta.artPath}"
               alt="${prof.name} ${isWin ? 'Victory' : 'Defeat'} Pixel Art"
               class="es-art-img"
               id="es-main-img" />
          <canvas class="es-pixel-canvas" width="${LOGICAL_W}" height="${LOGICAL_H}"></canvas>
        </div>

        <div class="es-top-hud">
          <span class="es-anim-pill">${meta.animBadge}</span>
          <button class="es-expand-btn" type="button" id="es-btn-expand" title="Expand Full-Resolution Pixel Art &amp; Preview Character Animations">
            🖼 HD View
          </button>
        </div>

        <div class="es-sprite-pod" title="${prof.name} (${prof.archetype})">
          <img src="assets/sprites/${managerId}_0.png"
               alt="${prof.name}"
               class="es-sprite-actor ${isWin ? 'win' : 'lose'}-${managerId}"
               id="es-pod-sprite" />
          ${!isWin ? '<div class="es-sprite-water"></div>' : ''}
        </div>

        <div class="es-caption-bar">${caption}</div>
      </div>
    `;

    const imgEl = hostEl.querySelector('#es-main-img') as HTMLImageElement | null;
    if (imgEl) {
      imgEl.onerror = () => {
        if (imgEl.src.indexOf(meta.fallbackArtPath) === -1) {
          imgEl.src = meta.fallbackArtPath;
        }
      };
    }

    const canvas = hostEl.querySelector('canvas.es-pixel-canvas') as HTMLCanvasElement | null;
    const spriteEl = hostEl.querySelector('#es-pod-sprite') as HTMLImageElement | null;

    hostEl.querySelector('#es-btn-expand')?.addEventListener('click', (e) => {
      e.stopPropagation();
      sfx.playClick();
      this.openFullscreenInspector(managerId, isWin);
    });

    if (canvas) {
      this.startCanvasLoop(canvas, spriteEl, () => ({ managerId, isWin }));
    }
  }

  private openFullscreenInspector(initialManager: ManagerId, initialIsWin: boolean): void {
    this.closeFullscreen();
    let curMgr: ManagerId = initialManager;
    let curWin: boolean = initialIsWin;

    const overlay = document.createElement('div');
    overlay.className = 'es-fullscreen-overlay';
    document.body.appendChild(overlay);
    this.fullscreenEl = overlay;

    let fsRaf: number | null = null;

    const cleanupFs = () => {
      if (fsRaf !== null) {
        window.cancelAnimationFrame(fsRaf);
        fsRaf = null;
      }
      this.closeFullscreen();
    };

    this.escHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        sfx.playClick();
        cleanupFs();
      }
    };
    window.addEventListener('keydown', this.escHandler, true);

    const renderFs = () => {
      if (fsRaf !== null) {
        window.cancelAnimationFrame(fsRaf);
        fsRaf = null;
      }
      const meta = curWin ? END_SCREEN_META[curMgr].win : END_SCREEN_META[curMgr].lose;
      const prof = RIVAL_PROFILES[curMgr];
      const allIds: ManagerId[] = ['justin', 'brian', 'michael', 'travis'];

      const charTabs = allIds
        .map((id) => {
          const p = RIVAL_PROFILES[id];
          return `<button class="es-char-tab ${id === curMgr ? 'active' : ''}" data-fchar="${id}">${p.name}</button>`;
        })
        .join('');

      overlay.innerHTML = `
        <div class="es-fs-bar">
          <div class="es-fs-tabs">
            <b>🎭 CHARACTER ANIMATION SHOWCASE:</b>
            ${charTabs}
            <button class="es-char-tab ${curWin ? 'active' : ''}" id="es-toggle-win">🏆 Win</button>
            <button class="es-char-tab ${!curWin ? 'active' : ''}" id="es-toggle-lose">🌊 Lose</button>
          </div>
          <button class="es-expand-btn" id="es-close-fs">✕ Back <kbd>ESC</kbd></button>
        </div>

        <div class="es-fs-frame es-showcase-card ${curWin ? 'is-win' : 'is-lose'}"
             style="--es-accent:${curWin ? meta.accentCss : '#ef4444'}">
          <div class="es-motion-stage">
            <img src="${meta.artPath}" alt="${prof.name}" class="es-art-img" id="es-fs-img" />
            <canvas class="es-pixel-canvas" width="${LOGICAL_W}" height="${LOGICAL_H}" id="es-fs-canvas"></canvas>
          </div>
          <div class="es-top-hud">
            <span class="es-anim-pill">${meta.animBadge}</span>
          </div>
          <div class="es-sprite-pod">
            <img src="assets/sprites/${curMgr}_0.png"
                 alt="${prof.name}"
                 class="es-sprite-actor ${curWin ? 'win' : 'lose'}-${curMgr}"
                 id="es-fs-sprite" />
            ${!curWin ? '<div class="es-sprite-water"></div>' : ''}
          </div>
          <div class="es-caption-bar">${meta.caption}</div>
        </div>
      `;

      const fsImg = overlay.querySelector('#es-fs-img') as HTMLImageElement | null;
      if (fsImg) {
        fsImg.onerror = () => {
          if (fsImg.src.indexOf(meta.fallbackArtPath) === -1) {
            fsImg.src = meta.fallbackArtPath;
          }
        };
      }

      overlay.querySelectorAll('[data-fchar]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          sfx.playClick();
          curMgr = (btn as HTMLElement).dataset.fchar as ManagerId;
          renderFs();
        });
      });

      overlay.querySelector('#es-toggle-win')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        sfx.playClick();
        curWin = true;
        renderFs();
      });

      overlay.querySelector('#es-toggle-lose')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        sfx.playClick();
        curWin = false;
        renderFs();
      });

      overlay.querySelector('#es-close-fs')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        sfx.playClick();
        cleanupFs();
      });

      const fsCanvas = overlay.querySelector('#es-fs-canvas') as HTMLCanvasElement | null;
      const fsSprite = overlay.querySelector('#es-fs-sprite') as HTMLImageElement | null;
      if (fsCanvas) {
        const localParticles: PixParticle[] = [];
        this.seedInitialParticles(localParticles, curMgr, curWin);
        let lastTs = performance.now();
        let localSpawn = 0;
        let localPulse = 0;
        let localFlash = 0;

        const tickFs = (now: number) => {
          const dt = Math.min(0.05, (now - lastTs) / 1000);
          lastTs = now;
          const elapsed = now / 1000;
          if (fsSprite) {
            const cadence = curWin
              ? curMgr === 'michael'
                ? 4.4
                : 2.8
              : curMgr === 'justin'
                ? 6.2
                : 3.8;
            const frameIdx = Math.floor(elapsed * cadence) % 2;
            const wanted = `assets/sprites/${curMgr}_${frameIdx}.png`;
            if (!fsSprite.src.endsWith(wanted)) fsSprite.src = wanted;
          }
          const stateOut = this.stepAndDrawScene(
            fsCanvas,
            localParticles,
            curMgr,
            curWin,
            dt,
            elapsed,
            localSpawn,
            localPulse,
            localFlash,
          );
          localSpawn = stateOut.spawnAccum;
          localPulse = stateOut.pulseTimer;
          localFlash = stateOut.flashAlpha;
          fsRaf = window.requestAnimationFrame(tickFs);
        };
        fsRaf = window.requestAnimationFrame(tickFs);
      }
    };

    renderFs();
  }

  private startCanvasLoop(
    canvas: HTMLCanvasElement,
    spriteEl: HTMLImageElement | null,
    getState: () => { managerId: ManagerId; isWin: boolean },
  ): void {
    const { managerId, isWin } = getState();
    this.particles = [];
    this.spawnAccum = 0;
    this.pulseTimer = 0;
    this.flashAlpha = 0;
    this.startTime = performance.now();
    this.seedInitialParticles(this.particles, managerId, isWin);

    let lastTs = this.startTime;
    const loop = (now: number) => {
      if (!canvas.isConnected) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const elapsed = (now - this.startTime) / 1000;
      const st = getState();

      if (spriteEl) {
        const cadence = st.isWin
          ? st.managerId === 'michael'
            ? 4.4
            : 2.8
          : st.managerId === 'justin'
            ? 6.2
            : 3.8;
        const frameIdx = Math.floor(elapsed * cadence) % 2;
        const wanted = `assets/sprites/${st.managerId}_${frameIdx}.png`;
        if (!spriteEl.src.endsWith(wanted)) {
          spriteEl.src = wanted;
        }
      }

      const out = this.stepAndDrawScene(
        canvas,
        this.particles,
        st.managerId,
        st.isWin,
        dt,
        elapsed,
        this.spawnAccum,
        this.pulseTimer,
        this.flashAlpha,
      );
      this.spawnAccum = out.spawnAccum;
      this.pulseTimer = out.pulseTimer;
      this.flashAlpha = out.flashAlpha;

      this.rafId = window.requestAnimationFrame(loop);
    };

    this.rafId = window.requestAnimationFrame(loop);
  }

  private seedInitialParticles(
    list: PixParticle[],
    managerId: ManagerId,
    isWin: boolean,
  ): void {
    for (let i = 0; i < 16; i++) {
      this.spawnCharacterParticle(list, managerId, isWin, true);
    }
  }

  /**
   * Spawns pixel-art particles anchored directly to the 480x270 focal coordinates
   * of each character's custom 1376x768 Victory and Defeat illustration.
   */
  private spawnCharacterParticle(
    list: PixParticle[],
    managerId: ManagerId,
    isWin: boolean,
    prewarm = false,
  ): void {
    const r = Math.random;
    const preLife = prewarm ? r() * 1.3 : 0;

    if (isWin) {
      if (managerId === 'justin') {
        const roll = r();
        if (roll < 0.4) {
          // Pages flying out of Justin's tossed red `1:1s` binder at (415, 130)
          list.push({
            x: 392 + r() * 44,
            y: 95 + r() * 48,
            vx: 28 + r() * 38,
            vy: -22 + r() * 42,
            gravity: 16,
            life: preLife,
            maxLife: 2.4 + r() * 0.7,
            kind: 'calendar_page',
            color: '#f8fafc',
            color2: '#ef4444',
            phase: r() * 6.28,
            size: 10,
          });
        } else if (roll < 0.68) {
          // Burning calendar embers trailing off the tossed `1:1s` binder
          list.push({
            x: 385 + r() * 62,
            y: 96 + r() * 64,
            vx: 22 + r() * 45,
            vy: -24 + r() * 32,
            gravity: -5,
            life: preLife,
            maxLife: 1.6 + r() * 0.7,
            kind: 'ember',
            color: r() < 0.5 ? '#fde047' : '#fb923c',
            phase: r() * 6.28,
            size: 3,
          });
        } else if (roll < 0.86) {
          // Hot coffee steam rising directly from Justin's white mug at (337, 152)
          list.push({
            x: 333 + r() * 9,
            y: 142 + r() * 8,
            vx: -6 + r() * 12,
            vy: -20 - r() * 12,
            gravity: -3,
            life: preLife * 0.6,
            maxLife: 1.75,
            kind: 'steam',
            color: 'rgba(241, 245, 249, 0.78)',
            phase: r() * 6.28,
            size: 4,
          });
        } else {
          // Green IC terminal chips rising from his glowing RGB keyboard at (358, 176)
          const chips = ['0 REPORTS', 'git push', '+$TC IC'];
          list.push({
            x: 318 + r() * 75,
            y: 168 + r() * 22,
            vx: -8 + r() * 16,
            vy: -26 - r() * 12,
            gravity: 0,
            life: preLife,
            maxLife: 2.3,
            kind: 'code_chip',
            label: chips[Math.floor(r() * chips.length)],
            color: '#2dd4bf',
            phase: r() * 6.28,
            size: 1,
          });
        }
      } else if (managerId === 'brian') {
        const roll = r();
        if (roll < 0.46) {
          // Swirling green dollar bills in the twilight sky between ship & chopper (130..235, 42..150)
          list.push({
            x: 132 + r() * 105,
            y: 38 + r() * 95,
            vx: -26 + r() * 44,
            vy: 18 + r() * 24,
            gravity: 5,
            life: preLife,
            maxLife: 2.8,
            kind: 'dollar',
            color: '#4ade80',
            color2: '#166534',
            phase: r() * 6.28,
            size: 9,
          });
        } else if (roll < 0.84) {
          // Viral thread engagement pills rising from Brian's selfie phone at (238, 132)
          const metrics = ['🧵 14/14', '♥ 42.8K', '🔁 9.4K', '+HYPE'];
          list.push({
            x: 195 + r() * 82,
            y: 118 + r() * 34,
            vx: -14 + r() * 28,
            vy: -30 - r() * 14,
            gravity: 0,
            life: preLife,
            maxLife: 2.3,
            kind: 'metric_chip',
            label: metrics[Math.floor(r() * metrics.length)],
            color: '#60a5fa',
            color2: '#fde047',
            phase: r() * 6.28,
            size: 1,
          });
        } else {
          list.push({
            x: 224 + r() * 34,
            y: 112 + r() * 30,
            vx: 0,
            vy: -6,
            gravity: 0,
            life: preLife * 0.5,
            maxLife: 1.1,
            kind: 'flash_star',
            color: '#fef9c3',
            phase: r() * 6.28,
            size: 6,
          });
        }
      } else if (managerId === 'michael') {
        const roll = r();
        if (roll < 0.5) {
          // Cascading $100 bills & gold confetti trailing behind the chopper tail (18..195, 65..185)
          list.push({
            x: 25 + r() * 175,
            y: 55 + r() * 95,
            vx: -34 + r() * 28,
            vy: 24 + r() * 28,
            gravity: 10,
            life: preLife,
            maxLife: 2.6,
            kind: r() < 0.65 ? 'dollar' : 'confetti',
            color: r() < 0.5 ? '#fde047' : '#4ade80',
            color2: '#14532d',
            phase: r() * 6.28,
            size: 10,
          });
        } else if (roll < 0.82) {
          // Golden gleams & 10x sparks radiating off Michael's raised `$TC` briefcase at (356, 62)
          list.push({
            x: 332 + r() * 48,
            y: 42 + r() * 42,
            vx: -48 + r() * 96,
            vy: -42 + r() * 68,
            gravity: 18,
            life: preLife * 0.5,
            maxLife: 1.3,
            kind: r() < 0.45 ? 'gleam' : 'rocket_spark',
            color: r() < 0.6 ? '#fde047' : '#fb923c',
            phase: r() * 6.28,
            size: 5,
          });
        } else {
          const tags = ['10X SVP 🚀', 'TOP BID!', '+$TC MAX'];
          list.push({
            x: 255 + r() * 130,
            y: 120 + r() * 55,
            vx: -6 + r() * 12,
            vy: -34 - r() * 12,
            gravity: 0,
            life: preLife,
            maxLife: 2.1,
            kind: 'metric_chip',
            label: tags[Math.floor(r() * tags.length)],
            color: '#f59e0b',
            color2: '#fef08a',
            phase: r() * 6.28,
            size: 1,
          });
        }
      } else {
        // TRAVIS WIN: Steam from raised steel thermos (347, 86), gleam on wrench (284, 104), & $TC papers
        const roll = r();
        if (roll < 0.46) {
          list.push({
            x: 342 + r() * 10,
            y: 76 + r() * 10,
            vx: -6 + r() * 14,
            vy: -20 - r() * 12,
            gravity: -3,
            life: preLife * 0.6,
            maxLife: 2.0,
            kind: 'steam',
            color: 'rgba(248, 250, 252, 0.82)',
            phase: r() * 6.28,
            size: 4,
          });
        } else if (roll < 0.76) {
          // Gleam on Travis's shouldered pipe wrench & fluttering golden `$TC` papers
          const onWrench = r() < 0.5;
          list.push({
            x: onWrench ? 276 + r() * 18 : 375 + r() * 58,
            y: onWrench ? 96 + r() * 16 : 112 + r() * 52,
            vx: 0,
            vy: -4,
            gravity: 0,
            life: preLife * 0.5,
            maxLife: 1.35,
            kind: 'gleam',
            color: '#fde047',
            phase: r() * 6.28,
            size: 5,
          });
        } else {
          const stamps = ['DRY BOOTS ✓', '0 PAGERDUTY', '🛠 VERIFIED'];
          list.push({
            x: 245 + r() * 135,
            y: 175 + r() * 35,
            vx: -5 + r() * 10,
            vy: -24 - r() * 10,
            gravity: 0,
            life: preLife,
            maxLife: 2.5,
            kind: 'code_chip',
            label: stamps[Math.floor(r() * stamps.length)],
            color: '#a78bfa',
            phase: r() * 6.28,
            size: 1,
          });
        }
      }
      return;
    }

    // ==================== DEFEAT PARTICLES CALIBRATED TO SINKING SHIP BOW ====================
    // Churning hull sea-spray at the sinking waterline (105..268, 178..216)
    if (r() < 0.25) {
      list.push({
        x: 105 + r() * 163,
        y: 178 + r() * 36,
        vx: -28 + r() * 56,
        vy: -32 - r() * 24,
        gravity: 95,
        life: preLife * 0.5,
        maxLife: 1.2,
        kind: 'sea_spray',
        color: '#e0f2fe',
        phase: r() * 6.28,
        size: 3,
      });
      return;
    }

    if (managerId === 'justin') {
      // Justin & his red-alert laptop on the bow at (232..285, 24..72)
      if (r() < 0.58) {
        const alerts = ['SEV-1 #47', 'DB 4/4!', 'Q4 SYNC', 'PAGER!'];
        list.push({
          x: 195 + r() * 105,
          y: 28 + r() * 56,
          vx: -10 + r() * 20,
          vy: -16 - r() * 12,
          gravity: 0,
          life: preLife,
          maxLife: 1.95,
          kind: 'pager_popup',
          label: alerts[Math.floor(r() * alerts.length)],
          color: '#ef4444',
          color2: '#fecaca',
          phase: r() * 6.28,
          size: 1,
        });
      } else {
        list.push({
          x: 235 + r() * 48,
          y: 30 + r() * 32,
          vx: -20 + r() * 40,
          vy: -14 + r() * 16,
          gravity: 72,
          life: preLife * 0.5,
          maxLife: 1.1,
          kind: 'sweat',
          color: '#7dd3fc',
          phase: r() * 6.28,
          size: 3,
        });
      }
    } else if (managerId === 'brian') {
      if (r() < 0.56) {
        // Sparks snapping directly off the broken neon `AI` sign at (165..188, 28..64)
        list.push({
          x: 164 + r() * 24,
          y: 28 + r() * 34,
          vx: -44 + r() * 88,
          vy: -34 + r() * 44,
          gravity: 88,
          life: preLife * 0.5,
          maxLife: 1.15,
          kind: 'spark',
          color: r() < 0.5 ? '#22d3ee' : '#f472b6',
          phase: r() * 6.28,
          size: 3,
        });
      } else {
        // `0 BARS` / `POST FAILED` bubbles rising from Brian's raised phone at (272, 22)
        const sigs = ['📵 0 BARS', 'POST FAILED', 'OFFLINE!'];
        list.push({
          x: 236 + r() * 64,
          y: 22 + r() * 42,
          vx: -8 + r() * 16,
          vy: -18 - r() * 10,
          gravity: 0,
          life: preLife,
          maxLife: 2.1,
          kind: 'signal_chip',
          label: sigs[Math.floor(r() * sigs.length)],
          color: '#fb7185',
          phase: r() * 6.28,
          size: 1,
        });
      }
    } else if (managerId === 'michael') {
      const roll = r();
      if (roll < 0.46) {
        // Dark smoke rising from short-circuiting `AI` server rack (185, 84) & glowing tubes (280, 62)
        const onTubes = r() < 0.5;
        list.push({
          x: onTubes ? 270 + r() * 22 : 176 + r() * 26,
          y: onTubes ? 48 + r() * 22 : 68 + r() * 26,
          vx: -12 + r() * 24,
          vy: -24 - r() * 16,
          gravity: -5,
          life: preLife,
          maxLife: 1.9,
          kind: 'smoke',
          color: r() < 0.38 ? '#fb923c' : 'rgba(88, 28, 135, 0.78)',
          phase: r() * 6.28,
          size: 6,
        });
      } else if (roll < 0.78) {
        // Electric cyan/gold wrapper sparks bursting off bow tubes at (278, 64)
        list.push({
          x: 266 + r() * 28,
          y: 52 + r() * 24,
          vx: -52 + r() * 104,
          vy: -46 + r() * 42,
          gravity: 92,
          life: preLife * 0.5,
          maxLife: 1.1,
          kind: 'rocket_spark',
          color: r() < 0.55 ? '#22d3ee' : '#fde047',
          phase: r() * 6.28,
          size: 3,
        });
      } else {
        const locks = ['🔒 LOCKED!', 'RE-ORG 404', 'BAG HOLDER'];
        list.push({
          x: 205 + r() * 75,
          y: 26 + r() * 38,
          vx: 0,
          vy: -16,
          gravity: 0,
          life: preLife,
          maxLife: 1.95,
          kind: 'lock_chip',
          label: locks[Math.floor(r() * locks.length)],
          color: '#c084fc',
          phase: r() * 6.28,
          size: 1,
        });
      }
    } else {
      // TRAVIS DEFEAT: Burst brass pipe gushing water at (200, 104) & peeling rainbow AI sticker at (220, 114)
      if (r() < 0.7) {
        list.push({
          x: 194 + r() * 20,
          y: 98 + r() * 18,
          vx: -34 + r() * 52,
          vy: -58 - r() * 42,
          gravity: 138,
          life: preLife * 0.4,
          maxLife: 1.3,
          kind: 'geyser_drop',
          color: r() < 0.5 ? '#38bdf8' : '#e0f2fe',
          phase: r() * 6.28,
          size: 3,
        });
      } else {
        list.push({
          x: 212 + r() * 20,
          y: 102 + r() * 22,
          vx: 24 + r() * 28,
          vy: -18 + r() * 24,
          gravity: 14,
          life: preLife,
          maxLife: 2.3,
          kind: 'rainbow_sticker',
          label: 'AI',
          color: '#f472b6',
          color2: '#38bdf8',
          phase: r() * 6.28,
          size: 9,
        });
      }
    }
  }

  private stepAndDrawScene(
    canvas: HTMLCanvasElement,
    particles: PixParticle[],
    managerId: ManagerId,
    isWin: boolean,
    dt: number,
    elapsed: number,
    spawnAccum: number,
    pulseTimer: number,
    flashAlpha: number,
  ): { spawnAccum: number; pulseTimer: number; flashAlpha: number } {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { spawnAccum, pulseTimer, flashAlpha };

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

    // 1. Character-Specific Lighting & Rotor / Flash / Siren Pass
    if (isWin) {
      // Animated helicopter main-rotor blur
      const rotorPhase = Math.floor(elapsed * 24) % 2;
      ctx.fillStyle = rotorPhase === 0 ? 'rgba(248, 250, 252, 0.34)' : 'rgba(253, 224, 71, 0.22)';
      const rotorCx = managerId === 'brian' ? 355 : managerId === 'justin' ? 375 : 295;
      const bladeW = rotorPhase === 0 ? 250 : 165;
      ctx.fillRect(Math.round(rotorCx - bladeW / 2), 12, bladeW, 3);

      if (managerId === 'brian') {
        // Periodic camera selfie flash directly on Brian's raised phone at (238, 128)!
        pulseTimer += dt;
        if (pulseTimer >= 2.25) {
          pulseTimer = 0;
          flashAlpha = 0.75;
        }
        if (flashAlpha > 0) {
          ctx.fillStyle = `rgba(254, 249, 195, ${(flashAlpha * 0.4).toFixed(3)})`;
          ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
          const cx = 238;
          const cy = 128;
          const arm = Math.round(28 * flashAlpha);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(cx - arm, cy - 1, arm * 2, 3);
          ctx.fillRect(cx - 1, cy - arm, 3, arm * 2);
          flashAlpha = Math.max(0, flashAlpha - dt * 2.4);
        }
      } else if (managerId === 'michael') {
        // Expanding golden 10x shockwave centered on Michael's hoisted `$TC` briefcase at (356, 62)!
        const ringProg = (elapsed * 0.8) % 1;
        const rPx = Math.round(14 + ringProg * 74);
        ctx.strokeStyle = `rgba(253, 224, 71, ${(1 - ringProg) * 0.5})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(356 - rPx, 62 - Math.round(rPx * 0.62), rPx * 2, Math.round(rPx * 1.24));
      }
    } else {
      // DEFEAT: Emergency red beacon pulse + animated pixel ocean wave crests
      const sirenSweep = (Math.sin(elapsed * 4.4) + 1) * 0.5;
      if (managerId === 'justin' || sirenSweep > 0.62) {
        ctx.fillStyle = `rgba(239, 68, 68, ${(0.05 + sirenSweep * 0.1).toFixed(3)})`;
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      for (let wx = 8; wx < LOGICAL_W; wx += 18) {
        const waveY = 242 + Math.round(Math.sin(elapsed * 3.5 + wx * 0.09) * 4);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.42)';
        ctx.fillRect(wx, waveY, 10, 2);
      }
    }

    // 2. Spawn Character-Specific Pixel Particles
    const rate = isWin
      ? managerId === 'michael'
        ? 0.085
        : 0.125
      : managerId === 'travis'
        ? 0.07
        : 0.135;
    spawnAccum += dt;
    while (spawnAccum >= rate) {
      spawnAccum -= rate;
      if (particles.length < 48) {
        this.spawnCharacterParticle(particles, managerId, isWin, false);
      }
    }

    // 3. Step & Draw Quantized Pixel Particles
    ctx.font = 'bold 8px "JetBrains Mono", monospace';
    ctx.textBaseline = 'top';

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }

      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const t = p.life / p.maxLife;
      const alpha = t < 0.15 ? t / 0.15 : t > 0.78 ? (1 - t) / 0.22 : 1;
      const px = Math.round(p.x);
      const py = Math.round(p.y);

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

      switch (p.kind) {
        case 'calendar_page': {
          const swayX = px + Math.round(Math.sin(elapsed * 6 + p.phase) * 4);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(swayX - 1, py - 1, 14, 11);
          ctx.fillStyle = p.color;
          ctx.fillRect(swayX, py, 12, 9);
          ctx.fillStyle = p.color2 ?? '#ef4444';
          ctx.fillRect(swayX, py, 12, 2);
          if (t > 0.4) {
            ctx.fillStyle = '#f97316';
            ctx.fillRect(swayX + 8, py + 6, 4, 3);
          }
          break;
        }
        case 'dollar': {
          const flipW = Math.max(4, Math.round(Math.abs(Math.cos(elapsed * 5 + p.phase)) * 12));
          const sx = px + Math.round(Math.sin(elapsed * 3.5 + p.phase) * 5);
          ctx.fillStyle = '#052e16';
          ctx.fillRect(sx - 1, py - 1, flipW + 2, 8);
          ctx.fillStyle = p.color;
          ctx.fillRect(sx, py, flipW, 6);
          if (flipW >= 8) {
            ctx.fillStyle = p.color2 ?? '#14532d';
            ctx.fillRect(sx + Math.floor(flipW / 2) - 1, py + 1, 2, 4);
          }
          break;
        }
        case 'confetti': {
          ctx.fillStyle = p.color;
          ctx.fillRect(px, py, 4, 3);
          break;
        }
        case 'ember':
        case 'rocket_spark':
        case 'spark': {
          ctx.fillStyle = p.color;
          ctx.fillRect(px, py, p.size, p.size);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px + 1, py + 1, 1, 1);
          break;
        }
        case 'steam': {
          const driftX = px + Math.round(Math.sin(elapsed * 3 + p.phase) * 3);
          const sz = Math.round(p.size + t * 4);
          ctx.fillStyle = p.color;
          ctx.fillRect(driftX, py, sz, sz);
          break;
        }
        case 'smoke': {
          const sz = Math.round(p.size + t * 6);
          ctx.fillStyle = p.color;
          ctx.fillRect(px, py, sz, sz);
          break;
        }
        case 'sweat':
        case 'geyser_drop':
        case 'sea_spray': {
          ctx.fillStyle = p.color;
          ctx.fillRect(px, py, p.size, p.size + 1);
          break;
        }
        case 'flash_star':
        case 'gleam': {
          const arm = Math.round((1 - Math.abs(t - 0.5) * 2) * p.size) + 2;
          ctx.fillStyle = p.color;
          ctx.fillRect(px - arm, py, arm * 2 + 1, 2);
          ctx.fillRect(px, py - arm, 2, arm * 2 + 1);
          break;
        }
        case 'rainbow_sticker': {
          const rx = px + Math.round(Math.sin(elapsed * 5 + p.phase) * 4);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(rx - 1, py - 1, 14, 11);
          ctx.fillStyle = '#f472b6';
          ctx.fillRect(rx, py, 4, 9);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(rx + 4, py, 4, 9);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(rx + 8, py, 4, 9);
          break;
        }
        case 'code_chip':
        case 'metric_chip':
        case 'pager_popup':
        case 'signal_chip':
        case 'lock_chip': {
          const txt = p.label ?? '';
          const jitterX =
            p.kind === 'pager_popup' || p.kind === 'lock_chip'
              ? Math.round(Math.sin(elapsed * 28 + p.phase) * 2)
              : 0;
          const bx = Math.max(4, Math.min(LOGICAL_W - 68, px + jitterX));
          const bw = txt.length * 5 + 8;
          ctx.fillStyle =
            p.kind === 'pager_popup' ? 'rgba(69, 10, 10, 0.92)' : 'rgba(9, 14, 28, 0.88)';
          ctx.fillRect(bx, py, bw, 12);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, py + 0.5, bw - 1, 11);
          ctx.fillStyle = p.color2 ?? '#f8fafc';
          ctx.fillText(txt, bx + 4, py + 2);
          break;
        }
      }

      ctx.restore();
    }

    return { spawnAccum, pulseTimer, flashAlpha };
  }
}
