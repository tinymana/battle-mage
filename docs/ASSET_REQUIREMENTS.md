# BATTLE MAGE — Asset Requirements

Canonical art direction: the supplied **BATTLE MAGE title screen** (`public/assets/branding/title_screen_reference.jpg`). Premium 16-bit arcade pixel art, dark medieval fantasy, bold silhouettes, saturated magic in **purple, gold, electric blue and fiery orange**. No emoji in final graphics. Everything renders with nearest-neighbour scaling.

## How replacement works
Every sprite is listed in `src/art/manifest.ts` (exported to `public/assets/manifest.json` with `npm run manifest`). Until a final PNG exists the game paints a procedural placeholder of the same size.

1. Export a **horizontal strip PNG** (frames left → right, equal frame size, transparent background) to the `expected` path.
2. Set the key to `true` in `FINAL_ART` in `src/art/manifest.ts` and update `frameWidth/frameHeight` if your size differs.
3. Characters pivot at their **feet** (`[0.5, 0.92]`); projectiles and pickups at their centre.

No gameplay code changes are needed.

## Technical rules
- Logical arena: **480 × 240 px**, scaled to fit the screen (integer 4× on 1080p, ~1.6× on a landscape iPhone).
- Sprites face **right**; the engine flips for left.
- Keep a 1 px dark outline (`#140c1c`) on characters so they read against the forest floor.
- Enemy projectiles have dark outlines; player spells glow without outlines — keep that contrast so hazards stay readable in a crowd.

## Characters (current placeholder sizes)
| Key | File | Frame | Frames (in order) | Notes |
|---|---|---|---|---|
| wizard | assets/wizards/wizard.png | 18×22 | idle, walk, cast | Purple robe, gold trim, pointed hat, staff with glowing tip |
| goblin | assets/enemies/goblin.png | 12×12 | idle, walk | Small, fast, red tunic, dagger |
| goblin_archer | assets/enemies/goblin_archer.png | 12×12 | idle, walk, draw | Hooded, bow; *draw* frame = aiming telegraph |
| orc | assets/enemies/orc.png | 22×19 | idle, walk, raise | Heavy, axe; *raise* frame = smash telegraph |
| skeleton | assets/enemies/skeleton.png | 12×16 | idle, walk | Sword |
| bone_pile | assets/enemies/bone_pile.png | 12×7 | pile | Collapsed skeleton (reassembles) |
| witch | assets/enemies/witch.png | 16×20 | idle, walk, cast | Dark hat with pink band, pink magic hand |
| imp | assets/enemies/imp.png | 10×9 | flap1, flap2 | Summoned familiar |
| goblin_king | assets/bosses/goblin_king.png | 26×25 | idle, walk | Crown, red cape, sceptre |
| grand_witch | assets/bosses/grand_witch.png | 22×26 | idle, sway, cast | Floats; also used for her illusions |

| knight, royal_archer, royal_guard, troll, assassin, necromancer, dragon | assets/enemies/*.png | see `src/art/sprites2.ts` | idle, walk, attack | Phase 2 roster (placeholders) |
| black_knight, ancient_dragon, mad_king, mad_king_corrupt | assets/bosses/*.png | see `src/art/sprites2.ts` | idle, walk, attack | Phase 2 bosses (placeholders) |
| wolf, barrel | assets/misc/*.png | small | idle | Summoned wolf; explosive barrel |

**Wanted for final art:** 4–6 frame walk cycles, a hit frame, a death animation (4–6 frames) per enemy, boss entrance + attack frames (leap crouch/land, summon, spin; cast/teleport; Black Knight sweep/charge; Ancient Dragon breath/dive; the Mad King on the throne, on foot, and the Corrupted King transformation).

## Spells, projectiles, pickups
| Key | Frame | Notes |
|---|---|---|
| p_missile | 6×6 | Arcane dart |
| p_fireball | 10×8 | Points right; rotated to velocity |
| p_ice | 10×5 | Ice shard |
| p_bolt | 12×4 | Lightning bolt |
| p_shard | 4×3 | Shatter shrapnel |
| p_ball | 7×7 | Ball Lightning orb |
| meteor | 10×8 | Falling meteor |
| p_arrow | 10×3 | Enemy arrow (outlined) |
| p_curse | 9×9 | Witch curse orb (outlined) |
| p_bullet | 7×7 | Boss bullet (outlined) |
| crystal_blue / crystal_purple / crystal_gold | 5×6 / 5×6 / 7×8 | XP 1–4 / 5–9 / 10+ |
| coin | 6×6 | Gold |
| heart | 7×7 | Health orb |

## Icons (UI)
12×12 pixel icons, rendered at 4× in the HUD and touch buttons: one per spell (24) plus `dash`, `teleport` and `unleash`. Gear icons: `i_staff`, `i_hat`, `i_robe`, `i_ring`, `i_amulet` (tinted by rarity in the UI). Final art can be 24×24 or 48×48.

## Arenas (single-screen, 480×240)
| # | Arena | Status |
|---|---|---|
| 1 | Goblin Forest | Procedural placeholder (`src/art/arena.ts`) |
| 2 | Royal Courtyard | Procedural placeholder (`src/art/arena2.ts`) — rune traps, barrels |
| 3 | Haunted Graveyard | Procedural placeholder — poison pools |
| 4 | Dragon's Lair | Procedural placeholder — lava pools, falling rocks |
| 5 | King's Throne Room | Procedural placeholder — throne dais, pillars |
| 6 | Eternal Void | Procedural placeholder — void shards, runes |
| – | Orc Stronghold, Witch's Swamp | Not yet built |

Each arena needs: a floor that keeps the centre readable, a 14 px border with **four entrances** (top, bottom, left, right centres) where enemies walk in, and animated details (torches, fog, embers). Hazards must be clearly telegraphed; final art for pools must match the ellipses in `arenaLayout()`.

## Backgrounds & branding (supplied — in use)
| File | Use |
|---|---|
| backgrounds/title_scene.jpg | Main menu (title screen with the baked menu cropped off — menus are HTML) |
| branding/logo.png | Logo with background keyed out |
| backgrounds/sunset_valley(_small).jpg | Game over screen |
| backgrounds/throne_room, dragonfire, lightning_stand | Reserved: King intro, Dragon Age / Ancient Dragon intro, loading / Wizard Tower |
| icons/icon-192/512, apple-touch-icon | PWA / home-screen icons (cropped from the title art) |

## Audio
Synthesized placeholders are in `src/audio/audio.ts`. To override any sound, place the file under `public/assets/audio/...` and add it to `AUDIO_FILES` with the same key.

| Group | Keys |
|---|---|
| Music | `menu`, `battle`, `boss` — medieval synth-metal, seamless loops; later per-arena tracks, King theme, Eternal Chaos |
| Spells | `cast_arcane`, `cast_fire`, `cast_frost`, `cast_lightning`, `explosion`, `freeze`, `zap`, `burn`, `nova`, `meteor`, `thunder` |
| Combat | `hit`, `crit`, `enemy_die`, `bone`, `player_hurt`, `death`, `arrow`, `smash`, `curse`, `summon`, `telegraph`, `boss_roar` |
| Pickups / UI | `pickup`, `coin`, `heal`, `level_up`, `skill_learn`, `wave_clear`, `dash`, `panic`, `ui_click`, `ui_back` |
| Announcer | `DOUBLE KILL!`, `TRIPLE KILL!`, `SPELL FUSION!`, `MASSACRE!`, `BOSS INCOMING!`, `ARCHMAGE UNLEASHED!`, `THE KING HAS FALLEN!`, `ETERNAL CHAOS!`, `WAVE CLEARED!`, `LEVEL UP!` |

Until announcer recordings exist, the game uses the device's speech voice (toggle in Options) plus a synth stinger.
