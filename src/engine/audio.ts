class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'square',
    gainVal = 0.08,
    delay = 0,
    endFreq?: number,
  ) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, gainVal = 0.1, delay = 0, lowpass = 1200) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lowpass, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playClick() {
    this.tone(520, 0.06, 'square', 0.06, 0, 740);
  }

  playCardSelect(selected: boolean) {
    if (selected) {
      this.tone(440, 0.06, 'triangle', 0.09, 0, 660);
    } else {
      this.tone(420, 0.06, 'triangle', 0.07, 0, 290);
    }
  }

  playSort() {
    this.tone(330, 0.04, 'square', 0.05, 0);
    this.tone(440, 0.04, 'square', 0.05, 0.04);
    this.tone(554, 0.05, 'square', 0.05, 0.08);
  }

  playDiscard() {
    this.noise(0.14, 0.08, 0, 1800);
    this.tone(240, 0.1, 'sawtooth', 0.05, 0, 140);
  }

  playDeal() {
    this.noise(0.05, 0.05, 0, 2600);
    this.tone(600, 0.04, 'triangle', 0.04, 0, 480);
  }

  playChipScore(comboIndex: number) {
    const pitch = 380 * Math.pow(1.075, Math.min(comboIndex, 16));
    this.tone(pitch, 0.09, 'square', 0.07, 0, pitch * 1.15);
    this.tone(pitch * 1.5, 0.08, 'triangle', 0.05, 0.02);
  }

  playJokerTrigger(isMultMultiply: boolean, comboIndex: number) {
    const base = 460 * Math.pow(1.08, Math.min(comboIndex, 14));
    if (isMultMultiply) {
      this.tone(base, 0.14, 'sawtooth', 0.08, 0, base * 1.5);
      this.tone(base * 1.25, 0.16, 'square', 0.07, 0.05, base * 2);
      this.noise(0.12, 0.07, 0.02, 2200);
    } else {
      this.tone(base, 0.1, 'square', 0.07, 0, base * 1.25);
      this.tone(base * 1.5, 0.11, 'triangle', 0.06, 0.04);
    }
  }

  playDebuff() {
    this.tone(180, 0.14, 'sawtooth', 0.06, 0, 110);
  }

  playExplosion(mult: number) {
    if (mult >= 80) {
      // Abyssal Nova
      this.noise(0.9, 0.24, 0, 1400);
      this.tone(160, 0.7, 'sawtooth', 0.14, 0, 38);
      this.tone(523, 0.15, 'square', 0.08, 0.08);
      this.tone(659, 0.15, 'square', 0.08, 0.18);
      this.tone(784, 0.2, 'square', 0.09, 0.28);
      this.tone(1046, 0.35, 'square', 0.1, 0.38);
    } else if (mult >= 40) {
      // Tsunami
      this.noise(0.65, 0.2, 0, 1200);
      this.tone(190, 0.48, 'sawtooth', 0.12, 0, 48);
      this.tone(440, 0.15, 'square', 0.08, 0.1, 880);
    } else if (mult >= 20) {
      // Tempest
      this.noise(0.45, 0.17, 0, 1800);
      this.tone(240, 0.32, 'sawtooth', 0.1, 0, 65);
      this.tone(660, 0.12, 'square', 0.07, 0.06, 330);
    } else if (mult >= 10) {
      // Riptide
      this.noise(0.3, 0.13, 0, 1600);
      this.tone(280, 0.22, 'triangle', 0.1, 0, 90);
      this.tone(520, 0.12, 'square', 0.06, 0.05, 700);
    } else if (mult >= 4) {
      // Surge
      this.noise(0.2, 0.09, 0, 1400);
      this.tone(360, 0.16, 'triangle', 0.08, 0, 540);
    } else {
      this.tone(420, 0.12, 'triangle', 0.07, 0, 520);
    }
  }

  playCoin() {
    this.tone(988, 0.07, 'square', 0.07, 0);
    this.tone(1319, 0.16, 'square', 0.07, 0.06);
  }

  playUpgrade() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      this.tone(n, 0.12, 'triangle', 0.08, idx * 0.065);
    });
  }

  playTransition() {
    this.tone(260, 0.22, 'triangle', 0.06, 0, 110);
    this.tone(140, 0.22, 'triangle', 0.05, 0.2, 340);
  }

  playVictory() {
    const notes = [523, 659, 784, 659, 1046];
    const times = [0, 0.1, 0.2, 0.32, 0.44];
    notes.forEach((n, idx) => {
      this.tone(n, idx === notes.length - 1 ? 0.45 : 0.12, 'square', 0.08, times[idx]);
    });
  }

  playGameOver() {
    const notes = [330, 294, 262, 196];
    notes.forEach((n, idx) => {
      this.tone(n, 0.22, 'sawtooth', 0.07, idx * 0.18, n * 0.92);
    });
  }
}

export const sound = new SoundEngine();
