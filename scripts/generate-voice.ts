/**
 * Record every BATTLE MAGE voice line with ElevenLabs, straight into the game.
 *
 *   ELEVENLABS_API_KEY=your_key npx vite-node scripts/generate-voice.ts
 *
 * The announcer voice defaults to the studio's chosen voice (3VkFsBHdRPqWKsitgYhJ).
 * Options (env):
 *   ELEVENLABS_VOICE_ID   announcer voice (default 3VkFsBHdRPqWKsitgYhJ)
 *   BOSS_VOICE_ID         Goblin King voice (default dG7SBJDxDoZkQUrwvqrD)
 *   GOBLIN_KING_VOICE_ID  override for the Goblin King lines (gk_*)
 *   GRAND_WITCH_VOICE_ID  Grand Witch voice (default sssn4wp3AspuK2kvy3Ym)
 *   BOSSES=announcer      record the boss lines with the announcer voice instead
 *   ELEVEN_MODEL          eleven_v3 (default) | eleven_v4 | eleven_multilingual_v2
 *   ONLY                  only slugs starting with this, e.g. ONLY=double   (cheap test run)
 *   FORCE=1               re-record files that already exist (costs credits again)
 *   DRY=1                 list what would be recorded and the character cost; calls nothing
 *   MANIFEST_ONLY=1       just rebuild the manifest from the mp3s on disk (after recording by hand)
 *
 * Files land in public/assets/audio/announcer/<slug>.mp3 and manifest.json there is
 * rewritten from what's on disk, so the game only plays lines that exist. Existing
 * files are skipped, so re-running never double-spends credits. Your API key is read
 * from the environment only and is never written anywhere.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { VOICE_LINES, type VoiceSlug } from '../src/audio/audio';

const DIR = 'public/assets/audio/announcer';
const KEY = process.env.ELEVENLABS_API_KEY ?? '';
const ANNOUNCER = process.env.ELEVENLABS_VOICE_ID ?? '3VkFsBHdRPqWKsitgYhJ';
const BOSS = process.env.BOSS_VOICE_ID ?? 'dG7SBJDxDoZkQUrwvqrD';
const MODEL = process.env.ELEVEN_MODEL ?? 'eleven_v3';
const ONLY = process.env.ONLY ?? '';
const FORCE = process.env.FORCE === '1';
const DRY = process.env.DRY === '1';
const BOSSES_AS_ANNOUNCER = process.env.BOSSES === 'announcer';

/** Acting direction for v3/v4 models (audio tags are read as direction, not spoken). */
const TAGS = MODEL.startsWith('eleven_v3') || MODEL.startsWith('eleven_v4');
const DIRECTION: Partial<Record<VoiceSlug, string>> = {
  game_over: '[grim]', gk_death: '[weakly]', gw_death: '[gasping]', gw_illusions: '[mocking whisper]',
  gk_summon: '[cackling]', gk_enraged: '[furious]', gw_enraged: '[furious]', title: '[epic]',
};

function voiceFor(slug: VoiceSlug): string | null {
  if (slug.startsWith('gk_')) return process.env.GOBLIN_KING_VOICE_ID ?? (BOSSES_AS_ANNOUNCER ? ANNOUNCER : BOSS);
  if (slug.startsWith('gw_')) return process.env.GRAND_WITCH_VOICE_ID ?? (BOSSES_AS_ANNOUNCER ? ANNOUNCER : 'sssn4wp3AspuK2kvy3Ym');
  return ANNOUNCER;
}

function textFor(slug: VoiceSlug): string {
  const line = VOICE_LINES[slug];
  if (!TAGS) return line;
  const tag = DIRECTION[slug] ?? (slug.startsWith('g') && slug[2] === '_' ? '' : '[shouting]');
  return `${tag} ${line}`.trim();
}

function writeManifest() {
  const lines = readdirSync(DIR).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)).filter((s) => s in VOICE_LINES).sort();
  writeFileSync(`${DIR}/manifest.json`, JSON.stringify({ lines }, null, 2) + '\n');
  console.log(`manifest: ${lines.length}/${Object.keys(VOICE_LINES).length} lines recorded`);
}

async function main() {
  mkdirSync(DIR, { recursive: true });
  if (process.env.MANIFEST_ONLY === '1') return writeManifest();
  const todo = (Object.keys(VOICE_LINES) as VoiceSlug[]).filter((s) => s.startsWith(ONLY) && (FORCE || !existsSync(`${DIR}/${s}.mp3`)));
  const plan = todo.map((slug) => ({ slug, voice: voiceFor(slug), text: textFor(slug) }));
  const skipped = plan.filter((p) => !p.voice);
  const run = plan.filter((p) => p.voice);
  const chars = run.reduce((n, p) => n + p.text.length, 0);
  console.log(`${run.length} lines to record (${chars} characters) with ${MODEL}${skipped.length ? `; skipping ${skipped.length} boss lines (set GOBLIN_KING_VOICE_ID / GRAND_WITCH_VOICE_ID, or BOSSES=announcer)` : ''}`);
  if (DRY) {
    for (const p of run) console.log(`  ${p.slug.padEnd(20)} ${p.voice}  ${p.text}`);
    return;
  }
  if (!KEY) throw new Error('Set ELEVENLABS_API_KEY (ElevenLabs → profile → API Keys).');
  for (const p of run) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${p.voice}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({
        text: p.text,
        model_id: MODEL,
        voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.6, use_speaker_boost: true },
      }),
    });
    if (!res.ok) {
      console.error(`  ${p.slug}: HTTP ${res.status} ${await res.text()}`);
      if (res.status === 401 || res.status === 402 || res.status === 429) break;
      continue;
    }
    writeFileSync(`${DIR}/${p.slug}.mp3`, Buffer.from(await res.arrayBuffer()));
    console.log(`  recorded ${p.slug}`);
  }
  writeManifest();
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
