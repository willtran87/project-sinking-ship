import { describe, expect, it } from 'vitest';
import { Career, MANAGER_IDS, SeededRng, TUNING } from '../src/core/rules';
import { decideRivals } from '../src/core/rivals';
import { STRATEGIES, simulate } from './support/sim';
import { tableRates } from './support/crews';

/**
 * Monte Carlo guard rails. Each scripted player takes one seat against the seven computer rivals for
 * many five-voyage careers. A "fair share" win rate is one in eight, 12.5%.
 * Print the full table with: npx vite-node tests/support/report.ts
 */
const RUNS = 400;
const perSeat = (name: string) => MANAGER_IDS.map((seat) => simulate(STRATEGIES[name], seat, RUNS));

describe('balance', () => {
  it('punishes pure greed: always patching never wins', () => {
    for (const r of perSeat('alwaysPatch')) expect(r.winRate).toBeLessThan(0.05);
    for (const r of perSeat('patchLastHull')) expect(r.winRate).toBeLessThan(0.15);
  });

  it('does not let always fixing win more than about a fair share', () => {
    // Engineering every leak is meant to be viable at 8 (the first vibe code grows the leak), so the
    // guard is on its average across seats; a runaway seat is still caught at twice a fair share.
    const rates = perSeat('alwaysFix').map((r) => r.winRate);
    expect(rates.reduce((a, b) => a + b, 0) / rates.length).toBeLessThan(0.125 * 1.3);
    expect(Math.max(...rates)).toBeLessThan(0.125 * 2);
  });

  it('rewards a player who reads the room like the best rival does', () => {
    const rates = perSeat('likeTravis').map((r) => r.winRate);
    // Beats a fair share (12.5%) in every seat, by a margin.
    expect(Math.min(...rates)).toBeGreaterThan(0.135);
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean(rates)).toBeGreaterThan(mean(perSeat('alwaysFix').map((r) => r.winRate)) + 0.05);
  });

  it('keeps voyages short and the ship in real danger', () => {
    const r = simulate(STRATEGIES.asRival, 'justin', RUNS);
    expect(r.avgTurns).toBeGreaterThan(7);
    expect(r.avgTurns).toBeLessThan(13);
    expect(r.avgBursts).toBeGreaterThan(1.2);
    const greedy = perSeat('alwaysPatch');
    expect(greedy.reduce((s, g) => s + g.drownedShare, 0) / greedy.length).toBeGreaterThan(0.06);
  });

  it('sinks the ship now and then, and lets Vibe win its share of votes', () => {
    // All-computer careers: how often a vote goes to Vibe and how often the ship goes down.
    let votes = 0;
    let vibe = 0;
    let voyages = 0;
    let sunk = 0;
    for (let i = 0; i < RUNS; i++) {
      const career = new Career(3000 + i * 37);
      const rng = new SeededRng(5000 + i);
      for (let n = 0; n < TUNING.voyages; n++) {
        const v = career.nextVoyage();
        while (!v.over) {
          const rec = v.play(decideRivals(v, rng));
          if (rec.kind === 'leak' && rec.result !== 'unresolved') {
            votes++;
            if (rec.result === 'patched') vibe++;
          }
        }
        voyages++;
        if (v.outcome === 'sunk') sunk++;
        career.record(v);
      }
    }
    expect(vibe / votes).toBeGreaterThan(0.18);
    expect(sunk / voyages).toBeGreaterThan(0.12);
    expect(sunk / voyages).toBeLessThan(0.35);
  });

  it('lets the long shots win now and then', () => {
    for (const id of ['brian', 'michael', 'jj'] as const) {
      expect(simulate(STRATEGIES.asRival, id, RUNS).winRate).toBeGreaterThan(0.02);
    }
  });
});

describe('balance at smaller tables', () => {
  for (const size of [4, 6]) {
    it(`holds at ${size} players (you plus random rivals)`, () => {
      const fair = 1 / size;
      const rates = (name: string) => Object.values(tableRates(name, size, 8, 30).rates);
      expect(Math.max(...rates('alwaysPatch'))).toBeLessThan(0.05);
      // Always engineering: about a fair share on average, no runaway seat (see the 8-player guard).
      const fix = rates('alwaysFix');
      expect(fix.reduce((a, b) => a + b, 0) / fix.length).toBeLessThan(fair * 1.3);
      expect(Math.max(...fix)).toBeLessThan(fair * 2);
      expect(Math.min(...rates('likeTravis'))).toBeGreaterThan(fair * 0.8);
    });
  }
});
