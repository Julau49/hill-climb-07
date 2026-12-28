import path from 'node:path';
import sharp from 'sharp';

/**
 * Generates an EXACT pixel-accurate diagnostic preview sheet AND computes a clean
 * edge-aware paint-only mask for public/assets/car/tt-body.png by flood-filling
 * contiguous painted silver panels using ink-line boundaries!
 */
const ROOT = process.cwd();
const BODY_PATH = path.join(ROOT, 'public', 'assets', 'car', 'tt-body.png');
const OUT_MASK = path.join(ROOT, 'public', 'assets', 'car', 'tt-body-mask.png');
const OUT_PREVIEW = path.join(ROOT, 'raw-assets', 'car', 'mask-preview-blue.png');

async function main() {
  const { data, info } = await sharp(BODY_PATH).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const total = w * h;

  // Compute luminance & saturation arrays
  const lum = new Float32Array(total);
  const sat = new Float32Array(total);
  const alpha = new Uint8Array(total);

  for (let p = 0; p < total; p++) {
    const i = p * 4;
    const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
    alpha[p] = a;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    lum[p] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    sat[p] = max > 0 ? (max - min) / max : 0;
  }

  // Dark ink outline / deep cavity barrier stops flood-fill RIGHT at the crisp panel seams!
  // On tt-body.png (960x285), every light lens, grille, diffuser, window, and fuel cap is bounded by crisp dark ink!
  const isBarrier = (p) => {
    if (alpha[p] < 40) return true;
    const ny = Math.floor(p / w) / h;
    // Allow darker painted shadow on lower side sill & bumper underside (still stops at pure ink outline!)
    const lumCut = ny > 0.84 ? 0.18 : 0.30;
    if (lum[p] < lumCut) return true;
    if (sat[p] > 0.18) return true;
    return false;
  };

  // Flood-fill STRICTLY from verified painted silver metal seed points on the body!
  // Seeds (x, y) in normalized 0..1 coordinates on the 960x285 tt-body.png:
  const bodySeeds = [
    // Rear upper quarter panel (above taillight & around fuel cap)
    [0.145, 0.33],
    [0.26, 0.34],
    [0.16, 0.44],
    [0.26, 0.48],
    // Rear bumper (above lower black diffuser, below taillight)
    [0.055, 0.62],
    [0.075, 0.72],
    [0.025, 0.66],
    // Rear lower side behind rear arch
    [0.068, 0.80],
    // Door upper & lower panels (and mirror cap + door handle!)
    [0.44, 0.40],
    [0.48, 0.56],
    [0.52, 0.74],
    [0.40, 0.86],
    [0.58, 0.90],
    [0.60, 0.42], // mirror cap? Wait: check visually on preview!
    // Front fender & hood
    [0.74, 0.40],
    [0.76, 0.52],
    [0.84, 0.40],
    [0.70, 0.62],
    [0.68, 0.80],
    // Front bumper above/below/around headlight (outside dark headlight & fog grille!)
    [0.915, 0.43],
    [0.91, 0.67],
    [0.925, 0.76],
    [0.905, 0.88],
    [0.935, 0.93],
    [0.96, 0.64],
    // Lower side rocker sill between wheel arches
    [0.36, 0.92],
    [0.55, 0.94],
    // A-pillar silver edge? Skip windshield zone explicitly!
  ];

  const mask = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qh = 0, qt = 0;

  for (const [xn, yn] of bodySeeds) {
    const sx = Math.min(w - 1, Math.max(0, Math.round(xn * w)));
    const sy = Math.min(h - 1, Math.max(0, Math.round(yn * h)));
    const sp = sy * w + sx;
    if (!visited[sp] && !isBarrier(sp)) {
      visited[sp] = 1;
      mask[sp] = 255;
      queue[qt++] = sp;
    }
  }

  while (qh < qt) {
    const p = queue[qh++];
    const x = p % w;
    const y = (p - x) / w;

    // Never flood into:
    //  - upper cabin / roll hoops / windshield glass (y < 0.275, x in 0.28..0.72)
    //  - exact headlight lens inner strip
    const nbs = [
      x > 0 ? p - 1 : -1,
      x < w - 1 ? p + 1 : -1,
      y > 0 ? p - w : -1,
      y < h - 1 ? p + w : -1,
    ];
    for (const np of nbs) {
      if (np < 0 || visited[np]) continue;
      const nx = (np % w) / w;
      const ny = Math.floor(np / w) / h;
      // Guard upper windshield & roll hoops only
      if (ny < 0.29 && nx > 0.29 && nx < 0.72) continue;
      if (isBarrier(np)) continue;
      visited[np] = 1;
      mask[np] = 255;
      queue[qt++] = np;
    }
  }

  // Dilate mask by 1px onto anti-aliased light neutral edge pixels touching body paint
  // (keeps transition razor sharp without bleeding onto red taillight or black ink!)
  const dilated = new Uint8Array(mask);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (mask[p] > 0) continue;
      if (alpha[p] < 40 || sat[p] > 0.16 || lum[p] < 0.22) continue;
      const ny = y / h, nx = x / w;
      if (ny < 0.29 && nx > 0.29 && nx < 0.72) continue;
      let touches = 0;
      if (mask[p - 1] === 255) touches++;
      if (mask[p + 1] === 255) touches++;
      if (mask[p - w] === 255) touches++;
      if (mask[p + w] === 255) touches++;
      if (touches >= 1) {
        dilated[p] = touches >= 2 ? 220 : 140;
      }
    }
  }

  // Punch out the EXACT round aluminum fuel cap (tight fit inside its circular ink seam!)
  for (let y = 0; y < h; y++) {
    const yn = y / h;
    for (let x = 0; x < w; x++) {
      const xn = x / w;
      const dx = (xn - 0.201) * (w / h);
      const dy = yn - 0.354;
      if (dx * dx + dy * dy < 0.00205) {
        dilated[y * w + x] = 0;
      }
    }
  }

  // Save grayscale mask PNG (alpha channel = mask value, single compact file!)
  const maskRgba = Buffer.alloc(total * 4);
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    const v = dilated[p];
    maskRgba[i] = v;
    maskRgba[i + 1] = v;
    maskRgba[i + 2] = v;
    maskRgba[i + 3] = 255;
  }
  await sharp(maskRgba, { raw: { width: w, height: h, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(OUT_MASK);

  // Also save a Bleu Sprint visual proof image so we can inspect EVERY single pixel right now!
  const preview = Buffer.from(data);
  const [tr, tg, tb] = [30, 108, 212];
  for (let p = 0; p < total; p++) {
    const m = dilated[p] / 255;
    if (m <= 0) continue;
    const i = p * 4;
    const l = lum[p];
    const shade = Math.min(1.38, Math.pow(l / 0.72, 0.92));
    const spec = l > 0.84 ? (l - 0.84) * 2.2 : 0;
    const nr = Math.min(255, Math.round(tr * shade + spec * (255 - tr)));
    const ng = Math.min(255, Math.round(tg * shade + spec * (255 - tg)));
    const nb = Math.min(255, Math.round(tb * shade + spec * (255 - tb)));
    preview[i] = Math.round(preview[i] + (nr - preview[i]) * m);
    preview[i + 1] = Math.round(preview[i + 1] + (ng - preview[i + 1]) * m);
    preview[i + 2] = Math.round(preview[i + 2] + (nb - preview[i + 2]) * m);
  }
  await sharp(preview, { raw: { width: w, height: h, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(OUT_PREVIEW);

  console.log(`Generated ${OUT_MASK} and ${OUT_PREVIEW} (${w}x${h})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
