import { RotateCw } from 'lucide-react';

export function RotateOverlay() {
  return (
    <div className="fixed inset-0 z-50 hidden portrait:flex flex-col items-center justify-center bg-[#141921]/96 text-white px-8 text-center backdrop-blur-md">
      <div className="w-20 h-20 rounded-2xl border-2 border-amber-400/70 bg-amber-400/10 flex items-center justify-center mb-5 shadow-lg">
        <RotateCw className="w-10 h-10 text-amber-300 animate-spin" style={{ animationDuration: '4s' }} />
      </div>
      <h2 className="text-2xl font-black tracking-wide hud-text-stroke">
        TOURNE TON IPHONE
      </h2>
      <p className="mt-2 text-sm text-slate-300 max-w-xs">
        <strong className="text-amber-300">Hill Climb 07</strong> se joue en mode paysage pour profiter de toute la route alpine et des pédales alu.
      </p>
    </div>
  );
}
