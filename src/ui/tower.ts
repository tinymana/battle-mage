/**
 * Phase 3 menus: the hero picker, the Wizard Tower (heroes, upgrades, spellbook + fusions, achievements,
 * career) and achievement toasts.
 */
import { audio } from '../audio/audio';
import { iconUrl } from '../art/textures';
import { ACHIEVEMENTS } from '../config/achievements';
import { CLASSES, type WizardClass } from '../config/classes';
import { ELEMENT_NAMES, FUSIONS } from '../config/fusions';
import { titleFor, TITLES } from '../config/titles';
import { POSTERS, posterOwned, posterProgress, postersCompletedBy } from '../config/posters';
import { nextPerkCost, perkRank, perkSpent, PERKS } from '../config/perks';
import { SPELLS } from '../config/spells';
import { buyHero, buyPerk, grantAchievements, heroOwned, refundPerks } from '../core/progress';
import { loadSave, writeSave, type SaveData } from '../core/save';
import type { AchievementToast } from './bus';
import { fmtNum, fmtTime, h } from './dom';

export const HERO_PORTRAIT: Record<string, string> = {
  battle_mage: 'assets/portraits/hero_mage.png',
  wizard: 'assets/portraits/hero_wizard.png',
  ranger: 'assets/portraits/hero_ranger.png',
  knight: 'assets/portraits/hero_knight.png',
  necromancer: 'assets/portraits/hero_necro.png',
};

/** Little essence gem (the pixel font has no symbol for it). */
const gem = () => h('i', { class: 'gem' });

// ───────── toasts ─────────
let toastBox: HTMLElement | null = null;
export function achievementToast(a: AchievementToast | { name: string; desc: string; tier: 'bronze' | 'silver' | 'gold'; essence: number; hero?: string; title?: string }): void {
  if (!toastBox || !toastBox.isConnected) {
    toastBox = h('div', { id: 'ach-toasts' });
    document.body.append(toastBox);
  }
  const t = h('div', { class: `ach-toast t-${a.tier}` },
    h('div', { class: 'ach-medal' }),
    h('div', { class: 'ach-body' },
      h('div', { class: 'ach-head' }, 'title' in a && a.title ? a.title : 'ACHIEVEMENT'),
      h('div', { class: 'ach-name' }, a.name.toUpperCase()),
      h('div', { class: 'ach-desc' }, a.desc),
      h('div', { class: 'ach-reward' }, a.essence ? `+${fmtNum(a.essence)} ESSENCE` : '', a.hero ? h('span', { class: 'ach-hero' }, ` · NEW HERO: ${a.hero.toUpperCase()}`) : null, 'id' in a && postersCompletedBy(a.id, loadSave().achievements).length ? h('span', { class: 'ach-hero' }, postersCompletedBy(a.id, loadSave().achievements).some((p) => p.legendary) ? ' · LEGENDARY POSTER!' : ' · NEW POSTER') : null),
    ),
  );
  toastBox.append(t);
  setTimeout(() => t.classList.add('out'), a.hero ? 6500 : 4800);
  setTimeout(() => t.remove(), a.hero ? 7200 : 5500);
}

/** Credit an old save for what it already did (run once at start-up). */
export function retroAchievements(): void {
  const save = loadSave();
  const got = grantAchievements(save);
  if (!got.length) return;
  writeSave(save);
  const heroes = got.filter((g) => g.hero).map((g) => CLASSES.find((c) => c.id === g.hero)?.name ?? g.hero!);
  if (got.length <= 2) {
    for (const g of got) achievementToast({ ...g.achievement, hero: g.hero ? CLASSES.find((c) => c.id === g.hero)?.name : undefined });
    return;
  }
  const ess = got.reduce((n, g) => n + g.achievement.essence, 0);
  achievementToast({
    title: 'WELCOME BACK', name: `${got.length} ACHIEVEMENTS EARNED`, desc: 'For everything you did before the Wizard Tower opened.',
    tier: 'gold', essence: ess, hero: heroes.length ? heroes.join(', ') : undefined,
  });
}

// ───────── hero cards ─────────
function heroCard(c: WizardClass, save: SaveData, selected: boolean, onPick: () => void, onBuy: () => void, big = false): HTMLElement {
  const owned = heroOwned(save, c.id);
  const card = h('div', { class: `hero-tile ${selected ? 'sel' : ''} ${owned ? '' : 'locked'} ${big ? 'big' : ''}`, 'data-hero': c.id },
    h('img', { src: HERO_PORTRAIT[c.id], alt: c.name, loading: 'lazy' }),
    h('div', { class: 'hp-name' }, c.name.toUpperCase()),
  );
  if (owned) card.addEventListener('click', () => { audio.sfx('ui_click'); onPick(); });
  else if (c.unlock) {
    const can = save.career.essence >= c.unlock.essence;
    card.append(
      h('div', { class: 'hp-lock' }, c.unlock.hint),
      h('button', { class: `px-btn tiny-btn ${can ? 'primary' : ''}`, disabled: !can, 'data-buy': c.id, onclick: (e: Event) => { e.stopPropagation(); onBuy(); } }, fmtNum(c.unlock.essence), gem()),
    );
  }
  if (big) card.append(h('div', { class: 'hp-info' },
    h('div', { class: 'gold' }, `${c.passiveName.toUpperCase()}`),
    h('div', {}, c.passiveDesc),
    h('div', { class: 'muted' }, `Starts with ${SPELLS[c.startingSpell].name}. ${c.blurb}`)));
  return card;
}

/** The hero row in CHOOSE YOUR TRIAL. Calls onChange when the selection changes. */
export function heroPicker(onChange: (id: string) => void): HTMLElement {
  const wrap = h('div', { class: 'hero-picker' });
  const render = () => {
    const save = loadSave();
    if (!heroOwned(save, save.hero)) save.hero = 'battle_mage';
    const cls = CLASSES.find((c) => c.id === save.hero) ?? CLASSES[0];
    const row = h('div', { class: 'hero-tile-row' });
    for (const c of CLASSES) {
      row.append(heroCard(c, save, c.id === save.hero, () => {
        const s = loadSave();
        s.hero = c.id;
        writeSave(s);
        onChange(c.id);
        render();
      }, () => {
        const s = loadSave();
        if (!buyHero(s, c.id)) return;
        s.hero = c.id;
        grantAchievements(s).forEach((g) => achievementToast({ ...g.achievement }));
        writeSave(s);
        audio.sfx('level_up');
        onChange(c.id);
        render();
      }));
    }
    wrap.replaceChildren(row,
      h('div', { class: 'tiny hero-desc' }, h('span', { class: 'gold' }, `${cls.name.toUpperCase()} · ${cls.passiveName.toUpperCase()}: `), cls.passiveDesc, h('span', { class: 'muted' }, ` Starts with ${SPELLS[cls.startingSpell].name}.`)),
      h('div', { class: 'tiny muted' }, `ARCANE ESSENCE: ${fmtNum(save.career.essence)} `, gem()));
  };
  render();
  return wrap;
}

// ───────── the Wizard Tower ─────────
type Tab = 'heroes' | 'upgrades' | 'spellbook' | 'achievements' | 'posters' | 'career';
const TABS: [Tab, string][] = [['heroes', 'HEROES'], ['upgrades', 'UPGRADES'], ['spellbook', 'SPELLBOOK'], ['achievements', 'ACHIEVEMENTS'], ['posters', 'POSTERS'], ['career', 'CAREER']];

export function towerBody(start: Tab = 'heroes'): HTMLElement {
  const root = h('div', { class: 'tower' });
  let tab: Tab = start;
  const render = () => {
    const save = loadSave();
    const tabs = h('div', { class: 'tabs' }, ...TABS.map(([k, label]) => h('button', { class: `px-btn tab ${k === tab ? 'sel' : ''}`, 'data-tab': k, onclick: () => { tab = k; audio.sfx('ui_click'); render(); } }, label)));
    const head = h('div', { class: 'small gold tower-ess' }, `ARCANE ESSENCE: ${fmtNum(save.career.essence)} `, gem());
    root.replaceChildren(head, tabs, h('div', { class: 'scroll tower-page', style: 'max-height:62vh' }, ...page(tab, save, render)));
  };
  render();
  return root;
}

function page(tab: Tab, save: SaveData, rerender: () => void): (HTMLElement | string)[] {
  const done = (ok: boolean) => {
    if (!ok) return;
    grantAchievements(save).forEach((g) => achievementToast({ ...g.achievement, hero: g.hero ? CLASSES.find((c) => c.id === g.hero)?.name : undefined }));
    writeSave(save);
    audio.sfx('level_up');
    rerender();
  };
  switch (tab) {
    case 'heroes': {
      const grid = h('div', { class: 'hero-grid' });
      for (const c of CLASSES) grid.append(heroCard(c, save, save.hero === c.id, () => { save.hero = c.id; writeSave(save); rerender(); }, () => done(buyHero(save, c.id)), true));
      return [h('div', { class: 'tiny muted' }, 'Unlock a hero by earning their achievement, or buy them outright with essence. Tap a hero to pick them for your next run. In online co-op, friends can play any hero.'), grid];
    }
    case 'upgrades': {
      const list = h('div', { class: 'perk-list' });
      for (const p of PERKS) {
        const r = perkRank(save.perks, p.id);
        const cost = nextPerkCost(save.perks, p.id);
        list.append(h('div', { class: 'perk', 'data-perk': p.id },
          h('img', { class: 'perk-ic', src: `assets/icons/perk_${p.id}.png`, alt: '' }),
          h('div', { class: 'perk-text' }, h('div', { class: 'gold' }, p.name.toUpperCase()), h('div', { class: 'tiny' }, p.desc),
            h('div', { class: 'pips' }, ...p.costs.map((_, i) => h('span', { class: `pip ${i < r ? 'on' : ''}` })))),
          cost === null
            ? h('div', { class: 'tiny gold' }, 'MAX')
            : h('button', { class: `px-btn tiny-btn ${save.career.essence >= cost ? 'primary' : ''}`, disabled: save.career.essence < cost, onclick: () => done(buyPerk(save, p.id)) }, fmtNum(cost), gem()),
        ));
      }
      const spent = perkSpent(save.perks);
      return [
        h('div', { class: 'tiny muted' }, 'Permanent upgrades for every solo and co-op run. Small on purpose: skill still decides how far you get. Upgrades are switched off in the daily challenge.'),
        list,
        spent ? h('button', { class: 'px-btn tiny-btn', style: 'margin-top:8px', onclick: () => { if (confirm(`Refund all upgrades for ${fmtNum(spent)} essence?`)) { refundPerks(save); writeSave(save); audio.sfx('ui_back'); rerender(); } } }, `REFUND ALL (${fmtNum(spent)})`) : '',
      ];
    }
    case 'spellbook': {
      const fus = h('div', { class: 'fusion-grid' });
      for (const f of FUSIONS) {
        const found = save.spellbook.fusions.includes(f.id);
        fus.append(h('div', { class: `fusion ${found ? 'found' : ''}`, style: found ? `border-color:#${f.color.toString(16).padStart(6, '0')}` : '' },
          h('img', { class: 'fusion-ic', src: `assets/icons/fusion_${f.id}.png`, alt: '' }),
          h('div', { class: found ? 'gold' : 'muted' }, found ? f.name.toUpperCase() : '???'),
          h('div', { class: 'tiny' }, `${ELEMENT_NAMES[f.mark]} then ${ELEMENT_NAMES[f.trigger]}`),
          found ? h('div', { class: 'tiny muted' }, f.desc) : null));
      }
      const spells = h('div', { class: 'spell-icons' });
      for (const id of save.spellbook.spellsLearned) {
        const d = SPELLS[id as keyof typeof SPELLS];
        if (d) spells.append(h('div', { class: 'spell-ic', title: d.name }, h('img', { src: iconUrl(id), alt: d.name }), h('span', {}, d.name)));
      }
      return [
        h('div', { class: 'tiny gold' }, `SPELL FUSIONS · ${save.spellbook.fusions.length}/${FUSIONS.length}`),
        h('div', { class: 'tiny muted' }, 'Every spell hit marks an enemy with its element for a moment. Hit a marked enemy with a second element to set off a fusion. You need a spell of each element in your build.'),
        fus,
        h('div', { class: 'tiny gold', style: 'margin-top:10px' }, 'SPELLS LEARNED'),
        save.spellbook.spellsLearned.length ? spells : h('div', { class: 'tiny' }, 'Learn spells during a run to record them here.'),
        h('div', { class: 'tiny gold', style: 'margin-top:10px' }, 'EQUIPMENT COLLECTION'),
        h('div', { class: 'tiny' }, save.collection.length ? save.collection.map((k) => k.replace(/_/g, ' ')).join(' · ') : 'Legendaries you find are recorded here.'),
      ];
    }
    case 'achievements': {
      const list = h('div', { class: 'ach-list' });
      for (const a of ACHIEVEMENTS) {
        const got = save.achievements.includes(a.id);
        list.append(h('div', { class: `ach-row t-${a.tier} ${got ? 'got' : ''}`, 'data-ach': a.id },
          h('div', { class: 'ach-medal' }),
          h('div', { class: 'ach-body' }, h('div', { class: got ? 'gold' : '' }, a.name.toUpperCase()), h('div', { class: 'tiny muted' }, a.desc)),
          h('div', { class: 'tiny gold' }, got ? 'DONE' : String(a.essence), got ? null : gem())));
      }
      return [h('div', { class: 'tiny gold' }, `${save.achievements.length}/${ACHIEVEMENTS.length} EARNED`), list];
    }
    case 'posters': {
      const grids = { arcade: h('div', { class: 'poster-grid' }), legendary: h('div', { class: 'poster-grid' }) };
      let owned = 0;
      for (const p of POSTERS) {
        const grid = p.legendary ? grids.legendary : grids.arcade;
        const got = posterOwned(p, save.achievements);
        if (got) owned++;
        const [done, of] = posterProgress(p, save.achievements);
        grid.append(h('button', { class: `poster-card ${got ? 'got' : 'locked'} ${p.legendary ? 'legendary' : ''}`, type: 'button', 'data-poster': p.id, disabled: !got, onclick: () => { audio.sfx('ui_click'); posterView(p.img, p.name); } },
          h('img', { src: p.thumb, alt: got ? p.name : '', loading: 'lazy' }),
          h('div', { class: 'poster-cap' },
            h('div', { class: got ? 'gold' : '' }, got ? p.name.toUpperCase() : p.legendary ? 'LEGENDARY' : 'LOCKED'),
            got ? null : h('div', { class: 'tiny muted' }, p.hint),
            !got && of > 1 ? h('div', { class: 'tiny gold' }, `${done}/${of}`) : null)));
      }
      return [h('div', { class: 'tiny gold' }, `${owned}/${POSTERS.length} COLLECTED`), h('div', { class: 'tiny muted' }, 'Earn achievements to collect posters. Tap one to see it full size.'),
        h('div', { class: 'small gold poster-head' }, 'ARCADE POSTERS'), grids.arcade,
        h('div', { class: 'small gold poster-head' }, h('span', { class: 'legendary-medal' }), 'LEGENDARY'), h('div', { class: 'tiny muted' }, 'The rarest in the realm. Each one takes the hardest feats in the game.'), grids.legendary];
    }
    case 'career': {
      const c = save.career;
      const best = Math.max(save.records.standard.bestWave, save.records.daily.bestWave);
      const t = titleFor(best);
      const next = TITLES.find((x) => x.wave > best);
      return [h('div', { class: 'wiz-title' }, t ? `TITLE: ${t.title}` : 'NO TITLE YET'), h('div', { class: 'tiny muted' }, next ? `Next: ${next.title} at wave ${next.wave}${t ? '' : '. Titles start once the Mad King falls.'}` : 'You hold the highest title in the realm.'), h('table', { class: 'rec' },
        h('tr', {}, h('th', {}, 'Runs'), h('td', {}, fmtNum(c.runs))),
        h('tr', {}, h('th', {}, 'Enemies defeated'), h('td', {}, fmtNum(c.kills))),
        h('tr', {}, h('th', {}, 'Bosses defeated'), h('td', {}, fmtNum(c.bosses))),
        h('tr', {}, h('th', {}, 'Animals rescued'), h('td', {}, fmtNum(c.rescues))),
        h('tr', {}, h('th', {}, 'Co-op runs'), h('td', {}, fmtNum(c.coopRuns))),
        h('tr', {}, h('th', {}, 'Highest level'), h('td', {}, fmtNum(c.bestLevel))),
        h('tr', {}, h('th', {}, 'Time in battle'), h('td', {}, fmtTime(c.timePlayed))),
        h('tr', {}, h('th', {}, 'Essence earned (all time)'), h('td', {}, fmtNum(c.totalEssence))),
      )];
    }
  }
}

/** Full-screen poster viewer; tap, click, Escape or any pad button closes it. */
export function posterView(src: string, name: string): void {
  const close = () => { box.remove(); window.removeEventListener('keydown', key, true); cancelAnimationFrame(raf); };
  const key = (e: KeyboardEvent) => { e.stopPropagation(); e.preventDefault(); close(); };
  const box = h('div', { class: 'poster-view', role: 'dialog', 'aria-label': name, onclick: close }, h('img', { src, alt: name }), h('div', { class: 'tiny muted poster-close' }, 'TAP TO CLOSE'));
  document.body.append(box);
  window.addEventListener('keydown', key, true);
  // Gamepad: close on a fresh button press (ignore buttons already held when it opened).
  const held = new Set<string>();
  for (const g of navigator.getGamepads?.() ?? []) g?.buttons.forEach((b, i) => { if (b.pressed) held.add(`${g.index}:${i}`); });
  let raf = 0;
  const poll = () => {
    for (const g of navigator.getGamepads?.() ?? []) {
      if (!g) continue;
      for (let i = 0; i < g.buttons.length; i++) {
        const id = `${g.index}:${i}`;
        if (g.buttons[i].pressed) { if (!held.has(id)) return close(); } else held.delete(id);
      }
    }
    raf = requestAnimationFrame(poll);
  };
  raf = requestAnimationFrame(poll);
}
