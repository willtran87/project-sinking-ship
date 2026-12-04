import { TUNING, type Choice, type ManagerId, type SeededRng, type Voyage } from './rules';

/** How a computer-run manager behaves. The `tell` is shown to the player. */
export interface Temperament {
  title: string;
  tell: string;
  /** How much risk they tolerate before leaving. Below 1 is jumpy, above 1 is reckless. */
  nerve: number;
  /**
   * They vote to fix when patching this leak would leave the ship with this much slack or less
   * (see slackOf). 1 = cautious, 0 = only to stop the ship being doomed.
   */
  fixSlack: number;
  /** Chance to fix out of habit, whatever the state of the ship. */
  habitFix: number;
  /** Chance to ignore their own rule and just take the patch money. */
  wobble: number;
}

export const TEMPERAMENTS: Record<ManagerId, Temperament> = {
  justin: {
    title: 'The Reluctant',
    tell: 'Votes Engineer early, well before the ship is in danger.',
    nerve: 0.9,
    fixSlack: 1,
    habitFix: 0.1,
    wobble: 0.05,
  },
  brian: {
    title: 'The Hype Man',
    tell: 'Votes Vibe Code almost every time, even when it dooms the ship. Stays too long.',
    nerve: 1.3,
    fixSlack: 0,
    habitFix: 0.04,
    wobble: 0.6,
  },
  michael: {
    title: 'The Closer',
    tell: 'Engineers only to save his own skin. Resigns at the first burst.',
    nerve: 0.6,
    fixSlack: 0,
    habitFix: 0.02,
    wobble: 0.2,
  },
  travis: {
    title: 'The Steady Hand',
    tell: 'Vibe codes while there is room, engineers when one more would doom the ship. Last to resign.',
    nerve: 0.9,
    fixSlack: 0,
    habitFix: 0.05,
    wobble: 0.08,
  },
  tim: {
    title: 'The Captain',
    tell: 'Engineers early to keep her afloat and never leaves her. If she sinks, he sinks with her.',
    nerve: 4,
    fixSlack: 1,
    habitFix: 0.12,
    wobble: 0.1,
  },
  girish: {
    title: 'The Intellectual',
    tell: 'Does the maths and never wavers. Engineers only when one more would doom her; resigns once the odds turn.',
    nerve: 0.5,
    fixSlack: 0,
    habitFix: 0,
    wobble: 0,
  },
};

/**
 * Hull points left over once every patched leak still in the deck has burst.
 * A patched leak can never be removed, so at 0 or below the ship is certain to sink.
 */
export function slackOf(v: Voyage): number {
  return v.hull - v.patchedInDeck;
}

/** True once the patched leaks already in the deck are enough to sink the ship. */
export function isDoomed(v: Voyage): boolean {
  return slackOf(v) <= 0;
}

/** Burst odds weighted by what a burst would cost. 0 is safe, 1 is "the next flip probably ends it". */
export function dangerOf(v: Voyage, odds = v.burstOdds): number {
  return odds * (v.hull <= 1 ? 1 : TUNING.burstLossShare);
}

/** Would this rival, following their own rule, vote to fix the leak now showing? */
export function wantsFix(v: Voyage, playLike: ManagerId): boolean {
  if (isDoomed(v)) return false; // Nothing left to save: take the money.
  return slackOf(v) - 1 <= TEMPERAMENTS[playLike].fixSlack;
}

/** One rival's secret choice for the card now showing. */
export function decideRival(v: Voyage, id: ManagerId, rng: SeededRng, playLike: ManagerId = id): Choice {
  const t = TEMPERAMENTS[playLike];
  const kind = v.current?.kind ?? 'leak';
  const stack = v.managers[id].payK;

  // Should I get off? Weigh what the next flip could cost against one more payout.
  const oddsNext =
    kind === 'leak' ? 0.5 * v.oddsIfCurrent('patched') + 0.5 * v.oddsIfCurrent('fixed') : v.burstOdds;
  const lossIfBurst = v.hull <= 1 ? stack : stack * TUNING.burstLossShare;
  const fresh = v.drawPile.filter((r) => !v.patched.has(r)).length + (kind === 'leak' ? 1 : 0);
  const upside = fresh > 0 ? v.preview(id).patchK : 0;
  const jitter = 0.8 + rng.next() * 0.4;
  if (fresh === 0 && isDoomed(v)) return 'leave';
  if (stack > 0 && oddsNext * lossIfBurst > t.nerve * jitter * upside) return 'leave';
  if (kind === 'burst') return 'stay';

  if (rng.next() < t.habitFix) return 'fix';
  if (wantsFix(v, playLike)) return rng.next() < t.wobble ? 'patch' : 'fix';
  return 'patch';
}

/** Choices for every computer-run manager still aboard. */
export function decideRivals(v: Voyage, rng: SeededRng, except?: ManagerId): Partial<Record<ManagerId, Choice>> {
  const out: Partial<Record<ManagerId, Choice>> = {};
  for (const id of v.aboard) if (id !== except) out[id] = decideRival(v, id, rng);
  return out;
}
