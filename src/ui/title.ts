import './title.css';
import { PROFILES } from '../content/lines';
import { TEMPERAMENTS } from '../core/rivals';
import { CREW_SIZES, MANAGER_IDS, type CrewSize, type ManagerId } from '../core/rules';
import { music } from './music';
import { waveWipe } from './wipe';
import { isMuted, sfx, titleAudio, toggleMute } from './sound';
import { sfx as ambience } from './SoundFX';
import { FRAME_H, TitleSplashAnimator, titleFrame } from './TitleSplashAnimator';
import { CREW_KEY, savedCrewSize } from './prefs';
import { safeStorage } from './safeStorage';
import { prefetchRoomBackgrounds } from './roomDioramas';

export { savedCrewSize };

const PICK_KEY = 'ss_pfl_manager';
const CREW_WORDS: Record<CrewSize, string> = { 4: 'You + three rivals, drawn at random', 6: 'You + five rivals, drawn at random', 8: 'The other seven play against you' };
/** Size of the menu on the 1600 x 900 design frame, relative to its natural CSS size. */
const MENU_ZOOM = 1.26;

/** True once the visitor has clicked or pressed a key, which is when browsers allow sound. */
const soundAllowed = (): boolean => navigator.userActivation?.hasBeenActive ?? true;

const TICKER = [
  '📋 RELEASE NOTES: Large Leakage Model v1.0. Known issues: water.',
  '⚓ HULL TELEMETRY: Three hull points and she is gone. The “Powered by AI” sign remains 100% dry!',
  '🤖 #vibe-coding: “It held in the demo.”',
  '🗳 #incident-room: Majority rules. The losing side gets nothing. Ties go to Engineer.',
  '🧠 MODEL CARD: Trained on nine rooms. Generalises poorly to icebergs.',
  '🪟 CONTEXT WINDOW: Every vibe-coded leak goes back in the deck. The model never forgets.',
  '📈 HAZARD PAY: Every real burst raises pay 30%. Finance calls this “alignment”.',
  '🫠 #hullucinations: “The hull is fine,” says the model. Confidently.',
  '🔧 #real-engineering: Under half the bonus, lasts forever, nobody claps.',
  '🌊 #errors: Buffer overflow in the Data Pipeline. Literally.',
  '📉 #ml-ops: Gradient descent in progress. Mostly descent.',
  '📦 #agile: Migrated to waterfall. Not by choice.',
  '💸 BILLING: Vibe pays $100K now. The invoice arrives as a burst.',
  '📟 #on-call: A vibe-coded leak can never be engineered later. Ask Travis.',
  '🚁 FLIGHT OPS: One chopper a voyage, after the first burst. It flies once. Unbanked pay stays with the ship.',
  '📏 SIZING: Leaks are small, medium or large, revealed on the flip. Large ones take two hull points.',
  '💼 RECRUITING: Later voyages pay double. The last team’s vibe code is included at no charge.',
];

/** The animated title: the live ship scene with the logo, roster and start button over it. */
export class TitleScreen {
  private rootEl: HTMLElement;
  private animator: TitleSplashAnimator;
  private selectedId: ManagerId;
  private crewSize: CrewSize = savedCrewSize();
  private artOnly = false;
  private launching = false;
  private intro = false;
  private craneIntro = false;
  private introTimers: number[] = [];
  private onKeyBound: (e: KeyboardEvent) => void;
  private onResizeBound: () => void;

  constructor(
    parent: HTMLElement,
    private onStart: (id: ManagerId, crewSize: CrewSize) => void,
    private recordLine: () => string,
    private onTutorial: (id: ManagerId) => void = () => undefined,
    private onReplayIntro: () => void = () => undefined,
  ) {
    const saved = safeStorage.getItem(PICK_KEY) as ManagerId | null;
    this.selectedId = saved && MANAGER_IDS.includes(saved) ? saved : 'justin';
    this.animator = new TitleSplashAnimator(
      (id) => this.select(id),
      (hovered) => {
        this.rootEl.querySelectorAll<HTMLElement>('[data-portrait]').forEach((el) => {
          el.classList.toggle('deck-hover', Boolean(hovered && el.dataset.portrait === hovered));
        });
      },
    );
    this.rootEl = document.createElement('section');
    this.rootEl.className = 'ts-overlay hidden';
    this.rootEl.setAttribute('aria-label', 'Title screen');
    parent.appendChild(this.rootEl);
    this.onKeyBound = (e) => this.onKey(e);
    this.onResizeBound = () => this.visible && this.applyFrame();
    window.addEventListener('keydown', this.onKeyBound, true);
    window.addEventListener('resize', this.onResizeBound);
  }

  /** Politely begin fetching and time-slicing title deck art ahead of Cold Open handoff. */
  warm(): void {
    this.animator.warm();
  }

  dispose(): void {
    this.hide();
    window.removeEventListener('keydown', this.onKeyBound, true);
    window.removeEventListener('resize', this.onResizeBound);
    this.animator.dispose();
    this.rootEl.remove();
  }

  get visible(): boolean {
    return !this.rootEl.classList.contains('hidden');
  }

  private clearIntroTimers(): void {
    while (this.introTimers.length) window.clearTimeout(this.introTimers.pop());
  }

  show(opts?: { fromColdOpen?: boolean }): void {
    this.clearIntroTimers();
    this.artOnly = false;
    this.launching = false;
    this.rootEl.classList.remove('hidden', 'launching-dive', 'intro', 'crane-intro');

    const fromColdOpen = Boolean(opts?.fromColdOpen);
    this.intro = !fromColdOpen;
    this.craneIntro = fromColdOpen;
    const clangDelay = fromColdOpen ? 1920 : 1250;
    const clearDelay = fromColdOpen ? 3100 : 2700;

    this.introTimers.push(window.setTimeout(() => this.visible && soundAllowed() && sfx.clang(), clangDelay));
    this.introTimers.push(
      window.setTimeout(() => {
        this.intro = false;
        this.craneIntro = false;
        this.rootEl.classList.remove('intro', 'crane-intro');
      }, clearDelay),
    );
    ambience.muted = isMuted();
    ambience.startTitleAmbience();
    music.play('title');
    if (soundAllowed()) titleAudio.start();
    else {
      // Browsers hold sound back until the first click or key press.
      const begin = () => this.visible && !this.launching && titleAudio.start();
      window.addEventListener('pointerdown', begin, { once: true });
      window.addEventListener('keydown', begin, { once: true });
    }
    // Thunder follows each lightning strike after a beat, as it would from a distance.
    this.animator.onLightning = () => window.setTimeout(() => titleAudio.thunder(), 900);
    this.render();
    if (fromColdOpen) this.animator.playChopperCraneIn(2.35);
  }

  hide(): void {
    this.clearIntroTimers();
    ambience.stopTitleAmbience();
    titleAudio.stop();
    this.animator.stop();
    this.launching = false;
    this.intro = false;
    this.craneIntro = false;
    this.rootEl.classList.add('hidden');
    this.rootEl.classList.remove('launching-dive', 'intro', 'crane-intro');
    this.rootEl.innerHTML = '';
  }

  private select(id: ManagerId): void {
    sfx.click();
    titleAudio.start();
    if (id === this.selectedId) return this.animator.triggerCharacterBark(id);
    this.selectedId = id;
    safeStorage.setItem(PICK_KEY, id);
    if (!this.patchSelectionInPlace()) this.render();
  }

  private setCrewSize(n: CrewSize): void {
    sfx.click();
    if (n === this.crewSize) return;
    this.crewSize = n;
    safeStorage.setItem(CREW_KEY, String(n));
    if (!this.patchCrewSizeInPlace()) this.render();
  }

  /** Update active portrait tile, CTA label, and deck focus without resetting the live ticker or canvas. */
  private patchSelectionInPlace(): boolean {
    if (this.artOnly) return false;
    const panel = this.rootEl.querySelector<HTMLElement>('.ts-hero-panel');
    const wrap = this.rootEl.querySelector<HTMLElement>('#ts-live-bg-wrap');
    if (!panel || !wrap) return false;
    panel.querySelectorAll<HTMLElement>('[data-portrait]').forEach((tile) => {
      const on = tile.dataset.portrait === this.selectedId;
      tile.classList.toggle('active', on);
      const sub = tile.querySelector<HTMLElement>('.ts-pt-sub');
      if (sub) sub.textContent = on ? '✓ Selected' : 'Select';
      const imgWrap = tile.querySelector<HTMLElement>('.ts-pt-img-wrap');
      const badge = imgWrap?.querySelector<HTMLElement>('.ts-pt-badge');
      if (on && imgWrap && !badge) {
        const span = document.createElement('span');
        span.className = 'ts-pt-badge';
        span.textContent = '✓';
        imgWrap.appendChild(span);
      } else if (!on && badge) {
        badge.remove();
      }
    });
    const ctaTitle = panel.querySelector<HTMLElement>('#ts-btn-launch .ts-cta-txt b');
    if (ctaTitle) ctaTitle.textContent = `START VOYAGE AS ${PROFILES[this.selectedId].name.toUpperCase()}`;
    this.animator.mount(wrap, {
      selectedId: this.selectedId,
      inspectArtOnly: false,
      dimmedPanelMode: false,
    });
    return true;
  }

  /** Update player-count radio buttons and hint copy in place without rebuilding Title DOM. */
  private patchCrewSizeInPlace(): boolean {
    if (this.artOnly) return false;
    const panel = this.rootEl.querySelector<HTMLElement>('.ts-hero-panel');
    if (!panel) return false;
    const hint = panel.querySelector<HTMLElement>('.ts-roster-hint');
    if (hint) hint.textContent = CREW_WORDS[this.crewSize];
    panel.querySelectorAll<HTMLElement>('[data-crew]').forEach((btn) => {
      const on = Number(btn.dataset.crew) === this.crewSize;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-checked', String(on));
    });
    return true;
  }

  private launch(): void {
    if (this.launching) return;
    this.launching = true;
    // Prefetch & decode the 9 room diorama backgrounds during the 1.6s wave wipe so Voyage 1 paints instantly.
    prefetchRoomBackgrounds();
    ambience.stopTitleAmbience();
    titleAudio.stop();
    const go = () => {
      const id = this.selectedId;
      this.hide();
      this.onStart(id, this.crewSize);
    };
    // A wave rolls up over the screen; the game is swapped in while everything is under water.
    waveWipe(go, 'VOYAGE 1 OF 5', 'A fresh hull. For now.');
    if (!this.artOnly) {
      ambience.playShipHornLaunch();
      this.rootEl.classList.add('launching-dive');
      this.animator.playLaunchDive(() => undefined);
    }
  }

  /** Leave for the tutorial. The title's music carries on underneath it. */
  private openTutorial(): void {
    if (this.launching) return;
    this.launching = true;
    sfx.click();
    ambience.stopTitleAmbience();
    titleAudio.stop();
    waveWipe(() => {
      const id = this.selectedId;
      this.hide();
      this.onTutorial(id);
    });
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.visible || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const stop = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (this.artOnly) {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        stop();
        this.artOnly = false;
        this.render();
      }
      return;
    }
    if (e.key.toLowerCase() === 'm') {
      stop();
      return this.toggleSound();
    }
  }

  private toggleSound(): void {
    ambience.muted = toggleMute();
    if (ambience.muted) {
      ambience.stopTitleAmbience(true);
      titleAudio.stop();
    } else {
      ambience.startTitleAmbience();
      titleAudio.start();
    }
    music.refresh();
    const btn = this.rootEl.querySelector<HTMLElement>('#ts-btn-mute');
    if (btn) {
      btn.classList.toggle('muted', ambience.muted);
      btn.textContent = ambience.muted ? '🔇 Muted' : '🔊 Audio';
    } else {
      this.render();
    }
  }

  private ctaHtml(id: string, sub: string): string {
    return `<button class="ts-cta ts-cta-primary" id="${id}">
      <span class="ts-cta-ico">🚁</span>
      <div class="ts-cta-txt">
        <b>START VOYAGE AS ${PROFILES[this.selectedId].name.toUpperCase()}</b>
        <span>${sub}</span>
      </div>
    </button>`;
  }

  private render(): void {
    let stage = '';

    if (this.artOnly) {
      stage = `<div class="ts-art-showcase-bar" id="ts-exit-art">
        <span>🖼 <b>LIVE SCENE</b> — Click managers on deck to hear them • Click the sea or <kbd>ESC</kbd> to return</span>
        <button class="ts-pill-btn">✕ Back</button>
      </div>`;
    } else {
      const portraits = MANAGER_IDS.map((id) => {
        const p = PROFILES[id];
        const on = id === this.selectedId;
        return `<button class="ts-portrait-tile ${on ? 'active' : ''}" data-portrait="${id}"
            title="Play as ${p.name}" style="--mgr-col:${p.color}">
          <div class="ts-pt-img-wrap"><img decoding="async" src="${p.portrait}" alt="${p.name}" />${on ? '<span class="ts-pt-badge">✓</span>' : ''}</div>
          <b class="ts-pt-name">${p.name}</b>
          <span class="ts-pt-tag">${TEMPERAMENTS[id].title}</span>
          <span class="ts-pt-sub">${on ? '✓ Selected' : 'Select'}</span>
        </button>`;
      }).join('');
      stage = `<div class="ts-splash-layout"><div class="ts-hero-panel">
        <div class="ts-logo-lockup">
          <span class="ts-rivet tl"></span><span class="ts-rivet tr"></span><span class="ts-rivet bl"></span><span class="ts-rivet br"></span>
          <div class="ts-logo-top-row">
            <span class="ts-logo-brass">★ VIBE, ENGINEER, RESIGN ★</span>
            <span class="ts-inclinometer" title="The model insists the hull is fine"><span class="ts-inc-needle">⚠</span> HULLUCINATING</span>
          </div>
          <h1 class="ts-logo-main" aria-label="Large Leakage Model"><span class="ts-ini">L</span>ARGE <span class="ts-ini">L</span>EAKAGE <span class="ts-ini">M</span>ODEL</h1>
          <div class="ts-logo-sub"><span class="ts-sub-line"></span><span>NOW SHIPPING</span><span class="ts-sub-line"></span></div>
        </div>
        <div class="ts-roster-box">
          <div class="ts-roster-head"><span>CHOOSE MANAGER</span><span class="ts-roster-hint">${CREW_WORDS[this.crewSize]}</span></div>
          <div class="ts-portrait-grid">${portraits}</div>
          <div class="ts-crew-size" role="radiogroup" aria-label="Players">
            <span class="ts-crew-label">PLAYERS</span>
            ${CREW_SIZES.map(
              (n) => `<button class="ts-crew-opt ${n === this.crewSize ? 'active' : ''}" data-crew="${n}" role="radio"
                aria-checked="${n === this.crewSize}" title="You plus ${n - 1} ${n === 8 ? '' : 'random '}rivals">${n}</button>`,
            ).join('')}
          </div>
        </div>
        <div class="ts-menu-stack">
          ${this.ctaHtml('ts-btn-launch', 'Five voyages • ten minutes • richest wins')}
          <button class="ts-cta ts-cta-tutorial" id="ts-btn-tutorial">
            <span class="ts-cta-ico">📖</span>
            <div class="ts-cta-txt"><b>TUTORIAL</b><span>Two-minute onboarding. No prompt engineering.</span></div>
          </button>
          <div class="ts-record">${this.recordLine()}</div>
        </div>
      </div></div>`;
    }

    const mode = this.artOnly ? 'mode-art' : 'mode-splash';
    this.rootEl.className = `ts-overlay ${mode}${this.launching ? ' launching-dive' : ''}${this.intro ? ' intro' : ''}${this.craneIntro ? ' crane-intro' : ''}`;
    const ticker = [...TICKER, ...TICKER]
      .map((t) => `<span class="ts-tick-item">${t}</span><span class="ts-tick-sep">◆</span>`)
      .join('');
    this.rootEl.innerHTML = `
      <div class="ts-bg-wrap" id="ts-live-bg-wrap"><div class="ts-vignette"></div></div>
      ${
        this.artOnly
          ? ''
          : `<div class="ts-top-utils">
              <button class="ts-util-pill" id="ts-btn-intro" title="Replay the opening sequence">🎬 Intro</button>
              <button class="ts-util-pill" id="ts-btn-art" title="Hide the menu and watch the scene">🖼 Live Scene</button>
              <button class="ts-util-pill ${isMuted() ? 'muted' : ''}" id="ts-btn-mute">${isMuted() ? '🔇 Muted' : '🔊 Audio'}</button>
            </div>`
      }
      <div class="ts-content-stage" id="ts-stage-interactive">${stage}</div>
      ${
        this.artOnly
          ? ''
          : `<div class="ts-ticker-bar"><div class="ts-ticker-badge"><span class="ts-live-dot" aria-hidden="true"></span>LIVE SHIP FEED</div>
              <div class="ts-ticker-marquee"><div class="ts-ticker-track">${ticker}</div></div></div>`
      }`;

    this.animator.mount(this.rootEl.querySelector<HTMLElement>('#ts-live-bg-wrap')!, {
      selectedId: this.selectedId,
      inspectArtOnly: this.artOnly,
      dimmedPanelMode: false,
    });
    this.applyFrame();
    this.bind();
  }

  /** Size and place the menu against the fixed 16:9 design frame, so it never drifts off the scene. */
  private applyFrame(): void {
    const frame = titleFrame(window.innerWidth, window.innerHeight);
    const stage = this.rootEl.querySelector<HTMLElement>('.ts-content-stage');
    const panel = this.rootEl.querySelector<HTMLElement>('.ts-hero-panel');
    this.rootEl.classList.toggle('framed', frame.fixed);
    this.rootEl.classList.toggle('stacked', frame.stacked);
    if (!stage || !panel) return;
    if (frame.stacked) {
      // A portrait monitor: the ship along the bottom, the menu centred in the sky above her and
      // sized to fill most of it (but never wider than most of the window).
      const ticker = this.rootEl.querySelector<HTMLElement>('.ts-ticker-bar');
      stage.style.paddingLeft = '';
      stage.style.paddingTop = '';
      stage.style.paddingBottom = `${Math.max(0, Math.round(FRAME_H * frame.scale - (ticker?.offsetHeight ?? 0)))}px`;
      panel.style.zoom = '1';
      const natural = panel.getBoundingClientRect();
      const sky = stage.clientHeight - parseFloat(stage.style.paddingBottom) - 40;
      const zoom = Math.min((sky * 0.92) / Math.max(1, natural.height), (window.innerWidth * 0.62) / Math.max(1, natural.width), 2.2);
      panel.style.zoom = String(Math.max(0.6, zoom));
      return;
    }
    stage.style.paddingBottom = '';
    // When a tall window crops the scene's left edge (frame.x < 0), the menu keeps to the screen's edge.
    stage.style.paddingLeft = frame.fixed ? `${Math.round(Math.max(0, frame.x) + 28 * frame.scale)}px` : '';
    // A tall window puts its spare height into sky above the frame: the menu stays centred on the
    // frame, beside the ship, not on the whole window.
    stage.style.paddingTop = frame.fixed && frame.y > 0 ? `${Math.round(frame.y + 20 * frame.scale)}px` : '';
    panel.style.zoom = frame.fixed ? String(MENU_ZOOM * frame.scale) : '';
  }

  private bind(): void {
    const on = (id: string, fn: (e: Event) => void) => this.rootEl.querySelector(`#${id}`)?.addEventListener('click', fn);
    const stageEl = this.rootEl.querySelector<HTMLElement>('#ts-stage-interactive')!;

    if (this.artOnly) {
      stageEl.addEventListener('mousemove', (e) => {
        stageEl.style.cursor = this.animator.handlePointerMove(e.clientX, e.clientY) ? 'pointer' : '';
      });
      this.rootEl.onclick = (e) => {
        if (!(e.target as HTMLElement).closest('#ts-exit-art') && this.animator.handlePointerClick(e.clientX, e.clientY)) return;
        this.artOnly = false;
        this.rootEl.onclick = null;
        this.render();
      };
      return;
    }
    this.rootEl.onclick = null;

    on('ts-btn-intro', (e) => {
      e.stopPropagation();
      sfx.click();
      this.hide();
      this.onReplayIntro();
    });
    on('ts-btn-art', (e) => {
      e.stopPropagation();
      sfx.click();
      this.artOnly = true;
      this.render();
    });
    on('ts-btn-mute', () => this.toggleSound());
    on('ts-btn-launch', () => this.launch());
    on('ts-btn-tutorial', () => this.openTutorial());
    this.rootEl.querySelectorAll<HTMLElement>('[data-crew]').forEach((el) => {
      el.addEventListener('click', () => this.setCrewSize(Number(el.dataset.crew) as CrewSize));
    });

    this.rootEl.querySelectorAll<HTMLElement>('[data-portrait]').forEach((el) => {
      el.addEventListener('mouseenter', () => this.animator.triggerCharacterBark(el.dataset.portrait as ManagerId));
      el.addEventListener('click', () => this.select(el.dataset.portrait as ManagerId));
    });

    // The animated managers on deck can be hovered and clicked directly.
    {
      stageEl.addEventListener('mousemove', (e) => {
        if ((e.target as HTMLElement).closest('.ts-hero-panel')) return void (stageEl.style.cursor = '');
        stageEl.style.cursor = this.animator.handlePointerMove(e.clientX, e.clientY) ? 'pointer' : '';
      });
      stageEl.addEventListener('click', (e) => {
        if (!(e.target as HTMLElement).closest('.ts-hero-panel')) this.animator.handlePointerClick(e.clientX, e.clientY);
      });
    }
  }
}
