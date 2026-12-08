/**
 * Online co-op lobby: HOST (get a PIN, invite friends) or JOIN (type the PIN or open an invite link).
 */
import { audio } from '../audio/audio';
import { loadSave, writeSave } from '../core/save';
import { cleanName } from '../net/leaderboard';
import { CoopSession, GUEST_HEROES, HEROES, MAX_PLAYERS, inviteUrl, type HeroId } from '../net/coop';
import { h } from './dom';

export interface CoopHooks {
  modal(id: string, title: string, ...body: (Node | string)[]): HTMLElement;
  startHost(session: CoopSession): void;
  startGuest(session: CoopSession): void;
}

const ERRORS: Record<string, string> = {
  'no-room': 'No game with that PIN. Check the number with your host.',
  full: 'That game is full (4 heroes max).',
  started: 'That game has already started.',
  version: 'Your game is a different version. Reload the page and try again.',
  'host-left': 'The host left.',
  timeout: 'Could not reach the co-op service. Check your connection and try again.',
};

function nameInput(): HTMLInputElement {
  const save = loadSave();
  return h('input', { class: 'name-input', maxlength: '14', placeholder: 'YOUR NAME', value: save.wizardName, autocomplete: 'off', spellcheck: 'false' }) as HTMLInputElement;
}

function rememberName(raw: string): string | null {
  const name = cleanName(raw);
  if (name.length < 2) return null;
  const sv = loadSave();
  if (sv.wizardName !== name) {
    sv.wizardName = name;
    writeSave(sv);
  }
  return name;
}

function heroPicker(selected: HeroId, onPick: (id: HeroId) => void): HTMLElement {
  const row = h('div', { class: 'hero-pick' });
  const draw = (cur: HeroId) => {
    row.replaceChildren(...GUEST_HEROES.map((id) => {
      const k = HEROES[id];
      return h('button', { class: `hero-card${cur === id ? ' sel' : ''}`, 'data-hero': id, onclick: () => { audio.sfx('ui_click'); draw(id); onPick(id); } },
        h('img', { src: `assets/portraits/hero_${id}.png`, alt: '' }),
        h('div', { class: 'hc-name' }, k.name),
        h('div', { class: 'hc-blurb' }, k.blurb));
    }));
  };
  draw(selected);
  return row;
}

function playerList(s: CoopSession): HTMLElement {
  const list = h('div', { class: 'coop-players' });
  for (let i = 0; i < MAX_PLAYERS; i++) {
    const p = s.players[i];
    list.append(p
      ? h('div', { class: `cp${p.id === s.id ? ' me' : ''}` }, h('img', { src: `assets/portraits/hero_${p.hero}.png`, alt: '' }), h('div', {}, h('b', {}, p.name), h('div', { class: 'tiny muted' }, `${HEROES[p.hero]?.name ?? ''}${i === 0 ? ' · HOST' : ''}`)))
      : h('div', { class: 'cp empty' }, h('div', { class: 'tiny muted' }, 'WAITING...')));
  }
  return list;
}

// ───────── invite card (Capy Kart-style brag card, shared through the phone's share sheet) ─────────
function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });
}

async function drawInvite(s: CoopSession): Promise<HTMLCanvasElement> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = true;
  const [bg, logo, ...heroes] = await Promise.all([
    loadImg('assets/story/armada.webp'), loadImg('assets/branding/logo.png'),
    ...['mage', ...GUEST_HEROES].map((id) => loadImg(`assets/portraits/hero_${id}.png`)),
  ]);
  g.fillStyle = '#07040d';
  g.fillRect(0, 0, W, H);
  if (bg) {
    const sc = H / bg.height;
    g.globalAlpha = 0.85;
    g.drawImage(bg, (W - bg.width * sc) / 2 - 120, 0, bg.width * sc, H);
    g.globalAlpha = 1;
  }
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(7,4,13,0.55)');
  grad.addColorStop(0.45, 'rgba(7,4,13,0.25)');
  grad.addColorStop(1, 'rgba(7,4,13,0.95)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  if (logo) {
    const lw = 760;
    g.drawImage(logo, (W - lw) / 2, 60, lw, (logo.height / logo.width) * lw);
  }
  g.textAlign = 'center';
  const font = (px: number) => `${px}px "Press Start 2P", monospace`;
  const text = (t: string, y: number, px: number, color: string, shadow = '#2a0a00') => {
    g.font = font(px);
    g.fillStyle = shadow;
    g.fillText(t, W / 2 + px / 8, y + px / 8);
    g.fillStyle = color;
    g.fillText(t, W / 2, y);
  };
  text('JOIN MY CO-OP', 560, 54, '#ffd23d');
  text(`${s.name} IS HOLDING THE LINE`, 630, 26, '#f4ecd8', '#000');
  // PIN plate
  g.fillStyle = 'rgba(16,8,32,0.9)';
  g.strokeStyle = '#8a6af0';
  g.lineWidth = 8;
  g.beginPath();
  g.roundRect(W / 2 - 330, 690, 660, 230, 18);
  g.fill();
  g.stroke();
  text('PIN', 755, 30, '#b9a4ff', '#000');
  text(s.pin.split('').join(' '), 885, 120, '#ffffff', '#5a2fd0');
  // heroes
  const n = heroes.length;
  heroes.forEach((im, i) => {
    if (!im) return;
    const hgt = 190;
    const wid = (im.width / im.height) * hgt;
    const x = W / 2 + (i - (n - 1) / 2) * 190 - wid / 2;
    g.drawImage(im, x, 990, wid, hgt);
  });
  text('2–4 HEROES · ONE ARENA · 256 WAVES', 1240, 24, '#f4ecd8', '#000');
  text('tinymana.github.io/battle-mage', 1295, 22, '#ffd23d', '#000');
  return c;
}

async function shareInvite(s: CoopSession, status: HTMLElement) {
  const url = inviteUrl(s.pin);
  const text = `Join my BATTLE MAGE co-op! PIN ${s.pin}\n${url}`;
  const nav = navigator as Navigator & { canShare?(d: ShareData): boolean };
  try {
    const card = await drawInvite(s);
    const blob: Blob | null = await new Promise((r) => card.toBlob((b) => r(b), 'image/jpeg', 0.9));
    if (blob) {
      const file = new File([blob], `battle-mage-coop-${s.pin}.jpg`, { type: 'image/jpeg' });
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({ files: [file], title: 'BATTLE MAGE co-op', text });
        return;
      }
    }
    if (nav.share) {
      await nav.share({ title: 'BATTLE MAGE co-op', text: `Join my BATTLE MAGE co-op! PIN ${s.pin}`, url });
      return;
    }
  } catch {
    /* share sheet closed; fall through to copying */
  }
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = 'INVITE LINK COPIED';
  } catch {
    status.textContent = url;
  }
}

// ───────── screens ─────────
export function openCoop(hooks: CoopHooks, joinPin?: string): void {
  const name = nameInput();
  const pin = h('input', { class: 'name-input pin-input', inputmode: 'numeric', maxlength: '4', placeholder: 'PIN', value: joinPin ?? '', autocomplete: 'off' }) as HTMLInputElement;
  pin.addEventListener('input', () => {
    pin.value = pin.value.replace(/\D/g, '').slice(0, 4);
  });
  let hero: HeroId = (sessionStorage.getItem('bm-hero') as HeroId) || 'knight';
  const err = h('div', { class: 'tiny coop-err' }, '');
  const scr = hooks.modal('coop', 'ONLINE CO-OP',
    h('div', { class: 'coop' },
      h('div', { class: 'tiny muted' }, 'Fight the horde together: 2–4 heroes in the same arena. You play the Battle Mage when you host; friends pick a Knight, Ranger, Necromancer or Wizard. Co-op runs go on their own CO-OP leaderboard.'),
      h('label', { class: 'opt' }, 'YOUR NAME', name),
      h('div', { class: 'coop-split' },
        h('div', { class: 'coop-col' },
          h('h3', {}, 'HOST'),
          h('div', { class: 'tiny muted' }, 'Get a PIN and invite your friends.'),
          h('button', { class: 'px-btn primary', id: 'btn-host', onclick: () => void host() }, 'HOST A GAME')),
        h('div', { class: 'coop-col' },
          h('h3', {}, 'JOIN'),
          pin,
          heroPicker(hero, (id) => { hero = id; sessionStorage.setItem('bm-hero', id); }),
          h('button', { class: 'px-btn primary', id: 'btn-join', onclick: () => void join() }, 'JOIN GAME'))),
      err));
  if (joinPin) setTimeout(() => (name.value ? (scr.querySelector('#btn-join') as HTMLElement)?.focus() : name.focus()), 50);

  const fail = (why: string) => {
    err.textContent = ERRORS[why] ?? 'Something went wrong. Try again.';
    audio.sfx('ui_back');
  };

  const host = async () => {
    const n = rememberName(name.value);
    if (!n) {
      err.textContent = 'Enter your name first.';
      return;
    }
    err.textContent = 'OPENING A ROOM...';
    const s = new CoopSession();
    s.onError = (w) => fail(w);
    try {
      await s.host(n);
    } catch {
      s.leave();
      return fail('timeout');
    }
    scr.remove();
    hostLobby(hooks, s);
  };

  const join = async () => {
    const n = rememberName(name.value);
    if (!n) return (err.textContent = 'Enter your name first.');
    if (!/^\d{4}$/.test(pin.value)) return (err.textContent = 'Enter the 4-digit PIN from your host.');
    err.textContent = 'KNOCKING...';
    const s = new CoopSession();
    let failed = false;
    s.onError = (w) => {
      failed = true;
      fail(w);
    };
    try {
      await s.join(pin.value, n, hero);
    } catch (e) {
      s.leave();
      return fail(String((e as Error).message) === 'no-room' ? 'no-room' : 'timeout');
    }
    if (failed) return;
    scr.remove();
    guestLobby(hooks, s);
  };
}

function hostLobby(hooks: CoopHooks, s: CoopSession) {
  const status = h('div', { class: 'tiny gold' }, '');
  const list = h('div', {});
  const startBtn = h('button', { class: 'px-btn primary', id: 'btn-coop-start', onclick: () => go() }, 'START') as HTMLButtonElement;
  const draw = () => {
    list.replaceChildren(playerList(s));
    startBtn.disabled = s.players.length < 2;
    startBtn.textContent = s.players.length < 2 ? 'WAITING FOR A FRIEND...' : `START · ${s.players.length} HEROES`;
  };
  s.onLobby = draw;
  const scr = hooks.modal('coop-lobby', 'CO-OP LOBBY',
    h('div', { class: 'coop' },
      h('div', { class: 'pin-plate' }, h('div', { class: 'tiny muted' }, 'GAME PIN'), h('div', { class: 'pin', id: 'coop-pin' }, s.pin)),
      h('div', { class: 'row' },
        h('button', { class: 'px-btn', id: 'btn-invite', onclick: () => void shareInvite(s, status) }, 'SEND INVITE'),
        h('button', { class: 'px-btn', onclick: async () => {
          try {
            await navigator.clipboard.writeText(inviteUrl(s.pin));
            status.textContent = 'LINK COPIED';
          } catch {
            status.textContent = inviteUrl(s.pin);
          }
        } }, 'COPY LINK')),
      status,
      list,
      h('div', { class: 'row' }, startBtn, h('button', { class: 'px-btn danger', onclick: () => { s.leave(); scr.remove(); } }, 'LEAVE'))));
  // Closing the lobby with X leaves the room too.
  scr.querySelector('.close')?.addEventListener('click', () => s.leave());
  draw();
  const go = () => {
    if (s.players.length < 2) return;
    s.start(`coop-${s.pin}-${Date.now()}`);
    scr.remove();
    hooks.startHost(s);
  };
}

function guestLobby(hooks: CoopHooks, s: CoopSession) {
  const list = h('div', {});
  const draw = () => list.replaceChildren(playerList(s));
  s.onLobby = draw;
  const scr = hooks.modal('coop-lobby', 'CO-OP LOBBY',
    h('div', { class: 'coop' },
      h('div', { class: 'pin-plate' }, h('div', { class: 'tiny muted' }, 'GAME PIN'), h('div', { class: 'pin' }, s.pin)),
      h('div', { class: 'tiny gold' }, 'You\'re in! Waiting for the host to start...'),
      heroPicker(s.hero, (id) => { s.pick(id); sessionStorage.setItem('bm-hero', id); }),
      list,
      h('div', { class: 'row' }, h('button', { class: 'px-btn danger', onclick: () => { s.leave(); scr.remove(); } }, 'LEAVE'))));
  scr.querySelector('.close')?.addEventListener('click', () => s.leave());
  s.onError = (why) => {
    scr.remove();
    hooks.modal('coop-err', 'CO-OP', h('div', { class: 'small' }, ERRORS[why] ?? 'Disconnected.'));
  };
  s.on('start', () => {
    scr.remove();
    hooks.startGuest(s);
  });
  draw();
}
