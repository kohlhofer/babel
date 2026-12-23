// Outside. The path breaks through the skin of the tower and follows its
// face for a while: ledges, buttresses the size of mountains, a sea of
// cloud far below, and no top in sight.
import { MAT } from '../geo.js';
import { mulc, mixc, lerp } from '../rng.js';
import { PORTAL, WARM, palette, road, skyPalette, house, tree, cypress, vines, crane } from './common.js';
import { span } from './shaft.js';
import { rotunda } from './passage.js';

const FAR_Z = 13000, FAR_Y = 9000;

function profile(hw, spring, seg = 10) {
  const p = [[hw, 0], [hw, spring]];
  for (let k = 1; k <= seg; k++) {
    const t = (Math.PI * k) / seg;
    p.push([hw * Math.cos(t), spring + hw * Math.sin(t)]);
  }
  p.push([-hw, 0], [hw, 0]);
  return p;
}

export function* exterior(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const S = R.skinX;
  const sky = (R.sky = skyPalette(rng));
  R.fog = [sky.hor[0], sky.hor[1], sky.hor[2], 1 / rng.r(4500, 8000)];
  R.fogUp = [sky.zen[0] / sky.hor[0] * 0.6 + 0.4, sky.zen[1] / sky.hor[1] * 0.6 + 0.4, sky.zen[2] / sky.hor[2] * 0.6 + 0.4];
  R.ambS = mulc(mixc(sky.zen, sky.hor, 0.6), 0.62);
  R.ambG = mulc(sky.hor, 0.3);
  R.keyDir = sky.sun;
  R.keyCol = mulc(sky.key, 0.85);
  R.sea = -sky.seaH;
  R.seaCol = mixc(sky.cloud, sky.cloudSh, 0.45);
  R.speed = 15;
  const D = rng.r(460, 760), z1 = -24, z2 = z1 - D, L = D + 48;
  const X = S + 5.5;
  const exX = Math.min(S - rng.r(140, 185), -140 - R.ex);
  const tunnelCol = mulc(R.stone, 0.62);

  // ---- lay out the walk along the face
  const bs = rng.r(280, 430), bwz = rng.r(22, 48), bd = rng.r(50, 130);
  const butt = [];
  for (let z = FAR_Z - rng.r(0, bs); z > -L - FAR_Z; z -= bs) butt.push({ z, kind: 'solid', bd: bd * rng.r(0.8, 1.25) });
  const onPath = butt.filter((b) => b.z < z1 - bwz - 50 && b.z > z2 + bwz + 50);
  for (let k = butt.length - 1; k >= 0; k--) {
    const b = butt[k];
    if (b.z < z1 + bwz + 40 && b.z > z2 - bwz - 40 && !onPath.includes(b)) butt.splice(k, 1);
  }
  const pts = [[X, 0, z1, { yaw: -0.5, pitch: -0.1 }]];
  let y = 0, zs = z1, pin = null;
  const out = () => ({ yaw: -rng.r(0.3, 0.7), pitch: rng.r(-0.3, 0.25) });
  const gap = (zs, ze) => {
    const len = zs - ze;
    if (len < 70) return;
    const hp = rng.r(28, 46);
    if (!pin && len > 2 * hp + 110 && rng.chance(0.75)) {
      const zc = (zs + ze) / 2, dist = rng.r(190, 380), cxp = S + dist;
      pin = { cx: cxp, cz: zc, hp, y };
      const q = hp + 11;
      pts.push([X, y, zc + q, { yaw: -0.3, pitch: -0.15 }], [cxp + q, y, zc + q, { yaw: -0.8, pitch: -0.3 }], [cxp + q, y, zc - q, { yaw: 0.3, pitch: 0.25 }], [X, y, zc - q, { yaw: 0.5, pitch: 0.1 }]);
    } else if (rng.chance(0.6)) {
      const dy = rng.sign() * Math.min(rng.r(18, 60), len * 0.22);
      pts.push([X, y, zs - len * 0.22, out()]);
      y += dy;
      pts.push([X, y, zs - len * 0.78, { yaw: -rng.r(0.3, 0.6), pitch: dy > 0 ? rng.r(-0.35, -0.15) : rng.r(0.1, 0.3) }]);
    } else pts.push([X, y, (zs + ze) / 2, out()]);
  };
  for (const b of onPath) {
    gap(zs, b.z + bwz + 14);
    if (rng.chance(0.85) && b.bd < 150) {
      b.kind = 'around';
      const xo = S + b.bd + 6.5;
      pts.push([X, y, b.z + bwz + 9], [xo, y, b.z + bwz + 9, { yaw: -0.9, pitch: -0.35 }], [xo, y, b.z - bwz - 9, { yaw: 0.2, pitch: 0.3 }], [X, y, b.z - bwz - 9]);
      b.y = y;
    } else {
      b.kind = 'through';
      b.y = y;
      // face the archway squarely on the way in, not the blank flank beside it
      if (pts[pts.length - 1][2] - (b.z + bwz + 50) > 25) pts.push([X, y, b.z + bwz + 50, { yaw: 0.12, pitch: 0.05, wander: 0.3 }]);
      pts.push([X, y, b.z + bwz + 12, { yaw: 0, pitch: 0, wander: 0.3 }], [X, y, b.z - bwz - 6, { yaw: 0, pitch: 0, wander: 0.3 }]);
    }
    zs = b.z - bwz - 14;
  }
  gap(zs, z2);
  pts.push([X, y, z2, { yaw: 0, pitch: 0 }]);
  const yE = y;
  R.exit = [exX, yE, -L];
  yield;

  // ---- the two tunnels through the skin
  // each turns in a tall lit chamber, so neither ends in a dark corner
  // the skin is thick: each tunnel is a tall nave with lit openings high in its walls
  const C = 11, NS = 21, prof = profile(PORTAL.hw, PORTAL.spring), nave = profile(PORTAL.hw, NS);
  g.sweep(prof, [[0, 0, 0], [0, 0, z1 + C]], tunnelCol, MAT.MASONRY, 0.5);
  g.sweep(nave, [[C, 0, z1], [S, 0, z1]], tunnelCol, MAT.MASONRY, 0.5);
  g.sweep(nave, [[S, yE, z2], [exX + C, yE, z2]], tunnelCol, MAT.MASONRY, 0.5);
  g.sweep(prof, [[exX, yE, z2 - C], [exX, yE, -L]], tunnelCol, MAT.MASONRY, 0.5);
  const door = [{ a: -PORTAL.hw, b: PORTAL.hw, sill: 0, spring: PORTAL.spring, arch: true }];
  for (const [x, yy, z, th] of [[C + 0.2, 0, z1, Math.PI / 2], [S - 0.2, 0, z1, -Math.PI / 2], [exX + C + 0.2, yE, z2, Math.PI / 2], [S - 0.2, yE, z2, -Math.PI / 2]]) {
    g.push(); g.translate(x, yy, z); g.rotY(th);
    g.wall(-PORTAL.hw, PORTAL.hw, 0, NS + PORTAL.hw + 1, door, 0, tunnelCol, MAT.MASONRY, 0.5);
    // a lit window over the inner door only: over the mouth it floated against the daylight
    if (th > 0) { g.box(-2.8, 14.4, 0, 2.8, 21.6, 0.5, R.trim, MAT.MASONRY); g.box(-2.2, 15, 0.5, 2.2, 21, 0.6, [1, 0.95, 0.82], MAT.EMISSIVE, 1.4); }
    g.pop();
  }
  for (const [xa, xb, yy, z] of [[C, S, 0, z1], [exX + C, S, yE, z2]]) {
    let sd2 = 1;
    for (let x = xa + 12; x < xb - 8; x += 13) {
      const zz = z + sd2 * (PORTAL.hw - 0.15);
      g.box(x - 1.6, yy + 12, Math.min(zz, zz - sd2 * 0.2), x + 1.6, yy + 18, Math.max(zz, zz - sd2 * 0.2), WARM, MAT.EMISSIVE, 1.5);
      g.box(x - 2.2, yy + 11.2, Math.min(zz, zz - sd2 * 0.5), x + 2.2, yy + 12, Math.max(zz, zz - sd2 * 0.5), R.trim, MAT.SMOOTH);
      if (((x - xa) / 13 | 0) % 3 === 0) R.light(x, yy + 15, z + sd2 * 3, mulc(WARM, 1.6), 30);
      sd2 = -sd2;
    }
    // footbridges crossing the nave overhead
    for (let x = xa + 30; x < xb - 20; x += 52) {
      g.box(x - 1.5, yy + 9.2, z - PORTAL.hw, x + 1.5, yy + 9.8, z + PORTAL.hw, R.trim, MAT.MASONRY);
      g.push(); g.translate(x, yy, z); g.rotY(Math.PI / 2);
      g.arch(-PORTAL.hw, PORTAL.hw, 6.6, 2.4, 9.2, -1.2, 1.2, R.stone, MAT.MASONRY, 0, 8);
      g.pop();
    }
  }
  rotunda(R, 0, z1, C, [Math.PI, -Math.PI / 2], 0, 0, tunnelCol);
  rotunda(R, exX, z2, C, [-Math.PI / 2, 0], Math.PI / 2, yE, tunnelCol);
  for (let x = 20; x < S - 10; x += 26) {
    g.box(x - 0.3, 5, z1 - 5.6, x + 0.3, 5.7, z1 - 5.0, WARM, MAT.EMISSIVE, 2.4);
    R.glow(x, 5.4, z1 - 5, 4, mulc(WARM, 0.7));
    R.light(x, 5.4, z1 - 4, mulc(WARM, 2.2), 20);
  }
  for (let x = exX + 20; x < S - 10; x += 26) {
    g.box(x - 0.3, yE + 5, z2 + 5.0, x + 0.3, yE + 5.7, z2 + 5.6, WARM, MAT.EMISSIVE, 2.4);
    R.glow(x, yE + 5.4, z2 + 5, 4, mulc(WARM, 0.7));
    R.light(x, yE + 5.4, z2 + 4, mulc(WARM, 2.2), 20);
  }
  R.crowd([4, 0.03, z1], [S - 4, 0.03, z1], rng.i(2, 6), 4);
  // ribs, so the tunnels have a rhythm to pass through
  const rib = (x, yy, z) => {
    g.push();
    g.translate(x, yy, z);
    g.rotY(Math.PI / 2);
    g.box(-PORTAL.hw, 0, -0.7, -PORTAL.hw + 0.8, NS, 0.7, R.trim, MAT.MASONRY);
    g.box(PORTAL.hw - 0.8, 0, -0.7, PORTAL.hw, NS, 0.7, R.trim, MAT.MASONRY);
    g.arch(-PORTAL.hw + 0.8, PORTAL.hw - 0.8, NS, PORTAL.hw - 0.8, NS + PORTAL.hw + 1, -0.7, 0.7, R.trim, MAT.MASONRY, 0, 10);
    g.pop();
  };
  for (let x = 14; x < S - 8; x += 13) rib(x, 0, z1);
  for (let x = exX + 14; x < S - 8; x += 13) rib(x, yE, z2);

  // ---- the face of the tower
  const bay = rng.r(26, 44);
  const yLo = Math.min(0, yE), yHi = Math.max(0, yE) + 40;
  g.push();
  g.translate(S, 0, 0);
  g.rotY(Math.PI / 2);
  const u0 = -FAR_Z, u1 = L + FAR_Z;
  g.quad([u0, -FAR_Y, 0], [u1, -FAR_Y, 0], [u1, yLo, 0], [u0, yLo, 0], R.stone, MAT.ARCADE, bay);
  g.wall(u0, u1, yLo, yHi, [
    { a: -z1 - PORTAL.hw, b: -z1 + PORTAL.hw, sill: 0, spring: PORTAL.spring, arch: true },
    { a: -z2 - PORTAL.hw, b: -z2 + PORTAL.hw, sill: yE, spring: yE + PORTAL.spring, arch: true },
  ], 0, R.stone, MAT.ARCADE, bay);
  g.quad([u0, yHi, 0], [u1, yHi, 0], [u1, FAR_Y, 0], [u0, FAR_Y, 0], R.stone, MAT.ARCADE, bay);
  // door surrounds
  for (const [u, yy] of [[-z1, 0], [-z2, yE]]) {
    g.box(u - 10, yy, 0, u - 6.6, yy + 22, 2, R.trim, MAT.MASONRY);
    g.box(u + 6.6, yy, 0, u + 10, yy + 22, 2, R.trim, MAT.MASONRY);
    g.box(u - 12, yy + 22, 0, u + 12, yy + 25, 3, R.trim, MAT.MASONRY);
  }
  g.pop();
  yield;

  // ---- buttresses
  for (const b of butt) {
    const za = b.z + bwz, zb = b.z - bwz, xb = S + b.bd;
    if (b.kind === 'through') {
      const yy = b.y;
      g.box(S, -FAR_Y, zb, xb, yy - 1.6, za, R.stone, MAT.ARCADE, bay, { skip: 'nx,ny,py' });
      g.box(S, yy + 24, zb, xb, FAR_Y, za, R.stone, MAT.ARCADE, bay, { skip: 'nx,ny,py' });
      g.box(S + 12.5, yy - 1.6, zb, xb, yy + 24, za, R.stone, MAT.ARCADE, bay, { skip: 'ny,py' });
      g.quad([S, yy - 1.6, za], [S + 12.5, yy - 1.6, za], [S + 12.5, yy - 1.6, zb], [S, yy - 1.6, zb], R.pave, MAT.MASONRY);
      g.arch(S, S + 12.5, yy + 13, 6.25, yy + 24, zb, za, R.stone, MAT.MASONRY, 0, 10);
      g.box(S + 12.5, yy - 3, zb - 1.5, S + 14, yy + 26, zb, R.trim, MAT.MASONRY);
      g.box(S + 12.5, yy - 3, za, S + 14, yy + 26, za + 1.5, R.trim, MAT.MASONRY);
      // ribs and lamps down the passage
      for (let z = za - 5; z > zb + 2; z -= 9) {
        g.box(S, yy - 1.6, z - 0.6, S + 0.9, yy + 13, z + 0.6, R.trim, MAT.MASONRY);
        g.box(S + 11.6, yy - 1.6, z - 0.6, S + 12.5, yy + 13, z + 0.6, R.trim, MAT.MASONRY);
        g.arch(S + 0.9, S + 11.6, yy + 13, 5.35, yy + 19.6, z - 0.6, z + 0.6, R.trim, MAT.MASONRY, 0, 10);
      }
      for (let z = za - 9.5, sd = 1; z > zb + 6; z -= 18, sd = -sd) {
        const lx = sd > 0 ? S + 12.1 : S + 0.4;
        g.box(lx - 0.3, yy + 5, z - 0.3, lx + 0.3, yy + 5.8, z + 0.3, WARM, MAT.EMISSIVE, 2.4);
        R.glow(lx - sd * 0.5, yy + 5.4, z, 4, mulc(WARM, 0.8));
        R.light(lx - sd * 1.5, yy + 5.4, z, mulc(WARM, 1.2), 22);
      }
      R.crowd([S + 5.5, yy - 1.57, za - 3], [S + 5.5, yy - 1.57, zb + 3], rng.i(1, 4), 3);
    } else {
      g.box(S, -FAR_Y, zb, xb, FAR_Y, za, R.stone, MAT.ARCADE, bay, { skip: 'nx,ny,py' });
    }
    // a slimmer rib on the front of each
    if (b.kind !== 'around') g.box(xb, -FAR_Y, b.z - bwz * 0.45, xb + b.bd * 0.18, FAR_Y, b.z + bwz * 0.45, R.stone, MAT.MASONRY, 0, { skip: 'nx,ny,py' });
    if (b.kind === 'around') {
      // brackets carrying the walk around the nose
      const yy = b.y;
      g.box(S, yy - 9, za, xb + 13, yy - 1.6, za + 16, R.stone, MAT.MASONRY);
      g.box(S, yy - 9, zb - 16, xb + 13, yy - 1.6, zb, R.stone, MAT.MASONRY);
      g.box(xb, yy - 9, zb, xb + 13, yy - 1.6, za, R.stone, MAT.MASONRY);
      g.box(S, yy - 22, za, xb + 6, yy - 9, za + 8, R.stone, MAT.MASONRY);
      g.box(S, yy - 22, zb - 8, xb + 6, yy - 9, zb, R.stone, MAT.MASONRY);
    }
  }
  yield;

  // ---- the walk itself
  road(R, pts, { width: 11, speed: 17, lamps: 70, people: 1.6 });
  for (let k = 0; k < pts.length - 1; k++) {
    const A = pts[k], B = pts[k + 1];
    if (A[0] !== X || B[0] !== X) continue;
    const len = A[2] - B[2], n = Math.max(1, Math.round(len / 16));
    for (let i = 0; i <= n; i++) {
      const t = i / n, z = lerp(A[2], B[2], t), yy = lerp(A[1], B[1], t) - 1.6 - (A[1] !== B[1] ? 1.5 : 0);
      g.box(S, yy - 5, z - 1.2, S + 11, yy, z + 1.2, R.stone, MAT.MASONRY, 0, { skip: 'nx' });
      g.box(S, yy - 11, z - 1.2, S + 5, yy - 5, z + 1.2, R.stone, MAT.MASONRY, 0, { skip: 'nx' });
    }    // life along the ledge: doors, vines and statues against the face, and bays hung out over the drop
    if (A[1] !== B[1] || len < 40) continue;
    const yl = A[1];
    for (let z = A[2] - rng.r(10, 22); z > B[2] + 12; z -= rng.r(20, 36)) {
      if (butt.some((b) => Math.abs(z - b.z) < bwz + 16)) continue;
      const q = rng.f();
      if (q < 0.3) {
        g.box(S, yl, z - 2.6, S + 0.5, yl + 6.4, z + 2.6, R.trim, MAT.MASONRY, 0, { skip: 'nx' });
        g.box(S + 0.5, yl, z - 1.5, S + 0.62, yl + 4.6, z + 1.5, WARM, MAT.EMISSIVE, 1.5);
        g.box(S, yl + 6.4, z - 3.4, S + 1.3, yl + 7.2, z + 3.4, R.trim, MAT.SMOOTH, 0, { skip: 'nx' });
        R.light(S + 3, yl + 3, z, mulc(WARM, 1.1), 16);
        R.crowd([S + 1.6, yl + 0.03, z - 3], [S + 1.6, yl + 0.03, z + 3], rng.i(1, 3), 0.5);
      } else if (q < 0.55) {
        vines(R, [S + 0.12, yl + rng.r(12, 22), z - rng.r(5, 9)], [S + 0.12, yl + rng.r(12, 22), z + rng.r(5, 9)], rng.r(8, 14), 0.9);
        g.box(S, yl, z - 4, S + 1.5, yl + 0.9, z + 4, R.trim, MAT.MASONRY, 0, { skip: 'nx' });
        g.blob(S + 0.9, yl + 1.5, z, 0.9, 1.1, 3.4, [0.24, 0.44, 0.2], MAT.FOLIAGE, 0, rng, 1);
      } else if (q < 0.72) {
        g.box(S, yl, z - 1.6, S + 1.8, yl + 2.2, z + 1.6, R.trim, MAT.MASONRY, 0, { skip: 'nx' });
        g.box(S + 0.3, yl + 2.2, z - 0.8, S + 1.4, yl + 7, z + 0.8, R.dark, MAT.SMOOTH);
        g.box(S + 0.4, yl + 7, z - 0.55, S + 1.3, yl + 8.2, z + 0.55, R.dark, MAT.SMOOTH);
      } else {
        // a bay beyond the parapet, on corbels
        const d = rng.r(11, 16), w = rng.r(6, 9), x0b = S + 11.7;
        g.box(x0b, yl - 1.5, z - w, x0b + d, yl, z + w, R.pave, MAT.MASONRY, 0.5);
        g.box(x0b + d - 0.6, yl, z - w, x0b + d, yl + 1.1, z + w, R.stone, MAT.MASONRY);
        for (const zz of [z - w * 0.6, z + w * 0.6]) {
          g.box(S + 5, yl - 7, zz - 1, x0b + d * 0.5, yl - 1.5, zz + 1, R.stone, MAT.MASONRY);
          g.box(x0b + d * 0.5, yl - 4, zz - 1, x0b + d * 0.9, yl - 1.5, zz + 1, R.stone, MAT.MASONRY);
        }
        const xc = x0b + d * 0.58, r2 = rng.f();
        if (r2 < 0.4) { g.box(xc - 3, yl, z - w + 1.5, xc + 3, yl + 0.8, z + w - 1.5, R.trim, MAT.MASONRY); if (rng.chance(0.5)) tree(R, xc, yl + 0.8, z, 0.8); else { cypress(R, xc, yl + 0.8, z - 2.5, 0.8); cypress(R, xc, yl + 0.8, z + 2.5, 0.65); } }
        else if (r2 < 0.75) house(R, xc, yl, z, Math.min(8, d - 5), w * 1.3, rng.r(5, 9), Math.PI / 2);
        else { crane(R, xc, yl, z, 0.8, rng.r(0, 6.28)); for (let b2 = 0; b2 < 4; b2++) g.box(xc - 3 + b2 * 1.4, yl, z + w - 3, xc - 1.8 + b2 * 1.4, yl + rng.r(0.8, 1.6), z + w - 1.4, R.trim, MAT.SMOOTH); }
        R.crowd([x0b + 1.5, yl + 0.03, z - w + 1], [x0b + 1.5, yl + 0.03, z + w - 1], rng.i(1, 4), 0.6);
      }
    }
  }
  if (pin) {
    const { cx, cz, hp, y: py } = pin, q = hp + 11;
    g.box(cx - hp, -FAR_Y, cz - hp, cx + hp, FAR_Y, cz + hp, R.stone, MAT.ARCADE, bay * 0.6, { skip: 'ny,py' });
    g.box(cx - hp * 0.6, -FAR_Y, cz - hp - 6, cx + hp * 0.6, FAR_Y, cz + hp + 6, R.stone, MAT.MASONRY, 0, { skip: 'ny,py' });
    g.box(cx - hp - 6, -FAR_Y, cz - hp * 0.6, cx + hp + 6, FAR_Y, cz + hp * 0.6, R.stone, MAT.MASONRY, 0, { skip: 'ny,py' });
    g.box(cx - hp - 17, py - 8, cz - hp - 17, cx + hp + 17, py - 1.6, cz + hp + 17, R.trim, MAT.MASONRY);
    g.box(cx - hp - 9, py - 20, cz - hp - 9, cx + hp + 9, py - 8, cz + hp + 9, R.stone, MAT.MASONRY);
    for (const s of [1, -1]) span(R, S + 11, cz + s * q, cx - hp - 17, cz + s * q, py, 9, { noDeck: true, spans: rng.i(2, 3), lights: false });
    for (let k = 0; k < 10; k++) {
      const yy = py + rng.sign() * rng.r(60, 1500), d = rng.r(4, 12);
      g.box(cx - hp - d, yy - 2, cz - hp - d, cx + hp + d, yy, cz + hp + d, R.trim, MAT.MASONRY);
    }
    for (let k = 0; k < 200; k++) {
      const yy = py + (rng.f() - 0.5) * 3000, a = rng.i(0, 3), t = rng.r(-hp, hp);
      const gx = a === 0 ? cx - hp - 1 : a === 1 ? cx + hp + 1 : cx + t, gz = a === 2 ? cz - hp - 1 : a === 3 ? cz + hp + 1 : cz + t;
      R.glow(gx, yy, gz, 5, mulc(WARM, 0.55));
    }
    R.flock(cx, py + 60, cz, hp * 2.2, rng.i(14, 30));
  }
  R.ways.unshift({ p: [S - 3, PORTAL.eye, z1], speed: 38, yaw: 0, pitch: 0, wander: 0.5 });
  R.ways.unshift({ p: [6, PORTAL.eye, z1], speed: 22, yaw: 0, pitch: 0, wander: 0.5 });
  R.ways.unshift({ p: [0, PORTAL.eye, z1 + 6], speed: 17, yaw: 0, pitch: 0.3, wander: 0.5 });
  R.ways.unshift({ p: [0, PORTAL.eye, 0], speed: 17, yaw: 0, pitch: 0, wander: 1 });
  R.way(S - 3, yE + PORTAL.eye, z2, { speed: 38, wander: 0.5, step: 14 });
  R.way(exX + 24, yE + PORTAL.eye, z2, { speed: 38, wander: 0.5, step: 14 });
  R.way(exX + 6, yE + PORTAL.eye, z2, { speed: 17, wander: 0.5, step: 14, pitch: 0.3 });
  R.way(exX, yE + PORTAL.eye, z2 - 6, { speed: 17, wander: 0.5, pitch: 0.3 });
  R.way(exX, yE + PORTAL.eye, -L, { speed: 11 });
  yield;

  // ---- life on the face: ledges, hanging villages, stairs, gardens
  const pyLo = Math.min(...pts.map((p) => p[1])) - 40, pyHi = Math.max(...pts.map((p) => p[1])) + 45;
  const near = butt.filter((b) => b.z < z1 + 2600 && b.z > z2 - 2600);
  for (let k = 0; k < near.length - 1; k++) {
    const A = near[k], B = near[k + 1];
    const za = A.z - bwz, zb = B.z + bwz, len = za - zb;
    const close = za < z1 + 500 && zb > z2 - 500;
    const n = close ? rng.i(10, 18) : rng.i(4, 8);
    for (let i = 0; i < n; i++) {
      const yy = rng.sign() * rng.r(45, close ? 1300 : 1800), d = rng.r(5, 22), t = rng.r(1.5, 5);
      if (yy > pyLo && yy < pyHi) continue;
      g.box(S, yy - t, zb, S + d, yy, za, R.trim, MAT.MASONRY, 0, { skip: 'nx,pz,nz' });
      // arches under the deeper ledges
      if (d > 12) {
        g.push();
        g.translate(S, 0, za);
        g.rotY(Math.PI / 2);
        const na = Math.max(2, Math.round(len / 40)), sp = len / na;
        for (let a = 0; a < na; a++) g.arch(a * sp + 2, (a + 1) * sp - 2, yy - t - sp * 0.4, sp * 0.4 - 1, yy - t, 0, d * 0.8, R.stone, MAT.MASONRY, 0, 8);
        g.pop();
      }
      const dAbs = Math.abs(yy);
      if (close && d > 9 && dAbs < 700) {
        const what = rng.f();
        if (what < 0.5) {
          for (let z = za - 6; z > zb + 6; z -= rng.r(6, 12)) {
            if (rng.chance(0.25)) continue;
            house(R, S + d * 0.5 + rng.r(-1, 1), yy, z, Math.min(d - 3, rng.r(5, 9)), rng.r(5, 8), rng.r(4, 12));
            if (rng.chance(0.25)) R.glow(S + d, yy + 3, z, 3.5, mulc(WARM, 0.7));
          }
        } else if (what < 0.8) {
          for (let z = za - 6; z > zb + 6; z -= rng.r(5, 14)) {
            if (rng.chance(0.3)) cypress(R, S + d * rng.r(0.3, 0.8), yy, z, rng.r(0.8, 1.4));
            else tree(R, S + d * rng.r(0.3, 0.7), yy, z, rng.r(0.8, 1.6));
          }
          vines(R, [S + d, yy - 0.2, zb + 3], [S + d, yy - 0.2, za - 3], rng.r(10, 30), 0.35);
        }
        if (dAbs < 260) R.crowd([S + d - 1.5, yy + 0.03, zb + 6], [S + d - 1.5, yy + 0.03, za - 6], rng.i(2, 7), 1);
      }
      if (close && rng.chance(0.5)) {
        // a stair slanting up the face from this ledge
        const rise = Math.min(rng.r(40, 140), yy < pyLo ? pyLo - yy - 5 : 1e9), run = Math.min(len * 0.8, rise * 1.6), zs0 = lerp(za, zb, rng.r(0.05, 0.2));
        g.push();
        g.translate(S, yy, zs0);
        g.rotX(Math.atan2(rise, run));
        g.box(0, -2, -Math.hypot(rise, run), 5, 0, 0, R.pave, MAT.STEPS, 0.6, { skip: 'nx' });
        g.box(5, -2, -Math.hypot(rise, run), 5.6, 1.2, 0, R.stone, MAT.MASONRY);
        g.pop();
        if (dAbs < 300) R.crowd([S + 2.5, yy + 0.2, zs0], [S + 2.5, yy + rise + 0.2, zs0 - run], rng.i(1, 4), 1.5);
      }
    }
    // flying bridge between the noses of neighbouring buttresses
    if (rng.chance(0.6)) {
      const yy = rng.sign() * rng.r(80, 900), xx = S + Math.min(A.bd, B.bd) * rng.r(0.5, 0.95);
      if ((yy < pyLo - 20 || yy > pyHi + 20) && !(pin && Math.abs((za + zb) / 2 - pin.cz) < 50)) span(R, xx, za, xx, zb, yy, rng.r(7, 12), { spans: rng.i(1, 3), people: Math.abs(yy) < 250 ? 4 : 0 });
    }
    yield;
  }
  // lights scattered up and down the face
  for (let k = 0; k < 2600; k++) {
    const z = rng.r(z2 - 2500, z1 + 2500), yy = (rng.f() - 0.5) * 2 * 2200 * Math.sqrt(rng.f());
    R.glow(S + 1, yy, z, rng.r(4, 8), mulc(WARM, rng.r(0.3, 0.6)));
  }
  // far out in the haze: other limbs of the tower
  // nearer pinnacles, so the open side is never just empty sky
  for (let k = 0, nn = rng.i(4, 8); k < nn; k++) {
    const px = S + rng.r(620, 1700), pz = rng.r(z2 - 900, z1 + 900), pr = rng.r(26, 80), top = rng.r(200, 2600);
    g.box(px - pr, -FAR_Y, pz - pr, px + pr, top, pz + pr, R.stone, MAT.ARCADE, pr * 0.45, { skip: 'ny' });
    g.box(px - pr * 0.6, top, pz - pr * 0.6, px + pr * 0.6, top + pr * 1.4, pz + pr * 0.6, R.stone, MAT.MASONRY, 0, { skip: 'ny' });
    for (let yy = rng.r(-300, 0); yy < top - 40; yy += rng.r(120, 260)) g.box(px - pr - 5, yy, pz - pr - 5, px + pr + 5, yy + 6, pz + pr + 5, R.trim, MAT.MASONRY);
    if (rng.chance(0.6)) R.glow(px - pr - 2, rng.r(-100, 300), pz, 8, mulc(WARM, 0.6));
  }
  const nf = rng.i(4, 8);
  for (let k = 0; k < nf; k++) {
    const fx = S + rng.r(1800, 7000), fz = rng.r(z2 - 5000, z1 + 5000), fr = rng.r(180, 700);
    g.cyl(fx, -FAR_Y, fz, fr, fr * rng.r(0.75, 1), FAR_Y, 20, R.stone, MAT.ARCADE, 60, { caps: false });
    if (rng.chance(0.6)) {
      const by = fz < z1 + 300 && fz > z2 - 300 ? (rng.chance(0.5) ? pyHi + rng.r(200, 800) : pyLo - rng.r(150, 600)) : rng.r(-600, 900);
      g.box(S, by - 30, fz - 20, fx, by, fz + 20, R.stone, MAT.MASONRY, 0, { skip: 'nx,px' });
      g.push();
      g.translate(S, 0, fz);
      const na = Math.max(3, Math.round((fx - S) / 500)), sp = (fx - S) / na;
      for (let a = 0; a < na; a++) {
        g.arch(a * sp + 20, (a + 1) * sp - 20, by - 30 - sp * 0.42, sp * 0.4, by - 30, -18, 18, R.stone, MAT.MASONRY, 0, 12);
        if (a > 0) g.box(a * sp - 20, -FAR_Y, -18, a * sp + 20, by - 30, 18, R.stone, MAT.MASONRY, 0, { skip: 'ny,py' });
      }
      g.pop();
    }
  }
  for (let k = 0; k < 6; k++) R.flock(S + rng.r(20, 200), rng.r(-150, 200), rng.r(z2, z1), rng.r(40, 120), rng.i(10, 30));
}
