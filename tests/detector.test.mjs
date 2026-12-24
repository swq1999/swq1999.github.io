// node tests/detector.test.mjs
import assert from 'node:assert/strict';
import { createLift, createDetector, FLOORS } from '../js/detector.js';

const seeded = s => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

let stops = 0, right = { baro: 0, accel: 0, both: 0 };
for (let seed = 1; seed <= 40; seed++) {
  const random = seeded(seed);
  const lift = createLift({ floor: 1, random });
  const det = createDetector({ floor: 1 });
  let out;
  const run = s => { for (let i = 0; i < s * 50; i++) out = det.step(lift.step()); };
  run(1 + random() * 4);
  for (let k = 0; k < 50; k++) {
    let n; do { n = 1 + Math.floor(random() * FLOORS); } while (n === lift.target);
    lift.go(n);
    while (lift.moving) run(0.02);
    run(1.5 + random() * 5);
    stops++;
    for (const m of Object.keys(right)) right[m] += out[m] === n;
  }
}
const pct = Object.fromEntries(Object.entries(right).map(([k, v]) => [k, +(100 * v / stops).toFixed(2)]));
console.log(`${stops} stops, % on the right floor:`, pct);
assert.ok(pct.both >= 99.5, 'the combined detector should be right at essentially every stop');
assert.ok(pct.baro < 80 && pct.accel < 10, 'single sensors should visibly fail, or the demo makes no point');
