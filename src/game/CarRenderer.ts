import { TT_ANCHORS } from './carAnchors';
import { getPaintSpec, getSpoilerSpec, getWheelSpec } from './catalog';
import type { CarTransformSnapshot } from './PhysicsWorld';
import type { CosmeticLoadout, PaintId, RollbarId, UpgradeLevels } from './types';

export interface LoadedAssets {
  images: Record<string, HTMLImageElement>;
  ready: boolean;
}

/**
 * High-precision hybrid Canvas 2D renderer for the 2007 Audi TT Roadster (8J):
 * - Selective metallic paint recoloration cached on OffscreenCanvas (preserves taillights, glass, rollbars, highlights)
 * - Coil springs & damper struts animated behind wheels (color/thickness match Suspension Lv.)
 * - Brake discs & fixed calipers drawn behind wheels (size/color match Brake Lv.)
 * - Active retractable factory rear wing OR PNG tuning spoilers
 * - Animated red/white striped scarf, exhaust flames, additive xenon/brake lights
 */
export class CarRenderer {
  private paintCache = new Map<string, HTMLCanvasElement>();
  private scarfPoints: { x: number; y: number }[] = [];
  private flameTimer = 0;

  constructor() {
    for (let i = 0; i < 6; i++) {
      this.scarfPoints.push({ x: -i * 6, y: i * 1.2 });
    }
  }

  public clearCache(): void {
    this.paintCache.clear();
  }

  public triggerExhaustFlame(): void {
    this.flameTimer = 0.16;
  }

  /**
   * Returns a cached version of tt-body.png where:
   *  - Pixel-accurate `tt-body-mask.png` controls EXACT body paint recoloration
   *    (ZERO grey rectangles on headlights, taillights, bumpers, or trunk!).
   *  - Rollbar finish ('alu' | 'black' | 'carbon') is applied directly to the exact roll-hoop pixels.
   */
  public getRecoloredBody(
    bodyImg: HTMLImageElement,
    maskImg: HTMLImageElement | undefined,
    paintId: PaintId,
    rollbarId: RollbarId
  ): HTMLImageElement | HTMLCanvasElement {
    if (paintId === 'silver' && rollbarId === 'alu') return bodyImg;
    const cacheKey = `${paintId}|${rollbarId}|${maskImg?.naturalWidth ? 'm' : 'f'}`;
    const cached = this.paintCache.get(cacheKey);
    if (cached) return cached;

    const w = bodyImg.naturalWidth || bodyImg.width;
    const h = bodyImg.naturalHeight || bodyImg.height;
    if (!w || !h) return bodyImg;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return bodyImg;

    // Extract mask pixels if loaded
    let maskData: Uint8ClampedArray | null = null;
    if (maskImg && maskImg.naturalWidth > 0) {
      const mCanvas = document.createElement('canvas');
      mCanvas.width = w;
      mCanvas.height = h;
      const mCtx = mCanvas.getContext('2d');
      if (mCtx) {
        mCtx.drawImage(maskImg, 0, 0, w, h);
        maskData = mCtx.getImageData(0, 0, w, h).data;
      }
    }

    ctx.drawImage(bodyImg, 0, 0);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const paint = getPaintSpec(paintId);
    const [tr, tg, tb] = paint.rgb;

    const inRollHoop = (xn: number, yn: number) =>
      xn >= 0.312 && xn <= 0.364 && yn >= 0.052 && yn <= 0.278;

    for (let y = 0; y < h; y++) {
      const yn = y / h;
      for (let x = 0; x < w; x++) {
        const xn = x / w;
        const i = (y * w + x) * 4;
        if (d[i + 3] < 20) continue;

        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const sat = max > 0 ? (max - min) / max : 0;

        // 1. Pixel-exact Rollbar finish ONLY on the real brushed aluminum roll hoops
        if (inRollHoop(xn, yn) && sat < 0.22 && lum > 0.38) {
          if (rollbarId === 'black') {
            const spec = lum > 0.85 ? 1.0 : 0.16;
            d[i] = Math.min(255, Math.round(r * spec * 0.65));
            d[i + 1] = Math.min(255, Math.round(g * spec * 0.68));
            d[i + 2] = Math.min(255, Math.round(b * spec * 0.76));
          } else if (rollbarId === 'carbon') {
            const weave = ((x >> 1) + (y >> 1)) % 2 === 0 ? 0.24 : 0.38;
            const s = weave * (0.55 + lum * 0.75);
            d[i] = Math.round(r * s);
            d[i + 1] = Math.round(g * s);
            d[i + 2] = Math.round(b * s * 1.05);
          }
          continue;
        }

        if (paintId === 'silver') continue;

        // 2. Use the exact contour-accurate PNG mask!
        const m = maskData ? maskData[i] / 255 : (sat < 0.18 && lum > 0.26 ? 1 : 0);
        if (m <= 0.01) continue;

        const baseLum = lum / 0.72;
        const shade = Math.min(1.38, Math.pow(baseLum, paint.matte ? 1.05 : 0.92));
        const spec = !paint.matte && lum > 0.84 ? (lum - 0.84) * 2.2 * paint.metallicBoost : 0;

        const nr = Math.min(255, Math.round(tr * shade + spec * (255 - tr)));
        const ng = Math.min(255, Math.round(tg * shade + spec * (255 - tg)));
        const nb = Math.min(255, Math.round(tb * shade + spec * (255 - tb)));

        d[i] = Math.round(r + (nr - r) * m);
        d[i + 1] = Math.round(g + (ng - g) * m);
        d[i + 2] = Math.round(b + (nb - b) * m);
      }
    }

    ctx.putImageData(imgData, 0, 0);
    this.paintCache.set(cacheKey, canvas);
    return canvas;
  }

  /**
   * Draws the complete assembled Audi TT Roadster in Canvas 2D space.
   * Assumes caller already translated to camera world coordinates or showroom origin
   * with `pixelsPerMeter` scale factor.
   */
  public drawCar(
    ctx: CanvasRenderingContext2D,
    assets: LoadedAssets,
    state: CarTransformSnapshot,
    loadout: CosmeticLoadout,
    upgrades: UpgradeLevels,
    opts: {
      pixelsPerMeter: number;
      time: number;
      brakeActive: boolean;
      gasActive: boolean;
      isNight?: boolean;
      nightFactor?: number; // 0 (day) .. 1 (full night)
      showroomMode?: boolean;
      bodySquash?: number;
      worldToScreen?: (wx: number, wy: number) => { x: number; y: number };
    }
  ): void {
    const ppm = opts.pixelsPerMeter;
    const bodyImg = assets.images.ttBody;
    const bodyAspect = bodyImg && bodyImg.naturalWidth ? bodyImg.naturalHeight / bodyImg.naturalWidth : 0.297;
    const bodyW = 4.70 * ppm;
    const bodyH = bodyW * bodyAspect;

    const wheelSpec = getWheelSpec(loadout.wheel);
    const wheelImg = assets.images[wheelSpec.assetKey];
    const wheelDiam = bodyW * TT_ANCHORS.wheelDiameterRatio * wheelSpec.radiusScale;
    const wheelR = wheelDiam * 0.5;

    // Update exhaust flame decay
    if (this.flameTimer > 0) this.flameTimer = Math.max(0, this.flameTimer - 0.016);

    const drawYOffset = -bodyH * 0.62;
    const drawXOffset = -bodyW * 0.5;

    // Helper: chassis screen center
    const carScreen = opts.worldToScreen
      ? opts.worldToScreen(state.x, state.y)
      : { x: 0, y: 0 };

    const rwScreen = opts.worldToScreen
      ? opts.worldToScreen(state.rearWheel.x, state.rearWheel.y)
      : { x: drawXOffset + TT_ANCHORS.rearWheel.x * bodyW, y: drawYOffset + TT_ANCHORS.rearWheel.y * bodyH + (opts.bodySquash || 0) * -0.18 };

    const fwScreen = opts.worldToScreen
      ? opts.worldToScreen(state.frontWheel.x, state.frontWheel.y)
      : { x: drawXOffset + TT_ANCHORS.frontWheel.x * bodyW, y: drawYOffset + TT_ANCHORS.frontWheel.y * bodyH + (opts.bodySquash || 0) * -0.18 };

    // Clamp visual wheel vertical travel relative to chassis so wheels NEVER poke through the fender arch or bumper!
    const clampWheelToArch = (
      wheelScreen: { x: number; y: number },
      archLocalX: number,
      archLocalY: number
    ) => {
      if (opts.showroomMode) {
        // Clamp body dip gently so the wheels remain planted on the podium while tucking under fenders!
        return {
          x: carScreen.x + archLocalX,
          y: carScreen.y + archLocalY + Math.min(wheelR * 0.24, Math.max(-wheelR * 0.14, (opts.bodySquash || 0) * 0.32)),
        };
      }
      // In gameplay, convert wheel center into chassis-local coords, clamp max upward tuck into wheel well
      const dx = wheelScreen.x - carScreen.x;
      const dy = wheelScreen.y - (carScreen.y + (opts.bodySquash || 0));
      const cos = Math.cos(state.angle);
      const sin = Math.sin(state.angle);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      const clampedLx = Math.max(archLocalX - wheelR * 0.14, Math.min(archLocalX + wheelR * 0.14, lx));
      const clampedLy = Math.max(archLocalY - wheelR * 0.26, Math.min(archLocalY + wheelR * 0.42, ly));
      const invCos = Math.cos(-state.angle);
      const invSin = Math.sin(-state.angle);
      return {
        x: carScreen.x + clampedLx * invCos - clampedLy * invSin,
        y: carScreen.y + (opts.bodySquash || 0) + clampedLx * invSin + clampedLy * invCos,
      };
    };

    const rwClamped = clampWheelToArch(rwScreen, drawXOffset + TT_ANCHORS.rearWheel.x * bodyW, drawYOffset + TT_ANCHORS.rearWheel.y * bodyH);
    const fwClamped = clampWheelToArch(fwScreen, drawXOffset + TT_ANCHORS.frontWheel.x * bodyW, drawYOffset + TT_ANCHORS.frontWheel.y * bodyH);

    const nightAlpha = Math.max(opts.nightFactor ?? 0, opts.isNight ? 1 : 0);

    // Night xenon headlight volumetric cones (ONLY automatically when nightFactor > 0.25!)
    if (nightAlpha > 0.25) {
      const beamStrength = Math.min(1, (nightAlpha - 0.25) / 0.55);
      ctx.save();
      ctx.translate(carScreen.x, carScreen.y + (opts.bodySquash || 0));
      ctx.rotate(-state.angle);
      const hx = drawXOffset + TT_ANCHORS.headlight.x * bodyW;
      const hy = drawYOffset + TT_ANCHORS.headlight.y * bodyH;
      const beamLen = bodyW * (2.2 + beamStrength * 0.8);
      const grad = ctx.createLinearGradient(hx, hy, hx + beamLen, hy + bodyH * 0.25);
      grad.addColorStop(0, `rgba(220, 244, 255, ${(0.56 * beamStrength).toFixed(3)})`);
      grad.addColorStop(0.3, `rgba(180, 224, 255, ${(0.28 * beamStrength).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(150, 200, 255, 0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(hx, hy - 3);
      ctx.lineTo(hx + beamLen, hy - bodyH * 0.62);
      ctx.lineTo(hx + beamLen, hy + bodyH * 1.48);
      ctx.lineTo(hx, hy + 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 1. Dark inner wheel-well backing + suspension coil springs (deepest layer behind wheels)
    // In showroom mode, keep the dark arch backing anchored to the body (shifts down with bodySquash).
    ctx.save();
    ctx.translate(carScreen.x, carScreen.y + (opts.bodySquash || 0));
    ctx.rotate(-state.angle);
    ctx.fillStyle = '#0e1014';
    for (const wa of [TT_ANCHORS.rearWheel, TT_ANCHORS.frontWheel]) {
      ctx.beginPath();
      ctx.arc(drawXOffset + wa.x * bodyW, drawYOffset + wa.y * bodyH, wheelR * 1.12, Math.PI, 0);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    const topRear = this.localToScreen(carScreen, -state.angle, drawXOffset + TT_ANCHORS.rearSuspTop.x * bodyW, drawYOffset + TT_ANCHORS.rearSuspTop.y * bodyH + (opts.bodySquash || 0));
    const topFront = this.localToScreen(carScreen, -state.angle, drawXOffset + TT_ANCHORS.frontSuspTop.x * bodyW, drawYOffset + TT_ANCHORS.frontSuspTop.y * bodyH + (opts.bodySquash || 0));
    // Shorten suspension spring in showroom mode so it compresses cleanly as body dips down
    this.drawSuspensionStrut(ctx, topRear, rwClamped, upgrades.suspension, ppm);
    this.drawSuspensionStrut(ctx, topFront, fwClamped, upgrades.suspension, ppm);
    ctx.restore();

    // 2. Brake discs + fixed calipers (drawn BEHIND wheels so open spokes reveal them!)
    this.drawBrakeAssembly(ctx, rwClamped.x, rwClamped.y, wheelR, upgrades.brakes, -state.angle, true);
    this.drawBrakeAssembly(ctx, fwClamped.x, fwClamped.y, wheelR, upgrades.brakes, -state.angle, false);

    // 3. Spinning PNG alloy wheels (drawn BEHIND tt-body.png so tires tuck cleanly UNDER fenders!)
    this.drawWheel(ctx, wheelImg, rwClamped.x, rwClamped.y, wheelDiam, -state.rearWheel.angle, upgrades.tires);
    this.drawWheel(ctx, wheelImg, fwClamped.x, fwClamped.y, wheelDiam, -state.frontWheel.angle, upgrades.tires);

    // 4. Chassis assembly ON TOP of wheels (rear spoiler, driver, scarf, body, roof, lights)
    ctx.save();
    ctx.translate(carScreen.x, carScreen.y + (opts.bodySquash || 0));
    ctx.rotate(-state.angle);

    // 2a. Flowing animated scarf behind driver (only if open top)
    if (loadout.roof === 'open') {
      const sx = drawXOffset + TT_ANCHORS.scarfAnchor.x * bodyW;
      const sy = drawYOffset + TT_ANCHORS.scarfAnchor.y * bodyH;
      this.drawAnimatedScarf(ctx, sx, sy, state.speedKmh, opts.time, ppm);
    }

    // 2b. Driver torso & head (inside open cockpit, slightly behind windshield)
    if (loadout.roof === 'open') {
      const torsoImg = assets.images.driverTorso;
      if (torsoImg && torsoImg.naturalWidth) {
        const tw = bodyW * TT_ANCHORS.driverTorso.scale;
        const th = tw * (torsoImg.naturalHeight / torsoImg.naturalWidth);
        ctx.save();
        ctx.translate(drawXOffset + TT_ANCHORS.driverTorso.x * bodyW, drawYOffset + TT_ANCHORS.driverTorso.y * bodyH);
        ctx.rotate(TT_ANCHORS.driverTorso.rotation);
        ctx.drawImage(torsoImg, -tw * 0.5, -th * 0.5, tw, th);
        ctx.restore();
      }
      const headImg = assets.images.driverHead;
      if (headImg && headImg.naturalWidth) {
        const hw = bodyW * TT_ANCHORS.driverHead.scale;
        const hh = hw * (headImg.naturalHeight / headImg.naturalWidth);
        ctx.save();
        const hx = drawXOffset + TT_ANCHORS.driverHead.x * bodyW;
        const hy = drawYOffset + TT_ANCHORS.driverHead.y * bodyH;
        const bobX = opts.showroomMode ? 0 : Math.max(-8, Math.min(8, state.headOffset.angle * -14));
        ctx.translate(hx + bobX, hy);
        ctx.rotate(-state.headOffset.angle * 0.85);
        ctx.drawImage(headImg, -hw * 0.5, -hh * 0.55, hw, hh);
        ctx.restore();
      }
    }

    // 2c. Spoiler (behind or on rear trunk edge)
    const spoilerSpec = getSpoilerSpec(loadout.spoiler);
    const spX = drawXOffset + TT_ANCHORS.spoilerMount.x * bodyW;
    const spY = drawYOffset + TT_ANCHORS.spoilerMount.y * bodyH;
    if (loadout.spoiler === 'active') {
      this.drawActiveFactorySpoiler(ctx, spX, spY, bodyW, state.activeSpoilerExt);
    } else if (spoilerSpec.assetKey && assets.images[spoilerSpec.assetKey]?.naturalWidth) {
      const spImg = assets.images[spoilerSpec.assetKey];
      const sw = bodyW * TT_ANCHORS.spoilerMount.scale * (loadout.spoiler === 'gt3' ? 1.25 : loadout.spoiler === 'ttrs' ? 1.05 : 0.72);
      const sh = sw * (spImg.naturalHeight / spImg.naturalWidth);
      ctx.drawImage(spImg, spX - sw * 0.45, spY - sh * 0.82, sw, sh);
    }

    // 2d. Exhaust flames (Engine Lv. 3+ on lift-off pops!)
    if (this.flameTimer > 0) {
      const exX = drawXOffset + TT_ANCHORS.exhaust.x * bodyW;
      const exY = drawYOffset + TT_ANCHORS.exhaust.y * bodyH;
      const len = (24 + Math.random() * 22) * (ppm / 42);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fg = ctx.createLinearGradient(exX, exY, exX - len, exY);
      fg.addColorStop(0, 'rgba(135, 225, 255, 0.95)');
      fg.addColorStop(0.42, 'rgba(255, 165, 45, 0.85)');
      fg.addColorStop(1, 'rgba(255, 65, 15, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(exX + 4, exY - 5);
      ctx.lineTo(exX - len, exY + (Math.random() - 0.5) * 6);
      ctx.lineTo(exX + 4, exY + 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2e. Main recolored Audi TT Roadster body sprite (pixel-exact PNG mask + rollbar finish!)
    if (bodyImg && bodyImg.naturalWidth) {
      const recolored = this.getRecoloredBody(bodyImg, assets.images.ttBodyMask, loadout.paint, loadout.rollbar);
      ctx.drawImage(recolored, drawXOffset, drawYOffset, bodyW, bodyH);
    } else {
      // Fallback silhouette while assets load
      this.drawFallbackBody(ctx, drawXOffset, drawYOffset, bodyW, bodyH, loadout.paint);
    }

    // 2f. Subtle visible mechanical upgrade details (engine, turbo, fuel)!
    this.drawMechanicalUpgrades(ctx, drawXOffset, drawYOffset, bodyW, bodyH, upgrades, state.turboBoost);

    // 2g. Optional closed black canvas soft-top roof
    if (loadout.roof === 'closed') {
      this.drawClosedSoftTop(ctx, drawXOffset, drawYOffset, bodyW, bodyH);
    }

    // 2h. Dynamic specular highlight sheen reacting to pitch angle
    const sheenAlpha = 0.08 + Math.sin(state.angle + 0.5) * 0.05;
    if (sheenAlpha > 0.03) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const sg = ctx.createLinearGradient(drawXOffset + bodyW * 0.15, drawYOffset + bodyH * 0.35, drawXOffset + bodyW * 0.85, drawYOffset + bodyH * 0.45);
      sg.addColorStop(0, 'rgba(255,244,210,0)');
      sg.addColorStop(0.5, `rgba(255,244,210,${sheenAlpha.toFixed(3)})`);
      sg.addColorStop(1, 'rgba(255,244,210,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(drawXOffset + bodyW * 0.12, drawYOffset + bodyH * 0.36, bodyW * 0.72, bodyH * 0.16);
      ctx.restore();
    }

    // 2i. Rear brake light glow (when braking) + subtle rear running light (ONLY at Night!)
    if (opts.brakeActive || nightAlpha > 0.25) {
      const tx = drawXOffset + TT_ANCHORS.taillight.x * bodyW;
      const ty = drawYOffset + TT_ANCHORS.taillight.y * bodyH;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const intensity = opts.brakeActive ? 0.92 : Math.min(0.45, (nightAlpha - 0.25) * 0.65);
      const rad = bodyW * (opts.brakeActive ? 0.08 : 0.052);
      const rg = ctx.createRadialGradient(tx, ty, 2, tx, ty, rad);
      rg.addColorStop(0, `rgba(255, 45, 30, ${intensity.toFixed(3)})`);
      rg.addColorStop(0.45, `rgba(255, 25, 20, ${(intensity * 0.42).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(255, 0, 0, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(tx, ty, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2j. Headlight lens glow (STRICTLY automatic at Night — NEVER on acceleration!)
    if (nightAlpha > 0.25) {
      const lx = drawXOffset + TT_ANCHORS.headlight.x * bodyW;
      const ly = drawYOffset + TT_ANCHORS.headlight.y * bodyH;
      const s = Math.min(1, (nightAlpha - 0.25) / 0.5);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, bodyW * 0.09);
      lg.addColorStop(0, `rgba(235, 248, 255, ${(0.9 * s).toFixed(3)})`);
      lg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, bodyW * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawMechanicalUpgrades(
    ctx: CanvasRenderingContext2D,
    ox: number,
    oy: number,
    w: number,
    h: number,
    u: UpgradeLevels,
    turboBoost: number
  ): void {
    ctx.save();
    // Engine Lv. 2+: tiny red sport side badge behind front fender arch
    if (u.engine >= 2) {
      ctx.fillStyle = u.engine >= 5 ? '#facc15' : '#dc2626';
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.roundRect(ox + w * 0.655, oy + h * 0.435, w * 0.032, h * 0.034, 2);
      ctx.fill();
      ctx.stroke();
    }
    // Engine Lv. 4+: sleek carbon hood vent louver
    if (u.engine >= 4) {
      ctx.fillStyle = '#1d2128';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ox + w * 0.74, oy + h * 0.345);
      ctx.lineTo(ox + w * 0.82, oy + h * 0.37);
      ctx.lineTo(ox + w * 0.81, oy + h * 0.39);
      ctx.lineTo(ox + w * 0.73, oy + h * 0.365);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Engine Lv. 3+: subtle inner titanium/chrome exhaust glow (no protruding floating ring!)
    if (u.engine >= 3) {
      const exX = ox + w * 0.034;
      const exY = oy + h * 0.862;
      const exR = w * 0.011;
      const eg = ctx.createRadialGradient(exX, exY, 0.5, exX, exY, exR);
      if (u.engine >= 5) {
        // Subtle heat-blued titanium inner reflection on Lv. 5 TT RS
        eg.addColorStop(0, 'rgba(255, 190, 120, 0.48)');
        eg.addColorStop(0.6, 'rgba(96, 165, 250, 0.32)');
        eg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        eg.addColorStop(0, 'rgba(226, 232, 240, 0.35)');
        eg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(exX, exY, exR, 0, Math.PI * 2);
      ctx.fill();
    }
    // Turbo Lv. 2+: finned brushed-aluminum front-mount intercooler peeking in lower intake
    if (u.turbo >= 2) {
      const ix = ox + w * 0.945;
      const iy = oy + h * 0.725;
      const iw = w * 0.034;
      const ih = h * 0.135;
      ctx.fillStyle = '#b9c4cf';
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 0.8;
      ctx.fillRect(ix, iy, iw, ih);
      ctx.strokeRect(ix, iy, iw, ih);
      // Horizontal cooling fins
      ctx.strokeStyle = 'rgba(30,41,59,0.6)';
      ctx.lineWidth = 0.7;
      for (let f = 1; f <= 3; f++) {
        const fy = iy + (ih * f) / 4;
        ctx.beginPath();
        ctx.moveTo(ix + 1, fy);
        ctx.lineTo(ix + iw - 1, fy);
        ctx.stroke();
      }
      if (u.turbo >= 4 && turboBoost > 0.35) {
        ctx.fillStyle = `rgba(56,189,248,${(turboBoost * 0.45).toFixed(2)})`;
        ctx.fillRect(ix, iy, iw, ih);
      }
    }
    // Fuel Lv. 3+: anodized endurance ring around the round aluminum fuel cap
    if (u.fuel >= 3) {
      ctx.strokeStyle = u.fuel >= 5 ? '#eab308' : '#ef4444';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(ox + w * 0.201, oy + h * 0.354, w * 0.02, h * 0.056, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawWheel(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | undefined,
    cx: number,
    cy: number,
    diam: number,
    rotRad: number,
    tireLv = 1
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotRad);
    if (img && img.naturalWidth) {
      ctx.drawImage(img, -diam * 0.5, -diam * 0.5, diam, diam);
    } else {
      ctx.fillStyle = '#222';
      ctx.beginPath();
      ctx.arc(0, 0, diam * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b4bcc6';
      ctx.beginPath();
      ctx.arc(0, 0, diam * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tires Lv. 4+: crisp motorsport sidewall stripe arcs rotating with the wheel!
    if (tireLv >= 4) {
      ctx.strokeStyle = tireLv >= 5 ? '#facc15' : '#f8fafc';
      ctx.lineWidth = Math.max(1.6, diam * 0.032);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, diam * 0.435, -0.45, 0.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, diam * 0.435, Math.PI - 0.45, Math.PI + 0.45);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBrakeAssembly(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    wheelR: number,
    brakeLv: number,
    chassisAngle: number,
    isRear: boolean
  ): void {
    const discR = wheelR * (0.44 + brakeLv * 0.035);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(chassisAngle);

    // Rotor disc
    const isCarbon = brakeLv >= 5;
    ctx.fillStyle = isCarbon ? '#44464c' : '#9aa3ad';
    ctx.beginPath();
    ctx.arc(0, 0, discR, 0, Math.PI * 2);
    ctx.fill();

    // Inner hat
    ctx.fillStyle = '#252930';
    ctx.beginPath();
    ctx.arc(0, 0, discR * 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Drilled cross-holes (Lv. 2+)
    if (brakeLv >= 2) {
      ctx.fillStyle = '#22262c';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * discR * 0.72, Math.sin(a) * discR * 0.72, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Fixed caliper (visible through wheel spokes!)
    const caliperColor =
      brakeLv >= 5 ? '#eab308' :
      brakeLv >= 4 ? '#facc15' :
      brakeLv >= 3 ? '#dc2626' :
      brakeLv >= 2 ? '#b91c1c' :
      '#717780';

    const side = isRear ? 1 : -1;
    ctx.fillStyle = caliperColor;
    ctx.strokeStyle = '#1d1f24';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const calW = wheelR * (0.18 + brakeLv * 0.025);
    const calH = wheelR * (0.34 + brakeLv * 0.045);
    ctx.roundRect(side * (discR * 0.56) - calW * 0.5, -calH * 0.55, calW, calH, 3);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawSuspensionStrut(
    ctx: CanvasRenderingContext2D,
    top: { x: number; y: number },
    bottom: { x: number; y: number },
    suspLv: number,
    ppm: number
  ): void {
    const springColor =
      suspLv >= 5 ? '#f59e0b' :
      suspLv >= 4 ? '#22d3ee' :
      suspLv >= 3 ? '#e11d48' :
      suspLv >= 2 ? '#dc2626' :
      '#64748b';

    const dx = bottom.x - top.x;
    const dy = bottom.y - top.y;
    const len = Math.max(8, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;

    // Damper rod
    ctx.strokeStyle = '#20242c';
    ctx.lineWidth = Math.max(4, ppm * 0.12);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(bottom.x, bottom.y);
    ctx.stroke();

    // Coil spring zig-zag (tucked inside arch, subtle width)
    const coils = 4;
    const amp = ppm * (0.08 + suspLv * 0.008);
    ctx.strokeStyle = springColor;
    ctx.lineWidth = Math.max(1.8, ppm * (0.036 + suspLv * 0.006));
    ctx.beginPath();
    for (let i = 0; i <= coils * 2; i++) {
      const f = i / (coils * 2);
      const px = top.x + dx * f + (i > 0 && i < coils * 2 ? nx * (i % 2 === 0 ? amp : -amp) : 0);
      const py = top.y + dy * f + (i > 0 && i < coils * 2 ? ny * (i % 2 === 0 ? amp : -amp) : 0);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  private drawActiveFactorySpoiler(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    bodyW: number,
    extension: number
  ): void {
    const lift = extension * bodyW * 0.042;
    const lipW = bodyW * 0.11;
    // Struts
    ctx.strokeStyle = '#1f232a';
    ctx.lineWidth = Math.max(2, bodyW * 0.008);
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 6);
    ctx.lineTo(x + 2, y - lift);
    ctx.moveTo(x + lipW * 0.6, y + 4);
    ctx.lineTo(x + lipW * 0.55, y - lift);
    ctx.stroke();
    // Blade
    ctx.fillStyle = '#adb6c1';
    ctx.strokeStyle = '#1c1f24';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - lipW * 0.25, y - lift + 1);
    ctx.quadraticCurveTo(x + lipW * 0.4, y - lift - 4, x + lipW * 0.9, y - lift + 1);
    ctx.lineTo(x + lipW * 0.85, y - lift + 5);
    ctx.lineTo(x - lipW * 0.2, y - lift + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  private drawAnimatedScarf(
    ctx: CanvasRenderingContext2D,
    ax: number,
    ay: number,
    speedKmh: number,
    time: number,
    ppm: number
  ): void {
    const segLen = Math.max(3.5, ppm * 0.145);
    const wind = Math.min(1.6, 0.28 + speedKmh / 70);
    const baseThick = Math.max(3.5, ppm * 0.085);
    ctx.save();
    this.scarfPoints[0].x = ax;
    this.scarfPoints[0].y = ay;
    for (let i = 1; i < this.scarfPoints.length; i++) {
      const wave = Math.sin(time * (8 + wind * 8) - i * 0.9) * (1.8 + wind * 2.8);
      this.scarfPoints[i].x = this.scarfPoints[i - 1].x - segLen * (0.78 + wind * 0.26);
      this.scarfPoints[i].y = this.scarfPoints[i - 1].y + wave * 0.48 + (speedKmh < 8 ? 2.1 : 0.2);
    }

    // Tapered alternating red & white fluttering ribbon
    for (let i = 0; i < this.scarfPoints.length - 1; i++) {
      const p0 = this.scarfPoints[i];
      const p1 = this.scarfPoints[i + 1];
      const taper = 1 - i * 0.08;
      const w = baseThick * taper;
      ctx.strokeStyle = '#1f1b18';
      ctx.lineWidth = w + 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      ctx.strokeStyle = i % 2 === 0 ? '#dc2626' : '#f8fafc';
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawClosedSoftTop(
    ctx: CanvasRenderingContext2D,
    ox: number,
    oy: number,
    bodyW: number,
    bodyH: number
  ): void {
    ctx.save();
    ctx.fillStyle = '#1f2228';
    ctx.strokeStyle = '#0e1014';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox + TT_ANCHORS.roofBack.x * bodyW, oy + TT_ANCHORS.roofBack.y * bodyH);
    ctx.quadraticCurveTo(
      ox + TT_ANCHORS.roofPeak.x * bodyW,
      oy + TT_ANCHORS.roofPeak.y * bodyH - bodyH * 0.1,
      ox + TT_ANCHORS.windshieldTop.x * bodyW,
      oy + TT_ANCHORS.windshieldTop.y * bodyH
    );
    ctx.lineTo(ox + TT_ANCHORS.windshieldTop.x * bodyW - bodyW * 0.06, oy + TT_ANCHORS.roofBack.y * bodyH + bodyH * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle fabric ribs
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1.5;
    for (let r = 0.34; r <= 0.52; r += 0.09) {
      ctx.beginPath();
      ctx.moveTo(ox + r * bodyW, oy + TT_ANCHORS.roofPeak.y * bodyH + 2);
      ctx.lineTo(ox + (r - 0.02) * bodyW, oy + TT_ANCHORS.roofBack.y * bodyH + 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFallbackBody(
    ctx: CanvasRenderingContext2D,
    ox: number,
    oy: number,
    w: number,
    h: number,
    paintId: PaintId
  ): void {
    const p = getPaintSpec(paintId);
    const [r, g, b] = p.rgb;
    const shade = (f: number) =>
      `rgb(${Math.max(0, Math.min(255, Math.round(r * f)))},${Math.max(0, Math.min(255, Math.round(g * f)))},${Math.max(0, Math.min(255, Math.round(b * f)))})`;

    ctx.save();
    // Open dark cockpit tub behind beltline
    ctx.fillStyle = '#181c22';
    ctx.beginPath();
    ctx.moveTo(ox + w * 0.28, oy + h * 0.36);
    ctx.lineTo(ox + w * 0.62, oy + h * 0.36);
    ctx.lineTo(ox + w * 0.6, oy + h * 0.56);
    ctx.lineTo(ox + w * 0.28, oy + h * 0.56);
    ctx.closePath();
    ctx.fill();

    // Twin brushed aluminum roll hoops
    ctx.strokeStyle = '#d4dce4';
    ctx.lineWidth = Math.max(3, w * 0.014);
    for (const hx of [0.31, 0.37]) {
      ctx.beginPath();
      ctx.arc(ox + w * hx, oy + h * 0.33, w * 0.028, Math.PI, 0);
      ctx.stroke();
    }

    // Raked Audi TT 8J windshield frame & glass
    ctx.fillStyle = 'rgba(130, 172, 205, 0.65)';
    ctx.strokeStyle = '#232830';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(ox + w * 0.54, oy + h * 0.36);
    ctx.lineTo(ox + w * 0.615, oy + h * 0.08);
    ctx.lineTo(ox + w * 0.635, oy + h * 0.095);
    ctx.lineTo(ox + w * 0.69, oy + h * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main sculpted metallic TT Roadster body silhouette (with curved wheel arch cutouts)
    const grad = ctx.createLinearGradient(0, oy + h * 0.26, 0, oy + h * 0.84);
    grad.addColorStop(0, shade(1.28));
    grad.addColorStop(0.32, shade(1.06));
    grad.addColorStop(0.55, shade(0.84));
    grad.addColorStop(0.76, shade(0.95));
    grad.addColorStop(1, shade(0.56));

    const archR = w * TT_ANCHORS.wheelDiameterRatio * 0.56;
    const rxRear = ox + TT_ANCHORS.rearWheel.x * w;
    const rxFront = ox + TT_ANCHORS.frontWheel.x * w;
    const ry = oy + TT_ANCHORS.rearWheel.y * h;

    ctx.fillStyle = grad;
    ctx.strokeStyle = '#1b1d21';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    // Rear bumper -> trunk -> beltline -> hood -> front bumper
    ctx.moveTo(ox + w * 0.04, oy + h * 0.68);
    ctx.quadraticCurveTo(ox + w * 0.03, oy + h * 0.45, ox + w * 0.08, oy + h * 0.35);
    ctx.quadraticCurveTo(ox + w * 0.24, oy + h * 0.30, ox + w * 0.38, oy + h * 0.34);
    ctx.lineTo(ox + w * 0.68, oy + h * 0.35);
    ctx.quadraticCurveTo(ox + w * 0.88, oy + h * 0.36, ox + w * 0.96, oy + h * 0.54);
    ctx.quadraticCurveTo(ox + w * 0.97, oy + h * 0.72, ox + w * 0.92, oy + h * 0.78);
    // Front wheel arch cutout
    ctx.lineTo(rxFront + archR, ry + 4);
    ctx.arc(rxFront, ry + 4, archR, 0, Math.PI, true);
    // Side sill between wheels
    ctx.lineTo(rxRear + archR, ry + 4);
    // Rear wheel arch cutout
    ctx.arc(rxRear, ry + 4, archR, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp shoulder highlight line
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ox + w * 0.1, oy + h * 0.42);
    ctx.quadraticCurveTo(ox + w * 0.45, oy + h * 0.39, ox + w * 0.89, oy + h * 0.45);
    ctx.stroke();

    // Round brushed-alu TT fuel cap
    ctx.fillStyle = '#d8e0e8';
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(ox + w * 0.195, oy + h * 0.425, w * 0.022, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sculpted red taillight
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#4c0519';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(ox + w * 0.045, oy + h * 0.44);
    ctx.lineTo(ox + w * 0.115, oy + h * 0.46);
    ctx.lineTo(ox + w * 0.1, oy + h * 0.54);
    ctx.lineTo(ox + w * 0.042, oy + h * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Angled projector headlight
    ctx.fillStyle = '#eef6ff';
    ctx.strokeStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(ox + w * 0.84, oy + h * 0.45);
    ctx.lineTo(ox + w * 0.945, oy + h * 0.49);
    ctx.lineTo(ox + w * 0.935, oy + h * 0.545);
    ctx.lineTo(ox + w * 0.83, oy + h * 0.515);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Door seam & handle
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ox + w * 0.36, oy + h * 0.35);
    ctx.lineTo(ox + w * 0.36, oy + h * 0.72);
    ctx.moveTo(ox + w * 0.65, oy + h * 0.36);
    ctx.lineTo(ox + w * 0.65, oy + h * 0.72);
    ctx.stroke();
    ctx.fillStyle = shade(0.75);
    ctx.beginPath();
    ctx.roundRect(ox + w * 0.42, oy + h * 0.45, w * 0.055, h * 0.032, 4);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private localToScreen(
    origin: { x: number; y: number },
    rotRad: number,
    lx: number,
    ly: number
  ): { x: number; y: number } {
    const cos = Math.cos(rotRad);
    const sin = Math.sin(rotRad);
    return {
      x: origin.x + lx * cos - ly * sin,
      y: origin.y + lx * sin + ly * cos,
    };
  }
}
