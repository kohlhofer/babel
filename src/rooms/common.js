// Shared vocabulary for every room: palettes, moods, shells with portals,
// roads with stairs and piers, dead lamps, trees that seeded themselves.
import { MAT } from '../geo.js';
import { clamp, lerp, mulc, mixc } from '../rng.js';
import { VOID, opening, facade, facadeBetween, moulding, plinth, parapet, portalFrame, ringArch, column } from './arch.js';
import { scaffold, shack, tarp, rubble, leavings } from './ruin.js';
import { hourSky } from '../climate.js';
export { column, scaffold, shack, tarp, rubble };

// The way leads up the tower, nearly always.
export const upward = (rng) => (rng.chance(0.92) ? 1 : -1);

export const TH = 10; // each room keeps a 10 m portal throat at both ends
export const PORTAL = { hw: 6, spring: 12, top: 18, eye: 1.68 }; // eye: of somebody standing there
export const BAND = 560; // how far behind the tower's skin the path may wander
export const SHORE = 64; // and how near to it, short of stepping outside
// The upper end of what is built indoors: half as big again as the largest
// cathedrals. Vault 48 m (Beauvais), breadth 100 m, length 190 m (St Peter's),
// and for the wells the inside of its dome, 120 m to the lantern.
export const MAX = { h: 72, w: 150, l: 285, shaft: 180 };
export const IRON = [0.1, 0.075, 0.06];

const STONES = [
  [0.62, 0.56, 0.47],
  [0.55, 0.54, 0.52],
  [0.62, 0.45, 0.36],
  [0.72, 0.68, 0.6],
  [0.4, 0.39, 0.41],
  [0.52, 0.54, 0.47],
  [0.66, 0.6, 0.46],
];

export function palette(R) {
  const rng = R.rng;
  const s = rng.pick(STONES);
  const k = rng.r(0.85, 1.1);
  R.stone = mulc(s, k);
  R.dark = mulc(s, k * 0.62);
  R.trim = mixc(mulc(s, k * 1.15), [0.8, 0.78, 0.72], 0.4);
  R.pave = mixc(mulc(s, k * 0.9), [0.5, 0.5, 0.5], 0.3);
  R.wood = [0.36, 0.25, 0.15];
}

// Atmosphere presets. Fog colour is what the far distance dissolves into.
export function mood(R, kind) {
  const rng = R.rng;
  const j = () => rng.r(0.92, 1.08);
  const M = {
    haze: { fog: [0.66, 0.62, 0.54], vis: 1500, s: [0.2, 0.195, 0.19], g: [0.075, 0.066, 0.058], k: [1.5, 1.36, 1.12] },
    gold: { fog: [0.76, 0.6, 0.4], vis: 1300, s: [0.21, 0.19, 0.17], g: [0.08, 0.062, 0.045], k: [1.7, 1.28, 0.8] },
    dusk: { fog: [0.3, 0.3, 0.35], vis: 1100, s: [0.13, 0.135, 0.16], g: [0.045, 0.043, 0.047], k: [1.2, 1.0, 0.86] },
    blue: { fog: [0.44, 0.52, 0.6], vis: 1300, s: [0.15, 0.18, 0.22], g: [0.055, 0.058, 0.066], k: [1.36, 1.36, 1.3] },
    green: { fog: [0.52, 0.58, 0.48], vis: 1200, s: [0.18, 0.2, 0.165], g: [0.064, 0.07, 0.05], k: [1.5, 1.42, 1.05] },
    dark: { fog: [0.07, 0.068, 0.066], vis: 320, s: [0.19, 0.195, 0.21], g: [0.1, 0.095, 0.09], k: [1.6, 1.52, 1.36] },
    rose: { fog: [0.7, 0.54, 0.49], vis: 1400, s: [0.2, 0.17, 0.175], g: [0.07, 0.055, 0.053], k: [1.55, 1.18, 0.98] },
    pale: { fog: [0.78, 0.78, 0.75], vis: 1700, s: [0.22, 0.225, 0.235], g: [0.085, 0.082, 0.078], k: [1.5, 1.46, 1.36] },
  }[kind];
  const f = [M.fog[0] * j(), M.fog[1] * j(), M.fog[2] * j()];
  R.fog = [f[0], f[1], f[2], 1 / (M.vis * (kind === 'dark' ? 1 : 0.42) * rng.r(0.85, 1.2))];
  R.ambS = M.s.map((v) => v * j());
  R.ambG = M.g.map((v) => v * j());
  R.moodKind = kind;
  // the sun comes down steeply through whatever has fallen in
  const az = rng.r(0, 6.28), tilt = rng.r(0.24, 0.42);
  R.keyDir = [Math.cos(az) * tilt, 1, Math.sin(az) * tilt];
  R.keyCol = M.k.map((v) => v * j());
}

// Pick a lateral shift for the exit that keeps the path inside the tower.
export function driftX(R, amount) {
  const rng = R.rng;
  const lo = -BAND + 100 - R.ex, hi = -SHORE - R.ex; // allowed local x for the exit
  let dx = rng.r(-amount, amount);
  return clamp(dx, lo, hi);
}
// Clamp a room's local x-extent so it stays behind the skin.
export function fitX(R, x0, x1) {
  const maxX = R.skinX - 30;
  if (x1 > maxX) {
    const s = x1 - maxX;
    x0 -= s;
    x1 -= s;
  }
  return [x0, x1];
}

function portalOpening(pu, py) {
  return { a: pu - PORTAL.hw, b: pu + PORTAL.hw, sill: py, spring: py + PORTAL.spring, arch: true };
}

// One end wall with a portal, standing at z, visible from facing (+1: +z).
export function endWall(R, z, facing, x0, x1, y0, y1, px, py, bay, col, plain = false, cuts = []) {
  const g = R.g;
  g.push();
  g.translate(0, 0, z);
  let u0 = x0, u1 = x1, pu = px;
  if (facing < 0) {
    g.rotY(Math.PI);
    u0 = -x1; u1 = -x0; pu = -px;
  }
  const big = plain ? MAT.MASONRY : MAT.ARCADE;
  const bt = Math.min(py + 30, y1);
  // cuts: where vault ribs come down on this wall; no window stands behind one
  const at = facing < 0 ? cuts.map((v) => -v) : cuts;
  const field = (a, b, l = u0, r = u1) => {
    if (r - l < 0.5) return;
    if (plain) { g.wall(l, r, a, b, [], 0, col, big, bay); return; }
    const e = [l, ...at.filter((v) => v > l + 3 && v < r - 3).sort((p, q) => p - q), r];
    for (let k = 0; k < e.length - 1; k++) facade(R, e[k], e[k + 1], a, b, bay, col, { depth: 6 });
  };
  if (py > y0 + 0.01) field(y0, py);
  // windows go on past the door, but keep their distance from its frame
  const da = Math.max(u0, pu - 15), db = Math.min(u1, pu + 15);
  g.wall(da, db, py, bt, [portalOpening(pu, py)], TH, col, MAT.MASONRY, 0, null, R.dark);
  field(py, bt, u0, da); field(py, bt, db, u1);
  if (y1 > bt + 0.01) field(bt, y1);
  const t = R.trim;
  for (const v of at) if (Math.abs(v - pu) > 15 && v > u0 + 1 && v < u1 - 1) g.box(v - 1.3, y0, 0, v + 1.3, y1, 1.1, col, MAT.MASONRY, 0, { skip: 'nz,ny,py' });
  if (y1 - py > 27) portalFrame(R, pu, py, PORTAL.hw, PORTAL.spring, py - y0);
  if (x1 - x0 > 40) for (const [a, b] of [[u0, pu - 12.5], [pu + 12.5, u1]]) if (b > a) plinth(g, a, b, py, 1.6, 0.8, t);
  if (R.noLife) { g.pop(); return; } // something else passes over this door
  // on a great wall the door gets a frontispiece and a blind rose above it: somewhere to be heading
  const life = y1 - py > 90 && x1 - x0 > 60 && facing > 0 && !plain ? R.rng.i(0, 4) : 0;
  if (life > 0 && life < 4) wallLife(R, pu, py, u0, u1, y1, life);
  else if (y1 - py > 48 && x1 - x0 > 40) {
    // as large as the wall above the door has room for
    const f = Math.min(1, (y1 - py - 32) / 54), wy = py + 30 + 17 * f, wr = 9 * f;
    R.take(...boxOf(g, pu - 16 * f, py + 24, 0, pu + 16 * f, wy + 36 * f, 4));
    g.quad([pu - 14 * f, wy - 15 * f, 0.12], [pu + 14 * f, wy - 15 * f, 0.12], [pu + 14 * f, wy + 32 * f, 0.12], [pu - 14 * f, wy + 32 * f, 0.12], R.stone, MAT.MASONRY);
    for (const s of [-1, 1]) {
      const c = pu + s * 13.5 * f;
      for (let k = 0; k < 3; k++) g.box(c - (1.6 - k * 0.3) * f, wy - (18 + k) * f, 0, c + (1.6 - k * 0.3) * f, wy - (17 + k) * f, (2.8 - k * 0.8) * f, t, MAT.SMOOTH, 0, { skip: 'nz' });
      g.box(c - 1.5 * f, wy - 17 * f, 0, c + 1.5 * f, wy + 14 * f, 1.6 * f, R.stone, MAT.MASONRY, 0, { skip: 'nz' });
      g.lathe(c, 1.3 * f, [[1.3, -17], [1.3, -16], [0.9, -15.4], [0.85, 11.5], [1.4, 13.4], [1.4, 14]].map(([r, v]) => [r * f, wy + v * f]), 12, t, MAT.SMOOTH);
    }
    moulding(g, pu - 15.5 * f, pu + 15.5 * f, wy + 14 * f, 1.6 * f, 2.4 * f, t);
    ringArch(g, pu, wy + 15.6 * f, 12 * f, 12 * f, 2.4 * f, 0, 2 * f, 17, t);
    // the rose: rings, spokes, and black where the glass was
    g.push();
    g.translate(pu, wy, 0);
    g.rotX(Math.PI / 2);
    g.lathe(0, 0, [[wr + 2.6 * f, 0], [wr + 2.4 * f, 1.5 * f], [wr + 1.5 * f, 1.9 * f], [wr + f, 1.2 * f], [wr, f], [wr, 0.2], [0.02, 0.2]], 28, t, MAT.SMOOTH);
    g.pop();
    g.push();
    g.translate(pu, wy, 0);
    g.quad([-wr * 0.7, -wr * 0.7, 0.32], [wr * 0.7, -wr * 0.7, 0.32], [wr * 0.7, wr * 0.7, 0.32], [-wr * 0.7, wr * 0.7, 0.32], VOID, MAT.SMOOTH);
    for (let k = 0; k < 4; k++) { g.push(); g.rotZ((k * Math.PI) / 2); g.tri([wr * 0.7, -wr * 0.7, 0.32], [wr * 0.985, 0, 0.32], [wr * 0.7, wr * 0.7, 0.32], VOID, MAT.SMOOTH); g.pop(); }
    for (let k = 0; k < 12; k++) {
      if (R.rng.chance(0.25)) continue;
      g.push();
      g.rotZ((k * Math.PI) / 6);
      g.box(wr * 0.26, -0.2, 0.3, wr * R.rng.pick([1, 1, 0.55]), 0.2, 0.8, t, MAT.SMOOTH);
      g.translate(wr * 0.74, 0, 0);
      g.rotZ(-Math.PI / 2 + Math.PI / 12);
      if (R.rng.chance(0.7)) ringArch(g, 0, 0, wr * 0.17, wr * 0.17, 0.35, 0.3, 0.45, 7, t);
      g.pop();
    }
    ringArch(g, 0, 0, wr * 0.22, wr * 0.22, 0.6, 0.3, 0.6, 7, t);
    g.rotZ(Math.PI);
    ringArch(g, 0, 0, wr * 0.22, wr * 0.22, 0.6, 0.3, 0.6, 7, t);
    g.pop();
  }
  g.pop();
}

// The room-space box around a box in the current frame.
function boxOf(g, x0, y0, z0, x1, y1, z1) {
  const a = g.pt(x0, y0, z0), b = g.pt(x1, y1, z1);
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
}

// What clings to a great wall above its door: a cliff town (1), hanging
// gardens (2) or abandoned works (3). Terraces on corbels, joined by stairs
// that double back along the wall. Drawn in the wall's own frame: x along
// the wall, z out from it.
function wallLife(R, pu, py, u0, u1, y1, kind) {
  const g = R.g, rng = R.rng, t = R.trim;
  const W = Math.min(rng.r(70, 130), pu - u0 - 6, u1 - pu - 6);
  if (W < 24) return;
  const lv = rng.r(13, 19), n = Math.max(2, Math.min(rng.i(3, 6), Math.floor((y1 - py - 50) / lv)));
  const dp = rng.r(8, 11);
  let trees = 0, came = null;
  R.take(...boxOf(g, pu - W - 6, py + 20, 0, pu + W + 6, py + 34 + n * lv, dp + 4));
  for (let k = 0; k < n; k++) {
    const y = py + 27 + k * lv, sh = k * 4;
    const a = pu - W + sh + rng.r(0, 4), b = pu + W - sh - rng.r(0, 4);
    if (b - a < 30) break;
    // the terrace and its corbels
    g.box(a, y - 1.5, 0, b, y, dp, R.pave, MAT.MASONRY, 0.5);
    const dir = k % 2 ? -1 : 1, run2 = lv * 1.5, xs = dir > 0 ? a + 6 : b - 6;
    const dpNext = dp, up = k < n - 1 && b - a > run2 + 24 ? [xs, xs + dir * run2, dir] : null;
    // the parapet stops where a stair arrives or leaves
    const doors = [up && [up[0] - (dir > 0 ? 2.6 : 0), up[0] + (dir > 0 ? 0 : 2.6)], came].filter(Boolean).sort((p, q) => p[0] - q[0]);
    let from = a;
    for (const [p, q] of [...doors, [b, b]]) {
      if (p - from > 1) { g.push(); g.translate(from, y, dp - 0.4); g.rotY(-Math.PI / 2); parapet(R, 0, 0, p - from, 0, R.stone, k % 2, { base: -1.5 }); g.pop(); }
      from = Math.max(from, q);
    }
    came = up && [up[1] - (dir > 0 ? 0 : 2.6), up[1] + (dir > 0 ? 2.6 : 0)];
    for (let x = a + 3; x < b - 2; x += 9) {
      g.box(x - 0.9, y - 5.5, 0, x + 0.9, y - 1.5, dp * 0.45, t, MAT.MASONRY);
      g.box(x - 0.9, y - 3.2, dp * 0.45, x + 0.9, y - 1.5, dp * 0.85, t, MAT.MASONRY);
    }
    // a stair up to the next terrace, hung in front of both
    if (up) {
      const [u, v, d] = up, n2 = Math.round(lv / 0.2), hi = y + lv, zf = Math.max(dp, dpNext) + 0.02;
      for (let i = 0; i < n2; i++) { const p = lerp(u, v, i / n2), q = lerp(u, v, (i + 1) / n2); g.box(Math.min(p, q), y + (lv * i) / n2 - 1.1, zf, Math.max(p, q), y + (lv * (i + 1)) / n2, zf + 2.2, R.pave, MAT.SMOOTH); }
      for (const [e, yy, s2] of [[u, y, -d], [v, hi, d]]) g.box(Math.min(e, e + s2 * 2.6), yy - 1.5, dp - 0.5, Math.max(e, e + s2 * 2.6), yy, zf + 2.2, R.pave, MAT.MASONRY, 0.5);
      for (const t2 of [0.25, 0.6, 0.94]) { const x = lerp(u, v, t2); g.beam([x, lerp(y, hi, t2) - 5, 0.2], [x, lerp(y, hi, t2) - 1.2, zf + 1.8], 0.28, R.wood); }
    }
    for (let x = a + 6; x < b - 6;) {
      const w = rng.r(5, 9);
      if (Math.abs(x + w / 2 - pu) < 14 && k === 0) { x += w + 2; continue; }
      if (kind === 1) {
        if (rng.chance(0.82)) shack(R, x + w / 2, y, dp * 0.32, w * 1.02, dp * 0.62, rng.r(4, lv * 0.62), 0, 0, { back: true });
        else rubble(R, x + w / 2, y, dp * 0.45, 2.4, 1.1, { max: 10 });
      } else if (kind === 2) {
        g.box(x, y, 3.4, x + w, y + 0.7, dp - 0.8, t, MAT.MASONRY);
        if (trees < 16 && rng.chance(0.55)) { trees++; if (rng.chance(0.5)) tree(R, x + w / 2, y + 0.7, dp * 0.6, rng.r(0.6, 0.9)); else cypress(R, x + w / 2, y + 0.7, dp * 0.6, rng.r(0.5, 0.8)); }
        else g.blob(x + w / 2, y + 1.6, dp * 0.6, w * 0.4, 1.4, 1.8, [0.24, 0.44, 0.2], MAT.FOLIAGE, 0, rng, 1);
      } else {
        const q = rng.f();
        if (q < 0.4) scaffold(R, x + w / 2, y, dp * 0.55, w - 1, dp - 4.5, rng.r(6, lv - 3));
        else if (q < 0.62) shack(R, x + w / 2, y, dp * 0.32, w, dp * 0.6, rng.r(3, lv * 0.5), 0, 0, { back: true, lean: true });
        else if (q < 0.82) blocks(R, x + w / 2, y, dp * 0.55, rng.i(2, 5));
        else if (q < 0.85) crane(R, x + w / 2, y, dp - 2.2, rng.r(0.6, 0.9), rng.r(-0.6, 0.6));
      }
      x += w + rng.r(1.5, 7);
    }
    if (kind === 2) vines(R, [a, y - 1.5, dp + 0.05], [b, y - 1.5, dp + 0.05], lv * 0.7, 0.35);
  }
}

// Rib positions from za to zb about gap apart, half a bay in from either end.
export function evenly(za, zb, gap) {
  const n = Math.max(2, Math.round((za - zb) / gap)), at = [];
  for (let k = 0; k < n; k++) at.push(za - ((k + 0.5) * (za - zb)) / n);
  return at;
}

// Rectangular room shell with a portal at each end. The usable interior
// runs from z=-TH to z=-L+TH.
export function shell(R, o) {
  const g = R.g;
  const { x0, x1, y0, y1, L } = o;
  const bay = o.bay || 26;
  const wc = o.wall || R.stone;
  const za = -TH, zb = -L + TH;
  const sm = o.plain ? MAT.MASONRY : MAT.ARCADE;
  R.bounds = [x0, y0, zb, x1, y1, za];
  // the walls are laid out from rib to rib, so windows stand between the ribs and never behind one
  const ribsAt = o.ribs ? (o.ribs.at || evenly(za, zb, o.ribs.gap || 30)) : [], edges = [za, ...ribsAt.filter((z) => z < za - 1 && z > zb + 1), zb];
  if (!o.noLeft) { if (o.plain) g.quad([x0, y0, za], [x0, y0, zb], [x0, y1, zb], [x0, y1, za], wc, sm, bay); else for (let k = 0; k < edges.length - 1; k++) facadeBetween(R, x0, edges[k], x0, edges[k + 1], y0, y1, bay, wc, { depth: 9 }); }
  if (!o.noRight) { if (o.plain) g.quad([x1, y0, zb], [x1, y0, za], [x1, y1, za], [x1, y1, zb], wc, sm, bay); else for (let k = 0; k < edges.length - 1; k++) facadeBetween(R, x1, edges[k + 1], x1, edges[k], y0, y1, bay, wc, { depth: 9 }); }
  if (o.floor !== false) R.site = { x0, x1, y0, y1, za, zb, rib: o.ribs ? o.ribs.depth || Math.min(14, (x1 - x0) * 0.035) : 0 };
  if (o.floor !== false) g.quad([x0, y0, za], [x1, y0, za], [x1, y0, zb], [x0, y0, zb], o.floorCol || R.pave, o.floorMat || MAT.MASONRY, 0);
  if (o.ceil !== false) R.ceils.push({ x0, x1, z0: zb, z1: za, y: y1, col: o.ceilCol || R.dark, holes: [], beams: o.beams });
  // wall piers and transverse ribs give the box some bones
  if (o.ribs) {
    const sp = edges.length > 2 ? Math.abs(edges[1] - edges[2]) : 30;
    const d = o.ribs.depth || Math.min(14, (x1 - x0) * 0.035), w = o.ribs.width || sp * 0.13;
    for (const z of ribsAt) {
      if (!o.noLeft) {
        g.box(x0, y0, z - w / 2, x0 + d, y1, z + w / 2, wc, MAT.MASONRY, 0, { skip: 'nx,ny,py' });
        for (const s2 of [-1, 1]) g.lathe(x0 + d, z + s2 * w * 0.36, [[w * 0.13, y0], [w * 0.13, y1]], 8, R.trim, MAT.MASONRY);
        g.box(x0, y0, z - w * 0.7, x0 + d * 1.3, y0 + Math.min(12, (y1 - y0) * 0.06), z + w * 0.7, R.trim, MAT.MASONRY, 0, { skip: 'nx,ny' });
      }
      if (!o.noRight) {
        g.box(x1 - d, y0, z - w / 2, x1, y1, z + w / 2, wc, MAT.MASONRY, 0, { skip: 'px,ny,py' });
        for (const s2 of [-1, 1]) g.lathe(x1 - d, z + s2 * w * 0.36, [[w * 0.13, y0], [w * 0.13, y1]], 8, R.trim, MAT.MASONRY);
        g.box(x1 - d * 1.3, y0, z - w * 0.7, x1, y0 + Math.min(12, (y1 - y0) * 0.06), z + w * 0.7, R.trim, MAT.MASONRY, 0, { skip: 'px,ny' });
      }
      if (o.ribs.arch && o.ceil !== false) {
        const rise = Math.min((x1 - x0) * 0.2, (y1 - y0) * 0.3);
        g.arch(x0, x1, y1 - rise - 2, rise, y1, z - w / 2, z + w / 2, wc, MAT.MASONRY, 0, 18);
      }
    }
  }
  endWall(R, za, -1, x0, x1, y0, y1, 0, 0, bay, wc, o.plain, o.cuts);
  endWall(R, zb, 1, x0, x1, y0, y1, R.exit[0], R.exit[1], bay, wc, o.plain, o.cuts);
}

// The traveller's first and last steps through the throats.
export function enter(R, o = {}) {
  R.way(0, PORTAL.eye, 0, o);
  R.way(0, PORTAL.eye, -TH, o);
}
export function leave(R, o = {}) {
  const e = R.exit;
  R.way(e[0], e[1] + PORTAL.eye, e[2] + TH, o);
  R.way(e[0], e[1] + PORTAL.eye, e[2], o);
}

// A lamp standard, long out. Some lean, some have lost their lantern.
export function lamp(R, x, y, z, h = 3.4) {
  const g = R.g, rng = R.rng, q = rng.f();
  g.push();
  g.translate(x, y, z);
  if (q < 0.12) { g.rotY(rng.r(0, 6.28)); g.translate(0, 0.2, 0); g.rotZ(-1.5); }
  else if (q < 0.4) { g.rotY(rng.r(0, 6.28)); g.rotZ(rng.r(0.05, 0.16)); }
  g.lathe(0, 0, [[0.3, 0], [0.3, 0.2], [0.16, 0.45], [0.09, 0.6], [0.07, h - 0.15], [0.2, h]], 7, IRON, MAT.SMOOTH);
  if (rng.chance(0.75)) {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (rng.chance(0.9)) g.beam([a * 0.17, h, b * 0.17], [a * 0.27, h + 0.62, b * 0.27], 0.022, IRON, MAT.SMOOTH);
    g.lathe(0, 0, [[0.4, h + 0.62], [0.36, h + 0.68], [0.05, h + 0.95], [0.05, h + 1.05], [0.01, h + 1.12]], 4, IRON, MAT.SMOOTH);
  }
  g.pop();
}

// A deck with parapets, stairs wherever it climbs, piers down to floorY.
// pts: floor points [x,y,z,{yaw,pitch,speed,eye}] in room space.
export function road(R, pts, o = {}) {
  const g = R.g, rng = R.rng;
  const w = o.width || 9, hw = w / 2, thick = o.thick || 1.6;
  const col = o.col || R.pave, pcol = o.parapetCol || R.stone, mat = o.mat || MAT.MASONRY;
  const lampGap = o.lamps === undefined ? 46 : o.lamps;
  const railH = o.railH || 1.15, pstyle = o.parapetStyle === undefined ? rng.i(0, 1) : o.parapetStyle;
  // people walk along one side, where they can see over
  const side = o.side !== undefined ? o.side : o.parapet !== false && w >= 6 ? rng.sign() * (hw - 1.55) : 0;
  let lampSide = side ? -Math.sign(side) : 1, lampAcc = lampGap * 0.5;
  let bays = 0;
  // each leg: how it lies, how much of either end the corner takes, and where its stair starts and stops
  const legs = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const A = pts[k], B = pts[k + 1], dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], hl = Math.hypot(dx, dz);
    legs.push({ dx, dy, dz, hl, yaw: Math.atan2(-dx, -dz), flat: Math.abs(dy) < 0.035 * hl + 0.05, i0: 0, i1: 0, l0: 0, l1: 0, pad: 0 });
  }
  legs.forEach((s, k) => {
    const p = legs[k - 1];
    if (!p || p.hl < 0.01 || s.hl < 0.01) return;
    const q = Math.abs(Math.atan2(Math.sin(s.yaw - p.yaw), Math.cos(s.yaw - p.yaw)));
    if (q < 0.05) return;
    s.pad = hw * (q > 1 ? 1.45 : 1.2);
    s.i0 = p.i1 = q > 1 ? Math.max(hw * 1.3, hw + 0.9) : hw * (0.3 + 0.7 * q);
  });
  legs.forEach((s, k) => {
    if (s.flat) return;
    // flat ground at both ends, so one flight never runs into the next
    s.l0 = legs[k - 1] ? (s.pad ? Math.max(s.i0, s.pad) : 0) : 1.2;
    s.l1 = legs[k + 1] ? (legs[k + 1].pad ? Math.max(s.i1, legs[k + 1].pad) : 0) : 1.2;
    const spare = s.hl - Math.abs(s.dy) / 0.62, f = clamp(spare / (s.l0 + s.l1 || 1), 0, 1);
    s.l0 *= f; s.l1 *= f;
    // a corner pad never reaches out over a stair that goes down from it
    if (s.pad && s.dy < 0) s.pad = Math.min(s.pad, Math.max(0.1, s.l0 * 0.96));
    if (legs[k + 1] && legs[k + 1].pad && s.dy > 0) legs[k + 1].pad = Math.min(legs[k + 1].pad, Math.max(0.1, s.l1 * 0.96));
  });
  for (const s of legs) s.at = (d) => (s.flat ? (s.dy * d) / (s.hl || 1) : s.dy * clamp((d - s.l0) / (s.hl - s.l0 - s.l1), 0, 1));
  for (let k = 0; k < pts.length - 1; k++) {
    const A = pts[k], B = pts[k + 1];
    const { dx, dy, dz, hl, yaw, flat, i0, i1, l0, l1 } = legs[k];
    const rails = o.outer && !(A[3] && A[3].both) ? [1] : [-1, 1]; // against a wall only the outer side has a parapet
    if (hl < 0.01) continue;
    const pitch = Math.atan2(dy, hl), len = Math.hypot(hl, dy);
    // a deck lies on the floor, not in it, and overlaps its neighbour at a bend:
    // floor, odd deck, even deck and corner pad each keep a height of their own
    const lift = 0.03 + (k % 2) * 0.025;
    g.push();
    g.translate(A[0], A[1], A[2]);
    g.rotY(yaw);
    if (!o.bare) {
      if (flat) {
        g.push();
        g.rotX(pitch);
        g.translate(0, lift, 0);
        g.box(-hw, -thick - lift, -len, hw, 0, 0, col, mat, 0.5);
        if (o.parapet !== false && len - i0 - i1 > 1) {
          for (const s2 of rails) parapet(R, s2 * (hw + 0.35), i0, len - i1, 0, pcol, pstyle, { h: railH });
        }
        // slabs heaved up, or tipped, and weeds in the joints
        if (o.parapet !== false) for (let q = Math.round(len / 13); q > 0; q--) {
          const sx = rng.sign() * rng.r(hw * 0.3, hw - 0.9), sz = -rng.r(1, len - 1), s2 = rng.r(0.4, 0.8);
          if (rng.chance(0.5)) { g.push(); g.translate(sx, 0, sz); g.rotY(rng.r(-0.15, 0.15)); g.rotX(rng.r(-0.05, 0.05)); g.rotZ(rng.r(-0.05, 0.05)); g.box(-s2, -0.2, -s2 * 0.7, s2, 0.045, s2 * 0.7, mulc(col, rng.r(0.8, 1.05)), MAT.SMOOTH, 0, { skip: 'ny' }); g.pop(); }
          else tuft(R, sx, 0, sz, rng.r(0.4, 1));
        }
        g.pop();
      } else {
        for (const [da, db, y] of [[0, l0, 0], [hl - l1, hl, dy]]) {
          if (db - da < 0.05) continue;
          g.box(-hw, y - thick, -db, hw, y + lift, -da, col, mat, 0.5);
          g.push(); g.translate(0, y, 0);
          if (o.parapet !== false) for (const s2 of rails) parapet(R, s2 * (hw + 0.35), da ? da : i0, da ? db - i1 : db, 0, pcol, pstyle, { h: railH });
          g.pop();
        }
        const run = hl - l0 - l1, n = Math.max(2, Math.round(Math.abs(dy) / 0.175)), tr = run / n;
        g.push();
        g.translate(0, 0, -l0);
        for (let i = 0; i < n; i++) {
          const top = dy > 0 ? (dy * (i + 1)) / n : (dy * i) / n;
          // worn, and here and there an edge gone
          const wear = rng.r(-0.018, 0.008), bite = rng.chance(0.07) ? rng.r(0.4, hw * 0.6) : 0, sd = rng.sign();
          g.box(-hw, top - 2.4, -(i + 1) * tr, hw, top + wear - (bite ? 0.07 : 0), -i * tr, col, o.mat || MAT.SMOOTH, 0, { skip: 'px,nx' });
          if (bite) g.box(sd < 0 ? -hw + bite : -hw, top - 0.3, -(i + 1) * tr, sd < 0 ? hw : hw - bite, top, -i * tr, col, o.mat || MAT.SMOOTH);
        }
        if (o.parapet !== false) for (const s2 of rails) parapet(R, s2 * (hw + 0.35), 0, run, dy / run, pcol, pstyle, { base: -2.6, h: railH });
        g.pop();
      }
      // lamps
      if (lampGap > 0) {
        while (lampAcc < hl) {
          const t = lampAcc / hl;
          if (lampAcc > hw * 1.3 + 7 && lampAcc < hl - hw * 1.3 - 7) {
            if (flat) lamp(R, lampSide * (hw - 0.5), dy * t, -lampAcc, 3.2);
            if (!side) lampSide = -lampSide;
          }
          lampAcc += lampGap * rng.r(0.85, 1.15);
        }
        lampAcc -= hl;
      }
    }
    g.pop();

    // supports
    if (o.floorY !== undefined && !o.bare) {
      const gap = o.pier || 44;
      const n = Math.max(1, Math.round(hl / gap));
      const a2 = Math.atan2(-dz, dx);
      g.push();
      g.translate(A[0], A[1], A[2]);
      g.rotY(a2);
      const sp = hl / n, pw = Math.min(2.2, sp * 0.16), pd = hw * 0.8;
      for (let i = 0; i <= n; i++) {
        const x = i * sp, yT = Math.min(legs[k].at(Math.max(0, x - pw * 1.3)), legs[k].at(Math.min(hl, x + pw * 1.3))) - thick;
        const bot = o.floorY - A[1];
        if (yT - bot < 1) continue;
        if (k > 0 && i === 0) continue;
        { const c = g.pt(x, 0, 0); R.take(c[0] - hw - 1, o.floorY, c[2] - hw - 1, c[0] + hw + 1, A[1] + yT, c[2] + hw + 1); }
        g.box(x - pw, bot, -pd, x + pw, yT, pd, R.stone, MAT.MASONRY, 0, { skip: 'py' });
        g.box(x - pw * 1.5, bot, -pd * 1.15, x + pw * 1.5, bot + Math.min(6, (yT - bot) * 0.2), pd * 1.15, R.stone, MAT.MASONRY, 0, { skip: 'ny' });
        g.box(x - pw * 1.25, yT - 1, -pd * 1.12, x + pw * 1.25, yT, pd * 1.12, R.trim, MAT.SMOOTH);
        // a bay built out over a pier: something left, planted or lived in beside the way
        if (flat && i > 0 && i < n && yT - bot > 8 && o.parapet !== false && o.dress !== 0 && bays < 7 && rng.chance(o.dress || 0.34)) {
          const sd = rng.sign(), dp = 13, z0 = sd * (hw + 0.7), z1 = sd * (hw + 0.7 + dp), zc = (z0 + z1) / 2, yR = (dy * i) / n, bw = 6.5;
          const c = g.pt(x, yR, zc);
          let ok = true;
          for (let q = 0; q < pts.length - 1 && ok; q++) {
            if (q === k) continue;
            const ax = pts[q][0], az = pts[q][2], bx = pts[q + 1][0] - ax, bz = pts[q + 1][2] - az;
            const tt = clamp(((c[0] - ax) * bx + (c[2] - az) * bz) / (bx * bx + bz * bz || 1), 0, 1);
            if (Math.hypot(c[0] - ax - bx * tt, c[2] - az - bz * tt) < 16) ok = false;
          }
          if (ok) {
            bays++;
            g.box(x - bw, yR - 1.4, Math.min(z0, z1), x + bw, yR, Math.max(z0, z1), R.pave, MAT.MASONRY, 0.5);
            g.box(x - pw * 1.2, bot, Math.min(z0, z1) + 1, x + pw * 1.2, yR - 1.4, Math.max(z0, z1) - 1, R.stone, MAT.MASONRY);
            g.box(x - bw - 0.5, yR - 2.6, Math.min(z0, z1) - 0.5 * (sd < 0 ? 1 : 0), x + bw + 0.5, yR - 1.4, Math.max(z0, z1) + 0.5 * (sd > 0 ? 1 : 0), R.trim, MAT.MASONRY);
            const kind = rng.f() < 0.35 ? 0 : rng.f() < 0.7 ? 1 : 2;
            const zo = sd * (hw + 0.7 + 8);
            if (kind === 0) {
              g.box(x - 5, yR, zo - 3.4, x + 5, yR + 0.8, zo + 3.4, R.trim, MAT.MASONRY);
              if (rng.chance(0.6)) tree(R, x + rng.r(-1.5, 1.5), yR + 0.8, zo, rng.r(0.7, 0.9));
              else snag(R, x, yR + 0.8, zo, 0.8);
              for (let v = 0; v < 5; v++) g.box(x - 5 + v * 2.2, yR - 1.4 - rng.r(2, 7), z1 - 0.05, x - 4.2 + v * 2.2, yR - 1.4, z1 + 0.05, [0.22, 0.4, 0.2], MAT.FOLIAGE);
            } else if (kind === 1) {
              blocks(R, x - 2, yR, zo - sd * 2, rng.i(3, 7));
              if (rng.chance(0.55)) scaffold(R, x + 2.5, yR, zo + sd * 1.5, 4.5, 4.5, rng.r(7, 13));
              else crane(R, x + 2.5, yR, zo + sd * 1.5, rng.r(0.6, 0.8), rng.r(0, 6.28));
            } else {
              // a mason's lodge, its back to the drop
              shack(R, x + rng.r(-0.6, 0.6), yR, zo + sd * 1.4, rng.r(7, 9), 5, rng.r(3.4, 6.4), sd > 0 ? Math.PI : 0);
              leavings(R, x, yR, sd * (hw + 3.4), 3, 3);
            }
          }
        }
        if (flat && i < n) {
          const r = sp / 2 - pw;
          const rise = Math.min(r, (yT - bot) * 0.6);
          // on a gentle ramp each arch sits under the lower end of its own span
          const top = Math.min((dy * i) / n, (dy * (i + 1)) / n) - thick;
          g.arch(x + pw, x + sp - pw, top - rise - 0.8, rise, top, -pd, pd, R.stone, MAT.MASONRY, 0, 10);
          if (n < 40) { ringArch(g, x + sp / 2, top - rise - 0.8, r, rise, 0.7, pd, 0.3, 11, R.trim); g.push(); g.rotY(Math.PI); ringArch(g, -x - sp / 2, top - rise - 0.8, r, rise, 0.7, pd, 0.3, 11, R.trim); g.pop(); }
        }
      }
      g.pop();
    }
    // landing pad at each corner
    if (legs[k].pad && !o.bare) g.cyl(A[0], A[1] - thick - 0.2, A[2], legs[k].pad, legs[k].pad, A[1] + 0.085, 8, col, mat, 0.5);
  }
  // the line walked: along one side, level on the landings
  const line = [];
  pts.forEach((p, k) => {
    line.push([p[0], p[1], p[2], p[3] || {}]);
    const l = legs[k];
    if (!l || l.flat || l.hl < 0.01) return;
    for (const d of [l.l0, l.hl - l.l1]) if (d > 0.3 && d < l.hl - 0.3) line.push([p[0] + (l.dx * d) / l.hl, p[1] + l.at(d), p[2] + (l.dz * d) / l.hl, (d < l.hl / 2 ? p : pts[k + 1])[3] || {}]);
  });
  const dirs = line.slice(1).map((q, k) => { const x = q[0] - line[k][0], z = q[2] - line[k][2], l = Math.hypot(x, z) || 1; return [x / l, z / l]; });
  line.forEach((p, k) => {
    const d0 = dirs[k - 1] || dirs[k], d1 = dirs[k] || dirs[k - 1], end = k === 0 || k === line.length - 1;
    const m = (end && !o.ends ? 0 : side) / Math.max(0.35, 1 + d0[0] * d1[0] + d0[1] * d1[1]), a = p[3];
    R.way(p[0] - (d0[1] + d1[1]) * m, p[1] + PORTAL.eye, p[2] + (d0[0] + d1[0]) * m, { speed: a.speed || o.speed, yaw: a.yaw, pitch: a.pitch, step: o.step, wander: a.wander });
  });
  return legs;
}

// A route across a gridded room that steps from aisle to aisle instead of
// running straight from door to door. ei: the exit's aisle; lo..hi: usable
// aisles; jA..jB: cross lines that may be used. Returns [[aisle, line], ...]
// or null when the grid is too small.
export function aisleRoute(rng, ei, lo, hi, jA, jB) {
  let seq;
  if (ei === 0) { const d = [1, -1].filter((v) => v >= lo && v <= hi); if (!d.length) return null; seq = [rng.pick(d), 0]; }
  else if (Math.abs(ei) === 1) { const o = -ei; seq = o >= lo && o <= hi && rng.chance(0.5) ? [o, ei] : [ei]; }
  else { seq = []; for (let v = Math.sign(ei); v !== ei + Math.sign(ei); v += Math.sign(ei)) seq.push(v); }
  const js = [];
  for (let j = jA; j <= jB; j++) js.push(j);
  if (js.length < seq.length) return null;
  while (js.length > seq.length) js.splice(rng.i(0, js.length - 1), 1);
  return seq.map((v, k) => [v, js[k]]);
}

// Two-sided thin panel (banners, cloth, vines).
export function panel(g, p0, p1, p2, p3, col, mat = MAT.SMOOTH, aux = 0) {
  g.quad(p0, p1, p2, p3, col, mat, aux);
  g.quad(p1, p0, p3, p2, col, mat, aux);
}

// A tree that has had the place to itself: leaning, open, its limbs showing.
export function tree(R, x, y, z, s = 1, green = null) {
  const g = R.g, rng = R.rng;
  const gc = green || [rng.r(0.2, 0.3), rng.r(0.29, 0.37), rng.r(0.12, 0.18)], bark = [0.2, 0.16, 0.12];
  const th = rng.r(4, 7) * s, lx = rng.r(-1, 1) * s, lz = rng.r(-1, 1) * s, K = [x + lx, y + th, z + lz];
  g.beam([x, y - 0.3, z], [x + lx * 0.3, y + th * 0.5, z + lz * 0.3], 0.42 * s, bark, MAT.WOOD, 0.32 * s);
  g.beam([x + lx * 0.3, y + th * 0.5, z + lz * 0.3], K, 0.32 * s, bark, MAT.WOOD, 0.24 * s);
  const n = rng.i(4, 6), a0 = rng.r(0, 6.28);
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * 6.28 + rng.r(-0.4, 0.4), l = rng.r(1.8, 3.3) * s, up = rng.r(0.6, 3.4) * s;
    const p = [K[0] + Math.cos(a) * l, K[1] + up, K[2] + Math.sin(a) * l];
    g.beam(K, p, 0.17 * s, bark, MAT.WOOD, 0.05 * s);
    if (rng.chance(0.16)) continue;
    const r = rng.r(1.2, 2.1) * s;
    g.blob(p[0], p[1] + r * 0.2, p[2], r, r * rng.r(0.55, 0.8), r, mulc(gc, rng.r(0.8, 1.15)), MAT.FOLIAGE, 0, rng, s > 1.2 ? 1 : 0);
  }
}

// A dead one.
export function snag(R, x, y, z, s = 1) {
  const g = R.g, rng = R.rng, bark = [0.3, 0.27, 0.23];
  const grow = (p, d, l, t, n) => {
    const q = [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l];
    g.beam(p, q, t, bark, MAT.WOOD, t * 0.62);
    if (n > 0) for (let k = rng.i(2, 3); k > 0; k--) {
      const e = [d[0] + rng.r(-0.8, 0.8), d[1] * 0.8 + rng.r(-0.1, 0.4), d[2] + rng.r(-0.8, 0.8)], m = Math.hypot(e[0], e[1], e[2]) || 1;
      grow(q, [e[0] / m, e[1] / m, e[2] / m], l * rng.r(0.5, 0.75), t * 0.58, n - 1);
    }
  };
  grow([x, y - 0.2, z], [rng.r(-0.15, 0.15), 1, rng.r(-0.15, 0.15)], rng.r(3, 4.6) * s, 0.3 * s, 3);
}

// Grass in a joint.
export function tuft(R, x, y, z, s = 1) {
  const g = R.g, rng = R.rng, c = [rng.r(0.24, 0.36), rng.r(0.28, 0.36), rng.r(0.12, 0.18)];
  for (let k = 0; k < 9; k++) {
    const a = rng.r(0, 6.28), w = 0.05 * s, h = rng.r(0.18, 0.5) * s, ox = Math.cos(a) * w, oz = Math.sin(a) * w, lx = rng.r(-0.3, 0.3) * s, lz = rng.r(-0.3, 0.3) * s;
    const px = x + rng.r(-0.3, 0.3) * s, pz = z + rng.r(-0.3, 0.3) * s;
    g.tri([px - ox, y, pz - oz], [px + ox, y, pz + oz], [px + lx, y + h, pz + lz], c, MAT.FOLIAGE); g.tri([px + ox, y, pz + oz], [px - ox, y, pz - oz], [px + lx, y + h, pz + lz], c, MAT.FOLIAGE);
  }
}

// Tall slim cypress, gone thin.
export function cypress(R, x, y, z, s = 1) {
  const g = R.g, rng = R.rng, h = rng.r(8, 15) * s, c = [0.15, 0.23, 0.14];
  g.beam([x, y - 0.2, z], [x, y + h * 0.9, z], 0.16 * s, [0.2, 0.16, 0.12], MAT.WOOD, 0.04 * s);
  for (let k = 0; k < 4; k++) if (!rng.chance(0.12)) { const t = k / 4, r = (1.35 - t * 0.95) * s; g.blob(x + rng.r(-0.15, 0.15), y + h * (0.24 + t * 0.7), z, r, h * 0.17, r, mulc(c, rng.r(0.8, 1.2)), MAT.FOLIAGE, 0, rng, 0); }
}

// Hanging vines along an edge from a to b, dropping up to `drop`.
export function vines(R, a, b, drop, density = 0.6) {
  const g = R.g, rng = R.rng;
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const n = Math.round(len * density);
  for (let k = 0; k < n; k++) {
    const t = rng.f();
    const x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t);
    const d = drop * rng.r(0.15, 1) * rng.f();
    const w = rng.r(0.3, 1.1);
    const dx = ((b[0] - a[0]) / (len || 1)) * w, dz = ((b[2] - a[2]) / (len || 1)) * w;
    const c = rng.chance(0.3) ? [rng.r(0.3, 0.36), rng.r(0.25, 0.29), 0.17] : [rng.r(0.15, 0.24), rng.r(0.24, 0.34), rng.r(0.1, 0.16)];
    panel(g, [x - dx, y - d, z - dz], [x + dx, y - d * rng.r(0.8, 1), z + dz], [x + dx, y, z + dz], [x - dx, y, z - dz], c, MAT.FOLIAGE);
  }
}

// A stack of dressed blocks waiting to be set.
export function blocks(R, x, y, z, n, spread = 4) {
  const g = R.g, rng = R.rng;
  for (let k = 0; k < n; k++) {
    const sx = rng.r(1.2, 2.8), sy = rng.r(0.8, 1.4), sz = rng.r(1.2, 2.2);
    const px = x + rng.r(-spread, spread), pz = z + rng.r(-spread, spread), py = y + (rng.chance(0.3) ? sy : 0);
    g.push();
    g.translate(px, py, pz);
    g.rotY(rng.r(0, 0.5));
    g.box(-sx / 2, 0, -sz / 2, sx / 2, sy, sz / 2, mulc(R.trim, rng.r(0.75, 1)), MAT.SMOOTH);
    if (py > y) { g.push(); g.rotY(rng.r(-0.3, 0.3)); g.box(-sx * 0.6, y - py, -sz * 0.55, sx * 0.6, -0.01, sz * 0.55, mulc(R.trim, rng.r(0.75, 1)), MAT.SMOOTH); g.pop(); }
    if (rng.chance(0.3)) g.chunk(sx * 0.7, 0.2, sz * 0.6, 0.8, 0.5, 0.6, R.trim, rng);
    g.pop();
  }
}

// Treadwheel crane, its rope still down. Now and then the load has gone, or the jib.
export function crane(R, x, y, z, s = 1, rot = 0) {
  const g = R.g, rng = R.rng, c = R.wood, h = 12 * s, down = rng.chance(0.25);
  g.push();
  g.translate(x, y, z);
  g.rotY(rot);
  for (const k of [-1, 1]) {
    g.beam([-4.2 * s, 0, k * 2.2 * s], [0, h, k * 0.3 * s], 0.22 * s, c);
    g.beam([4.2 * s, 0, k * 2.2 * s], [0, h, k * 0.3 * s], 0.22 * s, c);
    g.beam([-4.8 * s, 0.2 * s, k * 2.2 * s], [4.8 * s, 0.2 * s, k * 2.2 * s], 0.24 * s, c);
    for (const t of [0.3, 0.62]) g.beam([-4.2 * s * (1 - t) - 0.4 * s, h * t, k * lerp(2.2, 0.3, t) * s], [4.2 * s * (1 - t) + 0.4 * s, h * t, k * lerp(2.2, 0.3, t) * s], 0.13 * s, c);
  }
  g.beam([0, 0, 0], [0, h + 1.2 * s, 0], 0.3 * s, c);
  // the wheel: rims, spokes, treads, some of them out
  g.push();
  g.translate(0, 3.4 * s, 0);
  const wr = 2.8 * s, N = 14;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * 6.2832, b = ((k + 1) / N) * 6.2832;
    for (const q of [-0.8 * s, 0.8 * s]) {
      g.beam([Math.cos(a) * wr, Math.sin(a) * wr, q], [Math.cos(b) * wr, Math.sin(b) * wr, q], 0.12 * s, c);
      if (k % 2 === 0) g.beam([0, 0, q], [Math.cos(a) * wr, Math.sin(a) * wr, q], 0.08 * s, c);
    }
    if (rng.chance(0.7)) g.beam([Math.cos(a) * wr, Math.sin(a) * wr, -0.8 * s], [Math.cos(a) * wr, Math.sin(a) * wr, 0.8 * s], 0.1 * s, c);
  }
  g.pop();
  // the jib and its stays
  const tip = down ? [7 * s, h * 0.25, 1.5 * s] : [10 * s, h + 5.2 * s, 0];
  g.beam([-1.6 * s, h - 0.8 * s, 0], tip, 0.26 * s, c, MAT.WOOD, 0.16 * s);
  if (!down) { g.beam([0, h * 0.62, 0], [5 * s, h + 2.4 * s, 0], 0.15 * s, c); g.beam([0, h + 1.2 * s, 0], [9.4 * s, h + 4.9 * s, 0], 0.035 * s, [0.2, 0.17, 0.12], MAT.SMOOTH); }
  if (down) { g.pop(); return; }
  const T = tip;
  const rl = 9 * s * rng.r(0.5, 1.2);
  g.box(T[0] - 0.05, T[1] - rl, T[2] - 0.05, T[0] + 0.05, T[1], T[2] + 0.05, [0.2, 0.17, 0.12], MAT.SMOOTH);
  if (rng.chance(0.65)) { g.push(); g.translate(T[0], T[1] - rl, T[2]); g.rotZ(rng.r(-0.12, 0.12)); g.box(-0.9, -1, -0.7, 0.9, 0, 0.7, R.trim, MAT.SMOOTH); g.pop(); }
  g.pop();
}

// What the open air looks like, for rooms that can see it.
export function skyPalette(rng, hour, air) {
  const kinds = {
    noon: { zen: [0.2, 0.38, 0.66], hor: [0.78, 0.83, 0.86], sunCol: [1.0, 0.95, 0.8], cloud: [0.98, 0.97, 0.94], cloudSh: [0.62, 0.68, 0.76], el: [0.5, 0.9], key: [1.0, 0.94, 0.8] },
    gold: { zen: [0.3, 0.4, 0.58], hor: [0.95, 0.74, 0.46], sunCol: [1.0, 0.7, 0.35], cloud: [1.0, 0.86, 0.62], cloudSh: [0.6, 0.5, 0.52], el: [0.12, 0.3], key: [1.0, 0.72, 0.42] },
    rose: { zen: [0.3, 0.32, 0.52], hor: [0.93, 0.62, 0.55], sunCol: [1.0, 0.55, 0.4], cloud: [0.98, 0.76, 0.7], cloudSh: [0.5, 0.42, 0.55], el: [0.06, 0.2], key: [1.0, 0.62, 0.5] },
    pale: { zen: [0.62, 0.68, 0.72], hor: [0.88, 0.88, 0.84], sunCol: [0.9, 0.88, 0.8], cloud: [0.95, 0.95, 0.93], cloudSh: [0.68, 0.7, 0.72], el: [0.4, 0.8], key: [0.8, 0.8, 0.76] },
    dusk: { zen: [0.1, 0.13, 0.26], hor: [0.62, 0.42, 0.4], sunCol: [0.9, 0.4, 0.25], cloud: [0.6, 0.45, 0.48], cloudSh: [0.22, 0.2, 0.3], el: [0.02, 0.1], key: [0.7, 0.4, 0.34] },
    moon: { zen: [0.2, 0.32, 0.58], hor: [0.4, 0.52, 0.68], sunCol: [0.8, 0.88, 1.0], cloud: [0.62, 0.72, 0.86], cloudSh: [0.2, 0.26, 0.38], el: [0.4, 0.8], key: [0.9, 0.95, 1.0] },
  };
  const any = rng.pick(Object.keys(kinds)), name = hour === undefined ? any : hourSky(hour);
  const k = kinds[name];
  const el = rng.r(k.el[0], k.el[1]);
  const az = rng.r(-1.0, 1.0); // sun always somewhere on the open side
  const c = Math.cos(el);
  return {
    name,
    zen: k.zen, hor: k.hor, sunCol: k.sunCol, cloud: k.cloud, cloudSh: k.cloudSh, key: k.key,
    // under cloud the light comes from overhead, and so does what falls out of it
    sun: air && air !== 'clear' ? [0.3 * Math.cos(az), 0.94, 0.3 * Math.sin(az)] : [c * Math.cos(az), Math.sin(el), c * Math.sin(az)],
    cover: rng.r(0.38, 0.62),
    seaH: rng.r(900, 2600),
  };
}

// Wall on the tower's skin (facing -x into the room) pierced by tall windows.
export function skinWall(R, x, zA, zB, y0, y1, o = {}) {
  const g = R.g, rng = R.rng;
  const sky = (R.sky = R.sky || skyPalette(rng, R.climate.hour, R.climate.air));
  const len = zA - zB;
  // one window to each full bay between the ribs
  const ribs = o.at || evenly(zA, zB, o.gap || 30), n = ribs.length - 1, cell = ribs[0] - ribs[1];
  const mid = (k) => (ribs[k] + ribs[k + 1]) / 2;
  const ww = o.width || cell * rng.r(0.4, 0.56);
  const sill = y0 + (o.sill !== undefined ? o.sill : (y1 - y0) * rng.r(0.08, 0.2));
  let spring = y0 + (y1 - y0) * (o.spring || rng.r(0.5, 0.75));
  spring = Math.min(spring, y1 - ww / 2 - 6, o.under === undefined ? 1e9 : o.under - ww / 2 - 1.5);
  const depth = o.depth || 6;
  g.push();
  g.translate(x, 0, zA);
  g.rotY(-Math.PI / 2); // local +x runs along world +z, local +z faces into the room
  const ops = [];
  for (let k = 0; k < n; k++) {
    const c = mid(k) - zA;
    ops.push({ a: c - ww / 2, b: c + ww / 2, sill, spring, arch: true });
  }
  g.wall(-len, 0, y0, y1, ops, depth, o.col || R.stone, o.mat === undefined ? MAT.MASONRY : o.mat, o.bay || 0, null, R.trim);
  for (const p of ops) opening(R, p.a, p.b, sill, spring + ww / 2);
  // what is left of the stonework that held the glass
  for (const p of ops) {
    const cx = (p.a + p.b) / 2, hw = ww / 2, m = ww > 14 ? 4 : 3, w = ww / m, t = Math.max(0.35, ww * 0.014), zt = -depth * 0.55, ys = spring - w * 0.3;
    ringArch(g, cx, spring, hw, hw, Math.max(1.6, ww * 0.07), 0, 1.3, 23, R.trim);
    ringArch(g, cx, spring, hw * 0.93, hw * 0.93, hw * 0.07, zt, 1, 23, R.trim);
    for (const s of [-1, 1]) {
      g.lathe(cx + s * (hw + Math.max(1, ww * 0.04)), 0.7, [[Math.max(0.9, ww * 0.03), sill], [Math.max(0.6, ww * 0.02), sill + 1.4], [Math.max(0.6, ww * 0.02), spring - 2], [Math.max(1, ww * 0.034), spring]], 10, R.trim, MAT.SMOOTH);
    }
    moulding(g, p.a - 2.4, p.b + 2.4, sill - 1.4, 1.4, 1.6, R.trim);
    for (let k = 1; k < m; k++) {
      const x2 = cx - hw + k * w, q = rng.f(), top = q < 0.3 ? lerp(sill, ys, rng.r(0.1, 0.8)) : ys + w * 0.4;
      g.lathe(x2, zt + 0.5, [[t * 1.6, sill], [t * 1.5, sill + 1], [t, sill + 1.6], [t * 0.94, top]], 6, R.trim, MAT.SMOOTH);
    }
    for (let k = 0; k < m; k++) if (rng.chance(0.72)) ringArch(g, cx - hw + (k + 0.5) * w, ys, w * 0.44, w * 0.5, t * 1.8, zt, 1, 9, R.trim, rng.chance(0.3) ? (q) => q > 5 : null);
    if (rng.chance(0.75)) { for (const f of [0, Math.PI]) { g.push(); g.translate(cx, ys + w * 0.9 + hw * 0.36, 0); g.rotZ(f); ringArch(g, 0, 0, hw * 0.3, hw * 0.3, t * 1.8, zt, 1, 9, R.trim); g.pop(); } }
    // bars across, bent or gone
    for (let v = sill + 6; v < ys; v += 7) if (rng.chance(0.6)) g.beam([p.a, v, zt + 0.5], [lerp(p.a, p.b, rng.chance(0.6) ? 1 : rng.r(0.3, 0.8)), v + (rng.chance(0.3) ? rng.r(-2, 0) : 0), zt + 0.5], 0.12, IRON, MAT.SMOOTH);
  }
  g.pop();
  const kd = sky.sun;
  R.keyDir = [Math.max(0.25, kd[0]), Math.max(0.15, kd[1]), kd[2]];
  R.keyCol = mulc(sky.key, (o.key || 0.55) * 3.1);
  return { n, cell, ww, sill, spring };
}

// A colossus: a robed figure carved at the scale of the building. Time has
// usually had a hand, a staff or the head.
export function colossus(R, x, y, z, h, rot = 0, col = null) {
  const g = R.g, rng = R.rng, c = col || R.trim, s = h / 10, lost = rng.f();
  g.push();
  g.translate(x, y, z);
  g.rotY(rot);
  g.box(-2.7 * s, 0, -2.3 * s, 2.7 * s, 0.5 * s, 2.3 * s, R.stone, MAT.MASONRY, 0, { skip: 'ny' });
  g.box(-2.4 * s, 0.5 * s, -2 * s, 2.4 * s, 0.85 * s, 2 * s, R.trim, MAT.SMOOTH, 0, { skip: 'ny' });
  // the robe, in folds down to the plinth
  g.lathe(0, 0, [[1.95 * s, 0.85 * s], [1.7 * s, 1.2 * s], [1.35 * s, 3.4 * s], [1.12 * s, 5.2 * s], [1.2 * s, 5.9 * s]], 30, c, MAT.MASONRY, 0.8, 0.13);
  g.lathe(0, 0, [[1.18 * s, 5.2 * s], [1.26 * s, 5.3 * s], [1.26 * s, 5.5 * s], [1.16 * s, 5.6 * s]], 20, R.stone, MAT.SMOOTH);
  g.lathe(0, 0, [[1.14 * s, 5.55 * s], [1.42 * s, 6.6 * s], [1.5 * s, 7.4 * s], [1.05 * s, 7.95 * s], [0.5 * s, 8.15 * s], [0.42 * s, 8.4 * s]], 18, c, MAT.MASONRY, 0.8, 0.06);
  // cape over the shoulders
  g.lathe(0, 0, [[1.86 * s, 6.5 * s], [1.72 * s, 7.4 * s], [1.05 * s, 8.02 * s]], 22, R.stone, MAT.MASONRY, 0.8, 0.09);
  // arms: one folded across, one to the staff
  const arm = (p, q, a, b) => g.beam([p[0] * s, p[1] * s, p[2] * s], [q[0] * s, q[1] * s, q[2] * s], a * s, c, MAT.MASONRY, b * s, true);
  arm([-1.5, 7.2, 0], [-1.75, 5.7, 0.6], 0.36, 0.3); arm([-1.75, 5.8, 0.6], [-0.1, 5.9, 1.35], 0.3, 0.2);
  if (lost > 0.3) { arm([1.5, 7.2, 0], [2.05, 5.8, 0.5], 0.36, 0.28); arm([2.05, 5.9, 0.5], [2.35, 6.6, 1.25], 0.28, 0.17); g.beam([2.45 * s, 0.85 * s, 1.35 * s], [2.45 * s, (lost > 0.55 ? 9.6 : 7) * s, 1.35 * s], 0.09 * s, R.stone, MAT.SMOOTH, 0.08 * s, true); }
  else arm([1.5, 7.2, 0], [1.9, 6.4, 0.3], 0.36, 0.33);
  if (lost < 0.8) {
    // the hooded head, the face in its own shadow
    g.lathe(0, 0, [[0.4 * s, 8.3 * s], [0.62 * s, 8.6 * s], [0.74 * s, 9.1 * s], [0.62 * s, 9.6 * s], [0.3 * s, 9.92 * s], [0.02 * s, 10 * s]], 14, c, MAT.SMOOTH);
    g.push(); g.translate(0, 9 * s, 0.5 * s); g.rotX(Math.PI / 2 - 0.12);
    g.lathe(0, 0, [[0.52 * s, 0], [0.5 * s, 0.36 * s], [0.38 * s, 0.4 * s], [0.34 * s, 0.1 * s], [0.02 * s, 0.1 * s]], 12, c, MAT.SMOOTH);
    g.pop();
  }
  g.pop();
  if (lost >= 0.8) { const a = rot + 0.5; g.blob(x + Math.sin(a) * 3.8 * s, y + 0.6 * s, z + Math.cos(a) * 3.8 * s, 0.75 * s, 0.7 * s, 0.75 * s, c, MAT.SMOOTH, 0, rng, 1); }
}

// A ring for lamps on a long chain, cold; mostly hanging out of true.
export function chandelier(R, x, yTop, z, drop, r = 5) {
  const g = R.g, rng = R.rng, y = yTop - drop, tilt = rng.chance(0.6) ? rng.r(0.1, 0.55) : 0.02, n = 12;
  g.box(x - 0.1, y + r * 0.8, z - 0.1, x + 0.1, yTop, z + 0.1, IRON, MAT.SMOOTH, 0, { skip: 'py,ny' });
  g.push();
  g.translate(x, y + r * 0.8, z);
  g.rotY(rng.r(0, 6.28));
  g.rotZ(tilt);
  const P = (k, q, v) => [Math.cos((k / n) * 6.2832) * q, v, Math.sin((k / n) * 6.2832) * q];
  for (let k = 0; k < n; k++) {
    g.beam(P(k, r, -r * 0.8), P(k + 1, r, -r * 0.8), 0.2, IRON, MAT.SMOOTH);
    g.beam(P(k, r * 0.5, -r * 0.55), P(k + 1, r * 0.5, -r * 0.55), 0.14, IRON, MAT.SMOOTH);
    if (k % 3 === 0 && !(tilt > 0.1 && k === 3)) g.beam([0, 0, 0], P(k, r, -r * 0.8), 0.05, IRON, MAT.SMOOTH);
    if (rng.chance(0.75)) { const p = P(k, r, -r * 0.8); g.lathe(p[0], p[2], [[0.1, p[1] + 0.2], [0.38, p[1] + 0.5], [0.3, p[1] + 0.5], [0.05, p[1] + 0.35]], 6, IRON, MAT.SMOOTH); }
  }
  g.pop();
}

// What is left of a long banner hanging from (x,y,z), facing along the yaw.
export function banner(R, x, y, z, w, h, yaw = 0, col = null) {
  const g = R.g, rng = R.rng, c = mixc(col || rng.pick([[0.4, 0.16, 0.12], [0.46, 0.42, 0.34], [0.2, 0.24, 0.3], [0.44, 0.34, 0.16]]), [0.34, 0.31, 0.27], 0.35);
  g.push();
  g.translate(x, y, z);
  g.rotY(yaw);
  g.rotZ(rng.chance(0.4) ? rng.r(-0.3, 0.3) : 0);
  g.box(-w / 2 - 0.4, -0.25, -0.15, w / 2 + 0.4, 0.05, 0.15, IRON, MAT.SMOOTH);
  for (const s of [-1, 1]) g.beam([s * w * 0.4, -0.1, 0], [s * w * 0.4, -0.1, -3], 0.08, IRON, MAT.SMOOTH); // held off the wall on two irons
  const n = 5, full = h * rng.r(0.4, 1);
  for (let k = 0; k < n; k++) {
    if (rng.chance(0.12)) continue;
    const a = -w / 2 + (w * k) / n, b = a + w / n, la = full * rng.r(0.45, 1), lb = full * rng.r(0.45, 1), za = 0.25 * Math.sin(k * 2.1), zb = 0.25 * Math.sin((k + 1) * 2.1);
    panel(g, [a, -la, za * 2], [b, -lb, zb * 2], [b, -0.12, zb * 0.4], [a, -0.12, za * 0.4], k === 2 ? mulc(c, 0.65) : c);
  }
  g.pop();
}
