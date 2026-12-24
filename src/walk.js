// The line somebody walks. A room says where its way goes; this lays that way
// out as evenly spaced footing: corners rounded, every point standing on what
// was built there, and here and there something underfoot to step over.
import { MAT } from './geo.js';
import { clamp, lerp, mulc } from './rng.js';
import { PORTAL, tuft } from './rooms/common.js';

export const DS = 0.25; // metres between points
export const FIELDS = ['x', 'y', 'z', 'speed', 'yaw', 'pitch', 'wander', 'surf', 'rough', 'slope', 'size', 'open', 'awe'];
export const SURF = { stone: 0, wood: 1, grass: 2, wet: 3, grit: 4 };
export const AHEAD = 9; // metres ahead the walker looks to see where the way goes
export const PACE = 2.5; // a long unhurried stride, in metres a second
const EYE = PORTAL.eye, BEND = 2.4;

// The way as a dense line, its corners rounded; w counts along the waypoints.
function trace(W) {
  const P = [];
  const put = (x, y, z, w) => { const q = P[P.length - 1]; if (!q || Math.hypot(q.x - x, q.y - y, q.z - z) > 0.02) P.push({ x, y, z, w }); };
  let from = W[0].p, fw = 0;
  const line = (a, b, wa, wb) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.2)); for (let i = 0; i <= n; i++) put(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), lerp(a[2], b[2], i / n), lerp(wa, wb, i / n)); };
  for (let i = 1; i < W.length - 1; i++) {
    const a = W[i - 1].p, b = W[i].p, c = W[i + 1].p;
    const l0 = Math.hypot(b[0] - a[0], b[2] - a[2]), l1 = Math.hypot(c[0] - b[0], c[2] - b[2]);
    if (l0 < 0.01 || l1 < 0.01) continue;
    const dot = ((b[0] - a[0]) * (c[0] - b[0]) + (b[2] - a[2]) * (c[2] - b[2])) / (l0 * l1);
    if (dot > 0.9999) { line(from, b, fw, i); from = b; fw = i; continue; }
    const r = Math.min(BEND, l0 * 0.48, l1 * 0.48), t0 = 1 - r / l0, t1 = r / l1, mix = (p, q, t) => [0, 1, 2].map((k) => lerp(p[k], q[k], t));
    const A = mix(a, b, t0), C = mix(b, c, t1);
    line(from, A, fw, i - 1 + t0);
    for (let k = 1; k <= 24; k++) { const t = k / 24, u = 1 - t, q = [0, 1, 2].map((j) => u * u * A[j] + 2 * u * t * b[j] + t * t * C[j]); put(q[0], q[1], q[2], lerp(i - 1 + t0, i + t1, t)); }
    from = C; fw = i + t1;
  }
  line(from, W[W.length - 1].p, fw, W.length - 1);
  return P;
}

// Points DS apart along it, near enough, the last one exactly on the end.
function even(P) {
  const D = [0];
  for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  const T = D[D.length - 1], n = Math.max(8, Math.round(T / DS)), out = [];
  for (let i = 0, j = 0; i <= n; i++) {
    const s = (T * i) / n;
    while (j < P.length - 2 && D[j + 1] < s) j++;
    const t = clamp((s - D[j]) / (D[j + 1] - D[j] || 1), 0, 1), a = P[j], b = P[j + 1];
    out.push({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), base: lerp(a.y, b.y, t) - EYE, w: lerp(a.w, b.w, t), rough: 0, lift: 0, off: 0 });
  }
  return out;
}

// What was built under the way: the highest floor near the height the room
// said it would be. Returns (x, z, base) => [height, triangle] or null.
function* footing(R, S) {
  const { p, i: I, n: N, m: M } = R.g, cells = new Map(), key = (x, z) => x * 65537 + z;
  let lo = 1e9, hi = -1e9;
  for (const s of S) {
    lo = Math.min(lo, s.base); hi = Math.max(hi, s.base);
    const cx = Math.floor(s.x), cz = Math.floor(s.z);
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const k = key(cx + a, cz + b); if (!cells.has(k)) cells.set(k, { x: cx + a, z: cz + b, t: [] }); }
  }
  const list = [...cells.values()];
  for (let t = 0; t < I.length; t += 3) {
    if (t % 90000 === 0) yield;
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    if (N[a + 1] < 0.35) continue;
    { const m = M[I[t] * 2]; if (m === MAT.BARK || m === MAT.CLOTH || (m === MAT.FOLIAGE && N[a + 1] < 0.99)) continue; }
    const y0 = Math.min(p[a + 1], p[b + 1], p[c + 1]), y1 = Math.max(p[a + 1], p[b + 1], p[c + 1]);
    if (y1 < lo - 2 || y0 > hi + 2) continue;
    const x0 = Math.floor(Math.min(p[a], p[b], p[c])), x1 = Math.floor(Math.max(p[a], p[b], p[c])), z0 = Math.floor(Math.min(p[a + 2], p[b + 2], p[c + 2])), z1 = Math.floor(Math.max(p[a + 2], p[b + 2], p[c + 2]));
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > list.length) { for (const q of list) if (q.x >= x0 && q.x <= x1 && q.z >= z0 && q.z <= z1) q.t.push(t); } else for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const q = cells.get(key(x, z)); if (q) q.t.push(t); }
  }
  return (x, z, base, over = 1.1) => {
    const q = cells.get(key(Math.floor(x), Math.floor(z)));
    let best = -1e9, tri = -1;
    if (q) for (const t of q.t) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / d, v = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / d;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const y = u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1];
      if (y > best && y < base + over && y > base - 1.6) { best = y; tri = t; }
    }
    return tri < 0 ? null : [best, tri];
  };
}

const LITTER = {
  cistern: [['wet', 5], ['grit', 3], ['plank', 3]],
  garden: [['grass', 6], ['grit', 3], ['wet', 1], ['heap', 1]],
  works: [['plank', 5], ['grit', 4], ['heap', 2]],
  exterior: [['grit', 4], ['grass', 3], ['heap', 3], ['wet', 2], ['plank', 1]],
  summit: [['grit', 5], ['heap', 4], ['wet', 2]],
};
const COMMON = [['grit', 5], ['heap', 4], ['plank', 1.5], ['wet', 1.5], ['grass', 0.7]];

// Something in the way: chips and gravel, a small heap to walk round, boards
// laid over a bad stretch, standing water, grass come up through the joints.
function litter(R, S, ground) {
  const g = R.g, rng = R.rng, per = 1 / DS, kinds = LITTER[R.name] || COMMON;
  const last = S.length - 1, marks = [];
  for (let i = Math.round(rng.r(9, 16) * per); i < last - 9 * per; i += Math.round(rng.r(7, 17) * per)) {
    const s = S[i], half = Math.round(rng.r(1.2, 2.6) * per), a = S[i - half], b = S[i + half];
    if (!s.hit || S.slice(i - half - 6, i + half + 7).some((q) => !q.hit || Math.abs(q.h - s.h) > 0.09)) continue;
    let fx = b.x - a.x, fz = b.z - a.z;
    const l = Math.hypot(fx, fz) || 1;
    fx /= l; fz /= l;
    const at = (u, v) => [s.x + fx * u - fz * v, s.z + fz * u + fx * v]; // u along, v to the right
    const level = (u, v) => { const [x, z] = at(u, v), q = ground(x, z, s.base); return q && Math.abs(q[0] - s.h) < 0.12 ? q[0] : null; };
    let kind = rng.weighted(kinds);
    if (kind === 'heap') {
      // on the side with floor to spare, and the walker gives it a berth
      const sd = [1, -1].filter((v) => level(0, v * 1.9) !== null && level(0, v * 1.2) !== null && level(0, -v * 0.9) !== null);
      if (!sd.length) kind = 'grit';
      else marks.push({ i, kind, side: rng.pick(sd), half, at, level });
    }
    if (kind !== 'heap') marks.push({ i, kind, half, at, level });
    i += half;
  }
  const chip = (m, u, v, s, col) => { const y = m.level(u, v); if (y === null) return; const [x, z] = m.at(u, v); g.chunk(x, y + s * 0.18, z, s * rng.r(1, 1.7), s * rng.r(0.45, 0.8), s, col, rng); };
  for (const m of marks) {
    const L = m.half * DS;
    if (m.kind === 'grit' || m.kind === 'heap') {
      const n = Math.round(L * (m.kind === 'grit' ? 30 : 14));
      for (let k = 0; k < n; k++) { const e = rng.f(); chip(m, rng.r(-L, L), rng.r(-1, 1) * (0.4 + e) * 1.1, 0.03 + 0.11 * rng.f() ** 2.5, mulc(rng.chance(0.3) ? R.trim : R.stone, rng.r(0.6, 1))); }
      if (m.kind === 'heap') for (let k = 0; k < 34; k++) { const q = Math.sqrt(rng.f()), a = rng.r(0, 6.28), s = lerp(0.42, 0.1, q) * rng.r(0.6, 1.15), u = Math.cos(a) * q, v = m.side * 1.5 + Math.sin(a) * q * 0.62; const y = m.level(u, v); if (y === null) continue; const [x, z] = m.at(u, v); g.chunk(x, y + (1 - q) * 0.3 * rng.f() + s * 0.2, z, s * 1.4, s * 0.8, s, mulc(rng.chance(0.3) ? R.trim : R.stone, rng.r(0.7, 1.05)), rng); }
    } else if (m.kind === 'plank') {
      for (let v = -0.62; v < 0.7; v += 0.31) {
        const y = m.level(0, v);
        if (y === null) continue;
        const [x, z] = m.at(rng.r(-0.25, 0.25), v), f = m.at(1, 0), o = m.at(0, 0);
        g.push(); g.translate(x, y, z); g.rotY(Math.atan2(-(f[0] - o[0]), -(f[1] - o[1])) + rng.r(-0.025, 0.025));
        g.box(-0.14, 0.004, -L, 0.14, 0.05 + rng.r(0, 0.012), L, mulc(R.wood, rng.r(0.9, 1.5)), MAT.WOOD, 0, { skip: 'ny' });
        g.pop();
      }
    } else if (m.kind === 'wet') {
      const N = 18, ph = rng.r(0, 6), rim = [];
      for (let k = 0; k < N; k++) { const a = (k / N) * 6.2832, r = 0.8 + 0.16 * Math.sin(a * 2 + ph) + 0.1 * Math.sin(a * 3 + ph * 2); rim.push([Math.cos(a) * r * L, Math.sin(a) * r * 1.05]); }
      if (rim.some(([u, v]) => m.level(u, v) === null)) { m.kind = ''; continue; }
      const top = Math.max(...rim.map(([u, v]) => m.level(u, v))) + 0.022, V = (q) => { const [x, z] = m.at(q[0], q[1]); return [x, top, z]; };
      for (let k = 0; k < N; k++) g.tri(V([0, 0]), V(rim[(k + 1) % N]), V(rim[k]), [0.1, 0.12, 0.12], MAT.WATER);
    } else for (let k = 0; k < L * 9; k++) { const u = rng.r(-L, L), v = rng.r(-1.2, 1.2), y = m.level(u, v); if (y !== null) { const [x, z] = m.at(u, v); tuft(R, x, y, z, rng.r(0.35, 0.9)); } }
    const surf = { grit: SURF.grit, heap: SURF.grit, plank: SURF.wood, wet: SURF.wet, grass: SURF.grass }[m.kind];
    const berth = m.kind === 'heap' ? -m.side * 0.5 : 0, reach = Math.round((L + 2.5) / DS);
    for (let k = -reach; k <= reach; k++) {
      const q = S[m.i + k];
      if (!q) continue;
      const u = Math.abs(k * DS), e = clamp((L - u) / 0.5 + 0.5, 0, 1), f = clamp(1 - u / (L + 2.5), 0, 1);
      if (u < L) q.surf = surf;
      q.rough = Math.max(q.rough, e * { grit: 0.8, heap: 1, plank: 0.35, wet: 0.2, grass: 0.45 }[m.kind]);
      if (m.kind === 'plank') q.lift = Math.max(q.lift, 0.055 * e);
      if (m.kind === 'grit' || m.kind === 'heap') q.lift = Math.max(q.lift, 0.035 * e * (0.5 + 0.5 * Math.sin(k * 1.9 + m.i)));
      q.off += berth * f * f * (3 - 2 * f);
    }
  }
}

// A block lying in the line is walked round, on whichever side is clear.
function skirt(S, ground, stand) {
  const n = S.length - 1, lie = (i, o) => { const s = S[i], a = S[Math.max(0, i - 1)], b = S[Math.min(n, i + 1)], fx = b.x - a.x, fz = b.z - a.z, l = Math.hypot(fx, fz) || 1; return [s.x - (fz / l) * o, s.z + (fx / l) * o]; };
  for (let i = 1; i < n; i++) {
    if (S[i].h === null || S[i - 1].h === null || S[i].h - S[i - 1].h < 0.24) continue;
    let e = i;
    while (e < n && e < i + 24 && S[e].h !== null && S[e].h > S[i - 1].h + 0.24) e++;
    // how far it is possible to go to either side before something stands in the way
    const room = (sd) => { for (let o = 0.6; o < 2.8; o += 0.2) for (let k = Math.max(0, i - 6); k <= Math.min(n, e + 6); k += 2) { const [x, z] = lie(k, sd * o), q = ground(x, z, S[k].base, 2.2); if (!q || q[0] > S[i - 1].h + 0.6) return o - 0.7; } return 2; };
    const wide = { 1: room(1), '-1': room(-1) };
    for (const o of [0.6, -0.6, 1, -1, 1.5, -1.5, 2, -2]) {
      if (Math.abs(o) > wide[Math.sign(o)]) continue;
      let was = null, ok = true;
      for (let k = Math.max(0, i - 4); k <= Math.min(n, e + 4) && ok; k++) { const [x, z] = lie(k, o), q = ground(x, z, S[k].base); if (!q || (was !== null && Math.abs(q[0] - was) > 0.22)) ok = false; else was = q[0]; }
      if (!ok) continue;
      const to = [];
      for (let k = Math.max(1, i - 14); k <= Math.min(n - 1, e + 14); k++) { const d = Math.max(0, i - 4 - k, k - e - 4) / 10, f = clamp(1 - d, 0, 1); to.push([k, ...lie(k, o * f * f * (3 - 2 * f))]); }
      for (const [k, x, z] of to) { S[k].x = x; S[k].z = z; stand(S[k]); }
      break;
    }
    i = e;
  }
}

// Loose stones that still lie in the line, or against the walker's shins, are
// taken away: whoever wore this path kicked them aside long ago.
function sweep(R, S) {
  const { p, i: I, loose } = R.g;
  let n = 0;
  R.g.loose = loose.filter(([a, b]) => {
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let k = a; k < b; k++) { const v = I[k] * 3; x0 = Math.min(x0, p[v]); x1 = Math.max(x1, p[v]); y0 = Math.min(y0, p[v + 1]); y1 = Math.max(y1, p[v + 1]); z0 = Math.min(z0, p[v + 2]); z1 = Math.max(z1, p[v + 2]); }
    if (!S.some((s) => s.x > x0 - 0.45 && s.x < x1 + 0.45 && s.z > z0 - 0.45 && s.z < z1 + 0.45 && y1 > s.base + 0.24 && y0 < s.base + 2.2)) return true;
    for (let k = a; k < b; k++) I[k] = I[a];
    n++;
    return false;
  });
  return n;
}

export function* lay(R) {
  const rng = R.rng, W = R.ways;
  // two waypoints on one spot have no direction between them
  for (let k = W.length - 1; k > 0; k--) if (Math.hypot(W[k].p[0] - W[k - 1].p[0], W[k].p[2] - W[k - 1].p[2]) < 0.05) W.splice(k === W.length - 1 ? k - 1 : k, 1);
  const S = even(trace(W)), n = S.length - 1, ground = yield* footing(R, S), mat = R.g.m, I = R.g.i;
  const stand = (s) => { s.hit = ground(s.x, s.z, s.base); s.h = s.hit ? s.hit[0] : null; };
  for (const s of S) stand(s);
  skirt(S, ground, stand);
  if (sweep(R, S)) for (const s of S) stand(s);
  for (const s of S) {
    const m = s.hit ? mat[I[s.hit[1]] * 2] : 0;
    s.surf = m === MAT.WOOD ? SURF.wood : m === MAT.FOLIAGE ? SURF.grass : m === MAT.WATER ? SURF.wet : SURF.stone;
  }
  yield;
  litter(R, S, ground);
  yield;
  for (let i = 1; i < n; i++) if (S[i].off) { const s = S[i], a = S[i - 1], b = S[i + 1], fx = b.x - a.x, fz = b.z - a.z, l = Math.hypot(fx, fz) || 1; s.nx = s.x - (fz / l) * s.off; s.nz = s.z + (fx / l) * s.off; }
  for (const s of S) if (s.nx !== undefined) { s.x = s.nx; s.z = s.nz; stand(s); }
  skirt(S, ground, stand);
  // no kinks where it goes round something
  for (let pass = 0; pass < 3; pass++) {
    const q = S.map((s) => [s.x, s.z]);
    for (let i = 2; i < n - 1; i++) { S[i].x = (q[i - 2][0] + q[i - 1][0] * 4 + q[i][0] * 6 + q[i + 1][0] * 4 + q[i + 2][0]) / 16; S[i].z = (q[i - 2][1] + q[i - 1][1] * 4 + q[i][1] * 6 + q[i + 1][1] * 4 + q[i + 2][1]) / 16; }
  }
  for (const s of S) stand(s);
  if (sweep(R, S)) for (const s of S) stand(s);
  R.bare = S.filter((s) => s.h === null).map((s) => [s.x, s.base, s.z]); // nothing underfoot: for the tests
  for (let i = 0; i <= n; i++) if (S[i].h === null) {
    let a = i, b = i;
    while (a > 0 && S[a].h === null) a--;
    while (b < n && S[b].h === null) b++;
    const p = S[a].h ?? S[b].h ?? S[i].base, q = S[b].h ?? p;
    S[i].g = lerp(p, q, b > a ? (i - a) / (b - a) : 0);
  }
  // the doors are where the next room expects them, to the millimetre
  const y0 = W[0].p[1] - EYE, y1 = W[W.length - 1].p[1] - EYE;
  let H = S.map((s) => (s.h ?? s.g) + s.lift);
  R.treads = S.map((s) => s.h ?? s.g);
  for (let i = 0; i <= n; i++) { const a = clamp(i * DS - 1.5, 0, 1), b = clamp((n - i) * DS - 1.5, 0, 1); H[i] = lerp(y1, lerp(y0, H[i], a), b); }
  // the body rides over single steps rather than bouncing up each one
  for (let pass = 0; pass < 3; pass++) { const G = H; H = G.map((_, i) => { let q = 0; for (let k = -2; k <= 2; k++) q += i + k < 0 ? y0 : i + k > n ? y1 : G[i + k]; return q / 5; }); }
  for (let i = 0; i <= n; i++) {
    const s = S[i], a = Math.max(0, i - 2), b = Math.min(n, i + 2);
    s.y = H[i]; s.slope = (H[b] - H[a]) / ((b - a) * DS);
  }
  for (const s of S) {
    const c = Math.abs(s.slope);
    s.speed = (R.plain ? PACE * 1.12 : PACE) * lerp(1, s.slope > 0 ? 0.64 : 0.72, clamp((c - 0.06) / 0.25, 0, 1)) * (1 - 0.22 * s.rough);
  }
  // the waypoints come down to where the eye will really be
  let j = 0;
  for (let k = 0; k < W.length; k++) { while (j < n && S[j].w < k) j++; W[k].p = [S[j].x, S[j].y + EYE, S[j].z]; }
  R.steps = S;
  void rng;
}

// The place in a great room where whoever comes in would stop and look up: early
// on, on level clear footing, where the walls stand furthest off. The walk slows
// there to almost nothing. Returns the point's index, or -1.
const STAND = 2.6; // metres to either side over which the pace is lost and found again
function marvel(R) {
  const S = R.steps, W = R.ways, n = S.length - 1, per = 1 / DS;
  if (R.plain || !R.def.big || n * DS < 60) return -1;
  let best = -1, top = 0;
  for (let i = Math.round(17 * per); i < n * 0.6; i++) {
    const s = S[i], k = clamp(Math.floor(s.w), 0, W.length - 2), a = W[k], b = W[k + 1], t = clamp(s.w - k, 0, 1);
    if (Math.abs(s.slope) > 0.05 || s.rough > 0.3) continue;
    const size = lerp(a.size, b.size, t) * (1 + 0.5 * lerp(a.open, b.open, t)) * (1 - 0.35 * (i / n)); // sooner rather than later
    if (size > top) { top = size; best = i; }
  }
  return best;
}

// One row per point, ready to hand over. The gaze fades to straight ahead at the
// doors: a sideways glance in a portal is a wall in the face.
export function pack(R) {
  const S = R.steps, W = R.ways, F = FIELDS.length, n = S.length - 1, out = new Float32Array(n * F), stop = marvel(R);
  R.lasts = 0;
  for (let i = 0; i < n; i++) { // the last point is the next room's first
    const s = S[i], k = clamp(Math.floor(s.w), 0, W.length - 2), t = clamp(s.w - k, 0, 1), a = W[k], b = W[k + 1], mix = (f) => lerp(a[f], b[f], t);
    const q = clamp((Math.min(i, n - i) * DS - 4) / 12, 0, 1), f = q * q * (3 - 2 * q);
    const near = stop < 0 ? 0 : clamp(1 - Math.max(0, Math.abs(i - stop) * DS - 0.7) / STAND, 0, 1), awe = near * near * (3 - 2 * near), speed = lerp(s.speed, 0.2, awe);
    R.lasts += DS / speed;
    out.set([s.x, s.y + EYE, s.z, speed, mix('yaw') * f, mix('pitch') * f, mix('wander') * (0.25 + 0.75 * f), s.surf, s.rough, s.slope, mix('size'), mix('open'), awe], i * F);
  }
  return out;
}
