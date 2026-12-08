#!/usr/bin/env python3
"""
Import Gemini/ChatGPT sprite sheets (solid magenta background) into game atlases.

  python3 scripts/import_art.py            # reads art-src/*.jpg, writes public/assets/hd/

For every character it builds one PNG atlas:
  rows 0-7  = facing N, NE, E, SE, S, SW, W, NW   (walk frames left to right;
              1 frame when only a turnaround exists)
  row  8    = poses facing right: attack1, attack2, special1, special2, special3
Cells are the character's final on-screen pixel size (world px x RENDER_SCALE),
feet aligned to the cell bottom. Metadata goes to public/assets/hd/hd.json.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'art-src')
OUT = os.path.join(ROOT, 'public', 'assets', 'hd')
RS = 4  # render scale: 1 world px = 4 screen px

# World-pixel height of each character (feet to top of head/crown).
HEIGHT = {
    'wizard': 22, 'goblin': 15, 'goblin_archer': 15, 'skeleton': 16, 'orc': 21, 'witch': 20, 'imp': 13,
    'knight': 20, 'king_captain': 21, 'royal_archer': 18, 'royal_guard': 20, 'troll': 25, 'assassin': 16,
    'necromancer': 20, 'dragon': 20, 'goblin_king': 27, 'grand_witch': 27, 'black_knight': 31,
    'ancient_dragon': 40, 'mad_king': 30, 'mad_king_corrupt': 32, 'wolf': 12, 'cow': 13, 'chicken': 9,
}
ROSTER = ['wizard', 'goblin', 'goblin_archer', 'skeleton', 'orc', 'witch', 'imp', 'knight', 'royal_archer',
          'royal_guard', 'troll', 'assassin', 'necromancer', 'dragon', 'goblin_king', 'grand_witch',
          'black_knight', 'ancient_dragon', 'mad_king']
# Turnaround columns -> facing (N, NE, E, SE, S, SW, W, NW); ('f', c) = mirror of column c.
TURN = [0, ('f', 7), 3, 1, 4, 5, 6, 7]
# Pose sheet columns used for attack1, attack2, special1, special2, special3.
POSE_COLS = [2, 3, 4, 5, 6]
# Pose frames that are mostly a baked-in effect (explosion, fireball...) are skipped -> repeat previous.
SKIP_POSE = {('goblin', 6), ('imp', 6), ('witch', 6), ('dragon', 6), ('ancient_dragon', 6), ('assassin', 6)}


def key_magenta(a):
    """RGB uint8 -> RGBA float with magenta removed and spill pulled back."""
    a = a.astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = np.minimum(r, b) - g
    alpha = np.clip((150 - m) / 80, 0, 1)
    spill = np.clip(m - 40, 0, None)
    rgb = a.copy()
    rgb[..., 0] -= spill * 0.6
    rgb[..., 2] -= spill * 0.6
    return np.dstack([np.clip(rgb, 0, 255), alpha * 255])


def bands(profile, th, minlen, gap=4):
    out, s, last = [], None, -99
    for i, v in enumerate(profile):
        if v > th:
            if s is None:
                s = i
            last = i
        elif s is not None and i - last > gap:
            if last - s >= minlen:
                out.append((s, last + 1))
            s = None
    if s is not None and last - s >= minlen:
        out.append((s, last + 1))
    return out


def split(profile, n):
    """Split a projection into n bands: exact gaps if they exist, else valleys near even spacing."""
    exact = bands(profile, 2, 12, gap=0)
    if len(exact) == n:
        return exact
    nz = np.where(profile > 2)[0]
    lo, hi = int(nz.min()), int(nz.max()) + 1
    step = (hi - lo) / n
    cuts = [lo]
    for i in range(1, n):
        ideal = int(lo + step * i)
        win = int(step * 0.25)
        seg = profile[ideal - win:ideal + win]
        cuts.append(ideal - win + int(np.argmin(seg)))
    cuts.append(hi)
    return [(cuts[i], cuts[i + 1]) for i in range(n)]


def grid(path, nrows, ncols):
    im = Image.open(path).convert('RGB')
    a = np.asarray(im)
    fg = key_magenta(a)[..., 3] > 128
    rb = split(fg.sum(1), nrows)
    cb = split(fg.sum(0), ncols)
    return a, rb, cb


def cut(a, y0, y1, x0, x1, pad=6):
    y0, x0 = max(0, y0 - pad), max(0, x0 - pad)
    y1, x1 = min(a.shape[0], y1 + pad), min(a.shape[1], x1 + pad)
    rgba = key_magenta(a[y0:y1, x0:x1])
    return Image.fromarray(rgba.astype(np.uint8), 'RGBA')


def bbox(img):
    return img.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox()


def scaled(img, s):
    w, h = max(1, round(img.width * s)), max(1, round(img.height * s))
    out = img.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')
    arr = np.asarray(out).copy()
    arr[..., 3] = np.where(arr[..., 3] >= 110, 255, 0)
    return Image.fromarray(arr, 'RGBA')


class Char:
    def __init__(self, key):
        self.key = key
        self.dirs = [[] for _ in range(8)]  # list of (img, cx, bottom) per dir
        self.poses = []
        # Only the first N frames of each facing set the scale (extra action frames don't shrink the hero).
        self.ref_count = None

    def build(self):
        # Scale from the tallest front-facing (S) frame so every frame shares one scale.
        ref = max((bbox(f[0])[3] - bbox(f[0])[1]) for f in self.dirs[4][:self.ref_count])
        s = HEIGHT[self.key] * RS / ref
        frames_per_dir = max(len(d) for d in self.dirs)
        cols = max(frames_per_dir, len(self.poses) or 1)
        rows = 8 + (1 if self.poses else 0)
        cells = []
        for d in self.dirs:
            row = []
            for i in range(frames_per_dir):
                img, cx, bottom = d[i % len(d)]
                row.append((scaled(img, s), cx * s, bottom * s))
            cells.append(row)
        if self.poses:
            cells.append([(scaled(img, s), cx * s, bottom * s) for img, cx, bottom in self.poses])
        # Cell size: widest/tallest content around the anchor.
        left = right = up = 0
        for row in cells:
            for img, cx, bottom in row:
                left = max(left, cx)
                right = max(right, img.width - cx)
                up = max(up, bottom)
        half = int(np.ceil(max(left, right))) + 2
        cw, ch = half * 2, int(np.ceil(up)) + 4
        sheet = Image.new('RGBA', (cw * cols, ch * rows), (0, 0, 0, 0))
        for r, row in enumerate(cells):
            for c, (img, cx, bottom) in enumerate(row):
                x = c * cw + int(round(half - cx))
                y = r * ch + int(round((ch - 2) - bottom))
                sheet.alpha_composite(img, (max(0, x), max(0, y)))
        path = os.path.join(OUT, f'{self.key}.png')
        sheet.save(path, optimize=True)
        return {
            'cols': cols, 'rows': rows, 'cw': cw, 'ch': ch, 'frames': frames_per_dir,
            'poses': len(self.poses), 'originY': (ch - 2) / ch, 'scale': 1 / RS,
        }


def anchor(img):
    """Anchor = (horizontal centre of the lower body, feet line) in the cut image."""
    a = np.asarray(img)[..., 3] > 128
    ys = np.where(a.any(1))[0]
    bottom = ys.max() + 1
    lower = a[max(0, bottom - max(4, (bottom - ys.min()) // 4)):bottom]
    xs = np.where(lower.any(0))[0]
    cx = (xs.min() + xs.max() + 1) / 2 if len(xs) else img.width / 2
    return cx, bottom


def from_turnaround(chars):
    a, rb, cb = grid(os.path.join(SRC, 'roster_turnaround.jpg'), 19, 8)
    for ri, key in enumerate(ROSTER):
        y0, y1 = rb[ri]
        views = []
        for x0, x1 in cb:
            views.append(cut(a, y0, y1, x0, x1))
        c = chars.setdefault(key, Char(key))
        for d, col in enumerate(TURN):
            img = views[col[1]].transpose(Image.FLIP_LEFT_RIGHT) if isinstance(col, tuple) else views[col]
            cx, bottom = anchor(img)
            c.dirs[d] = [(img, cx, bottom)]


def from_poses(chars):
    a, rb, cb = grid(os.path.join(SRC, 'roster_poses.jpg'), 19, 8)
    for ri, key in enumerate(ROSTER):
        y0, y1 = rb[ri]
        c = chars[key]
        poses = []
        for col in POSE_COLS:
            if (key, col) in SKIP_POSE and poses:
                poses.append(poses[-1])
                continue
            x0, x1 = cb[col]
            img = cut(a, y0, y1, x0, x1)
            cx, bottom = anchor(img)
            # Keep the body anchor of the idle frame so effects don't shift the character.
            poses.append((img, cx, bottom))
        c.poses = poses


def from_walk(chars, name, key):
    a, rb, cb = grid(os.path.join(SRC, f'walk_{name}.jpg'), 8, 6)
    c = Char(key)
    for d in range(8):
        y0, y1 = rb[d]
        imgs = [cut(a, y0, y1, x0, x1) for x0, x1 in cb]
        # One anchor per row: shared feet line and the row's average centre (no jitter).
        anchors = [anchor(i) for i in imgs]
        cx = float(np.median([p[0] for p in anchors]))
        bottom = max(p[1] for p in anchors)
        c.dirs[d] = [(i, cx, bottom) for i in imgs]
    old = chars.get(key)
    if old and old.poses:
        c.poses = old.poses
    chars[key] = c


# monsters_core: 4 monsters x (idle row, attack row), 8 columns. No back views are drawn: column 4 is used for north.
MONSTER_ROWS = {'goblin': 0, 'skeleton': 2, 'orc': 4}
MONSTER_COLS = [4, 3, 2, 1, 0, 5, 6, 7]  # our facings N, NE, E, SE, S, SW, W, NW -> sheet column
ATTACK_KEYS = set(MONSTER_ROWS)


def from_monsters(chars):
    a, rb, cb = grid(os.path.join(SRC, 'monsters_core.jpg'), 8, 8)
    for key, row in MONSTER_ROWS.items():
        c = Char(key)
        for d, col in enumerate(MONSTER_COLS):
            idle = cut(a, *rb[row], *cb[col])
            atk = cut(a, *rb[row + 1], *cb[col])
            c.dirs[d] = [(idle, *anchor(idle)), (atk, *anchor(atk))]
        chars[key] = c


def main():
    os.makedirs(OUT, exist_ok=True)
    chars = {}
    from_turnaround(chars)
    from_poses(chars)
    # Captain keeps the turnaround knight (silver, lion shield); knights get the walking sheet.
    cap = Char('king_captain')
    cap.dirs, cap.poses = chars['knight'].dirs, chars['knight'].poses
    chars['king_captain'] = cap
    for name, key in [('knight', 'knight'), ('king_corrupt', 'mad_king_corrupt'), ('wolf', 'wolf'), ('cow', 'cow'), ('chicken', 'chicken')]:
        from_walk(chars, name, key)
    chars['knight'].poses = []  # walking knight is a different design from the pose sheet
    from_monsters(chars)  # goblin, skeleton, orc: 8-way idle + 8-way attack
    meta = {}
    for key in sorted(chars):
        meta[key] = chars[key].build()
        if key in ATTACK_KEYS:
            meta[key]['attack'] = 1  # column 1 of each facing is the attack frame, not a walk cycle
        m = meta[key]
        print(f"{key:18s} {m['cols']}x{m['rows']} cells {m['cw']}x{m['ch']}  frames {m['frames']} poses {m['poses']}")
    with open(os.path.join(OUT, 'hd.json'), 'w') as f:
        json.dump(meta, f, indent=1)




# ───────── gore parts (Smash TV gibs) ─────────
GORE_NAMES = [
    ['splat_s', 'pool_m', 'pool_l', 'spurt', 'meat_pool', 'spurt2', 'splat2', 'pool_dark'],
    ['guts_pipe', 'green_splat', 'green_pool', 'green_guts', 'green_hand', 'green_splat2', 'green_lump', 'green_smear'],
    ['skull', 'ribs', 'ribcage', 'skull_pile', 'bones', 'skull_big', 'bone_shards', 'skulls'],
    ['gauntlet_arm', 'goblin_head', 'orc_head', 'boot_leg', 'meat', 'claw_arm', 'cape', 'green_torso'],
    ['sword', 'spear', 'axe', 'arrows', 'dagger', 'flail', 'crossbow', 'halberd'],
    ['shield_broken', 'lion_shield', 'helmet', 'breastplate', 'round_shield', 'banner', 'gauntlets', 'sticks'],
]
GORE_CELL = 64


def gore_parts():
    a, rb, cb = grid(os.path.join(SRC, 'gore_parts.jpg'), 6, 8)
    cols, rows = 8, 6
    sheet = Image.new('RGBA', (GORE_CELL * cols, GORE_CELL * rows), (0, 0, 0, 0))
    names = []
    for r, (y0, y1) in enumerate(rb):
        for c, (x0, x1) in enumerate(cb):
            img = cut(a, y0, y1, x0, x1)
            bb = bbox(img)
            if not bb:
                continue
            img = img.crop(bb)
            # Pools/splats are floor decals (bigger); body parts are chunky gibs.
            target = 60 if r == 0 or (r == 1 and c in (1, 2, 5, 7)) else 34 if r in (3, 2) else 38
            s = target / max(img.width, img.height)
            img = scaled(img, s)
            sheet.alpha_composite(img, (c * GORE_CELL + (GORE_CELL - img.width) // 2, r * GORE_CELL + (GORE_CELL - img.height) // 2))
            names.append(GORE_NAMES[r][c])
    sheet.save(os.path.join(OUT, 'gore.png'), optimize=True)
    with open(os.path.join(OUT, 'gore.json'), 'w') as f:
        json.dump({'cell': GORE_CELL, 'cols': cols, 'names': [n for row in GORE_NAMES for n in row]}, f)
    print('gore parts', len(names))


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'gore':
    gore_parts()


# ───────── HUD / spell-bar / gear icons ─────────
ICON_SHEETS = {
    'icons_a': [['fireball', 'flame_wall', 'flamethrower', 'meteor_shower'],
                ['ice_shards', 'frost_nova', 'blizzard', 'absolute_zero'],
                ['lightning_bolt', 'ball_lightning', 'thunderstorm', 'magic_missile'],
                ['arcane_orb', 'gravity_vortex', 'arcane_singularity', 'teleport']],
    'icons_b': [['shadow_bolt', 'hex', 'poison_cloud', 'raise_skeletons'],
                ['army_of_the_dead', 'thorn_shot', 'entangle', 'summon_wolves'],
                ['wrath_of_nature', 'dash', 'unleash', 'mana_shield'],
                ['item_staff', 'item_robe', None, None]],
}
# Extra gear icons from the items sheet (row, col) in a 6x8 grid.
ITEM_PICKS = {'item_hat': (1, 5), 'item_ring': (4, 7), 'item_amulet': (5, 2)}
ICON_PX = 96


def fit_icon(img):
    img = img.crop(bbox(img))
    s = (ICON_PX - 4) / max(img.width, img.height)
    img = scaled(img, s)
    out = Image.new('RGBA', (ICON_PX, ICON_PX), (0, 0, 0, 0))
    out.alpha_composite(img, ((ICON_PX - img.width) // 2, (ICON_PX - img.height) // 2))
    return out


def icons():
    dest = os.path.join(ROOT, 'public', 'assets', 'icons')
    site = os.path.join(ROOT, 'site', 'assets', 'portraits')
    os.makedirs(dest, exist_ok=True)
    done = []
    for sheet, names in ICON_SHEETS.items():
        a, rb, cb = grid(os.path.join(SRC, f'{sheet}.jpg'), 4, 4)
        for r, row in enumerate(names):
            for c, name in enumerate(row):
                if not name:
                    continue
                img = fit_icon(cut(a, *rb[r], *cb[c], pad=2))
                img.save(os.path.join(dest, f'{name}.png'), optimize=True)
                if not name.startswith('item_'):
                    img.save(os.path.join(site, f'icon_{name}.png'), optimize=True)
                done.append(name)
    a, rb, cb = grid(os.path.join(SRC, 'items.jpg'), 6, 8)
    for name, (r, c) in ITEM_PICKS.items():
        fit_icon(cut(a, *rb[r], *cb[c], pad=2)).save(os.path.join(dest, f'{name}.png'), optimize=True)
        done.append(name)
    with open(os.path.join(ROOT, 'src', 'art', 'hd-icons.json'), 'w') as f:
        json.dump(sorted(done), f)
    print('icons', len(done))


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'icons':
    icons()


if __name__ == '__main__' and len(sys.argv) == 1:
    main()
    gore_parts()
    icons()


# ───────── website bestiary portraits (three-quarter view, native resolution) ─────────
def portraits():
    dest = os.path.join(ROOT, 'site', 'assets', 'portraits')
    a, rb, cb = grid(os.path.join(SRC, 'roster_turnaround.jpg'), 19, 8)
    out = {}
    for ri, key in enumerate(ROSTER):
        y0, y1 = rb[ri]
        x0, x1 = cb[1]
        out[key] = cut(a, y0, y1, x0, x1)
    for name in ('cow', 'chicken', 'wolf'):
        a2, rb2, cb2 = grid(os.path.join(SRC, f'walk_{name}.jpg'), 8, 6)
        y0, y1 = rb2[3]
        x0, x1 = cb2[0]
        out[name] = cut(a2, y0, y1, x0, x1)
    a3, rb3, cb3 = grid(os.path.join(SRC, 'walk_king_corrupt.jpg'), 8, 6)
    out['mad_king_corrupt'] = cut(a3, *rb3[3], *cb3[0])
    for key, img in out.items():
        img = img.crop(bbox(img))
        s = min(1.0, 128 / img.height)
        if s < 1:
            img = scaled(img, s)
        else:
            arr = np.asarray(img).copy()
            arr[..., 3] = np.where(arr[..., 3] >= 110, 255, 0)
            img = Image.fromarray(arr, 'RGBA')
        img.save(os.path.join(dest, f'{key}.png'), optimize=True)
    print('portraits', len(out))


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'portraits':
    portraits()


# ───────── spell effects ─────────
# proj8: 8 bolt types x 8 facings (N, NE, E, SE, S, SW, W, NW), even 256px grid.
PROJ_ROWS = ['fire', 'arcane', 'dark', 'frost', 'lightning', 'nature', 'holy', 'earth']
# ground_fx: 6 elements x 6 frames (rune, 4 burst frames, aftermath), even grid.
GROUND_ROWS = ['fire', 'frost', 'lightning', 'dark', 'nature', 'arcane']


def soft(img, size):
    """Downscale keeping soft alpha (glows, smoke), dropping faint fringe."""
    out = img.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA')
    arr = np.asarray(out).copy()
    arr[..., 3] = np.where(arr[..., 3] < 24, 0, arr[..., 3])
    return Image.fromarray(arr, 'RGBA')


def even_cells(path, nrows, ncols, cw, ch, crop_top=None, grey_rows=()):
    a = np.asarray(Image.open(path).convert('RGB'))
    H, W = a.shape[:2]
    sheet = Image.new('RGBA', (cw * ncols, ch * nrows), (0, 0, 0, 0))
    for r in range(nrows):
        for c in range(ncols):
            y0, y1 = round(r * H / nrows), round((r + 1) * H / nrows)
            x0, x1 = round(c * W / ncols), round((c + 1) * W / ncols)
            if crop_top and r in crop_top:
                y0 += int((y1 - y0) * crop_top[r])
            k = key_magenta(a[y0:y1, x0:x1])
            if r in grey_rows:
                # Smoke over magenta keys out pink: pull magenta-ish pixels to grey.
                rr, gg, bb = k[..., 0], k[..., 1], k[..., 2]
                m = np.minimum(rr, bb) - gg
                mask = m > 8
                lum = (rr + gg + bb) / 3
                for ch_ in (0, 1, 2):
                    k[..., ch_] = np.where(mask, lum * 0.9, k[..., ch_])
                k[..., 3] = np.where(mask, k[..., 3] * 0.5, k[..., 3])
            cell = Image.fromarray(k.astype(np.uint8), 'RGBA')
            # Fit inside the output cell, bottom-centred for ground effects, centred for bolts.
            s = min(cw / cell.width, ch / cell.height)
            img = soft(cell, (max(1, round(cell.width * s)), max(1, round(cell.height * s))))
            sheet.alpha_composite(img, (c * cw + (cw - img.width) // 2, r * ch + (ch - img.height) // 2))
    return sheet


def spells():
    proj = even_cells(os.path.join(SRC, 'proj8.jpg'), 8, 8, 64, 64)
    proj.save(os.path.join(OUT, 'proj8.png'), optimize=True)
    ground = even_cells(os.path.join(SRC, 'ground_fx.jpg'), 6, 6, 192, 144, crop_top={2: 0.25}, grey_rows=(0,))
    ground.save(os.path.join(OUT, 'ground_fx.webp'), quality=88, method=6)
    with open(os.path.join(OUT, 'fx.json'), 'w') as f:
        json.dump({'proj': {'cell': 64, 'rows': PROJ_ROWS}, 'ground': {'cw': 192, 'ch': 144, 'frames': 6, 'rows': GROUND_ROWS}}, f)
    print('spell fx', proj.size, ground.size)


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'spells':
    spells()


# ───────── barrels ─────────
# props_barrels: 6 rows x 8. Standing barrels by arena mood, then debris piles left after an explosion.
BARREL_CELLS = {
    'clean': [(0, 0), (0, 1), (0, 3), (0, 5)],
    'worn': [(1, 0), (1, 1), (1, 3), (2, 1)],
    'mossy': [(1, 2), (2, 5), (2, 7), (1, 4)],
    'debris': [(4, 1), (4, 5), (4, 6), (4, 7)],
}
BARREL_CELL = 72  # 18 world px at 4x


def barrels():
    a, rb, cb = grid(os.path.join(SRC, 'props_barrels.jpg'), 6, 8)
    order = [k for k in BARREL_CELLS for _ in BARREL_CELLS[k]]
    cells = [rc for k in BARREL_CELLS for rc in BARREL_CELLS[k]]
    sheet = Image.new('RGBA', (BARREL_CELL * len(cells), BARREL_CELL), (0, 0, 0, 0))
    for i, (r, c) in enumerate(cells):
        img = cut(a, *rb[r], *cb[c])
        img = img.crop(bbox(img))
        # Standing barrels ~16 world px tall; debris piles are wide and low.
        target_h = 64 if order[i] != 'debris' else 44
        s = min(target_h / img.height, (BARREL_CELL - 4) / img.width)
        img = scaled(img, s)
        sheet.alpha_composite(img, (i * BARREL_CELL + (BARREL_CELL - img.width) // 2, BARREL_CELL - 2 - img.height))
    sheet.save(os.path.join(OUT, 'barrels.png'), optimize=True)
    with open(os.path.join(OUT, 'barrels.json'), 'w') as f:
        json.dump({'cell': BARREL_CELL, 'sets': {k: [order.index(k) + j for j in range(len(v))] for k, v in BARREL_CELLS.items()}}, f)
    print('barrels', sheet.size)


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'barrels':
    barrels()


# ───────── comic hit words + gore bursts ─────────
COMIC_WORDS = {  # (sheet, row, col)
    'pow': ('a', 3, 0), 'bam': ('a', 3, 1), 'boom': ('a', 3, 2), 'crash': ('a', 3, 3), 'smash': ('a', 3, 4), 'whack': ('a', 3, 5),
    'kaboom': ('a', 3, 6), 'slurp': ('a', 4, 0), 'clang': ('a', 4, 1), 'crunch': ('a', 4, 2), 'thud': ('a', 4, 3), 'slash': ('a', 4, 4),
    'burst': ('a', 4, 5), 'strike': ('a', 4, 6), 'poof': ('a', 4, 7), 'hit': ('a', 5, 0), 'zip': ('a', 5, 1), 'oof': ('a', 5, 2),
    'bang': ('a', 5, 3), 'kapow': ('b', 3, 0), 'smack': ('b', 3, 1), 'zap': ('b', 3, 3), 'wham': ('b', 3, 5), 'thwack': ('b', 3, 7),
    'splat': ('b', 4, 1), 'blam': ('b', 4, 4), 'shink': ('b', 4, 5), 'pop': ('b', 4, 6),
    'dust': ('a', 0, 0), 'dust2': ('b', 0, 5), 'smoke': ('a', 0, 4),
}
GORE_BURST_ROWS = ['blood', 'slime', 'bones', 'dark', 'remains', 'meat']


def pack(cells, cw, ch, anchor='center'):
    sheet = Image.new('RGBA', (cw * len(cells), ch), (0, 0, 0, 0))
    for i, img in enumerate(cells):
        img = img.crop(bbox(img))
        s = min((cw - 4) / img.width, (ch - 4) / img.height)
        img = soft(img, (max(1, round(img.width * s)), max(1, round(img.height * s))))
        y = (ch - img.height) // 2 if anchor == 'center' else ch - 2 - img.height
        sheet.alpha_composite(img, (i * cw + (cw - img.width) // 2, y))
    return sheet


def comics():
    sheets = {k: grid(os.path.join(SRC, f'comic_{k}.jpg'), 6, 8) for k in ('a', 'b')}
    names = list(COMIC_WORDS)
    cells = []
    for n in names:
        sh, r, c = COMIC_WORDS[n]
        a, rb, cb = sheets[sh]
        cells.append(cut(a, *rb[r], *cb[c]))
    pack(cells, 160, 112).save(os.path.join(OUT, 'comic.png'), optimize=True)
    a, rb, cb = grid(os.path.join(SRC, 'gore_bursts.jpg'), 6, 8)
    bursts = [cut(a, *rb[r], *cb[c]) for r in range(6) for c in range(8)]
    pack(bursts, 128, 96).save(os.path.join(OUT, 'gore_bursts.webp'), quality=90, method=6)
    with open(os.path.join(OUT, 'comic.json'), 'w') as f:
        json.dump({'comic': {'cw': 160, 'ch': 112, 'names': names}, 'bursts': {'cw': 128, 'ch': 96, 'rows': GORE_BURST_ROWS, 'cols': 8}}, f)
    print('comics', len(names), 'bursts', len(bursts))


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'comics':
    comics()


# ───────── pickups ─────────
PICKUP_CELLS = [  # name, sheet, row, col
    ('heart', 'items_loot', 0, 0), ('coin', 'items_loot', 1, 0),
    ('xp_blue', 'items_pickups', 1, 1), ('xp_purple', 'items_loot', 3, 3), ('xp_gold', 'items_pickups', 1, 0),
    ('chest_common', 'items_loot', 5, 0), ('chest_rare', 'items_loot', 5, 1), ('chest_epic', 'items_pickups', 5, 4),
    ('chest_legendary', 'items_loot', 5, 2), ('chest_mythic', 'items_pickups', 5, 6),
]


def pickups():
    grids = {}
    cells = []
    for name, sheet, r, c in PICKUP_CELLS:
        if sheet not in grids:
            grids[sheet] = grid(os.path.join(SRC, f'{sheet}.jpg'), 6, 8)
        a, rb, cb = grids[sheet]
        cells.append(cut(a, *rb[r], *cb[c]))
    pack(cells, 64, 64).save(os.path.join(OUT, 'pickups.png'), optimize=True)
    with open(os.path.join(OUT, 'pickups.json'), 'w') as f:
        json.dump({'cell': 64, 'names': [n for n, *_ in PICKUP_CELLS]}, f)
    print('pickups', len(cells))


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'pickups':
    pickups()


# ───────── the King's balcony ─────────
# king_balcony: 2 x 4. idle, shout, point, pound | scepter up, scepter strike, hurt, defeated.
KING_POSES = ['idle', 'shout', 'point', 'pound', 'scepter', 'strike', 'hurt', 'defeated']


def king_balcony():
    a, rb, cb = grid(os.path.join(SRC, 'king_balcony.jpg'), 2, 4)
    cells = [cut(a, *rb[r], *cb[c]) for r in range(2) for c in range(4)]
    # Shared scale so the balcony doesn't change size between poses: fit the widest pose.
    crops = [im.crop(bbox(im)) for im in cells]
    s = min(184 / max(im.width for im in crops), 176 / max(im.height for im in crops))
    cw, ch = 192, 184
    sheet = Image.new('RGBA', (cw * len(crops), ch), (0, 0, 0, 0))
    for i, im in enumerate(crops):
        im = soft(im, (round(im.width * s), round(im.height * s)))
        sheet.alpha_composite(im, (i * cw + (cw - im.width) // 2, ch - 2 - im.height))
    sheet.save(os.path.join(OUT, 'king_balcony.png'), optimize=True)
    print('king balcony', sheet.size)


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'king':
    king_balcony()


# ───────── faction monsters (14 sheets x 4 monsters + the Kraken King) ─────────
# Each sheet: 8 rows = 4 monsters x (idle row, attack row), 8 columns of facings.
# name: (world height px, column 0 is the back view)
MONSTER_SHEETS = {
    'monsters_core': [None, None, None, ('gargoyle', 16)],
    'monsters_crypt': [('slime', 12), ('bat', 12), ('mummy', 18), ('shadow', 18)],
    'monsters_dark': [('cultist', 19), ('hellhound', 14), ('plague_zombie', 20), ('frost_knight', 21)],
    'monsters_wild': [('treant', 28), ('red_demon', 24), ('sea_serpent', 24), ('pharaoh', 21)],
    'monsters_elites': [('minotaur', 26), ('lich', 22), ('spider', 16), ('butcher', 25)],
    'monsters_bosses': [('death_knight', 31), ('chimera', 32), ('demon_lord', 34), ('hydra', 34)],
    'monsters_titans': [('balrog', 38), ('bone_dragon', 38), ('rune_golem', 34), ('beholder', 32)],
    'monsters_desert': [('bandit', 16), ('bandit_archer', 16), ('spear_thrower', 17), ('bandit_captain', 20, True)],
    'monsters_beasts': [('zombie_wolf', 13), ('plague_bear', 22), ('plague_rat', 10), ('zombie_elk', 20)],
    'monsters_village': [('farmer', 16), ('blacksmith', 20), ('cleaver_wife', 16), ('woodsman', 18)],
    'monsters_pirates': [('pirate', 16), ('pistoleer', 17), ('blunderbuss', 20), ('skeleton_captain', 21)],
    'monsters_elves': [('blade_dancer', 17, True), ('elf_crossbow', 17, True), ('elf_sorceress', 19, True), ('elf_knight', 22, True)],
    'monsters_boars': [('pig_butcher', 16), ('war_boar', 16), ('boar_brute', 23), ('boar_shaman', 18)],
    'monsters_swamp': [('bog_treant', 28), ('crocodile', 16), ('swamp_hydra', 32), ('swamp_witch', 20)],
    'boss_kraken': [('kraken', 34)],
    'flayer_knights': [('fk_sword', 21, True), ('fk_mace', 21, True), ('fk_halberd', 22, True), ('fk_greatsword', 23, True)],
    'flayer_knights_b': [('fk2_sword', 21), ('fk2_mace', 21), ('fk2_halberd', 22), ('fk2_greatsword', 23)],
    'flayer_archers': [('fl_hunter', 18, True), ('fl_crossbow', 18, True), ('fl_ranger', 18, True), ('fl_archer_elite', 19, True)],
    'flayer_mages': [('fl_acolyte', 18), ('fl_pyromancer', 19), ('fl_lich', 20), ('fl_elder', 22)],
    'monsters_aliens': [('xeno', 16), ('grey_gunner', 18), ('brain', 16), ('crab_brute', 22)],
    'flayer_spawn': [('brainling', 11), ('larva', 10), ('void_fly', 11), ('void_scorpion', 11)],
    # Row pair 3 (the jet fighter) left out on purpose.
    # Co-op heroes: blue Wizard, Knight, Ranger, Necromancer.
    'classes_base': [('hero_wizard', 22), ('hero_knight', 22), ('hero_ranger', 20), ('hero_necro', 21)],
    'monsters_aircraft': [('ufo', 12), ('drone', 13), None, ('orb_drone', 14)],
}
BACK_FIRST_COLS = [0, 3, 2, 1, 4, 5, 6, 7]


def faction_monsters(only=None):
    """Builds hd/<name>.webp atlases (8 facings x idle/attack) and merges them into hd.json."""
    path = os.path.join(OUT, 'hd.json')
    meta = json.load(open(path))
    for sheet, entries in MONSTER_SHEETS.items():
        todo = [(i, e) for i, e in enumerate(entries) if e and (only is None or e[0] in only)]
        if not todo:
            continue
        rows = 8
        a, rb, cb = grid(os.path.join(SRC, f'{sheet}.jpg'), rows, 8)
        for i, e in todo:
            name, height = e[0], e[1]
            cols = BACK_FIRST_COLS if len(e) > 2 and e[2] else MONSTER_COLS
            HEIGHT[name] = height
            c = Char(name)
            for d, col in enumerate(cols):
                idle = cut(a, *rb[i * 2], *cb[col])
                atk = cut(a, *rb[i * 2 + 1], *cb[col])
                c.dirs[d] = [(idle, *anchor(idle)), (atk, *anchor(atk))]
            m = c.build()
            # Smaller download: lossless-alpha WebP instead of PNG.
            png = os.path.join(OUT, f'{name}.png')
            Image.open(png).save(os.path.join(OUT, f'{name}.webp'), quality=88, method=6)
            os.remove(png)
            m['attack'] = 1
            m['ext'] = 'webp'
            meta[name] = m
            print(f"{name:18s} {m['cw']}x{m['ch']}  {os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024} KB")
    with open(path, 'w') as f:
        json.dump(meta, f, indent=1)


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'factions':
    faction_monsters(set(sys.argv[2:]) or None)


def flayer_king(key='flayer_king', sheet='boss_flayer_king', height=32, poses=(1, 4, 2, 3, 5), cols=None):
    """Action-row boss sheets: row 0 idle (8 facings), then attack rows; poses use their east-facing column 2."""
    path = os.path.join(OUT, 'hd.json')
    meta = json.load(open(path))
    a, rb, cb = grid(os.path.join(SRC, f'{sheet}.jpg'), 8, 8)
    HEIGHT[key] = height
    c = Char(key)
    for d, col in enumerate(cols or MONSTER_COLS):
        img = cut(a, *rb[0], *cb[col])
        c.dirs[d] = [(img, *anchor(img))]
    for r in poses:  # attack1, attack2, special1, special2, special3 (all east-facing, column 2)
        img = cut(a, *rb[r], *cb[2])
        c.poses.append((img, *anchor(img)))
    m = c.build()
    png = os.path.join(OUT, f'{key}.png')
    Image.open(png).save(os.path.join(OUT, f'{key}.webp'), quality=88, method=6)
    os.remove(png)
    m['ext'] = 'webp'
    meta[key] = m
    with open(path, 'w') as f:
        json.dump(meta, f, indent=1)
    print(key, m['cw'], m['ch'])


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'flayer_king':
    flayer_king()


# ───────── callouts, destructible props, flayer gibs, enemy projectiles, trap tiles ─────────
CALLOUTS = [
    ['spark', 'star', 'burst', 'zap', 'twinkle', 'splat', 'slash', 'swords'],
    ['n10', 'n25', 'n50', 'n100', 'crit', 'miss', 'blocked', 'immune'],
    ['p100', 'p250', 'p500', 'p1000', 'combo2', 'combo3', 'combo5', 'combomax'],
    ['oneup', 'levelup', 'health', 'mana', 'speedup', 'shield', 'firerate', 'score2'],
    ['poof', 'boom_s', 'boom', 'nova', 'arcane', 'acid', 'shock', 'smoke_ring'],
    ['poison', 'burning', 'frozen', 'dizzy', 'haste', 'guard', 'bleed', 'hex'],
    ['target', 'warn', 'warning', 'p1', 'p2', 'danger', 'down', 'fire_ring'],
    ['wave', 'final_wave', 'stage_clear', 'boss_incoming', 'hurry_up', 'go', 'victory', 'game_over'],
]
# Painted props: (intact cell, broken cell) on the 8x8 sheet.
PROPS = {
    'torch': ((0, 0), (0, 1)), 'brazier': ((0, 2), (0, 3)), 'candelabra': ((0, 4), (0, 5)), 'lamp': ((0, 6), (0, 7)),
    'barrel': ((1, 0), (1, 1)), 'crates': ((1, 2), (1, 3)), 'chest': ((1, 4), (1, 5)), 'water_barrel': ((1, 6), (1, 7)),
    'amphora': ((2, 0), (2, 2)), 'vase': ((2, 3), (2, 4)), 'jar': ((2, 5), (2, 6)),
    'table': ((3, 0), (3, 1)), 'chair': ((3, 2), (3, 3)), 'sarcophagus': ((3, 4), (3, 5)), 'altar': ((3, 6), (3, 7)),
    'statue': ((4, 0), (4, 2)), 'pillar': ((4, 3), (4, 5)), 'fountain': ((4, 6), (4, 7)),
    'barricade': ((5, 0), (5, 1)), 'door': ((5, 2), (5, 3)), 'rack': ((5, 4), (5, 5)), 'cage': ((5, 6), (5, 7)),
    'boulder': ((6, 0), (6, 1)), 'mushrooms': ((6, 2), (6, 3)), 'thorns': ((6, 4), (6, 5)), 'web_egg': ((6, 6), (6, 7)),
}
PROP_HEIGHT = {'torch': 14, 'brazier': 13, 'candelabra': 14, 'lamp': 20, 'table': 12, 'chair': 13, 'sarcophagus': 13, 'altar': 13,
               'statue': 22, 'pillar': 24, 'fountain': 18, 'barricade': 14, 'door': 20, 'rack': 16, 'cage': 18, 'boulder': 14,
               'mushrooms': 12, 'thorns': 12, 'web_egg': 15, 'amphora': 13, 'vase': 12, 'jar': 11, 'barrel': 14, 'crates': 15,
               'chest': 12, 'water_barrel': 14}
GIBS = [['tentacle', 'tentacles', 'octo', 'eyeball', 'eyeballs', 'brain_half', 'brain', 'brain_burst'],
        ['larva_burst', 'larva_split', 'larva', 'larva_tail', 'larva_rot', 'larva_shell', 'grubs', 'grub_pool'],
        ['xeno_tail', 'xeno_leg', 'xeno_claw', 'xeno_arm', 'xeno_arm2', 'xeno_hand', 'xeno_plate', 'xeno_shards'],
        ['crab_shell', 'crab_claw', 'crab_spiky', 'crab_cracked', 'crab_legs', 'crab_legs2', 'crab_pincer', 'crab_pincer2'],
        ['egg_burst', 'tentacle_b', 'pod_burst', 'bone', 'claw_burst', 'skin', 'meat', 'ham'],
        ['skull_split', 'ribs', 'horn', 'spike_leg', 'larva_husk', 'flesh_husk', 'gore_pile', 'gore_pile2'],
        ['splat_green', 'splat_purple', 'splat_violet', 'splat_red', 'spray_purple', 'drip_red', 'drip_pink', 'drip_crimson'],
        ['pool_green', 'pool_green2', 'pool_purple', 'pool_violet', 'smear_green', 'husk_pile', 'guts', 'guts2']]
ORB_ROWS = ['skull', 'skull_big', 'eye', 'eye_big', 'void', 'void_big', 'ghost', 'ghost_big']
FIRE_ROWS = ['green', 'green_big', 'fire', 'fire_big', 'dark', 'dark_big', 'storm', 'storm_big']


def cell_sheet(sheet, names, cw, ch, scale_to=None, anchor_bottom=False):
    a, rb, cb = grid(os.path.join(SRC, f'{sheet}.jpg'), len(names), len(names[0]))
    flat = [n for row in names for n in row]
    cells = [cut(a, *rb[r], *cb[c]) for r in range(len(names)) for c in range(len(names[0]))]
    return flat, pack(cells, cw, ch, 'bottom' if anchor_bottom else 'center')


def extras():
    names, sheet = cell_sheet('ui_callouts', CALLOUTS, 128, 96)
    sheet.save(os.path.join(OUT, 'callouts.webp'), quality=90, method=6)
    # Banners also ship as single images for the HTML overlay.
    bdir = os.path.join(ROOT, 'public', 'assets', 'banners')
    os.makedirs(bdir, exist_ok=True)
    a, rb, cb = grid(os.path.join(SRC, 'ui_callouts.jpg'), 8, 8)
    for c, n in enumerate(CALLOUTS[7]):
        img = cut(a, *rb[7], *cb[c]).crop(bbox(cut(a, *rb[7], *cb[c])))
        s = min(1.0, 220 / img.width)
        img = soft(img, (round(img.width * s), round(img.height * s)))
        img.save(os.path.join(bdir, f'{n}.png'), optimize=True)
    # Props: intact + broken, bottom-anchored, scaled by real-world height.
    a, rb, cb = grid(os.path.join(SRC, 'props_destructible.jpg'), 8, 8)
    pnames = list(PROPS)
    PC = 96
    psheet = Image.new('RGBA', (PC * 2 * len(pnames), PC), (0, 0, 0, 0))
    for i, n in enumerate(pnames):
        intact = cut(a, *rb[PROPS[n][0][0]], *cb[PROPS[n][0][1]])
        intact = intact.crop(bbox(intact))
        s = min(PROP_HEIGHT[n] * RS / intact.height, (PC - 4) / intact.width)
        for j, (r, c) in enumerate(PROPS[n]):
            img = cut(a, *rb[r], *cb[c])
            img = img.crop(bbox(img))
            img = soft(img, (max(1, round(img.width * s)), max(1, round(img.height * s))))
            if img.width > PC - 2:
                img = soft(img, (PC - 2, max(1, round(img.height * (PC - 2) / img.width))))
            psheet.alpha_composite(img, ((i * 2 + j) * PC + (PC - img.width) // 2, PC - 2 - img.height))
    psheet.save(os.path.join(OUT, 'props.webp'), quality=90, method=6)
    gnames, gsheet = cell_sheet('gore_flayer', GIBS, 64, 64)
    gsheet.save(os.path.join(OUT, 'gore_flayer.webp'), quality=90, method=6)
    orbs = even_cells(os.path.join(SRC, 'proj_enemy_orbs.jpg'), 8, 8, 64, 64)
    fire = even_cells(os.path.join(SRC, 'proj_fireballs.jpg'), 8, 8, 64, 64)
    eproj = Image.new('RGBA', (512, 1024), (0, 0, 0, 0))
    eproj.alpha_composite(orbs, (0, 0))
    eproj.alpha_composite(fire, (0, 512))
    eproj.save(os.path.join(OUT, 'proj_enemy.webp'), quality=90, method=6)
    with open(os.path.join(OUT, 'extras.json'), 'w') as f:
        json.dump({'callouts': {'cw': 128, 'ch': 96, 'names': names}, 'props': {'cell': PC, 'names': pnames},
                   'gibs': {'cell': 64, 'names': gnames}, 'eproj': {'cell': 64, 'rows': ORB_ROWS + FIRE_ROWS}}, f)
    print('extras', len(names), len(pnames), len(gnames))


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'extras':
    extras()


def traps():
    """Trap floor tiles: spike plate (holes, spikes up) and fire grate (cold, burning)."""
    a, rb, cb = grid(os.path.join(SRC, 'tiles_dungeon_a.jpg'), 8, 8)
    cells = [cut(a, *rb[4], *cb[c]) for c in (0, 1, 2, 3)]
    pack(cells, 128, 96, 'bottom').save(os.path.join(OUT, 'traps.webp'), quality=90, method=6)
    print('traps')


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'traps':
    traps()


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'alien_bosses':
    # Xeno Queen: idle, claw sweep, acid breath, tail strike, psychic scream, ground spikes, hurt, death.
    flayer_king('xeno_queen', 'boss_xeno_queen', 34, (1, 3, 2, 4, 4))
    # Elder Brain: idle, tentacle lash, mind beam, acid spew, psychic storm, tentacle slam, hurt, death.
    flayer_king('elder_brain', 'boss_elder_brain', 34, (1, 5, 3, 2, 4))


def fade_sides(img, frac=0.14, top=0.0):
    arr = np.asarray(img).astype(np.float32).copy()
    h, w = arr.shape[:2]
    ramp = np.ones(w, np.float32)
    n = max(1, int(w * frac))
    ramp[:n] = np.linspace(0, 1, n)
    ramp[-n:] = np.linspace(1, 0, n)
    arr[..., 3] *= ramp[None, :]
    if top:
        arr[: int(h * top), :, 3] = 0
    return Image.fromarray(arr.astype(np.uint8), 'RGBA')


def action_boss(key, sheet, rows, cols, height, idle, poses, fade=0.0):
    """Generic front-facing boss sheet: `idle` = list of (r, c) cycled for every facing, `poses` = 5 (r, c) cells."""
    path = os.path.join(OUT, 'hd.json')
    meta = json.load(open(path))
    a, rb, cb = grid(os.path.join(SRC, f'{sheet}.jpg'), rows, cols)
    HEIGHT[key] = height
    c = Char(key)
    grab = (lambda r, cc: fade_sides(cut(a, *rb[r], *cb[cc]), fade, 0.06)) if fade else (lambda r, cc: cut(a, *rb[r], *cb[cc]))
    frames = [grab(r, cc) for r, cc in idle]
    for d in range(8):
        c.dirs[d] = [(img, *anchor(img)) for img in frames]
    for r, cc in poses:
        img = grab(r, cc)
        c.poses.append((img, *anchor(img)))
    m = c.build()
    png = os.path.join(OUT, f'{key}.png')
    Image.open(png).save(os.path.join(OUT, f'{key}.webp'), quality=88, method=6)
    os.remove(png)
    m['ext'] = 'webp'
    meta[key] = m
    with open(path, 'w') as f:
        json.dump(meta, f, indent=1)
    print(key, m['cw'], m['ch'], m['cols'], m['rows'])


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'ship_bosses':
    # Brain Spider: idle row; claw, tentacle spawn, mind beam, acid mortars, psychic nova.
    action_boss('brain_spider', 'boss_brain_spider', 8, 8, 30, [(0, 0), (0, 4)], [(1, 2), (5, 5), (2, 4), (3, 5), (4, 6)])
    # The Mothership (the "star" that fell): idle pulse; beams, cannon volley, claw sweep.
    action_boss('mothership', 'boss_mothership', 4, 4, 42, [(0, 0), (0, 1), (0, 2), (0, 3)], [(2, 3), (1, 1), (1, 3), (2, 2), (1, 2)], fade=0.16)


def hero_portraits():
    """Front-facing idle frame of each co-op hero, for the lobby picker and invite card."""
    meta = json.load(open(os.path.join(OUT, 'hd.json')))
    for key in ('hero_wizard', 'hero_knight', 'hero_ranger', 'hero_necro', 'wizard'):
        m = meta[key]
        ext = m.get('ext', 'png')
        im = Image.open(os.path.join(OUT, f'{key}.{ext}')).convert('RGBA')
        cell = im.crop((0, 4 * m['ch'], m['cw'], 5 * m['ch']))
        cell = cell.crop(cell.getchannel('A').getbbox())
        for dest in (os.path.join(ROOT, 'public', 'assets', 'portraits'), os.path.join(ROOT, 'site', 'assets', 'portraits')):
            os.makedirs(dest, exist_ok=True)
            cell.save(os.path.join(dest, f"{key.replace('hero_', 'hero_') if key != 'wizard' else 'hero_mage'}.png"), optimize=True)
    print('hero portraits')


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'hero_portraits':
    hero_portraits()


BASE_FRONT_FIX = {'hero_ranger': 3}  # sheet column used for the S facing's idle/attack


def hero_actions():
    """Hero atlases with 4 columns per facing: idle, attack (classes_base) + dodge, hit (classes_action).
    The action sheet is drawn at its own size, so it is matched to the base sheet on the standing front pose."""
    path = os.path.join(OUT, 'hd.json')
    meta = json.load(open(path))
    heroes = MONSTER_SHEETS['classes_base']
    a, rb, cb = grid(os.path.join(SRC, 'classes_base.jpg'), 8, 8)
    b, rb2, cb2 = grid(os.path.join(SRC, 'classes_action.jpg'), 8, 8)
    def h(img):
        bb = bbox(img)
        return bb[3] - bb[1]
    for i, (name, height) in enumerate(heroes):
        HEIGHT[name] = height
        c = Char(name)
        c.ref_count = 2
        base_front = cut(a, *rb[i * 2], *cb[MONSTER_COLS[4]])
        act_front = cut(b, *rb2[i * 2], *cb2[MONSTER_COLS[4]])
        k = h(base_front) / h(act_front)
        for d, col in enumerate(MONSTER_COLS):
            # The ranger's front (S) column in classes_base was drawn from behind, same as N; her
            # three-quarter front (SE) pose stands in so she faces the camera when moving down.
            base_col = BASE_FRONT_FIX.get(name, col) if d == 4 else col
            idle = cut(a, *rb[i * 2], *cb[base_col])
            atk = cut(a, *rb[i * 2 + 1], *cb[base_col])
            frames = [(idle, *anchor(idle)), (atk, *anchor(atk))]
            for r in (i * 2, i * 2 + 1):
                img = cut(b, *rb2[r], *cb2[col])
                img = scaled(img, k)
                frames.append((img, *anchor(img)))
            c.dirs[d] = frames
        m = c.build()
        png = os.path.join(OUT, f'{name}.png')
        Image.open(png).save(os.path.join(OUT, f'{name}.webp'), quality=88, method=6)
        os.remove(png)
        m.update({'attack': 1, 'dodge': 2, 'hit': 3, 'ext': 'webp'})
        meta[name] = m
        print(f"{name:14s} k={k:.2f} {m['cols']}x{m['rows']} cells {m['cw']}x{m['ch']}  {os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024} KB")
    with open(path, 'w') as f:
        json.dump(meta, f, indent=1)


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'hero_actions':
    hero_actions()


def mage_action():
    """The Battle Mage's dodge + hit poses (8 facings) as a small separate atlas, mage_action:
    column 0 = hit, column 1 = dodge. Scaled so the standing hit pose matches his 22 px height."""
    path = os.path.join(OUT, 'hd.json')
    meta = json.load(open(path))
    a, rb, cb = grid(os.path.join(SRC, 'mage_action.jpg'), 2, 8)
    HEIGHT['mage_action'] = HEIGHT['wizard']  # hat to feet, same as his walk sheet
    c = Char('mage_action')
    c.ref_count = 1
    for d, col in enumerate(MONSTER_COLS):
        hit = cut(a, *rb[1], *cb[col])
        dodge = cut(a, *rb[0], *cb[col])
        c.dirs[d] = [(hit, *anchor(hit)), (dodge, *anchor(dodge))]
    m = c.build()
    png = os.path.join(OUT, 'mage_action.png')
    Image.open(png).save(os.path.join(OUT, 'mage_action.webp'), quality=88, method=6)
    os.remove(png)
    m.update({'attack': 1, 'hit': 0, 'dodge': 1, 'ext': 'webp'})
    meta['mage_action'] = m
    print('mage_action', m['cols'], m['rows'], m['cw'], m['ch'], os.path.getsize(os.path.join(OUT, 'mage_action.webp')) // 1024, 'KB')
    with open(path, 'w') as f:
        json.dump(meta, f, indent=1)


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'mage_action':
    mage_action()


# Hero signature bolts, appended to proj8 as rows 8-11 (same 8 facings, N first, clockwise).
HERO_PROJ_ROWS = ['arcane_barrage', 'holy_wave', 'hunter_arrow', 'soul_skull']


def key_distance(a, bg):
    """Gentler keyer for violet / pink art: alpha from colour distance to the real background,
    then un-mix the background out of edge pixels (no pink fringe)."""
    a = a.astype(np.float32)
    bg = np.asarray(bg, np.float32)
    d = np.sqrt(((a - bg) ** 2).sum(-1))
    alpha = np.clip((d - 45) / 85, 0, 1)
    safe = np.maximum(alpha, 1e-3)[..., None]
    rgb = (a - (1 - alpha[..., None]) * bg) / safe
    return np.dstack([np.clip(rgb, 0, 255), alpha * 255])


def hero_proj():
    """proj_heroes.jpg: 4 rows x 8 facings with wide magenta gutters. Square cells around each row's
    centre line, fitted to 64 px, then added under the 8 original rows of proj8.png."""
    a, rb, cb = grid(os.path.join(SRC, 'proj_heroes.jpg'), 4, 8)
    arr = np.asarray(Image.open(os.path.join(SRC, 'proj_heroes.jpg')).convert('RGB'))
    H, W = arr.shape[:2]
    side = round(W / 8)
    bg = np.median(np.concatenate([arr[:20].reshape(-1, 3), arr[-20:].reshape(-1, 3)]), axis=0)
    rows = Image.new('RGBA', (64 * 8, 64 * 4), (0, 0, 0, 0))
    for r, (y0, y1) in enumerate(rb):
        cy = (y0 + y1) // 2
        for c in range(8):
            cx = round((c + 0.5) * W / 8)
            ya, yb = max(0, cy - side // 2), min(H, cy + side // 2)
            xa, xb = max(0, cx - side // 2), min(W, cx + side // 2)
            # Violet crystals sit too close to magenta for the usual keyer; the others key cleaner with it.
            k = key_distance(arr[ya:yb, xa:xb], bg) if r == 0 else key_magenta(arr[ya:yb, xa:xb])
            if r >= 2:
                # Green art: any magenta tint left at the edges is glow blended into the background. Fade it.
                mt = np.minimum(k[..., 0], k[..., 2]) - k[..., 1]
                k[..., 3] *= np.clip(1 - (mt - 4) / 40, 0, 1)
            cell = Image.fromarray(k.astype(np.uint8), 'RGBA')
            img = soft(cell, (64, 64))
            rows.alpha_composite(img, (c * 64, r * 64))
    base = Image.open(os.path.join(OUT, 'proj8.png')).convert('RGBA').crop((0, 0, 512, 512))
    out = Image.new('RGBA', (512, 768), (0, 0, 0, 0))
    out.alpha_composite(base, (0, 0))
    out.alpha_composite(rows, (0, 512))
    out.save(os.path.join(OUT, 'proj8.png'), optimize=True)
    print('proj8 + hero bolts', out.size)


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'hero_proj':
    hero_proj()


# ───────── HUD pieces (ui_frames_full / ui_frames_empty: 6 rows x 8 cols) ─────────
UI_NAMES = {
    (0, 0): 'plaque_ornate', (0, 1): 'bar_dragon', (0, 2): 'bar_bat', (0, 3): 'bar_gem', (0, 4): 'bar_simple', (0, 5): 'bar_winged', (0, 6): 'bars_double', (0, 7): 'bars_portrait',
    (1, 0): 'orb_claw', (1, 1): 'orb_spiked', (1, 2): 'orb_dragon', (1, 3): 'orb_gold', (1, 4): 'orb_split', (1, 5): 'gauge', (1, 6): 'thermo', (1, 7): 'shield',
    (2, 0): 'coin_skull', (2, 1): 'heart_wings', (2, 2): 'potion', (2, 3): 'coin_star', (2, 4): 'coins', (2, 5): 'crown', (2, 6): 'laurel_star', (2, 7): 'key',
    (3, 0): 'slot', (3, 1): 'slots_4', (3, 2): 'slot_active', (3, 3): 'slot_cooldown', (3, 4): 'slot_locked', (3, 5): 'hex_wings', (3, 6): 'slot_corner', (3, 7): 'slot_ornate',
    (4, 0): 'panel_stone', (4, 1): 'ring_bat', (4, 2): 'compass', (4, 3): 'markers', (4, 4): 'corners', (4, 5): 'divider', (4, 6): 'ornament', (4, 7): 'arrows',
    (5, 0): 'ribbon', (5, 1): 'sun_badge', (5, 2): 'scroll', (5, 3): 'skull_flame', (5, 4): 'medal_wings', (5, 5): 'plaque', (5, 6): 'trophy', (5, 7): 'burst',
}


def row_segments(fg, y0, y1, n):
    """Pieces in one row: runs of foreground columns, closest gaps merged until there are n."""
    prof = fg[y0:y1].sum(0)
    segs = bands(prof, 0, 2, gap=6)
    while len(segs) > n:
        gaps = [segs[i + 1][0] - segs[i][1] for i in range(len(segs) - 1)]
        i = int(np.argmin(gaps))
        segs[i:i + 2] = [(segs[i][0], segs[i + 1][1])]
    return segs


def ui_frames():
    out_dir = os.path.join(ROOT, 'public', 'assets', 'ui')
    os.makedirs(out_dir, exist_ok=True)
    for f in os.listdir(out_dir):
        os.remove(os.path.join(out_dir, f))
    for sheet, suffix in (('ui_frames_full', ''), ('ui_frames_empty', '_empty')):
        a, rb, cb = grid(os.path.join(SRC, f'{sheet}.jpg'), 6, 8)
        fg = key_magenta(a)[..., 3] > 128
        cols = [row_segments(fg, y0, y1, 8) for (y0, y1) in rb]
        for (r, c), name in UI_NAMES.items():
            if len(cols[r]) != 8:
                print('row', r, 'found', len(cols[r]), 'pieces')
                continue
            img = cut(a, *rb[r], *cols[r][c], pad=4)
            bb = img.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
            if bb:
                img = img.crop(bb)
            # HUD pieces are shown around 1/3 of sheet size; keep 2x of that for sharp phones.
            s = min(1.0, 220 / max(img.width, img.height))
            if s < 1:
                img = soft(img, (max(1, round(img.width * s)), max(1, round(img.height * s))))
            arr = np.asarray(img).astype(np.float32)
            # Soft edges blended into the magenta come out purple: fade them.
            mt = np.minimum(arr[..., 0], arr[..., 2]) - arr[..., 1]
            edge = arr[..., 3] < 250
            arr[..., 3] = np.where(edge, arr[..., 3] * np.clip(1 - (mt - 20) / 50, 0, 1), arr[..., 3])
            img = Image.fromarray(arr.astype(np.uint8), 'RGBA')
            img.save(os.path.join(out_dir, f'{name}{suffix}.png'), optimize=True)
    # Health + mana frame: the empty tracks, with the heart and drop icon boxes from the full sheet.
    empty = Image.open(os.path.join(out_dir, 'bars_double_empty.png')).convert('RGBA')
    full = Image.open(os.path.join(out_dir, 'bars_double.png')).convert('RGBA').resize(empty.size, Image.LANCZOS)
    hud = empty.copy()
    hud.paste(full.crop((0, 0, 49, empty.height)), (0, 0))
    hud.save(os.path.join(out_dir, 'hud_hpmp.png'), optimize=True)
    print('ui pieces ->', out_dir, len(os.listdir(out_dir)))


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'ui_frames':
    ui_frames()


# Spawn markers: (sheet, row, col) per frame, in the order src/game/combat.ts expects.
PORTAL_FRAMES = [
    ('spawn_portals_a', 5, 4), ('spawn_portals_a', 5, 5), ('spawn_portals_a', 5, 6),  # purple, blue, orange swirls
    ('spawn_portals_b', 5, 3), ('spawn_portals_b', 5, 4), ('spawn_portals_b', 5, 5),  # red, green, violet swirls (the two floor tiles before them touch, so they count as one piece)
    ('spawn_portals_b', 2, 3), ('spawn_portals_b', 2, 4),  # dirt hole, clawed hole
    ('spawn_portals_a', 5, 2),  # lightning rift (warp)
    ('spawn_portals_a', 2, 2), ('spawn_portals_a', 2, 4),  # grave with hand, green bone pile (raise)
]


def portals():
    cw, ch = 160, 128
    sheets = {}
    out = Image.new('RGBA', (cw * len(PORTAL_FRAMES), ch), (0, 0, 0, 0))
    for i, (sheet, r, c) in enumerate(PORTAL_FRAMES):
        if sheet not in sheets:
            a, rb, _ = grid(os.path.join(SRC, f'{sheet}.jpg'), 6, 8)
            fg = key_magenta(a)[..., 3] > 128
            sheets[sheet] = (a, rb, [row_segments(fg, y0, y1, 8) for (y0, y1) in rb])
        a, rb, cols = sheets[sheet]
        img = cut(a, *rb[r], *cols[r][c], pad=4)
        bb = img.getchannel('A').point(lambda v: 255 if v > 30 else 0).getbbox()
        img = img.crop(bb)
        s = min(cw / img.width, ch / img.height)
        img = soft(img, (max(1, round(img.width * s)), max(1, round(img.height * s))))
        out.alpha_composite(img, (i * cw + (cw - img.width) // 2, (ch - img.height) // 2))
    out.save(os.path.join(OUT, 'portals.webp'), quality=88, method=6)
    print('portals', out.size)


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'portals':
    portals()


# Spell fusion explosions: fusion_fx_a (green bg): plasma, superconductor, steam, time_freeze;
# fusion_fx_b (cyan bg): hellfire, blight, wildfire, void_rift. 6 frames each -> hd/fusionfx.webp (8 rows).
def fusion_fx():
    cw, ch = 192, 144
    rows_out = []
    for sheet in ('fusion_fx_a', 'fusion_fx_b'):
        arr = np.asarray(Image.open(os.path.join(SRC, f'{sheet}.jpg')).convert('RGB'))
        H, W = arr.shape[:2]
        bg = np.median(np.concatenate([arr[:24, :24].reshape(-1, 3), arr[-24:, -24:].reshape(-1, 3)]), axis=0)
        k = key_distance(arr, bg)
        # Residual spill from the key colour.
        if bg[1] > 200 and bg[2] < 80:  # green screen
            # Nothing on this sheet is meant to be green: pull green down to the red/blue average.
            k[..., 1] = np.minimum(k[..., 1], (k[..., 0] + k[..., 2]) / 2 + 12)
        else:  # cyan screen
            sp = np.clip(np.minimum(k[..., 1], k[..., 2]) - k[..., 0] - 10, 0, None)
            k[..., 1] -= sp
            k[..., 2] -= sp * 0.6
        fg = k[..., 3] > 60
        rb = bands(fg.sum(1), 2, 40, gap=12)
        while len(rb) > 4:
            gaps = [rb[i + 1][0] - rb[i][1] for i in range(len(rb) - 1)]
            i = int(np.argmin(gaps))
            rb[i:i + 2] = [(rb[i][0], rb[i + 1][1])]
        assert len(rb) == 4, (sheet, rb)
        for (y0, y1) in rb:
            cells = []
            for c in range(6):
                x0, x1 = round(c * W / 6), round((c + 1) * W / 6)
                cells.append(Image.fromarray(np.clip(k[y0:y1, x0:x1], 0, 255).astype(np.uint8), 'RGBA'))
            rows_out.append(cells)
    band_h = max(r[0].height for r in rows_out)
    s = min(cw / rows_out[0][0].width, ch / band_h)
    out = Image.new('RGBA', (cw * 6, ch * 8), (0, 0, 0, 0))
    peak = []
    for r, cells in enumerate(rows_out):
        for c, cell in enumerate(cells):
            img = soft(cell, (max(1, round(cell.width * s)), max(1, round(cell.height * s))))
            out.alpha_composite(img, (c * cw + (cw - img.width) // 2, r * ch + (ch - img.height) // 2))
        bb = out.crop((2 * cw, r * ch, 3 * cw, (r + 1) * ch)).getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox()
        peak.append(bb[2] - bb[0] if bb else cw)
    out.save(os.path.join(OUT, 'fusionfx.webp'), quality=88, method=6)
    meta_path = os.path.join(OUT, 'hd.json')
    meta = json.load(open(meta_path))
    meta['fusionfx'] = {'cols': 6, 'rows': 8, 'cw': cw, 'ch': ch, 'frames': 6, 'poses': 0, 'originY': 0.5, 'scale': 1, 'ext': 'webp', 'peak': peak}
    json.dump(meta, open(meta_path, 'w'), indent=1)
    print('fusionfx', out.size, 'peak widths', peak)


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'fusion_fx':
    fusion_fx()


ICON_SHEET_NAMES = [
    'fusion_plasma', 'fusion_superconductor', 'fusion_steam', 'fusion_time_freeze', 'fusion_hellfire', 'fusion_blight',
    'fusion_wildfire', 'fusion_void_rift', 'perk_vitality', 'perk_focus', 'perk_power', 'perk_haste',
    'perk_swift', 'perk_insight', 'perk_fortune', 'perk_reach', 'perk_tome', 'perk_spare',
]


def icons_fusion_perks():
    """18 tiles on magenta: cut each tile and clear only the magenta connected to its edges (the
    tile art may contain pinks and purples). Saved as 96 px icons like the spell icons."""
    from collections import deque
    path = os.path.join(SRC, 'icons_fusion_perks.jpg')
    a, rb, cb = grid(path, 3, 6)
    for i, name in enumerate(ICON_SHEET_NAMES):
        r, c = divmod(i, 6)
        y0, y1 = rb[r]
        x0, x1 = cb[c]
        cell = a[max(0, y0 - 6):y1 + 6, max(0, x0 - 6):x1 + 6].astype(np.int32)
        h, w = cell.shape[:2]
        rr, gg, bbb = cell[..., 0], cell[..., 1], cell[..., 2]
        mag = (np.minimum(rr, bbb) - gg) > 90
        outside = np.zeros((h, w), bool)
        q = deque([(y, x) for y in range(h) for x in (0, w - 1)] + [(y, x) for x in range(w) for y in (0, h - 1)])
        while q:
            y, x = q.popleft()
            if y < 0 or x < 0 or y >= h or x >= w or outside[y, x] or not mag[y, x]:
                continue
            outside[y, x] = True
            q.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
        # Soften the edge: pixels next to the cleared area that are still pinkish fade out.
        alpha = np.where(outside, 0, 255).astype(np.float32)
        near = np.zeros_like(outside)
        near[1:, :] |= outside[:-1, :]
        near[:-1, :] |= outside[1:, :]
        near[:, 1:] |= outside[:, :-1]
        near[:, :-1] |= outside[:, 1:]
        edge = near & ~outside & ((np.minimum(rr, bbb) - gg) > 40)
        alpha[edge] = 90
        img = Image.fromarray(np.dstack([cell.astype(np.uint8), alpha.astype(np.uint8)]), 'RGBA')
        bb = img.getchannel('A').point(lambda v: 255 if v > 128 else 0).getbbox()
        img = img.crop(bb)
        side = max(img.width, img.height)
        sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        sq.alpha_composite(img, ((side - img.width) // 2, (side - img.height) // 2))
        sq = sq.resize((96, 96), Image.LANCZOS)
        sq.save(os.path.join(ROOT, 'public', 'assets', 'icons', f'{name}.png'), optimize=True)
    print('icons', len(ICON_SHEET_NAMES))


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'icons_fusion_perks':
    icons_fusion_perks()


def medals():
    """medals.jpg: four medals in a row on magenta (bronze, silver, gold, legendary crystal).
    Keyed by distance to the real background, split on empty columns, trimmed, 128 px tall."""
    arr = np.asarray(Image.open(os.path.join(SRC, 'medals.jpg')).convert('RGB'))
    bg = np.median(np.concatenate([arr[:20].reshape(-1, 3), arr[-20:].reshape(-1, 3)]), axis=0)
    k = key_distance(arr, bg)
    fg = k[..., 3] > 40
    cols = np.where(fg.sum(0) > 2)[0]
    runs, start = [], cols[0]
    for a, b in zip(cols, cols[1:]):
        if b - a > 40:
            runs.append((start, a)); start = b
    runs.append((start, cols[-1]))
    assert len(runs) == 4, runs
    for name, (x0, x1) in zip(['bronze', 'silver', 'gold', 'legendary'], runs):
        sub = fg[:, x0:x1 + 1]
        ys = np.where(sub.sum(1) > 0)[0]
        piece = Image.fromarray(k[ys[0]:ys[-1] + 1, x0:x1 + 1].astype(np.uint8), 'RGBA')
        h = 128
        piece = piece.resize((round(piece.width * h / piece.height), h), Image.LANCZOS)
        piece.save(os.path.join(ROOT, 'public', 'assets', 'ui', f'medal_{name}.png'), optimize=True)
        print(name, piece.size)


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'medals':
    medals()


PAD_ICONS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'ls', 'rs', 'dpad', 'menu']


def pad_icons():
    """pad_icons.jpg: 12 controller button icons in a row on magenta -> public/assets/ui/pad_<name>.png (48 px tall)."""
    arr = np.asarray(Image.open(os.path.join(SRC, 'pad_icons.jpg')).convert('RGB'))
    bg = np.median(np.concatenate([arr[:20].reshape(-1, 3), arr[-20:].reshape(-1, 3)]), axis=0)
    k = key_distance(arr, bg)
    fg = k[..., 3] > 60
    cols = np.where(fg.sum(0) > 2)[0]
    runs, start = [], cols[0]
    for a, b in zip(cols, cols[1:]):
        if b - a > 12:
            runs.append((start, a)); start = b
    runs.append((start, cols[-1]))
    assert len(runs) == len(PAD_ICONS), (len(runs), runs)
    for name, (x0, x1) in zip(PAD_ICONS, runs):
        ys = np.where(fg[:, x0:x1 + 1].sum(1) > 0)[0]
        sub = k[ys[0]:ys[-1] + 1, x0:x1 + 1].copy()
        # Pixel art: hard alpha, and pull any leftover magenta out of the edge pixels.
        sub[..., 3] = np.where(sub[..., 3] > 150, 255, 0)
        rgb = sub[..., :3]
        spill = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]
        mask = spill > 40
        rgb[mask, 0] = np.minimum(rgb[mask, 0], rgb[mask, 1] + 40)
        rgb[mask, 2] = np.minimum(rgb[mask, 2], rgb[mask, 1] + 40)
        piece = Image.fromarray(sub.astype(np.uint8), 'RGBA')
        piece = piece.resize((round(piece.width * 48 / piece.height), 48), Image.NEAREST)
        piece.save(os.path.join(ROOT, 'public', 'assets', 'ui', f'pad_{name}.png'), optimize=True)
    print('pad icons', len(runs))


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'pad_icons':
    pad_icons()
