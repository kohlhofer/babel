// The tight places: vaulted corridors, stair tunnels, and street canyons
// a few paces wide and as tall as a nave.
import { MAT } from '../geo.js';
import { mulc, mixc, clamp, lerp } from '../rng.js';
import { TH, MAX, upward, PORTAL, BAND, SHORE, IRON, palette, mood, shell, enter, leave, driftX, colossus, tree, snag, blocks, scaffold, banner, tarp, rubble, vines, tuft } from './common.js';
import { VOID, facade, facadeBetween, moulding, plinth, ringArch } from './arch.js';
import { DAY, openSky, skyHole, shack, leavings, drum } from './ruin.js';
import { span } from './shaft.js';

export function tunnelProfile(hw, spring, seg = 14) {
  const p = [[hw, 0], [hw, spring]];
  for (let k = 1; k <= seg; k++) {
    const t = (Math.PI * k) / seg;
    p.push([hw * Math.cos(t), spring + hw * Math.sin(t)]);
  }
  p.push([-hw, 0]);
  p.push([hw, 0]);
  return p;
}

// A vaulted passage along pts whose crown has fallen in at holes: [{s, len}],
// s metres along it. Daylight stands in each gap over its own heap.
export function tube(R, prof, spring, pts, col, holes = []) {
  const g = R.g, rng = R.rng, hw = PORTAL.hw, P = [pts[0]], arcs = prof.length - 4;
  let s0 = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), at = (s) => [0, 1, 2].map((q) => lerp(a[q], b[q], (s - s0) / l));
    for (const h of holes) {
      if (h.s - h.len / 2 < s0 + 1 || h.s + h.len / 2 > s0 + l - 1) continue;
      const n = Math.round(h.len / 1.3);
      for (let i = 0; i <= n; i++) P.push(at(h.s + h.len * (i / n - 0.5)));
      h.p = at(h.s);
      h.dir = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l];
      h.off = rng.r(-1.5, 1.5);
    }
    P.push(b);
    s0 += l;
  }
  const open = holes.filter((h) => h.p);
  g.sweep(prof, P, col, MAT.MASONRY, 0.5, false, (j, s) => {
    if (j < 1 || j > arcs) return false;
    return open.some((h) => ((s - h.s) / (h.len / 2)) ** 2 + ((j - (arcs + 1) / 2 - h.off) / (arcs * 0.33)) ** 2 < 0.72 + rng.f() * 0.5);
  });
  for (const h of open) {
    const [x, y, z] = h.p, r = h.len / 2, t = y + spring + hw, e = r + 5;
    // the thickness of the roof, then the sky
    const rise = (h.dir[1] / Math.hypot(h.dir[0], h.dir[2])) * e, top = 5 + Math.abs(rise), N = 12;
    g.push(); g.translate(x, y, z); g.rotY(Math.atan2(h.dir[0], h.dir[2]));
    for (const s of [-1, 1]) {
      const X = s * (hw + 0.6), lo = spring - 1 - Math.abs(rise), hi = spring + hw + top;
      if (s > 0) g.quad([X, lo, -e], [X, lo, e], [X, hi, e], [X, hi, -e], R.dark, MAT.MASONRY, 0.5);
      else g.quad([X, lo, e], [X, lo, -e], [X, hi, -e], [X, hi, e], R.dark, MAT.MASONRY, 0.5);
      // the two ends stop at the curve of the vault, so the way stays open
      for (let k = 0; k < N; k++) {
        const u0 = -(hw + 0.6) + ((2 * hw + 1.2) * k) / N, u1 = u0 + (2 * hw + 1.2) / N, f = (u) => spring + s * rise + Math.sqrt(Math.max(0, hw * hw - u * u));
        const q = [[u0, f(u0), s * e], [u1, f(u1), s * e], [u1, hi, s * e], [u0, hi, s * e]];
        if (s > 0) g.quad(q[1], q[0], q[3], q[2], R.dark, MAT.MASONRY, 0.5); else g.quad(q[0], q[1], q[2], q[3], R.dark, MAT.MASONRY, 0.5);
      }
    }
    g.pop();
    openSky(R, x, t, z, Math.min(r, 4.6), y, { thick: 4.8, beam: 0.34, bounce: 0.3 });
    for (let k = 0; k < 5; k++) { const a = rng.r(0, 6.28); g.beam([x + Math.cos(a) * r, t + 0.4, z + Math.sin(a) * r], [x + Math.cos(a) * r * 0.45, t - rng.r(0.4, 3), z + Math.sin(a) * r * 0.45], 0.1, R.wood); }
    vines(R, [x - r * 0.6, t, z - r * 0.6], [x + r * 0.6, t, z + r * 0.6], 6, 1.2);
    for (let k = 0; k < 7; k++) tuft(R, x + rng.r(-4, 4), y, z + rng.r(-4, 4), rng.r(0.6, 1.4));
  }
}

// A light-well cutting across a tunnel: a narrow shaft, deep and tall,
// other crossings above and below, not all of them whole. Drawn at the local origin with the
// tunnel running along local z from +wd to -wd.
function lightWell(R, hw, sp, wd, wx) {
  const rng = R.rng, g = R.g;
  const yb = -rng.r(45, 75), yt = rng.r(60, MAX.shaft - 80), za2 = wd, zb2 = -wd, bay = rng.r(5, 8);
  const st = { plain: true, depth: 2.5 };
  facadeBetween(R, -wx, za2, -wx, zb2, yb, yt, bay, R.stone, st);
  facadeBetween(R, wx, zb2, wx, za2, yb, yt, bay, R.stone, st);
  const op = [{ a: -hw, b: hw, sill: 0, spring: sp, arch: true }];
  g.push(); g.translate(0, 0, zb2); g.wall(-wx, wx, 0, 24, op, 0, R.stone, MAT.MASONRY, 0.5); g.pop();
  for (const z of [zb2, za2]) {
    g.push(); g.translate(0, 0, z); if (z > 0) g.rotY(Math.PI);
    facade(R, -wx, wx, yb, -1.4, bay, R.stone, st); g.quad([-wx, -1.4, 0], [wx, -1.4, 0], [wx, 0, 0], [-wx, 0, 0], R.trim, MAT.SMOOTH);
    facade(R, -wx, wx, 24, yt, bay, R.stone, st);
    ringArch(g, 0, sp, hw, hw, 1.3, 0, 0.7, 15, R.trim); moulding(g, -wx, wx, 22.6, 1.4, 0.9, R.trim);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) g.box(s * (hw + 0.8) - 1.1 + k * 0.2, -0.6 - k * 0.6, 0, s * (hw + 0.8) + 1.1 - k * 0.2, -k * 0.6, 1.4 - k * 0.4, R.trim, MAT.SMOOTH, 0, { skip: 'nz' });
    for (const s of [-1, 1]) g.lathe(s * (hw + 0.8), 0.3, [[0.8, 0], [0.8, 0.6], [0.5, 1], [0.5, sp - 1], [0.8, sp]], 9, R.trim, MAT.SMOOTH);
    g.pop();
  }
  g.push(); g.translate(0, 0, za2); g.rotY(Math.PI); g.wall(-wx, wx, 0, 24, op, 0, R.stone, MAT.MASONRY, 0.5); g.pop();
  const deck = (y, z, w) => {
    // whole, or two stumps
    const gap = rng.chance(0.4) ? rng.r(-0.4, 0.4) * wx : null, runs = gap === null ? [[-wx, wx]] : [[-wx, gap - rng.r(2, 5)], [gap + rng.r(2, 5), wx]];
    for (const [a, b] of runs) {
      if (b - a < 1) continue;
      g.box(a, y - 1.4, z - w, b, y, z + w, R.pave, MAT.MASONRY, 0.5);
      for (const s of [-1, 1]) g.box(a, y, z + s * w - 0.15, b, y + 1, z + s * w + 0.15, R.trim, MAT.SMOOTH);
      if (gap !== null) for (let k = 0; k < 4; k++) g.chunk(a > -wx ? a - 0.3 : b + 0.3, y - 0.7, z + lerp(-w, w, (k + 0.5) / 4), rng.r(1, 2.6), 1.3, w * 0.55, R.stone, rng);
    }
    if (Math.abs(y) < 90 && rng.chance(0.4)) vines(R, [runs[0][0], y - 0.2, z + w + 0.05], [runs[0][1], y - 0.2, z + w + 0.05], 8, 0.7);
  };
  g.box(-hw, -1.4, zb2, hw, 0, za2, R.pave, MAT.MASONRY, 0.5);
  for (const s2 of [-1, 1]) g.box(s2 * hw - 0.3, 0, zb2, s2 * hw + 0.3, 1.1, za2, R.trim, MAT.SMOOTH);
  g.quad([-wx, yb, za2], [wx, yb, za2], [wx, yb, zb2], [-wx, yb, zb2], R.dark, MAT.MASONRY);
  for (let y = yb + 9; y < yt - 9; y += rng.r(11, 24)) if (Math.abs(y - 8) > 21) deck(y, rng.r(-wd + 3, wd - 3), rng.r(1.2, 2.4));
  g.quad([-wx, yt, zb2], [wx, yt, zb2], [wx, yt, za2], [-wx, yt, za2], DAY, MAT.EMISSIVE, 2.2);
  const c = g.pt(0, 0, 0), rr = Math.min(wx, wd), d = R.keyDir;
  R.beam([c[0] + d[0] * 50, 50, c[2] + d[2] * 50], [-d[0], -1, -d[2]], rr * 0.6, rr * 0.7, 120, DAY, 0.24);
  R.light(c[0], 14, c[2], mulc(R.keyCol, 0.3), 46, 300);
  R.flock(c[0], rng.r(24, 50), c[2], rr * 0.7, rng.i(4, 10));
  R.fog[3] = 1 / rng.r(380, 520);
  R.fogUp = [1.15, 1.18, 1.22];
}

export function* vault(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  mood(R, 'dark');
  R.sunReach = 60; R.sunAbove = 20;
  R.fog[3] *= 0.6;
  R.noGlance = true;
  const climb = rng.chance(0.65);
  const L = climb ? rng.r(66, 82) : rng.r(72, 100);
  // a level tunnel is cut through by a light-well
  const well = !climb && R.serial > 0, zw = -L * rng.r(0.4, 0.6), wd = rng.r(12, 18), wx = rng.r(14, 26);
  const dy = climb ? upward(rng) * rng.r(0.3, 0.5) * (L - 50) : 0;
  R.exit = [0, dy, -L];
  R.speed = 11;
  const hw = PORTAL.hw, sp = PORTAL.spring;
  R.plain = !well;
  const pts = [[0, 0, 0], [0, 0, -25], [0, dy, -L + 25], [0, dy, -L]];
  const prof = tunnelProfile(hw, sp);
  if (!well) { const h = []; for (let s = rng.r(18, 34); s < L - 16; s += rng.r(26, 44)) if (Math.abs(s - 25) > 8 && Math.abs(s - L + 25) > 8) h.push({ s, len: rng.r(6, 12) }); tube(R, prof, sp, pts, R.stone, h); }
  else {
    const la = -zw - wd, lb = L + zw - wd;
    tube(R, prof, sp, [[0, 0, 0], [0, 0, zw + wd]], R.stone, la > 22 ? [{ s: la * rng.r(0.4, 0.55), len: rng.r(6, 11) }] : []);
    tube(R, prof, sp, [[0, 0, zw - wd], [0, 0, -L]], R.stone, lb > 22 ? [{ s: lb * rng.r(0.45, 0.6), len: rng.r(6, 11) }] : []);
    g.push();
    g.translate(0, 0, zw);
    lightWell(R, hw, sp, wd, wx);
    g.pop();
  }
  const yAt = (z) => (z > -25 ? 0 : z < -L + 25 ? dy : (dy * (-z - 25)) / (L - 50));
  // steps
  if (climb) {
    const n = Math.round(Math.abs(dy) / 0.175), run = (L - 50) / n;
    for (let i = 0; i < n; i++) {
      const top = dy > 0 ? (dy * (i + 1)) / n : (dy * i) / n;
      g.box(-hw, top - 1, -25 - (i + 1) * run, hw, top, -25 - i * run, R.pave, MAT.SMOOTH, 0, { skip: 'px,nx,ny' });
    }
  }
  yield;
  // ribs
  for (let z = -12; z > -L + 6; z -= 12) {
    if (well && Math.abs(z - zw) < wd + 7) continue;
    const y = yAt(z);
    g.box(-hw, y - 1, z - 0.7, -hw + 0.8, y + sp, z + 0.7, R.trim, MAT.MASONRY, 0, { skip: 'py' });
    g.box(hw - 0.8, y - 1, z - 0.7, hw, y + sp, z + 0.7, R.trim, MAT.MASONRY, 0, { skip: 'py' });
    g.box(-hw, y + sp - 0.4, z - 0.85, -hw + 1.05, y + sp, z + 0.85, R.trim, MAT.SMOOTH);
    g.box(hw - 1.05, y + sp - 0.4, z - 0.85, hw, y + sp, z + 0.85, R.trim, MAT.SMOOTH);
    if (!R.falls.some((h) => Math.abs(h[2] - z) < h[3] + 1.5)) g.arch(-hw + 0.8, hw - 0.8, y + sp, hw - 0.8, y + sp + hw + 1, z - 0.7, z + 0.7, R.trim, MAT.MASONRY, 0, 12);
    if (!climb && Math.round(z / 12) % 2 !== 0 && z - 6 > -L + 16 && !(well && Math.abs(z - 6 - zw) < wd + 9) && rng.chance(0.75)) tunnelLife(R, 0, z - 6, rng.sign());
  }
  R.way(0, PORTAL.eye, 0);
  R.way(0, PORTAL.eye, -25, { step: 14 });
  if (well) {
    const lean = rng.sign() * (hw - 2.2);
    R.way(0, PORTAL.eye, zw + wd + 6, { speed: 9 });
    R.way(lean, PORTAL.eye, zw + wd * 0.4, { speed: 5, pitch: 0.5, yaw: Math.sign(lean) * 0.35 });
    R.way(lean, PORTAL.eye, zw - wd * 0.4, { speed: 5, pitch: -0.6, yaw: Math.sign(lean) * 0.45 });
    R.way(0, PORTAL.eye, zw - wd - 6, { speed: 9 });
  }
  R.way(0, dy + PORTAL.eye, -L + 25, { step: 14, pitch: climb ? Math.sign(dy) * 0.12 : 0 });
  R.way(0, dy + PORTAL.eye, -L);
}

// Street canyon: dwellings stacked up both walls into the gloom.
export function* canyon(R) {
  const rng = R.rng, g = R.g;
  R.noGlance = true;
  palette(R);
  mood(R, rng.pick(['blue', 'dusk', 'haze']));
  R.fog[3] = 1 / rng.r(260, 400);
  const L = rng.r(110, 175), hw = rng.r(6, 9), H = rng.r(50, MAX.h);
  R.exit = [0, 0, -L];
  R.speed = 7.5;
  R.fine = 210; R.coarse = 500;
  shell(R, { x0: -hw, x1: hw, y0: 0, y1: H, L, bay: rng.r(4, 6), ceil: false });
  R.site = null; // no floor to build out on: everything hangs on the walls
  // the door frames are wider than the street and run on behind its fronts
  for (const s of [-1, 1]) for (const z of [-TH, -L + TH]) { const q = z === -TH ? -4 : 4; g.box(Math.min(s * (hw + 0.1), s * 13), -0.6, Math.min(z, z + q), Math.max(s * (hw + 0.1), s * 13), -0.02, Math.max(z, z + q), R.stone, MAT.MASONRY); }
  R.events = [];
  // slot of light overhead
  g.quad([-hw, H, -L + TH], [hw, H, -L + TH], [hw, H, -TH], [-hw, H, -TH], mixc(R.fog, [1, 0.95, 0.85], 0.7), MAT.EMISSIVE, 1.6);
  // the sun looks down the length of the slot and grazes one side of it
  R.keyDir = [rng.sign() * rng.r(0.03, 0.07), 1, rng.sign() * rng.r(0.3, 0.7)];
  R.keyCol = mulc(R.keyCol, 1.25);
  for (let z = -40; z > -L + 20; z -= 60) R.light(0, 16, z, mulc(R.keyCol, 0.13), 50, 300);
  yield;
  // bridges, balconies, cloth: all well overhead
  for (let z = -TH - 12; z > -L + TH + 12; z -= rng.r(9, 22)) {
    const kind = rng.f();
    const y = rng.r(5 + (kind < 0.4 ? 3 + hw * 0.5 : 0), H * 0.8);
    if (kind < 0.4) {
      const t = rng.r(0.8, 2), d = rng.r(1.5, 3.5);
      g.box(-hw, y - t, z - d, hw, y, z + d, R.stone, MAT.MASONRY);
      g.arch(-hw, hw, y - t - hw * 0.5, hw * 0.5, y - t, z - d, z + d, R.stone, MAT.MASONRY, 0, 8);
      g.box(-hw, y, z - d, hw, y + 1, z - d + 0.3, R.trim, MAT.SMOOTH);
      g.box(-hw, y, z + d - 0.3, hw, y + 1, z + d, R.trim, MAT.SMOOTH);
    } else if (kind < 0.75) {
      const s = rng.sign(), w = rng.r(3, 9), d = rng.r(1.2, 2.4);
      g.box(s * hw - (s > 0 ? d : 0), y - 0.5, z - w / 2, s * hw + (s < 0 ? d : 0), y, z + w / 2, R.trim, MAT.SMOOTH);
      if (rng.chance(0.4) && w > 4) { g.push(); g.translate(s * hw, y, z); g.rotY((-s * Math.PI) / 2); shack(R, 0, 0, d / 2, w * 0.9, d * 0.95, rng.r(2.8, 6), 0, 0, { back: true, lean: true }); g.pop(); }
      else for (let q = -w / 2; q <= w / 2; q += 0.5) if (rng.chance(0.8)) g.box(s * (hw - d) - 0.04, y, z + q - 0.04, s * (hw - d) + 0.04, y + 1, z + q + 0.04, IRON, MAT.SMOOTH, 0, { skip: 'ny' });
      for (const q of [-0.35, 0.35]) g.beam([s * hw, y - 2, z + q * w], [s * (hw - d * 0.9), y - 0.4, z + q * w], 0.14, R.wood);
    } else {
      // washing line or banner across the street
      const y2 = y + rng.r(-2, 2), n = 8, sag = rng.r(0.5, 2.2), at = (t) => [lerp(-hw, hw, t), lerp(y, y2, t) - sag * (1 - (2 * t - 1) ** 2), z];
      for (let k = 0; k < n; k++) g.beam(at(k / n), at((k + 1) / n), 0.03, [0.15, 0.13, 0.1], MAT.SMOOTH);
      for (let k = 1; k < n - 1; k++) if (rng.chance(0.4)) tarp(R, at(k / n), at((k + 0.8) / n), rng.r(1, 2.4));
    }
  }
  yield;
  // the street: brackets without lanterns, the frames of stalls, what fell
  for (let z = -TH - 6; z > -L + TH + 6; z -= rng.r(9, 20)) {
    const s = rng.sign(), x = s * (hw - 0.1), q = rng.f();
    g.beam([x, 4.4, z], [x - s * 1.1, 4.6, z], 0.05, IRON, MAT.SMOOTH); g.beam([x, 3.6, z], [x - s * 0.9, 4.5, z], 0.04, IRON, MAT.SMOOTH);
    if (q < 0.35) {
      const sx = -s * (hw - 1.4), w = rng.r(2, 4);
      g.box(sx - 1, 0, z - w / 2 - 6, sx + 1, 0.9, z + w / 2 - 6, R.wood, MAT.WOOD);
      for (const e of [-1, 1]) g.beam([sx + s, 0, z - 6 + e * w / 2], [sx + s * 1.1, 2.9, z - 6 + e * w / 2], 0.07, R.wood);
      tarp(R, [sx + s, 2.9, z - 6 - w / 2], [sx + s, 2.9, z - 6 + w / 2], 1.7);
      leavings(R, sx, 0, z - 6 - w, 1, 3);
    } else if (q < 0.75) rubble(R, -s * (hw - 1), 0, z, rng.r(1.4, 2.6), rng.r(0.8, 1.8), { max: 24 });
    else { g.push(); g.translate(-s * (hw - 1.1), 0, z); g.rotY(Math.PI / 2); scaffold(R, 0, 0, 0, rng.r(6, 14), 1.7, rng.r(9, 34)); g.pop(); }
    for (let k = 0; k < 3; k++) tuft(R, rng.r(-hw, hw), 0, z + rng.r(-6, 6), rng.r(0.4, 1.1));
  }
  R.flock(0, H * 0.35, -L / 2, 30, rng.i(6, 16));
  enter(R);
  R.way(rng.r(-2, 2), PORTAL.eye, -L * 0.3, { pitch: 0.1 });
  R.way(rng.r(-2, 2), PORTAL.eye, -L * 0.6, { pitch: 0.22 });
  leave(R);
}

// Something left against a tunnel wall: a stall, stacked goods, a doorway
// with its door off, props under the vault, a heap where the lining came away.
// The wall stands at local x = sd * hw in the current frame.
function tunnelLife(R, y, z, sd) {
  const g = R.g, rng = R.rng, hw = PORTAL.hw, w = (a, b) => [Math.min(sd * a, sd * b), Math.max(sd * a, sd * b)];
  const kind = rng.i(0, 4), c = [sd * (hw - 1.4), y, z];
  if (kind === 0) {
    const [xa, xb] = w(hw - 0.3, hw - 1.7);
    g.box(xa, y, z - 1.7, xb, y + 1, z + 1.7, R.wood, MAT.WOOD);
    for (const dz of [-2, 2]) for (const q of [0.3, 2.2]) g.beam([sd * (hw - q), y, z + dz], [sd * (hw - q), y + (q > 1 ? 2.8 : 3.4), z + dz], 0.07, R.wood);
    for (let k = 0; k < 5; k++) if (rng.chance(0.7)) g.beam([sd * (hw - 0.2), y + 3.4, z - 2 + k], [sd * (hw - 2.4), y + 2.7, z - 2 + k], 0.05, R.wood);
    tarp(R, [sd * (hw - 2.2), y + 2.8, z - 2], [sd * (hw - 2.2), y + 2.8, z + 2], 1.8);
  } else if (kind === 1) {
    for (let k = 0, n = rng.i(3, 6); k < n; k++) {
      const s2 = rng.r(0.7, 1.2), zz = z + rng.r(-2, 2), up = rng.chance(0.3) ? s2 : 0, [xa, xb] = w(hw - 0.3, hw - 0.3 - s2);
      g.box(xa, y + up, zz - s2 / 2, xb, y + up + s2, zz + s2 / 2, mulc(R.wood, rng.r(0.9, 1.3)), MAT.WOOD);
    }
  } else if (kind === 2) {
    // frame, black opening, and the door leaning beside it
    g.push(); g.translate(sd * hw, y, z); g.rotY((-sd * Math.PI) / 2);
    for (const s of [-1, 1]) g.box(s * 1.35 - 0.35, 0, 0, s * 1.35 + 0.35, 3.8, 0.45, R.trim, MAT.SMOOTH, 0, { skip: 'nz,ny' });
    moulding(g, -1.9, 1.9, 3.8, 0.8, 0.8, R.trim);
    g.quad([-1, 0, 0.04], [1, 0, 0.04], [1, 3.8, 0.04], [-1, 3.8, 0.04], VOID, MAT.SMOOTH);
    g.translate(rng.sign() * 2.6, 0, 1); g.rotX(-0.24); g.rotZ(rng.r(-0.1, 0.1));
    g.box(-0.9, 0, -0.06, 0.9, 3.6, 0.06, R.wood, MAT.WOOD);
    g.pop();
  } else if (kind === 3) {
    // centring and props set up under a bad stretch
    for (const s of [-1, 1]) for (const dz of [-1.8, 1.8]) g.beam([s * (hw - 1), y, z + dz], [s * (hw - 1), y + PORTAL.spring, z + dz], 0.17, R.wood);
    for (const dz of [-1.8, 1.8]) {
      g.beam([-(hw - 0.6), y + PORTAL.spring, z + dz], [hw - 0.6, y + PORTAL.spring, z + dz], 0.18, R.wood);
      for (const s of [-1, 1]) { g.beam([s * (hw - 1), y + PORTAL.spring, z + dz], [0, y + PORTAL.spring + hw - 0.8, z + dz], 0.15, R.wood); g.beam([s * (hw - 1), y + PORTAL.spring - 2.6, z + dz], [s * (hw - 3.4), y + PORTAL.spring, z + dz], 0.13, R.wood); }
    }
    for (const s of [-1, 1]) g.beam([s * (hw - 1), y + 0.3, z - 1.8], [s * (hw - 1), y + 9, z + 1.8], 0.12, R.wood);
  } else rubble(R, c[0], c[1], c[2], rng.r(1.8, 2.8), 1.5, { max: 22 });
  if (rng.chance(0.5)) leavings(R, c[0], c[1], c[2], 1, 2);
}

// A square chamber where a tunnel turns: tall, its lantern fallen in, with
// something standing against the wall the traveller walks toward.
// open: the two angles (see below) on which a tunnel mouth opens.
export function rotunda(R, cx, cz, C, open, statueAt, y = 0, col = null) {
  const rng = R.rng, g = R.g, hw = PORTAL.hw, sp = PORTAL.spring, H = rng.r(30, 46);
  const stone = col || R.stone;
  const op = [{ a: -hw, b: hw, sill: 0, spring: sp, arch: true }];
  for (const th of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    // the wall stands at local z = -C and faces the middle of the chamber
    g.push();
    g.translate(cx, y, cz);
    g.rotY(th);
    g.translate(0, 0, -C);
    const isOpen = open.some((o) => Math.abs(o - th) < 0.01);
    g.wall(-C, C, 0, 24, isOpen ? op : [], 0, stone, MAT.MASONRY, 0.5);
    g.quad([-C, 24, 0], [C, 24, 0], [C, H, 0], [-C, H, 0], stone, MAT.MASONRY, 0.5);
    moulding(g, -C, C, 22.6, 1.8, 1.3, R.trim); moulding(g, -C, C, H - 1.6, 1.5, 1.2, R.trim);
    if (isOpen) { for (let k = 0; k < 2; k++) ringArch(g, 0, sp, hw + 0.1 + k * 0.8, hw + 0.1 + k * 0.8, 0.75, 0, 0.8 - k * 0.35, 15, k ? stone : R.trim); }
    else plinth(g, -C, C, 0, 1.4, 0.6, R.trim);
    // an upper order of blind arches
    for (let k = 0; k < 3; k++) {
      const u = (k - 1) * C * 0.58, r = C * 0.2, yb = 24.4, ys = Math.max(yb + 2, H - 4.4 - r);
      g.quad([u - r, yb, 0.03], [u + r, yb, 0.03], [u + r, ys, 0.03], [u - r, ys, 0.03], VOID, MAT.SMOOTH);
      for (let q = 0; q < 6; q++) { const a = (q / 6) * Math.PI, b = ((q + 1) / 6) * Math.PI; g.tri([u, ys, 0.03], [u + r * Math.cos(a), ys + r * Math.sin(a), 0.03], [u + r * Math.cos(b), ys + r * Math.sin(b), 0.03], VOID, MAT.SMOOTH); }
      ringArch(g, u, ys, r, r, 0.5, 0, 0.45, 9, R.trim, rng.chance(0.3) ? (q) => q === 2 : null);
      for (const s of [-1, 1]) g.lathe(u + s * (r + 0.28), 0.12, [[0.34, yb], [0.24, yb + 0.5], [0.24, ys - 0.5], [0.4, ys]], 7, R.trim, MAT.SMOOTH);
    }
    for (const s2 of [-1, 1]) g.box(s2 * C - (s2 > 0 ? 1.4 : 0), 0, 0, s2 * C + (s2 < 0 ? 1.4 : 0), H, 1.4, R.trim, MAT.MASONRY);
    if (!isOpen && Math.abs(th - statueAt) < 0.01) {
      const b = g.pt(0, 0, 2.6);
      g.pop();
      // what the traveller walks toward is never the same thing twice running
      const what = rng.i(0, 4);
      if (what === 0) colossus(R, b[0], y, b[2], rng.r(13, 18), th);
      else if (what === 1) {
        g.cyl(b[0], y, b[2], 2.6, 2.6, y + 1, 10, R.trim, MAT.MASONRY);
        (rng.chance(0.5) ? tree : snag)(R, b[0], y + 1, b[2], 0.6);
      } else if (what === 2) {
        g.cyl(b[0], y, b[2], 3, 3.2, y + 0.9, 12, R.trim, MAT.MASONRY);
        g.cyl(b[0], y + 0.9, b[2], 0.5, 0.7, y + 3.4, 8, R.trim, MAT.SMOOTH);
        g.cyl(b[0], y + 3.4, b[2], 1.6, 0.4, y + 3.8, 10, R.trim, MAT.SMOOTH);
        rubble(R, b[0] + 2, y, b[2] + 1, 2, 1, { max: 14 });
      } else if (what === 3) {
        blocks(R, b[0], y, b[2], rng.i(4, 7));
        scaffold(R, b[0], y, b[2] - 0.5, 4, 3, rng.r(8, 14));
      } else {
        banner(R, b[0], y + rng.r(16, 22), b[2] - 2.2, 5, rng.r(9, 13), th);
        drum(R, b[0] - 1, y, b[2] + 0.5, 1); drum(R, b[0] + 2.4, y, b[2] - 0.4, 0.9);
      }
    } else g.pop();
  }
  g.quad([cx - C, y, cz + C], [cx + C, y, cz + C], [cx + C, y, cz - C], [cx - C, y, cz - C], R.pave, MAT.MASONRY, 0.5);
  R.ceils.push({ x0: cx - C, x1: cx + C, z0: cz - C, z1: cz + C, y: y + H, col: R.dark, holes: [], beams: false });
  skyHole(R, cx, cz, C * rng.r(0.5, 0.66), { y0: y, beam: 0.34, bounce: 0.4, clean: rng.chance(0.25) });
}

// A dog-leg that also shifts the path toward or away from the skin: three
// ribbed runs, a chamber at each turn, and a light-well across the middle.
export function* gallery(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  mood(R, 'dark');
  R.sunReach = 60; R.sunAbove = 20;
  R.fog[3] *= 0.5;
  R.noGlance = true;
  const L = rng.r(100, 150);
  let dx = driftX(R, 110);
  if (R.def.toSkin) dx = Math.min(rng.r(150, 260), -SHORE - R.ex);
  // always long enough across to hold a light-well
  if (Math.abs(dx) < 96) {
    const lo = -BAND + 100 - R.ex, hi = -SHORE - R.ex, sg = dx < 0 ? -1 : 1;
    dx = sg * 96 >= lo && sg * 96 <= hi ? sg * 96 : -sg * 96 >= lo && -sg * 96 <= hi ? -sg * 96 : sg * Math.max(30, Math.abs(dx));
  }
  R.exit = [dx, 0, -L];
  R.speed = 10;
  const hw = PORTAL.hw, sp = PORTAL.spring;
  const zc = -L / 2, sign = Math.sign(dx) || 1, C = 11;
  const wd = rng.r(10, 14), wx = rng.r(14, 26), mx = dx / 2;
  const well = Math.abs(dx) > 2 * (wd + C + 9);
  const rooms = Math.abs(dx) > 2 * C + 10;
  R.plain = !well && !rooms;
  const prof = tunnelProfile(hw, sp), run = (pts, whole = false) => {
    let l = 0;
    for (let k = 1; k < pts.length; k++) l += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][2] - pts[k - 1][2]);
    const h = [];
    if (!whole && l > 22) for (let s = l * rng.r(0.35, 0.6); s < l - 8; s += rng.r(34, 50)) h.push({ s, len: rng.r(6, 11) });
    tube(R, prof, sp, pts, R.stone, h);
  };
  if (!rooms) run([[0, 0, 0], [0, 0, zc], [dx, 0, zc], [dx, 0, -L]]);
  else {
    run([[0, 0, 0], [0, 0, zc + C]]);
    if (well) {
      run([[sign * C, 0, zc], [mx - sign * wd, 0, zc]]);
      run([[mx + sign * wd, 0, zc], [dx - sign * C, 0, zc]]);
      g.push();
      g.translate(mx, 0, zc);
      g.rotY(sign < 0 ? Math.PI / 2 : -Math.PI / 2);
      lightWell(R, hw, sp, wd, wx);
      g.pop();
    } else run([[sign * C, 0, zc], [dx - sign * C, 0, zc]]);
    run([[dx, 0, zc - C], [dx, 0, -L]]);
    // wall angles: 0 is the far (-z) side, PI the near side, -PI/2 the +x side, PI/2 the -x side
    const toward = sign > 0 ? -Math.PI / 2 : Math.PI / 2;
    rotunda(R, 0, zc, C, [Math.PI, toward], 0);
    rotunda(R, dx, zc, C, [-toward, 0], toward);
  }
  const E = rooms ? C : hw; // how far each turn reaches along the runs
  const inWell = (x) => well && Math.abs(x - mx) < wd + 4;
  yield;
  // ribs give the three runs a rhythm
  const rib = (x, z, alongX) => {
    g.push();
    g.translate(x, 0, z);
    if (alongX) g.rotY(Math.PI / 2);
    g.box(-hw, 0, -0.7, -hw + 0.8, sp, 0.7, R.trim, MAT.MASONRY);
    g.box(hw - 0.8, 0, -0.7, hw, sp, 0.7, R.trim, MAT.MASONRY);
    if (!R.falls.some((h) => Math.hypot(h[0] - x, h[2] - z) < h[3] + 1.5)) g.arch(-hw + 0.8, hw - 0.8, sp, hw - 0.8, sp + hw + 1, -0.7, 0.7, R.trim, MAT.MASONRY, 0, 12);
    g.pop();
  };
  for (let z = -8; z > zc + E + 3; z -= 12) rib(0, z, false);
  for (let x = sign * (E + 5); Math.abs(x) < Math.abs(dx) - E - 3; x += sign * 12) if (!well || Math.abs(x - mx) > wd + 3) rib(x, zc, true);
  for (let z = zc - E - 5; z > -L + 6; z -= 12) rib(dx, z, false);
  for (let z = -21; z > zc + E + 8; z -= 14) if (rng.chance(0.7)) tunnelLife(R, 0, z, rng.sign());
  for (let z = zc - E - 13; z > -L + 12; z -= 14) if (rng.chance(0.7)) { g.push(); g.translate(dx, 0, 0); tunnelLife(R, 0, z, rng.sign()); g.pop(); }
  // niches with statues along the cross run
  for (let x = sign * (E + 18); Math.abs(x) < Math.abs(dx) - E - 8; x += sign * 24) {
    if (inWell(x)) continue;
    g.box(x - 1.2, 0, zc - hw + 0.2, x + 1.2, 1.6, zc - hw + 2.2, R.trim, MAT.MASONRY);
    colossus(R, x, 1.6, zc - hw + 1.2, 5.6, 0);
  }
  const up = rooms ? 0.3 : 0;
  R.way(0, PORTAL.eye, 0);
  R.way(0, PORTAL.eye, zc + 6, { step: 12, pitch: up });
  R.way(sign * 6, PORTAL.eye, zc, { step: 12, pitch: up });
  if (well) {
    const lean = rng.sign() * (hw - 2.2);
    R.way(mx - sign * (wd + 6), PORTAL.eye, zc, { speed: 9 });
    R.way(mx - sign * wd * 0.4, PORTAL.eye, zc + lean, { speed: 5, pitch: 0.5, yaw: 0.3 * Math.sign(lean) * -sign });
    R.way(mx + sign * wd * 0.4, PORTAL.eye, zc + lean, { speed: 5, pitch: -0.6, yaw: 0.4 * Math.sign(lean) * -sign });
    R.way(mx + sign * (wd + 6), PORTAL.eye, zc, { speed: 9 });
  }
  R.way(dx - sign * 6, PORTAL.eye, zc, { step: 12, pitch: up });
  R.way(dx, PORTAL.eye, zc - 6, { step: 12, pitch: up });
  R.way(dx, PORTAL.eye, -L);
}

// A corridor with one side open through an arcade onto a void.
export function* loggia(R) {
  const rng = R.rng, g = R.g;
  R.noGlance = true;
  palette(R);
  mood(R, rng.pick(['haze', 'blue', 'pale', 'gold', 'rose', 'dusk']));
  R.fog[3] = 1 / rng.r(260, 400); R.fogH = 120;
  R.fogUp = [1.4, 1.36, 1.3]; R.fogDn = [0.18, 0.17, 0.2];
  R.sunReach = 200; R.sunAbove = 10;
  R.ambS = mulc(R.ambS, 1.5); R.ambG = mulc(R.ambG, 1.7);
  const L = rng.r(115, 175), Wv = rng.r(44, 72);
  R.lo = -rng.r(45, 80); R.hi = rng.r(60, MAX.shaft - 82);
  const hw = PORTAL.hw, sp = PORTAL.spring;
  const dy = rng.chance(0.85) ? upward(rng) * rng.r(9, 18) : 0;
  R.exit = [0, dy, -L];
  R.speed = 7.5;
  const zs = -TH - 30, ze = -L + TH + 30;
  const yAt = (z) => (dy === 0 ? 0 : z > zs ? 0 : z < ze ? dy : (dy * (zs - z)) / (zs - ze));
  const P = [[0, 0, 0], [0, 0, zs], [0, dy, ze], [0, dy, -L]];
  const prof = [[hw, 0], [hw, sp]];
  for (let k = 1; k <= 10; k++) prof.push([hw * Math.cos((Math.PI * k) / 10), sp + hw * Math.sin((Math.PI * k) / 10)]);
  prof.push([-hw, sp]);
  tube(R, prof, sp, P, R.stone, [{ s: L * rng.r(0.4, 0.62), len: rng.r(8, 13) }]);
  g.sweep([[-hw - 0.15, 0], [hw + 0.15, 0]], P, R.pave, MAT.MASONRY, 0.5);
  // arcade wall on the void side, in runs that step with the floor
  const xv = -hw, depth = 1.8;
  const bayW = rng.r(8, 11);
  g.push();
  g.translate(xv, 0, 0);
  g.rotY(Math.PI / 2);
  const spill = [];
  let u = 0;
  while (u < L - 0.01) {
    const u1 = Math.min(L, u + bayW), zm = -(u + u1) / 2, y = yAt(zm), yn = yAt(-u1 - bayW / 2);
    const solid = u < TH + 2 || u1 > L - TH - 2;
    const lo = Math.min(yAt(-u), yAt(-u1)) - 1, hi = Math.max(yAt(-u), yAt(-u1)) + sp + 0.2;
    g.wall(u, u1, lo, hi, solid ? [] : [{ a: u + 0.9, b: u1 - 0.9, sill: y + 1.2, spring: y + 7.4, arch: true }], depth, R.stone, MAT.MASONRY, 0.5, null, R.trim);
    if (!solid) {
      g.box(u + 0.7, y + 1.2, -depth - 0.3, u1 - 0.7, y + 1.45, 0.3, R.trim, MAT.SMOOTH);
      for (const f of [0, 1]) { g.push(); if (f) { g.translate(u + u1, 0, -depth); g.rotY(Math.PI); g.translate(0, 0, 0); } const c = f ? (u + u1) / 2 - 0 : (u + u1) / 2; ringArch(g, f ? c - 0 : c, y + 7.4, bayW / 2 - 0.9 - Math.max(0, (bayW - (u1 - u)) / 2), bayW / 2 - 0.9 - Math.max(0, (bayW - (u1 - u)) / 2), 0.6, 0, 0.3, 11, R.trim, rng.chance(0.15) ? (q) => q === 3 : null); g.pop(); }
      g.lathe(u, 0.3, [[0.75, Math.min(y, yAt(-u + 0.8), yAt(-u - 0.8)) - 0.3], [0.75, y + 0.5], [0.45, y + 0.9], [0.42, y + 6.6], [0.75, y + 7.3], [0.75, y + 7.6]], 10, R.trim, MAT.SMOOTH);
      if (rng.chance(0.18)) spill.push(g.pt((u + u1) / 2, y, 0.9));
    }
    void yn;
    u = u1;
  }
  g.pop();
  for (const p of spill) rubble(R, ...p, 0.9, 0.7, { max: 9 });
  yield;
  // the void beyond
  const vx1 = xv - depth, vx0 = vx1 - Wv, za = -TH, zb = -L + TH, bay = (L - 2 * TH) / Math.round((L - 2 * TH) / rng.r(7, 11)), storey = bay * 1.6;
  R.detailReach = 260; R.coarse = 560;
  g.quad([vx0, R.lo, za], [vx1, R.lo, za], [vx1, R.lo, zb], [vx0, R.lo, zb], R.pave, MAT.MASONRY);
  R.ceils.push({ x0: vx0, x1: vx1, z0: zb, z1: za, y: R.hi, col: R.dark, holes: [] });
  facadeBetween(R, vx0, za, vx0, zb, R.lo, R.hi, bay, R.stone, { depth: 9 });
  facadeBetween(R, vx0, zb, vx1, zb, R.lo, R.hi, bay, R.stone, { depth: 6 });
  facadeBetween(R, vx1, za, vx0, za, R.lo, R.hi, bay, R.stone, { depth: 6 });
  // the near side of the void, over and under the arcade
  for (const [a, b] of [[R.lo, Math.min(0, dy) - 1], [Math.max(0, dy) + sp + 0.2, R.hi]]) g.quad([vx1, a, zb], [vx1, a, za], [vx1, b, za], [vx1, b, zb], R.stone, MAT.MASONRY);
  // the sun comes over the far side and in through the arches
  R.keyDir = [-rng.r(0.45, 0.7), 1, rng.sign() * rng.r(0.15, 0.4)];
  for (let k = rng.i(3, 5); k > 0; k--) skyHole(R, rng.r(vx0 + 14, vx1 - 14), rng.r(zb + 20, za - 20), rng.r(6, 11), { y0: R.lo, beam: 0.3, bounce: 0.45 });
  for (let k = 0; k < 14; k++) rubble(R, rng.r(vx0 + 6, vx1 - 6), R.lo, rng.r(zb + 6, za - 6), rng.r(2, 6), rng.r(1, 3), { max: 24 });
  const lines = [];
  for (let y = R.lo + storey; y < R.hi - 8; y += storey * rng.i(1, 2)) lines.push(y);
  const nb = rng.i(4, 7);
  for (let k = 0; k < nb; k++) {
    const y = rng.pick(lines), w = rng.r(2.6, 5);
    if (rng.chance(0.6)) {
      const x = rng.r(vx0 + 10, vx1 - 10);
      if (y > -12 && y < 26) continue;
      span(R, x, za, x, zb, y, w, { spans: rng.i(4, 6), rise: 9, broken: rng.chance(0.4) });
    } else {
      const z = rng.r(zb + 16, za - 16);
      // clear of the arcade the traveller looks out through
      if (y > Math.min(0, dy) - 8 && y < Math.max(0, dy) + 34) continue;
      span(R, vx0, z, vx1, z, y, w, { spans: 1, maxRise: 12, broken: rng.chance(0.4) });
    }
  }
  yield;
  for (const y of lines) {
    const d = rng.r(1.8, 3.4), t = rng.r(0.7, 1.3);
    g.box(vx0, y - t, zb, vx0 + d, y, za, R.trim, MAT.MASONRY, 0, { skip: 'nx' });
  }
  for (let k = 0; k < 4; k++) R.flock(rng.r(vx0 + 16, vx1 - 16), rng.r(R.lo + 20, R.hi - 14), rng.r(zb + 24, za - 24), rng.r(8, 18), rng.i(8, 24));
  // the closed side: niches, most of them empty
  for (let z = -22; z > -L + 18; z -= 15) {
    g.push(); g.translate(hw, yAt(z), z); g.rotY(-Math.PI / 2);
    g.quad([-1.4, 1.6, 0.03], [1.4, 1.6, 0.03], [1.4, 6, 0.03], [-1.4, 6, 0.03], VOID, MAT.SMOOTH);
    ringArch(g, 0, 5.9, 1.4, 1.4, 0.55, 0, 0.4, 9, R.trim); moulding(g, -2.1, 2.1, 1, 0.6, 0.8, R.trim);
    g.pop();
    if (rng.chance(0.4)) rubble(R, hw - 1.4, yAt(z - 5), z - 5, 1.7, 1.1, { max: 14 });
  }
  if (dy !== 0) {
    const n = Math.round(Math.abs(dy) / 0.175), run = (zs - ze) / n;
    for (let i = 0; i < n; i++) {
      const topY = dy > 0 ? (dy * (i + 1)) / n : (dy * i) / n;
      g.box(-hw, topY - 0.8, zs - (i + 1) * run, hw, topY, zs - i * run, R.pave, MAT.SMOOTH, 0, { skip: 'px,nx,ny' });
    }
  }
  const sd = rng.r(0.75, 1.1);
  R.way(0, PORTAL.eye, 0);
  R.way(0, PORTAL.eye, -TH - 6, { step: 16 });
  R.way(-3, PORTAL.eye, zs);
  R.way(-3.7, yAt(lerp(zs, ze, 0.25)) + PORTAL.eye, lerp(zs, ze, 0.25), { step: 16, yaw: sd * 0.5, pitch: -0.08 });
  R.way(-3.7, yAt(lerp(zs, ze, 0.55)) + PORTAL.eye, lerp(zs, ze, 0.55), { step: 16, yaw: sd * 0.7, pitch: 0.1 });
  R.way(-3.7, yAt(lerp(zs, ze, 0.8)) + PORTAL.eye, lerp(zs, ze, 0.8), { step: 16, yaw: sd * 0.55, pitch: 0.22 });
  R.way(-3, dy + PORTAL.eye, ze);
  R.way(0, dy + PORTAL.eye, -L + TH + 6, { step: 16 });
  R.way(0, dy + PORTAL.eye, -L);
}
