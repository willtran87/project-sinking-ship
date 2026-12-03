import {
  ALL_MANAGER_IDS,
  CAMPAIGN_SHIPS,
  CARD_RANGE_LABEL,
  DECK_CARD_CATALOG,
  DECK_KIT_CATALOG,
  DIFFICULTY_CATALOG,
  GADGET_CATALOG,
  PERK_CATALOG,
  RIVAL_PROFILES,
  SLACK_CHANNEL_QUOTES,
} from '../content/satire';
import { CareerManager } from '../core/CareerManager';
import { CareerDifficulty, DeckCardId, DeckKitId, GadgetId, ManagerId, PerkId } from '../core/types';
import { sfx } from './SoundFX';
import { TitleSplashAnimator } from './TitleSplashAnimator';

export type TitleSubView = 'splash' | 'dossier' | 'howto';

export interface TitleScreenCallbacks {
  onSelectCharacterPreview: (playerId: ManagerId) => void;
  onStartCareerRun: (startShipIndex: number, playerId: ManagerId) => void;
  onVisibilityChange?: (visible: boolean) => void;
  onSyncMuteChange?: () => void;
}

interface ManagerStatSheet {
  startOffer: string;
  shortTag: string;
  specialty: string;
  startHype: boolean;
  startImpact: boolean;
  quote: string;
}

/** Printed cost of a card, e.g. "1 AP · ON-SITE" (movement tricks read "0 AP · SELF"). */
function cardCostTag(cardId: DeckCardId): string {
  const c = DECK_CARD_CATALOG[cardId];
  return `${c.apCost} AP · ${c.selfTarget ? 'SELF' : CARD_RANGE_LABEL[c.range]}`;
}

const MANAGER_STATS: Record<ManagerId, ManagerStatSheet> = {
  justin: {
    startOffer: '$330K TC (+$80K)',
    shortTag: '📋 $330K Start',
    specialty: 'Green Fix Cards (+$75K)',
    startHype: false,
    startImpact: false,
    quote: 'Move over—opening an IDE and fixing this myself.',
  },
  brian: {
    startOffer: '$250K TC',
    shortTag: '✨ Hype Stamp',
    specialty: 'Hype & Network (+$60K)',
    startHype: true,
    startImpact: false,
    quote: 'Why weld pipes when a Loom demo adds +$250K?!',
  },
  michael: {
    startOffer: '$250K TC',
    shortTag: '💰 Bid Steal',
    specialty: 'Sabotage (+$95K) & Steal',
    startHype: false,
    startImpact: false,
    quote: 'Pulling the floor grate—gravity is 10x leverage!',
  },
  travis: {
    startOffer: '$250K TC',
    shortTag: '🛠 Impact Stamp',
    specialty: 'Green Fix (-1🌊 & +$70K)',
    startHype: false,
    startImpact: true,
    quote: 'Every pipe I weld jacks up my competing offer!',
  },
};

export class TitleScreen {
  private rootEl: HTMLElement;
  private subView: TitleSubView = 'splash';
  private inspectArtOnly = false;
  private customDeckMode = false;
  private hasActiveRun = false;
  private isLaunchingDive = false;
  private artBarIdleTimer: number | null = null;
  private selectedId: ManagerId;
  private splashAnimator: TitleSplashAnimator;
  private keydownHandler: (e: KeyboardEvent) => void;

  constructor(
    parent: HTMLElement,
    private career: CareerManager,
    private cb: TitleScreenCallbacks,
  ) {
    this.selectedId = this.career.state.playerId ?? 'justin';
    this.splashAnimator = new TitleSplashAnimator(
      (clickedId) => {
        sfx.playClick();
        if (clickedId !== this.selectedId) {
          this.selectedId = clickedId;
          this.career.setSelectedCharacter(clickedId, true);
          this.cb.onSelectCharacterPreview(clickedId);
          this.render();
        } else {
          this.openManagerDossier(clickedId);
        }
      },
      (hoveredId) => {
        this.rootEl.querySelectorAll('[data-portrait]').forEach((el) => {
          const pid = (el as HTMLElement).dataset.portrait;
          el.classList.toggle('deck-hover', Boolean(hoveredId && pid === hoveredId));
        });
      },
    );
    this.injectStyles();

    this.rootEl = document.createElement('section');
    this.rootEl.className = 'ts-overlay hidden';
    this.rootEl.setAttribute('aria-label', 'Title Screen');
    parent.appendChild(this.rootEl);

    this.keydownHandler = (e: KeyboardEvent) => {
      if (!this.isVisible) return;

      if (this.inspectArtOnly) {
        if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          sfx.playClick();
          this.inspectArtOnly = false;
          this.render();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (this.subView !== 'splash') {
          sfx.playClick();
          this.subView = 'splash';
          this.render();
        } else if (this.hasActiveRun) {
          sfx.playClick();
          this.hide();
        }
        return;
      }

      const idxMap: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3 };
      if (e.key in idxMap && (this.subView === 'splash' || this.subView === 'dossier')) {
        e.preventDefault();
        e.stopPropagation();
        this.openManagerDossier(ALL_MANAGER_IDS[idxMap[e.key]]);
        return;
      }

      if (this.subView === 'dossier' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        e.stopPropagation();
        this.cycleManager(e.key === 'ArrowRight' ? 1 : -1);
        return;
      }

      if (
        (this.subView === 'splash' || this.subView === 'dossier') &&
        (e.key === 'Enter' || e.key === ' ')
      ) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'BUTTON') return;
        e.preventDefault();
        e.stopPropagation();
        this.launch4WayBattle();
      }
    };

    window.addEventListener('keydown', this.keydownHandler, true);
  }

  public get isVisible(): boolean {
    return !this.rootEl.classList.contains('hidden');
  }

  public show(initialView: TitleSubView = 'splash', canResumeRun = false): void {
    this.selectedId = this.career.state.playerId ?? 'justin';
    this.subView = initialView;
    this.inspectArtOnly = false;
    this.isLaunchingDive = false;
    this.hasActiveRun = canResumeRun;
    this.rootEl.classList.remove('hidden', 'launching-dive');
    sfx.startTitleAmbience();
    this.cb.onVisibilityChange?.(true);
    this.render();
  }

  public hide(): void {
    sfx.stopTitleAmbience();
    if (this.artBarIdleTimer !== null) {
      window.clearTimeout(this.artBarIdleTimer);
      this.artBarIdleTimer = null;
    }
    this.splashAnimator.stop();
    this.isLaunchingDive = false;
    this.rootEl.classList.remove('launching-dive');
    this.rootEl.classList.add('hidden');
    this.inspectArtOnly = false;
    this.cb.onVisibilityChange?.(false);
  }

  private openManagerDossier(id: ManagerId): void {
    sfx.playClick();
    if (id !== this.selectedId) {
      this.selectedId = id;
      this.career.setSelectedCharacter(id);
      this.cb.onSelectCharacterPreview(id);
    }
    this.subView = 'dossier';
    this.render();
  }

  private cycleManager(delta: 1 | -1): void {
    const curIdx = ALL_MANAGER_IDS.indexOf(this.selectedId);
    const nextIdx = (curIdx + delta + ALL_MANAGER_IDS.length) % ALL_MANAGER_IDS.length;
    const nextId = ALL_MANAGER_IDS[nextIdx];
    sfx.playClick();
    this.selectedId = nextId;
    this.career.setSelectedCharacter(nextId);
    this.cb.onSelectCharacterPreview(nextId);
    this.render();
  }

  private launch4WayBattle(): void {
    if (this.isLaunchingDive) return;
    this.isLaunchingDive = true;
    sfx.stopTitleAmbience();
    sfx.playShipHornLaunch();
    this.hasActiveRun = true;

    // If launching from splash view, play 0.58s cinematic hull-zoom dive before entering ShipPlayScene!
    if (this.subView === 'splash' && !this.inspectArtOnly) {
      this.rootEl.classList.add('launching-dive');
      this.splashAnimator.playLaunchDive(() => {
        this.hide();
        this.cb.onStartCareerRun(0, this.selectedId);
      });
      return;
    }

    this.hide();
    this.cb.onStartCareerRun(0, this.selectedId);
  }

  private render(): void {
    const selProf = RIVAL_PROFILES[this.selectedId];
    const selStats = MANAGER_STATS[this.selectedId];
    const rivalNames = ALL_MANAGER_IDS.filter((id) => id !== this.selectedId)
      .map((id) => RIVAL_PROFILES[id].name)
      .join(', ');

    const tickerItems = [
      ...SLACK_CHANNEL_QUOTES,
      '⚓ HULL TELEMETRY: Lower compartments taking water — "Powered by AI" sign remains 100% dry!',
      '🚁 4-WAY FLIGHT OPS: Single-seat rescue choppers land Turns 4, 6 & 8 — highest $TC offer claims each seat!',
    ];
    const tickerTrackHtml = [...tickerItems, ...tickerItems]
      .map((item) => `<span class="ts-tick-item">${item}</span><span class="ts-tick-sep">◆</span>`)
      .join('');

    const soundIcon = sfx.muted ? '🔇 Muted' : '🔊 Audio';

    let mainStageHtml = '';
    const loadout = this.career.state.loadout;
    const eqGadget = GADGET_CATALOG[loadout.gadgetId];
    const eqKit = DECK_KIT_CATALOG[loadout.deckKitId];
    const eqPerk = PERK_CATALOG.find((p) => p.id === loadout.startingPerkId) ?? PERK_CATALOG[0];

    if (this.inspectArtOnly) {
      mainStageHtml = `
        <div class="ts-art-showcase-bar" id="ts-exit-art">
          <span>🖼 <b>LIVE SCENE</b> — Click Managers on Deck to Spotlight • Click Sea or <kbd>ESC</kbd> to Return</span>
          <button class="ts-pill-btn">✕ Back</button>
        </div>
      `;
    } else if (this.subView === 'splash') {
      const portraitsHtml = ALL_MANAGER_IDS.map((id) => {
        const p = RIVAL_PROFILES[id];
        const st = MANAGER_STATS[id];
        const isSel = id === this.selectedId;
        return `
          <button class="ts-portrait-tile ${isSel ? 'active' : ''}"
                  data-portrait="${id}"
                  title="Select ${p.name} (${st.specialty}) or click again to customize kit"
                  style="--mgr-col:${p.cssColor}">
            <div class="ts-pt-img-wrap">
              <img src="${p.portraitPath}" alt="${p.name}" />
              <span class="ts-pt-badge">${isSel ? '✓' : 'i'}</span>
            </div>
            <b class="ts-pt-name">${p.name}</b>
            <span class="ts-pt-tag">${st.shortTag}</span>
            <span class="ts-pt-sub">${isSel ? '⚙ Customize' : 'Select'}</span>
          </button>
        `;
      }).join('');

      mainStageHtml = `
        <div class="ts-splash-layout">
          <div class="ts-hero-panel">
            <div class="ts-logo-lockup">
              <span class="ts-rivet tl"></span>
              <span class="ts-rivet tr"></span>
              <span class="ts-rivet bl"></span>
              <span class="ts-rivet br"></span>
              <div class="ts-logo-top-row">
                <span class="ts-logo-brass">★ 4-WAY HELIPAD BIDDING ROGUELITE ★</span>
                <span class="ts-inclinometer" title="Live Hull List Telemetry">
                  <span class="ts-inc-needle">🧭</span> 14° LIST
                </span>
              </div>
              <h1 class="ts-logo-main">S.S. SYNERGY</h1>
              <div class="ts-logo-sub">
                <span class="ts-sub-line"></span>
                <span>LAST ONE ON-CALL</span>
                <span class="ts-sub-line"></span>
              </div>
            </div>

            <p class="ts-hero-copy">
              Build your Manager’s <b>Gadget &amp; 9-Card Kit</b>, out-bid randomized CPU rivals for single-seat helicopters, and don’t get stuck with <b>47 PagerDuty alerts</b>.
            </p>

            <div class="ts-roster-box">
              <div class="ts-roster-head">
                <span>CHOOSE MANAGER</span>
                <span class="ts-roster-hint">Click to select • Click again for Kit</span>
              </div>
              <div class="ts-portrait-grid">${portraitsHtml}</div>

              <div class="ts-kit-summary-bar">
                <div class="ts-live-sprite" title="${selProf.name} ready to board!">
                  <img src="assets/sprites/${this.selectedId}_0.png" alt="" class="spr-f0" />
                  <img src="assets/sprites/${this.selectedId}_1.png" alt="" class="spr-f1" />
                  <img src="assets/sprites/${this.selectedId}_2.png" alt="" class="spr-f2" />
                </div>
                <div class="ts-ks-chips" title="Equipped Loadout for ${selProf.name}">
                  <span>${eqGadget.icon} ${eqGadget.name}</span>
                  <span>•</span>
                  <span>${loadout.customDeckCards ? '✂️ Custom 9-Deck' : `${eqKit.icon} ${eqKit.name}`}</span>
                  <span>•</span>
                  <span>${eqPerk.relicIcon} ${eqPerk.name}</span>
                </div>
                <div class="ts-ks-btns">
                  <button class="ts-mini-kit-btn" id="ts-btn-rand-quick" title="Randomize Kit">🎲</button>
                  <button class="ts-mini-kit-btn accent" id="ts-btn-open-kit">🧰 Build Kit</button>
                </div>
              </div>
            </div>

            <div class="ts-menu-stack">
              ${
                this.hasActiveRun
                  ? `<button class="ts-cta ts-cta-resume" id="ts-btn-resume">
                      <span class="ts-cta-ico">▶</span>
                      <div class="ts-cta-txt">
                        <b>RESUME VOYAGE</b>
                        <span>Return to active 4-way match</span>
                      </div>
                      <kbd>ESC</kbd>
                    </button>`
                  : ''
              }
              <button class="ts-cta ts-cta-primary" id="ts-btn-launch">
                <span class="ts-cta-ico">🚁</span>
                <div class="ts-cta-txt">
                  <b>START 4-WAY BATTLE AS ${selProf.name.toUpperCase()}</b>
                  <span>${eqGadget.icon} ${eqGadget.name} • ${loadout.customDeckCards ? 'Custom Deck' : eqKit.name} • Randomized CPUs</span>
                </div>
                <kbd>ENTER</kbd>
              </button>
            </div>
          </div>
        </div>
      `;
    } else if (this.subView === 'dossier') {
      const curNum = ALL_MANAGER_IDS.indexOf(this.selectedId) + 1;
      const activeDeck = this.career.getActiveDeckCards();

      const gadgetsHtml = (Object.keys(GADGET_CATALOG) as GadgetId[])
        .map((gid) => {
          const g = GADGET_CATALOG[gid];
          const unlocked = this.career.isGadgetUnlocked(gid);
          const isSel = loadout.gadgetId === gid;
          return `
            <button class="kb-item ${isSel ? 'selected' : ''} ${!unlocked ? 'locked' : ''}"
                    data-gadget="${gid}"
                    ${unlocked ? '' : 'disabled'}
                    title="${unlocked ? g.description : `🔒 ${g.unlockHint}`}">
              <span class="kb-ico">${unlocked ? g.icon : '🔒'}</span>
              <div class="kb-txt">
                <b>${g.name}</b>
                <span>${unlocked ? g.shortLabel : g.unlockHint}</span>
              </div>
            </button>
          `;
        })
        .join('');

      const kitsHtml = (Object.keys(DECK_KIT_CATALOG) as DeckKitId[])
        .map((kid) => {
          const k = DECK_KIT_CATALOG[kid];
          const isSel = !loadout.customDeckCards && loadout.deckKitId === kid;
          return `
            <button class="kb-item ${isSel ? 'selected' : ''}" data-kit="${kid}" title="${k.tagline}">
              <span class="kb-ico">${k.icon}</span>
              <div class="kb-txt">
                <b>${k.name}</b>
                <span>${k.tagline}</span>
              </div>
            </button>
          `;
        })
        .join('');

      const curDiff = DIFFICULTY_CATALOG[this.career.state.difficulty ?? 'standard'];
      const deckPreviewHtml = this.customDeckMode
        ? (Object.keys(DECK_CARD_CATALOG) as DeckCardId[])
            .map((cid) => {
              const c = DECK_CARD_CATALOG[cid];
              const inDeck = activeDeck.includes(cid);
              const pwr = c.apCost !== 1 ? ` [${c.apCost}⚡]` : '';
              return `
                <button class="kb-card-chip cat-${c.category} ${inDeck ? 'in-deck' : 'out-deck'}"
                        data-toggle-card="${cid}"
                        title="${cardCostTag(cid)} — ${c.shortRule}">
                  ${inDeck ? '✓' : '+'} ${c.icon} ${c.name}${pwr}
                </button>
              `;
            })
            .join('')
        : activeDeck
            .map((cid) => {
              const c = DECK_CARD_CATALOG[cid];
              const pwr = c.apCost !== 1 ? ` [${c.apCost}⚡]` : '';
              return `<span class="kb-card-chip cat-${c.category}" title="${cardCostTag(cid)} — ${c.shortRule}">${c.icon} ${c.name}${pwr}</span>`;
            })
            .join('');

      const perksHtml = PERK_CATALOG.map((pk) => {
        const unlocked = this.career.isPerkUnlocked(pk.id);
        const isSel = loadout.startingPerkId === pk.id;
        return `
          <button class="kb-item ${isSel ? 'selected' : ''} ${!unlocked ? 'locked' : ''}"
                  data-perk="${pk.id}"
                  ${unlocked ? '' : 'disabled'}
                  title="${unlocked ? pk.description : `🔒 ${pk.unlockHint}`}">
            <span class="kb-ico">${unlocked ? pk.relicIcon : '🔒'}</span>
            <div class="kb-txt">
              <b>${pk.name}</b>
              <span>${unlocked ? pk.tagline : pk.unlockHint}</span>
            </div>
          </button>
        `;
      }).join('');

      mainStageHtml = `
        <div class="ts-modal-wrap">
          <div class="ts-solo-dossier ts-kit-modal" style="--mgr-col:${selProf.cssColor}">
            <div class="ts-panel-head">
              <button class="ts-back-btn" id="ts-btn-back">← Back</button>
              <span class="ts-kicker">🧰 KIT &amp; LOADOUT BUILDER (${curNum}/4)</span>
              <div class="ts-cycle-group">
                <button class="ts-back-btn" id="ts-btn-rand-kit" title="Roll a random Gadget, Kit &amp; Gear">🎲 Randomize</button>
                <button class="ts-back-btn ${this.career.meta.unlockAllSandbox ? 'sandbox-on' : ''}" id="ts-btn-unlock-all" title="Toggle Sandbox Unlock All Gadgets &amp; Gear">
                  ${this.career.meta.unlockAllSandbox ? '🔓 All Unlocked' : '🔒 Unlock All'}
                </button>
                <button class="ts-cycle-btn" id="ts-prev-mgr" title="Previous Manager [←]">◀</button>
                <button class="ts-cycle-btn" id="ts-next-mgr" title="Next Manager [→]">▶</button>
              </div>
            </div>

            <div class="kb-mgr-bar">
              <img src="${selProf.portraitPath}" alt="${selProf.name}" class="kb-mgr-pic" style="border-color:${selProf.cssColor}" />
              <div class="ts-live-sprite kb-sprite" title="${selProf.name}">
                <img src="assets/sprites/${this.selectedId}_0.png" alt="" class="spr-f0" />
                <img src="assets/sprites/${this.selectedId}_1.png" alt="" class="spr-f1" />
                <img src="assets/sprites/${this.selectedId}_2.png" alt="" class="spr-f2" />
              </div>
              <div class="kb-mgr-info">
                <div>
                  <b style="color:${selProf.cssColor};font-size:14px">${selProf.name}</b>
                  <span class="kb-mgr-role"> • ${selProf.archetype} (${selStats.startOffer})</span>
                </div>
                <div class="kb-mgr-trait">⚡ <b>${selProf.traitName}:</b> ${selProf.traitDesc}</div>
              </div>
              <button class="ts-back-btn ${this.career.state.difficulty !== 'standard' ? 'sandbox-on' : ''}" id="ts-btn-difficulty" title="${curDiff.desc}">
                ${curDiff.icon} ${curDiff.name}
              </button>
              <button class="ts-back-btn ${loadout.shuffleRooms ? 'sandbox-on' : ''}" id="ts-btn-shuffle-rooms" title="Randomize which home room each Manager owns each voyage">
                ${loadout.shuffleRooms ? '🔀 Shuffled Rooms: ON' : '📍 Fixed Rooms'}
              </button>
            </div>

            <div class="kb-section">
              <div class="kb-sec-title">1. ACTIVE DESK GADGET (<kbd>Q</kbd> IN MATCH — 0 AP!) — <span>${eqGadget.description}</span></div>
              <div class="kb-grid-4">${gadgetsHtml}</div>
            </div>

            <div class="kb-section">
              <div class="kb-sec-head-row">
                <div class="kb-sec-title">2. PERSONAL 9-CARD DECK KIT (${activeDeck.length}/9 CARDS)</div>
                <button class="kb-custom-toggle ${this.customDeckMode ? 'on' : ''}" id="ts-btn-custom-deck">
                  ${this.customDeckMode ? '✓ Done Picking 9 Cards' : '✂️ Customize Individual Cards'}
                </button>
              </div>
              <div class="kb-grid-4">${kitsHtml}</div>
              <div class="kb-deck-strip">${deckPreviewHtml}</div>
            </div>

            <div class="kb-section">
              <div class="kb-sec-title">3. STARTING OFFICE GEAR (PASSIVE SYNERGY) — <span>${eqPerk.description}</span></div>
              <div class="kb-grid-4">${perksHtml}</div>
            </div>

            <div class="ts-solo-actions">
              <button class="ts-cta ts-cta-primary" id="ts-dossier-launch">
                <span class="ts-cta-ico">🚁</span>
                <div class="ts-cta-txt">
                  <b>LAUNCH 4-WAY BATTLE AS ${selProf.name.toUpperCase()}</b>
                  <span>${eqGadget.icon} ${eqGadget.name} + ${loadout.customDeckCards ? 'Custom 9-Deck' : eqKit.name} + ${eqPerk.relicIcon} ${eqPerk.name}</span>
                </div>
                <kbd>ENTER</kbd>
              </button>
              <button class="ts-select-return-btn" id="ts-dossier-select">
                ✓ Save Kit
              </button>
            </div>
          </div>
        </div>
      `;
    } else {
      mainStageHtml = `
        <div class="ts-modal-wrap">
          <div class="ts-howto-panel">
            <div class="ts-panel-head">
              <button class="ts-back-btn" id="ts-btn-back">← Back to Title</button>
              <span class="ts-kicker">4-WAY SHOWDOWN • SURVIVAL BRIEFING</span>
              <span style="width:92px"></span>
            </div>

            <div class="ts-pillars-grid">
              <div class="ts-pillar">
                <div class="ts-pillar-num">STEP 01</div>
                <div class="ts-pillar-ico">🃏</div>
                <h3>Walk with Boots, Act with Lightning</h3>
                <p>
                  Each turn you get <b>4 🥾 Move Points</b> and <b>2 ⚡ Action Points</b>. Walking costs MP only
                  (door 1, ladder up 2, down 1, more through deep water). Cards, each room's <b>Station Action</b>
                  and leak fixes cost AP, and most need you <b>ON-SITE</b>. Short on boots? <b>Hustle</b>: 1⚡ → +2🥾.
                </p>
                <div class="ts-pillar-tip">💡 Moves can be undone (<kbd>Z</kbd>) or reset (<kbd>R</kbd>) until you take an action. Managers act one at a time: lowest $TC goes first!</div>
              </div>

              <div class="ts-pillar">
                <div class="ts-pillar-num">STEP 02</div>
                <div class="ts-pillar-ico">🎫</div>
                <h3>Stamp All 3 Badges</h3>
                <p>
                  Recruiters require all three Boarding Pass stamps before you can board a chopper:
                  <b style="color:#fde047">✨ Hype</b> +
                  <b style="color:#34d399">🛠 Impact</b> +
                  <b style="color:#38bdf8">☕ Network</b>.
                </p>
                <div class="ts-pillar-tip">🌊 Keep your home room below <b>4/4 water</b> or your pass locks until drained! After every round the <b>Ship Phase</b> spreads the leaks.</div>
              </div>

              <div class="ts-pillar">
                <div class="ts-pillar-num">STEP 03</div>
                <div class="ts-pillar-ico">🚁</div>
                <h3>Win the 4-Way Helipad Bid</h3>
                <p>
                  Three single-seat Helicopters land on <b>Rounds ${CAMPAIGN_SHIPS[0].chopperSchedule
                    .map((c) => c.arrivalSprint)
                    .join(', ')}</b> for four managers. <b>Stake a Seat</b> on the Helipad (its Station Action):
                  the staked manager with the <b>highest $TC Offer</b> claims the seat!
                </p>
                <div class="ts-pillar-tip">📟 The 4th manager left behind inherits 47 PagerDuty alerts!</div>
              </div>
            </div>

            <div class="ts-howto-foot">
              <button class="ts-cta ts-cta-primary" id="ts-howto-launch">
                <span class="ts-cta-ico">🚁</span>
                <div class="ts-cta-txt">
                  <b>START 4-WAY BATTLE AS ${selProf.name.toUpperCase()}</b>
                  <span>Jump right in or press ESC to inspect manager stats</span>
                </div>
              </button>
            </div>
          </div>
        </div>
      `;
    }

    const modeCls = this.inspectArtOnly
      ? 'mode-art'
      : this.subView === 'splash'
        ? 'mode-splash'
        : 'mode-panel';

    this.rootEl.className = `ts-overlay ${modeCls}${this.isLaunchingDive ? ' launching-dive' : ''}`;
    this.rootEl.innerHTML = `
      <div class="ts-bg-wrap" id="ts-live-bg-wrap">
        <div class="ts-vignette"></div>
      </div>

      ${
        !this.inspectArtOnly && this.subView !== 'dossier'
          ? `<div class="ts-top-utils">
              <button class="ts-util-pill ${this.subView === 'howto' ? 'active' : ''}" id="ts-btn-howto" title="How to Play">
                📖 How to Play
              </button>
              <button class="ts-util-pill" id="ts-btn-art" title="Hide UI to view full animated pixel-art scene">
                🖼 Live Scene
              </button>
              <button class="ts-util-pill ${sfx.muted ? 'muted' : ''}" id="ts-btn-mute" title="Toggle Game Audio">
                ${soundIcon}
              </button>
            </div>`
          : ''
      }

      <div class="ts-content-stage" id="ts-stage-interactive">
        ${mainStageHtml}
      </div>

      ${
        !this.inspectArtOnly
          ? `<div class="ts-ticker-bar">
              <div class="ts-ticker-badge">📟 LIVE SHIP FEED</div>
              <div class="ts-ticker-marquee">
                <div class="ts-ticker-track">${tickerTrackHtml}</div>
              </div>
            </div>`
          : ''
      }
    `;

    const bgWrap = document.getElementById('ts-live-bg-wrap');
    if (bgWrap && this.isVisible) {
      this.splashAnimator.mount(bgWrap, {
        selectedId: this.selectedId,
        inspectArtOnly: this.inspectArtOnly,
        dimmedPanelMode: !this.inspectArtOnly && this.subView !== 'splash',
      });
    }

    this.bindEvents();
  }

  private bindEvents(): void {
    document.getElementById('ts-btn-art')?.addEventListener('click', (e) => {
      e.stopPropagation();
      sfx.playClick();
      this.inspectArtOnly = true;
      this.render();
    });

    document.getElementById('ts-exit-art')?.addEventListener('click', (e) => {
      e.stopPropagation();
      sfx.playClick();
      this.inspectArtOnly = false;
      this.render();
    });

    if (this.inspectArtOnly) {
      const showcaseBar = document.getElementById('ts-exit-art');
      const resetArtIdle = () => {
        showcaseBar?.classList.remove('idle-faded');
        if (this.artBarIdleTimer !== null) window.clearTimeout(this.artBarIdleTimer);
        this.artBarIdleTimer = window.setTimeout(() => {
          showcaseBar?.classList.add('idle-faded');
        }, 2500);
      };
      resetArtIdle();

      const stageArtEl = document.getElementById('ts-stage-interactive');
      stageArtEl?.addEventListener('mousemove', (e) => {
        resetArtIdle();
        const hit = this.splashAnimator.handlePointerMove(e.clientX, e.clientY);
        stageArtEl.style.cursor = hit ? 'pointer' : '';
      });

      this.rootEl.onclick = (e) => {
        if ((e.target as HTMLElement).closest('#ts-exit-art')) return;
        const clickedChar = this.splashAnimator.handlePointerClick(e.clientX, e.clientY);
        if (clickedChar) {
          sfx.playClick();
          return;
        }
        sfx.playClick();
        this.inspectArtOnly = false;
        this.rootEl.onclick = null;
        this.render();
      };
      return;
    }
    this.rootEl.onclick = null;

    document.getElementById('ts-btn-howto')?.addEventListener('click', () => {
      sfx.playClick();
      this.subView = this.subView === 'howto' ? 'splash' : 'howto';
      this.render();
    });

    document.getElementById('ts-btn-mute')?.addEventListener('click', () => {
      sfx.muted = !sfx.muted;
      if (sfx.muted) {
        sfx.stopTitleAmbience(true);
      } else {
        sfx.playClick();
        sfx.startTitleAmbience();
      }
      this.cb.onSyncMuteChange?.();
      this.render();
    });

    document.getElementById('ts-btn-resume')?.addEventListener('click', () => {
      sfx.playClick();
      this.hide();
    });

    document.getElementById('ts-btn-launch')?.addEventListener('click', () => {
      this.launch4WayBattle();
    });

    document.getElementById('ts-dossier-launch')?.addEventListener('click', () => {
      this.launch4WayBattle();
    });

    document.getElementById('ts-howto-launch')?.addEventListener('click', () => {
      this.launch4WayBattle();
    });

    document.getElementById('ts-btn-back')?.addEventListener('click', () => {
      sfx.playClick();
      this.subView = 'splash';
      this.render();
    });

    document.getElementById('ts-dossier-select')?.addEventListener('click', () => {
      sfx.playClick();
      this.subView = 'splash';
      this.render();
    });

    document.getElementById('ts-prev-mgr')?.addEventListener('click', () => {
      this.cycleManager(-1);
    });

    document.getElementById('ts-next-mgr')?.addEventListener('click', () => {
      this.cycleManager(1);
    });

    this.rootEl.querySelectorAll('[data-portrait]').forEach((el) => {
      el.addEventListener('mouseenter', () => {
        const hovered = (el as HTMLElement).dataset.portrait as ManagerId;
        if (hovered) this.splashAnimator.triggerCharacterBark(hovered);
      });
      el.addEventListener('click', () => {
        const picked = (el as HTMLElement).dataset.portrait as ManagerId;
        if (!picked) return;
        if (picked !== this.selectedId) {
          sfx.playClick();
          this.selectedId = picked;
          this.career.setSelectedCharacter(picked, true);
          this.cb.onSelectCharacterPreview(picked);
          this.render();
        } else {
          this.openManagerDossier(picked);
        }
      });
    });

    // Interactive hover & click directly on the 4 animated characters standing on the ship deck!
    const stageEl = document.getElementById('ts-stage-interactive');
    if (stageEl && this.subView === 'splash' && !this.inspectArtOnly) {
      stageEl.addEventListener('mousemove', (e) => {
        const overPanel = (e.target as HTMLElement).closest('.ts-hero-panel');
        if (overPanel) {
          stageEl.style.cursor = '';
          return;
        }
        const hit = this.splashAnimator.handlePointerMove(e.clientX, e.clientY);
        stageEl.style.cursor = hit ? 'pointer' : '';
      });
      stageEl.addEventListener('click', (e) => {
        const overPanel = (e.target as HTMLElement).closest('.ts-hero-panel');
        if (overPanel) return;
        this.splashAnimator.handlePointerClick(e.clientX, e.clientY);
      });
    }

    document.getElementById('ts-btn-open-kit')?.addEventListener('click', () => {
      this.openManagerDossier(this.selectedId);
    });

    document.getElementById('ts-btn-rand-quick')?.addEventListener('click', () => {
      sfx.playClick();
      this.career.randomizeLoadout();
      this.render();
    });

    document.getElementById('ts-btn-rand-kit')?.addEventListener('click', () => {
      sfx.playClick();
      this.customDeckMode = false;
      this.career.randomizeLoadout();
      this.render();
    });

    document.getElementById('ts-btn-unlock-all')?.addEventListener('click', () => {
      sfx.playClick();
      this.career.toggleUnlockAllSandbox();
      this.render();
    });

    document.getElementById('ts-btn-difficulty')?.addEventListener('click', () => {
      sfx.playClick();
      const order: CareerDifficulty[] = ['standard', 'sev1', 'sev0'];
      const cur = this.career.state.difficulty ?? 'standard';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      this.career.updateLoadout({ difficulty: next });
      this.render();
    });

    document.getElementById('ts-btn-shuffle-rooms')?.addEventListener('click', () => {
      sfx.playClick();
      this.career.updateLoadout({ shuffleRooms: !this.career.state.loadout.shuffleRooms });
      this.render();
    });

    document.getElementById('ts-btn-custom-deck')?.addEventListener('click', () => {
      sfx.playClick();
      this.customDeckMode = !this.customDeckMode;
      this.render();
    });

    this.rootEl.querySelectorAll('[data-gadget]').forEach((el) => {
      el.addEventListener('click', () => {
        const gid = (el as HTMLElement).dataset.gadget as GadgetId;
        if (gid && this.career.isGadgetUnlocked(gid)) {
          sfx.playClick();
          this.career.updateLoadout({ gadgetId: gid });
          this.render();
        }
      });
    });

    this.rootEl.querySelectorAll('[data-kit]').forEach((el) => {
      el.addEventListener('click', () => {
        const kid = (el as HTMLElement).dataset.kit as DeckKitId;
        if (kid) {
          sfx.playClick();
          this.customDeckMode = false;
          this.career.updateLoadout({ deckKitId: kid, customDeckCards: undefined });
          this.render();
        }
      });
    });

    this.rootEl.querySelectorAll('[data-toggle-card]').forEach((el) => {
      el.addEventListener('click', () => {
        const cid = (el as HTMLElement).dataset.toggleCard as DeckCardId;
        if (!cid) return;
        const cur = [...this.career.getActiveDeckCards()];
        const idx = cur.indexOf(cid);
        if (idx >= 0) {
          if (cur.length <= 6) {
            sfx.playAlarm();
            return; // Keep at least 6 cards in deck
          }
          cur.splice(idx, 1);
        } else {
          if (cur.length >= 9) {
            cur.shift(); // Rolling 9-card deck cap
          }
          cur.push(cid);
        }
        sfx.playClick();
        this.career.updateLoadout({ customDeckCards: cur });
        this.render();
      });
    });

    this.rootEl.querySelectorAll('[data-perk]').forEach((el) => {
      el.addEventListener('click', () => {
        const pid = (el as HTMLElement).dataset.perk as PerkId;
        if (pid && this.career.isPerkUnlocked(pid)) {
          sfx.playClick();
          this.career.updateLoadout({ startingPerkId: pid });
          this.render();
        }
      });
    });
  }

  private injectStyles(): void {
    const style = document.createElement('style');
    style.textContent = `
      .ts-overlay {
        position: fixed;
        inset: 0;
        z-index: 60;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        overflow: hidden;
        background: #040814;
        user-select: none;
      }

      /* Full-bleed Live Layered Pixel-Art Stage & Atmospheric FX */
      .ts-bg-wrap {
        position: absolute;
        inset: 0;
        overflow: hidden;
        pointer-events: none;
        background: #040814;
      }
      .ts-stage-canvas {
        position: absolute;
        inset: 0;
        image-rendering: pixelated;
        image-rendering: crisp-edges;
        transition: filter 0.3s ease;
      }
      .ts-stage-canvas.dimmed {
        filter: brightness(0.42) saturate(0.9) blur(2px);
      }
      .ts-overlay.mode-art .ts-stage-canvas {
        filter: none;
      }

      /* Cinematic 0.58s Launch Dive UI Transition */
      .ts-overlay.launching-dive .ts-hero-panel {
        opacity: 0;
        transform: translateX(-38px) scale(0.97);
        transition: opacity 0.42s ease, transform 0.46s cubic-bezier(0.22, 1, 0.36, 1);
        pointer-events: none;
      }
      .ts-overlay.launching-dive .ts-top-utils,
      .ts-overlay.launching-dive .ts-ticker-bar {
        opacity: 0;
        transition: opacity 0.35s ease;
        pointer-events: none;
      }
      .ts-overlay.launching-dive .ts-vignette {
        opacity: 0.25;
        transition: opacity 0.45s ease;
      }

      .ts-vignette {
        position: absolute;
        inset: 0;
        transition: background 0.3s ease, opacity 0.3s ease;
        background:
          linear-gradient(
            90deg,
            rgba(4, 8, 20, 0.88) 0%,
            rgba(5, 12, 30, 0.64) 24%,
            rgba(6, 14, 34, 0.18) 38%,
            rgba(4, 8, 20, 0) 48%
          ),
          linear-gradient(
            180deg,
            rgba(4, 8, 20, 0.22) 0%,
            rgba(4, 8, 20, 0) 18%,
            rgba(4, 8, 20, 0) 88%,
            rgba(4, 8, 20, 0.62) 100%
          );
      }
      .ts-overlay.mode-panel .ts-vignette {
        background: radial-gradient(
          circle at 50% 45%,
          rgba(8, 15, 32, 0.7) 0%,
          rgba(4, 8, 20, 0.92) 100%
        );
      }
      .ts-overlay.mode-art .ts-vignette {
        background: linear-gradient(
          180deg,
          rgba(4, 8, 20, 0.24) 0%,
          rgba(4, 8, 20, 0) 15%,
          rgba(4, 8, 20, 0) 90%,
          rgba(4, 8, 20, 0.28) 100%
        );
      }

      /* Top-Right Compact Pill Bar */
      .ts-top-utils {
        position: absolute;
        top: 16px;
        right: 20px;
        z-index: 5;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .ts-util-pill {
        background: rgba(9, 16, 34, 0.82);
        backdrop-filter: blur(6px);
        border: 1.5px solid rgba(148, 163, 184, 0.45);
        color: #e2e8f0;
        font-family: 'JetBrains Mono', monospace;
        font-size: 10.5px;
        font-weight: 800;
        padding: 6px 12px;
        border-radius: 999px;
        cursor: pointer;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.5);
        transition: transform 0.12s ease, border-color 0.12s ease, color 0.12s ease;
      }
      .ts-util-pill:hover,
      .ts-util-pill.active {
        transform: translateY(-1px);
        border-color: #fde047;
        color: #fef08a;
      }
      .ts-util-pill.muted {
        border-color: #ef4444;
        color: #fca5a5;
      }

      .ts-content-stage {
        position: relative;
        z-index: 3;
        flex: 1;
        min-height: 0;
        display: flex;
        align-items: center;
        padding: 20px 28px 12px;
      }

      /* Art-only Showcase Bar (auto-fades gently on stillness!) */
      .ts-art-showcase-bar {
        position: absolute;
        top: 16px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(7, 13, 28, 0.88);
        backdrop-filter: blur(6px);
        border: 1.5px solid #fde047;
        border-radius: 999px;
        padding: 6px 16px;
        display: flex;
        align-items: center;
        gap: 14px;
        font-size: 11px;
        color: #fef9c3;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.75);
        cursor: pointer;
        transition: opacity 0.45s ease;
      }
      .ts-art-showcase-bar.idle-faded {
        opacity: 0.24;
      }
      .ts-art-showcase-bar:hover {
        opacity: 1;
      }
      .ts-pill-btn {
        background: #1e293b;
        border: 1px solid #64748b;
        color: #f8fafc;
        font-family: inherit;
        font-size: 10px;
        font-weight: 800;
        padding: 4px 10px;
        border-radius: 999px;
        cursor: pointer;
      }

      /* ==================== CLEAN SPLASH HERO VIEW ==================== */
      .ts-splash-layout {
        width: 100%;
        max-width: 1460px;
        margin: 0 auto;
        display: flex;
        align-items: center;
      }
      .ts-hero-panel {
        width: min(468px, 41vw);
        min-width: 368px;
        display: flex;
        flex-direction: column;
        gap: 14px;
        animation: tsSlideIn 0.28s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes tsSlideIn {
        from { opacity: 0; transform: translateY(10px); }
        to { opacity: 1; transform: translateY(0); }
      }

      /* Riveted Art-Deco Maritime Brass Ship Plaque */
      .ts-logo-lockup {
        position: relative;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 15px 18px;
        background: linear-gradient(180deg, rgba(14, 26, 52, 0.92) 0%, rgba(6, 12, 26, 0.96) 100%);
        border: 2px solid #d4a13e;
        border-radius: 12px;
        box-shadow:
          0 16px 40px rgba(0, 0, 0, 0.78),
          inset 0 0 0 2px rgba(253, 224, 71, 0.14),
          inset 0 1px 0 rgba(254, 249, 195, 0.38);
      }
      .ts-logo-lockup::after {
        content: '';
        position: absolute;
        top: 0;
        left: -130%;
        width: 65%;
        height: 100%;
        background: linear-gradient(
          105deg,
          rgba(255, 255, 255, 0) 0%,
          rgba(254, 249, 195, 0.12) 50%,
          rgba(255, 255, 255, 0) 100%
        );
        animation: tsBrassSheen 6.8s ease-in-out infinite;
        pointer-events: none;
      }
      @keyframes tsBrassSheen {
        0%, 62% { left: -130%; }
        100% { left: 165%; }
      }
      .ts-rivet {
        position: absolute;
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: radial-gradient(circle at 35% 35%, #fef08a 0%, #b45309 85%);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.85);
      }
      .ts-rivet.tl { top: 6px; left: 6px; }
      .ts-rivet.tr { top: 6px; right: 6px; }
      .ts-rivet.bl { bottom: 6px; left: 6px; }
      .ts-rivet.br { bottom: 6px; right: 6px; }

      .ts-logo-top-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .ts-logo-brass {
        font-size: 9px;
        font-weight: 800;
        letter-spacing: 0.12em;
        color: #fde047;
      }
      .ts-inclinometer {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(120, 53, 15, 0.45);
        border: 1px solid rgba(251, 191, 36, 0.55);
        font-family: 'JetBrains Mono', monospace;
        font-size: 8.5px;
        font-weight: 800;
        color: #fef08a;
        letter-spacing: 0.04em;
      }
      .ts-inc-needle {
        display: inline-block;
        animation: tsInclinometerRock 5.0s ease-in-out infinite;
      }
      @keyframes tsInclinometerRock {
        0%, 100% { transform: rotate(-11deg); }
        50% { transform: rotate(-17deg); }
      }
      .ts-logo-main {
        font-family: 'Press Start 2P', monospace;
        font-size: clamp(23px, 2.5vw, 35px);
        line-height: 1.22;
        letter-spacing: 0.03em;
        background: linear-gradient(180deg, #ffffff 0%, #fde047 54%, #d97706 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        filter: drop-shadow(0 4px 0 #091020) drop-shadow(0 6px 14px rgba(0, 0, 0, 0.85));
      }
      .ts-logo-sub {
        display: flex;
        align-items: center;
        gap: 10px;
        font-family: 'Press Start 2P', monospace;
        font-size: clamp(10.5px, 1.1vw, 14px);
        color: #38bdf8;
        text-shadow: 0 3px 0 #071226;
        letter-spacing: 0.06em;
      }
      .ts-sub-line {
        flex: 1;
        height: 2px;
        background: linear-gradient(90deg, rgba(56, 189, 248, 0.7), rgba(197, 146, 55, 0.2));
      }

      .ts-hero-copy {
        font-size: 12px;
        line-height: 1.55;
        color: #e2e8f0;
        text-shadow: 0 2px 8px rgba(0, 0, 0, 0.95);
      }
      .ts-hero-copy b { color: #fde047; }

      /* 4-Manager Portrait Strip (Only place all 4 appear!) */
      .ts-roster-box {
        background: rgba(9, 16, 32, 0.86);
        backdrop-filter: blur(8px);
        border: 1.5px solid #2b3b59;
        border-radius: 12px;
        padding: 10px 12px 11px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .ts-roster-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 9.5px;
        font-weight: 900;
        letter-spacing: 0.08em;
        color: #cbd5e1;
      }
      .ts-roster-hint {
        font-weight: 700;
        letter-spacing: 0.02em;
        color: #38bdf8;
      }
      .ts-portrait-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 8px;
      }
      .ts-portrait-tile {
        position: relative;
        overflow: hidden;
        background: linear-gradient(180deg, rgba(19, 31, 58, 0.92) 0%, rgba(11, 18, 36, 0.96) 100%);
        border: 1.5px solid rgba(71, 85, 105, 0.55);
        border-radius: 10px;
        padding: 6px 6px 8px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        font-family: inherit;
        cursor: pointer;
        transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
      }
      .ts-portrait-tile:hover,
      .ts-portrait-tile.deck-hover {
        transform: translateY(-3px);
        border-color: var(--mgr-col);
        background: linear-gradient(180deg, rgba(26, 44, 78, 0.95) 0%, rgba(13, 24, 46, 0.98) 100%);
        box-shadow:
          0 8px 20px rgba(0, 0, 0, 0.55),
          0 0 16px color-mix(in srgb, var(--mgr-col) 35%, transparent);
      }
      .ts-live-sprite {
        position: relative;
        width: 30px;
        height: 38px;
        flex-shrink: 0;
        display: inline-flex;
        align-items: flex-end;
        justify-content: center;
      }
      .ts-live-sprite.kb-sprite {
        width: 36px;
        height: 46px;
      }
      .ts-live-sprite img {
        position: absolute;
        bottom: 0;
        height: 100%;
        width: auto;
        image-rendering: pixelated;
        image-rendering: crisp-edges;
        filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.72));
      }
      .ts-live-sprite .spr-f0 {
        opacity: 1;
        transform-origin: 50% 100%;
        animation: tsSpriteGentleBreathe 2.8s ease-in-out infinite;
      }
      .ts-live-sprite .spr-f1,
      .ts-live-sprite .spr-f2 {
        opacity: 0;
      }
      .ts-kit-summary-bar:hover .ts-live-sprite .spr-f0,
      .kb-mgr-bar:hover .ts-live-sprite .spr-f0 {
        animation: tsCelebrate0 0.54s steps(1, end) infinite;
      }
      .ts-kit-summary-bar:hover .ts-live-sprite .spr-f1 {
        opacity: 0;
      }
      .ts-kit-summary-bar:hover .ts-live-sprite .spr-f2,
      .kb-mgr-bar:hover .ts-live-sprite .spr-f2 {
        animation: tsCelebrate2 0.54s steps(1, end) infinite;
      }
      @keyframes tsSpriteGentleBreathe {
        0%, 100% { transform: scaleY(1) translateY(0); }
        50% { transform: scaleY(1.035) translateY(-0.5px); }
      }
      @keyframes tsCelebrate0 {
        0%, 49.9% { opacity: 1; }
        50%, 100% { opacity: 0; }
      }
      @keyframes tsCelebrate2 {
        0%, 49.9% { opacity: 0; }
        50%, 100% { opacity: 1; }
      }
      .ts-pt-tag {
        font-size: 8px;
        font-weight: 800;
        color: #bae6fd;
        background: rgba(12, 74, 110, 0.48);
        border: 1px solid rgba(56, 189, 248, 0.35);
        border-radius: 4px;
        padding: 1px 5px;
        white-space: nowrap;
      }
      .ts-portrait-tile.active .ts-pt-tag {
        color: #fef9c3;
        background: rgba(113, 63, 18, 0.55);
        border-color: rgba(253, 224, 71, 0.5);
      }
      .ts-portrait-tile.active {
        border-color: var(--mgr-col);
        background: linear-gradient(180deg, color-mix(in srgb, var(--mgr-col) 18%, #132240) 0%, #0d1830 100%);
        box-shadow:
          0 10px 24px rgba(0, 0, 0, 0.62),
          0 0 20px color-mix(in srgb, var(--mgr-col) 40%, transparent),
          inset 0 1px 0 rgba(255, 255, 255, 0.24);
      }
      .ts-pt-img-wrap {
        position: relative;
        width: 100%;
        aspect-ratio: 1;
        border-radius: 6px;
        overflow: hidden;
        border: 1px solid rgba(255, 255, 255, 0.14);
      }
      .ts-portrait-tile img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        image-rendering: auto;
        filter: contrast(1.06) saturate(1.08);
        display: block;
        transform-origin: 50% 100%;
        animation: tsPortraitBreathe 3.2s ease-in-out infinite;
      }
      .ts-portrait-tile:nth-child(2) img { animation-delay: -0.8s; }
      .ts-portrait-tile:nth-child(3) img { animation-delay: -1.6s; }
      .ts-portrait-tile:nth-child(4) img { animation-delay: -2.4s; }
      .ts-portrait-tile:hover img,
      .ts-portrait-tile.deck-hover img,
      .ts-portrait-tile.active img {
        animation-duration: 2.3s;
      }
      @keyframes tsPortraitBreathe {
        0%, 100% { transform: scale(1.01, 1.0) translateY(0.5px); }
        48% { transform: scale(1.035, 1.045) translateY(-1px); }
      }
      .ts-pt-badge {
        position: absolute;
        top: 4px;
        right: 4px;
        width: 17px;
        height: 17px;
        border-radius: 999px;
        background: rgba(7, 12, 24, 0.84);
        border: 1px solid #64748b;
        color: #cbd5e1;
        font-size: 9.5px;
        font-weight: 900;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .ts-portrait-tile.active .ts-pt-badge {
        background: var(--mgr-col);
        border-color: #041019;
        color: #041019;
      }
      .ts-pt-name {
        font-size: 11.5px;
        font-weight: 800;
        color: #f8fafc;
      }
      .ts-portrait-tile.active .ts-pt-name {
        color: var(--mgr-col);
      }
      .ts-pt-sub {
        font-size: 8.5px;
        font-weight: 700;
        color: #94a3b8;
      }
      .ts-portrait-tile:hover .ts-pt-sub {
        color: #fef08a;
      }

      .ts-kit-summary-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        background: #0a1224;
        border: 1px solid #283a5e;
        border-radius: 8px;
        padding: 6px 8px;
      }
      .ts-ks-chips {
        font-size: 9.5px;
        font-weight: 700;
        color: #cbd5e1;
        display: flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .ts-ks-btns { display: flex; gap: 5px; flex-shrink: 0; }
      .ts-mini-kit-btn {
        background: #172542;
        border: 1px solid #475569;
        color: #e2e8f0;
        font-family: inherit;
        font-size: 9.5px;
        font-weight: 800;
        padding: 4px 8px;
        border-radius: 6px;
        cursor: pointer;
      }
      .ts-mini-kit-btn.accent {
        background: #713f12;
        border-color: #fde047;
        color: #fef9c3;
      }
      .ts-mini-kit-btn:hover { filter: brightness(1.15); }

      /* Kit Builder Modal Styles */
      .ts-solo-dossier.ts-kit-modal {
        width: min(920px, 96vw);
        padding: 14px 18px;
        gap: 10px;
      }
      .ts-back-btn.sandbox-on {
        background: #064e3b;
        border-color: #34d399;
        color: #a7f3d0;
      }
      .kb-mgr-bar {
        display: flex;
        align-items: center;
        gap: 12px;
        background: #101a30;
        border: 1px solid #263757;
        border-radius: 9px;
        padding: 8px 11px;
      }
      .kb-mgr-pic {
        width: 46px;
        height: 46px;
        border-radius: 7px;
        border: 2px solid #2dd4bf;
        object-fit: cover;
      }
      .kb-mgr-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
      .kb-mgr-role { font-size: 11px; color: #94a3b8; font-weight: 700; }
      .kb-mgr-trait { font-size: 10.5px; color: #e2e8f0; }

      .kb-section {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .kb-sec-head-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .kb-sec-title {
        font-size: 9.5px;
        font-weight: 900;
        letter-spacing: 0.06em;
        color: #fde047;
      }
      .kb-sec-title span {
        font-weight: 600;
        letter-spacing: 0;
        color: #93c5fd;
      }
      .kb-custom-toggle {
        background: #17233b;
        border: 1px solid #38bdf8;
        color: #bae6fd;
        font-family: inherit;
        font-size: 9.5px;
        font-weight: 800;
        padding: 3px 9px;
        border-radius: 6px;
        cursor: pointer;
      }
      .kb-custom-toggle.on { background: #065f46; border-color: #34d399; color: #dcfce7; }

      .kb-grid-4 {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
        gap: 6px;
      }
      .kb-item {
        display: flex;
        align-items: center;
        gap: 8px;
        background: #121d35;
        border: 1.5px solid #293856;
        border-radius: 8px;
        padding: 6px 9px;
        color: #f8fafc;
        font-family: inherit;
        text-align: left;
        cursor: pointer;
      }
      .kb-item:hover:not(:disabled) { border-color: #94a3b8; }
      .kb-item.selected {
        background: #0f2c38;
        border-color: #fde047;
        box-shadow: 0 0 0 1px #fde047;
      }
      .kb-item.locked { opacity: 0.45; cursor: not-allowed; }
      .kb-ico { font-size: 16px; flex-shrink: 0; }
      .kb-txt { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
      .kb-txt b { font-size: 10.5px; color: #ffffff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .kb-txt span { font-size: 9px; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

      .kb-deck-strip {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        background: #0a1120;
        border: 1px solid #1e293b;
        border-radius: 7px;
        padding: 6px 8px;
      }
      .kb-card-chip {
        font-size: 9.5px;
        font-weight: 800;
        padding: 3px 8px;
        border-radius: 5px;
        font-family: inherit;
        border: 1px solid #334155;
        color: #f8fafc;
      }
      button.kb-card-chip { cursor: pointer; }
      button.kb-card-chip.out-deck { opacity: 0.42; background: #0f172a !important; border-style: dashed; }
      .kb-card-chip.cat-fix { background: #064e3b; border-color: #34d399; color: #d1fae5; }
      .kb-card-chip.cat-hype { background: #422006; border-color: #fde047; color: #fef9c3; }
      .kb-card-chip.cat-network { background: #0c4a6e; border-color: #38bdf8; color: #e0f2fe; }
      .kb-card-chip.cat-sabotage { background: #3b0764; border-color: #c084fc; color: #f3e8ff; }

      /* Launch CTA Stack */
      .ts-menu-stack {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .ts-cta {
        display: flex;
        align-items: center;
        gap: 11px;
        width: 100%;
        padding: 12px 15px;
        border-radius: 10px;
        font-family: inherit;
        text-align: left;
        cursor: pointer;
        transition: transform 0.13s ease, filter 0.13s ease;
      }
      .ts-cta:hover {
        transform: translateY(-2px);
        filter: brightness(1.1);
      }
      .ts-cta-ico { font-size: 20px; line-height: 1; }
      .ts-cta-txt {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .ts-cta-txt b {
        font-size: 12.5px;
        font-weight: 800;
        letter-spacing: 0.03em;
        color: #ffffff;
      }
      .ts-cta-txt span {
        font-size: 10px;
        color: rgba(241, 245, 249, 0.86);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      /* Gold-Stamped VIP Helipad Boarding-Pass Primary CTA */
      .ts-cta-primary {
        position: relative;
        overflow: hidden;
        background: linear-gradient(135deg, #0d9488 0%, #0284c7 62%, #0369a1 100%);
        border: 2px solid #fde047;
        border-bottom-width: 4px;
        border-bottom-color: #92400e;
        box-shadow:
          0 12px 30px rgba(2, 132, 199, 0.42),
          inset 0 1px 0 rgba(254, 249, 195, 0.45);
      }
      .ts-cta-primary kbd {
        padding-left: 10px;
        border-left: 1.5px dashed rgba(254, 249, 195, 0.55);
        color: #fef08a;
        font-weight: 900;
      }
      .ts-cta-primary::after {
        content: '';
        position: absolute;
        top: 0;
        left: -110%;
        width: 55%;
        height: 100%;
        background: linear-gradient(
          105deg,
          rgba(255, 255, 255, 0) 0%,
          rgba(254, 249, 195, 0.24) 50%,
          rgba(255, 255, 255, 0) 100%
        );
        transition: left 0.48s ease;
        pointer-events: none;
      }
      .ts-cta-primary:hover::after {
        left: 145%;
      }
      .ts-cta-resume {
        background: linear-gradient(180deg, #16a34a 0%, #065f46 100%);
        border: 2px solid #86efac;
        border-bottom-width: 4px;
        border-bottom-color: #064e3b;
        box-shadow: 0 10px 26px rgba(22, 163, 74, 0.36);
      }

      /* ==================== SOLO MANAGER DOSSIER (1 MANAGER ONLY) ==================== */
      .ts-modal-wrap {
        width: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        max-height: 100%;
      }
      .ts-solo-dossier {
        width: min(670px, 94vw);
        max-height: calc(100vh - 88px);
        overflow-y: auto;
        background: linear-gradient(180deg, rgba(14, 24, 45, 0.97) 0%, rgba(8, 13, 26, 0.99) 100%);
        border: 2.5px solid var(--mgr-col, #c59237);
        border-radius: 14px;
        padding: 18px 22px;
        box-shadow: 0 26px 70px rgba(0, 0, 0, 0.86);
        display: flex;
        flex-direction: column;
        gap: 14px;
        animation: tsSlideIn 0.22s ease;
      }

      .ts-panel-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        border-bottom: 1px solid #24324f;
        padding-bottom: 10px;
      }
      .ts-kicker {
        font-size: 9.5px;
        font-weight: 900;
        letter-spacing: 0.12em;
        color: #fde047;
      }
      .ts-back-btn {
        background: #17233b;
        border: 1.5px solid #475569;
        color: #e2e8f0;
        font-family: inherit;
        font-size: 10.5px;
        font-weight: 800;
        padding: 6px 12px;
        border-radius: 7px;
        cursor: pointer;
        white-space: nowrap;
      }
      .ts-back-btn:hover { border-color: #fde047; color: #fef08a; }

      .ts-cycle-group {
        display: inline-flex;
        gap: 5px;
      }
      .ts-cycle-btn {
        width: 30px;
        height: 28px;
        border-radius: 6px;
        background: #17233b;
        border: 1.5px solid #475569;
        color: #e2e8f0;
        font-family: inherit;
        font-size: 10px;
        font-weight: 900;
        cursor: pointer;
      }
      .ts-cycle-btn:hover { border-color: var(--mgr-col); color: #ffffff; }

      .ts-solo-hero {
        display: flex;
        align-items: center;
        gap: 18px;
      }
      .ts-solo-portrait-frame {
        width: 138px;
        height: 138px;
        border-radius: 12px;
        overflow: hidden;
        border: 2.5px solid var(--mgr-col);
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.65);
        flex-shrink: 0;
      }
      .ts-solo-portrait {
        width: 100%;
        height: 100%;
        object-fit: cover;
        image-rendering: auto;
        filter: contrast(1.05) saturate(1.08);
        display: block;
      }
      .ts-solo-identity {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .ts-solo-tag {
        align-self: flex-start;
        font-size: 8.5px;
        font-weight: 900;
        letter-spacing: 0.1em;
        padding: 2.5px 8px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.07);
        color: #94a3b8;
      }
      .ts-solo-name {
        font-family: 'Press Start 2P', monospace;
        font-size: 20px;
        line-height: 1.3;
        margin-top: 2px;
      }
      .ts-solo-role {
        font-size: 12px;
        font-weight: 800;
        color: #cbd5e1;
      }
      .ts-solo-quote {
        margin-top: 4px;
        font-size: 11px;
        font-style: italic;
        color: #93c5fd;
        line-height: 1.4;
      }

      .ts-stat-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 9px;
      }
      .ts-stat-card {
        background: #111c33;
        border: 1.5px solid #293856;
        border-radius: 9px;
        padding: 9px 12px;
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .ts-stat-lbl {
        font-size: 8.5px;
        font-weight: 900;
        letter-spacing: 0.08em;
        color: #94a3b8;
      }
      .ts-stat-val {
        font-size: 12px;
        font-weight: 800;
        color: #f8fafc;
      }
      .ts-badge-preview {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .ts-bp-pill {
        font-size: 9.5px;
        font-weight: 800;
        padding: 2px 7px;
        border-radius: 5px;
        background: #0b1222;
        border: 1px dashed #475569;
        color: #64748b;
      }
      .ts-bp-pill.on.hype {
        background: #422006;
        border: 1px solid #fde047;
        color: #fef9c3;
      }
      .ts-bp-pill.on.impact {
        background: #064e3b;
        border: 1px solid #34d399;
        color: #d1fae5;
      }

      .ts-trait-callout {
        background: rgba(234, 179, 8, 0.1);
        border: 1.5px solid rgba(250, 204, 21, 0.45);
        border-radius: 10px;
        padding: 11px 13px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .ts-trait-title {
        font-size: 9.5px;
        font-weight: 900;
        letter-spacing: 0.08em;
        color: #fde047;
      }
      .ts-trait-callout p {
        font-size: 12px;
        line-height: 1.45;
        color: #f8fafc;
      }

      .ts-solo-actions {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 9px;
        align-items: stretch;
      }
      .ts-select-return-btn {
        background: #17233b;
        border: 1.5px solid #475569;
        color: #e2e8f0;
        font-family: inherit;
        font-size: 11px;
        font-weight: 800;
        padding: 0 15px;
        border-radius: 10px;
        cursor: pointer;
        white-space: nowrap;
      }
      .ts-select-return-btn:hover {
        border-color: var(--mgr-col);
        color: #ffffff;
      }

      /* ==================== HOW TO PLAY PANEL ==================== */
      .ts-howto-panel {
        width: min(920px, 95vw);
        max-height: calc(100vh - 88px);
        overflow-y: auto;
        background: linear-gradient(180deg, rgba(15, 25, 46, 0.96) 0%, rgba(8, 13, 26, 0.98) 100%);
        border: 2.5px solid #c59237;
        border-radius: 14px;
        padding: 18px 22px;
        box-shadow: 0 26px 70px rgba(0, 0, 0, 0.85);
        display: flex;
        flex-direction: column;
        gap: 14px;
        animation: tsSlideIn 0.22s ease;
      }
      .ts-pillars-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 12px;
      }
      .ts-pillar {
        background: #131e36;
        border: 1.5px solid #334155;
        border-radius: 10px;
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .ts-pillar-num { font-size: 9px; font-weight: 900; letter-spacing: 0.1em; color: #38bdf8; }
      .ts-pillar-ico { font-size: 25px; }
      .ts-pillar h3 { font-size: 13px; font-weight: 800; color: #fde047; }
      .ts-pillar p { font-size: 11px; line-height: 1.55; color: #e2e8f0; flex: 1; }
      .ts-pillar-tip {
        font-size: 10px;
        line-height: 1.4;
        padding: 7px 9px;
        border-radius: 6px;
        background: rgba(8, 13, 26, 0.75);
        border-left: 3px solid #eab308;
        color: #fef08a;
      }
      .ts-howto-foot { display: flex; justify-content: center; }
      .ts-howto-foot .ts-cta { max-width: 440px; }

      /* Bottom Scrolling Ship Ticker */
      .ts-ticker-bar {
        position: relative;
        z-index: 4;
        height: 30px;
        background: rgba(6, 10, 22, 0.94);
        border-top: 1.5px solid rgba(197, 146, 55, 0.6);
        display: flex;
        align-items: center;
        overflow: hidden;
      }
      .ts-ticker-badge {
        height: 100%;
        display: inline-flex;
        align-items: center;
        padding: 0 12px;
        background: #713f12;
        border-right: 1.5px solid #fde047;
        font-size: 9px;
        font-weight: 900;
        letter-spacing: 0.08em;
        color: #fef9c3;
        white-space: nowrap;
        z-index: 2;
      }
      .ts-ticker-marquee { flex: 1; overflow: hidden; display: flex; }
      .ts-ticker-track {
        display: inline-flex;
        align-items: center;
        gap: 18px;
        white-space: nowrap;
        padding-left: 18px;
        font-size: 10px;
        color: #cbd5e1;
        animation: tsTickerScroll 46s linear infinite;
      }
      .ts-tick-sep { color: #eab308; font-size: 9px; }
      @keyframes tsTickerScroll {
        0% { transform: translateX(0); }
        100% { transform: translateX(-50%); }
      }

      @media (max-width: 900px) {
        .ts-overlay.mode-splash { overflow-y: auto; }
        .ts-overlay.mode-splash .ts-bg-wrap {
          position: relative;
          height: 36vh;
          min-height: 210px;
          flex-shrink: 0;
        }
        .ts-overlay.mode-splash .ts-bg-img { object-fit: cover; object-position: center center; }
        .ts-overlay.mode-splash .ts-vignette {
          background: linear-gradient(180deg, rgba(4,8,20,0.2) 0%, rgba(4,8,20,0.05) 65%, #040814 100%);
        }
        .ts-content-stage { padding: 12px 16px 16px; align-items: flex-start; }
        .ts-hero-panel { width: 100%; min-width: 0; max-width: 100%; }
        .ts-solo-hero { flex-direction: column; text-align: center; }
        .ts-solo-tag { align-self: center; }
        .ts-stat-grid { grid-template-columns: 1fr; }
        .ts-solo-actions { grid-template-columns: 1fr; }
        .ts-select-return-btn { padding: 10px 15px; }
        .ts-pillars-grid { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }
}
