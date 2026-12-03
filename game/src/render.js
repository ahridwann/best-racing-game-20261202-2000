// Everything the eye sees: the Sunset Circuit painted once onto a world-sized
// canvas (grass, asphalt, kerbs, start line, trees, grandstand), then the cars,
// skid marks and dust drawn live, and the HUD and menu screens on top.
// The camera stays north-up and follows the player, so the track reads from
// a single screenshot; the title screen pulls back to show the whole loop.
import { CAR, DRIVERS, RACE, SEED, VIEW, WORLD } from './config.js';
import { mulberry32 } from './random.js';
import { formatTime, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_RACING, SCREEN_TITLE } from './world.js';

const GRASS = '#4c9a4e';
const GRASS_DARK = '#438a45';
const ASPHALT = '#3b3e46';
const ASPHALT_INNER = '#444752';

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(track) {
    this.track = track;
    this.worldCanvas = this.paintWorld();
  }

  /** The static world: grass, track, kerbs, start line, trees, grandstand. */
  paintWorld() {
    const c = document.createElement('canvas');
    c.width = WORLD.width;
    c.height = WORLD.height;
    const g = c.getContext('2d');
    const rand = mulberry32(SEED + 11);
    const t = this.track;
    const pts = t.points;

    // Grass with mowing stripes and speckles.
    g.fillStyle = GRASS;
    g.fillRect(0, 0, WORLD.width, WORLD.height);
    g.fillStyle = GRASS_DARK;
    for (let x = 0; x < WORLD.width; x += 240) g.fillRect(x, 0, 120, WORLD.height);
    for (let i = 0; i < 2600; i += 1) {
      g.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.045)';
      g.fillRect(rand() * WORLD.width, rand() * WORLD.height, 3, 3);
    }

    const path = () => {
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i][0], pts[i][1]);
      g.closePath();
    };

    // Asphalt ribbon, then a lighter inner ribbon for texture.
    g.lineJoin = 'round';
    g.lineCap = 'round';
    path();
    g.strokeStyle = ASPHALT;
    g.lineWidth = t.halfWidth * 2;
    g.stroke();
    path();
    g.strokeStyle = ASPHALT_INNER;
    g.lineWidth = t.halfWidth * 2 - 18;
    g.stroke();

    // White edge lines.
    for (const side of [-1, 1]) {
      g.beginPath();
      for (let i = 0; i <= pts.length; i += 1) {
        const idx = i % pts.length;
        const p = pts[idx];
        const tan = t.tangents[idx];
        const x = p[0] + -tan[1] * side * (t.halfWidth - 8);
        const y = p[1] + tan[0] * side * (t.halfWidth - 8);
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = 5;
      g.stroke();
    }

    // Red/white kerbs on the corners, both edges.
    for (const side of [-1, 1]) {
      let run = [];
      const flush = (color) => {
        if (run.length < 2) return;
        g.beginPath();
        run.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
        g.strokeStyle = color;
        g.lineWidth = 16;
        g.setLineDash([30, 30]);
        g.stroke();
        g.setLineDash([]);
      };
      for (let i = 0; i <= pts.length; i += 1) {
        const idx = i % pts.length;
        const corner = Math.abs(t.curvature[idx]) > 0.00045;
        const tan = t.tangents[idx];
        const p = pts[idx];
        const x = p[0] + -tan[1] * side * (t.halfWidth - 2);
        const y = p[1] + tan[0] * side * (t.halfWidth - 2);
        if (corner) run.push([x, y]);
        else if (run.length > 0) {
          flush('#d23b2e');
          run = [];
        }
      }
      if (run.length > 0) flush('#d23b2e');
    }

    // Chevrons down the centreline, pointing the way around.
    g.fillStyle = 'rgba(255,255,255,0.28)';
    for (let i = 0; i < pts.length; i += 42) {
      const p = pts[i];
      const tan = t.tangents[i];
      const a = Math.atan2(tan[1], tan[0]);
      g.save();
      g.translate(p[0], p[1]);
      g.rotate(a);
      g.beginPath();
      g.moveTo(16, 0);
      g.lineTo(-10, -13);
      g.lineTo(-10, 13);
      g.closePath();
      g.fill();
      g.restore();
    }

    // Start/finish: a checkered band across the track at sample 0.
    const s0 = t.at(0);
    g.save();
    g.translate(s0.x, s0.y);
    g.rotate(s0.angle);
    const cols = 10;
    const cell = (t.halfWidth * 2) / cols;
    for (let r = 0; r < 2; r += 1) {
      for (let col = 0; col < cols; col += 1) {
        g.fillStyle = (r + col) % 2 === 0 ? '#111111' : '#f5f5f5';
        g.fillRect(-14 + r * 14, -t.halfWidth + col * cell, 14, cell);
      }
    }
    g.restore();

    // The circuit's name painted on the main straight.
    const nameSpot = t.at(0.06);
    g.save();
    g.translate(nameSpot.x, nameSpot.y);
    g.rotate(nameSpot.angle);
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.font = 'bold 64px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('SUNSET CIRCUIT', 0, 0);
    g.restore();

    // Trees and tyre stacks outside the asphalt.
    const farFromTrack = (x, y) => {
      let best = Infinity;
      for (let i = 0; i < pts.length; i += 3) {
        const d2 = (pts[i][0] - x) ** 2 + (pts[i][1] - y) ** 2;
        if (d2 < best) best = d2;
      }
      return Math.sqrt(best) > t.halfWidth + 90;
    };
    for (let i = 0; i < 150; i += 1) {
      const x = 60 + rand() * (WORLD.width - 120);
      const y = 60 + rand() * (WORLD.height - 120);
      if (!farFromTrack(x, y)) continue;
      const r = 18 + rand() * 22;
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.beginPath();
      g.arc(x + 6, y + 8, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = rand() > 0.5 ? '#2e7d32' : '#388e3c';
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#66bb6a';
      g.beginPath();
      g.arc(x - r * 0.25, y - r * 0.25, r * 0.55, 0, Math.PI * 2);
      g.fill();
    }
    // Tyre stacks guard the outside of the sharpest corners.
    for (let i = 0; i < pts.length; i += 1) {
      if (Math.abs(t.curvature[i]) < 0.0009 || i % 14 !== 0) continue;
      const p = pts[i];
      const tan = t.tangents[i];
      const side = t.curvature[i] > 0 ? 1 : -1;
      const x = p[0] + -tan[1] * side * (t.halfWidth + 46);
      const y = p[1] + tan[0] * side * (t.halfWidth + 46);
      for (let k = 0; k < 3; k += 1) {
        g.fillStyle = '#1c1e22';
        g.beginPath();
        g.arc(x + (k - 1) * 30, y, 13, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#f5f5f5';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x + (k - 1) * 30, y, 13, 0, Math.PI * 2);
        g.stroke();
      }
    }

    // Grandstand beside the start line.
    const gs = t.at(0.985);
    g.save();
    g.translate(gs.x, gs.y);
    g.rotate(gs.angle);
    g.fillStyle = '#5d4037';
    g.fillRect(-190, -t.halfWidth - 150, 380, 90);
    g.fillStyle = '#8d6e63';
    g.fillRect(-190, -t.halfWidth - 150, 380, 18);
    for (let r = 0; r < 3; r += 1) {
      for (let col = 0; col < 18; col += 1) {
        g.fillStyle = ['#f5a623', '#19b8c4', '#e14b8a', '#4b7de1', '#f5f5f5'][Math.floor(rand() * 5)];
        g.beginPath();
        g.arc(-175 + col * 20, -t.halfWidth - 118 + r * 24, 6, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
    return c;
  }

  draw(ctx, world, input) {
    const W = VIEW.width;
    const H = VIEW.height;
    const player = world.player;
    input.beginFrame();
    ctx.clearRect(0, 0, W, H);

    if (world.screen === SCREEN_TITLE) {
      this.drawTitleView(ctx, world, input);
      return;
    }

    // Race camera: north-up, centred on the player.
    const zoom = 0.92;
    const camX = W / 2 - player.x * zoom;
    const camY = H / 2 - player.y * zoom;
    ctx.save();
    ctx.setTransform(zoom, 0, 0, zoom, camX, camY);
    ctx.drawImage(this.worldCanvas, 0, 0);
    this.drawSkids(ctx, world);
    this.drawDust(ctx, world);
    for (const car of world.cars) {
      if (car !== player) this.drawCar(ctx, car);
    }
    this.drawCar(ctx, player);
    ctx.restore();

    this.drawHud(ctx, world);
    if (world.screen === SCREEN_COUNTDOWN) this.drawCountdown(ctx, world);
    if (world.screen === SCREEN_PAUSED) this.drawPaused(ctx, world, input);
    if (world.screen === SCREEN_FINISHED) this.drawFinished(ctx, world, input);
    if (world.message && world.raceTime < world.messageUntil && world.screen === SCREEN_RACING) {
      this.centerText(ctx, world.message, W / 2, 118, 'bold 44px Arial, sans-serif', '#ffffff', 'rgba(0,0,0,0.45)');
    }
    if (world.screen === SCREEN_RACING && player.offTrack) {
      this.centerText(ctx, 'OFF TRACK — SLOWING', W / 2, H - 56, 'bold 26px Arial, sans-serif', '#ffd54f', 'rgba(0,0,0,0.45)');
    }
  }

  drawSkids(ctx, world) {
    ctx.strokeStyle = 'rgba(20,20,24,0.5)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const s of world.skids) {
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
    }
    ctx.stroke();
  }

  drawDust(ctx, world) {
    for (const p of world.dust) {
      ctx.fillStyle = `rgba(214, 196, 150, ${Math.max(0, p.life * 0.55)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10 + (0.7 - p.life) * 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawCar(ctx, car) {
    const d = car.driver;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow, offset down-right.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(4, 6, CAR.length * 0.55, CAR.width * 0.62, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    // Wheels.
    ctx.fillStyle = '#14161a';
    for (const [wx, wy] of [[-14, -13], [12, -13], [-14, 13], [12, 13]]) {
      roundedRect(ctx, wx - 5, wy - 3, 11, 6, 2);
      ctx.fill();
    }
    // Body: a long nose, a cabin, a spoiler — a silhouette, not a box.
    const grad = ctx.createLinearGradient(0, -CAR.width / 2, 0, CAR.width / 2);
    grad.addColorStop(0, d.color);
    grad.addColorStop(0.5, d.color);
    grad.addColorStop(1, d.dark);
    ctx.fillStyle = grad;
    roundedRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    roundedRect(ctx, -CAR.length / 2 + 3, -CAR.width / 2 + 2, CAR.length - 6, 5, 3);
    ctx.fill();
    // Windshield + roof.
    ctx.fillStyle = '#1c2733';
    roundedRect(ctx, -4, -9, 13, 18, 4);
    ctx.fill();
    // Spoiler.
    ctx.fillStyle = d.dark;
    roundedRect(ctx, -CAR.length / 2 - 2, -CAR.width / 2 - 2, 6, CAR.width + 4, 3);
    ctx.fill();
    // Number roundel on the nose.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(12, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 10px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(d.number, 12, 0.5);
    // Brake lights.
    if (car.braking) {
      ctx.fillStyle = '#ff2d20';
      ctx.fillRect(-CAR.length / 2 - 1, -9, 3, 6);
      ctx.fillRect(-CAR.length / 2 - 1, 3, 3, 6);
    }
    ctx.restore();
  }

  drawHud(ctx, world) {
    const W = VIEW.width;
    const player = world.player;
    const pos = world.playerPosition();
    const lap = Math.min(player.lap, RACE.laps);
    // Top-left: lap + position.
    this.panel(ctx, 18, 16, 210, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`LAP ${lap}/${RACE.laps}`, 34, 52);
    ctx.fillStyle = pos === 1 ? '#ffd54f' : '#ffffff';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText(`P${pos} / ${world.cars.length}`, 34, 84);
    // Top-centre: race time.
    this.panel(ctx, W / 2 - 110, 16, 220, 56);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(formatTime(world.raceTime), W / 2, 55);
    // Top-right: speed, big enough to read at a glance.
    this.panel(ctx, W - 228, 16, 210, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${player.speedKmh}`, W - 62, 62);
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillStyle = '#cfd8dc';
    ctx.fillText('km/h', W - 34, 62);
    // Speed bar under the number.
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(W - 212, 82, 178, 8);
    ctx.fillStyle = '#f5a623';
    ctx.fillRect(W - 212, 82, 178 * Math.min(1, player.speedKmh / 205), 8);
    // Best lap, under the speed.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`BEST ${formatTime(player.bestLapTime)}`, W - 34, 122);
    this.drawMinimap(ctx, world);
  }

  drawMinimap(ctx, world) {
    const x0 = 18;
    const y0 = VIEW.height - 138;
    const w = 216;
    const h = 122;
    this.panel(ctx, x0, y0, w, h);
    const t = this.track;
    const sx = w / WORLD.width;
    const sy = h / WORLD.height;
    ctx.save();
    ctx.translate(x0, y0);
    ctx.beginPath();
    t.points.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px * sx, py * sy) : ctx.lineTo(px * sx, py * sy)));
    ctx.closePath();
    ctx.strokeStyle = '#e0e0e0';
    ctx.lineWidth = 5;
    ctx.stroke();
    // Start line tick.
    const s0 = t.at(0);
    ctx.fillStyle = '#ffd54f';
    ctx.fillRect(s0.x * sx - 3, s0.y * sy - 3, 6, 6);
    for (const car of world.cars) {
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(car.x * sx, car.y * sy, car === world.player ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawTitleView(ctx, world, input) {
    const W = VIEW.width;
    const H = VIEW.height;
    // The whole loop, fitted, behind a dusk gradient.
    const zoom = Math.min(W / (WORLD.width + 80), H / (WORLD.height + 80));
    const camX = W / 2 - (WORLD.width / 2) * zoom;
    const camY = H / 2 - (WORLD.height / 2) * zoom;
    ctx.save();
    ctx.setTransform(zoom, 0, 0, zoom, camX, camY);
    ctx.drawImage(this.worldCanvas, 0, 0);
    for (const car of world.cars) this.drawCar(ctx, car);
    ctx.restore();
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(20,16,40,0.72)');
    grad.addColorStop(0.55, 'rgba(20,16,40,0.28)');
    grad.addColorStop(1, 'rgba(20,16,40,0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // Title.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd54f';
    ctx.font = 'bold 84px Arial, sans-serif';
    ctx.fillText('AMBERLINE GP', W / 2, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillText('SUNSET CIRCUIT  •  3 LAPS  •  4 CARS', W / 2, 196);
    ctx.font = '20px Arial, sans-serif';
    ctx.fillStyle = '#e0e0e0';
    ctx.fillText('Out-brake the field into the hairpin. Keep it on the asphalt.', W / 2, 232);
    // Start button.
    const bw = 300;
    const bh = 64;
    const bx = W / 2 - bw / 2;
    const by = 300;
    const hover = input.mouse.x >= bx && input.mouse.x <= bx + bw && input.mouse.y >= by && input.mouse.y <= by + bh;
    ctx.fillStyle = hover ? '#ffc233' : '#f5a623';
    roundedRect(ctx, bx, by, bw, bh, 12);
    ctx.fill();
    ctx.fillStyle = '#1a1a1a';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.fillText('START RACE', W / 2, by + 42);
    input.registerButton('start', bx, by, bw, bh);
    // Controls.
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px Arial, sans-serif';
    ctx.fillText('↑ / W accelerate    ↓ / S brake & reverse    ← → / A D steer', W / 2, 430);
    ctx.fillText('P pause    R restart    Enter start    M mute', W / 2, 462);
    ctx.fillStyle = '#b0bec5';
    ctx.font = '17px Arial, sans-serif';
    ctx.fillText('First across the line after 3 laps wins. Checkpoints guard every lap.', W / 2, 512);
    ctx.fillText('An original game — built from scratch for the make.fun racing bounty.', W / 2, 540);
    // Driver list.
    ctx.font = 'bold 18px Arial, sans-serif';
    let lx = W / 2 - 260;
    for (const d of DRIVERS) {
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(lx, 596, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(`#${d.number} ${d.name}`, lx + 16, 603);
      lx += 150;
    }
    ctx.textAlign = 'center';
  }

  drawCountdown(ctx, world) {
    const n = world.countdownNumber;
    this.centerText(ctx, String(n), VIEW.width / 2, VIEW.height / 2 - 20, 'bold 150px Arial, sans-serif', '#ffd54f', 'rgba(0,0,0,0.4)');
    this.centerText(ctx, 'GET READY', VIEW.width / 2, VIEW.height / 2 + 90, 'bold 30px Arial, sans-serif', '#ffffff', null);
  }

  drawPaused(ctx, world, input) {
    ctx.fillStyle = 'rgba(10,10,20,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    this.centerText(ctx, 'PAUSED', VIEW.width / 2, 260, 'bold 64px Arial, sans-serif', '#ffffff', null);
    const bw = 260;
    const bh = 56;
    const bx = VIEW.width / 2 - bw / 2;
    this.button(ctx, input, 'resume', 'RESUME  (P)', bx, 330, bw, bh, true);
    this.button(ctx, input, 'restart', 'RESTART  (R)', bx, 402, bw, bh, false);
  }

  drawFinished(ctx, world, input) {
    const W = VIEW.width;
    const H = VIEW.height;
    ctx.fillStyle = 'rgba(10,10,20,0.55)';
    ctx.fillRect(0, 0, W, H);
    const panelW = 560;
    const panelH = 430;
    const px = W / 2 - panelW / 2;
    const py = H / 2 - panelH / 2 - 10;
    this.panel(ctx, px, py, panelW, panelH, 'rgba(16,18,28,0.92)');
    const pos = world.playerPosition();
    const medal = pos === 1 ? '#ffd54f' : pos === 2 ? '#cfd8dc' : pos === 3 ? '#d08a4e' : '#ffffff';
    ctx.fillStyle = medal;
    ctx.font = 'bold 56px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pos === 1 ? 'YOU WIN!' : `FINISH — P${pos}`, W / 2, py + 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText(`TOTAL  ${formatTime(world.player.finishTime)}    BEST LAP  ${formatTime(world.player.bestLapTime)}`, W / 2, py + 112);
    // Results table.
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.textAlign = 'left';
    let y = py + 158;
    for (const [i, car] of world.positions().entries()) {
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(px + 56, y - 7, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${i + 1}.  #${car.driver.number} ${car.driver.name}`, px + 76, y);
      ctx.textAlign = 'right';
      ctx.fillText(formatTime(car.finishTime), px + panelW - 40, y);
      ctx.textAlign = 'left';
      y += 34;
    }
    this.button(ctx, input, 'restart', 'RACE AGAIN  (R)', W / 2 - 150, py + panelH - 74, 300, 56, true);
  }

  button(ctx, input, id, label, x, y, w, h, primary) {
    const hover = input.mouse.x >= x && input.mouse.x <= x + w && input.mouse.y >= y && input.mouse.y <= y + h;
    ctx.fillStyle = primary ? (hover ? '#ffc233' : '#f5a623') : hover ? '#4a4e57' : '#33363e';
    roundedRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.fillStyle = primary ? '#1a1a1a' : '#ffffff';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + h / 2 + 8);
    input.registerButton(id, x, y, w, h);
  }

  panel(ctx, x, y, w, h, fill = 'rgba(10,12,20,0.62)') {
    ctx.fillStyle = fill;
    roundedRect(ctx, x, y, w, h, 12);
    ctx.fill();
  }

  centerText(ctx, text, x, y, font, color, shadow) {
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (shadow) {
      const w = ctx.measureText(text).width;
      ctx.fillStyle = shadow;
      roundedRect(ctx, x - w / 2 - 18, y - 34, w + 36, 68, 12);
      ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.textBaseline = 'alphabetic';
  }
}
