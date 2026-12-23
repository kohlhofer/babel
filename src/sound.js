// The tower's air: a low wind that opens up in the halls and closes in
// the corridors. Starts on the first click or key press.
export class Sound {
  constructor() {
    this.ctx = null;
    this.on = true;
    this.size = 0.3;
  }
  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    const len = ctx.sampleRate * 6;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let b = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b = (b + 0.02 * w) / 1.02; // brown noise
        d[i] = b * 3.5;
      }
      for (let i = 0; i < 4000; i++) {
        const t = i / 4000;
        d[i] = d[i] * t + d[len - 4000 + i] * (1 - t);
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    this.low = ctx.createBiquadFilter();
    this.low.type = 'lowpass';
    this.low.frequency.value = 300;
    this.band = ctx.createBiquadFilter();
    this.band.type = 'bandpass';
    this.band.frequency.value = 420;
    this.band.Q.value = 1.2;
    this.bandGain = ctx.createGain();
    this.bandGain.gain.value = 0.2;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    src.connect(this.low).connect(this.master);
    src.connect(this.band).connect(this.bandGain).connect(this.master);
    // a deep drone, two detuned voices
    this.drone = ctx.createGain();
    this.drone.gain.value = 0.05;
    for (const f of [41.2, 61.9, 82.9]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = f < 50 ? 1 : 0.35;
      o.connect(g).connect(this.drone);
      o.start();
    }
    this.drone.connect(this.master);
    this.master.connect(ctx.destination);
    src.start();
    this.master.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 4);
    this.t = 0;
  }
  toggle() {
    this.on = !this.on;
    if (this.ctx) this.master.gain.linearRampToValueAtTime(this.on ? 0.5 : 0, this.ctx.currentTime + 0.6);
  }
  update(dt, room, speed) {
    if (!this.ctx || !room) return;
    this.t += dt;
    const big = room.def.big ? 1 : 0;
    const open = room.sky ? 1 : 0;
    const target = 0.2 + 0.5 * big + 0.3 * open;
    this.size += (target - this.size) * Math.min(1, dt * 0.5);
    const gust = 0.5 + 0.5 * Math.sin(this.t * 0.23) * Math.sin(this.t * 0.071 + 1);
    const now = this.ctx.currentTime;
    this.low.frequency.setTargetAtTime(140 + 520 * this.size + 160 * gust * this.size, now, 0.5);
    this.band.frequency.setTargetAtTime(300 + 700 * this.size * gust, now, 0.8);
    this.bandGain.gain.setTargetAtTime(0.08 + 0.3 * this.size * gust, now, 0.8);
    this.drone.gain.setTargetAtTime(0.03 + 0.05 * (1 - this.size) + Math.min(0.02, speed * 0.001), now, 1);
  }
}
