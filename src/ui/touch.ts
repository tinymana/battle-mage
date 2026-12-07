/**
 * Mobile twin-stick controls (Robotron-style):
 *   LEFT thumb  — floating stick anywhere on the left side: MOVE.
 *   RIGHT thumb — floating stick anywhere on the right side: AIM + auto-FIRE.
 * Ability buttons sit in an arc in the bottom-right corner; UNLEASH appears
 * when the Panic Meter is full. Size and opacity are user-adjustable.
 */
import { iconUrl } from '../art/textures';
import { SPELLS } from '../config/spells';
import type { SlotId } from '../config/types';
import type { ButtonName, InputManager } from '../game/input';
import type { HudState } from './bus';
import { h } from './dom';

interface Track {
  role: 'move' | 'aim';
  ox: number;
  oy: number;
}

type BtnKey = 'dash' | 'secondary' | 'q' | 'e' | 'ult' | 'unleash';

const LAYOUT: Record<BtnKey, { right: number; bottom: number; label: string }> = {
  dash: { right: 18, bottom: 18, label: 'DASH' },
  secondary: { right: 98, bottom: 14, label: '2ND' },
  q: { right: 22, bottom: 100, label: 'Q' },
  e: { right: 88, bottom: 80, label: 'E' },
  ult: { right: 26, bottom: 172, label: 'ULT' },
  unleash: { right: 0, bottom: 0, label: 'UNLEASH' },
};

export class TouchControls {
  readonly root: HTMLElement;
  private move: { el: HTMLElement; base: HTMLElement; knob: HTMLElement };
  private aim: { el: HTMLElement; base: HTMLElement; knob: HTMLElement };
  private tracks = new Map<number, Track>();
  private btns = {} as Record<BtnKey, HTMLButtonElement>;
  private btnSpell: Partial<Record<BtnKey, string | null>> = {};
  private size = 1;
  visible = false;

  constructor(private input: InputManager) {
    this.root = h('div', { id: 'touch', class: 'hidden' });
    this.move = this.makeStick('move', 'MOVE');
    this.aim = this.makeStick('aim', 'AIM + FIRE');
    for (const key of Object.keys(LAYOUT) as BtnKey[]) {
      const L = LAYOUT[key];
      const b = h('button', { class: `tbtn ${key}`, 'aria-label': L.label, 'data-btn': key }, h('img', { alt: '' }), h('div', { class: 'cd' }), h('div', { class: 't-lbl' }, L.label));
      if (key === 'unleash') {
        b.style.left = '50%';
        b.style.transform = 'translateX(-50%)';
        b.style.bottom = `calc(16px + var(--sb))`;
        b.classList.add('hidden');
        (b.querySelector('img') as HTMLImageElement).src = iconUrl('unleash');
      } else {
        b.style.right = `calc(${L.right}px * var(--cs) + var(--sr))`;
        b.style.bottom = `calc(${L.bottom}px * var(--cs) + var(--sb))`;
      }
      if (key === 'dash') (b.querySelector('img') as HTMLImageElement).src = iconUrl('dash');
      b.addEventListener('pointerdown', (e) => this.btnDown(e, key, b));
      const up = (e: PointerEvent) => this.btnUp(e, key, b);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
      this.btns[key] = b;
      this.root.append(b);
    }
    this.root.addEventListener('pointerdown', this.onDown);
    this.root.addEventListener('pointermove', this.onMove);
    this.root.addEventListener('pointerup', this.onUp);
    this.root.addEventListener('pointercancel', this.onUp);
    this.root.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    this.root.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('resize', () => this.idle());
    this.idle();
  }

  private makeStick(role: 'move' | 'aim', label: string) {
    const base = h('div', { class: 'base' });
    const knob = h('div', { class: 'knob' });
    const el = h('div', { class: `stick ${role} idle` }, base, knob, h('div', { class: 'lbl' }, label));
    this.root.append(el);
    return { el, base, knob };
  }

  private radius(): number {
    return 50 * this.size;
  }

  /** Ghost positions where the sticks rest when untouched. */
  private idle() {
    const w = window.innerWidth;
    const hgt = window.innerHeight;
    const pad = 96 * this.size;
    if (![...this.tracks.values()].some((t) => t.role === 'move')) this.place(this.move, pad + 10, hgt - pad, 0, 0, true);
    if (![...this.tracks.values()].some((t) => t.role === 'aim')) this.place(this.aim, w - 250 * this.size, hgt - pad, 0, 0, true);
  }

  private place(s: { el: HTMLElement }, x: number, y: number, kx: number, ky: number, idle: boolean) {
    s.el.style.left = `${x}px`;
    s.el.style.top = `${y}px`;
    const knob = s.el.querySelector('.knob') as HTMLElement;
    knob.style.transform = `translate(${kx}px, ${ky}px)`;
    s.el.classList.toggle('idle', idle);
  }

  private onDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('.tbtn')) return;
    e.preventDefault();
    const role: Track['role'] = e.clientX < window.innerWidth * 0.45 ? 'move' : 'aim';
    for (const t of this.tracks.values()) if (t.role === role) return; // one finger per stick
    const m = 70 * this.size;
    const ox = Math.max(m, Math.min(window.innerWidth - m, e.clientX));
    const oy = Math.max(m, Math.min(window.innerHeight - m, e.clientY));
    this.tracks.set(e.pointerId, { role, ox, oy });
    try {
      this.root.setPointerCapture(e.pointerId);
    } catch {
      /* not all browsers */
    }
    this.apply(e.pointerId, e.clientX, e.clientY);
  };

  private onMove = (e: PointerEvent) => {
    if (!this.tracks.has(e.pointerId)) return;
    e.preventDefault();
    this.apply(e.pointerId, e.clientX, e.clientY);
  };

  private onUp = (e: PointerEvent) => {
    const t = this.tracks.get(e.pointerId);
    if (!t) return;
    this.tracks.delete(e.pointerId);
    if (t.role === 'move') this.input.setTouchMove(0, 0);
    else {
      this.input.setTouchAim(0, 0, false);
      this.aim.el.classList.remove('firing');
    }
    this.idle();
  };

  private apply(id: number, x: number, y: number) {
    const t = this.tracks.get(id)!;
    const R = this.radius();
    let dx = x - t.ox;
    let dy = y - t.oy;
    let d = Math.hypot(dx, dy);
    if (d > R * 1.35) {
      // Base follows the thumb so direction changes stay instant.
      const k = (d - R * 1.35) / d;
      t.ox += dx * k;
      t.oy += dy * k;
      dx = x - t.ox;
      dy = y - t.oy;
      d = Math.hypot(dx, dy);
    }
    const cl = Math.min(d, R);
    const nx = d > 0 ? (dx / d) * (cl / R) : 0;
    const ny = d > 0 ? (dy / d) * (cl / R) : 0;
    const stick = t.role === 'move' ? this.move : this.aim;
    this.place(stick, t.ox, t.oy, nx * R, ny * R, false);
    if (t.role === 'move') {
      // Small deadzone, then full range quickly — responsive, arcade-feel.
      const m = Math.hypot(nx, ny);
      const s = m < 0.12 ? 0 : Math.min(1, (m - 0.12) / 0.7) / (m || 1);
      this.input.setTouchMove(nx * s, ny * s);
    } else {
      this.input.setTouchAim(nx, ny, true);
      this.aim.el.classList.toggle('firing', Math.hypot(nx, ny) > 0.32);
    }
  }

  private btnDown(e: PointerEvent, key: BtnKey, b: HTMLButtonElement) {
    e.preventDefault();
    e.stopPropagation();
    b.classList.add('down');
    if (key === 'secondary') this.input.setTouchSecondary(true);
    this.input.press(key as ButtonName);
    if (navigator.vibrate) {
      try {
        navigator.vibrate(8);
      } catch {
        /* ignore */
      }
    }
  }

  private btnUp(e: PointerEvent, key: BtnKey, b: HTMLButtonElement) {
    e.stopPropagation();
    b.classList.remove('down');
    if (key === 'secondary') this.input.setTouchSecondary(false);
  }

  setVisible(v: boolean): void {
    this.visible = v;
    this.root.classList.toggle('hidden', !v);
    if (!v) {
      this.tracks.clear();
      this.input.setTouchMove(0, 0);
      this.input.setTouchAim(0, 0, false);
    }
    this.idle();
  }

  applySettings(size: number, opacity: number): void {
    this.size = size;
    document.documentElement.style.setProperty('--cs', String(size));
    document.documentElement.style.setProperty('--co', String(opacity));
    this.idle();
  }

  update(hud: HudState): void {
    if (!this.visible) return;
    const map: Record<string, SlotId> = { secondary: 'secondary', q: 'q', e: 'e', ult: 'ult' };
    for (const [key, slot] of Object.entries(map) as [BtnKey, SlotId][]) {
      const b = this.btns[key];
      const s = hud.slots.find((x) => x.slot === slot)!;
      if (this.btnSpell[key] !== s.spell) {
        this.btnSpell[key] = s.spell;
        const img = b.querySelector('img') as HTMLImageElement;
        if (s.spell) img.src = iconUrl(s.spell);
        else img.removeAttribute('src');
        (b.querySelector('.t-lbl') as HTMLElement).textContent = s.spell ? LAYOUT[key].label : '-';
        b.setAttribute('aria-label', s.spell ? SPELLS[s.spell].name : `${LAYOUT[key].label} (empty)`);
      }
      b.classList.toggle('empty', !s.spell);
      b.classList.toggle('nomana', !!s.spell && !s.affordable);
      b.style.setProperty('--cd', String(s.cdMax > 0 ? Math.min(1, s.cd / s.cdMax) : 0));
    }
    this.btns.dash.style.setProperty('--cd', String(hud.dashMax > 0 ? Math.min(1, hud.dashCd / hud.dashMax) : 0));
    const full = hud.panic >= hud.panicMax && !hud.panicActive;
    this.btns.unleash.classList.toggle('hidden', !full);
  }
}
