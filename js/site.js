import { createLift, createDetector, DT, FLOORS } from './detector.js';
import { drawHand, countingPose } from './hand-pose.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const css = name => getComputedStyle(root).getPropertyValue(name).trim();

/* ------------------------------------------------ riding the building */
const floors = $$('.floor');
const buttons = $$('.panel a');
const readout = $('.readout b');
const label = f => (f === '0' ? 'G' : f);
let current = null, idle = 0, lastY = scrollY, ride = 0;

function watch() {
  const y = scrollY, mid = innerHeight / 2;
  // Which landing is nearest the car? The car sits at mid-screen, landings half a screen into each floor.
  let best = floors[0], gap = Infinity;
  for (const f of floors) {
    const r = f.getBoundingClientRect();
    if (r.top <= mid && r.bottom > mid) best = f;
    gap = Math.min(gap, Math.abs(r.top));
  }
  const f = best.dataset.f;
  if (f !== current) {
    current = f;
    readout.textContent = label(f);
    for (const b of buttons) b.toggleAttribute('aria-current', b.dataset.f === f);
  }
  const max = root.scrollHeight - innerHeight;
  root.style.setProperty('--wy', `${Math.max(0, 1 - y / max) * (innerHeight - 74)}px`);
  if (Math.abs(y - lastY) > 0.5) {
    root.dataset.dir = y > lastY ? 'down' : 'up';
    root.classList.remove('open');
    clearTimeout(idle);
    idle = setTimeout(arrive, 180);
  }
  lastY = y;
}
function arrive() {
  delete root.dataset.dir;
  root.classList.add('open');
}
addEventListener('scroll', watch, { passive: true });
addEventListener('resize', watch);
watch(); arrive();

// Lifts ease in and out of a trip, so scrolling between floors does too.
export function rideTo(f, { focus = true } = {}) {
  const el = document.getElementById(`floor-${f}`);
  if (!el) return;
  cancelAnimationFrame(ride);
  const from = scrollY;
  const to = Math.min(from + el.getBoundingClientRect().top, root.scrollHeight - innerHeight);
  const done = () => {
    history.replaceState(null, '', `#floor-${f}`);
    if (focus) { const h = $('h1,h2', el); h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); }
  };
  if (calm.matches || Math.abs(to - from) < 4) { scrollTo(0, to); done(); return; }
  const T = Math.min(2800, 900 + Math.abs(to - from) * 0.22), start = performance.now();
  const tick = now => {
    const u = Math.min(1, (now - start) / T);
    scrollTo(0, from + (to - from) * u * u * u * (10 + u * (6 * u - 15)));
    if (u < 1) ride = requestAnimationFrame(tick); else done();
  };
  ride = requestAnimationFrame(tick);
}
for (const e of ['wheel', 'touchstart', 'pointerdown']) addEventListener(e, () => cancelAnimationFrame(ride), { passive: true });

addEventListener('click', e => {
  const a = e.target.closest('a[href^="#floor-"]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  rideTo(a.hash.slice(7));
});
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input,textarea,dialog')) return;
  if (/^[0-5gG]$/.test(e.key)) rideTo(/g/i.test(e.key) ? '0' : e.key);
});

/* ------------------------------------------------ canvas helper */
function fit(canvas) {
  const d = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
  }
  const c = canvas.getContext('2d');
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, w, h);
  return [c, w, h];
}
// Run a frame loop only while its element is on screen.
function whileVisible(el, frame) {
  let id = 0;
  const loop = t => { frame(t); id = requestAnimationFrame(loop); };
  new IntersectionObserver(([e]) => {
    cancelAnimationFrame(id);
    if (e.isIntersecting) id = requestAnimationFrame(loop);
  }).observe(el);
}

/* ------------------------------------------------ floor 4: the detector */
{
  const SECONDS = 16, N = Math.round(SECONDS / DT);
  const lift = createLift({ floor: 1 }), det = createDetector({ floor: 1 });
  const acc = [], baro = [], band = [];
  const tower = $('.tower'), tcar = $('.tcar');
  const cells = Object.fromEntries($$('.guesses>div').map(d => [d.dataset.g, d]));
  let out, touched = false, wait = 1.2, last = 0, owed = 0, shown = 0;

  for (let n = FLOORS; n >= 1; n--) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = n; b.dataset.n = n;
    b.setAttribute('aria-label', `Floor ${n}`);
    b.onclick = () => { touched = true; queue = n; };
    tower.append(b);
  }
  let queue = 0;

  const step = () => {
    if (!lift.moving) {
      wait -= DT;
      if (queue && queue !== lift.target) { lift.go(queue); queue = 0; }
      else if (!touched && wait <= 0) {
        let n; do { n = 1 + Math.floor(Math.random() * FLOORS); } while (Math.abs(n - lift.target) < 2);
        lift.go(n); wait = 3;
      }
    }
    const s = lift.step();
    out = det.step(s);
    acc.push(s.acc - 9.81); baro.push(s.baro - 101325); band.push(out.moving);
    if (acc.length > N) { acc.shift(); baro.shift(); band.shift(); }
  };
  // Start with a little history so the traces are never empty.
  for (let i = 0; i < N * 1.6; i++) step();

  const ink = { line: css('--yellow'), grid: '#3b475a', text: '#c4cddb', band: '#303d50' };
  function plot(canvas, data, lo, hi, ticks, unit) {
    const [c, w, h] = fit(canvas);
    const L = 58, X = i => L + ((w - L - 6) * (i + N - data.length)) / N, Y = v => 10 + (h - 20) * (1 - (v - lo) / (hi - lo));
    c.fillStyle = ink.band;
    for (let i = 0, s = -1; i <= band.length; i++) {
      if (band[i] && s < 0) s = i;
      if (!band[i] && s >= 0) { c.fillRect(X(s), 0, X(i) - X(s), h); s = -1; }
    }
    c.font = '500 14px Barlow, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle';
    c.strokeStyle = ink.grid; c.lineWidth = 1;
    ticks.forEach(v => {
      c.beginPath(); c.moveTo(L, Y(v)); c.lineTo(w, Y(v)); c.stroke();
      c.fillStyle = ink.text; c.fillText(String(v).replace('-', '−'), L - 8, Y(v));
    });
    c.textAlign = 'left'; c.fillText(unit, L + 8, h - 12);
    c.beginPath(); data.forEach((v, i) => (i ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v))));
    c.strokeStyle = ink.line; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke();
  }
  function render(now) {
    tcar.style.transform = `translateY(${-(lift.floor - 1) * 100}%)`;
    plot($('#plot-acc'), acc, -1.8, 1.8, [-1, 0, 1], 'm/s²');
    plot($('#plot-baro'), baro, -380, 80, [-300, -150, 0], 'Pa from ground');
    for (const b of $$('button', tower)) b.classList.toggle('to', +b.dataset.n === (queue || lift.target));
    if (now - shown < 120) return;
    shown = now;
    const truth = Math.round(lift.floor);
    for (const [k, el] of Object.entries(cells)) {
      const g = out[k], d = Math.abs(g - truth);
      $('b', el).textContent = Math.abs(g) > 99 ? (g > 0 ? '99+' : '−99') : String(g).replace('-', '−');
      const busy = lift.moving || out.moving, off = k !== 'both' && !busy && d > 0;
      el.classList.toggle('off', off);
      $('span', el).textContent = busy ? 'moving' : d === 0 ? 'correct' : `off by ${d > 99 ? 'over 99' : d}`;
    }
  }
  if (calm.matches) touched = true;
  whileVisible($('#rig'), now => {
    owed += Math.min(0.1, (now - (last || now)) / 1000); last = now;
    while (owed >= DT) { step(); owed -= DT; }
    render(now);
  });
}

/* ------------------------------------------------ floor 3: hands */
const stage = $('#hand'), camBtn = $('#cam-btn'), handMsg = $('#hand-msg');
let liveHand = null;     // set by the camera module
whileVisible(stage, t => {
  if (camBtn.dataset.on) return;           // the camera module draws instead
  const [c, w, h] = fit(stage);
  drawHand(c, w, h, countingPose(calm.matches ? 5200 : t), { dot: css('--yellow'), bone: '#fff' });
});
camBtn.addEventListener('click', async () => {
  if (liveHand) { liveHand.stop(); return; }
  camBtn.disabled = true;
  try {
    const { startHands } = await import('./hands.js');
    liveHand = await startHands({
      video: $('#cam'), stage, fit, hud: $('#hud'), say: m => { handMsg.textContent = m; },
      ride: f => rideTo(f, { focus: false }),
      onStop: () => { liveHand = null; delete camBtn.dataset.on; camBtn.textContent = 'Ride by hand'; handMsg.textContent = 'What the model sees: 21 points'; },
    });
    camBtn.dataset.on = 1; camBtn.textContent = 'Stop camera';
  } catch (err) {
    handMsg.textContent = err?.name === 'NotAllowedError' ? 'Camera access was declined. Allow it in your browser to try this.'
      : err?.name === 'NotFoundError' ? 'No camera found on this device.' : 'Hand tracking couldn’t start in this browser.';
  }
  camBtn.disabled = false;
});

/* ------------------------------------------------ floor 3: squat */
{
  const svg = $('#gym'), slider = $('#squat'), repsEl = $('#reps'), formEl = $('#form');
  const rad = Math.PI / 180, P = (p, len, deg) => [p[0] + len * Math.cos(deg * rad), p[1] - len * Math.sin(deg * rad)];
  let reps = 0, deep = false, lowest = 180, auto = !calm.matches, t0 = 0, said = 0;

  function draw(d) {
    // Angles from horizontal: shin leans forward, thigh folds back, torso tips to stay balanced.
    const shin = 88 - 24 * d, thigh = 92 + 82 * d, torso = 88 - 32 * d;
    const ankle = [262, 408], knee = P(ankle, 108, shin), hip = P(knee, 112, thigh), neck = P(hip, 132, torso);
    const head = P(neck, 44, torso - 4), elbow = P(neck, 62, -80 + 72 * d), hand = P(elbow, 58, -70 + 76 * d);
    const toe = [ankle[0] + 50, 420], heel = [ankle[0] - 16, 420];
    const angle = Math.round(180 - (thigh - shin));
    const j = (p, r = 8) => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="#fce44d" stroke="#1c2430" stroke-width="3"/>`;
    const l = (a, b, w, col = '#1c2430') => `<path d="M${a}L${b}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
    const a1 = P(knee, 44, thigh), a2 = P(knee, 44, shin + 180);
    const ok = angle <= 95;
    svg.innerHTML = `
      <path d="M0 432H520V460H0z" fill="#1c2430"/>
      <path d="M0 ${408 - 108 * Math.sin(64 * rad)}H520" stroke="#1c2430" stroke-width="2" stroke-dasharray="3 9" opacity=".7"/>
      <text x="58" y="${398 - 108 * Math.sin(64 * rad)}" font-size="17" font-weight="600" fill="#1c2430">hips to here</text>
      ${l(neck, elbow, 20, '#8a2f18')}${l(elbow, hand, 17, '#8a2f18')}
      ${l(heel, toe, 18)}${l(ankle, knee, 30)}${l(knee, hip, 38)}
      ${l(hip, neck, 46, '#fff')}
      ${l(neck, head, 18)}<circle cx="${head[0]}" cy="${head[1]}" r="30" fill="#1c2430"/>
      <path d="M${ankle}L${knee}L${hip}L${neck}L${elbow}L${hand}" fill="none" stroke="#fce44d" stroke-width="3"/>
      <path d="M${a1}A44 44 0 0 0 ${a2}" fill="none" stroke="${ok ? '#fce44d' : '#fff'}" stroke-width="7"/>
      ${[ankle, knee, hip, neck, elbow, hand].map(p => j(p)).join('')}
      <text x="${knee[0] + 34}" y="${knee[1] + 8}" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-size="58" font-weight="800" fill="#1c2430">${angle}°</text>`;
    return angle;
  }
  function judge(angle) {
    lowest = Math.min(lowest, angle);
    let msg = null;
    if (angle <= 95 && !deep) { deep = true; msg = 'Good depth. Now stand up.'; }
    else if (angle >= 165) {
      if (deep) { reps++; repsEl.textContent = reps; msg = 'Rep counted.'; }
      else if (lowest < 150) msg = `Not counted. You stopped at ${lowest}°, go lower.`;
      deep = false; lowest = 180;
    }
    if (msg) formEl.textContent = msg;
  }
  const set = d => { slider.value = Math.round(d * 100); judge(draw(d)); };
  slider.addEventListener('input', () => {
    if (auto) { auto = false; reps = 0; repsEl.textContent = 0; deep = false; lowest = 180; formEl.textContent = 'Your turn. Go down, then stand up.'; }
    judge(draw(slider.value / 100));
  });
  draw(0);
  // Until someone takes over: two good reps, then one shallow one.
  whileVisible(svg, t => {
    if (!auto) return;
    t0 ||= t;
    const s = ((t - t0) / 1000) % 9.6, k = Math.floor(s / 3.2), u = (s % 3.2) / 3.2;
    const depth = k === 2 ? 0.6 : 1;
    if (t - said > 30) { said = t; set(depth * Math.sin(Math.PI * Math.min(1, u * 1.25)) ** 1.4); }
  });
}

/* ------------------------------------------------ certificates */
const dialog = $('#cert');
for (const b of $$('[data-cert]')) b.addEventListener('click', () => {
  const img = $('img', dialog);
  img.src = b.dataset.cert; img.alt = b.dataset.alt;
  dialog.showModal();
});
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

/* ------------------------------------------------ contact form */
const form = $('#contact-form'), status = $('#c-status');
form.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('button', form);
  btn.disabled = true; status.textContent = 'Sending…';
  try {
    const r = await (await fetch(form.action, { method: 'POST', body: new FormData(form) })).json();
    if (r.result !== 'success') throw new Error(r.error || 'not saved');
    form.reset(); status.textContent = 'Sent. Thank you, I’ll reply by email.';
  } catch {
    status.textContent = 'That didn’t send. Please email quadrisyedw@gmail.com instead.';
  }
  btn.disabled = false;
});

$('#year').textContent = new Date().getFullYear();
