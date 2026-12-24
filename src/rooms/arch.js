// Stone detail: mouldings, arches of real voussoirs, windows cut into the
// wall instead of drawn on it, balustrades, columns with an order.
import { MAT } from '../geo.js';
import { clamp, lerp, mulc } from '../rng.js';

export const VOID = [0.03, 0.028, 0.026]; // the dark inside

// Profiles: [height, projection], bottom to top, both as fractions.
const COURSE = [[0, 0], [0, 0.35], [0.3, 0.5], [0.42, 0.85], [0.7, 1], [1, 1], [1.1, 0]];
const PLINTH = [[0, 0], [0, 1], [0.6, 1], [0.8, 0.55], [1, 0.4], [1, 0]];

// A moulding along local x on a wall at z=0.
export function moulding(g, u0, u1, v, h, out, col, prof = COURSE) {
  const P = prof.map((p) => [v + p[0] * h, p[1] * out]);
  for (let j = 0; j < P.length - 1; j++) {
    const a = P[j], b = P[j + 1];
    g.quad([u0, a[0], a[1]], [u1, a[0], a[1]], [u1, b[0], b[1]], [u0, b[0], b[1]], col, MAT.SMOOTH);
  }
  for (let j = 1; j < P.length - 1; j++) {
    g.tri([u0, P[0][0], P[0][1]], [u0, P[j][0], P[j][1]], [u0, P[j + 1][0], P[j + 1][1]], col, MAT.SMOOTH);
    g.tri([u1, P[0][0], P[0][1]], [u1, P[j + 1][0], P[j + 1][1]], [u1, P[j][0], P[j][1]], col, MAT.SMOOTH);
  }
}
export const plinth = (g, u0, u1, v, h, out, col) => moulding(g, u0, u1, v, h, out, col, PLINTH);

// A ring of voussoirs standing proud of a wall, alternately long and short.
// gone(k): that stone has dropped out.
export function ringArch(g, cx, ys, rx, ry, w, zb, proud, seg, col, gone = null) {
  const m = seg % 2 ? seg : seg + 1; // odd, so there is a keystone
  for (let k = 0; k < m; k++) {
    if (gone && gone(k)) continue;
    const key = k === m >> 1, W = w * (key ? 1.45 : k % 2 ? 1 : 0.82), z = zb + proud * (key ? 1.5 : k % 2 ? 1 : 0.8);
    const t0 = (Math.PI * k) / m, t1 = (Math.PI * (k + 1)) / m;
    const p = (t, r) => [cx + (rx + r) * Math.cos(t), ys + (ry + r) * Math.sin(t)];
    const I0 = p(t0, 0), I1 = p(t1, 0), O0 = p(t0, W), O1 = p(t1, W);
    g.quad([I0[0], I0[1], z], [O0[0], O0[1], z], [O1[0], O1[1], z], [I1[0], I1[1], z], col, MAT.SMOOTH);
    g.quad([O0[0], O0[1], z], [O0[0], O0[1], zb], [O1[0], O1[1], zb], [O1[0], O1[1], z], col, MAT.SMOOTH);
    g.quad([I0[0], I0[1], zb], [I0[0], I0[1], z], [I1[0], I1[1], z], [I1[0], I1[1], zb], col, MAT.SMOOTH);
  }
}

// A rectangle of wall in the local XY plane with a hole broken through it.
// depth: thickness of the wall at the break. jag 0 cuts a clean circle.
export function raggedRect(g, rng, u0, v0, u1, v1, cu, cv, ru, rv, depth, col, mat, aux, jag = 0.3, edge = null) {
  const N = 30, A = [];
  for (let k = 0; k < N; k++) A.push((k / N) * Math.PI * 2 - Math.PI);
  for (const [x, y] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) A.push(Math.atan2(y - cv, x - cu));
  A.sort((a, b) => a - b);
  const ph = rng.r(0, 6), I = [], O = [];
  for (const a of A) {
    const c = Math.cos(a), s = Math.sin(a);
    const tx = c > 1e-6 ? (u1 - cu) / c : c < -1e-6 ? (u0 - cu) / c : 1e9, ty = s > 1e-6 ? (v1 - cv) / s : s < -1e-6 ? (v0 - cv) / s : 1e9;
    const t = Math.min(tx, ty);
    O.push([cu + c * t, cv + s * t]);
    const w = 1 - jag * (0.5 + 0.3 * Math.sin(a * 2 + ph) + 0.2 * Math.sin(a * 5 + ph * 3)) + jag * (rng.f() - 0.5) * 0.9;
    const r = Math.min(1 / Math.hypot(c / ru, s / rv) * w, t * 0.96);
    I.push([cu + c * r, cv + s * r]);
  }
  for (let k = 0; k < A.length; k++) {
    const n = (k + 1) % A.length, i0 = I[k], i1 = I[n], o0 = O[k], o1 = O[n];
    if (Math.hypot(o1[0] - o0[0], o1[1] - o0[1]) < 1e-4) continue;
    g.quad([i0[0], i0[1], 0], [o0[0], o0[1], 0], [o1[0], o1[1], 0], [i1[0], i1[1], 0], col, mat, aux, [i0[0], i0[1], o0[0], o0[1], o1[0], o1[1], i1[0], i1[1]]);
    g.quad([i0[0], i0[1], 0], [i1[0], i1[1], 0], [i1[0], i1[1], -depth], [i0[0], i0[1], -depth], edge || mulc(col, 0.8), MAT.MASONRY, 0.5);
  }
  return I;
}

// Remember where a window is, in the current frame: nothing built may stand
// across it (test/openings.mjs).
export function opening(R, u0, u1, v0, v1) {
  R.openings.push({ M: R.g.M.slice(), u0, u1, v0, v1 });
}

// Register a face of the building. Its windows are cut later, once it is
// known how near the traveller comes. Drawn in the current frame, seen from +z.
export function facade(R, u0, u1, v0, v1, bay, col, o = {}) {
  if (u1 - u0 < 0.5 || v1 - v0 < 0.5) return;
  R.walls.push({ M: R.g.M.slice(), u0, u1, v0, v1, bay, col, o });
}
// The same for a wall given by its two floor corners, seen with a on the left.
export function facadeBetween(R, ax, az, bx, bz, v0, v1, bay, col, o) {
  const g = R.g, len = Math.hypot(bx - ax, bz - az);
  g.push();
  g.translate(ax, 0, az);
  g.rotY(Math.atan2(-(bz - az), bx - ax));
  facade(R, 0, len, v0, v1, bay, col, o);
  g.pop();
}
// The sides of an upright block, windowed.
export function facadeBox(R, x0, y0, z0, x1, y1, z1, bay, col, skip = '', o = {}) {
  if (!skip.includes('pz')) facadeBetween(R, x0, z1, x1, z1, y0, y1, bay, col, o);
  if (!skip.includes('px')) facadeBetween(R, x1, z1, x1, z0, y0, y1, bay, col, o);
  if (!skip.includes('nz')) facadeBetween(R, x1, z0, x0, z0, y0, y1, bay, col, o);
  if (!skip.includes('nx')) facadeBetween(R, x0, z0, x0, z1, y0, y1, bay, col, o);
}

// One bay of one storey, its lower left corner at (x,y). lod 2 full, 1 plain.
export function windowBay(R, x, y, B, i, lod, st) {
  const g = R.g, rng = R.rng, cy = B * 1.6, c = st.col, t = R.trim, cx = x + B / 2;
  const hw = 0.3 * B, sill = y + 0.16 * cy, spring = y + 0.56 * cy, D = Math.min(st.depth, 0.17 * B), q = rng.f();
  const blind = q < 0.09, op = [{ a: cx - hw, b: cx + hw, sill, spring, arch: true }];
  g.wall(x, x + B, y, y + cy, op, blind ? D * 0.22 : D, c, MAT.MASONRY, 0, null, blind ? c : R.dark);
  if (!blind) opening(R, cx - hw, cx + hw, sill, spring + hw);
  const bz = blind ? -D * 0.22 : -D;
  g.quad([cx - hw, sill, bz], [cx + hw, sill, bz], [cx + hw, spring + hw, bz], [cx - hw, spring + hw, bz], blind ? mulc(c, 0.75) : VOID, blind ? MAT.MASONRY : MAT.SMOOTH, blind ? 0.35 : 0);
  const pr = 0.03 * B, broken = lod > 1 && rng.chance(0.22), bk = rng.i(1, 7);
  ringArch(g, cx, spring, hw, hw, 0.075 * B, 0, pr, lod > 1 ? 11 : 7, t, broken ? (k) => k >= bk && k < bk + 2 : null);
  // the storey line
  const lined = !(lod > 1 && rng.chance(0.13));
  if (lined) {
    if (lod > 1) moulding(g, x, x + B, y - 0.012 * cy, 0.03 * cy, 0.05 * B, t);
    else g.box(x, y - 0.01 * cy, 0, x + B, y + 0.02 * cy, 0.045 * B, t, MAT.SMOOTH, 0, { skip: 'nz,nx,px' });
  }
  // sill
  const sa = cx - hw * 1.16, sb = rng.chance(0.12) ? cx + hw * rng.r(-0.5, 0.6) : cx + hw * 1.16;
  g.box(sa, sill - 0.024 * cy, 0, sb, sill, 0.06 * B, t, MAT.SMOOTH, 0, { skip: 'nz' });
  if (lod < 2) return;
  for (const s of [-1, 1]) {
    // jamb shafts and their imposts, corbels under the sill
    const jx = cx + s * (hw + 0.04 * B);
    if (sb > jx - 0.02 * B) g.box(jx - 0.032 * B, sill, 0, jx + 0.032 * B, spring - 0.03 * B, pr * 0.8, t, MAT.SMOOTH, 0, { skip: 'nz,py,ny' });
    g.box(jx - 0.05 * B, spring - 0.035 * B, 0, jx + 0.05 * B, spring, pr * 1.4, t, MAT.SMOOTH, 0, { skip: 'nz' });
    if (sb > cx + hw * 0.7 || s < 0) g.box(cx + s * hw * 0.8 - 0.025 * B, sill - 0.075 * cy, 0, cx + s * hw * 0.8 + 0.025 * B, sill - 0.024 * cy, 0.04 * B, t, MAT.SMOOTH, 0, { skip: 'nz,py' });
  }
  if (i % st.every === 0 && lined) {
    g.box(x - 0.045 * B, y + 0.03 * cy, 0, x + 0.045 * B, y + cy * 0.93, 0.035 * B, c, MAT.MASONRY, 0, { skip: 'nz,py,ny' });
    g.box(x - 0.06 * B, y + cy * 0.93, 0, x + 0.06 * B, y + cy * 0.985, 0.05 * B, t, MAT.SMOOTH, 0, { skip: 'nz' });
  }
  if (st.style === 1 && lined && !st.open) for (let k = 0; k < 6; k++) g.box(x + (k + 0.3) * B / 6, y - 0.03 * cy, 0, x + (k + 0.7) * B / 6, y - 0.012 * cy, 0.035 * B, t, MAT.SMOOTH, 0, { skip: 'nz,py' });
  if (blind) return;
  // tracery, most of it still there
  const n = B > 24 ? 3 : B > 11 ? 2 : 1, zt = -D * 0.4, w = (2 * hw) / n;
  if (n > 1) {
    const r = w / 2, ys = spring - r * 0.4;
    for (let k = 1; k < n; k++) {
      const mx = cx - hw + k * w, top = rng.chance(0.25) ? lerp(sill, ys, rng.r(0.15, 0.8)) : ys;
      g.box(mx - 0.012 * B, sill, zt - 0.012 * B, mx + 0.012 * B, top, zt + 0.012 * B, t, MAT.SMOOTH, 0, { skip: 'ny' });
    }
    for (let k = 0; k < n; k++) if (rng.chance(0.75)) ringArch(g, cx - hw + (k + 0.5) * w, ys, r * 0.92, r * 0.92, 0.02 * B, zt - 0.01 * B, 0.022 * B, 5, t);
    // a parapet across the foot, so the opening has a size
    const ph = Math.min(1.1, 0.06 * cy), gap = Math.max(1.1, w / 6);
    if (B > 11 && rng.chance(0.7)) {
      const cut = rng.chance(0.4) ? cx + rng.r(-hw, hw) : 1e9;
      for (let u = cx - hw + gap / 2; u < cx + hw; u += gap) if (Math.abs(u - cut) > gap * 1.6) g.box(u - 0.13, sill, -0.5, u + 0.13, sill + ph, -0.24, t, MAT.SMOOTH, 0, { skip: 'ny,py' });
      if (cut === 1e9) g.box(cx - hw, sill + ph, -0.6, cx + hw, sill + ph + 0.22, -0.14, t, MAT.SMOOTH);
      else for (const [a, b] of [[cx - hw, cut - gap * 1.3], [cut + gap * 1.5, cx + hw]]) if (b > a) g.box(a, sill + ph, -0.6, b, sill + ph + 0.22, -0.14, t, MAT.SMOOTH);
    }
  } else if (rng.chance(0.4)) {
    // a shutter hanging off one hinge
    const s = rng.sign(), h = (spring - sill) * 0.95;
    g.push();
    g.translate(cx + s * hw, sill + h / 2, 0.02 * B);
    g.rotZ(rng.r(-0.35, 0.35) * (rng.chance(0.5) ? 1 : 0.2));
    g.rotY(s * rng.r(-0.9, -0.1));
    g.box(Math.min(0, s * hw * 0.9), -h / 2, 0, Math.max(0, s * hw * 0.9), h / 2, 0.08, R.wood, MAT.WOOD);
    g.pop();
  }
  if (rng.chance(0.1)) {
    // props, from when somebody still worried about it
    g.beam([cx - hw, sill, -0.2], [cx + hw * 0.9, spring + hw * 0.4, -0.2], 0.018 * B, R.wood);
    g.beam([cx + hw, sill, -0.3], [cx - hw * 0.9, spring + hw * 0.4, -0.3], 0.018 * B, R.wood);
  }
}

// A parapet along a road, in the road's frame: from z=-a to z=-b on the line
// x, rising by `slope` per metre. Bays between posts, some down.
export function parapet(R, x, a, b, slope, col, style, o = {}) {
  const g = R.g, rng = R.rng, t = R.trim, len = b - a;
  if (len < 1) return;
  const n = Math.max(1, Math.round(len / 4.6)), w = len / n, hw = 0.35, H = o.h || 1.15, s = Math.sign(x);
  const Y = (z) => z * slope;
  // a run whose ends follow the slope
  const slab = (z0, z1, y0, y1, half, c, mat = MAT.MASONRY, dy1 = 0) => {
    const A = Y(z0), B = Y(z1), xa = x - half, xb = x + half;
    const q = [[xa, A + y0, -z0], [xb, A + y0, -z0], [xb, A + y1, -z0], [xa, A + y1, -z0], [xa, B + y0, -z1], [xb, B + y0, -z1], [xb, B + y1 + dy1, -z1], [xa, B + y1 + dy1, -z1]];
    for (const f of [[0, 1, 2, 3], [5, 4, 7, 6], [1, 5, 6, 2], [4, 0, 3, 7], [3, 2, 6, 7]]) g.quad(q[f[0]], q[f[1]], q[f[2]], q[f[3]], c, mat, 0.4);
  };
  const base = o.base === undefined ? -1.6 : o.base;
  for (let k = 0; k < n; k++) {
    const z0 = a + k * w, z1 = z0 + w, q = rng.f();
    slab(z0, z1, base, 0.12, hw + 0.08, col);
    // the post at the head of each bay
    const ph = q < 0.05 ? rng.r(0.2, 0.7) : H + 0.3;
    slab(z0, z0 + 0.7, 0.12, ph, hw, t);
    if (ph > H) slab(z0 - 0.08, z0 + 0.78, ph, ph + 0.16, hw + 0.1, t, MAT.SMOOTH);
    const p0 = z0 + 0.7;
    if (q < 0.13) {
      // gone, or as good as
      slab(p0, p0 + (w - 0.7) * rng.r(0.1, 0.3), 0.12, rng.r(0.5, 0.9), hw * 0.7, col, MAT.MASONRY, -0.35);
      for (let i = rng.i(1, 4); i > 0; i--) { const zz = rng.r(p0, z1); g.chunk(x - s * rng.r(0.5, 1.4), Y(zz) + 0.2, -zz, rng.r(0.3, 0.8), rng.r(0.25, 0.5), rng.r(0.3, 0.7), mulc(col, rng.r(0.75, 1)), rng); }
    } else if (q < 0.3) {
      // broken off in courses
      const cut = p0 + (w - 0.7) * rng.r(0.3, 0.75), h = rng.r(0.3, 0.7);
      if (rng.chance(0.5)) { slab(p0, cut, 0.12, H, hw * 0.7, col); slab(cut, z1, 0.12, h, hw * 0.7, col, MAT.MASONRY, -0.15); }
      else { slab(p0, cut, 0.12, h, hw * 0.7, col); slab(cut, z1, 0.12, H, hw * 0.7, col); }
      g.chunk(x - s * rng.r(0.5, 1.1), Y(cut) + 0.2, -cut, 0.7, 0.4, 0.5, col, rng);
    } else {
      if (style === 0) slab(p0, z1, 0.12, H, hw * 0.6, col);
      else {
        const m = Math.max(2, Math.floor((w - 0.7) / 0.78)), bw = (w - 0.7) / m, miss = rng.chance(0.3) ? rng.i(0, m - 1) : -1;
        for (let i = 0; i < m; i++) {
          if (i === miss) continue;
          const zc = p0 + (i + 0.5) * bw, y = Y(zc) + 0.12;
          g.box(x - 0.13, y, -zc - 0.13, x + 0.13, y + H * 0.45, -zc + 0.13, t, MAT.SMOOTH, 0, { skip: 'ny,py' });
          g.box(x - 0.09, y + H * 0.45, -zc - 0.09, x + 0.09, y + H - 0.12, -zc + 0.09, t, MAT.SMOOTH, 0, { skip: 'ny,py' });
        }
      }
      slab(p0, z1, H - 0.02, H + 0.2, hw, t, MAT.SMOOTH);
    }
  }
}

// Column with base and capital. style 0 fluted round, 1 compound pier,
// 2 clustered shafts. Something has usually happened to it.
export function column(R, x, y0, z, r, h, style = 0, col = null) {
  const g = R.g, rng = R.rng, c = col || R.stone, t = R.trim;
  const bh = Math.min(r * 1.3, h * 0.08), ch = Math.min(r * 1.9, h * 0.11), s0 = y0 + bh, s1 = y0 + h - ch;
  const seg = r > 3 ? 20 : 12;
  g.box(x - r * 1.5, y0, z - r * 1.5, x + r * 1.5, y0 + bh * 0.36, z + r * 1.5, t, MAT.MASONRY, 0, { skip: 'ny' });
  const b = (k) => y0 + bh * k;
  if (style === 1) {
    g.box(x - r * 1.32, b(0.36), z - r * 1.32, x + r * 1.32, b(0.7), z + r * 1.32, t, MAT.MASONRY, 0, { skip: 'ny' });
    g.box(x - r * 1.18, b(0.7), z - r * 1.18, x + r * 1.18, b(1), z + r * 1.18, t, MAT.SMOOTH, 0, { skip: 'ny' });
    g.box(x - r * 0.82, s0, z - r, x + r * 0.82, s1, z + r, c, MAT.MASONRY, 0, { skip: 'ny,py' });
    g.box(x - r, s0, z - r * 0.82, x + r, s1, z + r * 0.82, c, MAT.MASONRY, 0, { skip: 'ny,py' });
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.lathe(x + sx * r * 0.88, z + sz * r * 0.88, [[r * 0.14, s0], [r * 0.14, s1]], 7, t, MAT.SMOOTH);
    for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ax = Math.abs(sz) * r * 0.42 + Math.abs(sx) * r * 0.1, az = Math.abs(sx) * r * 0.42 + Math.abs(sz) * r * 0.1;
      g.box(x + sx * r - ax, s0, z + sz * r - az, x + sx * r + ax, s1, z + sz * r + az, t, MAT.MASONRY, 0, { skip: 'ny,py' });
    }
  } else {
    const R0 = style === 2 ? r * 0.98 : r;
    g.lathe(x, z, [[R0 * 1.36, b(0.36)], [R0 * 1.42, b(0.46)], [R0 * 1.36, b(0.56)], [R0 * 1.16, b(0.62)], [R0 * 1.14, b(0.74)], [R0 * 1.24, b(0.8)], [R0 * 1.24, b(0.9)], [R0 * 1.02, b(1)]], seg, t, MAT.SMOOTH);
    if (style === 2) {
      g.lathe(x, z, [[r * 0.74, s0], [r * 0.7, s1]], 12, c, MAT.MASONRY);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + 0.2, q = k % 2 ? 0.15 : 0.24;
        g.lathe(x + Math.cos(a) * r * 0.76, z + Math.sin(a) * r * 0.76, [[r * q, s0], [r * q, s1]], 7, k % 2 ? t : c, MAT.MASONRY);
      }
    } else {
      // drums, their joints opening, one or two shifted on their beds
      const n = clamp(Math.round((s1 - s0) / (r * 5)), 1, 6);
      for (let k = 0; k < n; k++) {
        const a = k / n, e = (k + 1) / n, dx = rng.chance(0.15) ? rng.r(-0.05, 0.05) * r : 0, ra = r * (1 - 0.12 * a), rb = r * (1 - 0.12 * e);
        g.lathe(x + dx, z - dx, [[ra * 0.96, lerp(s0, s1, a)], [ra, lerp(s0, s1, a) + r * 0.05], [rb, lerp(s0, s1, e) - r * 0.05], [rb * 0.96, lerp(s0, s1, e)]], r > 3 ? 36 : 20, c, MAT.MASONRY, 0, 0.07);
      }
    }
    const rings = Math.floor((s1 - s0) / 55);
    for (let k = 1; k <= rings; k++) { const y = lerp(s0, s1, k / (rings + 1)); g.lathe(x, z, [[r * 0.9, y - r * 0.16], [r * 1.09, y - r * 0.08], [r * 1.09, y + r * 0.08], [r * 0.9, y + r * 0.16]], seg, t, MAT.SMOOTH); }
  }
  // capital: necking, bell with leaves, abacus
  const k0 = r * 0.88, C = (k) => s1 + ch * k;
  g.lathe(x, z, [[k0, C(-0.06)], [k0 * 1.12, C(-0.02)], [k0 * 1.12, C(0.03)], [k0, C(0.07)], [k0 * 1.05, C(0.3)], [k0 * 1.3, C(0.55)], [k0 * 1.62, C(0.68)]], seg, t, MAT.SMOOTH);
  const m = r > 2.4 ? 12 : 8;
  for (let k = 0; k < m; k++) {
    if (rng.chance(0.14)) continue;
    const up = k % 2, a = (k / m) * Math.PI * 2, lw = k0 * 0.2;
    g.push();
    g.translate(x, 0, z);
    g.rotY(a);
    const y1 = C(up ? 0.62 : 0.4), y2 = C(up ? 0.56 : 0.34), y3 = C(0.08), ro = k0 * (up ? 1.62 : 1.38), rm = k0 * (up ? 1.2 : 1.1);
    g.quad([-lw, y3, k0 * 1.02], [lw, y3, k0 * 1.02], [lw * 1.2, y2, rm], [-lw * 1.2, y2, rm], t, MAT.SMOOTH);
    g.quad([-lw * 1.2, y2, rm], [lw * 1.2, y2, rm], [lw * 0.7, y2 - ch * 0.02, ro], [-lw * 0.7, y2 - ch * 0.02, ro], t, MAT.SMOOTH);
    g.quad([-lw * 0.7, y2 - ch * 0.02, ro], [lw * 0.7, y2 - ch * 0.02, ro], [lw * 1.2, y1, rm], [-lw * 1.2, y1, rm], t, MAT.SMOOTH);
    g.pop();
  }
  g.box(x - r * 1.34, C(0.68), z - r * 1.34, x + r * 1.34, C(0.8), z + r * 1.34, t, MAT.SMOOTH);
  g.box(x - r * 1.5, C(0.8), z - r * 1.5, x + r * 1.5, y0 + h, z + r * 1.5, t, MAT.MASONRY, 0.5);
  // an iron strap or a girdle of timber where it once began to split
  if (h > r * 9 && rng.chance(0.3)) {
    const y = y0 + bh + rng.r(0.05, 0.3) * h;
    for (let k = 0; k < 3; k++) g.lathe(x, z, [[r * 1.02, y + k * r * 0.5], [r * 1.09, y + k * r * 0.5], [r * 1.09, y + k * r * 0.5 + 0.3], [r * 1.0, y + k * r * 0.5 + 0.3]], seg, [0.2, 0.13, 0.09], MAT.SMOOTH);
  }
}

// A row of applied orders round a door: nested arches on shafts, a gable over.
// drop: how far down the floor lies. The frame then stands on piers rising
// from it, or, over a deep well, on brackets.
export function portalFrame(R, pu, py, hw, spring, drop = 0) {
  const g = R.g, rng = R.rng, t = R.trim;
  if (drop > 0.3) for (const s of [-1, 1]) {
    const a = hw + 0.15, b = hw + 5.95, bar = (y0, y1, d, inn, c, mat) => g.box(Math.min(pu + s * (a + inn), pu + s * (b - inn)), y0, 0, Math.max(pu + s * (a + inn), pu + s * (b - inn)), y1, d, c, mat, 0.5, { skip: 'nz' });
    bar(py - 0.7, py, 2.4, 0, t, MAT.SMOOTH);
    if (drop < 32) { bar(py - drop, py - 0.7, 2.1, 0.2, R.stone, MAT.MASONRY); if (drop > 4) bar(py - drop, py - drop + 1.4, 2.6, -0.3, t, MAT.MASONRY); }
    else for (let k = 0; k < 3; k++) bar(py - 2.1 - k * 1.3, py - 0.7 - k * 1.3, 2 - k * 0.6, 0.3 + k * 0.7, R.stone, MAT.MASONRY);
  }
  for (let k = 0; k < 3; k++) {
    const r = hw + 0.25 + k * 0.95, z = 1.9 - k * 0.6;
    for (const s of [-1, 1]) {
      const sx = pu + s * (r + 0.42);
      g.box(sx - 0.46, py, 0, sx + 0.46, py + 0.9, z + 0.2, t, MAT.SMOOTH, 0, { skip: 'nz,ny' });
      g.lathe(sx, z - 0.42, [[0.4, py + 0.9], [0.32, py + 1.15], [0.32, py + spring - 1], [0.3, py + spring - 0.95], [0.5, py + spring - 0.25]], 9, k === 1 ? R.dark : t, MAT.SMOOTH);
      g.box(sx - 0.5, py + spring - 0.25, 0, sx + 0.5, py + spring, z + 0.1, t, MAT.SMOOTH, 0, { skip: 'nz' });
    }
    const drop = rng.chance(0.35) ? rng.i(2, 10) : -9;
    ringArch(g, pu, py + spring, r, r, 0.86, 0, z, 15, k === 1 ? R.stone : t, (q) => q === drop);
  }
  // gable
  const y0 = py + spring + 3, w = hw + 5.2, H = 8.6, top = y0 + H;
  for (const s of [-1, 1]) {
    const cut = rng.chance(0.3) ? rng.r(0.45, 0.8) : 1;
    g.push();
    g.translate(pu + s * w, y0, 0);
    if (s > 0) { g.rotY(0); }
    const L = Math.hypot(w, H) * cut, a = Math.atan2(H, w);
    g.rotZ(s > 0 ? Math.PI - a : a);
    // the raking cornice, drawn as a stepped bar
    const f = s > 0 ? -1 : 1;
    g.box(0, Math.min(0, f * 0.9), 0, L, Math.max(0, f * 0.9), 1.1, t, MAT.SMOOTH);
    g.box(0, Math.min(f * 0.9, f * 1.4), 0, L, Math.max(f * 0.9, f * 1.4), 1.6, t, MAT.SMOOTH);
    g.pop();
    g.box(pu + s * w - 0.9, py + spring - 1, 0, pu + s * w + 0.9, y0 + 0.4, 1.7, t, MAT.MASONRY, 0.5, { skip: 'nz' });
    g.box(pu + s * w - 0.7, py, 0, pu + s * w + 0.7, py + spring - 1, 1.2, R.stone, MAT.MASONRY, 0.5, { skip: 'nz,ny' });
    if (rng.chance(0.7)) { g.box(pu + s * w - 0.55, y0 + 0.4, 0.2, pu + s * w + 0.55, y0 + 2, 1.3, t, MAT.SMOOTH); g.lathe(pu + s * w, 0.75, [[0.6, y0 + 2], [0.75, y0 + 2.3], [0.05, y0 + 5.2]], 6, t, MAT.SMOOTH); }
  }
  g.push(); g.translate(pu, y0 + H * 0.42, 0); g.rotX(Math.PI / 2);
  g.lathe(0, 0, [[1.5, 0], [1.5, 0.5], [1.1, 0.5], [1.0, 0.15], [0, 0.15]], 14, t, MAT.SMOOTH);
  g.pop();
  void top;
}
