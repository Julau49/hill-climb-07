import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Lock, Palette, Play, Wrench } from 'lucide-react';
import { CarRenderer, type LoadedAssets } from '../game/CarRenderer';
import {
  PAINTS,
  ROLLBARS,
  ROOFS,
  SPOILERS,
  UPGRADE_ORDER,
  UPGRADES,
  WHEELS,
} from '../game/catalog';
import { soundEngine } from '../game/SoundEngine';
import type {
  PaintId,
  RollbarId,
  RoofId,
  SaveData,
  SpoilerId,
  UpgradeKey,
  WheelId,
} from '../game/types';

interface GarageProps {
  save: SaveData;
  assets: LoadedAssets;
  onUpdateSave: (next: SaveData) => void;
  onBack: () => void;
  onPlay: () => void;
}

type GarageTab = 'mech' | 'style';
type StyleSection = 'wheels' | 'spoilers' | 'paint' | 'details';

export function Garage({ save, assets, onUpdateSave, onBack, onPlay }: GarageProps) {
  const [tab, setTab] = useState<GarageTab>('mech');
  const [styleSection, setStyleSection] = useState<StyleSection>('wheels');
  const [previewItem, setPreviewItem] = useState<{
    category: 'wheel' | 'spoiler' | 'paint' | 'rollbar' | 'roof';
    id: string;
    name: string;
    price: number;
    partsPrice: number;
  } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef(new CarRenderer());

  // Display loadout overlays any unpurchased previewed cosmetic cleanly
  const displayLoadout = previewItem
    ? { ...save.loadout, [previewItem.category]: previewItem.id }
    : save.loadout;

  // Interactive showroom bounce / rev state
  const animRef = useRef({
    squash: 0,
    squashVel: 0,
    pressing: false,
    revShake: 0,
    spoilerExt: 0.45,
    wheelAngle: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = animRef.current;

      // Spring physics for interactive suspension press
      const targetSquash = st.pressing ? 16 : 0;
      const force = (targetSquash - st.squash) * 180;
      st.squashVel = (st.squashVel + force * dt) * Math.pow(0.08, dt);
      st.squash += st.squashVel * dt;
      st.revShake = Math.max(0, st.revShake - dt * 16);
      st.spoilerExt = displayLoadout.spoiler === 'active' ? (Math.sin(now * 0.0018) + 1) * 0.5 : 1;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Lit showroom backdrop with smooth floor horizon
      const floorY = h * 0.64;
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#181e27');
      bg.addColorStop(0.62, '#2a3340');
      bg.addColorStop(0.65, '#191d24');
      bg.addColorStop(1, '#0e1116');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Soft studio ceiling glow behind the car (no hard clipped rectangle!)
      const spot = ctx.createRadialGradient(w * 0.5, floorY * 0.65, 16, w * 0.5, floorY * 0.72, Math.max(w, h) * 0.55);
      spot.addColorStop(0, 'rgba(255, 240, 200, 0.24)');
      spot.addColorStop(0.45, 'rgba(180, 205, 240, 0.08)');
      spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, w, h);

      // Subtle glossy showroom podium ring
      ctx.strokeStyle = 'rgba(255, 232, 175, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, floorY + 20, Math.min(w * 0.44, 240), 26, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Ground contact shadow
      const ppmShow = Math.min(w / 5.0, h / 2.25);
      ctx.fillStyle = 'rgba(0,0,0,0.58)';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, floorY + 20, ppmShow * 2.15, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      const sx = st.revShake > 0.2 ? (Math.random() - 0.5) * st.revShake : 0;
      const sy = st.revShake > 0.2 ? (Math.random() - 0.5) * st.revShake * 0.5 : 0;

      ctx.save();
      ctx.translate(w * 0.5 + sx, floorY - ppmShow * 0.42 + sy);
      rendererRef.current.drawCar(
        ctx,
        assets,
        {
          x: 0,
          y: 0,
          angle: 0,
          vx: 0,
          vy: 0,
          rearWheel: { x: 0, y: 0, angle: st.wheelAngle, grounded: true, compression: st.squash * 0.01 },
          frontWheel: { x: 0, y: 0, angle: st.wheelAngle, grounded: true, compression: st.squash * 0.01 },
          headOffset: { x: 0, y: 0, angle: st.revShake > 0.5 ? -0.09 : Math.sin(now * 0.002) * 0.025 },
          activeSpoilerExt: st.spoilerExt,
          turboBoost: 0,
          rpm: 900,
          gear: 1,
          speedKmh: 0,
          airborne: false,
        },
        displayLoadout,
        save.upgrades,
        {
          pixelsPerMeter: ppmShow,
          time: now / 1000,
          brakeActive: st.pressing,
          gasActive: st.revShake > 0.5,
          showroomMode: true,
          bodySquash: st.squash,
        }
      );
      ctx.restore();

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [assets, displayLoadout, save.upgrades]);

  const handleCarPointerDown = () => {
    animRef.current.pressing = true;
    animRef.current.revShake = 6;
    if (save.upgrades.engine >= 3) {
      rendererRef.current.triggerExhaustFlame();
    }
    soundEngine.playRevBlip(save.upgrades.engine, save.upgrades.turbo);
  };

  const handleCarPointerUp = () => {
    animRef.current.pressing = false;
  };

  const buyUpgrade = (key: UpgradeKey) => {
    const lv = save.upgrades[key];
    if (lv >= 5) return;
    const cost = UPGRADES[key].costs[lv];
    if (save.credits < cost) return;
    soundEngine.playStunt();
    animRef.current.revShake = 8;
    if (key === 'engine' || key === 'turbo') rendererRef.current.triggerExhaustFlame();
    onUpdateSave({
      ...save,
      credits: save.credits - cost,
      upgrades: { ...save.upgrades, [key]: lv + 1 },
    });
  };

  const confirmPreviewPurchase = () => {
    if (!previewItem) return;
    const { category, id, price, partsPrice } = previewItem;
    if (save.credits < price || save.parts < partsPrice) return;
    soundEngine.playStunt();
    animRef.current.revShake = 6;

    if (category === 'wheel') {
      const wid = id as WheelId;
      onUpdateSave({
        ...save,
        credits: save.credits - price,
        parts: save.parts - partsPrice,
        unlocked: { ...save.unlocked, wheels: [...save.unlocked.wheels, wid] },
        loadout: { ...save.loadout, wheel: wid },
      });
    } else if (category === 'spoiler') {
      const sid = id as SpoilerId;
      onUpdateSave({
        ...save,
        credits: save.credits - price,
        parts: save.parts - partsPrice,
        unlocked: { ...save.unlocked, spoilers: [...save.unlocked.spoilers, sid] },
        loadout: { ...save.loadout, spoiler: sid },
      });
    } else if (category === 'paint') {
      const pid = id as PaintId;
      onUpdateSave({
        ...save,
        credits: save.credits - price,
        unlocked: { ...save.unlocked, paints: [...save.unlocked.paints, pid] },
        loadout: { ...save.loadout, paint: pid },
      });
    } else if (category === 'rollbar') {
      const rid = id as RollbarId;
      onUpdateSave({
        ...save,
        credits: save.credits - price,
        unlocked: { ...save.unlocked, rollbars: [...save.unlocked.rollbars, rid] },
        loadout: { ...save.loadout, rollbar: rid },
      });
    } else if (category === 'roof') {
      const rfid = id as RoofId;
      onUpdateSave({
        ...save,
        credits: save.credits - price,
        unlocked: { ...save.unlocked, roofs: [...save.unlocked.roofs, rfid] },
        loadout: { ...save.loadout, roof: rfid },
      });
    }
    setPreviewItem(null);
  };

  const selectWheel = (id: WheelId) => {
    const spec = WHEELS.find((w) => w.id === id)!;
    const owned = save.unlocked.wheels.includes(id);
    soundEngine.playClick();
    if (owned) {
      setPreviewItem(null);
      onUpdateSave({ ...save, loadout: { ...save.loadout, wheel: id } });
      return;
    }
    setPreviewItem({ category: 'wheel', id, name: spec.name, price: spec.price, partsPrice: spec.partsPrice });
  };

  const selectSpoiler = (id: SpoilerId) => {
    const spec = SPOILERS.find((s) => s.id === id)!;
    const owned = save.unlocked.spoilers.includes(id);
    soundEngine.playClick();
    if (owned) {
      setPreviewItem(null);
      onUpdateSave({ ...save, loadout: { ...save.loadout, spoiler: id } });
      return;
    }
    setPreviewItem({ category: 'spoiler', id, name: spec.name, price: spec.price, partsPrice: spec.partsPrice });
  };

  const selectPaint = (id: PaintId) => {
    const spec = PAINTS.find((p) => p.id === id)!;
    const owned = save.unlocked.paints.includes(id);
    soundEngine.playClick();
    if (owned) {
      setPreviewItem(null);
      onUpdateSave({ ...save, loadout: { ...save.loadout, paint: id } });
      return;
    }
    setPreviewItem({ category: 'paint', id, name: spec.name, price: spec.price, partsPrice: 0 });
  };

  const selectRollbar = (id: RollbarId) => {
    const spec = ROLLBARS.find((r) => r.id === id)!;
    const owned = save.unlocked.rollbars.includes(id);
    soundEngine.playClick();
    if (owned) {
      setPreviewItem(null);
      onUpdateSave({ ...save, loadout: { ...save.loadout, rollbar: id } });
      return;
    }
    setPreviewItem({ category: 'rollbar', id, name: spec.name, price: spec.price, partsPrice: 0 });
  };

  const selectRoof = (id: RoofId) => {
    const spec = ROOFS.find((r) => r.id === id)!;
    const owned = save.unlocked.roofs.includes(id);
    soundEngine.playClick();
    if (owned) {
      setPreviewItem(null);
      onUpdateSave({ ...save, loadout: { ...save.loadout, roof: id } });
      return;
    }
    setPreviewItem({ category: 'roof', id, name: spec.name, price: spec.price, partsPrice: 0 });
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#161a20] text-white safe-area-hud">
      {/* Header bar */}
      <div className="flex items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-base sm:text-lg font-black leading-none tracking-wide text-white">
              GARAGE AUDI TT 8J
            </h1>
            <p className="text-[10px] text-amber-300/85 uppercase tracking-wider mt-0.5">
              Tape la voiture pour faire vrombir
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="px-2.5 py-1 rounded-full bg-black/40 border border-amber-400/40 text-xs font-black text-amber-300">
            ★ {save.credits.toLocaleString('fr-FR')}
          </div>
          <div className="px-2.5 py-1 rounded-full bg-black/40 border border-sky-400/35 text-xs font-black text-sky-300">
            ⚙ {save.parts}
          </div>
          <button
            type="button"
            onClick={onPlay}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-b from-amber-400 to-amber-600 text-[#261602] font-black text-xs shadow-lg active:scale-95 transition"
          >
            <Play className="w-3.5 h-3.5 fill-[#261602]" />
            ROULER
          </button>
        </div>
      </div>

      {/* Main split landscape layout: Showroom left | Upgrade panel right */}
      <div className="flex-1 min-h-0 flex flex-row gap-3">
        {/* Interactive Showroom Canvas */}
        <div className="relative flex-1 min-w-0 rounded-2xl overflow-hidden border border-white/15 shadow-inner">
          <canvas
            ref={canvasRef}
            onPointerDown={handleCarPointerDown}
            onPointerUp={handleCarPointerUp}
            onPointerLeave={handleCarPointerUp}
            onPointerCancel={handleCarPointerUp}
            className="w-full h-full block cursor-pointer touch-none"
          />
          <div className="absolute left-3 bottom-2.5 flex items-center gap-1.5 text-[10px] text-slate-300/90 pointer-events-none bg-black/45 px-2 py-0.5 rounded-full">
            <span>{PAINTS.find((p) => p.id === displayLoadout.paint)?.name}</span>
            <span>•</span>
            <span>{WHEELS.find((w) => w.id === displayLoadout.wheel)?.name}</span>
          </div>

          {/* Explicit Preview -> Confirm Purchase Bar (never auto-buys on first click!) */}
          {previewItem && (() => {
            const canBuy = save.credits >= previewItem.price && save.parts >= previewItem.partsPrice;
            return (
              <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/75 border border-amber-400/55 backdrop-blur-md shadow-lg">
                <div className="min-w-0">
                  <div className="text-[9px] uppercase tracking-wider font-bold text-amber-300">
                    Aperçu (non acheté)
                  </div>
                  <div className="text-xs font-black text-white truncate">{previewItem.name}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-slate-200 transition"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    disabled={!canBuy}
                    onClick={confirmPreviewPurchase}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black transition ${
                      canBuy
                        ? 'bg-amber-400 hover:bg-amber-300 text-[#261602] active:scale-95'
                        : 'bg-white/10 text-slate-400 border border-white/15 cursor-not-allowed'
                    }`}
                  >
                    Acheter ★ {previewItem.price.toLocaleString('fr-FR')}
                    {previewItem.partsPrice > 0 ? ` • ⚙ ${previewItem.partsPrice}` : ''}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Right Controls Panel */}
        <div className="w-[46%] max-w-[390px] flex flex-col min-h-0 rounded-2xl bg-[#1f242d] border border-white/10 p-2.5">
          {/* Tabs */}
          <div className="grid grid-cols-2 gap-1.5 mb-2.5">
            <button
              type="button"
              onClick={() => {
                setPreviewItem(null);
                setTab('mech');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-black transition ${
                tab === 'mech'
                  ? 'bg-amber-400 text-[#261602] shadow'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              Mécanique
            </button>
            <button
              type="button"
              onClick={() => setTab('style')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-black transition ${
                tab === 'style'
                  ? 'bg-amber-400 text-[#261602] shadow'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              Esthétique
            </button>
          </div>

          {tab === 'mech' ? (
            <div className="flex-1 overflow-y-auto pr-1 space-y-2">
              {UPGRADE_ORDER.map((key) => {
                const spec = UPGRADES[key];
                const lv = save.upgrades[key];
                const isMax = lv >= 5;
                const cost = isMax ? 0 : spec.costs[lv];
                const canAfford = !isMax && save.credits >= cost;
                return (
                  <div
                    key={key}
                    className="rounded-xl bg-black/25 border border-white/10 p-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black text-white">{spec.label}</span>
                        <span className="text-[10px] font-bold text-amber-300">
                          {spec.tierNames[lv - 1]}
                        </span>
                      </div>
                      {/* Level bars */}
                      <div className="flex gap-1 mt-1.5">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <span
                            key={n}
                            className={`h-2 flex-1 rounded-sm ${
                              n <= lv
                                ? 'bg-gradient-to-r from-amber-400 to-yellow-300'
                                : 'bg-white/10'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-[9.5px] text-slate-400 mt-1 truncate">{spec.shortDesc}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => buyUpgrade(key)}
                      className={`shrink-0 w-[68px] py-2 rounded-lg text-[10px] font-black transition ${
                        isMax
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                          : canAfford
                            ? 'bg-amber-400 text-[#261602] hover:bg-amber-300 active:scale-95'
                            : 'bg-white/5 text-slate-500 border border-white/10'
                      }`}
                    >
                      {isMax ? 'MAX' : `★ ${cost}`}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col">
              {/* Sub-navigation */}
              <div className="grid grid-cols-4 gap-1 mb-2">
                {(
                  [
                    ['wheels', 'Jantes'],
                    ['spoilers', 'Ailerons'],
                    ['paint', 'Peinture'],
                    ['details', 'Détails'],
                  ] as [StyleSection, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setStyleSection(id)}
                    className={`py-1.5 rounded-lg text-[10px] font-bold transition ${
                      styleSection === id
                        ? 'bg-white/20 text-white'
                        : 'bg-white/5 text-slate-400 hover:bg-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto pr-1 space-y-2">
                {styleSection === 'wheels' &&
                  WHEELS.map((w) => {
                    const owned = save.unlocked.wheels.includes(w.id);
                    const equipped = save.loadout.wheel === w.id;
                    const canBuy = save.credits >= w.price && save.parts >= w.partsPrice;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => selectWheel(w.id)}
                        className={`w-full rounded-xl p-2 border flex items-center justify-between text-left transition ${
                          equipped
                            ? 'bg-amber-400/15 border-amber-400'
                            : 'bg-black/25 border-white/10 hover:bg-white/5'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={assets.images[w.assetKey]?.src || `./assets/wheels/wheel-${w.id}.png`}
                            alt={w.name}
                            className="w-10 h-10 object-contain shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-black truncate">{w.name}</div>
                            {!owned && (
                              <div className="text-[10px] text-amber-300 font-bold">
                                ★ {w.price} {w.partsPrice > 0 ? `• ⚙ ${w.partsPrice}` : ''}
                              </div>
                            )}
                          </div>
                        </div>
                        <span className="shrink-0 text-[10px] font-black px-2 py-1 rounded-md bg-white/10">
                          {equipped ? (
                            <Check className="w-3.5 h-3.5 text-amber-300" />
                          ) : owned ? (
                            'Mettre'
                          ) : canBuy ? (
                            'Acheter'
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </span>
                      </button>
                    );
                  })}

                {styleSection === 'spoilers' &&
                  SPOILERS.map((s) => {
                    const owned = save.unlocked.spoilers.includes(s.id);
                    const equipped = save.loadout.spoiler === s.id;
                    const canBuy = save.credits >= s.price && save.parts >= s.partsPrice;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => selectSpoiler(s.id)}
                        className={`w-full rounded-xl p-2.5 border flex items-center justify-between text-left transition ${
                          equipped
                            ? 'bg-amber-400/15 border-amber-400'
                            : 'bg-black/25 border-white/10 hover:bg-white/5'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-black">{s.name}</div>
                          <div className="text-[10px] text-slate-400">
                            Appui aéro ×{s.downforceFactor.toFixed(2)}
                            {!owned ? ` • ★ ${s.price}${s.partsPrice ? ` • ⚙ ${s.partsPrice}` : ''}` : ''}
                          </div>
                        </div>
                        <span className="text-[10px] font-black px-2 py-1 rounded-md bg-white/10">
                          {equipped ? (
                            <Check className="w-3.5 h-3.5 text-amber-300" />
                          ) : owned ? (
                            'Mettre'
                          ) : canBuy ? (
                            'Acheter'
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </span>
                      </button>
                    );
                  })}

                {styleSection === 'paint' && (
                  <div className="grid grid-cols-2 gap-2">
                    {PAINTS.map((p) => {
                      const owned = save.unlocked.paints.includes(p.id);
                      const equipped = save.loadout.paint === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => selectPaint(p.id)}
                          className={`rounded-xl p-2 border flex items-center gap-2 text-left transition ${
                            equipped
                              ? 'bg-amber-400/15 border-amber-400'
                              : 'bg-black/25 border-white/10 hover:bg-white/5'
                          }`}
                        >
                          <span
                            className="w-7 h-7 rounded-full border-2 border-white/30 shrink-0 shadow"
                            style={{ backgroundColor: p.swatch }}
                          />
                          <div className="min-w-0">
                            <div className="text-[10.5px] font-black truncate">{p.name}</div>
                            <div className="text-[9.5px] text-amber-300 font-bold">
                              {equipped ? 'Équipée' : owned ? 'Possédée' : `★ ${p.price}`}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {styleSection === 'details' && (
                  <div className="space-y-3">
                    <div>
                      <div className="text-[10px] uppercase font-bold text-slate-400 mb-1.5">
                        Finition des arceaux
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {ROLLBARS.map((r) => {
                          const owned = save.unlocked.rollbars.includes(r.id);
                          const equipped = save.loadout.rollbar === r.id;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => selectRollbar(r.id)}
                              className={`rounded-xl p-2 border text-center transition ${
                                equipped ? 'bg-amber-400/15 border-amber-400' : 'bg-black/25 border-white/10'
                              }`}
                            >
                              <span
                                className="inline-block w-5 h-5 rounded-full border border-white/30 mb-1"
                                style={{ backgroundColor: r.swatch }}
                              />
                              <div className="text-[10px] font-black">{r.name}</div>
                              <div className="text-[9px] text-amber-300">
                                {equipped ? 'Actif' : owned ? 'OK' : `★ ${r.price}`}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-slate-400 mb-1.5">
                        Toit Roadster
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {ROOFS.map((r) => {
                          const owned = save.unlocked.roofs.includes(r.id);
                          const equipped = save.loadout.roof === r.id;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => selectRoof(r.id)}
                              className={`rounded-xl p-2.5 border text-center transition ${
                                equipped ? 'bg-amber-400/15 border-amber-400' : 'bg-black/25 border-white/10'
                              }`}
                            >
                              <div className="text-xs font-black">{r.name}</div>
                              <div className="text-[10px] text-amber-300 font-bold mt-0.5">
                                {equipped ? 'Actif' : owned ? 'OK' : `★ ${r.price}`}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
