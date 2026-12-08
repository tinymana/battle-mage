# BATTLE MAGE — Development Roadmap

Legend: **[x]** built and tested · **[~]** partially built (details noted) · **[ ]** not started

## Phase 1 — Playable arcade MVP ✅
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

## Phase 2 — The King's War ✅ (v0.2.0)
- [x] Dark Arts, Nature, Arcane disciplines (12 nodes each, 4 actives + ultimate per school): Shadow Bolt, Hex, Poison Cloud, Raise Skeletons, Army of the Dead · Thorn Shot, Entangling Roots, Summon Wolves, Wrath of Nature · Magic Missiles (multi), Arcane Orb, Teleportation, Gravity Vortex, Arcane Singularity · passives incl. life steal, soul harvest, plague, deathmark, thorns, healing aura, mana shield, echo, unstable magic
- [x] Summoned allies (skeletons, wolves) with their own AI
- [x] Knights (directional shields, charges), royal archers (leading volleys), royal guards (shield-wall formations), trolls (regen), assassins (cloak + dash), necromancers (raise corpses), dragons (flying, fire cone)
- [x] **Robotron-style wave architecture** (`src/config/waves.ts`): 40 hand-built roster rows in 10-wave acts with a 5-wave cadence (standard / heavy / swarm / ranged / champion / boss); waves 41–255 loop rows 21–40; a per-wave parameter table scales HP, speed, damage, attack rate, spawn tempo and elite chance; opening placement at random spots outside a 90px safe ring; per-wave border colour
- [x] Black Knight (wave 20, champion at 25), Ancient Dragon (wave 40); Goblin King / Grand Witch return in the loop
- [x] **The Mad King at wave 256** — throne + 4 captains + barrier, the stepped-down melee phase, the transformation into the Corrupted King, victory sequence, Fastest King record
- [x] Eternal Chaos (257+): Eternal Void arena, mixed rosters, a boss every 10th wave, mythic drops
- [x] Equipment & loot: staff / hat / robe / ring / amulet, six rarities, affixes, 8 behaviour-changing uniques (Thousand Suns, Infinite Lightning, Eternal Frost, Dragon Heart, Forbidden Crown, Grave Shroud, Mad King's Signet, Eye of the Void); bosses guarantee drops; GEAR screen with compare / equip / drop; collection recorded
- [x] Arenas: Royal Courtyard (rune traps, explosive barrels), Haunted Graveyard (poison pools), Dragon's Lair (lava, falling rocks), King's Throne Room, Eternal Void (void shards, runes) — every hazard telegraphed, hazards hurt enemies too
- [x] **Global TOP WIZ leaderboard** (pulled forward from Phase 4): Supabase `battlemage_scores` + `battlemage_submit` / `battlemage_top` RPCs with server-side plausibility checks; boards TOP WIZ (farthest wave), HIGH SCORES, DAILY, PERSONAL; wizard name entry; debug runs never submit
- [ ] Orc Stronghold and Witch's Swamp arenas (cut for now; the forest covers acts 1–2)

**Tested:** unit tests (wave table + loop mapping, parameter table, King/chaos, items, gear swap) and `tests/e2e/phase2.mjs` in headless Chrome (each act's arena and roster, every new enemy AI, all 12 new spells cast with allies summoned, gear drop → pickup → gear screen, Black Knight, Ancient Dragon, the Mad King through his transformation to the victory screen, Eternal Chaos and its boss cadence, the leaderboard screen). Not yet balanced by real players past wave ~40.

## v0.3.0 — Arcade layer (creative director's requests, Dec 7 2026)
- [x] **Livestock rescue** (Robotron's family → cows & chickens): herd per wave from `LIVESTOCK` / `livestockFor()` in `src/config/waves.ts`; rescue bonus 1000→5000 cap, resets each wave and on losing a life; FARM SAVED bonus; tramplers (orc, troll, knight, royal guard, bosses) drift toward and crush them, dragons roast them, witches hex them into imps, necromancers raise them; cows heal 6%, chickens +8 panic; leftovers wander off at wave end (`src/game/livestock.ts`)
- [x] **Extra lives**: 1 spare at start, +1 every 50,000 points (max 5), revive shockwave + 3 s invulnerability (`SCORING.startLives / extraLifeEvery / maxLives`)
- [x] **Killer Instinct combo counter**: kills + rescues build a HIT COMBO with KI tier names (SUPER 10 … ULTRA 150, then every +50), drain bar, announcer stingers, end-of-combo summary, C-C-C-COMBO BREAKER when a hit lands (taking damage now breaks the streak/multiplier)
- [x] **Animated score**: rolling digits, pop on gains, floating +N; HI score line (max of personal best and the global #1); Wiz Board #1 (farthest wave) under the wave counter; NEW HIGH SCORE / NEW #1 WIZ celebrations
- [x] **Wave transitions**: Robotron zooming rainbow rectangles, pixel confetti, dancing WAVE CLEAR banner with rescue tally; level-up pixel fountain
- [x] **Controller fix**: right stick axes auto-detected on non-standard pads (2/5 DirectInput, 3/4 XInput-in-Firefox) → full 360° aim; D-pad 8-way fire
- [x] **Smash TV gore** (v0.3.2): pseudo-3D droplets + gibs, pooled floor decals (220 splats / 320 drops), element-specific deaths, BLOOD & GORE option
- [x] 14 new announcer lines recorded and in the game (combo tiers, combo breaker, farm saved, cow/chicken rescue)

**Tested:** `tests/e2e/arcade.mjs` (herd spawn, 1000/2000/3000 rescue chain, orc trample, witch hex, wave-clear party banner, combo tiers + KI pop + combo breaker, extra life at a score milestone, 360° aim on a fake non-standard pad, D-pad 8-way, animated score DOM).

## v0.11.0 — Polish pass
- Painted HUD from ui_frames (public/assets/ui via scripts/import_art.py ui_frames; CSS vars set by setUiArt in app.ts): hud_hpmp frame, bat boss bar, slot frames, coin. Peek-a-boo: each HUD piece fades to ~10% by hero distance (app.ts updateHud peek()).
- Painted spawn markers (hd/portals.webp, Combat.paintSpawn): arena-coloured vortexes, holes, rift, graves; fade-out pool.
- SFX: crystal, sword, bow, skull, fusion, portal (synth now; listed in scripts/battle_mage_sfx.command for recording).
- Co-op: World.eachHero runs zone/hazard damage for every hero; hazard images + trap states mirrored in snapshots (z every 3rd, r every); HOST PAUSED / WAITING FOR HOST notice; guest specials (SPECIALS in coop.ts, run by CoopHost.special).
- Perf (from 0.10.x): graphics setting + stepwise AUTO (src/core/quality.ts), bitmap combat text.
- Website: all screenshots retaken at 4x (tests/perf/site_shots.mjs), new feature sections.

## v0.10.0 — Phase 3: The Wizard Tower
- Heroes (src/config/classes.ts): Battle Mage + Wizard / Ranger / Knight / Necromancer with signature bolts (arcane_barrage, hunter_arrow, holy_wave, soul_skull — rank with level), stat bonuses + class mods, hero atlases. Unlock by achievement or essence; picker in CHOOSE YOUR TRIAL; save.hero. Heroes keep their bolt on primary. Co-op host stays the Battle Mage.
- Spell fusions (src/config/fusions.ts, Combat.react/fuse): element marks (fire/frost/dark/nature, 2.5 s) + a second element = 8 reactions; needs a known spell of each element; per-enemy 0.7 s cooldown; first discovery saved to spellbook.fusions with a banner.
- Achievements (src/config/achievements.ts, src/core/progress.ts): 36, essence rewards, 4 unlock heroes; checked every second, on wave clear / boss kill / fusion / game over; retro credit for old saves at start-up; toasts; co-op guests credited at the end.
- Wizard Tower upgrades (src/config/perks.ts): 10 capped perks (stats, +skill points, +lives), refundable, off in daily.
- Wizard Tower UI (src/ui/tower.ts): HEROES · UPGRADES · SPELLBOOK · ACHIEVEMENTS · CAREER tabs.
- **Tested:** tests/unit/phase3.test.ts (11) and tests/e2e/phase3.mjs (19: Tower purchases, hero buy + run, First Blood earned naturally, Plasma Storm, old-save credit).

## v0.9.0 — Online co-op
- Host-authoritative: the host's GameScene runs the sim (src/net/coopHost.ts); guests run GuestScene, rendering 12 Hz snapshots with a 130 ms interpolation delay and predicting their own hero. Transport: Supabase Realtime broadcast (src/net/room.ts), with a BroadcastChannel LocalRoom for `?net=local` tests.
- Lobby (src/ui/coopUi.ts): 4-digit PIN, ?join=PIN invite link, canvas invite card via navigator.share, hero picker (Wizard/Knight/Ranger/Necromancer; host = Battle Mage), max 4.
- Enemies chase the nearest standing hero; shared lives → DOWN → revive (22 px, 2 s) → full-crew wipe ends the run. Colored player rings/labels.
- CO-OP leaderboard: battlemage_scores.crew/players, board 'coop' (2–4 players).
- v1 limits: guests have the primary bolt + dash only (no abilities/skill tree); AoE zones and hazards don't hit remote heroes; props/traps not mirrored to guests; host pause or tab-out freezes everyone.
- **Tested:** tests/e2e/coop.mjs (two tabs over ?net=local: PIN, invite link, lobby, snapshots, guest movement + firing on host, down + revive). Live Supabase Realtime is still untested on real devices.

## v0.8.0 — Cutscenes
- ui/cutscene.ts: 4 cutscenes (intro, king, mothership, ending) from assets/story panels; Ken Burns pan, typewriter captions, tap/key/pad advance, SKIP; save.story tracks watched; STORY menu to rewatch. Debug runs skip unless ?story=1.

## v0.7.1 — Smash it all
- Destructible props (props.webp, hazards.ts Prop), painted badges (callouts.webp + banners/*.png), spike/fire grate traps (traps.webp), painted enemy shots (proj_enemy.webp), flayer gibs (gore_flayer.webp).

## v0.7.0 — The long march
- config/factions.ts: 11 factions (20-wave laps, 41–255) re-skin base roles (stats/AI kept); FLAYERS for 257+; boss rotation per faction. 78 new WebP atlases (factions import + flayer_king poses). Enemy.skin, SKIN_NAMES for boss bar/callouts.
- Banked: gore_flayer (alien gibs), props_destructible, proj_enemy_orbs/proj_fireballs, ui frames, spawn portals, traps.

## v0.6.2 — The King is watching
- King balcony heckler (game/king.ts) in stone arenas; HD pickups (pickups.png: hearts, coins, XP gems, rarity chests); goblin/skeleton/orc from monsters_core with 8-way attack frames (meta.attack); melee contact swing.
- Banked (art-src): monsters_bosses/elites/wild/dark/crypt (20 new monsters), ui_frames, spawn_portals, traps, items_loot/pickups.

## v0.6.1 — KABOOM!
- Comic hit words (comic_a/b sheets) and painted death bursts + remains (gore_bursts) via game/bursts.ts; words follow SCREEN EFFECTS, bursts follow BLOOD & GORE.
- Banked art (art-src): props_barrels/nature/medieval/broken for destructible decor; classes_base/action (Wizard, Knight, Ranger, Necromancer, 8 dirs) for Phase 3 heroes and RACE mode.

## v0.6.0 — Spells with teeth
- HD bolts (proj8, 8 facings + residual rotation), ground blasts (ground_fx) on impacts via game/spellfx.ts, HD barrels + debris.
- PWA: generated service worker (scripts/sw-template.js), offline launch; music streams online only.
- SHOW FPS readout; wave bursts and crowd cap scale with floor area; HD bestiary portraits.

## v0.5.1 — Painted arenas
- Six Gemini arena paintings, floors fitted (per-image affine) to the new walkable insets ARENA.wallX/wallTop/wallBottom (28) so painted walls match collision; HUD and spell bar now sit over the walls.
- Edge spawns enter through that wall's door.

## v0.5.0 — The new look
- Hi-res character atlases (24) stream in after boot; src/art/hd.ts picks 8-way facing, walk cycles, attack/special poses; pixel art is the fallback and an Options toggle.

## v0.4.2 — Soundtrack
- Five Suno tracks (menu, battle, boss, Mad King, Eternal Chaos) streamed from assets/audio/music, loudness-matched, crossfade-baked loops; synth sequencer is the fallback.

## v0.4.0 — Over the top (Dec 7 2026)
- [x] Render at 4x detail (`RENDER_SCALE`, camera zoom from the top-left; `?rs=1..4` pins it); automatic one-time drop to 2x if a device runs under 40 fps for 3 s
- [x] Smash TV body parts from the creative director's gore sheet (`scripts/import_art.py` → `public/assets/hd/gore.png`): per-enemy heads, limbs, armour and weapons that fly, spin, bounce once and stay; hi-res blood pools and spurts; arterial fountains on elite/champion/boss kills
- [x] `src/game/juice.ts`: hit-stop, barrel shockwave, colour-matrix flashes (full-screen passes only active while in use), blood on the screen glass (UI layer), red low-health pulse, combo-scaled kill shake; Options → SCREEN EFFECTS
- [x] 50 ElevenLabs sound effects (v0.3.3)
- [~] Hi-res characters: 24 atlases built (8 facings, walk cycles for knight / Corrupted King / wolf / cow / chicken, attack + special poses for the rest) — not yet drawn in game
- [x] Suno soundtrack (5 tracks, v0.4.2)

## Phase 3 (original plan) — RPG progression
- [~] Wizard Tower — career stats, Arcane Essence balance, spellbook list and class roster exist; spending/unlocks do not
- [ ] Unlockable classes: Pyromancer, Cryomancer, Stormcaller, Necromancer, Druid, Warlock, Archmage (roster shown as locked)
- [ ] Spell fusion (8 hybrids) + permanent spellbook discovery
- [ ] Permanent unlocks (playstyles, starting spells, cosmetics — not raw power)
- [ ] Achievements
- [~] Bestiary — implemented for Phase 1 enemies (seen/killed counts, lore)
- [~] Equipment collection — discovered gear is recorded; a browsable collection screen is still to come

## Phase 4 — Polish & competition
- [x] Global leaderboards (done in Phase 2)
- [x] Daily challenges (done early)
- [x] Final artwork: characters, arenas, icons, gore, spells, barrels (v0.4–0.6)
- [x] Final music + recorded announcer (45 voice lines, 50 SFX, 5 tracks)
- [ ] Device performance pass (real iPhones/iPads/Android) — SHOW FPS readout in Options
- [x] PWA offline install (v0.6.0)
- [ ] Balance pass with real players
