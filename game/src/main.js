// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between six screens: title, play, paused, mission complete, campaign complete
// and game over.
//
// ?seed=N fixes the star map. ?shot=start|play|cover|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, UPGRADES } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_CAMPAIGN, EVENT_DOCK, EVENT_HIT, EVENT_LOW_FUEL, EVENT_MISSION, EVENT_OVER,
  EVENT_PICKUP, EVENT_RESCUE, EVENT_SCAN, EVENT_SURVEY, createWorld,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_FUEL, ACTION_MUTE, ACTION_PAUSE, ACTION_REPAIR, ACTION_SCAN,
  ACTION_SELL, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  SCREEN_CAMPAIGN, SCREEN_MISSION, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let waypoint = null;
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  const input = createInput(canvas, (clientX, clientY) => {
    if (screen !== SCREEN_PLAY) return;
    waypoint = renderer.screenToWorld(clientX, clientY, world.state);
  });

  // Screen readers (and anyone watching the page's text) hear the screen changes and each event.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    waypoint = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survey Veyra first: fly close and press E to scan.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Mission failed. ${world.state.overReason} Score ${world.state.score}. Best ${best}.`);
  }

  function finishCampaign() {
    screen = SCREEN_CAMPAIGN;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Campaign complete. The Reach is charted. Score ${world.state.score}.`);
  }

  function playEvents(events) {
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_SURVEY) audio.survey();
    if (events & EVENT_SCAN) audio.scan();
    if (events & EVENT_RESCUE) audio.mission();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_DOCK) audio.dock();
    if (events & EVENT_LOW_FUEL) audio.alarm();
    if (events & EVENT_MISSION) {
      audio.mission();
      announce(`Mission ${world.state.lastMission.id} complete.`);
      screen = SCREEN_MISSION;
    }
    if (events & EVENT_CAMPAIGN) {
      audio.mission();
      finishCampaign();
    } else if (events & EVENT_OVER) {
      audio.alarm();
      endGame();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_CAMPAIGN) startGame();
      else if (screen === SCREEN_MISSION) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_SCAN) {
        const events = world.scan();
        playEvents(events);
        if (events & EVENT_SCAN) announce('Scan pulse.');
      }
      if (actions & ACTION_SELL) world.sellCargo();
      if (actions & ACTION_FUEL) world.refuel();
      if (actions & ACTION_REPAIR) world.repair();
    }
  }

  // Upgrade hotkeys 1-4, only while docked.
  window.addEventListener('keydown', (event) => {
    if (screen !== SCREEN_PLAY || !world.state.docked) return;
    const index = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(event.code);
    if (index >= 0) {
      world.buyUpgrade(UPGRADES[index].id);
      event.preventDefault();
    }
  });

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0 }, false, null);
      return;
    }
    const thrust = input.thrust();
    if (Math.hypot(thrust.x, thrust.y) > 0) waypoint = null;
    const events = world.step(STEP, thrust, false, waypoint);
    if (world.state.ship.thrusting && Math.random() < 0.1) audio.thrust();
    playEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, waypoint);
  }

  // Leaving the tab pauses a running game rather than letting fuel burn unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Kestrel Reach. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
