// Nobody is home: no lit thing but the sky, no builder leaves the frame
// tilted, and every room carries the marks of its decay.
// usage: node test/abandoned.mjs [seed] [rooms]
import * as THREE from 'three';
import { World, Room } from '../src/world.js';

const seed = parseInt(process.argv[2] || '1', 10), want = parseInt(process.argv[3] || '40', 10);
const EMISSIVE = 6, bad = [], decay = {};
let rooms = 0;
const finalize = Room.prototype.finalize;
Room.prototype.finalize = function (...a) {
  const g = this.g, at = `${this.name} #${this.serial}`;
  rooms++;
  for (const k of ['crowd', 'walk', 'glow', 'spot']) if (typeof this[k] === 'function') bad.push(`${at}: room can still ${k}()`);
  if (g.stack.length || g.M.some((v, i) => Math.abs(v - (i % 5 ? 0 : 1)) > 1e-9)) bad.push(`${at}: frame left moved`);
  let warm = 0, nan = 0;
  for (let v = 0; v < g.nv; v++) {
    // daylight is near white; lamplight was orange
    if (g.m[v * 2] === EMISSIVE && g.c[v * 3 + 2] < g.c[v * 3] * 0.72) warm++;
    if (!Number.isFinite(g.p[v * 3] + g.p[v * 3 + 1] + g.p[v * 3 + 2])) nan++;
  }
  if (warm) bad.push(`${at}: ${warm} lamplit vertices`);
  if (nan) bad.push(`${at}: ${nan} broken vertices`);
  if (this.falls.length) decay[this.name] = (decay[this.name] || 0) + this.falls.length;
  return finalize.apply(this, a);
};
const world = new World(new THREE.Scene(), { uTime: { value: 0 }, uProj: { value: 800 } }, seed);
for (let k = 0; rooms < want && k < 200000; k++) world.update(0.5, 1);
if (rooms < want) bad.push(`only ${rooms} of ${want} rooms were built`);
if (!Object.keys(decay).length) bad.push('no roof has fallen in anywhere');
console.log(`seed ${seed}: ${rooms} rooms, roofs fallen in:`, decay);
if (bad.length) { console.error(bad.slice(0, 20).join('\n')); process.exit(1); }
console.log('abandoned ok');
