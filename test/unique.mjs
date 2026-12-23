// Never repeats: no two rooms, within a journey or across journeys, are the same.
import * as THREE from 'three';
import { World, Room } from '../src/world.js';

const seeds = (process.argv[2] || '1,2,3,4').split(',').map(Number), N = parseInt(process.argv[3] || '150');
const seen = new Map();
let rooms = 0, dup = 0, journey = null;
const order = {};
const fin = Room.prototype.finalize;
Room.prototype.finalize = function (shared) {
  // fingerprint of the built geometry
  const P = this.g.p;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < P.length; i++) { h ^= Math.round(P[i] * 1000) | 0; h = Math.imul(h, 16777619) >>> 0; }
  const key = `${this.name}:${P.length}:${h}`;
  rooms++;
  if (seen.has(key)) { dup++; console.log('REPEAT', key, 'in', journey, 'and', seen.get(key)); } else seen.set(key, journey);
  order[journey].push(this.name);
  return fin.call(this, shared);
};
for (const seed of seeds) {
  journey = `seed ${seed}`;
  order[journey] = [];
  const w = new World(new THREE.Scene(), { uTime: { value: 0 }, uProj: { value: 800 } }, seed, {});
  while (w.currentRoom.serial < N) w.update(0.25, 1);
}
// no journey falls into a cycle: look for any run of 6 room kinds that recurs back to back
let cycles = 0;
for (const [j, o] of Object.entries(order)) for (let i = 0; i + 12 <= o.length; i++) if (o.slice(i, i + 6).join() === o.slice(i + 6, i + 12).join()) { cycles++; console.log('CYCLE in', j, 'at room', i); }
console.log(`${rooms} rooms over ${seeds.length} journeys: ${dup} identical, ${cycles} repeating runs`);
process.exit(dup || cycles ? 1 : 0);
