// Synthesised sound: propeller drone that follows the throttle, wind
// rush, and small chimes for rings, drops and touchdown. No audio files.
export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    // Propeller: two detuned saws through a lowpass, gain by throttle.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.oscA = ctx.createOscillator();
    this.oscA.type = 'sawtooth';
    this.oscA.frequency.value = 62;
    this.oscB = ctx.createOscillator();
    this.oscB.type = 'square';
    this.oscB.frequency.value = 31;
    this.oscA.connect(filter); this.oscB.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(ctx.destination);
    this.oscA.start(); this.oscB.start();
    // Wind: filtered noise, gain by airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 700; band.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(band); band.connect(this.windGain);
    this.windGain.connect(ctx.destination);
    noise.start();
  }

  update(s) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const flying = s.phase === 'flying' && !this.muted;
    this.engineGain.gain.setTargetAtTime(flying ? 0.028 + s.throttle * 0.05 : 0, t, 0.12);
    this.oscA.frequency.setTargetAtTime(48 + s.throttle * 58, t, 0.1);
    this.oscB.frequency.setTargetAtTime(24 + s.throttle * 29, t, 0.1);
    this.windGain.gain.setTargetAtTime(
      flying ? Math.min(0.075, Math.max(0, (s.speed - 34) * 0.0016)) : 0, t, 0.2);
  }

  chime(notes) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.11;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(start); osc.stop(start + 0.55);
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
