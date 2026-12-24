// The great halls: forests of colossal columns. Whoever lived here built
// against the walls and round the feet of the piers, and has gone.
import { MAT } from '../geo.js';
import { clamp } from '../rng.js';
import { TH, MAX, upward, PORTAL, SHORE, palette, mood, shell, road, column, tree, snag, fitX, skinWall, BAND, colossus, chandelier, banner } from './common.js';
import { skyHole } from './ruin.js';

// Daylight from above: an oculus that was meant, or a hole that was not.
export function oculus(R, x, z, r, o = {}) {
  return skyHole(R, x, z, r, { clean: R.rng.chance(0.3), ...o });
}

export function* hall(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const moodKind = rng.pick(['haze', 'gold', 'blue', 'dusk', 'rose', 'pale', 'haze']);
  mood(R, moodKind);
  const W = rng.r(88, MAX.w - 8), H = rng.r(46, MAX.h), L = rng.r(120, 200);
  const drop = Math.min(rng.r(9, Math.min(20, H * 0.3)), (0.38 * (L - 20) - 9) / 1.75 - 4);
  const sx = rng.r(22, 34), sz = rng.r(24, 36);
  let x0 = -sx * (Math.floor(rng.r(1, W / sx - 1)) + 0.0), x1 = x0 + Math.round(W / sx) * sx;
  // near the skin: push the hall right up to it and open windows
  const nearSkin = R.skinX - x1 < 90 && R.skinX < MAX.w - sx * 0.6 && rng.chance(0.9);
  if (nearSkin) {
    const k = Math.floor((R.skinX - 1) / sx);
    x1 = R.skinX;
    x0 = Math.max(Math.min(x0, x1 - Math.round(W / sx) * sx), x1 - MAX.w);
    void k;
  } else {
    [x0, x1] = fitX(R, x0, x1);
  }
  const y0 = -drop, y1 = H - drop;
  // aisles are at multiples of sx from the entry; the exit sits on one
  const loI = Math.ceil((Math.max(x0 + sx * 0.5, -BAND + 100 - R.ex)) / sx), hiI = Math.floor((Math.min(x1 - sx * 0.5, -SHORE - R.ex)) / sx);
  const ei = clamp(rng.i(-2, 2), Math.min(loI, hiI), Math.max(loI, hiI));
  const exX = ei * sx;
  let plan = rng.weighted([['viaduct', 3], ['descend', 2]]);
  {
    // down to the floor and up again only where both stairs and the crossing between them fit
    const n = Math.max(3, Math.floor((L - 2 * TH) / sz)), s = (L - 2 * TH) / n, down = drop * 1.75 + 9, up = (4 + drop) * 1.75 + 9, room = (L - 2 * TH) * 0.38;
    const a = Math.ceil((down + 20) / s), b = Math.floor((L - 2 * TH - 14 - up - 12) / s);
    if (down > room || up > room || a > b) plan = 'viaduct';
  }
  const exY = plan === 'viaduct' ? upward(rng) * rng.r(2, Math.max(2.5, Math.min(8, (sx - 13.5) * 0.55, y1 - 24))) : rng.r(0, 4);
  R.exit = [exX, exY, -L];
  // the columns set the measure: ribs, windows and end walls all answer to them
  const nz = Math.max(3, Math.floor((L - 2 * TH) / sz)), szz = (L - 2 * TH) / nz;
  const cr = sx * rng.r(0.06, 0.1), xsList = [], at = [];
  for (let x = Math.ceil((x0 + cr * 2) / sx - 0.5) * sx + sx * 0.5; x < x1 - cr * 2; x += sx) if (x - x0 > sx * 0.35 && x1 - x > sx * 0.35) xsList.push(x);
  for (let j = 0; j < nz; j++) at.push(-TH - (j + 0.5) * szz);
  const ys = y1 - cr * 1.2 - sx * 0.32; // where the vault springs
  shell(R, { x0, x1, y0, y1, L, bay: szz / rng.i(2, 3), noRight: nearSkin, ribs: { at, width: cr * 1.6 }, cuts: xsList });
  if (nearSkin) skinWall(R, x1, -TH, -L + TH, y0, y1, { at, mat: MAT.MASONRY });
  yield;

  // the road
  const crossJ = rng.i(1, nz - 1);
  const zc = -TH - crossJ * szz;
  let pts;
  // the way never runs straight from door to door: it steps from aisle to aisle, so the hall is seen across as well as along
  const aisles = (jA, jB) => {
    const lo = Math.ceil((x0 + sx * 0.5) / sx), hi = Math.floor((x1 - sx * 0.5) / sx);
    let seq;
    if (ei === 0) { const d = [1, -1].filter((v) => v >= lo && v <= hi); if (!d.length) return null; seq = [rng.pick(d), 0]; }
    else if (Math.abs(ei) === 1) { const o = -ei; seq = o >= lo && o <= hi && rng.chance(0.5) ? [o, ei] : [ei]; }
    else { seq = []; for (let v = Math.sign(ei); v !== ei + Math.sign(ei); v += Math.sign(ei)) seq.push(v); }
    const js = [];
    for (let j = jA; j <= jB; j++) js.push(j);
    if (js.length < seq.length) return null;
    while (js.length > seq.length) js.splice(rng.i(0, js.length - 1), 1);
    return seq.map((v, k) => [v * sx, -TH - js[k] * szz]);
  };
  if (plan === 'viaduct') {
    const cr = aisles(1, nz - 1);
    pts = [[0, 0, -TH]];
    if (cr) {
      let x = 0;
      cr.forEach(([nx, z], k) => { const last = k === cr.length - 1; pts.push([x, 0, z], [nx, last ? exY : 0, z]); x = nx; });
    } else {
      pts.push([0, 0, zc]);
      if (exX !== 0) pts.push([exX, exY, zc]);
      else if (exY !== 0) { pts[1] = [0, 0, zc + szz * 0.4]; pts.push([0, exY, zc - szz * 0.4]); }
    }
    pts.push([exX, exY, -L + TH]);
    road(R, pts, { floorY: y0, width: rng.r(7, 9), speed: 9 });
  } else {
    let zd = -TH - Math.min(drop * 1.75 + 9, (L - 2 * TH) * 0.38);
    let zu = -L + TH + 14 + Math.min((exY - y0) * 1.75 + 9, (L - 2 * TH) * 0.38);
    // the crossing must run along an aisle, never through a row of columns
    const jLo = Math.ceil((-TH - (zd - 20)) / szz), jHi = Math.floor((-TH - (zu + 12)) / szz);
    const jm = jLo <= jHi ? clamp(crossJ, jLo, jHi) : clamp(Math.round((jLo + jHi) / 2), 1, nz - 1);
    const zm = -TH - jm * szz;
    if (exX !== 0) { zd = Math.max(zd, zm + 20); zu = Math.min(zu, zm - 12); }
    pts = [[0, 0, -TH - 14], [0, y0, zd - 14]];
    const cr = jLo <= jHi ? aisles(jLo, jHi) : null;
    if (cr) {
      let x = 0;
      zd = Math.max(zd, cr[0][1] + 20); zu = Math.min(zu, cr[cr.length - 1][1] - 12);
      pts[1] = [0, y0, zd - 14];
      for (const [nx, z] of cr) { pts.push([x, y0, z], [nx, y0, z]); x = nx; }
    } else if (exX !== 0) {
      pts.push([0, y0, zm], [exX, y0, zm]);
    }
    pts.push([exX, y0, zu], [exX, exY, -L + TH + 14]);
    R.way(0, PORTAL.eye, -TH);
    g.box(-8, -1.6, -TH - 14, 8, 0, -TH, R.pave, MAT.MASONRY);
    g.box(exX - 8, exY - 1.6, -L + TH, exX + 8, exY, -L + TH + 14, R.pave, MAT.MASONRY);
    road(R, pts, { floorY: y0 - 0.1, width: 8, speed: 8.5, pier: 24 });
  }
  yield;

  // columns
  const style = rng.i(0, 2);
  const cols = [];
  for (const x of xsList) {
    for (let j = 0; j < nz; j++) {
      const z = -TH - (j + 0.5) * szz;
      column(R, x, y0, z, cr, H - cr * 1.2, style);
      cols.push([x, z]);
      R.take(x - cr * 1.6, y0, z - cr * 1.6, x + cr * 1.6, y1, z + cr * 1.6);
    }
    yield;
  }
  R.site.piers = cols.map(([x, z]) => [x, z, cr * 1.5]);
  R.site.pierTown = 0.22;
  // vault ribs between capitals
  for (let j = 0; j < nz; j++) {
    const z = -TH - (j + 0.5) * szz;
    const xs = [x0 - cr, ...xsList, x1 + cr];
    for (let i = 0; i < xs.length - 1; i++) {
      g.arch(xs[i] + cr, xs[i + 1] - cr, ys, Math.min(sx * 0.32, (xs[i + 1] - xs[i]) / 2 - cr), y1, z - cr * 0.7, z + cr * 0.7, R.stone, MAT.MASONRY, 0, 10);
    }
  }
  yield;
  for (const x of xsList) {
    g.push();
    g.translate(x, 0, -TH);
    g.rotY(Math.PI / 2);
    for (let j = -1; j < nz; j++) {
      const a = j < 0 ? 0 : (j + 0.5) * szz + cr, b = j === nz - 1 ? L - 2 * TH : (j + 1.5) * szz - cr;
      g.arch(a, b, ys, Math.min(szz * 0.3, (b - a) / 2), y1, -cr * 0.7, cr * 0.7, R.stone, MAT.MASONRY, 0, 10);
    }
    g.pop();
  }
  yield;

  // light from above
  for (let k = nearSkin ? rng.i(1, 2) : rng.i(3, 5); k > 0; k--) {
    oculus(R, rng.r(x0 + 14, x1 - 14), rng.r(-L + 26, -26), Math.min(sx, szz) * rng.r(0.18, 0.34));
  }
  // one over the way itself, so it leads out of shadow into light
  { const w = R.ways[Math.floor(R.ways.length * rng.r(0.35, 0.65))].p, H2 = y1 - w[1]; oculus(R, w[0] + R.keyDir[0] / R.keyDir[1] * H2, w[2] + R.keyDir[2] / R.keyDir[1] * H2, Math.min(sx, szz) * 0.3); }

  // what has taken root where the rain gets in
  for (const h of R.ceils[0].holes) for (let t = 0; t < 5; t++) {
    const tx = clamp(h.x + rng.r(-1, 1) * h.r * 2, x0 + 8, x1 - 8), tz = h.z + rng.r(-1, 1) * h.r * 2, ts = rng.r(0.7, 1.5);
    if (R.free(tx - 2, y0, tz - 2, tx + 2, y0 + 13 * ts, tz + 2, 5)) (rng.chance(0.65) ? tree : snag)(R, tx, y0, tz, ts);
  }
  yield;
  // guardians, hanging lamps, banners
  const ns = rng.chance(0.7) ? rng.i(2, 8) : 0;
  for (let k = 0; k < ns; k++) {
    const side = k % 2 ? 1 : -1, j = rng.i(1, nz - 1);
    const sxp = (k < ns / 2 ? 0 : exX) + side * sx * 0.3, szp = -TH - j * szz;
    const sh = H * rng.r(0.24, 0.4);
    if (R.free(sxp - sh * 0.27, y0, szp - sh * 0.27, sxp + sh * 0.27, y0 + sh, szp + sh * 0.27, 4)) R.take(sxp - sh * 0.3, y0, szp - sh * 0.3, sxp + sh * 0.3, y0 + sh, szp + sh * 0.3), colossus(R, sxp, y0, szp, sh, side > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
  const nc = rng.i(2, 7);
  for (let k = 0; k < nc; k++) {
    const cxp = rng.i(Math.ceil(x0 / sx) + 1, Math.floor(x1 / sx) - 1) * sx, czp = -TH - rng.i(1, nz - 1) * szz;
    const dropC = Math.min(H * rng.r(0.3, 0.7), H - drop - 13);
    if (dropC > 9 && R.clearXZ(cxp, czp, 8, y1 - dropC - 3, y1, 6)) chandelier(R, cxp, y1, czp, dropC, rng.r(2, 3.6));
  }
  if (rng.chance(0.6)) {
    for (const x of xsList) for (let j = 0; j < nz; j++) {
      if (!rng.chance(0.3)) continue;
      const z = -TH - (j + 0.5) * szz, bh = H * rng.r(0.15, 0.3), by = y0 + H * rng.r(0.5, 0.75);
      const side = rng.sign();
      if (R.clearBox(x - cr - 8, by - bh - 8, z - 6, x + cr + 8, by, z + 6, 3)) banner(R, x + side * (cr + 0.6), by, z, cr * 1.1, bh, (side * Math.PI) / 2);
    }
  }
  // the birds have it now
  for (let k = 0; k < 3; k++) R.flock(rng.r(x0 + 30, x1 - 30), rng.r(y0 + 24, y1 - 16), rng.r(-L + 40, -40), rng.r(12, 26), rng.i(6, 16));
  if (plan === 'viaduct') {
    // waypoints: the road already laid them between the throats
    R.ways.unshift({ p: [0, PORTAL.eye, 0], speed: 9, yaw: 0, pitch: 0, wander: 1 });
  } else {
    R.ways.unshift({ p: [0, PORTAL.eye, 0], speed: 9, yaw: 0, pitch: 0, wander: 1 });
  }
  R.way(exX, exY + PORTAL.eye, -L);
}
