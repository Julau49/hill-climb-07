import React, { useCallback, useRef } from 'react';
import { Flag, Fuel, Pause, Trophy, Volume2, VolumeX, Wrench } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface HUDProps {
  hud: HudSnapshot;
  onInputChange: (patch: { gas?: boolean; brake?: boolean }) => void;
  onPause: () => void;
  onToggleMute: () => void;
}

/**
 * Brushed-aluminum perforated pedal (3x3 holes) faithfully matching reference-style.jpg,
 * using independent pointerId tracking so simultaneous BRAKE + GAS never stick on iOS Safari.
 */
function AluminumPedal({
  label,
  active,
  onPressChange,
}: {
  label: string;
  active: boolean;
  onPressChange: (pressed: boolean) => void;
}) {
  const activePointers = useRef(new Set<number>());

  const handleDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      activePointers.current.add(e.pointerId);
      onPressChange(true);
    },
    [onPressChange]
  );

  const handleUp = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      activePointers.current.delete(e.pointerId);
      if (activePointers.current.size === 0) onPressChange(false);
    },
    [onPressChange]
  );

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onLostPointerCapture={handleUp}
      onContextMenu={(e) => e.preventDefault()}
      className="relative flex flex-col items-center touch-none focus:outline-none select-none"
      style={{
        transform: active ? 'translateY(8px) scale(0.955)' : 'translateY(0) scale(1)',
        transition: 'transform 70ms ease-out',
      }}
    >
      {/* Compact brushed-aluminum pedal plate (ergonomic iPhone landscape size) */}
      <div
        className="relative w-[56px] h-[64px] sm:w-[64px] sm:h-[74px] rounded-lg border-2 border-[#2d3238]/90 flex flex-col items-center justify-between py-1.5 px-1.5 shadow-[0_5px_12px_rgba(0,0,0,0.45),inset_0_1.5px_2px_rgba(255,255,255,0.65)] opacity-90"
        style={{
          background: active
            ? 'linear-gradient(155deg, rgba(174,182,190,0.92) 0%, rgba(125,133,142,0.92) 55%, rgba(91,97,104,0.95) 100%)'
            : 'linear-gradient(155deg, rgba(225,230,234,0.88) 0%, rgba(183,190,198,0.86) 48%, rgba(143,150,158,0.9) 100%)',
        }}
      >
        {/* 3x3 compact dark perforations */}
        <div className="grid grid-cols-3 gap-x-1.5 gap-y-1.5 mt-0.5">
          {Array.from({ length: 9 }).map((_, idx) => (
            <span
              key={idx}
              className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#363b42] shadow-[inset_0_1px_2px_rgba(0,0,0,0.85),0_1px_0_rgba(255,255,255,0.4)]"
            />
          ))}
        </div>
        <span className="text-[9px] sm:text-[10px] font-black tracking-wider text-[#22262b] leading-none">
          {label}
        </span>
      </div>
      {/* Slim short shaft */}
      <div className="w-2.5 h-2.5 -mt-0.5 rounded-b bg-gradient-to-r from-[#5a6068] via-[#b8c0c8] to-[#4d535a] border-x border-[#262a30]" />
    </button>
  );
}

/**
 * Analog Audi TT-style tachometer (0..8k RPM, redline 6.5–8k, digital km/h LCD)
 * joined smoothly to a slanted FUEL bar (+ optional Turbo boost gauge).
 */
function AudiTTTachometer({
  rpm,
  speedKmh,
  fuel,
  fuelLow,
  turboBoost,
  hasTurboGauge,
}: {
  rpm: number;
  speedKmh: number;
  fuel: number;
  fuelLow: boolean;
  turboBoost: number;
  hasTurboGauge: boolean;
}) {
  const clampedRpm = Math.max(0, Math.min(8000, rpm));
  // Needle sweep from -128deg (0 RPM) to +128deg (8000 RPM)
  const needleAngle = -128 + (clampedRpm / 8000) * 256;
  const cx = 62;
  const cy = 62;

  const ticks = [];
  for (let i = 0; i <= 16; i++) {
    const val = i * 0.5; // 0..8
    const angDeg = -128 + (i / 16) * 256 - 90;
    const ang = (angDeg * Math.PI) / 180;
    const isMajor = i % 2 === 0;
    const isRed = val >= 6.5;
    const rOuter = 50;
    const rInner = isMajor ? 41 : 45;
    const x1 = cx + Math.cos(ang) * rInner;
    const y1 = cy + Math.sin(ang) * rInner;
    const x2 = cx + Math.cos(ang) * rOuter;
    const y2 = cy + Math.sin(ang) * rOuter;
    ticks.push(
      <line
        key={`t-${i}`}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={isRed ? '#ef4444' : '#f1f5f9'}
        strokeWidth={isMajor ? 2.6 : 1.4}
        strokeLinecap="round"
      />
    );
    if (isMajor) {
      const rTxt = 31;
      const tx = cx + Math.cos(ang) * rTxt;
      const ty = cy + Math.sin(ang) * rTxt + 3.5;
      ticks.push(
        <text
          key={`n-${i}`}
          x={tx}
          y={ty}
          textAnchor="middle"
          fill={isRed ? '#ef4444' : '#f8fafc'}
          fontSize="11"
          fontWeight="800"
          fontFamily="Trebuchet MS, sans-serif"
        >
          {Math.round(val)}
        </text>
      );
    }
  }

  return (
    <div className="relative flex items-end pointer-events-none select-none">
      {/* Right-attached compact Fuel / Turbo housing */}
      <div
        className={`relative -ml-3 pl-4 pr-2.5 py-1.5 mb-1 rounded-r-lg border border-l-0 border-[#1c1f24] shadow-[0_4px_10px_rgba(0,0,0,0.45)] order-2 ${
          fuelLow ? 'animate-pulse border-red-500/90' : ''
        }`}
        style={{
          background: 'linear-gradient(180deg, rgba(66,72,80,0.88) 0%, rgba(36,40,46,0.9) 100%)',
          clipPath: 'polygon(0 0, 90% 0, 100% 100%, 0 100%)',
          minWidth: 88,
        }}
      >
        <div className="flex items-center gap-1 mb-0.5">
          <Fuel className={`w-3 h-3 ${fuelLow ? 'text-red-400' : 'text-slate-100'}`} />
          <span className={`text-[8.5px] font-black tracking-widest ${fuelLow ? 'text-red-400' : 'text-slate-100'}`}>
            FUEL
          </span>
        </div>
        {/* Fuel bar */}
        <div className="relative w-16 sm:w-20 h-2.5 rounded-sm bg-[#16191d] border border-[#606770] overflow-hidden p-[1px]">
          <div
            className="h-full rounded-[1px] transition-[width] duration-75"
            style={{
              width: `${Math.max(0, Math.min(100, fuel * 100))}%`,
              background:
                fuel < 0.25
                  ? 'linear-gradient(90deg, #dc2626 0%, #f87171 100%)'
                  : fuel < 0.5
                    ? 'linear-gradient(90deg, #dc2626 0%, #f59e0b 65%, #facc15 100%)'
                    : 'linear-gradient(90deg, #dc2626 0%, #f59e0b 32%, #4ade80 75%, #22c55e 100%)',
            }}
          />
          <div className="absolute inset-0 flex justify-evenly pointer-events-none">
            <span className="w-[1px] h-full bg-black/50" />
            <span className="w-[1px] h-full bg-black/50" />
            <span className="w-[1px] h-full bg-black/50" />
          </div>
        </div>

        {/* Optional Turbo Boost Gauge (Turbo Lv. 2+) */}
        {hasTurboGauge && (
          <div className="mt-1">
            <div className="flex items-center justify-between text-[7px] font-bold tracking-wider text-sky-300 leading-none mb-0.5">
              <span>TURBO</span>
              <span>{(turboBoost * 1.4).toFixed(1)}b</span>
            </div>
            <div className="w-16 h-1 rounded-full bg-[#11151a] border border-[#4a5568] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-300 transition-[width] duration-75"
                style={{ width: `${Math.max(2, turboBoost * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Compact Round Audi TT Tachometer Dial */}
      <div className="relative z-10 order-1 w-[68px] h-[68px] sm:w-[78px] sm:h-[78px] rounded-full shadow-[0_5px_14px_rgba(0,0,0,0.55)] opacity-92">
        <svg viewBox="0 0 124 124" className="w-full h-full">
          <defs>
            <linearGradient id="ttBezel" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#9da5ae" />
              <stop offset="35%" stopColor="#3c424a" />
              <stop offset="65%" stopColor="#6c747e" />
              <stop offset="100%" stopColor="#1e2228" />
            </linearGradient>
            <radialGradient id="ttFace" cx="50%" cy="38%" r="65%">
              <stop offset="0%" stopColor="#3d4147" />
              <stop offset="70%" stopColor="#1f2227" />
              <stop offset="100%" stopColor="#121418" />
            </radialGradient>
          </defs>
          {/* Metallic outer bezel */}
          <circle cx="62" cy="62" r="60" fill="url(#ttBezel)" stroke="#14171b" strokeWidth="2" />
          <circle cx="62" cy="62" r="53" fill="url(#ttFace)" stroke="#555c66" strokeWidth="1.2" />
          {/* Redline arc 6.5..8k */}
          <path
            d="M 103.5 34 A 50 50 0 0 1 101.2 92.8"
            fill="none"
            stroke="#dc2626"
            strokeWidth="4.2"
            strokeLinecap="round"
            opacity="0.85"
          />
          {ticks}
          {/* Digital speed LCD readout */}
          <rect x="37" y="79" width="50" height="22" rx="4" fill="#101216" stroke="#3f464f" strokeWidth="1" />
          <text
            x="58"
            y="95"
            textAnchor="end"
            fill="#f8fafc"
            fontSize="15"
            fontWeight="900"
            fontFamily="monospace"
          >
            {Math.min(299, Math.max(0, speedKmh))}
          </text>
          <text x="61" y="94" fill="#cbd5e1" fontSize="6.5" fontWeight="700">
            km/h
          </text>
          {/* Red needle */}
          <g transform={`rotate(${needleAngle} 62 62)`}>
            <polygon points="62,16 58.6,64 65.4,64" fill="#ef4444" stroke="#7f1d1d" strokeWidth="0.6" />
          </g>
          {/* Center cap */}
          <circle cx="62" cy="62" r="7.5" fill="#2d3138" stroke="#9ca3af" strokeWidth="1.5" />
          <circle cx="62" cy="62" r="3" fill="#111317" />
        </svg>
      </div>
    </div>
  );
}

export function HUD({ hud, onInputChange, onPause, onToggleMute }: HUDProps) {
  const recTarget = hud.record > 20 ? hud.record : 500;
  const progress = Math.min(100, (hud.distance / recTarget) * 100);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none safe-area-hud flex flex-col justify-between">
      {/* Top row */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-left: Razor-sharp Distance pill + progress bar + Coins pill */}
        <div className="flex flex-col gap-1">
          <div className="inline-flex flex-col gap-1 px-2.5 py-1.5 rounded-xl bg-black/55 border border-white/20 backdrop-blur-sm shadow-md">
            <div className="flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="text-base sm:text-lg font-extrabold tracking-tight text-white tabular-nums leading-none">
                {hud.distance.toLocaleString('fr-FR')} m
              </span>
            </div>
            <div className="w-24 sm:w-28 h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className={`h-full rounded-full transition-[width] duration-150 ${
                  hud.newRecord
                    ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400'
                    : 'bg-white/95'
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
          {/* Coins counter pill */}
          <div className="inline-flex items-center self-start gap-1.5 px-2 py-1 rounded-lg bg-black/55 border border-amber-300/30 backdrop-blur-sm shadow-md">
            <div className="w-4 h-4 rounded-full bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-600 border border-[#3b2906] flex items-center justify-center">
              <span className="text-[9px] font-black text-[#4d3303]">★</span>
            </div>
            <span className="text-sm font-extrabold text-[#ffd84d] tabular-nums leading-none">
              +{hud.runCoins.toLocaleString('fr-FR')}
            </span>
            {hud.runParts > 0 && (
              <span className="ml-0.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-400 text-[9.5px] font-black text-[#261703]">
                <Wrench className="w-2.5 h-2.5" />+{hud.runParts}
              </span>
            )}
          </div>
        </div>

        {/* Center active stunt popup */}
        {hud.activePopup && (
          <div
            key={hud.activePopup.id}
            className="absolute left-1/2 -translate-x-1/2 top-4 sm:top-5 text-center animate-bounce pointer-events-none"
          >
            <div className="text-xl sm:text-2xl font-black tracking-wide text-amber-300 hud-text-stroke whitespace-nowrap">
              {hud.activePopup.label}
            </div>
            {hud.activePopup.reward > 0 && (
              <div className="text-sm sm:text-base font-black text-white hud-text-stroke-sm">
                +{hud.activePopup.reward}
              </div>
            )}
          </div>
        )}

        {/* Top-right: Compact Pause + Mute + Record badge */}
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label="Audio"
              className="w-8 h-8 rounded-full bg-[#3a3530]/75 hover:bg-[#3a3530]/90 active:scale-95 border border-[#f2ece4]/40 flex items-center justify-center text-white shadow backdrop-blur-sm transition"
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause"
              className="w-9 h-9 rounded-full bg-[#3a3530]/75 hover:bg-[#3a3530]/90 active:scale-95 border border-[#f2ece4]/50 flex items-center justify-center text-white shadow backdrop-blur-sm transition"
            >
              <Pause className="w-4 h-4 fill-white" />
            </button>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#2d2722]/75 border border-white/20 shadow backdrop-blur-sm">
            <Trophy className="w-4 h-4 text-amber-400 fill-amber-400 drop-shadow" />
            <div className="leading-tight text-right">
              <div className="text-[8px] font-extrabold tracking-widest text-amber-200/90 uppercase">
                Record
              </div>
              <div className="text-xs font-black text-white hud-text-stroke-sm">
                {Math.max(hud.record, hud.distance).toLocaleString('fr-FR')} m
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom row: Compact Brake | Compact Tachometer + Fuel | Compact Gas */}
      <div className="flex items-end justify-between w-full -mb-0.5">
        <div className="pointer-events-auto">
          <AluminumPedal
            label="BRAKE"
            active={hud.brakePressed}
            onPressChange={(pressed) => onInputChange({ brake: pressed })}
          />
        </div>

        <div className="pointer-events-none">
          <AudiTTTachometer
            rpm={hud.rpm}
            speedKmh={hud.speedKmh}
            fuel={hud.fuel}
            fuelLow={hud.fuelLow}
            turboBoost={hud.turboBoost}
            hasTurboGauge={hud.hasTurboGauge}
          />
        </div>

        <div className="pointer-events-auto">
          <AluminumPedal
            label="GAS"
            active={hud.gasPressed}
            onPressChange={(pressed) => onInputChange({ gas: pressed })}
          />
        </div>
      </div>
    </div>
  );
}
