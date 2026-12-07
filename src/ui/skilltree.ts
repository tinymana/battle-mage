/**
 * Skill tree screen: disciplines as tabs, 12 nodes on a 3x4 grid with
 * prerequisite lines, a detail panel with ranks and numerical effects,
 * spell equipping, and a full attribute sheet.
 */
import { audio } from '../audio/audio';
import { iconUrl } from '../art/textures';
import { STAT_INFO } from '../config/balance';
import { DISCIPLINES, MOD_TEXT, NODE_BY_ID, SKILL_NODES, TIER_POINTS, type SkillNode } from '../config/skills';
import { SPELLS, spellDamage } from '../config/spells';
import type { DisciplineId, SlotId, StatKey, Stats } from '../config/types';
import { Build, SLOT_ORDER } from '../game/build';
import { h } from './dom';

const KIND_COLOR: Record<string, string> = { active: '#6ad8ff', passive: '#7aff8a', modifier: '#ff9af0', ultimate: '#ffc83d' };
const SLOT_LABEL: Record<SlotId, string> = { primary: 'PRIMARY', secondary: '2ND', q: 'Q', e: 'E', ult: 'ULT' };

export function fmtStat(key: StatKey, v: number): string {
  const f = STAT_INFO[key].fmt;
  if (f === 'pct') return `${Math.round(v * 100)}%`;
  if (f === 'mult') return `${Math.round(v * 100)}%`;
  if (f === 'rate') return `${v.toFixed(1)}/s`;
  return `${Math.round(v * 10) / 10}`;
}

function fmtDelta(key: StatKey, v: number): string {
  const f = STAT_INFO[key].fmt;
  const sign = v >= 0 ? '+' : '';
  if (f === 'pct' || f === 'mult') return `${sign}${Math.round(v * 100)}% ${STAT_INFO[key].label}`;
  if (f === 'rate') return `${sign}${v.toFixed(1)}/s ${STAT_INFO[key].label}`;
  return `${sign}${Math.round(v * 10) / 10} ${STAT_INFO[key].label}`;
}

export function effectLines(node: SkillNode, rank: number): string[] {
  if (rank <= 0) return [];
  const out: string[] = [];
  if (node.spell) {
    const d = SPELLS[node.spell];
    out.push(`${d.name}: ${Math.round(spellDamage(d, rank))} damage${d.kind === 'bolt' ? ` · ${d.rate}/s` : ` · ${d.cooldown}s cooldown`} · ${d.manaCost} mana`);
  }
  if (node.stats) for (const [k, v] of Object.entries(node.stats)) out.push(fmtDelta(k as StatKey, (v as number) * rank));
  if (node.mods) for (const k of Object.keys(node.mods)) if (MOD_TEXT[k]) out.push(MOD_TEXT[k](rank));
  return out;
}

export interface SkillTreeOpts {
  readOnly: boolean;
  onClose: () => void;
  onChange?: () => void;
}

export class SkillTreeView {
  readonly el: HTMLElement;
  private build: Build = new Build();
  private opts: SkillTreeOpts = { readOnly: true, onClose: () => {} };
  private disc: DisciplineId = 'fire';
  private selected: string | null = null;
  private view: 'tree' | 'stats' = 'tree';

  constructor() {
    this.el = h('div', { id: 'skills', class: 'screen dim hidden' });
    window.addEventListener('resize', () => {
      if (!this.el.classList.contains('hidden')) this.drawLines();
    });
  }

  open(build: Build, opts: SkillTreeOpts): void {
    this.build = build;
    this.opts = opts;
    this.view = 'tree';
    // Jump to the first tab where something can be learned.
    if (!opts.readOnly && build.points > 0) {
      const can = SKILL_NODES.find((n) => build.canLearn(n.id).ok);
      if (can && !this.selected) this.disc = can.discipline;
    }
    this.el.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.el.classList.add('hidden');
    this.opts.onClose();
  }

  get isOpen(): boolean {
    return !this.el.classList.contains('hidden');
  }

  private render() {
    const b = this.build;
    const ro = this.opts.readOnly;
    const tabs = h('div', { class: 'sk-tabs' });
    for (const d of DISCIPLINES) {
      const pts = b.pointsIn(d.id);
      tabs.append(
        h('button', {
          class: `sk-tab ${this.view === 'tree' && d.id === this.disc ? 'sel' : ''} ${d.available ? '' : 'locked'}`,
          style: `color:${d.available ? d.color : ''}`,
          onclick: () => {
            audio.sfx('ui_click');
            this.disc = d.id;
            this.view = 'tree';
            this.selected = null;
            this.render();
          },
        }, `${d.name.toUpperCase()}${pts ? ` ${pts}` : ''}`),
      );
    }
    tabs.append(h('button', { class: `sk-tab ${this.view === 'stats' ? 'sel' : ''}`, onclick: () => { audio.sfx('ui_click'); this.view = 'stats'; this.render(); } }, 'STATS'));

    const head = h('div', { class: 'sk-head' },
      h('h2', { class: 'title' }, 'SKILL TREE'),
      ro ? h('span', { class: 'tiny muted' }, 'Earn skill points by levelling up during a run.') : h('span', { class: 'sk-points' }, `POINTS: ${b.points}`),
    );
    const closeBtn = h('button', { class: 'px-btn close', 'aria-label': 'Close', onclick: () => { audio.sfx('ui_back'); this.close(); } }, 'X');
    const modal = h('div', { class: 'modal panel' }, closeBtn, head, tabs);

    if (this.view === 'stats') modal.append(this.renderStats());
    else modal.append(this.renderTree());

    if (!ro) modal.append(this.renderLoadout());
    this.el.replaceChildren(modal);
    if (this.view === 'tree') requestAnimationFrame(() => this.drawLines());
  }

  private renderTree(): HTMLElement {
    const b = this.build;
    const disc = DISCIPLINES.find((d) => d.id === this.disc)!;
    const grid = h('div', { class: 'sk-grid', style: `--disc:${disc.color}` });
    grid.append(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    for (let row = 0; row < 4; row++) {
      grid.append(h('div', { class: 'sk-tier', style: `top:${row * 25 + 8}%` }, `T${row + 1}`, h('br'), `${TIER_POINTS[row]}pt`));
    }
    const nodes = SKILL_NODES.filter((n) => n.discipline === this.disc);
    if (!nodes.length) {
      for (let i = 0; i < 12; i++) {
        grid.append(h('div', { class: 'node locked', style: `grid-column:${(i % 3) + 1};grid-row:${Math.floor(i / 3) + 1}` }, h('span', { class: 'nm' }, '?')));
      }
    }
    for (const n of nodes) {
      const r = b.rank(n.id);
      const can = b.canLearn(n.id).ok;
      const cls = ['node', `${n.kind}-k`, r > 0 ? 'learned' : '', r >= n.maxRank ? 'maxed' : '', can && !this.opts.readOnly ? 'avail' : '', this.selected === n.id ? 'sel' : '', !disc.available ? 'locked' : ''].join(' ');
      const icon = n.spell ? h('img', { src: iconUrl(n.spell), alt: '' }) : null;
      grid.append(
        h('button', {
          class: cls, 'data-node': n.id, style: `grid-column:${n.col + 1};grid-row:${n.row + 1}`,
          onclick: () => { audio.sfx('ui_click'); this.selected = n.id; this.render(); },
        }, icon, h('span', { class: 'nm' }, n.name.toUpperCase()), h('span', { class: 'rk' }, `${r}/${n.maxRank}`)),
      );
    }
    const wrap = h('div', { class: 'sk-grid-wrap' }, grid);
    return h('div', { class: 'sk-body' }, wrap, this.renderDetail(disc.blurb));
  }

  private renderDetail(blurb: string): HTMLElement {
    const b = this.build;
    const box = h('div', { class: 'sk-detail' });
    const n = this.selected ? NODE_BY_ID[this.selected] : null;
    if (!n || n.discipline !== this.disc) {
      const d = DISCIPLINES.find((x) => x.id === this.disc)!;
      box.append(h('h3', { style: `color:${d.color}` }, d.name.toUpperCase()), h('div', {}, blurb));
      box.append(h('div', { class: 'muted' }, 'Tap a node to see its effects. Every discipline mixes active spells, passive bonuses and spell modifiers. Rows unlock as you invest points in that discipline. Investing in several disciplines powers up the Battle Mage passive (Arcane Versatility).'));
      if (!d.available) box.append(h('div', { class: 'req' }, 'This discipline arrives in Phase 2.'));
      return box;
    }
    const r = b.rank(n.id);
    box.append(
      h('h3', {}, n.name),
      h('div', {}, h('span', { class: 'kind-badge', style: `color:${KIND_COLOR[n.kind]}` }, n.kind.toUpperCase()), `RANK ${r}/${n.maxRank}`),
      h('div', {}, n.desc),
    );
    if (n.spell) box.append(h('div', { class: 'muted' }, SPELLS[n.spell].desc));
    const cur = effectLines(n, r);
    const next = r < n.maxRank ? effectLines(n, r + 1) : [];
    if (cur.length) {
      box.append(h('div', { class: 'tiny gold' }, 'CURRENT'));
      for (const l of cur) box.append(h('div', { class: 'eff' }, l));
    }
    if (next.length) {
      box.append(h('div', { class: 'tiny gold' }, r ? 'NEXT RANK' : 'RANK 1'));
      for (const l of next) box.append(h('div', { class: 'eff next' }, l));
    }
    // Requirements.
    const tier = TIER_POINTS[n.row];
    const reqs: string[] = [];
    if (tier) reqs.push(`${b.pointsIn(n.discipline) >= tier ? '+' : 'x'} ${tier} points in ${DISCIPLINES.find((d) => d.id === n.discipline)!.name} (${b.pointsIn(n.discipline)})`);
    for (const id of n.requires) reqs.push(`${b.rank(id) > 0 ? '+' : 'x'} ${NODE_BY_ID[id].name}`);
    if (reqs.length) {
      box.append(h('div', { class: 'tiny gold' }, 'REQUIRES'));
      for (const l of reqs) box.append(h('div', { class: l.startsWith('+') ? 'eff' : 'req' }, l));
    }
    if (!this.opts.readOnly) {
      const can = b.canLearn(n.id);
      box.append(
        h('button', {
          class: 'px-btn primary small', disabled: !can.ok,
          onclick: () => {
            if (b.learn(n.id)) {
              audio.sfx('skill_learn');
              this.opts.onChange?.();
              this.render();
            }
          },
        }, can.ok ? (r ? 'RANK UP (1 PT)' : 'LEARN (1 PT)') : can.reason ?? 'LOCKED'),
      );
      if (n.spell && r > 0 && SPELLS[n.spell].kind !== 'ultimate') {
        const row = h('div', { class: 'row', style: 'flex-wrap:wrap' }, h('span', { class: 'tiny' }, 'EQUIP:'));
        for (const slot of ['primary', 'secondary', 'q', 'e'] as SlotId[]) {
          const on = b.slots[slot] === n.spell;
          row.append(h('button', {
            class: `px-btn small ${on ? 'primary' : ''}`, style: 'width:auto;flex:1;min-width:60px',
            onclick: () => { b.equip(n.spell!, slot); audio.sfx('ui_click'); this.opts.onChange?.(); this.render(); },
          }, SLOT_LABEL[slot]));
        }
        box.append(row);
      }
    }
    return box;
  }

  private renderLoadout(): HTMLElement {
    const b = this.build;
    const row = h('div', { class: 'loadout' }, h('span', { class: 'gold' }, 'LOADOUT'));
    for (const s of SLOT_ORDER) {
      const sp = b.slots[s];
      row.append(h('div', { class: 'ld-slot' }, sp ? h('img', { src: iconUrl(sp), alt: '' }) : null, `${SLOT_LABEL[s]}: ${sp ? SPELLS[sp].name : '—'}`));
    }
    return row;
  }

  private renderStats(): HTMLElement {
    const st: Stats = this.build.stats();
    const grid = h('div', { class: 'stats-grid' });
    for (const k of Object.keys(STAT_INFO) as StatKey[]) {
      grid.append(h('div', { title: STAT_INFO[k].help }, h('span', {}, STAT_INFO[k].label), h('b', { class: 'gold' }, fmtStat(k, st[k]))));
    }
    const box = h('div', { class: 'scroll', style: 'flex:1;min-height:0' }, grid);
    box.append(h('div', { class: 'tiny muted', style: 'margin-top:8px' }, `Level ${this.build.level} ${this.build.cls.name}. Passive — ${this.build.cls.passiveName}: ${this.build.cls.passiveDesc} (currently +${Math.round(this.build.disciplinesInvested() * 6)}%)`));
    return box;
  }

  private drawLines() {
    const grid = this.el.querySelector('.sk-grid') as HTMLElement | null;
    const svg = grid?.querySelector('svg');
    if (!grid || !svg) return;
    const gr = grid.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${gr.width} ${gr.height}`);
    svg.innerHTML = '';
    const disc = DISCIPLINES.find((d) => d.id === this.disc)!;
    for (const n of SKILL_NODES.filter((x) => x.discipline === this.disc)) {
      const to = grid.querySelector(`[data-node="${n.id}"]`) as HTMLElement | null;
      if (!to) continue;
      for (const req of n.requires) {
        const from = grid.querySelector(`[data-node="${req}"]`) as HTMLElement | null;
        if (!from) continue;
        const a = from.getBoundingClientRect();
        const c = to.getBoundingClientRect();
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', String(a.left + a.width / 2 - gr.left));
        line.setAttribute('y1', String(a.bottom - gr.top));
        line.setAttribute('x2', String(c.left + c.width / 2 - gr.left));
        line.setAttribute('y2', String(c.top - gr.top));
        const lit = this.build.rank(req) > 0;
        line.setAttribute('stroke', lit ? disc.color : '#4a3a6a');
        line.setAttribute('stroke-width', '3');
        line.setAttribute('stroke-dasharray', lit ? '' : '4 3');
        svg.append(line);
      }
    }
  }
}
