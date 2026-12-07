/**
 * Placeholder pixel-art sprites (16-bit arcade style). Every sprite faces RIGHT;
 * the renderer flips horizontally when facing left. Frame 0 = idle/walk A,
 * frame 1 = walk B, extra frames as noted.
 *
 * To replace with final art: drop a PNG strip into public/assets/... and set
 * `file` on the matching entry in manifest.ts. No game logic changes needed.
 */
import { map, variant, type PixelMap } from './pixel';
import { ICON_SPECS_2, SPRITE_SPECS_2 } from './sprites2';

const wizardBase = map([
  '.......kk.........',
  '......kPpk........',
  '......kPppk.......',
  '.....kPpppk.......',
  '.....kPppvk....kk.',
  '....kPppppvk..kcOk',
  '...kyyyyyyyyk.kcck',
  '..kkkkkkkkkkkk.kk.',
  '.....kssssk....bk.',
  '.....ksskSk....b..',
  '.....kWWWWk....b..',
  '....kpWWWWpk...b..',
  '...kPpkWWkppk.sb..',
  '...kPppkkpppkksb..',
  '...kPppppyppppkb..',
  '...kPppppyppvk.b..',
  '..kPpppppyppvk.b..',
  '..kPpppppyppvvkb..',
  '..kPppppppyppvkb..',
  '.kPpppppppyppvvkb.',
  '.kkkkkBBkkkBBkkkb.',
  '......kk...kk.....',
]);
const wizardWalk = variant(wizardBase, {
  20: '.kkkkBBkkkkkBBkkb.',
  21: '.....kk.....kk....',
});
const wizardCast = variant(wizardBase, {
  4: '.....kPppvk...kOk.',
  5: '....kPppppvk.kOwOk',
  6: '...kyyyyyyyyk.kOk.',
  12: '...kPpkWWkppkks...',
  13: '...kPppkkpppkkb...',
});

const goblin = map([
  '............',
  '..kk...kk...',
  '.kGgkkkkgGk.',
  '..kgggggk...',
  '.kgEkggEkk..',
  '..kgglllgk..',
  '...kkkkkkmk.',
  '..kRrrrRkmk.',
  '..kgRrrRgkk.',
  '...kRrrRk...',
  '...kGk.kGk..',
  '...kk...kk..',
]);
const goblinWalk = variant(goblin, { 10: '..kGk...kGk.', 11: '..kk.....kk.' });

const archer = map([
  '............',
  '...kkkkk....',
  '..kbbbbbk...',
  '.kbgggggbk.k',
  '.kbgEkgEkbkb',
  '..kgglllgk.b',
  '...kkkkkk..b',
  '..kGbbbGkssb',
  '..kgbbbgk..b',
  '...kbbbk..kb',
  '...kGk.kGk.k',
  '...kk...kk..',
]);
const archerWalk = variant(archer, { 10: '..kGk...kGkk', 11: '..kk.....kk.' });
const archerDraw = variant(archer, {
  3: '.kbgggggbkk.',
  4: '.kbgEkgEkbkb',
  7: '..kGbbbGsssb',
  8: '..kgbbbgk.kb',
});

const orc = map([
  '......................',
  '........kkkkkk........',
  '.......kGggggGk...kkk.',
  '......kGggggggGk.kmmMk',
  '......kgEkggEkgk.kmmMk',
  '......kggggggggk..kmk.',
  '......kgwkkkkwgk..kbk.',
  '.......kgggggk....kbk.',
  '....kkkMMMMMMMkk..kbk.',
  '...kGgkMmmmmmMkgk.kbk.',
  '..kGggkMmmmmmMkggkkbk.',
  '..kGggkMMMMMMMkgggsbk.',
  '..kGgk.kbbybbk.kGgkbk.',
  '..kGgk.kbbbbbk..kkkbk.',
  '...kk.kBBBBBBBk...kbk.',
  '......kGgk.kGgk...kk..',
  '......kGgk.kGgk.......',
  '.....kBBBk.kBBBk......',
  '.....kkkkk.kkkkk......',
]);
const orcWalk = variant(orc, {
  15: '.....kGgk...kGgk......',
  16: '.....kGgk...kGgk......',
  17: '....kBBBk...kBBBk.....',
  18: '....kkkkk...kkkkk.....',
});
/** Axe raised overhead — the smash telegraph pose. */
const orcRaise = map([
  '..............kkk.....',
  '.............kmmMk....',
  '.......kkkkkkkmmMk....',
  '......kGggggGk.kbk....',
  '.....kGggggggGkbk.....',
  '.....kgEkggEkgkbk.....',
  '.....kggggggggksk.....',
  '.....kgwkkkkwgkk......',
  '......kgggggk.........',
  '....kkkMMMMMMMkk......',
  '...kGgkMmmmmmMkGk.....',
  '..kGggkMmmmmmMkGgk....',
  '..kGggkMMMMMMMkkk.....',
  '..kGgk.kbbybbk........',
  '..kGgk.kbbbbbk........',
  '...kk.kBBBBBBBk.......',
  '......kGgk.kGgk.......',
  '.....kBBBk.kBBBk......',
  '.....kkkkk.kkkkk......',
]);

const skeleton = map([
  '...kkkkk....',
  '..kxxxxxk...',
  '..kxnxxnk...',
  '..kxxxxxk...',
  '...kxkxk..k.',
  '....kxk..kmk',
  '..kkxxxkkkmk',
  '.kxkXxXkxkmk',
  '.kx.kxk.xkmk',
  '...kXxXk.kk.',
  '....kxk.....',
  '...kXkXk....',
  '...kx.xk....',
  '...kx.xk....',
  '..kxk.kxk...',
  '..kk...kk...',
]);
const skeletonWalk = variant(skeleton, {
  12: '..kx...xk...',
  13: '..kx...xk...',
  14: '.kxk...kxk..',
  15: '.kk.....kk..',
});
const bonePile = map([
  '............',
  '............',
  '...kk..kk...',
  '..kxxkkxxk..',
  '.kxXxxxXxxk.',
  'kxxkxXxkxXxk',
  '.kkkkkkkkkk.',
]);

const witch = map([
  '........kk......',
  '.......ktk......',
  '......kttk......',
  '......ktvk......',
  '.....kttvk......',
  '.....ktttk......',
  '....kttttvk.....',
  '..kkqqqqqqqkk...',
  '.ktttttttttttk..',
  '....khssssk.....',
  '....khsEsSk.....',
  '....khssssk...q.',
  '...khkvvvvk..qQq',
  '..kh.kvvvvkkssq.',
  '....kvtvvvvkk...',
  '...kvttvvvvk....',
  '...kvtvvvvvvk...',
  '..kvttvvvvvvk...',
  '..kvtvvvvvvvvk..',
  '..kkkkkkkkkkkk..',
]);
const witchWalk = variant(witch, { 18: '.kvtvvvvvvvvvk..', 19: '.kkkkkkkkkkkkk..' });
const witchCast = variant(witch, {
  10: '....khsEsSk..qq.',
  11: '....khssssk.qwwq',
  12: '...khkvvvvkkqwwq',
  13: '..kh.kvvvvkssqq.',
});

const imp = map([
  '.k......k.',
  '.kk.kk.kk.',
  '..krrrrk..',
  '.krErrErk.',
  'kRkrrrrkRk',
  'kRRkrrkRRk',
  '.k.krrk.k.',
  '...krrk...',
  '...k..k...',
]);
const impFlap = variant(imp, {
  4: '..krrrrrk.',
  5: '.kRkrrkRk.',
  6: 'kRRkrrkRRk',
});

const goblinKing = map([
  '........y...y...y.........',
  '........yy.yYy.yy.........',
  '........yyyyyyyyy.........',
  '........yrYyyYryy.........',
  '.......kkkkkkkkkkk........',
  '..kk..kGgggggggggGk..kk...',
  '..kGkkGgggggggggggGkkGk...',
  '...kGGggEEkgggEEkggGGk....',
  '....kkgggggggggggggkk.....',
  '......kgglwkkkkwlggk...ky.',
  '......kgggwwwwwwgggk..kyYk',
  '.......kgggggggggk.....kbk',
  '.....kRRkkkkkkkkkRRk..kbk.',
  '....kRrrkyyyyyyykrrRkkbk..',
  '...kRrrkgkyYYyykgkrrsbk...',
  '...kRrrkgkyyyyykgkrrbk....',
  '..kRrrrkgkRRRRRkgk.kRk....',
  '..kRrrrkgkRrrrRkgk.kRk....',
  '..kRrrrrkkRrrrRkk..kRk....',
  '..kRrrrrrkRrrrRk...kRk....',
  '.kRrrrrrrkRRRRRk...kRk....',
  '.kRrrrrrkkGgkGgkk...kk....',
  '.kRrrrrk.kGgkGgk..........',
  '.kkkkkk.kBBBkBBBk.........',
  '........kkkkkkkkk.........',
]);
const goblinKingWalk = variant(goblinKing, {
  21: '.kRrrrrrkGgk.kGgk...kk....',
  22: '.kRrrrrkkGgk.kGgk.........',
  23: '.kkkkkkkBBBk.kBBBk........',
  24: '.......kkkkk.kkkkk........',
});

const grandWitch = map([
  '..........kk..........',
  '.........kttk.........',
  '........kttk..........',
  '........kttvk.........',
  '.......kttvk..........',
  '.......ktttvk.........',
  '......kttttvk.........',
  '......kqqqqqqk........',
  '...kkkttttttttkkk.....',
  '.kktttttttttttttttkk..',
  '......kRsssssRk.......',
  '......kRsEssEsRk......',
  '......kRsssssRk...qq..',
  '.....kRkssqsskRk.qQQq.',
  '.....kRvkkkkkvRk.kqqk.',
  '....kvvvvyyyvvvvk.kbk.',
  '...kvtvvvyvvvvtvkkskb.',
  '..kvttvvvyvvvvttvk.kb.',
  '..kvtvvvvyvvvvvtvk.kb.',
  '.kvttvvvvyvvvvvttvkkb.',
  '.kvtvvvvvyvvvvvvtvkkb.',
  'kvttvvvvvyvvvvvvttvkb.',
  'kvtvvvvvvyvvvvvvvtvkb.',
  'kvvtvtvvtvvtvvtvtvvkb.',
  '.kv.kv.kv.kv.kv.kvk.k.',
  '..k..k..k..k..k..k....',
]);
const grandWitchSway = variant(grandWitch, {
  24: 'kv.kv.kv.kv.kv.kv.k.k.',
  25: '.k..k..k..k..k..k.....',
});
const grandWitchCast = variant(grandWitch, {
  11: '......kRsEssEsRk.qqq..',
  12: '......kRsssssRk.qwwwq.',
  13: '.....kRkssqsskRkqwwwq.',
  14: '.....kRvkkkkkvRk.qqq..',
});

// ───────── Projectiles & pickups ─────────
const projMissile = map(['..PP..', '.PwwP.', 'PwwwwP', 'PwwwwP', '.PwwP.', '..PP..']);
const projFireball = map([
  '..........',
  '.....oo...',
  '..o.oOOoo.',
  '.ooOOwwOOo',
  'oooOOwwOOo',
  '..ooOOOoo.',
  '.....oo...',
  '..........',
]);
const projIce = map(['....cc....', '.ccwwwcc..', 'cwwwwwwwwc', '.ccwwwcc..', '....cc....']);
const projBolt = map(['......ww....', 'cc..wwcc..ww', '.cwwc..cwwc.', '..cc....cc..']);
const projArrow = map(['k.......k.', 'bbbbbbbbmm', 'k.......k.']);
const projCurse = map(['...kkk...', '..kqqqk..', '.kqQQQqk.', 'kqQtttQqk', 'kqQtqtQqk', 'kqQtttQqk', '.kqQQQqk.', '..kqqqk..', '...kkk...']);
const projEnemyBullet = map(['..kkk..', '.krrrk.', 'krOOOrk', 'krOwOrk', 'krOOOrk', '.krrrk.', '..kkk..']);
const projShard = map(['.cc.', 'cwwc', '.cc.']);
const projBall = map(['..cwc..', '.cwwwc.', 'cwwwwwc', 'wwwwwww', 'cwwwwwc', '.cwwwc.', '..cwc..']);
const meteor = map([
  '....kkkk..',
  '..kkOOOOk.',
  '.kOOyyOOok',
  'kOoyyyyOok',
  'kOoyyyyoRk',
  'kooOyyoRRk',
  '.kRooooRk.',
  '..kkRRkk..',
]);

const crystalBlue = map(['..w..', '.wcc.', 'wcccC', 'ccccC', '.cCC.', '..C..']);
const crystalPurple = map(['..w..', '.wPP.', 'wPPPp', 'PPPPp', '.Ppp.', '..p..']);
const crystalGold = map(['...w...', '..wOO..', '.wOOOy.', 'wOOOOyY', 'OOOOyyY', '.Oyyyy.', '..yYY..', '...Y...']);
const coin = map(['.kkkk.', 'kyyyyk', 'kyOyYk', 'kyyyYk', 'kYYYYk', '.kkkk.']);
const heart = map(['.kk.kk.', 'krrkrrk', 'krwrrrk', 'krrrrrk', '.krrrk.', '..krk..', '...k...']);

// ───────── Spell icons (12x12) ─────────
const ICONS: Record<string, PixelMap> = {
  magic_missile: map(['.....P......', '.....P......', '....PwP.....', 'PPPPwwwPPPP.', '.PPwwwwwPP..', '..PwwwwwP...', '..PwP.PwP...', '.PP.....PP..', '............']),
  fireball: map(['......oo....', '....oooOo...', '..ooOOOOOo..', '.ooOOwwwOOo.', 'ooOOwwwwwOo.', 'ooOOwwwwwOo.', '.ooOOwwwOOo.', '..ooOOOOOo..', '....ooooo...']),
  flame_wall: map(['..o...o...o.', '.oOo.oOo.oOo', '.oOo.oOo.oOo', 'oOwOooOwOoOw', 'oOwOoOOwOoOw', 'ooOOoOOOOoOO', 'BBBBBBBBBBBB', 'kkkkkkkkkkkk']),
  flamethrower: map(['bk..........', 'bbk...oo....', 'bbbkoOOoo...', 'bbbOOwwOOoo.', 'bbbOOwwOOooo', 'bbbkoOOoo...', 'bbk...oo....', 'bk..........']),
  meteor_shower: map(['o.....o.....', '.o.....o....', '..oO....oO..', '...Oy....Oy.', '...kOyk...k.', '....kk......', '..r.r.r.r...', 'RRRRRRRRRRRR']),
  ice_shards: map(['....cc......', '..ccwwcc....', 'cwwwwwwwcc..', '..ccwwcc....', '....cc.cc...', '...ccwwwwcc.', '.cwwwwwwwwwc', '...ccwwwwcc.', '.....cc.....']),
  frost_nova: map(['.....c......', '..c..w..c...', '...cwwwc....', '.c.wcCcw.c..', 'cwwcC.Ccwwc.', '.c.wcCcw.c..', '...cwwwc....', '..c..w..c...', '.....c......']),
  blizzard: map(['..WWWWWW....', '.WwwwwwwW...', 'WwwwwwwwwW..', '.WWWWWWWW...', '..c..c..c...', '.c..w..c..w.', '...c..w..c..', '.w..c..c..w.']),
  absolute_zero: map(['.....w......', '..w..w..w...', '...w.w.w....', '.....w......', 'wwwwwCwwwww.', '.....w......', '...w.w.w....', '..w..w..w...', '.....w......']),
  lightning_bolt: map(['.......ww...', '......wcc...', '.....wcc....', '....wccccw..', '...wwwwcc...', '.....wcc....', '....wcc.....', '...wc.......', '..w.........']),
  ball_lightning: map(['.c...w...c..', '..c.ccc.c...', '...cwwwc....', '.wcwwwwwcw..', '...cwwwc....', '..c.ccc.c...', '.c...w...c..']),
  thunderstorm: map(['.WWWWWWWWW..', 'WWzzzzzzzWW.', '.WWWWWWWWW..', '...w....w...', '..wc...wc...', '.wcw..wcw...', '..wc...wc...', '.w....w.....']),
  dash: map(['............', '..PP........', '.PPPP..PP...', 'PPwwPPPwwPP.', '.PPPP..PP...', '..PP........']),
  unleash: map(['.....y......', '..y..y..y...', '...yyyyy....', '.yyyOwOyyy..', '...yyyyy....', '..y..y..y...', '.....y......']),
};

export interface SpriteSpec {
  key: string;
  frames: PixelMap[];
  /** Pivot in pixels from top-left (feet for characters, centre for projectiles). */
  pivot?: [number, number];
}

export const SPRITE_SPECS: SpriteSpec[] = [
  { key: 'wizard', frames: [wizardBase, wizardWalk, wizardCast] },
  { key: 'goblin', frames: [goblin, goblinWalk] },
  { key: 'goblin_archer', frames: [archer, archerWalk, archerDraw] },
  { key: 'orc', frames: [orc, orcWalk, orcRaise] },
  { key: 'skeleton', frames: [skeleton, skeletonWalk] },
  { key: 'bone_pile', frames: [bonePile] },
  { key: 'witch', frames: [witch, witchWalk, witchCast] },
  { key: 'imp', frames: [imp, impFlap] },
  { key: 'goblin_king', frames: [goblinKing, goblinKingWalk] },
  { key: 'grand_witch', frames: [grandWitch, grandWitchSway, grandWitchCast] },
  { key: 'p_missile', frames: [projMissile] },
  { key: 'p_fireball', frames: [projFireball] },
  { key: 'p_ice', frames: [projIce] },
  { key: 'p_bolt', frames: [projBolt] },
  { key: 'p_arrow', frames: [projArrow] },
  { key: 'p_curse', frames: [projCurse] },
  { key: 'p_bullet', frames: [projEnemyBullet] },
  { key: 'p_shard', frames: [projShard] },
  { key: 'p_ball', frames: [projBall] },
  { key: 'meteor', frames: [meteor] },
  { key: 'crystal_blue', frames: [crystalBlue] },
  { key: 'crystal_purple', frames: [crystalPurple] },
  { key: 'crystal_gold', frames: [crystalGold] },
  { key: 'coin', frames: [coin] },
  { key: 'heart', frames: [heart] },
  ...SPRITE_SPECS_2,
];

export const ICON_SPECS: Record<string, PixelMap> = { ...ICONS, ...ICON_SPECS_2 };
