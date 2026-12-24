// What a footfall sounds like and how a room answers it. Plain arithmetic on
// arrays, so it can be checked without a loudspeaker.
import { SURF } from './walk.js';
import { clamp } from './rng.js';

const TAU = Math.PI * 2;

// One footfall as samples: the heel, the weight behind it, then the toe.
export function footfall(surf, rate, rnd) {
  const n = Math.round(rate * 0.5), d = new Float32Array(n), r = (a, b) => a + (b - a) * rnd();
  // a burst of noise between two frequencies, starting at t0 and dying away over tau
  const hiss = (t0, tau, gain, lo, hi, soft = 0.0008) => {
    const a = 1 - Math.exp((-TAU * hi) / rate), b = 1 - Math.exp((-TAU * lo) / rate), s = Math.round(t0 * rate), e = Math.min(n, s + Math.round(tau * 7 * rate));
    let l = 0, m = 0;
    for (let i = s; i < e; i++) { const t = (i - s) / rate; l += a * (rnd() * 2 - 1 - l); m += b * (l - m); d[i] += (l - m) * gain * (1 - Math.exp(-t / soft)) * Math.exp(-t / tau); }
  };
  const ring = (t0, f, tau, gain, bend = 0) => {
    const s = Math.round(t0 * rate), e = Math.min(n, s + Math.round(tau * 7 * rate));
    for (let i = s, p = 0; i < e; i++) { const t = (i - s) / rate; p += (TAU * f * (1 + bend * Math.exp(-t / 0.012))) / rate; d[i] += Math.sin(p) * gain * (1 - Math.exp(-t / 0.001)) * Math.exp(-t / tau); }
  };
  const toe = r(0.085, 0.12);
  if (surf === SURF.wood) {
    const f = r(92, 118);
    ring(0, f, 0.055, 0.7, 0.4); ring(0, f * 2.14, 0.04, 0.35); ring(0, f * 3.7, 0.022, 0.2);
    hiss(0, 0.006, 0.9, 500, 2600);
    ring(toe, f * 1.2, 0.035, 0.25); hiss(toe, 0.012, 0.3, 400, 2000);
    if (rnd() < 0.35) ring(toe + 0.03, r(380, 620), 0.05, 0.035, r(-0.2, 0.3)); // a board complains
  } else if (surf === SURF.grass) {
    ring(0, r(62, 80), 0.03, 0.35, 0.5);
    hiss(0, 0.045, 0.7, 250, 1500, 0.01); hiss(toe, 0.06, 0.5, 700, 3800, 0.02);
  } else if (surf === SURF.wet) {
    ring(0, r(70, 90), 0.026, 0.4, 0.5);
    hiss(0, 0.02, 1.1, 500, 3200, 0.002); hiss(toe * 0.6, 0.05, 0.6, 900, 5000, 0.012);
    for (let k = 0; k < 6; k++) ring(r(0.02, 0.24), r(700, 2100), r(0.006, 0.018), r(0.03, 0.1), -0.45);
  } else {
    // stone, and stone with chips on it
    ring(0, r(84, 108), 0.024, 0.6, 0.9); ring(0, r(210, 260), 0.012, 0.25);
    hiss(0, 0.0045, 1.5, 900, 4200); hiss(0.004, 0.018, 0.35, 300, 1400);
    hiss(toe, 0.02, 0.42, 700, 3400, 0.004);
    if (surf === SURF.grit) {
      hiss(0.005, 0.07, 0.5, 1500, 6500, 0.01);
      for (let k = 0; k < 26; k++) hiss(0.24 * rnd() ** 1.4, r(0.001, 0.004), r(0.4, 1.6), 1400, 7500, 0.0002);
    }
  }
  let peak = 0;
  for (let i = 0; i < n; i++) { const t = i / n; if (t > 0.85) d[i] *= (1 - t) / 0.15; peak = Math.max(peak, Math.abs(d[i])); }
  const level = { [SURF.grass]: 0.45, [SURF.wood]: 0.8, [SURF.wet]: 0.7, [SURF.grit]: 0.75 }[surf] || 0.7;
  for (let i = 0; i < n; i++) d[i] *= level / (peak || 1);
  return d;
}

export const TAILS = [0.7, 1.9, 4.2, 7.5]; // seconds a sound takes to die away, from passage to well

// The answer of a room whose sound dies away over T seconds: a few early
// returns, then a tail that loses its top first. One channel, unit energy.
export function answer(T, rate, rnd) {
  const n = Math.round(rate * T), d = new Float32Array(n), pre = Math.round(rate * 0.004 * T ** 1.1);
  let l = 0, e = 0;
  for (let i = pre; i < n; i++) {
    const t = (i - pre) / rate, hi = 900 + 5200 * Math.exp((-3.2 * t) / T), a = 1 - Math.exp((-TAU * hi) / rate);
    l += a * (rnd() * 2 - 1 - l);
    d[i] = l * Math.exp((-6.9 * t) / T) * Math.min(1, 0.35 + t / (0.02 * T));
  }
  for (let k = 0; k < 7; k++) { const i = Math.round(pre + rate * T * 0.012 * (k + rnd())); if (i < n) d[i] += (rnd() < 0.5 ? -1 : 1) * 0.9 * 0.78 ** k; }
  for (let i = 0; i < n; i++) e += d[i] * d[i];
  e = 1 / Math.sqrt(e);
  for (let i = 0; i < n; i++) d[i] *= e;
  return d;
}

// size: how far off the walls stand, metres; open: how much of it all is sky.
export function acoustics(size, open) {
  const T = clamp(0.35 + size * 0.15, TAILS[0], TAILS[3]), shut = (1 - clamp(open, 0, 1)) ** 1.6;
  const mix = [0, 0, 0, 0];
  let k = 0;
  while (k < 2 && T > TAILS[k + 1]) k++;
  const f = clamp(Math.log(T / TAILS[k]) / Math.log(TAILS[k + 1] / TAILS[k]), 0, 1), wet = (0.1 + 0.2 * clamp((T - 0.7) / 5, 0, 1)) * shut;
  mix[k] = Math.sqrt(1 - f) * wet; mix[k + 1] = Math.sqrt(f) * wet;
  // far walls send the step back as a second one
  const far = clamp((size - 14) / 26, 0, 1);
  return { T, mix, delay: clamp((2.6 * size) / 343, 0.05, 0.9), echo: 0.24 * far * shut ** 0.5 };
}
