// Hands: what the keys, the mouse and the fingers ask for. Nothing here knows
// about the tower. Keys walk; the mouse looks, held by the page once clicked, or
// by dragging where that is refused; on glass the left thumb walks and the right looks.
const KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const LOOK = 0.0021, DRAG = 0.0045, THUMB = 60; // radians a pixel, and pixels to a full stride

export class Controls {
  // take(): somebody wants to walk
  constructor(canvas, take) {
    this.canvas = canvas;
    this.down = new Set();
    this.run = false;
    this.idle = 0; // seconds since anybody asked for anything
    this.yaw = this.pitch = 0; // asked for since last read
    this.stick = null;
    this.eye = null;
    this.still = () => { this.down.clear(); this.run = false; this.stick = this.eye = null; };
    window.addEventListener('keydown', (e) => {
      this.run = e.shiftKey;
      if (!KEYS[e.code] || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      this.down.add(e.code); this.idle = 0;
      take();
    });
    window.addEventListener('keyup', (e) => { this.run = e.shiftKey; this.down.delete(e.code); if (e.key === 'Meta') this.down.clear(); }); // no keyup comes for keys let go under Cmd
    window.addEventListener('blur', this.still);
    document.addEventListener('visibilitychange', this.still);
    canvas.addEventListener('pointerdown', (e) => {
      this.idle = 0;
      const touch = e.pointerType === 'touch', q = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      if (touch && !this.stick && e.clientX < window.innerWidth * 0.45) this.stick = q;
      else if (!this.eye) this.eye = q;
      if (touch) canvas.setPointerCapture?.(e.pointerId);
      else this.hold();
      take();
    });
    window.addEventListener('pointermove', (e) => {
      if (this.held) { this._look(e.movementX * LOOK, e.movementY * LOOK); return; }
      if (this.stick && this.stick.id === e.pointerId) { this.stick.dx = e.clientX - this.stick.x; this.stick.dy = e.clientY - this.stick.y; this.idle = 0; } else if (this.eye && this.eye.id === e.pointerId) {
        // the world is dragged, so it goes the other way
        this._look(-(e.clientX - this.eye.x) * DRAG, -(e.clientY - this.eye.y) * DRAG);
        this.eye.x = e.clientX; this.eye.y = e.clientY;
      }
    });
    for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, (e) => { if (this.stick?.id === e.pointerId) this.stick = null; if (this.eye?.id === e.pointerId) this.eye = null; });
  }
  get held() { return document.pointerLockElement === this.canvas; }
  hold() {
    if (this.held) return;
    try { this.canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* dragging does as well */ }
  }
  release() { if (this.held) document.exitPointerLock(); }
  _look(x, y) { if (x || y) { this.yaw -= x; this.pitch -= y; this.idle = 0; } }

  // [to the right, ahead], no longer than 1
  walk(dt) {
    let x = 0, y = 0;
    for (const k of this.down) { x += KEYS[k][0]; y += KEYS[k][1]; }
    if (this.stick) { x += this.stick.dx / THUMB; y -= this.stick.dy / THUMB; }
    const l = Math.hypot(x, y);
    if (l < 0.12) { if (!this.eye && !this.stick) this.idle += dt; return [0, 0]; }
    this.idle = 0;
    return [x / Math.max(1, l), y / Math.max(1, l)];
  }
  look() { const q = [this.yaw, this.pitch]; this.yaw = this.pitch = 0; return q; }
}
