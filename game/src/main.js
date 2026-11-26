// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between title, brief, play, paused,
// mission debrief, game over and campaign screens.
//
// ?seed=N fixes the island weather. ?shot=start|play|landing|complete (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot. ?probe=1 flies a whole sortie with
// the autopilot and writes the result into the page, for headless checks.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CRASH, EVENT_FUEL, EVENT_LANDED, EVENT_MISSION, EVENT_OVER, EVENT_RING, EVENT_TOUCHDOWN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_BRIEF, SCREEN_CAMPAIGN, SCREEN_MISSION, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { probeSortie, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Seconds the mission debrief stays up before the next brief. */
const MISSION_SCREEN_SECONDS = 4;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const probe = params.get('probe');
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
    renderer.draw(world.state, scene.screen, scene.best, STEP);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runProbe() {
  const result = probeSortie(world, 300);
  const pre = document.createElement('pre');
  pre.id = 'probe-result';
  pre.textContent = JSON.stringify(result);
  document.body.appendChild(pre);
  document.title = `probe ${JSON.stringify(result)}`;
  window.__probeReady = true;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let missionTimer = 0;
  let crashFlash = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each event.
  function announce(message) {
    status.textContent = message;
  }

  function startMission() {
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    const mission = world.state.mission;
    announce(`Mission ${mission.index + 1}: ${mission.mission.name}. ${mission.mission.brief}`);
  }

  function showBrief() {
    screen = SCREEN_BRIEF;
    announce(`Mission ${world.state.mission.index + 1}: ${world.state.mission.mission.name}. Press Enter to fly.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Out of lives. Score ${world.state.score}. Best ${best}.`);
  }

  function endCampaign() {
    screen = SCREEN_CAMPAIGN;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Campaign complete. Final score ${world.state.score}.`);
  }

  function restart() {
    world.reset();
    audio.unlock();
    showBrief();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      restart();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) {
      audio.unlock();
      showBrief();
    } else if (actions & ACTION_CONFIRM && screen === SCREEN_BRIEF) {
      startMission();
    } else if (actions & ACTION_CONFIRM && screen === SCREEN_MISSION) {
      showBrief();
    } else if (actions & ACTION_CONFIRM && (screen === SCREEN_OVER || screen === SCREEN_CAMPAIGN)) {
      restart();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    const state = world.state;
    if (screen === SCREEN_TITLE) {
      world.attract(STEP);
      return;
    }
    const wind = world.windAt(state.totalTime);
    const events = world.step(STEP, input.stick(), wind);
    audio.update(state.plane.throttle, state.plane.speedKts, screen === SCREEN_PLAY && !state.plane.onGround);
    if (events & EVENT_RING) audio.ring(false);
    if (events & EVENT_FUEL) audio.fuel();
    if (events & EVENT_TOUCHDOWN) audio.thud();
    if (events & EVENT_LANDED) audio.fanfare();
    if (events & EVENT_CRASH) {
      audio.crash();
      crashFlash = 0.5;
      announce(state.lives > 0 ? `Crashed. ${state.lives} ${state.lives === 1 ? 'life' : 'lives'} left.` : 'Crashed. Out of lives.');
    }
    if (events & EVENT_MISSION && state.status === 'campaign') {
      audio.fanfare();
      endCampaign();
    } else if (events & EVENT_MISSION) {
      audio.fanfare();
      screen = SCREEN_MISSION;
      missionTimer = MISSION_SCREEN_SECONDS;
      announce(`Mission complete. Score ${state.score}.`);
    } else if (events & EVENT_OVER) {
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_MISSION) {
      missionTimer -= Math.min(0.1, accumulator);
      accumulator = 0;
      if (missionTimer <= 0) showBrief();
    } else if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    if (crashFlash > 0) crashFlash -= 0.016;
    renderer.draw(world.state, screen, best, STEP);
  }

  // Leaving the tab pauses a running game rather than letting the fuel burn unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Arunika Island Ring Run. Press Enter or click to fly.');
  requestAnimationFrame(frame);
}

if (probe) runProbe();
else if (shot) runShot(shot);
else runGame();
