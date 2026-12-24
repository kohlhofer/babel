// Nothing impossible: no vault, bridge or stair lands in the middle of a window,
// and no room indoors is larger than MAX allows.
// usage: node test/openings.mjs [seed] [rooms per kind] [kind,kind,...]; TRACE=1 names the builders
import * as THREE from 'three';
import { World, Room } from '../src/world.js';
import { Geo, MAT } from '../src/geo.js';
import { MAX } from '../src/rooms/common.js';

const seed = parseInt(process.argv[2] || '1', 10), want = parseInt(process.argv[3] || '2', 10);
const kinds = (process.argv[4] || 'hall,city,garden,stairhall,works,cistern,summit,exterior,well,spiral,vault,gallery,canyon,loggia').split(',');
const from = [], TRACE = !!process.env.TRACE;
if (TRACE) {
  Error.stackTraceLimit = 12;
  for (const fn of ['quad', 'tri']) {
    const make = Geo.prototype[fn];
    Geo.prototype[fn] = function (...a) {
      const v = this.nv, out = make.apply(this, a);
      const s = new Error().stack.split('\n').slice(2).map((l) => l.match(/src\/([\w/.]+:\d+)/)?.[1]).filter((l) => l && !l.startsWith('geo')).slice(0, 3).join('<');
      for (let k = v; k < this.nv; k++) from[k] = s;
      return out;
    };
  }
}
const LOOSE = new Set([MAT.FOLIAGE, MAT.WOOD, MAT.BARK, MAT.CLOTH, MAT.EMISSIVE, MAT.ROOF, MAT.BUILDING]);
let bad = 0;

// triangles that cross the opening within arm's reach of the wall, on either side of its face
function crossed(room) {
  const { p, i, m } = room.g, hits = new Map(), who = {};
  const CELL = 16, grid = new Map(), key = (x, y, z) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
  room.openings.forEach((o, n) => {
    const M = o.M, u = (o.u0 + o.u1) / 2, v = (o.v0 + o.v1) / 2;
    const c = [M[0] * u + M[1] * v + M[3], M[4] * u + M[5] * v + M[7], M[8] * u + M[9] * v + M[11]], r = Math.max(o.u1 - o.u0, o.v1 - o.v0) / 2 + 1;
    for (let x = Math.floor((c[0] - r) / CELL); x <= (c[0] + r) / CELL; x++) for (let y = Math.floor((c[1] - r) / CELL); y <= (c[1] + r) / CELL; y++) for (let z = Math.floor((c[2] - r) / CELL); z <= (c[2] + r) / CELL; z++) { const k = key(x, y, z); if (!grid.has(k)) grid.set(k, new Set()); grid.get(k).add(n); }
  });
  for (let t = 0; t < i.length; t += 3) {
    if (LOOSE.has(m[i[t] * 2])) continue;
    const V = [0, 1, 2].map((k) => [p[i[t + k] * 3], p[i[t + k] * 3 + 1], p[i[t + k] * 3 + 2]]);
    const lo = [0, 1, 2].map((a) => Math.min(V[0][a], V[1][a], V[2][a])), hi = [0, 1, 2].map((a) => Math.max(V[0][a], V[1][a], V[2][a]));
    const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    if (size < 1.6) continue; // rubble, sills, balusters
    const near = new Set();
    // long pieces are walked along, so the grid is not visited cell by empty cell
    const n = Math.max(1, Math.ceil(size / CELL));
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) {
      const q = [0, 1, 2].map((k) => V[0][k] + ((V[1][k] - V[0][k]) * a) / n + ((V[2][k] - V[0][k]) * b) / n);
      const g = grid.get(key(Math.floor(q[0] / CELL), Math.floor(q[1] / CELL), Math.floor(q[2] / CELL)));
      if (g) for (const o of g) near.add(o);
    }
    for (const o of near) {
      if (hits.has(o)) continue;
      const O = room.openings[o], M = O.M, du = (O.u1 - O.u0) * 0.12, dv = (O.v1 - O.v0) * 0.12;
      // cut the triangle with a plane a little in front of the wall, where only a piece running into it can be
      const L = V.map((v) => { const x = v[0] - M[3], y = v[1] - M[7], z = v[2] - M[11]; return [M[0] * x + M[4] * y + M[8] * z, M[1] * x + M[5] * y + M[9] * z, M[2] * x + M[6] * y + M[10] * z - 0.45]; });
      const cut = [];
      for (let k = 0; k < 3; k++) { const a = L[k], b = L[(k + 1) % 3]; if (a[2] * b[2] < 0) { const s = a[2] / (a[2] - b[2]); cut.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]); } }
      if (cut.length < 2) continue;
      let inside = false;
      for (let k = 0; k <= 12 && !inside; k++) { const u = cut[0][0] + ((cut[1][0] - cut[0][0]) * k) / 12, v = cut[0][1] + ((cut[1][1] - cut[0][1]) * k) / 12; inside = u > O.u0 + du && u < O.u1 - du && v > O.v0 + dv && v < O.v1 - dv * 2; }
      if (!inside) continue;
      hits.set(o, 1);
      const s = from[i[t]] || 'crossed';
      who[s] = (who[s] || 0) + 1;
    }
  }
  return { n: hits.size, who };
}

let count = 0, kind = '';
const finalize = Room.prototype.finalize;
Room.prototype.finalize = function (...a) {
  if (this.name === kind && count++ < want) {
    const r = crossed(this), b = this.bounds, notes = [];
    if (r.n) { bad++; notes.push(`${r.n} windows built across`, JSON.stringify(r.who)); }
    if (b && kind !== 'exterior') {
      const tall = this.hi > this.lo, h = b[4] - b[1], w = b[3] - b[0], l = b[5] - b[2];
      // the works may stand open a few courses above their vault
      if (h > (tall ? MAX.shaft : MAX.h + 26) + 0.5 || w > MAX.w + 0.5 || l > MAX.l) { bad++; notes.push('too large'); }
      notes.push(`${w.toFixed(0)} x ${h.toFixed(0)} x ${l.toFixed(0)} m`);
    }
    console.log(`${kind} #${this.serial}: ${this.openings.length} windows`, ...notes);
  }
  from.length = 0;
  return finalize.apply(this, a);
};
for (kind of kinds) {
  count = 0;
  const w = new World(new THREE.Scene(), { uTime: { value: 0 }, uProj: { value: 800 } }, seed, { only: kind, startX: kind === 'exterior' ? -120 : null });
  for (let k = 0; count < want && k < 20000; k++) w.update(0.5, 1);
}
if (bad) { console.error(`${bad} faults`); process.exit(1); }
console.log('openings ok');
