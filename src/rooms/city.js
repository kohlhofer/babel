// A town terraced into a cavern, every house with its back to the terrace
// above. The roofs have been going for a long time.
import { MAT } from '../geo.js';
import { mixc, clamp, lerp } from '../rng.js';
import { TH, MAX, upward, PORTAL, evenly, palette, mood, shell, road, tree, snag, cypress, lamp, column, chandelier, banner, tarp, rubble, scaffold } from './common.js';
import { facadeBox, facadeBetween, parapet } from './arch.js';
import { shack, leavings } from './ruin.js';
import { span } from './shaft.js';
import { oculus } from './hall.js';

function landmark(R, x, y, z, s) {
  const g = R.g, rng = R.rng;
  const kind = rng.i(0, 2);
  const c = mixc(R.trim, [0.85, 0.8, 0.7], 0.4);
  if (kind === 0) {
    // bell tower
    const w = 7 * s, h = rng.r(45, 90) * s;
    facadeBox(R, x - w, y, z - w, x + w, y + h, z + w, w * 0.66, c, '', { plain: true, depth: 1.2 });
    g.box(x - w * 1.15, y + h, z - w * 1.15, x + w * 1.15, y + h + 2, z + w * 1.15, R.trim, MAT.SMOOTH);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + sx * w * 0.85 - 1, y + h + 2, z + sz * w * 0.85 - 1, x + sx * w * 0.85 + 1, y + h + 12, z + sz * w * 0.85 + 1, c, MAT.SMOOTH);
    g.box(x - w * 1.1, y + h + 12, z - w * 1.1, x + w * 1.1, y + h + 14, z + w * 1.1, R.trim, MAT.SMOOTH);
    // the spire, stripped to its frame on one side
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 6.2832, b = ((k + 1) / 8) * 6.2832, top = [x, y + h + 14 + w * 2.6, z];
      const p = [x + Math.cos(a) * w * 1.2, y + h + 14, z + Math.sin(a) * w * 1.2], q = [x + Math.cos(b) * w * 1.2, y + h + 14, z + Math.sin(b) * w * 1.2];
      g.beam(p, top, 0.3, R.wood);
      if (rng.chance(0.6)) { g.tri(q, p, top, [0.26, 0.3, 0.28], MAT.ROOF); g.tri(p, q, top, [0.1, 0.1, 0.1], MAT.SMOOTH); }
    }
    if (rng.chance(0.6)) scaffold(R, x, y, z + w + 3, w * 2, 4, h * rng.r(0.4, 0.9));
  } else if (kind === 1) {
    // domed hall
    const r = rng.r(16, 30) * s, h = r * 1.1;
    g.cyl(x, y, z, r, r, y + h, 16, c, MAT.ARCADE, 5, { caps: false });
    g.cyl(x, y + h, z, r * 1.08, r * 1.08, y + h + 1.5, 16, R.trim, MAT.SMOOTH);
    // the dome has opened on one side, ribs showing
    const seg = 7, N = 20, open = rng.r(0, 6.28), Y = y + h + 1.5;
    const P = (i, k) => { const e = (i / seg) * Math.PI * 0.49, a = (k / N) * 6.2832; return [x + Math.cos(a) * Math.cos(e) * r, Y + Math.sin(e) * r, z + Math.sin(a) * Math.cos(e) * r]; };
    for (let k = 0; k < N; k++) for (let i = 0; i < seg; i++) {
      const a = ((k + 0.5) / N) * 6.2832, off = Math.abs(Math.atan2(Math.sin(a - open), Math.cos(a - open)));
      if (k % 2 === 0) g.beam(P(i, k), P(i + 1, k), 0.35, R.trim, MAT.SMOOTH);
      if (off < 0.95 + 0.4 * rng.f() - Math.abs(i - 3.4) * 0.16) continue;
      const q = [P(i, k + 1), P(i, k), P(i + 1, k), P(i + 1, k + 1)];
      g.quad(q[0], q[1], q[2], q[3], [0.27, 0.33, 0.31], MAT.ROOF); g.quad(q[1], q[0], q[3], q[2], [0.12, 0.11, 0.1], MAT.SMOOTH);
    }
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      column(R, x + Math.cos(a) * r * 1.3, y, z + Math.sin(a) * r * 1.3, 1.3, h * 0.9, 0, c);
    }
  } else {
    // stepped ziggurat hall
    let w = rng.r(18, 30) * s, yy = y;
    for (let k = 0; k < 4; k++) {
      const h = rng.r(8, 14) * s;
      facadeBox(R, x - w, yy, z - w * 0.8, x + w, yy + h, z + w * 0.8, 5.4, c, '', { plain: true, depth: 1.2 });
      g.box(x - w - 0.6, yy + h, z - w * 0.8 - 0.6, x + w + 0.6, yy + h + 0.8, z + w * 0.8 + 0.6, R.trim, MAT.SMOOTH);
      rubble(R, x + rng.sign() * w * 0.84, yy + h + 0.8, z + rng.r(-0.4, 0.4) * w, w * 0.12, 1, { max: 12 });
      yy += h + 0.8;
      w *= 0.68;
    }
  }
}

export function* city(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const moodKind = rng.pick(['dusk', 'dusk', 'gold', 'haze', 'blue', 'rose']);
  mood(R, moodKind);
  const W = rng.r(124, MAX.w), H = rng.r(58, MAX.h), L = rng.r(160, 220);
  const x0 = -W / 2, x1 = Math.min(W / 2, R.skinX - 30);
  const cx = 0;
  const drop = rng.r(9, 16);
  const y0 = -drop, y1 = H - drop;
  const plan = rng.weighted([['viaduct', 3], ['street', 2]]);
  const exY = upward(rng) * rng.r(2, 8);
  R.exit = [cx, exY, -L];
  const za = -TH, zb = -L + TH, at = evenly(za, zb, rng.r(26, 38));
  shell(R, { x0, x1, y0, y1, L, bay: (at[0] - at[1]) / rng.i(2, 4), ribs: { at, depth: 1.2, width: 4.4 } });
  R.site.rib = 0;
  yield;

  // road
  const zin = za - 24, zout = zb + 24;
  if (plan === 'viaduct') {
    const pts = [[0, 0, za], [cx, 0, lerp(zin, zout, 0.25), { pitch: -0.2 }], [cx, 0, lerp(zin, zout, 0.6), { pitch: -0.28 }], [cx, exY, zout], [cx, exY, zb]];
    road(R, pts, { floorY: y0, width: 7, speed: 8.5, pier: 24 });
  } else {
    const run = drop * 2.4, back = Math.max(run * 1.2, (exY + drop) * 2.3);
    const pts = [[0, 0, za], [cx, 0, zin - 1], [cx, y0, zin - run], [cx, y0, zout + back, { pitch: 0.12 }], [cx, exY, zout], [cx, exY, zb]];
    road(R, pts, { floorY: y0 - 0.05, width: 7, speed: 8, pier: 22, lamps: 30 });
  }
  R.ways.unshift({ p: [0, PORTAL.eye, 0], speed: 8.5, yaw: 0, pitch: 0, wander: 1 });
  R.way(cx, exY + PORTAL.eye, -L);
  yield;

  // terraces climbing to both walls
  const fw = rng.r(15, 20);
  const terr = [];
  for (const s of [-1, 1]) {
    let x = cx + s * fw, y = y0;
    const wallX = s < 0 ? x0 : x1;
    while (Math.abs(wallX - x) > 11 && y < y1 - 34) {
      const rise = rng.r(4.5, 9), depth = Math.min(rng.r(13, 20), Math.abs(wallX - x));
      const last = Math.abs(wallX - x) - depth < 10;
      const xe = last ? wallX : x + s * depth;
      y += rise;
      const xa = Math.min(x, xe), xb = Math.max(x, xe);
      g.quad([xa, y, za], [xb, y, za], [xb, y, zb], [xa, y, zb], R.pave, MAT.MASONRY);
      // the riser is an arcade: stores and cellars, all standing open
      const rb = rise / Math.max(1, Math.round(rise / 7)) / 1.6;
      if (s < 0) facadeBetween(R, x, za, x, zb, y - rise, y, rb, R.stone, { plain: true, depth: 3 });
      else facadeBetween(R, x, zb, x, za, y - rise, y, rb, R.stone, { plain: true, depth: 3 });
      const ns = Math.max(1, Math.round(L / 80)), heads = [];
      for (let k = 0; k < ns; k++) heads.push(lerp(za - 20, zb + 4, (k + rng.r(0.3, 0.7)) / ns));
      let from = za;
      for (const h of [...heads.map((z) => z - rise * 1.6), null]) {
        const end = h === null ? zb : h;
        if (from - end > 1) { g.push(); g.translate(x + s * 0.5, y, from); parapet(R, 0, 0, from - end, 0, R.stone, terr.length % 2, { base: -0.8 }); g.pop(); }
        if (h !== null) from = h - 2.4;
      }
      terr.push({ xa, xb, y, s, edge: x, rise, heads });
      x = xe;
      if (last) break;
    }
    yield;
  }
  // stairs between terraces
  for (const t of terr) for (const z of t.heads) {
    const yb = t.y - t.rise, run = t.rise * 1.6, n = Math.round(t.rise / 0.19), xa = Math.min(t.edge, t.edge - t.s * 2.4), xb = Math.max(t.edge, t.edge - t.s * 2.4);
    for (let i = 0; i < n; i++) g.box(xa, yb, z - (run * (i + 1)) / n, xb, yb + (t.rise * (i + 1)) / n - 0.004, z - (run * i) / n, R.trim, MAT.SMOOTH, 0, { skip: 'ny' });
    g.box(xa, yb, z - run - 2.4, xb, t.y + 0.03, z - run, R.trim, MAT.MASONRY, 0.5, { skip: 'ny' });
    R.take(xa, yb, z - run - 3, xb, t.y + 2.5, z + 2);
  }
  yield;

  // landmarks
  const nl = rng.i(1, 3);
  for (let k = 0, q = 0; k < nl && q < 12; q++) {
    const t = rng.pick(terr), lx = (t.xa + t.xb) / 2, lz = rng.r(zb + 30, za - 30), s = Math.min(0.5, (t.xb - t.xa) / 44), r = 32 * s;
    if (!R.free(lx - r, t.y, lz - r, lx + r, t.y + 44, lz + r, 5)) continue;
    R.take(lx - r, t.y, lz - r, lx + r, t.y + 44, lz + r);
    landmark(R, lx, t.y, lz, s);
    k++;
  }
  yield;
  // the houses: rows built against the terrace above, shoulder to shoulder,
  // broken where a stretch has come down
  const near = (x, y, z) => { let q = 1e9; for (const w of R.ways) q = Math.min(q, Math.hypot(w.p[0] - x, w.p[1] - y, w.p[2] - z)); return q; };
  let fine = 110;
  const row = (back, s, y, zA, zB, dmax, hmax) => {
    for (let z = zA; z > zB + 8;) {
      const end = Math.max(zB, z - rng.r(28, 110));
      let hh = rng.r(4, hmax * 0.7);
      while (z > end + 5) {
        const w = rng.r(4.6, 8), d = rng.r(0.65, 1) * dmax;
        hh = clamp(hh + rng.r(-3, 3), 3.4, hmax);
        const hx = back - s * d / 2, hz = z - w / 2;
        if (rng.chance(0.93) && R.free(hx - d / 2, y, hz - w / 2, hx + d / 2, y + hh + 4, hz + w / 2, 5.5)) {
          R.take(hx - d / 2, y, hz - w / 2 + 0.2, hx + d / 2, y + hh, hz + w / 2 - 0.2);
          const lod = fine > 0 && near(hx, y, hz) < 60 ? (fine--, 0) : 1;
          shack(R, hx, y, hz, w * 1.01, d, hh, (-s * Math.PI) / 2, lod, { back: true });
        } else if (R.free(hx - 3, y, hz - 3, hx + 3, y + 2, hz + 3, 2)) rubble(R, hx, y, hz, 3, 1.4, { max: 12 });
        z -= w;
      }
      // a gap: a heap where the houses were, or a yard
      const gapL = rng.r(7, 22), zc = z - gapL / 2;
      if (zc > zB + 6) {
        if (rng.chance(0.7)) rubble(R, back - s * 3.5, y, zc, Math.min(5.5, gapL / 2), 2.6, { max: 26 });
        else { leavings(R, back - s * 4, y, zc, 4, 5); if (R.free(back - s * 5 - 2, y, zc - 2, back - s * 5 + 2, y + 10, zc + 2, 5)) (rng.chance(0.5) ? tree : snag)(R, back - s * 5, y, zc, rng.r(0.7, 1.1)); }
      }
      z -= gapL;
    }
  };
  for (const t of terr) {
    const back = t.s > 0 ? t.xb : t.xa, above = terr.find((q) => q.s === t.s && q.y > t.y), deep = t.xb - t.xa;
    row(back, t.s, t.y, za - 4, zb + 4, Math.min(8.5, deep * 0.4), above ? (above.y - t.y) * 1.15 + 1.5 : 11);
    yield;
  }
  R.groundAt = (x) => { const t = terr.find((q) => x > q.xa && x < q.xb); return t ? t.y : y0; };
  // on the valley floor only what leans on the first riser
  for (const s of [-1, 1]) row(cx + s * fw, s, y0, za - 4, zb + 4, Math.min(6, fw * 0.32), 8);
  R.site.corners = 0; R.site.x0 = cx - fw + 1; R.site.x1 = cx + fw - 1; R.site.rib = 7;
  // footbridges over the valley
  const nb = rng.i(1, 4);
  for (let k = 0; k < nb; k++) {
    const lt = terr.filter((t) => t.s < 0), rt = terr.filter((t) => t.s > 0);
    if (!lt.length || !rt.length) break;
    const i = rng.i(0, Math.min(lt.length, rt.length, 3) - 1);
    const y = Math.max(lt[i].y, rt[i].y);
    const z = rng.r(zb + 26, za - 26);
    if (!R.clearBox(x0, y - 8, z - 4, x1, y + 5, z + 4, 4)) continue;
    span(R, lt[i].edge, z, rt[i].edge, z, y, rng.r(3, 4.5), { rise: 5 });
  }
  yield;
  // the vaulted sky: great ribs from wall to wall
  const nr = at.length, ribRise = Math.min(W * 0.22, H * 0.36);
  for (const z of at) {
    g.arch(x0, x1, y1 - ribRise - 2.4, ribRise, y1, z - 2.1, z + 2.1, R.stone, MAT.MASONRY, 0, 20);
  }
  for (let k = 1; k < nr; k++) {
    const z = at[k];
    if (rng.chance(0.5)) {
      const dropC = rng.r(12, Math.max(14, H - drop - 24));
      const cxp = rng.pick([-1, 1]) * rng.r(8, Math.max(9, Math.min(34, x1 - 14)));
      if (R.clearXZ(cxp, z, 9, y1 - dropC - 3, y1, 6)) chandelier(R, cxp, y1 - (ribRise * 0.02), z, dropC, rng.r(2.4, 4));
    }
    if (rng.chance(0.5)) for (const s of [-1, 1]) {
      const bx = s * rng.r(8, Math.max(9, Math.min(30, x1 - 12))), by = y1 - ribRise * 0.3, bh = rng.r(9, 20);
      if (R.clearBox(bx - 3, by - bh - 4, z - 4, bx + 3, by, z + 4, 4)) banner(R, bx, by, z + 2.4, rng.r(2.4, 4), bh, 0);
    }
  }
  for (let k = rng.i(3, 5); k > 0; k--) oculus(R, rng.r(x0 + 16, x1 - 16), lerp(za, zb, rng.r(0.1, 0.9)), rng.r(6, 12));
  { const w = R.ways[Math.floor(R.ways.length * 0.45)].p, H2 = y1 - w[1]; oculus(R, w[0] + R.keyDir[0] * H2, w[2] + R.keyDir[2] * H2, rng.r(8, 12)); }

  // the main street: lamps, the frames of stalls, a canal or a row of trees
  const feature = rng.i(0, 2);
  for (let z = za - 20; z > zb + 20; z -= rng.r(16, 30)) {
    const s = rng.sign();
    if (plan !== 'street') {
      if (!R.clearXZ(cx + s * 5.5, z, 0.5, y0, y0 + 5, 3)) continue;
      lamp(R, cx + s * 5.5, y0, z, 3.4);
    }
    if (feature === 1 && R.clear(cx - s * 6.2, y0 + 4, z, 4.5)) cypress(R, cx - s * 6.2, y0, z, rng.r(0.5, 0.8));
    if (rng.chance(0.4)) {
      const sx = cx + rng.sign() * rng.r(5.6, 6.4);
      if (R.clear(sx, y0 + 3, z, 4.6)) {
        g.box(sx - 1, y0, z - 1.4, sx + 1, y0 + 0.9, z + 1.4, R.wood, MAT.WOOD);
        for (const q of [-1.7, 1.7]) g.beam([sx - 1.3, y0, z + q], [sx - 1.3 + rng.r(-0.3, 0.3), y0 + 2.4, z + q], 0.07, R.wood);
        tarp(R, [sx - 1.3, y0 + 2.4, z - 1.8], [sx - 1.3, y0 + 2.4, z + 1.8], 1.8);
      }
    }
  }
  if (feature === 0 && plan === 'viaduct') {
    g.box(cx - 3, y0 + 0.05, zb + 14, cx + 3, y0 + 0.25, za - 14, [0.1, 0.16, 0.18], MAT.WATER, 0, { skip: 'ny,px,nx,pz,nz' });
    g.box(cx - 3.6, y0, zb + 14, cx - 3, y0 + 0.6, za - 14, R.trim, MAT.SMOOTH);
    g.box(cx + 3, y0, zb + 14, cx + 3.6, y0 + 0.6, za - 14, R.trim, MAT.SMOOTH);
  }
  for (let k = 0; k < 3; k++) R.flock(rng.r(x0 + 30, x1 - 30), rng.r(y0 + 30, y1 - 18), rng.r(zb + 35, za - 35), rng.r(12, 26), rng.i(8, 20));
}
