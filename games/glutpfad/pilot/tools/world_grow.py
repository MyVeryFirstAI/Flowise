# Trees that no scan exists for, grown here: birch, willow, apple and pine. Limbs follow simple rules (reach and lean by height, a pull up or down,
# finer twigs along each limb) and carry single leaves; the result has the form of a scan and goes the same way (sprays, pictures, cards).
#   python -I world_grow.py [birch|willow|apple|pine …]      → WORK/grow_<name>.npz, textures grow_leaf_<name>.png and grow_bark_<name>.png
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageFilter
from world_common import *

TAU = 2 * np.pi
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)


def rot(v, axis, a):
    axis = axis / np.linalg.norm(axis)
    return v * np.cos(a) + np.cross(axis, v) * np.sin(a) + axis * axis.dot(v) * (1 - np.cos(a))


class Tree:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.tubes, self.leaves = [], []                         # (points, radii, sides) · (place, along, normal, length, width, tile)

    def limb(self, p, d, L, r0, r1, n, sides, pull=(0, 0, 0), wob=.12, keep=True):
        """A bent limb from p towards d. Returns points and directions."""
        P, D, step = [np.asarray(p, float)], [], L / n
        d = d / np.linalg.norm(d)
        for k in range(n):
            d = d + np.asarray(pull) * step + self.rng.normal(0, wob, 3) * np.sqrt(step) * .6
            d = d / np.linalg.norm(d)
            D.append(d)
            P.append(P[-1] + d * step)
        D.append(d)
        P, D = np.array(P), np.array(D)
        if keep:
            self.tubes.append((P, r0 + (r1 - r0) * np.linspace(0, 1, n + 1) ** .8, sides))
        return P, D

    def along(self, P, D, t):
        x = t * (len(P) - 1)
        i = min(int(x), len(P) - 2)
        return P[i] + (P[i + 1] - P[i]) * (x - i), D[i]

    def leaf(self, p, d, n, L, W, tile):
        self.leaves.append(np.concatenate([p, d, n, [L, W, tile]]))


def side_dir(rng, d, a, spread):
    """Direction that leaves d by the angle `spread`, turned by a around it."""
    q = np.cross(d, (0, 1, 0) if abs(d[1]) < .95 else (1, 0, 0))
    q = rot(q / np.linalg.norm(q), d, a)
    return d * np.cos(spread) + q * np.sin(spread)


def leafy(T, P, D, per_m, L, W, hang, tiles, t0=.1):
    rng = T.rng
    length = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
    for t in np.linspace(t0, 1, max(2, int(per_m * length))):
        p, d = T.along(P, D, min(t, .999))
        o = side_dir(rng, d, rng.uniform(0, TAU), rng.uniform(.6, 1.3))
        a = o + np.array([0, -hang, 0]) + rng.normal(0, .25, 3)
        a /= np.linalg.norm(a)
        n = np.cross(a, rng.normal(0, 1, 3))
        n = n / np.linalg.norm(n) + np.array([0, .9, 0])
        n -= a * n.dot(a)
        T.leaf(p + a * L * .25, a, n / max(np.linalg.norm(n), 1e-6), L * rng.uniform(.7, 1.15), W * rng.uniform(.8, 1.15), rng.integers(*tiles))


def birch():
    T = Tree(21)
    rng = T.rng
    H = 11.0
    trunk, D = T.limb((0, -.1, 0), np.array([.03, 1, .02]), H, .150, .012, 22, 14, (0, .02, 0), .05)
    n = 58
    for k in range(n):
        t = .20 + .78 * (k / (n - 1)) ** .92
        p, d = T.along(trunk, D, t)
        up = .72 + .50 * t                                       # angle above the horizon
        a = k * 2.399 + rng.uniform(-.5, .5)
        L = (2.65 * np.sin(np.pi * min(1, (t - .10) * .98)) ** .75 * (1 - .40 * t) + .30) * rng.uniform(.75, 1.15)
        o = np.array([np.cos(a) * np.cos(up), np.sin(up), np.sin(a) * np.cos(up)])
        B, BD = T.limb(p, o, L, .030 * (1.15 - t) + .007, .005, 9, 6, (0, -.42, 0), .16)
        for j in range(int(5 + L * 5.5)):
            s = rng.uniform(.15, 1) ** .85
            q, e = T.along(B, BD, min(s, .99))
            w = side_dir(rng, e, rng.uniform(0, TAU), rng.uniform(.5, 1.1)) + np.array([0, .1, 0])
            C, CD = T.limb(q, w, rng.uniform(.45, 1.15) * (1.2 - .4 * s), .0055, .002, 7, 4, (0, -1.7, 0), .22)      # fine twigs hang down
            leafy(T, C, CD, 30, .062, .046, .5, (0, 14))
            for m in range(3):
                q2, e2 = T.along(C, CD, rng.uniform(.2, .8))
                F, FD = T.limb(q2, side_dir(rng, e2, rng.uniform(0, TAU), .7), rng.uniform(.18, .5), .0028, .0015, 4, 3, (0, -2.4, 0), .2)
                leafy(T, F, FD, 36, .058, .043, .6, (0, 14))
    return T


def willow():
    T = Tree(37)
    rng = T.rng
    trunk, D = T.limb((0, -.15, 0), np.array([.12, 1, .05]), 2.9, .50, .36, 8, 16, (0, .1, 0), .16)
    limbs = []
    for k in range(7):
        a, up = k * TAU / 7 + rng.uniform(-.35, .35), rng.uniform(.85, 1.25) if k % 3 else 1.35
        p, d = T.along(trunk, D, rng.uniform(.72, .99))
        o = np.array([np.cos(a) * np.cos(up), np.sin(up), np.sin(a) * np.cos(up)])
        limbs.append(T.limb(p, o, rng.uniform(4.2, 5.4), .20, .045, 12, 9, (0, -.10, 0), .16))
    arms = []
    for P, Dd in limbs:
        for j in range(9):
            q, e = T.along(P, Dd, rng.uniform(.30, .99))
            w = side_dir(rng, e, rng.uniform(0, TAU), rng.uniform(.5, 1.0)) + np.array([0, .25, 0])
            arms.append(T.limb(q, w, rng.uniform(1.2, 2.9), .035, .010, 8, 6, (0, -.42, 0), .15))
    for P, Dd in arms + limbs:
        for j in range(12):
            q, e = T.along(P, Dd, rng.uniform(.22, .995))
            w = e * .8 + rng.normal(0, .5, 3) + np.array([0, .2, 0])
            L = rng.uniform(1.3, 3.7)
            L = min(L, max(.6, q[1] - rng.uniform(.5, 1.7)))
            C, CD = T.limb(q, w, L, .0060, .002, 10, 4, (0, -3.2, 0), .10)
            leafy(T, C, CD, 34, .125, .024, 1.6, (0, 14), .04)
    return T


def apple():
    T = Tree(53)
    rng = T.rng
    trunk, D = T.limb((0, -.1, 0), np.array([.16, 1, -.08]), 1.55, .190, .15, 7, 14, (0, -.05, 0), .22)
    main = []
    for k in range(8):
        a, up = k * TAU / 8 * 2.6 + rng.uniform(-.3, .3), rng.uniform(.45, 1.25)
        p, d = T.along(trunk, D, rng.uniform(.80, .99))
        main.append(T.limb(p, np.array([np.cos(a) * np.cos(up), np.sin(up), np.sin(a) * np.cos(up)]), rng.uniform(1.6, 2.2), .090, .020, 10, 8, (0, .20, 0), .30))
    for P, Dd in list(main):
        for j in range(11):
            q, e = T.along(P, Dd, rng.uniform(.25, .99))
            B, BD = T.limb(q, side_dir(rng, e, rng.uniform(0, TAU), rng.uniform(.6, 1.2)) + np.array([0, .3, 0]), rng.uniform(.6, 1.35), .022, .006, 7, 5, (0, .05, 0), .38)
            for m in range(12):
                q2, e2 = T.along(B, BD, rng.uniform(.12, .99))
                C, CD = T.limb(q2, side_dir(rng, e2, rng.uniform(0, TAU), rng.uniform(.5, 1.2)), rng.uniform(.2, .55), .0045, .002, 4, 4, (0, .1, 0), .35)
                leafy(T, C, CD, 60, .088, .050, .15, (0, 14))
                if rng.random() < .07:
                    T.leaf(C[-1] + np.array([0, -.05, 0]), np.array([0, -1., 0]), np.array([1., 0, 0]), .066, .066, 15)      # an apple: see leaf_mesh
    return T


def pine():
    T = Tree(71)
    rng = T.rng
    H = 15.0
    trunk, D = T.limb((0, -.1, 0), np.array([.02, 1, .03]), H, .27, .045, 22, 14, (0, .03, 0), .07)
    for k in range(46):
        t = .40 + .59 * (k / 45) ** .85
        p, d = T.along(trunk, D, t)
        a, up = k * 2.399 + rng.uniform(-.6, .6), rng.uniform(.0, .45) + .55 * t ** 3
        L = (3.3 * (1.10 - t) ** .5 + .35) * rng.uniform(.55, 1.12)
        o = np.array([np.cos(a) * np.cos(up), np.sin(up), np.sin(a) * np.cos(up)])
        B, BD = T.limb(p, o, L, .038 * (1.35 - t) + .010, .007, 9, 7, (0, .22, 0), .26)
        for j in range(int(9 + L * 9)):
            s = 1 - .74 * rng.random() ** 1.3
            q, e = T.along(B, BD, min(s, .99))
            C, CD = T.limb(q, side_dir(rng, e, rng.uniform(0, TAU), rng.uniform(.5, 1.1)) + np.array([0, .35, 0]), rng.uniform(.30, .85), .008, .003, 5, 4, (0, .7, 0), .3)
            for m in range(7):                                   # brushes of needles at the ends of the twigs
                q2, e2 = T.along(C, CD, rng.uniform(.25, .99))
                e2 = side_dir(rng, e2, rng.uniform(0, TAU), rng.uniform(.1, .8)) + np.array([0, .3, 0])
                e2 /= np.linalg.norm(e2)
                for i in range(26):
                    n = side_dir(rng, e2, rng.uniform(0, TAU), rng.uniform(.35, 1.25))
                    f = np.cross(n, rng.normal(0, 1, 3))
                    T.leaf(q2 + e2 * rng.uniform(-.07, .09), n, f / np.linalg.norm(f), .15 * rng.uniform(.75, 1.15), .0062, rng.integers(0, 14))
    return T


def leaf_mesh(T, needle):
    """All leaves as small folded polygons; an apple (tile 15) is a round of six."""
    A = np.array(T.leaves)
    ap = A[:, 11] == 15
    out = []
    shape = np.array([(0, 0), (-.34, .16), (.34, .16), (-.5, .42), (.5, .42), (-.30, .74), (.30, .74), (0, 1)]) if not needle else np.array([(-.5, 0), (.5, 0), (0, 1)])
    tri = np.array([(0, 2, 1), (1, 2, 4), (1, 4, 3), (3, 4, 6), (3, 6, 5), (5, 6, 7)]) if not needle else np.array([(0, 1, 2)])
    for B, s, t in ((A[~ap], shape, tri), (A[ap], np.array([(0, 0), (-.40, .16), (.40, .16), (-.5, .5), (.5, .5), (-.38, .86), (.38, .86), (0, 1)]), tri)):
        if not len(B):
            continue
        n = len(B)
        for turn in ((0,) if B is not A and B[0, 11] != 15 else (0, TAU / 6, TAU / 3)):
            p, d, nn, L, W = B[:, :3], B[:, 3:6], B[:, 6:9], B[:, 9:10], B[:, 10:11]
            r = np.cross(d, nn)
            r2, n2 = r * np.cos(turn) + nn * np.sin(turn), nn * np.cos(turn) - r * np.sin(turn)
            P = p[:, None] + d[:, None] * (s[None, :, 1:] * L[:, None]) + r2[:, None] * (s[None, :, :1] * W[:, None]) - n2[:, None] * (np.abs(s[None, :, :1]) * W[:, None] * -.25)
            k = B[:, 11].astype(int)
            uv = np.stack([(k % 4)[:, None] / 4 + (s[None, :, 0] * .9 + .5) / 4, (k // 4)[:, None] / 4 + (1 - s[None, :, 1] * .94 - .03) / 4], 2)
            N = np.repeat(n2[:, None], len(s), 1)
            out.append((P.reshape(-1, 3), N.reshape(-1, 3), uv.reshape(-1, 2), (t[None] + np.arange(n)[:, None, None] * len(s)).reshape(-1, 3), np.repeat(np.arange(n), len(s))))
    at, lab, R = 0, 0, [[], [], [], [], []]
    for q in out:
        for i, v in enumerate(q):
            R[i].append(v + (at if i == 3 else lab if i == 4 else 0))
        at += len(q[0])
        lab += q[4].max() + 1
    return [np.concatenate(x) for x in R]


def tubes(L, tex=1.0, less=1.0):
    P, N, U, F, at = [], [], [], [], 0
    for pts, rad, sides in L:
        m = max(3, int(round(sides * less)))
        t = np.gradient(pts, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        r = np.cross(t[0], (0, 0, 1.) if abs(t[0][2]) < .9 else (1., 0, 0))
        r /= np.linalg.norm(r)
        a = np.linspace(0, TAU, m + 1)
        run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
        around = max(1, round(TAU * rad[0] / tex * 2) / 2)
        for i in range(len(pts)):
            r = r - t[i] * r.dot(t[i])
            r /= np.linalg.norm(r)
            q = np.cross(t[i], r)
            flare = 1 + (.55 * np.exp(-run[i] / .28) * (1 + .5 * np.sin(a * 5 + 1)) if len(L) and pts is L[0][0] else 0)
            n = np.cos(a)[:, None] * r + np.sin(a)[:, None] * q
            P.append(pts[i] + n * (rad[i] * flare * np.ones(m + 1))[:, None])
            N.append(n)
            U.append(np.stack([a / TAU * around, np.full(m + 1, -run[i] / tex)], 1))
        for i in range(len(pts) - 1):
            j = np.arange(m)
            o, u = at + i * (m + 1) + j, at + (i + 1) * (m + 1) + j
            F.append(np.concatenate([np.stack([o, u + 1, o + 1], 1), np.stack([o, u, u + 1], 1)]))
        at += len(pts) * (m + 1)
    F = np.concatenate(F)
    return np.concatenate(P), np.concatenate(N), np.concatenate(U), F[:, ::-1]


def noise2(n, f, seed, fy=None):
    a = np.random.default_rng(seed).random((fy or f, f)).astype('f4')
    a = np.tile(a, (3, 3))
    return np.asarray(Image.fromarray(a).resize((3 * n, 3 * n), Image.BICUBIC))[n:2 * n, n:2 * n]


PAL = {   # linear colours: dark … light, and what the withered ones look like (it is early autumn)
    'birch': ((.060, .090, .020), (.115, .140, .035), (.26, .20, .035)), 'willow': ((.060, .082, .038), (.110, .130, .062), (.17, .16, .06)),
    'apple': ((.036, .062, .018), (.080, .110, .034), (.20, .13, .03)), 'pine': ((.030, .052, .028), (.062, .088, .046), (.10, .09, .04))}


def leaf_picture(name):
    """Sixteen tiles: leaves in many tones with midrib and side veins; the last one is the skin of an apple."""
    rng = np.random.default_rng(5)
    n = 128
    o = np.zeros((4 * n, 4 * n, 3), 'f4')
    y, x = np.mgrid[0:n, 0:n] / n
    lo, hi, old = map(np.array, PAL[name])
    for k in range(16):
        t = rng.random()
        c = lo + (hi - lo) * t
        if rng.random() < (.30 if name in ('birch', 'apple') else .15):
            c = c * .45 + old * .55
        rib = np.exp(-((x - .5) / .02) ** 2) * .45 + .16 * np.clip(np.sin((y * 9 + np.abs(x - .5) * 7) * TAU), 0, 1) ** 6
        v = c * (1 + rib + .30 * (noise2(n, 9, k) - .5) - .25 * np.abs(x - .5))[..., None]
        if k == 15:
            q = np.clip((y - .35) * 1.8 + .5 * (noise2(n, 5, 3) - .5), 0, 1)[..., None]
            v = np.array([.42, .035, .02]) * (1 - q) + np.array([.42, .30, .05]) * q
        o[k // 4 * n:(k // 4 + 1) * n, k % 4 * n:(k % 4 + 1) * n] = v
    Image.fromarray((np.clip(srgb(np.clip(o, 0, 1)), 0, 1) * 255).astype('u1')).save(WORK + f'grow_leaf_{name}.png')


def birch_bark(n=1024):
    """White skin that peels in bands, dark warts lying across, black cracked patches."""
    base = np.ones((n, n)) * .62 + .10 * (noise2(n, 6, 1) - .5) + .12 * (noise2(n, 4, 2, 60) - .5) + .06 * (noise2(n, 90, 3, 160) - .5)
    ridge = np.zeros((n, n), 'f4')
    rng = np.random.default_rng(8)
    y, x = np.mgrid[0:n, 0:n]
    dark = np.zeros((n, n), 'f4')

    def spot(cx, cy, w, h, k, soft=1.0):
        dx, dy = (x - cx + n / 2) % n - n / 2, (y - cy + n / 2) % n - n / 2
        m = (np.abs(dx) < w * 1.5) & (np.abs(dy) < h * 4)
        e = 1 - (np.abs(dx[m]) / w) ** 2.4 - (dy[m] / (h * (1 + .7 * jit[m]))) ** 2
        dark[m] = np.maximum(dark[m], np.clip(e * 1.6 / soft, 0, 1) * k)
    jit = noise2(n, 60, 4, 30) * 2 - 1
    for _ in range(330):
        spot(rng.uniform(0, n), rng.uniform(0, n), rng.uniform(8, 60) * rng.random() ** .6 + 5, rng.uniform(1.5, 4.0), rng.uniform(.45, .95))
    for _ in range(9):
        cx, cy = rng.uniform(0, n), rng.uniform(0, n)
        for _ in range(7):
            spot(cx + rng.normal(0, 30), cy + rng.normal(0, 14), rng.uniform(30, 95), rng.uniform(5, 15), 1, .7)
    peel = np.clip((noise2(n, 5, 9, 26) - .63) * 6, 0, 1)
    c = base[..., None] * np.array([1.0, .965, .90]) * (1 - .30 * peel[..., None] * np.array([.35, .7, 1.0]))
    c = c * (1 - dark[..., None]) + np.array([.050, .043, .038]) * dark[..., None] * (1 + .8 * (noise2(n, 120, 6)[..., None] - .5))
    H = base * .7 - dark * .55 + peel * .12
    gx, gy = (np.roll(H, 1, 1) - np.roll(H, -1, 1)) * 5, (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 5
    s = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1)
    Image.fromarray((np.clip(srgb(np.clip(c, 0, 1)), 0, 1) * 255).astype('u1')).save(WORK + 'grow_bark_birch.png')
    Image.fromarray((np.stack([gx * s * .5 + .5, gy * s * .5 + .5, .72 + .25 * dark], 2).clip(0, 1) * 255).astype('u1')).save(WORK + 'grow_bark_birch_n.png')


def main(names):
    os.makedirs(WORK, exist_ok=True)
    birch_bark()
    for name in names:
        T = globals()[name]()
        leaf_picture(name)
        P, N, U, F, lab = leaf_mesh(T, name == 'pine')
        w, n, u, f = tubes([t for t in T.tubes if t[1][0] > .016])
        twigs = tubes([t for t in T.tubes if t[1][0] <= .016])
        small = tubes([t for t in T.tubes if t[1][0] > (.012 if name != 'pine' else .02)], 1.0, .7)
        few = tubes([(p[::2] if len(p) % 2 else np.vstack([p[:-1:2], p[-1:]]), r[::2] if len(p) % 2 else np.concatenate([r[:-1:2], r[-1:]]), s) for p, r, s in T.tubes if r[0] > .03], 1.0, .42)
        np.savez(WORK + f'grow_{name}.npz', lpos=P, lnor=N, luv=U, ltri=F, llab=lab, **{f'{a}{b}': v for a, q in (('w', (w, n, u, f)), ('t', twigs), ('m', small), ('f', few)) for b, v in zip(('pos', 'nor', 'uv', 'tri'), q)})
        print(name, 'leaves', len(T.leaves), 'tris', len(F), 'wood', len(f), len(small[3]), len(few[3]), 'height', P[:, 1].max().round(1), 'width', np.ptp(P[:, 0]).round(1), flush=True)


if __name__ == '__main__':
    main(sys.argv[1:] or ['birch', 'willow', 'apple', 'pine'])
