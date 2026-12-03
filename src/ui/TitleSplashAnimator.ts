import { ALL_MANAGER_IDS, RIVAL_PROFILES } from '../content/satire';
import { ManagerId } from '../core/types';
import { TitleParallaxBackdrop, TitleParallaxTransform } from '../visuals/TitleParallaxBackdrop';

export interface SplashCharHitbox {
  id: ManagerId;
  x: number;
  y: number;
  w: number;
  h: number;
  footX: number;
  footY: number;
  headX: number;
  headY: number;
}

const SPLASH_BANTER_LINES: Record<ManagerId, string[]> = {
  brian: [
    '12-part AI thread LIVE!',
    '+$250K Loom demo incoming!',
    'Thrilled to announce...',
    'Humbled. Blessed. Boarding.',
    'This leak? It’s a growth story.',
    'Agree? Repost for reach!',
    'We’re not sinking, we’re pivoting!',
    'Stage Demo in 5. Wear a vest.',
    'Powered by AI. Mostly vibes.',
    'Here’s what flooding taught me:',
    'My demo has a hidden defect? Bold.',
    'Open to work. And to lifeboats.',
    'Hot take: water is just wet debt.',
    'Shipping fast! Literally a ship!',
    'Tag a founder who needs this.',
    'Hype badge? Had it since birth.',
    'Day 1 mindset. Deck 1 problems.',
  ],
  justin: [
    'Specs locked—hold that ladder!',
    'Patched prod, boarding next!',
    '3/3 Badges stamped!',
    'I never asked to manage this.',
    'Can this meeting be a hotfix?',
    'Just let me write code. Please.',
    'Fixed it right. You’re welcome.',
    'Who approved an AI patch here?',
    'I’ll take the west ladder. Again.',
    'Root cause: leadership.',
    'My calendar is underwater too.',
    'One more 1:1 and I’m swimming.',
    'Reinforced. Do not touch it.',
    'Staff IC track has a helipad?',
    'Tests pass. The hull does not.',
    'Git blame says it wasn’t me.',
    'Four boots, two actions, no time.',
  ],
  michael: [
    'Top $TC Offer takes the seat!',
    '10x leverage, baby!',
    'Counter-offer just cleared!',
    'That seat has my name on it.',
    'Your leak is now your problem.',
    'I reassigned it. To you.',
    'Nothing personal. It’s comp.',
    'Lowest $TC goes first? Cute.',
    'I don’t wade. I delegate.',
    'Bump them off the pad. Politely.',
    'My recruiter is on speed dial.',
    'Locked the ladder. Take the long way.',
    'Hostile? I prefer “decisive”.',
    'I’ll match any offer. Then beat it.',
    'Calendar hijacked. I’m up first.',
    'Stake the seat, then negotiate.',
    'Synergy is for people who stay.',
  ],
  travis: [
    'WHO PUSHED THIS TO PROD?!',
    'Keep bailing your own deck!',
    'Don’t make me lock the stairs!',
    'Back in my day we had ONE pump.',
    'Somebody run the bilge. Anybody.',
    'I’m not leaving. I built this hull.',
    'It’s always DNS. Or the sea.',
    'Deep Fix. Because someone has to.',
    'That’s not a patch, that’s tape.',
    'Page me again. I dare you.',
    'Seven of nine rooms. I can count.',
    'Uptime is a lifestyle, kid.',
    'AI demo in MY engine room?!',
    'Wading builds character.',
    'I’ve seen worse. In 2009.',
    'Reinforce it or get off my deck.',
    'The choppers can wait. Hull can’t.',
  ],
};

type CharAnimFrameKey =
  | 'idle_0'
  | 'idle_breathe'
  | 'idle_blink'
  | 'walk_pass'
  | 'walk_1'
  | 'action_0'
  | 'action_pulse';

interface CharSpriteFrameSet {
  baseBodyHeight: number;
  right: Record<CharAnimFrameKey, HTMLCanvasElement>;
  left: Record<CharAnimFrameKey, HTMLCanvasElement>;
}

interface DeckActorState {
  id: ManagerId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facingLeft: boolean;
  walking: boolean;
  walkCycle: number;
  breathTimer: number;
  blinkTimer: number;
  nextBlinkIn: number;
  actionTimer: number;
  nextActionIn: number;
  lookAtX: number | null;
  lookAtTimer: number;
  patrolWait: number;
  stationIdx: number;
  lastHitbox: SplashCharHitbox;
}

interface VaporWisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  life: number;
  maxLife: number;
  tint: 'steam' | 'funnel';
}

const CENTER_SPOTLIGHT_POS = { x: 1042, y: 486 };

const PERIMETER_STATIONS = [
  { minX: 786, maxX: 848, y: 522, defaultFaceLeft: false },
  { minX: 900, maxX: 952, y: 458, defaultFaceLeft: false },
  { minX: 1164, maxX: 1226, y: 482, defaultFaceLeft: true },
];

const EYE_COORDS: Record<
  ManagerId,
  { lx: number; lw: number; rx: number; rw: number; ey: number; lid: string; lash: string }
> = {
  justin: { lx: 43, lw: 6, rx: 55, rw: 6, ey: 33, lid: '#e6b494', lash: '#3b2114' },
  brian: { lx: 42, lw: 6, rx: 55, rw: 6, ey: 33, lid: '#c88d65', lash: '#27272a' },
  michael: { lx: 56, lw: 7, rx: 71, rw: 7, ey: 36, lid: '#c27d4f', lash: '#18181b' },
  travis: { lx: 46, lw: 6, rx: 60, rw: 6, ey: 30, lid: '#df9f78', lash: '#291811' },
};

/**
 * Studio-Polished Layered Title Screen Stage:
 * - Uncluttered composition: zero tumbling cash/square confetti blocking the ship or characters.
 * - Soft atmospheric vapor wisps on funnels & brass steam vent.
 * - Theatrical radial spotlight pool + refined dual-hairline luminous floor halo & cardinal diamond pips
 *   for character selection (zero crusty sprite double-outlines, zero blocky stairstep bars).
 */
export class TitleSplashAnimator {
  private wrapEl: HTMLElement | null = null;
  private stageCanvas: HTMLCanvasElement;

  private bgImg: HTMLImageElement;
  private bgLoaded = false;

  private heliCanvas: HTMLCanvasElement | null = null;
  private charFrames: Partial<Record<ManagerId, CharSpriteFrameSet>> = {};
  private actors: Record<ManagerId, DeckActorState>;

  private rafId: number | null = null;
  private running = false;
  private startTime = performance.now();
  private lastFrameTime = performance.now();

  private selectedId: ManagerId = 'justin';
  private hoveredId: ManagerId | null = null;
  private inspectArtOnly = false;
  private dimmedPanelMode = false;

  private spotlightCurrX = CENTER_SPOTLIGHT_POS.x;
  private spotlightCurrY = CENTER_SPOTLIGHT_POS.y;

  private launchDiveActive = false;
  private launchDiveProgress = 0;
  private launchDiveDoneCb: (() => void) | null = null;

  private wisps: VaporWisp[] = [];
  private emitAccum = 0;

  private activeBark: { id: ManagerId; text: string; timer: number; maxTimer: number } | null =
    null;
  private banterCooldown = 1.4;
  private banterTurnIdx = 0;

  private viewScale = 1;
  private viewOffsetX = 0;
  private viewOffsetY = 0;
  private parallax = new TitleParallaxBackdrop();
  private lastParallaxTr: TitleParallaxTransform = {
    shipOffsetX: 0,
    shipOffsetY: 0,
    shipRollRad: 0,
    pxBase: 0,
    pyBase: 0,
  };
  private windowPointerListener: (e: PointerEvent) => void;

  constructor(
    private onClickCharacter?: (id: ManagerId) => void,
    private onHoverCharacter?: (id: ManagerId | null) => void,
  ) {
    this.stageCanvas = document.createElement('canvas');
    this.stageCanvas.className = 'ts-stage-canvas';

    this.windowPointerListener = (e: PointerEvent) => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      this.parallax.setNormalizedPointer((e.clientX / w - 0.5) * 2, (e.clientY / h - 0.5) * 2);
    };

    this.bgImg = new Image();
    this.bgImg.src = 'assets/world/title_ship_layer.png';
    this.bgImg.onload = () => {
      this.bgLoaded = true;
    };

    this.actors = this.createInitialActors('justin');
    this.loadTransparentSpriteAssets();
  }

  private createInitialActors(selected: ManagerId): Record<ManagerId, DeckActorState> {
    const out = {} as Record<ManagerId, DeckActorState>;
    let stIdx = 0;
    ALL_MANAGER_IDS.forEach((id, idx) => {
      const isSel = id === selected;
      const st = PERIMETER_STATIONS[stIdx % PERIMETER_STATIONS.length];
      if (!isSel) stIdx++;
      const startX = isSel ? CENTER_SPOTLIGHT_POS.x : (st.minX + st.maxX) * 0.5;
      const startY = isSel ? CENTER_SPOTLIGHT_POS.y : st.y;
      out[id] = {
        id,
        x: startX,
        y: startY,
        targetX: startX,
        targetY: startY,
        facingLeft: isSel ? false : st.defaultFaceLeft,
        walking: false,
        walkCycle: idx * 0.9,
        breathTimer: idx * 1.1,
        blinkTimer: 0,
        nextBlinkIn: 1.6 + idx * 0.85,
        actionTimer: isSel ? 1.8 : 0,
        nextActionIn: 1.6 + idx * 1.4,
        lookAtX: null,
        lookAtTimer: 0,
        patrolWait: 2.0 + idx * 1.1,
        stationIdx: Math.max(0, stIdx - 1),
        lastHitbox: {
          id,
          x: startX - 48,
          y: startY - 170,
          w: 96,
          h: 174,
          footX: startX,
          footY: startY,
          headX: startX,
          headY: startY - 166,
        },
      };
    });
    return out;
  }

  private assignDeckTargets(selected: ManagerId): void {
    let stIdx = 0;
    for (const id of ALL_MANAGER_IDS) {
      const actor = this.actors[id];
      if (id === selected) {
        actor.targetX = CENTER_SPOTLIGHT_POS.x;
        actor.targetY = CENTER_SPOTLIGHT_POS.y;
        actor.actionTimer = 2.0;
      } else {
        const st = PERIMETER_STATIONS[stIdx % PERIMETER_STATIONS.length];
        actor.stationIdx = stIdx % PERIMETER_STATIONS.length;
        stIdx++;
        if (actor.x < st.minX - 10 || actor.x > st.maxX + 10 || Math.abs(actor.y - st.y) > 12) {
          actor.targetX = Math.round((st.minX + st.maxX) * 0.5);
          actor.targetY = st.y;
        }
      }
    }
  }

  private notifyRivalsToLookAt(focusId: ManagerId): void {
    const focusActor = this.actors[focusId];
    if (!focusActor) return;
    for (const id of ALL_MANAGER_IDS) {
      if (id === focusId) continue;
      this.actors[id].lookAtX = focusActor.x;
      this.actors[id].lookAtTimer = 1.4;
    }
  }

  private loadTransparentSpriteAssets(): void {
    const heliImg = new Image();
    heliImg.src = 'assets/sprites/helicopter.png';
    heliImg.onload = () => {
      this.heliCanvas = this.cleanTransparentSprite(heliImg, { cropTopPx: 20 });
    };

    for (const id of ALL_MANAGER_IDS) {
      Promise.all([
        this.loadImg(`assets/sprites/${id}_0.png`),
        this.loadImg(`assets/sprites/${id}_1.png`),
        this.loadImg(`assets/sprites/${id}_2.png`),
      ])
        .then(([img0, img1, img2]) => {
          this.charFrames[id] = this.buildCharacterFrameSet(id, img0, img1, img2);
        })
        .catch(() => {
          // Graceful no-op if asset still loading
        });
    }
  }

  private loadImg(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  private cleanTransparentSprite(
    img: HTMLImageElement,
    opts?: { cropTopPx?: number },
  ): HTMLCanvasElement {
    const cropTop = opts?.cropTopPx ?? 0;
    const w = img.naturalWidth || img.width;
    const h = Math.max(1, (img.naturalHeight || img.height) - cropTop);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, cropTop, w, h, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] < 115) {
          d[i + 3] = 0;
          continue;
        }
        const luma = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (luma > 26) {
          d[i] = Math.min(255, Math.round(255 * Math.pow(d[i] / 255, 0.93)));
          d[i + 1] = Math.min(255, Math.round(255 * Math.pow(d[i + 1] / 255, 0.93)));
          d[i + 2] = Math.min(255, Math.round(255 * Math.pow(d[i + 2] / 255, 0.93)));
        }
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return c;
  }

  private buildCharacterFrameSet(
    id: ManagerId,
    img0: HTMLImageElement,
    img1: HTMLImageElement,
    img2: HTMLImageElement,
  ): CharSpriteFrameSet {
    const idle0 = this.padTopCanvas(this.cleanTransparentSprite(img0), 6);
    const walk1 = this.padTopCanvas(this.cleanTransparentSprite(img1), 6);
    const act0 = this.padTopCanvas(this.cleanTransparentSprite(img2), 6);

    const idleBreathe = this.buildPixelWarpFrame(idle0, (x, y, w, h) => {
      if (y > h - 54) return [0, 0];
      const dy = y < h - 92 ? -2 : -1;
      const dx = y > 54 && y < 146 ? (x < w * 0.5 ? -1 : 1) : 0;
      return [dx, dy];
    });

    const idleBlink = this.buildEyeBlinkFrame(idle0, id, 6);
    const walkPass = this.buildPassingStrideFrame(idle0, walk1);

    const actionPulse = this.buildPixelWarpFrame(act0, (x, y, w, h) => {
      if (y > h - 58) return [0, 0];
      const upperSide = x > w * 0.52 || x < w * 0.25;
      const dy = upperSide && y < h * 0.58 ? -4 : -2;
      return [0, dy];
    });

    const right: Record<CharAnimFrameKey, HTMLCanvasElement> = {
      idle_0: idle0,
      idle_breathe: idleBreathe,
      idle_blink: idleBlink,
      walk_pass: walkPass,
      walk_1: walk1,
      action_0: act0,
      action_pulse: actionPulse,
    };

    const left = {} as Record<CharAnimFrameKey, HTMLCanvasElement>;
    (Object.keys(right) as CharAnimFrameKey[]).forEach((k) => {
      left[k] = this.flipCanvasHorizontal(right[k]);
    });

    return {
      baseBodyHeight: idle0.height,
      right,
      left,
    };
  }

  private padTopCanvas(src: HTMLCanvasElement, padTop: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height + padTop;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, padTop);
    return c;
  }

  private flipCanvasHorizontal(src: HTMLCanvasElement): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.translate(src.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0);
    return c;
  }

  private buildPixelWarpFrame(
    base: HTMLCanvasElement,
    dispFn: (x: number, y: number, w: number, h: number) => [number, number],
  ): HTMLCanvasElement {
    const w = base.width;
    const h = base.height;
    const sctx = base.getContext('2d', { willReadFrequently: true })!;
    const sData = sctx.getImageData(0, 0, w, h).data;

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const dctx = out.getContext('2d', { willReadFrequently: true })!;
    const dImg = dctx.createImageData(w, h);
    const dst = dImg.data;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const [dx, dy] = dispFn(x, y, w, h);
        const sx = Math.round(x - dx);
        const sy = Math.round(y - dy);
        if (sx < 0 || sx >= w || sy < 0 || sy >= h) continue;
        const si = (sy * w + sx) * 4;
        if (sData[si + 3] === 0) continue;
        const di = (y * w + x) * 4;
        dst[di] = sData[si];
        dst[di + 1] = sData[si + 1];
        dst[di + 2] = sData[si + 2];
        dst[di + 3] = 255;
      }
    }
    dctx.putImageData(dImg, 0, 0);
    return out;
  }

  private buildPassingStrideFrame(
    idle0: HTMLCanvasElement,
    walk1: HTMLCanvasElement,
  ): HTMLCanvasElement {
    const w = Math.max(idle0.width, walk1.width);
    const h = Math.max(idle0.height, walk1.height);
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    const waistY = Math.round(h * 0.52);
    ctx.drawImage(
      walk1,
      0,
      0,
      walk1.width,
      waistY,
      Math.round((w - walk1.width) * 0.5),
      -1,
      walk1.width,
      waistY,
    );
    ctx.drawImage(
      idle0,
      0,
      waistY,
      idle0.width,
      idle0.height - waistY,
      Math.round((w - idle0.width) * 0.5),
      waistY - 2,
      idle0.width,
      idle0.height - waistY,
    );
    return out;
  }

  private buildEyeBlinkFrame(
    base: HTMLCanvasElement,
    id: ManagerId,
    topPad: number,
  ): HTMLCanvasElement {
    const out = document.createElement('canvas');
    out.width = base.width;
    out.height = base.height;
    const ctx = out.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(base, 0, 0);

    const ec = EYE_COORDS[id];
    const y0 = ec.ey + topPad;
    ctx.fillStyle = ec.lid;
    ctx.fillRect(ec.lx, y0, ec.lw, 3);
    ctx.fillRect(ec.rx, y0, ec.rw, 3);
    ctx.fillStyle = ec.lash;
    ctx.fillRect(ec.lx, y0 + 3, ec.lw, 1);
    ctx.fillRect(ec.rx, y0 + 3, ec.rw, 1);
    return out;
  }

  public mount(
    container: HTMLElement,
    opts: {
      selectedId: ManagerId;
      inspectArtOnly: boolean;
      dimmedPanelMode: boolean;
    },
  ): void {
    const prevSelected = this.selectedId;
    this.wrapEl = container;
    this.selectedId = opts.selectedId;
    this.inspectArtOnly = opts.inspectArtOnly;
    this.dimmedPanelMode = opts.dimmedPanelMode;
    this.launchDiveActive = false;
    this.launchDiveProgress = 0;
    this.launchDiveDoneCb = null;

    if (this.stageCanvas.parentElement !== container) {
      container.prepend(this.stageCanvas);
    }

    this.stageCanvas.classList.toggle('dimmed', opts.dimmedPanelMode);
    this.assignDeckTargets(opts.selectedId);

    if (prevSelected !== opts.selectedId) {
      this.notifyRivalsToLookAt(opts.selectedId);
      this.triggerCharacterBark(opts.selectedId);
    }

    this.syncSize();
    this.start();
  }

  public playLaunchDive(onComplete: () => void): void {
    if (this.launchDiveActive) return;
    this.launchDiveActive = true;
    this.launchDiveProgress = 0;
    this.launchDiveDoneCb = onComplete;
  }

  private barkBags: Partial<Record<ManagerId, string[]>> = {};
  private lastBarkLine: Partial<Record<ManagerId, string>> = {};

  public triggerCharacterBark(id: ManagerId): void {
    // Draw from a shuffled bag per character so no line repeats until all have been said.
    let bag = this.barkBags[id];
    if (!bag || bag.length === 0) {
      bag = [...SPLASH_BANTER_LINES[id]];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      // Don't open a fresh bag with the line that was just on screen.
      if (bag.length > 1 && bag[bag.length - 1] === this.lastBarkLine[id]) {
        [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
      }
      this.barkBags[id] = bag;
    }
    const line = bag.pop()!;
    this.lastBarkLine[id] = line;
    this.activeBark = {
      id,
      text: line,
      timer: 0,
      maxTimer: 2.8,
    };
    this.banterCooldown = 3.6;
    if (this.actors[id]) {
      this.actors[id].actionTimer = Math.max(this.actors[id].actionTimer, 1.8);
    }
  }

  public handlePointerMove(clientX: number, clientY: number): ManagerId | null {
    if (this.dimmedPanelMode || this.launchDiveActive) {
      this.setHovered(null);
      return null;
    }
    const pt = this.clientToImageCoords(clientX, clientY);
    if (!pt) {
      this.setHovered(null);
      return null;
    }
    const sorted = Object.values(this.actors).sort((a, b) => b.y - a.y);
    for (const actor of sorted) {
      const hb = actor.lastHitbox;
      if (pt.x >= hb.x && pt.x <= hb.x + hb.w && pt.y >= hb.y && pt.y <= hb.y + hb.h) {
        this.setHovered(hb.id);
        return hb.id;
      }
    }
    this.setHovered(null);
    return null;
  }

  public handlePointerClick(clientX: number, clientY: number): boolean {
    if (this.dimmedPanelMode || this.launchDiveActive) return false;
    const hit = this.handlePointerMove(clientX, clientY);
    if (hit) {
      this.notifyRivalsToLookAt(hit);
      this.triggerCharacterBark(hit);
      if (!this.inspectArtOnly) {
        this.onClickCharacter?.(hit);
      } else {
        this.selectedId = hit;
        this.assignDeckTargets(hit);
      }
      return true;
    }
    return false;
  }

  private setHovered(id: ManagerId | null): void {
    if (this.hoveredId === id) return;
    this.hoveredId = id;
    if (id) {
      this.notifyRivalsToLookAt(id);
      this.triggerCharacterBark(id);
    }
    this.onHoverCharacter?.(id);
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    window.addEventListener('pointermove', this.windowPointerListener, { passive: true });
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;
      this.renderFrame((now - this.startTime) / 1000, dt);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public stop(): void {
    this.running = false;
    window.removeEventListener('pointermove', this.windowPointerListener);
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private clientToImageCoords(clientX: number, clientY: number): { x: number; y: number } | null {
    if (!this.wrapEl) return null;
    const rect = this.wrapEl.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    const ix =
      (lx - this.viewOffsetX) / Math.max(0.001, this.viewScale) -
      this.lastParallaxTr.shipOffsetX;
    const iy =
      (ly - this.viewOffsetY) / Math.max(0.001, this.viewScale) -
      this.lastParallaxTr.shipOffsetY;
    if (ix < 0 || ix > 1376 || iy < 0 || iy > 768) return null;
    return { x: ix, y: iy };
  }

  private syncSize(): void {
    if (!this.wrapEl) return;
    const cssW = Math.max(320, this.wrapEl.clientWidth || window.innerWidth);
    const cssH = Math.max(240, this.wrapEl.clientHeight || window.innerHeight);
    const dpr = Math.min(2.25, Math.max(1.5, window.devicePixelRatio || 1));

    const imgW = 1376;
    const imgH = 768;
    if (this.inspectArtOnly) {
      this.viewScale = Math.min(cssW / imgW, cssH / imgH);
      this.viewOffsetX = Math.round((cssW - imgW * this.viewScale) * 0.5);
      this.viewOffsetY = Math.round((cssH - imgH * this.viewScale) * 0.5);
    } else {
      this.viewScale = Math.max(cssW / imgW, cssH / imgH) * 1.045;
      this.viewOffsetX = Math.round((cssW - imgW * this.viewScale) * 0.62);
      this.viewOffsetY = Math.round((cssH - imgH * this.viewScale) * 0.5);
    }

    const fbW = Math.round(cssW * dpr);
    const fbH = Math.round(cssH * dpr);
    if (this.stageCanvas.width !== fbW || this.stageCanvas.height !== fbH) {
      this.stageCanvas.width = fbW;
      this.stageCanvas.height = fbH;
    }
    this.stageCanvas.style.width = `${cssW}px`;
    this.stageCanvas.style.height = `${cssH}px`;
  }

  private stepActorsAndVapor(dt: number): void {
    const focusId = this.hoveredId ?? this.selectedId;
    const focusActor = this.actors[focusId];
    const desiredSpotX = focusActor ? focusActor.x : CENTER_SPOTLIGHT_POS.x;
    const desiredSpotY = focusActor ? focusActor.y : CENTER_SPOTLIGHT_POS.y;
    const spotEase = Math.min(1, dt * 8.0);
    this.spotlightCurrX += (desiredSpotX - this.spotlightCurrX) * spotEase;
    this.spotlightCurrY += (desiredSpotY - this.spotlightCurrY) * spotEase;

    if (this.launchDiveActive) {
      this.launchDiveProgress = Math.min(1, this.launchDiveProgress + dt / 0.58);
      if (this.launchDiveProgress >= 1 && this.launchDiveDoneCb) {
        const cb = this.launchDiveDoneCb;
        this.launchDiveDoneCb = null;
        cb();
        return;
      }
    }

    // 1. Step all 4 autonomous Pixel Managers on the Helipad Deck
    for (const id of ALL_MANAGER_IDS) {
      const a = this.actors[id];
      const dx = a.targetX - a.x;
      const dy = a.targetY - a.y;
      const dist = Math.hypot(dx, dy);

      if (a.lookAtTimer > 0) {
        a.lookAtTimer = Math.max(0, a.lookAtTimer - dt);
        if (a.lookAtTimer <= 0) a.lookAtX = null;
      }

      if (dist > 2.5) {
        a.walking = true;
        const speed = id === this.selectedId ? 132 : 76;
        const step = Math.min(dist, speed * dt);
        a.x += (dx / dist) * step;
        a.y += (dy / dist) * step;
        if (Math.abs(dx) > 1.5) {
          a.facingLeft = dx < 0;
        }
        a.walkCycle += dt * (id === this.selectedId ? 9.5 : 7.4);
      } else {
        a.x = a.targetX;
        a.y = a.targetY;
        a.walking = false;

        if (a.lookAtX !== null && id !== focusId) {
          a.facingLeft = a.x > a.lookAtX;
        } else if (id === this.selectedId) {
          a.facingLeft = false;
        } else {
          a.patrolWait -= dt;
          if (a.patrolWait <= 0) {
            const st = PERIMETER_STATIONS[a.stationIdx % PERIMETER_STATIONS.length];
            const span = st.maxX - st.minX;
            a.targetX = Math.round(st.minX + Math.random() * span);
            a.targetY = st.y + Math.round((Math.random() - 0.5) * 8);
            a.patrolWait = 2.8 + Math.random() * 2.8;
          } else if (a.actionTimer <= 0) {
            a.facingLeft = a.x > 1090;
          }
        }
      }

      a.breathTimer += dt * 2.6;

      if (a.blinkTimer > 0) {
        a.blinkTimer = Math.max(0, a.blinkTimer - dt);
      } else {
        a.nextBlinkIn -= dt;
        if (a.nextBlinkIn <= 0) {
          a.blinkTimer = 0.14;
          a.nextBlinkIn = 2.2 + Math.random() * 2.6;
        }
      }

      if (a.actionTimer > 0) {
        a.actionTimer = Math.max(0, a.actionTimer - dt);
      } else if (!a.walking) {
        a.nextActionIn -= dt;
        if (a.nextActionIn <= 0) {
          a.actionTimer = id === this.selectedId ? 2.1 : 1.55;
          a.nextActionIn =
            id === this.selectedId ? 2.2 + Math.random() * 1.8 : 3.2 + Math.random() * 2.8;
        }
      }
    }

    // 2. Subtle, Soft Atmospheric Vapor Wisps ONLY at Brass Steam Pipe & Funnelims (Zero Deck Clutter!)
    this.emitAccum += dt;
    if (this.emitAccum >= 0.12) {
      this.emitAccum = 0;

      // Far-right brass steam vent `(1328, 312)` soft vapor wisp
      this.wisps.push({
        x: 1330,
        y: 312 + (Math.random() - 0.5) * 4,
        vx: 26 + Math.random() * 18,
        vy: -18 - Math.random() * 14,
        radius: 9 + Math.random() * 5,
        alpha: 0.28,
        life: 0,
        maxLife: 0.95,
        tint: 'steam',
      });

      // Subtle atmospheric funnel haze drifting downwind into the night sky (never blocking ship!)
      if (Math.random() < 0.65) {
        const fPick = Math.random() < 0.5 ? { x: 254, y: 364 } : { x: 344, y: 294 };
        this.wisps.push({
          x: fPick.x + (Math.random() - 0.5) * 10,
          y: fPick.y - 6,
          vx: -22 - Math.random() * 14,
          vy: -24 - Math.random() * 12,
          radius: 12 + Math.random() * 6,
          alpha: 0.2,
          life: 0,
          maxLife: 1.35,
          tint: 'funnel',
        });
      }
    }

    for (let i = this.wisps.length - 1; i >= 0; i--) {
      const w = this.wisps[i];
      w.life += dt;
      if (w.life >= w.maxLife) {
        this.wisps.splice(i, 1);
        continue;
      }
      w.radius += 11 * dt;
      w.x += w.vx * dt;
      w.y += w.vy * dt;
    }

    // 3. Rotating Deck Banter
    if (this.activeBark) {
      this.activeBark.timer += dt;
      if (this.activeBark.timer >= this.activeBark.maxTimer) {
        this.activeBark = null;
      }
    } else if (!this.dimmedPanelMode && !this.launchDiveActive) {
      this.banterCooldown -= dt;
      if (this.banterCooldown <= 0) {
        const order: ManagerId[] = [this.selectedId, 'brian', 'michael', 'travis', 'justin'];
        const pick = order[this.banterTurnIdx % order.length];
        this.banterTurnIdx++;
        this.triggerCharacterBark(pick);
      }
    }
  }

  private renderFrame(t: number, dt: number): void {
    if (!this.wrapEl || !this.bgLoaded) return;
    this.syncSize();
    this.stepActorsAndVapor(dt);
    const tr = this.parallax.stepAndComputeTransform(t, dt);
    this.lastParallaxTr = tr;

    const ctx = this.stageCanvas.getContext('2d');
    if (!ctx) return;

    const dpr =
      this.stageCanvas.width / Math.max(1, this.stageCanvas.clientWidth || window.innerWidth);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#040814';
    ctx.fillRect(0, 0, this.stageCanvas.width, this.stageCanvas.height);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.translate(this.viewOffsetX, this.viewOffsetY);
    ctx.scale(this.viewScale, this.viewScale);

    if (this.launchDiveActive && this.launchDiveProgress > 0) {
      const u = this.launchDiveProgress;
      const ease = u * u * (3 - 2 * u);
      const zoom = 1 + ease * 0.44;
      const focusX = 760;
      const focusY = 585;
      ctx.translate(focusX, focusY);
      ctx.scale(zoom, zoom);
      ctx.translate(-focusX, -focusY);
    }

    ctx.imageSmoothingEnabled = false;

    // 1. Multi-Plane Parallax Sky, Moon, Aurora, Clouds, Glaciers & Behind-Ship Ocean
    this.parallax.drawBackgroundAndBehindShipOcean(ctx, t, tr);

    // 2. Standalone Sinking Ship Layer (`title_ship_layer.png`)
    this.parallax.drawSinkingShipLayer(ctx, this.bgImg, tr);

    // 3. Ship-Locked Deck Stage
    ctx.save();
    ctx.translate(tr.shipOffsetX, tr.shipOffsetY);

    this.drawSoftVaporWisps(ctx);
    this.drawShipSirensAndNeonGlow(ctx, t);

    const heliExtraX = Math.round(tr.pxBase * 0.16);
    const heliExtraY = Math.round(tr.pyBase * 0.12);
    const hoverSinX = Math.cos(t * 1.7) * 10;
    const hoverVelX = -Math.sin(t * 1.7) * 17;
    const heliX = 1096 + Math.round(hoverSinX * 0.5) * 2 + heliExtraX;
    const heliY = 104 + Math.round(Math.sin(t * 2.7) * 4) * 2 + heliExtraY;
    const heliBankRad = Math.max(-0.038, Math.min(0.038, hoverVelX * 0.002));

    this.drawHelicopterSearchlightAndLadder(ctx, t, heliX, heliY);
    this.drawTransparentPixelManagers(ctx, t);
    this.drawTransparentPixelHelicopter(ctx, t, heliX, heliY, heliBankRad);
    this.drawSpeechBubble(ctx);

    ctx.restore();

    // 4. Hull-Contact Porthole Glow, Surge Cushions & Orbital Foreground Breakers
    this.parallax.drawHullContactAndForegroundWaves(ctx, t, tr);

    if (this.launchDiveActive && this.launchDiveProgress > 0.35) {
      const fAlpha = ((this.launchDiveProgress - 0.35) / 0.65) * 0.45;
      ctx.fillStyle = `rgba(4, 10, 24, ${fAlpha})`;
      ctx.fillRect(-120, -100, 1620, 960);
    }

    ctx.restore();
  }

  private drawSoftVaporWisps(ctx: CanvasRenderingContext2D): void {
    for (const w of this.wisps) {
      const u = w.life / w.maxLife;
      const env = Math.sin(u * Math.PI);
      const a = w.alpha * env;
      if (a <= 0.01) continue;

      const grad = ctx.createRadialGradient(w.x, w.y, 1, w.x, w.y, w.radius);
      if (w.tint === 'steam') {
        grad.addColorStop(0, `rgba(241, 245, 249, ${a})`);
        grad.addColorStop(0.55, `rgba(203, 213, 225, ${a * 0.45})`);
        grad.addColorStop(1, 'rgba(203, 213, 225, 0)');
      } else {
        grad.addColorStop(0, `rgba(148, 163, 184, ${a})`);
        grad.addColorStop(0.55, `rgba(71, 85, 105, ${a * 0.45})`);
        grad.addColorStop(1, 'rgba(30, 41, 59, 0)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(w.x - w.radius, w.y - w.radius, w.radius * 2, w.radius * 2);
    }
  }

  private drawShipSirensAndNeonGlow(ctx: CanvasRenderingContext2D, t: number): void {
    // 1. Masthead Aviation Strobe `(433, 156)`
    const mastPulse = Math.max(0, Math.sin(t * 4.6));
    if (mastPulse > 0.25) {
      const ma = (mastPulse - 0.25) / 0.75;
      const mGrad = ctx.createRadialGradient(433, 156, 1, 433, 156, 18);
      mGrad.addColorStop(0, `rgba(254, 202, 202, ${0.78 * ma})`);
      mGrad.addColorStop(0.5, `rgba(239, 68, 68, ${0.32 * ma})`);
      mGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = mGrad;
      ctx.fillRect(415, 138, 36, 36);
    }

    // 2. Rotating Red Emergency Marine Sirens
    const sirens = [
      { x: 185, y: 512, phase: 0 },
      { x: 465, y: 405, phase: 2.1 },
      { x: 722, y: 268, phase: 4.2 },
    ];
    for (const sr of sirens) {
      const pulse = Math.max(0, Math.sin(t * 6.4 + sr.phase));
      if (pulse > 0.15) {
        const grad = ctx.createRadialGradient(sr.x, sr.y, 2, sr.x, sr.y, 28);
        grad.addColorStop(0, `rgba(255, 120, 120, ${0.62 * pulse})`);
        grad.addColorStop(0.55, `rgba(239, 68, 68, ${0.24 * pulse})`);
        grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(sr.x - 28, sr.y - 28, 56, 56);
      }
    }

    // 3. Subtle Neon Atmospheric Bloom on the "AI" Sign
    const buzzFlicker = Math.sin(t * 3.1) > 0.94 && Math.floor(t * 26) % 2 === 0 ? 0.35 : 1.0;
    const aiGlow = (0.16 + 0.08 * Math.sin(t * 4.0)) * buzzFlicker;
    const aiGrad = ctx.createRadialGradient(588, 246, 6, 588, 246, 74);
    aiGrad.addColorStop(0, `rgba(103, 232, 249, ${aiGlow})`);
    aiGrad.addColorStop(0.55, `rgba(217, 70, 239, ${aiGlow * 0.55})`);
    aiGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = aiGrad;
    ctx.fillRect(514, 172, 148, 148);
  }

  private drawHelicopterSearchlightAndLadder(
    ctx: CanvasRenderingContext2D,
    t: number,
    heliX: number,
    heliY: number,
  ): void {
    const targetX = this.spotlightCurrX;
    const targetY = this.spotlightCurrY;
    const beamTopX = heliX - 58;
    const beamTopY = heliY + 52;
    const diveBoost = this.launchDiveActive ? 1 + this.launchDiveProgress * 0.6 : 1;

    // 1. Soft, Seamless Volumetric Searchlight Cone & Feathered Deck Pool (Zero Blocky Rectangles!)
    ctx.save();
    const beamGrad = ctx.createLinearGradient(beamTopX, beamTopY, targetX, targetY);
    beamGrad.addColorStop(0, `rgba(254, 249, 195, ${Math.min(0.5, 0.28 * diveBoost)})`);
    beamGrad.addColorStop(0.55, `rgba(253, 224, 71, ${Math.min(0.24, 0.12 * diveBoost)})`);
    beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0.02)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(beamTopX - 14, beamTopY);
    ctx.lineTo(beamTopX + 18, beamTopY);
    ctx.lineTo(targetX + 76, targetY + 8);
    ctx.lineTo(targetX - 76, targetY + 8);
    ctx.closePath();
    ctx.fill();

    // Smooth radial floor illumination pool on the helipad timber
    ctx.save();
    ctx.translate(targetX, targetY);
    ctx.scale(1, 0.28);
    const poolGrad = ctx.createRadialGradient(0, 0, 6, 0, 0, 84);
    poolGrad.addColorStop(0, `rgba(254, 249, 195, ${0.26 * diveBoost})`);
    poolGrad.addColorStop(0.55, `rgba(250, 204, 21, ${0.12 * diveBoost})`);
    poolGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = poolGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 84, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    // 2. Swaying Rope Ladder Hanging From Helicopter Skids
    const ladTopX = heliX - 42;
    const ladTopY = heliY + 66;
    const rungs = 13;
    const rungSpacing = 18;
    const width = 26;

    let prevLx = ladTopX - width * 0.5;
    let prevRx = ladTopX + width * 0.5;
    let prevY = ladTopY;

    for (let r = 1; r <= rungs; r++) {
      const frac = r / rungs;
      const sway = Math.round((Math.sin(t * 3.2 - frac * 2.1) * 9 * frac) / 2) * 2;
      const curCx = ladTopX + sway;
      const curY = ladTopY + r * rungSpacing;
      const lx = curCx - width * 0.5;
      const rx = curCx + width * 0.5;

      ctx.strokeStyle = '#070b16';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(prevLx, prevY);
      ctx.lineTo(lx, curY);
      ctx.moveTo(prevRx, prevY);
      ctx.lineTo(rx, curY);
      ctx.stroke();

      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(prevLx, prevY);
      ctx.lineTo(lx, curY);
      ctx.moveTo(prevRx, prevY);
      ctx.lineTo(rx, curY);
      ctx.stroke();

      ctx.fillStyle = '#070b16';
      ctx.fillRect(Math.round(lx - 1), Math.round(curY - 2), width + 2, 5);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(Math.round(lx + 1), Math.round(curY - 1), width - 2, 3);

      prevLx = lx;
      prevRx = rx;
      prevY = curY;
    }
  }

  /**
   * Studio-Grade Luminous Floor Selection Halo & Subtle Hover Chevron:
   * Soft perspective aura + delicate concentric gold/character hairline ring + 4 cardinal diamond pips.
   */
  private drawPolishedCharacterSelectionHalo(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    accentHex: string,
    isHovered: boolean,
    t: number,
  ): void {
    const breath = 0.5 + 0.5 * Math.sin(t * 3.6);
    const rx = isHovered ? 46 : 43;
    const ry = isHovered ? 13.5 : 12.5;

    ctx.save();

    // 1. Soft Feathered Colored Under-Bloom on the Deck
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const aura = ctx.createRadialGradient(0, 0, rx * 0.35, 0, 0, rx * 1.32);
    aura.addColorStop(0, 'rgba(254, 249, 195, 0.18)');
    aura.addColorStop(0.62, `${accentHex}44`);
    aura.addColorStop(1, `${accentHex}00`);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 1.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Crisp Outer Dark Shadow Ring for High-Contrast Readability on Tan Wood
    ctx.strokeStyle = 'rgba(7, 11, 22, 0.65)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Luminous Signature Accent Ring
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = isHovered ? 2.2 : 1.8;
    ctx.globalAlpha = isHovered ? 0.96 : 0.78 + 0.16 * breath;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 4. Delicate Inner Warm-Gold Filigree Ring
    ctx.strokeStyle = 'rgba(254, 249, 195, 0.75)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx - 4.5, ry - 1.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 5. Four Gleaming Cardinal Diamond Pips Slowly Orbiting the Ring
    ctx.globalAlpha = 0.95;
    for (let i = 0; i < 4; i++) {
      const ang = t * 0.65 + (i * Math.PI) / 2;
      const px = cx + Math.cos(ang) * rx;
      const py = cy + Math.sin(ang) * ry;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#070b16';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(-2, -2, 4, 4);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawHoverHeadChevron(
    ctx: CanvasRenderingContext2D,
    headX: number,
    topY: number,
    accentHex: string,
    t: number,
  ): void {
    const bob = Math.sin(t * 5.0) * 2.5;
    const cy = topY - 12 + bob;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(headX - 6, cy - 4);
    ctx.lineTo(headX + 6, cy - 4);
    ctx.lineTo(headX, cy + 4);
    ctx.closePath();
    ctx.fillStyle = accentHex;
    ctx.strokeStyle = '#070b16';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  private drawTransparentPixelManagers(ctx: CanvasRenderingContext2D, t: number): void {
    const sortedActors = Object.values(this.actors).sort((a, b) => a.y - b.y);
    const focusId = this.hoveredId ?? this.selectedId;

    for (const actor of sortedActors) {
      const fset = this.charFrames[actor.id];
      if (!fset) continue;

      let frameKey: CharAnimFrameKey = 'idle_0';
      let hopY = 0;

      if (actor.walking) {
        const stepIdx = Math.floor(actor.walkCycle) % 4;
        frameKey = stepIdx === 0 ? 'idle_0' : stepIdx === 2 ? 'walk_1' : 'walk_pass';
        hopY = stepIdx === 1 || stepIdx === 3 ? 3 : 0;
      } else if (actor.actionTimer > 0) {
        const pulse = Math.floor(t * 5.2) % 2 === 1;
        frameKey = pulse ? 'action_pulse' : 'action_0';
        hopY = pulse ? 2 : 0;
      } else if (actor.blinkTimer > 0) {
        frameKey = 'idle_blink';
      } else {
        frameKey = Math.sin(actor.breathTimer) > 0.25 ? 'idle_breathe' : 'idle_0';
      }

      const frameCanvas = actor.facingLeft ? fset.left[frameKey] : fset.right[frameKey];

      const depthScale = 0.64 + ((actor.y - 450) / 85) * 0.1;
      const targetBodyPx = Math.round(172 * depthScale);
      const pixelScale = targetBodyPx / fset.baseBodyHeight;

      const drawW = Math.round(frameCanvas.width * pixelScale);
      const drawH = Math.round(frameCanvas.height * pixelScale);
      const drawX = Math.round(actor.x - drawW * 0.5);
      const drawY = Math.round(actor.y - drawH - hopY);

      const isFocused = actor.id === focusId;
      const prof = RIVAL_PROFILES[actor.id];

      // 1. Polished Selection Floor Halo (drawn underneath contact shadow & boots!)
      if (!this.dimmedPanelMode && isFocused) {
        this.drawPolishedCharacterSelectionHalo(
          ctx,
          actor.x,
          actor.y - 1,
          prof.cssColor,
          this.hoveredId === actor.id,
          t,
        );
      }

      // 2. Soft Feathered Ground Contact Shadow Under Boots
      ctx.save();
      ctx.translate(actor.x, actor.y - 1);
      ctx.scale(1, 0.28);
      const shR = Math.max(24, drawW * 0.36);
      const shGrad = ctx.createRadialGradient(0, 0, shR * 0.15, 0, 0, shR);
      shGrad.addColorStop(0, 'rgba(7, 11, 22, 0.62)');
      shGrad.addColorStop(0.7, 'rgba(7, 11, 22, 0.28)');
      shGrad.addColorStop(1, 'rgba(7, 11, 22, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.arc(0, 0, shR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 3. Crisp Transparent Pixel-Art Character Sprite (subtle night-deck dim on unselected rivals for natural focal pop!)
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (!isFocused && !this.dimmedPanelMode) {
        ctx.filter = 'brightness(0.88) saturate(0.95)';
      }
      ctx.drawImage(frameCanvas, drawX, drawY, drawW, drawH);
      ctx.restore();

      // 4. Delicate Floating Chevron Only When Actively Hovering a Deck Character
      if (!this.dimmedPanelMode && this.hoveredId === actor.id && !this.activeBark) {
        this.drawHoverHeadChevron(ctx, actor.x, drawY + 6, prof.cssColor, t);
      }

      actor.lastHitbox = {
        id: actor.id,
        x: drawX,
        y: drawY,
        w: drawW,
        h: drawH,
        footX: Math.round(actor.x),
        footY: Math.round(actor.y),
        headX: Math.round(actor.x),
        headY: drawY + 12,
      };
    }
  }

  private drawTransparentPixelHelicopter(
    ctx: CanvasRenderingContext2D,
    t: number,
    heliX: number,
    heliY: number,
    bankRad: number,
  ): void {
    if (!this.heliCanvas) return;

    const drawW = 366;
    const drawH = Math.round((this.heliCanvas.height / this.heliCanvas.width) * drawW);
    const leftX = Math.round(heliX - drawW * 0.5);
    const topY = Math.round(heliY - drawH * 0.42);

    ctx.save();
    ctx.translate(heliX, heliY);
    ctx.rotate(bankRad);
    ctx.translate(-heliX, -heliY);
    ctx.imageSmoothingEnabled = false;

    ctx.drawImage(this.heliCanvas, leftX, topY, drawW, drawH);

    // High-RPM Main Rotor Blur Above Hub
    const hubX = leftX + Math.round(drawW * 0.415);
    const hubY = topY + 4;
    const span = Math.round(176 * (0.35 + 0.65 * Math.abs(Math.cos(t * 32))));

    ctx.fillStyle = 'rgba(148, 163, 184, 0.48)';
    ctx.fillRect(hubX - 182, hubY - 2, 364, 4);
    ctx.fillStyle = '#070b16';
    ctx.fillRect(hubX - span - 2, hubY - 3, span * 2 + 4, 6);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(hubX - span, hubY - 2, span * 2, 4);

    // Blinking Red / Green Aviation Strobes
    if (Math.floor(t * 5) % 2 === 0) {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(leftX + drawW - 22, topY + 16, 6, 6);
    } else {
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(leftX + 54, topY + drawH - 34, 6, 6);
    }

    ctx.restore();
  }

  private drawSpeechBubble(ctx: CanvasRenderingContext2D): void {
    if (!this.activeBark || this.dimmedPanelMode || this.launchDiveActive) return;
    const actor = this.actors[this.activeBark.id];
    if (!actor) return;

    const hb = actor.lastHitbox;
    const prof = RIVAL_PROFILES[hb.id];
    const age = this.activeBark.timer;
    const maxT = this.activeBark.maxTimer;
    const popAlpha = age < 0.14 ? age / 0.14 : age > maxT - 0.3 ? (maxT - age) / 0.3 : 1;
    const popOffsetY = age < 0.14 ? (1 - age / 0.14) * 6 : 0;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, popAlpha));
    ctx.font = '700 11.5px "JetBrains Mono", monospace';
    const nameStr = prof.name.toUpperCase();
    const copyStr = this.activeBark.text;
    const nameW = ctx.measureText(nameStr).width;
    const copyW = ctx.measureText(copyStr).width;
    const bw = Math.round(nameW + copyW + 34);
    const bh = 26;

    const cssW = this.stageCanvas.clientWidth || window.innerWidth;
    const visRightImgX = Math.min(
      1358,
      (cssW - this.viewOffsetX) / Math.max(0.001, this.viewScale) - 14,
    );
    const bx = Math.max(620, Math.min(visRightImgX - bw, hb.headX - bw * 0.5));
    const by = Math.max(210, hb.headY - 34 + popOffsetY);

    // Refined Dark-Glass Pill with Subtle Satin Accent Border
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = 'rgba(8, 14, 28, 0.92)';
    ctx.strokeStyle = prof.cssColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 6);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();

    const tailX = Math.max(bx + 14, Math.min(bx + bw - 14, hb.headX));
    ctx.fillStyle = 'rgba(8, 14, 28, 0.92)';
    ctx.beginPath();
    ctx.moveTo(tailX - 5, by + bh - 1);
    ctx.lineTo(tailX + 5, by + bh - 1);
    ctx.lineTo(tailX, by + bh + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = prof.cssColor;
    ctx.beginPath();
    ctx.moveTo(tailX - 5, by + bh - 0.5);
    ctx.lineTo(tailX, by + bh + 6);
    ctx.lineTo(tailX + 5, by + bh - 0.5);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.fillStyle = prof.cssColor;
    ctx.fillText(nameStr, bx + 10, by + bh * 0.5 + 0.5);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
    ctx.fillRect(Math.round(bx + 15 + nameW), by + 6, 1, bh - 12);

    ctx.fillStyle = '#f8fafc';
    ctx.fillText(copyStr, bx + 22 + nameW, by + bh * 0.5 + 0.5);
    ctx.restore();
  }
}
