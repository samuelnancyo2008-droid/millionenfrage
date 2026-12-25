import type { LightingEra, TierLevel } from '@millionenfrage/shared';

/**
 * Procedural Broadcast Web Audio Synthesizer + Mobile Haptics.
 * Zero external MP3 dependencies, instant low-latency playback, 4 escalating studio tension beds.
 */
class BroadcastSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private hapticsEnabled = true;
  private bedTimer: ReturnType<typeof setInterval> | null = null;
  private bedEra: LightingEra | null = null;
  private bedStep = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopStudioBed();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setHapticsEnabled(enabled: boolean): void {
    this.hapticsEnabled = enabled;
  }

  public haptic(pattern: number | number[]): void {
    if (!this.hapticsEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore browser restriction
      }
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    options: {
      type?: OscillatorType;
      gain?: number;
      attack?: number;
      delay?: number;
      slideTo?: number;
      filterFreq?: number;
    } = {},
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime + (options.delay ?? 0);
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = options.type ?? 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (options.slideTo) {
        osc.frequency.exponentialRampToValueAtTime(options.slideTo, now + durationSec);
      }

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(options.filterFreq ?? 2600, now);

      const peak = options.gain ?? 0.1;
      const attack = options.attack ?? 0.015;
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.linearRampToValueAtTime(peak, now + attack);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + durationSec + 0.04);
    } catch {
      // Ignore Web Audio restrictions in strict mobile WebViews
    }
  }

  /** Subtle escalating heartbeat + sapphire harmonic studio bed */
  public startStudioBed(era: LightingEra): void {
    if (this.muted) return;
    if (this.bedTimer && this.bedEra === era) return;
    this.stopStudioBed();
    this.bedEra = era;
    this.bedStep = 0;

    const intervalMs =
      era === 'opening' ? 1250 : era === 'rising' ? 980 : era === 'highstakes' ? 760 : 620;

    const rootNotes: Record<LightingEra, number[]> = {
      opening: [110, 130.81, 146.83, 130.81], // A2 minor calm
      rising: [98, 116.54, 130.81, 146.83], // G2 focused
      highstakes: [82.41, 98, 92.5, 110], // E2 dramatic
      million: [73.42, 110, 138.59, 146.83], // D2 regal suspense
    };

    const tick = () => {
      if (this.muted) {
        this.stopStudioBed();
        return;
      }
      const notes = rootNotes[era];
      const base = notes[this.bedStep % notes.length];
      // Low warm sub-heartbeat
      this.playTone(base, intervalMs / 1000 * 0.85, {
        type: 'triangle',
        gain: era === 'opening' ? 0.025 : 0.036,
        attack: 0.06,
        filterFreq: 420,
      });
      // Subtle shimmering harmonic on every 2nd beat
      if (this.bedStep % 2 === 0) {
        this.playTone(base * 3, 0.55, {
          type: 'sine',
          gain: era === 'million' ? 0.02 : 0.012,
          attack: 0.08,
          filterFreq: 1400,
        });
      }
      this.bedStep += 1;
    };

    tick();
    this.bedTimer = setInterval(tick, intervalMs);
  }

  public stopStudioBed(): void {
    if (this.bedTimer) {
      clearInterval(this.bedTimer);
      this.bedTimer = null;
    }
    this.bedEra = null;
  }

  public playSelect(): void {
    this.haptic(12);
    this.playTone(523.25, 0.12, { type: 'sine', gain: 0.07, filterFreq: 2000 });
    this.playTone(659.25, 0.14, { type: 'triangle', gain: 0.045, delay: 0.03, filterFreq: 1800 });
  }

  public playLockIn(): void {
    this.haptic([24, 30, 32]);
    // Signature deep brassy broadcast lock-in chord
    this.playTone(220, 0.65, { type: 'sawtooth', gain: 0.06, attack: 0.02, filterFreq: 750 });
    this.playTone(329.63, 0.65, { type: 'triangle', gain: 0.07, attack: 0.02, filterFreq: 1300 });
    this.playTone(440, 0.55, { type: 'sine', gain: 0.065, delay: 0.06, filterFreq: 2200 });
  }

  public playCorrect(tier: TierLevel): void {
    this.haptic([18, 40, 35]);
    const scale = tier >= 10 ? [392, 493.88, 587.33, 783.99] : [329.63, 415.3, 493.88, 659.25];
    scale.forEach((freq, idx) => {
      this.playTone(freq, 0.42 + idx * 0.08, {
        type: idx === 3 ? 'triangle' : 'sine',
        gain: 0.085,
        delay: idx * 0.07,
        filterFreq: 3200,
      });
    });
  }

  public playWrong(): void {
    this.haptic([70, 50, 120]);
    this.playTone(196, 0.45, { type: 'sawtooth', gain: 0.075, slideTo: 146.83, filterFreq: 680 });
    this.playTone(138.59, 0.75, { type: 'triangle', gain: 0.09, delay: 0.14, slideTo: 98, filterFreq: 520 });
  }

  public playWalkAway(): void {
    this.haptic([20, 30, 20]);
    [293.66, 369.99, 440, 587.33].forEach((f, idx) => {
      this.playTone(f, 0.5, { type: 'triangle', gain: 0.07, delay: idx * 0.08, filterFreq: 2200 });
    });
  }

  public playMillionaireFanfare(): void {
    this.haptic([40, 40, 40, 60, 120]);
    const fanfare = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((f, idx) => {
      this.playTone(f, idx === fanfare.length - 1 ? 1.5 : 0.45, {
        type: idx % 2 === 0 ? 'triangle' : 'sawtooth',
        gain: idx === fanfare.length - 1 ? 0.11 : 0.075,
        delay: idx * 0.1,
        filterFreq: 3600,
      });
    });
  }

  public playFiftyFifty(): void {
    this.haptic(25);
    this.playTone(880, 0.16, { type: 'sine', gain: 0.075, slideTo: 280, filterFreq: 2400 });
    this.playTone(660, 0.18, { type: 'triangle', gain: 0.06, delay: 0.12, slideTo: 220, filterFreq: 2000 });
  }

  public playAudiencePoll(): void {
    this.haptic([15, 25, 15]);
    [330, 392, 440, 523.25, 587.33].forEach((f, idx) => {
      this.playTone(f, 0.18, { type: 'sine', gain: 0.055, delay: idx * 0.055, filterFreq: 2400 });
    });
  }

  public playPhoneRing(): void {
    this.haptic([35, 60, 35]);
    for (let i = 0; i < 2; i += 1) {
      this.playTone(425, 0.24, { type: 'sine', gain: 0.065, delay: i * 0.36, filterFreq: 1600 });
      this.playTone(480, 0.24, { type: 'sine', gain: 0.045, delay: i * 0.36, filterFreq: 1600 });
    }
  }

  public playZusatz(): void {
    this.haptic(22);
    this.playTone(392, 0.22, { type: 'triangle', gain: 0.07, filterFreq: 2200 });
    this.playTone(587.33, 0.34, { type: 'sine', gain: 0.075, delay: 0.09, filterFreq: 2600 });
  }

  public playTimerTick(urgent = false): void {
    this.playTone(urgent ? 920 : 640, 0.06, {
      type: 'sine',
      gain: urgent ? 0.06 : 0.03,
      filterFreq: 2000,
    });
  }
}

export const soundEngine = new BroadcastSoundEngine();
