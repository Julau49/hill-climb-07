import { CarRenderer, type LoadedAssets } from './CarRenderer';
import { getBiomeSpec, SCENERY_JOURNEY, ZONE_LENGTH_M } from './catalog';
import { EnvironmentRenderer } from './EnvironmentRenderer';
import { PhysicsWorld } from './PhysicsWorld';
import { soundEngine } from './SoundEngine';
import type {
  BiomeId,
  CarInputState,
  HudSnapshot,
  RunSummaryData,
  SaveData,
} from './types';

const FIXED_STEP = 1 / 60;
const MAX_ACCUM = 0.1;

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private assets: LoadedAssets;
  private physics: PhysicsWorld;
  private carRenderer = new CarRenderer();
  private envRenderer = new EnvironmentRenderer();

  private save: SaveData;
  private biomeId: BiomeId;
  private mode: HudSnapshot['mode'] = 'menu';

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private accumulator = 0;
  private elapsedTime = 0;
  private shakeMag = 0;
  private dustTimer = 0;

  // Smooth camera state
  private camX = 2.0;
  private camY = 1.6;
  private camZoom = 1.0;

  // Run telemetry
  private input: CarInputState = { gas: false, brake: false };
  private runCoins = 0;
  private runParts = 0;
  private stuntBonus = 0;
  private stuntMap = new Map<string, { reward: number; count: number }>();
  private activePopup: { label: string; reward: number; id: number } | null = null;
  private popupTimer = 0;
  private popupSeq = 1;
  private newRecordTriggered = false;
  private summaryDispatched = false;
  private lastZoneIdx = 0;

  private onHudUpdate: (snap: HudSnapshot) => void;
  private onRunEnd: (summary: RunSummaryData) => void;
  private lastHudPush = 0;

  constructor(
    canvas: HTMLCanvasElement,
    assets: LoadedAssets,
    save: SaveData,
    onHudUpdate: (snap: HudSnapshot) => void,
    onRunEnd: (summary: RunSummaryData) => void
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire Canvas 2D context');
    this.ctx = ctx;
    this.assets = assets;
    this.save = save;
    this.biomeId = save.selectedBiome;
    this.onHudUpdate = onHudUpdate;
    this.onRunEnd = onRunEnd;

    this.physics = new PhysicsWorld(this.biomeId, save.upgrades, save.loadout, {
      onCollect: (c) => this.handleCollect(c),
      onStunt: (s) => this.handleStunt(s),
      onImpact: (str, wx, wy, kind) => this.handleImpact(str, wx, wy, kind),
      onExhaustPop: () => {
        this.carRenderer.triggerExhaustFlame();
        soundEngine.playExhaustPop(0.75);
      },
      onDumpValve: () => {
        soundEngine.playDumpValve();
      },
    });

    this.resetCameraImmediate();
  }

  public updateSave(save: SaveData): void {
    this.save = save;
    this.biomeId = save.selectedBiome;
    soundEngine.setMuted(save.muted);
  }

  public setAssets(assets: LoadedAssets): void {
    this.assets = assets;
    this.carRenderer.clearCache();
    this.envRenderer.clearCaches();
  }

  public setMode(mode: HudSnapshot['mode']): void {
    this.mode = mode;
    if (mode === 'playing') {
      soundEngine.startEngine();
    } else {
      soundEngine.stopEngine();
      this.input.gas = false;
      this.input.brake = false;
    }
    this.pushHud(true);
  }

  public startRun(biomeId?: BiomeId): void {
    if (biomeId) this.biomeId = biomeId;
    this.runCoins = 0;
    this.runParts = 0;
    this.stuntBonus = 0;
    this.stuntMap.clear();
    this.activePopup = null;
    this.popupTimer = 0;
    this.newRecordTriggered = false;
    this.summaryDispatched = false;
    this.lastZoneIdx = this.getStartZoneIndex();
    this.shakeMag = 0;
    this.input = { gas: false, brake: false };

    this.envRenderer.resetParticles();
    this.physics.reset(this.biomeId, this.save.upgrades, this.save.loadout);
    this.resetCameraImmediate();
    this.mode = 'playing';
    soundEngine.startEngine();
    this.pushHud(true);
  }

  public setInput(patch: Partial<CarInputState>): void {
    if (patch.gas !== undefined) this.input.gas = patch.gas;
    if (patch.brake !== undefined) this.input.brake = patch.brake;
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const rawDt = Math.min(MAX_ACCUM, Math.max(0, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.frame(rawDt, now);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    soundEngine.stopEngine();
  }

  private resetCameraImmediate(): void {
    const s = this.physics.getInterpolatedState(1);
    this.camX = s.x + 3.2;
    this.camY = s.y + 1.1;
    this.camZoom = 1.0;
  }

  private handleCollect(c: { kind: string; x: number; y: number; value: number }): void {
    if (c.kind === 'fuel') {
      soundEngine.playFuelPickup();
      this.envRenderer.spawnPickupBurst(c.x, c.y, '#ff4d4d', 12);
      this.setPopup('PLEIN !', 0);
    } else if (c.kind === 'crate') {
      soundEngine.playCratePickup();
      this.runParts += c.value;
      this.envRenderer.spawnPickupBurst(c.x, c.y, '#fbbf24', 14);
      this.setPopup(`+${c.value} PIÈCE${c.value > 1 ? 'S' : ''}`, 0);
    } else {
      soundEngine.playCoin(c.value);
      this.runCoins += c.value;
      const col = c.kind === 'ruby' ? '#fb7185' : c.kind === 'silver' ? '#e2e8f0' : c.kind === 'copper' ? '#f59e0b' : '#fde047';
      this.envRenderer.spawnPickupBurst(c.x, c.y, col, 7);
    }
  }

  private handleStunt(s: { label: string; reward: number }): void {
    soundEngine.playStunt();
    this.stuntBonus += s.reward;
    const prev = this.stuntMap.get(s.label);
    if (prev) {
      prev.count += 1;
      prev.reward += s.reward;
    } else {
      this.stuntMap.set(s.label, { reward: s.reward, count: 1 });
    }
    this.setPopup(s.label, s.reward);
  }

  private handleImpact(str: number, wx: number, wy: number, kind: 'wheel' | 'chassis' | 'head'): void {
    this.shakeMag = Math.max(this.shakeMag, str * (kind === 'head' ? 14 : 7.5));
    if (kind === 'head') {
      soundEngine.playCrash();
      this.envRenderer.spawnSparks(wx, wy, 14);
    } else {
      soundEngine.playImpact(str);
      if (kind === 'chassis' && str > 0.45) {
        this.envRenderer.spawnSparks(wx, wy, 6);
      }
    }
  }

  private setPopup(label: string, reward: number): void {
    this.activePopup = { label, reward, id: this.popupSeq++ };
    this.popupTimer = 1.65;
  }

  private frame(dt: number, now: number): void {
    this.elapsedTime += dt;

    if (this.mode === 'playing') {
      this.accumulator += dt;
      while (this.accumulator >= FIXED_STEP) {
        this.physics.step(FIXED_STEP, this.input);
        this.accumulator -= FIXED_STEP;
      }

      if (this.physics.gameOverReason && !this.summaryDispatched) {
        this.summaryDispatched = true;
        this.mode = 'gameover';
        soundEngine.stopEngine();
        const dist = Math.floor(this.physics.distance);
        const prevRec = this.save.records[this.biomeId] || 0;
        const newRec = dist > prevRec;
        const totalEarned = this.runCoins + this.stuntBonus;
        const summary: RunSummaryData = {
          biome: this.biomeId,
          distance: dist,
          record: newRec ? dist : prevRec,
          newRecord: newRec,
          reason: this.physics.gameOverReason,
          coinsCollected: this.runCoins,
          partsCollected: this.runParts,
          stuntBonus: this.stuntBonus,
          totalEarned,
          stunts: Array.from(this.stuntMap.entries()).map(([label, v]) => ({
            label,
            reward: v.reward,
            count: v.count,
          })),
        };
        this.onRunEnd(summary);
      }
    }

    const alpha = this.mode === 'playing' ? this.accumulator / FIXED_STEP : 1;
    const car = this.physics.getInterpolatedState(alpha);
    const biome = getBiomeSpec(this.biomeId);

    // Update sound engine
    if (this.mode === 'playing') {
      soundEngine.updateEngine(
        car.rpm,
        this.input.gas && this.physics.fuel > 0,
        car.turboBoost,
        this.save.upgrades.engine,
        this.save.upgrades.turbo
      );
      if (this.physics.fuel > 0 && this.physics.fuel < 0.25) {
        soundEngine.playLowFuelBeep();
      }
      if (!this.newRecordTriggered && this.save.records[this.biomeId] > 15 && this.physics.distance > this.save.records[this.biomeId]) {
        this.newRecordTriggered = true;
        soundEngine.playStunt();
        this.setPopup('NOUVEAU RECORD !', 500);
        this.stuntBonus += 500;
      }
    }

    // Spawn tire dust & gravel when accelerating on ground
    if (this.mode === 'playing' && (this.input.gas || Math.abs(car.vx) > 4)) {
      this.dustTimer += dt;
      if (this.dustTimer > 0.055) {
        this.dustTimer = 0;
        if (car.rearWheel.grounded) {
          this.envRenderer.spawnDustBurst(car.rearWheel.x - 0.35, car.rearWheel.y - 0.38, biome.dustColor, 2, -Math.max(1.5, Math.abs(car.vx) * 0.4));
          if (this.input.gas && Math.abs(car.vx) > 2) {
            this.envRenderer.spawnGravel(car.rearWheel.x - 0.25, car.rearWheel.y - 0.38, Math.max(3, car.vx), 2);
          }
        }
        if (car.frontWheel.grounded && this.input.gas && this.save.upgrades.engine >= 2) {
          this.envRenderer.spawnDustBurst(car.frontWheel.x - 0.3, car.frontWheel.y - 0.38, biome.dustColor, 1, -Math.max(1, Math.abs(car.vx) * 0.35));
        }
      }
    }

    this.envRenderer.updateParticles(dt);

    // Decay popup & screen shake
    if (this.popupTimer > 0) {
      this.popupTimer -= dt;
      if (this.popupTimer <= 0) this.activePopup = null;
    }
    this.shakeMag = Math.max(0, this.shakeMag - dt * 28);

    // Calm, steady cinematic camera (gentle zoom range avoids any motion-sickness pumping!)
    const lookAhead = this.mode === 'menu' ? 2.6 : Math.max(3.6, Math.min(7.4, car.vx * 0.24 + 3.6));
    const targetCamX = car.x + lookAhead;
    const targetCamY = car.y + 0.9 + Math.max(-1.0, Math.min(1.8, car.vy * 0.1));
    const targetZoom = Math.max(0.76, Math.min(0.88, 0.87 - (car.speedKmh / 220) * 0.09 - (car.airborne ? 0.03 : 0)));

    this.camX += (targetCamX - this.camX) * Math.min(1, dt * 6.5);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 4.2);
    this.camZoom += (targetZoom - this.camZoom) * Math.min(1, dt * 1.6);

    this.render(car, biome, dt);

    if (now - this.lastHudPush > 45) {
      this.lastHudPush = now;
      this.pushHud(false, car);
    }
  }

  private getStartZoneIndex(): number {
    const idx = SCENERY_JOURNEY.findIndex((z) => z.id === this.biomeId);
    return idx >= 0 ? idx : 0;
  }

  private getJourneyBlend(dist: number) {
    const startIdx = this.getStartZoneIndex();
    const rawPos = Math.max(0, dist) / ZONE_LENGTH_M;
    const step = Math.floor(rawPos);
    const frac = rawPos - step;
    const idxA = (startIdx + step) % SCENERY_JOURNEY.length;
    const idxB = (idxA + 1) % SCENERY_JOURNEY.length;
    // Smooth 55m crossfade near end of each 220m zone
    const fadeStart = 0.75;
    const blend = frac > fadeStart ? (frac - fadeStart) / (1 - fadeStart) : 0;
    return {
      zoneStep: step,
      zoneA: SCENERY_JOURNEY[idxA],
      zoneB: SCENERY_JOURNEY[idxB],
      blend,
    };
  }

  private render(car: ReturnType<PhysicsWorld['getInterpolatedState']>, biome: ReturnType<typeof getBiomeSpec>, dt: number): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = this.canvas.clientWidth || window.innerWidth;
    const cssH = this.canvas.clientHeight || window.innerHeight;
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Responsive pixels-per-meter (wide panoramic view so hills, ramps & valleys read early!)
    const basePpm = Math.max(23, Math.min(44, cssW / 24.5));
    const ppm = basePpm * this.camZoom;

    const shakeX = this.shakeMag > 0.2 ? (Math.random() - 0.5) * this.shakeMag : 0;
    const shakeY = this.shakeMag > 0.2 ? (Math.random() - 0.5) * this.shakeMag : 0;

    const worldToScreen = (wx: number, wy: number) => ({
      x: (wx - this.camX) * ppm + cssW * 0.36 + shakeX,
      y: -(wy - this.camY) * ppm + cssH * 0.54 + shakeY,
    });

    const journey = this.getJourneyBlend(this.physics.distance);
    // Smooth continuous Day -> Sunset -> Dusk -> Night -> Dawn cycle layered OVER every biome!
    // 78-second cycle: daylight ~0..40s, dusk/night ~40..68s, dawn ~68..78s
    const cycleAngle = (this.elapsedTime / 78) * Math.PI * 2 - Math.PI * 0.5;
    const cycleNight = Math.max(0, Math.min(1, (Math.sin(cycleAngle) + 0.08) * 1.15));
    const zoneNight = Boolean(journey.blend > 0.5 ? journey.zoneB.isNight : journey.zoneA.isNight);
    const nightFactor = zoneNight ? 1.0 : this.mode === 'menu' ? 0 : cycleNight;
    const activeRain = Boolean(journey.blend > 0.5 ? journey.zoneB.hasRain : journey.zoneA.hasRain);

    if (this.mode === 'playing' && journey.zoneStep > 0 && journey.zoneStep !== this.lastZoneIdx) {
      this.lastZoneIdx = journey.zoneStep;
      this.setPopup(journey.zoneA.name, 0);
    }

    // 1. Evolving parallax background with smooth crossfade
    this.envRenderer.drawBackground(
      ctx,
      this.assets,
      biome,
      cssW,
      cssH,
      this.camX,
      this.camY,
      this.elapsedTime,
      journey.zoneA,
      journey.zoneB,
      journey.blend
    );

    // 2. Terrain strata + road + props + record flag
    this.envRenderer.drawTerrainAndProps(
      ctx,
      this.assets,
      biome,
      this.physics.terrain,
      cssW,
      cssH,
      this.save.records[this.biomeId] || 0,
      ppm,
      worldToScreen
    );

    // 3. Collectibles
    this.envRenderer.drawCollectibles(
      ctx,
      this.assets,
      this.physics.terrain.collectibles,
      cssW,
      ppm,
      this.elapsedTime,
      worldToScreen
    );

    // 4. Particles behind car
    this.envRenderer.drawParticles(ctx, ppm, worldToScreen);

    // 4b. Smooth Day/Night ambient twilight veil + stars (headlights slice right over it!)
    if (nightFactor > 0.04) {
      ctx.save();
      ctx.fillStyle = `rgba(10, 18, 38, ${(nightFactor * 0.58).toFixed(3)})`;
      ctx.fillRect(0, 0, cssW, cssH);
      if (nightFactor > 0.3 && !zoneNight) {
        ctx.fillStyle = '#e8f2ff';
        for (let i = 0; i < 42; i++) {
          const sx = ((i * 211 + 35 - this.camX * 0.8) % cssW + cssW) % cssW;
          const sy = (i * 67) % (cssH * 0.38);
          const tw = 0.4 + Math.sin(this.elapsedTime * 2.1 + i) * 0.35;
          ctx.globalAlpha = tw * Math.min(1, (nightFactor - 0.3) * 1.4);
          ctx.beginPath();
          ctx.arc(sx, sy, i % 4 === 0 ? 1.7 : 1.0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 5. Audi TT Roadster (headlights & running lights ONLY turn on automatically at Night!)
    this.carRenderer.drawCar(ctx, this.assets, car, this.save.loadout, this.save.upgrades, {
      pixelsPerMeter: ppm,
      time: this.elapsedTime,
      brakeActive: this.input.brake,
      gasActive: this.input.gas,
      isNight: zoneNight,
      nightFactor,
      worldToScreen,
    });

    // 6. Night rain overlay
    if (activeRain) {
      this.envRenderer.drawRainOverlay(ctx, cssW, cssH, dt);
    }

    // 7. Subtle warm atmospheric edge vignette
    const vig = ctx.createRadialGradient(cssW * 0.5, cssH * 0.48, cssW * 0.3, cssW * 0.5, cssH * 0.5, cssW * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, nightFactor > 0.5 ? 'rgba(5,10,20,0.42)' : 'rgba(40,28,15,0.18)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, cssW, cssH);
  }

  private pushHud(force: boolean, carState?: ReturnType<PhysicsWorld['getInterpolatedState']>): void {
    const car = carState || this.physics.getInterpolatedState(1);
    const dist = Math.floor(this.physics.distance);
    const rec = Math.max(this.save.records[this.biomeId] || 0, dist);
    this.onHudUpdate({
      mode: this.mode,
      biome: this.biomeId,
      distance: dist,
      record: this.save.records[this.biomeId] || 0,
      newRecord: dist > (this.save.records[this.biomeId] || 0) && (this.save.records[this.biomeId] || 0) > 10,
      speedKmh: Math.round(car.speedKmh),
      rpm: car.rpm,
      gear: car.gear,
      fuel: this.physics.fuel,
      fuelLow: this.physics.fuel < 0.25,
      turboBoost: car.turboBoost,
      hasTurboGauge: this.save.upgrades.turbo >= 2,
      runCoins: this.runCoins,
      runParts: this.runParts,
      totalCredits: this.save.credits,
      totalParts: this.save.parts,
      gasPressed: this.input.gas,
      brakePressed: this.input.brake,
      gameOverReason: this.physics.gameOverReason,
      stunts: Array.from(this.stuntMap.entries()).map(([label, v]) => ({
        label,
        reward: v.reward,
        count: v.count,
      })),
      airborne: car.airborne,
      activePopup: this.activePopup,
      muted: this.save.muted,
    });
    if (force && rec < 0) return;
  }
}
