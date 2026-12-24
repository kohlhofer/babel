// What grew here, and what was hung up and forgotten: round limbs, leaves in
// masses, blades of grass, cloth in folds. Nothing in this file has a corner.
//
// Each of these draws from the room's own dice only what fixes its place and
// size; the finish comes from private dice, so it can change without moving the room.
import { MAT } from '../geo.js';
import { RNG, lerp, mulc } from '../rng.js';

const own = (x, y, z) => new RNG(Math.abs(Math.round(x * 1009 + y * 4001 + z * 9173)) + 7);
const BARK = [0.24, 0.195, 0.15], DEAD = [0.34, 0.31, 0.265];

// from a to b through a bend at c
const bend = (a, c, b, n) => Array.from({ length: n + 1 }, (_, k) => { const t = k / n, s = 1 - t; return [0, 1, 2].map((q) => s * s * a[q] + 2 * s * t * c[q] + t * t * b[q]); });
const taper = (n, r0, r1) => Array.from({ length: n + 1 }, (_, k) => lerp(r0, r1, k / n));

// A tree that has had the place to itself: leaning, open, its limbs showing.
export function tree(R, x, y, z, s = 1, green = null) {
  const g = R.g, rng = R.rng, my = own(x, y, z);
  const gc = green || [rng.r(0.2, 0.3), rng.r(0.29, 0.37), rng.r(0.12, 0.18)];
  const th = rng.r(4, 7) * s, lx = rng.r(-1, 1) * s, lz = rng.r(-1, 1) * s, K = [x + lx, y + th, z + lz];
  const T = bend([x, y - 0.3, z], [x + lx * 0.1 + my.r(-0.5, 0.5) * s, y + th * 0.55, z + lz * 0.1 + my.r(-0.5, 0.5) * s], K, 7);
  g.limb(T, [0.72, 0.46, 0.38, 0.34, 0.31, 0.29, 0.27, 0.24].map((r) => r * s), BARK, 9);
  const n = rng.i(4, 6), a0 = rng.r(0, 6.28);
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * 6.28 + rng.r(-0.4, 0.4), l = rng.r(1.8, 3.3) * s, up = rng.r(0.6, 3.4) * s;
    const p = [K[0] + Math.cos(a) * l, K[1] + up, K[2] + Math.sin(a) * l];
    // it leaves the trunk a little below the top, goes out, then turns up to the light
    const from = T[k % 2 ? 6 : 7], c = [lerp(from[0], p[0], 0.62), lerp(from[1], p[1], 0.2), lerp(from[2], p[2], 0.62)], B = bend(from, c, p, 5);
    g.limb(B, taper(5, 0.18 * s, 0.045 * s), BARK, 6);
    const bare = rng.chance(0.16);
    for (let q = 0; q < (bare ? 3 : 1); q++) {
      const o = B[q + 2], e = [o[0] + my.r(-1, 1) * s, o[1] + my.r(0.5, 1.3) * s, o[2] + my.r(-1, 1) * s];
      g.limb(bend(o, [lerp(o[0], e[0], 0.7), lerp(o[1], e[1], 0.3), lerp(o[2], e[2], 0.7)], e, 3), taper(3, 0.075 * s, 0.018 * s), BARK, 5);
    }
    if (bare) continue;
    const r = rng.r(1.2, 2.1) * s;
    const flat = rng.r(0.55, 0.8), c1 = mulc(gc, rng.r(0.8, 1.15));
    g.blob(p[0], p[1] + r * 0.2, p[2], r * 1.05, r * flat, r * 1.05, c1, MAT.FOLIAGE, 0, rng, s > 1.2 ? 1 : 0);
    const a2 = my.r(0, 6.28), r2 = r * my.r(0.5, 0.68);
    g.crown(p[0] + Math.cos(a2) * r * 0.85, p[1] + r * my.r(-0.25, 0.5), p[2] + Math.sin(a2) * r * 0.85, r2, r2 * 0.75, r2, mulc(c1, my.r(0.9, 1.12)));
  }
}

// A dead one.
export function snag(R, x, y, z, s = 1) {
  const g = R.g, rng = R.rng, my = own(x, y, z);
  const grow = (p, d, l, t, n) => {
    const q = [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l], w = l * 0.16;
    const c = [lerp(p[0], q[0], 0.5) + my.r(-w, w), lerp(p[1], q[1], 0.5) + my.r(-w, w), lerp(p[2], q[2], 0.5) + my.r(-w, w)];
    const r = taper(4, t, n > 0 ? t * 0.6 : t * 0.15);
    if (n === 3) r[0] *= 1.6;
    g.limb(bend(p, c, q, 4), r, DEAD, n > 1 ? 7 : 5);
    if (n > 0) for (let k = rng.i(2, 3); k > 0; k--) {
      const e = [d[0] + rng.r(-0.8, 0.8), d[1] * 0.8 + rng.r(-0.1, 0.4), d[2] + rng.r(-0.8, 0.8)], m = Math.hypot(e[0], e[1], e[2]) || 1;
      grow(q, [e[0] / m, e[1] / m, e[2] / m], l * rng.r(0.5, 0.75), t * 0.58, n - 1);
    }
  };
  grow([x, y - 0.2, z], [rng.r(-0.15, 0.15), 1, rng.r(-0.15, 0.15)], rng.r(3, 4.6) * s, 0.32 * s, 3);
}

// Grass in a joint: blades that rise together and fall apart.
export function tuft(R, x, y, z, s = 1) {
  const g = R.g, rng = R.rng, my = own(x, y, z), c = [rng.r(0.24, 0.36), rng.r(0.28, 0.36), rng.r(0.12, 0.18)];
  const blade = (px, pz, a, h, lean) => {
    const w = 0.021 * (0.6 + 0.4 * s), ca = Math.cos(a), sa = Math.sin(a), ox = -sa * w, oz = ca * w, k = my.r(0.85, 1.2);
    const l = Math.hypot(0.45, 1), N = [(ca * 0.45) / l, 1 / l, (sa * 0.45) / l], id = [];
    for (const [t, q] of [[0, 1], [0.4, 0.95], [0.75, 0.6], [1, 0]]) {
      const f = lean * t * t, yy = y + h * t * (1 - 0.32 * t * Math.min(1, lean / h)), col = mulc(c, k * (0.62 + 0.55 * t));
      for (const e of q ? [-1, 1] : [0]) id.push(g._v(px + ca * f + ox * q * e, yy, pz + sa * f + oz * q * e, N[0], N[1], N[2], t * t * 0.45, t, col, MAT.FOLIAGE, 2));
    }
    for (const [i, j, m] of [[0, 1, 2], [1, 3, 2], [2, 3, 4], [3, 5, 4], [4, 5, 6]]) g.i.push(id[i], id[j], id[m], id[i], id[m], id[j]);
  };
  for (let k = 0; k < 9; k++) {
    const a = rng.r(0, 6.28), h = rng.r(0.18, 0.5) * s;
    rng.r(0, 1); rng.r(0, 1);
    const q = 0.16 * s, dx = rng.r(-1, 1) * q, dz = rng.r(-1, 1) * q;
    blade(x + dx, z + dz, a, h * 1.15, h * my.r(0.2, 0.9));
    blade(x + dx * 0.5 + my.r(-0.04, 0.04), z + dz * 0.5 + my.r(-0.04, 0.04), a + my.r(1.5, 4.5), h * my.r(0.5, 0.9), h * my.r(0.4, 0.9));
  }
}

// Tall slim cypress, gone thin.
export function cypress(R, x, y, z, s = 1) {
  const g = R.g, rng = R.rng, h = rng.r(8, 15) * s, c = [0.15, 0.23, 0.14];
  g.limb([[x, y - 0.2, z], [x, y + h * 0.12, z], [x, y + h * 0.9, z]], [0.24 * s, 0.16 * s, 0.04 * s], BARK, 7);
  for (let k = 0; k < 4; k++) if (!rng.chance(0.12)) { const t = k / 4, r = (1.35 - t * 0.95) * s; g.blob(x + rng.r(-0.15, 0.15), y + h * (0.24 + t * 0.7), z, r, h * 0.2, r, mulc(c, rng.r(0.8, 1.2)), MAT.FOLIAGE, 0, rng, 0); }
}

// One tendril hanging d metres from p, in front of whatever faces along out.
export function strand(g, p, d, out, col) {
  const my = own(p[0], p[1] + d, p[2]), n = Math.min(26, Math.max(3, Math.round(d / 0.17))), step = d / n, size = Math.max(0.2, step * 1.35);
  const side = [out[2], 0, -out[0]], ph = my.r(0, 6.28), amp = my.r(0.04, 0.14);
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, w = Math.sin(ph + t * d * 1.1) * amp * Math.min(1, t * 3), e = k % 2 ? 1 : -1, m = size * lerp(1.15, 0.6, t) * my.r(0.8, 1.2);
    const q = [p[0] + side[0] * w + out[0] * my.r(0, 0.09), p[1] - t * d, p[2] + side[2] * w + out[2] * my.r(0, 0.09)];
    const b = e * my.r(0.25, 0.75), dn = -Math.sqrt(1 - b * b), a = [side[0] * b, dn, side[2] * b], c = mulc(col, my.r(0.78, 1.2));
    for (const f of [1, -1]) { const F = [out[0] * f, 0, out[2] * f]; g.leaf(q, F, a, m, m * 0.62, [F[0] * 0.8, 0.6, F[2] * 0.8], c, 2, t); }
  }
}

// Hanging vines along an edge from a to b, dropping up to `drop`.
export function vines(R, a, b, drop, density = 0.6) {
  const g = R.g, rng = R.rng;
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, dx = (b[0] - a[0]) / len, dz = (b[2] - a[2]) / len;
  const n = Math.round(len * density);
  for (let k = 0; k < n; k++) {
    const t = rng.f();
    const x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t);
    const d = drop * rng.r(0.15, 1) * rng.f();
    const w = rng.r(0.3, 1.1);
    const c = rng.chance(0.3) ? [rng.r(0.3, 0.36), rng.r(0.25, 0.29), 0.17] : [rng.r(0.15, 0.24), rng.r(0.24, 0.34), rng.r(0.1, 0.16)];
    rng.f();
    if (d < 0.25) continue;
    const my = own(x, y, z), m = w > 0.7 ? 4 : 3;
    for (let q = 0; q < m; q++) { const o = ((q + my.f()) / m * 2 - 1) * w; strand(g, [x + dx * o, y, z + dz * o], d * my.r(0.45, 1), [dz, 0, -dx], c); }
  }
}

// Cloth hung from a to b. len: how far down it still reaches, at even steps along
// it; fold: how deep the folds are. It sags between its pins and frays at the hem.
export function hang(g, a, b, len, fold, tint) {
  const wide = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, my = own(a[0] + b[0], a[1], a[2] + b[2]);
  const nu = Math.max(10, Math.min(44, Math.round(wide / 0.16))), nx = -(b[2] - a[2]) / wide, nz = (b[0] - a[0]) / wide;
  const pins = Math.max(2, Math.round(wide / 1.3)), waves = Math.max(2, wide * my.r(0.9, 1.3)), ph = my.r(0, 6.28), top = Math.max(...len);
  const fray = Array.from({ length: nu + 1 }, () => (my.chance(0.09) ? my.r(0.55, 0.8) : my.r(0.95, 1.02)));
  const reach = (s) => { const q = s * (len.length - 1), k = Math.min(len.length - 2, Math.floor(q)), f = q - k; return lerp(len[k], len[k + 1], f * f * (3 - 2 * f)); };
  g.cloth((s, t) => {
    const full = reach(s), l = full - Math.min(0.8, full * (1 - fray[Math.round(s * nu)])) * t * t, sag = Math.abs(Math.sin(s * pins * Math.PI)) * Math.min(0.16, top * 0.06);
    // the folds start tight at the pins and open as they fall
    const w = Math.sin(s * waves * 6.2832 + ph + 0.7 * Math.sin(t * 2.2 + ph)) * 0.75 + 0.25 * Math.sin(s * waves * 14.1 + ph * 2), f = fold * (0.25 + 0.75 * Math.sqrt(t)) * w;
    return [lerp(a[0], b[0], s) + nx * f, lerp(a[1], b[1], s) - sag * (1 - 0.5 * t) - l * t, lerp(a[2], b[2], s) + nz * f, w * (0.45 + 0.55 * t)];
  }, nu, Math.max(4, Math.min(10, Math.round(top / 0.7))), wide, tint);
}
