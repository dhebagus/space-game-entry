// The game's rules and state, with no drawing and no browser in it: the ship, its drift
// physics, the star map's places, mining, scanning, rescue, the station economy and the ten
// missions. step() advances one fixed step and returns what happened as bit flags, so the
// caller can react (and play sounds) without the world knowing about screens or sound.

import {
  BEACON_SIGNALS, BELT, ECONOMY, MISSIONS, PLACES, SCAN, SHIP, UPGRADES, WORLD,
} from './config.js';

export const EVENT_PICKUP = 1;
export const EVENT_SURVEY = 2;
export const EVENT_SCAN = 4;
export const EVENT_HIT = 8;
export const EVENT_MISSION = 16;
export const EVENT_OVER = 32;
export const EVENT_DOCK = 64;
export const EVENT_RESCUE = 128;
export const EVENT_LOW_FUEL = 256;
export const EVENT_CAMPAIGN = 512;

const KIND_ROCK = 0;
const KIND_POD = 1;
const KIND_ANOMALY = 2;
const KIND_FUEL = 3;

const LOG_MAX = 7;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createWorld(random) {
  const ship = {
    x: PLACES.station.x, y: PLACES.station.y + 120, vx: 0, vy: 0,
    angle: -Math.PI / 2, thrusting: false,
  };
  const state = {
    ship,
    hull: SHIP.hull,
    fuel: SHIP.fuel,
    fuelMax: SHIP.fuel,
    credits: 0,
    cargo: { ore: 0, data: 0, pods: 0 },
    cargoCap: SHIP.cargoCap,
    upgrades: { engine: 0, tank: 0, scanner: 0, cargo: 0 },
    missionIndex: 0,
    missionProgress: 0,
    missionsDone: 0,
    score: 0,
    elapsed: 0,
    scanned: 0,
    mined: 0,
    rescued: 0,
    delivered: 0,
    log: [],
    scanPulse: 0,
    scanCooldown: 0,
    docked: false,
    over: false,
    overReason: '',
    campaignDone: false,
    lastMission: null,
    lowFuelWarned: false,
    rocks: [],
    pods: [],
    anomalies: [],
    fuelCells: [],
    stars: [],
    beaconSignals: 0,
    beaconRevealed: false,
  };

  function log(message) {
    state.log.unshift(message);
    if (state.log.length > LOG_MAX) state.log.length = LOG_MAX;
  }

  function scanRange() {
    return SCAN.baseRange + SCAN.rangePerLevel * state.upgrades.scanner + 20 * state.upgrades.scanner;
  }

  function thrustPower() {
    return SHIP.thrust * (1 + 0.45 * state.upgrades.engine);
  }

  function maxSpeed() {
    return SHIP.maxSpeed * (1 + 0.2 * state.upgrades.engine);
  }

  function cargoUsed() {
    return state.cargo.ore + state.cargo.data + state.cargo.pods;
  }

  function currentMission() {
    return MISSIONS[state.missionIndex] ?? null;
  }

  function buildField() {
    state.rocks = [];
    for (let i = 0; i < BELT.rocks; i += 1) {
      const hasOre = random() < 0.75;
      state.rocks.push({
        kind: KIND_ROCK,
        x: BELT.x + random() * BELT.width,
        y: BELT.y + random() * BELT.height,
        radius: 12 + random() * 22,
        ore: hasOre,
        active: true,
        spin: (random() - 0.5) * 0.6,
        angle: random() * Math.PI * 2,
      });
    }
    state.pods = [
      { kind: KIND_POD, x: 1150, y: 1720, radius: 16, active: true, rescued: false },
      { kind: KIND_POD, x: 2050, y: 1450, radius: 16, active: true, rescued: false },
      { kind: KIND_POD, x: 2750, y: 1150, radius: 16, active: true, rescued: false },
    ];
    state.anomalies = [
      { kind: KIND_ANOMALY, x: PLACES.anomaly.x, y: PLACES.anomaly.y, radius: PLACES.anomaly.radius, active: true, scanned: false },
      { kind: KIND_ANOMALY, x: 700, y: 900, radius: 26, active: true, scanned: false },
      { kind: KIND_ANOMALY, x: 1500, y: 2100, radius: 26, active: true, scanned: false },
      { kind: KIND_ANOMALY, x: 2900, y: 900, radius: 26, active: true, scanned: false },
      { kind: KIND_ANOMALY, x: 500, y: 1300, radius: 24, active: true, scanned: false },
      { kind: KIND_ANOMALY, x: 1850, y: 350, radius: 26, active: true, scanned: false },
    ];
    state.fuelCells = [
      { kind: KIND_FUEL, x: 1000, y: 1150, radius: 14, active: true },
      { kind: KIND_FUEL, x: 2200, y: 1800, radius: 14, active: true },
      { kind: KIND_FUEL, x: 2600, y: 400, radius: 14, active: true },
    ];
    state.stars = [];
    for (let i = 0; i < 260; i += 1) {
      state.stars.push({ x: random() * WORLD.width, y: random() * WORLD.height, size: 0.6 + random() * 1.6, tw: random() * Math.PI * 2 });
    }
  }

  function reset() {
    ship.x = PLACES.station.x;
    ship.y = PLACES.station.y + 120;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.thrusting = false;
    state.hull = SHIP.hull;
    state.fuel = SHIP.fuel;
    state.fuelMax = SHIP.fuel;
    state.credits = 0;
    state.cargo = { ore: 0, data: 0, pods: 0 };
    state.cargoCap = SHIP.cargoCap;
    state.upgrades = { engine: 0, tank: 0, scanner: 0, cargo: 0 };
    state.missionIndex = 0;
    state.missionProgress = 0;
    state.missionsDone = 0;
    state.score = 0;
    state.elapsed = 0;
    state.scanned = 0;
    state.mined = 0;
    state.rescued = 0;
    state.delivered = 0;
    state.log = [];
    state.scanPulse = 0;
    state.scanCooldown = 0;
    state.invuln = 0;
    state.rockTimer = 0;
    state.docked = false;
    state.over = false;
    state.overReason = '';
    state.campaignDone = false;
    state.lastMission = null;
    state.lowFuelWarned = false;
    state.beaconSignals = 0;
    state.beaconRevealed = false;
    for (const planet of PLACES.planets) planet.surveyed = false;
    PLACES.beacon.surveyed = false;
    buildField();
    log('KESTREL REACH survey open. HAVENPORT behind you.');
    log('Mission 1: survey planet VEYRA — fly close, press E.');
  }

  /** The mission's progress counter, and the reward when it completes. */
  function advanceMission(amount, what) {
    const mission = currentMission();
    if (mission === null) return 0;
    state.missionProgress += amount;
    let events = 0;
    if (state.missionProgress >= mission.count) {
      const reward = ECONOMY.missionReward[mission.id] ?? 40;
      state.credits += reward;
      state.score += 100 + reward;
      state.missionsDone += 1;
      state.lastMission = mission;
      state.missionProgress = 0;
      state.missionIndex += 1;
      log(`MISSION ${mission.id} COMPLETE — ${mission.title} (+${reward} cr)`);
      const next = currentMission();
      if (next) log(`Mission ${next.id}: ${next.brief}`);
      events |= EVENT_MISSION;
      if (state.missionIndex >= MISSIONS.length) {
        state.campaignDone = true;
        state.score += 500;
        log('CAMPAIGN COMPLETE — the Reach is charted!');
        events |= EVENT_CAMPAIGN;
      }
    } else {
      log(`${what} ${state.missionProgress}/${mission.count} for Mission ${mission.id}.`);
    }
    return events;
  }

  function missionCounts(kind, target) {
    const mission = currentMission();
    if (mission === null) return false;
    if (mission.kind !== kind) return false;
    if (kind === 'survey' && mission.target === 'TALA+ROOK') return target === 'TALA' || target === 'ROOK';
    if (kind === 'survey') return mission.target === target;
    return mission.target === target;
  }

  function endGame(reason) {
    state.over = true;
    state.overReason = reason;
    log(reason);
    return EVENT_OVER;
  }

  /** One of eight compass points from `from` toward `to` (map y grows downward). */
  function compassBearing(fromX, fromY, toX, toY) {
    const points = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
    const angle = Math.atan2(toY - fromY, toX - fromX);
    const index = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
    return points[index];
  }

  /**
   * Triangulation: every anomaly scan logs one bearing toward the hidden FAR BEACON.
   * At BEACON_SIGNALS bearings the beacon is charted on the map and can be scanned.
   */
  function registerBeaconSignal(anomaly) {
    if (state.beaconRevealed) return;
    state.beaconSignals += 1;
    const bearing = compassBearing(anomaly.x, anomaly.y, PLACES.beacon.x, PLACES.beacon.y);
    log(`Signal ${state.beaconSignals}/${BEACON_SIGNALS} — the FAR BEACON lies ${bearing} of this anomaly.`);
    if (state.beaconSignals >= BEACON_SIGNALS) {
      state.beaconRevealed = true;
      state.score += 30;
      log('TRIANGULATED — the FAR BEACON is charted. Follow the gold marker.');
    }
  }

  /** A scan pulse: reveals and counts what is inside range right now. */
  function scan() {
    if (state.scanCooldown > 0 || state.fuel < SCAN.fuelCost) return 0;
    state.fuel -= SCAN.fuelCost;
    state.scanCooldown = SCAN.cooldown;
    state.scanPulse = 1;
    const range = scanRange();
    let found = 0;
    let events = EVENT_SCAN;
    for (const planet of PLACES.planets) {
      if (!planet.surveyed && distance(ship.x, ship.y, planet.x, planet.y) < range + planet.radius) {
        planet.surveyed = true;
        state.scanned += 1;
        found += 1;
        log(`Surveyed planet ${planet.name} — charted (+15 cr data).`);
        state.credits += 15;
        state.score += 25;
        events |= EVENT_SURVEY;
        if (missionCounts('survey', planet.name)) events |= advanceMission(1, `Surveyed ${planet.name}`);
      }
    }
    const beacon = PLACES.beacon;
    if (!beacon.surveyed && distance(ship.x, ship.y, beacon.x, beacon.y) < range + beacon.radius) {
      if (!state.beaconRevealed) {
        log('Something hums in the dark here — scan anomalies to triangulate the FAR BEACON first.');
      } else {
        beacon.surveyed = true;
        state.scanned += 1;
        found += 1;
        log('Surveyed the FAR BEACON — the edge of the Reach.');
        state.score += 50;
        events |= EVENT_SURVEY;
        if (missionCounts('survey', 'FAR BEACON')) events |= advanceMission(1, 'Surveyed FAR BEACON');
      }
    }
    for (const anomaly of state.anomalies) {
      if (anomaly.active && !anomaly.scanned && distance(ship.x, ship.y, anomaly.x, anomaly.y) < range + anomaly.radius) {
        anomaly.scanned = true;
        state.scanned += 1;
        found += 1;
        if (cargoUsed() < state.cargoCap) {
          state.cargo.data += 1;
          log(`Anomaly scanned — strange signal logged as DATA (${state.cargo.data} in hold).`);
        } else {
          log('Anomaly scanned — hold is FULL, data lost.');
        }
        state.score += 20;
        events |= EVENT_SURVEY;
        if (missionCounts('survey', 'WHISPER') && anomaly.x === PLACES.anomaly.x) events |= advanceMission(1, 'Scanned WHISPER');
        if (missionCounts('scan', 'ANOMALY')) events |= advanceMission(1, 'Anomaly scanned');
        registerBeaconSignal(anomaly);
      }
    }
    if (found === 0) log('Scan pulse — nothing new in range.');
    else if (found > 1) log(`Scan pulse found ${found} new sites.`);
    return events;
  }

  function mineRock(rock) {
    if (!rock.active) return 0;
    rock.active = false;
    state.mined += 1;
    let events = EVENT_PICKUP;
    if (rock.ore) {
      if (cargoUsed() < state.cargoCap) {
        state.cargo.ore += 1;
        state.score += 10;
        log(`Mined HELION ORE (${state.cargo.ore} in hold).`);
        if (missionCounts('mine', 'HELION ORE')) events |= advanceMission(1, 'Ore mined');
      } else {
        log('Rock mined — hold is FULL, ore lost.');
      }
    } else {
      log('Rock mined — barren stone, no ore.');
    }
    return events;
  }

  function rescuePod(pod) {
    if (!pod.active || pod.rescued) return 0;
    pod.rescued = true;
    pod.active = false;
    state.rescued += 1;
    state.credits += ECONOMY.podReward;
    state.score += 40;
    let events = EVENT_RESCUE;
    log(`Crew pod recovered — ${ECONOMY.podReward} cr salvage reward.`);
    if (missionCounts('rescue', 'CREW POD')) events |= advanceMission(1, 'Pod rescued');
    return events;
  }

  function dockActions() {
    const station = PLACES.station;
    const near = distance(ship.x, ship.y, station.x, station.y) < station.radius + 30;
    if (near && !state.docked) {
      state.docked = true;
      ship.vx = 0;
      ship.vy = 0;
      log('Docked at HAVENPORT. Sell cargo, refuel, repair, upgrade.');
      return EVENT_DOCK;
    }
    if (!near) state.docked = false;
    return 0;
  }

  /** Sell everything in the hold; delivers count toward a deliver mission. */
  function sellCargo() {
    if (!state.docked) return 0;
    const oreValue = state.cargo.ore * ECONOMY.orePrice;
    const dataValue = state.cargo.data * ECONOMY.dataPrice;
    const total = oreValue + dataValue;
    let events = 0;
    if (state.cargo.ore > 0 && missionCounts('deliver', 'HELION ORE')) {
      events |= advanceMission(state.cargo.ore, 'Ore delivered');
      state.delivered += state.cargo.ore;
    }
    if (total === 0) {
      log('Hold is empty — nothing to sell.');
      return events;
    }
    state.credits += total;
    state.score += total;
    log(`Sold cargo at HAVENPORT: ${state.cargo.ore} ore + ${state.cargo.data} data = +${total} cr.`);
    state.cargo.ore = 0;
    state.cargo.data = 0;
    return events;
  }

  function refuel() {
    if (!state.docked) return false;
    const missing = state.fuelMax - state.fuel;
    if (missing <= 0.5) {
      log('Tanks already full.');
      return false;
    }
    const affordable = Math.min(missing, state.credits / ECONOMY.fuelPrice);
    if (affordable <= 0) {
      log('Not enough credits to refuel.');
      return false;
    }
    state.fuel += affordable;
    state.credits -= Math.ceil(affordable * ECONOMY.fuelPrice);
    log(`Refuelled ${Math.floor(affordable)} fuel for ${Math.ceil(affordable * ECONOMY.fuelPrice)} cr.`);
    state.lowFuelWarned = false;
    return true;
  }

  function repair() {
    if (!state.docked) return false;
    const missing = SHIP.hull - state.hull;
    if (missing <= 0) {
      log('Hull already at 100%.');
      return false;
    }
    const affordable = Math.min(missing, state.credits / ECONOMY.repairPrice);
    if (affordable <= 0) {
      log('Not enough credits to repair.');
      return false;
    }
    state.hull += affordable;
    state.credits -= Math.ceil(affordable * ECONOMY.repairPrice);
    log(`Hull patched +${Math.floor(affordable)}% for ${Math.ceil(affordable * ECONOMY.repairPrice)} cr.`);
    return true;
  }

  function buyUpgrade(id) {
    if (!state.docked) return false;
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    if (state.upgrades[id] >= def.level) {
      log(`${def.name} already installed.`);
      return false;
    }
    if (state.credits < def.cost) {
      log(`Need ${def.cost} cr for ${def.name} — you have ${state.credits}.`);
      return false;
    }
    state.credits -= def.cost;
    state.upgrades[id] += 1;
    if (id === 'tank') state.fuelMax += 60;
    if (id === 'cargo') state.cargoCap += 6;
    log(`Installed ${def.name} (${def.desc}).`);
    state.score += 15;
    return true;
  }

  /**
   * One fixed step. `thrust` is {x, y} in -1..1 (WASD/arrows or autopilot), `wantScan` fires
   * a scan pulse, `waypoint` is a mouse-set target the ship steers toward on its own.
   */
  function step(dt, thrust, wantScan, waypoint) {
    if (state.over) return 0;
    let events = 0;
    state.elapsed += dt;
    if (state.scanCooldown > 0) state.scanCooldown -= dt;
    if (state.invuln > 0) state.invuln -= dt;
    if (state.scanPulse > 0) state.scanPulse = Math.max(0, state.scanPulse - dt * 1.4);

    // The belt drifts new rock in, so the Reach never runs dry of ore.
    state.rockTimer -= dt;
    if (state.rockTimer <= 0) {
      state.rockTimer = 45;
      const active = state.rocks.filter((r) => r.active).length;
      if (active < 22) {
        const rock = state.rocks.find((r) => !r.active);
        if (rock) {
          rock.active = true;
          rock.ore = random() < 0.75;
          rock.x = BELT.x + random() * BELT.width;
          rock.y = BELT.y + random() * BELT.height;
          rock.radius = 12 + random() * 22;
          rock.angle = random() * Math.PI * 2;
        }
      }
    }

    let tx = thrust.x;
    let ty = thrust.y;
    if (waypoint) {
      const dx = waypoint.x - ship.x;
      const dy = waypoint.y - ship.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 24) {
        tx = clamp(dx / 120, -1, 1);
        ty = clamp(dy / 120, -1, 1);
      } else {
        tx = 0;
        ty = 0;
      }
    }
    const mag = Math.hypot(tx, ty);
    ship.thrusting = mag > 0.05 && state.fuel > 0;
    if (ship.thrusting) {
      const nx = tx / (mag || 1);
      const ny = ty / (mag || 1);
      ship.vx += nx * thrustPower() * dt;
      ship.vy += ny * thrustPower() * dt;
      ship.angle = Math.atan2(ny, nx);
      state.fuel = Math.max(0, state.fuel - SHIP.fuelPerSecond * dt);
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > maxSpeed()) {
        ship.vx = (ship.vx / speed) * maxSpeed();
        ship.vy = (ship.vy / speed) * maxSpeed();
      }
    }
    ship.vx *= (1 - SHIP.drag * dt);
    ship.vy *= (1 - SHIP.drag * dt);
    ship.x = clamp(ship.x + ship.vx * dt, 20, WORLD.width - 20);
    ship.y = clamp(ship.y + ship.vy * dt, 20, WORLD.height - 20);

    if (state.fuel <= 0 && !state.lowFuelWarned) {
      state.lowFuelWarned = true;
      log('FUEL EMPTY — drifting. Reach a fuel cell or HAVENPORT.');
      events |= EVENT_LOW_FUEL;
    }

    if (wantScan) events |= scan();

    for (const rock of state.rocks) {
      if (!rock.active) continue;
      rock.angle += rock.spin * dt;
      const d = distance(ship.x, ship.y, rock.x, rock.y);
      if (d < rock.radius + SHIP.radius) {
        const speed = Math.hypot(ship.vx, ship.vy);
        if (speed > 60 && state.invuln <= 0) {
          const damage = Math.min(34, 8 + speed * 0.08);
          state.hull -= damage;
          state.invuln = 1.2;
          ship.vx *= -0.4;
          ship.vy *= -0.4;
          log(`Hull hit on a rock — -${Math.round(damage)}% hull.`);
          events |= EVENT_HIT;
          if (state.hull <= 0) {
            state.hull = 0;
            return events | endGame('SHIP DESTROYED — hull torn open on the rocks. The Reach keeps your wreck.');
          }
        } else if (speed <= 60) {
          events |= mineRock(rock);
        }
      }
    }
    for (const pod of state.pods) {
      if (pod.active && distance(ship.x, ship.y, pod.x, pod.y) < pod.radius + SHIP.radius + 6) {
        events |= rescuePod(pod);
      }
    }
    for (const cell of state.fuelCells) {
      if (cell.active && distance(ship.x, ship.y, cell.x, cell.y) < cell.radius + SHIP.radius + 6) {
        cell.active = false;
        state.fuel = Math.min(state.fuelMax, state.fuel + 35);
        state.score += 5;
        log('Fuel cell collected — +35 fuel.');
        events |= EVENT_PICKUP;
      }
    }
    events |= dockActions();

    // Stranded: no fuel, barely moving, far from help.
    const speed = Math.hypot(ship.vx, ship.vy);
    const nearStation = distance(ship.x, ship.y, PLACES.station.x, PLACES.station.y) < PLACES.station.radius + 60;
    const nearCell = state.fuelCells.some((c) => c.active && distance(ship.x, ship.y, c.x, c.y) < 200);
    if (state.fuel <= 0 && speed < 12 && !nearStation && !nearCell) {
      return events | endGame('STRANDED — fuel gone, drifting cold. Plan the route before you burn it.');
    }
    return events;
  }

  reset();
  return {
    state, reset, step, scan, sellCargo, refuel, repair, buyUpgrade,
    currentMission, cargoUsed, scanRange, thrustPower, maxSpeed,
  };
}
