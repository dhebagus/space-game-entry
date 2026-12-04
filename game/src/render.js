// Drawing only: the world's state and the current screen in, pixels out. The camera follows
// the ship across the 3200x2400 map and paints a 1280x720 window, scaled to fit the browser
// window. Flat shapes and canvas text: the HUD, the discovery log, the minimap, and the
// title / pause / mission / game-over panels.

import {
  BELT, FONT, MISSIONS, PALETTE, PLACES, UPGRADES, VIEW, WORLD,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_MISSION = 'mission';
export const SCREEN_CAMPAIGN = 'campaign';

const BAR = { width: 180, height: 12 };
const MINIMAP = { width: 220, height: 165, x: 1036, y: 536 };

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fuelLabel = cachedLabel('FUEL ');
  const hullLabel = cachedLabel('HULL ');
  const creditsLabel = cachedLabel('CR ');
  const cargoLabel = cachedLabel('CARGO ');
  const scoreLabel = cachedLabel('SCORE ');
  const speedLabel = cachedLabel('SPD ');
  const timeLabel = cachedLabel('T+');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function camera(state) {
    const ship = state.ship;
    const cx = Math.max(0, Math.min(WORLD.width - VIEW.width, ship.x - VIEW.width / 2));
    const cy = Math.max(0, Math.min(WORLD.height - VIEW.height, ship.y - VIEW.height / 2));
    return { x: cx, y: cy };
  }

  function drawStars(state, cam) {
    context.fillStyle = PALETTE.space;
    context.fillRect(cam.x, cam.y, VIEW.width, VIEW.height);
    const t = state.elapsed;
    for (const star of state.stars) {
      if (star.x < cam.x - 4 || star.x > cam.x + VIEW.width + 4 || star.y < cam.y - 4 || star.y > cam.y + VIEW.height + 4) continue;
      const alpha = 0.45 + 0.35 * Math.sin(t * 1.5 + star.tw);
      context.globalAlpha = alpha;
      context.fillStyle = PALETTE.star;
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    for (let x = Math.floor(cam.x / 200) * 200; x < cam.x + VIEW.width; x += 200) {
      context.beginPath();
      context.moveTo(x, cam.y);
      context.lineTo(x, cam.y + VIEW.height);
      context.stroke();
    }
    for (let y = Math.floor(cam.y / 200) * 200; y < cam.y + VIEW.height; y += 200) {
      context.beginPath();
      context.moveTo(cam.x, y);
      context.lineTo(cam.x + VIEW.width, y);
      context.stroke();
    }
  }

  function drawPlaceCircle(x, y, radius, color, label, sub, cam) {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = color;
    context.globalAlpha = 0.9;
    context.fill();
    context.globalAlpha = 1;
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.lineWidth = 1.5;
    context.stroke();
    // Labels live in world space: hide them when they would print over the HUD.
    if (cam && y - cam.y - radius - 8 < 100) return;
    text(label, x, y - radius - 8, 15, PALETTE.text, 'center');
    if (sub) text(sub, x, y + radius + 18, 12, PALETTE.muted, 'center');
  }

  function drawWorld(state, cam, waypoint) {
    drawStars(state, cam);
    for (const planet of PLACES.planets) {
      if (planet.ring) {
        context.strokeStyle = PALETTE.planetRing;
        context.lineWidth = 3;
        context.beginPath();
        context.ellipse(planet.x, planet.y, planet.radius + 16, (planet.radius + 16) * 0.32, -0.4, 0, Math.PI * 2);
        context.stroke();
      }
      drawPlaceCircle(planet.x, planet.y, planet.radius, planet.color, planet.name, planet.surveyed ? 'SURVEYED ✓' : 'unsurveyed', cam);
    }
    // The FAR BEACON stays dark and uncharted until triangulated: hidden from the
    // world view (and the minimap) until enough anomaly signals reveal it.
    if (state.beaconRevealed) {
      const beacon = PLACES.beacon;
      context.save();
      context.translate(beacon.x, beacon.y);
      context.rotate(state.elapsed * 0.8);
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 2;
      for (let i = 0; i < 4; i += 1) {
        context.rotate(Math.PI / 2);
        context.beginPath();
        context.moveTo(0, -beacon.radius - 8);
        context.lineTo(0, -beacon.radius - 2);
        context.stroke();
      }
      context.restore();
      drawPlaceCircle(beacon.x, beacon.y, beacon.radius, '#3a2f10', beacon.name, beacon.surveyed ? 'SURVEYED ✓' : 'unsurveyed', cam);
    }
    const station = PLACES.station;
    context.save();
    context.translate(station.x, station.y);
    context.rotate(state.elapsed * 0.2);
    context.strokeStyle = PALETTE.station;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(0, 0, station.radius, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.moveTo(-station.radius - 14, 0);
    context.lineTo(station.radius + 14, 0);
    context.moveTo(0, -station.radius - 14);
    context.lineTo(0, station.radius + 14);
    context.stroke();
    context.restore();
    context.fillStyle = PALETTE.station;
    context.beginPath();
    context.arc(station.x, station.y, 12, 0, Math.PI * 2);
    context.fill();
    if (station.y - cam.y - station.radius - 10 > 100) {
      text(station.name, station.x, station.y - station.radius - 10, 16, PALETTE.station, 'center');
      text('dock · sell · refuel · repair', station.x, station.y + station.radius + 20, 12, PALETTE.muted, 'center');
    }

    for (const rock of state.rocks) {
      if (!rock.active) continue;
      context.save();
      context.translate(rock.x, rock.y);
      context.rotate(rock.angle);
      context.fillStyle = rock.ore ? '#6b5d3f' : PALETTE.rock;
      context.beginPath();
      context.moveTo(-rock.radius, -rock.radius * 0.4);
      context.lineTo(-rock.radius * 0.3, -rock.radius);
      context.lineTo(rock.radius, -rock.radius * 0.5);
      context.lineTo(rock.radius * 0.7, rock.radius * 0.8);
      context.lineTo(-rock.radius * 0.6, rock.radius * 0.9);
      context.closePath();
      context.fill();
      if (rock.ore) {
        context.fillStyle = PALETTE.oreGlow;
        context.beginPath();
        context.arc(rock.radius * 0.2, -rock.radius * 0.2, 4, 0, Math.PI * 2);
        context.arc(-rock.radius * 0.3, rock.radius * 0.3, 3, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    }
    for (const pod of state.pods) {
      if (!pod.active) continue;
      const pulse = 0.6 + 0.4 * Math.sin(state.elapsed * 4);
      context.globalAlpha = pulse;
      context.strokeStyle = PALETTE.pod;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(pod.x, pod.y, pod.radius + 6, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
      context.fillStyle = PALETTE.pod;
      context.fillRect(pod.x - 8, pod.y - 5, 16, 10);
      text('CREW POD', pod.x, pod.y - pod.radius - 10, 12, PALETTE.pod, 'center');
    }
    for (const anomaly of state.anomalies) {
      if (!anomaly.active) continue;
      const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 2.5);
      context.globalAlpha = 0.35 + 0.3 * pulse;
      context.fillStyle = PALETTE.anomaly;
      context.beginPath();
      context.arc(anomaly.x, anomaly.y, anomaly.radius + 10 * pulse, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
      context.fillStyle = PALETTE.anomaly;
      context.beginPath();
      context.arc(anomaly.x, anomaly.y, 6, 0, Math.PI * 2);
      context.fill();
      text(anomaly.x === PLACES.anomaly.x ? 'WHISPER' : 'ANOMALY', anomaly.x, anomaly.y - anomaly.radius - 12, 12, PALETTE.anomaly, 'center');
    }
    for (const cell of state.fuelCells) {
      if (!cell.active) continue;
      context.fillStyle = PALETTE.warn;
      context.fillRect(cell.x - 7, cell.y - 7, 14, 14);
      context.fillStyle = '#111';
      text('F', cell.x, cell.y + 4, 12, '#111', 'center');
      text('FUEL', cell.x, cell.y - cell.radius - 8, 11, PALETTE.warn, 'center');
    }

    // Scan pulse: an expanding ring from the ship.
    if (state.scanPulse > 0) {
      const range = state.scanPulse * 420;
      context.strokeStyle = PALETTE.scan;
      context.globalAlpha = 1 - state.scanPulse;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(state.ship.x, state.ship.y, range, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }

    // Waypoint marker from a mouse click.
    if (waypoint) {
      context.strokeStyle = PALETTE.good;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(waypoint.x, waypoint.y, 10, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(waypoint.x - 16, waypoint.y);
      context.lineTo(waypoint.x + 16, waypoint.y);
      context.moveTo(waypoint.x, waypoint.y - 16);
      context.lineTo(waypoint.x, waypoint.y + 16);
      context.stroke();
    }

    // The survey ship: a dart with a glowing engine flame while thrusting. It blinks while
    // briefly invulnerable after a hull hit.
    const ship = state.ship;
    if (state.invuln > 0 && Math.floor(state.invuln * 10) % 2 === 0) return;
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (ship.thrusting) {
      const flame = 16 + Math.random() * 10;
      context.fillStyle = PALETTE.thrust;
      context.beginPath();
      context.moveTo(-12, -6);
      context.lineTo(-12 - flame, 0);
      context.lineTo(-12, 6);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(18, 0);
    context.lineTo(-12, -11);
    context.lineTo(-6, 0);
    context.lineTo(-12, 11);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.shipTrim;
    context.beginPath();
    context.arc(2, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawBar(x, y, fraction, color) {
    context.fillStyle = '#1a2438';
    context.fillRect(x, y, BAR.width, BAR.height);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(1, fraction)) * BAR.width, BAR.height);
  }

  function drawHud(state, screen, waypoint) {
    const ship = state.ship;
    const speed = Math.round(Math.hypot(ship.vx, ship.vy));
    const mission = MISSIONS[state.missionIndex] ?? null;
    context.fillStyle = 'rgba(13,21,38,0.88)';
    context.fillRect(0, 0, VIEW.width, 64);
    context.strokeStyle = PALETTE.hudLine;
    context.beginPath();
    context.moveTo(0, 64);
    context.lineTo(VIEW.width, 64);
    context.stroke();
    text('KESTREL REACH', 16, 28, 20, PALETTE.gold, 'left');
    text(`MISSION ${mission ? mission.id : '—'}/10`, 16, 50, 14, PALETTE.muted, 'left');
    text(fuelLabel(`${Math.floor(state.fuel)}/${state.fuelMax}`), 250, 28, 16, state.fuel < 25 ? PALETTE.bad : PALETTE.text, 'left');
    drawBar(250, 34, state.fuel / state.fuelMax, state.fuel < 25 ? PALETTE.bad : PALETTE.good);
    text(hullLabel(`${Math.floor(state.hull)}%`), 460, 28, 16, state.hull < 30 ? PALETTE.bad : PALETTE.text, 'left');
    drawBar(460, 34, state.hull / 100, state.hull < 30 ? PALETTE.bad : PALETTE.station);
    text(creditsLabel(state.credits), 680, 28, 16, PALETTE.text, 'left');
    text(cargoLabel(`${state.cargo.ore + state.cargo.data + state.cargo.pods}/${state.cargoCap}  ore ${state.cargo.ore} · data ${state.cargo.data}`), 680, 50, 13, PALETTE.muted, 'left');
    text(scoreLabel(state.score), 1010, 28, 16, PALETTE.text, 'left');
    text(speedLabel(`${speed} u/s`), 1010, 50, 13, PALETTE.muted, 'left');
    text(timeLabel(`${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, '0')}`), 1180, 28, 14, PALETTE.muted, 'right');
    text(`SCAN ${Math.max(0, state.scanCooldown).toFixed(1)}s`, 1180, 50, 13, PALETTE.muted, 'right');

    // Mission strip under the top bar.
    context.fillStyle = 'rgba(13,21,38,0.75)';
    context.fillRect(0, 64, 560, 34);
    if (mission) {
      text(`▸ M${mission.id} ${mission.title}: ${mission.brief}  (${state.missionProgress}/${mission.count})`, 16, 86, 14, PALETTE.text, 'left');
    } else {
      text('▸ All missions done — free exploration. Dock at HAVENPORT to trade.', 16, 86, 14, PALETTE.good, 'left');
    }

    // First-mission coach marks: a new player is told what to do, where, and with which
    // key, until the first survey lands. Only mission 1, only while playing.
    if (screen === SCREEN_PLAY && state.missionIndex === 0) {
      const veyra = PLACES.planets[0];
      const dist = Math.hypot(veyra.x - ship.x, veyra.y - ship.y);
      const hint = dist > 380
        ? 'HINT ▸ Fly to VEYRA — hold WASD to thrust, or click to set a waypoint.'
        : 'HINT ▸ You are in scan range — press E to scan VEYRA.';
      context.fillStyle = 'rgba(46,32,4,0.88)';
      context.fillRect(0, 98, 560, 30);
      text(hint, 16, 118, 14, PALETTE.gold, 'left');
    }

    // Triangulation progress: while the beacon stays hidden, the player is told how
    // many anomaly signals are banked. Only mission 10, only while playing.
    if (screen === SCREEN_PLAY && state.missionIndex === 9 && !state.beaconRevealed) {
      context.fillStyle = 'rgba(46,32,4,0.88)';
      context.fillRect(0, 98, 560, 30);
      text(`SIGNAL ▸ ${state.beaconSignals}/3 anomalies scanned — the FAR BEACON stays hidden until triangulated.`, 16, 118, 14, PALETTE.gold, 'left');
    }

    // Discovery log, bottom-left: always visible.
    const logLines = state.log.slice(0, 6);
    const logHeight = 26 + logLines.length * 19;
    context.fillStyle = 'rgba(13,21,38,0.82)';
    context.fillRect(12, VIEW.height - logHeight - 12, 470, logHeight);
    text('— DISCOVERY LOG —', 24, VIEW.height - logHeight + 8, 12, PALETTE.gold, 'left');
    logLines.forEach((line, index) => {
      text(line, 24, VIEW.height - logHeight + 28 + index * 19, 13, index === 0 ? PALETTE.text : PALETTE.muted, 'left');
    });

    // Dock panel, bottom-centre, while docked.
    if (state.docked && screen === SCREEN_PLAY) {
      context.fillStyle = 'rgba(16,24,39,0.94)';
      context.fillRect(520, VIEW.height - 150, 420, 138);
      context.strokeStyle = PALETTE.station;
      context.strokeRect(520, VIEW.height - 150, 420, 138);
      text('HAVENPORT — DOCKED', 540, VIEW.height - 122, 15, PALETTE.station, 'left');
      text('[Q] Sell cargo   [F] Refuel 1 cr/fuel   [R] Repair 1 cr/%', 540, VIEW.height - 96, 13, PALETTE.text, 'left');
      const bought = UPGRADES.filter((u) => state.upgrades[u.id] > 0).map((u) => u.name).join(', ') || 'none yet';
      text(`Upgrades owned: ${bought}`, 540, VIEW.height - 74, 12, PALETTE.muted, 'left');
      text('Upgrades: [1] Engine 60cr  [2] Tank 55cr  [3] Scanner 50cr  [4] Cargo 45cr', 540, VIEW.height - 52, 12, PALETTE.text, 'left');
      text('Click a planet to set a waypoint · E to scan · P to pause', 540, VIEW.height - 30, 12, PALETTE.muted, 'left');
    }

    // Minimap, bottom-right.
    const scaleX = MINIMAP.width / WORLD.width;
    const scaleY = MINIMAP.height / WORLD.height;
    context.fillStyle = 'rgba(13,21,38,0.88)';
    context.fillRect(MINIMAP.x, MINIMAP.y, MINIMAP.width, MINIMAP.height);
    context.strokeStyle = PALETTE.hudLine;
    context.strokeRect(MINIMAP.x, MINIMAP.y, MINIMAP.width, MINIMAP.height);
    const dot = (x, y, color, size) => {
      context.fillStyle = color;
      context.fillRect(MINIMAP.x + x * scaleX - size / 2, MINIMAP.y + y * scaleY - size / 2, size, size);
    };
    for (const planet of PLACES.planets) dot(planet.x, planet.y, planet.color, 6);
    dot(PLACES.station.x, PLACES.station.y, PALETTE.station, 7);
    if (state.beaconRevealed) {
      dot(PLACES.beacon.x, PLACES.beacon.y, PALETTE.gold, 5);
    } else {
      // Triangulation bearings: every scanned anomaly points a dashed line toward
      // the hidden beacon, so the map itself shows the hunt converging.
      context.strokeStyle = 'rgba(242,201,76,0.6)';
      context.setLineDash([4, 4]);
      context.lineWidth = 1;
      for (const anomaly of state.anomalies) {
        if (!anomaly.scanned) continue;
        const ax = MINIMAP.x + anomaly.x * scaleX;
        const ay = MINIMAP.y + anomaly.y * scaleY;
        const dx = PLACES.beacon.x - anomaly.x;
        const dy = PLACES.beacon.y - anomaly.y;
        const len = Math.hypot(dx, dy) || 1;
        context.beginPath();
        context.moveTo(ax, ay);
        context.lineTo(ax + (dx / len) * 34, ay + (dy / len) * 34);
        context.stroke();
      }
      context.setLineDash([]);
    }
    for (const anomaly of state.anomalies) if (anomaly.active && !anomaly.scanned) dot(anomaly.x, anomaly.y, PALETTE.anomaly, 4);
    for (const pod of state.pods) if (pod.active) dot(pod.x, pod.y, PALETTE.pod, 4);
    for (const rock of state.rocks) if (rock.active && rock.ore) dot(rock.x, rock.y, PALETTE.ore, 2);
    if (waypoint) dot(waypoint.x, waypoint.y, PALETTE.good, 5);
    dot(ship.x, ship.y, PALETTE.ship, 7);
    context.strokeStyle = 'rgba(238,241,245,0.5)';
    context.strokeRect(MINIMAP.x + camera(state).x * scaleX, MINIMAP.y + camera(state).y * scaleY, VIEW.width * scaleX, VIEW.height * scaleY);
    text('KESTREL REACH — MAP', MINIMAP.x + 6, MINIMAP.y - 6, 11, PALETTE.muted, 'left');
  }

  function drawPanel(title, lines, prompt, accent, yOffset) {
    const width = 640;
    const height = 150 + lines.length * 30;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2 + (yOffset ?? 0);
    context.fillStyle = 'rgba(5,7,15,0.55)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent ?? PALETTE.gold;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    text(title, VIEW.width / 2, y + 62, 40, accent ?? PALETTE.gold, 'center');
    lines.forEach((line, index) => {
      text(line, VIEW.width / 2, y + 112 + index * 30, 18, index === 0 ? PALETTE.text : PALETTE.muted, 'center');
    });
    text(prompt, VIEW.width / 2, y + height - 34, 18, PALETTE.gold, 'center');
  }

  /** Paint one frame: the world through the camera, then the HUD or a panel. */
  function draw(state, screen, best, waypoint) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const cam = camera(state);
    context.setTransform(view.scale, 0, 0, view.scale, view.x - cam.x * view.scale, view.y - cam.y * view.scale);
    drawWorld(state, cam, waypoint);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawHud(state, screen, waypoint);
      drawPanel('KESTREL REACH', [
        'HOW TO PLAY — a survey ship, a star cluster, ten missions.',
        'FLY: WASD / arrows thrust · click the map to set a waypoint.',
        'SCAN: press E near a planet or anomaly to survey it.',
        'MINE: drift slowly into glowing rocks to chip off HELION ORE.',
        'DOCK at HAVENPORT: Q sell · F refuel · R repair · 1–4 upgrades.',
        'ECONOMY: fuel costs credits — sell ore & survey data to earn.',
        'GOAL: finish 10 missions — scan 3 anomalies to reveal the Far Beacon.',
        `Best campaign: ${best} pts`,
      ], 'Press Space or click to launch · P pause · M mute', PALETTE.gold);
      return;
    }
    drawHud(state, screen, waypoint);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The Reach waits. Fuel does not burn while paused.'], 'Press P or Space to resume', PALETTE.station);
    } else if (screen === SCREEN_MISSION) {
      const mission = state.lastMission;
      const next = MISSIONS[state.missionIndex] ?? null;
      drawPanel(`MISSION ${mission ? mission.id : ''} COMPLETE`, [
        mission ? `${mission.title} — ${mission.brief}` : '',
        `Reward paid. Missions done: ${state.missionsDone}/10 · Score ${state.score} · Credits ${state.credits}`,
        next ? `Next: M${next.id} ${next.title} — ${next.brief}` : 'That was the last mission.',
        'Ore sells at HAVENPORT · upgrades: engine, tank, scanner, cargo.',
      ], 'Press Space to keep flying', PALETTE.good, 150);
    } else if (screen === SCREEN_CAMPAIGN) {
      drawPanel('THE REACH IS CHARTED', [
        `All 10 missions complete in ${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, '0')}.`,
        `Final score ${state.score} · surveyed ${state.scanned} sites · mined ${state.mined} ore · rescued ${state.rescued} pods.`,
        `Best campaign: ${Math.max(best, state.score)} pts`,
      ], 'Press Space to fly again', PALETTE.gold);
    } else if (screen === SCREEN_OVER) {
      drawPanel('MISSION FAILED', [
        state.overReason,
        `Score ${state.score} · missions done ${state.missionsDone}/10 · surveyed ${state.scanned} sites · mined ${state.mined} ore.`,
        'What went wrong: ' + (state.overReason.includes('STRANDED')
          ? 'fuel ran out far from help — refuel at HAVENPORT, grab fuel cells, fit a bigger tank.'
          : 'the hull gave out on the rocks — approach asteroids slowly to mine, fast to die.'),
        `Best campaign: ${best} pts`,
      ], 'Press Space or click to fly again', PALETTE.bad);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** Convert a browser client point into world coordinates, for mouse waypoints. */
    screenToWorld(clientX, clientY, state) {
      const rect = canvas.getBoundingClientRect();
      const lx = (clientX - rect.left) / (rect.width / VIEW.width);
      const ly = (clientY - rect.top) / (rect.height / VIEW.height);
      const cam = camera(state);
      return { x: cam.x + lx, y: cam.y + ly };
    },
  };
}
