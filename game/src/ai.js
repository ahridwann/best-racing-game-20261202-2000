// The rival drivers — and the autopilot that stages the screenshots. Every car
// on the grid is driven by the same idea: aim at a point ahead on the racing
// line, brake early for the bend after it, and keep the field close with a
// gentle rubber band so a race stays a race for all three laps.
import { angleDiff } from './car.js';

/** Racing-line target: a point ahead on the centreline, pulled toward the inside of the next bend. */
function lookaheadPoint(track, car, distancePx) {
  const ahead = car.progress + distancePx / track.length;
  const spot = track.at(ahead);
  const bend = track.maxCurvatureAhead(car.progress, distancePx + 160);
  const curve = track.curvature[spot.index];
  const inside = curve > 0 ? -1 : 1;
  const cut = Math.min(52, Math.abs(bend) * 52000);
  const nx = -Math.sin(spot.angle);
  const ny = Math.cos(spot.angle);
  return { x: spot.x + nx * inside * cut, y: spot.y + ny * inside * cut, angle: spot.angle };
}

/**
 * Drive `car` for one step. Returns the { steer, throttle, brake } the physics
 * step takes. `rubberBand` is a small speed nudge toward the leader's pace:
 * positive when this car is behind, negative when ahead.
 */
export function driveCar(track, car, dt, rubberBand = 0) {
  const speed = Math.abs(car.speed);
  const lookDistance = 150 + speed * 0.62;
  const target = lookaheadPoint(track, car, lookDistance);
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const wantAngle = Math.atan2(dy, dx);
  const error = angleDiff(wantAngle, car.angle);
  const steer = Math.max(-1, Math.min(1, error * 2.4));

  // Brake for the bend ahead: the sharper the bend, the earlier and harder.
  // A corner of radius R can be held at about 1.55 * R px/s with this car's
  // steering, so the target speed is the bend's own limit, not a guess.
  const bendAhead = track.maxCurvatureAhead(car.progress, 260 + speed * 0.55);
  const cornerSpeed = Math.max(165, Math.min(560, 1.55 / Math.max(bendAhead, 0.0001)));
  const targetSpeed = cornerSpeed * car.driver.topSpeedFactor * car.driver.skill + rubberBand;
  let throttle = 0;
  let brake = 0;
  if (speed < targetSpeed) throttle = 1;
  else if (speed > targetSpeed + 26) brake = 0.85;
  else throttle = 0.35;

  // A small seeded wobble keeps the rivals human: none of them drives the
  // perfect line twice, and none of them is a metronome.
  const wobble = Math.sin(car.progress * 47 + car.driver.number.charCodeAt(0)) * 0.05;
  return { steer: Math.max(-1, Math.min(1, steer + wobble)), throttle, brake };
}

/** Rubber band: how far behind the leader this car is, in lap fractions. */
export function gapToLeader(cars, car) {
  let best = -Infinity;
  for (const other of cars) {
    if (other.progress > best) best = other.progress;
  }
  return best - car.progress;
}
