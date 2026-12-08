/**
 * CONTROLLER SETUP: for controllers that don't use the browser's standard layout. The player pushes the
 * right stick UP, then RIGHT; we record which axes moved (and which way) for that controller.
 * Also shows a live aim arrow so anyone can check their stick in two seconds.
 * SET UP BUTTONS teaches the face buttons, bumpers, triggers and START the same way, for pads whose
 * buttons the browser numbers differently (common on Mac).
 */
import { audio } from '../audio/audio';
import { PAD_BUTTONS, type InputManager, type PadButton, type PadMap } from '../game/input';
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
  const btnBtn = h('button', { class: 'px-btn', id: 'btn-pad-buttons' }, 'SET UP BUTTONS') as HTMLButtonElement;
  const skipBtn = h('button', { class: 'px-btn small', id: 'btn-pad-skip', style: 'display:none' }, 'SKIP') as HTMLButtonElement;
  const btnPrompt = h('div', { class: 'pad-btn-prompt', id: 'pad-btn-prompt' });
  root.append(
    name, layout,
    h('div', { class: 'pad-row' }, dial, h('div', { class: 'pad-side' }, prompt, bars)),
    h('div', { class: 'row', style: 'margin-top:8px' }, setupBtn, btnBtn, resetBtn),
    h('div', { class: 'row pad-btn-row' }, btnPrompt, skipBtn),
    h('div', { class: 'tiny muted', style: 'margin-top:6px' }, 'Aiming goes the wrong way or only left and right? Press SET UP RIGHT STICK. Buttons doing the wrong thing (dash, spells, LB/RB unleash)? Press SET UP BUTTONS and press each one when asked. Both are saved for this controller.'),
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
    if (pad) {
      input.setPadMap(pad.id, null);
      input.setPadButtons(pad.id, null);
    }
    audio.sfx('ui_back');
    begin('test');
  };
  if (auto) begin('up');

  // ── button teaching ──
  let teach = -1;
  let taught: Partial<Record<PadButton, number>> = {};
  let held = new Set<number>();
  let teachT = 0;
  const LABEL: Record<PadButton, string> = { a: 'A (dash)', b: 'B (ultimate)', x: 'X (spell)', y: 'Y (spell)', lb: 'LB (unleash)', rb: 'RB (unleash)', lt: 'LT (second spell)', rt: 'RT (fire)', start: 'START / MENU (pause)' };
  const ICON: Record<PadButton, string> = { a: 'a', b: 'b', x: 'x', y: 'y', lb: 'lb', rb: 'rb', lt: 'lt', rt: 'rt', start: 'menu' };
  const showTeach = () => {
    if (teach < 0) {
      btnPrompt.replaceChildren();
      skipBtn.style.display = 'none';
      delete document.body.dataset.padCapture;
      return;
    }
    const b = PAD_BUTTONS[teach];
    btnPrompt.replaceChildren(h('img', { src: `assets/ui/pad_${ICON[b]}.png`, alt: '', class: 'pad-btn-ic' }), h('span', {}, `Press ${LABEL[b]}`), h('span', { class: 'tiny muted' }, `  ${teach + 1}/${PAD_BUTTONS.length}`));
    skipBtn.style.display = '';
    teachT = performance.now();
  };
  const nextTeach = () => {
    teach++;
    if (teach >= PAD_BUTTONS.length) {
      const pad = input.firstPad();
      if (pad) input.setPadButtons(pad.id, taught);
      teach = -1;
      showTeach();
      audio.sfx('level_up');
      btnPrompt.textContent = 'BUTTONS SAVED for this controller.';
      return;
    }
    showTeach();
  };
  btnBtn.onclick = () => {
    audio.sfx('ui_click');
    const pad = input.firstPad();
    if (!pad) return;
    taught = {};
    held = new Set(pad.buttons.map((b, i) => (b.pressed ? i : -1)).filter((i) => i >= 0));
    document.body.dataset.padCapture = '1';
    teach = -1;
    nextTeach();
  };
  skipBtn.onclick = () => {
    if (teach >= 0) nextTeach();
  };

  const tick = () => {
    if (!root.isConnected) {
      delete document.body.dataset.padCapture;
      return;
    }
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
    if (teach >= 0) {
      // Waiting for a fresh press of a button not taught yet; let go before the next one.
      const used = new Set(Object.values(taught));
      for (let i = 0; i < pad.buttons.length; i++) {
        const on = !!pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5);
        if (!on) {
          held.delete(i);
          continue;
        }
        if (held.has(i) || used.has(i)) continue;
        held.add(i);
        taught[PAD_BUTTONS[teach]] = i;
        audio.sfx('ui_click');
        nextTeach();
        break;
      }
      // Some pads report the triggers as axes, not buttons: skip them on their own after a while.
      if (teach >= 0 && (PAD_BUTTONS[teach] === 'lt' || PAD_BUTTONS[teach] === 'rt') && performance.now() - teachT > 8000) nextTeach();
    }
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
