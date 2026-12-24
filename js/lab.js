import { createLift, createDetector, DT, FLOORS } from './detector.js';
import { T, fit, view, loop, calm, onTheme } from './iso.js';

const $ = (s, el = document) => el.querySelector(s);

// A simulated lift with two noisy sensors, and three ways of guessing the floor from them.
export function startLab(rig) {
  const PAD = 56, N = Math.round(14 / DT), lift = createLift({ floor: 2 });
  const acc = [], baro = [], band = [], keys = $('.keys', rig), tower = $('#tower'), plotA = $('#plot-acc'), plotB = $('#plot-baro');
  const cells = [...rig.querySelectorAll('.guesses>div')].map(d => [d.dataset.g, d, $('b', d), $('span', d)]);
  let det = createDetector({ floor: 2 }), out, owed = 0, rest = 0, wait = 1.6, next = 0;
  const step = () => {
    const s = lift.step(); out = det.step(s);
    acc.push(s.acc - 9.81); baro.push(s.baro - 101325); band.push(out.moving);
    if (acc.length > N) { acc.shift(); baro.shift(); band.shift(); }
  };
  for (let i = 0; i < 75; i++) step();                 // parked first, so the detector can calibrate
  for (const [n, s] of [[5, 16], [3, 14], [7, 16], [4, 15]]) { lift.go(n); for (let i = 0; i < s * 50; i++) step(); }

  const buttons = [];
  for (let n = FLOORS; n >= 1; n--) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = n; b.dataset.n = n; b.setAttribute('aria-label', `Send the lift to floor ${n}`);
    b.onclick = () => send(n);
    keys.append(b); buttons.push([n, b]);
  }
  function send(n) { next = n; rest = 0; wait = 5; wake(); }
  // The building works as a button too: tap a floor to call the lift there.
  tower.onclick = e => { const r = tower.getBoundingClientRect(); send(Math.max(1, Math.min(FLOORS, FLOORS - Math.floor((e.clientY - r.top - PAD) / ((r.height - PAD - 24) / FLOORS))))); };

  function building() {
    const [c, w, h] = fit(tower), row = (h - PAD - 24) / FLOORS, pitch = 0.42, s = Math.min(row / (10 * Math.cos(pitch)), w / 24.5), F = row / (s * Math.cos(pitch)), c6 = T.wires[6];
    const v = view(c, { yaw: -0.62, pitch, s, x: w * 0.5, y: PAD + 7.94 * row - 7.3 * s * Math.sin(pitch), stroke: T.edge }), to = next || lift.target;
    const W = Math.min(26, w / s * 0.62);
    for (let k = 0; k <= FLOORS; k++) {
      if (k) { c.strokeStyle = T.edge; c.lineWidth = 1; c.beginPath(); for (const [X, Y] of [[-W / 2, -9], [W / 2, 5], [-W / 2, 5], [W / 2, -9]]) { c.moveTo(...v.at(X, Y, (k - 1) * F)); c.lineTo(...v.at(X, Y, k * F)); } c.stroke(); }
      if (k < FLOORS) v.box(-W / 2, -9, k * F - 0.5, W, 14, 0.8, k + 1 === to ? c6 : T.pcb);
      else v.box(-W / 2, -9, k * F - 0.5, W, 14, 0.8, T.case);
    }
    c.strokeStyle = T.dim; c.beginPath(); for (const X of [-3.4, 3.4]) { c.moveTo(...v.at(X, 6, 0)); c.lineTo(...v.at(X, 6, FLOORS * F)); } c.stroke();
    const z = (lift.floor - 1) * F + 0.4;
    v.box(-4, 6, z, 8, 6.5, 8, T.case);
    v.onFront(12.5, c => { c.strokeStyle = T.ink; c.lineWidth = 0.3; c.beginPath(); c.moveTo(0, -z - 7); c.lineTo(0, -z - 0.6); c.stroke(); c.strokeRect(-2.6, -z - 7, 5.2, 6.4); c.fillStyle = c6; c.fillRect(-0.7, -z - 7.8, 1.4, 0.5); });
  }
  function plot(canvas, data, lo, hi, ticks, unit) {
    const [c, w, h] = fit(canvas), L = w < 260 ? 0 : 52, X = i => L + ((w - L) * (i + N - data.length)) / N, Y = v => 6 + (h - 12) * (1 - (v - lo) / (hi - lo));
    c.fillStyle = T.line; c.globalAlpha = 0.6;
    for (let i = 0, s = -1; i <= band.length; i++) { if (band[i] && s < 0) s = i; if (!band[i] && s >= 0) { c.fillRect(X(s), 0, X(i) - X(s), h); s = -1; } }
    c.globalAlpha = 1; c.font = '400 12px "Martian Mono", monospace'; c.textBaseline = 'middle'; c.textAlign = 'right';
    c.strokeStyle = T.line; c.fillStyle = T.dim; c.lineWidth = 1; c.beginPath();
    for (const v of ticks) { const y = Math.round(Y(v)) + .5; c.moveTo(L, y); c.lineTo(w, y); if (L) c.fillText(String(v).replace('-', '−'), L - 10, y); }
    c.stroke(); c.textAlign = 'left'; if (h > 56) c.fillText(w < 200 ? unit.split(' ')[0] : unit, L + 8, h - 10);
    c.beginPath(); const skip = Math.max(1, Math.floor(N / (w - L)));
    for (let i = 0; i < data.length; i += skip) c.lineTo(X(i), Y(data[i]));
    c.strokeStyle = T.wires[6]; c.lineWidth = 1.6; c.stroke();
    const e = data.length - 1; c.beginPath(); c.arc(X(e) - 3, Y(data[e]), 3.5, 0, 7); c.fillStyle = T.text; c.fill();
  }
  const set = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  function render() {
    building(); plot(plotA, acc, -1.8, 1.8, [-1, 0, 1], 'm/s²'); plot(plotB, baro, -380, 100, [-300, -150, 0], 'Pa from ground');
    for (const [n, b] of buttons) b.classList.toggle('to', n === (next || lift.target));
    const truth = Math.round(lift.floor), busy = lift.moving || out.moving;
    for (const [k, el, num, note] of cells) {
      const g = out[k], d = Math.abs(g - truth);
      set(num, Math.abs(g) > 99 ? (g > 0 ? '99+' : '−99') : String(g).replace('-', '−'));
      el.classList.toggle('off', k !== 'both' && !busy && d > 0);
      set(note, busy ? 'moving' : d === 0 ? 'correct' : `off by ${d > 99 ? '99+' : d}`);
    }
  }
  const wake = loop(rig, 30, dt => {
    const parked = !lift.moving && !out.moving;
    if (parked && !next && !calm.matches && rest > wait) {            // nobody is calling it, so it finds its own next floor
      const here = Math.round(lift.floor); do next = 1 + Math.floor(Math.random() * FLOORS); while (Math.abs(next - here) < 2); wait = 1.6;
      if (Math.abs(out.accel - here) > 60) { det = createDetector({ floor: here }); next = 0; rest = 0; }     // hopelessly lost by now, so start all three afresh
    }
    if (next && parked) { lift.go(next); next = 0; }
    owed += dt; while (owed >= DT) { step(); owed -= DT; }
    render(); rest = next || lift.moving || out.moving ? 0 : rest + dt;
    return !calm.matches || rest < 0.6;                // with reduced motion it only moves when someone picks a floor
  }, { enter: render });
  onTheme.push(render); addEventListener('resize', render);
}
