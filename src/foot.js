// The walker on their own feet: goes where they are told as far as the floor
// goes, along a wall rather than into it, never over an edge. Left alone, or
// asked to, they find the way again from wherever they are.
import { clamp } from './rng.js';
import { CELL, EYE, WALLED } from './ground.js';
import { PORTAL } from './rooms/common.js';
import { PACE } from './walk.js';

const RUN = 1.9; // times the walking pace
const FAN = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.3, -1.3]; // to either side of a wall in the way
const STRIDE = 0.08; // metres moved between one look at the floor and the next

export class Foot {
  constructor(world) {
    this.world = world;
    this.on = false;
    this.home = false; // on the way back to the way
    this.want = { x: 0, z: 0, run: false }; // where to, in the world, length 0..1
    this.v = { x: 0, z: 0 };
    this.room = null;
    this.x = this.y = this.z = 0; // in the room's metres, y at the soles
    this.lift = 0; // the eye comes after the soles
    this.surf = 0;
    this.far = 0;
    this.shy = 0; // which way round the last wall was
  }

  // Step off the way, here.
  leave() {
    if (this.on) { this.home = false; return; }
    const w = this.world, r = w.currentRoom, o = r.origin;
    this.room = r;
    const x = w.cam.x - o.x, y = w.cam.y - o.y - EYE, z = w.cam.z - o.z;
    // the way cuts a corner here and there: start from the nearest square there is
    let best = null, d = 1e9;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) {
      const k = r.ground.cell(cx + a, cz + b, y, 0.6, 0.6);
      if (k < 0) continue;
      const px = a || b ? (cx + a + 0.5) * CELL : x, pz = a || b ? (cz + b + 0.5) * CELL : z, e = Math.hypot(px - x, pz - z) + Math.abs(r.ground.h[k] - y) * 0.5;
      if (e < d) { d = e; best = [px, r.ground.h[k], pz]; }
    }
    if (!best) return;
    [this.x, this.y, this.z] = best;
    const n = w._n(Math.floor(w.u)), m = w._n(Math.floor(w.u) + 1), l = Math.hypot(m.x - n.x, m.z - n.z) || 1;
    this.v.x = ((m.x - n.x) / l) * w.speed; this.v.z = ((m.z - n.z) / l) * w.speed;
    // the eye does not jump to where the feet are
    this.slip = { x: w.cam.x - o.x - this.x, y: w.cam.y - o.y - EYE - this.y, z: w.cam.z - o.z - this.z };
    this.lift = this.y;
    this.on = true;
    this.home = false;
  }

  // Is (x, z) of this room somewhere to stand, coming from height y? Doors lead
  // into the next room and the last. Returns [room, x, y, z] or null.
  stand(room, x, z, y) {
    const e = room.exit, rooms = this.world.rooms;
    if (z >= 0 || z < e[2]) {
      const on = z < e[2], next = rooms.find((r) => r.serial === room.serial + (on ? 1 : -1));
      if (!next || Math.abs(on ? x - e[0] : x) > PORTAL.hw) return null;
      const f = on ? e : next.exit, s = on ? -1 : 1;
      room = next; x += s * f[0]; y += s * f[1]; z += s * f[2];
      if (z >= 0 || z < room.exit[2]) return null;
    }
    if (room.walled && z > -WALLED) return null;
    const k = room.ground.at(x, z, y);
    return k < 0 ? null : [room, x, room.ground.h[k], z, k];
  }

  // As far as d metres along (dx, dz), or along whatever is in the way.
  go(dx, dz, d) {
    let moved = 0;
    while (d > 1e-6) {
      const s = Math.min(d, STRIDE);
      d -= s;
      let to = null;
      for (const f of FAN) {
        const a = f * (this.shy < 0 ? -1 : 1), c = Math.cos(a), n = Math.sin(a), q = s * c;
        to = this.stand(this.room, this.x + (dx * c - dz * n) * q, this.z + (dx * n + dz * c) * q, this.y);
        if (to) { if (a) this.shy = a; moved += q; break; }
      }
      if (!to) break;
      if (to[0] !== this.room) this._through(to[0]);
      [this.room, this.x, this.y, this.z] = to;
      this.surf = to[0].ground.surf[to[4]]; this.far = to[0].ground.far[to[4]];
    }
    return moved;
  }
  _through(room) { this.lift += this.room.origin.y - room.origin.y; }

  // Could one walk straight from here to there?
  straight(x, z) {
    const d = Math.hypot(x - this.x, z - this.z), n = Math.ceil(d / STRIDE);
    let y = this.y;
    for (let k = 1; k <= n; k++) { const q = this.room.ground.at(this.x + ((x - this.x) * k) / n, this.z + ((z - this.z) * k) / n, y); if (q < 0) return false; y = this.room.ground.h[q]; }
    return true;
  }
  // The direction home: down the count of steps from the way, corners cut where
  // the floor allows.
  bearing() {
    const g = this.room.ground;
    let x = Math.floor(this.x / CELL), z = Math.floor(this.z / CELL), k = g.cell(x, z, this.y), to = null;
    for (let n = 0; n < 28 && k >= 0 && g.far[k] > 0; n++) {
      let best = -1, bx = 0, bz = 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = g.cell(x + a, z + b, g.h[k]); if (q >= 0 && g.far[q] < g.far[k] && (best < 0 || g.far[q] < g.far[best])) { best = q; bx = x + a; bz = z + b; } }
      if (best < 0) break;
      k = best; x = bx; z = bz;
      const px = (x + 0.5) * CELL, pz = (z + 0.5) * CELL;
      if (n > 0 && !this.straight(px, pz)) break;
      to = [px, pz];
    }
    if (!to) return null;
    const dx = to[0] - this.x, dz = to[1] - this.z, l = Math.hypot(dx, dz);
    return l < 1e-3 ? null : { x: dx / l, z: dz / l, l };
  }

  update(dt) {
    const w = this.world, W = this.want;
    let wx = W.x, wz = W.z, pace = PACE * (W.run ? RUN : 1);
    if (this.home) {
      const b = this.bearing();
      pace = PACE;
      wx = b ? b.x : 0; wz = b ? b.z : 0;
      // what is carried over from before must not carry past a corner
      if (b) { const s = Math.min(pace, Math.hypot(this.v.x, this.v.z) + dt * 3); this.v.x = b.x * s; this.v.z = b.z * s; }
    }
    const e = 1 - Math.exp(-dt * (wx || wz ? 7 : 9));
    this.v.x += (wx * pace - this.v.x) * e; this.v.z += (wz * pace - this.v.z) * e;
    const s = Math.hypot(this.v.x, this.v.z);
    let moved = 0;
    if (s > 0.02) moved = this.go(this.v.x / s, this.v.z / s, s * dt);
    if (dt > 0 && moved < s * dt * 0.5) { const k = Math.max(0.2, moved / (s * dt)); this.v.x *= 1 - (1 - k) * e; this.v.z *= 1 - (1 - k) * e; }
    w.speed = dt > 0 ? moved / dt : 0;
    w.travelled += moved;
    const h = this.room.ground.height(this.x, this.z, this.y);
    this.lift += (h - this.lift) * (1 - Math.exp(-dt * 11));
    const o = this.room.origin, q = Math.exp(-dt * 4);
    this.slip.x *= q; this.slip.y *= q; this.slip.z *= q;
    w.cam.x = o.x + this.x + this.slip.x; w.cam.y = o.y + this.lift + EYE + this.slip.y; w.cam.z = o.z + this.z + this.slip.z;
    w.u = this.nearest();
    // back on it: from here the way leads
    if (this.home && (this.far === 0 || !this.bearing())) this.rejoin();
  }

  // Where the way passes closest, in this room.
  nearest() {
    const w = this.world, N = w.nodes, s = this.room.serial, o = this.room.origin, x = this.x + o.x, y = this.y + EYE + o.y, z = this.z + o.z;
    let best = -1, d = 1e18;
    for (let k = 0; k < N.length; k++) { const n = N[k]; if (n.room !== s) continue; const e = (n.x - x) ** 2 + 4 * (n.y - y) ** 2 + (n.z - z) ** 2; if (e < d) { d = e; best = k; } }
    return best < 0 ? w.u : clamp(w.base + best, w.base + 1, w.base + N.length - 3);
  }
  rejoin() {
    const w = this.world, p = w.pos(w.u, {});
    w.off = { x: w.cam.x - p.x, y: w.cam.y - p.y, z: w.cam.z - p.z };
    this.on = this.home = false;
  }
  // underfoot: what lies on the way is only known along it
  get under() { return this.far * CELL < 1 ? null : this.surf; }
}
