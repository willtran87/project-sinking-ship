import { describe, expect, it } from 'vitest';
import { MANAGER_IDS } from '../src/core/rules';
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
    for (const r of perSeat('alwaysFix')) expect(r.winRate).toBeLessThan(0.2);
  });

  it('rewards a player who reads the room like the best rival does', () => {
    const rates = perSeat('likeTravis').map((r) => r.winRate);
    expect(Math.min(...rates)).toBeGreaterThan(0.15);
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
      expect(Math.max(...rates('alwaysFix'))).toBeLessThan(fair * 1.3);
      expect(Math.min(...rates('likeTravis'))).toBeGreaterThan(fair * 0.8);
    });
  }
});
