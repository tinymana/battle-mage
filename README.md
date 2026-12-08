# BATTLE MAGE

**Survive the hordes. Level your magic. Defeat the King.**

A mobile-first, twin-stick arcade survival RPG by **Tiny Mana Studios**. Robotron's two-stick move-and-shoot, Gauntlet's fantasy hordes, Diablo II's skill trees and Vampire Survivors' escalation — in a single-screen arena where your movement, aim and build all matter.

**Play:** https://tinymana.github.io/battle-mage/ (deployed from `main` by GitHub Actions)

> **Status: v0.4.0 — The King's War + the arcade layer (save the farm, KI combos, extra lives, Smash TV carnage, recorded sound).** See [docs/ROADMAP.md](docs/ROADMAP.md) for exactly what is and isn't built yet.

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

## What's in the game

**v0.3–0.4 — Arcade layer** (Smash TV × Robotron × fantasy RPG)
- **Over the top** (`src/game/juice.ts`, `src/game/gore.ts`): flying severed heads/limbs/weapons from the hi-res gore sheet, blood pools and fountains, hit-stop, screen shockwaves, flashes, blood on the screen glass. Options → SCREEN EFFECTS / BLOOD & GORE.
- **4x rendering** (`RENDER_SCALE`): same 480×240 world drawn at 4x detail; drops to 2x automatically on slow devices; `?rs=2` pins it.
- **Recorded audio:** 45 voice lines and 50 sound effects (ElevenLabs), recorder scripts in `scripts/`.
- **Smash TV gore** (`src/game/gore.ts`): directional blood squirts, bouncing gibs, persistent floor stains; fire → ash + scorch, frost → ice shards, lightning → char, skeletons → bone chips, imps → ichor. Options → BLOOD & GORE.
- **Save the farm:** cows and chickens wander every arena (Robotron's family). Rescues pay 1,000 → 5,000; brutes trample them, dragons roast them, witches hex them into imps.
- **Extra lives** every 50,000 points, **Killer Instinct-style HIT COMBO** counter with combo breakers, a rolling arcade score with HI score and the Wiz Board #1 on screen, Robotron rainbow wave transitions.
- Controllers aim a full 360° on non-standard pads; the D-pad fires 8 ways.

**Phase 2 — The King's War**
- **Six disciplines × 12 nodes:** Dark Arts (Shadow Bolt, Hex, Poison Cloud, Raise Skeletons, life steal, soul harvest, plague, *Army of the Dead*), Nature (Thorn Shot, Entangling Roots, a wolf pack, thorns, healing aura, *Wrath of Nature*) and Arcane (multi Magic Missile, Arcane Orb, Teleportation, mana shield, Gravity Vortex, unstable magic, *Arcane Singularity*) join Fire / Frost / Lightning.
- **The King's Royal Army and the Dragon Age:** shielded knights (hit them from behind), royal archers, shield-wall guard formations, regenerating trolls, cloaking assassins, corpse-raising necromancers, flying fire-breathing dragons.
- **Robotron-style waves:** 40 hand-built roster rows in 10-wave acts with a 5-wave rhythm, waves 41–255 loop rows 21–40 while a parameter table ramps HP, speed, damage and tempo; random opening placements outside a safe ring; the border colour changes every wave.
- **Bosses:** Black Knight (20), Ancient Dragon (40), returning Goblin King / Grand Witch, **the Mad King at wave 256** (throne + captains, melee phase, the Corrupted King), then **Eternal Chaos**.
- **Arenas & hazards:** Royal Courtyard (rune traps, explosive barrels), Haunted Graveyard (poison pools), Dragon's Lair (lava, falling rocks), King's Throne Room, Eternal Void.
- **Gear:** staff, hat, robe, ring, amulet; six rarities; behaviour-changing legendaries and two mythics; GEAR screen from pause and between waves.
- **Global TOP WIZ leaderboard** (farthest wave), plus high scores and the daily board.

**Phase 1 foundation**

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
npm run test:e2e     # headless Chrome playtests (Phase 1, Phase 2, arcade layer) (needs a build; set CHROME_PATH if Chrome isn't at /usr/bin/google-chrome)
npm run manifest     # regenerate public/assets/manifest.json from src/art/manifest.ts
node scripts/export-portraits.mjs   # re-render website bestiary portraits + spell icons from the game art
python3 scripts/import_art.py       # slice the AI-generated sheets in art-src/ into game atlases (public/assets/hd/)
```

Add `?debug=1` to the URL to expose `window.__BM` test hooks (`state()`, `skipTo(n)`, `god(true)`, `xp(n)`, `spawn(id, n)`, `learn(id)`, `grant(id, rank)`, `equip(spell, slot)`, `loot(rarity)`, `tp(x, y)`, `spawnAt(id, x, y)`, `addScore(n)`, `autopilot(true)`, `speed(n)`). Runs that use cheats don't save records.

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

### Global leaderboards
The TOP WIZ / HIGH SCORES / DAILY boards live in the studio's Supabase project (`tiny-mana-jams`). The table `battlemage_scores` has RLS on with no policies; the game only calls two SECURITY DEFINER functions, `battlemage_submit` (sanitises the name, rejects implausible runs) and `battlemage_top` (best run per wizard, by wave or score). The publishable key in `src/net/leaderboard.ts` can do nothing else. Override with `VITE_LEADERBOARD_URL` / `VITE_LEADERBOARD_KEY`, or set `VITE_LEADERBOARD_DISABLED=1` for an offline build. Debug runs never submit.

### Deploying
Pushing to `main` runs `.github/workflows/deploy.yml`: tests → build → GitHub Pages. In the repo settings, Pages must use **GitHub Actions** as its source.

---

© Tiny Mana Studios. **BATTLE MAGE — One wizard against an entire kingdom.**
