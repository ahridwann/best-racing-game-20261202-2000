// Synthesised sound only: no audio files, no network. A WebAudio engine hum
// whose pitch follows the speed, countdown beeps, a finish jingle, and a soft
// scrape when the car leaves the asphalt. Everything is created on the first
// user gesture, and every call is safe when audio is off or unavailable.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.scrapeGain = null;
    this.enabled = true;
    this.started = false;
  }

  /** Call from a user gesture (click / keypress). Safe to call repeatedly. */
  unlock() {
    if (this.started) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.started = true;
      // Engine: two detuned saws through a low-pass, gain tied to speed.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter);
      this.engineOsc2.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      this.engineOsc2.start();
      // Scrape: looped noise, silent until the car leaves the track.
      const noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      this.scrapeGain = this.ctx.createGain();
      this.scrapeGain.gain.value = 0;
      src.connect(band);
      band.connect(this.scrapeGain);
      this.scrapeGain.connect(this.ctx.destination);
      src.start();
    } catch {
      this.ctx = null;
    }
  }

  /** Called every frame while racing: speed in px/s, 0..1 off-track amount. */
  update(speedKmh, offTrack, racing) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const rpm = 52 + (speedKmh / 205) * 118;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 1.494, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.028 + (speedKmh / 205) * 0.035 : 0, t, 0.1);
    this.scrapeGain.gain.setTargetAtTime(offTrack && racing ? 0.05 : 0, t, 0.08);
  }

  beep(freq, seconds, when = 0) {
    if (!this.ctx || !this.enabled) return;
    try {
      const t = this.ctx.currentTime + when;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + seconds + 0.02);
    } catch {
      // A beep is garnish; a failed one never stops the race.
    }
  }

  countdownTick(final) {
    this.beep(final ? 880 : 440, final ? 0.5 : 0.16);
  }

  finishJingle() {
    [523, 659, 784, 1046].forEach((f, i) => this.beep(f, 0.32, i * 0.14));
  }
}
