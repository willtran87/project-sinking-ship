import './styles.css';
import './visualPolish.css';
import {
  Career,
  MANAGER_IDS,
  ROOMS,
  ROOM_BY_ID,
  SeededRng,
  TUNING,
  CREW_SIZES,
  pickCrew,
  type Choice,
  type CrewSize,
  type LeakSize,
  type ManagerId,
  type TurnRecord,
  type Voyage,
} from '../core/rules';
import { TEMPERAMENTS, decideRivals, isDoomed, slackOf } from '../core/rivals';
import { COACH, PROFILES, pickLine, type LineKind, pickChatter } from '../content/lines';
import type { EndScene } from './endScene';
import { music } from './music';
import { SeaBackdrop } from './seaBackdrop';
import { hasRoomDiorama, prefetchRoomBackgrounds, renderRoomDiorama } from './roomDioramas';
import type { Tutorial } from './tutorial';
import { isWiping, waveWipe } from './wipe';
import { isMuted, sfx, toggleMute } from './sound';
import type { ColdOpen } from './coldOpen';
import type { TitleScreen } from './title';
import { savedCrewSize, shouldShowColdOpen } from './prefs';
import { safeStorage } from './safeStorage';

type Phase = 'title' | 'tutorial' | 'choose' | 'reveal' | 'watch' | 'summary' | 'final';

interface Stats {
  careers: number;
  wins: number;
  bestK: number;
}

const STATS_KEY = 'ss_pfl_stats_v1';
const COACH_KEY = 'ss_pfl_coached_v1';

const money = (k: number): string => {
  const sign = k < 0 ? '-' : '';
  const a = Math.abs(k);
  if (a === 0) return '$0';
  return a >= 1000 ? `${sign}$${(a / 1000).toFixed(a % 1000 === 0 ? 1 : 2)}M` : `${sign}$${a}K`;
};
/** Height in pixels of each manager's seated sprite, which sets their size in the chopper door. */
const SEAT_HEIGHT: Record<ManagerId, number> = { justin: 435, brian: 435, michael: 414, travis: 417, tim: 419, girish: 414, jj: 408, evan: 382 };

/** A line for the caption in the water before each voyage. */
const VOYAGE_LINE = ['A fresh hull. For now.', 'The pay goes up. So does the water.', 'Half way. Mind the tape.', 'Big money. Old leaks.', 'Last voyage. Richest off the ship wins.'];

/** How long a new voyage takes to settle on screen before its first card is dealt. */
const ARRIVE_MS = 1250;

/** How long a card takes to travel from the deck to its room and turn over. */
const DEAL_MS = 620;
/** How far up the rooms the sea is laid over them after no, one and two breaches, as a share of their height. */
const FLOOD_LEVELS = [0, 0.33, 1];

const pxIcon = (name: string, cls = 'px-ico'): string => `<img decoding="async" class="${cls}" src="assets/fx/${name}.webp?v=2" alt="" />`;
const VOTE_ICON: Record<Choice, string> = {
  patch: pxIcon('ico_vibe'),
  fix: pxIcon('ico_fix'),
  leave: '🚁',
  stay: '⚓',
};
const VOTE_LABEL: Record<Choice, string> = { patch: 'VIBE', fix: 'ENGINEER', leave: 'RESIGN', stay: 'STAY' };
/** Leak sizes, as shown on the rooms and in the prompt. */
const SIZE_WORD = { S: 'SMALL', M: 'MEDIUM', L: 'LARGE' } as const;
const hullText = (n: number) => (n === 0 ? 'no hull' : `${n} hull`);
/** What a vibe-coded leak of each size will cost when it bursts, shown on its room's chip. */
const STAKE = { S: '-PAY', M: '-1 HULL', L: '-2 HULL' } as const;

/** The voyage's one chopper, in the top bar. */
const CHOPPER_LABEL = { coming: 'NOT YET', waiting: 'WAITING', gone: 'GONE' } as const;
const CHOPPER_TITLE = {
  coming: 'One chopper a voyage. It lands after the first burst; nobody can resign before then.',
  waiting: 'The chopper is waiting. Everyone who resigns on the same vote leaves on it, then it is gone.',
  gone: 'The chopper has flown. Everyone still aboard stays to the end.',
} as const;
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/**
 * Where a portrait is in its breathing cycle, taken from the clock, so a portrait that is redrawn
 * carries on from where it was instead of starting again. Each seat is a little out of step.
 */
const breathDelay = (seat: number): string =>
  `animation-delay:-${(performance.now() / 1000 + seat * 0.8).toFixed(2)}s`;
/**
 * Where seat `i` of `n` stands on the top deck, as a percentage across. A full table of eight fills
 * the deck at 8% spacing; a smaller crew spreads out a little and stays centred on the same span.
 */
const deckLeft = (i: number, n: number): number => {
  const span = 56;
  const step = n > 1 ? Math.min(14, span / (n - 1)) : 0;
  return 2 + (span - step * (n - 1)) / 2 + i * step;
};
const names = (ids: ManagerId[], me: ManagerId): string =>
  ids.map((id) => (id === me ? 'You' : PROFILES[id].name)).join(', ').replace(/, ([^,]*)$/, ' and $1');

function loadStats(): Stats {
  try {
    return { careers: 0, wins: 0, bestK: 0, ...JSON.parse(safeStorage.getItem(STATS_KEY) ?? '{}') };
  } catch {
    return { careers: 0, wins: 0, bestK: 0 };
  }
}

/** Seed from the URL (?seed=1234, to replay a career exactly), or a fresh random one. */
function pickSeed(): { seed: number; label: string } {
  const given = new URLSearchParams(location.search).get('seed');
  if (given && /^\d+$/.test(given)) return { seed: Number(given) >>> 0, label: `Seed ${given}` };
  return { seed: (Math.random() * 0xffffffff) >>> 0, label: '' };
}

export class App {
  private phase: Phase = 'title';
  private me: ManagerId = 'justin';
  /** How many sail each career: the player plus random rivals, or the full table of eight. */
  private crewSize: CrewSize = savedCrewSize();
  private career!: Career;
  /** The managers sailing this career, in seat order. */
  private get crew(): ManagerId[] {
    return this.career.crew;
  }
  private v!: Voyage;
  private rng!: SeededRng;
  private rec: TurnRecord | null = null;
  private speech: Partial<Record<ManagerId, string>> = {};
  private fx: Partial<Record<ManagerId, number>> = {};
  private leftAt: { turn: number; pays: Record<ManagerId, number> } | null = null;
  private timer = 0;
  /** True for the one render right after a card flips or the ship sinks, so entrance effects play once. */
  private fresh = false;
  /** Pay before the latest change, so the numbers can count up or down to their new values. */
  private prevPay: Partial<Record<ManagerId, number>> | null = null;
  /** True for the one render right after a vote resolves, so the payout effect plays once. */
  private payout = false;
  /** True for the one render right after a card is flipped, so it is dealt onto its room once. */
  private deal = false;
  /** True for the first render of a voyage, so the screen assembles itself once. */
  private arriving = false;
  private title: TitleScreen | null = null;
  private titlePromise: Promise<TitleScreen> | null = null;
  private coldOpen: ColdOpen | null = null;
  private coldOpenPromise: Promise<ColdOpen> | null = null;
  private sea: SeaBackdrop | null = null;
  private tutorial: Tutorial | null = null;
  private tutorialPromise: Promise<Tutorial> | null = null;
  private endScene: EndScene | null = null;
  private endScenePromise: Promise<EndScene> | null = null;
  private navSeq = 0;
  private podiumTimer = 0;
  private chatTimer = 0;
  private lastTalker: ManagerId | null = null;
  private coaching = !safeStorage.getItem(COACH_KEY);
  private coachShown = new Set<string>();
  private seedLabel = '';
  private stats = loadStats();
  private wonLast = false;
  /** Read aloud by screen readers: what just happened, since most of it is otherwise only drawn. */
  private live = (() => {
    const el = document.createElement('div');
    el.className = 'sr-only';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
    return el;
  })();
  /** Order of the crew panel: the standings when this voyage began, so it never shuffles mid-vote. */
  private order: ManagerId[] = [];
  /** Who wore the crown at the last render, so the crown can hop when the lead changes hands. */
  private lastLeader: ManagerId | null = null;

  constructor(private root: HTMLElement) {
    root.addEventListener('click', (e) => this.onClick(e));
    window.addEventListener('keydown', (e) => this.onKey(e));
    // Hovering or focusing Vibe or Engineer previews, in the top bar, what happens if that side wins.
    const preview = (e: Event, on: boolean) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('.choice.patch, .choice.fix');
      const game = root.querySelector<HTMLElement>('.game');
      if (!btn || !game) return;
      if (on) game.dataset.pv = btn.classList.contains('patch') ? 'patch' : 'fix';
      else delete game.dataset.pv;
    };
    root.addEventListener('pointerover', (e) => preview(e, true));
    root.addEventListener('pointerout', (e) => preview(e, false));
    root.addEventListener('focusin', (e) => preview(e, true));
    root.addEventListener('focusout', (e) => preview(e, false));
    document.addEventListener('visibilitychange', () => this.onVisibilityChange());
    if (!this.previewFromUrl()) {
      if (shouldShowColdOpen()) this.showColdOpen();
      else this.showTitle();
    }
  }

  /** Pause background intervals and full-screen canvas loops while the browser tab is hidden. */
  private onVisibilityChange(): void {
    const hidden = document.hidden;
    const inGame = this.phase !== 'title' && this.phase !== 'final' && this.phase !== 'tutorial';
    if (hidden) {
      window.clearInterval(this.chatTimer);
      window.clearInterval(this.podiumTimer);
      this.chatTimer = 0;
      this.podiumTimer = 0;
      this.sea?.stop();
      this.endScene?.stop();
    } else {
      if (inGame || this.phase === 'tutorial') this.sea?.start();
      if (inGame && !this.chatTimer) this.chatTimer = window.setInterval(() => this.chatter(), 3400);
      if (this.phase === 'final') {
        this.endScene?.start(this.wonLast, this.me);
        if (!this.podiumTimer) this.podiumTimer = window.setInterval(() => this.shufflePodium(), 1700);
      }
    }
  }

  private getSea(): SeaBackdrop {
    return (this.sea ??= new SeaBackdrop());
  }

  private ensureColdOpen(): Promise<ColdOpen> {
    if (this.coldOpen) return Promise.resolve(this.coldOpen);
    if (!this.coldOpenPromise) {
      this.coldOpenPromise = import('./coldOpen').then(({ ColdOpen }) => {
        this.coldOpen = new ColdOpen(
          document.body,
          (kind) => this.showTitle(kind === 'handoff'),
          () => music.refresh(),
          () => this.warmTitle(),
        );
        return this.coldOpen;
      });
    }
    return this.coldOpenPromise;
  }

  private ensureTitle(): Promise<TitleScreen> {
    if (this.title) return Promise.resolve(this.title);
    if (!this.titlePromise) {
      this.titlePromise = import('./title').then(({ TitleScreen }) => {
        this.title = new TitleScreen(
          document.body,
          (id, size) => {
            this.crewSize = size;
            this.startCareer(id);
          },
          () => {
            const s = this.stats;
            return s.careers ? `Careers ${s.careers} · Wins ${s.wins} · Best ${money(s.bestK)}` : 'No careers played yet';
          },
          (id) => this.showTutorial(id),
          () => {
            music.stop();
            this.showColdOpen();
          },
        );
        return this.title;
      });
    }
    return this.titlePromise;
  }

  /** Prefetch & politely time-slice Title Screen assets during Cold Open playback for instant handoff. */
  private warmTitle(): void {
    void this.ensureTitle().then((t) => t.warm());
  }

  private ensureTutorial(): Promise<Tutorial> {
    if (this.tutorial) return Promise.resolve(this.tutorial);
    if (!this.tutorialPromise) {
      this.tutorialPromise = import('./tutorial').then(({ Tutorial }) => {
        this.tutorial = new Tutorial(
          document.body,
          () => this.me,
          () => waveWipe(() => this.showTitle()),
          () => waveWipe(() => this.startCareer(this.me), `VOYAGE 1 OF ${TUNING.voyages}`, VOYAGE_LINE[0]),
        );
        return this.tutorial;
      });
    }
    return this.tutorialPromise;
  }

  private ensureEndScene(): Promise<EndScene> {
    if (this.endScene) return Promise.resolve(this.endScene);
    if (!this.endScenePromise) {
      this.endScenePromise = import('./endScene').then(({ EndScene }) => {
        this.endScene = new EndScene();
        return this.endScene;
      });
    }
    return this.endScenePromise;
  }

  private showColdOpen(): void {
    const seq = ++this.navSeq;
    void this.ensureColdOpen().then((co) => {
      if (seq !== this.navSeq) return;
      co.show();
    });
  }

  /**
   * Preview links for checking the end screen without playing a career:
   * `?preview=victory&as=brian` or `?preview=defeat&as=travis`. The career behind it is played out
   * by the computer and then nudged so the chosen manager finishes first (or last). Nothing is saved.
   */
  private previewFromUrl(): boolean {
    const q = new URLSearchParams(location.search);
    const kind = q.get('preview');
    const who = q.get('as') as ManagerId | null;
    if ((kind !== 'victory' && kind !== 'defeat') || !who || !MANAGER_IDS.includes(who)) return false;
    this.me = who;
    const asked = Number(q.get('crew'));
    const size = (CREW_SIZES as readonly number[]).includes(asked) ? asked : MANAGER_IDS.length;
    this.career = new Career(20261204, pickCrew(who, size, new SeededRng(size)));
    this.rng = new SeededRng(7);
    while (!this.career.finished) {
      const v = this.career.nextVoyage();
      while (!v.over) v.play(decideRivals(v, this.rng));
      this.career.record(v);
    }
    const others = this.crew.filter((id) => id !== who).map((id) => this.career.totals[id]);
    this.career.totals[who] = kind === 'victory' ? Math.max(...others) + 420 : Math.max(0, Math.min(...others) - 380);
    this.wonLast = kind === 'victory';
    this.phase = 'final';
    this.render();
    return true;
  }

  // ---------------------------------------------------------------- flow

  private showTutorial(me: ManagerId): void {
    const seq = ++this.navSeq;
    this.me = me;
    this.phase = 'tutorial';
    this.root.innerHTML = '';
    this.render();
    void this.ensureTutorial().then((tut) => {
      if (seq !== this.navSeq || this.phase !== 'tutorial') return;
      tut.show();
    });
  }

  private showTitle(fromColdOpen = false): void {
    const seq = ++this.navSeq;
    clearTimeout(this.timer);
    this.tutorial?.hide();
    this.sea?.stop();
    this.endScene?.stop();
    this.root.classList.remove('in-game');
    this.phase = 'title';
    this.root.innerHTML = '';
    if (this.title) {
      this.title.show({ fromColdOpen });
    } else {
      void this.ensureTitle().then((title) => {
        if (seq !== this.navSeq || this.phase !== 'title') return;
        title.show({ fromColdOpen });
      });
    }
  }

  private startCareer(me: ManagerId): void {
    this.navSeq++;
    prefetchRoomBackgrounds();
    const { seed, label } = pickSeed();
    this.me = me;
    this.seedLabel = label;
    this.career = new Career(seed, pickCrew(me, this.crewSize, new SeededRng(seed ^ 0x2c1b3c6d)));
    this.rng = new SeededRng(seed ^ 0x5bd1e995);
    this.order = [...this.crew];
    this.lastLeader = null;
    sfx.click();
    this.startVoyage();
  }

  private startVoyage(): void {
    this.v = this.career.nextVoyage();
    this.rec = null;
    this.leftAt = null;
    this.speech = {};
    this.fx = {};
    this.phase = 'choose';
    this.arriving = true;
    this.onNewCard(ARRIVE_MS);
    this.render();
    this.announce(`Voyage ${this.v.number} of ${TUNING.voyages}. ${this.cardNews()}`);
    // Once the screen has assembled, the crew panel re-sorts itself into the new career standings.
    const next = this.career.ranking();
    if (next.join() !== this.order.join()) window.setTimeout(() => this.reorderCrew(next), ARRIVE_MS + 650);
  }

  /**
   * Slide the crew cards into a new order. The cards are not moved in the page (that would restart
   * their entrance animation); each one is given its new place in the panel's layout and animated
   * from where it was.
   */
  private reorderCrew(next: ManagerId[]): void {
    this.order = next;
    const cards = [...this.root.querySelectorAll<HTMLElement>('.crew .mgr')];
    if (!cards.length) return;
    const before = new Map(cards.map((c) => [c.dataset.id, c.getBoundingClientRect()]));
    for (const c of cards) c.style.order = String(next.indexOf(c.dataset.id as ManagerId));
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const c of cards) {
      const was = before.get(c.dataset.id);
      const now = c.getBoundingClientRect();
      if (!was) continue;
      const dx = was.left - now.left;
      const dy = was.top - now.top;
      if (!dx && !dy) continue;
      c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
        duration: 700,
        easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
      });
    }
  }

  /**
   * Where each manager stands right now: career total plus what this voyage has brought them so far
   * (pay still at risk counts; a drowned manager's does not).
   */
  private standing(id: ManagerId): number {
    const m = this.v.managers[id];
    const recorded = this.career.history.length >= this.v.number;
    const now = recorded || m.status === 'sunk' ? 0 : m.status === 'aboard' ? m.payK : m.bankedK;
    return this.career.totals[id] + now;
  }

  /** Rank of each manager by standing (equal standings share a rank), and the sole leader, if any. */
  private standings(): { rank: Partial<Record<ManagerId, number>>; leader: ManagerId | null; anyMoney: boolean } {
    const s = Object.fromEntries(this.crew.map((id) => [id, this.standing(id)])) as Record<ManagerId, number>;
    const rank: Partial<Record<ManagerId, number>> = {};
    for (const id of this.crew) rank[id] = 1 + this.crew.filter((o) => s[o] > s[id]).length;
    const top = this.crew.filter((id) => rank[id] === 1);
    const anyMoney = this.crew.some((id) => s[id] > 0);
    return { rank, leader: anyMoney && top.length === 1 ? top[0] : null, anyMoney };
  }

  /** Where the player would stand if they resigned now and banked their pay, against money already safe. */
  private rankIfResign(): number {
    const v = this.v;
    const mine = this.career.totals[this.me] + v.managers[this.me].payK;
    const safe = (id: ManagerId) => {
      const m = v.managers[id];
      return this.career.totals[id] + (m.status === 'left' || m.status === 'port' ? m.bankedK : 0);
    };
    return 1 + this.crew.filter((id) => id !== this.me && safe(id) > mine).length;
  }

  /**
   * How far up the rooms the sea is laid over them, as a share of their height: not at all on a sound
   * ship, over the bottom row after one hull point is lost, and up to the horizon after two or once she
   * has sunk. The sea never moves; only more of it is in front of the ship.
   */
  private floodLevel(): number {
    if (this.v.outcome === 'sunk') return FLOOD_LEVELS[2];
    return FLOOD_LEVELS[Math.min(2, this.hullLost())];
  }

  /**
   * Hull points lost so far this voyage (0 to maxHull). The water, the ship's list and the music follow
   * this, not the number of bursts: a small burst costs pay but no hull, a large one two points.
   */
  private hullLost(): number {
    return Math.min(TUNING.maxHull, Math.max(0, TUNING.maxHull - this.v.hull));
  }

  /** Hand a sentence to screen readers. Cleared first so the same words twice are still read. */
  private announce(text: string): void {
    this.live.textContent = '';
    window.setTimeout(() => (this.live.textContent = text), 60);
  }

  /** What a burst cost: everyone aboard loses a share of their pay, whoever vibe coded it a little more. */
  private burstLossText(lost: number): string {
    const v = this.v;
    const authors = v.burstAuthors.filter((id) => v.managers[id].status === 'aboard');
    const mine = lost ? ` (you ${money(-lost)})` : '';
    if (v.current && v.damageOf(v.current.roomId) === 0) return `A small leak: no hull lost. All aboard lost ${pct(TUNING.smallBurstLoss)} of their pay${mine}.`;
    if (!authors.length) return `Everyone aboard lost ${pct(TUNING.burstLossShare)} of their pay${mine}.`;
    return `All aboard lost ${pct(TUNING.burstLossShare)} of their pay, its vibe coders ${pct(TUNING.burstBlameShare)}${mine}.`;
  }

  /** The card now showing, in words, with what each vote pays. */
  private cardNews(): string {
    const v = this.v;
    if (!v.current) return '';
    const room = ROOM_BY_ID[v.current.roomId].name;
    const aboard = v.managers[this.me].status === 'aboard';
    if (v.current.kind === 'burst') {
      const lost = v.burstLossK[this.me] ?? 0;
      const size = SIZE_WORD[v.sizes[v.current.roomId]].toLowerCase();
      const d = v.damageOf(v.current.roomId);
      const what = `${v.inherited.has(v.current.roomId) ? `The last team's vibe code burst in the ${room}` : `A ${size} burst in the ${room}`}, ${d ? `${d} hull lost` : 'no hull lost'}`;
      const mine = d && v.burstAuthors.includes(this.me) ? ' Your patch, so you lose a little more.' : '';
      return aboard
        ? `${what}. Hull ${Math.max(0, v.hull)} of ${TUNING.maxHull} left.${lost ? ` You lost ${money(lost)}.${mine}` : ''} ${v.canResign ? 'The chopper is waiting. Stay or resign?' : 'The chopper has gone. You are aboard to the end.'}`
        : `${what}. Hull ${v.hull} of ${TUNING.maxHull} left.`;
    }
    if (!aboard) return `Leak in the ${room}.`;
    const pv = v.preview(this.me);
    const size = SIZE_WORD[v.sizes[v.current.roomId]].toLowerCase();
    const grows = v.growsIfVibed ? ` Day-one debt: it is the first vibe code this voyage, so if Vibe wins it grows to ${SIZE_WORD[v.sizeIfVibed].toLowerCase()} (${hullText(v.damageIfVibed)} if it bursts).` : '';
    return `A ${size} leak in the ${room}, ${hullText(v.damageOf(v.current.roomId))} if it bursts.${grows} Vibe pays ${money(pv.patchK)}, Engineer pays ${money(pv.fixK)}. Next flip: ${pct(v.burstOdds)} chance of a burst, ${pct(v.hullOdds)} that it costs hull. ${this.hintLine().text}`;
  }

  /** Sounds, reactions and pay changes for the card that has just been flipped. */
  private onNewCard(wait = 0): void {
    this.fresh = true;
    this.fx = {};
    this.speech = {};
    const v = this.v;
    if (v.current?.kind === 'burst') {
      window.setTimeout(() => sfx.burst(), DEAL_MS + wait);
      for (const id of v.aboard) this.fx[id] = -(v.burstLossK[id] ?? 0);
      const talkers = v.aboard.filter((id) => id !== this.me);
      if (talkers.length) this.say(talkers[Math.floor(Math.random() * talkers.length)], 'burst');
    } else {
      const size = v.current ? v.sizes[v.current.roomId] : 'M';
      window.setTimeout(() => sfx.leak(size), DEAL_MS + wait);
    }
    this.deal = true;
  }

  private say(id: ManagerId, kind: LineKind): void {
    this.speech[id] = pickLine(id, kind, this.crew, this.aboardCount());
  }

  /** How many are still on the ship, for lines that count heads. */
  private aboardCount(): number {
    return this.v ? this.v.aboard.length : this.crew.length;
  }

  private choose(c: Choice): void {
    if (this.phase !== 'choose' || !this.v.legalChoices().includes(c)) return;
    const choices = decideRivals(this.v, this.rng, this.me);
    choices[this.me] = c;
    this.applyTurn(choices);
    const paid = this.rec?.paidK[this.me];
    if (c === 'leave') {
      sfx.chopper();
      this.leftAt = {
        turn: this.v.turn,
        pays: Object.fromEntries(this.crew.map((id) => [id, this.v.managers[id].payK])) as Record<ManagerId, number>,
      };
    } else if (paid) sfx.paid();
    else if (paid === 0) sfx.stiffed();
    else sfx.click();
    this.phase = 'reveal';
    this.render();
    if (this.rec) this.announce(this.revealText(this.rec).spoken);
    this.timer = window.setTimeout(() => this.next(), 3200);
  }

  /** Resolve the card with these choices and prepare the reveal (pay floaters and reactions). */
  private applyTurn(choices: Partial<Record<ManagerId, Choice>>): void {
    this.prevPay = this.payNow();
    const rec = this.v.resolve(choices);
    this.rec = rec;
    this.payout = true;
    this.fx = {};
    this.speech = {};
    for (const id of this.crew) {
      const c = rec.choices[id];
      if (!c) continue;
      const paid = rec.paidK[id];
      if (paid) this.fx[id] = paid;
      if (id === this.me) continue;
      if (c === 'leave') this.say(id, 'leave');
      else if (paid === 0 && Math.random() < 0.6) this.say(id, 'stiffed');
      else if (paid && Math.random() < 0.3) this.say(id, c === 'fix' ? 'paidFix' : 'paidPatch');
    }
  }

  /** Move on from a reveal: flip the next card, or end the voyage. */
  private next(): void {
    clearTimeout(this.timer);
    if (this.phase !== 'reveal' && this.phase !== 'watch') return;
    this.prevPay = this.payNow();
    this.v.advance();
    this.rec = null;
    if (this.v.over) return this.endVoyage();
    this.onNewCard();
    const aboard = this.v.managers[this.me].status === 'aboard';
    this.phase = aboard ? 'choose' : 'watch';
    this.render();
    if (aboard) this.announce(this.cardNews());
    if (!aboard) this.timer = window.setTimeout(() => this.watchStep(), 1100);
  }

  /** The player has left: the rivals play on while they watch from the chopper. */
  private watchStep(): void {
    if (this.phase !== 'watch' || this.v.over) return;
    this.applyTurn(decideRivals(this.v, this.rng));
    this.render();
    this.timer = window.setTimeout(() => this.next(), this.rec?.leavers.length ? 3000 : 1500);
  }

  private skipWatch(): void {
    clearTimeout(this.timer);
    const v = this.v;
    if (this.rec) v.advance();
    while (!v.over) v.play(decideRivals(v, this.rng));
    this.rec = null;
    this.endVoyage();
  }

  private endVoyage(): void {
    clearTimeout(this.timer);
    const v = this.v;
    this.career.record(v);
    this.fx = {};
    this.speech = {};
    if (v.outcome === 'sunk') {
      sfx.sink();
      this.fresh = true;
    }
    else if (v.outcome === 'port') sfx.port();
    for (const id of this.crew) {
      if (id === this.me) continue;
      const st = v.managers[id].status;
      if (st === 'sunk') this.say(id, 'sunk');
      else if (st === 'port') this.say(id, 'port');
    }
    if (this.coaching) {
      this.coaching = false;
      safeStorage.setItem(COACH_KEY, '1');
    }
    this.phase = 'summary';
    this.render();
    const m = v.managers[this.me];
    const place = this.career.ranking().indexOf(this.me) + 1;
    const what =
      m.status === 'sunk'
        ? `You went down with the ship and lost ${money(m.payK)}.`
        : m.status === 'port'
          ? `Made port. You banked ${money(m.bankedK)}${m.portBonusK ? `, with a ${money(m.portBonusK)} port bonus` : ''}.`
          : `You resigned with ${money(m.bankedK)}. ${v.outcome === 'sunk' ? 'The ship sank behind you.' : v.outcome === 'port' ? 'The ship made port without you.' : 'Everyone abandoned ship.'}`;
    this.announce(
      `Voyage ${v.number} over. ${what} You are ${place} of ${this.crew.length} with ${money(this.career.totals[this.me])}.`,
    );
  }

  private afterSummary(): void {
    sfx.click();
    if (isWiping()) return;
    const next = this.career.finished ? null : this.career.history.length + 1;
    if (next) waveWipe(() => this.leaveSummary(), `VOYAGE ${next} OF ${TUNING.voyages}`, VOYAGE_LINE[next - 1] ?? '');
    else waveWipe(() => this.leaveSummary(), 'CAREER OVER', 'Counting the money…');
  }

  private leaveSummary(): void {
    if (!this.career.finished) return this.startVoyage();
    const total = this.career.totals[this.me];
    this.wonLast = this.career.ranking()[0] === this.me;
    this.stats.careers += 1;
    if (this.wonLast) this.stats.wins += 1;
    this.stats.bestK = Math.max(this.stats.bestK, total);
    safeStorage.setItem(STATS_KEY, JSON.stringify(this.stats));
    if (this.wonLast) sfx.port();
    this.phase = 'final';
    this.render();
    const leader = this.career.ranking()[0];
    this.announce(
      this.wonLast
        ? `Career over. Victory: richest off the ship with ${money(total)}.`
        : `Career over. Defeat: ${PROFILES[leader].name} out-earned you, ${money(this.career.totals[leader])} to your ${money(total)}.`,
    );
  }

  // ---------------------------------------------------------------- input

  private onClick(e: MouseEvent): void {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'choose') this.choose(el.dataset.c as Choice);
    else if (act === 'next') this.next();
    else if (act === 'skip') this.skipWatch();
    else if (act === 'after') this.afterSummary();
    else if (act === 'again') waveWipe(() => this.startCareer(this.me), `VOYAGE 1 OF ${TUNING.voyages}`, VOYAGE_LINE[0]);
    else if (act === 'title') waveWipe(() => this.showTitle());
    else if (act === 'mute') {
      this.toggleMuteInPlace();
    }
  }

  private toggleMuteInPlace(): void {
    toggleMute();
    music.refresh();
    const btn = this.root.querySelector<HTMLElement>('[data-act="mute"]');
    if (btn) btn.textContent = isMuted() ? '🔇' : '🔊';
  }

  private onKey(e: KeyboardEvent): void {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (this.phase === 'title' || this.phase === 'tutorial') return;
    const k = e.key.toLowerCase();
    if (k === 'm') {
      this.toggleMuteInPlace();
      return;
    }
    if (this.phase === 'choose') {
      const burst = this.v.current?.kind === 'burst';
      if (k === '1' || k === 'v' || k === 's') this.choose(burst ? 'stay' : 'patch');
      else if ((k === '2' || k === 'e') && !burst) this.choose('fix');
      else if (k === '3' || k === 'r') this.choose('leave');
    } else if (k === ' ' || k === 'enter') {
      e.preventDefault();
      if (this.phase === 'reveal') this.next();
      else if (this.phase === 'watch') this.skipWatch();
      else if (this.phase === 'summary') this.afterSummary();
      else if (this.phase === 'final') this.startCareer(this.me);
    }
  }

  // ---------------------------------------------------------------- render

  private render(): void {
    // Rain and lightning play behind the voyage screen only.
    if (this.phase === 'tutorial') {
      // The tutorial sits over the same stormy sea as a voyage, with the title's music.
      this.root.classList.add('in-game');
      this.getSea().start();
      music.play('title');
      return;
    }
    this.tutorial?.hide();
    const inGame = this.phase !== 'title' && this.phase !== 'final';
    this.root.classList.toggle('in-game', inGame);
    if (inGame) this.getSea().start();
    else this.sea?.stop();
    // Music follows the screen: the voyage piece builds with each burst and peaks once she is doomed.
    if (this.phase === 'final') music.play(this.wonLast ? 'victory' : 'defeat');
    else if (inGame) music.play('voyage', this.v.outcome === 'sunk' || isDoomed(this.v) ? 3 : Math.min(2, this.hullLost()));
    window.clearInterval(this.podiumTimer);
    window.clearInterval(this.chatTimer);
    if (inGame) this.chatTimer = window.setInterval(() => this.chatter(), 3400);
    if (this.phase === 'final') {
      if (this.endScene) {
        this.endScene.start(this.wonLast, this.me);
      } else {
        const won = this.wonLast;
        const me = this.me;
        void this.ensureEndScene().then((es) => {
          if (this.phase === 'final') es.start(won, me);
        });
      }
      this.podiumTimer = window.setInterval(() => this.shufflePodium(), 1700);
    } else this.endScene?.stop();
    if (this.phase === 'title') return;
    // Redrawing replaces the buttons; a keyboard player keeps their place on the first one.
    const hadFocus = this.root.contains(document.activeElement);
    window.setTimeout(() => {
      if (hadFocus && !this.root.contains(document.activeElement)) {
        this.root.querySelector<HTMLElement>('button.choice')?.focus({ preventScroll: true });
      }
    });
    if (this.phase === 'final') {
      this.root.innerHTML = this.finalHtml();
      this.countPay(1500);
    } else {
      const view = this.buildGameView();
      const canPatch = !this.arriving && this.patchGameDom(view);
      if (!canPatch) {
        this.root.innerHTML = this.renderGameViewHtml(view);
      }
      // The sea is laid over a little more of the rooms with every breach, once the burst card lands.
      const breached = this.fresh && (this.v.current?.kind === 'burst' || this.v.outcome === 'sunk');
      const sea = this.getSea();
      sea.setFlood(
        this.root.querySelector<HTMLElement>('.game'),
        this.floodLevel(),
        FLOOD_LEVELS[1],
        breached ? DEAL_MS + (this.arriving ? ARRIVE_MS : 0) : 0,
      );
      // White water splashes up at the hull's corners as she lurches (after the card lands).
      if (breached) sea.splash(this.deal && !this.v.over ? (this.arriving ? 2400 : 1150) : 0);
      this.countPay();
      if (this.payout) this.flyMoney();
      this.payout = false;
      this.deal = false;
      if (this.arriving) window.setTimeout(() => this.dealCard(), ARRIVE_MS);
      else this.dealCard();
      this.arriving = false;
    }
    this.fresh = false;
    this.prevPay = null;
  }

  /** The winner on the podium alternates between two celebrations; everyone else stays beaten. */
  /**
   * Life on the top deck while a vote is open: someone strikes a pose and says something, and now
   * and then someone else answers. Works on the live page, so the next render clears it.
   */
  private chatter(): void {
    if (this.phase !== 'choose' && this.phase !== 'watch') return;
    if (this.root.querySelector('.dsay')) return;
    const hands = [...this.root.querySelectorAll<HTMLElement>('.deckhand:not(.cheer):not(.slump)')];
    if (!hands.length) return;
    const pool = hands.length > 1 ? hands.filter((h) => h.dataset.id !== this.lastTalker) : hands;
    const hand = pool[Math.floor(Math.random() * pool.length)];
    const id = hand.dataset.id as ManagerId;
    this.lastTalker = id;
    const mood = isDoomed(this.v) ? 'doomed' : this.v.bursts > 0 ? 'tense' : 'calm';
    this.speak(hand, pickChatter(id, mood, this.crew, this.aboardCount()), 2900);
    const others = hands.filter((h) => h !== hand);
    if (others.length && Math.random() < 0.45) {
      const other = others[Math.floor(Math.random() * others.length)];
      // The answer waits until the first bubble has gone, so only one is ever on screen.
      window.setTimeout(() => {
        if (other.isConnected && !this.root.querySelector('.dsay')) {
          this.speak(other, pickChatter(other.dataset.id as ManagerId, 'reply', this.crew, this.aboardCount()), 2000);
        }
      }, 3150);
    }
  }

  /** One deck figure says a line: a gesture pose and a speech bubble, then back to standing. */
  private speak(hand: HTMLElement, line: string, ms: number): void {
    const img = hand.querySelector('img');
    const id = hand.dataset.id;
    if (!img || !id) return;
    const bubble = document.createElement('div');
    bubble.className = 'dsay';
    bubble.textContent = line;
    hand.appendChild(bubble);
    hand.classList.add('talking');
    img.src = `assets/sprites/${id}_p${Math.floor(Math.random() * 6)}.webp`;
    window.setTimeout(() => {
      bubble.remove();
      hand.classList.remove('talking');
      if (img.isConnected) img.src = `assets/sprites/${id}_0.webp`;
    }, ms);
  }

  private shufflePodium(): void {
    const el = this.root.querySelector<HTMLImageElement>('.champ[data-rank="0"]');
    if (!el) return;
    const id = el.dataset.id;
    el.src = `assets/sprites/${id}_${el.src.includes('_win') ? '2' : 'win'}.webp`;
  }

  /**
   * The card that was just flipped travels face down from the deck to its room, lands over it and
   * turns over. The room's own leak or burst effect, and the jolt of a burst, wait for it to land.
   */
  private dealCard(): void {
    const room = this.root.querySelector<HTMLElement>('.room.dealing');
    const deck = this.root.querySelector<HTMLElement>('.deck');
    if (!room) return;
    const land = () => {
      room.classList.remove('dealing');
      if (room.dataset.fx) room.classList.add(room.dataset.fx);
    };
    if (!deck || matchMedia('(prefers-reduced-motion: reduce)').matches) return land();
    const from = deck.getBoundingClientRect();
    const to = room.getBoundingClientRect();
    const isBurst = room.dataset.kind === 'burst';
    const rSize = (room.dataset.size as 'S' | 'M' | 'L') || 'M';
    const rName = room.querySelector('.rname')?.textContent ?? '';
    const card = document.createElement('div');
    card.className = `dealcard k-${room.dataset.kind}`;
    card.style.cssText = `left:${to.left}px;top:${to.top}px;width:${to.width}px;height:${to.height}px`;
    card.innerHTML = `<div class="dealcard-inner k-${room.dataset.kind} z-${rSize}">
      <div class="dc-face dc-back">
        <span class="dc-crest">★ S.S. SYNERGY ★</span>
        <small>INCIDENT DECK</small>
      </div>
      <div class="dc-face dc-front">
        <span class="dc-kicker">${isBurst ? '⚠ PATCH FAILURE' : `${SIZE_WORD[rSize]} INCIDENT`}</span>
        <b>${isBurst ? 'BURST!' : 'LEAK!'}</b>
        <small>${esc(rName)}</small>
      </div>
    </div>`;
    document.body.appendChild(card);
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    const travel = DEAL_MS - 200;
    card.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(0.14) rotate(-18deg)`, opacity: 0.7 },
        { transform: 'translate(0, 0) scale(1.06) rotate(0deg)', opacity: 1, offset: 0.78 },
        { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
      ],
      { duration: travel, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'forwards' },
    );
    window.setTimeout(() => {
      card.classList.add('turned');
    }, Math.max(120, travel - 80));
    window.setTimeout(() => {
      land();
      card.classList.add('dissolve');
    }, travel + 160);
    window.setTimeout(() => card.remove(), DEAL_MS + 420);
  }

  /** Banknotes burst out of the room that was just voted on and fly to everyone who got paid. */
  private flyMoney(): void {
    const rec = this.rec;
    const room = this.root.querySelector<HTMLElement>('.room.now');
    if (!rec || !room || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const from = room.getBoundingClientRect();
    const sx = from.left + from.width / 2;
    const sy = from.top + from.height / 2;
    for (const id of this.crew) {
      if (!rec.paidK[id]) continue;
      const target = this.root.querySelector<HTMLElement>(`.mgr[data-id="${id}"] .mpay b`);
      if (!target) continue;
      const to = target.getBoundingClientRect();
      const dx = to.left + to.width / 2 - sx;
      const dy = to.top + to.height / 2 - sy;
      for (let n = 0; n < 7; n++) {
        const note = document.createElement('div');
        note.className = 'flynote';
        note.style.left = `${sx}px`;
        note.style.top = `${sy}px`;
        document.body.appendChild(note);
        const lift = -60 - Math.random() * 90;
        const side = (Math.random() - 0.5) * 120;
        const spin = (Math.random() - 0.5) * 900;
        note
          .animate(
            [
              { transform: 'translate(-50%, -50%) scale(0.3) rotate(0deg)', opacity: 0 },
              { transform: `translate(calc(-50% + ${side}px), calc(-50% + ${lift}px)) scale(1) rotate(${spin * 0.4}deg)`, opacity: 1, offset: 0.3 },
              { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.55) rotate(${spin}deg)`, opacity: 0.9 },
            ],
            { duration: 780 + Math.random() * 260, delay: n * 55, easing: 'cubic-bezier(0.3, 0, 0.3, 1)', fill: 'backwards' },
          )
          .finished.then(() => note.remove(), () => note.remove());
      }
    }
  }

  private payNow(): Partial<Record<ManagerId, number>> {
    return Object.fromEntries(this.crew.map((id) => [id, this.v.managers[id].payK]));
  }

  /** Roll each changed pay figure from its old value to its new one. */
  private countPay(ms = 650): void {
    this.root.querySelectorAll<HTMLElement>('[data-to]').forEach((el) => {
      const from = Number(el.dataset.from);
      const to = Number(el.dataset.to);
      if (from === to) return;
      el.classList.add(to > from ? 'up' : 'down');
      const start = performance.now();
      const tick = (now: number) => {
        if (!el.isConnected) return;
        const u = Math.min(1, (now - start) / ms);
        const eased = 1 - (1 - u) * (1 - u);
        el.textContent = money(Math.round((from + (to - from) * eased) / 5) * 5);
        if (u < 1) requestAnimationFrame(tick);
      };
      el.textContent = money(from);
      requestAnimationFrame(tick);
    });
  }

  private hintLine(): { text: string; cls: string } {
    const v = this.v;
    const slack = slackOf(v);
    if (v.over) {
      const text =
        v.outcome === 'sunk' ? 'The ship is gone.' : v.outcome === 'port' ? 'Made port.' : 'Everyone has abandoned ship.';
      return { cls: v.outcome === 'sunk' ? 'doom' : '', text };
    }
    if (isDoomed(v)) {
      return {
        cls: 'doom',
        text: `DOOMED: the vibe-coded leaks in the deck will take ${v.patchedDamageInDeck} hull, and ${v.hull} is left. She will sink. ${
          v.chopper === 'waiting'
            ? 'Get paid, then resign before the chopper goes.'
            : v.chopper === 'coming'
              ? 'The chopper comes after the first burst.'
              : 'The chopper has gone.'
        }`,
      };
    }
    // Day-one debt: at 6 and 8 the voyage's first vibe code grows the leak a size, so even a small one can cost hull.
    const grows = v.cleanStart && v.crew.length >= TUNING.firstVibeGrowsMinCrew;
    if (slack === 1) {
      return {
        cls: 'tight',
        text: grows
          ? 'One more medium or large vibe-coded leak dooms her. So would a small one: day-one debt grows it.'
          : 'One more medium or large vibe-coded leak dooms the ship. A small one costs pay, not hull.',
      };
    }
    return {
      cls: '',
      text: `Vibe code can still take ${slack - 1} more hull without dooming her. Medium 1, large 2, small 0 (pay only).${grows ? ' Day-one debt: first vibe code grows.' : ''}`,
    };
  }

  private coachLine(): string {
    if (!this.coaching || this.phase !== 'choose') return '';
    const v = this.v;
    let key = '';
    if (v.current?.kind === 'burst') key = 'burst';
    else if (v.turn === 1) key = 'first';
    else if (!isDoomed(v) && slackOf(v) === 1) key = 'tight';
    else if (v.managers[this.me].payK >= 250 && v.burstOdds > 0) key = 'rich';
    if (!key || (this.coachShown.has(key) && key !== this.lastCoach)) return '';
    this.coachShown.add(key);
    this.lastCoach = key;
    // The burst tip offers the chopper only while it is waiting; once it has flown, say so instead.
    const tip = key === 'burst' && v.chopper !== 'waiting' ? COACH.burstGone : COACH[key as keyof typeof COACH];
    return `<div class="coach">${tip}</div>`;
  }
  private lastCoach = '';

  private buildGameView(): {
    gameCls: string;
    jolt: boolean;
    topHtml: string;
    readHtml: string;
    shipCls: string;
    tilt: string;
    tiltWas: string;
    sink: string;
    sinkWas: string;
    topdeckHtml: string;
    rooms: Array<{
      id: string;
      name: string;
      cls: string;
      fx: string;
      kind: string;
      size: LeakSize;
      tick: string;
      dio: boolean;
      tagHtml: string;
      chipHtml: string;
      dmgHtml: string;
    }>;
    sunk: boolean;
    crewCount: number;
    crewHtml: string;
    promptHtml: string;
    summaryHtml: string;
  } {
    const v = this.v;
    const meState = v.managers[this.me];
    const hint = this.hintLine();
    // The hull points a burst has just taken flash as they go out, when its card lands.
    const struck = this.fresh && v.current?.kind === 'burst' ? v.damageOf(v.current.roomId) : 0;
    // Hull points already owed: a vibe-coded medium or large leak in the deck will burst (it can never
    // be engineered, and she cannot make port until it flips), so its hull is spent before it lands.
    // Owed points fill from the right in that leak's colour; the green ones left are the free slack.
    const owed: { size: LeakSize; room: string }[] = [];
    for (const id of v.drawPile) {
      if (!v.patched.has(id)) continue;
      for (let k = 0; k < v.damageOf(id); k++) owed.push({ size: v.sizes[id], room: ROOM_BY_ID[id].name });
    }
    owed.sort((a, b) => (a.size === b.size ? 0 : a.size === 'L' ? -1 : 1));
    const live = Math.max(0, v.hull);
    const claimOf = (i: number) => (i < live ? owed[live - 1 - i] : undefined);
    // The points a Vibe win on the leak showing would claim (previewed while Vibe is hovered).
    const pvClaim =
      this.phase === 'choose' && !this.rec && v.current?.kind === 'leak' && meState.status === 'aboard' ? v.damageIfVibed : 0;
    const free = Math.max(0, live - owed.length);
    const hull = Array.from({ length: TUNING.maxHull }, (_, i) => {
      const c = claimOf(i);
      const pv = !c && i < free && i >= free - pvClaim ? `pv-claim z-${v.sizeIfVibed}` : '';
      const tip = c
        ? `Owed: the ${c.room}'s vibe-coded ${SIZE_WORD[c.size].toLowerCase()} leak will take this point when it bursts`
        : i < live
          ? 'Free: vibe code can still take this point without dooming her'
          : 'Lost';
      return `<span class="pip ${i < live ? 'on' : ''} ${c ? `claim z-${c.size}` : ''} ${pv} ${i >= live && i < live + struck ? 'lost' : ''}" title="${tip}"></span>`;
    }).join('');
    const bad = v.patchedInDeck;
    // The vibe-coded cards still in the deck, largest first, coloured by size like the room chips.
    const bySize = { L: 0, M: 1, S: 2 } as const;
    const badSizes = v.drawPile.filter((id) => v.patched.has(id)).map((id) => v.sizes[id]).sort((a, b) => bySize[a] - bySize[b]);
    const deckCards =
      badSizes.map((z) => `<span class="dc bad z-${z}" title="${SIZE_WORD[z].toLowerCase()} vibe-coded leak"></span>`).join('') +
      Array.from({ length: v.drawPile.length - bad }, () => '<span class="dc"></span>').join('');
    const odds = v.burstOdds;
    const hullOdds = v.hullOdds;
    const riskHtml = (o: number, h: number, cls = '') =>
      `<div class="risk ${cls} ${h >= 0.5 ? 'hot' : h >= 0.25 ? 'warm' : ''}" title="The next card flipped: the chance it is a burst, and the chance that burst costs hull (a medium or large leak). Small bursts only cost pay.">
          <span>NEXT FLIP</span><div class="riskbar"><i class="hit" style="width:${Math.round(h * 100)}%"></i><i class="graze" style="width:${Math.round((o - h) * 100)}%"></i></div><b>${pct(o)} burst</b><em>${pct(h)} hull</em></div>`;
    // While the player is choosing on a leak, the top bar can preview each side winning (see the
    // pointer and focus handlers): Vibe puts the leak back in the deck, Engineer takes it out for good.
    const choosing = this.phase === 'choose' && !this.rec && v.current?.kind === 'leak' && meState.status === 'aboard';
    let pv = { deck: '', bad: '', risk: '', read: '' };
    if (choosing && v.current) {
      const z = v.sizeIfVibed;
      const d = v.damageIfVibed;
      const slackAfter = slackOf(v) - d;
      const doomedNow = isDoomed(v);
      const read =
        slackAfter <= 0
          ? { cls: 'doom', text: doomedNow ? `IF VIBE WINS: still doomed, the deck's vibe code would take ${v.patchedDamageInDeck + d} hull with ${v.hull} left.` : `IF VIBE WINS: DOOMED. The vibe-coded leaks would take ${v.patchedDamageInDeck + d} hull, and ${v.hull} is left. She would sink.` }
          : slackAfter === 1
            ? { cls: 'tight', text: `IF VIBE WINS: one more medium or large vibe-coded leak would doom her.` }
            : { cls: '', text: `IF VIBE WINS: she could still take ${slackAfter - 1} more hull of vibe code.` };
      pv = {
        deck: `<span class="dc bad z-${z} pv-patch ghost"></span>`,
        bad: `<b class="pv-patch">${bad + 1} will burst${v.patchedDamageInDeck + d ? `, ${v.patchedDamageInDeck + d} hull` : ''}</b>`,
        risk: riskHtml(v.oddsIfCurrent('patched'), v.hullOddsIfCurrent('patched'), 'pv-patch') + riskHtml(v.oddsIfCurrent('fixed'), v.hullOddsIfCurrent('fixed'), 'pv-fix'),
        read: `<div class="read pv-patch ${read.cls}">${read.text}</div><div class="read pv-fix ${hint.cls}">IF ENGINEER WINS: the leak is gone for good. ${hint.text}</div>`,
      };
    }

    const rooms = ROOMS.map((r) => {
      const st = v.rooms[r.id];
      const now = (v.current?.roomId ?? this.rec?.roomId) === r.id;
      const tag =
        st === 'leaking'
          ? 'LEAK!'
          : st === 'patched'
            ? v.inherited.has(r.id)
              ? 'INHERITED'
              : 'VIBE CODED'
            : st === 'fixed'
              ? 'ENGINEERED'
              : st === 'flooded'
                ? 'FLOODED'
                : '';
      // One-off effect for whatever just happened to this room.
      let fx = '';
      if (this.rec?.roomId === r.id && this.rec.kind === 'leak') fx = `fx-${this.rec.result}`;
      else if (this.fresh && v.current?.roomId === r.id) fx = v.current.kind === 'burst' ? 'fx-burst' : 'fx-leak';
      else if (this.fresh && v.outcome === 'sunk' && v.log[v.log.length - 1]?.roomId === r.id) fx = 'fx-burst';
      const dealing = this.deal && v.current?.roomId === r.id && !v.over;
      const z = v.sizes[r.id];
      // A vibe-coded room is a time bomb: its chip names the stake, and it ticks faster as the next flip gets riskier.
      const bomb = st === 'patched';
      const tick = bomb ? `${(2.4 - 1.8 * Math.min(1, odds * 2)).toFixed(2)}s` : '';
      const chipHtml = st === 'dry'
        ? ''
        : `<span class="rsize z-${z} ${bomb ? 'bomb' : ''} ${v.grown === r.id ? 'grown' : ''}" title="${v.grown === r.id ? 'day-one debt: grew a size when it was first vibe coded. ' : ''}${SIZE_WORD[z].toLowerCase()} leak: ${hullText(v.damageOf(r.id))}${z === 'S' ? ` and ${pct(TUNING.smallBurstLoss)} of pay` : ''} if its vibe code bursts">${SIZE_WORD[z]}${bomb ? ` · ${STAKE[z]}` : ''}</span>`;
      // The burst just flipped: what it cost floats up out of the room.
      const burstHere = this.fresh && v.current?.kind === 'burst' && v.current.roomId === r.id;
      let dmgHtml = '';
      if (burstHere) {
        const d = v.damageOf(r.id);
        const lost = v.burstLossK[this.me] ?? 0;
        const mine = d && v.burstAuthors.includes(this.me) ? ' · YOUR PATCH' : '';
        dmgHtml = `<div class="dmg" aria-hidden="true"><b class="${d ? 'hurt' : 'graze'}">${d ? `-${d} HULL` : 'NO HULL'}</b>${lost ? `<i>-${money(lost)}${mine}</i>` : ''}</div>`;
      }
      const dio = hasRoomDiorama(r.id);
      const cls = `room ${dio ? 'has-diorama' : ''} s-${st} ${st === 'dry' ? '' : `z-${z}`} ${bomb ? 'bomb' : ''} ${now ? 'now' : ''} ${dealing ? 'dealing' : fx}`.replace(/\s+/g, ' ').trim();
      return {
        id: r.id,
        name: r.name,
        cls,
        fx,
        kind: v.current?.kind ?? '',
        size: z,
        tick,
        dio,
        tagHtml: tag ? `<span class="rtag">${tag}</span>` : '',
        chipHtml,
        dmgHtml,
      };
    });

    const gone = this.crew.filter((id) => v.managers[id].status === 'left')
      .map((id) => `<img decoding="async" class="seat ${this.rec?.leavers.includes(id) ? 'new' : ''}" src="${PROFILES[id].portrait}" style="--c:${PROFILES[id].color}" alt="${PROFILES[id].name}" />`)
      .join('');

    // The managers still aboard stand on the top deck; anyone who has resigned is in the chopper.
    const hands = this.crew.map((id, i) => {
      if (v.managers[id].status !== 'aboard') return '';
      const voted = this.rec?.choices[id];
      // Right call: victory pose. Outvoted, or caught by a burst: defeat pose.
      const lost = (voted && this.rec?.paidK[id] === 0) || this.rec?.kind === 'burst' || v.current?.kind === 'burst';
      const mood = voted && this.rec?.paidK[id] ? 'cheer' : lost ? 'slump' : '';
      const pose = mood === 'cheer' ? 'win' : mood === 'slump' ? 'sad' : '0';
      return `<div class="deckhand ${id === this.me ? 'me' : ''} ${mood}" data-id="${id}" style="--c:${PROFILES[id].color};--h:${PROFILES[id].height};--i:${i};left:${deckLeft(i, this.crew.length)}%">
        ${voted ? `<i class="vb v-${voted}" style="animation-delay:${i * 0.16}s">${VOTE_ICON[voted]}</i>` : ''}
        <img decoding="async" src="assets/sprites/${id}_${pose}.webp" alt="" /><span>${id === this.me ? 'YOU' : PROFILES[id].name}</span></div>`;
    }).join('');

    const table = this.standings();
    const hopTo = table.leader && table.leader !== this.lastLeader ? table.leader : null;
    this.lastLeader = table.leader;
    const order = this.order.length === this.crew.length ? this.order : this.crew;
    const crewHtml = order.map((id) => this.managerHtml(id, table, hopTo)).join('');

    const jolt = this.fresh && (v.current?.kind === 'burst' || v.outcome === 'sunk');
    // The ship lists and settles by hull lost (a small burst jolts her but costs no hull).
    const lost = this.hullLost();
    const lostWas = Math.max(0, lost - (v.current?.kind === 'burst' ? v.damageOf(v.current.roomId) : 0));
    const shipCls = `ship ${v.outcome === 'sunk' ? 'sinking' : jolt ? 'lurch' : ''}`.trim();
    const pickup = this.rec?.leavers.length ? 'pickup' : '';
    const dealt = this.deal && !v.over ? 'dealt' : '';
    // Anyone who has just resigned walks along the deck to the pad before the chopper lifts off.
    const leaving = (this.rec?.leavers ?? [])
      .map((id) => {
        const i = this.crew.indexOf(id);
        return `<div class="deckhand leaving ${id === this.me ? 'me' : ''}" style="--c:${PROFILES[id].color};--h:${PROFILES[id].height};left:${deckLeft(i, this.crew.length)}%">
          <img decoding="async" src="assets/sprites/${id}_1.webp" alt="" /><span>${id === this.me ? 'YOU' : PROFILES[id].name}</span></div>`;
      })
      .join('');
    const ready = isDoomed(v) && !v.over && v.chopper === 'waiting' ? 'ready' : '';
    // The one chopper: not on the pad until the first burst (it lands then), and gone once it has flown.
    const landing = this.fresh && v.current?.kind === 'burst' && v.bursts === 1 && v.chopper === 'waiting' ? 'landing' : '';
    const away = !pickup && v.chopper !== 'waiting' && v.outcome !== 'sunk' ? 'away' : '';
    const padState = pickup ? '' : v.chopper === 'gone' ? 'gone' : v.chopper === 'coming' ? 'coming' : '';

    const topHtml = `
      <div class="pill">VOYAGE ${v.number}/${TUNING.voyages}</div>
      <div class="pill dim">PAY ×${v.hazardMult.toFixed(2).replace(/\.?0+$/, '')}</div>
      <div class="hull" title="Hull points. Green: free. Striped amber or red: already owed to a vibe-coded medium or large leak in the deck. Dark: lost.">HULL ${hull}</div>
      <div class="deck" title="Cards left in the deck. Coloured cards are vibe-coded leaks that will burst: red large (2 hull), amber medium (1 hull), green small (no hull).">DECK ${pv.deck}${deckCards || (pv.deck ? '' : '<i>empty</i>')}
        <b class="pv-deck">${v.drawPile.length ? `${bad} will burst${v.patchedDamageInDeck ? `, ${v.patchedDamageInDeck} hull` : ''}` : v.over ? '' : 'last card'}</b>${pv.bad}</div>
      <div class="pill chopper-${v.chopper}" title="${CHOPPER_TITLE[v.chopper]}">🚁 ${CHOPPER_LABEL[v.chopper]}</div>
      ${riskHtml(odds, hullOdds, 'pv-now pv-keep')}${pv.risk}
      <span class="grow"></span>
      ${this.seedLabel ? `<div class="pill dim">${esc(this.seedLabel)}</div>` : ''}
      <button class="icon" data-act="mute" title="Sound [M]">${isMuted() ? '🔇' : '🔊'}</button>`;
    const readHtml = `<div class="read pv-now ${hint.cls}">${hint.text}</div>${pv.read}`;
    const topdeckHtml = `
      ${hands}${leaving}
      <div class="pad ${ready} ${padState}"><div class="heli ${pickup} ${ready} ${landing} ${away}"><img decoding="async" class="chopper" src="assets/sprites/heli_empty.webp" alt="" /><i class="rotor"></i><i class="trotor"></i></div><div class="seats">${gone}</div></div>
      <div class="planks"><span class="hmark ${ready}">H</span></div>`;

    return {
      gameCls: `game ${jolt ? 'shake' : ''} ${dealt} ${this.arriving ? 'arrive' : ''}`.replace(/\s+/g, ' ').trim(),
      jolt,
      topHtml,
      readHtml,
      shipCls,
      tilt: `${(-1.7 * lost).toFixed(1)}deg`,
      tiltWas: `${(-1.7 * lostWas).toFixed(1)}deg`,
      sink: String(lost),
      sinkWas: String(lostWas),
      topdeckHtml,
      rooms,
      sunk: v.outcome === 'sunk',
      crewCount: this.crew.length,
      crewHtml,
      promptHtml: this.promptHtml(meState.payK),
      summaryHtml: this.phase === 'summary' ? this.summaryHtml() : '',
    };
  }

  private renderGameViewHtml(view: ReturnType<App['buildGameView']>): string {
    const roomsHtml = view.rooms
      .map(
        (r) => `<div class="${r.cls}" data-room="${r.id}" data-fx="${r.fx}" data-kind="${r.kind}" data-size="${r.size}" style="${r.tick ? `--tick:${r.tick}` : ''}">
          ${r.dio ? renderRoomDiorama(r.id) : ''}
          <div class="water"><i class="bubbles"></i></div><div class="spray"></div><div class="tape"></div><div class="weld"></div><i class="actor"></i>
          <span class="rname">${r.name}</span>${r.tagHtml}${r.chipHtml}${r.dmgHtml}
        </div>`,
      )
      .join('');
    return `<div class="${view.gameCls}">
      ${view.jolt ? '<div class="alarm"></div>' : ''}
      <header class="top">${view.topHtml}</header>
      ${view.readHtml}
      <main class="board">
        <section class="${view.shipCls}" style="--tilt:${view.tilt};--tilt-was:${view.tiltWas};--sink:${view.sink};--sink-was:${view.sinkWas}">
          <div class="topdeck">${view.topdeckHtml}</div>
          <div class="rooms">${roomsHtml}</div>
          ${view.jolt ? '<i class="groan"></i>' : ''}
        </section>
        ${view.sunk ? '<div class="sunkspot"><i></i><i></i></div>' : ''}
        <aside class="crew" data-n="${view.crewCount}" style="--n:${view.crewCount}">${view.crewHtml}</aside>
      </main>
      <footer class="prompt">${view.promptHtml}</footer>
      ${view.summaryHtml}
    </div>`;
  }

  /**
   * Patch the live Voyage DOM in place across turns/votes/reveals without destroying the 9 room
   * diorama subtrees (~75 `<img>` nodes + all continuous sway/valve/water animations) or `.ship`.
   */
  private patchGameDom(view: ReturnType<App['buildGameView']>): boolean {
    const game = this.root.querySelector<HTMLElement>(':scope > .game');
    const top = game?.querySelector<HTMLElement>(':scope > .top');
    const board = game?.querySelector<HTMLElement>(':scope > .board');
    const ship = board?.querySelector<HTMLElement>(':scope > .ship');
    const topdeck = ship?.querySelector<HTMLElement>(':scope > .topdeck');
    const roomsEl = ship?.querySelector<HTMLElement>(':scope > .rooms');
    const crewEl = board?.querySelector<HTMLElement>(':scope > .crew');
    const promptEl = game?.querySelector<HTMLElement>(':scope > .prompt');
    if (!game || !top || !board || !ship || !topdeck || !roomsEl || !crewEl || !promptEl) return false;
    if (roomsEl.children.length !== view.rooms.length) return false;

    // 1. Game container classes & alarm flash
    const wasShaking = game.classList.contains('shake');
    if (view.jolt && wasShaking) {
      game.classList.remove('shake');
      void game.offsetWidth;
    }
    game.className = view.gameCls;
    delete game.dataset.pv;
    game.querySelectorAll(':scope > .alarm').forEach((el) => el.remove());
    if (view.jolt) {
      const alarm = document.createElement('div');
      alarm.className = 'alarm';
      top.before(alarm);
    }

    // 2. Top bar & read-line previews
    top.innerHTML = view.topHtml;
    game.querySelectorAll(':scope > .read').forEach((el) => el.remove());
    top.insertAdjacentHTML('afterend', view.readHtml);

    // 3. Ship hull state (preserves SeaBackdrop's live translate/rotate styles!)
    const wasLurch = ship.classList.contains('lurch');
    if (view.jolt && wasLurch) {
      ship.classList.remove('lurch');
      void ship.offsetWidth;
    }
    ship.className = view.shipCls;
    ship.style.setProperty('--tilt', view.tilt);
    ship.style.setProperty('--tilt-was', view.tiltWas);
    ship.style.setProperty('--sink', view.sink);
    ship.style.setProperty('--sink-was', view.sinkWas);

    topdeck.innerHTML = view.topdeckHtml;

    ship.querySelectorAll(':scope > .groan').forEach((el) => el.remove());
    if (view.jolt) {
      const groan = document.createElement('i');
      groan.className = 'groan';
      ship.appendChild(groan);
    }

    // 4. Patch each room's classes & metadata in place — .rstage and .water stay untouched!
    for (const r of view.rooms) {
      const roomEl = roomsEl.querySelector<HTMLElement>(`:scope > .room[data-room="${r.id}"]`);
      if (!roomEl) return false;
      roomEl.className = r.cls;
      roomEl.dataset.fx = r.fx;
      roomEl.dataset.kind = r.kind;
      roomEl.dataset.size = r.size;
      if (r.tick) roomEl.style.setProperty('--tick', r.tick);
      else roomEl.style.removeProperty('--tick');

      roomEl.querySelectorAll(':scope > .rtag, :scope > .rsize, :scope > .dmg').forEach((el) => el.remove());
      const meta = r.tagHtml + r.chipHtml + r.dmgHtml;
      if (meta) roomEl.insertAdjacentHTML('beforeend', meta);
    }

    // 5. Sunk bubble spot, crew sidebar, prompt footer, and summary modal
    const existingSpot = board.querySelector(':scope > .sunkspot');
    if (view.sunk && !existingSpot) {
      ship.insertAdjacentHTML('afterend', '<div class="sunkspot"><i></i><i></i></div>');
    } else if (!view.sunk && existingSpot) {
      existingSpot.remove();
    }

    crewEl.dataset.n = String(view.crewCount);
    crewEl.style.setProperty('--n', String(view.crewCount));
    crewEl.innerHTML = view.crewHtml;
    promptEl.innerHTML = view.promptHtml;

    game.querySelectorAll(':scope > .modal').forEach((el) => el.remove());
    if (view.summaryHtml) game.insertAdjacentHTML('beforeend', view.summaryHtml);

    return true;
  }

  private managerHtml(id: ManagerId, table: ReturnType<App['standings']>, hopTo: ManagerId | null): string {
    const v = this.v;
    const m = v.managers[id];
    const p = PROFILES[id];
    const mine = id === this.me;
    const vote = this.rec?.choices[id];
    const slot = (this.order.length ? this.order : this.crew).indexOf(id);
    const statusBadge =
      m.status === 'left' ? 'RESIGNED' : m.status === 'sunk' ? 'SUNK' : m.status === 'port' ? 'PORT' : '';
    const badge = vote
      ? `<div class="mvote v-${vote}" style="animation-delay:${slot * 0.16}s">${VOTE_LABEL[vote]}</div>`
      : statusBadge
        ? `<div class="mvote v-${m.status}">${statusBadge}</div>`
        : this.phase === 'choose'
          ? `<div class="mvote v-wait">${mine ? 'YOUR VOTE' : 'VOTING…'}</div>`
          : '';
    const d = this.fx[id];
    const outvoted = vote && this.rec?.paidK[id] === 0;
    const fx = d
      ? `<div class="mfx ${d > 0 ? 'plus' : 'minus'}">${d > 0 ? '+' : ''}${money(d)}</div>`
      : outvoted
        ? '<div class="mfx minus">OUTVOTED</div>'
        : '';
    const say = this.speech[id] ? `<div class="msay">${esc(this.speech[id]!)}</div>` : '';
    const total = this.career.totals[id];
    // Standing: a crown for the sole leader, a rank for everyone else, once anyone has any money.
    const lead = table.leader === id;
    const rank = table.anyMoney
      ? `<span class="mrank ${lead ? 'lead' : ''} ${hopTo === id ? 'hop' : ''}" title="${lead ? 'Leading' : `Rank ${table.rank[id]}`}">${lead ? '👑' : `#${table.rank[id]}`}</span>`
      : '';
    // The player's own card: where resigning right now would leave them.
    const hint =
      mine && this.phase === 'choose' && m.status === 'aboard' && m.payK > 0
        ? v.canResign
          ? `<div class="mhint">Resign now → bank ${money(m.payK)}, #${this.rankIfResign()} of ${this.crew.length}</div>`
          : `<div class="mhint">${v.chopper === 'coming' ? 'No chopper until the first burst' : 'Chopper gone: aboard to the end'}</div>`
        : '';
    // A burst rocks every card still aboard; the winning side of a vote glows as it is paid.
    const hit = this.fresh && ((v.current?.kind === 'burst' && m.status === 'aboard') || m.status === 'sunk');
    const won = this.payout && (this.rec?.paidK[id] ?? 0) > 0;
    return `<div class="mgr st-${m.status} ${mine ? 'me' : ''} ${hit ? 'hit' : ''} ${won ? 'won' : ''}" data-id="${id}" style="--c:${p.color}">
      <span class="pic"><img decoding="async" src="${p.portrait}" alt="" style="${breathDelay(this.crew.indexOf(id))}" /></span>${rank}
      <div class="minfo">
        <div class="mname">${p.name} <em>${mine ? 'YOU' : TEMPERAMENTS[id].title}</em></div>
        ${mine ? hint : `<div class="mtell" title="${esc(TEMPERAMENTS[id].tell)}">${esc(TEMPERAMENTS[id].tell)}</div>`}
        <div class="mpay">
          <span class="stat"><small>${m.status === 'aboard' ? 'AT RISK' : 'THIS VOYAGE'}</small>${m.status === 'aboard' ? `<b data-from="${this.prevPay?.[id] ?? m.payK}" data-to="${m.payK}">${money(m.payK)}</b>` : `<b>${money(m.bankedK)}</b>`}</span>
          <span class="stat"><small>BANKED</small><i>${money(total)}</i></span>
        </div>
      </div>
      ${badge}${fx}${say}
    </div>`;
  }

  /**
   * Everyone who resigned this voyage flies past in turn, in the order they left: each in the open
   * door of a chopper, nose first, with their pay trailing behind.
   */
  private flybyHtml(): string {
    const left = this.v.log.flatMap((rec) => rec.leavers);
    if (!left.length) return '';
    const bills = Array.from({ length: 7 }, (_, i) => `<i class="bill" style="--n:${i}"></i>`).join('');
    return left
      .map(
        (id, k) => `<div class="flyby of${left.length}" style="--k:${k};--c:${PROFILES[id].color}"><div class="flybob">
      <img decoding="async" class="fuselage" src="assets/sprites/heli_empty.webp" alt="" />
      <div class="cabin"><img decoding="async" class="rider" src="assets/sprites/${id}_seat_a.webp" style="--rh:${SEAT_HEIGHT[id] / 435}" alt="" /></div>
      <i class="rotor"></i><i class="trotor"></i>${bills}
      <b class="flyname">${id === this.me ? 'YOU' : PROFILES[id].name} · ${money(this.v.managers[id].bankedK)}</b>
    </div></div>`,
      )
      .join('');
  }

  /** The player's own figure, which pops up over a choice button while it is hovered or focused. */
  private peek(pose: string): string {
    return `<span class="peek"><img decoding="async" src="assets/sprites/${this.me}_${pose}.webp" alt="" /></span>`;
  }

  private promptHtml(myPay: number): string {
    const v = this.v;
    if (this.phase === 'summary') return '';
    if (this.rec) return this.revealHtml(this.rec);
    const room = v.current ? ROOM_BY_ID[v.current.roomId].name : '';
    if (this.phase === 'watch') {
      return `<div class="ptext"><h3>You resigned with ${money(v.managers[this.me].bankedK)}.</h3>
        <p>${v.current?.kind === 'burst' ? `The ${room} vibe code has burst.` : `A leak in the ${room}.`} Watching the rest of the voyage…</p></div>
        <div class="choices"><button class="choice go" data-act="skip"><kbd>Space</kbd><b>SKIP</b><span>Jump to the result</span></button></div>`;
    }
    const pv = v.preview(this.me);
    const alone = v.aboard.length === 1;
    const bonus = v.portBonusFor(this.me);
    const leave = v.canResign
      ? `<button class="choice leave" data-act="choose" data-c="leave">${this.peek('1')}<kbd>3</kbd><i class="ico">🚁</i><b>RESIGN</b>
      <span>Bank ${money(myPay)}</span><small>One trip: everyone resigning now${bonus ? ` · gives up ${money(bonus)} port bonus` : ''}</small></button>`
      : `<button class="choice leave off" disabled><kbd>3</kbd><i class="ico">🚁</i><b>RESIGN</b>
      <span>${v.chopper === 'coming' ? 'No chopper yet' : 'Chopper gone'}</span><small>${v.chopper === 'coming' ? 'It comes after the first burst.' : 'It has flown. You are aboard to the end.'}</small></button>`;
    if (v.current?.kind === 'burst') {
      const lost = v.burstLossK[this.me] ?? 0;
      const inherited = v.inherited.has(v.current.roomId);
      return `<div class="ptext burst"><h3>${inherited ? 'INHERITED ' : ''}${SIZE_WORD[v.sizes[v.current.roomId]]} BURST: the ${room} floods</h3>
        <p>Hull ${v.hull}/${TUNING.maxHull}. ${this.burstLossText(lost)} Pay is now ×${v.hazardMult.toFixed(2).replace(/\.?0+$/, '')}.</p>
        ${this.coachLine()}</div>
        <div class="choices"><button class="choice stay" data-act="choose" data-c="stay">${this.peek('0')}<kbd>1</kbd><i class="ico">⚓</i><b>STAY</b>
          <span>Keep earning</span><small>Next flip ${pct(v.burstOdds)} burst${myPay ? ` · if she sinks: -${money(myPay)}` : `, ${pct(v.hullOdds)} hull`}</small></button>${leave}</div>`;
    }
    const portBonus = Math.round(TUNING.portBonusPerFixK * v.payMult);
    const rule = alone
      ? 'You are alone aboard: your vote decides.'
      : 'Secret vote. Majority decides; only the winning side is paid. Ties go to Engineer.';
    const size = v.current ? v.sizes[v.current.roomId] : 'M';
    // Day-one debt: the first vibe code of a voyage at 6 or 8 grows the leak, so its stakes are at the grown size.
    const grows = v.growsIfVibed;
    const dmg = v.damageIfVibed;
    // Your own stake in dollars: if Vibe wins with your vote, what its burst would cost you (as its
    // vibe coder) on the pay you would then hold; or, if it dooms her, everything you would hold.
    const ifWon = myPay + pv.patchK;
    const share = v.sizeIfVibed === 'S' ? TUNING.smallBurstLoss : TUNING.burstBlameShare;
    const dooms = !isDoomed(v) && slackOf(v) - dmg <= 0;
    const vibeStake = dooms
      ? v.chopper === 'gone'
        ? `Dooms her: you sink with ${money(ifWon)}`
        : `Dooms her: ${money(ifWon)} sinks with you unless you resign`
      : `Its burst: ${hullText(dmg)}, about -${money(Math.round(ifWon * share))} to you`;
    const growNote = grows ? `<p class="grows"><b>DAY-ONE DEBT:</b> the first vibe code this voyage grows this leak to <b>${SIZE_WORD[v.sizeIfVibed]}</b>.</p>` : '';
    const pvOdds = (r: 'patched' | 'fixed') => `If it wins, next flip: ${pct(v.oddsIfCurrent(r))} burst, ${pct(v.hullOddsIfCurrent(r))} hull.`;
    return `<div class="ptext"><h3>${SIZE_WORD[size]} LEAK in the ${room}</h3>${growNote || `<p>${rule}</p>`}${this.coachLine()}</div>
      <div class="choices">
        <button class="choice patch" data-act="choose" data-c="patch" title="${pvOdds('patched')}">${this.peek('2')}<kbd>1</kbd><i class="ico">${pxIcon('ico_vibe')}</i><b>VIBE</b>
          <span>+${money(pv.patchK)} if it wins</span><small>${grows ? `Day-one debt: grows to ${SIZE_WORD[v.sizeIfVibed]}. ` : 'Back in the deck. '}${vibeStake}</small></button>
        <button class="choice fix" data-act="choose" data-c="fix" title="${pvOdds('fixed')}">${this.peek('0')}<kbd>2</kbd><i class="ico">${pxIcon('ico_fix')}</i><b>ENGINEER</b>
          <span>+${money(pv.fixK)} if it wins</span><small>${v.cleanStart ? 'Clean start pay. ' : ''}Gone for good, no burst · +${money(portBonus)} at port</small></button>
        ${leave}
      </div>`;
  }

  /** The result of a vote in words: a headline, the detail, and the two together for screen readers. */
  private revealText(rec: TurnRecord): { head: string; body: string; cls: string; spoken: string } {
    const room = ROOM_BY_ID[rec.roomId].name;
    const voters = this.crew.filter((id) => rec.choices[id]);
    const patch = voters.filter((id) => rec.choices[id] === 'patch');
    const fix = voters.filter((id) => rec.choices[id] === 'fix');
    const pay = (ids: ManagerId[]) => money(rec.paidK[ids[0]] ?? 0);
    let head = '';
    let body = '';
    let cls = '';
    if (rec.kind === 'burst') {
      const stay = voters.filter((id) => rec.choices[id] === 'stay');
      head = stay.length ? `${names(stay, this.me)} ${stay.length === 1 && stay[0] !== this.me ? 'stays' : 'stay'} aboard` : 'Nobody stays';
    } else if (rec.result === 'patched') {
      cls = 'patch';
      head = `VIBE CODED ${patch.length}–${fix.length}`;
      const grew = this.v.grown === rec.roomId && this.v.log.find((r) => r.result === 'patched') === rec;
      body = `${names(patch, this.me)} +${pay(patch)}. The ${room} leak goes back in the deck${grew ? `, grown to ${SIZE_WORD[this.v.sizes[rec.roomId]]} (day-one debt)` : ''}.`;
      if (fix.length) body += ` ${names(fix, this.me)} ${fix.length === 1 && fix[0] !== this.me ? 'gets' : 'get'} nothing.`;
    } else if (rec.result === 'fixed') {
      cls = 'fix';
      head = fix.length === patch.length ? `TIED ${fix.length}–${patch.length}: ENGINEERED` : `ENGINEERED ${fix.length}–${patch.length}`;
      body = `${names(fix, this.me)} +${pay(fix)}. The ${room} is properly fixed.`;
      if (patch.length) body += ` ${names(patch, this.me)} ${patch.length === 1 && patch[0] !== this.me ? 'gets' : 'get'} nothing.`;
    } else {
      head = 'Everyone resigned';
      body = `The ${room} is left to flood.`;
    }
    if (rec.leavers.length) {
      body += ` ${names(rec.leavers, this.me)} ${rec.leavers.length === 1 && rec.leavers[0] !== this.me ? 'resigns' : 'resign'}.`;
    }
    const said = head === head.toUpperCase() ? head.charAt(0) + head.slice(1).toLowerCase() : head;
    const spoken = `${said}. ${body}`.trim();
    return { head, body, cls, spoken };
  }

  private revealHtml(rec: TurnRecord): string {
    const { head, body, cls } = this.revealText(rec);
    const voters = this.crew.filter((id) => rec.choices[id]);
    const patch = voters.filter((id) => rec.choices[id] === 'patch');
    const fix = voters.filter((id) => rec.choices[id] === 'fix');
    const watching = this.phase === 'watch';
    const faces = (ids: ManagerId[]) =>
      ids.map((id) => `<img decoding="async" src="${PROFILES[id].portrait}" style="--c:${PROFILES[id].color}" alt="" />`).join('');
    const tally =
      rec.kind === 'leak' && patch.length + fix.length > 0
        ? `<div class="tally">
            <div class="side patch ${rec.result === 'patched' ? 'win' : 'lose'}"><b>${patch.length}</b><span>${pxIcon('ico_vibe', 'px-ico-sm')}VIBE</span><div class="faces">${faces(patch)}</div></div>
            <div class="side fix ${rec.result === 'fixed' ? 'win' : 'lose'}"><b>${fix.length}</b><span>${pxIcon('ico_fix', 'px-ico-sm')}ENGINEER</span><div class="faces">${faces(fix)}</div></div>
          </div>`
        : '';
    return `<div class="ptext result ${cls}"><h3>${head}</h3>${tally}<p>${body}</p></div>
      <div class="choices"><button class="choice go" data-act="${watching ? 'skip' : 'next'}"><kbd>Space</kbd>
        <b>${watching ? 'SKIP' : 'NEXT'}</b><span>${watching ? 'Jump to the result' : 'Flip the next card'}</span></button></div>`;
  }

  /** What happened to the managers who stayed after the player left. */
  private missedLine(): string {
    const v = this.v;
    if (!this.leftAt) return '';
    const later = this.crew.filter((id) => id !== this.me && (v.managers[id].leftOnTurn ?? 99) > this.leftAt!.turn);
    if (!later.length) return 'Nobody stayed longer than you.';
    const drowned = later.filter((id) => v.managers[id].status === 'sunk');
    if (drowned.length) {
      return `${v.turn - this.leftAt.turn} ${v.turn - this.leftAt.turn === 1 ? 'flip' : 'flips'} after you resigned, the ship sank. ${names(drowned, this.me)} lost everything. Good call.`;
    }
    let best: ManagerId | null = null;
    let gain = 0;
    for (const id of later) {
      const g = v.managers[id].bankedK - this.leftAt.pays[id];
      if (g > gain) {
        gain = g;
        best = id;
      }
    }
    return best
      ? `After you resigned, ${PROFILES[best].name} earned another ${money(gain)}. That was on the table.`
      : 'Nobody earned a cent more after you resigned. Perfect timing.';
  }

  private summaryHtml(): string {
    const v = this.v;
    const m = v.managers[this.me];
    const last = v.log[v.log.length - 1];
    let head = '';
    let sub = '';
    let cls = '';
    let icon = '';
    // Which ambient scene plays behind the sheet: bubbles, golden sparks or the chopper leaving.
    let scene = '';
    if (m.status === 'sunk') {
      cls = 'bad';
      icon = '🌊';
      scene = 'sunk';
      head = 'You went down with the ship';
      sub = `The ${v.inherited.has(last.roomId) ? "last team's " : ''}${ROOM_BY_ID[last.roomId].name} vibe code burst and that was the last of the hull. ${money(m.payK)} lost.`;
    } else if (m.status === 'port') {
      cls = 'good';
      icon = '⚓';
      scene = 'port';
      head = `Made port with ${money(m.bankedK)}`;
      sub = `Every leak dealt with. The ship somehow survives another voyage.${m.portBonusK ? ` Your Engineer votes earned a ${money(m.portBonusK)} port bonus.` : ''}`;
    } else {
      cls = v.outcome === 'sunk' ? 'good' : '';
      icon = '🚁';
      scene = 'flight';
      head = `You resigned with ${money(m.bankedK)}`;
      sub = v.outcome === 'sunk' ? 'The ship went down behind you.' : v.outcome === 'port' ? 'The ship made port without you.' : 'Everyone abandoned ship.';
    }
    const rank = this.career.ranking();
    const medals = ['🥇', '🥈', '🥉'];
    const rows = rank
      .map((id, i) => {
        const s = v.managers[id];
        const total = this.career.totals[id];
        const res =
          s.status === 'sunk'
            ? `<span class="neg">SUNK · lost ${money(s.payK)}</span>`
            : `<span class="pos">+${money(s.bankedK)}</span> <i>${s.status === 'port' ? `made port${s.portBonusK ? ` (${money(s.portBonusK)} bonus)` : ''}` : `resigned on flip ${s.leftOnTurn}`}</i>`;
        const say = this.speech[id] ? `<q>${esc(this.speech[id]!)}</q>` : '';
        return `<div class="srow ${id === this.me ? 'me' : ''} ${s.status === 'sunk' ? 'lost' : ''}" style="--c:${PROFILES[id].color};--i:${i}">
          <span class="medal">${medals[i] || i + 1}</span>
          <span class="pic"><img decoding="async" src="${PROFILES[id].portrait}" alt="" style="${breathDelay(i)}" /></span>
          <div class="who"><b>${id === this.me ? 'You' : PROFILES[id].name}</b>${say}</div>
          <div class="res">${res}</div>
          <div class="tot"><b data-from="${total - s.bankedK}" data-to="${total}">${money(total)}</b><i>career</i></div>
        </div>`;
      })
      .join('');
    const done = this.career.finished;
    return `<div class="modal scene-${scene}">
      <div class="ambient"></div>
      ${this.flybyHtml()}
      <div class="sheet ${cls}">
        <div class="kicker">VOYAGE ${v.number} OF ${TUNING.voyages} · ${v.outcome === 'sunk' ? 'SUNK' : v.outcome === 'port' ? 'MADE PORT' : 'ABANDONED'}</div>
        <h2><span class="bigicon">${icon}</span>${head}</h2><p>${sub}</p>
        ${this.leftAt ? `<p class="missed">${this.missedLine()}</p>` : ''}
        <div class="srows">${rows}</div>
        <button class="choice go wide" data-act="after"><kbd>Space</kbd><b>${done ? 'FINAL RESULT' : `VOYAGE ${v.number + 1}`}</b>
          <span>${done ? 'See who is richest' : `Pay ×${1 + TUNING.voyagePayStep * v.number}, ${TUNING.legacyPatches[v.number] === 1 ? '1 vibe-coded leak' : `${TUNING.legacyPatches[v.number] ?? 0} vibe-coded leaks`} inherited from the last team`}</span></button>
      </div>
    </div>`;
  }

  private finalHtml(): string {
    const rank = this.career.ranking();
    const place = rank.indexOf(this.me) + 1;
    const total = this.career.totals[this.me];
    const won = this.wonLast;
    const ord = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][place - 1];
    const leader = rank[0];
    // Podium order on screen: second, first, third, then the rest. The winner celebrates; the rest are beaten.
    const stand = [1, 0, ...rank.map((_, r) => r).slice(2)]
      .map((r) => {
        const id = rank[r];
        const voyages = this.career.history.map((h) => (h.bankedK[id] ? money(h.bankedK[id]) : '✕')).join(' · ');
        return `<div class="stand p${r + 1} ${r === rank.length - 1 ? 'last' : ''} ${id === this.me ? 'me' : ''}" style="--c:${PROFILES[id].color};--h:${PROFILES[id].height}">
          <img decoding="async" class="champ" data-id="${id}" data-rank="${r}" src="assets/sprites/${id}_${r === 0 ? 'win' : 'sad'}.webp" alt="" />
          <div class="block"><span class="place">${r + 1}</span>
            <b>${id === this.me ? 'You' : PROFILES[id].name}</b>
            <strong data-from="0" data-to="${this.career.totals[id]}">${money(this.career.totals[id])}</strong>
            <small>${voyages}</small>
          </div>
        </div>`;
      })
      .join('');
    const line = won
      ? `Richest off the ship with ${money(total)}`
      : `${PROFILES[leader].name} out-earned you: ${money(this.career.totals[leader])} to your ${money(total)}`;
    return `<div class="final ${won ? 'won' : 'lost'}">
      <div class="final-banner">
        <i class="rv a"></i><i class="rv b"></i><i class="rv c"></i><i class="rv d"></i>
        <small>★ CAREER OVER · ${ord} OF ${rank.length} ★</small>
        <h1>${won ? 'VICTORY' : 'DEFEAT'}</h1>
        <em>${line}</em>
      </div>
      <div class="final-bottom">
        <div class="podium" style="--n:${this.crew.length}">${stand}</div>
        <div class="final-actions">
          <button class="choice go" data-act="again"><kbd>Space</kbd><b>PLAY AGAIN</b><span>Same manager, new voyages</span></button>
          <button class="choice leave" data-act="title"><b>CHANGE MANAGER</b><span>Back to the title</span></button>
        </div>
        <div class="final-record">Careers ${this.stats.careers} · Wins ${this.stats.wins} · Best ${money(this.stats.bestK)}</div>
      </div>
    </div>`;
  }
}
