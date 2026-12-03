import {
  ALL_MANAGER_IDS,
  CAMPAIGN_SHIPS,
  CPU_PERSONA_CATALOG,
  DECK_CARD_CATALOG,
  GADGET_CATALOG,
  LOOT_ITEM_CATALOG,
  PERK_CATALOG,
  RIVAL_PROFILES,
} from '../content/satire';
import { CareerManager } from '../core/CareerManager';
import { GameSimulation } from '../core/GameSimulation';
import {
  DeckCardId,
  MAX_ROOM_WATER,
  ManagerId,
  PerkDef,
  PerkId,
  RoomState,
  StationKind,
} from '../core/types';
import { EndScreenShowcase } from './EndScreenShowcase';
import type {
  GameSpeedPreset,
  HoverInspectPayload,
  RoomQuickMenuPayload,
  TurnBannerState,
  TurnLogLine,
  WorldHudAnchorsPayload,
  WorldRoomAnchor,
} from './HudContracts';
import {
  PixelIconId,
  cleanHudText,
  getCardPixelIcon,
  getGadgetPixelIcon,
  getLootPixelIcon,
  renderPixelIcon,
} from './PixelIcons';
import { sfx } from './SoundFX';
import { TitleScreen, TitleSubView } from './TitleScreen';

const UI_ICONS = {
  undo: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4L2 7.5 5.5 11"/><path d="M2.5 7.5h6.5a4 4 0 1 1 0 8H7"/></svg>`,
  soundOn: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6h2.8L9 3v10L5.3 10H2.5V6z"/><path d="M11.5 5.5a3.5 3.5 0 0 1 0 5m2-7a6 6 0 0 1 0 9"/></svg>`,
  soundOff: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6h2.8L9 3v10L5.3 10H2.5V6z"/><path d="M11.5 6l3.5 4m0-4l-3.5 4"/></svg>`,
  home: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.2 7.4L8 2.5l5.8 4.9"/><path d="M4 6.2V13h8V6.2"/></svg>`,
};

export type {
  GameSpeedPreset,
  HoverInspectPayload,
  RoomQuickMenuOption,
  RoomQuickMenuPayload,
  TurnBannerState,
  TurnLogLine,
  WorldHudAnchorsPayload,
  WorldRoomAnchor,
} from './HudContracts';

/** First-voyage coachmarks are shown once; this flag lives next to the other `ss_synergy_*` keys. */
const COACH_DONE_KEY = 'ss_synergy_tour_done_v4';
const TICKER_MAX_LINES = 3;

type RoomActionKind = 'walk' | 'station' | 'fix' | 'shortcut' | 'blame' | 'card';

/**
 * One thing the player can do in / to a room, with its FULL cost. Built once from the
 * simulation and rendered both as a world chip and as a quick-menu row.
 *  - ready:   affordable right now (walks there first when `mp` > 0)
 *  - hustle:  legal, but the walk needs more MP than the player has; Hustling covers it
 *  - blocked: not possible this turn (`note` says why)
 */
interface RoomActionView {
  act: RoomActionKind;
  key: string;
  tone: 'walk' | 'station' | 'fix' | 'ai' | 'blame' | 'card';
  icon: string;
  label: string;
  /** Chip face, e.g. "FIX". */
  short: string;
  /** Short payoff for the chip face, e.g. "+$145K". */
  payoff: string;
  /** Reward line for the quick menu and the chip tooltip. */
  detail: string;
  tradeoff?: string;
  /** MP to walk into position (0 when already there, 99 when cut off). */
  mp: number;
  ap: number;
  state: 'ready' | 'hustle' | 'blocked';
  /** Why it is not ready, e.g. "Needs 6 MP (you have 4) · Hustle?". */
  note: string;
  /** Walk only: the whole route is unaffordable but the player can start along it. */
  partial?: boolean;
  /** Station only: who already used it this round. */
  claimedBy?: ManagerId | null;
  handUid?: string;
  danger?: boolean;
}

const STATION_PIXEL_ICON: Record<StationKind, PixelIconId> = {
  recruiter_call: 'call',
  captains_log: 'lens',
  stake_seat: 'chopper',
  stage_demo: 'megaphone',
  ai_demo: 'chip',
  reassign: 'bolt',
  remote_hotfix: 'wrench',
  double_shot: 'network',
  harden: 'shield',
  deep_fix: 'gear',
  run_pump: 'droplet',
  cargo_crates: 'briefcase',
};

/** Escape text that is dropped into a double-quoted HTML attribute (tooltips). */
function attr(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export interface HudCallbacks {
  onSelectCharacterPreview: (playerId: ManagerId) => void;
  onStartCareerRun: (startShipIndex: number, playerId: ManagerId) => void;
  onEndSprint: () => void;
  onUndo: () => void;
  onResetSprint: () => void;
  onHustle: () => void;
  onWalkHelipad: () => void;
  onWalkToRoom: (roomId: string) => void;
  onPlayCardOnRoom: (handUid: string, roomId: string) => void;
  onDirectPrincipledFix: (roomId: string) => void;
  onDirectAiShortcut: (roomId: string) => void;
  onDirectGitBlame: (roomId: string) => void;
  onPledgeSaveShip: () => void;
  /** Use a room's Station Action (the scene walks there first when MP allows). */
  onUseStation: (roomId: string) => void;
  /** Jump to the end of rival-turn / ship-phase playback. */
  onSkipRivalTurns: () => void;
  onUseGadget: () => void;
  onUseLoot: () => void;
  onTogglePinCard: (handUid: string) => void;
  onCycleGameSpeed: () => GameSpeedPreset;
  getGameSpeed: () => GameSpeedPreset;
  onBeginCardDrag: (handUid: string) => void;
  onMoveCardDrag: (clientX: number, clientY: number) => void;
  onEndCardDrag: (clientX: number, clientY: number) => boolean;
  onToggleBeautifyFx?: () => boolean;
  onHoverRival: (id: ManagerId | null) => void;
  onHoverMoveGauge: (hovering: boolean) => void;
  onSelectHandCard: (handUid: string) => void;
  onCancelHandSelection: () => void;
  onHoverHandCard: (handUid: string | null) => void;
  getSelectedHandUid: () => string | null;
  onCompletePerkDraft: (freePerkId: PerkId, upgradedCardId?: DeckCardId) => void;
  onRestartFromPostMortem: () => void;
  onSwitchCharacterFromPostMortem: () => void;
  onOverlayInputBlockChange?: (blocked: boolean) => void;
}

export class HudController {
  private root: HTMLElement;
  private crewPlaqueEl!: HTMLElement;
  private topRightPillEl!: HTMLElement;
  private bridgeConsoleEl!: HTMLElement;
  private worldLayerEl!: HTMLElement;
  private helipadGantryEl!: HTMLElement;
  private keelPlaqueEl!: HTMLElement;
  private roomChipsLayerEl!: HTMLElement;
  private roomStripEls: Map<string, HTMLElement> = new Map();
  private coachEl!: HTMLElement;
  private dragGhostEl!: HTMLElement;
  private roomPopoverEl!: HTMLElement;
  private hoverTipEl!: HTMLElement;
  private turnBannerEl!: HTMLElement;
  private tickerEl!: HTMLElement;
  private helpCardEl!: HTMLElement;
  private quickMenu: RoomQuickMenuPayload | null = null;
  private hoverInfo: HoverInspectPayload | null = null;
  private roomAnchors: Record<string, WorldRoomAnchor> = {};
  private hoveredRoomId: string | null = null;
  private lastCardPreviewActive = false;
  private isCurrentlyAnimating = false;
  private showdownBannerEl!: HTMLElement;
  private modalEl!: HTMLElement;
  private titleScreen!: TitleScreen;

  /** Banner pushed by the scene during playback; null = derive it from the simulation. */
  private turnBanner: TurnBannerState | null = null;
  private rivalPlaybackActive = false;
  private tickerLines: TurnLogLine[] = [];
  private endTurnWarning: { apLeft: number; mpLeft: number } | null = null;
  /** Initiative order last shown outside playback (the sim already holds the FINAL state during playback). */
  private shownOrder: ManagerId[] = [];
  /** $TC values held still during playback until that manager's turn has been shown. */
  private frozenTcMap: Map<ManagerId, number> = new Map();

  private coachStep: 0 | 1 | 2 | 3 = 0;
  /** Simulation state when the current coach step began (to tell "moved once" / "acted once" / "ended a turn"). */
  private coachBase: { roomId: string; ap: number; round: number } | null = null;
  private helpOpen = false;
  private beautifyFxState = false;
  private lastSim: GameSimulation | null = null;
  private displayedTcMap: Map<ManagerId, number> = new Map();
  private tcAnimFrame: number | null = null;
  private showdownTimer: number | null = null;
  private endShowcase = new EndScreenShowcase();

  constructor(
    appContainer: HTMLElement,
    private career: CareerManager,
    private cb: HudCallbacks,
  ) {
    this.injectStyles();
    this.root = appContainer;

    const gameContainer = document.getElementById('game-container')!;

    this.worldLayerEl = document.createElement('div');
    this.worldLayerEl.className = 'ss-world-hud';

    this.helipadGantryEl = document.createElement('div');
    this.helipadGantryEl.className = 'ss-helipad-gantry';
    this.worldLayerEl.appendChild(this.helipadGantryEl);

    this.keelPlaqueEl = document.createElement('div');
    this.keelPlaqueEl.className = 'ss-keel-plaque';
    this.worldLayerEl.appendChild(this.keelPlaqueEl);

    this.roomChipsLayerEl = document.createElement('div');
    this.roomChipsLayerEl.className = 'ss-room-chips-layer';
    this.worldLayerEl.appendChild(this.roomChipsLayerEl);

    gameContainer.appendChild(this.worldLayerEl);

    this.crewPlaqueEl = document.createElement('header');
    this.crewPlaqueEl.className = 'ss-crew-plaque';
    gameContainer.appendChild(this.crewPlaqueEl);

    this.topRightPillEl = document.createElement('div');
    this.topRightPillEl.className = 'ss-top-right-pill';
    gameContainer.appendChild(this.topRightPillEl);

    this.bridgeConsoleEl = document.createElement('footer');
    this.bridgeConsoleEl.className = 'ss-bridge-console';
    gameContainer.appendChild(this.bridgeConsoleEl);

    this.tickerEl = document.createElement('div');
    this.tickerEl.className = 'ss-turn-ticker hidden';
    gameContainer.appendChild(this.tickerEl);

    this.hoverTipEl = document.createElement('div');
    this.hoverTipEl.className = 'ss-hover-tip hidden';
    gameContainer.appendChild(this.hoverTipEl);

    this.roomPopoverEl = document.createElement('div');
    this.roomPopoverEl.className = 'ss-room-popover hidden';
    gameContainer.appendChild(this.roomPopoverEl);

    this.helpCardEl = document.createElement('aside');
    this.helpCardEl.className = 'ss-help-card hidden';
    gameContainer.appendChild(this.helpCardEl);

    this.coachEl = document.createElement('div');
    this.coachEl.className = 'ss-coachmark hidden';
    gameContainer.appendChild(this.coachEl);

    this.dragGhostEl = document.createElement('div');
    this.dragGhostEl.className = 'ss-drag-card-ghost hidden';
    document.body.appendChild(this.dragGhostEl);

    // Room hotkeys act on the open quick menu's room, else the hovered room, else the player's room.
    // (Cards 1-3, H Hustle, Space End Turn, Z Undo, R Reset, Tab and Esc are handled by the scene.)
    window.addEventListener('keydown', (ev) => {
      const blocked =
        Boolean(this.titleScreen?.isVisible) || !this.modalEl?.classList.contains('hidden');
      if (blocked || !this.lastSim) return;
      if (ev.key === 'Escape') {
        if (this.helpOpen) {
          this.helpOpen = false;
          this.renderHelpCard();
        }
        this.closeQuickMenu();
        return;
      }
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat) return;
      const sim = this.lastSim;
      if (this.isCurrentlyAnimating || !sim.isPlayerTurn || sim.player.status !== 'active') return;
      const targetRoomId = this.quickMenu?.room.id ?? this.hoveredRoomId ?? sim.player.roomId;
      const room = targetRoomId ? sim.getRoom(targetRoomId) : undefined;
      if (!room) return;
      const act = ({ f: 'fix', a: 'shortcut', g: 'blame', w: 'walk', s: 'station' } as const)[
        ev.key.toLowerCase() as 'f' | 'a' | 'g' | 'w' | 's'
      ];
      if (!act) return;
      const view = this.buildRoomActions(sim, room).find((v) => v.act === act);
      if (!view || view.state !== 'ready') return;
      ev.preventDefault();
      this.triggerRoomAction(view.act, room.id);
    });

    this.showdownBannerEl = document.createElement('div');
    this.showdownBannerEl.className = 'ss-showdown-banner hidden';
    gameContainer.appendChild(this.showdownBannerEl);

    this.turnBannerEl = document.createElement('div');
    this.turnBannerEl.className = 'ss-turn-banner hidden';
    gameContainer.appendChild(this.turnBannerEl);

    this.bindOverlayEvents();

    this.modalEl = document.createElement('div');
    this.modalEl.className = 'ss-modal-backdrop hidden';
    this.root.appendChild(this.modalEl);

    this.titleScreen = new TitleScreen(this.root, this.career, {
      onSelectCharacterPreview: (playerId) => this.cb.onSelectCharacterPreview(playerId),
      onStartCareerRun: (startShipIndex, playerId) => {
        let seen = false;
        try {
          seen = localStorage.getItem(COACH_DONE_KEY) === '1';
        } catch {
          seen = false;
        }
        this.coachStep = seen ? 0 : 1;
        this.coachBase = null;
        this.cb.onStartCareerRun(startShipIndex, playerId);
      },
      onVisibilityChange: () => {
        this.syncOverlayInputBlock();
        this.renderCoachmark();
      },
      onSyncMuteChange: () => {
        if (this.lastSim) this.render(this.lastSim, false);
      },
    });
  }

  private syncOverlayInputBlock(): void {
    const blocked =
      Boolean(this.titleScreen?.isVisible) || !this.modalEl.classList.contains('hidden');
    this.cb.onOverlayInputBlockChange?.(blocked);
  }

  private rerender(): void {
    if (this.lastSim) this.render(this.lastSim, this.isCurrentlyAnimating);
  }

  /** Clicks inside overlays that are re-rendered often are handled by delegation, bound once. */
  private bindOverlayEvents(): void {
    const swallow = (ev: Event) => ev.stopPropagation();
    for (const el of [this.roomPopoverEl, this.tickerEl, this.helpCardEl]) {
      el.addEventListener('pointerdown', swallow);
      el.addEventListener('mousedown', swallow);
    }

    this.roomPopoverEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const target = ev.target as HTMLElement;
      if (target.closest('[data-rp-close]')) {
        sfx.playClick();
        this.closeQuickMenu();
        return;
      }
      if (target.closest('[data-rp-hustle]')) {
        sfx.playClick();
        this.cb.onHustle();
        return;
      }
      const btn = target.closest('button[data-rp-act]') as HTMLButtonElement | null;
      const roomId = this.quickMenu?.room.id;
      if (!btn || btn.disabled || !roomId) return;
      this.triggerRoomAction(btn.dataset.rpAct as RoomActionKind, roomId, btn.dataset.uid);
    });

    this.tickerEl.addEventListener('click', (ev) => {
      if (!(ev.target as HTMLElement).closest('[data-tk-skip]')) return;
      ev.stopPropagation();
      sfx.playClick();
      this.cb.onSkipRivalTurns();
    });

    this.helpCardEl.addEventListener('click', (ev) => {
      const target = ev.target as HTMLElement;
      if (target.closest('[data-help-tour]')) {
        sfx.playClick();
        this.helpOpen = false;
        this.coachStep = 1;
        this.coachBase = null;
        this.rerender();
      } else if (target.closest('[data-help-close]')) {
        sfx.playClick();
        this.helpOpen = false;
        this.rerender();
      }
    });
  }

  // ==================== SCENE PLAYBACK HOOKS (banner, ticker, skip, End Turn warning) ====================

  /** Scene hook `onTurnBanner`: playback reached a turn_start / ship_phase_start / round_start event. */
  public setTurnBanner(state: TurnBannerState): void {
    this.turnBanner = state;
    if (state.kind === 'round_start' && state.turnOrder && state.turnOrder.length > 0) {
      this.shownOrder = [...state.turnOrder];
    }
    if (state.kind === 'ship_phase' || state.kind === 'round_start') {
      this.frozenTcMap.clear();
    }
    this.renderTurnBanner();
    if (this.lastSim) this.renderInitiativeRibbon(this.lastSim);
  }

  /** Scene hook `onTurnLogLine`: a rival finished their turn (`null` clears the ticker). */
  public pushTurnLogLine(line: TurnLogLine | null): void {
    if (!line) {
      this.tickerLines = [];
    } else {
      this.tickerLines = [...this.tickerLines, line].slice(-TICKER_MAX_LINES);
      this.frozenTcMap.delete(line.managerId);
      if (this.lastSim) this.renderInitiativeRibbon(this.lastSim);
    }
    this.renderTicker(Boolean(line));
  }

  /** Scene hook `onRivalPlaybackChange`: rival turns / the ship phase are being played back. */
  public setRivalPlayback(active: boolean): void {
    if (this.rivalPlaybackActive === active) return;
    this.rivalPlaybackActive = active;
    if (active) {
      this.endTurnWarning = null;
      this.quickMenu = null;
      // The simulation already holds the final state: hold each $TC at what is on screen
      // until that manager's turn has actually been shown.
      this.frozenTcMap = new Map(this.displayedTcMap);
    } else {
      this.turnBanner = null;
      this.frozenTcMap.clear();
    }
    this.rerender();
  }

  /** Scene hook `onEndTurnWarning`: End Turn was pressed with AP unspent (`null` clears it). */
  public setEndTurnWarning(info: { apLeft: number; mpLeft: number } | null): void {
    this.endTurnWarning = info;
    this.rerender();
  }

  /** What the banner / ribbon should describe: the scene's playback state, else the live simulation. */
  private getEffectiveBanner(sim: GameSimulation): TurnBannerState | null {
    if (this.turnBanner && (this.rivalPlaybackActive || this.isCurrentlyAnimating)) {
      return this.turnBanner;
    }
    if (sim.outcome !== 'ongoing' || sim.phase === 'game_over') return null;
    if (sim.phase === 'ship_phase') return { kind: 'ship_phase', round: sim.round };
    const id = sim.activeManagerId;
    if (!id) return null;
    if (id === sim.playerId) return { kind: 'player_turn', round: sim.round, managerId: id };
    return {
      kind: 'rival_turn',
      round: sim.round,
      managerId: id,
      intentLabel: sim.rivalTelegraphs[id]?.shortLabel,
    };
  }

  private renderTurnBanner(): void {
    const sim = this.lastSim;
    const b = sim ? this.getEffectiveBanner(sim) : null;
    if (!sim || !b) {
      this.turnBannerEl.classList.add('hidden');
      return;
    }

    let cls = 'is-player';
    let head = `ROUND ${b.round}`;
    let sub = '';
    let accent = '#fde047';
    if (b.kind === 'player_turn') {
      head += ' · YOUR TURN';
      if (sim.finalStandTurnsLeft > 0) {
        sub = `FINAL STAND · ${sim.finalStandTurnsLeft} ROUND${sim.finalStandTurnsLeft !== 1 ? 'S' : ''} LEFT`;
      }
    } else if (b.kind === 'rival_turn' && b.managerId) {
      const prof = RIVAL_PROFILES[b.managerId];
      cls = 'is-rival';
      accent = prof.cssColor;
      head += ` · ${prof.name.toUpperCase()}'S TURN`;
      const intent = b.intentLabel ? cleanHudText(b.intentLabel) : '';
      sub = `${b.rerouted ? '<span class="tb-reroute">RE-ROUTING!</span>' : ''}${
        intent ? `<span class="tb-intent">${b.rerouted ? 'NEW PLAN' : 'INTENT'}: ${intent}</span>` : ''
      }`;
    } else if (b.kind === 'ship_phase') {
      cls = 'is-ship';
      accent = '#38bdf8';
      head = `${renderPixelIcon('wave', 13)} ${head} · SHIP PHASE ${renderPixelIcon('wave', 13)}`;
      sub = 'LEAKS SPREAD · THE SHIP TAKES ON WATER';
    } else {
      cls = 'is-round';
      const names = (b.turnOrder ?? [])
        .map((id) => (id === sim.playerId ? 'YOU' : RIVAL_PROFILES[id].name.toUpperCase()))
        .join(' › ');
      sub = names ? `INITIATIVE: ${names}` : 'NEW INITIATIVE ORDER';
    }

    const html = `
      <div class="tb-plaque ${cls}" style="--tb-accent:${accent}">
        <span class="kp-rivet l"></span>
        <div class="tb-text">
          <div class="tb-head">${head}</div>
          ${sub ? `<div class="tb-sub">${sub}</div>` : ''}
        </div>
        <span class="kp-rivet r"></span>
      </div>
    `;
    this.turnBannerEl.classList.remove('hidden');
    if (this.turnBannerEl.dataset.sig !== html) {
      this.turnBannerEl.dataset.sig = html;
      this.turnBannerEl.innerHTML = html;
    }
  }

  private renderTicker(flashNewest = false): void {
    const sim = this.lastSim;
    const show =
      Boolean(sim) && (this.rivalPlaybackActive || this.tickerLines.length > 0) && sim?.outcome === 'ongoing';
    if (!show) {
      this.tickerEl.classList.add('hidden');
      return;
    }
    const lastIdx = this.tickerLines.length - 1;
    const linesHtml =
      this.tickerLines.length > 0
        ? this.tickerLines
            .map((line, idx) => {
              const prof = RIVAL_PROFILES[line.managerId];
              return `
                <div class="tk-line ${idx === lastIdx ? 'newest' : ''} ${idx === lastIdx && flashNewest ? 'flash' : ''}">
                  <img src="${prof.portraitPath}" alt="" style="border-color:${prof.cssColor}" />
                  <em>R${line.round}</em>
                  <span>${cleanHudText(line.text)}</span>
                </div>`;
            })
            .join('')
        : `<div class="tk-line newest"><span>Rivals are taking their turns…</span></div>`;

    this.tickerEl.className = `ss-turn-ticker ${this.rivalPlaybackActive ? 'is-live' : 'is-idle'}`;
    this.tickerEl.innerHTML = `
      <div class="tk-lines">${linesHtml}</div>
      ${
        this.rivalPlaybackActive
          ? `<button class="tk-skip" data-tk-skip title="Skip to the end of the rival turns and the ship phase">SKIP ▸▸</button>`
          : ''
      }
    `;
  }

  public showHelipadShowdownBanner(
    winnerId: ManagerId,
    winnerCompK: number,
    offerTitle: string,
    outbidLosers: ManagerId[],
  ): void {
    const winnerName = RIVAL_PROFILES[winnerId].name;
    const winnerCol = RIVAL_PROFILES[winnerId].cssColor;
    const loserText =
      outbidLosers.length > 0
        ? `Out-bid ${outbidLosers.map((id) => RIVAL_PROFILES[id].name).join(' & ')} on the Helipad!`
        : `Boarded "${offerTitle}"!`;

    this.showdownBannerEl.classList.remove('hidden');
    this.showdownBannerEl.innerHTML = `
      <div class="sd-headline">
        🚁 <b style="color:${winnerCol}">${winnerName.toUpperCase()}</b> WINS THE SEAT (<b>$${winnerCompK}K</b>)!
      </div>
      <div class="sd-sub">${loserText}</div>
    `;

    if (this.showdownTimer !== null) {
      window.clearTimeout(this.showdownTimer);
    }
    this.showdownTimer = window.setTimeout(() => {
      this.showdownBannerEl.classList.add('hidden');
      this.showdownTimer = null;
    }, 2200);
  }

  // ==================== ROOM QUICK MENU, WORLD CHIPS & HOVER TOOLTIP ====================

  /** Scene hook `onRoomQuickMenu`: open (or refresh) the click menu for a room; `null` closes it. */
  public showRoomQuickMenu(payload: RoomQuickMenuPayload | null): void {
    this.quickMenu = payload;
    this.renderRoomPopover();
    if (this.lastSim) this.renderRoomActionStrips(this.lastSim);
    this.renderHoverTip();
  }

  private closeQuickMenu(): void {
    if (this.quickMenu) this.showRoomQuickMenu(null);
  }

  /**
   * Keep an open quick menu honest after the state moved under it (Hustle, Undo, a rival
   * claiming the station): re-read every cost from the simulation, keep the anchor.
   */
  private refreshQuickMenu(sim: GameSimulation): void {
    const menu = this.quickMenu;
    if (!menu) return;
    const room = sim.getRoom(menu.room.id);
    if (!room) {
      this.quickMenu = null;
      return;
    }
    const p = sim.player;
    const pid = sim.playerId;
    const here = p.roomId === room.id;
    const path = sim.findShortestPath(pid, room.id);
    const cutOff = !here && (!path.reachable || path.blocked || path.mpCost >= 99);
    const walkMpCost = here ? 0 : cutOff ? 99 : path.mpCost;
    this.quickMenu = {
      ...menu,
      room,
      playerMp: p.mp,
      playerAp: p.ap,
      canWalk: !here && !cutOff && path.segments.length > 0 && path.segments[0].mpCost <= p.mp,
      walkMpCost,
      walkHustlesNeeded: cutOff ? 99 : sim.getMoveAffordability(pid, walkMpCost, 0).hustlesNeeded,
      station: sim.getStationInfo(room.id),
      dilemma: room.deck < sim.maxDeck ? sim.getDirectRoomDilemmaOptions(room.id) : undefined,
      playableCards: menu.playableCards.flatMap((opt) => {
        const slot = sim.playerHand.find((s) => s.uid === opt.handUid);
        const preview = slot && !slot.played ? sim.getCardRoomPreviews(slot.cardId)[room.id] : undefined;
        return preview ? [{ ...opt, preview }] : [];
      }),
    };
  }

  /** "3[boot] + 1[bolt]": the full price of an option. Walking never shows AP. */
  private costHtml(mp: number, ap: number, iconPx = 10): string {
    const parts: string[] = [];
    if (mp > 0 && mp < 99) parts.push(`${mp}${renderPixelIcon('boot', iconPx)}`);
    if (ap > 0 && ap < 99) parts.push(`${ap}${renderPixelIcon('bolt', iconPx)}`);
    return parts.length > 0 ? parts.join(' + ') : 'FREE';
  }

  private costText(mp: number, ap: number): string {
    const parts: string[] = [];
    if (mp > 0 && mp < 99) parts.push(`${mp} MP`);
    if (ap > 0 && ap < 99) parts.push(`${ap} AP`);
    return parts.length > 0 ? parts.join(' + ') : 'Free';
  }

  /**
   * Everything the player can do in `room`, each with its full cost and whether it is
   * affordable now, needs a Hustle, or is off the table this turn. With `menu` the
   * numbers come from the scene's payload (plus its playable cards); without it they are
   * read from the simulation (world chips, hotkeys).
   */
  private buildRoomActions(
    sim: GameSimulation,
    room: RoomState,
    menu: RoomQuickMenuPayload | null = null,
  ): RoomActionView[] {
    const p = sim.player;
    const pid = sim.playerId;
    const here = p.roomId === room.id;
    const mpNow = menu ? menu.playerMp : p.mp;
    const apNow = menu ? menu.playerAp : p.ap;
    const out: RoomActionView[] = [];

    const gate = (
      legal: boolean,
      mp: number,
      ap: number,
      hustles: number,
      illegalNote: string,
    ): Pick<RoomActionView, 'state' | 'note'> => {
      if (!legal) return { state: 'blocked', note: illegalNote };
      if (mp >= 99) return { state: 'blocked', note: 'Cut off: no open route this turn' };
      if (apNow < ap) return { state: 'blocked', note: `Needs ${ap} AP (you have ${apNow})` };
      if (mp <= mpNow) return { state: 'ready', note: '' };
      const needs = `Needs ${mp} MP (you have ${mpNow})`;
      return hustles > 0 && hustles < 99
        ? { state: 'hustle', note: `${needs} · Hustle?` }
        : { state: 'blocked', note: needs };
    };
    const hustlesFor = (mp: number, ap: number): number =>
      mp >= 99 ? 99 : sim.getMoveAffordability(pid, mp, ap).hustlesNeeded;

    // ---- Walk (MP only) ----
    if (!here) {
      let walkMp: number;
      let walkHustles: number;
      let partial: boolean;
      if (menu) {
        walkMp = menu.walkMpCost;
        walkHustles = menu.walkHustlesNeeded;
        partial = menu.canWalk;
      } else {
        const path = sim.findShortestPath(pid, room.id);
        const cutOff = !path.reachable || path.blocked || path.mpCost >= 99;
        walkMp = cutOff ? 99 : path.mpCost;
        walkHustles = hustlesFor(walkMp, 0);
        partial = !cutOff && path.segments.length > 0 && path.segments[0].mpCost <= p.mp;
      }
      const g = gate(true, walkMp, 0, walkHustles, '');
      out.push({
        act: 'walk',
        key: 'W',
        tone: 'walk',
        icon: renderPixelIcon('boot', 11),
        label: `Walk to ${room.shortName}`,
        short: 'WALK',
        payoff: '',
        detail:
          g.state === 'ready'
            ? `Leaves you ${mpNow - walkMp} MP. Moves can be undone until you act.`
            : partial && walkMp < 99
              ? 'Click to walk as far as your boots allow.'
              : '',
        mp: walkMp,
        ap: 0,
        partial: g.state !== 'ready' && partial && walkMp < 99,
        ...g,
      });
    }

    // ---- Station Action (1 AP, built into the room) ----
    const station = menu ? menu.station : sim.getStationInfo(room.id);
    if (station) {
      const mp = station.onSite ? 0 : station.mpCost;
      const claimedName = station.claimedBy ? RIVAL_PROFILES[station.claimedBy].name : '';
      const illegalNote = station.claimedBy
        ? `Claimed by ${station.claimedBy === pid ? 'you' : claimedName} this round`
        : cleanHudText(station.blockedReason);
      const g: Pick<RoomActionView, 'state' | 'note'> = station.available
        ? { state: 'ready', note: '' }
        : gate(station.legal, mp, station.apCost, hustlesFor(mp, station.apCost), illegalNote);
      out.push({
        act: 'station',
        key: 'S',
        tone: 'station',
        icon: renderPixelIcon(STATION_PIXEL_ICON[station.kind] ?? 'gear', 11),
        label: station.label,
        short: station.label.toUpperCase(),
        payoff: /\+\$\d+K/.exec(station.rewardText)?.[0] ?? '',
        detail: cleanHudText(station.rewardText),
        tradeoff: station.tradeoff,
        mp,
        ap: station.apCost,
        claimedBy: station.claimedBy,
        ...g,
      });
    }

    // ---- Leak choices: Fix it Right / AI Patch / Git Blame (ON-SITE, 1 AP) ----
    const d = menu
      ? menu.dilemma
      : room.deck < sim.maxDeck
        ? sim.getDirectRoomDilemmaOptions(room.id)
        : undefined;
    if (d) {
      const leak = (can: boolean): Pick<RoomActionView, 'state' | 'note'> =>
        can ? { state: 'ready', note: '' } : gate(true, d.mpCost, d.apCost, d.hustlesNeeded, '');
      const mp = d.onSite ? 0 : d.mpCost;
      if (d.legalPrincipledFix) {
        out.push({
          act: 'fix',
          key: 'F',
          tone: 'fix',
          icon: renderPixelIcon('wrench', 11),
          label: 'Fix it Right',
          short: 'FIX',
          payoff: `+$${d.principledRewardK}K`,
          detail: `Reinforce the hull (counts toward saving the ship), drain water, Impact badge & +$${d.principledRewardK}K.`,
          mp,
          ap: d.apCost,
          ...leak(d.canPrincipledFix),
        });
      }
      if (d.legalAiShortcut) {
        out.push({
          act: 'shortcut',
          key: 'A',
          tone: 'ai',
          icon: renderPixelIcon('chip', 11),
          label: 'AI Patch',
          short: 'AI PATCH',
          payoff: `+$${d.shortcutRewardK}K`,
          detail: `Looks patched, hides a defect on a fuse. Hype badge & +$${d.shortcutRewardK}K.`,
          mp,
          ap: d.apCost,
          ...leak(d.canAiShortcut),
        });
      }
      if (d.legalGitBlame) {
        out.push({
          act: 'blame',
          key: 'G',
          tone: 'blame',
          icon: renderPixelIcon('lens', 11),
          label: 'Git Blame',
          short: 'BLAME',
          payoff: '',
          detail: 'Audit this patch: expose AI slop for a bounty, or verify the hull.',
          mp,
          ap: d.apCost,
          ...leak(d.canGitBlame),
        });
      }
    }

    // ---- Hand cards that can target this room (quick menu only) ----
    for (const opt of menu?.playableCards ?? []) {
      const def = DECK_CARD_CATALOG[opt.cardId];
      const pv = opt.preview;
      const summary = sim.getCardDisplaySummary(opt.cardId);
      const ap = summary.apCost;
      const mp = pv.mpCost >= 99 ? 99 : pv.mpCost;
      const reward = cleanHudText(pv.rewardText || pv.headline || def.shortRule);
      const g: Pick<RoomActionView, 'state' | 'note'> =
        pv.valid || pv.validAfterMove
          ? { state: 'ready', note: '' }
          : gate(pv.legalTarget, mp, ap, hustlesFor(mp, ap), reward || 'Not a legal target');
      const handIdx = sim.playerHand.findIndex((s) => s.uid === opt.handUid);
      out.push({
        act: 'card',
        key: handIdx >= 0 ? String(handIdx + 1) : '',
        tone: 'card',
        icon: getCardPixelIcon(opt.cardId, 12),
        label: `${def.name}${summary.upgraded ? '+' : ''}`,
        short: def.name.toUpperCase(),
        payoff: '',
        detail: g.state === 'blocked' && g.note === reward ? '' : reward,
        tradeoff: `Card · ${summary.rangeLabel}`,
        mp: pv.valid ? 0 : mp,
        ap,
        handUid: opt.handUid,
        danger: Boolean(pv.isDanger),
        ...g,
      });
    }

    return out;
  }

  private triggerRoomAction(act: RoomActionKind | 'hustle', roomId: string, handUid?: string): void {
    sfx.playClick();
    if (act === 'hustle') {
      this.cb.onHustle();
      return;
    }
    this.closeQuickMenu();
    if (act === 'walk') this.cb.onWalkToRoom(roomId);
    else if (act === 'station') this.cb.onUseStation(roomId);
    else if (act === 'fix') this.cb.onDirectPrincipledFix(roomId);
    else if (act === 'shortcut') this.cb.onDirectAiShortcut(roomId);
    else if (act === 'blame') this.cb.onDirectGitBlame(roomId);
    else if (act === 'card' && handUid) this.cb.onPlayCardOnRoom(handUid, roomId);
  }

  private ensureRoomStrip(roomId: string): HTMLElement {
    let stripEl = this.roomStripEls.get(roomId);
    if (!stripEl) {
      stripEl = document.createElement('div');
      stripEl.className = 'ss-room-action-strip';
      stripEl.dataset.roomStrip = roomId;
      stripEl.addEventListener('click', (ev) => {
        const btn = (ev.target as HTMLElement).closest('button[data-rm-act]') as HTMLButtonElement | null;
        if (!btn || btn.disabled) return;
        ev.stopPropagation();
        this.triggerRoomAction(btn.dataset.rmAct as RoomActionKind | 'hustle', roomId);
      });
      this.roomChipsLayerEl.appendChild(stripEl);
      this.roomStripEls.set(roomId, stripEl);
    }
    return stripEl;
  }

  /** Scene hook `onWorldAnchorsSync`: where each room sits on screen right now. */
  public syncWorldAnchors(payload: WorldHudAnchorsPayload): void {
    this.helipadGantryEl.style.left = `${payload.helipadGantry.xPct.toFixed(2)}%`;
    this.helipadGantryEl.style.top = `${payload.helipadGantry.yPct.toFixed(2)}%`;

    this.keelPlaqueEl.style.left = `${payload.keelHullPlaque.xPct.toFixed(2)}%`;
    this.keelPlaqueEl.style.top = `${payload.keelHullPlaque.yPct.toFixed(2)}%`;

    this.roomAnchors = payload.rooms;
    let nextHoveredId: string | null = null;
    for (const [roomId, anc] of Object.entries(payload.rooms)) {
      if (anc.isHovered) nextHoveredId = roomId;
      const stripEl = this.ensureRoomStrip(roomId);
      stripEl.style.left = `${anc.centerXPct.toFixed(2)}%`;
      stripEl.style.top = `${anc.bottomRailYPct.toFixed(2)}%`;
    }

    if (
      nextHoveredId !== this.hoveredRoomId ||
      payload.hasActiveCardPreview !== this.lastCardPreviewActive
    ) {
      this.hoveredRoomId = nextHoveredId;
      this.lastCardPreviewActive = payload.hasActiveCardPreview;
      if (this.lastSim) {
        this.renderRoomActionStrips(this.lastSim);
      }
    }
    this.positionHoverTip();
  }

  /** True while the player may click things: their turn, nothing animating, no playback. */
  private canPlayerAct(sim: GameSimulation): boolean {
    return (
      !this.isCurrentlyAnimating &&
      !this.rivalPlaybackActive &&
      sim.isPlayerTurn &&
      sim.player.status === 'active'
    );
  }

  /**
   * World chips. With 12 small rooms the ship is busy, so chips only appear on the room
   * under the cursor, the room the player stands in, and the Helipad when it is time to
   * stake a seat. Everything else lives in the click menu.
   */
  private renderRoomActionStrips(sim: GameSimulation): void {
    const p = sim.player;
    const h = sim.helicopter;
    const hideAll = !this.canPlayerAct(sim) || this.lastCardPreviewActive;
    const roundsToHeli = Math.max(0, h.arrivalSprint - sim.round);
    const padCall =
      !p.seatStaked &&
      h.phase !== 'exhausted' &&
      (h.phase === 'hovering' || roundsToHeli <= 1) &&
      sim.hasChopperCredentials(sim.playerId);

    for (const room of sim.rooms) {
      const stripEl = this.ensureRoomStrip(room.id);
      const isHovered = this.hoveredRoomId === room.id;
      const relevant = isHovered || p.roomId === room.id || (room.id === 'helipad' && padCall);
      const nextHtml =
        hideAll || !relevant || this.quickMenu?.room.id === room.id
          ? ''
          : this.buildRoomChipsHtml(sim, room, isHovered);
      if (stripEl.dataset.sig !== nextHtml) {
        stripEl.dataset.sig = nextHtml;
        stripEl.innerHTML = nextHtml;
      }
    }
  }

  private buildRoomChipsHtml(sim: GameSimulation, room: RoomState, isHovered: boolean): string {
    const p = sim.player;
    const views = this.buildRoomActions(sim, room);
    const walk = views.find((v) => v.act === 'walk');
    const boot = renderPixelIcon('boot', 11);

    // Out of reach with the boots on hand: one chip says what it would take.
    if (walk && walk.state !== 'ready') {
      if (walk.state === 'hustle') {
        return `<button class="rm-bevel-chip chip-hustle" data-rm-act="hustle" title="Hustle [H]: spend 1 AP for +2 MP. ${walk.partial ? 'Or click the room to walk part of the way.' : ''}">${boot} NEEDS ${walk.mp} MP (YOU HAVE ${p.mp}) · HUSTLE?</button>`;
      }
      const why = walk.mp >= 99 ? 'CUT OFF' : `NEEDS ${walk.mp} MP (YOU HAVE ${p.mp})`;
      return `<span class="rm-bevel-chip chip-off" title="${attr(walk.note)}">${boot} ${why}</span>`;
    }

    const chips: string[] = [];
    for (const v of views) {
      if (v.state !== 'ready') {
        // Keep the strip short: only a claimed station is worth a dead chip.
        if (v.act === 'station' && v.claimedBy) {
          const who = v.claimedBy === sim.playerId ? 'YOU' : RIVAL_PROFILES[v.claimedBy].name.toUpperCase();
          chips.push(
            `<span class="rm-bevel-chip chip-off" title="${attr(`${v.label}: ${v.note}`)}">${v.icon} CLAIMED · ${who}</span>`,
          );
        }
        continue;
      }
      if (!isHovered && (v.act === 'shortcut' || v.act === 'blame')) continue;
      const face = v.act === 'walk' ? v.short : `${v.short}${v.payoff ? ` ${v.payoff}` : ''}`;
      const tip = `[${v.key}] ${v.label} (${this.costText(v.mp, v.ap)})${v.detail ? `: ${v.detail}` : ''}${v.tradeoff ? ` ${v.tradeoff}` : ''}`;
      chips.push(
        `<button class="rm-bevel-chip chip-${v.tone}" data-rm-act="${v.act}" title="${attr(tip)}">${v.icon} ${face} <i class="rm-cost">${this.costHtml(v.mp, v.ap, 9)}</i></button>`,
      );
    }
    return chips.join('');
  }

  private renderRoomPopover(): void {
    const sim = this.lastSim;
    const menu = this.quickMenu;
    if (!sim || !menu || !this.canPlayerAct(sim)) {
      this.roomPopoverEl.classList.add('hidden');
      return;
    }

    const room = menu.room;
    const views = this.buildRoomActions(sim, room, menu);
    const anyHustle = views.some((v) => v.state === 'hustle');
    const ownerText = room.ownerId
      ? room.ownerId === sim.playerId
        ? 'Your home room'
        : `${RIVAL_PROFILES[room.ownerId].name}'s home room`
      : 'Commons';
    const waterText =
      room.deck >= sim.maxDeck ? 'Never floods' : `Water ${room.water}/${MAX_ROOM_WATER}`;
    const here = sim.player.roomId === room.id;

    const rowsHtml = views
      .map((v) => {
        const clickable = v.state === 'ready' || Boolean(v.partial);
        return `
          <button class="rp-btn rp-${v.tone} is-${v.state} ${v.danger ? 'is-danger' : ''}"
                  data-rp-act="${v.act}" ${v.handUid ? `data-uid="${v.handUid}"` : ''}
                  ${clickable ? '' : 'disabled'}>
            <div class="rp-row">
              <b>${v.key ? `<kbd>${v.key}</kbd>` : ''}${v.icon} ${v.label}</b>
              <span>${this.costHtml(v.mp, v.ap, 10)}</span>
            </div>
            ${v.detail ? `<small>${v.detail}</small>` : ''}
            ${v.tradeoff ? `<small class="rp-trade">${v.tradeoff}</small>` : ''}
            ${v.note ? `<small class="rp-note">${v.note}</small>` : ''}
          </button>`;
      })
      .join('');

    const html = `
      <div class="rp-head">
        <div>
          <b>${room.name}</b>
          <span>Deck ${room.deck} · ${ownerText} · ${waterText}${here ? ' · You are here' : ''}</span>
        </div>
        <button class="rp-close" data-rp-close title="Close [Esc]">✕</button>
      </div>
      ${menu.patchSummary ? `<div class="rp-patch">${cleanHudText(menu.patchSummary)}</div>` : ''}
      <div class="rp-actions">
        ${rowsHtml || '<div class="rp-empty">Nothing to do here right now.</div>'}
      </div>
      <div class="rp-foot">
        <span>YOU HAVE ${menu.playerMp}${renderPixelIcon('boot', 10)} ${menu.playerAp}${renderPixelIcon('bolt', 10)}</span>
        ${
          anyHustle
            ? `<button class="rp-hustle" data-rp-hustle ${sim.canHustle() ? '' : 'disabled'} title="Hustle [H]: spend 1 AP for +2 MP">HUSTLE: 1${renderPixelIcon('bolt', 10)} → +2${renderPixelIcon('boot', 10)}</button>`
            : ''
        }
      </div>
    `;

    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    this.roomPopoverEl.style.left = `${clamp(menu.anchorXPercent, 15, 85).toFixed(2)}%`;
    this.roomPopoverEl.style.top = `${clamp(menu.anchorYPercent, 30, 58).toFixed(2)}%`;
    this.roomPopoverEl.classList.remove('hidden');
    if (this.roomPopoverEl.dataset.sig !== html) {
      this.roomPopoverEl.dataset.sig = html;
      this.roomPopoverEl.innerHTML = html;
    }
  }

  /** Scene hook `onHoverInspect`: tooltip for the room under the cursor (`null` hides it). */
  public renderHoverInspector(info: HoverInspectPayload | null): void {
    this.hoverInfo = info;
    this.renderHoverTip();
  }

  private renderHoverTip(): void {
    const sim = this.lastSim;
    const info = this.hoverInfo;
    const room = info?.room ?? null;
    if (
      !sim ||
      !info ||
      !room ||
      !this.roomAnchors[room.id] ||
      !this.canPlayerAct(sim) ||
      this.quickMenu?.room.id === room.id
    ) {
      this.hoverTipEl.classList.add('hidden');
      return;
    }

    const boot = renderPixelIcon('boot', 10);
    const mp = info.mpCost;
    const costTag =
      mp === null || mp >= 99
        ? '<span class="ht-cost off">NO ROUTE</span>'
        : mp === 0
          ? '<span class="ht-cost here">YOU ARE HERE</span>'
          : `<span class="ht-cost ${info.hustlesNeeded === 0 ? '' : 'off'}">${mp}${boot}</span>`;

    const lines: string[] = [];
    if (info.summaryTag) {
      lines.push(`<div class="ht-main">${cleanHudText(info.summaryTag)}</div>`);
    }
    if (info.preview && info.cardName) {
      const pv = info.preview;
      const usable = pv.valid || pv.validAfterMove;
      const text = cleanHudText([pv.headline, pv.rewardText].filter(Boolean).join(' · '));
      lines.push(
        `<div class="ht-card ${usable ? '' : 'off'} ${pv.isDanger ? 'danger' : ''}"><b>${info.cardName}</b>${text ? `: ${text}` : ''}</div>`,
      );
    } else {
      const station = sim.getStationInfo(room.id);
      if (station && station.kind !== 'cargo_crates') {
        const state = station.claimedBy
          ? `claimed by ${station.claimedBy === sim.playerId ? 'you' : RIVAL_PROFILES[station.claimedBy].name}`
          : station.legal
            ? `${station.apCost} AP`
            : cleanHudText(station.blockedReason).toLowerCase();
        lines.push(`<div class="ht-station">STATION · ${station.label} · ${state}</div>`);
      }
    }
    if (mp !== null && mp > 0 && mp < 99 && info.hustlesNeeded > 0) {
      const n = info.hustlesNeeded;
      lines.push(
        n >= 99
          ? `<div class="ht-warn">Needs ${mp} MP (you have ${sim.player.mp}): out of reach this turn</div>`
          : `<div class="ht-warn">Needs ${mp} MP (you have ${sim.player.mp}) · Hustle ×${n} (${n} AP → +${n * 2} MP)</div>`,
      );
    } else if (mp !== null && mp > 0 && mp < 99 && !info.canMove) {
      lines.push(`<div class="ht-warn">Cannot walk there right now</div>`);
    }

    const html = `
      <div class="ht-head"><b>${room.name}</b>${costTag}</div>
      ${lines.join('')}
    `;
    this.hoverTipEl.classList.remove('hidden');
    if (this.hoverTipEl.dataset.sig !== html) {
      this.hoverTipEl.dataset.sig = html;
      this.hoverTipEl.innerHTML = html;
    }
    this.positionHoverTip();
  }

  private positionHoverTip(): void {
    const roomId = this.hoverInfo?.room?.id;
    const anc = roomId ? this.roomAnchors[roomId] : undefined;
    if (!anc || this.hoverTipEl.classList.contains('hidden')) return;
    const x = Math.min(90, Math.max(10, anc.centerXPct));
    // Sit above the room; rooms hugging the top of the screen get it below their floor rail instead.
    const above = anc.topYPct > 20;
    this.hoverTipEl.style.left = `${x.toFixed(2)}%`;
    this.hoverTipEl.style.top = `${(above ? anc.topYPct : anc.bottomRailYPct).toFixed(2)}%`;
    this.hoverTipEl.classList.toggle('below', !above);
  }

  public pulseOfferTicker(kind: 'cash' | 'mult' | 'stamp', relicPing?: PerkId): void {
    const targetId = kind === 'stamp' ? 'bp-seals-box' : 'score-main-box';
    const box = document.getElementById(targetId);
    const scoreBox = document.getElementById('score-main-box');
    [box, scoreBox].forEach((el) => {
      if (!el) return;
      el.classList.remove('ticker-pop');
      void el.offsetWidth;
      el.classList.add('ticker-pop');
    });

    if (relicPing) {
      const relicEl = document.querySelector(`[data-relic="${relicPing}"]`) as HTMLElement | null;
      if (relicEl) {
        relicEl.classList.remove('ticker-pop');
        void relicEl.offsetWidth;
        relicEl.classList.add('ticker-pop');
      }
    }
  }

  public showTitleModal(subView: TitleSubView = 'splash', canResumeRun = false): void {
    this.hideModal();
    this.titleScreen.show(subView, canResumeRun);
  }

  public showPerkDraftModal(
    sim: GameSimulation,
    choices: PerkDef[],
    sunkRival: ManagerId | null,
  ): void {
    this.modalEl.classList.remove('hidden');
    this.syncOverlayInputBlock();
    let selectedFree: PerkId = choices[0]?.id ?? 'servant_leadership';
    const upgradeCandidates = this.career
      .getActiveDeckCards()
      .filter((cid) => !this.career.state.upgradedCards.includes(cid));
    let selectedUpgradeCard: DeckCardId | undefined = upgradeCandidates[0];
    const pState = sim.player;
    const bd = pState.compBreakdown ?? sim.calculateLiveCompBreakdown(sim.playerId);
    const nextShip = CAMPAIGN_SHIPS[this.career.state.currentShipIndex];
    const nextMut = this.career.peekOrRollNextMutator(this.career.state.currentShipIndex);
    const sunkProfile = sunkRival ? RIVAL_PROFILES[sunkRival] : null;
    const medals = this.career.state.lastVoyageMedals ?? [];
    const medalCash = medals.reduce((s, m) => s + m.bonusCashK, 0);

    const medalsHtml =
      medals.length > 0
        ? `<div class="medals-strip">
            ${medals
              .map(
                (m) =>
                  `<span class="medal-pill" title="${m.reason}">${m.icon} ${m.name} (+$${m.bonusCashK}K Cash)</span>`,
              )
              .join('')}
          </div>`
        : '';

    const pipHtml = this.career.state.pipPenaltyNextShip
      ? `<div class="grudge-alert">
          <div>
            <b>📉 BOARD PIP WARNING — Missed Promotion Quota!</b><br/>
            <span>You start ${nextShip.name} with +1🌊 Flood in your home room. Bank big $TC next quarter!</span>
          </div>
        </div>`
      : '';

    const savedShipWin = sim.outcome === 'player_saved_ship';
    const eyebrowAct = savedShipWin
      ? `${pState.name.toUpperCase()} SAVED S.S. SYNERGY IN ROUND ${sim.round}!`
      : `${pState.name.toUpperCase()} EXTRACTED IN ROUND ${sim.round}!`;
    const victoryHead = savedShipWin
      ? `⚓ TURNAROUND FOUNDER — SHIP SAVED (+$${bd.totalCompK}K TC)!`
      : `WON HELICOPTER SEAT (+$${bd.totalCompK}K TC)!`;

    this.modalEl.innerHTML = `
      <div class="ss-modal ss-modal-wide">
        <div class="eyebrow">
          ${eyebrowAct} • CAREER BANK: $${this.career.state.totalCompK}K • SIGNING CASH: <b id="ws-cash-readout" style="color:#fde047">$${this.career.state.signingCashK}K</b>
        </div>
        <h2>${victoryHead}</h2>

        <div class="draft-hero-row">
          <div class="draft-art-col" id="draft-victory-showcase"></div>
          <div class="draft-summary-col">
            <div class="comp-sheet">
              <div><span>Your Offer</span><b>$${bd.baseOfferK}K</b></div>
              <div><span>${savedShipWin ? 'Turnaround Bonus' : 'Chopper Bonus'}</span><b>+$${bd.chopperBonusK}K</b></div>
              <div><span>Total Banked</span><b style="color:#4ade80">$${bd.totalCompK}K</b></div>
              <div class="cs-highlight"><span>Cash Earned</span><b>+$${bd.signingCashK + medalCash}K</b></div>
            </div>
            ${medalsHtml}
            ${pipHtml}
            ${
              sunkProfile
                ? `<div class="grudge-alert">
                    <img src="${sunkProfile.portraitPath}" alt="${sunkProfile.name}" />
                    <div>
                      <b>${sunkProfile.name} was left holding 47 PagerDuty alerts!</b><br/>
                      <span>Warning: ${sunkProfile.name} starts next quarter with a <b>GRUDGE</b> (+☕ Badge &amp; +$110K)!</span>
                    </div>
                  </div>`
                : ''
            }
          </div>
        </div>

        <div class="recon-banner">
          <div>
            <b>🔭 NEXT QUARTER RECON: ${nextShip.name} (${nextShip.subtitle})</b>
            <div class="recon-sub">${nextShip.specialRuleLabel} • 🎲 Condition: <b>${nextMut.name}</b> (${nextMut.description})</div>
          </div>
          ${
            nextShip.quotaCompK
              ? `<span class="quota-tag">🎯 Quota Target: $${nextShip.quotaCompK}K Banked</span>`
              : ''
          }
        </div>

        <div id="draft-interactive-body" class="draft-interactive-body"></div>
      </div>
    `;

    const draftArtHost = document.getElementById('draft-victory-showcase');
    if (draftArtHost) {
      this.endShowcase.mountInto(draftArtHost, {
        managerId: sim.playerId,
        isWin: true,
        mode: 'compact',
      });
    }

    const bodyEl = document.getElementById('draft-interactive-body')!;

    const renderDraft = () => {
      const cashEl = document.getElementById('ws-cash-readout');
      if (cashEl) cashEl.textContent = `$${this.career.state.signingCashK}K`;

      const activeCards = this.career.getActiveDeckCards();
      const freshUpgradePool = activeCards.filter(
        (cid) => !this.career.state.upgradedCards.includes(cid),
      );
      if (selectedUpgradeCard && !freshUpgradePool.includes(selectedUpgradeCard)) {
        selectedUpgradeCard = freshUpgradePool[0];
      }

      const cardsHtml = choices
        .map((perk) => {
          const isSelected = perk.id === selectedFree;
          return `
            <div class="perk-card ${isSelected ? 'selected' : ''}" data-perk="${perk.id}">
              <div class="perk-badge">${isSelected ? '✓ SELECTED RELIC' : 'CLICK TO SELECT'}</div>
              <div class="perk-title">${perk.relicIcon} ${perk.name}</div>
              <div class="perk-tag">${perk.tagline}</div>
              <p>${perk.description}</p>
            </div>
          `;
        })
        .join('');

      const upgradeBenchHtml =
        freshUpgradePool.length > 0
          ? `
            <div class="upgrade-bench">
              <div class="ub-head">
                <b>🔧 EXECUTIVE WORKSHOP — Pick 1 Free Card+ Upgrade (+$80K TC &amp; -1🌊) • Deck Size: ${activeCards.length} Cards</b>
              </div>
              <div class="ub-grid">
                ${freshUpgradePool
                  .slice(0, 4)
                  .map((cid) => {
                    const cDef = DECK_CARD_CATALOG[cid];
                    const isUpSel = cid === selectedUpgradeCard;
                    return `
                      <button class="ub-chip ${isUpSel ? 'selected' : ''}" data-upcard="${cid}">
                        <span>${cDef.icon} <b>${cDef.name}+</b></span>
                        <small>${isUpSel ? '✓ Free Upgrade Selected' : 'Select Free Upgrade'}</small>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `
          : '';

      const shopPool = PERK_CATALOG.filter(
        (p) => !this.career.state.perks.includes(p.id) && !choices.some((c) => c.id === p.id),
      ).slice(0, 2);

      const shopHtml = shopPool
        .map((p) => {
          const canAfford = this.career.state.signingCashK >= p.costCashK;
          return `
            <button class="btn-shop" data-buy="${p.id}" ${canAfford ? '' : 'disabled'}>
              ${p.relicIcon} Buy "${p.name}" ($${p.costCashK}K)
            </button>
          `;
        })
        .join('');

      const shredCandidate = activeCards.find(
        (cid) => cid !== selectedUpgradeCard && !this.career.state.upgradedCards.includes(cid),
      );
      const canShred =
        activeCards.length > 6 &&
        Boolean(shredCandidate) &&
        this.career.state.signingCashK >= 80;
      const shredBtnHtml = shredCandidate
        ? `<button class="btn-shop" id="btn-ws-shred" data-shred="${shredCandidate}" ${canShred ? '' : 'disabled'} title="Permanently cut 1 card (min 6 cards) for tighter draws!">
            ✂️ Shred "${DECK_CARD_CATALOG[shredCandidate].name}" ($80K • Thin Deck to ${activeCards.length - 1})
          </button>`
        : '';

      const eqGadget = GADGET_CATALOG[this.career.state.loadout.gadgetId];
      const canOverclock =
        this.career.state.gadgetOverclocks < 2 && this.career.state.signingCashK >= 105;
      const overclockBtnHtml = `
        <button class="btn-shop" id="btn-ws-overclock" ${canOverclock ? '' : 'disabled'}>
          ⚡ Overclock ${eqGadget.icon} ${eqGadget.name} ($105K • ${eqGadget.maxCharges > 0 ? '+1 Max Charge' : '-1T Cooldown'})
        </button>
      `;

      bodyEl.innerHTML = `
        <p class="subtitle">
          Pick <b>1 Free Desk Relic</b>, choose <b>1 Free Card+ Upgrade</b>, and spend Signing Cash ($${this.career.state.signingCashK}K) on Workshop tuning.
        </p>
        <div class="perk-grid">${cardsHtml}</div>
        ${upgradeBenchHtml}
        <div class="shop-row">
          ${overclockBtnHtml}
          ${shredBtnHtml}
          ${shopHtml}
        </div>
        <div class="btn-row">
          <button class="btn-primary" id="btn-next-ship">
            🚢 BOARD ${nextShip.name.toUpperCase()} (${nextShip.subtitle})
          </button>
        </div>
      `;

      bodyEl.querySelectorAll('.perk-card').forEach((el) => {
        el.addEventListener('click', () => {
          sfx.playClick();
          selectedFree = (el as HTMLElement).dataset.perk as PerkId;
          renderDraft();
        });
      });

      bodyEl.querySelectorAll('.ub-chip[data-upcard]').forEach((el) => {
        el.addEventListener('click', () => {
          sfx.playClick();
          selectedUpgradeCard = (el as HTMLElement).dataset.upcard as DeckCardId;
          renderDraft();
        });
      });

      bodyEl.querySelectorAll('.btn-shop[data-buy]').forEach((el) => {
        el.addEventListener('click', () => {
          const pid = (el as HTMLElement).dataset.buy as PerkId;
          if (this.career.buyBonusPerk(pid)) {
            sfx.playCashChip(2);
            renderDraft();
          }
        });
      });

      document.getElementById('btn-ws-shred')?.addEventListener('click', (ev) => {
        const cid = (ev.currentTarget as HTMLElement).dataset.shred as DeckCardId;
        if (cid && this.career.shredCardFromKit(cid, 80)) {
          sfx.playCashChip(1);
          renderDraft();
        }
      });

      document.getElementById('btn-ws-overclock')?.addEventListener('click', () => {
        if (this.career.overclockGadget(105)) {
          sfx.playCashChip(2);
          renderDraft();
        }
      });

      document.getElementById('btn-next-ship')?.addEventListener('click', () => {
        sfx.playClick();
        this.hideModal();
        this.cb.onCompletePerkDraft(selectedFree, selectedUpgradeCard);
      });
    };

    renderDraft();
  }

  public showPostMortemModal(sim: GameSimulation, isWin: boolean, quotaLayoff = false): void {
    this.modalEl.classList.remove('hidden');
    this.syncOverlayInputBlock();
    const rankInfo = this.career.getCareerRankTitle();
    const pState = sim.player;
    const pProf = RIVAL_PROFILES[sim.playerId];
    const escapedPeers = sim.activeManagerIds
      .filter((id) => id !== sim.playerId)
      .map((id) => RIVAL_PROFILES[id].name);

    const outbidRivalId = sim.outbidByRivalId ?? 'brian';
    const outbidRivalName = RIVAL_PROFILES[outbidRivalId].name;
    const saviorRivalId = sim.saviorWinnerId ?? 'travis';
    const saviorRivalName = RIVAL_PROFILES[saviorRivalId].name;

    const title = isWin
      ? sim.outcome === 'player_saved_ship'
        ? `🏆 ${pState.name.toUpperCase()} SAVED THE SHIP & CONQUERED ALL ${CAMPAIGN_SHIPS.length} QUARTERS!`
        : `🏆 ${pState.name.toUpperCase()} CONQUERED ALL ${CAMPAIGN_SHIPS.length} QUARTERS!`
      : quotaLayoff
        ? `📉 BOARD PERFORMANCE REVIEW — MISSED $${sim.shipConfig.quotaCompK ?? 0}K QUOTA!`
        : sim.outcome === 'player_outbid_post_exit'
          ? `💼 OUT-EARNED AFTER BAILING — ${outbidRivalName.toUpperCase()} TOOK #1 $TC!`
          : sim.outcome === 'rival_saved_ship'
            ? `⚓ ${saviorRivalName.toUpperCase()} SAVED THE SHIP — YOUR OPTIONS EXPIRED!`
            : sim.outcome === 'player_scapegoated'
              ? `📟 LEFT HOLDING PAGERDUTY — ALL CHOPPERS GONE!`
              : `🌊 SHIP SUBMERGED — ON-CALL MELTDOWN!`;

    const story = isWin
      ? `${pState.name} banked $${this.career.state.totalCompK}K in Lifetime Total Comp across all ${CAMPAIGN_SHIPS.length} quarters!`
      : quotaLayoff
        ? `${pState.name} cleared ${sim.shipConfig.name}, but fell short of the SEV-0 Executive Promotion Quota ($${this.career.state.totalCompK}K / $${sim.shipConfig.quotaCompK ?? 0}K)!`
        : sim.outcome === 'player_outbid_post_exit'
          ? `${pState.name} bailed early with $${pState.compEarnedK}K, but ${outbidRivalName} extracted later with $${sim.managers[outbidRivalId]?.compEarnedK ?? 0}K—winning the Abandon-Ship leaderboard!`
          : sim.outcome === 'rival_saved_ship'
            ? `${pState.name} abandoned ship, only for ${saviorRivalName} to reinforce the hull and pull off a Miracle Turnaround—invalidating every quitter's parachute!`
            : sim.outcome === 'player_scapegoated'
              ? `${escapedPeers.join(', ')} claimed every helicopter seat—leaving ${pState.name} stranded with 47 unresolved SEV-1 alerts.`
              : `${sim.shipConfig.name} flooded underwater in Round ${sim.round} before ${pState.name} could stabilize or extract.`;

    const postExitHtml =
      sim.postExitLog.length > 0
        ? sim.postExitLog
            .slice(-4)
            .map((line) => `<div class="pd-alert">📡 ${line}</div>`)
            .join('')
        : `<div class="pd-alert">[CRITICAL] prod-db-primary: Water 4/4 — failover underwater</div>
           <div class="pd-alert">[SEV-1] helipad-dispatch: All rescue choppers resolved</div>`;

    const lastHistory = this.career.state.history[this.career.state.history.length - 1];
    const finalTitle = lastHistory?.offerTitle ?? 'SVP Parachute @ SovereignAI';
    const linkedinQuote = pProf.linkedinPost(finalTitle, this.career.state.totalCompK);

    const rightFeedHtml = isWin
      ? `
        <div class="linkedin-terminal">
          <div class="li-header">
            <img src="${pProf.portraitPath}" alt="${pState.name}" class="li-avatar" />
            <div>
              <b>${pState.name} • ${sim.outcome === 'player_saved_ship' ? 'Turnaround Founder' : 'Verified Golden Parachute'}</b>
              <span>${sim.outcome === 'player_saved_ship' ? 'Posted from Stabilized Bridge' : `Posted from Rescue Chopper #${pState.escapedChopperIndex ?? 3}`}</span>
            </div>
          </div>
          <div class="li-body">“${linkedinQuote}”</div>
        </div>
      `
      : `
        <div class="pagerduty-terminal">
          <div class="pd-header">
            <span class="pd-dot"></span>
            <b>POST-EXIT INCIDENT LOG — ${pState.name.toUpperCase()}</b>
            <span>${sim.postExitLog.length > 0 ? 'AFTERMATH' : '47 SEV-1s'}</span>
          </div>
          <div class="pd-body">
            ${postExitHtml}
            <div class="pd-linkedin">💬 LinkedIn: <b>${escapedPeers[0] ?? 'Brian'}</b> posted "Thrilled to announce my next chapter! 🚀"</div>
          </div>
        </div>
      `;

    this.modalEl.innerHTML = `
      <div class="ss-modal ss-modal-wide">
        <div class="eyebrow">
          ${isWin ? 'CAREER COMPLETE' : 'ON-CALL POST-MORTEM'} • ${pProf.name.toUpperCase()} (${pProf.archetype.toUpperCase()}) • RANK:
          <span style="color:${rankInfo.badgeColor}">${rankInfo.rank}</span>
        </div>
        <h2 style="color:${isWin ? '#34d399' : '#f87171'}">${title}</h2>

        <div class="pm-hero-grid">
          <div class="pm-art-stage" id="pm-end-showcase"></div>
          <div class="pm-right-col">
            <p class="subtitle">${story}</p>
            ${rightFeedHtml}
          </div>
        </div>

        <div class="stats-box">
          <div><span>Lifetime Banked TC</span><b style="color:#4ade80">$${this.career.state.totalCompK}K</b></div>
          <div><span>Quarters Cleared</span><b>${this.career.state.shipsCleared} / ${CAMPAIGN_SHIPS.length}</b></div>
          <div><span>AI Demos / Audits</span><b>${this.career.state.totalGrifts + pState.stats.aiDemos} / ${pState.stats.whistleblows}</b></div>
          <div><span>Real Fixes</span><b>${this.career.state.totalRealFixes + pState.stats.realFixes}</b></div>
        </div>

        <div class="btn-row">
          <button class="btn-primary" id="btn-play-again">
            🔄 PLAY 4-WAY AGAIN AS ${pState.name.toUpperCase()}
          </button>
          <button class="btn-secondary" id="btn-switch-char">
            🎭 CHANGE MANAGER
          </button>
          <button class="btn-secondary" id="btn-return-title">
            🏠 TITLE SCREEN
          </button>
        </div>
      </div>
    `;

    const showcaseHost = document.getElementById('pm-end-showcase');
    if (showcaseHost) {
      this.endShowcase.mountInto(showcaseHost, {
        managerId: sim.playerId,
        isWin,
        mode: 'hero',
      });
    }

    document.getElementById('btn-play-again')?.addEventListener('click', () => {
      sfx.playClick();
      this.hideModal();
      this.cb.onRestartFromPostMortem();
    });
    document.getElementById('btn-switch-char')?.addEventListener('click', () => {
      sfx.playClick();
      this.cb.onSwitchCharacterFromPostMortem();
    });
    document.getElementById('btn-return-title')?.addEventListener('click', () => {
      sfx.playClick();
      this.showTitleModal('splash', false);
    });
  }

  public hideModal(): void {
    this.endShowcase.destroy();
    this.modalEl.classList.add('hidden');
    this.syncOverlayInputBlock();
  }

  /** Scene hook `onHudSync`: redraw everything from the simulation. */
  public render(sim: GameSimulation, isAnimating = false): void {
    if (this.lastSim !== sim) {
      // New voyage / preview: forget everything that described the previous simulation.
      this.turnBanner = null;
      this.tickerLines = [];
      this.endTurnWarning = null;
      this.frozenTcMap.clear();
      this.displayedTcMap.clear();
      this.quickMenu = null;
      this.hoverInfo = null;
      this.coachBase = null;
      this.shownOrder = [];
    }
    this.lastSim = sim;
    this.isCurrentlyAnimating = isAnimating;

    const p = sim.player;
    const pid = sim.playerId;
    const h = sim.helicopter;
    const selectedUid = this.cb.getSelectedHandUid();
    const playerCanAct = this.canPlayerAct(sim);
    const disabledAll = !playerCanAct;

    if (!sim.isPlayerTurn || p.status !== 'active') {
      this.quickMenu = null;
      this.endTurnWarning = null;
    }
    if (!isAnimating && !this.rivalPlaybackActive) {
      // Playback is over: the simulation is the truth again.
      this.turnBanner = null;
      this.frozenTcMap.clear();
      this.shownOrder = [...sim.turnOrder];
    }

    this.updateCoachProgress(sim);

    // ==================== 1. TOP-LEFT INITIATIVE RIBBON ====================
    this.renderInitiativeRibbon(sim);

    // ==================== 2. TOP-RIGHT MINIMAL STAR-SKY UTILITY PILL ====================
    const curSpeed = this.cb.getGameSpeed();
    const speedLabel = `${curSpeed}x`;

    this.topRightPillEl.innerHTML = `
      <span class="tr-turn">ROUND ${sim.round}</span>
      <span class="tr-dot">·</span>
      <button class="tr-speed ${curSpeed > 1 ? 'fast' : ''}" id="hud-btn-speed" title="Cycle animation speed [V]: 1x • 2x • 4x (rival turns and the ship phase too)">${speedLabel}</button>
      <button class="tr-icon ${this.beautifyFxState ? 'fx-on' : ''}" id="hud-btn-fx" title="Toggle Micro-Bloom FX">${renderPixelIcon('hype', 12)}</button>
      <button class="tr-icon ${this.helpOpen ? 'active' : ''}" id="hud-btn-tour" title="Rules &amp; key legend">?</button>
      <button class="tr-icon ${sfx.muted ? 'muted' : ''}" id="hud-btn-mute" title="Mute / Unmute">${sfx.muted ? UI_ICONS.soundOff : UI_ICONS.soundOn}</button>
      <button class="tr-icon" id="hud-btn-title" title="Title Screen">${UI_ICONS.home}</button>
    `;

    document.getElementById('hud-btn-speed')?.addEventListener('click', () => {
      sfx.playClick();
      this.cb.onCycleGameSpeed();
      this.render(sim, isAnimating);
    });
    document.getElementById('hud-btn-fx')?.addEventListener('click', () => {
      sfx.playClick();
      if (this.cb.onToggleBeautifyFx) {
        this.beautifyFxState = this.cb.onToggleBeautifyFx();
      }
      this.render(sim, isAnimating);
    });
    document.getElementById('hud-btn-tour')?.addEventListener('click', () => {
      sfx.playClick();
      this.helpOpen = !this.helpOpen;
      this.render(sim, isAnimating);
    });
    document.getElementById('hud-btn-mute')?.addEventListener('click', () => {
      sfx.muted = !sfx.muted;
      this.render(sim, isAnimating);
    });
    document.getElementById('hud-btn-title')?.addEventListener('click', () => {
      sfx.playClick();
      this.showTitleModal('splash', sim.outcome === 'ongoing');
    });

    // ==================== 2b. TOP-CENTRE TURN BANNER ====================
    this.renderTurnBanner();

    // ==================== 3. DIEGETIC HELIPAD GANTRY & CENTERED BRASS KEEL PLAQUE ====================
    const roundsToHeli = Math.max(0, h.arrivalSprint - sim.round);
    const padLeader = sim.getLeadingHelipadBidder();
    const padPath = p.roomId === 'helipad' ? null : sim.findShortestPath(pid, 'helipad');
    const padMp = padPath && padPath.reachable && !padPath.blocked ? padPath.mpCost : 99;
    const canWalkPad =
      !disabledAll &&
      Boolean(padPath) &&
      padMp < 99 &&
      (padPath?.segments[0]?.mpCost ?? 99) <= p.mp;
    const gantryCls =
      sim.finalStandTurnsLeft > 0 || h.phase === 'hovering'
        ? 'is-hovering'
        : roundsToHeli <= 1
          ? 'is-soon'
          : '';
    const hullNeed = sim.saveShipReinforcedTarget;
    const standNeed = sim.finalStandReinforcedTarget;
    const workingRooms = sim.workingRoomCount;
    const stakeTag = p.seatStaked ? ' · YOUR SEAT IS STAKED' : ' · STAKE A SEAT TO BID';

    const gantryText =
      sim.finalStandTurnsLeft > 0
        ? `${renderPixelIcon('shield', 12)} FINAL STAND (${sim.finalStandTurnsLeft} ROUND${sim.finalStandTurnsLeft !== 1 ? 'S' : ''} LEFT) · HOLD ≥${standNeed}/${workingRooms} HULL!`
        : h.phase === 'exhausted'
          ? `${renderPixelIcon('chopper', 13)} NO CHOPPERS LEFT`
          : h.phase === 'hovering'
            ? padLeader
              ? `${renderPixelIcon('crown', 12)} ${padLeader === pid ? 'YOU LEAD' : `${RIVAL_PROFILES[padLeader].name.toUpperCase()} LEADS`} · ${h.turnsLeft > 1 ? 'TOUCHDOWN' : 'LIFTOFF'}!`
              : `${renderPixelIcon('chopper', 13)} CHOPPER #${h.chopperNumber} ${h.turnsLeft > 1 ? `LANDED (${h.turnsLeft} ROUNDS)` : 'FINAL LIFTOFF'}${stakeTag}`
            : `CHOPPER #${h.chopperNumber} IN ${roundsToHeli} ROUND${roundsToHeli !== 1 ? 'S' : ''}${stakeTag}`;

    this.helipadGantryEl.className = `ss-helipad-gantry ${gantryCls} ${canWalkPad ? 'clickable' : ''}`;
    this.helipadGantryEl.title = canWalkPad
      ? `Click to walk to the Helipad (${padMp} MP${padMp > p.mp ? `, you have ${p.mp}: walks part of the way` : ''}). Use its Stake Seat station (1 AP) with all 3 badges: the staked manager with the highest $TC boards.`
      : 'Single-seat rescue helicopter. Stake a Seat on the Helipad (1 AP, all 3 badges): the staked manager with the highest $TC boards at liftoff.';
    this.helipadGantryEl.innerHTML = `<span class="hg-inner">${gantryText}</span>`;
    this.helipadGantryEl.onclick = canWalkPad
      ? () => {
          sfx.playClick();
          this.cb.onWalkHelipad();
        }
      : null;

    const reinfCount = sim.reinforcedRoomCount;
    const myReinf = sim.playerReinforcedRoomCount;
    const myNeed = sim.playerReinforcedCreditTarget;
    const suspectCount = sim.suspectPatchedRoomCount;
    const canPledgeSave =
      !disabledAll &&
      sim.finalStandTurnsLeft === 0 &&
      h.chopperNumber === 3 &&
      h.phase === 'hovering';

    if (canPledgeSave) {
      this.keelPlaqueEl.className = 'ss-keel-plaque pledge-ready';
      this.keelPlaqueEl.innerHTML = `
        <button class="keel-pledge-btn" id="btn-pledge-save" title="Wave off Chopper #3 and make a 2-round Final Stand: hold ≥${standNeed}/${workingRooms} reinforced rooms to save the ship (Turnaround Founder win)!">
          ${renderPixelIcon('shield', 12)} STAY &amp; SAVE SHIP (${reinfCount}/${standNeed})
        </button>
      `;
      document.getElementById('btn-pledge-save')?.addEventListener('click', () => {
        sfx.playClick();
        this.cb.onPledgeSaveShip();
      });
    } else {
      this.keelPlaqueEl.className = `ss-keel-plaque ${reinfCount >= hullNeed - 1 ? 'savior-glow' : ''}`;
      this.keelPlaqueEl.title = `Save-the-Ship win: reinforce ${hullNeed} of the ${workingRooms} working rooms (at least ${myNeed} your own work) with every room at 1 water or less, OR survive a Final Stand with ≥${standNeed} reinforced rooms.${suspectCount > 0 ? ` ${suspectCount} Patched room(s) can be audited with Git Blame!` : ''}`;
      this.keelPlaqueEl.innerHTML = `
        <span class="kp-rivet l"></span>
        <span class="kp-text">${renderPixelIcon('shield', 11)} HULL SAVED: <b>${reinfCount}/${hullNeed}</b> <em>· YOURS ${myReinf}/${myNeed}</em>${suspectCount > 0 ? ` <em>· ${suspectCount} AUDITABLE</em>` : ''}</span>
        <span class="kp-rivet r"></span>
      `;
    }

    this.refreshQuickMenu(sim);
    this.renderRoomActionStrips(sim);
    this.renderRoomPopover();
    this.renderHoverTip();

    // ==================== 4. UNIFIED RIVETED BRASS & NAVY BRIDGE CONSOLE ====================
    this.renderBridgeConsole(sim, selectedUid, speedLabel, curSpeed);

    this.renderTicker();
    this.renderHelpCard();
    this.renderCoachmark();
  }

  /**
   * Top-left plaque: portraits in initiative order with live $TC, a marker on whoever is
   * acting, the ship-phase wave at the end, and next round's projected order underneath.
   */
  private renderInitiativeRibbon(sim: GameSimulation): void {
    const p = sim.player;
    const pid = sim.playerId;
    const selectedUid = this.cb.getSelectedHandUid();
    const banner = this.getEffectiveBanner(sim);
    const inPlayback = banner !== null && banner === this.turnBanner;

    const order = (
      inPlayback && this.shownOrder.length > 0 ? this.shownOrder : sim.turnOrder
    ).filter((id) => Boolean(sim.managers[id]));
    const benched = sim.activeManagerIds.filter((id) => !order.includes(id));
    const activeIdx = !banner
      ? -1
      : banner.kind === 'ship_phase'
        ? order.length
        : banner.kind === 'round_start' || !banner.managerId
          ? -1
          : order.indexOf(banner.managerId);
    const shownRound = banner?.round ?? sim.round;

    const availableBadgesInHand = new Set(
      sim.playerHand
        .filter((s) => !s.played && p.ap >= DECK_CARD_CATALOG[s.cardId].apCost)
        .map((s) => DECK_CARD_CATALOG[s.cardId].badgeGranted)
        .filter(Boolean),
    );

    const tcOf = (id: ManagerId): number =>
      sim.managers[id].status === 'escaped'
        ? sim.managers[id].compEarnedK
        : sim.calculateLiveCompBreakdown(id).totalCompK;
    // The crown marks the highest live $TC (it wins the chopper bid), whatever the turn order.
    const leaderId =
      order
        .filter((id) => sim.managers[id].status === 'active')
        .sort((a, b) => tcOf(b) - tcOf(a))[0] ?? null;

    const targetTcMap = new Map<ManagerId, number>();
    const mapRivalIntentIcon = (raw?: string): string => {
      if (!raw) return '';
      if (raw.includes('🚁')) return renderPixelIcon('chopper', 9);
      if (raw.includes('🛠') || raw.includes('💧') || raw.includes('⚙')) return renderPixelIcon('wrench', 9);
      if (raw.includes('🔍')) return renderPixelIcon('lens', 9);
      if (raw.includes('☕') || raw.includes('🤝')) return renderPixelIcon('network', 9);
      if (raw.includes('🔒') || raw.includes('🔀') || raw.includes('▼')) return renderPixelIcon('bolt', 9);
      if (raw.includes('🥾')) return renderPixelIcon('boot', 9);
      return renderPixelIcon('chip', 9);
    };

    /** `idx` is the manager's place in this round's order; null = escaped / sunk, shown after the wave. */
    const slotHtml = (id: ManagerId, idx: number | null): string => {
      const m = sim.managers[id];
      const prof = RIVAL_PROFILES[id];
      const liveTc = tcOf(id);
      const targetTc = this.frozenTcMap.get(id) ?? liveTc;
      targetTcMap.set(id, targetTc);
      if (!this.displayedTcMap.has(id)) {
        this.displayedTcMap.set(id, targetTc);
      }
      const shownTc = Math.round(this.displayedTcMap.get(id) ?? targetTc);

      const isOut = idx === null;
      const isActive = !isOut && idx === activeIdx;
      const isDone = !isOut && activeIdx >= 0 && idx < activeIdx;
      const isLeader = !isOut && id === leaderId;
      const tele = !m.isPlayer && !isOut ? sim.rivalTelegraphs[id] : undefined;
      const personaDef = !m.isPlayer && m.personaId ? CPU_PERSONA_CATALOG[m.personaId] : null;
      const nextLabel = tele ? cleanHudText(tele.shortLabel) : '';

      const nameLine = isOut
        ? `${m.status === 'sunk' ? 'SUNK' : 'OUT'} · ${m.name.toUpperCase()}`
        : m.isPlayer
          ? isActive
            ? '▶ YOUR TURN'
            : 'YOU'
          : `${isActive ? '▶ ' : ''}${m.name.toUpperCase()}`;

      const thirdLine = isOut
        ? ''
        : m.isPlayer
          ? `<div class="cp-ribbons" id="bp-seals-box">
               <span class="cp-ribbon ${m.badgeTiers.hype >= 2 ? 'gold' : m.badges.hype ? 'on hype' : availableBadgesInHand.has('hype') ? 'avail' : ''}" title="Hype ${m.badgeTiers.hype}/2">${renderPixelIcon('hype', 9)}${m.badgeTiers.hype >= 2 ? '★' : ''}</span>
               <span class="cp-ribbon ${m.badgeTiers.impact >= 2 ? 'gold' : m.badges.impact ? 'on impact' : availableBadgesInHand.has('impact') ? 'avail' : ''}" title="Impact ${m.badgeTiers.impact}/2">${renderPixelIcon('impact', 9)}${m.badgeTiers.impact >= 2 ? '★' : ''}</span>
               <span class="cp-ribbon ${m.badgeTiers.network >= 2 ? 'gold' : m.badges.network ? 'on net' : availableBadgesInHand.has('network') ? 'avail' : ''}" title="Network ${m.badgeTiers.network}/2">${renderPixelIcon('network', 9)}${m.badgeTiers.network >= 2 ? '★' : ''}</span>
             </div>`
          : `<div class="cp-next ${tele && tele.reachableThisTurn === false ? 'far' : ''}">${
              m.exposedTurns > 0 ? renderPixelIcon('lens', 9) : mapRivalIntentIcon(tele?.icon)
            } ${nextLabel ? `NEXT: ${nextLabel}` : 'PLANNING'}</div>`;

      const orderWord = isOut ? '' : ` • Acts #${(idx ?? 0) + 1} in round ${shownRound}`;
      const tooltip = m.isPlayer
        ? `${prof.name} (You) — $${liveTc}K TC${orderWord} • Collect Hype, Impact & Network ribbons, then Stake a Seat on the Helipad!`
        : `${prof.name}${personaDef ? ` (${personaDef.name}: ${personaDef.shortTag})` : ''}${orderWord} • ${
            tele
              ? `NEXT: ${nextLabel}${typeof tele.mpCost === 'number' ? ` (${tele.mpCost} MP away${tele.reachableThisTurn === false ? ', may fall short' : ''})` : ''}`
              : prof.traitName
          }${m.seatStaked ? ' • Seat staked on the Helipad' : ''}`;

      return `
        <div class="cp-slot ${m.isPlayer ? 'is-you' : 'is-rival'} ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''} ${isLeader ? 'is-leader' : ''} ${isOut ? 'is-escaped' : ''}"
             ${m.isPlayer ? 'id="score-main-box"' : `data-rival="${id}"`}
             title="${attr(tooltip)}">
          <div class="cp-portrait-box" style="border-color:${m.isPlayer ? '#fde047' : prof.cssColor}">
            <span class="cp-rank-num">${isOut ? '—' : (idx ?? 0) + 1}</span>
            ${isLeader ? `<span class="cp-crown" title="Highest $TC: wins the chopper bid!">${renderPixelIcon('crown', 13)}</span>` : ''}
            ${m.seatStaked && !isOut ? `<span class="cp-staked" title="Seat staked">${renderPixelIcon('chopper', 10)}</span>` : ''}
            <img src="${prof.portraitPath}" alt="${m.name}" />
            <span class="cp-tc" data-mgr-tc="${id}">$${shownTc}K</span>
          </div>
          <div class="cp-name" style="color:${m.isPlayer ? '#fef08a' : prof.cssColor}">${nameLine}</div>
          ${thirdLine}
        </div>
      `;
    };

    const waveActive = activeIdx === order.length && order.length > 0;
    const waveHtml =
      sim.outcome === 'ongoing'
        ? `<div class="cp-slot cp-wave ${waveActive ? 'is-active' : ''}" title="Ship Phase: after every manager has had a turn, leaks spread, the ship takes on water and the chopper clock ticks.">
             <div class="cp-wave-box">${renderPixelIcon('wave', 26)}</div>
             <div class="cp-name">${waveActive ? '▶ ' : ''}SHIP PHASE</div>
             <div class="cp-next">END OF R${shownRound}</div>
           </div>`
        : '';

    // During playback the sim may already be in the next round: then ITS order is "next".
    const nextOrder =
      sim.outcome !== 'ongoing'
        ? []
        : banner && banner.round < sim.round
          ? sim.turnOrder
          : sim.previewNextRoundOrder();
    const claimId =
      banner && banner.round < sim.round
        ? null
        : (sim.initiativeClaims.find((id) => sim.managers[id]?.status === 'active') ?? null);
    const nextRowHtml =
      nextOrder.length > 0
        ? `<div class="cp-next-round" title="Projected initiative for round ${shownRound + 1}: lowest $TC acts first, ties rotate. Captain's Log and Calendar Hijack jump to the front. It can still change as $TC moves.">
             <span>NEXT ROUND</span>
             ${nextOrder
               .map(
                 (id) =>
                   `<img class="${id === pid ? 'you' : ''}" src="${RIVAL_PROFILES[id].portraitPath}" alt="${RIVAL_PROFILES[id].name}" style="border-color:${id === pid ? '#fde047' : RIVAL_PROFILES[id].cssColor}" />`,
               )
               .join('<i>›</i>')}
             ${claimId ? `<em>${claimId === pid ? 'YOU JUMP' : `${RIVAL_PROFILES[claimId].name.toUpperCase()} JUMPS`} THE QUEUE</em>` : ''}
           </div>`
        : '';

    const relicsHtml = this.career.state.perks
      .map((pkId) => {
        const def = PERK_CATALOG.find((x) => x.id === pkId);
        return def
          ? `<span class="relic-chip" data-relic="${pkId}" title="${attr(`${def.name}: ${def.tagline}`)}">${renderPixelIcon('relic', 11)} <span>${def.name}</span></span>`
          : '';
      })
      .join('');

    let targetCancelHtml = '';
    if (selectedUid) {
      const selSlot = sim.playerHand.find((c) => c.uid === selectedUid);
      const selDef = selSlot ? DECK_CARD_CATALOG[selSlot.cardId] : null;
      targetCancelHtml = `
        <button class="status-tag targeting" id="btn-cancel-target" title="Cancel [ESC]">
          SELECT ROOM FOR "${selDef?.name?.toUpperCase() ?? 'CARD'}" <span>✕</span>
        </button>
      `;
    }

    const all3Stamped = sim.hasAllBadges(pid);
    const hasCreds = sim.hasChopperCredentials(pid);
    const playerLocked = sim.isManagerSubmergedLocked(pid);
    const credBadgeHtml =
      p.status !== 'active'
        ? ''
        : playerLocked
          ? `<span class="pass-flag locked">${renderPixelIcon('droplet', 10)} FLOODED!</span>`
          : p.seatStaked
            ? `<span class="pass-flag ready">✓ SEAT STAKED</span>`
            : hasCreds
              ? `<span class="pass-flag ready" title="Walk to the Helipad and use its Stake Seat station (1 AP) to bid">✓ CHOPPER READY · STAKE A SEAT</span>`
              : all3Stamped
                ? `<span class="pass-flag need-gold" title="Choppers #2 &amp; #3 require 2 Gold ★★ Seals">NEED ★★ SEALS</span>`
                : '';

    const subStripParts = [
      targetCancelHtml,
      credBadgeHtml,
      sim.activeEvent
        ? `<span class="event-pill" title="${attr(sim.activeEvent.detail)}">${cleanHudText(sim.activeEvent.title)}</span>`
        : '',
      // Sprint Goal: one public bonus per round, first manager to do it takes it.
      sim.roundBounty
        ? sim.roundBounty.claimedBy
          ? `<span class="event-pill" style="opacity:0.55" title="This round's Sprint Goal is gone">GOAL CLAIMED BY ${attr(RIVAL_PROFILES[sim.roundBounty.claimedBy].name.toUpperCase())}</span>`
          : `<span class="event-pill" title="First manager to do it this round takes the bonus">${cleanHudText(sim.roundBounty.title)} +$${Math.round(sim.roundBounty.rewardK * sim.hazardPayMult)}K</span>`
        : '',
      // Flood track: how deep the ship sits, where it sinks, and what Hazard Pay that buys.
      (() => {
        const water = sim.totalShipWater;
        const sinkAt = sim.sinkTotalWaterThreshold;
        const stage = sim.floodStage;
        const cells = [0, 1, 2, 3, 4]
          .map((i) => {
            const filled = water >= (i + 1) * 6 || (i === 4 && water >= sinkAt);
            const partial = !filled && water > i * 6;
            const color = i >= 4 ? '#ef4444' : i >= 3 ? '#fb923c' : '#38bdf8';
            return `<span style="display:inline-block;width:11px;height:7px;margin-right:2px;border:1px solid ${color};background:${filled ? color : partial ? color + '66' : 'transparent'}"></span>`;
          })
          .join('');
        const mult = sim.getHazardPayMultFor(sim.playerId);
        const danger = stage >= 3;
        return `<span class="event-pill" style="${danger ? 'border-color:#ef4444;color:#fecaca' : ''}" title="Water aboard: ${water} of ${sinkAt} before the hull gives out (or ${sim.submergedRoomCount} of ${sim.sinkSubmergedThreshold} rooms submerged). Every payout is multiplied by Hazard Pay while the ship sits this low.">FLOOD ${cells} ${water}/${sinkAt}${mult > 1 ? ` · HAZARD PAY x${mult.toFixed(2)}` : ''}</span>`;
      })(),
      // Leave now or stay: what the next chopper banks, and what holding out is worth.
      (() => {
        const p = sim.player;
        if (p.status !== 'active' || sim.helicopter.phase === 'exhausted' || !sim.hasAllBadges(sim.playerId)) return '';
        const bank = sim.getBankPreview();
        const stay =
          bank.nextChopperBonusK !== null
            ? ` · STAY: NEXT CHOPPER +$${bank.nextChopperBonusK}K`
            : ' · LAST CHOPPER';
        return `<span class="event-pill" title="Boarding Chopper #${bank.chopperNumber} banks your package safely. If nobody who escapes later out-earns you, Top Earner adds +$${bank.topEarnerK}K. Staying aboard keeps earning (with Hazard Pay) but the ship may sink first.">BANK #${bank.chopperNumber}: $${bank.bankNowK}K (+$${bank.topEarnerK}K TOP EARNER)${stay}</span>`;
      })(),
      relicsHtml ? `<div class="relic-strip">${relicsHtml}</div>` : '',
    ].filter(Boolean);

    this.crewPlaqueEl.innerHTML = `
      <div class="cp-brass-frame">
        <div class="cp-order-row">
          ${order.map((id, idx) => slotHtml(id, idx)).join('')}
          ${waveHtml}
          ${benched.map((id) => slotHtml(id, null)).join('')}
        </div>
        ${nextRowHtml}
      </div>
      ${subStripParts.length > 0 ? `<div class="cp-sub-row">${subStripParts.join('')}</div>` : ''}
    `;

    this.animateTcCounters(targetTcMap);

    this.crewPlaqueEl.querySelectorAll('.cp-slot.is-rival').forEach((card) => {
      const rid = (card as HTMLElement).dataset.rival as ManagerId;
      card.addEventListener('mouseenter', () => this.cb.onHoverRival(rid));
      card.addEventListener('mouseleave', () => this.cb.onHoverRival(null));
    });
    document.getElementById('btn-cancel-target')?.addEventListener('click', () => {
      sfx.playClick();
      this.cb.onCancelHandSelection();
    });
  }

  /** Bottom brass console: MP / AP pips, Hustle, gadget, hand cards with cost chips, End Turn, Undo / Reset. */
  private renderBridgeConsole(
    sim: GameSimulation,
    selectedUid: string | null,
    speedLabel: string,
    curSpeed: GameSpeedPreset,
  ): void {
    const p = sim.player;
    const h = sim.helicopter;
    const isAnimating = this.isCurrentlyAnimating;
    const disabledAll = !this.canPlayerAct(sim);

    const canBoard = sim.canManagerBoardChopper(p);
    const readyOnPad = p.roomId === 'helipad' && p.seatStaked && h.phase === 'hovering' && canBoard;
    const isLiftoffNow = readyOnPad && h.turnsLeft <= 1;

    const gDef = GADGET_CATALOG[p.gadgetId];
    const canGadget = !disabledAll && sim.canUsePlayerGadget();
    let gadgetSub = `[Q] ${gDef.name.toUpperCase()}`;
    if (p.embargoActive) gadgetSub = 'ACTIVE +$150K!';
    else if (p.gadgetCooldown > 0) gadgetSub = `[Q] ${p.gadgetCooldown}T CD`;
    else if (gDef.maxCharges > 0 && p.gadgetChargesLeft <= 0) gadgetSub = '[Q] SPENT';

    const lootDef = p.heldLoot ? LOOT_ITEM_CATALOG[p.heldLoot] : null;
    const canLoot = !disabledAll && sim.canUsePlayerLoot();

    // Pips: one per point of the turn's base budget; anything above it (Hustle, Double Shot, Sprint) reads "+N".
    const pipRow = (kind: 'mp' | 'ap', have: number, max: number): string => {
      const icon = kind === 'mp' ? 'boot' : 'bolt';
      const pips = Array.from(
        { length: max },
        (_, idx) => `<span class="bc-pip ${idx < have ? 'on' : 'off'}">${renderPixelIcon(icon, 15)}</span>`,
      ).join('');
      const extra = Math.max(0, have - max);
      return `${pips}${extra > 0 ? `<span class="bc-pip-extra">+${extra}</span>` : ''}`;
    };
    const canHustle = !disabledAll && sim.canHustle();

    const handCardsHtml = sim.playerHand
      .map((slot, idx) => {
        const def = DECK_CARD_CATALOG[slot.cardId];
        const summary = sim.getCardDisplaySummary(slot.cardId);
        const previews = Object.values(sim.getCardRoomPreviews(slot.cardId));
        const reachableNow = previews.some((pv) => pv.valid || pv.validAfterMove);
        // Legal targets the player cannot walk into range of with the MP on hand.
        const farMp = previews
          .filter((pv) => pv.legalTarget && !pv.valid && !pv.validAfterMove && pv.mpCost > p.mp && pv.mpCost < 99)
          .map((pv) => pv.mpCost);
        const hasAp = p.ap >= summary.apCost;
        const canPlay = !disabledAll && !slot.played && hasAp && reachableNow;
        // Still selectable when a Hustle could bring a target into reach, so the board can show where.
        const canSelect = canPlay || (!disabledAll && !slot.played && hasAp && farMp.length > 0);
        const isSelected = selectedUid === slot.uid;

        const cleanPrimary = cleanHudText(summary.primaryPill.toUpperCase());
        const cleanCash = cleanHudText(summary.cashPill);
        const costChip = `${summary.apCost} AP · ${summary.rangeLabel}`;

        const impactPrimary = slot.played
          ? '✓ PLAYED'
          : isSelected
            ? 'SELECT ROOM'
            : cleanPrimary;
        const impactSecondary = slot.played
          ? ''
          : !hasAp
            ? `NEEDS ${summary.apCost} AP`
            : !reachableNow && farMp.length > 0
              ? `NEEDS ${Math.min(...farMp)} MP · HUSTLE?`
              : !reachableNow
                ? 'NO TARGET IN REACH'
                : summary.badgeNeeded
                  ? `+★${summary.badgeNeeded.toUpperCase()} · ${cleanCash}`
                  : cleanCash;

        const pinBtnHtml = !slot.played
          ? `<span class="pin-chip ${slot.pinned ? 'pinned' : ''}" data-pin-uid="${slot.uid}" title="Pin card [P] for next turn">${slot.pinned ? 'PIN' : '·'}</span>`
          : '';

        return `
          <div class="bc-card-slot">
            <button class="hand-card cat-${def.category} ${summary.upgraded ? 'upgraded-card' : ''} ${slot.pinned ? 'pinned-card' : ''} ${isSelected ? 'selected' : ''} ${canPlay && Boolean(summary.badgeNeeded) ? 'needs-badge-foil' : ''} ${slot.played ? 'played' : ''} ${canSelect && !canPlay ? 'needs-move' : ''}"
                    data-huid="${slot.uid}"
                    title="${attr(`${def.name} [${idx + 1}] — ${costChip}: ${cleanPrimary} (${cleanCash}) — ${summary.hintText}`)}"
                    ${canSelect ? '' : 'disabled'}>
              <span class="bc-key">${idx + 1}</span>
              ${
                !slot.played && canPlay && summary.recommended
                  ? `<span class="bc-rec">★</span>`
                  : summary.upgraded
                    ? `<span class="bc-rec up">+</span>`
                    : ''
              }
              <span class="bc-cost-chip range-${summary.range} ${summary.rangeLabel === 'SELF' ? 'range-self' : ''}">${costChip}</span>
              <div class="bc-art-icon">${getCardPixelIcon(slot.cardId, 24)}</div>
              <div class="bc-card-title">${def.name.toUpperCase()}${summary.upgraded ? '+' : ''}</div>
              <div class="bc-impact tone-${summary.primaryTone}">${impactPrimary}</div>
              ${impactSecondary ? `<div class="bc-sub-impact">${impactSecondary}</div>` : ''}
            </button>
            ${pinBtnHtml}
          </div>
        `;
      })
      .join('');

    const drawPeekNames =
      sim.drawPile.length > 0
        ? sim.drawPile.map((cid) => DECK_CARD_CATALOG[cid].name).join(' • ')
        : 'Reshuffling discard next turn';

    const warn = disabledAll ? null : this.endTurnWarning;
    // Not the player's turn yet (a rival is acting / playback): the lever is locked.
    const endLocked =
      isAnimating ||
      this.rivalPlaybackActive ||
      (sim.outcome === 'ongoing' && p.status === 'active' && !sim.isPlayerTurn);
    const endCls = warn ? 'warn' : !endLocked && (p.ap === 0 || readyOnPad) ? 'pulse-go' : '';
    const endTitle = warn
      ? `${warn.apLeft} AP${warn.mpLeft > 0 ? ` and ${warn.mpLeft} MP` : ''} unspent. Press End Turn again to end the turn anyway.`
      : isLiftoffNow
        ? 'Claim Helicopter Seat!'
        : 'End Turn [Space / Enter]: rivals act in initiative order, then the Ship Phase floods the ship';
    const canUndo = !disabledAll && sim.canUndo;

    this.bridgeConsoleEl.innerHTML = `
      <span class="brass-rivet tl"></span>
      <span class="brass-rivet tr"></span>
      <span class="brass-rivet bl"></span>
      <span class="brass-rivet br"></span>

      <div class="bc-left-bay">
        <div class="bc-pips-col ${disabledAll ? 'is-idle' : ''}">
          <div class="bc-pip-row mp ${this.coachStep === 1 ? 'coach-spotlight' : ''}" id="bc-mp-row"
               title="Move Points: ${p.mp} left (${p.maxMp} per turn, unused MP is lost). Door 1 · ladder up 2 · ladder down 1 · wading into water +1 / +2. Walking never costs AP.">
            ${pipRow('mp', p.mp, p.maxMp)}
          </div>
          <div class="bc-pip-row ap ${this.coachStep === 2 ? 'coach-spotlight' : ''}"
               title="Action Points: ${p.ap} left (${p.maxAp} per turn). Cards, Station Actions and leak choices cost AP.">
            ${pipRow('ap', p.ap, p.maxAp)}
          </div>
          <button class="bc-hustle-btn" id="btn-hustle" ${canHustle ? '' : 'disabled'}
                  title="Hustle [H]: spend 1 AP for +2 MP, as often as you have AP">
            <b>HUSTLE</b>
            <span>1 AP → +2 MP</span>
          </button>
        </div>
        <div class="bc-gadget-col">
          <div class="bc-ap-readout"><b>${p.mp}</b> MP · <b>${p.ap}</b> AP</div>
          <button class="bc-mug-btn ${p.embargoActive ? 'embargo-on' : ''}"
                  id="btn-use-gadget"
                  title="${attr(`${gDef.name} [Q] (0 AP): ${gDef.description}`)}"
                  ${canGadget ? '' : 'disabled'}>
            <span class="bc-mug-ico">${getGadgetPixelIcon(p.gadgetId, 20)}</span>
            <span class="bc-mug-lbl">${gadgetSub}</span>
          </button>
          ${
            lootDef && p.heldLoot
              ? `<button class="bc-loot-pill" id="btn-use-loot" title="${attr(`${lootDef.name} [E] (0 AP): ${lootDef.shortEffect}`)}" ${canLoot ? '' : 'disabled'}>
                   [E] ${getLootPixelIcon(p.heldLoot, 12)} ${lootDef.name}
                 </button>`
              : ''
          }
        </div>
      </div>

      <div class="bc-card-well">
        ${handCardsHtml}
      </div>

      <div class="bc-right-bay">
        <button class="bc-telegraph-lever ${endCls} ${this.coachStep === 3 ? 'coach-spotlight' : ''}"
                id="btn-end-sprint"
                title="${attr(`${endTitle} • Draw Pile (${sim.drawPile.length}): ${drawPeekNames}`)}"
                ${endLocked ? 'disabled' : ''}>
          <span class="telegraph-tbar"></span>
          ${
            warn
              ? `<span class="et-warn">${warn.apLeft} AP${warn.mpLeft > 0 ? ` · ${warn.mpLeft} MP` : ''}<br/>UNSPENT</span>`
              : `<span class="telegraph-arrows">◀ ▶</span>`
          }
          <span class="et-title">${warn ? 'END ANYWAY?' : isLiftoffNow ? 'CLAIM SEAT' : readyOnPad ? 'HOLD PAD' : 'END TURN'}</span>
        </button>
        <div class="bc-util-stack">
          <button class="bc-mini-btn" id="btn-undo" ${canUndo ? '' : 'disabled'} title="Undo last move [Z]. Moves can be undone until you take an action or reveal hidden information.">
            ${UI_ICONS.undo}
            <span>UNDO</span>
          </button>
          <button class="bc-mini-btn" id="btn-reset" ${canUndo ? '' : 'disabled'} title="Reset [R]: rewind every move that can still be undone">
            <span>RESET</span>
          </button>
          <button class="bc-mini-btn ${curSpeed > 1 ? 'fast' : ''}" id="btn-console-speed" title="Cycle game speed [V]: 1x • 2x • 4x">
            <span>${speedLabel}</span>
          </button>
        </div>
      </div>
    `;

    document.getElementById('btn-use-gadget')?.addEventListener('click', () => {
      this.cb.onUseGadget();
    });
    document.getElementById('btn-use-loot')?.addEventListener('click', () => {
      this.cb.onUseLoot();
    });
    document.getElementById('btn-hustle')?.addEventListener('click', () => {
      sfx.playClick();
      this.cb.onHustle();
    });
    const mpRow = document.getElementById('bc-mp-row');
    mpRow?.addEventListener('mouseenter', () => this.cb.onHoverMoveGauge(true));
    mpRow?.addEventListener('mouseleave', () => this.cb.onHoverMoveGauge(false));
    document.getElementById('btn-undo')?.addEventListener('click', () => this.cb.onUndo());
    document.getElementById('btn-reset')?.addEventListener('click', () => this.cb.onResetSprint());
    document.getElementById('btn-console-speed')?.addEventListener('click', () => {
      sfx.playClick();
      this.cb.onCycleGameSpeed();
      this.rerender();
    });
    document.getElementById('btn-end-sprint')?.addEventListener('click', () => {
      this.cb.onHoverHandCard(null);
      this.cb.onEndSprint();
    });

    this.bridgeConsoleEl.querySelectorAll('.pin-chip[data-pin-uid]').forEach((chip) => {
      chip.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const uid = (chip as HTMLElement).dataset.pinUid!;
        this.cb.onTogglePinCard(uid);
      });
    });

    this.bridgeConsoleEl.querySelectorAll('.hand-card[data-huid]').forEach((btn) => {
      const el = btn as HTMLButtonElement;
      const uid = el.dataset.huid!;
      el.addEventListener('mouseenter', () => this.cb.onHoverHandCard(uid));
      el.addEventListener('mouseleave', () => this.cb.onHoverHandCard(null));

      el.addEventListener('pointerdown', (downEv: PointerEvent) => {
        if (el.disabled || downEv.button !== 0) return;
        const startX = downEv.clientX;
        const startY = downEv.clientY;
        let dragging = false;

        const slot = sim.playerHand.find((s) => s.uid === uid);
        const def = slot ? DECK_CARD_CATALOG[slot.cardId] : null;

        const onMove = (moveEv: PointerEvent) => {
          const dist = Math.hypot(moveEv.clientX - startX, moveEv.clientY - startY);
          if (!dragging && dist > 8) {
            dragging = true;
            if (def) {
              this.dragGhostEl.innerHTML = `<span>${def.icon} <b>${def.name}</b></span><small>Drop on glowing room</small>`;
              this.dragGhostEl.classList.remove('hidden');
            }
            this.cb.onBeginCardDrag(uid);
          }
          if (dragging) {
            this.dragGhostEl.style.left = `${moveEv.clientX}px`;
            this.dragGhostEl.style.top = `${moveEv.clientY}px`;
            this.cb.onMoveCardDrag(moveEv.clientX, moveEv.clientY);
          }
        };

        const onUp = (upEv: PointerEvent) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          this.dragGhostEl.classList.add('hidden');
          if (dragging) {
            this.cb.onEndCardDrag(upEv.clientX, upEv.clientY);
          } else {
            this.cb.onSelectHandCard(uid);
          }
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    });
  }

  private animateTcCounters(targetTcMap: Map<ManagerId, number>): void {
    if (this.tcAnimFrame !== null) {
      window.cancelAnimationFrame(this.tcAnimFrame);
      this.tcAnimFrame = null;
    }

    const startMap = new Map<ManagerId, number>();
    let needsRoll = false;
    for (const [id, target] of targetTcMap.entries()) {
      const cur = this.displayedTcMap.get(id) ?? target;
      startMap.set(id, cur);
      if (Math.abs(target - cur) >= 1) needsRoll = true;
    }
    if (!needsRoll) return;

    const startTime = performance.now();
    const duration = 290;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      for (const [id, target] of targetTcMap.entries()) {
        const from = startMap.get(id) ?? target;
        const val = from + (target - from) * ease;
        this.displayedTcMap.set(id, t >= 1 ? target : val);
        const el = this.crewPlaqueEl.querySelector(`[data-mgr-tc="${id}"]`);
        if (el) el.textContent = `$${Math.round(val)}K`;
      }
      if (t < 1) {
        this.tcAnimFrame = window.requestAnimationFrame(step);
      } else {
        this.tcAnimFrame = null;
      }
    };
    this.tcAnimFrame = window.requestAnimationFrame(step);
  }

  // ==================== FIRST-VOYAGE COACHMARKS & HELP CARD ====================

  /** Ends the tour and remembers it (same localStorage convention as the career meta / speed setting). */
  private completeCoachTour(): void {
    this.coachStep = 0;
    this.coachBase = null;
    try {
      localStorage.setItem(COACH_DONE_KEY, '1');
    } catch {
      // ignore storage restrictions
    }
  }

  /**
   * Coachmarks advance from what the player actually did: (1) moved once, (2) spent an
   * action, (3) ended a turn. A step the player did not get to simply waits for their next turn.
   */
  private updateCoachProgress(sim: GameSimulation): void {
    if (this.coachStep === 0 || this.titleScreen?.isVisible) return;
    const p = sim.player;
    if (sim.outcome !== 'ongoing' || p.status !== 'active') return;

    const base = this.coachBase;
    if (!base) {
      if (sim.isPlayerTurn && !this.rivalPlaybackActive) {
        this.coachBase = { roomId: p.roomId, ap: p.ap, round: sim.round };
      }
      return;
    }

    // After End Turn the simulation already sits at the player's NEXT turn, so the round moved on.
    const turnEnded = this.rivalPlaybackActive || !sim.isPlayerTurn || sim.round !== base.round;
    if (turnEnded) {
      if (this.coachStep === 3) this.completeCoachTour();
      else this.coachBase = null;
      return;
    }

    const arm = (step: 2 | 3): void => {
      this.coachStep = step;
      this.coachBase = { roomId: p.roomId, ap: p.ap, round: sim.round };
    };
    if (this.coachStep === 1 && p.roomId !== base.roomId) arm(2);
    else if (this.coachStep === 2 && p.ap < base.ap) arm(3);
  }

  private renderCoachmark(): void {
    const isBlocked =
      Boolean(this.titleScreen?.isVisible) ||
      !this.modalEl.classList.contains('hidden') ||
      this.rivalPlaybackActive;
    if (this.coachStep === 0 || isBlocked) {
      this.coachEl.classList.add('hidden');
      return;
    }

    const boot = renderPixelIcon('boot', 13);
    const bolt = renderPixelIcon('bolt', 13);
    const steps = {
      1: {
        posCls: 'pos-console-left',
        title: `${boot} Boots = movement. Click a cyan room to walk.`,
        body: 'You get <b>4 Move Points</b> every turn: a door costs 1, a ladder up 2, a ladder down 1, deep water more. Unused boots are lost, and walking never costs lightning.',
      },
      2: {
        posCls: 'pos-console-left',
        title: `${bolt} Lightning = actions. Use the station here.`,
        body: 'Every room has a built-in <b>Station Action</b> for <b>1 AP</b> (first come, first served each round). Cards and leak fixes spend lightning too. Short on boots? <b>Hustle</b> turns 1 AP into +2 MP.',
      },
      3: {
        posCls: 'pos-console-right',
        title: 'End Turn: rivals act in order, then the ship takes on water.',
        body: 'The ribbon top-left shows who acts next: the <b>lowest $TC goes first</b>. After everyone, the <b>Ship Phase</b> spreads the leaks. Press <kbd>Space</kbd> or pull the lever.',
      },
    }[this.coachStep];

    this.coachEl.className = `ss-coachmark ${steps.posCls}`;
    this.coachEl.innerHTML = `
      <div class="cm-kicker">FIRST VOYAGE • ${this.coachStep} OF 3</div>
      <div class="cm-title">${steps.title}</div>
      <div class="cm-body">${steps.body}</div>
      <div class="cm-actions">
        <button class="cm-skip" id="cm-btn-skip">Skip tips</button>
        <button class="cm-next" id="cm-btn-next">${this.coachStep < 3 ? 'Got it →' : 'Got it!'}</button>
      </div>
    `;

    document.getElementById('cm-btn-skip')?.addEventListener('click', () => {
      sfx.playClick();
      this.completeCoachTour();
      this.rerender();
    });
    document.getElementById('cm-btn-next')?.addEventListener('click', () => {
      sfx.playClick();
      if (this.coachStep < 3) {
        this.coachStep = (this.coachStep + 1) as 2 | 3;
        this.coachBase = null;
      } else {
        this.completeCoachTour();
      }
      this.rerender();
    });
  }

  /** The (?) card: the rules in six lines plus the key legend. Numbers come from the simulation. */
  private renderHelpCard(): void {
    const sim = this.lastSim;
    const blocked =
      Boolean(this.titleScreen?.isVisible) || !this.modalEl.classList.contains('hidden');
    if (!this.helpOpen || !sim || blocked) {
      this.helpCardEl.classList.add('hidden');
      return;
    }
    const p = sim.player;
    const boot = renderPixelIcon('boot', 12);
    const bolt = renderPixelIcon('bolt', 12);
    const html = `
      <div class="hc-head">
        <b>HOW A ROUND WORKS</b>
        <button class="rp-close" data-help-close title="Close [Esc]">✕</button>
      </div>
      <div class="hc-rule">${boot}<div><b>Move Points · ${p.maxMp} per turn.</b> Walking costs MP only: door 1, ladder up 2, ladder down 1, +1 / +2 to wade into water 2 / 3. Unused MP is lost.</div></div>
      <div class="hc-rule">${bolt}<div><b>Action Points · ${p.maxAp} per turn.</b> Cards cost their printed AP. Station Actions and leak choices (Fix it Right / AI Patch / Git Blame) cost 1 AP.</div></div>
      <div class="hc-rule">${renderPixelIcon('dash', 12)}<div><b>Hustle.</b> Spend 1 AP for +2 MP, as often as you have AP.</div></div>
      <div class="hc-rule">${renderPixelIcon('lens', 12)}<div><b>Range.</b> ON-SITE: stand in the room. REACH 1: your room or one next to it. REMOTE: from anywhere. SELF: affects only you. The game walks you into range when your MP allows.</div></div>
      <div class="hc-rule">${renderPixelIcon('gear', 12)}<div><b>Stations.</b> Every room has one built-in action. Most can be used once per round by whoever gets there first.</div></div>
      <div class="hc-rule">${renderPixelIcon('crown', 12)}<div><b>Initiative.</b> One manager acts at a time. Lowest $TC goes first, ties rotate. Captain's Log and Calendar Hijack jump to the front next round. Rival plans show as NEXT.</div></div>
      <div class="hc-rule">${renderPixelIcon('wave', 12)}<div><b>Ship Phase.</b> After every manager's turn the leaks spread and the ship takes on water. Choppers are scheduled in rounds.</div></div>
      <div class="hc-rule">${renderPixelIcon('chopper', 12)}<div><b>Winning.</b> Earn all 3 badges, Stake a Seat on the Helipad, and hold the highest $TC at liftoff. Or save the ship: ${sim.saveShipReinforcedTarget} of ${sim.workingRoomCount} rooms reinforced, ${sim.playerReinforcedCreditTarget} of them your own work.</div></div>
      <div class="hc-rule">${UI_ICONS.undo}<div><b>Undo.</b> Moves can be undone until you take an action or reveal hidden information. Reset rewinds all of them.</div></div>
      <div class="hc-keys">
        <span><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> cards</span>
        <span><kbd>H</kbd> Hustle</span>
        <span><kbd>Space</kbd> End Turn / skip rivals</span>
        <span><kbd>Z</kbd> Undo</span>
        <span><kbd>R</kbd> Reset</span>
        <span><kbd>Tab</kbd> cycle reachable rooms</span>
        <span><kbd>Enter</kbd> confirm room</span>
        <span><kbd>W</kbd> walk</span>
        <span><kbd>S</kbd> station</span>
        <span><kbd>F</kbd><kbd>A</kbd><kbd>G</kbd> fix / AI patch / blame</span>
        <span><kbd>Q</kbd> gadget</span>
        <span><kbd>E</kbd> loot</span>
        <span><kbd>P</kbd> pin card</span>
        <span><kbd>V</kbd> speed</span>
        <span><kbd>Esc</kbd> cancel</span>
      </div>
      <button class="hc-tour" data-help-tour>Replay the first-voyage tips</button>
    `;
    this.helpCardEl.classList.remove('hidden');
    if (this.helpCardEl.dataset.sig !== html) {
      this.helpCardEl.dataset.sig = html;
      this.helpCardEl.innerHTML = html;
    }
  }

  private injectStyles(): void {
    const style = document.createElement('style');
    style.textContent = `
      /* ==================== 1. CONCEPT D+ TOP-LEFT CREW RANK PLAQUE ==================== */
      .px-svg-ico {
        display: inline-block;
        image-rendering: pixelated;
        vertical-align: -2px;
        flex-shrink: 0;
      }
      .card-px-art {
        vertical-align: middle;
      }
      .ss-crew-plaque {
        position: absolute;
        top: 8px;
        left: 10px;
        z-index: 24;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 5px;
        pointer-events: none;
      }
      .cp-brass-frame {
        pointer-events: auto;
        display: flex;
        align-items: stretch;
        gap: 6px;
        background: linear-gradient(180deg, rgba(16, 26, 48, 0.96) 0%, rgba(8, 14, 28, 0.98) 100%);
        border: 2px solid #d4a24c;
        border-bottom-width: 3.5px;
        border-bottom-color: #8c621d;
        border-radius: 10px;
        padding: 5px 7px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(254, 240, 138, 0.28);
      }
      .cp-slot {
        display: flex;
        flex-direction: column;
        align-items: center;
        min-width: 62px;
        padding: 2px 4px;
        border-radius: 7px;
        cursor: help;
        transition: transform 0.12s ease, background 0.12s ease;
      }
      .cp-slot.is-rival:hover {
        background: rgba(56, 189, 248, 0.14);
        transform: translateY(-1px);
      }
      .cp-slot.is-you {
        background: linear-gradient(180deg, rgba(234, 179, 8, 0.22) 0%, rgba(161, 98, 7, 0.12) 100%);
        border: 1px solid rgba(253, 224, 71, 0.55);
      }
      .cp-slot.is-escaped {
        opacity: 0.62;
      }
      .cp-portrait-box {
        position: relative;
        width: 40px;
        height: 40px;
        border-radius: 6px;
        border: 2px solid #64748b;
        background: #0b1325;
        overflow: visible;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.55);
      }
      .cp-slot.is-you .cp-portrait-box {
        box-shadow: 0 0 10px rgba(253, 224, 71, 0.48);
      }
      .cp-portrait-box img {
        width: 100%;
        height: 100%;
        border-radius: 4px;
        object-fit: cover;
        display: block;
      }
      .cp-rank-num {
        position: absolute;
        top: -4px;
        left: -5px;
        font-size: 8.5px;
        font-weight: 900;
        padding: 1px 4px;
        border-radius: 4px;
        background: #090f1d;
        border: 1px solid #64748b;
        color: #e2e8f0;
        line-height: 1.1;
      }
      .cp-slot.is-leader .cp-rank-num {
        background: #713f12;
        border-color: #fde047;
        color: #fef08a;
      }
      .cp-crown {
        position: absolute;
        top: -9px;
        right: -6px;
        font-size: 12px;
        filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.9));
      }
      .cp-ribbons {
        position: absolute;
        bottom: -6px;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        gap: 2px;
        z-index: 3;
      }
      .cp-ribbon {
        min-width: 13px;
        height: 13px;
        padding: 0 2px;
        border-radius: 999px;
        font-size: 8px;
        font-weight: 900;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: #0f172a;
        border: 1px dashed #475569;
        color: #64748b;
      }
      .cp-ribbon.avail {
        border-style: solid;
        border-color: #fde047;
        color: #e2e8f0;
      }
      .cp-ribbon.on.hype { background: #78350f; border: 1px solid #fde047; color: #fef9c3; }
      .cp-ribbon.on.impact { background: #065f46; border: 1px solid #34d399; color: #d1fae5; }
      .cp-ribbon.on.net { background: #0c4a6e; border: 1px solid #38bdf8; color: #e0f2fe; }
      .cp-ribbon.gold {
        background: #a16207;
        border: 1.5px solid #fef08a;
        color: #ffffff;
        box-shadow: 0 0 6px rgba(250, 204, 21, 0.7);
      }
      .cp-rival-pip {
        position: absolute;
        bottom: -5px;
        right: -5px;
        width: 16px;
        height: 16px;
        border-radius: 999px;
        background: #0d172a;
        border: 1px solid #475569;
        font-size: 9px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .cp-name {
        margin-top: 6px;
        font-size: 9px;
        font-weight: 900;
        letter-spacing: 0.02em;
        white-space: nowrap;
      }
      .cp-tc {
        font-size: 11px;
        font-weight: 900;
        color: #f8fafc;
        line-height: 1.15;
      }
      .cp-slot.is-leader .cp-tc {
        color: #4ade80;
      }
      .cp-slot.is-you .cp-tc {
        color: #fef08a;
      }
      .cp-sub-row {
        pointer-events: auto;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 5px;
      }

      .pass-flag {
        font-size: 9.5px;
        font-weight: 900;
        padding: 3px 8px;
        border-radius: 999px;
        white-space: nowrap;
      }
      .pass-flag.ready { background: rgba(6, 95, 70, 0.92); border: 1px solid #34d399; color: #a7f3d0; }
      .pass-flag.locked { background: rgba(127, 29, 29, 0.92); border: 1px solid #f87171; color: #fecaca; }

      .status-tag {
        font-size: 10px;
        font-weight: 800;
        padding: 3px 10px;
        border-radius: 999px;
        white-space: nowrap;
      }
      .status-tag.targeting {
        background: #854d0e;
        border: 1.5px solid #fde047;
        color: #fef9c3;
        font-family: inherit;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.55);
      }

      .relic-strip { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
      .relic-chip {
        height: 21px;
        padding: 0 7px;
        border-radius: 999px;
        background: linear-gradient(180deg, rgba(24, 34, 62, 0.94) 0%, rgba(11, 18, 34, 0.96) 100%);
        border: 1px solid #d4a24c;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 9px;
        font-weight: 900;
        color: #fef08a;
        cursor: help;
        box-shadow: 0 3px 8px rgba(0, 0, 0, 0.52);
      }

      .event-pill {
        font-size: 9.5px;
        font-weight: 800;
        padding: 3px 9px;
        border-radius: 999px;
        background: rgba(88, 28, 135, 0.85);
        border: 1px solid #c084fc;
        color: #f3e8ff;
        white-space: nowrap;
        cursor: help;
      }

      /* ==================== 2. TOP-RIGHT STAR-SKY UTILITY PILL ==================== */
      .ss-top-right-pill {
        position: absolute;
        top: 8px;
        right: 10px;
        z-index: 24;
        display: flex;
        align-items: center;
        gap: 5px;
        background: rgba(9, 16, 32, 0.88);
        border: 1.5px solid rgba(148, 163, 184, 0.42);
        border-radius: 999px;
        padding: 4px 8px 4px 11px;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.55);
        backdrop-filter: blur(4px);
      }
      .tr-turn {
        font-size: 10.5px;
        font-weight: 900;
        color: #e2e8f0;
        letter-spacing: 0.03em;
      }
      .tr-dot { color: #64748b; font-weight: 900; }
      .tr-speed {
        height: 23px;
        padding: 0 7px;
        border-radius: 999px;
        background: rgba(6, 78, 59, 0.55);
        border: 1px solid #34d399;
        color: #86efac;
        font-family: inherit;
        font-size: 10px;
        font-weight: 900;
        cursor: pointer;
      }
      .tr-speed.fast {
        background: rgba(133, 77, 14, 0.72);
        border-color: #fde047;
        color: #fef08a;
      }
      .tr-icon {
        width: 24px;
        height: 24px;
        border-radius: 999px;
        background: rgba(22, 32, 56, 0.88);
        border: 1px solid #334155;
        color: #cbd5e1;
        font-family: inherit;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .tr-icon svg { width: 12.5px; height: 12.5px; }
      .tr-icon:hover { border-color: #94a3b8; color: #ffffff; }
      .tr-icon.active { background: #0284c7; border-color: #7dd3fc; color: #ffffff; }
      .tr-icon.fx-on { border-color: #fde047; color: #fef08a; }
      .tr-icon.muted { border-color: #ef4444; color: #fca5a5; }

      /* ==================== 3. DIEGETIC SHIP WORLD HUD (GANTRY, KEEL & ROOM CHIPS) ==================== */
      .ss-world-hud {
        position: absolute;
        inset: 0;
        z-index: 16;
        pointer-events: none;
        overflow: hidden;
      }
      .ss-helipad-gantry {
        position: absolute;
        transform: translate(-50%, -50%);
        pointer-events: auto;
        background: linear-gradient(180deg, rgba(13, 22, 42, 0.96) 0%, rgba(7, 12, 24, 0.98) 100%);
        border: 2px solid #d4a24c;
        border-bottom-width: 3px;
        border-bottom-color: #8c621d;
        border-radius: 7px;
        padding: 4px 12px;
        font-size: 10.5px;
        font-weight: 900;
        letter-spacing: 0.03em;
        color: #fde047;
        white-space: nowrap;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(254, 240, 138, 0.25);
      }
      .ss-helipad-gantry.clickable {
        cursor: pointer;
        transition: filter 0.12s ease;
      }
      .ss-helipad-gantry.clickable:hover {
        filter: brightness(1.15);
        border-color: #fef08a;
      }
      .ss-helipad-gantry.is-soon {
        border-color: #fbbf24;
        color: #fef9c3;
      }
      .ss-helipad-gantry.is-hovering {
        background: linear-gradient(180deg, #065f46 0%, #043f2e 100%);
        border-color: #4ade80;
        border-bottom-color: #166534;
        color: #ecfdf5;
        animation: blinkPulse 0.7s infinite alternate;
      }

      .ss-keel-plaque {
        position: absolute;
        transform: translate(-50%, -50%);
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        background: linear-gradient(180deg, #3b280c 0%, #231606 54%, #150d03 100%);
        border: 2px solid #eab308;
        border-bottom-color: #854d0e;
        border-radius: 5px;
        padding: 3px 11px;
        font-size: 10px;
        font-weight: 900;
        letter-spacing: 0.04em;
        color: #fef08a;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
        white-space: nowrap;
        cursor: help;
        box-shadow: 0 5px 12px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(254, 240, 138, 0.28);
      }
      .ss-keel-plaque .kp-text {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .ss-keel-plaque b { color: #6ee7b7; font-weight: 900; }
      .ss-keel-plaque em {
        font-style: normal;
        color: #fde68a;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
        font-size: 9px;
      }
      .kp-rivet {
        width: 4px;
        height: 4px;
        border-radius: 50%;
        background: radial-gradient(circle at 35% 35%, #fef9c3 0%, #713f12 85%);
        box-shadow: 0 1px 0 rgba(0, 0, 0, 0.5);
      }
      .ss-keel-plaque.savior-glow {
        border-color: #6ee7b7;
        box-shadow: 0 0 14px rgba(52, 211, 153, 0.6), 0 4px 10px rgba(0, 0, 0, 0.65);
      }
      .keel-pledge-btn {
        background: linear-gradient(180deg, #059669 0%, #047857 100%);
        border: 1.5px solid #6ee7b7;
        color: #ffffff;
        font-family: inherit;
        font-size: 9.5px;
        font-weight: 900;
        padding: 2px 8px;
        border-radius: 4px;
        cursor: pointer;
        animation: blinkPulse 0.7s infinite alternate;
      }

      .ss-room-chips-layer {
        position: absolute;
        inset: 0;
        pointer-events: none;
      }
      .ss-room-action-strip {
        position: absolute;
        transform: translate(-50%, -50%);
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        pointer-events: none;
        z-index: 17;
      }
      .rm-bevel-chip {
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-family: inherit;
        font-size: 9.5px;
        font-weight: 900;
        letter-spacing: 0.02em;
        padding: 3.5px 8px;
        border-radius: 6px;
        border: 1.5px solid #64748b;
        border-bottom-width: 3px;
        color: #ffffff;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.24);
        transition: transform 0.1s ease, filter 0.1s ease;
      }
      .rm-bevel-chip:hover:not(:disabled) {
        transform: translateY(-2px) scale(1.03);
        filter: brightness(1.14);
      }
      .rm-bevel-chip:disabled {
        opacity: 0.42;
        cursor: not-allowed;
      }
      .rm-bevel-chip.chip-fix {
        background: linear-gradient(180deg, #0d9488 0%, #065f46 100%);
        border-color: #6ee7b7;
        border-bottom-color: #064e3b;
        color: #ecfdf5;
      }
      .rm-bevel-chip.chip-ai {
        background: linear-gradient(180deg, #b45309 0%, #78350f 100%);
        border-color: #fde047;
        border-bottom-color: #451a03;
        color: #fef9c3;
      }
      .rm-bevel-chip.chip-blame {
        background: linear-gradient(180deg, #6d28d9 0%, #4c1d95 100%);
        border-color: #d8b4fe;
        border-bottom-color: #2e1065;
        color: #f3e8ff;
      }
      .rm-bevel-chip.chip-walk,
      .rm-bevel-chip.chip-sky,
      .rm-bevel-chip.chip-cyan {
        background: linear-gradient(180deg, #0369a1 0%, #0c4a6e 100%);
        border-color: #7dd3fc;
        border-bottom-color: #082f49;
        color: #e0f2fe;
      }
      .rm-bevel-chip.chip-close {
        background: #1e293b;
        border-color: #64748b;
        border-bottom-color: #0f172a;
        padding: 3.5px 6px;
        color: #cbd5e1;
      }
      .rm-bevel-chip kbd {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 14px;
        height: 14px;
        padding: 0 3px;
        margin-right: 3px;
        font-size: 8.5px;
        background: rgba(9, 14, 26, 0.78);
        border: 1px solid rgba(255, 255, 255, 0.32);
        border-radius: 3px;
        color: #fef08a;
      }

      /* ==================== 4. UNIFIED RIVETED BRASS & NAVY BRIDGE CONSOLE ==================== */
      .ss-bridge-console {
        position: absolute;
        bottom: 6px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 26;
        display: flex;
        align-items: stretch;
        gap: 10px;
        background: linear-gradient(180deg, #16233d 0%, #0a1224 100%);
        border: 2.5px solid #d4a24c;
        border-bottom-width: 4.5px;
        border-bottom-color: #7c5316;
        border-radius: 14px;
        padding: 7px 12px 8px;
        box-shadow:
          0 12px 34px rgba(0, 0, 0, 0.82),
          inset 0 1px 0 rgba(254, 240, 138, 0.32),
          inset 0 0 0 2px rgba(15, 23, 42, 0.85);
      }
      .brass-rivet {
        position: absolute;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: radial-gradient(circle at 35% 35%, #fef08a 0%, #b47b24 70%, #5c3a09 100%);
        pointer-events: none;
      }
      .brass-rivet.tl { top: 5px; left: 5px; }
      .brass-rivet.tr { top: 5px; right: 5px; }
      .brass-rivet.bl { bottom: 5px; left: 5px; }
      .brass-rivet.br { bottom: 5px; right: 5px; }

      .bc-left-bay {
        display: flex;
        align-items: center;
        gap: 8px;
        padding-right: 10px;
        border-right: 1.5px solid rgba(212, 162, 76, 0.35);
      }
      .bc-gadget-col {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        min-width: 82px;
      }
      .bc-ap-readout {
        font-size: 10.5px;
        font-weight: 800;
        color: #94a3b8;
        letter-spacing: 0.04em;
      }
      .bc-ap-readout b {
        color: #f8fafc;
        font-size: 12px;
      }
      .bc-mug-btn {
        width: 100%;
        background: linear-gradient(180deg, #1b2a4a 0%, #0f182c 100%);
        border: 1.5px solid #475569;
        border-bottom-width: 3px;
        border-bottom-color: #090e1a;
        border-radius: 8px;
        padding: 4px 7px;
        color: #f8fafc;
        font-family: inherit;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        transition: transform 0.12s ease, border-color 0.12s ease;
      }
      .bc-mug-btn:hover:not(:disabled) {
        transform: translateY(-2px);
        border-color: #7dd3fc;
      }
      .bc-mug-btn:disabled {
        opacity: 0.42;
        cursor: not-allowed;
      }
      .bc-mug-btn.embargo-on {
        border-color: #fde047;
        background: linear-gradient(180deg, #5c3409 0%, #2a1704 100%);
      }
      .bc-mug-ico { font-size: 18px; line-height: 1; }
      .bc-mug-lbl {
        font-size: 8.5px;
        font-weight: 900;
        color: #cbd5e1;
        white-space: nowrap;
        max-width: 92px;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .bc-loot-pill {
        width: 100%;
        background: linear-gradient(180deg, #713f12 0%, #422006 100%);
        border: 1px solid #fde047;
        border-radius: 5px;
        padding: 2px 5px;
        font-family: inherit;
        font-size: 8.5px;
        font-weight: 900;
        color: #fef9c3;
        cursor: pointer;
        white-space: nowrap;
        animation: blinkPulse 0.85s infinite alternate;
      }

      /* Brass Slotted Card Well with Physical Cards Rising Above the Rim */
      .bc-card-well {
        display: flex;
        align-items: flex-end;
        gap: 8px;
        background: linear-gradient(180deg, rgba(180, 126, 42, 0.24) 0%, rgba(10, 15, 28, 0.85) 100%);
        border: 1.5px solid rgba(212, 162, 76, 0.65);
        border-radius: 10px;
        padding: 4px 8px 3px;
      }
      .bc-card-slot {
        position: relative;
        margin-top: -18px;
        display: flex;
      }
      .hand-card {
        position: relative;
        overflow: hidden;
        width: 138px;
        min-height: 106px;
        background: #141e33;
        color: #f8fafc;
        border: 2px solid #475569;
        border-bottom-width: 4px;
        border-radius: 9px;
        padding: 6px 6px 5px;
        font-family: inherit;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        gap: 2px;
        text-align: center;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 6px 14px rgba(0, 0, 0, 0.6);
        transition: transform 0.14s cubic-bezier(0.2, 0.9, 0.3, 1), box-shadow 0.14s ease, filter 0.14s ease;
      }
      .hand-card.upgraded-card {
        box-shadow: inset 0 1px 0 rgba(254, 240, 138, 0.35), 0 6px 16px rgba(234, 179, 8, 0.24);
      }
      .hand-card.needs-badge-foil::after {
        content: '';
        position: absolute;
        top: 0;
        bottom: 0;
        width: 48px;
        background: linear-gradient(
          105deg,
          rgba(255, 255, 255, 0) 0%,
          rgba(254, 240, 138, 0.22) 50%,
          rgba(255, 255, 255, 0) 100%
        );
        transform: skewX(-20deg);
        pointer-events: none;
        animation: foilSweep 3.4s ease-in-out infinite;
      }
      @keyframes foilSweep {
        0%, 62% { left: -64px; }
        100% { left: 125%; }
      }
      .hand-card:hover:not(:disabled) {
        transform: translateY(-8px);
        filter: brightness(1.08);
      }
      .hand-card.cat-fix:hover:not(:disabled) {
        box-shadow: 0 0 14px rgba(52, 211, 153, 0.65), 0 10px 20px rgba(0, 0, 0, 0.68);
      }
      .hand-card.cat-hype:hover:not(:disabled) {
        box-shadow: 0 0 14px rgba(250, 204, 21, 0.65), 0 10px 20px rgba(0, 0, 0, 0.68);
      }
      .hand-card.cat-network:hover:not(:disabled) {
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.65), 0 10px 20px rgba(0, 0, 0, 0.68);
      }
      .hand-card.cat-sabotage:hover:not(:disabled) {
        box-shadow: 0 0 14px rgba(248, 113, 113, 0.65), 0 10px 20px rgba(0, 0, 0, 0.68);
      }
      .hand-card.selected {
        transform: translateY(-12px);
        border-color: #ffffff !important;
        box-shadow: 0 0 0 2.5px #fde047, 0 12px 24px rgba(0, 0, 0, 0.78);
      }
      .hand-card.played { opacity: 0.24; filter: grayscale(0.9); }
      .hand-card:disabled:not(.played) { opacity: 0.44; cursor: not-allowed; }

      .bc-key {
        position: absolute;
        top: 4px;
        left: 6px;
        font-size: 9.5px;
        font-weight: 900;
        color: #e2e8f0;
        opacity: 0.92;
      }
      .bc-rec {
        position: absolute;
        top: 3px;
        right: 22px;
        font-size: 9.5px;
        font-weight: 900;
        color: #fde047;
      }
      .bc-art-icon {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 26px;
        margin-top: 5px;
        filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.62));
      }
      .bc-card-title {
        font-size: 9.5px;
        font-weight: 900;
        color: #ffffff;
        letter-spacing: 0.02em;
        line-height: 1.12;
        white-space: normal;
        max-width: 124px;
        min-height: 21px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .bc-impact {
        font-size: 9.5px;
        font-weight: 900;
        padding: 1.5px 6px;
        border-radius: 4px;
        background: rgba(9, 14, 26, 0.65);
        color: #bae6fd;
        white-space: nowrap;
      }
      .bc-impact.tone-water { color: #67e8f9; }
      .bc-impact.tone-hazard { color: #fda4af; }
      .bc-sub-impact {
        font-size: 9px;
        font-weight: 800;
        color: #fef08a;
        white-space: nowrap;
      }

      .hand-card.cat-fix { border-color: #34d399; border-bottom-color: #065f46; background: linear-gradient(180deg, #0e4038 0%, #071f1b 100%); }
      .hand-card.cat-hype { border-color: #eab308; border-bottom-color: #713f12; background: linear-gradient(180deg, #422b0c 0%, #1d1205 100%); }
      .hand-card.cat-network { border-color: #38bdf8; border-bottom-color: #0c4a6e; background: linear-gradient(180deg, #0f3657 0%, #071a2b 100%); }
      .hand-card.cat-sabotage { border-color: #f87171; border-bottom-color: #7f1d1d; background: linear-gradient(180deg, #4c1820 0%, #220a0e 100%); }

      /* Right Bay: Maritime Ship Telegraph END TURN Lever + Undo/Speed */
      .bc-right-bay {
        display: flex;
        align-items: stretch;
        gap: 6px;
        padding-left: 10px;
        border-left: 1.5px solid rgba(212, 162, 76, 0.35);
      }
      .bc-telegraph-lever {
        position: relative;
        width: 88px;
        border: 2px solid #fbbf24;
        border-bottom-width: 4px;
        border-bottom-color: #9a3412;
        border-radius: 10px;
        background: linear-gradient(180deg, #f97316 0%, #c2410c 100%);
        color: #ffffff;
        font-family: inherit;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        padding: 6px 6px 7px;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.38), 0 4px 12px rgba(0, 0, 0, 0.55);
        transition: transform 0.12s ease, filter 0.12s ease;
      }
      .bc-telegraph-lever:hover:not(:disabled) {
        transform: translateY(-2px);
        filter: brightness(1.1);
      }
      .bc-telegraph-lever:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
      .bc-telegraph-lever.pulse-go {
        border-color: #86efac;
        border-bottom-color: #14532d;
        background: linear-gradient(180deg, #16a34a 0%, #0d6330 100%);
        animation: blinkPulse 0.65s infinite alternate;
      }
      .telegraph-tbar {
        display: block;
        width: 36px;
        height: 11px;
        border-radius: 3px;
        background: linear-gradient(180deg, #94a3b8 0%, #334155 100%);
        border: 1.5px solid #0f172a;
        box-shadow: 0 3px 0 #1e293b;
      }
      .telegraph-arrows {
        font-size: 9px;
        color: rgba(254, 240, 138, 0.9);
        letter-spacing: 3px;
      }
      .et-title {
        font-size: 11px;
        font-weight: 900;
        letter-spacing: 0.03em;
        white-space: nowrap;
      }

      .bc-util-stack {
        display: flex;
        flex-direction: column;
        gap: 5px;
        width: 44px;
      }
      .bc-mini-btn {
        flex: 1;
        background: linear-gradient(180deg, #1a2744 0%, #0e1628 100%);
        border: 1.5px solid #475569;
        border-bottom-width: 2.5px;
        border-bottom-color: #070b14;
        border-radius: 7px;
        color: #cbd5e1;
        font-family: inherit;
        font-size: 8.5px;
        font-weight: 900;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1px;
        padding: 3px 2px;
      }
      .bc-mini-btn svg { width: 12px; height: 12px; }
      .bc-mini-btn:hover:not(:disabled) { border-color: #94a3b8; color: #ffffff; }
      .bc-mini-btn:disabled { opacity: 0.35; cursor: not-allowed; }
      .bc-mini-btn.fast { border-color: #fde047; color: #fef08a; }

      .ticker-pop { animation: chipBounce 0.34s cubic-bezier(0.22, 1.4, 0.36, 1); }
      @keyframes chipBounce {
        0% { transform: scale(1); }
        45% { transform: scale(1.12); }
        100% { transform: scale(1); }
      }
      @keyframes blinkPulse { from { opacity: 0.86; } to { opacity: 1; box-shadow: 0 0 12px currentColor; } }

      /* ==================== TOP-CENTRE TURN BANNER PLAQUE ==================== */
      .ss-turn-banner {
        position: absolute;
        top: 8px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 25;
        pointer-events: none;
      }
      .tb-plaque {
        display: flex;
        align-items: center;
        gap: 9px;
        background: linear-gradient(180deg, rgba(16, 26, 48, 0.97) 0%, rgba(8, 14, 28, 0.98) 100%);
        border: 2px solid #d4a24c;
        border-bottom-width: 3.5px;
        border-bottom-color: #8c621d;
        border-radius: 9px;
        padding: 6px 14px 5px;
        box-shadow: 0 8px 22px rgba(0, 0, 0, 0.66), inset 0 1px 0 rgba(254, 240, 138, 0.28);
        animation: bannerDrop 0.28s cubic-bezier(0.2, 0.9, 0.3, 1.2);
      }
      .tb-plaque.is-player { border-color: #fde047; }
      .tb-plaque.is-rival { border-color: var(--tb-accent, #d4a24c); }
      .tb-plaque.is-ship {
        border-color: #38bdf8;
        border-bottom-color: #075985;
        background: linear-gradient(180deg, #0b2a4a 0%, #071a30 100%);
      }
      .tb-text { text-align: center; }
      .tb-head {
        font-family: 'Press Start 2P', monospace;
        font-size: 10px;
        letter-spacing: 0.04em;
        color: var(--tb-accent, #fde047);
        white-space: nowrap;
        text-shadow: 0 2px 0 rgba(0, 0, 0, 0.6);
      }
      .tb-sub {
        margin-top: 4px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        font-size: 9.5px;
        font-weight: 800;
        letter-spacing: 0.03em;
        color: #cbd5e1;
        white-space: nowrap;
      }
      .tb-reroute {
        background: #7f1d1d;
        border: 1px solid #f87171;
        color: #fecaca;
        padding: 1px 6px;
        border-radius: 999px;
        font-size: 8.5px;
        font-weight: 900;
        letter-spacing: 0.05em;
        animation: rerouteShake 0.32s ease-in-out 3;
      }
      @keyframes bannerDrop {
        from { transform: translateY(-14px); opacity: 0; }
        to { transform: none; opacity: 1; }
      }
      @keyframes rerouteShake {
        0%, 100% { transform: translateX(0); }
        25% { transform: translateX(-3px); }
        75% { transform: translateX(3px); }
      }
      /* Narrow stages: the ribbon and the utility pill own the top edge, so the banner drops below them. */
      @media (max-width: 1160px) {
        .ss-turn-banner { top: 124px; }
      }

      .ss-showdown-banner {
        position: absolute;
        top: 48px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 28;
        background: #064e3b;
        border: 2px solid #fde047;
        border-radius: 12px;
        padding: 10px 20px;
        text-align: center;
        box-shadow: 0 14px 40px rgba(0, 0, 0, 0.85);
        pointer-events: none;
      }
      .sd-headline { font-size: 13px; color: #ffffff; }
      .sd-sub { font-size: 10.5px; color: #a7f3d0; margin-top: 2px; }

      .upgrade-bench {
        background: #121c33;
        border: 1.5px solid #eab308;
        border-radius: 9px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .ub-head { font-size: 11px; color: #fef08a; }
      .ub-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
      .ub-chip {
        background: #1a2642;
        border: 1.5px solid #334155;
        border-radius: 7px;
        padding: 7px 9px;
        color: #f8fafc;
        font-family: inherit;
        font-size: 11px;
        text-align: left;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .ub-chip.selected { border-color: #fde047; background: #3b2609; }
      .ub-chip small { font-size: 9.5px; color: #cbd5e1; }

      /* 3-Step Coachmark */
      .coach-spotlight {
        box-shadow: 0 0 0 2.5px #fde047, 0 0 22px rgba(250, 204, 21, 0.65) !important;
        border-radius: 10px;
      }
      .ss-coachmark {
        position: absolute;
        width: 348px;
        background: #111c38;
        border: 2px solid #fde047;
        border-radius: 10px;
        padding: 12px 14px;
        z-index: 32;
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.85);
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .ss-coachmark.pos-bottom { bottom: 132px; left: 50%; transform: translateX(-50%); }
      .ss-coachmark.pos-top-left { top: 88px; left: 12px; }
      .ss-coachmark.pos-top { top: 68px; right: 24px; }
      .cm-kicker { font-size: 9px; font-weight: 900; letter-spacing: 0.08em; color: #fde047; }
      .cm-title { font-size: 12.5px; font-weight: 900; color: #ffffff; }
      .cm-body { font-size: 11px; line-height: 1.45; color: #dbeafe; }
      .cm-actions { display: flex; justify-content: space-between; align-items: center; margin-top: 4px; }
      .cm-skip {
        background: transparent;
        border: 1px solid #475569;
        color: #cbd5e1;
        font-family: inherit;
        font-size: 10px;
        font-weight: 700;
        padding: 4px 10px;
        border-radius: 6px;
        cursor: pointer;
      }
      .cm-next {
        background: #fde047;
        border: none;
        color: #090d16;
        font-family: inherit;
        font-size: 10.5px;
        font-weight: 900;
        padding: 5px 13px;
        border-radius: 6px;
        cursor: pointer;
      }

      .hidden { display: none !important; }

      /* Modals */
      .ss-modal-backdrop { position: fixed; inset: 0; background: rgba(5, 8, 18, 0.86); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; z-index: 50; padding: 16px; }
      .ss-modal { background: #0f172a; border: 2px solid #38bdf8; border-radius: 12px; max-width: 820px; width: 100%; padding: 20px 24px; box-shadow: 0 24px 60px rgba(0,0,0,0.75); display: flex; flex-direction: column; gap: 12px; max-height: 92vh; overflow-y: auto; }
      .ss-modal.ss-modal-wide { max-width: 900px; }
      .eyebrow { font-size: 10px; font-weight: 800; letter-spacing: 0.1em; color: #38bdf8; }
      .ss-modal h2 { font-family: 'Press Start 2P', monospace; font-size: 15px; line-height: 1.4; }
      .subtitle { font-size: 12px; line-height: 1.5; color: #cbd5e1; margin: 0; }
      .comp-sheet { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; background: #131e35; border: 1px solid #334155; border-radius: 8px; padding: 12px; }
      .comp-sheet div { display: flex; flex-direction: column; gap: 3px; font-size: 10.5px; color: #94a3b8; }
      .comp-sheet b { font-size: 15px; color: #f8fafc; }
      .comp-sheet .cs-highlight b { color: #fde047; }

      /* Quarter Victory Compact Showcase + Summary Grid */
      .draft-hero-row {
        display: grid;
        grid-template-columns: 272px 1fr;
        gap: 12px;
        align-items: center;
      }
      .draft-summary-col {
        display: flex;
        flex-direction: column;
        gap: 9px;
        min-width: 0;
      }
      .draft-interactive-body {
        display: flex;
        flex-direction: column;
        gap: 11px;
      }

      /* Career Victory & Defeat End-Screen Hero Layout */
      .pm-hero-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.24fr) minmax(0, 1fr);
        gap: 14px;
        align-items: stretch;
      }
      .pm-art-stage {
        min-width: 0;
      }
      .pm-right-col {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 10px;
        min-width: 0;
      }
      @media (max-width: 760px) {
        .pm-hero-grid,
        .draft-hero-row {
          grid-template-columns: 1fr;
        }
      }

      /* LinkedIn Victory Departure Terminal */
      .linkedin-terminal {
        background: linear-gradient(180deg, #0b1c2c 0%, #07111d 100%);
        border: 2px solid #34d399;
        border-radius: 9px;
        overflow: hidden;
        box-shadow: 0 8px 22px rgba(0, 0, 0, 0.48);
      }
      .li-header {
        background: rgba(6, 78, 59, 0.72);
        border-bottom: 1px solid rgba(52, 211, 153, 0.35);
        padding: 8px 11px;
        display: flex;
        align-items: center;
        gap: 9px;
      }
      .li-avatar {
        width: 36px;
        height: 36px;
        border-radius: 6px;
        border: 1.5px solid #fde047;
        object-fit: cover;
      }
      .li-header b {
        display: block;
        font-size: 11px;
        color: #ecfdf5;
      }
      .li-header span {
        display: block;
        font-size: 9.5px;
        color: #86efac;
        font-weight: 700;
      }
      .li-body {
        padding: 10px 12px;
        font-size: 11.5px;
        line-height: 1.5;
        color: #e0f2fe;
        font-style: italic;
      }

      .pagerduty-terminal { background: #090d16; border: 2px solid #ef4444; border-radius: 8px; overflow: hidden; }
      .pd-header { background: #450a0a; color: #fecaca; font-size: 10.5px; padding: 7px 11px; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .pd-dot { width: 8px; height: 8px; border-radius: 50%; background: #ef4444; animation: blinkPulse 0.6s infinite alternate; flex-shrink: 0; }
      .pd-body { padding: 9px 12px; display: flex; flex-direction: column; gap: 5px; font-size: 11px; }
      .pd-alert { color: #fca5a5; }
      .pd-linkedin { color: #7dd3fc; border-top: 1px solid #1e293b; padding-top: 5px; }
      .btn-row { display: flex; gap: 10px; flex-wrap: wrap; }
      .btn-primary, .btn-secondary { padding: 11px 15px; border-radius: 6px; font-family: inherit; font-weight: 800; font-size: 11.5px; cursor: pointer; border: none; }
      .btn-primary { background: linear-gradient(90deg, #14b8a6, #0284c7); color: #fff; flex: 1; }
      .btn-secondary { background: #1e293b; color: #e2e8f0; border: 1px solid #475569; }
      .perk-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
      .perk-card { background: #162033; border: 2px solid #334155; border-radius: 8px; padding: 11px; cursor: pointer; display: flex; flex-direction: column; gap: 5px; }
      .perk-card.selected { border-color: #2dd4bf; background: #0d2d33; }
      .perk-badge { font-size: 9px; font-weight: 800; color: #2dd4bf; }
      .perk-title { font-weight: 800; font-size: 12.5px; color: #f8fafc; }
      .perk-tag { font-size: 10.5px; font-weight: 700; color: #fbbf24; }
      .perk-card p { font-size: 10.5px; line-height: 1.45; color: #cbd5e1; }
      .grudge-alert { display: flex; align-items: center; gap: 12px; background: #2f121b; border: 1px solid #f87171; border-radius: 8px; padding: 9px; font-size: 11.5px; color: #fecaca; }
      .grudge-alert img { width: 52px; height: 52px; border-radius: 6px; image-rendering: auto; filter: contrast(1.06) saturate(1.08); object-fit: cover; }
      .shop-row { display: flex; gap: 8px; flex-wrap: wrap; }
      .btn-shop { background: #1e293b; border: 1px solid #fbbf24; color: #fde68a; padding: 7px 11px; border-radius: 6px; font-family: inherit; font-size: 10.5px; font-weight: 700; cursor: pointer; }
      .btn-shop:disabled { opacity: 0.4; cursor: not-allowed; }
      .seal-pill.gold-seal {
        box-shadow: 0 0 10px rgba(250, 204, 21, 0.45);
        border-width: 2px;
      }
      .pass-flag.need-gold {
        background: #422006;
        color: #fde047;
        border: 1px solid #eab308;
        cursor: help;
      }
      .exposed-tag {
        font-size: 10px;
        filter: drop-shadow(0 0 4px #38bdf8);
      }
      .deck-peek-pill {
        font-size: 10.5px;
        font-weight: 800;
        padding: 3px 8px;
        border-radius: 6px;
        background: #141e33;
        border: 1px solid #334155;
        color: #bae6fd;
        cursor: help;
        margin-right: 4px;
      }
      .hand-card-wrap {
        position: relative;
        display: flex;
        min-width: 0;
      }
      .hand-card-wrap > .hand-card {
        width: 100%;
      }
      .hand-card.pinned-card {
        border-color: #fde047 !important;
      }
      .pin-chip {
        position: absolute;
        top: 3px;
        right: 4px;
        z-index: 4;
        font-size: 9px;
        font-weight: 800;
        padding: 1px 4px;
        border-radius: 4px;
        background: rgba(15, 23, 42, 0.72);
        border: 1px solid rgba(148, 163, 184, 0.35);
        color: #94a3b8;
        cursor: pointer;
        user-select: none;
        transition: transform 0.14s ease, color 0.12s ease, border-color 0.12s ease;
      }
      .bc-card-slot:hover .pin-chip {
        transform: translateY(-8px);
      }
      .pin-chip:hover {
        border-color: #fde047;
        color: #fef08a;
      }
      .pin-chip.pinned {
        background: #854d0e;
        border-color: #fde047;
        color: #fef9c3;
      }
      .medals-strip {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .medal-pill {
        font-size: 10px;
        font-weight: 800;
        padding: 4px 9px;
        border-radius: 999px;
        background: rgba(234, 179, 8, 0.18);
        border: 1px solid #fde047;
        color: #fef9c3;
      }
      .recon-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        background: #101b33;
        border: 1.5px solid #38bdf8;
        border-radius: 8px;
        padding: 9px 12px;
        font-size: 11px;
        color: #e0f2fe;
      }
      .recon-sub {
        font-size: 10px;
        color: #bae6fd;
        margin-top: 2px;
      }
      .quota-tag {
        font-size: 10.5px;
        font-weight: 900;
        padding: 4px 10px;
        border-radius: 999px;
        background: #422006;
        border: 1px solid #fde047;
        color: #fef08a;
        white-space: nowrap;
      }
      .stats-box { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; background: #151e32; padding: 12px; border-radius: 8px; }
      .stats-box div { display: flex; flex-direction: column; gap: 4px; font-size: 11px; color: #94a3b8; }
      .stats-box b { font-size: 16px; color: #f8fafc; }
      .hull-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 10.5px;
        font-weight: 800;
        padding: 4px 8px;
        border-radius: 999px;
        background: rgba(16, 185, 129, 0.14);
        border: 1.5px solid rgba(52, 211, 153, 0.55);
        color: #a7f3d0;
        cursor: help;
        white-space: nowrap;
      }
      .hull-pips {
        display: inline-flex;
        gap: 2px;
      }
      .hull-pip {
        width: 7px;
        height: 7px;
        border-radius: 2px;
        background: rgba(15, 23, 42, 0.85);
        border: 1px solid #34d399;
      }
      .hull-pip.on {
        background: #34d399;
        box-shadow: 0 0 4px rgba(52, 211, 153, 0.7);
      }
      .hull-pill.savior-ready {
        background: rgba(5, 150, 105, 0.34);
        border-color: #34d399;
        color: #ecfdf5;
        box-shadow: 0 0 12px rgba(52, 211, 153, 0.45);
      }
      .pledge-save-btn {
        background: linear-gradient(180deg, #059669, #047857);
        border: 1.5px solid #6ee7b7;
        color: #ecfdf5;
        font-family: inherit;
        font-size: 11px;
        font-weight: 900;
        padding: 5px 10px;
        border-radius: 7px;
        cursor: pointer;
        box-shadow: 0 0 12px rgba(16, 185, 129, 0.4);
      }
      .pledge-save-btn:hover { filter: brightness(1.12); }
      .ss-room-popover {
        position: absolute;
        transform: translate(-50%, -50%);
        z-index: 38;
        width: 292px;
        background: rgba(9, 15, 31, 0.96);
        border: 1.5px solid #38bdf8;
        border-radius: 11px;
        padding: 9px 10px;
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.72), 0 0 18px rgba(56, 189, 248, 0.22);
        backdrop-filter: blur(8px);
        color: #f8fafc;
      }
      .ss-room-popover.hidden { display: none; }
      .rp-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-bottom: 6px;
        margin-bottom: 7px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.24);
      }
      .rp-head b { font-size: 12px; display: block; color: #f8fafc; }
      .rp-head span { font-size: 10px; color: #94a3b8; }
      .rp-close {
        background: #1e293b;
        border: 1px solid #475569;
        color: #cbd5e1;
        width: 22px;
        height: 22px;
        border-radius: 6px;
        cursor: pointer;
        font-size: 11px;
        line-height: 1;
      }
      .rp-actions { display: flex; flex-direction: column; gap: 6px; }
      .rp-btn {
        text-align: left;
        background: #131e35;
        border: 1.5px solid #334155;
        border-radius: 8px;
        padding: 6px 8px;
        color: #f1f5f9;
        font-family: inherit;
        cursor: pointer;
        transition: transform 0.08s ease, border-color 0.12s ease;
      }
      .rp-btn:hover:not(:disabled) { transform: translateY(-1px); filter: brightness(1.08); }
      .rp-btn:disabled { opacity: 0.42; cursor: not-allowed; }
      .rp-btn.rp-fix { border-color: rgba(52, 211, 153, 0.75); background: rgba(6, 78, 59, 0.38); }
      .rp-btn.rp-shortcut { border-color: rgba(250, 204, 21, 0.78); background: rgba(113, 63, 18, 0.36); }
      .rp-btn.rp-blame { border-color: rgba(56, 189, 248, 0.85); background: rgba(12, 74, 110, 0.44); }
      .rp-btn.rp-walk { border-color: #475569; padding: 5px 8px; }
      .rp-row { display: flex; justify-content: space-between; align-items: center; font-size: 11px; }
      .rp-row span { font-weight: 900; color: #fde047; }
      .rp-btn.rp-fix .rp-row span { color: #6ee7b7; }
      .rp-btn.rp-blame .rp-row span { color: #7dd3fc; }
      .rp-btn small { display: block; font-size: 9.5px; color: #cbd5e1; margin-top: 2px; line-height: 1.25; }
      .rp-cards-div { display: flex; flex-direction: column; gap: 4px; padding-top: 3px; border-top: 1px dashed rgba(148, 163, 184, 0.25); }
      .rp-card-opt { display: flex; justify-content: space-between; align-items: center; font-size: 10.5px; padding: 5px 8px; border-color: #64748b; }
      .rp-card-opt small { margin: 0; font-weight: 800; color: #fde047; }
      .rp-btn kbd {
        display: inline-block;
        padding: 1px 4px;
        margin-right: 4px;
        border-radius: 4px;
        font-size: 9px;
        background: rgba(15, 23, 42, 0.9);
        border: 1px solid #64748b;
        color: #fef08a;
      }
      .speed-pill {
        height: 30px;
        padding: 0 9px;
        border-radius: 7px;
        background: #13223d;
        border: 1.5px solid #38bdf8;
        color: #e0f2fe;
        font-family: inherit;
        font-size: 10.5px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        display: inline-flex;
        align-items: center;
        gap: 3px;
      }
      .speed-pill.fast {
        background: #422006;
        border-color: #fde047;
        color: #fef08a;
      }
      .speed-pill:hover { filter: brightness(1.12); }
      .suspect-chip {
        font-style: normal;
        margin-left: 4px;
        padding: 1px 5px;
        border-radius: 999px;
        background: rgba(56, 189, 248, 0.22);
        color: #bae6fd;
        font-size: 10px;
      }
      .turn-flow-strip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        background: #0d1629;
        border: 1px solid #283a5e;
        border-radius: 7px;
        padding: 2px 7px;
        font-size: 10px;
        font-weight: 800;
        color: #64748b;
      }
      .tf-step.done { color: #34d399; }
      .tf-step.now {
        color: #fef9c3;
        background: #1d4ed8;
        padding: 1px 6px;
        border-radius: 4px;
      }
      .tf-step.now.ready-end {
        background: #c2410c;
      }
      .tf-sep { font-size: 9px; color: #475569; }
      .ss-drag-card-ghost {
        position: fixed;
        z-index: 999;
        pointer-events: none;
        transform: translate(-50%, -85%);
        background: rgba(15, 23, 42, 0.96);
        border: 2px solid #fde047;
        border-radius: 9px;
        padding: 6px 11px;
        box-shadow: 0 12px 28px rgba(0, 0, 0, 0.72), 0 0 14px rgba(253, 224, 71, 0.35);
        color: #f8fafc;
        font-size: 11px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
      }
      .ss-drag-card-ghost small { font-size: 9px; color: #7dd3fc; font-weight: 800; }
      .ss-drag-card-ghost.hidden { display: none; }

      /* ==================== TACTICAL TURNS: INITIATIVE RIBBON (top-left plaque) ==================== */
      .cp-brass-frame {
        flex-direction: column;
        align-items: stretch;
        gap: 3px;
      }
      .cp-order-row {
        display: flex;
        align-items: flex-start;
        gap: 5px;
      }
      .cp-slot {
        position: relative;
        min-width: 70px;
        max-width: 88px;
        padding: 3px 4px 2px;
        border: 1px solid transparent;
      }
      .cp-slot + .cp-slot::before {
        content: '›';
        position: absolute;
        left: -6px;
        top: 15px;
        font-size: 12px;
        font-weight: 900;
        color: #8c621d;
      }
      .cp-slot.is-done { opacity: 0.58; }
      .cp-slot.is-active {
        background: rgba(253, 224, 71, 0.16);
        border-color: #fde047;
        box-shadow: 0 0 10px rgba(253, 224, 71, 0.45);
        opacity: 1;
      }
      .cp-slot.is-active .cp-name { animation: turnBlink 0.75s ease-in-out infinite alternate; }
      @keyframes turnBlink { from { opacity: 0.7; } to { opacity: 1; } }
      .cp-portrait-box { width: 44px; height: 44px; }
      .cp-tc {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        padding: 1px 0;
        background: rgba(5, 9, 20, 0.86);
        border-radius: 0 0 4px 4px;
        font-size: 9px;
        line-height: 1.2;
        text-align: center;
      }
      .cp-staked {
        position: absolute;
        right: -6px;
        bottom: 13px;
        padding: 1px 2px;
        border-radius: 4px;
        background: #064e3b;
        border: 1px solid #34d399;
        line-height: 1;
      }
      .cp-name { margin-top: 3px; }
      .cp-ribbons {
        position: static;
        transform: none;
        margin-top: 2px;
      }
      .cp-next {
        display: block;
        max-width: 86px;
        margin-top: 1px;
        font-size: 7.5px;
        font-weight: 800;
        letter-spacing: 0.02em;
        color: #cbd5e1;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .cp-next.far { color: #94a3b8; font-style: italic; }
      .cp-slot.cp-wave { min-width: 60px; cursor: help; }
      .cp-wave-box {
        width: 44px;
        height: 44px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 6px;
        border: 2px dashed #38bdf8;
        background: linear-gradient(180deg, #0b1f3a 0%, #07253d 100%);
      }
      .cp-wave .cp-name { color: #7dd3fc; }
      .cp-slot.cp-wave.is-active {
        background: rgba(56, 189, 248, 0.18);
        border-color: #38bdf8;
        box-shadow: 0 0 10px rgba(56, 189, 248, 0.5);
      }
      .cp-wave.is-active .cp-wave-box svg { animation: waveBob 0.8s ease-in-out infinite alternate; }
      @keyframes waveBob { from { transform: translateY(2px); } to { transform: translateY(-2px); } }
      .cp-next-round {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 3px 4px 0;
        border-top: 1px solid rgba(212, 162, 76, 0.28);
        opacity: 0.6;
        font-size: 7.5px;
        font-weight: 900;
        letter-spacing: 0.06em;
        color: #94a3b8;
        cursor: help;
      }
      .cp-next-round img {
        width: 15px;
        height: 15px;
        border-radius: 3px;
        border: 1px solid #64748b;
        object-fit: cover;
        filter: saturate(0.7);
      }
      .cp-next-round i { font-style: normal; color: #64748b; }
      .cp-next-round em { font-style: normal; color: #fde047; margin-left: 3px; }

      .ss-showdown-banner { top: 66px; }

      /* ==================== TACTICAL TURNS: RIVAL TURN TICKER (above the console) ==================== */
      .ss-turn-ticker {
        position: absolute;
        /* Docked bottom-left over the hull so it never covers the keel plaque or Deck 1 rooms. */
        left: 14px;
        bottom: 132px;
        max-width: 440px;
        z-index: 25;
        display: flex;
        align-items: flex-end;
        gap: 8px;
        max-width: min(580px, 92%);
        pointer-events: none;
      }
      .ss-turn-ticker.is-idle { opacity: 0.72; }
      .tk-lines {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        background: rgba(8, 14, 28, 0.9);
        border: 1.5px solid rgba(212, 162, 76, 0.62);
        border-radius: 8px;
        padding: 4px 9px;
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.55);
      }
      .tk-line {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 9.5px;
        font-weight: 700;
        color: #94a3b8;
        white-space: nowrap;
      }
      .tk-line span { overflow: hidden; text-overflow: ellipsis; max-width: 440px; }
      .tk-line.newest { color: #f8fafc; }
      .tk-line.flash { animation: tickerIn 0.3s ease-out; }
      .tk-line img {
        width: 14px;
        height: 14px;
        border-radius: 3px;
        border: 1px solid #64748b;
        object-fit: cover;
        flex-shrink: 0;
      }
      .tk-line em { font-style: normal; font-size: 8px; font-weight: 900; color: #d4a24c; }
      .tk-skip {
        pointer-events: auto;
        flex-shrink: 0;
        font-family: inherit;
        font-size: 10px;
        font-weight: 900;
        letter-spacing: 0.04em;
        padding: 5px 11px;
        border-radius: 7px;
        border: 1.5px solid #fbbf24;
        border-bottom-width: 3px;
        border-bottom-color: #9a3412;
        background: linear-gradient(180deg, #f97316 0%, #c2410c 100%);
        color: #ffffff;
        cursor: pointer;
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.55);
      }
      .tk-skip:hover { filter: brightness(1.12); transform: translateY(-1px); }
      @keyframes tickerIn {
        from { transform: translateY(6px); opacity: 0; }
        to { transform: none; opacity: 1; }
      }

      /* ==================== TACTICAL TURNS: ROOM HOVER TOOLTIP ==================== */
      .ss-hover-tip {
        position: absolute;
        z-index: 27;
        transform: translate(-50%, calc(-100% - 8px));
        pointer-events: none;
        min-width: 150px;
        max-width: 310px;
        display: flex;
        flex-direction: column;
        gap: 2px;
        background: rgba(9, 15, 31, 0.95);
        border: 1.5px solid #d4a24c;
        border-radius: 8px;
        padding: 5px 8px;
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.65);
      }
      .ss-hover-tip.below { transform: translate(-50%, 26px); }
      .ht-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        font-size: 10.5px;
        color: #f8fafc;
      }
      .ht-cost {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        font-size: 10px;
        font-weight: 900;
        color: #67e8f9;
        white-space: nowrap;
      }
      .ht-cost.off { color: #fca5a5; }
      .ht-cost.here { color: #86efac; font-size: 8.5px; }
      .ht-main { font-size: 10px; font-weight: 800; line-height: 1.3; color: #fef08a; }
      .ht-card { font-size: 9.5px; line-height: 1.3; color: #e0f2fe; }
      .ht-card.off { color: #94a3b8; }
      .ht-card.danger { color: #fda4af; }
      .ht-station { font-size: 8.5px; font-weight: 800; letter-spacing: 0.03em; color: #94a3b8; }
      .ht-warn { font-size: 9px; font-weight: 800; color: #fdba74; }

      /* ==================== TACTICAL TURNS: WORLD CHIPS & ROOM QUICK MENU ==================== */
      .ss-room-action-strip {
        flex-wrap: wrap;
        row-gap: 4px;
        max-width: 264px;
      }
      .rm-bevel-chip.chip-station {
        background: linear-gradient(180deg, #0e7490 0%, #164e63 100%);
        border-color: #67e8f9;
        border-bottom-color: #083344;
        color: #ecfeff;
      }
      .rm-bevel-chip.chip-hustle {
        background: linear-gradient(180deg, #92400e 0%, #451a03 100%);
        border-color: #fdba74;
        border-style: dashed;
        border-bottom-color: #431407;
        color: #ffedd5;
      }
      .rm-bevel-chip.chip-off {
        background: #1e293b;
        border-color: #475569;
        border-bottom-color: #0f172a;
        color: #94a3b8;
        cursor: help;
      }
      .rm-cost {
        display: inline-flex;
        align-items: center;
        gap: 1px;
        margin-left: 2px;
        padding: 0 4px;
        border-radius: 4px;
        background: rgba(5, 9, 20, 0.55);
        font-style: normal;
        font-size: 9px;
        color: #fef08a;
      }
      .ss-room-popover {
        width: 310px;
        max-height: 72%;
        overflow-y: auto;
        pointer-events: auto;
        border-color: #d4a24c;
      }
      .rp-head > div { min-width: 0; }
      .rp-patch { margin-bottom: 6px; font-size: 9.5px; color: #fde68a; }
      .rp-btn { width: 100%; }
      .rp-row b { display: inline-flex; align-items: center; gap: 3px; font-size: 11px; }
      .rp-row span { display: inline-flex; align-items: center; gap: 2px; white-space: nowrap; }
      .rp-btn.rp-station { border-color: rgba(103, 232, 249, 0.8); background: rgba(14, 116, 144, 0.3); }
      .rp-btn.rp-station .rp-row span { color: #67e8f9; }
      .rp-btn.rp-ai { border-color: rgba(250, 204, 21, 0.78); background: rgba(113, 63, 18, 0.36); }
      .rp-btn.rp-blame { border-color: rgba(216, 180, 254, 0.85); background: rgba(76, 29, 149, 0.4); }
      .rp-btn.rp-blame .rp-row span { color: #d8b4fe; }
      .rp-btn.rp-card { border-color: #64748b; }
      .rp-btn.is-danger { border-color: #f87171; }
      .rp-btn.is-hustle:disabled { opacity: 0.88; border-style: dashed; cursor: default; }
      .rp-btn small.rp-trade { color: #94a3b8; font-style: italic; }
      .rp-btn small.rp-note { color: #fdba74; font-weight: 800; }
      .rp-empty { padding: 4px; font-size: 10px; color: #94a3b8; }
      .rp-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: 7px;
        padding-top: 6px;
        border-top: 1px solid rgba(148, 163, 184, 0.24);
        font-size: 9.5px;
        font-weight: 900;
        color: #cbd5e1;
      }
      .rp-foot span { display: inline-flex; align-items: center; gap: 3px; }
      .rp-hustle,
      .bc-hustle-btn {
        font-family: inherit;
        border: 1.5px solid #fdba74;
        border-bottom-width: 2.5px;
        border-bottom-color: #7c2d12;
        border-radius: 6px;
        background: linear-gradient(180deg, #9a3412 0%, #5c1d0a 100%);
        color: #fff7ed;
        cursor: pointer;
        transition: transform 0.1s ease, filter 0.1s ease;
      }
      .rp-hustle {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 3px 8px;
        font-size: 9.5px;
        font-weight: 900;
      }
      .rp-hustle:hover:not(:disabled),
      .bc-hustle-btn:hover:not(:disabled) {
        transform: translateY(-1px);
        filter: brightness(1.14);
      }
      .rp-hustle:disabled,
      .bc-hustle-btn:disabled {
        opacity: 0.38;
        cursor: not-allowed;
      }

      /* ==================== TACTICAL TURNS: CONSOLE PIPS, HUSTLE, COST CHIPS, END TURN WARNING ==================== */
      .bc-pips-col {
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 4px;
        min-width: 92px;
        padding: 4px 5px;
        background: #080f1e;
        border: 1px solid #334155;
        border-radius: 8px;
      }
      .bc-pips-col.is-idle .bc-pip-row { opacity: 0.55; }
      .bc-pip-row {
        display: flex;
        align-items: center;
        gap: 3px;
        min-height: 18px;
        padding: 1px 2px;
        border-radius: 5px;
        cursor: help;
      }
      .bc-pip { display: inline-flex; transition: filter 0.16s ease, opacity 0.16s ease; }
      .bc-pip.off { filter: grayscale(1) brightness(0.5); opacity: 0.55; }
      .bc-pip-row.mp .bc-pip.on { filter: drop-shadow(0 0 4px rgba(56, 189, 248, 0.9)); }
      .bc-pip-row.ap .bc-pip.on { filter: drop-shadow(0 0 4px rgba(250, 204, 21, 0.9)); }
      .bc-pip-extra { margin-left: 1px; font-size: 10px; font-weight: 900; color: #86efac; }
      .bc-hustle-btn {
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: 2px 5px;
      }
      .bc-hustle-btn b { font-size: 9px; letter-spacing: 0.05em; }
      .bc-hustle-btn span { font-size: 8px; font-weight: 800; color: #fed7aa; white-space: nowrap; }
      .bc-cost-chip {
        position: absolute;
        top: 3px;
        left: 50%;
        transform: translateX(-50%);
        padding: 1px 5px;
        border-radius: 999px;
        background: rgba(5, 9, 20, 0.78);
        border: 1px solid rgba(254, 240, 138, 0.55);
        font-size: 7.5px;
        font-weight: 900;
        letter-spacing: 0.03em;
        color: #fef08a;
        white-space: nowrap;
      }
      .bc-cost-chip.range-reach1 { border-color: #7dd3fc; color: #bae6fd; }
      .bc-cost-chip.range-remote { border-color: #c4b5fd; color: #ddd6fe; }
      .bc-cost-chip.range-self { border-color: #86efac; color: #bbf7d0; }
      .bc-art-icon { height: 24px; margin-top: 13px; }
      .bc-rec { top: 16px; right: 6px; }
      .hand-card.needs-move { border-style: dashed; filter: saturate(0.75); }
      .hand-card.needs-move .bc-sub-impact { color: #fdba74; }
      .bc-telegraph-lever.warn {
        border-color: #fecaca;
        border-bottom-color: #7f1d1d;
        background: linear-gradient(180deg, #dc2626 0%, #991b1b 100%);
        animation: blinkPulse 0.5s infinite alternate;
      }
      .et-warn {
        font-size: 8.5px;
        font-weight: 900;
        line-height: 1.2;
        text-align: center;
        color: #fef9c3;
      }

      /* ==================== TACTICAL TURNS: COACHMARK POSITIONS & HELP CARD ==================== */
      .ss-coachmark.pos-console-left { bottom: 160px; left: max(10px, calc(50% - 470px)); }
      .ss-coachmark.pos-console-right { bottom: 160px; right: max(10px, calc(50% - 470px)); }
      .cm-title { display: flex; align-items: center; gap: 5px; }
      .cm-title svg { flex-shrink: 0; }
      .cm-body kbd,
      .hc-keys kbd {
        display: inline-block;
        min-width: 14px;
        margin-right: 2px;
        padding: 0 4px;
        border-radius: 4px;
        background: rgba(9, 14, 26, 0.9);
        border: 1px solid #64748b;
        font-family: inherit;
        font-size: 9px;
        font-weight: 900;
        text-align: center;
        color: #fef08a;
      }
      .ss-help-card {
        position: absolute;
        top: 44px;
        right: 10px;
        z-index: 33;
        width: 360px;
        max-height: calc(100% - 214px);
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 6px;
        background: #0f1a33;
        border: 2px solid #d4a24c;
        border-bottom-width: 3.5px;
        border-bottom-color: #8c621d;
        border-radius: 10px;
        padding: 10px 12px;
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.8);
      }
      .hc-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 11px;
        letter-spacing: 0.06em;
        color: #fde047;
      }
      .hc-rule {
        display: flex;
        align-items: flex-start;
        gap: 7px;
        font-size: 10px;
        line-height: 1.4;
        color: #dbeafe;
      }
      .hc-rule > svg { flex-shrink: 0; width: 12px; height: 12px; margin-top: 2px; }
      .hc-rule b { color: #ffffff; }
      .hc-keys {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 10px;
        padding-top: 6px;
        border-top: 1px solid rgba(148, 163, 184, 0.24);
        font-size: 9.5px;
        color: #cbd5e1;
      }
      .hc-tour {
        align-self: flex-start;
        background: transparent;
        border: 1px solid #475569;
        border-radius: 6px;
        padding: 4px 10px;
        font-family: inherit;
        font-size: 10px;
        font-weight: 700;
        color: #cbd5e1;
        cursor: pointer;
      }
      .hc-tour:hover { border-color: #fde047; color: #fef08a; }
    `;
    document.head.appendChild(style);
  }
}
