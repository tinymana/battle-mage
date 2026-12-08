/**
 * Unified input: keyboard + mouse, arrow-key Robotron firing, gamepad twin-stick,
 * and the touch twin-stick overlay. Produces one InputFrame per simulation tick.
 */

export type ButtonName = 'dash' | 'secondary' | 'q' | 'e' | 'ult' | 'unleash' | 'pause';

export interface InputFrame {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  hasAim: boolean;
  firing: boolean;
  secondaryHeld: boolean;
  pressed: Set<ButtonName>;
  source: 'keyboard' | 'gamepad' | 'touch';
}

const DEADZONE = 0.18;
const PAD_KEY = 'battle-mage.pads';
const PAD_BTN_KEY = 'battle-mage.padButtons';

/** Controller buttons the game uses, by their Xbox names. */
export type PadButton = 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'lt' | 'rt' | 'start';
export const PAD_BUTTONS: PadButton[] = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'start'];
/** Standard (W3C) button indices. */
export const STANDARD_BUTTONS: Record<PadButton, number> = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, start: 9 };

function loadPadButtons(): Record<string, Partial<Record<PadButton, number>>> {
  try {
    return JSON.parse(localStorage.getItem(PAD_BTN_KEY) || '{}');
  } catch {
    return {};
  }
}

/** A player-made right-stick setup: axis indices and whether each is reversed. */
export interface PadMap {
  rx: number;
  ry: number;
  ix: boolean;
  iy: boolean;
}

interface AxisSeen {
  /** Value when first seen: sticks rest near 0 at connect time, released triggers at -1. */
  first: number;
  lo: boolean;
  hi: boolean;
  /** Consecutive frames near 0 / pinned at -1. */
  zeroRun: number;
  lowRun: number;
  /** Confirmed: went both ways, then settled back at 0 for a while. */
  stick: boolean;
  /** Confirmed: rests at -1, or reads outside -1..1 (a hat switch). */
  trigger: boolean;
}

function loadPadMaps(): Record<string, PadMap> {
  try {
    const d = JSON.parse(localStorage.getItem(PAD_KEY) || '{}');
    return d && typeof d === 'object' ? d : {};
  } catch {
    return {};
  }
}
const FIRE_THRESHOLD = 0.32;

export class InputManager {
  private keys = new Set<string>();
  private pending = new Set<ButtonName>();
  private mouse = { x: 0, y: 0, left: false, right: false, active: false };
  private touchMove = { x: 0, y: 0 };
  private touchAim = { x: 0, y: 0, active: false };
  private touchSecondary = false;
  private padPrev: boolean[] = [];

  /** Right-stick axes the player set up for a controller (by controller id), from CONTROLLER SETUP. */
  private padMaps: Record<string, PadMap> = loadPadMaps();
  /** What each axis has done so far, per controller: the live way to tell sticks from triggers. */
  private padSeen = new Map<string, AxisSeen[]>();
  /** Button layouts the player taught in CONTROLLER SETUP (by controller id). */
  private padButtons = loadPadButtons();

  /** Index of a named button on this controller: the player's setup, else the standard layout. */
  buttonIndex(pad: Gamepad, b: PadButton): number {
    return this.padButtons[pad.id]?.[b] ?? STANDARD_BUTTONS[b];
  }

  setPadButtons(id: string, map: Partial<Record<PadButton, number>> | null) {
    if (map) this.padButtons[id] = map;
    else delete this.padButtons[id];
    try {
      localStorage.setItem(PAD_BTN_KEY, JSON.stringify(this.padButtons));
    } catch {
      /* storage blocked */
    }
  }

  padButtonsFor(id: string): Partial<Record<PadButton, number>> | undefined {
    return this.padButtons[id];
  }

  /**
   * Which axes are the right stick? The W3C "standard" mapping says 2/3 and that's reliable. Other pads
   * vary: PlayStation / DirectInput pads use 2/5 (3 and 4 are the triggers), XInput pads in Firefox use
   * 3/4, generic pads 2/3. Worse, triggers often read 0 until first pulled, so they look like a resting
   * stick. Order of trust: the player's own setup, the standard mapping, axes seen moving like a stick
   * (both ways around a resting 0), then a guess from the usual layouts.
   */
  rightStickAxes(pad: Gamepad): [number, number] {
    const map = this.padMaps[pad.id];
    if (map) return [map.rx, map.ry];
    if (pad.mapping === 'standard' || pad.axes.length <= 4) return [2, 3];
    const seen = this.seenFor(pad);
    const sticks: number[] = [];
    for (let i = 2; i < pad.axes.length; i++) if (seen[i]?.stick) sticks.push(i);
    if (sticks.length >= 2) return [sticks[0], sticks[1]];
    const trig = (i: number) => !seen[i] || seen[i].trigger;
    const layouts: [number, number][] = pad.axes.length >= 6 ? [[2, 5], [3, 4], [2, 3]] : [[2, 3], [3, 4]];
    // A confirmed stick axis picks its layout; otherwise skip layouts that use a confirmed trigger.
    if (sticks.length === 1) {
      const hit = layouts.find(([a, b]) => (a === sticks[0] || b === sticks[0]) && !trig(a) && !trig(b));
      if (hit) return hit;
    }
    return layouts.find(([a, b]) => !trig(a) && !trig(b)) ?? layouts[0];
  }

  private seenFor(pad: Gamepad): AxisSeen[] {
    let seen = this.padSeen.get(pad.id);
    if (!seen || seen.length !== pad.axes.length) {
      seen = pad.axes.map((v) => ({ first: v, lo: false, hi: false, zeroRun: 0, lowRun: 0, stick: false, trigger: Math.abs(v) > 1.05 || v < -0.9 }));
      this.padSeen.set(pad.id, seen);
    }
    return seen;
  }

  /** Track how every axis behaves (cheap: a few compares per axis per frame). */
  private watchAxes(pad: Gamepad) {
    const seen = this.seenFor(pad);
    pad.axes.forEach((v, i) => {
      const a = seen[i];
      if (Math.abs(v) > 1.05) {
        a.trigger = true; // hat switch
        return;
      }
      if (v < -0.55) a.lo = true;
      if (v > 0.55) a.hi = true;
      a.zeroRun = Math.abs(v) < 0.12 ? a.zeroRun + 1 : 0;
      a.lowRun = v < -0.9 ? a.lowRun + 1 : 0;
      // A stick goes both ways and comes back to rest at 0; a pulled trigger comes back to -1.
      if (a.lo && a.hi && a.zeroRun >= 20) {
        a.stick = true;
        a.trigger = false;
      }
      if (!a.stick && a.hi && a.lowRun >= 45) a.trigger = true;
    });
  }

  /** Save the player's right-stick setup for this controller. */
  setPadMap(id: string, map: PadMap | null) {
    if (map) this.padMaps[id] = map;
    else delete this.padMaps[id];
    try {
      localStorage.setItem(PAD_KEY, JSON.stringify(this.padMaps));
    } catch {
      /* storage blocked */
    }
  }

  padMapFor(id: string): PadMap | undefined {
    return this.padMaps[id];
  }

  /** First connected controller (for the setup screen). */
  firstPad(): Gamepad | null {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }

  /** A non-standard controller with no setup yet: worth offering CONTROLLER SETUP. */
  needsSetup(pad: Gamepad): boolean {
    return pad.mapping !== 'standard' && ((pad.axes.length > 4 && !this.padMaps[pad.id]) || !this.padButtons[pad.id]);
  }

  private lastAim = { x: 1, y: 0 };
  source: InputFrame['source'] = 'keyboard';
  enabled = true;
  /** Converts client (CSS px) coordinates to arena world coordinates. */
  screenToWorld: (cx: number, cy: number) => { x: number; y: number } = (x, y) => ({ x, y });
  playerPos: () => { x: number; y: number } = () => ({ x: 0, y: 0 });

  constructor(canvasHost: HTMLElement) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.left = this.mouse.right = false;
    });
    canvasHost.addEventListener('mousemove', this.onMouseMove);
    canvasHost.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    canvasHost.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.enabled) return;
    const k = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) e.preventDefault();
    if (!e.repeat) {
      if (k === 'Space') this.pending.add('dash');
      else if (k === 'KeyQ') this.pending.add('q');
      else if (k === 'KeyE') this.pending.add('e');
      else if (k === 'KeyR') this.pending.add('ult');
      else if (k === 'KeyF' || k === 'ShiftLeft' || k === 'ShiftRight') this.pending.add('unleash');
      else if (k === 'Escape' || k === 'KeyP') this.pending.add('pause');
    }
    this.keys.add(k);
    this.source = 'keyboard';
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
    this.mouse.active = true;
    if (this.source !== 'touch') this.source = 'keyboard';
  };

  private onMouseDown = (e: MouseEvent) => {
    if (!this.enabled) return;
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
    this.mouse.active = true;
    if (e.button === 0) this.mouse.left = true;
    if (e.button === 2) {
      this.mouse.right = true;
      this.pending.add('secondary');
    }
    this.source = 'keyboard';
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouse.left = false;
    if (e.button === 2) this.mouse.right = false;
  };

  // ───── touch overlay hooks ─────
  setTouchMove(x: number, y: number): void {
    this.touchMove.x = x;
    this.touchMove.y = y;
    this.source = 'touch';
  }

  setTouchAim(x: number, y: number, active: boolean): void {
    this.touchAim.x = x;
    this.touchAim.y = y;
    this.touchAim.active = active;
    this.source = 'touch';
  }

  setTouchSecondary(held: boolean): void {
    this.touchSecondary = held;
  }

  press(b: ButtonName): void {
    if (this.enabled) this.pending.add(b);
  }

  reset(): void {
    this.pending.clear();
    this.touchMove.x = this.touchMove.y = 0;
    this.touchAim.active = false;
    this.touchSecondary = false;
    this.mouse.left = this.mouse.right = false;
  }

  getLastAim(): { x: number; y: number } {
    return this.lastAim;
  }

  poll(): InputFrame {
    const frame: InputFrame = {
      moveX: 0, moveY: 0, aimX: this.lastAim.x, aimY: this.lastAim.y, hasAim: false,
      firing: false, secondaryHeld: false, pressed: new Set(this.pending), source: this.source,
    };
    this.pending.clear();
    if (!this.enabled) {
      frame.pressed.clear();
      return frame;
    }

    // Keyboard movement.
    let mx = 0;
    let my = 0;
    if (this.keys.has('KeyA')) mx -= 1;
    if (this.keys.has('KeyD')) mx += 1;
    if (this.keys.has('KeyW')) my -= 1;
    if (this.keys.has('KeyS')) my += 1;

    // Arrow keys = 8-direction Robotron fire.
    let ax = 0;
    let ay = 0;
    if (this.keys.has('ArrowLeft')) ax -= 1;
    if (this.keys.has('ArrowRight')) ax += 1;
    if (this.keys.has('ArrowUp')) ay -= 1;
    if (this.keys.has('ArrowDown')) ay += 1;
    if (ax || ay) {
      const l = Math.hypot(ax, ay);
      frame.aimX = ax / l;
      frame.aimY = ay / l;
      frame.hasAim = true;
      frame.firing = true;
    } else if (this.mouse.active && this.source === 'keyboard') {
      const w = this.screenToWorld(this.mouse.x, this.mouse.y);
      const p = this.playerPos();
      const dx = w.x - p.x;
      const dy = w.y - p.y;
      const l = Math.hypot(dx, dy);
      if (l > 2) {
        frame.aimX = dx / l;
        frame.aimY = dy / l;
        frame.hasAim = true;
      }
      frame.firing = this.mouse.left;
    }
    frame.secondaryHeld = this.mouse.right;

    // Gamepad (standard mapping) — twin-stick.
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const lx = pad.axes[0] ?? 0;
      const ly = pad.axes[1] ?? 0;
      this.watchAxes(pad);
      const [ax2, ay2] = this.rightStickAxes(pad);
      const map = this.padMaps[pad.id];
      const rx = (pad.axes[ax2] ?? 0) * (map?.ix ? -1 : 1);
      const ry = (pad.axes[ay2] ?? 0) * (map?.iy ? -1 : 1);
      const lm = Math.hypot(lx, ly);
      const rm = Math.hypot(rx, ry);
      const btn = (i: number) => !!pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.4);
      const edge = (i: number) => btn(i) && !this.padPrev[i];
      const used = lm > DEADZONE || rm > DEADZONE || pad.buttons.some((b) => b.pressed);
      if (used) this.source = 'gamepad';
      if (lm > DEADZONE) {
        const s = Math.min(1, (lm - DEADZONE) / (1 - DEADZONE)) / lm;
        mx = lx * s;
        my = ly * s;
      }
      if (rm > DEADZONE) {
        frame.aimX = rx / rm;
        frame.aimY = ry / rm;
        frame.hasAim = true;
        if (rm > FIRE_THRESHOLD) frame.firing = true;
      }
      // D-pad = 8-way Robotron fire (like the arrow keys).
      const dx = (btn(15) ? 1 : 0) - (btn(14) ? 1 : 0);
      const dy = (btn(13) ? 1 : 0) - (btn(12) ? 1 : 0);
      if (pad.mapping === 'standard' && (dx || dy) && rm <= DEADZONE) {
        const l = Math.hypot(dx, dy);
        frame.aimX = dx / l;
        frame.aimY = dy / l;
        frame.hasAim = true;
        frame.firing = true;
      }
      const B = (n: PadButton) => this.buttonIndex(pad, n);
      if (btn(B('rt'))) frame.firing = true;
      if (btn(B('lt'))) frame.secondaryHeld = true;
      if (edge(B('lt'))) frame.pressed.add('secondary');
      if (edge(B('a'))) frame.pressed.add('dash');
      if (edge(B('x'))) frame.pressed.add('q');
      if (edge(B('y'))) frame.pressed.add('e');
      if (edge(B('b'))) frame.pressed.add('ult');
      const taught = !!this.padButtons[pad.id];
      if (edge(B('lb')) || edge(B('rb')) || (!taught && (edge(10) || edge(11)))) frame.pressed.add('unleash');
      if (edge(B('start'))) frame.pressed.add('pause');
      this.padPrev = pad.buttons.map((_, i) => btn(i));
      break;
    }

    // Touch twin-stick.
    if (this.source === 'touch') {
      mx = this.touchMove.x;
      my = this.touchMove.y;
      if (this.touchAim.active) {
        const m = Math.hypot(this.touchAim.x, this.touchAim.y);
        if (m > 0.05) {
          frame.aimX = this.touchAim.x / m;
          frame.aimY = this.touchAim.y / m;
          frame.hasAim = true;
          frame.firing = m > FIRE_THRESHOLD;
        }
      }
      frame.secondaryHeld = this.touchSecondary;
    }

    const ml = Math.hypot(mx, my);
    if (ml > 1) {
      mx /= ml;
      my /= ml;
    }
    frame.moveX = mx;
    frame.moveY = my;
    if (frame.hasAim) this.lastAim = { x: frame.aimX, y: frame.aimY };
    else if (ml > 0.2 && !this.mouse.active) {
      // No aim input: face where we walk so secondary spells still go somewhere sensible.
      frame.aimX = this.lastAim.x;
      frame.aimY = this.lastAim.y;
    }
    return frame;
  }
}
