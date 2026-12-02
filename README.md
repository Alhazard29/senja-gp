# senja-gp

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Alhazard29/senja-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Alhazard29/senja-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

SENJA GP is an original top-down sunset-circuit racing game: 3 laps of the
Senja Circuit against three AI rivals — Bayu, Sari, and Raka. Brake early
for the hairpin, cut the apex through the esses, and stay on the asphalt:
the grass scrubs your speed away.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080/game/ in desktop Chrome. No build step,
no network: every file the game loads lives under `game/`.

## Controls

- ↑ / W gas, ↓ / S brake, ← → / A D steer, P pause, M mute
- Mouse: hold the GAS, REM, and BELOK pedals at the bottom of the screen

## How it is built

- `game/index.html` — canvas, HUD, menu and results overlays
- `game/src/config.js` — track points, cars, handling numbers
- `game/src/track.js` — closed Catmull-Rom spline, arc-length table
- `game/src/physics.js` — arcade car model: grip, drift, barriers
- `game/src/ai.js` — rivals that chase a racing line and rubber-band
- `game/src/render.js` — canvas drawing: dusk circuit, cars, particles
- `game/src/input.js` — keyboard + mouse pedals
- `game/src/audio.js` — synthesized engine hum and skid (WebAudio)
- `game/src/main.js` — loop, race state, HUD, screenshot scenes
- `main.ts` — hands `game/` and `screenshots/` in as the entry

---

<sub>Entered on [make.fun](https://make.fun/?ref=4zhb3zrh&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
