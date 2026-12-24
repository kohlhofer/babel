// What grows and what hangs: every point finite, every normal a unit one, limbs wound
// outward, roots in the ground, cloth never above its pins or longer than it was cut.
// usage: node test/soft.mjs [seeds]
import { Geo, MAT } from '../src/geo.js';
import { RNG } from '../src/rng.js';
import { tree, snag, tuft, cypress, vines, hang } from '../src/rooms/soft.js';

const N = parseInt(process.argv[2] || '40', 10);
let bad = 0;
const fail = (s, what) => { if (bad++ < 20) console.log('seed', s, what); };
const make = (s, fn) => { const R = { g: new Geo(), rng: new RNG(s) }; fn(R); return R; };
const box = (g) => { let lo = 1e9, hi = -1e9; for (let i = 1; i < g.p.length; i += 3) { lo = Math.min(lo, g.p[i]); hi = Math.max(hi, g.p[i]); } return [lo, hi]; };
const sound = (s, name, g) => {
  if (!g.i.length) fail(s, `${name}: nothing there`);
  if (g.p.some((v) => !Number.isFinite(v)) || g.c.some((v) => !(v >= 0))) fail(s, `${name}: a point or colour is not a number`);
  if (g.i.some((k) => !(k >= 0 && k < g.nv))) fail(s, `${name}: a face without its corner`);
  for (let i = 0; i < g.n.length; i += 3) if (Math.abs(Math.hypot(g.n[i], g.n[i + 1], g.n[i + 2]) - 1) > 0.02) { fail(s, `${name}: a normal of the wrong length`); break; }
  // limbs are seen from outside only
  let out = 0, inn = 0;
  for (let t = 0; t < g.i.length; t += 3) {
    const [a, b, c] = [g.i[t], g.i[t + 1], g.i[t + 2]];
    if (g.m[a * 2] !== MAT.BARK) continue;
    const e = [0, 1, 2].map((k) => g.p[b * 3 + k] - g.p[a * 3 + k]), f = [0, 1, 2].map((k) => g.p[c * 3 + k] - g.p[a * 3 + k]);
    const d = (e[1] * f[2] - e[2] * f[1]) * g.n[a * 3] + (e[2] * f[0] - e[0] * f[2]) * g.n[a * 3 + 1] + (e[0] * f[1] - e[1] * f[0]) * g.n[a * 3 + 2];
    if (d > 0) out++; else if (d < -1e-7) inn++;
  }
  if (inn > out * 0.02) fail(s, `${name}: ${inn} of ${inn + out} faces of its limbs look inward`);
};
for (let s = 1; s <= N; s++) {
  for (const [name, fn] of Object.entries({ tree, snag, cypress, tuft })) {
    const g = make(s, (R) => fn(R, 3, 10, -7, 1)).g, [lo, hi] = box(g);
    sound(s, name, g);
    if (lo > 10.001 || lo < 8.8) fail(s, `${name}: its foot is at ${lo.toFixed(2)}, the ground at 10`);
    if (hi < 10.1 || hi > 32) fail(s, `${name}: its top is at ${hi.toFixed(2)}`);
  }
  const v = make(s, (R) => vines(R, [0, 20, 0], [30, 20, 0], 8, 1)).g, [vl, vh] = box(v);
  sound(s, 'vines', v);
  if (vl < 11 || vh > 20.3) fail(s, `vines: from ${vh.toFixed(2)} down to ${vl.toFixed(2)}`);
  const c = new Geo();
  hang(c, [0, 6, 0], [5, 6, 2], [2, 3, 0.5, 2.5], 0.12, () => [0.5, 0.4, 0.3]);
  const [cl, ch] = box(c);
  sound(s, 'cloth', c);
  if (ch > 6.001 || cl < 2.7) fail(s, `cloth: from ${ch.toFixed(2)} down to ${cl.toFixed(2)}`);
}
console.log(bad ? `${bad} faults` : 'soft ok');
process.exit(bad ? 1 : 0);
