// Footfalls and echoes: every surface has a sound of its own, nothing clips or
// runs on, bigger rooms ring longer, open air hardly at all; and a walker takes
// steps at a walker's rhythm, on what is really underfoot.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { footfall, answer, acoustics, TAILS } from '../src/steps.js';
import { SURF } from '../src/walk.js';
import { World } from '../src/world.js';
import { RNG } from '../src/rng.js';

const rng = new RNG(5), rnd = () => rng.f(), RATE = 44100;
const bright = {};
for (const [name, s] of Object.entries(SURF)) {
  const d = footfall(s, RATE, rnd);
  let peak = 0, cross = 0, energy = 0, tail = 0;
  d.forEach((v, i) => { assert.ok(Number.isFinite(v)); peak = Math.max(peak, Math.abs(v)); if (i && v * d[i - 1] < 0) cross++; energy += v * v; if (i > d.length * 0.9) tail += v * v; });
  assert.ok(peak > 0.3 && peak <= 0.85, `${name} peak ${peak}`);
  assert.ok(tail < energy * 0.001, `${name} runs on`);
  bright[name] = cross;
}
assert.ok(bright.grit > bright.stone && bright.stone > bright.wood, `chips are brighter than bare stone, boards duller: ${JSON.stringify(bright)}`);
for (const T of TAILS) {
  const d = answer(T, 8000, rnd), half = d.length >> 1, e = (a, b) => d.slice(a, b).reduce((q, v) => q + v * v, 0);
  assert.ok(Math.abs(e(0, d.length) - 1) < 1e-3);
  assert.ok(e(half, d.length) < 0.02, 'dies away');
}
const wet = (a) => a.mix.reduce((q, v) => q + v, 0), nook = acoustics(4, 0), nave = acoustics(40, 0), air = acoustics(40, 0.6);
assert.ok(nave.T > nook.T * 4 && wet(nave) > wet(nook) && nave.echo > 0 && nook.echo === 0);
assert.ok(wet(air) < wet(nave) * 0.4);

const w = new World(new THREE.Scene(), { uTime: { value: 0 }, uProj: { value: 800 } }, 3, {}), seen = {}, size = {};
let t = 0, n = 0, sway = 0;
w.onStep = (s) => { n++; seen[s.surf] = (seen[s.surf] || 0) + 1; const r = w.currentRoom.name; (size[r] ||= []).push(acoustics(s.size, s.open).T); assert.ok(s.size > 0 && s.open >= 0 && s.open <= 1); };
while (w.currentRoom.serial < 9) { w.update(1 / 30, 1); t += 1 / 30; sway = Math.max(sway, Math.hypot(w.eye.x - w.cam.x, w.eye.y - w.cam.y, w.eye.z - w.cam.z)); }
assert.ok(n / t > 1.3 && n / t < 2.2, `${(n / t).toFixed(2)} steps a second`);
assert.ok(sway > 0.01 && sway < 0.06, `sway ${sway}`);
assert.ok(Object.keys(seen).length >= 4, `surfaces met ${JSON.stringify(seen)}`);
const still = w.stride;
for (let k = 0; k < 300; k++) w.update(1 / 30, 0);
const rest = w.stride; w.update(1 / 30, 0);
assert.ok(rest - still < 4 && w.stride === rest && w.gait < 0.01, 'stands still when stopped');
console.log(`steps ok: ${(n / t).toFixed(2)} a second, on ${JSON.stringify(seen)}, tails`, Object.entries(size).map(([k, v]) => `${k} ${Math.min(...v).toFixed(1)}-${Math.max(...v).toFixed(1)} s`).join(', '));
