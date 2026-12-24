// How the traveller's time divides between kinds of room, and how long the
// longest unbroken spell in plain tunnel is.
import * as THREE from 'three';
import { World } from '../src/world.js';

const seed = parseInt(process.argv[2] || '1'), N = parseInt(process.argv[3] || '120');
const w = new World(new THREE.Scene(), { uTime: { value: 0 }, uProj: { value: 800 } }, seed, {});
const t = {};
let plain = 0;
let total = 0, run = 0, worst = 0, stay = 0, cur = -1;
const longest = {};
while (w.currentRoom.serial < N) {
  w.update(0.25, 1);
  const n = w.currentRoom.name;
  if (w.currentRoom.serial !== cur) { cur = w.currentRoom.serial; stay = 0; }
  stay += 0.25;
  longest[n] = Math.max(longest[n] || 0, stay);
  t[n] = (t[n] || 0) + 0.25;
  total += 0.25;
  if (w.currentRoom.plain) plain += 0.25;
  run = w.currentRoom.plain ? run + 0.25 : 0;
  worst = Math.max(worst, run);
}
console.log(Object.entries(t).sort((a, b) => b[1] - a[1]).map(([n, s]) => `${n} ${((100 * s) / total).toFixed(0)}%`).join('  '));
console.log(`plain tunnel ${((100 * plain) / total).toFixed(1)}% of the time; longest spell ${worst.toFixed(0)} s`);
console.log('longest stay in one room: ' + Object.entries(longest).sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} ${v.toFixed(0)} s`).join('  '));
const STAY = 220; // at a walk
if (Math.max(...Object.values(longest)) > STAY) { console.log(`FAIL: more than ${STAY} s in one room`); process.exit(1); }
const LIMIT = 40; // at a walk
if (worst > LIMIT) { console.log(`FAIL: a plain spell longer than ${LIMIT} s`); process.exit(1); }
