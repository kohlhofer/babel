// What is heard in the tower apart from wind and footsteps: long tones that
// might be the building or might be music, rain where it gets in, water
// dripping, birds, thunder, a bell. All of it made here, nothing recorded.
import { answer } from './steps.js';
import { clamp } from './rng.js';

// Each chord is a stack over a low root; neighbours share notes, so one leans
// into the next. Midi numbers. By day it opens upward, by night it closes in.
const DAY = [[38, 45, 50, 57, 64, 66], [35, 42, 50, 57, 62, 69], [43, 50, 55, 59, 66, 69], [40, 47, 55, 59, 64, 71], [38, 45, 52, 57, 61, 69]];
const NIGHT = [[38, 45, 50, 53, 60, 64], [34, 41, 50, 53, 57, 65], [36, 43, 50, 55, 58, 67], [31, 43, 50, 53, 58, 62], [33, 45, 48, 52, 59, 64]];
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const r = (a, b) => a + (b - a) * Math.random();

export class Score {
  constructor(ctx, out, noise) {
    this.ctx = ctx;
    this.noise = noise;
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
    this.gain = gain; this.filter = filter;
    // one very large room that everything far away is heard through
    const hall = ctx.createConvolver(), T = 6.5, ir = ctx.createBuffer(2, Math.round(ctx.sampleRate * T), ctx.sampleRate);
    for (let c = 0; c < 2; c++) ir.copyToChannel(answer(T, ctx.sampleRate, Math.random), c);
    hall.normalize = false; hall.buffer = ir; hall.connect(gain(0.5, out));
    this.far = gain(1, hall);
    this.near = gain(1, out);
    this.tones = gain(0.0, null);
    this.tones.connect(gain(0.55, out)); this.tones.connect(gain(0.5, hall));
    this.open = filter('lowpass', 500, 0.3, this.tones);
    // voices sung on an open vowel, only when there is something to see
    this.choir = gain(0, this.far);
    this.vowel = [[430, 5, 1], [820, 7, 0.5], [2500, 9, 0.12]].map(([f, q, g]) => filter('bandpass', f, q, gain(g, this.choir)));
    // rain: the hiss of it, and the body of it on stone
    const loop = (rate) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(0, r(0, 5)); return s; };
    this.rain = gain(0, out);
    loop(1.9).connect(filter('highpass', 1700, 0.3, gain(3.4, this.rain)));
    loop(1.3).connect(filter('bandpass', 620, 0.5, gain(0.5, this.rain)));
    this.k = Math.floor(r(0, DAY.length));
    this.chordAt = 0;
    this.dripAt = 0;
    this.t = 0;
  }

  // a tone that swells and goes, a little out of tune with itself
  _tone(f, start, up, hold, down, level, sung) {
    const ctx = this.ctx, g = this.gain(0), end = start + up + hold + down;
    for (const d of [-1, 1]) {
      const o = ctx.createOscillator(), p = ctx.createStereoPanner(), lfo = ctx.createOscillator(), depth = this.gain(f * (sung ? 0.005 : 0.0015), o.frequency);
      o.type = 'sawtooth';
      o.frequency.value = f * 2 ** ((d * r(2, 5)) / 1200);
      lfo.frequency.value = sung ? r(4.4, 5.4) : r(0.1, 0.3);
      lfo.connect(depth);
      p.pan.value = d * r(0.2, 0.75);
      o.connect(p).connect(g);
      for (const s of [o, lfo]) { s.start(start); s.stop(end + 0.1); }
    }
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(level, start + up);
    g.gain.setValueAtTime(level, start + up + hold);
    g.gain.linearRampToValueAtTime(0, end);
    if (sung) for (const v of this.vowel) g.connect(v); else g.connect(this.open);
  }
  _chord(mood) {
    const set = mood.night > 0.5 ? NIGHT : DAY, now = this.ctx.currentTime + 0.05, len = r(15, 22);
    this.k = (this.k + (Math.random() < 0.7 ? 1 : 2)) % set.length;
    const C = set[this.k];
    C.forEach((m, i) => { if (i > 1 && Math.random() < 0.3) return; const f = hz(m); this._tone(f, now + r(0, 4) * (i ? 1 : 0), r(5, 8), len - 9, r(7, 11), (0.05 / (1 + i * 0.35)) * (i ? 1 : 1.5)); });
    // now and then one clear note by itself, like something struck a long way off
    if (Math.random() < 0.75) this._struck(hz(C[C.length - 1 - Math.floor(r(0, 3))] + 12), now + r(3, len - 3), 0.045);
    this.chordAt = this.t + len;
  }
  _struck(f, at, level) {
    for (const [m, g, d] of [[1, 1, 5], [2.76, 0.28, 1.8], [5.4, 0.1, 0.7]]) {
      const o = this.ctx.createOscillator(), e = this.gain(0, this.far);
      o.frequency.value = f * m; o.connect(e);
      e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(level * g, at + 0.006); e.gain.exponentialRampToValueAtTime(1e-4, at + d);
      o.start(at); o.stop(at + d + 0.05);
    }
  }
  // a burst out of the noise: [seconds from start, level] points
  _burst(at, points, type, f0, f1, q, to, rate = 1) {
    const s = this.ctx.createBufferSource(), g = this.gain(0, to), f = this.filter(type, f0, q, g), end = at + points[points.length - 1][0];
    s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate;
    f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, end);
    g.gain.setValueAtTime(0, at);
    for (const [t, v] of points) g.gain.linearRampToValueAtTime(v, at + t);
    s.connect(f); s.start(at, r(0, 5)); s.stop(end + 0.05);
  }

  happen(what, how) {
    const now = this.ctx.currentTime + 0.02;
    if (what === 'bell') {
      // the partials of a cast bell: hum, prime, tierce, quint, nominal and above
      const f = r(92, 118);
      for (let n = 0; n < how.n; n++) for (const [m, g, d] of [[0.5, 0.8, 9], [1, 0.7, 7], [1.19, 0.5, 5], [1.5, 0.28, 4], [2, 0.55, 3.4], [2.74, 0.2, 2], [4.07, 0.1, 1.1]]) {
        const at = now + n * 5 + 0.01 * m, o = this.ctx.createOscillator(), e = this.gain(0, this.far);
        o.frequency.value = f * m * (1 + r(-0.0015, 0.0015)); o.connect(e);
        e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(0.12 * g, at + 0.012); e.gain.exponentialRampToValueAtTime(1e-4, at + d);
        o.start(at); o.stop(at + d + 0.05);
      }
    } else if (what === 'tremor') {
      const L = how.long, k = how.hard;
      this._burst(now, [[0.8, 1.6 * k], [L * 0.5, 2.6 * k], [L, 0]], 'lowpass', 55, 85, 0.8, this.near, 0.6);
      this._burst(now + 0.3, [[0.6, 0.35 * k], [L * 0.6, 0.6 * k], [L * 1.1, 0]], 'bandpass', 240, 130, 1.2, this.far, 0.8);
      for (let n = 0; n < 9 * k; n++) { const at = now + r(1, L + 2.5); this._burst(at, [[0.004, r(0.4, 1.6)], [r(0.04, 0.12), 0]], 'bandpass', r(500, 1900), r(300, 700), 2, this.far, 1.6); }
    } else if (what === 'thunder') {
      const at = now + 0.25 + how.far, k = how.k;
      if (how.far < 1.4) this._burst(at, [[0.01, 2.4 * k], [0.12, 0.8 * k], [0.2, 1.7 * k], [0.7, 0]], 'bandpass', 1600, 300, 0.5, this.far, 2);
      this._burst(at + 0.05, [[0.15, 3 * k], [0.9, 1.4 * k], [1.5, 2.3 * k], [3.2, 0.9 * k], [7, 0]], 'lowpass', 260, 60, 0.4, this.far);
      this._burst(at + 0.05, [[0.1, 1.5 * k], [2, 0.8 * k], [5, 0]], 'lowpass', 90, 50, 0.7, this.near);
    } else if (what === 'wings') {
      for (let b = 0; b < 7; b++) {
        const p = [], beat = r(0.085, 0.12), n = Math.round(r(10, 22)), lead = r(0, 0.7);
        for (let i = 0; i < n; i++) { const v = 0.5 * (1 - i / n) * r(0.7, 1); p.push([i * beat + beat * 0.3, v], [i * beat + beat * 0.85, v * 0.08]); }
        p.push([n * beat + 0.1, 0]);
        this._burst(now + lead, p, 'bandpass', r(700, 1300), r(900, 1500), 0.9, b < 3 ? this.near : this.far, 1.5);
      }
    } else if (what === 'strike') {
      this._burst(now, [[0.01, 0.8], [0.09, 0.15], [0.16, 0.6], [0.8, 0]], 'bandpass', 3800, 1100, 0.8, this.near, 2.4);
    }
  }

  // at: size and openness round the walker. mood: night, air, water, awe, paused
  update(dt, at, mood) {
    this.t += dt;
    const now = this.ctx.currentTime, big = clamp((at.size - 8) / 26, 0, 1), set = (p, v, tc) => p.setTargetAtTime(v, now, tc);
    if (this.t > this.chordAt) this._chord(mood);
    // stopping before something great, the tones open up and voices come into them
    const amount = clamp(0.32 + 0.5 * big + 0.5 * mood.awe, 0, 1.2);
    set(this.tones.gain, amount * 0.9, 2);
    set(this.open.frequency, 260 + 500 * big + 1500 * mood.awe - 90 * mood.night, 1.6);
    set(this.choir.gain, 0.9 * mood.awe, 1.4);
    if (mood.awe > 0.35 && !this.sang) { this.sang = true; const C = (mood.night > 0.5 ? NIGHT : DAY)[this.k]; C.slice(2).forEach((m, i) => this._tone(hz(m + (i > 2 ? 0 : 12)), now + 0.1 + i * 0.7, 2.6, 3.5, 6, 0.1, true)); }
    if (mood.awe < 0.05) this.sang = false;
    set(this.rain.gain, mood.air === 'rain' ? 0.1 + 0.28 * clamp(at.open * 2, 0, 1) + 0.08 * big : 0, 1.5);
    if ((mood.water || mood.air === 'rain') && this.t > this.dripAt) {
      this.dripAt = this.t + r(0.25, mood.water ? 1.8 : 2.6);
      const f = r(700, 1900), o = this.ctx.createOscillator(), e = this.gain(0, this.far), p = now + 0.02;
      o.frequency.setValueAtTime(f, p); o.frequency.exponentialRampToValueAtTime(f * 1.7, p + 0.05); o.connect(e);
      e.gain.setValueAtTime(0, p); e.gain.linearRampToValueAtTime(r(0.05, 0.16), p + 0.003); e.gain.exponentialRampToValueAtTime(1e-4, p + r(0.05, 0.12));
      o.start(p); o.stop(p + 0.15);
    }
  }
}
