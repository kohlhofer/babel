// The cisterns: low endless forests of columns standing in black water.
import { MAT, Geo } from '../geo.js';
import { clamp } from '../rng.js';
import { TH, MAX, upward, PORTAL, palette, mood, shell, road, fitX, driftX, aisleRoute, scaffold } from './common.js';
import { ringArch } from './arch.js';
import { skyHole, shack, rubble, leavings } from './ruin.js';

export function* cistern(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  mood(R, rng.pick(['dusk', 'blue', 'dusk', 'green']));
  R.fog[3] = 1 / rng.r(230, 380);
  const W = rng.r(100, MAX.w), H = rng.r(25, 36), L = rng.r(120, 190);
  let [x0, x1] = fitX(R, -W * rng.r(0.35, 0.65), 0);
  x1 = x0 + W;
  [x0, x1] = fitX(R, x0, x1);
  const water = -rng.r(1.8, 3.2);
  const y1 = H + water, za = -TH, zb = -L + TH;
  const sx = rng.r(12, 18), sz = rng.r(12, 18);
  const ei = clamp(Math.round(driftX(R, 60) / sx), Math.ceil((x0 + 14) / sx), Math.floor((x1 - 14) / sx));
  const exX = ei * sx;
  const exY = upward(rng) > 0 ? rng.r(1.5, Math.min(5.5, y1 - 19.5)) : 0;
  R.exit = [exX, exY, -L];
  R.speed = 8;
  const g0v = g.nv, g0i = g.i.length;
  shell(R, { x0, x1, y0: water, y1, L, bay: rng.r(10, 16), floor: false, plain: true, beams: false });
  yield;

  // causeway just above the water, with one or two turns
  const nz = Math.max(4, Math.floor((L - 2 * TH) / sz)), szz = (L - 2 * TH) / nz;
  const zc = za - rng.i(2, nz - 2) * szz;
  // wide steps across the columns: three or four bays at a time
  const st = rng.i(2, 3), rt = aisleRoute(rng, Math.round(ei / st), Math.ceil((x0 + 14) / (sx * st)), Math.floor((x1 - 14) / (sx * st)), 2, nz - 2);
  const pts = [[0, 0, za]];
  if (rt && ei % st === 0) {
    let x = 0;
    for (const [v, j] of rt) { const z = za - j * szz; pts.push([x, 0, z, { pitch: -0.1 }], [v * st * sx, 0, z, { pitch: -0.1 }]); x = v * st * sx; }
  } else {
    pts.push([0, 0, zc, { pitch: -0.12 }]);
    if (exX !== 0) pts.push([exX, 0, zc, { pitch: -0.1, yaw: 0.3 }]);
  }
  if (exY) pts.push([exX, 0, zb + 17], [exX, exY, zb + 3]);
  pts.push([exX, exY, zb]);
  road(R, pts, { floorY: water - 0.3, width: 6, speed: 8, pier: sz, lamps: 34 });
  R.ways.unshift({ p: [0, PORTAL.eye, 0], speed: 8, yaw: 0, pitch: 0, wander: 1 });
  R.way(exX, exY + PORTAL.eye, -L);
  yield;

  // the columns
  const cr = rng.r(0.9, 1.5), style = rng.i(0, 2);
  const capH = cr * 1.4;
  let n = 0, rings = 90;
  for (let x = Math.ceil((x0 + cr * 2) / sx - 0.5) * sx + sx * 0.5; x < x1 - cr * 2; x += sx) {
    for (let j = 0; j < nz; j++) {
      const z = za - (j + 0.5) * szz;
      if (style === 1) g.box(x - cr, water - 1, z - cr, x + cr, y1 - capH, z + cr, R.stone, MAT.MASONRY, 0.5, { skip: 'ny,py' });
      else g.lathe(x, z, [[cr * 1.2, water - 1], [cr * 1.2, water + 0.9], [cr, water + 1.3], [cr * 0.9, y1 - capH - 0.5], [cr * 1.05, y1 - capH - 0.35], [cr * 1.4, y1 - capH]], style === 2 ? 20 : 12, R.stone, MAT.MASONRY, 0.5, style === 2 ? 0.1 : 0);
      g.box(x - cr * 1.5, y1 - capH, z - cr * 1.5, x + cr * 1.5, y1, z + cr * 1.5, R.trim, MAT.MASONRY, 0.5, { skip: 'py' });
      g.box(x - cr * 1.3, water - 1, z - cr * 1.3, x + cr * 1.3, water + 0.6, z + cr * 1.3, R.trim, MAT.MASONRY, 0.5, { skip: 'ny' });
    }
    // shallow arches from capital to capital
    g.push();
    g.translate(x, 0, za);
    g.rotY(Math.PI / 2);
    for (let j = 0; j < nz - 1; j++) g.arch((j + 0.5) * szz + cr, (j + 1.5) * szz - cr, y1 - capH - szz * 0.16, szz * 0.16, y1, -cr * 0.8, cr * 0.8, R.stone, MAT.MASONRY, 0.5, 8), Math.abs(x) < sx * 3 && rings-- > 0 && [0, 1].forEach((q) => { g.push(); if (q) g.rotY(Math.PI); const a = (j + 0.5) * szz + cr, b = (j + 1.5) * szz - cr; ringArch(g, (q ? -1 : 1) * (a + b) / 2, y1 - capH - szz * 0.16, (b - a) / 2, szz * 0.16, 0.7, cr * 0.8, 0.25, 9, R.trim); g.pop(); });
    g.pop();
    if (++n % 3 === 0) yield;
  }
  // boats: swamped, or sunk to the gunwale at a pier
  for (let k = rng.i(5, 12); k > 0; k--) {
    const bx = Math.round(rng.r(x0 + 30, x1 - 30) / sx) * sx, bz = za - Math.round(rng.r(1, nz - 1)) * szz + rng.r(-5, 5);
    if (!R.clear(bx, water + 2, bz, 8)) continue;
    g.push();
    g.translate(bx, water - 0.15, bz);
    g.rotY(rng.r(0, 3.14)); g.rotZ(rng.r(-0.5, 0.5)); g.rotX(rng.r(-0.16, 0.16));
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const w = (t) => 1.05 * Math.sqrt(Math.max(0, 1 - t * t * 0.96)), a = -1 + i / 3, b = a + 1 / 3;
      const A = [s * w(a), 0.55 + 0.25 * a * a, a * 3.4], B = [s * w(b), 0.55 + 0.25 * b * b, b * 3.4], C = [s * w(b) * 0.6, -0.3, b * 3.1], D = [s * w(a) * 0.6, -0.3, a * 3.1];
      if (rng.chance(0.88)) { g.quad(A, B, C, D, R.wood, MAT.WOOD); g.quad(B, A, D, C, R.wood, MAT.WOOD); }
      g.beam(A, B, 0.06, R.wood);
    }
    for (const t of [-0.4, 0.3]) g.box(-0.95, 0.3, t * 3.4 - 0.14, 0.95, 0.36, t * 3.4 + 0.14, R.wood, MAT.WOOD);
    g.pop();
  }
  // the keepers' huts, on decks slung round the piers
  for (let k = rng.i(3, 6), q = 0; k > 0 && q < 40; q++) {
    const px = (Math.round(rng.r(x0 + 30, x1 - 30) / sx - 0.5) + 0.5) * sx, pz = za - (rng.i(0, nz - 1) + 0.5) * szz, e = cr + 4.6, dy = water + rng.r(0.9, 2.2);
    if (px < x0 + 12 || px > x1 - 12 || !R.free(px - e, dy, pz - e, px + e, dy + 9, pz + e, 5)) continue;
    R.take(px - e, dy, pz - e, px + e, dy + 9, pz + e);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1]]) g.beam([px + a * (e - 0.4), water - 1, pz + b * (e - 0.4)], [px + a * (e - 0.4), dy + (rng.chance(0.5) ? 1.1 : 0), pz + b * (e - 0.4)], 0.13, R.wood);
    g.box(px - e, dy - 0.2, pz - e, px + e, dy, pz + e, R.wood, MAT.WOOD);
    for (let i = 0; i < 4; i++) if (rng.chance(0.7)) { const a = (i * Math.PI) / 2; shack(R, px + Math.sin(a) * (cr + 2), dy, pz + Math.cos(a) * (cr + 2), cr * 2 + 2, 3.2, rng.r(2.4, 3.4), a, 0, { lean: true }); }
    leavings(R, px + e - 1, dy, pz + e - 1, 0.6, 2);
    k--;
  }
  // where the vault has come in, and frames under what is left of it
  { const w = R.ways[Math.floor(R.ways.length * rng.r(0.3, 0.7))].p, H2 = y1 - w[1]; skyHole(R, w[0] + R.keyDir[0] * H2, w[2] + R.keyDir[2] * H2, rng.r(4, 6), { y0: water, beam: 0.4 }); }
  for (let k = rng.i(4, 7); k > 0; k--) skyHole(R, rng.r(x0 + 12, x1 - 12), rng.r(zb + 16, za - 16), rng.r(3, 6.5), { y0: water, beam: 0.4 });
  for (let k = 0; k < 10; k++) {
    const x = Math.round(rng.r(x0 + 20, x1 - 20) / sx) * sx, z = za - (rng.i(0, nz - 1) + 0.5) * szz;
    if (R.free(x - 3, water, z - 3, x + 3, y1, z + 3, 4)) { R.take(x - 3, water, z - 3, x + 3, y1, z + 3); if (rng.chance(0.6)) scaffold(R, x, water - 1, z, 5, 5, (y1 - water) * rng.r(0.6, 0.95)); else rubble(R, x, water - 0.3, z, rng.r(2, 4), 1.6); }
  }
  yield;

  // the mirror
  R.mirror = water;
  R.finish = () => g.mirrorY(water, g0v, g0i, [0.42, 0.47, 0.5]);
  R.water = new Geo();
  R.water.quad([x0, water, za], [x1, water, za], [x1, water, zb], [x0, water, zb], [0.07, 0.11, 0.12], MAT.WATER, 0);
}
