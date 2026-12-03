// Amberline GP — Sunset Circuit: every tunable number of the game in one place.
// Units: pixels, seconds. Speeds are shown to the player as km/h (1 px/s = 0.36 km/h).
export const WORLD = { width: 3600, height: 2400 };
export const VIEW = { width: 1280, height: 720 };
export const RACE = {
  laps: 3,
  cars: 4,
  countdownStepSeconds: 0.8,
  // A lap only counts when every gate was crossed in order first: no lap-count cheat.
  gates: [0.25, 0.5, 0.75],
};
export const TRACK = {
  halfWidth: 130,
  // Control points of the Sunset Circuit centreline, clockwise. The shape is the
  // game's identity: a long main straight, a sweeping right-hander, a tight
  // hairpin on the left, and an S-curve back onto the straight.
  controlPoints: [
    [620, 1900], [1750, 1900], [2850, 1860], [3260, 1520], [3120, 940],
    [3320, 470], [2620, 260], [1720, 300], [1120, 230], [520, 520],
    [360, 1010], [620, 1460], [470, 1720],
  ],
  sampleStepPx: 8,
};
export const CAR = {
  length: 46,
  width: 24,
  // Arcade handling: strong accel, a top speed that rewards the long straight,
  // steering that bites less the faster you go, and a drift window when you
  // throw the car into a corner.
  accel: 640,
  brake: 980,
  reverseAccel: 320,
  drag: 0.32,
  rollingDrag: 26,
  topSpeed: 565,
  maxSteerRate: 2.55,
  steerSpeedFalloff: 0.0016,
  grip: 6.5,
  driftGrip: 2.6,
  driftSteerBoost: 1.35,
  // Grass: heavy drag, weak accel, loose grip — leaving the road costs time.
  // The cap is deliberately low, so cutting across the infield is never
  // faster than holding the racing line through the corner.
  grassTopSpeed: 165,
  grassAccelFactor: 0.35,
  grassGrip: 3.4,
};
// How the four cars look and how fast they are. The player is amber; the rivals
// are close enough that the field stays together for a whole race.
export const DRIVERS = [
  { name: 'YOU', color: '#f5a623', dark: '#b97a08', number: '7', topSpeedFactor: 1.0, accelFactor: 1.0, skill: 1.0 },
  { name: 'MIRA', color: '#19b8c4', dark: '#0d7d87', number: '12', topSpeedFactor: 0.985, accelFactor: 0.99, skill: 0.97 },
  { name: 'KAI', color: '#e14b8a', dark: '#a32a60', number: '23', topSpeedFactor: 0.975, accelFactor: 0.985, skill: 0.95 },
  { name: 'DARIO', color: '#4b7de1', dark: '#2c4f9e', number: '44', topSpeedFactor: 0.965, accelFactor: 0.98, skill: 0.93 },
];
export const SEED = 20261203;
