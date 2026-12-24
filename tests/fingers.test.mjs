// node tests/fingers.test.mjs
import assert from 'node:assert/strict';
import { countingPose, countFingers } from '../js/hand-pose.js';

// The drawn hand settles on 1, 2, 3, 4, 5 in turn; the counter should agree with it.
for (let n = 1; n <= 5; n++) {
  const pts = countingPose((n - 1) * 1300 + 900).map(([x, y]) => ({ x, y, z: 0 }));
  assert.equal(countFingers(pts), n);
}
console.log('counts 1 to 5 correctly');
