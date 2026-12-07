#!/bin/zsh
# BATTLE MAGE — record every voice line with ElevenLabs.
# Double-click battle_mage_voices.command (or run: zsh ~/Downloads/battle_mage_voices.command)
# Files go to ~/Downloads/battle-mage-voices/ and are zipped to
# ~/Downloads/battle-mage-voices.zip — send that zip back to Claude.
# Already-recorded lines are skipped, so running it again never double-spends credits.
# To retake a line, delete its .mp3 from the folder and run again.

VOICE_ID="${ELEVENLABS_VOICE_ID:-3VkFsBHdRPqWKsitgYhJ}"   # announcer
MODEL="${ELEVEN_MODEL:-eleven_v3}"
OUT="$HOME/Downloads/battle-mage-voices"
mkdir -p "$OUT"

echo ""
echo "BATTLE MAGE voice recorder"
echo "Announcer voice: $VOICE_ID   Model: $MODEL"
echo ""

if [[ -z "$ELEVENLABS_API_KEY" ]]; then
  echo -n "Paste your ElevenLabs API key (it won't show) and press Enter: "
  read -s ELEVENLABS_API_KEY
  echo ""
fi
if [[ -z "$ELEVENLABS_API_KEY" ]]; then
  echo "No API key, stopping. Find it in ElevenLabs → your profile → API Keys."
  echo -n "Press Enter to close."; read DUMMY
  exit 1
fi

BOSS_VOICE="${BOSS_VOICE_ID:-dG7SBJDxDoZkQUrwvqrD}"        # Goblin King
GK_VOICE="${GOBLIN_KING_VOICE_ID:-$BOSS_VOICE}"
GW_VOICE="${GRAND_WITCH_VOICE_ID:-sssn4wp3AspuK2kvy3Ym}"
echo "Goblin King voice: $GK_VOICE   Grand Witch voice: $GW_VOICE"
echo ""

# file | voice | text   ([tags] are acting direction for Eleven v3; they aren't spoken)
VOICE_LINES=(
  "double_kill|A|[shouting] DOUBLE KILL!"
  "triple_kill|A|[shouting] TRIPLE KILL!"
  "massacre|A|[shouting] MASSACRE!"
  "spell_fusion|A|[shouting] SPELL FUSION!"
  "archmage_unleashed|A|[shouting] ARCHMAGE... UNLEASHED!"
  "panic_max|A|[shouting] THE MAGIC SURGES... UNLEASH IT!"
  "flawless|A|[shouting] FLAWLESS!"
  "cursed|A|[shouting] CURSED!"
  "level_up|A|[shouting] LEVEL UP!"
  "wave_cleared|A|[shouting] WAVE CLEARED!"
  "boss_incoming|A|[shouting] BOSS INCOMING!"
  "goblin_king|A|[shouting] THE GOBLIN KING!"
  "grand_witch|A|[shouting] THE GRAND WITCH!"
  "boss_defeated|A|[shouting] BOSS DEFEATED!"
  "the_king_has_fallen|A|[shouting] THE KING HAS FALLEN!"
  "eternal_chaos|A|[shouting] ETERNAL... CHAOS!"
  "overtime|A|[shouting] OVERTIME!"
  "meteor_shower|A|[shouting] METEOR SHOWER!"
  "absolute_zero|A|[shouting] ABSOLUTE ZERO!"
  "thunderstorm|A|[shouting] THUNDERSTORM!"
  "title|A|[epic] BATTLE... MAGE!"
  "begin|A|[shouting] SURVIVE THE HORDES!"
  "game_over|A|[grim] THE BATTLE MAGE... HAS FALLEN."
  "new_record|A|[shouting] NEW RECORD!"
  "gk_summon|GK|[cackling] TO ME, MY HORDE!"
  "gk_enraged|GK|[furious] YOU DARE?! I AM KING!"
  "gk_death|GK|[weakly] My... crown..."
  "gw_illusions|GW|[mocking whisper] Which one... is REAL?"
  "gw_summon|GW|Rise, my creatures!"
  "gw_enraged|GW|[furious] Now you will BURN in my fury!"
  "gw_death|GW|[gasping] The King... will... avenge me..."
  "super_combo|A|[shouting] SUPER COMBO!"
  "hyper_combo|A|[shouting] HYPER COMBO!"
  "brutal_combo|A|[shouting] BRUTAL COMBO!"
  "master_combo|A|[shouting] MASTER COMBO!"
  "awesome_combo|A|[shouting] AWESOME COMBO!"
  "blaster_combo|A|[shouting] BLASTER COMBO!"
  "monster_combo|A|[shouting] MONSTER COMBO!"
  "king_combo|A|[shouting] KING COMBO!"
  "killer_combo|A|[shouting] KILLER COMBO!"
  "ultra_combo|A|[shouting] ULTRA... COMBO!"
  "combo_breaker|A|[shouting] C-C-C-COMBO BREAKER!"
  "farm_saved|A|[shouting] FARM SAVED!"
  "cow_rescued|A|[excited] MOOOO-VELOUS!"
  "chicken_rescued|A|[excited] WINNER WINNER!"
)

made=0; skipped=0; failed=0
for entry in "${VOICE_LINES[@]}"; do
  IFS="|" read -r file who text <<< "$entry"
  case "$who" in
    A)  voice="$VOICE_ID" ;;
    GK) voice="$GK_VOICE" ;;
    GW) voice="$GW_VOICE" ;;
  esac
  if [[ -z "$voice" ]]; then continue; fi
  if [[ -s "$OUT/$file.mp3" ]]; then skipped=$((skipped+1)); continue; fi

  echo -n "  recording $file ... "
  code=$(curl -sS -o "$OUT/$file.mp3" -w "%{http_code}" \
    -X POST "https://api.elevenlabs.io/v1/text-to-speech/$voice?output_format=mp3_44100_128" \
    -H "xi-api-key: $ELEVENLABS_API_KEY" -H "Content-Type: application/json" -H "Accept: audio/mpeg" \
    -d "{\"text\": \"$text\", \"model_id\": \"$MODEL\", \"voice_settings\": {\"stability\": 0.5, \"similarity_boost\": 0.8, \"style\": 0.6, \"use_speaker_boost\": true}}")
  if [[ "$code" == "200" ]]; then
    echo "done"
    made=$((made+1))
  else
    echo "FAILED (HTTP $code)"
    cat "$OUT/$file.mp3"; echo ""
    rm -f "$OUT/$file.mp3"
    failed=$((failed+1))
    if [[ "$code" == "401" || "$code" == "402" || "$code" == "429" ]]; then
      echo "Stopping: check your API key, credits or rate limit, then run this again."
      break
    fi
  fi
done

echo ""
echo "Recorded $made new, skipped $skipped already done, $failed failed."
cd "$HOME/Downloads" && rm -f battle-mage-voices.zip && zip -qr battle-mage-voices.zip battle-mage-voices -x "*.DS_Store"
echo "Zip ready: ~/Downloads/battle-mage-voices.zip — send it back to Claude."
open -R "$HOME/Downloads/battle-mage-voices.zip" 2>/dev/null
echo ""
echo -n "Press Enter to close this window."
read DUMMY
