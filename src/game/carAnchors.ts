/**
 * Normalized visual anchor coordinates relative to tt-body.png bounds (0..1).
 * Tuned during Step 1 visual inspection on `?debug=assets`.
 */
export interface CarAnchors {
  /** Wheel arch centers (relative to tt-body width/height) */
  rearWheel: { x: number; y: number };
  frontWheel: { x: number; y: number };
  /** Wheel diameter relative to tt-body width */
  wheelDiameterRatio: number;
  /** Suspension top mount (inside wheel arch) */
  rearSuspTop: { x: number; y: number };
  frontSuspTop: { x: number; y: number };
  /** Driver placement */
  driverTorso: { x: number; y: number; scale: number; rotation: number };
  driverHead: { x: number; y: number; scale: number };
  scarfAnchor: { x: number; y: number };
  /** Spoiler mount on rear trunk edge */
  spoilerMount: { x: number; y: number; scale: number };
  /** Twin roll hoops position & size (for color finish overlay) */
  rollbarRear: { x: number; y: number; w: number; h: number };
  rollbarFront: { x: number; y: number; w: number; h: number };
  /** Soft-top closed canvas roof anchors */
  roofBack: { x: number; y: number };
  roofPeak: { x: number; y: number };
  windshieldTop: { x: number; y: number };
  /** Lights & exhaust */
  headlight: { x: number; y: number };
  taillight: { x: number; y: number };
  exhaust: { x: number; y: number };
}

export const TT_ANCHORS: CarAnchors = {
  rearWheel: { x: 0.215, y: 0.77 },
  frontWheel: { x: 0.79, y: 0.77 },
  wheelDiameterRatio: 0.195,
  rearSuspTop: { x: 0.215, y: 0.48 },
  frontSuspTop: { x: 0.79, y: 0.48 },
  driverTorso: { x: 0.445, y: 0.275, scale: 0.195, rotation: 0.08 },
  driverHead: { x: 0.432, y: 0.085, scale: 0.125 },
  scarfAnchor: { x: 0.405, y: 0.215 },
  spoilerMount: { x: 0.075, y: 0.34, scale: 0.19 },
  rollbarRear: { x: 0.31, y: 0.28, w: 0.045, h: 0.14 },
  rollbarFront: { x: 0.365, y: 0.28, w: 0.045, h: 0.14 },
  roofBack: { x: 0.23, y: 0.31 },
  roofPeak: { x: 0.44, y: 0.02 },
  windshieldTop: { x: 0.625, y: 0.08 },
  headlight: { x: 0.905, y: 0.49 },
  taillight: { x: 0.06, y: 0.48 },
  exhaust: { x: 0.032, y: 0.74 },
};
