# Plants no scan exists for, built from single stalks and leaves and photographed into tiles of the atlas:
# hanging twigs of the willow, reeds, water lilies, heather, stubble, cut hay, meadow flowers.
#   python -I world_extra.py [name …]      → WORK/x_<name>.npz
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from world_common import *
import world_grow as G

TAU = 2 * np.pi
R, U = np.array([1., 0, 0]), np.array([0, 1., 0])
COL = dict(reed=((.045, .070, .022), (.150, .165, .060)), dry=((.16, .115, .055), (.36, .27, .14)), cob=((.045, .020, .009), (.085, .040, .017)), straw=((.20, .145, .060), (.46, .35, .165)),
           plume=((.10, .075, .060), (.26, .20, .16)), stem=((.040, .065, .020), (.090, .115, .036)), white=((.55, .55, .52), (.80, .80, .76)), yellow=((.50, .30, .02), (.75, .50, .04)),
           heath=((.13, .035, .085), (.34, .11, .24)), heathleaf=((.035, .046, .018), (.085, .085, .035)), pad=((.028, .060, .016), (.075, .115, .032)), padold=((.12, .10, .03), (.24, .15, .04)),
           wood=((.05, .035, .022), (.10, .075, .05)), red=((.30, .02, .012), (.55, .06, .03)))
KEYS = list(COL)


def palette():
    """One strip per colour, light upwards, with veins along it."""
    rng = np.random.default_rng(3)
    o = np.zeros((256, 32 * len(KEYS), 3), 'f4')
    for k, n in enumerate(KEYS):
        lo, hi = map(np.array, COL[n])
        t = np.linspace(1, 0, 256)[:, None, None]
        f = np.asarray(Image.fromarray(rng.random((18, 12)).astype('f4')).resize((32, 256), Image.BICUBIC))[..., None]
        o[:, k * 32:(k + 1) * 32] = (lo * (1 - t) + hi * t) * (.7 + .6 * f)
    Image.fromarray((np.clip(G.srgb(np.clip(o, 0, 1)), 0, 1) * 255).astype('u1')).save(WORK + 'x_palette.png')


class Build:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.v, self.n, self.u, self.t, self.at = [], [], [], [], 0

    def strip(self, P, side, w, key, t0=0.0, t1=1.0, fold=0.0):
        """Ribbon along the points P; w: its half width at each point."""
        P, w = np.asarray(P, float), np.asarray(w, float)
        side = np.asarray(side, float) / np.linalg.norm(side)
        k = KEYS.index(key)
        m = len(P)
        x = (k + .5 + .42 * np.array([-1, 0, 1])) / len(KEYS)
        n = np.cross(side, P[-1] - P[0])
        n = n / (np.linalg.norm(n) + 1e-9)
        V = np.concatenate([P[:, None] + side * w[:, None, None] * e + n * (abs(e) * fold * w[:, None, None]) for e in (-1, 0, 1)], 1).reshape(-1, 3)
        q = np.linspace(t0, t1, m)
        jit = self.rng.uniform(-.12, .12)
        uv = np.stack([np.tile(x, m), 1 - np.clip(np.repeat(q, 3) + jit, .02, .98)], 1)
        T = [t for i in range(m - 1) for j in range(2) for t in ([i * 3 + j, i * 3 + j + 1, i * 3 + j + 4], [i * 3 + j, i * 3 + j + 4, i * 3 + j + 3])]
        self.v.append(V); self.n.append(np.tile(n, (len(V), 1))); self.u.append(uv); self.t.append(np.array(T) + self.at)
        self.at += len(V)

    def rod(self, P, w, key, t0=0., t1=1.):
        d = np.asarray(P[-1], float) - np.asarray(P[0], float)
        a = np.cross(d, (0, 0, 1.) if abs(d[2]) < .9 * np.linalg.norm(d) else (1., 0, 0))
        b = np.cross(d, a)
        for s in (a, b):
            self.strip(P, s, w, key, t0, t1)

    def done(self):
        return dict(node='x', mat='leaves', pos=np.concatenate(self.v), nor=np.concatenate(self.n), uv=np.concatenate(self.u), tri=np.concatenate(self.t), tex=dict(diff=WORK + 'x_palette.png'))


def bent(p, d, L, bend, n=7, droop=0.0):
    d = np.asarray(d, float) / np.linalg.norm(d)
    t = np.linspace(0, 1, n)[:, None]
    return np.asarray(p) + d * L * t + np.asarray(bend) * L * t ** 2 + np.array([0, -droop * L, 0]) * t ** 3


def picture(name, prims, W, up=True, ao=.10, c=None):
    c = np.array([0, W / 2 - .004, 0]) if c is None else np.array(c, float)
    u = U if up else np.array([0, 0, -1.])
    a = down(shoot(prims, 'albedo', c, R, u, W, W, 512 * 3, 6, key=0.0), 3)
    o = down(shoot(prims, 'ao', c, R, u, W, W, 512 * 2, 8, key=0.0, ao_dist=ao), 2)[..., 0]
    np.savez_compressed(WORK + f'x_{name}.npz', rgba=a.astype('f4'), ao=o.astype('f4'), size=[W, W])
    print(name, 'cover', round(float((a[..., 3] > .5).mean()), 2), flush=True)


def willow(k):
    T = G.Tree(100 + k)
    rng = T.rng
    for i in range(34):
        x = rng.uniform(-.60, .60)
        L = 1.42 * rng.uniform(.45, 1) * (1 - .45 * abs(x / .6) ** 3)
        C, D = T.limb((x * .72, 1.49, rng.uniform(-.14, .14)), np.array([x * .35 + rng.normal(0, .10), -1, rng.normal(0, .1)]), L, .0045, .0012, 12, 4, (0, -1.2, 0), .10)
        G.leafy(T, C, D, 34, .115, .019, 1.5, (0, 14), .02)
    P, N, V, F, lab = G.leaf_mesh(T, False)
    w, n, u, f = G.tubes(T.tubes)
    picture(f'willow{k}', [dict(node='l', mat='leaves', pos=P, nor=N, uv=V, tri=F, tex=dict(diff=WORK + 'grow_leaf_willow.png')), dict(node='w', mat='wood', pos=w, nor=n, uv=u, tri=f, tex=dict(diff=CC0 + NATURE2 + 'island_tree_02/1k/textures/island_tree_02_branches_diff_1k.jpg'))], 1.5, ao=.16)


def reed(k):
    B = Build(200 + k)
    rng = B.rng
    W = 1.9
    for i in range(58 if k == 0 else 26):                                       # long blades from one stool
        x = rng.normal(0, .26)
        x = np.clip(x, -.6, .6)
        L = rng.uniform(.75, 1.55) if k == 0 else rng.uniform(.4, 1.0)
        d = [x * .32 + rng.normal(0, .09), 1, rng.normal(0, .12)]
        P = bent([x, 0, rng.uniform(-.2, .2)], d, L, [np.sign(d[0]) * rng.uniform(0, .30) ** 1.4, -.05, 0], 9, rng.uniform(0, .22) if rng.random() < .35 else 0)
        t = np.linspace(0, 1, 9)
        a = rng.uniform(0, TAU)
        B.strip(P, [np.cos(a), 0, np.sin(a)], .0095 * rng.uniform(.8, 1.2) * np.clip(np.minimum(1, 4 * (1 - t)), .03, 1), 'dry' if rng.random() < .30 else 'reed', .0, 1, .4)
    for i in range(6 if k == 0 else 20):
        x = np.clip(rng.normal(0, .30), -.55, .55)
        if k == 0:                                                              # bulrush: a brown cob near the end of a bare stalk
            L = rng.uniform(1.25, 1.75)
            P = bent([x, 0, rng.uniform(-.15, .15)], [x * .22 + rng.normal(0, .05), 1, 0], L, [rng.normal(0, .05), 0, 0], 9)
            B.rod(P, np.full(9, .0042), 'dry' if rng.random() < .5 else 'reed')
            t = np.linspace(.80, .93, 7)
            Q = np.array([[np.interp(v, np.linspace(0, 1, 9), P[:, j]) for j in range(3)] for v in t])
            for a in range(3):
                B.strip(Q, [np.cos(a * TAU / 6), 0, np.sin(a * TAU / 6)], .0165 * np.array([.55, .95, 1, 1, 1, .95, .5]), 'cob', .3, .9)
        else:                                                                   # common reed: leaves along the stalk, a feathery plume
            L = rng.uniform(1.15, 1.78)
            lean = x * .22 + rng.normal(0, .06)
            P = bent([x, 0, rng.uniform(-.2, .2)], [lean, 1, rng.normal(0, .06)], L, [rng.normal(.03, .06), 0, 0], 10)
            old = 'dry' if rng.random() < .55 else 'reed'
            B.rod(P, np.linspace(.0045, .002, 10), old)
            for j in range(9):
                v = .14 + .66 * j / 9
                q = np.array([np.interp(v, np.linspace(0, 1, 10), P[:, i2]) for i2 in range(3)])
                s = 1 if j % 2 else -1
                Lf = rng.uniform(.22, .42)
                D2 = bent(q, [s * .75, .9, rng.normal(0, .5)], Lf, [s * .25, -.25, 0], 6, .35)
                B.strip(D2, [-.6 * s, .5, .6], .009 * np.array([.6, 1, 1, .8, .45, .05]), old, 0, 1, .3)
            tip = P[-1]
            for j in range(46):
                v = rng.uniform(0, 1)
                q = tip - np.array([lean * .3, 1, 0]) * v * .24
                s = rng.choice([-1, 1])
                B.strip(bent(q, [s * rng.uniform(.2, .7) + .2, .8, rng.normal(0, .4)], rng.uniform(.05, .12) * (.5 + v * .7), [.25, -.4, 0], 4, .3), [1, .2, .6], [.0014, .004, .0045, .0008], 'plume')
    picture(f'reed{k}', [B.done()], W)


def lily():
    B = Build(300)
    rng = B.rng
    spots = []
    for i in range(400):
        r = rng.uniform(.07, .15)
        a, q = rng.uniform(0, TAU), .44 * np.sqrt(rng.random())
        c = np.array([np.cos(a) * q, np.sin(a) * q])
        if np.hypot(*c) + r < .46 and all(np.hypot(*(c - s[0])) > (r + s[1]) * .90 for s in spots):
            spots.append((c, r))
    for i, (c, r) in enumerate(spots):
        cut, y = rng.uniform(0, TAU), .004 + .003 * i
        key = 'padold' if rng.random() < .22 else 'pad'
        for j in range(22):
            a0, a1 = (cut + .16 + (TAU - .32) * (j + e) / 22 for e in (0, 1))
            am = (a0 + a1) / 2
            rim = r * (1 + .03 * np.sin(5 * am + i))
            P = [np.array([c[0], y, c[1]]) + np.array([np.cos(am), 0, np.sin(am)]) * rim * t + np.array([0, .010 * t ** 6, 0]) for t in (0.02, .35, .7, .93, 1)]
            B.strip(P, [-np.sin(am), 0, np.cos(am)], np.array([.02, .35, .7, .93, .99]) * rim * np.tan((a1 - a0) / 2) * 1.05, key, .25, .8 + .15 * (j % 2))
    for c, r in spots[1:3]:
        o = np.array([c[0] + r * .9, .05, c[1]])
        for ring, n, L, el in ((0, 9, .062, .35), (1, 8, .052, .8), (2, 6, .038, 1.2)):
            for j in range(n):
                a = (j + ring * .5) / n * TAU
                d = np.array([np.cos(a) * np.cos(el), np.sin(el), np.sin(a) * np.cos(el)])
                B.strip([o + d * L * t for t in (0, .35, .7, 1)], [-np.sin(a), 0, np.cos(a)], [.005, .012, .011, .002], 'white', .2, 1, .3)
        for j in range(16):
            a = rng.uniform(0, TAU)
            B.strip([o + [0, .035, 0], o + [np.cos(a) * .014, .055, np.sin(a) * .014]], [1, 0, .3], [.003, .003], 'yellow')
    picture('lily', [B.done()], .96, False, .05, (0, .1, 0))


def heather():
    B = Build(400)
    rng = B.rng
    for i in range(190):
        x = np.clip(rng.normal(0, .15), -.32, .32)
        L = rng.uniform(.18, .44) * (1 - .8 * abs(x))
        P = bent([x * .6, 0, rng.uniform(-.12, .12)], [x * 2.2 + rng.normal(0, .15), 1, rng.normal(0, .3)], L, [rng.normal(0, .12), .1, 0], 8)
        B.rod(P, np.linspace(.0024, .001, 8), 'wood')
        bloom = rng.random() < .8
        for j in range(int(L * 260)):
            v = rng.uniform(.18, 1)
            q = np.array([np.interp(v, np.linspace(0, 1, 8), P[:, k]) for k in range(3)])
            a = rng.uniform(0, TAU)
            f = bloom and v > .42
            d = np.array([np.cos(a), .9 if not f else .35, np.sin(a)])
            l = .013 if not f else .0095
            B.strip([q, q + d * l * .5, q + d * l], [-np.sin(a), 0, np.cos(a)], [.0010, .0026 if not f else .0048, .0008 if not f else .0024], 'heath' if f else 'heathleaf', rng.uniform(0, .5), 1)
    picture('heather', [B.done()], .80, ao=.06)


def stubble():
    B = Build(500)
    rng = B.rng
    for i in range(170):
        x = rng.uniform(-.40, .40)
        L = rng.uniform(.06, .17) * (1.5 if rng.random() < .06 else 1)
        P = bent([x, 0, rng.uniform(-.06, .06)], [rng.normal(0, .16), 1, rng.normal(0, .2)], L, [rng.normal(0, .06), 0, 0], 4)
        B.rod(P, np.full(4, rng.uniform(.0018, .0030)), 'straw', rng.uniform(0, .3), rng.uniform(.6, 1))
    for i in range(26):
        x = rng.uniform(-.38, .38)
        B.strip(bent([x, .0, rng.uniform(-.05, .05)], [rng.normal(0, .6), 1, 0], rng.uniform(.05, .16), [rng.normal(0, .3), -.3, 0], 5, .3), [1, 0, .4], [.003, .004, .003, .002, .0005], 'reed')
    picture('stubble', [B.done()], .86, ao=.05)


def straw():
    """Cut hay seen from above: stalks that mostly lie one way, frayed at both sides."""
    B = Build(600)
    rng = B.rng
    for i in range(2300):
        z = rng.normal(0, .15)
        x = rng.uniform(-.47, .47)
        a = rng.normal(0, .42)
        L = rng.uniform(.10, .34) * (1 - min(.7, abs(z) * 1.5))
        y = rng.uniform(0, .09) * np.exp(-(z / .2) ** 2) + .002
        d = np.array([np.cos(a), rng.normal(0, .06), np.sin(a)])
        x = np.clip(x, -.46 + L / 2, .46 - L / 2)
        p = np.array([x, y, z]) - d * L / 2
        P = bent(p, d, L, [0, 0, rng.normal(0, .25)], 5)
        w = rng.uniform(.0011, .0030)
        if rng.random() < .3:
            B.strip(P, [d[2], .3, -d[0]], w * 1.8 * np.array([.5, 1, 1, .8, .2]), 'reed' if rng.random() < .28 else 'dry', 0, 1)
        else:
            B.strip(P, [d[2], .0, -d[0]], np.full(5, w), 'straw', rng.uniform(0, .5), rng.uniform(.5, 1))
    picture('straw', [B.done()], .96, False, .03, (0, .2, 0))


def bloom():
    """Ox-eye daisies, yellow hawkbit and a few poppies between fine grass."""
    B = Build(700)
    rng = B.rng
    for i in range(110):
        x = np.clip(rng.normal(0, .2), -.36, .36)
        t = rng.random()
        P = bent([x, 0, rng.uniform(-.15, .15)], [x * .5 + rng.normal(0, .18), 1, rng.normal(0, .2)], rng.uniform(.16, .40), [rng.normal(0, .25), -.1, 0], 7, .2)
        B.strip(P, [1, 0, rng.normal(0, 1)], .0034 * np.array([.8, 1, 1, .9, .7, .4, .05]), 'dry' if t < .2 else 'stem', 0, 1, .3)
    for i in range(24):
        x = np.clip(rng.normal(0, .2), -.33, .33)
        P = bent([x, 0, rng.uniform(-.15, .15)], [x * .45 + rng.normal(0, .1), 1, rng.normal(0, .15)], rng.uniform(.28, .56), [rng.normal(0, .1), 0, 0], 7)
        B.rod(P, np.full(7, .0016), 'stem')
        o, kind = P[-1], rng.choice(['white', 'white', 'yellow', 'yellow', 'red'], p=[.3, .2, .2, .18, .12])
        n = np.array([rng.normal(0, .35), .75, .75 + rng.normal(0, .3)])
        n /= np.linalg.norm(n)
        e = np.cross(n, (1, 0, 0)); e /= np.linalg.norm(e); f = np.cross(n, e)
        m, L, w = dict(white=(17, .021, .0032), yellow=(20, .014, .0028), red=(5, .024, .013))[kind]
        for j in range(m):
            a = j / m * TAU + rng.normal(0, .05)
            d = e * np.cos(a) + f * np.sin(a) + n * (.12 if kind != 'red' else .45)
            B.strip([o + d * L * t for t in (.1, .5, .85, 1)], -e * np.sin(a) + f * np.cos(a), w * np.array([.5, 1, 1, .4]), kind, .2, 1)
        if kind != 'yellow':
            for j in range(9):
                a = rng.uniform(0, TAU)
                B.strip([o + n * .003, o + n * .006 + (e * np.cos(a) + f * np.sin(a)) * .0055], np.cross(n, e * np.cos(a) + f * np.sin(a)), [.003, .003], 'yellow' if kind == 'white' else 'wood')
    picture('bloom', [B.done()], .74, ao=.06)


ALL = dict(willow0=lambda: willow(0), willow1=lambda: willow(1), reed0=lambda: reed(0), reed1=lambda: reed(1), lily=lily, heather=heather, stubble=stubble, straw=straw, bloom=bloom)
if __name__ == '__main__':
    palette()
    for n in sys.argv[1:] or ALL:
        ALL[n]()
