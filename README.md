# BATTLE MAGE

**Survive the hordes. Level your magic. Defeat the King.**

A mobile-first, twin-stick arcade survival RPG by **Tiny Mana Studios**. Robotron's two-stick move-and-shoot, Gauntlet's fantasy hordes, Diablo II's skill trees and Vampire Survivors' escalation — in a single-screen arena where your movement, aim and build all matter.

**Play:** https://tinymana.github.io/battle-mage/ (deployed from `main` by GitHub Actions)

> **Status: Phase 1 — playable arcade MVP.** See [docs/ROADMAP.md](docs/ROADMAP.md) for exactly what is and isn't built yet.

---

## Controls

### Mobile (primary target — play in landscape)
| Thumb | Action |
|---|---|
| **Left thumb, anywhere on the left side** | Floating stick: **move** |
| **Right thumb, anywhere on the right side** | Floating stick: **aim + auto-fire** your primary spell (Robotron dual sticks) |
| DASH / 2ND / Q / E / ULT buttons (bottom-right arc) | Dash, secondary spell, abilities, ultimate |
| Tap the **PANIC** bar or the gold **UNLEASH** button | Activate ARCHMAGE UNLEASHED when the meter is full |
| **II** (top-left) | Pause |

Control size and opacity are adjustable in **Options**. On iPhone/iPad use *Share → Add to Home Screen* for full-screen landscape; Android goes full screen automatically when you press PLAY.

### Desktop
WASD move · mouse aim · **LMB** primary · **RMB** secondary · **arrow keys** = Robotron 8-way fire (keyboard only) · **Space** dash · **Q/E** abilities · **R** ultimate · **F** (or Shift) unleash · **Esc** pause

### Controller (standard mapping)
Left stick move · **right stick aim + fire** · RT primary · LT secondary · A dash · X/Y abilities · B ultimate · LB/RB unleash · Start pause

---

## What's in Phase 1

- **Twin-stick combat** with independent move and aim on touch, keyboard/mouse, arrow keys and gamepad.
- **One wizard** (Battle Mage, passive *Arcane Versatility*: +6% damage per discipline invested) in **one arena** (Goblin Forest).
- **Enemies:** goblins (flanking swarms), goblin archers (telegraphed aim lines), orcs (telegraphed ground smash), skeletons (reassemble once unless you smash the bone pile or burn them), witches (curses, imp summons, blink away), imps.
- **Bosses:** the **Goblin King** (wave 5: telegraphed leaps with shockwave rings, horde summons, enraged spin-charge) and the **Grand Witch** (wave 10: illusions, cursed ground, bolt fans, summons, spiral bullet ring). Both have a second phase at 50% health.
- **10 authored waves** across *Goblin Uprising* and *Orc Invasion*, then **the long march**: generated waves with elite modifiers (Swift, Hulking, Splitting) and recurring bosses. **The Mad King waits at wave 256** (Phase 2).
- **Enemy entrances:** arena edges, forest gates, magical portals and underground burrows (portals/burrows are telegraphed before anything emerges).
- **Three disciplines × 12 nodes** (Fire, Frost, Lightning): 12 spells including 3 ultimates, passives, and modifiers (burn, explode, split, chill → freeze, shatter, pierce, chain, overload, static field, storm step…). Prerequisites, tiers, ranks and numerical effects shown in the tree.
- **All 16 attributes** implemented and shown on the STATS tab.
- **Panic Meter → ARCHMAGE UNLEASHED** (fills when surrounded, on close-range kills, near-misses and at low health; 8 s of 2× damage, 3× cooldown recovery, no mana costs, faster movement). All values in `src/config/balance.ts`.
- **Scoring:** kill-streak multiplier, multi-kill callouts (DOUBLE / TRIPLE / MASSACRE), wave-clear and flawless bonuses.
- **Daily Challenge:** date-seeded waves and drops, records kept separately from the campaign.
- **Local save** (versioned, migrations): personal records, career stats, Arcane Essence, bestiary, spellbook, settings.
- **HTML UI:** main menu, mode select, HUD, skill tree, pause, game over (damage by spell, final build, discoveries, personal bests), options, bestiary, leaderboards (local), Wizard Tower (career + essence; unlocks come in Phase 3).
- **Audio:** synthesized SFX, a small medieval synth-metal sequencer (menu / battle / boss), announcer hooks with separate Music / Effects / Announcer volume.
- **Performance:** pooled sprites/projectiles/particles, spatial-hash collision; ~390 enemies at 60 fps in headless (software-rendered) Chrome.

Placeholder art is procedural pixel art; the supplied key art is used for the title screen, game over and branding. See [docs/ASSET_REQUIREMENTS.md](docs/ASSET_REQUIREMENTS.md).

---

## Development

```bash
npm install
npm run dev          # http://localhost:5173 (also on your LAN for phone testing)
npm test             # unit tests (Vitest)
npm run build        # type-check + production build to dist/
npm run test:e2e     # headless Chrome playtest (needs a build; set CHROME_PATH if Chrome isn't at /usr/bin/google-chrome)
npm run manifest     # regenerate public/assets/manifest.json from src/art/manifest.ts
```

Add `?debug=1` to the URL to expose `window.__BM` test hooks (`state()`, `skipTo(n)`, `god(true)`, `xp(n)`, `spawn(id, n)`, `learn(id)`, `autopilot(true)`, `speed(n)`). Runs that use cheats don't save records.

### Project layout
```
src/
  config/      balance.ts, spells.ts, skills.ts, enemies.ts, waves.ts, classes.ts — all tuning lives here
  core/        rng (seeded), spatial hash, save system, events
  game/        build (skills/stats), combat (projectiles, zones, casting), enemies (AI, status),
               bosses, waves (director), input (touch/keyboard/gamepad), fx (pooled particles)
  scenes/      BootScene (textures), GameScene (orchestration, panic, scoring, pickups)
  art/         pixel-art placeholders, arena painter, asset manifest
  audio/       synth SFX, music sequencer, announcer
  ui/          HTML menus, HUD, skill tree, touch twin-stick
  net/         leaderboard adapters (local + optional remote)
public/assets/ branding, backgrounds, icons, manifest.json (+ folders for final art & audio)
docs/          technical plan, roadmap, asset requirements
```

### Global leaderboards (optional)
Local records always work. To enable global boards, build with `VITE_LEADERBOARD_URL` (and optionally `VITE_LEADERBOARD_KEY`) pointing at an endpoint implementing `POST /scores` and `GET /scores?board=&day=&limit=` (see `src/net/leaderboard.ts`). No paid services are required.

### Deploying
Pushing to `main` runs `.github/workflows/deploy.yml`: tests → build → GitHub Pages. In the repo settings, Pages must use **GitHub Actions** as its source.

---

© Tiny Mana Studios. **BATTLE MAGE — One wizard against an entire kingdom.**
