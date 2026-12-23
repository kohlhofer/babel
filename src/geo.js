// Geometry builder: everything in a room is pushed into one of these and
// drawn in a single call. Units are metres. UVs are in metres too, so the
// masonry drawn by the shader keeps its true size on every surface.
import * as THREE from 'three';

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
    this.nv = 0;
    this.M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    this.stack = [];
  }

  // ---- transform stack (rotations and translations only) ----
  push() {
    this.stack.push(this.M.slice());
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
  sweep(profile, pts, col, mat = 0, aux = 0, outward = false) {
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
        const A0 = P(k, j), B0 = P(k, j + 1), A1 = P(k + 1, j), B1 = P(k + 1, j + 1);
        if (outward) this.quad(A0, A1, B1, B0, col, mat, aux, [s, plen[j], s + sl, plen[j], s + sl, plen[j + 1], s, plen[j + 1]]);
        else this.quad(A1, A0, B0, B1, col, mat, aux, [s + sl, plen[j], s, plen[j], s, plen[j + 1], s + sl, plen[j + 1]]);
      }
      s += sl;
    }
  }

  // Lumpy low-poly blob (tree crowns, boulders).
  blob(cx, cy, cz, rx, ry, rz, col, mat, aux, rng, detail = 1) {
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

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(this.m), 2));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.i), 1));
    this.p = this.n = this.u = this.c = this.m = this.i = null;
    return g;
  }
}
