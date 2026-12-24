// The day outside, which goes on whether anyone walks the tower or not, and the
// weather that finds its way in. Each room is given the hour the walker will
// reach it; its own colours are then tinted by that hour. Pure arithmetic.
import { RNG, clamp, lerp } from './rng.js';

export const DAY_LENGTH = 24 * 60; // seconds of walking from one dawn to the next
const DAWN = 0.05; // the hour a journey starts at

// h: hour 0..1 from dawn. key: what falls in from outside, amb: what the walls
// hand round, fog: the far distance, day: how bright an opening is to look at.
const HOURS = [
  { h: 0.0, key: [1.2, 0.72, 0.56], amb: [0.72, 0.72, 0.98], fog: [0.72, 0.56, 0.62], day: [0.95, 0.68, 0.6], night: 0.12 },
  { h: 0.08, key: [1.45, 1.06, 0.66], amb: [0.78, 0.86, 1.1], fog: [0.88, 0.76, 0.64], day: [1.1, 0.9, 0.68], night: 0 },
  { h: 0.26, key: [1.32, 1.24, 1.08], amb: [0.8, 0.94, 1.12], fog: [0.76, 0.86, 0.96], day: [1, 1, 1], night: 0 },
  { h: 0.42, key: [1.4, 1.12, 0.76], amb: [0.8, 0.88, 1.06], fog: [0.9, 0.8, 0.66], day: [1.08, 0.94, 0.74], night: 0 },
  { h: 0.55, key: [1.5, 0.66, 0.3], amb: [0.56, 0.52, 0.86], fog: [0.76, 0.42, 0.36], day: [1.15, 0.52, 0.28], night: 0.15 },
  { h: 0.64, key: [0.42, 0.4, 0.6], amb: [0.3, 0.33, 0.56], fog: [0.2, 0.2, 0.34], day: [0.3, 0.3, 0.5], night: 0.75 },
  { h: 0.7, key: [0.3, 0.44, 0.72], amb: [0.17, 0.23, 0.4], fog: [0.075, 0.11, 0.2], day: [0.13, 0.19, 0.34], night: 1 },
  { h: 0.92, key: [0.3, 0.44, 0.72], amb: [0.17, 0.23, 0.4], fog: [0.075, 0.11, 0.2], day: [0.13, 0.19, 0.34], night: 1 },
  { h: 1.0, key: [1.2, 0.72, 0.56], amb: [0.72, 0.72, 0.98], fog: [0.72, 0.56, 0.62], day: [0.95, 0.68, 0.6], night: 0.12 },
];
const mix3 = (a, b, t) => a.map((v, k) => lerp(v, b[k], t));

export function hourTone(h) {
  h -= Math.floor(h);
  let k = 0;
  while (k < HOURS.length - 2 && HOURS[k + 1].h <= h) k++;
  const a = HOURS[k], b = HOURS[k + 1], t = clamp((h - a.h) / (b.h - a.h), 0, 1);
  return { key: mix3(a.key, b.key, t), amb: mix3(a.amb, b.amb, t), fog: mix3(a.fog, b.fog, t), day: mix3(a.day, b.day, t), night: lerp(a.night, b.night, t) };
}

// Which of the painted skies belongs to the hour.
export function hourSky(h) {
  h -= Math.floor(h);
  return h < 0.05 ? 'rose' : h < 0.17 ? 'gold' : h < 0.38 ? 'noon' : h < 0.49 ? 'gold' : h < 0.58 ? 'rose' : h < 0.65 ? 'dusk' : h < 0.95 ? 'moon' : 'rose';
}

export class Climate {
  // opts.hour and opts.air hold the hour or the weather still, for looking at one thing
  constructor(seed, opts = {}) {
    this.rng = new RNG((seed ^ 0x5bd1e995) >>> 0);
    this.opts = opts;
    this.clock = DAWN;
    this.air = 'clear';
    this.left = 3; // rooms until the weather may turn
  }
  // the weather and the hour for the next room
  next() {
    if (this.left-- <= 0) {
      const was = this.air;
      this.air = was !== 'clear' ? 'clear' : this.rng.weighted([['rain', 3], ['snow', 1.6], ['clear', 2]]);
      this.left = this.air === 'clear' ? this.rng.i(2, 4) : this.rng.i(1, 2);
    }
    const { hour, air } = this.opts;
    return { hour: hour === undefined || hour === null || Number.isNaN(hour) ? this.clock % 1 : hour, air: air || this.air };
  }
  passed(seconds) { this.clock += seconds / DAY_LENGTH; }
}

// The room's colours at that hour, in that weather.
export function weathered(room) {
  const { hour, air } = room.climate, open = room.name === 'exterior' || room.name === 'summit', t = hourTone(hour);
  // out of doors the painted sky already carries the hour; only the night has to be laid over it
  if (room.sky) {
    const n = clamp((t.night - 0.15) / 0.85, 0, 1), one = [1, 1, 1];
    const T = { key: mix3([1.15, 1.08, 1], t.key, n), amb: mix3([0.86, 0.94, 1.08], t.amb, n), fog: mix3(one, t.fog, n), day: mix3(one, t.day, n), night: t.night };
    if (open) Object.assign(t, T); else { t.key = T.key; t.fog = mix3(t.fog, T.fog, 0.5); t.sky = T.day; }
    t.sky = T.day;
  }
  const wet = air === 'rain' ? 1 : air === 'snow' ? 0.85 : 0;
  if (wet) {
    const grey = (c, to, k) => { const l = (c[0] + c[1] + c[2]) / 3; return c.map((v, i) => lerp(v, l * to[i], k)); };
    t.key = grey(t.key, air === 'rain' ? [0.36, 0.45, 0.56] : [0.5, 0.6, 0.72], 0.88 * wet * (1 - 0.6 * t.night));
    t.amb = grey(t.amb, [0.82, 0.95, 1.1], 0.7 * wet);
    t.fog = grey(t.fog, [0.6, 0.72, 0.82], 0.75 * wet);
    t.day = grey(t.day, [0.6, 0.7, 0.8], 0.8 * wet);
    if (t.sky) t.sky = grey(t.sky, [0.55, 0.62, 0.7], 0.8 * wet);
  }
  // how far the eye is kept from making day of it
  const dim = 1 - (open ? 0.42 : 0.05) * t.night - (air === 'rain' ? (open ? 0.24 * (1 - 0.6 * t.night) : 0.05) : 0);
  return { ...t, dim, wet: air === 'rain' ? (open ? 1 : 0.4) : 0, open };
}
