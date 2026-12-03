// The race itself: states (title, countdown, racing, paused, finished), the
// four cars, lap and position logic, skid marks and dust, and the clock.
// Physics runs on a fixed 1/60 s step so a staged screenshot replays exactly.
import { CAR, DRIVERS, RACE, SEED } from './config.js';
import { mulberry32, seededShuffle } from './random.js';
import { Track } from './track.js';
import { RaceCar } from './car.js';
import { driveCar, gapToLeader } from './ai.js';
import { SoundEngine } from './audio.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACING = 'racing';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';
export const STEP = 1 / 60;

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds * 1000) % 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export class World {
  constructor() {
    this.track = new Track();
    this.sound = new SoundEngine();
    this.screen = SCREEN_TITLE;
    this.raceTime = 0;
    this.countdown = 0;
    this.countdownStep = -1;
    this.cars = [];
    this.player = null;
    this.skids = [];
    this.dust = [];
    this.message = null;
    this.messageUntil = 0;
    this.reset();
  }

  reset() {
    const rand = mulberry32(SEED);
    // One seeded roll for cosmetic randomness (dust): the race itself is
    // deterministic, and so is everything a screenshot shows.
    this.rand = mulberry32(SEED + 7);
    this.raceTime = 0;
    this.countdown = 0;
    this.countdownStep = -1;
    this.skids = [];
    this.dust = [];
    this.message = null;
    this.cars = [];
    // The grid is shuffled every race, so no two starts are the same order —
    // except the staged screenshots, which always shuffle from the same seed.
    const order = seededShuffle(DRIVERS, rand);
    order.forEach((driver, i) => {
      const car = new RaceCar(driver, 0, 0, 0);
      const row = Math.floor(i / 2);
      const lane = (i % 2 === 0 ? -1 : 1) * 55;
      car.placeOnGrid(this.track, 0.9985 - row * 0.0022, row, lane);
      this.cars.push(car);
    });
    this.player = this.cars.find((c) => c.driver.name === 'YOU');
    this.screen = SCREEN_TITLE;
  }

  startCountdown() {
    this.reset();
    this.screen = SCREEN_COUNTDOWN;
    this.countdown = RACE.countdownStepSeconds * 3;
    this.countdownStep = 3;
    this.sound.unlock();
    this.sound.countdownTick(false);
  }

  startRace() {
    this.screen = SCREEN_RACING;
    this.raceTime = 0;
    for (const car of this.cars) car.lapStartTime = 0;
    this.sound.countdownTick(true);
  }

  togglePause() {
    if (this.screen === SCREEN_RACING) this.screen = SCREEN_PAUSED;
    else if (this.screen === SCREEN_PAUSED) this.screen = SCREEN_RACING;
  }

  positions() {
    return [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  playerPosition() {
    return this.positions().indexOf(this.player) + 1;
  }

  /** One fixed step. `drive` is the player's input; rivals drive themselves. */
  step(dt, drive) {
    if (this.screen === SCREEN_COUNTDOWN) {
      this.countdown -= dt;
      const step = Math.ceil(this.countdown / RACE.countdownStepSeconds);
      if (step !== this.countdownStep && step > 0) {
        this.countdownStep = step;
        this.sound.countdownTick(false);
      }
      if (this.countdown <= 0) this.startRace();
      return;
    }
    if (this.screen !== SCREEN_RACING) return;
    this.raceTime += dt;

    for (const car of this.cars) {
      if (car.finished) continue;
      let input;
      if (car === this.player) {
        input = drive;
      } else {
        // Rubber band: a rival far behind gets a whisper of extra pace, one
        // ahead loses a whisper — the field stays close for a whole race.
        const gap = gapToLeader(this.cars, car);
        const nudge = Math.max(-14, Math.min(26, gap * this.track.length * 0.02));
        input = driveCar(this.track, car, dt, nudge);
      }
      const surface = this.track.nearest(car.x, car.y, car.nearestIndex);
      car.step(dt, input, surface);
      this.recordMarks(car, dt);
      const event = car.updateProgress(this.track, this.raceTime);
      if (event === 'lap' && car === this.player) {
        this.flash(car.lap > RACE.laps ? 'FINISH!' : `LAP ${Math.min(car.lap, RACE.laps)}/${RACE.laps}`);
      }
      if (car.lap > RACE.laps && !car.finished) {
        car.finished = true;
        car.finishTime = this.raceTime;
        if (car === this.player) {
          this.screen = SCREEN_FINISHED;
          this.sound.finishJingle();
        }
      }
    }
    this.collideCars(dt);
    this.sound.update(this.player.speedKmh, this.player.offTrack, this.screen === SCREEN_RACING);
    this.dust = this.dust.filter((p) => p.life > 0);
    for (const p of this.dust) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    if (this.skids.length > 900) this.skids.splice(0, this.skids.length - 900);
  }

  /** Car-to-car contact: a soft push apart, no damage, no stops. */
  collideCars(dt) {
    for (let i = 0; i < this.cars.length; i += 1) {
      for (let j = i + 1; j < this.cars.length; j += 1) {
        const a = this.cars[i];
        const b = this.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = CAR.length * 0.86;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          const swap = 0.5 * (a.speed - b.speed);
          a.speed -= swap * 0.2;
          b.speed += swap * 0.2;
        }
      }
    }
  }

  recordMarks(car, dt) {
    if (car.drifting && Math.abs(car.speed) > 120) {
      const back = 16;
      const bx = car.x - Math.cos(car.angle) * back;
      const by = car.y - Math.sin(car.angle) * back;
      const px = -Math.sin(car.angle);
      const py = Math.cos(car.angle);
      this.skids.push({ x1: bx + px * 9, y1: by + py * 9, x2: bx + px * 9 + car.vx * dt, y2: by + py * 9 + car.vy * dt, life: 1 });
      this.skids.push({ x1: bx - px * 9, y1: by - py * 9, x2: bx - px * 9 + car.vx * dt, y2: by - py * 9 + car.vy * dt, life: 1 });
    }
    for (const s of this.skids) s.life -= dt * 0.12;
    this.skids = this.skids.filter((s) => s.life > 0);
    if (car.offTrack && Math.abs(car.speed) > 90 && this.rand() < 0.5) {
      this.dust.push({
        x: car.x - Math.cos(car.angle) * 18,
        y: car.y - Math.sin(car.angle) * 18,
        vx: -car.vx * 0.1 + (this.rand() - 0.5) * 40,
        vy: -car.vy * 0.1 + (this.rand() - 0.5) * 40,
        life: 0.7,
      });
    }
  }

  flash(text) {
    this.message = text;
    this.messageUntil = this.raceTime + 1.6;
  }

  get countdownNumber() {
    if (this.screen !== SCREEN_COUNTDOWN) return 0;
    return Math.max(1, Math.ceil(this.countdown / RACE.countdownStepSeconds));
  }
}
