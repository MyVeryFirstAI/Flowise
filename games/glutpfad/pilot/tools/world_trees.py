# Trees from scans of 0.7–2 million triangles: leafy sprays baked to cards, crowns rebuilt from those cards at the places the
# scan has foliage, decimated trunks, and pictures of the whole scan from eight sides for the far forest.
#   python -I world_trees.py sprays|impostors|build [tree]      (results: npz/png in WORK, joined by build_world.py)
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from world_common import *

FIR = NATURE2 + 'fir_tree_01/1k/fir_tree_01_1k.gltf'
TREES = {
    # scale: scan → game metres; r: radius of a spray in scan metres
    'fir_a': dict(file=FIR, node='_a_', scale=1.10, r=0.66, leaf='twig', seed=3),
    'fir_b': dict(file=FIR, node='_b_', scale=1.12, r=0.66, leaf='twig', seed=5),
    'fir_c': dict(file=FIR, node='_c_', scale=1.10, r=0.66, leaf='twig', seed=6),
    'broad': dict(file=NATURE5 + 'tree_small_02/1k/tree_small_02_1k.gltf', node='', scale=2.05, r=0.40, leaf='leaves', seed=7),
    'oak': dict(file=NATURE2 + 'island_tree_02/1k/island_tree_02_1k.gltf', node='', scale=2.35, r=0.42, leaf='leaves', seed=11),
    'elder': dict(file=NATURE2 + 'island_tree_01/1k/island_tree_01_1k.gltf', node='', scale=2.55, r=0.44, leaf='leaves', seed=13),
    # grown by world_grow.py, in game metres
    'birch': dict(grown=1, scale=1.0, r=0.80, seed=17), 'willow': dict(grown=1, scale=1.0, r=1.0, seed=19),
    'apple': dict(grown=1, scale=1.0, r=0.60, seed=23), 'pine': dict(grown=1, scale=1.0, r=0.72, seed=29),
}
ISLAND = NATURE2 + 'island_tree_02/1k/textures/island_tree_02_branches_diff_1k.jpg'
BARKS = dict(birch='grow_bark_birch.png', willow=ISLAND, apple=ISLAND, pine='polyhaven-textures-wood-3/pine_bark/1k/pine_bark_diff_1k.jpg')


def load(name):
    """Leaf primitive with per-component data and the list of wood primitives (cached)."""
    T = TREES[name]
    if T.get('grown'):
        d = np.load(WORK + f'grow_{name}.npz')
        bark = WORK + BARKS[name] if BARKS[name].startswith('grow') else CC0 + BARKS[name]
        leaf = dict(node=name, mat='leaves', pos=d['lpos'], nor=d['lnor'], uv=d['luv'], tri=d['ltri'], tex=dict(diff=WORK + f'grow_leaf_{name}.png'), lab=d['llab'])
        weigh(leaf)
        return T, leaf, [dict(node=name, mat='wood', pos=d['wpos'], nor=d['wnor'], uv=d['wuv'], tri=d['wtri'], tex=dict(diff=bark)),
                         dict(node=name, mat='wood', pos=d['tpos'], nor=d['tnor'], uv=d['tuv'], tri=d['ttri'], tex=dict(diff=CC0 + ISLAND))]
    f = WORK + name + '_scan.npz'
    pr = [p for p in read_gltf(T['file']) if T['node'] in p['node']]
    leaf = [p for p in pr if T['leaf'] in p['mat']][0]
    wood = [p for p in pr if T['leaf'] not in p['mat'] and 'dead' not in p['mat']]
    if os.path.exists(f):
        lab = np.load(f)['lab']
    else:
        lab = components(leaf['tri'], len(leaf['pos']))
        np.savez(f, lab=lab)
    leaf['lab'] = lab
    weigh(leaf)
    return T, leaf, wood


def weigh(leaf):
    """Area and centre of every leaf."""
    lab = leaf['lab']
    n = lab.max() + 1
    a = leaf['pos'][leaf['tri']]
    area = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1) / 2
    tl = lab[leaf['tri'][:, 0]]
    w = np.bincount(tl, area, n) + 1e-9
    leaf['cw'] = w
    leaf['cc'] = np.stack([np.bincount(tl, area * a.mean(1)[:, k], n) / w for k in range(3)], 1)
    leaf['tl'] = tl


def axis_of(wood, y):
    """Trunk centre line at height y: middle of the thickest wood."""
    P = np.concatenate([p['pos'] for p in wood])
    ys = np.linspace(P[:, 1].min(), P[:, 1].max(), 24)
    cs = np.array([np.median(P[np.abs(P[:, 1] - v) < 0.25][:, [0, 2]], 0) if (np.abs(P[:, 1] - v) < 0.25).any() else [np.nan] * 2 for v in ys])
    for k in range(2):
        b = np.isnan(cs[:, k])
        cs[b, k] = np.interp(ys[b], ys[~b], cs[~b, k])
    return np.stack([np.interp(y, ys, cs[:, 0]), np.asarray(y, float), np.interp(y, ys, cs[:, 1])], -1)


def frame_at(leaf, T, c, r, ax, conifer):
    """Local frame of the foliage around c: right, up (away from the trunk), normal; plus score data."""
    d = leaf['cc'] - c
    m = (d ** 2).sum(1) < r * r
    if m.sum() < 8:
        return None
    w = leaf['cw'][m]
    mu = (leaf['cc'][m] * w[:, None]).sum(0) / w.sum()
    q = leaf['cc'][m] - mu
    ev, vec = np.linalg.eigh((q * w[:, None]).T @ q / w.sum())
    n = vec[:, 0]
    if n[1] < 0:
        n = -n
    out = c - ax
    out[1] *= 0.6 if conifer else 1.0
    u = out - n * out.dot(n)
    if np.linalg.norm(u) < 1e-3:
        u = vec[:, 2]
    u = u / np.linalg.norm(u)
    return np.cross(u, n), u, n, m, np.sqrt(np.maximum(ev, 0)), w.sum()


def sprays(name, count, px=512):
    T, leaf, wood = load(name)
    conifer = name.startswith('fir')
    rng = np.random.default_rng(T['seed'])
    r = T['r']
    H = leaf['pos'][:, 1].max()
    cand = []
    for i in rng.choice(len(leaf['cc']), 900, p=leaf['cw'] / leaf['cw'].sum()):
        c = leaf['cc'][i]
        if c[1] > H * 0.93:
            continue
        ax = axis_of(wood, c[1])
        fr = frame_at(leaf, T, c, r, ax, conifer)
        if fr is None:
            continue
        rt, up, n, m, sd, w = fr
        q = (leaf['cc'][m] - c)
        gx, gy = q @ rt / r, q @ up / r
        hist = np.histogram2d(gx, gy, 9, [[-1, 1], [-1, 1]], weights=leaf['cw'][m])[0]
        g = (np.stack(np.meshgrid(np.linspace(-.9, .9, 9), np.linspace(-.9, .9, 9)), 0) ** 2).sum(0) < 0.95
        t = np.quantile(hist[g], 0.6) * 0.3 + 1e-9
        fill = (hist[g] > t).mean()
        cand.append((fill - 1.2 * sd[0] / r, i, c, rt, up, n, m))
    cand.sort(key=lambda t: -t[0])
    picked = []
    if not count:
        return
    for c in cand:
        if all(np.linalg.norm(c[2] - p[2]) > r * 1.6 for p in picked):
            picked.append(c)
        if len(picked) == count:
            break
    for k, (sc, i, c, rt, up, n, m) in enumerate(picked):
        lp = subset(leaf, m[leaf['tl']])
        ws = []
        for p in wood:
            cen = p['pos'][p['tri']].mean(1) - c
            thin = (cen ** 2).sum(1) < (r * 0.95) ** 2
            if 'branch' in p['mat'] or 'bark' in p['mat'] or p['mat'] == 'wood':
                if thin.any():
                    ws.append(subset(p, thin))
        prims = [dict(lp)] + ws
        a = shoot(prims, 'albedo', c, rt, up, 2 * r * 1.04, 2 * r * 1.04, px * 2, 6, 0.004 if not conifer else 0.0)
        o = shoot(prims, 'ao', c, rt, up, 2 * r * 1.04, 2 * r * 1.04, px, 12, 0.0, ao_dist=r * 0.5)
        a = down(a, 2)
        o = o[..., 0]
        np.savez_compressed(WORK + f'spray_{name}_{k}.npz', rgba=a.astype('f4'), ao=o.astype('f4'))
        print(name, k, 'score', round(sc, 2), 'cover', round(float((a[..., 3] > .5).mean()), 2), 'tris', len(lp['tri']), flush=True)


def impostors(name, views=4, w=256, h=512):
    T, leaf, wood = load(name)
    prims = [dict(leaf)] + wood
    P = np.concatenate([p['pos'] for p in prims])
    H = P[:, 1].max() + 0.05
    ax = axis_of(wood, 0.3)
    for v in range(views):
        a = v / views * 2 * np.pi          # the camera stands at (sin a, 0, cos a)
        rt, up = np.array([np.cos(a), 0, -np.sin(a)]), np.array([0., 1, 0])
        q = P[::7] @ rt
        lo, hi = q.min() - .04, q.max() + .04
        ww = max(hi - lo, H * w / h)
        hh = ww * h / w
        c = rt * (lo + hi) / 2 + np.array([0, hh / 2, 0])
        off = (lo + hi) / 2 - ax @ rt - 0       # picture centre relative to the trunk
        c = c + np.cross(rt, up) * (ax @ np.cross(rt, up))
        al = down(shoot(prims, 'albedo', c, rt, up, ww, hh, w * 2, 8, depth=12), 2)
        no = shoot(prims, 'normal', c, rt, up, ww, hh, w, 12, depth=12)
        ao = shoot(prims, 'ao', c, rt, up, ww, hh, w, 12, ao_dist=0.9, depth=12)
        wn = no[..., :3] * 2 - 1
        f = np.cross(rt, up)
        vn = np.stack([wn @ rt, wn @ up, wn @ f], -1)
        np.savez_compressed(WORK + f'imp_{name}_{v}.npz', rgba=al.astype('f4'), nor=vn.astype('f4'), ao=ao[..., 0].astype('f4'), size=np.array([ww, hh]) * T['scale'], off=off * T['scale'])
        print(name, v, 'cover', round(float((al[..., 3] > .5).mean()), 2), 'size', ww, hh, flush=True)


if __name__ == '__main__':
    what, names = sys.argv[1], sys.argv[2:] or list(TREES)
    os.makedirs(WORK, exist_ok=True)
    for n in names:
        if what == 'sprays':
            sprays(n, dict(fir_a=3, fir_b=1, fir_c=0, broad=3, oak=2, elder=2, birch=2, willow=0, apple=2, pine=2)[n])
        elif what == 'impostors':
            impostors(n, *dict(fir_a=(3, 192, 512), fir_b=(3, 208, 512), fir_c=(2, 240, 512), broad=(2, 304, 512), oak=(2, 432, 512), elder=(2, 432, 512), birch=(3, 256, 512), willow=(2, 512, 512), apple=(2, 512, 512), pine=(3, 208, 512))[n])
