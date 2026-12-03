import {
  CardRange,
  CareerDifficulty,
  CpuPersonaDef,
  CpuPersonaId,
  DeckCardDef,
  DeckCardId,
  DeckKitDef,
  DeckKitId,
  GadgetDef,
  GadgetId,
  LootItemDef,
  LootItemId,
  ManagerId,
  MutatorDef,
  PerkDef,
  PlayerLoadout,
  ShipConfig,
} from '../core/types';

export const ALL_MANAGER_IDS: ManagerId[] = ['justin', 'brian', 'michael', 'travis'];

export interface CharacterProfile {
  name: string;
  archetype: string;
  homeRoomLabel: string;
  traitName: string;
  traitDesc: string;
  color: number;
  cssColor: string;
  portraitKey: string;
  portraitPath: string;
  griftBarks: string[];
  fixBarks: string[];
  scrambleBarks: string[];
  sabotageBarks: string[];
  grudgeBarks: string[];
  drenchedBarks: string[];
  foiledBarks: string[];
  whistleblowBarks: string[];
  linkedinPost: (offerTitle: string, compK: number) => string;
}

export const RIVAL_PROFILES: Record<ManagerId, CharacterProfile> = {
  justin: {
    name: 'Justin',
    archetype: 'The Reluctant Manager',
    homeRoomLabel: "Justin's AI Lounge",
    traitName: 'Reluctant IC-at-Heart',
    traitDesc:
      'Starts with +$80K higher Offer ($330K), and every Green Fix Card pays +$75K extra!',
    color: 0x2dd4bf,
    cssColor: '#2dd4bf',
    portraitKey: 'portrait_justin',
    portraitPath: 'assets/characters/justin_portrait.png',
    griftBarks: [
      'Recording one AI demo so recruiters call me back.',
      'Slapping a wrapper on it just to get off this boat.',
    ],
    fixBarks: [
      'Move over—opening an IDE and fixing this myself.',
      'Ten minutes of real code beats six alignment syncs!',
    ],
    scrambleBarks: [
      'Staff IC offer with zero direct reports—out of my way!',
      'All 3 Badges stamped—goodbye 1-on-1s, hello chopper!',
    ],
    sabotageBarks: ['Routing this fire-drill to your org!'],
    grudgeBarks: ['You stuck me with PagerDuty last quarter—never again!'],
    drenchedBarks: ['MY SKY-BLUE OXFORD!!'],
    foiledBarks: ['Don’t make me stay and run Q4 calibration!!'],
    whistleblowBarks: ['This "AI Agent" is three regexes in a trenchcoat!'],
    linkedinPost: (offerTitle, compK) =>
      `Relieved to step off S.S. Synergy for ${offerTitle} ($${compK}K TC—zero direct reports)! Wishing whoever inherited my calendar absolute strength.`,
  },
  brian: {
    name: 'Brian',
    archetype: 'Upper-Deck Thought Leader',
    homeRoomLabel: "Brian's Promenade",
    traitName: 'Viral Threadcraft',
    traitDesc:
      'Starts with ✨ HYPE Badge already stamped, and Gold Hype & Blue Network Cards pay +$60K extra!',
    color: 0x60a5fa,
    cssColor: '#60a5fa',
    portraitKey: 'portrait_brian',
    portraitPath: 'assets/characters/brian_portrait.png',
    griftBarks: [
      '12-part thread live—competing offers incoming!',
      'Why weld pipes when a Loom demo adds +$250K?!',
    ],
    fixBarks: ['Quick hotfix so my Impact Badge clears.'],
    scrambleBarks: ['Highest offer takes the helicopter—step aside!'],
    sabotageBarks: ['Re-scoping this flood downstairs!'],
    grudgeBarks: ['You stuck me with PagerDuty last ship—payback time!'],
    drenchedBarks: ['MY CHAMBRAY SHIRT!!'],
    foiledBarks: ['Wait—your offer beat mine?!'],
    whistleblowBarks: ['Exposing your mock demo to the recruiter panel!'],
    linkedinPost: (offerTitle, compK) =>
      `Humbled to announce my next chapter as ${offerTitle} ($${compK}K TC)! Proud of spearheading 14 viral AI demos before departure.`,
  },
  michael: {
    name: 'Michael',
    archetype: 'High-Velocity Hype Machine',
    homeRoomLabel: "Michael's Platform",
    traitName: '10x Re-Org Velocity',
    traitDesc:
      'Purple Sabotage Cards pay +$95K extra, and fixing Rival rooms steals +$70K more!',
    color: 0xf59e0b,
    cssColor: '#f59e0b',
    portraitKey: 'portrait_michael',
    portraitPath: 'assets/characters/michael_portrait.png',
    griftBarks: ['Shipping 10x AI Wrapper—offer going vertical!'],
    fixBarks: ['Quick patch for the Impact Badge—let’s go!'],
    scrambleBarks: ['Top TC on the pad—VP parachute is MINE!'],
    sabotageBarks: ['Pulling the floor grate—gravity is 10x leverage!'],
    grudgeBarks: ['You left me with 47 alerts—catch every re-org!'],
    drenchedBarks: ['MY LACOSTE POLO!!'],
    foiledBarks: ['Blocked on the stairs?! Unbelievable!'],
    whistleblowBarks: ['Auditing your fake demo—my recruiter now!'],
    linkedinPost: (offerTitle, compK) =>
      `LET’S GO!! Joining RocketScale as ${offerTitle} ($${compK}K TC)! Shipped 10x velocity and out-negotiated the entire deck! 🚀`,
  },
  travis: {
    name: 'Travis',
    archetype: 'The Bulkhead Pragmatist',
    homeRoomLabel: "Travis's Engine",
    traitName: 'Infra War-Stories',
    traitDesc:
      'Starts with 🛠 IMPACT Badge already stamped, and Green Fix Cards drain -1 extra Water & pay +$70K extra!',
    color: 0xa78bfa,
    cssColor: '#a78bfa',
    portraitKey: 'portrait_travis',
    portraitPath: 'assets/characters/travis_portrait.png',
    griftBarks: ['Fine—recording one shiny AI demo for the Hype Badge!'],
    fixBarks: ['Every pipe I weld jacks up my competing offer!'],
    scrambleBarks: ['3/3 Badges & top TC—taking that chopper!'],
    sabotageBarks: ['Sealing the stairs—bail your own tech debt!'],
    grudgeBarks: ['I drowned in the Engine Room because of you!'],
    drenchedBarks: ['Seriously?! I JUST pumped this room dry!'],
    foiledBarks: ['Stairs locked?! Rerouting!'],
    whistleblowBarks: ['Tearing down this fake AI sticker—read the logs!'],
    linkedinPost: (offerTitle, compK) =>
      `After keeping the pumps alive through three re-orgs, I’ve accepted ${offerTitle} ($${compK}K TC). Wishing the next on-call lead dry boots.`,
  },
};

export const GADGET_CATALOG: Record<GadgetId, GadgetDef> = {
  bilge_vacuum: {
    id: 'bilge_vacuum',
    name: 'Bilge Vacuum',
    icon: '🧯',
    shortLabel: '-2🌊 Own Room',
    description: '0 Actions: Instantly drain -2 Water & clear Leak in your room (or floodiest room).',
    cooldownTurns: 3,
    maxCharges: 0,
    unlockedByDefault: true,
  },
  viral_embargo: {
    id: 'viral_embargo',
    name: 'Viral Embargo',
    icon: '📣',
    shortLabel: '+$150K Next Card',
    description: '0 Actions: Boost the next card you play this turn by +$150K!',
    cooldownTurns: 0,
    maxCharges: 2,
    unlockedByDefault: true,
  },
  poach_hook: {
    id: 'poach_hook',
    name: 'Poach Hook',
    icon: '🪝',
    shortLabel: 'Steal $130K (#1)',
    description: '0 Actions: Steal $130K directly from the #1 Leading Rival!',
    cooldownTurns: 0,
    maxCharges: 1,
    unlockedByDefault: true,
  },
  mag_clamp: {
    id: 'mag_clamp',
    name: 'Mag-Lock Clamp',
    icon: '🚧',
    shortLabel: 'Clear/Lock Stairs',
    description: '0 Actions: Clear locked stairs on your side OR lock Leading Rival’s stairs (2T).',
    cooldownTurns: 3,
    maxCharges: 0,
    unlockedByDefault: true,
  },
  nitro_brew: {
    id: 'nitro_brew',
    name: 'Nitro Cold Brew',
    icon: '☕',
    shortLabel: '+1 Extra Action!',
    description: '0 Actions: Gain +1 Extra Action (⚡) immediately this turn!',
    cooldownTurns: 0,
    maxCharges: 1,
    unlockedByDefault: false,
    unlockHint: 'Win 1 ship or click Unlock All',
  },
  remote_detonator: {
    id: 'remote_detonator',
    name: 'Remote Detonator',
    icon: '💣',
    shortLabel: 'Detonate Bomb',
    description: '0 Actions: Detonate any active AI Bomb now (+2🌊 to room & +$165K to you)!',
    cooldownTurns: 0,
    maxCharges: 2,
    unlockedByDefault: false,
    unlockHint: 'Plant or audit 2 Bombs, or click Unlock All',
  },
  vip_pass: {
    id: 'vip_pass',
    name: 'VIP Helipad Pass',
    icon: '🚁',
    shortLabel: 'Free Helipad Hop',
    description: '0 Actions: Teleport straight onto the Top-Right Helipad!',
    cooldownTurns: 0,
    maxCharges: 1,
    unlockedByDefault: false,
    unlockHint: 'Win a match with $3,000K+ TC, or click Unlock All',
  },
};

export const LOOT_ITEM_CATALOG: Record<LootItemId, LootItemDef> = {
  patch_kit: {
    id: 'patch_kit',
    name: 'Flex-Tape Kit',
    icon: '🧰',
    shortEffect: '-2🌊 & Clear Leak',
  },
  offer_wire: {
    id: 'offer_wire',
    name: 'Offer Wire',
    icon: '💼',
    shortEffect: 'Instant +$220K!',
  },
  reorg_memo: {
    id: 'reorg_memo',
    name: 'Bump Memo',
    icon: '🍌',
    shortEffect: 'Bump #1 Off Pad +$120K',
  },
};

export const CPU_PERSONA_CATALOG: Record<CpuPersonaId, CpuPersonaDef> = {
  sprinter: {
    id: 'sprinter',
    name: 'Early Sprinter',
    icon: '🏃',
    shortTag: 'Rushes Chopper #1',
    preferredGadget: 'vip_pass',
  },
  whale: {
    id: 'whale',
    name: 'Greedy Whale',
    icon: '💰',
    shortTag: 'Hoards for Big Chopper',
    preferredGadget: 'viral_embargo',
  },
  bomber: {
    id: 'bomber',
    name: 'Chaos Bomber',
    icon: '💣',
    shortTag: 'Plants AI Bombs',
    preferredGadget: 'remote_detonator',
  },
  hunter: {
    id: 'hunter',
    name: 'Leader Hunter',
    icon: '😈',
    shortTag: 'Sabotages #1',
    preferredGadget: 'poach_hook',
  },
  auditor: {
    id: 'auditor',
    name: 'Dry-Deck Auditor',
    icon: '🛡️',
    shortTag: 'Defuses & Drains',
    preferredGadget: 'bilge_vacuum',
  },
};

/**
 * Printed range of every card (see CARD_RANGE_LABEL for the on-card tag).
 *  - onsite: you must be standing in the target room (most fixes, demos and blames)
 *  - reach1: the target can be your room or one next to it (through a door or ladder)
 *  - remote: works from anywhere (Slack / Calendar plays, Helipad Bump, movement tricks)
 */
export const CARD_RANGE: Record<DeckCardId, CardRange> = {
  root_cause_patch: 'onsite',
  refactor_sprint: 'onsite',
  dry_deck_bonus: 'onsite',
  full_stack_overhaul: 'onsite',
  bilge_overdrive: 'reach1',
  ship_ai_demo: 'onsite',
  keynote_deck: 'onsite',
  ai_wrapper_hack: 'onsite',
  double_keynote: 'onsite',
  unicorn_keynote: 'onsite',
  exec_coffee_chat: 'onsite',
  code_audit: 'onsite',
  backchannel_ref: 'onsite',
  poach_rival_offer: 'reach1',
  boardroom_coup: 'remote',
  flush_grate: 'reach1',
  reorg_ticket: 'onsite',
  calendar_blockade: 'remote',
  helipad_bump: 'remote',
  hostile_reorg: 'remote',
  fire_pole: 'remote',
  sprint_dash: 'remote',
  skeleton_key: 'remote',
  calendar_hijack: 'remote',
};

export const CARD_RANGE_LABEL: Record<CardRange, string> = {
  onsite: 'ON-SITE',
  reach1: 'REACH 1',
  remote: 'REMOTE',
};

const DECK_CARD_BASE: Record<DeckCardId, Omit<DeckCardDef, 'range'>> = {
  fire_pole: {
    id: 'fire_pole',
    name: 'Fire Pole',
    category: 'sabotage',
    apCost: 0,
    selfTarget: true,
    badgeGranted: null,
    icon: '🧯',
    shortRule: 'Free: for the rest of this turn, sliding DOWN any ladder costs 0 MP.',
    statChips: [
      { label: '🧯 Slides cost 0 MP', tone: 'step' },
      { label: '0⚡ Free', tone: 'step' },
    ],
    targetTag: 'Play any time on your turn',
  },
  sprint_dash: {
    id: 'sprint_dash',
    name: 'Sprint',
    category: 'sabotage',
    apCost: 0,
    selfTarget: true,
    badgeGranted: null,
    icon: '🥾',
    shortRule: 'Free: gain +3 MP right now.',
    statChips: [
      { label: '🥾 +3 MP', tone: 'step' },
      { label: '0⚡ Free', tone: 'step' },
    ],
    targetTag: 'Play any time on your turn',
  },
  skeleton_key: {
    id: 'skeleton_key',
    name: 'Skeleton Key',
    category: 'sabotage',
    apCost: 0,
    selfTarget: true,
    badgeGranted: null,
    icon: '🗝️',
    shortRule: 'Free: for the rest of this turn, walk through locked ladders and closed bulkheads.',
    statChips: [
      { label: '🗝️ Pass Locked Ladders', tone: 'step' },
      { label: '0⚡ Free', tone: 'step' },
    ],
    targetTag: 'Play any time on your turn',
  },
  calendar_hijack: {
    id: 'calendar_hijack',
    name: 'Calendar Hijack',
    category: 'sabotage',
    apCost: 1,
    selfTarget: true,
    badgeGranted: null,
    icon: '📅',
    shortRule: 'Double-book everyone: you take the FIRST initiative slot next round and gain $TC.',
    statChips: [
      { label: '📅 Act First Next Round', tone: 'step' },
      { label: '💵 +$120K', tone: 'cash' },
    ],
    targetTag: 'Works from anywhere',
  },
  root_cause_patch: {
    id: 'root_cause_patch',
    name: 'Heroic Hotfix',
    category: 'fix',
    apCost: 1,
    badgeGranted: 'impact',
    icon: '🛠',
    shortRule: 'Clear room leak/bomb, drain -1 Water, and add $TC (+bonus if Rival room).',
    statChips: [
      { label: '💧 -1 Water & Fix', tone: 'water' },
      { label: '💵 +$170K', tone: 'cash' },
    ],
    targetTag: 'Click any room w/ Leak or Water',
  },
  bilge_overdrive: {
    id: 'bilge_overdrive',
    name: 'Emergency Bailout',
    category: 'fix',
    apCost: 1,
    badgeGranted: 'impact',
    icon: '💧',
    shortRule: 'Drain -2 Water from any flooded room and boost your Offer.',
    statChips: [
      { label: '💧 -2 Water', tone: 'water' },
      { label: '💵 +$165K', tone: 'cash' },
    ],
    targetTag: 'Click any flooded room',
  },
  refactor_sprint: {
    id: 'refactor_sprint',
    name: 'Clean Refactor',
    category: 'fix',
    apCost: 1,
    badgeGranted: 'impact',
    icon: '⚙',
    shortRule: 'Clear leak/bomb, drain -1 Water, and gain big $TC.',
    statChips: [
      { label: '💧 -1 Water & Fix', tone: 'water' },
      { label: '💵 +$195K', tone: 'cash' },
    ],
    targetTag: 'Click your room or any Leak',
  },
  dry_deck_bonus: {
    id: 'dry_deck_bonus',
    name: 'Zero-Inbox Polish',
    category: 'fix',
    apCost: 1,
    badgeGranted: 'impact',
    icon: '🧼',
    shortRule: 'Drain -1 Water & clear Leak; pays huge +$265K if room ends at 0/4 Dry!',
    statChips: [
      { label: '🧼 0/4 Dry Jackpot', tone: 'water' },
      { label: '💵 +$265K', tone: 'cash' },
    ],
    targetTag: 'Click any room (best at ≤1/4)',
  },
  ship_ai_demo: {
    id: 'ship_ai_demo',
    name: 'Flashy AI Demo',
    category: 'hype',
    apCost: 1,
    badgeGranted: 'hype',
    icon: '✨',
    shortRule: 'Plant a 2-Turn AI Timebomb (plant on Rivals!) for big $TC.',
    statChips: [
      { label: '💵 +$210K', tone: 'cash' },
      { label: '💣 Plant 2T Bomb', tone: 'hazard' },
    ],
    targetTag: 'Click any room (best on Rivals!)',
  },
  keynote_deck: {
    id: 'keynote_deck',
    name: 'Viral Launch',
    category: 'hype',
    apCost: 1,
    badgeGranted: 'hype',
    icon: '🚀',
    shortRule: 'Huge $TC boost, but adds +1 Water to your own room.',
    statChips: [
      { label: '💵 +$240K', tone: 'cash' },
      { label: '⚠️ +1🌊 Your Room', tone: 'hazard' },
    ],
    targetTag: 'Click any room to launch',
  },
  ai_wrapper_hack: {
    id: 'ai_wrapper_hack',
    name: '10x AI Wrapper',
    category: 'hype',
    apCost: 1,
    badgeGranted: 'hype',
    icon: '🤖',
    shortRule: 'Replace a room Leak with a 2-Turn Timebomb for big $TC.',
    statChips: [
      { label: '💵 +$220K', tone: 'cash' },
      { label: '💣 Leak → 2T Bomb', tone: 'hazard' },
    ],
    targetTag: 'Click any room',
  },
  double_keynote: {
    id: 'double_keynote',
    name: 'Mega-Keynote Drop',
    category: 'hype',
    apCost: 1,
    badgeGranted: 'hype',
    icon: '🎆',
    shortRule: 'Massive +$285K payout, plants 2T Timebombs in target & a Rival room!',
    statChips: [
      { label: '💵 +$285K', tone: 'cash' },
      { label: '💣💣 Dual Bombs', tone: 'hazard' },
    ],
    targetTag: 'Click any Rival room',
  },
  exec_coffee_chat: {
    id: 'exec_coffee_chat',
    name: 'Recruiter Espresso',
    category: 'network',
    apCost: 1,
    badgeGranted: 'network',
    icon: '☕',
    shortRule: 'Visit the dry Top-Deck Lounge for safe $TC & Network Badge.',
    statChips: [
      { label: '💵 +$190K', tone: 'cash' },
      { label: '☕ Safe Top Deck', tone: 'step' },
    ],
    targetTag: 'Click Top-Left Lounge',
  },
  code_audit: {
    id: 'code_audit',
    name: 'Expose Rival Demo',
    category: 'network',
    apCost: 1,
    badgeGranted: 'network',
    icon: '🔍',
    shortRule: 'Audit a Rival room (steals extra $TC if defusing an AI Bomb!).',
    statChips: [
      { label: '💵 +$245K / $185K', tone: 'cash' },
      { label: '🔍 Steal from Rival', tone: 'water' },
    ],
    targetTag: 'Click any Rival room',
  },
  backchannel_ref: {
    id: 'backchannel_ref',
    name: 'Backchannel Call',
    category: 'network',
    apCost: 1,
    badgeGranted: 'network',
    icon: '🤝',
    shortRule: 'Take a quiet recruiter call in the Lounge or any calm room.',
    statChips: [
      { label: '💵 +$185K', tone: 'cash' },
      { label: '🤝 Calm Room', tone: 'step' },
    ],
    targetTag: 'Click Lounge or calm room',
  },
  poach_rival_offer: {
    id: 'poach_rival_offer',
    name: 'Poach Rival Offer',
    category: 'network',
    apCost: 1,
    badgeGranted: 'network',
    icon: '💼',
    shortRule: 'Steal $95K from target Rival’s Offer (+$215K to you) & stamp Network!',
    statChips: [
      { label: '🏴‍☠️ Steal $95K', tone: 'hazard' },
      { label: '💵 +$215K', tone: 'cash' },
    ],
    targetTag: 'Click any Rival room',
  },
  flush_grate: {
    id: 'flush_grate',
    name: 'Flush Floor Grate',
    category: 'sabotage',
    apCost: 1,
    badgeGranted: null,
    icon: '▼',
    shortRule: 'Dump -2 Water from an Upper room straight onto the room below!',
    statChips: [
      { label: '💧 -2🌊 Downstairs', tone: 'water' },
      { label: '💵 +$170K', tone: 'cash' },
    ],
    targetTag: 'Click flooded Upper room',
  },
  reorg_ticket: {
    id: 'reorg_ticket',
    name: 'Dump Blame Re-Org',
    category: 'sabotage',
    apCost: 1,
    badgeGranted: null,
    icon: '🔀',
    shortRule: 'Move Leak & 1 Water onto Leading Rival’s room + gain $TC!',
    statChips: [
      { label: '🔀 Dump on Rival', tone: 'hazard' },
      { label: '💵 +$175K', tone: 'cash' },
    ],
    targetTag: 'Click room w/ Leak or Water',
  },
  calendar_blockade: {
    id: 'calendar_blockade',
    name: 'Lock Rival Stairs',
    category: 'sabotage',
    apCost: 1,
    badgeGranted: null,
    icon: '🔒',
    shortRule: 'Lock a stairwell for 2 Turns to trap rivals below + gain $TC!',
    statChips: [
      { label: '🔒 Lock Stairs 2T', tone: 'hazard' },
      { label: '💵 +$145K', tone: 'cash' },
    ],
    targetTag: 'Click Left or Right room',
  },
  helipad_bump: {
    id: 'helipad_bump',
    name: 'Helipad Ejector',
    category: 'sabotage',
    apCost: 1,
    badgeGranted: null,
    icon: '🍌',
    shortRule: 'Knock Rivals off the Helipad back to Deck 1 (or flood #1 Rival) + $195K!',
    statChips: [
      { label: '🍌 Boot Off Helipad', tone: 'hazard' },
      { label: '💵 +$195K', tone: 'cash' },
    ],
    targetTag: 'Click Helipad or Rival room',
  },
  full_stack_overhaul: {
    id: 'full_stack_overhaul',
    name: 'Full-Stack Overhaul',
    category: 'fix',
    apCost: 2,
    badgeGranted: 'impact',
    icon: '🏗️',
    shortRule: '2⚡ Power Play: Drain -3 Water & clear Hazard here, plus -1 Water ship-wide!',
    statChips: [
      { label: '🏗️ -3🌊 & Ship -1🌊', tone: 'water' },
      { label: '💵 +$365K', tone: 'cash' },
    ],
    targetTag: '2⚡ Power: Click any room',
  },
  unicorn_keynote: {
    id: 'unicorn_keynote',
    name: 'Keynote Acquisition',
    category: 'hype',
    apCost: 2,
    badgeGranted: 'hype',
    icon: '🦄',
    shortRule: '2⚡ Power Play: Massive +$420K surge & plants 2-Turn AI Bombs in 2 Rival rooms!',
    statChips: [
      { label: '🦄 +$420K Surge', tone: 'cash' },
      { label: '💣💣 Rival Bombs', tone: 'hazard' },
    ],
    targetTag: '2⚡ Power: Click any Rival room',
  },
  boardroom_coup: {
    id: 'boardroom_coup',
    name: 'Executive Poach Sweep',
    category: 'network',
    apCost: 2,
    badgeGranted: 'network',
    icon: '👑',
    shortRule: '2⚡ Power Play: Poach $85K from EVERY active Rival & gain +$375K!',
    statChips: [
      { label: '👑 Drain All Rivals', tone: 'step' },
      { label: '💵 +$375K', tone: 'cash' },
    ],
    targetTag: '2⚡ Power: Click Lounge or Rival room',
  },
  hostile_reorg: {
    id: 'hostile_reorg',
    name: 'Hostile Re-Org Blitz',
    category: 'sabotage',
    apCost: 2,
    badgeGranted: null,
    icon: '⚡',
    shortRule: '2⚡ Power Play: Boot all Rivals off Top Deck, lock stairs 2T & gain +$345K!',
    statChips: [
      { label: '⚡ Clear Roof & Lock', tone: 'hazard' },
      { label: '💵 +$345K', tone: 'cash' },
    ],
    targetTag: '2⚡ Power: Click Helipad or any room',
  },
};

export const DECK_CARD_CATALOG: Record<DeckCardId, DeckCardDef> = Object.fromEntries(
  (Object.keys(DECK_CARD_BASE) as DeckCardId[]).map((id) => [
    id,
    { ...DECK_CARD_BASE[id], range: CARD_RANGE[id] },
  ]),
) as Record<DeckCardId, DeckCardDef>;

export const DECK_KIT_CATALOG: Record<DeckKitId, DeckKitDef> = {
  clean_savior: {
    id: 'clean_savior',
    name: 'Clean-Code Savior',
    icon: '🛠',
    tagline: 'Dry-room jackpots, Full-Stack Overhaul & bomb defusals',
    cards: [
      'root_cause_patch',
      'refactor_sprint',
      'bilge_overdrive',
      'dry_deck_bonus',
      'full_stack_overhaul',
      'ship_ai_demo',
      'exec_coffee_chat',
      'code_audit',
      'fire_pole',
    ],
  },
  ai_hypefluencer: {
    id: 'ai_hypefluencer',
    name: 'AI Hypefluencer',
    icon: '🚀',
    tagline: 'Massive $TC launches, Keynote Acquisition & AI Bombs',
    cards: [
      'ship_ai_demo',
      'keynote_deck',
      'ai_wrapper_hack',
      'unicorn_keynote',
      'refactor_sprint',
      'exec_coffee_chat',
      'backchannel_ref',
      'reorg_ticket',
      'sprint_dash',
    ],
  },
  hostile_takeover: {
    id: 'hostile_takeover',
    name: 'Hostile Takeover',
    icon: '🏴‍☠️',
    tagline: 'Boot rivals off Helipad, Hostile Re-Org & dump floods',
    cards: [
      'helipad_bump',
      'reorg_ticket',
      'flush_grate',
      'hostile_reorg',
      'root_cause_patch',
      'ai_wrapper_hack',
      'code_audit',
      'poach_rival_offer',
      'skeleton_key',
    ],
  },
  exec_insider: {
    id: 'exec_insider',
    name: 'Executive Insider',
    icon: '☕',
    tagline: 'Safe Lounge payouts, Executive Poach Sweep & stair control',
    cards: [
      'exec_coffee_chat',
      'poach_rival_offer',
      'code_audit',
      'boardroom_coup',
      'bilge_overdrive',
      'dry_deck_bonus',
      'ship_ai_demo',
      'full_stack_overhaul',
      'calendar_hijack',
    ],
  },
};

export const DEFAULT_MANAGER_LOADOUTS: Record<ManagerId, PlayerLoadout> = {
  justin: {
    gadgetId: 'bilge_vacuum',
    deckKitId: 'clean_savior',
    startingPerkId: 'servant_leadership',
    shuffleRooms: true,
  },
  brian: {
    gadgetId: 'viral_embargo',
    deckKitId: 'ai_hypefluencer',
    startingPerkId: 'thought_leader_podcast',
    shuffleRooms: true,
  },
  michael: {
    gadgetId: 'poach_hook',
    deckKitId: 'hostile_takeover',
    startingPerkId: 'raci_ninja',
    shuffleRooms: true,
  },
  travis: {
    gadgetId: 'mag_clamp',
    deckKitId: 'exec_insider',
    startingPerkId: 'zero_inbox_trophy',
    shuffleRooms: true,
  },
};

export const CRISIS_TITLES: Record<'sev1_leak' | 'p0_ticket', string[]> = {
  sev1_leak: [
    'Burst Coolant Pipe',
    'Prod DB Leak',
    'Cascading 502 Flood',
    'Auth Gateway Leak',
  ],
  p0_ticket: [
    'Burst Coolant Pipe',
    'Prod DB Leak',
    'Cascading 502 Flood',
    'Auth Gateway Leak',
  ],
};

export const SLACK_CHANNEL_QUOTES: string[] = [
  'Highest $TC Offer on the Helipad wins the seat when a Chopper lands!',
  'Customize your Gadget, 9-Card Kit & Starting Gear before boarding!',
  'A 🎁 Supply Crate lands in the Cargo Hold every 2 rounds: first manager to walk in takes it!',
];

export const PERK_CATALOG: PerkDef[] = [
  {
    id: 'combo_architect',
    name: 'Matrix-Org Lanyard',
    relicIcon: '🔗',
    tagline: 'Cross-Functional combos pay double',
    description:
      'Your Cross-Functional combo bonuses are doubled: +$150K for a second kind of action in a turn, +$300K for a third.',
    costCashK: 120,
    unlockedByDefault: true,
  },
  {
    id: 'storm_chaser',
    name: 'Waterproof Offer Letter',
    relicIcon: '🌊',
    tagline: 'Your Hazard Pay counts one flood stage higher',
    description:
      'You earn Hazard Pay as if the ship were one flood stage deeper: +15% on every payout from the very first round, and more as it floods.',
    costCashK: 130,
    unlockedByDefault: true,
  },
  {
    id: 'servant_leadership',
    name: 'Split Mechanical Keyboard',
    relicIcon: '⌨️',
    tagline: 'Green Fix Cards pay +$85K extra',
    description: 'Every Green Fix Card adds +$85K extra to your Offer.',
    costCashK: 85,
    unlockedByDefault: true,
  },
  {
    id: 'thought_leader_podcast',
    name: 'Substack Megaphone',
    relicIcon: '🎙️',
    tagline: '+$110K whenever ANY AI Bomb bursts or gets audited',
    description: 'Gain +$110K automatically whenever any AI Timebomb bursts or gets exposed.',
    costCashK: 75,
    unlockedByDefault: true,
  },
  {
    id: 'raci_ninja',
    name: 'Laminated RACI Matrix',
    relicIcon: '📐',
    tagline: 'Flush & Re-Org move +1 extra Water & pay +$90K extra',
    description: 'Flush and Re-Org cards dump +1 extra Water and pay +$90K extra.',
    costCashK: 90,
    unlockedByDefault: true,
  },
  {
    id: 'zero_inbox_trophy',
    name: 'Zero-Inbox Trophy',
    relicIcon: '🧼',
    tagline: '+$95K whenever your action leaves a room at 0/4 Dry!',
    description: 'Clean-freak bonus: gain +$95K whenever a working room ends your play at 0/4 Dry.',
    costCashK: 85,
    unlockedByDefault: true,
  },
  {
    id: 'incident_airpods',
    name: 'Incident AirPods',
    relicIcon: '🎧',
    tagline: '+$100K Sabotage bonus & +$90K when Rivals flood you!',
    description: 'Purple Sabotage Cards pay +$80K extra, plus +$90K whenever your room floods.',
    costCashK: 90,
    unlockedByDefault: true,
  },
  {
    id: 'skip_level_snitch',
    name: 'Executive Rolodex',
    relicIcon: '📇',
    tagline: 'Purple Sabotage & Blue Network Cards pay +$75K extra',
    description: 'Every Sabotage and Network Card adds +$75K extra to your Offer.',
    costCashK: 90,
    unlockedByDefault: true,
  },
  {
    id: 'crisis_pr_retainer',
    name: 'Crisis PR Retainer',
    relicIcon: '🕶️',
    tagline: '4/4 Flooded room never blocks your Boarding Pass!',
    description: 'Even if your room hits 4/4 Flooded, you can still board Helicopters!',
    costCashK: 110,
    unlockedByDefault: true,
  },
  {
    id: 'overcaffeinated_seniors',
    name: 'Golden Espresso Tamper',
    relicIcon: '☕',
    tagline: 'Start every ship with +$160K higher Offer',
    description: 'Begin every quarter with +$160K extra starting Offer.',
    costCashK: 95,
    unlockedByDefault: true,
  },
  {
    id: 'executive_fast_track',
    name: 'VC Patagonia Vest',
    relicIcon: '🦺',
    tagline: 'Start every ship with ☕ NETWORK Badge already stamped!',
    description: 'Begin every ship with the ☕ NETWORK Badge already unlocked!',
    costCashK: 115,
    unlockedByDefault: false,
    unlockHint: 'Win 1 ship or click Unlock All',
  },
  {
    id: 'lounge_black_card',
    name: 'Lounge Black Card',
    relicIcon: '🪪',
    tagline: 'First Lounge visit each ship refunds +1 Action!',
    description: 'Your first Recruiter Lounge play or visit each ship refunds +1 Action (⚡)!',
    costCashK: 105,
    unlockedByDefault: false,
    unlockHint: 'Win 1 ship or click Unlock All',
  },
  {
    id: 'golden_handcuffs',
    name: 'Competing Term Sheet',
    relicIcon: '💎',
    tagline: 'Skip Chopper #1 for +$650K Bonus on later Choppers!',
    description: 'Cannot board Chopper #1, but adds +$650K to your Offer on Chopper #2 or #3!',
    costCashK: 85,
    unlockedByDefault: false,
    unlockHint: 'Win Chopper #2 or #3, or click Unlock All',
  },
  {
    id: 'burner_github',
    name: 'Burner GitHub Account',
    relicIcon: '🏴‍☠️',
    tagline: 'Your 1st ruptured AI Shortcut blames a Rival instead of you!',
    description: 'Parachute Track: When your first hidden AI Shortcut ruptures or gets audited, git blame pins it on a Rival!',
    costCashK: 95,
    unlockedByDefault: true,
  },
  {
    id: 'strict_linter_ci',
    name: 'Strict Linter CI',
    relicIcon: '🛡️',
    tagline: '+$115K whenever a room becomes 🛡️ Reinforced & exposes AI Slop ⚡ immediately!',
    description: 'Savior Track: Gain +$115K whenever you Reinforce a room, and Rival AI Shortcuts spark ⚡ on Turn 1!',
    costCashK: 100,
    unlockedByDefault: true,
  },
];

export const MUTATOR_CATALOG: MutatorDef[] = [
  {
    id: 'none',
    name: 'Standard Schedule',
    flavorQuote: '"Stamp all 3 Badges & hold the highest $TC on the Helipad!"',
    description: 'Single-seat Choppers; highest $TC Offer on the Helipad wins.',
  },
  {
    id: 'hackathon_friday',
    name: 'Demo-Day Frenzy',
    flavorQuote: '"AI Demos pay +$70K extra, but burst in 1 Turn!"',
    description: 'Hype Cards pay +$70K extra; AI Timebombs burst in 1 Turn.',
  },
  {
    id: 'soc2_audit',
    name: 'Reference Vetting',
    flavorQuote: '"Real fixes pay +$70K extra!"',
    description: 'Green Fix Cards pay +$70K extra.',
  },
  {
    id: 'rto_storm',
    name: 'Friday Prod Deploy',
    flavorQuote: '"Extra leaks spawn, and fixing Rival rooms steals +$110K!"',
    description: 'Extra leaks spawn, and fixing Rival rooms pays +$110K extra.',
  },
  {
    id: 'zirp_hangover',
    name: 'Exploding Offer',
    flavorQuote: '"Choppers stay open 1 Turn only, but pay +$250K extra!"',
    description: 'Choppers hover 1 Turn only, with +$250K extra Seat Bonus.',
  },
];

export const ROOM_SYSTEM_CATALOG: Record<
  string,
  { label: string; shortBonus: string; category: 'hype' | 'network' | 'fix' | 'sabotage'; bonusK: number }
> = {
  promenade: {
    label: 'PR Stage',
    shortBonus: '✨ Hype +$45K',
    category: 'hype',
    bonusK: 45,
  },
  lounge: {
    label: 'Telemetry Hub',
    shortBonus: '☕ Net +$45K',
    category: 'network',
    bonusK: 45,
  },
  infra: {
    label: 'Main Bilge',
    shortBonus: '🛠 Fix +$45K & -1🌊',
    category: 'fix',
    bonusK: 45,
  },
  platform: {
    label: 'Ops Console',
    shortBonus: '🏴‍☠️ Sab +$50K',
    category: 'sabotage',
    bonusK: 50,
  },
};

export const DIFFICULTY_CATALOG: Record<
  CareerDifficulty,
  { id: CareerDifficulty; name: string; icon: string; desc: string; rivalBonusK: number }
> = {
  standard: {
    id: 'standard',
    name: 'Standard On-Call',
    icon: '⚓',
    desc: 'Balanced 3-Act pacing; missed Quotas apply a PIP warning instead of ending your run.',
    rivalBonusK: 0,
  },
  sev1: {
    id: 'sev1',
    name: 'SEV-1 Veteran',
    icon: '🔥',
    desc: 'Rivals start with +$85K Offer & aggressive Helipad counterplay.',
    rivalBonusK: 85,
  },
  sev0: {
    id: 'sev0',
    name: 'SEV-0 Executive',
    icon: '💀',
    desc: 'Rivals start +$155K w/ 2 Gadget charges, and missing a Promotion Quota fires you immediately!',
    rivalBonusK: 155,
  },
};

export const CAMPAIGN_SHIPS: ShipConfig[] = [
  {
    index: 0,
    id: 'seed_yacht',
    name: 'S.S. Seed Flagship',
    subtitle: 'Quarter 1 of 5 • Save or Abandon Showdown',
    decks: 3,
    opponentCount: 3,
    startBaseOfferK: 250,
    specialRule: 'classic',
    specialRuleLabel: '⚓ Bank a chopper seat (Top Earner gets +25%), or stay and Reinforce 7 of 9 rooms to Save the Ship!',
    chopperSchedule: [
      { chopperNumber: 1, arrivalSprint: 5, title: 'Startup EM @ DryLand AI', bonusK: 0 },
      { chopperNumber: 2, arrivalSprint: 8, title: 'Principal EM @ CloudRaft', bonusK: 420 },
      { chopperNumber: 3, arrivalSprint: 11, title: 'VP Engineering @ RocketScale', bonusK: 950 },
    ],
    cliffs: [],
    description:
      'Fix rooms the Right Way (🛡️ Reinforce) to Save the Ship, or ship disguised AI Shortcuts & win the #1 $TC Parachute!',
  },
  {
    index: 1,
    id: 'series_a_cruiser',
    name: 'M.V. Series A Pivot',
    subtitle: 'Quarter 2 of 5 • Promotion Quota: $9,500K TC',
    decks: 3,
    opponentCount: 3,
    startBaseOfferK: 250,
    specialRule: 'deck1_bulkhead',
    specialRuleLabel: '🔧 Pressurized Lower Deck: Green Fix plays on Deck 1 pay +$75K extra!',
    quotaCompK: 9500,
    chopperSchedule: [
      { chopperNumber: 1, arrivalSprint: 5, title: 'Lateral EM @ SteadyBoat', bonusK: 0 },
      { chopperNumber: 2, arrivalSprint: 8, title: 'Director of Eng @ CloudRaft', bonusK: 480 },
      { chopperNumber: 3, arrivalSprint: 11, title: 'VP Product Eng @ ScaleFleet', bonusK: 1050 },
    ],
    cliffs: [],
    description:
      'Board Quota Review at end of Quarter 2 ($9,500K Cumulative TC): two early choppers will not get you there. Choppers land Rounds 5, 8 & 11.',
  },
  {
    index: 2,
    id: 'series_b_ferry',
    name: 'S.S. Series B Hypergrowth',
    subtitle: 'Quarter 3 of 5 • Dual Cargo Showdown',
    decks: 3,
    opponentCount: 3,
    startBaseOfferK: 260,
    specialRule: 'dual_crates',
    specialRuleLabel: '🎁 Dual Cargo Manifest: Supply Crates wash aboard in pairs & Rivals pack 2x Gadgets!',
    chopperSchedule: [
      { chopperNumber: 1, arrivalSprint: 5, title: 'Senior EM @ CrustyCorp', bonusK: 0 },
      { chopperNumber: 2, arrivalSprint: 8, title: 'Director of AI @ CloudRaft', bonusK: 540 },
      { chopperNumber: 3, arrivalSprint: 11, title: 'VP Engineering @ RocketScale', bonusK: 1180 },
    ],
    cliffs: [],
    description:
      'Twin Supply Crates & fierce rival Gadgets! Choppers land Turns 5, 8 (+$540K) & 11 (+$1,180K).',
  },
  {
    index: 3,
    id: 'unicorn_liner',
    name: 'M.S. Pre-IPO Roadshow',
    subtitle: 'Quarter 4 of 5 • Executive Quota: $21,000K TC',
    decks: 3,
    opponentCount: 3,
    startBaseOfferK: 270,
    specialRule: 'volatile_demos',
    specialRuleLabel: '💣 Roadshow Volatility: AI Shortcuts pay +$85K extra & splash +1🌊 adjacent on burst!',
    quotaCompK: 21000,
    chopperSchedule: [
      { chopperNumber: 1, arrivalSprint: 5, title: 'Staff EM @ RaftCorp', bonusK: 0 },
      { chopperNumber: 2, arrivalSprint: 8, title: 'VP Platform @ HyperBoat', bonusK: 600 },
      { chopperNumber: 3, arrivalSprint: 11, title: 'SVP Cloud @ ScaleFleet', bonusK: 1300 },
    ],
    cliffs: [],
    description:
      'Executive Promotion Gate ($21,000K Cumulative TC)! High-stakes AI Shortcuts & Round 5 / 8 / 11 Choppers.',
  },
  {
    index: 4,
    id: 'agi_megaliner',
    name: 'R.M.S. Sovereign Megaliner',
    subtitle: 'Quarter 5 of 5 • Championship Finale',
    decks: 3,
    opponentCount: 3,
    startBaseOfferK: 290,
    specialRule: 'storm_surge',
    specialRuleLabel: '🌊 Category-5 Storm: After Turn 7, ocean swells add +1🌊 to a Lower Room each turn!',
    quotaCompK: 28000,
    chopperSchedule: [
      { chopperNumber: 1, arrivalSprint: 5, title: 'Principal Lead @ RaftCorp', bonusK: 0 },
      { chopperNumber: 2, arrivalSprint: 8, title: 'SVP Platform @ HyperBoat', bonusK: 700 },
      { chopperNumber: 3, arrivalSprint: 11, title: 'C-Suite Golden Parachute @ SovereignAI', bonusK: 1500 },
    ],
    cliffs: [],
    description:
      'Championship Finale: 4 Managers, rising late-game storm surge, and Save-vs-Abandon Showdown!',
  },
];
