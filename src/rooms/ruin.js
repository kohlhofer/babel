// What time did to it, and what the last people left: holes in the vaults
// with daylight falling through, rubble under them, scaffolds nobody came
// back for, and dwellings built into the walls, the corners and the works.
import { MAT } from '../geo.js';
import { clamp, lerp, mulc, mixc } from '../rng.js';
import { VOID, windowBay, raggedRect, ringArch, moulding } from './arch.js';

export const DAY = [0.92, 0.95, 1.0];
const ROPE = [0.17, 0.14, 0.1];
const CLOTH = [[0.5, 0.44, 0.34], [0.42, 0.3, 0.24], [0.36, 0.37, 0.36], [0.56, 0.5, 0.4]];

// How high something may stand at (x,z) without coming near the eye.
function headroom(R, x, z, r) {
  let h = 1e9;
  const W = R.ways;
  for (let k = 0; k < W.length - 1; k++) {
    const a = W[k].p, b = W[k + 1].p, dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz || 1;
    const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / l2, 0, 1);
    if (Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z) < r + 1.3) h = Math.min(h, Math.min(a[1], b[1]) - 2.6);
  }
  return h;
}

// ------------------------------------------------------------------ rubble
// A heap of fallen masonry: a low mound, broken blocks over it, and now and
// then a piece you can still name.
export function rubble(R, x, y, z, r, h, o = {}) {
  const g = R.g, rng = R.rng, c = o.col || R.stone;
  const room = headroom(R, x, z, r) - y;
  if (room < 0.4) return false;
  h = Math.min(h, room * 0.8);
  const N = r > 6 ? 13 : 9, K = 3, V = [], from = g.i.length, stones = g.loose.length;
  const mc = mulc(mixc(c, [0.42, 0.38, 0.32], 0.4), 0.8);
  for (let k = 0; k <= K; k++) for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, q = k / K, w = rng.r(0.78, 1.15);
    V.push([x + Math.cos(a) * r * q * w, k === K ? y - 0.05 : y + h * Math.pow(1 - q, 1.25) * rng.r(0.7, 1.15), z + Math.sin(a) * r * q * w]);
  }
  for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, A = V[k * N + i], B = V[k * N + j], C = V[(k + 1) * N + j], D = V[(k + 1) * N + i];
    g.tri(A, C, D, mc, MAT.SMOOTH); if (k > 0) g.tri(A, B, C, mc, MAT.SMOOTH);
  }
  const n = Math.round(clamp(r * r * 0.9, 7, o.max || 60));
  for (let k = 0; k < n; k++) {
    const q = Math.pow(rng.f(), 0.6) * 1.25, a = rng.r(0, 6.28), s = rng.r(0.35, 1.1) * (rng.chance(0.18) ? 1.9 : 1) * clamp(r / 5, 0.6, 1.8);
    const sy = Math.min(s * rng.r(0.4, 0.8), room * 0.5);
    g.chunk(x + Math.cos(a) * r * q, y + h * Math.pow(Math.max(0, 1 - q), 1.25) + sy * 0.25, z + Math.sin(a) * r * q, s * rng.r(1, 1.8), sy, s, mulc(rng.chance(0.3) ? R.trim : c, rng.r(0.75, 1.08)), rng);
  }
  if (r > 5 && room > 3) for (let k = rng.i(1, 3); k > 0; k--) {
    const a = rng.r(0, 6.28), d = r * rng.r(0.5, 1.1), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (rng.chance(0.5)) drum(R, px, y + h * 0.15, pz, rng.r(0.9, Math.min(2, room * 0.35)));
    else for (let i = 0; i < 2; i++) g.beam([px, y + 0.2, pz], [px + rng.r(-6, 6), y + rng.r(0.4, Math.min(5, room)), pz + rng.r(-6, 6)], 0.16, R.wood, MAT.WOOD, 0.14, true);
  }
  // a small heap goes as a whole if it turns out to lie in the way
  if (r < 3.5) { g.loose.length = stones; g.loose.push([from, g.i.length]); }
  return true;
}

// A column drum on its side.
export function drum(R, x, y, z, r, len = r * 2.2) {
  const g = R.g, rng = R.rng;
  g.push();
  g.translate(x, y + r * 0.92, z);
  g.rotY(rng.r(0, 6.28));
  g.rotZ(Math.PI / 2 + rng.r(-0.08, 0.08));
  g.lathe(0, 0, [[0.05, -len / 2], [r * 0.95, -len / 2], [r, -len / 2 + 0.1], [r, len / 2 - 0.1], [r * 0.95, len / 2], [0.01, len / 2]], 20, R.stone, MAT.MASONRY, 0, 0.07);
  g.pop();
}

// ------------------------------------------------------------ holes and sky
// Break the ceiling open over (x,z). Returns the hole, or null if there is no
// room for it. clean: an oculus that was meant to be there.
export function skyHole(R, x, z, r, o = {}) {
  const S = r * 1.35;
  for (const c of R.ceils) {
    const m = S + 1;
    if (c.x1 - c.x0 < 2 * m || c.z1 - c.z0 < 2 * m) continue;
    x = clamp(x, c.x0 + m, c.x1 - m); z = clamp(z, c.z0 + m, c.z1 - m);
    if (c.holes.some((h) => Math.abs(h.x - x) < h.S + S + 0.5 && Math.abs(h.z - z) < h.S + S + 0.5)) continue;
    const h = { x, z, r, S, clean: !!o.clean };
    c.holes.push(h);
    openSky(R, x, c.y, z, r, o.y0 === undefined ? (R.site ? R.site.y0 : c.y - 60) : o.y0, o);
    return h;
  }
  return null;
}
// The light that comes with an opening: a pale panel beyond it, a shaft of
// dusty air, and what the lit floor throws back.
export function openSky(R, x, y, z, r, floorY, o = {}) {
  const g = R.g, d = R.keyDir, l = Math.hypot(d[0], d[1], d[2]), H = y - floorY;
  const t = Math.max(2.2, (o.thick || 3.2)), q = r * 1.7;
  const px = x + (d[0] / d[1]) * t * 0.5, pz = z + (d[2] / d[1]) * t * 0.5;
  g.quad([px - q, y + t, pz - q], [px + q, y + t, pz - q], [px + q, y + t, pz + q], [px - q, y + t, pz + q], DAY, MAT.EMISSIVE, 2.6);
  const dir = [-d[0] / l, -d[1] / l, -d[2] / l], len = Math.min(700, H / Math.max(0.2, -dir[1]));
  R.beam([x, y - 0.5, z], dir, r * 0.92, r * 1.02, len, mixc(R.keyCol, DAY, 0.3), (o.beam || 0.24));
  const lx = x + dir[0] * len, lz = z + dir[2] * len, s = R.site;
  const cx = s ? clamp(lx, s.x0 + 4, s.x1 - 4) : lx, cz = s ? clamp(lz, s.zb + 4, s.za - 4) : lz;
  R.light(cx, floorY + Math.min(14, H * 0.3), cz, mulc(R.keyCol, o.bounce || 0.34), Math.min(130, r * 3 + H * 0.35 + 14), 900);
  if (!o.clean) R.falls.push([x, floorY, z, r]);
}

function* ceilings(R) {
  const g = R.g, rng = R.rng;
  for (const c of R.ceils) {
    let rects = [[c.x0, c.z0, c.x1, c.z1]];
    for (const h of c.holes) {
      const H = [h.x - h.S, h.z - h.S, h.x + h.S, h.z + h.S], next = [];
      for (const q of rects) {
        const a = Math.max(q[0], H[0]), b = Math.max(q[1], H[1]), e = Math.min(q[2], H[2]), f = Math.min(q[3], H[3]);
        if (a >= e || b >= f) { next.push(q); continue; }
        if (a > q[0]) next.push([q[0], q[1], a, q[3]]);
        if (e < q[2]) next.push([e, q[1], q[2], q[3]]);
        if (b > q[1]) next.push([a, q[1], e, b]);
        if (f < q[3]) next.push([a, f, e, q[3]]);
      }
      rects = next;
      g.push();
      g.translate(h.x, c.y, h.z);
      g.rotX(Math.PI / 2);
      raggedRect(g, rng, -h.S, -h.S, h.S, h.S, 0, 0, h.r, h.r, 3, c.col, MAT.MASONRY, 0, h.clean ? 0.02 : 0.34, R.stone);
      g.pop();
      if (h.clean) g.lathe(h.x, h.z, [[h.r * 1.02, c.y - 0.05], [h.r * 1.03, c.y - 1.4], [h.r * 1.2, c.y - 1.4], [h.r * 1.24, c.y]], 24, R.trim, MAT.SMOOTH);
      else for (let k = 0; k < 7; k++) {
        // laths and timbers left hanging over the edge
        const a = rng.r(0, 6.28), p = [h.x + Math.cos(a) * h.r * 1.05, c.y - 0.2, h.z + Math.sin(a) * h.r * 1.05], w = rng.r(0.2, 0.7) * h.r;
        g.beam(p, [h.x + Math.cos(a) * (h.r - w), c.y - rng.r(0.5, 1) * w * 0.7, h.z + Math.sin(a) * (h.r - w)], 0.16, R.wood);
      }
    }
    for (const q of rects) g.quad([q[0], c.y, q[1]], [q[2], c.y, q[1]], [q[2], c.y, q[3]], [q[0], c.y, q[3]], c.col, MAT.MASONRY);
    yield;
    // coffering: beams both ways, stopping short where the ceiling has gone
    if (c.beams === false) continue;
    const W = c.x1 - c.x0, L = c.z1 - c.z0, sp = clamp(Math.min(W, L) / 14, 7, 26), t = sp * 0.07, dp = sp * 0.12;
    const runs = (a, b, u, onX) => {
      let segs = [[a, b]];
      for (const h of c.holes) {
        const hu = onX ? h.z : h.x, hv = onX ? h.x : h.z, w = h.r * 1.02;
        if (Math.abs(hu - u) > w) continue;
        const k = Math.sqrt(w * w - (hu - u) ** 2);
        segs = segs.flatMap(([p, q]) => (hv + k < p || hv - k > q ? [[p, q]] : [[p, hv - k + rng.r(0, 2)], [hv + k - rng.r(0, 2), q]].filter((v) => v[1] - v[0] > 0.5)));
      }
      return segs;
    };
    const nx = Math.round(W / sp), nz = Math.round(L / sp);
    for (let i = 1; i < nx; i++) { const x = lerp(c.x0, c.x1, i / nx); for (const [a, b] of runs(c.z0, c.z1, x, false)) g.box(x - t, c.y - dp, a, x + t, c.y, b, R.stone, MAT.SMOOTH, 0, { skip: 'py' }); }
    for (let i = 1; i < nz; i++) { const z = lerp(c.z0, c.z1, i / nz); for (const [a, b] of runs(c.x0, c.x1, z, true)) g.box(a, c.y - dp * 0.8, z - t, b, c.y, z + t, R.stone, MAT.SMOOTH, 0, { skip: 'py' }); }
    yield;
  }
}

// ---------------------------------------------------------------- scaffolds
// Lashed poles, ledgers and plank decks, standing on (x,y,z). wreck 0..1.
export function scaffold(R, x, y, z, w, d, h, o = {}) {
  const g = R.g, rng = R.rng, wreck = o.wreck === undefined ? rng.r(0.15, 0.6) : o.wreck, c = mulc(R.wood, rng.r(0.85, 1.15));
  const big = Math.max(w, d) * h > 700, lv = Math.max(1, Math.round(h / (big ? 6.5 : 4))), lh = h / lv, t = big ? 0.17 : 0.11;
  const nx = Math.max(1, Math.round(w / (big ? 7 : 4))), nz = Math.max(1, Math.round(d / (big ? 7 : 4)));
  const lean = [rng.r(-0.02, 0.02) * h * wreck, rng.r(-0.02, 0.02) * h * wreck];
  const X = (i, k) => x - w / 2 + (w * i) / nx + (lean[0] * k) / lv, Z = (j, k) => z - d / 2 + (d * j) / nz + (lean[1] * k) / lv;
  // each corner of the frame keeps its own height
  const top = [];
  for (let i = 0; i <= nx; i++) top.push(rng.chance(wreck) ? rng.i(Math.ceil(lv * 0.4), lv) : lv);
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    if (i > 0 && i < nx && j > 0 && j < nz) continue;
    const k = top[i];
    g.beam([X(i, 0), y, Z(j, 0)], [X(i, k), y + k * lh + rng.r(0.3, 1.8), Z(j, k)], t, c, MAT.WOOD, t * 0.8);
  }
  let hung = nx; // spans of the top front ledger still up
  for (let l = 1; l <= lv; l++) {
    const yy = y + l * lh;
    for (let i = 0; i < nx; i++) {
      if (Math.min(top[i], top[i + 1]) < l) {
        if (top[i] >= l && rng.chance(0.6)) g.beam([X(i, l), yy - lh * 0.1, Z(0, l)], [X(i, l) + rng.r(0.5, 1) * (w / nx), yy - lh * rng.r(0.6, 1.4), Z(rng.i(0, nz), l)], t * 0.8, c);
        continue;
      }
      let held = 0;
      for (const j of [0, nz]) {
        if (rng.chance(wreck * 0.25)) { if (l === lv && j) hung = 0; continue; }
        held++;
        g.beam([X(i, l) - 0.5, yy, Z(j, l)], [X(i + 1, l) + 0.5, yy + rng.r(-0.1, 0.1), Z(j, l)], t * 0.8, c);
        if (rng.chance(0.42)) { const f = rng.chance(0.5); g.beam([X(i + (f ? 0 : 1), l - 1), yy - lh, Z(j, l)], [X(i + (f ? 1 : 0), l), yy, Z(j, l)], t * 0.7, c); }
      }
      // planks, not all of them
      const np = big ? 3 : 4, pw = d / np;
      if (held === 2 && rng.chance(0.85 - wreck * 0.4)) for (let p = 0; p < np; p++) {
        if (rng.chance(0.12 + wreck * 0.35)) continue;
        const za = Z(0, l) + pw * (p + 0.06), sk = rng.chance(0.15) ? rng.r(-0.8, 0.8) : 0, up = -0.01 + ((i % 2) * 3 + (p % 3)) * 0.025; // lapped, so no two boards share a height
        g.quad([X(i, l) - 0.3, yy + 0.16 + up, za + pw * 0.86 + sk], [X(i + 1, l) + 0.3, yy + 0.14 + up, za + pw * 0.86], [X(i + 1, l) + 0.3, yy + 0.14 + up, za], [X(i, l) - 0.3, yy + 0.16 + up, za + sk], mulc(c, 1.25), MAT.WOOD);
        g.quad([X(i, l) - 0.3, yy + 0.08 + up, za + sk], [X(i + 1, l) + 0.3, yy + 0.08 + up, za], [X(i + 1, l) + 0.3, yy + 0.08 + up, za + pw * 0.86], [X(i, l) - 0.3, yy + 0.08 + up, za + pw * 0.86 + sk], mulc(c, 0.7), MAT.WOOD);
        if (sk === 0) g.quad([X(i, l) - 0.3, yy + 0.08 + up, za + pw * 0.86], [X(i + 1, l) + 0.3, yy + 0.08 + up, za + pw * 0.86], [X(i + 1, l) + 0.3, yy + 0.15 + up, za + pw * 0.86], [X(i, l) - 0.3, yy + 0.15 + up, za + pw * 0.86], c, MAT.WOOD);
      }
    }
    for (let i = 0; i <= nx; i++) if (top[i] >= l) g.beam([X(i, l), yy, Z(0, l) - 0.4], [X(i, l), yy, Z(nz, l) + 0.4], t * 0.8, c);
    if (Math.min(...top) >= l && rng.chance(0.6)) ladder(R, [X(0, l - 1) + 0.9 + rng.r(0, w * 0.5), y + (l - 1) * lh + 0.1, Z(nz, l) - 0.3], [X(0, l) + 0.9 + rng.r(0, w * 0.5), yy + 0.8, Z(nz, l) - 0.9]);
  }
  if (rng.chance(0.5) && hung && Math.min(...top) === lv) tarp(R, [X(0, lv), y + h + 0.05, Z(nz, lv) + 0.15], [X(nx, lv), y + h + 0.05, Z(nz, lv) + 0.15], Math.min(h * 0.6, rng.r(3, 9)));
  // poles that have already come down
  if (wreck > 0.3 && o.fallen !== false) for (let k = 0; k < 4; k++) { const a = rng.r(0, 6.28), px = x + rng.r(-w, w) * 0.35, pz = z + rng.r(-d, d) * 0.35, l = Math.min(4, Math.max(w, d) * 0.6); g.beam([px, y + 0.12, pz], [px + Math.cos(a) * l, y + rng.r(0.12, 1.2), pz + Math.sin(a) * l], t, c); }
}
export function ladder(R, a, b) {
  const g = R.g, len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.min(24, Math.floor(len / 0.45));
  const hx = b[2] - a[2], hz = -(b[0] - a[0]), hl = Math.hypot(hx, hz) || 1, ox = (hx / hl) * 0.3, oz = (hz / hl) * 0.3;
  for (const s of [-1, 1]) g.beam([a[0] + ox * s, a[1], a[2] + oz * s], [b[0] + ox * s, b[1], b[2] + oz * s], 0.05, R.wood);
  for (let k = 1; k < n; k++) {
    if (R.rng.chance(0.15)) continue;
    const t = k / n, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t);
    g.beam([x - ox, y, z - oz], [x + ox, y, z + oz], 0.03, R.wood);
  }
}
// Cloth, both sides, its lower edge in rags.
export function tarp(R, a, b, drop, col = null) {
  const g = R.g, rng = R.rng, c = col || rng.pick(CLOTH), n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.1));
  let l0 = drop * rng.r(0.5, 1);
  for (let k = 0; k < n; k++) {
    const l1 = drop * rng.r(0.35, 1), t0 = k / n, t1 = (k + 1) / n, gone = rng.chance(0.1);
    const P = (t, l) => [lerp(a[0], b[0], t) , lerp(a[1], b[1], t) - l - Math.sin(t * Math.PI) * drop * 0.06, lerp(a[2], b[2], t) + 0.12 * Math.sin(t * 19)];
    if (!gone) { const q = [P(t0, l0), P(t1, rng.chance(0.3) ? l1 * 0.6 : l1), P(t1, 0), P(t0, 0)]; g.quad(q[0], q[1], q[2], q[3], c); g.quad(q[1], q[0], q[3], q[2], c); }
    l0 = l1;
  }
}

// --------------------------------------------------------------- dwellings
// A house the weather has got into. Front faces local +z. lod 0 is close by.
export function shack(R, x, y, z, w, d, h, rot = 0, lod = 0, o = {}) {
  const g = R.g, rng = R.rng, c = o.col || mixc(R.stone, [0.66, 0.6, 0.5], rng.r(0.1, 0.6)), hw = w / 2, hd = d / 2;
  g.push();
  g.translate(x, y, z);
  if (rot) g.rotY(rot);
  const state = rng.f(), open = state < 0.3; // open: the roof is gone altogether
  const rc = mixc([0.3, 0.2, 0.155], [0.25, 0.245, 0.25], rng.f());
  if (lod > 0) g.box(-hw, 0, -hd, hw, h, hd, c, MAT.BUILDING, rng.r(0, 100), { skip: 'ny,py' });
  else {
    const fl = Math.max(1, Math.round(h / 3.1)), fh = h / fl;
    const side = (W, front) => {
      const n = Math.max(1, Math.floor(W / 2.6)), cw = W / n, door = front ? rng.i(0, n - 1) : -1;
      for (let f = 0; f < fl; f++) {
        const ops = [], y0 = f * fh;
        for (let k = 0; k < n; k++) {
          const m = -W / 2 + (k + 0.5) * cw;
          if (f === 0 && k === door) ops.push({ a: m - 0.6, b: m + 0.6, sill: 0, spring: Math.min(2.2, fh * 0.8), arch: false });
          else if (rng.chance(0.72)) ops.push({ a: m - 0.5, b: m + 0.5, sill: y0 + fh * 0.32, spring: y0 + fh * 0.76, arch: false });
        }
        g.wall(-W / 2, W / 2, y0, y0 + fh, ops, 0.32, c, MAT.MASONRY, 0.32, VOID);
        for (const p of ops) {
          g.box(p.a - 0.18, p.spring, 0, p.b + 0.18, p.spring + 0.2, 0.09, R.wood, MAT.WOOD, 0, { skip: 'nz' });
          if (p.sill > 0) g.box(p.a - 0.12, p.sill - 0.12, 0, p.b + 0.12, p.sill, 0.14, R.trim, MAT.SMOOTH, 0, { skip: 'nz' });
          if (rng.chance(0.3)) { g.push(); g.translate(p.a, p.sill + 0.1, 0.03); g.rotZ(rng.r(-0.12, 0.05)); g.rotY(-rng.r(0.3, 2.4)); g.box(0, 0, -0.03, 0.95, p.spring - p.sill - 0.1, 0.03, mulc(R.wood, 1.1), MAT.WOOD); g.pop(); }
        }
      }
    };
    for (const [a, W, D, f] of [[0, w, hd, 1], [Math.PI / 2, d, hw, 0], [Math.PI, w, hd, 0], [-Math.PI / 2, d, hw, 0]]) {
      if (f === 0 && a === Math.PI && o.back) continue;
      g.push(); g.rotY(a); g.translate(0, 0, D); side(W, f); g.pop();
    }
    // a gallery along the upper floor
    if (fl > 1 && rng.chance(0.4)) {
      const yy = fh, e = hd + 1.1;
      g.box(-hw, yy - 0.12, hd, hw * rng.r(0.3, 1), yy, e, R.wood, MAT.WOOD);
      for (let k = 0; k <= 4; k++) { const px = lerp(-hw + 0.1, hw * 0.9, k / 4); if (rng.chance(0.75)) g.beam([px, k % 2 ? yy : 0, e - 0.1], [px, yy + 1, e - 0.1], 0.06, R.wood); }
      g.beam([-hw, yy + 1, e - 0.1], [hw * 0.8, yy + rng.r(0.6, 1), e - 0.1], 0.05, R.wood);
    }
  }
  const rise = Math.min(w, d) * rng.r(0.35, 0.55), alongX = w > d, e = 0.35;
  if (open) {
    // four walls and the sky: the tops of them eaten down unevenly
    const cc = mulc(c, 0.92), n = lod ? 2 : 3;
    g.quad([-hw, h - 0.02, hd], [hw, h - 0.02, hd], [hw, h - 0.02, -hd], [-hw, h - 0.02, -hd], VOID, MAT.SMOOTH);
    for (const [a, W, D] of [[0, w, hd], [Math.PI / 2, d, hw], [Math.PI, w, hd], [-Math.PI / 2, d, hw]]) {
      g.push(); g.rotY(a); g.translate(0, 0, D);
      for (let k = 0; k < n; k++) if (rng.chance(0.75)) g.box(-W / 2 + (W * k) / n, h - 0.02, -0.34, -W / 2 + (W * (k + 1)) / n, h + rng.r(0.15, 1.5), 0, cc, MAT.MASONRY, 0.32, { skip: 'ny' });
      g.pop();
    }
    if (!lod) for (let k = 0; k < 3; k++) { const t = rng.r(-0.8, 0.8); g.beam([t * hw, h + 0.2, -hd], [t * hw + rng.r(-0.6, 0.6), h + (rng.chance(0.5) ? 0.2 : -0.5), hd * rng.r(0.2, 1)], 0.09, R.wood); }
  } else if (o.lean) {
    // one slope, against whatever it stands against
    const a = [-hw - e, h, hd + e], b = [hw + e, h, hd + e], p = [hw + e, h + rise, -hd], q = [-hw - e, h + rise, -hd];
    g.quad(a, b, p, q, rc, MAT.ROOF);
    g.quad([b[0], b[1] - 0.15, b[2]], [a[0], a[1] - 0.15, a[2]], [q[0], q[1] - 0.15, q[2]], [p[0], p[1] - 0.15, p[2]], R.wood, MAT.WOOD);
    g.tri([hw, h, hd], [hw, h, -hd], [hw, h + rise, -hd], c, MAT.MASONRY, 0.32); g.tri([-hw, h, -hd], [-hw, h, hd], [-hw, h + rise, -hd], c, MAT.MASONRY, 0.32);
  } else {
    g.push();
    if (!alongX) g.rotY(Math.PI / 2);
    const A = alongX ? hw : hd, B = alongX ? hd : hw, cut = state < 0.68 ? rng.r(-0.6, 0.7) * A : A + e;
    // a black loft under what is left of the tiles
    g.quad([-A, h, B], [A, h, B], [A, h, -B], [-A, h, -B], VOID, MAT.SMOOTH);
    const slope = (s, x1) => {
      const p = [[-A - e, h - 0.12, s * (B + e)], [x1, h - 0.12, s * (B + e)], [x1 + (x1 < A ? rng.r(-1, 0.6) : 0), h + rise, 0], [-A - e, h + rise, 0]];
      if (s > 0) { g.quad(p[0], p[1], p[2], p[3], rc, MAT.ROOF); g.quad(p[1], p[0], p[3], p[2], mulc(rc, 0.4), MAT.SMOOTH); }
      else { g.quad(p[1], p[0], p[3], p[2], rc, MAT.ROOF); g.quad(p[0], p[1], p[2], p[3], mulc(rc, 0.4), MAT.SMOOTH); }
    };
    slope(1, cut); slope(-1, rng.chance(0.5) ? A + e : cut);
    for (const s of [-1, 1]) if (s < 0 || rng.chance(0.7)) {
      if (s > 0) g.tri([A, h, B], [A, h, -B], [A, h + rise, 0], c, MAT.MASONRY, 0.32); else g.tri([-A, h, -B], [-A, h, B], [-A, h + rise, 0], c, MAT.MASONRY, 0.32);
    }
    if (cut < A && !lod) {
      for (let q = cut; q < A; q += 0.95) for (const s of [-1, 1]) if (rng.chance(0.75)) g.beam([q, h, s * B], [q, h + rise, 0], 0.07, R.wood);
      if (rng.chance(0.7)) g.beam([cut - 0.5, h + rise, 0], [A, h + rise - rng.r(0, 0.5), 0], 0.09, R.wood);
    }
    g.pop();
  }
  if (rng.chance(0.35)) g.box(-hw * 0.7, h * 0.8, -hd * 0.6, -hw * 0.7 + 0.7, h + rise + rng.r(-0.2, 1.4), -hd * 0.6 + 0.7, mulc(c, 0.8), MAT.MASONRY, 0.32);
  g.pop();
}

// Things left lying about by people who meant to come back.
export function leavings(R, x, y, z, r, n) {
  const g = R.g, rng = R.rng;
  for (let k = 0; k < n; k++) {
    const a = rng.r(0, 6.28), px = x + Math.cos(a) * r * rng.f(), pz = z + Math.sin(a) * r * rng.f(), q = rng.i(0, 4);
    if (headroom(R, px, pz, 1) - y < 1.6) continue;
    if (q === 0) { const s = rng.r(0.5, 0.95); g.push(); g.translate(px, y, pz); g.rotY(rng.r(0, 3)); g.box(-s / 2, 0, -s / 2, s / 2, s, s / 2, mulc(R.wood, 1.2), MAT.WOOD); if (rng.chance(0.4)) { g.translate(0.1, s, 0); g.rotY(0.5); g.box(-s * 0.4, 0, -s * 0.4, s * 0.4, s * 0.7, s * 0.4, R.wood, MAT.WOOD); } g.pop(); }
    else if (q === 1) g.lathe(px, pz, [[0.3, y], [0.4, y + 0.35], [0.4, y + 0.6], [0.31, y + 0.95], [0.02, y + 0.95]], 9, mulc(R.wood, 1.1), MAT.WOOD);
    else if (q === 2) { for (let i = 0; i < 4; i++) g.beam([px + i * 0.2, y + 0.1 + (i % 2) * 0.12, pz], [px + i * 0.2 + rng.r(-0.6, 0.6), y + 0.1 + (i % 2) * 0.12, pz + rng.r(2, 4)], 0.08, R.wood); }
    else if (q === 3) {
      // a handcart, one wheel off
      g.push(); g.translate(px, y, pz); g.rotY(rng.r(0, 6)); g.rotZ(0.24);
      g.box(-0.6, 0.55, -1, 0.6, 0.65, 1, R.wood, MAT.WOOD); for (const s of [-1, 1]) { g.box(s * 0.6 - 0.04, 0.65, -1, s * 0.6 + 0.04, 1, 1, R.wood, MAT.WOOD); g.beam([s * 0.5, 0.6, 1], [s * 0.4, 0.35, 2.3], 0.04, R.wood); }
      g.translate(-0.7, 0.45, 0); g.rotZ(Math.PI / 2); g.lathe(0, 0, [[0.05, -0.05], [0.5, -0.05], [0.5, 0.05], [0.05, 0.05]], 10, R.wood, MAT.WOOD);
      g.pop();
    } else g.lathe(px, pz, [[0.12, y], [0.3, y + 0.25], [0.26, y + 0.5], [0.12, y + 0.62], [0.17, y + 0.7]], 9, [0.42, 0.26, 0.17], MAT.SMOOTH);
  }
}

// Houses stacked into a corner of the room and up both of its walls.
// (x,z) the corner, (sx,sz) the way in from it.
export function cornerTown(R, x, y, z, sx, sz, n, lod) {
  const g = R.g, rng = R.rng, s = rng.r(5.6, 7.2), ext = n * s;
  const bx = [Math.min(x, x + sx * ext), Math.min(z, z + sz * ext), Math.max(x, x + sx * ext), Math.max(z, z + sz * ext)];
  if (!R.free(bx[0], y, bx[1], bx[2], y + n * 6 + 6, bx[3], 9)) return false;
  R.take(bx[0], y - 1, bx[1], bx[2], y + n * 7 + 12, bx[3]);
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
    if (i + j === n - 1 && rng.chance(0.35)) continue;
    const up = n - 1 - i - j, h = 3.2 + up * rng.r(3, 4.4) + rng.r(0, 1.6), cx = x + sx * (i + 0.5) * s, cz = z + sz * (j + 0.5) * s;
    const rot = i <= j ? (sz > 0 ? 0 : Math.PI) : (sx > 0 ? Math.PI / 2 : -Math.PI / 2);
    shack(R, cx, y, cz, s * rng.r(0.9, 1.02), s * rng.r(0.9, 1.02), h, rot, lod);
    if (up > 0 && rng.chance(0.5)) { const e = 1.6; ladder(R, [cx + sx * s * 0.5 + sx * e, y + h * 0.4, cz], [cx + sx * s * 0.52, y + h, cz]); }
  }
  // props and a beam or two holding the front row up
  for (let k = 0; k < n; k++) { const a = (k + 0.5) * s, b = ext - a + 1; g.beam([x + sx * (a + 1.8), y, z + sz * (b + 1.8)], [x + sx * a, y + rng.r(3, 5), z + sz * b], 0.12, R.wood); }
  leavings(R, x + sx * ext * 0.62, y, z + sz * ext * 0.62, s * 1.5, 7);
  rubble(R, x + sx * ext * rng.r(0.6, 0.9), y, z + sz * ext * rng.r(0.5, 0.8), rng.r(2.5, 4), 1.2, { max: 16 });
  return true;
}

// Lean-tos round the foot of a pier: [x, z, r] with r the half-width of its plinth.
export function pierTown(R, x, y, z, r, lod) {
  const rng = R.rng, D = 5.2;
  if (!R.clearBox(x - r - D, y, z - r - D, x + r + D, y + 12, z + r + D, 6)) return false;
  for (let k = 0; k < 4; k++) {
    if (rng.chance(0.25)) continue;
    const a = (k * Math.PI) / 2, n = Math.max(1, Math.floor((2 * r + 2) / 6)), cw = (2 * r + 2) / n;
    for (let i = 0; i < n; i++) {
      if (rng.chance(0.15)) continue;
      const u = -r - 1 + (i + 0.5) * cw, d = rng.r(3.6, D), v = r + d / 2, h = rng.r(2.8, 4.2) + (rng.chance(0.35) ? 3.2 : 0);
      shack(R, x + Math.cos(a) * u + Math.sin(a) * v, y, z - Math.sin(a) * u + Math.cos(a) * v, cw * 0.98, d, h, a, lod, { lean: true });
    }
  }
  leavings(R, x, y, z + r + D + 1.5, 4, 4);
  return true;
}

// The builders' own camp: huts on the decks of a scaffold, sacking for walls.
export function camp(R, x, y, z, w, d, lv, rot = 0) {
  const g = R.g, rng = R.rng, lh = 5.2;
  g.push(); g.translate(x, y, z); if (rot) g.rotY(rot);
  scaffold(R, 0, 0, 0, w, d, lv * lh, { wreck: 0.2 });
  for (let l = 0; l < lv; l++) {
    const yy = l * lh + 0.16;
    g.box(-w / 2, yy - 0.16, -d / 2, w / 2, yy, d / 2, mulc(R.wood, 1.15), MAT.WOOD);
    for (let u = -w / 2 + 0.4; u < w / 2 - 3;) {
      const sw = rng.r(2.8, 4.4), q = rng.f();
      if (u + sw > w / 2) break;
      if (q < 0.5) shack(R, u + sw / 2, yy, -d * 0.12, sw, d * 0.62, rng.r(2.4, 3.2), 0, 0, { lean: true, col: mulc(R.wood, 1.25) });
      else if (q < 0.75) {
        for (const [e, h] of [[u, 3.5], [u + sw, 3.3]]) g.beam([e, yy, d * 0.3], [e, yy + h, d * 0.3], 0.07, R.wood);
        g.beam([u, yy + 3.4, d * 0.3], [u + sw, yy + 3.2, d * 0.3], 0.05, R.wood);
        tarp(R, [u, yy + 3.4, d * 0.3], [u + sw, yy + 3.2, d * 0.3], 3);
      }
      u += sw + rng.r(0.3, 2.4);
    }
  }
  g.beam([w * 0.3, (lv - 1) * lh, 0], [w * 0.3, lv * lh + 3.6, 0], 0.13, R.wood); g.beam([w * 0.3, lv * lh + 3.2, -d * 0.2], [w * 0.3, lv * lh + 3.6, d / 2 + 2.4], 0.11, R.wood);
  g.box(w * 0.3 - 0.03, lh * 0.6, d / 2 + 2.3, w * 0.3 + 0.03, lv * lh + 3.6, d / 2 + 2.36, ROPE, MAT.SMOOTH);
  g.pop();
}

// A town in a niche: one arch as wide as a street, houses piled inside it on
// a terrace with a parapet. Drawn in the wall's frame over [ua,ub]x[va,vb].
function nicheTown(R, ua, va, ub, vb, depth, col, lod, floorV, stair = true) {
  const g = R.g, rng = R.rng, t = R.trim, W = ub - ua, H = vb - va, cx = (ua + ub) / 2, D = Math.min(depth, 13);
  const r = Math.min(W * 0.42, H * 0.62), sill = va + H * 0.12, spring = Math.max(sill + 3, vb - r - H * 0.09);
  g.wall(ua, ub, va, vb, [{ a: cx - r, b: cx + r, sill, spring, arch: true }], D, col, MAT.MASONRY, 0, null, R.stone);
  g.quad([cx - r, sill, -D], [cx + r, sill, -D], [cx + r, spring + r, -D], [cx - r, spring + r, -D], mulc(col, 0.6), MAT.MASONRY, 0.6);
  ringArch(g, cx, spring, r, r, r * 0.09, 0, 1.2, 21, t, rng.chance(0.4) ? (k) => k === 5 || k === 6 : null);
  ringArch(g, cx, spring, r * 1.12, r * 1.12, r * 0.05, 0, 0.7, 25, R.stone);
  // great engaged columns either side
  for (const s of [-1, 1]) {
    const px = cx + s * (r * 1.12 + 1.6);
    if (Math.abs(px - cx) < W / 2 - 1.5) { g.box(px - 1.9, va, 0, px + 1.9, sill, 2.8, R.stone, MAT.MASONRY, 0, { skip: 'nz' }); g.lathe(px, 0.6, [[1.7, sill], [1.7, sill + 0.7], [1.3, sill + 1.1], [1.2, spring - 1.6], [1.8, spring - 0.4], [1.8, spring]], 14, t, MAT.MASONRY, 0.5); g.box(px - 2, spring, 0, px + 2, spring + 1.2, 2.8, t, MAT.SMOOTH, 0, { skip: 'nz' }); }
  }
  // the terrace, on brackets
  const P = 5.5, ta = cx - r - 1, tb = cx + r + 1, bite = rng.chance(0.5) ? rng.r(0.2, 0.75) : -1;
  const parts = bite < 0 ? [[ta, tb]] : [[ta, lerp(ta, tb, bite)], [lerp(ta, tb, bite) + rng.r(3, 6), tb]];
  for (const [a, b] of parts) {
    g.box(a, sill - 1.3, 0, b, sill, P, R.pave, MAT.MASONRY, 0.5, { skip: 'nz' });
    moulding(g, a, b, sill - 1.3, 1, P + 0.35, t, [[0, 0.9], [0, 0.97], [0.5, 1], [0.9, 1], [1, 0.9]]);
    for (let u = a + 1.5; u < b - 0.5; u += 4.2) { g.box(u - 0.5, sill - 3.4, 0, u + 0.5, sill - 1.3, P * 0.45, t, MAT.SMOOTH, 0, { skip: 'nz,py' }); g.box(u - 0.5, sill - 2.3, P * 0.45, u + 0.5, sill - 1.3, P * 0.85, t, MAT.SMOOTH, 0, { skip: 'nz,py' }); }
    for (let u = a + 0.4; u < b - 0.6; u += 1.15) if (rng.chance(0.85) || u < a + 1.6) g.box(u - 0.14, sill, P - 0.45, u + 0.14, sill + 1, P - 0.15, t, MAT.SMOOTH, 0, { skip: 'ny,py' });
    if (rng.chance(0.8)) g.box(a, sill + 1, P - 0.6, b - rng.r(0, 5), sill + 1.25, P, t, MAT.SMOOTH);
  }
  // the houses, highest at the back and the middle
  const fronts = [];
  for (const [row, z, k] of [[0, -D + 3, 1], [1, -D + 7.6, 0.55]]) {
    if (z > -1.5) continue;
    for (let u = cx - r + 0.6; u < cx + r - 3;) {
      const w = rng.r(4, 6.4), m = u + w / 2, roof = spring - sill + Math.sqrt(Math.max(0, r * r - (Math.abs(m - cx) + w / 2) ** 2)) - 3.2;
      if (u + w > cx + r - 0.3) break;
      const h = clamp(roof * k * rng.r(0.45, 1), 3, 26);
      if (roof > 3.4 && !(row && rng.chance(0.4))) { if (row) fronts.push([m, h]); } else { u += w; continue; }
      shack(R, m, sill, z, w * 0.98, 4.6, h, 0, lod, { back: true });
      u += w + (rng.chance(0.2) ? rng.r(1, 3) : 0);
    }
  }
  for (const [m, h] of fronts) if (rng.chance(0.5)) ladder(R, [m + rng.r(-1, 1), sill, Math.min(P - 1, -D + 12.4)], [m + rng.r(-1, 1), sill + Math.min(h - 0.2, 7), -D + 9.85]);
  // the stair down: a tower of flights in front of the terrace, two abreast,
  // each landing as wide as both, so every flight starts where the last one stopped
  const fall = sill - floorV;
  if (stair && fall > 3 && fall < 90) {
    const run = Math.min(W * 0.3, 12), n = Math.ceil(fall / (run * 0.62)), rise = fall / n, st = Math.round(rise / 0.2), LW = 2.1, LD = 2.6, z0 = P + 0.05, dir0 = rng.sign();
    const ua0 = dir0 > 0 ? tb - run - LD * 2 - 1 : ta + run + LD * 2 + 1; // the head of the first flight
    const X = (q) => ua0 + dir0 * q, bx = (q0, q1, y0, y1, za, zb, c, m) => g.box(Math.min(X(q0), X(q1)), y0, za, Math.max(X(q0), X(q1)), y1, zb, c, m, 0.5);
    for (let k = 0; k <= n; k++) {
      const v = sill - k * rise, near = k % 2 === 0; // landings lie at the near end (q<0) or the far end (q>run)
      if (k < n) bx(near ? -LD : run, near ? 0 : run + LD, v - 0.7, v, z0, z0 + LW * 2, R.pave, MAT.MASONRY);
      if (k === n) break;
      const z = z0 + (k % 2) * LW;
      for (let i = 0; i < st; i++) { const p = (run * i) / st, q = (run * (i + 1)) / st, y = v - (rise * i) / st; bx(near ? p : run - p, near ? q : run - q, y - 0.9, y, z, z + LW - 0.1, R.pave, MAT.SMOOTH); }
    }
    for (const q of [-LD, run + LD - 0.8]) for (const z of [z0, z0 + LW * 2 - 0.8]) if (q < 0 || n > 1) bx(q, q + 0.8, floorV - 5, q < 0 ? sill : sill - rise, z, z + 0.8, R.stone, MAT.MASONRY);
  }
}

// A stretch of wall that has fallen out, the rooms behind it standing open.
function breach(R, ua, va, ub, vb, depth, col) {
  const g = R.g, rng = R.rng, W = ub - ua, H = vb - va, D = Math.min(depth, 12), cu = (ua + ub) / 2, cv = (va + vb) / 2, ru = W * 0.44, rv = H * 0.44;
  raggedRect(g, rng, ua, va, ub, vb, cu, cv, ru, rv, 2.2, col, MAT.MASONRY, 0, 0.36, mulc(col, 0.7));
  const a = cu - ru * 1.06, b = cu + ru * 1.06, c = cv - rv * 1.06, d = cv + rv * 1.06, in2 = mulc(col, 0.55);
  g.quad([a, c, -D], [b, c, -D], [b, d, -D], [a, d, -D], mulc(col, 0.3), MAT.MASONRY, 0.5);
  g.quad([a, c, -0.05], [a, c, -D], [a, d, -D], [a, d, -0.05], in2, MAT.MASONRY, 0.5);
  g.quad([b, c, -D], [b, c, -0.05], [b, d, -0.05], [b, d, -D], in2, MAT.MASONRY, 0.5);
  g.quad([a, c, -0.05], [b, c, -0.05], [b, c, -D], [a, c, -D], in2, MAT.MASONRY, 0.5);
  g.quad([a, d, -D], [b, d, -D], [b, d, -0.05], [a, d, -0.05], in2, MAT.MASONRY, 0.5);
  // floors, broken back by different amounts, with their joists sticking out
  const n = Math.max(1, Math.round(H / 8)), m = Math.max(2, Math.round(W / 7));
  for (let k = 1; k < n; k++) {
    const y = lerp(c, d, k / n);
    for (let i = 0; i < m; i++) {
      const x0 = lerp(a, b, i / m), x1 = lerp(a, b, (i + 1) / m), e = -D * rng.r(0.18, 0.75);
      g.box(x0, y - 0.6, -D, x1, y, e, R.pave, MAT.MASONRY, 0.5, { skip: 'nz' });
      if (rng.chance(0.7)) g.beam([lerp(x0, x1, 0.5), y - 0.8, -D], [lerp(x0, x1, 0.5), y - 0.8 - rng.r(0, 1.2), e + rng.r(0.5, 3)], 0.16, R.wood, MAT.WOOD, 0.14, true);
      if (rng.chance(0.4)) g.chunk(lerp(x0, x1, rng.f()), y + 0.4, e - 0.8, rng.r(0.6, 1.6), 0.8, 1, col, rng);
    }
  }
  for (let i = 1; i < m; i++) if (rng.chance(0.65)) { const x = lerp(a, b, i / m), k = rng.i(0, n - 1); g.box(x - 0.35, lerp(c, d, k / n), -D, x + 0.35, lerp(c, d, (k + 1) / n), -D * rng.r(0.35, 0.8), in2, MAT.MASONRY, 0.5, { skip: 'nz,py,ny' }); }
}

// ------------------------------------------------------------------- faces
// Which bays of each face have something built across their window: a vault rib,
// a bridge, a flight of stairs. Those are walled up. Every triangle standing at
// the plane of a face is laid on its grid of bays.
function* across(R, all) {
  const { p, i: I, m } = R.g, nt = I.length / 3, V = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  // the other faces are not in the mesh yet, but they are just as solid
  const solid = all.map((w) => [[w.u0, w.v0], [w.u1, w.v0], [w.u1, w.v1], [w.u0, w.v1]].map(([u, v]) => [w.M[0] * u + w.M[1] * v + w.M[3], w.M[4] * u + w.M[5] * v + w.M[7], w.M[8] * u + w.M[9] * v + w.M[11]]));
  for (const w of all) {
    w.shut = new Set();
    if (w.m < 1 || !seen(R, w)) continue;
    const M = w.M, { B, cy } = w, W = w.u1 - w.u0, H = w.v1 - w.v0;
    const ox = M[3], oy = M[7], oz = M[11];
    const lay = () => {
      let c0 = 1e9, c1 = -1e9;
      const L = [];
      for (let k = 0; k < 9; k += 3) {
        const x = V[k] - ox, y = V[k + 1] - oy, z = V[k + 2] - oz, c = M[2] * x + M[6] * y + M[10] * z;
        if (c < c0) c0 = c; if (c > c1) c1 = c;
        L.push(M[0] * x + M[4] * y + M[8] * z - w.u0, M[1] * x + M[5] * y + M[9] * z - w.v0, c);
      }
      // only the part standing right at the face counts
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      const add = (a, b) => { if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < b0) b0 = b; if (b > b1) b1 = b; };
      for (let k = 0; k < 3; k++) {
        const s = k * 3, e = ((k + 1) % 3) * 3, cs = L[s + 2], ce = L[e + 2];
        if (cs >= 0.02 && cs <= 1.2) add(L[s], L[s + 1]);
        for (const at of [0.02, 1.2]) if ((cs - at) * (ce - at) < 0) { const t = (at - cs) / (ce - cs); add(L[s] + (L[e] - L[s]) * t, L[s + 1] + (L[e + 1] - L[s + 1]) * t); }
      }
      if (a1 < 0 || a0 > W || b1 < 0 || b0 > H) return;
      const i0 = Math.max(0, Math.floor(a0 / B)), i1 = Math.min(w.n - 1, Math.floor(a1 / B)), j0 = Math.max(0, Math.floor(b0 / cy)), j1 = Math.min(w.m - 1, Math.floor(b1 / cy));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        // only what reaches the opening itself, not the wall about it
        if (a1 < (i + 0.17) * B || a0 > (i + 0.83) * B || b1 < (j + 0.14) * cy || b0 > (j + 0.77) * cy) continue;
        w.shut.add(i * 4096 + j);
      }
    };
    const n0 = M[2], n1 = M[6], n2 = M[10], off = n0 * ox + n1 * oy + n2 * oz;
    for (let t = 0; t < nt; t++) {
      if ((t & 65535) === 65535) yield;
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const ca = n0 * p[a] + n1 * p[a + 1] + n2 * p[a + 2] - off, cb = n0 * p[b] + n1 * p[b + 1] + n2 * p[b + 2] - off, cc = n0 * p[c] + n1 * p[c + 1] + n2 * p[c + 2] - off;
      if ((ca > 1.2 && cb > 1.2 && cc > 1.2) || (ca < 0.02 && cb < 0.02 && cc < 0.02)) continue;
      // leaves, timber and small stones may hang where they like
      const mat = m[I[t * 3] * 2];
      if (mat === MAT.FOLIAGE || mat === MAT.WOOD || mat === MAT.EMISSIVE) continue;
      V[0] = p[a]; V[1] = p[a + 1]; V[2] = p[a + 2]; V[3] = p[b]; V[4] = p[b + 1]; V[5] = p[b + 2]; V[6] = p[c]; V[7] = p[c + 1]; V[8] = p[c + 2];
      if (Math.max(Math.abs(V[0] - V[3]), Math.abs(V[1] - V[4]), Math.abs(V[2] - V[5]), Math.abs(V[0] - V[6]), Math.abs(V[1] - V[7]), Math.abs(V[2] - V[8])) < 1.6) continue;
      lay();
    }
    // each at its plane, and again as far out as its string courses reach
    for (let o = 0; o < all.length; o++) if (all[o] !== w) for (const [a, b, c, d] of [[0, 1, 2, 0], [0, 2, 3, 0], [0, 1, 2, 1], [0, 2, 3, 1]]) {
      const Q = solid[o], N = all[o].M, e = d * Math.max(0.85, 0.055 * all[o].B);
      for (let k = 0; k < 3; k++) { const f = N[k * 4 + 2] * e; V[k] = Q[a][k] + f; V[3 + k] = Q[b][k] + f; V[6 + k] = Q[c][k] + f; }
      lay();
    }
  }
}
// does the traveller come near enough to this face for its windows to be cut?
function seen(R, w) {
  const M = w.M, far = (R.detailReach || 210) + 10;
  for (const { p } of R.ways) {
    const x = p[0] - M[3], y = p[1] - M[7], z = p[2] - M[11];
    const u = M[0] * x + M[4] * y + M[8] * z, v = M[1] * x + M[5] * y + M[9] * z, c = M[2] * x + M[6] * y + M[10] * z;
    if (Math.hypot(Math.max(w.u0 - u, 0, u - w.u1), Math.max(w.v0 - v, 0, v - w.v1), c) < far) return true;
  }
  return false;
}

// Decide for every registered face which bays the traveller will see from
// near enough to be cut in stone, and where the wall holds something bigger.
export function* faces(R) {
  const g = R.g, rng = R.rng, all = R.walls, cells = [];
  if (!all.length) return;
  R.walls = [];
  const path = [];
  for (let k = 0; k < R.ways.length; k++) path.push(R.ways[k].p);
  const style = rng.i(0, 1), every = rng.pick([1, 2, 4]), saved = g.M;
  const S = R.site, floorAt = (M) => (S ? S.y0 - M[7] : -1e9);
  for (const w of all) {
    const W = w.u1 - w.u0, H = w.v1 - w.v0;
    w.n = Math.max(1, Math.round(W / w.bay)); w.B = W / w.n; w.cy = w.B * 1.6; w.m = Math.floor(H / w.cy + 1e-6);
    w.lod = new Map(); w.st = { col: w.col, depth: w.o.depth || 7, style, every };
  }
  yield* across(R, all);
  for (const w of all) {
    const M = w.M;
    for (const key of w.shut) w.lod.set(key, -2);
    w.path = path.map((p) => {
      const x = p[0] - M[3], y = p[1] - M[7], z = p[2] - M[11];
      return [M[0] * x + M[4] * y + M[8] * z - w.u0, M[1] * x + M[5] * y + M[9] * z - w.v0, M[2] * x + M[6] * y + M[10] * z];
    }).filter((p) => p[2] > 0.5);
    if (!w.path.length || w.m < 1) continue;
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    const D = R.detailReach || 210;
    for (const p of w.path) if (p[2] < D) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); }
    if (b < a) continue;
    w.i0 = clamp(Math.floor((a - D) / w.B), 0, w.n); w.i1 = clamp(Math.ceil((b + D) / w.B), 0, w.n);
    w.j0 = clamp(Math.floor((c - D) / w.cy), 0, w.m); w.j1 = clamp(Math.ceil((d + D) / w.cy), 0, w.m);
    for (let i = w.i0; i < w.i1; i++) for (let j = w.j0; j < w.j1; j++) {
      const x = (i + 0.5) * w.B, y = (j + 0.5) * w.cy;
      let q = 1e18;
      for (const p of w.path) q = Math.min(q, (p[0] - x) ** 2 + (p[1] - y) ** 2 + p[2] ** 2);
      q = Math.sqrt(q) / Math.min(1.6, 0.6 + w.B / 26); // big windows matter from further off
      if (q < D) cells.push([q, w, i, j]);
    }
    yield;
  }
  // the bigger events, each taking a block of bays
  const near = (w, a, b, c, d) => { let q = 1e9; for (const p of w.path) q = Math.min(q, Math.hypot(Math.max(a - p[0], 0, p[0] - b), Math.max(c - p[1], 0, p[1] - d), p[2])); return q; };
  const world = (w, a, b, c, d, out) => {
    g.M = w.M; const p = [g.pt(w.u0 + a, w.v0 + c, 0), g.pt(w.u0 + b, w.v0 + d, out)];
    return [0, 1, 2].map((k) => Math.min(p[0][k], p[1][k])).concat([0, 1, 2].map((k) => Math.max(p[0][k], p[1][k])));
  };
  const events = [];
  const want = R.events || [['town', rng.i(1, 2)], ['breach', rng.i(1, 3)], ['works', rng.i(1, 3)]];
  for (const [kind, count] of want) for (let k = 0, got = 0; k < 40 && got < count; k++) {
    const w = rng.pick(all), W = w.u1 - w.u0, H = w.v1 - w.v0;
    if (w.i0 === undefined || w.o.plain) continue;
    const size = kind === 'town' ? [rng.r(34, 60), rng.r(28, 44)] : kind === 'breach' ? [rng.r(20, 52), rng.r(20, 44)] : [rng.r(18, 46), rng.r(24, 60)];
    size[0] = Math.min(size[0], W); size[1] = Math.min(size[1], H * 0.8);
    const a = Math.max(1, Math.round(size[0] / w.B)), b = Math.max(1, Math.round(size[1] / w.cy)), fv = clamp((floorAt(w.M) - w.v0) / w.cy, -1e6, 1e6);
    if (w.i1 - w.i0 < a || w.j1 - w.j0 < b || (kind === 'town' && a * w.B < 24)) continue;
    const i = rng.i(w.i0, w.i1 - a), j = kind === 'works' && S ? Math.max(w.j0, Math.floor(fv + 0.01)) : rng.i(w.j0, w.j1 - b);
    if (j < w.j0 || j + b > w.j1) continue;
    const box = [i * w.B, (i + a) * w.B, j * w.cy, (j + b) * w.cy], q = near(w, ...box);
    if (q < 14 || q > (kind === 'town' ? 170 : 150)) continue;
    if (kind === 'town' && (box[0] < 5 || box[1] > W - 5)) continue; // its stair would run into the next wall
    let used = false;
    for (let x = i; x < i + a; x++) for (let y = j; y < j + b; y++) if (w.lod.has(x * 4096 + y)) used = true;
    if (used) continue;
    const wb = world(w, ...box, 7);
    if (!R.free(...wb, 6)) continue;
    // frames stand on the floor and stairs come down to it: neither across a door
    const spread = kind === 'town' ? 14 : 0, way = R.clearBox(...world(w, box[0] - spread, box[1] + spread, Math.min(S ? fv * w.cy : box[2] - 26, box[2]), box[2], 7), 4);
    if (kind === 'works' && !way) continue;
    if (kind !== 'works') for (let x = i; x < i + a; x++) for (let y = j; y < j + b; y++) w.lod.set(x * 4096 + y, -1);
    // the wall behind the town's stair has no windows in it
    if (kind === 'town' && way) for (let x = Math.max(0, i - 1); x < Math.min(w.n, i + a + 1); x++) for (let y = Math.max(0, Math.floor(fv), j - Math.ceil(94 / w.cy)); y < j; y++) { const key = x * 4096 + y; if (!w.lod.has(key)) { w.lod.set(key, -2); w.shut.add(key); } }
    R.take(...wb);
    events.push({ kind, w, box, q, wb, way });
    got++;
  }
  cells.sort((p, q) => p[0] - q[0]);
  let nf = R.fine || 130, nm = R.coarse || 420;
  for (const [q, w, i, j] of cells) {
    const key = i * 4096 + j;
    if (w.lod.has(key)) continue;
    if (nf > 0 && q < 95) { w.lod.set(key, 2); nf--; } else if (nm > 0) { w.lod.set(key, 1); nm--; } else break;
  }
  yield;
  let count = 0;
  for (const w of all) {
    g.M = w.M.slice();
    g.translate(w.u0, w.v0, 0);
    const { B, cy, n, m } = w, W = w.u1 - w.u0, H = w.v1 - w.v0;
    const painted = (a, b, c, d) => { if (b > a && d > c) g.quad([a * B, c * cy, 0], [b * B, c * cy, 0], [b * B, d * cy, 0], [a * B, d * cy, 0], w.col, MAT.ARCADE, B, [a * B, c * cy, b * B, c * cy, b * B, d * cy, a * B, d * cy]); };
    if (H - m * cy > 0.01) {
      g.quad([0, m * cy, 0], [W, m * cy, 0], [W, H, 0], [0, H, 0], w.col, MAT.MASONRY);
      if (w.lod.size && H - m * cy > 2 && !w.o.plain) moulding(g, 0, W, m * cy + 0.2, 1.2, 0.85, R.trim);
    }
    const blank = (i, j) => g.quad([i * B, j * cy, 0], [(i + 1) * B, j * cy, 0], [(i + 1) * B, (j + 1) * cy, 0], [i * B, (j + 1) * cy, 0], w.col, MAT.MASONRY);
    if (!w.lod.size) { painted(0, n, 0, m); continue; }
    if (w.i0 === undefined) w.i0 = w.i1 = w.j0 = w.j1 = 0;
    // widen the worked part of the wall to take in every bay that is shut
    for (const key of w.shut) { const i = Math.floor(key / 4096), j = key % 4096; if (w.i1 === w.i0 || w.j1 === w.j0) { w.i0 = i; w.i1 = i + 1; w.j0 = j; w.j1 = j + 1; } else { w.i0 = Math.min(w.i0, i); w.i1 = Math.max(w.i1, i + 1); w.j0 = Math.min(w.j0, j); w.j1 = Math.max(w.j1, j + 1); } }
    painted(0, n, 0, w.j0); painted(0, n, w.j1, m); painted(0, w.i0, w.j0, w.j1); painted(w.i1, n, w.j0, w.j1);
    for (let j = w.j0; j < w.j1; j++) {
      let run = w.i0;
      for (let i = w.i0; i <= w.i1; i++) {
        const l = i < w.i1 ? w.lod.get(i * 4096 + j) : 0;
        if (l === undefined) continue;
        painted(run, i, j, j + 1);
        run = i + 1;
        if (l === -2) blank(i, j);
        if (l > 0) { w.st.open = j === 0 || w.lod.get(i * 4096 + j - 1) === -1; windowBay(R, i * B, j * cy, B, i, l, w.st); if (++count % 24 === 0) { yield; g.M = w.M.slice(); g.translate(w.u0, w.v0, 0); } }
      }
    }
  }
  for (const e of events) {
    const w = e.w, [a, b, c, d] = e.box, back = w.o.depth || 9, fl = floorAt(w.M) - w.v0;
    g.M = w.M.slice();
    g.translate(w.u0, w.v0, 0);
    if (e.kind === 'town') nicheTown(R, a, c, b, d, back, w.col, e.q > 85 ? 1 : 0, fl, e.way && !!S);
    else if (e.kind === 'breach') {
      breach(R, a, c, b, d, back, w.col);
      if (S && c - fl < 160) { const p = g.pt((a + b) / 2, 0, (b - a) * 0.36); g.M = saved; rubble(R, p[0], S.y0, p[2], (b - a) * 0.27, (b - a) * 0.13); g.M = w.M.slice(); g.translate(w.u0, w.v0, 0); }
      if (rng.chance(0.5)) {
        // shored up, once
        const u0 = lerp(a, b, 0.15), u1 = lerp(a, b, 0.85);
        for (const u of [u0, u1]) { g.beam([u, c - 8, 5], [u, d - 2, 0.4], 0.28, R.wood); g.beam([u, c - 8, 5], [u, c + 1, 0.3], 0.24, R.wood); }
        g.beam([u0 - 2, c - 8, 5], [u1 + 2, c - 8, 5], 0.24, R.wood);
      }
    } else {
      const base = S ? fl : c, h = d - c, u = (a + b) / 2;
      g.push(); g.translate(u, base, 3.2);
      if (S) scaffold(R, 0, 0, 0, b - a - 3, 4.4, h + (c - base) * 0.9);
      else {
        // no floor to stand on: it hangs from brackets
        for (let x = a + 3; x < b - 2; x += 6) { g.beam([x - u, 0, -3.2], [x - u, 0, 2.6], 0.2, R.wood); g.beam([x - u, -4, -3.1], [x - u, 0, 2], 0.17, R.wood); }
        scaffold(R, 0, 0, 0, b - a - 3, 4.4, Math.min(h, 34), { fallen: false });
      }
      g.pop();
    }
    yield;
  }
  g.M = saved;
}

// 0 where the traveller will pass close enough to see how a thing is made, else 1.
function nearby(R, x, y, z) {
  for (const w of R.ways) if (Math.hypot(w.p[0] - x, w.p[1] - y, w.p[2] - z) < 90) return 0;
  return 1;
}

// --------------------------------------------------------------- the whole
export function* dress(R) {
  const rng = R.rng, S = R.site;
  if (S && !S.wet) {
    // people who stayed on after the work stopped kept their backs to something.
    // They come first: the windows they built against were walled up.
    const { x0, x1, y0, za, zb } = S;
    for (const [x, z, sx, sz] of [[x0, za, 1, -1], [x1, za, -1, -1], [x0, zb, 1, 1], [x1, zb, -1, 1]]) if (rng.chance(S.corners === undefined ? 0.65 : S.corners)) for (let n = rng.i(3, 5); n > 1; n--) if (cornerTown(R, x + sx * (S.rib || 0.2), y0, z + sz * 0.4, sx, sz, n, nearby(R, x + sx * 12, y0, z + sz * 12))) break;
    yield;
  }
  yield* faces(R);
  yield* ceilings(R);
  for (let [x, y, z, r] of R.falls) {
    if (S) { x = clamp(x, S.x0 + r * 1.3, S.x1 - r * 1.3); z = clamp(z, S.zb + r * 1.3, S.za - r * 1.3); }
    if (R.groundAt) y = R.groundAt(x, z);
    // straight down, as far as the way allows
    for (let k = 0, f = r; k < 3; k++, f *= 0.6) if (rubble(R, x + rng.r(-1, 1) * k * r * 0.5, y, z + rng.r(-1, 1) * k * r * 0.5, f * 0.9, f * 0.34)) break;
    for (let k = 0; k < 3; k++) { const a = rng.r(0, 6.28); rubble(R, x + Math.cos(a) * r * 1.5, y, z + Math.sin(a) * r * 1.5, r * rng.r(0.15, 0.35), r * 0.08, { max: 14 }); }
  }
  yield;
  if (S && !S.wet) {
    const { x0, x1, y0, za, zb } = S, lodAt = (x, z) => nearby(R, x, y0, z);
    const piers = (S.piers || []).slice();
    for (let k = Math.round(piers.length * (S.pierTown || 0.2)); k > 0 && piers.length; k--) { const [p] = piers.splice(rng.i(0, piers.length - 1), 1); pierTown(R, p[0], y0, p[1], p[2], lodAt(p[0], p[1])); }
    // a few piers still have the repairers' frames about them
    for (let k = Math.min(4, Math.round(piers.length * 0.14)); k > 0 && piers.length; k--) {
      const [p] = piers.splice(rng.i(0, piers.length - 1), 1), s = p[2] * 2 + 3.4, h = Math.min((S.y1 - y0) * rng.r(0.25, 0.6), 70);
      if (R.clearBox(p[0] - s / 2 - 1, y0, p[1] - s / 2 - 1, p[0] + s / 2 + 1, y0 + h, p[1] + s / 2 + 1, 4)) scaffold(R, p[0], y0, p[1], s, s, h);
    }
    yield;
    // the workers' camps, against the long walls
    for (let k = rng.i(1, 3), q = 0; k > 0 && q < 20; q++) {
      const s = rng.sign(), w = rng.r(12, 22), z = rng.r(zb + 30, za - 30), lv = rng.i(2, 4), x = s < 0 ? x0 + (S.rib || 0) + 4.6 : x1 - (S.rib || 0) - 4.6;
      if (!R.free(x - 5, y0, z - w / 2 - 1, x + 5, y0 + lv * 6 + 4, z + w / 2 + 1, 6)) continue;
      R.take(x - 5, y0, z - w / 2 - 1, x + 5, y0 + lv * 6 + 4, z + w / 2 + 1);
      camp(R, x, y0, z, w, 6, lv, s < 0 ? Math.PI / 2 : -Math.PI / 2);
      k--;
    }
    // spill along the foot of the walls, and pieces out on the floor
    for (let k = 0; k < 16; k++) {
      const s = rng.sign(), r = rng.r(2, 4.8), z = rng.r(zb + 8, za - 8), x = rng.chance(0.6) ? (s < 0 ? x0 + r * 0.7 : x1 - r * 0.7) : rng.r(x0 + 10, x1 - 10);
      if (R.free(x - r, y0, z - r, x + r, y0 + 2, z + r, 0)) rubble(R, x, y0, z, r, r * rng.r(0.2, 0.4), { max: 26 });
    }
    for (let k = rng.i(1, 3); k > 0; k--) {
      // a column that came down in one go
      const x = rng.r(x0 + 30, x1 - 30), z = rng.r(zb + 40, za - 40), a = rng.r(0, 6.28), r = rng.r(1.4, 2.6);
      for (let i = 0; i < 6; i++) { const px = x + Math.cos(a) * i * r * 2.7, pz = z + Math.sin(a) * i * r * 2.7; if (px > x0 + 4 && px < x1 - 4 && pz > zb + 4 && pz < za - 4 && R.free(px - r, y0, pz - r, px + r, y0 + 2 * r, pz + r, 3)) drum(R, px, y0, pz, r * rng.r(0.95, 1), r * 2.3); }
    }
    yield;
  }
  if (R.finish) R.finish();
}
