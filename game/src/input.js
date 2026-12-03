// Keyboard + mouse. Keys are read as a held set so steering and throttle can
// overlap; mouse clicks are matched against buttons the renderer registers
// each frame, so menus work with a click as well as a key.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: -1, y: -1, clicked: false };
    this.buttons = [];
    this.onFirstGesture = null;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.key)) e.preventDefault();
      if (!e.repeat) {
        this.pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
        if (this.onFirstGesture) this.onFirstGesture();
      }
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('pointerdown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
      this.mouse.clicked = true;
      if (this.onFirstGesture) this.onFirstGesture();
    });
    window.addEventListener('blur', () => this.keys.clear());
  }

  held(...names) {
    return names.some((n) => this.keys.has(n));
  }

  wasPressed(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  /** Driving input for one frame: steer -1..1, throttle 0..1, brake 0..1. */
  drive() {
    const left = this.held('ArrowLeft', 'a') ? 1 : 0;
    const right = this.held('ArrowRight', 'd') ? 1 : 0;
    const up = this.held('ArrowUp', 'w') ? 1 : 0;
    const down = this.held('ArrowDown', 's') ? 1 : 0;
    return {
      steer: right - left,
      throttle: up,
      brake: down,
    };
  }

  registerButton(id, x, y, w, h) {
    this.buttons.push({ id, x, y, w, h });
  }

  /** Called by the renderer at the start of each draw: the buttons of the
   * previous frame stay live until then, so a click is matched against the
   * buttons the player actually saw. */
  beginFrame() {
    this.buttons = [];
  }

  /** Returns the id of a button clicked this frame, or null. */
  clickedButton() {
    if (!this.mouse.clicked) return null;
    this.mouse.clicked = false;
    for (const b of this.buttons) {
      if (this.mouse.x >= b.x && this.mouse.x <= b.x + b.w && this.mouse.y >= b.y && this.mouse.y <= b.y + b.h) return b.id;
    }
    return null;
  }

  endFrame() {
    this.pressed.clear();
  }
}
