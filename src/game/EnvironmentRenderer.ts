import type { BiomeSpec } from './catalog';
import type { LoadedAssets } from './CarRenderer';
import type { Collectible, RoadsideProp, TerrainFeature, TerrainGenerator } from './TerrainGenerator';
import type { SceneryZone } from './types';

export interface Particle {
  x: number; // world meters (Y-up)
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
}

export class EnvironmentRenderer {
  public particles: Particle[] = [];
  private groundPatternCache = new Map<string, CanvasPattern | null>();
  private rainDrops: { x: number; y: number; len: number; speed: number }[] = [];

  constructor() {
    for (let i = 0; i < 95; i++) {
      this.rainDrops.push({
        x: Math.random(),
        y: Math.random(),
        len: 14 + Math.random() * 18,
        speed: 0.9 + Math.random() * 0.55,
      });
    }
  }

  public clearCaches(): void {
    this.groundPatternCache.clear();
  }

  public resetParticles(): void {
    this.particles = [];
  }

  public spawnDustBurst(x: number, y: number, color: string, count = 4, speedX = -2): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 220) this.particles.shift();
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.4,
        y: y + Math.random() * 0.15,
        vx: speedX * (0.4 + Math.random() * 0.8) + (Math.random() - 0.5) * 2.2,
        vy: 0.8 + Math.random() * 2.6,
        size: 0.12 + Math.random() * 0.24,
        color,
        alpha: 0.78,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.35,
        gravity: 2.2,
      });
    }
  }

  public spawnGravel(x: number, y: number, speedX: number, count = 3): void {
    const colors = ['#4b3f35', '#2e2925', '#736555', '#928068'];
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 220) this.particles.shift();
      this.particles.push({
        x,
        y: y + 0.08,
        vx: -speedX * (0.25 + Math.random() * 0.35) + (Math.random() - 0.5) * 2.5,
        vy: 1.5 + Math.random() * 3.8,
        size: 0.05 + Math.random() * 0.06,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 0.95,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.3,
        gravity: 11.5,
      });
    }
  }

  public spawnSparks(x: number, y: number, count = 8): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 220) this.particles.shift();
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 9,
        vy: 2 + Math.random() * 5,
        size: 0.05 + Math.random() * 0.05,
        color: Math.random() < 0.5 ? '#ffe57f' : '#ff9100',
        alpha: 1,
        life: 0,
        maxLife: 0.25 + Math.random() * 0.2,
        gravity: 9.8,
      });
    }
  }

  public spawnPickupBurst(x: number, y: number, color: string, count = 10): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 2.2 + Math.random() * 3.4;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd + 1.5,
        size: 0.08 + Math.random() * 0.09,
        color,
        alpha: 1,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.2,
        gravity: 5.5,
      });
    }
  }

  public updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  /** Renders 5-layer atmospheric parallax backdrop with smooth crossfade between evolving scenery zones. */
  public drawBackground(
    ctx: CanvasRenderingContext2D,
    assets: LoadedAssets,
    biome: BiomeSpec,
    width: number,
    height: number,
    camX: number,
    camY: number,
    time: number,
    zoneA?: SceneryZone,
    zoneB?: SceneryZone,
    blend = 0
  ): void {
    const drawSingleZone = (bgKey: string, skyTop: string, skyBot: string, isNight: boolean, alpha: number) => {
      if (alpha <= 0.005) return;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, skyTop);
      sky.addColorStop(1, skyBot);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      const bgImg = assets.images[bgKey];
      if (bgImg && bgImg.naturalWidth > 0) {
        const drawH = height * 0.92;
        const drawW = drawH * (bgImg.naturalWidth / bgImg.naturalHeight);
        const scrollX = ((camX * 4.5) % drawW + drawW) % drawW;
        const offsetY = Math.max(-22, Math.min(20, camY * 0.65));
        for (let x = -scrollX - drawW; x < width + drawW; x += drawW) {
          ctx.drawImage(bgImg, x, offsetY, drawW + 1, drawH);
        }
      } else {
        this.drawProceduralParallax(ctx, biome, width, height, camX, camY, time);
      }

      if (!isNight) {
        ctx.globalCompositeOperation = 'screen';
        const beamX = width * 0.84;
        const beamGrad = ctx.createRadialGradient(beamX, height * 0.14, 10, beamX, height * 0.14, width * 0.65);
        beamGrad.addColorStop(0, 'rgba(255,232,175,0.28)');
        beamGrad.addColorStop(0.5, 'rgba(255,212,135,0.10)');
        beamGrad.addColorStop(1, 'rgba(255,200,120,0)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.restore();
    };

    if (zoneA) {
      drawSingleZone(zoneA.bgAsset, zoneA.skyTop, zoneA.skyBottom, Boolean(zoneA.isNight), 1);
      if (zoneB && blend > 0.01) {
        drawSingleZone(zoneB.bgAsset, zoneB.skyTop, zoneB.skyBottom, Boolean(zoneB.isNight), blend);
      }
    } else {
      drawSingleZone(biome.bgAsset, biome.skyTop, biome.skyBottom, Boolean(biome.isNight), 1);
    }

    const nightActive = Boolean(zoneB && blend > 0.5 ? zoneB.isNight : zoneA ? zoneA.isNight : biome.isNight);
    if (nightActive) {
      ctx.save();
      ctx.fillStyle = 'rgba(220,235,255,0.75)';
      for (let i = 0; i < 38; i++) {
        const sx = ((i * 197 + 40 - camX * 1.2) % width + width) % width;
        const sy = (i * 73) % (height * 0.42);
        const twinkle = 0.45 + Math.sin(time * 2.2 + i) * 0.35;
        ctx.globalAlpha = twinkle;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 3 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawProceduralParallax(
    ctx: CanvasRenderingContext2D,
    biome: BiomeSpec,
    w: number,
    h: number,
    camX: number,
    camY: number,
    time: number
  ): void {
    const vShift = Math.max(-40, Math.min(40, camY * 1.3));

    // Distant warm sun disk (day biomes)
    if (!biome.isNight) {
      const sunX = w * 0.82;
      const sunY = h * 0.24 + vShift * 0.2;
      const sg = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, w * 0.32);
      sg.addColorStop(0, 'rgba(255, 250, 220, 0.95)');
      sg.addColorStop(0.18, 'rgba(255, 222, 145, 0.55)');
      sg.addColorStop(1, 'rgba(255, 200, 120, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h);
    }

    // Soft clouds
    ctx.save();
    ctx.fillStyle = biome.isNight ? 'rgba(42,58,86,0.35)' : biome.id === 'canyon' ? 'rgba(255,212,168,0.45)' : 'rgba(255,244,224,0.52)';
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 310 - camX * 2.2 - time * 3) % (w + 420) + (w + 420)) % (w + 420) - 210;
      const cy = h * (0.12 + (i % 3) * 0.085) + vShift * 0.15;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 92 + (i % 2) * 35, 22 + (i % 3) * 6, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 42, cy - 10, 56, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Layer 2: Distant mountains / mesas / ocean horizon
    const palette =
      biome.id === 'coast'
        ? ['#77a3c4', '#4e83a8', '#3c6e47']
        : biome.id === 'canyon'
          ? ['#b85b3f', '#92402b', '#6f2e1f']
          : biome.isNight
            ? ['#1a2740', '#162134', '#121d26']
            : ['#b89d8b', '#7b8a7d', '#4c6541'];

    const drawRange = (baseY: number, amp: number, freq: number, speed: number, color: string, snowCaps = false) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      const peaks: { x: number; y: number }[] = [];
      for (let x = 0; x <= w + 24; x += 24) {
        const wx = x + camX * speed;
        const n =
          Math.sin(wx * freq) * amp +
          Math.sin(wx * freq * 2.13 + 1.4) * amp * 0.42 +
          Math.cos(wx * freq * 0.57 + 0.7) * amp * 0.35;
        const y = baseY + vShift * (speed / 28) - Math.abs(n);
        ctx.lineTo(x, y);
        peaks.push({ x, y });
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      if (snowCaps && biome.id === 'alpine') {
        ctx.fillStyle = 'rgba(255, 246, 232, 0.72)';
        for (let i = 2; i < peaks.length - 2; i++) {
          if (peaks[i].y < peaks[i - 1].y && peaks[i].y < peaks[i + 1].y && peaks[i].y < baseY - amp * 0.55) {
            ctx.beginPath();
            ctx.moveTo(peaks[i].x, peaks[i].y);
            ctx.lineTo(peaks[i].x - 36, peaks[i].y + 44);
            ctx.lineTo(peaks[i].x - 10, peaks[i].y + 34);
            ctx.lineTo(peaks[i].x + 12, peaks[i].y + 46);
            ctx.lineTo(peaks[i].x + 38, peaks[i].y + 42);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    };

    drawRange(h * 0.62, 115, 0.0042, 6, palette[0], true);

    // Ocean shimmer for Coast biome
    if (biome.id === 'coast') {
      const seaY = h * 0.63 + vShift * 0.3;
      const og = ctx.createLinearGradient(0, seaY, 0, h * 0.78);
      og.addColorStop(0, '#2a84b8');
      og.addColorStop(1, '#195a88');
      ctx.fillStyle = og;
      ctx.fillRect(0, seaY, w, h - seaY);
    }

    drawRange(h * 0.72, 72, 0.0058, 12, palette[1], false);
    drawRange(h * 0.84, 52, 0.0075, 22, palette[2], false);
  }

  /**
   * Draws terrain geological strata fill, 2.5D asphalt road ribbon, dashed center line,
   * overhanging turf edge, hanging roots, grass tufts/flowers, and roadside props.
   */
  public drawTerrainAndProps(
    ctx: CanvasRenderingContext2D,
    assets: LoadedAssets,
    biome: BiomeSpec,
    terrain: TerrainGenerator,
    width: number,
    height: number,
    recordDistance: number,
    ppm: number,
    worldToScreen: (wx: number, wy: number) => { x: number; y: number }
  ): void {
    const pts = terrain.points;
    if (pts.length < 2) return;

    // 1. Collect roadside props behind road edge (fences, guardrails, milestones, warning signs)
    for (const prop of terrain.props) {
      const sp = worldToScreen(prop.x, prop.y);
      if (sp.x < -140 || sp.x > width + 140) continue;
      this.drawRoadsideProp(ctx, prop, sp.x, sp.y, ppm, biome);
    }

    // Personal record checkered flag!
    if (recordDistance > 25) {
      const fy = terrain.getHeightAt(recordDistance);
      const fp = worldToScreen(recordDistance, fy);
      if (fp.x > -80 && fp.x < width + 80) {
        this.drawRecordFlag(ctx, fp.x, fp.y, ppm, recordDistance);
      }
    }

    // 2. Subsoil geological strata polygon
    ctx.save();
    ctx.beginPath();
    let started = false;
    let firstX = 0;
    let lastX = 0;
    for (let i = 0; i < pts.length; i++) {
      const sp = worldToScreen(pts[i].x, pts[i].y);
      if (sp.x < -120) continue;
      if (!started) {
        firstX = sp.x;
        ctx.moveTo(sp.x, sp.y + 4);
        started = true;
      } else {
        ctx.lineTo(sp.x, sp.y + 4);
      }
      lastX = sp.x;
      if (sp.x > width + 120) break;
    }
    if (started) {
      ctx.lineTo(lastX, height + 120);
      ctx.lineTo(firstX, height + 120);
      ctx.closePath();

      const pattern = this.getGroundPattern(ctx, assets, biome);
      if (pattern) {
        // Lock texture coordinates AND scale strictly to world space so ground NEVER slides or swims!
        const origin = worldToScreen(0, 0);
        const tileWorldMeters = 6.2; // 1 seamless tile = 6.2 real meters in the world
        const img = assets.images[biome.groundAsset];
        const imgW = img && img.naturalWidth ? img.naturalWidth : 512;
        const worldScale = (tileWorldMeters * ppm) / imgW;
        if (typeof pattern.setTransform === 'function' && typeof DOMMatrix !== 'undefined') {
          const mat = new DOMMatrix()
            .translate(origin.x, origin.y)
            .scale(worldScale, worldScale);
          pattern.setTransform(mat);
          ctx.fillStyle = pattern;
          ctx.fill();
        } else {
          ctx.save();
          ctx.translate(origin.x, origin.y);
          ctx.scale(worldScale, worldScale);
          ctx.fillStyle = pattern;
          ctx.fill();
          ctx.restore();
        }
      } else {
        this.fillProceduralStrata(ctx, biome, height);
      }

      // Dark cliff underside shadow just below the road ribbon
      ctx.strokeStyle = biome.dirtEdge;
      ctx.lineWidth = Math.max(18, ppm * 0.48);
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();

    // 3. Build screen-space polyline for road ribbon
    const roadPts: { x: number; y: number }[] = [];
    for (let i = 0; i < pts.length; i++) {
      const sp = worldToScreen(pts[i].x, pts[i].y);
      if (sp.x < -160) continue;
      roadPts.push(sp);
      if (sp.x > width + 160) break;
    }
    if (roadPts.length < 2) return;

    // 3a. Dark asphalt side slab (gives tactile 2.5D thickness like reference-style.jpg)
    const ribbonThick = Math.max(12, ppm * 0.34);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(roadPts[0].x, roadPts[0].y + ribbonThick * 0.55);
    for (let i = 1; i < roadPts.length; i++) {
      ctx.lineTo(roadPts[i].x, roadPts[i].y + ribbonThick * 0.55);
    }
    ctx.strokeStyle = biome.roadSide;
    ctx.lineWidth = ribbonThick;
    ctx.stroke();

    // 3b. Main asphalt surface
    ctx.beginPath();
    ctx.moveTo(roadPts[0].x, roadPts[0].y + 2);
    for (let i = 1; i < roadPts.length; i++) {
      ctx.lineTo(roadPts[i].x, roadPts[i].y + 2);
    }
    ctx.strokeStyle = biome.roadTop;
    ctx.lineWidth = Math.max(9, ribbonThick * 0.72);
    ctx.stroke();

    // 3c. World-space locked white center dashes (ZERO jitter, ZERO strobing when advancing!)
    ctx.strokeStyle = biome.roadLine;
    ctx.lineWidth = Math.max(2, ppm * 0.055);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    const dashLen = 1.65; // meters painted
    const dashPeriod = 3.6; // meters painted + gap
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      if (p1.x < -10) continue;
      const sp0 = worldToScreen(p0.x, p0.y);
      const sp1 = worldToScreen(p1.x, p1.y);
      if (sp1.x < -40) continue;
      if (sp0.x > width + 40) break;

      const phase0 = ((p0.x % dashPeriod) + dashPeriod) % dashPeriod;
      if (phase0 < dashLen) {
        const segLen = Math.max(0.001, p1.x - p0.x);
        const endFrac = Math.min(1, (dashLen - phase0) / segLen);
        const ex = sp0.x + (sp1.x - sp0.x) * endFrac;
        const ey = sp0.y + (sp1.y - sp0.y) * endFrac;
        ctx.moveTo(sp0.x, sp0.y + 2);
        ctx.lineTo(ex, ey + 2);
      } else if (phase0 + (p1.x - p0.x) > dashPeriod) {
        const segLen = Math.max(0.001, p1.x - p0.x);
        const startFrac = (dashPeriod - phase0) / segLen;
        const sx = sp0.x + (sp1.x - sp0.x) * startFrac;
        const sy = sp0.y + (sp1.y - sp0.y) * startFrac;
        ctx.moveTo(sx, sy + 2);
        ctx.lineTo(sp1.x, sp1.y + 2);
      }
    }
    ctx.stroke();

    // 3d. Front grassy/earthy lip edge along road bottom
    ctx.beginPath();
    ctx.moveTo(roadPts[0].x, roadPts[0].y + ribbonThick * 0.92);
    for (let i = 1; i < roadPts.length; i++) {
      ctx.lineTo(roadPts[i].x, roadPts[i].y + ribbonThick * 0.92);
    }
    ctx.strokeStyle = biome.turfShade;
    ctx.lineWidth = Math.max(5, ppm * 0.16);
    ctx.stroke();
    ctx.strokeStyle = biome.turfTop;
    ctx.lineWidth = Math.max(3, ppm * 0.09);
    ctx.stroke();
    ctx.restore();

    // 4. Grass tufts, tiny flowers & overhanging roots
    ctx.save();
    for (let i = 0; i < terrain.grassTufts.length; i++) {
      const g = terrain.grassTufts[i];
      const sp = worldToScreen(g.x, g.y);
      if (sp.x < -30 || sp.x > width + 30) continue;

      const baseY = sp.y + ribbonThick * 0.88;
      ctx.save();
      ctx.translate(sp.x, baseY);
      ctx.rotate(-g.angle);
      const s = g.scale * Math.max(0.65, ppm / 42);

      // Tiny blades
      ctx.strokeStyle = biome.turfTop;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4 * s, 0);
      ctx.lineTo(-7 * s, -7 * s);
      ctx.moveTo(0, 0);
      ctx.lineTo(1 * s, -9 * s);
      ctx.moveTo(4 * s, 0);
      ctx.lineTo(8 * s, -6 * s);
      ctx.stroke();

      // Wildflower dot
      if (g.hasFlower) {
        ctx.fillStyle = g.flowerColor;
        ctx.beginPath();
        ctx.arc(0, -8 * s, 2.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }

      // World-locked hanging root (never flickers when pruning behind camera!)
      if (Math.abs(Math.floor(g.x * 1.3)) % 5 === 0 && biome.id !== 'night') {
        ctx.strokeStyle = 'rgba(72, 46, 26, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, 3);
        ctx.quadraticCurveTo(6 * s, 14 * s, -2 * s, 28 * s);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();

    // 5. Wooden kicker ramps + physical obstacle visuals ON TOP of asphalt ribbon so they pop clearly!
    for (const feat of terrain.features) {
      if (feat.kind === 'ramp') {
        const p0 = worldToScreen(feat.xStart, feat.yStart);
        const p1 = worldToScreen(feat.xEnd, feat.yEnd);
        if (p1.x < -80 || p0.x > width + 80) continue;
        this.drawRampFeature(ctx, feat, p0, p1, ppm);
        continue;
      }
      const midX = (feat.xStart + feat.xEnd) * 0.5;
      const baseSp = worldToScreen(midX, (feat.yStart + feat.yEnd) * 0.5);
      const peakSp = worldToScreen(midX, feat.peakY);
      if (baseSp.x < -120 || baseSp.x > width + 120) continue;
      this.drawObstacleFeature(ctx, feat, baseSp, peakSp, ppm, biome);
    }
  }

  private drawRampFeature(
    ctx: CanvasRenderingContext2D,
    _feat: TerrainFeature,
    p0: { x: number; y: number },
    p1: { x: number; y: number },
    ppm: number
  ): void {
    ctx.save();
    // Wooden deck plank overlay right on the launch ramp
    ctx.strokeStyle = '#9b642c';
    ctx.lineWidth = Math.max(10, ppm * 0.28);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y + 4);
    ctx.lineTo(p1.x, p1.y + 4);
    ctx.stroke();

    // Cross-beam wood support posts near launch lip
    ctx.strokeStyle = '#5c3818';
    ctx.lineWidth = Math.max(4, ppm * 0.14);
    ctx.beginPath();
    ctx.moveTo(p1.x - 10, p1.y + 8);
    ctx.lineTo(p1.x - 10, p1.y + ppm * 1.9);
    const midX = (p0.x + p1.x) * 0.5;
    const midY = (p0.y + p1.y) * 0.5;
    ctx.moveTo(midX, midY + 8);
    ctx.lineTo(midX, midY + ppm * 1.2);
    ctx.stroke();

    // Yellow/black hazard chevron stripe at ramp launch tip
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = Math.max(5, ppm * 0.14);
    ctx.beginPath();
    ctx.moveTo(p1.x - ppm * 0.9, p1.y + ((p0.y - p1.y) / Math.max(1, p1.x - p0.x)) * ppm * 0.9 + 2);
    ctx.lineTo(p1.x, p1.y + 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawObstacleFeature(
    ctx: CanvasRenderingContext2D,
    feat: TerrainFeature,
    baseSp: { x: number; y: number },
    peakSp: { x: number; y: number },
    ppm: number,
    biome: BiomeSpec
  ): void {
    const halfW = ((feat.xEnd - feat.xStart) * ppm) * 0.48;
    const h = Math.max(12, Math.abs(baseSp.y - peakSp.y) + ppm * 0.18);
    ctx.save();
    if (feat.kind === 'boulder') {
      // Angular rock boulder matching strata palette
      ctx.fillStyle = biome.id === 'canyon' ? '#8c4427' : biome.isNight ? '#3a4252' : '#7a756f';
      ctx.strokeStyle = '#1f1b18';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(baseSp.x - halfW, baseSp.y + 10);
      ctx.lineTo(baseSp.x - halfW * 0.65, peakSp.y + h * 0.18);
      ctx.lineTo(baseSp.x - halfW * 0.1, peakSp.y + 2);
      ctx.lineTo(baseSp.x + halfW * 0.58, peakSp.y + h * 0.25);
      ctx.lineTo(baseSp.x + halfW, baseSp.y + 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Sunlit rock facet highlight
      ctx.fillStyle = 'rgba(255,244,216,0.22)';
      ctx.beginPath();
      ctx.moveTo(baseSp.x - halfW * 0.1, peakSp.y + 2);
      ctx.lineTo(baseSp.x + halfW * 0.58, peakSp.y + h * 0.25);
      ctx.lineTo(baseSp.x + halfW * 0.1, peakSp.y + h * 0.55);
      ctx.closePath();
      ctx.fill();
    } else {
      // Stacked timber logs speed-bump obstacle
      const r = Math.max(7, ppm * 0.24);
      const drawLog = (lx: number, ly: number) => {
        ctx.fillStyle = '#734824';
        ctx.strokeStyle = '#241508';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(lx, ly, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#c49664';
        ctx.beginPath();
        ctx.arc(lx, ly, r * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6c4220';
        ctx.beginPath();
        ctx.arc(lx, ly, r * 0.2, 0, Math.PI * 2);
        ctx.fill();
      };
      drawLog(baseSp.x - r * 0.9, baseSp.y - r * 0.1);
      drawLog(baseSp.x + r * 0.9, baseSp.y - r * 0.1);
      drawLog(baseSp.x, peakSp.y + r * 0.65);
    }
    ctx.restore();
  }

  private getGroundPattern(
    ctx: CanvasRenderingContext2D,
    assets: LoadedAssets,
    biome: BiomeSpec
  ): CanvasPattern | null {
    const img = assets.images[biome.groundAsset];
    if (!img || !img.naturalWidth) return null;
    if (!this.groundPatternCache.has(biome.groundAsset)) {
      this.groundPatternCache.set(biome.groundAsset, ctx.createPattern(img, 'repeat'));
    }
    return this.groundPatternCache.get(biome.groundAsset) || null;
  }

  private fillProceduralStrata(ctx: CanvasRenderingContext2D, biome: BiomeSpec, height: number): void {
    const g = ctx.createLinearGradient(0, height * 0.45, 0, height);
    if (biome.id === 'canyon') {
      g.addColorStop(0, '#9c4a26');
      g.addColorStop(0.35, '#7c341a');
      g.addColorStop(0.7, '#5a2211');
      g.addColorStop(1, '#3b160b');
    } else if (biome.id === 'coast') {
      g.addColorStop(0, '#9c927d');
      g.addColorStop(0.35, '#756e62');
      g.addColorStop(0.7, '#4f4e4c');
      g.addColorStop(1, '#303338');
    } else if (biome.isNight) {
      g.addColorStop(0, '#2a303b');
      g.addColorStop(0.45, '#1d222c');
      g.addColorStop(1, '#0f131a');
    } else {
      // Alpine warm brown soil -> ochre rock -> dark slate rock
      g.addColorStop(0, '#6e4c2e');
      g.addColorStop(0.3, '#886541');
      g.addColorStop(0.65, '#4c4641');
      g.addColorStop(1, '#2b2928');
    }
    ctx.fillStyle = g;
    ctx.fill();
  }

  private drawRoadsideProp(
    ctx: CanvasRenderingContext2D,
    prop: RoadsideProp,
    x: number,
    y: number,
    ppm: number,
    biome: BiomeSpec
  ): void {
    const s = prop.scale * (ppm / 44);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-prop.angle);

    if (prop.kind === 'milestone') {
      // Rounded grey stone KM marker matching reference-style.jpg
      ctx.fillStyle = biome.isNight ? '#5f6775' : '#b7b3a8';
      ctx.strokeStyle = '#25221f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-16 * s, 4);
      ctx.lineTo(-14 * s, -28 * s);
      ctx.quadraticCurveTo(0, -40 * s, 14 * s, -28 * s);
      ctx.lineTo(16 * s, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = biome.isNight ? '#dde4ef' : '#24201c';
      ctx.font = `bold ${Math.max(8, Math.round(9 * s))}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('KM', 0, -18 * s);
      ctx.fillText((prop.label || '').replace('KM ', ''), 0, -7 * s);
    } else if (prop.kind === 'fence') {
      // Weathered wooden alpine rail fence
      ctx.fillStyle = '#6f4f32';
      ctx.strokeStyle = '#261a10';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-36 * s, -20 * s, 72 * s, 6 * s);
      ctx.strokeRect(-36 * s, -20 * s, 72 * s, 6 * s);
      ctx.fillRect(-30 * s, -30 * s, 7 * s, 32 * s);
      ctx.strokeRect(-30 * s, -30 * s, 7 * s, 32 * s);
      ctx.fillRect(23 * s, -30 * s, 7 * s, 32 * s);
      ctx.strokeRect(23 * s, -30 * s, 7 * s, 32 * s);
    } else if (prop.kind === 'guardrail') {
      // Metallic highway guardrail
      ctx.fillStyle = '#7f8791';
      ctx.strokeStyle = '#23272e';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-44 * s, -24 * s, 88 * s, 9 * s);
      ctx.strokeRect(-44 * s, -24 * s, 88 * s, 9 * s);
      ctx.fillStyle = '#4e555e';
      ctx.fillRect(-38 * s, -15 * s, 5 * s, 18 * s);
      ctx.fillRect(0, -15 * s, 5 * s, 18 * s);
      ctx.fillRect(34 * s, -15 * s, 5 * s, 18 * s);
    } else if (prop.kind === 'jumpSign' || prop.kind === 'steepSign') {
      // Yellow/red triangular road warning sign before ramps & steep climbs!
      ctx.fillStyle = '#525866';
      ctx.fillRect(-2.5 * s, -48 * s, 5 * s, 52 * s);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3.2 * s;
      ctx.beginPath();
      ctx.moveTo(0, -76 * s);
      ctx.lineTo(-20 * s, -44 * s);
      ctx.lineTo(20 * s, -44 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      if (prop.kind === 'jumpSign') {
        // Upward ramp arrow
        ctx.moveTo(-10 * s, -49 * s);
        ctx.lineTo(9 * s, -49 * s);
        ctx.lineTo(9 * s, -61 * s);
      } else {
        // Steep hill wedge
        ctx.moveTo(-11 * s, -48 * s);
        ctx.lineTo(10 * s, -48 * s);
        ctx.lineTo(10 * s, -63 * s);
      }
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawRecordFlag(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    ppm: number,
    dist: number
  ): void {
    const h = Math.max(70, ppm * 2.2);
    ctx.save();
    ctx.strokeStyle = '#201e1c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y + 4);
    ctx.lineTo(x, y - h);
    ctx.stroke();

    // Flag banner
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#1f1b18';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y - h, 56, 26, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1f1b18';
    ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
    ctx.fillText('RECORD', x + 7, y - h + 11);
    ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
    ctx.fillText(`${Math.floor(dist)} m`, x + 7, y - h + 22);
    ctx.restore();
  }

  /** Renders coins, jerrycans & rare mechanical loot crates with PNG sprites or crisp fallback. */
  public drawCollectibles(
    ctx: CanvasRenderingContext2D,
    assets: LoadedAssets,
    collectibles: Collectible[],
    width: number,
    ppm: number,
    time: number,
    worldToScreen: (wx: number, wy: number) => { x: number; y: number }
  ): void {
    for (const c of collectibles) {
      if (c.collected) continue;
      const sp = worldToScreen(c.x, c.y);
      if (sp.x < -60 || sp.x > width + 60) continue;

      const bob = Math.sin(time * 4.2 + c.bobPhase) * 4.5;
      const cx = sp.x;
      const cy = sp.y + bob;

      const assetKey =
        c.kind === 'gold' ? 'coinGold' :
        c.kind === 'silver' ? 'coinSilver' :
        c.kind === 'copper' ? 'coinCopper' :
        c.kind === 'ruby' ? 'coinRuby' :
        c.kind === 'fuel' ? 'fuelCan' :
        'lootCrate';

      const img = assets.images[assetKey];
      const baseSize = c.kind === 'fuel' ? ppm * 1.18 : c.kind === 'crate' ? ppm * 1.12 : ppm * 0.78;

      // Subtle glow halo for fuel/ruby/crate so they pop instantly at speed
      if (c.kind === 'fuel' || c.kind === 'ruby' || c.kind === 'crate') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const glowColor =
          c.kind === 'fuel' ? 'rgba(255, 70, 50, 0.34)' :
          c.kind === 'ruby' ? 'rgba(255, 45, 130, 0.42)' :
          'rgba(255, 196, 60, 0.38)';
        const gg = ctx.createRadialGradient(cx, cy, 2, cx, cy, baseSize * 0.9);
        gg.addColorStop(0, glowColor);
        gg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(cx, cy, baseSize * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (img && img.naturalWidth > 0) {
        const aspect = img.naturalHeight / img.naturalWidth;
        const w = aspect > 1 ? baseSize / aspect : baseSize;
        const h = w * aspect;
        ctx.drawImage(img, cx - w * 0.5, cy - h * 0.5, w, h);
      } else {
        this.drawFallbackCollectible(ctx, c, cx, cy, baseSize);
      }
    }
  }

  private drawFallbackCollectible(
    ctx: CanvasRenderingContext2D,
    c: Collectible,
    cx: number,
    cy: number,
    size: number
  ): void {
    const r = size * 0.46;
    ctx.save();
    if (c.kind === 'fuel') {
      ctx.fillStyle = '#e11d2a';
      ctx.strokeStyle = '#1f1b18';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(cx - r * 0.78, cy - r * 0.85, r * 1.56, r * 1.75, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#18181b';
      ctx.fillRect(cx - r * 0.65, cy - r * 1.12, r * 0.42, r * 0.3);
      ctx.strokeStyle = '#8b0d16';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.4, cy - r * 0.35);
      ctx.lineTo(cx + r * 0.4, cy + r * 0.45);
      ctx.moveTo(cx + r * 0.4, cy - r * 0.35);
      ctx.lineTo(cx - r * 0.4, cy + r * 0.45);
      ctx.stroke();
    } else if (c.kind === 'crate') {
      ctx.fillStyle = '#c27a34';
      ctx.strokeStyle = '#24180d';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(cx - r * 0.82, cy - r * 0.82, r * 1.64, r * 1.64, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.font = `bold ${Math.round(r * 0.9)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚙', cx, cy + 1);
    } else {
      const col =
        c.kind === 'gold' ? '#facc15' :
        c.kind === 'silver' ? '#e2e8f0' :
        c.kind === 'ruby' ? '#f43f5e' :
        '#d97706';
      ctx.fillStyle = col;
      ctx.strokeStyle = '#221c14';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(cx - r * 0.25, cy - r * 0.25, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  public drawParticles(
    ctx: CanvasRenderingContext2D,
    ppm: number,
    worldToScreen: (wx: number, wy: number) => { x: number; y: number }
  ): void {
    ctx.save();
    for (const p of this.particles) {
      const sp = worldToScreen(p.x, p.y);
      const frac = 1 - p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, p.alpha * frac);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, Math.max(1.5, p.size * ppm), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  public drawRainOverlay(ctx: CanvasRenderingContext2D, width: number, height: number, dt: number): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(185, 215, 255, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (const r of this.rainDrops) {
      r.x -= dt * 0.28 * r.speed;
      r.y += dt * 1.18 * r.speed;
      if (r.y > 1.05 || r.x < -0.05) {
        r.y = -0.05;
        r.x = Math.random() * 1.2;
      }
      const px = r.x * width;
      const py = r.y * height;
      ctx.moveTo(px, py);
      ctx.lineTo(px - r.len * 0.28, py + r.len);
    }
    ctx.stroke();
    ctx.restore();
  }
}
