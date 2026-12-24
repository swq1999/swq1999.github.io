import { T, fit, view, loop, calm, onTheme } from './iso.js';

// The lift sensor, drawn from scratch in 3D. Dimensions are millimetres, simplified from the real parts.
// Turn it by dragging, take it apart by clicking. The seven wires leaving it carry on down the page.
export function startDevice(canvas, { handle, readout, toggle, logo }) {
  const s = { yaw: -0.66, pitch: 0.6, open: 0, wires: 0, hot: -1 }, goal = { yaw: -0.66, pitch: 0.6, open: 0 };
  const mark = new Path2D(logo);
  let drag = null, begun = false, lean = 0, sway = 0, phase = 0, idle = 9;    // idle: seconds since someone last turned it

  const layout = (w, h) => {
    const wide = w > 1100;
    const k = wide ? Math.min(w * 0.0032, h * 0.005, 6) : Math.min(w * 0.0066, h * 0.0033);
    return { wide, k, x: wide ? w * 0.7 : w * 0.5, y: wide ? h * 0.7 : h - 172 };
  };

  function pi(v, c, z) {
    v.slab(-42.5, -28, z, 85, 56, 1.6, 3, T.pcb);
    v.on(z + 1.6, c => {                                      // copper, holes and pins on the board
      c.strokeStyle = T.edge; c.lineWidth = 0.35; c.beginPath();
      for (let i = 0; i < 7; i++) { c.moveTo(-3, -8 + i * 2.2); c.lineTo(8 + i, -8 + i * 2.2); c.lineTo(13 + i, -13 + i * 3.4); c.lineTo(24, -13 + i * 3.4); }
      for (let i = 0; i < 5; i++) { c.moveTo(-20 + i * 3, 9); c.lineTo(-20 + i * 3, 13 + i); c.lineTo(-24 + i * 6, 17 + i); c.lineTo(-24 + i * 6, 23); }
      c.stroke();
      c.fillStyle = T.bg; c.lineWidth = 0.9; c.strokeStyle = T.metal;
      for (const [x, y] of [[-39, -24.5], [19, -24.5], [-39, 24.5], [19, 24.5]]) { c.beginPath(); c.arc(x, y, 1.7, 0, 7); c.fill(); c.stroke(); }
    });
    const Z = z + 1.6;
    const slots = (y, h, list) => v.onFront(y, c => { c.fillStyle = T.chip; for (const u of list) c.fillRect(28, -Z - 15 + u, 15, h); });
    // far parts first, so nearer ones cover them
    v.box(26, -26, Z, 19, 15, 15, T.metal); slots(-11, 4.2, [2.2, 8.6]);
    v.box(-35, -27, Z, 51, 5, 3, T.chip);                      // GPIO header
    v.on(Z + 3, c => { c.fillStyle = T.metal; for (let i = 0; i < 20; i++) for (const y of [-25.9, -23.3]) c.fillRect(-34 + i * 2.5, y, 1, 1); });
    v.box(26, -8, Z, 19, 15, 15, T.metal); slots(7, 4.2, [2.2, 8.6]);
    v.box(16, 1, Z, 7, 7, 1.1, T.chip);
    v.box(24, 10, Z, 21, 16, 13, T.metal); v.onFront(26, c => { c.fillStyle = T.chip; c.fillRect(28, -Z - 11, 13, 8); });
    v.box(2, -8, Z, 11, 14, 1.2, T.chip); v.box(-20, -9, Z, 17, 17, 2.4, T.metal);
    v.on(Z + 2.4, c => { c.strokeStyle = T.edge; c.lineWidth = 0.4; c.strokeRect(-18, -7, 13, 13); });
    v.box(-7, 21, Z, 7, 8, 3, T.metal); v.box(-20, 21, Z, 7, 8, 3, T.metal); v.box(-36, 21, Z, 9, 8, 3.2, T.metal);
  }
  function sensors(v, z) {
    v.slab(-34, 6, z, 25, 19, 1.4, 2, T.pcb);
    v.on(z + 1.4, c => {
      c.strokeStyle = T.edge; c.lineWidth = 0.4; c.beginPath();
      for (let i = 0; i < 4; i++) { c.moveTo(-31, 12 + i * 2.6); c.lineTo(-26 + i, 12 + i * 2.6); }
      c.moveTo(-17, 16); c.lineTo(-17, 21); c.lineTo(-23, 21); c.stroke();
      c.fillStyle = T.metal; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(-31.7, 12 + i * 2.6, 0.7, 0, 7); c.fill(); }
    });
    v.box(-17, 10, z + 1.4, 5.4, 5.4, 1.8, T.metal);            // barometer, with the hole it breathes through
    v.box(-26, 10, z + 1.4, 6, 6, 1.4, T.chip);                // accelerometer
    v.on(z + 3.2, c => { c.fillStyle = T.chip; c.beginPath(); c.arc(-15.6, 11.6, 0.6, 0, 7); c.fill(); });
    v.on(z + 2.8, c => { c.fillStyle = T.metal; c.beginPath(); c.arc(-25, 11, 0.4, 0, 7); c.fill(); });
  }

  // The page's own wires, so the drawn ones meet them exactly.
  const loom = {}, measure = () => { const [a, b] = document.querySelectorAll('.loom i'); loom.L = a.getBoundingClientRect().left; loom.g = b.getBoundingClientRect().left - loom.L; };
  measure(); addEventListener('resize', measure);

  function draw() {
    const [c, w, h] = fit(canvas), { wide, k, x, y } = layout(w, h), e = s.open;
    const v = view(c, { yaw: s.yaw, pitch: s.pitch, s: k, x, y: y + (1 - e) * -36 * k, stroke: T.edge });
    const zPi = 6 + e * 34, zSen = 19 + e * 50, zLid = 28 + e * 80;

    // shadow on the desk
    v.on(-6, c => { c.fillStyle = T.line; c.globalAlpha = 0.55; c.beginPath(); c.roundRect(-52, -30, 108, 74, 9); c.fill(); c.globalAlpha = 1; });
    // Printed case, open at the top. The far walls come first, then everything that sits in it, then the near walls and
    // the near half of the rim. Nothing inside reaches past the walls, so this order is right however deep the board is.
    const outer = v.ring(-50, -35, 100, 70, 7), inner = v.ring(-47, -32, 94, 64, 5), up = p => v.at(p[0], p[1], 28);
    v.outline(inner, 2); c.fillStyle = T.chip; c.fill(); v.band(inner, 2, 26, T.case, true);
    c.beginPath(); for (const p of outer) c.lineTo(...up(p)); c.closePath();
    inner.forEach((p, i) => { i ? c.lineTo(...up(p)) : c.moveTo(...up(p)); }); c.closePath();
    c.fillStyle = T.case; c.fill('evenodd'); c.strokeStyle = T.edge; c.lineWidth = 1; c.stroke();
    if (e > 0.02) guides(v, c, 28, zLid, e);
    pi(v, c, zPi); v.box(-44, -17, zPi + 1.6, 5, 27, 5, T.chip); sensors(v, zSen);
    v.band(outer, 0, 28, T.case);
    const n = outer.length, near = i => { const p = outer[i % n], q = outer[(i + 1) % n]; return (q[1] - p[1]) * Math.sin(s.yaw) + (p[0] - q[0]) * Math.cos(s.yaw) > 0; };
    let from = 0; while (!(near(from) && !near(from + n - 1))) from++;
    const run = [from]; for (let i = from; near(i); i++) run.push(i + 1);
    const edge = (ring, list) => list.forEach((i, k) => { const q = up(ring[i % n]); k || ring === inner ? c.lineTo(...q) : c.moveTo(...q); });
    c.beginPath(); edge(outer, run); edge(inner, [...run].reverse()); c.closePath(); c.fillStyle = T.case; c.fill();
    c.strokeStyle = T.edge; c.beginPath(); edge(outer, run); c.stroke(); c.beginPath(); run.forEach(i => c.lineTo(...up(inner[i % n]))); c.stroke();
    v.onFront(35, c => { c.fillStyle = T.chip; for (let i = 0; i < 9; i++) { c.beginPath(); c.roundRect(-34 + i * 4.6, -21, 1.9, 13, 0.95); c.fill(); } });
    wires(v, c, w, h, k, x, wide, zPi);
    // lid
    v.slab(-50, -35, zLid, 100, 70, 3.4, 7, T.case);
    v.on(zLid + 3.4, c => {
      c.fillStyle = T.chip;
      for (let i = 0; i < 7; i++) { c.beginPath(); c.roundRect(12 + i * 4.4, -20, 1.9, 26, 0.95); c.fill(); }
      for (const [X, Y] of [[-44, -29], [44, -29], [-44, 29], [44, 29]]) { c.beginPath(); c.arc(X, Y, 1.5, 0, 7); c.fill(); }
      c.fillStyle = T.wires[6]; c.fillRect(39, 23, 3, 3);
      c.save(); c.translate(-41, 24); c.scale(0.36, 0.36); c.fillStyle = T.ink; c.fill(mark); c.restore();
    });
    if (wide && e > 0.6) labels(v, c, w, zLid, zSen, zPi, (e - 0.6) / 0.4);
    if (readout) readout(s, e);
  }
  function guides(v, c, a, b, e) {                             // dashed lines showing how the parts stack
    c.save(); c.globalAlpha = e; c.strokeStyle = T.edge; c.lineWidth = 1; c.setLineDash([2, 5]); c.beginPath();
    for (const [X, Y] of [[-44, 29], [44, 29], [-44, -29], [44, -29]]) { c.moveTo(...v.at(X, Y, a)); c.lineTo(...v.at(X, Y, b)); }
    c.stroke(); c.restore();
  }
  function labels(v, c, w, zLid, zSen, zPi, a) {
    c.save(); c.globalAlpha = a; c.font = '400 15px "Funnel Display", sans-serif'; c.textBaseline = 'middle';
    const above = v.at(44, 18, zPi + 8)[1] - 58;
    for (const [P, text, more] of [[[50, 18, zLid + 2], 'Printed', 'housing'], [[-12, 13, zSen + 3], 'Accelerometer,', 'barometer'], [[44, 18, zPi + 8], 'Raspberry', 'Pi 5']]) {
      const p = v.at(...P), end = Math.max(v.at(50, 35, 0)[0], v.at(50, -35, 0)[0]) + 30;
      c.strokeStyle = T.text; c.lineWidth = 1; c.beginPath(); const y = more === 'barometer' ? Math.min(p[1], above) : p[1];
      c.moveTo(p[0], p[1]); c.lineTo(p[0] + p[1] - y, y); c.lineTo(end - 10, y); c.stroke();
      c.fillStyle = T.text; c.beginPath(); c.arc(p[0], p[1], 2.5, 0, 7); c.fill(); c.fillText(text, end, y); c.fillText(more, end, y + 18);
    }
    c.restore();
  }
  // Seven wires: out of the board, down past the case, along the bottom and into the margin the page hangs from.
  // Without room for that, on phones and tablets, they drop straight into the margin.
  function wires(v, c, w, h, k, x, wide, zPi) {
    const { L, g } = loom;                                       // once the board is below the rim, the wall hides where they start
    const Z = zPi + 4.4, X0 = Z > 28 ? -44 : -50, bus = v.at(-50, -35, 0)[0] - 34;
    c.save(); if (s.wires < 1) c.setLineDash([s.wires * (w + h) * 1.25, 1e5]);
    for (let i = 0; i < 7; i++) {
      const Y = -15.4 + i * 3.8, p = v.at(X0, Y, Z), q = v.at(-55, Y, Z);
      const bx = Math.max(L + 7 * g + 12, bus) + i * g - 3 * g, by = h - 22 - (6 - i) * g, gx = L + i * g + 1;
      c.beginPath(); c.moveTo(...p); c.lineTo(...q);
      if (!wide) { const d = 34 + (6 - i) * g; c.bezierCurveTo(q[0] - (q[0] - gx) * 0.6, q[1] - 4, gx, q[1] - 4, gx, q[1] + d * 1.6); c.lineTo(gx, h + 2); }
      else {
        c.bezierCurveTo(q[0] - (q[0] - bx) * 0.75, q[1] - 6, bx, q[1] + 6, bx, Math.min(by - 60, q[1] + 130));
        c.arcTo(bx, by, bx - 60, by, 16 + i * g); c.arcTo(gx, by, gx, h, 14 + (6 - i) * g); c.lineTo(gx, h + 2);
      }
      c.strokeStyle = T.wires[i]; c.lineWidth = s.hot === i ? 4 : 2; c.stroke();
    }
    c.restore();
  }

  const wake = loop(canvas, 60, dt => {
    if (s.wires < 1) s.wires = Math.min(1, s.wires + dt / 1.5);
    // Left alone, it keeps turning gently from side to side.
    if (!drag) idle += dt;
    if (!calm.matches && idle > 2.5) { sway = Math.min(0.13, sway + dt * 0.05); phase += dt * 0.8; }
    let moving = s.wires < 1 || !!drag;
    for (const n of ['yaw', 'pitch', 'open']) {
      const to = n === 'yaw' && !drag ? clamp(goal.yaw + lean + Math.sin(phase) * sway, -1.42, -0.12) : goal[n], d = to - s[n];
      if (Math.abs(d) > 0.0008) { s[n] += d * (1 - Math.exp(-dt * (n === 'open' ? 4.6 : 7))); moving = true; } else s[n] = to;
    }
    draw(); return Math.abs(goal.open - s.open) > 0.01 || moving && (drag || s.wires < 1) ? true : calm.matches ? moving : 30;
  }, { enter() { if (!begun) { begun = true; if (calm.matches) { s.wires = 1; s.open = 1; } setOpen(1); } } });

  function setOpen(v) { goal.open = v; toggle.textContent = v ? 'Put it together' : 'Take it apart'; wake(); }
  toggle.onclick = () => setOpen(goal.open ? 0 : 1);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  handle.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw: s.yaw, pitch: s.pitch, far: 0 }; lean = sway = phase = idle = 0; goal.pitch = s.pitch; goal.yaw = drag.yaw; handle.setPointerCapture(e.pointerId); wake(); });
  handle.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far = Math.max(drag.far, Math.hypot(dx, dy));
    goal.yaw = clamp(drag.yaw - dx * 0.006, -1.42, -0.12); goal.pitch = clamp(drag.pitch + dy * 0.004, 0.3, 1.05); wake();
  });
  const drop = () => { if (drag && drag.far < 5) setOpen(goal.open ? 0 : 1); drag = null; idle = 0; };
  handle.addEventListener('pointerup', drop); handle.addEventListener('pointercancel', () => { drag = null; });
  handle.addEventListener('keydown', e => {
    const step = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key];
    if (step) { e.preventDefault(); idle = 0; goal.yaw = clamp(goal.yaw + step[0], -1.42, -0.12); goal.pitch = clamp(goal.pitch + step[1], 0.3, 1.05); wake(); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(goal.open ? 0 : 1); }
  });
  // It leans a little towards a mouse, like something you could pick up.
  if (matchMedia('(hover:hover)').matches && !calm.matches) canvas.parentElement.addEventListener('pointermove', e => {
    if (drag || e.pointerType !== 'mouse') return;
    const to = (0.5 - e.clientX / innerWidth) * 0.16; if (Math.abs(to - lean) > 0.004) { lean = to; wake(); }
  }, { passive: true });
  onTheme.push(draw); addEventListener('resize', draw);
  return { light(i) { s.hot = i; if (begun) { draw(); } } };
}
