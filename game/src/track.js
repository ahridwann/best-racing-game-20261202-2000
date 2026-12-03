// Sunset Circuit: the closed-loop track. A Catmull-Rom spline through the control
// points is sampled into a dense centreline; every distance, curvature and
// checkpoint question in the game is answered against those samples.
import { RACE, TRACK } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const pts = TRACK.controlPoints;
  const n = pts.length;
  const raw = [];
  const segments = 24;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < segments; k += 1) raw.push(catmullRom(p0, p1, p2, p3, k / segments));
  }
  // Resample to near-even spacing so "fraction of the lap" means distance, not
  // control-point density: walk the raw polyline by arc length.
  const cum = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  const samples = [];
  let seg = 0;
  for (let d = 0; d < total; d += TRACK.sampleStepPx) {
    while (seg < raw.length - 1 && cum[seg + 1] < d) seg += 1;
    const a = raw[seg];
    const b = raw[(seg + 1) % raw.length];
    const segLen = cum[seg + 1] - cum[seg] || 1;
    const t = (d - cum[seg]) / segLen;
    samples.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  if (samples.length < 64) throw new Error('track centreline too short');
  return samples;
}

export class Track {
  constructor() {
    this.points = buildCentreline();
    this.count = this.points.length;
    this.length = this.count * TRACK.sampleStepPx;
    this.halfWidth = TRACK.halfWidth;
    // Unit tangent and signed curvature at every sample, for the renderer
    // (kerbs, chevrons) and for the AI (braking points).
    this.tangents = [];
    this.curvature = [];
    for (let i = 0; i < this.count; i += 1) {
      const a = this.points[(i - 1 + this.count) % this.count];
      const b = this.points[(i + 1) % this.count];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      this.tangents.push([dx / len, dy / len]);
      const prev = this.tangents[(i - 1 + this.count) % this.count] || [dx / len, dy / len];
      const cross = prev[0] * (dy / len) - prev[1] * (dx / len);
      this.curvature.push(cross / TRACK.sampleStepPx);
    }
    // The start/finish line sits on sample 0; the grid forms just behind it.
    this.startAngle = Math.atan2(this.tangents[0][1], this.tangents[0][0]);
    // Checkpoint gates: fixed points on the track a car must drive past, in
    // order, before the start line counts a lap.
    this.gateIndices = RACE.gates.map((g) => Math.floor(g * this.count));
  }

  /** Centreline point + tangent at lap fraction s in [0, 1). */
  at(s) {
    const wrapped = ((s % 1) + 1) % 1;
    const f = wrapped * this.count;
    const i = Math.floor(f) % this.count;
    const j = (i + 1) % this.count;
    const t = f - Math.floor(f);
    const p = this.points[i];
    const q = this.points[j];
    return {
      x: p[0] + (q[0] - p[0]) * t,
      y: p[1] + (q[1] - p[1]) * t,
      angle: Math.atan2(this.tangents[i][1], this.tangents[i][0]),
      index: i,
    };
  }

  /** Nearest centreline sample to (x, y): index, lap fraction, and signed distance. */
  nearest(x, y, hintIndex = 0) {
    // A local search around the last known sample is exact while a car moves
    // less than half the track per frame — and far cheaper than a full scan.
    const window = 48;
    let best = -1;
    let bestD2 = Infinity;
    for (let k = -window; k <= window; k += 1) {
      const i = (((hintIndex + k) % this.count) + this.count) % this.count;
      const p = this.points[i];
      const d2 = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    // If the hint was stale (a teleport, a reset), fall back to a full scan.
    if (bestD2 > (this.halfWidth + 400) * (this.halfWidth + 400)) {
      for (let i = 0; i < this.count; i += 1) {
        const p = this.points[i];
        const d2 = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
        if (d2 < bestD2) {
          bestD2 = d2;
          best = i;
        }
      }
    }
    const p = this.points[best];
    const t = this.tangents[best];
    // Signed lateral offset: positive is left of the driving direction.
    const lateral = (x - p[0]) * -t[1] + (y - p[1]) * t[0];
    return { index: best, s: best / this.count, distance: Math.sqrt(bestD2), lateral, onTrack: Math.abs(lateral) <= this.halfWidth };
  }

  /** The sharpest bend in the next `aheadPx` of track from lap fraction s. */
  maxCurvatureAhead(s, aheadPx) {
    const steps = Math.ceil(aheadPx / TRACK.sampleStepPx);
    const start = Math.floor((((s % 1) + 1) % 1) * this.count);
    let worst = 0;
    for (let k = 0; k < steps; k += 1) {
      const c = Math.abs(this.curvature[(start + k) % this.count]);
      if (c > worst) worst = c;
    }
    return worst;
  }
}
