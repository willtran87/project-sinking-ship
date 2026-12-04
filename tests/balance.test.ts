import { describe, expect, it } from 'vitest';
import { MANAGER_IDS } from '../src/core/rules';
import { STRATEGIES, simulate } from './support/sim';

/**
 * Monte Carlo guard rails. Each scripted player takes one seat against the five computer rivals for
 * many five-voyage careers. A "fair share" win rate is one in six, about 17%.
 * Print the full table with: npx vite-node tests/support/report.ts
 */
const RUNS = 400;
const perSeat = (name: string) => MANAGER_IDS.map((seat) => simulate(STRATEGIES[name], seat, RUNS));

describe('balance', () => {
  it('punishes pure greed: always patching never wins', () => {
    for (const r of perSeat('alwaysPatch')) expect(r.winRate).toBeLessThan(0.05);
    for (const r of perSeat('patchLastHull')) expect(r.winRate).toBeLessThan(0.15);
  });

  it('does not let always fixing dominate', () => {
    for (const r of perSeat('alwaysFix')) expect(r.winRate).toBeLessThan(0.55);
  });

  it('rewards a player who reads the room like the best rival does', () => {
    const rates = perSeat('likeTravis').map((r) => r.winRate);
    expect(Math.min(...rates)).toBeGreaterThan(0.2);
  });

  it('keeps voyages short and the ship in real danger', () => {
    const r = simulate(STRATEGIES.asRival, 'justin', RUNS);
    expect(r.avgTurns).toBeGreaterThan(7);
    expect(r.avgTurns).toBeLessThan(13);
    expect(r.avgBursts).toBeGreaterThan(1.2);
    expect(r.portShare).toBeGreaterThan(0.3);
    expect(r.portShare).toBeLessThan(0.9);
  });
});
