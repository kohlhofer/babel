// The heights. Nobody below knows these floors exist: roofless naves, piers
// that stop in mid-air, cloud pooled on the floor,
// and no sign that the work ever went on.
import { MAT } from '../geo.js';
import { mulc, mixc, clamp } from '../rng.js';
import { TH, MAX, upward, PORTAL, palette, shell, road, fitX, driftX, scaffold, crane, skyPalette, aisleRoute, rubble } from './common.js';
import { facadeBox } from './arch.js';

export function* summit(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const sky = (R.sky = skyPalette(rng, R.climate.hour, R.climate.air));
  sky.seaH = 60;
  R.fog = [sky.hor[0], sky.hor[1], sky.hor[2], 1 / rng.r(700, 1100)];
  R.fogUp = [sky.zen[0] / sky.hor[0] * 0.5 + 0.5, sky.zen[1] / sky.hor[1] * 0.5 + 0.5, sky.zen[2] / sky.hor[2] * 0.5 + 0.5];
  R.sunReach = 200; R.sunAbove = 120; R.fogH = 260;
  R.ambS = mulc(mixc(sky.zen, sky.hor, 0.5), 0.34);
  R.ambG = mulc(sky.hor, 0.12);
  R.keyDir = [sky.sun[0], Math.max(0.3, sky.sun[1]), sky.sun[2]];
  R.keyCol = mulc(sky.key, 1.75);
  // cloud lies on the floor; the piers stand up out of it
  R.sea = -rng.r(15, 21); R.seaSoft = 13;
  R.seaCol = mixc(sky.cloud, sky.cloudSh, 0.4);

  const W = rng.r(110, MAX.w), L = rng.r(145, 210), drop = 34, HW = rng.r(20, 36);
  let [x0, x1] = fitX(R, -W * rng.r(0.4, 0.6), 0);
  x1 = x0 + W;
  [x0, x1] = fitX(R, x0, x1);
  const y0 = -drop, y1 = HW, za = -TH, zb = -L + TH;
  const sx = rng.r(30, 40), sz = rng.r(32, 42);
  const ei = clamp(Math.round(driftX(R, 70) / sx), Math.ceil((x0 + 18) / sx), Math.floor((x1 - 18) / sx));
  const exX = ei * sx, exY = upward(rng) * rng.r(3, 9);
  R.exit = [exX, exY, -L];
  R.speed = 8.5;
  R.noGlance = true;
  shell(R, { x0, x1, y0, y1, L, bay: rng.r(8, 13), ceil: false });
  R.site = null; // the floor is lost in cloud
  yield;

  // the walls go on up in ragged courses, no two stretches the same height
  const th = 6;
  const rag = (along, fixed, a, b, inward) => {
    for (let u = a; u < b;) {
      const len = Math.min(b - u, rng.r(12, 34));
      let top = y1 + (rng.chance(0.35) ? 0 : rng.r(3, 30));
      for (let s = 0; s < 3 && top > y1 + 1; s++) {
        const ua = u + (len * s) / 6, ub = u + len - (len * s) / 6, lo = s === 0 ? y1 : top - (top - y1) * 0.22;
        if (along === 'z') g.box(Math.min(fixed, fixed + inward * th), lo, -ub, Math.max(fixed, fixed + inward * th), top, -ua, R.stone, s ? MAT.MASONRY : MAT.ARCADE, s ? 0 : 6, { skip: 'ny' });
        else g.box(ua, lo, Math.min(fixed, fixed + inward * th), ub, top, Math.max(fixed, fixed + inward * th), R.stone, s ? MAT.MASONRY : MAT.ARCADE, s ? 0 : 6, { skip: 'ny' });
        top += (top - y1) * 0.22;
      }
      u += len;
    }
  };
  rag('z', x0, -za, -zb, -1); rag('z', x1, -za, -zb, 1);
  rag('x', za, x0, x1, 1); rag('x', zb, x0, x1, -1);
  yield;

  // one thin causeway across, on piers that go down into the cloud
  const nz = Math.max(4, Math.floor((L - 2 * TH) / sz)), szz = (L - 2 * TH) / nz;
  const zc = za - rng.i(2, nz - 2) * szz;
  const up = () => ({ pitch: rng.r(0.3, 0.55), yaw: rng.r(-0.5, 0.5) });
  const rt = aisleRoute(rng, ei, Math.ceil((x0 + 18) / sx), Math.floor((x1 - 18) / sx), 1, nz - 1);
  const pts = [[0, 0, za], [0, 0, za - 16, up()]];
  if (rt) {
    let x = 0;
    rt.forEach(([v, j], k) => { const z = za - j * szz, last = k === rt.length - 1; if (z < za - 20) pts.push([x, 0, z, { pitch: -0.3, yaw: rng.r(-0.6, 0.6) }]); else pts[1] = [x, 0, z, up()]; pts.push([v * sx, last ? exY : 0, z, up()]); x = v * sx; });
  } else {
    pts.push([0, 0, zc, { pitch: -0.3, yaw: rng.r(-0.6, 0.6) }]);
    if (exX !== 0) pts.push([exX, exY, zc, up()]);
    else if (exY !== 0) pts.splice(2, 1, [0, 0, zc + 16, up()], [0, exY, zc - 16, up()]);
  }
  pts.push([exX, exY, zb + 16, up()], [exX, exY, zb]);
  road(R, pts, { floorY: y0, width: 7, speed: 8.5, pier: 26, lamps: 1e9 });
  R.ways.unshift({ p: [0, PORTAL.eye, 0], speed: 8.5, yaw: 0, pitch: 0, wander: 1 });
  R.way(exX, exY + PORTAL.eye, -L);
  yield;

  // the piers: each a tower in itself, each abandoned at a different height
  const tops = new Map();
  let n = 0;
  const xs = [];
  for (let x = Math.ceil((x0 + 9) / sx - 0.5) * sx + sx * 0.5; x < x1 - 9; x += sx) xs.push(x);
  for (const x of xs) {
    for (let j = 0; j < nz; j++) {
      const z = za - (j + 0.5) * szz;
      if (rng.chance(0.4)) continue;
      const r = rng.r(3, 5);
      if (!R.clearXZ(x, z, r, y0, 200, 5)) continue;
      const h = rng.chance(0.3) ? rng.r(-9, 7) : rng.r(14, MAX.h - 16);
      const top = h;
      facadeBox(R, x - r, y0, z - r, x + r, top, z + r, r * 0.66, R.stone, '', { plain: true, depth: 0.8 });
      g.quad([x - r, top, z + r], [x + r, top, z + r], [x + r, top, z - r], [x - r, top, z - r], R.pave, MAT.MASONRY);
      rubble(R, x - rng.sign() * r * 0.5, top, z + rng.sign() * r * 0.5, r * 0.3, r * 0.12);
      // string courses, so the eye can count the storeys
      for (let yy = y0 + r * 0.66 * 1.6 * 4; yy < top - 4; yy += r * 0.66 * 1.6 * 4) g.box(x - r - 0.5, yy - 0.5, z - r - 0.5, x + r + 0.5, yy + 0.2, z + r + 0.5, R.trim, MAT.MASONRY);
      // the last courses, laid part way round
      const r2 = r * rng.r(0.55, 0.85), hx = rng.sign() * (r - r2), hz = rng.sign() * (r - r2), h2 = rng.r(2, 8);
      g.box(x + hx - r2, top, z + hz - r2, x + hx + r2, top + h2, z + hz + r2, R.stone, MAT.MASONRY, 0, { skip: 'ny' });
      if (rng.chance(0.6)) scaffold(R, x - hx * 0.4, top, z - hz * 0.4, r * 1.1, r * 1.1, rng.r(5, 11), { fallen: false });
      if (rng.chance(0.55)) crane(R, x + hx, top + h2, z + hz, rng.r(0.5, 0.9), rng.r(0, 6.28));
      tops.set(x + ':' + j, { top, r, z });
      if (++n % 6 === 0) yield;
    }
  }
  // great arches thrown between a few of them, some never closed
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < nz; j++) {
    const a = tops.get(xs[i] + ':' + j), b = tops.get(xs[i + 1] + ':' + j);
    if (!a || !b || !rng.chance(0.4)) continue;
    const spring = Math.min(a.top, b.top) - rng.r(9, 14);
    if (spring < 14) continue;
    const xa = xs[i] + a.r, xb = xs[i + 1] - b.r, rise = (xb - xa) * 0.5, d = Math.min(a.r, b.r) * 0.6;
    if (!R.clearBox(xa, spring - 3, a.z - d, xb, spring + rise + 5, a.z + d, 6)) continue;
    if (rng.chance(0.55)) g.arch(xa, xb, spring, rise, spring + rise + 3.5, a.z - d, a.z + d, R.stone, MAT.MASONRY, 0, 20);
    else {
      // only the springers were ever set
      const segs = 16, kmax = rng.i(2, 5), cx = (xa + xb) / 2;
      for (let k = 0; k < segs; k++) {
        if (k >= kmax && k < segs - kmax) continue;
        g.push();
        g.translate(cx, spring, a.z);
        g.rotZ((Math.PI * (k + 0.5)) / segs - Math.PI / 2);
        g.box(-rise * 0.105, rise, -d, rise * 0.105, rise + 3.5, d, R.stone, MAT.MASONRY);
        g.pop();
      }
    }
  }
  yield;
  for (let k = 0; k < 4; k++) R.flock(rng.r(x0 + 30, x1 - 30), rng.r(5, 60), rng.r(zb + 40, za - 40), rng.r(16, 40), rng.i(10, 30));
}
