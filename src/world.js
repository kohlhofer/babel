// The tower as an endless chain of rooms strung along one path. Rooms are
// built a little ahead of the traveller, brought onto the GPU a slice at a
// time, and forgotten behind them.
import * as THREE from 'three';
import { clamp, lerp } from './rng.js';
import { NPL, lightUniforms, stoneMaterial, birdMaterial } from './materials.js';
import { SunShadow } from './shadow.js';
import { Builder, Room } from './build.js';
import { FIELDS, DS } from './walk.js';
import { Ground, WALLED } from './ground.js';
import { Foot } from './foot.js';
export { Room };

const BIRD = [-0.9, 0, 0, 0, 0, 0.3, 0, 0, -0.3, 0.9, 0, 0, 0, 0, -0.3, 0, 0, 0.3];
export const SKY_LEVEL = 0.62; // the open sky is painted under full white, so that the sun can be brighter
const SLICE = 40000; // triangles brought in per frame

function meshGeometry(c) {
  const g = new THREE.BufferGeometry();
  const set = (name, arr, n, norm = false) => { const a = new THREE.BufferAttribute(arr, n, norm); a.onUpload(function () { this.array = null; }); if (name) g.setAttribute(name, a); else g.setIndex(a); };
  set('position', c.p, 3); set('normal', c.n, 4, true); set('uv', c.u, 2); set('color', c.c, 4, true); set('aMat', c.m, 2); set(null, c.i, 1);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.s[0], c.s[1], c.s[2]), c.s[3]);
  return g;
}

// A finished room as the page holds it.
class LiveRoom {
  constructor(data, shared) {
    Object.assign(this, data);
    this.group = new THREE.Group();
    this.disposables = [];
    this._sel = [];
    const U = (this.uniforms = lightUniforms(shared));
    // the room's own colours, at the hour and in the weather it is reached in
    const T = this.tone, by = (c, t) => [c[0] * t[0], c[1] * t[1], c[2] * t[2]];
    this.fog = [...by(this.fog, T.fog), this.fog[3] * (this.climate.air === 'clear' ? 1 : T.open ? 2.6 : 1.25)];
    if (T.open) for (let k = 0; k < 3; k++) this.fog[k] *= SKY_LEVEL;
    this.keyCol = by(this.keyCol, T.key);
    for (const l of this.lights) l.c = by(l.c, T.key);
    U.uFog.value.fromArray(this.fog);
    U.uAmbS.value.fromArray(by(this.ambS, T.amb));
    U.uAmbG.value.fromArray(by(this.ambG, T.amb));
    U.uDay.value.fromArray(T.day);
    U.uWet.value = T.wet;
    U.uSnow.value = this.climate.air === 'snow' ? 1 : 0;
    U.uGateOut.value.fromArray(this.exit);
    U.uKeyDir.value.fromArray(this.keyDir).normalize();
    U.uKeyCol.value.fromArray(this.keyCol);
    U.uSeed.value = this.seed;
    if (this.mirror !== null) U.uMir.value = this.mirror;
    U.uFogUp.value.fromArray(this.fogUp);
    U.uFogDn.value.fromArray(this.fogDn);
    U.uFogH.value = this.fogH;
    if (this.sea) { U.uSea.value.set(this.sea, 1, this.seaSoft); U.uSeaCol.value.fromArray(by(this.seaCol, T.open ? T.fog.map((v) => v * SKY_LEVEL) : T.fog)); }
    this.stone = stoneMaterial(U);
    this.disposables.push(this.stone);
    this.shadow = null;
    this.ground = new Ground(this.ground);
    this.walled = false; // nothing behind it any more
    this.startle = { value: 0 }; // 0 at rest, 1 all of them up
    this.ready = false;
    this.shared = shared;
  }

  add(geometry, material, cull = false, order = 0) {
    const m = new THREE.Mesh(geometry, material);
    m.frustumCulled = cull;
    m.renderOrder = order;
    this.group.add(m);
    this.disposables.push(geometry);
    if (material !== this.stone) this.disposables.push(material);
    return m;
  }

  // Bring in the next slice. Drawing it into the sun's view is also what puts
  // it on the GPU, so nothing is left to do when the room first comes in sight.
  load(renderer, all = false) {
    if (this.ready) return true;
    if (renderer && !this.shadow) {
      this.shadow = SunShadow.take();
      this.shadow.begin(renderer, this.keyDir, this.box, this.sunAbove);
      if (!all) return false;
    }
    let left = all ? 1e9 : SLICE;
    while (this.chunks.length && left > 0) {
      const c = this.chunks.pop(), n = c.i.length / 3, geometry = meshGeometry(c);
      this.add(geometry, this.stone, true);
      if (renderer) this.shadow.draw(renderer, geometry);
      left -= n;
    }
    if (this.chunks.length) return false;
    const U = this.uniforms;
    if (this.shadow) { U.uSh.value = this.shadow.depth; U.uShM.value.copy(this.shadow.matrix); U.uShP.value.set(1, this.shadow.texel, this.shadow.uv, 0); }
    if (this.water) for (const c of this.water) this.add(meshGeometry(c), stoneMaterial(U, true), false, 5);
    if (this.birds) {
      const g = new THREE.InstancedBufferGeometry(), ib = new THREE.InstancedInterleavedBuffer(this.birds, 8);
      g.setAttribute('position', new THREE.Float32BufferAttribute(BIRD, 3));
      g.setAttribute('iC', new THREE.InterleavedBufferAttribute(ib, 4, 0));
      g.setAttribute('iPar', new THREE.InterleavedBufferAttribute(ib, 4, 4));
      g.instanceCount = this.birds.length / 8;
      this.add(g, birdMaterial({ uCam: U.uCam, uFog: U.uFog, uTime: this.shared.uTime, uStartle: this.startle }));
    }
    this.wall = this.wall.map((c) => { const m = this.add(meshGeometry(c), this.stone, true); m.visible = this.walled; return m; });
    this.water = this.birds = null;
    return (this.ready = true);
  }

  // the room behind is gone, and so is the door to it
  close() { this.walled = true; for (const m of this.wall) m.visible = true; }

  // per frame: place relative to the camera, pick the lights that matter
  frame(cam, lamps) {
    const o = this.origin;
    this.group.position.set(o.x - cam.x, o.y - cam.y, o.z - cam.z);
    const U = this.uniforms;
    const lx = cam.x - o.x, ly = cam.y - o.y, lz = cam.z - o.z;
    U.uCam.value.set(lx, ly, lz);
    if (lamps) for (let k = 0; k < 2; k++) { const l = lamps[k]; U.uLamp.value[k].set(l.x - o.x, l.y - o.y, l.z - o.z, l.reach); U.uLampC.value[k].set(l.c[0] * l.on, l.c[1] * l.on, l.c[2] * l.on); }
    const L = this.lights;
    if (L.length) {
      for (const l of L) {
        const d = Math.hypot(l.p[0] - lx, l.p[1] - ly, l.p[2] - lz);
        const q = d / l.reach;
        l.w = q >= 1 ? 0 : q < 0.6 ? 1 : 1 - (q - 0.6) / 0.4;
        l.w *= l.w * (3 - 2 * l.w);
      }
      let sel = L;
      if (L.length > NPL) {
        sel = this._sel;
        sel.length = 0;
        for (const l of L) if (l.w > 0) sel.push(l);
        if (sel.length > NPL) {
          sel.sort((a, b) => b.w * b.r - a.w * a.r);
          sel.length = NPL;
        }
      }
      for (let k = 0; k < NPL; k++) {
        const l = sel[k];
        if (l && l.w > 0) {
          U.uPL.value[k].set(l.p[0], l.p[1], l.p[2], l.r);
          U.uPLc.value[k].set(l.c[0] * l.w, l.c[1] * l.w, l.c[2] * l.w);
        } else U.uPL.value[k].w = 0;
      }
    }
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    if (this.shadow) this.shadow.give();
    this.group.removeFromParent();
  }
}

export class World {
  // opts.worker: a worker running worker.js. Without one, rooms are built here
  // and now, which is what the tests and the contact sheet want.
  constructor(scene, shared, seed, opts = {}) {
    this.scene = scene;
    this.shared = shared;
    this.opts = opts;
    this.rooms = [];
    this.coming = []; // built, not yet on the GPU
    this.asked = 0;
    this.nodes = [];
    this.base = 0; // nodes dropped from the front
    this.u = 1 + Math.ceil((WALLED + 1.5) / DS); // clear of the stones that close the first door
    this.speed = 0;
    this.cam = { x: 0, y: 0, z: 0 };
    // the walker's own movement: how many steps so far, and where the eyes are with it
    this.stride = 0;
    this.gait = 0;
    this.eye = { x: 0, y: 0, z: 0 };
    this.onStep = null;
    this.off = { x: 0, y: 0, z: 0 }; // how far beside the way the walker still is, having come back to it
    this.foot = new Foot(this);
    this.travelled = 0;
    // two lamps at most in the whole tower: the walker's, and somebody else's
    this.lamps = [0, 1].map(() => ({ x: 0, y: 0, z: 0, reach: 20, on: 0, c: [1, 0.56, 0.24] }));
    const plan = { only: opts.only, startX: opts.startX, hour: opts.hour, air: opts.air };
    if (opts.worker) {
      this.ready = new Promise((resolve, reject) => {
        opts.worker.onerror = (e) => reject(new Error(e.message || 'the builder stopped'));
        opts.worker.onmessage = (e) => { this._arrive(e.data); if (this.rooms.length + this.coming.length >= 2) { while (this.coming.length) this._load(true); resolve(); } };
      });
      opts.worker.postMessage({ seed, plan });
      this._ask(); this._ask(); this._ask();
    } else {
      this.builder = new Builder(seed, plan);
      while (this.rooms.length < 2) this._buildHere(1e9);
      this.ready = Promise.resolve();
    }
  }

  _ask() { this.asked++; this.opts.worker.postMessage('next'); }
  _arrive(data) { this.coming.push(new LiveRoom(data, this.shared)); }
  _buildHere(budget) {
    const data = this.builder.step(budget);
    if (data) { this._arrive(data); this._load(true); }
  }
  _load(all) {
    const room = this.coming[0];
    if (!room || !room.load(this.opts.renderer, all)) return;
    this.coming.shift();
    this.scene.add(room.group);
    const F = FIELDS.length, P = room.path, o = room.origin;
    for (let k = 0; k < P.length; k += F) {
      const n = { room: room.serial };
      for (let f = 0; f < F; f++) n[FIELDS[f]] = P[k + f];
      n.x += o.x; n.y += o.y; n.z += o.z;
      this.nodes.push(n);
    }
    room.path = null;
    if (!this.rooms.length) room.close();
    this.rooms.push(room);
  }

  _n(i) {
    const N = this.nodes;
    return N[clamp(i - this.base, 0, N.length - 1)];
  }
  pos(u, out) {
    const i = Math.floor(u), t = u - i;
    const a = this._n(i - 1), b = this._n(i), c = this._n(i + 1), d = this._n(i + 2);
    const t2 = t * t, t3 = t2 * t;
    const w0 = -0.5 * t3 + t2 - 0.5 * t, w1 = 1.5 * t3 - 2.5 * t2 + 1, w2 = -1.5 * t3 + 2 * t2 + 0.5 * t, w3 = 0.5 * t3 - 0.5 * t2;
    out.x = a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3;
    out.y = a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3;
    out.z = a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3;
    return out;
  }
  _dlen(u) {
    const i = Math.floor(u), t = u - i;
    const a = this._n(i - 1), b = this._n(i), c = this._n(i + 1), d = this._n(i + 2);
    const t2 = t * t;
    const w0 = -1.5 * t2 + 2 * t - 0.5, w1 = 4.5 * t2 - 5 * t, w2 = -4.5 * t2 + 4 * t + 0.5, w3 = 1.5 * t2 - t;
    return Math.hypot(a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3, a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3, a.z * w0 + b.z * w1 + c.z * w2 + d.z * w3);
  }
  advance(u, dist) {
    const steps = Math.max(1, Math.ceil(dist / 4));
    const h = dist / steps;
    const max = this.base + this.nodes.length - 2.001;
    for (let k = 0; k < steps; k++) {
      u += h / Math.max(this._dlen(u), 0.05);
      if (u > max) return max;
    }
    return u;
  }
  attr(u) {
    const i = Math.floor(u), t = u - i;
    const b = this._n(i), c = this._n(i + 1);
    return { speed: lerp(b.speed, c.speed, t), yaw: lerp(b.yaw, c.yaw, t), pitch: lerp(b.pitch, c.pitch, t), wander: lerp(b.wander, c.wander, t), rough: lerp(b.rough, c.rough, t), slope: lerp(b.slope, c.slope, t), size: lerp(b.size, c.size, t), open: lerp(b.open, c.open, t), awe: lerp(b.awe, c.awe, t), surf: b.surf, room: b.room };
  }

  // Weight goes from foot to foot: the head sinks a little as each one lands and
  // swings over the leg that carries it, more on broken ground.
  _walk(dt, at) {
    const v = this.speed, was = Math.floor(this.stride);
    if (v > 0.15) this.stride += Math.min(1.15 + 0.3 * v, 2.6) * Math.min(1, v / 0.8) * dt;
    this.gait += (Math.min(1, v / 1.4) - this.gait) * Math.min(1, dt * 3);
    const i = Math.floor(this.u), F = this.foot, a = F.on ? { x: 0, z: 0 } : this._n(i), b = F.on ? F.v : this._n(i + 1), l = Math.max(Math.hypot(b.x - a.x, b.z - a.z), F.on ? 0.5 : 1e-6), p = this.stride;
    const up = -0.018 * (1 + 0.7 * at.rough) * this.gait * Math.cos(2 * Math.PI * p), over = 0.016 * (1 + 0.9 * at.rough) * this.gait * Math.sin(Math.PI * p);
    this.eye.x = this.cam.x - ((b.z - a.z) / l) * over; this.eye.y = this.cam.y + up; this.eye.z = this.cam.z + ((b.x - a.x) / l) * over;
    if (Math.floor(p) > was && this.onStep) this.onStep({ side: Math.floor(p) % 2 ? 1 : -1, speed: v, ...at, surf: F.on ? F.under ?? at.surf : at.surf });
  }

  roomAfter(room) { return this.rooms.find((r) => r.serial === room.serial + 1) || null; }
  get currentRoom() {
    const s = this._n(Math.floor(this.u)).room;
    return this.rooms.find((r) => r.serial === s) || this.rooms[0];
  }
  update(dt, speedScale) {
    const at = this.attr(this.u);
    if (this.foot.on) this.foot.update(dt);
    else {
      this.speed += (at.speed * speedScale - this.speed) * Math.min(1, dt * (speedScale ? 1.6 : 3));
      const u0 = this.u;
      this.u = this.advance(this.u, this.speed * dt);
      if (this.u > u0) this.travelled += this.speed * dt;
      this.pos(this.u, this.cam);
      const O = this.off, q = Math.exp(-dt * 1.5);
      O.x *= q; O.y *= q; O.z *= q;
      this.cam.x += O.x; this.cam.y += O.y; this.cam.z += O.z;
    }
    this._walk(dt, at);

    // keep two rooms ahead of the traveller, and with a worker a third in hand
    const curSerial = this._n(Math.floor(this.u)).room, ahead = this.rooms[this.rooms.length - 1].serial - curSerial;
    if (this.builder) { if (ahead < 2) this._buildHere(ahead < 1 ? 1e9 : 4); }
    else {
      if (ahead < 2) this._load(ahead < 1);
      if (this.asked - 1 - curSerial < 3) this._ask();
    }
    // forget what lies behind, one room a frame
    if (this.rooms.length && this.rooms[0].serial < curSerial - 1) { this.rooms.shift().dispose(); this.rooms[0].close(); }
    const keepFrom = curSerial - 1;
    let drop = 0;
    while (drop < this.nodes.length - 8 && this.nodes[drop].room < keepFrom && this.base + drop < Math.floor(this.u) - 4) drop++;
    if (drop > 0) {
      this.nodes.splice(0, drop);
      this.base += drop;
    }
    // two stretches of facade are never drawn at once: each spans kilometres
    // and they would stand inside one another
    const curRoom = this.currentRoom;
    for (const r of this.rooms) {
      r.frame(this.eye, this.lamps);
      r.group.visible = !(r.name === 'exterior' && curRoom && curRoom.name === 'exterior' && r !== curRoom);
    }
  }
}
