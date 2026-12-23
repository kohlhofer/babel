// The cisterns: low endless forests of columns standing in black water.
import { MAT, Geo } from '../geo.js';
import { mulc, mixc, clamp, lerp } from '../rng.js';
import { TH, WARM, palette, mood, shell, road, fitX, driftX, lamp, aisleRoute } from './common.js';

export function* cistern(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  mood(R, rng.pick(['dusk', 'blue', 'dusk', 'green']));
  R.fog[3] = 1 / rng.r(380, 650);
  const W = rng.r(360, 620), H = rng.r(34, 80), L = rng.r(300, 520);
  let [x0, x1] = fitX(R, -W * rng.r(0.35, 0.65), 0);
  x1 = x0 + W;
  [x0, x1] = fitX(R, x0, x1);
  const water = -rng.r(2.2, 4.5);
  const y1 = H + water, za = -TH, zb = -L + TH;
  const sx = rng.r(20, 34), sz = rng.r(20, 34);
  const ei = clamp(Math.round(driftX(R, 140) / sx), Math.ceil((x0 + 30) / sx), Math.floor((x1 - 30) / sx));
  const exX = ei * sx;
  R.exit = [exX, 0, -L];
  R.speed = 12;
  const g0v = g.nv, g0i = g.i.length;
  shell(R, { x0, x1, y0: water, y1, L, bay: rng.r(10, 16), floor: false, plain: true });
  yield;

  // causeway just above the water, with one or two turns
  const nz = Math.max(4, Math.floor((L - 2 * TH) / sz)), szz = (L - 2 * TH) / nz;
  const zc = za - rng.i(2, nz - 2) * szz;
  // wide steps across the columns: three or four bays at a time
  const st = rng.i(3, 5), rt = aisleRoute(rng, Math.round(ei / st), Math.ceil((x0 + 30) / (sx * st)), Math.floor((x1 - 30) / (sx * st)), 2, nz - 2);
  const pts = [[0, 0, za]];
  if (rt && ei % st === 0) {
    let x = 0;
    for (const [v, j] of rt) { const z = za - j * szz; pts.push([x, 0, z, { pitch: -0.1 }], [v * st * sx, 0, z, { pitch: -0.1 }]); x = v * st * sx; }
  } else {
    pts.push([0, 0, zc, { pitch: -0.12 }]);
    if (exX !== 0) pts.push([exX, 0, zc, { pitch: -0.1, yaw: 0.3 }]);
  }
  pts.push([exX, 0, zb]);
  road(R, pts, { floorY: water - 0.3, width: 7, speed: 12, pier: sz, lamps: 34, people: 2.2, eye: 3.6 });
  R.ways.unshift({ p: [0, 5, 0], speed: 11, yaw: 0, pitch: 0, wander: 1 });
  R.way(exX, 5, -L);
  yield;

  // the columns
  const cr = rng.r(1.5, 2.8), style = rng.i(0, 2);
  const capH = cr * 1.4;
  let n = 0;
  for (let x = Math.ceil((x0 + cr * 2) / sx - 0.5) * sx + sx * 0.5; x < x1 - cr * 2; x += sx) {
    for (let j = 0; j < nz; j++) {
      const z = za - (j + 0.5) * szz;
      if (style === 1) g.box(x - cr, water - 1, z - cr, x + cr, y1 - capH, z + cr, R.stone, MAT.MASONRY, 0.5, { skip: 'ny,py' });
      else g.cyl(x, water - 1, z, cr, cr * 0.9, y1 - capH, 10, R.stone, MAT.MASONRY, 0.5, { caps: false });
      g.box(x - cr * 1.5, y1 - capH, z - cr * 1.5, x + cr * 1.5, y1, z + cr * 1.5, R.trim, MAT.MASONRY, 0.5, { skip: 'py' });
      g.box(x - cr * 1.3, water - 1, z - cr * 1.3, x + cr * 1.3, water + 0.6, z + cr * 1.3, R.trim, MAT.MASONRY, 0.5, { skip: 'ny' });
      if (rng.chance(0.05)) {
        const p = [x + cr + 0.3, water + rng.r(3, 7), z];
        g.box(p[0] - 0.25, p[1] - 0.3, p[2] - 0.25, p[0] + 0.25, p[1] + 0.3, p[2] + 0.25, WARM, MAT.EMISSIVE, 2.4);
        R.glow(p[0] + 0.3, p[1], p[2], 4, mulc(WARM, 0.8));
        R.light(p[0] + 1.5, p[1], p[2], mulc(WARM, 1.0), 26, 260);
      }
    }
    // shallow arches from capital to capital
    g.push();
    g.translate(x, 0, za);
    g.rotY(Math.PI / 2);
    for (let j = 0; j < nz - 1; j++) g.arch((j + 0.5) * szz + cr, (j + 1.5) * szz - cr, y1 - capH - szz * 0.16, szz * 0.16, y1, -cr * 0.8, cr * 0.8, R.stone, MAT.MASONRY, 0.5, 6);
    g.pop();
    if (++n % 3 === 0) yield;
  }
  // boats and floating platforms with lanterns
  for (let k = 0; k < rng.i(6, 16); k++) {
    const bx = Math.round(rng.r(x0 + 30, x1 - 30) / sx) * sx, bz = za - Math.round(rng.r(1, nz - 1)) * szz + rng.r(-5, 5);
    if (!R.clear(bx, water + 2, bz, 8)) continue;
    g.push();
    g.translate(bx, water, bz);
    g.rotY(rng.r(0, 3.14));
    g.box(-1, -0.2, -3.2, 1, 0.45, 3.2, R.wood, MAT.WOOD);
    g.box(-0.6, 0.45, -3.9, 0.6, 0.6, -3.2, R.wood, MAT.WOOD);
    g.box(-0.05, 0.45, 2.4, 0.05, 2.2, 2.5, R.wood, MAT.WOOD);
    g.box(-0.2, 2.2, 2.25, 0.2, 2.6, 2.65, WARM, MAT.EMISSIVE, 2.4);
    const p = g.pt(0, 2.4, 2.45), a = g.pt(0, 0.47, -1.5), b = g.pt(0, 0.47, 1.2);
    g.pop();
    R.glow(p[0], p[1], p[2], 4, mulc(WARM, 0.8));
    R.light(p[0], p[1], p[2], mulc(WARM, 0.9), 22, 240);
    R.walk(a, b, { speed: 0.01 });
  }
  // a few shafts of grey light from wells in the roof
  const lc = mixc(R.fog, [0.9, 0.95, 1], 0.7);
  for (let k = 0; k < rng.i(1, 3); k++) {
    const ox = Math.round(rng.r(x0 + 60, x1 - 60) / sx) * sx, oz = za - Math.round(rng.r(2, nz - 2)) * szz, r = Math.min(sx, szz) * 0.3;
    g.cyl(ox, y1 - 0.4, oz, r, r, y1 - 0.3, 12, lc, MAT.EMISSIVE, 2.5);
    R.spot([ox, y1, oz], [0.06, -1, 0.04], r, 0.06, mulc(lc, 2.2));
    R.beam([ox, y1 - 0.5, oz], [0.06, -1, 0.04], r, r * 1.6, H + 4, lc, 0.5);
  }
  // the mirror
  const gl = R.glows.length;
  g.mirrorY(water, g0v, g0i, [0.42, 0.47, 0.5]);
  for (let k = 0; k < gl; k += 7) R.glows.push(R.glows[k], 2 * water - R.glows[k + 1], R.glows[k + 2], R.glows[k + 3] * 0.5, R.glows[k + 4] * 0.5, R.glows[k + 5] * 0.5, R.glows[k + 6]);
  R.water = new Geo();
  R.water.quad([x0, water, za], [x1, water, za], [x1, water, zb], [x0, water, zb], [0.07, 0.11, 0.12], MAT.WATER, 0);
  void lamp; void lerp;
}
