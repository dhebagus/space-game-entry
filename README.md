# Kestrel Reach — Space Exploration Game

A complete, original space exploration game for the make.fun competition
`best-space-exploration-game-20261204-1200`. It plays offline in a desktop browser
from static files, with keyboard and mouse, and makes no network request.

## The game

You fly the survey ship **Kestrel** across the **Kestrel Reach**, a named star cluster
with four planets (Veyra, Tala, Rook, Mira), the Havenport station, an asteroid belt,
drifting crew pods, anomalies and the Far Beacon at the map's edge.

- **10 numbered missions** — survey planets, mine Helion ore, rescue crew pods, scan
  anomalies, deliver cargo, reach the Far Beacon — plus free exploration afterwards.
- **Triangulated endgame** — the FAR BEACON is dark and uncharted: every anomaly scan
  logs a compass bearing toward it, and after 3 signals the beacon is charted on the
  map (dashed bearing lines on the minimap converge on it). No waypoint is given.
- **Real economy** — fuel is a decision (thrust burns it, refuel costs credits), ore and
  survey data sell at Havenport, hull repairs cost credits, and four upgrades (engine,
  tank, scanner, cargo) change how the ship flies.
- **Drift physics** — thrust and drag, slow approaches mine ore, fast rock hits cost hull.
- **Always-visible discovery log, live telemetry** (speed, distance, fuel, time),
  minimap, and a failure analysis on the game-over screen.
- **Synthesised WebAudio sound** — no audio files.

## Controls

The title screen teaches the game before you fly (controls, economy, goal), and
mission 1 coaches the first survey step by step. In short:

- **WASD / arrows** thrust · **mouse click** sets a waypoint the ship steers to
- **E** scan · **Q** sell cargo (docked) · **F** refuel · **R** repair · **1–4** buy upgrades
- **P / Esc** pause · **Space** start / continue · **M** mute

## Play it

```
node serve.ts          # serves game/ on http://localhost:8080
```

Or open `game/index.html` through any static server. Screenshots are staged with
`?shot=start|play|cover|end&seed=1` (see `shots.json` and `game/src/shots.js`).

## Layout

- `main.ts` — the hand-in program: copies `game/` + `screenshots/` and writes `dossier.json`
- `game/index.html`, `game/src/` — the game: `config.js` (world, missions, tuning),
  `world.js` (rules, physics, economy), `render.js` (canvas, HUD, minimap, panels),
  `input.js` (keyboard + mouse), `audio.js` (WebAudio synth), `shots.js` (screenshot scenes),
  `main.js` (boot + loop), `random.js` (seeded RNG)
- `vendor/makefun-game.ts` — the kit's vendored library, unchanged
- `screenshots/` — 4 real renders of the game's own code
- `tools/` — Playwright smoke test (`playtest.js`) and a headless full-campaign
  simulation (`simtest.mjs`, completes all 10 missions)

## License

MIT — see `LICENSE`.
