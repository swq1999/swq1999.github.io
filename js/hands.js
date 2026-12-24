// Camera hand tracking. Loaded only when someone presses "Ride by hand".
// The runtime and model are served from this site, and no frame leaves the browser.
import { countFingers, drawHand } from './hand-pose.js';

const base = new URL('../vendor/mediapipe/', import.meta.url).href;
const HOLD = 1100;     // ms a count must be held before the lift moves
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

export async function startHands({ video, stage, fit, hud, say, ride, onStop }) {
  say('Waiting for your camera…');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 }, audio: false });
  const off = () => stream.getTracks().forEach(t => t.stop());
  let model;
  try {
    model = await load(say);
    video.srcObject = stream;
    await video.play();
  } catch (err) { off(); throw err; }

  const mini = hud.querySelector('canvas'), text = hud.querySelector('p');
  const colours = { dot: '#fce44d', bone: '#fff' };
  let id = 0, lastFrame = -1, held = -1, since = 0, fired = -1, points = null, n = -1;
  video.hidden = false;
  // The small preview is only needed once the main view has scrolled away.
  const seen = new IntersectionObserver(([e]) => { hud.hidden = e.isIntersecting; }, { threshold: 0.35 });
  seen.observe(stage);
  say('Hold up one to five fingers');

  function frame(now) {
    id = requestAnimationFrame(frame);
    if (video.currentTime !== lastFrame) {
      lastFrame = video.currentTime;
      points = model.detectForVideo(video, now).landmarks[0] || null;
      n = points ? countFingers(points) : -1;
      if (n !== held) { held = n; since = now; if (n !== fired) fired = -1; }
    }
    const p = n < 0 || fired === n ? 0 : Math.min(1, (now - since) / HOLD);
    const [c, w, h] = fit(stage);
    paint(c, w, h, p);
    const m = mini.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, mini.width, mini.height);
    paint(m, mini.width, mini.height, p);
    const where = n === 0 ? 'ground' : `floor ${n}`;
    const line = n < 0 ? 'Show me your hand' : fired === n ? `Going to ${where}` : `Hold for ${where}`;
    if (text.textContent !== line) { text.textContent = line; say(line); }
    if (p === 1) { fired = n; ride(String(n)); }
  }
  function paint(c, w, h, p) {
    if (!points) return;
    // Match object-fit: cover, mirrored.
    const vw = video.videoWidth, vh = video.videoHeight, k = Math.max(w / vw, h / vh);
    const pts = points.map(q => [w / 2 - (q.x - .5) * vw * k, h / 2 + (q.y - .5) * vh * k]);
    drawHand(c, w, h, pts, colours, true);
    const r = Math.min(w, h) * .11, x = w - r * 1.5, y = r * 1.5;
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#1c2430'; c.fill();
    c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); c.strokeStyle = '#fce44d'; c.lineWidth = r * .22; c.stroke();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `800 ${r * 1.3}px "Barlow Condensed", sans-serif`; c.fillText(n === 0 ? 'G' : n, x, y + r * .06);
  }
  id = requestAnimationFrame(frame);

  function stop() {
    cancelAnimationFrame(id); seen.disconnect(); off();
    video.srcObject = null; video.hidden = true; hud.hidden = true;
    onStop();
  }
  hud.querySelector('button').onclick = stop;
  return { stop };
}
