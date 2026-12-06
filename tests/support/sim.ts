import { Career, SeededRng, type Choice, type ManagerId, type Voyage } from '../../src/core/rules';
import { dangerOf, decideRival, decideRivals, isDoomed, slackOf } from '../../src/core/rivals';

/** A scripted stand-in for the human player. */
export type Strategy = (v: Voyage, id: ManagerId, rng: SeededRng) => Choice;

const stayOr = (v: Voyage, c: Choice): Choice => (v.current?.kind === 'burst' ? 'stay' : c);
const nextOdds = (v: Voyage) => (v.current?.kind === 'leak' ? v.oddsIfCurrent('patched') : v.burstOdds);
/** Leave once holding pay and the weighted danger passes `limit`. */
const bailAt = (v: Voyage, id: ManagerId, limit: number) => v.managers[id].payK > 0 && dangerOf(v, nextOdds(v)) > limit;

export const STRATEGIES: Record<string, Strategy> = {
  /** Vote patch every turn and never get off. */
  alwaysPatch: (v) => stayOr(v, 'patch'),
  /** Vote fix every turn and never get off. */
  alwaysFix: (v) => stayOr(v, 'fix'),
  /** Vote patch, and leave at the first hint of danger. */
  patchAndBail: (v, id) => (bailAt(v, id, 0.12) ? 'leave' : stayOr(v, 'patch')),
  /** Vote patch always; get off only when the hull is on its last point and a burst is possible. */
  patchLastHull: (v, id) => (v.managers[id].payK > 0 && v.hull <= 1 && nextOdds(v) > 0 ? 'leave' : stayOr(v, 'patch')),
  /** Vote fix always; get off when it is dangerous. */
  fixAndBail: (v, id) => (bailAt(v, id, 0.4) ? 'leave' : stayOr(v, 'fix')),
  /** Vote with the likely majority: patch while calm, fix once it is dangerous; leave when it is worse. */
  readTheRoom: (v, id) => {
    if (bailAt(v, id, 0.45)) return 'leave';
    return stayOr(v, !isDoomed(v) && slackOf(v) <= 1 ? 'fix' : 'patch');
  },
  /** As readTheRoom, but doom the ship for the patch money whenever its own vote would decide it. */
  opportunist: (v, id) => {
    if (bailAt(v, id, 0.3)) return 'leave';
    if (v.current?.kind === 'burst') return 'stay';
    if (isDoomed(v) || slackOf(v) > 1) return 'patch';
    return v.aboard.length <= 3 ? 'patch' : 'fix';
  },
  /** Play any seat the way the Steady Hand (Travis) does. */
  likeTravis: (v, id, rng) => decideRival(v, id, rng, 'travis'),
  /** Play the seat exactly as the computer would. */
  asRival: (v, id, rng) => decideRival(v, id, rng),
};

export interface SimResult {
  winRate: number;
  avgTotalK: number;
  avgRivalBestK: number;
  /** Share of voyages in which this seat went down with the ship. */
  drownedShare: number;
  /** Share of voyages that reached port with anyone aboard. */
  portShare: number;
  avgTurns: number;
  avgBursts: number;
}

/**
 * Play `runs` full careers with `strategy` in `seat` and computer rivals in the other seven seats
 * (or in the rest of `crew`, if a smaller one is named).
 */
export function simulate(strategy: Strategy, seat: ManagerId, runs: number, seedBase = 1000, crew?: ManagerId[]): SimResult {
  let wins = 0;
  let total = 0;
  let rivalBest = 0;
  let drowned = 0;
  let port = 0;
  let voyages = 0;
  let turns = 0;
  let bursts = 0;
  for (let i = 0; i < runs; i++) {
    const career = new Career(seedBase + i * 31, crew);
    const rng = new SeededRng(seedBase * 7 + i);
    for (let n = 0; n < 5; n++) {
      const v = career.nextVoyage();
      while (!v.over) {
        // A seat played exactly as the computer would joins the rivals, so table effects (Brian's hype) apply to it too.
        const asComputer = strategy === STRATEGIES.asRival;
        const choices = decideRivals(v, rng, asComputer ? undefined : seat);
        if (!asComputer && v.managers[seat].status === 'aboard') {
          const c = strategy(v, seat, rng);
          // Wanting off with no chopper to board: vote the way the Steady Hand would instead.
          choices[seat] = v.legalChoices().includes(c) ? c : decideRival(v, seat, rng, 'travis');
        }
        v.play(choices);
      }
      career.record(v);
      voyages += 1;
      turns += v.turn;
      bursts += v.bursts;
      if (v.managers[seat].status === 'sunk') drowned += 1;
      if (v.outcome === 'port') port += 1;
    }
    const best = Math.max(...career.crew.filter((id) => id !== seat).map((id) => career.totals[id]));
    if (career.totals[seat] > best) wins += 1;
    total += career.totals[seat];
    rivalBest += best;
  }
  return {
    winRate: wins / runs,
    avgTotalK: Math.round(total / runs),
    avgRivalBestK: Math.round(rivalBest / runs),
    drownedShare: drowned / voyages,
    portShare: port / voyages,
    avgTurns: turns / voyages,
    avgBursts: bursts / voyages,
  };
}
