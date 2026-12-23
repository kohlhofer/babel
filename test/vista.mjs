// Is there always something to look at? Follows the camera exactly as the page
// does, casts a fan of rays from the eye into the room's geometry every two
// seconds, and measures how far the view reaches. A moment is "closed" when
// almost nothing in view is further than a few paces away: the traveller is
// staring at a wall. Fails if any closed spell lasts longer than LIMIT seconds.
//   node test/vista.mjs <seed> <minutes>
import * as THREE from 'three';
import { World, Room } from '../src/world.js';
import { wobble, clamp } from '../src/rng.js';

const seed = parseInt(process.argv[2] || '1'), minutes = parseFloat(process.argv[3] || '20');
const FAR_ENOUGH = 28, OPEN_SHARE = 0.05, LIMIT = 6, NX = 11, NY = 7;
// walled: the upper two thirds of the view is mostly a surface within NEAR metres
const NEAR = 7, WALL_SHARE = 0.5, WALL_LIMIT = 6;
const geo = new Map();
const fin = Room.prototype.finalize;
Room.prototype.finalize = function (shared) {
  const P = Float32Array.from(this.g.p), I = Uint32Array.from(this.g.i), n = I.length / 3;
  // bounding sphere per triangle for a quick reject
  const S = new Float32Array(n * 4);
  for (let t = 0; t < n; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const cx = (P[a] + P[b] + P[c]) / 3, cy = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, cz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
    let r = 0;
    for (const v of [a, b, c]) r = Math.max(r, Math.hypot(P[v] - cx, P[v + 1] - cy, P[v + 2] - cz));
    S[t * 4] = cx; S[t * 4 + 1] = cy; S[t * 4 + 2] = cz; S[t * 4 + 3] = r;
  }
  geo.set(this.serial, { P, I, S, n });
  for (const k of geo.keys()) if (k < this.serial - 4) geo.delete(k);
  return fin.call(this, shared);
};

function cast(G, ox, oy, oz, dx, dy, dz, maxT) {
  const { P, I, S, n } = G;
  let best = maxT;
  for (let t = 0; t < n; t++) {
    // sphere reject
    const sx = S[t * 4] - ox, sy = S[t * 4 + 1] - oy, sz = S[t * 4 + 2] - oz, r = S[t * 4 + 3];
    const along = sx * dx + sy * dy + sz * dz;
    if (along < -r || along - r > best) continue;
    if (sx * sx + sy * sy + sz * sz - along * along > r * r) continue;
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
    const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (det < 1e-9) continue; // back faces are not drawn
    const tx = ox - P[a], ty = oy - P[a + 1], tz = oz - P[a + 2];
    const u = tx * px + ty * py + tz * pz;
    if (u < 0 || u > det) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = dx * qx + dy * qy + dz * qz;
    if (v < 0 || u + v > det) continue;
    const d = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (d > 0.05 && d < best) best = d;
  }
  return best;
}

const w = new World(new THREE.Scene(), { uTime: { value: 0 }, uProj: { value: 800 } }, seed, {});
const P = new THREE.Vector3(), A = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), d = new THREE.Vector3();
const angDiff = (a, b) => { let x = (a - b) % (Math.PI * 2); if (x > Math.PI) x -= Math.PI * 2; if (x < -Math.PI) x += Math.PI * 2; return x; };
let yaw = 0, pitch = 0, init = false, t = 0, closed = 0, worst = 0, worstAt = null, samples = 0, closedSamples = 0, sumOpen = 0;
let wallRun = 0, wallWorst = 0, wallAt = '', wallN = 0; const wallBy = {};
const DT = 0.1, th = Math.tan((70 * Math.PI) / 360), tw = th * (16 / 9), byRoom = {}, spells = [];
while (t < minutes * 60) {
  // same gaze as src/main.js
  w.update(DT, 1);
  t += DT;
  w.pos(w.u, P); w.pos(w.advance(w.u, 44), A);
  const at = w.attr(w.u), dx = A.x - P.x, dy = A.y - P.y, dz = A.z - P.z;
  let yawT = yaw, pitchT = 0;
  if (dx * dx + dz * dz > 0.01) { yawT = Math.atan2(-dx, -dz); pitchT = Math.atan2(dy, Math.hypot(dx, dz)); }
  const yawGoal = yawT + at.yaw + wobble(t, 1) * 0.55 * at.wander;
  const pitchGoal = clamp(pitchT * 0.75 + at.pitch + (wobble(t, 2) * 0.22 + 0.07) * at.wander, -1.45, 1.45);
  if (!init) { yaw = yawGoal; pitch = pitchGoal; init = true; }
  const f = 1 - Math.exp(-DT * 1.15);
  yaw += angDiff(yawGoal, yaw) * f;
  pitch += (pitchGoal - pitch) * f;
  if (Math.round(t / DT) % 20 !== 0) continue; // sample every 2 s
  const room = w.currentRoom, G = geo.get(room.serial);
  if (!G) continue;
  const o = room.origin, ox = P.x - o.x, oy = P.y - o.y, oz = P.z - o.z;
  e.set(pitch, yaw, 0); q.setFromEuler(e);
  let far = 0, near = 0, nearN = 0;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    d.set(((i + 0.5) / NX * 2 - 1) * tw, ((j + 0.5) / NY * 2 - 1) * th, -1).normalize().applyQuaternion(q);
    const hit = cast(G, ox, oy, oz, d.x, d.y, d.z, FAR_ENOUGH);
    if (hit >= FAR_ENOUGH) far++;
    if (j >= 2) { nearN++; if (hit < NEAR) near++; }
  }
  const walled = near / nearN > WALL_SHARE;
  const wr = (wallBy[room.name] = wallBy[room.name] || { n: 0, c: 0 });
  wr.n++;
  if (walled) { wr.c++; wallRun += 2; wallN++; if (wallRun > wallWorst) { wallWorst = wallRun; wallAt = `t=${t.toFixed(0)}, ${room.name} #${room.serial}`; } } else wallRun = 0;
  const open = far / (NX * NY);
  samples++; sumOpen += open;
  const br = (byRoom[room.name] = byRoom[room.name] || { n: 0, c: 0 });
  br.n++;
  if (open < OPEN_SHARE) {
    closedSamples++; br.c++;
    if (closed === 0) spells.push({ at: t, room: room.name, serial: room.serial, len: 0 });
    closed += 2;
    spells[spells.length - 1].len = closed;
    if (closed > worst) { worst = closed; worstAt = spells[spells.length - 1]; }
  } else closed = 0;
}
console.log(`seed ${seed}: ${minutes} min, ${samples} samples, mean share of view beyond ${FAR_ENOUGH} m: ${((100 * sumOpen) / samples).toFixed(0)}%`);
console.log(`closed-in samples ${closedSamples} (${((100 * closedSamples) / samples).toFixed(1)}%)  by room: ` + Object.entries(byRoom).filter(([, v]) => v.c).map(([n, v]) => `${n} ${v.c}/${v.n}`).join('  '));
for (const s of spells.filter((s) => s.len >= 4)) console.log(`  spell ${s.len} s at t=${s.at.toFixed(0)} in ${s.room} #${s.serial}`);
console.log(`longest closed-in spell ${worst} s` + (worstAt ? ` (t=${worstAt.at.toFixed(0)}, ${worstAt.room})` : ''));
console.log(`walled-in samples ${wallN} (${((100 * wallN) / samples).toFixed(1)}%)  by room: ` + Object.entries(wallBy).filter(([, v]) => v.c).map(([n, v]) => `${n} ${v.c}/${v.n}`).join('  ') + `  longest ${wallWorst} s ${wallAt}`);
if (wallWorst > WALL_LIMIT) { console.log(`FAIL: facing a near wall for more than ${WALL_LIMIT} s`); process.exit(1); }
if (worst > LIMIT) { console.log(`FAIL: closed in for more than ${LIMIT} s`); process.exit(1); }
