// A town terraced into a cavern: a thousand roofs under one stone sky.
import { MAT } from '../geo.js';
import { mulc, mixc, clamp, lerp } from '../rng.js';
import { TH, WARM, palette, mood, shell, road, house, tree, cypress, lamp, panel, column, chandelier, banner } from './common.js';
import { span } from './shaft.js';
import { oculus } from './hall.js';

function landmark(R, x, y, z, s) {
  const g = R.g, rng = R.rng;
  const kind = rng.i(0, 2);
  const c = mixc(R.trim, [0.85, 0.8, 0.7], 0.4);
  if (kind === 0) {
    // bell tower
    const w = 7 * s, h = rng.r(45, 90) * s;
    g.box(x - w, y, z - w, x + w, y + h, z + w, c, MAT.BUILDING, rng.r(0, 99));
    g.box(x - w * 1.15, y + h, z - w * 1.15, x + w * 1.15, y + h + 2, z + w * 1.15, R.trim, MAT.SMOOTH);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + sx * w * 0.85 - 1, y + h + 2, z + sz * w * 0.85 - 1, x + sx * w * 0.85 + 1, y + h + 12, z + sz * w * 0.85 + 1, c, MAT.SMOOTH);
    g.box(x - w * 1.1, y + h + 12, z - w * 1.1, x + w * 1.1, y + h + 14, z + w * 1.1, R.trim, MAT.SMOOTH);
    g.cyl(x, y + h + 14, z, w * 1.2, 0.05, y + h + 14 + w * 2.6, 8, [0.3, 0.36, 0.34], MAT.ROOF, 0, { caps: false });
    g.box(x - 1.2, y + h + 4, z - 1.2, x + 1.2, y + h + 8, z + 1.2, WARM, MAT.EMISSIVE, 1.5);
    R.glow(x, y + h + 6, z, 16, mulc(WARM, 0.7));
    R.light(x, y + h + 6, z, mulc(WARM, 0.8), 70, 900);
  } else if (kind === 1) {
    // domed hall
    const r = rng.r(16, 30) * s, h = r * 1.1;
    g.cyl(x, y, z, r, r, y + h, 16, c, MAT.BUILDING, rng.r(0, 99), { caps: false });
    g.cyl(x, y + h, z, r * 1.08, r * 1.08, y + h + 1.5, 16, R.trim, MAT.SMOOTH);
    const seg = 6;
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 0.5, a1 = ((k + 1) / seg) * Math.PI * 0.5;
      g.cyl(x, y + h + 1.5 + Math.sin(a0) * r, z, Math.cos(a0) * r, Math.cos(a1) * r + 0.01, y + h + 1.5 + Math.sin(a1) * r, 16, [0.32, 0.4, 0.37], MAT.ROOF, 0, { caps: false });
    }
    g.cyl(x, y + h + 1.5 + r, z, 1.5, 1.5, y + h + 6 + r, 8, WARM, MAT.EMISSIVE, 1.6, { caps: false });
    R.glow(x, y + h + 4 + r, z, 14, mulc(WARM, 0.7));
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      column(R, x + Math.cos(a) * r * 1.3, y, z + Math.sin(a) * r * 1.3, 1.3, h * 0.9, 0, c);
    }
    R.light(x, y + 10, z, mulc(WARM, 0.7), r * 3, 900);
  } else {
    // stepped ziggurat hall
    let w = rng.r(18, 30) * s, yy = y;
    for (let k = 0; k < 4; k++) {
      const h = rng.r(8, 14) * s;
      g.box(x - w, yy, z - w * 0.8, x + w, yy + h, z + w * 0.8, c, MAT.BUILDING, rng.r(0, 99));
      g.box(x - w - 0.6, yy + h, z - w * 0.8 - 0.6, x + w + 0.6, yy + h + 0.8, z + w * 0.8 + 0.6, R.trim, MAT.SMOOTH);
      yy += h + 0.8;
      w *= 0.68;
    }
    R.glow(x, yy + 3, z, 14, mulc(WARM, 0.6));
    R.light(x, y + 20, z, mulc(WARM, 0.7), 80, 900);
  }
}

export function* city(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const moodKind = rng.pick(['dusk', 'dusk', 'gold', 'haze', 'blue', 'rose']);
  mood(R, moodKind);
  const W = rng.r(340, 640), H = rng.r(170, 330), L = rng.r(520, 900);
  const x0 = -W / 2, x1 = Math.min(W / 2, R.skinX - 30);
  const cx = 0;
  const drop = rng.r(22, 55);
  const y0 = -drop, y1 = H - drop;
  const plan = rng.weighted([['viaduct', 3], ['street', 2]]);
  const exY = rng.pick([0, 0, rng.r(-10, 30)]);
  R.exit = [cx, exY, -L];
  shell(R, { x0, x1, y0, y1, L, bay: rng.r(16, 28) });
  const za = -TH, zb = -L + TH;
  yield;

  // road
  const zin = za - 50, zout = zb + 50;
  if (plan === 'viaduct') {
    const pts = [[0, 0, za], [cx, 0, lerp(zin, zout, 0.25), { pitch: -0.2 }], [cx, 0, lerp(zin, zout, 0.6), { pitch: -0.28 }], [cx, exY, zout], [cx, exY, zb]];
    road(R, pts, { floorY: y0, width: 9, speed: 13, pier: 38 });
  } else {
    const run = Math.min(drop * 2.4, 120);
    const pts = [[0, 0, za], [cx, 0, zin - 1], [cx, y0, zin - run, { eye: 3.6 }], [cx, y0, zout + run * 1.2, { eye: 3.6, pitch: 0.12 }], [cx, exY, zout], [cx, exY, zb]];
    road(R, pts, { floorY: y0 - 0.05, width: 9, speed: 11, pier: 30, people: 7, lamps: 30 });
  }
  R.ways.unshift({ p: [0, 5, 0], speed: 12, yaw: 0, pitch: 0, wander: 1 });
  R.way(cx, exY + 5, -L);
  yield;

  // terraces climbing to both walls
  const fw = rng.r(26, 46);
  const terr = [];
  for (const s of [-1, 1]) {
    let x = cx + s * fw, y = y0;
    const wallX = s < 0 ? x0 : x1;
    while (Math.abs(wallX - x) > 30 && y < y1 - 90) {
      const rise = rng.r(8, 22), depth = Math.min(rng.r(22, 48), Math.abs(wallX - x));
      const last = Math.abs(wallX - x) - depth < 26;
      const xe = last ? wallX : x + s * depth;
      y += rise;
      const xa = Math.min(x, xe), xb = Math.max(x, xe);
      g.box(xa, y - rise - 1, zb, xb, y, za, R.pave, MAT.ARCADE, rng.r(5, 8), { skip: 'ny,pz,nz' + (s < 0 ? ',nx' : ',px'), top: R.pave });
      g.box(x - 0.4, y, zb, x + 0.4, y + 1, za, R.stone, MAT.SMOOTH);
      terr.push({ xa, xb, y, s, edge: x });
      x = xe;
      if (last) break;
    }
    yield;
  }
  // stairs between terraces
  for (const t of terr) {
    const n = Math.max(1, Math.round(L / 160));
    for (let k = 0; k < n; k++) {
      const z = lerp(za, zb, (k + rng.r(0.3, 0.7)) / n);
      const below = terr.filter((q) => q.s === t.s && q.y < t.y).sort((a, b) => b.y - a.y)[0];
      const yb = below ? below.y : y0;
      const rise = t.y - yb, run = rise * 1.5, steps = Math.round(rise / 0.5);
      for (let i = 0; i < steps; i++) {
        const z0 = z - (run * i) / steps, yt = yb + (rise * (i + 1)) / steps;
        g.box(t.edge - t.s * 3.2 - (t.s > 0 ? 0 : 0), yb, z0 - run / steps, t.edge - t.s * 0.4 + (t.s > 0 ? 0 : 0), yt, z0, R.trim, MAT.SMOOTH, 0, { skip: 'ny' });
      }
      const xs = t.edge - t.s * 1.8;
      R.crowd([xs, yb + 0.05, z + 2], [xs, t.y + 0.05, z - run - 1], rng.i(0, 3), 0.9);
      t.gaps = t.gaps || [];
    }
  }
  yield;

  // houses along every terrace and the valley floor
  const strips = terr.map((t) => ({ xa: t.xa + 1.5, xb: t.xb - 1.5, y: t.y }));
  strips.push({ xa: cx - fw + 2, xb: cx - 7, y: y0 }, { xa: cx + 7, xb: cx + fw - 2, y: y0 });
  let count = 0;
  for (const st of strips) {
    const depth = st.xb - st.xa;
    if (depth < 5) continue;
    const rows = Math.max(1, Math.floor(depth / 11));
    for (let r = 0; r < rows; r++) {
      const xm = st.xa + ((r + 0.5) * depth) / rows;
      let z = za - rng.r(3, 10);
      while (z > zb + 12) {
        const d = rng.r(5, 10), w = Math.min((depth / rows) * rng.r(0.6, 0.9), 11);
        const h = rng.r(3.5, 9) + (rng.chance(0.08) ? rng.r(6, 16) : 0);
        const hx = xm + rng.r(-1, 1), hz = z - d / 2;
        if (rng.chance(0.9) && R.clear(hx, st.y + 4, hz, Math.max(w, d) * 0.6 + 6.5)) {
          house(R, hx, st.y, hz, w, d, h, rng.r(-0.08, 0.08));
          count++;
          if (rng.chance(0.2)) R.glow(hx + rng.r(-3, 3), st.y + rng.r(2, 5), hz + rng.r(-3, 3), 3, mulc(WARM, 0.7));
          if (rng.chance(0.04) && R.clearXZ(hx + w, hz, 5, st.y, st.y + 14, 4)) tree(R, hx + w, st.y, hz, rng.r(0.7, 1.2));
        }
        z -= d + rng.r(0.6, 5);
      }
    }
    yield;
  }
  // landmarks
  const nl = rng.i(1, 3);
  for (let k = 0; k < nl; k++) {
    const t = rng.pick(terr);
    const lx = (t.xa + t.xb) / 2, lz = rng.r(zb + 80, za - 80);
    if (!R.clearXZ(lx, lz, 34, t.y, t.y + 140, 6)) continue;
    landmark(R, lx, t.y, lz, Math.min(1, (t.xb - t.xa) / 44));
  }
  // footbridges over the valley
  const nb = rng.i(1, 4);
  for (let k = 0; k < nb; k++) {
    const lt = terr.filter((t) => t.s < 0), rt = terr.filter((t) => t.s > 0);
    if (!lt.length || !rt.length) break;
    const i = rng.i(0, Math.min(lt.length, rt.length, 3) - 1);
    const y = Math.max(lt[i].y, rt[i].y);
    const z = rng.r(zb + 60, za - 60);
    if (!R.clearBox(x0, y - 14, z - 7, x1, y + 6, z + 7, 4)) continue;
    span(R, lt[i].edge, z, rt[i].edge, z, y, rng.r(4, 7), { people: 3, rise: 10 });
  }
  yield;
  // the vaulted sky: great ribs from wall to wall
  const nr = Math.max(3, Math.round(L / rng.r(110, 180)));
  const ribRise = Math.min(W * 0.32, H * 0.5);
  for (let k = 0; k <= nr; k++) {
    const z = lerp(za, zb, k / nr);
    g.arch(x0, x1, y1 - ribRise - 6, ribRise, y1, z - 5, z + 5, R.stone, MAT.MASONRY, 0, 20);
  }
  for (let k = 1; k < nr; k++) {
    const z = lerp(za, zb, k / nr);
    if (rng.chance(0.5)) {
      const dropC = rng.r(40, Math.max(50, H - drop - 60));
      const cxp = rng.pick([-1, 1]) * rng.r(30, Math.min(120, x1 - 40));
      if (R.clearXZ(cxp, z, 9, y1 - dropC - 3, y1, 6)) chandelier(R, cxp, y1 - (ribRise * 0.02), z, dropC, rng.r(5, 9));
    }
    if (rng.chance(0.5)) for (const s of [-1, 1]) {
      const bx = s * rng.r(20, Math.min(90, x1 - 30)), by = y1 - ribRise * 0.25, bh = rng.r(30, 70);
      if (R.clearBox(bx - 6, by - bh - 8, z - 8, bx + 6, by, z + 8, 4)) banner(R, bx, by, z + 5.2, rng.r(5, 9), bh, 0);
    }
  }
  const lightCol = mixc(R.fog, [1, 0.93, 0.8], 0.6);
  if (moodKind !== 'dusk' || rng.chance(0.4)) oculus(R, cx + rng.r(-40, 40), y1, lerp(za, zb, rng.r(0.3, 0.7)), rng.r(18, 34), lightCol, moodKind === 'dusk' ? 0.5 : 0.9);

  // the main street: lamps, stalls, a canal or a row of trees, crowds
  const feature = rng.i(0, 2);
  for (let z = za - 20; z > zb + 20; z -= rng.r(16, 30)) {
    const s = rng.sign();
    if (plan !== 'street') {
      if (!R.clearXZ(cx + s * 5.5, z, 0.5, y0, y0 + 5, 3)) continue;
      const p = lamp(R, cx + s * 5.5, y0, z, 3.4);
      if (Math.round(z / 20) % 3 === 0) R.light(p[0], p[1], p[2], mulc(WARM, 0.9), 30, 320);
    }
    if (feature === 1 && R.clear(cx - s * 6.2, y0 + 4, z, 4.5)) cypress(R, cx - s * 6.2, y0, z, rng.r(0.5, 0.8));
    if (rng.chance(0.4)) {
      const sx = cx + rng.sign() * rng.r(5.6, 6.4);
      if (R.clear(sx, y0 + 3, z, 4.6)) {
        g.box(sx - 1, y0, z - 1.4, sx + 1, y0 + 0.9, z + 1.4, R.wood, MAT.WOOD);
        panel(g, [sx - 1.5, y0 + 2.3, z - 1.8], [sx + 1.5, y0 + 2.9, z - 1.8], [sx + 1.5, y0 + 2.9, z + 1.8], [sx - 1.5, y0 + 2.3, z + 1.8], rng.pick([[0.62, 0.2, 0.15], [0.75, 0.7, 0.58], [0.2, 0.3, 0.45], [0.7, 0.55, 0.2]]));
      }
    }
  }
  if (feature === 0 && plan === 'viaduct') {
    g.box(cx - 3, y0 + 0.05, zb + 14, cx + 3, y0 + 0.25, za - 14, [0.1, 0.16, 0.18], MAT.WATER, 0, { skip: 'ny,px,nx,pz,nz' });
    g.box(cx - 3.6, y0, zb + 14, cx - 3, y0 + 0.6, za - 14, R.trim, MAT.SMOOTH);
    g.box(cx + 3, y0, zb + 14, cx + 3.6, y0 + 0.6, za - 14, R.trim, MAT.SMOOTH);
  }
  const off = plan === 'viaduct' && feature === 0 ? 5 : 0;
  R.crowd([cx - off, y0 + 0.03, za - 10], [cx - off, y0 + 0.03, zb + 10], Math.round(L / 6), off ? 1.2 : 4.6);
  if (off) R.crowd([cx + off, y0 + 0.03, za - 10], [cx + off, y0 + 0.03, zb + 10], Math.round(L / 8), 1.2);
  for (const t of terr) R.crowd([t.edge + t.s * 2.4, t.y + 0.03, za - 6], [t.edge + t.s * 2.4, t.y + 0.03, zb + 6], Math.round(L / 30), 1.2);
  for (let k = 0; k < 3; k++) R.flock(rng.r(x0 + 80, x1 - 80), rng.r(y0 + 50, y1 - 70), rng.r(zb + 80, za - 80), rng.r(30, 70), rng.i(8, 20));
  R.light(cx, y0 + 30, lerp(za, zb, 0.3), mulc(WARM, 0.35), 240, 2000);
  R.light(cx, y0 + 30, lerp(za, zb, 0.7), mulc(WARM, 0.35), 240, 2000);
  void clamp; void count;
}
