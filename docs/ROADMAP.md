# BATTLE MAGE — Development Roadmap

Legend: **[x]** built and tested · **[~]** partially built (details noted) · **[ ]** not started

## Phase 1 — Playable arcade MVP ✅ (current build)
- [x] Main menu (PLAY, SKILL TREE, WIZARD TOWER, BESTIARY, LEADERBOARDS, OPTIONS) — HTML, not baked into art
- [x] One wizard: Battle Mage (Magic Missile start, *Arcane Versatility* passive)
- [x] One arena: Goblin Forest (procedural placeholder, gates + torches)
- [x] Twin-stick combat — touch floating sticks (move / aim + auto-fire), keyboard + mouse, arrow-key 8-way fire, gamepad
- [x] Goblins, goblin archers, orcs, skeletons, witches (+ imp summons)
- [x] Experience crystals, gold, health orbs, levelling, skill points
- [x] Three magic disciplines (Fire, Frost, Lightning) × 12 nodes, prerequisites, tiers, ranks, numerical effects, spell equipping
- [x] Ten waves + recovery period between waves
- [x] Two bosses: Goblin King (wave 5), Grand Witch (wave 10), two phases each
- [x] Panic Meter + ARCHMAGE UNLEASHED (configurable)
- [x] Scoring: kill multiplier, multi-kill callouts, wave/flawless/boss bonuses
- [x] Game over screen + restart
- [x] Desktop and mobile controls
- [x] Versioned local save (records, career, bestiary, spellbook, settings)
- [x] Daily seeded challenge with separate records *(pulled forward from Phase 4 — cheap with seeded RNG)*
- [x] Overtime: endless generated waves with elite modifiers after wave 10
- [x] Synth SFX, music sequencer, announcer hooks, separate volume controls
- [x] GitHub Pages deploy workflow

**Tested:** unit tests (RNG, spatial hash, save migration/persistence, build/skill rules, wave data) and a headless-Chrome playtest (touch twin-stick move/aim/fire, dash, levelling + learning a skill on mobile; WASD, arrow-key fire, mouse fire, collision damage, wave completion → recovery → next wave, pause/resume, boss spawn, death → game over → restart; save persistence across reload; options persistence). Autopilot balance runs reach the Grand Witch and beyond. **Not yet tested on physical iPhone/iPad/Android hardware** — that's the next manual pass.

## Phase 2 — Full campaign
- [ ] Dark Arts, Nature, Arcane disciplines (12 nodes each; tabs already exist, marked "Phase 2")
- [ ] Knights (directional shields, charges), royal archers, trolls (regen), assassins (invisibility), necromancers (resurrect), dragons (flying, fire), royal guards (formations)
- [ ] **The road to wave 256** (creative director's call, Dec 7 2026 — the King moved from wave 25 to 256, the arcade kill-screen number): Royal Army, Black Knight, Dragon Age, Ancient Dragon and King's Last Stand eras spread across waves 11–255, then **The Mad King at wave 256** (three phases) + victory sequence
- [ ] Eternal Chaos (257+) replacing the generated waves
- [ ] Equipment & loot: staff / hat / robe / ring / amulet, six rarities, behaviour-changing legendaries; bosses guarantee drops
- [ ] Remaining arenas: Haunted Graveyard, Orc Stronghold, Witch's Swamp, Royal Courtyard, Dragon's Lair, King's Throne Room, Eternal Void — with telegraphed hazards (lava, poison pools, falling rocks, traps, destructibles)

## Phase 3 — RPG progression
- [~] Wizard Tower — career stats, Arcane Essence balance, spellbook list and class roster exist; spending/unlocks do not
- [ ] Unlockable classes: Pyromancer, Cryomancer, Stormcaller, Necromancer, Druid, Warlock, Archmage (roster shown as locked)
- [ ] Spell fusion (8 hybrids) + permanent spellbook discovery
- [ ] Permanent unlocks (playstyles, starting spells, cosmetics — not raw power)
- [ ] Achievements
- [~] Bestiary — implemented for Phase 1 enemies (seen/killed counts, lore)
- [ ] Equipment collection

## Phase 4 — Polish & competition
- [~] Global leaderboards — adapter + env config ready; needs a backend endpoint
- [x] Daily challenges (done early)
- [ ] Final artwork (replace placeholders via the asset manifest)
- [ ] Final music + recorded announcer (hooks in place; device speech is the stand-in)
- [ ] Device performance pass (real iPhones/iPads/Android), PWA offline cache
- [ ] Balance pass with real players
