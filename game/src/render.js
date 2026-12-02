// Rendering: the dusk circuit, the cars, the smoke and sparks.
// Everything is drawn with canvas paths — no image assets at all —
// so the game loads nothing over the network.
import { GAME } from './config.js';

const ASPHALT = '#3a3f4a';
const ASPHALT_EDGE = '#2c3038';
const GRASS_A = '#274d2d';
const GRASS_B = '#2f5c33';

export function makeDecor(track, rng) {
  const trees = [];
  const tufts = [];
  const stacks = [];
  const { samples, count, halfWidth } = track;
  // Trees and grass tufts scattered away from the asphalt.
  for (let i = 0; i < 260; i++) {
    const x = rng() * GAME.worldWidth;
    const y = rng() * GAME.worldHeight;
    let clear = true;
    for (let k = 0; k < count; k += 8) {
      const dx = samples[k].x - x;
      const dy = samples[k].y - y;
      if (dx * dx + dy * dy < (halfWidth + 70) * (halfWidth + 70)) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    if (rng() < 0.45) trees.push({ x, y, r: 13 + rng() * 12 });
    else tufts.push({ x, y, r: 3 + rng() * 5 });
  }
  // Tyre stacks guard the outside of the sharpest corners.
  for (let i = 0; i < count; i += 6) {
    if (samples[i].curvature < 0.34) continue;
    const s = samples[i];
    const nx = Math.cos(s.angle - Math.PI / 2);
    const ny = Math.sin(s.angle - Math.PI / 2);
    const turn = samples[(i + 8) % count].angle - samples[(i - 8 + count) % count].angle;
    const side = turn > 0 ? 1 : -1;
    stacks.push({
      x: s.x + nx * side * (halfWidth + 26),
      y: s.y + ny * side * (halfWidth + 26),
    });
  }
  return { trees, tufts, stacks };
}

function traceCentre(ctx, track) {
  const { samples, count } = track;
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < count; i++) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
}

export function drawWorld(ctx, track, decor, skids) {
  // Dusk grass, with a warm tint near the bottom of the world.
  const grad = ctx.createLinearGradient(0, 0, 0, GAME.worldHeight);
  grad.addColorStop(0, '#233d2a');
  grad.addColorStop(0.6, GRASS_A);
  grad.addColorStop(1, '#54401f');
  ctx.fillStyle = grad;
  ctx.fillRect(-80, -80, GAME.worldWidth + 160, GAME.worldHeight + 160);

  for (const t of decor.tufts) {
    ctx.fillStyle = GRASS_B;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Asphalt: a wide stroke of the centreline, then a darker edge.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceCentre(ctx, track);
  ctx.strokeStyle = ASPHALT_EDGE;
  ctx.lineWidth = track.halfWidth * 2 + 10;
  ctx.stroke();
  traceCentre(ctx, track);
  ctx.strokeStyle = ASPHALT;
  ctx.lineWidth = track.halfWidth * 2;
  ctx.stroke();

  // Centre dashes.
  ctx.save();
  traceCentre(ctx, track);
  ctx.setLineDash([26, 34]);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Edge lines.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    const { samples, count, halfWidth } = track;
    for (let i = 0; i <= count; i++) {
      const s = samples[i % count];
      const nx = Math.cos(s.angle - Math.PI / 2) * side;
      const ny = Math.sin(s.angle - Math.PI / 2) * side;
      const x = s.x + nx * (halfWidth - 5);
      const y = s.y + ny * (halfWidth - 5);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Red/white curbs on the outside of sharp corners.
  const { samples, count, halfWidth } = track;
  for (let i = 0; i < count; i += 2) {
    if (samples[i].curvature < 0.26) continue;
    const s = samples[i];
    const ahead = samples[(i + 6) % count];
    const turn = ahead.angle - s.angle;
    const side = turn > 0 ? 1 : -1;
    const nx = Math.cos(s.angle - Math.PI / 2) * side;
    const ny = Math.sin(s.angle - Math.PI / 2) * side;
    const cx = s.x + nx * (halfWidth + 4);
    const cy = s.y + ny * (halfWidth + 4);
    ctx.fillStyle = Math.floor(i / 2) % 2 === 0 ? '#e23b3b' : '#f5f5f5';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(s.angle);
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
  }

  // Start/finish chequered line.
  const start = samples[track.startIndex];
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle + Math.PI / 2);
  const cell = 12;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-48 + col * cell, -12 + row * cell, cell, cell);
    }
  }
  ctx.restore();

  // Skid marks, fading.
  for (const mark of skids) {
    ctx.strokeStyle = `rgba(15,15,18,${(mark.life * 0.55).toFixed(3)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
    ctx.stroke();
  }

  // Tyre stacks and trees.
  for (const st of decor.stacks) {
    ctx.fillStyle = '#16181c';
    ctx.beginPath();
    ctx.arc(st.x, st.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2e323a';
    ctx.beginPath();
    ctx.arc(st.x, st.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of decor.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(t.x + 5, t.y + 6, t.r, t.r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d4a24';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a6b32';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  // Dusk headlight glow.
  const glow = ctx.createRadialGradient(18, 0, 2, 18, 0, 46);
  glow.addColorStop(0, 'rgba(255,240,180,0.35)');
  glow.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(18, 0, 46, 0, Math.PI * 2);
  ctx.fill();
  // Shadow, body, nose.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  roundedRect(ctx, -15, -9, 34, 20, 6);
  ctx.fill();
  ctx.fillStyle = car.colour;
  roundedRect(ctx, -17, -11, 36, 22, 7);
  ctx.fill();
  ctx.fillStyle = car.darkColour;
  roundedRect(ctx, -17, -11, 10, 22, 7);
  ctx.fill();
  // Windshield + roof stripe.
  ctx.fillStyle = '#10141c';
  roundedRect(ctx, 0, -8, 10, 16, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(8, -8, 2, 16);
  // Number.
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(-6, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(car.number, -6, 0.5);
  // Headlights.
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(17, -8, 2, 3);
  ctx.fillRect(17, 5, 2, 3);
  if (isPlayer) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    roundedRect(ctx, -20, -14, 42, 28, 9);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(200,200,205,${(p.life * 0.35).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - p.life * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.strokeStyle = `rgba(255,180,60,${p.life.toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    } else if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.colour;
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    }
  }
}

export function drawMinimap(canvas, track, cars, playerId) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const sx = (w - 16) / GAME.worldWidth;
  const sy = (h - 16) / GAME.worldHeight;
  const scale = Math.min(sx, sy);
  const ox = (w - GAME.worldWidth * scale) / 2;
  const oy = (h - GAME.worldHeight * scale) / 2;
  ctx.beginPath();
  const { samples, count } = track;
  for (let i = 0; i <= count; i++) {
    const s = samples[i % count];
    const x = ox + s.x * scale;
    const y = oy + s.y * scale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of cars) {
    const x = ox + car.x * scale;
    const y = oy + car.y * scale;
    ctx.fillStyle = car.colour;
    ctx.beginPath();
    ctx.arc(x, y, car.id === playerId ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.id === playerId) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}
