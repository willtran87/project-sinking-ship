/**
 * The tutorial: ten short lessons, each with a small live demonstration built from the game's
 * own rooms, cards, crew and instruments. Two of them are hands-on.
 */
import { PROFILES } from '../content/lines';
import { MANAGER_IDS, SeededRng, TUNING, pickCrew, type ManagerId } from '../core/rules';
import { savedCrewSize } from './prefs';
import { TEMPERAMENTS } from '../core/rivals';
import { hasRoomDiorama, renderRoomDiorama } from './roomDioramas';
import { sfx } from './sound';
import './tutorial.css';

type Vote = 'patch' | 'fix';

interface Lesson {
  kicker: string;
  title: string;
  /** Short paragraphs of plain explanation (HTML allowed). */
  body: string[];
  /** The things to remember, shown as a checklist. */
  points: string[];
  stage: () => string;
}

const money = (k: number): string => (k === 0 ? '$0' : `$${k}K`);
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const mult = (x: number): string => `×${x.toFixed(2).replace(/\.?0+$/, '')}`;

const room = (id: string, name: string, state: string, tag = '', extra = ''): string => {
  const dio = hasRoomDiorama(id);
  return `<div class="room ${dio ? 'has-diorama' : ''} s-${state} ${extra}">
    ${dio ? renderRoomDiorama(id) : ''}
    <div class="water"><i class="bubbles"></i></div><div class="spray"></div><div class="tape"></div><div class="weld"></div><i class="actor"></i>
    <span class="rname">${name}</span>${tag ? `<span class="rtag">${tag}</span>` : ''}
  </div>`;
};

const deck = (total: number, bad: number, extra = ''): string =>
  `<div class="deck ${extra}">DECK ${'<span class="dc bad"></span>'.repeat(bad)}${'<span class="dc"></span>'.repeat(total - bad)}
    <b>${bad} of ${total} will burst</b></div>`;

/** The hull: `on` points left, the last `owed` of them already owed to a vibe-coded medium leak. */
const hull = (on: number, losing = false, owed = 0): string =>
  `<div class="hull">HULL ${Array.from({ length: TUNING.maxHull }, (_, i) => `<span class="pip ${i < on ? 'on' : ''} ${i < on && i >= on - owed ? 'claim z-M' : ''} ${losing && i === on ? 'losing' : ''}"></span>`).join('')}</div>`;

const risk = (odds: number, hullOdds = odds): string =>
  `<div class="risk ${hullOdds >= 0.5 ? 'hot' : hullOdds >= 0.25 ? 'warm' : ''}"><span>NEXT FLIP</span><div class="riskbar"><i class="hit" style="width:${Math.round(hullOdds * 100)}%"></i><i class="graze" style="width:${Math.round((odds - hullOdds) * 100)}%"></i></div><b>${pct(odds)} burst</b><em>${pct(hullOdds)} hull</em></div>`;

const pxIcon = (name: string, cls = 'px-ico'): string => `<img class="${cls}" src="assets/fx/${name}.webp?v=2" alt="" />`;
const ICON: Record<string, string> = {
  patch: pxIcon('ico_vibe'),
  fix: pxIcon('ico_fix'),
  leave: '🚁',
};

export class Tutorial {
  private el: HTMLElement;
  private step = 0;
  private dir = 1;
  /** Hands-on lesson 3: the vote the player tried. */
  private vote: Vote | null = null;
  /** Hands-on lesson 8: whether the player has pressed Resign. */
  private flown = false;
  private replay = 0;
  private onKeyBound: (e: KeyboardEvent) => void;

  constructor(
    parent: HTMLElement,
    private me: () => ManagerId,
    private onExit: () => void,
    private onPlay: () => void,
  ) {
    this.el = document.createElement('section');
    this.el.className = 'tut hidden';
    this.el.setAttribute('aria-label', 'Tutorial');
    parent.appendChild(this.el);
    this.el.addEventListener('click', (e) => this.onClick(e));
    this.onKeyBound = (e) => this.onKey(e);
    window.addEventListener('keydown', this.onKeyBound, true);
  }

  dispose(): void {
    this.hide();
    window.removeEventListener('keydown', this.onKeyBound, true);
    this.el.remove();
  }

  get visible(): boolean {
    return !this.el.classList.contains('hidden');
  }

  show(): void {
    this.step = 0;
    this.dir = 1;
    this.vote = null;
    this.flown = false;
    this.el.classList.remove('hidden');
    this.render();
  }

  hide(): void {
    this.el.classList.add('hidden');
    this.el.innerHTML = '';
  }

  // ------------------------------------------------------------------ input

  private go(to: number): void {
    const last = this.lessons().length - 1;
    const next = Math.max(0, Math.min(last, to));
    if (next === this.step) return;
    this.dir = next > this.step ? 1 : -1;
    this.step = next;
    sfx.click();
    this.render();
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.visible || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    const last = this.step === this.lessons().length - 1;
    const stop = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (k === 'Escape') {
      stop();
      return this.onExit();
    }
    if (k === 'ArrowRight' || k === ' ' || k === 'Enter') {
      if (document.activeElement?.tagName === 'BUTTON' && k !== 'ArrowRight') return;
      stop();
      return last ? this.onPlay() : this.go(this.step + 1);
    }
    if (k === 'ArrowLeft' || k === 'Backspace') {
      stop();
      return this.go(this.step - 1);
    }
    // Every other key stays here too, so the title underneath does not react.
    e.stopPropagation();
  }

  private onClick(e: MouseEvent): void {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-t]');
    if (!t) return;
    const act = t.dataset.t;
    if (act === 'next') this.go(this.step + 1);
    else if (act === 'back') this.go(this.step - 1);
    else if (act === 'goto') this.go(Number(t.dataset.i));
    else if (act === 'exit') this.onExit();
    else if (act === 'play') this.onPlay();
    else if (act === 'vote') {
      this.vote = t.dataset.v as Vote;
      sfx.paid();
      this.render(true);
    } else if (act === 'fly') {
      this.flown = true;
      sfx.chopper();
      this.render(true);
    } else if (act === 'replay') {
      this.replay++;
      this.vote = null;
      this.flown = false;
      sfx.click();
      this.render(true);
    }
  }

  // ------------------------------------------------------------------ view

  private fig(id: ManagerId, pose: string, opts: { vote?: string; you?: boolean; cls?: string; delay?: number } = {}): string {
    const p = PROFILES[id];
    return `<div class="tfig ${opts.cls ?? ''}" style="--c:${p.color};--h:${p.height};--d:${opts.delay ?? 0}s">
      ${opts.vote ? `<i class="vb v-${opts.vote}">${opts.vote === 'wait' ? '?' : ICON[opts.vote]}</i>` : ''}
      <img src="assets/sprites/${id}_${pose}.webp" alt="" /><span class="${opts.you ? 'you' : ''}">${opts.you ? 'YOU' : p.name}</span></div>`;
  }

  /** The table picked on the title screen (4, 6 or all 8), with the player first. Fixed, so lessons agree. */
  private crew(): ManagerId[] {
    const me = this.me();
    const table = pickCrew(me, savedCrewSize(), new SeededRng(7));
    return [me, ...table.filter((id) => id !== me)];
  }

  private lessons(): Lesson[] {
    const me = this.me();
    const table = this.crew();
    const half = table.length / 2;
    // The scripted vote: one more Vibe Coder than Engineer among the rivals, so your vote decides it.
    const patchRivals = table.slice(1, half + 1);
    const fixRivals = table.slice(half + 1);
    /** Everyone you could sail against: smaller tables draw from all of them. */
    const rivals = MANAGER_IDS.filter((id) => id !== me);
    const listOf = (ids: ManagerId[], fmt: (id: ManagerId) => string) =>
      ids.map(fmt).join(', ').replace(/, ([^,]*)$/, ' and $1');
    const word = (n: number) => ['no one', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][n] ?? String(n);
    const P = TUNING.patchPayK;
    const F = TUNING.fixPayK;
    const loss = TUNING.burstLossShare;
    const haz = TUNING.hazardPerBurst;
    const hl = TUNING.maxHull;
    const name = (id: ManagerId) => `<b style="color:${PROFILES[id].color}">${PROFILES[id].name}</b>`;
    const VC = '<b class="c-patch">Vibe</b>';
    const EN = '<b class="c-fix">Engineer</b>';
    const RS = '<b class="c-leave">Resign</b>';

    return [
      {
        kicker: 'WELCOME ABOARD',
        title: 'Get rich. Get out. In that order.',
        body: [
          `You are one of eight engineering managers on the <b>S.S. Synergy</b>, a cruise ship held together by AI hype and hazard tape.`,
          `The ship keeps springing leaks. Every leak is a chance to get paid, and every shortcut brings her closer to sinking. Your job is to end up <b>richer than everyone else aboard</b>.`,
        ],
        points: [
          `Sail with <b>4, 6 or all 8</b>. This tutorial uses the table you picked on the title screen: <b>${table.length} players</b>.`,
          `A career is <b>${TUNING.voyages} voyages</b>, about ten minutes in all.`,
          `Each voyage is a deck of <b>9 leak cards</b>, one for each room.`,
          `After the last voyage, the manager with the <b>most money banked</b> wins.`,
        ],
        stage: () => `<div class="tscene s-deck">
          <div class="tcrew">${this.crew().map((id, i) => this.fig(id, i === 0 ? '2' : '0', { you: i === 0, delay: i * 0.12, cls: 'in' })).join('')}</div>
          <div class="theli hoverer"><img src="assets/sprites/heli_empty.webp" alt="" /><i class="rotor"></i><i class="trotor"></i></div>
          <div class="tplanks"></div><div class="thull"><span>S.S. SYNERGY</span><div class="tports">${'<i></i>'.repeat(7)}</div></div>
          <div class="tmoon"></div>
        </div>`,
      },
      {
        kicker: 'LESSON 1 · THE TURN',
        title: 'A card flips. A room leaks.',
        body: [
          `Every turn, the top card of the deck is flipped. It names a room, and that room <b>springs a leak</b>.`,
          `Nothing happens to the ship yet. A leak is a decision waiting to be made: every manager aboard now votes on what to do about it.`,
        ],
        points: [
          `The <b>deck</b> at the top of the screen shows how many cards are left.`,
          `When the deck runs out, the ship <b>makes port</b> and the voyage ends safely.`,
        ],
        stage: () => `<div class="tscene s-flip">
          <div class="tbar">${deck(8, 0)}</div>
          <div class="tcard fly"><b>LEAK</b></div>
          <div class="troom late">${room('infra', 'Infra Engine', 'leaking', 'LEAK!')}</div>
          <div class="tcaption">The card lands on its room</div>
        </div>`,
      },
      {
        kicker: 'LESSON 2 · THE VOTE · TRY IT',
        title: 'Everyone votes in secret.',
        body: [
          `Everyone aboard chooses at the same time, without seeing each other: ${VC} or ${EN}. The <b>majority decides</b> what happens to the leak.`,
          `Here is the catch: <b>only the winning side gets paid</b>. Vote with the losers and you earn nothing this turn. A <b>tie goes to Engineer</b>.`,
        ],
        points: [
          `Try both buttons. ${listOf(patchRivals, name)} will vote Vibe; ${listOf(fixRivals, name)} will Engineer.`,
          `Winning matters more than being right: vote where the room is going.`,
        ],
        stage: () => {
          const v = this.vote;
          const votes: Record<string, Vote> = { [me]: v ?? 'patch' };
          for (const id of patchRivals) votes[id] = 'patch';
          for (const id of fixRivals) votes[id] = 'fix';
          const ids = table;
          const fixNames = listOf(fixRivals, (id) => PROFILES[id].name);
          const patchers = ids.filter((id) => votes[id] === 'patch');
          const fixers = ids.filter((id) => votes[id] === 'fix');
          const fixWins = fixers.length >= patchers.length;
          const won = (id: ManagerId) => (votes[id] === 'fix') === fixWins;
          const faces = (list: ManagerId[]) => list.map((id) => `<img src="${PROFILES[id].portrait}" style="--c:${PROFILES[id].color}" alt="" />`).join('');
          const figures = ids
            .map((id, i) =>
              v
                ? this.fig(id, won(id) ? 'win' : 'sad', { vote: votes[id], you: i === 0, delay: i * 0.14, cls: won(id) ? 'cheer' : 'slump' })
                : this.fig(id, '0', { vote: i === 0 ? undefined : 'wait', you: i === 0 }),
            )
            .join('');
          const result = v
            ? `<div class="tally">
                <div class="side patch ${fixWins ? 'lose' : 'win'}"><b>${patchers.length}</b><span>${pxIcon('ico_vibe', 'px-ico-sm')}VIBE</span><div class="faces">${faces(patchers)}</div></div>
                <div class="side fix ${fixWins ? 'win' : 'lose'}"><b>${fixers.length}</b><span>${pxIcon('ico_fix', 'px-ico-sm')}ENGINEER</span><div class="faces">${faces(fixers)}</div></div>
              </div>
              <p class="tverdict ${fixWins ? 'fix' : 'patch'}">${
                fixWins
                  ? `<b>Tied ${half}–${half}, so Engineer wins.</b> ${listOf([me, ...fixRivals], (id) => (id === me ? 'You' : PROFILES[id].name))} get +${money(F)}. The ${patchRivals.length === 1 ? 'one' : word(patchRivals.length)} who voted Vibe get${patchRivals.length === 1 ? 's' : ''} nothing.`
                  : `<b>Vibe wins ${half + 1}–${half - 1}.</b> You and ${word(patchRivals.length)} other${patchRivals.length === 1 ? '' : 's'} get +${money(P)}. ${fixNames} voted Engineer and get${fixRivals.length === 1 ? 's' : ''} nothing.`
              }</p>`
            : `<p class="tverdict wait">Pick a vote to see how it plays out.</p>`;
          return `<div class="tscene s-vote" data-k="${this.replay}">
            <div class="tcrew">${figures}</div><div class="tplanks"></div>
            ${result}
            <div class="tbtns">
              <button class="choice patch ${v === 'patch' ? 'picked' : ''}" data-t="vote" data-v="patch"><i class="ico">${pxIcon('ico_vibe')}</i><b>VIBE</b><span>+${money(P)} if it wins</span></button>
              <button class="choice fix ${v === 'fix' ? 'picked' : ''}" data-t="vote" data-v="fix"><i class="ico">${pxIcon('ico_fix')}</i><b>ENGINEER</b><span>+${money(F)} if it wins</span></button>
            </div>
          </div>`;
        },
      },
      {
        kicker: 'LESSON 3 · VIBE',
        title: 'Fast money on borrowed time.',
        body: [
          `If ${VC} wins, the AI slaps a patch on the leak and everyone who voted for it is paid <b>${money(P)}</b>, twice what a real fix pays.`,
          `But the leak is not gone. Its card is <b>shuffled back into the deck</b>, where it shows coloured by its size (green small, amber medium, red large) so you can see it waiting.`,
        ],
        points: [
          `Vibe coding pays <b>double</b>.`,
          `The card <b>comes back</b> later in the same voyage.`,
          `A vibe-coded leak can <b>never be engineered</b> afterwards.`,
          `Its room shows what its burst will cost (<b>-1 HULL</b>, <b>-2 HULL</b> or <b>-PAY</b>) and pulses faster as the next flip gets riskier.`,
          ...(savedCrewSize() >= TUNING.firstVibeGrowsMinCrew
            ? [`<b>Day-one debt:</b> at ${savedCrewSize()} players, the first leak vibe coded each voyage grows a size (small to medium, medium to large).`]
            : []),
        ],
        stage: () => `<div class="tscene s-patch">
          <div class="tbar">${deck(8, 1, 'grow')}</div>
          <div class="tcard back"><b>↩</b></div>
          <div class="troom">${room('platform', 'Platform', 'patched', 'VIBE CODED', 'fx-patched')}</div>
          <div class="tpay plus">+${money(P)} each</div>
          <div class="tcaption">Patched, paid, and back in the deck</div>
        </div>`,
      },
      {
        kicker: 'LESSON 4 · ENGINEER',
        title: 'Under half the pay. Gone for good.',
        body: [
          `If ${EN} wins, the leak is properly fixed. Everyone who voted for it is paid <b>${money(F)}</b>, and the card leaves the deck for the rest of the voyage.`,
          `It is the less exciting vote, and it is the only one that makes the ship safer. One fewer card that can ever hurt you.`,
        ],
        points: [
          `Engineering pays a bit <b>under half</b> as much, or <b>${money(TUNING.cleanFixPayK)}</b> on a <b>clean start</b>: until anyone has vibe coded this voyage.`,
          `The room is <b>sealed</b> and the card never returns.`,
          `If she makes port with you aboard, each of your Engineer votes that won pays a small <b>port bonus</b> too.`,
          `Fewer cards left means the vibe-coded ones come up <b>sooner</b>.`,
        ],
        stage: () => `<div class="tscene s-fix">
          <div class="tbar">${deck(7, 0)}</div>
          <div class="troom">${room('comms', 'Networking Room', 'fixed', 'ENGINEERED', 'fx-fixed')}</div>
          <div class="tpay plus fixc">+${money(F)} each</div>
          <div class="tcaption">Sealed. This card is out of the voyage.</div>
        </div>`,
      },
      {
        kicker: 'LESSON 5 · THE BURST',
        title: 'When vibe code comes back, it bursts.',
        body: [
          `When a vibe-coded card is flipped again, there is no vote. The patch <b>bursts</b> and the room floods.`,
          `A burst costs the ship some of her <b>${hl} hull points</b> (by the leak's size), and everyone still aboard loses <b>${pct(loss)}</b> of the pay they have not banked yet. Whoever vibe coded that leak loses a little more: <b>${pct(TUNING.burstBlameShare)}</b>.`,
        ],
        points: [
          `Leaks come in three sizes, revealed when the card flips: <b>small</b> (half the Vibe pay; its burst costs no hull and only ${pct(TUNING.smallBurstLoss)} of pay), <b>medium</b> (1 hull) and <b>large</b> (1.5× pay, but <b>2 hull</b>).`,
          `Hull −1 (or −2, or none), and the room is lost.`,
          `Everyone aboard loses <b>${pct(loss)}</b> of their unbanked pay (${pct(TUNING.smallBurstLoss)} for a small leak). What it cost floats up out of the room.`,
          `<b>Hazard Pay:</b> every medium or large burst raises all later pay by ${pct(haz)}. The worse it gets, the more staying is worth.`,
        ],
        stage: () => `<div class="tscene s-burst" data-k="${this.replay}">
          <div class="tbar">${hull(hl - 1, true)}<div class="pill dim paybump"><s>PAY ×1</s> PAY ${mult(1 + haz)}</div></div>
          <div class="tcard fly k-burst"><b>BURST!</b></div>
          <div class="troom late shake">${room('infra', 'Infra Engine', 'flooded', 'FLOODED', 'fx-burst')}</div>
          <div class="tloss"><span>YOUR UNBANKED PAY</span><b><s>${money(300)}</s> ${money(Math.round(300 * (1 - loss)))}</b></div>
          <button class="treplay" data-t="replay">↻ Replay</button>
        </div>`,
      },
      {
        kicker: 'LESSON 6 · READING THE SHIP',
        title: 'Know how much trouble you are in.',
        body: [
          `When the hull runs out, the ship sinks. So the number that matters is how much hull the vibe-coded cards in the deck would take, compared with how much hull is left.`,
          `The game does that sum for you. The <b>banner</b> under the top bar always says how much room there is, and it turns red when she is <b>doomed</b>: enough vibe-coded cards are waiting to sink her no matter what anyone does.`,
        ],
        points: [
          `<b>Hull</b>: green points are free. <b>Striped</b> amber or red points are already owed to vibe-coded medium or large leaks in the deck; when no green is left, she is doomed. (A small burst costs pay, not hull.)`,
          `<b>Deck</b>: the coloured cards are bursts waiting to happen, with the hull they would take between them.`,
          `<b>Next flip</b>: the chance the very next card is one of them, and the chance it costs hull (small ones only cost pay).`,
          `<b>Before you vote</b>, hover or tab to Vibe or Engineer to preview the deck, the odds and the banner if that side wins. Each button also states your stake in dollars.`,
        ],
        stage: () => `<div class="tscene s-read">
          <div class="tbar wrap">${hull(2, false, 1)}${deck(6, 1)}${risk(1 / 6)}</div>
          <div class="tlamps">
            <div class="tlamp in" style="--d:0.2s"><b class="c-fix">CALM</b><div class="read">Vibe code can still take 1 more hull without dooming her. Medium 1, large 2, small 0 (pay only).</div></div>
            <div class="tlamp in" style="--d:0.9s"><b class="c-patch">TIGHT</b><div class="read tight">One more medium or large vibe-coded leak dooms the ship. A small one costs pay, not hull.</div></div>
            <div class="tlamp in" style="--d:1.6s"><b class="neg">DOOMED</b><div class="read doom">DOOMED: the vibe-coded leaks in the deck will take 2 hull, and 2 is left. She will sink. Get paid, then resign before the chopper goes.</div></div>
          </div>
          <div class="tcaption">Calm, tight, doomed: the banner tells you which</div>
        </div>`,
      },
      {
        kicker: 'LESSON 7 · RESIGN · TRY IT',
        title: 'Take the money and fly.',
        body: [
          `Pay you earn during a voyage is <b>at risk</b> until you bank it. To ${RS}, you board the chopper and everything you have earned this voyage is <b>banked for good</b>.`,
          `There is <b>one chopper a voyage</b>. It lands after the <b>first burst</b>, and it makes one trip: everyone who resigns on the same vote leaves together, and then it is gone. Whoever is still aboard stays to the end: port, or the bottom of the sea.`,
        ],
        points: [
          `No chopper until a patch bursts. Then it waits.`,
          `Resign too early and you leave money on the table. Wait too long and it leaves without you.`,
          `Bursts only cost the people <b>still aboard</b>.`,
        ],
        stage: () => `<div class="tscene s-leave" data-k="${this.replay}">
          <div class="tbank ${this.flown ? 'done' : ''}">
            <div><span>AT RISK</span><b>${this.flown ? money(0) : money(230)}</b></div>
            <i>→</i>
            <div class="safe"><span>BANKED</span><b>${this.flown ? money(230) : money(0)}</b></div>
          </div>
          ${
            this.flown
              ? `<div class="tfly"><div class="flybob"><img class="fuselage" src="assets/sprites/heli_empty.webp" alt="" />
                  <div class="cabin"><img class="rider" src="assets/sprites/${me}_seat_a.webp" alt="" /></div><i class="rotor"></i><i class="trotor"></i>
                  ${'<i class="bill"></i>'.repeat(6)}</div></div>
                 <p class="tverdict leave"><b>Banked ${money(230)}.</b> Whatever happens to the ship now, that money is yours.</p>
                 <button class="treplay" data-t="replay">↻ Again</button>`
              : `<div class="theli hoverer ready"><img src="assets/sprites/heli_empty.webp" alt="" /><i class="rotor"></i><i class="trotor"></i></div>
                 <div class="tbtns one"><button class="choice leave" data-t="fly"><i class="ico">🚁</i><b>RESIGN</b><span>Bank ${money(230)}</span></button></div>`
          }
        </div>`,
      },
      {
        kicker: 'LESSON 8 · YOUR RIVALS',
        title: 'Every manager has a habit.',
        body: [
          `Smaller tables draw your rivals at random, but how they play is not random. Each has a temperament, and each crew card in the game tells you what it is.`,
          `Since only the winning side is paid, the real skill is predicting them: knowing when the room will vibe code, when it will swing to engineering, and who will bolt for the chopper first.`,
        ],
        points: [`Their habits are printed on their cards all game.`, `On deck they cheer when they win a vote and slump when they lose.`],
        stage: () => `<div class="tscene s-rivals">
          ${rivals
            .map(
              (id, i) => `<div class="trival in" style="--c:${PROFILES[id].color};--d:${i * 0.09}s">
              <img src="${PROFILES[id].portrait}" alt="" />
              <div><b>${PROFILES[id].name}</b><em>${TEMPERAMENTS[id].title}</em><p>${TEMPERAMENTS[id].tell}</p></div>
            </div>`,
            )
            .join('')}
        </div>`,
      },
      {
        kicker: 'LESSON 9 · THE CAREER',
        title: 'Five voyages, each richer and leakier.',
        body: [
          `Each voyage pays more than the last, and each starts in worse shape: the previous crew's vibe-coded leaks are <b>already in the deck</b>, showing from the first card.`,
          `Money you bank carries over. Money you lose with a sunk ship does not. After voyage ${TUNING.voyages}, the richest manager wins.`,
        ],
        points: [`Keys: <kbd>1</kbd> Vibe · <kbd>2</kbd> Engineer · <kbd>3</kbd> Resign · <kbd>Space</kbd> next card · <kbd>M</kbd> sound.`, `That is everything. Good luck out there.`],
        stage: () => `<div class="tscene s-career">
          <div class="tvoy head"><span>VOYAGE</span><span>PAY</span><span>LEAKS ALREADY VIBE-CODED</span></div>
          ${Array.from({ length: TUNING.voyages }, (_, i) => {
            const legacy = TUNING.legacyPatches[i] ?? 0;
            return `<div class="tvoy in" style="--d:${i * 0.12}s"><b>${i + 1}</b><span class="pm">${mult(1 + TUNING.voyagePayStep * i)}</span>
              <span>${legacy ? '<span class="dc bad"></span>'.repeat(legacy) : '<em>none</em>'}</span></div>`;
          }).join('')}
        </div>`,
      },
    ];
  }

  private render(keep = false): void {
    const lessons = this.lessons();
    const l = lessons[this.step];
    const last = this.step === lessons.length - 1;
    const dots = lessons
      .map((x, i) => `<button class="tdot ${i === this.step ? 'on' : i < this.step ? 'done' : ''}" data-t="goto" data-i="${i}" title="${x.title}" aria-label="Lesson ${i + 1}"></button>`)
      .join('');
    this.el.innerHTML = `<div class="tut-card">
      <header class="tut-head">
        <span class="tut-brand"><i>📖</i>TUTORIAL</span>
        <div class="tut-progress"><i style="width:${((this.step + 1) / lessons.length) * 100}%"></i></div>
        <span class="tut-count">${this.step + 1} / ${lessons.length}</span>
        <button class="tut-x" data-t="exit" title="Back to the title [Esc]">✕</button>
      </header>
      <div class="tut-body ${keep ? '' : this.dir > 0 ? 'from-right' : 'from-left'}">
        <div class="tut-stage">${l.stage()}</div>
        <div class="tut-copy">
          <span class="tut-kicker">${l.kicker}</span>
          <h2>${l.title}</h2>
          ${l.body.map((p) => `<p>${p}</p>`).join('')}
          <ul>${l.points.map((p) => `<li>${p}</li>`).join('')}</ul>
        </div>
      </div>
      <footer class="tut-foot">
        <button class="tut-btn ghost" data-t="back" ${this.step === 0 ? 'disabled' : ''}>← Back</button>
        <div class="tut-dots">${dots}</div>
        ${
          last
            ? `<button class="tut-btn go" data-t="play">🚁 START VOYAGE <kbd>Enter</kbd></button>`
            : `<button class="tut-btn" data-t="next">Next <kbd>→</kbd></button>`
        }
      </footer>
    </div>`;
  }
}
