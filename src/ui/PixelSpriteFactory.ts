import Phaser from 'phaser';
import { ManagerId } from '../core/types';

/**
 * Generates crisp 24x36 logical pixel-art character sprites scaled cleanly onto Phaser canvas textures
 * so Brian, Michael, Travis, the Player, the CEO, and Crew match their portrait likenesses & outfits!
 */
export function registerPixelSprites(scene: Phaser.Scene): void {
  const managerIds: ManagerId[] = ['justin', 'brian', 'michael', 'travis'];
  for (const id of managerIds) {
    if (!scene.textures.exists(`spr_${id}_0`)) {
      buildManagerTexture(scene, id, 0);
      buildManagerTexture(scene, id, 1);
    }
  }
  if (!scene.textures.exists('spr_ceo')) {
    buildCeoTexture(scene);
  }
  if (!scene.textures.exists('spr_eng_healthy')) {
    buildEngineerTexture(scene, 'healthy');
    buildEngineerTexture(scene, 'confused');
    buildEngineerTexture(scene, 'feud');
    buildEngineerTexture(scene, 'strike');
  }
  if (!scene.textures.exists('spr_po_0')) {
    buildProductOwnerTexture(scene, 0);
    buildProductOwnerTexture(scene, 1);
  }
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x * 2, y * 2, w * 2, h * 2);
}

function buildManagerTexture(scene: Phaser.Scene, id: ManagerId, frame: 0 | 1): void {
  const tex = scene.textures.createCanvas(`spr_${id}_${frame}`, 48, 72);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, 48, 72);

  const bob = frame === 1 ? 1 : 0;
  const legOffset = frame === 1 ? 1 : 0;

  // Outline / shadow base under feet
  px(ctx, 6, 33, 12, 2, 'rgba(0,0,0,0.45)');

  // Legs / Pants
  const pantsColor = id === 'brian' ? '#1e293b' : id === 'michael' ? '#18181b' : id === 'travis' ? '#1e3a5f' : '#1f2937';
  px(ctx, 8, 25 + legOffset, 3, 8 - legOffset, pantsColor);
  px(ctx, 13, 25 + (1 - legOffset), 3, 8 - (1 - legOffset), pantsColor);
  // Shoes
  px(ctx, 7, 32, 4, 2, '#0f172a');
  px(ctx, 13, 32, 4, 2, '#0f172a');

  // Torso / Outfit matching portraits!
  if (id === 'brian') {
    // Open light-blue chambray shirt over crisp white crew-neck tee!
    px(ctx, 6, 15 + bob, 12, 10, '#6096c8'); // chambray jacket sides
    px(ctx, 10, 15 + bob, 4, 10, '#f8fafc'); // white tee center
    px(ctx, 5, 16 + bob, 2, 7, '#6096c8'); // rolled sleeves
    px(ctx, 17, 16 + bob, 2, 7, '#6096c8');
    px(ctx, 5, 22 + bob, 2, 2, '#e8b490'); // hands
    px(ctx, 17, 22 + bob, 2, 2, '#e8b490');
  } else if (id === 'michael') {
    // Broad-shouldered black polo with tiny green emblem on left chest!
    px(ctx, 5, 15 + bob, 14, 10, '#18181b');
    px(ctx, 10, 15 + bob, 4, 2, '#d99b72'); // open v-neck skin
    px(ctx, 14, 17 + bob, 2, 1, '#22c55e'); // tiny green gator!
    px(ctx, 4, 16 + bob, 2, 4, '#18181b'); // short sleeves
    px(ctx, 18, 16 + bob, 2, 4, '#18181b');
    px(ctx, 4, 20 + bob, 2, 3, '#d99b72'); // tanned arms
    px(ctx, 18, 20 + bob, 2, 3, '#d99b72');
  } else if (id === 'travis') {
    // Brown & slate-blue plaid button-down over white undershirt!
    px(ctx, 5, 15 + bob, 14, 10, '#5c3a28'); // brown flannel base
    // Plaid cross-stripes
    px(ctx, 6, 17 + bob, 12, 1, '#64748b');
    px(ctx, 6, 21 + bob, 12, 1, '#64748b');
    px(ctx, 8, 15 + bob, 1, 10, '#94a3b8');
    px(ctx, 15, 15 + bob, 1, 10, '#94a3b8');
    px(ctx, 10, 15 + bob, 4, 2, '#f8fafc'); // white undershirt collar
    px(ctx, 4, 16 + bob, 2, 7, '#5c3a28');
    px(ctx, 18, 16 + bob, 2, 7, '#5c3a28');
    px(ctx, 4, 22 + bob, 2, 2, '#eab896');
    px(ctx, 18, 22 + bob, 2, 2, '#eab896');
  } else {
    // Justin: Crisp sky-blue collared shirt with rolled sleeves!
    px(ctx, 6, 15 + bob, 12, 10, '#93c5fd');
    px(ctx, 10, 15 + bob, 4, 2, '#f1c29d');
    px(ctx, 5, 16 + bob, 2, 5, '#93c5fd');
    px(ctx, 17, 16 + bob, 2, 5, '#93c5fd');
    px(ctx, 5, 21 + bob, 2, 3, '#f1c29d');
    px(ctx, 17, 21 + bob, 2, 3, '#f1c29d');
  }

  // Standardized Red-Umbrella Corporate Photo ID Badge on chest!
  const badgeX = id === 'michael' ? 11 : 13;
  px(ctx, badgeX, 19 + bob, 3, 4, '#f8fafc');
  px(ctx, badgeX, 19 + bob, 3, 1, '#dc2626'); // bright red umbrella top!

  // Head, Hair & Beard matching each portrait!
  const skin = id === 'michael' ? '#d99b72' : id === 'travis' ? '#eab896' : '#e8b490';
  px(ctx, 7, 5 + bob, 10, 9, skin); // face

  // Eyes
  px(ctx, 9, 8 + bob, 2, 2, '#0f172a');
  px(ctx, 13, 8 + bob, 2, 2, '#0f172a');

  if (id === 'brian') {
    // Swept wavy silver / salt-and-pepper hair + trimmed silver-chin beard
    px(ctx, 6, 2 + bob, 12, 4, '#64748b');
    px(ctx, 8, 2 + bob, 7, 2, '#cbd5e1'); // silver wave highlight
    px(ctx, 7, 11 + bob, 10, 3, '#64748b'); // short beard
    px(ctx, 10, 12 + bob, 4, 2, '#e2e8f0'); // silver chin!
  } else if (id === 'michael') {
    // Curly dark hair with silver temples + full dark beard with silver chin stripe + bright smile!
    px(ctx, 6, 3 + bob, 12, 3, '#18181b');
    px(ctx, 6, 6 + bob, 1, 3, '#94a3b8'); // silver temple
    px(ctx, 17, 6 + bob, 1, 3, '#94a3b8');
    px(ctx, 7, 11 + bob, 10, 4, '#18181b'); // full dark beard
    px(ctx, 10, 11 + bob, 4, 1, '#ffffff'); // bright smile!
    px(ctx, 11, 13 + bob, 2, 2, '#cbd5e1'); // silver chin patch!
  } else if (id === 'travis') {
    // Smooth bald head + shine + big full bushy brown beard with silver chin streaks!
    px(ctx, 8, 4 + bob, 8, 2, skin); // bald dome
    px(ctx, 13, 4 + bob, 2, 1, '#fde68a'); // bald shine highlight
    px(ctx, 6, 10 + bob, 12, 6, '#4a2c18'); // big bushy brown beard!
    px(ctx, 10, 11 + bob, 4, 1, '#ffffff'); // warm smile
    px(ctx, 10, 13 + bob, 1, 3, '#94a3b8'); // silver chin streaks
    px(ctx, 12, 13 + bob, 1, 3, '#94a3b8');
  } else {
    // Justin: Side-parted sandy-brown hair + rounded dark glasses + full ginger beard!
    px(ctx, 6, 2 + bob, 12, 4, '#a16207');
    px(ctx, 8, 2 + bob, 8, 2, '#ca8a04');
    px(ctx, 8, 8 + bob, 4, 3, '#0f172a');
    px(ctx, 12, 8 + bob, 4, 3, '#0f172a');
    px(ctx, 7, 11 + bob, 10, 4, '#b45309');
  }

  tex.refresh();
}

function buildCeoTexture(scene: Phaser.Scene): void {
  const tex = scene.textures.createCanvas('spr_ceo', 52, 72);
  if (!tex) return;
  const ctx = tex.getContext();
  // White Captain uniform + gold epaulets + big Captain Hat + golden megaphone!
  px(ctx, 8, 25, 3, 8, '#f8fafc');
  px(ctx, 13, 25, 3, 8, '#f8fafc');
  px(ctx, 6, 15, 12, 10, '#f8fafc');
  px(ctx, 5, 15, 3, 2, '#facc15'); // gold epaulets
  px(ctx, 16, 15, 3, 2, '#facc15');
  px(ctx, 7, 6, 10, 9, '#f1c29d');
  // Big Captain Hat
  px(ctx, 5, 2, 14, 4, '#f8fafc');
  px(ctx, 6, 5, 12, 2, '#0f172a');
  px(ctx, 10, 3, 4, 2, '#facc15');
  // Golden Megaphone!
  px(ctx, 17, 10, 4, 3, '#facc15');
  px(ctx, 21, 8, 4, 7, '#eab308');
  tex.refresh();
}

function buildEngineerTexture(scene: Phaser.Scene, state: string): void {
  const tex = scene.textures.createCanvas(`spr_eng_${state}`, 36, 54);
  if (!tex) return;
  const ctx = tex.getContext();
  const shirt =
    state === 'healthy'
      ? '#10b981'
      : state === 'confused'
        ? '#f59e0b'
        : state === 'feud'
          ? '#ef4444'
          : '#64748b';
  px(ctx, 6, 19, 2, 6, '#1e293b');
  px(ctx, 10, 19, 2, 6, '#1e293b');
  px(ctx, 5, 12, 8, 7, shirt);
  px(ctx, 5, 5, 8, 7, '#eab896');
  // Yellow engineering hardhat
  px(ctx, 4, 3, 10, 3, '#facc15');
  px(ctx, 7, 7, 1, 2, '#0f172a');
  px(ctx, 10, 7, 1, 2, '#0f172a');
  tex.refresh();
}

function buildProductOwnerTexture(scene: Phaser.Scene, frame: 0 | 1): void {
  const tex = scene.textures.createCanvas(`spr_po_${frame}`, 44, 66);
  if (!tex) return;
  const ctx = tex.getContext();
  const bob = frame === 1 ? 1 : 0;
  const leg = frame === 1 ? 1 : 0;

  // Khaki chinos + smart sneakers
  px(ctx, 7, 22 + leg, 3, 7 - leg, '#d6b88d');
  px(ctx, 12, 22 + (1 - leg), 3, 7 - (1 - leg), '#d6b88d');
  px(ctx, 6, 29, 4, 2, '#f8fafc');
  px(ctx, 12, 29, 4, 2, '#f8fafc');

  // Coral-magenta Patagonia-style fleece vest over crisp white button-down + lanyard
  px(ctx, 5, 13 + bob, 12, 9, '#f8fafc');
  px(ctx, 6, 13 + bob, 10, 9, '#ec4899');
  px(ctx, 10, 13 + bob, 2, 9, '#f8fafc');
  px(ctx, 10, 15 + bob, 2, 3, '#38bdf8'); // badge

  // Head + trendy glasses + oblivious smile
  px(ctx, 7, 5 + bob, 8, 8, '#f1c29d');
  px(ctx, 6, 3 + bob, 10, 3, '#78350f');
  px(ctx, 8, 7 + bob, 3, 2, '#0f172a');
  px(ctx, 12, 7 + bob, 3, 2, '#0f172a');
  px(ctx, 9, 11 + bob, 4, 1, '#ffffff');

  // Sticky-note AI roadmap clipboard!
  px(ctx, 16, 14 + bob, 5, 6, '#fef08a');
  px(ctx, 17, 15 + bob, 3, 2, '#f472b6');
  tex.refresh();
}
