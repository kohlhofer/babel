import * as THREE from 'three';
import { World, SKY_LEVEL } from './world.js';
import { FAR, skyMaterial, lightUniforms, stoneMaterial, birdMaterial } from './materials.js';
import { Plate } from './plate.js';
import { Air } from './air.js';
import { Happenings } from './happen.js';
import { wobble, clamp } from './rng.js';
import { Sound } from './sound.js';
import { AHEAD } from './walk.js';
import { SunShadow } from './shadow.js';
import { Controls } from './controls.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('c');
const veil = document.getElementById('veil');
const logEl = document.getElementById('log');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  if (!renderer.capabilities.isWebGL2) throw new Error('webgl2');
} catch (e) {
  document.getElementById('err').style.display = 'flex';
  veil.style.display = 'none';
  throw e;
}
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.autoClear = true;
renderer.setClearColor(0x000000, 1);
renderer.getContext().getExtension('EXT_color_buffer_float');
renderer.getContext().getExtension('EXT_color_buffer_half_float');

const shared = { uTime: { value: 0 }, uProj: { value: 800 }, uFlash: { value: 0 } };
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.25, FAR);
camera.rotation.order = 'YXZ';

const skyMat = skyMaterial(shared);
skyMat.uniforms.uOn = { value: 0 };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), skyMat);
sky.frustumCulled = false;
sky.renderOrder = -1000;
scene.add(sky);

const seed = params.has('seed') ? parseInt(params.get('seed'), 10) : (Date.now() ^ (Math.random() * 1e9)) >>> 0;
// stills and skips step through time in one go, so they build in place
const inPlace = params.has('sheet') || params.has('skip');
const worker = inPlace ? null : new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const world = new World(scene, shared, seed, { renderer, worker, only: params.get('only'), startX: params.has('x') ? parseFloat(params.get('x')) : null, hour: params.has('hour') ? parseFloat(params.get('hour')) : null, air: params.get('air') });

// ---- render targets and the ink pass
const plate = new Plate(renderer, shared);
const look = plate.out.uniforms;
const air = new Air(scene, plate, shared);
if (params.has('ink')) look.uInk.value = parseFloat(params.get('ink'));

let quality = params.has('q') ? parseFloat(params.get('q')) : 1;
function resize(fw, fh) {
  const cw = typeof fw === 'number' ? fw : window.innerWidth, ch = typeof fh === 'number' ? fh : window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
  const maxPix = 2560 * 1440;
  if (cw * ch * dpr * dpr > maxPix) dpr = Math.sqrt(maxPix / (cw * ch));
  const w = Math.max(2, Math.floor(cw * dpr)), h = Math.max(2, Math.floor(ch * dpr));
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  plate.size(w, h, params.has('msaa') ? parseInt(params.get('msaa'), 10) : 4);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  plate.aim(camera);
}
window.addEventListener('resize', () => resize());
resize();

// Every shader is compiled behind the title, not when its first bird flies in.
// The materials are kept: a program with no users left is thrown away.
{
  const U = lightUniforms(shared), g = new THREE.BufferGeometry(), warm = new THREE.Group();
  for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 4], ['aMat', 2], ['iC', 4], ['iPar', 4]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * n), n));
  for (const m of [stoneMaterial(U), stoneMaterial(U, true), birdMaterial({ uCam: U.uCam, uFog: U.uFog, uTime: shared.uTime, uStartle: { value: 0 } })]) { const q = new THREE.Mesh(g, m); q.frustumCulled = false; warm.add(q); }
  scene.add(warm);
  // a depth texture for the sun has to exist before anything that reads one can run
  const none = SunShadow.take();
  none.begin(renderer, [0, 1, 0], [-1, -1, -1, 1, 1, 1], 1);
  U.uSh.value = plate.sun.uSunA.value = plate.sun.uSunB.value = none.depth;
  none.give();
  plate.draw(scene, camera, 1);
  plate.fresh = true;
  scene.remove(warm);
}

// ---- the traveller's gaze
const gaze = { yaw: 0, pitch: 0, roll: 0, userYaw: 0, userPitch: 0, tYaw: 0, tPitch: 0, idle: 99, init: false, fov: 70, toYaw: 0, toPitch: 0 };
let speedScale = params.has('still') ? 0 : 1;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sound = new Sound();
world.onStep = (s) => sound.step(s);
const happen = new Happenings(seed, (what, how) => sound.happen(what, how));
let awe = 0;

// Whoever comes walks for themselves. Asked to, or left alone, the walker goes
// back to the way and is led along it, and any touch hands the walk back.
const LEFT_ALONE = 30; // seconds
const led = inPlace || params.has('auto') || params.has('still');
let handover = 9; // seconds since the gaze last changed hands
function take() {
  if (!started || (world.foot.on && !world.foot.home)) return;
  world.foot.leave();
  handover = 0;
  gaze.userYaw = gaze.userPitch = gaze.tYaw = gaze.tPitch = 0;
  gaze.toYaw = gaze.yaw; gaze.toPitch = gaze.pitch;
}
function lead() {
  if (!world.foot.on || world.foot.home) return;
  world.foot.home = true;
  handover = 0;
  controls.release();
  controls.still();
}
let started = false;
const controls = new Controls(canvas, () => { sound.start(); take(); }); // no sound before somebody has touched something

// led along, one can still look about
window.addEventListener('pointermove', (e) => {
  if (world.foot.on) return;
  gaze.tYaw = -(e.clientX / window.innerWidth - 0.5) * 1.9;
  gaze.tPitch = -(e.clientY / window.innerHeight - 0.5) * 1.1;
  gaze.idle = 0;
});
window.addEventListener('keydown', (e) => {
  sound.start();
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === ' ') { e.preventDefault(); if (e.repeat) return; if (world.foot.on && !world.foot.home) lead(); else take(); }
  else if (e.key === '+' || e.key === '=') speedScale = clamp(speedScale * 1.5 || 0.5, 0, 12);
  else if (e.key === '-') speedScale = clamp(speedScale / 1.5, 0.1, 12);
  else if (e.key === 'f') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); }
  else if (e.key === 'i') look.uInk.value = look.uInk.value > 0.5 ? 0 : 1;
  else if (e.key === 'm') sound.toggle();
  else if (e.key === 'l') logEl.classList.toggle('on');
});

const P = { x: 0, y: 0, z: 0 }, A = { x: 0, y: 0, z: 0 };
const angDiff = (a, b) => {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
let simTime = 0;

function step(dt) {
  simTime += dt;
  shared.uTime.value = simTime % 10000;
  const foot = world.foot, [side, ahead] = controls.walk(dt), [turnX, turnY] = controls.look();
  handover += dt;
  if (foot.on && !foot.home) {
    gaze.toYaw += turnX; gaze.toPitch = clamp(gaze.toPitch + turnY, -1.45, 1.45);
    const c = Math.cos(gaze.toYaw), s = Math.sin(gaze.toYaw);
    foot.want.x = c * side - s * ahead; foot.want.z = -s * side - c * ahead; foot.want.run = controls.run;
    if (controls.idle > LEFT_ALONE) lead();
  }
  world.update(dt, speedScale);
  const free = foot.on && !foot.home;
  world.pos(world.u, P);
  world.pos(world.advance(world.u, AHEAD), A);
  const at = world.attr(world.u);
  const dx = A.x - P.x, dy = A.y - P.y, dz = A.z - P.z;
  let yawT = gaze.yaw, pitchT = 0;
  if (foot.on) { if (Math.hypot(foot.v.x, foot.v.z) > 0.2) yawT = Math.atan2(-foot.v.x, -foot.v.z); } else if (dx * dx + dz * dz > 0.01) {
    yawT = Math.atan2(-dx, -dz);
    pitchT = Math.atan2(dy, Math.hypot(dx, dz));
  }
  gaze.idle += dt;
  awe += (at.awe - awe) * (1 - Math.exp(-dt * 0.8));
  const k = gaze.idle > 5 ? 0 : 1;
  gaze.userYaw += (gaze.tYaw * k - gaze.userYaw) * Math.min(1, dt * 1.6);
  gaze.userPitch += (gaze.tPitch * k - gaze.userPitch) * Math.min(1, dt * 1.6);
  const bent = foot.on ? 0 : 1; // what the way has to show counts only on the way
  const yawGoal = free ? gaze.toYaw : yawT + at.yaw * bent + wobble(simTime, 1) * 0.55 * at.wander + gaze.userYaw;
  const pitchGoal = free ? gaze.toPitch : clamp(pitchT * 0.75 + at.pitch * bent + (wobble(simTime, 2) * 0.22 + 0.07) * at.wander - 0.13 * at.rough * (1 - awe) + (world.currentRoom.tone.open ? 0.04 : 0.2) * awe + gaze.userPitch, -1.45, 1.45);
  if (!gaze.init) { gaze.yaw = yawGoal; gaze.pitch = pitchGoal; gaze.init = true; }
  // one's own eyes answer at once; being led, they come round slowly at first
  const f = 1 - Math.exp(-dt * (free ? 28 : 1.5 * clamp(handover / 3, 0, 1)));
  let dyaw = angDiff(yawGoal, gaze.yaw) * f;
  if (!free && handover < 8) dyaw = clamp(dyaw, -1.1 * dt, 1.1 * dt);
  gaze.yaw += dyaw;
  gaze.pitch += (pitchGoal - gaze.pitch) * f;
  const rollGoal = free ? 0 : clamp((-dyaw / Math.max(dt, 1e-3)) * 0.06, -0.03, 0.03);
  gaze.roll += (rollGoal - gaze.roll) * Math.min(1, dt * 1.5);
  // breath, and the ground when it moves
  const rest = 1 - world.gait, br = Math.sin(simTime * 1.35) * (0.0022 + 0.003 * rest), sh = calm ? 0 : happen.shake;
  const jx = sh * 0.006 * (Math.sin(simTime * 53) + Math.sin(simTime * 37.7 + 2)), jy = sh * 0.005 * (Math.sin(simTime * 47.3 + 1) + Math.sin(simTime * 31.1));
  camera.rotation.set(gaze.pitch + br + jx - 0.0035 * world.gait * Math.cos(2 * Math.PI * world.stride), gaze.yaw + jy, gaze.roll + jx * 0.6 + 0.0034 * (1 + at.rough) * world.gait * Math.sin(Math.PI * world.stride));
  // the view opens as the walker stops to take a place in, and draws in where walls are close
  const fov = 70 + 7 * awe - 3 * clamp((9 - at.size) / 6, 0, 1);
  gaze.fov += (fov - gaze.fov) * (1 - Math.exp(-dt * 0.7));
  camera.fov = gaze.fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  const room = world.currentRoom, eye = world.eye, L = world.lamps[0];
  happen.update(dt, world, room);
  // the lamp hangs from the right hand and swings with the stride
  const sw = 0.07 * world.gait * Math.sin(Math.PI * world.stride + 0.6), c = Math.cos(gaze.yaw), s = Math.sin(gaze.yaw), ox = 0.42 + sw, oz = -0.55;
  L.x = eye.x + c * ox + s * oz; L.y = eye.y - 0.5 + Math.abs(sw) * 0.3; L.z = eye.z - s * ox + c * oz;
  for (const r of world.rooms) r.frame(eye, world.lamps); // the lamps have moved since the world last looked
  shared.uFlash.value = happen.flash * (calm ? 0.25 : 1);
  air.uniforms.uDust.value = happen.dust;
  air.uniforms.uWind.value = 1 + 0.8 * Math.sin(simTime * 0.23) * Math.sin(simTime * 0.071 + 1);
  plate.shafts.uniforms.uDust.value = happen.dust;
  look.uNight.value += (room.tone.night - look.uNight.value) * (1 - Math.exp(-dt * 0.35));
  look.uDim.value += (room.tone.dim - look.uDim.value) * (1 - Math.exp(-dt * 0.35));
  look.uAwe.value = awe;
}

function draw(dt) {
  const room = world.currentRoom, next = world.roomAfter(room);
  updateSky();
  plate.light(world, room, next, world.eye);
  air.update(world, room, next, world.eye);
  plate.draw(scene, camera, dt);
}

function updateSky() {
  const cur = world.currentRoom;
  let room = cur.sky ? cur : null;
  if (!room) for (const r of world.rooms) if (r.sky && Math.abs(r.serial - cur.serial) <= 1) room = r;
  const U = skyMat.uniforms;
  if (!room) { U.uOn.value = 0; return; }
  const s = room.sky;
  U.uOn.value = 1;
  U.uZen.value.fromArray(s.zen);
  U.uHor.value.fromArray(s.hor);
  U.uSunDir.value.fromArray(s.sun).normalize();
  U.uSunCol.value.fromArray(s.sunCol);
  U.uCloud.value.fromArray(s.cloud);
  U.uCloudSh.value.fromArray(s.cloudSh);
  U.uCover.value = room.climate.air === 'clear' ? 0.36 + (s.cover - 0.38) * 0.55 : 0.14;
  U.uWetSky.value = room.climate.air === 'clear' ? 0 : 1;
  U.uTint.value.fromArray(room.tone.sky);
  U.uNight.value = room.tone.night;
  U.uLevel.value = SKY_LEVEL;
  U.uSeaH.value = Math.max(200, s.seaH + (world.cam.y - room.origin.y));
  U.uCamXZ.value.set(world.cam.x % 200000, world.cam.z % 200000);
}

let worstDt = 0;
let last = performance.now(), fade = 0, frames = 0, fpsT = 0, fps = 60, slow = 0;
if (params.has('skip')) {
  const n = Math.round(parseFloat(params.get('skip')) * 10);
  const keep = speedScale;
  speedScale = 1;
  for (let k = 0; k < n; k++) step(0.1);
  speedScale = keep;
  fade = 1;
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  step(dt);
  fade = Math.min(1, fade + dt / 3.5);
  look.uFade.value = fade * fade * (3 - 2 * fade);
  draw(dt);
  sound.update(dt, world.attr(world.u), { night: look.uNight.value, air: world.currentRoom.climate.air, water: world.currentRoom.mirror !== null, awe, paused: false });

  frames++;
  fpsT += dt;
  worstDt = Math.max(worstDt, dt);
  if (fpsT > 1) {
    fps = frames / fpsT;
    frames = 0;
    fpsT = 0;
    // shed resolution if the machine cannot keep up
    if (fps < 38 && !params.has('q')) { if (++slow >= 3 && quality > 0.5) { quality *= 0.82; slow = 0; resize(); } } else slow = 0;
    if (params.has('snd')) {
      sound.start();
      if (sound.ctx && !sound.__an) { sound.__an = sound.ctx.createAnalyser(); sound.master.connect(sound.__an); }
      if (sound.__an) {
        const d = new Float32Array(sound.__an.fftSize);
        sound.__an.getFloatTimeDomainData(d);
        let e = 0;
        for (const v of d) e += v * v;
        console.log(`SND state ${sound.ctx.state} t ${sound.ctx.currentTime.toFixed(1)} rms ${Math.sqrt(e / d.length).toFixed(4)} steps ${sound.steps} size ${sound.at.size.toFixed(0)} open ${sound.at.open.toFixed(2)} tail ${sound.tail.toFixed(1)}`);
      }
    }
    if (params.has('fps')) console.log(`FPS worst frame ${(worstDt * 1000).toFixed(0)} ms`);
    worstDt = 0;
    if (params.has('fps')) console.log(`FPS ${fps.toFixed(1)} room ${world.currentRoom.name} q ${quality.toFixed(2)} size ${renderer.domElement.width}x${renderer.domElement.height}`);
    if (logEl.classList.contains('on')) {
      const r = world.currentRoom;
      logEl.textContent = `${r.name} · room ${r.serial} · ${(world.travelled / 1000).toFixed(1)} km walked · ${Math.round(world.cam.y)} m · ${fps.toFixed(0)} fps · ${String(Math.floor(((r.climate.hour + 0.25) % 1) * 24)).padStart(2, '0')}h ${r.climate.air} · seed ${seed}`;
    }
  }
}
// debug: ?sheet=20,60,100 lays stills from those moments out on one page
if (params.has('sheet')) {
  const times = params.get('sheet').split(',').map(parseFloat);
  const cols = Math.ceil(Math.sqrt(times.length)), rows = Math.ceil(times.length / cols);
  const cw = Math.floor(window.innerWidth / cols), ch = Math.floor(window.innerHeight / rows);
  const sheet = document.createElement('canvas');
  sheet.width = window.innerWidth; sheet.height = window.innerHeight;
  sheet.style.cssText = 'position:fixed;inset:0;z-index:9';
  document.body.appendChild(sheet);
  const ctx = sheet.getContext('2d');
  quality = 1 / Math.min(window.devicePixelRatio || 1, 2);
  resize(cw, ch);
  let t = 0;
  fade = 1;
  look.uFade.value = 1;
  times.forEach((tt, i) => {
    while (t < tt) { step(0.1); t += 0.1; }
    for (let k = 0; k < 12; k++) step(0.1), t += 0.1;
    plate.fresh = true;
    draw(0.1);
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    ctx.drawImage(renderer.domElement, x, y, cw, ch);
    if (params.has('score')) {
      // how much is going on in this frame: contrast between large areas, and change since the last sample
      const sc = (window.__sc = window.__sc || { c: Object.assign(document.createElement('canvas'), { width: 32, height: 18 }), prev: null });
      const c2 = sc.c.getContext('2d', { willReadFrequently: true });
      c2.drawImage(renderer.domElement, 0, 0, 32, 18);
      const d = c2.getImageData(0, 0, 32, 18).data, L = new Float32Array(576);
      let m = 0;
      for (let q = 0; q < 576; q++) { L[q] = (d[q * 4] * 0.3 + d[q * 4 + 1] * 0.59 + d[q * 4 + 2] * 0.11) / 255; m += L[q] / 576; }
      let v = 0, df = 0;
      for (let q = 0; q < 576; q++) { v += (L[q] - m) ** 2 / 576; if (sc.prev) df += Math.abs(L[q] - sc.prev[q]) / 576; }
      console.log(`FPS SC t ${tt} room ${world.currentRoom.name} contrast ${Math.sqrt(v).toFixed(3)} change ${sc.prev ? df.toFixed(3) : '-'}`);
      sc.prev = L;
    }
    ctx.fillStyle = '#000'; ctx.fillRect(x, y, 150, 16);
    ctx.fillStyle = '#fff'; ctx.font = '11px monospace';
    ctx.fillText(`${Math.round(tt)}s ${world.currentRoom.name} #${world.currentRoom.serial} h${world.currentRoom.climate.hour.toFixed(2)} ${world.currentRoom.climate.air[0]}${awe > 0.5 ? ' *' : ''}`, x + 3, y + 12);
  });
  veil.style.display = 'none';
  veil.classList.add('gone');
} else {
  await world.ready;
  started = true;
  if (!led) { world.update(0, 1); step(0); take(); }
  requestAnimationFrame((t) => { last = t; frame(t); veil.classList.add('gone'); });
}
if (params.has('log')) logEl.classList.add('on');
if (params.has('nt')) veil.style.display = 'none';
window.__babel = { happen, plate, sound, world, renderer, camera, controls, gaze, seed };
