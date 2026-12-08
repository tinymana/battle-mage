#!/bin/zsh
# BATTLE MAGE — record every sound effect with ElevenLabs (Sound Effects v3).
# If double-clicking does nothing, open Terminal and run:  zsh ~/Downloads/battle_mage_sfx.command
# Files go to ~/Downloads/battle-mage-sfx/ and are zipped to
# ~/Downloads/battle-mage-sfx.zip — send that zip back to Claude.
# Already-recorded sounds are skipped, so running it again never double-spends credits.
# To retake one, delete its .mp3 from the folder and run again.

MODEL="${ELEVEN_SFX_MODEL:-eleven_text_to_sound_v3}"
OUT="$HOME/Downloads/battle-mage-sfx"
mkdir -p "$OUT"

echo ""
echo "BATTLE MAGE sound effects recorder"
echo "Model: $MODEL"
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

STYLE="punchy retro 16-bit arcade game sound effect, dry, no music, no voice"

# file | seconds | description
SFX_LIST=(
  # ── spells ──
  "cast_arcane|0.6|quick sparkling magic missile launch, bright whoosh with a crystal chime"
  "cast_fire|0.7|fireball launch, roaring burst of flame whooshing away"
  "cast_frost|0.6|ice shard launch, sharp crystalline crack and cold whoosh"
  "cast_lightning|0.6|lightning bolt zap, crackling electric snap"
  "zap|0.5|short electric arc jumping between targets, buzzing crackle"
  "nova|1.0|expanding magic shockwave ring, deep whump with shimmering tail"
  "freeze|0.8|enemy freezing solid, ice crystallizing and crackling"
  "burn|0.8|enemy catching fire, sizzling crackling flames"
  "meteor|1.5|meteor falling from the sky with a rising whistle, then a massive impact"
  "thunder|1.5|huge thunder crack right overhead, rumbling boom"
  "explosion|1.0|chunky arcade explosion, crunchy boom with debris"
  "curse|0.8|dark curse spell, eerie hissing whisper and low drone"
  "summon|1.0|dark summoning portal opening, swirling magic and low rumble"
  "teleport|0.6|wizard teleport blink, quick reverse whoosh and sparkle pop"
  "raise|1.2|skeletons clawing up out of the earth, bones rattling and dirt crumbling"
  "howl|1.2|wolf pack howl, two wolves howling together"
  "breath|1.5|dragon breathing a cone of fire, roaring flamethrower blast"
  # ── hero bolts & spell fusions (v0.10) ──
  "crystal|0.5|volley of small magic crystal shards launched, glassy shimmering chime whoosh"
  "sword|0.5|knight sword swing releasing a wave of holy light, steel whoosh with a bright ring"
  "bow|0.4|bow string twang and arrow thwip, quick and sharp"
  "skull|0.7|ghostly screaming skull launched, eerie descending shriek with a hollow whoosh"
  "fusion|1.0|two elements colliding in a magic reaction, crackling burst with a rising sparkle chord"
  "portal|0.8|magic portal swirling open on the ground, low whoomp and swirling hum"
  "volley|1.0|bow drawn back hard and a volley of arrows released at once, creak then a big whoosh"
  # ── combat ──
  "hit|0.5|meaty punch impact on a monster, crunchy thwack"
  "crit|0.5|critical hit, heavy crunchy impact with a bright metallic ring"
  "splat|0.5|gory wet splat, monster bursting into chunks, cartoon arcade gore"
  "enemy_die|0.5|small monster death squeal, short goblin shriek"
  "bone|0.5|skeleton collapsing into a pile of rattling bones"
  "block|0.5|weapon bouncing off a steel shield, sharp metallic clang"
  "smash|0.7|huge axe slamming into the ground, heavy thud with rocks cracking"
  "arrow|0.5|arrow loosed from a bow, twang and fast whoosh"
  "trap|0.6|magic rune trap arming then bursting, rising hum and pop"
  "telegraph|0.5|short warning beep-beep, alarm before an attack"
  "dash|0.5|quick air dash whoosh"
  "player_hurt|0.5|young wizard grunting in pain, short hurt grunt"
  "death|2.0|hero death, dramatic descending arcade game over sting with a fading magical whoosh"
  "boss_roar|2.0|giant monster boss roar, deep and terrifying"
  # ── pickups & progress ──
  "pickup|0.5|tiny bright crystal pickup blip"
  "coin|0.5|gold coin pickup, classic arcade coin clink"
  "heal|0.8|healing sparkle, warm rising chime"
  "legendary|1.5|legendary item drop, heavenly choir shimmer and golden chime"
  "equip|0.6|equipping armor, leather and metal clink"
  "level_up|1.2|level up jingle, rising arpeggio of bright chimes"
  "skill_learn|0.7|learning a new spell, magical chime and page turn"
  "extra_life|1.5|extra life 1UP fanfare, triumphant retro arcade jingle"
  "panic|1.5|power surge, magic energy charging up to maximum with a rising roar"
  "wave_start|1.2|arena gate opening, heavy portcullis rising with a war horn blast"
  "wave_clear|1.5|wave cleared victory sting, short triumphant arcade jingle"
  "fanfare|2.0|celebration fanfare, heroic brass and cymbal crash, arcade style"
  "combo|0.5|combo counter tick up, punchy arcade hit-counter blip"
  "combo_break|1.0|combo broken, glass shattering with a descending buzz"
  # ── the farm ──
  "moo|1.0|a cow mooing happily"
  "cluck|0.6|a chicken clucking excitedly"
  "rescue|0.8|animal rescued, happy sparkling rescue jingle"
  # ── menus ──
  "ui_click|0.5|crisp menu select click, retro arcade"
  "ui_back|0.5|soft menu back blip, retro arcade"
)

record() {  # record <file> <seconds> <description> -> sets CODE
  CODE=$(curl -sS -o "$OUT/$1.mp3" -w "%{http_code}" \
    -X POST "https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128" \
    -H "xi-api-key: $ELEVENLABS_API_KEY" -H "Content-Type: application/json" \
    -d "{\"text\": \"$3, $STYLE\", \"duration_seconds\": $2, \"prompt_influence\": 0.6, \"model_id\": \"$MODEL\"}")
}

explain() {  # explain <http code> <file>
  local body; body=$(cat "$OUT/$2.mp3" 2>/dev/null)
  rm -f "$OUT/$2.mp3"
  echo ""
  echo "ElevenLabs said (HTTP $1): $body"
  echo ""
  if [[ "$1" == "000" ]]; then
    echo ">>> Couldn't reach ElevenLabs. Check your internet connection and run this again."
  elif [[ "$body" == *missing_permissions* || "$body" == *permission* ]]; then
    echo ">>> Your API key isn't allowed to make sound effects."
    echo "    In ElevenLabs: Developers → API Keys → edit this key → turn on 'Sound Effects'"
    echo "    (or make a new key with it on), then run this again."
  elif [[ "$1" == "401" ]]; then
    echo ">>> That API key was rejected. Copy it again from ElevenLabs → Developers → API Keys."
  elif [[ "$1" == "402" || "$body" == *quota* || "$body" == *credits* ]]; then
    echo ">>> Out of credits, or your plan doesn't include sound effects."
  elif [[ "$1" == "429" ]]; then
    echo ">>> Too many requests at once. Wait a minute and run this again; finished sounds are kept."
  fi
}

# Check the key and model on one short sound before doing the rest.
echo "Testing your key with one sound first..."
TEST_FILE="ui_click"
if [[ ! -s "$OUT/$TEST_FILE.mp3" ]]; then
  record "$TEST_FILE" 0.5 "crisp menu select click, retro arcade"
  if [[ "$CODE" == "400" || "$CODE" == "422" ]] && [[ "$MODEL" == "eleven_text_to_sound_v3" ]]; then
    echo "  The newest sound model isn't available on this account; using the standard one."
    MODEL="eleven_text_to_sound_v2"
    record "$TEST_FILE" 0.5 "crisp menu select click, retro arcade"
  fi
  if [[ "$CODE" != "200" ]]; then
    explain "$CODE" "$TEST_FILE"
    echo ""
    echo -n "Press Enter to close this window."; read DUMMY
    exit 1
  fi
fi
echo "  Key works. Recording the rest (about 50 sounds, a few minutes)..."
echo ""

made=0; skipped=0; failed=0
for entry in "${SFX_LIST[@]}"; do
  IFS="|" read -r file secs desc <<< "$entry"
  if [[ -s "$OUT/$file.mp3" ]]; then skipped=$((skipped+1)); continue; fi
  echo -n "  recording $file ... "
  record "$file" "$secs" "$desc"
  if [[ "$CODE" == "200" ]]; then
    echo "done"
    made=$((made+1))
  else
    echo "FAILED"
    explain "$CODE" "$file"
    failed=$((failed+1))
    if [[ "$CODE" == "401" || "$CODE" == "402" || "$CODE" == "429" ]]; then
      echo "Stopping here. Fix that, then run this again; finished sounds are kept."
      break
    fi
  fi
done

echo ""
echo "Recorded $made new, skipped $skipped already done, $failed failed."
cd "$HOME/Downloads" && rm -f battle-mage-sfx.zip && zip -qr battle-mage-sfx.zip battle-mage-sfx -x "*.DS_Store"
echo "Zip ready: ~/Downloads/battle-mage-sfx.zip — send it back to Claude."
open -R "$HOME/Downloads/battle-mage-sfx.zip" 2>/dev/null
echo ""
echo -n "Press Enter to close this window."
read DUMMY
