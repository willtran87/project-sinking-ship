import { MANAGER_IDS, SeededRng, pickCrew, type ManagerId } from '../../src/core/rules';
import { STRATEGIES, simulate } from './sim';

/** Average result for `strategy` in every seat over many random tables of `size`. */
export function tableRates(name: string, size: number, crews = 12, runs = 40) {
  const rates: Record<string, number> = {};
  let turns = 0;
  let port = 0;
  for (const seat of MANAGER_IDS) {
    let win = 0;
    for (let c = 0; c < crews; c++) {
      const crew: ManagerId[] = pickCrew(seat, size, new SeededRng(size * 1000 + c));
      const r = simulate(STRATEGIES[name], seat, runs, 2000 + c * 97, crew);
      win += r.winRate;
      turns += r.avgTurns;
      port += r.portShare;
    }
    rates[seat] = win / crews;
  }
  const n = MANAGER_IDS.length * crews;
  return { rates, avgTurns: turns / n, portShare: port / n };
}
