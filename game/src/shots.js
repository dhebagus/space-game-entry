// The screenshot scenes behind ?shot=start|play|cover|end. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot (a PD controller that chases the
// current objective and brakes near it, so it mines slowly and survives), so the frame is what
// a real game looks like and the same seed always gives the same frame.

import { PLACES, STEP } from './config.js';
import {
  EVENT_CAMPAIGN, EVENT_MISSION, EVENT_OVER,
} from './world.js';
import {
  SCREEN_CAMPAIGN, SCREEN_MISSION, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE,
} from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 34;
const COVER_LIMIT_SECONDS = 300;
const END_LIMIT_SECONDS = 600;

/** Thrust toward `target`, braking to a gentle approach speed near it. */
function seekThrust(state, target, cruise) {
  const ship = state.ship;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const wantSpeed = Math.min(cruise, Math.max(30, dist * 0.45));
  const wantVx = (dx / (dist || 1)) * wantSpeed;
  const wantVy = (dy / (dist || 1)) * wantSpeed;
  const ax = (wantVx - ship.vx) * 1.6;
  const ay = (wantVy - ship.vy) * 1.6;
  const mag = Math.hypot(ax, ay);
  if (mag < 5) return { x: 0, y: 0 };
  const scale = Math.min(1, mag / 260);
  return { x: (ax / mag) * scale, y: (ay / mag) * scale };
}

function nearestOreRock(state) {
  let best = null;
  let bestDist = Infinity;
  for (const rock of state.rocks) {
    if (!rock.active || !rock.ore) continue;
    const d = Math.hypot(rock.x - state.ship.x, rock.y - state.ship.y);
    if (d < bestDist) {
      bestDist = d;
      best = rock;
    }
  }
  return best;
}

function nearestAnomaly(state) {
  let best = null;
  let bestDist = Infinity;
  for (const anomaly of state.anomalies) {
    if (!anomaly.active || anomaly.scanned) continue;
    const d = Math.hypot(anomaly.x - state.ship.x, anomaly.y - state.ship.y);
    if (d < bestDist) {
      bestDist = d;
      best = anomaly;
    }
  }
  return best;
}

/** What the autopilot chases for the current mission, and when to scan. */
function playPilot(state, world) {
  const mission = world.currentMission();
  const ship = state.ship;
  if (mission === null) {
    const rock = nearestOreRock(state);
    return { thrust: rock ? seekThrust(state, rock, 120) : { x: 0, y: 0 }, scan: false };
  }
  if (mission.kind === 'survey' && mission.target === 'VEYRA') {
    const planet = PLACES.planets[0];
    const d = Math.hypot(planet.x - ship.x, planet.y - ship.y);
    return { thrust: seekThrust(state, planet, 200), scan: d < 380 };
  }
  if (mission.kind === 'mine') {
    const rock = nearestOreRock(state);
    return { thrust: rock ? seekThrust(state, rock, 110) : { x: 0, y: 0 }, scan: false };
  }
  if (mission.kind === 'survey' && mission.target === 'WHISPER') {
    const anomaly = state.anomalies[0];
    const d = Math.hypot(anomaly.x - ship.x, anomaly.y - ship.y);
    return { thrust: seekThrust(state, anomaly, 200), scan: d < 360 };
  }
  if (mission.kind === 'survey' && mission.target === 'FAR BEACON') {
    // Triangulate first: scan anomalies until the beacon is revealed, then fly to it.
    if (!state.beaconRevealed) {
      const anomaly = nearestAnomaly(state);
      if (anomaly) {
        const d = Math.hypot(anomaly.x - ship.x, anomaly.y - ship.y);
        return { thrust: seekThrust(state, anomaly, 200), scan: d < 360 };
      }
    }
    const beacon = PLACES.beacon;
    const d = Math.hypot(beacon.x - ship.x, beacon.y - ship.y);
    return { thrust: seekThrust(state, beacon, 240), scan: d < 380 };
  }
  const anomaly = nearestAnomaly(state);
  if (anomaly) {
    const d = Math.hypot(anomaly.x - ship.x, anomaly.y - ship.y);
    return { thrust: seekThrust(state, anomaly, 200), scan: d < 360 };
  }
  const rock = nearestOreRock(state);
  return { thrust: rock ? seekThrust(state, rock, 120) : { x: 0, y: 0 }, scan: false };
}

/** Full speed at the nearest rock: a hurried pilot, caught out by the belt. */
function ramPilot(state) {
  const ship = state.ship;
  let best = null;
  let bestDist = Infinity;
  for (const rock of state.rocks) {
    if (!rock.active) continue;
    const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
    if (d < bestDist) {
      bestDist = d;
      best = rock;
    }
  }
  if (!best) return { x: 0, y: 0 };
  const dx = best.x - ship.x;
  const dy = best.y - ship.y;
  const mag = Math.hypot(dx, dy) || 1;
  return { x: dx / mag, y: dy / mag };
}

/**
 * Set `world` to the named scene (start, play, cover or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'cover' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { x: 0, y: 0 }, false, null);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'end') {
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      if (world.step(STEP, ramPilot(state), false, null) & EVENT_OVER) break;
    }
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
  }
  if (name === 'cover') {
    // Play missions 1 and 2 for real: survey VEYRA, mine 3 ore. The mission-complete panel
    // is the cover: map, ship, planets, resource figures, log and mission progress in one frame.
    for (let index = 0; index < COVER_LIMIT_SECONDS / STEP; index += 1) {
      const pilot = playPilot(state, world);
      const events = world.step(STEP, pilot.thrust, pilot.scan, null);
      if (events & EVENT_MISSION) break;
      if (events & EVENT_OVER) break;
    }
    const done = state.lastMission !== null;
    return { screen: done ? SCREEN_MISSION : SCREEN_PLAY, best: state.score };
  }
  for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
    const pilot = playPilot(state, world);
    const events = world.step(STEP, pilot.thrust, pilot.scan, null);
    if (events & (EVENT_OVER | EVENT_CAMPAIGN)) break;
  }
  // Leave a fresh scan pulse ringing so the frame shows the scan answering.
  state.scanPulse = 0.6;
  return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}
