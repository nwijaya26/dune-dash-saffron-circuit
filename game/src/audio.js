// audio.js — tiny WebAudio synth: engine hum, countdown beeps, item jingles
// and a plucked desert-scale music loop. No audio files, no network.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.musicTimer = 0;
    this.noteIndex = 0;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  tone(freq, dur, type = 'square', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  countdown(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.2); }
  pickup() { this.tone(660, 0.09, 'triangle', 0.18); this.tone(990, 0.14, 'triangle', 0.18, null, 0.08); }
  coin() { this.tone(1320, 0.07, 'sine', 0.12); this.tone(1760, 0.1, 'sine', 0.1, null, 0.05); }
  boost() { this.tone(220, 0.45, 'sawtooth', 0.14, 880); }
  hit() { this.tone(300, 0.35, 'square', 0.16, 90); }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.2, null, i * 0.14));
  }

  // Engine pitch follows speed; music plucks a hijaz-flavoured loop in race.
  update(dt, speedRatio, racing) {
    if (!this.ctx) return;
    const target = this.muted || !racing ? 0 : 0.028 + Math.abs(speedRatio) * 0.05;
    this.engineGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    this.engineOsc.frequency.setTargetAtTime(70 + Math.abs(speedRatio) * 190, this.ctx.currentTime, 0.06);
    if (!racing || this.muted) return;
    this.musicTimer -= dt;
    if (this.musicTimer <= 0) {
      this.musicTimer = 0.24;
      const scale = [293.7, 311.1, 370, 392, 440, 466.2, 554.4, 587.3];
      const pattern = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 3, 2];
      const f = scale[pattern[this.noteIndex % pattern.length]];
      this.noteIndex++;
      this.tone(f, 0.22, 'triangle', 0.055);
      if (this.noteIndex % 8 === 0) this.tone(146.8, 0.5, 'sine', 0.09);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
