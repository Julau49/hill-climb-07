import type { BiomeSpec } from './catalog';

export interface TerrainPoint {
  x: number; // world meters
  y: number; // world meters (Y-UP in Planck.js physics)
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

export type PropKind = 'milestone' | 'fence' | 'guardrail' | 'jumpSign' | 'steepSign';

export interface RoadsideProp {
  id: number;
  kind: PropKind;
  x: number;
  y: number;
  angle: number;
  scale: number;
  label?: string;
}

export type FeatureKind = 'ramp' | 'boulder' | 'log';

export interface TerrainFeature {
  id: number;
  kind: FeatureKind;
  xStart: number;
  xEnd: number;
  yStart: number;
  yEnd: number;
  peakY: number;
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
 * Authentic Hill Climb Racing terrain generator:
 * - Steep rolling hills & deep valleys (25°–42° slopes)
 * - Wooden kicker jump ramps launching over coin-lined air gaps
 * - Double-whoops / rhythm mogul sections
 * - Physical rock boulder humps & log-pile speed bumps
 * - Steep technical climbs requiring throttle/brake pitch balancing
 */
export class TerrainGenerator {
  public points: TerrainPoint[] = [];
  public collectibles: Collectible[] = [];
  public props: RoadsideProp[] = [];
  public features: TerrainFeature[] = [];
  public grassTufts: GrassTuft[] = [];

  private rng: () => number;
  private biome: BiomeSpec;
  private nextId = 1;
  private nextPropId = 1;
  private nextFeatureId = 1;
  private lastFuelX = 0;
  private nextFuelSpacing = 110;
  private lastCrateX = 0;
  private nextMilestoneX = 100;
  private segmentStep = 1.0; // crisp smooth curves & obstacle shapes
  private controlPoints: TerrainPoint[] = [];
  private generatedUpToX = -28;
  private nextControlX = -28;
  private lastCoinArcEndX = 0;
  private archetypeCounter = 0;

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
    this.features = [];
    this.grassTufts = [];
    this.nextId = 1;
    this.nextPropId = 1;
    this.nextFeatureId = 1;
    this.lastFuelX = 0;
    this.nextFuelSpacing = 102 + this.rng() * 24;
    this.lastCrateX = 0;
    this.nextMilestoneX = 100;
    this.controlPoints = [];
    this.generatedUpToX = -28;
    this.nextControlX = -28;
    this.lastCoinArcEndX = 0;
    this.archetypeCounter = 0;
    this.init();
  }

  private init(): void {
    // Short flat starting launchpad -> immediately into a real rolling crest & jump!
    this.controlPoints.push({ x: -28, y: 6.0 });
    this.controlPoints.push({ x: -16, y: 0.6 });
    this.controlPoints.push({ x: -4, y: 0 });
    this.controlPoints.push({ x: 8, y: 0 });
    this.controlPoints.push({ x: 16, y: 1.4 });
    this.controlPoints.push({ x: 24, y: 4.8 }); // first real fun crest right away!
    this.controlPoints.push({ x: 34, y: 0.2 }); // satisfying downhill drop
    this.controlPoints.push({ x: 44, y: -1.4 });
    this.nextControlX = 44;
    this.extendTo(200);
  }

  private pushControl(dx: number, dy: number): TerrainPoint {
    const prev = this.controlPoints[this.controlPoints.length - 1];
    const pt = { x: prev.x + dx, y: prev.y + dy };
    this.controlPoints.push(pt);
    this.nextControlX = pt.x;
    return pt;
  }

  private pushNextSection(): void {
    const startPt = this.controlPoints[this.controlPoints.length - 1];
    const dist = Math.max(0, startPt.x);
    const diff = this.biome.difficultyBias;
    // Scales from 1.0 early to 1.65 past 900m
    const t = Math.min(1.65, (dist / 850) * diff + (diff - 1) * 0.25);

    this.archetypeCounter++;
    const roll = this.rng();

    // First guaranteed wooden jump ramp around ~50-65m so player feels real HCR air immediately!
    let mode: 'hills' | 'ramp' | 'whoops' | 'obstacles' | 'steepClimb';
    if (this.archetypeCounter === 1) mode = 'ramp';
    else if (this.archetypeCounter === 2) mode = 'hills';
    else if (this.archetypeCounter === 3) mode = 'whoops';
    else if (roll < 0.24) mode = 'ramp';
    else if (roll < 0.44) mode = 'whoops';
    else if (roll < 0.62) mode = 'obstacles';
    else if (roll < 0.78) mode = 'steepClimb';
    else mode = 'hills';

    if (mode === 'ramp') {
      // Flat run-up -> warning sign -> sharp wooden kicker ramp -> deep landing valley!
      const runUp = this.pushControl(8, -0.4);
      this.props.push({
        id: this.nextPropId++,
        kind: 'jumpSign',
        x: runUp.x - 3.5,
        y: runUp.y,
        angle: 0,
        scale: 1,
      });
      const rampW = 7.5 + this.rng() * 1.5;
      const rampH = 3.2 + t * 1.15;
      const lip = this.pushControl(rampW, rampH);
      this.features.push({
        id: this.nextFeatureId++,
        kind: 'ramp',
        xStart: runUp.x,
        xEnd: lip.x,
        yStart: runUp.y,
        yEnd: lip.y,
        peakY: lip.y,
      });
      // Dramatic launch drop into deep landing basin
      const gapW = 11.5 + t * 2.5;
      const valley = this.pushControl(gapW, -(rampH + 2.8 + t * 1.0));
      // Ballistic arc of gold/ruby coins reachable ONLY by hitting the ramp with speed!
      const arcCount = 5;
      for (let i = 0; i < arcCount; i++) {
        const f = i / (arcCount - 1);
        const cx = lip.x + 1.8 + f * (gapW * 0.85);
        const cy = lip.y + 1.2 + Math.sin(f * Math.PI) * (2.6 + t * 0.8) - f * 2.2;
        this.collectibles.push({
          id: this.nextId++,
          kind: i === 2 && this.rng() > 0.65 ? 'ruby' : 'gold',
          x: cx,
          y: cy,
          value: Math.round((i === 2 && this.rng() > 0.65 ? 500 : 100) * this.biome.coinMultiplier),
          collected: false,
          bobPhase: i * 0.4,
        });
      }
      this.lastCoinArcEndX = valley.x + 4;
      // Smooth recovery up-slope out of the valley
      this.pushControl(9, 2.2);
    } else if (mode === 'whoops') {
      // Bouncy rhythm moguls / double-whoops!
      const count = 3 + Math.floor(this.rng() * 2);
      const spacing = 4.6 + this.rng() * 0.8;
      const amp = 1.65 + t * 0.7;
      for (let i = 0; i < count; i++) {
        const crest = this.pushControl(spacing, amp);
        this.pushControl(spacing, -amp * (0.92 + this.rng() * 0.16));
        if (i < 3) {
          this.collectibles.push({
            id: this.nextId++,
            kind: 'silver',
            x: crest.x,
            y: crest.y + 1.15,
            value: Math.round(25 * this.biome.coinMultiplier),
            collected: false,
            bobPhase: i * 0.6,
          });
        }
      }
      this.pushControl(7, 0.8);
    } else if (mode === 'obstacles') {
      // Road with physical boulder humps & log-pile speed bumps (visible AND solid in Box2D!)
      const bumps = 2 + Math.floor(this.rng() * 2);
      for (let i = 0; i < bumps; i++) {
        const bStart = this.pushControl(7.5 + this.rng() * 2.5, (this.rng() - 0.45) * 1.6);
        const isBoulder = this.rng() < 0.55;
        const bw = isBoulder ? 2.8 : 2.3;
        const bh = isBoulder ? 0.95 + t * 0.25 : 0.72 + t * 0.18;
        const peak = this.pushControl(bw * 0.5, bh);
        const bEnd = this.pushControl(bw * 0.5, -bh * 0.92);
        this.features.push({
          id: this.nextFeatureId++,
          kind: isBoulder ? 'boulder' : 'log',
          xStart: bStart.x,
          xEnd: bEnd.x,
          yStart: bStart.y,
          yEnd: bEnd.y,
          peakY: peak.y,
        });
      }
      this.pushControl(8, -0.4);
    } else if (mode === 'steepClimb') {
      // Authentic HCR steep hill climb with warning sign & rewarding downhill launch!
      const base = this.pushControl(6, -0.8);
      this.props.push({
        id: this.nextPropId++,
        kind: 'steepSign',
        x: base.x - 2,
        y: base.y,
        angle: 0,
        scale: 1,
      });
      const climbW = 9.5 + this.rng() * 3.0;
      const climbH = 5.2 + t * 2.2;
      const summit = this.pushControl(climbW, climbH);
      // Tiny sharp crest then thrilling plunge!
      const peak2 = this.pushControl(5.5, 0.8);
      this.pushControl(11 + this.rng() * 3, -(climbH * 0.85));
      // Coins climbing the slope (right near road surface so real driving collects them)
      for (let i = 0; i < 4; i++) {
        const f = (i + 0.5) / 4;
        this.collectibles.push({
          id: this.nextId++,
          kind: i === 3 ? 'gold' : 'copper',
          x: base.x + f * climbW,
          y: base.y + f * climbH + 0.9,
          value: Math.round((i === 3 ? 100 : 5) * this.biome.coinMultiplier),
          collected: false,
          bobPhase: i * 0.5,
        });
      }
      this.lastCoinArcEndX = peak2.x + 12;
      void summit;
    } else {
      // Dramatic rolling Alpine hills (real crests + deep dips!)
      const waves = 2 + Math.floor(this.rng() * 2);
      for (let i = 0; i < waves; i++) {
        const upW = 7.5 + this.rng() * 3.5;
        const upH = 3.1 + t * 1.9 + this.rng() * 1.6;
        const downW = 7.5 + this.rng() * 3.5;
        const downH = -(2.8 + t * 1.7 + this.rng() * 1.8);
        this.pushControl(upW, upH);
        this.pushControl(downW, downH);
      }
    }

    // Softly keep overall elevation trending gently upward without going sky-high forever
    const last = this.controlPoints[this.controlPoints.length - 1];
    const targetSlope = Math.min(26, last.x * 0.022);
    if (last.y < targetSlope - 16) {
      this.pushControl(9, 4.5);
    } else if (last.y > targetSlope + 28) {
      this.pushControl(9, -4.5);
    }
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
    while (this.nextControlX < targetX + 65) {
      this.pushNextSection();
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

      // Keep wooden kicker ramps crisp and linear instead of overly rounded!
      const onRamp = this.features.find((f) => f.kind === 'ramp' && x >= f.xStart && x <= f.xEnd);
      const y = onRamp
        ? onRamp.yStart + ((x - onRamp.xStart) / Math.max(0.1, onRamp.xEnd - onRamp.xStart)) * (onRamp.yEnd - onRamp.yStart)
        : this.catmullRom(p0.y, p1.y, p2.y, p3.y, u);

      const pt: TerrainPoint = { x, y };
      this.points.push(pt);
      added.push(pt);

      if (this.points.length >= 2 && x > -12) {
        const prev = this.points[this.points.length - 2];
        const angle = Math.atan2(y - prev.y, x - prev.x);
        if (!onRamp && this.rng() < 0.55) {
          this.grassTufts.push({
            x,
            y,
            angle,
            scale: 0.72 + this.rng() * 0.75,
            hasFlower: this.rng() < 0.22 && this.biome.id !== 'canyon' && this.biome.id !== 'night',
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
    } else if (x > 12 && this.rng() < 0.055) {
      const kind: PropKind = this.rng() < 0.58 ? 'fence' : 'guardrail';
      this.props.push({
        id: this.nextPropId++,
        kind,
        x,
        y,
        angle,
        scale: 0.9 + this.rng() * 0.22,
      });
    }

    // Calibrated fuel cans every ~102–126m directly on the road!
    if (x >= this.lastFuelX + this.nextFuelSpacing && x > 45) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'fuel',
        x,
        y: y + 0.95,
        value: 1,
        collected: false,
        bobPhase: this.rng() * Math.PI * 2,
      });
      this.lastFuelX = x;
      this.nextFuelSpacing = 102 + this.rng() * 26;
      return;
    }

    // Rare loot crate every ~210–290m
    if (x >= this.lastCrateX + 210 && x > 120 && this.rng() < 0.14) {
      this.collectibles.push({
        id: this.nextId++,
        kind: 'crate',
        x,
        y: y + 0.95,
        value: 1 + (this.rng() < 0.3 ? 1 : 0),
        collected: false,
        bobPhase: this.rng() * Math.PI * 2,
      });
      this.lastCrateX = x;
      return;
    }

    // Regular road-hugging coin trails (avoid overlapping ramp arcs)
    if (x > 20 && x > this.lastCoinArcEndX && Math.floor(x) % 18 === 0 && this.rng() < 0.58) {
      const count = 4 + Math.floor(this.rng() * 3);
      const roll = this.rng();
      const mult = this.biome.coinMultiplier;
      let kind: CollectibleKind = 'copper';
      let baseVal = 5;
      if (roll > 0.85) {
        kind = 'gold';
        baseVal = 100;
      } else if (roll > 0.45) {
        kind = 'silver';
        baseVal = 25;
      }
      for (let i = 0; i < count; i++) {
        const cx = x + i * 2.05;
        if (Math.abs(cx - this.lastFuelX) < 3.5) continue;
        // Sit tightly at road height (~0.82m) so driving right over them actually touches them!
        const cy = this.getHeightAt(cx) + 0.82;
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
      this.lastCoinArcEndX = x + count * 2.05 + 6;
    }
  }

  public getHeightAt(x: number): number {
    const pts = this.points;
    if (pts.length === 0) return 0;
    if (x <= pts[0].x) return pts[0].y;
    if (x >= pts[pts.length - 1].x) return pts[pts.length - 1].y;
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
    if (this.features.length > 0) {
      this.features = this.features.filter((f) => f.xEnd >= keepFrom);
    }
    if (this.grassTufts.length > 0) {
      this.grassTufts = this.grassTufts.filter((g) => g.x >= keepFrom);
    }
  }
}
