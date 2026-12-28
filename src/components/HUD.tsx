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
      {/* Pedal plate */}
      <div
        className="relative w-[78px] h-[98px] sm:w-[88px] sm:h-[112px] rounded-xl border-[2.5px] border-[#2d3238] flex flex-col items-center justify-between py-2.5 px-2.5 shadow-[0_8px_16px_rgba(0,0,0,0.48),inset_0_2px_2px_rgba(255,255,255,0.7)]"
        style={{
          background: active
            ? 'linear-gradient(155deg, #aeb6be 0%, #7d858e 55%, #5b6168 100%)'
            : 'linear-gradient(155deg, #e1e6ea 0%, #b7bec6 48%, #8f969e 100%)',
        }}
      >
        {/* 3x3 circular dark perforations */}
        <div className="grid grid-cols-3 gap-x-2.5 gap-y-2 mt-0.5">
          {Array.from({ length: 9 }).map((_, idx) => (
            <span
              key={idx}
              className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full bg-[#363b42] shadow-[inset_0_2px_3px_rgba(0,0,0,0.85),0_1px_0_rgba(255,255,255,0.45)]"
            />
          ))}
        </div>
        <span className="text-[11px] sm:text-xs font-black tracking-wider text-[#22262b] drop-shadow-[0_1px_0_rgba(255,255,255,0.5)]">
          {label}
        </span>
      </div>
      {/* Vertical metal shaft */}
      <div className="w-4 h-6 -mt-1 rounded-b bg-gradient-to-r from-[#5a6068] via-[#b8c0c8] to-[#4d535a] border-x border-[#262a30] shadow-md" />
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
      {/* Right-attached slanted Fuel / Turbo panel */}
      <div
        className={`relative -ml-4 pl-6 pr-3.5 py-2 mb-1.5 rounded-r-xl border-2 border-l-0 border-[#1c1f24] shadow-[0_6px_14px_rgba(0,0,0,0.55)] order-2 ${
          fuelLow ? 'animate-pulse border-red-500/90' : ''
        }`}
        style={{
          background: 'linear-gradient(180deg, #4b5057 0%, #2b2f35 45%, #1d2025 100%)',
          clipPath: 'polygon(0 0, 88% 0, 100% 100%, 0 100%)',
          minWidth: 118,
        }}
      >
        <div className="flex items-center gap-1.5 mb-1">
          <Fuel className={`w-3.5 h-3.5 ${fuelLow ? 'text-red-400' : 'text-slate-100'}`} />
          <span className={`text-[10px] font-black tracking-widest ${fuelLow ? 'text-red-400' : 'text-slate-100'}`}>
            FUEL
          </span>
        </div>
        {/* Fuel horizontal segmented bar */}
        <div className="relative w-24 h-4 rounded-sm bg-[#16191d] border border-[#606770] overflow-hidden p-[2px]">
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
          {/* Subtle glass gauge ticks */}
          <div className="absolute inset-0 flex justify-evenly pointer-events-none">
            <span className="w-[1.5px] h-full bg-black/50" />
            <span className="w-[1.5px] h-full bg-black/50" />
            <span className="w-[1.5px] h-full bg-black/50" />
          </div>
        </div>

        {/* Optional Turbo Boost Gauge (Turbo Lv. 2+) */}
        {hasTurboGauge && (
          <div className="mt-1.5">
            <div className="flex items-center justify-between text-[8px] font-bold tracking-wider text-sky-300 mb-0.5">
              <span>TURBO</span>
              <span>{(turboBoost * 1.4).toFixed(1)}b</span>
            </div>
            <div className="w-20 h-1.5 rounded-full bg-[#11151a] border border-[#4a5568] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-300 transition-[width] duration-75"
                style={{ width: `${Math.max(2, turboBoost * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Main Round Tachometer Dial */}
      <div className="relative z-10 order-1 w-[112px] h-[112px] sm:w-[124px] sm:h-[124px] rounded-full shadow-[0_8px_20px_rgba(0,0,0,0.65)]">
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
        {/* Top-left: Distance + mini progress bar + Coins */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <Flag className="w-5 h-5 sm:w-6 sm:h-6 text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.85)]" />
            <span className="text-2xl sm:text-3xl font-black tracking-tight text-white hud-text-stroke leading-none">
              {hud.distance} m
            </span>
          </div>
          {/* Mini progress bar toward record */}
          <div className="w-32 sm:w-40 h-2.5 rounded-full bg-[#3f362e]/85 border-[1.5px] border-[#1f1b18] overflow-hidden shadow-inner">
            <div
              className={`h-full rounded-full transition-[width] duration-150 ${
                hud.newRecord
                  ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400'
                  : 'bg-gradient-to-r from-white/95 to-amber-100'
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
          {/* Coins counter */}
          <div className="flex items-center gap-2 mt-0.5">
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-600 border-2 border-[#3b2906] flex items-center justify-center shadow-md">
              <span className="text-[11px] sm:text-xs font-black text-[#4d3303]">★</span>
            </div>
            <span className="text-xl sm:text-2xl font-black text-[#ffd84d] hud-text-stroke leading-none">
              +{hud.runCoins.toLocaleString('fr-FR')}
            </span>
            {hud.runParts > 0 && (
              <span className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/90 border border-[#3b2606] text-[11px] font-black text-[#261703] shadow">
                <Wrench className="w-3 h-3" />+{hud.runParts}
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

        {/* Top-right: Pause + Mute + Golden Record banner */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label="Audio"
              className="w-10 h-10 rounded-full bg-[#3a3530]/75 hover:bg-[#3a3530]/90 active:scale-95 border-2 border-[#f2ece4]/40 flex items-center justify-center text-white shadow-lg backdrop-blur-sm transition"
            >
              {hud.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause"
              className="w-11 h-11 rounded-full bg-[#3a3530]/75 hover:bg-[#3a3530]/90 active:scale-95 border-2 border-[#f2ece4]/50 flex items-center justify-center text-white shadow-lg backdrop-blur-sm transition"
            >
              <Pause className="w-5 h-5 fill-white" />
            </button>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#2d2722]/75 border border-white/20 shadow-lg backdrop-blur-sm">
            <Trophy className="w-5 h-5 text-amber-400 fill-amber-400 drop-shadow" />
            <div className="leading-tight text-right">
              <div className="text-[9px] font-extrabold tracking-widest text-amber-200/90 uppercase">
                Record
              </div>
              <div className="text-sm sm:text-base font-black text-white hud-text-stroke-sm">
                {Math.max(hud.record, hud.distance).toLocaleString('fr-FR')} m
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom row: Brake pedal | Audi TT Tachometer + Fuel | Gas pedal */}
      <div className="flex items-end justify-between w-full -mb-2">
        <div className="pointer-events-auto">
          <AluminumPedal
            label="BRAKE"
            active={hud.brakePressed}
            onPressChange={(pressed) => onInputChange({ brake: pressed })}
          />
        </div>

        <div className="pointer-events-none -mb-1">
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
