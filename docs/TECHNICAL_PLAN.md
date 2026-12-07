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

## Waves
`WaveDirector` schedules spawn bursts per group (`count`, `burst`, `interval`, `delay`, `entry`), defers spawns above `maxAlive`, and completes a wave when required enemies (not summons) are gone, including enemies still emerging from portals. Waves 1–10 are authored; the Mad King sits at `KING_WAVE = 256`; waves in between are currently generated deterministically from the run seed with elite modifiers; bosses recur every fifth wave.

## Randomness
Three seeded streams per run (`spawn`, `loot`, `ai`) from the run seed; the Daily Challenge seed is the UTC date, so waves and drops match for everyone. Cosmetic randomness uses `Math.random`.

## Persistence
`battle-mage.save` in localStorage, versioned with a migration table and deep-merge with defaults. Stores settings, standard and daily records (separately), top-10 runs, career totals, Arcane Essence, bestiary, spellbook. Debug-cheat runs never save.

## Extensibility hooks (later phases)
- New discipline = add 12 nodes to `SKILL_NODES` + spells in `SPELLS`; UI tabs already render it.
- New enemy = definition in `ENEMIES` + a behaviour case; bestiary picks it up.
- New arena = painter or PNG in `ARENAS`; hazards plug into the zone system.
- Equipment = stat/mod sources merged in `Build.stats()/mods()`.
- Leaderboards = `RemoteLeaderboard` behind `VITE_LEADERBOARD_URL`.
- Final art/audio = manifest + `AUDIO_FILES` overrides.
