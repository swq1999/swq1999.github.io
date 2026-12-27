// A small lift simulator, and a detector that reads the floor from the barometer and the direction from the accelerometer.
// No DOM in here, so it can be run and tested in Node (see tests/detector.test.mjs).

export const FLOOR_H = 3.6;      // metres between floors
export const FLOORS = 8;
export const DT = 0.02;          // 50 Hz, a normal rate for these sensors
const PA_PER_M = 12;             // air pressure lost per metre climbed
const G = 9.81;
const ACC_BIAS = 0.012;          // every cheap accelerometer has a small constant error
const ACC_NOISE = 0.025;
const BARO_NOISE = 3;            // pascals

const quintic = u => u * u * u * (10 + u * (6 * u - 15));
const quinticAcc = u => 60 * u - 180 * u * u + 120 * u * u * u;

export function tripTime(dist) {
  const d = Math.abs(dist);
  return Math.max(Math.sqrt((5.7735 * d) / 1.4), (1.875 * d) / 4);
}

export function createLift({ floor = 1, random = Math.random } = {}) {
  const gauss = () => {
    const u = 1 - random(), v = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  let t = 0, h = (floor - 1) * FLOOR_H, trip = null, target = floor;

  // The weather moves the barometer too. Real drift takes hours; this is sped up.
  const weather = s => 45 * Math.sin((2 * Math.PI * s) / 280);

  return {
    get floor() { return h / FLOOR_H + 1; },
    get target() { return target; },
    get moving() { return !!trip; },
    get time() { return t; },
    go(n) {
      if (trip || n === target) return false;
      const to = (n - 1) * FLOOR_H;
      trip = { from: h, to, start: t, T: tripTime(to - h) };
      target = n;
      return true;
    },
    step() {
      t += DT;
      let a = 0;
      if (trip) {
        const u = Math.min(1, (t - trip.start) / trip.T);
        const d = trip.to - trip.from;
        h = trip.from + d * quintic(u);
        a = (d * quinticAcc(u)) / (trip.T * trip.T);
        if (u >= 1) { h = trip.to; a = 0; trip = null; }
      }
      return {
        acc: G + a + ACC_BIAS + ACC_NOISE * gauss(),
        baro: 101325 - PA_PER_M * h + weather(t) + BARO_NOISE * gauss(),
      };
    },
  };
}

const ema = (prev, x, tau) => prev + (x - prev) * (DT / (tau + DT));
const toFloor = h => Math.round(h / FLOOR_H) + 1;

export function createDetector({ floor = 1 } = {}) {
  let n = 0;
  let pFast = 0, pSlow = 0, pRest = 0;      // barometer at three speeds
  let aFilt = 0, aRest = 0;                 // accelerometer, and its value when parked
  let hRest = (floor - 1) * FLOOR_H, moving = false, startFor = 0, quietFor = 0;
  let dir = 0, braking = false, calmFor = 0;

  return {
    // floor: 1 to FLOORS. dir: 1 up, -1 down, 0 not moving.
    step({ acc, baro }) {
      if (!n++) pFast = pSlow = pRest = baro;
      pFast = ema(pFast, baro, 0.2);
      pSlow = ema(pSlow, baro, 0.6);
      const a = acc - G;
      if (n < 25) aRest += (a - aRest) / n;
      aFilt = ema(aFilt, a - aRest, 0.15);
      startFor = Math.abs(aFilt) > 0.07 ? startFor + DT : 0;

      // Direction, from the accelerometer. The first push says which way, the opposite push is
      // the lift braking, and once that fades it has stopped.
      if (!dir) { if (startFor > 0.1 && !moving) { dir = Math.sign(aFilt); braking = false; calmFor = 0; } }
      else {
        if (aFilt * dir < -0.2) braking = true;
        calmFor = braking && Math.abs(aFilt) < 0.06 ? calmFor + DT : 0;
        if (calmFor > 0.2) dir = 0;
      }

      // Floor, from the barometer. It measures the climb since the last stop. While parked the
      // zero follows the weather, and every stop snaps to a floor so errors never pile up.
      let h = hRest;
      if (!moving) {
        if (dir) { moving = true; quietFor = 0; }
        else {
          pRest = ema(pRest, baro, 1);
          if (startFor === 0) aRest = ema(aRest, a, 4);
        }
      }
      if (moving) {
        h = hRest + (pRest - pFast) / PA_PER_M;
        quietFor = !dir && Math.abs(pFast - pSlow) <= 1.8 ? quietFor + DT : 0;
        if (quietFor > 0.3) {
          moving = false;
          hRest = (toFloor(h) - 1) * FLOOR_H;
          h = hRest;
          pRest = pFast;
        }
      }
      return { floor: toFloor(h), dir, moving };
    },
  };
}
