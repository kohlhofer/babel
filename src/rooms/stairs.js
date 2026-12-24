// The hall of stairs: flights standing about the floor, flights climbing the
// walls on corbels to doors high up, and bridges from wall to wall.
import { MAT } from '../geo.js';
import { mixc, clamp, lerp } from '../rng.js';
import { TH, MAX, upward, PORTAL, palette, mood, shell, road, fitX, driftX } from './common.js';
import { VOID, ringArch, parapet } from './arch.js';
import { shack, leavings } from './ruin.js';
import { oculus } from './hall.js';
import { span } from './shaft.js';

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
      g.arch(-r, r, h - 1.4 - r - 1, r, h - 1.4, zb + 0.6, za - 0.6, c, MAT.MASONRY, 0, 10);
      ringArch(g, 0, h - 2.4 - r, r, r, 0.8, za - 0.6, 0.35, 11, t);
      for (const s of [-1, 1]) g.box(s > 0 ? r - 0.3 : -hw + 0.3, h - 2.8 - r, zb + 0.3, s > 0 ? hw - 0.3 : -r + 0.3, h - 2.4 - r, za - 0.3, t, MAT.SMOOTH);
      // somebody walled in the space under the landing and lived there
      if (o.floor && rng.chance(0.55)) { shack(R, 0, 0, (za + zb) / 2, 2 * r - 0.2, za - zb - 2.4, Math.min(h - 5 - r * 0.6, rng.r(3, 6.5)), 0, 0, { back: false }); leavings(R, 0, 0, za + 1.5, 2, 2); }
    } else if (h > 1.5) g.box(-hw + 0.6, 0, zb + 0.6, hw - 0.6, h - 1.4, za - 0.6, c, MAT.MASONRY);
    // corner posts
    for (const sx of [-1, 1]) for (const zz of [za - 0.5, zb + 0.5]) g.box(sx * (hw - 0.4) - 0.4, h, zz - 0.4, sx * (hw - 0.4) + 0.4, h + 1.6, zz + 0.4, t, MAT.SMOOTH);
  }
  // the flight
  const dh = h2 - h1, n = Math.max(2, Math.round(Math.abs(dh) / 0.19));
  for (let i = 0; i < n; i++) {
    const top = h1 + (dh > 0 ? (dh * (i + 1)) / n : (dh * i) / n);
    g.box(-hw, top - 2.2, zA - ((i + 1) * run) / n, hw, top, zA - (i * run) / n, R.pave, MAT.SMOOTH, 0, { skip: 'px,nx' });
  }
  for (const s of [-1, 1]) { g.push(); g.translate(0, h1, zA); parapet(R, s * (hw + 0.25), 0, run, dh / run, c, o.style, { base: -3, h: 1.2 }); g.pop(); }
  // a doorway pavilion on the upper landing
  if (rng.chance(0.55)) {
    const h = Math.max(h1, h2), zz = h2 > h1 ? (zB + zC) / 2 : zA / 2, d = Math.min(l1, l2) * 0.3;
    g.box(-hw, h, zz - d, -hw + 1.2, h + 7, zz + d, c, MAT.MASONRY);
    g.box(hw - 1.2, h, zz - d, hw, h + 7, zz + d, c, MAT.MASONRY);
    g.arch(-hw + 1.2, hw - 1.2, h + 7 - (hw - 1.2), hw - 1.2, h + 8.5, zz - d, zz + d, c, MAT.MASONRY, 0, 8, true);
    g.box(-hw - 0.4, h + 8.5, zz - d - 0.4, hw + 0.4, h + 9.3, zz + d + 0.4, t, MAT.SMOOTH);
  }
}

const meets = (a, b) => a[0] < b[3] + 2 && a[3] > b[0] - 2 && a[1] < b[4] + 2 && a[4] > b[1] - 2 && a[2] < b[5] + 2 && a[5] > b[2] - 2;

// A stair climbing along a side wall at x, flight after flight in direction
// dir (of z), the inner edge held up on corbels, a door at the top of it.
function wallStair(R, x, inward, floor, top, z, dir, zLo, zHi, taken, style) {
  const g = R.g, rng = R.rng, w = rng.r(3.4, 4.6), legs = [];
  for (let y = floor, n = rng.i(2, 4); n > 0; n--) {
    const run = rng.r(13, 21), rise = run * rng.r(0.5, 0.62), land = rng.r(4.5, 7), end = z + dir * (run + land);
    if (y + rise > top || end < zLo || end > zHi) break;
    legs.push({ y, z, run, rise, land });
    y += rise; z = end;
  }
  if (legs.length < 2) return false;
  const boxes = legs.map((l) => [Math.min(x, x + inward * (w + 1)), l.y - 3, Math.min(l.z, l.z + dir * (l.run + l.land)), Math.max(x, x + inward * (w + 1)), l.y + l.rise + 5, Math.max(l.z, l.z + dir * (l.run + l.land))]);
  if (boxes.some((b) => !R.clearBox(...b, 7) || taken.some((t) => meets(b, t)))) return false;
  for (const b of boxes) { taken.push(b); R.take(...b); }
  legs.forEach((l, k) => {
    g.push(); g.translate(x, l.y, l.z);
    if (dir > 0) g.rotY(Math.PI); // climbing toward local -z
    const e = dir > 0 ? -inward : inward, box = (u0, u1, v0, v1, d0, d1, col, mat, opt) => g.box(Math.min(e * u0, e * u1), v0, -d1, Math.max(e * u0, e * u1), v1, -d0, col, mat, 0, opt);
    const n = Math.round(l.rise / 0.19);
    for (let i = 0; i < n; i++) {
      const t = (l.rise * (i + 1)) / n;
      box(0, w, Math.max(t - 1.7, k ? -9 : 0), t, (l.run * i) / n, (l.run * (i + 1)) / n, R.pave, MAT.SMOOTH);
    }
    box(0, w, l.rise - 1.1, l.rise, l.run, l.run + l.land, R.pave, MAT.MASONRY);
    // corbels, two stones deep
    for (let d = 2.5; d < l.run + l.land - 0.6; d += 3.4) {
      const v = Math.min(l.rise - 1.1, (l.rise * d) / l.run - 1.75);
      if (k === 0 && v < 2.4) continue;
      box(0, w * 0.8, v - 0.8, v, d - 0.35, d + 0.35, R.trim, MAT.MASONRY);
      box(0, w * 0.42, v - 1.8, v - 0.8, d - 0.35, d + 0.35, R.trim, MAT.MASONRY);
    }
    parapet(R, e * (w + 0.1), 0, l.run, l.rise / l.run, R.stone, style, { base: -1.8, h: 1.2 });
    g.translate(0, l.rise, 0);
    parapet(R, e * (w + 0.1), l.run, l.run + l.land, 0, R.stone, style, { base: -1.1, h: 1.2 });
    if (k === legs.length - 1) {
      const m = l.run + l.land * 0.5;
      box(0, 0.45, 0, 4.4, m - 1.6, m + 1.6, R.trim, MAT.MASONRY);
      box(0.45, 0.5, 0, 3.7, m - 1, m + 1, VOID, MAT.SMOOTH);
      box(0, 1, 4.4, 5, m - 2.1, m + 2.1, R.trim, MAT.SMOOTH);
      box(0, w, 0, 1.2, l.run + l.land - 0.4, l.run + l.land, R.stone, MAT.MASONRY);
    }
    g.pop();
  });
  return true;
}

export function* stairhall(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  R.stone = mixc(R.stone, [0.8, 0.78, 0.72], 0.5);
  R.pave = mixc(R.pave, [0.82, 0.8, 0.75], 0.5);
  mood(R, rng.pick(['pale', 'haze', 'gold', 'pale', 'rose']));
  R.fine = 90; R.coarse = 260;
  const W = rng.r(90, 140), H = rng.r(62, MAX.h), L = rng.r(135, 195);
  const drop = rng.r(26, H * 0.48);
  let [x0, x1] = fitX(R, -W * rng.r(0.35, 0.65), 0);
  x1 = x0 + W;
  [x0, x1] = fitX(R, x0, x1);
  const y0 = -drop, y1 = H - drop;
  const za = -TH, zb = -L + TH;
  const dy = upward(rng) * rng.r(11, 18);
  const exX = clamp(driftX(R, 45), x0 + 20, x1 - 20);
  R.exit = [exX, dy, -L];
  R.speed = 8;
  shell(R, { x0, x1, y0, y1, L, bay: rng.r(7, 11) });
  yield;

  // the traveller's own way: flights joined by landings, turning as it goes
  const zs = [za - 14, lerp(za, zb, 0.36), lerp(za, zb, 0.62), zb + 14];
  // the cross flight needs room to fall gently, or the eye skims the landing
  const need = Math.abs(dy) * 0.2 * 1.9 + 16;
  let mx = exX;
  if (Math.abs(exX) < Math.max(14, need)) {
    const sg = rng.sign(), m = rng.r(Math.max(20, need), Math.max(36, need + 12));
    mx = sg > 0 ? Math.min(m, x1 - 12) : Math.max(-m, x0 + 12);
  }
  const pts = [
    [0, 0, za], [0, 0, zs[0]],
    [0, dy * 0.4, zs[1] + 8],
    [0, dy * 0.4, zs[1] - 4, { yaw: Math.sign(mx) * 0.5, pitch: dy > 0 ? 0.3 : -0.35 }],
    [mx, dy * 0.6, zs[1] - 4, { pitch: -0.3 }],
    [mx, dy * 0.6, zs[2], { yaw: -Math.sign(mx) * 0.4, pitch: 0.35 }],
    [exX, dy, zs[3] + (exX === mx ? 0 : 0), { pitch: 0 }],
    [exX, dy, zb],
  ];
  if (exX !== mx) pts.splice(6, 0, [mx, dy, zs[3] + 16], [exX, dy, zs[3] + 16]);
  road(R, pts, { floorY: y0, width: 7, speed: 8, pier: 34, lamps: 40 });
  R.ways.unshift({ p: [0, PORTAL.eye, 0], speed: 8, yaw: 0, pitch: 0, wander: 1 });
  R.way(exX, dy + PORTAL.eye, -L);
  yield;

  // everyone else's stairs
  const taken = [];
  const style = rng.i(0, 1);
  const tryUnit = (place, hmax, attempts, floor = false) => {
    for (let k = 0; k < attempts; k++) {
      const o = { floor, style, w: rng.r(4.5, 7.5), l1: rng.r(5, 9), l2: rng.r(5, 9), run: rng.r(10, 28) };
      const a = rng.r(3, hmax * 0.6), b = clamp(a + rng.sign() * o.run * rng.r(0.4, 0.75), 3, hmax);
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
      if (free) { unit(R, o); taken.push(bb); R.take(...bb); }
      g.pop();
    }
  };
  // the road's own piers occupy space too
  for (let k = 0; k < pts.length - 1; k++) {
    const A = pts[k], B = pts[k + 1];
    taken.push([Math.min(A[0], B[0]) - 6, y0, Math.min(A[2], B[2]) - 6, Math.max(A[0], B[0]) + 6, Math.max(A[1], B[1]) + 2, Math.max(A[2], B[2]) + 6]);
  }
  tryUnit(() => g.translate(rng.r(x0 + 8, x1 - 8), y0, rng.r(zb + 8, za - 8)), H * 0.6, 150, true);
  yield;
  // up the walls, from the floor to a door under the vault
  for (const side of [-1, 1]) for (let k = 0, made = 0; k < 24 && made < 2; k++) if (wallStair(R, side < 0 ? x0 : x1, -side, y0, y1 - 14, rng.r(zb + 14, za - 14), rng.sign(), zb + 6, za - 6, taken, style)) made++;
  yield;
  // and from one wall to the other, over everything
  for (let k = 0, made = 0; k < 30 && made < 3; k++) {
    const y = rng.r(y0 + H * 0.4, y1 - 12), z = rng.r(zb + 22, za - 22), w = rng.r(3.5, 6), rise = 7;
    const bb = [x0, y - rise - 4, z - w / 2 - 1, x1, y + 3, z + w / 2 + 1];
    if (!R.clearBox(...bb, 9) || taken.some((t) => meets(bb, t))) continue;
    span(R, x0, z, x1, z, y, w, { spans: 1, maxRise: rise, broken: rng.chance(0.35), banners: 0.3 });
    taken.push(bb); R.take(...bb); made++;
  }
  yield;

  for (let k = 0; k < 3; k++) oculus(R, lerp(x0, x1, rng.r(0.2, 0.8)), lerp(za, zb, rng.r(0.15, 0.85)), rng.r(6, 11));
  { const w = R.ways[Math.floor(R.ways.length * rng.r(0.4, 0.7))].p, H2 = y1 - w[1]; oculus(R, w[0] + R.keyDir[0] * H2, w[2] + R.keyDir[2] * H2, rng.r(8, 11)); }
  for (let k = 0; k < 2; k++) R.flock(rng.r(x0 + 25, x1 - 25), rng.r(y0 + 20, y1 - 18), rng.r(zb + 30, za - 30), rng.r(10, 20), rng.i(6, 14));
}
