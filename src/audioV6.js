export class V6HybridAudioEngine {
  constructor() {
    this.ctx = null;
    this.osc1 = null;
    this.osc2 = null;
    this.gain = null;
    this.started = false;
  }

  unlockAndStart() {
    if (this.started) {
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.osc1 = this.ctx.createOscillator();
    this.osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    this.gain = this.ctx.createGain();

    this.osc1.type = "sawtooth";
    this.osc2.type = "triangle";
    filter.type = "lowpass";
    filter.frequency.value = 680;
    this.gain.gain.value = 0.04;

    this.osc1.connect(filter);
    this.osc2.connect(filter);
    filter.connect(this.gain);
    this.gain.connect(this.ctx.destination);

    this.osc1.start();
    this.osc2.start();
    this.started = true;
  }

  updateFromSpeed(speedKmh, throttle) {
    if (!this.started || !this.ctx) return;
    const gear = Math.min(8, Math.max(1, Math.floor(speedKmh / 43) + 1));
    const rpm = 4400 + ((speedKmh % 44) * 210) + gear * 320;
    const baseFreq = (rpm / 60) * 3;
    const now = this.ctx.currentTime;
    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.osc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);
    this.gain.gain.setTargetAtTime(0.025 + throttle * 0.045, now, 0.05);
  }
}
