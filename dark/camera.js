// Camera hand tracking. Loaded only when someone presses "Use my camera".
// The runtime and model are served from this site, and no frame leaves the browser.
import { countFingers } from '../js/hand-pose.js';
import { T, fit } from './iso.js';
import { drawHand } from './figures.js';

const base = new URL('../vendor/mediapipe/', import.meta.url).href;
const HOLD = 1000;            // ms a count must be held before the page moves
const IDLE = 45000;           // camera switches itself off after this long without a hand
let landmarker;

async function load(say) {
  if (landmarker) return landmarker;
  say('Loading the hand model…');
  const { HandLandmarker } = await import(`${base}vision_bundle.mjs`);
  const files = { wasmLoaderPath: `${base}vision_wasm_internal.js`, wasmBinaryPath: `${base}vision_wasm_internal.wasm` };
  const make = delegate => HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: `${base}hand_landmarker.task`, delegate }, runningMode: 'VIDEO', numHands: 1,
  });
  landmarker = await make('GPU').catch(() => make('CPU'));
  return landmarker;
}

export async function startHands({ video, stage, hud, say, places, seen, onStop }) {
  say('Waiting for your camera…');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 480, height: 360, frameRate: { ideal: 15, max: 30 } }, audio: false });
  const off = () => stream.getTracks().forEach(t => t.stop());
  let model;
  try { model = await load(say); video.srcObject = stream; await video.play(); }
  catch (err) { off(); throw err; }

  const mini = hud.querySelector('canvas'), text = hud.querySelector('p');
  let timer = 0, held = -1, since = 0, fired = -1, points = null, n = -1, seenHand = performance.now(), stopped = false;
  video.hidden = false;
  let part = 0;                                        // how much of the one-second hold has passed
  const show = () => {
    if (hud.hidden) paint(...fit(stage), part);
    else { const m = mini.getContext('2d'); m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, 160, 120); paint(m, 160, 120, part); }
  };
  const view = new IntersectionObserver(([e]) => { hud.hidden = e.isIntersecting; show(); }, { threshold: 0.35 });
  view.observe(stage);

  function look() {
    if (stopped) return;
    const now = performance.now();
    points = model.detectForVideo(video, now).landmarks[0] || null;
    const cost = performance.now() - now;
    n = points ? countFingers(points) : -1;
    if (points) seenHand = now;
    if (n !== held) { held = n; since = now; if (n !== fired) fired = -1; }
    const p = part = n < 0 || fired === n ? 0 : Math.min(1, (now - since) / HOLD);
    show();
    const name = places[n]?.name;
    const line = n < 0 ? 'Show me your hand' : fired === n ? `Going to ${name}` : `Hold for ${name}`;
    if (text.textContent !== line) { text.textContent = line; say(line); seen(n); }
    if (p === 1) { fired = n; location.hash = places[n].id; }
    if (now - seenHand > IDLE) { stop('Camera switched itself off to save power.'); return; }
    // Slower devices look less often: never more than about a third of the time is spent on this.
    timer = setTimeout(look, Math.max(70, cost * 2));
  }
  function paint(c, w, h, p) {
    if (!points) return;
    const vw = video.videoWidth, vh = video.videoHeight, k = Math.max(w / vw, h / vh);   // object-fit: cover, mirrored
    drawHand(c, w, h, points.map(q => [w / 2 - (q.x - .5) * vw * k, h / 2 + (q.y - .5) * vh * k]), true);
    const r = Math.min(w, h) * .1, x = w - r * 1.7, y = r * 1.7;
    c.lineWidth = Math.max(1.5, r * .06); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = T.bg; c.fill();
    c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); c.strokeStyle = T.wires[5]; c.lineWidth *= 2.4; c.stroke();
    c.fillStyle = T.text; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `500 ${r}px "Funnel Display", sans-serif`; c.fillText(n, x, y + r * .05);
  }
  const hiddenTab = () => { if (document.hidden) stop(); };
  document.addEventListener('visibilitychange', hiddenTab);
  function stop(message) {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer); view.disconnect(); off(); document.removeEventListener('visibilitychange', hiddenTab);
    video.srcObject = null; video.hidden = true; hud.hidden = true;
    onStop(message);
  }
  hud.querySelector('button').onclick = () => stop();
  look();
  return { stop: () => stop() };
}
