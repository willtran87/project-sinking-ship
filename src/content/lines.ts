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
    pitch: 'Without him at the table, the Vibe vote loses its loudest voice.',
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
      'Approved under protest. Again.',
      'Paid to make it worse. Great.',
      'I am logging my objection.',
      'It works. I hate that it works.',
      'This will be my problem later.',
    ],
    paidFix: [
      'Fixed it right. You’re welcome.',
      'A real fix. In this economy.',
      'Closing this ticket with pride.',
      'That one stays fixed.',
      'Finally. Real engineering.',
      'See? Not that hard.',
    ],
    stiffed: [
      'Outvoted by a slide deck.',
      'Overruled by the loudest person in the channel.',
      'Adding this to my exit interview.',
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
      'Not a memory leak. A memory flood.',
      'I said this would happen. In writing.',
      'Git blame says it wasn’t me.',
      'Called it. In the design review.',
      'This is why we engineer things.',
      'That’s not a stack overflow. That’s a ship overflow.',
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
      'We went serverless. No servers. No hull.',
      'Shipping fast! Literally a ship!',
      'Kubernetes for the lifeboats. Huge.',
    ],
    paidPatch: [
      'Thrilled to announce: vibe coded!',
      'Prompted, shipped, posted. Synergy!',
      'Zero tests. Infinite vibes.',
      'AI fixed it. Repost for reach!',
      'Autoscaled that fix. To one.',
      'Shipped in one prompt!',
    ],
    paidFix: [
      'I’ve always been an engineering guy.',
      'Engineering? Love that for us.',
      'Posting this as a leadership lesson.',
      'Quality. That’s my brand now.',
      'Engineering is so underrated. By me.',
      'Infra is my passion now. Since today.',
    ],
    stiffed: [
      'You people hate velocity.',
      'Haters fear disruption.',
      'This is a growth opportunity. For you.',
      'Unfollowing all of you.',
      'The algorithm will remember this.',
      'You people are scared of the cloud.',
    ],
    leave: [
      'Humbled. Blessed. Boarding.',
      'Open to work. And to lifeboats.',
      'Exit announcement thread incoming!',
      'Migrating myself to the chopper region.',
    ],
    burst: [
      'Retrieval-augmented bailing!',
      'Here’s what flooding taught me:',
      'That’s a learning, not a leak.',
      'That’s just the data lake expanding.',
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
      'Zero downtime! Mostly zero.',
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
      'Booked it. Revenue is revenue.',
      'Commission secured.',
      '10x leverage, baby!',
      'Money now. Problems later. Deal.',
      'That’s what I call liquidity.',
    ],
    paidFix: [
      'I protect my upside.',
      'Fine. Long-term value. Ugh.',
      'Fixed. Billable either way.',
      'Engineering is just insurance.',
      'Fine. Protect the asset.',
      'Cheaper than drowning.',
    ],
    stiffed: [
      'I’ll remember that vote.',
      'No cut for me? Unacceptable.',
      'My lawyers will hear about this vote.',
      'Cute. Enjoy your principles.',
      'That vote just cost you.',
      'I’m renegotiating everything.',
    ],
    leave: [
      'git stash the cash.',
      'Counter-offer just cleared!',
      'I resign. Good luck with the water.',
      'Deal’s done. I’m gone.',
      'Pleasure doing business. Mostly mine.',
    ],
    burst: [
      'Your leak is now your problem.',
      'Not my bonus going down with it.',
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
      'Tape’s on. Write it down.',
      'New VP, new shortcut. Same hull.',
      'I’ll allow it. Once.',
      'It’ll hold. For a while.',
      'Mark it. We’ll be back.',
    ],
    paidFix: [
      'Welded. Don’t touch it.',
      'Proper job. Twenty years and still satisfying.',
      'Weld it once. Never think about it again.',
      'That’s how you fix a hull.',
      'Done properly. Next.',
      'Good. That one’s off my list.',
    ],
    stiffed: [
      'Your call. I’ll be at the pump.',
      'Nine reorgs taught me patience.',
      'Outvoted. I’ve seen worse quarters.',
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
      'I’ve survived four reorgs. This is just water.',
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
      'Approved. I’ll brief the board.',
      'We take the money. I take the risk.',
      'A tactical vibe. Just this once.',
      'Logged as debt. My debt.',
      'Scope cut. The leak stays in scope.',
    ],
    paidFix: [
      'Done properly. That’s the bar.',
      'That’s how we hit our quarter.',
      'Fixed. Put it in the all-hands slides.',
      'That’s what the roadmap called for.',
      'Fixed on my watch.',
      'One less risk on the register.',
    ],
    stiffed: [
      'The crew has spoken. I disagree.',
      'Disagree and commit. Mostly disagree.',
      'Escalating this. To myself.',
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
      'Let’s not boil the ocean. Let’s bail it.',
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
      'Short-term gain. Long-term variance.',
      'Statistically defensible. Barely.',
      'A calculated vibe.',
      'The odds allowed it.',
      'Rational. Not wise. Rational.',
    ],
    paidFix: [
      'As the maths required.',
      'A KPI that finally measured something real.',
      'Risk retired. Peer-reviewable.',
      'Variance reduced.',
      'One fewer bad card. Elegant.',
      'Quod erat demonstrandum.',
    ],
    stiffed: [
      'You voted against arithmetic.',
      'That OKR wasn’t falsifiable anyway.',
      'Correlation is not a strategy.',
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
      'We overfit to calm seas.',
      'Predicted. To one decimal place.',
      'As the base rate suggested.',
      'That was always in the deck.',
      'Update your priors, everyone.',
      'Classic buffer overflow. The buffer is the ocean.',
    ],
    sunk: [
      'Regression to the mean sea level.',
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
      'Less talk. More fixing.',
      'Unrealised gains are just water in the hull.',
      'Everyone’s long on vibes. I’m shorting the hull.',
      'Tech debt compounds faster than my portfolio.',
      'Give me the repo. Done by lunch.',
      'Skip the meeting. Grab a wrench.',
      'I’ll just write the function myself.',
      'I don’t need sign-off to bail water.',
      'Plan’s fine. Start already.',
    ],
    paidPatch: [
      'Shipped. Moving on.',
      'Bought low. Sold fast.',
      'Quick gains. The debt’s next quarter’s problem.',
      'Done beats debated.',
      'Unblocked. Next.',
      'Quick hack. Refactor later. Probably.',
    ],
    paidFix: [
      'Fixed it while you were voting.',
      'Long-term hold. Pays dividends.',
      'Blue-chip fix. Boring. Profitable.',
      'Done right, done once.',
      'Refactored. Fewer lines, fewer leaks.',
      'That’s how you get it done.',
    ],
    stiffed: [
      'Overruled. I’ll make it work anyway.',
      'Down today. Up on the next card.',
      'Market disagreed. Market’s wrong.',
      'Fine. I’ll pick up the next ticket.',
      'Lost the vote. Not the job.',
      'You debated. I’d have shipped.',
    ],
    leave: [
      'My part’s done. Heading out.',
      'Taking profits. Closing the position.',
      'Job finished. Clocking off.',
      'Merged my last PR. Signing out.',
      'Nothing left for me to fix. Bye.',
    ],
    burst: [
      'Right. Hands on it.',
      'That’s a margin call from the ocean.',
      'Market correction. A wet one.',
      'On it. Where’s the bucket?',
      'No panic. Just work.',
      'Stack trace says: water. On it.',
    ],
    sunk: [
      'Went down mid-commit.',
      'Should’ve set a stop-loss.',
      'Went to zero. Mid-commit.',
      'Should’ve moved faster.',
      'Glub. Ticket still open.',
      'Last one bailing. Figures.',
    ],
    port: [
      'Delivered. Told you.',
      'Held to maturity. Paid in full.',
      'Shipped and docked.',
      'Shipped. Closing the epic.',
      'Promised it. Did it.',
    ],
  },
  evan: {
    idle: [
      'Cold start. North Atlantic cold.',
      'Who gave the AI root on the bilge pumps?',
      'This hull isn’t in Terraform.',
      'Click-ops on a cruise ship. Bold.',
      'Is the lifeboat in a second region?',
      'No tests, no merge. No exceptions.',
      'Least privilege. Even for the captain.',
    ],
    paidPatch: [
      'Hotfix applied. Opening a ticket.',
      'No change request. Compliance will call.',
      'Paid. Raising a risk exception.',
      'Merged without review. I feel sick.',
      'Shipped. The drift is your problem.',
      'Paid. Filing a CVE for that patch.',
    ],
    paidFix: [
      'Reviewed, tested, merged.',
      'Audit-ready. Finally.',
      'Least privilege. Most paid.',
      'Fixed in code, not in the console.',
      'Root cause fixed. Not the symptom.',
      'Idempotent. Run it twice, still dry.',
    ],
    stiffed: [
      'Overruled by the vibe pipeline.',
      'Outvoted. Filing it as a known vulnerability.',
      'Our security certificate doesn’t cover this.',
      'Logged. The audit trail remembers.',
      'Nobody reads the runbook.',
      'Unreviewed. Unpaid. Unsurprised.',
    ],
    leave: [
      'Evacuating per the incident runbook.',
      'Failing over to the chopper.',
      'Draining traffic. That’s me.',
      'Revoking my own access. Bye.',
    ],
    burst: [
      'Classic watering hole attack.',
      'We air-gapped the hull. Water got in anyway.',
      'Unreviewed AI code. Classic outage.',
      'That’s a single point of failure.',
      'Paging on-call. Oh. That’s me.',
      'No rollback plan? Of course not.',
      'Unchecked input. Now the whole hull is overflowing.',
    ],
    sunk: [
      'Should have had a disaster recovery plan.',
      'Filing the incident report. Wetly.',
      'No backups. No hull. No surprise.',
      'Region down. Permanently.',
    ],
    port: [
      'No incidents. Well. Fewer incidents.',
      'Uptime held. Barely.',
      'Green across the board.',
      'Deployed and docked. Clean apply.',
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
  first: 'First time? Everyone votes at once, in secret. Only the winning side gets paid. Until someone vibe codes, Engineer pays a little more.',
  tight: 'One more medium or large vibe-coded leak dooms the ship. Expect most rivals to vote Engineer on those now; a small leak costs pay, not hull, so it still gets gambled on.',
  burst: 'A vibe-coded leak came back. When the hull runs out the ship sinks, and anyone aboard loses everything. The chopper has landed: one trip, for everyone who resigns together.',
  burstGone: 'A vibe-coded leak came back. When the hull runs out the ship sinks, and anyone aboard loses everything. The chopper has already flown: you are aboard to the end.',
  rich: 'Resigning banks your pay for good, but there is only one chopper. Staying earns more, if the ship holds.',
};

/** Small talk on the top deck while a vote is open, by how much trouble the ship is in. */
export type ChatMood = 'calm' | 'tense' | 'doomed' | 'reply';

export const CHATTER: Record<ManagerId, Record<ChatMood, string[]>> = {
  justin: {
    calm: [
      'The hull is a leaky abstraction.',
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
      'I don’t have the bandwidth to bail.',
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
      'We fine-tuned the hull on vibes.',
      'OKR one: stay above water.',
      'Vibes are immaculate today.',
      'The AI says we are fine!',
      'Ship it. Ship ALL of it.',
      'This is a 10x voyage, team.',
      'Leaks are just user feedback.',
      'I asked the model. It said yes.',
      'We are cloud-native now. Very cloud.',
      'Multi-cloud, multi-vibe, multi-ship.',
    ],
    tense: [
      'This is a real sea change for the business.',
      'Water is a growth signal.',
      'Just add more nodes to the hull!',
      'We pivot to submarine. Easy.',
      'Still bullish. Extremely bullish.',
      'The prompt needs more confidence.',
      'Overflow just means demand is high!',
      'Nobody panic, I have a thread on this.',
    ],
    doomed: [
      'Let’s do a deep dive. Not like that.',
      'Sinking is just scaling downward.',
      'One more prompt will fix it!',
      'Spin up another ship. It is elastic.',
      'This is fine. Great, even.',
    ],
    reply: ['Love the energy!', 'Have you tried Kubernetes?', 'Have you tried prompting harder?', 'That sounds like a you problem.', 'Let us circle back. Never.', 'Disagree and commit!'],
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
      'Runway? We have a helipad.',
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
      'Model drift? The whole ship is drifting.',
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
      'We moved from agile to waterfall. Literally.',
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
      'Floating point error. Emphasis on floating.',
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
      'Gradient descent. Mostly descent.',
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
      'Who’s blocking? I’ll unblock it.',
      'Be greedy when others are fearful. Bail when they’re greedy.',
      'AI stocks up 40%. Bilge pumps flat.',
      'The iceberg’s priced in.',
      'Stop drawing diagrams. Open the editor.',
      'I’d rather fix than vote.',
      'Pair with me. We’ll fix it live.',
      'Too many approvers on this ship.',
      'Decide. Then do.',
      'The crowd waits. I don’t.',
      'I came aboard to ship code.',
    ],
    tense: [
      'Now we move.',
      'Volatility’s up. Hazard pay’s my premium.',
      'Buy the dip. She’s been dipping all day.',
      'Less debate. More bailing.',
      'Give me the gnarly bug.',
      'Everyone’s frozen. I’m not.',
      'I’ll own this one.',
      'Debugger open. Bucket in hand.',
    ],
    doomed: [
      'Let’s rebase onto dry land.',
      'Catching a falling knife. With a bucket.',
      'Bagholders stay aboard. So do I. Job’s not done.',
      'Still one job left. Mine.',
      'Everyone’s leaving. I’m finishing.',
      'I’ll close it out.',
      'Last commit: don’t panic.',
    ],
    reply: [
      'Already on it.',
      'Priced in.',
      'Bearish take.',
      'Not financial advice.',
      'Then let’s go.',
      'Do it, then.',
      'Just code it.',
      'PR’s already up.',
      'Done.',
    ],
  },
  evan: {
    calm: [
      'That’s not phishing. That’s a whaling attack.',
      'Every vibe patch is an unreviewed commit.',
      'Who has admin on the lifeboats?',
      'Put the hull in version control.',
      'Tag your resources. Even the buckets.',
      'Vote’s trending {big} to {small}. I deploy with the majority.',
      'Brian’s pushing straight to main again.',
      'Did anyone pin the AI’s dependencies?',
      'Infrastructure as code. Not as tape.',
    ],
    tense: [
      'Attention is all you need. And a bucket.',
      'Assume breach. Assume flood.',
      'Check the blast radius first.',
      'This needs a rollback plan. Now.',
      'We’re over the error budget.',
      'Who changed prod without a plan?',
      'Tim will engineer. Michael will bolt.',
    ],
    doomed: [
      'The whole ship is salted. Like a good hash.',
      'Initiating failover. To the chopper.',
      'There’s no restore point for this.',
      'Declaring an incident. Goodbye.',
      'Rebuilding from scratch. Elsewhere.',
    ],
    reply: [
      'Did you verify that?',
      'Is that in code?',
      'Show me the diff.',
      'Where’s the test?',
      'That’s config drift.',
      'Needs a review.',
    ],
  },
};

const lastChat: Record<string, string> = {};
export function pickChatter(id: ManagerId, mood: ChatMood, crew: readonly ManagerId[] = MANAGER_IDS, aboard = crew.length): string {
  return pickFrom(CHATTER[id][mood], `${id}:${mood}`, lastChat, crew, aboard);
}
