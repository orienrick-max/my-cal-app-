'use client';

/**
 * High-volume Cute Alarm synthesizer using Web Audio API + mobile vibration.
 * Plays a bright, unmistakable, upbeat multi-harmonic chime melody at max volume
 * without needing external MP3 assets (works reliably offline in PWA mode).
 */
class CuteAlarmAudioEngine {
  private ctx: AudioContext | null = null;
  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private vibrateTimer: ReturnType<typeof setInterval> | null = null;
  private ringing = false;
  private volume = 1.0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  /**
   * Call during a user gesture (e.g., enabling Cute Alarm) to unlock AudioContext
   * on iOS Safari / Android Chrome so the morning alarm can play loudly.
   */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.02);
    } catch {
      // Ignore audio unlock errors
    }
  }

  private playPattern(volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const clampedVol = Math.max(0.5, Math.min(1.0, volume));

    // Bright, loud, cute wake-up arpeggio + classic alarm double-ring accent
    // Notes: C6 -> E6 -> G6 -> C7 -> G6 -> C7 (high audibility on phone speakers)
    const sequence: Array<{ freq: number; offset: number; dur: number; sharp?: boolean }> = [
      { freq: 1046.5, offset: 0.0, dur: 0.14 },
      { freq: 1318.5, offset: 0.15, dur: 0.14 },
      { freq: 1568.0, offset: 0.30, dur: 0.14 },
      { freq: 2093.0, offset: 0.45, dur: 0.22, sharp: true },
      { freq: 1568.0, offset: 0.72, dur: 0.14 },
      { freq: 2093.0, offset: 0.88, dur: 0.26, sharp: true },
      { freq: 2349.3, offset: 1.20, dur: 0.16, sharp: true },
      { freq: 2093.0, offset: 1.38, dur: 0.28, sharp: true },
    ];

    // Compressor keeps volume loud and punchy without harsh digital clipping
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-8, now);
    compressor.knee.setValueAtTime(12, now);
    compressor.ratio.setValueAtTime(6, now);
    compressor.attack.setValueAtTime(0.003, now);
    compressor.release.setValueAtTime(0.15, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(clampedVol * 0.96, now);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    for (const note of sequence) {
      const start = now + note.offset;
      const end = start + note.dur;

      // Primary chime oscillator (triangle + square harmonic blend for phone speaker loudness)
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const noteGain = ctx.createGain();

      osc1.type = note.sharp ? 'sawtooth' : 'triangle';
      osc1.frequency.setValueAtTime(note.freq, start);

      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(note.freq * 1.5, start);

      noteGain.gain.setValueAtTime(0.001, start);
      noteGain.gain.exponentialRampToValueAtTime(0.85, start + 0.015);
      noteGain.gain.exponentialRampToValueAtTime(0.001, end);

      osc1.connect(noteGain);
      osc2.connect(noteGain);
      noteGain.connect(compressor);

      osc1.start(start);
      osc2.start(start);
      osc1.stop(end + 0.02);
      osc2.stop(end + 0.02);
    }
  }

  public start(volume = 1.0): void {
    this.volume = volume;
    if (this.ringing) {
      // Ensure AudioContext resumes if user taps "Boost Sound"
      this.ensureContext();
      return;
    }
    this.ringing = true;
    this.playPattern(this.volume);

    this.loopTimer = setInterval(() => {
      if (!this.ringing) return;
      this.playPattern(this.volume);
    }, 1850);

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([450, 180, 450, 180, 600]);
        this.vibrateTimer = setInterval(() => {
          if (!this.ringing) return;
          navigator.vibrate([450, 180, 450, 180, 600]);
        }, 2000);
      } catch {
        // Ignore vibration API errors
      }
    }
  }

  public stop(): void {
    this.ringing = false;
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.vibrateTimer) {
      clearInterval(this.vibrateTimer);
      this.vibrateTimer = null;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    }
  }
}

export const cuteAlarmAudio = new CuteAlarmAudioEngine();
