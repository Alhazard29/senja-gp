// Car physics: one arcade model for the player and the AI alike.
// A velocity vector plus a heading; forward drive along the heading,
// steering that rotates the heading with speed, and lateral grip that
// bleeds sideways slide away — less grip off the asphalt, so the car
// drifts wide on the grass instead of stopping dead.
import { PHYSICS } from './config.js';
import { nearestSample, distanceAlong, pointAtDistance } from './track.js';

export function makeCar(def, track, gridSlot) {
  return {
    ...def,
    x: 0,
    y: 0,
    heading: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    steer: 0,
    throttle: 0,
    brake: 0,
    lap: 1,
    progress: 0, // total px travelled along the track
    sampleIndex: 0,
    offTrack: false,
    drifting: false,
    scraping: false,
    finished: false,
    finishTime: null,
    gridSlot,
    lastLapS: 0,
    lapTimes: [],
  };
}

export function placeCarOnTrack(car, track, s, lateral) {
  const p = pointAtDistance(track, s, lateral);
  car.x = p.x;
  car.y = p.y;
  car.heading = p.angle;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.sampleIndex = nearestSample(track, car.x, car.y, 0).index;
  car.progress = 0;
  car.lastLapS = s;
}

export function speedOf(car) {
  return Math.hypot(car.vx, car.vy);
}

export function stepCar(car, track, dt, input) {
  const p = PHYSICS;
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  const sample = track.samples[near.index];
  const dx = car.x - sample.x;
  const dy = car.y - sample.y;
  const nx = Math.cos(sample.angle - Math.PI / 2);
  const ny = Math.sin(sample.angle - Math.PI / 2);
  const lateral = dx * nx + dy * ny;
  const offDist = Math.abs(lateral) - track.halfWidth;
  car.offTrack = offDist > 0;

  // --- drive -------------------------------------------------------
  const forwardX = Math.cos(car.heading);
  const forwardY = Math.sin(car.heading);
  let forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  const maxSpeed = car.offTrack ? p.offTrackMaxSpeed : p.maxSpeed;
  if (input.throttle > 0 && forwardSpeed < maxSpeed) {
    forwardSpeed += p.acceleration * input.throttle * dt;
  }
  if (input.brake > 0) {
    if (forwardSpeed > 5) forwardSpeed -= p.braking * input.brake * dt;
    else forwardSpeed -= p.reverseAcceleration * input.brake * dt;
  }
  if (forwardSpeed > maxSpeed) {
    // Ease off instead of a hard cut: running wide scrubs speed away.
    forwardSpeed -= (forwardSpeed - maxSpeed) * Math.min(1, dt * 2.2);
  }
  if (forwardSpeed < -p.maxReverseSpeed) forwardSpeed = -p.maxReverseSpeed;

  // --- steering ----------------------------------------------------
  const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 260);
  const steerAuthority =
    p.steerRate * (1 - p.steerAtSpeed * speedFactor) * (car.drifting ? p.driftSteerBonus : 1);
  const steerTarget = (input.steer || 0) * steerAuthority;
  car.steer += (steerTarget - car.steer) * Math.min(1, dt * 10);
  const direction = forwardSpeed >= 0 ? 1 : -1;
  car.heading += car.steer * speedFactor * direction * dt;

  // --- grip: split velocity into forward/lateral, damp lateral -----
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const fwd = car.vx * fx + car.vy * fy;
  let latX = car.vx - fwd * fx;
  let latY = car.vy - fwd * fy;
  const grip = car.offTrack ? p.offTrackGrip : p.grip;
  const damp = Math.max(0, 1 - grip * dt);
  latX *= damp;
  latY *= damp;
  car.vx = fwd * fx + latX;
  car.vy = fwd * fy + latY;
  car.vx -= car.vx * p.drag * dt * (car.offTrack ? p.offTrackDrag : 1) * 0.25;
  car.vy -= car.vy * p.drag * dt * (car.offTrack ? p.offTrackDrag : 1) * 0.25;

  // Re-apply the driven forward speed after the heading changed.
  const fwd2 = car.vx * fx + car.vy * fy;
  const adjust = forwardSpeed - fwd2;
  car.vx += fx * adjust;
  car.vy += fy * adjust;

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // --- drift detection (for smoke + skid marks) --------------------
  const lateralSpeed = Math.abs(latX) + Math.abs(latY);
  car.drifting = !car.offTrack && car.speed > 260 && lateralSpeed > 90;

  // --- barrier: soft wall just past the grass verge -----------------
  const after = nearestSample(track, car.x, car.y, car.sampleIndex);
  const s2 = track.samples[after.index];
  const ddx = car.x - s2.x;
  const ddy = car.y - s2.y;
  const nnx = Math.cos(s2.angle - Math.PI / 2);
  const nny = Math.sin(s2.angle - Math.PI / 2);
  const lat2 = ddx * nnx + ddy * nny;
  const limit = track.halfWidth + 30;
  car.scraping = false;
  if (Math.abs(lat2) > limit) {
    const push = Math.abs(lat2) - limit;
    const sign = lat2 > 0 ? 1 : -1;
    car.x -= nnx * sign * push;
    car.y -= nny * sign * push;
    const vn = car.vx * nnx + car.vy * nny;
    if (vn * sign > 0) {
      car.vx -= nnx * vn * (1 + p.wallBounce);
      car.vy -= nny * vn * (1 + p.wallBounce);
      car.scraping = true;
    }
    car.speed = Math.hypot(car.vx, car.vy);
  }

  // --- progress + laps ----------------------------------------------
  const ds = distanceAlong(track, car.sampleIndex, after.index);
  car.sampleIndex = after.index;
  car.progress += ds;
  return { lateral: lat2, sample: s2 };
}

// Push two overlapping cars apart and trade a little speed.
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 34;
  if (d >= min || d === 0) return;
  const nx = dx / d;
  const ny = dy / d;
  const overlap = (min - d) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const avn = a.vx * nx + a.vy * ny;
  const bvn = b.vx * nx + b.vy * ny;
  const swap = (avn - bvn) * 0.4;
  a.vx -= nx * swap;
  a.vy -= ny * swap;
  b.vx += nx * swap;
  b.vy += ny * swap;
}
