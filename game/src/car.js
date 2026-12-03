// One race car: position, heading, velocity, and the arcade physics that move it.
// The same step runs the player (from keyboard input) and every rival (from the
// AI driver), so the field is genuinely racing the same rules.
import { CAR } from './config.js';

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class RaceCar {
  constructor(driver, x, y, angle) {
    this.driver = driver;
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.steer = 0;
    this.throttle = 0;
    this.braking = false;
    this.drifting = false;
    this.offTrack = false;
    this.lateralSpeed = 0;
    this.skid = 0;
    // Race progress: unwrapped distance along the track, in lap fractions.
    this.progress = 0;
    this.prevS = 0;
    this.lap = 1;
    this.gatesHit = [false, false, false];
    this.finished = false;
    this.finishTime = null;
    this.lapStartTime = 0;
    this.lastLapTime = null;
    this.bestLapTime = null;
    this.nearestIndex = 0;
    this.lateral = 0;
  }

  get speedKmh() {
    return Math.round(Math.abs(this.speed) * 0.36);
  }

  /** Place the car on the grid: `s` lap fraction, `row` back from the line, `lane` across. */
  placeOnGrid(track, s, row, lane) {
    const spot = track.at(s - row * 0.004);
    const nx = -Math.sin(spot.angle);
    const ny = Math.cos(spot.angle);
    this.x = spot.x + nx * lane;
    this.y = spot.y + ny * lane;
    this.angle = spot.angle;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.prevS = spot.index / track.count;
    // Laps count from the first crossing of the line *after* a full loop:
    // the grid sits just behind the line, so progress starts one lap behind
    // and the opening crossing does not count as a lap.
    this.progress = this.prevS - 1;
    this.nearestIndex = spot.index;
  }

  /**
   * One fixed step. `input` is { steer: -1..1, throttle: 0..1, brake: 0..1 }.
   * `surface` says whether the car is on asphalt. Returns nothing; the world
   * reads the car's new state.
   */
  step(dt, input, surface) {
    const onTrack = surface.onTrack;
    this.offTrack = !onTrack;
    const topSpeed = (onTrack ? CAR.topSpeed : CAR.grassTopSpeed) * this.driver.topSpeedFactor;
    const accel = CAR.accel * this.driver.accelFactor * (onTrack ? 1 : CAR.grassAccelFactor);
    const grip = onTrack ? CAR.grip : CAR.grassGrip;

    // Steering: full lock at low speed, progressively less as speed rises, so
    // the car stays controllable down the main straight but still turns in
    // sharply for the hairpin.
    const steerAuthority = 1 / (1 + CAR.steerSpeedFalloff * Math.abs(this.speed));
    const targetSteer = input.steer * CAR.maxSteerRate * steerAuthority;
    this.steer += (targetSteer - this.steer) * Math.min(1, dt * 10);

    // Drifting: hard steering at speed breaks the rear loose — the car yaws
    // further than its velocity turns, and leaves a mark.
    const steerLoad = Math.abs(input.steer) * Math.min(1, Math.abs(this.speed) / 300);
    this.drifting = steerLoad > 0.82 && Math.abs(this.speed) > 180;
    const effectiveGrip = this.drifting ? CAR.driftGrip : grip;
    const yawRate = this.steer * (this.drifting ? CAR.driftSteerBoost : 1);
    this.angle += yawRate * dt * (this.speed >= 0 ? 1 : -1);

    // Forward force along the heading, drag, and a hard cap.
    const forwardX = Math.cos(this.angle);
    const forwardY = Math.sin(this.angle);
    let forwardSpeed = this.vx * forwardX + this.vy * forwardY;
    if (input.throttle > 0) forwardSpeed += accel * input.throttle * dt;
    if (input.brake > 0) {
      if (forwardSpeed > 12) forwardSpeed -= CAR.brake * input.brake * dt;
      else forwardSpeed -= CAR.reverseAccel * input.brake * dt;
    }
    forwardSpeed -= forwardSpeed * CAR.drag * dt;
    forwardSpeed -= Math.sign(forwardSpeed) * Math.min(Math.abs(forwardSpeed), CAR.rollingDrag * dt);
    if (forwardSpeed > topSpeed) forwardSpeed = topSpeed;
    if (forwardSpeed < -140) forwardSpeed = -140;
    this.braking = input.brake > 0 && this.speed > 12;

    // Lateral velocity decays with grip: high grip means the car goes where it
    // points; low grip (drift, grass) means it slides.
    const rightX = -forwardY;
    const rightY = forwardX;
    let lateralSpeed = this.vx * rightX + this.vy * rightY;
    lateralSpeed *= Math.exp(-effectiveGrip * dt);
    this.lateralSpeed = lateralSpeed;
    this.vx = forwardX * forwardSpeed + rightX * lateralSpeed;
    this.vy = forwardY * forwardSpeed + rightY * lateralSpeed;
    this.speed = forwardSpeed;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.skid = this.drifting ? Math.min(1, this.skid + dt * 6) : Math.max(0, this.skid - dt * 4);
  }

  /** Update lap progress from the car's place on the track. Returns 'lap' on a counted lap. */
  updateProgress(track, raceTime) {
    const near = track.nearest(this.x, this.y, this.nearestIndex);
    this.nearestIndex = near.index;
    this.lateral = near.lateral;
    const s = near.s;
    let ds = s - this.prevS;
    if (ds > 0.5) ds -= 1;
    if (ds < -0.5) ds += 1;
    // Only forward motion counts toward a lap; reversing over the line undoes nothing.
    if (ds > 0) this.progress += ds;
    this.prevS = s;
    // Gates: the next gate in order is a point on the track; it only counts
    // when the car actually drives past it. Cutting across the infield skips
    // a gate, so the lap it would have finished never counts.
    const nextGate = this.gatesHit.indexOf(false);
    if (nextGate !== -1) {
      const gp = track.points[track.gateIndices[nextGate]];
      const gdx = this.x - gp[0];
      const gdy = this.y - gp[1];
      if (gdx * gdx + gdy * gdy < 200 * 200) this.gatesHit[nextGate] = true;
    }
    if (this.progress >= this.lap && this.gatesHit.every(Boolean)) {
      const lapTime = raceTime - this.lapStartTime;
      this.lastLapTime = lapTime;
      if (this.bestLapTime === null || lapTime < this.bestLapTime) this.bestLapTime = lapTime;
      this.lap += 1;
      this.lapStartTime = raceTime;
      this.gatesHit = [false, false, false];
      return 'lap';
    }
    return null;
  }
}
