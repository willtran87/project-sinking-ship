import type { ManagerId } from '../core/rules';

export interface ManagerProfile {
  name: string;
  color: string;
  portrait: string;
  /** Standing height relative to the others (1 is the common height). */
  height: number;
  /** One line on the title screen: what it means to play as this manager. */
  pitch: string;
}

export const PROFILES: Record<ManagerId, ManagerProfile> = {
  justin: {
    name: 'Justin',
    color: '#38bdf8',
    portrait: 'assets/characters/justin.webp',
    height: 1,
    pitch: 'Without him at the table, nobody votes Engineer until it is nearly too late.',
  },
  brian: {
    name: 'Brian',
    color: '#f472b6',
    portrait: 'assets/characters/brian.webp',
    height: 1.1,
    pitch: 'Without him at the table, the Vibe Code vote loses its loudest voice.',
  },
  michael: {
    name: 'Michael',
    color: '#a78bfa',
    portrait: 'assets/characters/michael.webp',
    height: 1,
    pitch: 'Without him at the table, nobody bolts early and the votes stay four-way for longer.',
  },
  travis: {
    name: 'Travis',
    color: '#f59e0b',
    portrait: 'assets/characters/travis.webp',
    height: 1,
    pitch: 'Without him at the table, the ship loses its steadiest engineer. The hardest seat to win from.',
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
      'Who approved vibe coding here?',
      'My calendar is underwater too.',
    ],
    paidPatch: [
      'Fine. Ship it. I said fine.',
      'I am logging my objection.',
      'It works. I hate that it works.',
      'This will be my problem later.',
    ],
    paidFix: [
      'Fixed it right. You’re welcome.',
      'That one stays fixed.',
      'Finally. Real engineering.',
      'See? Not that hard.',
    ],
    stiffed: [
      'Outvoted by a slide deck.',
      'Noted. In the postmortem.',
      'Why do I even vote.',
      'I’ll be right. Eventually.',
    ],
    leave: [
      'Staff IC track has a helipad?',
      'Two weeks’ notice. Effective now.',
      'I resign. Back to writing code.',
      'Not my circus. Not my hull.',
    ],
    burst: [
      'I said this would happen. In writing.',
      'Git blame says it wasn’t me.',
      'Called it. In the design review.',
      'This is why we engineer things.',
    ],
    sunk: [
      'The tests were green…',
      'I should have written the fix myself.',
      'At least no more meetings.',
      'Postmortem: we sank.',
    ],
    port: [
      'Dry land. And nothing is on fire.',
      'Uptime: one voyage.',
      'Can I go back to coding now?',
      'We made it. Don’t promote me.',
    ],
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
    paidPatch: [
      'Thrilled to announce: vibe coded!',
      'AI fixed it. Repost for reach!',
      'Vibes delivered. Invoice sent.',
      'Shipped in one prompt!',
    ],
    paidFix: [
      'I’ve always been an engineering guy.',
      'Quality. That’s my brand now.',
      'Engineering is so underrated. By me.',
      'Posting about craft tomorrow.',
    ],
    stiffed: [
      'You people hate velocity.',
      'Unfollowing all of you.',
      'The algorithm will remember this.',
      'Engineers. No sense of momentum.',
    ],
    leave: [
      'Humbled. Blessed. Boarding.',
      'Open to work. And to lifeboats.',
      'Exit announcement thread incoming!',
      'Leaving on a high. Literally.',
    ],
    burst: [
      'Here’s what flooding taught me:',
      'That’s a learning, not a leak.',
      'Unexpected feature: indoor pool.',
      'Totally on roadmap.',
    ],
    sunk: [
      'Agree? Repost for— glub.',
      'Still bullish on the hull!',
      'Great content, though.',
      'Pivoting to… submarine.',
    ],
    port: [
      'We shipped! Tag a founder.',
      '12-part thread on how I saved us.',
      'Vibes carried us. Mostly.',
      'Case study incoming!',
    ],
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
    paidPatch: [
      'Cleared. Next.',
      '10x leverage, baby!',
      'Money now. Problems later. Deal.',
      'That’s what I call liquidity.',
    ],
    paidFix: [
      'I protect my upside.',
      'Engineering is just insurance.',
      'Fine. Protect the asset.',
      'Cheaper than drowning.',
    ],
    stiffed: [
      'I’ll remember that vote.',
      'Cute. Enjoy your principles.',
      'That vote just cost you.',
      'I’m renegotiating everything.',
    ],
    leave: [
      'Counter-offer just cleared!',
      'I resign. Good luck with the water.',
      'Deal’s done. I’m gone.',
      'Pleasure doing business. Mostly mine.',
    ],
    burst: [
      'Your leak is now your problem.',
      'That’s my cue.',
      'Not in my contract.',
      'Time to check the exits.',
    ],
    sunk: [
      'My lawyer will hear about this.',
      'I had an exit planned!',
      'This wasn’t in the term sheet.',
      'I want a refund on this ship.',
    ],
    port: [
      'Bonus secured. Barely tried.',
      'Told you it would hold. Probably.',
      'Paid in full. As agreed.',
      'I’ll take my cut dry.',
    ],
  },
  travis: {
    idle: [
      'Easy now. One leak at a time.',
      'It’s always DNS. Or the sea.',
      'That’s not code, that’s vibes.',
      'Uptime is a lifestyle, kid.',
      'I’ve seen worse. In 2009.',
      'Slow is smooth. Smooth is dry.',
    ],
    paidPatch: [
      'Vibes. Fine. For now.',
      'I’ll allow it. Once.',
      'It’ll hold. For a while.',
      'Mark it. We’ll be back.',
    ],
    paidFix: [
      'Welded. Don’t touch it.',
      'That’s how you fix a hull.',
      'Done properly. Next.',
      'Good. That one’s off my list.',
    ],
    stiffed: [
      'Your call. I’ll be at the pump.',
      'Noted. We’ll see how it holds.',
      'Outvoted. I’ll keep watch.',
      'Their ship too. Their choice.',
    ],
    leave: [
      'Never thought I’d resign.',
      'She’s yours now. Go easy on her.',
      'Time to go. She’s past saving.',
      'I held her as long as I could.',
    ],
    burst: [
      'There goes the vibe code. Steady.',
      'Expected. Check the next one.',
      'Steady. Count what’s left.',
      'Right. Onto the next one.',
    ],
    sunk: [
      'I built this hull…',
      'Going down with her. Figures.',
      'Stayed too long. No regrets.',
      'She was a good ship. Once.',
    ],
    port: [
      'She held. I held her.',
      'Still afloat. You’re welcome.',
      'Home. Quietly. As planned.',
      'Tie her off. Good work.',
    ],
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
  first: 'First time? Everyone votes at once, in secret. Only the winning side gets paid.',
  tight: 'One more vibe-coded leak dooms the ship. Expect most rivals to vote Engineer now.',
  burst: 'A vibe-coded leak came back. Three bursts sink the ship, and anyone aboard loses everything.',
  rich: 'Resigning banks your pay for good. Staying earns more, if the ship holds.',
};

/** Small talk on the top deck while a vote is open, by how much trouble the ship is in. */
export type ChatMood = 'calm' | 'tense' | 'doomed' | 'reply';

export const CHATTER: Record<ManagerId, Record<ChatMood, string[]>> = {
  justin: {
    calm: [
      'I never asked to manage this.',
      'Can this meeting be a hotfix?',
      'Who approved vibe coding here?',
      'One real fix. Just one. Please.',
      'I miss writing code that compiled.',
      'Has anyone read the error log?',
      'This standup is on a helipad.',
      'I would like it minuted that I objected.',
    ],
    tense: [
      'Tests pass. The hull does not.',
      'Root cause: leadership.',
      'That tape was load-bearing.',
      'My calendar is underwater too.',
      'I said engineer it. Twice.',
      'We are debugging in production. At sea.',
    ],
    doomed: [
      'This is the postmortem. We are in it.',
      'I am updating my CV. Right now.',
      'Nobody touch anything. Too late.',
      'I want the chopper. I hate that I do.',
    ],
    reply: ['That is not a plan.', 'Please stop saying "ship it".', 'I am writing that down.', 'Sigh.', 'Technically true. Still bad.', 'Noted. Ignored.'],
  },
  brian: {
    calm: [
      'Vibes are immaculate today.',
      'The AI says we are fine!',
      'Ship it. Ship ALL of it.',
      'This is a 10x voyage, team.',
      'Leaks are just user feedback.',
      'I asked the model. It said yes.',
      'Posting this to my followers.',
      'Engineering is so last quarter.',
    ],
    tense: [
      'Water is a growth signal.',
      'That burst was off-roadmap.',
      'We pivot to submarine. Easy.',
      'Still bullish. Extremely bullish.',
      'The prompt needs more confidence.',
      'Nobody panic, I have a thread on this.',
    ],
    doomed: [
      'Sinking is just scaling downward.',
      'One more prompt will fix it!',
      'We are early. Very, very early.',
      'This is fine. Great, even.',
    ],
    reply: ['Love the energy!', 'Big if true.', 'Have you tried prompting harder?', 'That sounds like a you problem.', 'Let us circle back. Never.', 'Disagree and commit!'],
  },
  michael: {
    calm: [
      'What is my cut on this one?',
      'I close deals, not leaks.',
      'The chopper has one good seat.',
      'Just keep the meter running.',
      'I only need to beat you three.',
      'Everything is billable.',
      'Nice ship. Shame about the code.',
      'I will stay exactly as long as it pays.',
    ],
    tense: [
      'I am watching that helipad.',
      'My exit is already drafted.',
      'Risk is fine. My risk is not.',
      'Someone else can hold the tape.',
      'That is one burst. I count to one.',
      'Whose name is on this ship? Not mine.',
    ],
    doomed: [
      'Gentlemen, it has been profitable.',
      'I do not go down with other people\'s ships.',
      'Start the rotor.',
      'Last call for the smart money.',
    ],
    reply: ['Not my department.', 'Put it in writing.', 'And what do I get?', 'Cute.', 'Sure. After I am paid.', 'You first.'],
  },
  travis: {
    calm: [
      'Steady as she goes.',
      'Seen worse. Not by much.',
      'Patch while there is room. Then stop.',
      'Mind the hull count, everyone.',
      'A weld holds. Tape hopes.',
      'Wrench is ready when you are.',
      'Twenty years. Never sunk on a Monday.',
      'Count the tape before you vote.',
    ],
    tense: [
      'That is our warning. Heed it.',
      'One more like that and we engineer.',
      'Breathe. Then do the maths.',
      'She is still afloat. Keep her that way.',
      'I told you the tape would lift.',
      'Slow is smooth. Smooth floats.',
    ],
    doomed: [
      'She is done. Be honest about it.',
      'I will see her down properly.',
      'Take what you have earned and go.',
      'Good ship. Bad decisions.',
    ],
    reply: ['Easy now.', 'Aye, maybe.', 'Do the maths first.', 'Heard that before.', 'We will see.', 'Steady.'],
  },
};

const lastChat: Record<string, string> = {};
export function pickChatter(id: ManagerId, mood: ChatMood): string {
  const pool = CHATTER[id][mood];
  const key = `${id}:${mood}`;
  const choices = pool.filter((l) => l !== lastChat[key]);
  const line = choices[Math.floor(Math.random() * choices.length)];
  lastChat[key] = line;
  return line;
}
