// Which room comes next. Tight follows vast, nothing repeats back to back.
import { vault, canyon, gallery, loggia } from './passage.js';
import { hall } from './hall.js';
import { well, spiral } from './shaft.js';
import { city } from './city.js';
import { stairhall } from './stairs.js';
import { garden } from './garden.js';
import { works } from './works.js';
import { exterior } from './exterior.js';
import { cistern } from './cistern.js';
import { summit } from './summit.js';

export const ROOMS = [
  { name: 'vault', gen: vault, big: false, weight: 2.2 },
  { name: 'gallery', gen: gallery, big: false, weight: 0.5 },
  { name: 'canyon', gen: canyon, big: false, weight: 2.6 },
  { name: 'loggia', gen: loggia, big: false, weight: 3 },
  { name: 'hall', gen: hall, big: true, weight: 4 },
  { name: 'well', gen: well, big: true, weight: 2.5 },
  { name: 'spiral', gen: spiral, big: true, weight: 2 },
  { name: 'city', gen: city, big: true, weight: 3.5 },
  { name: 'stairhall', gen: stairhall, big: true, weight: 3 },
  { name: 'garden', gen: garden, big: true, weight: 2.5 },
  { name: 'works', gen: works, big: true, weight: 2.5 },
  { name: 'cistern', gen: cistern, big: true, weight: 2.2 },
  { name: 'summit', gen: summit, big: true, weight: 1.3, can: (e, h) => h.length > 4 && !h.slice(-12).includes('summit') },
  { name: 'exterior', gen: exterior, big: true, weight: 5, can: (e, h) => e.x > -100 && !h.slice(-5).includes('exterior') },
];

export function register(def) {
  ROOMS.push(def);
}

export function chooseRoom(rng, history, entry, opts, serial) {
  const by = (n) => ROOMS.find((r) => r.name === n);
  if (opts.only) {
    const list = opts.only.split(',');
    const d = by(list[serial % list.length]);
    if (d) return d;
  }
  if (serial === 0) return by('vault');
  // the open air comes round every so often: steer for the skin when it is due
  const since = history.lastIndexOf('exterior') < 0 ? history.length + 2 : history.length - 1 - history.lastIndexOf('exterior');
  if (since >= 8 && !opts.only) {
    const ext = by('exterior');
    if (ext.can(entry, [])) return ext;
    if (history[history.length - 1] !== 'gallery') return { ...by('gallery'), toSkin: true };
  }
  const last = history[history.length - 1];
  const lastDef = by(last);
  const recent = history.slice(-4);
  const items = [];
  for (const d of ROOMS) {
    if (d.name === last) continue;
    if (d.can && !d.can(entry, history)) continue;
    let w = d.weight;
    if (lastDef && lastDef.big && d.big) w *= 0.35;
    if (lastDef && !lastDef.big && !d.big) w *= 0.12;
    if (recent.includes(d.name)) w *= 0.3;
    if (!history.includes(d.name)) w *= 2.5;
    items.push([d, w]);
  }
  return rng.weighted(items);
}
