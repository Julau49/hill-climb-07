import type {
  BiomeId,
  PaintId,
  RollbarId,
  RoofId,
  SaveData,
  SceneryZone,
  SpoilerId,
  UpgradeKey,
  WheelId,
} from './types';

/**
 * Dynamic landscape progression along a single run (changes every 220 m with smooth crossfade!).
 * Col Alpin -> Forêt Émeraude -> Côte & Plage -> Canyon Rouge -> Volcan Magma -> Glacier Arctique -> Col de Nuit
 */
export const SCENERY_JOURNEY: SceneryZone[] = [
  {
    id: 'alpine',
    name: 'COL ALPIN',
    bgAsset: 'biomeAlpineBg',
    skyTop: '#d7b58a',
    skyBottom: '#f7d89c',
    dustColor: 'rgba(182, 166, 140, 0.58)',
  },
  {
    id: 'forest',
    name: 'FORÊT ÉMERAUDE',
    bgAsset: 'biomeForestBg',
    skyTop: '#4e8a7d',
    skyBottom: '#d9ebd3',
    dustColor: 'rgba(128, 152, 118, 0.55)',
  },
  {
    id: 'coast',
    name: 'CÔTE & PLAGE',
    bgAsset: 'biomeCoastBg',
    skyTop: '#3e8ed0',
    skyBottom: '#bce4ff',
    dustColor: 'rgba(218, 208, 178, 0.55)',
  },
  {
    id: 'canyon',
    name: 'CANYON ROUGE',
    bgAsset: 'biomeCanyonBg',
    skyTop: '#c45b33',
    skyBottom: '#f7b26b',
    dustColor: 'rgba(218, 128, 72, 0.62)',
  },
  {
    id: 'volcano',
    name: 'VOLCAN MAGMA',
    bgAsset: 'biomeVolcanoBg',
    skyTop: '#240f12',
    skyBottom: '#d9531e',
    dustColor: 'rgba(110, 74, 62, 0.62)',
  },
  {
    id: 'glacier',
    name: 'GLACIER ARCTIQUE',
    bgAsset: 'biomeGlacierBg',
    skyTop: '#16385c',
    skyBottom: '#c9edff',
    dustColor: 'rgba(220, 240, 255, 0.62)',
  },
  {
    id: 'night',
    name: 'COL DE NUIT',
    bgAsset: 'biomeNightBg',
    skyTop: '#0d1527',
    skyBottom: '#1f3050',
    isNight: true,
    hasRain: true,
    dustColor: 'rgba(130, 150, 185, 0.42)',
  },
];

export const ZONE_LENGTH_M = 220;

export interface UpgradeSpec {
  key: UpgradeKey;
  label: string;
  shortDesc: string;
  tierNames: [string, string, string, string, string];
  costs: [number, number, number, number, number]; // cost to buy level 1(0), 2, 3, 4, 5
  partsCost?: [number, number, number, number, number];
}

export const UPGRADES: Record<UpgradeKey, UpgradeSpec> = {
  engine: {
    key: 'engine',
    label: 'Moteur',
    shortDesc: 'Puissance, vitesse max & pops échappement',
    tierNames: ['Stock 2.0 TFSI', 'Stage 1', 'Stage 2', 'Turbo Hybride', 'Swap 5 cyl. TT RS'],
    costs: [0, 900, 2400, 5200, 10500],
  },
  brakes: {
    key: 'brakes',
    label: 'Freins',
    shortDesc: 'Freinage + disques & étriers visibles',
    tierNames: ['Origine', 'Ventilés percés', 'Étrier Sport Rouge', 'Gros Freins Jaune', 'Carbone-Céramique'],
    costs: [0, 700, 1800, 4200, 8800],
  },
  suspension: {
    key: 'suspension',
    label: 'Suspensions',
    shortDesc: 'Absorption, garde au sol & couleur ressorts',
    tierNames: ['Origine', 'Ressorts courts', 'Combinés filetés', 'Magnetic Ride', 'Rallye Long-Déb.'],
    costs: [0, 800, 2100, 4800, 9500],
  },
  tires: {
    key: 'tires',
    label: 'Pneus',
    shortDesc: 'Adhérence en côte & motricité',
    tierNames: ['Route été', 'Sport UHP', 'Semi-Slicks', 'Gravier', 'Crampons Rallye'],
    costs: [0, 750, 1950, 4500, 9000],
  },
  turbo: {
    key: 'turbo',
    label: 'Turbo / Admission',
    shortDesc: 'Jauge HUD, boost mi-régime & dump-valve',
    tierNames: ['Atmosphérique Light', 'Filtre Sport', 'Intercooler + Dump', 'Turbo K04', 'Twin-Scroll Race'],
    costs: [0, 1100, 2800, 6200, 12000],
  },
  fuel: {
    key: 'fuel',
    label: 'Réservoir',
    shortDesc: 'Autonomie carburant prolongée',
    tierNames: ['Origine 55L', 'Optimisé 65L', 'Endurance 75L', 'Cellule 88L', 'Rallye 105L'],
    costs: [0, 650, 1600, 3600, 7500],
  },
};

export const UPGRADE_ORDER: UpgradeKey[] = [
  'engine',
  'brakes',
  'suspension',
  'tires',
  'turbo',
  'fuel',
];

export interface WheelSpec {
  id: WheelId;
  name: string;
  assetKey: 'wheelStock' | 'wheelRotor' | 'wheelBbs' | 'wheelSport5' | 'wheelRally';
  price: number;
  partsPrice: number;
  radiusScale: number;
}

export const WHEELS: WheelSpec[] = [
  { id: 'stock', name: 'Audi 17" Origine', assetKey: 'wheelStock', price: 0, partsPrice: 0, radiusScale: 1.0 },
  { id: 'rotor', name: 'Audi Rotor Bi-Ton', assetKey: 'wheelRotor', price: 1800, partsPrice: 0, radiusScale: 1.03 },
  { id: 'bbs', name: 'BBS Multi-Bâtons', assetKey: 'wheelBbs', price: 3200, partsPrice: 3, radiusScale: 1.02 },
  { id: 'sport5', name: 'Sport 5 Doubles', assetKey: 'wheelSport5', price: 4500, partsPrice: 5, radiusScale: 1.03 },
  { id: 'rally', name: 'Rallye Compétition', assetKey: 'wheelRally', price: 5800, partsPrice: 8, radiusScale: 1.08 },
];

export interface SpoilerSpec {
  id: SpoilerId;
  name: string;
  assetKey?: 'spoilerLip' | 'spoilerTtrs' | 'spoilerGt3';
  price: number;
  partsPrice: number;
  downforceFactor: number;
}

export const SPOILERS: SpoilerSpec[] = [
  { id: 'active', name: 'Origine Actif', price: 0, partsPrice: 0, downforceFactor: 0.45 },
  { id: 'lip', name: 'Lip Carbone', assetKey: 'spoilerLip', price: 1500, partsPrice: 0, downforceFactor: 0.85 },
  { id: 'ttrs', name: 'Fixe TT RS', assetKey: 'spoilerTtrs', price: 3600, partsPrice: 4, downforceFactor: 1.35 },
  { id: 'gt3', name: 'GT3 Time Attack', assetKey: 'spoilerGt3', price: 6500, partsPrice: 8, downforceFactor: 2.0 },
];

export interface PaintSpec {
  id: PaintId;
  name: string;
  swatch: string;
  rgb: [number, number, number];
  metallicBoost: number; // 0..1
  matte?: boolean;
  price: number;
}

export const PAINTS: PaintSpec[] = [
  { id: 'silver', name: 'Gris Argent 2007', swatch: '#b8c0c8', rgb: [188, 196, 206], metallicBoost: 1.0, price: 0 },
  { id: 'daytona', name: 'Gris Daytona Mat', swatch: '#5f6770', rgb: [98, 105, 114], metallicBoost: 0.65, matte: true, price: 1200 },
  { id: 'misano', name: 'Rouge Misano Nacré', swatch: '#c52229', rgb: [204, 34, 42], metallicBoost: 1.05, price: 1600 },
  { id: 'sprint', name: 'Bleu Sprint', swatch: '#1d66c9', rgb: [30, 108, 212], metallicBoost: 1.05, price: 1600 },
  { id: 'phantom', name: 'Noir Fantôme', swatch: '#1c2026', rgb: [34, 38, 46], metallicBoost: 0.88, price: 1800 },
  { id: 'ibis', name: 'Blanc Ibis', swatch: '#eef1f4', rgb: [238, 241, 245], metallicBoost: 0.92, price: 1400 },
  { id: 'imola', name: 'Jaune Imola', swatch: '#eab308', rgb: [236, 182, 18], metallicBoost: 1.0, price: 2200 },
  { id: 'racinggreen', name: 'Vert Anglais', swatch: '#145338', rgb: [20, 88, 58], metallicBoost: 1.0, price: 2400 },
];

export interface RollbarSpec {
  id: RollbarId;
  name: string;
  swatch: string;
  price: number;
}

export const ROLLBARS: RollbarSpec[] = [
  { id: 'alu', name: 'Alu brossé', swatch: '#d5dce2', price: 0 },
  { id: 'black', name: 'Noir brillant', swatch: '#1b1f25', price: 600 },
  { id: 'carbon', name: 'Carbone', swatch: '#32363c', price: 1200 },
];

export interface RoofSpec {
  id: RoofId;
  name: string;
  price: number;
}

export const ROOFS: RoofSpec[] = [
  { id: 'open', name: 'Capote ouverte', price: 0 },
  { id: 'closed', name: 'Toile fermée', price: 800 },
];

export interface BiomeSpec {
  id: BiomeId;
  name: string;
  subtitle: string;
  unlockCost: number;
  bgAsset: 'biomeAlpineBg' | 'biomeCoastBg' | 'biomeCanyonBg' | 'biomeNightBg';
  groundAsset: 'biomeAlpineGround' | 'biomeCoastGround' | 'biomeCanyonGround' | 'biomeNightGround';
  skyTop: string;
  skyBottom: string;
  roadTop: string;
  roadSide: string;
  roadLine: string;
  turfTop: string;
  turfShade: string;
  dirtEdge: string;
  dustColor: string;
  fogColor: string;
  gravityScale: number;
  frictionScale: number;
  difficultyBias: number;
  isNight?: boolean;
  hasRain?: boolean;
  coinMultiplier: number;
}

export const BIOMES: BiomeSpec[] = [
  {
    id: 'alpine',
    name: 'Col Alpin',
    subtitle: 'Sommets dorés & lacets de montagne',
    unlockCost: 0,
    bgAsset: 'biomeAlpineBg',
    groundAsset: 'biomeAlpineGround',
    skyTop: '#d7b58a',
    skyBottom: '#f7d89c',
    roadTop: '#56595f',
    roadSide: '#3a3c42',
    roadLine: '#e8e4da',
    turfTop: '#7b8e43',
    turfShade: '#4f622a',
    dirtEdge: '#5b3f28',
    dustColor: 'rgba(182, 166, 140, 0.58)',
    fogColor: 'rgba(255, 224, 168, 0.14)',
    gravityScale: 1.0,
    frictionScale: 1.0,
    difficultyBias: 1.0,
    coinMultiplier: 1.0,
  },
  {
    id: 'coast',
    name: 'Côte Atlantique',
    subtitle: 'Falaises calcaires & océan scintillant',
    unlockCost: 3500,
    bgAsset: 'biomeCoastBg',
    groundAsset: 'biomeCoastGround',
    skyTop: '#3e8ed0',
    skyBottom: '#bce4ff',
    roadTop: '#60656d',
    roadSide: '#42464e',
    roadLine: '#f2f0e8',
    turfTop: '#72a349',
    turfShade: '#467031',
    dirtEdge: '#7b6c58',
    dustColor: 'rgba(205, 198, 178, 0.52)',
    fogColor: 'rgba(200, 235, 255, 0.14)',
    gravityScale: 0.98,
    frictionScale: 0.98,
    difficultyBias: 1.15,
    coinMultiplier: 1.25,
  },
  {
    id: 'canyon',
    name: 'Canyon Rouge',
    subtitle: 'Mesas ocre & bosses désertiques',
    unlockCost: 8500,
    bgAsset: 'biomeCanyonBg',
    groundAsset: 'biomeCanyonGround',
    skyTop: '#c45b33',
    skyBottom: '#f7b26b',
    roadTop: '#6d5041',
    roadSide: '#4c3429',
    roadLine: '#f3d49f',
    turfTop: '#b86839',
    turfShade: '#844222',
    dirtEdge: '#6d3019',
    dustColor: 'rgba(218, 128, 72, 0.62)',
    fogColor: 'rgba(255, 172, 104, 0.16)',
    gravityScale: 1.0,
    frictionScale: 0.92,
    difficultyBias: 1.32,
    coinMultiplier: 1.5,
  },
  {
    id: 'night',
    name: 'Col de Nuit',
    subtitle: 'Pluie battante & phares xénon',
    unlockCost: 16000,
    bgAsset: 'biomeNightBg',
    groundAsset: 'biomeNightGround',
    skyTop: '#0d1527',
    skyBottom: '#1f3050',
    roadTop: '#2e3645',
    roadSide: '#1b202b',
    roadLine: '#c7d2e4',
    turfTop: '#2a3e38',
    turfShade: '#182622',
    dirtEdge: '#232833',
    dustColor: 'rgba(130, 150, 185, 0.42)',
    fogColor: 'rgba(25, 42, 74, 0.25)',
    gravityScale: 1.0,
    frictionScale: 0.85,
    difficultyBias: 1.48,
    isNight: true,
    hasRain: true,
    coinMultiplier: 2.0,
  },
];

export const DEFAULT_SAVE: SaveData = {
  credits: 1200,
  parts: 0,
  upgrades: {
    engine: 1,
    brakes: 1,
    suspension: 1,
    tires: 1,
    turbo: 1,
    fuel: 1,
  },
  loadout: {
    wheel: 'stock',
    spoiler: 'active',
    paint: 'silver',
    rollbar: 'alu',
    roof: 'open',
  },
  unlocked: {
    wheels: ['stock'],
    spoilers: ['active'],
    paints: ['silver'],
    rollbars: ['alu'],
    roofs: ['open'],
  },
  records: {
    alpine: 0,
    coast: 0,
    canyon: 0,
    night: 0,
  },
  unlockedBiomes: ['alpine'],
  selectedBiome: 'alpine',
  muted: false,
};

export function getBiomeSpec(id: BiomeId): BiomeSpec {
  return BIOMES.find((b) => b.id === id) || BIOMES[0];
}

export function getWheelSpec(id: WheelId): WheelSpec {
  return WHEELS.find((w) => w.id === id) || WHEELS[0];
}

export function getSpoilerSpec(id: SpoilerId): SpoilerSpec {
  return SPOILERS.find((s) => s.id === id) || SPOILERS[0];
}

export function getPaintSpec(id: PaintId): PaintSpec {
  return PAINTS.find((p) => p.id === id) || PAINTS[0];
}
