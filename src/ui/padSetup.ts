/**
 * CONTROLLER SETUP: for controllers that don't use the browser's standard layout. The player pushes the
 * right stick UP, then RIGHT; we record which axes moved (and which way) for that controller.
 * Also shows a live aim arrow so anyone can check their stick in two seconds.
 */
import { audio } from '../audio/audio';
import type { InputManager, PadMap } from '../game/input';
import { h } from './dom';

type Step = 'test' | 'up' | 'right' | 'done';

export function padSetupBody(input: InputManager, auto = false): HTMLElement {
  const root = h('div', { class: 'pad-setup', id: 'pad-setup' });
  const name = h('div', { class: 'small gold' });
  const layout = h('div', { class: 'tiny muted' });
  const prompt = h('div', { class: 'pad-prompt', id: 'pad-prompt' });
  const arrow = h('div', { class: 'pad-arrow' }, h('i'));
  const dial = h('div', { class: 'pad-dial', id: 'pad-dial' }, arrow, h('span', { class: 'tiny' }, 'RIGHT STICK'));
  const bars = h('div', { class: 'pad-bars' });
  const setupBtn = h('button', { class: 'px-btn primary', id: 'btn-pad-setup' }, 'SET UP RIGHT STICK') as HTMLButtonElement;
  const resetBtn = h('button', { class: 'px-btn small', id: 'btn-pad-reset' }, 'USE AUTOMATIC') as HTMLButtonElement;
  root.append(
    name, layout,
    h('div', { class: 'pad-row' }, dial, h('div', { class: 'pad-side' }, prompt, bars)),
    h('div', { class: 'row', style: 'margin-top:8px' }, setupBtn, resetBtn),
    h('div', { class: 'tiny muted', style: 'margin-top:6px' }, 'Aiming goes the wrong way or only left and right? Press SET UP RIGHT STICK, then push the stick when asked. It is saved for this controller.'),
  );

  let step: Step = auto ? 'up' : 'test';
  let rest: number[] = [];
  let found: { axis: number; v: number; t: number } | null = null;
  let map: Partial<PadMap> = {};
  let wantRelease = false;

  let upRest = 0;
  const begin = (s: Step) => {
    step = s;
    const pad = input.firstPad();
    if (s === 'right' && map.ry !== undefined) upRest = rest[map.ry] ?? 0;
    else rest = pad ? [...pad.axes] : [];
    found = null;
    wantRelease = s === 'right';
  };
  setupBtn.onclick = () => {
    audio.sfx('ui_click');
    map = {};
    begin('up');
  };
  resetBtn.onclick = () => {
    const pad = input.firstPad();
    if (pad) input.setPadMap(pad.id, null);
    audio.sfx('ui_back');
    begin('test');
  };
  if (auto) begin('up');

  const tick = () => {
    if (!root.isConnected) return;
    requestAnimationFrame(tick);
    const pad = input.firstPad();
    if (!pad) {
      name.textContent = 'NO CONTROLLER FOUND';
      layout.textContent = 'Connect a controller and press any button on it.';
      prompt.textContent = '';
      bars.replaceChildren();
      setupBtn.disabled = true;
      return;
    }
    setupBtn.disabled = false;
    name.textContent = pad.id.replace(/\s*\(.*?Vendor.*?\)/i, '').slice(0, 60).toUpperCase();
    const saved = input.padMapFor(pad.id);
    const [ax, ay] = input.rightStickAxes(pad);
    layout.textContent = `${pad.mapping === 'standard' ? 'Standard layout' : 'Non-standard layout'} · right stick = axes ${ax} and ${ay}${saved ? ' (your setup)' : pad.mapping === 'standard' ? '' : ' (automatic)'}`;
    // Live bars for every axis.
    if (bars.childElementCount !== pad.axes.length) bars.replaceChildren(...pad.axes.map((_, i) => h('div', { class: 'pad-bar' }, h('span', {}, String(i)), h('b'))));
    pad.axes.forEach((v, i) => {
      const bar = bars.children[i] as HTMLElement | undefined;
      bar?.classList.toggle('stick', i === ax || i === ay);
      const b = bar?.querySelector('b') as HTMLElement | null;
      if (b) {
        const c = Math.max(-1, Math.min(1, v));
        b.style.left = c < 0 ? `${50 + c * 50}%` : '50%';
        b.style.width = `${Math.abs(c) * 50}%`;
        b.classList.toggle('on', i === ax || i === ay);
      }
    });
    // Live aim arrow, exactly as the game reads it.
    const rx = (pad.axes[ax] ?? 0) * (saved?.ix ? -1 : 1);
    const ry = (pad.axes[ay] ?? 0) * (saved?.iy ? -1 : 1);
    const m = Math.hypot(rx, ry);
    arrow.style.opacity = m > 0.2 ? '1' : '0.25';
    arrow.style.transform = `rotate(${Math.atan2(ry, rx)}rad)`;

    if (step === 'test') {
      prompt.textContent = m > 0.2 ? 'The arrow should point where you push the right stick.' : 'Move the RIGHT stick to test aiming.';
      return;
    }
    if (step === 'done') return;
    if (wantRelease) {
      prompt.textContent = 'Let go of the stick...';
      if (map.ry === undefined || Math.abs((pad.axes[map.ry] ?? 0) - upRest) < 0.3) {
        wantRelease = false;
        rest = [...pad.axes];
      }
      return;
    }
    prompt.textContent = step === 'up' ? 'Push the RIGHT stick UP and hold it' : 'Now push the RIGHT stick RIGHT and hold it';
    let best = -1;
    let bestD = 0.6;
    pad.axes.forEach((v, i) => {
      if (i < 2 || Math.abs(v) > 1.05 || (step === 'right' && i === map.ry)) return;
      const d = Math.abs(v - (rest[i] ?? 0));
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    });
    const now = performance.now();
    if (best < 0) {
      found = null;
      return;
    }
    if (!found || found.axis !== best) found = { axis: best, v: pad.axes[best], t: now };
    if (now - found.t < 300) return;
    const v = pad.axes[best];
    audio.sfx('ui_click');
    if (step === 'up') {
      map.ry = best;
      map.iy = v > 0; // up must read negative
      begin('right');
    } else {
      map.rx = best;
      map.ix = v < 0; // right must read positive
      input.setPadMap(pad.id, map as PadMap);
      audio.sfx('level_up');
      step = 'done';
      prompt.textContent = 'ALL SET! Move the right stick: the arrow should follow it.';
      setTimeout(() => {
        if (step === 'done') step = 'test';
      }, 2500);
    }
  };
  requestAnimationFrame(tick);
  return root;
}
