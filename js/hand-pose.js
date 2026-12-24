// The 21 hand points MediaPipe uses, how they join up, and a drawn hand that counts to five.

export const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

// Open hand, palm to camera, in a unit box.
const OPEN = [[.50, .95], [.36, .87], [.255, .765], [.175, .665], [.105, .58],
  [.375, .53], [.345, .375], [.325, .27], [.31, .175], [.49, .50], [.485, .325], [.482, .21], [.48, .105],
  [.60, .525], [.625, .365], [.638, .26], [.648, .165], [.70, .585], [.75, .465], [.782, .385], [.81, .305]];
// The same hand as a fist.
const FIST = [[.50, .95], [.37, .87], [.31, .775], [.385, .70], [.475, .685],
  [.375, .53], [.355, .455], [.375, .55], [.395, .635], [.49, .50], [.485, .42], [.49, .53], [.49, .63],
  [.60, .525], [.605, .45], [.595, .55], [.585, .64], [.70, .585], [.71, .52], [.69, .60], [.67, .67]];
const FINGERS = [[1, 4], [5, 8], [9, 12], [13, 16], [17, 20]];
// Which fingers are up for 0 to 5: thumb, index, middle, ring, little.
const COUNT = ['00000', '01000', '01100', '01110', '01111', '11111'].map(s => [...s].map(Number));

export function countingPose(ms) {
  const s = ms / 1300, i = Math.floor(s) % 5, u = Math.min(1, (s % 1) * 3.2);
  const k = u * u * (3 - 2 * u), a = COUNT[i === 0 ? 5 : i], b = COUNT[i + 1];
  const pts = OPEN.map(p => [...p]);
  FINGERS.forEach(([from, to], f) => {
    const up = a[f] + (b[f] - a[f]) * k;
    for (let j = from; j <= to; j++) pts[j] = OPEN[j].map((v, d) => FIST[j][d] + (v - FIST[j][d]) * up);
  });
  const sway = Math.sin(ms / 1500) * 0.05;
  return pts.map(([x, y]) => [x + (0.95 - y) * sway, y]);
}

export function drawHand(c, w, h, pts, { dot, bone }, live = false) {
  const s = Math.min(w, h) * (live ? 1 : 0.88), ox = (w - s) / 2, oy = (h - s) / 2 - (live ? 0 : s * 0.03);
  const p = live ? pts : pts.map(([x, y]) => [ox + x * s, oy + y * s]);
  const k = live ? Math.max(3, Math.hypot(p[0][0] - p[9][0], p[0][1] - p[9][1]) / 26) : s / 64;
  c.lineCap = c.lineJoin = 'round';
  if (!live) {            // a soft hand shape behind the points
    c.strokeStyle = c.fillStyle = '#56657b'; c.lineWidth = k * 6.4;
    c.beginPath(); for (const i of [0, 1, 5, 9, 13, 17]) c.lineTo(...p[i]); c.closePath(); c.fill(); c.stroke();
    c.lineWidth = k * 5.2;
    c.beginPath(); for (const [a, b] of BONES) { c.moveTo(...p[a]); c.lineTo(...p[b]); } c.stroke();
  }
  c.strokeStyle = bone; c.lineWidth = k * 1.1;
  c.beginPath(); for (const [a, b] of BONES) { c.moveTo(...p[a]); c.lineTo(...p[b]); } c.stroke();
  p.forEach((q, i) => {
    const tip = i && i % 4 === 0;
    c.beginPath(); c.arc(q[0], q[1], k * (tip ? 1.9 : 1.35), 0, 7);
    c.fillStyle = tip ? '#ff7a59' : dot; c.fill();
  });
}

// Fingers held up, from real landmarks. Works at any hand rotation because it only compares distances.
export function countFingers(l) {
  const d = (a, b) => Math.hypot(l[a].x - l[b].x, l[a].y - l[b].y, (l[a].z || 0) - (l[b].z || 0));
  let n = 0;
  for (const [mcp, pip, tip] of [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]]) {
    if (d(tip, 0) > d(pip, 0) * 1.12 && d(tip, mcp) > d(pip, mcp) * 1.25) n++;
  }
  if (d(4, 17) > d(3, 17) * 1.08 && d(4, 5) > d(5, 17) * 0.62) n++;
  return n;
}
