import { ArrowLeft, CloudRain, Lock, Play, Trophy } from 'lucide-react';
import { BIOMES } from '../game/catalog';
import { soundEngine } from '../game/SoundEngine';
import type { BiomeId, SaveData } from '../game/types';

interface BiomeSelectProps {
  save: SaveData;
  onSelect: (id: BiomeId) => void;
  onUnlock: (id: BiomeId) => void;
  onBack: () => void;
  onPlay: (id: BiomeId) => void;
}

export function BiomeSelect({ save, onSelect, onUnlock, onBack, onPlay }: BiomeSelectProps) {
  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#161a20] text-white safe-area-hud">
      <div className="flex items-center justify-between pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg font-black tracking-wide">CHOISIR UN PARCOURS</h1>
            <p className="text-[10px] text-amber-300/85 uppercase tracking-wider">
              4 environnements — difficulté & gains progressifs
            </p>
          </div>
        </div>
        <div className="px-3 py-1 rounded-full bg-black/40 border border-amber-400/40 text-xs font-black text-amber-300">
          ★ {save.credits.toLocaleString('fr-FR')}
        </div>
      </div>

      <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3 min-h-0">
        {BIOMES.map((b) => {
          const unlocked = save.unlockedBiomes.includes(b.id);
          const selected = save.selectedBiome === b.id;
          const canAfford = save.credits >= b.unlockCost;
          const rec = save.records[b.id] || 0;

          return (
            <div
              key={b.id}
              onClick={() => {
                if (unlocked) {
                  soundEngine.playClick();
                  onSelect(b.id);
                }
              }}
              className={`relative rounded-2xl overflow-hidden border-2 flex flex-col justify-between p-3 cursor-pointer transition ${
                selected
                  ? 'border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.28)]'
                  : 'border-white/15 hover:border-white/30'
              }`}
              style={{
                background: `linear-gradient(180deg, ${b.skyTop} 0%, ${b.skyBottom} 58%, ${b.dirtEdge} 100%)`,
              }}
            >
              {/* Soft readability scrim */}
              <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/75 pointer-events-none" />

              <div className="relative flex items-start justify-between gap-1">
                <span className="px-2 py-0.5 rounded-full bg-black/50 text-[10px] font-black text-amber-300 backdrop-blur-sm">
                  ×{b.coinMultiplier.toFixed(2).replace(/\.00$/, '')} cr.
                </span>
                {b.hasRain && (
                  <span className="p-1 rounded-full bg-sky-500/35 border border-sky-300/40">
                    <CloudRain className="w-3.5 h-3.5 text-sky-200" />
                  </span>
                )}
              </div>

              <div className="relative space-y-1.5">
                <div>
                  <h2 className="text-base sm:text-lg font-black text-white hud-text-stroke-sm leading-tight">
                    {b.name}
                  </h2>
                  <p className="text-[10.5px] text-white/85 leading-snug">{b.subtitle}</p>
                </div>

                {unlocked ? (
                  <>
                    <div className="flex items-center gap-1 text-[11px] font-bold text-amber-200">
                      <Trophy className="w-3.5 h-3.5 text-amber-400" />
                      Record : {rec.toLocaleString('fr-FR')} m
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        soundEngine.playClick();
                        onPlay(b.id);
                      }}
                      className="w-full py-2 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 text-[#261602] font-black text-xs flex items-center justify-center gap-1.5 shadow active:scale-95 transition"
                    >
                      <Play className="w-3.5 h-3.5 fill-[#261602]" />
                      JOUER
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (canAfford) {
                        soundEngine.playStunt();
                        onUnlock(b.id);
                      }
                    }}
                    className={`w-full py-2 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition ${
                      canAfford
                        ? 'bg-emerald-500 text-black hover:bg-emerald-400 active:scale-95'
                        : 'bg-black/60 text-slate-300 border border-white/15'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Débloquer ★ {b.unlockCost.toLocaleString('fr-FR')}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
