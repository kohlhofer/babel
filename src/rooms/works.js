// Where the building stopped. Columns that never met their vault,
// scaffolds grey with dust, cranes with their loads still hanging.
import { MAT } from '../geo.js';
import { mulc, mixc, clamp, lerp } from '../rng.js';
import { TH, WARM, palette, mood, shell, road, fitX, driftX, column, scaffold, blocks, crane, panel, lamp, aisleRoute } from './common.js';

export function* works(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  mood(R, rng.pick(['haze', 'pale', 'gold', 'blue', 'haze']));
  const W = rng.r(300, 500), H = rng.r(220, 400), L = rng.r(420, 760);
  const drop = rng.r(30, 70);
  let [x0, x1] = fitX(R, -W * rng.r(0.35, 0.65), 0);
  x1 = x0 + W;
  [x0, x1] = fitX(R, x0, x1);
  const y0 = -drop, y1 = H - drop, za = -TH, zb = -L + TH;
  const sx = rng.r(70, 110), sz = rng.r(70, 120);
  const ei = clamp(Math.round(driftX(R, 150) / sx), Math.ceil((x0 + 40) / sx), Math.floor((x1 - 40) / sx));
  const exX = ei * sx, exY = rng.pick([0, rng.r(-20, 30)]);
  R.exit = [exX, exY, -L];
  R.speed = 12;
  shell(R, { x0, x1, y0, y1, L, bay: rng.r(18, 30), ceil: false, plain: rng.chance(0.4), ribs: { gap: sz } });
  yield;

  // the ceiling was never closed: a ragged frame of beams around a dark gap
  const hx0 = lerp(x0, x1, rng.r(0.15, 0.35)), hx1 = lerp(x0, x1, rng.r(0.65, 0.85)), hz0 = lerp(za, zb, rng.r(0.6, 0.85)), hz1 = lerp(za, zb, rng.r(0.15, 0.4));
  const cq = (xa, xb, zA, zB) => g.quad([xa, y1, zB], [xb, y1, zB], [xb, y1, zA], [xa, y1, zA], R.dark, MAT.MASONRY);
  cq(x0, hx0, za, zb); cq(hx1, x1, za, zb); cq(hx0, hx1, za, hz1); cq(hx0, hx1, hz0, zb);
  // shaft walls rising from the gap into the unknown
  const up = 1400;
  g.quad([hx0, y1, hz1], [hx0, y1, hz0], [hx0, y1 + up, hz0], [hx0, y1 + up, hz1], R.stone, MAT.MASONRY);
  g.quad([hx1, y1, hz0], [hx1, y1, hz1], [hx1, y1 + up, hz1], [hx1, y1 + up, hz0], R.stone, MAT.MASONRY);
  g.quad([hx1, y1, hz1], [hx0, y1, hz1], [hx0, y1 + up, hz1], [hx1, y1 + up, hz1], R.stone, MAT.MASONRY);
  g.quad([hx0, y1, hz0], [hx1, y1, hz0], [hx1, y1 + up, hz0], [hx0, y1 + up, hz0], R.stone, MAT.MASONRY);
  R.fogUp = [1.5, 1.5, 1.45];
  const lc = mixc(R.fog, [1, 0.97, 0.9], 0.6);
  const hcx = (hx0 + hx1) / 2, hcz = (hz0 + hz1) / 2, hr = Math.min(hx1 - hx0, hz1 - hz0) * 0.42;
  R.spot([hcx, y1 + 300, hcz], [0.1, -1, 0.06], hr, 0.03, mulc(lc, 1.3));
  R.beam([hcx, y1 + 200, hcz], [0.1, -1, 0.06], hr, hr * 1.5, H + 260, lc, 0.3);
  for (let k = 0; k < 14; k++) {
    const yy = y1 + rng.r(4, 500), alongX = rng.chance(0.5);
    if (alongX) g.box(hx0, yy, lerp(hz0, hz1, rng.f()) - 0.5, hx1, yy + 1, lerp(hz0, hz1, rng.f()) + 0.5, R.wood, MAT.WOOD);
    else { const xx = lerp(hx0, hx1, rng.f()); g.box(xx - 0.5, yy, hz0, xx + 0.5, yy + 1, hz1, R.wood, MAT.WOOD); }
  }
  yield;

  // a timber gangway for the traveller
  const nz = Math.max(3, Math.floor((L - 2 * TH) / sz)), szz = (L - 2 * TH) / nz;
  const zc = za - rng.i(1, nz - 1) * szz;
  const rt = aisleRoute(rng, Math.round(exX / sx), Math.ceil((x0 + sx * 0.5) / sx), Math.floor((x1 - sx * 0.5) / sx), 1, nz - 1);
  const pts = [[0, 0, za]];
  if (rt) {
    let x = 0;
    rt.forEach(([v, j], k) => { const z = za - j * szz, last = k === rt.length - 1; pts.push([x, 0, z, { pitch: 0.2 }], [v * sx, last ? exY : 0, z, { pitch: 0.3 }]); x = v * sx; });
  } else {
    pts.push([0, 0, zc, { pitch: 0.25 }]);
    if (exX !== 0) pts.push([exX, exY, zc, { pitch: 0.4, yaw: 0.3 }]);
  }
  pts.push([exX, exY, zb]);
  if (!rt && exX === 0 && exY !== 0) pts.splice(1, 1, [0, 0, zc + 30], [0, exY, zc - 30]);
  road(R, pts, { floorY: y0, width: 7, speed: 12, pier: 26, col: mulc(R.wood, 1.3), parapetCol: R.wood, lamps: 70, people: 0.8 });
  R.ways.unshift({ p: [0, 5, 0], speed: 12, yaw: 0, pitch: 0, wander: 1 });
  R.way(exX, exY + 5, -L);
  yield;

  // columns at every stage of being built
  const cr = sx * rng.r(0.07, 0.11), style = rng.i(0, 1);
  for (let x = Math.ceil((x0 + cr * 2) / sx - 0.5) * sx + sx * 0.5; x < x1 - cr * 2; x += sx) {
    for (let j = 0; j < nz; j++) {
      const z = za - (j + 0.5) * szz;
      const underGap = x > hx0 - 20 && x < hx1 + 20 && z < hz1 + 20 && z > hz0 - 20;
      const done = !underGap && rng.chance(0.45);
      const h = done ? H : H * rng.r(0.08, 0.75);
      if (done) column(R, x, y0, z, cr, h, style);
      else {
        // drum by drum, the top ragged
        g.box(x - cr * 1.45, y0, z - cr * 1.45, x + cr * 1.45, y0 + cr * 0.6, z + cr * 1.45, R.trim, MAT.MASONRY);
        if (style === 1) g.box(x - cr, y0 + cr * 0.6, z - cr, x + cr, y0 + h, z + cr, R.stone, MAT.MASONRY);
        else g.cyl(x, y0 + cr * 0.6, z, cr, cr * 0.92, y0 + h, 16, R.stone, MAT.MASONRY, 0);
        const sw = cr * 2 + 6;
        const sh = Math.min(h + 3, rng.r(30, 70));
        scaffold(R, x, y0 + h + 3 - sh, z, sw, sw, sh);
        // posts down to the floor at the corners if the scaffold floats
        if (h + 3 - sh > 1) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + a * sw / 2 - 0.25, y0, z + b * sw / 2 - 0.25, x + a * sw / 2 + 0.25, y0 + h + 3 - sh, z + b * sw / 2 + 0.25, R.wood, MAT.WOOD);
        if (rng.chance(0.5)) crane(R, x + rng.r(-2, 2), y0 + h, z + rng.r(-2, 2), cr / 8, rng.r(0, 6.28));
        blocks(R, x + rng.r(-3, 3), y0 + h, z + rng.r(-3, 3), rng.i(1, 5));
        if (rng.chance(0.4)) R.crowd([x - cr * 0.6, y0 + h + 0.05, z - cr * 0.6], [x + cr * 0.6, y0 + h + 0.05, z + cr * 0.6], rng.i(1, 3), cr * 0.3, { speed: rng.chance(0.5) ? 0.01 : 0.6 });
      }
    }
    yield;
  }

  // the yard: stacks of stone, sheds, cranes, ramps
  for (let k = 0; k < 60; k++) {
    const x = rng.r(x0 + 15, x1 - 15), z = rng.r(zb + 15, za - 15);
    if (!R.clearXZ(x, z, 16, y0, y0 + 50, 6)) continue;
    const kind = rng.f();
    if (kind < 0.45) blocks(R, x, y0, z, rng.i(4, 16));
    else if (kind < 0.6) crane(R, x, y0, z, rng.r(0.9, 1.8), rng.r(0, 6.28));
    else if (kind < 0.8) {
      // shed with a cloth roof
      const w = rng.r(4, 8), d = rng.r(5, 10);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + a * w - 0.15, y0, z + b * d - 0.15, x + a * w + 0.15, y0 + 3.2 + (a > 0 ? 1 : 0), z + b * d + 0.15, R.wood, MAT.WOOD);
      panel(g, [x - w - 0.4, y0 + 3.2, z + d + 0.4], [x + w + 0.4, y0 + 4.2, z + d + 0.4], [x + w + 0.4, y0 + 4.2, z - d - 0.4], [x - w - 0.4, y0 + 3.2, z - d - 0.4], rng.pick([[0.72, 0.68, 0.56], [0.55, 0.3, 0.2], [0.4, 0.45, 0.5]]));
      if (rng.chance(0.5)) { const p = lamp(R, x, y0, z, 2.2, 0.8); R.light(p[0], p[1], p[2], mulc(WARM, 0.8), 24); R.crowd([x - w * 0.6, y0 + 0.03, z - d * 0.6], [x + w * 0.6, y0 + 0.03, z + d * 0.6], rng.i(1, 4), 1, { speed: 0.01 }); }
    } else {
      // half-raised wall, stepped like a staircase where the courses stop
      const len = rng.r(20, 60), alongX = rng.chance(0.5), th = rng.r(2, 4);
      let h = rng.r(6, 30);
      const n = rng.i(3, 7);
      for (let i = 0; i < n; i++) {
        const a = (len * i) / n - len / 2, b = (len * (i + 1)) / n - len / 2;
        if (alongX) g.box(x + a, y0, z - th, x + b, y0 + h, z + th, R.stone, MAT.MASONRY);
        else g.box(x - th, y0, z + a, x + th, y0 + h, z + b, R.stone, MAT.MASONRY);
        h = Math.max(1.5, h + rng.r(-7, 4));
      }
      if (rng.chance(0.6)) scaffold(R, x + (alongX ? 0 : th + 2.5), y0, z + (alongX ? th + 2.5 : 0), alongX ? len * 0.6 : 4, alongX ? 4 : len * 0.6, rng.r(8, 24));
    }
    if (k % 12 === 0) yield;
  }
  // a great arch left on its centering
  {
    const z = za - rng.i(1, nz - 1) * szz + szz * 0.5, span = sx - cr * 2, xa = Math.round(rng.r(x0 + sx, x1 - sx * 2) / sx) * sx + sx * 0.5 + cr;
    const ys = y0 + H * rng.r(0.25, 0.5), seg = 14, r = span / 2, cxm = xa + r;
    const built = R.clearBox(xa, y0, z - cr, xa + span, ys + r + cr * 2, z + cr, 6) ? rng.i(3, 6) : -1;
    for (let k = 0; built > 0 && k < seg; k++) {
      if (k >= built && k < seg - built) continue;
      const t0 = (Math.PI * k) / seg, t1 = (Math.PI * (k + 1)) / seg;
      g.push();
      g.translate(cxm, ys, z);
      g.rotZ((t0 + t1) / 2 - Math.PI / 2);
      g.box(-r * 0.115, r, -cr * 0.7, r * 0.115, r + cr * 1.1, cr * 0.7, R.stone, MAT.MASONRY);
      g.pop();
    }
    for (let k = 0; built > 0 && k <= 10; k++) {
      const t = (Math.PI * k) / 10, px = cxm + Math.cos(t) * r * 0.96, py = ys + Math.sin(t) * r * 0.96;
      g.box(px - 0.3, y0, z - 0.3, px + 0.3, py, z + 0.3, R.wood, MAT.WOOD);
      if (k < 10) {
        const t2 = (Math.PI * (k + 1)) / 10, qx = cxm + Math.cos(t2) * r * 0.96, qy = ys + Math.sin(t2) * r * 0.96;
        g.push();
        g.translate(px, py, z);
        g.rotZ(Math.atan2(qy - py, qx - px));
        g.box(0, -0.3, -cr * 0.7, Math.hypot(qx - px, qy - py), 0.1, cr * 0.7, R.wood, MAT.WOOD);
        g.pop();
      }
    }
  }
  for (let k = 0; k < 3; k++) R.flock(rng.r(x0 + 60, x1 - 60), rng.r(y0 + 60, y1 - 30), rng.r(zb + 60, za - 60), rng.r(30, 70), rng.i(8, 20));
}
