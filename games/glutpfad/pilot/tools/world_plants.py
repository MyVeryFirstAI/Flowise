# Small plants: grass bunches, rosettes, shrubs and fern fronds baked to atlas tiles.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from world_common import *


def placed(pr, x=0, y=0, z=0, yaw=0, s=1.0, sy=1.0):
    c, n = np.cos(yaw), np.sin(yaw)
    P = pr['pos'] * [s, s * sy, s]
    return dict(pr, pos=np.stack([P[:, 0] * c + P[:, 2] * n + x, P[:, 1] + y, -P[:, 0] * n + P[:, 2] * c + z], 1))


def bunch(k, w, h, n, tall, rng):
    """A tangle of scanned tufts along a line, seen from the side."""
    A = read_gltf(NATURE2 + 'grass_medium_01/1k/grass_medium_01_1k.gltf')
    B = read_gltf(NATURE2 + 'grass_medium_02/1k/grass_medium_02_1k.gltf')
    low = [p for p in A if any(t in p['node'] for t in ('large', 'mid', 'small'))]
    high = [p for p in A if 'tall' in p['node']]
    out = []
    for i in range(n):
        u = rng.uniform(-1, 1)
        x, z = u * w * 0.36, rng.uniform(-.16, .16) * w
        edge = 1 - 0.55 * abs(u) ** 1.5
        r = rng.random()
        if r < 0.45:
            p, s = low[rng.integers(len(low))], rng.uniform(1.0, 1.5) * h / 0.36
        elif r < 0.45 + 0.22 * tall:
            p, s = high[rng.integers(len(high))], rng.uniform(0.8, 1.15) * h / 0.33
        else:
            p, s = B[rng.integers(1, len(B))], rng.uniform(0.7, 1.1) * h / 0.36
        out.append(placed(p, x, -0.01, z, rng.uniform(0, 6.28), s * edge * 0.95, rng.uniform(.9, 1.15)))
    return out


def grass():
    specs = [(0.62, 0.42, 26, .5), (0.62, 0.42, 22, 1.4), (0.62, 0.42, 30, .15), (0.62, 0.42, 15, .8)]
    for k, (w, h, n, tall) in enumerate(specs):
        rng = np.random.default_rng(40 + k)
        prims = bunch(k, w, h, n, tall, rng)
        c = np.array([0, h / 2 - 0.004, 0])
        r, u = np.array([1., 0, 0]), np.array([0, 1., 0])
        W = w * 1.0
        H = W * 0.5 if False else h
        px = 512
        a = down(shoot(prims, 'albedo', c, r, u, W, W, px * 3, 6, key=0.012), 3)
        o = down(shoot(prims, 'ao', c, r, u, W, W, px * 2, 8, key=0.012, ao_dist=0.10), 2)[..., 0]
        np.savez_compressed(WORK + f'grass_{k}.npz', rgba=a.astype('f4'), ao=o.astype('f4'), size=[W, W])
        print('grass', k, 'cover', round(float((a[..., 3] > .5).mean()), 2), flush=True)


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
    for f in (sys.argv[1:] or ['grass', 'rosettes', 'shrubs', 'fern']):
        globals()[f]()
