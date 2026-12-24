// Two floors at one height flicker. Looks down on every room along the way and
// fails where two different upward faces lie within 2 cm of each other.
// usage: node test/coplanar.mjs [seed] [rooms per kind] [kind,kind,...]; TRACE=1 names the builders, TRACE=3 their callers
import * as THREE from 'three';
import { World, Room } from '../src/world.js';
import { Geo } from '../src/geo.js';

const seed = parseInt(process.argv[2] || '1', 10), want = parseInt(process.argv[3] || '2', 10);
const kinds = (process.argv[4] || 'hall,city,garden,stairhall,works,cistern,summit,exterior,well,spiral,vault,gallery,canyon,loggia').split(',');
const TRACE = +process.env.TRACE || 0, GAP = 0.02, REACH = 45, CELL = 8;
const from = new Map();
if (TRACE) {
  Error.stackTraceLimit = 12;
  for (const fn of ['quad', 'tri']) {
  const make = Geo.prototype[fn];
  Geo.prototype[fn] = function (...r) {
    const v = this.nv, out = make.apply(this, r);
    if (this.n[v * 3 + 1] > 0.99) {
      const s = new Error().stack.split('\n').slice(2).map((l) => l.match(/src\/([\w/.]+:\d+)/)?.[1]).filter((l) => l && !l.startsWith('geo'));
      for (let k = v; k < this.nv; k++) from.set(k, s.slice(0, TRACE).join('<'));
    }
    return out;
  };
  }
}
let bad = 0;
const inspect = (room) => {
  const { p, n, i, m } = room.g, grid = new Map(), key = (x, z) => x * 100003 + z;
  for (let t = 0; t < i.length; t += 3) {
    const a = i[t] * 3, b = i[t + 1] * 3, c = i[t + 2] * 3;
    if (n[a + 1] < 0.9999 || m[i[t] * 2] === 6) continue;
    const x0 = Math.min(p[a], p[b], p[c]), x1 = Math.max(p[a], p[b], p[c]), z0 = Math.min(p[a + 2], p[b + 2], p[c + 2]), z1 = Math.max(p[a + 2], p[b + 2], p[c + 2]);
    if ((x1 - x0) * (z1 - z0) < 0.5) continue;
    for (let x = Math.floor(x0 / CELL); x <= x1 / CELL; x++) for (let z = Math.floor(z0 / CELL); z <= z1 / CELL; z++) {
      const k = key(x, z);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(t);
    }
  }
  const seen = new Set(), hits = {};
  let samples = 0, fights = 0;
  for (const w of room.ways) for (let dx = -REACH; dx <= REACH; dx += 1.7) for (let dz = -REACH; dz <= REACH; dz += 1.7) {
    const gx = Math.round((w.p[0] + dx) / 1.7), gz = Math.round((w.p[2] + dz) / 1.7), id = key(gx, gz);
    if (seen.has(id)) continue;
    seen.add(id);
    const x = gx * 1.7 + 0.137, z = gz * 1.7 + 0.211, at = [];
    for (const t of grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || []) {
      const a = i[t] * 3, b = i[t + 1] * 3, c = i[t + 2] * 3;
      const d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / d, v = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / d;
      if (u > 1e-4 && v > 1e-4 && u + v < 1 - 1e-4) at.push([u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1], i[t]]);
    }
    samples++;
    at.sort((q, r) => r[0] - q[0]);
    for (let k = 1; k < at.length; k++) {
      if (at[k - 1][0] - at[k][0] > GAP || (k > 1 && at[k - 2][0] - at[k - 1][0] < 1.5 && at[k - 2][0] - at[k - 1][0] > GAP)) continue;
      fights++;
      const who = TRACE ? [from.get(at[k - 1][1]), from.get(at[k][1])].sort().join(' + ') : 'overlap';
      (hits[who] = hits[who] || [0, x.toFixed(0), at[k][0].toFixed(1), z.toFixed(0)])[0]++;
      break;
    }
  }
  return { samples, fights, hits };
};
let kind = '', count = 0;
const finalize = Room.prototype.finalize;
Room.prototype.finalize = function (...a) {
  if (count++ < want) {
    const r = inspect(this), share = r.fights / Math.max(1, r.samples);
    // a few stray samples are lapped joinery, not a floor
    if (r.fights > 15) bad++;
    console.log(`${kind} #${this.serial}: ${r.fights}/${r.samples} (${(share * 100).toFixed(2)}%)`, TRACE && r.fights ? Object.fromEntries(Object.entries(r.hits).filter((h) => h[1][0] > 2)) : '');
  }
  from.clear();
  return finalize.apply(this, a);
};
for (kind of kinds) {
  count = 0;
  const world = new World(new THREE.Scene(), { uTime: { value: 0 }, uProj: { value: 800 } }, seed, { only: kind });
  for (let k = 0; count < want && k < 20000; k++) world.update(0.5, 1);
}
if (bad) { console.error(`${bad} rooms have floors that will flicker`); process.exit(1); }
console.log('coplanar ok');
