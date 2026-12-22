// SUNSPILL KART GP — fully synthesised WebAudio: engine, drift hiss, pickups,
// countdown beeps and a little finish fanfare. No audio files.

export class Sound {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // engine: two detuned saws through a lowpass, pitch follows speed
    this.engOsc = this.ctx.createOscillator(); this.engOsc.type = 'sawtooth';
    this.engOsc2 = this.ctx.createOscillator(); this.engOsc2.type = 'square';
    this.engFilter = this.ctx.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 700;
    this.engGain = this.ctx.createGain(); this.engGain.gain.value = 0;
    this.engOsc.connect(this.engFilter); this.engOsc2.connect(this.engFilter);
    this.engFilter.connect(this.engGain); this.engGain.connect(this.master);
    this.engOsc.start(); this.engOsc2.start();
    // drift / wind noise
    const len = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = this.ctx.createBufferSource(); this.noise.buffer = buf; this.noise.loop = true;
    this.noiseFilter = this.ctx.createBiquadFilter(); this.noiseFilter.type = 'bandpass'; this.noiseFilter.frequency.value = 900;
    this.noiseGain = this.ctx.createGain(); this.noiseGain.gain.value = 0;
    this.noise.connect(this.noiseFilter); this.noiseFilter.connect(this.noiseGain); this.noiseGain.connect(this.master);
    this.noise.start();
  }
  engine(speedPct, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 55 + speedPct * 190;
    this.engOsc.frequency.setTargetAtTime(f, t, 0.05);
    this.engOsc2.frequency.setTargetAtTime(f * 1.5 + 3, t, 0.05);
    this.engFilter.frequency.setTargetAtTime(500 + speedPct * 1600, t, 0.08);
    this.engGain.gain.setTargetAtTime(this.muted || !racing ? 0 : 0.045 + speedPct * 0.05, t, 0.09);
    this.noiseGain.gain.setTargetAtTime(this.muted ? 0 : (drifting ? 0.10 : speedPct * 0.025), t, 0.07);
    this.noiseFilter.frequency.setTargetAtTime(drifting ? 1600 : 700, t, 0.1);
  }
  tone(freq, dur = 0.15, type = 'sine', vol = 0.18, slide = 0, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  beep(go) { this.tone(go ? 880 : 440, go ? 0.5 : 0.22, 'square', 0.14); if (go) this.tone(1320, 0.5, 'sine', 0.10, 0, 0.02); }
  pickup() { this.tone(990, 0.1, 'sine', 0.16); this.tone(1480, 0.16, 'sine', 0.14, 0, 0.07); }
  coin() { this.tone(1560, 0.07, 'square', 0.07); this.tone(2090, 0.12, 'square', 0.06, 0, 0.05); }
  boost() { this.tone(320, 0.45, 'sawtooth', 0.12, 900); }
  spin() { this.tone(700, 0.55, 'triangle', 0.16, -520); }
  bump() { this.tone(110, 0.16, 'sine', 0.22, -50); }
  shieldUp() { this.tone(620, 0.3, 'sine', 0.13, 480); }
  lap(final) { [660, 880, 1100].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.15, 0, i * 0.11)); if (final) this.tone(1320, 0.4, 'triangle', 0.16, 0, 0.36); }
  fanfare() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.17, 0, i * 0.16)); }
  toggleMute() { this.muted = !this.muted; return this.muted; }
}
