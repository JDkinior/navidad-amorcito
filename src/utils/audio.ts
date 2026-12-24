import type { ShakeSoundType } from '../data/gifts';

class HolidayAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = this.ctx.sampleRate * 1.2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  private playTone(
    freq: number,
    duration: number,
    gainPeak = 0.08,
    type: OscillatorType = 'sine',
    delay = 0,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.04);
  }

  public playSelectChime() {
    this.playTone(784, 0.35, 0.055, 'triangle', 0);
    this.playTone(1046.5, 0.55, 0.06, 'sine', 0.08);
  }

  public playShakeSound(kind: ShakeSoundType) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    if (kind === 'chime') {
      [1318, 1568, 2093, 1760].forEach((f, idx) => {
        this.playTone(f, 0.32, 0.04, 'sine', idx * 0.045);
      });
    } else if (kind === 'rattle') {
      for (let i = 0; i < 4; i++) {
        this.playNoiseBurst(t + i * 0.055, 0.045, 2200 + i * 320, 2.2, 0.09);
      }
    } else if (kind === 'boxy') {
      this.playTone(135, 0.14, 0.12, 'triangle', 0);
      this.playTone(105, 0.16, 0.10, 'triangle', 0.12);
    } else {
      // soft muffled cloth thump
      this.playNoiseBurst(t, 0.14, 520, 0.8, 0.12);
      this.playNoiseBurst(t + 0.12, 0.12, 420, 0.9, 0.08);
    }

    if (navigator.vibrate) {
      navigator.vibrate([22, 20, 22]);
    }
  }

  public playRibbonUntie() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playNoiseBurst(ctx.currentTime, 0.38, 2800, 1.4, 0.08);
    this.playTone(659, 0.4, 0.04, 'sine', 0.05);
    this.playTone(880, 0.5, 0.04, 'sine', 0.15);
    if (navigator.vibrate) navigator.vibrate(28);
  }

  public playPaperTear(intensity = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const amp = Math.min(0.18, 0.10 + intensity * 0.05);
    // Crisp layered fibrous rip bursts
    this.playNoiseBurst(t, 0.11, 2100, 1.1, amp);
    this.playNoiseBurst(t + 0.04, 0.14, 3400, 1.8, amp * 0.8);
    this.playNoiseBurst(t + 0.08, 0.09, 1300, 1.2, amp * 0.55);
    if (navigator.vibrate) navigator.vibrate(14);
  }

  public playBoxOpen() {
    this.playTone(523.25, 0.5, 0.06, 'triangle', 0);
    this.playTone(659.25, 0.55, 0.06, 'triangle', 0.08);
    this.playTone(783.99, 0.65, 0.07, 'sine', 0.16);
    this.playTone(1046.5, 1.0, 0.08, 'sine', 0.24);
    this.playTone(1567.98, 1.2, 0.045, 'sine', 0.34);
    if (navigator.vibrate) navigator.vibrate([25, 30, 50]);
  }

  public playMagicReveal() {
    const notes = [523.25, 659.25, 783.99, 987.77, 1318.5, 1567.98];
    notes.forEach((f, i) => {
      this.playTone(f, 0.9, 0.05, 'sine', i * 0.085);
    });
  }

  private playNoiseBurst(
    startTime: number,
    duration: number,
    filterFreq: number,
    q: number,
    peakGain: number,
  ) {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.frequency.exponentialRampToValueAtTime(filterFreq * 1.45, startTime + duration);
    filter.Q.setValueAtTime(q, startTime);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(startTime, Math.random() * 0.6, duration + 0.02);
  }

  public startMusic() {
    if (this.musicTimer !== null) return;
    this.unlock();
    // Delicate music-box celesta motif inspired by classic Christmas waltzes
    const melody = [
      659.25, 0, 659.25, 0, 659.25, 0, 0, 0,
      783.99, 0, 523.25, 0, 587.33, 0, 659.25, 0,
      698.46, 0, 698.46, 0, 698.46, 0, 659.25, 0,
      659.25, 0, 587.33, 0, 587.33, 0, 523.25, 0,
      587.33, 0, 783.99, 0, 659.25, 0, 523.25, 0,
      493.88, 0, 523.25, 0, 587.33, 0, 0, 0,
    ];
    const bass = [261.63, 196.0, 220.0, 174.61];
    this.musicTimer = window.setInterval(() => {
      const idx = this.musicStep % melody.length;
      const note = melody[idx];
      if (note > 0) {
        this.playTone(note, 0.85, 0.028, 'sine', 0);
        this.playTone(note * 2, 0.55, 0.011, 'sine', 0.01);
      }
      if (idx % 8 === 0) {
        const b = bass[Math.floor(idx / 8) % bass.length];
        this.playTone(b, 1.8, 0.022, 'triangle', 0);
      }
      this.musicStep++;
    }, 260);
  }

  public stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const holidayAudio = new HolidayAudioEngine();
