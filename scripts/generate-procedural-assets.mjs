import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const OUT_ASSETS = path.join(ROOT, 'public', 'assets');

function ensureDir(d) {
  fs.mkdirSync(d, { recursive: true });
}

// Deterministic hash & 2D seamless tileable value noise
function hash2(x, y, seed = 1337) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function tileNoise(u, v, freqX, freqY, seed) {
  const x = u * freqX;
  const y = v * freqY;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const sxf = xf * xf * (3 - 2 * xf);
  const syf = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % freqX) + freqX) % freqX;
  const x1 = (x0 + 1) % freqX;
  const y0 = ((yi % freqY) + freqY) % freqY;
  const y1 = (y0 + 1) % freqY;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  const top = a + (b - a) * sxf;
  const bot = c + (d - c) * sxf;
  return top + (bot - top) * syf;
}

function tileFbm(u, v, baseFx, baseFy, seed, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const f = 1 << o;
    sum += tileNoise(u, v, baseFx * f, baseFy * f, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRgb(c1, c2, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(lerp(c1[0], c2[0], k)),
    Math.round(lerp(c1[1], c2[1], k)),
    Math.round(lerp(c1[2], c2[2], k)),
  ];
}

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

/**
 * Generates seamless 512x512 angular faceted geological rock strata texture matching reference-style.jpg
 * (chunky fractured stone slabs via wrapped tileable Voronoi cells, directional sunlit bevels,
 * horizontal warm soil/ochre/slate bands, crisp ink crevices, subtle pebbles & organic grain).
 */
async function generateSeamlessGround(name, palette, seed) {
  const size = 512;
  const cols = 7;
  const rows = 8;
  // Generate wrapped cell centers (jittered brick layout = natural horizontal strata!)
  const cells = [];
  for (let gy = 0; gy < rows; gy++) {
    const rowShift = (gy % 2) * 0.5;
    for (let gx = 0; gx < cols; gx++) {
      const cx = (gx + rowShift + (hash2(gx, gy, seed + 1) - 0.5) * 0.55) / cols;
      const cy = (gy + 0.5 + (hash2(gx, gy, seed + 2) - 0.5) * 0.42) / rows;
      const shadeShift = (hash2(gx, gy, seed + 3) - 0.5) * 34;
      const layerPick = (gy / rows + hash2(gx, gy, seed + 4) * 0.14) % 1;
      cells.push({ x: (cx + 1) % 1, y: (cy + 1) % 1, shadeShift, layerPick });
    }
  }

  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Slight rocky wobble on cell distance (keeps chunks angular, not perfectly geometric)
      const wobX = (tileFbm(u, v, 8, 8, seed + 19, 2) - 0.5) * 0.018;
      const wobY = (tileFbm(u, v, 8, 8, seed + 37, 2) - 0.5) * 0.016;
      const su = u + wobX;
      const sv = v + wobY;

      let d1 = 999, d2 = 999;
      let best = cells[0];
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        let dx = Math.abs(su - c.x);
        let dy = Math.abs(sv - c.y);
        if (dx > 0.5) dx = 1 - dx;
        if (dy > 0.5) dy = 1 - dy;
        // Slightly stretched horizontally -> authentic geological rock slabs
        const dist = Math.hypot(dx * 0.88, dy * 1.18);
        if (dist < d1) {
          d2 = d1;
          d1 = dist;
          best = c;
        } else if (dist < d2) {
          d2 = dist;
        }
      }

      const edge = d2 - d1;
      const strata = best.layerPick;
      let col;
      if (strata < 0.34) col = lerpRgb(palette.soil, palette.ochre, strata / 0.34);
      else if (strata < 0.72) col = lerpRgb(palette.ochre, palette.slate, (strata - 0.34) / 0.38);
      else col = lerpRgb(palette.slate, palette.soil, (strata - 0.72) / 0.28);

      // Sunlit top facet inside each rock chunk
      let dyCenter = v - best.y;
      if (dyCenter > 0.5) dyCenter -= 1;
      if (dyCenter < -0.5) dyCenter += 1;
      const facetLight = Math.max(-22, Math.min(26, -dyCenter * 220));
      const grain = (tileNoise(u, v, 64, 64, seed + 77) - 0.5) * 16;
      const fine = tileFbm(u, v, 20, 20, seed + 91, 2);

      // Crisp dark ink crevice between stone slabs + highlight bevel on edge
      let mult = 1.0;
      let hi = 0;
      if (edge < 0.009) mult = 0.28 + (edge / 0.009) * 0.35;
      else if (edge < 0.017 && dyCenter < 0) hi = 18;
      if (fine > 0.76) hi += 10;

      const idx = (y * size + x) * 4;
      buf[idx] = clampByte((col[0] + best.shadeShift + facetLight + grain + hi) * mult);
      buf[idx + 1] = clampByte((col[1] + best.shadeShift * 0.92 + facetLight * 0.95 + grain + hi) * mult);
      buf[idx + 2] = clampByte((col[2] + best.shadeShift * 0.85 + facetLight * 0.88 + grain + hi) * mult);
      buf[idx + 3] = 255;
    }
  }
  const out = path.join(OUT_ASSETS, 'biomes', `${name}-ground.png`);
  ensureDir(path.dirname(out));
  await sharp(buf, { raw: { width: size, height: size, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(out);
  console.log(`  [biome-ground] ${name}-ground.png (512x512 angular strata)`);
}

/**
 * Generates wide 1600x720 seamless horizontally-looping illustrated parallax panorama via SVG -> sharp PNG.
 */
function wavePath(w, h, baseY, amp, k1, k2, seed, closeBottom = true) {
  const pts = [];
  const step = 16;
  for (let x = 0; x <= w; x += step) {
    const a = (x / w) * Math.PI * 2;
    const y =
      baseY -
      Math.sin(a * k1 + seed) * amp * 0.52 -
      Math.cos(a * k2 + seed * 1.7) * amp * 0.34 -
      Math.abs(Math.sin(a * (k1 + 2) + seed * 0.6)) * amp * 0.42;
    pts.push(`${x},${y.toFixed(1)}`);
  }
  if (closeBottom) {
    return `M 0,${h} L ${pts.join(' L ')} L ${w},${h} Z`;
  }
  return `M ${pts.join(' L ')}`;
}

/**
 * Multi-tier illustrated pine/fir tree line with sunlit right edges for rich atmospheric depth.
 */
function pineTreeLine(w, baseY, amp, k1, seed, color, hiColor, step = 16) {
  const els = [];
  for (let x = 0; x < w; x += step) {
    const a = (x / w) * Math.PI * 2;
    const gy = baseY - Math.sin(a * k1 + seed) * amp * 0.5 - Math.cos(a * (k1 + 2) + seed) * amp * 0.35;
    const th = 28 + ((hash2(x, Math.round(seed * 10), 42) * 34) | 0);
    const tw = 11 + ((hash2(x + 7, Math.round(seed * 10), 99) * 6) | 0);
    // 3 layered boughs
    for (let tier = 0; tier < 3; tier++) {
      const f = tier / 3;
      const topY = gy - th * (1 - f * 0.32);
      const botY = gy - th * (0.45 - f * 0.25) + 12;
      const bw = tw * (0.58 + f * 0.44);
      els.push(`<polygon points="${x},${topY.toFixed(1)} ${(x - bw).toFixed(1)},${botY.toFixed(1)} ${(x + bw).toFixed(1)},${botY.toFixed(1)}" fill="${color}" />`);
      if (hiColor) {
        els.push(`<polygon points="${x},${topY.toFixed(1)} ${x},${botY.toFixed(1)} ${(x + bw).toFixed(1)},${botY.toFixed(1)}" fill="${hiColor}" opacity="0.28" />`);
      }
    }
  }
  return els.join('');
}

/**
 * Organic seamless ridgeline silhouette builder (natural multi-harmonic mountain ranges, NOT pointy pyramids!).
 */
function ridgePath(w, h, baseY, amp, harmonics, seed, jagged = 0) {
  const pts = [];
  const step = 10;
  for (let x = 0; x <= w; x += step) {
    const a = (x / w) * Math.PI * 2;
    let dy = 0;
    for (const [freq, weight, phase] of harmonics) {
      dy += Math.sin(a * freq + seed + phase) * amp * weight;
    }
    if (jagged > 0) {
      // Subtle high-frequency natural alpine rock crags (still seamlessly loops!)
      dy += Math.abs(Math.sin(a * 11 + seed * 1.9)) * jagged * 0.55;
      dy -= Math.sin(a * 19 + seed * 0.7) * jagged * 0.25;
    }
    pts.push([x, baseY - dy]);
  }
  const d = `M 0,${h} L ${pts.map(([x, y]) => `${x},${y.toFixed(1)}`).join(' L ')} L ${w},${h} Z`;
  return { d, pts };
}

/**
 * Generates atmospheric, organic, seamless horizontally-looping 1600x720 panoramas
 * inspired by Alto's Odyssey × Firewatch × Hill Climb Racing 2.
 */
async function generateBiomeBg(name, cfg) {
  const w = 1600;
  const h = 720;

  // Soft wispy layered clouds
  const clouds = [];
  for (let i = 0; i < 6; i++) {
    const cx = (i * 270 + 80) % w;
    const cy = 92 + (i % 3) * 44;
    const rx = 115 + (i % 2) * 58;
    const ry = 16 + (i % 3) * 6;
    for (const dx of [0, -w, w]) {
      if (cx + dx + rx > -100 && cx + dx - rx < w + 100) {
        clouds.push(`<ellipse cx="${cx + dx}" cy="${cy + 6}" rx="${rx * 0.92}" ry="${ry * 0.7}" fill="${cfg.cloud}" opacity="0.34" />`);
        clouds.push(`<ellipse cx="${cx + dx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${cfg.cloudHi}" opacity="0.46" />`);
        clouds.push(`<ellipse cx="${cx + dx - 38}" cy="${cy - 8}" rx="${rx * 0.52}" ry="${ry * 0.75}" fill="${cfg.cloudHi}" opacity="0.54" />`);
      }
    }
  }

  let skyExtras = '';
  if (cfg.stars) {
    skyExtras += Array.from({ length: 110 }, (_, i) => {
      const sx = Math.floor(hash2(i, 1, 777) * w);
      const sy = Math.floor(hash2(i, 2, 777) * 350);
      const sr = (i % 7 === 0 ? 2.1 : i % 3 === 0 ? 1.4 : 0.9).toFixed(1);
      return `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="#edf4ff" opacity="${(0.35 + hash2(i, 3, 777) * 0.55).toFixed(2)}" />`;
    }).join('');
    skyExtras += `<circle cx="1220" cy="138" r="115" fill="url(#sunGlow)" />`;
    skyExtras += `<circle cx="1220" cy="138" r="40" fill="#e6f0ff" />`;
    skyExtras += `<circle cx="1236" cy="128" r="35" fill="${cfg.skyTop}" />`;
  } else if (cfg.aurora) {
    skyExtras += `<path d="M -80,175 Q 320,85 720,165 T 1680,155" fill="none" stroke="#2ef5be" stroke-width="58" opacity="0.18" filter="url(#cloudBlur)" />`;
    skyExtras += `<path d="M -80,210 Q 440,265 920,150 T 1680,210" fill="none" stroke="#5cb8ff" stroke-width="40" opacity="0.20" filter="url(#cloudBlur)" />`;
    skyExtras += `<circle cx="1280" cy="160" r="240" fill="url(#sunGlow)" />`;
  } else {
    skyExtras += `<circle cx="1280" cy="175" r="340" fill="url(#sunGlow)" />`;
    skyExtras += `<circle cx="1280" cy="175" r="44" fill="${cfg.sun}" opacity="0.58" />`;
    skyExtras += `<polygon points="1280,175 620,720 820,720" fill="${cfg.beam}" opacity="0.08" />`;
    skyExtras += `<polygon points="1280,175 940,720 1120,720" fill="${cfg.beam}" opacity="0.07" />`;
  }

  // Far mountain range (natural broad alpine ridge)
  const farR = ridgePath(
    w, h,
    cfg.ocean ? 428 : 370,
    cfg.ocean ? 26 : 86,
    [[2, 0.45, 0.2], [3, 0.34, 1.4], [5, 0.22, 0.8], [7, 0.12, 2.3]],
    cfg.seed || 1.1,
    cfg.ocean ? 4 : cfg.canyon ? 2 : 16
  );

  // Subtle sunlit snow ridge band hugging far peaks (Alpine & Glacier)
  let snowBand = '';
  if (cfg.snow && !cfg.ocean) {
    const capPts = farR.pts.map(([x, y]) => `${x},${(y + 24 + Math.sin((x / w) * Math.PI * 16) * 8).toFixed(1)}`).join(' L ');
    const topPts = farR.pts.map(([x, y]) => `${x},${y.toFixed(1)}`).join(' L ');
    snowBand = `<path d="M ${topPts} L ${farR.pts.slice().reverse().map(([x, y]) => `${x},${(y + 38 + Math.sin((x / w) * Math.PI * 14) * 14).toFixed(1)}`).join(' L ')} Z" fill="#fff7ec" opacity="0.72" />`;
    void capPts;
  }

  // Broad canyon mesa terraces with sloped talus skirts (authentic desert silhouette!)
  let canyonMid = '';
  if (cfg.canyon) {
    const terracePts = [];
    for (let x = 0; x <= w; x += 10) {
      const a = (x / w) * Math.PI * 2;
      // Smoothly clamp top peaks to create natural flat-topped mesas!
      const raw = Math.sin(a * 2 + 0.5) * 95 + Math.cos(a * 4 + 1.1) * 58 + Math.sin(a * 7 + 0.2) * 20;
      const clamped = Math.max(-55, Math.min(72, raw));
      terracePts.push(`${x},${(420 - clamped).toFixed(1)}`);
    }
    canyonMid = `<path d="M 0,${h} L ${terracePts.join(' L ')} L ${w},${h} Z" fill="${cfg.farPeakHi}" />` +
      `<rect x="0" y="388" width="${w}" height="10" fill="#d97b4c" opacity="0.22" />` +
      `<rect x="0" y="424" width="${w}" height="12" fill="#6d2a18" opacity="0.24" />`;
  }

  // Natural volcanic smoke plume + glowing crater rim baked onto broad volcano ridge
  let volcanoGlow = '';
  if (cfg.lava) {
    // Broad organic caldera dip around x=1120 and x=420
    volcanoGlow = `
      <ellipse cx="420" cy="308" rx="95" ry="26" fill="#ff5a1a" opacity="0.34" filter="url(#cloudBlur)"/>
      <ellipse cx="1140" cy="296" rx="115" ry="30" fill="#ff6a1a" opacity="0.42" filter="url(#cloudBlur)"/>
      <path d="M 1105,310 Q 1085,220 1165,155 T 1260,80" fill="none" stroke="#2d191a" stroke-width="58" opacity="0.32" filter="url(#cloudBlur)"/>
      <path d="M 400,322 Q 360,245 430,190" fill="none" stroke="#2a1617" stroke-width="44" opacity="0.28" filter="url(#cloudBlur)"/>
    ` + Array.from({ length: 34 }, (_, i) => {
      const ex = Math.floor(hash2(i, 12, 909) * w);
      const ey = 120 + Math.floor(hash2(i, 13, 909) * 350);
      return `<circle cx="${ex}" cy="${ey}" r="${(1.2 + (i % 3) * 0.8).toFixed(1)}" fill="${i % 2 === 0 ? '#ffb347' : '#ff5722'}" opacity="0.65"/>`;
    }).join('');
  }

  // Ocean, gentle waves, sailboats & lighthouse on a coastal grassy headland
  let ocean = '';
  if (cfg.ocean) {
    ocean = `<rect x="0" y="428" width="${w}" height="292" fill="url(#oceanGrad)" />` +
      Array.from({ length: 52 }, (_, i) => {
        const lx = Math.floor(hash2(i, 9, 31) * w);
        const ly = 440 + (i % 13) * 9;
        const lw = 24 + (i % 4) * 24;
        return `<rect x="${lx}" y="${ly}" width="${lw}" height="2.2" rx="1" fill="#e0f7ff" opacity="0.32" />`;
      }).join('') +
      `<g transform="translate(460,454)"><polygon points="-14,0 14,0 10,6 -10,6" fill="#fff"/><polygon points="0,-2 0,-26 14,-4" fill="#fefefe"/><polygon points="-2,-2 -2,-18 -11,-4" fill="#e0f2fe"/></g>` +
      `<g transform="translate(1190,468)"><polygon points="-10,0 10,0 7,5 -7,5" fill="#7c2d12"/><polygon points="0,-2 0,-20 11,-3" fill="#fff7ed"/></g>`;
  }

  // Mid & foreground organic hills
  const midR = ridgePath(
    w, h,
    cfg.ocean ? 545 : 462,
    cfg.ocean ? 32 : 66,
    [[3, 0.48, 0.9], [5, 0.28, 2.0], [7, 0.14, 0.5]],
    (cfg.seed || 1.1) + 2.1,
    cfg.ocean ? 0 : 6
  );
  const foreHill = ridgePath(
    w, h,
    555,
    46,
    [[4, 0.5, 1.5], [6, 0.3, 0.4]],
    (cfg.seed || 1.1) + 4.3,
    0
  );
  const nearHill = ridgePath(
    w, h,
    628,
    38,
    [[3, 0.55, 0.6], [5, 0.32, 1.9]],
    (cfg.seed || 1.1) + 6.4,
    0
  );

  // Lighthouse on grassy headland (Coast)
  let lighthouse = '';
  if (cfg.ocean) {
    lighthouse = `<g transform="translate(860,516)"><polygon points="-9,18 -6,-32 6,-32 9,18" fill="#f8fafc" stroke="#334155" stroke-width="1.4"/><rect x="-7" y="-12" width="14" height="10" fill="#dc2626"/><rect x="-7" y="-36" width="14" height="6" fill="#1e293b"/><polygon points="-9,-36 0,-46 9,-36" fill="#dc2626"/><circle cx="0" cy="-33" r="3.5" fill="#fef08a"/></g>`;
  }

  // Cozy lit chalets nestled on hillsides
  let chalets = '';
  if (cfg.chalets) {
    for (const cx of [310, 845, 1390]) {
      const cy = 532 + (cx % 14);
      chalets += `
        <g transform="translate(${cx},${cy})">
          <rect x="-15" y="-11" width="30" height="16" fill="${cfg.stars ? '#1c2330' : '#6e4d33'}" stroke="#241910" stroke-width="1.2"/>
          <polygon points="-20,-10 0,-24 20,-10" fill="${cfg.stars ? '#101622' : '#4a3222'}" stroke="#1e140c" stroke-width="1.2"/>
          <rect x="-6" y="-6" width="5" height="5" fill="#ffd978"/>
          <rect x="2" y="-6" width="5" height="5" fill="#ffd978"/>
        </g>`;
    }
  }

  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <filter id="cloudBlur" x="-15%" y="-30%" width="130%" height="160%">
        <feGaussianBlur stdDeviation="8" />
      </filter>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${cfg.skyTop}"/>
        <stop offset="55%" stop-color="${cfg.skyMid}"/>
        <stop offset="100%" stop-color="${cfg.skyBot}"/>
      </linearGradient>
      <linearGradient id="mistFar" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${cfg.skyBot}" stop-opacity="0"/>
        <stop offset="100%" stop-color="${cfg.skyBot}" stop-opacity="0.46"/>
      </linearGradient>
      <linearGradient id="mistMid" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${cfg.skyBot}" stop-opacity="0"/>
        <stop offset="100%" stop-color="${cfg.skyBot}" stop-opacity="0.26"/>
      </linearGradient>
      <radialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${cfg.sun}" stop-opacity="0.9"/>
        <stop offset="42%" stop-color="${cfg.sun}" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="${cfg.sun}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="oceanGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#38a6dc"/>
        <stop offset="100%" stop-color="#175c8e"/>
      </linearGradient>
    </defs>
    <rect width="${w}" height="${h}" fill="url(#sky)"/>
    ${skyExtras}
    <g filter="url(#cloudBlur)">${clouds.join('')}</g>
    ${volcanoGlow}
    <path d="${farR.d}" fill="${cfg.farPeak}"/>
    ${snowBand}
    <rect x="0" y="290" width="${w}" height="190" fill="url(#mistFar)" />
    ${canyonMid}
    ${ocean}
    <path d="${midR.d}" fill="${cfg.midPeak}"/>
    ${lighthouse}
    <rect x="0" y="420" width="${w}" height="150" fill="url(#mistMid)" />
    ${cfg.pines ? pineTreeLine(w, 540, 48, 3, 2.2, cfg.pineFar, cfg.pineHi, 22) : ''}
    <path d="${foreHill.d}" fill="${cfg.hillFar}"/>
    ${chalets}
    ${cfg.pines ? pineTreeLine(w, 606, 40, 4, 4.1, cfg.pineNear, cfg.pineHi, 18) : ''}
    <path d="${nearHill.d}" fill="${cfg.hillNear}"/>
  </svg>`;

  const out = path.join(OUT_ASSETS, 'biomes', `${name}-bg.png`);
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
  console.log(`  [biome-bg] ${name}-bg.png (1600x720 organic Alto/Firewatch)`);
}

/**
 * Generates crisp metallic circular wheels (BBS gold mesh & Sport5 satin-black twin-spoke)
 * with transparent open gaps between spokes so real brake discs & calipers show behind!
 */
async function generateWheels() {
  // 1. BBS multi-spoke honeycomb gold + polished silver lip + semi-slick tire
  const bbsSpokes = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const x1 = 128 + Math.cos(a) * 28;
    const y1 = 128 + Math.sin(a) * 28;
    const x2 = 128 + Math.cos(a + 0.21) * 78;
    const y2 = 128 + Math.sin(a + 0.21) * 78;
    const x3 = 128 + Math.cos(a - 0.21) * 78;
    const y3 = 128 + Math.sin(a - 0.21) * 78;
    bbsSpokes.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#c99622" stroke-width="4.4" stroke-linecap="round"/>`);
    bbsSpokes.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x3.toFixed(1)}" y2="${y3.toFixed(1)}" stroke="#f3cd63" stroke-width="3.2" stroke-linecap="round"/>`);
  }
  const bbsSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <defs>
      <mask id="tireCutBbs">
        <rect width="256" height="256" fill="white"/>
        <circle cx="128" cy="128" r="80" fill="black"/>
      </mask>
      <radialGradient id="goldGrad" cx="40%" cy="35%" r="65%">
        <stop offset="0%" stop-color="#ffe07c"/>
        <stop offset="55%" stop-color="#cf9b26"/>
        <stop offset="100%" stop-color="#8b6211"/>
      </radialGradient>
      <radialGradient id="lipGrad" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="55%" stop-color="#cbd5e1"/>
        <stop offset="100%" stop-color="#64748b"/>
      </radialGradient>
    </defs>
    <!-- Semi-slick tire ring -->
    <g mask="url(#tireCutBbs)">
      <circle cx="128" cy="128" r="122" fill="#23262b" stroke="#0f1114" stroke-width="4"/>
      <circle cx="128" cy="128" r="113" fill="none" stroke="#363b42" stroke-width="6"/>
      <circle cx="128" cy="128" r="102" fill="none" stroke="#181b1f" stroke-width="4"/>
      <circle cx="128" cy="128" r="95" fill="none" stroke="url(#lipGrad)" stroke-width="18"/>
      <circle cx="128" cy="128" r="82" fill="none" stroke="#475569" stroke-width="3"/>
    </g>
    <!-- Outer gold barrel ring -->
    <circle cx="128" cy="128" r="78" fill="none" stroke="url(#goldGrad)" stroke-width="6"/>
    <!-- Mesh spokes (open transparent gaps between them!) -->
    ${bbsSpokes.join('')}
    <!-- Center hub -->
    <circle cx="128" cy="128" r="29" fill="url(#goldGrad)" stroke="#3e2c06" stroke-width="2.5"/>
    <circle cx="128" cy="128" r="14" fill="#1e2228" stroke="#facc15" stroke-width="2"/>
    <text x="128" y="132" text-anchor="middle" fill="#fde047" font-size="9" font-weight="900" font-family="Trebuchet MS,sans-serif">BBS</text>
  </svg>`;
  await sharp(Buffer.from(bbsSvg)).png({ compressionLevel: 9 }).toFile(path.join(OUT_ASSETS, 'wheels', 'wheel-bbs.png'));
  console.log('  [wheel] wheel-bbs.png (256x256)');

  // 2. Sport 5 twin-spoke satin-black ultra-open alloy wheel
  const s5Spokes = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    for (const off of [-0.11, 0.11]) {
      const ang = a + off;
      const x1 = 128 + Math.cos(ang * 1) * 24;
      const y1 = 128 + Math.sin(ang * 1) * 24;
      const x2 = 128 + Math.cos(ang + (off > 0 ? 0.05 : -0.05)) * 84;
      const y2 = 128 + Math.sin(ang + (off > 0 ? 0.05 : -0.05)) * 84;
      s5Spokes.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#0e1116" stroke-width="11" stroke-linecap="round"/>`);
      s5Spokes.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#353b45" stroke-width="6.5" stroke-linecap="round"/>`);
      s5Spokes.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#6b7280" stroke-width="1.6" stroke-linecap="round"/>`);
    }
  }
  const s5Svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <defs>
      <mask id="tireCutS5">
        <rect width="256" height="256" fill="white"/>
        <circle cx="128" cy="128" r="82" fill="black"/>
      </mask>
    </defs>
    <g mask="url(#tireCutS5)">
      <circle cx="128" cy="128" r="122" fill="#22252a" stroke="#0d0f12" stroke-width="4"/>
      <circle cx="128" cy="128" r="113" fill="none" stroke="#343940" stroke-width="5"/>
      <circle cx="128" cy="128" r="95" fill="none" stroke="#181b20" stroke-width="18"/>
      <circle cx="128" cy="128" r="86" fill="none" stroke="#525863" stroke-width="3.5"/>
    </g>
    ${s5Spokes.join('')}
    <circle cx="128" cy="128" r="27" fill="#1e2228" stroke="#0a0c10" stroke-width="3"/>
    <circle cx="128" cy="128" r="12" fill="#323842" stroke="#dc2626" stroke-width="1.8"/>
    ${[0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      return `<circle cx="${(128 + Math.cos(a) * 19).toFixed(1)}" cy="${(128 + Math.sin(a) * 19).toFixed(1)}" r="3.2" fill="#9ca3af" stroke="#111" stroke-width="1"/>`;
    }).join('')}
  </svg>`;
  await sharp(Buffer.from(s5Svg)).png({ compressionLevel: 9 }).toFile(path.join(OUT_ASSETS, 'wheels', 'wheel-sport5.png'));
  console.log('  [wheel] wheel-sport5.png (256x256)');
}

/**
 * Generates crisp carbon-fiber tuning spoilers (Lip, TT RS, GT3).
 */
async function generateSpoilers() {
  ensureDir(path.join(OUT_ASSETS, 'spoilers'));
  const lipSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="220" height="80" viewBox="0 0 220 80">
    <path d="M 14 58 Q 95 28 206 46 L 198 62 Q 96 48 22 68 Z" fill="#272b33" stroke="#0c0e12" stroke-width="3.5"/>
    <path d="M 24 54 Q 95 34 196 48" fill="none" stroke="#64748b" stroke-width="3"/>
  </svg>`;
  await sharp(Buffer.from(lipSvg)).png().toFile(path.join(OUT_ASSETS, 'spoilers', 'spoiler-lip.png'));

  const ttrsSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="260" height="140" viewBox="0 0 260 140">
    <!-- Twin sculpted aluminum legs -->
    <polygon points="75,126 95,58 118,58 104,126" fill="#2c313a" stroke="#101216" stroke-width="3"/>
    <polygon points="154,126 168,58 188,58 180,126" fill="#2c313a" stroke="#101216" stroke-width="3"/>
    <!-- Curved wing blade -->
    <path d="M 14 56 Q 115 28 242 42 Q 248 52 238 64 Q 120 52 22 72 Q 10 66 14 56 Z" fill="#b8c0c8" stroke="#17191e" stroke-width="4"/>
    <path d="M 26 55 Q 118 35 230 46" fill="none" stroke="#f8fafc" stroke-width="3.5" opacity="0.8"/>
    <!-- Side endplates -->
    <polygon points="10,48 36,42 30,82 8,78" fill="#1e2228" stroke="#0a0c10" stroke-width="3"/>
  </svg>`;
  await sharp(Buffer.from(ttrsSvg)).png().toFile(path.join(OUT_ASSETS, 'spoilers', 'spoiler-ttrs.png'));

  const gt3Svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="300" height="190" viewBox="0 0 300 190">
    <!-- Tall CNC aluminum swan-neck uprights -->
    <path d="M 102 182 L 112 62 L 132 54 L 122 182 Z" fill="#9aa3ad" stroke="#11151b" stroke-width="3.5"/>
    <path d="M 178 182 L 188 62 L 208 54 L 198 182 Z" fill="#9aa3ad" stroke="#11151b" stroke-width="3.5"/>
    <!-- Aggressive dual-element carbon airfoil -->
    <path d="M 18 46 Q 145 14 278 34 L 272 58 Q 146 42 22 68 Z" fill="#23272f" stroke="#090b0f" stroke-width="4"/>
    <path d="M 32 45 Q 145 20 264 38" fill="none" stroke="#64748b" stroke-width="3"/>
    <!-- Large racing endplate -->
    <polygon points="10,18 68,26 58,96 8,86" fill="#1b1f26" stroke="#0a0c10" stroke-width="3.5"/>
    <line x1="18" y1="30" x2="58" y2="36" stroke="#ef4444" stroke-width="4"/>
  </svg>`;
  await sharp(Buffer.from(gt3Svg)).png().toFile(path.join(OUT_ASSETS, 'spoilers', 'spoiler-gt3.png'));
  console.log('  [spoilers] lip, ttrs, gt3 generated');
}

/**
 * Generates illustrated coins (gold, silver, copper, ruby), red jerrycan, and loot crate.
 */
async function generateProps() {
  ensureDir(path.join(OUT_ASSETS, 'props'));
  const coinSvg = (hi, mid, lo, rim, glyph) => `
  <svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
    <defs>
      <radialGradient id="cg" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="${hi}"/>
        <stop offset="55%" stop-color="${mid}"/>
        <stop offset="100%" stop-color="${lo}"/>
      </radialGradient>
    </defs>
    <circle cx="64" cy="64" r="56" fill="url(#cg)" stroke="${rim}" stroke-width="6"/>
    <circle cx="64" cy="64" r="44" fill="none" stroke="${hi}" stroke-width="3.5" opacity="0.75"/>
    <text x="64" y="83" text-anchor="middle" fill="${hi}" stroke="${rim}" stroke-width="2.5" font-size="60" font-weight="900" font-family="Trebuchet MS,sans-serif">${glyph}</text>
    <ellipse cx="44" cy="36" rx="14" ry="7" transform="rotate(-32 44 36)" fill="#ffffff" opacity="0.45"/>
  </svg>`;

  await sharp(Buffer.from(coinSvg('#fff199', '#f5b81d', '#b87609', '#4f2f02', '★'))).png().toFile(path.join(OUT_ASSETS, 'props', 'coin-gold.png'));
  await sharp(Buffer.from(coinSvg('#f8fafc', '#b8c3d1', '#64748b', '#1e293b', '★'))).png().toFile(path.join(OUT_ASSETS, 'props', 'coin-silver.png'));
  await sharp(Buffer.from(coinSvg('#fed7aa', '#d97706', '#92400e', '#431407', '★'))).png().toFile(path.join(OUT_ASSETS, 'props', 'coin-copper.png'));
  await sharp(Buffer.from(coinSvg('#fecdd3', '#f43f5e', '#9f1239', '#4c0519', '◆'))).png().toFile(path.join(OUT_ASSETS, 'props', 'coin-ruby.png'));

  const fuelSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="144" height="176" viewBox="0 0 144 176">
    <!-- Black spout -->
    <polygon points="24,42 46,16 62,28 40,52" fill="#1e2024" stroke="#090a0c" stroke-width="4"/>
    <!-- Red jerrycan body -->
    <rect x="18" y="42" width="108" height="122" rx="16" fill="#dc2626" stroke="#360909" stroke-width="5"/>
    <!-- Handle cutout illusion -->
    <rect x="70" y="54" width="38" height="16" rx="6" fill="#6b1010" stroke="#360909" stroke-width="3"/>
    <!-- Embossed X cross -->
    <line x1="38" y1="84" x2="106" y2="146" stroke="#991b1b" stroke-width="9" stroke-linecap="round"/>
    <line x1="106" y1="84" x2="38" y2="146" stroke="#991b1b" stroke-width="9" stroke-linecap="round"/>
    <line x1="40" y1="82" x2="104" y2="142" stroke="#ef4444" stroke-width="3.5" stroke-linecap="round"/>
    <line x1="104" y1="82" x2="40" y2="142" stroke="#ef4444" stroke-width="3.5" stroke-linecap="round"/>
    <!-- Specular shine -->
    <rect x="28" y="54" width="10" height="92" rx="5" fill="#fca5a5" opacity="0.45"/>
  </svg>`;
  await sharp(Buffer.from(fuelSvg)).png().toFile(path.join(OUT_ASSETS, 'props', 'fuel-can.png'));

  const crateSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
    <rect x="14" y="14" width="132" height="132" rx="16" fill="#b4692b" stroke="#2c1707" stroke-width="6"/>
    <rect x="28" y="28" width="104" height="104" rx="8" fill="#d98c3e" stroke="#4d290c" stroke-width="4"/>
    <line x1="28" y1="28" x2="132" y2="132" stroke="#6c3911" stroke-width="5"/>
    <line x1="132" y1="28" x2="28" y2="132" stroke="#6c3911" stroke-width="5"/>
    <circle cx="80" cy="80" r="34" fill="#232a36" stroke="#facc15" stroke-width="5"/>
    <text x="80" y="96" text-anchor="middle" fill="#fde047" font-size="48" font-weight="900">⚙</text>
  </svg>`;
  await sharp(Buffer.from(crateSvg)).png().toFile(path.join(OUT_ASSETS, 'props', 'loot-crate.png'));
  console.log('  [props] coins (4), fuel-can, loot-crate generated');
}

/**
 * Generates gorgeous PWA icons compositing the REAL tt-body.png + wheel-stock.png
 * over the golden Alpine Pass sunset!
 */
async function generatePwaIcons() {
  const bgBuf = await sharp(path.join(OUT_ASSETS, 'biomes', 'alpine-bg.png'))
    .extract({ left: 460, top: 0, width: 720, height: 720 })
    .resize(512, 512)
    .toBuffer();

  const bodyBuf = await sharp(path.join(OUT_ASSETS, 'car', 'tt-body.png'))
    .resize(450, null)
    .toBuffer({ resolveWithObject: true });

  const wheelBuf = await sharp(path.join(OUT_ASSETS, 'wheels', 'wheel-stock.png'))
    .resize(72, 72)
    .toBuffer();

  const carTop = 266;
  const carLeft = 31;
  const rearWheelX = carLeft + Math.round(bodyBuf.info.width * 0.1823) - 36;
  const frontWheelX = carLeft + Math.round(bodyBuf.info.width * 0.7969) - 36;
  const wheelY = carTop + Math.round(bodyBuf.info.height * 0.885) - 36;

  const badgeSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <rect x="0" y="388" width="512" height="124" fill="#3a3d42"/>
    <line x1="0" y1="436" x2="512" y2="436" stroke="#e8e4da" stroke-width="6" stroke-dasharray="34,26"/>
    <!-- Dark wheel arch backing discs behind spokes -->
    <circle cx="${rearWheelX + 36}" cy="${wheelY + 36}" r="36" fill="#15181d"/>
    <circle cx="${frontWheelX + 36}" cy="${wheelY + 36}" r="36" fill="#15181d"/>
    <text x="256" y="106" text-anchor="middle" fill="#fff" stroke="#24180d" stroke-width="10" paint-order="stroke" font-size="68" font-weight="900" font-family="Trebuchet MS,sans-serif">TT CLIMB</text>
    <text x="256" y="164" text-anchor="middle" fill="#ffd84d" stroke="#24180d" stroke-width="8" paint-order="stroke" font-size="48" font-weight="900" font-family="Trebuchet MS,sans-serif">07 • 8J</text>
  </svg>`;

  const icon512 = await sharp(bgBuf)
    .composite([
      { input: Buffer.from(badgeSvg), top: 0, left: 0 },
      { input: wheelBuf, left: rearWheelX, top: wheelY },
      { input: wheelBuf, left: frontWheelX, top: wheelY },
      { input: bodyBuf.data, left: carLeft, top: carTop },
    ])
    .png({ compressionLevel: 9 })
    .toBuffer();

  await fs.promises.writeFile(path.join(ROOT, 'public', 'icon-512.png'), icon512);
  await sharp(icon512).resize(180, 180).png().toFile(path.join(ROOT, 'public', 'apple-touch-icon.png'));
  console.log('  [icon] public/icon-512.png & public/apple-touch-icon.png generated');
}

async function main() {
  console.log('Generating missing high-craft procedural PNG assets...');
  await generateWheels();
  await generateSpoilers();
  await generateProps();

  // Seamless geological strata grounds for all 4 biomes
  await generateSeamlessGround('alpine', { soil: [112, 74, 42], ochre: [148, 106, 62], slate: [78, 76, 72] }, 101);
  await generateSeamlessGround('coast', { soil: [164, 152, 128], ochre: [130, 124, 110], slate: [78, 84, 92] }, 202);
  await generateSeamlessGround('canyon', { soil: [176, 86, 44], ochre: [146, 62, 32], slate: [96, 42, 26] }, 303);
  await generateSeamlessGround('night', { soil: [46, 52, 64], ochre: [36, 42, 54], slate: [24, 28, 36] }, 404);

  // Seamless looping rich illustrated panoramas for all 7 biomes
  await generateBiomeBg('alpine', {
    skyTop: '#c49664', skyMid: '#ebc284', skyBot: '#fce3ae',
    sun: '#fff2be', beam: '#ffe29c', cloud: '#e6c39c', cloudHi: '#fff7e5',
    farPeak: '#887f7c', farPeakHi: '#bfb2a8', midPeak: '#68796b', hillFar: '#4f6942', hillNear: '#334828',
    pineFar: '#3e5732', pineNear: '#273a1e', pineHi: '#7da157',
    snow: true, pines: true, chalets: true,
  });
  await generateBiomeBg('coast', {
    skyTop: '#2474bd', skyMid: '#6fc0ef', skyBot: '#d6f1ff',
    sun: '#fff8d6', beam: '#ffffff', cloud: '#b7daf2', cloudHi: '#ffffff',
    farPeak: '#6c95b5', farPeakHi: '#9ec4e0', midPeak: '#5789ad', hillFar: '#629648', hillNear: '#3f6c30',
    ocean: true, pines: false,
  });
  await generateBiomeBg('canyon', {
    skyTop: '#9c3f22', skyMid: '#da7038', skyBot: '#f9bf78',
    sun: '#ffdf92', beam: '#ffc478', cloud: '#d48d5e', cloudHi: '#ffe0b8',
    farPeak: '#8c3d28', farPeakHi: '#c4623c', midPeak: '#7a311e', hillFar: '#8e4020', hillNear: '#5c2412',
    canyon: true,
  });
  await generateBiomeBg('night', {
    skyTop: '#091020', skyMid: '#13203d', skyBot: '#21365c',
    sun: '#b7d4ff', beam: '#8fb8f5', cloud: '#1d2d4a', cloudHi: '#2f456e',
    farPeak: '#142038', farPeakHi: '#2a3d60', midPeak: '#101a2e', hillFar: '#122220', hillNear: '#0b1514',
    pineFar: '#11221e', pineNear: '#091412', pineHi: '#3d637d',
    stars: true, pines: true, chalets: true,
  });
  await generateBiomeBg('forest', {
    skyTop: '#3e7a6d', skyMid: '#82b89f', skyBot: '#d6ebd2',
    sun: '#f4ffd6', beam: '#ffffff', cloud: '#adc9be', cloudHi: '#f4fff8',
    farPeak: '#40695d', farPeakHi: '#6b9a8a', midPeak: '#2c5246', hillFar: '#224936', hillNear: '#153122',
    pineFar: '#1b3e2d', pineNear: '#10271b', pineHi: '#6aa876',
    pines: true,
  });
  await generateBiomeBg('volcano', {
    skyTop: '#1f0b0e', skyMid: '#681f15', skyBot: '#db4f1a',
    sun: '#ff9633', beam: '#ff6a1a', cloud: '#4a1b18', cloudHi: '#b54a24',
    farPeak: '#291516', farPeakHi: '#5c281c', midPeak: '#211011', hillFar: '#3d150e', hillNear: '#1a0a08',
    lava: true,
  });
  await generateBiomeBg('glacier', {
    skyTop: '#123254', skyMid: '#4183ad', skyBot: '#c7ecff',
    sun: '#e6f9ff', beam: '#a6f4df', cloud: '#9ccbe8', cloudHi: '#ffffff',
    farPeak: '#5b94b8', farPeakHi: '#b2e1fa', midPeak: '#4a81a6', hillFar: '#7abde0', hillNear: '#4d92b8',
    snow: true, aurora: true,
  });

  await generatePwaIcons();
  console.log('Done generating procedural PNG assets!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
