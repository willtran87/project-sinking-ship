import { MANAGER_IDS, type ManagerId } from '../core/rules';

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
    pitch: 'Without him at the table, only Tim votes Engineer before it is nearly too late.',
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
    pitch: 'Without him at the table, one fewer bolts early and the votes stay crowded for longer.',
  },
  travis: {
    name: 'Travis',
    color: '#f59e0b',
    portrait: 'assets/characters/travis.webp',
    height: 1,
    pitch: 'Without him at the table, the ship loses its steadiest engineer. The hardest seat to win from.',
  },
  tim: {
    name: 'Tim',
    color: '#34d399',
    portrait: 'assets/characters/tim.webp',
    height: 1,
    pitch: 'Without him at the table, nobody is certain to stay to the end.',
  },
  girish: {
    name: 'Girish',
    color: '#a3e635',
    portrait: 'assets/characters/girish.webp',
    height: 1,
    pitch: 'Without him at the table, nobody is doing the maths. The rest vote on instinct.',
  },
  jj: {
    name: 'JJ',
    color: '#f87171',
    portrait: 'assets/characters/jj.webp',
    height: 1,
    pitch: 'Without him at the table, the room votes as one more often.',
  },
  evan: {
    name: 'Evan',
    color: '#e2e8f0',
    portrait: 'assets/characters/evan.webp',
    height: 0.9,
    pitch: 'Without him at the table, nobody is reading the room. The winning side loses a sure vote.',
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
  tim: {
    idle: [
      'This is your captain. Stay aligned.',
      'The roadmap says we float.',
      'All hands to the backlog.',
      'North star: the surface.',
      'I own the outcome. And the ship.',
      'We prioritise. Then we panic.',
    ],
    paidPatch: [
      'Shipped. I’ll own the follow-up.',
      'A tactical vibe. Just this once.',
      'Logged as debt. My debt.',
      'Scope cut. The leak stays in scope.',
    ],
    paidFix: [
      'Done properly. That’s the bar.',
      'That’s what the roadmap called for.',
      'Fixed on my watch.',
      'One less risk on the register.',
    ],
    stiffed: [
      'The crew has spoken. I disagree.',
      'Noted. I still own the outcome.',
      'Overruled on my own bridge.',
      'Captain’s log: I warned you.',
    ],
    leave: [
      'Captain’s last order: I resign.',
      'Nothing left to steer. Stepping off.',
      'I held the bridge to the end.',
      'Handing the wheel to the sea.',
    ],
    burst: [
      'Hold your stations!',
      'That’s line one on the risk register.',
      'All hands! Not to the chopper!',
      'I’m not leaving this bridge.',
    ],
    sunk: [
      'A captain goes down with the roadmap.',
      'Last one aboard. As it should be.',
      'I’d ship her again.',
      'Log it: we held course.',
    ],
    port: [
      'Docked. On time, on scope.',
      'All hands accounted for. Good work.',
      'Captain’s log: we delivered.',
      'Told you she’d make it.',
    ],
  },
  girish: {
    idle: [
      'Statistically, this is a mistake.',
      'I ran the numbers. Twice.',
      'Expected value says: not yet.',
      'There is a paper on exactly this.',
      'Interesting. Wrong, but interesting.',
      'The deck does not lie. People do.',
    ],
    paidPatch: [
      'Positive expected value. For now.',
      'A calculated vibe.',
      'The odds allowed it.',
      'Rational. Not wise. Rational.',
    ],
    paidFix: [
      'As the maths required.',
      'Variance reduced.',
      'One fewer bad card. Elegant.',
      'Quod erat demonstrandum.',
    ],
    stiffed: [
      'You voted against arithmetic.',
      'The numbers were on my side.',
      'Fascinating. And wrong.',
      'I shall cite this later.',
    ],
    leave: [
      'The odds have turned. So have I.',
      'My model says leave. I trust it.',
      'Exiting at the optimum.',
      'A rational man knows when to go.',
    ],
    burst: [
      'Predicted. To one decimal place.',
      'As the base rate suggested.',
      'That was always in the deck.',
      'Update your priors, everyone.',
    ],
    sunk: [
      'An outlier. A wet one.',
      'My model did not include drowning.',
      'Theory: sound. Hull: not.',
      'I regret nothing. Well. Some things.',
    ],
    port: [
      'Within the confidence interval.',
      'As forecast.',
      'The maths held. So did the hull.',
      'A satisfying result. Publishable.',
    ],
  },
  jj: {
    idle: [
      'I don’t do consensus.',
      'Rules are more like guidelines.',
      'Everyone’s going left. I’m going right.',
      'Process? Never heard of her.',
      'I’ll make my own call, thanks.',
      'Trust your gut. Mine’s never wrong.',
    ],
    paidPatch: [
      'Went my own way. Got paid.',
      'Told you the crowd was wrong.',
      'Nobody saw that coming. Except me.',
      'Against the grain, into the money.',
    ],
    paidFix: [
      'Even rebels fix things sometimes.',
      'Engineered it. On my terms.',
      'Didn’t follow you. You followed me.',
      'Right call. My call.',
    ],
    stiffed: [
      'Outvoted. Still right.',
      'The herd won. Shame.',
      'Being early looks like being wrong.',
      'I’ll take the loss. Not the memo.',
    ],
    leave: [
      'Nobody tells me when to leave. Bye.',
      'Going. On my own schedule.',
      'Exit, stage left. Solo.',
      'I’m out. Don’t follow me.',
    ],
    burst: [
      'Now we’re flying.',
      'Hold on. This is the fun bit.',
      'Water? I’ve seen worse.',
      'Steady. I’ve got a feeling.',
    ],
    sunk: [
      'Went down doing it my way.',
      'No regrets. Few lungs.',
      'Glub. Worth it.',
      'Last one aboard. By choice.',
    ],
    port: [
      'Made it. Didn’t follow a single rule.',
      'Told you. Instinct beats process.',
      'Docked my way.',
      'Not bad for a rule-breaker.',
    ],
  },
  evan: {
    idle: [
      'I’ve modelled all {others} of you.',
      'Give me a second. Done.',
      'I already know how this vote goes.',
      'I skipped a grade for this?',
      'It’s a simple game, really.',
      'I ran it in my head. Twice.',
    ],
    paidPatch: [
      'As predicted. {Big} votes to {small}.',
      'I just follow the majority. Early.',
      'You are all very readable.',
      'Paid again. It’s not luck.',
    ],
    paidFix: [
      'Saw the swing coming a flip ago.',
      'The room turned. So did I.',
      'Right side, right time.',
      'Correct. As usual.',
    ],
    stiffed: [
      'That wasn’t in the model.',
      'Wait. Who changed their vote?',
      'JJ. It was JJ, wasn’t it.',
      'An outlier. I’ll allow one.',
    ],
    leave: [
      'I’ve solved it. Leaving now.',
      'Nothing left worth predicting.',
      'Optimal exit. Do keep up.',
      'I’ll be on the chopper. Early.',
    ],
    burst: [
      'I gave that sixty percent.',
      'Called it. Nobody listened.',
      'Yes, I’m the youngest. Still right.',
      'That was on my whiteboard.',
    ],
    sunk: [
      'I knew. I just hoped I was wrong.',
      'Should have trusted my own maths.',
      'Glub. Statistically embarrassing.',
      'Noted for the post-mortem.',
    ],
    port: [
      'Exactly as I calculated.',
      'Home on schedule. My schedule.',
      'Told you. Nobody asked, but still.',
      'Ship floats. Hypothesis confirmed.',
    ],
  },
};

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const NAME_PATTERNS = (Object.keys(PROFILES) as ManagerId[]).map((id) => [id, new RegExp(`\\b${PROFILES[id].name}\\b`)] as const);

/** Lines that name someone who is not on this voyage are left out. */
const fitsCrew = (line: string, crew: readonly ManagerId[]): boolean =>
  NAME_PATTERNS.every(([id, re]) => crew.includes(id) || !re.test(line));

/**
 * Fill in the head counts a line refers to: {others} is everyone else aboard, and {big} / {small}
 * are the two sides of a typical split vote. A capital first letter capitalises the word.
 */
function fillCounts(line: string, crewSize: number): string {
  const big = Math.floor(crewSize / 2) + 1;
  const words: Record<string, number> = { others: crewSize - 1, big, small: crewSize - big };
  return line.replace(/\{(\w+)\}/g, (all, key: string) => {
    const n = words[key.toLowerCase()];
    if (n === undefined) return all;
    const w = NUMBER_WORDS[n] ?? String(n);
    return key[0] === key[0].toUpperCase() ? w[0].toUpperCase() + w.slice(1) : w;
  });
}

/** Lines that count heads only make sense with a few people still aboard. */
const COUNT_LINE = /\{(others|big|small)\}/i;
const MIN_FOR_COUNTS = 3;

/** A line that names no manager and counts no heads: it suits any table. */
export const isNeutral = (line: string): boolean =>
  !COUNT_LINE.test(line) && NAME_PATTERNS.every(([, re]) => !re.test(line));

/**
 * A line from `pool` that suits this crew and differs from the one said last time. `aboard` is how
 * many are still on the ship, which is what the head-count lines count.
 */
function pickFrom(pool: string[], key: string, last: Record<string, string>, crew: readonly ManagerId[], aboard: number): string {
  const fitting = pool.filter((l) => fitsCrew(l, crew) && (aboard >= MIN_FOR_COUNTS || !COUNT_LINE.test(l)));
  const usable = fitting.length ? fitting : pool.filter(isNeutral);
  const choices = usable.length > 1 ? usable.filter((l) => l !== last[key]) : usable;
  const line = choices[Math.floor(Math.random() * choices.length)];
  last[key] = line;
  return fillCounts(line, aboard);
}

const lastLine: Record<string, string> = {};

export function pickLine(id: ManagerId, kind: LineKind, crew: readonly ManagerId[] = MANAGER_IDS, aboard = crew.length): string {
  return pickFrom(LINES[id][kind], `${id}:${kind}`, lastLine, crew, aboard);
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
      'I only need to beat the {others} of you.',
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
  tim: {
    calm: [
      'Steady as she goes, team.',
      'Let us align on the heading.',
      'Every leak gets an owner.',
      'I do not abandon a roadmap.',
      'Stand-up is on the bridge today.',
      'We ship on time. We float on time.',
      'Fix it early and sleep at night.',
      'This crew is priority one.',
    ],
    tense: [
      'Hold your stations.',
      'Nobody panics on my watch.',
      'We planned for this. Roughly.',
      'Eyes on the hull count.',
      'One burst is a risk. Two is a trend.',
      'I am staying. That is not a debate.',
    ],
    doomed: [
      'I will see her down myself.',
      'Go if you must. I am the captain.',
      'It has been an honour. Mostly.',
      'The bridge is mine to the end.',
    ],
    reply: [
      'Noted, sailor.',
      'Take it offline.',
      'Is that on the roadmap?',
      'Hold that course.',
      'Bring me options.',
      'Aye. Next item.',
    ],
  },
  girish: {
    calm: [
      'The base rate here is poor.',
      'Has anyone counted the deck?',
      'Let me model that quickly.',
      'Greed is just bad arithmetic.',
      'I vote with the numbers.',
      'There is literature on sunk costs.',
      'A leak fixed is a variable removed.',
      'Intuition is a rounding error.',
    ],
    tense: [
      'The odds have moved. Note that.',
      'One in three now. I checked.',
      'This is where intuition fails you.',
      'I am recalculating. Quietly.',
      'Expected loss now exceeds my fee.',
      'The chopper is the dominant strategy.',
    ],
    doomed: [
      'It is certain now. Mathematically.',
      'Nothing left to optimise.',
      'A solved problem. Unfortunately.',
      'I shall be leaving. It is only logical.',
    ],
    reply: [
      'Citation needed.',
      'That does not follow.',
      'Define "fine".',
      'Technically, no.',
      'Interesting hypothesis.',
      'Show your working.',
    ],
  },
  jj: {
    calm: [
      'Whatever you lot vote, I’m voting the other way.',
      'The crowd is usually late.',
      'I don’t read memos. I write them, badly.',
      'Safe is just slow with paperwork.',
      'I fly by feel.',
      'Show me a rule and I’ll show you a loophole.',
      'Everyone agrees? Red flag.',
      'I came aboard to shake things up.',
    ],
    tense: [
      'Now it gets interesting.',
      'The herd’s panicking. Good.',
      'Trust me. Or don’t. I won’t.',
      'I’ve got a hunch. Hold on.',
      'Nobody else will make this call. I will.',
      'Stay frosty.',
    ],
    doomed: [
      'Everyone running? I’m staying.',
      'Let the chopper fill up. I’m fine.',
      'Last man on deck. Suits me.',
      'Going down? Going out loud.',
    ],
    reply: [
      'Says who?',
      'Hard pass.',
      'Watch me.',
      'Not a chance.',
      'Rules are for other people.',
      'We’ll see.',
    ],
  },
  evan: {
    calm: [
      'I can tell you how you’ll all vote.',
      'It’s {big} to {small}. Again.',
      'Brian is going to vibe code. Shocking.',
      'I only back winners.',
      'People are just functions with opinions.',
      'I did this in my head on the gangway.',
      'Majority is the only metric.',
      'JJ is the only noise in my data.',
    ],
    tense: [
      'The room is about to swing. Watch.',
      'Tim will engineer. Michael will bolt.',
      'I’d fix this one. So will you.',
      'My model says somebody blinks.',
      'Two of you are about to leave.',
      'Don’t look at me. Look at the deck.',
    ],
    doomed: [
      'It’s over. I knew two flips ago.',
      'Take the money. That’s the answer.',
      'There is no clever move left.',
      'First one off wins. Excuse me.',
    ],
    reply: [
      'I knew you’d say that.',
      'Predictable.',
      'Already accounted for.',
      'Wrong, but nicely put.',
      'Obviously.',
      'I’m aware. I’m always aware.',
    ],
  },
};

const lastChat: Record<string, string> = {};
export function pickChatter(id: ManagerId, mood: ChatMood, crew: readonly ManagerId[] = MANAGER_IDS, aboard = crew.length): string {
  return pickFrom(CHATTER[id][mood], `${id}:${mood}`, lastChat, crew, aboard);
}
