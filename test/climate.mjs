// The day turns without a jump, the weather comes and goes, whoever enters a great
// room stops to look at it, and what happens on the way keeps to its own rules.
// usage: node test/climate.mjs [seed] [rooms]
import * as THREE from 'three';
import { World } from '../src/world.js';
import { Happenings } from '../src/happen.js';
import { hourTone } from '../src/climate.js';

const seed = parseInt(process.argv[2] || '1', 10), N = parseInt(process.argv[3] || '60', 10), bad = [];

// round the clock, midnight and dawn included
let jump = 0;
for (let k = 0; k < 2000; k++) {
  const a = hourTone(k / 2000), b = hourTone((k + 1) / 2000);
  for (const f of ['key', 'amb', 'fog', 'day']) for (let c = 0; c < 3; c++) jump = Math.max(jump, Math.abs(a[f][c] - b[f][c]));
  jump = Math.max(jump, Math.abs(a.night - b.night));
}
if (jump > 0.02) bad.push(`the light jumps by ${jump.toFixed(3)} within a two-thousandth of a day`);

const world = new World(new THREE.Scene(), { uTime: { value: 0 }, uProj: { value: 800 } }, seed, {});
const heard = {}, happen = new Happenings(seed, (what) => { heard[what] = (heard[what] || 0) + 1; });
const airs = {}, stops = { big: 0, stood: 0 }, dt = 0.05, flashes = [];
let cur = null, slowest = 9, hours = 0, last = null, was = 0, rising = false, lampNights = 0, nearest = 1e9, day = 0;
while (world.currentRoom.serial < N) {
  world.update(dt, 1);
  const room = world.currentRoom, at = world.attr(world.u);
  if (room !== cur) {
    if (cur && cur.big) { stops.big++; if (slowest < 0.45) stops.stood++; }
    cur = room; slowest = 9; airs[room.climate.air] = (airs[room.climate.air] || 0) + 1;
    cur.big = !['vault', 'gallery', 'canyon', 'loggia'].includes(room.name);
    if (last !== null) hours += (room.climate.hour - last + 1) % 1;
    last = room.climate.hour;
  }
  if (at.awe > 0.9) slowest = Math.min(slowest, world.speed);
  happen.update(dt, world, room);
  if (!(happen.flash >= 0 && happen.flash <= 1)) bad.push(`flash of ${happen.flash}`);
  if (happen.flash > was + 0.01) { if (!rising) flashes.push(happen.t); rising = true; } else rising = false;
  was = happen.flash;
  const [mine, other] = world.lamps;
  if (other.on > 0.1) {
    lampNights++;
    nearest = Math.min(nearest, Math.hypot(other.x - world.cam.x, other.z - world.cam.z));
    day = room.tone.night < 0.3 ? day + dt : 0; // it takes a moment to go out
    if (day > 2.5) bad.push(`the other lamp burns by day in ${room.name} #${room.serial}`);
  } else day = 0;
  for (const l of [mine, other]) if (!Number.isFinite(l.on + l.x + l.y + l.z)) bad.push('a lamp is nowhere');
  if (bad.length > 10) break;
}
for (const a of ['clear', 'rain', 'snow']) if (!airs[a]) bad.push(`no ${a} weather in ${N} rooms`);
if (hours < 1) bad.push(`only ${hours.toFixed(2)} of a day went by`);
if (stops.stood < stops.big * 0.8) bad.push(`stood still in ${stops.stood} of ${stops.big} great rooms`);
for (const w of ['tremor', 'bell', 'thunder', 'wings', 'strike']) if (!heard[w]) bad.push(`${w} never happened`);
if (!lampNights) bad.push('nobody else was ever about');
for (let k = 3; k < flashes.length; k++) if (flashes[k] - flashes[k - 3] < 1) bad.push('more than three flashes in a second');
console.log(`${(happen.t / 60).toFixed(0)} min, ${hours.toFixed(1)} days, weather`, airs, `stood in ${stops.stood} of ${stops.big} great rooms`, heard, `other lamp never nearer than ${nearest.toFixed(0)} m`);
if (bad.length) { console.error([...new Set(bad)].slice(0, 20).join('\n')); process.exit(1); }
console.log('climate ok');
