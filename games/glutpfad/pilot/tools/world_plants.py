# Small plants: grass bunches, rosettes, shrubs and fern fronds baked to atlas tiles.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from world_common import *


def placed(pr, x=0, y=0, z=0, yaw=0, s=1.0, sy=1.0):
    c, n = np.cos(yaw), np.sin(yaw)
    P = pr['pos'] * [s, s * sy, s]
    return dict(pr, pos=np.stack([P[:, 0] * c + P[:, 2] * n + x, P[:, 1] + y, -P[:, 0] * n + P[:, 2] * c + z], 1))


KIT = {}


def kit(name):
    """Tufts of the grass scans by name: short, lush, tall, dry, seed, clover, flower."""
    if not KIT:
        A = read_gltf(NATURE2 + 'grass_medium_01/2k/grass_medium_01_2k.gltf')
        B = read_gltf(NATURE2 + 'grass_medium_02/2k/grass_medium_02_2k.gltf')
        C = read_gltf(NATURE2 + 'grass_bermuda_01/2k/grass_bermuda_01_2k.gltf')
        D = read_gltf(NATURE + 'celandine_01/1k/celandine_01_1k.gltf')
        E = read_gltf(NATURE2 + 'flower_heliophila/1k/flower_heliophila_1k.gltf')
        F = read_gltf(NATURE5 + 'shrub_03/1k/shrub_03_1k.gltf')
        has = lambda L, *w: [p for p in L if any(t in p['node'] for t in w)]
        KIT.update(short=has(A, 'small', 'mid'), lush=has(A, 'large', 'mid'), tall=has(A, 'tall'), dry=B[1:], seed=has(C, 'seedling'), clover=D, flower=E[1:], nettle=F)
    return KIT[name]


SPECIES = [                      # name, width of the tile (m), what grows in it: (kind, number, height in metres, spread)
    ('grass0', .70, [('lush', 22, .34, .8), ('short', 14, .24, 1), ('tall', 5, .46, .8)]),                      # fresh and thick
    ('grass1', .80, [('lush', 12, .30, .9), ('tall', 20, .60, .8), ('seed', 9, .62, .7)]),                      # high, with seed heads
    ('grass2', .75, [('dry', 16, .42, .8), ('tall', 7, .52, .8), ('seed', 7, .58, .7)]),                        # last year's
    ('grass3', .60, [('short', 30, .20, 1), ('dry', 4, .24, 1), ('lush', 6, .20, 1)]),                          # short turf
    ('clover', .55, [('clover', 15, .24, 1), ('short', 9, .20, 1)]),
    ('flower', .70, [('flower', 6, .42, .7), ('lush', 9, .26, .9), ('tall', 4, .44, .8)]),
    ('nettle', .80, [('nettle', 12, .58, .8), ('lush', 8, .22, .9)]),
    ('meadow', 1.6, [('lush', 60, .34, 1), ('tall', 44, .52, 1), ('dry', 20, .42, 1), ('seed', 10, .60, 1)]),    # a wide piece for the distance
]


def grass():
    for k, (name, W, parts) in enumerate(SPECIES):
        rng = np.random.default_rng(40 + k)
        prims = []
        for kind, n, tall, spread in parts:
            L = kit(kind)
            for i in range(n):
                p = L[rng.integers(len(L))]
                own = p['pos'][:, 1].max()
                u = rng.uniform(-1, 1)
                x, z = u * W * .40 * spread, rng.uniform(-.17, .17) * min(W, .9)
                edge = 1 - .45 * abs(u) ** 1.6
                s = tall * rng.uniform(.72, 1.1) * edge / own
                q = placed(p, 0, 0, 0, rng.uniform(0, 6.28), s, 1.0)
                a = rng.uniform(-.18, .18) + .16 * u                                   # tufts lean outwards
                X = q['pos']
                q['pos'] = np.stack([X[:, 0] + X[:, 1] * np.sin(a) + x, X[:, 1] * np.cos(a) - .012, X[:, 2] + z], 1)
                prims.append(q)
        c = np.array([0, W / 2 - .004, 0])
        r, u = np.array([1., 0, 0]), np.array([0, 1., 0])
        a = down(shoot(prims, 'albedo', c, r, u, W, W, 512 * 3, 6, key=0.012), 3)
        o = down(shoot(prims, 'ao', c, r, u, W, W, 512 * 2, 8, key=0.012, ao_dist=0.10), 2)[..., 0]
        np.savez_compressed(WORK + f'{name}.npz', rgba=a.astype('f4'), ao=o.astype('f4'), size=[W, W])
        print(name, 'cover', round(float((a[..., 3] > .5).mean()), 2), flush=True)


def litter():
    """Seen from above: fallen leaves, and twigs with bark and needles."""
    import world_trees as wt
    rng = np.random.default_rng(77)
    r, u = np.array([1., 0, 0]), np.array([0, 0, -1.])
    leaves = []
    for name, count, size in (('oak', 26, .055), ('elder', 26, .06), ('broad', 34, .045)):
        T, leaf, wood = wt.load(name)
        big = np.argsort(-leaf['cw'])[:4000]
        for i in rng.choice(big, count, replace=False):
            q = subset(leaf, leaf['tl'] == i)
            P = q['pos'] - q['pos'].mean(0)
            ev, vec = np.linalg.eigh(P.T @ P)
            P = P @ vec[:, [2, 0, 1]]                                                 # lies on its flat side
            P = P / np.abs(P).max() * size * rng.uniform(.7, 1.15)
            leaves.append((dict(q, pos=P), 1))
    twigs = [(p, 0) for p in read_gltf(NATURE + 'dry_branches_medium_01/1k/dry_branches_medium_01_1k.gltf')]
    for name, L, W, n in (('litter0', leaves, .8, 95), ('litter1', twigs * 6 + leaves[:20], .9, 30)):
        prims = []
        for k in range(n):
            p, flat = L[k % len(L)] if name == 'litter1' else L[rng.integers(len(L))]
            R = rng.uniform(0, 1) ** .6 * W * .40
            a = rng.uniform(0, 6.28)
            s = 1.0 if flat else rng.uniform(.18, .42)
            q = placed(p, R * np.cos(a), .004 + .002 * k, R * np.sin(a), rng.uniform(0, 6.28), s)
            prims.append(q)
        a = down(shoot(prims, 'albedo', np.array([0, .1, 0]), r, u, W, W, 512 * 3, 6, key=0.0), 3)
        o = down(shoot(prims, 'ao', np.array([0, .1, 0]), r, u, W, W, 512 * 2, 8, ao_dist=.04), 2)[..., 0]
        np.savez_compressed(WORK + f'{name}.npz', rgba=a.astype('f4'), ao=o.astype('f4'), size=[W, W])
        print(name, 'cover', round(float((a[..., 3] > .5).mean()), 2), flush=True)


def ivy(px=512):
    """A climbing mat: leaves of the celandine scan on a net of stems, seen flat."""
    D = read_gltf(NATURE + 'celandine_01/1k/celandine_01_1k.gltf')
    rng = np.random.default_rng(5)
    prims = []
    for k in range(120):
        p = D[(0, 1, 4)[rng.integers(3)]]
        x, y = rng.uniform(-.5, .5), rng.uniform(0, 1)
        if abs(x) > .46 * (1 - .75 * y ** 1.5):
            continue
        q = placed(p, 0, 0, 0, rng.uniform(0, 6.28), rng.uniform(.45, .75))
        X = q['pos'] - [0, .06, 0]
        prims.append(dict(q, pos=np.stack([X[:, 0] + x, -X[:, 2] + y + .02, X[:, 1] + rng.uniform(0, .04)], 1)))
    c, r, u = np.array([0, .54, 0]), np.array([1., 0, 0]), np.array([0, 1., 0])
    a = down(shoot(prims, 'albedo', c, r, u, 1.12, 1.12, px * 3, 6, key=0.012), 3)
    o = down(shoot(prims, 'ao', c, r, u, 1.12, 1.12, px * 2, 8, key=0.012, ao_dist=.06), 2)[..., 0]
    np.savez_compressed(WORK + 'ivy.npz', rgba=a.astype('f4'), ao=o.astype('f4'), size=[1.12, 1.12])


def rosettes():
    D = read_gltf(NATURE + 'dandelion_01/1k/dandelion_01_1k.gltf')
    W = read_gltf(NATURE5 + 'weed_plant_02/1k/weed_plant_02_1k.gltf')
    list_ = [('weed0', W[0], .17), ('weed1', W[1], .13), ('dand0', D[0], .14), ('dand1', D[2], .10)]
    for name, p, r in list_:
        mid = (p['pos'].max(0) + p['pos'].min(0)) / 2
        a = down(shoot([p], 'albedo', mid, np.array([1., 0, 0]), np.array([0, 0, -1.]), 2 * r, 2 * r, 768, 6, key=0.012), 3)
        o = shoot([p], 'ao', mid, np.array([1., 0, 0]), np.array([0, 0, -1.]), 2 * r, 2 * r, 256, 12, key=0.012, ao_dist=0.05)[..., 0]
        np.savez_compressed(WORK + f'ros_{name}.npz', rgba=a.astype('f4'), ao=o.astype('f4'), size=[2 * r, 2 * r])


def shrubs():
    for name, f, idx in (('shrub4', NATURE5 + 'shrub_04/1k/shrub_04_1k.gltf', None), ('shrub2', NATURE5 + 'shrub_02/1k/shrub_02_1k.gltf', 0)):
        P = read_gltf(f)
        p = P[idx or 0]
        if name == 'shrub4':                  # one mesh with four twigs side by side: overlay them into one dense twig
            lab = components(p['tri'], len(p['pos']))
            x = np.array([p['pos'][lab == k][:, 0].mean() for k in range(lab.max() + 1)])
            rng = np.random.default_rng(1)
            cut = np.quantile(p['pos'][:, 0], [0, 1])
            seg = np.clip(((x - cut[0]) / (cut[1] - cut[0]) * 4).astype(int), 0, 3)
            prims = []
            for s in range(4):
                q = subset(p, seg[lab[p['tri'][:, 0]]] == s)
                base = q['pos'][q['pos'][:, 1] < q['pos'][:, 1].min() + 0.02].mean(0)
                q['pos'] = q['pos'] - base
                for yaw, tilt in ((rng.uniform(0, 6), -.34 + .22 * s), (rng.uniform(0, 6), .3 - .2 * s)):
                    v = placed(q, 0, 0, 0, yaw)
                    c, n = np.cos(tilt), np.sin(tilt)
                    X = v['pos']
                    v['pos'] = np.stack([X[:, 0] * c + X[:, 1] * n + tilt * .06, -X[:, 0] * n + X[:, 1] * c, X[:, 2]], 1)
                    prims.append(v)
        else:
            prims = [placed(q, 0, 0, 0, a) for q, a in ((P[0], 0), (P[2], 1.2), (P[1], 2.4), (P[3], 3.9), (P[0], 4.8))]
            for q in prims:
                q['pos'] = q['pos'] - [np.median(q['pos'][:, 0]), 0, 0]
        X = np.concatenate([q['pos'] for q in prims])
        lo, hi = np.quantile(X, .002, 0), np.quantile(X, .998, 0)
        S = max(hi[0] - lo[0], hi[1]) * 1.03
        c = np.array([(lo[0] + hi[0]) / 2, S / 2, 0])
        r, u = np.array([1., 0, 0]), np.array([0, 1., 0])
        a = down(shoot(prims, 'albedo', c, r, u, S, S, 1536, 6), 3)
        o = shoot(prims, 'ao', c, r, u, S, S, 512, 12, ao_dist=S * .12)[..., 0]
        np.savez_compressed(WORK + f'{name}.npz', rgba=a.astype('f4'), ao=o.astype('f4'), size=[S, S])
        print(name, S, flush=True)


def fern(px=512):
    """The scan has lost its cut-out: rebuild a frond from one clean scanned leaflet, sized along the stem like the original."""
    from PIL import Image
    src = Image.open(CC0 + NATURE + 'fern_02/1k/textures/fern_02_diff_1k.jpg').convert('RGB')
    s = np.asarray(src).astype('f4') / 255
    tex = s[560:600, 60:240]                       # leaflet colours of the scan (row of leaflets), used as a colour source
    rng = np.random.default_rng(9)
    N = px * 3
    col, al = np.zeros((N, N, 3), 'f4'), np.zeros((N, N), 'f4')
    yy, xx = np.mgrid[0:N, 0:N] / N
    X, Y = (xx - .5) * 2, 1 - yy                  # X −1…1, Y 0 (stem) … 1 (tip)
    bend = lambda t: 0.05 * np.sin(t * 2.4)
    n = 30
    for k in range(n):
        t = 0.10 + 0.88 * (k / (n - 1)) ** 0.92
        L = 0.62 * np.sin(np.pi * min(1, (t * 0.86 + 0.16))) ** 0.8 * (1 - 0.35 * t) + 0.02
        for side in (-1, 1):
            ang = np.radians(rng.uniform(14, 24) + 22 * t)
            x0, y0 = bend(t), t + rng.uniform(-.004, .004) + (0.012 if side > 0 else 0)
            dx, dy = (X - x0) * side, (Y - y0) * 1.0
            u = (dx * np.cos(ang) + dy * 2 * np.sin(ang)) / L
            v = (-dx * np.sin(ang) + dy * 2 * np.cos(ang)) / L
            v = v + 0.10 * u * u
            wid = 0.030 / L * (1 - 0.2 * t) * 1.25
            prof = np.clip(1 - u, 0, 1) ** 0.55 * np.clip(u * 14, 0, 1) * wid * (1 + 0.16 * np.sin(u * 60))
            m = (u > 0) & (u < 1) & (np.abs(v) < prof)
            g = 0.75 + 0.5 * rng.random()
            c = np.array([.20, .285, .085]) * g + np.array([.10, .06, -.01]) * rng.random() ** 3
            shade = (0.72 + 0.28 * np.clip(np.abs(v) / np.maximum(prof, 1e-4), 0, 1) * np.where(v > 0, 1.1, .8)) * (0.72 + 0.4 * u)
            col[m] = (c * shade[..., None])[m]
            al[m] = 1
    st = np.abs(X - bend(Y)) < 0.011 * (1.15 - Y)
    st &= Y < .985
    col[st] = np.array([.30, .27, .13])
    al[st] = 1
    fine = np.asarray(Image.fromarray((rng.random((N // 4, N // 4)) * 255).astype('u1')).resize((N, N), 3)).astype('f4') / 255
    col *= (0.88 + 0.24 * fine)[..., None]
    a = down(np.concatenate([col, al[..., None]], 2), 3)
    np.savez_compressed(WORK + 'fern.npz', rgba=a.astype('f4'), ao=np.ones((px, px), 'f4') * (0.55 + 0.45 * np.linspace(1, 0, px)[:, None]), size=[1, 1])


if __name__ == '__main__':
    for f in (sys.argv[1:] or ['grass', 'rosettes', 'shrubs', 'fern', 'litter', 'ivy']):
        globals()[f]()
