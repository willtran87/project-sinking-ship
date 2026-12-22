import { PROFILES } from '../content/lines';
import { MANAGER_IDS as ALL_MANAGER_IDS, type ManagerId } from '../core/rules';
import { getSharedFunnelPuffs } from '../visuals/PixelWaterTextures';
import { TitleParallaxBackdrop, TitleParallaxTransform, shipHeave } from '../visuals/TitleParallaxBackdrop';
import { HullPourEffect } from '../visuals/HullPourEffect';
import { PixelSplash } from '../visuals/PixelSplash';
import { FrameTaskQueue } from './prefs';

/** Precomputed 256-entry gamma LUT (avoids 3× Math.pow per pixel across 72+ character sprites). */
export function buildGammaLut(gamma: number): Uint8Array {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    lut[i] = Math.min(255, Math.round(255 * Math.pow(i / 255, gamma)));
  }
  return lut;
}

const GAMMA_093_LUT = buildGammaLut(0.93);

/**
 * Thresholds semi-transparent alpha fringe and applies a gentle 0.93 gamma lift to non-dark
 * pixels in place using a precomputed LUT (bit-for-bit identical to per-pixel Math.pow).
 */
export function cleanSpriteRgbaInPlace(d: Uint8ClampedArray): void {
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 115) {
      d[i + 3] = 0;
      continue;
    }
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    if (luma > 26) {
      d[i] = GAMMA_093_LUT[r];
      d[i + 1] = GAMMA_093_LUT[g];
      d[i + 2] = GAMMA_093_LUT[b];
    }
    d[i + 3] = 255;
  }
}

export interface SplashCharHitbox {
  id: ManagerId;
  x: number;
  y: number;
  w: number;
  h: number;
  footX: number;
  footY: number;
  headX: number;
  headY: number;
}

const SPLASH_BANTER_LINES: Record<ManagerId, string[]> = {
  justin: [
    'I never asked to manage this.',
    'Can this meeting be a hotfix?',
    'Just let me write code. Please.',
    'I miss having a compiler.',
    'Root cause: leadership.',
    'My calendar is underwater too.',
    'One more 1:1 and I’m swimming.',
    'Tests pass. The hull does not.',
    'Git blame says it wasn’t me.',
    'I vote Engineer. Somebody has to.',
    'Outvoted by a slide deck. Again.',
    'That vibe code is coming back.',
    'Two vibe-coded leaks. I can count.',
    'Ties go to Engineer. Small mercies.',
    'I’d fix it myself if they let me.',
    'Who approved vibe coding here?',
    'Fine. I’ll run the meeting.',
    'This could have been a pull request.',
    'I was happier as an IC.',
    'Do I have to give feedback now?',
    'Is “no” a leadership principle?',
    'I’ll engineer it. Quietly. Alone.',
    'Promoted for fixing things. Ironic.',
    'Staff IC track has a helipad?',
    'I had a debugger once. I was happy.',
    'Managing: meetings about meetings.',
    'Can I delegate being in charge?',
    'Standup is a sit-down now. In water.',
    'I just wanted to refactor things.',
    'Please stop asking for my vision.',
    'My vision is: dry.',
    'I’d rather be on-call than on deck.',
    'Is there a ticket for this ocean?',
    'Do the right thing. Then hide.',
    'Engineering first. Feelings never.',
    'I wrote a design doc for the hull.',
    'Nobody read my design doc.',
    'Performance reviews? In this weather?',
    'I’m only here for the type safety.',
    'Let me guess. Another offsite.',
    'Somebody else lead. I’ll code.',
    'Leadership is a merge conflict.',
    'I blame the roadmap. And the sea.',
    'Estimates? It sinks when it sinks.',
    'I vote Engineer. Reluctantly. Loudly.',
    'Proper fix takes time. We have none.',
    'I didn’t sign up to inspire anyone.',
    'Could this deck be an email?',
  ],
  brian: [
    '12-part AI thread LIVE!',
    'Thrilled to announce...',
    'Humbled. Blessed. Boarding.',
    'This leak? It’s a growth story.',
    'Agree? Repost for reach!',
    'We’re not sinking, we’re pivoting!',
    'Powered by AI. Mostly vibes.',
    'Here’s what flooding taught me:',
    'Open to work. And to lifeboats.',
    'Hot take: water is just wet debt.',
    'Shipping fast! Literally a ship!',
    'Tag a founder who needs this.',
    'Edge computing. We’re literally on the edge.',
    'I vote Vibe. Always.',
    'The AI wrote it. Basically engineered.',
    'Burst? I call that a relaunch.',
    'Vibes autoscale. Hulls don’t.',
    'Selfie with the iceberg. Iconic.',
    'Our data lake is now the ocean.',
    'Sinking is just negative altitude.',
    'Works on my cluster!',
    'Leaks are user-generated water.',
    'Smash that lifeboat button!',
    'I asked the AI. It said we’re fine.',
    'Big news: we’re going serverless. And hull-less.',
    'Monetise the iceberg. Think about it.',
    'Kubernetes for the lifeboats. Think about it.',
    'We’re disrupting buoyancy.',
    'Cloud-first. Water a close second.',
    'Leak velocity is up and to the right!',
    'I call this “immersive onboarding”.',
    'Hot take: uptime is a mindset.',
    'Vibe code now, apologise in Q4.',
    'AI will un-sink us. Any day now.',
    'Failing fast! Sinking faster!',
    'Manifesting a dry quarter.',
    'Storytime: I once sank a startup.',
    'Microservices! Every leak its own service.',
    'Ship it! We’re on one!',
    'Our cloud bill is through the hull!',
    'Who needs engineers? We have prompts.',
    'I prompted the hull to hold.',
    'It’s not a leak. It’s a feature flag.',
    'We’re pre-rescue. Huge upside.',
    'Just add more nodes. To the hull.',
    'Infra as vibes. IaV. Coining it.',
    'Rebrand: S.S. Submersible.',
    'Like and subscribe before we sink!',
  ],
  michael: [
    'That seat has my name on it.',
    '10x leverage, baby!',
    'Counter-offer just cleared!',
    'Your leak is now your problem.',
    'Nothing personal. It’s comp.',
    'I don’t wade. I delegate.',
    'My recruiter is on speed dial.',
    'Hostile? I prefer “decisive”.',
    'I’ll match any offer. Then beat it.',
    'Synergy is for people who stay.',
    'Bank it. Resign. Bye.',
    'First burst and I resign.',
    'I vote with whoever’s winning.',
    'Unbanked pay is just a rumour.',
    'The chopper waits for no hull.',
    'You stay. I’ll send a postcard.',
    'I engineer when it threatens me.',
    'Always be closing. Hatches, too.',
    'What’s my number if she floats?',
    'I negotiated a dry exit clause.',
    'Loyalty vests in four years. Pass.',
    'Get it in writing. Then get out.',
    'Everything’s negotiable. Even tides.',
    'I close deals, not leaks.',
    'I’m here for the upside.',
    'Read the fine print. I wrote it.',
    'My exit is pre-negotiated.',
    'Retention bonus? Make it float.',
    'I’ve got another offer. Always.',
    'Sign here. Then swim.',
    'Let’s talk numbers, not water.',
    'Risk is for people without lawyers.',
    'I leave rooms before they flood.',
    'Top of the band or I walk.',
    'Equity doesn’t float. Cash does.',
    'I don’t fix. I restructure.',
    'Everyone has a price. Mine went up.',
    'The hull is someone’s liability.',
    'Win-win. I win twice.',
    'My golden parachute is a helicopter.',
    'I’m long on me. Short on boats.',
    'Close the deal. Close the door.',
    'That’s below my pay grade. Literally.',
    'Never fall in love with a ship.',
    'I bill by the wave.',
    'Vote now. Regret is extra.',
    'Call my agent. He’s on dry land.',
    'Fortune favours the first to leave.',
  ],
  travis: [
    'Easy now. One leak at a time.',
    'Steady. She’s held through worse.',
    'Slow is smooth. Smooth is dry.',
    'Somebody run the bilge. Calmly.',
    'I’ve seen worse. In 2009.',
    'It’s always DNS. Or the sea.',
    'That’s not code, that’s vibes.',
    'Uptime is a lifestyle, kid.',
    'One more vibe and she’s done for.',
    'Engineer it. We’ve got time. Barely.',
    'Three hull points. That’s all she’s got.',
    'The choppers can wait. Hull can’t.',
    'Vibes come back. Engineering doesn’t.',
    'I’ll vote Engineer when it matters.',
    'Last one down. That’ll be me.',
    'Breathe. Then check the gauges.',
    'No heroics. Just do it properly.',
    'Measure twice. Weld once.',
    'Panic is not a runbook.',
    'I’ll hold the pump. You hold the line.',
    'She lists fourteen degrees. Noted.',
    'Back in my day we had one pump.',
    'Keep your head. Keep your pay.',
    'Nobody move fast. Nobody break things.',
    'One hand for the ship. Always.',
    'She’s taking water. So we pump.',
    'Calm seas never taught anyone.',
    'Check it twice. Then trust it.',
    'I’ve patched worse with less.',
    'Log it, fix it, move on.',
    'The pump doesn’t care about hype.',
    'Good work is quiet work.',
    'No rush. Rushing floods decks.',
    'I’ll be here when the hype’s gone.',
    'Keep the lights on. Literally.',
    'A proper fix sleeps well.',
    'Runbook first. Opinions after.',
    'Steady hands, dry boots.',
    'Don’t fight the sea. Outlast it.',
    'Ships sink from shortcuts.',
    'I keep the old pump running.',
    'Listen to the hull. She’ll tell you.',
    'Small leaks first. Big talk later.',
    'Tighten it. Test it. Then tea.',
    'We do it right or we do it twice.',
    'Thirty years. Never lost a pump.',
    'Hold fast. This is the dull part.',
    'Mind the gauges, not the noise.',
  ],
  tim: [
    'This is your captain speaking.',
    'Steady as she goes, team.',
    'All hands to the backlog.',
    'The roadmap says we float.',
    'North star: the surface.',
    'I own the outcome. And the ship.',
    'We prioritise. Then we panic.',
    'Every leak gets an owner.',
    'I don’t abandon a roadmap.',
    'Stand-up is on the bridge today.',
    'Fourteen degrees. Still on plan.',
    'Hold your stations.',
    'A captain stays with her ship.',
    'Fix it early. Sleep at night.',
    'Scope is a hull. Don’t breach it.',
    'We ship on time. We float on time.',
    'Let’s align on a heading.',
    'Chopper’s for the crew. Not me.',
    'Who’s the owner of that leak?',
    'Captain’s log: morale is damp.',
    'I’ll take the last watch.',
    'Milestone one: don’t sink.',
    'Bring me options, not opinions.',
    'She’s my ship. All of her.',
    'Eyes on the hull count.',
    'No one left behind. Except me.',
    'That’s on the risk register.',
    'Course set. Questions later.',
    'I’ve steered worse launches.',
    'Engineer first. Celebrate after.',
    'The bridge is mine to the end.',
    'Good crews fix. Great crews fix early.',
    'Captain on deck. That’s me.',
    'Who owns this leak? I do.',
    'Stand-up is on the bridge.',
    'We float on schedule.',
    'Every leak gets a ticket.',
    'Hold the line. And the backlog.',
    'I’ve seen worse sprints.',
    'No one bails on my watch.',
    'The sea is a stakeholder.',
    'Morale is a deliverable.',
    'I asked for a status. Not a splash.',
    'We’re listing. We’re also aligned.',
    'That’s a P0 wave.',
    'Chart the course. Ship the fix.',
    'A calm captain, a calm crew.',
    'She’s my ship. Bugs and all.',
  ],
  girish: [
    'Statistically, this is a mistake.',
    'I ran the numbers. Twice.',
    'Expected value says: not yet.',
    'There’s a paper on exactly this.',
    'Interesting. Wrong, but interesting.',
    'The deck doesn’t lie. People do.',
    'Has anyone counted the cards?',
    'Greed is just bad arithmetic.',
    'I vote with the numbers.',
    'Let me model that quickly.',
    'Fourteen degrees. Precisely.',
    'There’s literature on sunk costs.',
    'Intuition is a rounding error.',
    'A fixed leak is a variable removed.',
    'The base rate here is poor.',
    'Three hull points. A small sample. Fatal.',
    'I’ll leave at the optimum.',
    'Correlation? No. Causation.',
    'Define “fine”.',
    'Show me your working.',
    'The chopper is a dominant strategy.',
    'One more vibe shifts the odds.',
    'I don’t gamble. I calculate.',
    'Probability is not an opinion.',
    'Update your priors.',
    'It’s all in chapter four.',
    'Hope is not a variable.',
    'The sea is indifferent to hype.',
    'Rational. Not wise. Rational.',
    'I’ve read about ships like this.',
    'Quod erat demonstrandum.',
    'Consider the null hypothesis: we sink.',
    'The base rate is poor.',
    'Has anyone counted the deck?',
    'Let me model that.',
    'Greed is bad arithmetic.',
    'Gut feeling is not a dataset.',
    'There’s literature on this.',
    'The numbers get my vote.',
    'One in three. I checked.',
    'Correlation. And also water.',
    'The evidence is rising. Literally.',
    'A leak fixed is a variable removed.',
    'Define “afloat”.',
    'I’m recalculating. Quietly.',
    'Peer review would have caught this.',
    'Sunk cost. In every sense.',
    'Footnote: we’re sinking.',
  ],
  jj: [
    'Less talk. More fixing.',
    'Bought the IPO. Of the ship, not the lifeboats.',
    'This ship trades at a hundred times earnings.',
    'Hype’s a bubble. So’s the bilge.',
    'Diversify. Bring two buckets.',
    'Market’s up. So’s the waterline.',
    'Not financial advice. Not nautical advice either.',
    'Bias for action, people.',
    'Skip the meeting. Open the editor.',
    'Working code beats perfect slides.',
    'Decide. Then do.',
    'I don’t wait for sign-off.',
    'Who’s blocking? I’ll unblock it.',
    'Too many approvers on this ship.',
    'The crowd waits. I don’t.',
    'I came aboard to ship.',
    'Momentum keeps her afloat.',
    'Spec’s fine. Start coding.',
    'Assign me the leak.',
    'Feature by lunch. Tests by brunch.',
    'Shades on. Editor open.',
    'Work the problem.',
    'Red tape floats. Ships don’t.',
    'Ship it, then iterate.',
    'Ask forgiveness. Bail water.',
    'Fix first. Commit message later.',
    'Give me the gnarly bug.',
    'No committee ever bailed a boat.',
    'Meeting adjourned. Grab a bucket.',
    'I read the plan. Now I’m doing it.',
    'Delete code. Fewer leaks.',
    'Talk is cheap. Water isn’t.',
    'I’ll own it.',
    'Unblocked. Next.',
    'Ticket closed. Next ticket.',
    'Nobody else moving? Fine.',
    'Pair with me. We’ll fix it live.',
    'Refactor the hull. Later.',
    'The fastest fix is the one you start.',
    'Let’s get it done.',
    'My calendar: code, code, chopper.',
    'Against the grain. On schedule.',
    'Process is optional. Results aren’t.',
    'Stop polishing the diagram.',
    'Hold my aviators. I’m going in.',
    'I commit. You comment.',
    'Less consensus, more progress.',
    'Debate later. Bail now.',
    'Hotfix branch is up.',
    'Someone has to move first.',
    'Ship the MVP. Then the lifeboat.',
    'Gets done or goes down.',
    'Promised it. Did it.',
    'Pushed. Done.',
  ],
  evan: [
    'Who gave the AI root on the bilge pumps?',
    'This hull isn’t in Terraform.',
    'Click-ops on a cruise ship. Bold.',
    'Is the lifeboat in a second region?',
    'No tests, no merge.',
    'Least privilege. Even at the buffet.',
    'Is the lifeboat behind MFA?',
    'Don’t click that lifeboat link. Phishing.',
    'Zero trust. Especially in tape.',
    'Rotate the chopper keys. Now.',
    'Backups are in the lifeboat. Encrypted.',
    'That prompt looks injected to me.',
    'I pre-read the incident runbook.',
    'Every vibe patch is an unreviewed commit.',
    'Put the hull in version control.',
    'Plan before apply. Always.',
    'Ran a plan. It says: sinking.',
    'Who has admin on the lifeboats?',
    'Infrastructure as code. Not as tape.',
    'Tag your resources, people.',
    'That bucket is public. Literally.',
    'Our state file is underwater.',
    'Pin your dependencies.',
    'Write the test first.',
    'Code review is a lifejacket.',
    'Secrets don’t belong in the bilge.',
    'Multi-region? Multi-lifeboat.',
    'The hull needs a health check.',
    'Autoscaling the bailing buckets.',
    'Alert fatigue is how ships sink.',
    'Read-only access. For everyone.',
    'Did anyone check the logs?',
    'Blast radius: whole ship.',
    'Roll back the last deploy.',
    'This is config drift. Wet config drift.',
    'Keep it simple. Keep it typed.',
    'Immutable infrastructure. Mutable hull.',
    'Least privilege, most lifejackets.',
    'Lint your prompts.',
    'Main is protected. The ship isn’t.',
    'Monitoring says: wet.',
    'One change at a time.',
    'Who wrote this without a test?',
    'Small PRs sink fewer ships.',
    'Encrypt everything. Including me.',
    'I’m on call. For the ocean.',
    'Patch the CVE, not the vibe.',
    'I’m not short. I’m efficient.',
  ],
};

type CharAnimFrameKey =
  | 'idle_0'
  | 'idle_breathe'
  | 'idle_blink'
  | 'walk_pass'
  | 'walk_1'
  | 'action_0'
  | 'action_pulse';

interface CharSpriteFrameSet {
  baseBodyHeight: number;
  right: Record<CharAnimFrameKey, HTMLCanvasElement>;
  left: Record<CharAnimFrameKey, HTMLCanvasElement>;
  /** Extra standing poses (arms crossed, on the phone, and so on), facing right and left. */
  poses: { right: HTMLCanvasElement[]; left: HTMLCanvasElement[] };
}

interface DeckActorState {
  id: ManagerId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facingLeft: boolean;
  walking: boolean;
  walkCycle: number;
  breathTimer: number;
  blinkTimer: number;
  nextBlinkIn: number;
  /** Which extra pose is being held (-1 for none), for how much longer, and when the next one is due. */
  poseIdx: number;
  poseTimer: number;
  nextPoseIn: number;
  actionTimer: number;
  nextActionIn: number;
  lookAtX: number | null;
  lookAtTimer: number;
  patrolWait: number;
  stationIdx: number;
  lastHitbox: SplashCharHitbox;
}

interface VaporWisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  life: number;
  maxLife: number;
  tint: 'steam' | 'funnel';
}

const CENTER_SPOTLIGHT_POS = { x: 1042, y: 486 };

const PERIMETER_STATIONS = [
  { minX: 786, maxX: 848, y: 522, defaultFaceLeft: false },
  { minX: 900, maxX: 952, y: 458, defaultFaceLeft: false },
  { minX: 1164, maxX: 1226, y: 482, defaultFaceLeft: true },
  // The two front spots stand at the deck's front edge, just behind the rim, which is drawn over them
  // (see drawDeckRim): their feet are hidden by it, which puts them at the front of the scene.
  { minX: 1098, maxX: 1134, y: 524, defaultFaceLeft: true },
  { minX: 1244, maxX: 1272, y: 452, defaultFaceLeft: true },
  { minX: 966, maxX: 996, y: 530, defaultFaceLeft: false },
  // Behind the helipad by the foot of the chopper ladder (the old spot here hung off the deck's front edge).
  { minX: 962, maxX: 992, y: 430, defaultFaceLeft: false },
];

/**
 * The front edge of the deck in the ship art (title_ship_layer.png), from the stern side to the bow:
 * the line where the planks meet the rim. Traced from the art.
 */
const DECK_FRONT_EDGE: Array<[number, number]> = [
  [560, 578], [680, 572], [752, 570], [772, 546], [800, 542], [830, 540], [870, 537], [896, 534],
  [920, 531], [968, 528], [1072, 517], [1096, 514], [1140, 509], [1160, 506], [1200, 498],
  [1232, 492], [1272, 481], [1300, 468], [1340, 456], [1376, 446],
];

/** How deep the band of rim and hull below the deck's front edge is (drawn again over the crew). */
const DECK_RIM_DEPTH = 36;

/** The deck surface (everything above its front edge), in ship-art coordinates. */
function deckSurfacePath(): Path2D {
  const p = new Path2D();
  p.moveTo(DECK_FRONT_EDGE[0][0], -400);
  for (const [x, y] of DECK_FRONT_EDGE) p.lineTo(x, y);
  p.lineTo(1376, -400);
  p.closePath();
  return p;
}

/**
 * Where the hull meets the sea, in ship-art coordinates, for the splashes as she heaves: the sunken
 * stern (thrown back, to the left), the middle of the hull, and the bow (thrown forward, to the right).
 */
const HULL_SPLASH_POINTS: Array<{ x: number; y: number; dir: number }> = [
  { x: 360, y: 625, dir: -1 },
  { x: 640, y: 686, dir: -1 },
  { x: 1215, y: 650, dir: 1 },
];

const EYE_COORDS: Record<
  ManagerId,
  { lx: number; lw: number; rx: number; rw: number; ey: number; lid: string; lash: string }
> = {
  justin: { lx: 43, lw: 6, rx: 55, rw: 6, ey: 33, lid: '#e6b494', lash: '#3b2114' },
  brian: { lx: 42, lw: 6, rx: 55, rw: 6, ey: 33, lid: '#c88d65', lash: '#27272a' },
  michael: { lx: 56, lw: 7, rx: 71, rw: 7, ey: 36, lid: '#c27d4f', lash: '#18181b' },
  travis: { lx: 46, lw: 6, rx: 60, rw: 6, ey: 30, lid: '#df9f78', lash: '#291811' },
  tim: { lx: 43, lw: 7, rx: 56, rw: 7, ey: 27, lid: '#eba77f', lash: '#3b2114' },
  // Girish's eyes sit behind his glasses: the lids stay inside the lenses.
  girish: { lx: 44, lw: 8, rx: 57, rw: 7, ey: 31, lid: '#b0703f', lash: '#2a1810' },
  jj: { lx: 43, lw: 7, rx: 57, rw: 6, ey: 25, lid: '#f0bb92', lash: '#4a2c1a' },
  evan: { lx: 43, lw: 7, rx: 57, rw: 6, ey: 31, lid: '#f2c39f', lash: '#3a2418' },
};

/**
 * Studio-Polished Layered Title Screen Stage:
 * - Uncluttered composition: zero tumbling cash/square confetti blocking the ship or characters.
 * - Soft atmospheric vapor wisps on funnels & brass steam vent.
 * - Theatrical radial spotlight pool + refined dual-hairline luminous floor halo & cardinal diamond pips
 *   for character selection (zero crusty sprite double-outlines, zero blocky stairstep bars).
 */
/** The title is designed on a fixed 16:9 frame that is scaled to fit the window, never re-arranged. */
export const FRAME_W = 1600;
export const FRAME_H = 900;
/** Scene pixels per design pixel: how tightly the camera sits on the ship. */
const CAMERA_ZOOM = 1.0;

/** Most of the frame's width that may be cropped to fill a window taller than 16:9. */
const MAX_SIDE_CROP = 0.1;

/**
 * Where the design frame sits in a window of this size, and how much it is scaled. Anchored to the
 * bottom, so the waves always meet the ship feed. In a window taller than 16:9 the frame is scaled up
 * to fill more of the height, cropping up to a tenth of its width off the left (behind the menu, so
 * the helicopter on the right is never cut); any height still left over goes to the sky.
 * `x` is negative when the left is cropped. `fixed` is false where the menu is laid out for a phone
 * (title.css below 901px) and the scene fills the band above it instead.
 * A portrait monitor wider than that is `stacked`: the whole frame, uncropped, across the bottom of
 * the window, and the menu in the sky above it (see title.ts), rather than beside a ship too small to see.
 */
export function titleFrame(
  cssW: number,
  cssH: number,
): { fixed: boolean; stacked: boolean; scale: number; x: number; y: number } {
  const byWidth = cssW / FRAME_W;
  const byHeight = cssH / FRAME_H;
  const fixed = cssW > 900 || (cssW >= 820 && cssW >= cssH);
  const stacked = fixed && cssH > cssW;
  const tall = byHeight > byWidth;
  const scale = stacked ? byWidth : tall ? Math.min(byHeight, byWidth / (1 - MAX_SIDE_CROP)) : byHeight;
  return {
    fixed,
    stacked,
    scale,
    x: tall && !stacked ? cssW - FRAME_W * scale : (cssW - FRAME_W * scale) / 2,
    y: cssH - FRAME_H * scale,
  };
}

/** How many extra pose sprites each manager has (files named `<id>_p0.png` and up). */
const EXTRA_POSES = 6;

/** Short comebacks, in each manager's own voice, for whoever just spoke. */
const RETORTS: Record<ManagerId, string[]> = {
  justin: [
    'Can we not?',
    'I’ll add it to the backlog.',
    'That’s not how any of this works.',
    'Sigh.',
    'Is this a meeting now?',
    'Put it in a ticket.',
    'I’m choosing not to hear that.',
    'Hard pass.',
    'Not in scope.',
    'Let’s not and say we did.',
    'Take it up with leadership. Oh no.',
    'I need a compiler, not this.',
    'Okay. Deep breath.',
    'File a bug.',
  ],
  brian: [
    'Love that energy!',
    'Great point. Reposting.',
    'Let’s take that viral.',
    'Big if true!',
    'Hard agree. I think.',
    'Let’s containerise that.',
    'So inspiring. Anyway.',
    'Say more. On camera.',
    'That’s content!',
    'Ooh, quotable.',
    'Circling back with vibes.',
    'Yes, and… vibe code.',
    'Ship it to prod!',
    'Put it in the cloud!',
  ],
  michael: [
    'Bold.',
    'What’s in it for me?',
    'Says you.',
    'Put it in writing.',
    'That’s a you problem.',
    'Noted. Not binding.',
    'Talk to my recruiter.',
    'Counter-offer?',
    'Not at that price.',
    'I’ll take it under advisement.',
    'Cute.',
    'Run it past legal.',
    'I’ve heard better pitches.',
    'Pass.',
  ],
  travis: [
    'Easy.',
    'Steady on.',
    'We’ll see.',
    'Noted.',
    'One thing at a time.',
    'Let it settle.',
    'Mm. Check the gauges.',
    'Mm.',
    'Could be.',
    'Patience.',
    'Let’s check first.',
    'Hold that thought.',
    'After the pump.',
    'Calmly, now.',
  ],
  tim: [
    'Noted, sailor.',
    'Take it offline.',
    'Is that on the roadmap?',
    'Hold that course.',
    'Bring me options.',
    'Aye. Next item.',
    'Not on my bridge.',
    'Log it.',
    'Park that.',
    'Course set.',
    'I’ll own that.',
    'After the stand-up.',
    'That’s an order. Sort of.',
    'Aligned. Mostly.',
  ],
  girish: [
    'Citation needed.',
    'That doesn’t follow.',
    'Define “fine”.',
    'Technically, no.',
    'Interesting hypothesis.',
    'Show your working.',
    'Unfalsifiable.',
    'Have you counted?',
    'Hm. Doubtful.',
    'In theory.',
    'The data disagree.',
    'Non sequitur.',
    'I’d want a source.',
    'Statistically unlikely.',
  ],
  jj: [
    'Already on it.',
    'Priced in.',
    'Bearish take.',
    'Not financial advice.',
    'Then let’s go.',
    'Do it, then.',
    'Less talk.',
    'Done.',
    'Ship it.',
    'PR’s up.',
    'Merged.',
    'Show me, don’t tell me.',
    'Coding it now.',
    'Skip to the code.',
    'Noted. Moving on.',
    'Fine. I’ll do it.',
    'Clock’s running.',
  ],
  evan: [
    'Did you verify that?',
    'Show me the diff.',
    'Where’s the test?',
    'Sounds like phishing.',
    'Access denied.',
    'Needs a review.',
    'Is that in code?',
    'Not in prod.',
    'Revert that.',
    'Check the logs.',
    'That’s drift.',
    'Plan first.',
    'Rejected. Add tests.',
    'Not without MFA.',
  ],
};

/** Rows trimmed off the top of the helicopter sprite before it is drawn. */
const HELI_CROP_TOP = 20;
/** Centre and blade length of the tail rotor, in pixels of the cropped helicopter sprite. */
const TAIL_ROTOR = { x: 423.5, y: 82 - HELI_CROP_TOP, radius: 28 };

export class TitleSplashAnimator {
  private wrapEl: HTMLElement | null = null;
  private stageCanvas: HTMLCanvasElement;
  private stageCtx: CanvasRenderingContext2D | null = null;
  /**
   * The stage's size on screen, in CSS pixels, measured only when it changes (see syncSize). Reading
   * an element's size makes the browser lay out the page there and then, and this is needed every frame.
   */
  private cssW = 0;
  private cssH = 0;
  private sizeDirty = true;
  private resizeObs = new ResizeObserver(() => (this.sizeDirty = true));

  private bgImg: HTMLImageElement;
  private lightsImg: HTMLImageElement;
  private aiSignImg: HTMLImageElement;
  private sirensImg: HTMLImageElement;
  private lightsLoaded = false;
  private aiSignLoaded = false;
  private sirensLoaded = false;
  /** The deck's surface, to keep reflections and shadows on it (see deckSurfacePath). */
  private deckSurface = deckSurfacePath();
  /**
   * The ship's rim and upper hull along the deck's front edge, cropped tightly to its active
   * bounding box (816x368 instead of full 1376x768) and drawn again after the crew.
   */
  private deckRim: { canvas: HTMLCanvasElement; x: number; y: number } | null = null;
  private assetsStarted = false;
  private disposed = false;
  private workQueue = new FrameTaskQueue(6);
  /** White water where the hull slaps the sea (the same pixel splashes as in a voyage). */
  private splashes = new PixelSplash();
  /** Which way her heave was last going, to catch the moment she bottoms out; and the next small slap. */
  private heaveDir = 0;
  private lastHeave = 0;
  private nextSlap = 0;
  private reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  private bgLoaded = false;

  private heliCanvas: HTMLCanvasElement | null = null;
  private charFrames: Partial<Record<ManagerId, CharSpriteFrameSet>> = {};
  private actors: Record<ManagerId, DeckActorState>;

  private rafId: number | null = null;
  private running = false;
  private startTime = performance.now();
  private lastFrameTime = performance.now();

  private selectedId: ManagerId = 'justin';
  private hoveredId: ManagerId | null = null;
  private inspectArtOnly = false;
  private dimmedPanelMode = false;

  private spotlightCurrX = CENTER_SPOTLIGHT_POS.x;
  private spotlightCurrY = CENTER_SPOTLIGHT_POS.y;

  private launchDiveActive = false;
  private launchDiveProgress = 0;
  private launchDiveDoneCb: (() => void) | null = null;

  private craneInActive = false;
  private craneInProgress = 1;
  private craneInDuration = 2.35;

  private wisps: VaporWisp[] = [];
  private emitAccum = 0;

  private activeBark: {
    id: ManagerId;
    text: string;
    timer: number;
    maxTimer: number;
    reply?: boolean;
    nameStr?: string;
    nameW?: number;
    copyW?: number;
  } | null = null;
  private banterCooldown = 1.4;
  private banterTurnIdx = 0;

  private viewScale = 1;
  private viewOffsetX = 0;
  private viewOffsetY = 0;
  private parallax = new TitleParallaxBackdrop();
  private hullPour = new HullPourEffect();
  private lastParallaxTr: TitleParallaxTransform = {
    shipOffsetX: 0,
    shipOffsetY: 0,
    shipRollRad: 0,
    pxBase: 0,
    pyBase: 0,
  };
  private windowPointerListener: (e: PointerEvent) => void;

  constructor(
    private onClickCharacter?: (id: ManagerId) => void,
    private onHoverCharacter?: (id: ManagerId | null) => void,
  ) {
    this.stageCanvas = document.createElement('canvas');
    this.stageCanvas.className = 'ts-stage-canvas';
    this.stageCtx = this.stageCanvas.getContext('2d', { alpha: false });

    this.windowPointerListener = (e: PointerEvent) => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      this.parallax.setNormalizedPointer((e.clientX / w - 0.5) * 2, (e.clientY / h - 0.5) * 2);
    };

    this.bgImg = new Image();
    this.lightsImg = new Image();
    this.aiSignImg = new Image();
    this.sirensImg = new Image();

    this.actors = this.createInitialActors('justin');
  }

  /** Lazily kick off ship/sprite image loads & time-sliced preprocessing once Title is needed or warmed. */
  public warm(): void {
    if (this.assetsStarted || this.disposed) return;
    this.assetsStarted = true;

    this.bgImg.onload = () => {
      if (this.disposed) return;
      this.bgLoaded = true;
      this.workQueue.enqueue(() => {
        if (!this.disposed) this.deckRim = this.buildDeckRim(this.bgImg);
      });
    };
    this.bgImg.src = 'assets/world/title_ship_hull.webp?v=3';

    this.lightsImg.onload = () => {
      if (this.disposed) return;
      this.lightsLoaded = true;
      this.workQueue.enqueue(() => {
        if (!this.disposed) this.sternWindows = this.findSternWindows(this.lightsImg, 189, 269);
      });
    };
    this.lightsImg.src = 'assets/world/title_ship_lights.webp?v=3';

    this.aiSignImg.onload = () => {
      this.aiSignLoaded = true;
    };
    this.aiSignImg.src = 'assets/world/title_ship_ai.webp?v=2';

    this.sirensImg.onload = () => {
      this.sirensLoaded = true;
    };
    this.sirensImg.src = 'assets/world/title_ship_sirens.webp?v=2';

    this.workQueue.enqueue(() => {
      if (!this.disposed) this.hullPour.ensureBuilt();
    });

    this.loadTransparentSpriteAssets();
  }

  private createInitialActors(selected: ManagerId): Record<ManagerId, DeckActorState> {
    const out = {} as Record<ManagerId, DeckActorState>;
    let stIdx = 0;
    ALL_MANAGER_IDS.forEach((id, idx) => {
      const isSel = id === selected;
      const st = PERIMETER_STATIONS[stIdx % PERIMETER_STATIONS.length];
      if (!isSel) stIdx++;
      const startX = isSel ? CENTER_SPOTLIGHT_POS.x : (st.minX + st.maxX) * 0.5;
      const startY = isSel ? CENTER_SPOTLIGHT_POS.y : st.y;
      out[id] = {
        id,
        x: startX,
        y: startY,
        targetX: startX,
        targetY: startY,
        facingLeft: isSel ? false : st.defaultFaceLeft,
        walking: false,
        walkCycle: idx * 0.9,
        breathTimer: idx * 1.1,
        blinkTimer: 0,
        nextBlinkIn: 1.6 + idx * 0.85,
        poseIdx: -1,
        poseTimer: 0,
        nextPoseIn: 2.5 + idx * 1.7,
        actionTimer: isSel ? 1.8 : 0,
        nextActionIn: 1.6 + idx * 1.4,
        lookAtX: null,
        lookAtTimer: 0,
        patrolWait: 2.0 + idx * 1.1,
        stationIdx: Math.max(0, stIdx - 1),
        lastHitbox: {
          id,
          x: startX - 48,
          y: startY - 170,
          w: 96,
          h: 174,
          footX: startX,
          footY: startY,
          headX: startX,
          headY: startY - 166,
        },
      };
    });
    return out;
  }

  private assignDeckTargets(selected: ManagerId): void {
    let stIdx = 0;
    for (const id of ALL_MANAGER_IDS) {
      const actor = this.actors[id];
      if (id === selected) {
        actor.targetX = CENTER_SPOTLIGHT_POS.x;
        actor.targetY = CENTER_SPOTLIGHT_POS.y;
        actor.actionTimer = 2.0;
      } else {
        const st = PERIMETER_STATIONS[stIdx % PERIMETER_STATIONS.length];
        actor.stationIdx = stIdx % PERIMETER_STATIONS.length;
        stIdx++;
        if (actor.x < st.minX - 10 || actor.x > st.maxX + 10 || Math.abs(actor.y - st.y) > 12) {
          actor.targetX = Math.round((st.minX + st.maxX) * 0.5);
          actor.targetY = st.y;
        }
      }
    }
  }

  private notifyRivalsToLookAt(focusId: ManagerId): void {
    const focusActor = this.actors[focusId];
    if (!focusActor) return;
    for (const id of ALL_MANAGER_IDS) {
      if (id === focusId) continue;
      this.actors[id].lookAtX = focusActor.x;
      this.actors[id].lookAtTimer = 1.4;
    }
  }

  private loadTransparentSpriteAssets(): void {
    const heliImg = new Image();
    heliImg.onload = () => {
      this.workQueue.enqueue(() => {
        if (!this.disposed) this.heliCanvas = this.cleanTransparentSprite(heliImg, { cropTopPx: HELI_CROP_TOP });
      });
    };
    heliImg.src = 'assets/sprites/helicopter.webp';

    for (const id of ALL_MANAGER_IDS) {
      Promise.all([
        this.loadImg(`assets/sprites/${id}_0.webp`),
        this.loadImg(`assets/sprites/${id}_1.webp`),
        this.loadImg(`assets/sprites/${id}_2.webp`),
      ])
        .then(([img0, img1, img2]) => {
          if (this.disposed) return;
          this.workQueue.enqueue(() => {
            if (this.disposed) return;
            const set = this.buildCharacterFrameSet(id, img0, img1, img2);
            this.charFrames[id] = set;
            // Extra poses load separately and process time-sliced so 60 fps stays smooth.
            for (let n = 0; n < EXTRA_POSES; n++) {
              this.loadImg(`assets/sprites/${id}_p${n}.webp`)
                .then((img) => {
                  if (this.disposed) return;
                  this.workQueue.enqueue(() => {
                    if (this.disposed) return;
                    const right = this.padTopCanvas(this.cleanTransparentSprite(img), 6);
                    set.poses.right.push(right);
                    set.poses.left.push(this.flipCanvasHorizontal(right));
                  });
                })
                .catch(() => undefined);
            }
          });
        })
        .catch(() => {
          // Graceful no-op if asset still loading
        });
    }
  }

  private loadImg(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  private cleanTransparentSprite(
    img: HTMLImageElement,
    opts?: { cropTopPx?: number },
  ): HTMLCanvasElement {
    const cropTop = opts?.cropTopPx ?? 0;
    const w = img.naturalWidth || img.width;
    const h = Math.max(1, (img.naturalHeight || img.height) - cropTop);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, cropTop, w, h, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    cleanSpriteRgbaInPlace(imgData.data);
    ctx.putImageData(imgData, 0, 0);
    return c;
  }

  private buildCharacterFrameSet(
    id: ManagerId,
    img0: HTMLImageElement,
    img1: HTMLImageElement,
    img2: HTMLImageElement,
  ): CharSpriteFrameSet {
    const idle0 = this.padTopCanvas(this.cleanTransparentSprite(img0), 6);
    const walk1 = this.padTopCanvas(this.cleanTransparentSprite(img1), 6);
    const act0 = this.padTopCanvas(this.cleanTransparentSprite(img2), 6);

    const idleBreathe = this.buildPixelWarpFrame(idle0, (x, y, w, h) => {
      if (y > h - 54) return [0, 0];
      const dy = y < h - 92 ? -2 : -1;
      const dx = y > 54 && y < 146 ? (x < w * 0.5 ? -1 : 1) : 0;
      return [dx, dy];
    });

    const idleBlink = this.buildEyeBlinkFrame(idle0, id, 6);
    const walkPass = this.buildPassingStrideFrame(idle0, walk1);

    const actionPulse = this.buildPixelWarpFrame(act0, (x, y, w, h) => {
      if (y > h - 58) return [0, 0];
      const upperSide = x > w * 0.52 || x < w * 0.25;
      const dy = upperSide && y < h * 0.58 ? -4 : -2;
      return [0, dy];
    });

    const right: Record<CharAnimFrameKey, HTMLCanvasElement> = {
      idle_0: idle0,
      idle_breathe: idleBreathe,
      idle_blink: idleBlink,
      walk_pass: walkPass,
      walk_1: walk1,
      action_0: act0,
      action_pulse: actionPulse,
    };

    const left = {} as Record<CharAnimFrameKey, HTMLCanvasElement>;
    (Object.keys(right) as CharAnimFrameKey[]).forEach((k) => {
      left[k] = this.flipCanvasHorizontal(right[k]);
    });

    return {
      baseBodyHeight: idle0.height,
      right,
      left,
      poses: { right: [], left: [] },
    };
  }

  private padTopCanvas(src: HTMLCanvasElement, padTop: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height + padTop;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, padTop);
    return c;
  }

  private flipCanvasHorizontal(src: HTMLCanvasElement): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.translate(src.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0);
    return c;
  }

  private buildPixelWarpFrame(
    base: HTMLCanvasElement,
    dispFn: (x: number, y: number, w: number, h: number) => [number, number],
  ): HTMLCanvasElement {
    const w = base.width;
    const h = base.height;
    const sctx = base.getContext('2d', { willReadFrequently: true })!;
    const sData = sctx.getImageData(0, 0, w, h).data;

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const dctx = out.getContext('2d', { willReadFrequently: true })!;
    const dImg = dctx.createImageData(w, h);
    const dst = dImg.data;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const [dx, dy] = dispFn(x, y, w, h);
        const sx = Math.round(x - dx);
        const sy = Math.round(y - dy);
        if (sx < 0 || sx >= w || sy < 0 || sy >= h) continue;
        const si = (sy * w + sx) * 4;
        if (sData[si + 3] === 0) continue;
        const di = (y * w + x) * 4;
        dst[di] = sData[si];
        dst[di + 1] = sData[si + 1];
        dst[di + 2] = sData[si + 2];
        dst[di + 3] = 255;
      }
    }
    dctx.putImageData(dImg, 0, 0);
    return out;
  }

  private buildPassingStrideFrame(
    idle0: HTMLCanvasElement,
    walk1: HTMLCanvasElement,
  ): HTMLCanvasElement {
    const w = Math.max(idle0.width, walk1.width);
    const h = Math.max(idle0.height, walk1.height);
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    const waistY = Math.round(h * 0.52);
    ctx.drawImage(
      walk1,
      0,
      0,
      walk1.width,
      waistY,
      Math.round((w - walk1.width) * 0.5),
      -1,
      walk1.width,
      waistY,
    );
    ctx.drawImage(
      idle0,
      0,
      waistY,
      idle0.width,
      idle0.height - waistY,
      Math.round((w - idle0.width) * 0.5),
      waistY - 2,
      idle0.width,
      idle0.height - waistY,
    );
    return out;
  }

  private buildEyeBlinkFrame(
    base: HTMLCanvasElement,
    id: ManagerId,
    topPad: number,
  ): HTMLCanvasElement {
    const out = document.createElement('canvas');
    out.width = base.width;
    out.height = base.height;
    const ctx = out.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(base, 0, 0);

    const ec = EYE_COORDS[id];
    const y0 = ec.ey + topPad;
    ctx.fillStyle = ec.lid;
    ctx.fillRect(ec.lx, y0, ec.lw, 3);
    ctx.fillRect(ec.rx, y0, ec.rw, 3);
    ctx.fillStyle = ec.lash;
    ctx.fillRect(ec.lx, y0 + 3, ec.lw, 1);
    ctx.fillRect(ec.rx, y0 + 3, ec.rw, 1);
    return out;
  }

  public mount(
    container: HTMLElement,
    opts: {
      selectedId: ManagerId;
      inspectArtOnly: boolean;
      dimmedPanelMode: boolean;
    },
  ): void {
    this.warm();
    const prevSelected = this.selectedId;
    if (this.wrapEl !== container) {
      if (this.wrapEl) this.resizeObs.unobserve(this.wrapEl);
      this.resizeObs.observe(container);
    }
    this.wrapEl = container;
    this.sizeDirty = true;
    this.selectedId = opts.selectedId;
    this.inspectArtOnly = opts.inspectArtOnly;
    this.dimmedPanelMode = opts.dimmedPanelMode;
    this.launchDiveActive = false;
    this.launchDiveProgress = 0;
    this.launchDiveDoneCb = null;

    if (this.stageCanvas.parentElement !== container) {
      container.prepend(this.stageCanvas);
    }

    this.stageCanvas.classList.toggle('dimmed', opts.dimmedPanelMode);
    this.assignDeckTargets(opts.selectedId);

    if (prevSelected !== opts.selectedId) {
      this.notifyRivalsToLookAt(opts.selectedId);
      this.triggerCharacterBark(opts.selectedId);
    }

    this.syncSize();
    this.start();
  }

  public playLaunchDive(onComplete: () => void): void {
    if (this.launchDiveActive) return;
    this.launchDiveActive = true;
    this.launchDiveProgress = 0;
    this.launchDiveDoneCb = onComplete;
  }

  /**
   * Beat 4 of the Cold Open: starts framed high on the hovering extraction chopper and crescent moon,
   * then smoothly cranes down onto the listing deck over `durationSec`.
   */
  public playChopperCraneIn(durationSec = 2.35): void {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.craneInActive = false;
      this.craneInProgress = 1;
      return;
    }
    this.craneInActive = true;
    this.craneInProgress = 0;
    this.craneInDuration = Math.max(0.4, durationSec);
  }

  private answerBack(speaker: ManagerId): void {
    const from = this.actors[speaker];
    if (!from) return;
    let nearest: ManagerId | null = null;
    let best = Infinity;
    for (const id of ALL_MANAGER_IDS) {
      if (id === speaker) continue;
      const d = Math.abs(this.actors[id].x - from.x);
      if (d < best) {
        best = d;
        nearest = id;
      }
    }
    if (!nearest) return;
    this.notifyRivalsToLookAt(speaker);
    const pool = RETORTS[nearest];
    let line = pool[Math.floor(Math.random() * pool.length)];
    if (line === this.lastRetort) line = pool[(pool.indexOf(line) + 1) % pool.length];
    this.lastRetort = line;
    this.activeBark = { id: nearest, text: line, timer: 0, maxTimer: 1.9, reply: true };
    this.banterCooldown = 3.2;
    this.actors[nearest].actionTimer = Math.max(this.actors[nearest].actionTimer, 1.2);
  }
  private lastRetort = '';

  /** Put a manager into a random extra pose (never the one they just held) for `seconds`. */
  private strikePose(actor: DeckActorState, seconds: number): void {
    const count = this.charFrames[actor.id]?.poses.right.length ?? 0;
    if (count === 0 || actor.walking) return;
    let next = Math.floor(Math.random() * count);
    if (count > 1 && next === this.lastPose[actor.id]) next = (next + 1) % count;
    this.lastPose[actor.id] = next;
    actor.poseIdx = next;
    actor.poseTimer = seconds;
  }
  private lastPose: Partial<Record<ManagerId, number>> = {};

  private barkBags: Partial<Record<ManagerId, string[]>> = {};
  private lastBarkLine: Partial<Record<ManagerId, string>> = {};

  public triggerCharacterBark(id: ManagerId): void {
    // Draw from a shuffled bag per character so no line repeats until all have been said.
    let bag = this.barkBags[id];
    if (!bag || bag.length === 0) {
      bag = [...SPLASH_BANTER_LINES[id]];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      // Don't open a fresh bag with the line that was just on screen.
      if (bag.length > 1 && bag[bag.length - 1] === this.lastBarkLine[id]) {
        [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
      }
      this.barkBags[id] = bag;
    }
    const line = bag.pop()!;
    this.lastBarkLine[id] = line;
    this.activeBark = {
      id,
      text: line,
      timer: 0,
      maxTimer: 2.8,
    };
    this.banterCooldown = 3.6;
    if (this.actors[id]) {
      this.actors[id].actionTimer = Math.max(this.actors[id].actionTimer, 1.8);
      // Half the time, speak from one of the extra poses instead of the usual gesture.
      if (Math.random() < 0.5) this.strikePose(this.actors[id], 2.8);
      else this.actors[id].poseIdx = -1;
    }
  }

  public handlePointerMove(clientX: number, clientY: number): ManagerId | null {
    if (this.dimmedPanelMode || this.launchDiveActive) {
      this.setHovered(null);
      return null;
    }
    const pt = this.clientToImageCoords(clientX, clientY);
    if (!pt) {
      this.setHovered(null);
      return null;
    }
    const sorted = Object.values(this.actors).sort((a, b) => b.y - a.y);
    for (const actor of sorted) {
      const hb = actor.lastHitbox;
      if (pt.x >= hb.x && pt.x <= hb.x + hb.w && pt.y >= hb.y && pt.y <= hb.y + hb.h) {
        this.setHovered(hb.id);
        return hb.id;
      }
    }
    this.setHovered(null);
    return null;
  }

  public handlePointerClick(clientX: number, clientY: number): boolean {
    if (this.dimmedPanelMode || this.launchDiveActive) return false;
    const hit = this.handlePointerMove(clientX, clientY);
    if (hit) {
      this.notifyRivalsToLookAt(hit);
      this.triggerCharacterBark(hit);
      if (!this.inspectArtOnly) {
        this.onClickCharacter?.(hit);
      } else {
        this.selectedId = hit;
        this.assignDeckTargets(hit);
      }
      return true;
    }
    return false;
  }

  private setHovered(id: ManagerId | null): void {
    if (this.hoveredId === id) return;
    this.hoveredId = id;
    if (id) {
      this.notifyRivalsToLookAt(id);
      this.triggerCharacterBark(id);
    }
    this.onHoverCharacter?.(id);
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    window.addEventListener('pointermove', this.windowPointerListener, { passive: true });
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;
      this.renderFrame((now - this.startTime) / 1000, dt);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public stop(): void {
    this.running = false;
    window.removeEventListener('pointermove', this.windowPointerListener);
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /** Cleanly stop loops, observers, queued work, and release offscreen canvases. */
  public dispose(): void {
    this.disposed = true;
    this.stop();
    this.workQueue.dispose();
    this.resizeObs.disconnect();
    this.hullPour.dispose();
    if (this.deckRim) {
      this.deckRim.canvas.width = 0;
      this.deckRim.canvas.height = 0;
      this.deckRim = null;
    }
    if (this.heliCanvas) {
      this.heliCanvas.width = 0;
      this.heliCanvas.height = 0;
      this.heliCanvas = null;
    }
    for (const set of Object.values(this.charFrames)) {
      if (!set) continue;
      for (const c of Object.values(set.right)) {
        c.width = 0;
        c.height = 0;
      }
      for (const c of Object.values(set.left)) {
        c.width = 0;
        c.height = 0;
      }
      for (const c of set.poses.right) {
        c.width = 0;
        c.height = 0;
      }
      for (const c of set.poses.left) {
        c.width = 0;
        c.height = 0;
      }
    }
    this.charFrames = {};
    this.stageCanvas.width = 0;
    this.stageCanvas.height = 0;
    this.wrapEl = null;
  }

  private clientToImageCoords(clientX: number, clientY: number): { x: number; y: number } | null {
    if (!this.wrapEl) return null;
    const rect = this.wrapEl.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    const ix =
      (lx - this.viewOffsetX) / Math.max(0.001, this.viewScale) -
      this.lastParallaxTr.shipOffsetX;
    const iy =
      (ly - this.viewOffsetY) / Math.max(0.001, this.viewScale) -
      this.lastParallaxTr.shipOffsetY;
    if (ix < 0 || ix > 1376 || iy < 0 || iy > 768) return null;
    return { x: ix, y: iy };
  }

  private syncSize(): void {
    if (!this.wrapEl) return;
    if (this.sizeDirty) {
      this.sizeDirty = false;
      this.cssW = Math.max(320, this.wrapEl.clientWidth || window.innerWidth);
      this.cssH = Math.max(240, this.wrapEl.clientHeight || window.innerHeight);
    }
    const cssW = this.cssW;
    const cssH = this.cssH;
    // One canvas pixel per screen pixel. (This used to be forced up to 1.5x on ordinary screens and
    // then squeezed back down by the browser without filtering, which blurred fine detail.)
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));

    const imgW = 1376;
    const imgH = 768;
    if (this.inspectArtOnly) {
      this.viewScale = Math.min(cssW / imgW, cssH / imgH);
      this.viewOffsetX = Math.round((cssW - imgW * this.viewScale) * 0.5);
      // Anchored to the bottom, so the waves meet the bottom edge; a taller window gets more sky.
      this.viewOffsetY = Math.round(cssH - imgH * this.viewScale);
    } else {
      const frame = titleFrame(cssW, cssH);
      if (frame.fixed) {
        // One composition at every window size: the camera is tied to the 16:9 design frame.
        this.viewScale = frame.scale * CAMERA_ZOOM;
        this.viewOffsetX = Math.round(frame.x + FRAME_W * frame.scale - 1384 * this.viewScale);
        this.viewOffsetY = Math.round(frame.y + FRAME_H * frame.scale - (imgH - 34) * this.viewScale);
      } else {
        // Phones and very narrow windows: fill the screen behind a full-width menu.
        this.viewScale = Math.max(cssW / imgW, cssH / imgH) * 1.045;
        this.viewOffsetX = Math.round((cssW - imgW * this.viewScale) * 0.62);
        this.viewOffsetY = Math.round((cssH - imgH * this.viewScale) * 0.5);
      }
    }
    this.parallax.setExtents(
      -this.viewOffsetX / this.viewScale - (this.craneInActive ? 320 : 40),
      Math.min(-this.viewOffsetY / this.viewScale - 40, this.craneInActive ? -360 : -70),
      (cssW - this.viewOffsetX) / this.viewScale + (this.craneInActive ? 320 : 40),
    );

    const fbW = Math.round(cssW * dpr);
    const fbH = Math.round(cssH * dpr);
    if (this.stageCanvas.width !== fbW || this.stageCanvas.height !== fbH) {
      this.stageCanvas.width = fbW;
      this.stageCanvas.height = fbH;
    }
    const styleW = `${cssW}px`;
    const styleH = `${cssH}px`;
    if (this.stageCanvas.style.width !== styleW) this.stageCanvas.style.width = styleW;
    if (this.stageCanvas.style.height !== styleH) this.stageCanvas.style.height = styleH;
  }

  private stepActorsAndVapor(dt: number): void {
    const focusId = this.hoveredId ?? this.selectedId;
    const focusActor = this.actors[focusId];
    const desiredSpotX = focusActor ? focusActor.x : CENTER_SPOTLIGHT_POS.x;
    const desiredSpotY = focusActor ? focusActor.y : CENTER_SPOTLIGHT_POS.y;
    const spotEase = Math.min(1, dt * 8.0);
    this.spotlightCurrX += (desiredSpotX - this.spotlightCurrX) * spotEase;
    this.spotlightCurrY += (desiredSpotY - this.spotlightCurrY) * spotEase;

    if (this.craneInActive) {
      this.craneInProgress = Math.min(1, this.craneInProgress + dt / this.craneInDuration);
      if (this.craneInProgress >= 1) this.craneInActive = false;
    }

    if (this.launchDiveActive) {
      this.launchDiveProgress = Math.min(1, this.launchDiveProgress + dt / 0.58);
      if (this.launchDiveProgress >= 1 && this.launchDiveDoneCb) {
        const cb = this.launchDiveDoneCb;
        this.launchDiveDoneCb = null;
        cb();
        return;
      }
    }

    // 1. Step all the autonomous Pixel Managers on the Helipad Deck
    for (const id of ALL_MANAGER_IDS) {
      const a = this.actors[id];
      const dx = a.targetX - a.x;
      const dy = a.targetY - a.y;
      const dist = Math.hypot(dx, dy);

      if (a.lookAtTimer > 0) {
        a.lookAtTimer = Math.max(0, a.lookAtTimer - dt);
        if (a.lookAtTimer <= 0) a.lookAtX = null;
      }

      if (dist > 2.5) {
        a.walking = true;
        const speed = id === this.selectedId ? 132 : 76;
        const step = Math.min(dist, speed * dt);
        a.x += (dx / dist) * step;
        a.y += (dy / dist) * step;
        if (Math.abs(dx) > 1.5) {
          a.facingLeft = dx < 0;
        }
        a.walkCycle += dt * (id === this.selectedId ? 9.5 : 7.4);
      } else {
        a.x = a.targetX;
        a.y = a.targetY;
        a.walking = false;

        if (a.lookAtX !== null && id !== focusId) {
          a.facingLeft = a.x > a.lookAtX;
        } else if (id === this.selectedId) {
          a.facingLeft = false;
        } else {
          a.patrolWait -= dt;
          if (a.patrolWait <= 0) {
            const st = PERIMETER_STATIONS[a.stationIdx % PERIMETER_STATIONS.length];
            const span = st.maxX - st.minX;
            a.targetX = Math.round(st.minX + Math.random() * span);
            a.targetY = st.y + Math.round((Math.random() - 0.5) * 8);
            a.patrolWait = 2.8 + Math.random() * 2.8;
          } else if (a.actionTimer <= 0) {
            a.facingLeft = a.x > 1090;
          }
        }
      }

      a.breathTimer += dt * 2.6;

      // Now and then, while standing still, strike one of the extra poses and hold it a few seconds.
      const poseCount = this.charFrames[a.id]?.poses.right.length ?? 0;
      if (a.walking || poseCount === 0) {
        a.poseIdx = -1;
      } else if (a.poseIdx >= 0) {
        a.poseTimer -= dt;
        if (a.poseTimer <= 0) {
          a.poseIdx = -1;
          a.nextPoseIn = 2.5 + Math.random() * 5;
        }
      } else {
        a.nextPoseIn -= dt;
        if (a.nextPoseIn <= 0) this.strikePose(a, 2.4 + Math.random() * 2.2);
      }

      if (a.blinkTimer > 0) {
        a.blinkTimer = Math.max(0, a.blinkTimer - dt);
      } else {
        a.nextBlinkIn -= dt;
        if (a.nextBlinkIn <= 0) {
          a.blinkTimer = 0.14;
          a.nextBlinkIn = 2.2 + Math.random() * 2.6;
        }
      }

      if (a.actionTimer > 0) {
        a.actionTimer = Math.max(0, a.actionTimer - dt);
      } else if (!a.walking) {
        a.nextActionIn -= dt;
        if (a.nextActionIn <= 0) {
          a.actionTimer = id === this.selectedId ? 2.1 : 1.55;
          a.nextActionIn =
            id === this.selectedId ? 2.2 + Math.random() * 1.8 : 3.2 + Math.random() * 2.8;
        }
      }
    }

    // 2. Subtle, Soft Atmospheric Vapor Wisps ONLY at Brass Steam Pipe & Funnelims (Zero Deck Clutter!)
    this.emitAccum += dt;
    if (this.emitAccum >= 0.12) {
      this.emitAccum = 0;

      // Far-right brass steam vent `(1328, 312)` soft vapor wisp
      this.wisps.push({
        x: 1330,
        y: 312 + (Math.random() - 0.5) * 4,
        vx: 26 + Math.random() * 18,
        vy: -18 - Math.random() * 14,
        radius: 9 + Math.random() * 5,
        alpha: 0.28,
        life: 0,
        maxLife: 0.95,
        tint: 'steam',
      });

      // Subtle atmospheric funnel haze drifting downwind into the night sky (never blocking ship!)
      if (Math.random() < 0.65) {
        const fPick = Math.random() < 0.5 ? { x: 254, y: 364 } : { x: 344, y: 294 };
        this.wisps.push({
          x: fPick.x + (Math.random() - 0.5) * 10,
          y: fPick.y - 6,
          vx: -22 - Math.random() * 14,
          vy: -24 - Math.random() * 12,
          radius: 12 + Math.random() * 6,
          alpha: 0.2,
          life: 0,
          maxLife: 1.35,
          tint: 'funnel',
        });
      }
    }

    for (let i = this.wisps.length - 1; i >= 0; i--) {
      const w = this.wisps[i];
      w.life += dt;
      if (w.life >= w.maxLife) {
        this.wisps.splice(i, 1);
        continue;
      }
      w.radius += 11 * dt;
      w.x += w.vx * dt;
      w.y += w.vy * dt;
    }

    // 3. Rotating Deck Banter
    if (this.activeBark) {
      this.activeBark.timer += dt;
      if (this.activeBark.timer >= this.activeBark.maxTimer) {
        const said = this.activeBark;
        this.activeBark = null;
        // Now and then whoever is standing nearest turns and answers back.
        if (!said.reply && !this.launchDiveActive && Math.random() < 0.42) this.answerBack(said.id);
      }
    } else if (!this.dimmedPanelMode && !this.launchDiveActive) {
      this.banterCooldown -= dt;
      if (this.banterCooldown <= 0) {
        const order: ManagerId[] = [this.selectedId, 'brian', 'jj', 'tim', 'michael', 'evan', 'girish', 'travis', 'justin'];
        const pick = order[this.banterTurnIdx % order.length];
        this.banterTurnIdx++;
        this.triggerCharacterBark(pick);
      }
    }
  }

  private renderFrame(t: number, dt: number): void {
    if (!this.wrapEl || !this.bgLoaded) return;
    this.syncSize();
    this.stepActorsAndVapor(dt);
    const tr = this.parallax.stepAndComputeTransform(t, dt);
    this.lastParallaxTr = tr;

    const ctx = (this.stageCtx ??= this.stageCanvas.getContext('2d', { alpha: false }));
    if (!ctx) return;

    const dpr = this.stageCanvas.width / Math.max(1, this.cssW || window.innerWidth);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#040814';
    ctx.fillRect(0, 0, this.stageCanvas.width, this.stageCanvas.height);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.translate(this.viewOffsetX, this.viewOffsetY);
    ctx.scale(this.viewScale, this.viewScale);

    if (this.craneInActive && this.craneInProgress < 1) {
      const u = this.craneInProgress;
      const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const rem = 1 - ease;
      const zoom = 1 + rem * 0.56;
      const focusX = 1045;
      const focusY = 128;
      ctx.translate(focusX - rem * 185, focusY + rem * 225);
      ctx.scale(zoom, zoom);
      ctx.translate(-focusX, -focusY);
    }

    if (this.launchDiveActive && this.launchDiveProgress > 0) {
      const u = this.launchDiveProgress;
      const ease = u * u * (3 - 2 * u);
      const zoom = 1 + ease * 0.44;
      const focusX = 760;
      const focusY = 585;
      ctx.translate(focusX, focusY);
      ctx.scale(zoom, zoom);
      ctx.translate(-focusX, -focusY);
    }

    ctx.imageSmoothingEnabled = false;

    // 1. Multi-Plane Parallax Sky, Moon, Aurora, Clouds, Glaciers & Behind-Ship Ocean
    this.parallax.drawBackgroundAndBehindShipOcean(ctx, t, tr);

    // 2. Standalone Sinking Ship Layer (`title_ship_layer.png`)
    const storm = this.lightningAt(t);
    if (storm.local >= 0 && storm.k !== this.lastStrike) {
      this.lastStrike = storm.k;
      this.onLightning?.();
    }
    this.drawLightningBolt(ctx, storm);
    this.parallax.drawSinkingShipLayer(ctx, this.bgImg, tr);
    this.drawDecoupledShipLightsAndSign(ctx, t, tr);
    this.drawWindowShimmer(ctx, t, tr);
    this.hullPour.draw(ctx, t, tr);

    // 3. Ship-Locked Deck Stage
    ctx.save();
    ctx.translate(tr.shipOffsetX, tr.shipOffsetY);

    this.drawFunnelSmoke(ctx, t);
    this.drawSoftVaporWisps(ctx);

    const heliExtraX = Math.round(tr.pxBase * 0.16);
    const heliExtraY = Math.round(tr.pyBase * 0.12);
    const hoverSinX = Math.cos(t * 1.7) * 10;
    const hoverVelX = -Math.sin(t * 1.7) * 17;
    const heliX = 1096 + Math.round(hoverSinX * 0.5) * 2 + heliExtraX;
    const heliY = 104 + Math.round(Math.sin(t * 2.7) * 4) * 2 + heliExtraY;
    const heliBankRad = Math.max(-0.038, Math.min(0.038, hoverVelX * 0.002));

    this.drawHelicopterSearchlightAndLadder(ctx, t, heliX, heliY);
    this.drawRotorWash(ctx, t, heliX);
    this.drawTransparentPixelManagers(ctx, t);
    this.drawManagerLife(ctx, t);
    this.drawDeckRim(ctx, tr);
    this.drawTransparentPixelHelicopter(ctx, t, heliX, heliY, heliBankRad);
    this.drawWindblownMoney(ctx, t, heliX, heliY);
    this.drawSpeechBubble(ctx);

    ctx.restore();

    // 4. Hull-Contact Porthole Glow, Surge Cushions & Orbital Foreground Breakers
    const below = this.viewBounds();
    if (below.y + below.h > 800) {
      ctx.fillStyle = '#081b3f';
      ctx.fillRect(below.x, 800, below.w, below.y + below.h - 800);
    }
    this.parallax.drawHullContactAndForegroundWaves(ctx, t, tr);
    this.drawHullSplashes(ctx, t, dt, tr);
    this.drawRain(ctx, t, tr);
    if (storm.flash > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(170, 205, 255, ${storm.flash * 0.2})`;
      const v = this.viewBounds();
      ctx.fillRect(v.x, v.y, v.w, v.h);
      ctx.restore();
    }

    if (this.launchDiveActive && this.launchDiveProgress > 0.35) {
      const fAlpha = ((this.launchDiveProgress - 0.35) / 0.65) * 0.45;
      ctx.fillStyle = `rgba(4, 10, 24, ${fAlpha})`;
      ctx.fillRect(-120, -100, 1620, 960);
    }

    ctx.restore();
    this.drawVignette(ctx);
  }

  private drawSoftVaporWisps(ctx: CanvasRenderingContext2D): void {
    for (const w of this.wisps) {
      const u = w.life / w.maxLife;
      const env = Math.sin(u * Math.PI);
      const a = w.alpha * env;
      if (a <= 0.01) continue;

      const grad = ctx.createRadialGradient(w.x, w.y, 1, w.x, w.y, w.radius);
      if (w.tint === 'steam') {
        grad.addColorStop(0, `rgba(241, 245, 249, ${a})`);
        grad.addColorStop(0.55, `rgba(203, 213, 225, ${a * 0.45})`);
        grad.addColorStop(1, 'rgba(203, 213, 225, 0)');
      } else {
        grad.addColorStop(0, `rgba(148, 163, 184, ${a})`);
        grad.addColorStop(0.55, `rgba(71, 85, 105, ${a * 0.45})`);
        grad.addColorStop(1, 'rgba(30, 41, 59, 0)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(w.x - w.radius, w.y - w.radius, w.radius * 2, w.radius * 2);
    }
  }

  private drawDecoupledShipLightsAndSign(
    ctx: CanvasRenderingContext2D,
    t: number,
    tr: TitleParallaxTransform,
  ): void {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(tr.shipOffsetX, tr.shipOffsetY);
    ctx.translate(720, 620);
    ctx.rotate(tr.shipRollRad);
    ctx.translate(-720, -620);

    // 1. Crisp Decoupled Cabin Windows, Bridge Panes & Brass Portholes (`189, 269`)
    if (this.lightsLoaded) {
      ctx.save();
      ctx.globalAlpha = 0.94 + 0.06 * Math.sin(t * 1.9);
      ctx.drawImage(this.lightsImg, 189, 269);
      ctx.restore();
    }

    // 2. Decoupled Emergency Sirens & Masthead Strobe (crisp filament core + clean additive glow)
    const sx0 = 183;
    const sy0 = 161;
    const beacons = [
      { cx: 432, cy: 165, box: [415, 145, 30, 30] as const, speed: 4.6, phase: 0, rad: 16 },
      { cx: 189, cy: 522, box: [183, 496, 24, 34] as const, speed: 6.4, phase: 0, rad: 24 },
      { cx: 466, cy: 404, box: [446, 386, 38, 38] as const, speed: 6.4, phase: 2.1, rad: 26 },
      { cx: 718, cy: 276, box: [700, 250, 29, 40] as const, speed: 6.4, phase: 4.2, rad: 26 },
    ];
    for (const bc of beacons) {
      const pulse = Math.max(0, Math.sin(t * bc.speed + bc.phase));
      if (this.sirensLoaded && pulse > 0.04) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, 0.25 + pulse * 0.85);
        const [bx, by, bw, bh] = bc.box;
        ctx.drawImage(this.sirensImg, bx - sx0, by - sy0, bw, bh, bx, by, bw, bh);
        ctx.restore();
      }
      if (pulse > 0.16) {
        const ga = (pulse - 0.16) / 0.84;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createRadialGradient(bc.cx, bc.cy, 1.5, bc.cx, bc.cy, bc.rad);
        grad.addColorStop(0, `rgba(255, 165, 165, ${0.58 * ga})`);
        grad.addColorStop(0.5, `rgba(239, 68, 68, ${0.24 * ga})`);
        grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(bc.cx - bc.rad, bc.cy - bc.rad, bc.rad * 2, bc.rad * 2);
        ctx.restore();
      }
    }

    // 3. Decoupled Rooftop `AI` Neon Sign (`532, 232`) + Clean Tilted Neon Aura & Bridge Roof Reflection
    this.drawSignGlow(ctx, t);

    ctx.restore();
  }

  private drawHelicopterSearchlightAndLadder(
    ctx: CanvasRenderingContext2D,
    t: number,
    heliX: number,
    heliY: number,
  ): void {
    const targetX = this.spotlightCurrX + this.searchlightSweep(t);
    const targetY = this.spotlightCurrY;
    const beamTopX = heliX - 58;
    const beamTopY = heliY + 52;
    this.beam = { ax: beamTopX, ay: beamTopY, bx: targetX - 76, by: targetY + 8, cx: targetX + 76, cy: targetY + 8 };
    const diveBoost = this.launchDiveActive ? 1 + this.launchDiveProgress * 0.6 : 1;

    // 1. Soft, Seamless Volumetric Searchlight Cone & Feathered Deck Pool (Zero Blocky Rectangles!)
    ctx.save();
    const beamGrad = ctx.createLinearGradient(beamTopX, beamTopY, targetX, targetY);
    beamGrad.addColorStop(0, `rgba(254, 249, 195, ${Math.min(0.5, 0.28 * diveBoost)})`);
    beamGrad.addColorStop(0.55, `rgba(253, 224, 71, ${Math.min(0.24, 0.12 * diveBoost)})`);
    beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0.02)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(beamTopX - 14, beamTopY);
    ctx.lineTo(beamTopX + 18, beamTopY);
    ctx.lineTo(targetX + 76, targetY + 8);
    ctx.lineTo(targetX - 76, targetY + 8);
    ctx.closePath();
    ctx.fill();

    // Smooth radial floor illumination pool on the helipad timber
    ctx.save();
    ctx.translate(targetX, targetY);
    ctx.scale(1, 0.28);
    const poolGrad = ctx.createRadialGradient(0, 0, 6, 0, 0, 84);
    poolGrad.addColorStop(0, `rgba(254, 249, 195, ${0.26 * diveBoost})`);
    poolGrad.addColorStop(0.55, `rgba(250, 204, 21, ${0.12 * diveBoost})`);
    poolGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = poolGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 84, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    // 2. Swaying Rope Ladder Hanging From Helicopter Skids
    const ladTopX = heliX - 42;
    const ladTopY = heliY + 66;
    const rungs = 13;
    const rungSpacing = 18;
    const width = 26;

    let prevLx = ladTopX - width * 0.5;
    let prevRx = ladTopX + width * 0.5;
    let prevY = ladTopY;

    for (let r = 1; r <= rungs; r++) {
      const frac = r / rungs;
      const sway = Math.round((Math.sin(t * 3.2 - frac * 2.1) * 9 * frac) / 2) * 2;
      const curCx = ladTopX + sway;
      const curY = ladTopY + r * rungSpacing;
      const lx = curCx - width * 0.5;
      const rx = curCx + width * 0.5;

      ctx.strokeStyle = '#070b16';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(prevLx, prevY);
      ctx.lineTo(lx, curY);
      ctx.moveTo(prevRx, prevY);
      ctx.lineTo(rx, curY);
      ctx.stroke();

      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(prevLx, prevY);
      ctx.lineTo(lx, curY);
      ctx.moveTo(prevRx, prevY);
      ctx.lineTo(rx, curY);
      ctx.stroke();

      ctx.fillStyle = '#070b16';
      ctx.fillRect(Math.round(lx - 1), Math.round(curY - 2), width + 2, 5);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(Math.round(lx + 1), Math.round(curY - 1), width - 2, 3);

      prevLx = lx;
      prevRx = rx;
      prevY = curY;
    }
  }

  /**
   * Studio-Grade Luminous Floor Selection Halo & Subtle Hover Chevron:
   * Soft perspective aura + delicate concentric gold/character hairline ring + 4 cardinal diamond pips.
   */
  private drawPolishedCharacterSelectionHalo(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    accentHex: string,
    isHovered: boolean,
    t: number,
  ): void {
    const breath = 0.5 + 0.5 * Math.sin(t * 3.6);
    const rx = isHovered ? 46 : 43;
    const ry = isHovered ? 13.5 : 12.5;

    ctx.save();

    // 1. Soft Feathered Colored Under-Bloom on the Deck
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const aura = ctx.createRadialGradient(0, 0, rx * 0.35, 0, 0, rx * 1.32);
    aura.addColorStop(0, 'rgba(254, 249, 195, 0.18)');
    aura.addColorStop(0.62, `${accentHex}44`);
    aura.addColorStop(1, `${accentHex}00`);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, rx * 1.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Crisp Outer Dark Shadow Ring for High-Contrast Readability on Tan Wood
    ctx.strokeStyle = 'rgba(7, 11, 22, 0.65)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Luminous Signature Accent Ring
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = isHovered ? 2.2 : 1.8;
    ctx.globalAlpha = isHovered ? 0.96 : 0.78 + 0.16 * breath;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 4. Delicate Inner Warm-Gold Filigree Ring
    ctx.strokeStyle = 'rgba(254, 249, 195, 0.75)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx - 4.5, ry - 1.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 5. Four Gleaming Cardinal Diamond Pips Slowly Orbiting the Ring
    ctx.globalAlpha = 0.95;
    for (let i = 0; i < 4; i++) {
      const ang = t * 0.65 + (i * Math.PI) / 2;
      const px = cx + Math.cos(ang) * rx;
      const py = cy + Math.sin(ang) * ry;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#070b16';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(-2, -2, 4, 4);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawHoverHeadChevron(
    ctx: CanvasRenderingContext2D,
    headX: number,
    topY: number,
    accentHex: string,
    t: number,
  ): void {
    const bob = Math.sin(t * 5.0) * 2.5;
    const cy = topY - 12 + bob;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(headX - 6, cy - 4);
    ctx.lineTo(headX + 6, cy - 4);
    ctx.lineTo(headX, cy + 4);
    ctx.closePath();
    ctx.fillStyle = accentHex;
    ctx.strokeStyle = '#070b16';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  private drawTransparentPixelManagers(ctx: CanvasRenderingContext2D, t: number): void {
    const sortedActors = Object.values(this.actors).sort((a, b) => a.y - b.y);
    const focusId = this.hoveredId ?? this.selectedId;

    for (const actor of sortedActors) {
      const fset = this.charFrames[actor.id];
      if (!fset) continue;

      let frameKey: CharAnimFrameKey = 'idle_0';
      let hopY = 0;

      if (actor.walking) {
        const stepIdx = Math.floor(actor.walkCycle) % 4;
        frameKey = stepIdx === 0 ? 'idle_0' : stepIdx === 2 ? 'walk_1' : 'walk_pass';
        hopY = stepIdx === 1 || stepIdx === 3 ? 3 : 0;
      } else if (actor.actionTimer > 0) {
        const pulse = Math.floor(t * 5.2) % 2 === 1;
        frameKey = pulse ? 'action_pulse' : 'action_0';
        hopY = pulse ? 2 : 0;
      } else if (actor.blinkTimer > 0) {
        frameKey = 'idle_blink';
      } else {
        frameKey = Math.sin(actor.breathTimer) > 0.25 ? 'idle_breathe' : 'idle_0';
      }

      const side = actor.facingLeft ? 'left' : 'right';
      const pose = !actor.walking && actor.poseIdx >= 0 ? fset.poses[side][actor.poseIdx] : undefined;
      const frameCanvas = pose ?? fset[side][frameKey];
      if (pose) hopY = 0;

      const depthScale = 0.64 + ((actor.y - 450) / 85) * 0.1;
      const targetBodyPx = Math.round(172 * depthScale * PROFILES[actor.id].height);
      const pixelScale = targetBodyPx / fset.baseBodyHeight;

      const drawW = Math.round(frameCanvas.width * pixelScale);
      const drawH = Math.round(frameCanvas.height * pixelScale);
      const drawX = Math.round(actor.x - drawW * 0.5);
      const drawY = Math.round(actor.y - drawH - hopY);

      const isFocused = actor.id === focusId;
      const prof = PROFILES[actor.id];

      // 1. Polished Selection Floor Halo (drawn underneath contact shadow & boots!)
      if (!this.dimmedPanelMode && isFocused) {
        this.drawPolishedCharacterSelectionHalo(
          ctx,
          actor.x,
          actor.y - 1,
          prof.color,
          this.hoveredId === actor.id,
          t,
        );
      }

      // 2. Soft Feathered Ground Contact Shadow Under Boots (kept on the deck)
      ctx.save();
      ctx.clip(this.deckSurface);
      ctx.translate(actor.x, actor.y - 1);
      ctx.scale(1, 0.28);
      const shR = Math.max(24, drawW * 0.36);
      const shGrad = ctx.createRadialGradient(0, 0, shR * 0.15, 0, 0, shR);
      shGrad.addColorStop(0, 'rgba(7, 11, 22, 0.62)');
      shGrad.addColorStop(0.7, 'rgba(7, 11, 22, 0.28)');
      shGrad.addColorStop(1, 'rgba(7, 11, 22, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.arc(0, 0, shR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 3. Crisp Transparent Pixel-Art Character Sprite (subtle night-deck dim on unselected rivals for natural focal pop!)
      ctx.save();
      // The sprites are drawn smaller than they were painted. Shrinking without filtering throws
      // pixels away and leaves faces and edges ragged, so filter whenever the sprite is being
      // reduced, and keep hard pixels only when it is being enlarged.
      const backing = this.stageCanvas.width / Math.max(1, this.cssW || window.innerWidth);
      const shrinking = pixelScale * this.viewScale * backing < 1;
      ctx.imageSmoothingEnabled = shrinking;
      if (shrinking) ctx.imageSmoothingQuality = 'high';
      // Wet deck: a faint, squashed mirror image under the feet (only on the deck, never over its edge).
      ctx.save();
      ctx.clip(this.deckSurface);
      ctx.globalAlpha *= 0.15;
      ctx.translate(0, drawY + drawH + hopY);
      ctx.scale(1, -0.4);
      ctx.drawImage(frameCanvas, drawX, -drawH, drawW, drawH);
      ctx.restore();
      ctx.drawImage(frameCanvas, drawX, drawY, drawW, drawH);
      ctx.restore();

      // 4. Delicate Floating Chevron Only When Actively Hovering a Deck Character
      if (!this.dimmedPanelMode && this.hoveredId === actor.id && !this.activeBark) {
        this.drawHoverHeadChevron(ctx, actor.x, drawY + 6, prof.color, t);
      }

      actor.lastHitbox = {
        id: actor.id,
        x: drawX,
        y: drawY,
        w: drawW,
        h: drawH,
        footX: Math.round(actor.x),
        footY: Math.round(actor.y),
        headX: Math.round(actor.x),
        headY: drawY + 12,
      };
    }
  }

  private drawTransparentPixelHelicopter(
    ctx: CanvasRenderingContext2D,
    t: number,
    heliX: number,
    heliY: number,
    bankRad: number,
  ): void {
    if (!this.heliCanvas) return;

    const drawW = 366;
    const drawH = Math.round((this.heliCanvas.height / this.heliCanvas.width) * drawW);
    const leftX = Math.round(heliX - drawW * 0.5);
    const topY = Math.round(heliY - drawH * 0.42);

    ctx.save();
    ctx.translate(heliX, heliY);
    ctx.rotate(bankRad);
    ctx.translate(-heliX, -heliY);
    ctx.imageSmoothingEnabled = false;

    ctx.drawImage(this.heliCanvas, leftX, topY, drawW, drawH);

    // Main rotor, seen edge-on: a soft blur of the spinning disc with two pairs of blades sweeping
    // through it. Each pair shortens and lengthens as it turns towards and away from the viewer.
    const hubX = leftX + Math.round(drawW * 0.415);
    const hubY = topY + 4;
    const reach = 180;
    ctx.fillStyle = 'rgba(203, 213, 225, 0.13)';
    ctx.fillRect(hubX - reach, hubY - 3, reach * 2, 6);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
    ctx.fillRect(hubX - reach + 10, hubY - 1, reach * 2 - 20, 2);
    const spin = t * 14;
    for (let pair = 0; pair < 2; pair++) {
      const facing = Math.cos(spin + pair * (Math.PI / 2));
      const half = Math.round((reach * Math.abs(facing)) / 2) * 2;
      if (half < 18) continue;
      // Underside shadow, then the blade itself, brighter when it is side-on to the light.
      ctx.fillStyle = `rgba(15, 23, 42, ${0.55 * Math.abs(facing)})`;
      ctx.fillRect(hubX - half, hubY + 1, half * 2, 3);
      ctx.fillStyle = `rgba(226, 232, 240, ${0.45 + 0.4 * Math.abs(facing)})`;
      ctx.fillRect(hubX - half, hubY - 2, half * 2, 3);
    }
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(hubX - 5, hubY - 4, 10, 8);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(hubX - 3, hubY - 4, 6, 2);

    // Tail rotor, seen face-on: one two-bladed rotor spinning fast, so each blade trails a fading
    // motion streak. No disc outline; at speed the blades are all you notice.
    const k = drawW / this.heliCanvas.width;
    const tailX = leftX + TAIL_ROTOR.x * k;
    const tailY = topY + TAIL_ROTOR.y * k;
    const tailR = TAIL_ROTOR.radius * k;
    ctx.save();
    ctx.translate(tailX, tailY);
    // About four turns a second: busier than the main rotor, but under the ~45° a frame at which a
    // two-bladed rotor starts to look frozen or backwards. The streak spans one frame's travel.
    const turn = t * 25;
    const trail = [
      [0, 0.85],
      [-0.14, 0.5],
      [-0.28, 0.3],
      [-0.42, 0.15],
      [-0.56, 0.07],
    ];
    for (const [lag, alpha] of trail) {
      ctx.save();
      ctx.rotate(turn + lag);
      ctx.fillStyle = `rgba(203, 213, 225, ${alpha})`;
      for (const side of [1, -1]) {
        // A blade: wide at the root, tapering towards the tip.
        ctx.beginPath();
        ctx.moveTo(side * 2, -1.6);
        ctx.lineTo(side * tailR, -0.8);
        ctx.lineTo(side * tailR, 0.8);
        ctx.lineTo(side * 2, 1.6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
    // Hub: a small grey cap with a highlight.
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(tailX, tailY, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(Math.round(tailX) - 1, Math.round(tailY) - 1, 1, 1);

    // Blinking Red / Green Aviation Strobes
    if (Math.floor(t * 5) % 2 === 0) {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(leftX + drawW - 22, topY + 16, 6, 6);
    } else {
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(leftX + 54, topY + drawH - 34, 6, 6);
    }

    ctx.restore();
  }

  // ------------------------------------------------------------------ weather, light and ship details

  /** Small signs of life: breath in the cold air, a lit phone, a flipping notebook page, coffee steam, a paper plane, a whistled note, a glint. */
  private drawManagerLife(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.launchDiveActive) return;
    ALL_MANAGER_IDS.forEach((id, idx) => {
      const actor = this.actors[id];
      const hb = actor?.lastHitbox;
      if (!hb || hb.w <= 0) return;
      const dir = actor.facingLeft ? -1 : 1;
      const unit = hb.h / 150;

      // Breath: a puff every few seconds, drifting off downwind.
      const cyc = (t * 0.3 + idx * 0.27) % 1;
      if (cyc < 0.3) {
        const u = cyc / 0.3;
        for (let p = 0; p < 3; p++) {
          const px = hb.headX + dir * (9 + u * 12 + p * 5) * unit - u * 10;
          const py = hb.headY + (21 - u * 9 - p * 2) * unit;
          ctx.fillStyle = `rgba(226, 240, 255, ${(1 - u) * (0.34 - p * 0.08)})`;
          const sz = Math.round((3 + u * 5 + p) * unit);
          ctx.fillRect(Math.round(px), Math.round(py), sz, Math.max(2, sz - 2));
        }
      }
      if (actor.walking) return;
      if (id === 'brian') {
        // A phone screen lighting his face from below.
        const pulse = 0.55 + 0.45 * Math.sin(t * 2.1) * Math.sin(t * 0.7);
        const gx = hb.headX + dir * 9 * unit;
        const gy = hb.headY + 34 * unit;
        const glow = ctx.createRadialGradient(gx, gy, 1, gx, gy, 26 * unit);
        glow.addColorStop(0, `rgba(186, 230, 253, ${0.3 * pulse})`);
        glow.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(gx - 28 * unit, gy - 28 * unit, 56 * unit, 56 * unit);
      }
      if (id === 'justin') {
        // Steam curling off his coffee.
        for (let p = 0; p < 4; p++) {
          const u = (t * 0.55 + p * 0.25) % 1;
          const sx = hb.headX - dir * 13 * unit + Math.sin(u * 7 + p) * 3;
          const sy = hb.headY + (50 - u * 22) * unit;
          ctx.fillStyle = `rgba(241, 245, 249, ${(1 - u) * 0.38})`;
          ctx.fillRect(Math.round(sx), Math.round(sy), 2, 3);
        }
      }
      if (id === 'evan') {
        // The wind catching a page of his notebook and flipping it.
        const u = (t * 0.33 + 0.5) % 1;
        if (u < 0.18) {
          const a = u / 0.18;
          const gx = hb.headX - dir * 6 * unit;
          const gy = hb.headY + 58 * unit;
          const lift = Math.sin(a * Math.PI);
          ctx.fillStyle = `rgba(250, 240, 214, ${0.85 * lift})`;
          ctx.fillRect(Math.round(gx + dir * (a * 8 - 4) * unit), Math.round(gy - lift * 6 * unit), Math.max(2, Math.round(4 * unit)), Math.max(2, Math.round(3 * unit)));
        }
      }
      if (id === 'jj') {
        // A paper plane he has folded from a memo, launched off the deck and gliding away downwind.
        const u = (t * 0.16 + 0.35) % 1;
        if (u < 0.55) {
          const a = u / 0.55;
          const px = hb.headX + dir * (14 + a * 150) * unit;
          const py = hb.headY + (30 - Math.sin(a * Math.PI) * 26 + a * a * 40) * unit + Math.sin(a * 14) * 2;
          const s = Math.max(2, Math.round(2.4 * unit));
          const tip = dir;
          ctx.fillStyle = `rgba(248, 250, 252, ${a < 0.85 ? 0.95 : (1 - a) / 0.15})`;
          ctx.fillRect(Math.round(px), Math.round(py), s * 4, s);
          ctx.fillRect(Math.round(px + (tip > 0 ? s * 2 : 0)), Math.round(py - s), s * 2, s);
          ctx.fillStyle = `rgba(148, 163, 184, ${a < 0.85 ? 0.9 : (1 - a) / 0.15})`;
          ctx.fillRect(Math.round(px + (tip > 0 ? 0 : s * 2)), Math.round(py + s), s * 2, s);
        }
      }
      if (id === 'tim') {
        // Whistling: a note drifts up from him now and then.
        const u = (t * 0.22 + 0.6) % 1;
        if (u < 0.45) {
          const a = u / 0.45;
          const nx = Math.round(hb.headX + dir * (16 + a * 10) * unit + Math.sin(a * 6) * 3);
          const ny = Math.round(hb.headY + (14 - a * 26) * unit);
          const px = Math.max(2, Math.round(3 * unit));
          ctx.fillStyle = `rgba(253, 230, 138, ${(1 - a) * 0.9})`;
          ctx.fillRect(nx, ny + px * 2, px * 2, px);
          ctx.fillRect(nx + px, ny, px, px * 3);
          ctx.fillRect(nx + px * 2, ny, px, px);
        }
      }
      if (id === 'girish') {
        // The deck lights catch his glasses.
        const u = (t * 0.18 + 0.1) % 1;
        if (u < 0.12) {
          const a = Math.sin((u / 0.12) * Math.PI);
          const gx = Math.round(hb.headX + dir * 4 * unit);
          const gy = Math.round(hb.headY + 31 * unit);
          const arm = Math.max(2, Math.round(7 * unit * a));
          ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * a})`;
          ctx.fillRect(gx - arm, gy, arm * 2 + 1, 1);
          ctx.fillRect(gx, gy - arm, 1, arm * 2 + 1);
        }
      }
    });
  }

  /** The corners of the frame darken a touch so the eye settles on the ship. */
  private drawVignette(ctx: CanvasRenderingContext2D): void {
    const W = this.stageCanvas.width;
    const H = this.stageCanvas.height;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const shade = ctx.createRadialGradient(W * 0.56, H * 0.56, H * 0.42, W * 0.56, H * 0.56, Math.hypot(W, H) * 0.6);
    shade.addColorStop(0, 'rgba(2, 4, 12, 0)');
    shade.addColorStop(1, 'rgba(2, 4, 12, 0.5)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  /** Called once at the start of each lightning strike (used for thunder). */
  public onLightning: (() => void) | null = null;
  private lastStrike = -1;

  /** Banknotes and offer letters blowing out of the chopper door and away on the wind. */
  private drawWindblownMoney(ctx: CanvasRenderingContext2D, t: number, heliX: number, heliY: number): void {
    for (let i = 0; i < 22; i++) {
      const period = 5 + this.noise01(i + 300) * 4;
      const life = (t / period + this.noise01(i + 310)) % 1;
      const drift = 380 + this.noise01(i + 320) * 320;
      const fall = 300 + this.noise01(i + 330) * 170;
      const x = heliX + 30 - life * drift + Math.sin(life * 11 + i * 1.9) * 22;
      const y = heliY + 34 + life * life * fall + Math.sin(life * 8 + i * 2.6) * 12;
      // A note tumbling end over end shows its face, then its edge.
      const turn = Math.cos(life * 26 + i * 1.3);
      const w = Math.max(3, Math.round(Math.abs(turn) * 17));
      const fade = life < 0.08 ? life / 0.08 : life > 0.8 ? (1 - life) / 0.2 : 1;
      const bill = i % 3 !== 0;
      ctx.globalAlpha = fade * 0.95;
      ctx.fillStyle = bill ? (turn > 0 ? '#4ade80' : '#22a35a') : turn > 0 ? '#fef3c7' : '#d9c79a';
      ctx.fillRect(Math.round(x - w / 2), Math.round(y), w, 9);
      if (w > 8) {
        ctx.fillStyle = bill ? '#14532d' : '#92400e';
        ctx.fillRect(Math.round(x) - 2, Math.round(y) + 3, 4, 3);
      }
    }
    ctx.globalAlpha = 1;
  }

  private beam = { ax: 0, ay: 0, bx: 0, by: 0, cx: 0, cy: 0 };
  /** Lit windows on the stern half of the ship; each is a list of [x, y, width] pixel runs. */
  /** Cached Path2D per lit stern window cluster (replaces hundreds of 1px scanline fillRect calls/frame). */
  private sternWindows: Path2D[] = [];

  /**
   * Splashes where the hull meets the sea, as in a voyage when the ship rocks: each time she bottoms out
   * on a heave, at the stern and the bow; and now and then a smaller slap somewhere along her. Drawn in
   * scene coordinates, in front of the nearest waves.
   */
  private drawHullSplashes(ctx: CanvasRenderingContext2D, t: number, dt: number, tr: TitleParallaxTransform): void {
    this.splashes.unit = 1 / Math.max(0.001, this.viewScale);
    if (!this.reducedMotion?.matches) {
      const at = (p: { x: number; y: number; dir: number }, power: number) =>
        this.splashes.spawn(p.x + tr.shipOffsetX + (Math.random() - 0.5) * 30, p.y + tr.shipOffsetY, p.dir, power * (0.8 + Math.random() * 0.4));
      const heave = shipHeave(t);
      const dir = Math.sign(heave - this.lastHeave);
      if (this.heaveDir > 0 && dir < 0) {
        at(HULL_SPLASH_POINTS[0], 0.32);
        at(HULL_SPLASH_POINTS[2], 0.32);
      }
      if (dir) this.heaveDir = dir;
      this.lastHeave = heave;
      if (t >= this.nextSlap) {
        if (this.nextSlap > 0) at(HULL_SPLASH_POINTS[Math.floor(Math.random() * HULL_SPLASH_POINTS.length)], 0.16);
        this.nextSlap = t + 0.9 + Math.random() * 1.6;
      }
    }
    this.splashes.step(ctx, dt);
  }

  /** Cut the band of rim and hull just below the deck's front edge out of the ship art, cropped tightly. */
  private buildDeckRim(img: HTMLImageElement): { canvas: HTMLCanvasElement; x: number; y: number } {
    const x0 = DECK_FRONT_EDGE[0][0];
    const y0 = 400;
    const cw = 1376 - x0;
    const ch = 768 - y0;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return { canvas: c, x: x0, y: y0 };
    g.drawImage(img, x0, y0, cw, ch, 0, 0, cw, ch);
    // A band a little above the traced edge (which is only approximate) down to the rim's depth; at the
    // bow, where the trace follows the rim closely and the pipes' shadows sit just above it, from the
    // edge itself...
    const lift = (x: number) => (x >= 1280 ? 0 : 10);
    const band = new Path2D();
    band.moveTo(DECK_FRONT_EDGE[0][0] - x0, DECK_FRONT_EDGE[0][1] - lift(DECK_FRONT_EDGE[0][0]) - y0);
    for (const [x, y] of DECK_FRONT_EDGE) band.lineTo(x - x0, y - lift(x) - y0);
    for (let i = DECK_FRONT_EDGE.length - 1; i >= 0; i--) {
      const [x, y] = DECK_FRONT_EDGE[i];
      band.lineTo(x - x0, y + DECK_RIM_DEPTH - y0);
    }
    band.closePath();
    g.globalCompositeOperation = 'destination-in';
    g.fill(band);
    g.globalCompositeOperation = 'source-over';
    // ...then the art decides: any deck plank in it is taken out, leaving only the rim, its dark
    // outline and the hull, so no deck is ever drawn over the crew.
    const data = g.getImageData(0, 0, cw, ch);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const gr = d[i + 1];
      const b = d[i + 2];
      // Planks in light (warm browns) or in shadow (darker browns, down to near black): red over green
      // over blue. The rim and its dark outline are cool (more blue than red), so they stay.
      const lit = r > 95 && r - b > 45 && r >= gr && gr - b > 15;
      const shaded = r > 35 && r >= gr && gr >= b && r - b > 8;
      if (lit || shaded) d[i + 3] = 0;
    }
    g.putImageData(data, 0, 0);
    return { canvas: c, x: x0, y: y0 };
  }

  /**
   * Draw the rim band over the crew, placed exactly as the ship layer is (see drawSinkingShipLayer).
   * Called inside the deck stage, which is already moved by the ship's offset, so only her roll is added.
   */
  private drawDeckRim(ctx: CanvasRenderingContext2D, tr: TitleParallaxTransform): void {
    if (!this.deckRim) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(720, 620);
    ctx.rotate(tr.shipRollRad);
    ctx.translate(-720, -620);
    ctx.drawImage(this.deckRim.canvas, this.deckRim.x, this.deckRim.y);
    ctx.restore();
  }

  private noise01(n: number): number {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  /** The part of the scene the screen is showing, in scene pixels. */
  private viewBounds(): { x: number; y: number; w: number; h: number } {
    const cssW = this.cssW || window.innerWidth;
    const cssH = this.cssH || window.innerHeight;
    return {
      x: -this.viewOffsetX / this.viewScale - 4,
      y: -this.viewOffsetY / this.viewScale - 4,
      w: cssW / this.viewScale + 8,
      h: cssH / this.viewScale + 8,
    };
  }

  /** The beam mostly holds on the chosen manager with a slight sway, and every so often sweeps the deck. */
  private searchlightSweep(t: number): number {
    if (this.launchDiveActive) return 0;
    const sway = Math.sin(t * 0.9) * 9;
    const p = (t % 19) / 19;
    return p > 0.84 ? sway - Math.sin(((p - 0.84) / 0.16) * Math.PI) * 170 : sway;
  }

  /** One lightning strike roughly every 13 seconds: where it is in its life and how bright the flash is. */
  private lightningAt(t: number): { k: number; local: number; flash: number } {
    const k = Math.floor(t / 13);
    const local = t - (k * 13 + 4 + this.noise01(k) * 7);
    if (local < 0 || local > 0.6 || this.launchDiveActive) return { k, local: -1, flash: 0 };
    const first = Math.exp(-local * 13);
    const second = local > 0.13 ? Math.exp(-(local - 0.13) * 16) * 0.75 : 0;
    return { k, local, flash: Math.max(first, second) };
  }

  private drawLightningBolt(ctx: CanvasRenderingContext2D, storm: { k: number; local: number; flash: number }): void {
    if (storm.local < 0 || storm.local > 0.24) return;
    const v = this.viewBounds();
    // A different spot in the far sky each time, kept clear of the moon.
    let x = v.x + v.w * (0.12 + this.noise01(storm.k * 3 + 1) * 0.8);
    if (Math.abs(x - 686) < 90) x += 180;
    let y = v.y + 10;
    const endY = 372 + this.noise01(storm.k * 3 + 2) * 30;
    const pts: Array<[number, number]> = [[x, y]];
    const steps = 11;
    for (let i = 1; i <= steps; i++) {
      x += (this.noise01(storm.k * 17 + i) - 0.5) * 64;
      y += (endY - v.y - 10) / steps;
      pts.push([Math.round(x / 2) * 2, Math.round(y / 2) * 2]);
    }
    const fork = 4 + Math.floor(this.noise01(storm.k * 5) * 4);
    const branch: Array<[number, number]> = [pts[fork]];
    for (let i = 1; i <= 4; i++) {
      const [bx, by] = branch[i - 1];
      branch.push([bx + 22 + this.noise01(storm.k * 29 + i) * 26, by + 20 + this.noise01(storm.k * 31 + i) * 16]);
    }
    const a = Math.min(1, storm.flash * 1.4);
    const stroke = (line: Array<[number, number]>, width: number, colour: string) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      line.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.stroke();
    };
    ctx.save();
    ctx.lineJoin = 'miter';
    stroke(pts, 9, `rgba(125, 190, 255, ${a * 0.22})`);
    stroke(pts, 3, `rgba(224, 242, 254, ${a})`);
    stroke(branch, 5, `rgba(125, 190, 255, ${a * 0.18})`);
    stroke(branch, 2, `rgba(224, 242, 254, ${a * 0.8})`);
    ctx.restore();
  }

  /** Slanting rain across the whole view, brighter where it falls through the searchlight. */
  private drawRain(ctx: CanvasRenderingContext2D, t: number, tr: TitleParallaxTransform): void {
    const v = this.viewBounds();
    const slant = 0.3;
    const b = this.beam;
    const ox = tr.shipOffsetX;
    const oy = tr.shipOffsetY;
    const inBeam = (px: number, py: number): boolean => {
      const x = px - ox;
      const y = py - oy;
      const d1 = (x - b.bx) * (b.ay - b.by) - (b.ax - b.bx) * (y - b.by);
      const d2 = (x - b.cx) * (b.by - b.cy) - (b.bx - b.cx) * (y - b.cy);
      const d3 = (x - b.ax) * (b.cy - b.ay) - (b.cx - b.ax) * (y - b.ay);
      return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
    };
    const span = v.w + v.h * slant;
    const dim = new Path2D();
    const lit = new Path2D();
    for (let i = 0; i < 190; i++) {
      const speed = 820 + this.noise01(i) * 520;
      const len = 14 + this.noise01(i + 400) * 16;
      const y = v.y + ((this.noise01(i + 200) * v.h + t * speed) % (v.h + 60)) - 30;
      const x = v.x + ((this.noise01(i + 100) * span + t * 40) % span) - (y - v.y) * slant + v.h * slant * 0.5;
      const path = inBeam(x, y) ? lit : dim;
      path.moveTo(x, y);
      path.lineTo(x - len * slant, y + len);
    }
    ctx.save();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(176, 208, 255, 0.24)';
    ctx.stroke(dim);
    ctx.strokeStyle = 'rgba(255, 248, 205, 0.72)';
    ctx.stroke(lit);
    // Raindrops spattering on the helipad.
    for (let i = 0; i < 12; i++) {
      const cell = Math.floor(t * 9) * 31 + i;
      const px = 880 + this.noise01(cell) * 420 + ox;
      const py = 440 + this.noise01(cell + 7) * 78 + oy;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.5)';
      ctx.fillRect(Math.round(px), Math.round(py), 3, 1);
    }
    ctx.restore();
  }

  /** Rings of spray pushed across the deck by the rotor downwash. */
  private drawRotorWash(ctx: CanvasRenderingContext2D, t: number, heliX: number): void {
    const cx = heliX - 44;
    const cy = 494;
    for (let k = 0; k < 3; k++) {
      const phase = (t * 0.7 + k / 3) % 1;
      const rx = 46 + phase * 120;
      const ry = rx * 0.25;
      const alpha = (1 - phase) * 0.34;
      ctx.fillStyle = `rgba(226, 240, 255, ${alpha})`;
      for (let d = 0; d < 22; d++) {
        const ang = (d / 22) * Math.PI * 2 + phase * 1.4 + k;
        const px = cx + Math.cos(ang) * rx;
        const py = cy + Math.sin(ang) * ry;
        if (px < 866 || px > 1316 || py < 432 || py > 530) continue;
        ctx.fillRect(Math.round(px / 2) * 2, Math.round(py / 2) * 2, 6, 2);
      }
    }
  }

  /**
   * The AI sign's glow, as in the original scene but tidied up: a soft halo shaped and tilted to
   * the sign itself (not a round blob), a gentle slow pulse with the occasional brief buzz, and a
   * little of its light on the bridge roof below. The painted sign is never altered.
   */
  private drawSignGlow(ctx: CanvasRenderingContext2D, t: number): void {
    const buzz = Math.sin(t * 3.1) > 0.96 && Math.floor(t * 22) % 2 === 0 ? 0.52 : 1;
    const breath = 0.82 + 0.18 * Math.sin(t * 2.2);
    const pulse = 0.22 * breath * buzz;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Tight, clean neon aura aligned to the billboard's tilt
    ctx.save();
    ctx.translate(583.5, 277.5);
    ctx.rotate(-0.42);
    ctx.scale(1, 0.68);
    const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 78);
    halo.addColorStop(0, `rgba(103, 232, 249, ${pulse})`);
    halo.addColorStop(0.5, `rgba(56, 189, 248, ${pulse * 0.45})`);
    halo.addColorStop(0.82, `rgba(168, 85, 247, ${pulse * 0.14})`);
    halo.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(-82, -82, 164, 164);
    ctx.restore();

    // Clean cyan light spill on the bridge roof directly underneath
    ctx.save();
    ctx.translate(608, 319);
    ctx.rotate(-0.34);
    ctx.scale(1, 0.22);
    const spill = ctx.createRadialGradient(0, 0, 4, 0, 0, 68);
    spill.addColorStop(0, `rgba(103, 232, 249, ${pulse * 0.62})`);
    spill.addColorStop(1, 'rgba(103, 232, 249, 0)');
    ctx.fillStyle = spill;
    ctx.fillRect(-72, -72, 144, 144);
    ctx.restore();

    ctx.restore();

    // Crisp decoupled `AI` neon border & lettering on top (flickers cleanly in sync with `buzz`!)
    if (this.aiSignLoaded) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.92 * buzz + 0.08 * breath);
      ctx.drawImage(this.aiSignImg, 532, 232);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.24 * breath * buzz;
      ctx.drawImage(this.aiSignImg, 532, 232);
      ctx.restore();
    }
  }

  /** Dark smoke streaming off the two funnels in the wind. */
  private drawFunnelSmoke(ctx: CanvasRenderingContext2D, t: number): void {
    const puffs = getSharedFunnelPuffs();
    if (!puffs.length) return;
    const tops = [
      { x: 262, y: 350 },
      { x: 348, y: 292 },
    ];
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    tops.forEach((top, f) => {
      for (let j = 0; j < 7; j++) {
        const life = (t * 0.13 + j / 7 + f * 0.07) % 1;
        const img = puffs[(j + f) % puffs.length];
        const scale = 0.55 + life * 1.5;
        const w = img.width * scale;
        const h = img.height * scale;
        const px = top.x - life * 170 - Math.sin(life * 6 + j * 1.7) * 10;
        const py = top.y - life * 118 - Math.sin(life * 4 + j) * 6;
        ctx.globalAlpha = Math.sin(Math.min(1, life * 1.15) * Math.PI) * 0.42;
        ctx.drawImage(img, Math.round(px - w / 2), Math.round(py - h / 2), Math.round(w), Math.round(h));
      }
    });
    ctx.restore();
  }

  /** Find the lit windows on the stern half of the ship and compile each cluster into one Path2D. */
  private findSternWindows(img: HTMLImageElement, offsetX = 0, offsetY = 0): Path2D[] {
    const rx = Math.max(0, 176 - offsetX);
    const ry = Math.max(0, 310 - offsetY);
    const rw = Math.min(img.naturalWidth - rx, 660);
    const rh = Math.min(img.naturalHeight - ry, 310);
    if (rw <= 0 || rh <= 0) return [];
    const c = document.createElement('canvas');
    c.width = rw;
    c.height = rh;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, rx, ry, rw, rh, 0, 0, rw, rh);
    const d = g.getImageData(0, 0, rw, rh).data;
    c.width = 0;
    c.height = 0;
    const warm = (i: number) => d[i + 3] > 110 && d[i] > 195 && d[i + 1] > 140 && d[i] - d[i + 2] > 55;
    const seen = new Uint8Array(rw * rh);
    const found: Array<{ cy: number; path: Path2D }> = [];
    for (let start = 0; start < rw * rh; start++) {
      if (seen[start] || !warm(start * 4)) continue;
      const stack = [start];
      const cells: number[] = [];
      seen[start] = 1;
      while (stack.length) {
        const at = stack.pop()!;
        cells.push(at);
        const x = at % rw;
        for (const nb of [at - 1, at + 1, at - rw, at + rw]) {
          if (nb < 0 || nb >= rw * rh || seen[nb]) continue;
          if ((nb === at - 1 && x === 0) || (nb === at + 1 && x === rw - 1)) continue;
          if (!warm(nb * 4)) continue;
          seen[nb] = 1;
          stack.push(nb);
        }
      }
      if (cells.length < 10 || cells.length > 2600) continue;
      cells.sort((p, q) => p - q);
      const runs: Array<[number, number, number]> = [];
      let sumY = 0;
      for (const cell of cells) {
        const x = (cell % rw) + rx + offsetX;
        const y = Math.floor(cell / rw) + ry + offsetY;
        sumY += y;
        const last = runs[runs.length - 1];
        if (last && last[1] === y && last[0] + last[2] === x) last[2] += 1;
        else runs.push([x, y, 1]);
      }
      const path = new Path2D();
      for (const [x, y, w] of runs) path.rect(x, y, w, 1);
      found.push({ cy: sumY / cells.length, path });
    }
    found.sort((p, q) => q.cy - p.cy);
    return found.map((f) => f.path);
  }

  /**
   * The lit windows shimmer: each one swells a little brighter and settles again at its own pace, as
   * if people are moving about inside. Light is only ever added, never painted over, so the ship art
   * underneath is untouched.
   */
  private drawWindowShimmer(ctx: CanvasRenderingContext2D, t: number, tr: TitleParallaxTransform): void {
    const wins = this.sternWindows;
    if (!wins.length) return;
    ctx.save();
    ctx.translate(tr.shipOffsetX, tr.shipOffsetY);
    ctx.translate(720, 620);
    ctx.rotate(tr.shipRollRad);
    ctx.translate(-720, -620);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < wins.length; i++) {
      const pace = 0.5 + this.noise01(i + 11) * 1.1;
      const swell = Math.max(0, Math.sin(t * pace + i * 2.3));
      const a = swell * swell * swell * 0.2;
      if (a < 0.02) continue;
      ctx.fillStyle = `rgba(255, 210, 120, ${a})`;
      ctx.fill(wins[i]);
    }
    ctx.restore();
  }

  private drawSpeechBubble(ctx: CanvasRenderingContext2D): void {
    if (!this.activeBark || this.dimmedPanelMode || this.launchDiveActive) return;
    const actor = this.actors[this.activeBark.id];
    if (!actor) return;

    const hb = actor.lastHitbox;
    const prof = PROFILES[hb.id];
    const age = this.activeBark.timer;
    const maxT = this.activeBark.maxTimer;
    const popAlpha = age < 0.14 ? age / 0.14 : age > maxT - 0.3 ? (maxT - age) / 0.3 : 1;
    const popOffsetY = age < 0.14 ? (1 - age / 0.14) * 6 : 0;

    ctx.save();
    // When the scene is drawn small, enlarge the bubble so the line stays readable.
    const grow = Math.max(1, Math.min(1.5, 1 / this.viewScale));
    ctx.translate(hb.headX, hb.headY - 8);
    ctx.scale(grow, grow);
    ctx.translate(-hb.headX, -(hb.headY - 8));
    ctx.globalAlpha = Math.max(0, Math.min(1, popAlpha));
    ctx.font = '700 11.5px "JetBrains Mono", monospace';
    const bark = this.activeBark;
    const nameStr = (bark.nameStr ??= prof.name.toUpperCase());
    const copyStr = bark.text;
    const nameW = (bark.nameW ??= ctx.measureText(nameStr).width);
    const copyW = (bark.copyW ??= ctx.measureText(copyStr).width);
    const bw = Math.round(nameW + copyW + 34);
    const bh = 26;

    const cssW = this.cssW || window.innerWidth;
    const visRightImgX = Math.min(
      1358,
      (cssW - this.viewOffsetX) / Math.max(0.001, this.viewScale) - 14,
    );
    const bx = Math.max(620, Math.min(hb.headX + (visRightImgX - hb.headX) / grow - bw, hb.headX - bw * 0.5));
    const by = Math.max(210, hb.headY - 34 + popOffsetY);

    // Refined Dark-Glass Pill with layered offset drop-shadow (avoids per-frame ctx.shadowBlur pass)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.roundRect(bx - 2, by + 2, bw + 4, bh + 6, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.roundRect(bx, by + 4, bw, bh, 6);
    ctx.fill();

    ctx.fillStyle = 'rgba(8, 14, 28, 0.92)';
    ctx.strokeStyle = prof.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 6);
    ctx.fill();
    ctx.stroke();

    const tailX = Math.max(bx + 14, Math.min(bx + bw - 14, hb.headX));
    ctx.fillStyle = 'rgba(8, 14, 28, 0.92)';
    ctx.beginPath();
    ctx.moveTo(tailX - 5, by + bh - 1);
    ctx.lineTo(tailX + 5, by + bh - 1);
    ctx.lineTo(tailX, by + bh + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = prof.color;
    ctx.beginPath();
    ctx.moveTo(tailX - 5, by + bh - 0.5);
    ctx.lineTo(tailX, by + bh + 6);
    ctx.lineTo(tailX + 5, by + bh - 0.5);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.fillStyle = prof.color;
    ctx.fillText(nameStr, bx + 10, by + bh * 0.5 + 0.5);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
    ctx.fillRect(Math.round(bx + 15 + nameW), by + 6, 1, bh - 12);

    ctx.fillStyle = '#f8fafc';
    ctx.fillText(copyStr, bx + 22 + nameW, by + bh * 0.5 + 0.5);
    ctx.restore();
  }
}
