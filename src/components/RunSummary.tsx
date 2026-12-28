import { Flag, Map, RotateCcw, Trophy, Wrench } from 'lucide-react';
import { getBiomeSpec } from '../game/catalog';
import type { RunSummaryData } from '../game/types';

interface RunSummaryProps {
  summary: RunSummaryData;
  onRetry: () => void;
  onOpenGarage: () => void;
  onOpenBiomes: () => void;
}

export function RunSummary({ summary, onRetry, onOpenGarage, onOpenBiomes }: RunSummaryProps) {
  const biome = getBiomeSpec(summary.biome);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 safe-area-hud">
      <div className="w-full max-w-md rounded-2xl border-2 border-amber-300/40 bg-gradient-to-b from-[#2c2f36]/95 to-[#191c22]/98 p-4 sm:p-5 shadow-2xl text-white">
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300/90">
              {biome.name}
            </div>
            <h2 className="text-2xl font-black hud-text-stroke">
              {summary.reason === 'fuel' ? 'PANNE D’ESSENCE' : 'TONNEAU !'}
            </h2>
          </div>
          {summary.newRecord && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400 text-[#2c1a03] text-xs font-black shadow">
              <Trophy className="w-3.5 h-3.5" /> RECORD !
            </div>
          )}
        </div>

        {/* Distance & record */}
        <div className="grid grid-cols-2 gap-2.5 mt-3">
          <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase text-slate-300">
              <Flag className="w-3.5 h-3.5" /> Distance
            </div>
            <div className="text-2xl font-black text-white mt-0.5">
              {summary.distance.toLocaleString('fr-FR')} m
            </div>
          </div>
          <div className="rounded-xl bg-amber-400/10 border border-amber-300/30 p-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase text-amber-200">
              <Trophy className="w-3.5 h-3.5" /> Record
            </div>
            <div className="text-2xl font-black text-amber-300 mt-0.5">
              {summary.record.toLocaleString('fr-FR')} m
            </div>
          </div>
        </div>

        {/* Rewards breakdown */}
        <div className="mt-3 rounded-xl bg-black/25 border border-white/10 p-3 space-y-1.5 text-sm">
          <div className="flex justify-between text-slate-200">
            <span>Pièces ramassées</span>
            <span className="font-bold text-amber-300">+{summary.coinsCollected.toLocaleString('fr-FR')}</span>
          </div>
          <div className="flex justify-between text-slate-200">
            <span>Bonus figures ({summary.stunts.reduce((a, b) => a + b.count, 0)})</span>
            <span className="font-bold text-amber-300">+{summary.stuntBonus.toLocaleString('fr-FR')}</span>
          </div>
          {summary.partsCollected > 0 && (
            <div className="flex justify-between text-amber-200">
              <span>Pièces détachées</span>
              <span className="font-bold">+{summary.partsCollected} ⚙</span>
            </div>
          )}
          <div className="border-t border-white/10 pt-1.5 flex justify-between text-base font-black">
            <span>Total gagné</span>
            <span className="text-[#ffd84d]">+{summary.totalEarned.toLocaleString('fr-FR')} cr.</span>
          </div>
        </div>

        {/* Action buttons */}
        <div className="grid grid-cols-3 gap-2 mt-4">
          <button
            type="button"
            onClick={onOpenGarage}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl bg-slate-700/80 hover:bg-slate-600 active:scale-95 border border-white/15 font-bold text-xs transition"
          >
            <Wrench className="w-4 h-4 text-amber-300" />
            Garage
          </button>
          <button
            type="button"
            onClick={onOpenBiomes}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl bg-slate-700/80 hover:bg-slate-600 active:scale-95 border border-white/15 font-bold text-xs transition"
          >
            <Map className="w-4 h-4 text-sky-300" />
            Parcours
          </button>
          <button
            type="button"
            onClick={onRetry}
            className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 active:scale-95 border border-amber-200/70 font-black text-xs text-[#261602] shadow-lg transition"
          >
            <RotateCcw className="w-4 h-4" />
            Rejouer
          </button>
        </div>
      </div>
    </div>
  );
}
