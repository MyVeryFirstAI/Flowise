# Plants of the fen (chapter 3) and of the heath (chapter 4), painted from rules: 8 tiles of 512 in one picture of 2048 x 1024.
#   python3 world_fen.py out.webp
# 0 sedge tussock · 1 sedge with brown spikes · 2 cotton grass · 3 rush · 4 duckweed from above · 5 gorse in flower · 6 juniper · 7 hair grass with ears
import sys
import numpy as np
from PIL import Image, ImageDraw
N, S = 512, 4
M = N * S
col = lambda c, k=1.0: tuple(int(max(0, min(255, 255 * x * k))) for x in c)


def box(z, r, axis):
    p = np.pad(z.astype(float), [(r + 1, r) if a == axis else (0, 0) for a in (0, 1)]); c = np.cumsum(p, axis); n = z.shape[axis]; w = 2 * r + 1
    return (np.take(c, np.arange(w, w + n), axis) - np.take(c, np.arange(n), axis)) / w


class Tile:
    def __init__(self, seed):
        self.r = np.random.default_rng(seed); self.im = Image.new('RGBA', (M, M), (0, 0, 0, 0)); self.d = ImageDraw.Draw(self.im)

    def ribbon(self, P, W, base, tip, light=1.0, two=0.22):
        """A blade: points (tile units, y up), widths, colour at foot and tip; one half darker than the other."""
        P = np.asarray(P, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9; Q = np.stack([-T[:, 1], T[:, 0]], 1); W = np.asarray(W)[:, None]
        A, B = P + Q * W, P - Q * W; n = len(P)
        for i in range(n - 1):
            t = i / (n - 1); c = [base[k] + (tip[k] - base[k]) * t for k in range(3)]
            for X, s in ((A, 1 + two), (B, 1 - two)):
                self.d.polygon([self.px(p) for p in (P[i], P[i + 1], X[i + 1], X[i])], fill=(*col(c, light * s), 255))

    def px(self, p): return (p[0] * M, (1 - p[1]) * M)

    def dot(self, x, y, rx, ry, c, k=1.0): a, b = self.px((x, y)); self.d.ellipse([a - rx * M, b - ry * M, a + rx * M, b + ry * M], fill=(*col(c, k), 255))

    def done(self):
        big = np.asarray(self.im).astype('float32') / 255; w = big[..., 3:]; pm = big[..., :3] * w
        f = lambda z: z.reshape(N, S, N, S, -1).mean((1, 3)); al = f(w); rgb = f(pm) / np.maximum(al, 1e-4)
        # colour runs out beyond the edges, so that small mip levels do not get dark rims
        have = (al[..., 0] > .02).astype('float32'); c = rgb * have[..., None]; k = have.copy()
        for r in (2, 4, 8, 16, 32, 64, 128):
            g = lambda z: box(box(z, r, 0), r, 1)
            kb = g(k); cb = np.stack([g(c[..., i]) for i in range(3)], -1); fill = (k < .01) & (kb > 1e-4)
            c[fill] = (cb / np.maximum(kb, 1e-5)[..., None])[fill]; k[fill] = 1
        c[k < .01] = rgb[have > 0].mean(0)
        return np.concatenate([c, al], -1)


def arc(r, x, lean, h, droop, n=9):
    """A stalk that starts at x, leans and bends over under its own weight."""
    t = np.linspace(0, 1, n); a = lean + droop * t ** 1.7 * np.sign(lean if abs(lean) > .02 else r.uniform(-1, 1)); s = h / (n - 1)
    return np.stack([x + np.cumsum(np.sin(a)) * s - np.sin(a[0]) * s, np.cumsum(np.cos(a)) * s - np.cos(a[0]) * s - .005], 1)


GREEN = [(.15, .18, .07), (.20, .22, .09), (.24, .24, .10), (.17, .21, .10)]
STRAW = [(.40, .33, .19), (.46, .39, .24), (.33, .26, .15)]


def sedge(seed, spikes):
    T = Tile(seed); r = T.r
    for i in range(300):
        k = i / 300; dry = r.random() < (.62 - .45 * k); lean = r.normal(0, .30 - .06 * k); h = r.uniform(.50, 1.05) * (1 - .30 * abs(lean)); base = STRAW[r.integers(3)] if dry else GREEN[r.integers(4)]
        P = arc(r, .5 + r.normal(0, .075), lean, h, r.uniform(.35, 1.7) * (1.25 if dry else 1)); t = np.linspace(0, 1, len(P)); P[:, 0] = np.clip(P[:, 0], .015, .985)
        T.ribbon(P, .0052 * r.uniform(.7, 1.25) * (1 - t ** 3) + .0006, [x * .42 for x in base], [x * 1.1 for x in base], .62 + .46 * k)
    for i in range(spikes):
        lean = r.normal(0, .20); P = arc(r, .5 + r.normal(0, .06), lean, r.uniform(.72, .95), .5); T.ribbon(P, np.full(len(P), .0028), (.14, .16, .06), (.26, .24, .12))
        for q in (-1, -2, -3): x, y = P[q]; T.dot(x, y - .01, .0048, .017, (.17, .115, .07), r.uniform(.8, 1.3))
    return T.done()


def cotton():
    T = Tile(7); r = T.r
    for i in range(110):
        dry = r.random() < .4; base = STRAW[r.integers(3)] if dry else GREEN[r.integers(4)]; P = arc(r, .5 + r.normal(0, .15), r.normal(0, .30), r.uniform(.18, .48), r.uniform(.3, 1.3)); t = np.linspace(0, 1, len(P))
        T.ribbon(P, .0036 * (1 - t ** 3) + .0006, [x * .5 for x in base], base, .7 + .35 * i / 110)
    for i in range(17):
        P = arc(r, .5 + r.uniform(-.24, .24), r.normal(0, .12), r.uniform(.52, .90), r.uniform(.1, .5)); P[:, 0] = np.clip(P[:, 0], .06, .94); T.ribbon(P, np.full(len(P), .0026), (.16, .17, .07), (.30, .25, .13))
        x, y = P[-1]; wind = r.uniform(.2, .9); s = r.uniform(.8, 1.25)
        for q in range(420):                                         # wool: fine hairs that hang from the head and drift with the wind
            a = r.normal(-1.25 + wind * .5, .62); L = r.uniform(.014, .055) * s; dx, dy = np.cos(a) * L * .8, np.sin(a) * L; sx, sy = r.normal(0, .0085, 2); k = r.uniform(.62, .95) * (.80 + .25 * (sy + dy > -.02)); sy -= .008
            T.d.line([T.px((x + sx, y + sy)), T.px((x + sx + dx, y + sy + dy))], fill=(*col((.93, .92, .86), k), 255), width=4)
        T.dot(x, y + .012, .0045, .006, (.30, .23, .15))
    return T.done()


def rush():
    T = Tile(11); r = T.r
    for i in range(150):
        dry = r.random() < .22; base = STRAW[r.integers(3)] if dry else [(.10, .155, .07), (.13, .19, .08), (.16, .21, .09)][r.integers(3)]; lean = r.normal(0, .20); P = arc(r, .5 + r.normal(0, .09), lean, r.uniform(.50, .96), r.uniform(0, .35)); t = np.linspace(0, 1, len(P))
        P[:, 0] = np.clip(P[:, 0], .02, .98); T.ribbon(P, .0046 * (1 - .75 * t), [x * .5 for x in base], base, .65 + .45 * i / 150)
        if r.random() < .3:
            x, y = P[-3]
            for _ in range(6): T.dot(x + r.normal(0, .007), y + r.normal(0, .009), .0055, .0075, (.24, .155, .08), r.uniform(.7, 1.3))
    return T.done()


def duckweed():
    T = Tile(13); r = T.r; blobs = [(.5 + r.normal(0, .15), .5 + r.normal(0, .15), r.uniform(.07, .17)) for _ in range(9)]
    for i in range(9000):
        x, y = r.uniform(.03, .97, 2); d = min(np.hypot(x - a, y - b) / q for a, b, q in blobs)
        if d > 1.0 and r.random() > np.exp(-(d - 1) * 5): continue
        g = r.uniform(.75, 1.25); c = [(.23, .30, .07), (.29, .34, .09), (.18, .26, .07), (.34, .33, .12)][r.integers(4)]
        for q in range(r.integers(2, 4)): a = r.uniform(0, 6.28); T.dot(x + np.cos(a) * .0045, y + np.sin(a) * .0045, .0052, .0043, c, g * r.uniform(.85, 1.1))
    return T.done()


def twig(T, r, x, y, a, L, w, depth, leaf, wood, inside):
    n = 6; P = [(x, y)]
    for i in range(n): a += r.normal(0, .13); x += np.sin(a) * L / n; y += np.cos(a) * L / n; P.append((x, y))
    while len(P) > 2 and not inside(P[-1]): P.pop()
    n = len(P) - 1; T.ribbon(P, np.linspace(w, w * .5, n + 1), wood, wood)
    for i in range(1, n + 1):
        if depth: twig(T, r, *P[i], a + r.choice([-1, 1]) * r.uniform(.35, .85), L * r.uniform(.45, .7), w * .6, depth - 1, leaf, wood, inside)
        else: leaf(P[i], a)


def bush(seed, needle, n, spread, flowers=0):
    T = Tile(seed); r = T.r; heads = []; phase = r.uniform(0, 6.28, 3)
    def inside(p):
        x, y = (p[0] - .5) / .46, (p[1] - .42) / .52; a = np.arctan2(y, x); return np.hypot(x, y) < .86 + .09 * np.sin(a * 5 + phase[0]) + .05 * np.sin(a * 11 + phase[1])
    for k in range(n):
        shade = .45 + .65 * k / n
        def leaf(p, a):
            if not inside(p): return
            for q in range(9):
                b = a + r.normal(0, .95); L = r.uniform(.011, .024); c = needle[r.integers(len(needle))]; h = .55 + .6 * p[1]
                T.d.line([T.px(p), T.px((p[0] + np.sin(b) * L, p[1] + np.cos(b) * L))], fill=(*col(c, shade * h * r.uniform(.8, 1.25)), 255), width=9)
            if flowers and r.random() < flowers * (p[1] > .3): heads.append((p, r.uniform(.8, 1.2)))
        a = r.normal(0, spread); twig(T, r, .5 + r.normal(0, .06), -.01, a, r.uniform(.45, .80), .006, 2, leaf, (.13, .10, .07), inside)
    for (x, y), k in heads:
        for q in range(4): T.dot(x + r.normal(0, .006), y + r.normal(0, .008), .0042, .0036, (.74, .55, .10), k * r.uniform(.75, 1.1))
    return T.done()


def bent():
    """Hair grass of the heath: a low mat, above it fine stalks with a haze of reddish ears."""
    T = Tile(23); r = T.r
    for i in range(210):
        base = STRAW[r.integers(3)] if r.random() < .6 else GREEN[r.integers(4)]; P = arc(r, .5 + r.normal(0, .12), r.normal(0, .38), r.uniform(.18, .55), r.uniform(.3, 1.5)); P[:, 0] = np.clip(P[:, 0], .02, .98); t = np.linspace(0, 1, 9)
        T.ribbon(P, .0032 * (1 - t ** 3) + .0006, [x * .5 for x in base], base, .65 + .42 * i / 210)
    for i in range(46):
        P = arc(r, .5 + r.normal(0, .10), r.normal(0, .20), r.uniform(.62, 1.0), r.uniform(.2, .8), 14); P[:, 0] = np.clip(P[:, 0], .05, .95); c = STRAW[r.integers(3)]; T.ribbon(P, np.full(14, .0014), [x * .7 for x in c], c)
        for q in range(8, 14):
            for _ in range(7):
                a = np.arctan2(P[q, 0] - P[q - 1, 0], P[q, 1] - P[q - 1, 1]) + r.normal(0, .7); L = r.uniform(.012, .05) * (1.4 - q / 14); e = P[q] + np.array([np.sin(a), np.cos(a)]) * L; k = r.uniform(.8, 1.25)
                T.d.line([T.px(P[q]), T.px(e)], fill=(*col((.36, .31, .22), k), 255), width=3); T.dot(e[0], e[1], .0022, .0040, (.33, .28, .22), k)
    return T.done()


L = [sedge(3, 0), sedge(5, 16), cotton(), rush(), duckweed(), bush(17, [(.13, .17, .06), (.17, .21, .08), (.10, .14, .06)], 17, .50, .16), bush(19, [(.13, .18, .13), (.17, .22, .16), (.10, .14, .10)], 26, .30), bent()]
out = np.concatenate([np.concatenate(L[:4], 1), np.concatenate(L[4:], 1)], 0)
Image.fromarray((out.clip(0, 1) * 255 + .5).astype('uint8'), 'RGBA').save(sys.argv[1], quality=82, method=6, exact=True)
