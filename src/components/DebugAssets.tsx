import { useEffect, useRef, useState } from 'react';
import { ASSETS_MANIFEST } from '../game/assetsManifest';
import { loadAllAssets } from '../game/assetLoader';
import { CarRenderer, type LoadedAssets } from '../game/CarRenderer';
import { PAINTS, ROLLBARS, SPOILERS, WHEELS } from '../game/catalog';
import type { CosmeticLoadout, PaintId, RollbarId, RoofId, SpoilerId, WheelId } from '../game/types';

export function DebugAssets() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [assets, setAssets] = useState<LoadedAssets>({ images: {}, ready: false });
  const [paint, setPaint] = useState<PaintId>('silver');
  const [wheel, setWheel] = useState<WheelId>('stock');
  const [spoiler, setSpoiler] = useState<SpoilerId>('active');
  const [rollbar, setRollbar] = useState<RollbarId>('alu');
  const [roof, setRoof] = useState<RoofId>('open');
  const [brakeLv, setBrakeLv] = useState(3);
  const [suspLv, setSuspLv] = useState(3);
  const [engineLv, setEngineLv] = useState(5);
  const [turboLv, setTurboLv] = useState(4);
  const [nightFactor, setNightFactor] = useState(0);

  useEffect(() => {
    loadAllAssets().then(setAssets);
  }, []);

  useEffect(() => {
    if (!canvasRef.current || !assets.ready) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderer = new CarRenderer();
    let raf = 0;
    let t0 = performance.now();

    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Checkerboard transparency backdrop
      const sz = 16;
      for (let y = 0; y < h; y += sz) {
        for (let x = 0; x < w; x += sz) {
          ctx.fillStyle = ((x / sz + y / sz) | 0) % 2 === 0 ? '#2b3038' : '#3a414c';
          ctx.fillRect(x, y, sz, sz);
        }
      }

      const loadout: CosmeticLoadout = { wheel, spoiler, paint, rollbar, roof };
      ctx.save();
      ctx.translate(w * 0.5, h * 0.58);
      renderer.drawCar(
        ctx,
        assets,
        {
          x: 0,
          y: 0,
          angle: 0,
          vx: 0,
          vy: 0,
          rearWheel: { x: 0, y: 0, angle: -t * 1.4, grounded: true, compression: 0 },
          frontWheel: { x: 0, y: 0, angle: -t * 1.4, grounded: true, compression: 0 },
          headOffset: { x: 0, y: 0, angle: Math.sin(t * 2.5) * 0.06 },
          activeSpoilerExt: (Math.sin(t * 1.2) + 1) * 0.5,
          turboBoost: 0.4,
          rpm: 3200,
          gear: 2,
          speedKmh: 58,
          airborne: false,
        },
        loadout,
        { engine: engineLv, brakes: brakeLv, suspension: suspLv, tires: 5, turbo: turboLv, fuel: 5 },
        { pixelsPerMeter: Math.min(w / 5.4, h / 2.6), time: t, brakeActive: false, gasActive: true, nightFactor, showroomMode: true }
      );
      ctx.restore();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [assets, paint, wheel, spoiler, rollbar, roof, brakeLv, suspLv, engineLv, turboLv, nightFactor]);

  const entries = Object.entries(ASSETS_MANIFEST);

  return (
    <div className="w-full h-full overflow-y-auto bg-[#161a20] text-white p-5 space-y-6 select-text">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div>
          <h1 className="text-2xl font-black text-amber-300">Debug Assets — Hill Climb 07</h1>
          <p className="text-xs text-slate-400">
            {entries.length} assets dans <code>assetsManifest.ts</code> — fond damier pour vérifier la transparence
          </p>
        </div>
        <a href="./" className="px-3 py-1.5 rounded-lg bg-amber-400 text-black font-bold text-xs">
          Retour au jeu
        </a>
      </div>

      {/* Live assembled car check */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">TT 8J Assemblée (recoloration, roues, freins, ressorts, ailerons)</h2>
        <canvas ref={canvasRef} className="w-full h-64 rounded-xl border border-white/15" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400">Peinture</span>
            <select value={paint} onChange={(e) => setPaint(e.target.value as PaintId)} className="w-full bg-slate-800 rounded p-1.5">
              {PAINTS.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Jante</span>
            <select value={wheel} onChange={(e) => setWheel(e.target.value as WheelId)} className="w-full bg-slate-800 rounded p-1.5">
              {WHEELS.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Aileron</span>
            <select value={spoiler} onChange={(e) => setSpoiler(e.target.value as SpoilerId)} className="w-full bg-slate-800 rounded p-1.5">
              {SPOILERS.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Arceaux / Capote</span>
            <div className="flex gap-1">
              <select value={rollbar} onChange={(e) => setRollbar(e.target.value as RollbarId)} className="w-1/2 bg-slate-800 rounded p-1.5">
                {ROLLBARS.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
              <select value={roof} onChange={(e) => setRoof(e.target.value as RoofId)} className="w-1/2 bg-slate-800 rounded p-1.5">
                <option value="open">Ouverte</option>
                <option value="closed">Fermée</option>
              </select>
            </div>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Freins Lv.{brakeLv}</span>
            <input type="range" min={1} max={5} value={brakeLv} onChange={(e) => setBrakeLv(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Suspensions Lv.{suspLv}</span>
            <input type="range" min={1} max={5} value={suspLv} onChange={(e) => setSuspLv(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Moteur Lv.{engineLv}</span>
            <input type="range" min={1} max={5} value={engineLv} onChange={(e) => setEngineLv(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Turbo Lv.{turboLv}</span>
            <input type="range" min={1} max={5} value={turboLv} onChange={(e) => setTurboLv(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Cycle Nuit ({Math.round(nightFactor * 100)}%)</span>
            <input type="range" min={0} max={1} step={0.05} value={nightFactor} onChange={(e) => setNightFactor(Number(e.target.value))} className="w-full" />
          </label>
        </div>
      </section>

      {/* Sprite sheet checkerboard grid */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Sprites détourés ({entries.length})</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {entries.map(([key, meta]) => (
            <div key={key} className="rounded-lg border border-white/10 overflow-hidden bg-slate-900">
              <div
                className="h-28 flex items-center justify-center p-2"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #2d333b 25%, transparent 25%), linear-gradient(-45deg, #2d333b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2d333b 75%), linear-gradient(-45deg, transparent 75%, #2d333b 75%)',
                  backgroundSize: '16px 16px',
                  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                }}
              >
                <img src={meta.url} alt={key} className="max-w-full max-h-full object-contain" />
              </div>
              <div className="px-2 py-1 text-[11px] bg-black/50 flex justify-between">
                <span className="font-mono text-amber-200 truncate">{key}</span>
                <span className="text-slate-400">{meta.width}×{meta.height}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
