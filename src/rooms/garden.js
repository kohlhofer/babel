// Halls gone green: orchards under the vaults, vines down the walls,
// still water that has not seen the sky.
import { MAT } from '../geo.js';
import { mulc, mixc, clamp, lerp } from '../rng.js';
import { TH, WARM, palette, mood, shell, road, fitX, driftX, tree, cypress, vines, column, lamp, skinWall, panel } from './common.js';
import { oculus } from './hall.js';

export function* garden(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const moodKind = rng.pick(['green', 'gold', 'haze', 'pale', 'green']);
  mood(R, moodKind);
  const W = rng.r(260, 440), H = rng.r(130, 260), L = rng.r(400, 720);
  const drop = rng.r(10, 26);
  let x0 = -W * rng.r(0.35, 0.65), x1;
  const nearSkin = R.skinX - (x0 + W) < 380 && rng.chance(0.9);
  if (nearSkin) { x1 = R.skinX; x0 = x1 - W; if (x0 > -60) x0 = -60; }
  else { x1 = x0 + W; [x0, x1] = fitX(R, x0, x1); }
  const y0 = -drop, y1 = H - drop, za = -TH, zb = -L + TH;
  const exX = clamp(driftX(R, 100), x0 + 50, x1 - 50);
  const exY = rng.pick([0, rng.r(-drop + 2, 14)]);
  R.exit = [exX, exY, -L];
  R.speed = 10;
  const grass = [0.3, 0.42, 0.2];
  shell(R, { x0, x1, y0, y1, L, bay: rng.r(16, 26), noRight: nearSkin, ribs: { gap: rng.r(60, 110), arch: true } });
  if (nearSkin) skinWall(R, x1, za, zb, y0, y1, { gap: rng.r(70, 120), key: 0.8, beam: 0.3 });
  yield;

  // a path that wanders
  const n = rng.i(3, 5);
  const pts = [[0, 0, za], [0, 0, za - 16], [rng.r(-20, 20), y0, za - 16 - drop * 2.2, { eye: 3.8 }]];
  for (let k = 1; k < n; k++) {
    const t = k / n;
    pts.push([clamp(lerp(0, exX, t) + rng.r(-70, 70), x0 + 30, x1 - 40), y0, lerp(za - 60, zb + 60, t), { eye: rng.r(3.4, 6), pitch: rng.r(-0.05, 0.25) }]);
  }
  pts.push([exX + rng.r(-10, 10), y0, zb + 18 + (exY - y0) * 2.2, { eye: 3.8 }], [exX, exY, zb + 16], [exX, exY, zb]);
  road(R, pts, { floorY: y0 - 0.05, width: 6, speed: 10, people: 3, lamps: 0, parapet: false, col: mixc(R.pave, [0.75, 0.7, 0.6], 0.5), pier: 24 });
  R.ways.unshift({ p: [0, 5, 0], speed: 11, yaw: 0, pitch: 0, wander: 1 });
  R.way(exX, exY + 5, -L);
  yield;

  // a parterre: raised beds between paved walks, some of them pools
  const pools = [], beds = [];
  const cs = rng.r(30, 52);
  for (let bx = x0 + 10; bx + cs < x1 - 6; bx += cs) {
    for (let bz = za - 8; bz - cs > zb + 8; bz -= cs) {
      const m = rng.r(2.5, 5);
      const a = [bx + m, bz - cs + m, bx + cs - m, bz - m]; // x0,z0,x1,z1
      if (!R.clearBox(a[0], y0, a[1], a[2], y0 + 8, a[3], 4.5)) continue;
      const kind = rng.f();
      if (kind < 0.14) {
        g.box(a[0], y0 + 0.02, a[1], a[2], y0 + 0.35, a[3], [0.08, 0.16, 0.16], MAT.WATER, 0, { skip: 'ny,px,nx,pz,nz' });
        g.box(a[0] - 1, y0, a[1] - 1, a[2] + 1, y0 + 0.8, a[1], R.trim, MAT.MASONRY, 0.5);
        g.box(a[0] - 1, y0, a[3], a[2] + 1, y0 + 0.8, a[3] + 1, R.trim, MAT.MASONRY, 0.5);
        g.box(a[0] - 1, y0, a[1], a[0], y0 + 0.8, a[3], R.trim, MAT.MASONRY, 0.5);
        g.box(a[2], y0, a[1], a[2] + 1, y0 + 0.8, a[3], R.trim, MAT.MASONRY, 0.5);
        pools.push([(a[0] + a[2]) / 2, (a[1] + a[3]) / 2, (a[2] - a[0]) / 2 + 2, (a[3] - a[1]) / 2 + 2]);
        if (rng.chance(0.5)) {
          const fx = (a[0] + a[2]) / 2, fz = (a[1] + a[3]) / 2;
          g.cyl(fx, y0, fz, 2.4, 2, y0 + 1.6, 10, R.trim, MAT.MASONRY, 0.5);
          g.cyl(fx, y0 + 1.6, fz, 0.5, 0.4, y0 + 4.5, 8, R.trim, MAT.SMOOTH);
          g.cyl(fx, y0 + 4.5, fz, 1.6, 0.4, y0 + 5, 10, R.trim, MAT.SMOOTH);
        }
      } else if (kind < 0.92) {
        const h = rng.r(0.5, 1.1) + (rng.chance(0.15) ? rng.r(1.5, 4) : 0);
        g.box(a[0], y0, a[1], a[2], y0 + h, a[3], R.trim, MAT.MASONRY, 0.5, { skip: 'ny,py' });
        g.quad([a[0] + 0.6, y0 + h - 0.1, a[3] - 0.6], [a[2] - 0.6, y0 + h - 0.1, a[3] - 0.6], [a[2] - 0.6, y0 + h - 0.1, a[1] + 0.6], [a[0] + 0.6, y0 + h - 0.1, a[1] + 0.6], grass, MAT.FOLIAGE);
        g.box(a[0], y0 + h - 0.1, a[1], a[2], y0 + h, a[1] + 0.6, R.trim, MAT.SMOOTH);
        g.box(a[0], y0 + h - 0.1, a[3] - 0.6, a[2], y0 + h, a[3], R.trim, MAT.SMOOTH);
        g.box(a[0], y0 + h - 0.1, a[1], a[0] + 0.6, y0 + h, a[3], R.trim, MAT.SMOOTH);
        g.box(a[2] - 0.6, y0 + h - 0.1, a[1], a[2], y0 + h, a[3], R.trim, MAT.SMOOTH);
        beds.push([a[0] + 1.5, a[1] + 1.5, a[2] - 1.5, a[3] - 1.5, y0 + h - 0.1]);
      }
    }
    yield;
  }
  const wet = (x, z) => pools.some((p) => Math.abs(x - p[0]) < p[2] && Math.abs(z - p[1]) < p[3]);
  const inBed = (x, z) => beds.some((b) => x > b[0] - 3 && x < b[2] + 3 && z > b[1] - 3 && z < b[3] + 3);
  yield;

  // old colonnades, some broken, hung with green
  const rows = rng.i(1, 3);
  for (let r = 0; r < rows; r++) {
    const rx = rng.r(x0 + 40, x1 - 40), gap = rng.r(16, 26), cr = rng.r(1.8, 3.2), ch = rng.r(22, 46);
    let prev = null;
    for (let z = za - 30; z > zb + 30; z -= gap) {
      if (wet(rx, z) || inBed(rx, z) || !R.clear(rx, y0 + 6, z, cr * 2 + 7)) { prev = null; continue; }
      const broken = rng.chance(0.3);
      const h = broken ? ch * rng.r(0.2, 0.7) : ch;
      if (R.clearXZ(rx, z, cr * 1.6, y0, y0 + h, 2.5)) column(R, rx, y0, z, cr, h, 0);
      if (!broken && prev !== null) {
        g.box(rx - cr * 1.3, y0 + ch, z, rx + cr * 1.3, y0 + ch + cr * 1.6, prev, R.trim, MAT.MASONRY);
        vines(R, [rx - cr * 1.3, y0 + ch, z], [rx - cr * 1.3, y0 + ch, prev], ch * 0.6, 0.5);
        vines(R, [rx + cr * 1.3, y0 + ch, z], [rx + cr * 1.3, y0 + ch, prev], ch * 0.6, 0.5);
      }
      prev = broken ? null : z;
    }
    yield;
  }

  // trees and shrubs, rooted in the beds
  let tc = 0;
  for (const b of beds) {
    const area = (b[2] - b[0]) * (b[3] - b[1]);
    if (area < 20) continue;
    const big = rng.chance(0.12) && area > 500;
    const bs = rng.r(3.2, 5.5);
    if (big && R.clearXZ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 4.5 * bs, b[4], b[4] + 14 * bs, 3)) tree(R, (b[0] + b[2]) / 2, b[4], (b[1] + b[3]) / 2, bs);
    const nt = big ? 0 : Math.round((area / 90) * rng.r(0.3, 1.4));
    const style = rng.i(0, 2);
    for (let k = 0; k < nt; k++) {
      const x = rng.r(b[0], b[2]), z = rng.r(b[1], b[3]);
      const ts = rng.r(0.7, style === 1 ? 1.4 : 2.2);
      if (style === 0) { const cs = rng.r(0.8, 1.5); if (R.clearXZ(x, z, 1.8 * cs, b[4], b[4] + 16 * cs, 2)) cypress(R, x, b[4], z, cs); }
      else if (R.clearXZ(x, z, 4.6 * ts, b[4], b[4] + 13 * ts, 2.5)) tree(R, x, b[4], z, ts);
    }
    const ns = Math.round((area / 40) * rng.r(0.4, 1.2));
    for (let k = 0; k < ns; k++) {
      const x = rng.r(b[0], b[2]), z = rng.r(b[1], b[3]), r = rng.r(0.7, 2);
      const c = rng.chance(0.2) ? rng.pick([[0.7, 0.3, 0.3], [0.8, 0.7, 0.3], [0.6, 0.4, 0.7], [0.85, 0.8, 0.75]]) : [rng.r(0.2, 0.34), rng.r(0.38, 0.5), rng.r(0.14, 0.24)];
      g.blob(x, b[4] + r * 0.4, z, r, r * 0.6, r, c, MAT.FOLIAGE, 0, rng, 0);
    }
    if (++tc % 12 === 0) yield;
  }
  // gardeners and strollers on the walks
  for (let k = 0; k < 40; k++) {
    const x = x0 + 10 + Math.round(rng.r(0, (x1 - x0 - 20) / cs)) * cs, z = rng.r(zb + 20, za - 20);
    R.walk([x, y0 + 0.03, z], [x, y0 + 0.03, z - rng.r(10, 60)]);
  }
  yield;
  // hanging gardens on the far wall
  for (let y = y0 + rng.r(18, 30); y < y1 - 30; y += rng.r(18, 34)) {
    const d = rng.r(3, 7);
    g.box(x0, y - 1.2, zb, x0 + d, y, za, R.trim, MAT.MASONRY, 0, { skip: 'nx' });
    vines(R, [x0 + d, y - 0.2, zb + 4], [x0 + d, y - 0.2, za - 4], rng.r(8, 22), 0.5);
    for (let z = za - 8; z > zb + 8; z -= rng.r(5, 16)) {
      const r = rng.r(1.2, 2.6);
      g.blob(x0 + d * 0.5, y + r * 0.5, z, r, r * 0.7, r, [rng.r(0.2, 0.32), rng.r(0.4, 0.5), rng.r(0.14, 0.24)], MAT.FOLIAGE, 0, rng, 0);
    }
    if (y - y0 < 120) R.crowd([x0 + d * 0.5, y + 0.03, zb + 8], [x0 + d * 0.5, y + 0.03, za - 8], rng.i(1, 4), d * 0.2);
  }
  // light
  const lightCol = mixc(R.fog, [1, 0.95, 0.8], 0.6);
  const no = nearSkin ? rng.i(0, 1) : rng.i(2, 4);
  for (let k = 0; k < no; k++) oculus(R, rng.r(x0 + 60, x1 - 60), y1, rng.r(zb + 60, za - 60), rng.r(16, 34), lightCol, 1.1);
  // pergola near the path with a lantern or two
  for (let k = 0; k < 6; k++) {
    const t = rng.r(0.15, 0.85), x = clamp(lerp(0, exX, t) + rng.r(-40, 40), x0 + 20, x1 - 20), z = lerp(za, zb, t);
    if (wet(x, z) || inBed(x, z) || !R.clear(x, y0 + 4, z, 12)) continue;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + sx * 4 - 0.2, y0, z + sz * 5 - 0.2, x + sx * 4 + 0.2, y0 + 4, z + sz * 5 + 0.2, R.wood, MAT.WOOD);
    for (let i = -5; i <= 5; i += 1.6) g.box(x - 4.6, y0 + 4, z + i - 0.1, x + 4.6, y0 + 4.2, z + i + 0.1, R.wood, MAT.WOOD);
    vines(R, [x - 4.6, y0 + 4, z - 5], [x - 4.6, y0 + 4, z + 5], 3, 1.2);
    vines(R, [x + 4.6, y0 + 4, z - 5], [x + 4.6, y0 + 4, z + 5], 3, 1.2);
    const p = lamp(R, x, y0, z, 2.6, 0.8);
    R.light(p[0], p[1], p[2], mulc(WARM, 0.8), 22);
    R.crowd([x - 2, y0 + 0.03, z - 3], [x + 2, y0 + 0.03, z + 3], rng.i(1, 3), 1.5, { speed: 0.01 });
  }
  for (let k = 0; k < 5; k++) R.flock(rng.r(x0 + 50, x1 - 50), rng.r(y0 + 20, y1 - 40), rng.r(zb + 50, za - 50), rng.r(20, 60), rng.i(8, 26));
  void panel;
}
