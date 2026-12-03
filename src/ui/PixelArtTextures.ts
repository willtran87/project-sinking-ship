import Phaser from 'phaser';

export interface RemasterOptions {
  alphaCutoff?: number;
  clusterThreshold?: number;
  sharpen?: number;
  quantStep?: number;
  gamma?: number;
  contrast?: number;
  saturation?: number;
  crispOutline?: boolean;
  rimLight?: boolean;
  cleanAiBannerGlitch?: boolean;
  cleanHelipadRail?: boolean;
  recolorBreachToOceanBlue?: boolean;
  hueShiftDeg?: number;
  tintMix?: { r: number; g: number; b: number; strength: number };
}

/**
 * Builds remastered High-Resolution Pixel-Art textures using unsharp pixel restoration,
 * bilateral palette-cluster denoising, uniform #070B16 pixel outlines, and tolerance-aware
 * EPX / Scale2x diagonal pixel-art reconstruction so sprites, props, rooms, and hull pieces
 * render with authentic Sea-of-Stars / Dave-the-Diver HD-2D crispness.
 */
export function buildProceduralArtAssets(scene: Phaser.Scene): void {
  buildLightingTextures(scene);
  buildStructuralPixelTiles(scene);
  remasterWorldAndSpriteAssets(scene);
}

function buildLightingTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists('tex_glow_soft')) {
    const c = scene.textures.createCanvas('tex_glow_soft', 192, 192)!;
    const ctx = c.getContext();
    const grad = ctx.createRadialGradient(96, 96, 2, 96, 96, 96);
    grad.addColorStop(0, 'rgba(255,255,255,0.96)');
    grad.addColorStop(0.24, 'rgba(255,255,255,0.56)');
    grad.addColorStop(0.54, 'rgba(255,255,255,0.18)');
    grad.addColorStop(0.82, 'rgba(255,255,255,0.04)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 192, 192);
    c.refresh();
  }

  if (!scene.textures.exists('tex_sconce_cone')) {
    const c = scene.textures.createCanvas('tex_sconce_cone', 160, 160)!;
    const ctx = c.getContext();
    const grad = ctx.createRadialGradient(80, 14, 4, 80, 72, 96);
    grad.addColorStop(0, 'rgba(255, 247, 194, 0.90)');
    grad.addColorStop(0.32, 'rgba(253, 224, 71, 0.36)');
    grad.addColorStop(0.7, 'rgba(251, 191, 36, 0.09)');
    grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(64, 6);
    ctx.lineTo(96, 6);
    ctx.lineTo(154, 156);
    ctx.lineTo(6, 156);
    ctx.closePath();
    ctx.fill();
    c.refresh();
  }

  if (!scene.textures.exists('tex_searchlight_cone')) {
    const c = scene.textures.createCanvas('tex_searchlight_cone', 192, 256)!;
    const ctx = c.getContext();
    const outerGrad = ctx.createLinearGradient(96, 0, 96, 256);
    outerGrad.addColorStop(0, 'rgba(254, 240, 138, 0.48)');
    outerGrad.addColorStop(0.5, 'rgba(254, 240, 138, 0.19)');
    outerGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.moveTo(78, 0);
    ctx.lineTo(114, 0);
    ctx.lineTo(188, 256);
    ctx.lineTo(4, 256);
    ctx.closePath();
    ctx.fill();

    const coreGrad = ctx.createLinearGradient(96, 0, 96, 230);
    coreGrad.addColorStop(0, 'rgba(255, 253, 220, 0.58)');
    coreGrad.addColorStop(0.6, 'rgba(254, 249, 195, 0.15)');
    coreGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.moveTo(86, 0);
    ctx.lineTo(106, 0);
    ctx.lineTo(148, 256);
    ctx.lineTo(44, 256);
    ctx.closePath();
    ctx.fill();
    c.refresh();
  }

  if (!scene.textures.exists('tex_godray')) {
    const c = scene.textures.createCanvas('tex_godray', 128, 320)!;
    const ctx = c.getContext();
    const grad = ctx.createLinearGradient(64, 0, 64, 320);
    grad.addColorStop(0, 'rgba(186, 230, 253, 0.28)');
    grad.addColorStop(0.45, 'rgba(167, 243, 208, 0.11)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.lineTo(98, 0);
    ctx.lineTo(126, 320);
    ctx.lineTo(2, 320);
    ctx.closePath();
    ctx.fill();
    c.refresh();
  }
}

function buildStructuralPixelTiles(scene: Phaser.Scene): void {
  if (!scene.textures.exists('tex_keel_plate')) {
    const c = createPixelGridCanvas(scene, 'tex_keel_plate', 64, 32, 2, (px) => {
      px(0, 0, 64, 9, '#212C48');
      px(0, 0, 64, 1, '#364A78');
      px(0, 8, 64, 1, '#141C30');
      px(31, 0, 1, 9, '#141C30');
      px(32, 0, 1, 9, '#364A78');
      for (let x = 5; x < 64; x += 10) {
        if (x === 35) continue;
        px(x, 2, 2, 2, '#5169A0');
        px(x, 3, 2, 1, '#131A2E');
        px(x, 6, 2, 1, '#3B4E7A');
      }
      // Crisp Plimsoll waterline boot-top stripe
      px(0, 9, 64, 1, '#CBD5E1');
      px(0, 10, 64, 2, '#F8FAFC');
      // Shaded crimson anti-fouling keel (#A1252F -> #520E15)
      px(0, 12, 64, 2, '#C23440');
      px(0, 14, 64, 8, '#A1252F');
      px(31, 12, 1, 16, '#6E141C');
      for (let x = 7; x < 64; x += 16) {
        px(x, 16, 2, 2, '#CE4B57');
        px(x, 17, 2, 1, '#6E141C');
      }
      px(0, 22, 64, 4, '#781820');
      px(0, 26, 64, 3, '#520E15');
      px(0, 29, 64, 3, '#0B0F19');
    });
    c.refresh();
  }

  if (!scene.textures.exists('tex_deck_girder')) {
    const c = createPixelGridCanvas(scene, 'tex_deck_girder', 64, 12, 2, (px) => {
      // Warm riveted bronze-brass & dark steel maritime cross-section deck girder
      px(0, 0, 64, 12, '#120E0A');
      px(0, 0, 64, 1, '#FDE68A');
      px(0, 1, 64, 2, '#B47B2A');
      px(0, 3, 64, 6, '#5C3D18');
      for (let x = 2; x < 64; x += 16) {
        px(x, 4, 12, 4, '#3E2810');
        px(x, 4, 12, 1, '#261809');
        px(x + 13, 4, 2, 2, '#FACC15');
        px(x + 13, 6, 2, 1, '#261809');
      }
      px(0, 9, 64, 2, '#7C5320');
      px(0, 11, 64, 1, '#090D16');
    });
    c.setFilter(Phaser.Textures.FilterMode.NEAREST);
    c.refresh();
  }

  if (!scene.textures.exists('tex_bulkhead_pillar')) {
    const c = createPixelGridCanvas(scene, 'tex_bulkhead_pillar', 16, 64, 2, (px) => {
      // Warm riveted bronze-brass & steel vertical cutaway cross-section bulkhead beam
      px(0, 0, 16, 64, '#0E0B08');
      px(1, 0, 14, 64, '#5C3D18');
      px(2, 0, 2, 64, '#C88D32');
      px(2, 0, 1, 64, '#FEF08A');
      px(12, 0, 2, 64, '#36220C');
      for (let y = 5; y < 64; y += 14) {
        px(2, y, 12, 2, '#855822');
        px(4, y + 6, 2, 2, '#FDE047');
        px(4, y + 7, 2, 1, '#291908');
        px(10, y + 6, 2, 2, '#FDE047');
        px(10, y + 7, 2, 1, '#291908');
      }
    });
    c.setFilter(Phaser.Textures.FilterMode.NEAREST);
    c.refresh();
  }

  if (!scene.textures.exists('tex_hatch_collar')) {
    const c = createPixelGridCanvas(scene, 'tex_hatch_collar', 42, 10, 2, (px) => {
      px(0, 0, 42, 10, '#140E08');
      px(1, 1, 40, 8, '#7C5320');
      px(1, 1, 40, 2, '#EAB308');
      px(2, 1, 38, 1, '#FEF08A');
      px(7, 2, 28, 7, '#080C16');
      px(3, 4, 2, 2, '#FEF08A');
      px(37, 4, 2, 2, '#FEF08A');
    });
    c.setFilter(Phaser.Textures.FilterMode.NEAREST);
    c.refresh();
  }

  if (!scene.textures.exists('tex_brass_ladder')) {
    const c = createPixelGridCanvas(scene, 'tex_brass_ladder', 32, 64, 2, (px) => {
      px(4, 0, 24, 64, 'rgba(7, 11, 22, 0.56)');
      px(3, 0, 5, 64, '#090D18');
      px(24, 0, 5, 64, '#090D18');
      px(4, 0, 3, 64, '#C2841E');
      px(25, 0, 3, 64, '#C2841E');
      px(5, 0, 1, 64, '#FEF08A');
      px(26, 0, 1, 64, '#FEF08A');
      for (let y = 4; y < 64; y += 10) {
        px(7, y, 18, 5, '#090D18');
        px(7, y + 1, 18, 2, '#E2E8F0');
        px(7, y + 3, 18, 1, '#64748B');
        px(8, y + 1, 2, 1, '#FACC15');
        px(22, y + 1, 2, 1, '#FACC15');
      }
    });
    c.refresh();
  }
}

function createPixelGridCanvas(
  scene: Phaser.Scene,
  key: string,
  logicalW: number,
  logicalH: number,
  scale: number,
  drawFn: (px: (x: number, y: number, w: number, h: number, color: string) => void) => void,
): Phaser.Textures.CanvasTexture {
  const tmp = document.createElement('canvas');
  tmp.width = logicalW;
  tmp.height = logicalH;
  const tctx = tmp.getContext('2d')!;
  tctx.imageSmoothingEnabled = false;

  drawFn((x, y, w, h, color) => {
    tctx.fillStyle = color;
    tctx.fillRect(x, y, w, h);
  });

  const out = scene.textures.createCanvas(key, logicalW * scale, logicalH * scale)!;
  const octx = out.getContext();
  octx.imageSmoothingEnabled = false;
  octx.drawImage(tmp, 0, 0, logicalW * scale, logicalH * scale);
  out.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return out;
}

function remasterWorldAndSpriteAssets(scene: Phaser.Scene): void {
  // 1. Remaster Hull & Helicopter Exterior Pieces with EPX Scale2x + Railing De-Fringing
  const hullAssets = ['ship_stern', 'ship_bow', 'ship_funnel', 'ship_helipad', 'spr_hd_helicopter'];
  for (const key of hullAssets) {
    if (scene.textures.exists(key)) {
      scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    remasterTextureEpx(scene, key, `hd_${key}`, {
      alphaCutoff: 105,
      clusterThreshold: 5,
      sharpen: 0.32,
      quantStep: 0,
      gamma: 0.93,
      contrast: 1.06,
      saturation: 1.14,
      crispOutline: true,
      rimLight: true,
      cleanHelipadRail: key === 'ship_helipad',
    });
  }

  // 2. Remaster Interactive Crisis & Diorama Props with EPX Scale2x + AI Hologram Glitch Cleanup
  const propAssets = ['prop_breach', 'prop_ai_banner', 'prop_tube', 'prop_kiosk'];
  for (const key of propAssets) {
    if (scene.textures.exists(key)) {
      scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    remasterTextureEpx(scene, key, `hd_${key}`, {
      alphaCutoff: 96,
      clusterThreshold: 5,
      sharpen: 0.36,
      quantStep: 0,
      gamma: 0.92,
      contrast: 1.08,
      saturation: 1.18,
      crispOutline: true,
      rimLight: true,
      cleanAiBannerGlitch: key === 'prop_ai_banner',
      recolorBreachToOceanBlue: key === 'prop_breach',
    });
  }

  // 3. Remaster Bespoke Room Interiors (Zero box-blur cluster smoothing, clean gamma lift, NEAREST crispness!)
  for (const rKey of ['room_tex_lounge', 'room_tex_promenade', 'room_tex_bridge', 'room_tex_platform', 'room_tex_engine', 'world_ocean']) {
    if (scene.textures.exists(rKey)) {
      scene.textures.get(rKey).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
  }

  remasterTextureNearest(scene, 'room_tex_lounge', 'hd_room_tex_lounge', {
    alphaCutoff: 10,
    clusterThreshold: 0,
    sharpen: 0.26,
    quantStep: 0,
    gamma: 0.9,
    contrast: 1.05,
    saturation: 1.14,
  });

  if (scene.textures.exists('room_tex_promenade')) {
    remasterTextureNearest(scene, 'room_tex_promenade', 'hd_room_tex_promenade', {
      alphaCutoff: 10,
      clusterThreshold: 0,
      sharpen: 0.26,
      quantStep: 0,
      gamma: 0.88,
      contrast: 1.05,
      saturation: 1.14,
    });
  } else {
    remasterTextureNearest(scene, 'room_tex_lounge', 'hd_room_tex_promenade', {
      alphaCutoff: 10,
      clusterThreshold: 0,
      quantStep: 0,
      gamma: 0.88,
      contrast: 1.06,
      saturation: 1.1,
      tintMix: { r: 120, g: 175, b: 245, strength: 0.18 },
    });
  }

  remasterTextureNearest(scene, 'room_tex_bridge', 'hd_room_tex_bridge', {
    alphaCutoff: 10,
    clusterThreshold: 0,
    sharpen: 0.26,
    quantStep: 0,
    gamma: 0.88,
    contrast: 1.06,
    saturation: 1.15,
  });

  remasterTextureNearest(scene, 'room_tex_platform', 'hd_room_tex_platform', {
    alphaCutoff: 10,
    clusterThreshold: 0,
    sharpen: 0.26,
    quantStep: 0,
    gamma: 0.88,
    contrast: 1.06,
    saturation: 1.15,
  });

  remasterTextureNearest(scene, 'room_tex_platform', 'hd_room_tex_galley', {
    alphaCutoff: 10,
    clusterThreshold: 0,
    sharpen: 0.24,
    quantStep: 0,
    gamma: 0.88,
    contrast: 1.06,
    saturation: 1.15,
    hueShiftDeg: 145,
    tintMix: { r: 245, g: 168, b: 96, strength: 0.14 },
  });

  remasterTextureNearest(scene, 'room_tex_engine', 'hd_room_tex_engine', {
    alphaCutoff: 10,
    clusterThreshold: 0,
    sharpen: 0.26,
    quantStep: 0,
    gamma: 0.87,
    contrast: 1.06,
    saturation: 1.15,
  });

  remasterTextureNearest(scene, 'room_tex_engine', 'hd_room_tex_bilge', {
    alphaCutoff: 10,
    clusterThreshold: 0,
    sharpen: 0.24,
    quantStep: 0,
    gamma: 0.87,
    contrast: 1.07,
    saturation: 1.14,
    tintMix: { r: 56, g: 189, b: 220, strength: 0.2 },
  });

  remasterTextureNearest(
    scene,
    'world_ocean',
    'hd_world_ocean',
    {
      alphaCutoff: 0,
      clusterThreshold: 0,
      sharpen: 0.2,
      quantStep: 0,
      gamma: 0.91,
      contrast: 1.05,
      saturation: 1.16,
    },
    1,
  );

  // 4. Remaster All 4 Playable Managers with Unsharp Restoration + Multi-Frame EPX & Action Cycles!
  const CHAR_TOP_PAD = 8;
  const charIds = ['justin', 'brian', 'michael', 'travis'];
  for (const id of charIds) {
    for (const sfxKey of [`spr_${id}_0`, `spr_${id}_1`, `spr_${id}_2`]) {
      if (scene.textures.exists(sfxKey)) {
        scene.textures.get(sfxKey).setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }
    const rawClean0 = remasterToCanvas(scene, `spr_${id}_0`, {
      alphaCutoff: 102,
      clusterThreshold: 5,
      sharpen: 0.38,
      quantStep: 0,
      gamma: 0.93,
      contrast: 1.07,
      saturation: 1.16,
      crispOutline: true,
      rimLight: true,
    });
    const rawClean1 = remasterToCanvas(scene, `spr_${id}_1`, {
      alphaCutoff: 102,
      clusterThreshold: 5,
      sharpen: 0.38,
      quantStep: 0,
      gamma: 0.93,
      contrast: 1.07,
      saturation: 1.16,
      crispOutline: true,
      rimLight: true,
    });
    const rawClean2 = remasterToCanvas(scene, `spr_${id}_2`, {
      alphaCutoff: 102,
      clusterThreshold: 4,
      sharpen: 0.34,
      quantStep: 0,
      gamma: 0.93,
      contrast: 1.06,
      saturation: 1.15,
      crispOutline: true,
      rimLight: true,
    });

    const clean0 = rawClean0 ? padCanvasTop(rawClean0, CHAR_TOP_PAD) : null;
    const clean1 = rawClean1 ? padCanvasTop(rawClean1, CHAR_TOP_PAD) : null;
    const clean2 = rawClean2 ? padCanvasTop(rawClean2, CHAR_TOP_PAD) : null;

    if (clean0) {
      registerCanvasTexture(scene, `hd_spr_${id}_0`, scale2xEpxCanvas(clean0, 34));

      // 4-phase organic pixel-art idle breathing cycle (inhale mid -> inhale peak -> exhale settle)
      const breathe1 = buildBreathingFrameCanvas(clean0, 0.55, CHAR_TOP_PAD);
      const breathe2 = buildBreathingFrameCanvas(clean0, 1.0, CHAR_TOP_PAD);
      const breathe3 = buildBreathingFrameCanvas(clean0, -0.45, CHAR_TOP_PAD);
      registerCanvasTexture(scene, `hd_spr_${id}_breathe_1`, scale2xEpxCanvas(breathe1, 34));
      registerCanvasTexture(scene, `hd_spr_${id}_breathe_2`, scale2xEpxCanvas(breathe2, 34));
      registerCanvasTexture(scene, `hd_spr_${id}_breathe`, scale2xEpxCanvas(breathe2, 34));
      registerCanvasTexture(scene, `hd_spr_${id}_breathe_3`, scale2xEpxCanvas(breathe3, 34));

      // Natural closed-eyelid blink frame (painted on static eye coords then subtly breathed)
      const closedEyesBase = buildEyeBlinkCanvas(clean0, id, CHAR_TOP_PAD);
      const blinkCanvas = buildBreathingFrameCanvas(closedEyesBase, 0.35, CHAR_TOP_PAD);
      registerCanvasTexture(scene, `hd_spr_${id}_blink`, scale2xEpxCanvas(blinkCanvas, 34));

      // Character-specific signature idle prop fidgets (mug sip, phone check, finger-gun wag, wrench heft)
      const fidget1 = buildSignatureFidgetCanvas(clean0, id, 0.58, CHAR_TOP_PAD);
      const fidget2 = buildSignatureFidgetCanvas(clean0, id, 1.0, CHAR_TOP_PAD);
      registerCanvasTexture(scene, `hd_spr_${id}_fidget_1`, scale2xEpxCanvas(fidget1, 34));
      registerCanvasTexture(scene, `hd_spr_${id}_fidget_2`, scale2xEpxCanvas(fidget2, 34));

      // Companionway ladder climbing reach frames
      const climb0 = buildLadderClimbCanvas(clean0, -1, CHAR_TOP_PAD);
      const climb1 = buildLadderClimbCanvas(clean0, 1, CHAR_TOP_PAD);
      registerCanvasTexture(scene, `hd_spr_${id}_climb_0`, scale2xEpxCanvas(climb0, 34));
      registerCanvasTexture(scene, `hd_spr_${id}_climb_1`, scale2xEpxCanvas(climb1, 34));

      // Dedicated Multi-Frame In-Game Action Moves (Fix/Weld, AI Hype, Git Blame Scan, Sabotage Lunge!)
      const hypeBase = clean2 ?? fidget2;
      const hypePulse = buildActionHypePulseCanvas(hypeBase);
      registerCanvasTexture(scene, `hd_spr_${id}_2`, scale2xEpxCanvas(hypeBase, 34));
      registerCanvasTexture(scene, `hd_spr_${id}_act_hype_0`, scale2xEpxCanvas(hypeBase, 34));
      registerCanvasTexture(scene, `hd_spr_${id}_act_hype_1`, scale2xEpxCanvas(hypePulse, 34));

      const fixWindup = clean2 ?? fidget2;
      const fixStrike = buildActionFixStrikeCanvas(clean1 ?? clean0, id, CHAR_TOP_PAD);
      registerCanvasTexture(scene, `hd_spr_${id}_act_fix_0`, scale2xEpxCanvas(fixWindup, 34));
      registerCanvasTexture(scene, `hd_spr_${id}_act_fix_1`, scale2xEpxCanvas(fixStrike, 34));

      const scanFrame = buildActionScanCanvas(clean1 ?? clean0, CHAR_TOP_PAD);
      const sabFrame = buildActionSabotageCanvas(clean1 ?? clean0, CHAR_TOP_PAD);
      registerCanvasTexture(scene, `hd_spr_${id}_act_scan`, scale2xEpxCanvas(scanFrame, 34));
      registerCanvasTexture(scene, `hd_spr_${id}_act_sabotage`, scale2xEpxCanvas(sabFrame, 34));
    }
    if (clean1) {
      registerCanvasTexture(scene, `hd_spr_${id}_1`, scale2xEpxCanvas(clean1, 34));
    }
    if (clean0 && clean1) {
      const passCanvas = buildSeamlessPassingCanvas(clean0, clean1);
      registerCanvasTexture(scene, `hd_spr_${id}_pass`, scale2xEpxCanvas(passCanvas, 34));
    }
  }

  remasterTextureEpx(scene, 'spr_ceo_0', 'hd_spr_ceo_0', {
    alphaCutoff: 102,
    clusterThreshold: 18,
    sharpen: 0.34,
    quantStep: 6,
    contrast: 1.1,
    saturation: 1.14,
    crispOutline: true,
    rimLight: true,
  });
}

function remasterTextureEpx(
  scene: Phaser.Scene,
  srcKey: string,
  outKey: string,
  opts: RemasterOptions,
): void {
  if (scene.textures.exists(outKey) || !scene.textures.exists(srcKey)) return;
  const clean = remasterToCanvas(scene, srcKey, opts);
  if (!clean) return;
  const epx = scale2xEpxCanvas(clean, 30);
  registerCanvasTexture(scene, outKey, epx);
}

function remasterTextureNearest(
  scene: Phaser.Scene,
  srcKey: string,
  outKey: string,
  opts: RemasterOptions,
  upscaleFactor = 2,
): void {
  if (scene.textures.exists(outKey) || !scene.textures.exists(srcKey)) return;
  const clean = remasterToCanvas(scene, srcKey, opts);
  if (!clean) return;
  if (upscaleFactor <= 1) {
    registerCanvasTexture(scene, outKey, clean);
    return;
  }
  const w = clean.width * upscaleFactor;
  const h = clean.height * upscaleFactor;
  const tex = scene.textures.createCanvas(outKey, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(clean, 0, 0, w, h);
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  tex.refresh();
}

function registerCanvasTexture(
  scene: Phaser.Scene,
  outKey: string,
  canvas: HTMLCanvasElement,
): void {
  if (scene.textures.exists(outKey)) return;
  const tex = scene.textures.createCanvas(outKey, canvas.width, canvas.height);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(canvas, 0, 0);
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  tex.refresh();
}

/**
 * Tolerance-aware EPX / Scale2x pixel-art edge reconstruction:
 * Reconstructs crisp 2x diagonal curves & anti-stairsteps using strictly existing neighbor
 * palette colors (never inventing blurry intermediate values).
 */
function scale2xEpxCanvas(srcCanvas: HTMLCanvasElement, tolerance = 32): HTMLCanvasElement {
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
  const sData = sctx.getImageData(0, 0, sw, sh).data;

  const dw = sw * 2;
  const dh = sh * 2;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = dw;
  outCanvas.height = dh;
  const dctx = outCanvas.getContext('2d')!;
  const dImg = dctx.createImageData(dw, dh);
  const dst = dImg.data;

  const sameCol = (i1: number, i2: number): boolean => {
    const a1 = sData[i1 + 3];
    const a2 = sData[i2 + 3];
    if ((a1 === 0) !== (a2 === 0)) return false;
    if (a1 === 0 && a2 === 0) return true;
    return (
      Math.abs(sData[i1] - sData[i2]) +
        Math.abs(sData[i1 + 1] - sData[i2 + 1]) +
        Math.abs(sData[i1 + 2] - sData[i2 + 2]) <=
      tolerance
    );
  };

  const writePx = (di: number, si: number): void => {
    dst[di] = sData[si];
    dst[di + 1] = sData[si + 1];
    dst[di + 2] = sData[si + 2];
    dst[di + 3] = sData[si + 3];
  };

  for (let y = 0; y < sh; y++) {
    const yUp = Math.max(0, y - 1);
    const yDn = Math.min(sh - 1, y + 1);
    for (let x = 0; x < sw; x++) {
      const xLf = Math.max(0, x - 1);
      const xRt = Math.min(sw - 1, x + 1);

      const p = (y * sw + x) * 4;
      const a = (yUp * sw + x) * 4;
      const b = (y * sw + xRt) * 4;
      const c = (y * sw + xLf) * 4;
      const d = (yDn * sw + x) * 4;

      let p1 = p;
      let p2 = p;
      let p3 = p;
      let p4 = p;

      if (!sameCol(c, b) && !sameCol(a, d)) {
        if (sameCol(c, a)) p1 = a;
        if (sameCol(a, b)) p2 = b;
        if (sameCol(d, c)) p3 = c;
        if (sameCol(b, d)) p4 = d;
      }

      const dx = x * 2;
      const dy = y * 2;
      writePx((dy * dw + dx) * 4, p1);
      writePx((dy * dw + dx + 1) * 4, p2);
      writePx(((dy + 1) * dw + dx) * 4, p3);
      writePx(((dy + 1) * dw + dx + 1) * 4, p4);
    }
  }

  dctx.putImageData(dImg, 0, 0);
  return outCanvas;
}

function remasterToCanvas(
  scene: Phaser.Scene,
  srcKey: string,
  opts: RemasterOptions,
): HTMLCanvasElement | null {
  if (!scene.textures.exists(srcKey)) return null;
  const srcImg = scene.textures.get(srcKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  if (!srcImg || !srcImg.width || !srcImg.height) return null;

  const w = srcImg.width;
  const h = srcImg.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(srcImg, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h);
  const src = imgData.data;
  const out = new Uint8ClampedArray(src.length);

  const alphaCutoff = opts.alphaCutoff ?? 92;
  const thresh = opts.clusterThreshold ?? 0;
  const sharpen = opts.sharpen ?? 0;
  const quant = opts.quantStep ?? 0;
  const gamma = opts.gamma ?? 1.0;
  const contrast = opts.contrast ?? 1.06;
  const sat = opts.saturation ?? 1.1;
  const hueRad = ((opts.hueShiftDeg ?? 0) * Math.PI) / 180;
  const cosH = Math.cos(hueRad);
  const sinH = Math.sin(hueRad);
  const hasHue = Math.abs(opts.hueShiftDeg ?? 0) > 0.1;
  const tint = opts.tintMix;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = src[i + 3];
      if (alphaCutoff > 0 && a < alphaCutoff) {
        out[i + 3] = 0;
        continue;
      }

      let r = src[i];
      let g = src[i + 1];
      let b = src[i + 2];

      // Clean white matting blotches inside prop_ai_banner's cyan hologram box
      if (
        opts.cleanAiBannerGlitch &&
        x > w * 0.24 &&
        x < w * 0.76 &&
        y > h * 0.24 &&
        y < h * 0.74 &&
        r > 232 &&
        g > 238 &&
        b > 238
      ) {
        r = 125;
        g = 242;
        b = 254;
      }

      // Clean muddy olive-gray white-matte residue on ship_helipad's upper brass safety rail
      if (
        opts.cleanHelipadRail &&
        y < h * 0.36 &&
        r > 95 &&
        g > 95 &&
        b < 75 &&
        Math.abs(r - g) < 35
      ) {
        r = Math.min(255, r * 1.28 + 34);
        g = Math.min(242, g * 1.14 + 18);
        b = 36;
      }

      // Shift violet/magenta splash droplets on prop_breach into natural ocean blue & white seafoam!
      if (opts.recolorBreachToOceanBlue && b > 110 && r > g + 14 && b > g + 12) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum > 195) {
          // Crisp white-cyan seafoam highlight
          r = 228;
          g = 248;
          b = 255;
        } else {
          // Rich cerulean / sky-blue ocean splash
          r = Math.max(12, Math.round(lum * 0.24));
          g = Math.min(235, Math.round(lum * 0.98 + 26));
          b = Math.min(255, Math.round(lum * 1.28 + 58));
        }
      }

      // Edge-preserving cluster snap + high-contrast pixel unsharp mask across steep boundaries
      if (thresh > 0 || sharpen > 0) {
        let sumR = r * 2;
        let sumG = g * 2;
        let sumB = b * 2;
        let weight = 2;
        let blurR = 0;
        let blurG = 0;
        let blurB = 0;
        let blurCnt = 0;

        const neighbors = [
          x > 0 ? i - 4 : -1,
          x < w - 1 ? i + 4 : -1,
          y > 0 ? i - w * 4 : -1,
          y < h - 1 ? i + w * 4 : -1,
        ];
        for (let n = 0; n < 4; n++) {
          const ni = neighbors[n];
          if (ni < 0 || src[ni + 3] < alphaCutoff) continue;
          blurR += src[ni];
          blurG += src[ni + 1];
          blurB += src[ni + 2];
          blurCnt++;

          const diff =
            Math.abs(src[ni] - r) + Math.abs(src[ni + 1] - g) + Math.abs(src[ni + 2] - b);
          if (diff <= thresh * 3) {
            sumR += src[ni];
            sumG += src[ni + 1];
            sumB += src[ni + 2];
            weight += 1;
          }
        }
        r = sumR / weight;
        g = sumG / weight;
        b = sumB / weight;

        if (sharpen > 0 && blurCnt > 0) {
          const avgR = blurR / blurCnt;
          const avgG = blurG / blurCnt;
          const avgB = blurB / blurCnt;
          const edgeDelta = Math.abs(r - avgR) + Math.abs(g - avgG) + Math.abs(b - avgB);
          // Sharpen genuine detail boundaries (eyes, glasses, rivets, typography), never flat noise
          if (edgeDelta > Math.max(12, thresh * 1.4)) {
            r += (r - avgR) * sharpen;
            g += (g - avgG) * sharpen;
            b += (b - avgB) * sharpen;
          }
        }
      }

      if (hasHue) {
        const yL = 0.299 * r + 0.587 * g + 0.114 * b;
        const iC = 0.596 * r - 0.274 * g - 0.322 * b;
        const qC = 0.211 * r - 0.523 * g + 0.312 * b;
        const i2 = iC * cosH - qC * sinH;
        const q2 = iC * sinH + qC * cosH;
        r = yL + 0.956 * i2 + 0.621 * q2;
        g = yL - 0.272 * i2 - 0.647 * q2;
        b = yL - 1.106 * i2 + 1.703 * q2;
      }

      if (tint) {
        r = r * (1 - tint.strength) + tint.r * tint.strength;
        g = g * (1 - tint.strength) + tint.g * tint.strength;
        b = b * (1 - tint.strength) + tint.b * tint.strength;
      }

      if (gamma !== 1.0) {
        r = 255 * Math.pow(Math.max(0, Math.min(255, r)) / 255, gamma);
        g = 255 * Math.pow(Math.max(0, Math.min(255, g)) / 255, gamma);
        b = 255 * Math.pow(Math.max(0, Math.min(255, b)) / 255, gamma);
      }

      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      r = luma + (r - luma) * sat;
      g = luma + (g - luma) * sat;
      b = luma + (b - luma) * sat;

      r = (r - 128) * contrast + 128;
      g = (g - 128) * contrast + 128;
      b = (b - 128) * contrast + 128;

      if (quant > 1) {
        r = Math.round(r / quant) * quant;
        g = Math.round(g / quant) * quant;
        b = Math.round(b / quant) * quant;
      }

      out[i] = Math.max(0, Math.min(255, r));
      out[i + 1] = Math.max(0, Math.min(255, g));
      out[i + 2] = Math.max(0, Math.min(255, b));
      out[i + 3] = alphaCutoff > 0 ? 255 : a;
    }
  }

  // Pass 2: Uniform #070B16 pixel-art silhouette ink + directional specular moonlight rim
  if (opts.crispOutline || opts.rimLight) {
    const copy = new Uint8ClampedArray(out);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = (y * w + x) * 4;
        if (copy[i + 3] === 0) continue;

        const upEmpty = copy[i - w * 4 + 3] === 0;
        const dnEmpty = copy[i + w * 4 + 3] === 0;
        const lfEmpty = copy[i - 4 + 3] === 0;
        const rtEmpty = copy[i + 4 + 3] === 0;
        const isBoundary = upEmpty || dnEmpty || lfEmpty || rtEmpty;
        const luma = 0.299 * copy[i] + 0.587 * copy[i + 1] + 0.114 * copy[i + 2];

        if (opts.crispOutline && isBoundary && luma < 105) {
          out[i] = 7;
          out[i + 1] = 11;
          out[i + 2] = 22;
        } else if (opts.rimLight && !isBoundary && luma > 52) {
          const upIdx = i - w * 4;
          const upUpEmpty = y >= 2 && copy[i - w * 8 + 3] === 0;
          const upLuma = 0.299 * copy[upIdx] + 0.587 * copy[upIdx + 1] + 0.114 * copy[upIdx + 2];
          if (upUpEmpty && upLuma < 52) {
            out[i] = Math.min(255, out[i] + 22);
            out[i + 1] = Math.min(255, out[i + 1] + 22);
            out[i + 2] = Math.min(255, out[i + 2] + 26);
          }
        }
      }
    }
  }

  imgData.data.set(out);
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

function padCanvasTop(src: HTMLCanvasElement, topPad: number): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height + topPad;
  const ctx = out.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, topPad);
  return out;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function radialZoneWeight(
  px: number,
  py: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): number {
  const dx = (px - cx) / rx;
  const dy = (py - cy) / ry;
  const r2 = dx * dx + dy * dy;
  if (r2 >= 1) return 0;
  const t = 1 - r2;
  return t * t;
}

/**
 * Nearest-neighbor continuous pixel-puppet deformation on transparent pixel-art sprites:
 * Keeps boots 100% anchored while moving chest, shoulders, head, and held props by crisp
 * integer pixels without cutout seams or blurry interpolation.
 */
function warpPuppetCanvas(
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
      dst[di + 3] = sData[si + 3];
    }
  }

  dctx.putImageData(dImg, 0, 0);
  return out;
}

function buildBreathingFrameCanvas(
  base: HTMLCanvasElement,
  phase: number,
  topPad: number,
): HTMLCanvasElement {
  return warpPuppetCanvas(base, (x, y, w, h) => {
    // Anchor shoes firmly on the deck while knees/hips/torso breathe naturally
    const footLock = smoothstep(h - 26, h - 102, y);
    if (footLock <= 0.001) return [0, 0];

    const chestCenterY = topPad + 84;
    const chestBand =
      smoothstep(topPad + 38, topPad + 64, y) * smoothstep(topPad + 148, topPad + 106, y);
    const isHead = smoothstep(topPad + 58, topPad + 38, y);

    // Peak inhale lifts chest/shoulders -5.2px & expands ribcage outward; exhale settles +2.4px
    const torsoDy = -5.2 * phase * footLock;
    const headLagDy = isHead * 1.1 * phase;
    const dy = torsoDy + headLagDy;

    const relX = (x - w * 0.5) / Math.max(1, w * 0.5);
    const ribExpand = Math.max(-0.4, phase) * 2.2 * chestBand * relX;
    // Subtle shoulder rise near outer deltoids
    const shoulderLift =
      Math.abs(relX) > 0.32 && Math.abs(y - (chestCenterY - 16)) < 26 ? -1.1 * phase : 0;

    return [ribExpand, dy + shoulderLift];
  });
}

function buildEyeBlinkCanvas(
  base: HTMLCanvasElement,
  id: string,
  topPad: number,
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = base.width;
  out.height = base.height;
  const ctx = out.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0);

  const paintLid = (
    lx: number,
    lw: number,
    rx: number,
    rw: number,
    ey: number,
    upperHex: string,
    midHex: string,
    lashHex: string,
  ) => {
    const y0 = ey + topPad;
    ctx.fillStyle = upperHex;
    ctx.fillRect(lx, y0, lw, 2);
    ctx.fillRect(rx, y0, rw, 2);
    ctx.fillStyle = midHex;
    ctx.fillRect(lx, y0 + 2, lw, 1);
    ctx.fillRect(rx, y0 + 2, rw, 1);
    ctx.fillStyle = lashHex;
    ctx.fillRect(lx, y0 + 3, lw, 1);
    ctx.fillRect(rx, y0 + 3, rw, 1);
  };

  if (id === 'justin') {
    // Strictly inside glasses rims (x=49..55 and x=61..66, y=26..29)
    paintLid(49, 7, 61, 6, 26, '#DFAA86', '#C2825C', '#3A2116');
  } else if (id === 'brian') {
    paintLid(45, 7, 56, 7, 28, '#C89067', '#A76F4A', '#3B2417');
  } else if (id === 'michael') {
    paintLid(54, 7, 67, 7, 27, '#C47B4B', '#9D5B31', '#28150D');
  } else if (id === 'travis') {
    paintLid(49, 8, 62, 7, 26, '#DFA581', '#B87B57', '#392015');
  }

  return out;
}

function buildSignatureFidgetCanvas(
  base: HTMLCanvasElement,
  id: string,
  amount: number,
  topPad: number,
): HTMLCanvasElement {
  return warpPuppetCanvas(base, (x, y, _w, h) => {
    const footLock = smoothstep(h - 26, h - 98, y);
    if (footLock <= 0.001) return [0, 0];

    let dx = 0;
    let dy = -2.2 * amount * footLock;

    if (id === 'justin') {
      // Lifts white coffee mug toward beard while nodding head slightly for a sip
      const mugArmW = radialZoneWeight(x, y, 42, 102 + topPad, 40, 32);
      const headW = radialZoneWeight(x, y, 52, 26 + topPad, 28, 28);
      dx += 2.2 * amount * mugArmW + 1.0 * amount * headW;
      dy += -8.0 * amount * mugArmW + 3.2 * amount * headW;
    } else if (id === 'brian') {
      // Lifts smartphone to check viral thread metrics & tilts head toward screen
      const phoneArmW = radialZoneWeight(x, y, 48, 100 + topPad, 40, 32);
      const headW = radialZoneWeight(x, y, 52, 28 + topPad, 28, 28);
      dx += 2.6 * amount * phoneArmW + 1.5 * amount * headW;
      dy += -7.6 * amount * phoneArmW + 2.8 * amount * headW;
    } else if (id === 'michael') {
      // Charismatic 10x finger-gun pitch pump + confident chest puff
      const pointArmW = radialZoneWeight(x, y, 114, 86 + topPad, 34, 40);
      const chestW = radialZoneWeight(x, y, 66, 74 + topPad, 44, 46);
      dx += 3.8 * amount * pointArmW;
      dy += -8.8 * amount * pointArmW - 2.4 * amount * chestW;
    } else if (id === 'travis') {
      // Rugged pipe wrench heft + jaws pivot upward
      const wrenchArmW = radialZoneWeight(x, y, 30, 136 + topPad, 36, 36);
      const jawsW = radialZoneWeight(x, y, 48, 146 + topPad, 22, 24);
      dx += 1.6 * amount * wrenchArmW;
      dy += -7.2 * amount * wrenchArmW - 3.6 * amount * jawsW;
    }

    return [dx, dy];
  });
}

function buildLadderClimbCanvas(
  base: HTMLCanvasElement,
  side: -1 | 1,
  topPad: number,
): HTMLCanvasElement {
  return warpPuppetCanvas(base, (x, y, w, h) => {
    const isLeftHalf = x < w * 0.5;
    const activeSide = (isLeftHalf && side < 0) || (!isLeftHalf && side > 0);
    const armZone = smoothstep(topPad + 44, topPad + 72, y) * smoothstep(topPad + 162, topPad + 122, y);
    const legZone = smoothstep(topPad + 128, topPad + 164, y);

    const armDy = activeSide ? -6.5 * armZone : 3.5 * armZone;
    const legDy = activeSide ? 0 : -8.5 * legZone;
    const bodySwayX = side * 2.0 * smoothstep(h - 18, topPad + 60, y);

    return [bodySwayX, armDy + legDy];
  });
}

function buildSeamlessPassingCanvas(
  idle: HTMLCanvasElement,
  stride: HTMLCanvasElement,
): HTMLCanvasElement {
  const w = Math.max(idle.width, stride.width);
  const h = Math.max(idle.height, stride.height);
  const composite = document.createElement('canvas');
  composite.width = w;
  composite.height = h;
  const ctx = composite.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;

  const hipY = Math.floor(h * 0.55);
  const sx = Math.floor((w - stride.width) / 2);
  const ix = Math.floor((w - idle.width) / 2);

  // Mid-stride passing tuck: legs passing underneath with energetic knee bend & torso dip!
  ctx.drawImage(
    idle,
    0,
    hipY,
    idle.width,
    idle.height - hipY,
    ix,
    hipY - 3,
    idle.width,
    idle.height - hipY,
  );
  ctx.drawImage(stride, 0, 0, stride.width, hipY + 3, sx, 3, stride.width, hipY + 3);
  return composite;
}

function buildActionHypePulseCanvas(base: HTMLCanvasElement): HTMLCanvasElement {
  return warpPuppetCanvas(base, (x, y, w, h) => {
    const footLock = smoothstep(h - 22, h - 96, y);
    if (footLock <= 0.001) return [0, 0];
    const raisedArmZone = (x > w * 0.54 || x < w * 0.28) && y < h * 0.56;
    const dy = raisedArmZone ? -5.5 * footLock : -2.6 * footLock;
    const dx = x > w * 0.58 && y < h * 0.5 ? 1.8 * footLock : 0;
    return [dx, dy];
  });
}

function buildActionFixStrikeCanvas(
  base: HTMLCanvasElement,
  id: string,
  topPad: number,
): HTMLCanvasElement {
  return warpPuppetCanvas(base, (x, y, w, h) => {
    const footLock = smoothstep(h - 20, h - 104, y);
    if (footLock <= 0.001) return [0, 0];
    // Energetic forward lean + downward tool swing toward hull pipe / terminal!
    const upperWeight = smoothstep(h - 36, topPad + 36, y);
    let dx = 6.5 * upperWeight * footLock;
    let dy = 4.2 * upperWeight * footLock;

    const frontArm = x > w * 0.42 && y > topPad + 52 && y < topPad + 165;
    if (frontArm) {
      dx += id === 'travis' ? 5.5 : 4.2;
      dy += 5.5;
    }
    return [dx, dy];
  });
}

function buildActionScanCanvas(
  base: HTMLCanvasElement,
  topPad: number,
): HTMLCanvasElement {
  return warpPuppetCanvas(base, (x, y, w, h) => {
    const footLock = smoothstep(h - 20, h - 98, y);
    if (footLock <= 0.001) return [0, 0];
    const lean = smoothstep(h - 40, topPad + 32, y);
    const armReach = x > w * 0.46 && y > topPad + 48 && y < topPad + 148 ? 6.0 : 0;
    return [(5.2 * lean + armReach) * footLock, 2.0 * lean * footLock];
  });
}

function buildActionSabotageCanvas(
  base: HTMLCanvasElement,
  topPad: number,
): HTMLCanvasElement {
  return warpPuppetCanvas(base, (x, y, w, h) => {
    const footLock = smoothstep(h - 18, h - 96, y);
    if (footLock <= 0.001) return [0, 0];
    // Low tactical crouch / floor-grate yank lunge!
    const crouchY = 6.8 * smoothstep(h - 26, topPad + 50, y) * footLock;
    const reachX = (x > w * 0.45 ? 5.5 : 2.5) * smoothstep(h - 36, topPad + 48, y) * footLock;
    return [reachX, crouchY];
  });
}
