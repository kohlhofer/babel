// Seeded randomness. Everything in the tower derives from one seed.

export class RNG {
  constructor(seed) {
    this.s = (seed >>> 0) || 1;
  }
  f() {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  r(a, b) {
    return a + (b - a) * this.f();
  }
  i(a, b) {
    return Math.floor(this.r(a, b + 1));
  }
  chance(p) {
    return this.f() < p;
  }
  sign() {
    return this.f() < 0.5 ? -1 : 1;
  }
  pick(arr) {
    return arr[Math.floor(this.f() * arr.length)];
  }
  // items: [[value, weight], ...]
  weighted(items) {
    let total = 0;
    for (const it of items) total += it[1];
    let x = this.f() * total;
    for (const it of items) {
      x -= it[1];
      if (x <= 0) return it[0];
    }
    return items[items.length - 1][0];
  }
  fork() {
    return new RNG(Math.floor(this.f() * 4294967296));
  }
}

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};

// Smooth aperiodic wobble for the camera: a few incommensurate sines.
export function wobble(t, k) {
  return (
    Math.sin(t * 0.131 + k * 1.7) * 0.5 +
    Math.sin(t * 0.0717 + k * 4.1) * 0.3 +
    Math.sin(t * 0.0391 + k * 9.3) * 0.2
  );
}

export const mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
