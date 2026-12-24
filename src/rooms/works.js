// Where the building stopped. Columns that never met their vault,
// scaffolds grey with dust, cranes with their loads still hanging.
import { MAT } from '../geo.js';
import { mulc, clamp, lerp } from '../rng.js';
import { TH, MAX, upward, PORTAL, palette, mood, shell, road, fitX, driftX, column, scaffold, blocks, crane, aisleRoute, tarp, rubble } from './common.js';
import { DAY, leavings, camp } from './ruin.js';

export function* works(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  mood(R, rng.pick(['haze', 'pale', 'gold', 'blue', 'haze']));
  const W = rng.r(100, MAX.w), H = rng.r(50, MAX.h), L = rng.r(135, 205);
  const drop = rng.r(10, 19);
  let [x0, x1] = fitX(R, -W * rng.r(0.35, 0.65), 0);
  x1 = x0 + W;
  [x0, x1] = fitX(R, x0, x1);
  const y0 = -drop, y1 = H - drop, za = -TH, zb = -L + TH;
  const sx = rng.r(24, 34), sz = rng.r(24, 36);
  const ei = clamp(Math.round(driftX(R, 65) / sx), Math.ceil((x0 + 16) / sx), Math.floor((x1 - 16) / sx));
  const exX = ei * sx, exY = upward(rng) * rng.r(3, Math.min(9, (sx - 9) * 0.55));
  R.exit = [exX, exY, -L];
  R.speed = 8.5;
  // columns, ribs and window bays keep one measure
  const nz = Math.max(3, Math.floor((L - 2 * TH) / sz)), szz = (L - 2 * TH) / nz, at = [];
  for (let j = 0; j < nz; j++) at.push(za - (j + 0.5) * szz);
  shell(R, { x0, x1, y0, y1, L, bay: szz / rng.i(2, 3), ceil: false, plain: rng.chance(0.3), ribs: { at, width: 3.4 } });
  yield;

  // the ceiling was never closed: a ragged frame of beams around a dark gap
  const hx0 = lerp(x0, x1, rng.r(0.15, 0.35)), hx1 = lerp(x0, x1, rng.r(0.65, 0.85)), hz0 = lerp(za, zb, rng.r(0.6, 0.85)), hz1 = lerp(za, zb, rng.r(0.15, 0.4));
  const cq = (xa, xb, zA, zB) => g.quad([xa, y1, zB], [xb, y1, zB], [xb, y1, zA], [xa, y1, zA], R.dark, MAT.MASONRY);
  cq(x0, hx0, za, zb); cq(hx1, x1, za, zb); cq(hx0, hx1, za, hz1); cq(hx0, hx1, hz0, zb);
  // the courses above the gap, begun and left open to the sky
  const up = 26;
  g.quad([hx0, y1 + up, hz0], [hx1, y1 + up, hz0], [hx1, y1 + up, hz1], [hx0, y1 + up, hz1], DAY, MAT.EMISSIVE, 2.4);
  g.quad([hx0, y1, hz1], [hx0, y1, hz0], [hx0, y1 + up, hz0], [hx0, y1 + up, hz1], R.stone, MAT.MASONRY);
  g.quad([hx1, y1, hz0], [hx1, y1, hz1], [hx1, y1 + up, hz1], [hx1, y1 + up, hz0], R.stone, MAT.MASONRY);
  g.quad([hx1, y1, hz1], [hx0, y1, hz1], [hx0, y1 + up, hz1], [hx1, y1 + up, hz1], R.stone, MAT.MASONRY);
  g.quad([hx0, y1, hz0], [hx1, y1, hz0], [hx1, y1 + up, hz0], [hx0, y1 + up, hz0], R.stone, MAT.MASONRY);
  R.bounds[4] = y1 + up; R.sunAbove = 10;
  const hcx = (hx0 + hx1) / 2, hcz = (hz0 + hz1) / 2, hr = Math.min(hx1 - hx0, hz1 - hz0) * 0.42, kd = R.keyDir;
  R.beam([hcx + kd[0] * 20, y1 + 20, hcz + kd[2] * 20], [-kd[0], -1, -kd[2]], hr, hr * 1.1, H + 26, DAY, 0.24);
  R.light(hcx - kd[0] * H, y0 + 14, hcz - kd[2] * H, mulc(R.keyCol, 0.3), 70, 500);
  for (let k = 0; k < 14; k++) {
    const yy = y1 + rng.r(1, up - 3), alongX = rng.chance(0.5);
    if (alongX) g.box(hx0, yy, lerp(hz0, hz1, k / 14) - 0.3, hx1, yy + 0.6, lerp(hz0, hz1, k / 14) + 0.3, R.wood, MAT.WOOD);
    else { const xx = lerp(hx0, hx1, rng.f()); g.box(xx - 0.3, yy, hz0, xx + 0.3, yy + 0.6, hz1, R.wood, MAT.WOOD); }
  }
  yield;

  // a timber gangway for the traveller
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
  if (!rt && exX === 0 && exY !== 0) pts.splice(1, 1, [0, 0, zc + 16], [0, exY, zc - 16]);
  road(R, pts, { floorY: y0, width: 6, speed: 8.5, pier: 17, mat: MAT.WOOD, col: mulc(R.wood, 1.3), parapetCol: R.wood, lamps: 70 });
  R.ways.unshift({ p: [0, PORTAL.eye, 0], speed: 8.5, yaw: 0, pitch: 0, wander: 1 });
  R.way(exX, exY + PORTAL.eye, -L);
  yield;

  // columns at every stage of being built
  const cr = sx * rng.r(0.07, 0.11), style = rng.i(0, 1);
  for (let x = Math.ceil((x0 + cr * 2) / sx - 0.5) * sx + sx * 0.5; x < x1 - cr * 2; x += sx) {
    for (let j = 0; j < nz; j++) {
      const z = za - (j + 0.5) * szz;
      const underGap = x > hx0 - 6 && x < hx1 + 6 && z < hz1 + 6 && z > hz0 - 6;
      const done = !underGap && rng.chance(0.45);
      const h = done ? H : H * rng.r(0.08, 0.75);
      R.take(x - cr * 1.5, y0, z - cr * 1.5, x + cr * 1.5, y0 + h, z + cr * 1.5);
      if (done) column(R, x, y0, z, cr, h, style);
      else {
        // drum by drum, the top ragged
        g.box(x - cr * 1.45, y0, z - cr * 1.45, x + cr * 1.45, y0 + cr * 0.6, z + cr * 1.45, R.trim, MAT.MASONRY);
        if (style === 1) g.box(x - cr, y0 + cr * 0.6, z - cr, x + cr, y0 + h, z + cr, R.stone, MAT.MASONRY);
        else { g.lathe(x, z, [[cr, y0 + cr * 0.6], [cr * 0.92, y0 + h], [0.02, y0 + h]], 32, R.stone, MAT.MASONRY, 0, 0.06); }
        for (let q = 0; q < 5; q++) g.chunk(x + rng.r(-0.6, 0.6) * cr, y0 + h + 0.3, z + rng.r(-0.6, 0.6) * cr, rng.r(0.8, 2.2), rng.r(0.6, 1.4), rng.r(0.8, 1.8), R.stone, rng);
        const sw = cr * 2 + 4;
        const sh = Math.min(h + 3, rng.r(12, 30));
        scaffold(R, x, y0 + h + 3 - sh, z, sw, sw, sh, { fallen: h + 3 - sh <= 1 });
        // posts down to the floor at the corners if the scaffold floats
        if (h + 3 - sh > 1) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + a * sw / 2 - 0.25, y0, z + b * sw / 2 - 0.25, x + a * sw / 2 + 0.25, y0 + h + 3 - sh, z + b * sw / 2 + 0.25, R.wood, MAT.WOOD);
        if (rng.chance(0.5)) crane(R, x, y0 + h, z, cr / 6, rng.r(0, 6.28));
        blocks(R, x, y0 + h, z, rng.i(1, 3), cr * 0.3);
      }
    }
    yield;
  }

  // the masons' lodge: huts in the scaffolds, where they could be near the work
  for (let k = rng.i(2, 4), q = 0; k > 0 && q < 40; q++) {
    const x = rng.r(x0 + 14, x1 - 14), z = rng.r(zb + 14, za - 14), w = rng.r(10, 16), lv = rng.i(3, 5);
    if (!R.free(x - w / 2, y0, z - 5, x + w / 2, y0 + lv * 6 + 4, z + 5, 7)) continue;
    R.take(x - w / 2, y0, z - 5, x + w / 2, y0 + lv * 6 + 4, z + 5);
    camp(R, x, y0, z, w, 6.5, lv);
    k--;
  }
  R.site.piers = [];
  // the yard: stacks of stone, sheds, cranes, ramps
  for (let k = 0; k < 44; k++) {
    const x = rng.r(x0 + 10, x1 - 10), z = rng.r(zb + 10, za - 10);
    if (!R.free(x - 7, y0, z - 7, x + 7, y0 + 18, z + 7, 6)) continue;
    R.take(x - 5, y0, z - 5, x + 5, y0 + 12, z + 5);
    const kind = rng.f();
    if (kind < 0.3) blocks(R, x, y0, z, rng.i(4, 16));
    else if (kind < 0.45) rubble(R, x, y0, z, rng.r(3, 7), 2.4, { max: 30 });
    else if (kind < 0.6) crane(R, x, y0, z, rng.r(0.6, 1), rng.r(0, 6.28));
    else if (kind < 0.8) {
      // shed with a cloth roof
      const w = rng.r(3, 5), d = rng.r(3.5, 6);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + a * w - 0.15, y0, z + b * d - 0.15, x + a * w + 0.15, y0 + 3.2 + (a > 0 ? 1 : 0), z + b * d + 0.15, R.wood, MAT.WOOD);
      for (let q = -d; q < d; q += 2.4) tarp(R, [x - w - 0.4, y0 + 3.3, z + q], [x - w - 0.4, y0 + 3.3, z + q + 2.3], 2.6);
      for (const a of [-1, 1]) g.beam([x + a * (w + 0.1), y0 + 3.25 + (a > 0 ? 0.9 : 0), z - d - 0.3], [x + a * (w + 0.1), y0 + 3.25 + (a > 0 ? 0.9 : 0), z + d + 0.3], 0.1, R.wood);
      for (let q = -d; q <= d; q += 1.4) if (rng.chance(0.75)) g.beam([x - w - 0.4, y0 + 3.2, z + q], [x + w + 0.4, y0 + 4.2, z + q], 0.08, R.wood);
      leavings(R, x, y0, z, w, 6);
    } else {
      // half-raised wall, stepped like a staircase where the courses stop
      const len = rng.r(9, 14), alongX = rng.chance(0.5), th = rng.r(0.7, 1.4);
      let h = rng.r(3, 13);
      const n = rng.i(3, 7);
      for (let i = 0; i < n; i++) {
        const a = (len * i) / n - len / 2, b = (len * (i + 1)) / n - len / 2;
        if (alongX) g.box(x + a, y0, z - th, x + b, y0 + h, z + th, R.stone, MAT.MASONRY);
        else g.box(x - th, y0, z + a, x + th, y0 + h, z + b, R.stone, MAT.MASONRY);
        h = Math.max(1.5, h + rng.r(-3, 2));
      }
      if (rng.chance(0.6)) scaffold(R, x + (alongX ? 0 : th + 2.5), y0, z + (alongX ? th + 2.5 : 0), alongX ? len * 0.6 : 4, alongX ? 4 : len * 0.6, rng.r(5, 13));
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
  for (let k = 0; k < 3; k++) R.flock(rng.r(x0 + 25, x1 - 25), rng.r(y0 + 22, y1 - 10), rng.r(zb + 30, za - 30), rng.r(12, 26), rng.i(8, 20));
}
