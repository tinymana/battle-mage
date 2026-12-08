# BATTLE MAGE — ElevenLabs voice lines

**Announcer voice ID:** `3VkFsBHdRPqWKsitgYhJ` · **Goblin King voice ID:** `dG7SBJDxDoZkQUrwvqrD` · **Grand Witch voice ID:** `sssn4wp3AspuK2kvy3Ym` — both built into the record scripts
**Direction:** deep, gravelly epic-fantasy arcade announcer — a 90s cabinet crossed with a war herald. Shout everything, big and reverberant.
**Settings used by the script:** model `eleven_v3`, stability 0.5, similarity 0.8, style 0.6, speaker boost on, MP3 44.1 kHz 128 kbps.

## Fastest: let the script record them
In Terminal, inside the `battle-mage` folder (after `git pull` and `npm install`):

1. Preview the lines and cost, spending nothing: `DRY=1 npm run voice`
2. Test with one line: `ELEVENLABS_API_KEY=your_key ONLY=double npm run voice`
3. Happy with it? Run the same command without `ONLY=double` to record the rest (about 615 characters).
4. Boss lines use the boss voice automatically. Override with `GOBLIN_KING_VOICE_ID=...` / `GRAND_WITCH_VOICE_ID=...` if you want them different.

**Easiest of all:** download `scripts/battle_mage_voices.command` and double-click it (or run `zsh ~/Downloads/battle_mage_voices.command`) — no repo or npm needed; it zips the results in Downloads.
5. Commit and push `public/assets/audio/announcer/` — the game picks the lines up automatically.

Your API key is in ElevenLabs → profile → API Keys. It is only read from the command line, never saved. Existing files are skipped, so re-running never double-spends; to retake a line, delete its mp3 and run again.

**By hand instead:** generate each line below in ElevenLabs, save it as `public/assets/audio/announcer/<file>.mp3`, then run `MANIFEST_ONLY=1 npm run voice`.

## Announcer
| File | Line |
|---|---|
| double_kill | DOUBLE KILL! |
| triple_kill | TRIPLE KILL! |
| massacre | MASSACRE! |
| spell_fusion | SPELL FUSION! |
| archmage_unleashed | ARCHMAGE... UNLEASHED! |
| panic_max | THE MAGIC SURGES... UNLEASH IT! |
| flawless | FLAWLESS! |
| cursed | CURSED! |
| level_up | LEVEL UP! |
| wave_cleared | WAVE CLEARED! |
| boss_incoming | BOSS INCOMING! |
| goblin_king | THE GOBLIN KING! |
| grand_witch | THE GRAND WITCH! |
| boss_defeated | BOSS DEFEATED! |
| the_king_has_fallen | THE KING HAS FALLEN! |
| eternal_chaos | ETERNAL... CHAOS! |
| overtime | OVERTIME! |
| meteor_shower | METEOR SHOWER! |
| absolute_zero | ABSOLUTE ZERO! |
| thunderstorm | THUNDERSTORM! |
| title | BATTLE... MAGE! |
| begin | SURVIVE THE HORDES! |
| game_over | THE BATTLE MAGE... HAS FALLEN. |
| new_record | NEW RECORD! |

## Boss voices (different voices)
| File | Character | Line |
|---|---|---|
| gk_summon | Goblin King (squeaky, self-important, cackling) | TO ME, MY HORDE! |
| gk_enraged | Goblin King | YOU DARE?! I AM KING! |
| gk_death | Goblin King | My... crown... |
| gw_illusions | Grand Witch (old, venomous, theatrical) | Which one... is REAL? |
| gw_summon | Grand Witch | Rise, my creatures! |
| gw_enraged | Grand Witch | Now you will BURN in my fury! |
| gw_death | Grand Witch | The King... will... avenge me... |

The list lives in code in `src/audio/audio.ts` (`VOICE_LINES`). Until a line is recorded the game uses the device's speech voice for the core announcer calls.

## Combos & rescues (v0.3.0)
Recorded by the same script; the game falls back to a synth stinger until they exist. If your `~/Downloads/battle-mage-voices` folder from last time is still there, the recorder only records these new ones.

| File | Line |
|---|---|
| super_combo | SUPER COMBO! |
| hyper_combo | HYPER COMBO! |
| brutal_combo | BRUTAL COMBO! |
| master_combo | MASTER COMBO! |
| awesome_combo | AWESOME COMBO! |
| blaster_combo | BLASTER COMBO! |
| monster_combo | MONSTER COMBO! |
| king_combo | KING COMBO! |
| killer_combo | KILLER COMBO! |
| ultra_combo | ULTRA... COMBO! |
| combo_breaker | C-C-C-COMBO BREAKER! |
| farm_saved | FARM SAVED! |
| cow_rescued | MOOOO-VELOUS! |
| chicken_rescued | WINNER WINNER! |

## Sound effects (v0.3.3)
`scripts/battle_mage_sfx.command` records all 50 effects with ElevenLabs Sound Effects (model `eleven_text_to_sound_v3`, falls back to v2). Run it with `zsh ~/Downloads/battle_mage_sfx.command`; it tests the key on one sound first and explains permission/credit errors. Finished files live in `public/assets/audio/sfx/` with `manifest.json`; the game plays them in place of the synth voices (anything missing keeps its synth fallback). Processing: leading/trailing silence trimmed, mono 96 kbps, leveled by role (frequent sounds about -21 dB mean, big moments about -16 dB, the rest about -18 dB), limiter at -1 dBFS.
