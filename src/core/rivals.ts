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
  /** Clean start (nobody has vibe coded yet, and Engineer pays more): the chance to take that pay. */
  cleanFix?: number;
  /** Chance to vote against whichever way the rest of the room is leaning. */
  contrarian?: number;
  /** Chance, on each vote, to work out how the others will vote and join the side that will be paid. */
  readsRoom?: number;
  /** When they vote Vibe, the chance each other computer manager voting Engineer is talked round. */
  hype?: number;
  /** Chance to vote Engineer when Engineer looks set to win anyway, so a vote that changes nothing still gets paid. */
  joinsLandslides?: number;
  /**
   * "Doom and dash": while holding pay, the chance to vote Vibe on the leak that would doom the ship,
   * meaning to resign before it bursts (their nerve decides when). One attempt a voyage.
   */
  dashes?: number;
}

export const TEMPERAMENTS: Record<ManagerId, Temperament> = {
  justin: {
    title: 'The Reluctant',
    tell: 'Votes Engineer early, well before the ship is in danger.',
    nerve: 0.9,
    fixSlack: 1,
    habitFix: 0.05,
    wobble: 0,
    cleanFix: 0.85,
  },
  brian: {
    title: 'The Hype Man',
    tell: 'Vibe codes and talks others into it, even when it dooms the ship. Engineers only when it can’t lose.',
    nerve: 1.3,
    fixSlack: 0,
    habitFix: 0.04,
    wobble: 0.6,
    hype: 0.2,
    joinsLandslides: 0.75,
    dashes: 1,
  },
  michael: {
    title: 'The Closer',
    tell: 'Engineers only to save his own skin. Resigns at the first burst.',
    nerve: 0.6,
    fixSlack: 0,
    habitFix: 0.02,
    wobble: 0.1,
    cleanFix: 0.25,
  },
  travis: {
    title: 'The Steady Hand',
    tell: 'Vibe codes while it is safe; engineers when one more would doom her. Last to resign.',
    nerve: 0.9,
    fixSlack: 0,
    habitFix: 0.05,
    wobble: 0.08,
    cleanFix: 0.25,
  },
  tim: {
    title: 'The Captain',
    tell: 'Engineers early to keep her afloat and never leaves her. If she sinks, he sinks with her.',
    nerve: 4,
    fixSlack: 1,
    habitFix: 0.08,
    wobble: 0.03,
    cleanFix: 0.75,
  },
  girish: {
    title: 'The Intellectual',
    tell: 'Does the maths. Engineers only when one more would doom her; resigns once the odds turn.',
    nerve: 0.5,
    fixSlack: 0,
    habitFix: 0,
    wobble: 0,
    cleanFix: 0.25,
  },
  jj: {
    title: 'The Maverick',
    tell: 'Now and then votes against the crowd, even to doom her for the payout. Stays to finish the job.',
    nerve: 1.3,
    fixSlack: 0,
    habitFix: 0,
    wobble: 0,
    contrarian: 0.1,
    dashes: 1,
  },
  evan: {
    title: 'The Brain',
    tell: 'Joins whichever side the vote is trending towards. Treats a burst like an outage: resigns early.',
    nerve: 0.53,
    fixSlack: 0,
    habitFix: 0,
    wobble: 0,
    readsRoom: 1,
  },
};

/**
 * Hull points left over once every patched leak still in the deck has burst.
 * A patched leak can never be removed, so at 0 or below the ship is certain to sink.
 */
export function slackOf(v: Voyage): number {
  return v.hull - v.patchedDamageInDeck;
}

/** True once the patched leaks already in the deck are enough to sink the ship. */
export function isDoomed(v: Voyage): boolean {
  return slackOf(v) <= 0;
}

/** Hull points the leak now showing would take if it were vibe coded and came back. */
function damageNow(v: Voyage): number {
  // Judged at the size it would be once vibe coded (the first vibe code of a voyage can grow it).
  return v.current ? v.damageIfVibed : 1;
}

/** Whether a vibe-coded leak already in the deck would sink her when it bursts (by its size). */
function deckCanSink(v: Voyage): boolean {
  return v.drawPile.some((r) => v.patched.has(r) && v.damageOf(r) >= v.hull);
}

/** Burst odds weighted by what a burst would cost. 0 is safe, 1 is "the next flip probably ends it". */
export function dangerOf(v: Voyage, odds = v.burstOdds): number {
  return odds * (deckCanSink(v) ? 1 : TUNING.burstLossShare);
}

/** Would this rival, following their own rule, vote to fix the leak now showing? */
export function wantsFix(v: Voyage, playLike: ManagerId): boolean {
  if (isDoomed(v)) return false; // Nothing left to save: take the money.
  return slackOf(v) - damageNow(v) <= TEMPERAMENTS[playLike].fixSlack;
}

/** On the chopper's last call, how much more the risk of staying weighs (staying is for the rest of the voyage). */
const LAST_CALL_WEIGHT = 1.25;

/** The share of their pay this manager would lose to the next burst (more if it is their own patch). */
function burstShare(v: Voyage, id: ManagerId): number {
  const own = v.drawPile.some((r) => v.patched.has(r) && v.patchedBy[r]?.includes(id));
  return own ? TUNING.burstBlameShare : TUNING.burstLossShare;
}

/**
 * Would this manager get off now, if the chopper is waiting? Weighs what the next flip could cost
 * against one more payout (and the port bonus they would give up). On the chopper's last call (the
 * others look set to take it this turn, and it will not come back) staying is for the rest of the
 * voyage, so the risk weighs a little more.
 * `jitter` scales their nerve; 1 is how they would usually feel.
 */
function wouldLeave(v: Voyage, id: ManagerId, playLike: ManagerId, jitter: number, lastCall = false): boolean {
  if (!v.canResign) return false;
  const kind = v.current?.kind ?? 'leak';
  const stack = v.managers[id].payK;
  const oddsNext =
    kind === 'leak' ? 0.5 * v.oddsIfCurrent('patched') + 0.5 * v.oddsIfCurrent('fixed') : v.burstOdds;
  // A burst that could sink her takes it all (or what sinking does not keep); otherwise a share.
  // Deliberately cautious: on a leak card at 1 hull, any burst is treated as one that could sink her,
  // even a small one that cannot. The balance is tuned with this caution (docs/balance-notes.md, tuning
  // log 17): judging it by size made the managers stay too long, and always engineering, Tim and late
  // close votes all collapsed.
  const couldSink = deckCanSink(v) || (kind === 'burst' ? false : v.hull <= 1);
  const lossIfBurst = couldSink ? stack : stack * burstShare(v, id);
  const fresh = v.drawPile.filter((r) => !v.patched.has(r)).length + (kind === 'leak' ? 1 : 0);
  const upside = (fresh > 0 ? v.preview(id).patchK : 0) + v.portBonusFor(id);
  if (fresh === 0 && isDoomed(v)) return true;
  if (stack <= 0) return false;
  return oddsNext * lossIfBurst * (lastCall ? LAST_CALL_WEIGHT : 1) > TEMPERAMENTS[playLike].nerve * jitter * upside;
}

/** Whether, judging the others by their own rules, someone else will take the chopper this turn. */
function othersLeaving(v: Voyage, id: ManagerId): boolean {
  return v.canResign && v.aboard.some((o) => o !== id && wouldLeave(v, o, o, 1));
}

/** The others who will actually vote on this leak: anyone about to resign is left out. */
function voters(v: Voyage, id: ManagerId): ManagerId[] {
  return v.aboard.filter((o) => o !== id && !wouldLeave(v, o, o, 1));
}

/**
 * Vote with the side that is going to be paid, judging the others by their own rules. Prefers the
 * patch money when either vote would win, unless that patch is the one that dooms the ship.
 */
function readRoom(v: Voyage, id: ManagerId, playLike: ManagerId): Choice {
  const others = voters(v, id);
  const fixers = others.filter((o) => wantsFix(v, o)).length;
  const patchers = others.length - fixers;
  const fixWins = fixers + 1 >= patchers;
  const patchWins = patchers + 1 > fixers;
  if (fixWins && (!patchWins || wantsFix(v, playLike))) return 'fix';
  return patchWins ? 'patch' : 'fix';
}

/** Judging the others by their own rules: would Engineer win even with this manager voting Vibe? */
function engineerWinsAnyway(v: Voyage, id: ManagerId): boolean {
  const others = voters(v, id);
  const fixers = others.filter((o) => wantsFix(v, o)).length;
  return fixers >= others.length - fixers + 1;
}

/** Vote the other way from the side most of the others are leaning towards. */
function againstRoom(v: Voyage, id: ManagerId): Choice {
  const others = voters(v, id);
  const fixers = others.filter((o) => wantsFix(v, o)).length;
  return fixers * 2 >= others.length ? 'patch' : 'fix';
}

/** One rival's secret choice for the card now showing. */
export function decideRival(v: Voyage, id: ManagerId, rng: SeededRng, playLike: ManagerId = id): Choice {
  const t = TEMPERAMENTS[playLike];
  const kind = v.current?.kind ?? 'leak';

  const jitter = 0.8 + rng.next() * 0.4;
  if (wouldLeave(v, id, playLike, jitter, othersLeaving(v, id))) return 'leave';
  const holding = v.managers[id].payK > 0;
  if (kind === 'burst') return 'stay';

  // Doom and dash: take the money on the leak that seals the ship's fate, and be gone on the chopper
  // before she goes down: it is waiting, or it lands with the first burst. Not once it has flown.
  // One attempt a voyage: once outvoted on a Vibe vote here, they stop trying.
  if (t.dashes && holding && v.chopper !== 'gone' && !isDoomed(v) && slackOf(v) - damageNow(v) <= 0) {
    const triedAlready = v.log.some((r) => r.choices[id] === 'patch' && r.result === 'fixed');
    if (!triedAlready && rng.next() < t.dashes) return 'patch';
  }
  if (t.joinsLandslides && engineerWinsAnyway(v, id) && rng.next() < t.joinsLandslides) return 'fix';
  if (t.contrarian && rng.next() < t.contrarian) return againstRoom(v, id);
  if (t.readsRoom && rng.next() < t.readsRoom) return readRoom(v, id, playLike);
  if (t.cleanFix && v.cleanStart && rng.next() < t.cleanFix) return 'fix';
  if (rng.next() < t.habitFix) return 'fix';
  if (wantsFix(v, playLike)) return rng.next() < t.wobble ? 'patch' : 'fix';
  return 'patch';
}

/**
 * Choices for every computer-run manager still aboard. A rival with `hype` who votes Vibe may
 * talk some of the other computer managers out of an Engineer vote. The player is never swayed.
 */
export function decideRivals(v: Voyage, rng: SeededRng, except?: ManagerId): Partial<Record<ManagerId, Choice>> {
  const out: Partial<Record<ManagerId, Choice>> = {};
  for (const id of v.aboard) if (id !== except) out[id] = decideRival(v, id, rng);
  for (const id of Object.keys(out) as ManagerId[]) {
    const hype = TEMPERAMENTS[id].hype;
    if (!hype || out[id] !== 'patch') continue;
    for (const other of Object.keys(out) as ManagerId[]) {
      if (other !== id && out[other] === 'fix' && rng.next() < hype) out[other] = 'patch';
    }
  }
  return out;
}
