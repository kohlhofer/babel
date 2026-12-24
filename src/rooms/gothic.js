// What stands on the terraces outside: pinnacles, spired towers, churches with
// their flying buttresses. All drawn in the current frame, foot at y.
import { MAT } from '../geo.js';
import { mixc } from '../rng.js';
import { VOID, facadeBox, ringArch } from './arch.js';

const SLATE = [0.3, 0.31, 0.34];

// A square shaft with a steep cap; s is half its width.
export function pinnacle(R, x, y, z, s, h = s * 9) {
  const g = R.g, b = y + h * 0.36;
  g.box(x - s, y, z - s, x + s, b, z + s, R.trim, MAT.MASONRY, 0, { skip: 'ny' });
  g.box(x - s * 1.25, b, z - s * 1.25, x + s * 1.25, b + s * 0.4, z + s * 1.25, R.trim, MAT.SMOOTH);
  g.cyl(x, b + s * 0.4, z, s * 1.05, 0.02, y + h, 4, R.trim, MAT.SMOOTH, 0, { caps: false });
}

// The windowed sides of a block: cut in stone where the traveller comes near, drawn on elsewhere.
function block(R, x0, y0, z0, x1, y1, z1, bay, near, skip = '') {
  if (near) facadeBox(R, x0, y0, z0, x1, y1, z1, bay, R.stone, skip, { depth: 2 });
  else R.g.box(x0, y0, z0, x1, y1, z1, R.stone, MAT.ARCADE, bay, { skip: 'ny,py' + (skip ? ',' + skip : '') });
}

// A tower in two or three stages, each a little slimmer, under a spire.
export function spire(R, x, y, z, r, h, near = false, far = false) {
  const g = R.g, rng = R.rng, n = far ? 1 : h > r * 11 ? 3 : 2, slate = mixc(SLATE, R.stone, rng.r(0.1, 0.75));
  const tip = Math.min(h * 0.45, r * rng.r(4.5, 6.5));
  let a = y, q = r;
  for (let k = 0; k < n; k++) {
    const b = k === n - 1 ? y + h - tip : a + ((y + h - tip - a) * rng.r(0.5, 0.62));
    block(R, x - q, a, z - q, x + q, b, z + q, (q * 2) / (q > 7 ? 3 : 2), near);
    const c = q + 0.5 + q * 0.05;
    g.box(x - c, b - 0.3, z - c, x + c, b + 0.7, z + c, R.trim, MAT.SMOOTH);
    if (far) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(x + sx * q * 0.86, b + 0.7, z + sz * q * 0.86, q * 0.2, 0.02, b + q * 1.6, 4, R.trim, MAT.SMOOTH, 0, { caps: false });
      g.cyl(x, b + 0.7, z, q * 0.9, 0.05, b + tip, 6, slate, MAT.ROOF, 0, { caps: false });
      return;
    }
    const p = k === n - 1 ? 0.13 : 0.1;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      // corner shafts run the height of the stage and end above it
      const px = x + sx * q, pz = z + sz * q, s = q * p;
      g.box(px - s, a, pz - s, px + s, b, pz + s, R.stone, MAT.MASONRY, 0, { skip: 'ny,py' });
      pinnacle(R, px, b + 0.7, pz, s * 1.1, q * (k === n - 1 ? 1.7 : 1.3));
    }
    a = b + 0.7; q *= 0.8;
  }
  q /= 0.8;
  if (rng.chance(0.12)) return; // the spire was never raised
  g.cyl(x, a, z, q * 0.98, 0.05, a + tip, 8, slate, MAT.ROOF, 0, { caps: false });
  // lucarnes on the four faces
  if (q > 3) for (let k = 0; k < 4; k++) {
    g.push(); g.translate(x, a, z); g.rotY((k * Math.PI) / 2);
    g.box(-q * 0.2, 0, q * 0.3, q * 0.2, q * 0.75, q * 0.9, R.trim, MAT.MASONRY, 0, { skip: 'ny,nz' });
    g.quad([-q * 0.11, q * 0.12, q * 0.91], [q * 0.11, q * 0.12, q * 0.91], [q * 0.11, q * 0.58, q * 0.91], [-q * 0.11, q * 0.58, q * 0.91], VOID, MAT.SMOOTH);
    g.tri([-q * 0.26, q * 0.75, q * 0.94], [q * 0.26, q * 0.75, q * 0.94], [0, q * 1.35, q * 0.94], R.trim, MAT.SMOOTH);
    g.pop();
  }
}

// A great church lying along x, its front at the +x end. L long, W wide over the aisles.
export function church(R, L, W, H, near = false, far = false) {
  const g = R.g, rng = R.rng, a = W * 0.24, w = W / 2, ha = H * 0.48, n = Math.max(3, Math.round(L / (near ? 9 : far ? 18 : 12))), B = L / n;
  const slate = mixc(SLATE, [0.36, 0.25, 0.19], rng.f()), x0 = -L / 2, x1 = L / 2, rise = a * 2.1;
  block(R, x0, 0, -w, x1, ha, w, B, near);
  block(R, x0, ha, -a, x1, H, a, B, near);
  for (const s of [-1, 1]) {
    // lean-to roofs over the aisles
    const A = [x0, ha, s * w], C = [x1, ha, s * w], D = [x1, ha + (w - a) * 0.6, s * a], E = [x0, ha + (w - a) * 0.6, s * a];
    if (s > 0) g.quad(A, C, D, E, slate, MAT.ROOF); else g.quad(C, A, E, D, slate, MAT.ROOF);
    for (const x of [x0, x1]) { const p = [x, ha, s * a], q = [x, ha, s * w], t = [x, ha + (w - a) * 0.6, s * a]; if ((x > 0) === (s > 0)) g.tri(q, p, t, R.stone, MAT.MASONRY); else g.tri(p, q, t, R.stone, MAT.MASONRY); }
    // flying buttresses, one to each bay line
    for (let k = 0; k <= n; k++) {
      const x = x0 + k * B, t = Math.min(0.7, B * 0.08), zo = w + W * 0.09, yo = ha + (H - ha) * 0.3, yi = H * 0.93;
      if (k > 0 && k < n && rng.chance(0.06)) continue;
      g.box(x - t, 0, s > 0 ? w : -zo - t * 1.5, x + t, yo, s > 0 ? zo + t * 1.5 : -w, R.stone, MAT.MASONRY, 0, { skip: 'ny' });
      if (!far) pinnacle(R, x, yo, s * zo, t * 1.4, H * 0.4);
      const len = Math.hypot(zo - a, yi - yo);
      g.push(); g.translate(x, yi, s * a); g.rotY(s > 0 ? 0 : Math.PI); g.rotX(Math.atan2(yi - yo, zo - a));
      g.box(-t * 0.7, -H * 0.05, 0, t * 0.7, 0, len, R.trim, MAT.MASONRY);
      g.pop();
    }
  }
  g.roof(x0, -a - 0.5, x1, a + 0.5, H, rise, slate, true);
  // the front: two towers, a gable and a wheel of tracery between them
  const r = Math.max(2.6, W * 0.15);
  for (const s of [-1, 1]) spire(R, x1 + r * 0.55, 0, s * (w - r * 0.75), r, H * rng.r(2.0, 2.7), near, far);
  const e = x1 + r * 0.7, m = w - r * 1.75;
  g.box(x1, 0, -m, e, H * 1.02, m, R.stone, MAT.MASONRY, 0, { skip: 'ny,nx' });
  g.push(); g.translate(e, 0, 0); g.rotY(Math.PI / 2);
  g.tri([-m, H * 1.02, 0], [m, H * 1.02, 0], [0, H * 1.02 + m * 1.9, 0], R.stone, MAT.MASONRY);
  g.tri([m, H * 1.02, -0.6], [-m, H * 1.02, -0.6], [0, H * 1.02 + m * 1.9, -0.6], R.stone, MAT.MASONRY);
  if (far) { g.pop(); return; }
  const q = m * 0.62, yr = H * 0.68, dw = m * 0.42, dh = H * 0.2;
  for (let k = 0; k < 14; k++) { const t0 = (k / 14) * 6.2832, t1 = ((k + 1) / 14) * 6.2832; g.tri([0, yr, 0.05], [Math.cos(t0) * q, yr + Math.sin(t0) * q, 0.05], [Math.cos(t1) * q, yr + Math.sin(t1) * q, 0.05], VOID, MAT.SMOOTH); }
  for (const f of [0, Math.PI]) { g.push(); g.translate(0, yr, 0); g.rotZ(f); ringArch(g, 0, 0, q, q, q * 0.16, 0, 0.35, 11, R.trim); if (near) ringArch(g, 0, 0, q * 0.3, q * 0.3, q * 0.1, 0, 0.3, 7, R.trim); g.pop(); }
  for (let k = 0; k < 6; k++) { g.push(); g.translate(0, yr, 0); g.rotZ((k * Math.PI) / 6); g.box(-q, -q * 0.035, 0.06, q, q * 0.035, 0.24, R.trim, MAT.SMOOTH, 0, { skip: 'nz' }); g.pop(); }
  g.quad([-dw, 0, 0.05], [dw, 0, 0.05], [dw, dh, 0.05], [-dw, dh, 0.05], VOID, MAT.SMOOTH);
  for (let k = 0; k < 6; k++) g.tri([0, dh, 0.05], [Math.cos((k * Math.PI) / 6) * dw, dh + Math.sin((k * Math.PI) / 6) * dw, 0.05], [Math.cos(((k + 1) * Math.PI) / 6) * dw, dh + Math.sin(((k + 1) * Math.PI) / 6) * dw, 0.05], VOID, MAT.SMOOTH);
  ringArch(g, 0, dh, dw, dw, dw * 0.3, 0, 0.5, 9, R.trim);
  g.pop();
  // the needle over the crossing, and a rounded east end
  const xc = x0 + L * 0.36;
  g.box(xc - a * 0.3, H + rise * 0.6, -a * 0.3, xc + a * 0.3, H + rise * 1.35, a * 0.3, R.trim, MAT.SMOOTH, 0, { skip: 'ny' });
  g.cyl(xc, H + rise * 1.35, 0, a * 0.36, 0.03, H + rise * 1.35 + H * 0.9, 8, slate, MAT.ROOF, 0, { caps: false });
  g.cyl(x0, 0, 0, a, a, H * 0.86, 10, R.stone, MAT.MASONRY, 0, { caps: false });
  g.cyl(x0, H * 0.86, 0, a * 1.06, 0.05, H * 0.86 + rise * 0.8, 10, slate, MAT.ROOF, 0, { caps: false });
}
