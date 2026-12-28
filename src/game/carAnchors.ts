/**
 * Exact normalized visual anchor coordinates measured directly on public/assets/car/tt-body.png (960x285).
 * Rear arch center X = 0.1823, Front arch center X = 0.7969, Arch inner width = 0.1458 (both identical!).
 */
export interface CarAnchors {
  rearWheel: { x: number; y: number };
  frontWheel: { x: number; y: number };
  wheelDiameterRatio: number;
  rearSuspTop: { x: number; y: number };
  frontSuspTop: { x: number; y: number };
  driverTorso: { x: number; y: number; scale: number; rotation: number };
  driverHead: { x: number; y: number; scale: number };
  scarfAnchor: { x: number; y: number };
  spoilerMount: { x: number; y: number; scale: number };
  rollbarRear: { x: number; y: number; w: number; h: number };
  rollbarFront: { x: number; y: number; w: number; h: number };
  roofBack: { x: number; y: number };
  roofPeak: { x: number; y: number };
  windshieldTop: { x: number; y: number };
  headlight: { x: number; y: number };
  taillight: { x: number; y: number };
  exhaust: { x: number; y: number };
}

export const TT_ANCHORS: CarAnchors = {
  rearWheel: { x: 0.1823, y: 0.885 },
  frontWheel: { x: 0.7969, y: 0.885 },
  wheelDiameterRatio: 0.156,
  rearSuspTop: { x: 0.1823, y: 0.66 },
  frontSuspTop: { x: 0.7969, y: 0.66 },
  driverTorso: { x: 0.445, y: 0.28, scale: 0.132, rotation: 0.05 },
  driverHead: { x: 0.416, y: 0.025, scale: 0.071 },
  scarfAnchor: { x: 0.398, y: 0.155 },
  spoilerMount: { x: 0.068, y: 0.31, scale: 0.15 },
  rollbarRear: { x: 0.312, y: 0.17, w: 0.032, h: 0.14 },
  rollbarFront: { x: 0.348, y: 0.17, w: 0.032, h: 0.14 },
  roofBack: { x: 0.205, y: 0.265 },
  roofPeak: { x: 0.425, y: -0.05 },
  windshieldTop: { x: 0.548, y: 0.015 },
  headlight: { x: 0.925, y: 0.535 },
  taillight: { x: 0.072, y: 0.435 },
  exhaust: { x: 0.036, y: 0.865 },
};
