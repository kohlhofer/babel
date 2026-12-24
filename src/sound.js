// The tower's air, and the walker's own steps in it: a low wind that opens up in the halls and closes in
// the corridors. What else is heard is in score.js. Starts on the first click or key press.
import { footfall, answer, acoustics, TAILS } from './steps.js';
import { SURF } from './walk.js';
import { Score } from './score.js';

export class Sound {
  constructor() {
    this.ctx = null;
    this.on = true;
    this.size = 0.3;
    this.at = { size: 12, open: 0 };
    this.steps = 0;
    this.tail = 0;
  }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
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
    // whatever adds up, it never clips
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -10; limit.ratio.value = 6; limit.attack.value = 0.01; limit.release.value = 0.4;
    this.master.connect(limit).connect(ctx.destination);
    src.start();
    this.master.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 4);
    this.t = 0;

    // steps go out dry, into four rooms of different depth, and off a far wall
    this.foot = ctx.createGain();
    this.foot.gain.value = 0.55;
    this.foot.connect(this.master);
    // made one at a time between frames, so the walk does not stop to listen
    const later = [];
    this.rooms = TAILS.map((T) => {
      const v = ctx.createConvolver(), g = ctx.createGain(), b = ctx.createBuffer(2, Math.round(ctx.sampleRate * T), ctx.sampleRate);
      v.normalize = false;
      g.gain.value = 0;
      for (let c = 0; c < 2; c++) later.push(() => b.copyToChannel(answer(T, ctx.sampleRate, Math.random), c));
      // the send is what fades: what already rings goes on ringing into the next room
      later.push(() => { v.buffer = b; this.foot.connect(g).connect(v).connect(this.master); });
      return g;
    });
    this.delay = ctx.createDelay(1);
    this.back = ctx.createGain();
    this.back.gain.value = 0;
    const dull = ctx.createBiquadFilter(), again = ctx.createGain();
    dull.type = 'lowpass'; dull.frequency.value = 1700;
    again.gain.value = 0.3;
    this.foot.connect(this.back).connect(this.delay).connect(dull).connect(this.master);
    dull.connect(again).connect(this.delay);
    this.feet = {};
    for (const s of Object.values(SURF)) {
      const set = (this.feet[s] = []);
      for (let k = 0; k < 7; k++) later.unshift(() => { const d = footfall(s, ctx.sampleRate, Math.random), b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.copyToChannel(d, 0); set.push(b); });
    }
    later.push(() => { this.score = new Score(ctx, this.master, buf); });
    const next = () => { const job = later.shift(); if (job) { job(); setTimeout(next, 24); } };
    next();
  }
  // a foot comes down: s.surf says on what, s.slope how hard
  step(s) {
    if (!this.feet || this.ctx.state !== 'running') return;
    const ctx = this.ctx, set = this.feet[s.surf] || this.feet[SURF.stone];
    if (!set.length) return;
    let k = Math.floor(Math.random() * set.length);
    if (k === this.lastFoot) k = (k + 1) % set.length;
    this.lastFoot = k;
    this.steps++;
    const src = ctx.createBufferSource(), g = ctx.createGain(), pan = ctx.createStereoPanner();
    src.buffer = set[k];
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    g.gain.value = (0.75 + 0.25 * Math.random()) * (s.slope < -0.1 ? 1.2 : 1) * Math.min(1.1, 0.55 + 0.2 * s.speed);
    pan.pan.value = 0.14 * s.side;
    src.connect(g).connect(pan).connect(this.foot);
    src.start();
  }
  // something went on in the tower: see happen.js
  happen(what, how) { if (this.score && this.ctx.state === 'running') this.score.happen(what, how, this.at); }
  toggle() {
    this.on = !this.on;
    if (this.ctx) this.master.gain.linearRampToValueAtTime(this.on ? 0.5 : 0, this.ctx.currentTime + 0.6);
  }
  // at: the way under the walker, with how big and how open it is there
  update(dt, at, mood) {
    if (!this.ctx || !at) return;
    this.t += dt;
    const ease = Math.min(1, dt * 1.5);
    this.at.size += (at.size - this.at.size) * ease;
    this.at.open += (at.open - this.at.open) * ease;
    const big = Math.min(1, Math.max(0, (this.at.size - 8) / 24)), open = Math.min(1, this.at.open * 2);
    const target = 0.2 + 0.5 * big + 0.3 * open;
    this.size += (target - this.size) * Math.min(1, dt * 0.5);
    const gust = 0.5 + 0.5 * Math.sin(this.t * 0.23) * Math.sin(this.t * 0.071 + 1);
    const now = this.ctx.currentTime;
    this.low.frequency.setTargetAtTime(140 + 520 * this.size + 160 * gust * this.size, now, 0.5);
    this.band.frequency.setTargetAtTime(300 + 700 * this.size * gust, now, 0.8);
    this.bandGain.gain.setTargetAtTime(0.08 + 0.3 * this.size * gust, now, 0.8);
    if (this.score) this.score.update(dt, this.at, mood);
    const a = acoustics(this.at.size, this.at.open);
    this.tail = a.T;
    this.rooms.forEach((g, k) => g.gain.setTargetAtTime(a.mix[k], now, 0.25));
    this.delay.delayTime.setTargetAtTime(a.delay, now, 1.2);
    this.back.gain.setTargetAtTime(a.echo, now, 0.4);
  }
}
