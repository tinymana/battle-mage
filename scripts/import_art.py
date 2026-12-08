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

    def build(self):
        # Scale from the tallest front-facing (S) frame so every frame shares one scale.
        ref = max((bbox(f[0])[3] - bbox(f[0])[1]) for f in self.dirs[4])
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
    meta = {}
    for key in sorted(chars):
        meta[key] = chars[key].build()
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
