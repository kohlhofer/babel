import { RNG } from './rng.js';

// Geometry builder: everything in a room is pushed into one of these and
// drawn in a single call. Units are metres. UVs are in metres too, so the
// masonry drawn by the shader keeps its true size on every surface.
export const MAT = {
  MASONRY: 0,
  SMOOTH: 1,
  BUILDING: 2,
  WOOD: 3,
  FOLIAGE: 4,
  ARCADE: 5,
  EMISSIVE: 6,
  ROOF: 7,
  WATER: 8,
  STEPS: 9,
  BARK: 10,
  CLOTH: 11,
};

const ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  const v = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map((p) => {
    const l = Math.hypot(p[0], p[1], p[2]);
    return [p[0] / l, p[1] / l, p[2] / l];
  });
  const f = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  return { v, f };
})();

export class Geo {
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
    this.m = [];
    this.i = [];
    this.loose = []; // index ranges of single stones
    this.nv = 0;
    this.M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    this.stack = [];
  }

  // ---- transform stack (rotations and translations only) ----
  push() {
    // the frame below keeps its own array: whoever holds it must not see ours change
    this.stack.push(this.M);
    this.M = this.M.slice();
    return this;
  }
  pop() {
    this.M = this.stack.pop();
    return this;
  }
  translate(x, y, z) {
    const M = this.M;
    M[3] += M[0] * x + M[1] * y + M[2] * z;
    M[7] += M[4] * x + M[5] * y + M[6] * z;
    M[11] += M[8] * x + M[9] * y + M[10] * z;
    return this;
  }
  _rot(b) {
    const M = this.M;
    for (let r = 0; r < 3; r++) {
      const a0 = M[r * 4], a1 = M[r * 4 + 1], a2 = M[r * 4 + 2];
      M[r * 4] = a0 * b[0] + a1 * b[3] + a2 * b[6];
      M[r * 4 + 1] = a0 * b[1] + a1 * b[4] + a2 * b[7];
      M[r * 4 + 2] = a0 * b[2] + a1 * b[5] + a2 * b[8];
    }
    return this;
  }
  rotY(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return this._rot([c, 0, s, 0, 1, 0, -s, 0, c]);
  }
  rotX(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return this._rot([1, 0, 0, 0, c, -s, 0, s, c]);
  }
  rotZ(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return this._rot([c, -s, 0, s, c, 0, 0, 0, 1]);
  }
  // transform a local point to room space (for placing lights, walkers)
  pt(x, y, z) {
    const M = this.M;
    return [
      M[0] * x + M[1] * y + M[2] * z + M[3],
      M[4] * x + M[5] * y + M[6] * z + M[7],
      M[8] * x + M[9] * y + M[10] * z + M[11],
    ];
  }
  dir(x, y, z) {
    const M = this.M;
    return [M[0] * x + M[1] * y + M[2] * z, M[4] * x + M[5] * y + M[6] * z, M[8] * x + M[9] * y + M[10] * z];
  }

  _v(x, y, z, nx, ny, nz, u, v, col, mat, aux) {
    const M = this.M;
    this.p.push(
      M[0] * x + M[1] * y + M[2] * z + M[3],
      M[4] * x + M[5] * y + M[6] * z + M[7],
      M[8] * x + M[9] * y + M[10] * z + M[11]
    );
    this.n.push(M[0] * nx + M[1] * ny + M[2] * nz, M[4] * nx + M[5] * ny + M[6] * nz, M[8] * nx + M[9] * ny + M[10] * nz);
    this.u.push(u, v);
    this.c.push(col[0], col[1], col[2]);
    this.m.push(mat, aux);
    return this.nv++;
  }

  // Counter-clockwise seen from the front. u runs along p0->p1.
  quad(p0, p1, p2, p3, col, mat = 0, aux = 0, uvs = null) {
    const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
    const e3x = p3[0] - p0[0], e3y = p3[1] - p0[1], e3z = p3[2] - p0[2];
    let nx = e1y * e3z - e1z * e3y, ny = e1z * e3x - e1x * e3z, nz = e1x * e3y - e1y * e3x;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    let a, b, c, d;
    if (uvs) {
      a = this._v(p0[0], p0[1], p0[2], nx, ny, nz, uvs[0], uvs[1], col, mat, aux);
      b = this._v(p1[0], p1[1], p1[2], nx, ny, nz, uvs[2], uvs[3], col, mat, aux);
      c = this._v(p2[0], p2[1], p2[2], nx, ny, nz, uvs[4], uvs[5], col, mat, aux);
      d = this._v(p3[0], p3[1], p3[2], nx, ny, nz, uvs[6], uvs[7], col, mat, aux);
    } else {
      const el = Math.hypot(e1x, e1y, e1z) || 1;
      const ux = e1x / el, uy = e1y / el, uz = e1z / el;
      const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
      const P = [p0, p1, p2, p3];
      const id = [];
      for (let k = 0; k < 4; k++) {
        const q = P[k];
        id.push(this._v(q[0], q[1], q[2], nx, ny, nz, q[0] * ux + q[1] * uy + q[2] * uz, q[0] * vx + q[1] * vy + q[2] * vz, col, mat, aux));
      }
      [a, b, c, d] = id;
    }
    this.i.push(a, b, c, a, c, d);
  }

  tri(p0, p1, p2, col, mat = 0, aux = 0) {
    const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
    const e3x = p2[0] - p0[0], e3y = p2[1] - p0[1], e3z = p2[2] - p0[2];
    let nx = e1y * e3z - e1z * e3y, ny = e1z * e3x - e1x * e3z, nz = e1x * e3y - e1y * e3x;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const el = Math.hypot(e1x, e1y, e1z) || 1;
    const ux = e1x / el, uy = e1y / el, uz = e1z / el;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    const id = [];
    for (const q of [p0, p1, p2]) {
      id.push(this._v(q[0], q[1], q[2], nx, ny, nz, q[0] * ux + q[1] * uy + q[2] * uz, q[0] * vx + q[1] * vy + q[2] * vz, col, mat, aux));
    }
    this.i.push(id[0], id[1], id[2]);
  }

  // opt.inward: faces point into the box (a room). opt.skip: 'px,ny,...'
  box(x0, y0, z0, x1, y1, z1, col, mat = 0, aux = 0, opt = null) {
    const inward = opt && opt.inward;
    const skip = (opt && opt.skip) || '';
    const top = (opt && opt.top) || col;
    const F = [
      ['px', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
      ['nx', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
      ['pz', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
      ['nz', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
      ['py', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]],
      ['ny', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
    ];
    for (const f of F) {
      if (skip.indexOf(f[0]) >= 0) continue;
      const cc = f[0] === 'py' ? top : col;
      if (inward) this.quad(f[2], f[1], f[4], f[3], cc, mat, aux);
      else this.quad(f[1], f[2], f[3], f[4], cc, mat, aux);
    }
  }

  // Vertical cylinder or cone frustum. opt: {caps, inward, a0, a1}
  cyl(cx, y0, cz, r0, r1, y1, seg, col, mat = 0, aux = 0, opt = null) {
    const a0 = opt && opt.a0 !== undefined ? opt.a0 : 0;
    const a1 = opt && opt.a1 !== undefined ? opt.a1 : Math.PI * 2;
    const inward = opt && opt.inward;
    const caps = !opt || opt.caps !== false;
    const ra = (r0 + r1) * 0.5;
    for (let k = 0; k < seg; k++) {
      const t0 = a0 + ((a1 - a0) * k) / seg, t1 = a0 + ((a1 - a0) * (k + 1)) / seg;
      const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
      const B0 = [cx + r0 * c0, y0, cz + r0 * s0], B1 = [cx + r0 * c1, y0, cz + r0 * s1];
      const T0 = [cx + r1 * c0, y1, cz + r1 * s0], T1 = [cx + r1 * c1, y1, cz + r1 * s1];
      const u0 = t0 * ra, u1 = t1 * ra;
      if (inward) this.quad(B0, B1, T1, T0, col, mat, aux, [u0, y0, u1, y0, u1, y1, u0, y1]);
      else this.quad(B1, B0, T0, T1, col, mat, aux, [u1, y0, u0, y0, u0, y1, u1, y1]);
      if (caps && !inward) {
        if (r1 > 0.001) this.tri([cx, y1, cz], T1, T0, col, mat, aux);
        if (r0 > 0.001) this.tri([cx, y0, cz], B0, B1, col, mat, aux);
      }
    }
  }

  // Gable roof over a rectangle. ridge runs along x when alongX.
  roof(x0, z0, x1, z1, y, h, col, alongX = true, mat = MAT.ROOF, aux = 0) {
    if (alongX) {
      const zm = (z0 + z1) / 2;
      this.quad([x0, y, z1], [x1, y, z1], [x1, y + h, zm], [x0, y + h, zm], col, mat, aux);
      this.quad([x1, y, z0], [x0, y, z0], [x0, y + h, zm], [x1, y + h, zm], col, mat, aux);
      this.tri([x1, y, z1], [x1, y, z0], [x1, y + h, zm], col, MAT.SMOOTH, 0);
      this.tri([x0, y, z0], [x0, y, z1], [x0, y + h, zm], col, MAT.SMOOTH, 0);
    } else {
      const xm = (x0 + x1) / 2;
      this.quad([x1, y, z1], [x1, y, z0], [xm, y + h, z0], [xm, y + h, z1], col, mat, aux);
      this.quad([x0, y, z0], [x0, y, z1], [xm, y + h, z1], [xm, y + h, z0], col, mat, aux);
      this.tri([x0, y, z1], [x1, y, z1], [xm, y + h, z1], col, MAT.SMOOTH, 0);
      this.tri([x1, y, z0], [x0, y, z0], [xm, y + h, z0], col, MAT.SMOOTH, 0);
    }
  }

  // Arch in the local XY plane spanning x in [xa,xb], springing at ys with
  // the given rise, filled solid up to yTop, between z0 and z1.
  arch(xa, xb, ys, rise, yTop, z0, z1, col, mat = 0, aux = 0, seg = 12, topFace = false) {
    const cx = (xa + xb) / 2, r = (xb - xa) / 2;
    for (let k = 0; k < seg; k++) {
      const t0 = (Math.PI * k) / seg, t1 = (Math.PI * (k + 1)) / seg;
      const A0 = [cx + r * Math.cos(t0), ys + rise * Math.sin(t0)];
      const A1 = [cx + r * Math.cos(t1), ys + rise * Math.sin(t1)];
      this.quad([A1[0], A1[1], z1], [A0[0], A0[1], z1], [A0[0], yTop, z1], [A1[0], yTop, z1], col, mat, aux,
        [A1[0], A1[1], A0[0], A0[1], A0[0], yTop, A1[0], yTop]);
      this.quad([A0[0], A0[1], z0], [A1[0], A1[1], z0], [A1[0], yTop, z0], [A0[0], yTop, z0], col, mat, aux,
        [A0[0], A0[1], A1[0], A1[1], A1[0], yTop, A0[0], yTop]);
      this.quad([A0[0], A0[1], z1], [A1[0], A1[1], z1], [A1[0], A1[1], z0], [A0[0], A0[1], z0], col, mat, aux);
    }
    if (topFace) this.quad([xa, yTop, z1], [xb, yTop, z1], [xb, yTop, z0], [xa, yTop, z0], col, mat, aux);
  }

  // Wall in the local XY plane at z=0, seen from +z, with a row of openings
  // cut through it. openings: [{a, b, sill, spring, arch}] non-overlapping in x.
  // depth: thickness of the reveal behind the wall. back: colour of a blind
  // panel closing the opening (a niche), or null for a real hole.
  wall(u0, u1, v0, v1, openings, depth, col, mat = 0, aux = 0, back = null, revealCol = null) {
    const ops = openings.slice().sort((p, q) => p.a - q.a);
    const rc = revealCol || col;
    let cur = u0;
    const Q = (xa, ya, xb, yb) => {
      if (xb - xa < 1e-4 || yb - ya < 1e-4) return;
      this.quad([xa, ya, 0], [xb, ya, 0], [xb, yb, 0], [xa, yb, 0], col, mat, aux);
    };
    for (const o of ops) {
      Q(cur, v0, o.a, v1);
      Q(o.a, v0, o.b, o.sill);
      const d = depth;
      if (o.arch) {
        const cx = (o.a + o.b) / 2, r = (o.b - o.a) / 2, seg = 10;
        for (let k = 0; k < seg; k++) {
          const t0 = (Math.PI * k) / seg, t1 = (Math.PI * (k + 1)) / seg;
          const A0 = [cx + r * Math.cos(t0), o.spring + r * Math.sin(t0)];
          const A1 = [cx + r * Math.cos(t1), o.spring + r * Math.sin(t1)];
          this.quad([A1[0], A1[1], 0], [A0[0], A0[1], 0], [A0[0], v1, 0], [A1[0], v1, 0], col, mat, aux,
            [A1[0], A1[1], A0[0], A0[1], A0[0], v1, A1[0], v1]);
          if (d > 0) this.quad([A0[0], A0[1], 0], [A1[0], A1[1], 0], [A1[0], A1[1], -d], [A0[0], A0[1], -d], rc, mat, aux);
        }
      } else {
        Q(o.a, o.spring, o.b, v1);
        if (d > 0) this.quad([o.a, o.spring, -d], [o.b, o.spring, -d], [o.b, o.spring, 0], [o.a, o.spring, 0], rc, mat, aux);
      }
      if (d > 0) {
        this.quad([o.a, o.sill, 0], [o.a, o.sill, -d], [o.a, o.spring, -d], [o.a, o.spring, 0], rc, mat, aux);
        this.quad([o.b, o.sill, -d], [o.b, o.sill, 0], [o.b, o.spring, 0], [o.b, o.spring, -d], rc, mat, aux);
        this.quad([o.a, o.sill, 0], [o.b, o.sill, 0], [o.b, o.sill, -d], [o.a, o.sill, -d], rc, mat, aux);
      }
      if (back) {
        const top = o.arch ? o.spring + (o.b - o.a) / 2 : o.spring;
        this.quad([o.a, o.sill, -d], [o.b, o.sill, -d], [o.b, top, -d], [o.a, top, -d], back, MAT.SMOOTH, 0);
      }
      cur = o.b;
    }
    Q(cur, v0, u1, v1);
  }

  // Extrude a profile (points [px,py], counter-clockwise when looking along
  // the direction of travel) along a polyline. Faces point inward (a tunnel)
  // unless outward is set.
  sweep(profile, pts, col, mat = 0, aux = 0, outward = false, gone = null) {
    const n = pts.length;
    const rights = [];
    for (let k = 0; k < n; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)];
      const segR = (p, q) => {
        const dx = q[0] - p[0], dz = q[2] - p[2];
        const l = Math.hypot(dx, dz) || 1;
        return [-dz / l, dx / l];
      };
      let r;
      if (k === 0) r = segR(pts[0], pts[1]);
      else if (k === n - 1) r = segR(pts[n - 2], pts[n - 1]);
      else {
        const r0 = segR(pts[k - 1], pts[k]), r1 = segR(pts[k], pts[k + 1]);
        let mx = r0[0] + r1[0], mz = r0[1] + r1[1];
        const ml = Math.hypot(mx, mz) || 1;
        mx /= ml; mz /= ml;
        const cs = Math.max(0.3, mx * r0[0] + mz * r0[1]);
        r = [mx / cs, mz / cs];
      }
      rights.push(r);
      void a; void b;
    }
    const plen = [0];
    for (let j = 1; j < profile.length; j++) {
      plen.push(plen[j - 1] + Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]));
    }
    let s = 0;
    const P = (k, j) => [pts[k][0] + rights[k][0] * profile[j][0], pts[k][1] + profile[j][1], pts[k][2] + rights[k][1] * profile[j][0]];
    for (let k = 0; k < n - 1; k++) {
      const sl = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1], pts[k + 1][2] - pts[k][2]);
      for (let j = 0; j < profile.length - 1; j++) {
        if (gone && gone(j, s + sl / 2)) continue;
        const A0 = P(k, j), B0 = P(k, j + 1), A1 = P(k + 1, j), B1 = P(k + 1, j + 1);
        if (outward) this.quad(A0, A1, B1, B0, col, mat, aux, [s, plen[j], s + sl, plen[j], s + sl, plen[j + 1], s, plen[j + 1]]);
        else this.quad(A1, A0, B0, B1, col, mat, aux, [s + sl, plen[j], s, plen[j], s, plen[j + 1], s + sl, plen[j + 1]]);
      }
      s += sl;
    }
  }

  // Lumpy low-poly blob (tree crowns, boulders).
  // Foliage goes to crown() instead.
  blob(cx, cy, cz, rx, ry, rz, col, mat, aux, rng, detail = 1) {
    if (mat === MAT.FOLIAGE) { for (let k = detail > 0 ? 42 : 12; k > 0; k--) rng.f(); this.crown(cx, cy, cz, rx, ry, rz, col); return; }
    let V = ICO.v.map((p) => p.slice());
    let F = ICO.f;
    if (detail > 0) {
      const nf = [];
      const mid = new Map();
      const M = (a, b) => {
        const key = a < b ? a * 1000 + b : b * 1000 + a;
        if (mid.has(key)) return mid.get(key);
        const p = [V[a][0] + V[b][0], V[a][1] + V[b][1], V[a][2] + V[b][2]];
        const l = Math.hypot(p[0], p[1], p[2]);
        V.push([p[0] / l, p[1] / l, p[2] / l]);
        mid.set(key, V.length - 1);
        return V.length - 1;
      };
      for (const f of F) {
        const a = M(f[0], f[1]), b = M(f[1], f[2]), c = M(f[2], f[0]);
        nf.push([f[0], a, c], [f[1], b, a], [f[2], c, b], [a, b, c]);
      }
      F = nf;
    }
    const W = V.map((p) => {
      const k = 0.78 + rng.f() * 0.44;
      return [cx + p[0] * rx * k, cy + p[1] * ry * k, cz + p[2] * rz * k];
    });
    for (const f of F) {
      const sh = 0.85 + rng.f() * 0.3;
      this.tri(W[f[0]], W[f[1]], W[f[2]], [col[0] * sh, col[1] * sh, col[2] * sh], mat, aux);
    }
  }

  // ---- what grew, or hangs ----
  // One leaf: a pointed lozenge at p, facing f, lying along a (both unit), lit as n.
  leaf(p, f, a, len, wid, n, col, aux, sway) {
    const s = [a[1] * f[2] - a[2] * f[1], a[2] * f[0] - a[0] * f[2], a[0] * f[1] - a[1] * f[0]], w = wid / 2;
    const at = (t, k, c) => this._v(p[0] + a[0] * len * t + s[0] * k, p[1] + a[1] * len * t + s[1] * k, p[2] + a[2] * len * t + s[2] * k, n[0], n[1], n[2], sway, t, c, MAT.FOLIAGE, aux);
    const dark = [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8];
    const A = at(0, 0, dark), B = at(0.42, w, col), C = at(1, 0, col), D = at(0.42, -w, col);
    this.i.push(A, B, C, A, C, D);
  }

  // A mass of leaves: several swellings round a dark heart, each leaf lit as part
  // of the swelling it grows on, so that light falls on the crown and not on leaves.
  crown(cx, cy, cz, rx, ry, rz, col) {
    const rng = new RNG(Math.abs(Math.round(cx * 911 + cy * 3571 + cz * 7919)) + 1), R = Math.max(rx, rz), tall = ry > R * 1.2;
    const dir = () => { const y = rng.r(-1, 1), a = rng.r(0, 6.2832), q = Math.sqrt(1 - y * y); return [q * Math.cos(a), y, q * Math.sin(a)]; };
    const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const lumps = Array.from({ length: 7 }, (_, k) => { const d = dir(); if (k < 5) d[1] = Math.abs(d[1]) * 0.9; return unit(d); });
    const swell = (d) => { let m = -1, b = lumps[0]; for (const l of lumps) { const q = l[0] * d[0] + l[1] * d[1] + l[2] * d[2]; if (q > m) { m = q; b = l; } } return [0.78 + 0.3 * Math.max(0, (m - 0.55) / 0.45), b]; };
    const heart = [col[0] * 0.5, col[1] * 0.55, col[2] * 0.6], ids = [];
    const V = ICO.v.map((p) => p.slice()), F = [], mid = new Map();
    const M = (a, b) => { const key = a < b ? a * 99 + b : b * 99 + a; if (!mid.has(key)) { mid.set(key, V.length); V.push(unit([V[a][0] + V[b][0], V[a][1] + V[b][1], V[a][2] + V[b][2]])); } return mid.get(key); };
    for (const [p, q, r] of ICO.f) { const a = M(p, q), b = M(q, r), c = M(r, p); F.push([p, a, c], [q, b, a], [r, c, b], [a, b, c]); }
    for (const d of V) { const k = swell(d)[0] * 0.86; ids.push(this._v(cx + d[0] * rx * k, cy + d[1] * ry * k, cz + d[2] * rz * k, d[0], d[1], d[2], 0.8, 0, heart, MAT.FOLIAGE, 1)); }
    for (const f of F) this.i.push(ids[f[0]], ids[f[1]], ids[f[2]]);
    const n = R < 0.8 ? 110 : R < 1.5 ? 210 : R < 2.6 ? 300 : 420, size = Math.sqrt(R * (tall ? Math.min(ry, R * 2) : R)) * (n > 400 ? 0.22 : n > 250 ? 0.27 : n > 150 ? 0.32 : 0.4);
    for (let k = 0; k < n; k++) {
      const d = dir(), [s, b] = swell(d), q = s * rng.r(0.84, 1.04);
      const N = unit([d[0] * 0.7 + b[0] * 0.6 + rng.r(-0.18, 0.18), d[1] * 0.7 + b[1] * 0.6 + rng.r(-0.1, 0.25), d[2] * 0.7 + b[2] * 0.6 + rng.r(-0.18, 0.18)]);
      const f = unit([d[0] + rng.r(-0.6, 0.6), d[1] + rng.r(-0.4, 0.7), d[2] + rng.r(-0.6, 0.6)]);
      // they hang a little, or on a cypress point up
      let a = [rng.r(-0.8, 0.8) + d[0] * 0.5, tall ? 1.3 : rng.r(-1, 0.4), rng.r(-0.8, 0.8) + d[2] * 0.5];
      const o = a[0] * f[0] + a[1] * f[1] + a[2] * f[2];
      a = unit([a[0] - f[0] * o, a[1] - f[1] * o, a[2] - f[2] * o]);
      const len = size * rng.r(0.7, 1.25), t = rng.r(0.82, 1.16) * (0.86 + 0.2 * d[1]);
      this.leaf([cx + d[0] * rx * q - a[0] * len * 0.4, cy + d[1] * ry * q - a[1] * len * 0.4, cz + d[2] * rz * q - a[2] * len * 0.4], f, a, len, len * 0.52, N, [col[0] * t * 1.04, col[1] * t, col[2] * t * 0.94], 1, 1);
    }
  }

  // A round branch or trunk through the points, as thick as radii says at each.
  limb(pts, radii, col, seg = 7) {
    let u = null, s = 0, was = null;
    for (let k = 0; k < pts.length; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dl = Math.hypot(d[0], d[1], d[2]) || 1;
      for (let q = 0; q < 3; q++) d[q] /= dl;
      if (!u) u = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [d[2], 0, -d[0]];
      const o = u[0] * d[0] + u[1] * d[1] + u[2] * d[2];
      u = [u[0] - d[0] * o, u[1] - d[1] * o, u[2] - d[2] * o];
      const ul = Math.hypot(u[0], u[1], u[2]) || 1;
      u = [u[0] / ul, u[1] / ul, u[2] / ul];
      const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
      if (k) s += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]);
      const ring = [];
      for (let q = 0; q <= seg; q++) {
        const t = (q / seg) * 6.283185, c = Math.cos(t), e = Math.sin(t), n = [u[0] * c + v[0] * e, u[1] * c + v[1] * e, u[2] * c + v[2] * e], r = radii[k];
        ring.push(this._v(pts[k][0] + n[0] * r, pts[k][1] + n[1] * r, pts[k][2] + n[2] * r, n[0], n[1], n[2], (q / seg) * 6.2832 * radii[0], s, col, MAT.BARK, 0));
      }
      if (was) for (let q = 0; q < seg; q++) this.i.push(was[q], was[q + 1], ring[q], was[q + 1], ring[q + 1], ring[q]);
      was = ring;
    }
  }

  // Cloth: P(s, t) gives the point s across and t down, both 0..1. Seen from both
  // sides and shaded smoothly. A fourth value, -1..1, says how far out the fold stands:
  // indoors there is little light from the side to show it. tint(s, t) -> colour.
  cloth(P, nu, nv, wide, tint) {
    const G = [], N = [], at = (i, j) => G[j * (nu + 1) + i];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) G.push(P(i / nu, j / nv));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = at(Math.max(0, i - 1), j), b = at(Math.min(nu, i + 1), j), c = at(i, Math.max(0, j - 1)), d = at(i, Math.min(nv, j + 1));
      const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], p = d[0] - c[0], q = d[1] - c[1], r = d[2] - c[2];
      const n = [y * r - z * q, z * p - x * r, x * q - y * p], l = Math.hypot(n[0], n[1], n[2]) || 1;
      N.push([n[0] / l, n[1] / l, n[2] / l]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const col = tint((i + 0.5) / nu, (j + 0.5) / nv);
      for (const s of [1, -1]) {
        const [a, b, c, d] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => { const p = at(x, y), n = N[y * (nu + 1) + x], k = 1 - s * 0.34 * p[3]; return this._v(p[0], p[1], p[2], n[0] * s, n[1] * s, n[2] * s, (x / nu) * wide, y / nv, [col[0] * k, col[1] * k, col[2] * k], MAT.CLOTH, 0); });
        if (s > 0) this.i.push(a, b, c, a, c, d); else this.i.push(a, c, b, a, d, c);
      }
    }
  }

  // A square timber, bar or branch between two points, tapering from half-width
  // t0 to t1. The grain runs along it.
  beam(a, b, t0, col, mat = MAT.WOOD, t1 = t0, caps = false) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
    if (len < 1e-3) return;
    const d = [dx / len, dy / len, dz / len];
    let u = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [d[2], 0, -d[0]];
    const k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2];
    u = [u[0] - k * d[0], u[1] - k * d[1], u[2] - k * d[2]];
    const ul = Math.hypot(u[0], u[1], u[2]);
    u = [u[0] / ul, u[1] / ul, u[2] / ul];
    const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    const P = (o, t, c) => [o[0] + (u[0] * c[0] + v[0] * c[1]) * t, o[1] + (u[1] * c[0] + v[1] * c[1]) * t, o[2] + (u[2] * c[0] + v[2] * c[1]) * t];
    for (let i = 0; i < 4; i++) {
      const c0 = C[i], c1 = C[(i + 1) % 4], w = i * 0.11;
      this.quad(P(a, t0, c0), P(a, t0, c1), P(b, t1, c1), P(b, t1, c0), col, mat, 0, [0, w, 0, w + 0.1, len, w + 0.1, len, w]);
    }
    if (caps) {
      this.quad(P(b, t1, C[0]), P(b, t1, C[1]), P(b, t1, C[2]), P(b, t1, C[3]), col, mat);
      this.quad(P(a, t0, C[3]), P(a, t0, C[2]), P(a, t0, C[1]), P(a, t0, C[0]), col, mat);
    }
  }

  // A broken block: a box whose corners have been knocked about.
  chunk(x, y, z, sx, sy, sz, col, rng, mat = MAT.SMOOTH, aux = 0, rough = 0.3) {
    const from = this.i.length;
    this.push();
    this.translate(x, y, z);
    this.rotY(rng.r(0, 6.28));
    this.rotX(rng.r(-0.5, 0.5));
    this.rotZ(rng.r(-0.5, 0.5));
    const V = [];
    for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) for (const c of [-0.5, 0.5]) {
      V.push([a * sx * (1 - rng.f() * rough), b * sy * (1 - rng.f() * rough), c * sz * (1 - rng.f() * rough)]);
    }
    for (const f of [[5, 4, 6, 7], [0, 1, 3, 2], [1, 5, 7, 3], [4, 0, 2, 6], [3, 7, 6, 2], [0, 4, 5, 1]]) this.quad(V[f[0]], V[f[1]], V[f[2]], V[f[3]], col, mat, aux);
    this.pop();
    this.loose.push([from, this.i.length]); // a stone nobody would miss, see walk.js
  }

  // Turned stone: profile [[radius, y], ...] from the bottom up. flute cuts
  // every second facet edge inward by that fraction of the radius.
  lathe(cx, cz, prof, seg, col, mat = 0, aux = 0, flute = 0) {
    for (let j = 0; j < prof.length - 1; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], ra = Math.max(r0, r1);
      for (let k = 0; k < seg; k++) {
        const t0 = (k / seg) * Math.PI * 2, t1 = ((k + 1) / seg) * Math.PI * 2;
        const f0 = k % 2 ? 1 - flute : 1, f1 = (k + 1) % 2 ? 1 - flute : 1;
        const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        this.quad([cx + r0 * f1 * c1, y0, cz + r0 * f1 * s1], [cx + r0 * f0 * c0, y0, cz + r0 * f0 * s0], [cx + r1 * f0 * c0, y1, cz + r1 * f0 * s0], [cx + r1 * f1 * c1, y1, cz + r1 * f1 * s1],
          col, mat, aux, [t1 * ra, y0, t0 * ra, y0, t0 * ra, y1, t1 * ra, y1]);
      }
    }
  }

  // Reflect everything added since vertex `from` across the plane y=level,
  // darkened: still water without a water shader.
  mirrorY(level, fromV, fromI, tint) {
    const nv = this.nv, ni = this.i.length;
    for (let v = fromV; v < nv; v++) {
      this.p.push(this.p[v * 3], 2 * level - this.p[v * 3 + 1], this.p[v * 3 + 2]);
      this.n.push(this.n[v * 3], -this.n[v * 3 + 1], this.n[v * 3 + 2]);
      this.u.push(this.u[v * 2], this.u[v * 2 + 1]);
      this.c.push(this.c[v * 3] * tint[0], this.c[v * 3 + 1] * tint[1], this.c[v * 3 + 2] * tint[2]);
      this.m.push(this.m[v * 2], this.m[v * 2 + 1]);
      this.nv++;
    }
    const off = nv - fromV;
    for (let k = fromI; k < ni; k += 3) this.i.push(this.i[k] + off, this.i[k + 2] + off, this.i[k + 1] + off);
  }

  // Cut into compact pieces, each a stretch of the room small enough to bring in
  // within a frame and to leave undrawn when it is out of view.
  pack(max = 20000) {
    const { p, n, u, c, m, i: I } = this, nt = I.length / 3;
    const C = new Float32Array(nt * 3), order = new Uint32Array(nt), out = [];
    for (let t = 0; t < nt; t++) {
      order[t] = t;
      for (let k = 0; k < 3; k++) C[t * 3 + k] = (p[I[t * 3] * 3 + k] + p[I[t * 3 + 1] * 3 + k] + p[I[t * 3 + 2] * 3 + k]) / 3;
    }
    const slot = new Int32Array(this.nv).fill(-1);
    const byte = (v) => Math.max(-127, Math.min(127, Math.round(v * 127)));
    const emit = (a, b) => {
      const idx = new Uint16Array((b - a) * 3), used = [];
      for (let q = a; q < b; q++) for (let k = 0; k < 3; k++) {
        const v = I[order[q] * 3 + k];
        if (slot[v] < 0) { slot[v] = used.length; used.push(v); }
        idx[(q - a) * 3 + k] = slot[v];
      }
      const N = used.length, o = { p: new Float32Array(N * 3), n: new Int8Array(N * 4), u: new Float32Array(N * 2), c: new Uint8Array(N * 4), m: new Float32Array(N * 2), i: idx, s: null };
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let q = 0; q < N; q++) {
        const v = used[q];
        slot[v] = -1;
        for (let k = 0; k < 3; k++) {
          const w = p[v * 3 + k];
          o.p[q * 3 + k] = w;
          if (w < lo[k]) lo[k] = w;
          if (w > hi[k]) hi[k] = w;
          o.n[q * 4 + k] = byte(n[v * 3 + k]);
          o.c[q * 4 + k] = Math.max(0, Math.min(255, Math.round(c[v * 3 + k] * 255)));
        }
        o.u[q * 2] = u[v * 2]; o.u[q * 2 + 1] = u[v * 2 + 1];
        o.m[q * 2] = m[v * 2]; o.m[q * 2 + 1] = m[v * 2 + 1];
      }
      o.s = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 0.5];
      out.push(o);
    };
    const split = (a, b) => {
      if (b - a <= max) { if (b > a) emit(a, b); return; }
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let q = a; q < b; q++) for (let k = 0; k < 3; k++) { const w = C[order[q] * 3 + k]; if (w < lo[k]) lo[k] = w; if (w > hi[k]) hi[k] = w; }
      const e = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], ax = e[0] > e[1] && e[0] > e[2] ? 0 : e[1] > e[2] ? 1 : 2;
      // a mean, so that a few far-off faces do not make a cut that parts nothing
      let sum = 0;
      for (let q = a; q < b; q++) sum += C[order[q] * 3 + ax];
      const mid = sum / (b - a);
      let x = a, y = b - 1;
      while (x <= y) { if (C[order[x] * 3 + ax] < mid) x++; else { const h = order[x]; order[x] = order[y]; order[y--] = h; } }
      if (x === a || x === b) x = (a + b) >> 1;
      split(a, x); split(x, b);
    };
    split(0, nt);
    this.p = this.n = this.u = this.c = this.m = this.i = null;
    return out;
  }
}
