export type BiomeId = 'alpine' | 'coast' | 'canyon' | 'night';

export interface SceneryZone {
  id: string;
  name: string;
  bgAsset: string;
  skyTop: string;
  skyBottom: string;
  isNight?: boolean;
  hasRain?: boolean;
  dustColor: string;
}

export type WheelId = 'stock' | 'rotor' | 'bbs' | 'sport5' | 'rally';

export type SpoilerId = 'active' | 'lip' | 'ttrs' | 'gt3';

export type PaintId =
  | 'silver'
  | 'daytona'
  | 'misano'
  | 'sprint'
  | 'phantom'
  | 'ibis'
  | 'imola'
  | 'racinggreen';

export type RollbarId = 'alu' | 'black' | 'carbon';

export type RoofId = 'open' | 'closed';

export type UpgradeKey =
  | 'engine'
  | 'brakes'
  | 'suspension'
  | 'tires'
  | 'turbo'
  | 'fuel';

export interface UpgradeLevels {
  engine: number; // 1..5
  brakes: number;
  suspension: number;
  tires: number;
  turbo: number;
  fuel: number;
}

export interface CosmeticLoadout {
  wheel: WheelId;
  spoiler: SpoilerId;
  paint: PaintId;
  rollbar: RollbarId;
  roof: RoofId;
}

export interface UnlockedCosmetics {
  wheels: WheelId[];
  spoilers: SpoilerId[];
  paints: PaintId[];
  rollbars: RollbarId[];
  roofs: RoofId[];
}

export interface SaveData {
  credits: number;
  parts: number;
  upgrades: UpgradeLevels;
  loadout: CosmeticLoadout;
  unlocked: UnlockedCosmetics;
  records: Record<BiomeId, number>;
  unlockedBiomes: BiomeId[];
  selectedBiome: BiomeId;
  muted: boolean;
}

export interface FloatingText {
  id: number;
  text: string;
  subtext?: string;
  x: number; // screen or world
  y: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export type GameOverReason = 'flip' | 'fuel' | null;

export interface HudSnapshot {
  mode: 'menu' | 'playing' | 'paused' | 'gameover' | 'garage' | 'biomes';
  biome: BiomeId;
  distance: number;
  record: number;
  newRecord: boolean;
  speedKmh: number;
  rpm: number; // 0..8000
  gear: number; // 1..6
  fuel: number; // 0..1
  fuelLow: boolean;
  turboBoost: number; // 0..1
  hasTurboGauge: boolean;
  runCoins: number;
  runParts: number;
  totalCredits: number;
  totalParts: number;
  gasPressed: boolean;
  brakePressed: boolean;
  gameOverReason: GameOverReason;
  stunts: { label: string; reward: number; count: number }[];
  airborne: boolean;
  activePopup: { label: string; reward: number; id: number } | null;
  muted: boolean;
}

export interface RunSummaryData {
  biome: BiomeId;
  distance: number;
  record: number;
  newRecord: boolean;
  reason: GameOverReason;
  coinsCollected: number;
  partsCollected: number;
  stuntBonus: number;
  totalEarned: number;
  stunts: { label: string; reward: number; count: number }[];
}

export interface CarInputState {
  gas: boolean;
  brake: boolean;
}
