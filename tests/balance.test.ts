import { describe, expect, it } from 'vitest';
import { ALL_MANAGER_IDS, CAMPAIGN_SHIPS } from '../src/content/satire';
import { runCardMonteCarlo } from './support/voyageBot';

describe('Round-based Monte Carlo: push-your-luck shape, 3-badge pacing and save-the-ship viability', () => {
  it('still blocks one-button spam and cannot be won before the first chopper lifts off', () => {
    const spammer = runCardMonteCarlo('one_button_spammer', 'justin', 60);
    expect(spammer.winRate).toBe(0);

    const early = runCardMonteCarlo('early_chopper_taker', 'justin', 100);
    // Chopper #1 touches down in Round 5 and lifts off in Round 6's Ship Phase.
    expect(early.minWinRound).toBeGreaterThanOrEqual(6);
  });

  it('makes banking early safe and holding out a real gamble that pays on average', () => {
    const early = runCardMonteCarlo('early_chopper_taker', 'justin', 100);
    const master = runCardMonteCarlo('bidding_combo_master', 'justin', 100);
    const savior = runCardMonteCarlo('turnaround_savior', 'travis', 80);

    console.log('Dual-Victory Monte Carlo:', JSON.stringify({ early, master, savior }));

    // Banking: taking the first chopper you qualify for is (almost) never a loss.
    expect(early.winRate).toBeGreaterThan(0.95);

    // Pushing: staying for a later chopper is worth clearly more when it works, and
    // more on average, but it takes longer and sometimes the ship takes you with it.
    expect(master.avgWinningCompK).toBeGreaterThan(early.avgWinningCompK * 1.4);
    expect(master.expectedCompK).toBeGreaterThan(early.expectedCompK * 1.2);
    expect(master.avgRoundsToEscape!).toBeGreaterThan(early.avgRoundsToEscape!);
    expect(1 - master.winRate).toBeGreaterThan(0.04);
    expect(1 - master.winRate).toBeLessThan(0.45);

    // The save is a real strategy for a dedicated fixer...
    expect(savior.saveRate).toBeGreaterThan(0.2);
    expect(savior.avgWinningCompK).toBeGreaterThan(2200);
    // ...but it does not happen by accident to players who are not working for it.
    expect(master.saveRate).toBeLessThan(0.2);
    expect(early.saveRate).toBeLessThan(0.1);

    // Career quota: two safe early exits must NOT clear the Quarter 2 gate; one good push must help.
    const q2 = CAMPAIGN_SHIPS[1].quotaCompK!;
    expect(early.avgWinningCompK * 2).toBeLessThan(q2);
    expect(early.avgWinningCompK + master.avgWinningCompK).toBeGreaterThan(q2);
  });

  it('keeps all 4 playable characters viable', () => {
    const cast: Record<string, ReturnType<typeof runCardMonteCarlo>> = {};
    for (const charId of ALL_MANAGER_IDS) {
      const res = runCardMonteCarlo('bidding_combo_master', charId, 80);
      cast[charId] = res;
      expect(res.winRate).toBeGreaterThan(0.4);
      expect(res.expectedCompK).toBeGreaterThan(2500);
    }
    console.log(
      'Per-character (win rate / avg rounds to escape / expected $K):',
      JSON.stringify(
        Object.fromEntries(
          Object.entries(cast).map(([id, r]) => [
            id,
            { winRate: r.winRate, saveRate: r.saveRate, avgRoundsToEscape: r.avgRoundsToEscape, expectedCompK: r.expectedCompK, outcomes: r.outcomes },
          ]),
        ),
      ),
    );

    // No character should run away from the rest of the cast.
    const rates = Object.values(cast).map((r) => r.winRate);
    expect(Math.max(...rates) - Math.min(...rates)).toBeLessThan(0.4);
  });
});
