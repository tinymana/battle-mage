/**
 * Controller navigation for every menu and panel (main menu, co-op, Wizard Tower, skill tree, options,
 * pause, game over...). D-pad or left stick moves a gold highlight between buttons, A presses, B backs out,
 * left/right on a slider changes it. Active only while a menu or panel is on screen, so it never fights the
 * in-game twin-stick controls.
 */

const FOCUSABLE = 'button:not([disabled]), input:not([type=hidden]), select, a[href], [tabindex]:not([tabindex="-1"])';
const DEADZONE = 0.55;
const FIRST_REPEAT = 0.32;
const REPEAT = 0.13;

export interface PadNavHooks {
  /** Any pad input at all (switches the UI to controller hints). */
  onPad?(): void;
  /** Index of A / B on this pad (follows the player's button setup). */
  button?(pad: Gamepad, name: 'a' | 'b'): number;
  /** B / back: close the top panel (or resume from pause). */
  back(): void;
}

/** The panel the controller should drive right now, or null during play. */
function activeRoot(): HTMLElement | null {
  const cut = document.querySelector('#cutscene') as HTMLElement | null;
  if (cut) return cut;
  if (document.querySelector('.poster-view')) return document.querySelector('.poster-view') as HTMLElement;
  const panels = [...document.querySelectorAll('.screen.dim:not(.hidden)')] as HTMLElement[];
  if (panels.length) return panels[panels.length - 1];
  const menu = document.querySelector('#menu') as HTMLElement | null;
  if (menu && !menu.classList.contains('hidden') && !menu.classList.contains('title-mode')) return menu;
  return null;
}

function visible(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.pointerEvents !== 'none';
}

function focusables(root: HTMLElement): HTMLElement[] {
  return ([...root.querySelectorAll(FOCUSABLE)] as HTMLElement[]).filter(visible);
}

let current: HTMLElement | null = null;

function setCurrent(el: HTMLElement | null) {
  if (current && current !== el) current.classList.remove('pad-focus');
  current = el;
  if (!el) return;
  el.classList.add('pad-focus');
  if (!(el instanceof HTMLInputElement && el.type === 'text')) el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function firstIn(root: HTMLElement, items: HTMLElement[]): HTMLElement | null {
  const primary = root.querySelector('button.primary:not([disabled])') as HTMLElement | null;
  if (primary && visible(primary)) return primary;
  return items.find((e) => !(e instanceof HTMLInputElement)) ?? items[0] ?? null;
}

/** Nearest element in a direction (spatial navigation between button centres). */
function step(items: HTMLElement[], from: HTMLElement, dx: number, dy: number): HTMLElement | null {
  const a = from.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === from) continue;
    const b = el.getBoundingClientRect();
    const bx = b.left + b.width / 2;
    const by = b.top + b.height / 2;
    const along = (bx - ax) * dx + (by - ay) * dy;
    if (along <= 4) continue;
    const across = Math.abs((bx - ax) * dy - (by - ay) * dx);
    const score = along + across * 2.2;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}

export function startPadNav(hooks: PadNavHooks): void {
  const prev: boolean[] = [];
  let held = '';
  let holdT = 0;
  let last = performance.now();
  // Mouse or touch takes over: drop the highlight.
  window.addEventListener('pointerdown', () => setCurrent(null), { capture: true });

  const loop = () => {
    requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    let pad: Gamepad | null = null;
    for (const p of pads) if (p && p.connected) { pad = p; break; }
    if (!pad) return;
    // CONTROLLER SETUP is listening for raw button presses: stay out of its way.
    if (document.body.dataset.padCapture) {
      for (let i = 0; i < pad.buttons.length; i++) prev[i] = !!pad.buttons[i]?.pressed;
      return;
    }
    const btn = (i: number) => !!pad!.buttons[i] && (pad!.buttons[i].pressed || pad!.buttons[i].value > 0.5);
    const edge = (i: number) => btn(i) && !prev[i];
    const root = activeRoot();
    const standard = pad.mapping === 'standard';
    let dx = (standard && btn(15) ? 1 : 0) - (standard && btn(14) ? 1 : 0);
    let dy = (standard && btn(13) ? 1 : 0) - (standard && btn(12) ? 1 : 0);
    const lx = pad.axes[0] ?? 0;
    const ly = pad.axes[1] ?? 0;
    if (!dx && !dy && Math.hypot(lx, ly) > DEADZONE) {
      if (Math.abs(lx) > Math.abs(ly)) dx = Math.sign(lx);
      else dy = Math.sign(ly);
    }
    if (dx || dy || pad.buttons.some((_, i) => btn(i))) hooks.onPad?.();
    const a = edge(hooks.button?.(pad, 'a') ?? 0);
    const b = edge(hooks.button?.(pad, 'b') ?? 1);
    for (let i = 0; i < pad.buttons.length; i++) prev[i] = btn(i);
    if (!root) {
      setCurrent(null);
      held = '';
      return;
    }
    // Cutscenes and the poster viewer: any face button moves on.
    if (root.id === 'cutscene' || root.classList.contains('poster-view')) {
      if (a || b) root.click();
      return;
    }
    const items = focusables(root);
    if (current && (!root.contains(current) || !items.includes(current))) setCurrent(null);
    const dir = dx || dy ? `${dx},${dy}` : '';
    let move = false;
    if (dir && dir !== held) {
      move = true;
      holdT = FIRST_REPEAT;
    } else if (dir) {
      holdT -= dt;
      if (holdT <= 0) {
        move = true;
        holdT = REPEAT;
      }
    }
    held = dir;
    if (move) {
      if (!current) setCurrent(firstIn(root, items));
      else if (current instanceof HTMLInputElement && current.type === 'range' && dx && !dy) {
        const r = current;
        const stepV = Number(r.step) || 1;
        r.value = String(Math.min(Number(r.max), Math.max(Number(r.min), Number(r.value) + dx * stepV)));
        r.dispatchEvent(new Event('input', { bubbles: true }));
        r.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        const next = step(items, current, dx, dy);
        if (next) setCurrent(next);
      }
    }
    if (a) {
      if (!current) setCurrent(firstIn(root, items));
      else if (current instanceof HTMLInputElement && current.type === 'text') current.focus();
      else if (current instanceof HTMLInputElement && current.type === 'checkbox') current.click();
      else if (!(current instanceof HTMLInputElement)) current.click();
    }
    if (b) hooks.back();
  };
  requestAnimationFrame(loop);
}
