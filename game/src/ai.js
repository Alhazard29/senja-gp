// AI drivers: each rival chases a point up the road, brakes for
// corners, and rubber-bands gently so the field stays close for a
// whole race instead of spreading out and cruising alone.
import { AI, PHYSICS } from './config.js';
import { curvatureAhead, pointAtDistance } from './track.js';

export function makeAiDriver(car, rng) {
  return {
    car,
    // A personal racing line: each rival prefers its own side of the road.
    lineOffset: (rng() - 0.5) * 44,
    wobble: rng() * Math.PI * 2,
    targetSpeed: 0,
  };
}

function angleDifference(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function driveAi(driver, track, dt, raceTime, playerProgress) {
  const car = driver.car;
  const speed = Math.hypot(car.vx, car.vy);
  const lookAhead = AI.lookAheadBase + speed * AI.lookAheadPerSpeed;
  const ahead = track.samples[
    (car.sampleIndex + Math.floor(lookAhead / 4)) % track.count
  ];
  const sharpness = curvatureAhead(track, car.sampleIndex, lookAhead * 1.6);

  // Target: a point ahead on the driver's own line, eased toward the
  // centre on sharp corners so rivals don't saw at the wheel.
  const cornerEase = 1 - sharpness * 0.55;
  const target = pointAtDistance(
    track,
    ahead.s + 0,
    driver.lineOffset * cornerEase,
  );
  const wantAngle = Math.atan2(target.y - car.y, target.x - car.x);
  const steerError = angleDifference(wantAngle, car.heading);
  const steer = Math.max(-1, Math.min(1, steerError * 2.2));

  // Corner speed: full pace on straights, eased off as the road bends.
  let targetSpeed =
    PHYSICS.maxSpeed * car.skill * (1 - sharpness * (1 - AI.cornerSlowdown));
  // Rubber-band: a rival far behind the player finds a little extra
  // pace, one far ahead lifts slightly. The race stays a race.
  const gap = playerProgress - car.progress;
  if (gap > 300) targetSpeed *= 1 + AI.rubberBand;
  else if (gap < -300) targetSpeed *= 1 - AI.rubberBand;
  driver.targetSpeed = targetSpeed;

  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed * 1.04 ? 1 : 0;
  return { throttle, brake, steer };
}
