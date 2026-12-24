// Nothing hangs in the air: every piece touches something that in the end touches
// the building, and every upright shaft stands on something.
// usage: node test/standing.mjs [seed] [rooms per kind] [kind,kind,...]
import * as THREE from 'three';
import { World, Room } from '../src/world.js';
import { Geo, MAT } from '../src/geo.js';

const seed = parseInt(process.argv[2] || '1', 10), want = parseInt(process.argv[3] || '2', 10);
const kinds = (process.argv[4] || 'hall,city,garden,stairhall,works,cistern,summit,exterior,well,spiral,vault,gallery,canyon,loggia').split(',');
Error.stackTraceLimit = 14;
let pieces = [], depth = 0;
for (const fn of ['quad', 'tri', 'box', 'cyl', 'roof', 'arch', 'wall', 'sweep', 'blob', 'beam', 'chunk', 'lathe', 'crown', 'limb', 'cloth']) {
  const make = Geo.prototype[fn];
  Geo.prototype[fn] = function (...a) {
    const v = this.nv, i = this.i.length;
    depth++;
    const out = make.apply(this, a);
    if (--depth === 0 && this.nv > v) {
      const src = new Error().stack.split('\n').slice(2).map((l) => l.match(/src\/(?:rooms\/)?([\w/.]+:\d+)/)?.[1]).filter((l) => l && !l.startsWith('geo')).slice(0, 3).join(' < ');
      pieces.push({ g: this, fn, v0: v, v1: this.nv, i0: i, i1: this.i.length, src });
    }
    return out;
  };
}
const LOOSE = new Set([MAT.FOLIAGE, MAT.WATER, MAT.EMISSIVE]);
let bad = 0, kind = '';
const total = {};
const finalize = Room.prototype.finalize;
Room.prototype.finalize = function (...args) {
  const g = this.g, { p, n, i: I, m } = g, L = pieces.filter((q) => q.g === g && q.v1 <= g.nv);
  pieces = [];
  if (count++ < want) {
    for (const q of L) {
      const b = (q.b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
      for (let v = q.v0; v < q.v1; v++) for (let k = 0; k < 3; k++) { const c = p[v * 3 + k]; if (c < b[k]) b[k] = c; if (c > b[k + 3]) b[k + 3] = c; }
      q.size = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]); q.up = -1; q.mat = m[q.v0 * 2];
    }
    // what touches what
    const root = (q) => { while (q.up !== -1) { if (q.up.up !== -1) q.up = q.up.up; q = q.up; } return q; };
    const E = 0.13, gap = (a, b) => ([MAT.WOOD, MAT.BARK].includes(a.mat) || [MAT.WOOD, MAT.BARK].includes(b.mat) ? 0.3 : E), touch = (a, b, e = gap(a, b)) => a.b[0] < b.b[3] + e && a.b[3] > b.b[0] - e && a.b[1] < b.b[4] + e && a.b[4] > b.b[1] - e && a.b[2] < b.b[5] + e && a.b[5] > b.b[2] - e;
    const join = (a, b) => { const x = root(a), y = root(b); if (x !== y) x.up = y; };
    const CELL = 8, grid = new Map(), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512), big = L.filter((q) => q.size > 48), small = L.filter((q) => q.size <= 48);
    for (const q of small) for (let x = Math.floor((q.b[0] - 0.3) / CELL); x <= (q.b[3] + 0.3) / CELL; x++) for (let y = Math.floor((q.b[1] - 0.3) / CELL); y <= (q.b[4] + 0.3) / CELL; y++) for (let z = Math.floor((q.b[2] - 0.3) / CELL); z <= (q.b[5] + 0.3) / CELL; z++) {
      const k = key(x, y, z); let c = grid.get(k); if (!c) grid.set(k, (c = []));
      for (const o of c) if (root(o) !== root(q) && touch(o, q)) join(o, q);
      c.push(q);
    }
    for (const q of big) for (const o of L) if (o !== q && root(o) !== root(q) && touch(o, q)) join(o, q);
    const groups = new Map();
    for (const q of L) { const r = root(q); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(q); }
    const main = [...groups.values()].sort((a, b) => b.length - a.length)[0], hits = {}, note = (what, q) => { const s = `${what} ${q.src}`; (hits[s] = hits[s] || { n: 0, at: q.b.map((v) => +v.toFixed(1)) }).n++; };
    const wet = this.mirror; // what stands in water stands on a bed nobody sees
    for (const c of groups.values()) if (c !== main && !(wet !== null && c.some((q) => q.b[1] < wet + 0.3)) && c.some((q) => !LOOSE.has(q.mat) && q.size > (q.fn === 'chunk' ? 1.8 : 0.5))) note('FLOATS', c.reduce((a, b) => (a.size > b.size ? a : b)));
    // shafts: is there anything under the foot of them?
    const cells = new Map(), ck = (x, z) => x * 65537 + z;
    const shafts = L.filter((q) => (q.fn === 'lathe' || q.fn === 'cyl' || q.fn === 'box') && !LOOSE.has(q.mat) && q.mat !== MAT.WOOD && q.b[4] - q.b[1] > 2 && q.b[4] - q.b[1] > 2.2 * Math.max(q.b[3] - q.b[0], q.b[5] - q.b[2]) && Math.max(q.b[3] - q.b[0], q.b[5] - q.b[2]) < 5 && Math.min(q.b[3] - q.b[0], q.b[5] - q.b[2]) > 0.25);
    for (const q of shafts) for (let x = Math.floor(q.b[0] / 4); x <= q.b[3] / 4; x++) for (let z = Math.floor(q.b[2] / 4); z <= q.b[5] / 4; z++) cells.set(ck(x, z), []);
    for (const q of L) for (let t = q.i0; t < q.i1; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      if (n[a + 1] < 0.3) continue;
      const x0 = Math.floor(Math.min(p[a], p[b], p[c]) / 4), x1 = Math.max(p[a], p[b], p[c]) / 4, z0 = Math.floor(Math.min(p[a + 2], p[b + 2], p[c + 2]) / 4), z1 = Math.max(p[a + 2], p[b + 2], p[c + 2]) / 4;
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = cells.get(ck(x, z)); if (k) k.push(t, q); }
    }
    for (const q of shafts) {
      const y = q.b[1], cx = (q.b[0] + q.b[3]) / 2, cz = (q.b[2] + q.b[5]) / 2, rx = (q.b[3] - q.b[0]) / 2, rz = (q.b[5] - q.b[2]) / 2;
      // the foot below the way's own floor by a lot is out of sight in the cloud
      let held = false;
      for (let k = 0; k < 17 && !held; k++) {
        const a = (k % 8) * 0.7854, f = k === 16 ? 0 : k < 8 ? 0.9 : 0.5, x = cx + Math.cos(a) * rx * f, z = cz + Math.sin(a) * rz * f, C = cells.get(ck(Math.floor(x / 4), Math.floor(z / 4))) || [];
        for (let j = 0; j < C.length && !held; j += 2) {
          if (C[j + 1] === q) continue;
          const t = C[j], A = I[t] * 3, B = I[t + 1] * 3, D = I[t + 2] * 3, d = (p[B + 2] - p[D + 2]) * (p[A] - p[D]) + (p[D] - p[B]) * (p[A + 2] - p[D + 2]);
          if (Math.abs(d) < 1e-9) continue;
          const u = ((p[B + 2] - p[D + 2]) * (x - p[D]) + (p[D] - p[B]) * (z - p[D + 2])) / d, w = ((p[D + 2] - p[A + 2]) * (x - p[D]) + (p[A] - p[D]) * (z - p[D + 2])) / d;
          if (u < -1e-3 || w < -1e-3 || u + w > 1.001) continue;
          const h = u * p[A + 1] + w * p[B + 1] + (1 - u - w) * p[D + 1];
          held = h > y - 0.45 && h < q.b[4] - 0.3;
        }
      }
      // or a block whose top was left out because the shaft covers it
      if (!held) held = L.some((o) => o !== q && (o.fn === 'box' || o.fn === 'cyl' || o.fn === 'lathe') && o.b[0] < cx + rx * 0.6 && o.b[3] > cx - rx * 0.6 && o.b[2] < cz + rz * 0.6 && o.b[5] > cz - rz * 0.6 && o.b[1] < y - 0.05 && o.b[4] > y - 0.3);
      if (!held && wet !== null && y < wet + 0.3) held = true;
      if (!held) note('STANDS ON NOTHING', q);
    }
    const all = Object.entries(hits);
    // a stone or a rag come loose on its own is not a fault of building; a shaft or a cluster of them is
    if (all.some(([s, h]) => s.startsWith('STANDS') || h.n > 1)) bad++;
    for (const [s, h] of all) { const t = (total[s] = total[s] || { n: 0, in: new Set(), at: h.at }); t.n += h.n; t.in.add(`${this.name} #${this.serial}`); }
  }
  return finalize.apply(this, args);
};
let count = 0;
for (kind of kinds) {
  count = 0; pieces = [];
  const world = new World(new THREE.Scene(), { uTime: { value: 0 }, uProj: { value: 800 } }, seed, { only: kind });
  for (let k = 0; count < want && k < 200000; k++) world.update(0.5, 6);
}
for (const [s, t] of Object.entries(total).sort((a, b) => b[1].n - a[1].n)) console.log(String(t.n).padStart(4), s, '| in', [...t.in].slice(0, 3).join(', '), '| e.g.', t.at.join(' '));
if (bad) { console.error(`${bad} rooms with something hanging in the air`); process.exit(1); }
console.log('standing ok');
