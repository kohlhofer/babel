// The way is walkable: floor under every step, no step higher than a tread, no
// flight that stops short of the next, head and shoulders clear, and doorways
// that hand over from one room to the next without a jolt.
// usage: node test/walk.mjs [seed] [rooms per kind] [kind,kind,...]
import * as THREE from 'three';
import { World, Room } from '../src/world.js';

const seed = parseInt(process.argv[2] || '1', 10), want = parseInt(process.argv[3] || '3', 10);
const kinds = (process.argv[4] || 'hall,city,garden,stairhall,works,cistern,summit,exterior,well,spiral,vault,gallery,canyon,loggia').split(',');
const TREAD = 0.3, STEEP = 0.72, shared = () => ({ uTime: { value: 0 }, uProj: { value: 800 } });
let bad = 0, kind = '';
const fail = (m) => { bad++; console.log('  FAIL', m); };
const finalize = Room.prototype.finalize;
Room.prototype.finalize = function (...a) {
  const S = this.steps, T = this.treads, at = (i) => `${S[i].x.toFixed(1)},${S[i].y.toFixed(1)},${S[i].z.toFixed(1)}`, name = `${this.name} #${this.serial}`;
  let jump = 0, ji = 0, steep = 0, si = 0;
  for (let i = 1; i < T.length; i++) { const d = Math.abs(T[i] - T[i - 1]); if (d > jump) { jump = d; ji = i; } if (Math.abs(S[i].slope) > steep) { steep = Math.abs(S[i].slope); si = i; } }
  if (this.bare.length) fail(`${name}: nothing underfoot at ${this.bare.length} points, first ${this.bare[0].map((v) => v.toFixed(1))}`);
  if (jump > TREAD) fail(`${name}: a step of ${jump.toFixed(2)} m at ${at(ji)}`);
  if (steep > STEEP) fail(`${name}: a slope of ${steep.toFixed(2)} at ${at(si)}`);
  (stats[this.name] = stats[this.name] || { rooms: 0, jump: 0, steep: 0, s: [], surf: new Set() }).rooms++;
  const q = stats[this.name];
  q.jump = Math.max(q.jump, jump); q.steep = Math.max(q.steep, steep); q.s.push(S.reduce((t, s) => t + 0.25 / s.speed, 0));
  for (const s of S) q.surf.add(s.surf);
  return finalize.apply(this, a);
};
const stats = {};
for (kind of kinds) {
  const world = new World(new THREE.Scene(), shared(), seed, { only: kind });
  for (let k = 0; ((stats[kind] || {}).rooms || 0) < want && k < 200000; k++) world.update(0.5, 4);
}
for (const [n, q] of Object.entries(stats)) console.log(n.padEnd(10), 'rooms', q.rooms, 'highest step', q.jump.toFixed(2), 'steepest', q.steep.toFixed(2), 'seconds', q.s.map((v) => v.toFixed(0)).join(' '), 'surfaces', [...q.surf].sort().join(''));

// at sixty frames a second the walker moves by the same small amount from one frame to the next, doors included
{
  const w = new World(new THREE.Scene(), shared(), seed, {}), p = { ...w.cam };
  let last = null, worst = 0, where = '', from = 0;
  while (w.currentRoom.serial < 8) {
    w.update(1 / 60, 1);
    const v = [w.cam.x - p.x, w.cam.y - p.y, w.cam.z - p.z];
    Object.assign(p, w.cam);
    if (last && from++ > 5) { const d = Math.hypot(v[0] - last[0], v[1] - last[1], v[2] - last[2]) * 60; if (d > worst) { worst = d; where = `${w.currentRoom.name} #${w.currentRoom.serial} z ${w.cam.z.toFixed(1)}`; } }
    last = v;
  }
  console.log(`largest change of speed between two frames ${worst.toFixed(3)} m/s, in ${where}`);
  if (worst > 0.25) fail('the walk jolts');
}
// and it is a climb: most rooms leave the walker higher than they found them
{
  const w = new World(new THREE.Scene(), shared(), seed, {}), at = [];
  while (w.currentRoom.serial < 40) { w.update(0.25, 6); at[w.currentRoom.serial] ??= w.currentRoom.origin.y; }
  let up = 0, down = 0;
  for (let k = 1; k < at.length; k++) { const d = at[k] - at[k - 1]; if (d > 0.5) up++; else if (d < -0.5) down++; }
  console.log(`40 rooms: ${up} lead up, ${down} down, ${Math.round(at[at.length - 1] - at[0])} m climbed`);
  if (up < 24 || down > 7) fail('not much of a climb');
}
if (bad) { console.error(`${bad} faults`); process.exit(1); }
console.log('walk ok');
