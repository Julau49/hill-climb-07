import * as planck from 'planck';
import { getBiomeSpec, getSpoilerSpec, getWheelSpec } from './catalog';
import { TerrainGenerator, type Collectible, type TerrainPoint } from './TerrainGenerator';
import type { BiomeId, CarInputState, CosmeticLoadout, GameOverReason, UpgradeLevels } from './types';

export interface CarTransformSnapshot {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  rearWheel: { x: number; y: number; angle: number; grounded: boolean; compression: number };
  frontWheel: { x: number; y: number; angle: number; grounded: boolean; compression: number };
  headOffset: { x: number; y: number; angle: number };
  activeSpoilerExt: number; // 0..1
  turboBoost: number; // 0..1
  rpm: number; // 0..8000
  gear: number; // 1..6
  speedKmh: number;
  airborne: boolean;
}

export interface StuntEvent {
  label: string;
  reward: number;
}

export interface PhysicsCallbacks {
  onCollect: (c: Collectible) => void;
  onStunt: (s: StuntEvent) => void;
  onImpact: (strength: number, worldX: number, worldY: number, kind: 'wheel' | 'chassis' | 'head') => void;
  onExhaustPop: () => void;
  onDumpValve: () => void;
}

const CAT_TERRAIN = 0x0001;
const CAT_CAR = 0x0002;
const CAT_HEAD = 0x0004;

export class PhysicsWorld {
  public world: planck.World;
  public terrain: TerrainGenerator;
  public chassis!: planck.Body;
  public rearWheel!: planck.Body;
  public frontWheel!: planck.Body;
  public driverHead!: planck.Body;
  public rearJoint!: planck.WheelJoint;
  public frontJoint!: planck.WheelJoint;
  public headJoint!: planck.RevoluteJoint;

  private terrainFixtures: { xStart: number; xEnd: number; fixture: planck.Fixture; body: planck.Body }[] = [];
  private builtUpToX = -999;

  private biomeId: BiomeId;
  private upgrades: UpgradeLevels;
  private loadout: CosmeticLoadout;
  private callbacks: PhysicsCallbacks;

  // Dimensions in world meters (exact match to tt-body.png 960x285 & TT_ANCHORS!)
  // bodyW = 4.70m -> rear=(0.1823-0.5)*4.70=-1.49m, front=(0.7969-0.5)*4.70=+1.40m, wheelR=0.37m
  public readonly wheelBaseRearX = -1.49;
  public readonly wheelBaseFrontX = 1.40;
  public readonly wheelRestY = -0.34;
  public readonly wheelRadiusBase = 0.37;
  public readonly bodyHalfW = 2.35;
  public readonly bodyHalfH = 0.70;

  // Telemetry & state
  public fuel = 1.0;
  public maxFuelSeconds = 36;
  public distance = 0;
  public gameOverReason: GameOverReason = null;
  public headHitGround = false;

  private prevState: CarTransformSnapshot;
  private currState: CarTransformSnapshot;

  // Airborne / stunt trackers
  private airTime = 0;
  private airAngleAccum = 0;
  private lastChassisAngle = 0;
  private wasAirborne = false;
  private wheelieTime = 0;
  private outOfFuelTimer = 0;
  private rearGrounded = true;
  private frontGrounded = true;
  private prevGas = false;
  private turboBoost = 0;
  private rpm = 900;
  private gear = 1;
  private activeSpoilerExt = 0;
  private lastPopCooldown = 0;
  private lastImpactTime = 0;
  private elapsedTime = 0;

  // Wheel contacts counter
  private rearContacts = 0;
  private frontContacts = 0;

  constructor(
    biomeId: BiomeId,
    upgrades: UpgradeLevels,
    loadout: CosmeticLoadout,
    callbacks: PhysicsCallbacks
  ) {
    this.biomeId = biomeId;
    this.upgrades = upgrades;
    this.loadout = loadout;
    this.callbacks = callbacks;

    const biome = getBiomeSpec(biomeId);
    this.world = new planck.World({
      gravity: planck.Vec2(0, -10.8 * biome.gravityScale),
    });
    this.terrain = new TerrainGenerator(biome, Date.now());
    this.setupContacts();
    this.buildInitialTerrain();
    this.buildCar();

    this.prevState = this.captureState();
    this.currState = this.captureState();
  }

  public reset(biomeId: BiomeId, upgrades: UpgradeLevels, loadout: CosmeticLoadout): void {
    this.biomeId = biomeId;
    this.upgrades = upgrades;
    this.loadout = loadout;

    const biome = getBiomeSpec(biomeId);
    this.world = new planck.World({
      gravity: planck.Vec2(0, -10.8 * biome.gravityScale),
    });
    this.terrainFixtures = [];
    this.builtUpToX = -999;
    this.terrain.reset(biome, Math.floor(Math.random() * 1_000_000) + Date.now());

    this.setupContacts();
    this.buildInitialTerrain();
    this.buildCar();

    this.fuel = 1.0;
    this.maxFuelSeconds = 34 + (upgrades.fuel - 1) * 11;
    this.distance = 0;
    this.gameOverReason = null;
    this.headHitGround = false;
    this.airTime = 0;
    this.airAngleAccum = 0;
    this.lastChassisAngle = 0;
    this.wasAirborne = false;
    this.wheelieTime = 0;
    this.outOfFuelTimer = 0;
    this.rearContacts = 0;
    this.frontContacts = 0;
    this.rearGrounded = true;
    this.frontGrounded = true;
    this.prevGas = false;
    this.turboBoost = 0;
    this.rpm = 900;
    this.gear = 1;
    this.activeSpoilerExt = 0;
    this.lastPopCooldown = 0;
    this.elapsedTime = 0;

    this.prevState = this.captureState();
    this.currState = this.captureState();
  }

  private setupContacts(): void {
    this.world.on('begin-contact', (contact) => {
      const a = contact.getFixtureA().getUserData() as string | null;
      const b = contact.getFixtureB().getUserData() as string | null;

      if ((a === 'rearWheel' && b === 'terrain') || (b === 'rearWheel' && a === 'terrain')) {
        this.rearContacts++;
      }
      if ((a === 'frontWheel' && b === 'terrain') || (b === 'frontWheel' && a === 'terrain')) {
        this.frontContacts++;
      }
      if ((a === 'head' && b === 'terrain') || (b === 'head' && a === 'terrain')) {
        this.headHitGround = true;
        if (!this.gameOverReason) {
          const p = this.driverHead.getPosition();
          this.callbacks.onImpact(1.0, p.x, p.y, 'head');
        }
      }
    });

    this.world.on('end-contact', (contact) => {
      const a = contact.getFixtureA().getUserData() as string | null;
      const b = contact.getFixtureB().getUserData() as string | null;
      if ((a === 'rearWheel' && b === 'terrain') || (b === 'rearWheel' && a === 'terrain')) {
        this.rearContacts = Math.max(0, this.rearContacts - 1);
      }
      if ((a === 'frontWheel' && b === 'terrain') || (b === 'frontWheel' && a === 'terrain')) {
        this.frontContacts = Math.max(0, this.frontContacts - 1);
      }
    });

    this.world.on('post-solve', (contact, impulse) => {
      const a = contact.getFixtureA().getUserData() as string | null;
      const b = contact.getFixtureB().getUserData() as string | null;
      const normalImp = impulse.normalImpulses[0] || 0;
      if (normalImp > 6.5 && this.elapsedTime - this.lastImpactTime > 0.12) {
        this.lastImpactTime = this.elapsedTime;
        const kind = a === 'chassis' || b === 'chassis' ? 'chassis' : 'wheel';
        const pos = this.chassis.getPosition();
        this.callbacks.onImpact(Math.min(1, normalImp / 26), pos.x, pos.y - 0.3, kind);
      }
    });
  }

  private buildInitialTerrain(): void {
    this.terrain.extendTo(180);
    this.appendTerrainFixtures(this.terrain.points);
    // Invisible rear wall behind start to prevent rolling backwards off the map
    const wall = this.world.createBody({ type: 'static', position: planck.Vec2(-18, 0) });
    wall.createFixture(planck.Edge(planck.Vec2(0, -10), planck.Vec2(0, 20)), {
      friction: 0.4,
      filterCategoryBits: CAT_TERRAIN,
    });
  }

  private appendTerrainFixtures(pts: TerrainPoint[]): void {
    if (pts.length < 2) return;
    const biome = getBiomeSpec(this.biomeId);
    const body = this.world.createBody({ type: 'static' });
    const startIdx = this.builtUpToX === -999 ? 0 : Math.max(0, pts.findIndex((p) => p.x >= this.builtUpToX) - 1);
    const chainVerts: planck.Vec2[] = [];
    for (let i = startIdx; i < pts.length; i++) {
      chainVerts.push(planck.Vec2(pts[i].x, pts[i].y));
    }
    if (chainVerts.length < 2) return;

    const fixture = body.createFixture(planck.Chain(chainVerts, false), {
      friction: 1.05 * biome.frictionScale,
      restitution: 0.04,
      filterCategoryBits: CAT_TERRAIN,
      filterMaskBits: CAT_CAR | CAT_HEAD,
      userData: 'terrain',
    });

    this.terrainFixtures.push({
      xStart: chainVerts[0].x,
      xEnd: chainVerts[chainVerts.length - 1].x,
      fixture,
      body,
    });
    this.builtUpToX = chainVerts[chainVerts.length - 1].x;
  }

  private buildCar(): void {
    const u = this.upgrades;
    const biome = getBiomeSpec(this.biomeId);
    const wheelSpec = getWheelSpec(this.loadout.wheel);
    const wheelR = this.wheelRadiusBase * wheelSpec.radiusScale;

    const spawnX = 0;
    const groundY = this.terrain.getHeightAt(spawnX);
    const startY = groundY + wheelR + 0.65;

    // Lively agile Audi TT 8J Roadster composite chassis (real flips, wheelies & skill balance!)
    this.chassis = this.world.createBody({
      type: 'dynamic',
      position: planck.Vec2(spawnX, startY),
      angularDamping: 0.36,
      linearDamping: 0.015,
    });

    // Main lower tub (balanced inertia so GAS/BRAKE actually pitches & rotates the car!)
    const lowerHull = [
      planck.Vec2(-1.95, -0.18),
      planck.Vec2(1.98, -0.18),
      planck.Vec2(2.05, 0.24),
      planck.Vec2(1.38, 0.42),
      planck.Vec2(-1.38, 0.46),
      planck.Vec2(-1.98, 0.26),
    ];
    // Main lower tub (stable low-CG takeoff + responsive mid-air flips!)
    this.chassis.createFixture(planck.Polygon(lowerHull), {
      density: 1.15,
      friction: 0.45,
      restitution: 0.12,
      filterCategoryBits: CAT_CAR,
      filterMaskBits: CAT_TERRAIN,
      userData: 'chassis',
    });

    // Slight upper hood / windshield shape (lighter so CG stays low)
    const upperDeck = [
      planck.Vec2(-1.85, 0.34),
      planck.Vec2(0.55, 0.34),
      planck.Vec2(0.32, 0.72),
      planck.Vec2(-1.62, 0.56),
    ];
    this.chassis.createFixture(planck.Polygon(upperDeck), {
      density: 0.25,
      friction: 0.3,
      restitution: 0.05,
      filterCategoryBits: CAT_CAR,
      filterMaskBits: CAT_TERRAIN,
      userData: 'chassis',
    });

    // Tire friction scales strongly with upgrades + biome surface
    const tireFriction = (1.35 + (u.tires - 1) * 0.28) * biome.frictionScale;

    this.rearWheel = this.world.createBody({
      type: 'dynamic',
      position: planck.Vec2(spawnX + this.wheelBaseRearX, startY + this.wheelRestY),
      angularDamping: 0.45,
    });
    this.rearWheel.createFixture(planck.Circle(wheelR), {
      density: 1.45,
      friction: tireFriction,
      restitution: 0.1,
      filterCategoryBits: CAT_CAR,
      filterMaskBits: CAT_TERRAIN,
      userData: 'rearWheel',
    });

    this.frontWheel = this.world.createBody({
      type: 'dynamic',
      position: planck.Vec2(spawnX + this.wheelBaseFrontX, startY + this.wheelRestY),
      angularDamping: 0.45,
    });
    this.frontWheel.createFixture(planck.Circle(wheelR), {
      density: 1.45,
      friction: tireFriction,
      restitution: 0.1,
      filterCategoryBits: CAT_CAR,
      filterMaskBits: CAT_TERRAIN,
      userData: 'frontWheel',
    });

    // Lively springy suspension tuning from upgrade level 1..5
    const suspFreq = 3.45 + (u.suspension - 1) * 0.34;
    const suspDamp = 0.46 + (u.suspension - 1) * 0.05;
    const rideDrop = this.wheelRestY - 0.06 - (u.suspension - 1) * 0.032;

    this.rearJoint = this.world.createJoint(
      new planck.WheelJoint({
        motorSpeed: 0,
        maxMotorTorque: 28,
        enableMotor: false,
        frequencyHz: suspFreq,
        dampingRatio: suspDamp,
      }, this.chassis, this.rearWheel, planck.Vec2(spawnX + this.wheelBaseRearX, startY + rideDrop), planck.Vec2(0, 1))
    )!;

    this.frontJoint = this.world.createJoint(
      new planck.WheelJoint({
        motorSpeed: 0,
        maxMotorTorque: 28,
        enableMotor: false,
        frequencyHz: suspFreq * 1.04,
        dampingRatio: suspDamp * 1.02,
      }, this.chassis, this.frontWheel, planck.Vec2(spawnX + this.wheelBaseFrontX, startY + rideDrop), planck.Vec2(0, 1))
    )!;

    // Driver head body with spring-like damped pivot joint + rollover sensor
    this.driverHead = this.world.createBody({
      type: 'dynamic',
      position: planck.Vec2(spawnX - 0.14, startY + 0.98),
      angularDamping: 3.5,
      linearDamping: 0.8,
    });
    this.driverHead.createFixture(planck.Circle(0.24), {
      density: 0.12,
      friction: 0.2,
      isSensor: false,
      filterCategoryBits: CAT_HEAD,
      filterMaskBits: CAT_TERRAIN,
      userData: 'head',
    });

    this.headJoint = this.world.createJoint(
      new planck.RevoluteJoint({
        enableLimit: true,
        lowerAngle: -0.45,
        upperAngle: 0.45,
        enableMotor: true,
        maxMotorTorque: 1.8,
        motorSpeed: 0,
      }, this.chassis, this.driverHead, planck.Vec2(spawnX - 0.14, startY + 0.72))
    )!;
  }

  public step(dt: number, input: CarInputState): void {
    if (this.gameOverReason) return;

    this.prevState = this.currState;
    this.elapsedTime += dt;

    const u = this.upgrades;
    const pos = this.chassis.getPosition();
    const vel = this.chassis.getLinearVelocity();
    const angle = this.chassis.getAngle();
    const speed = Math.hypot(vel.x, vel.y);

    // Ensure terrain generated ahead & cleaned behind
    if (pos.x + 120 > this.builtUpToX) {
      const added = this.terrain.extendTo(pos.x + 170);
      if (added.length > 1) {
        this.appendTerrainFixtures(this.terrain.points);
      }
    }
    this.prunePhysicsTerrain(pos.x - 55);

    // Fuel consumption
    const hasFuel = this.fuel > 0;
    const throttleActive = hasFuel && input.gas;
    const burnRate = throttleActive ? 1.0 : input.brake ? 0.35 : 0.18;
    this.fuel = Math.max(0, this.fuel - (dt * burnRate) / this.maxFuelSeconds);

    // Turbo spool & dump valve sound on lift-off
    if (throttleActive) {
      const spoolRate = 0.65 + u.turbo * 0.22;
      this.turboBoost = Math.min(1, this.turboBoost + dt * spoolRate);
    } else {
      if (this.prevGas && this.turboBoost > 0.55 && u.turbo >= 2) {
        this.callbacks.onDumpValve();
      }
      this.turboBoost = Math.max(0, this.turboBoost - dt * 1.9);
      // Pops & bangs on decel for Engine Lv. 3+
      this.lastPopCooldown -= dt;
      if (u.engine >= 3 && this.rpm > 3600 && this.lastPopCooldown <= 0 && Math.random() < 0.28) {
        this.callbacks.onExhaustPop();
        this.lastPopCooldown = 0.18 + Math.random() * 0.28;
      }
    }
    this.prevGas = throttleActive;

    // Engine power & Quattro bias progression (FWD sporty -> AWD Quattro at high upgrades!)
    const maxSpeed = 26 + (u.engine - 1) * 4.6 + (u.turbo - 1) * 1.6;
    const baseTorque = 32 + (u.engine - 1) * 8.5 + this.turboBoost * (u.turbo * 4.2);
    const brakeTorque = 32 + (u.brakes - 1) * 10.5;
    const quattroRatio = Math.min(0.5, 0.24 + (u.engine - 1) * 0.07);

    if (throttleActive) {
      // Negative angular speed rotates clockwise = drives RIGHT!
      const targetSpin = -maxSpeed / (this.wheelRadiusBase * getWheelSpec(this.loadout.wheel).radiusScale);
      this.frontJoint.enableMotor(true);
      this.rearJoint.enableMotor(true);
      this.frontJoint.setMotorSpeed(targetSpin);
      this.rearJoint.setMotorSpeed(targetSpin);
      this.frontJoint.setMaxMotorTorque(baseTorque * (1 - quattroRatio));
      this.rearJoint.setMaxMotorTorque(baseTorque * (0.45 + quattroRatio));
    } else if (input.brake) {
      const forwardSpeed = vel.x * Math.cos(angle) + vel.y * Math.sin(angle);
      if (forwardSpeed > 0.8) {
        // Active braking
        this.frontJoint.enableMotor(true);
        this.rearJoint.enableMotor(true);
        this.frontJoint.setMotorSpeed(0);
        this.rearJoint.setMotorSpeed(0);
        this.frontJoint.setMaxMotorTorque(brakeTorque * 0.72);
        this.rearJoint.setMaxMotorTorque(brakeTorque * 0.55);
      } else if (hasFuel) {
        // Gentle reverse gear
        this.frontJoint.enableMotor(true);
        this.rearJoint.enableMotor(true);
        this.frontJoint.setMotorSpeed(14);
        this.rearJoint.setMotorSpeed(14);
        this.frontJoint.setMaxMotorTorque(baseTorque * 0.52);
        this.rearJoint.setMaxMotorTorque(baseTorque * 0.45);
      } else {
        this.frontJoint.enableMotor(false);
        this.rearJoint.enableMotor(false);
      }
    } else {
      // Coasting with light engine braking
      this.frontJoint.enableMotor(false);
      this.rearJoint.enableMotor(false);
    }

    // Grounded state
    this.rearGrounded = this.rearContacts > 0;
    this.frontGrounded = this.frontContacts > 0;
    const airborne = !this.rearGrounded && !this.frontGrounded;

    // Responsive Hill Climb pitch control: grounded takeoff stays controllable, mid-air flips freely!
    const airPitchTorque = airborne ? 31.0 + (u.brakes - 1) * 2.2 : 5.4;
    const angVel = this.chassis.getAngularVelocity();
    if (throttleActive && angVel < (airborne ? 6.4 : 2.1)) {
      this.chassis.applyTorque(airPitchTorque * (airborne ? 1.0 : 0.72), true);
    } else if (input.brake && angVel > (airborne ? -6.4 : -2.1)) {
      this.chassis.applyTorque(-airPitchTorque * (airborne ? 1.08 : 0.72), true);
    }

    // Real aerodynamic downforce proportional to v² (stronger on rear with bigger wing)
    const spoiler = getSpoilerSpec(this.loadout.spoiler);
    const downforceMag = Math.min(24, speed * speed * 0.018 * spoiler.downforceFactor);
    if (downforceMag > 0.2) {
      const rearWorld = this.chassis.getWorldPoint(planck.Vec2(-1.6, 0.35));
      this.chassis.applyForce(planck.Vec2(0, -downforceMag), rearWorld, true);
    }

    // Driver head self-centering spring
    const headRelAngle = this.driverHead.getAngle() - angle;
    this.headJoint.setMotorSpeed(-headRelAngle * 7.5);

    // Step Box2D physics
    this.world.step(dt, 8, 3);

    // Distance & RPM/Gear calculation
    const newPos = this.chassis.getPosition();
    const newVel = this.chassis.getLinearVelocity();
    const newAngle = this.chassis.getAngle();
    this.distance = Math.max(this.distance, Math.max(0, newPos.x));

    const speedKmh = Math.hypot(newVel.x, newVel.y) * 3.6;
    const gearThresholds = [0, 26, 48, 72, 98, 128, 180];
    let gear = 1;
    for (let g = 1; g <= 5; g++) {
      if (speedKmh > gearThresholds[g]) gear = g + 1;
    }
    const gMin = gearThresholds[gear - 1];
    const gMax = gearThresholds[gear];
    const gearFrac = Math.max(0, Math.min(1, (speedKmh - gMin) / Math.max(10, gMax - gMin)));
    const targetRpm = throttleActive
      ? Math.min(7950, 1450 + gearFrac * 6250 + (airborne ? 1100 : 0))
      : Math.max(920, 1100 + gearFrac * 4400);
    this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 11);
    this.gear = gear;

    // Active retractable factory TT spoiler deploys above 48 km/h!
    const wantExt = speedKmh > 48 ? 1 : speedKmh < 34 ? 0 : this.activeSpoilerExt;
    this.activeSpoilerExt += (wantExt - this.activeSpoilerExt) * Math.min(1, dt * 3.8);

    // Stunt detection (Air Time, Big Air, Backflip, Frontflip, Wheelie, Perfect Landing)
    this.updateStunts(dt, airborne, newAngle, newVel);

    // Collectibles pickup check
    this.checkCollectibles(newPos);

    // Game over detection
    if (this.headHitGround) {
      this.gameOverReason = 'flip';
    } else if (this.fuel <= 0 && Math.hypot(newVel.x, newVel.y) < 0.85) {
      this.outOfFuelTimer += dt;
      if (this.outOfFuelTimer >= 2.5) {
        this.gameOverReason = 'fuel';
      }
    } else {
      this.outOfFuelTimer = 0;
    }

    this.currState = this.captureState();
  }

  private updateStunts(dt: number, airborne: boolean, angle: number, vel: planck.Vec2): void {
    const deltaA = angle - this.lastChassisAngle;
    this.lastChassisAngle = angle;

    if (airborne) {
      this.airTime += dt;
      this.airAngleAccum += deltaA;
      this.wheelieTime = 0;
    } else {
      if (this.wasAirborne && this.airTime > 0.65) {
        if (this.airTime >= 1.65) {
          this.callbacks.onStunt({ label: 'BIG AIR!', reward: 500 });
        } else {
          this.callbacks.onStunt({ label: 'AIR TIME', reward: 180 });
        }
        // Check flips
        const flips = Math.floor(Math.abs(this.airAngleAccum) / (Math.PI * 1.65));
        if (flips >= 1) {
          const isBack = this.airAngleAccum > 0;
          this.callbacks.onStunt({
            label: flips > 1 ? `${flips}× ${isBack ? 'BACKFLIP' : 'FRONTFLIP'}!` : isBack ? 'BACKFLIP!' : 'FRONTFLIP!',
            reward: 1000 * flips,
          });
        }
        // Perfect landing if roughly aligned with slope
        const slope = this.terrain.getSlopeAngleAt(this.chassis.getPosition().x);
        if (Math.abs(angle - slope) < 0.14 && vel.x > 6 && this.airTime > 0.85) {
          this.callbacks.onStunt({ label: 'ATTERRISSAGE PARFAIT', reward: 250 });
        }
      }
      this.airTime = 0;
      this.airAngleAccum = 0;

      // Wheelie detection (rear wheel down, front wheel up)
      if (this.rearGrounded && !this.frontGrounded && vel.x > 2.5) {
        this.wheelieTime += dt;
        if (this.wheelieTime >= 1.15) {
          this.callbacks.onStunt({ label: 'WHEELIE!', reward: 200 });
          this.wheelieTime = 0;
        }
      } else {
        this.wheelieTime = Math.max(0, this.wheelieTime - dt * 1.5);
      }
    }
    this.wasAirborne = airborne;
  }

  /**
   * Exact oriented hitbox check against the real Audi TT Roadster body silhouette
   * + both real spinning wheels. ZERO phantom coin pickups from high above the car!
   */
  private checkCollectibles(carPos: planck.Vec2): void {
    const rwPos = this.rearWheel.getPosition();
    const fwPos = this.frontWheel.getPosition();
    const wheelR = this.wheelRadiusBase * getWheelSpec(this.loadout.wheel).radiusScale;

    for (const c of this.terrain.collectibles) {
      if (c.collected) continue;
      const itemR = c.kind === 'fuel' || c.kind === 'crate' ? 0.52 : 0.36;

      // Fast broad-phase reject
      if (Math.abs(c.x - carPos.x) > 2.9 || Math.abs(c.y - carPos.y) > 2.2) continue;

      // 1. Check real oriented chassis box in car-local space (matches visible TT body!)
      const local = this.chassis.getLocalPoint(planck.Vec2(c.x, c.y));
      const hitChassis =
        local.x >= -2.18 - itemR &&
        local.x <= 2.18 + itemR &&
        local.y >= -0.45 - itemR &&
        local.y <= 0.62 + itemR;

      // 2. Check exact wheel circles
      const hitRear = Math.hypot(c.x - rwPos.x, c.y - rwPos.y) <= wheelR + itemR;
      const hitFront = Math.hypot(c.x - fwPos.x, c.y - fwPos.y) <= wheelR + itemR;

      if (hitChassis || hitRear || hitFront) {
        c.collected = true;
        if (c.kind === 'fuel') {
          this.fuel = 1.0;
          this.outOfFuelTimer = 0;
        }
        this.callbacks.onCollect(c);
      }
    }
  }

  private prunePhysicsTerrain(minX: number): void {
    while (this.terrainFixtures.length > 3 && this.terrainFixtures[0].xEnd < minX) {
      const item = this.terrainFixtures.shift()!;
      this.world.destroyBody(item.body);
    }
    this.terrain.pruneBehind(minX);
  }

  private captureState(): CarTransformSnapshot {
    const p = this.chassis.getPosition();
    const v = this.chassis.getLinearVelocity();
    const a = this.chassis.getAngle();
    const rw = this.rearWheel.getPosition();
    const fw = this.frontWheel.getPosition();
    const h = this.driverHead.getPosition();

    // Compute local compression of each wheel relative to chassis
    const rwLocal = this.chassis.getLocalPoint(rw);
    const fwLocal = this.chassis.getLocalPoint(fw);
    const hLocal = this.chassis.getLocalPoint(h);

    return {
      x: p.x,
      y: p.y,
      angle: a,
      vx: v.x,
      vy: v.y,
      rearWheel: {
        x: rw.x,
        y: rw.y,
        angle: this.rearWheel.getAngle(),
        grounded: this.rearGrounded,
        compression: Math.max(-0.25, Math.min(0.45, rwLocal.y - this.wheelRestY)),
      },
      frontWheel: {
        x: fw.x,
        y: fw.y,
        angle: this.frontWheel.getAngle(),
        grounded: this.frontGrounded,
        compression: Math.max(-0.25, Math.min(0.45, fwLocal.y - this.wheelRestY)),
      },
      headOffset: {
        x: hLocal.x,
        y: hLocal.y,
        angle: this.driverHead.getAngle() - a,
      },
      activeSpoilerExt: this.activeSpoilerExt,
      turboBoost: this.turboBoost,
      rpm: this.rpm,
      gear: this.gear,
      speedKmh: Math.hypot(v.x, v.y) * 3.6,
      airborne: !this.rearGrounded && !this.frontGrounded,
    };
  }

  /** Returns linearly interpolated state between previous & current physics step. */
  public getInterpolatedState(alpha: number): CarTransformSnapshot {
    const t = Math.max(0, Math.min(1, alpha));
    const lerp = (a: number, b: number) => a + (b - a) * t;
    const p = this.prevState;
    const c = this.currState;

    return {
      x: lerp(p.x, c.x),
      y: lerp(p.y, c.y),
      angle: lerp(p.angle, c.angle),
      vx: lerp(p.vx, c.vx),
      vy: lerp(p.vy, c.vy),
      rearWheel: {
        x: lerp(p.rearWheel.x, c.rearWheel.x),
        y: lerp(p.rearWheel.y, c.rearWheel.y),
        angle: lerp(p.rearWheel.angle, c.rearWheel.angle),
        grounded: c.rearWheel.grounded,
        compression: lerp(p.rearWheel.compression, c.rearWheel.compression),
      },
      frontWheel: {
        x: lerp(p.frontWheel.x, c.frontWheel.x),
        y: lerp(p.frontWheel.y, c.frontWheel.y),
        angle: lerp(p.frontWheel.angle, c.frontWheel.angle),
        grounded: c.frontWheel.grounded,
        compression: lerp(p.frontWheel.compression, c.frontWheel.compression),
      },
      headOffset: {
        x: lerp(p.headOffset.x, c.headOffset.x),
        y: lerp(p.headOffset.y, c.headOffset.y),
        angle: lerp(p.headOffset.angle, c.headOffset.angle),
      },
      activeSpoilerExt: lerp(p.activeSpoilerExt, c.activeSpoilerExt),
      turboBoost: lerp(p.turboBoost, c.turboBoost),
      rpm: lerp(p.rpm, c.rpm),
      gear: c.gear,
      speedKmh: lerp(p.speedKmh, c.speedKmh),
      airborne: c.airborne,
    };
  }
}
