// Shared vocabulary for every room: palettes, moods, shells with portals,
// roads with stairs and piers, columns, lamps.
import { MAT } from '../geo.js';
import { clamp, lerp, mulc, mixc } from '../rng.js';

export const TH = 10; // each room keeps a 10 m portal throat at both ends
export const PORTAL = { hw: 6, spring: 12, top: 18, eye: 5 };
export const BAND = 1000; // how far behind the tower's skin the path may wander
export const WARM = [1.0, 0.6, 0.26];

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
    haze: { fog: [0.66, 0.61, 0.52], vis: 1500, s: [0.5, 0.47, 0.42], g: [0.2, 0.18, 0.15] },
    gold: { fog: [0.78, 0.6, 0.36], vis: 1300, s: [0.6, 0.48, 0.32], g: [0.22, 0.16, 0.1] },
    dusk: { fog: [0.2, 0.19, 0.22], vis: 1000, s: [0.17, 0.16, 0.17], g: [0.07, 0.06, 0.06] },
    blue: { fog: [0.4, 0.48, 0.56], vis: 1300, s: [0.32, 0.38, 0.46], g: [0.12, 0.12, 0.13] },
    green: { fog: [0.5, 0.58, 0.46], vis: 1200, s: [0.46, 0.52, 0.4], g: [0.16, 0.18, 0.12] },
    dark: { fog: [0.075, 0.065, 0.055], vis: 260, s: [0.11, 0.1, 0.09], g: [0.05, 0.045, 0.04] },
    rose: { fog: [0.7, 0.52, 0.46], vis: 1400, s: [0.52, 0.42, 0.4], g: [0.2, 0.14, 0.13] },
    pale: { fog: [0.8, 0.8, 0.76], vis: 1700, s: [0.6, 0.6, 0.58], g: [0.26, 0.25, 0.23] },
  }[kind];
  const f = [M.fog[0] * j(), M.fog[1] * j(), M.fog[2] * j()];
  R.fog = [f[0], f[1], f[2], 1 / (M.vis * rng.r(0.85, 1.2))];
  R.ambS = M.s.map((v) => v * j());
  R.ambG = M.g.map((v) => v * j());
  R.moodKind = kind;
}

// Pick a lateral shift for the exit that keeps the path inside the tower.
export function driftX(R, amount) {
  const rng = R.rng;
  const lo = -BAND + 200 - R.ex, hi = -140 - R.ex; // allowed local x for the exit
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
export function endWall(R, z, facing, x0, x1, y0, y1, px, py, bay, col, plain = false) {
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
  if (py > y0 + 0.01) g.wall(u0, u1, y0, py, [], 0, col, big, bay);
  g.wall(u0, u1, py, bt, [portalOpening(pu, py)], TH, col, MAT.MASONRY, 0, null, R.dark);
  if (y1 > bt + 0.01) g.wall(u0, u1, bt, y1, [], 0, col, big, bay);
  // surround
  const t = R.trim;
  g.box(pu - 9.5, py, 0, pu - 6.6, py + 21, 1.4, t, MAT.MASONRY);
  g.box(pu + 6.6, py, 0, pu + 9.5, py + 21, 1.4, t, MAT.MASONRY);
  g.box(pu - 11, py + 21, 0, pu + 11, py + 23.5, 2.2, t, MAT.MASONRY);
  g.box(pu - 10, py + 23.5, 0, pu + 10, py + 24.6, 1.2, t, MAT.SMOOTH);
  if (y1 > bt + 2 && x1 - x0 > 40) g.box(u0, bt - 0.8, 0, u1, bt + 1.2, 1.6, t, MAT.SMOOTH);
  // on a great wall the door gets a frontispiece and a round lit window: somewhere to be heading
  const life = y1 - py > 90 && x1 - x0 > 60 && facing > 0 && !plain ? R.rng.i(0, 4) : 0;
  if (life > 0 && life < 4) wallLife(R, pu, py, u0, u1, y1, life);
  else if (y1 - py > 90 && x1 - x0 > 60) {
    const wy = py + 50, wr = 9;
    g.box(pu - 15, py + 24.6, 0, pu - 12, wy + 16, 1.6, t, MAT.MASONRY);
    g.box(pu + 12, py + 24.6, 0, pu + 15, wy + 16, 1.6, t, MAT.MASONRY);
    g.arch(pu - 15, pu + 15, wy + 16, 15, wy + 36, 0, 2, t, MAT.MASONRY, 0, 14);
    g.push();
    g.translate(pu, wy, 0);
    g.rotX(Math.PI / 2);
    g.cyl(0, -1.2, 0, wr + 2, wr + 2, 1.2, 20, t, MAT.MASONRY);
    g.cyl(0, -1.5, 0, wr, wr, 1.5, 20, WARM, MAT.EMISSIVE, 1.7);
    g.pop();
    for (let k = 0; k < 4; k++) {
      g.push();
      g.translate(pu, wy, 1.5);
      g.rotZ((k * Math.PI) / 4);
      g.box(-wr, -0.35, 0, wr, 0.35, 0.35, t, MAT.SMOOTH);
      g.pop();
    }
    const wp = g.pt(pu, wy, 3), wl = g.pt(pu, wy - 6, 26);
    R.glow(wp[0], wp[1], wp[2], 30, mulc(WARM, 0.35));
    R.light(wl[0], wl[1], wl[2], mulc(WARM, 1.1), 90, 900);
  }
  // lamps flanking the door
  for (const s of [-1, 1]) {
    const p = g.pt(pu + s * 8, py + 9, 2.2);
    g.box(pu + s * 8 - 0.35, py + 8.6, 1.5, pu + s * 8 + 0.35, py + 9.5, 2.3, WARM, MAT.EMISSIVE, 2.2);
    R.glow(p[0], p[1], p[2], 5, mulc(WARM, 0.8));
  }
  const lp = g.pt(pu, py + 10, 7);
  R.light(lp[0], lp[1], lp[2], mulc(WARM, 0.9), 34);
  g.pop();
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
  let trees = 0;
  for (let k = 0; k < n; k++) {
    const y = py + 27 + k * lv, sh = k * rng.r(3, 9);
    const a = pu - W + sh + rng.r(0, 10), b = pu + W - sh - rng.r(0, 10);
    if (b - a < 30) break;
    // the terrace and its corbels
    g.box(a, y - 1.5, 0, b, y, dp, R.pave, MAT.MASONRY, 0.5);
    g.box(a, y, dp - 0.6, b, y + 1.1, dp, t, MAT.MASONRY);
    for (let x = a + 3; x < b - 2; x += 9) {
      g.box(x - 0.9, y - 5.5, 0, x + 0.9, y - 1.5, dp * 0.45, t, MAT.MASONRY);
      g.box(x - 0.9, y - 3.2, dp * 0.45, x + 0.9, y - 1.5, dp * 0.85, t, MAT.MASONRY);
    }
    // a stair up to the next terrace, doubling back from one level to the next
    if (k < n - 1) {
      const dir = k % 2 ? -1 : 1, run = lv * 1.5, xs = dir > 0 ? a + rng.r(6, 14) : b - rng.r(6, 14), steps = Math.round(lv);
      for (let i = 0; i < steps; i++) {
        const xa = xs + dir * (run * i) / steps, xb = xs + dir * (run * (i + 1)) / steps;
        g.box(Math.min(xa, xb), y + (lv * i) / steps - 1.6, 0.1, Math.max(xa, xb), y + (lv * (i + 1)) / steps - 1.5, 3, R.pave, MAT.SMOOTH, 0, { skip: 'nz' });
      }
      const pa = g.pt(xs, y + 0.03, 1.6), pb = g.pt(xs + dir * run, y + lv - 1.45, 1.6);
      if (kind !== 3 && !R.dead && rng.chance(0.7)) R.walk(pa, pb);
    }
    for (let x = a + 6; x < b - 6;) {
      const w = rng.r(5, 9);
      if (Math.abs(x + w / 2 - pu) < 14 && k === 0) { x += w + 2; continue; }
      if (kind === 1) {
        if (rng.chance(0.82)) house(R, x + w / 2, y, dp * 0.5 + 1.4, w, dp - 4.5, rng.r(4, lv * 0.62), 0);
        if (rng.chance(0.25)) {
          const lp = g.pt(x + w + 1, y + 3, dp - 1.5);
          g.box(x + w + 0.7, y + 2.6, dp - 1.9, x + w + 1.3, y + 3.4, dp - 1.3, WARM, MAT.EMISSIVE, 2.2);
          R.glow(lp[0], lp[1], lp[2], 3.5, mulc(WARM, 0.7));
        }
      } else if (kind === 2) {
        g.box(x, y, 3.4, x + w, y + 0.7, dp - 0.8, t, MAT.MASONRY);
        if (trees < 16 && rng.chance(0.55)) { trees++; if (rng.chance(0.5)) tree(R, x + w / 2, y + 0.7, dp * 0.6, rng.r(0.6, 0.9)); else cypress(R, x + w / 2, y + 0.7, dp * 0.6, rng.r(0.5, 0.8)); }
        else g.blob(x + w / 2, y + 1.6, dp * 0.6, w * 0.4, 1.4, 1.8, [0.24, 0.44, 0.2], MAT.FOLIAGE, 0, rng, 1);
      } else {
        const q = rng.f();
        if (q < 0.4) scaffold(R, x + w / 2, y, dp * 0.55, w - 1, dp - 4.5, rng.r(6, lv - 3));
        else if (q < 0.7) blocks(R, x + w / 2, y, dp * 0.55, rng.i(2, 5));
        else if (q < 0.85) crane(R, x + w / 2, y, dp - 2.2, rng.r(0.6, 0.9), rng.r(-0.6, 0.6));
      }
      x += w + rng.r(1.5, 7);
    }
    if (kind === 2) vines(R, [a, y - 1.5, dp + 0.05], [b, y - 1.5, dp + 0.05], lv * 0.7, 0.35);
    if (kind !== 3 && !R.dead) R.crowd(g.pt(a + 4, y + 0.03, dp - 2), g.pt(b - 4, y + 0.03, dp - 2), rng.i(2, 6), 0.8);
    const lp = g.pt(pu + rng.r(-W, W) * 0.5, y + 6, dp + 14);
    R.light(lp[0], lp[1], lp[2], mulc(WARM, kind === 3 ? 0.5 : 1.0), 60, 500);
  }
  const wp = g.pt(pu, py + 40, 4);
  R.glow(wp[0], wp[1], wp[2], 26, mulc(WARM, 0.25));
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
  if (!o.noLeft) g.quad([x0, y0, za], [x0, y0, zb], [x0, y1, zb], [x0, y1, za], wc, sm, bay);
  if (!o.noRight) g.quad([x1, y0, zb], [x1, y0, za], [x1, y1, za], [x1, y1, zb], wc, sm, bay);
  if (o.floor !== false) g.quad([x0, y0, za], [x1, y0, za], [x1, y0, zb], [x0, y0, zb], o.floorCol || R.pave, o.floorMat || MAT.MASONRY, 0);
  if (o.ceil !== false) g.quad([x0, y1, zb], [x1, y1, zb], [x1, y1, za], [x0, y1, za], o.ceilCol || R.dark, MAT.MASONRY, 0);
  // wall piers and transverse ribs give the box some bones
  if (o.ribs) {
    const gap = o.ribs.gap || 80, n = Math.max(1, Math.round((za - zb) / gap)), sp = (za - zb) / n;
    const d = o.ribs.depth || Math.min(14, (x1 - x0) * 0.035), w = sp * 0.16;
    for (let k = 0; k <= n; k++) {
      const z = za - k * sp;
      if (!o.noLeft) {
        g.box(x0, y0, z - w / 2, x0 + d, y1, z + w / 2, wc, MAT.MASONRY, 0, { skip: 'nx,ny,py' });
        g.box(x0, y0, z - w * 0.7, x0 + d * 1.3, y0 + Math.min(12, (y1 - y0) * 0.06), z + w * 0.7, R.trim, MAT.MASONRY, 0, { skip: 'nx,ny' });
      }
      if (!o.noRight) {
        g.box(x1 - d, y0, z - w / 2, x1, y1, z + w / 2, wc, MAT.MASONRY, 0, { skip: 'px,ny,py' });
        g.box(x1 - d * 1.3, y0, z - w * 0.7, x1, y0 + Math.min(12, (y1 - y0) * 0.06), z + w * 0.7, R.trim, MAT.MASONRY, 0, { skip: 'px,ny' });
      }
      if (o.ribs.arch && o.ceil !== false) {
        const rise = Math.min((x1 - x0) * 0.2, (y1 - y0) * 0.3);
        g.arch(x0, x1, y1 - rise - 2, rise, y1, z - w / 2, z + w / 2, wc, MAT.MASONRY, 0, 18);
      }
    }
  }
  endWall(R, za, -1, x0, x1, y0, y1, 0, 0, bay, wc, o.plain);
  endWall(R, zb, 1, x0, x1, y0, y1, R.exit[0], R.exit[1], bay, wc, o.plain);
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

export function lamp(R, x, y, z, h = 3.4, power = 1, col = WARM) {
  const g = R.g;
  g.box(x - 0.14, y, z - 0.14, x + 0.14, y + h, z + 0.14, [0.12, 0.1, 0.08], MAT.SMOOTH);
  g.box(x - 0.3, y + h, z - 0.3, x + 0.3, y + h + 0.6, z + 0.3, col, MAT.EMISSIVE, 2.4);
  const p = g.pt(x, y + h + 0.3, z);
  R.glow(p[0], p[1], p[2], 4.5 * power, mulc(col, 0.75));
  return p;
}

// A deck with parapets, stairs wherever it climbs, piers down to floorY.
// pts: floor points [x,y,z,{yaw,pitch,speed,eye}] in room space.
export function road(R, pts, o = {}) {
  const g = R.g, rng = R.rng;
  const w = o.width || 9, hw = w / 2, thick = o.thick || 1.6;
  const col = o.col || R.pave, pcol = o.parapetCol || R.stone;
  const eye = o.eye || PORTAL.eye;
  const lampGap = o.lamps === undefined ? 46 : o.lamps;
  const people = o.people === undefined ? 2.5 : o.people;
  let lampSide = 1, lampAcc = lampGap * 0.5;
  let bays = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const A = pts[k], B = pts[k + 1];
    const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2];
    const hl = Math.hypot(dx, dz);
    if (hl < 0.01) continue;
    const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, hl), len = Math.hypot(hl, dy);
    const flat = Math.abs(dy) < 0.035 * hl + 0.05;
    g.push();
    g.translate(A[0], A[1], A[2]);
    g.rotY(yaw);
    if (!o.bare) {
      const padR = hw * 1.3;
      const i0 = k > 0 ? padR : 0, i1 = k < pts.length - 2 ? padR : 0;
      if (flat) {
        g.push();
        g.rotX(pitch);
        g.box(-hw, -thick, -len, hw, 0, 0, col, MAT.MASONRY, 0.5);
        if (o.parapet !== false && len - i0 - i1 > 1) {
          g.box(-hw - 0.7, -thick, -len + i1, -hw, 1.15, -i0, pcol, MAT.MASONRY, 0.4);
          g.box(hw, -thick, -len + i1, hw + 0.7, 1.15, -i0, pcol, MAT.MASONRY, 0.4);
        }
        g.pop();
      } else {
        const n = Math.max(2, Math.round(Math.abs(dy) / (o.rise || 0.45)));
        const run = hl / n;
        for (let i = 0; i < n; i++) {
          const top = dy > 0 ? (dy * (i + 1)) / n : (dy * i) / n;
          g.box(-hw, top - 2.4, -(i + 1) * run, hw, top, -i * run, col, MAT.SMOOTH, 0, { skip: 'px,nx' });
        }
        g.push();
        g.rotX(pitch);
        g.box(-hw - 0.7, -3.2, -len + i1, -hw, 1.5, -i0, pcol, MAT.MASONRY);
        g.box(hw, -3.2, -len + i1, hw + 0.7, 1.5, -i0, pcol, MAT.MASONRY);
        g.pop();
      }
      // lamps
      if (lampGap > 0) {
        while (lampAcc < hl) {
          const t = lampAcc / hl;
          if (lampAcc > hw * 1.6 && lampAcc < hl - hw * 1.6) {
            const p = lamp(R, lampSide * (hw - 0.5), dy * t + (flat ? 0 : 0.3), -lampAcc, 3.6);
            R.light(p[0], p[1], p[2], mulc(WARM, 0.9), 26);
            lampSide = -lampSide;
          }
          lampAcc += lampGap * rng.r(0.85, 1.15);
        }
        lampAcc -= hl;
      }
    }
    // walkers
    const np = Math.round((hl / 100) * people * rng.r(0.5, 1.5));
    for (let i = 0; i < np; i++) {
      const t0 = rng.f(), t1 = clamp(t0 + rng.sign() * rng.r(0.08, 0.5), 0, 1);
      const s = rng.r(-hw + 0.8, hw - 0.8);
      const a = g.pt(s, dy * t0 + 0.02, -hl * t0), b = g.pt(s, dy * t1 + 0.02, -hl * t1);
      if (Math.abs(t1 - t0) * hl > 3) R.walk(a, b);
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
        const x = i * sp, yT = (dy * i) / n - thick;
        const bot = o.floorY - A[1];
        if (yT - bot < 1) continue;
        if (k > 0 && i === 0) continue;
        g.box(x - pw, bot, -pd, x + pw, yT, pd, R.stone, MAT.MASONRY);
        g.box(x - pw * 1.5, bot, -pd * 1.15, x + pw * 1.5, bot + Math.min(6, (yT - bot) * 0.2), pd * 1.15, R.stone, MAT.MASONRY);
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
            const kind = R.dead ? 1 : rng.f() < 0.4 ? 0 : rng.f() < 0.55 ? 1 : 2;
            const zo = sd * (hw + 0.7 + 8);
            if (kind === 0) {
              g.box(x - 5, yR, zo - 3.4, x + 5, yR + 0.8, zo + 3.4, R.trim, MAT.MASONRY);
              if (rng.chance(0.6)) tree(R, x + rng.r(-1.5, 1.5), yR + 0.8, zo, rng.r(0.7, 0.9));
              else { cypress(R, x - 2.6, yR + 0.8, zo, 0.8); cypress(R, x + 2.6, yR + 0.8, zo + sd, 0.65); }
              for (let v = 0; v < 5; v++) g.box(x - 5 + v * 2.2, yR - 1.4 - rng.r(2, 7), z1 - 0.05, x - 4.2 + v * 2.2, yR - 1.4, z1 + 0.05, [0.22, 0.4, 0.2], MAT.FOLIAGE);
            } else if (kind === 1) {
              blocks(R, x - 2, yR, zo - sd * 2, rng.i(3, 7));
              if (rng.chance(0.55)) scaffold(R, x + 2.5, yR, zo + sd * 1.5, 4.5, 4.5, rng.r(7, 13));
              else crane(R, x + 2.5, yR, zo + sd * 1.5, rng.r(0.6, 0.8), rng.r(0, 6.28));
            } else {
              house(R, x + rng.r(-1, 1), yR, zo + sd * 0.5, rng.r(5, 7), rng.r(5, 6.5), rng.r(4.5, 8), sd > 0 ? Math.PI : 0);
              const lp = g.pt(x + 4.5, yR + 3, sd * (hw + 2.2));
              R.glow(lp[0], lp[1], lp[2], 3, mulc(WARM, 0.7));
              R.light(lp[0], lp[1], lp[2], mulc(WARM, 1.2), 18);
            }
            if (!R.dead) R.crowd(g.pt(x - 4, yR + 0.03, sd * (hw + 2.4)), g.pt(x + 4, yR + 0.03, sd * (hw + 2.4)), rng.i(1, 3), 1.2);
          }
        }
        if (flat && i < n) {
          const r = sp / 2 - pw;
          const rise = Math.min(r, (yT - bot) * 0.6);
          // on a gentle ramp each arch sits under the lower end of its own span
          const top = Math.min((dy * i) / n, (dy * (i + 1)) / n) - thick;
          g.arch(x + pw, x + sp - pw, top - rise - 0.8, rise, top, -pd, pd, R.stone, MAT.MASONRY, 0, 10);
        }
      }
      g.pop();
    }
    // landing pad at each corner
    const Z = k > 0 ? pts[k - 1] : null;
    const turned = Z && Math.abs(Math.atan2(-(A[0] - Z[0]), -(A[2] - Z[2])) - yaw) > 0.05;
    if (turned && !o.bare) {
      g.cyl(A[0], A[1] - thick - 0.2, A[2], hw * 1.45, hw * 1.45, A[1] + 0.02, 8, col, MAT.MASONRY, 0.5);
    }
  }
  for (const p of pts) {
    const a = p[3] || {};
    R.way(p[0], p[1] + (a.eye || eye), p[2], { speed: a.speed || o.speed, yaw: a.yaw, pitch: a.pitch, step: o.step, wander: a.wander });
  }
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

// Colossal column with base and capital. style 0 round, 1 square, 2 clustered.
export function column(R, x, y0, z, r, h, style = 0, col = null) {
  const g = R.g;
  const c = col || R.stone, t = R.trim;
  const bh = Math.min(r * 1.2, h * 0.08), ch = Math.min(r * 1.6, h * 0.1);
  g.box(x - r * 1.45, y0, z - r * 1.45, x + r * 1.45, y0 + bh * 0.5, z + r * 1.45, t, MAT.MASONRY);
  g.box(x - r * 1.2, y0 + bh * 0.5, z - r * 1.2, x + r * 1.2, y0 + bh, z + r * 1.2, t, MAT.MASONRY);
  const s0 = y0 + bh, s1 = y0 + h - ch;
  if (style === 1) {
    g.box(x - r, s0, z - r, x + r, s1, z + r, c, MAT.MASONRY);
    for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      g.box(x + sx * r - 0.3 * r * Math.abs(sz) - (sx ? 0.12 * r : 0), s0, z + sz * r - 0.3 * r * Math.abs(sx) - (sz ? 0.12 * r : 0),
        x + sx * r + 0.3 * r * Math.abs(sz) + (sx ? 0.12 * r : 0), s1, z + sz * r + 0.3 * r * Math.abs(sx) + (sz ? 0.12 * r : 0), t, MAT.MASONRY);
    }
  } else if (style === 2) {
    g.cyl(x, s0, z, r * 0.8, r * 0.76, s1, 10, c, MAT.MASONRY, 0, { caps: false });
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      g.cyl(x + Math.cos(a) * r * 0.8, s0, z + Math.sin(a) * r * 0.8, r * 0.3, r * 0.3, s1, 8, t, MAT.MASONRY, 0, { caps: false });
    }
  } else {
    g.cyl(x, s0, z, r, r * 0.88, s1, 16, c, MAT.MASONRY, 0, { caps: false });
    const bands = Math.floor((s1 - s0) / 40);
    for (let k = 1; k <= bands; k++) {
      const yy = lerp(s0, s1, k / (bands + 1));
      g.cyl(x, yy - 0.7, z, r * 1.04, r * 1.04, yy + 0.7, 16, t, MAT.SMOOTH, 0, { caps: true });
    }
  }
  g.box(x - r * 1.1, s1, z - r * 1.1, x + r * 1.1, s1 + ch * 0.4, z + r * 1.1, t, MAT.MASONRY);
  g.box(x - r * 1.5, s1 + ch * 0.4, z - r * 1.5, x + r * 1.5, y0 + h, z + r * 1.5, t, MAT.MASONRY);
}

// Small house with a roof and lit windows.
export function house(R, x, y, z, w, d, h, rot = 0, col = null) {
  const g = R.g, rng = R.rng;
  const c = col || mixc(R.stone, [0.78, 0.72, 0.6], rng.r(0.2, 0.7));
  g.push();
  g.translate(x, y, z);
  if (rot) g.rotY(rot);
  g.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, c, MAT.BUILDING, rng.r(0, 100), { skip: 'ny' });
  const kind = rng.f();
  const rc = mixc([0.42, 0.22, 0.15], [0.3, 0.3, 0.33], rng.f());
  if (kind < 0.6) g.roof(-w / 2 - 0.3, -d / 2 - 0.3, w / 2 + 0.3, d / 2 + 0.3, h, Math.min(w, d) * rng.r(0.35, 0.6), rc, w > d);
  else if (kind < 0.8) {
    g.box(-w / 2 - 0.2, h, -d / 2 - 0.2, w / 2 + 0.2, h + 0.5, d / 2 + 0.2, mulc(c, 0.85), MAT.SMOOTH);
    if (rng.chance(0.5)) g.box(-w / 4, h + 0.5, -d / 4, w / 4, h + rng.r(2, 4), d / 4, c, MAT.BUILDING, rng.r(0, 100));
  } else {
    g.cyl(0, h, 0, Math.min(w, d) * 0.5, 0.01, h + Math.min(w, d) * rng.r(0.5, 1.1), 8, rc, MAT.ROOF, 0, { caps: false });
  }
  if (rng.chance(0.3)) g.box(w * 0.2, h, d * 0.1, w * 0.2 + 0.6, h + rng.r(1.5, 3.5), d * 0.1 + 0.6, mulc(c, 0.7), MAT.SMOOTH);
  g.pop();
}

// Two-sided thin panel (banners, cloth, vines).
export function panel(g, p0, p1, p2, p3, col, mat = MAT.SMOOTH, aux = 0) {
  g.quad(p0, p1, p2, p3, col, mat, aux);
  g.quad(p1, p0, p3, p2, col, mat, aux);
}

// Tree: trunk plus lumpy crowns.
export function tree(R, x, y, z, s = 1, green = null) {
  const g = R.g, rng = R.rng;
  const gc = green || [rng.r(0.2, 0.34), rng.r(0.4, 0.52), rng.r(0.14, 0.24)];
  const th = rng.r(4, 8) * s;
  g.cyl(x, y, z, 0.5 * s, 0.3 * s, y + th, 6, [0.28, 0.2, 0.13], MAT.WOOD, 0, { caps: false });
  const n = rng.i(2, 4);
  for (let k = 0; k < n; k++) {
    const r = rng.r(2.4, 4.2) * s;
    g.blob(x + rng.r(-2, 2) * s, y + th + rng.r(-0.5, 2.5) * s, z + rng.r(-2, 2) * s, r, r * rng.r(0.7, 0.95), r, gc, MAT.FOLIAGE, 0, rng, 1);
  }
}

// Tall slim cypress-like tree.
export function cypress(R, x, y, z, s = 1) {
  const g = R.g, rng = R.rng;
  const h = rng.r(9, 16) * s;
  g.cyl(x, y, z, 0.3 * s, 0.25 * s, y + 2 * s, 5, [0.25, 0.18, 0.12], MAT.WOOD, 0, { caps: false });
  g.cyl(x, y + 1.5 * s, z, 1.7 * s, 0.05, y + h, 7, [0.14, 0.3, 0.17], MAT.FOLIAGE, 0, { caps: false });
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
    const c = [rng.r(0.16, 0.3), rng.r(0.36, 0.5), rng.r(0.12, 0.22)];
    panel(g, [x - dx, y - d, z - dz], [x + dx, y - d * rng.r(0.8, 1), z + dz], [x + dx, y, z + dz], [x - dx, y, z - dz], c, MAT.FOLIAGE);
  }
}

// Wooden scaffold tower.
export function scaffold(R, x, y, z, w, d, h, bays = null) {
  const g = R.g, rng = R.rng;
  const c = R.wood, t = 0.22;
  const lv = Math.max(1, Math.round(h / 4.5));
  const lh = h / lv;
  const nx = Math.max(1, Math.round(w / 5)), nz = Math.max(1, Math.round(d / 5));
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      if (i > 0 && i < nx && j > 0 && j < nz) continue;
      const px = x - w / 2 + (w * i) / nx, pz = z - d / 2 + (d * j) / nz;
      g.box(px - t, y, pz - t, px + t, y + h + rng.r(0, 1.5), pz + t, c, MAT.WOOD);
    }
  for (let l = 1; l <= lv; l++) {
    const yy = y + l * lh;
    g.box(x - w / 2 - 0.4, yy - 0.12, z - d / 2 - 0.4, x + w / 2 + 0.4, yy, z - d / 2 + 0.2, c, MAT.WOOD);
    g.box(x - w / 2 - 0.4, yy - 0.12, z + d / 2 - 0.2, x + w / 2 + 0.4, yy, z + d / 2 + 0.4, c, MAT.WOOD);
    g.box(x - w / 2 - 0.4, yy - 0.12, z - d / 2, x - w / 2 + 0.2, yy, z + d / 2, c, MAT.WOOD);
    g.box(x + w / 2 - 0.2, yy - 0.12, z - d / 2, x + w / 2 + 0.4, yy, z + d / 2, c, MAT.WOOD);
    if (rng.chance(0.75)) {
      const side = rng.pick([-1, 1]);
      g.box(x - w / 2, yy, z + side * (d / 2) - 0.7, x + w / 2, yy + 0.1, z + side * (d / 2) + 0.7, mulc(c, 1.2), MAT.WOOD);
    }
  }
  void bays;
}

// A stack of dressed blocks waiting to be set.
export function blocks(R, x, y, z, n) {
  const g = R.g, rng = R.rng;
  for (let k = 0; k < n; k++) {
    const sx = rng.r(1.2, 2.8), sy = rng.r(0.8, 1.4), sz = rng.r(1.2, 2.2);
    const px = x + rng.r(-4, 4), pz = z + rng.r(-4, 4), py = y + (rng.chance(0.3) ? sy : 0);
    g.push();
    g.translate(px, py, pz);
    g.rotY(rng.r(0, 0.5));
    g.box(-sx / 2, 0, -sz / 2, sx / 2, sy, sz / 2, mulc(R.trim, rng.r(0.8, 1.05)), MAT.SMOOTH);
    g.pop();
  }
}

// Treadwheel crane.
export function crane(R, x, y, z, s = 1, rot = 0) {
  const g = R.g, c = R.wood;
  g.push();
  g.translate(x, y, z);
  g.rotY(rot);
  const h = 14 * s;
  g.box(-0.35 * s, 0, -0.35 * s, 0.35 * s, h, 0.35 * s, c, MAT.WOOD);
  g.box(-3 * s, 0, -0.25 * s, 3 * s, 0.4 * s, 0.25 * s, c, MAT.WOOD);
  g.box(-0.25 * s, 0, -3 * s, 0.25 * s, 0.4 * s, 3 * s, c, MAT.WOOD);
  // wheel
  g.push();
  g.translate(-2.6 * s, 3.2 * s, 0);
  g.rotZ(Math.PI / 2);
  g.cyl(0, -0.8 * s, 0, 2.8 * s, 2.8 * s, 0.8 * s, 14, mulc(c, 1.15), MAT.WOOD, 0);
  g.pop();
  // jib
  g.push();
  g.translate(0, h, 0);
  g.rotZ(-0.5);
  g.box(-1.5 * s, -0.25 * s, -0.25 * s, 11 * s, 0.25 * s, 0.25 * s, c, MAT.WOOD);
  const tip = g.pt(11 * s, 0, 0);
  g.pop();
  g.pop();
  // rope and block, hanging true
  const rl = 9 * s;
  g.box(tip[0] - 0.05, tip[1] - rl, tip[2] - 0.05, tip[0] + 0.05, tip[1], tip[2] + 0.05, [0.2, 0.17, 0.12], MAT.SMOOTH);
  g.box(tip[0] - 0.9, tip[1] - rl - 1, tip[2] - 0.7, tip[0] + 0.9, tip[1] - rl, tip[2] + 0.7, R.trim, MAT.SMOOTH);
}

// What the open air looks like, for rooms that can see it.
export function skyPalette(rng) {
  const kinds = {
    noon: { zen: [0.2, 0.38, 0.66], hor: [0.78, 0.83, 0.86], sunCol: [1.0, 0.95, 0.8], cloud: [0.98, 0.97, 0.94], cloudSh: [0.62, 0.68, 0.76], el: [0.5, 0.9], key: [1.0, 0.94, 0.8] },
    gold: { zen: [0.3, 0.4, 0.58], hor: [0.95, 0.74, 0.46], sunCol: [1.0, 0.7, 0.35], cloud: [1.0, 0.86, 0.62], cloudSh: [0.6, 0.5, 0.52], el: [0.12, 0.3], key: [1.0, 0.72, 0.42] },
    rose: { zen: [0.3, 0.32, 0.52], hor: [0.93, 0.62, 0.55], sunCol: [1.0, 0.55, 0.4], cloud: [0.98, 0.76, 0.7], cloudSh: [0.5, 0.42, 0.55], el: [0.06, 0.2], key: [1.0, 0.62, 0.5] },
    pale: { zen: [0.62, 0.68, 0.72], hor: [0.88, 0.88, 0.84], sunCol: [0.9, 0.88, 0.8], cloud: [0.95, 0.95, 0.93], cloudSh: [0.68, 0.7, 0.72], el: [0.4, 0.8], key: [0.8, 0.8, 0.76] },
    dusk: { zen: [0.1, 0.13, 0.26], hor: [0.62, 0.42, 0.4], sunCol: [0.9, 0.4, 0.25], cloud: [0.6, 0.45, 0.48], cloudSh: [0.22, 0.2, 0.3], el: [0.02, 0.1], key: [0.7, 0.4, 0.34] },
  };
  const name = rng.pick(Object.keys(kinds));
  const k = kinds[name];
  const el = rng.r(k.el[0], k.el[1]);
  const az = rng.r(-1.0, 1.0); // sun always somewhere on the open side
  const c = Math.cos(el);
  return {
    name,
    zen: k.zen, hor: k.hor, sunCol: k.sunCol, cloud: k.cloud, cloudSh: k.cloudSh, key: k.key,
    sun: [c * Math.cos(az), Math.sin(el), c * Math.sin(az)],
    cover: rng.r(0.38, 0.62),
    seaH: rng.r(900, 2600),
  };
}

// Wall on the tower's skin (facing -x into the room) pierced by tall windows.
export function skinWall(R, x, zA, zB, y0, y1, o = {}) {
  const g = R.g, rng = R.rng;
  const sky = (R.sky = R.sky || skyPalette(rng));
  const len = zA - zB;
  const n = o.count || Math.max(1, Math.round(len / (o.gap || 90)));
  const cell = len / n;
  const ww = o.width || cell * rng.r(0.35, 0.55);
  const sill = y0 + (o.sill !== undefined ? o.sill : (y1 - y0) * rng.r(0.08, 0.2));
  let spring = y0 + (y1 - y0) * (o.spring || rng.r(0.5, 0.75));
  spring = Math.min(spring, y1 - ww / 2 - 6);
  const depth = o.depth || 14;
  g.push();
  g.translate(x, 0, zA);
  g.rotY(-Math.PI / 2); // local +x runs along world +z, local +z faces into the room
  const ops = [];
  for (let k = 0; k < n; k++) {
    const c = -(k + 0.5) * cell;
    ops.push({ a: c - ww / 2, b: c + ww / 2, sill, spring, arch: true });
  }
  g.wall(-len, 0, y0, y1, ops, depth, o.col || R.stone, o.mat === undefined ? MAT.MASONRY : o.mat, o.bay || 0, null, R.trim);
  g.pop();
  const kd = sky.sun;
  R.keyDir = [Math.max(0.25, kd[0]), Math.max(0.15, kd[1]), kd[2]];
  R.keyCol = mulc(sky.key, o.key || 0.55);
  // slanting shafts of daylight
  const d = [-Math.max(0.35, kd[0]), -Math.max(0.2, kd[1]), -kd[2] * 0.6];
  for (let k = 0; k < n; k++) {
    const zc = zA - (k + 0.5) * cell;
    R.beam([x - 2, (sill + spring + ww / 2) / 2, zc], d, ww * 0.45, ww * 0.8, Math.min(500, (y1 - y0) * 1.6), sky.key, o.beam || 0.22);
  }
  return { n, cell, ww, sill, spring };
}

// A colossus: a robed figure carved at the scale of the building.
export function colossus(R, x, y, z, h, rot = 0, col = null) {
  const g = R.g, c = col || R.trim, s = h / 10;
  g.push();
  g.translate(x, y, z);
  g.rotY(rot);
  g.box(-2.6 * s, 0, -2.2 * s, 2.6 * s, 0.8 * s, 2.2 * s, R.stone, MAT.MASONRY);
  g.cyl(0, 0.8 * s, 0, 1.9 * s, 1.25 * s, 6.3 * s, 8, c, MAT.MASONRY, 0, { caps: false });
  g.box(-1.9 * s, 6.3 * s, -0.9 * s, 1.9 * s, 8.0 * s, 0.9 * s, c, MAT.MASONRY);
  g.box(-2.3 * s, 4.2 * s, -0.6 * s, -1.7 * s, 7.8 * s, 0.6 * s, c, MAT.MASONRY);
  g.box(1.7 * s, 4.2 * s, -0.6 * s, 2.3 * s, 7.8 * s, 0.6 * s, c, MAT.MASONRY);
  g.box(-0.45 * s, 8.0 * s, -0.4 * s, 0.45 * s, 8.5 * s, 0.4 * s, c, MAT.SMOOTH);
  g.box(-0.75 * s, 8.5 * s, -0.75 * s, 0.75 * s, 10 * s, 0.75 * s, c, MAT.SMOOTH);
  g.box(-0.9 * s, 9.5 * s, -0.9 * s, 0.9 * s, 9.75 * s, 0.9 * s, R.stone, MAT.SMOOTH);
  // a staff or a lamp held out
  g.box(2.5 * s, 0.8 * s, 0.5 * s, 2.75 * s, 9.2 * s, 0.75 * s, R.stone, MAT.SMOOTH);
  const p = g.pt(2.62 * s, 9.6 * s, 0.62 * s);
  g.box(2.3 * s, 9.2 * s, 0.3 * s, 2.95 * s, 9.9 * s, 0.95 * s, WARM, MAT.EMISSIVE, 2.2);
  g.pop();
  R.glow(p[0], p[1], p[2], 3 * s, mulc(WARM, 0.8));
  R.light(p[0], p[1], p[2], mulc(WARM, 0.9), 14 * s, 600 + 20 * s);
}

// A ring of lamps hung on a long chain.
export function chandelier(R, x, yTop, z, drop, r = 5) {
  const g = R.g, y = yTop - drop, dk = [0.12, 0.1, 0.08];
  g.box(x - 0.12, y + 2.5, z - 0.12, x + 0.12, yTop, z + 0.12, dk, MAT.SMOOTH, 0, { skip: 'py,ny' });
  const n = 8;
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
    const p0 = [x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], p1 = [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r];
    g.quad([p0[0], y - 0.3, p0[2]], [p1[0], y - 0.3, p1[2]], [p1[0], y + 0.3, p1[2]], [p0[0], y + 0.3, p0[2]], dk, MAT.SMOOTH);
    g.quad([p1[0], y - 0.3, p1[2]], [p0[0], y - 0.3, p0[2]], [p0[0], y + 0.3, p0[2]], [p1[0], y + 0.3, p1[2]], dk, MAT.SMOOTH);
    g.box(p0[0] - 0.3, y + 0.3, p0[2] - 0.3, p0[0] + 0.3, y + 1, p0[2] + 0.3, WARM, MAT.EMISSIVE, 2.4);
    if (k % 2 === 0) panel(g, [x, y + 2.5, z], [p0[0], y + 0.3, p0[2]], [p0[0], y + 0.35, p0[2]], [x, y + 2.6, z], dk);
    R.glow(p0[0], y + 0.7, p0[2], 3.5, mulc(WARM, 0.7));
  }
  R.glow(x, y, z, r * 5, mulc(WARM, 0.25));
  R.light(x, y - 1, z, mulc(WARM, 1.1), r * 9 + 20, 700);
}

const CLOTH = [[0.62, 0.2, 0.15], [0.75, 0.7, 0.58], [0.2, 0.3, 0.45], [0.7, 0.55, 0.2], [0.5, 0.16, 0.2]];
// A long banner hanging from (x,y,z), facing along the given yaw.
export function banner(R, x, y, z, w, h, yaw = 0, col = null) {
  const g = R.g, c = col || R.rng.pick(CLOTH);
  g.push();
  g.translate(x, y, z);
  g.rotY(yaw);
  g.box(-w / 2 - 0.4, -0.25, -0.15, w / 2 + 0.4, 0.05, 0.15, [0.14, 0.12, 0.1], MAT.SMOOTH);
  panel(g, [-w / 2, -h, 0], [w / 2, -h, 0], [w / 2, -0.2, 0], [-w / 2, -0.2, 0], c);
  // swallowtail and a stripe
  g.tri([-w / 2, -h, 0.02], [0, -h - w * 0.5, 0.02], [w / 2, -h, 0.02], c, MAT.SMOOTH);
  g.tri([w / 2, -h, -0.02], [0, -h - w * 0.5, -0.02], [-w / 2, -h, -0.02], c, MAT.SMOOTH);
  const d = mulc(c, 0.55);
  panel(g, [-w * 0.18, -h * 0.9, 0.04], [w * 0.18, -h * 0.9, 0.04], [w * 0.18, -h * 0.1, 0.04], [-w * 0.18, -h * 0.1, 0.04], d);
  panel(g, [-w * 0.18, -h * 0.9, -0.04], [w * 0.18, -h * 0.9, -0.04], [w * 0.18, -h * 0.1, -0.04], [-w * 0.18, -h * 0.1, -0.04], d);
  g.pop();
}
