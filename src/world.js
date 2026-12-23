// The tower as an endless chain of rooms strung along one path. Rooms are
// generated a little ahead of the traveller and forgotten behind them.
import * as THREE from 'three';
import { Geo } from './geo.js';
import { RNG, clamp, lerp } from './rng.js';
import { NPL, NSP, lightUniforms, stoneMaterial, peopleMaterial, birdMaterial, glowMaterial, beamMaterial } from './materials.js';
import { chooseRoom } from './rooms/index.js';

// ---- shared instanced base shapes
function boxVerts(list) {
  const pos = [], nrm = [], part = [];
  const F = [
    [[1, 0, 0], [1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
    [[-1, 0, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    [[0, 0, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    [[0, 0, -1], [1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
    [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
    [[0, -1, 0], [0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  ];
  for (const b of list) {
    const [x0, y0, z0, x1, y1, z1, pt] = b;
    for (const f of F) {
      const n = f[0];
      const q = [f[1], f[2], f[3], f[4]].map((c) => [lerp(x0, x1, c[0]), lerp(y0, y1, c[1]), lerp(z0, z1, c[2])]);
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(q[k][0], q[k][1], q[k][2]);
        nrm.push(n[0], n[1], n[2]);
        part.push(pt);
      }
    }
  }
  return { pos, nrm, part };
}
const FIGURE = boxVerts([
  [-0.2, 0, -0.1, -0.03, 0.85, 0.1, 0],
  [0.03, 0, -0.1, 0.2, 0.85, 0.1, 0],
  [-0.25, 0.8, -0.14, 0.25, 1.48, 0.14, 0],
  [-0.11, 1.5, -0.11, 0.11, 1.75, 0.11, 0],
  [0.3, 0.75, -0.3, 0.44, 0.92, -0.16, 1],
]);
const BIRD = {
  pos: [-0.9, 0, 0, 0, 0, 0.3, 0, 0, -0.3, 0.9, 0, 0, 0, 0, -0.3, 0, 0, 0.3],
};

export class Room {
  constructor(serial, origin, rng, def) {
    this.serial = serial;
    this.origin = origin; // absolute, doubles
    this.ex = origin.x; // the skin of the tower is at local x = -ex
    this.rng = rng;
    this.def = def;
    this.name = def.name;
    this.g = new Geo();
    this.water = null;
    this.ways = [];
    this.lights = [];
    this.spots = [];
    this.glows = [];
    this.walkers = [];
    this.birds = [];
    this.beamP = [];
    this.beamN = [];
    this.beamC = [];
    this.beamI = [];
    this.fog = [0.5, 0.47, 0.42, 0.0009];
    this.ambS = [0.35, 0.33, 0.3];
    this.ambG = [0.12, 0.11, 0.1];
    this.keyDir = [0.3, 0.9, 0.2];
    this.keyCol = [0, 0, 0];
    this.fogUp = [1, 1, 1];
    this.fogDn = [1, 1, 1];
    this.exit = null;
    this.sky = null;
    this.speed = 14;
    this.group = null;
  }

  get skinX() {
    return -this.ex;
  }

  // Camera waypoint (eye position, local). Long legs are subdivided so the
  // spline stays where it was told to go.
  way(x, y, z, o = {}) {
    const step = o.step || 26;
    const node = { p: [x, y, z], speed: o.speed || this.speed, yaw: o.yaw || 0, pitch: o.pitch || 0, wander: o.wander === undefined ? 1 : o.wander };
    const last = this.ways[this.ways.length - 1];
    if (last) {
      const d = Math.hypot(x - last.p[0], y - last.p[1], z - last.p[2]);
      const n = Math.floor(d / step);
      for (let k = 1; k <= n; k++) {
        const t = k / (n + 1);
        this.ways.push({
          p: [lerp(last.p[0], x, t), lerp(last.p[1], y, t), lerp(last.p[2], z, t)],
          speed: lerp(last.speed, node.speed, t),
          yaw: lerp(last.yaw, node.yaw, t),
          pitch: lerp(last.pitch, node.pitch, t),
          wander: lerp(last.wander, node.wander, t),
        });
      }
    }
    this.ways.push(node);
  }

  // true if a sphere at p with radius r stays out of the traveller's way
  clear(x, y, z, r) {
    const W = this.ways;
    for (let k = 0; k < W.length - 1; k++) {
      const a = W[k].p, b = W[k + 1].p;
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
      const l2 = dx * dx + dy * dy + dz * dz || 1;
      let t = ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l2;
      t = clamp(t, 0, 1);
      const ex = a[0] + dx * t - x, ey = a[1] + dy * t - y, ez = a[2] + dz * t - z;
      if (ex * ex + ey * ey + ez * ez < r * r) return false;
    }
    return true;
  }
  // an axis-aligned box stays out of the way (with margin)
  clearBox(x0, y0, z0, x1, y1, z1, margin = 8) {
    const W = this.ways;
    const inside = (x, y, z) => x > x0 - margin && x < x1 + margin && y > y0 - margin && y < y1 + margin && z > z0 - margin && z < z1 + margin;
    for (let k = 0; k < W.length; k++) {
      const p = W[k].p;
      if (inside(p[0], p[1], p[2])) return false;
      if (k < W.length - 1) {
        const q = W[k + 1].p, d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), n = Math.ceil(d / 3);
        for (let i = 1; i < n; i++) {
          const t = i / n;
          if (inside(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t)) return false;
        }
      }
    }
    return true;
  }
  // a vertical cylinder (radius r, from yLo to yHi) stays out of the way
  clearXZ(x, z, r, yLo, yHi, margin = 5) {
    return this.clearBox(x - r, yLo, z - r, x + r, yHi, z + r, margin);
  }

  light(x, y, z, col, radius, reach) {
    this.lights.push({ p: [x, y, z], c: col, r: radius, reach: reach || radius * 3 + 160 });
  }
  // cone of light: apex, unit direction, radius at apex, spread (tan), colour
  spot(apex, dir, r0, tan, col) {
    if (this.spots.length < NSP) this.spots.push({ a: apex, d: dir, r0, tan, c: col });
  }
  glow(x, y, z, size, col) {
    this.glows.push(x, y, z, col[0], col[1], col[2], size);
  }
  // people pacing between a and b
  walk(a, b, o = {}) {
    const rng = this.rng;
    this.walkers.push(
      a[0], a[1], a[2], b[0], b[1], b[2],
      ...(o.up || [0, 1, 0]),
      rng.f(), o.speed !== undefined ? o.speed : rng.r(0.7, 1.5), o.scale || rng.r(0.92, 1.08), rng.f()
    );
  }
  crowd(a, b, n, spread = 1.5, o = {}) {
    const rng = this.rng;
    for (let k = 0; k < n; k++) {
      const s = rng.r(-spread, spread);
      const dx = b[0] - a[0], dz = b[2] - a[2];
      const l = Math.hypot(dx, dz) || 1;
      const ox = (-dz / l) * s, oz = (dx / l) * s;
      const t0 = rng.r(0, 0.4), t1 = rng.r(0.6, 1);
      this.walk(
        [lerp(a[0], b[0], t0) + ox, lerp(a[1], b[1], t0), lerp(a[2], b[2], t0) + oz],
        [lerp(a[0], b[0], t1) + ox, lerp(a[1], b[1], t1), lerp(a[2], b[2], t1) + oz],
        o
      );
    }
  }
  flock(x, y, z, radius, n) {
    const rng = this.rng;
    for (let k = 0; k < n; k++) {
      this.birds.push(x + rng.r(-8, 8), y + rng.r(-10, 10), z + rng.r(-8, 8), radius * rng.r(0.5, 1.2), rng.r(0, 6.28), rng.sign() * rng.r(0.12, 0.3) * (40 / Math.max(radius, 20)), rng.r(0, 6.28), rng.r(3, 14));
    }
  }
  // visible shaft of light, a frustum from apex along dir
  beam(apex, dir, r0, r1, len, col, strength = 0.5) {
    const d = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
    const t = new THREE.Vector3(1, 0, 0);
    if (Math.abs(d.x) > 0.9) t.set(0, 0, 1);
    const u = new THREE.Vector3().crossVectors(d, t).normalize();
    const v = new THREE.Vector3().crossVectors(d, u);
    const seg = 18, base = this.beamP.length / 3;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const nx = u.x * c + v.x * s, ny = u.y * c + v.y * s, nz = u.z * c + v.z * s;
      this.beamP.push(apex[0] + nx * r0, apex[1] + ny * r0, apex[2] + nz * r0);
      this.beamP.push(apex[0] + d.x * len + nx * r1, apex[1] + d.y * len + ny * r1, apex[2] + d.z * len + nz * r1);
      this.beamN.push(nx, ny, nz, nx, ny, nz);
      this.beamC.push(col[0], col[1], col[2], strength, col[0], col[1], col[2], 0);
    }
    for (let k = 0; k < seg; k++) {
      const a = base + k * 2;
      this.beamI.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  finalize(shared) {
    const group = new THREE.Group();
    const U = (this.uniforms = lightUniforms(shared));
    U.uFog.value.set(this.fog[0], this.fog[1], this.fog[2], this.fog[3]);
    U.uAmbS.value.fromArray(this.ambS);
    U.uAmbG.value.fromArray(this.ambG);
    U.uKeyDir.value.fromArray(this.keyDir).normalize();
    U.uKeyCol.value.fromArray(this.keyCol);
    U.uSeed.value = this.dead ? -this.rng.r(1, 100) : this.rng.r(0, 100); // negative: no lit windows
    U.uFogUp.value.fromArray(this.fogUp);
    U.uFogDn.value.fromArray(this.fogDn);
    if (this.sea) { U.uSea.value.set(this.sea, 1); U.uSeaCol.value.fromArray(this.seaCol); }
    this.spots.forEach((s, k) => {
      U.uSpA.value[k].set(s.a[0], s.a[1], s.a[2], s.r0);
      const l = Math.hypot(s.d[0], s.d[1], s.d[2]);
      U.uSpD.value[k].set(s.d[0] / l, s.d[1] / l, s.d[2] / l, s.tan);
      U.uSpC.value[k].fromArray(s.c);
    });
    this.disposables = [];
    const add = (obj) => {
      obj.frustumCulled = false;
      group.add(obj);
      this.disposables.push(obj.geometry, obj.material);
    };

    this.tris = this.g.i.length / 3;
    add(new THREE.Mesh(this.g.build(), stoneMaterial(U)));
    this.g = null;
    if (this.water) {
      const wm = new THREE.Mesh(this.water.build(), stoneMaterial(U, true));
      wm.renderOrder = 5;
      add(wm);
      this.water = null;
    }

    if (this.glows.length) {
      const n = this.glows.length / 7;
      const pos = new Float32Array(n * 3), col = new Float32Array(n * 4);
      for (let k = 0; k < n; k++) {
        pos.set(this.glows.slice(k * 7, k * 7 + 3), k * 3);
        col.set(this.glows.slice(k * 7 + 3, k * 7 + 7), k * 4);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 4));
      const pts = new THREE.Points(g, glowMaterial(U, shared));
      pts.renderOrder = 10;
      add(pts);
    }
    if (this.walkers.length) {
      const n = this.walkers.length / 13;
      const w = new Float32Array(this.walkers);
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(FIGURE.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(FIGURE.nrm, 3));
      g.setAttribute('aPart', new THREE.Float32BufferAttribute(FIGURE.part, 1));
      const ib = new THREE.InstancedInterleavedBuffer(w, 13);
      g.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 3, 0));
      g.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 3, 3));
      g.setAttribute('iUp', new THREE.InterleavedBufferAttribute(ib, 3, 6));
      g.setAttribute('iPar', new THREE.InterleavedBufferAttribute(ib, 4, 9));
      g.instanceCount = n;
      add(new THREE.Mesh(g, peopleMaterial(U)));
    }
    if (this.birds.length) {
      const n = this.birds.length / 8;
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(BIRD.pos, 3));
      const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(this.birds), 8);
      g.setAttribute('iC', new THREE.InterleavedBufferAttribute(ib, 4, 0));
      g.setAttribute('iPar', new THREE.InterleavedBufferAttribute(ib, 4, 4));
      g.instanceCount = n;
      add(new THREE.Mesh(g, birdMaterial({ uCam: U.uCam, uFog: U.uFog, uTime: shared.uTime })));
    }
    if (this.beamP.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.beamP, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.beamN, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.beamC, 4));
      g.setIndex(this.beamI);
      const m = new THREE.Mesh(g, beamMaterial(U));
      m.renderOrder = 9;
      add(m);
    }
    this.glows = this.walkers = this.birds = this.beamP = this.beamN = this.beamC = this.beamI = null;
    this.group = group;
    this._sel = [];
  }

  // per frame: place relative to the camera, pick the lights that matter
  frame(cam) {
    const o = this.origin;
    this.group.position.set(o.x - cam.x, o.y - cam.y, o.z - cam.z);
    const U = this.uniforms;
    const lx = cam.x - o.x, ly = cam.y - o.y, lz = cam.z - o.z;
    U.uCam.value.set(lx, ly, lz);
    const L = this.lights;
    if (L.length) {
      for (const l of L) {
        const d = Math.hypot(l.p[0] - lx, l.p[1] - ly, l.p[2] - lz);
        const q = d / l.reach;
        l.w = q >= 1 ? 0 : q < 0.6 ? 1 : 1 - (q - 0.6) / 0.4;
        l.w *= l.w * (3 - 2 * l.w);
      }
      let sel = L;
      if (L.length > NPL) {
        sel = this._sel;
        sel.length = 0;
        for (const l of L) if (l.w > 0) sel.push(l);
        if (sel.length > NPL) {
          sel.sort((a, b) => b.w * b.r - a.w * a.r);
          sel.length = NPL;
        }
      }
      for (let k = 0; k < NPL; k++) {
        const l = sel[k];
        if (l && l.w > 0) {
          U.uPL.value[k].set(l.p[0], l.p[1], l.p[2], l.r);
          U.uPLc.value[k].set(l.c[0] * l.w, l.c[1] * l.w, l.c[2] * l.w);
        } else U.uPL.value[k].w = 0;
      }
    }
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.group.removeFromParent();
  }
}

// ---- where to look
// Once a room is built, stand at each waypoint, cast a fan of rays into the
// room and turn the gaze toward the direction with the deepest and most
// layered view, away from whatever stands close by. The room's own hints
// count as a preference, not a command.
const AIM_YAW = [-1.8, -1.5, -1.2, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8], AIM_PITCH = [-0.4, -0.15, 0.08, 0.3, 0.55];
function* aimRoom(room) {
  const W = room.ways;
  if (!W || W.length < 3) return;
  const P = room.g.p, I = room.g.i, n = I.length / 3;
  const S = new Float32Array(n * 4);
  for (let t = 0; t < n; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const cx = (P[a] + P[b] + P[c]) / 3, cy = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, cz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
    const r = Math.sqrt(Math.max((P[a] - cx) ** 2 + (P[a + 1] - cy) ** 2 + (P[a + 2] - cz) ** 2, (P[b] - cx) ** 2 + (P[b + 1] - cy) ** 2 + (P[b + 2] - cz) ** 2, (P[c] - cx) ** 2 + (P[c + 1] - cy) ** 2 + (P[c + 2] - cz) ** 2));
    S[t * 4] = cx; S[t * 4 + 1] = cy; S[t * 4 + 2] = cz; S[t * 4 + 3] = r;
    if ((t & 16383) === 16383) yield;
  }
  const MAXT = 400;
  const cast = (ox, oy, oz, dx, dy, dz) => {
    let best = MAXT;
    for (let t = 0; t < n; t++) {
      const q = t * 4, sx = S[q] - ox, sy = S[q + 1] - oy, sz = S[q + 2] - oz, r = S[q + 3];
      const along = sx * dx + sy * dy + sz * dz;
      if (along < -r || along - r > best) continue;
      if (sx * sx + sy * sy + sz * sz - along * along > r * r) continue;
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
      const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det < 1e-9) continue;
      const tx = ox - P[a], ty = oy - P[a + 1], tz = oz - P[a + 2];
      const u = tx * px + ty * py + tz * pz;
      if (u < 0 || u > det) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = dx * qx + dy * qy + dz * qz;
      if (v < 0 || u + v > det) continue;
      const d = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (d > 0.05 && d < best) best = d;
    }
    return best;
  };
  const NY = AIM_YAW.length, NP = AIM_PITCH.length, D = new Float32Array(NY * NP);
  const outYaw = new Float32Array(W.length), outPitch = new Float32Array(W.length);
  const C = new Array(W.length).fill(null);
  for (let i = 0; i < W.length; i++) {
    // the way ahead, as the camera's lookahead will see it
    let j = i, acc = 0;
    while (j < W.length - 1 && acc < 44) { acc += Math.hypot(W[j + 1].p[0] - W[j].p[0], W[j + 1].p[1] - W[j].p[1], W[j + 1].p[2] - W[j].p[2]); j++; }
    const o = W[i].p, fx = W[j].p[0] - o[0], fy = W[j].p[1] - o[1], fz = W[j].p[2] - o[2];
    const fh = Math.hypot(fx, fz);
    if (j === i || fh < 4) { outYaw[i] = W[i].yaw; outPitch[i] = W[i].pitch; continue; }
    const yaw0 = Math.atan2(-fx, -fz), pitch0 = Math.atan2(fy, fh) * 0.75;
    for (let b = 0; b < NP; b++) {
      for (let a = 0; a < NY; a++) {
        const yw = yaw0 + AIM_YAW[a], pt = pitch0 + AIM_PITCH[b], cp = Math.cos(pt);
        const d = cast(o[0], o[1], o[2], -Math.sin(yw) * cp, Math.sin(pt), -Math.cos(yw) * cp);
        // open sky is worth a look, not a stare
        D[b * NY + a] = d >= MAXT ? 90 : d;
        if (a % 3 === 2) yield;
      }
    }
    // best view ahead, and the best long look out to either side
    const pick = (side) => {
      let best = -1e9, by = 0, bp = 0;
      for (let b = 1; b <= 3; b++) for (let a = 2; a < NY - 2; a++) {
        const ya = AIM_YAW[a];
        if (side === 0 ? Math.abs(ya) > 0.95 : ya * side < 0.55) continue;
        let sum = 0, sq = 0, near = 0, m = 0;
        for (let bb = b - 1; bb <= b + 1; bb++) for (let aa = a - 2; aa <= a + 2; aa++) {
          const d = D[bb * NY + aa], l = Math.log2(1 + d);
          sum += l; sq += l * l; m++;
          if (d < 9 && bb >= b) near++;
        }
        const mean = sum / m, sd = Math.sqrt(Math.max(0, sq / m - mean * mean));
        let sc = mean + (side === 0 ? 0.7 : 1.3) * sd - 5 * (near / m) - 1.6 * Math.abs(AIM_PITCH[b] - 0.08);
        if (side === 0) sc += -0.5 * Math.abs(ya) - 0.6 * Math.abs(ya - W[i].yaw) - 0.6 * Math.abs(AIM_PITCH[b] - W[i].pitch);
        else sc += -0.4 * Math.abs(Math.abs(ya) - 1.05);
        if (sc > best) { best = sc; by = ya; bp = AIM_PITCH[b]; }
      }
      return [best, by, bp];
    };
    C[i] = [pick(0), pick(1), pick(-1)];
  }
  // travel as a passenger does: stretches looking ahead, then a long look out over the side
  // wherever the side holds a deep view, so the way itself is not always the picture
  const dist = [0];
  for (let i = 1; i < W.length; i++) dist.push(dist[i - 1] + Math.hypot(W[i].p[0] - W[i - 1].p[0], W[i].p[1] - W[i - 1].p[1], W[i].p[2] - W[i - 1].p[2]));
  const phase = room.rng.r(0, 190);
  for (let i = 0; i < W.length;) {
    const seg = Math.floor((dist[i] + phase) / 190), glance = (dist[i] + phase) % 190 > 75;
    let j = i;
    while (j < W.length && Math.floor((dist[j] + phase) / 190) === seg && ((dist[j] + phase) % 190 > 75) === glance) j++;
    let side = 0;
    if (glance && !room.noGlance) {
      let sl = 0, sr = 0, sf = 0, n2 = 0;
      for (let k = i; k < j; k++) if (C[k]) { sf += C[k][0][0]; sl += C[k][1][0]; sr += C[k][2][0]; n2++; }
      if (n2) { const sb = Math.max(sl, sr); if (sb / n2 > sf / n2 - 0.2 && sb / n2 > 4.6) side = sl >= sr ? 1 : 2; }
    }
    for (let k = i; k < j; k++) if (C[k]) { outYaw[k] = C[k][side][1]; outPitch[k] = C[k][side][2]; }
    i = j;
  }
  // no sudden swings from one waypoint to the next
  for (let pass = 0; pass < 2; pass++) {
    const y = Float32Array.from(outYaw), q = Float32Array.from(outPitch);
    for (let i = 1; i < W.length - 1; i++) { outYaw[i] = 0.25 * y[i - 1] + 0.5 * y[i] + 0.25 * y[i + 1]; outPitch[i] = 0.25 * q[i - 1] + 0.5 * q[i] + 0.25 * q[i + 1]; }
  }
  for (let i = 0; i < W.length; i++) { W[i].yaw = outYaw[i]; W[i].pitch = outPitch[i]; W[i].wander *= 0.6; }
}

export class World {
  constructor(scene, shared, seed, opts = {}) {
    this.scene = scene;
    this.shared = shared;
    this.rng = new RNG(seed);
    this.opts = opts;
    this.rooms = [];
    this.nodes = [];
    this.base = 0; // nodes dropped from the front
    this.u = 1.0;
    this.serial = 0;
    this.history = [];
    this.next = { x: opts.startX !== null && opts.startX !== undefined ? opts.startX : -this.rng.r(260, 700), y: 0, z: 0 };
    this.pending = null;
    this.speed = 0;
    this.cam = { x: 0, y: 0, z: 0 };
    this.travelled = 0;
    while (this.rooms.length < 2) this._stepPending(1e9);
  }

  _begin() {
    const def = chooseRoom(this.rng, this.history, this.next, this.opts, this.serial);
    const room = new Room(this.serial++, { ...this.next }, this.rng.fork(), def);
    this.pending = { room, it: (function* () { yield* def.gen(room); if (!room.noAim) yield* aimRoom(room); })() };
  }

  _stepPending(budgetMs) {
    if (!this.pending) this._begin();
    const t0 = performance.now();
    const { room, it } = this.pending;
    let done = false;
    do {
      done = it.next().done;
    } while (!done && performance.now() - t0 < budgetMs);
    if (!done) return;
    room.finalize(this.shared);
    this.scene.add(room.group);
    const o = room.origin;
    // look straight ahead through doorways: a sideways glance in a portal is a wall in the face
    {
      const W = room.ways, D = [0];
      for (let i = 1; i < W.length; i++) D.push(D[i - 1] + Math.hypot(W[i].p[0] - W[i - 1].p[0], W[i].p[1] - W[i - 1].p[1], W[i].p[2] - W[i - 1].p[2]));
      const T = D[D.length - 1];
      for (let i = 0; i < W.length; i++) {
        const f = clamp((Math.min(D[i], T - D[i]) - 8) / 34, 0, 1);
        W[i].yaw *= f; W[i].pitch *= f; W[i].wander *= 0.25 + 0.75 * f;
      }
    }
    for (const w of room.ways) {
      this.nodes.push({ x: o.x + w.p[0], y: o.y + w.p[1], z: o.z + w.p[2], speed: w.speed, yaw: w.yaw, pitch: w.pitch, wander: w.wander, room: room.serial });
    }
    room.ways = null;
    this.next = { x: o.x + room.exit[0], y: o.y + room.exit[1], z: o.z + room.exit[2] };
    this.history.push(room.name);
    if (this.history.length > 12) this.history.shift();
    this.rooms.push(room);
    this.pending = null;
  }

  _n(i) {
    const N = this.nodes;
    return N[clamp(i - this.base, 0, N.length - 1)];
  }
  pos(u, out) {
    const i = Math.floor(u), t = u - i;
    const a = this._n(i - 1), b = this._n(i), c = this._n(i + 1), d = this._n(i + 2);
    const t2 = t * t, t3 = t2 * t;
    const w0 = -0.5 * t3 + t2 - 0.5 * t, w1 = 1.5 * t3 - 2.5 * t2 + 1, w2 = -1.5 * t3 + 2 * t2 + 0.5 * t, w3 = 0.5 * t3 - 0.5 * t2;
    out.x = a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3;
    out.y = a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3;
    out.z = a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3;
    return out;
  }
  _dlen(u) {
    const i = Math.floor(u), t = u - i;
    const a = this._n(i - 1), b = this._n(i), c = this._n(i + 1), d = this._n(i + 2);
    const t2 = t * t;
    const w0 = -1.5 * t2 + 2 * t - 0.5, w1 = 4.5 * t2 - 5 * t, w2 = -4.5 * t2 + 4 * t + 0.5, w3 = 1.5 * t2 - t;
    return Math.hypot(a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3, a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3, a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3);
  }
  advance(u, dist) {
    const steps = Math.max(1, Math.ceil(dist / 4));
    const h = dist / steps;
    const max = this.base + this.nodes.length - 2.001;
    for (let k = 0; k < steps; k++) {
      u += h / Math.max(this._dlen(u), 0.5);
      if (u > max) return max;
    }
    return u;
  }
  attr(u) {
    const i = Math.floor(u), t = u - i;
    const b = this._n(i), c = this._n(i + 1);
    return { speed: lerp(b.speed, c.speed, t), yaw: lerp(b.yaw, c.yaw, t), pitch: lerp(b.pitch, c.pitch, t), wander: lerp(b.wander, c.wander, t), room: b.room };
  }

  get currentRoom() {
    const s = this._n(Math.floor(this.u)).room;
    return this.rooms.find((r) => r.serial === s) || this.rooms[0];
  }

  update(dt, speedScale) {
    const at = this.attr(this.u);
    this.speed += (at.speed * speedScale - this.speed) * Math.min(1, dt * 0.8);
    const u0 = this.u;
    this.u = this.advance(this.u, this.speed * dt);
    if (this.u > u0) this.travelled += this.speed * dt;
    this.pos(this.u, this.cam);

    // keep two rooms ahead of the traveller
    const curSerial = at.room;
    const last = this.rooms[this.rooms.length - 1];
    if (last.serial - curSerial < 2) this._stepPending(4);
    // forget what lies behind
    while (this.rooms.length && this.rooms[0].serial < curSerial - 1) {
      const r = this.rooms.shift();
      r.dispose();
    }
    const keepFrom = curSerial - 1;
    let drop = 0;
    while (drop < this.nodes.length - 8 && this.nodes[drop].room < keepFrom && this.base + drop < Math.floor(this.u) - 4) drop++;
    if (drop > 0) {
      this.nodes.splice(0, drop);
      this.base += drop;
    }
    // two stretches of facade are never drawn at once: each spans kilometres
    // and they would stand inside one another
    const curRoom = this.currentRoom;
    for (const r of this.rooms) {
      r.frame(this.cam);
      if (r.group) r.group.visible = !(r.name === 'exterior' && curRoom && curRoom.name === 'exterior' && r !== curRoom);
    }
  }
}
