// The wells: voids with no visible floor or ceiling, crossed by bridges
// and ringed by ledges at every height.
import { MAT } from '../geo.js';
import { mulc, mixc, lerp } from '../rng.js';
import { TH, WARM, palette, mood, endWall, road, fitX, lamp, banner } from './common.js';

const DEEP = 2600;

// Flat bridge from a to b at height y with an arch beneath.
export function span(R, ax, az, bx, bz, y, w, o = {}) {
  const g = R.g, rng = R.rng;
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
  g.push();
  g.translate(ax, y, az);
  g.rotY(Math.atan2(-dz, dx));
  const hw = w / 2;
  if (!o.noDeck) {
    g.box(0, -1.6, -hw, len, 0, hw, R.pave, MAT.MASONRY);
    g.box(0, 0, -hw, len, 1.1, -hw + 0.6, R.stone, MAT.MASONRY);
    g.box(0, 0, hw - 0.6, len, 1.1, hw, R.stone, MAT.MASONRY);
  }
  let n = o.spans || 1;
  // piers must not come down through the traveller's road
  for (let i = 1; i < n; i++) {
    const c = g.pt((i * len) / n, 0, 0);
    if (!R.clearXZ(c[0], c[2], 12, -DEEP, y, 4)) { n = 1; break; }
  }
  const sp = len / n, pw = Math.min(10, sp * 0.06);
  for (let i = 0; i < n; i++) {
    const a = i * sp + (i > 0 ? pw : 0), b = (i + 1) * sp - (i < n - 1 ? pw : 0);
    const rise = Math.min((b - a) / 2, o.rise || (b - a) * 0.22, o.maxRise || 1e9);
    g.arch(a, b, -1.6 - rise - 1.5, rise, -1.6, -hw * 0.85, hw * 0.85, R.stone, MAT.MASONRY, 0, 14);
    if (i > 0) {
      g.box(i * sp - pw, -DEEP, -hw * 0.95, i * sp + pw, -1.6, hw * 0.95, R.stone, MAT.MASONRY, 0, { skip: 'ny,py' });
      g.box(i * sp - pw * 1.3, -1.6 - rise - 6, -hw * 1.05, i * sp + pw * 1.3, -1.6 - rise - 1.5, hw * 1.05, R.trim, MAT.MASONRY);
    }
  }
  if (o.lights !== false) {
    const nl = Math.max(2, Math.round(len / 60));
    for (let i = 0; i < nl; i++) {
      const p = g.pt(((i + 0.5) * len) / nl, 3, (i % 2 ? 1 : -1) * (hw - 0.6));
      R.glow(p[0], p[1], p[2], 4, mulc(WARM, 0.7));
    }
  }
  if (o.banners) {
    const nb2 = Math.round(len / 40);
    for (let i = 0; i < nb2; i++) {
      if (!rng.chance(o.banners)) continue;
      const p = g.pt(((i + 0.5) * len) / nb2, -1.8, rng.sign() * (hw + 0.3));
      banner(R, p[0], p[1], p[2], rng.r(3, 5), rng.r(14, 40), Math.atan2(-dz, dx) + Math.PI / 2);
    }
  }
  if (o.people) {
    const a = g.pt(2, 0.03, 0), b = g.pt(len - 2, 0.03, 0);
    R.crowd(a, b, o.people, hw - 1.2);
  }
  g.pop();
  void rng;
}

function wellAir(R, W) {
  const rng = R.rng;
  mood(R, rng.pick(['haze', 'blue', 'pale', 'gold', 'rose', 'dusk']));
  R.fog[3] = 1 / rng.r(1000, 1700);
  // a dim well still has to show its walls
  if (R.moodKind === 'dusk') { R.ambS = mulc(R.ambS, 2.6); R.ambG = mulc(R.ambG, 2.4); }
  const k = rng.f();
  if (k < 0.45) { R.fogUp = [1.5, 1.45, 1.35]; R.fogDn = [0.18, 0.17, 0.2]; }
  else if (k < 0.75) { R.fogUp = [0.3, 0.3, 0.36]; R.fogDn = [1.3, 0.95, 0.6]; }
  else { R.fogUp = [1.3, 1.3, 1.3]; R.fogDn = [0.5, 0.45, 0.4]; }
  const top = R.fogUp[0] > 1;
  if (top) {
    const c = mixc(R.fog, [1, 0.96, 0.86], 0.6);
    R.spot([0, 1500, -W / 2], [0.05, -1, 0.03], W * 0.25, 0.02, mulc(c, 0.9));
    R.beam([0, 1400, -W / 2], [0.05, -1, 0.03], W * 0.22, W * 0.3, 2600, c, 0.16);
    R.keyDir = [0.1, 1, 0.1];
    R.keyCol = mulc(c, 0.25);
  } else {
    R.keyDir = [0.1, -1, 0.1];
    R.keyCol = mulc(WARM, 0.3);
  }
}

function wallLights(R, pick, n) {
  const rng = R.rng;
  for (let k = 0; k < n; k++) {
    const y = (rng.f() - 0.5) * 2 * 1800 * Math.sqrt(rng.f());
    const p = pick(rng);
    R.glow(p[0], y, p[1], rng.r(4, 7), mulc(WARM, rng.r(0.4, 0.8)));
  }
}

export function* well(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const W = rng.r(260, 520), L = W + 2 * TH;
  let [x0, x1] = fitX(R, -W * rng.r(0.3, 0.7), 0);
  x1 = x0 + W;
  [x0, x1] = fitX(R, x0, x1);
  wellAir(R, L);
  const dy = rng.chance(0.5) ? 0 : rng.sign() * rng.r(20, 70);
  const exX = rng.chance(0.5) ? 0 : Math.max(x0 + 40, Math.min(x1 - 40, rng.r(-120, 120)));
  R.exit = [exX, dy, -L];
  R.speed = 13;
  const bay = rng.r(14, 30), za = -TH, zb = -L + TH;
  g.quad([x0, -DEEP, za], [x0, -DEEP, zb], [x0, DEEP, zb], [x0, DEEP, za], R.stone, MAT.ARCADE, bay);
  g.quad([x1, -DEEP, zb], [x1, -DEEP, za], [x1, DEEP, za], [x1, DEEP, zb], R.stone, MAT.ARCADE, bay);
  endWall(R, za, -1, x0, x1, -DEEP, DEEP, 0, 0, bay, R.stone);
  endWall(R, zb, 1, x0, x1, -DEEP, DEEP, exX, dy, bay, R.stone);
  yield;

  // the traveller's bridge
  const mid = (za + zb) / 2;
  const sd = rng.sign();
  const look = [{ pitch: -0.15 }, { pitch: -0.85, yaw: sd * 0.55, eye: 8 }, { pitch: 0.75, yaw: -sd * 0.6, eye: 8 }, { pitch: 0 }];
  let pts;
  if (exX === 0 && dy === 0) {
    pts = [[0, 0, za, look[0]], [sd * 10, 0, lerp(za, zb, 0.36), look[1]], [-sd * 10, 0, lerp(za, zb, 0.72), look[2]], [0, 0, zb, look[3]]];
    road(R, pts, { bare: true, people: 0 });
    span(R, 0, za, 0, zb, 0, 10, { spans: rng.i(1, 3), people: 7, lights: false });
    for (let z = za - 20; z > zb + 10; z -= 44) {
      const s = Math.round(z / 44) % 2 ? 1 : -1;
      const p = lamp(R, s * 4.2, 0, z, 3.6);
      R.light(p[0], p[1], p[2], mulc(WARM, 0.9), 26);
    }
  } else {
    // out to a platform on a pier in the middle of the void, then on
    const px = exX * 0.5;
    pts = [[0, 0, za, look[0]], [0, 0, mid + 30, look[1]], [px, dy * 0.5, mid, look[1]], [exX, dy, mid - 30, look[2]], [exX, dy, zb, look[3]]];
    span(R, 0, za, 0, mid + 30, 0, 10, { lights: false });
    span(R, exX, mid - 30, exX, zb, dy, 10, { lights: false });
    g.box(Math.min(0, exX) - 14, -DEEP, mid - 44, Math.max(0, exX) + 14, Math.min(0, dy) - 3, mid + 44, R.stone, MAT.MASONRY, 0, { skip: 'ny' });
    g.box(Math.min(0, exX) - 17, Math.min(0, dy) - 9, mid - 47, Math.max(0, exX) + 17, Math.min(0, dy) - 3, mid + 47, R.trim, MAT.MASONRY);
    road(R, [pts[1], pts[2], pts[3]], { floorY: Math.min(0, dy) - 3, pier: 500 });
    R.ways.unshift({ p: [0, 5, za], speed: 13, yaw: 0, pitch: -0.15, wander: 1 });
    R.way(exX, dy + 5, zb);
    R.crowd([0, 0.03, za], [0, 0.03, mid + 32], 5, 3.5);
    R.crowd([exX, dy + 0.03, mid - 32], [exX, dy + 0.03, zb], 5, 3.5);
  }
  R.ways.unshift({ p: [0, 5, 0], speed: 12, yaw: 0, pitch: 0, wander: 1 });
  R.way(exX, dy + 5, -L);
  yield;

  // other crossings, above and below
  const nb = rng.i(5, 12);
  for (let k = 0; k < nb; k++) {
    let y = rng.sign() * rng.r(50, 900);
    const w = rng.r(6, 14);
    if (y > Math.min(0, dy) - 40 && y < Math.max(0, dy) + 40) continue;
    // a bridge overhead keeps its arch well above the traveller's own level
    const rise = y > 0 ? Math.max(6, y - Math.max(0, dy) - 34) : 0;
    if (rng.chance(0.5)) {
      const z = rng.r(zb + 30, za - 30);
      span(R, x0, z, x1, z, y, w, { spans: rng.i(1, 3), maxRise: rise, people: Math.abs(y) < 250 ? 4 : 0, banners: Math.abs(y) < 400 ? 0.4 : 0 });
    } else {
      const x = rng.r(x0 + 30, x1 - 30);
      if (Math.abs(x) < 30 || Math.abs(x - exX) < 30) continue;
      span(R, x, za, x, zb, y, w, { spans: rng.i(1, 3), maxRise: rise, people: Math.abs(y) < 250 ? 4 : 0 });
    }
  }
  yield;
  // ledges ringing the walls
  for (let y = -1500 + rng.r(0, 80); y < 1500; y += rng.r(70, 190)) {
    if (Math.abs(y) < 34 || Math.abs(y - dy) < 34) continue;
    const d = rng.r(3, 8), t = rng.r(1.2, 3);
    g.box(x0, y - t, zb, x0 + d, y, za, R.trim, MAT.MASONRY, 0, { skip: 'nx' });
    g.box(x1 - d, y - t, zb, x1, y, za, R.trim, MAT.MASONRY, 0, { skip: 'px' });
    g.box(x0 + d, y - t, za - d, x1 - d, y, za, R.trim, MAT.MASONRY, 0, { skip: 'pz' });
    g.box(x0 + d, y - t, zb, x1 - d, y, zb + d, R.trim, MAT.MASONRY, 0, { skip: 'nz' });
    if (Math.abs(y) < 260) {
      R.crowd([x0 + d * 0.5, y + 0.03, zb + 8], [x0 + d * 0.5, y + 0.03, za - 8], rng.i(1, 5), d * 0.3);
      R.crowd([x1 - d * 0.5, y + 0.03, zb + 8], [x1 - d * 0.5, y + 0.03, za - 8], rng.i(1, 5), d * 0.3);
    }
  }
  // corner buttresses, ropes
  const bw = rng.r(10, 26);
  for (const [cx, cz] of [[x0, za], [x1, za], [x0, zb], [x1, zb]]) {
    g.box(cx - bw, -DEEP, cz - bw, cx + bw, DEEP, cz + bw, R.stone, MAT.MASONRY, 0, { skip: 'py,ny' });
  }
  for (let k = 0; k < 10; k++) {
    const x = rng.chance(0.5) ? x0 + rng.r(2, 5) : x1 - rng.r(2, 5), z = rng.r(zb + 30, za - 30);
    g.box(x - 0.1, -1200, z - 0.1, x + 0.1, 1200, z + 0.1, [0.14, 0.12, 0.1], MAT.SMOOTH, 0, { skip: 'py,ny' });
    const py = rng.r(-200, 200);
    g.box(x - 2, py, z - 2, x + 2, py + 0.4, z + 2, R.wood, MAT.WOOD);
    g.box(x - 2, py + 2.6, z - 2, x + 2, py + 2.8, z + 2, R.wood, MAT.WOOD);
  }
  wallLights(R, (r) => {
    const s = r.i(0, 3);
    return s === 0 ? [x0 + 1, r.r(zb, za)] : s === 1 ? [x1 - 1, r.r(zb, za)] : s === 2 ? [r.r(x0, x1), za - 1] : [r.r(x0, x1), zb + 1];
  }, 1800);
  for (let k = 0; k < 4; k++) R.flock(rng.r(x0 + 80, x1 - 80), rng.r(-150, 120), rng.r(zb + 80, za - 80), rng.r(30, 80), rng.i(8, 24));
}

// Round well with a stair winding down or up its wall.
export function* spiral(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const N = 16, Ra = rng.r(150, 260), Rv = Ra / Math.cos(Math.PI / N), L = 2 * Ra + 2 * TH;
  const cz = -TH - Ra, hwF = Ra * Math.tan(Math.PI / N);
  wellAir(R, L);
  // half a turn round the well: long enough to feel the size, short enough not to pall
  const turns = 0.5, dir = rng.sign();
  const dy = rng.sign() * rng.r(90, 190);
  R.exit = [0, dy, -L];
  R.speed = 13;
  const bay = rng.r(14, 26);
  const V = (k, rad) => {
    const a = (k + 0.5) * ((Math.PI * 2) / N);
    return [Math.sin(a) * rad, cz + Math.cos(a) * rad];
  };
  for (let k = 0; k < N; k++) {
    if (k === 0 || k === N / 2) continue;
    const A = V(k - 1, Rv), B = V(k, Rv);
    // inward-facing: order so the normal points at the axis
    g.quad([B[0], -DEEP, B[1]], [A[0], -DEEP, A[1]], [A[0], DEEP, A[1]], [B[0], DEEP, B[1]], R.stone, MAT.ARCADE, bay);
  }
  endWall(R, -TH, -1, -hwF, hwF, -DEEP, DEEP, 0, 0, bay, R.stone);
  endWall(R, -L + TH, 1, -hwF, hwF, -DEEP, DEEP, 0, dy, bay, R.stone);
  yield;
  // a tower standing free in the middle of the void, windowed all the way up
  if (rng.chance(0.7)) {
    const rc = Ra * rng.r(0.14, 0.24), M = 10;
    const C = (k) => { const a2 = (k * Math.PI * 2) / M; return [Math.sin(a2) * rc, cz + Math.cos(a2) * rc]; };
    for (let k = 0; k < M; k++) {
      const A = C(k), B = C(k + 1);
      g.quad([A[0], -DEEP, A[1]], [B[0], -DEEP, B[1]], [B[0], DEEP, B[1]], [A[0], DEEP, A[1]], R.stone, MAT.ARCADE, bay);
    }
    for (let y = -1400 + rng.r(0, 60); y < 1400; y += rng.r(60, 150)) {
      const C2 = (k) => { const a2 = (k * Math.PI * 2) / M; return [Math.sin(a2) * (rc + 3), cz + Math.cos(a2) * (rc + 3)]; };
      for (let k = 0; k < M; k++) {
        const A = C2(k), B = C2(k + 1);
        g.quad([A[0], y - 2.4, A[1]], [B[0], y - 2.4, B[1]], [B[0], y, B[1]], [A[0], y, A[1]], R.trim, MAT.MASONRY);
        g.quad([A[0], y, A[1]], [B[0], y, B[1]], [0, y, cz], [0, y, cz], R.trim, MAT.MASONRY);
        g.quad([B[0], y - 2.4, B[1]], [A[0], y - 2.4, A[1]], [0, y - 2.4, cz], [0, y - 2.4, cz], R.dark, MAT.SMOOTH);
      }
    }
    for (const yy of [dy * 0.5 + 30, dy * 0.5 - 70]) R.light(0, yy, cz + rc + 6, mulc(WARM, 1.2), rc * 3, 300);
  }
  yield;

  // the winding stair
  const lw = 8, Rp = (Ra - lw / 2 - 0.4) / Math.cos(Math.PI / N);
  const steps = Math.round(turns * N);
  const pts = [[0, 0, -TH, { pitch: -0.1 }], [0, 0, -TH - lw / 2 - 0.4]];
  for (let j = 0; j < steps; j++) {
    const k = dir > 0 ? j : -1 - j;
    const p = V(k, Rp);
    const t = (j + 0.5) / steps;
    const inward = dir * 0.9;
    pts.push([p[0], dy * t, p[1], { yaw: inward * (t < 0.5 ? 1.1 : 0.75), pitch: (dy < 0 ? -0.3 : 0.35) * Math.sin(t * Math.PI) + (j % 3 === 1 ? 0.3 : 0) }]);
  }
  pts.push([0, dy, -L + TH + lw / 2 + 0.4], [0, dy, -L + TH, { pitch: 0 }]);
  road(R, pts, { width: lw, speed: 16, lamps: 60, people: 2 });
  R.ways.unshift({ p: [0, 5, 0], speed: 12, yaw: 0, pitch: 0, wander: 1 });
  R.way(0, dy + 5, -L);
  // corbels under the stair
  for (let k = 0; k < pts.length - 1; k++) {
    const A = pts[k], B = pts[k + 1];
    const n = 4;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = lerp(A[0], B[0], t), y = lerp(A[1], B[1], t), z = lerp(A[2], B[2], t);
      const rx = x, rz = z - cz, rl = Math.hypot(rx, rz) || 1;
      const ox = (rx / rl) * 4, oz = (rz / rl) * 4;
      g.push();
      g.translate(x + ox, y - 3, z + oz);
      g.rotY(Math.atan2(rx, rz));
      g.box(-1.4, -9, -3.5, 1.4, 0, 3.5, R.stone, MAT.MASONRY);
      g.box(-1.4, -16, 0, 1.4, -9, 3.5, R.stone, MAT.MASONRY);
      g.pop();
    }
  }
  yield;

  // ring galleries at other heights, crossings on the diameter
  const yLo = Math.min(0, dy), yHi = Math.max(0, dy);
  for (let y = -1500 + rng.r(0, 80); y < 1500; y += rng.r(90, 220)) {
    if (y > yLo - 40 && y < yHi + 40) continue;
    const d = rng.r(4, 9), t = rng.r(1.5, 3);
    for (let k = 0; k < N; k++) {
      const A = V(k - 1, Rv), B = V(k, Rv), A2 = V(k - 1, Rv - d / Math.cos(Math.PI / N)), B2 = V(k, Rv - d / Math.cos(Math.PI / N));
      g.quad([A[0], y, A[1]], [B[0], y, B[1]], [B2[0], y, B2[1]], [A2[0], y, A2[1]], R.trim, MAT.MASONRY);
      g.quad([B2[0], y - t, B2[1]], [A2[0], y - t, A2[1]], [A2[0], y, A2[1]], [B2[0], y, B2[1]], R.trim, MAT.MASONRY);
      g.quad([A[0], y - t, A[1]], [A2[0], y - t, A2[1]], [B2[0], y - t, B2[1]], [B[0], y - t, B[1]], R.dark, MAT.SMOOTH);
      if (Math.abs(y) < 300 && rng.chance(0.4)) {
        const m = V(k - 1, Rv - d * 0.6), q = V(k, Rv - d * 0.6);
        R.walk([m[0], y + 0.03, m[1]], [q[0], y + 0.03, q[1]]);
      }
    }
  }
  const nb = rng.i(3, 8);
  for (let k = 0; k < nb; k++) {
    const y = rng.sign() * rng.r(60, 900);
    if (y > yLo - 40 && y < yHi + 40) continue;
    const a = rng.r(0, Math.PI);
    span(R, Math.sin(a) * Ra, cz + Math.cos(a) * Ra, -Math.sin(a) * Ra, cz - Math.cos(a) * Ra, y, rng.r(6, 12), { spans: rng.i(1, 2), people: Math.abs(y) < 250 ? 4 : 0 });
  }
  wallLights(R, (r) => {
    const a = r.r(0, Math.PI * 2);
    return [Math.sin(a) * (Ra - 1), cz + Math.cos(a) * (Ra - 1)];
  }, 1600);
  for (let k = 0; k < 4; k++) R.flock(rng.r(-60, 60), rng.r(yLo - 100, yHi + 80), cz + rng.r(-60, 60), rng.r(30, 80), rng.i(8, 24));
}
