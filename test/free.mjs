// The walker let off the way: there is floor to roam in every kind of room, no
// spot on it puts the eyes inside a stone, from any of it they find back, doors
// open both ways, and the tower ends at the wall behind them.
// usage: node test/free.mjs [seed] [rooms per kind] [kind,kind,...]
import * as THREE from 'three';
import { World, Room } from '../src/world.js';
import { RNG } from '../src/rng.js';
import { CELL, EYE, Ground } from '../src/ground.js';
import { MAT } from '../src/geo.js';

const seed = parseInt(process.argv[2] || '1', 10), want = parseInt(process.argv[3] || '2', 10);
const kinds = (process.argv[4] || 'hall,city,garden,stairhall,works,cistern,summit,exterior,well,spiral,vault,gallery,canyon,loggia').split(',');
const shared = () => ({ uTime: { value: 0 }, uProj: { value: 800 } }), make = (only) => new World(new THREE.Scene(), shared(), seed, { only });
let bad = 0;
const fail = (m) => { if (bad++ < 30) console.log('  FAIL', m); };
const stats = {};

// upright line from shin to crown against every triangle, at a sample of squares
const finalize = Room.prototype.finalize;
let checked = {};
Room.prototype.finalize = function (...a) {
  const { p, i: I, m: M } = this.g, name = `${this.name} #${this.serial}`, d = this.ground, rng = new RNG(this.serial + 5), S = this.steps;
  const end = this.exit, out = finalize.apply(this, a), g = new Ground(out.ground);
  if (S[0].z > 0.01 || Math.abs(S[S.length - 1].z - end[2]) > 0.01) fail(`${name}: the way does not run from door to door`);
  const q = (checked[this.name] ??= { rooms: 0, area: 0, off: 0, worst: 9 });
  q.rooms++; q.area += (d.h.length * CELL * CELL); for (const f of d.far) if (f > 16) q.off += CELL * CELL;
  if (q.rooms > want) return out;
  const pts = [];
  for (const [id, o] of g.index) for (let k = 0; k < 256; k++) for (let j = g.start[o + k]; j < g.start[o + k + 1]; j++) if (g.far[j] > 1 && rng.chance(300 / g.h.length)) pts.push([((Math.floor(id / 65536) - 32768) * 16 + (k >> 4) + 0.5) * CELL, g.h[j], ((id % 65536 - 32768) * 16 + (k & 15) + 0.5) * CELL]);
  const v = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), T = new THREE.Triangle(A, B, C), near = pts.map(() => 9);
  for (let t = 0; t < I.length; t += 3) {
    const m = M[I[t] * 2];
    if (m === MAT.FOLIAGE || m === MAT.CLOTH || m === MAT.EMISSIVE) continue;
    const x = [0, 1, 2].map((k) => I[t + k] * 3), lo = [0, 1, 2].map((k) => Math.min(p[x[0] + k], p[x[1] + k], p[x[2] + k])), hi = [0, 1, 2].map((k) => Math.max(p[x[0] + k], p[x[1] + k], p[x[2] + k]));
    pts.forEach((s, n) => {
      const e = s[1] + EYE;
      if (s[0] < lo[0] - 1 || s[0] > hi[0] + 1 || e < lo[1] - 1 || e > hi[1] + 1 || s[2] < lo[2] - 1 || s[2] > hi[2] + 1) return;
      A.fromArray(p, x[0]); B.fromArray(p, x[1]); C.fromArray(p, x[2]);
      if (T.getArea() < 1e-9) return;
      T.closestPointToPoint(v.set(s[0], e, s[2]), C.clone());
      const c = new THREE.Vector3(); T.closestPointToPoint(v, c);
      near[n] = Math.min(near[n], c.distanceTo(v));
    });
  }
  near.forEach((n, k) => { q.worst = Math.min(q.worst, n); if (n < 0.17) fail(`${name}: eyes ${n.toFixed(2)} m from stone at ${pts[k].map((c) => c.toFixed(1))}`); });
  return out;
};

const DT = 1 / 30;
for (const kind of kinds) {
  const w = make(kind), F = w.foot, rng = new RNG(seed * 31 + 7), st = (stats[kind] = { walks: 0, away: 0, slow: 0 });
  for (let r = 0; r < want; r++) {
    // on along the way, then off it, in every direction, then home
    for (let walk = 0; walk < 5; walk++) {
      for (let k = 0; k < 200 * rng.f(); k++) w.update(0.1, 2);
      const from = w.currentRoom.serial;
      F.leave();
      if (!F.on) { fail(`${kind} #${from}: could not leave the way`); continue; }
      let a = rng.r(0, 6.28), p = { ...w.cam }, u0 = w.u;
      for (let k = 0; k < 20 / DT; k++) {
        if (rng.chance(0.02)) a = rng.r(0, 6.28);
        F.want = { x: Math.cos(a), z: Math.sin(a), run: walk % 2 === 0 };
        w.update(DT, 1);
        const g = F.stand(F.room, F.x, F.z, F.y);
        if (!g) { fail(`${kind} #${F.room.serial}: standing on nothing at ${F.x.toFixed(1)},${F.y.toFixed(1)},${F.z.toFixed(1)}`); break; }
        const d = Math.hypot(w.cam.x - p.x, w.cam.z - p.z), y = Math.abs(w.cam.y - p.y);
        if (d > 0.45 || y > 0.3) { fail(`${kind}: a jolt of ${d.toFixed(2)}, ${y.toFixed(2)} m`); break; }
        p = { ...w.cam };
        st.away = Math.max(st.away, F.far * CELL);
      }
      void u0;
      F.want = { x: 0, z: 0 };
      F.home = true;
      let t = 0;
      const far = F.far * CELL;
      while (F.on && t < 90) { w.update(DT, 1); t += DT; const y = Math.hypot(w.cam.x - p.x, w.cam.y - p.y, w.cam.z - p.z); if (y > 0.35) fail(`${kind}: a jolt of ${y.toFixed(2)} m on the way back`); p = { ...w.cam }; }
      if (F.on) { fail(`${kind} #${F.room.serial}: lost at ${F.x.toFixed(1)},${F.y.toFixed(1)},${F.z.toFixed(1)}, ${far.toFixed(0)} m out`); F.on = F.home = false; }
      for (let k = 0; k < 30; k++) { w.update(DT, 1); const y = Math.hypot(w.cam.x - p.x, w.cam.y - p.y, w.cam.z - p.z); if (y > 0.3) fail(`${kind}: a jolt of ${y.toFixed(2)} m on joining`); p = { ...w.cam }; }
      st.slow = Math.max(st.slow, t); st.walks++;
    }
    const s = w.currentRoom.serial;
    for (let k = 0; k < 9000 && w.currentRoom.serial === s; k++) w.update(0.1, 4);
  }
  const q = checked[kind];
  console.log(kind.padEnd(10), `${Math.round(q.area / q.rooms)} m2 to stand on, ${Math.round(q.off / q.rooms)} of it off the way, eyes at least ${q.worst.toFixed(2)} m from stone, furthest walk ${st.away.toFixed(0)} m, longest way back ${st.slow.toFixed(0)} s`);
}

// through three doors and back again, with the wall at the end of it
{
  const w = make(null), F = w.foot, along = (dir, stop, most) => {
    for (let k = 0; k < most; k++) {
      const o = F.room.origin, i = Math.round(w.u) + dir * 4, n = w._n(i), dx = n.x - o.x - F.x, dz = n.z - o.z - F.z, l = Math.hypot(dx, dz) || 1;
      F.want = { x: dx / l, z: dz / l, run: true };
      w.update(DT, 1);
      if (stop()) return true;
    }
    return false;
  };
  w.update(DT, 1);
  F.leave();
  if (!along(1, () => F.room.serial === 3, 40000)) fail(`never came to the third door, stuck in ${F.room.name} #${F.room.serial} at ${F.x.toFixed(1)},${F.z.toFixed(1)} of ${F.room.exit}`);
  if (!along(-1, () => F.room.serial === 2, 2000)) fail('the door back is shut');
  along(-1, () => false, 6000);
  if (F.room.serial !== 2 || !F.room.walled) fail(`came to a stop in room ${F.room.serial}`);
  if (F.z > -4.4) fail(`walked into the closed door, z ${F.z}`);
  console.log(`back as far as ${F.room.name} #${F.room.serial}, ${(-F.z).toFixed(1)} m from its walled-up door`);
}
if (bad) { console.error(`${bad} faults`); process.exit(1); }
console.log('free ok');
