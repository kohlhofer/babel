// Walks the path of many generated rooms and measures how close the
// traveller's eye comes to any surface. Flags rooms where it would clip.
import * as THREE from 'three';
import { World, Room } from '../src/world.js';

const seed = parseInt(process.argv[2] || '1');
const N = parseInt(process.argv[3] || '40');
const only = process.argv[4] || null;
const LIMIT = 1.2; // metres; the nearest things are parapets on steep stairs
const results = [];

function ptTri(p, a, b, c) {
  // squared distance from point to triangle (Ericson)
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
  const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let q;
  if (d1 <= 0 && d2 <= 0) q = a;
  else {
    const bpx = p[0] - b[0], bpy = p[1] - b[1], bpz = p[2] - b[2];
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) q = b;
    else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); q = [a[0] + abx * v, a[1] + aby * v, a[2] + abz * v]; }
      else {
        const cpx = p[0] - c[0], cpy = p[1] - c[1], cpz = p[2] - c[2];
        const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) q = c;
        else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); q = [a[0] + acx * w, a[1] + acy * w, a[2] + acz * w]; }
          else {
            const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); q = [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]; }
            else { const dn = 1 / (va + vb + vc), v = vb * dn, w = vc * dn; q = [a[0] + abx * v + acx * w, a[1] + aby * v + acy * w, a[2] + abz * v + acz * w]; }
          }
        }
      }
    }
  }
  return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
}

const fin = Room.prototype.finalize;
Room.prototype.finalize = function (shared) {
  const P = this.g.p, I = this.g.i, W = this.ways;
  // sample the path
  const S = [];
  for (let k = 0; k < W.length - 1; k++) {
    const a = W[k].p, b = W[k + 1].p, d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.ceil(d / 2));
    for (let i = 0; i < n; i++) { const t = i / n; S.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
  }
  const R = 4;
  let min = 1e9, at = null, tri = null;
  // bucket samples along z for speed
  const zmin = Math.min(...S.map((s) => s[2])), cell = 16, buckets = new Map();
  S.forEach((s) => { const k = Math.floor((s[2] - zmin) / cell); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(s); });
  for (let t = 0; t < I.length; t += 3) {
    const a = [P[I[t] * 3], P[I[t] * 3 + 1], P[I[t] * 3 + 2]], b = [P[I[t + 1] * 3], P[I[t + 1] * 3 + 1], P[I[t + 1] * 3 + 2]], c = [P[I[t + 2] * 3], P[I[t + 2] * 3 + 1], P[I[t + 2] * 3 + 2]];
    const z0 = Math.min(a[2], b[2], c[2]) - R, z1 = Math.max(a[2], b[2], c[2]) + R;
    const x0 = Math.min(a[0], b[0], c[0]) - R, x1 = Math.max(a[0], b[0], c[0]) + R, y0 = Math.min(a[1], b[1], c[1]) - R, y1 = Math.max(a[1], b[1], c[1]) + R;
    for (let k = Math.floor((z0 - zmin) / cell); k <= Math.floor((z1 - zmin) / cell); k++) {
      const bk = buckets.get(k);
      if (!bk) continue;
      for (const s of bk) {
        if (s[0] < x0 || s[0] > x1 || s[1] < y0 || s[1] > y1 || s[2] < z0 || s[2] > z1) continue;
        const d = ptTri(s, a, b, c);
        if (d < min) { min = d; at = s; tri = [x0 + R, y0 + R, z0 + R, x1 - R, y1 - R, z1 - R, this.g.m[I[t] * 2]]; this.__v = [a, b, c]; }
      }
    }
  }
  if (process.env.DBG && Math.sqrt(min) < LIMIT) console.log('DBG', this.name, this.serial, JSON.stringify(this.__v.map((v) => v.map((n) => +n.toFixed(1)))), 'ways', JSON.stringify(W.map((w) => w.p.map((n) => +n.toFixed(1)))));
  results.push({ name: this.name, serial: this.serial, min: Math.sqrt(min), at, tri });
  return fin.call(this, shared);
};

const w = new World(new THREE.Scene(), { uTime: { value: 0 }, uProj: { value: 800 } }, seed, { only, startX: process.env.X ? parseFloat(process.env.X) : null });
while (w.currentRoom.serial < N) w.update(0.25, 1);
const by = {};
for (const r of results) { (by[r.name] = by[r.name] || []).push(r.min); }
let bad = 0;
for (const [n, v] of Object.entries(by)) console.log(n.padEnd(10), 'rooms', String(v.length).padStart(3), 'min clearance', Math.min(...v).toFixed(2), 'median', v.sort((a, b) => a - b)[v.length >> 1].toFixed(2));
for (const r of results) if (r.min < LIMIT) { bad++; console.log('  TIGHT', r.name, '#' + r.serial, r.min.toFixed(2), 'at', r.at.map((v) => v.toFixed(1)).join(','), 'tri bbox', r.tri.map((v) => v.toFixed(1)).join(',')); }
console.log(bad ? `${bad} rooms under ${LIMIT} m` : `all ${results.length} rooms clear by at least ${LIMIT} m`);
process.exit(bad ? 1 : 0);
