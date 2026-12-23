// The heights. Nobody below knows these floors exist: roofless chambers the
// size of valleys, piers that stop in mid-air, cloud pooled on the floor,
// and somewhere far above one lamp that may mean the work goes on.
import { MAT } from '../geo.js';
import { mulc, mixc, clamp, lerp } from '../rng.js';
import { TH, WARM, palette, shell, road, fitX, driftX, scaffold, crane, skyPalette, aisleRoute } from './common.js';

export function* summit(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const sky = (R.sky = skyPalette(rng));
  sky.seaH = 420;
  R.fog = [sky.hor[0], sky.hor[1], sky.hor[2], 1 / rng.r(2600, 4200)];
  R.fogUp = [sky.zen[0] / sky.hor[0] * 0.5 + 0.5, sky.zen[1] / sky.hor[1] * 0.5 + 0.5, sky.zen[2] / sky.hor[2] * 0.5 + 0.5];
  R.dead = true; // nobody lives here: no window is lit
  R.ambS = mulc(mixc(sky.zen, sky.hor, 0.6), 0.85);
  R.ambG = mulc(sky.hor, 0.45);
  R.keyDir = [sky.sun[0], Math.max(0.3, sky.sun[1]), sky.sun[2]];
  R.keyCol = mulc(sky.key, 1.0);
  // cloud lies on the floor; the piers stand up out of it
  R.sea = -rng.r(120, 190);
  R.seaCol = mixc(sky.cloud, sky.cloudSh, 0.4);

  const W = rng.r(780, 960), L = rng.r(1000, 1500), drop = 520, HW = rng.r(160, 340);
  let [x0, x1] = fitX(R, -W * rng.r(0.4, 0.6), 0);
  x1 = x0 + W;
  [x0, x1] = fitX(R, x0, x1);
  const y0 = -drop, y1 = HW, za = -TH, zb = -L + TH;
  const sx = rng.r(190, 250), sz = rng.r(200, 280);
  const ei = clamp(Math.round(driftX(R, 220) / sx), Math.ceil((x0 + 60) / sx), Math.floor((x1 - 60) / sx));
  const exX = ei * sx, exY = rng.pick([0, rng.r(-30, 50)]);
  R.exit = [exX, exY, -L];
  R.speed = 17;
  R.noGlance = true;
  shell(R, { x0, x1, y0, y1, L, bay: rng.r(26, 40), ceil: false });
  yield;

  // the walls go on up in ragged courses, no two stretches the same height
  const th = 34;
  const rag = (along, fixed, a, b, inward) => {
    for (let u = a; u < b;) {
      const len = Math.min(b - u, rng.r(50, 150));
      let top = y1 + (rng.chance(0.35) ? 0 : rng.r(20, 420));
      for (let s = 0; s < 3 && top > y1 + 4; s++) {
        const ua = u + (len * s) / 6, ub = u + len - (len * s) / 6, lo = s === 0 ? y1 : top - (top - y1) * 0.22;
        if (along === 'z') g.box(Math.min(fixed, fixed + inward * th), lo, -ub, Math.max(fixed, fixed + inward * th), top, -ua, R.stone, s ? MAT.MASONRY : MAT.ARCADE, s ? 0 : 30, { skip: 'ny' });
        else g.box(ua, lo, Math.min(fixed, fixed + inward * th), ub, top, Math.max(fixed, fixed + inward * th), R.stone, s ? MAT.MASONRY : MAT.ARCADE, s ? 0 : 30, { skip: 'ny' });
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
  const rt = aisleRoute(rng, ei, Math.ceil((x0 + 60) / sx), Math.floor((x1 - 60) / sx), 1, nz - 1);
  const pts = [[0, 0, za], [0, 0, za - 60, up()]];
  if (rt) {
    let x = 0;
    rt.forEach(([v, j], k) => { const z = za - j * szz, last = k === rt.length - 1; if (z < za - 70) pts.push([x, 0, z, { pitch: -0.3, yaw: rng.r(-0.6, 0.6) }]); else pts[1] = [x, 0, z, up()]; pts.push([v * sx, last ? exY : 0, z, up()]); x = v * sx; });
  } else {
    pts.push([0, 0, zc, { pitch: -0.3, yaw: rng.r(-0.6, 0.6) }]);
    if (exX !== 0) pts.push([exX, exY, zc, up()]);
    else if (exY !== 0) pts.splice(2, 1, [0, 0, zc + 50, up()], [0, exY, zc - 50, up()]);
  }
  pts.push([exX, exY, zb + 60, up()], [exX, exY, zb]);
  road(R, pts, { floorY: y0, width: 8, speed: 17, pier: 110, lamps: 1e9, people: 0 });
  R.ways.unshift({ p: [0, 5, 0], speed: 15, yaw: 0, pitch: 0, wander: 1 });
  R.way(exX, exY + 5, -L);
  yield;

  // the piers: each a tower in itself, each abandoned at a different height
  const tops = new Map();
  let tallest = null, n = 0;
  const xs = [];
  for (let x = Math.ceil((x0 + 60) / sx - 0.5) * sx + sx * 0.5; x < x1 - 60; x += sx) xs.push(x);
  for (const x of xs) {
    for (let j = 0; j < nz; j++) {
      const z = za - (j + 0.5) * szz;
      if (rng.chance(0.4)) continue;
      const r = rng.r(18, 34);
      if (!R.clearXZ(x, z, r, y0, 2000, 10)) continue;
      const h = rng.chance(0.3) ? rng.r(-70, 50) : rng.r(120, 1500);
      const top = h;
      g.box(x - r, y0, z - r, x + r, top, z + r, R.stone, MAT.ARCADE, r * 0.5, { skip: 'ny' });
      // string courses, so the eye can count the storeys
      for (let yy = y0 + 90; yy < top - 20; yy += 130) g.box(x - r - 2.5, yy, z - r - 2.5, x + r + 2.5, yy + 5, z + r + 2.5, R.trim, MAT.MASONRY);
      // the last courses, laid part way round
      const r2 = r * rng.r(0.55, 0.85), hx = rng.sign() * (r - r2), hz = rng.sign() * (r - r2), h2 = rng.r(8, 45);
      g.box(x + hx - r2, top, z + hz - r2, x + hx + r2, top + h2, z + hz + r2, R.stone, MAT.MASONRY, 0, { skip: 'ny' });
      if (rng.chance(0.6)) scaffold(R, x - hx, top, z - hz, r * 0.9, r * 0.9, rng.r(16, 40));
      if (rng.chance(0.55)) crane(R, x + hx, top + h2, z + hz, rng.r(2.5, 6), rng.r(0, 6.28));
      tops.set(x + ':' + j, { top, r, z });
      if (!tallest || top > tallest.top) tallest = { x, z, top: top + h2 };
      if (++n % 6 === 0) yield;
    }
  }
  // great arches thrown between a few of them, some never closed
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < nz; j++) {
    const a = tops.get(xs[i] + ':' + j), b = tops.get(xs[i + 1] + ':' + j);
    if (!a || !b || !rng.chance(0.4)) continue;
    const spring = Math.min(a.top, b.top) - rng.r(60, 120);
    if (spring < 90) continue;
    const xa = xs[i] + a.r, xb = xs[i + 1] - b.r, rise = (xb - xa) * 0.5, d = Math.min(a.r, b.r) * 0.6;
    if (!R.clearBox(xa, spring - 10, a.z - d, xb, spring + rise + 30, a.z + d, 12)) continue;
    if (rng.chance(0.55)) g.arch(xa, xb, spring, rise, spring + rise + 22, a.z - d, a.z + d, R.stone, MAT.MASONRY, 0, 20);
    else {
      // only the springers were ever set
      const segs = 16, kmax = rng.i(2, 5), cx = (xa + xb) / 2;
      for (let k = 0; k < segs; k++) {
        if (k >= kmax && k < segs - kmax) continue;
        g.push();
        g.translate(cx, spring, a.z);
        g.rotZ((Math.PI * (k + 0.5)) / segs - Math.PI / 2);
        g.box(-rise * 0.105, rise, -d, rise * 0.105, rise + 20, d, R.stone, MAT.MASONRY);
        g.pop();
      }
    }
  }
  yield;
  // a single lamp, very high up. Somebody, perhaps.
  if (tallest) {
    g.box(tallest.x - 1.5, tallest.top, tallest.z - 1.5, tallest.x + 1.5, tallest.top + 3, tallest.z + 1.5, WARM, MAT.EMISSIVE, 3);
    R.glow(tallest.x, tallest.top + 1.5, tallest.z, 26, mulc(WARM, 0.9));
  }
  for (let k = 0; k < 4; k++) R.flock(rng.r(x0 + 150, x1 - 150), rng.r(-40, 300), rng.r(zb + 150, za - 150), rng.r(80, 200), rng.i(10, 30));
  void lerp;
}
