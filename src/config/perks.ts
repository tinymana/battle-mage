/**
 * Wizard Tower upgrades: permanent, bought with Arcane Essence, small and capped so skill still decides a run.
 * They are switched off in the daily challenge so everyone faces it on equal terms.
 */
import type { Stats } from './types';

export interface PerkDef {
  id: string;
  name: string;
  desc: string;
  /** Cost of each rank, in order (its length is the max rank). */
  costs: number[];
  /** Stats added per rank. */
  stats?: Partial<Stats>;
}

export const PERKS: PerkDef[] = [
  { id: 'vitality', name: 'Vitality', desc: '+6 max health per rank', costs: [40, 80, 140, 220, 320], stats: { maxHealth: 6 } },
  { id: 'focus', name: 'Focus', desc: '+6 max mana and faster mana regen per rank', costs: [40, 80, 140, 220, 320], stats: { maxMana: 6, manaRegen: 0.4 } },
  { id: 'power', name: 'Power', desc: '+3% spell damage per rank', costs: [80, 160, 280, 440, 640], stats: { spellPower: 0.03 } },
  { id: 'haste', name: 'Haste', desc: '+3% cast speed per rank', costs: [80, 160, 280, 440, 640], stats: { castSpeed: 0.03 } },
  { id: 'swift', name: 'Swiftness', desc: '+3 move speed per rank', costs: [60, 140, 260], stats: { moveSpeed: 3 } },
  { id: 'insight', name: 'Insight', desc: '+5% experience per rank', costs: [50, 110, 190, 290, 410], stats: { xpGain: 0.05 } },
  { id: 'fortune', name: 'Fortune', desc: '+2 luck per rank (gold, hearts, gear)', costs: [50, 110, 190, 290, 410], stats: { luck: 2 } },
  { id: 'reach', name: 'Reach', desc: '+5 pickup reach per rank', costs: [30, 70, 130], stats: { pickupRadius: 5 } },
  { id: 'tome', name: 'Open Tome', desc: 'Start every run with +1 skill point per rank', costs: [150, 450, 1000] },
  { id: 'spare', name: 'Spare Life', desc: 'Start every run with +1 extra life per rank', costs: [600, 1800] },
];

export const PERK_BY_ID: Record<string, PerkDef> = Object.fromEntries(PERKS.map((p) => [p.id, p]));

/** Total stats from owned ranks. */
export function perkStats(ranks: Record<string, number>): Partial<Stats> {
  const out: Partial<Stats> = {};
  for (const p of PERKS) {
    const r = Math.min(ranks[p.id] ?? 0, p.costs.length);
    if (!r || !p.stats) continue;
    for (const [k, v] of Object.entries(p.stats)) out[k as keyof Stats] = (out[k as keyof Stats] ?? 0) + (v as number) * r;
  }
  return out;
}

export function perkRank(ranks: Record<string, number>, id: string): number {
  return Math.min(ranks[id] ?? 0, PERK_BY_ID[id]?.costs.length ?? 0);
}

/** Price of the next rank, or null when maxed. */
export function nextPerkCost(ranks: Record<string, number>, id: string): number | null {
  const p = PERK_BY_ID[id];
  if (!p) return null;
  const r = perkRank(ranks, id);
  return r >= p.costs.length ? null : p.costs[r];
}

/** Essence spent so far (for refunds). */
export function perkSpent(ranks: Record<string, number>): number {
  let n = 0;
  for (const p of PERKS) for (let i = 0; i < perkRank(ranks, p.id); i++) n += p.costs[i];
  return n;
}
