import { BONES } from './hand-pose.js';
import { T, fit, view, loop, calm, onTheme } from './iso.js';

const $ = s => document.querySelector(s);
const set = (el, t) => { if (el.textContent !== t) el.textContent = t; };

/* ---------------------------------------------------------------- the hand */
const OPEN = [[.50, .95], [.36, .87], [.255, .765], [.175, .665], [.105, .58], [.375, .53], [.345, .375], [.325, .27], [.31, .175], [.49, .50], [.485, .325],
  [.482, .21], [.48, .105], [.60, .525], [.625, .365], [.638, .26], [.648, .165], [.70, .585], [.75, .465], [.782, .385], [.81, .305]];
const FIST = [[.50, .95], [.37, .87], [.31, .775], [.385, .70], [.475, .685], [.375, .53], [.355, .455], [.375, .55], [.395, .635], [.49, .50], [.485, .42],
  [.49, .53], [.49, .63], [.60, .525], [.605, .45], [.595, .55], [.585, .64], [.70, .585], [.71, .52], [.69, .60], [.67, .67]];
const UP = ['00000', '01000', '01100', '01110', '01111', '11111'].map(s => [...s].map(Number));

export function drawHand(c, w, h, pts, live) {
  const s = Math.min(w, h) * 0.8, ox = (w - s) / 2, oy = (h - s) / 2, col = T.wires[5];
  const p = live ? pts : pts.map(([x, y]) => [ox + x * s, oy + y * s]);
  const k = live ? Math.max(2, Math.hypot(p[0][0] - p[9][0], p[0][1] - p[9][1]) / 34) : s / 90;
  if (!live) {                                          // a jointed model hand
    c.fillStyle = c.strokeStyle = T.case; c.lineWidth = k * 7;
    c.beginPath(); for (const i of [0, 1, 5, 9, 13, 17]) c.lineTo(...p[i]); c.closePath(); c.fill(); c.stroke();
    for (const f of [1, 5, 9, 13, 17]) for (const pass of [0, 1]) {
      c.strokeStyle = pass ? T.case : T.board; c.lineWidth = k * (pass ? 7 : 8.4);
      for (let j = f; j < f + 3; j++) { c.beginPath(); c.moveTo(...p[j]); c.lineTo(...p[j + 1]); c.stroke(); }
    }
  }
  c.strokeStyle = col; c.lineWidth = Math.max(1.6, k * 0.55); c.beginPath();
  for (const [a, b] of BONES) { c.moveTo(...p[a]); c.lineTo(...p[b]); } c.stroke();
  p.forEach((q, i) => { const tip = i && i % 4 === 0; c.beginPath(); c.arc(q[0], q[1], k * (tip ? 1.7 : 1.15), 0, 7); c.fillStyle = tip ? col : T.board; c.fill(); c.strokeStyle = col; c.stroke(); });
  // the crop SignPal takes before it reads the hand
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]), m = k * 8, half = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + m;
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2, t = half * 0.16;
  c.strokeStyle = T.text; c.lineWidth = 1.5; c.beginPath();
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = cx + a * half, Y = cy + b * half; c.moveTo(X - a * t, Y); c.lineTo(X, Y); c.lineTo(X, Y - b * t); }
  c.stroke();
}

export function startHand(stage, say, places) {
  const up = [...UP[1]], bend = v => v * v * (3 - 2 * v), chips = [...document.querySelectorAll('.chips button')], camBtn = $('#cam-btn');
  let n = 1, camera = null, wait = 1.3;
  const tell = () => set(say, n ? `${n} finger${n > 1 ? 's go' : ' goes'} to ${places[n].name}` : `A fist goes to ${places[0].name}`);
  const show = () => {
    if (camera) return;
    const [c, w, h] = fit(stage), pts = OPEN.map(p => [...p]);
    for (let f = 0; f < 5; f++) for (let j = f * 4 + 1; j < f * 4 + 5; j++) pts[j] = OPEN[j].map((v, d) => FIST[j][d] + (v - FIST[j][d]) * bend(up[f]));
    drawHand(c, w, h, pts);
  };
  const pose = k => { n = k; chips.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === k))); tell(); wake(); };
  const wake = loop(stage, 40, dt => {
    if (camera) return false;
    if (!calm.matches && (wait -= dt) < 0) { wait = 1.3; say.setAttribute('aria-live', 'off'); pose((n + 1) % 6); }     // keeps counting until someone takes over
    let moving = false;
    for (let f = 0; f < 5; f++) { const d = UP[n][f] - up[f]; if (d) { up[f] = Math.abs(d) < dt * 4 ? UP[n][f] : up[f] + Math.sign(d) * dt * 4; moving = true; } }
    if (moving) show(); return !calm.matches || moving;
  }, { enter: show });
  chips.forEach(b => { b.onclick = () => { if (camera) return; wait = 5; say.setAttribute('aria-live', 'polite'); pose(+b.dataset.n); }; });
  tell();
  onTheme.push(show); addEventListener('resize', show);

  camBtn.onclick = async () => {
    if (camera) { camera.stop(); return; }
    camBtn.disabled = true; wait = 1e9; say.setAttribute('aria-live', 'polite');
    const reset = m => { camera = null; camBtn.textContent = 'Use my camera'; wait = m ? 10 : 2; if (m) set(say, m); else tell(); show(); wake(); };
    try {
      const { startHands } = await import('./camera.js');
      camera = await startHands({ video: $('#cam'), stage, hud: $('#hud'), say: m => set(say, m), places, onStop: reset, seen: k => chips.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === k))) });
      camBtn.textContent = 'Stop camera';
    } catch (err) {
      reset(err?.name === 'NotAllowedError' ? 'Camera access was declined. Allow it in your browser to try this.'
        : err?.name === 'NotFoundError' ? 'No camera found on this device.' : 'Hand tracking couldn’t start in this browser.');
    }
    camBtn.disabled = false;
  };
}

/* ---------------------------------------------------------------- the squat */
export function startSquat(canvas) {
  const slider = $('#squat'), repsEl = $('#reps-n'), formEl = $('#form'), trace = $('#angle'), rad = Math.PI / 180;
  const P = (p, len, deg) => [p[0] + len * Math.cos(deg * rad), p[1] - len * Math.sin(deg * rad)], past = [];
  let reps = 0, deep = false, lowest = 180, auto = false, t = 0, depth = 0;

  function draw(d) {
    depth = d;
    const [c, w, h] = fit(canvas), k = Math.min(w / 440, h / 500), col = T.wires[4];
    c.translate((w - 440 * k) / 2 - 36 * k, (h - 500 * k) / 2 + 46 * k); c.scale(k, k);
    const shin = 88 - 24 * d, thigh = 92 + 82 * d, torso = 88 - 32 * d, ankle = [250, 400], knee = P(ankle, 108, shin), hip = P(knee, 112, thigh), neck = P(hip, 128, torso);
    const head = P(neck, 50, torso - 4), elbow = P(neck, 62, -80 + 72 * d), hand = P(elbow, 58, -70 + 76 * d), angle = Math.round(180 - (thigh - shin)), ok = angle <= 95;
    const line = (pts, width, st) => { c.beginPath(); pts.forEach(p => c.lineTo(...p)); c.lineWidth = width; c.strokeStyle = st; c.stroke(); };
    const limb = (a, b, r) => { line([a, b], r + 5, T.board); line([a, b], r, T.case); };
    line([[70, 424], [430, 424]], 1.5, T.edge);
    const y = 400 - 108 * Math.sin(64 * rad); c.setLineDash([2, 8]); line([[70, y], [430, y]], 1.5, ok ? col : T.dim); c.setLineDash([]);
    limb([238, 413], [296, 413], 15); limb(ankle, knee, 26); limb(knee, hip, 34); limb(hip, neck, 44); c.beginPath(); c.arc(...head, 27, 0, 7); c.fillStyle = T.case; c.fill(); limb(neck, elbow, 18); limb(elbow, hand, 15);
    line([ankle, knee, hip, neck, elbow, hand], 3, col);
    for (const p of [ankle, knee, hip, neck, elbow, hand]) { c.beginPath(); c.arc(...p, 6, 0, 7); c.fillStyle = T.board; c.fill(); c.lineWidth = 3; c.strokeStyle = col; c.stroke(); }
    c.beginPath(); c.arc(...knee, 46, -thigh * rad, (180 - shin) * rad, true); c.lineWidth = 3; c.strokeStyle = ok ? col : T.dim; c.stroke();
    c.font = '400 40px "Martian Mono", monospace'; c.fillStyle = T.text; c.textBaseline = 'middle'; c.fillText(`${angle}°`, knee[0] + 44, knee[1] - 34);
    return angle;
  }
  function plot() {
    const [c, w, h] = fit(trace), Y = a => 8 + (h - 16) * (1 - (a - 65) / 120), X = i => w - 6 - (past.length - 1 - i) * 3;
    c.font = '400 12px "Martian Mono", monospace'; c.strokeStyle = T.edge; c.setLineDash([2, 5]); c.beginPath(); c.moveTo(0, Y(95)); c.lineTo(w, Y(95)); c.stroke(); c.setLineDash([]);
    c.fillStyle = T.dim; c.textBaseline = 'bottom'; c.fillText('95°', 0, Y(95) - 4);
    c.beginPath(); past.forEach((p, i) => c.lineTo(X(i), Y(p.a))); c.strokeStyle = T.wires[4]; c.lineWidth = 2; c.stroke();
    past.forEach((p, i) => { if (p.rep) { c.beginPath(); c.arc(X(i), Y(p.a), 5, 0, 7); c.fillStyle = T.wires[4]; c.fill(); } });
    while (past.length * 3 > w) past.shift();
  }
  function judge(a) {
    lowest = Math.min(lowest, a); let msg = null, rep = false;
    if (a <= 95 && !deep) { deep = true; msg = 'Good depth. Now stand up.'; }
    else if (a >= 165) {
      if (deep) { reps++; rep = true; set(repsEl, String(reps)); msg = 'Rep counted.'; } else if (lowest < 150) msg = `Not counted. You stopped at ${lowest}°, go lower.`;
      deep = false; lowest = 180;
    }
    if (msg) set(formEl, msg);
    past.push({ a, rep }); plot();
  }
  // The figure trains by itself. Touching the slider or the figure hands it over, and after a few idle seconds it
  // carries on. The pause button stops it for good, until play is pressed.
  const button = $('#squat-play'); let paused = calm.matches, held = false, idle = 0, rising = false, wake;
  function run(on) {
    auto = on; clearTimeout(idle); button.classList.toggle('on', on); button.setAttribute('aria-label', on ? 'Pause the squats' : 'Play the squats');
    formEl.setAttribute('aria-live', on ? 'off' : 'polite');          // screen readers shouldn't hear every automatic rep
    if (on) { t = 0; rising = depth > 0; wake?.(); }
  }
  function take() {
    if (auto) { run(false); set(formEl, 'Your turn. Go down, then stand up.'); }
    clearTimeout(idle); if (!paused && !held) idle = setTimeout(run, 3000, true);
  }
  const hold = on => { held = on; take(); };
  button.onclick = () => { paused = auto; run(!auto); };
  slider.addEventListener('pointerdown', () => hold(true));
  for (const n of ['pointerup', 'pointercancel']) slider.addEventListener(n, () => hold(false));
  slider.addEventListener('input', () => { take(); judge(draw(slider.value / 100)); });
  // Or pull the figure itself down with a mouse. On a phone a swipe here still scrolls the page.
  let grab = null;
  canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; hold(true); grab = { y: e.clientY, v: +slider.value }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!grab) return; const v = Math.max(0, Math.min(100, grab.v + (e.clientY - grab.y) * 0.6)); if (Math.round(v) !== +slider.value) { slider.value = v; judge(draw(v / 100)); } });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { if (grab) { grab = null; hold(false); } });
  // Three good reps, then a shallow one that isn't counted, and round again.
  wake = loop(canvas, 30, dt => {
    if (!auto) return false;
    let d;
    if (rising) { d = Math.max(0, depth - dt * 1.3); rising = d > 0; }  // stand up first from wherever it was left
    else { t += dt; const u = (t % 2.6) / 2.6; d = (Math.floor(t / 2.6) % 4 === 3 ? 0.6 : 1) * Math.sin(Math.PI * Math.min(1, u * 1.2)) ** 1.4; }
    slider.value = Math.round(d * 100); judge(draw(d));
  }, { enter() { draw(depth); plot(); } });
  run(!paused);
  const again = () => { draw(depth); plot(); }; onTheme.push(again); addEventListener('resize', again);
}

/* ---------------------------------------------------------------- small models for the other projects */
const ART = {
  toolbox(v, a, t) { for (let y = 0; y < 2; y++) for (let x = 2; x >= 0; x--) { const on = x === 1 && y === 1; v.box(-33 + x * 23, -22 + y * 23, 0, 20, 20, on ? 15 + t * 12 : 8, on ? a : T.case); } },
  cards(v, a, t) {
    v.box(-22, -28, 0, 40, 56, 2, T.pcb); v.box(-20, -27, 5, 40, 56, 2, T.case);
    const X = -18 + t * 26, z = 11 + t * 8; v.box(X, -26, z, 40, 56, 2, a);
    v.on(z + 2, c => { c.fillStyle = T.ink; c.beginPath(); c.arc(X + 20, -8, 9, 0, 7); c.fill(); c.fillRect(X + 7, 8, 26, 4); c.fillRect(X + 7, 16, 17, 4); });
  },
  face(v, a, t) {                                       // a head in the camera's frame, with a scan line that sweeps down it
    v.slab(-24, -32, 0, 48, 62, 7, 20, T.case);
    v.box(8, -10, 7, 8, 5, 1.5, T.ink); v.box(-16, -10, 7, 8, 5, 1.5, T.ink); v.box(-3, -6, 7, 6, 14, 5, T.metal); v.box(-10, 15, 7, 20, 4, 1.5, T.ink);
    v.on(0, c => { c.strokeStyle = a; c.lineWidth = 2.4; c.beginPath(); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(x * 26, y * 38); c.lineTo(x * 36, y * 38); c.lineTo(x * 36, y * 28); } c.stroke(); });
    v.box(-31, -26 + t * 50, 14, 62, 1.6, 0.8, a);
  },
  chat(v, a, t, to) { bars(v, [[77, a, '77'], [79, T.case, '79']], to ? t : 1); },
  yolo(v, a, t, to) { bars(v, [[70, a, '.70'], [70, T.case, '.70'], [65, T.case, '.65']], to ? t : 1); },
};
function bars(v, list, t) {                              // heights are the real scores, from zero. They drop and are measured again when it plays
  const W = 17, gap = 9, x0 = -(list.length * W + (list.length - 1) * gap) / 2;
  v.box(x0 - 8, -16, -2, -2 * x0 + 16, 32, 2, T.pcb);
  [...list.entries()].reverse().forEach(([i, [h, col, label]]) => {
    const X = x0 + i * (W + gap), z = h * 0.62 * (1 - 0.8 * Math.sin(Math.PI * Math.min(1, t * (1 + i * 0.12)))); v.box(X, -8, 0, W, W, z, col);
    v.onFront(9, c => { c.font = '500 7px "Martian Mono", monospace'; c.textAlign = 'center'; c.fillStyle = T.ink; if (z > 13) c.fillText(label, X + W / 2, -z + 10); });
  });
}
export function startArt() {
  const touch = matchMedia('(hover:none)').matches;
  for (const canvas of document.querySelectorAll('[data-art]')) {
    const row = canvas.closest('.row'), art = ART[canvas.dataset.art], tall = /chat|yolo/.test(canvas.dataset.art); let t = 0, to = 0;
    const show = () => {
      const [c, w, h] = fit(canvas); if (!w) return;
      const s = Math.min(w / 122, h / 84), v = view(c, { yaw: -0.62, pitch: 0.62, s, x: w / 2, y: h / 2 + (tall ? 22 : 5) * s, stroke: T.edge });
      art(v, T.wires[3], t, to);
    };
    const wake = loop(canvas, 60, dt => { const d = to - t; t = Math.abs(d) < 0.01 ? to : t + d * (1 - Math.exp(-dt * (touch ? 3.6 : 7))); show(); return t !== to; }, { enter: show });
    const play = on => { if (to !== +on) { to = +on; wake(); } };
    for (const [name, on] of [['pointerenter', true], ['pointerleave', false]]) row.addEventListener(name, e => { if (e.pointerType === 'mouse') play(on); });
    // There's no hovering on a phone, so it plays when its middle rises past two thirds of the way down the screen.
    if (touch) new IntersectionObserver(([e]) => play(e.intersectionRatio >= 0.5), { rootMargin: '0px 0px -33.3% 0px', threshold: 0.5 }).observe(canvas);
    onTheme.push(show); addEventListener('resize', show);
  }
}
