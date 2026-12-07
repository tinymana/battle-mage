# BATTLE MAGE — Technical Implementation Plan

## Stack
- **TypeScript + Phaser 3.90** (WebGL, canvas fallback) for the arena; **plain HTML/CSS** for every menu, the HUD and the touch controls (crisp text at any DPI, real buttons, accessible).
- **Vite** build with relative paths → static `dist/` hosted on **GitHub Pages**. No server required.
- **Vitest** for logic tests, **Playwright (headless Chrome)** for end-to-end playtests.

## Mobile-first decisions
- Logical arena **480×240** (2:1) scaled with `Scale.FIT`; landscape phones letterbox minimally, desktops scale by large integers.
- **Robotron dual sticks on touch:** each half of the screen spawns a floating stick where the thumb lands; the base follows the thumb past its radius so direction changes are instant. Right stick deflection past 32% fires continuously. Buttons live in a bottom-right arc; UNLEASH appears only when usable.
- HUD is sized against a 320 px reference so it stays compact on phones; HUD corners fade when the wizard walks under them.
- Pointer Events + `touch-action: none` + `preventDefault` stop iOS scroll/zoom; audio unlocks on first gesture; tab-hide auto-pauses; portrait shows a rotate prompt; PWA manifest for full-screen home-screen play.

## Simulation
- `GameScene.update` polls one `InputFrame` (touch / keyboard+mouse / arrows / gamepad unified in `InputManager`) and runs one fixed-order **step**: player → combat (projectiles, zones) → enemies (AI, status, separation, contact) → pickups → wave director → panic → scoring → fx.
- `dt` is clamped to 50 ms; slow-motion (boss kills, death) scales `dt`. A debug `simSpeed` runs multiple steps per frame for fast-forward balance tests.
- **Data-driven:** all numbers live in `src/config/*` (stats, spells, skill nodes, enemies, waves, panic, scoring, drops). Behaviours read `params` from enemy definitions.

## Performance
- **Object pools:** enemies (grow-only, reused), 700 projectiles, 900 particles, 36 floating texts, 320 pickups — zero allocations in steady state.
- **Spatial hash** (24 px cells, typed-array linked lists) rebuilt every step; used for projectile hits, AoE queries, separation, targeting.
- Separation limited to 8 neighbours per enemy; damage numbers rate-limited.
- Measured: ~390 simultaneous enemies at 60 fps in software-rendered headless Chrome.

## Combat model
`damage = base × (1 + perRank × (rank−1)) × spellPower × elementBonus × versatility × panic`, crit roll (`critChance` + Kindling vs burning) × `critDamage`, then shatter bonus vs frozen, armor on the player side `× 100/(100+armor)`. On-hit effects: burn (DoT), chill stacks → freeze, explode, chain, overload nova. Zones handle walls, cones, storms, orbs, meteors and **all enemy telegraphs** (smash, leap, curse zones, spawn portals/burrows) so every hazard is drawn before it resolves.

## Waves (Robotron-style, `src/config/waves.ts`)
Modelled on how Robotron: 2084 handled 255 waves, rebuilt as data:
- **Roster table** — `WAVE_TABLE` holds 40 hand-built rows (`R(row, title, arena, cadence, roster, {boss, bossHp, champions})`). Acts are 10 waves (forest, courtyard, graveyard, lair); inside each act a 5-wave cadence (standard → heavy/ranged → swarm → champion/boss) sets the rhythm.
- **Loop** — `tableRow(wave)` maps waves 41–255 onto rows 21–40 (`LOOP_START`..`TABLE_END`), exactly like the arcade's back half repeating. `KING_WAVE = 256` uses `KING_ROW`; 257+ is `chaosWave()` (Eternal Void, a boss every 10th wave from `CHAOS_BOSSES`).
- **Parameter table** — `waveParams(wave, cadence)` returns `hpMult, speedMult, damageMult, attackRate, intervalMult, countMult, eliteChance, opening`. It is the per-wave difficulty dial (the arcade's speed/difficulty tables); the loop gets meaner each time round while rosters stay readable. Speed is capped well below 2×.
- **Placement** — `opening` places a share of the roster at random spots via a short white "warp" telegraph, never inside a 90 px safe ring around the player; the rest stream in from edges, gates, portals and burrows.
- **Identity** — `waveTint(wave)` rotates the arena border colour every wave; arenas change per act with a fade.

`WaveDirector` (src/game/waves.ts) schedules bursts per group, forms royal guards into shield-wall squads (leader + slot offsets), marks champions, spawns the boss with `hpScale = bossHp / params.hpMult`, defers spawns above `maxAlive`, and completes a wave when every required enemy (including ones still emerging) is gone.

## Hazards (`src/game/hazards.ts`, `src/art/arena2.ts`)
`arenaLayout(key)` deterministically places pools, rune traps and barrels away from the centre and the gates; the painter and the HazardSystem read the same layout, so what you see is what hurts. Pools damage on a 0.5 s tick (dash is immune), runes arm for 1.1 s with a growing glow, falling rocks mark the ground 1.3 s ahead, barrels chain-explode when shot. Hazards hurt enemies too (flyers and bosses ignore pools).

## Equipment (`src/game/items.ts`)
`makeItem(rng, {wave, rarity, slot?, source?})` rolls a base + implicit + rarity-scaled affixes; legendaries/mythics pick from `UNIQUES` with flags read by GameScene (`frostPulse`, `dragonBreath`, `voidEye`). Gear stats/mods merge into `Build.stats()/mods()`.

## Global leaderboard (`src/net/leaderboard.ts`)
Supabase RPC only: `battlemage_submit` (server-side sanitising + plausibility: `seconds >= (wave-1)*6`, `score <= wave*400000`, daily date ±1 day) and `battlemage_top(board, order, limit, day)` (best per name). RLS on, no table policies. Run ids are `crypto.randomUUID()` so a run can only be counted once.

## Arcade layer
- `LivestockSystem` (src/game/livestock.ts) owns cows/chickens: wander + flee + avoid pools; rescue on overlap; threats checked against the enemy spatial hash; tramplers get a small knockback-channel pull (`e.kx/ky`) toward animals closer to them than to the player; converters (witch/grand witch → imp, necromancer → skeleton) need 0.9 s of uninterrupted casting, drawn as a pink ring.
- Combo = the existing kill streak (`streak`, `streakT`, `SCORING.streakWindow`). `comboHit()` handles kills and rescues; `comboEnd(broken)` fires on timeout or when damage lands. Tier table `GameScene.COMBO_TIERS`.
- Extra lives: `checkExtraLife()` each frame against `nextLifeAt`; `die()` spends a life via `useLife()` before game over.
- Input: `InputManager.rightStickAxes(pad)` picks the right-stick axes on non-standard pads from each axis's resting value (triggers rest at −1, hats outside ±0.5).
- UI: `ScoreTicker` (src/ui/app.ts) animates the score on requestAnimationFrame independent of the 15 Hz HUD feed; HI/Wiz Board targets are fetched from the global board at run start.

## Randomness
Three seeded streams per run (`spawn`, `loot`, `ai`) from the run seed; the Daily Challenge seed is the UTC date, so waves and drops match for everyone. Cosmetic randomness uses `Math.random`.

## Persistence
`battle-mage.save` in localStorage, versioned with a migration table and deep-merge with defaults. Stores settings, standard and daily records (separately, incl. Fastest King), top-10 runs, career totals, Arcane Essence, bestiary, spellbook, discovered gear and the wizard name. Debug-cheat runs never save.

## Extensibility hooks (later phases)
- New discipline = add 12 nodes to `SKILL_NODES` + spells in `SPELLS`; UI tabs already render it.
- New enemy = definition in `ENEMIES` + a behaviour case; bestiary picks it up.
- New arena = painter or PNG in `ARENAS`; hazards plug into the zone system.
- Equipment = stat/mod sources merged in `Build.stats()/mods()`.
- Final art/audio = manifest + `AUDIO_FILES` overrides.
