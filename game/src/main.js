// Amberline GP — boot and frame loop. A fixed 1/60 s step keeps the physics
// identical on any machine; rendering follows the display's own refresh.
// ?shot=title|race|finish stages a deterministic screenshot scene instead of
// the interactive title screen.
import { VIEW } from './config.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_RACING, SCREEN_TITLE, World } from './world.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const world = new World();
const input = new Input(canvas);
const renderer = new Renderer(world.track);
input.onFirstGesture = () => world.sound.unlock();

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
let stagedScreen = null;
if (shot) {
  stagedScreen = stageShot(shot, world).screen;
}

let accumulator = 0;
let last = performance.now();

function setStatus() {
  if (!statusEl) return;
  const p = world.player;
  if (world.screen === SCREEN_TITLE) statusEl.textContent = 'Amberline GP. Press Enter or click Start Race.';
  else if (world.screen === SCREEN_FINISHED) statusEl.textContent = `Finished in position ${world.playerPosition()}. Total time ${p.finishTime ? p.finishTime.toFixed(1) : ''} seconds.`;
  else statusEl.textContent = `Lap ${Math.min(p.lap, 3)} of 3, position ${world.playerPosition()}, ${p.speedKmh} kilometres per hour.`;
}

function handleKeys() {
  const clicked = input.clickedButton();
  if (world.screen === SCREEN_TITLE) {
    if (input.wasPressed('Enter', ' ') || clicked === 'start') world.startCountdown();
  } else if (world.screen === SCREEN_RACING) {
    if (input.wasPressed('p', 'P', 'Escape')) world.togglePause();
    if (input.wasPressed('r', 'R')) world.startCountdown();
    if (input.wasPressed('m', 'M')) world.sound.enabled = !world.sound.enabled;
  } else if (world.screen === SCREEN_PAUSED) {
    if (input.wasPressed('p', 'P', 'Escape') || clicked === 'resume') world.togglePause();
    if (input.wasPressed('r', 'R') || clicked === 'restart') world.startCountdown();
  } else if (world.screen === SCREEN_FINISHED) {
    if (input.wasPressed('r', 'R', 'Enter', ' ') || clicked === 'restart') world.startCountdown();
  }
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  handleKeys();
  if (!stagedScreen) {
    accumulator += dt;
    let guard = 0;
    while (accumulator >= 1 / 60 && guard < 5) {
      world.step(1 / 60, input.drive());
      accumulator -= 1 / 60;
      guard += 1;
    }
    if (guard === 5) accumulator = 0;
  }
  renderer.draw(ctx, world, input);
  setStatus();
  input.endFrame();
  requestAnimationFrame(frame);
}

// Play-test and screenshot hooks: the game's live state, read-only from outside.
window.__amberline = {
  world,
  get screen() {
    return world.screen;
  },
  get lap() {
    return world.player.lap;
  },
  get speedKmh() {
    return world.player.speedKmh;
  },
  get position() {
    return world.playerPosition();
  },
  get raceTime() {
    return world.raceTime;
  },
  get playerProgress() {
    return world.player.progress;
  },
  get finished() {
    return world.screen === SCREEN_FINISHED;
  },
};

requestAnimationFrame(frame);
