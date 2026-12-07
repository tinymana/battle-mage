/**
 * Phase 2 placeholder sprites: the Royal Army, the dead, dragons, the bosses
 * and the Mad King. Same rules as sprites.ts: face right, frame 0 idle/walk A.
 */
import { map, variant, type PixelMap } from './pixel';
import type { SpriteSpec } from './sprites';

const knight = map([
  '....rR........',
  '...rRk........',
  '..kmmmk.......',
  '.kmMMMmk......',
  '.kmkkkmk......',
  '.kmmmmmk..kk..',
  '..kmmmk..kYYk.',
  '.kMmmmMk.kYrYk',
  'kMmMmmMmkkrYrk',
  'kMmMmmMmkkYrYk',
  'kMmkMMkmkkrYrk',
  '.kk.kMMk.kYYYk',
  '....kmmk..kYk.',
  '...kMkkMk..k..',
  '...kmk.kmk....',
  '...kmk.kmk....',
  '..kMMk.kMMk...',
  '..kkk...kkk...',
]);
const knightWalk = variant(knight, {
  14: '..kmk...kmk...',
  15: '..kmk...kmk...',
  16: '.kMMk...kMMk..',
  17: '.kkk.....kkk..',
});
/** Lowered lance — charge telegraph. */
const knightCharge = variant(knight, {
  6: '..kmmmk..kYYk.',
  7: '.kMmmmMkmmmmmm',
  8: 'kMmMmmMmkkrYrk',
});

const royalArcher = map([
  '....kkk.....',
  '...kmmmk..k.',
  '...kmskk.kb.',
  '...kssk..k.b',
  '....kk...k.b',
  '..kRyyRk.k.b',
  '.kRRyyRRksbb',
  '.ks.RyR..k.b',
  '....RyR..k.b',
  '...kRRRk.kb.',
  '...kBkBk..k.',
  '...kB.kB....',
  '..kBB.kBB...',
  '..kkk..kkk..',
]);
const royalArcherWalk = variant(royalArcher, { 11: '..kB...kB...', 12: '.kBB...kBB..', 13: '.kkk...kkk..' });
const royalArcherDraw = variant(royalArcher, { 6: '.kRRyyRRssbb', 7: '.k..RyR..k.b' });

const royalGuard = map([
  '...kyk......m.',
  '..kyyyk....kmk',
  '..kmmmk.....b.',
  '.kmkkkmk....b.',
  '.kmmmmmk....b.',
  '..kmmmkkkkk.b.',
  '.kyRRRykrrrkb.',
  'kyRRyRRkrYrkbs',
  'kyRRyRRkrYrkb.',
  'kyRyyyRkYYYkb.',
  '.kRRyRRkrYrkb.',
  '..kRRRkkrrrkb.',
  '..kMkkMk.kk.b.',
  '..kmk.kmk...b.',
  '..kmk.kmk...b.',
  '.kMMk.kMMk..k.',
  '.kkk...kkk....',
]);
const royalGuardWalk = variant(royalGuard, { 13: '.kmk...kmk..b.', 14: '.kmk...kmk..b.', 15: 'kMMk...kMMk.k.', 16: 'kkk.....kkk...' });
const royalGuardThrust = variant(royalGuard, {
  0: '...kyk........',
  1: '..kyyyk.......',
  2: '..kmmmk.......',
  7: 'kyRRyRRkrYrkbbbbm',
});

const troll = map([
  '......................',
  '.......kkkkkk.........',
  '......kzzzzzzk........',
  '.....kzzWzzWzzk.......',
  '.....kzekzzekzk.......',
  '.....kzzzzzzzzk.......',
  '.....kzwkkkkwzk...kk..',
  '......kzzzzzzk...kbBk.',
  '...kkkkzzzzzzkkkkbBBk.',
  '..kzzzkzzGGzzkzzkbBk..',
  '.kzzzzkzGGGGzkzzzbk...',
  '.kzzzzkzzGGzzkzzskk...',
  '.kzzzkkzzzzzzkkzzk....',
  '.kzzzk.kBBBBk..kzk....',
  '.kzzk.kBBBBBBk..k.....',
  '..kk..kBBkkBBk........',
  '......kzzk.kzzk.......',
  '......kzzk.kzzk.......',
  '.....kzzzk.kzzzk......',
  '.....kkkkk.kkkkk......',
]);
const trollWalk = variant(troll, { 16: '.....kzzk...kzzk......', 17: '.....kzzk...kzzk......', 18: '....kzzzk...kzzzk.....', 19: '....kkkkk...kkkkk.....' });
const trollRaise = variant(troll, {
  0: '..................kk..',
  1: '.......kkkkkk....kbBk.',
  2: '......kzzzzzzk...kBBk.',
  6: '.....kzwkkkkwzkkskk...',
  7: '......kzzzzzzk.kk.....',
  8: '...kkkkzzzzzzkk.......',
});

const assassin = map([
  '....kkkk....',
  '...khhhhk...',
  '..khhhhhhk..',
  '..khkekekh..',
  '..khhhhhhk..',
  '...khhhhk.m.',
  '..khttttkkm.',
  '.kht.ttt.ks.',
  '.km..ttt....',
  '.m..khttk...',
  '....kt.tk...',
  '...kt...tk..',
  '...kk...kk..',
]);
const assassinWalk = variant(assassin, { 10: '...kt..tk...', 11: '..kt....tk..', 12: '..kk....kk..' });

const necromancer = map([
  '.....kkkk.....',
  '....kvvvvk....',
  '...kvvvvvvk.kk',
  '...kvkxxkvk.xX',
  '...kvxexexk.xx',
  '....kxxxxk..lk',
  '...kvkkkkvk.b.',
  '..kvvvGvvvvkb.',
  '.kvvvvGvvvvsb.',
  '.kvv.vGvv.kb..',
  '.kvv.vGvv..b..',
  '..k.kvvvvk.b..',
  '...kvvvvvvkb..',
  '...kvvvvvvvb..',
  '..kvvvvvvvvbk.',
  '..kvvvvvvvvvk.',
  '..kkkkkkkkkkk.',
]);
const necroCast = variant(necromancer, { 2: '...kvvvvvvk.ll', 3: '...kvkxxkvklxl', 4: '...kvxexexk.ll' });

const dragonA = map([
  '...........kk...............',
  '..........kRRk..............',
  '.........kRooRk.............',
  '........kRooooRk............',
  '.......kRoooooRk......kk....',
  '......kRooooooRk....kkrrk...',
  '.....kRooRRRooRkk..krrrEk...',
  '....kRRkkkkrrrrrrkkrrrrrrk..',
  '..kkkrrrrrrrrrrrrrrrrrkkOkk.',
  '.krrrrrrrOOOOOrrrrrrk..kOk..',
  'kRk.krrrOOOOOOOrrrrk........',
  'k...kkrrrrrrrrrrrkk.........',
  '......kkrk..krrk............',
  '.......krk...krk............',
  '.......kk....kk.............',
]);
const dragonB = variant(dragonA, {
  0: '............................',
  1: '............................',
  2: '............................',
  3: '.....................kk.....',
  4: '...................kkrrk....',
  5: '..................krrrEk....',
  6: '....kkkkkkkkkkkkkkrrrrrrk...',
  7: '...kRooooooooooRrrrrrrrk....',
  8: '..kRoooooooRRRRrrrrrkkOkk...',
  9: '.krrRRRRRRrOOOOrrrrk..kOk...',
});

const blackKnight = map([
  '.......kk.............',
  '......kRRk............',
  '.....kMnnMk...........',
  '....kMnnnnMk..........',
  '....kMkeekMk..........',
  '....kMnnnnMk....kkkk..',
  '.....kMnnMk....kMnnMk.',
  '....kMMnnMMk..kMnRnnMk',
  '...kMnnnnnnMk.kMnRRnMk',
  '..kMnnMnnMnnMkkMnRRnMk',
  '..kMnnMnnMnnMkkMnRnnMk',
  '..kMnkMnnMknMkkMnRRnMk',
  '..km.kMnnMk.mkkMnnnnMk',
  '..km.kMnnMk.mk.kMnnMk.',
  '..km.kMMMMk.mk..kMMk..',
  '..kmmkMnnMk.mk...kk...',
  '...kkkMkkMk.mk........',
  '.....kMk.kMkmk........',
  '.....kMk.kMkmk........',
  '....kMMk.kMMk.........',
  '....knnk.knnk.........',
  '....kkkk.kkkk.........',
]);
const blackKnightWalk = variant(blackKnight, { 17: '....kMk...kMkk........', 18: '....kMk...kMk.........', 19: '...kMMk...kMMk........', 20: '...knnk...knnk........', 21: '...kkkk...kkkk........' });
const blackKnightSweep = variant(blackKnight, {
  12: '..km.kMnnMkmmmmmmmmmm.',
  13: '..k..kMnnMk...........',
  14: '.....kMMMMk...........',
  15: '.....kMnnMk...........',
  16: '.....kMkkMk...........',
});

const ancientA = map([
  '..................kk........................',
  '.................kRRk.......................',
  '................kRooRk......................',
  '...............kRooooRk.....................',
  '..............kRooooooRk....................',
  '.............kRoooooooRk..........kkk.......',
  '............kRooooooooRk........kkRRRk......',
  '...........kRoooRRRoooRk.......kRRRRRRk.....',
  '..........kRooRRkkRRooRk......kRRRRRRERk....',
  '.........kRRRkkrrrkkRRRkk....kRRRRRRRRRk....',
  '.....kkkkkkrrrrrrrrrrrrrrrkkkRRRRRRRRRRRk...',
  '...kkrrrrrrrrrrrrrrrrrrrrrrrrRRRRRkkWkWkWk..',
  '..krrrrrrrrrOOOOOOOOOrrrrrrrrrrRRk..........',
  '.krrkkrrrrOOOOOOOOOOOOOrrrrrrrrRk..kWkWkWk..',
  'krk..krrrrOOOOOOOOOOOOOOrrrrrrrRRkkRRRRRRk..',
  'kk...krrrrrOOOOOOOOOOOOrrrrrrrrrrrRRRRRRk...',
  '.....kkrrrrrrrrrrrrrrrrrrrrrrkkkkkkkkkkk....',
  '.......kkrrrrkkkkkkkkrrrrrrkk...............',
  '.........krrk.......krrrk...................',
  '........krrrk.......krrrk...................',
  '........kWkWk.......kWkWk...................',
  '........kkkkk.......kkkkk...................',
]);
const ancientB = variant(ancientA, {
  0: '............................................',
  1: '............................................',
  2: '............................................',
  3: '............................................',
  4: '...................................kkk......',
  5: '.................................kkRRRk.....',
  6: '................................kRRRRRRk....',
  7: '...kkkkkkkkkkkkkkkkkkkkkk......kRRRRRRERk...',
  8: '..kRooooooooooooooooooooRk....kRRRRRRRRRk...',
  9: '.kRooooooRRRRRRRRRoooooooRkkkkRRRRRRRRRRk...',
});

const madKing = map([
  '.....y..y..y........',
  '.....yy.yy.yy.......',
  '.....yyyyyyyy.......',
  '.....yrYyyYry.......',
  '....kkkkkkkkkk......',
  '....kWssssssWk......',
  '....kWskssksWk......',
  '....kWssssssWk......',
  '...kWWWssssWWWk.....',
  '..kRkWWWWWWWWkRk....',
  '.kRRkkWWWWWWkkRRk.m.',
  '.kRRmMkWWWWkMmRRkmk.',
  'kRRRmMmyyyymMmRRkmk.',
  'kRRRmMmyRRymMmRRskk.',
  'kRRRmMmyyyymMmRRkb..',
  'kRRRkmMmmmmMmkRRk...',
  'kRRRRkMmmmmMkRRRk...',
  'kRRRRkmMmmMmkRRRk...',
  'kRRRRkMmkkmMkRRRk...',
  '.kRRRkMmk.kmMkRRk...',
  '.kRRkkMmk.kmMkkRk...',
  '..kk.kyyk.kyyk.kk...',
  '.....kkkk.kkkk......',
]);
const madKingWalk = variant(madKing, { 19: '.kRRRkMmk..kmMkRk...', 20: '.kRRkMmk...kmMkRk...', 21: '..kk.kyyk...kyyk.k..', 22: '.....kkkk...kkkk....' });
const madKingCorrupt = map([
  '...q..q..q..q.......',
  '....q.qq.qq.q.......',
  '.....QQQQQQQQ.......',
  '.....QqtttqQQ.......',
  '....kkkkkkkkkk......',
  '....ktvvvvvvtk......',
  '....ktvEvvEvtk......',
  '....ktvvvvvvtk......',
  '...kttvvqqvvttk.....',
  '..kvkttttttttkvk....',
  '.kvvkkttttttkkvvk.q.',
  '.kvvtnkttttkntvvkqQq',
  'kvvvtntQQQQtntvvkqQq',
  'kvvvtntQqqQtntvvsqq.',
  'kvvvtntQQQQtntvvkq..',
  'kvvvktntttntktvvk...',
  'kvvvvktntntktvvvk...',
  'kvvvvktnttntkvvvk...',
  'kvvvvkntkkntkvvvk...',
  '.kvvvkntk.ktnkvvk...',
  '.kvvkkntk.ktnkkvk...',
  '..kk.kqqk.kqqk.kk...',
  '.....kkkk.kkkk......',
]);

const wolf = map([
  '..........kk..',
  '.........kWWk.',
  '.kk.....kWWWEk',
  'kWWkkkkkWWWWWn',
  '.kWWWWWWWWWkk.',
  '..kWWWWWWWWk..',
  '..kWk.kk.kWk..',
  '..kk......kk..',
]);
const wolfRun = variant(wolf, { 6: '.kWk..kk..kWk.', 7: '.kk........kk.' });

const barrel = map(['.kkkkkk.', 'kbBbbBbk', 'kMMMMMMk', 'kbBbbBbk', 'kbBbbBbk', 'kbBrrBbk', 'kbBbbBbk', 'kMMMMMMk', 'kbBbbBbk', '.kkkkkk.']);
const rock = map(['..kkkk...', '.kzzzzk..', 'kzzWzzzk.', 'kzzzzzMzk', 'kzMzzzzMk', '.kzzzzMk.', '..kkkkk..']);
const projDark = map(['..QQ..', '.QqqQ.', 'QqwwqQ', 'QqwwqQ', '.QqqQ.', '..QQ..']);
const projThorn = map(['....GG..', 'gglllllG', '....GG..']);
const projVoid = map(['..kkk..', '.kQqQk.', 'kQqwqQk', 'kqwwwqk', 'kQqwqQk', '.kQqQk.', '..kkk..']);

/** Extra spell icons (12x12). */
export const ICON_SPECS_2: Record<string, PixelMap> = {
  shadow_bolt: map(['............', '.....QQ.....', '...QQqqQ....', '..QqqwwqQ...', 'QQqqwwwwqQ..', '..QqqwwqQ...', '...QQqqQ....', '.....QQ.....']),
  hex: map(['..QQQQQQQ...', '.Q.......Q..', 'Q..q...q..Q.', 'Q...q.q...Q.', 'Q....q....Q.', 'Q...q.q...Q.', 'Q..q...q..Q.', '.Q.......Q..', '..QQQQQQQ...']),
  poison_cloud: map(['...ggg......', '..glllg.gg..', '.gllllllllg.', 'glllGllllllg', 'gllllllGlllg', '.gllllllllg.', '..gggggggg..']),
  raise_skeletons: map(['...kkkk.....', '..kxxxxk....', '..kxnxnk....', '..kxxxxk....', '...kxxk.....', '..kkxxkk....', '.kx.xx.xk...', '...kxxk.....', '..kx..xk....', 'BBBBBBBBBBBB']),
  army_of_the_dead: map(['.kx..kx..kx.', 'kxnxkxnxkxnx', '.kx..kx..kx.', 'kxxxkxxxkxxx', '.x.x.x.x.x.x', 'QQQQQQQQQQQQ']),
  thorn_shot: map(['............', '....G...G...', 'gglllllllllG', '....G...G...', '............']),
  entangle: map(['.g...g...g..', '.gg.ggg.gg..', '..gGg.gGg...', '...gGgGg....', '..gggGggg...', '.BBBBBBBBB..']),
  summon_wolves: map(['..........kk', '.........kWW', '.kk.....kWWE', 'kWWkkkkkWWWW', '.kWWWWWWWWkk', '..kWWWWWWWk.', '..kWk..kWk..']),
  wrath_of_nature: map(['g..g..g..g..', 'gg.gg.gg.gg.', '.gGg.gGg.gGg', '..gGgGgGgGg.', 'gggGgggGggg.', 'BBBBBBBBBBBB']),
  arcane_orb: map(['...qqqq.....', '..qQQQQq....', '.qQwwwwQq...', '.qQwwwwQq...', '.qQwwwwQq...', '..qQQQQq....', '...qqqq.....']),
  gravity_vortex: map(['..QQQQQQ....', '.Q......Q...', 'Q..qqqq..Q..', 'Q.q....q.Q..', 'Q.q.ww.q.Q..', 'Q..qqqq..Q..', '.Q......Q...', '..QQQQQQ....']),
  arcane_singularity: map(['q....q....q.', '.q...q...q..', '..q.kkk.q...', '....kwk.....', 'qqqqkwkqqqq.', '....kkk.....', '..q..q..q...', '.q...q...q..']),
  teleport: map(['.....qq.....', '....qwwq....', '.q..qwwq..q.', '..q.qwwq.q..', '....qwwq....', '.....qq.....']),
};

// ───────── livestock to rescue (Robotron's last human family, but farm animals) ─────────
const cow = map([
  '..........x..x..',
  '..........kkkk..',
  '.........kwwwwk.',
  '.kkkkkkkkkwkwwkk',
  'kwwnnwwwwkwwwwqk',
  'kwnnnwwnwwkwwqqk',
  'kwwnwwnnwwwkkkk.',
  'kwwwwwwnwwwwwk..',
  '.kwwwwwwwqqwk...',
  '.kWk.kWk.kWkkWk.',
  '.kWk.kWk.kWkkWk.',
  '.kk..kk..kk.kk..',
]);
const cowWalk = variant(cow, { 9: '..kWkkWk.kWkkWk.', 10: '..kWkkWk.kWkkWk.', 11: '..kk.kk..kk.kk..' });
const chicken = map([
  '.....rr..',
  '....kwwk.',
  '....kwkwo',
  '.k..kwwwr',
  'kwk.kwwk.',
  'kwwkwwwk.',
  '.kwwWwwk.',
  '..kwwwk..',
  '...o.o...',
]);
const chickenWalk = variant(chicken, { 4: '.k..kwwk.', 5: 'kwkkwwwk.', 6: 'kwwwWwwk.', 8: '..o...o..' });

export const SPRITE_SPECS_2: SpriteSpec[] = [
  { key: 'cow', frames: [cow, cowWalk] },
  { key: 'chicken', frames: [chicken, chickenWalk] },
  { key: 'knight', frames: [knight, knightWalk, knightCharge] },
  { key: 'royal_archer', frames: [royalArcher, royalArcherWalk, royalArcherDraw] },
  { key: 'royal_guard', frames: [royalGuard, royalGuardWalk, royalGuardThrust] },
  { key: 'troll', frames: [troll, trollWalk, trollRaise] },
  { key: 'assassin', frames: [assassin, assassinWalk] },
  { key: 'necromancer', frames: [necromancer, necromancer, necroCast] },
  { key: 'dragon', frames: [dragonA, dragonB] },
  { key: 'black_knight', frames: [blackKnight, blackKnightWalk, blackKnightSweep] },
  { key: 'ancient_dragon', frames: [ancientA, ancientB] },
  { key: 'mad_king', frames: [madKing, madKingWalk] },
  { key: 'mad_king_corrupt', frames: [madKingCorrupt, madKingCorrupt] },
  { key: 'wolf', frames: [wolf, wolfRun] },
  { key: 'barrel', frames: [barrel] },
  { key: 'rock', frames: [rock] },
  { key: 'p_dark', frames: [projDark] },
  { key: 'p_thorn', frames: [projThorn] },
  { key: 'p_void', frames: [projVoid] },
];
