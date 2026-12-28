import type { BiomeSpec } from './catalog';

export interface TerrainPoint {
  x: number; // world meters
  y: number; // world meters (up is negative in Canvas, POSITIVE in Planck.js? We'll use Y-UP in physics!)
}

export type CollectibleKind = 'copper' | 'silver' | 'gold' | 'ruby' | 'fuel' | 'crate';

export interface Collectible {
  id: number;
  kind: CollectibleKind;
  x: number; // world meters (Y-up)
  y: number;
  value: number;
  collected: boolean;
  bobPhase: number;
}

export type PropKind = 'milestone' | 'fence' | 'guardrail' | 'tree' | 'rock' | 'cactus' | 'bush';

export interface RoadsideProp {
  id: number;
  kind: PropKind;
  x: number;
  y: number;
  angle: number;
  scale: number;
  label?: string; // e.g. "KM 0.4"
}

export interface GrassTuft {
  x: number;
  y: number;
  angle: number;
  scale: number;
  hasFlower: boolean;
  flowerColor: string;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates smooth continuous rolling hills (Catmull-Rom / Cosine blended)
 * in physics world coordinates (meters, Y-UP: positive Y is higher elevation).
 */
export class TerrainGenerator {
  public points: TerrainPoint[] = [];
  public collectibles: Collectible[] = [];
  public props: RoadsideProp[] = [];
  public grassTufts: GrassTuft[] = [];

  private rng: () => number;
  private biome: BiomeSpec;
  private nextId = 1;
  private nextPropId = 1;
  private lastFuelX = 0;
  private nextFuelSpacing = 135;
  private lastCrateX = 0;
  private nextMilestoneX = 100;
  private segmentStep = 1.6; // meters per physics vertex (smooth rounded crests)
  private controlPoints: TerrainPoint[] = [];
  private generatedUpToX = -30;
  private nextControlX = -30;

  constructor(biome: BiomeSpec, seed = Date.now()) {
    this.biome = biome;
    this.rng = mulberry32(seed);
    this.init();
  }

  public reset(biome: BiomeSpec, seed = Date.now()): void {
    this.biome = biome;
    this.rng = mulberry32(seed);
    this.points = [];
    this.collectibles = [];
    this.props = [];
    this.grassTufts = [];
    this.nextId = 1;
    this.nextPropId = 1;
    this.lastFuelX = 0;
    this.nextFuelSpacing = 130 + this.rng() * 25;
    this.lastCrateX = 0;
    this.nextMilestoneX = 100;
    this.controlPoints = [];
    this.generatedUpToX = -30;
    this.nextControlX = -30;
    this.init();
  }

  private init(): void {
    // Flat gentle starting runway from -30m to +18m
    this.controlPoints.push({ x: -30, y: 4.5 });
    this.controlPoints.push({ x: -16, y: 0.5 });
    this.controlPoints.push({ x: -4, y: 0 });
    this.controlPoints.push({ x: 8, y: 0 });
    this.controlPoints.push({ x: 20, y: 0.5 });
    this.nextControlX = 20;
    this.extendTo(180);
  }

  private pushNextControlPoint(): void {
    const prev = this.controlPoints[this.controlPoints.length - 1];
    const dist = Math.max(0, prev.x);
    const diff = this.biome.difficultyBias;
    // Smooth difficulty ramp: 0 at start, ~1 at 900m, capped near 1.75
    const t = Math.min(1.75, (dist / 900) * diff + (diff - 1) * 0.28);

    // Wavelength gets slightly shorter and sharper as difficulty rises
    const dx = Math.max(9.5, 16.5 - t * 2.8 + (this.rng() - 0.35) * 6.5);
    const nx = prev.x + dx;

    // Gentle upward climb overall mixed with satisfying valleys & crests
    let amp = 1.6 + t * 2.4;
    if (dist < 60) amp = 1.3;
    const wave =
      Math.sin(nx * 0.055) * amp * 0.6 +
      (this.rng() - 0.44) * amp * 1.45;

    // Occasional fun jump crest or double-hump after 120m
    let ny = prev.y + wave;
    // Prevent extreme vertical cliffs or plunging down forever
    const maxDelta = dx * Math.min(0.46, 0.22 + t * 0.12);
    ny = prev.y + Math.max(-maxDelta, Math.min(maxDelta, ny - prev.y));
    // Soft floor bias so player keeps climbing slightly overall
    const targetSlope = Math.min(18, dist * 0.015);
    if (ny < targetSlope - 14) ny += 2.2;
    if (ny > targetSlope + 26) ny -= 2.4;

    this.controlPoints.push({ x: nx, y: ny });
    this.nextControlX = nx;
  }

  private catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      0.5 *
      (2 * p1 +
        (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
    );
  }

  /** Ensures terrain vertices exist up to targetX. Returns newly added points. */
  public extendTo(targetX: number): TerrainPoint[] {
    while (this.nextControlX < targetX + 45) {
      this.pushNextControlPoint();
    }

    const added: TerrainPoint[] = [];
    let ci = 1;

    while (this.generatedUpToX < targetX) {
      const x = this.generatedUpToX;
      while (ci < this.controlPoints.length - 3 && this.controlPoints[ci + 1].x < x) {
        ci++;
      }
      const p0 = this.controlPoints[Math.max(0, ci - 1)];
      const p1 = this.controlPoints[ci];
      const p2 = this.controlPoints[Math.min(this.controlPoints.length - 1, ci + 1)];
      const p3 = this.controlPoints[Math.min(this.controlPoints.length - 1, ci + 2)];

      const span = Math.max(0.001, p2.x - p1.x);
      const u = Math.max(0, Math.min(1, (x - p1.x) / span));
      const y = this.catmullRom(p0.y, p1.y, p2.y, p3.y, u);

      const pt: TerrainPoint = { x, y };
      this.points.push(pt);
      added.push(pt);

      // Populate micro grass tufts on every step
      if (this.points.length >= 2 && x > -15) {
        const prev = this.points[this.points.length - 2];
        const angle = Math.atan2(y - prev.y, x - prev.x);
        if (this.rng() < 0.72) {
          this.grassTufts.push({
            x,
            y,
            angle,
            scale: 0.7 + this.rng() * 0.75,
            hasFlower: this.rng() < 0.24 && this.biome.id !== 'canyon' && this.biome.id !== 'night',
            flowerColor: this.rng() < 0.5 ? '#ffe16b' : '#ffffff',
          });
        }
        this.maybeSpawnPropsAndCollectibles(x, y, angle);
      }

      this.generatedUpToX += this.segmentStep;
    }

    return added;
  }

  private maybeSpawnPropsAndCollectibles(x: number, y: number, angle: number): void {
    // Milestones every 100m
    if (x >= this.nextMilestoneX) {
      this.props.push({
        id: this.nextPropId++,
        kind: 'milestone',
        x,
        y,
        angle: angle * 0.35,
        scale: 1,
        label: `KM ${(this.nextMilestoneX / 1000).toFixed(1)}`,
      });
      this.nextMilestoneX += 100;
    } else if (x > 10 && this.rng() < 0.085) {
      // Wooden fence or metal guardrail sections along scenic edges
      const kind: PropKind = this.rng() < 0.58 ? 'fence' : 'guardrail';
      this.props.push({
        id: this.nextPropId++,
        kind,
        x,
        y,
        angle,
        scale: 0.9 + this.rng() * 0.25,
      });
    }

    // Calibrated fuel cans every ~130–160m (never missed!)
    if (x >= this.lastFuelX + this.nextFuelSpacing && x > 40) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'fuel',
        x,
        y: y + 1.15,
        value: 1,
        collected: false,
        bobPhase: this.rng() * Math.PI * 2,
      });
      this.lastFuelX = x;
      this.nextFuelSpacing = 128 + this.rng() * 28;
      return;
    }

    // Rare loot crate every ~260–340m
    if (x >= this.lastCrateX + 260 && x > 140 && this.rng() < 0.14) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'crate',
        x,
        y: y + 1.15,
        value: 1 + (this.rng() < 0.3 ? 1 : 0),
        collected: false,
        bobPhase: this.rng() * Math.PI * 2,
      });
      this.lastCrateX = x;
      return;
    }

    // Coin arcs spaced naturally
    if (x > 22 && Math.floor(x) % 24 === 0 && this.rng() < 0.65) {
      const count = 4 + Math.floor(this.rng() * 4); // 4..7 coins
      const roll = this.rng();
      const mult = this.biome.coinMultiplier;
      let kind: CollectibleKind = 'copper';
      let baseVal = 5;
      if (roll > 0.93 && x > 180) {
        kind = 'ruby';
        baseVal = 500;
      } else if (roll > 0.68) {
        kind = 'gold';
        baseVal = 100;
      } else if (roll > 0.34) {
        kind = 'silver';
        baseVal = 25;
      }
      const arcHeight = 0.8 + this.rng() * 1.4;
      for (let i = 0; i < count; i++) {
        const cx = x + i * 2.15;
        const frac = count > 1 ? i / (count - 1) : 0.5;
        const arch = Math.sin(frac * Math.PI) * arcHeight;
        const cy = this.getHeightAt(cx) + 1.05 + arch;
        // Avoid overlapping a fuel can
        if (Math.abs(cx - this.lastFuelX) < 3.5) continue;
        this.collectibles.push({
          id: this.nextId++,
          kind,
          x: cx,
          y: cy,
          value: Math.round(baseVal * mult),
          collected: false,
          bobPhase: i * 0.45,
        });
      }
    }
  }

  /** Fast terrain height lookup (Y-up world meters). */
  public getHeightAt(x: number): number {
    const pts = this.points;
    if (pts.length === 0) return 0;
    if (x <= pts[0].x) return pts[0].y;
    if (x >= pts[pts.length - 1].x) return pts[pts.length - 1].y;

    // Binary search
    let lo = 0;
    let hi = pts.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].x <= x) lo = mid;
      else hi = mid;
    }
    const p1 = pts[lo];
    const p2 = pts[hi];
    const t = (x - p1.x) / Math.max(0.0001, p2.x - p1.x);
    return p1.y + (p2.y - p1.y) * t;
  }

  public getSlopeAngleAt(x: number): number {
    const h1 = this.getHeightAt(x - 0.5);
    const h2 = this.getHeightAt(x + 0.5);
    return Math.atan2(h2 - h1, 1.0);
  }

  /** Prune old data behind camera to keep iOS memory strictly constant. */
  public pruneBehind(minX: number): void {
    const keepFrom = minX - 45;
    while (this.points.length > 10 && this.points[1].x < keepFrom) {
      this.points.shift();
    }
    while (this.controlPoints.length > 8 && this.controlPoints[1].x < keepFrom - 25) {
      this.controlPoints.shift();
    }
    if (this.collectibles.length > 0) {
      this.collectibles = this.collectibles.filter((c) => c.x >= keepFrom && !c.collected);
    }
    if (this.props.length > 0) {
      this.props = this.props.filter((p) => p.x >= keepFrom);
    }
    if (this.grassTufts.length > 0) {
      this.grassTufts = this.grassTufts.filter((g) => g.x >= keepFrom);
    }
  }
}
