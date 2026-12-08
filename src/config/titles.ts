/**
 * Titles earned past the Mad King (wave 100). Eternal Chaos runs on with no end; these are the
 * bragging rights along the way, shown on the leaderboards, the game-over screen and in the Career tab.
 */
export interface WizTitle {
  wave: number;
  title: string;
}

export const TITLES: WizTitle[] = [
  { wave: 101, title: 'KINGSLAYER' },
  { wave: 110, title: 'STAR BREAKER' },
  { wave: 150, title: 'ALIEN HUNTER' },
  { wave: 200, title: 'VOID WALKER' },
  { wave: 300, title: 'CHAMPION OF TETRA' },
  { wave: 400, title: 'STARSLAYER' },
  { wave: 500, title: 'ARCHMAGE OF TETRA' },
  { wave: 650, title: 'LIVING LEGEND' },
  { wave: 800, title: 'MYTHIC WIZ' },
  { wave: 1000, title: 'BADASS GIGA WIZ' },
];

/** The best title for reaching this wave, or null before the King has fallen. */
export function titleFor(wave: number): WizTitle | null {
  let best: WizTitle | null = null;
  for (const t of TITLES) if (wave >= t.wave) best = t;
  return best;
}

/** A title earned exactly on this wave (for the in-run announcement). */
export function titleEarnedAt(wave: number): WizTitle | null {
  return TITLES.find((t) => t.wave === wave) ?? null;
}
