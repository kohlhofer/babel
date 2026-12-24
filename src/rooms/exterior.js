// Outside. The path breaks through the skin of the tower and follows its face
// for a while. The tower is a mountain: above the walk it draws in, storey by
// storey, and below it spreads in terraces, each wider than the last, with
// churches, houses and spires standing on them, down into the cloud.
import { MAT } from '../geo.js';
import { mulc, mixc, lerp, clamp } from '../rng.js';
import { PORTAL, SHORE, upward, palette, road, skyPalette, tree, cypress, snag, vines, crane, scaffold, rubble } from './common.js';
import { VOID, facade, facadeBetween, facadeBox, moulding, parapet, ringArch, portalFrame } from './arch.js';
import { shack, leavings } from './ruin.js';
import { pinnacle, spire, church } from './gothic.js';
import { span } from './shaft.js';
import { rotunda, tube, tunnelProfile } from './passage.js';

const TURN = 0.6; // radians the plan bends by at each corner

export function* exterior(R) {
  const rng = R.rng, g = R.g;
  palette(R);
  const S = R.skinX;
  const sky = (R.sky = skyPalette(rng, R.climate.hour, R.climate.air));
  R.fog = [sky.hor[0], sky.hor[1], sky.hor[2], 1 / rng.r(1500, 2600)];
  R.fogUp = [sky.zen[0] / sky.hor[0] * 0.6 + 0.4, sky.zen[1] / sky.hor[1] * 0.6 + 0.4, sky.zen[2] / sky.hor[2] * 0.6 + 0.4];
  R.ambS = mulc(mixc(sky.zen, sky.hor, 0.45), 0.5);
  R.ambG = mulc(sky.hor, 0.2);
  // the sun rakes along the face, so every ledge and reveal throws its shadow
  { const a = rng.sign() * rng.r(0.75, 1.25), e = Math.max(0.42, Math.asin(sky.sun[1])); sky.sun = [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)]; }
  R.keyDir = sky.sun;
  R.keyCol = mulc(sky.key, 1.9);
  R.sunReach = 300; R.sunAbove = 260;
  R.fine = 170; R.coarse = 520; R.detailReach = 260;
  R.seaCol = mixc(sky.cloud, sky.cloudSh, 0.45);
  R.speed = 10;
  const D = rng.r(145, 190), z1 = -24, z2 = z1 - D, L = D + 48;
  const X = S + 5.5;
  const exX = S - rng.r(SHORE + 2, SHORE + 10);
  const tunnelCol = mulc(R.stone, 0.62);

  // ---- lay out the walk along the face
  const EDGE = 300; // the face runs straight this far past either door
  const zTop = z1 + EDGE, zBot = z2 - EDGE;
  const bs = rng.r(120, 180), bwz = rng.r(9, 15), bd = rng.r(20, 32);
  const butt = [];
  for (let z = zTop - rng.r(20, bs); z > zBot + 20; z -= bs) butt.push({ z, kind: 'solid', bd: bd * rng.r(0.85, 1.2), up: rng.r(34, 80) });
  // one always stands about halfway: going out round it is what shows the
  // flank of the mountain falling away on either side
  const bm = (z1 + z2) / 2 + rng.r(-0.06, 0.06) * D;
  for (let k = butt.length - 1; k >= 0; k--) if (Math.abs(butt[k].z - bm) < bs * 0.8) butt.splice(k, 1);
  butt.push({ z: bm, kind: 'solid', bd: Math.max(26, bd * rng.r(0.95, 1.2)), up: rng.r(34, 80) });
  butt.sort((a, b) => b.z - a.z);
  const onPath = butt.filter((b) => b.z < z1 - bwz - 40 && b.z > z2 + bwz + 40);
  for (let k = butt.length - 1; k >= 0; k--) {
    const b = butt[k];
    if (b.z < z1 + bwz + 30 && b.z > z2 - bwz - 30 && !onPath.includes(b)) butt.splice(k, 1);
  }
  const pts = [[X, 0, z1, { yaw: -0.5, pitch: -0.1 }]];
  let y = 0, zs = z1, pin = null;
  const out = () => ({ yaw: -rng.r(0.5, 1.05), pitch: -rng.r(0.18, 0.36) });
  const gap = (zs, ze) => {
    const len = zs - ze;
    if (len < 50) return;
    const hp = rng.r(9, 13);
    if (!pin && len > 2 * hp + 60 && rng.chance(0.22)) {
      // now and then a way out to a tower that stands on the terraces
      const zc = (zs + ze) / 2, dist = rng.r(46, 58), cxp = S + dist;
      pin = { cx: cxp, cz: zc, hp, y };
      const q = hp + 11;
      pts.push([X, y, zc + q, { yaw: -0.3, pitch: -0.15, both: true }], [cxp + q, y, zc + q, { yaw: -0.8, pitch: -0.3, both: true }], [cxp + q, y, zc - q, { yaw: 0.3, pitch: 0.25, both: true }], [X, y, zc - q, { yaw: 0.5, pitch: 0.1 }]);
    } else if (rng.chance(0.92)) {
      const dy = upward(rng) * Math.min(rng.r(8, 24), len * 0.16);
      pts.push([X, y, zs - len * 0.22, out()]);
      y += dy;
      pts.push([X, y, zs - len * 0.78, { yaw: -rng.r(0.3, 0.6), pitch: -rng.r(0.1, 0.3) }]);
    } else pts.push([X, y, (zs + ze) / 2, out()]);
  };
  for (const b of onPath) {
    gap(zs, b.z + bwz + 14);
    if (rng.chance(0.93) && b.bd < 60) {
      b.kind = 'around';
      const xo = S + b.bd + 6.5;
      pts.push([X, y, b.z + bwz + 9], [xo, y, b.z + bwz + 9, { yaw: -0.9, pitch: -0.3 }], [xo, y, b.z - bwz - 9, { yaw: -0.4, pitch: -0.1 }], [X, y, b.z - bwz - 9]);
      b.y = y;
    } else {
      b.kind = 'through';
      b.y = y;
      // face the archway squarely on the way in, not the blank flank beside it
      if (pts[pts.length - 1][2] - (b.z + bwz + 34) > 18) pts.push([X, y, b.z + bwz + 34, { yaw: 0.12, pitch: 0.05, wander: 0.3 }]);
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
  // each turns in a tall chamber open to the sky; the naves between have
  // fallen in here and there, and that is all the light they get
  const C = 11, NS = 21, prof = tunnelProfile(PORTAL.hw, PORTAL.spring), nave = tunnelProfile(PORTAL.hw, NS);
  g.sweep(prof, [[0, 0, 0], [0, 0, z1 + C]], tunnelCol, MAT.MASONRY, 0.5);
  const breaks = (len) => { const h = []; for (let s = rng.r(18, 30); s < len - 14; s += rng.r(34, 62)) h.push({ s, len: rng.r(8, 15) }); return h; };
  tube(R, nave, NS, [[C, 0, z1], [S, 0, z1]], tunnelCol, breaks(S - C));
  tube(R, nave, NS, [[S, yE, z2], [exX + C, yE, z2]], tunnelCol, breaks(S - exX - C));
  g.sweep(prof, [[exX, yE, z2 - C], [exX, yE, -L]], tunnelCol, MAT.MASONRY, 0.5);
  const door = [{ a: -PORTAL.hw, b: PORTAL.hw, sill: 0, spring: PORTAL.spring, arch: true }];
  for (const [x, yy, z, th] of [[C + 0.2, 0, z1, Math.PI / 2], [S - 0.2, 0, z1, -Math.PI / 2], [exX + C + 0.2, yE, z2, Math.PI / 2], [S - 0.2, yE, z2, -Math.PI / 2]]) {
    g.push(); g.translate(x, yy, z); g.rotY(th);
    g.wall(-PORTAL.hw, PORTAL.hw, 0, NS + PORTAL.hw + 1, door, 0, tunnelCol, MAT.MASONRY, 0.5);
    ringArch(g, 0, PORTAL.spring, PORTAL.hw - 0.7, PORTAL.hw - 0.7, 0.7, 0, 0.5, 13, R.trim);
    g.pop();
  }
  for (const [xa, xb, yy, z] of [[C, S, 0, z1], [exX + C, S, yE, z2]]) {
    // blind windows down both sides, and footbridges overhead, not all whole
    for (const sd of [0, Math.PI]) {
      g.push(); g.translate(0, yy, z); g.rotY(sd); g.translate(0, 0, -PORTAL.hw);
      for (let x = xa + 7.5; x < xb - 8; x += 13) {
        const u = sd ? -x : x;
        g.quad([u - 1.7, 11.5, 0.03], [u + 1.7, 11.5, 0.03], [u + 1.7, 17, 0.03], [u - 1.7, 17, 0.03], VOID, MAT.SMOOTH);
        ringArch(g, u, 16.8, 1.7, 1.7, 0.5, 0, 0.35, 7, R.trim);
        moulding(g, u - 2.4, u + 2.4, 10.9, 0.6, 0.6, R.trim);
        for (const s of [-1, 1]) g.box(u + s * 1.95 - 0.2, 11.5, 0, u + s * 1.95 + 0.2, 16.8, 0.3, R.trim, MAT.SMOOTH, 0, { skip: 'nz' });
      }
      g.pop();
    }
    for (let x = xa + 30; x < xb - 20; x += 52) {
      const zc = rng.chance(0.35) ? rng.r(-2, 2) : 99;
      g.box(x - 1.5, yy + 9.2, z - PORTAL.hw, x + 1.5, yy + 9.8, z + Math.min(zc, PORTAL.hw), R.trim, MAT.MASONRY);
      if (zc > 90) { g.push(); g.translate(x, yy, z); g.rotY(Math.PI / 2); g.arch(-PORTAL.hw, PORTAL.hw, 6.6, 2.4, 9.2, -1.2, 1.2, R.stone, MAT.MASONRY, 0, 8); g.pop(); }
    }
  }
  rotunda(R, 0, z1, C, [Math.PI, -Math.PI / 2], 0, 0, tunnelCol);
  rotunda(R, exX, z2, C, [-Math.PI / 2, 0], Math.PI / 2, yE, tunnelCol);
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

  // ---- the shape of the mountain: terraces below, setbacks above
  const yMin = Math.min(...pts.map((p) => p[1])), yMax = Math.max(...pts.map((p) => p[1]));
  const low = [], high = []; // {y, a, b}: a level floor from a to b metres out from the face
  for (let k = 0, yy = yMin, d = 0, dr = rng.r(38, 46), dp = rng.r(19, 24); k < 9; k++) {
    yy -= dr; low.push({ y: yy, a: d, b: d + dp }); d += dp;
    dr *= rng.r(1.03, 1.1); dp *= rng.r(1.12, 1.19);
  }
  for (let k = 0, yy = yMax + 40 + rng.r(38, 56), d = 0, up = rng.r(66, 82), dp = rng.r(9, 13); k < 6; k++) {
    high.push({ y: yy, a: d - dp, b: d }); d -= dp; yy += up;
    up *= rng.r(0.84, 0.95); dp *= rng.r(1.15, 1.35);
  }
  R.sea = low[7].y; R.seaSoft = 150; sky.seaH = 5 - low[7].y;
  R.lo = low[2].y - 2;
  // the plan: a straight face, bent back at both ends. Each side has its own
  // frame, x outward and z along, so that all are built alike.
  const T2 = Math.tan(TURN / 2), sides = [{ main: true, M: () => g.translate(S, 0, 0), hi: (d) => zTop + d * T2, lo: (d) => zBot - d * T2 }];
  for (const s of [1, -1]) {
    let px = S, pz = s > 0 ? zTop : zBot;
    for (let k = 1, len = 330; k <= 2; k++, len = 900) {
      const th = s * k * TURN, qx = px, qz = pz, l = len, bent = k < 2;
      sides.push({ out: k, M: () => { g.translate(qx, 0, qz); g.rotY(-th); }, hi: s > 0 ? (d) => l + (bent ? d * T2 : 0) : (d) => d * T2, lo: s > 0 ? (d) => -d * T2 : (d) => -l - (bent ? d * T2 : 0) });
      px -= Math.sin(k * TURN) * len; pz += s * Math.cos(k * TURN) * len;
    }
  }

  // ---- the face of the tower
  const bay = rng.r(9, 13);
  const yLo = yMin, yHi = yMax + 40;
  g.push();
  g.translate(S, 0, 0);
  g.rotY(Math.PI / 2);
  const u0 = -zTop, u1 = -zBot;
  facade(R, u0, u1, low[0].y, yLo, bay, R.stone, { depth: 9 });
  facade(R, u0, u1, yHi, high[0].y, bay, R.stone, { depth: 9 });
  // the band the doors are in: windowed up to either side of each
  const d1 = -z1, d2 = -z2, half = 14, sub = (yHi - yLo) / Math.max(1, Math.round((yHi - yLo) / (bay * 1.6))) / 1.6 - 1e-4;
  facade(R, u0, d1 - half, yLo, yHi, sub, R.stone, { depth: 9 });
  facade(R, d1 + half, d2 - half, yLo, yHi, sub, R.stone, { depth: 9 });
  facade(R, d2 + half, u1, yLo, yHi, sub, R.stone, { depth: 9 });
  for (const [u, yy] of [[d1, 0], [d2, yE]]) {
    g.wall(u - half, u + half, yLo, yHi, [{ a: u - PORTAL.hw, b: u + PORTAL.hw, sill: yy, spring: yy + PORTAL.spring, arch: true }], 0, R.stone, MAT.MASONRY);
    portalFrame(R, u, yy, PORTAL.hw, PORTAL.spring);
  }
  g.pop();
  yield;

  // ---- buttresses
  for (const b of butt) {
    const za = b.z + bwz, zb = b.z - bwz, xb = S + b.bd;
    if (b.kind === 'through') {
      const yy = b.y;
      facadeBox(R, S, low[0].y, zb, xb, yy - 1.6, za, bay * 0.7, R.stone, 'nx');
      facadeBox(R, S, yy + 24, zb, xb, yy + 24 + b.up, za, bay * 0.7, R.stone, 'nx');
      facadeBox(R, S + 12.5, yy - 1.6, zb, xb, yy + 24, za, 24 / 1.6 / 1.01, R.stone, 'nx', { plain: true, depth: 2 });
      g.quad([S + 12.5, yy - 1.6, zb], [S + 12.5, yy - 1.6, za], [S + 12.5, yy + 24, za], [S + 12.5, yy + 24, zb], R.stone, MAT.MASONRY);
      g.quad([S, yy - 1.6, za], [S + 12.5, yy - 1.6, za], [S + 12.5, yy - 1.6, zb], [S, yy - 1.6, zb], R.pave, MAT.MASONRY);
      g.arch(S, S + 12.5, yy + 13, 6.25, yy + 24, zb, za, R.stone, MAT.MASONRY, 0, 10);
      g.box(S + 12.5, yy - 3, zb - 1.5, S + 14, yy + 26, zb, R.trim, MAT.MASONRY);
      g.box(S + 12.5, yy - 3, za, S + 14, yy + 26, za + 1.5, R.trim, MAT.MASONRY);
      // ribs down the passage
      for (let z = za - 5; z > zb + 2; z -= 9) {
        g.box(S, yy - 1.6, z - 0.6, S + 0.9, yy + 13, z + 0.6, R.trim, MAT.MASONRY);
        g.box(S + 11.6, yy - 1.6, z - 0.6, S + 12.5, yy + 13, z + 0.6, R.trim, MAT.MASONRY);
        g.arch(S + 0.9, S + 11.6, yy + 13, 5.35, yy + 19.6, z - 0.6, z + 0.6, R.trim, MAT.MASONRY, 0, 10);
      }
    } else {
      facadeBox(R, S, low[0].y, zb, xb, (b.y === undefined ? yMax : b.y) + 24 + b.up, za, bay * 0.7, R.stone, 'nx');
    }
    // drawn in by one step near the top, and crowned
    {
      const t = (b.y === undefined ? yMax : b.y) + 24 + b.up, w = bwz * 0.62, xm = S + b.bd * 0.7;
      g.quad([S, t, za], [xb, t, za], [xb, t, zb], [S, t, zb], R.pave, MAT.MASONRY);
      g.box(S, t - 1.2, za, xb + 1, t + 0.3, za + 1, R.trim, MAT.SMOOTH, 0, { skip: 'nx' });
      g.box(S, t - 1.2, zb - 1, xb + 1, t + 0.3, zb, R.trim, MAT.SMOOTH, 0, { skip: 'nx' });
      g.box(xb, t - 1.2, zb, xb + 1, t + 0.3, za, R.trim, MAT.SMOOTH, 0, { skip: 'nx,pz,nz' });
      for (const z of [zb + 1.6, za - 1.6]) { pinnacle(R, xb - 1.6, t, z, 1.5, rng.r(15, 22)); pinnacle(R, S + b.bd * 0.45, t, z, 1.2, rng.r(9, 13)); }
      if (b.bd > 24 && rng.chance(0.75)) spire(R, xm - 1, t, b.z, Math.min(w, b.bd * 0.26), rng.r(44, 76), b.kind !== 'solid');
    }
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
  const legs = road(R, pts, { width: 11, speed: 10, lamps: 50, side: 4.45, ends: true, outer: true, railH: 0.82, parapetStyle: 1 }); // along the outer parapet, low enough to look over
  // the ledge goes on a little way past either door, and is closed off there
  for (const [z, e, yy] of [[z1, 1, 0], [z2, -1, yE]]) {
    const za = Math.max(z, z + e * 13), zb = Math.min(z, z + e * 13);
    g.box(S, yy - 1.66, zb, S + 11, yy + 0.03, za, R.pave, MAT.MASONRY, 0.5);
    g.box(S, yy - 6, (za + zb) / 2 - 3, S + 7, yy - 1.66, (za + zb) / 2 + 3, R.stone, MAT.MASONRY, 0, { skip: 'nx' });
    g.push(); g.translate(X, yy, za); parapet(R, 5.85, 0, 13, 0, R.stone, 1, { h: 0.82 }); g.pop();
    g.push(); g.translate(S, yy, z + e * 13); g.rotY(-Math.PI / 2); parapet(R, 0, 0, 11, 0, R.stone, 1); g.pop();
  }
  for (let k = 0; k < pts.length - 1; k++) {
    const A = pts[k], B = pts[k + 1];
    if (A[0] !== X || B[0] !== X) continue;
    const len = A[2] - B[2], n = Math.max(1, Math.round(len / 16));
    for (let i = 0; i <= n; i++) {
      const t = i / n, z = lerp(A[2], B[2], t), yy = A[1] + Math.min(legs[k].at(Math.max(0, len * t - 1.2)), legs[k].at(Math.min(len, len * t + 1.2))) - 1.66 - (k % 2) * 0.05 - (A[1] !== B[1] ? 1 : 0);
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
        g.box(S + 0.5, yl, z - 1.5, S + 0.56, yl + 4.6, z + 1.5, VOID, MAT.SMOOTH);
        if (rng.chance(0.6)) { g.push(); g.translate(S + 0.7, yl, z - 1.5); g.rotY(rng.r(-1.4, -0.2)); g.rotX(rng.r(-0.06, 0.06)); g.box(0, 0, 0, 0.14, 4.5, 2.6, R.wood, MAT.WOOD); g.pop(); }
        g.box(S, yl + 6.4, z - 3.4, S + 1.3, yl + 7.2, z + 3.4, R.trim, MAT.SMOOTH, 0, { skip: 'nx' });
      } else if (q < 0.55) {
        vines(R, [S + 0.12, yl + rng.r(12, 22), z - rng.r(5, 9)], [S + 0.12, yl + rng.r(12, 22), z + rng.r(5, 9)], rng.r(8, 14), 0.9);
        g.box(S, yl, z - 4, S + 1.5, yl + 0.9, z + 4, R.trim, MAT.MASONRY, 0, { skip: 'nx' });
        g.blob(S + 0.9, yl + 1.5, z, 0.9, 1.1, 3.4, [0.2, 0.31, 0.15], MAT.FOLIAGE, 0, rng, 1);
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
        if (r2 < 0.4) { g.box(xc - 3, yl, z - w + 1.5, xc + 3, yl + 0.8, z + w - 1.5, R.trim, MAT.MASONRY); (rng.chance(0.5) ? tree : snag)(R, xc, yl + 0.8, z, 0.8); }
        else if (r2 < 0.7) { scaffold(R, xc, yl, z, Math.min(7, d - 5), w * 1.5, rng.r(8, 15)); shack(R, xc, yl, z, w * 1.1, Math.min(5, d - 6), 3, -Math.PI / 2, 0, { lean: true }); leavings(R, xc, yl, z, 4, 3); }
        else { crane(R, xc, yl, z, 0.8, rng.r(0, 6.28)); for (let b2 = 0; b2 < 4; b2++) g.box(xc - 3 + b2 * 1.4, yl, z + w - 3, xc - 1.8 + b2 * 1.4, yl + rng.r(0.8, 1.6), z + w - 1.4, R.trim, MAT.SMOOTH); }
      }
    }
  }
  if (pin) {
    const { cx, cz, hp, y: py } = pin, q = hp + 11, foot = low.find((l) => cx - S < l.b).y;
    // it rises from the terrace below, broad at the foot, and ends in a spire
    facadeBox(R, cx - hp - 5, foot, cz - hp - 5, cx + hp + 5, py - 20, cz + hp + 5, (hp + 5) / 2, R.stone, '', { depth: 2 });
    g.box(cx - hp - 6, py - 20, cz - hp - 6, cx + hp + 6, py - 8, cz + hp + 6, R.stone, MAT.MASONRY);
    g.box(cx - hp - 17, py - 8, cz - hp - 17, cx + hp + 17, py - 1.66, cz + hp + 17, R.trim, MAT.MASONRY);
    spire(R, cx, py - 1.66, cz, hp, rng.r(95, 125), true);
    for (const s of [1, -1]) span(R, S + 11, cz + s * q, cx - hp - 17, cz + s * q, py, 9, { noDeck: true, spans: 2 });
    R.take(cx - hp - 18, foot, cz - hp - 18, cx + hp + 18, py + 130, cz + hp + 18);
    for (const s of [1, -1]) R.take(S, foot, cz + s * q - 6, cx, py + 12, cz + s * q + 6);
    R.flock(cx, py + 40, cz, hp * 2.4, rng.i(14, 30));
  }
  R.ways.unshift({ p: [S - 3, PORTAL.eye, z1], speed: 13, yaw: 0, pitch: 0, wander: 0.5 });
  R.ways.unshift({ p: [6, PORTAL.eye, z1], speed: 11, yaw: 0, pitch: 0, wander: 0.5 });
  R.ways.unshift({ p: [0, PORTAL.eye, z1 + 6], speed: 10, yaw: 0, pitch: 0.3, wander: 0.5 });
  R.ways.unshift({ p: [0, PORTAL.eye, 0], speed: 10, yaw: 0, pitch: 0, wander: 1 });
  R.way(S - 3, yE + PORTAL.eye, z2, { speed: 13, wander: 0.5, step: 14 });
  R.way(exX + 24, yE + PORTAL.eye, z2, { speed: 13, wander: 0.5, step: 14 });
  R.way(exX + 6, yE + PORTAL.eye, z2, { speed: 10, wander: 0.5, step: 14, pitch: 0.3 });
  R.way(exX, yE + PORTAL.eye, z2 - 6, { speed: 10, wander: 0.5, pitch: 0.3 });
  R.way(exX, yE + PORTAL.eye, -L, { speed: 10 });
  yield;

  // ---- the mountain itself
  for (const b of butt) R.take(S, low[0].y, b.z - bwz - 3, S + b.bd + 3, yMax + 100, b.z + bwz + 3);
  for (const f of sides) {
    g.push(); f.M();
    // is a stretch of this side close enough to be looked at?
    const near = (k, z) => f.main && k < 2 && z < z1 + 70 && z > z2 - 70;
    const wall = (d, y0, y1, b) => facadeBetween(R, d, f.hi(d), d, f.lo(d), y0, y1, b, R.stone, { depth: 5 });
    const floor = (t) => g.quad([t.a, t.y, f.hi(t.a)], [t.b, t.y, f.hi(t.b)], [t.b, t.y, f.lo(t.b)], [t.a, t.y, f.lo(t.a)], R.pave, MAT.MASONRY);
    const ribs = (d, y0, y1, b, every, s, fine) => {
      if (f.out === 2) return;
      // buttresses on the lines between the windows, each ending in a pinnacle
      const W = f.hi(d) - f.lo(d), n = Math.max(1, Math.round(W / b)), B = W / n;
      for (let i = every; i < n; i += every) {
        const z = f.hi(d) - i * B, t = Math.min(s, B * 0.15), h = rng.r(0.9, 1.15);
        g.box(d, y0, z - t, d + s * 2.4, lerp(y0, y1, 0.6), z + t, R.stone, MAT.MASONRY, 0, { skip: 'nx,ny' });
        g.box(d, lerp(y0, y1, 0.6), z - t, d + s * 1.3, y1 + 1.4, z + t, R.stone, MAT.MASONRY, 0, { skip: 'nx,ny' });
        if (fine) pinnacle(R, d + s * 0.6, y1 + 1.4, z, t * 0.95, s * 8 * h);
        else g.cyl(d + s * 0.6, y1 + 1.4, z, t * 1.3, 0.02, y1 + 1.4 + s * 6 * h, 4, R.trim, MAT.SMOOTH, 0, { caps: false });
      }
    };
    const rim = (d, y) => g.box(d - 0.8, y - 0.9, f.lo(d), d + 1, y + 1.3, f.hi(d), R.trim, MAT.MASONRY, 0, { skip: 'ny' });
    if (!f.main) wall(0, low[0].y, high[0].y, bay * 1.3);
    for (let k = 0; k < high.length; k++) {
      const t = high[k], y1 = k + 1 < high.length ? high[k + 1].y : t.y + 50, b = bay * 1.25;
      floor(t); rim(t.b, t.y);
      wall(t.a, t.y, y1, b);
      ribs(t.a, t.y, y1, b, 3, 2.6, k < 1 && f.main);
      if (f.main) for (let z = f.hi(t.b) - rng.r(20, 60); z > f.lo(t.b) + 20; z -= rng.r(60, 130)) spire(R, (t.a + t.b) / 2, t.y, z, rng.r(2.6, Math.max(2.8, Math.min(6, (t.b - t.a) * 0.32))), rng.r(46, 96), false, k > 1);
    }
    yield;
    for (let k = 0; k < low.length; k++) {
      const t = low[k], next = low[k + 1], b = bay * (1.1 + k * 0.12), dp = t.b - t.a;
      floor(t);
      if (next) { wall(t.b, next.y, t.y, b); ribs(t.b, next.y, t.y, b, k < 2 ? 3 : k + 2, 1.9 + k * 0.5, f.main && k < 2); }
      if (f.main && k < 2) {
        const za = Math.min(f.hi(t.b), z1 + 130), zb = Math.max(f.lo(t.b), z2 - 130);
        g.box(t.b - 0.8, t.y - 0.9, f.lo(t.b), t.b + 1, t.y + 1.3, zb, R.trim, MAT.MASONRY, 0, { skip: 'ny' });
        g.box(t.b - 0.8, t.y - 0.9, za, t.b + 1, t.y + 1.3, f.hi(t.b), R.trim, MAT.MASONRY, 0, { skip: 'ny' });
        g.push(); g.translate(t.b - 0.6, t.y, za); parapet(R, 0, 0, za - zb, 0, R.stone, k % 2); g.pop();
      } else rim(t.b, t.y);
      // what lies in the haze is drawn plainly, and what lies in the cloud not at all
      const far = !f.main || k > 2;
      if (k > 6 || (f.out === 2 && k > 4)) continue;
      // spurs running out from each terrace, stepped like the ridges of a hill
      for (let z = f.hi(t.a) - rng.r(20, 110); next && z > f.lo(t.a) + 20; z -= rng.r(110, 190) * (1 + k * 0.25)) {
        const w = rng.r(7, 11) + k * 1.4, out = rng.r(12, 20) + k * 2.5, up = rng.r(4, 14);
        if (f.main && !R.free(S + t.b - 6, next.y, z - w, S + t.b + out + 2, t.y + up + 40, z + w, 8)) continue;
        if (f.main) R.take(S + t.b - 6, next.y, z - w, S + t.b + out + 2, t.y + up + 40, z + w);
        g.box(t.b - 5, next.y, z - w, t.b + out, t.y + up, z + w, R.stone, MAT.ARCADE, w / 1.5, { skip: 'ny' });
        g.box(t.b - 5.6, t.y + up - 0.2, z - w - 0.6, t.b + out + 0.6, t.y + up + 1.1, z + w + 0.6, R.trim, MAT.MASONRY);
        if (!far) for (const s of [-1, 1]) pinnacle(R, t.b + out - 1.6, t.y + up + 1.1, z + s * (w - 1.6), 1.4 + k * 0.1, rng.r(12, 20));
        spire(R, t.b + out * 0.45, t.y + up + 1.1, z, Math.min(w * 0.62, out * 0.4), rng.r(34, 58) + k * 3, near(k, z), far);
      }
      // spires that climb past the walk from the terraces under it, close enough to touch the parapet with their shadow
      if (f.main && (k === 1 || k === 2)) for (let z = z1 + 80 - rng.r(0, 20); z > z2 - 80; z -= k === 1 ? rng.r(24, 40) : rng.r(34, 60)) {
        const rr = rng.r(4.6, 6.4) + (k - 1) * 1.2, xc = rng.r(t.a + rr + 3, Math.max(t.a + rr + 3.1, t.b - rr - 3)), f2 = rr + 1.8, h = lerp(yMin, yMax, clamp((z1 - z) / (z1 - z2), 0, 1)) + rng.r(4, 34) - t.y - rr * 1.3;
        const B = [S + xc - f2, t.y, z - f2, S + xc + f2, t.y + rr * 1.3 + h, z + f2];
        if (!R.free(...B, 6)) continue;
        R.take(...B);
        g.box(xc - f2, t.y, z - f2, xc + f2, t.y + rr * 1.3, z + f2, R.stone, MAT.MASONRY, 0, { skip: 'ny' });
        spire(R, xc, t.y + rr * 1.3, z, rr, h, near(k, z), false);
      }
      // and the town: rows along the terrace, the deeper ones two or three streets wide
      const rows = Math.max(1, Math.round((dp - 8) / (38 + k * 4))), rd = (dp - 8) / rows;
      for (let r = 0; r < rows; r++) {
        const xc = t.a + 3 + (r + 0.5) * rd;
        // the outer reaches are bare but for a church or two
        for (let z = f.hi(t.a) - rng.r(4, 24) - (f.out === 2 ? 60 : 0); z > f.lo(t.a) + 24;) {
          if (f.out === 2) z -= rng.r(20, 110);
          const q = rng.f(), n = near(k, z), left = z - f.lo(t.a) - 3; // what is left of the terrace
          if (left < 22) break;
          const ok = (len, h) => {
            if (!f.main) {
              // the bent sides come round close to the doors
              const c = [[-1, 0, 0], [1, 0, 0], [-1, 1, 1], [1, 1, 1]].map(([a, b, d]) => g.pt(xc + a * (rd / 2 - 1), t.y + b * h, z - d * len)), m = (k, fn) => fn(...c.map((q) => q[k]));
              return R.clearBox(m(0, Math.min), m(1, Math.min), m(2, Math.min), m(0, Math.max), m(1, Math.max), m(2, Math.max), 5);
            }
            const B = [S + xc - rd / 2 + 1, t.y, z - len, S + xc + rd / 2 - 1, t.y + h, z];
            if (!R.free(...B, 8)) return false;
            R.take(...B);
            return true;
          };
          if (q < 0.17 && rd > 17) {
            const len = rd > 28 ? rng.r(44, 66) : rng.r(28, 38), H = (rd > 28 ? rng.r(15, 22) : rng.r(11, 14)) + k;
            if (left < len + 24 || !ok(len + 22, H * 2.8)) { z -= 12; continue; }
            g.push(); g.translate(xc, t.y, z - len / 2 - 11); g.rotY(rng.chance(0.5) ? Math.PI / 2 : -Math.PI / 2);
            church(R, len, Math.min(rd * 0.62, len * 0.5), H, n, far);
            g.pop();
            z -= len + 26;
          } else if (q < (k < 3 ? 0.34 : 0.23)) {
            // a spire that climbs towards the walk, or past it
            const rr = rng.r(4.5, 7.5) + k * 0.8, top = lerp(yMin, t.y, k < 2 ? rng.r(-1.6, 0.1) : k < 4 ? rng.r(-0.1, 0.6) : rng.r(0.35, 0.8)), h = Math.max(rr * 7, Math.min(rr * 17, top - t.y));
            if (!ok(rr * 2 + 6, h)) { z -= 10; continue; }
            const c = z - rr - 3, f2 = rr + 1.8;
            g.box(xc - f2, t.y, c - f2, xc + f2, t.y + rr * 1.3, c + f2, R.stone, MAT.MASONRY, 0, { skip: 'ny' });
            spire(R, xc, t.y + rr * 1.3, c, rr, h, n, far);
            z -= rr * 2 + 10;
          } else if (q < 0.8) {
            const len = Math.min(left, rng.r(24, 70)), lanes = Math.max(1, Math.floor((rd - 6) / (far ? 19 : 13)));
            if (!ok(len, 20)) { z -= 12; continue; }
            for (let l = 0; l < lanes; l++) for (let zz = z - rng.r(0, 5); zz > z - len + 8;) {
              const w = rng.r(5.5, 9) + (far ? 3 + k : 0), dd = rng.r(6, 9);
              if (rng.chance(0.86)) shack(R, xc + (l - (lanes - 1) / 2) * (far ? 19 : 13) + rng.r(-1, 1), t.y, zz - w / 2, w, dd, rng.r(4, 12) + k * 0.6, Math.PI / 2, n && k < 1 ? 0 : 1, { back: true });
              else if (!far) (rng.chance(0.5) ? cypress : tree)(R, xc + (l - (lanes - 1) / 2) * 13, t.y, zz - w / 2, 1.1);
              zz -= w + (rng.chance(0.25) ? rng.r(2, 8) : 0.05);
            }
            z -= len + rng.r(3, 9);
          } else if (q < 0.93 && !far) {
            const len = Math.min(left, rng.r(18, 40));
            if (!ok(len, 16)) { z -= 12; continue; }
            g.box(xc - rd * 0.34, t.y, z - len, xc + rd * 0.34, t.y + 0.7, z, mixc(R.pave, [0.3, 0.42, 0.22], 0.55), MAT.MASONRY, 0.5, { skip: 'ny' });
            for (let i = Math.round(len * rd / 90); i > 0; i--) (rng.chance(0.5) ? cypress : rng.chance(0.2) ? snag : tree)(R, xc + rng.r(-0.3, 0.3) * rd, t.y + 0.7, z - rng.r(3, len - 3), rng.r(0.9, 1.6));
            z -= len + 6;
          } else {
            if (n && ok(20, 26)) crane(R, xc, t.y, z - 10, 1, rng.r(0, 6.28));
            z -= rng.r(20, 34) * (far ? 1.6 : 1);
          }
        }
        yield;
      }
    }
    g.pop();
  }
  // the crown, far overhead, on a roof of its own
  { const t = high[high.length - 1]; g.quad([S + t.a - 130, t.y + 49.9, zTop], [S + t.a, t.y + 49.9, zTop], [S + t.a, t.y + 49.9, zBot], [S + t.a - 130, t.y + 49.9, zBot], R.pave, MAT.MASONRY); }
  for (let k = 0, t = high[high.length - 1], n = rng.i(5, 8); k < n; k++) spire(R, S + t.a - rng.r(30, 90), t.y + 49.9, lerp(zTop - 60, zBot + 60, (k + rng.r(0.2, 0.8)) / n), rng.r(12, 24), rng.r(150, 300));
  for (let k = 0; k < 7; k++) R.flock(S + rng.r(30, 260), rng.r(-60, 60), rng.r(z2, z1), rng.r(20, 60), rng.i(10, 30));
}
