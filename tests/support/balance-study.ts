/**
 * The balance study: everything docs/balance-notes.md reports, reproducibly, with 95% confidence
 * intervals and independent seed sets.
 *
 *   npx vite-node tests/support/balance-study.ts                # 3 seed sets, prints tables
 *   SETS=1 npx vite-node tests/support/balance-study.ts         # one seed set (quicker)
 *   JSON=1 npx vite-node tests/support/balance-study.ts         # also print the raw counts as JSON
 *
 * It measures, for each seed set:
 *  - Win rates of scripted players (like Travis, always engineer, always vibe code) in every seat, at
 *    4, 6 and 8 players, against computer rivals (rivals drawn at random at the smaller tables).
 *  - All-computer careers at 8: who wins, how often Vibe wins a vote, how often she sinks, voyage length.
 *  - The shape of a voyage, turn by turn: how often Vibe wins, how often the vote is close (decided by
 *    one) or unanimous, and how often the ship is "locked" (vibe coding the leak showing would doom her).
 *
 * Only the game's public API is used (rules, rivals, the scripted strategies), so the same script can
 * be run against an older commit to compare rule sets on identical seeds.
 */
import { Career, MANAGER_IDS, SeededRng, Voyage, pickCrew, type Choice, type ManagerId } from '../../src/core/rules';
import { decideRival, decideRivals, isDoomed, slackOf } from '../../src/core/rivals';
import { STRATEGIES, simulate } from './sim';

/** Settings from the environment (the project has no Node types, so read it loosely). */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEED_SETS = [10_000, 40_000, 70_000].slice(0, Number(env.SETS ?? 3));
const CAREERS = Number(env.CAREERS ?? 400); // per seat, per strategy, per table size
const AI_CAREERS = Number(env.AI_CAREERS ?? 2000);
const VOYAGES = Number(env.VOYAGES ?? 4000); // for the turn-by-turn shape

/**
 * Hull points the leak now showing would take if vibe coded: its size once vibe coded where the rules
 * can grow it, else its size, else 1 (before leak sizes existed).
 */
const damage = (v: Voyage, room: string): number => {
  const grown = (v as unknown as { damageIfVibed?: number }).damageIfVibed;
  if (typeof grown === 'number') return grown;
  const d = (v as unknown as { damageOf?: (r: string) => number }).damageOf;
  return d ? d.call(v, room) : 1;
};

/** A count of successes out of trials, with its share and 95% Wilson interval. */
interface Rate {
  k: number;
  n: number;
}
const ci = ({ k, n }: Rate): [number, number, number] => {
  if (!n) return [0, 0, 0];
  const p = k / n;
  const z = 1.96;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [p, Math.max(0, c - h), Math.min(1, c + h)];
};
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const show = (r: Rate) => {
  const [p, lo, hi] = ci(r);
  return `${pct(p)} [${pct(lo)}–${pct(hi)}]`;
};
const add = (a: Rate, b: Rate): Rate => ({ k: a.k + b.k, n: a.n + b.n });

/** Win counts for one strategy in one seat at one table size. */
function seatWins(strategy: string, seat: ManagerId, size: number, base: number): Rate {
  if (size === 8) {
    const r = simulate(STRATEGIES[strategy], seat, CAREERS, base);
    return { k: Math.round(r.winRate * CAREERS), n: CAREERS };
  }
  // Smaller tables: a fresh random crew every 20 careers.
  let k = 0;
  let n = 0;
  for (let c = 0; c * 20 < CAREERS; c++) {
    const crew = pickCrew(seat, size, new SeededRng(base + size * 1000 + c));
    const runs = Math.min(20, CAREERS - c * 20);
    const r = simulate(STRATEGIES[strategy], seat, runs, base + c * 97, crew);
    k += Math.round(r.winRate * runs);
    n += runs;
  }
  return { k, n };
}

function allComputer(base: number) {
  const wins: Record<string, Rate> = Object.fromEntries(MANAGER_IDS.map((id) => [id, { k: 0, n: 0 }]));
  const vibe: Rate = { k: 0, n: 0 };
  const sunk: Rate = { k: 0, n: 0 };
  let flips = 0;
  let bursts = 0;
  for (let i = 0; i < AI_CAREERS; i++) {
    const career = new Career(base + i * 31);
    const rng = new SeededRng(base * 3 + i);
    for (let n = 0; n < 5; n++) {
      const v = career.nextVoyage();
      while (!v.over) {
        const rec = v.play(decideRivals(v, rng));
        if (rec.kind === 'leak' && rec.result !== 'unresolved') {
          vibe.n++;
          if (rec.result === 'patched') vibe.k++;
        }
      }
      sunk.n++;
      if (v.outcome === 'sunk') sunk.k++;
      flips += v.turn;
      bursts += v.bursts;
      career.record(v);
    }
    const best = career.ranking()[0];
    for (const id of MANAGER_IDS) {
      wins[id].n++;
      if (id === best) wins[id].k++;
    }
  }
  return { wins, vibe, sunk, flips: flips / sunk.n, bursts: bursts / sunk.n };
}

/** Turn by turn, at one table size: the player's seat is played like Travis, every other seat by its rival. */
function shape(size: number, base: number) {
  const blank = () => ({ vibe: { k: 0, n: 0 }, close: { k: 0, n: 0 }, unanimous: { k: 0, n: 0 }, locked: { k: 0, n: 0 } });
  const early = blank();
  const late = blank();
  const turn1Fix = { k: 0, n: 0 }; // would an Engineer vote on turn 1 have been on the paid side?
  for (let i = 0; i < VOYAGES; i++) {
    const rng = new SeededRng(base + i * 13);
    const me = MANAGER_IDS[i % 8];
    const crew = pickCrew(me, size, rng);
    const v = new Voyage(base * 2 + i * 17, 1 + (i % 5), crew);
    while (!v.over) {
      const leak = v.current?.kind === 'leak';
      const locked = isDoomed(v) || (v.current ? slackOf(v) - damage(v, v.current.roomId) <= 0 : false);
      const rivals = decideRivals(v, rng, me);
      if (leak && v.turn === 1) {
        const votes = Object.values(rivals);
        const p = votes.filter((c) => c === 'patch').length;
        const f = votes.filter((c) => c === 'fix').length;
        turn1Fix.n++;
        if (f + 1 >= p) turn1Fix.k++;
      }
      const mine: Choice = v.managers[me].status === 'aboard' ? decideRival(v, me, rng, 'travis') : 'stay';
      const rec = v.play({ ...rivals, [me]: mine });
      if (!leak || rec.result === 'unresolved') continue;
      const votes = Object.values(rec.choices);
      const p = votes.filter((c) => c === 'patch').length;
      const f = votes.filter((c) => c === 'fix').length;
      const s = rec.turn <= 2 ? early : late;
      s.vibe.n++;
      s.close.n++;
      s.unanimous.n++;
      s.locked.n++;
      if (rec.result === 'patched') s.vibe.k++;
      if (Math.abs(p - f) <= 1) s.close.k++;
      if (Math.min(p, f) === 0) s.unanimous.k++;
      if (locked) s.locked.k++;
    }
  }
  return { early, late, turn1Fix };
}

type Study = ReturnType<typeof runSet>;
function runSet(base: number) {
  const seats: Record<string, Record<number, Record<string, Rate>>> = {};
  for (const strategy of ['likeTravis', 'alwaysFix', 'alwaysPatch']) {
    seats[strategy] = {};
    for (const size of [4, 6, 8]) {
      seats[strategy][size] = {};
      for (const seat of MANAGER_IDS) seats[strategy][size][seat] = seatWins(strategy, seat, size, base);
    }
  }
  return { base, seats, ai: allComputer(base), shape8: shape(8, base), shape4: shape(4, base) };
}

const started = Date.now();
const sets: Study[] = SEED_SETS.map((b) => {
  const s = runSet(b);
  console.error(`seed set ${b} done (${Math.round((Date.now() - started) / 1000)}s)`);
  return s;
});

// ---- Report ----
const line = (label: string, cells: string[]) => console.log(`| ${label} | ${cells.join(' | ')} |`);
console.log(`\nSeed sets: ${SEED_SETS.join(', ')} · ${CAREERS} careers per seat per strategy per table · ${AI_CAREERS} all-computer careers · ${VOYAGES} voyages per shape\n`);

console.log('Win rates, every seat pooled (mean [95% CI]), and the range of per-seat rates across seed sets\n');
line('Strategy · table', ['pooled', 'worst seat', 'best seat', 'seed sets (pooled)']);
line('---', ['---', '---', '---', '---']);
for (const strategy of ['likeTravis', 'alwaysFix', 'alwaysPatch']) {
  for (const size of [4, 6, 8]) {
    const perSeat = MANAGER_IDS.map((id) => sets.map((s) => s.seats[strategy][size][id]).reduce(add));
    const pooled = perSeat.reduce(add);
    const rates = perSeat.map((r) => ci(r)[0]);
    const worst = perSeat[rates.indexOf(Math.min(...rates))];
    const best = perSeat[rates.indexOf(Math.max(...rates))];
    const bySet = sets.map((s) => pct(ci(MANAGER_IDS.map((id) => s.seats[strategy][size][id]).reduce(add))[0])).join(', ');
    line(`${strategy} · ${size}p (fair ${pct(1 / size)})`, [show(pooled), show(worst), show(best), bySet]);
  }
}

console.log('\nAll-computer careers at 8 players\n');
const ai = (f: (s: Study) => Rate) => sets.map(f).reduce(add);
line('Measure', ['pooled [95% CI]', 'seed sets']);
line('---', ['---', '---']);
line('Vote won by Vibe', [show(ai((s) => s.ai.vibe)), sets.map((s) => pct(ci(s.ai.vibe)[0])).join(', ')]);
line('Voyage sinks', [show(ai((s) => s.ai.sunk)), sets.map((s) => pct(ci(s.ai.sunk)[0])).join(', ')]);
line('Flips a voyage', [(sets.reduce((a, s) => a + s.ai.flips, 0) / sets.length).toFixed(1), sets.map((s) => s.ai.flips.toFixed(1)).join(', ')]);
line('Bursts a voyage', [(sets.reduce((a, s) => a + s.ai.bursts, 0) / sets.length).toFixed(1), sets.map((s) => s.ai.bursts.toFixed(1)).join(', ')]);
for (const id of MANAGER_IDS) line(`${id} wins`, [show(ai((s) => s.ai.wins[id])), sets.map((s) => pct(ci(s.ai.wins[id])[0])).join(', ')]);

for (const [label, key] of [['8 players', 'shape8'], ['4 players', 'shape4']] as const) {
  console.log(`\nThe shape of a voyage, ${label} (leak votes; one seat played like Travis)\n`);
  line('Measure', ['turns 1–2', 'turns 3+']);
  line('---', ['---', '---']);
  for (const m of ['vibe', 'close', 'unanimous', 'locked'] as const) {
    line(m, [show(sets.map((s) => s[key].early[m]).reduce(add)), show(sets.map((s) => s[key].late[m]).reduce(add))]);
  }
  line('turn 1: an Engineer vote is paid', [show(sets.map((s) => s[key].turn1Fix).reduce(add)), '']);
}

if (env.JSON) console.log(JSON.stringify(sets));
console.error(`done in ${Math.round((Date.now() - started) / 1000)}s`);
