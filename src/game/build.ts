/**
 * A run's character build: level, skill ranks, equipped spell slots and the
 * derived stats/modifiers. Pure logic — no rendering — so it is unit tested.
 */
import { LEVEL_GROWTH, PLAYER_BASE, STAT_CAPS } from '../config/balance';
import { CLASSES, type WizardClass } from '../config/classes';
import { DISCIPLINES, NODE_BY_ID, SKILL_NODES, TIER_POINTS } from '../config/skills';
import { SPELLS } from '../config/spells';
import type { DisciplineId, ModKey, Mods, SlotId, SpellId, StatKey, Stats } from '../config/types';

export const SLOT_ORDER: SlotId[] = ['primary', 'secondary', 'q', 'e', 'ult'];

export class Build {
  level = 1;
  points = 0;
  ranks: Record<string, number> = {};
  slots: Record<SlotId, SpellId | null>;
  readonly cls: WizardClass;
  private statsCache: Stats | null = null;
  private modsCache: Mods | null = null;

  constructor(classId = 'battle_mage') {
    this.cls = CLASSES.find((c) => c.id === classId) ?? CLASSES[0];
    this.slots = { primary: this.cls.startingSpell, secondary: null, q: null, e: null, ult: null };
  }

  rank(id: string): number {
    return this.ranks[id] ?? 0;
  }

  pointsIn(disc: DisciplineId): number {
    let n = 0;
    for (const node of SKILL_NODES) if (node.discipline === disc) n += this.rank(node.id);
    return n;
  }

  totalSpent(): number {
    return Object.values(this.ranks).reduce((a, b) => a + b, 0);
  }

  disciplinesInvested(): number {
    return DISCIPLINES.filter((d) => this.pointsIn(d.id) > 0).length;
  }

  canLearn(id: string): { ok: boolean; reason?: string } {
    const node = NODE_BY_ID[id];
    if (!node) return { ok: false, reason: 'Unknown skill' };
    const disc = DISCIPLINES.find((d) => d.id === node.discipline);
    if (!disc?.available) return { ok: false, reason: 'Coming in Phase 2' };
    if (this.rank(id) >= node.maxRank) return { ok: false, reason: 'Max rank' };
    const tier = TIER_POINTS[node.row];
    if (this.pointsIn(node.discipline) < tier) return { ok: false, reason: `Spend ${tier} points in ${disc.name}` };
    const missing = node.requires.filter((r) => this.rank(r) < 1);
    if (missing.length) return { ok: false, reason: `Requires ${missing.map((m) => NODE_BY_ID[m].name).join(', ')}` };
    if (this.points <= 0) return { ok: false, reason: 'No skill points' };
    return { ok: true };
  }

  learn(id: string): boolean {
    if (!this.canLearn(id).ok) return false;
    this.points--;
    this.ranks[id] = this.rank(id) + 1;
    this.invalidate();
    const node = NODE_BY_ID[id];
    if (node.spell && this.ranks[id] === 1) this.autoEquip(node.spell);
    return true;
  }

  private autoEquip(spell: SpellId) {
    const def = SPELLS[spell];
    if (def.kind === 'ultimate') {
      this.slots.ult = spell;
      return;
    }
    if (def.kind === 'bolt') {
      if (this.slots.primary === this.cls.startingSpell) {
        this.slots.primary = spell;
        return;
      }
      if (!this.slots.secondary) {
        this.slots.secondary = spell;
        return;
      }
      return;
    }
    for (const s of ['q', 'e', 'secondary'] as SlotId[]) {
      if (!this.slots[s]) {
        this.slots[s] = spell;
        return;
      }
    }
  }

  /** Is this spell learned (or the class's free starting spell)? */
  knows(spell: SpellId): boolean {
    if (spell === this.cls.startingSpell) return true;
    return SKILL_NODES.some((n) => n.spell === spell && this.rank(n.id) > 0);
  }

  spellRank(spell: SpellId): number {
    if (spell === this.cls.startingSpell) return 1;
    const node = SKILL_NODES.find((n) => n.spell === spell);
    return node ? this.rank(node.id) : 0;
  }

  /** Equip a known spell into a slot; swaps if it was in another slot. */
  equip(spell: SpellId, slot: SlotId): boolean {
    if (!this.knows(spell)) return false;
    const def = SPELLS[spell];
    if ((slot === 'ult') !== (def.kind === 'ultimate')) return false;
    const from = SLOT_ORDER.find((s) => this.slots[s] === spell);
    const displaced = this.slots[slot];
    this.slots[slot] = spell;
    if (from && from !== slot) this.slots[from] = slot === 'primary' && !displaced ? null : displaced;
    if (!this.slots.primary) this.slots.primary = this.cls.startingSpell;
    return true;
  }

  knownSpells(): SpellId[] {
    const out: SpellId[] = [this.cls.startingSpell];
    for (const n of SKILL_NODES) if (n.spell && this.rank(n.id) > 0) out.push(n.spell);
    return out;
  }

  addLevel(): void {
    this.level++;
    this.points++;
    this.invalidate();
  }

  invalidate(): void {
    this.statsCache = null;
    this.modsCache = null;
  }

  stats(): Stats {
    if (this.statsCache) return this.statsCache;
    const s: Stats = { ...PLAYER_BASE };
    const add = (part: Partial<Stats>, times = 1) => {
      for (const [k, v] of Object.entries(part)) s[k as StatKey] += (v as number) * times;
    };
    add(this.cls.statBonus);
    add(LEVEL_GROWTH, this.level - 1);
    for (const node of SKILL_NODES) {
      const r = this.rank(node.id);
      if (r && node.stats) add(node.stats, r);
    }
    for (const [k, cap] of Object.entries(STAT_CAPS)) {
      s[k as StatKey] = Math.min(s[k as StatKey], cap as number);
    }
    this.statsCache = s;
    return s;
  }

  mods(): Mods {
    if (this.modsCache) return this.modsCache;
    const m: Mods = {};
    for (const node of SKILL_NODES) {
      const r = this.rank(node.id);
      if (!r || !node.mods) continue;
      for (const [k, v] of Object.entries(node.mods)) m[k as ModKey] = (m[k as ModKey] ?? 0) + (v as number) * r;
    }
    this.modsCache = m;
    return m;
  }

  mod(key: ModKey): number {
    return this.mods()[key] ?? 0;
  }
}
