// Builds rooms off the page's own thread. First message: { seed, plan };
// every 'next' after that is answered with one finished room.
import { Builder, buffersOf } from './build.js';

let builder = null;
onmessage = ({ data }) => {
  if (data !== 'next') { builder = new Builder(data.seed, data.plan); return; }
  const room = builder.step(Infinity);
  postMessage(room, buffersOf(room));
};
