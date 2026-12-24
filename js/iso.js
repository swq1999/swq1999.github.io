// A small isometric drawing kit for a 2D canvas: boxes, rounded prisms and flat artwork on any face.
// It has no dependencies, and nothing here runs unless something asks for a drawing.

export const T = {};                    // colours of the current theme, read from the stylesheet
export function readTheme() {
  const css = getComputedStyle(document.documentElement);
  for (const k of ['bg', 'board', 'text', 'dim', 'line', 'edge', 'case', 'pcb', 'chip', 'metal', 'ink']) T[k] = css.getPropertyValue('--' + k).trim();
  T.wires = [0, 1, 2, 3, 4, 5, 6].map(i => css.getPropertyValue('--w' + i).trim());
}

const memo = new Map();
export function shade(hex, f) {
  const key = hex + f; let v = memo.get(key);
  if (!v) { const n = parseInt(hex.slice(1), 16); v = `rgb(${[n >> 16, n >> 8 & 255, n & 255].map(x => Math.round(x * f)).join()})`; memo.set(key, v); }
  return v;
}

let slow = false;                       // a slow device gets lower resolution pictures
export function fit(canvas) {
  const d = Math.min(devicePixelRatio || 1, slow ? 1.5 : 2), w = canvas.clientWidth, h = canvas.clientHeight;
  const W = Math.round(w * d), H = Math.round(h * d);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const c = canvas.getContext('2d');
  c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); c.lineCap = c.lineJoin = 'round';
  return [c, w, h];
}

const TOP = 1, FRONT = 0.8, SIDE = 0.62;

// x runs right, y towards the viewer, z up. yaw stays negative, so the left and front faces are the ones on show.
export function view(c, { yaw, pitch, s, x, y, stroke }) {
  const ca = Math.cos(yaw), sa = Math.sin(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const at = (X, Y, Z = 0) => [x + (X * ca - Y * sa) * s, y + ((X * sa + Y * ca) * sp - Z * cp) * s];
  const poly = (pts, fill, line = stroke) => {
    c.beginPath(); for (const p of pts) c.lineTo(p[0], p[1]); c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (line) { c.strokeStyle = line; c.lineWidth = 1; c.stroke(); }
  };
  const box = (X, Y, Z, w, d, h, col, line) => {
    const Q = Z + h;
    if (h) {
      poly([at(X, Y, Z), at(X, Y + d, Z), at(X, Y + d, Q), at(X, Y, Q)], shade(col, SIDE), line);
      poly([at(X, Y + d, Z), at(X + w, Y + d, Z), at(X + w, Y + d, Q), at(X, Y + d, Q)], shade(col, FRONT), line);
    }
    poly([at(X, Y, Q), at(X + w, Y, Q), at(X + w, Y + d, Q), at(X, Y + d, Q)], shade(col, TOP), line);
  };
  // Corners of a rounded rectangle, with the direction each edge faces.
  const ring = (X, Y, w, d, r) => {
    const pts = [];
    for (const [cx, cy, a0] of [[X + w - r, Y + d - r, 0], [X + r, Y + d - r, 1], [X + r, Y + r, 2], [X + w - r, Y + r, 3]])
      for (let i = 0; i <= 5; i++) { const a = (a0 + i / 5) * Math.PI / 2; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return pts;
  };
  const band = (pts, Z, h, col, inside) => {
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length], nx = q[1] - p[1], ny = p[0] - q[0], len = Math.hypot(nx, ny) || 1;
      const facing = (nx * sa + ny * ca) / len;
      if (inside ? facing >= 0 : facing <= 0) return;
      const f = inside ? 0.5 + 0.12 * Math.abs(ny / len) : SIDE + (FRONT - SIDE) * Math.max(0, ny / len);
      const fill = shade(col, f), g = [at(p[0], p[1], Z), at(q[0], q[1], Z), at(q[0], q[1], Z + h), at(p[0], p[1], Z + h)];
      poly(g, fill, fill);
    });
  };
  const outline = (pts, Z) => { c.beginPath(); for (const p of pts) c.lineTo(...at(p[0], p[1], Z)); c.closePath(); };
  const slab = (X, Y, Z, w, d, h, r, col) => {
    const pts = ring(X, Y, w, d, r);
    band(pts, Z, h, col); outline(pts, Z + h); c.fillStyle = shade(col, TOP); c.fill();
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
  };
  // Flat artwork: draw in millimetres and it lands on that face.
  const on = (Z, fn) => { c.save(); c.transform(ca * s, sa * sp * s, -sa * s, ca * sp * s, x, y - Z * cp * s); fn(c); c.restore(); };
  const onFront = (Y, fn) => { c.save(); c.transform(ca * s, sa * sp * s, 0, cp * s, x - Y * sa * s, y + Y * ca * sp * s); fn(c); c.restore(); };
  return { at, poly, box, ring, band, outline, slab, on, onFront };
}

/* ---- running things only when they are needed ---- */
let scrolledAt = -1e9;
addEventListener('scroll', () => { scrolledAt = performance.now(); }, { passive: true });

// Calls back right after the browser has painted the current frame.
const channel = new MessageChannel(), waiting = [];
channel.port1.onmessage = () => { for (const f of waiting.splice(0)) f(); };
const painted = f => { waiting.push(f); channel.port2.postMessage(0); };

// draw(seconds) runs while the element is on screen and returns false once it has settled. The loop stops there until
// wake() is called. It waits while the page scrolls. After each drawing it measures how long the device needed and
// rests for longer than that before the next one, so a demo can never take over a slow phone.
export function loop(el, fps, draw, { enter, threshold = 0.25 } = {}) {
  let on = false, seen = false, last = 0, cost = 0;
  const later = ms => { if (ms > 20) setTimeout(() => requestAnimationFrame(frame), ms - 8); else requestAnimationFrame(frame); };
  function frame(now) {
    if (!seen) { on = false; return; }
    if (now - scrolledAt < 140) { last = now; later(120); return; }
    const dt = Math.min(0.12, Math.max(0, now - last) / 1000), t0 = performance.now(); last = now;
    const more = draw(dt);
    if (more === false) { on = false; return; }
    painted(() => {
      cost += (performance.now() - t0 - cost) * 0.35; if (cost > 30) slow = true;
      later(Math.max(1000 / fps - cost, cost * 1.6));
    });
  }
  const wake = () => { if (!on && seen) { on = true; last = performance.now() - 16; requestAnimationFrame(frame); } };
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting === seen) return;
    seen = e.isIntersecting; if (seen) { enter?.(); wake(); }
  }, { threshold }).observe(el);
  return wake;
}
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const onTheme = [];              // every canvas adds a redraw here
