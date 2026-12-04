import './styles.css';
import {
  Career,
  MANAGER_IDS,
  ROOMS,
  ROOM_BY_ID,
  SeededRng,
  TUNING,
  type Choice,
  type ManagerId,
  type TurnRecord,
  type Voyage,
} from '../core/rules';
import { TEMPERAMENTS, decideRivals, isDoomed, slackOf } from '../core/rivals';
import { COACH, PROFILES, pickLine, type LineKind } from '../content/lines';
import { isMuted, sfx, toggleMute } from './sound';

type Phase = 'title' | 'choose' | 'reveal' | 'watch' | 'summary' | 'final';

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
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const names = (ids: ManagerId[], me: ManagerId): string =>
  ids.map((id) => (id === me ? 'You' : PROFILES[id].name)).join(', ').replace(/, ([^,]*)$/, ' and $1');

function loadStats(): Stats {
  try {
    return { careers: 0, wins: 0, bestK: 0, ...JSON.parse(localStorage.getItem(STATS_KEY) ?? '{}') };
  } catch {
    return { careers: 0, wins: 0, bestK: 0 };
  }
}

/** Seed from the URL (?seed=1234 or ?daily), or a fresh random one. */
function pickSeed(): { seed: number; label: string } {
  const q = new URLSearchParams(location.search);
  const given = q.get('seed');
  if (given && /^\d+$/.test(given)) return { seed: Number(given) >>> 0, label: `Seed ${given}` };
  if (q.has('daily')) {
    const d = new Date();
    const n = d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
    return { seed: n, label: `Daily voyage ${d.toISOString().slice(0, 10)}` };
  }
  return { seed: (Math.random() * 0xffffffff) >>> 0, label: '' };
}

export class App {
  private phase: Phase = 'title';
  private me: ManagerId = 'justin';
  private career!: Career;
  private v!: Voyage;
  private rng!: SeededRng;
  private rec: TurnRecord | null = null;
  private speech: Partial<Record<ManagerId, string>> = {};
  private fx: Partial<Record<ManagerId, number>> = {};
  private leftAt: { turn: number; pays: Record<ManagerId, number> } | null = null;
  private timer = 0;
  private bark = 0;
  private barkLine: { id: ManagerId; text: string } | null = null;
  private coaching = !localStorage.getItem(COACH_KEY);
  private coachShown = new Set<string>();
  private seedLabel = '';
  private stats = loadStats();
  private wonLast = false;

  constructor(private root: HTMLElement) {
    root.addEventListener('click', (e) => this.onClick(e));
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.showTitle();
  }

  // ---------------------------------------------------------------- flow

  private showTitle(): void {
    clearTimeout(this.timer);
    this.phase = 'title';
    this.rollBark();
    clearInterval(this.bark);
    this.bark = window.setInterval(() => {
      if (this.phase !== 'title') return;
      this.rollBark();
      this.render();
    }, 3600);
    this.render();
  }

  private rollBark(): void {
    const id = MANAGER_IDS[Math.floor(Math.random() * MANAGER_IDS.length)];
    this.barkLine = { id, text: pickLine(id, 'idle') };
  }

  private startCareer(me: ManagerId): void {
    clearInterval(this.bark);
    const { seed, label } = pickSeed();
    this.me = me;
    this.seedLabel = label;
    this.career = new Career(seed);
    this.rng = new SeededRng(seed ^ 0x5bd1e995);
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
    this.onNewCard();
    this.render();
  }

  /** Sounds, reactions and pay changes for the card that has just been flipped. */
  private onNewCard(): void {
    this.fx = {};
    this.speech = {};
    const v = this.v;
    if (v.current?.kind === 'burst') {
      sfx.burst();
      for (const id of v.aboard) this.fx[id] = -(v.burstLossK[id] ?? 0);
      const talkers = v.aboard.filter((id) => id !== this.me);
      if (talkers.length) this.say(talkers[Math.floor(Math.random() * talkers.length)], 'burst');
    } else {
      sfx.leak();
    }
  }

  private say(id: ManagerId, kind: LineKind): void {
    this.speech[id] = pickLine(id, kind);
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
        pays: Object.fromEntries(MANAGER_IDS.map((id) => [id, this.v.managers[id].payK])) as Record<ManagerId, number>,
      };
    } else if (paid) sfx.paid();
    else if (paid === 0) sfx.stiffed();
    else sfx.click();
    this.phase = 'reveal';
    this.render();
    this.timer = window.setTimeout(() => this.next(), 3200);
  }

  /** Resolve the card with these choices and prepare the reveal (pay floaters and reactions). */
  private applyTurn(choices: Partial<Record<ManagerId, Choice>>): void {
    const rec = this.v.resolve(choices);
    this.rec = rec;
    this.fx = {};
    this.speech = {};
    for (const id of MANAGER_IDS) {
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
    this.v.advance();
    this.rec = null;
    if (this.v.over) return this.endVoyage();
    this.onNewCard();
    const aboard = this.v.managers[this.me].status === 'aboard';
    this.phase = aboard ? 'choose' : 'watch';
    this.render();
    if (!aboard) this.timer = window.setTimeout(() => this.watchStep(), 1100);
  }

  /** The player has left: the rivals play on while they watch from the chopper. */
  private watchStep(): void {
    if (this.phase !== 'watch' || this.v.over) return;
    this.applyTurn(decideRivals(this.v, this.rng));
    this.render();
    this.timer = window.setTimeout(() => this.next(), 1500);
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
    if (v.outcome === 'sunk') sfx.sink();
    else if (v.outcome === 'port') sfx.port();
    for (const id of MANAGER_IDS) {
      if (id === this.me) continue;
      const st = v.managers[id].status;
      if (st === 'sunk') this.say(id, 'sunk');
      else if (st === 'port') this.say(id, 'port');
    }
    if (this.coaching) {
      this.coaching = false;
      localStorage.setItem(COACH_KEY, '1');
    }
    this.phase = 'summary';
    this.render();
  }

  private afterSummary(): void {
    sfx.click();
    if (!this.career.finished) return this.startVoyage();
    const total = this.career.totals[this.me];
    this.wonLast = this.career.ranking()[0] === this.me;
    this.stats.careers += 1;
    if (this.wonLast) this.stats.wins += 1;
    this.stats.bestK = Math.max(this.stats.bestK, total);
    localStorage.setItem(STATS_KEY, JSON.stringify(this.stats));
    if (this.wonLast) sfx.port();
    this.phase = 'final';
    this.render();
  }

  // ---------------------------------------------------------------- input

  private onClick(e: MouseEvent): void {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'start') this.startCareer(el.dataset.id as ManagerId);
    else if (act === 'choose') this.choose(el.dataset.c as Choice);
    else if (act === 'next') this.next();
    else if (act === 'skip') this.skipWatch();
    else if (act === 'after') this.afterSummary();
    else if (act === 'again') this.startCareer(this.me);
    else if (act === 'title') this.showTitle();
    else if (act === 'mute') {
      toggleMute();
      this.render();
    }
  }

  private onKey(e: KeyboardEvent): void {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'm') {
      toggleMute();
      return this.render();
    }
    if (this.phase === 'choose') {
      const burst = this.v.current?.kind === 'burst';
      if (k === '1' || k === 'p' || k === 's') this.choose(burst ? 'stay' : 'patch');
      else if ((k === '2' || k === 'f') && !burst) this.choose('fix');
      else if (k === '3' || k === 'l') this.choose('leave');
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
    if (this.phase === 'title') this.root.innerHTML = this.titleHtml();
    else if (this.phase === 'final') this.root.innerHTML = this.finalHtml();
    else this.root.innerHTML = this.gameHtml();
  }

  private titleHtml(): string {
    const s = this.stats;
    const chars = MANAGER_IDS.map((id) => {
      const p = PROFILES[id];
      const t = TEMPERAMENTS[id];
      const bark = this.barkLine?.id === id ? `<div class="bark">${esc(this.barkLine.text)}</div>` : '';
      return `<button class="char" data-act="start" data-id="${id}" style="--c:${p.color}">
        ${bark}
        <img src="${p.portrait}" alt="" />
        <b>${p.name}</b><em>${t.title}</em>
        <span class="tell"><i>As a rival:</i> ${esc(t.tell)}</span>
        <span class="pitch"><i>Play as ${p.name}:</i> ${esc(p.pitch)}</span>
      </button>`;
    }).join('');
    const record = s.careers
      ? `Careers ${s.careers} · Wins ${s.wins} · Best ${money(s.bestK)}`
      : 'Five voyages, about ten minutes.';
    return `<div class="title">
      <div class="title-panel">
        <h1>S.S. SYNERGY</h1>
        <h2>Last One Down</h2>
        <p class="tagline">The ship is leaking. AI patches pay now. Real fixes last. Get rich, then get off.</p>
        <ol class="rules">
          <li>Each turn a leak appears. Everyone secretly votes <b class="c-patch">Patch</b>, <b class="c-fix">Fix</b> or <b class="c-leave">Leave</b>.</li>
          <li>The majority decides, and <b>only the winning side is paid</b>. Patch pays double, but the leak goes back in the deck.</li>
          <li>A patched leak that comes back <b class="c-patch">bursts</b>. Three bursts sink the ship, and everyone aboard loses the lot.</li>
          <li><b class="c-leave">Leave</b> to bank your pay. Richest manager after five voyages wins.</li>
        </ol>
        <div class="pick">Pick your manager</div>
        <div class="chars">${chars}</div>
        <div class="title-foot">${record} · <a href="?daily">Daily voyage</a> · <button class="link" data-act="mute">${isMuted() ? 'Sound off' : 'Sound on'} [M]</button></div>
      </div>
    </div>`;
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
        text: `DOOMED: ${v.patchedInDeck} patched ${v.patchedInDeck === 1 ? 'leak' : 'leaks'} in the deck, ${v.hull} hull left. She will sink. Get paid, then get out.`,
      };
    }
    if (slack === 1) return { cls: 'tight', text: 'One more patch dooms the ship.' };
    return { cls: '', text: `The ship can take ${slack - 1} more ${slack - 1 === 1 ? 'patch' : 'patches'} before the next one dooms her.` };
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
    return `<div class="coach">${COACH[key as keyof typeof COACH]}</div>`;
  }
  private lastCoach = '';

  private gameHtml(): string {
    const v = this.v;
    const meState = v.managers[this.me];
    const hint = this.hintLine();
    const hull = Array.from({ length: TUNING.maxHull }, (_, i) => `<span class="pip ${i < v.hull ? 'on' : ''}"></span>`).join('');
    const bad = v.patchedInDeck;
    const deckCards =
      Array.from({ length: bad }, () => '<span class="dc bad"></span>').join('') +
      Array.from({ length: v.drawPile.length - bad }, () => '<span class="dc"></span>').join('');
    const odds = v.burstOdds;

    const rooms = ROOMS.map((r) => {
      const st = v.rooms[r.id];
      const now = (v.current?.roomId ?? this.rec?.roomId) === r.id;
      const tag =
        st === 'leaking' ? 'LEAK!' : st === 'patched' ? 'AI PATCH' : st === 'fixed' ? 'FIXED' : st === 'flooded' ? 'FLOODED' : '';
      return `<div class="room s-${st} ${now ? 'now' : ''}" style="background-image:url(assets/rooms/${r.id}.jpg)">
        <div class="water"></div><div class="tape"></div>
        <span class="rname">${r.name}</span>${tag ? `<span class="rtag">${tag}</span>` : ''}
      </div>`;
    }).join('');

    const gone = MANAGER_IDS.filter((id) => v.managers[id].status === 'left')
      .map((id) => `<img class="seat" src="${PROFILES[id].portrait}" style="--c:${PROFILES[id].color}" alt="${PROFILES[id].name}" />`)
      .join('');

    const crew = MANAGER_IDS.map((id) => this.managerHtml(id)).join('');

    return `<div class="game">
      <header class="top">
        <div class="pill">VOYAGE ${v.number}/${TUNING.voyages}</div>
        <div class="pill dim">PAY ×${v.hazardMult.toFixed(2).replace(/\.?0+$/, '')}</div>
        <div class="hull">HULL ${hull}</div>
        <div class="deck" title="Cards left in the deck. Amber cards are patched leaks that will burst.">DECK ${deckCards || '<i>empty</i>'}
          <b>${v.drawPile.length ? `${bad} of ${v.drawPile.length} will burst · next flip ${pct(odds)}` : v.over ? '' : 'last card'}</b></div>
        <span class="grow"></span>
        ${this.seedLabel ? `<div class="pill dim">${esc(this.seedLabel)}</div>` : ''}
        <button class="icon" data-act="mute" title="Sound [M]">${isMuted() ? '🔇' : '🔊'}</button>
      </header>
      <div class="read ${hint.cls}">${hint.text}</div>
      <main class="board">
        <section class="ship">
          <div class="helipad"><img class="chopper" src="assets/sprites/helicopter.png" alt="" /><span>HELIPAD</span>${gone}</div>
          <div class="rooms">${rooms}</div>
        </section>
        <aside class="crew">${crew}</aside>
      </main>
      <footer class="prompt">${this.promptHtml(meState.payK)}</footer>
      ${this.phase === 'summary' ? this.summaryHtml() : ''}
    </div>`;
  }

  private managerHtml(id: ManagerId): string {
    const v = this.v;
    const m = v.managers[id];
    const p = PROFILES[id];
    const mine = id === this.me;
    const vote = this.rec?.choices[id];
    const statusBadge =
      m.status === 'left' ? 'LEFT' : m.status === 'sunk' ? 'SUNK' : m.status === 'port' ? 'PORT' : '';
    const badge = vote
      ? `<div class="mvote v-${vote}" style="animation-delay:${MANAGER_IDS.indexOf(id) * 0.16}s">${vote.toUpperCase()}</div>`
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
    return `<div class="mgr st-${m.status} ${mine ? 'me' : ''}" style="--c:${p.color}">
      <img src="${p.portrait}" alt="" />
      <div class="minfo">
        <div class="mname">${p.name} <em>${mine ? 'YOU' : TEMPERAMENTS[id].title}</em></div>
        ${mine ? '' : `<div class="mtell">${esc(TEMPERAMENTS[id].tell)}</div>`}
        <div class="mpay">${m.status === 'aboard' ? `<b>${money(m.payK)}</b> at risk` : `<b>${money(m.bankedK)}</b> this voyage`} · ${money(total)} banked</div>
      </div>
      ${badge}${fx}${say}
    </div>`;
  }

  private promptHtml(myPay: number): string {
    const v = this.v;
    if (this.phase === 'summary') return '';
    if (this.rec) return this.revealHtml(this.rec);
    const room = v.current ? ROOM_BY_ID[v.current.roomId].name : '';
    if (this.phase === 'watch') {
      return `<div class="ptext"><h3>You are on the chopper with ${money(v.managers[this.me].bankedK)}.</h3>
        <p>${v.current?.kind === 'burst' ? `The ${room} patch has burst.` : `A leak in the ${room}.`} Watching the rest of the voyage…</p></div>
        <div class="choices"><button class="choice go" data-act="skip"><kbd>Space</kbd><b>SKIP</b><span>Jump to the result</span></button></div>`;
    }
    const pv = v.preview(this.me);
    const alone = v.aboard.length === 1;
    const leave = `<button class="choice leave" data-act="choose" data-c="leave"><kbd>3</kbd><b>LEAVE</b>
      <span>Bank ${money(myPay)}</span><small>Board the chopper. You are done for this voyage.</small></button>`;
    if (v.current?.kind === 'burst') {
      const lost = v.burstLossK[this.me] ?? 0;
      return `<div class="ptext burst"><h3>PATCH BURST: the ${room} floods</h3>
        <p>Hull ${v.hull}/${TUNING.maxHull}. Everyone aboard lost ${pct(TUNING.burstLossShare)} of their pay${lost ? ` (you ${money(-lost)})` : ''}. Pay is now ×${v.hazardMult.toFixed(2).replace(/\.?0+$/, '')}.</p>
        ${this.coachLine()}</div>
        <div class="choices"><button class="choice stay" data-act="choose" data-c="stay"><kbd>1</kbd><b>STAY</b>
          <span>Keep earning</span><small>Next flip: ${pct(v.burstOdds)} chance of another burst</small></button>${leave}</div>`;
    }
    const rule = alone
      ? 'You are the only one left aboard: your vote decides.'
      : 'Vote in secret. The majority decides and only the winning side is paid. A tie goes to the fix.';
    return `<div class="ptext"><h3>LEAK in the ${room}</h3><p>${rule}</p>${this.coachLine()}</div>
      <div class="choices">
        <button class="choice patch" data-act="choose" data-c="patch"><kbd>1</kbd><b>PATCH</b>
          <span>+${money(pv.patchK)} if Patch wins</span><small>The leak goes back in the deck (next flip ${pct(v.oddsIfCurrent('patched'))} burst)</small></button>
        <button class="choice fix" data-act="choose" data-c="fix"><kbd>2</kbd><b>FIX</b>
          <span>+${money(pv.fixK)} if Fix wins</span><small>The leak is gone for good (next flip ${pct(v.oddsIfCurrent('fixed'))} burst)</small></button>
        ${leave}
      </div>`;
  }

  private revealHtml(rec: TurnRecord): string {
    const room = ROOM_BY_ID[rec.roomId].name;
    const voters = MANAGER_IDS.filter((id) => rec.choices[id]);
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
      head = `PATCHED ${patch.length}–${fix.length}`;
      body = `${names(patch, this.me)} +${pay(patch)}. The ${room} leak goes back in the deck.`;
      if (fix.length) body += ` ${names(fix, this.me)} ${fix.length === 1 && fix[0] !== this.me ? 'gets' : 'get'} nothing.`;
    } else if (rec.result === 'fixed') {
      cls = 'fix';
      head = fix.length === patch.length ? `TIED ${fix.length}–${patch.length}: FIXED` : `FIXED ${fix.length}–${patch.length}`;
      body = `${names(fix, this.me)} +${pay(fix)}. The ${room} is fixed for good.`;
      if (patch.length) body += ` ${names(patch, this.me)} ${patch.length === 1 && patch[0] !== this.me ? 'gets' : 'get'} nothing.`;
    } else {
      head = 'Everyone left';
      body = `The ${room} is left to flood.`;
    }
    if (rec.leavers.length) {
      body += ` ${names(rec.leavers, this.me)} ${rec.leavers.length === 1 && rec.leavers[0] !== this.me ? 'boards' : 'board'} the chopper.`;
    }
    const watching = this.phase === 'watch';
    return `<div class="ptext result ${cls}"><h3>${head}</h3><p>${body}</p></div>
      <div class="choices"><button class="choice go" data-act="${watching ? 'skip' : 'next'}"><kbd>Space</kbd>
        <b>${watching ? 'SKIP' : 'NEXT'}</b><span>${watching ? 'Jump to the result' : 'Flip the next card'}</span></button></div>`;
  }

  /** What happened to the managers who stayed after the player left. */
  private missedLine(): string {
    const v = this.v;
    if (!this.leftAt) return '';
    const later = MANAGER_IDS.filter((id) => id !== this.me && (v.managers[id].leftOnTurn ?? 99) > this.leftAt!.turn);
    if (!later.length) return 'Nobody stayed longer than you.';
    const drowned = later.filter((id) => v.managers[id].status === 'sunk');
    if (drowned.length) {
      return `${v.turn - this.leftAt.turn} ${v.turn - this.leftAt.turn === 1 ? 'flip' : 'flips'} after you left, the ship sank. ${names(drowned, this.me)} lost everything. Good call.`;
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
      ? `After you left, ${PROFILES[best].name} earned another ${money(gain)}. That was on the table.`
      : 'Nobody earned a cent more after you left. Perfect timing.';
  }

  private summaryHtml(): string {
    const v = this.v;
    const m = v.managers[this.me];
    const last = v.log[v.log.length - 1];
    let head = '';
    let sub = '';
    let cls = '';
    if (m.status === 'sunk') {
      cls = 'bad';
      head = 'You went down with the ship';
      sub = `The ${ROOM_BY_ID[last.roomId].name} patch burst and that was the last of the hull. ${money(m.payK)} lost.`;
    } else if (m.status === 'port') {
      cls = 'good';
      head = `Made port with ${money(m.bankedK)}`;
      sub = 'Every leak dealt with. The ship somehow survives another voyage.';
    } else {
      cls = v.outcome === 'sunk' ? 'good' : '';
      head = `You got out with ${money(m.bankedK)}`;
      sub = v.outcome === 'sunk' ? 'The ship went down behind you.' : v.outcome === 'port' ? 'The ship made port without you.' : 'Everyone abandoned ship.';
    }
    const rank = this.career.ranking();
    const rows = rank
      .map((id, i) => {
        const s = v.managers[id];
        const res =
          s.status === 'sunk'
            ? `<span class="neg">SUNK · lost ${money(s.payK)}</span>`
            : `<span class="pos">+${money(s.bankedK)}</span> <i>${s.status === 'port' ? 'made port' : `left on flip ${s.leftOnTurn}`}</i>`;
        const say = this.speech[id] ? `<q>${esc(this.speech[id]!)}</q>` : '';
        return `<tr class="${id === this.me ? 'me' : ''}"><td>${i + 1}</td><td><img src="${PROFILES[id].portrait}" alt="" /> ${id === this.me ? 'You' : PROFILES[id].name} ${say}</td>
          <td>${res}</td><td><b>${money(this.career.totals[id])}</b></td></tr>`;
      })
      .join('');
    const done = this.career.finished;
    return `<div class="modal"><div class="sheet ${cls}">
      <div class="kicker">VOYAGE ${v.number} OF ${TUNING.voyages} · ${v.outcome === 'sunk' ? 'SUNK' : v.outcome === 'port' ? 'MADE PORT' : 'ABANDONED'}</div>
      <h2>${head}</h2><p>${sub}</p>
      ${this.leftAt ? `<p class="missed">${this.missedLine()}</p>` : ''}
      <table><thead><tr><th></th><th>Manager</th><th>This voyage</th><th>Career</th></tr></thead><tbody>${rows}</tbody></table>
      <button class="choice go wide" data-act="after"><kbd>Space</kbd><b>${done ? 'FINAL RESULT' : `VOYAGE ${v.number + 1}`}</b>
        <span>${done ? 'See who is richest' : `Pay ×${1 + TUNING.voyagePayStep * v.number}, ${TUNING.legacyPatches[v.number] === 1 ? '1 leak' : `${TUNING.legacyPatches[v.number] ?? 0} leaks`} already patched`}</span></button>
    </div></div>`;
  }

  private finalHtml(): string {
    const rank = this.career.ranking();
    const place = rank.indexOf(this.me) + 1;
    const total = this.career.totals[this.me];
    const won = this.wonLast;
    const ord = ['1st', '2nd', '3rd', '4th'][place - 1];
    const rows = rank
      .map(
        (id, i) => `<tr class="${id === this.me ? 'me' : ''}"><td>${i + 1}</td><td><img src="${PROFILES[id].portrait}" alt="" /> ${id === this.me ? 'You' : PROFILES[id].name}</td>
          <td><b>${money(this.career.totals[id])}</b></td>
          <td>${this.career.history.map((h) => (h.bankedK[id] ? money(h.bankedK[id]) : '<span class="neg">0</span>')).join(' · ')}</td></tr>`,
      )
      .join('');
    return `<div class="final" style="background-image:url(assets/world/end_${won ? 'win' : 'lose'}_${this.me}.png)">
      <div class="sheet ${won ? 'good' : 'bad'}">
        <div class="kicker">CAREER OVER · ${ord} OF 4</div>
        <h2>${won ? `Richest off the ship: ${money(total)}` : `${PROFILES[rank[0]].name} out-earned you`}</h2>
        <p>${won ? 'Total Compensation secured. The ship is somebody else’s problem now.' : `You banked ${money(total)}. ${PROFILES[rank[0]].name} banked ${money(this.career.totals[rank[0]])}.`}</p>
        <table><thead><tr><th></th><th>Manager</th><th>Career</th><th>By voyage</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="record">Careers ${this.stats.careers} · Wins ${this.stats.wins} · Best ${money(this.stats.bestK)}</p>
        <div class="row">
          <button class="choice go" data-act="again"><kbd>Space</kbd><b>PLAY AGAIN</b><span>Same manager, new voyages</span></button>
          <button class="choice leave" data-act="title"><b>CHANGE MANAGER</b><span>Back to the title</span></button>
        </div>
      </div>
    </div>`;
  }
}
