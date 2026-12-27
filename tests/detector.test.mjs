// node tests/detector.test.mjs
import assert from 'node:assert/strict';
import { createLift, createDetector, FLOORS } from '../js/detector.js';

const seeded = s => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// 40 lifts, 50 trips each. The floor is checked after every stop, the direction throughout.
let stops = 0, floors = 0, ways = 0, steps = 0, agree = 0, falseStarts = 0;
for (let seed = 1; seed <= 40; seed++) {
  const random = seeded(seed);
  const lift = createLift({ floor: 1, random });
  const det = createDetector({ floor: 1 });
  let out;
  const run = s => { for (let i = 0; i < s * 50; i++) out = det.step(lift.step()); };
  run(1 + random() * 4);
  for (let k = 0; k < 50; k++) {
    const from = lift.target;
    let n; do { n = 1 + Math.floor(random() * FLOORS); } while (n === from);
    const way = Math.sign(n - from), seen = new Set();
    lift.go(n);
    while (lift.moving) { run(0.02); steps++; agree += out.dir === way; if (out.dir) seen.add(out.dir); }
    run(1.5);
    ways += seen.size === 1 && seen.has(way) && out.dir === 0;
    for (let i = random() * 250; i > 0; i--) { run(0.02); falseStarts += out.dir !== 0; }
    stops++; floors += out.floor === n;
  }
}
const pct = (a, b) => +(100 * a / b).toFixed(2);
console.log(`${stops} trips: right floor ${pct(floors, stops)}%, right direction ${pct(ways, stops)}%, arrow lit ${pct(agree, steps)}% of the time in motion, false starts ${falseStarts}`);
assert.ok(pct(floors, stops) >= 99.5, 'the barometer should be on the right floor at essentially every stop');
assert.ok(pct(ways, stops) >= 99.5, 'the accelerometer should name the right direction, only that one, and go out at the stop');
assert.ok(pct(agree, steps) > 80, 'the arrow should be lit for most of the trip');
assert.equal(falseStarts, 0, 'a parked lift should never light an arrow');
