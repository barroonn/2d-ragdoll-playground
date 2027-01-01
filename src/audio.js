// Procedural WebAudio sound effects — no audio files needed.
export class Sfx {
  constructor() { this.ctx = null; this.master = null; this.enabled = true; this.noiseBuf = null; this.last = {}; }
  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
        const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5;
        this.master.connect(comp); comp.connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 1.2; const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0); for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { /* audio unavailable */ }
  }
  setEnabled(v) { this.enabled = v; if (this.master) this.master.gain.value = v ? 0.5 : 0; if (v) this.unlock(); }

  _tone(freq, dur, o = {}) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime + (o.delay || 0);
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
    const gv = o.gain ?? 0.2;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gv, t0 + (o.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master); osc.start(t0); osc.stop(t0 + dur + 0.03);
  }
  _noise(dur, o = {}) {
    if (!this.ctx || !this.enabled || !this.noiseBuf) return;
    const t0 = this.ctx.currentTime + (o.delay || 0);
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = o.filter || 'lowpass'; f.frequency.setValueAtTime(o.freq || 1200, t0);
    if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t0 + dur);
    f.Q.value = o.q ?? 0.8;
    const g = this.ctx.createGain(); const gv = o.gain ?? 0.2;
    g.gain.setValueAtTime(gv, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t0); src.stop(t0 + dur + 0.05);
  }

  play(name, o = {}) {
    if (!this.enabled) return;
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
    const v = o.v ?? 0.6;
    switch (name) {
      case 'grab': this._tone(320, 0.08, { type: 'sine', gain: 0.1, to: 460 }); break;
      case 'whoosh': this._noise(0.28, { filter: 'bandpass', freq: 500, to: 1600, gain: 0.22 * v, q: 1.2 }); break;
      case 'rocket': this._noise(0.5, { filter: 'bandpass', freq: 300, to: 1100, gain: 0.22 }); this._tone(110, 0.5, { type: 'sawtooth', gain: 0.08, to: 240 }); break;
      case 'throw': this._noise(0.2, { filter: 'bandpass', freq: 800, to: 1800, gain: 0.14 }); break;
      case 'drop': this._tone(180, 0.25, { type: 'sine', gain: 0.1, to: 70 }); break;
      case 'engine': this._tone(o.heavy ? 70 : 110, 0.5, { type: 'sawtooth', gain: 0.11, to: 150 }); this._noise(0.5, { filter: 'lowpass', freq: 500, gain: 0.1 }); break;
      case 'roar': this._tone(o.small ? 380 : 120, o.small ? 0.18 : 0.4, { type: 'sawtooth', gain: o.small ? 0.1 : 0.16, to: o.small ? 620 : 70 }); this._noise(0.3, { filter: 'bandpass', freq: 380, gain: 0.12, q: 1.5 }); break;
      case 'hit': this._tone(150 + v * 80, 0.11, { type: 'sine', gain: 0.25, to: 60 }); this._noise(0.07, { filter: 'lowpass', freq: 1400, gain: 0.12 }); if (o.crit) this._tone(880, 0.14, { type: 'triangle', gain: 0.12, to: 1400 }); break;
      case 'thud': this._tone(95, 0.16, { type: 'sine', gain: 0.22 * Math.max(0.35, v), to: 42 }); this._noise(0.09, { filter: 'lowpass', freq: 420, gain: 0.15 * v }); break;
      case 'bonk': this._tone(190, 0.13, { type: 'triangle', gain: 0.22, to: 75 }); this._tone(420, 0.06, { type: 'square', gain: 0.06, to: 220 }); break;
      case 'crit': this._tone(660, 0.1, { type: 'square', gain: 0.07, to: 1320 }); this._tone(990, 0.16, { type: 'triangle', gain: 0.12, delay: 0.05 }); break;
      case 'coin': this._tone(1180, 0.07, { type: 'triangle', gain: 0.1 }); this._tone(1560, 0.14, { type: 'triangle', gain: 0.1, delay: 0.055 }); break;
      case 'buy': [660, 880, 1320].forEach((f, i) => this._tone(f, 0.16, { type: 'triangle', gain: 0.12, delay: i * 0.06 })); break;
      case 'explode': this._tone(110, 0.45, { type: 'sine', gain: 0.42 * (0.5 + v * 0.5), to: 32 }); this._noise(0.55, { filter: 'lowpass', freq: 1800, to: 120, gain: 0.38 * (0.4 + v * 0.6) }); this._noise(0.12, { filter: 'highpass', freq: 1200, gain: 0.14 }); break;
      case 'ko': [660, 554, 440, 330].forEach((f, i) => this._tone(f, 0.22, { type: 'sawtooth', gain: 0.11, delay: i * 0.11, to: f * 0.94 })); this._tone(880, 0.6, { type: 'triangle', gain: 0.12, delay: 0.45 }); this._noise(0.5, { filter: 'bandpass', freq: 1200, gain: 0.12, delay: 0.45 }); break;
      case 'pop': this._tone(520, 0.08, { type: 'sine', gain: 0.18, to: 980 }); break;
      case 'boing': this._tone(160, 0.28, { type: 'sine', gain: 0.24, to: 560 }); this._tone(320, 0.22, { type: 'triangle', gain: 0.08, to: 880, delay: 0.02 }); break;
      case 'firework': this._noise(0.3, { filter: 'bandpass', freq: 1900, to: 500, gain: 0.2 }); this._tone(700, 0.2, { type: 'triangle', gain: 0.08, to: 200 }); break;
      case 'fire': this._noise(0.32, { filter: 'highpass', freq: 700, gain: 0.16 }); this._tone(220, 0.22, { type: 'sawtooth', gain: 0.06, to: 90 }); break;
      case 'zap': this._noise(0.18, { filter: 'highpass', freq: 1500, gain: 0.22 }); this._tone(1400, 0.14, { type: 'square', gain: 0.09, to: 180 }); this._tone(70, 0.3, { type: 'sawtooth', gain: 0.14, to: 40 }); break;
      case 'slash': this._noise(0.16, { filter: 'bandpass', freq: 2600, to: 700, gain: 0.2, q: 2 }); this._tone(900, 0.12, { type: 'sawtooth', gain: 0.07, to: 240 }); break;
      case 'buzz': this._tone(190, 0.45, { type: 'sawtooth', gain: 0.06, to: 240 }); break;
      case 'chomp': this._tone(130, 0.1, { type: 'square', gain: 0.14, to: 70 }); this._tone(120, 0.08, { type: 'square', gain: 0.1, to: 80, delay: 0.1 }); break;
      case 'dice': for (let i = 0; i < 4; i++) this._noise(0.04, { filter: 'bandpass', freq: 1400 + i * 220, gain: 0.13, delay: i * 0.055, q: 2 }); break;
      case 'portal': this._tone(180, 0.6, { type: 'sine', gain: 0.16, to: 720 }); this._noise(0.6, { filter: 'bandpass', freq: 300, to: 2400, gain: 0.12, q: 2 }); break;
      case 'charge': this._tone(220, 0.5, { type: 'sawtooth', gain: 0.13, to: 1400 }); break;
      case 'laser': this._tone(1200, 0.45, { type: 'sawtooth', gain: 0.07, to: 600 }); break;
      case 'rumble': this._noise(0.34, { filter: 'lowpass', freq: 140, gain: 0.32 }); this._tone(52, 0.34, { type: 'sine', gain: 0.25, to: 34 }); break;
      case 'freeze': [1200, 1600, 2000].forEach((f, i) => this._tone(f, 0.2, { type: 'triangle', gain: 0.07, delay: i * 0.05, to: f * 0.8 })); this._noise(0.3, { filter: 'highpass', freq: 3000, gain: 0.08 }); break;
      case 'space': this._tone(240, 0.5, { type: 'sine', gain: 0.12, to: 520 }); this._tone(360, 0.55, { type: 'triangle', gain: 0.07, to: 760, delay: 0.06 }); break;
      case 'slow': this._tone(520, 0.6, { type: 'sine', gain: 0.16, to: 140 }); this._tone(300, 0.5, { type: 'triangle', gain: 0.08, to: 90, delay: 0.05 }); break;
      case 'firework': break;
      case 'levelup': [523, 659, 784, 1047, 1319].forEach((f, i) => this._tone(f, 0.24, { type: 'triangle', gain: 0.13, delay: i * 0.075 })); this._noise(0.5, { filter: 'highpass', freq: 2500, gain: 0.05, delay: 0.3 }); break;
      case 'mission': [700, 1000, 1400].forEach((f, i) => this._tone(f, 0.18, { type: 'triangle', gain: 0.11, delay: i * 0.07 })); break;
      case 'click': this._tone(620, 0.05, { type: 'triangle', gain: 0.08, to: 820 }); break;
      case 'error': this._tone(180, 0.14, { type: 'square', gain: 0.08, to: 120 }); break;
      case 'crate': this._noise(0.25, { filter: 'bandpass', freq: 600, to: 2200, gain: 0.18 }); [392, 523, 659, 784, 1047].forEach((f, i) => this._tone(f, 0.22, { type: 'triangle', gain: 0.11, delay: 0.16 + i * 0.07 })); break;
      default: break;
    }
  }
}
