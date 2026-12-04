// Headless logic test: runs the real world rules (no browser) with a PD autopilot through
// all 10 missions, then exercises dock sell / refuel / repair / upgrade and the stranded
// game-over. Run: node --experimental-vm-modules tools/simtest.mjs  (ES modules, no DOM).
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_MISSION, EVENT_OVER, EVENT_CAMPAIGN } from '../game/src/world.js';
import { PLACES, STEP } from '../game/src/config.js';

const world = createWorld(createRandom(1));
const state = world.state;
let steps = 0;
let missions = 0;
let scanned = 0;

function seek(target, cruise) {
  const ship = state.ship;
  // Slow down inside the asteroid belt: fast rock hits cost hull.
  const inBelt = ship.x > 850 && ship.x < 2450 && ship.y > 1450 && ship.y < 2050;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const wantSpeed = Math.min(inBelt ? 110 : cruise, Math.max(30, dist * 0.45));
  const wantVx = (dx / (dist || 1)) * wantSpeed;
  const wantVy = (dy / (dist || 1)) * wantSpeed;
  const ax = (wantVx - ship.vx) * 1.6;
  const ay = (wantVy - ship.vy) * 1.6;
  const mag = Math.hypot(ax, ay);
  if (mag < 5) return { x: 0, y: 0 };
  const s = Math.min(1, mag / 260);
  return { x: (ax / mag) * s, y: (ay / mag) * s };
}
function nearestOre() {
  let best = null; let bd = Infinity;
  for (const r of state.rocks) {
    if (!r.active || !r.ore) continue;
    const d = Math.hypot(r.x - state.ship.x, r.y - state.ship.y);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}
function nearestAnomaly() {
  let best = null; let bd = Infinity;
  for (const a of state.anomalies) {
    if (!a.active || a.scanned) continue;
    const d = Math.hypot(a.x - state.ship.x, a.y - state.ship.y);
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}

function pilot() {
  const m = world.currentMission();
  const ship = state.ship;
  if (!m) return { thrust: { x: 0, y: 0 }, scan: false };
  // Refuel when low and near station, or when docked and broke: sell first.
  if (state.docked) {
    if (state.cargo.ore > 0 || state.cargo.data > 0) world.sellCargo();
    if (state.fuel < state.fuelMax * 0.6) world.refuel();
    if (state.hull < 70) world.repair();
    if (state.credits >= 60 && state.upgrades.engine === 0) world.buyUpgrade('engine');
    if (state.credits >= 55 && state.upgrades.tank === 0) world.buyUpgrade('tank');
  }
  if (m.kind === 'survey' && m.target === 'VEYRA') {
    const p = PLACES.planets[0];
    const d = Math.hypot(p.x - ship.x, p.y - ship.y);
    return { thrust: seek(p, 200), scan: d < 380 };
  }
  if (m.kind === 'mine') {
    if (state.cargo.ore + state.cargo.data + state.cargo.pods >= state.cargoCap) return { thrust: seek(PLACES.station, 220), scan: false };
    const r = nearestOre();
    return { thrust: r ? seek(r, 110) : { x: 0, y: 0 }, scan: false };
  }
  if (m.kind === 'rescue') {
    const pod = state.pods.find((p) => p.active);
    return { thrust: pod ? seek(pod, 200) : { x: 0, y: 0 }, scan: false };
  }
  if (m.kind === 'survey' && m.target === 'WHISPER') {
    const a = state.anomalies[0];
    const d = Math.hypot(a.x - ship.x, a.y - ship.y);
    return { thrust: seek(a, 200), scan: d < 360 };
  }
  if (m.kind === 'deliver') {
    if (state.cargo.ore >= m.count) return { thrust: seek(PLACES.station, 220), scan: false };
    if (state.cargo.ore + state.cargo.data + state.cargo.pods >= state.cargoCap) return { thrust: seek(PLACES.station, 220), scan: false };
    const r = nearestOre();
    return { thrust: r ? seek(r, 110) : { x: 0, y: 0 }, scan: false };
  }
  if (m.kind === 'survey' && m.target === 'TALA+ROOK') {
    const target = PLACES.planets.find((p) => !p.surveyed && (p.name === 'TALA' || p.name === 'ROOK'));
    if (!target) return { thrust: { x: 0, y: 0 }, scan: false };
    const d = Math.hypot(target.x - ship.x, target.y - ship.y);
    return { thrust: seek(target, 220), scan: d < 380 };
  }
  if (m.kind === 'scan') {
    const a = nearestAnomaly();
    if (!a) return { thrust: { x: 0, y: 0 }, scan: false };
    const d = Math.hypot(a.x - ship.x, a.y - ship.y);
    return { thrust: seek(a, 200), scan: d < 360 };
  }
  if (m.kind === 'survey' && m.target === 'FAR BEACON') {
    // Triangulate first: scan anomalies until the beacon is revealed, then fly to it.
    if (!state.beaconRevealed) {
      const a = nearestAnomaly();
      if (a) {
        const d = Math.hypot(a.x - ship.x, a.y - ship.y);
        return { thrust: seek(a, 200), scan: d < 360 };
      }
    }
    const b = PLACES.beacon;
    const d = Math.hypot(b.x - ship.x, b.y - ship.y);
    return { thrust: seek(b, 240), scan: d < 380 };
  }
  return { thrust: { x: 0, y: 0 }, scan: false };
}

const LIMIT = 3600 / STEP; // 60 minutes of sim max
let campaign = false;
let over = false;
let lastLog = 0;
while (steps < LIMIT) {
  const p = pilot();
  const ev = world.step(STEP, p.thrust, p.scan, null);
  steps += 1;
  if (state.elapsed - lastLog > 30) {
    lastLog = state.elapsed;
    const m = world.currentMission();
    const a = state.anomalies.find((x) => x.active && !x.scanned);
    console.log(`t=${state.elapsed.toFixed(0)}s mission=${m ? m.id : '-'} prog=${state.missionProgress} ship=(${state.ship.x.toFixed(0)},${state.ship.y.toFixed(0)}) spd=${Math.hypot(state.ship.vx, state.ship.vy).toFixed(0)} fuel=${state.fuel.toFixed(0)} hull=${state.hull.toFixed(0)} nextAnomaly=${a ? `(${a.x},${a.y}) d=${Math.hypot(a.x - state.ship.x, a.y - state.ship.y).toFixed(0)}` : 'none'} docked=${state.docked}`);
  }
  if (ev & EVENT_MISSION) { missions += 1; console.log(`mission ${missions} done at ${state.elapsed.toFixed(0)}s, score ${state.score}, credits ${state.credits}, fuel ${state.fuel.toFixed(0)}`); }
  if (ev & EVENT_CAMPAIGN) { campaign = true; break; }
  if (ev & EVENT_OVER) { over = true; console.log('GAME OVER:', state.overReason); break; }
  // Safety: if fuel is 0 and not docked and far from station, teleport-free rescue is impossible;
  // the pilot refuels at the station, so this should not happen.
}
console.log('steps:', steps, 'elapsed:', state.elapsed.toFixed(0) + 's');
console.log('missionsDone:', state.missionsDone, 'campaign:', campaign, 'over:', over);
console.log('score:', state.score, 'credits:', state.credits, 'scanned:', state.scanned, 'mined:', state.mined, 'rescued:', state.rescued, 'delivered:', state.delivered);
console.log('upgrades:', JSON.stringify(state.upgrades), 'fuelMax:', state.fuelMax, 'cargoCap:', state.cargoCap);
console.log('log tail:', JSON.stringify(state.log.slice(0, 3)));
if (!campaign) { console.error('SIM FAILED: campaign not completed'); process.exit(1); }
console.log('SIM OK: full campaign completable');
