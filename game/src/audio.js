// audio.js — every sound is synthesised with WebAudio: engine note follows
// the throttle, wind follows airspeed, plus chimes, warnings and thumps.
// Nothing is loaded from disk or network.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
  }

  // Browsers require a user gesture before audio; called on first input.
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;

    // Engine: two detuned saws through a lowpass, gain tied to throttle.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 620;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 55;
    const sub = ctx.createOscillator();
    sub.type = 'square'; sub.frequency.value = 28;
    const subGain = ctx.createGain(); subGain.gain.value = 0.5;
    this.engineOsc.connect(lp); sub.connect(subGain); subGain.connect(lp);
    lp.connect(this.engineGain); this.engineGain.connect(ctx.destination);
    this.engineOsc.start(); sub.start();
    this.subOsc = sub;

    // Wind: looping filtered noise, gain tied to airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28; // pinkish
      data[i] = last * 1.6;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 480; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    noise.connect(this.windFilter); this.windFilter.connect(this.windGain);
    this.windGain.connect(ctx.destination);
    noise.start();
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx && m) {
      this.engineGain.gain.value = 0;
      this.windGain.gain.value = 0;
    }
  }

  // Continuous flight sounds, updated every frame.
  updateFlight(throttle, speedMs, flying) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 42 + throttle * 96 : 0;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.subOsc.frequency.setTargetAtTime(rpm * 0.5, t, 0.08);
    this.engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.075 : 0, t, 0.12);
    const wind = Math.min(0.16, Math.max(0, (speedMs - 18) / 420));
    this.windGain.gain.setTargetAtTime(flying ? wind : 0, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(340 + speedMs * 7, t, 0.15);
  }

  tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const t0 = ctx.currentTime + when;
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  ringChime() { this.tone(880, 0.16, 'sine', 0.14); this.tone(1318, 0.24, 'sine', 0.12, 0.09); }
  gateBuzz() { this.tone(196, 0.22, 'square', 0.07); }
  warningBeep() { this.tone(1175, 0.13, 'square', 0.055); }
  cargoAway() { this.tone(520, 0.3, 'sine', 0.1, 0, 240); }
  splash() { this.tone(300, 0.4, 'triangle', 0.12, 0, 90); }
  touchdownThump(firm) {
    this.tone(firm ? 68 : 82, 0.28, 'sine', firm ? 0.3 : 0.18, 0, 40);
    this.tone(1400, 0.06, 'triangle', 0.04);
  }
  crashBoom() {
    this.tone(90, 0.9, 'sawtooth', 0.28, 0, 32);
    this.tone(55, 1.2, 'sine', 0.34, 0, 26);
  }
  fanfare(grade) {
    const notes = grade === 'S' ? [523, 659, 784, 1046] : [523, 659, 784];
    notes.forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.13, i * 0.13));
  }
  click() { this.tone(660, 0.05, 'triangle', 0.06); }
  gearClunk() { this.tone(120, 0.16, 'square', 0.08, 0, 70); }
}
