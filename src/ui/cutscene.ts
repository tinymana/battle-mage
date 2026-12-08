/**
 * Story cutscenes: painted panels with a slow pan, a typewriter caption, tap/click/any key to advance, SKIP to leave.
 * Plays over everything in the HTML layer; the game is paused by the caller.
 */
export type CutsceneId = 'intro' | 'king' | 'mothership' | 'ending';

interface Panel {
  img: string;
  text: string;
  /** Ken Burns move: start/end scale and pan (percent). */
  from?: [number, number, number];
  to?: [number, number, number];
}

export const CUTSCENES: Record<CutsceneId, { title: string; panels: Panel[] }> = {
  intro: {
    title: 'THE STAR THAT FELL',
    panels: [
      { img: 'star', text: 'One night, a star fell over the kingdom.', from: [1.05, 0, 2], to: [1.18, -3, -1] },
      { img: 'impact', text: 'It struck the forest beyond the castle walls. The guards watched the sky burn green.', from: [1.15, 2, 0], to: [1.04, -1, 0] },
      { img: 'villagers', text: 'By morning every eye in the kingdom glowed purple. The King outlawed magic and sent his armies after the last free Battle Mage.', from: [1.04, 0, 0], to: [1.16, 0, -2] },
    ],
  },
  king: {
    title: 'THE KING HAS FALLEN',
    panels: [
      { img: 'king_fallen', text: 'The Mad King falls. For one moment, his eyes clear...', from: [1.04, 0, 0], to: [1.18, -4, 1] },
      { img: 'crater', text: '...and something pink and many-eyed slides off his skull and back toward the crash site. The ground splits open. Its brood is waking.', from: [1.18, 0, 2], to: [1.04, 0, -1] },
    ],
  },
  mothership: {
    title: 'IT WAS NEVER A STAR',
    panels: [
      { img: 'rock_cracks', text: 'Out in the forest, the fallen star begins to glow.', from: [1.04, 0, 0], to: [1.16, 0, 1] },
      { img: 'ship_hatches', text: 'It was never a star. It was an egg.', from: [1.16, 0, 0], to: [1.04, 0, 0] },
      { img: 'armada', text: 'THE MOTHERSHIP rises over the castle, and the sky fills with its fleet.', from: [1.04, 2, 0], to: [1.16, -3, 1] },
    ],
  },
  ending: {
    title: 'DAWN',
    panels: [
      { img: 'ship_explodes', text: 'Your magic tears through its heart. The Mothership breaks apart and burns across the sky.', from: [1.04, 0, 0], to: [1.2, 1, 2] },
      { img: 'dawn', text: 'At dawn the madness lifts. Families find each other in the castle yard. The kingdom is free... but the brood still crawls out of the cracks. How far can you go?', from: [1.16, 0, 0], to: [1.04, 0, 0] },
    ],
  },
};

let playing = false;

export function isCutscenePlaying(): boolean {
  return playing;
}

export function playCutscene(id: CutsceneId, onDone: () => void): void {
  if (playing) return;
  playing = true;
  const scene = CUTSCENES[id];
  const root = document.createElement('div');
  root.id = 'cutscene';
  root.innerHTML = `
    <div class="cs-stage"><img class="cs-img" alt=""><img class="cs-img cs-next" alt=""></div>
    <div class="cs-bars"></div>
    <div class="cs-title"></div>
    <div class="cs-box"><div class="cs-text"></div><div class="cs-more">▼</div></div>
    <button class="px-btn small cs-skip">SKIP ▶▶</button>`;
  document.body.append(root);
  const imgs = root.querySelectorAll<HTMLImageElement>('.cs-img');
  const text = root.querySelector('.cs-text') as HTMLElement;
  const more = root.querySelector('.cs-more') as HTMLElement;
  const title = root.querySelector('.cs-title') as HTMLElement;
  title.textContent = scene.title;
  // Warm the cache so panels swap without a flash.
  for (const p of scene.panels) new Image().src = `assets/story/${p.img}.webp`;

  let i = -1;
  let front = 0;
  let typer = 0;
  let full = '';
  let shown = 0;

  const finish = () => {
    if (!playing) return;
    playing = false;
    window.clearInterval(typer);
    window.removeEventListener('keydown', onKey, true);
    root.classList.add('out');
    window.setTimeout(() => root.remove(), 450);
    onDone();
  };

  const show = (n: number) => {
    i = n;
    if (i >= scene.panels.length) return finish();
    const p = scene.panels[i];
    const img = imgs[front ^ 1];
    const [s0, x0, y0] = p.from ?? [1.04, 0, 0];
    const [s1, x1, y1] = p.to ?? [1.14, 0, 0];
    img.style.transition = 'none';
    img.style.transform = `scale(${s0}) translate(${x0}%, ${y0}%)`;
    img.src = `assets/story/${p.img}.webp`;
    void img.offsetWidth;
    img.style.transition = 'transform 9s linear, opacity 0.7s ease';
    img.style.transform = `scale(${s1}) translate(${x1}%, ${y1}%)`;
    img.classList.add('on');
    imgs[front].classList.remove('on');
    front ^= 1;
    if (i === 0) title.classList.add('show');
    else title.classList.remove('show');
    full = p.text;
    shown = 0;
    text.textContent = '';
    more.classList.remove('show');
    window.clearInterval(typer);
    typer = window.setInterval(() => {
      shown = Math.min(full.length, shown + 2);
      text.textContent = full.slice(0, shown);
      if (shown >= full.length) {
        window.clearInterval(typer);
        more.classList.add('show');
      }
    }, 28);
  };

  const advance = () => {
    if (shown < full.length) {
      // First tap finishes the line, the next one turns the page.
      shown = full.length;
      text.textContent = full;
      window.clearInterval(typer);
      more.classList.add('show');
    } else show(i + 1);
  };

  const onKey = (e: KeyboardEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (e.key === 'Escape') finish();
    else advance();
  };
  window.addEventListener('keydown', onKey, true);
  root.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('.cs-skip')) return;
    advance();
  });
  root.querySelector('.cs-skip')!.addEventListener('click', finish);
  // Controller: any face button advances.
  let padWas = true;
  const poll = () => {
    if (!playing) return;
    const pad = navigator.getGamepads?.().find((p) => p);
    const down = !!pad && pad.buttons.slice(0, 4).some((b) => b?.pressed);
    if (down && !padWas) advance();
    if (pad?.buttons[9]?.pressed) finish();
    padWas = down;
    requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
  window.setTimeout(() => show(0), 60);
}
