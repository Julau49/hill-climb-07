/**
 * 100% procedural Web Audio API sound engine for Hill Climb 07 (TT Climb 8J).
 * Zero external audio files. Auto-unlocks on first touch/click on iOS Safari.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private turboGain: GainNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private unlocked = false;
  private running = false;
  private lastFuelBeep = 0;
  private lastPopTime = 0;
  private coinPitchStep = 0;
  private lastCoinTime = 0;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      // Create reusable white noise buffer for turbo dump-valve, pops & gravel
      const sampleRate = this.ctx.sampleRate;
      const len = sampleRate * 1.2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Engine synth graph
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 340;
      this.engineFilter.Q.value = 2.6;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc1.frequency.value = 62;

      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = 124;

      this.oscSub = this.ctx.createOscillator();
      this.oscSub.type = 'sine';
      this.oscSub.frequency.value = 31;

      const g1 = this.ctx.createGain();
      g1.gain.value = 0.24;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.2;
      const gSub = this.ctx.createGain();
      gSub.gain.value = 0.3;

      this.osc1.connect(g1).connect(this.engineFilter);
      this.osc2.connect(g2).connect(this.engineFilter);
      this.oscSub.connect(gSub).connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain).connect(this.masterGain);

      // Turbo whine oscillator
      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 1800;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain).connect(this.masterGain);

      this.osc1.start();
      this.osc2.start();
      this.oscSub.start();
      this.turboOsc.start();
      this.unlocked = true;
    } catch {
      // Web Audio blocked or unavailable
    }
  }

  public startEngine(): void {
    this.unlock();
    this.running = true;
    if (this.ctx && this.engineGain) {
      this.engineGain.gain.setTargetAtTime(0.18, this.ctx.currentTime, 0.08);
    }
  }

  public stopEngine(): void {
    this.running = false;
    if (this.ctx && this.engineGain && this.turboGain) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      this.turboGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  /**
   * Update continuous engine & turbo synthesis each frame.
   * engineLevel 1..5 shifts timbre from smooth 2.0 TFSI to throaty 5-cyl TT RS!
   */
  public updateEngine(
    rpm: number,
    throttle: boolean,
    turboBoost: number,
    engineLevel: number,
    turboLevel: number
  ): void {
    if (!this.ctx || !this.running || !this.osc1 || !this.osc2 || !this.oscSub || !this.engineFilter || !this.engineGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const norm = Math.max(0, Math.min(1, rpm / 8000));
    // 5-cylinder TT RS warble harmonic ratio at higher engine levels
    const harmonic = engineLevel >= 5 ? 1.25 : engineLevel >= 3 ? 1.5 : 2.0;
    const baseFreq = 38 + norm * 165 + (engineLevel - 1) * 4.5;

    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.osc2.frequency.setTargetAtTime(baseFreq * harmonic, now, 0.04);
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);

    const cutoff = 220 + norm * (950 + engineLevel * 180) + (throttle ? 320 : 0);
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.05);

    const targetGain = throttle ? 0.25 + norm * 0.18 : 0.11 + norm * 0.08;
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.05);

    if (this.turboOsc && this.turboGain) {
      const turboAudible = turboLevel >= 2 ? turboBoost * (0.015 + turboLevel * 0.006) : 0;
      this.turboOsc.frequency.setTargetAtTime(1400 + turboBoost * 2400, now, 0.05);
      this.turboGain.gain.setTargetAtTime(turboAudible, now, 0.05);
    }
  }

  /** Garage rev blip when tapping the car */
  public playRevBlip(engineLevel = 1, turboLevel = 1): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    const harmonic = engineLevel >= 5 ? 1.25 : 1.5;

    osc.frequency.setValueAtTime(65, now);
    osc.frequency.exponentialRampToValueAtTime(165 + engineLevel * 14, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.58);

    osc2.frequency.setValueAtTime(65 * harmonic, now);
    osc2.frequency.exponentialRampToValueAtTime((165 + engineLevel * 14) * harmonic, now + 0.18);
    osc2.frequency.exponentialRampToValueAtTime(68 * harmonic, now + 0.58);

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(380, now);
    filt.frequency.exponentialRampToValueAtTime(1800, now + 0.16);
    filt.frequency.exponentialRampToValueAtTime(300, now + 0.58);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

    osc.connect(filt);
    osc2.connect(filt);
    filt.connect(g).connect(this.masterGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.62);
    osc2.stop(now + 0.62);

    if (turboLevel >= 3) {
      setTimeout(() => this.playDumpValve(), 230);
    }
    if (engineLevel >= 3) {
      setTimeout(() => this.playExhaustPop(0.85), 290);
      setTimeout(() => this.playExhaustPop(0.55), 390);
    }
  }

  /** Turbo blow-off "pshh!" */
  public playDumpValve(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(4200, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.24);
    filter.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    src.connect(filter).connect(g).connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.28);
  }

  /** Deceleration exhaust crackle / pop & bang */
  public playExhaustPop(intensity = 0.7): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPopTime < 0.07) return;
    this.lastPopTime = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1100 + Math.random() * 500, now);
    filt.frequency.exponentialRampToValueAtTime(140, now + 0.09);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    src.connect(filt).connect(g).connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.11);
  }

  public playCoin(value = 25): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCoinTime < 0.55) {
      this.coinPitchStep = Math.min(8, this.coinPitchStep + 1);
    } else {
      this.coinPitchStep = 0;
    }
    this.lastCoinTime = now;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = value >= 500 ? 1120 : value >= 100 ? 960 : 820;
    const pitch = base * Math.pow(1.045, this.coinPitchStep);
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.setValueAtTime(pitch * 1.32, now + 0.045);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playFuelPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [320, 440, 587, 784].forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playCratePickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523, 659, 784, 1046].forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'square';
      const t = now + idx * 0.05;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playLowFuelBeep(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastFuelBeep < 1.1) return;
    this.lastFuelBeep = now;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playImpact(strength = 0.5): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const s = Math.min(1, Math.max(0.15, strength));

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115 * s + 45, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.15);

    g.gain.setValueAtTime(0.32 * s, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playStunt(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [587, 740, 880].forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.06;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  public playClick(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playCrash(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted) return;
    this.playImpact(1.0);
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(750, now);
    filt.frequency.exponentialRampToValueAtTime(90, now + 0.42);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(filt).connect(g).connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.48);
  }
}

export const soundEngine = new SoundEngine();
