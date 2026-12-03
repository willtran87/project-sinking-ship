import { DeckCardId, GadgetId, LootItemId } from '../core/types';

export type PixelIconId =
  | 'crown'
  | 'hype'
  | 'impact'
  | 'network'
  | 'shield'
  | 'chopper'
  | 'lens'
  | 'chip'
  | 'droplet'
  | 'gear'
  | 'polish'
  | 'overhaul'
  | 'rocket'
  | 'bomb'
  | 'briefcase'
  | 'call'
  | 'grate'
  | 'lock'
  | 'boot'
  | 'bolt'
  | 'vacuum'
  | 'hook'
  | 'megaphone'
  | 'relic'
  | 'ladder'
  | 'wrench'
  | 'wave'
  | 'key'
  | 'calendar'
  | 'pole'
  | 'dash';

interface PixelSpriteGrid {
  rows: string[];
  pal: Record<string, string>;
}

const K = '#070b16';

const PIXEL_GRIDS: Record<PixelIconId, PixelSpriteGrid> = {
  crown: {
    rows: [
      '................',
      '..K....KK....K..',
      '.KYK..KYYK..KYK.',
      '.KYYK.KWWK.KYYK.',
      '.KYYYKYYYYKYYYK.',
      '..KYYYYYYYYYYK..',
      '..KYRYYYYYYRYK..',
      '..KYYYYGGYYYYK..',
      '..KGGGGGGGGGGK..',
      '...KKKKKKKKKK...',
      '................',
    ],
    pal: { K, Y: '#fde047', G: '#ca8a04', W: '#fef9c3', R: '#ef4444' },
  },
  hype: {
    rows: [
      '.......KK.......',
      '......KWWK......',
      '......KYYK......',
      '.....KYYYYK.....',
      '.KKKKYYWWYYKKKK.',
      'KWWWWWWOOYWWWWWK',
      '.KKKKYYWWYYKKKK.',
      '.....KYYYYK.....',
      '......KYYK......',
      '......KGGK......',
      '.......KK.......',
    ],
    pal: { K, W: '#fef9c3', Y: '#facc15', O: '#ffffff', G: '#ca8a04' },
  },
  impact: {
    rows: [
      '........KKKKK...',
      '.......KWWGGGK..',
      '......KWWKKGGK..',
      '......KWWK.KK...',
      '.....KGGGK......',
      '....KGGGGK......',
      '...KGGWWK.......',
      '..KGGWWK........',
      '.KGGEEK.........',
      '.KEEEK..........',
      '..KKK...........',
    ],
    pal: { K, W: '#a7f3d0', G: '#34d399', E: '#059669' },
  },
  network: {
    rows: [
      '.....C..C.......',
      '....C..C........',
      '..KKKKKKKKKK....',
      '..KWWWWWWWWKKK..',
      '..KBBBBBBBBK.WK.',
      '..KBBBBBBBBK.WK.',
      '..KGGGGGGGGKKK..',
      '...KGGGGGGK.....',
      '.KKKKKKKKKKKK...',
      '..KKKKKKKKKK....',
      '................',
    ],
    pal: { K, C: '#bae6fd', W: '#f8fafc', B: '#38bdf8', G: '#0284c7' },
  },
  shield: {
    rows: [
      '...KKKKKKKKKK...',
      '..KWWWWWWWWWWK..',
      '.KWGGGGGGGGGGWK.',
      '.KWGWWGGGGGGGWK.',
      '.KWGWGGGGGGGGWK.',
      '.KWGGGGGGGGGGWK.',
      '..KWGGGGGGGGWK..',
      '...KWGGGGGGWK...',
      '....KWGEEGWK....',
      '.....KWEEWK.....',
      '......KKKK......',
    ],
    pal: { K, W: '#d1fae5', G: '#10b981', E: '#047857' },
  },
  chopper: {
    rows: [
      '.KKKKKKKKKKKKKK.',
      '.......KK.......',
      '....KKKKKKKK....',
      'KK.KYYCCCCWWK...',
      'KYYKYYYYCCWWWK..',
      '.KKKKKKKKKKKKK..',
      '.....K....K.....',
      '...KKKKKKKKKK...',
      '................',
    ],
    pal: { K, Y: '#fbbf24', C: '#38bdf8', W: '#e0f2fe' },
  },
  lens: {
    rows: [
      '....KKKKKK......',
      '...KCCCCCCK.....',
      '..KCWWCCCCCK....',
      '..KCWCCCCCCK....',
      '..KCCCCCCCCK....',
      '...KCCCCCCK.....',
      '....KKKKKKK.....',
      '.........KYYK...',
      '..........KYYK..',
      '...........KYYK.',
      '............KK..',
    ],
    pal: { K, C: '#38bdf8', W: '#f0f9ff', Y: '#fbbf24' },
  },
  chip: {
    rows: [
      '...K..K..K..K...',
      '..KKKKKKKKKKKK..',
      '.KKGGGGGGGGGGKK.',
      'KKGCCCCCCCCCCGKK',
      '.KGCWWWWWWWWCGK.',
      'KKGCWYYYYYYWCGKK',
      '.KGCWWWWWWWWCGK.',
      'KKGCCCCCCCCCCGKK',
      '.KKGGGGGGGGGGKK.',
      '..KKKKKKKKKKKK..',
      '...K..K..K..K...',
    ],
    pal: { K, G: '#1e293b', C: '#38bdf8', W: '#bae6fd', Y: '#fde047' },
  },
  droplet: {
    rows: [
      '.......KK.......',
      '......KCCK......',
      '.....KCCCCK.....',
      '....KCWCCCCK....',
      '...KCWWCCCCCK...',
      '..KCWWCCCCCCCK..',
      '..KCWCCCCCCBBK..',
      '..KCCCCCCCBBBK..',
      '...KBBBBBBBBK...',
      '....KKKKKKKK....',
      '................',
    ],
    pal: { K, W: '#f0f9ff', C: '#38bdf8', B: '#0284c7' },
  },
  gear: {
    rows: [
      '.....KK..KK.....',
      '...KKKKKKKKKK...',
      '..KKWWWWWWWWKK..',
      '.KKWWGGGGGGWWKK.',
      '..KWGGKKKKGGWK..',
      '.KKWGK....KGWKK.',
      '..KWGGKKKKGGWK..',
      '.KKWWGGGGGGWWKK.',
      '..KKGGGGGGGGKK..',
      '...KKKKKKKKKK...',
      '.....KK..KK.....',
    ],
    pal: { K, W: '#e2e8f0', G: '#64748b' },
  },
  polish: {
    rows: [
      '.......KK.......',
      '......KWWK......',
      '.....KWCCWK.....',
      '....KWCCCCWK....',
      '..KKWCCWWCCWKK..',
      '.KWWWWWWWWWWWWK.',
      '..KKWCCGGCCWKK..',
      '....KWGGGGWK....',
      '.....KWGGWK.....',
      '......KGGK......',
      '.......KK.......',
    ],
    pal: { K, W: '#f0fdfa', C: '#5eead4', G: '#0d9488' },
  },
  overhaul: {
    rows: [
      '..KKKKKKKKKKKK..',
      '.KYYYYYYYYYYYYK.',
      '..KKKKKKKKKKKK..',
      '...KK......KK...',
      '...KK..KK..KK...',
      '...KK.KCCK.KK...',
      '..KKKKCCCCKKKK..',
      '.KGGGGCCCCGGGGK.',
      '.KGGGGGGGGGGGGK.',
      '..KKKKKKKKKKKK..',
      '................',
    ],
    pal: { K, Y: '#fbbf24', C: '#38bdf8', G: '#10b981' },
  },
  rocket: {
    rows: [
      '.......KK.......',
      '......KRRK......',
      '.....KWWWWK.....',
      '....KWWCCWWK....',
      '....KWWCCWWK....',
      '...KRWWWWWWK....',
      '..KRRKWWWWKRRK..',
      '..KRK.KKKK.KRK..',
      '.....KOYYOK.....',
      '......KYYK......',
      '.......KK.......',
    ],
    pal: { K, R: '#ef4444', W: '#f8fafc', C: '#38bdf8', O: '#f97316', Y: '#fde047' },
  },
  bomb: {
    rows: [
      '.........KKYY...',
      '........KK.YY...',
      '......KKKK......',
      '....KKGGGGKK....',
      '...KGGWWWWGGK...',
      '..KGGWWGGGGDDK..',
      '..KGGGGGGGGDDK..',
      '..KGGGGGGGDDDK..',
      '...KDDDDDDDDK...',
      '....KKKKKKKK....',
      '................',
    ],
    pal: { K, Y: '#fde047', G: '#475569', W: '#cbd5e1', D: '#1e293b' },
  },
  briefcase: {
    rows: [
      '.....KKKKKK.....',
      '....KK....KK....',
      '..KKKKKKKKKKKK..',
      '.KBBBBBBBBBBBBK.',
      '.KBBBBYYYYBBBBK.',
      '.KKKKKKKKKKKKKK.',
      '.KDDDDYYYYDDDDK.',
      '.KDDDDDDDDDDDDK.',
      '.KDDDDDDDDDDDDK.',
      '..KKKKKKKKKKKK..',
      '................',
    ],
    pal: { K, B: '#d97706', D: '#92400e', Y: '#fde047' },
  },
  call: {
    rows: [
      '...KKKK.........',
      '..KCCCCK........',
      '..KCCCCK........',
      '...KCCK.........',
      '....KCCK........',
      '.....KCCK.......',
      '......KCCK..KKK.',
      '.......KCCKKCCCK',
      '........KCCCCCCK',
      '.........KKKKKK.',
      '................',
    ],
    pal: { K, C: '#38bdf8' },
  },
  grate: {
    rows: [
      '.KKKKKKKKKKKKKK.',
      '.KGGKGGKGGKGGGK.',
      '.KKKKKKKKKKKKKK.',
      '...KCCK..KCCK...',
      '...KCCK..KCCK...',
      '..KCCCCKKCCCCK..',
      '...KCCK..KCCK...',
      '....KK....KK....',
      '................',
    ],
    pal: { K, G: '#94a3b8', C: '#38bdf8' },
  },
  lock: {
    rows: [
      '.....KKKKKK.....',
      '....KYYYYYYK....',
      '....KYKKKKYK....',
      '....KYK..KYK....',
      '..KKKKKKKKKKKK..',
      '.KYYYYYYYYYYYYK.',
      '.KYYYYKKKKYYYYK.',
      '.KGGGGK..KGGGGK.',
      '.KGGGGKKKKGGGGK.',
      '..KKKKKKKKKKKK..',
      '................',
    ],
    pal: { K, Y: '#fde047', G: '#ca8a04' },
  },
  boot: {
    rows: [
      '....KKKKKK......',
      '...KYYYYYYK.....',
      '...KYYYYYYK.....',
      '...KGGGGGGK.....',
      '...KYYYYYYKKKK..',
      '..KYYYYYYYYYYYK.',
      '..KWWWWWWWWWWWK.',
      '..KKKKKKKKKKKKK.',
      '...C..C..C..C...',
      '................',
    ],
    pal: { K, Y: '#fb923c', G: '#c2410c', W: '#fef08a', C: '#7dd3fc' },
  },
  bolt: {
    rows: [
      '.......KKKKK....',
      '......KYYYYK....',
      '.....KYYYYK.....',
      '....KYYYYK......',
      '...KYYYYYYYYK...',
      '...KKKKYYYYK....',
      '......KYYYK.....',
      '.....KYYYK......',
      '....KYYK........',
      '....KK..........',
    ],
    pal: { K, Y: '#fde047' },
  },
  vacuum: {
    rows: [
      '.....KKKKKK.....',
      '....KYYYYYYK....',
      '.....KKRRKK.....',
      '...KKRRRRRRKK...',
      '...KRWWWRRRRK...',
      '...KRRRRRRRRK...',
      '...KRRRRRRRRK...',
      '...KRYYYYYYRK...',
      '...KRRRRRRRRK...',
      '....KKKKKKKK....',
      '................',
    ],
    pal: { K, Y: '#fbbf24', R: '#ef4444', W: '#fecaca' },
  },
  hook: {
    rows: [
      '.......KK.......',
      '......KYYK......',
      '.......KK.......',
      '.......KK.......',
      '.......KWWK.....',
      '..KK...KWWK.....',
      '.KWWK..KWWK.....',
      '.KWWWKKWWWK.....',
      '..KWWWWWWK......',
      '...KKKKKK.......',
      '................',
    ],
    pal: { K, Y: '#fde047', W: '#cbd5e1' },
  },
  megaphone: {
    rows: [
      '.........KK.....',
      '.......KKYYK....',
      '.....KKYYYYK.C..',
      '..KKKWWWWYYK....',
      '.KRRRWWWWYYK.CC.',
      '..KKKWWWWYYK....',
      '....KKKYYYYK.C..',
      '....KRRKKYYK....',
      '.....KK..KK.....',
      '................',
    ],
    pal: { K, Y: '#fde047', W: '#f8fafc', R: '#ef4444', C: '#7dd3fc' },
  },
  relic: {
    rows: [
      '...KKKKKKKKKK...',
      '..KYYYYYYYYYYK..',
      '.KKYYWWWWWWYYKK.',
      '.KYYGGGGGGGGYYK.',
      '..KKGGGGGGGGKK..',
      '....KGGGGGGK....',
      '.....KYYYYK.....',
      '....KYYYYYYK....',
      '...KKKKKKKKKK...',
      '................',
    ],
    pal: { K, Y: '#fde047', W: '#fef9c3', G: '#ca8a04' },
  },
  ladder: {
    rows: [
      '...KK......KK...',
      '...KYKKKKKKYK...',
      '...KYK....KYK...',
      '...KYKKKKKKYK...',
      '...KYK....KYK...',
      '...KYKKKKKKYK...',
      '...KYK....KYK...',
      '...KYKKKKKKYK...',
      '...KK......KK...',
    ],
    pal: { K, Y: '#fbbf24' },
  },
  wrench: {
    rows: [
      '........KKKKK...',
      '.......KWWGGGK..',
      '......KWWKKGGK..',
      '......KWWK.KK...',
      '.....KGGGK......',
      '....KGGGGK......',
      '...KGGWWK.......',
      '..KGGWWK........',
      '.KGGEEK.........',
      '..KKKK..........',
    ],
    pal: { K, W: '#e0f2fe', G: '#34d399', E: '#059669' },
  },
  wave: {
    rows: [
      '................',
      '....KK......KK..',
      '...KWWK....KWWK.',
      '..KWCCWK..KWCCWK',
      '.KWCCCCWKKWCCCCK',
      'KWCCBBCCWWCCBBCK',
      'KCCBBBBCCCCBBBBK',
      'KBBBBBBBBBBBBBBK',
      'KBBDDBBBBBBDDBBK',
      '.KKKKKKKKKKKKKK.',
    ],
    pal: { K, W: '#e0f2fe', C: '#38bdf8', B: '#0284c7', D: '#075985' },
  },
  key: {
    rows: [
      '................',
      '..KKKK..........',
      '.KYYYYK.........',
      'KYYKKYYK........',
      'KYK..KYKKKKKKKK.',
      'KYK..KYYYYYYYYYK',
      'KYYKKYYKKKYKYKK.',
      '.KYYYYK..KYKYK..',
      '..KKKK....K.K...',
      '................',
    ],
    pal: { K, Y: '#fde047' },
  },
  calendar: {
    rows: [
      '................',
      '...KK......KK...',
      '.KKRRKKKKKKRRKK.',
      '.KRRRRRRRRRRRRK.',
      '.KKKKKKKKKKKKKK.',
      '.KWWWWWWWWWWWWK.',
      '.KWKKWKKWKKWWWK.',
      '.KWWWWWWWWWWWWK.',
      '.KWKKWRRWKKWWWK.',
      '.KWWWWWWWWWWWWK.',
      '..KKKKKKKKKKKK..',
    ],
    pal: { K, R: '#ef4444', W: '#f8fafc' },
  },
  pole: {
    rows: [
      '.KKKKKKKKKKKKKK.',
      '.KGGGGGGGGGGGGK.',
      '.KKKKKKYYKKKKKK.',
      '......KYYK......',
      '...KK.KYYK......',
      '..KRRKKYYK..K...',
      '..KRRRRYYK..K...',
      '...KKKKYYK.KKK..',
      '......KYYK..K...',
      '......KYYK......',
      '.KKKKKKKKKKKKKK.',
    ],
    pal: { K, G: '#94a3b8', Y: '#fde047', R: '#ef4444' },
  },
  dash: {
    rows: [
      '................',
      '.......KKKKK....',
      'CCC...KYYYYYK...',
      '......KYYYYYK...',
      '.CCCC.KGGGGGK...',
      '......KYYYYYKKK.',
      'CCC..KYYYYYYYYYK',
      '.....KWWWWWWWWWK',
      '.CCC.KKKKKKKKKKK',
      '................',
    ],
    pal: { K, Y: '#fb923c', G: '#c2410c', W: '#fef08a', C: '#7dd3fc' },
  },
};

const svgCache = new Map<string, string>();

export function renderPixelIcon(id: PixelIconId, sizePx = 16, extraClass = ''): string {
  const cacheKey = `${id}_${sizePx}_${extraClass}`;
  const cached = svgCache.get(cacheKey);
  if (cached) return cached;

  const spec = PIXEL_GRIDS[id];
  const h = spec.rows.length;
  const w = Math.max(...spec.rows.map((r) => r.length));
  const rects: string[] = [];

  for (let y = 0; y < h; y++) {
    const row = spec.rows[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      const fill = spec.pal[ch];
      if (!fill) {
        x++;
        continue;
      }
      let run = 1;
      while (x + run < row.length && row[x + run] === ch) {
        run++;
      }
      rects.push(`<rect x="${x}" y="${y}" width="${run}" height="1" fill="${fill}"/>`);
      x += run;
    }
  }

  const cls = extraClass ? `px-svg-ico ${extraClass}` : 'px-svg-ico';
  const svg = `<svg class="${cls}" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${rects.join('')}</svg>`;
  svgCache.set(cacheKey, svg);
  return svg;
}

const CARD_ICON_MAP: Record<DeckCardId, PixelIconId> = {
  root_cause_patch: 'wrench',
  bilge_overdrive: 'droplet',
  refactor_sprint: 'gear',
  dry_deck_bonus: 'polish',
  ship_ai_demo: 'hype',
  keynote_deck: 'rocket',
  ai_wrapper_hack: 'chip',
  double_keynote: 'bomb',
  exec_coffee_chat: 'network',
  code_audit: 'lens',
  backchannel_ref: 'call',
  poach_rival_offer: 'briefcase',
  flush_grate: 'grate',
  reorg_ticket: 'bolt',
  calendar_blockade: 'lock',
  helipad_bump: 'boot',
  full_stack_overhaul: 'overhaul',
  unicorn_keynote: 'crown',
  boardroom_coup: 'crown',
  hostile_reorg: 'bolt',
  fire_pole: 'pole',
  sprint_dash: 'dash',
  skeleton_key: 'key',
  calendar_hijack: 'calendar',
};

const GADGET_ICON_MAP: Record<GadgetId, PixelIconId> = {
  bilge_vacuum: 'vacuum',
  viral_embargo: 'megaphone',
  poach_hook: 'hook',
  mag_clamp: 'lock',
  nitro_brew: 'network',
  remote_detonator: 'bomb',
  vip_pass: 'chopper',
};

const LOOT_ICON_MAP: Record<LootItemId, PixelIconId> = {
  patch_kit: 'wrench',
  offer_wire: 'briefcase',
  reorg_memo: 'boot',
};

export function getCardPixelIcon(cardId: DeckCardId, sizePx = 24): string {
  return renderPixelIcon(CARD_ICON_MAP[cardId] ?? 'gear', sizePx, 'card-px-art');
}

export function getGadgetPixelIcon(gadgetId: GadgetId, sizePx = 18): string {
  return renderPixelIcon(GADGET_ICON_MAP[gadgetId] ?? 'vacuum', sizePx);
}

export function getLootPixelIcon(lootId: LootItemId, sizePx = 14): string {
  return renderPixelIcon(LOOT_ICON_MAP[lootId] ?? 'briefcase', sizePx);
}

/**
 * Strips leading/inline OS system emojis so HUD pills & card impact tags render pure crisp pixel typography.
 */
export function cleanHudText(raw: string): string {
  return raw
    .replace(/🌊/g, ' WATER')
    .replace(/⚡/g, ' AP')
    .replace(/🥾/g, ' MP')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
