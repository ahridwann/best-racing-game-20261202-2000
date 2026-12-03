// The screenshot scenes behind ?shot=title|race|finish. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, the player
// steered by the same AI driver the rivals use — so the frame is what a real
// race looks like, and the same seed always gives the same frame.
import { STEP, SCREEN_FINISHED, SCREEN_RACING, SCREEN_TITLE } from './world.js';
import { driveCar } from './ai.js';

const RACE_SECONDS = 34;
const FINISH_LIMIT_SECONDS = 420;

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * 'title' is the grid before the lights; 'race' is mid-race on lap 1;
 * 'finish' is the results screen after the player completes 3 laps.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'race' && name !== 'finish') {
    return { screen: SCREEN_TITLE };
  }
  world.startCountdown();
  // The countdown runs on the same step as the race.
  for (let i = 0; i < 3 * 0.8 / STEP; i += 1) world.step(STEP, { steer: 0, throttle: 0, brake: 0 });
  const limit = name === 'finish' ? FINISH_LIMIT_SECONDS : RACE_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    if (world.screen === SCREEN_FINISHED) break;
    const input = driveCar(world.track, world.player, STEP, 0);
    world.step(STEP, input);
  }
  return { screen: world.screen === SCREEN_FINISHED ? SCREEN_FINISHED : SCREEN_RACING };
}
