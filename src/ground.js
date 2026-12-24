// Where somebody could stand. While a room is still arithmetic, everything built
// near the way is looked at from above in small squares, and from the way outward
// each square is taken in that can be stepped to: floor underfoot, room for a
// head, no wall and no edge within an arm's length. What comes out is all the
// page needs to let a walker roam, and from any of it there is a way back.
import { MAT } from './geo.js';
import { RNG, mulc } from './rng.js';
import { PORTAL } from './rooms/common.js';
import { SURF } from './walk.js';

export const CELL = 0.25; // metres to a square
export const EYE = PORTAL.eye;
const N = 16, SIZE = N * CELL; // squares are kept in tiles of N x N
const REACH = 36; // metres from the way that are looked at
const RISE = 0.35; // the highest step taken from one square to the next
const SHIN = 0.45, HEAD = 1.85; // what stands between these heights is in the way
const KEEP = []; // squares that have to be standable round a square for a body to fit
for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if ((a || b) && a * a + b * b <= 5) KEEP.push([a, b, RISE * Math.max(Math.abs(a), Math.abs(b))]);

const key = (x, z) => (x + 32768) * 65536 + (z + 32768);
const floorDiv = (a, n) => Math.floor(a / n);

export function* survey(R) {
  const { p, i: I, m: M } = R.g, S = R.steps, T = R.treads, end = R.exit;
  const tiles = new Map();
  // the tiles in reach, each with the heights that matter there
  for (let k = 0; k < S.length; k += 8) {
    const y = T[k], r = Math.ceil(REACH / SIZE), cx = floorDiv(S[k].x, SIZE), cz = floorDiv(S[k].z, SIZE);
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      if (a * a + b * b > r * r) continue;
      const id = key(cx + a, cz + b), t = tiles.get(id);
      if (t) { t.lo = Math.min(t.lo, y); t.hi = Math.max(t.hi, y); } else tiles.set(id, { x: cx + a, z: cz + b, lo: y, hi: y, tris: [], cols: null });
    }
  }
  const all = [...tiles.values()];
  for (let t = 0; t < I.length; t += 3) {
    if (t % 90000 === 0) yield;
    const m = M[I[t] * 2];
    if (m === MAT.CLOTH || m === MAT.EMISSIVE) continue;
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    if (a === b || b === c || a === c) continue;
    const y0 = Math.min(p[a + 1], p[b + 1], p[c + 1]), y1 = Math.max(p[a + 1], p[b + 1], p[c + 1]);
    if (m === MAT.FOLIAGE && y1 - y0 > 0.02) continue; // leaves give way, lawns do not
    const x0 = floorDiv(Math.min(p[a], p[b], p[c]), SIZE), x1 = floorDiv(Math.max(p[a], p[b], p[c]), SIZE), z0 = floorDiv(Math.min(p[a + 2], p[b + 2], p[c + 2]), SIZE), z1 = floorDiv(Math.max(p[a + 2], p[b + 2], p[c + 2]), SIZE);
    const put = (q) => { if (y1 > q.lo - 12 && y0 < q.hi + 14) q.tris.push(t); };
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > all.length) { for (const q of all) if (q.x >= x0 && q.x <= x1 && q.z >= z0 && q.z <= z1) put(q); } else for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const q = tiles.get(key(x, z)); if (q) put(q); }
  }
  yield;

  // the part of a triangle over one square: lowest and highest point of it
  let A = new Float64Array(36), B = new Float64Array(36), n = 0;
  const cut = (axis, at, sign) => {
    let o = 0;
    for (let k = 0; k < n; k++) {
      const j = ((k + 1) % n) * 3, i = k * 3, d = (A[i + axis] - at) * sign, e = (A[j + axis] - at) * sign;
      if (d >= 0) { B[o++] = A[i]; B[o++] = A[i + 1]; B[o++] = A[i + 2]; }
      if (d >= 0 !== e >= 0) { const f = d / (d - e); for (let q = 0; q < 3; q++) B[o++] = A[i + q] + (A[j + q] - A[i + q]) * f; }
    }
    n = o / 3;
    [A, B] = [B, A];
  };
  // every place to stand in a tile's squares, as [height, material, height, material, ...]
  const open = (q) => {
    const spans = Array.from({ length: N * N }, () => []), ox = q.x * N, oz = q.z * N;
    for (const t of q.tris) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, mat = M[I[t] * 2];
      const ex = p[b] - p[a], ey = p[b + 1] - p[a + 1], ez = p[b + 2] - p[a + 2], fx = p[c] - p[a], fy = p[c + 1] - p[a + 1], fz = p[c + 2] - p[a + 2];
      const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-9) continue;
      const floor = ny / nl > 0.62, x0 = Math.max(0, Math.floor(Math.min(p[a], p[b], p[c]) / CELL) - ox), x1 = Math.min(N - 1, Math.floor(Math.max(p[a], p[b], p[c]) / CELL) - ox), z0 = Math.max(0, Math.floor(Math.min(p[a + 2], p[b + 2], p[c + 2]) / CELL) - oz), z1 = Math.min(N - 1, Math.floor(Math.max(p[a + 2], p[b + 2], p[c + 2]) / CELL) - oz);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const l = (ox + x) * CELL, f = (oz + z) * CELL;
        n = 3;
        for (let k = 0; k < 3; k++) { A[k] = p[a + k]; A[3 + k] = p[b + k]; A[6 + k] = p[c + k]; }
        cut(0, l, 1); if (n) cut(0, l + CELL, -1); if (n) cut(2, f, 1); if (n) cut(2, f + CELL, -1);
        if (!n) continue;
        let lo = 1e9, hi = -1e9;
        for (let k = 0; k < n; k++) { lo = Math.min(lo, A[k * 3 + 1]); hi = Math.max(hi, A[k * 3 + 1]); }
        const h = floor ? Math.min(hi, Math.max(lo, p[a + 1] - (nx * (l + CELL / 2 - p[a]) + nz * (f + CELL / 2 - p[a + 2])) / ny)) : NaN;
        spans[x * N + z].push(lo, hi, h, mat);
      }
    }
    q.tris = null;
    q.cols = spans.map((s) => {
      const out = [];
      next: for (let j = 0; j < s.length; j += 4) {
        const h = s[j + 2];
        if (h !== h || (R.mirror !== null && h < R.mirror - 0.3)) continue; // nor into deep water
        for (let k = 0; k < s.length; k += 4) {
          if (s[k + 1] > h + SHIN && s[k] < h + HEAD) continue next;
          if (s[k + 2] > h && s[k + 2] <= h + SHIN) continue next; // something to step onto lies on it
          if (k < j && s[k + 2] === h) continue next;
        }
        out.push(h, s[j + 3]);
      }
      return out;
    });
  };
  const column = (x, z) => {
    const q = tiles.get(key(x >> 4, z >> 4));
    if (!q) return null;
    if (!q.cols) open(q);
    return q.cols[(x & 15) * N + (z & 15)];
  };
  const near = (x, z, h, tol) => {
    const c = column(x, z);
    if (!c) return -1;
    let best = -1, d = tol;
    for (let k = 0; k < c.length; k += 2) { const e = Math.abs(c[k] - h); if (e <= d) { d = e; best = k; } }
    return best;
  };
  // past a door the floor goes on in the next room
  const past = (x, z) => { const u = (x + 0.5) * CELL, v = (z + 0.5) * CELL; return v > 0 ? (Math.abs(u) < PORTAL.hw ? 1 : -1) : v < end[2] ? (Math.abs(u - end[0]) < PORTAL.hw ? 1 : -1) : 0; };
  const fits = (x, z, h) => {
    for (const [a, b, tol] of KEEP) if (past(x + a, z + b) !== 1 && near(x + a, z + b, h, tol) < 0) return false;
    return true;
  };

  // from the way outward
  const found = new Map(), queue = []; // square -> [height, surface, steps from the way, ...]
  const surfOf = (m) => (m === MAT.WOOD ? SURF.wood : m === MAT.FOLIAGE ? SURF.grass : m === MAT.WATER ? SURF.wet : SURF.stone);
  const add = (x, z, h, surf, d) => {
    const id = key(x, z);
    let c = found.get(id);
    if (!c) found.set(id, (c = []));
    for (let k = 0; k < c.length; k += 3) if (Math.abs(c[k] - h) < SHIN) return;
    c.push(h, surf, d);
    queue.push(x, z, h, d);
  };
  for (let k = 0; k < S.length - 1; k++) {
    const a = S[k], b = S[k + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
    for (let j = 0; j < 5; j++) for (const o of [0, -0.12, 0.12]) { const t = j / 5; add(floorDiv(a.x + (b.x - a.x) * t + nx * o, CELL), floorDiv(a.z + (b.z - a.z) * t + nz * o, CELL), T[k] + (T[k + 1] - T[k]) * t, a.surf, 0); }
  }
  const refused = new Set();
  for (let q = 0; q < queue.length; q += 4) {
    if (q % 40000 === 0) yield;
    const x = queue[q], z = queue[q + 1], h = queue[q + 2], d = queue[q + 3] + 1;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + a, Z = z + b;
      if (past(X, Z)) continue;
      const k = near(X, Z, h, RISE);
      if (k < 0) continue;
      const c = column(X, Z), y = c[k], id = key(X, Z), no = id * 8 + (k >> 1);
      const had = found.get(id);
      if (refused.has(no) || (had && had.some((v, i) => i % 3 === 0 && Math.abs(v - y) < SHIN))) continue;
      if (!fits(X, Z, y)) { refused.add(no); continue; }
      add(X, Z, y, surfOf(c[k + 1]), Math.min(d, 65535));
    }
  }

  // laid out flat, to be handed over without a copy
  const by = new Map();
  let total = 0;
  for (const [id, c] of found) {
    const x = Math.floor(id / 65536) - 32768, z = (id % 65536) - 32768, t = key(x >> 4, z >> 4);
    if (!by.has(t)) by.set(t, new Array(N * N));
    by.get(t)[(x & 15) * N + (z & 15)] = c;
    total += c.length / 3;
  }
  const out = { tiles: new Float64Array(by.size), start: new Uint32Array(by.size * N * N + 1), h: new Float32Array(total), surf: new Uint8Array(total), far: new Uint16Array(total) };
  let t = 0, o = 0;
  for (const [id, cols] of by) {
    out.tiles[t] = id;
    for (let k = 0; k < N * N; k++) {
      out.start[t * N * N + k] = o;
      const c = cols[k];
      if (c) for (let j = 0; j < c.length; j += 3) { out.h[o] = c[j]; out.surf[o] = c[j + 1]; out.far[o++] = c[j + 2]; }
    }
    t++;
  }
  out.start[t * N * N] = o;
  R.ground = out;
}

// The same, as the page asks after it. Everything in the room's own metres.
export class Ground {
  constructor(d) {
    Object.assign(this, d);
    this.index = new Map();
    for (let k = 0; k < d.tiles.length; k++) this.index.set(d.tiles[k], k * N * N);
  }
  // the place to stand in square (x, z) nearest to height y, or -1
  cell(x, z, y, up = 0.5, down = 0.6) {
    const t = this.index.get(key(x >> 4, z >> 4));
    if (t === undefined) return -1;
    const k = t + (x & 15) * N + (z & 15);
    let best = -1, d = 1e9;
    for (let j = this.start[k]; j < this.start[k + 1]; j++) { const e = this.h[j] - y; if (e <= up && e >= -down && Math.abs(e) < d) { d = Math.abs(e); best = j; } }
    return best;
  }
  at(x, z, y, up, down) { return this.cell(Math.floor(x / CELL), Math.floor(z / CELL), y, up, down); }
  // the floor's height at a point, evened out between squares
  height(x, z, y) {
    const u = x / CELL - 0.5, v = z / CELL - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    let s = 0, w = 0;
    for (const [p, q, f] of [[0, 0, (1 - a) * (1 - b)], [1, 0, a * (1 - b)], [0, 1, (1 - a) * b], [1, 1, a * b]]) { const k = this.cell(i + p, j + q, y); if (k >= 0) { s += this.h[k] * f; w += f; } }
    return w > 0.001 ? s / w : y;
  }
}

// The door somebody walled up behind the walker: the tower is only there for a
// room or so back, and this is where it stops.
export function walledUp(g, stone, seed) {
  const rng = new RNG(seed + 17), w = PORTAL.hw + 0.3;
  g.quad([w, -0.2, -0.25], [-w, -0.2, -0.25], [-w, PORTAL.top + 0.3, -0.25], [w, PORTAL.top + 0.3, -0.25], mulc(stone, 0.8), MAT.MASONRY);
  // largest first, each coming to rest on what already lies there
  const heap = [];
  for (let k = 0; k < 120; k++) {
    const q = rng.f() ** 1.6, x = rng.r(-1, 1) * (w - 0.8), z = -0.3 - q * 3.4, s = rng.r(0.85, 1.15) * (1.5 - k / 110) * (1 - q * 0.5);
    let y = 0;
    for (const o of heap) if (Math.hypot(o[0] - x, o[1] - z) < (o[3] + s) * 0.45) y = Math.max(y, o[2]);
    if (y > (1 - q) * 2.4) continue;
    heap.push([x, z, y + s * 0.6, s]);
    g.chunk(x, y + s * 0.26, z, s * 1.4, s * 0.8, s, mulc(stone, rng.r(0.6, 1)), rng);
  }
}
export const WALLED = 4.4; // metres of throat it takes up
