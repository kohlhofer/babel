// The hall of stairs: flights that climb the floor, the walls and the
// ceiling alike, each with its own idea of which way is down.
import { MAT } from '../geo.js';
import { mulc, mixc, clamp, lerp } from '../rng.js';
import { TH, WARM, palette, mood, shell, road, fitX, driftX } from './common.js';
import { oculus } from './hall.js';

// One flight between two landings on piers, standing on the local y=0 plane,
// running toward local -z.
function unit(R, o) {
  const g = R.g, rng = R.rng;
  const { w, h1, h2, l1, run, l2 } = o;
  const hw = w / 2, c = R.stone, t = R.trim;
  const zA = -l1, zB = -l1 - run, zC = zB - l2;
  // landings on blocks, each pierced by an arch
  for (const [za, zb, h] of [[0, zA, h1], [zB, zC, h2]]) {
    g.box(-hw, h - 1.4, zb, hw, h, za, R.pave, MAT.MASONRY);
    const pw = Math.min(2.2, hw * 0.35);
    if (h > 9) {
      g.box(-hw + 0.6, 0, zb + 0.6, -hw + 0.6 + pw, h - 1.4, za - 0.6, c, MAT.MASONRY);
      g.box(hw - 0.6 - pw, 0, zb + 0.6, hw - 0.6, h - 1.4, za - 0.6, c, MAT.MASONRY);
      const r = hw - 0.6 - pw;
      g.arch(-r, r, h - 1.4 - r - 1, r, h - 1.4, zb + 0.6, za - 0.6, c, MAT.MASONRY, 0, 8);
    } else if (h > 1.5) g.box(-hw + 0.6, 0, zb + 0.6, hw - 0.6, h - 1.4, za - 0.6, c, MAT.MASONRY);
    // corner posts
    for (const sx of [-1, 1]) for (const zz of [za - 0.5, zb + 0.5]) g.box(sx * (hw - 0.4) - 0.4, h, zz - 0.4, sx * (hw - 0.4) + 0.4, h + 1.6, zz + 0.4, t, MAT.SMOOTH);
  }
  // the flight
  const dh = h2 - h1, n = Math.max(2, Math.round(Math.abs(dh) / 0.5));
  for (let i = 0; i < n; i++) {
    const top = h1 + (dh > 0 ? (dh * (i + 1)) / n : (dh * i) / n);
    g.box(-hw, top - 2.2, zA - ((i + 1) * run) / n, hw, top, zA - (i * run) / n, R.pave, MAT.SMOOTH, 0, { skip: 'px,nx' });
  }
  g.push();
  g.translate(0, h1, zA);
  g.rotX(Math.atan2(dh, run));
  const len = Math.hypot(run, dh);
  g.box(-hw - 0.5, -3, -len, -hw, 1.3, 0, c, MAT.MASONRY);
  g.box(hw, -3, -len, hw + 0.5, 1.3, 0, c, MAT.MASONRY);
  g.pop();
  // a doorway pavilion on the upper landing
  if (rng.chance(0.55)) {
    const h = Math.max(h1, h2), zz = h2 > h1 ? (zB + zC) / 2 : zA / 2, d = Math.min(l1, l2) * 0.3;
    g.box(-hw, h, zz - d, -hw + 1.2, h + 7, zz + d, c, MAT.MASONRY);
    g.box(hw - 1.2, h, zz - d, hw, h + 7, zz + d, c, MAT.MASONRY);
    g.arch(-hw + 1.2, hw - 1.2, h + 7 - (hw - 1.2), hw - 1.2, h + 8.5, zz - d, zz + d, c, MAT.MASONRY, 0, 8, true);
    g.box(-hw - 0.4, h + 8.5, zz - d - 0.4, hw + 0.4, h + 9.3, zz + d + 0.4, t, MAT.SMOOTH);
  }
  // people who agree with this flight about gravity
  const up = g.dir(0, 1, 0);
  const np = rng.i(0, 3);
  for (let k = 0; k < np; k++) {
    const x = rng.r(-hw + 1, hw - 1);
    const kind = rng.i(0, 2);
    if (kind === 0) R.walk(g.pt(x, h1 + 0.05, -0.8), g.pt(x, h1 + 0.05, zA + 0.5), { up });
    else if (kind === 1) R.walk(g.pt(x, h1 + 0.3, zA), g.pt(x, h2 + 0.3, zB), { up });
    else R.walk(g.pt(x, h2 + 0.05, zB - 0.5), g.pt(x, h2 + 0.05, zC + 0.8), { up });
  }
  if (rng.chance(0.4)) {
    const p = g.pt(hw - 0.4, h2 + 2.4, zB - 0.5);
    g.box(hw - 0.7, h2 + 1.6, zB - 0.8, hw - 0.1, h2 + 2.2, zB - 0.2, WARM, MAT.EMISSIVE, 2);
    R.glow(p[0], p[1], p[2], 4, mulc(WARM, 0.6));
  }
}

export function* stairhall(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  R.stone = mixc(R.stone, [0.8, 0.78, 0.72], 0.5);
  R.pave = mixc(R.pave, [0.82, 0.8, 0.75], 0.5);
  mood(R, rng.pick(['pale', 'haze', 'gold', 'pale', 'rose']));
  const W = rng.r(230, 360), H = rng.r(260, 420), L = rng.r(320, 480);
  const drop = rng.r(70, H * 0.5);
  let [x0, x1] = fitX(R, -W * rng.r(0.35, 0.65), 0);
  x1 = x0 + W;
  [x0, x1] = fitX(R, x0, x1);
  const y0 = -drop, y1 = H - drop;
  const za = -TH, zb = -L + TH;
  const dy = rng.sign() * rng.r(30, Math.min(90, drop - 20));
  const exX = clamp(driftX(R, 110), x0 + 40, x1 - 40);
  R.exit = [exX, dy, -L];
  R.speed = 12;
  shell(R, { x0, x1, y0, y1, L, bay: rng.r(9, 16) });
  R.keyDir = [0.3, 1, 0.25];
  R.keyCol = mulc(mixc(R.fog, [1, 1, 1], 0.5), 0.5);
  yield;

  // the traveller's own way: flights joined by landings, turning as it goes
  const zs = [za - 24, lerp(za, zb, 0.36), lerp(za, zb, 0.62), zb + 24];
  // the cross flight needs room to fall gently, or the eye skims the landing
  const need = Math.abs(dy) * 0.2 * 1.9 + 16;
  let mx = exX;
  if (Math.abs(exX) < Math.max(20, need)) {
    const sg = rng.sign(), m = rng.r(Math.max(30, need), Math.max(60, need + 20));
    mx = sg > 0 ? Math.min(m, x1 - 16) : Math.max(-m, x0 + 16);
  }
  const pts = [
    [0, 0, za], [0, 0, zs[0]],
    [0, dy * 0.4, zs[1] + 12],
    [0, dy * 0.4, zs[1] - 4, { yaw: Math.sign(mx) * 0.5, pitch: dy > 0 ? 0.3 : -0.35 }],
    [mx, dy * 0.6, zs[1] - 4, { pitch: -0.3 }],
    [mx, dy * 0.6, zs[2], { yaw: -Math.sign(mx) * 0.4, pitch: 0.35 }],
    [exX, dy, zs[3] + (exX === mx ? 0 : 0), { pitch: 0 }],
    [exX, dy, zb],
  ];
  if (exX !== mx) pts.splice(6, 0, [mx, dy, zs[3] + 30], [exX, dy, zs[3] + 30]);
  road(R, pts, { floorY: y0, width: 9, speed: 12, pier: 60, lamps: 50, people: 3 });
  R.ways.unshift({ p: [0, 5, 0], speed: 12, yaw: 0, pitch: 0, wander: 1 });
  R.way(exX, dy + 5, -L);
  yield;

  // everyone else's stairs
  const taken = [];
  const tryUnit = (place, hmax, attempts) => {
    for (let k = 0; k < attempts; k++) {
      const o = { w: rng.r(7, 13), l1: rng.r(8, 18), l2: rng.r(8, 18), run: rng.r(22, 70) };
      const a = rng.r(6, hmax * 0.6), b = clamp(a + rng.sign() * o.run * rng.r(0.4, 0.75), 3, hmax);
      o.h1 = a; o.h2 = b;
      g.push();
      place();
      g.rotY(rng.i(0, 3) * (Math.PI / 2));
      // world bounds of the unit
      const len = o.l1 + o.run + o.l2, top = Math.max(a, b) + 10;
      let bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const cx of [-o.w / 2 - 1, o.w / 2 + 1]) for (const cy of [0, top]) for (const cz of [0, -len]) {
        const p = g.pt(cx, cy, cz);
        for (let i = 0; i < 3; i++) { bb[i] = Math.min(bb[i], p[i]); bb[i + 3] = Math.max(bb[i + 3], p[i]); }
      }
      const inside = bb[0] > x0 + 1 && bb[3] < x1 - 1 && bb[1] > y0 - 0.5 && bb[4] < y1 + 0.5 && bb[2] > zb + 2 && bb[5] < za - 2;
      const free = inside && R.clearBox(bb[0], bb[1], bb[2], bb[3], bb[4], bb[5], 9) &&
        !taken.some((t) => bb[0] < t[3] + 2 && bb[3] > t[0] - 2 && bb[1] < t[4] + 2 && bb[4] > t[1] - 2 && bb[2] < t[5] + 2 && bb[5] > t[2] - 2);
      if (free) { unit(R, o); taken.push(bb); }
      g.pop();
    }
  };
  // the road's own piers occupy space too
  for (let k = 0; k < pts.length - 1; k++) {
    const A = pts[k], B = pts[k + 1];
    taken.push([Math.min(A[0], B[0]) - 6, y0, Math.min(A[2], B[2]) - 6, Math.max(A[0], B[0]) + 6, Math.max(A[1], B[1]) + 2, Math.max(A[2], B[2]) + 6]);
  }
  tryUnit(() => g.translate(rng.r(x0 + 20, x1 - 20), y0, rng.r(zb + 20, za - 20)), H * 0.55, 90);
  yield;
  tryUnit(() => { g.translate(rng.r(x0 + 20, x1 - 20), y1, rng.r(zb + 20, za - 20)); g.rotZ(Math.PI); }, H * 0.4, 50);
  yield;
  tryUnit(() => { g.translate(x0, rng.r(y0 + 30, y1 - 30), rng.r(zb + 30, za - 30)); g.rotZ(-Math.PI / 2); }, W * 0.35, 40);
  yield;
  tryUnit(() => { g.translate(x1, rng.r(y0 + 30, y1 - 30), rng.r(zb + 30, za - 30)); g.rotZ(Math.PI / 2); }, W * 0.35, 40);
  yield;

  const lightCol = mixc(R.fog, [1, 0.96, 0.88], 0.6);
  oculus(R, lerp(x0, x1, rng.r(0.3, 0.7)), y1, lerp(za, zb, rng.r(0.3, 0.7)), rng.r(16, 30), lightCol, 0.8);
  for (let k = 0; k < 2; k++) R.flock(rng.r(x0 + 60, x1 - 60), rng.r(y0 + 60, y1 - 60), rng.r(zb + 60, za - 60), rng.r(25, 50), rng.i(6, 14));
}
