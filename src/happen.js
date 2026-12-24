// What goes on in the tower besides the walk. Little, and with long gaps: birds
// go up, the masonry shifts, a storm lights the holes in the roof, a bell sounds
// that nobody can be ringing, and some nights there is another lamp on the way
// ahead. No page and no sound in here: it says what happens, others show it.
import { RNG, clamp, lerp } from './rng.js';

const ease = (a, b, dt, rate) => a + (b - a) * (1 - Math.exp(-dt * rate));

export class Happenings {
  // say(name, detail) is called when something can be heard
  constructor(seed, say = () => {}) {
    this.rng = new RNG((seed ^ 0x2545f491) >>> 0);
    this.say = say;
    this.t = 0;
    this.shake = 0; // 0..1, how hard the ground is moving
    this.dust = 0;
    this.flash = 0;
    this.tremorAt = this.rng.r(70, 120);
    this.bellAt = this.rng.r(45, 80);
    this.boltAt = 6;
    this.tremor = null;
    this.bolt = null;
    this.other = { ahead: 0, on: 0, until: 0, next: 0, u: null };
    this.lamp = 0;
  }

  update(dt, world, room) {
    this.t += dt;
    const rng = this.rng, t = this.t, cam = world.cam, night = room.tone.night;

    // the masonry shifts: a growl from below, and what was loose comes down
    if (t > this.tremorAt) { this.tremor = { t: 0, long: rng.r(4.5, 7), hard: rng.r(0.5, 1) }; this.tremorAt = t + rng.r(110, 230); this.say('tremor', this.tremor); }
    let want = 0;
    if (this.tremor) {
      const q = this.tremor;
      q.t += dt;
      const k = q.t / q.long;
      if (k >= 1) this.tremor = null; else want = q.hard * Math.sin(Math.PI * Math.min(1, k * 1.15) ** 0.7);
    }
    this.shake = Math.max(0, want);
    this.dust = ease(this.dust, want, dt, want > this.dust ? 2 : 0.16);

    // a bell, very far up; more of it at dusk and first light
    if (t > this.bellAt) { const n = rng.i(2, 5); this.bellAt = t + n * 5 + rng.r(150, 280); this.say('bell', { n }); }

    // lightning finds every opening at once
    if (room.climate.air === 'rain') {
      if (t > this.boltAt) { const far = rng.r(0.5, 3.4); this.bolt = { t: 0, far, k: lerp(1, 0.45, far / 3.4), second: rng.r(0.22, 0.4) }; this.boltAt = t + rng.r(14, 38); this.say('thunder', this.bolt); }
    } else this.boltAt = Math.max(this.boltAt, t + 5);
    let fl = 0;
    if (this.bolt) { const b = this.bolt; b.t += dt; fl = b.k * (Math.exp(-b.t * 7) * Math.min(1, b.t * 30) + (b.t > b.second ? 0.7 * Math.exp(-(b.t - b.second) * 3.2) : 0)); if (b.t > 3) this.bolt = null; }
    this.flash = fl;

    // birds go up from whoever comes near, or when the ground moves
    for (const r of world.rooms) {
      if (!r.startle) continue;
      const x = cam.x - r.origin.x, y = cam.y - r.origin.y, z = cam.z - r.origin.z;
      const near = r === room && (r.flocks || []).some((f) => Math.hypot(x - f[0], (y - f[1]) * 0.6, z - f[2]) < 24 + f[3] * 0.5);
      const up = near || (r === room && this.shake > 0.3);
      if (up && !r.up) { r.up = true; r.upAt = t; this.say('wings', {}); }
      if (r.up && t - r.upAt > 40 && !up) r.up = false;
      r.startle.value = ease(r.startle.value, r.up && t - r.upAt < 5 ? 1 : 0, dt, r.up && t - r.upAt < 5 ? 1.6 : 0.14);
    }

    // the walker lights a lamp when it is needed
    const need = Math.max(clamp((night - 0.3) / 0.5, 0, 1), room.climate.air === 'rain' && !room.tone.open ? 0.12 : 0, room.plain ? 0.3 : 0);
    if (need > 0.3 && !this.need) { this.need = true; this.say('strike', {}); }
    if (need <= 0.3) this.need = false;
    this.lamp = ease(this.lamp, need, dt, 0.9);
    const flick = 1 + 0.07 * Math.sin(t * 11.3) * Math.sin(t * 7.1 + 1) + 0.05 * Math.sin(t * 23.7) + 0.06 * Math.sin(t * 2.3);
    const L = world.lamps[0];
    L.on = 1.75 * this.lamp * flick * (1 - 0.35 * this.shake); L.reach = 24;

    // and somebody else has one: always further along, gone when looked for
    const o = this.other;
    if (night > 0.6 && !o.until && t > o.next) { o.until = t + rng.r(35, 70); o.ahead = rng.r(34, 58); o.u = null; }
    if (o.until && (t > o.until || night < 0.4)) { o.until = 0; o.next = t + rng.r(25, 70); }
    if (o.until || o.on > 0.01) {
      const to = world.advance(world.u, o.ahead + 7 * Math.sin(t * 0.09));
      o.u = o.u === null ? to : Math.max(o.u, ease(o.u, to, dt, 0.8));
      const p = world.pos(o.u, {}), M = world.lamps[1];
      M.x = p.x + 0.25; M.y = p.y - 0.45 + 0.03 * Math.abs(Math.sin(t * 1.7 * Math.PI)); M.z = p.z; M.reach = 26;
      o.on = ease(o.on, o.until ? 1 : 0, dt, o.until ? 0.5 : 2.4);
      M.on = 3.4 * o.on * (1 + 0.12 * Math.sin(t * 9.1) * Math.sin(t * 5.3));
    } else world.lamps[1].on = 0;
  }
}
