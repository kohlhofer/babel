// Building rooms: pure arithmetic, no page and no GPU, so it can run in a
// worker while the traveller walks. Out come plain objects of typed arrays.
import * as THREE from 'three';
import { Geo } from './geo.js';
import { RNG, clamp, lerp } from './rng.js';
import { chooseRoom } from './rooms/index.js';
import { dress } from './rooms/ruin.js';
import { lay, pack, AHEAD } from './walk.js';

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
    this.walls = []; // faces waiting for their windows, see arch.js
    this.openings = []; // windows as cut
    this.ceils = []; // ceilings, and the holes that have fallen through them
    this.falls = []; // where the pieces came down
    this.taken = []; // boxes already built in
    this.lo = this.hi = 0; // foot and crown of a well
    this.site = null; // the open floor, if the room has one
    this.mirror = null; // level of still water
    this.sunAbove = 60; // how far above the scene the sun starts to be blocked
    this.birds = [];
    this.beamP = [];
    this.beamN = [];
    this.beamC = [];
    this.beamI = [];
    this.fog = [0.5, 0.47, 0.42, 0.0009];
    this.ambS = [0.35, 0.33, 0.3];
    this.ambG = [0.12, 0.11, 0.1];
    this.keyDir = [0.3, 0.9, 0.2];
    this.keyCol = [0.9, 0.86, 0.78];
    this.fogUp = [1, 1, 1];
    this.fogDn = [1, 1, 1];
    this.fogH = 1100; // metres over which the haze changes with height
    this.plain = false;
    this.sea = 0;
    this.seaSoft = 320;
    this.seaCol = [1, 1, 1];
    this.exit = null;
    this.sky = null;
    this.speed = 14;
  }

  get skinX() {
    return -this.ex;
  }

  // Camera waypoint (eye position, local). Long legs are subdivided so the
  // spline stays where it was told to go.
  way(x, y, z, o = {}) {
    const step = Math.min(o.step || 10, 10);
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
  // is this box free of everything built so far, and clear of the traveller?
  free(x0, y0, z0, x1, y1, z1, margin = 4) {
    if (this.taken.some((t) => x0 < t[3] && x1 > t[0] && y0 < t[4] && y1 > t[1] && z0 < t[5] && z1 > t[2])) return false;
    return this.clearBox(x0, y0, z0, x1, y1, z1, margin);
  }
  take(x0, y0, z0, x1, y1, z1) {
    this.taken.push([x0, y0, z0, x1, y1, z1]);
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
  // Everything the page needs to show the room, and nothing it would have to compute.
  finalize() {
    const g = this.g, out = {};
    for (const k of ['serial', 'name', 'origin', 'plain', 'sky', 'fog', 'fogUp', 'fogDn', 'fogH', 'ambS', 'ambG', 'keyDir', 'keyCol', 'mirror', 'sea', 'seaSoft', 'seaCol', 'sunAbove', 'lights', 'exit']) out[k] = this[k];
    out.seed = this.rng.r(0, 100);
    out.box = this.shadowBox();
    out.tris = g.i.length / 3;
    out.chunks = g.pack();
    out.water = this.water ? this.water.pack() : null;
    out.birds = this.birds.length ? new Float32Array(this.birds) : null;
    out.beams = this.beamP.length ? { p: new Float32Array(this.beamP), n: new Float32Array(this.beamN), c: new Float32Array(this.beamC), i: new Uint16Array(this.beamI) } : null;
    this.g = this.water = null;
    this.walls = this.ceils = this.falls = this.taken = this.birds = this.beamP = this.beamN = this.beamC = this.beamI = null;
    return out;
  }

  // the part of the room worth fine shadows: what the path comes near
  shadowBox() {
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], r = this.sunReach || 260;
    for (const w of this.ways) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], w.p[k] - r); b[k + 3] = Math.max(b[k + 3], w.p[k] + r); }
    const s = this.bounds;
    if (s) for (let k = 0; k < 3; k++) { b[k] = Math.max(b[k], s[k] - 14); b[k + 3] = Math.min(b[k + 3], s[k + 3] + 14); }
    return b;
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
  const P = room.g.p, all = room.g.i, I = [];
  // small stones and mouldings do not decide where to look
  for (let t = 0; t < all.length; t += 3) {
    const a = all[t] * 3, b = all[t + 1] * 3, c = all[t + 2] * 3;
    const m = Math.max(Math.abs(P[a] - P[b]) + Math.abs(P[a + 1] - P[b + 1]) + Math.abs(P[a + 2] - P[b + 2]), Math.abs(P[a] - P[c]) + Math.abs(P[a + 1] - P[c + 1]) + Math.abs(P[a + 2] - P[c + 2]));
    if (m > 3.2) I.push(all[t], all[t + 1], all[t + 2]);
    if (t % 49152 === 0) yield;
  }
  const n = I.length / 3, S = new Float32Array(n * 4);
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
  // out on the mountain the thing to see lies along the flank and below, and the sky is only sky
  const PITCH = room.sky ? [-0.6, -0.36, -0.16, 0.06, 0.32] : AIM_PITCH, SKY = room.sky ? 16 : 90;
  const NY = AIM_YAW.length, NP = PITCH.length, D = new Float32Array(NY * NP);
  const outYaw = new Float32Array(W.length), outPitch = new Float32Array(W.length);
  const C = new Array(W.length).fill(null);
  for (let i = 0; i < W.length; i++) {
    // the way ahead, as the camera's lookahead will see it
    let j = i, acc = 0;
    while (j < W.length - 1 && acc < AHEAD) { acc += Math.hypot(W[j + 1].p[0] - W[j].p[0], W[j + 1].p[1] - W[j].p[1], W[j + 1].p[2] - W[j].p[2]); j++; }
    const o = W[i].p, fx = W[j].p[0] - o[0], fy = W[j].p[1] - o[1], fz = W[j].p[2] - o[2];
    const fh = Math.hypot(fx, fz);
    if (j === i || fh < 4) { outYaw[i] = W[i].yaw; outPitch[i] = W[i].pitch; W[i].size = i ? W[i - 1].size : 12; W[i].open = i ? W[i - 1].open : 0; continue; }
    const yaw0 = Math.atan2(-fx, -fz), pitch0 = Math.atan2(fy, fh) * 0.75;
    for (let b = 0; b < NP; b++) {
      for (let a = 0; a < NY; a++) {
        const yw = yaw0 + AIM_YAW[a], pt = pitch0 + PITCH[b], cp = Math.cos(pt);
        const d = cast(o[0], o[1], o[2], -Math.sin(yw) * cp, Math.sin(pt), -Math.cos(yw) * cp);
        // open sky is worth a look, not a stare
        D[b * NY + a] = d >= MAXT ? SKY : d;
        if (a % 3 === 2) yield;
      }
    }
    // how the place would answer a footstep: how far off its walls are, and how much of it is sky
    {
      let sum = 0, sky = 0, m = 0;
      const hear = (d) => { if (d >= MAXT) sky++; else sum += Math.log(Math.max(d, 1)); m++; };
      for (const b of room.sky ? [2, 3, 4] : [1, 3, 4]) for (let a = 0; a < NY; a += 2) hear(D[b * NY + a] === SKY ? MAXT : D[b * NY + a]);
      hear(cast(o[0], o[1], o[2], 0, 1, 0)); hear(cast(o[0], o[1], o[2], 0.6, 0.8, 0)); hear(cast(o[0], o[1], o[2], -0.6, 0.8, 0)); hear(cast(o[0], o[1], o[2], Math.sin(yaw0), 0, Math.cos(yaw0)));
      W[i].size = m > sky ? Math.exp(sum / (m - sky)) : 200; W[i].open = sky / m;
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
        let sc = mean + (side === 0 ? 0.7 : 1.3) * sd - 5 * (near / m) - (room.sky ? 0.5 : 1.6) * Math.abs(PITCH[b] - (room.sky ? -0.2 : 0.08));
        if (side === 0) sc += -0.5 * Math.abs(ya) - 0.6 * Math.abs(ya - W[i].yaw) - 0.6 * Math.abs(PITCH[b] - W[i].pitch);
        else sc += -0.4 * Math.abs(Math.abs(ya) - 1.05);
        if (sc > best) { best = sc; by = ya; bp = PITCH[b]; }
      }
      return [best, by, bp];
    };
    C[i] = [pick(0), pick(1), pick(-1)];
  }
  // travel as a passenger does: stretches looking ahead, then a long look out over the side
  // wherever the side holds a deep view, so the way itself is not always the picture
  const dist = [0];
  for (let i = 1; i < W.length; i++) dist.push(dist[i - 1] + Math.hypot(W[i].p[0] - W[i - 1].p[0], W[i].p[1] - W[i - 1].p[1], W[i].p[2] - W[i - 1].p[2]));
  const phase = room.rng.r(0, 46);
  for (let i = 0; i < W.length;) {
    const seg = Math.floor((dist[i] + phase) / 46), glance = (dist[i] + phase) % 46 > 27;
    let j = i;
    while (j < W.length && Math.floor((dist[j] + phase) / 46) === seg && ((dist[j] + phase) % 46 > 27) === glance) j++;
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
// The chain of rooms, each begun where the last one ended.
export class Builder {
  constructor(seed, opts = {}) {
    this.rng = new RNG(seed);
    this.opts = opts;
    this.serial = 0;
    this.history = [];
    this.next = { x: opts.startX !== null && opts.startX !== undefined ? opts.startX : -this.rng.r(150, 350), y: 0, z: 0 };
    this.pending = null;
  }

  // Work for about budgetMs; returns the room once it is done, else null.
  step(budgetMs) {
    if (!this.pending) {
      const def = chooseRoom(this.rng, this.history, this.next, this.opts, this.serial);
      const room = new Room(this.serial++, { ...this.next }, this.rng.fork(), def);
      this.pending = { room, it: (function* () { yield* def.gen(room); yield* dress(room); yield* lay(room); if (!room.noAim) yield* aimRoom(room); })() };
    }
    const t0 = performance.now(), { room, it } = this.pending;
    let done = false;
    do done = it.next().done; while (!done && performance.now() - t0 < budgetMs);
    if (!done) return null;
    const out = room.finalize(), o = room.origin;
    out.path = pack(room);
    this.next = { x: o.x + room.exit[0], y: o.y + room.exit[1], z: o.z + room.exit[2] };
    this.history.push(room.name);
    if (this.history.length > 12) this.history.shift();
    this.pending = null;
    return out;
  }
}

// Every buffer in a finished room, for handing over without a copy.
export function buffersOf(room) {
  const b = [room.path.buffer];
  for (const c of [...room.chunks, ...(room.water || [])]) b.push(c.p.buffer, c.n.buffer, c.u.buffer, c.c.buffer, c.m.buffer, c.i.buffer);
  if (room.birds) b.push(room.birds.buffer);
  if (room.beams) for (const k of ['p', 'n', 'c', 'i']) b.push(room.beams[k].buffer);
  return b;
}
