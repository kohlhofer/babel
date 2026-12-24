// The wells: as deep as a great dome is high, crossed by bridges and ringed
// by ledges, with rubble at the foot and a broken eye of daylight at the crown.
import { MAT } from '../geo.js';
import { mulc, clamp, lerp } from '../rng.js';
import { TH, MAX, upward, PORTAL, palette, mood, endWall, road, fitX, lamp, banner, tarp, vines } from './common.js';
import { facadeBetween, parapet, moulding, ringArch } from './arch.js';
import { shack, scaffold, rubble, skyHole } from './ruin.js';

// Flat bridge from a to b at height y with an arch beneath. o.broken: the
// middle of it has gone into the dark.
export function span(R, ax, az, bx, bz, y, w, o = {}) {
  const g = R.g, rng = R.rng;
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), hw = w / 2, close = R.ways.length > 1 && Math.abs(y - R.ways[1].p[1]) < 240;
  g.push();
  g.translate(ax, y, az);
  g.rotY(Math.atan2(-dz, dx));
  let n = o.spans || 1;
  // piers must not come down through the traveller's road
  for (let i = 1; i < n; i++) {
    const c = g.pt((i * len) / n, 0, 0);
    if (!R.clearXZ(c[0], c[2], 4, R.lo, y, 4)) { n = 1; break; }
  }
  const sp = len / n, pw = Math.min(3, sp * 0.06), lost = o.broken ? rng.i(0, n - 1) : -1;
  // the gap, from one ragged lip to the other
  const ga = lost < 0 ? 1e9 : lost * sp + sp * rng.r(0.2, 0.32), gb = lost < 0 ? 1e9 : (lost + 1) * sp - sp * rng.r(0.2, 0.32);
  const deck = (a, b, lip) => {
    if (b - a < 1) return;
    g.box(a, -1.6, -hw, b, 0, hw, R.pave, MAT.MASONRY);
    for (const s of [-1, 1]) {
      if (close) { g.push(); g.translate(a, 0, 0); g.rotY(-Math.PI / 2); parapet(R, s * (hw - 0.35), 0, b - a, 0, R.stone, 1, { base: -1.6, h: 1.1 }); g.pop(); }
      else g.box(a, 0, s > 0 ? hw - 0.6 : -hw, b, 1.1, s > 0 ? hw : -hw + 0.6, R.stone, MAT.MASONRY);
    }
    if (lip) for (let k = 0; k < 9; k++) {
      const u = lip > 0 ? b : a, l = rng.r(0.6, 5), z = lerp(-hw, hw, (k + 0.5) / 9), t = w / 18;
      g.box(Math.min(u, u + lip * l), -1.6 + rng.r(-0.6, 0.3), z - t, Math.max(u, u + lip * l), rng.r(-0.5, 0), z + t, R.stone, MAT.MASONRY, 0.5);
    }
  };
  if (!o.noDeck) { if (lost < 0) deck(0, len, 0); else { deck(0, ga, 1); deck(gb, len, -1); } }
  for (let i = 0; i < n; i++) {
    const a = i * sp + (i > 0 ? pw : 0), b = (i + 1) * sp - (i < n - 1 ? pw : 0), r = (b - a) / 2, cx = (a + b) / 2;
    const rise = Math.min(r, o.rise || (b - a) * 0.22, o.maxRise || 1e9), ys = -1.6 - rise - 1.5, d = hw * 0.85;
    if (i === lost) {
      // the haunches still stand, each as far as its last good stone
      const N = 18, ka = Math.acos(clamp((gb - cx) / r, -1, 1)), kb = Math.acos(clamp((ga - cx) / r, -1, 1));
      const pt = (t) => [cx + r * Math.cos(t), ys + rise * Math.sin(t)];
      for (const [t0, t1] of [[0, ka], [kb, Math.PI]]) for (let k = 0; k < N / 3; k++) {
        const A = pt(lerp(t0, t1, k / (N / 3))), B = pt(lerp(t0, t1, (k + 1) / (N / 3)));
        g.quad([B[0], B[1], d], [A[0], A[1], d], [A[0], -1.6, d], [B[0], -1.6, d], R.stone, MAT.MASONRY);
        g.quad([A[0], A[1], -d], [B[0], B[1], -d], [B[0], -1.6, -d], [A[0], -1.6, -d], R.stone, MAT.MASONRY);
        g.quad([A[0], A[1], d], [B[0], B[1], d], [B[0], B[1], -d], [A[0], A[1], -d], R.stone, MAT.MASONRY);
      }
      for (const [t, s] of [[ka, -1], [kb, 1]]) { const P = pt(t); if (s > 0) g.quad([P[0], P[1], d], [P[0], P[1], -d], [P[0], -1.6, -d], [P[0], -1.6, d], R.dark, MAT.MASONRY, 0.5); else g.quad([P[0], P[1], -d], [P[0], P[1], d], [P[0], -1.6, d], [P[0], -1.6, -d], R.dark, MAT.MASONRY, 0.5); }
    } else {
      g.arch(a, b, ys, rise, -1.6, -d, d, R.stone, MAT.MASONRY, 0, 16);
      if (close) { ringArch(g, cx, ys, r, rise, Math.min(1.5, 0.5 + r * 0.03), d, 0.35, 19, R.trim); g.push(); g.rotY(Math.PI); ringArch(g, -cx, ys, r, rise, Math.min(1.5, 0.5 + r * 0.03), d, 0.35, 19, R.trim); g.pop(); }
    }
    if (i > 0) {
      g.box(i * sp - pw, R.lo - y, -hw * 0.95, i * sp + pw, -1.6, hw * 0.95, R.stone, MAT.MASONRY, 0, { skip: 'ny,py' });
      g.box(i * sp - pw * 1.3, -1.6 - rise - 3.5, -hw * 1.05, i * sp + pw * 1.3, -1.6 - rise - 1.5, hw * 1.05, R.trim, MAT.MASONRY);
    }
  }
  if (o.banners) {
    const nb2 = Math.round(len / 22);
    for (let i = 0; i < nb2; i++) {
      const u = ((i + 0.5) * len) / nb2;
      if (!rng.chance(o.banners) || (u > ga - 6 && u < gb + 6)) continue;
      const s = rng.sign();
      banner(R, u, -1.3, s * (hw + 0.3), rng.r(1.6, 3), rng.r(6, 14), s < 0 ? Math.PI : 0);
    }
  }
  g.pop();
}

// How far a well goes down and up from the way in, given the lowest and highest
// points of the path.
function reach(R, lo, hi) {
  const rng = R.rng;
  R.lo = lo - rng.r(26, 56);
  R.hi = Math.min(hi + rng.r(44, 84), R.lo + MAX.shaft);
}

// The foot and the crown.
function ends(R, x0, x1, zb, za, hole, x, z) {
  const g = R.g, rng = R.rng;
  g.quad([x0, R.lo, za], [x1, R.lo, za], [x1, R.lo, zb], [x0, R.lo, zb], R.pave, MAT.MASONRY);
  R.ceils.push({ x0, x1, z0: zb, z1: za, y: R.hi, col: R.dark, holes: [] });
  skyHole(R, x, z, hole, { y0: R.lo, beam: 0.3, bounce: 0.5, thick: 5 });
  // its heap is laid now, before the windows round the foot are decided
  R.falls.length = 0;
  rubble(R, x, R.lo, z, hole * 0.7, hole * 0.26);
  for (let k = 0; k < 9; k++) rubble(R, lerp(x0, x1, rng.r(0.24, 0.76)), R.lo, lerp(zb, za, rng.r(0.24, 0.76)), rng.r(2, 6), rng.r(1, 3), { max: 26 });
}

function wellAir(R) {
  const rng = R.rng;
  mood(R, rng.pick(['haze', 'blue', 'pale', 'gold', 'rose', 'dusk']));
  R.fog[3] = 1 / rng.r(260, 420);
  const k = rng.f();
  if (k < 0.6) { R.fogUp = [1.4, 1.38, 1.32]; R.fogDn = [0.14, 0.14, 0.17]; }
  else { R.fogUp = [1.3, 1.3, 1.3]; R.fogDn = [0.36, 0.34, 0.33]; }
  // the light falls in from the top and leaves the wall in halves
  R.sunReach = 250; R.sunAbove = 5; R.fogH = 120;
  R.keyCol = mulc(R.keyCol, 1.1);
}

// What people hung on the ledges of a well: huts with their backs to the
// wall, sacking, the brackets of old scaffolds. Along local x from 0 to len,
// the ledge at local y=0 and d deep, z out from the wall.
function ledgeLife(R, len, d) {
  const g = R.g, rng = R.rng;
  for (let u = rng.r(2, 9); u < len - 8;) {
    const w = rng.r(7, 16), q = rng.f();
    if (u + w > len - 2) break;
    if (q < 0.45 && d > 2.6) {
      for (let v = u; v < u + w;) { const s = rng.r(3.6, 6); if (rng.chance(0.88)) shack(R, v + s / 2, 0, d * 0.42, s, d * 0.8, rng.r(2.6, 5.5), 0, rng.chance(0.6) ? 0 : 1, { back: true }); v += s; }
    } else if (q < 0.75) scaffold(R, u + w / 2, 0, d * 0.5, w, Math.min(3.6, d * 0.9), rng.r(5, 12));
    else if (q < 0.9) rubble(R, u + w / 2, 0, d * 0.4, Math.min(4, d * 0.7), 2, { max: 18 });
    else tarp(R, [u, -0.4, d + 0.1], [u + Math.min(w, 9), -0.4, d + 0.1], 6);
    u += w + rng.r(5, 22);
  }
  vines(R, [2, -0.3, d + 0.06], [len - 2, -0.3, d + 0.06], 9, 0.3);
  void g;
}

export function* well(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const W = rng.r(50, 74), L = W + 2 * TH;
  let [x0, x1] = fitX(R, -W * rng.r(0.3, 0.7), 0);
  x1 = x0 + W;
  [x0, x1] = fitX(R, x0, x1);
  wellAir(R);
  const turn = rng.chance(0.8), dy = turn ? upward(rng) * rng.r(5, 8) : 0;
  const exX = turn ? clamp(rng.sign() * rng.r(10, 20), x0 + 15, x1 - 15) : 0;
  R.exit = [exX, dy, -L];
  R.speed = 6;
  reach(R, Math.min(0, dy), Math.max(0, dy));
  const bay = W / rng.i(5, 8), storey = bay * 1.6, za = -TH, zb = -L + TH;
  facadeBetween(R, x0, za, x0, zb, R.lo, R.hi, bay, R.stone, { depth: 9 });
  facadeBetween(R, x1, zb, x1, za, R.lo, R.hi, bay, R.stone, { depth: 9 });
  R.bounds = [x0, R.lo, zb, x1, R.hi, za];
  endWall(R, za, -1, x0, x1, R.lo, R.hi, 0, 0, bay, R.stone);
  endWall(R, zb, 1, x0, x1, R.lo, R.hi, exX, dy, bay, R.stone);
  yield;

  // the traveller's bridge
  const mid = (za + zb) / 2;
  const sd = rng.sign();
  const look = [{ pitch: -0.15 }, { pitch: -0.7, yaw: sd * 0.55 }, { pitch: 0.75, yaw: -sd * 0.6 }, { pitch: 0 }];
  let pts;
  if (exX === 0 && dy === 0) {
    pts = [[0, 0, za, look[0]], [sd * 2.3, 0, lerp(za, zb, 0.3), look[1]], [sd * 2.3, 0, lerp(za, zb, 0.45), look[1]], [-sd * 2.3, 0, lerp(za, zb, 0.72), look[2]], [0, 0, zb, look[3]]];
    road(R, pts, { bare: true, side: 0 });
    span(R, 0, za, 0, zb, 0, 8, { spans: rng.i(1, 3) });
    for (let z = za - 12, s = 1; z > zb + 8; z -= 17, s = -s) {
      lamp(R, s * 3.35, 0, z, 3.2);
    }
  } else {
    // out to a platform on a pier in the middle of the void, then on
    const px = exX * 0.5;
    pts = [[0, 0, za, look[0]], [0, 0, mid + 13, look[1]], [px, dy * 0.5, mid, look[1]], [exX, dy, mid - 13, look[2]], [exX, dy, zb, look[3]]];
    span(R, 0, za, 0, mid + 12.4, 0, 8);
    span(R, exX, mid - 12.4, exX, zb, dy, 8);
    g.box(Math.min(0, exX) - 5, R.lo, mid - 16, Math.max(0, exX) + 5, Math.min(0, dy) - 3, mid + 16, R.stone, MAT.MASONRY, 0, { skip: 'ny' });
    g.box(Math.min(0, exX) - 6.5, Math.min(0, dy) - 6, mid - 18, Math.max(0, exX) + 6.5, Math.min(0, dy) - 2.95, mid + 18, R.trim, MAT.MASONRY);
    road(R, [pts[1], pts[2], pts[3]], { floorY: Math.min(0, dy) - 3, pier: 500, width: 7, speed: 6 });
    R.ways.unshift({ p: [0, PORTAL.eye, za], speed: 6, yaw: 0, pitch: -0.15, wander: 1 });
    R.way(exX, dy + PORTAL.eye, zb);
  }
  R.ways.unshift({ p: [0, PORTAL.eye, 0], speed: 8, yaw: 0, pitch: 0, wander: 1 });
  R.way(exX, dy + PORTAL.eye, -L);
  ends(R, x0, x1, zb, za, W * rng.r(0.16, 0.24), (x0 + x1) / 2 + rng.r(-0.1, 0.1) * W, mid + rng.r(-0.1, 0.1) * W);
  yield;

  // ledges ring the walls on the storey lines, so they run between the windows
  const free = (y, m) => y < Math.min(0, dy) - m || y > Math.max(0, dy) + PORTAL.top + m;
  const lines = [];
  for (let y = R.lo + storey * rng.i(1, 2); y < R.hi - 8; y += storey * rng.i(1, 3)) if (free(y, 7)) lines.push(y);
  const spans = new Set();
  // other crossings, above and below, each landing on a ledge
  for (let k = rng.i(3, 6); k > 0 && lines.length; k--) {
    const y = rng.pick(lines), w = rng.r(2.6, 5), alongX = rng.chance(0.5), u = rng.r(10, W - 10);
    if (spans.has(y)) continue;
    // a bridge overhead keeps its arch well above the traveller's own level
    const o = { spans: 1, maxRise: y > 0 ? Math.max(3, y - Math.max(0, dy) - 16) : 14, broken: rng.chance(0.4), banners: 0.3 };
    if (alongX) span(R, x0, zb + u, x1, zb + u, y, w, o);
    else { const x = x0 + u; if (Math.abs(x) < 9 || Math.abs(x - exX) < 9) continue; span(R, x, za, x, zb, y, w, o); }
    spans.add(y);
  }
  yield;
  for (const y of lines) {
    const d = rng.r(1.8, 3.6), t = rng.r(0.7, 1.3);
    g.box(x0, y - t, zb, x0 + d, y, za, R.trim, MAT.MASONRY, 0, { skip: 'nx' });
    g.box(x1 - d, y - t, zb, x1, y, za, R.trim, MAT.MASONRY, 0, { skip: 'px' });
    g.box(x0 + d, y - t, za - d, x1 - d, y, za, R.trim, MAT.MASONRY, 0, { skip: 'pz' });
    g.box(x0 + d, y - t, zb, x1 - d, y, zb + d, R.trim, MAT.MASONRY, 0, { skip: 'nz' });
    for (const [ax, az, bx, bz] of [[x0, za - d, x0, zb + d], [x1, zb + d, x1, za - d], [x0 + d, zb, x1 - d, zb]]) {
      const l = Math.hypot(bx - ax, bz - az);
      g.push(); g.translate(ax, y, az); g.rotY(Math.atan2(-(bz - az), bx - ax));
      moulding(g, 0, l, -t - 0.8, 0.8, d * 0.8, R.trim);
      if (!spans.has(y) || d < 2.6) ledgeLife(R, l, d);
      g.pop();
    }
  }
  // corner buttresses, ropes
  const bw = rng.r(2.5, 5);
  for (const [cx, cz] of [[x0, za], [x1, za], [x0, zb], [x1, zb]]) {
    g.box(cx - bw, R.lo, cz - bw, cx + bw, R.hi, cz + bw, R.stone, MAT.MASONRY, 0, { skip: 'py,ny' });
  }
  for (let k = 0; k < 6; k++) {
    const x = rng.chance(0.5) ? x0 + rng.r(4.5, 6) : x1 - rng.r(4.5, 6), z = rng.r(zb + 10, za - 10), py = rng.r(R.lo + 12, R.hi - 20);
    g.box(x - 0.06, py, z - 0.06, x + 0.06, R.hi, z + 0.06, [0.14, 0.12, 0.1], MAT.SMOOTH, 0, { skip: 'py,ny' });
    g.box(x - 1.2, py, z - 1.2, x + 1.2, py + 0.25, z + 1.2, R.wood, MAT.WOOD);
    g.box(x - 1.2, py + 2, z - 1.2, x + 1.2, py + 2.15, z + 1.2, R.wood, MAT.WOOD);
  }
  for (let k = 0; k < 4; k++) R.flock(rng.r(x0 + 20, x1 - 20), rng.r(R.lo + 20, R.hi - 15), rng.r(zb + 20, za - 20), rng.r(8, 18), rng.i(6, 16));
}

// Round well with a stair winding down or up its wall.
export function* spiral(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const half = rng.chance(0.45), N = 8, Ra = half ? rng.r(28, 34) : rng.r(20, 23.5), Rv = Ra / Math.cos(Math.PI / N), L = 2 * Ra + 2 * TH;
  const cz = -TH - Ra, hwF = Ra * Math.tan(Math.PI / N);
  wellAir(R);
  // half round a wide one, once and a half round a narrow one
  const turns = half ? 0.5 : 1.5, dir = rng.sign(), lw = half ? 6 : 4.6, Rp = (Ra - lw / 2 - 0.4) / Math.cos(Math.PI / N);
  const dy = upward(rng) * (turns * N - 1) * (2 * Rp * Math.sin(Math.PI / N) - lw * 1.3) * rng.r(0.42, 0.54);
  R.exit = [0, dy, -L];
  R.speed = 8;
  R.noLife = true; // the stair comes round over both doors
  reach(R, Math.min(0, dy) + 14, Math.max(0, dy) - 14);
  const bay = (2 * hwF) / rng.i(2, 4), storey = bay * 1.6;
  const V = (k, rad) => {
    const a = (k + 0.5) * ((Math.PI * 2) / N);
    return [Math.sin(a) * rad, cz + Math.cos(a) * rad];
  };
  for (let k = 0; k < N; k++) {
    if (k === 0 || k === N / 2) continue;
    const A = V(k - 1, Rv), B = V(k, Rv);
    // inward-facing: order so the normal points at the axis
    facadeBetween(R, B[0], B[1], A[0], A[1], R.lo, R.hi, bay, R.stone, { depth: 9 });
  }
  endWall(R, -TH, -1, -hwF, hwF, R.lo, R.hi, 0, 0, bay, R.stone);
  endWall(R, -L + TH, 1, -hwF, hwF, R.lo, R.hi, 0, dy, bay, R.stone);
  yield;
  // a tower standing free in the middle of the void, windowed all the way up
  if (rng.chance(0.7)) {
    const rc = Ra * rng.r(0.13, 0.19), M = 10;
    const C = (k) => { const a2 = (k * Math.PI * 2) / M; return [Math.sin(a2) * rc, cz + Math.cos(a2) * rc]; };
    for (let k = 0; k < M; k++) {
      const A = C(k), B = C(k + 1);
      facadeBetween(R, A[0], A[1], B[0], B[1], R.lo, R.hi, 2 * rc * Math.sin(Math.PI / M), R.stone, { depth: 1.2, plain: true });
    }
    for (let y = R.lo + 2 * rc * Math.sin(Math.PI / M) * 1.6 * 4; y < R.hi - 8; y += 2 * rc * Math.sin(Math.PI / M) * 1.6 * rng.i(3, 6)) {
      const C2 = (k) => { const a2 = (k * Math.PI * 2) / M; return [Math.sin(a2) * (rc + 0.9), cz + Math.cos(a2) * (rc + 0.9)]; };
      for (let k = 0; k < M; k++) {
        const A = C2(k), B = C2(k + 1);
        g.quad([A[0], y - 0.8, A[1]], [B[0], y - 0.8, B[1]], [B[0], y, B[1]], [A[0], y, A[1]], R.trim, MAT.MASONRY);
        g.quad([A[0], y, A[1]], [B[0], y, B[1]], [0, y, cz], [0, y, cz], R.trim, MAT.MASONRY);
        g.quad([B[0], y - 0.8, B[1]], [A[0], y - 0.8, A[1]], [0, y - 0.8, cz], [0, y - 0.8, cz], R.dark, MAT.SMOOTH);
      }
    }
  }
  yield;

  // the winding stair
  const steps = Math.round(turns * N);
  const pts = [[0, 0, -TH, { pitch: -0.1 }], [0, 0, -TH - lw / 2 - 0.4]];
  for (let j = 0; j < steps; j++) {
    const k = dir > 0 ? j : -1 - j;
    const p = V(k, Rp);
    const t = j / (steps - 1);
    const inward = dir * 0.9;
    pts.push([p[0], dy * t, p[1], { yaw: inward * (t < 0.5 ? 1.1 : 0.75), pitch: (dy < 0 ? -0.3 : 0.3) * Math.sin(t * Math.PI) + (j % 3 === 1 ? 0.2 : 0) }]);
  }
  pts.push([0, dy, -L + TH + lw / 2 + 0.4], [0, dy, -L + TH, { pitch: 0 }]);
  // on the open side, looking down into it
  const legs = road(R, pts, { width: lw, speed: 8.5, lamps: 34, side: -dir * (lw / 2 - 1.4) });
  R.ways.unshift({ p: [0, PORTAL.eye, 0], speed: 8, yaw: 0, pitch: 0, wander: 1 });
  R.way(0, dy + PORTAL.eye, -L);
  ends(R, -Ra, Ra, cz - Ra, cz + Ra, Ra * rng.r(0.34, 0.5), rng.sign() * Ra * 0.2, cz);
  // corbels under the stair
  for (let k = 0; k < pts.length - 1; k++) {
    const A = pts[k], B = pts[k + 1];
    const n = 4;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = lerp(A[0], B[0], t), y = A[1] + legs[k].at(legs[k].hl * t) - (legs[k].flat ? 0 : 0.4), z = lerp(A[2], B[2], t);
      const rx = x, rz = z - cz, rl = Math.hypot(rx, rz) || 1;
      const ox = (rx / rl) * 1.6, oz = (rz / rl) * 1.6;
      g.push();
      g.translate(x + ox, y - 1.35 - (legs[k].flat ? 0 : 0.5) - (i % 3) * 0.05, z + oz);
      g.rotY(Math.atan2(rx, rz));
      g.box(-0.6, -2.6, -2.6, 0.6, 0, 2.2, R.stone, MAT.MASONRY);
      g.box(-0.6, -5, 0, 0.6, -2.6, 2.2, R.stone, MAT.MASONRY);
      g.pop();
    }
  }
  yield;

  // ring galleries at other heights, crossings on the diameter
  const yLo = Math.min(0, dy), yHi = Math.max(0, dy);
  for (let y = R.lo + storey; y < R.hi - 8; y += storey * rng.i(1, 2)) {
    if (y > yLo - 9 && y < yHi + 24) continue;
    const d = rng.r(2.2, 4), t = rng.r(0.8, 1.4);
    for (let k = 0; k < N; k++) {
      const A = V(k - 1, Rv), B = V(k, Rv), A2 = V(k - 1, Rv - d / Math.cos(Math.PI / N)), B2 = V(k, Rv - d / Math.cos(Math.PI / N));
      g.quad([A[0], y, A[1]], [B[0], y, B[1]], [B2[0], y, B2[1]], [A2[0], y, A2[1]], R.trim, MAT.MASONRY);
      g.quad([B2[0], y - t, B2[1]], [A2[0], y - t, A2[1]], [A2[0], y, A2[1]], [B2[0], y, B2[1]], R.trim, MAT.MASONRY);
      g.quad([A[0], y - t, A[1]], [A2[0], y - t, A2[1]], [B2[0], y - t, B2[1]], [B[0], y - t, B[1]], R.dark, MAT.SMOOTH);
      if (rng.chance(0.5)) {
        // seen from the axis, B is on the left
        g.push(); g.translate(B[0], y, B[1]); g.rotY(Math.atan2(-(A[1] - B[1]), A[0] - B[0]));
        ledgeLife(R, Math.hypot(A[0] - B[0], A[1] - B[1]), d);
        g.pop();
      }
    }
    if (rng.chance(0.35)) {
      // wall to wall across the middle, square to one pair of faces
      const a = (rng.i(0, 3) * Math.PI) / 4;
      span(R, Math.sin(a) * Ra, cz + Math.cos(a) * Ra, -Math.sin(a) * Ra, cz - Math.cos(a) * Ra, y, rng.r(3, 5), { broken: rng.chance(0.5), maxRise: 9 });
    }
  }
  for (let k = 0; k < 4; k++) R.flock(rng.r(-12, 12), rng.r(R.lo + 20, R.hi - 15), cz + rng.r(-12, 12), rng.r(8, 16), rng.i(6, 16));
}
