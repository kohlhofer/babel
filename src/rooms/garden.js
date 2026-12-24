// Halls gone green: planted once, and left. The beds have run wild and the
// vault has begun to come down on them.
import { MAT } from '../geo.js';
import { mixc, clamp, lerp } from '../rng.js';
import { TH, MAX, upward, PORTAL, evenly, palette, mood, shell, road, fitX, driftX, tree, snag, cypress, vines, column, lamp, skinWall, tuft } from './common.js';
import { drum } from './ruin.js';
import { oculus } from './hall.js';

export function* garden(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const moodKind = rng.pick(['green', 'gold', 'haze', 'pale', 'green']);
  mood(R, moodKind);
  const W = rng.r(100, MAX.w), H = rng.r(44, MAX.h), L = rng.r(140, 205);
  const drop = rng.r(6, 12);
  let x0 = -W * rng.r(0.35, 0.65), x1;
  const nearSkin = R.skinX - (x0 + W) < 80 && rng.chance(0.9);
  if (nearSkin) { x1 = R.skinX; x0 = x1 - W; if (x0 > -40) x0 = Math.max(-40, x1 - MAX.w); }
  else { x1 = x0 + W; [x0, x1] = fitX(R, x0, x1); }
  const y0 = -drop, y1 = H - drop, za = -TH, zb = -L + TH;
  const exX = clamp(driftX(R, 50), x0 + 24, x1 - 24);
  const exY = upward(rng) * rng.r(2, Math.min(8, drop - 2));
  R.exit = [exX, exY, -L];
  R.speed = 7;
  const grass = [0.29, 0.32, 0.17];
  const at = evenly(za, zb, rng.r(26, 38));
  shell(R, { x0, x1, y0, y1, L, bay: (at[0] - at[1]) / 3, noRight: nearSkin, ribs: { at, arch: true, depth: rng.r(2.4, 4), width: rng.r(2.6, 4) } });
  if (nearSkin) skinWall(R, x1, za, zb, y0, y1, { at, key: 0.8, beam: 0.3 });
  yield;

  // a path that wanders
  const n = rng.i(3, 5);
  const pts = [[0, 0, za], [0, 0, za - 16], [rng.r(-8, 8), y0, za - 16 - drop * 2.2]];
  for (let k = 1; k < n; k++) {
    const t = k / n;
    pts.push([clamp(lerp(0, exX, t) + rng.r(-28, 28), x0 + 16, x1 - 18), y0, lerp(za - 46, zb + 46, t), { pitch: rng.r(-0.05, 0.25) }]);
  }
  pts.push([exX + rng.r(-5, 5), y0, zb + 18 + (exY - y0) * 2.2], [exX, exY, zb + 16], [exX, exY, zb]);
  road(R, pts, { floorY: y0 - 0.05, width: 5, speed: 7, lamps: 0, parapet: false, col: mixc(R.pave, [0.75, 0.7, 0.6], 0.5), pier: 24 });
  R.ways.unshift({ p: [0, PORTAL.eye, 0], speed: 8, yaw: 0, pitch: 0, wander: 1 });
  R.way(exX, exY + PORTAL.eye, -L);
  yield;

  // a parterre: raised beds between paved walks, some of them pools
  const pools = [], beds = [];
  const cs = rng.r(17, 28);
  for (let bx = x0 + 6; bx + cs < x1 - 6; bx += cs) {
    for (let bz = za - 8; bz - cs > zb + 8; bz -= cs) {
      const m = rng.r(1.6, 2.8);
      const a = [bx + m, bz - cs + m, bx + cs - m, bz - m]; // x0,z0,x1,z1
      if (!R.clearBox(a[0], y0, a[1], a[2], y0 + 8, a[3], 4.5)) continue;
      const kind = rng.f();
      if (kind < 0.92) R.take(a[0], y0, a[1], a[2], y0 + 6, a[3]);
      if (kind < 0.14) {
        g.box(a[0], y0 + 0.02, a[1], a[2], y0 + 0.4, a[3], [0.08, 0.16, 0.16], MAT.WATER, 0, { skip: 'ny,px,nx,pz,nz' });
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
        const h = rng.r(0.5, 1.1) + (rng.chance(0.15) ? rng.r(0.8, 2) : 0);
        g.box(a[0], y0, a[1], a[2], y0 + h, a[3], R.trim, MAT.MASONRY, 0.5, { skip: 'ny,py' });
        g.quad([a[0] + 0.6, y0 + h - 0.1, a[3] - 0.6], [a[2] - 0.6, y0 + h - 0.1, a[3] - 0.6], [a[2] - 0.6, y0 + h - 0.1, a[1] + 0.6], [a[0] + 0.6, y0 + h - 0.1, a[1] + 0.6], grass, MAT.FOLIAGE);
        g.box(a[0], y0 + h - 0.1, a[1], a[2], y0 + h, a[1] + 0.6, R.trim, MAT.SMOOTH);
        g.box(a[0], y0 + h - 0.1, a[3] - 0.6, a[2], y0 + h, a[3], R.trim, MAT.SMOOTH);
        g.box(a[0], y0 + h - 0.1, a[1] + 0.6, a[0] + 0.6, y0 + h, a[3] - 0.6, R.trim, MAT.SMOOTH);
        g.box(a[2] - 0.6, y0 + h - 0.1, a[1] + 0.6, a[2], y0 + h, a[3] - 0.6, R.trim, MAT.SMOOTH);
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
    const rx = rng.r(x0 + 18, x1 - 18), gap = rng.r(8, 13), cr = rng.r(0.9, 1.6), ch = rng.r(12, 22);
    let prev = null;
    for (let z = za - 20; z > zb + 20; z -= gap) {
      if (wet(rx, z) || inBed(rx, z) || !R.clear(rx, y0 + 4, z, cr * 2 + 5)) { prev = null; continue; }
      const broken = rng.chance(0.3);
      const h = broken ? ch * rng.r(0.2, 0.7) : ch;
      if (R.clearXZ(rx, z, cr * 1.6, y0, y0 + h, 2.5)) {
        if (!broken) column(R, rx, y0, z, cr, h, 0);
        else {
          // snapped, the rest of it lying where it rolled
          g.lathe(rx, z, [[cr * 1.45, y0], [cr * 1.45, y0 + cr * 0.6], [cr, y0 + cr], [cr * 0.95, y0 + h]], 20, R.stone, MAT.MASONRY, 0, 0.07);
          g.chunk(rx, y0 + h, z, cr * 1.9, cr * 0.9, cr * 1.8, R.stone, rng, MAT.SMOOTH, 0, 0.45);
          for (let q = 0; q < 3; q++) { const dx = rx + rng.r(-1, 1) * cr * 4, dz = z + rng.r(-1, 1) * cr * 4; if (R.clear(dx, y0 + 3, dz, cr + 5) && !inBed(dx, dz)) drum(R, dx, y0, dz, cr * 0.95, cr * 2); }
        }
      }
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
    const big = rng.chance(0.14) && area > 180;
    const bs = rng.r(1.9, 2.9);
    if (big && R.clearXZ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 4.5 * bs, b[4], b[4] + 14 * bs, 3)) tree(R, (b[0] + b[2]) / 2, b[4], (b[1] + b[3]) / 2, bs);
    const nt = big ? 0 : Math.round((area / 60) * rng.r(0.3, 1.4));
    const style = rng.i(0, 2);
    for (let k = 0; k < nt; k++) {
      const x = rng.r(b[0], b[2]), z = rng.r(b[1], b[3]);
      const ts = rng.r(0.6, style === 1 ? 1 : 1.35);
      if (style === 0) { const cs = rng.r(0.6, 1.1); if (R.clearXZ(x, z, 1.8 * cs, b[4], b[4] + 16 * cs, 2)) cypress(R, x, b[4], z, cs); }
      else if (R.clearXZ(x, z, 4.6 * ts, b[4], b[4] + 13 * ts, 2.5)) (rng.chance(0.2) ? snag : tree)(R, x, b[4], z, ts);
    }
    const ns = Math.round((area / 22) * rng.r(0.4, 1.2));
    for (let k = 0; k < ns; k++) {
      const x = rng.r(b[0], b[2]), z = rng.r(b[1], b[3]), r = rng.r(0.5, 1.3);
      const c = rng.chance(0.2) ? rng.pick([[0.46, 0.3, 0.2], [0.46, 0.42, 0.26], [0.36, 0.3, 0.24]]) : [rng.r(0.18, 0.28), rng.r(0.27, 0.36), rng.r(0.11, 0.18)];
      g.blob(x, b[4] + r * 0.4, z, r, r * 0.6, r, c, MAT.FOLIAGE, 0, rng, 0);
    }
    if (++tc % 12 === 0) yield;
  }
  // weeds up through the paving
  for (let k = 0; k < 420; k++) tuft(R, rng.r(x0 + 6, x1 - 6), y0, rng.r(zb + 6, za - 6), rng.r(0.7, 2));
  yield;
  // hanging gardens on the far wall
  // on the storey lines, so the ledges run between the windows
  for (let y = y0 + ((at[0] - at[1]) * 1.6) / 3; y < y1 - 20; y += ((at[0] - at[1]) * 1.6) / 3 * rng.i(1, 2)) {
    const d = rng.r(1.8, 3);
    g.box(x0, y - 1.2, zb, x0 + d, y, za, R.trim, MAT.MASONRY, 0, { skip: 'nx' });
    vines(R, [x0 + d, y - 0.2, zb + 4], [x0 + d, y - 0.2, za - 4], rng.r(4, 10), 0.5);
    for (let z = za - 8; z > zb + 8; z -= rng.r(5, 16)) {
      const r = rng.r(0.7, 1.4);
      g.blob(x0 + d * 0.5, y + r * 0.5, z, r, r * 0.7, r, [rng.r(0.18, 0.27), rng.r(0.27, 0.36), rng.r(0.11, 0.18)], MAT.FOLIAGE, 0, rng, 0);
    }
  }
  // light
  for (let k = nearSkin ? rng.i(1, 2) : rng.i(3, 5); k > 0; k--) oculus(R, rng.r(x0 + 18, x1 - 18), rng.r(zb + 20, za - 20), rng.r(6, 12));
  { const w = R.ways[Math.floor(R.ways.length * 0.5)].p, H2 = y1 - w[1], d = R.keyDir; if (d[1] > 0.6) oculus(R, w[0] + (d[0] / d[1]) * H2, w[2] + (d[2] / d[1]) * H2, rng.r(8, 12)); }
  // pergolas, their slats dropping out
  for (let k = 0; k < 6; k++) {
    const t = rng.r(0.15, 0.85), x = clamp(lerp(0, exX, t) + rng.r(-26, 26), x0 + 12, x1 - 12), z = lerp(za, zb, t);
    if (wet(x, z) || inBed(x, z) || !R.clear(x, y0 + 4, z, 9)) continue;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + sx * 4 - 0.2, y0, z + sz * 5 - 0.2, x + sx * 4 + 0.2, y0 + 4, z + sz * 5 + 0.2, R.wood, MAT.WOOD);
    for (const e of [-4, 4]) g.box(x + e - 0.12, y0 + 3.8, z - 5.3, x + e + 0.12, y0 + 4, z + 5.3, R.wood, MAT.WOOD);
    for (let i = -5; i <= 5; i += 1.6) if (rng.chance(0.7)) g.box(x - 4.6, y0 + 4, z + i - 0.1, x + 4.6, y0 + 4.2, z + i + 0.1, R.wood, MAT.WOOD);
    vines(R, [x - 4.6, y0 + 4, z - 5], [x - 4.6, y0 + 4, z + 5], 3, 1.2);
    vines(R, [x + 4.6, y0 + 4, z - 5], [x + 4.6, y0 + 4, z + 5], 3, 1.2);
    lamp(R, x, y0, z, 2.6);
  }
  for (let k = 0; k < 5; k++) R.flock(rng.r(x0 + 25, x1 - 25), rng.r(y0 + 14, y1 - 14), rng.r(zb + 30, za - 30), rng.r(10, 24), rng.i(8, 26));
}
