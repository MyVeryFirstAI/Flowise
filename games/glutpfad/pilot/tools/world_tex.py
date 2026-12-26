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
         ('g4', S2 + 'marble_cliff_03/1k/', .125, .34, (.98, 1.0, 1.0), 1.05, .6)]
    for name, src, mean, sat, tint, con, fl in L:
        arm, d, n = img(src, 'arm', 1024), img(src, 'disp', 1024, 'L'), img(src, 'nor', 1024)
        lo, hi = np.quantile(d, .01), np.quantile(d, .99)
        h = np.clip((d - lo) / (hi - lo), 0, 1)
        save_layer(name, grade(img(src, 'diff', 1024), mean, sat, tint, con, arm[..., 0] ** .8, fl), n[..., 0], n[..., 1], h, q=74, npx=512, nq=78)


def quad(parts):
    return np.vstack([np.hstack(parts[:2]), np.hstack(parts[2:])])


def solid():
    T = {'s0': (S2 + 'medieval_blocks_05/1k/', .135, .42, (.98, 1.0, 1.02), 1.0, .5),      # masonry of houses and well
         's1': (S2 + 'mossy_stone_wall/1k/', .085, .7, (1, 1, .97), 1.1, .4),              # dry field wall
         's2': (W3 + 'rough_wood/1k/', .075, .6, (1.06, .98, .9), 1.05, .4),               # old beams
         's3': (W3 + 'weathered_brown_planks/1k/', .085, .75, (1.03, .98, .92), 1.05, .4),
         's4': (ORG + 'riet_01/1k/', .105, .9, (1.08, 1.0, .84), 1.15, .35),               # weathered thatch
         's8': (NATURE2 + 'island_tree_02/1k/textures/', .07, .7, (1.02, 1, .95), 1.1, .4)}
    for name, (src, mean, sat, tint, con, fl) in T.items():
        if name == 's8':
            b = CC0 + src + 'island_tree_02_branches_'
            f = lambda k: np.asarray(Image.open(b + k + '_1k.jpg').convert('RGB')).astype('f4') / 255
            di, arm, n = f('diff'), f('arm'), f('nor_gl')
        else:
            di, arm, n = img(src, 'diff', 1024), img(src, 'arm', 1024), img(src, 'nor', 1024)
        save_layer(name, grade(di, mean, sat, tint, con, arm[..., 0], fl), n[..., 0], n[..., 1], arm[..., 1], q=76, npx=512, nq=84)
    # lime plaster: the fine grit of a scanned path, bleached, with a relief of its own (trowel marks, cracks, damp stains)
    rng = np.random.default_rng(4)

    def noise(f, seed=0):
        a = np.random.default_rng(seed).random((f, f))
        return np.asarray(Image.fromarray(np.tile(a, (3, 3)).astype('f4')).resize((3072, 3072), Image.BICUBIC))[1024:2048, 1024:2048]
    fbm = lambda f, s: sum(noise(f * 2 ** k, s + k) * .5 ** k for k in range(4)) / 1.875
    di = img(G2 + 'grass_path_3/1k/', 'diff', 1024) @ LUM
    grit = (di - soft(di, 12))
    st = np.clip((fbm(5, 1) - .5) * 3.2, -1, 1)
    c1 = np.abs(fbm(4, 9) - .5)
    crack = np.clip(1 - c1 / .006, 0, 1) * (noise(5, 30) > .55)
    hue = np.array([.60, .545, .455]) * (1 + .15 * st + .55 * grit)[..., None]
    hue = hue * (1 - .45 * crack[..., None])
    damp = np.clip((fbm(3, 20) - .52) * 5, 0, 1)[..., None]
    hue = hue * (1 - damp * np.array([.22, .26, .32]))
    H = fbm(14, 40) * .9 + grit * .5 - crack * .25
    gx, gy = (np.roll(H, 1, 1) - np.roll(H, -1, 1)) * 9, (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 9
    s = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1)
    save_layer('s5', grade(np.clip(hue, 0, 1), .27, .8, (1, .98, .93), 1.0), gx * s * .5 + .5, gy * s * .5 + .5, np.clip(.9 + .1 * grit, 0, 1), q=74, npx=512, nq=82)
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


def plants():
    A = np.zeros((2048, 2048, 4), 'f4')
    man = {}

    def put(key, t, x, y):
        h, w = t.shape[:2]
        A[y:y + h, x:x + w] = t
        man[key] = [x / 2048, y / 2048, w / 2048, h / 2048]
    fir = dict(mean=.030, sat=.75, tint=(.98, 1, .92), aof=.8, alpha=1.15)
    for k in range(3):
        put(f'fir{k}', tile(f'spray_fir_a_{k}', **fir), 512 * k, 0)
        put(f'broad{k}', tile(f'spray_broad_{k}', mean=.052, sat=.62, tint=(1.08, 1, .78), aof=.8, alpha=1.1), *((1536, 0), (0, 512), (512, 512))[k])
    for k in range(2):
        put(f'oak{k}', tile(f'spray_oak_{k}', mean=.055, sat=.62, tint=(1.05, 1, .9), aof=.8, alpha=1.1), 1024 + 512 * k, 512)
    put('shrubA', tile('shrub4', mean=.055, sat=.7, aof=.85, tint=(1, 1, .85)), 0, 1024)
    put('shrubB', tile('shrub2', mean=.06, sat=.8, aof=.7), 512, 1024)
    put('fern', tile('fern', mean=.05, sat=.8, aof=.8, tint=(1.05, 1, .9)), 1024, 1024)
    for k, n in enumerate(('weed0', 'weed1', 'dand0', 'dand1')):
        put(n, tile('ros_' + n, mean=.062, sat=.75, aof=.7, px=256), 1536 + 256 * (k % 2), 1024 + 256 * (k // 2))
    for k in range(4):
        put(f'grass{k}', tile(f'grass_{k}', mean=.085, sat=.62, aof=.45, tint=(1.10, 1, .80), alpha=1.6), 512 * k, 1536)
    u8(A).save(OUT + 'plants.webp', quality=80, method=6, exact=True, alpha_quality=80)
    json.dump(man, open(WORK + 'plants.json', 'w'))


def close_crown(t, seed):
    """Turn the open crown of a young fir into the closed cone of a grown spruce: tiers of drooping boughs are filled with
    dark needles, what sticks out of the cone near the top goes. Only this shape survives the small mip levels."""
    h, w = t.shape[:2]
    own = np.clip(t[..., 3], 0, 1)
    rng = np.random.default_rng(seed)
    rows = np.where(own.max(1) > .5)[0]
    top, foot = rows[0], int(.93 * h)
    ys, xs = np.mgrid[0:h, 0:w]
    m = own > .5
    c = np.array([np.median(np.where(r)[0]) if r.any() else w / 2 for r in m])
    k = np.polyfit(np.arange(top, foot), c[top:foot], 1)                       # the stem is nearly straight
    mid = np.polyval(k, np.arange(h))
    dx = xs - mid[:, None]
    reach = np.quantile(np.abs(dx)[m], .985)
    cone = np.clip((np.arange(h) - top) / (foot - top), 0, 1) ** .86 * reach * 1.04 + 1.5
    edge = []
    for s in range(2):                                                         # boughs: out and down, then back to the stem
        y, saw = float(top), np.zeros(h)
        while y < h:
            n = (13 + 26 * (y - top) / h) * rng.uniform(.75, 1.3)
            i = np.arange(max(0, int(y)), min(h, int(y + n)))
            saw[i] = (.70 + .34 * np.clip((i - y) / n, 0, 1) ** .8) * rng.uniform(.88, 1.1)
            y += n
        edge.append(saw * cone)
    e = np.where(dx < 0, edge[0][:, None], edge[1][:, None])
    fine = np.asarray(u8(rng.random((h // 5 + 1, w // 5 + 1))).resize((w, h), Image.BICUBIC)) / 255.
    fill = np.clip((e * (.80 + .22 * fine) - np.abs(dx)) / 2.5 + .5, 0, 1) * (ys < foot - 6 * fine)
    keep = np.clip((e * 1.16 + 5 - np.abs(dx)) / 3 + .5, 0, 1)
    keep = np.where(ys > top + .45 * (foot - top), 1, keep)
    base = dilate(t, 48)[..., :3]
    shade = .50 + .30 * np.roll(own, 5, 0) + .25 * fine
    out = t.copy()
    a = own * keep
    out[..., :3] = t[..., :3] * a[..., None] + base * shade[..., None] * (1 - a[..., None])
    out[..., 3] = np.maximum(t[..., 3] * keep, fill)
    return out


def forest():
    """Pictures of whole trees: colour + coverage, and their relief (view space normal xy, brightness of the depths)."""
    A, N = np.zeros((1024, 2048, 4), 'f4'), np.full((1024, 2048, 3), .5, 'f4')
    man = {}
    look = dict(fir_a=dict(mean=.027, sat=.7, tint=(.98, 1, .92)), fir_b=dict(mean=.027, sat=.7, tint=(.98, 1, .92)),
                broad=dict(mean=.045, sat=.58, tint=(1.08, 1, .8)), oak=dict(mean=.047, sat=.6, tint=(1.05, 1, .9)))
    x, y = 0, 0
    for name, views in (('fir_a', 3), ('fir_b', 3), ('broad', 3), ('oak', 2)):
        if name == 'broad':
            x, y = 0, 512
        for v in range(views):
            d = np.load(WORK + f'imp_{name}_{v}.npz')
            t = tile(f'imp_{name}_{v}', px=d['rgba'].shape[0], aof=.75, alpha=1.7 if 'fir' in name else 1.35, **look[name])
            h, w = t.shape[:2]
            if 'fir' in name:
                t = close_crown(t, 10 * v + len(name) + ord(name[-1]))
            A[y:y + h, x:x + w] = t
            n = dilate(np.concatenate([d['nor'] * .5 + .5, d['rgba'][..., 3:]], 2), 24)[..., :3]
            N[y:y + h, x:x + w] = n
            man.setdefault(name, []).append(dict(size=d['size'].tolist(), off=float(d['off']), rect=[x / 2048, y / 1024, w / 2048, h / 1024]))
            x += w
    u8(A).save(OUT + 'forest.webp', quality=78, method=6, exact=True, alpha_quality=75)
    u8(N).resize((1024, 512), Image.LANCZOS).save(OUT + 'forest_n.jpg', quality=78, subsampling=0, optimize=True)
    json.dump(man, open(WORK + 'forest.json', 'w'))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for f in (sys.argv[1:] or ['ground', 'solid', 'plants', 'forest', 'sky']):
        if f == 'sky':
            import world_sky
            world_sky.main()
        else:
            globals()[f]()
