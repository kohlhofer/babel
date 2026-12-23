// The tight places: vaulted corridors, stair tunnels, and street canyons
// a few paces wide and a hundred storeys tall.
import { MAT } from '../geo.js';
import { mulc, mixc, lerp } from '../rng.js';
import { TH, PORTAL, WARM, BAND, palette, mood, shell, enter, leave, panel, driftX, colossus, tree, blocks, scaffold, banner } from './common.js';
import { span } from './shaft.js';

function tunnelProfile(hw, spring, seg = 10) {
  const p = [[hw, 0], [hw, spring]];
  for (let k = 1; k <= seg; k++) {
    const t = (Math.PI * k) / seg;
    p.push([hw * Math.cos(t), spring + hw * Math.sin(t)]);
  }
  p.push([-hw, 0]);
  p.push([hw, 0]);
  return p;
}

// A light-well cutting across a tunnel: a shaft with no visible top or bottom,
// other people's crossings above and below. Drawn at the local origin with the
// tunnel running along local z from +wd to -wd.
function lightWell(R, hw, sp, wd, wx) {
  const rng = R.rng, g = R.g;
  const yb = -rng.r(160, 320), yt = rng.r(220, 420), za2 = wd, zb2 = -wd, bay = rng.r(5, 8);
  g.quad([-wx, yb, za2], [-wx, yb, zb2], [-wx, yt, zb2], [-wx, yt, za2], R.stone, MAT.ARCADE, bay);
  g.quad([wx, yb, zb2], [wx, yb, za2], [wx, yt, za2], [wx, yt, zb2], R.stone, MAT.ARCADE, bay);
  const op = [{ a: -hw, b: hw, sill: 0, spring: sp, arch: true }];
  g.push(); g.translate(0, 0, zb2); g.wall(-wx, wx, 0, 24, op, 0, R.stone, MAT.MASONRY, 0.5); g.pop();
  g.quad([-wx, yb, zb2], [wx, yb, zb2], [wx, 0, zb2], [-wx, 0, zb2], R.stone, MAT.ARCADE, bay);
  g.quad([-wx, 24, zb2], [wx, 24, zb2], [wx, yt, zb2], [-wx, yt, zb2], R.stone, MAT.ARCADE, bay);
  g.push(); g.translate(0, 0, za2); g.rotY(Math.PI); g.wall(-wx, wx, 0, 24, op, 0, R.stone, MAT.MASONRY, 0.5); g.pop();
  g.quad([wx, yb, za2], [-wx, yb, za2], [-wx, 0, za2], [wx, 0, za2], R.stone, MAT.ARCADE, bay);
  g.quad([wx, 24, za2], [-wx, 24, za2], [-wx, yt, za2], [wx, yt, za2], R.stone, MAT.ARCADE, bay);
  const deck = (y, z, w) => {
    g.box(-wx, y - 1.4, z - w, wx, y, z + w, R.pave, MAT.MASONRY, 0.5);
    g.box(-wx, y, z - w, wx, y + 1, z - w + 0.3, R.trim, MAT.SMOOTH);
    g.box(-wx, y, z + w - 0.3, wx, y + 1, z + w, R.trim, MAT.SMOOTH);
    g.box(-0.3, y + 1, z - 0.3, 0.3, y + 1.7, z + 0.3, WARM, MAT.EMISSIVE, 2.4);
    const p = g.pt(0, y + 1.4, z);
    R.glow(p[0], p[1], p[2], 3.5, mulc(WARM, 0.7));
    if (Math.abs(y) < 120) R.crowd(g.pt(-wx + 1, y + 0.03, z), g.pt(wx - 1, y + 0.03, z), rng.i(1, 3), w * 0.5);
  };
  g.box(-hw, -1.4, zb2, hw, 0, za2, R.pave, MAT.MASONRY, 0.5);
  for (const s2 of [-1, 1]) g.box(s2 * hw - 0.3, 0, zb2, s2 * hw + 0.3, 1.1, za2, R.trim, MAT.SMOOTH);
  for (let y = yb + 20; y < yt - 20; y += rng.r(18, 46)) if (Math.abs(y - 6) > 26) deck(y, rng.r(-wd + 3, wd - 3), rng.r(1.2, 2.4));
  const lc = [0.85, 0.9, 1.0];
  g.quad([-wx, yt, zb2], [wx, yt, zb2], [wx, yt, za2], [-wx, yt, za2], lc, MAT.EMISSIVE, 2.2);
  const c = g.pt(0, 0, 0), rr = Math.min(wx, wd);
  R.spot([c[0], yt, c[2]], [0.03, -1, 0.02], rr * 0.8, 0.02, mulc(lc, 2.0));
  R.beam([c[0], yt - 2, c[2]], [0.03, -1, 0.02], rr * 0.7, rr * 0.9, yt - yb, lc, 0.2);
  R.flock(c[0], rng.r(30, 90), c[2], rr * 0.7, rng.i(4, 10));
  R.fog[3] = 1 / rng.r(380, 520);
  R.fogUp = [1.15, 1.18, 1.22];
}

export function* vault(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  mood(R, 'dark');
  R.ambS = mulc(R.ambS, 3.2);
  R.ambG = mulc(R.ambG, 3);
  R.fog[3] *= 0.6;
  R.noGlance = true;
  const climb = rng.chance(0.5);
  const L = rng.r(90, 170);
  // a level tunnel is cut through by a light-well: a shaft with no visible top or bottom
  const well = !climb && R.serial > 0, zw = -L * rng.r(0.4, 0.6), wd = rng.r(12, 18), wx = rng.r(14, 26);
  const dy = climb ? rng.sign() * rng.r(0.25, 0.5) * (L - 50) : 0;
  R.exit = [0, dy, -L];
  R.speed = 13;
  const hw = PORTAL.hw, sp = PORTAL.spring;
  R.plain = !well;
  const pts = [[0, 0, 0], [0, 0, -25], [0, dy, -L + 25], [0, dy, -L]];
  if (!well) g.sweep(tunnelProfile(hw, sp), pts, R.stone, MAT.MASONRY, 0.5);
  else {
    g.sweep(tunnelProfile(hw, sp), [[0, 0, 0], [0, 0, zw + wd]], R.stone, MAT.MASONRY, 0.5);
    g.sweep(tunnelProfile(hw, sp), [[0, 0, zw - wd], [0, 0, -L]], R.stone, MAT.MASONRY, 0.5);
    g.push();
    g.translate(0, 0, zw);
    lightWell(R, hw, sp, wd, wx);
    g.pop();
  }
  const yAt = (z) => (z > -25 ? 0 : z < -L + 25 ? dy : (dy * (-z - 25)) / (L - 50));
  // steps
  if (climb) {
    const n = Math.round(Math.abs(dy) / 0.45), run = (L - 50) / n;
    for (let i = 0; i < n; i++) {
      const top = dy > 0 ? (dy * (i + 1)) / n : (dy * i) / n;
      g.box(-hw, top - 1, -25 - (i + 1) * run, hw, top, -25 - i * run, R.pave, MAT.SMOOTH, 0, { skip: 'px,nx,ny' });
    }
  }
  yield;
  // ribs and sconces
  let side = 1;
  for (let z = -12; z > -L + 6; z -= 12) {
    if (well && Math.abs(z - zw) < wd + 7) continue;
    const y = yAt(z);
    g.box(-hw, y - 1, z - 0.7, -hw + 0.8, y + sp, z + 0.7, R.trim, MAT.MASONRY);
    g.box(hw - 0.8, y - 1, z - 0.7, hw, y + sp, z + 0.7, R.trim, MAT.MASONRY);
    g.arch(-hw + 0.8, hw - 0.8, y + sp, hw - 0.8, y + sp + hw + 1, z - 0.7, z + 0.7, R.trim, MAT.MASONRY, 0, 10);
    if (!climb && Math.round(z / 12) % 2 !== 0 && z - 6 > -L + 16 && !(well && Math.abs(z - 6 - zw) < wd + 9) && rng.chance(0.75)) tunnelLife(R, 0, z - 6, rng.sign());
    if (Math.round(z / 12) % 2 === 0) {
      const zz = z + 6, yy = yAt(zz) + 5.2, x = side * (hw - 0.5);
      g.box(x - 0.3, yy - 0.3, zz - 0.3, x + 0.3, yy + 0.5, zz + 0.3, WARM, MAT.EMISSIVE, 2.5);
      R.glow(x - side * 0.4, yy, zz, 4, mulc(WARM, 0.8));
      R.light(x - side * 1.5, yy, zz, mulc(WARM, 1.1), 22);
      side = -side;
    }
  }
  // a few travellers
  const n = rng.i(2, 7);
  for (let k = 0; k < n; k++) {
    const z0 = rng.r(-30, -L + 30), z1 = z0 + rng.sign() * rng.r(10, 40), x = rng.r(-4.5, 4.5);
    R.walk([x, yAt(z0) + 0.05, z0], [x, yAt(Math.max(-L + 26, Math.min(-26, z1))) + 0.05, Math.max(-L + 26, Math.min(-26, z1))]);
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
  R.fog[3] = 1 / rng.r(350, 600);
  const L = rng.r(260, 480), hw = rng.r(5.5, 9), H = rng.r(140, 320);
  R.exit = [0, 0, -L];
  R.speed = 10;
  R.ambS = mulc(R.ambS, R.moodKind === 'dusk' ? 3.2 : 1.7);
  R.ambG = mulc(R.ambG, R.moodKind === 'dusk' ? 2.6 : 1.3);
  shell(R, { x0: -hw, x1: hw, y0: 0, y1: H, L, bay: rng.r(5, 8), ceil: false });
  // slot of light overhead
  g.quad([-hw, H, -L + TH], [hw, H, -L + TH], [hw, H, -TH], [-hw, H, -TH], mixc(R.fog, [1, 0.95, 0.85], 0.7), MAT.EMISSIVE, 1.6);
  R.keyDir = [0.05, 1, 0.1];
  R.keyCol = mulc([0.7, 0.72, 0.75], 0.5);
  yield;
  // bridges, balconies, cloth: all above the height the eye drifts up to
  const camHi = rng.r(6, 16);
  const cloths = [[0.62, 0.2, 0.15], [0.75, 0.7, 0.58], [0.2, 0.3, 0.45], [0.7, 0.55, 0.2]];
  for (let z = -TH - 12; z > -L + TH + 12; z -= rng.r(9, 22)) {
    const kind = rng.f();
    const y = rng.r(camHi + (kind < 0.4 ? 9 + hw * 0.5 : 7), H * 0.8);
    if (kind < 0.4) {
      const t = rng.r(0.8, 2), d = rng.r(1.5, 3.5);
      g.box(-hw, y - t, z - d, hw, y, z + d, R.stone, MAT.MASONRY);
      g.arch(-hw, hw, y - t - hw * 0.5, hw * 0.5, y - t, z - d, z + d, R.stone, MAT.MASONRY, 0, 8);
      g.box(-hw, y, z - d, hw, y + 1, z - d + 0.3, R.trim, MAT.SMOOTH);
      g.box(-hw, y, z + d - 0.3, hw, y + 1, z + d, R.trim, MAT.SMOOTH);
      if (y < 90) R.crowd([-hw + 1, y + 1.02, z], [hw - 1, y + 1.02, z], rng.i(1, 3), d * 0.5);
      R.glow(0, y + 2.5, z, 3.5, mulc(WARM, 0.6));
    } else if (kind < 0.75) {
      const s = rng.sign(), w = rng.r(3, 9), d = rng.r(1.2, 2.4);
      g.box(s * hw - (s > 0 ? d : 0), y - 0.5, z - w / 2, s * hw + (s < 0 ? d : 0), y, z + w / 2, R.trim, MAT.SMOOTH);
      g.box(s * (hw - d) - 0.1, y, z - w / 2, s * (hw - d) + 0.1, y + 1, z + w / 2, R.dark, MAT.SMOOTH);
      R.glow(s * (hw - 0.6), y + 2.2, z, 3, mulc(WARM, 0.7));
    } else {
      // washing line or banner across the street
      const y2 = y + rng.r(-2, 2), sag = rng.r(0.5, 1.5);
      const n = rng.i(3, 7);
      for (let k = 0; k < n; k++) {
        const x = lerp(-hw + 0.8, hw - 0.8, (k + 0.5) / n), ww = (2 * hw - 1.6) / n * 0.4;
        const yy = lerp(y, y2, (k + 0.5) / n) - sag * (1 - Math.pow((2 * (k + 0.5)) / n - 1, 2));
        panel(g, [x - ww, yy - rng.r(1, 2.4), z], [x + ww, yy - rng.r(1, 2.4), z], [x + ww, yy, z], [x - ww, yy, z], rng.pick(cloths));
      }
      g.box(-hw, y - 0.03, z - 0.03, hw, y + 0.03, z + 0.03, [0.15, 0.13, 0.1], MAT.SMOOTH);
    }
  }
  yield;
  // street life
  for (let z = -TH - 6; z > -L + TH + 6; z -= rng.r(14, 30)) {
    const s = rng.sign(), x = s * (hw - 0.7);
    g.box(x - 0.25, 3.6, z - 0.25, x + 0.25, 4.3, z + 0.25, WARM, MAT.EMISSIVE, 2.4);
    g.box(x - 0.08 + s * 0.3, 3.9, z - 0.06, x + s * 0.7, 4.0, z + 0.06, [0.1, 0.09, 0.08], MAT.SMOOTH);
    R.glow(x - s * 0.3, 4, z, 4, mulc(WARM, 0.8));
    R.light(x - s * 1.5, 4.2, z, mulc(WARM, 1.0), 20);
    // stall or doorway step
    if (rng.chance(0.5)) {
      const sx = -s * (hw - 1.4), w = rng.r(2, 4);
      g.box(sx - 1.2, 0, z - w / 2 - 8, sx + 1.2, 1, z + w / 2 - 8, R.wood, MAT.WOOD);
      panel(g, [sx - 1.6, 2.6, z - w / 2 - 8.3], [sx + 1.6, 3.2, z - w / 2 - 8.3], [sx + 1.6, 3.2, z + w / 2 - 7.7], [sx - 1.6, 2.6, z + w / 2 - 7.7], rng.pick(cloths));
    }
  }
  R.crowd([0, 0.03, -TH - 4], [0, 0.03, -L + TH + 4], Math.round(L / 9), hw - 1.2);
  R.flock(0, H * 0.35, -L / 2, 30, rng.i(6, 16));
  enter(R);
  R.way(0, rng.r(3.2, 4.5), -L * 0.3, { pitch: 0.1 });
  R.way(0, camHi, -L * 0.6, { pitch: 0.22 });
  leave(R);
}

// Something against a tunnel wall, so a passage is a street and not a pipe:
// a stall with its keeper, stacked goods, a lit doorway or people on a bench.
// The wall stands at local x = sd * hw in the current frame.
function tunnelLife(R, y, z, sd) {
  const g = R.g, rng = R.rng, hw = PORTAL.hw, w = (a, b) => [Math.min(sd * a, sd * b), Math.max(sd * a, sd * b)];
  const kind = rng.i(0, 3);
  if (kind === 0) {
    const [xa, xb] = w(hw - 0.3, hw - 1.7), [aa, ab] = w(hw - 0.2, hw - 2.3);
    g.box(xa, y, z - 1.7, xb, y + 1, z + 1.7, R.wood, MAT.WOOD);
    for (let k = 0; k < 4; k++) g.box(xa + 0.2, y + 1, z - 1.5 + k * 0.8, xa + 0.2 + rng.r(0.4, 0.9), y + 1 + rng.r(0.2, 0.6), z - 1 + k * 0.8, mixc(R.trim, [0.7, 0.4, 0.2], rng.f()), MAT.SMOOTH);
    g.box(aa, y + 3.1, z - 2.1, ab, y + 3.25, z + 2.1, rng.pick([[0.62, 0.26, 0.2], [0.7, 0.55, 0.28], [0.3, 0.38, 0.5]]), MAT.SMOOTH);
    for (const dz of [-2, 2]) g.box(sd * (hw - 2.2) - 0.07, y, z + dz - 0.07, sd * (hw - 2.2) + 0.07, y + 3.1, z + dz + 0.07, R.wood, MAT.WOOD);
    R.crowd(g.pt(sd * (hw - 2.7), y + 0.03, z - 1), g.pt(sd * (hw - 2.7), y + 0.03, z + 1), rng.i(1, 3), 0.3);
  } else if (kind === 1) {
    for (let k = 0, n = rng.i(3, 6); k < n; k++) {
      const s2 = rng.r(0.7, 1.2), zz = z + rng.r(-2, 2), up = rng.chance(0.3) ? s2 : 0, [xa, xb] = w(hw - 0.3, hw - 0.3 - s2);
      g.box(xa, y + up, zz - s2 / 2, xb, y + up + s2, zz + s2 / 2, mulc(R.wood, rng.r(0.9, 1.3)), MAT.WOOD);
    }
    g.cyl(sd * (hw - 1.1), y, z + 2.8, 0.55, 0.55, y + 1.3, 8, R.wood, MAT.WOOD);
  } else if (kind === 2) {
    const [xa, xb] = w(hw - 0.05, hw - 0.5), [ea, eb] = w(hw - 0.5, hw - 0.58);
    g.box(xa, y, z - 1.5, xb, y + 4.6, z + 1.5, R.trim, MAT.MASONRY);
    g.box(ea, y, z - 0.9, eb, y + 3.6, z + 0.9, WARM, MAT.EMISSIVE, 1.6);
    const lp = g.pt(sd * (hw - 2), y + 2.4, z);
    R.light(lp[0], lp[1], lp[2], mulc(WARM, 1.2), 14);
    if (rng.chance(0.6)) R.crowd(g.pt(sd * (hw - 1.6), y + 0.03, z - 1.8), g.pt(sd * (hw - 1.6), y + 0.03, z + 1.8), rng.i(1, 2), 0.2);
  } else {
    const [xa, xb] = w(hw - 0.3, hw - 1.1);
    g.box(xa, y + 0.5, z - 2, xb, y + 0.7, z + 2, R.trim, MAT.SMOOTH);
    for (const dz of [-1.7, 1.7]) g.box(xa, y, z + dz - 0.2, xb, y + 0.5, z + dz + 0.2, R.trim, MAT.MASONRY);
    R.crowd(g.pt(sd * (hw - 1.5), y + 0.03, z - 1.5), g.pt(sd * (hw - 1.5), y + 0.03, z + 1.5), rng.i(2, 3), 0.2);
  }
}

// A square chamber where a tunnel turns: tall, lit from a lantern in its roof,
// with a figure standing against the wall the traveller walks toward.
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
    g.box(-C, 23.2, 0, C, 24.4, 0.7, R.trim, MAT.SMOOTH);
    for (const s2 of [-1, 1]) g.box(s2 * C - (s2 > 0 ? 1.4 : 0), 0, 0, s2 * C + (s2 < 0 ? 1.4 : 0), H, 1.4, R.trim, MAT.MASONRY);
    if (!isOpen && Math.abs(th - statueAt) < 0.01) {
      const b = g.pt(0, 0, 2.6);
      g.pop();
      // what the traveller walks toward is never the same thing twice running
      const what = rng.i(0, 4);
      if (what === 0) colossus(R, b[0], y, b[2], rng.r(13, 18), th);
      else if (what === 1) {
        g.cyl(b[0], y, b[2], 2.6, 2.6, y + 1, 10, R.trim, MAT.MASONRY);
        tree(R, b[0], y + 1, b[2], 0.55);
      } else if (what === 2) {
        g.cyl(b[0], y, b[2], 3, 3.2, y + 0.9, 12, R.trim, MAT.MASONRY);
        g.cyl(b[0], y + 0.9, b[2], 0.5, 0.7, y + 3.4, 8, R.trim, MAT.SMOOTH);
        g.cyl(b[0], y + 3.4, b[2], 1.6, 0.4, y + 3.8, 10, R.trim, MAT.SMOOTH);
        R.crowd([b[0] - 2, y + 0.03, b[2] + 3.6], [b[0] + 2, y + 0.03, b[2] + 3.6], rng.i(2, 4), 0.8);
      } else if (what === 3) {
        blocks(R, b[0], y, b[2], rng.i(4, 7));
        scaffold(R, b[0], y, b[2] - 0.5, 4, 3, rng.r(8, 14));
      } else {
        banner(R, b[0], y + rng.r(16, 22), b[2] - 2.2, 5, rng.r(9, 13), th);
        g.box(b[0] - 3, y, b[2] - 1.6, b[0] + 3, y + 1.1, b[2] + 1, R.wood, MAT.WOOD);
        g.box(b[0] - 3.2, y + 3, b[2] - 1.8, b[0] + 3.2, y + 3.3, b[2] + 1.6, [0.6, 0.3, 0.22], MAT.SMOOTH);
        for (const sx2 of [-3, 3]) g.box(b[0] + sx2 - 0.12, y, b[2] + 1.2, b[0] + sx2 + 0.12, y + 3, b[2] + 1.44, R.wood, MAT.WOOD);
        R.crowd([b[0] - 3, y + 0.03, b[2] + 3], [b[0] + 3, y + 0.03, b[2] + 3], rng.i(2, 5), 0.8);
      }
    } else g.pop();
  }
  g.quad([cx - C, y, cz + C], [cx + C, y, cz + C], [cx + C, y, cz - C], [cx - C, y, cz - C], R.pave, MAT.MASONRY, 0.5);
  g.quad([cx - C, y + H, cz - C], [cx + C, y + H, cz - C], [cx + C, y + H, cz + C], [cx - C, y + H, cz + C], R.dark, MAT.MASONRY, 0.5);
  const lc = [0.9, 0.93, 1.0], r = C * 0.42, t = y + H;
  g.quad([cx - r, t - 0.05, cz - r], [cx + r, t - 0.05, cz - r], [cx + r, t - 0.05, cz + r], [cx - r, t - 0.05, cz + r], lc, MAT.EMISSIVE, 2.4);
  R.spot([cx, t, cz], [0.02, -1, 0.02], r * 1.3, 0.05, mulc(lc, 1.8));
  R.beam([cx, t - 0.5, cz], [0.02, -1, 0.02], r, r * 1.4, H, lc, 0.3);
  R.light(cx, y + H * 0.6, cz, mulc(lc, 0.7), C * 3, 400);
}

// A dog-leg that also shifts the path toward or away from the skin: three
// ribbed runs, a chamber at each turn, and a light-well across the middle.
export function* gallery(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  mood(R, 'dark');
  R.ambS = mulc(R.ambS, 4);
  R.ambG = mulc(R.ambG, 3.5);
  R.fog[3] *= 0.5;
  R.noGlance = true;
  const L = rng.r(100, 150);
  let dx = driftX(R, 110);
  if (R.def.toSkin) dx = Math.min(rng.r(160, 300), -140 - R.ex);
  // always long enough across to hold a light-well
  if (Math.abs(dx) < 96) {
    const lo = -BAND + 200 - R.ex, hi = -140 - R.ex, sg = dx < 0 ? -1 : 1;
    dx = sg * 96 >= lo && sg * 96 <= hi ? sg * 96 : -sg * 96 >= lo && -sg * 96 <= hi ? -sg * 96 : sg * Math.max(30, Math.abs(dx));
  }
  R.exit = [dx, 0, -L];
  R.speed = 13;
  const hw = PORTAL.hw, sp = PORTAL.spring;
  const zc = -L / 2, sign = Math.sign(dx) || 1, C = 11;
  const wd = rng.r(10, 14), wx = rng.r(14, 26), mx = dx / 2;
  const well = Math.abs(dx) > 2 * (wd + C + 9);
  const rooms = Math.abs(dx) > 2 * C + 10;
  R.plain = !well && !rooms;
  const prof = tunnelProfile(hw, sp), tube = (pts) => g.sweep(prof, pts, R.stone, MAT.MASONRY, 0.5);
  if (!rooms) tube([[0, 0, 0], [0, 0, zc], [dx, 0, zc], [dx, 0, -L]]);
  else {
    tube([[0, 0, 0], [0, 0, zc + C]]);
    if (well) {
      tube([[sign * C, 0, zc], [mx - sign * wd, 0, zc]]);
      tube([[mx + sign * wd, 0, zc], [dx - sign * C, 0, zc]]);
      g.push();
      g.translate(mx, 0, zc);
      g.rotY(sign < 0 ? Math.PI / 2 : -Math.PI / 2);
      lightWell(R, hw, sp, wd, wx);
      g.pop();
    } else tube([[sign * C, 0, zc], [dx - sign * C, 0, zc]]);
    tube([[dx, 0, zc - C], [dx, 0, -L]]);
    // wall angles: 0 is the far (-z) side, PI the near side, -PI/2 the +x side, PI/2 the -x side
    const toward = sign > 0 ? -Math.PI / 2 : Math.PI / 2;
    rotunda(R, 0, zc, C, [Math.PI, toward], 0);
    rotunda(R, dx, zc, C, [-toward, 0], toward);
  }
  const E = rooms ? C : hw; // how far each turn reaches along the runs
  const inWell = (x) => well && Math.abs(x - mx) < wd + 4;
  yield;
  let side = 1;
  const lampAt = (x, z, nx, nz) => {
    g.box(x - 0.3, 5, z - 0.3, x + 0.3, 5.8, z + 0.3, WARM, MAT.EMISSIVE, 2.5);
    R.glow(x + nx * 0.5, 5.4, z + nz * 0.5, 4, mulc(WARM, 0.8));
    R.light(x + nx * 1.5, 5.4, z + nz * 1.5, mulc(WARM, 1.1), 22);
  };
  // ribs give the three runs a rhythm
  const rib = (x, z, alongX) => {
    g.push();
    g.translate(x, 0, z);
    if (alongX) g.rotY(Math.PI / 2);
    g.box(-hw, 0, -0.7, -hw + 0.8, sp, 0.7, R.trim, MAT.MASONRY);
    g.box(hw - 0.8, 0, -0.7, hw, sp, 0.7, R.trim, MAT.MASONRY);
    g.arch(-hw + 0.8, hw - 0.8, sp, hw - 0.8, sp + hw + 1, -0.7, 0.7, R.trim, MAT.MASONRY, 0, 10);
    g.pop();
  };
  for (let z = -8; z > zc + E + 3; z -= 12) rib(0, z, false);
  for (let x = sign * (E + 5); Math.abs(x) < Math.abs(dx) - E - 3; x += sign * 12) if (!well || Math.abs(x - mx) > wd + 3) rib(x, zc, true);
  for (let z = zc - E - 5; z > -L + 6; z -= 12) rib(dx, z, false);
  for (let z = -14; z > zc + E + 4; z -= 14) { lampAt(side * (hw - 0.4), z, -side, 0); side = -side; }
  for (let z = -21; z > zc + E + 8; z -= 14) if (rng.chance(0.7)) tunnelLife(R, 0, z, rng.sign());
  for (let z = zc - E - 13; z > -L + 12; z -= 14) if (rng.chance(0.7)) { g.push(); g.translate(dx, 0, 0); tunnelLife(R, 0, z, rng.sign()); g.pop(); }
  for (let x = sign * (E + 6); Math.abs(x) < Math.abs(dx) - E - 4; x += sign * 14) { if (inWell(x)) continue; lampAt(x, zc + side * (hw - 0.4), 0, -side); side = -side; }
  for (let z = zc - E - 6; z > -L + 8; z -= 14) { lampAt(dx + side * (hw - 0.4), z, -side, 0); side = -side; }
  // niches with statues along the cross run
  for (let x = sign * (E + 18); Math.abs(x) < Math.abs(dx) - E - 8; x += sign * 24) {
    if (inWell(x)) continue;
    g.box(x - 1.2, 0, zc - hw + 0.2, x + 1.2, 1.6, zc - hw + 2.2, R.trim, MAT.MASONRY);
    g.box(x - 0.6, 1.6, zc - hw + 0.6, x + 0.6, 6.2, zc - hw + 1.6, R.dark, MAT.SMOOTH);
    g.box(x - 0.45, 6.2, zc - hw + 0.7, x + 0.45, 7.2, zc - hw + 1.5, R.dark, MAT.SMOOTH);
  }
  R.crowd([0, 0.03, -6], [0, 0.03, zc + 4], rng.i(1, 4), 4);
  if (!well) R.crowd([0, 0.03, zc], [dx, 0.03, zc], rng.i(2, 6), 4);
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
  R.fog[3] = 1 / rng.r(900, 1500);
  if (rng.chance(0.6)) { R.fogUp = [1.5, 1.45, 1.35]; R.fogDn = [0.2, 0.19, 0.22]; }
  else { R.fogUp = [0.35, 0.35, 0.4]; R.fogDn = [1.3, 0.95, 0.6]; }
  const L = rng.r(230, 400), Wv = rng.r(240, 460), DEEP = 2600;
  const hw = PORTAL.hw, sp = PORTAL.spring;
  const dy = rng.chance(0.4) ? rng.sign() * rng.r(12, 30) : 0;
  R.exit = [0, dy, -L];
  R.speed = 11;
  const zs = -TH - 30, ze = -L + TH + 30;
  const yAt = (z) => (dy === 0 ? 0 : z > zs ? 0 : z < ze ? dy : (dy * (zs - z)) / (zs - ze));
  const P = [[0, 0, 0], [0, 0, zs], [0, dy, ze], [0, dy, -L]];
  const prof = [[hw, 0], [hw, sp]];
  for (let k = 1; k <= 10; k++) prof.push([hw * Math.cos((Math.PI * k) / 10), sp + hw * Math.sin((Math.PI * k) / 10)]);
  g.sweep(prof, P, R.stone, MAT.MASONRY, 0.5);
  g.sweep([[-hw, 0], [hw, 0]], P, R.pave, MAT.MASONRY, 0.5);
  // arcade wall on the void side, in runs that step with the floor
  const xv = -hw, depth = 1.8;
  const bayW = rng.r(8, 11);
  g.push();
  g.translate(xv, 0, 0);
  g.rotY(Math.PI / 2);
  let u = 0;
  while (u < L - 0.01) {
    const u1 = Math.min(L, u + bayW), zm = -(u + u1) / 2, y = yAt(zm), yn = yAt(-u1 - bayW / 2);
    const solid = u < TH + 2 || u1 > L - TH - 2;
    const lo = Math.min(yAt(-u), yAt(-u1)) - 1, hi = Math.max(yAt(-u), yAt(-u1)) + sp + 0.2;
    g.wall(u, u1, lo, hi, solid ? [] : [{ a: u + 0.9, b: u1 - 0.9, sill: y + 1.2, spring: y + 7.4, arch: true }], depth, R.stone, MAT.MASONRY, 0.5, null, R.trim);
    if (!solid) {
      g.box(u + 0.7, y + 1.2, -depth - 0.3, u1 - 0.7, y + 1.45, 0.3, R.trim, MAT.SMOOTH);
      if (rng.chance(0.25)) {
        const a = g.pt(u + 3, y + 0.03, 1.6), b = g.pt(u1 - 3, y + 0.03, 1.6);
        R.walk(a, b, { speed: 0.01 });
      }
    }
    void yn;
    u = u1;
  }
  g.pop();
  yield;
  // the void beyond
  const vx1 = xv - depth, vx0 = vx1 - Wv, za = -TH, zb = -L + TH, bay = rng.r(14, 28);
  g.quad([vx0, -DEEP, za], [vx0, -DEEP, zb], [vx0, DEEP, zb], [vx0, DEEP, za], R.stone, MAT.ARCADE, bay);
  g.quad([vx0, -DEEP, zb], [vx1, -DEEP, zb], [vx1, DEEP, zb], [vx0, DEEP, zb], R.stone, MAT.ARCADE, bay);
  g.quad([vx1, -DEEP, za], [vx0, -DEEP, za], [vx0, DEEP, za], [vx1, DEEP, za], R.stone, MAT.ARCADE, bay);
  const lc = mixc(R.fog, [1, 0.96, 0.86], 0.6);
  const top = R.fogUp[0] > 1;
  R.keyDir = top ? [-0.5, 0.8, 0.1] : [-0.5, -0.8, 0.1];
  R.keyCol = mulc(top ? lc : WARM, 0.35);
  if (top) {
    R.spot([(vx0 + vx1) / 2, 1500, -L / 2], [0.04, -1, 0.02], Wv * 0.3, 0.02, mulc(lc, 0.8));
    R.beam([(vx0 + vx1) / 2, 1400, -L / 2], [0.04, -1, 0.02], Wv * 0.26, Wv * 0.34, 2600, lc, 0.16);
  }
  const nb = rng.i(5, 11);
  for (let k = 0; k < nb; k++) {
    const y = rng.sign() * rng.r(30, 900), w = rng.r(6, 14);
    if (rng.chance(0.6)) {
      const x = rng.r(vx0 + 30, vx1 - 30);
      span(R, x, za, x, zb, y, w, { spans: rng.i(1, 3), people: Math.abs(y) < 250 ? 4 : 0 });
    } else {
      const z = rng.r(zb + 30, za - 30);
      if (Math.abs(y) < 40) continue;
      span(R, vx0, z, vx1, z, y, w, { spans: rng.i(1, 3), people: Math.abs(y) < 250 ? 4 : 0 });
    }
  }
  yield;
  for (let y = -1500 + rng.r(0, 80); y < 1500; y += rng.r(70, 190)) {
    const d = rng.r(3, 8), t = rng.r(1.2, 3);
    g.box(vx0, y - t, zb, vx0 + d, y, za, R.trim, MAT.MASONRY, 0, { skip: 'nx' });
    if (Math.abs(y) < 260) R.crowd([vx0 + d * 0.5, y + 0.03, zb + 8], [vx0 + d * 0.5, y + 0.03, za - 8], rng.i(1, 5), d * 0.3);
  }
  for (let k = 0; k < 1400; k++) {
    const y = (rng.f() - 0.5) * 2 * 1800 * Math.sqrt(rng.f()), s = rng.i(0, 2);
    const p = s === 0 ? [vx0 + 1, rng.r(zb, za)] : s === 1 ? [rng.r(vx0, vx1), za - 1] : [rng.r(vx0, vx1), zb + 1];
    R.glow(p[0], y, p[1], rng.r(4, 7), mulc(WARM, rng.r(0.4, 0.8)));
  }
  for (let k = 0; k < 4; k++) R.flock(rng.r(vx0 + 60, vx1 - 60), rng.r(-120, 120), rng.r(zb + 40, za - 40), rng.r(30, 80), rng.i(8, 24));
  // lamps on the closed side, travellers
  for (let z = -16; z > -L + 10; z -= 30) {
    const y = yAt(z) + 5;
    g.box(hw - 0.6, y, z - 0.3, hw - 0.05, y + 0.7, z + 0.3, WARM, MAT.EMISSIVE, 2.4);
    R.glow(hw - 0.9, y + 0.3, z, 4, mulc(WARM, 0.8));
    R.light(hw - 2, y + 0.3, z, mulc(WARM, 0.9), 20);
  }
  if (dy !== 0) {
    const n = Math.round(Math.abs(dy) / 0.4), run = (zs - ze) / n;
    for (let i = 0; i < n; i++) {
      const topY = dy > 0 ? (dy * (i + 1)) / n : (dy * i) / n;
      g.box(-hw, topY - 0.8, zs - (i + 1) * run, hw, topY, zs - i * run, R.pave, MAT.SMOOTH, 0, { skip: 'px,nx,ny' });
    }
  }
  for (let k = 0; k < rng.i(3, 9); k++) {
    const z0 = rng.r(-12, -L + 40), z1 = Math.max(-L + 12, z0 - rng.r(10, 60)), x = rng.r(-3, 4.5);
    R.walk([x, yAt(z0) + 0.05, z0], [x, yAt(z1) + 0.05, z1]);
  }
  const sd = rng.r(0.75, 1.1);
  R.way(0, PORTAL.eye, 0);
  R.way(0, PORTAL.eye, -TH - 6, { step: 16 });
  R.way(-3, yAt(lerp(zs, ze, 0.25)) + 4.4, lerp(zs, ze, 0.25), { step: 16, yaw: sd * 0.5, pitch: -0.08 });
  R.way(-3.4, yAt(lerp(zs, ze, 0.55)) + 4.6, lerp(zs, ze, 0.55), { step: 16, yaw: sd * 0.7, pitch: 0.1 });
  R.way(-3, yAt(lerp(zs, ze, 0.8)) + 4.4, lerp(zs, ze, 0.8), { step: 16, yaw: sd * 0.55, pitch: 0.22 });
  R.way(0, dy + PORTAL.eye, -L + TH + 6, { step: 16 });
  R.way(0, dy + PORTAL.eye, -L);
}
