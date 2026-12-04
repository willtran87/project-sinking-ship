/** Prints the balance table. Run with: npx vite-node tests/support/report.ts */
import { MANAGER_IDS } from '../../src/core/rules';
import { STRATEGIES, simulate } from './sim';

const RUNS = 1500;
const pct = (x: number) => `${Math.round(x * 100)}%`.padStart(4);

console.log('strategy      seat     win   me$K  best rival$K  drown  port  turns  bursts');
for (const [name, strat] of Object.entries(STRATEGIES)) {
  for (const seat of MANAGER_IDS) {
    const r = simulate(strat, seat, RUNS);
    console.log(
      `${name.padEnd(13)} ${seat.padEnd(8)} ${pct(r.winRate)} ${String(r.avgTotalK).padStart(6)} ${String(
        r.avgRivalBestK,
      ).padStart(13)}   ${pct(r.drownedShare)}  ${pct(r.portShare)}  ${r.avgTurns.toFixed(1).padStart(5)}  ${r.avgBursts.toFixed(1)}`,
    );
  }
}
