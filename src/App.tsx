import { useCallback, useEffect, useRef, useState } from 'react';
import { Map as MapIcon, Play, RotateCcw, Volume2, VolumeX, Wrench } from 'lucide-react';
import { BiomeSelect } from './components/BiomeSelect';
import { DebugAssets } from './components/DebugAssets';
import { Garage } from './components/Garage';
import { HUD } from './components/HUD';
import { RotateOverlay } from './components/RotateOverlay';
import { RunSummary } from './components/RunSummary';
import { loadAllAssets } from './game/assetLoader';
import type { LoadedAssets } from './game/CarRenderer';
import { getBiomeSpec } from './game/catalog';
import { GameEngine } from './game/GameEngine';
import { soundEngine } from './game/SoundEngine';
import { loadSave, persistSave } from './game/storage';
import type { BiomeId, HudSnapshot, RunSummaryData, SaveData } from './game/types';

function MainApp() {
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [assets, setAssets] = useState<LoadedAssets>({ images: {}, ready: false });
  const [screen, setScreen] = useState<'menu' | 'playing' | 'paused' | 'gameover' | 'garage' | 'biomes'>('menu');
  const [summary, setSummary] = useState<RunSummaryData | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    mode: 'menu',
    biome: save.selectedBiome,
    distance: 0,
    record: save.records[save.selectedBiome] || 0,
    newRecord: false,
    speedKmh: 0,
    rpm: 900,
    gear: 1,
    fuel: 1,
    fuelLow: false,
    turboBoost: 0,
    hasTurboGauge: save.upgrades.turbo >= 2,
    runCoins: 0,
    runParts: 0,
    totalCredits: save.credits,
    totalParts: save.parts,
    gasPressed: false,
    brakePressed: false,
    gameOverReason: null,
    stunts: [],
    airborne: false,
    activePopup: null,
    muted: save.muted,
  }));

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  const commitSave = useCallback((next: SaveData) => {
    setSave(next);
    persistSave(next);
    engineRef.current?.updateSave(next);
  }, []);

  // Load assets once
  useEffect(() => {
    loadAllAssets().then((loaded) => {
      setAssets(loaded);
      engineRef.current?.setAssets(loaded);
    });
  }, []);

  // Initialize GameEngine once canvas mounts
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    soundEngine.setMuted(saveRef.current.muted);

    const engine = new GameEngine(
      canvas,
      assets,
      saveRef.current,
      (snap) => setHud(snap),
      (runSummary) => {
        const cur = saveRef.current;
        const nextCredits = cur.credits + runSummary.totalEarned;
        const nextParts = cur.parts + runSummary.partsCollected;
        const nextRecords = {
          ...cur.records,
          [runSummary.biome]: Math.max(cur.records[runSummary.biome] || 0, runSummary.distance),
        };
        const updated: SaveData = {
          ...cur,
          credits: nextCredits,
          parts: nextParts,
          records: nextRecords,
        };
        commitSave(updated);
        setSummary(runSummary);
        setScreen('gameover');
      }
    );
    engineRef.current = engine;
    engine.startLoop();

    return () => {
      engine.stopLoop();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync mode into GameEngine
  useEffect(() => {
    engineRef.current?.setMode(screen);
  }, [screen]);

  // Auto-pause if device rotates to portrait during play
  useEffect(() => {
    const mq = window.matchMedia('(orientation: portrait)');
    const onOrient = () => {
      if (mq.matches && screen === 'playing') {
        setScreen('paused');
      }
    };
    mq.addEventListener?.('change', onOrient);
    return () => mq.removeEventListener?.('change', onOrient);
  }, [screen]);

  // Keyboard bonus controls for PC testing: D / ArrowRight = Gas, A / ArrowLeft = Brake, R = Restart, Space = Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (screen === 'playing') {
        if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          soundEngine.unlock();
          engineRef.current?.setInput({ gas: true });
        } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
          soundEngine.unlock();
          engineRef.current?.setInput({ brake: true });
        } else if (e.code === 'Space') {
          e.preventDefault();
          setScreen('paused');
        } else if (e.code === 'KeyR') {
          startRun();
        }
      } else if (screen === 'paused' && e.code === 'Space') {
        e.preventDefault();
        setScreen('playing');
      } else if (screen === 'gameover' && (e.code === 'KeyR' || e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        startRun();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        engineRef.current?.setInput({ gas: false });
      } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        engineRef.current?.setInput({ brake: false });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  const startRun = useCallback((biomeId?: BiomeId) => {
    soundEngine.unlock();
    soundEngine.playClick();
    const targetBiome = biomeId || saveRef.current.selectedBiome;
    if (biomeId && biomeId !== saveRef.current.selectedBiome) {
      commitSave({ ...saveRef.current, selectedBiome: biomeId });
    }
    setSummary(null);
    setScreen('playing');
    engineRef.current?.startRun(targetBiome);
  }, [commitSave]);

  const toggleMute = useCallback(() => {
    soundEngine.unlock();
    const next = { ...saveRef.current, muted: !saveRef.current.muted };
    commitSave(next);
  }, [commitSave]);

  const handleUnlockBiome = useCallback((id: BiomeId) => {
    const spec = getBiomeSpec(id);
    const cur = saveRef.current;
    if (cur.unlockedBiomes.includes(id) || cur.credits < spec.unlockCost) return;
    commitSave({
      ...cur,
      credits: cur.credits - spec.unlockCost,
      unlockedBiomes: [...cur.unlockedBiomes, id],
      selectedBiome: id,
    });
  }, [commitSave]);

  const currentBiome = getBiomeSpec(save.selectedBiome);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#1b1f26]">
      {/* Main live 2D Canvas (always mounted for seamless menu -> play transition) */}
      <canvas ref={canvasRef} className="w-full h-full block" />

      {/* Main Menu Overlay */}
      {screen === 'menu' && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 safe-area-hud bg-gradient-to-b from-black/25 via-transparent to-black/45">
          {/* Top bar */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white hud-text-stroke leading-none">
                HILL CLIMB 07
              </h1>
              <div className="mt-1 inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-black/50 border border-amber-300/40 text-[11px] font-bold text-amber-200 tracking-wider uppercase backdrop-blur-sm">
                TT Climb 8J • {currentBiome.name}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="px-3 py-1.5 rounded-full bg-black/55 border border-amber-400/45 text-xs sm:text-sm font-black text-amber-300 backdrop-blur-sm">
                ★ {save.credits.toLocaleString('fr-FR')}
              </div>
              <div className="px-2.5 py-1.5 rounded-full bg-black/55 border border-sky-400/35 text-xs font-black text-sky-300 backdrop-blur-sm">
                ⚙ {save.parts}
              </div>
              <button
                type="button"
                onClick={toggleMute}
                aria-label="Audio"
                className="w-9 h-9 rounded-full bg-black/55 border border-white/25 flex items-center justify-center text-white backdrop-blur-sm active:scale-95 transition"
              >
                {save.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Bottom action bar */}
          <div className="flex items-end justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setScreen('garage');
                }}
                className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-[#262b34]/90 hover:bg-[#313844] active:scale-95 border-2 border-white/25 text-white font-black text-sm shadow-xl backdrop-blur-sm transition"
              >
                <Wrench className="w-4 h-4 text-amber-300" />
                GARAGE
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setScreen('biomes');
                }}
                className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-[#262b34]/90 hover:bg-[#313844] active:scale-95 border-2 border-white/25 text-white font-black text-sm shadow-xl backdrop-blur-sm transition"
              >
                <MapIcon className="w-4 h-4 text-sky-300" />
                PARCOURS
              </button>
            </div>

            <button
              type="button"
              onClick={() => startRun()}
              className="flex items-center gap-2.5 px-7 sm:px-9 py-3.5 rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 hover:from-amber-200 hover:to-amber-500 active:scale-95 border-2 border-[#fff3c4] text-[#281602] font-black text-lg sm:text-xl tracking-wide shadow-[0_10px_28px_rgba(245,158,11,0.45)] transition"
            >
              <Play className="w-5 h-5 fill-[#281602]" />
              JOUER
            </button>
          </div>
        </div>
      )}

      {/* Active Playing HUD */}
      {screen === 'playing' && (
        <HUD
          hud={hud}
          onInputChange={(patch) => {
            soundEngine.unlock();
            engineRef.current?.setInput(patch);
          }}
          onPause={() => {
            soundEngine.playClick();
            setScreen('paused');
          }}
          onToggleMute={toggleMute}
        />
      )}

      {/* Pause Overlay */}
      {screen === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-xs rounded-2xl border-2 border-white/20 bg-[#20242c]/95 p-5 text-center shadow-2xl space-y-3">
            <h2 className="text-2xl font-black tracking-wide hud-text-stroke">PAUSE</h2>
            <p className="text-xs text-slate-300">
              {currentBiome.name} — {hud.distance} m
            </p>
            <div className="grid grid-cols-1 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setScreen('playing');
                }}
                className="w-full py-2.5 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 text-[#261602] font-black text-sm flex items-center justify-center gap-2 shadow"
              >
                <Play className="w-4 h-4 fill-[#261602]" />
                Reprendre
              </button>
              <button
                type="button"
                onClick={() => startRun()}
                className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Recommencer
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setScreen('garage')}
                  className="py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold"
                >
                  Garage
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('menu')}
                  className="py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold"
                >
                  Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Run Summary */}
      {screen === 'gameover' && summary && (
        <RunSummary
          summary={summary}
          onRetry={() => startRun()}
          onOpenGarage={() => setScreen('garage')}
          onOpenBiomes={() => setScreen('biomes')}
        />
      )}

      {/* Interactive Garage */}
      {screen === 'garage' && (
        <Garage
          save={save}
          assets={assets}
          onUpdateSave={commitSave}
          onBack={() => setScreen('menu')}
          onPlay={() => startRun()}
        />
      )}

      {/* Biome Selector */}
      {screen === 'biomes' && (
        <BiomeSelect
          save={save}
          onSelect={(id) => commitSave({ ...save, selectedBiome: id })}
          onUnlock={handleUnlockBiome}
          onBack={() => setScreen('menu')}
          onPlay={(id) => startRun(id)}
        />
      )}

      {/* Mandatory Landscape Overlay for iPhone portrait */}
      <RotateOverlay />
    </div>
  );
}

export default function App() {
  const isDebugAssets =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('debug') === 'assets';

  if (isDebugAssets) return <DebugAssets />;
  return <MainApp />;
}
