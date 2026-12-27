# Textures of the world: ground and building layers (graded scans), plant atlas, forest pictures, sky and image light.
#   python -I world_tex.py [ground|solid|plants|forest|sky …]
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageFilter
from world_common import *

G2, G4, S2, ORG, W3 = ('polyhaven-textures-ground-and-terrain-2/', 'polyhaven-textures-ground-and-terrain-4/', 'polyhaven-textures-stone-2/',
                       'polyhaven-textures-organic/', 'polyhaven-textures-wood-3/')
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
LUM = np.array([.2126, .7152, .0722])


def img(rel, kind, px=None, mode='RGB'):
    pat = {'diff': ('*_diff_1k.jpg', '*_diffuse_1k.jpg'), 'nor': ('*_nor_gl_1k.jpg',), 'arm': ('*_arm_1k.jpg',), 'disp': ('*_disp_1k.jpg', '*_disp_1k.png')}[kind]
    f = [x for p in pat for x in glob.glob(CC0 + rel + p)]
    if not f:
        raise SystemExit(f'missing {rel} {kind}')
    im = Image.open(f[0])
    if mode == 'L' and im.mode in ('I;16', 'I'):
        a = np.asarray(im).astype('f4')
        im = Image.fromarray((a / a.max() * 255).astype('u1'))
    im = im.convert(mode)
    if px and im.size[0] != px:
        im = im.resize((px, px), Image.LANCZOS)
    return np.asarray(im).astype('f4') / 255


def grade(srgb_rgb, mean, sat=1.0, tint=(1, 1, 1), contrast=1.0, ao=None, flat=0.0):
    """Grade in linear light to a mean luminance; `flat` removes large soft brightness patches (they betray tiling)."""
    c = lin(srgb_rgb)
    if ao is not None:
        c = c * ao[..., None]
    l = c @ LUM
    if flat:
        c = c * ((l.mean() / np.maximum(soft(l, l.shape[0] / 9), 1e-4)) ** flat)[..., None]
        l = c @ LUM
    c = l[..., None] + (c - l[..., None]) * sat
    c = np.maximum(c, 0) * np.array(tint)
    m = (c @ LUM).mean()
    c = (np.maximum(c, 1e-6) / m) ** contrast
    c = c * mean / (c @ LUM).mean()
    return np.clip(srgb(np.clip(c, 0, 1)), 0, 1)


def soft(l, sigma):
    """Gaussian blur that wraps around the edges."""
    f = [np.exp(-2 * (np.pi * sigma * np.fft.fftfreq(n)) ** 2) for n in l.shape]
    return np.fft.ifft2(np.fft.fft2(l) * f[0][:, None] * f[1][None]).real


def u8(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1'))


def save_layer(name, rgb, nx, ny, third, q=78, npx=1024, nq=80):
    u8(rgb).save(OUT + name + '_d.webp', quality=q, method=6)
    n = np.stack([nx, ny, third], 2)
    im = u8(n)
    if npx != im.size[0]:
        im = im.resize((npx, npx), Image.LANCZOS)
    im.save(OUT + name + '_n.jpg', quality=nq, subsampling=0, optimize=True)


def ground():
    # name, source, mean, saturation, tint, contrast, flatten
    L = [('g0', G2 + 'forrest_ground_01/1k/', .085, .72, (.97, 1.0, .86), 1.12, .6),
         ('g1', G2 + 'forest_leaves_02/1k/', .070, .62, (1.0, .97, .88), 1.05, .5),
         ('g2', G2 + 'forest_ground_04/1k/', .105, .85, (1.03, .99, .94), 1.05, .7),
         ('g3', G4 + 'mud_forest/1k/', .046, .75, (1.0, .98, .95), .95, .4),
         ('g4', S2 + 'marble_cliff_03/1k/', .125, .34, (.98, 1.0, 1.0), 1.05, .6),
         ('g5', S2 + 'mossy_cobblestone/1k/', .088, .34, (1.0, .985, .95), 1.0, .5),            # worn paving of the village square
         ('g6', G2 + 'ganges_river_pebbles/1k/', .088, .62, (1.0, 1.0, .95), 1.0, .5),          # bed of the brook
         ('g7', G2 + 'forest_leaves_04/1k/', .135, .52, (1.14, 1.0, .70), .9, .6)]              # stubble field: chaff and cut stalks
    for name, src, mean, sat, tint, con, fl in L:
        arm, d, n = img(src, 'arm', 1024), img(src, 'disp', 1024, 'L'), img(src, 'nor', 1024)
        lo, hi = np.quantile(d, .01), np.quantile(d, .99)
        h = np.clip((d - lo) / (hi - lo), 0, 1)
        save_layer(name, grade(img(src, 'diff', 1024), mean, sat, tint, con, arm[..., 0] ** .8, fl), n[..., 0], n[..., 1], h, q=74, npx=512, nq=78)


def quad(parts):
    return np.vstack([np.hstack(parts[:2]), np.hstack(parts[2:])])


def plaster():
    """Lime plaster (s5): the fine grit of a scanned path, bleached, with a relief of its own: trowel marks, a net of hair cracks that comes and goes, flaked spots, damp stains."""
    def noise(f, seed=0):
        a = np.random.default_rng(seed).random((f, f))
        return np.asarray(Image.fromarray(np.tile(a, (3, 3)).astype('f4')).resize((3072, 3072), Image.BICUBIC))[1024:2048, 1024:2048]
    fbm = lambda f, s: sum(noise(f * 2 ** k, s + k) * .5 ** k for k in range(4)) / 1.875
    di = img(G2 + 'grass_path_3/1k/', 'diff', 1024) @ LUM
    grit = (di - soft(di, 12))
    st = np.clip((fbm(5, 1) - .5) * 3.2, -1, 1)
    # hair cracks: borders of irregular fields, wavy, broken up, of changing width
    rng, y, x = np.random.default_rng(12), *np.mgrid[0:1024, 0:1024].astype('f4') / 1024
    wx, wy = x + (fbm(9, 50) - .5) * .075 + (fbm(30, 55) - .5) * .02, y + (fbm(9, 60) - .5) * .075 + (fbm(30, 65) - .5) * .02
    f1, f2 = np.full((1024, 1024), 9., 'f4'), np.full((1024, 1024), 9., 'f4')
    for px, py in rng.random((34, 2)):
        dx, dy = np.abs(wx - px), np.abs(wy - py)
        d = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy))
        f2 = np.where(d < f1, f1, np.minimum(f2, d))
        f1 = np.minimum(f1, d)
    there = np.clip((fbm(4, 30) - .47) * 7, 0, 1) * np.clip((fbm(22, 33) - .36) * 6, 0, 1)
    crack = np.clip(1 - (f2 - f1) / (.0016 + .0032 * fbm(16, 36)), 0, 1) * there
    # flaked spots: the coat has come off in thin scales, the coarse coat below is darker
    q = fbm(11, 70) * .6 + fbm(40, 75) * .4
    scale = np.clip((q - .628) / .020, 0, 1) * np.clip((fbm(4, 78) - .40) * 6, 0, 1)
    hue = np.array([.60, .545, .455]) * (1 + .13 * st + .60 * grit + .10 * (fbm(60, 80) - .5))[..., None]
    hue = hue * (1 - .30 * crack[..., None]) * (1 - scale[..., None] * np.array([.08, .12, .17]))
    damp = np.clip((fbm(3, 20) - .52) * 5, 0, 1)[..., None]
    hue = hue * (1 - damp * np.array([.18, .21, .26]))
    H = fbm(14, 40) * .9 + grit * (.5 + .8 * scale) - crack * .16 - scale * .16
    gx, gy = (np.roll(H, 1, 1) - np.roll(H, -1, 1)) * 9, (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 9
    s = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1)
    save_layer('s5', grade(np.clip(hue, 0, 1), .27, .8, (1, .98, .93), 1.0), gx * s * .5 + .5, gy * s * .5 + .5, np.clip(.9 + .1 * grit, 0, 1), q=74, npx=512, nq=82)


def solid():
    T = {'s0': (S2 + 'medieval_blocks_05/1k/', .135, .42, (.98, 1.0, 1.02), 1.0, .5),      # masonry of houses and well
         's1': (S2 + 'mossy_stone_wall/1k/', .085, .7, (1, 1, .97), 1.1, .4),              # dry field wall
         's2': (W3 + 'rough_wood/1k/', .075, .6, (1.06, .98, .9), 1.05, .4),               # old beams
         's3': (W3 + 'weathered_brown_planks/1k/', .085, .75, (1.03, .98, .92), 1.05, .4),
         's4': (ORG + 'riet_01/1k/', .105, .9, (1.08, 1.0, .84), 1.15, .35),               # weathered thatch
         's8': (NATURE2 + 'island_tree_02/1k/textures/', .07, .7, (1.02, 1, .95), 1.1, .4),
         's9': (NATURE2 + 'fir_tree_01/1k/textures/', .060, .6, (1.02, 1, .95), 1.1, .4)}
    for name, (src, mean, sat, tint, con, fl) in T.items():
        if name in ('s8', 's9'):
            b = CC0 + src + dict(s8='island_tree_02_branches_', s9='fir_tree_01_bark_')[name]
            f = lambda k: np.asarray(Image.open(b + k + '_1k.jpg').convert('RGB')).astype('f4') / 255
            di, arm, n = f('diff'), f('arm'), f('nor_gl')
        else:
            di, arm, n = img(src, 'diff', 1024), img(src, 'arm', 1024), img(src, 'nor', 1024)
        save_layer(name, grade(di, mean, sat, tint, con, arm[..., 0], fl), n[..., 0], n[..., 1], arm[..., 1], q=76, npx=512, nq=84)
    g = lambda f: np.asarray(Image.open(WORK + f).convert('RGB')).astype('f4') / 255
    b = g('grow_bark_birch_n.png')                                                  # bark of the grown trees
    save_layer('s16', grade(g('grow_bark_birch.png'), .30, .8, (1, .99, .96), 1.0), b[..., 0], b[..., 1], b[..., 2], q=74, npx=512, nq=80)
    src = W3 + 'pine_bark/1k/'
    arm, n = img(src, 'arm', 1024), img(src, 'nor', 1024)
    save_layer('s17', grade(img(src, 'diff', 1024), .062, .34, (1.04, .99, .92), 1.05, arm[..., 0], .4), n[..., 0], n[..., 1], arm[..., 1], q=74, npx=512, nq=80)
    plaster()
    # scanned things with their own unwrapping: rock set (whole layer) and four half-size ones (one layer)
    R = CC0 + NATURE5 + 'rock_moss_set_02/1k/textures/rock_moss_set_02_'
    f = lambda k, m='RGB': np.asarray(Image.open(R + k + '_1k.jpg').convert(m)).astype('f4') / 255
    n = f('nor_gl')
    save_layer('s6', grade(f('diff'), .085, .75, (1, 1, .97), 1.05), n[..., 0], n[..., 1], f('rough', 'L'), q=78, npx=1024, nq=80)
    Q = [(STORE + 'wine_barrel_01', .085, .8), (NATURE5 + 'tree_stump_01', .07, .8), (NATURE + 'dead_tree_trunk_02', .085, .75), (NATURE + 'boulder_01', .10, .7)]
    D, N = [], []
    for p, mean, sat in Q:
        b = CC0 + p + '/1k/textures/' + p.split('/')[-1] + '_'
        g = lambda k: np.asarray(Image.open(b + k + '_1k.jpg').convert('RGB').resize((512, 512), Image.LANCZOS)).astype('f4') / 255
        arm, n = g('arm'), g('nor_gl')
        D.append(grade(g('diff'), mean, sat, ao=arm[..., 0] ** .7))
        N.append(np.stack([n[..., 0], n[..., 1], arm[..., 1]], 2))
    N = quad(N)
    save_layer('s7', quad(D), N[..., 0], N[..., 1], N[..., 2], q=80, npx=512, nq=84)


def tile(name, aof=.6, mean=.07, sat=.8, tint=(1, 1, 1), px=512, alpha=1.0, con=1.0):
    d = np.load(WORK + name + '.npz')
    a, ao = d['rgba'].copy(), d['ao']
    if name.startswith(('spray_broad', 'spray_oak', 'spray_elder', 'spray_birch', 'spray_apple')):      # they were cut out as a ball: a ragged outline, otherwise crowns look like stacked discs
        n = a.shape[0]
        g = np.asarray(Image.fromarray(np.random.default_rng(len(name) * 7 + ord(name[-1])).random((15, 15)).astype('f4')).resize((n, n), Image.BICUBIC))
        x = np.linspace(-1, 1, n)
        r = np.hypot(*np.meshgrid(x, x))
        a[..., 3] *= g > np.clip((r - .42) / .56, 0, 1) * .95
    if name.startswith('litter'):                               # the scan's leaves have a black rim outside their outline
        rim = np.clip((a[..., :3].max(2) - .10) / .08, 0, 1)
        a[..., 3] *= rim
    if ao.shape[0] != a.shape[0]:
        ao = np.asarray(Image.fromarray(ao).resize((a.shape[1], a.shape[0]), Image.BICUBIC))
    a = dilate(np.concatenate([lin(np.clip(a[..., :3], 0, 1)) * np.clip(ao, .02, 1)[..., None] ** aof, a[..., 3:]], 2))
    c, al = a[..., :3], np.clip(a[..., 3] * alpha, 0, 1)
    l = c @ LUM
    c = np.maximum(l[..., None] + (c - l[..., None]) * sat, 0) * np.array(tint)
    w = al > .5
    c = (np.maximum(c, 1e-5) / (c[w] @ LUM).mean()) ** con
    c = c * mean / (c[w] @ LUM).mean()
    o = np.concatenate([srgb(np.clip(c, 0, 1)), al[..., None]], 2)
    if px != o.shape[0]:
        k = o.shape[0] // px
        o = down(o, k)
    o[0, :, 3] = o[-1, :, 3] = 0
    o[:, 0, 3] = o[:, -1, 3] = 0
    return o


PLANTS = {}


def blades():
    """Eight stalks and blades, full height, each a strip of 64 pixels: fresh, pale and withered. No cut-out needed."""
    rng = np.random.default_rng(12)
    o = np.zeros((512, 512, 4), 'f4')
    tip = np.linspace(1, 0, 512)[:, None]                           # 1 at the top of the picture
    x = np.abs(np.linspace(-1, 1, 64))[None]
    pal = [((.050, .078, .018), (.120, .135, .040)), ((.042, .070, .018), (.095, .130, .034)), ((.060, .082, .022), (.190, .165, .070)), ((.055, .070, .020), (.225, .180, .085)),
           ((.038, .062, .016), (.080, .110, .030)), ((.110, .094, .042), (.265, .205, .105)), ((.140, .110, .055), (.290, .225, .120)), ((.048, .076, .020), (.150, .150, .052))]
    for k, (lo, hi) in enumerate(pal):
        g = np.clip(tip * 1.1 + rng.uniform(-.08, .08), 0, 1) ** 1.3
        c = np.array(lo) * (1 - g[..., None]) + np.array(hi) * g[..., None]
        vein = 1 - .20 * np.exp(-(x / .10) ** 2) + .10 * np.cos(x * 38) * (1 - x)
        fleck = np.asarray(Image.fromarray(rng.random((40, 5)).astype('f4')).resize((64, 512), Image.BICUBIC))
        c = c * (vein * (.80 + .42 * fleck) * (1 - .25 * x ** 3))[..., None]
        o[:, k * 64:(k + 1) * 64, :3] = srgb(np.clip(c, 0, 1))
        o[:, k * 64:(k + 1) * 64, 3] = 1
    return o


def barks(left='s8', right='s9'):
    """Left the bark of the broad trees, right that of the firs (second tile: birch, pine): for trunks in the middle distance, which share the mesh of their leaves."""
    o = np.ones((512, 512, 4), 'f4')
    for k, f in enumerate((left, right)):
        im = Image.open(OUT + f + '_d.webp').convert('RGB').resize((512, 512), Image.LANCZOS)
        o[:, k * 256:(k + 1) * 256, :3] = (np.asarray(im).astype('f4') / 255)[:, 128:384]
    return o


AW, AH, TILE = 4096, 4096, 512


def plants():
    """The atlas: eight tiles across, eight down."""
    A = np.zeros((AH, AW, 4), 'f4')
    man = {}

    def put(key, t, x, y):
        h, w = t.shape[:2]
        A[y:y + h, x:x + w] = t
        man[key] = [x / AW, y / AH, w / AW, h / AH]
    fir = dict(mean=.030, sat=.62, tint=(.94, 1, .90), aof=.85, alpha=1.15)
    row = [[(f'fir{k}', tile(n, **fir)) for k, n in enumerate(('spray_fir_a_0', 'spray_fir_a_1', 'spray_fir_a_2', 'spray_fir_b_0'))]
           + [(f'broad{k}', tile(f'spray_broad_{k}', mean=.052, sat=.62, tint=(1.06, 1, .78), aof=.8, alpha=1.1)) for k in range(3)] + [('oak0', tile('spray_oak_0', mean=.050, sat=.60, tint=(1.05, 1, .88), aof=.8, alpha=1.1))],
           [('oak1', tile('spray_oak_1', mean=.050, sat=.60, tint=(1.05, 1, .88), aof=.8, alpha=1.1))] + [(f'elder{k}', tile(f'spray_elder_{k}', mean=.055, sat=.58, tint=(1.10, 1, .80), aof=.8, alpha=1.1)) for k in range(2)]
           + [('shrubA', tile('shrub4', mean=.055, sat=.7, aof=.85, tint=(1, 1, .85))), ('shrubB', tile('shrub2', mean=.06, sat=.8, aof=.7)), ('fern', tile('fern', mean=.05, sat=.8, aof=.8, tint=(1.05, 1, .9))),
              ('ivy', tile('ivy', mean=.036, sat=.72, aof=.9, tint=(.95, 1, .85)))],
           [('grass0', tile('grass0', mean=.072, sat=.78, aof=.55, tint=(1.0, 1, .82), alpha=1.5)), ('grass1', tile('grass1', mean=.082, sat=.62, aof=.5, tint=(1.08, 1, .80), alpha=1.6)),
            ('grass2', tile('grass2', mean=.112, sat=.58, aof=.5, tint=(1.12, 1, .78), alpha=1.6)), ('grass3', tile('grass3', mean=.066, sat=.74, aof=.6, tint=(1.0, 1, .82), alpha=1.5)),
            ('clover', tile('clover', mean=.062, sat=.72, aof=.7, tint=(.98, 1, .84), alpha=1.3)), ('flower', tile('flower', mean=.090, sat=.62, aof=.5, alpha=1.5)),
            ('nettle', tile('nettle', mean=.050, sat=.66, aof=.7, tint=(.96, 1, .86), alpha=1.3)), ('meadow', tile('meadow', mean=.080, sat=.66, aof=.5, tint=(1.05, 1, .80), alpha=1.7))],
           [('litter0', tile('litter0', mean=.070, sat=.7, aof=.8, tint=(1.28, .98, .66), alpha=1.2)), ('litter1', tile('litter1', mean=.065, sat=.6, aof=.8, tint=(1.05, 1, .92), alpha=1.4)), ('blades', blades()), ('barks', barks())],
           [(f'birch{k}', tile(f'spray_birch_{k}', mean=.074, sat=.72, tint=(1.04, 1, .72), aof=.7, alpha=1.15)) for k in range(2)] + [(f'pine{k}', tile(f'spray_pine_{k}', mean=.036, sat=.70, tint=(1.0, 1, .92), aof=.8, alpha=1.5)) for k in range(2)]
           + [(f'apple{k}', tile(f'spray_apple_{k}', mean=.052, sat=.78, tint=(1.0, 1, .85), aof=.8, alpha=1.1)) for k in range(2)] + [(f'willow{k}', tile(f'x_willow{k}', mean=.066, sat=.72, tint=(1.0, 1, .72), aof=.7, alpha=.66)) for k in range(2)],
           [(k, tile('x_' + k, mean=m, sat=q, aof=f, tint=c, alpha=al)) for k, m, q, f, c, al in (('reed0', .050, .85, .5, (1, 1, .85), 1.6), ('reed1', .058, .82, .5, (1.02, 1, .85), 1.7), ('lily', .075, .7, .6, (1, 1, .9), 1.1), ('heather', .055, .75, .7, (1, 1, .95), 1.6),
                                                               ('stubble', .165, .72, .5, (1.02, 1, .85), 1.6), ('straw', .175, .70, .8, (1.02, 1, .85), 1.4), ('bloom', .105, .8, .5, (1, 1, .9), 1.5))] + [('barks2', barks('s16', 's17'))]]
    for y, r in enumerate(row):
        for x, (k, t) in enumerate(r):
            put(k, t, x * TILE, y * TILE)
    for k, n in enumerate(('weed0', 'weed1', 'dand0', 'dand1')):
        put(n, tile('ros_' + n, mean=.062, sat=.75, aof=.7, px=256), 7 * TILE + 256 * (k % 2), TILE + 256 * (k // 2))
    man['blades'][1] += 4 / AH
    man['blades'][3] -= 8 / AH
    u8(A).save(OUT + 'plants.webp', quality=76, method=6, exact=False, alpha_quality=70)
    json.dump(man, open(WORK + 'plants.json', 'w'))
    print('plants', os.path.getsize(OUT + 'plants.webp') // 1024, 'kB')


def forest():
    """Pictures of whole trees: colour + coverage, and their relief (view space normal xy, brightness of the depths)."""
    A, N = np.zeros((2048, 2048, 4), 'f4'), np.full((2048, 2048, 3), .5, 'f4')
    man = {}
    fir = dict(mean=.027, sat=.6, tint=(.95, 1, .90))
    look = dict(fir_a=fir, fir_b=fir, fir_c=fir, broad=dict(mean=.043, sat=.58, tint=(1.06, 1, .8)), oak=dict(mean=.041, sat=.58, tint=(1.05, 1, .88)), elder=dict(mean=.045, sat=.56, tint=(1.10, 1, .80)),
                birch=dict(mean=.070, sat=.66, tint=(1.04, 1, .76)), willow=dict(mean=.098, sat=.60, tint=(1.0, 1, .82)), pine=dict(mean=.036, sat=.66, tint=(1.0, 1, .90)), apple=dict(mean=.048, sat=.70, tint=(1.0, 1, .85)))
    x, y = 0, 0
    for name, views in (('fir_a', 3), ('fir_b', 3), ('fir_c', 2), ('broad', 2), ('oak', 2), ('elder', 2), ('birch', 3), ('willow', 2), ('apple', 2), ('pine', 3)):
        for v in range(views):
            d = np.load(WORK + f'imp_{name}_{v}.npz')
            t = tile(f'imp_{name}_{v}', px=d['rgba'].shape[0], aof=.75, alpha=1.6 if 'fir' in name or name in ('pine', 'willow') else 1.35, **look[name])
            h, w = t.shape[:2]
            if x + w > 2048:
                x, y = 0, y + 512
            A[y:y + h, x:x + w] = t
            n = dilate(np.concatenate([d['nor'] * .5 + .5, d['rgba'][..., 3:]], 2), 24)[..., :3]
            N[y:y + h, x:x + w] = n
            man.setdefault(name, []).append(dict(size=d['size'].tolist(), off=float(d['off']), rect=[x / 2048, y / 2048, w / 2048, h / 2048]))
            x += w
        print(name, 'ends at', x, y)
    u8(A).save(OUT + 'forest.webp', quality=78, method=6, exact=False, alpha_quality=75)
    u8(N).resize((1024, 1024), Image.LANCZOS).save(OUT + 'forest_n.jpg', quality=78, subsampling=0, optimize=True)
    json.dump(man, open(WORK + 'forest.json', 'w'))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for f in (sys.argv[1:] or ['ground', 'solid', 'plants', 'forest', 'sky']):
        if f == 'sky':
            import world_sky
            world_sky.main()
        else:
            globals()[f]()
