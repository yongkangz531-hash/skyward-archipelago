// input.js — keyboard and mouse. Keys are tracked as a set; toggles (gear,
// flaps, camera, pause…) fire once per press through a callback queue.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.toggles = [];
    this.mouse = { x: 0.5, y: 0.5, down: false, steer: false };
    this.clicked = null;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.toggles.push(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) / r.width;
      this.mouse.y = (e.clientY - r.top) / r.height;
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.down = true;
      this.clicked = {
        x: (e.clientX - r.left) * (canvas.width / r.width),
        y: (e.clientY - r.top) * (canvas.height / r.height),
      };
    });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
  }

  has(...names) { return names.some((n) => this.keys.has(n)); }

  // Drain one-shot key presses since the last frame.
  takeToggles() {
    const t = this.toggles;
    this.toggles = [];
    return t;
  }

  takeClick() {
    const c = this.clicked;
    this.clicked = null;
    return c;
  }

  // Flight demands for this frame: pitch/roll/yaw in -1..1, throttle rate.
  flightControls() {
    let pitch = 0, roll = 0, yaw = 0, throttleDelta = 0;
    if (this.has('arrowup')) pitch += 1;          // pull back, nose up
    if (this.has('arrowdown')) pitch -= 1;
    if (this.has('arrowleft', 'a')) roll -= 1;
    if (this.has('arrowright', 'd')) roll += 1;
    if (this.has('q')) yaw -= 1;
    if (this.has('e')) yaw += 1;
    if (this.has('shift', 'w')) throttleDelta += 0.55;
    if (this.has('control', 's')) throttleDelta -= 0.55;
    if (this.mouse.steer && pitch === 0 && roll === 0) {
      roll = clampUnit((this.mouse.x - 0.5) * 2.4);
      pitch = clampUnit((0.5 - this.mouse.y) * 2.0);
    }
    return { pitch, roll, yaw, throttleDelta, brake: this.has('b') };
  }
}

function clampUnit(v) { return Math.max(-1, Math.min(1, v)); }

export const CONTROL_HELP = [
  ['↑ / ↓', 'Pitch (pull / push)'],
  ['← → or A / D', 'Bank and turn'],
  ['Q / E', 'Rudder'],
  ['Shift / Ctrl or W / S', 'Throttle up / down'],
  ['F', 'Flaps (3 stages)'],
  ['G', 'Landing gear'],
  ['B', 'Wheel brakes'],
  ['Space', 'Drop cargo (mission 2)'],
  ['C', 'Chase / cockpit camera'],
  ['T', 'Time of day'],
  ['N', 'Mouse steering on/off'],
  ['M', 'Mute'],
  ['P or Esc', 'Pause'],
  ['R', 'Restart mission'],
];
