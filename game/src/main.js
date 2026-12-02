// SENJA GP — game loop, race state, HUD, screenshot scenes.
// States: menu -> countdown -> racing -> finished (plus paused).
// The race is 3 laps of the Senja Circuit against three AI rivals.
import { GAME, CARS, PHYSICS } from './config.js';
import { makeRng } from './random.js';
import { buildTrack, pointAtDistance } from './track.js';
import { makeCar, placeCarOnTrack, stepCar, collideCars } from './physics.js';
import { makeAiDriver, driveAi } from './ai.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { makeDecor, drawWorld, drawCar, drawParticles, drawMinimap } from './render.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '20261203');
const scene = params.get('scene') || '';
const selfTest = params.get('selftest') === '1';
const rng = makeRng(seed);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const minimap = document.getElementById('minimap');
const hud = {
  lap: document.getElementById('hud-lap'),
  pos: document.getElementById('hud-pos'),
  time: document.getElementById('hud-time'),
  best: document.getElementById('hud-best'),
  speed: document.getElementById('hud-speed'),
  message: document.getElementById('hud-message'),
  tower: document.getElementById('tower'),
  menu: document.getElementById('menu-overlay'),
  results: document.getElementById('results-overlay'),
  resultsBody: document.getElementById('results-body'),
  countdown: document.getElementById('countdown'),
};

const track = buildTrack();
const decor = makeDecor(track, rng);
const input = makeInput();
const audio = makeAudio();
let playerDriver = null;

const cars = [];
const drivers = [];
const particles = [];
const skids = [];
let player = null;

function gridSlot(i) {
  const row = Math.floor(i / 2);
  const side = i % 2 === 0 ? -26 : 26;
  const s = track.startS - 60 - row * 70;
  return { s, lateral: side };
}

function resetRace() {
  cars.length = 0;
  drivers.length = 0;
  particles.length = 0;
  skids.length = 0;
  CARS.forEach((def, i) => {
    const car = makeCar(def, track, i);
    const slot = gridSlot(i);
    placeCarOnTrack(car, track, slot.s, slot.lateral);
    car.gridGap = (track.startS - slot.s + track.length) % track.length;
    car.crossings = 0;
    car.lapStartTime = 0;
    cars.push(car);
    if (def.isPlayer) player = car;
    else drivers.push(makeAiDriver(car, rng));
  });
}

function crossingsOf(car) {
  if (car.progress < car.gridGap) return 0;
  return Math.floor((car.progress - car.gridGap) / track.length) + 1;
}

function lapOf(car) {
  return Math.max(1, Math.min(GAME.lapsToWin, crossingsOf(car)));
}

function formatTime(t) {
  if (t == null || !isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function standings() {
  return [...cars].sort((a, b) => {
    const fa = a.finished ? 0 : 1;
    const fb = b.finished ? 0 : 1;
    if (fa !== fb) return fa - fb;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return b.progress - a.progress;
  });
}

const game = {
  state: 'menu',
  raceTime: 0,
  countdownT: 0,
  countdownShown: 0,
  finishedT: 0,
  camera: { x: 0, y: 0, scale: 1 },
  errors: [],
};

window.addEventListener('error', (e) => game.errors.push(String(e.message)));

function startCountdown() {
  resetRace();
  game.state = 'countdown';
  game.raceTime = 0;
  game.countdownT = 0;
  game.countdownShown = 0;
  hud.menu.classList.add('hidden');
  hud.results.classList.add('hidden');
  hud.countdown.classList.remove('hidden');
  audio.unlock();
}

function startRacing() {
  game.state = 'racing';
  hud.countdown.classList.add('hidden');
  audio.beep(true);
}

function finishRace() {
  game.state = 'finished';
  game.finishedT = 0;
  const order = standings();
  hud.resultsBody.innerHTML = order
    .map((car, i) => {
      const time = car.finished ? formatTime(car.finishTime) : 'DNF';
      const best = car.lapTimes.length
        ? formatTime(Math.min(...car.lapTimes))
        : '--:--.-';
      return `<div class="result-row${car.isPlayer ? ' you' : ''}"><span class="r-pos">${i + 1}</span><span class="r-name">${car.name} <b>#${car.number}</b></span><span class="r-best">Terbaik ${best}</span><span class="r-time">${time}</span></div>`;
    })
    .join('');
  document.getElementById('results-title').textContent =
    player && standings()[0] === player ? 'MENANG! 🏆' : 'FINISH!';
  hud.results.classList.remove('hidden');
  audio.update(0, false, false);
}

function updateRace(dt) {
  game.raceTime += dt;
  const playerInput = game.autoDrive
    ? driveAi(playerDriver, track, dt, game.raceTime, player.progress)
    : input.drive();
  for (const car of cars) {
    const drive = car.isPlayer
      ? playerInput
      : driveAi(
          drivers.find((d) => d.car === car),
          track,
          dt,
          game.raceTime,
          player.progress,
        );
    const before = crossingsOf(car);
    stepCar(car, track, dt, drive);
    const after = crossingsOf(car);
    if (after > before) {
      const lapTime = game.raceTime - car.lapStartTime;
      car.lapStartTime = game.raceTime;
      if (after >= 2 && after <= GAME.lapsToWin + 1) car.lapTimes.push(lapTime);
      car.crossings = after;
      if (after >= GAME.lapsToWin + 1 && !car.finished) {
        car.finished = true;
        car.finishTime = game.raceTime;
      }
    }
    if (car.drifting) spawnSmoke(car);
    if (car.scraping) spawnSparks(car);
    if (car.drifting) addSkid(car);
  }
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) collideCars(cars[i], cars[j]);
  }
  if (player.finished && game.state === 'racing') {
    game.state = 'finishing';
    game.finishedT = 0;
  }
}

function spawnSmoke(car) {
  if (particles.length > 320) return;
  const back = -14;
  const side = Math.random() > 0.5 ? 9 : -9;
  const px = Math.cos(car.heading);
  const py = Math.sin(car.heading);
  const ox = -py * side;
  const oy = px * side;
  particles.push({
    kind: 'smoke',
    x: car.x + px * back + ox,
    y: car.y + py * back + oy,
    vx: (Math.random() - 0.5) * 20,
    vy: (Math.random() - 0.5) * 20,
    size: 7 + Math.random() * 6,
    life: 1,
  });
}

function spawnSparks(car) {
  if (particles.length > 320) return;
  for (let k = 0; k < 2; k++) {
    particles.push({
      kind: 'spark',
      x: car.x + (Math.random() - 0.5) * 20,
      y: car.y + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 240,
      vy: (Math.random() - 0.5) * 240,
      life: 0.5,
    });
  }
}

function addSkid(car) {
  if (skids.length > 400) skids.shift();
  const px = Math.cos(car.heading);
  const py = Math.sin(car.heading);
  for (const side of [-9, 9]) {
    const ox = -py * side;
    const oy = px * side;
    const x = car.x - px * 14 + ox;
    const y = car.y - py * 14 + oy;
    skids.push({ x1: x, y1: y, x2: x - car.vx * 0.016, y2: y - car.vy * 0.016, life: 1 });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * (p.kind === 'smoke' ? 0.9 : 1.8);
    if (p.kind === 'confetti') {
      p.y += 60 * dt;
      p.rot += dt * 3;
      p.life -= dt * 0.25;
    }
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = skids.length - 1; i >= 0; i--) {
    skids[i].life -= dt * 0.12;
    if (skids[i].life <= 0) skids.splice(i, 1);
  }
}

function spawnConfetti() {
  if (particles.length > 320) return;
  const colours = ['#ffb020', '#2ec5ff', '#ff5d8f', '#7dff5e', '#fff'];
  particles.push({
    kind: 'confetti',
    x: player.x + (Math.random() - 0.5) * 700,
    y: player.y - 260 - Math.random() * 120,
    vx: (Math.random() - 0.5) * 30,
    vy: 0,
    rot: Math.random() * Math.PI,
    colour: colours[Math.floor(Math.random() * colours.length)],
    life: 1.6,
  });
}

function updateCamera(dt) {
  const targetScale = canvas.height / 560;
  const vw = canvas.width / targetScale;
  const vh = canvas.height / targetScale;
  const tx = player.x - vw / 2;
  const ty = player.y - vh / 2;
  const k = Math.min(1, dt * 5);
  game.camera.x += (tx - game.camera.x) * k;
  game.camera.y += (ty - game.camera.y) * k;
  game.camera.scale = targetScale;
  game.camera.x = Math.max(-60, Math.min(GAME.worldWidth - vw + 60, game.camera.x));
  game.camera.y = Math.max(-60, Math.min(GAME.worldHeight - vh + 60, game.camera.y));
}

function drawSpeedLines() {
  const speedNorm = player.speed / PHYSICS.maxSpeed;
  if (speedNorm < 0.62 || game.state !== 'racing') return;
  const n = Math.floor((speedNorm - 0.6) * 22);
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${(speedNorm * 0.28).toFixed(3)})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < n; i++) {
    const edge = i % 2 === 0 ? 0 : canvas.width;
    const y = ((i * 137.5) % canvas.height) + 20;
    const len = 30 + speedNorm * 60;
    ctx.beginPath();
    ctx.moveTo(edge === 0 ? 8 : canvas.width - 8, y);
    ctx.lineTo(edge === 0 ? 8 + len : canvas.width - 8 - len, y);
    ctx.stroke();
  }
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const cam = game.camera;
  ctx.save();
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -cam.y);
  drawWorld(ctx, track, decor, skids);
  drawParticles(ctx, particles);
  for (const car of cars) if (!car.isPlayer) drawCar(ctx, car, false);
  if (player) drawCar(ctx, player, true);
  ctx.restore();
  drawSpeedLines();
}

function updateHud() {
  if (!player) return;
  hud.lap.textContent = `LAP ${lapOf(player)}/${GAME.lapsToWin}`;
  const pos = standings().indexOf(player) + 1;
  hud.pos.textContent = `POS ${pos}/4`;
  hud.time.textContent = formatTime(game.raceTime);
  hud.best.textContent =
    'TERBAIK ' + (player.lapTimes.length ? formatTime(Math.min(...player.lapTimes)) : '--:--.-');
  hud.speed.textContent = `${Math.round(player.speed * 0.36)}`;
  const order = standings();
  hud.tower.innerHTML = order
    .map(
      (car, i) =>
        `<div class="tower-row${car.isPlayer ? ' you' : ''}"><span>${i + 1}</span><span class="tower-dot" style="background:${car.colour}"></span><span>${car.shortName}</span><span>${car.finished ? formatTime(car.finishTime) : `LAP ${lapOf(car)}`}</span></div>`,
    )
    .join('');
  drawMinimap(minimap, track, cars, player.id);
}

// --- screenshot scenes: real game states, set up deterministically ---
function placeAtLap(car, lap, sampleIndex, speed) {
  const s = track.samples[sampleIndex].s;
  const sIntoLap = (s - track.startS + track.length) % track.length;
  car.progress = car.gridGap + (lap - 1) * track.length + sIntoLap;
  const p = pointAtDistance(track, s, 0);
  car.x = p.x;
  car.y = p.y;
  car.heading = p.angle;
  car.vx = Math.cos(p.angle) * speed;
  car.vy = Math.sin(p.angle) * speed;
  car.speed = speed;
  car.sampleIndex = sampleIndex;
  car.crossings = lap;
  car.lapStartTime = game.raceTime - sIntoLap / Math.max(1, speed);
}

function sharpestSample() {
  let best = 0;
  let bestC = 0;
  for (let i = 0; i < track.count; i++) {
    if (track.samples[i].curvature > bestC) {
      bestC = track.samples[i].curvature;
      best = i;
    }
  }
  return best;
}

function straightSample() {
  let best = 0;
  let bestC = Infinity;
  const start = track.startIndex;
  for (let k = 0; k < 60; k++) {
    const i = (start + 30 + k) % track.count;
    if (track.samples[i].curvature < bestC) {
      bestC = track.samples[i].curvature;
      best = i;
    }
  }
  return best;
}

function applyScene(name) {
  resetRace();
  game.raceTime = 0;
  // Screenshot scenes drive the player's car with the AI so the shot
  // shows the race in motion (no keyboard in a headless capture).
  game.autoDrive = name !== 'podium';
  if (game.autoDrive) playerDriver = makeAiDriver(player, rng);
  if (name === 'grid') {
    game.state = 'racing';
    game.raceTime = 0.4;
  } else if (name === 'corner') {
    const corner = sharpestSample();
    game.state = 'racing';
    game.raceTime = 47.3;
    placeAtLap(player, 2, corner, 400);
    const rivals = cars.filter((c) => !c.isPlayer);
    placeAtLap(rivals[0], 2, (corner - 14 + track.count) % track.count, 390);
    placeAtLap(rivals[1], 2, (corner + 30) % track.count, 410);
    placeAtLap(rivals[2], 2, (corner - 46 + track.count) % track.count, 370);
    player.steer = 0.8;
    for (let k = 0; k < 8; k++) spawnSmoke(player);
  } else if (name === 'battle') {
    const straight = straightSample();
    game.state = 'racing';
    game.raceTime = 118.6;
    const p = pointAtDistance(track, track.samples[straight].s, -18);
    player.x = p.x;
    player.y = p.y;
    player.heading = p.angle;
    player.vx = Math.cos(p.angle) * 600;
    player.vy = Math.sin(p.angle) * 600;
    player.speed = 600;
    player.sampleIndex = straight;
    player.progress =
      player.gridGap + 2 * track.length + ((track.samples[straight].s - track.startS + track.length) % track.length);
    player.crossings = 3;
    player.lapStartTime = game.raceTime - 24;
    player.lapTimes = [46.2, 45.8];
    const rivals = cars.filter((c) => !c.isPlayer);
    placeAtLap(rivals[0], 3, straight, 595);
    rivals[0].x += Math.cos(player.heading - Math.PI / 2) * 40;
    rivals[0].y += Math.sin(player.heading - Math.PI / 2) * 40;
    placeAtLap(rivals[1], 3, (straight + 40) % track.count, 600);
    placeAtLap(rivals[2], 3, (straight - 60 + track.count) % track.count, 580);
  } else if (name === 'podium') {
    game.state = 'finished';
    game.raceTime = 142.8;
    const finish = track.startIndex;
    cars.forEach((car, i) => {
      placeAtLap(car, 3, (finish + 12 + i * 8) % track.count, 0);
      car.finished = true;
      car.finishTime = 142.8 + i * 3.7;
      car.lapTimes = [46.2, 45.8, 44.1 + i * 1.9];
    });
    player.finishTime = 142.8;
    for (let k = 0; k < 40; k++) spawnConfetti();
    finishRace();
    game.state = 'finished';
  }
  hud.menu.classList.add('hidden');
  hud.countdown.classList.add('hidden');
  updateCamera(1);
}

// --- main loop --------------------------------------------------------
let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (input.consumePause() && (game.state === 'racing' || game.state === 'paused')) {
    game.state = game.state === 'racing' ? 'paused' : 'racing';
    hud.message.textContent = game.state === 'paused' ? 'JEDA — tekan P untuk lanjut' : '';
  }
  if (input.consumeMute()) audio.setMuted(!audio.isMuted());
  if (game.state === 'menu' && input.consumeAny()) startCountdown();
  if (game.state === 'countdown') {
    game.countdownT += dt;
    const step = Math.floor(game.countdownT / 0.8) + 1;
    if (step !== game.countdownShown) {
      game.countdownShown = step;
      if (step <= 3) {
        hud.countdown.textContent = String(4 - step);
        hud.countdown.style.color = '#ffb020';
        audio.beep(false);
      } else {
        hud.countdown.textContent = 'GO!';
        hud.countdown.style.color = '#7dff5e';
        startRacing();
      }
    }
  }
  if (game.state === 'racing' || game.state === 'finishing') {
    acc += dt;
    while (acc >= STEP) {
      updateRace(STEP);
      acc -= STEP;
    }
    if (game.state === 'finishing') {
      game.finishedT += dt;
      if (game.finishedT > 1.4) finishRace();
    }
  }
  if (game.state === 'finished') {
    if (Math.random() < 0.3) spawnConfetti();
  }
  updateParticles(dt);
  updateCamera(dt);
  audio.update(player ? player.speed / PHYSICS.maxSpeed : 0, !!player && player.drifting, game.state === 'racing');
  draw();
  updateHud();
  requestAnimationFrame(frame);
}

document.getElementById('start-btn').addEventListener('click', () => {
  audio.unlock();
  startCountdown();
});
document.getElementById('again-btn').addEventListener('click', () => startCountdown());
document.getElementById('mute-btn').addEventListener('click', () => {
  audio.unlock();
  audio.setMuted(!audio.isMuted());
  document.getElementById('mute-btn').textContent = audio.isMuted() ? '🔇 Suara' : '🔊 Suara';
});
document.getElementById('restart-btn').addEventListener('click', () => startCountdown());

resetRace();
updateCamera(1);
if (scene) applyScene(scene);
if (selfTest) {
  // Headless self-test: drive the race 10 simulated seconds and
  // report errors + progress into the DOM for --dump-dom to read.
  try {
    startCountdown();
    game.countdownT = 10;
    startRacing();
    game.autoDrive = true;
    playerDriver = makeAiDriver(player, rng);
    for (let i = 0; i < 600; i++) updateRace(STEP);
    const el = document.createElement('div');
    el.id = 'selftest';
    el.textContent = JSON.stringify({
      errors: game.errors,
      state: game.state,
      raceTime: +game.raceTime.toFixed(2),
      playerProgress: Math.round(player.progress),
      playerLap: lapOf(player),
      playerSpeed: Math.round(player.speed),
      cars: cars.map((c) => ({ id: c.id, progress: Math.round(c.progress), speed: Math.round(c.speed) })),
    });
    document.body.appendChild(el);
  } catch (err) {
    const el = document.createElement('div');
    el.id = 'selftest';
    el.textContent = JSON.stringify({ errors: [...game.errors, String(err)] });
    document.body.appendChild(el);
  }
}
requestAnimationFrame(frame);
