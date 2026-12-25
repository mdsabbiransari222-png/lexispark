// Web Audio API Sound Effects Engine
export const SFX = {
  enabled: true,
  ctx: null,

  init() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  },

  tone(freq = 540, dur = 0.06, type = 'sine', vol = 0.06) {
    if (!this.enabled) return;
    try {
      this.init();
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      gain.gain.setValueAtTime(vol, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + dur);
    } catch {}
  },

  click() { this.tone(560, 0.04, 'sine', 0.04); },
  flip() { this.tone(420, 0.05, 'triangle', 0.05); setTimeout(() => this.tone(640, 0.06, 'triangle', 0.04), 40); },
  success() {
    if (!this.enabled) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.13, 'sine', 0.07), i * 70);
    });
  },
  fanfare() {
    if (!this.enabled) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.16, 'triangle', 0.07), i * 80);
    });
  },
  error() {
    if (!this.enabled) return;
    this.tone(210, 0.12, 'sawtooth', 0.04);
    setTimeout(() => this.tone(165, 0.15, 'sawtooth', 0.04), 85);
  }
};
