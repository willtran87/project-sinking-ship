import type { ManagerId } from '../core/rules';

export interface ManagerProfile {
  name: string;
  color: string;
  portrait: string;
  /** One line on the title screen: what it means to play as this manager. */
  pitch: string;
}

export const PROFILES: Record<ManagerId, ManagerProfile> = {
  justin: {
    name: 'Justin',
    color: '#38bdf8',
    portrait: 'assets/characters/justin.jpg',
    pitch: 'Without him at the table, nobody votes to fix until it is nearly too late.',
  },
  brian: {
    name: 'Brian',
    color: '#f472b6',
    portrait: 'assets/characters/brian.jpg',
    pitch: 'Without him at the table, the patch vote loses its loudest voice.',
  },
  michael: {
    name: 'Michael',
    color: '#a78bfa',
    portrait: 'assets/characters/michael.jpg',
    pitch: 'Without him at the table, nobody bolts early and the votes stay four-way for longer.',
  },
  travis: {
    name: 'Travis',
    color: '#f59e0b',
    portrait: 'assets/characters/travis.jpg',
    pitch: 'Without him at the table, the ship loses its steadiest fixer. The hardest seat to win from.',
  },
};

export type LineKind = 'idle' | 'paidPatch' | 'paidFix' | 'stiffed' | 'leave' | 'burst' | 'sunk' | 'port';

/** Short reactions. One is picked at random (never the same twice in a row per manager). */
export const LINES: Record<ManagerId, Record<LineKind, string[]>> = {
  justin: {
    idle: [
      'I never asked to manage this.',
      'Can this meeting be a hotfix?',
      'Root cause: leadership.',
      'Tests pass. The hull does not.',
      'Who approved an AI patch here?',
      'My calendar is underwater too.',
    ],
    paidPatch: ['Fine. Ship it. I said fine.', 'I am logging my objection.'],
    paidFix: ['Fixed it right. You’re welcome.', 'That one stays fixed.'],
    stiffed: ['Outvoted by a slide deck.', 'Noted. In the postmortem.'],
    leave: ['Staff IC track has a helipad?', 'I’m filing this under “not my on-call”.'],
    burst: ['I said this would happen. In writing.', 'Git blame says it wasn’t me.'],
    sunk: ['The tests were green…', 'I should have written the fix myself.'],
    port: ['Dry land. And nothing is on fire.', 'Uptime: one voyage.'],
  },
  brian: {
    idle: [
      'We’re not sinking, we’re pivoting!',
      'This leak? It’s a growth story.',
      'Powered by AI. Mostly vibes.',
      'Hot take: water is just wet debt.',
      'Shipping fast! Literally a ship!',
      'Day 1 mindset. Deck 1 problems.',
    ],
    paidPatch: ['Thrilled to announce: patched!', 'AI fixed it. Repost for reach!'],
    paidFix: ['I’ve always been a fix guy.', 'Quality. That’s my brand now.'],
    stiffed: ['You people hate velocity.', 'Unfollowing all of you.'],
    leave: ['Humbled. Blessed. Boarding.', 'Open to work. And to lifeboats.'],
    burst: ['Here’s what flooding taught me:', 'That’s a learning, not a leak.'],
    sunk: ['Agree? Repost for— glub.', 'Still bullish on the hull!'],
    port: ['We shipped! Tag a founder.', '12-part thread on how I saved us.'],
  },
  michael: {
    idle: [
      'Nothing personal. It’s comp.',
      'That seat has my name on it.',
      'My recruiter is on speed dial.',
      'I don’t wade. I delegate.',
      'Synergy is for people who stay.',
      'I’ll match any offer. Then beat it.',
    ],
    paidPatch: ['Cleared. Next.', '10x leverage, baby!'],
    paidFix: ['I protect my upside.', 'A fix is just insurance.'],
    stiffed: ['I’ll remember that vote.', 'Cute. Enjoy your principles.'],
    leave: ['Counter-offer just cleared!', 'I’m out. Good luck with the water.'],
    burst: ['Your leak is now your problem.', 'That’s my cue.'],
    sunk: ['My lawyer will hear about this.', 'I had an exit planned!'],
    port: ['Bonus secured. Barely tried.', 'Told you it would hold. Probably.'],
  },
  travis: {
    idle: [
      'WHO PUSHED THIS TO PROD?!',
      'It’s always DNS. Or the sea.',
      'That’s not a patch, that’s tape.',
      'Uptime is a lifestyle, kid.',
      'I’ve seen worse. In 2009.',
      'Back in my day we had ONE pump.',
    ],
    paidPatch: ['Tape. Fine. For now.', 'I’ll allow it. Once.'],
    paidFix: ['Welded. Don’t touch it.', 'That’s how you fix a hull.'],
    stiffed: ['You’ll wish you’d listened.', 'Kids and their tape.'],
    leave: ['Never thought I’d leave her.', 'Page somebody else.'],
    burst: ['THAT’S THE TAPE GIVING OUT!', 'Told you. Told all of you.'],
    sunk: ['I built this hull…', 'Going down with her. Figures.'],
    port: ['She held. I held her.', 'Still afloat. You’re welcome.'],
  },
};

const lastLine: Partial<Record<string, string>> = {};

export function pickLine(id: ManagerId, kind: LineKind): string {
  const pool = LINES[id][kind];
  const key = `${id}:${kind}`;
  const choices = pool.length > 1 ? pool.filter((l) => l !== lastLine[key]) : pool;
  const line = choices[Math.floor(Math.random() * choices.length)];
  lastLine[key] = line;
  return line;
}

export const COACH = {
  first: 'First time? Everyone votes at once, in secret. Only the side that wins the vote gets paid.',
  tight: 'The ship can only take one more patch. Expect most of the others to vote Fix from here.',
  burst: 'That was a patched leak coming back. Three bursts sink the ship, and anyone still aboard loses everything.',
  rich: 'Leaving banks your pay for good. Staying earns more, if the ship holds.',
};
