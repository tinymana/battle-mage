/**
 * A run's character build: level, skill ranks, equipped spell slots and the
 * derived stats/modifiers. Pure logic — no rendering — so it is unit tested.
 */
import { LEVEL_GROWTH, PLAYER_BASE, STAT_CAPS } from '../config/balance';
import { CLASSES, type WizardClass } from '../config/classes';
import { DISCIPLINES, NODE_BY_ID, SKILL_NODES, TIER_POINTS } from '../config/skills';
import { HERO_BOLTS, SPELLS } from '../config/spells';
import type { DisciplineId, ModKey, Mods, SlotId, SpellId, StatKey, Stats } from '../config/types';
import { GEAR_SLOTS, type GearSlot, type Item } from './items';

export const SLOT_ORDER: SlotId[] = ['primary', 'secondary', 'q', 'e', 'ult'];

/** Once every skill is learned, each level-up adds this much max health instead of a skill point. */
export const HEALTH_PER_LEVEL_COMPLETE = 25;

export class Build {
  level = 1;
  points = 0;
  ranks: Record<string, number> = {};
  slots: Record<SlotId, SpellId | null>;
  readonly cls: WizardClass;
  gear: Record<GearSlot, Item | null> = { staff: null, hat: null, robe: null, ring: null, amulet: null };
  bag: Item[] = [];
  /** Permanent Wizard Tower upgrades bought with essence (off in the daily challenge). */
  perks: Partial<Stats> = {};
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
    if (spell === this.cls.startingSpell) return;
    const def = SPELLS[spell];
    if (def.kind === 'ultimate') {
      this.slots.ult = spell;
      return;
    }
    if (def.kind === 'bolt') {
      // Heroes keep their signature bolt on primary; the Battle Mage swaps Magic Missile out.
      if (this.slots.primary === this.cls.startingSpell && !HERO_BOLTS.includes(this.cls.startingSpell)) {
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
    const node = SKILL_NODES.find((n) => n.spell === spell);
    // Hero signature bolts have no skill node: they grow with the hero (rank 2 at level 4, 3 at 7, ...).
    if (HERO_BOLTS.includes(spell)) return 1 + Math.floor((this.level - 1) / 3);
    if (spell === this.cls.startingSpell) return 1 + (node ? this.rank(node.id) : 0);
    return node ? this.rank(node.id) : 0;
  }

  // ───────── equipment ─────────
  /** Equip an item (from the bag or a fresh pickup). The replaced item goes to the bag. */
  equipItem(item: Item): void {
    const old = this.gear[item.slot];
    this.bag = this.bag.filter((b) => b.uid !== item.uid);
    this.gear[item.slot] = item;
    if (old) this.bag.unshift(old);
    this.bag = this.bag.slice(0, 16);
    this.invalidate();
  }

  addToBag(item: Item): void {
    this.bag.unshift(item);
    this.bag = this.bag.slice(0, 16);
  }

  discard(item: Item): void {
    this.bag = this.bag.filter((b) => b.uid !== item.uid);
  }

  hasFlag(flag: string): boolean {
    return GEAR_SLOTS.some((s) => this.gear[s]?.flags.includes(flag));
  }

  equipped(): Item[] {
    return GEAR_SLOTS.map((s) => this.gear[s]).filter((x): x is Item => !!x);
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

  /**
   * ASCENSION (wave 90): learn every skill at full rank, so the last ten waves are fought with every
   * power. New spells fill empty slots; leftover points have nothing left to buy. Returns nodes gained.
   */
  ascend(): number {
    let gained = 0;
    for (const node of SKILL_NODES) {
      const had = this.rank(node.id);
      if (had >= node.maxRank) continue;
      gained += node.maxRank - had;
      this.ranks[node.id] = node.maxRank;
      if (node.spell && had === 0) this.autoEquip(node.spell);
    }
    this.points = 0;
    this.invalidate();
    return gained;
  }

  /** Every skill at full rank? */
  complete(): boolean {
    return SKILL_NODES.every((n) => this.rank(n.id) >= n.maxRank);
  }

  /** Max health earned from level-ups after the tree is complete (each one adds HEALTH_PER_LEVEL_COMPLETE). */
  bonusHealth = 0;

  /** Returns true when the level-up went into max health (skill tree already complete). */
  addLevel(): boolean {
    this.level++;
    const complete = this.complete();
    if (complete) this.bonusHealth += HEALTH_PER_LEVEL_COMPLETE;
    else this.points++;
    this.invalidate();
    return complete;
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
    add(this.perks);
    add(LEVEL_GROWTH, this.level - 1);
    s.maxHealth += this.bonusHealth;
    for (const node of SKILL_NODES) {
      const r = this.rank(node.id);
      if (r && node.stats) add(node.stats, r);
    }
    for (const it of this.equipped()) add(it.stats);
    for (const [k, cap] of Object.entries(STAT_CAPS)) {
      s[k as StatKey] = Math.min(s[k as StatKey], cap as number);
    }
    this.statsCache = s;
    return s;
  }

  mods(): Mods {
    if (this.modsCache) return this.modsCache;
    const m: Mods = { ...(this.cls.mods ?? {}) };
    for (const node of SKILL_NODES) {
      const r = this.rank(node.id);
      if (!r || !node.mods) continue;
      for (const [k, v] of Object.entries(node.mods)) m[k as ModKey] = (m[k as ModKey] ?? 0) + (v as number) * r;
    }
    for (const it of this.equipped()) {
      for (const [k, v] of Object.entries(it.mods)) m[k as ModKey] = (m[k as ModKey] ?? 0) + (v as number);
    }
    this.modsCache = m;
    return m;
  }

  mod(key: ModKey): number {
    return this.mods()[key] ?? 0;
  }
}
