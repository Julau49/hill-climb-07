import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, 'raw-assets');
const PUBLIC_ASSETS = path.join(ROOT, 'public', 'assets');
const MANIFEST_PATH = path.join(ROOT, 'src', 'game', 'assetsManifest.ts');

/**
 * Asset pipeline descriptor.
 * mode:
 *  - 'cutout'       : flood-fill background removal from edges + optional interior holes + despill + trim
 *  - 'wheel'        : same as cutout with interior holes + centered square output for wobble-free rotation
 *  - 'opaque'       : full-bleed resize (seamless textures / parallax panoramas)
 *  - 'icon'         : outputs both public/icon-512.png and public/apple-touch-icon.png
 */
const ASSETS = [
  // Car & driver
  { key: 'ttBody', src: 'car/tt-body.png', out: 'car/tt-body.png', mode: 'cutout', maxW: 960, maxH: 480, interiorHoles: false, keyType: 'magenta', pad: 4 },
  { key: 'ttBodyMask', src: 'car/tt-body-mask.png', out: 'car/tt-body-mask.png', mode: 'opaque', w: 960, h: 285 },
  { key: 'driverTorso', src: 'car/driver-torso.png', out: 'car/driver-torso.png', mode: 'cutout', maxW: 280, maxH: 280, interiorHoles: false, keyType: 'magenta', pad: 3 },
  { key: 'driverHead', src: 'car/driver-head.png', out: 'car/driver-head.png', mode: 'cutout', maxW: 240, maxH: 240, interiorHoles: false, keyType: 'magenta', pad: 3 },

  // 5 Wheels (centered square, interior spoke holes cleared)
  { key: 'wheelStock', src: 'wheels/wheel-stock.png', out: 'wheels/wheel-stock.png', mode: 'wheel', size: 256, keyType: 'magenta' },
  { key: 'wheelRotor', src: 'wheels/wheel-rotor.png', out: 'wheels/wheel-rotor.png', mode: 'wheel', size: 256, keyType: 'magenta' },
  { key: 'wheelBbs', src: 'wheels/wheel-bbs.png', out: 'wheels/wheel-bbs.png', mode: 'wheel', size: 256, keyType: 'magenta' },
  { key: 'wheelSport5', src: 'wheels/wheel-sport5.png', out: 'wheels/wheel-sport5.png', mode: 'wheel', size: 256, keyType: 'magenta' },
  { key: 'wheelRally', src: 'wheels/wheel-rally.png', out: 'wheels/wheel-rally.png', mode: 'wheel', size: 256, keyType: 'magenta' },

  // 3 Tuning spoilers
  { key: 'spoilerLip', src: 'spoilers/spoiler-lip.png', out: 'spoilers/spoiler-lip.png', mode: 'cutout', maxW: 260, maxH: 180, interiorHoles: false, keyType: 'magenta', pad: 3 },
  { key: 'spoilerTtrs', src: 'spoilers/spoiler-ttrs.png', out: 'spoilers/spoiler-ttrs.png', mode: 'cutout', maxW: 320, maxH: 220, interiorHoles: true, keyType: 'magenta', pad: 3 },
  { key: 'spoilerGt3', src: 'spoilers/spoiler-gt3.png', out: 'spoilers/spoiler-gt3.png', mode: 'cutout', maxW: 360, maxH: 260, interiorHoles: true, keyType: 'magenta', pad: 3 },

  // Collectibles & Props
  { key: 'coinGold', src: 'props/coin-gold.png', out: 'props/coin-gold.png', mode: 'wheel', size: 128, keyType: 'magenta' },
  { key: 'coinSilver', src: 'props/coin-silver.png', out: 'props/coin-silver.png', mode: 'wheel', size: 128, keyType: 'magenta' },
  { key: 'coinCopper', src: 'props/coin-copper.png', out: 'props/coin-copper.png', mode: 'wheel', size: 128, keyType: 'magenta' },
  { key: 'coinRuby', src: 'props/coin-ruby.png', out: 'props/coin-ruby.png', mode: 'wheel', size: 128, keyType: 'green' },
  { key: 'fuelCan', src: 'props/fuel-can.png', out: 'props/fuel-can.png', mode: 'cutout', maxW: 160, maxH: 192, interiorHoles: true, keyType: 'green', pad: 3 },
  { key: 'lootCrate', src: 'props/loot-crate.png', out: 'props/loot-crate.png', mode: 'cutout', maxW: 192, maxH: 192, interiorHoles: false, keyType: 'magenta', pad: 3 },

  // Biomes (Biome 1 priority in Step 1; Biomes 2-4 added in Step 3)
  { key: 'biomeAlpineGround', src: 'biomes/alpine-ground.png', out: 'biomes/alpine-ground.png', mode: 'opaque', w: 512, h: 512 },
  { key: 'biomeAlpineBg', src: 'biomes/alpine-bg.png', out: 'biomes/alpine-bg.png', mode: 'opaque', w: 1600, h: 720 },

  { key: 'biomeCoastGround', src: 'biomes/coast-ground.png', out: 'biomes/coast-ground.png', mode: 'opaque', w: 512, h: 512 },
  { key: 'biomeCoastBg', src: 'biomes/coast-bg.png', out: 'biomes/coast-bg.png', mode: 'opaque', w: 1600, h: 720 },

  { key: 'biomeCanyonGround', src: 'biomes/canyon-ground.png', out: 'biomes/canyon-ground.png', mode: 'opaque', w: 512, h: 512 },
  { key: 'biomeCanyonBg', src: 'biomes/canyon-bg.png', out: 'biomes/canyon-bg.png', mode: 'opaque', w: 1600, h: 720 },

  { key: 'biomeNightGround', src: 'biomes/night-ground.png', out: 'biomes/night-ground.png', mode: 'opaque', w: 512, h: 512 },
  { key: 'biomeNightBg', src: 'biomes/night-bg.png', out: 'biomes/night-bg.png', mode: 'opaque', w: 1600, h: 720 },

  // Additional evolving biomes
  { key: 'biomeForestBg', src: 'biomes/forest-bg.png', out: 'biomes/forest-bg.png', mode: 'opaque', w: 1600, h: 720 },
  { key: 'biomeVolcanoBg', src: 'biomes/volcano-bg.png', out: 'biomes/volcano-bg.png', mode: 'opaque', w: 1600, h: 720 },
  { key: 'biomeGlacierBg', src: 'biomes/glacier-bg.png', out: 'biomes/glacier-bg.png', mode: 'opaque', w: 1600, h: 720 },

  // App Icon
  { key: 'pwaIcon', src: 'icon.png', mode: 'icon' },
];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function sampleBgColor(data, w, h, ch) {
  const pts = [
    [2, 2],
    [w - 3, 2],
    [2, h - 3],
    [w - 3, h - 3],
    [Math.floor(w / 2), 2],
    [Math.floor(w / 2), h - 3],
    [2, Math.floor(h / 2)],
    [w - 3, Math.floor(h / 2)],
  ];
  let rs = 0, gs = 0, bs = 0;
  for (const [x, y] of pts) {
    const i = (y * w + x) * ch;
    rs += data[i];
    gs += data[i + 1];
    bs += data[i + 2];
  }
  const n = pts.length;
  return [rs / n, gs / n, bs / n];
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Returns a chroma score indicating how strongly a pixel matches the background key color.
 * Higher = more like background.
 */
function isChromaLike(r, g, b, bg, keyType) {
  const d = colorDist(r, g, b, bg[0], bg[1], bg[2]);
  if (keyType === 'magenta') {
    const magentaBias = Math.min(r, b) - g;
    // Strong magenta match even with slight JPEG/generation compression noise or shadows
    if (d < 85 && magentaBias > 35) return true;
    if (magentaBias > 80 && r > 120 && b > 120 && g < 110) return true;
    // Very dark/shadowed magenta near edge
    if (magentaBias > 55 && r > g * 1.45 && b > g * 1.45) return true;
    return false;
  }
  if (keyType === 'green') {
    const greenBias = g - Math.max(r, b);
    if (d < 85 && greenBias > 35) return true;
    if (greenBias > 65 && g > 110) return true;
    if (greenBias > 40 && g > r * 1.35 && g > b * 1.35) return true;
    return false;
  }
  return d < 42;
}

/**
 * Soft alpha removal + despill for pixels touching removed background.
 */
function removeChromaBackground(rgba, w, h, { keyType = 'magenta', interiorHoles = false }) {
  const bg = sampleBgColor(rgba, w, h, 4);
  const total = w * h;
  const bgMask = new Uint8Array(total); // 1 = background removed

  if (interiorHoles) {
    // Clear every pixel that matches chroma key (handles spoke gaps, spoiler legs, jerrycan handle!)
    for (let p = 0; p < total; p++) {
      const i = p * 4;
      if (isChromaLike(rgba[i], rgba[i + 1], rgba[i + 2], bg, keyType)) {
        bgMask[p] = 1;
      }
    }
  } else {
    // Flood-fill strictly from image borders (protects interior details of same hue if any)
    const queue = new Int32Array(total);
    let head = 0, tail = 0;
    const tryPush = (x, y) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const p = y * w + x;
      if (bgMask[p]) return;
      const i = p * 4;
      if (isChromaLike(rgba[i], rgba[i + 1], rgba[i + 2], bg, keyType)) {
        bgMask[p] = 1;
        queue[tail++] = p;
      }
    };
    for (let x = 0; x < w; x++) {
      tryPush(x, 0);
      tryPush(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      tryPush(0, y);
      tryPush(w - 1, y);
    }
    while (head < tail) {
      const p = queue[head++];
      const x = p % w;
      const y = (p - x) / w;
      tryPush(x + 1, y);
      tryPush(x - 1, y);
      tryPush(x, y + 1);
      tryPush(x, y - 1);
    }
  }

  // Zero alpha on background mask
  for (let p = 0; p < total; p++) {
    if (bgMask[p]) {
      rgba[p * 4 + 3] = 0;
    }
  }

  // Anti-alias & despill pass on 2px border ring touching transparent background
  for (let pass = 0; pass < 2; pass++) {
    const toFade = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        const i = p * 4;
        if (rgba[i + 3] === 0) continue;

        let emptyNeighbors = 0;
        if (rgba[(p - 1) * 4 + 3] < 40) emptyNeighbors++;
        if (rgba[(p + 1) * 4 + 3] < 40) emptyNeighbors++;
        if (rgba[(p - w) * 4 + 3] < 40) emptyNeighbors++;
        if (rgba[(p + w) * 4 + 3] < 40) emptyNeighbors++;
        if (emptyNeighbors === 0) continue;

        const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
        if (keyType === 'magenta') {
          const bias = Math.min(r, b) - g;
          if (bias > 12) {
            // Suppress magenta spill while preserving neutral silver/white & pure reds
            const cap = Math.max(g + 8, (r + b) * 0.5 - bias * 0.85);
            const spill = Math.min(1, Math.max(0, (bias - 10) / 85));
            rgba[i] = Math.round(Math.min(r, cap + (r - cap) * (1 - spill)));
            rgba[i + 2] = Math.round(Math.min(b, cap + (b - cap) * (1 - spill)));
            if (pass === 0 && bias > 28) {
              toFade.push([i, Math.round(rgba[i + 3] * Math.max(0.15, 1 - spill * 0.8))]);
            } else if (pass === 0 && emptyNeighbors >= 2 && bias > 16) {
              toFade.push([i, Math.round(rgba[i + 3] * 0.65)]);
            }
          }
        } else if (keyType === 'green') {
          const bias = g - Math.max(r, b);
          if (bias > 10) {
            const cap = Math.max(r, b) + 6;
            const spill = Math.min(1, Math.max(0, (bias - 8) / 85));
            rgba[i + 1] = Math.round(Math.min(g, cap + (g - cap) * (1 - spill)));
            if (pass === 0 && bias > 26) {
              toFade.push([i, Math.round(rgba[i + 3] * Math.max(0.15, 1 - spill * 0.8))]);
            }
          }
        }
      }
    }
    for (const [idx, alpha] of toFade) {
      rgba[idx + 3] = Math.min(rgba[idx + 3], alpha);
    }
  }

  return bg;
}

/** Compute tight bounding box of visible pixels (alpha > 12) */
function findAlphaBounds(rgba, w, h, threshold = 16) {
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = rgba[(y * w + x) * 4 + 3];
      if (a > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return { left: 0, top: 0, width: w, height: h };
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function resolveRawPath(rel) {
  const base = rel.replace(/\.[^.]+$/, '');
  for (const ext of ['.png', '.jpg', '.jpeg', '.webp']) {
    const candidate = path.join(RAW_DIR, base + ext);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

async function processOne(spec) {
  const srcPath = resolveRawPath(spec.src);
  if (!srcPath) {
    return null;
  }

  if (spec.mode === 'icon') {
    await sharp(srcPath)
      .resize(512, 512, { fit: 'cover' })
      .png({ compressionLevel: 9 })
      .toFile(path.join(ROOT, 'public', 'icon-512.png'));
    await sharp(srcPath)
      .resize(180, 180, { fit: 'cover' })
      .png({ compressionLevel: 9 })
      .toFile(path.join(ROOT, 'public', 'apple-touch-icon.png'));
    console.log(`  [icon] ${spec.src} -> public/icon-512.png, public/apple-touch-icon.png`);
    return { key: spec.key, url: './icon-512.png', width: 512, height: 512 };
  }

  const outPath = path.join(PUBLIC_ASSETS, spec.out);
  ensureDir(path.dirname(outPath));

  if (spec.mode === 'opaque') {
    await sharp(srcPath)
      .resize(spec.w, spec.h, { fit: 'cover' })
      .png({ compressionLevel: 9, palette: false })
      .toFile(outPath);
    console.log(`  [opaque] ${spec.src} -> ${spec.out} (${spec.w}x${spec.h})`);
    return { key: spec.key, url: `./assets/${spec.out}`, width: spec.w, height: spec.h };
  }

  // Cutout or Wheel mode
  const rawImg = await sharp(srcPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = rawImg.info;
  const rgba = new Uint8Array(rawImg.data);

  removeChromaBackground(rgba, w, h, {
    keyType: spec.keyType || 'magenta',
    interiorHoles: spec.mode === 'wheel' || Boolean(spec.interiorHoles),
  });

  // Neutralize faint magenta reflection inside the raked windshield glass of tt-body
  if (spec.key === 'ttBody') {
    for (let y = 0; y < Math.floor(h * 0.42); y++) {
      for (let x = Math.floor(w * 0.48); x < Math.floor(w * 0.72); x++) {
        const i = (y * w + x) * 4;
        if (rgba[i + 3] < 40) continue;
        const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
        const mag = Math.min(r, b) - g;
        if (mag > 12) {
          // Shift tinted glass to cool blue-slate semi-transparent sky tint
          const avg = Math.round((r + g + b) / 3);
          rgba[i] = Math.round(avg * 0.85);
          rgba[i + 1] = Math.round(avg * 0.96);
          rgba[i + 2] = Math.min(255, Math.round(avg * 1.08));
          rgba[i + 3] = Math.round(Math.min(rgba[i + 3], 155));
        }
      }
    }
  }

  const bounds = findAlphaBounds(rgba, w, h, 18);

  if (spec.mode === 'wheel') {
    // Extract tight bounding box then fit centered into an exact square transparent canvas
    const cropped = await sharp(Buffer.from(rgba), { raw: { width: w, height: h, channels: 4 } })
      .extract(bounds)
      .resize(spec.size - 4, spec.size - 4, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .extend({
        top: 2,
        bottom: 2,
        left: 2,
        right: 2,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png({ compressionLevel: 9 })
      .toBuffer();
    await fs.promises.writeFile(outPath, cropped);
    console.log(`  [wheel] ${spec.src} -> ${spec.out} (${spec.size}x${spec.size}, crop ${bounds.width}x${bounds.height})`);
    return { key: spec.key, url: `./assets/${spec.out}`, width: spec.size, height: spec.size };
  }

  const pad = spec.pad ?? 3;
  const extractBox = {
    left: Math.max(0, bounds.left - pad),
    top: Math.max(0, bounds.top - pad),
    width: Math.min(w - Math.max(0, bounds.left - pad), bounds.width + pad * 2),
    height: Math.min(h - Math.max(0, bounds.top - pad), bounds.height + pad * 2),
  };

  const outBuf = await sharp(Buffer.from(rgba), { raw: { width: w, height: h, channels: 4 } })
    .extract(extractBox)
    .resize(spec.maxW, spec.maxH, { fit: 'inside', withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toBuffer({ resolveWithObject: true });

  await fs.promises.writeFile(outPath, outBuf.data);
  console.log(`  [cutout] ${spec.src} -> ${spec.out} (${outBuf.info.width}x${outBuf.info.height})`);
  return {
    key: spec.key,
    url: `./assets/${spec.out}`,
    width: outBuf.info.width,
    height: outBuf.info.height,
  };
}

async function main() {
  console.log('Processing Hill Climb 07 assets...');
  ensureDir(PUBLIC_ASSETS);
  ensureDir(path.dirname(MANIFEST_PATH));

  const manifestEntries = {};
  let count = 0;

  for (const spec of ASSETS) {
    const info = await processOne(spec);
    if (info) {
      manifestEntries[info.key] = {
        url: info.url,
        width: info.width,
        height: info.height,
      };
      count++;
      continue;
    }
    // Include pre-generated procedural PNGs already present in public/assets/
    if (spec.mode === 'icon') {
      const iconPath = path.join(ROOT, 'public', 'icon-512.png');
      if (fs.existsSync(iconPath)) {
        manifestEntries[spec.key] = { url: './icon-512.png', width: 512, height: 512 };
        count++;
      }
      continue;
    }
    const existingOut = path.join(PUBLIC_ASSETS, spec.out);
    if (fs.existsSync(existingOut)) {
      const meta = await sharp(existingOut).metadata();
      manifestEntries[spec.key] = {
        url: `./assets/${spec.out}`,
        width: meta.width || 0,
        height: meta.height || 0,
      };
      count++;
    }
  }

  const lines = [
    '// Auto-generated by scripts/process-assets.mjs — do not edit manually.',
    'export interface AssetEntry {',
    '  url: string;',
    '  width: number;',
    '  height: number;',
    '}',
    '',
    'export const ASSETS_MANIFEST = {',
  ];

  for (const [k, v] of Object.entries(manifestEntries)) {
    lines.push(`  ${k}: { url: '${v.url}', width: ${v.width}, height: ${v.height} },`);
  }

  lines.push('} as const satisfies Record<string, AssetEntry>;');
  lines.push('');
  lines.push('export type AssetKey = keyof typeof ASSETS_MANIFEST;');
  lines.push('');

  await fs.promises.writeFile(MANIFEST_PATH, lines.join('\n'), 'utf8');
  console.log(`Done! Processed ${count} assets. Manifest written to src/game/assetsManifest.ts`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
