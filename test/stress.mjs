import * as THREE from 'three';
import { World } from '../src/world.js';
const seed = parseInt(process.argv[2] || '1');
const N = parseInt(process.argv[3] || '120');
const shared = { uTime: { value: 0 }, uProj: { value: 800 } };
const scene = new THREE.Scene();
const w = new World(scene, shared, seed, { only: process.argv[4] || null });
const names = {}; let maxTris = 0, maxGen = 0, seen = new Set(), t = 0, lastSerial = -1, order = [];
let t0 = performance.now();
while (w.currentRoom.serial < N) {
  const g0 = performance.now();
  w.update(0.1, 1);
  t += 0.1;
  const c = w.cam;
  if (!isFinite(c.x + c.y + c.z)) throw new Error('NaN cam at room ' + w.currentRoom.name);
  for (const r of w.rooms) if (!seen.has(r.serial)) { seen.add(r.serial); names[r.name] = (names[r.name] || 0) + 1; maxTris = Math.max(maxTris, r.tris); order.push(r.name + ':' + Math.round(r.tris / 1000) + 'k'); }
  if (t > 100000) throw new Error('stuck');
}
console.log('seed', seed, 'ok; sim seconds', Math.round(t), 'wall ms', Math.round(performance.now() - t0), 'maxTris', maxTris, 'x', Math.round(w.cam.x), 'y', Math.round(w.cam.y));
console.log(JSON.stringify(names));
console.log(order.slice(0, 40).join(' '));
