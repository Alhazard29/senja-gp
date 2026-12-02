// Track geometry: a closed Catmull-Rom spline through the control
// points, sampled densely so every lookup (nearest point, curvature,
// racing line) is a cheap table walk.
import { TRACK_POINTS, START_ANCHOR, GAME } from './config.js';

const SAMPLE_STEP = 4; // px between samples along the spline

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 *
      (2 * p1[0] +
        (-p0[0] + p2[0]) * t +
        (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
        (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 *
      (2 * p1[1] +
        (-p0[1] + p2[1]) * t +
        (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
        (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const raw = [];
  const segmentsPerSpan = 24;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < segmentsPerSpan; k++) {
      raw.push(catmullRom(p0, p1, p2, p3, k / segmentsPerSpan));
    }
  }

  // Resample to even spacing so arc length is uniform.
  const samples = [];
  let acc = 0;
  let prev = raw[0];
  samples.push({ x: prev[0], y: prev[1], s: 0, angle: 0, curvature: 0 });
  for (let i = 1; i <= raw.length; i++) {
    const p = raw[i % raw.length];
    const dx = p[0] - prev[0];
    const dy = p[1] - prev[1];
    const d = Math.hypot(dx, dy);
    acc += d;
    if (acc >= SAMPLE_STEP) {
      acc = 0;
      samples.push({ x: p[0], y: p[1], s: 0, angle: 0, curvature: 0 });
    }
    prev = p;
  }

  const count = samples.length;
  let total = 0;
  for (let i = 0; i < count; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    a.s = total;
    total += d;
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  // Smooth the angle and measure curvature (turn per metre ahead).
  for (let i = 0; i < count; i++) {
    const a = samples[i];
    const ahead = samples[(i + 12) % count];
    const behind = samples[(i - 12 + count) % count];
    let turn = ahead.angle - behind.angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    a.curvature = Math.abs(turn);
    const nx = samples[(i + 1) % count];
    const px = samples[(i - 1 + count) % count];
    a.angle = Math.atan2(nx.y - px.y, nx.x - px.x);
  }

  // Start/finish: the sample nearest the anchor on the bottom straight.
  let startIndex = 0;
  let best = Infinity;
  for (let i = 0; i < count; i++) {
    const d =
      (samples[i].x - START_ANCHOR[0]) ** 2 +
      (samples[i].y - START_ANCHOR[1]) ** 2;
    if (d < best) {
      best = d;
      startIndex = i;
    }
  }

  return {
    samples,
    count,
    length: total,
    startIndex,
    startS: samples[startIndex].s,
    halfWidth: GAME.trackWidth / 2,
  };
}

// Nearest sample to a point. A coarse grid keeps this cheap: the
// caller seeds it with the car's last index and only scans nearby.
export function nearestSample(track, x, y, hintIndex) {
  const { samples, count } = track;
  let bestIndex = hintIndex;
  let bestDist = Infinity;
  const window = 60;
  for (let k = -window; k <= window; k++) {
    const i = (hintIndex + k + count) % count;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      bestIndex = i;
    }
  }
  // If the window found nothing close, the car jumped: scan all.
  if (bestDist > 400 * 400) {
    for (let i = 0; i < count; i++) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        bestIndex = i;
      }
    }
  }
  return { index: bestIndex, dist: Math.sqrt(bestDist) };
}

// World position of a point `s` metres along the track, pushed
// sideways by `lateral` px (positive = left of travel direction).
export function pointAtDistance(track, s, lateral) {
  const { samples, count, length } = track;
  const wrapped = ((s % length) + length) % length;
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].s <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % count];
  const segLen = (b.s - a.s + length) % length || 1;
  const t = Math.min(1, Math.max(0, (wrapped - a.s) / segLen));
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  const angle = a.angle;
  return {
    x: x + Math.cos(angle - Math.PI / 2) * lateral,
    y: y + Math.sin(angle - Math.PI / 2) * lateral,
    angle,
  };
}

// Signed distance along the track from sample `from` to sample `to`.
export function distanceAlong(track, fromIndex, toIndex) {
  const { samples, count, length } = track;
  let d = samples[toIndex].s - samples[fromIndex].s;
  if (d > length / 2) d -= length;
  if (d < -length / 2) d += length;
  return d;
}

// How sharp the road ahead is, 0 (straight) to ~1 (hairpin),
// averaged over the next `lookAhead` px.
export function curvatureAhead(track, index, lookAhead) {
  const { samples, count } = track;
  const steps = Math.max(4, Math.floor(lookAhead / SAMPLE_STEP));
  let sum = 0;
  for (let k = 0; k < steps; k += 4) {
    sum += samples[(index + k) % count].curvature;
  }
  return Math.min(1, sum / (steps / 4) / 0.55);
}
