// The great halls: forests of colossal columns with whole villages
// camped between their feet.
import { MAT } from '../geo.js';
import { mulc, mixc, clamp, lerp } from '../rng.js';
import { TH, WARM, palette, mood, shell, enter, leave, road, column, house, tree, lamp, fitX, skinWall, BAND, colossus, chandelier, banner } from './common.js';

export function village(R, cx, y, cz, radius, n, o = {}) {
  const rng = R.rng;
  let placed = 0;
  for (let k = 0; k < n * 3 && placed < n; k++) {
    const a = rng.r(0, Math.PI * 2), d = radius * Math.sqrt(rng.f());
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const w = rng.r(4, 8), dd = rng.r(4, 8), h = rng.r(3, 7) + (rng.chance(0.12) ? rng.r(5, 14) : 0);
    if (o.reject && o.reject(x, z, Math.max(w, dd))) continue;
    if (!R.clearXZ(x, z, Math.max(w, dd) * 0.75, y, y + h + 5, o.margin || 6)) continue;
    house(R, x, y, z, w, dd, h, rng.r(0, Math.PI));
    if (rng.chance(0.35)) R.glow(x + rng.r(-3, 3), y + rng.r(2, 4), z + rng.r(-3, 3), 3.2, mulc(WARM, 0.7));
    placed++;
  }
  R.light(cx, y + 14, cz, mulc(WARM, 0.75), radius * 1.5 + 30, radius * 5 + 500);
  R.glow(cx, y + 6, cz, radius * 1.2, mulc(WARM, 0.1));
  const np = Math.round(n * 0.7);
  for (let k = 0; k < np; k++) {
    const a = rng.r(0, 6.28), d = radius * rng.f(), a2 = rng.r(0, 6.28), d2 = radius * rng.f();
    const p = [cx + Math.cos(a) * d, y + 0.03, cz + Math.sin(a) * d], q = [cx + Math.cos(a2) * d2, y + 0.03, cz + Math.sin(a2) * d2];
    R.walk(p, q);
  }
}

export function oculus(R, x, y, z, r, col, strength = 1, slant = null) {
  const g = R.g;
  g.cyl(x, y - 0.6, z, r, r, y - 0.5, 20, mulc(col, 1.0), MAT.EMISSIVE, 3);
  g.cyl(x, y - 2.5, z, r * 1.25, r * 1.25, y - 0.6, 20, R.trim, MAT.SMOOTH, 0, { caps: false });
  const d = slant || [0.12, -1, 0.07];
  R.spot([x, y, z], d, r, 0.1, mulc(col, 1.5 * strength));
  R.beam([x, y - 1, z], d, r, r * 2.2, 700, col, 0.3 * strength);
}

export function* hall(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const moodKind = rng.pick(['haze', 'gold', 'blue', 'dusk', 'rose', 'pale', 'haze']);
  mood(R, moodKind);
  const W = rng.r(300, 640), H = rng.r(160, 400), L = rng.r(500, 950);
  const drop = rng.r(28, Math.min(120, H * 0.45));
  const sx = rng.r(90, 160), sz = rng.r(90, 170);
  let x0 = -sx * (Math.floor(rng.r(1, W / sx - 1)) + 0.0), x1 = x0 + Math.round(W / sx) * sx;
  // near the skin: push the hall right up to it and open windows
  const nearSkin = R.skinX - x1 < 420 && rng.chance(0.85);
  if (nearSkin) {
    const k = Math.floor((R.skinX - 1) / sx);
    x1 = R.skinX;
    x0 = Math.min(x0, x1 - Math.round(W / sx) * sx);
    void k;
  } else {
    [x0, x1] = fitX(R, x0, x1);
  }
  const y0 = -drop, y1 = H - drop;
  // aisles are at multiples of sx from the entry; the exit sits on one
  const loI = Math.ceil((Math.max(x0 + sx * 0.5, -BAND + 200 - R.ex)) / sx), hiI = Math.floor((Math.min(x1 - sx * 0.5, -140 - R.ex)) / sx);
  const ei = clamp(rng.i(-2, 2), Math.min(loI, hiI), Math.max(loI, hiI));
  const exX = ei * sx;
  const plan = rng.weighted([['viaduct', 3], ['descend', 2]]);
  const exY = plan === 'viaduct' ? rng.pick([0, 0, rng.r(-20, 40)]) : rng.r(-drop * 0.6, 20);
  R.exit = [exX, exY, -L];
  shell(R, { x0, x1, y0, y1, L, bay: rng.r(18, 34), noRight: nearSkin, ribs: { gap: sz } });
  if (nearSkin) skinWall(R, x1, -TH, -L + TH, y0, y1, { gap: sz, mat: MAT.MASONRY });
  yield;

  // the road
  const nz = Math.max(2, Math.floor((L - 2 * TH) / sz));
  const szz = (L - 2 * TH) / nz;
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
    road(R, pts, { floorY: y0, width: rng.r(8, 12), speed: 15 });
  } else {
    let zd = -TH - Math.min(drop * 2.2, (L - 2 * TH) * 0.3);
    let zu = -L + TH + Math.min((exY - y0) * 2.2, (L - 2 * TH) * 0.3);
    // the crossing must run along an aisle, never through a row of columns
    const jLo = Math.ceil((-TH - (zd - 34)) / szz), jHi = Math.floor((-TH - (zu + 20)) / szz);
    const jm = jLo <= jHi ? clamp(crossJ, jLo, jHi) : clamp(Math.round((jLo + jHi) / 2), 1, nz - 1);
    const zm = -TH - jm * szz;
    if (exX !== 0) { zd = Math.max(zd, zm + 34); zu = Math.min(zu, zm - 20); }
    pts = [[0, 0, -TH - 14], [0, y0, zd - 14, { eye: 3.4 }]];
    const cr = jLo <= jHi ? aisles(jLo, jHi) : null;
    if (cr) {
      let x = 0;
      zd = Math.max(zd, cr[0][1] + 34); zu = Math.min(zu, cr[cr.length - 1][1] - 20);
      pts[1] = [0, y0, zd - 14, { eye: 3.4 }];
      for (const [nx, z] of cr) { pts.push([x, y0, z, { eye: 3.4 }], [nx, y0, z, { eye: 3.4 }]); x = nx; }
    } else if (exX !== 0) {
      pts.push([0, y0, zm, { eye: 3.4 }], [exX, y0, zm, { eye: 3.4 }]);
    }
    pts.push([exX, y0, zu, { eye: 3.4 }], [exX, exY, -L + TH + 14]);
    R.way(0, 5, -TH);
    g.box(-8, -1.6, -TH - 14, 8, 0, -TH, R.pave, MAT.MASONRY);
    g.box(exX - 8, exY - 1.6, -L + TH, exX + 8, exY, -L + TH + 14, R.pave, MAT.MASONRY);
    road(R, pts, { floorY: y0 - 0.1, width: 10, speed: 13, people: 5, pier: 30 });
  }
  yield;

  // columns
  const style = rng.i(0, 2);
  const cr = sx * rng.r(0.06, 0.11);
  const cols = [];
  const nave = rng.chance(0.25);
  for (let x = Math.ceil((x0 + cr * 2) / sx - 0.5) * sx + sx * 0.5; x < x1 - cr * 2; x += sx) {
    if (nave && Math.abs(x) > sx && Math.abs(x - exX) > sx && rng.chance(0.0)) continue;
    for (let j = 0; j < nz; j++) {
      const z = -TH - (j + 0.5) * szz;
      column(R, x, y0, z, cr, H - cr * 1.2, style);
      cols.push([x, z]);
    }
    yield;
  }
  // vault ribs between capitals
  const ys = y1 - cr * 1.2 - sx * 0.32;
  const xsList = [...new Set(cols.map((c) => c[0]))].sort((a, b) => a - b);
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
  const lightCol = mixc(R.fog, [1, 0.93, 0.8], 0.6);
  const nOc = moodKind === 'dusk' ? rng.i(0, 1) : rng.i(1, 3);
  for (let k = 0; k < nOc; k++) {
    const ox = (rng.i(Math.ceil(x0 / sx) + 1, Math.floor(x1 / sx) - 1)) * sx;
    const oz = -TH - rng.i(1, nz - 1) * szz;
    oculus(R, ox, y1, oz, Math.min(sx, szz) * rng.r(0.18, 0.3), lightCol, moodKind === 'dusk' ? 0.6 : 1);
  }

  // settlements between the column feet
  const nv = rng.i(2, 6);
  for (let k = 0; k < nv; k++) {
    const vx = (rng.i(Math.ceil(x0 / sx) + 1, Math.floor(x1 / sx) - 1)) * sx + rng.r(-10, 10);
    const vz = -TH - rng.i(1, nz - 1) * szz + rng.r(-10, 10);
    village(R, vx, y0, vz, rng.r(22, 48), rng.i(14, 60), {
      reject: (x, z, s) => cols.some((c) => Math.hypot(c[0] - x, c[1] - z) < cr * 1.5 + s),
    });
    if (rng.chance(0.5)) for (let t = 0; t < 8; t++) {
      const tx = vx + rng.r(-50, 50), tz = vz + rng.r(-50, 50);
      const ts = rng.r(0.8, 1.6);
      if (R.clearXZ(tx, tz, 4.6 * ts, y0, y0 + 13 * ts, 3) && !cols.some((c) => Math.hypot(c[0] - tx, c[1] - tz) < cr * 1.6 + 3)) tree(R, tx, y0, tz, ts);
    }
    yield;
  }
  // guardians, hanging lamps, banners
  const ns = rng.chance(0.7) ? rng.i(2, 8) : 0;
  for (let k = 0; k < ns; k++) {
    const side = k % 2 ? 1 : -1, j = rng.i(1, nz - 1);
    const sxp = (k < ns / 2 ? 0 : exX) + side * sx * 0.3, szp = -TH - j * szz;
    const sh = H * rng.r(0.28, 0.5);
    if (R.clearXZ(sxp, szp, sh * 0.3, y0, y0 + sh, 4)) colossus(R, sxp, y0, szp, sh, side > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
  const nc = rng.i(2, 7);
  for (let k = 0; k < nc; k++) {
    const cxp = rng.i(Math.ceil(x0 / sx) + 1, Math.floor(x1 / sx) - 1) * sx, czp = -TH - rng.i(1, nz - 1) * szz;
    const dropC = Math.min(H * rng.r(0.3, 0.7), H - drop - 26);
    if (dropC > 20 && R.clearXZ(cxp, czp, 8, y1 - dropC - 3, y1, 6)) chandelier(R, cxp, y1, czp, dropC, rng.r(4, 8));
  }
  if (rng.chance(0.6)) {
    for (const x of xsList) for (let j = 0; j < nz; j++) {
      if (!rng.chance(0.3)) continue;
      const z = -TH - (j + 0.5) * szz, bh = H * rng.r(0.15, 0.3), by = y0 + H * rng.r(0.5, 0.75);
      const side = rng.sign();
      if (R.clearBox(x - cr - 8, by - bh - 8, z - 6, x + cr + 8, by, z + 6, 3)) banner(R, x + side * (cr + 0.6), by, z, cr * 1.1, bh, Math.PI / 2);
    }
  }
  // lights high on the walls and wandering birds
  for (let k = 0; k < 160; k++) {
    const s = rng.chance(0.5), z = rng.r(-TH, -L + TH), y = rng.r(y0 + 10, y1 - 20);
    if (s && nearSkin) continue;
    R.glow(s ? x1 - 1 : x0 + 1, y, z, 5, mulc(WARM, 0.5));
  }
  for (let k = 0; k < 3; k++) R.flock(rng.r(x0 + 60, x1 - 60), rng.r(y0 + 40, y1 - 60), rng.r(-L + 80, -80), rng.r(30, 70), rng.i(8, 22));
  void lamp; void lerp; void enter; void leave;
  if (plan === 'viaduct') {
    // waypoints: the road already laid them between the throats
    R.ways.unshift({ p: [0, 5, 0], speed: 13, yaw: 0, pitch: 0, wander: 1 });
  } else {
    R.ways.unshift({ p: [0, 5, 0], speed: 13, yaw: 0, pitch: 0, wander: 1 });
  }
  R.way(exX, exY + 5, -L);
}
