# Buildings of the village: houses, hut, barn, mill, Lampenhaus, beacon, walls, stalls and stones of chapter 1,
# and the three picture layers s10…s12 that belong to them. Usage: world_village.py [textures] [name …]
#   CC0_DIR      folder with the scanned pictures   WORLD_WORK  folder for finished pieces that are kept between runs
#   VILLAGE_OUT  other place for the results (default: assets/world)
import os, sys, json, pickle, hashlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from world_common import *
from world_mesh import *
import world_tex as tex
import world_models as wm

OUT = os.environ.get('VILLAGE_OUT', OUT)
DARK, WARM = wm.DARK, wm.WARM


# ------------------------------------------------------------------ pictures: s10 old tower masonry, s11 split shakes, s12 sheet of small things

def _wrap_noise(n, f, seed, oct=4):
    r = 0
    for k in range(oct):
        g = f * 2 ** k
        a = np.random.default_rng(seed + k).random((g, g)).astype('f4')
        t = np.asarray(Image.fromarray(np.tile(a, (3, 3))).resize((3 * n, 3 * n), Image.BICUBIC))[n:2 * n, n:2 * n]
        r = r + t * .5 ** k
    return r / (2 - .5 ** (oct - 1))


def _normal(H, k):
    gx, gy = (np.roll(H, 1, 1) - np.roll(H, -1, 1)) * k, (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * k
    s = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1)
    return gx * s * .5 + .5, gy * s * .5 + .5


def _over(a, b, m):
    return a * (1 - m[..., None]) + np.asarray(b) * m[..., None]


def tower_wall():
    src = tex.S2 + 'old_stone_wall/1k/'
    di, arm, n, d = tex.img(src, 'diff', 1024), tex.img(src, 'arm', 1024), tex.img(src, 'nor', 1024), tex.img(src, 'disp', 1024, 'L')
    c = tex.lin(tex.grade(di, .115, .34, (.97, 1.0, 1.02), 1.05, arm[..., 0], .5))
    l = tex.lin(di) @ tex.LUM
    mortar = np.clip((tex.soft(l, 2) - .235) / .10, 0, 1)
    c = c * (1.12 - .74 * mortar[..., None])                                 # old mortar is as dark as the stones
    lich = np.clip((_wrap_noise(1024, 9, 3) - .60) * 7, 0, 1) * (1 - mortar) * np.clip((_wrap_noise(1024, 90, 8, 2) - .35) * 4, 0, 1)
    c = _over(c, np.array([.20, .20, .145]), lich * .55)
    moss = np.clip((_wrap_noise(1024, 5, 21) - .57) * 6, 0, 1) * np.clip(mortar + .25, 0, 1)
    c = _over(c, np.array([.050, .058, .020]), moss * .6)
    damp = np.clip((_wrap_noise(1024, 3, 33) - .5) * 4, 0, 1)
    c = c * (1 - .25 * damp[..., None])
    c = c * (.115 / (c @ tex.LUM).mean())
    save('s10', tex.srgb(np.clip(c, 0, 1)), n[..., 0], n[..., 1], np.clip(arm[..., 1], 0, 1), 78)


def shakes():
    """Hand-split shakes: 2 m of roof, ten rows; every shake is a cut-out of the scanned old wood."""
    N, rows = 1024, 9
    src = tex.W3 + 'rough_wood/1k/'
    di, arm, dp = tex.lin(tex.img(src, 'diff', 1024)), tex.img(src, 'arm', 1024), tex.img(src, 'disp', 1024, 'L')
    dp = (dp - dp.min()) / (dp.max() - dp.min())
    rng = np.random.default_rng(77)
    C, H, R = np.zeros((N, N, 3)), np.zeros((N, N)), np.full((N, N), .9)
    for r in range(rows):
        y0, y1 = r * N // rows, (r + 1) * N // rows
        x = int(rng.integers(0, 60))
        first = x
        while x < first + N:
            w = int(rng.uniform(44, 112))
            if first + N - x - w < 40:
                w = first + N - x
            lap = int(rng.integers(-9, 10))
            h = y1 - y0 + lap
            a = int(rng.integers(0, 1024 - w)), int(rng.integers(0, 1024 - 180))
            yy, xx = np.arange(y0, y0 + h + 0) % N, (np.arange(x, x + w)) % N
            t = np.linspace(0, 1, h)[:, None]                               # 0 under the row above, 1 at the free edge
            e = np.abs(np.linspace(-1, 1, w))[None]
            tone = rng.uniform(.62, 1.28) * (1 + rng.uniform(-.05, .08, 3))
            crop = di[a[1]:a[1] + h, a[0]:a[0] + w] * arm[a[1]:a[1] + h, a[0]:a[0] + w, :1] ** .6
            cr = crop * tone * (.62 + .55 * t[..., None]) * np.where(e > 1 - 5.0 / w, .22, 1)[..., None]
            cr = cr * np.where(t < .14, .34 + t / .14 * .66, 1)[..., None]     # shadow of the row above
            hh = .35 + .55 * t + .22 * dp[a[1]:a[1] + h, a[0]:a[0] + w] - .5 * (e > 1 - 5.0 / w) + rng.uniform(-.08, .08) + rng.uniform(-.12, .12) * np.linspace(-1, 1, w)[None]
            C[np.ix_(yy, xx)] = cr
            H[np.ix_(yy, xx)] = hh
            x += w
    l = C @ tex.LUM
    C = (l[..., None] + (C - l[..., None]) * .55) * np.array([1.0, 1.0, .99])
    lich = np.clip((_wrap_noise(N, 7, 5) - .56) * 6, 0, 1) * np.clip((_wrap_noise(N, 70, 9, 2) - .35) * 4, 0, 1)
    C = C * (.085 / (C @ tex.LUM).mean())
    C = _over(C, np.array([.050, .066, .022]), lich * .55)
    nx, ny = _normal(tex.soft(H, .8), 5.0)
    save('s11', tex.srgb(np.clip(C, 0, 1)), nx, ny, R, 78)


SHEET = {                                                                   # u, v, w, h of the pictures in s12
    'linen': (0, 0, .5, .5), 'end0': (.5, 0, .25, .25), 'end1': (.75, 0, .25, .25), 'rope': (.5, .25, .25, .25), 'wicker': (.75, .25, .25, .25),
    'banner': (0, .5, .25, .5), 'carve0': (.25, .5, .25, .25), 'carve1': (.25, .75, .25, .25),
    'iron': (.5, .5, .25, .25), 'paper': (.75, .5, .25, .25), 'char': (.5, .75, .25, .25), 'hide': (.75, .75, .25, .25)}


def rect(name, inset=.006):
    x, y, w, h = SHEET[name]
    return x + inset, y + inset, w - 2 * inset, h - 2 * inset


def sheet():
    N = 1024
    A, H, R = np.zeros((N, N, 3)), np.zeros((N, N)), np.full((N, N), .95)
    TT = 'polyhaven-textures-textiles-and-leather-2/'

    def put(name, rgb, h, rough=.95):
        x, y, w, hh = (np.array(SHEET[name]) * N).astype(int)
        A[y:y + hh, x:x + w], H[y:y + hh, x:x + w], R[y:y + hh, x:x + w] = rgb, h, rough
    lin512 = tex.lin(tex.img(TT + 'rough_linen/1k/', 'diff', 1024)) @ tex.LUM
    weave = lin512[:512, :512] / lin512[:512, :512].mean()
    g = lambda n, f, s, o=4: _wrap_noise(n, f, s, o)
    # linen: neutral, creased, with water stains
    st = np.clip((g(512, 4, 51) - .5) * 4, -1, 1)
    crease = g(512, 6, 61, 3)
    ring = np.clip(1 - np.abs(g(512, 3, 71, 3) - .55) / .02, 0, 1)
    c = .30 * weave ** 1.2 * (1 + .16 * st) * (1 - .18 * ring)
    put('linen', c[..., None] * np.array([1.0, .965, .89]), crease * .9 + weave * .06)
    # cut ends of logs: rings, cracks, axe marks
    yy, xx = np.mgrid[-1:1:256j, -1:1:256j]
    for k in range(2):
        q = g(256, 3, 80 + k)
        r = np.hypot(xx - .08, yy + .05) * (1 + .22 * (q - .5))
        ang = np.arctan2(yy + .05, xx - .08)
        rings = .5 + .5 * np.sin(r * (46 + 8 * k) + 3 * q)
        cr = np.zeros_like(r)
        for a, w in ((.4, .05), (2.2, .035), (-1.7, .06), (3.6, .03)):
            d = np.abs((ang - a - k + .3 * (q - .5) + np.pi) % (2 * np.pi) - np.pi) * r
            cr = np.maximum(cr, np.clip(1 - d / (w * r + .004), 0, 1) * (r > .08))
        base = np.array([.235, .165, .095]) if k == 0 else np.array([.120, .108, .092])
        c = base * (.72 + .42 * rings + .25 * (g(256, 30, 90 + k, 2) - .5))[..., None] * (1 - .75 * cr[..., None])
        c = c * np.where(r > .86, .38, 1)[..., None]
        put(f'end{k}', c, rings * .15 - cr * .6 + g(256, 20, 95, 2) * .2)
    # rope: three strands wound around each other; runs along v
    s = (xx * 1.5 + yy * 4.0) % 1
    c = np.array([.205, .150, .082]) * (.35 + .95 * np.sin(s * np.pi) ** .8 + .35 * (g(256, 50, 101, 2) - .5))[..., None]
    put('rope', c, np.sin(s * np.pi) * .8)
    # wicker
    u, v = (xx + 1) * 6, (yy + 1) * 9
    over = ((np.floor(u) + np.floor(v)) % 2)
    c = np.array([.19, .125, .065]) * ((.45 + .75 * np.sin((v % 1) * np.pi)) * (.7 + .5 * np.sin((u % 1) * np.pi) * over + .1) * (.8 + .5 * g(256, 40, 111, 2)))[..., None]
    put('wicker', c, np.sin((v % 1) * np.pi) * .5 + over * np.sin((u % 1) * np.pi) * .6)
    # banner of the watch fires: faded madder red, a stitched ring with a tongue of flame
    yb, xb = np.mgrid[0:1:512j, -.5:.5:256j]
    yb = yb * 2.9
    xb = xb * 1.3
    wv = weave[:512, :256]
    red = np.array([.165, .024, .016]) * (.70 + .75 * wv ** 1.5 * .5 + .35 * g(512, 5, 121)[:, :256])[..., None]
    red = red * (1 - .28 * np.clip((yb - 1.9) / 1.0, 0, 1) * g(512, 6, 125)[:, :256])[..., None]
    gold = np.array([.42, .245, .070]) * (.6 + .7 * (np.sin((xb + yb) * 170) * .5 + .5))[..., None]
    cy = 1.18
    rr = np.hypot(xb, yb - cy)
    m = np.clip((.040 - np.abs(rr - .365)) / .008, 0, 1)
    fy = (cy + .22 - yb) / .50                                               # flame, 0 foot … 1 tip
    hw = .135 * np.sin(np.clip(fy, 0, 1) ** .62 * np.pi) ** .9
    wob = .030 * np.sin(fy * 5.0 + .6)
    f = np.clip((hw - np.abs(xb - wob)) / .010, 0, 1) * (fy > 0) * (fy < 1)
    m = np.maximum(m, f)
    hem = np.clip((np.abs(xb) - .585) / .006, 0, 1) * np.clip((.62 - np.abs(xb)) / .006, 0, 1) + np.clip(1 - np.abs(yb - .16) / .018, 0, 1)
    m = np.maximum(m, np.clip(hem, 0, 1) * .85)
    worn = np.clip((g(512, 40, 131, 3)[:, :256] - .30) * 5, 0, 1)
    c = _over(red, gold, m * worn)
    c = c * (1 - .5 * np.clip((g(512, 4, 141)[:, :256] - .62) * 6, 0, 1))[..., None]
    put('banner', c, wv * .06 + m * .25 + g(512, 8, 145, 3)[:, :256] * .5)
    # carvings on grave stones: a lantern, and a flame over two worn lines
    for k in range(2):
        stone = .155 * (.72 + .6 * g(256, 6, 151 + k))[..., None] * np.array([1, 1, .96]) * (.8 + .4 * g(256, 60, 155 + k, 2))[..., None]
        ln = lambda ax, ay, bx, by, w: np.clip(1 - _seg(xx, yy, ax, ay, bx, by) / w, 0, 1)
        if k == 0:
            L = [(-.30, .45, .30, .45), (-.30, .45, -.36, -.25), (.30, .45, .36, -.25), (-.36, -.25, .36, -.25), (-.36, -.25, 0, -.52), (.36, -.25, 0, -.52), (0, -.52, 0, -.68), (0, .28, -.10, .05), (-.10, .05, 0, -.14), (0, -.14, .10, .06), (.10, .06, 0, .28)]
        else:
            L = [(0, -.62, -.22, -.18), (-.22, -.18, -.12, .10), (-.12, .10, .12, .10), (.12, .10, .22, -.15), (.22, -.15, .06, -.32), (.06, -.32, 0, -.62), (-.5, .38, .46, .38), (-.42, .58, .30, .58)]
        cut = np.max([ln(*s_, .050) for s_ in L], 0) * np.clip((g(256, 12, 161 + k) - .22) * 5, 0, 1)
        lich = np.clip((g(256, 7, 171 + k) - .55) * 6, 0, 1)
        c = _over(stone * (1 - .62 * cut[..., None]), np.array([.16, .165, .10]), lich * .5)
        put(f'carve{k}', c, g(256, 12, 175 + k) * .5 - cut * .9)
    # iron: forged, brown rust in the hollows
    ham, ru = g(256, 14, 181, 3), np.clip((g(256, 8, 185) - .42) * 4, 0, 1)
    put('iron', _over(np.array([.034, .034, .036]) * (.7 + .7 * ham)[..., None], np.array([.085, .040, .018]) * (.6 + .9 * g(256, 40, 189, 2))[..., None], ru * .8), ham * .8, .62)
    # paper of the festival lanterns: ribs, creases, a hand-painted band
    rib = np.clip(1 - np.abs(((yy + 1) * 3.5) % 1 - .5) / .06, 0, 1)
    c = np.array([.50, .335, .175]) * (.78 + .32 * g(256, 9, 191) + .1 * g(256, 80, 195, 2))[..., None] * (1 - .55 * rib[..., None])
    band = np.clip((.16 - np.abs(yy)) / .02, 0, 1) * (np.abs(np.sin(xx * 9.42)) > .35)
    put('paper', _over(c, np.array([.26, .040, .022]), band * .8), rib * .5 + g(256, 12, 197) * .4)
    # charred wood, and waxed hide or tarpaulin
    ck = np.minimum(np.abs(((xx * 5 + .5 * g(256, 7, 201)) % 1) - .5), np.abs(((yy * 9 + .9 * g(256, 9, 205)) % 1) - .5))
    put('char', (np.array([.016, .015, .015]) + np.array([.055, .056, .060]) * np.clip((g(256, 18, 207) - .45) * 3, 0, 1)[..., None]) * np.clip(ck * 9, .15, 1)[..., None], np.clip(ck * 5, 0, 1), .8)
    put('hide', np.array([.078, .066, .046]) * (.65 + .7 * g(256, 5, 211) + .2 * weave[:256, :256] - .2)[..., None], g(256, 4, 215) * 1.6, .7)
    nx, ny = _normal(H, 6.0)
    save('s12', tex.srgb(np.clip(A, 0, 1)), nx, ny, R, 84)


def _seg(x, y, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
    return np.hypot(x - ax - t * dx, y - ay - t * dy)


def save(name, rgb, nx, ny, rough, q):
    tex.u8(rgb).save(OUT + name + '_d.webp', quality=q, method=6)
    n = tex.u8(np.stack([nx, ny, rough], 2)).resize((512, 512), Image.LANCZOS)
    n.save(OUT + name + '_n.jpg', quality=84, subsampling=0, optimize=True)
    print(name, os.path.getsize(OUT + name + '_d.webp') // 1024, os.path.getsize(OUT + name + '_n.jpg') // 1024, 'kB')


TAU = 2 * np.pi
TOWER, SHAKE, SHEET_L = 10, 11, 12
CUT = 64                                                                   # dressed stone: grain of layer 5, grey and mottled by colour (see K.done)
IRON = (.95, .95, .95)
G_COLD, G_DARK, G_TOWER, G_RUNE, G_FEST, G_BARN = 1, 2, 3, 4, 5, 6     # who switches a light (byte 3 of _DATA)
SOOT = np.array([.30, .29, .29])


class K(Mesh):
    """Mesh with three degrees of detail (lod 0 near, 1 middle, 2 far), received lamp light, light groups and named places."""

    def __init__(self, seed, lod=0):
        super().__init__(seed, lod > 0)
        self.lod, self.lights, self.places = lod, [], {}

    def add(self, P, T, uv, layer, warm=0, grp=0, **kw):
        super().add(P, T, uv, layer, **kw)
        n = len(self.parts[-1]['p'])
        self.parts[-1]['m'] = np.broadcast_to(np.asarray(warm, float), (n,)).copy()
        self.parts[-1]['q'] = np.broadcast_to(np.asarray(grp, float), (n,)).copy()
        return self

    def beam(self, a, b, w, h=None, layer=WOOD, **kw):
        """Thin bars need no broken edges."""
        was, self.cheap = self.cheap, self.cheap or min(w, h or w) < .046
        if layer == WOOD:
            kw['seg'] = kw.get('seg', .7) * 1.6
        super().beam(a, b, w, h, layer, **kw)
        self.cheap = was
        return self

    def at(self, x, y, z):
        return self.stack[-1][:3, :3] @ np.array([x, y, z], float) + self.stack[-1][:3, 3]

    def note(self, kind, x, y, z):
        self.places.setdefault(kind, []).append(self.at(x, y, z))
        return self

    def lamp(self, x, y, z, reach, k, grp=0, inside=None):
        """Light of a lamp or window painted on what stands around it. inside(P) limits it to one side of a wall."""
        self.lights.append((self.at(x, y, z), reach, k, grp, inside))
        return self

    def bend(self, fn):
        """Lean, sag, settle: fn(P) → P for every point."""
        for q in self.parts:
            q['p'] = fn(q['p'])
        self.lights = [(fn(a[None])[0], *b) for a, *b in self.lights]
        self.places = {k: [fn(a[None])[0] for a in v] for k, v in self.places.items()}

    def done(self):
        out, at = {k: [] for k in 'p t uv n c l g w m q'.split()}, 0
        for q in self.parts:
            for k in out:
                out[k].append(q[k] + at if k == 't' else q[k])
            at += len(q['p'])
        m = {k: np.concatenate(v) for k, v in out.items()}
        cut = m['l'] == CUT
        if cut.any():
            p = m['p'][cut]
            big, fine = noise(p, 1.7, 61), noise(p, 6.0, 62)
            m['c'][cut] *= np.array([.60, .72, .98]) * (1 + .30 * big + .22 * fine)[:, None] * (1 - .30 * np.clip(noise(p, 2.6, 63) * 2 - .5, 0, 1)[:, None] * np.array([.55, .25, 1]))
            m['l'][cut] = PLASTER
        for a, reach, k, grp, inside in self.lights:
            v = a - m['p']
            d = np.linalg.norm(v, axis=1)
            w = k * np.clip((m['n'] * v).sum(1) / np.maximum(d, .05) * .85 + .15, 0, 1) * np.clip(1 - d / reach, 0, 1) ** 2
            if inside is not None:
                w = w * inside(m['p'])
            w = np.where(m['g'] > 0, 0, w)
            more = w > m['m']
            m['m'] = np.where(more, w, m['m'])
            m['q'] = np.where(more, grp, m['q'])
        return m


def edges(a, b, cuts, step):
    pts = sorted({a, b, *[c for c in cuts if a < c < b]})
    out = [a]
    for p, q in zip(pts, pts[1:]):
        n = max(1, int(round((q - p) / step)))
        out += [p + (q - p) * k / n for k in range(1, n + 1)]
    return np.array(out)


def wall(M, L, h, holes=(), layer=PLASTER, tex=2.6, step=.42, disp=.016, depth=.15, seed=0, shade=None, tint=(1, 1, 1), y0=0.0, reveal=WOOD, rot=False):
    """Flat wall with real openings (x, y, w, h); x along it, y up, z outwards."""
    st = step * (1, 2.6, 60)[M.lod]
    xs = edges(-L / 2, L / 2, [c for x, y, w, hh in holes for c in (x - w / 2, x + w / 2)], st)
    ys = edges(y0, h, [c for x, y, w, hh in holes for c in (y, y + hh)], st)
    X, Y = [a.ravel() for a in np.meshgrid(xs, ys, indexing='ij')]
    nx, ny = len(xs), len(ys)
    f = np.clip(np.minimum(X + L / 2, L / 2 - X) / .2, 0, 1)
    for x, y, w, hh in holes:
        f = f * np.clip(np.maximum(np.abs(X - x) - w / 2, np.abs(Y - y - hh / 2) - hh / 2) / .15, 0, 1)
    W = np.stack([X, Y, 0 * X], 1)
    z = (noise(M.stack[-1][:3, 3] * 3.1 + W, 1.6, seed) * disp + noise(W + 7, .55, seed + 3) * disp * 1.8) * f
    T = []
    for i in range(nx - 1):
        for j in range(ny - 1):
            cx, cy = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
            if any(abs(cx - x) < w / 2 and y < cy < y + hh for x, y, w, hh in holes):
                continue
            a, b = i * ny + j, (i + 1) * ny + j
            T += [[a, b, b + 1], [a, b + 1, a + 1]]
    c = np.ones((len(X), 3)) * np.asarray(tint)
    if shade is not None:
        c = c * shade(X, Y)
    uv = np.stack([(X + seed * .77) / tex, -Y / tex], 1)
    M.add(np.stack([X, Y, z], 1), T, uv[:, ::-1] if rot else uv, layer, col=c)
    for x, y, w, hh in holes:
        a, b, c_, d = x - w / 2, x + w / 2, y, y + hh
        k = dict(tint=(.55, .5, .46))
        g = depth
        r = lambda u, v: ((0, 0), (u, 0), (u, v), (0, v))
        M.quad([a, c_, 0], [a, c_, -g], [a, d, -g], [a, d, 0], reveal, uv=r(g, hh), **k)
        M.quad([b, c_, -g], [b, c_, 0], [b, d, 0], [b, d, -g], reveal, uv=r(g, hh), **k)
        M.quad([a, c_, 0], [b, c_, 0], [b, c_, -g], [a, c_, -g], reveal, uv=r(g, w), **k)
        M.quad([a, d, -g], [b, d, -g], [b, d, 0], [a, d, 0], reveal, uv=r(g, w), **k)


def bar(M, a, b, w, d, tint=DARK, layer=WOOD, **kw):
    """Timber that lies in a wall plane."""
    kw = {**dict(up=(0, 0, 1), wob=.012, seg=1.1, back=False, caps=False), **kw}
    return M.beam(a, b, w, d, layer, tint=tint, **kw)


def iron(M, a, b, w, d=None, **kw):
    """Forged iron from the sheet (s12): the picture does not repeat, so the uv stays inside its field."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    i = len(M.parts)
    M.beam(a, b, w, d, SHEET_L, **{**dict(wob=.002, seg=2, tint=IRON), **kw})
    fit(M, i, 'iron', 1.2)
    return M


def fit(M, first, name, size, turn=False):
    """Put the uv of the parts from `first` on into one field of the sheet: mirrored repeat."""
    x, y, w, h = rect(name)
    for q in M.parts[first:]:
        uv = q['uv'][:, ::-1] if turn else q['uv']
        t = np.abs((uv / size) % 2 - 1)
        q['uv'] = np.stack([x + t[:, 0] * w, y + t[:, 1] * h], 1)
        q['l'][:] = SHEET_L


def card(M, a, b, c, d, name, **kw):
    """One field of the sheet on a quad (a, b lower edge)."""
    x, y, w, h = rect(name)
    return M.quad(a, b, c, d, SHEET_L, uv=((x, y + h), (x + w, y + h), (x + w, y), (x, y)), **kw)


def rlog(M, a, b, r, n=9, layer=BARK, end='end1', tint=None, seg=.7, **kw):
    """Round log whose cut ends show rings."""
    i = len(M.parts)
    wm.log(M, a, b, r, max(5, n if M.lod == 0 else n // 2 + 1), layer, tint=tint, seg=seg if M.lod == 0 else 9, **kw)
    x, y, w, h = rect(end, .02)
    for q in M.parts[i + 1:i + 3]:
        uv = (q['uv'] - .5) / .1
        q['uv'] = np.stack([x + (uv[:, 0] * .47 + .5) * w, y + (uv[:, 1] * .47 + .5) * h], 1)
        q['l'][:] = SHEET_L
        q['c'][:] = np.asarray(tint if tint is not None else (1, 1, 1)) * M.fine.uniform(.75, 1.15)
    return M


def rope(M, pts, r=.018, tint=(1, 1, 1)):
    """Rope through the points (four-sided, twisted strands from the sheet)."""
    x, y, w, h = rect('rope', .02)
    pts = [np.asarray(p, float) for p in pts]
    P, uv, T = [], [], []
    for i, p in enumerate(pts):
        f = unit(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)])
        s = unit(np.cross(f, (0, 1, 0) if abs(f[1]) < .9 else (1, 0, 0)))
        q = np.cross(s, f)
        for k in range(5):
            a = k / 4 * TAU
            P.append(p + (s * np.cos(a) + q * np.sin(a)) * r)
            uv.append((x + k / 4 * w, y + (i % 2) * h))
        if i:
            for k in range(4):
                a, b = (i - 1) * 5 + k, i * 5 + k
                T += [[a, a + 1, b + 1], [a, b + 1, b]]
    return M.add(P, T, uv, SHEET_L, tint=tint)


def pane(M, x, y, w, h, z, kind):
    """Glass with the room behind it (the shader draws the room); warm, cold (only a pale candle) or dark."""
    grp = {'warm': 0, 'cold': G_COLD, 'dark': G_DARK, 'tower': G_TOWER, 'barn': G_BARN}[kind]
    M.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], PLASTER, tint=(.03, .035, .045), glow=.75, grp=grp,
           uv=((0, .3), (.3, .3), (.3, 0), (0, 0)))


def candle(M, x, y, z, grp=G_COLD, h=.10):
    if M.lod < 2:
        M.push(x, y, z)
        wm.lathe(M, [(.034, 0), (.030, h * .5), (.027, h), (.0, h + .004)], 6 if M.lod == 0 else 4, PLASTER, tint=(1.25, 1.15, .95))
        M.pop()
        for a in (.4, 1.97):
            c, s = np.cos(a) * .024, np.sin(a) * .024
            for f in (1, -1):
                M.quad([x - c * f, y + h, z - s * f], [x + c * f, y + h, z + s * f], [x + c * f, y + h + .085, z + s * f], [x - c * f, y + h + .085, z - s * f], PLASTER, glow=1, grp=grp, uv=((0, .2), (.1, .2), (.1, 0), (0, 0)))
    M.note('cold' if grp == G_COLD else 'flame', x, y + h + .05, z)


def window(M, x, y, kind, w=.62, h=.72, z=-.10, shut=0, bars=0, light=1.0, box=False):
    """What sits in a hole of wall(): glass, frame, sill; shutters (shut 1 open, 2 closed), boards nailed across, flowers."""
    if shut == 2:
        M.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], WOOD, tint=(.08, .08, .08))
    else:
        pane(M, x, y, w, h, z, kind)
    b = lambda p, q, s, d, o, **k: bar(M, [p[0], p[1], z + o], [q[0], q[1], z + o], s, d, wob=.003, seg=4, **k)
    if M.lod < 2 and shut != 2:
        b((x, y), (x, y + h), .05, .05, .022)
        b((x - w / 2, y + h * .56), (x + w / 2, y + h * .56), .045, .05, .022)
        if M.lod == 0:
            for s in (-1, 1):
                b((x + s * (w / 2 - .022), y), (x + s * (w / 2 - .022), y + h), .045, .07, .02)
                b((x + s * w * .25, y), (x + s * w * .25, y + h), .012, .016, .008, tint=(.5, .5, .5))
            for t in (.28, .8):
                b((x - w / 2, y + h * t), (x + w / 2, y + h * t), .012, .016, .008, tint=(.5, .5, .5))
    bar(M, [x - w / 2 - .16, y - .055, .06], [x + w / 2 + .16, y - .055, .06], .10, .30, wob=.006, seg=3, caps=M.lod == 0)
    if shut:
        for s in (-1, 1):
            a = M.rng.uniform(.10, .45) if shut == 1 else 0
            if shut == 1:
                M.push(x + s * (w / 2 + .09), y - .01, .07, yaw=s * a, roll=M.rng.uniform(-.03, .03))
            else:
                M.push(x + s * w / 2, y, .05, yaw=0)
            f = s if shut == 1 else -s
            if M.lod < 2:
                for q in ((.14, .38) if M.lod == 0 else (.26,)):
                    M.beam([f * w * q, 0, 0], [f * w * q, h + .02, 0], w * (.235 if M.lod == 0 else .48), .034, WOOD, up=(0, 0, 1), tint=(.95, 1.02, .98), wob=.003, seg=4, tex=.9)
                for yy in (.13, h - .12):
                    M.beam([f * .02, yy, .028], [f * w * .47, yy, .028], .07, .025, WOOD, up=(0, 0, 1), tint=DARK, wob=.002, seg=3)
            M.pop()
    for k in range(bars):
        t = (k + .5) / bars
        r = M.rng.uniform(-.16, .16)
        bar(M, [x - w / 2 - .22, y + h * t - r * .4, .13], [x + w / 2 + .22, y + h * t + r * .4, .13], .13, .035, tint=(1.25, 1.12, .98), wob=.006, seg=3, caps=True)
        if M.lod == 0:
            for s in (-1, 1):
                iron(M, [x + s * (w / 2 + .15), y + h * t + s * r * .3, .145], [x + s * (w / 2 + .15), y + h * t + s * r * .3, .165], .025)
    if box and M.lod < 2:                                   # flower box: dead stalks under ash
        M.beam([x - w / 2 - .05, y - .20, .20], [x + w / 2 + .05, y - .20, .20], .20, .18, WOOD, tint=(.9, .85, .78), wob=.004, seg=3)
        for k in range(14 if M.lod == 0 else 0):
            q = np.array([x + M.fine.uniform(-w / 2, w / 2), y - .11, .20 + M.fine.uniform(-.06, .06)])
            M.beam(q, q + [M.fine.uniform(-.12, .12), M.fine.uniform(.08, .24), M.fine.uniform(-.02, .12)], .012, .010, THATCH, tint=(1.3, 1.1, .8), seg=3, caps=False, wob=.01)
    if kind == 'warm' and shut != 2:
        M.lamp(x, y + h * .45, .32, 1.5, .5 * light)
    if kind == 'cold' and shut != 2 and not bars:
        candle(M, x + w * .18, y - .005, .0)
        M.lamp(x + w * .18, y + .15, .12, .8, .5, G_COLD)


def door(M, x, w=1.0, h=1.95, z=-.07, bars=0, tint=(.98, .88, .8), leaf=True, y=0):
    """Plank door in a hole of wall(), with frame, straps and ring."""
    if leaf:
        M.quad([x - w / 2, y, z - .04], [x + w / 2, y, z - .04], [x + w / 2, y + h, z - .04], [x - w / 2, y + h, z - .04], WOOD, tint=(.10, .10, .10))
        n = (5, 1, 1)[M.lod]
        for k in range(n):
            a = x - w / 2 + (k + .5) * w / n
            M.beam([a, y + .02, z], [a, y + h, z], w / n * .985, .06, WOOD if M.lod == 0 else PLANK, up=(0, 0, 1), tint=np.array(tint) * M.rng.uniform(.82, 1.1), wob=.003, seg=4, back=False, caps=False, cham=.14, tex=1.0)
        if M.lod < 2:
            for q in (.32, h - .36):
                iron(M, [x - w / 2 + .02, y + q, z + .035], [x + w * .30, y + q, z + .035], .06, .016, up=(0, 0, 1))
            if M.lod == 0:
                iron(M, [x + w * .34, y + h * .47, z + .03], [x + w * .34, y + h * .47, z + .055], .10, .10)
                pts = [np.array([x + w * .34 + np.sin(a) * .055, y + h * .47 - .05 + np.cos(a) * .055, z + .07]) for a in np.linspace(0, TAU, 8)]
                for p, q in zip(pts, pts[1:]):
                    iron(M, p, q, .016, .016, caps=False)
    for s in (-1, 1):
        bar(M, [x + s * (w / 2 + .08), y - .05, .03], [x + s * (w / 2 + .08), y + h + .1, .03], .17, .20, seg=1.2)
    bar(M, [x - w / 2 - .28, y + h + .10, .05], [x + w / 2 + .28, y + h + .10, .05], .22, .24, caps=True)
    for k in range(bars):
        t, r = (.30, .62, .9)[k], (.22, -.16, .1)[k]
        bar(M, [x - w / 2 - .20, y + h * t - r / 2, .15], [x + w / 2 + .20, y + h * t + r / 2, .15], .17, .045, tint=(1.3, 1.15, 1.0), wob=.006, seg=3, caps=True)


def frame(M, L, h, holes, style=0, t=.18):
    """Timber frame that takes its bays from the openings: posts beside them, rails under and over windows, braces outside."""
    rng, z = M.rng, .025
    if M.lod == 2:
        for a, b in (((-L / 2, h - t / 2), (L / 2, h - t / 2)), ((-L / 2, t / 2), (L / 2, t / 2)), ((-L / 2 + t / 2, 0), (-L / 2 + t / 2, h)), ((L / 2 - t / 2, 0), (L / 2 - t / 2, h))):
            bar(M, [*a, z], [*b, z], t, .10)
        return
    doors = [q for q in holes if q[1] < .1]
    xs = [-L / 2 + t / 2, L / 2 - t / 2]
    for x, y, w, hh in holes:
        for s in (-1, 1):
            p = x + s * (w / 2 + t * .5 + (.085 if y < .1 else .0))
            if -L / 2 + .3 < p < L / 2 - .3:
                xs.append(p)
    xs = sorted(xs)
    more = []
    for a, b in zip(xs, xs[1:]):
        if b - a > 2.0:
            n = int(np.ceil((b - a) / 1.55))
            more += [a + (b - a) * k / n for k in range(1, n)]
    xs = sorted(xs + more)
    xs = [x for i, x in enumerate(xs) if i == 0 or x - xs[i - 1] > .14]
    b = lambda p, q, w=t, d=.12: bar(M, [p[0], p[1], z], [q[0], q[1], z], w * rng.uniform(.9, 1.1), d)
    lo = [(-L / 2, L / 2)]
    for x, y, w, hh in doors:
        lo = [(lo[0][0], x - w / 2), (x + w / 2, lo[-1][1])]
    for p, q in lo:
        b((p, t / 2), (q, t / 2), t * 1.05)
    b((-L / 2 - .02, h - t / 2), (L / 2 + .02, h - t / 2), t * 1.05)
    for i, x in enumerate(xs):
        e = rng.uniform(-.018, .018)
        b((x, t * .8), (x + e, h - t * .8), t * (1.15 if i in (0, len(xs) - 1) else 1))
    for i, (p, q) in enumerate(zip(xs, xs[1:])):
        m, g = (p + q) / 2, q - p
        win = [k for k in holes if abs(k[0] - m) < k[2] / 2]
        if any(k[1] < .1 for k in win):
            continue
        if win:
            _, y, _, hh = win[0]
            b((p, y - .16), (q, y - .16), t * .8)
            b((p, y + hh + .08), (q, y + hh + .08), t * .8)
            if style % 2 and g < 1.2:
                b((p + .06, t), (q - .06, y - .22), t * .65, .10)
                b((q - .06, t), (p + .06, y - .22), t * .65, .09)
            continue
        if i in (0, len(xs) - 2):                              # braces hold the corners
            s = 1 if i == 0 else -1
            o, e = (p, q) if s > 0 else (q, p)
            if style in (0, 3):
                b((o + s * .06, h * .10), (e - s * .06, h - t), t * .82)
            elif style == 1:
                b((o + s * .05, t), (e - s * .05, h - t), t * .75, .11)
                b((e - s * .05, t), (o + s * .05, h - t), t * .75, .10)
            else:
                b((o + s * .05, h * .52), (e - s * .05, h - t), t * .8)
                b((o + s * .05, h * .48), (e - s * .05, t), t * .8)
        elif rng.random() < .8:
            y = h * rng.uniform(.46, .56)
            b((p + t / 2, y), (q - t / 2, y + rng.uniform(-.03, .03)), t * .8)
            if style == 3 and g > .7:
                b((p + .06, t), (q - .06, y - .05), t * .65, .10)


def sore(M, x, y, r, seed, layer=STONE):
    """Fallen plaster: the rubble behind it shows, with a ragged rim."""
    if M.lod == 2:
        return
    n = (15, 8)[M.lod]
    rng = np.random.default_rng(seed)
    a = np.arange(n) / n * TAU
    rr = r * rng.uniform(.62, 1.15, n)
    rim = np.stack([x + np.cos(a) * rr * 1.15, y + np.sin(a) * rr * .85, np.full(n, .024)], 1)
    P = np.vstack([[x, y, .030], (rim - [x, y, 0]) * [.82, .82, 1] + [x, y, 0], rim + [0, 0, .012]])
    T = [t for i in range(n) for j in [(i + 1) % n] for t in ([0, 1 + i, 1 + j], [1 + i, 1 + n + i, 1 + n + j], [1 + i, 1 + n + j, 1 + j])]
    M.add(P, T, np.stack([P[:, 0] / 1.7, -P[:, 1] / 1.7], 1), layer, col=np.vstack([[.72, .66, .58], np.tile([.60, .54, .47], (n, 1)), np.tile([.30, .27, .23], (n, 1))]))


def roof_at(w, d, y, rise, over, thick, sag):
    """f(x, t, side, off) → point on a roof slope: t 0 ridge … 1 eave, off metres above the skin; and the frame of the slope."""
    pitch = np.arctan2(rise, d / 2)
    ln = (d / 2 + over) / np.cos(pitch)
    L = w + 2 * over

    def f(x, t, side, off=0.0):
        s = -sag * (1 - (2 * x / L) ** 2) * (1 - .55 * t)
        return np.array([x, y + rise + s - np.sin(pitch) * t * ln + np.cos(pitch) * (thick * (1 + .10 * np.sin(t * np.pi)) + off), side * (np.cos(pitch) * t * ln + np.sin(pitch) * (thick * (1 + .10 * np.sin(t * np.pi)) + off))])
    return f, ln


def mend(M, f, ln, x, t, side, w, h, tint=(1.10, 1.03, .92), layer=THATCH, seed=0, rods=True):
    """A newer bundle of straw, a tarpaulin or boards laid over a hole of a roof."""
    if M.lod == 2:
        return
    nx, nt = ((13 if layer == THATCH else 7), 6) if M.lod == 0 else (3, 2)
    u, v = [a.ravel() for a in np.meshgrid(np.linspace(-1, 1, nx), np.linspace(0, 1, nt), indexing='ij')]
    e = noise(np.stack([u * 2, v * 2, u * 0], 1), 1.4, 40 + seed)
    rag = noise(np.stack([u * 5, u * 0 + seed, u * 0], 1), 1.6, 41 + seed)
    lift = (.060 if layer == THATCH else .075) * np.minimum(np.clip((1.02 - np.abs(u)) * 5, 0, 1), np.clip(np.minimum(v * 2.2, 1.02 - v if layer != THATCH else 1.012 - v) * (6 if layer != THATCH else 14), 0, 1))
    v0 = v
    if layer == THATCH:                                                     # a bundle has no straight edge: sides and foot run out unevenly
        side_rag = noise(np.stack([v * 4, np.sign(u) * 3 + seed, u * 0], 1), 1.3, 43 + seed)
        u, v = u * (1 + .20 * side_rag * np.abs(u)) * (.86 + .14 * np.sin(v * 2.6)), v * (1 + .30 * rag)
    P = np.array([f(x + a * w / 2 * (1 + .06 * b), t + (c + .05 * b) * h / ln, side, l + (.02 * b if l > 0 else -.02)) for a, c, b, l in zip(u, v, e, lift)])
    T = [q for i in range(nx - 1) for j in range(nt - 1) for a in [i * nt + j] for q in ([a, a + 1, a + nt + 1], [a, a + nt + 1, a + nt])]
    T = np.array(T)[:, ::1 if side > 0 else -1]
    n0 = len(M.parts)
    M.add(P, T, np.stack([u * w / 2.6, v * h / 2.6 + seed * .3], 1), layer, col=np.ones((len(P), 3)) * np.array(tint) * (.82 + (.25 if layer != THATCH else .10) * v0[:, None]))
    if layer == SHEET_L:
        fit(M, n0, 'hide', 1.0)
    if rods and M.lod == 0:
        for q in (.18, .8):
            for i in range(3):
                a, b = -1 + i * 2 / 3, -1 + (i + 1) * 2 / 3
                M.beam(f(x + a * w / 2, t + q * h / ln, side, .09), f(x + b * w / 2, t + q * h / ln, side, .09), .035, .035, WOOD, tint=(1.1, .98, .85), wob=.008, seg=3, caps=False)


def shake_roof(M, w, d, y, rise, over=.42, sag=.10, seed=0, sides=(1, -1), holes=0):
    """Roof of split shakes: every course is a strip that lies on the one below."""
    f, ln = roof_at(w, d, y, rise, over, .07, sag)
    L, rng = w + 2 * over, M.rng
    course = 2.0 / 9
    n = int(round(ln / course)) if M.lod == 0 else (6, 1)[M.lod - 1]
    nu = int(L / .55) if M.lod == 0 else (5, 1)[M.lod - 1]
    for side in sides:
        for i in range(n):
            t0, t1 = i / n, (i + 1.12) / n if i < n - 1 else 1.0
            xs = np.linspace(-L / 2, L / 2, nu + 1)
            lift = .035 if M.lod == 0 else .02
            r = (noise(np.stack([xs * 1.5, xs * 0 + i, xs * 0 + side], 1), 1.0, seed) * .02 + rng.uniform(-.004, .004)) if M.lod < 2 else xs * 0
            A = np.array([f(x, t0, side, 0) for x in xs])
            B = np.array([f(x, t1, side, lift + q) for x, q in zip(xs, r)])
            C = np.array([f(x, t1, side, -.01) for x in xs])
            P = np.vstack([A, B, B, C])
            k = nu + 1
            T = [q for j in range(nu) for q in ([j, k + j, k + j + 1], [j, k + j + 1, j + 1], [2 * k + j, 3 * k + j, 3 * k + j + 1], [2 * k + j, 3 * k + j + 1, 2 * k + j + 1])]
            T = np.array(T)[:, ::1 if side > 0 else -1]
            rows = n if M.lod == 0 else ln / course
            v0 = (i * rows / n) / 9 + seed * .222
            u = (xs + rng.uniform(0, 2) * (M.lod == 0)) / 2.0
            uv = np.vstack([np.c_[u, u * 0 + v0], np.c_[u, u * 0 + v0 + (t1 - t0) * rows / 9 / 1.12 ** (i < n - 1)], np.c_[u, u * 0 + .05], np.c_[u, u * 0 + .07]])
            tone = rng.uniform(.82, 1.16) if M.lod == 0 else 1
            mo = np.clip(noise(np.stack([xs, xs * 0 + i * .22, xs * 0 + side * 9], 1), .8, seed + 4) * 1.8 - .35, 0, 1)[:, None]
            c = tone * (1 - mo * np.array([.30, .05, .45]))
            M.add(P, T, uv, SHAKE, col=np.vstack([c * .82, c * 1.06, c * .5, c * .4]))
        # underside
        q = [f(-L / 2, 0, side, -.10), f(L / 2, 0, side, -.10), f(L / 2, 1, side, -.06), f(-L / 2, 1, side, -.06)]
        M.quad(*(q if side > 0 else q[::-1]), WOOD, uv=((0, 0), (L, 0), (L, ln), (0, ln)), tint=(.35, .33, .31))
    pts = [f(x, 0, 1, .10) * [1, 1, 0] for x in np.linspace(-L / 2 - .03, L / 2 + .03, (7, 3, 2)[M.lod])]
    for a, b in zip(pts, pts[1:]):
        for s in (1, -1):
            g = np.array([0, -.075, s * .085])
            M.beam(a + g, b + g, .22, .04, WOOD, up=unit(np.array([0, .7, s * .6])), tint=(1.0, .97, .94), wob=.004, seg=2, caps=M.lod == 0)
    if M.lod < 2:
        for e in (-1, 1):
            for side in sides:
                a, b = f(e * (L / 2 - .02), .0, side, -.02), f(e * (L / 2 - .02), 1.0, side, -.02)
                M.beam(a, b, .045, .20, WOOD, tint=(.92, .88, .84), wob=.008, seg=1.2)
    return f, ln


def gable(M, x, d, y, rise, side, kind, hole=None):
    """Triangle under the roof: plaster and timber, or upright boards. hole: (y, w, h) in its middle."""
    M.push(x, y, 0, yaw=side * np.pi / 2)
    top = lambda q: rise * (1 - np.abs(q) / (d / 2))
    H = [] if hole is None else [(0, *hole)]
    if kind == 'boards' and M.lod == 0:
        M.quad([-d / 2, -.02, -.02], [d / 2, -.02, -.02], [0, rise, -.02], [0, rise, -.02], WOOD, tint=(.16, .15, .14))
        boards(M, d, rise, H, topfn=top)
    else:
        xs = edges(-d / 2, d / 2, [0, *[c for q in H for c in (-q[2] / 2, q[2] / 2)]], (.45, 1.3, 9)[M.lod])
        P, T = [], []
        for q in xs:
            P += [[q, -.05, 0], [q, max(top(q), .0) + .02, 0]]
        for k in range(len(xs) - 1):
            a = 2 * k
            T += [[a, a + 2, a + 3], [a, a + 3, a + 1]]
        P = np.array(P, float)
        bo = kind == 'boards'
        uv = np.stack([P[:, 0] / 2.5, -P[:, 1] / 2.5], 1)
        M.add(P, T, uv[:, ::-1] if bo else uv, PLANK if bo else PLASTER, tint=(.95, .95, .92) if bo else (.9, .88, .84))
    if kind != 'boards' and M.lod < 2:
        b = lambda p, q, w=.17: bar(M, [p[0], p[1], .035], [q[0], q[1], .035], w, .12)
        b((-d / 2 + .15, .1), (d / 2 - .15, .1), .2)
        b((-d / 2 + .06, .02), (-.03, rise - .08))
        b((d / 2 - .06, .02), (.03, rise - .08))
        b((-d * .27, rise * .47), (d * .27, rise * .47), .16)
        for s in (-1, 1):
            b((s * d * .2, .15), (s * .30, rise * .44), .14)
            b((s * .27, .15), (s * .27, rise * .47), .13)
        b((0, rise * .5), (0, rise - .1), .15)
    for q in H:
        bar(M, [-q[2] / 2 - .1, q[1] - .05, .05], [q[2] / 2 + .1, q[1] - .05, .05], .1, .14)
        bar(M, [-q[2] / 2 - .1, q[1] + q[3] + .05, .05], [q[2] / 2 + .1, q[1] + q[3] + .05, .05], .1, .14)
        for s in (-1, 1):
            bar(M, [s * (q[2] / 2 + .04), q[1], .05], [s * (q[2] / 2 + .04), q[1] + q[3], .05], .09, .12)
    M.pop()


def boards(M, L, h, holes=(), topfn=None, bw=.23, tint=(1.0, .97, .93), z=.0, ragged=.05):
    """Upright planks of uneven width, one by one."""
    rng = M.fine
    x = -L / 2
    while x < L / 2 - .02:
        w = min(rng.uniform(.75, 1.25) * bw, L / 2 - x)
        c = x + w / 2
        top = h if topfn is None else float(min(topfn(x + .01), topfn(x + w - .01)))
        spans = [(-rng.uniform(0, ragged), top - .02)]
        for hx, hy, hw, hh in holes:
            if abs(c - hx) < hw / 2 + w * .3:
                spans = [s for a, b in spans for s in ((a, min(b, hy)), (max(a, hy + hh), b)) if s[1] - s[0] > .05]
        tone = np.array(tint) * rng.uniform(.72, 1.18) * (1 + rng.uniform(-.04, .04, 3))
        for a, b in spans:
            if b - a > .06:
                M.beam([c, a, z + rng.uniform(-.006, .012)], [c + rng.uniform(-.008, .008), b, z + rng.uniform(-.006, .012)], w * .97, .045, WOOD, up=(0, 0, 1), tint=tone, wob=.003, seg=2.6, back=False, caps=False, cham=.10, tex=1.0)
        x += w


def shade_of(h, soots=(), seed=0, low=.45):
    """Dirt of a plaster wall: splashed foot, streaks under the eaves, soot over fires and windows."""
    def f(X, Y):
        q = np.stack([X, Y, X * 0 + seed], 1)
        n = noise(q, 1.3, seed) * .5 + noise(q * [4, .7, 1], 1.0, seed + 1) * .5
        a = 1 - .42 * np.clip(1 - Y / (low + .22 * n), 0, 1) - .26 * np.clip((Y - h + .55 + .35 * n) / .55, 0, 1) + .07 * n
        c = a[:, None] * np.array([1, .985, .95])
        g = np.clip(1 - Y / (.35 + .2 * n), 0, 1)[:, None]
        c = c * (1 - g * np.array([.12, .0, .18]))
        for x, y, r in soots:
            e = np.exp(-((X - x) / (r * (.55 + .4 * np.clip(Y - y, 0, 9)))) ** 2) * np.clip((Y - y) / .1, 0, 1) * np.exp(-np.clip(Y - y, 0, 9) / (r * 2.2))
            c = c * (1 - np.clip(e * (1.1 + .5 * n), 0, .9)[:, None] * (1 - SOOT))
        return c
    return f


def write_village(path, meshes, extras):
    """Like world_mesh.write_glb; _DATA = layer, wind or ash, lamp light, light group."""
    import json, struct
    blob, views, accs, gm, nodes, stats = bytearray(), [], [], [], [], {}

    def view(b, target, stride=None):
        while len(blob) % 4:
            blob.append(0)
        v = dict(buffer=0, byteOffset=len(blob), byteLength=len(b), target=target)
        if stride:
            v['byteStride'] = stride
        blob.extend(b)
        views.append(v)
        return len(views) - 1
    for name, parts in meshes.items():
        q = (float(max(np.abs(p['p']).max() for p in parts.values())) or 1.0) / 32767
        prims = []
        for mat, m in parts.items():
            m = clean(m)
            n = len(m['p'])
            us = max(1e-3, float(np.abs(m['uv']).max())) / 32767
            v = np.zeros(n, dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('u', '<i2', 2), ('c', 'u1', 4), ('d', 'u1', 4)])
            v['p'][:, :3] = np.round(m['p'] / q)
            v['n'][:, :3] = np.round(m['n'] * 127)
            v['u'] = np.round(m['uv'] / us)
            v['c'][:, :3] = np.clip(np.round(m['c'] * 128), 0, 255)
            v['c'][:, 3] = np.clip(np.round(m['g'] * 255), 0, 255)
            v['d'][:, 0] = m['l']
            v['d'][:, 1] = np.clip(np.round(m['w'] * 255), 0, 255)
            v['d'][:, 2] = np.clip(np.round(m['m'] * 255), 0, 255)
            v['d'][:, 3] = m['q']
            vb, base = view(v.tobytes(), 34962, 24), len(accs)
            lo, hi = v['p'][:, :3].min(0), v['p'][:, :3].max(0)
            accs.append(dict(bufferView=vb, byteOffset=0, componentType=5122, count=n, type='VEC3', min=[int(x) for x in lo], max=[int(x) for x in hi]))
            for off, ct, kind, nrm in ((8, 5120, 'VEC3', 1), (12, 5122, 'VEC2', 0), (16, 5121, 'VEC4', 1), (20, 5121, 'VEC4', 0)):
                accs.append(dict(bufferView=vb, byteOffset=off, componentType=ct, count=n, type=kind, **(dict(normalized=True) if nrm else {})))
            t = m['t'].astype('<u2' if n < 65536 else '<u4')
            accs.append(dict(bufferView=view(t.tobytes(), 34963), componentType=5123 if n < 65536 else 5125, count=int(t.size), type='SCALAR'))
            prims.append(dict(attributes=dict(POSITION=base, NORMAL=base + 1, TEXCOORD_0=base + 2, COLOR_0=base + 3, _DATA=base + 4), indices=base + 5, material=0 if mat == 'solid' else 1, extras=dict(uvScale=us, part=mat)))
            stats[name + ':' + mat] = (len(m['t']), n)
        gm.append(dict(name=name, primitives=prims))
        nodes.append(dict(name=name, mesh=len(gm) - 1, scale=[q, q, q]))
    while len(blob) % 4:
        blob.append(0)
    g = dict(asset=dict(version='2.0', generator='Glutpfad village build'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))), extras=extras)],
             nodes=nodes, meshes=gm, materials=[dict(name='solid'), dict(name='cloth', doubleSided=True)], accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    j = json.dumps(g, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(blob)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A) + j)
        f.write(struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
    return stats


# ------------------------------------------------------------------ houses of the square: one dict each, in the order of the chapter

SIZE = [(6.2, 5.0), (7.0, 5.4), (9.0, 5.2)]
HOUSES = [
    dict(v=1, lit=1, roof='thatch', style=0, lean=(.020, -.014), sag=.24, canopy=1, bench=2.3, wood='l', line=1, sores=((0, -2.9, 1.3, .30), (2, .9, .7, .34)), mends=((-1.6, .42, 1, 1.5, 1.3),), up='boards', wheel=1),
    dict(v=0, lit=0, roof='thatch', style=2, lean=(-.026, .010), sag=.26, shut=2, bars=2, doorbars=2, wood='r', sores=((0, 2.35, .75, .36), (3, -.7, 1.5, .4)), mends=((1.2, .5, 1, 1.7, 1.5), (-1.6, .3, -1, 1.2, 1.2))),
    dict(v=2, lit=1, roof='thatch', style=3, lean=(.008, -.018), sag=.32, dormer=1.9, bench=-3.4, wood='l', box=1, line=1, sores=((0, 3.6, .8, .28),), mends=((-2.6, .45, 1, 1.9, 1.4),)),
    dict(v=0, lit=0, roof='shake', style=1, lean=(.030, .012), sag=.17, canopy=1, bars=0, wood='l', tools=1, sores=((0, -2.6, 1.5, .33), (1, 1.4, .9, .45)), mends=((1.1, .40, 1, 1.5, 1.4), (-1.1, .35, -1, 1.7, 1.6)), hide=1),
    dict(v=2, lit=0, roof='thatch', style=2, lean=(-.012, .020), sag=.36, dormer=-2.6, bars=2, wood='r', sores=((0, 1.95, 1.3, .42), (0, -3.6, .6, .3)), mends=((.4, .5, 1, 1.8, 1.7), (2.8, .3, 1, 1.2, 1.0)), up='boards'),
    dict(v=1, lit=0, roof='shake', style=3, lean=(-.018, -.020), sag=.16, canopy=1, bars=2, wheel=1, wood='r', sores=((0, .95, .6, .28), (3, .6, 1.2, .4)), mends=((1.9, .42, 1, 1.4, 1.3),), up='boards'),
    dict(v=0, lit=1, roof='thatch', style=3, lean=(.014, -.010), sag=.20, canopy=1, box=1, bench=-1.75, line=1, wood='l', tools=1, garland=1, sores=((0, -2.75, .5, .24),), mends=((-1.0, .5, 1, 1.3, 1.1),)),
]


def house(k, lod):
    c = HOUSES[k]
    M = K(20 + k, lod)
    v, (w, d) = c['v'], SIZE[c['v']]
    two, lit = v == 1, c['lit']
    base, hw = .55, 2.45
    kind = 'warm' if lit else 'cold'
    # plinth
    if lod < 2:
        wm.shell(M, w + .30, d + .30, -1.4, base - .02, STONE, 2.0, (.36, 1.2)[lod], .045 if lod == 0 else 0, r=.14, bulge=.03, seed=k)
    else:
        for x, z, yaw, L in ((0, d / 2 + .15, 0, w + .3), (0, -d / 2 - .15, np.pi, w + .3), (w / 2 + .15, 0, np.pi / 2, d + .3), (-w / 2 - .15, 0, -np.pi / 2, d + .3)):
            M.push(x, 0, z, yaw)
            M.quad([-L / 2, -1.4, 0], [L / 2, -1.4, 0], [L / 2, base, 0], [-L / 2, base, 0], STONE, uv=((0, 0), (L / 2, 0), (L / 2, -1), (0, -1)))
            M.pop()
    q = [[-w / 2 - .13, base, d / 2 + .13], [w / 2 + .13, base, d / 2 + .13], [w / 2 + .13, base, -d / 2 - .13], [-w / 2 - .13, base, -d / 2 - .13]]
    M.quad(*q, STONE, uv=((0, 0), (w / 2, 0), (w / 2, d / 2), (0, d / 2)), tint=(.8, .8, .77))
    # openings where the old house had them
    dx = -1.6 if v == 2 else .4
    front = [(dx, 0, 1.0, 1.95), (.6 if v == 2 else -1.7, .95, .62, .72)] + ([(w / 2 - 1.3, .95, .62, .72)] if w > 6.5 else [])
    rng = M.rng
    sides = [[(rng.uniform(-.22, .22) * L, .95, .62, .72)] for L in (w, d, d)]
    walls = [(0, d / 2, 0, w, front), (0, -d / 2, np.pi, w, sides[0]), (w / 2, 0, np.pi / 2, d, sides[1]), (-w / 2, 0, -np.pi / 2, d, sides[2])]
    if v == 2:
        walls[2] = (*walls[2][:4], [(1.75, .95, .5, .6)])                     # the shed covers the rest
    for i, (x, z, yaw, L, holes) in enumerate(walls):
        M.push(x, base, z, yaw)
        soots = [(a, b + hh, .34) for a, b, ww, hh in holes if b > .1 and (i + k) % 2 == 0] + ([(dx, 1.95, .4)] if i == 0 and not lit else [])
        wall(M, L, hw, holes, seed=k * 5 + i, shade=shade_of(hw, soots, k * 9 + i))
        frame(M, L, hw, holes, c['style'])
        for j, (a, b, ww, hh) in enumerate(holes):
            if b < .1:
                door(M, a, ww, hh, bars=c.get('doorbars', 0), tint=((.98, .88, .8), (.72, .84, .86), (1.05, .8, .62))[k % 3])
            else:
                kd = kind if i == 0 or (i + k) % 3 == 0 else 'dark'
                window(M, a, b, kd, ww, hh, shut=c.get('shut', 1) if (i + j + k) % 3 or c.get('shut') == 2 else 0, bars=c.get('bars', 0) if (i + j) % 2 else 0, box=bool(c.get('box')) and i == 0)
        for (si, a, b, r) in c['sores']:
            if si == i:
                sore(M, a, b, r, k * 7 + i)
        M.pop()
    M.push(0, base, d / 2)
    for dep, top_, z, wide in ((.46, -.04, .28, 1.45), (.44, -.29, .68, 1.75)):  # two worn steps
        if lod == 0:
            a = rng.uniform(.42, .58)
            for x0, x1 in ((0, a), (a, 1)):
                M.push(dx + ((x0 + x1) / 2 - .5) * wide, top_ - .62, z, yaw=rng.uniform(-.03, .03))
                M.box((x1 - x0) * wide * .985, .62 + rng.uniform(-.012, .012), dep, 0, 0, 0, CUT, wob=.022, cham=.07, seg=.24, tint=np.array([.86, .85, .82]) * rng.uniform(.8, 1.05), tex=1.6)
                M.pop()
        else:
            M.box(wide, .60, dep, dx, top_ - .60, z, CUT, tint=(.8, .8, .78))
    if lit:
        M.note('lamp', dx + .82, 1.72, .36)
        if lod < 2:
            wm.lantern(M, dx + .82, 1.72, .36, bracket=.04)
            M.lamp(dx + .82, 1.72, .36, 2.3, .95)
    M.pop()
    top, ww, dd = base + hw, w, d
    if two:
        ww, dd = w + .5, d + .5
        for sz in ((1, -1) if lod == 0 else ()):
            for x in np.arange(-w / 2 + .3, w / 2, .62):
                M.beam([x, top + .02, sz * (d / 2 - .1)], [x, top + .02, sz * (dd / 2 + .09)], .15, .17, WOOD, tint=DARK, seg=2)
        M.quad([-ww / 2, top + .06, -dd / 2], [ww / 2, top + .06, -dd / 2], [ww / 2, top + .06, dd / 2], [-ww / 2, top + .06, dd / 2], PLANK, uv=((0, 0), (3, 0), (3, 2), (0, 2)), tint=(.35, .33, .3))
        for i, (x, z, yaw, L) in enumerate(((0, dd / 2, 0, ww), (0, -dd / 2, np.pi, ww), (ww / 2, 0, np.pi / 2, dd), (-ww / 2, 0, -np.pi / 2, dd))):
            holes = [(-1.6, .80, .62, .72), (1.6, .80, .62, .72)] if i == 0 else [(rng.uniform(-.18, .18) * L, .80, .62, .72)]
            M.push(x, top, z, yaw)
            bar(M, [-L / 2 - .04, .08, .03], [L / 2 + .04, .08, .03], .24, .2, wob=.02, caps=True)
            M.push(0, .17, 0)
            if c.get('up') == 'boards' and k == 5:
                M.quad([-L / 2, 0, -.02], [L / 2, 0, -.02], [L / 2, 2.2, -.02], [-L / 2, 2.2, -.02], WOOD, tint=(.13, .12, .11)) if lod == 0 else None
                if lod == 0:
                    M.parts.pop()
                    wall(M, L, 2.2, holes, WOOD, seed=i, step=3, disp=0, tint=(.13, .12, .11))
                    boards(M, L, 2.2, holes, z=.02)
                else:
                    wall(M, L, 2.2, holes, PLANK, tex=2.2, seed=i, rot=True)
                for s in (-1, 1):
                    bar(M, [s * (L / 2 - .08), 0, .05], [s * (L / 2 - .08), 2.2, .05], .18, .12)
            else:
                wall(M, L, 2.2, holes, seed=k * 5 + 20 + i, shade=shade_of(2.2, [(a, b + hh, .3) for a, b, _, hh in holes[:1]], k + 40 + i, .2))
                frame(M, L, 2.2, holes, c['style'] + i % 2)
            for j, (a, b, w1, hh) in enumerate(holes):
                window(M, a, b, (kind if (i == 0 and j == k % 2) or i == 2 else 'dark'), w1, hh, shut=(1, 0, 1, 0)[(i + j + k) % 4], box=False, bars=2 * (not lit and i == 0 and j == (k + 1) % 2))
            M.pop()
            M.pop()
        top += .17 + 2.2
    rise = dd * .68
    ov, th = .52, .36
    M.sores = []
    if c['roof'] == 'thatch':
        if lod < 2:
            wm.thatch(M, ww, dd, top + .02, rise, over=ov, thick=th, sag=c['sag'], seed=k)
        else:
            plain_roof(M, ww, dd, top + .02, rise, ov, th, THATCH, 2.6, (1.0, .97, .9))
        f, ln = roof_at(ww, dd, top + .02, rise, ov, th, c['sag'])
        for a, t, s, mw, mh in c['mends']:
            mend(M, f, ln, a, t, s, mw, mh, seed=int(a * 7) + k)
        if lod == 0:
            for j in range(9):                                                # cushions of moss
                s, a, t = (1, -1)[j % 2], rng.uniform(-ww / 2, ww / 2), rng.uniform(.15, .95)
                cushion(M, f, a, t, s, rng.uniform(.07, .22), j)
    else:
        if lod < 2:
            shake_roof(M, ww, dd, top + .10, rise, over=.45, sag=c['sag'], seed=k)
        else:
            plain_roof(M, ww, dd, top + .10, rise, .45, .1, SHAKE, 2.0, (1, 1, 1))
        f, ln = roof_at(ww, dd, top + .10, rise, .45, .08, c['sag'])
        for a, t, s, mw, mh in c['mends']:
            mend(M, f, ln, a, t, s, mw, mh, seed=k, layer=SHEET_L if c.get('hide') and s > 0 else PLANK, tint=(1.5, 1.4, 1.3) if c.get('hide') and s > 0 else (1.1, 1.1, 1.05))
    for s in (1, -1):
        gable(M, s * ww / 2, dd, top, rise, s, c.get('up', 'plaster'), hole=(rise * .47, .40, .46) if s > 0 else None)
    M.push(ww / 2, top, 0, np.pi / 2)
    pane(M, 0, rise * .47, .40, .46, -.02, 'dark') if lod < 2 else None
    M.pop()
    if 'dormer' in c:
        dormer(M, c['dormer'], dd, top, rise, 'cold' if lit else 'dark')
    chimney(M, ww * .24, -dd * .18, top, rise, .36 if lod == 0 else 1.3, lit)
    if v == 2:
        shed(M, w, d, base, k)
    # things that belong to the people who live here
    if c.get('canopy'):
        canopy(M, dx, base + 2.28, d / 2, 1.9, .80 if not two else .72, k)
    if lod < 2 and 'bench' in c:
        M.push(c['bench'], 0, d / 2 + .42)
        M.beam([-.72, .47, 0], [.72, .47, 0], .30, .07, WOOD, tint=WARM, seg=.8)
        for x in (-.52, .52):
            M.beam([x, -.3, 0], [x, .44, 0], .24, .09, WOOD, tint=WARM, seg=2)
        M.pop()
    if 'wood' in c:
        s = -1 if c['wood'] == 'l' or v == 2 else 1
        M.push(s * (w / 2 + .08), 0, -.8 if k % 2 else .55, s * np.pi / 2)
        woodpile(M, 2.0, 5)
        M.pop()
    if lod == 0:
        clutter(M, c, k, w, d, dx, base)
    if c.get('line') and lod == 0:
        washing(M, w, d, base)
    if c.get('garland') or lit:
        for s in (-1, 1):
            M.note('hook', s * ww * .47, top - .10, dd / 2 + .30)
    lx, lz = c['lean']
    H = top + rise

    def settle(P):
        y = np.clip(P[:, 1] - .3, 0, None)
        Q = P.copy()
        Q[:, 0] += lx * y * (1 + .05 * y)
        Q[:, 2] += lz * y * (1 + .04 * y)
        Q[:, 1] -= y * .012 * (1 + np.sin(P[:, 0] * .8 + k)) * np.clip(P[:, 0] / w + .5, 0, 1)
        return Q
    M.bend(settle)
    M.places['chimney'] = [np.asarray(settle(np.array([[ww * .24, top + rise + 1.15, -dd * .18]]))[0])] if lit else []
    return M


def plain_roof(M, w, d, y, rise, over, thick, layer, tex, tint):
    f, ln = roof_at(w, d, y, rise, over, thick, .10)
    L = w + 2 * over
    xs = np.linspace(-L / 2, L / 2, 4)
    for s in (1, -1):
        P = np.array([f(x, t, s, o) for x in xs for t, o in ((0, 0), (.5, 0), (1, -thick * .25), (1, -thick), (0, -thick))])
        T = [q for i in range(3) for j in range(4) for a in [i * 5 + j] for q in ([a, a + 1, a + 6], [a, a + 6, a + 5])] + [[0, 4, 3], [0, 3, 2], [0, 2, 1]] + [[15, 18, 19], [15, 17, 18], [15, 16, 17]]
        T = np.array(T)[:, ::1 if s > 0 else -1]
        uv = np.array([(x / tex, t * ln / tex) for x in xs for t in (0, .5, .98, 1.02, 1.5)])
        M.add(P, T, uv, layer, col=np.tile(np.array([1.02, .98, .8, .35, .25])[:, None] * np.array(tint), (4, 1)))


def cushion(M, f, x, t, side, r, seed):
    """A flat cushion of moss with two small ones beside it."""
    rng = np.random.default_rng(seed)
    for k, (dx, dt, s) in enumerate(((0, 0, 1), (1.3, .10, .55), (-.9, .22, .42))):
        n = 8 if k == 0 else 5
        a = np.arange(n) / n * TAU
        u, w, q = x + dx * r, t + dt * r, r * s
        rim = [f(u + np.cos(b) * q * e * 1.25, w + np.sin(b) * q * e * .20, side, -.012) for b, e in zip(a, rng.uniform(.65, 1.25, n))]
        mid = [f(u + np.cos(b) * q * .62, w + np.sin(b) * q * .10, side, .030 * s) for b in a]
        P = np.array([f(u, w, side, .040 * s)] + mid + rim)
        T = np.array([v for i in range(n) for j in [(i + 1) % n] for v in ([0, 1 + i, 1 + j], [1 + i, 1 + n + i, 1 + n + j], [1 + i, 1 + n + j, 1 + j])])
        g = np.array([.62, .80, .36]) * rng.uniform(.75, 1.05)
        M.add(P, T[:, ::-1] if side > 0 else T, P[:, [0, 2]] / 1.2, THATCH, col=np.vstack([np.tile(g, (n + 1, 1)), np.tile(g * .62, (n, 1))]))


def dormer(M, x, dd, top, rise, kind):
    """Small window in the roof with a roof of shakes of its own."""
    zf, w, h = dd / 2 - .30, 1.0, .82
    yb = top + rise * (1 - zf / (dd / 2)) + .28
    yt = yb + h
    back = lambda y: (1 - (y - top - .30) / rise) * dd / 2
    M.push(x, 0, 0)
    M.push(0, yb - .15, zf)
    wall(M, w, h + .15, [(0, .30, .56, .52)], WOOD, seed=3, step=.6, disp=.004, depth=.08, tint=(.9, .86, .82), rot=False)
    window(M, 0, .30, kind, .56, .52, z=-.06)
    for s in (-1, 1):
        bar(M, [s * (w / 2 - .05), 0, .03], [s * (w / 2 - .05), h + .15, .03], .11, .10)
    M.pop()
    for s in (-1, 1):
        q = [[s * w / 2, yb - .15, zf], [s * w / 2, yt, zf], [s * w / 2, yt, back(yt) - .2], [s * w / 2, yb - .15, back(yb) - .2]]
        M.quad(*(q[::-1] if s > 0 else q), WOOD, uv=((0, 0), (0, .9), (.8, .9), (.8, 0)), tint=(.8, .76, .72))
    g = .42                                                               # its gable
    P = [[-w / 2 - .12, yt, zf + .0], [w / 2 + .12, yt, zf], [0, yt + g, zf]]
    M.add(P, [[0, 1, 2]], [(0, 0), (1, 0), (.5, .4)], WOOD, tint=(.7, .66, .62))
    for s in (-1, 1):
        a, b = np.array([s * (w / 2 + .24), yt - .10]), np.array([0, yt + g + .06])
        n = (4, 1, 1)[M.lod]
        for i in range(n):
            p, r = b + (a - b) * i / n, b + (a - b) * min(1, (i + 1.1) / n)
            r = r + np.array([0, .03])
            q = [[p[0], p[1], zf + .2], [r[0], r[1], zf + .2], [r[0], r[1], back(r[1]) - .35], [p[0], p[1], back(p[1]) - .35]]
            M.quad(*(q if s > 0 else q[::-1]), SHAKE, uv=[(k, i * .111 + .0) for k in (0,)] and (((0, i * .111), (0, i * .111 + .11), (.9, i * .111 + .11), (.9, i * .111)) if s > 0 else ((.9, i * .111), (.9, i * .111 + .11), (0, i * .111 + .11), (0, i * .111))), tint=np.ones(3) * M.rng.uniform(.85, 1.1))
        M.beam([a[0], a[1] + .0, zf + .2], [0, yt + g + .05, zf + .2], .04, .13, WOOD, tint=DARK, seg=2)
    M.pop()


def chimney(M, cx, cz, top, rise, step, lit):
    M.push(cx, 0, cz)
    if M.lod < 2:
        wm.shell(M, .86, .82, top + .2, top + rise + 1.05, TOWER, 1.9, step, .035 if M.lod == 0 else 0, r=.07, seed=31, tint=(1.05, 1.02, 1.0))
    else:
        for a in range(4):
            M.push(yaw=a * np.pi / 2)
            M.quad([-.42, top, .42], [.42, top, .42], [.42, top + rise + 1.05, .42], [-.42, top + rise + 1.05, .42], TOWER, uv=((0, 0), (.4, 0), (.4, -2), (0, -2)))
            M.pop()
    q = M.parts[-1]
    q['c'] = q['c'] * (1 - .70 * np.clip((q['p'][:, 1] - (top + rise + .15)) / .9 + noise(q['p'], 2.2, 3) * .35, 0, 1))[:, None]
    if M.lod < 2:
        for k in range(4):
            a = k * np.pi / 2
            M.push(np.sin(a) * .36, top + rise + 1.0, np.cos(a) * .36, a)
            M.box(.98, .17, .24, 0, 0, 0, STONE, wob=.015, tint=(.34, .32, .31), seg=.5)
            M.pop()
    M.quad([-.36, top + rise + 1.08, .36], [.36, top + rise + 1.08, .36], [.36, top + rise + 1.08, -.36], [-.36, top + rise + 1.08, -.36], WOOD, tint=(.05, .05, .05))
    M.pop()


def shed(M, w, d, base, k):
    """Lean-to on the right side of the long house."""
    x0, x1, z0, z1 = w / 2, w / 2 + 2.2, -d * .1 - d * .35, -d * .1 + d * .35
    for (ax, az, yaw, L, h0) in (((x0 + x1) / 2, z1, 0, 2.2, 0), ((x0 + x1) / 2, z0, np.pi, 2.2, 1), (x1, (z0 + z1) / 2, np.pi / 2, z1 - z0, 2)):
        M.push(ax, base - .35, az, yaw)
        hole = [(-.2, 0, 1.0, 1.6)] if h0 == 0 else []
        H = lambda q, s=(1 if h0 == 0 else -1): 1.85 + (-s * q + 1.1) * .40 if h0 < 2 else 1.85 + q * 0
        if M.lod == 0:
            boards(M, L, 2, hole, topfn=lambda q: float(H(q)), z=0)
            M.quad([-L / 2, 0, -.05], [L / 2, 0, -.05], [L / 2, float(H(L / 2)), -.05], [-L / 2, float(H(-L / 2)), -.05], WOOD, tint=(.09, .085, .08))
        else:
            M.quad([-L / 2, 0, 0], [L / 2, 0, 0], [L / 2, float(H(L / 2)), 0], [-L / 2, float(H(-L / 2)), 0], PLANK, uv=((0, 0), (0, L / 2), (1, L / 2), (1, 0)))
        if hole:
            door(M, -.2, 1.0, 1.6, z=.02, tint=(.9, .86, .82))
        M.box(L, .5, .1, 0, -.75, -.02, STONE, tint=(.7, .7, .68))
        M.pop()
    n, nu = (9, 5) if M.lod == 0 else (1, 1)
    a, b = np.array([x0 - .1, base + 2.62]), np.array([x1 + .32, base + 1.42 + .0])
    for i in range(n):
        p, q = a + (b - a) * i / n, a + (b - a) * min(1, (i + 1.1) / n) + [0, .035]
        zz = np.linspace(z1 + .28, z0 - .28, nu + 1)
        P = np.vstack([np.c_[np.full(nu + 1, p[0]), np.full(nu + 1, p[1]), zz], np.c_[np.full(nu + 1, q[0]), q[1] + M.fine.uniform(-.01, .01, nu + 1), zz], np.c_[np.full(nu + 1, q[0]), np.full(nu + 1, q[1] - .05), zz]])
        T = [t for j in range(nu) for m in (0, nu + 1) for t in ([m + j, m + nu + 1 + j, m + nu + 2 + j], [m + j, m + nu + 2 + j, m + j + 1])]
        v = i / 9 if M.lod == 0 else 0
        M.add(P, T, np.vstack([np.c_[-zz / 2, zz * 0 + v], np.c_[-zz / 2, zz * 0 + v + (.11 if M.lod == 0 else 1.2)], np.c_[-zz / 2, zz * 0 + v]]), SHAKE, tint=np.ones(3) * M.fine.uniform(.85, 1.1))


def canopy(M, x, y, z, w, dep, seed):
    """Little roof over the door on two brackets."""
    M.push(x, y, z)
    n = (4, 1, 1)[M.lod]
    a, b = np.array([.42, .0]), np.array([.0, dep])                          # (y, z)
    for i in range(n):
        p, q = a + (b - a) * i / n, a + (b - a) * min(1, (i + 1.1) / n) + [.03, 0]
        M.quad([-w / 2, q[0], q[1]], [w / 2, q[0], q[1]], [w / 2, p[0], p[1]], [-w / 2, p[0], p[1]], SHAKE, uv=((seed * .2, i / 9 + .11), (seed * .2 + w / 2, i / 9 + .11), (seed * .2 + w / 2, i / 9), (seed * .2, i / 9)), tint=np.ones(3) * M.fine.uniform(.85, 1.1))
    M.quad([-w / 2, a[0] - .05, 0], [w / 2, a[0] - .05, 0], [w / 2, -.05, dep], [-w / 2, -.05, dep], WOOD, tint=(.35, .33, .3), uv=((0, 0), (w, 0), (w, 1), (0, 1)))
    if M.lod < 2:
        M.beam([-w / 2, -.03, dep], [w / 2, -.03, dep], .07, .09, WOOD, tint=DARK, seg=2)
        for s in (-1, 1):
            M.beam([s * (w / 2 - .12), -.05, dep - .04], [s * (w / 2 - .12), .38, .02], .07, .09, WOOD, tint=DARK, seg=2)
            M.beam([s * (w / 2 - .12), -.62, .05], [s * (w / 2 - .12), -.06, dep - .12], .08, .08, WOOD, tint=DARK, seg=.4)
    M.pop()


def woodpile(M, L, rows):
    """Split logs stacked against a wall behind (z 0), seen from +z."""
    n = int(L / .25)
    if M.lod:
        h = rows * .2 + .1
        x, y, w, hh = rect('end1', .02)
        M.beam([-L / 2, h / 2, .32], [L / 2, h / 2, .32], .58, h, BARK, tint=(.8, .75, .7))
        return
    for r in range(rows):
        for k in range(n - r % 2):
            q = -L / 2 + (k + .5 + (r % 2) * .5) * .25
            rr = M.fine.uniform(.095, .128)
            rlog(M, [q, .02 + r * .2 + rr, .04], [q + M.fine.uniform(-.02, .02), .02 + r * .2 + rr, .60 + M.fine.uniform(-.07, .05)], rr, 6, seg=3, end=('end0', 'end1', 'end1')[int(M.fine.integers(3))])
    for s in (-1, 1):
        M.beam([s * (L / 2 + .06), -.2, .3], [s * (L / 2 + .02), rows * .21 + .1, .3], .08, .08, WOOD, tint=(1.1, 1, .9), seg=.6)


def bucket(M, x, y, z, s=1.0, fill=None, hoop=True):
    M.push(x, y, z, yaw=M.fine.uniform(0, 6), s=s)
    n = 12 if M.lod == 0 else 7
    wm.lathe(M, [(0, .02), (.13, .0), (.165, .30), (.148, .30), (.125, .06), (0, .05)], n, PLANK, tex=.5, tint=(1.0, .95, .88))
    if M.lod == 0:
        for yy, r in ((.05, .141), (.23, .162)):
            i = len(M.parts)
            wm.lathe(M, [(r, yy), (r + .004, yy + .015), (r, yy + .035)], 12, WOOD, tint=IRON)
            fit(M, i, 'iron', .6)
        pts = [np.array([np.cos(a) * .16, .29 + np.sin(a) * .15, .0]) for a in np.linspace(.0, np.pi, 7)]
        for p, q in zip(pts, pts[1:]):
            iron(M, p, q, .012, .012, caps=False)
    if fill is not None:
        a = np.arange(10) / 10 * TAU
        P = np.vstack([[0, .245, 0], np.c_[np.sin(a) * .15, np.full(10, .235), np.cos(a) * .15]])
        M.add(P, [[0, 1 + i, 1 + (i + 1) % 10] for i in range(10)], P[:, [0, 2]], PLASTER, tint=fill)
    M.pop()


def basket(M, x, y, z, r=.24, h=.26, fill=None):
    M.push(x, y, z, yaw=M.fine.uniform(0, 6))
    i = len(M.parts)
    wm.lathe(M, [(0, .01), (r * .72, .0), (r * .95, h * .6), (r, h), (r * 1.03, h + .015), (r * .93, h), (r * .7, h * .4)], 14 if M.lod == 0 else 7, WOOD, tex=.4)
    fit(M, i, 'wicker', .5)
    if fill:
        fill(r * .8, h)
    M.pop()


def ball(M, x, y, z, r, tint, layer=PLASTER, n=7, sy=1.0, warm=0):
    wm_l = [(0, -r * sy)] + [(r * np.sin(a), -r * sy * np.cos(a)) for a in np.linspace(0, np.pi, (n if M.lod == 0 else 4) + 1)[1:-1]] + [(0, r * sy)]
    M.push(x, y, z, yaw=M.fine.uniform(0, 6))
    wm.lathe(M, wm_l, n if M.lod == 0 else 5, layer, tex=.6, tint=tint)
    M.pop()


def clutter(M, c, k, w, d, dx, base):
    rng = M.fine
    if c.get('wheel'):
        M.push(w / 2 + .32 if k != 5 else -w / 2 - .32, .02, .9, (np.pi / 2 + .06) * (1 if k != 5 else -1), pitch=-.16)
        wm.wheel(M, .56)
        M.pop()
    if c.get('tools'):
        for i, (q, ln) in enumerate(((1.35, 1.75), (1.62, 1.6))):
            x = w / 2
            foot, top_ = [x + .55, .0, q], [x + .12, ln, q + .1]
            M.beam(foot, top_, .035, .035, WOOD, tint=(1.3, 1.15, .95), wob=.01, seg=.8)
            if i == 0:
                M.beam([x + .12, ln, q - .22], [x + .12, ln, q + .42], .045, .04, WOOD, tint=(1.2, 1.05, .9), seg=2)
                for a in np.arange(-.18, .42, .1):
                    M.beam([x + .12, ln, q + a], [x + .22, ln - .02, q + a], .014, .014, WOOD, tint=(1.1, 1, .85), seg=2, caps=False)
            else:
                for a in (-.07, 0, .07):
                    iron(M, [x + .12, ln, q + .1], [x + .07, ln + .28, q + .1 + a], .014, .014, caps=False)
    s = -1 if (k % 2) else 1
    bx = dx + s * 1.05 if abs(dx + s * 1.05) < w / 2 - .3 else dx - s * 1.05
    if k in (0, 3, 6):                                                     # a rain barrel at the corner
        M.push(-w / 2 + .42, -.05, d / 2 + .45)
        wm.lathe(M, [(.27, 0), (.33, .22), (.345, .45), (.33, .68), (.285, .9), (.265, .9), (.27, .74)], 14, PLANK, tex=.7, tint=(.95, .9, .84))
        for y in (.12, .30, .60, .78):
            i = len(M.parts)
            r = np.interp(y, [0, .22, .45, .68, .9], [.27, .33, .345, .33, .285])
            wm.lathe(M, [(r + .004, y - .022), (r + .009, y), (r + .004, y + .022)], 14, WOOD)
            fit(M, i, 'iron', .6)
        a = np.arange(12) / 12 * TAU
        P = np.vstack([[0, .76, 0], np.c_[np.sin(a) * .29, np.full(12, .76), np.cos(a) * .29]])
        M.add(P, [[0, 1 + i, 1 + (i + 1) % 12] for i in range(12)], P[:, [0, 2]], PLASTER, tint=(.10, .10, .11))
        M.pop()
    if k in (1, 4):                                                        # goods that nobody took inside
        basket(M, bx, base - .28, d / 2 + .30)
        bucket(M, bx + s * .40, base - .56, d / 2 + .34, 1.1)
    if k in (2, 5):
        M.beam([dx - s * .80, .10, d / 2 + .50], [dx - s * .72, 1.55, d / 2 + .06], .03, .03, WOOD, tint=(1.3, 1.15, .95), seg=.8)      # broom
        for i in range(16):
            M.beam([dx - s * .80, .36, d / 2 + .44], [dx - s * .80 + rng.uniform(-.13, .13), -.02, d / 2 + .52 + rng.uniform(-.05, .08)], .016, .016, THATCH, tint=(.9, .75, .55), seg=3, caps=False)
    # chopping block
    q = -w / 2 - 1.0 if c.get('wood') == 'l' or c['v'] == 2 else w / 2 + 1.0
    z = (-.8 if k % 2 else .55) + 1.35
    rlog(M, [q, -.1, z], [q + .02, .42, z], .21, 12, seg=.3)
    if k % 2 == 0:
        M.beam([q + .04, .45, z], [q + .42, .80, z + .30], .035, .028, WOOD, tint=(1.35, 1.15, .9), seg=2)
        iron(M, [q - .03, .39, z - .04], [q + .09, .50, z + .06], .045, .15)
    for i in range(6):
        a = i * 1.1 + k
        p, t = np.array([q + np.cos(a) * .42, .05, z + np.sin(a) * .42]), np.array([np.cos(a * 2.3), 0, np.sin(a * 2.3)]) * .19
        rlog(M, p - t, p + t, .062, 5, seg=3, end='end0')


def washing(M, w, d, base):
    z0, y0 = -d / 2 - .40, base + 1.80
    for x in (-w * .36, w * .36):
        M.beam([x, y0, -d / 2 + .05], [x, y0 + .03, z0 - .03], .05, .05, WOOD, tint=WARM, seg=2)
    sg = lambda x: y0 - .13 * (1 - (x / (w * .36)) ** 2)
    rope(M, [[x, sg(x), z0] for x in np.linspace(-w * .36, w * .36, 9)], .008)
    for a, cw, ch, tint in ((-w * .20, .95, 1.05, (1.0, .97, .92)), (w * .05, .62, .74, (.75, .36, .24)), (w * .24, .8, .95, (.72, .78, .86))):
        def cloth(u, v, s):
            xx = a + (u - .5) * cw * (1 - .05 * v)
            return np.stack([xx, sg(xx) + .01 - v * ch + .03 * v * np.sin(u * 7), z0 + .035 * np.sin(u * 13 + a * 5) * (.3 + v) + .05 * v * np.sin(u * 4 + a) + s * .006], 1)
        for s in (1, -1):
            i = len(M.parts)
            M.grid(lambda u, v: cloth(u, v, s), 12, 5, PLASTER, lambda u, v: (u * cw, v * ch), tint=tint, flip=s > 0)
            fit(M, i, 'linen', 1.6)


# ------------------------------------------------------------------ hut, barn, mill

def cone_roof(M, prof, n, layer, tex, seed, jag=.05, steps=None):
    """Round roof from rings [(r, y)] from top to eave; every ring overlaps the next."""
    prof = np.array(prof, float)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(prof, axis=0).T))])
    rows = steps or max(2, int(s[-1] / .30))
    t = np.linspace(0, s[-1], rows + 1)
    for i in range(rows):
        q0, q1 = t[i], min(s[-1], t[i + 1] + .035)
        r0, y0 = np.interp(q0, s, prof[:, 0]), np.interp(q0, s, prof[:, 1])
        r1, y1 = np.interp(q1, s, prof[:, 0]), np.interp(q1, s, prof[:, 1])
        a = np.arange(n + 1) / n * TAU
        w = noise(np.stack([np.sin(a) * 3, a * 0 + i, np.cos(a) * 3], 1), 1.2, seed) * jag
        up = .04
        A = np.c_[np.sin(a) * r0, a * 0 + y0, np.cos(a) * r0]
        B = np.c_[np.sin(a) * (r1 + w + up * .5), y1 + up + w * -.4, np.cos(a) * (r1 + w + up * .5)]
        C = np.c_[np.sin(a) * (r1 - .10), a * 0 + y1 - .05, np.cos(a) * (r1 - .10)]
        k = n + 1
        P = np.vstack([A, B, B, C])
        T = [x for j in range(n) for x in ([j, k + j, k + j + 1], [j, k + j + 1, j + 1], [2 * k + j, 3 * k + j, 3 * k + j + 1], [2 * k + j, 3 * k + j + 1, 2 * k + j + 1])]
        rep = max(1, round(TAU * max(r1, .3) / tex))
        u = a / TAU * rep + M.rng.uniform(0, 1)
        dv = (q1 - q0) / tex if layer != SHAKE else .111
        v0 = q0 / tex if layer != SHAKE else i / 9
        tone = M.rng.uniform(.86, 1.12)
        mo = np.clip(noise(np.stack([np.sin(a) * 2, a * 0 + i * .4, np.cos(a) * 2], 1), .9, seed + 5) * 1.6 - .2, 0, 1)[:, None]
        c = tone * (1 - mo * np.array([.32, .08, .46]))
        M.add(P, T, np.vstack([np.c_[u, u * 0 + v0], np.c_[u, u * 0 + v0 + dv], np.c_[u, u * 0], np.c_[u, u * 0 + .05]]), layer, col=np.vstack([c * .84, c * 1.05, c * .42, c * .30]))
        q = M.parts[-1]
        for m in range(4):
            e = q['n']
            e[m * k] = e[m * k + n] = unit(e[m * k] + e[m * k + n])


def rounds(M, prof, n, layer, tex, holes=(), step=.4, disp=.05, seed=0, depth=.5, tint=(1, 1, 1), shade=None, bulge=.04, inner=False):
    """Round wall r(y) with openings (angle, y, width, height); reveals go `depth` inwards. prof [(r, y)] upwards."""
    prof = np.array(prof, float)
    R = lambda y: np.interp(y, prof[:, 1], prof[:, 0])
    st = step * (1, 2.4, 30)[M.lod]
    Rm = prof[:, 0].mean()
    ed = [c for a, y, w, h in holes for c in (a - w / 2 / R(y), a + w / 2 / R(y))]
    ed = [c % TAU for c in ed]
    an = edges(0, TAU, ed, max(st / Rm, TAU / 64 if M.lod == 0 else TAU / 20) if M.lod < 2 else TAU / 14)          # far away: round enough for the outline
    ys = edges(prof[0, 1], prof[-1, 1], [*prof[1:-1, 1], *[c for a, y, w, h in holes for c in (y, y + h)]], st)
    A, Y = [q.ravel() for q in np.meshgrid(an, ys, indexing='ij')]
    na, ny = len(an), len(ys)
    fade = np.ones(len(A))
    for a, y, w, h in holes:
        da = np.abs((A - a + np.pi) % TAU - np.pi) * R(Y)
        fade *= np.clip(np.maximum(da - w / 2, np.abs(Y - y - h / 2) - h / 2) / .15, 0, 1)
    q = np.stack([np.sin(A) * Rm, Y, np.cos(A) * Rm], 1)
    rr = R(Y) + (noise(q, 1.9, seed) * disp + noise(q, .6, seed + 3) * bulge) * fade
    P = np.stack([np.sin(A) * rr, Y, np.cos(A) * rr], 1)
    T = []
    for i in range(na - 1):
        for j in range(ny - 1):
            ca, cy = (an[i] + an[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
            if any(abs((ca - a + np.pi) % TAU - np.pi) * R(cy) < w / 2 and y < cy < y + h for a, y, w, h in holes):
                continue
            a, b = i * ny + j, (i + 1) * ny + j
            T += [[a, b, b + 1], [a, b + 1, a + 1]]
    T = np.array(T)[:, ::-1 if inner else 1]
    rep = max(1, round(TAU * Rm / tex))
    c = np.ones((len(A), 3)) * np.asarray(tint)
    if shade is not None:
        c = c * shade(A, Y)
    M.add(P, T, np.stack([A / TAU * rep, -Y / tex], 1), layer, col=c)
    n = M.parts[-1]['n']
    n[:ny] = n[-ny:] = unit(n[:ny] + n[-ny:])
    for a, y, w, h in (() if inner else holes):
        f, s = np.array([np.sin(a), 0, np.cos(a)]), np.array([np.cos(a), 0, -np.sin(a)])
        o = lambda u, v, k: f * (np.sqrt(max(R(v) ** 2 - u * u, .01)) - k) + s * u + np.array([0, v, 0])
        g, kw = depth, dict(tint=(.62, .60, .57))
        b, t = y, y + h
        l, r = -w / 2, w / 2
        M.quad(o(l, b, 0), o(l, b, g), o(l, t, g), o(l, t, 0), layer, uv=((0, 0), (g / tex, 0), (g / tex, -h / tex), (0, -h / tex)), **kw)
        M.quad(o(r, b, g), o(r, b, 0), o(r, t, 0), o(r, t, g), layer, uv=((0, 0), (g / tex, 0), (g / tex, -h / tex), (0, -h / tex)), **kw)
        M.quad(o(l, b, 0), o(r, b, 0), o(r, b, g), o(l, b, g), layer, uv=((0, 0), (w / tex, 0), (w / tex, .2), (0, .2)), **kw)
        M.quad(o(l, t, g), o(r, t, g), o(r, t, 0), o(l, t, 0), layer, uv=((0, 0), (w / tex, 0), (w / tex, .2), (0, .2)), **kw)
    return R


def surround(M, w, h, arch=True, t=.26, dep=.22, tint=(.92, .92, .9)):
    """Dressed stones around an opening; local plane, foot of the opening at y 0."""
    if M.lod == 2:
        return
    rng = M.rng
    n = max(2, int(round(h / .42)))
    for s in (-1, 1):
        cut = np.r_[0, np.cumsum(rng.uniform(.72, 1.35, n))]                 # courses of unequal height
        cut *= h / cut[-1]
        for k in range(n):
            ww = t * ((1.35 if k % 2 else .95) + rng.uniform(-.22, .26))
            M.box(ww, (cut[k + 1] - cut[k]) * .97, dep + rng.uniform(-.03, .05), s * (w / 2 + ww / 2 - .02), cut[k], rng.uniform(-.025, .025), CUT, wob=.034, cham=.17, seg=.5, tint=np.array(tint) * rng.uniform(.8, 1.1), tex=1.5, back=False)
    if arch:                                                                # wedge stones along a flat ellipse, joint on joint
        m = 9
        ax, ay = w / 2 + t * .55, (w / 2 + t * .55) * .56
        at = lambda a: np.array([np.cos(a) * ax, np.sin(a) * ay])
        e = np.linspace(-.03, np.pi + .03, 400)
        s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(at(e), axis=1), axis=0))]
        cuts = np.interp(np.linspace(0, s_[-1], m + 1), s_, e)
        out_ = lambda a: unit(np.array([np.cos(a) / ax, np.sin(a) / ay]))     # the joints stand square on the curve, neighbours share them
        for k in range(m):
            key, z0, z1 = k == m // 2, -dep / 2, dep / 2 * (1 + rng.uniform(-.03, .03)) + (.045 if k == m // 2 else 0)
            gap, lo, hi = .010, -t * .52, t * (.80 if k == m // 2 else .62 + rng.uniform(-.03, .03))
            a0, a1 = cuts[k], cuts[k + 1]
            run = unit(at(a1) - at(a0)) * gap
            C = np.array([at(a0) + out_(a0) * lo + run, at(a0) + out_(a0) * hi + run, at(a1) + out_(a1) * hi - run, at(a1) + out_(a1) * lo - run]) + [0, h - .02]
            mid_, cc = C.mean(0), .030
            I = mid_ + (C - mid_) * (1 - cc / np.linalg.norm(C - mid_, axis=1))[:, None]
            f3 = lambda q, z: np.c_[q, np.full(4, z)]
            back_, edge_, front_ = f3(C, z0), f3(C, z1 - cc * .8), f3(I, z1 + rng.uniform(-.004, .004, 4))
            shade_, off_ = np.array(tint) * rng.uniform(.78, 1.1), rng.random(2) * 3
            M.quad(*front_, CUT, uv=I / 1.5 + off_, tint=shade_)
            for i in range(4):
                j = (i + 1) % 4
                w_ = np.linalg.norm(C[j] - C[i]) / 1.5
                M.quad(front_[i], edge_[i], edge_[j], front_[j], CUT, uv=np.array([I[i], C[i], C[j], I[j]]) / 1.5 + off_, tint=shade_ * .95)
                M.quad(edge_[i], back_[i], back_[j], edge_[j], CUT, uv=np.array([[0, 0], [0, dep / 1.5], [w_, dep / 1.5], [w_, 0]]) + off_, tint=shade_ * .85)
    else:
        M.box(w + t * 2.3, .30, dep * 1.15, 0, h, 0, CUT, wob=.022, cham=.11, seg=.5, tint=tint, tex=1.5, back=False)


def hut(lod):
    """Round cottage beside the Lampenhaus (radius 2.6)."""
    M = K(60, lod)
    r = 2.6
    rounds(M, [(r + .20, -1.4), (r + .13, .5)], 1, STONE, 2.0, step=.36, disp=.05, seed=4)
    holes = [(0, .5, .9, 1.62), (1.35, 1.15, .55, .62), (-1.5, 1.15, .55, .62)]
    sh = shade_of(2.3, [(1.35 * r, 1.77, .3)], 60, .5)
    rounds(M, [(r, .5), (r, 2.35)], 1, PLASTER, 2.6, holes, .42, .03, 9, .16, shade=lambda A, Y: sh(A * r, Y - .5))
    for k in range(0, 12):
        a = (k + .5) / 12 * TAU
        if lod < 2 and all(abs((a - h[0] + np.pi) % TAU - np.pi) * r > h[2] / 2 + .08 for h in holes):
            M.push(yaw=a)
            bar(M, [0, .5, r + .02], [M.rng.uniform(-.06, .06), 2.32, r + .02], .16, .12)
            M.pop()
    M.push(0, .5, r - .03)
    door(M, 0, .9, 1.6, z=-.06, tint=(.85, .8, .74))
    M.pop()
    M.box(1.3, .25, .6, 0, .22, r + .34, STONE, tint=(.8, .8, .78), wob=.02, seg=.4)
    for a, y, w, h in holes[1:]:
        M.push(yaw=a)
        M.push(0, 0, r)
        window(M, 0, y, 'cold' if a > 0 else 'dark', w, h, z=-.12, shut=int(a > 0), bars=2 * (a < 0))
        M.pop()
        M.pop()
    n = (26, 13, 8)[lod]
    cone_roof(M, [(.10, 5.05), (.55, 4.35), (1.35, 3.35), (2.55, 2.42), (3.32, 1.98)], n, THATCH, 2.4, 6, .07, steps=(9, 5, 2)[lod])
    if lod < 2:
        wm.lathe(M, [(.0, 5.5), (.10, 5.35), (.22, 5.02), (.34, 4.72), (.20, 4.70)][::-1], 9, THATCH, tex=1.0, tint=(.8, .74, .6))
        M.beam([0, 5.2, 0], [.03, 5.75, .02], .07, .07, WOOD, tint=DARK)
    if lod == 0:
        rng = np.random.default_rng(5)
        P, T, uv, C, N = [], [], [], [], []
        for k in range(520):                                               # single straws at the eave
            a = rng.uniform(0, TAU)
            f = np.array([np.sin(a), 0, np.cos(a)])
            s = np.array([np.cos(a), 0, -np.sin(a)])
            p = f * rng.uniform(3.22, 3.34) + np.array([0, rng.uniform(1.95, 2.10), 0])
            dr = unit(f * rng.uniform(.5, 1) - np.array([0, rng.uniform(.4, 1.1), 0]) + s * rng.uniform(-.25, .25))
            i, wd = len(P), rng.uniform(.006, .015)
            P += [p - s * wd, p + s * wd, p + dr * rng.uniform(.08, .24)]
            T += [[i, i + 1, i + 2], [i, i + 2, i + 1]]
            u0 = rng.random()
            uv += [(u0, 0), (u0 + .05, 0), (u0 + .02, .2)]
            C += [np.ones(3) * q * rng.uniform(.7, 1.2) for q in (.5, .5, 1.1)]
            N += [unit(f + np.array([0, .4, 0]))] * 3
        M.add(P, T, uv, THATCH, col=np.array(C), N=N)
        bucket(M, -1.0, -.02, r + .42)
        basket(M, 1.0, -.02, r + .40, .22, .24)
        M.push(-2.5, 0, 1.55, -1.02)
        woodpile(M, 1.5, 4)
        M.pop()
    M.bend(lambda P: P + np.stack([.022 * np.clip(P[:, 1], 0, None), 0 * P[:, 0], -.03 * np.clip(P[:, 1] - 1, 0, None)], 1))
    return M


def barn(lod):
    """Barn of the farm: 9 × 6.6 m of old planks; the gate is a real opening with a dim hall behind it (its two wings are parts of their own)."""
    M = K(64, lod)
    w, d, base, hw = 9.0, 6.6, .6, 3.4
    top, rise = base + hw, d * .62
    gate = (0, 0, 3.10, 2.95)
    if lod < 2:
        wm.shell(M, w + .30, d + .30, -1.4, base, STONE, 2.0, (.36, 1.2)[lod], .05 if lod == 0 else 0, r=.14, bulge=.03, seed=8)
    walls = [(0, d / 2, 0, w, [gate]), (0, -d / 2, np.pi, w, [(2.4, 1.6, .7, .6)]), (w / 2, 0, np.pi / 2, d, []), (-w / 2, 0, -np.pi / 2, d, [(-1.2, 1.5, .7, .6)])]
    for i, (x, z, yaw, L, holes) in enumerate(walls):
        M.push(x, base, z, yaw)
        if lod == 2:
            M.quad([-L / 2, -2, .15], [L / 2, -2, .15], [L / 2, 0, .15], [-L / 2, 0, .15], STONE, uv=((0, 0), (L / 2, 0), (L / 2, -1), (0, -1)))
        if lod == 0:
            boards(M, L, hw, holes)
            wall(M, L, hw, holes, WOOD, step=5, disp=0, depth=.10, tint=(.055, .05, .045))       # darkness between the planks
            M.parts[-1 - 4 * len(holes)]['p'] += M.stack[-1][:3, :3] @ np.array([0, 0, -.05])
        else:
            wall(M, L, hw, holes, PLANK, tex=2.0, step=1.2, disp=.01, rot=True, tint=(1.05, 1.03, 1.0), seed=i)
        b = lambda p, q, s=.2: bar(M, [p[0], p[1], .06], [q[0], q[1], .06], s, .13)
        if lod < 2:
            for s in (-1, 1):
                b((s * (L / 2 - .09), 0), (s * (L / 2 - .09), hw), .22)
            b((-L / 2, hw - .1), (L / 2, hw - .1), .22)
            if i == 0:
                for s in (-1, 1):
                    b((s * 1.68, 0), (s * 1.68, hw), .24)
                    b((s * 1.80, hw * .50), (s * (L / 2 - .2), hw - .2))
                    b((s * 1.80, hw * .46), (s * (L / 2 - .2), hw * .46), .16)
                b((-1.8, 3.06), (1.8, 3.06), .24)
            else:
                b((-L / 2 + .2, hw * .5), (L / 2 - .2, hw * .5), .17)
                for s in (-1, 1):
                    b((s * (L / 2 - .2), hw * .1), (s * L * .22, hw * .48), .16)
        for a, y, ww, hh in holes:
            if y > .1:
                M.quad([a - ww / 2, y, -.09], [a + ww / 2, y, -.09], [a + ww / 2, y + hh, -.09], [a - ww / 2, y + hh, -.09], WOOD, tint=(.05, .05, .05))
                for t in (.3, .7):
                    bar(M, [a - ww / 2 - .1, y + hh * t, .07], [a + ww / 2 + .1, y + hh * t + .05, .07], .12, .04, tint=(1.1, 1.0, .9))
        M.pop()
    # the hall
    iw, z1, z0, y0 = w / 2 - .12, d / 2 - .14, -d / 2 + .12, base - .02
    k = dict(tint=(.52, .48, .44))
    if lod < 2:
        M.quad([-iw, y0, z1], [iw, y0, z1], [iw, y0, z0], [-iw, y0, z0], THATCH, uv=((0, 0), (3.4, 0), (3.4, 2.4), (0, 2.4)), tint=(.95, .82, .62))
        M.quad([-iw, y0, z0], [iw, y0, z0], [iw, top + 1.6, z0], [-iw, top + 1.6, z0], PLANK, uv=((0, 0), (0, 4.4), (2.5, 4.4), (2.5, 0)), **k)
        for s in (-1, 1):
            q = [[s * iw, y0, z0], [s * iw, y0, z1], [s * iw, top, z1], [s * iw, top, z0]]
            M.quad(*(q if s < 0 else q[::-1]), PLANK, uv=((0, 0), (0, 3), (1.7, 3), (1.7, 0)), **k)
        M.quad([-iw, top - .05, z0], [iw, top - .05, z0], [iw, top - .05, z1], [-iw, top - .05, z1], WOOD, uv=((0, 0), (4, 0), (4, 3), (0, 3)), tint=(.16, .15, .14))
        for s in (-1, 1):
            M.beam([s * 1.75, y0, -.4], [s * 1.75, top, -.4], .22, .22, WOOD, tint=(.9, .84, .78))
            M.beam([s * 1.75, top - .8, -.4], [s * .9, top - .1, -.4], .14, .14, WOOD, tint=(.85, .8, .74))
        M.beam([-iw, top - .15, -.4], [iw, top - .15, -.4], .22, .24, WOOD, tint=(.85, .8, .74))
        # hay in the back, a ladder, a lantern on the middle beam

        def hay(u, v):
            x, z = (u - .5) * 5.6, z0 + .1 + v * 1.9
            y = 1.75 * np.sin(np.clip(u, 0, 1) * np.pi) ** .5 * np.clip(1 - v, 0, 1) ** .7
            return np.stack([x, y0 + y + noise(np.stack([x, z, x * 0], 1), 1.6, 4) * .22, z], 1)
        M.grid(hay, 14 if lod == 0 else 6, 7 if lod == 0 else 3, THATCH, lambda u, v: (u * 2.6, v * 1.3), tint=(1.35, 1.15, .82), flip=True)
        M.places.setdefault('barnlamp', []).append(np.array([.55, 2.75, -.4]))
        wm.lantern(M, .55, 2.75, -.40)
        for q in M.parts:
            if (q['g'] > .9).all():
                q['q'][:] = G_BARN
        rope(M, [[.55, 3.03, -.4], [.55, top - .2, -.4]], .010)
        ins = lambda P: (np.abs(P[:, 0]) < w / 2 - .02) & (P[:, 2] < d / 2 + .02) & (P[:, 2] > -d / 2) & (P[:, 1] < top)
        M.lamp(.55, 2.70, -.40, 6.0, 1.6, G_BARN, ins)
    if lod == 0:
        for s in (-1, 1):
            M.beam([-2.6 + s * .2, y0, -1.0], [-2.6 + s * .2, top - .1, -1.7], .05, .07, WOOD, tint=(1.2, 1.08, .95), seg=1)
        for i in range(8):
            t = (i + .7) / 8.4
            M.beam([-2.8, y0 + (top - .1 - y0) * t, -1.0 - .7 * t], [-2.4, y0 + (top - .1 - y0) * t, -1.0 - .7 * t], .04, .04, WOOD, tint=(1.2, 1.08, .95), seg=2)
        for i in range(3):
            M.push(2.5 + (i % 2) * .3, y0, -.1 - i * .55, M.rng.uniform(-.3, .3))
            M.box(.62, .70, .42, 0, 0, 0, SHEET_L, wob=.05, cham=.35, seg=.18)
            M.pop()
            fit(M, len(M.parts) - 3, 'linen', 1.2)
            for q in M.parts[-3:]:
                q['c'] = q['c'] * np.array([.75, .62, .44])
        # scythe and yoke beside the gate, a trough
        M.beam([-2.75, .1, d / 2 + .42], [-2.62, 2.0, d / 2 + .13], .035, .035, WOOD, tint=(1.3, 1.15, .95), seg=.8, wob=.02)
        pts = [np.array([-2.62 + t * .72, 2.02 - .20 * t * t, d / 2 + .15 + .03 * t]) for t in np.linspace(0, 1, 6)]
        for p, q in zip(pts, pts[1:]):
            iron(M, p, q, .012, .06, caps=False)
        M.push(3.15, 0, d / 2 + .48)
        for s in (-1, 1):
            M.beam([-.75, .40, s * .20], [.75, .40, s * .20], .05, .34, WOOD, tint=(1, .94, .86), seg=.8)
            M.beam([s * .72, .40, -.2], [s * .72, .40, .2], .05, .32, WOOD, tint=(1, .94, .86), seg=2)
            M.beam([s * .5, -.3, 0], [s * .5, .24, 0], .1, .34, WOOD, tint=(1, .94, .86), seg=2)
        M.quad([-.72, .42, .18], [.72, .42, .18], [.72, .42, -.18], [-.72, .42, -.18], PLASTER, tint=(.12, .12, .12))
        M.pop()
    if lod < 2:
        wm.thatch(M, w, d, top + .02, rise, over=.58, thick=.40, sag=.38, seed=21)
    else:
        plain_roof(M, w, d, top + .02, rise, .58, .40, THATCH, 2.6, (.95, .92, .86))
    f, ln = roof_at(w, d, top + .02, rise, .58, .40, .38)
    for a, t, s, mw, mh in ((-2.4, .30, 1, 2.0, 1.7), (2.2, .55, 1, 1.6, 1.4), (1.0, .4, -1, 2.2, 1.8)):
        mend(M, f, ln, a, t, s, mw, mh, seed=int(a * 3) + 5)
    if lod == 0:
        for j in range(26):
            cushion(M, f, M.rng.uniform(-w / 2, w / 2), M.rng.uniform(.15, .95), (1, -1)[j % 2], M.rng.uniform(.08, .26), j)
    for s in (1, -1):
        gable(M, s * w / 2, d, top, rise, s, 'boards', hole=(.55, .95, 1.05))
        M.push(s * w / 2, top, 0, s * np.pi / 2)
        M.quad([-.47, .55, -.05], [.47, .55, -.05], [.47, 1.6, -.05], [-.47, 1.6, -.05], WOOD, tint=(.045, .042, .04))
        if lod < 2:
            M.beam([0, 2.35, -.3], [0, 2.35, 1.0], .15, .18, WOOD, tint=DARK)
            rope(M, [[0, 2.24, .85], [.01, 1.1, .85], [.0, .2, .86]], .014)

            def tuft(u, v):
                return np.stack([(u - .5) * .92, .56 + .42 * np.sin(u * np.pi) * (1 - v) + v * -.06, .10 * np.sin(v * np.pi) + .02 + v * .10], 1)
            M.grid(tuft, 8, 4, THATCH, lambda u, v: (u * .4, v * .3), tint=(1.4, 1.2, .85), flip=True)
        M.pop()
    M.bend(lambda P: P + np.stack([.016 * np.clip(P[:, 1] - .4, 0, None), -.05 * np.clip(P[:, 1] / 4, 0, 1) * (np.sin(P[:, 0] * .55 + 1) + .2), .010 * np.clip(P[:, 1] - .4, 0, None) * np.sin(P[:, 0] * .5)], 1) * (P[:, 1:2] > .62))
    return M


def barn_wing(side, lod):
    """Wing of the barn gate; hinge at x 0, reaches towards −side·x."""
    M = K(66 + side, lod)
    w, h, s = 1.52, 2.90, -side
    n = 6 if lod == 0 else 2
    for k in range(n):
        x = s * (k + .5) * w / n
        M.beam([x, M.rng.uniform(.01, .07), 0], [x, h - M.rng.uniform(0, .05), 0], w / n * .97, .05, WOOD, up=(0, 0, 1), tint=np.array([1.08, 1.0, .93]) * M.rng.uniform(.78, 1.12), wob=.004, seg=1.5, cham=.12, tex=1.0)
    for z in (.045, -.045):
        for y in (.35, 2.45):
            M.beam([s * .03, y, z], [s * (w - .03), y, z], .17, .045, WOOD, up=(0, 0, 1), tint=DARK, seg=1)
        a, b = (s * .10, .46), (s * (w - .12), 2.34)
        M.beam([a[0], a[1], z], [b[0], b[1], z], .15, .045, WOOD, up=(0, 0, 1), tint=DARK, seg=1)
    for y in (.35, 2.45):
        iron(M, [s * .0, y, .075], [s * .95, y, .075], .07, .012, up=(0, 0, 1))
        iron(M, [s * -.01, y - .1, .05], [s * -.01, y + .1, .05], .06, .06)
    if side > 0:
        iron(M, [s * (w - .14), 1.25, .06], [s * (w - .14), 1.55, .06], .04, .05)
    return M


def mill(lod):
    """Tower mill: stone foot, eight boarded sides, cap of shakes; the sails are a part of their own."""
    M = K(70, lod)
    door_ = (0, .55, 1.0, 1.95)
    rounds(M, [(3.0, -1.4), (2.62, 2.6)], 1, STONE, 2.0, [door_, (2.0, 1.2, .5, .6)], .40, .06, 3, .34)
    M.push(0, .55, 2.80)
    surround(M, 1.0, 1.95, arch=False)
    door(M, 0, 1.0, 1.95, z=-.22, tint=(.95, .85, .76))
    M.pop()
    M.box(1.7, .45, .75, 0, .08, 3.2, STONE, tint=(.8, .8, .78), wob=.02, seg=.4)
    M.box(1.9, .30, .6, 0, -.12, 3.75, STONE, tint=(.75, .75, .73), wob=.02, seg=.4)
    M.push(yaw=2.0)
    M.push(0, 0, 2.72)
    window(M, 0, 1.2, 'dark', .5, .6, z=-.2, bars=2)
    M.pop()
    M.pop()
    R0, R1, y0, y1 = 2.66, 1.80, 2.55, 9.2
    c8 = np.cos(np.pi / 8)
    for k in range(8):
        a = k * TAU / 8
        M.push(yaw=a)
        tilt = np.arctan2((R0 - R1) * c8, y1 - y0)
        M.push(0, y0, R0 * c8, pitch=-tilt)
        H = (y1 - y0) / np.cos(tilt)
        half = lambda y: np.tan(np.pi / 8) * (R0 + (R1 - R0) * y / H) * c8
        holes = [(0, 2.7, .62, .76)] if k in (0, 3, 6) else []
        if lod == 0:
            rows = 27
            M.quad([-half(0), 0, -.05], [half(0), 0, -.05], [half(H), H, -.05], [-half(H), H, -.05], WOOD, tint=(.06, .055, .05))
            for i in range(rows):
                y = i / rows * H
                h = H / rows
                tone = M.fine.uniform(.74, 1.15) * np.array([1.0, .97, .93])
                if M.fine.random() < .035:
                    continue
                seg = [(-half(y), half(y))]
                for hx, hy, hw, hh in holes:
                    if hy - .05 < y + h / 2 < hy + hh + .05:
                        seg = [(-half(y), hx - hw / 2), (hx + hw / 2, half(y))]
                for p, q in seg:
                    e = M.fine.uniform(-.012, .012)
                    u0 = M.fine.uniform(0, 3)
                    M.add([[p, y - .02 + e, .055], [q, y - .02 - e, .055], [q, y + h * 1.05, .0], [p, y + h * 1.05, .0], [p, y - .02 + e, -.01], [q, y - .02 - e, -.01]], [[0, 1, 2], [0, 2, 3], [4, 5, 1], [4, 1, 0]],
                          [(0 + u0, p), (0 + u0, q), (.23 + u0, q), (.23 + u0, p), (u0, p), (u0, q)], WOOD, col=np.vstack([tone * 1.05, tone * 1.05, tone * .68, tone * .68, tone * .4, tone * .4]))
        else:
            M.add([[-half(0), 0, 0], [half(0), 0, 0], [half(H), H, 0], [-half(H), H, 0]], [[0, 1, 2], [0, 2, 3]], [(-half(0) / 2, 0), (half(0) / 2, 0), (half(H) / 2, -H / 2), (-half(H) / 2, -H / 2)], PLANK, tint=(1, .98, .95))
        for hx, hy, hw, hh in holes:
            window(M, hx, hy, 'dark', hw, hh, z=.0, bars=2 * (k == 3))
            for s in (-1, 1):
                bar(M, [s * (hw / 2 + .05), hy - .05, .05], [s * (hw / 2 + .05), hy + hh + .05, .05], .11, .11)
            bar(M, [-hw / 2 - .1, hy + hh + .06, .06], [hw / 2 + .1, hy + hh + .06, .06], .12, .13)
        M.pop()
        M.pop()
        if lod < 2:
            a += np.pi / 8
            M.beam([np.sin(a) * (R0 + .02), y0 - .05, np.cos(a) * (R0 + .02)], [np.sin(a) * (R1 + .02), y1, np.cos(a) * (R1 + .02)], .20, .20, WOOD, up=(np.sin(a), 0, np.cos(a)), tint=DARK, seg=1.6)
    if lod < 2:
        wm.lathe(M, [(2.60, 2.42), (2.80, 2.50), (2.78, 2.66), (2.62, 2.70)], 8, WOOD, tex=2, tint=DARK)
    wm.lathe(M, [(1.76, 9.05), (2.02, 9.12), (2.05, 9.32), (1.8, 9.34)], (20, 10, 8)[lod], WOOD, tex=2, tint=DARK)
    # cap: a small boat-shaped roof that carries the axle
    cone_roof(M, [(.12, 11.55), (.75, 11.25), (1.55, 10.45), (2.02, 9.75), (2.24, 9.25)], (26, 12, 8)[lod], SHAKE, 2.0, 9, .02, steps=(10, 4, 2)[lod])
    M.beam([0, 11.4, 0], [0, 12.15, 0], .09, .09, WOOD, tint=DARK)
    M.push(0, 8.6, 1.0)
    M.beam([0, 0, -.6], [0, 0, 2.05], .34, .34, WOOD, tint=(.72, .66, .6), cham=.3)
    M.box(1.15, .95, 1.05, 0, -.50, 1.0, WOOD, tint=(.7, .66, .62), cham=.04, seg=.6)
    for s in (-1, 1):
        q = [[0, .80, 1.62], [s * .72, .36, 1.62], [s * .72, .36, -.2], [0, .80, -.2]]
        M.quad(*(q[::-1] if s > 0 else q), SHAKE, uv=((0, 0), (0, .42), (.9, .42), (.9, 0)))
    M.pop()
    if lod < 2:
        for i, (a, t) in enumerate(((.72, .12), (.98, .14))):                 # worn millstones against the foot
            M.push(np.sin(a) * 3.32, .0, np.cos(a) * 3.32, a, pitch=-.24)
            n = 22 if lod == 0 else 10
            q = np.arange(n + 1) / n * TAU
            r, y = .66 - i * .10, .60 - i * .10
            ring = lambda rr, z: np.c_[np.sin(q) * rr, y + np.cos(q) * rr, q * 0 + z]
            P = np.vstack([ring(r, -t), ring(r, t), ring(r, t), ring(.10, t + .015), ring(.10, -t)])
            k = n + 1
            T = [x for m in (0, 2, 3) for j in range(n) for x in ([m * k + j, m * k + k + j + 1, m * k + k + j], [m * k + j, m * k + j + 1, m * k + k + j + 1])]
            uv = np.vstack([np.c_[q * .5, q * 0], np.c_[q * .5, q * 0 + .1], P[2 * k:, :2] / 1.4])
            M.add(P, np.array(T)[:, ::-1], uv, PLASTER, tint=(.46, .46, .45))
            M.pop()
    if lod == 0:
        for i in range(4):                                                    # sacks by the door
            M.push(-1.25 - (i % 3) * .36, (.0, .0, .0, .55)[i], 2.95 - (i % 3) * .22, M.rng.uniform(-.5, .5), pitch=-.12)
            n0 = len(M.parts)
            M.box(.42, .62, .30, 0, 0, 0, SHEET_L, wob=.05, cham=.38, seg=.16)
            fit(M, n0, 'linen', 1.2)
            for q in M.parts[n0:]:
                q['c'] = q['c'] * np.array([.80, .68, .50])
            M.pop()
    return M


def sails(lod):
    """Four sails with torn canvas in the x-y plane; turns about z."""
    M = K(74, lod)
    n0 = len(M.parts)
    for k in range(4):
        M.push(roll=k * TAU / 4)
        M.beam([0, .1, 0], [0, 6.2, 0], .19, .15, WOOD, up=(0, 0, 1), tint=(.85, .8, .74), seg=1.2, taper=.7)
        for x in (1.22,) if lod else (.62, 1.22):
            M.beam([x, 1.15, .05], [x, 5.85, .11], .07, .06, WOOD, up=(0, 0, 1), tint=(1, .94, .88), seg=1.6)
        for j in range(13 if lod == 0 else 5):
            y = 1.2 + j * (4.6 / (12 if lod == 0 else 4))
            if (j + k * 3) % 11 == 7:
                continue
            M.beam([-.12, y, .02], [1.27, y + M.rng.uniform(-.02, .02), .12], .055, .045, WOOD, up=(0, 0, 1), tint=(1, .94, .88), seg=2, caps=False)
        top = (5.75, 4.2, 5.75, 3.3)[k]                                         # some of the canvas is gone

        def cloth(u, v):
            x, y = u * 1.18 + .04, 1.2 + v * (top - 1.2)
            y = y + np.where(v > .98, noise(np.stack([u * 6, u * 0 + k, u * 0], 1), 1.3, k) * .35 * (k % 2), 0)
            return np.stack([x, y, .02 - .10 * np.sin(u * np.pi) * (.6 + .4 * np.sin(v * 13)) - .02], 1)
        for s in (1, -1):
            i = len(M.parts)
            M.grid(cloth, 5 if lod == 0 else 2, 12 if lod == 0 else 4, PLASTER, lambda u, v: (u * 1.2, v * 4.5), tint=(1.15, 1.04, .86), flip=s < 0)
            if s < 0:
                M.parts[-1]['n'] *= 1
            fit(M, i, 'linen', 1.7)
        M.pop()
    M.beam([0, 0, -.2], [0, 0, .30], .56, .56, WOOD, tint=(.62, .56, .5), cham=.28)
    n1 = len(M.parts)
    M.beam([0, 0, .16], [0, 0, .33], .34, .34, WOOD, cham=.29)
    fit(M, n1, 'iron', 1)
    return M


# ------------------------------------------------------------------ the house of the lamps

def tower(lod):
    """Veit's Lampenhaus: battered tower (radius 2.6) with a glazed lantern room on brackets under a roof of shakes. Door on +z."""
    M = K(80, lod)
    rng = M.rng
    r = 2.6
    dr = (0, .12, 1.16, 2.12)
    slits = [((.6 + k * 1.7) % TAU, 3.2 + k * 1.875, .30, .92) for k in range(3)]
    prof = [(r * 1.14, -1.5), (r * 1.08, .6), (r, 1.6), (r * .93, 6.9), (r * .92, 8.1)]

    def shade(A, Y):
        q = np.stack([np.sin(A) * 3, Y, np.cos(A) * 3], 1)
        n = noise(q * [1, .35, 1], 1.1, 5)
        c = (1 - .34 * np.clip(1 - (Y - .1) / (.9 + .4 * n), 0, 1) - .22 * np.clip((Y - 6.6 + .8 * n) / 1.4, 0, 1))[:, None] * np.ones(3)
        g = np.clip(noise(q, .7, 8) * 1.4 - .1 + .35 * np.cos(A - 2.6), 0, 1) * np.clip(1.25 - Y / 5.5, 0, 1)
        c = c * (1 - g[:, None] * np.array([.30, .06, .42]))
        for a, y, w, h in slits:
            d = (A - a + np.pi) % TAU - np.pi
            c = c * (1 - .55 * np.exp(-(d * r / (.22 + .12 * np.clip(Y - y - h, 0, 9))) ** 2) * np.clip((Y - y - h) / .1, 0, 1) * np.exp(-np.clip(Y - y - h, 0, 9) / .9))[:, None]
        return c
    rounds(M, prof, 1, TOWER, 2.1, [dr, *slits], .34, .045, 11, .55, shade=shade, bulge=.05)
    if lod < 2:                                                             # course of long stones at a third of the height, plinth ring
        n = 26 if lod == 0 else 13
        for k in range(n):
            a = (k + .5) / n * TAU
            if abs((a + np.pi) % TAU - np.pi) > .32:
                M.push(yaw=a)
                M.box(TAU * 2.9 / n * .97, .26 + rng.uniform(-.03, .03), .30, 0, .42, r * 1.075, STONE, wob=.015, cham=.2, seg=.6, tint=np.ones(3) * rng.uniform(.75, 1.0), tex=1.6, back=False)
                M.pop()
            M.push(yaw=a)
            M.box(TAU * 2.6 / n * 1.0, .19, .30, 0, 4.53, r * .952, STONE, wob=.008, cham=.12, seg=.6, tint=np.array([.80, .74, .64]) * rng.uniform(.62, .80), tex=1.6, back=False)
            M.pop()
    M.push(0, .12, r + .10)
    surround(M, 1.16, 2.12, t=.27, dep=.36)
    if lod < 2:                                                             # keystone with a carved lamp, threshold
        card(M, [-.17, 2.42, .30], [.17, 2.42, .30], [.17, 2.76, .30], [-.17, 2.76, .30], 'carve0', tint=(1.1, 1.1, 1.05)) if lod == 0 else None
    M.pop()
    M.box(1.7, .22, .85, 0, -.06, r + .32, CUT, tint=(.82, .82, .8), wob=.02, seg=.4)
    M.box(2.1, .18, .6, 0, -.14, r + .95, CUT, tint=(.78, .78, .76), wob=.02, seg=.4)
    for a, y, w, h in slits:
        M.push(yaw=a)
        M.push(0, 0, np.interp(y, [q[1] for q in prof], [q[0] for q in prof]))
        pane(M, 0, y, w, h, -.30, 'tower')
        if lod == 0:
            for yy in (.3, .62):
                iron(M, [-w / 2, y + h * yy, -.24], [w / 2, y + h * yy, -.24], .02, .02, caps=False)
            iron(M, [0, y, -.24], [0, y + h, -.24], .02, .02, caps=False)
        M.box(w + .34, .13, .30, 0, y - .13, .02, STONE, tint=(.8, .8, .78), wob=.01, seg=.5) if lod < 2 else None
        M.lamp(0, y + h * .5, .30, 1.2, .5, G_TOWER)
        M.pop()
        M.pop()
    if lod == 2:
        M.quad([-.58, .12, r - .3], [.58, .12, r - .3], [.58, 2.24, r - .3], [-.58, 2.24, r - .3], PLASTER, tint=(.03, .03, .03), glow=.75, grp=G_TOWER, uv=((0, .3), (.3, .3), (.3, 0), (0, 0)))
    # lantern room on brackets
    y0, y1, R = 8.1, 10.35, 2.62
    if lod < 2:
        for k in range(16):
            a = k / 16 * TAU
            M.push(yaw=a)
            M.beam([0, 7.95, 2.0], [0, 7.95, R + .32], .16, .18, WOOD, tint=DARK, seg=2)
            M.beam([0, 7.30, 2.38], [0, 7.88, R + .16], .12, .12, WOOD, tint=DARK, seg=2)
            M.pop()
    rg = lambda q, y, w, h, t=DARK, n=16: [M.beam([np.sin(a) * q, y, np.cos(a) * q], [np.sin(b) * q, y, np.cos(b) * q], w, h, WOOD, tint=t, seg=2, caps=False, wob=.004) for a, b in ((k / n * TAU, (k + 1.03) / n * TAU) for k in range(n))]
    wm.lathe(M, [(1.9, y0 - .06), (R + .34, y0 - .06), (R + .36, y0), (R + .34, y0 + .06), (1.7, y0 + .07)], (32, 16, 8)[lod], WOOD, tex=1.2, tint=(.72, .68, .63))
    if lod < 2:
        rg(R, y0 + .16, .16, .18)
        rg(R, y1 - .08, .18, .20)
        rg(R - .02, y0 + .80, .10, .10)
    n = 8
    for k in range(n):
        M.push(yaw=(k + .5) / n * TAU)
        q = R * np.cos(np.pi / n)
        w = 2 * R * np.sin(np.pi / n)
        if lod < 2:
            M.beam([w / 2, y0 + .05, q], [w / 2, y1, q], .19, .19, WOOD, tint=DARK, seg=.9)
            boards(M, w - .16, .62, z=q - .02, tint=(.95, .9, .85), ragged=0) if False else None
        M.push(0, y0 + .16, q)
        if lod == 0:
            boards(M, w - .16, .60, tint=(.95, .9, .85), ragged=.0)
        else:
            M.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, .62, 0], [-w / 2, .62, 0], PLANK, uv=((0, 0), (0, w / 2), (.3, w / 2), (.3, 0)))
        a0, h = .68, y1 - y0 - .16 - .16 - .68                                # the glazing, small panes in lead
        half = (w - .19) / 4
        for s in (-1, 1):
            pane(M, s * half, a0, 2 * half - .04, h, -.03, 'tower')
            if lod == 0:
                for t in (.34, .67):
                    M.beam([s * half - half, a0 + h * t, -.005], [s * half + half, a0 + h * t, -.005], .03, .03, WOOD, up=(0, 0, 1), tint=DARK, seg=2, caps=False, wob=.001)
                M.beam([s * half, a0, -.005], [s * half, a0 + h, -.005], .03, .03, WOOD, up=(0, 0, 1), tint=DARK, seg=2, caps=False, wob=.001)
        if lod < 2:
            M.beam([0, a0, .0], [0, a0 + h, .0], .08, .08, WOOD, up=(0, 0, 1), tint=DARK, seg=2)
            M.lamp(0, a0 + h * .5, .45, 1.4, .55, G_TOWER)
        M.pop()
        M.pop()
    cone_roof(M, [(.10, 13.35), (.85, 12.35), (1.9, 11.10), (2.75, 10.35), (3.24, 10.02)], (34, 16, 9)[lod], SHAKE, 2.0, 14, .02, steps=(17, 5, 2)[lod])
    if lod < 2:
        i = len(M.parts)
        wm.lathe(M, [(.16, 13.05), (.10, 13.4), (.05, 13.62), (.12, 13.72), (.05, 13.84), (.0, 14.35)], 8, WOOD, tint=IRON)
        fit(M, i, 'iron', .8)
        for k in range(16 if lod == 0 else 8):
            a = k / (16 if lod == 0 else 8) * TAU
            M.beam([np.sin(a) * 2.3, 10.55, np.cos(a) * 2.3], [np.sin(a) * 3.16, 9.99, np.cos(a) * 3.16], .08, .10, WOOD, tint=(.5, .46, .42), seg=2, caps=False)
    # inside
    if lod == 0:
        ri = 2.02
        rounds(M, [(ri, .10), (ri, 3.05)], 1, TOWER, 2.1, [dr], .6, .02, 4, tint=(.80, .76, .70), inner=True)
        a = np.arange(24) / 24 * TAU
        for y, s, l, t in ((.10, 1, PLANK, (.85, .8, .72)), (3.05, -1, PLANK, (.45, .42, .38))):
            P = np.vstack([[0, y, 0], np.c_[np.sin(a) * 2.2, a * 0 + y, np.cos(a) * 2.2]])
            M.add(P, np.array([[0, 1 + i, 1 + (i + 1) % 24] for i in range(24)])[:, ::s], P[:, [2, 0]] / 1.8, l, tint=t)
        M.quad([-.58, .121, 1.7], [.58, .121, 1.7], [.58, .121, 2.75], [-.58, .121, 2.75], STONE, uv=((0, 0), (.6, 0), (.6, .5), (0, .5)), tint=(.7, .68, .64))
        for x in (-1.1, 0, 1.1):
            z = np.sqrt(ri * ri - x * x)
            M.beam([x, 2.93, -z], [x, 2.93, z], .16, .2, WOOD, tint=(.8, .74, .68))
        # shelf with lamps, a table with the wick scissors' stand, the first steps of the stair
        for y in (1.05, 1.62):
            M.beam([-1.05, y, -1.62], [1.05, y, -1.62], .30, .05, WOOD, tint=(1, .92, .84), seg=1)
        for i, x in enumerate((-.85, -.42, .02, .46, .88)):
            for y in (1.08, 1.65):
                k = (i + int(y * 9)) % 3
                if k == 0:
                    wm.lantern(M, x, y + .18, -1.60, .85)
                    for q in M.parts:
                        if (q['g'] > .9).all() and (q['q'] == 0).all():
                            q['q'][:] = G_TOWER if i != 2 else G_DARK
                elif k == 1:
                    M.push(x, y, -1.6)
                    wm.lathe(M, [(.0, .0), (.075, .0), (.095, .09), (.05, .20), (.035, .27), (.05, .29)], 10, PLASTER, tint=((.42, .26, .16), (.30, .28, .24))[i % 2])
                    M.pop()
                else:
                    candle(M, x, y + .02, -1.58, G_TOWER, .16)
        M.push(-1.20, .10, -.10, .35)
        M.beam([-.38, .78, 0], [.38, .78, 0], .95, .07, WOOD, tint=(1.05, .95, .85), seg=1)
        for sx in (-1, 1):
            for sz in (-1, 1):
                M.beam([sx * .3, 0, sz * .36], [sx * .3, .75, sz * .36], .08, .08, WOOD, tint=(.95, .86, .78), seg=2)
        candle(M, .1, .82, .2, G_TOWER, .12)
        wm.lathe_at(M, -.12, .82, -.18, [(.0, .0), (.11, .0), (.13, .07), (.12, .08), (.09, .03)], 10, (.7, .5, .32))
        M.pop()
        for i in range(7):
            a = 1.15 + i * .24
            M.push(yaw=a)
            M.beam([0, .22 + i * .26, .95], [0, .22 + i * .26, ri], .40, .08, WOOD, tint=(.98, .9, .82), seg=2)
            M.pop()
        for k in range(3):                                                    # lamps hang from the beams
            wm.lantern(M, (-.55, .62, .1)[k], (2.28, 2.16, 2.4)[k], (.55, .1, -.75)[k], .95)
            for q in M.parts:
                if (q['g'] > .9).all() and (q['q'] == 0).all():
                    q['q'][:] = G_TOWER
            rope(M, [[(-.55, .62, .1)[k], (2.56, 2.44, 2.68)[k], (.55, .1, -.75)[k]], [(-.55, .62, .1)[k], 2.9, (.55, .1, -.75)[k]]], .010)
        ins = lambda P: (np.hypot(P[:, 0], P[:, 2]) < 2.25) & (P[:, 1] < 3.2)
        M.lamp(0, 2.2, .3, 4.2, 1.6, G_TOWER, ins)
        jamb = lambda P: (np.abs(P[:, 0]) < 1.4) & (P[:, 2] > 2.0) & (P[:, 1] < 3)
        M.lamp(0, 1.7, 1.9, 3.8, .85, G_TOWER, jamb)
        # his yard: bench, tools, buckets of resin, wood
        M.push(yaw=.80)
        M.push(0, 0, 3.08)
        M.beam([-.85, .47, 0], [.85, .47, 0], .34, .08, WOOD, tint=(1.05, .96, .86), seg=.7)
        for x in (-.62, .62):
            M.box(.24, .45, .30, x, -.02, 0, STONE, wob=.02, tint=(.8, .8, .78), seg=.3)
        wm.lathe_at(M, .55, .51, .0, [(.0, .0), (.05, .0), (.055, .10), (.048, .10), (.04, .02)], 9, (.62, .60, .58))
        M.pop()
        M.pop()
        for i, (a, q, f) in enumerate(((-.42, 3.05, 1), (-.56, 3.30, 1), (-.66, 3.02, 0))):
            bucket(M, np.sin(a) * q, -.02, np.cos(a) * q, 1.15, (.11, .055, .018) if f else None)
        for i, (a, L) in enumerate(((-.95, 1.7), (-1.04, 1.95), (-1.12, 1.5))):
            b, t = np.array([np.sin(a) * 3.25, 0, np.cos(a) * 3.25]), np.array([np.sin(a) * 2.82, L, np.cos(a) * 2.82])
            M.beam(b, t, .04, .04, WOOD, tint=(1.3, 1.15, .95), wob=.01, seg=.7)
            s = np.array([np.cos(a), 0, -np.sin(a)])
            if i == 0:                                                        # snuffer on a long pole
                M.push(*t)
                n0 = len(M.parts)
                wm.lathe(M, [(.07, .0), (.05, .08), (.0, .16)], 8, WOOD)
                fit(M, n0, 'iron', .6)
                M.pop()
            elif i == 1:                                                      # ash shovel, blade up
                iron(M, t - [0, .05, 0], t + [0, .30, 0], .22, .02, up=(np.sin(a), .1, np.cos(a)))
            else:
                M.beam(t - s * .22, t + s * .22, .09, .07, WOOD, tint=(1.1, 1, .88), seg=2)
        M.push(yaw=1.62)
        M.push(0, 0, 2.86)
        woodpile(M, 2.0, 6)
        M.pop()
        M.pop()
        M.push(yaw=-1.7)
        M.push(0, 0, 3.05)
        M.push(0, 0, 0, .4)
        wm.crate(M, 0, 0, 0, .62, .1)
        M.pop()
        basket(M, .72, 0, .1, .26, .28)
        M.pop()
        M.pop()
        # a bracket lamp by the door
        a = .36
        M.push(yaw=a)
        wm.lantern(M, 0, 2.25, r + .42, 1.1, bracket=r - .02)
        for q in M.parts:
            if (q['g'] > .9).all() and (q['q'] == 0).all():
                q['q'][:] = G_TOWER
        M.lamp(0, 2.25, r + .42, 2.3, .9, G_TOWER, lambda P: np.hypot(P[:, 0], P[:, 2]) > 2.4)
        M.pop()
    M.bend(lambda P: P + np.stack([.010 * np.clip(P[:, 1] - 2, 0, None), 0 * P[:, 0], -.006 * np.clip(P[:, 1] - 2, 0, None)], 1))
    return M


def tower_door():
    """Leaf of the tower door; hinge at x 0, reaches to +x; outside is +z."""
    M = K(82, 0)
    M.push(.58, 0, 0)
    door_leaf(M, 1.12, 2.08)
    M.pop()
    return M


def door_leaf(M, w, h):
    n = 5
    for k in range(n):
        a = -w / 2 + (k + .5) * w / n
        M.beam([a, .02, 0], [a, h, 0], w / n * .985, .07, WOOD, up=(0, 0, 1), tint=np.array([1.0, .88, .76]) * M.rng.uniform(.82, 1.1), wob=.003, seg=2, caps=True, cham=.12, tex=1.0)
    for y in (.34, h - .38):
        iron(M, [-w / 2, y, .042], [w * .34, y, .042], .075, .016, up=(0, 0, 1))
        M.beam([-w / 2 + .03, y, -.055], [w / 2 - .03, y, -.055], .16, .05, WOOD, up=(0, 0, 1), tint=(.85, .78, .7), seg=2)
    pts = [np.array([w * .36 + np.sin(a) * .06, h * .47 - .05 + np.cos(a) * .06, .075]) for a in np.linspace(0, TAU, 8)]
    for p, q in zip(pts, pts[1:]):
        iron(M, p, q, .016, .016, caps=False)
    card(M, [-.20, h * .60, .044], [.20, h * .60, .044], [.20, h * .60 + .40, .044], [-.20, h * .60 + .40, .044], 'carve0', tint=(.62, .45, .30))


# ------------------------------------------------------------------ the great beacon

def beacon(lod):
    M = K(90, lod)
    rng = M.rng
    for r, y0, y1, n in ((3.35, -1.2, .27, 22), (3.0, .2, .54, 20), (2.66, .5, .80, 18)):
        if lod == 0:
            for k in range(n):
                M.push(yaw=(k + rng.uniform(-.08, .08)) / n * TAU)
                w = TAU * r / n
                M.box(w * .985, y1 - y0 + rng.uniform(-.015, .015), .62, 0, y0, r - .31, STONE, wob=.018, cham=.13, seg=.45, tint=np.ones(3) * rng.uniform(.78, 1.08), tex=1.7, back=False)
                M.pop()
        else:
            wm.lathe(M, [(r, y0), (r, y1 - .03), (r - .05, y1), (r - .7, y1)], (0, 22, 12)[lod], STONE, tex=2)
    a = np.arange(24) / 24 * TAU
    P = np.vstack([[0, .78, 0], np.c_[np.sin(a) * 2.6, a * 0 + .77, np.cos(a) * 2.6]])
    M.add(P, [[0, 1 + i, 1 + (i + 1) % 24] for i in range(24)], P[:, [0, 2]] / 2, STONE, tint=(.8, .8, .78))
    nich = (0, .80, 1.0, 1.75)
    slits = [(np.pi / 2, 2.6, .20, .9), (-np.pi / 2, 2.6, .20, .9), (np.pi, 2.6, .20, .9)]

    def shade(A, Y):
        q = np.stack([np.sin(A) * 2, Y, np.cos(A) * 2], 1)
        n = noise(q * [1, .4, 1], 1.3, 5)
        soot = np.clip((Y - 3.9 + .9 * n) / 2.0, 0, 1)
        moss = np.clip(noise(q, .9, 9) * 1.5 + .1, 0, 1) * np.clip(1.4 - Y / 2.4, 0, 1)
        return (1 - .52 * soot[:, None]) * (1 - moss[:, None] * np.array([.24, .10, .32]))
    rounds(M, [(2.42, .70), (2.26, 2.2), (2.04, 4.75)], 1, STONE, 2.1, [nich, *slits] if lod < 2 else [], .30, .05, 3, .5, shade=shade, bulge=.03)
    rounds(M, [(2.04, 4.75), (2.30, 5.02), (2.48, 5.18), (2.50, 5.55)], 1, STONE, 2.1, [], .34, .03, 6, shade=shade, bulge=.02)
    P = np.vstack([[0, 5.60, 0], np.c_[np.sin(a) * 2.52, a * 0 + 5.54, np.cos(a) * 2.52]])
    M.add(P, [[0, 1 + i, 1 + (i + 1) % 24] for i in range(24)], P[:, [0, 2]] / 2, STONE, tint=(.32, .31, .30))
    if lod < 2:
        M.push(0, .80, 2.40)
        surround(M, 1.0, 1.75, t=.22, dep=.28)
        if lod == 0:
            M.push(0, 0, -.42)
            door_leaf(M, 1.0, 1.75)
            M.pop()
        else:
            M.quad([-.5, 0, -.4], [.5, 0, -.4], [.5, 1.75, -.4], [-.5, 1.75, -.4], PLANK, uv=((0, 0), (0, .5), (.9, .5), (.9, 0)))
        M.pop()
    for a_, y, w, h in slits if lod < 2 else []:
        M.push(yaw=a_)
        M.quad([-w / 2, y, 1.85], [w / 2, y, 1.85], [w / 2, y + h, 1.85], [-w / 2, y + h, 1.85], WOOD, tint=(.03, .03, .03))
        M.pop()
    for k in range(4):                                                      # buttresses run up into the horns that hold the bowl
        M.push(yaw=(k + .5) * np.pi / 2)
        if lod < 2:
            m = 7 if lod == 0 else 3
            for i in range(m):
                y, h = .72 + i * 4.1 / m, 4.1 / m
                dep = 1.05 - .62 * i / (m - 1)
                M.box(.62 - .02 * i + rng.uniform(-.02, .02), h * .985, dep, rng.uniform(-.015, .015), y, 2.22 - .28 * i / m + dep / 2 - .30, STONE, wob=.018, cham=.10, seg=.45, tint=np.ones(3) * rng.uniform(.75, 1.08) * (1 - .25 * i / m), tex=1.7)
        pts = [np.array([0, y, z]) for y, z in ((5.45, 2.18), (6.1, 2.30), (6.75, 2.22), (7.32, 1.98))]
        for i, (p, q) in enumerate(zip(pts, pts[1:])):
            M.beam(p, q + (q - p) * .02, .46 - .10 * i, .52 - .11 * i, STONE, up=(1, 0, 0), wob=.012, cham=.14, seg=.4, tint=np.ones(3) * (.62 - .10 * i), tex=1.6, taper=.84)
        M.pop()
    if lod < 2:
        for k in range(8):
            M.push(yaw=k * TAU / 8 + (0 if k % 2 else .0))
            if k % 2 == 0:
                M.box(.72, .44 + rng.uniform(-.03, .03), .42, 0, 5.53, 2.26, STONE, wob=.02, cham=.12, seg=.4, tint=np.ones(3) * rng.uniform(.45, .62), tex=1.6)
            M.pop()
    # signs of the wardens around the drum: they wake with the fire
    for k in range(20 if lod < 2 else 0):
        ang = (k + .5) / 20 * TAU
        if min(abs((ang - (j + .5) * np.pi / 2 + np.pi) % TAU - np.pi) for j in range(4)) < .22:
            continue
        M.push(yaw=ang)
        R = 2.045 + (4.75 - 3.7) / 2.55 * .22 + .055
        L = [[(-.10, 0, 0, .34), (0, .34, .10, 0), (.10, 0, -.10, 0)], [(0, -.02, 0, .36), (0, .18, .12, .30), (0, .18, -.12, .30)], [(-.09, .0, -.09, .22), (.09, .0, .09, .22), (-.09, .22, 0, .36), (.09, .22, 0, .36), (0, .06, 0, .18)], [(0, .36, -.11, .18), (-.11, .18, 0, .0), (0, .0, .11, .18), (.11, .18, 0, .36)]][k % 4]
        for x0, y0, x1, y1 in L:
            i = len(M.parts)
            M.beam([x0, 3.52 + y0, R], [x1, 3.52 + y1, R - .02 * (y1 - y0)], .034, .02, PLASTER, up=(0, 0, 1), tint=(.17, .15, .13), seg=3, caps=False, wob=.001, back=False)
            for q in M.parts[i:]:
                q['g'][:], q['q'][:] = .46, G_RUNE
        M.pop()
    if lod < 2:
        for y in (3.36, 4.02):
            n = 24 if lod == 0 else 12
            for k in range(n):
                p, q = k / n * TAU, (k + 1.02) / n * TAU
                R = np.interp(y, [2.2, 4.75], [2.26, 2.04]) + .04
                M.beam([np.sin(p) * R, y, np.cos(p) * R], [np.sin(q) * R, y, np.cos(q) * R], .10, .11, STONE, tint=(.85, .84, .82), seg=2, caps=False, wob=.004)
    # the bowl: riveted iron on the four horns, a hoop with rings
    n = (28, 14, 9)[lod]
    i = len(M.parts)
    wm.lathe(M, [(.30, 6.36), (.80, 6.40), (1.30, 6.62), (1.66, 6.96), (1.86, 7.32), (1.92, 7.34), (1.90, 7.40), (1.80, 7.38), (1.56, 7.02), (1.1, 6.80), (0, 6.72)], n, WOOD, tex=1.0, tint=(2.0, 1.9, 1.8))
    fit(M, i, 'iron', 1.3)
    if lod < 2:
        for k in range(16 if lod == 0 else 8):
            a_ = k / (16 if lod == 0 else 8) * TAU
            s, c = np.sin(a_), np.cos(a_)
            P = [(.80, 6.37), (1.31, 6.59), (1.68, 6.94), (1.89, 7.32)]
            for (r0, y0), (r1, y1) in zip(P, P[1:]):
                iron(M, [s * r0, y0, c * r0], [s * r1, y1, c * r1], .09, .03, up=(s, 0, c), caps=False)
        for r, y in ((1.345, 6.62), (1.90, 7.29)):
            for k in range(n):
                p, q = k / n * TAU, (k + 1.02) / n * TAU
                iron(M, [np.sin(p) * r, y, np.cos(p) * r], [np.sin(q) * r, y, np.cos(q) * r], .05, .09, caps=False)
        iron(M, [0, 5.5, 0], [0, 6.45, 0], .5, .5)
    # wood laid up for the fire
    for ring, (m, r0, y1, rr) in enumerate(((10, 1.30, 8.32, .12), (6, .80, 8.62, .105))):
        for k in range(m if lod < 2 else m // 2):
            a_ = (k + .5 * ring) / (m if lod < 2 else m // 2) * TAU + rng.uniform(-.1, .1)
            p = [np.sin(a_) * r0, 7.0, np.cos(a_) * r0]
            q = [np.sin(a_ + 2.6) * .22, y1 + rng.uniform(-.16, .12), np.cos(a_ + 2.6) * .22]
            i = len(M.parts)
            rlog(M, p, q, rr * rng.uniform(.8, 1.15), 8, seg=.8, end='end0')
            for w in M.parts[i:]:
                w['g'][:] = .30 * np.clip(1.6 - (w['p'][:, 1] - 7.0) / .9, .15, 1)
                w['q'][:] = G_RUNE
    for k in range(9 if lod == 0 else 0):
        a_ = rng.uniform(0, TAU)
        p = np.array([np.sin(a_) * .9, 7.05 + rng.uniform(0, .25), np.cos(a_) * .9])
        t = np.array([np.cos(a_ * 3), rng.uniform(-.1, .3), np.sin(a_ * 3)]) * .5
        M.beam(p - t, p + t, .06, .05, THATCH, tint=(1.1, .9, .65), seg=.5)
    M.note('bowl', 0, 7.32, 0)
    if lod == 0:                                                            # wood and resin on the steps, a ladder up to the bowl
        M.push(yaw=np.pi)
        for s in (-1, 1):
            M.beam([s * .24, .30, 3.15], [s * .22, 7.55, 2.02], .07, .09, WOOD, tint=(1.15, 1.02, .9), seg=1.2)
        for i in range(21):
            t = (i + .6) / 21.5
            M.beam([-.28, .30 + 7.25 * t, 3.15 - 1.13 * t], [.28, .30 + 7.25 * t, 3.15 - 1.13 * t], .045, .045, WOOD, tint=(1.15, 1.02, .9), seg=2)
        M.pop()
        M.push(1.35, .55, 2.75, .45)
        for i in range(9):
            rlog(M, [-.42, .10 + (i // 4) * .17, -.27 + (i % 4) * .18 + (i // 4) * .09], [.42, .10 + (i // 4) * .17, -.25 + (i % 4) * .18 + (i // 4) * .09], .088, 7, seg=2, end='end0')
        M.pop()
        bucket(M, -1.25, .28, 2.95, 1.1, (.11, .055, .018))
        bucket(M, -1.62, .0, 3.30, 1.1, (.11, .055, .018))
    return M


def beacon_tarp():
    """Waxed cloth over the laid wood; it is gone once the fire burns."""
    M = K(92, 0)

    gap = .62                                                                 # open towards the ladder: the laid wood shows, and its tips stand out on top

    def f(u, v):
        a = np.pi + gap * (1 + .55 * v) * .5 + u * (TAU - gap * (1 + .55 * v))
        r = .36 + 1.50 * v ** .9
        y = 8.44 - .92 * v ** 1.15 - .06 * np.abs(np.sin(a * 5 + .6)) * np.sin(v * np.pi) + .03 * np.sin(a * 13) * v
        lip = np.clip((v - .90) / .10, 0, 1)
        y = y - lip * (.06 + .10 * np.clip(np.sin(a * 3 + 1), 0, 1) + .03 * np.sin(a * 11))
        r = r * (1 + .030 * np.sin(a * 10 + 3 * v) * v) + .02 * lip
        return np.stack([np.sin(a) * r, y, np.cos(a) * r], 1)
    M.grid(f, 48, 10, PLASTER, lambda u, v: (u * 9, v * 2.2), tint=(1.7, 1.6, 1.45))
    M.grid(f, 24, 5, PLASTER, lambda u, v: (u * 9, v * 2.2), tint=(.7, .66, .6), flip=True)
    fit(M, 0, 'hide', 1.2)
    ring = lambda v, up: [f(np.array([u]), np.array([v]))[0] + [0, up, 0] for u in np.linspace(0, 1, 26)]
    rope(M, ring(.86, .02), .020, (1.4, 1.3, 1.1))
    rope(M, ring(.10, .02), .018, (1.4, 1.3, 1.1))
    for u in (.08, .27, .5, .73, .92):                                        # tied down to the rings of the bowl
        p = f(np.array([u]), np.array([.96]))[0]
        q = np.array([p[0] * 1.93 / np.hypot(p[0], p[2]), 7.27, p[2] * 1.93 / np.hypot(p[0], p[2])])
        rope(M, [p, q], .014, (1.4, 1.3, 1.1))
    return M


# ------------------------------------------------------------------ sculpted stone

def sculpt(M, tris, voxel=.03, layer=CUT, tex=1.4, smooth=2):
    """Melt everything built so far into one skin and thin it out; new uv by the main direction."""
    import bpy
    m = Mesh.done(M)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new('s')
    me.from_pydata(m['p'].tolist(), [], m['t'].tolist())
    o = bpy.data.objects.new('s', me)
    bpy.context.scene.collection.objects.link(o)
    a = o.modifiers.new('a', 'REMESH')
    a.mode, a.voxel_size = 'VOXEL', voxel
    b = o.modifiers.new('b', 'SMOOTH')
    b.iterations, b.factor = smooth, .5
    c = o.modifiers.new('c', 'DECIMATE')
    dg = bpy.context.evaluated_depsgraph_get()
    n0 = len(o.evaluated_get(dg).data.polygons)
    c.ratio = min(1, tris / max(1, len(o.evaluated_get(dg).data.polygons)))
    dg = bpy.context.evaluated_depsgraph_get()
    c.ratio = min(1, tris / 2 / max(1, n0)) if n0 * 2 * c.ratio > tris * 1.4 else c.ratio
    dg.update()
    e = o.evaluated_get(dg).to_mesh()
    e.calc_loop_triangles()
    P = np.array([v.co[:] for v in e.vertices])
    T = np.array([t.vertices[:] for t in e.loop_triangles])
    N = normals(P, T)
    fn = np.abs(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]))
    ax = fn.argmax(1)
    Q, V = P[T], T.ravel()
    uv = np.stack([Q[np.arange(len(T)), :, (ax + 1) % 3], Q[np.arange(len(T)), :, (ax + 2) % 3]], 2)
    uv = np.where((ax == 0)[:, None, None], uv[:, :, ::-1], uv) / tex
    hol = np.zeros(len(P))
    for _ in range(2):                                                      # how deep a point lies below its neighbours, over two rings
        S, c_ = np.zeros_like(P), np.zeros(len(P))
        base_ = P if _ == 0 else mean
        for a_, b_ in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)):
            np.add.at(S, T[:, a_], base_[T[:, b_]])
            np.add.at(c_, T[:, a_], 1)
        mean = S / np.maximum(c_, 1)[:, None]
        hol += ((mean - P) * N).sum(1)
    hol = hol / (np.abs(hol).mean() * 2.2 + 1e-9)
    shade_ = 1 - .46 * np.clip(hol, 0, 1.2) + .22 * np.clip(-hol, 0, 1)
    M.parts = []
    M.add(Q.reshape(-1, 3), np.arange(len(V)).reshape(-1, 3), uv.reshape(-1, 2), layer, N=N[V], col=np.ones((len(V), 3)) * shade_[V][:, None])
    return M


def statue(lod):
    """Warden of the lamps: hooded, 2.9 m, a bowl with a stone flame in both hands."""
    M = K(95, 0)
    y0 = 1.44
    n = 72

    def robe(u, v):
        a, y = u * TAU, v * 2.36
        r = np.interp(y, [0, .12, .8, 1.5, 1.95, 2.2, 2.36], [.60, .56, .45, .40, .42, .30, .16])
        deep = np.interp(y, [0, .6, 1.6, 2.1, 2.36], [.105, .085, .045, .012, 0])
        fold = (1 - 2 * np.abs(np.sin(a * 5 + .65 * np.sin(y * 1.7) + .5 * np.sin(a * 2)))) * .7 + np.sin(a * 23 + y * 2) * .22
        r = r + deep * fold
        sx = np.interp(y, [0, 1.5, 2.0, 2.36], [1.0, 1.04, 1.22, 1.1])
        sz = np.interp(y, [0, 1.5, 2.0, 2.36], [.88, .80, .72, .85])
        return np.stack([np.sin(a) * r * sx, y0 + y, np.cos(a) * r * sz + .03 * np.sin(y)], 1)
    M.grid(robe, n, 46, STONE)
    for y in (0, 2.36):
        q = robe(np.arange(n) / n, np.full(n, y / 2.36))
        T = np.array([[0, 1 + i, 1 + (i + 1) % n] for i in range(n)])
        M.add(np.vstack([q.mean(0), q]), T[:, ::1 if y else -1], np.zeros((n + 1, 2)), STONE)

    def ell(c, r, k=18, fn=None):
        def f(u, v):
            a, b = u * TAU, v * np.pi
            q = np.stack([np.sin(a) * np.sin(b), -np.cos(b), np.cos(a) * np.sin(b)], 1)
            if fn:
                q = fn(q)
            return q * np.array(r) + np.array(c)
        M.grid(f, k, k // 2, STONE)
    ell((0, y0 + 2.62, .02), (.235, .33, .27), 26, lambda q: q * (1 + .06 * np.clip(q[:, 2:3], 0, 1)) + np.stack([q[:, 0] * 0, .12 * np.clip(q[:, 1], 0, 1) ** 2, -.10 * np.clip(q[:, 1], 0, 1)], 1))   # hood
    ell((0, y0 + 2.30, -.02), (.36, .22, .27), 22)                                                                # cowl on the shoulders
    def tube(pts, rad, k=14, folds=0):
        pts, rad = np.array(pts, float), np.array(rad, float)
        t = np.linspace(0, 1, len(pts))

        def f(u, v):
            c = np.stack([np.interp(v, t, pts[:, j]) for j in range(3)], 1)
            e = np.stack([np.interp(np.clip(v + .05, 0, 1), t, pts[:, j]) - np.interp(np.clip(v - .05, 0, 1), t, pts[:, j]) for j in range(3)], 1)
            e = unit(e)
            s = unit(np.cross(e, np.array([0, 0, 1.0]) + .01))
            q = np.cross(s, e)
            a = u * TAU
            r = np.interp(v, t, rad) * (1 + folds * np.sin(a * 6 + v * 9))
            return c + s * (np.cos(a) * r)[:, None] + q * (np.sin(a) * r)[:, None]
        M.grid(f, k, 14, STONE)
        for e, s in ((0, -1), (1, 1)):
            q = f(np.arange(k) / k, np.full(k, float(e)))
            T = np.array([[0, 1 + i, 1 + (i + 1) % k] for i in range(k)])
            M.add(np.vstack([q.mean(0), q]), T[:, ::s], np.zeros((k + 1, 2)), STONE)
    for s in (-1, 1):
        tube([[s * .40, y0 + 2.12, .0], [s * .50, y0 + 1.78, .10], [s * .42, y0 + 1.52, .32], [s * .20, y0 + 1.60, .52]], [.15, .165, .185, .175], 18, .07)
        tube([[s * .41, y0 + 1.50, .32], [s * .36, y0 + 1.20, .36], [s * .30, y0 + 1.02, .34]], [.15, .13, .05], 14, .10)          # hanging sleeve
        tube([[s * .22, y0 + 1.62, .50], [s * .15, y0 + 1.67, .62]], [.075, .06], 10)                                              # hands round the bowl
        for k in range(4):
            tube([[s * (.17 - .01 * k), y0 + 1.63 + .012 * k, .60 + .0 * k], [s * (.13 - .03 * k), y0 + 1.66, .69 + .012 * k]], [.026, .020], 7)
    if True:                                                                                                        # bowl and flame
        M.push(0, y0 + 1.66, .56)
        wm.lathe(M, [(.0, -.02), (.12, .0), (.22, .10), (.27, .22), (.235, .22), (.17, .12), (.0, .08)], 24, STONE)
        def fl(u, v):
            a = u * TAU
            r = .155 * np.sin(np.clip(v, 0, 1) ** .55 * np.pi) ** .8 * (1 + .16 * np.sin(a * 5 + v * 7))
            return np.stack([np.sin(a) * r + .05 * np.sin(v * 5.0), .10 + v * .66, np.cos(a) * r + .03 * np.cos(v * 6)], 1)
        M.grid(fl, 20, 16, STONE)
        M.pop()
    sculpt(M, (8200, 1900, 420)[lod], .017 if lod == 0 else .035, CUT, 1.7, 1)
    face = M.parts[0]
    p = face['p']
    # a deep hood: hollow it
    d = np.hypot((p[:, 0]) / .150, (p[:, 1] - y0 - 2.60) / .215)
    k = np.clip(1.15 - d, 0, 1) * (p[:, 2] > .10)
    face['p'][:, 2] -= .27 * np.clip(k * 2.4, 0, 1)
    face['n'] = normals(face['p'], face['t']) if False else face['n']
    c = np.ones((len(p), 3)) * np.array([1.08, 1.08, 1.05])
    c *= (1 - .75 * np.clip(k * 2.2, 0, 1))[:, None]
    ny = face['n'][:, 1]
    st = noise(p * [3, .5, 3], 1.4, 5)
    c *= (1 - .30 * np.clip(st - .1, 0, 1) - .12 * np.clip(-ny, 0, 1))[:, None]
    li = np.clip(noise(p, 2.2, 8) * 1.6 - .3, 0, 1)[:, None]
    face['c'] = face['c'] * c * (1 - li * np.array([.16, .04, .30]))
    M.lod, M.cheap = lod, lod > 0
    # plinth
    rng = M.rng
    if lod == 2:
        M.box(1.95, 1.0, 1.95, 0, -.6, 0, STONE)
        M.box(1.45, 1.1, 1.45, 0, .36, 0, STONE)
        return M
    for i in range(4):
        M.push(yaw=i * np.pi / 2)
        for s in (-1, 1):
            M.box(.98, .75, .5, s * .49, -.50, .75, STONE, wob=.018, cham=.10, seg=.5, tint=np.ones(3) * rng.uniform(.8, 1.0), tex=1.7)
        M.box(1.62, .20, .4, 0, .23, .62, STONE, wob=.012, cham=.2, seg=.5, tint=(.95, .95, .93), tex=1.7)
        M.pop()
    wm.shell(M, 1.36, 1.36, .40, 1.28, STONE, 2.2, .3 if lod == 0 else 1, .012, r=.05, seed=4)
    for i in range(4):
        M.push(yaw=i * np.pi / 2)
        M.box(1.62, .18, .46, 0, 1.27, .58, STONE, wob=.012, cham=.2, seg=.5, tint=(.95, .95, .93), tex=1.7)
        card(M, [-.42, .46, .705], [.42, .46, .705], [.42, 1.20, .705], [-.42, 1.20, .705], ('carve1', 'carve0')[i % 2], tint=(1.0, 1.0, .97))
        M.pop()
    M.quad([-.7, 1.445, .7], [.7, 1.445, .7], [.7, 1.445, -.7], [-.7, 1.445, -.7], STONE, uv=((0, 0), (.7, 0), (.7, .7), (0, .7)))
    if lod == 0:
        for x, z, h in ((-.55, .98, .12), (-.38, 1.05, .07), (.50, 1.0, .10), (.66, .92, .05)):
            candle(M, x, .245, z, G_COLD, h)
        basket(M, .1, .24, 1.02, .16, .10)
    return M


def slab(M, pts, t, layer=CUT, tex=1.3, bev=.03):
    """Thick plate with a rounded outline in the x-y plane (points counter-clockwise from +z)."""
    P = np.array(pts, float)
    n = len(P)
    c = P.mean(0)
    inn = P + unit(c - P) * bev
    ring = [np.c_[P, np.full(n, -t / 2 + bev)], np.c_[P, np.full(n, t / 2 - bev)], np.c_[inn, np.full(n, t / 2)], np.c_[inn, np.full(n, -t / 2)]]
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(P, -1, 0) - P, axis=1))])
    for a, b in ((0, 1), (1, 2), (3, 0)):
        Q = np.vstack([ring[a], ring[a][:1], ring[b], ring[b][:1]])
        m = n + 1
        T = [x for i in range(n) for x in ([i, i + 1, m + i + 1], [i, m + i + 1, m + i])]
        M.add(Q, T, np.vstack([np.c_[s, s * 0 + ring[a][0, 2]], np.c_[s, s * 0 + ring[b][0, 2]]]) / tex, layer)
        k = M.parts[-1]['n']
        for i in (0, m):
            k[i] = k[i + n] = unit(k[i] + k[i + n])
    for r, f in ((2, 1), (3, -1)):
        Q = np.vstack([[*c, ring[r][0, 2]], ring[r]])
        M.add(Q, np.array([[0, 1 + i, 1 + (i + 1) % n] for i in range(n)])[:, ::f], Q[:, :2] / tex, layer)


def grave(v, lod):
    M = K(100 + v, lod)
    rng = M.rng
    M.push(0, 0, 0, pitch=(-.07, .05, -.03)[v], roll=(.05, -.07, .03)[v])
    if v == 0:
        a = np.linspace(0, np.pi, (13, 7, 4)[lod])
        pts = [[-.42, -.45], [.42, -.45], *[[np.cos(q) * .42, .82 + np.sin(q) * .32] for q in a]]
        slab(M, pts, .19)
        if lod < 2:
            card(M, [-.27, .38, .099], [.27, .38, .099], [.27, .98, .099], [-.27, .98, .099], 'carve0')
    elif v == 1:
        slab(M, [[-.22, -.45], [.22, -.45], [.17, 1.12], [.0, 1.42], [-.17, 1.12]], .21)
        n = (16, 8, 5)[lod]
        for k in range(n):
            p, q = k / n * TAU, (k + 1.04) / n * TAU
            M.beam([np.cos(p) * .31, 1.02 + np.sin(p) * .31, 0], [np.cos(q) * .31, 1.02 + np.sin(q) * .31, 0], .10, .14, CUT, up=(0, 0, 1), seg=3, caps=False, wob=.004)
        if lod < 2:
            card(M, [-.16, .30, .109], [.16, .30, .109], [.15, .74, .109], [-.15, .74, .109], 'carve1')
    else:
        M.box(.86, .95, .44, 0, -.42, 0, CUT, wob=.03, cham=.18, seg=.22 if lod == 0 else 1, tex=1.3)
        M.box(.66, .30, .34, 0, .50, 0, CUT, wob=.03, cham=.34, seg=.2 if lod == 0 else 1, tex=1.3)
        if lod < 2:
            card(M, [-.24, .06, .228], [.24, .06, .228], [.24, .50, .228], [-.24, .50, .228], 'carve1')
    M.pop()
    for q in M.parts:
        p = q['p']
        li = np.clip(noise(p, 3.0, v) * 1.5 - .25, 0, 1)[:, None]
        q['c'] = q['c'] * .98 * (1 - .4 * np.clip(.35 - p[:, 1:2], 0, .35) / .35) * (1 - li * np.array([.10, .0, .30]))
    if lod == 0:                                                            # kerb of small stones, a grave light
        for k in range(9):
            a = (k - 4) / 4 * 1.25
            x, z = np.sin(a) * .62, .55 + (np.cos(a)) * .75
            M.push(x, -.06, z, yaw=a + rng.uniform(-.3, .3))
            M.box(rng.uniform(.18, .28), rng.uniform(.13, .19), .17, 0, 0, 0, CUT, wob=.02, cham=.3, seg=.12, tint=np.ones(3) * rng.uniform(.75, 1.0))
            M.pop()
        if v == 0:
            candle(M, .26, .0, .34, G_COLD, .13)
        if v == 1:
            wm.lantern(M, -.32, .18, .36, .8)
            for q in M.parts:
                if (q['g'] > .9).all():
                    q['q'][:] = G_DARK
    return M


def pillar(v, lod):
    """Broken pillar of the old hall; variants as in the finished game (2.4 broken, 3.9 broken, 5.2 with capital)."""
    M = K(110 + v, lod)
    rng = M.rng
    H = (2.4, 3.9, 5.2)[v]
    n = (20, 11, 7)[lod]
    M.box(1.34, .85, 1.34, 0, -.55, 0, STONE, wob=.02, cham=.07, seg=.45, tint=(.9, .9, .88), tex=1.8)
    wm.lathe(M, [(.66, .28), (.70, .36), (.66, .46), (.55, .50), (.58, .57), (.50, .64)], n, CUT, tex=1.4)

    def drum(y0, y1, brk=0, r=.46, sd=0):
        nv = (max(3, int((y1 - y0) / .18)), 3, 1)[lod]

        def f(u, v_):
            a, y = u * TAU, y0 + (y1 - y0) * v_
            e = np.minimum(v_, 1 - v_) * (y1 - y0)
            R = r * (1 - .035 * (y / 5)) - .022 * np.clip(1 - e / .05, 0, 1)
            if lod == 0:
                R = R - .020 * np.abs(np.sin(a * 10)) ** .6
            q = np.stack([np.sin(a) * 2, y * 1.3, np.cos(a) * 2], 1)
            R = R - .07 * np.clip(noise(q, 1.7, v * 7 + sd) - .42, 0, 1) * 2
            Y = y
            if brk:
                cut = y1 - brk * (.55 + .55 * np.sin(a + v) + .34 * noise(np.stack([np.sin(a) * 2, a * 0, np.cos(a) * 2], 1), 1.5, sd))
                Y = np.minimum(y, y0 + (np.maximum(cut, y0 + .1) - y0) * v_ ** .8 if False else np.where(v_ > .5, y0 + (cut - y0) * v_, y))
            return np.stack([np.sin(a) * R, Y, np.cos(a) * R], 1)
        M.grid(f, n if lod else 40, nv, CUT, lambda u, w: (u * 2, w * (y1 - y0) / 1.4 + sd * .3), tint=np.ones(3) * rng.uniform(.9, 1.1))
        q = M.parts[-1]['n']
        q[:nv + 1] = q[-nv - 1:] = unit(q[:nv + 1] + q[-nv - 1:])
        m = n if lod else 40
        top = f(np.arange(m) / m, np.ones(m))
        c = top.mean(0) - [0, .03 * bool(brk), 0]
        M.add(np.vstack([c, top]), [[0, 1 + i, 1 + (i + 1) % m] for i in range(m)], np.vstack([c, top])[:, [0, 2]] / 1.4, CUT, tint=(.95, .95, .93))
    y, k = .62, 0
    while y < H - .2:
        h = min(rng.uniform(.95, 1.25), H - y)
        last = y + h > H - .25
        if last:
            h = H - y
        M.push(rng.uniform(-.03, .03) * (k > 0), 0, rng.uniform(-.03, .03) * (k > 0), rng.uniform(0, .3))
        drum(y, y + h, brk=(.42 if last and v < 2 else 0), sd=k)
        M.pop()
        y, k = y + h + .006, k + 1
    if v == 2:
        wm.lathe(M, [(.46, H - .02), (.50, H + .05), (.47, H + .10), (.66, H + .34), (.68, H + .42)], n, CUT, tex=1.4)
        M.box(1.42, .22, 1.42, 0, H + .40, 0, STONE, wob=.02, cham=.10, seg=.4, tint=(.9, .9, .88), tex=1.8)
        for a in range(4):
            M.push(yaw=a * np.pi / 2)
            card(M, [-.20, H + .06, .60], [.20, H + .06, .60], [.24, H + .40, .70], [-.24, H + .40, .70], 'carve0') if lod == 0 else None
            M.pop()
    else:                                                                   # the fallen drums lie where the old collider is
        L = {0: 5.2, 1: 5.2}[v] - H - .6
        L = max(.9, min(L, 2.4))
        d = unit(np.array([-np.cos(.7), 0, np.sin(.7)]))
        yaw = np.arctan2(d[0], d[2])
        M.push(1.5, .38, .6, yaw=yaw, pitch=np.pi / 2)
        drum(0.0, L * .52, sd=5)
        M.pop()
        M.push(1.5 + d[0] * L * .58, .36, .6 + d[2] * L * .58, yaw=yaw + .16, pitch=np.pi / 2 + .03)
        drum(0.0, L * .44, brk=.35, sd=6)
        M.pop()
    if lod == 0:
        for k in range(9):
            a, r = rng.uniform(0, TAU), rng.uniform(.8, 1.35)
            M.push(np.sin(a) * r, -.05, np.cos(a) * r, rng.uniform(0, 6), rng.uniform(-.4, .4), rng.uniform(-.4, .4))
            s = rng.uniform(.10, .30)
            M.box(s * 1.3, s, s, 0, 0, 0, CUT, wob=.03, cham=.34, seg=.12)
            M.pop()
    for q in M.parts:
        p = q['p']
        li = np.clip(noise(p, 1.6, v + 20) * 1.5 - .2, 0, 1)[:, None] * np.clip(1.4 - p[:, 1:2] / 3.5, .2, 1)
        q['c'] = q['c'] * (1 - .22 * np.clip(noise(p * [3, .5, 3], 1.4, 3), 0, 1))[:, None] * (1 - li * np.array([.20, .0, .36]))
    return M


# ------------------------------------------------------------------ bridge, walls, palisade: pieces that follow the ground

def bridge_kit():
    out = {}
    for k in range(4):                                                      # one plank across, 4.2 m, its middle at x 0 and its top at y 0
        M = K(120 + k)
        r = M.rng
        M.beam([-2.12 + r.uniform(-.08, .08), -.045, 0], [2.12 + r.uniform(-.10, .10), -.045 + r.uniform(-.008, .008), r.uniform(-.012, .012)], .285, .09, WOOD, wob=.008, seg=.5, cham=.16, tint=np.array([1.16, 1.08, .98]) * r.uniform(.8, 1.12), tex=1.0)
        for x in (-1.6, 1.6):
            for z in (-.07, .07):
                iron(M, [x, -.005, z], [x, .006, z], .026, .026)
        out[f'plank{k}'] = M
    M = K(126)
    M.beam([0, -.22, 0], [0, -.22, 1], .26, .30, WOOD, wob=0, seg=.5, cham=.14, tint=(.72, .66, .6))
    out['stringer'] = M
    M = K(127)                                                              # baluster post, 1.15 above the deck
    M.beam([0, -.45, 0], [0, 1.02, 0], .15, .15, WOOD, wob=.012, seg=.5, cham=.2, tint=(.98, .92, .85))
    M.beam([-.02, -.35, 0], [-.42, -.32, 0], .10, .12, WOOD, tint=(.8, .74, .68), seg=2)
    M.beam([-.38, -.30, 0], [-.02, .42, 0], .08, .09, WOOD, tint=(.9, .84, .76), seg=2)
    out['rpost'] = M
    M = K(128)                                                              # one metre of rail with its two crossed slats
    M.beam([0, 0, 0], [0, 0, 1], .13, .11, WOOD, wob=0, seg=.34, cham=.26, tint=(1.05, .98, .90))
    out['hrail'] = M
    for lod in (0, 1):
        M = K(130, lod)                                                     # end pillar with a lantern post
        rng = M.rng
        for i in range(4):
            y, h = -1.5 + i * .70, .70
            M.box(.95 + .06 * (i == 0) + rng.uniform(-.02, .02), h * .985, 1.66 + rng.uniform(-.03, .03), 0, y, 0, STONE, wob=.02, cham=.09, seg=.4, tint=np.ones(3) * rng.uniform(.8, 1.05), tex=1.7)
        M.box(1.12, .20, 1.86, 0, 1.26, 0, STONE, wob=.02, cham=.22, seg=.4, tint=(.95, .95, .92), tex=1.7)
        M.beam([0, 1.3, 0], [.02, 3.55, 0], .19, .19, WOOD, tint=(.8, .74, .68), wob=.015, seg=.6)
        M.beam([0, 3.36, 0], [0, 3.40, .62], .10, .11, WOOD, tint=(.8, .74, .68), seg=2)
        M.beam([0, 2.95, .03], [0, 3.34, .42], .07, .08, WOOD, tint=(.8, .74, .68), seg=2)
        wm.lantern(M, 0, 2.95, .56, 1.15)
        iron(M, [0, 3.24, .56], [0, 3.38, .56], .02, .02)
        for q in M.parts:
            if (q['g'] > .9).all():
                q['q'][:] = G_DARK
        M.note('lamp', 0, 2.95, .56)
        out[f'bpillar_{lod}'] = M
    M = K(133)                                                              # abutment under the deck end
    M.box(6.1, 2.6, 1.8, 0, -2.75, 0, STONE, wob=.03, cham=.05, seg=.6, tint=(.85, .85, .82), tex=1.8)
    out['abut'] = M
    return out


def wall_kit(k, lod):
    """2.4 m of the village wall along +z from 0; 2.0 m of rubble under big cope stones."""
    M = K(140 + k, lod)
    rng = M.rng
    L, h, t = 2.4, 1.98, .78
    st = (.24, .8, 2.4)[lod]
    ys, zs = np.arange(-.9, h + .01, st) if lod < 2 else np.array([-.9, h]), np.linspace(0, L, max(2, int(round(L / st)) + 1))
    ys[-1] = h
    for s in (-1, 1):
        Z, Y = [q.ravel() for q in np.meshgrid(zs, ys, indexing='ij')]
        q = np.stack([Y * 0 + s, Y, Z], 1)
        fade = np.sin(np.pi * Z / L) ** .5
        d = (noise(q, 1.4, k) * .055 + noise(q, 3.4, k + 9) * .025) * fade
        P = np.stack([s * (t / 2 + .10 * (1 - np.clip(Y / h, 0, 1)) + d), Y, Z], 1)
        nz, ny = len(zs), len(ys)
        T = [x for i in range(nz - 1) for j in range(ny - 1) for a in [i * ny + j] for x in ([a, a + 1, a + ny + 1], [a, a + ny + 1, a + ny])]
        sh = .70 + .30 * np.clip(Y / .9, 0, 1) - .18 * np.clip((Y - h + .3) / .3, 0, 1)
        mo = np.clip(noise(q * [5, 1, .7], .9, k + 3) * 1.5, 0, 1) * np.clip(1.3 - Y / 1.8, .2, 1)
        M.add(P, np.array(T)[:, ::1 if s > 0 else -1] if False else np.array(T)[:, ::-1 if s > 0 else 1], np.c_[Z / L, -Y / 2.1 + .3 * (s < 0)], STONE, col=sh[:, None] * (1 - mo[:, None] * np.array([.28, .04, .42])))
    z = 0
    m = (5, 3, 1)[lod]
    for i in range(m):
        w = L / m
        hh = rng.uniform(.24, .36) if lod < 2 else .28
        M.box(.96 + rng.uniform(-.06, .08), hh, w * .985, rng.uniform(-.03, .03), h - .02, w * (i + .5), STONE, wob=.03, cham=.2, seg=.22, tint=np.ones(3) * rng.uniform(.8, 1.08), tex=1.6)
    if lod == 0:
        for i in range(3):
            M.push(rng.choice([-1, 1]) * rng.uniform(.62, .85), -.06, rng.uniform(.2, 2.2), rng.uniform(0, 6), rng.uniform(-.3, .3))
            s = rng.uniform(.16, .30)
            M.box(s * 1.4, s, s, 0, 0, 0, STONE, wob=.03, cham=.3, seg=.15, tint=(.85, .85, .82))
            M.pop()
    return M


def palisade_kit(k, lod):
    """2.2 m of palisade along +z from 0: five trunks with ash-dark, axe-cut points; rails, lashings and a brace on the −x side."""
    M = K(150 + k, lod)
    rng = M.rng
    for i in range(5):
        z = .22 + i * .44 + rng.uniform(-.03, .03)
        r = rng.uniform(.195, .240)
        H = 3.5 + rng.uniform(-.26, .20)
        lean = rng.uniform(-.035, .035, 2)
        n = (9, 6, 4)[lod]
        x0 = rng.uniform(-.03, .03)
        ys = [(-.8, 1), (.0, 1.04), (1.2, 1.0), (H - .62, .97), (H - .50, .90), (H - .02, .06)] if lod == 0 else [(-.6, 1), (H - .55, .98), (H - .02, .06)]
        a = np.arange(n + 1) / n * TAU + rng.uniform(0, 1)
        facet = 1 + rng.uniform(-.06, .06, n + 1)
        facet[-1] = facet[0]
        P, uv, C = [], [], []
        u0, tone = rng.uniform(0, 2), rng.uniform(.75, 1.1)
        for j, (y, s) in enumerate(ys):
            rr = r * s * (1 + .03 * np.sin(a * 3 + i)) * facet
            P.append(np.c_[x0 + lean[0] * y / 3 + np.cos(a) * rr, a * 0 + y, z + lean[1] * y / 3 + np.sin(a) * rr])
            uv.append(np.c_[u0 + a * r / .9, a * 0 - y / 1.1])
            cut = y > H - .55
            c = np.array([.62, .55, .48]) if cut else np.array([1.0, .95, .88])
            c = c * tone * (1 - .72 * np.clip((y - H + 1.35) / 1.0, 0, 1)) * (1 - .35 * np.clip(.35 - y, 0, 1))
            C.append(np.tile(c, (n + 1, 1)))
        nr = len(ys)
        T = [x for j in range(nr - 1) for q in range(n) for b in [j * (n + 1) + q] for x in ([b, b + n + 1, b + n + 2], [b, b + n + 2, b + 1])]
        M.add(np.vstack(P), T, np.vstack(uv), BARK if (i + k) % 5 < 3 else WOOD, col=np.vstack(C))
        q = M.parts[-1]['n']
        for j in range(nr):
            q[j * (n + 1)] = q[j * (n + 1) + n] = unit(q[j * (n + 1)] + q[j * (n + 1) + n])
    for y in (1.0, 2.35):
        rlog(M, [-.29, y, 0], [-.29, y + .0, 2.2], .085, 7, WOOD, tint=(.8, .74, .68), seg=.8) if lod == 0 else (M.beam([-.29, y, 0], [-.29, y, 2.2], .15, .15, WOOD, tint=(.8, .74, .68)) if lod == 1 else None)
        if lod == 0:
            for i in (0, 2, 4):
                z = .22 + i * .44
                for dz in (-.035, .02):
                    rope(M, [[-.39, y - .09, z + dz], [-.40, y + .09, z + dz], [-.12, y + .17, z + dz + .02], [.25, y + .10, z + dz], [.26, y - .10, z + dz], [-.12, y - .16, z + dz], [-.39, y - .09, z + dz]], .017, (.8, .75, .65))
    if k == 0 and lod < 2:
        M.beam([-1.25, -.35, 1.1], [-.30, 2.25, 1.1], .15, .16, WOOD, tint=(.85, .78, .72), seg=.8)
    return M


# ------------------------------------------------------------------ the feast that never came

STRIPES = [((.95, .17, .11), (1.35, 1.22, .98)), ((.16, .27, .46), (1.35, 1.22, .98)), ((.20, .36, .17), (1.35, 1.22, .98))]


def stall(v, lod):
    """Market stall 3.2 × 1.8 m: frame, counter, goods; the awning is cloth of its own."""
    M, C = K(160 + v, lod), K(170 + v, lod)
    rng = M.rng
    w, d = 3.2, 1.8
    for x in (-w / 2, w / 2):
        for z, h in ((d / 2, 1.98), (-d / 2, 2.48)):
            M.beam([x, -.45, z], [x + rng.uniform(-.03, .03), h, z], .10, .10, WOOD, tint=(1.05, .98, .88), wob=.012, seg=.6)
        M.beam([x, 1.95, d / 2 + .05], [x, 2.47, -d / 2 - .05], .08, .08, WOOD, tint=(1, .94, .85), seg=1)
        M.beam([x, 1.5, d / 2], [x, 1.98, d / 2 - .45], .06, .06, WOOD, tint=(1, .94, .85), seg=2)
    for z, h in ((d / 2, 1.96), (-d / 2, 2.46)):
        M.beam([-w / 2 - .12, h, z], [w / 2 + .12, h, z], .08, .08, WOOD, tint=(1, .94, .85), seg=.8)
    for i in range(3):
        M.beam([-w / 2 - .05, .88, d / 2 - .10 - i * .27], [w / 2 + .05, .88 + rng.uniform(-.01, .01), d / 2 - .10 - i * .27], .255, .05, WOOD, tint=np.array([1.15, 1.05, .93]) * rng.uniform(.85, 1.1), seg=.8)
    for x in (-w / 2 + .1, 0, w / 2 - .1):
        M.beam([x, .84, d / 2 - .02], [x, .84, d / 2 - .72], .07, .08, WOOD, tint=(1, .9, .8), seg=2)
        M.beam([x, -.2, d / 2 - .68], [x, .82, d / 2 - .68], .08, .08, WOOD, tint=(1, .9, .8), seg=2)
    if lod < 2:
        for i in range(3):
            M.beam([-w / 2, .20 + i * .25, d / 2 - .01], [w / 2, .20 + i * .25, d / 2 - .01], .22, .025, WOOD, up=(0, 0, 1), tint=np.array([1.05, .96, .86]) * rng.uniform(.8, 1.05), seg=1)
        M.beam([-w / 2, 1.45, -d / 2 + .12], [w / 2, 1.45, -d / 2 + .12], .26, .04, WOOD, tint=(1.05, .96, .86), seg=1)
    # awning: stripes, sagging between its edges, scalloped front that moves in the wind
    n = 12
    for i in range(n):
        x0, x1 = -w / 2 - .20 + i * (w + .4) / n, -w / 2 - .20 + (i + 1) * (w + .4) / n
        nu, nv = ((3, 7), (2, 3), (1, 1))[lod]

        def top(u, t):
            x = x0 + (x1 - x0) * u
            y, z = 2.06 + .50 * t, d / 2 + .22 - (d + .34) * t
            sag = -.10 * np.sin(np.pi * t) * (.55 + .45 * np.cos(x * 2.0)) - .02 * np.cos(x * TAU / (w + .4) * 4)
            return np.stack([x, y + sag, z], 1)
        tint = np.array(STRIPES[v][i % 2]) * rng.uniform(.9, 1.05)
        n0 = len(C.parts)
        C.grid(top, nu, nv, PLASTER, lambda u, t: (x0 + (x1 - x0) * u, t * 2.0), tint=tint, wind=.10)

        def val(u, t):
            x = x0 + (x1 - x0) * u
            return np.stack([x, 2.055 - .02 * np.cos(x * TAU / (w + .4) * 4) - t * (.20 + .10 * np.sin(np.pi * u)), d / 2 + .225 + .02 * t], 1)
        C.grid(val, max(2, nu), max(1, nv // 3), PLASTER, lambda u, t: (x0 + (x1 - x0) * u, t * .3), tint=tint * .95, flip=True)
        q = C.parts[-1]
        q['w'][:] = np.clip((2.05 - q['p'][:, 1]) / .3, 0, 1) * .8
        fit(C, n0, 'linen', 1.7)
    if lod == 2:
        return M, C
    y = .915
    F = M.fine
    if v == 0:                                                               # lights: candles, paper lanterns still folded in a crate, oil jugs
        for i in range(16):
            candle(M, -1.35 + (i % 8) * .12, y, d / 2 - .20 - (i // 8) * .14, G_DARK, .12 + .05 * ((i * 7) % 3))
        for i in range(3):
            paper_lamp(M, C, .15 + i * .42, y + .17, d / 2 - .34 - .12 * (i % 2), .16, G_DARK)
        for i in range(4):
            M.push(-1.3 + i * .32, 1.48, -d / 2 + .12)
            wm.lathe(M, [(0, 0), (.08, 0), (.115, .10), (.06, .22), (.04, .28), (.055, .30)], 10 if lod == 0 else 6, PLASTER, tint=((.40, .22, .13), (.28, .26, .22), (.18, .22, .20))[i % 3])
            M.pop()
        if lod == 0:
            wm.crate(M, .95, -.02, .10, .62, .2)
            for i in range(4):
                paper_lamp(M, C, .80 + (i % 2) * .28, .72 + .0 * i, .0 + (i // 2) * .24, .13, G_DARK)
    elif v == 1:                                                             # food that nobody ate
        for i, x in enumerate((-1.2, -.62, -.04)):
            t = ((.42, .10, .05), (.44, .30, .12), (.24, .25, .08))[i]

            def fill(r, h, t=t):
                for j in range(13 if lod == 0 else 5):
                    a, q = F.uniform(0, TAU), r * F.random() ** .5 * .8
                    ball(M, np.sin(a) * q, h - .03 + .06 * (1 - q / r) + F.uniform(0, .02), np.cos(a) * q, F.uniform(.045, .062), np.array(t) * F.uniform(.6, 1.2), n=6)
            basket(M, x, y, d / 2 - .36, .25, .20, fill)
        for i in range(6):                                                   # loaves
            ball(M, .52 + (i % 3) * .30, y + .055 + (i // 3) * .0, d / 2 - .22 - (i // 3) * .24, .125, np.array([.36, .20, .09]) * F.uniform(.75, 1.1), PLASTER, 9, .52)
        for i in range(5):                                                   # pumpkins under the counter and beside it
            a = i * 1.3
            ball(M, -w / 2 - .30 + .30 * np.sin(a) * (i > 0), .14, .35 - i * .28, .19 - .02 * (i % 3), np.array([.46, .19, .045]) * F.uniform(.7, 1.05), PLASTER, 10, .74)
        for i in range(5 if lod == 0 else 0):                                # onions and herbs hang from the back rail
            x = -1.2 + i * .55
            for j in range(6):
                ball(M, x + F.uniform(-.05, .05), 2.28 - j * .085, -d / 2 + .10 + F.uniform(-.04, .04), .045, np.array([.40, .24, .12]) * F.uniform(.7, 1.1), n=5)
    else:                                                                    # cloth, ribbons and wooden animals for the children
        for i in range(8):
            t = ((.9, .20, .12), (.22, .32, .52), (1.1, .72, .25), (.28, .44, .24), (1.2, 1.1, .95))[i % 5]
            n0 = len(M.parts)
            M.box(.34, .10, .44, -1.32 + (i % 4) * .39, y + (i // 4) * .10, d / 2 - .36, SHEET_L, wob=.008, cham=.4, seg=.3, tint=t)
            fit(M, n0, 'linen', 1.3)
        for i in range(7 if lod == 0 else 3):
            x = -1.35 + i * .45
            t = ((.9, .20, .12), (1.1, .78, .25), (.24, .34, .55))[i % 3]
            n0 = len(C.parts)
            C.quad([x - .035, 1.20, d / 2 - .02], [x + .035, 1.22, d / 2 - .02], [x + .03, 1.93, d / 2 - .02], [x - .03, 1.93, d / 2 - .02], PLASTER, uv=((0, .7), (.07, .7), (.07, 0), (0, 0)), tint=t)
            C.parts[-1]['w'][:] = [.7, .7, 0, 0]
            fit(C, n0, 'linen', 1.7)
        for i in range(5 if lod == 0 else 0):                                # small carved horses
            M.push(.35 + (i % 3) * .30, y, d / 2 - .22 - (i // 3) * .26, F.uniform(-.6, .6), s=1.0)
            tt = np.array([1.35, 1.12, .85]) * F.uniform(.7, 1.1)
            M.beam([-.07, .10, 0], [.07, .10, 0], .045, .06, WOOD, tint=tt, seg=2)
            M.beam([.06, .11, 0], [.10, .19, 0], .03, .035, WOOD, tint=tt, seg=2)
            M.beam([.09, .185, 0], [.145, .165, 0], .025, .03, WOOD, tint=tt, seg=2)
            for a in (-.055, .055):
                for b in (-.014, .014):
                    M.beam([a, 0, b], [a, .08, b], .014, .014, WOOD, tint=tt, seg=2)
            M.pop()
    if lod == 0:                                                             # ash has gathered on the counter's back shelf, a cloth over the corner
        n0 = len(C.parts)

        def drape(u, t):
            x = w / 2 - .62 + u * .66
            return np.stack([x, np.where(t < .5, y + .012 + .012 * np.sin(x * 21), y - (t - .5) * 1.1 + .02 * np.sin(x * 8)), np.where(t < .5, d / 2 - .62 + t * 1.26, d / 2 + .035 + .025 * np.sin(x * 23) * (t - .5) * 2)], 1)
        C.grid(drape, 10, 8, PLASTER, lambda u, t: (u * .7, t * 1.2), tint=(1.25, 1.12, .92), flip=True)
        q = C.parts[-1]
        q['w'][:] = np.clip((y - .05 - q['p'][:, 1]) / .6, 0, 1) * .35
        fit(C, n0, 'linen', 1.7)
    return M, C


def paper_lamp(M, C, x, y, z, r, grp=G_FEST):
    """Paper lantern: ribbed ball between two wooden rings; the paper is cloth, a flame glows in it."""
    n, k = (10, 6) if M.lod == 0 else (6, 3)
    rx, ry, rw, rh = rect('paper', .008)

    def f(u, v):
        a, b = u * TAU, v * np.pi * .84 + np.pi * .08
        R = r * np.sin(b) ** .72 * (1 + .035 * np.cos(v * TAU * 6))
        return np.stack([x + np.sin(a) * R, y - np.cos(b) * r * 1.12, z + np.cos(a) * R], 1)
    C.grid(f, n, k, SHEET_L, lambda u, v: (rx + np.abs((u * 2) % 2 - 1) * rw, ry + (1 - v) * rh), grp=grp, tint=(1.05, 1.0, .95))
    C.parts[-1]['g'][:] = .30
    for s in (-1, 1):
        M.push(x, y + s * r * 1.08, z)
        wm.lathe(M, [(r * .30, -.012), (r * .34, 0), (r * .30, .012)], 8 if M.lod == 0 else 5, WOOD, tint=(.8, .7, .6))
        M.pop()


def festival(lod):
    """Lantern for the garlands (hangs from the origin) and the flag pole."""
    M, C = K(180, lod), K(181, lod)
    paper_lamp(M, C, 0, -.36, 0, .19)
    M.beam([0, 0, 0], [0, -.15, 0], .008, .008, WOOD, tint=(.8, .7, .6), caps=False)
    if lod == 0:
        for i in range(3):
            C.quad([-.012 + .02 * (i - 1), -.80, 0], [.012 + .02 * (i - 1), -.80, 0], [.010 + .02 * (i - 1), -.56, 0], [-.010 + .02 * (i - 1), -.56, 0], PLASTER, tint=(.75, .13, .09))
        n0 = len(C.parts) - 3
        fit(C, n0, 'linen', 1.7)
    return M, C


def flagpole(lod):
    M = K(185, lod)
    rlog(M, [0, -.5, 0], [.03, 5.0, 0], .075, 9, WOOD, tint=(.92, .86, .78), seg=.6)
    M.beam([-.76, 4.70, .06], [.76, 4.70, .06], .06, .06, WOOD, tint=(.9, .84, .76), seg=.8)
    i = len(M.parts)
    M.push(.03, 5.0, 0)
    wm.lathe(M, [(.085, -.05), (.09, .0), (.04, .06), (.075, .15), (.05, .26), (.0, .42)], 8 if lod == 0 else 5, WOOD)
    M.pop()
    fit(M, i, 'iron', .8)
    if lod == 0:
        for k in range(8):
            a = k / 8 * TAU + .2
            M.push(np.sin(a) * .22, -.10, np.cos(a) * .22, a, M.rng.uniform(-.2, .2))
            s = M.rng.uniform(.16, .26)
            M.box(s * 1.3, s, s, 0, 0, 0, ROCKS, wob=.03, cham=.3, seg=.12)
            M.pop()
        rope(M, [[-.74, 4.66, .06], [-.4, 4.63, .09], [0, 4.76, .06], [.4, 4.63, .09], [.74, 4.66, .06]], .010)
    return M


# ------------------------------------------------------------------ all of it

def shine(m, ao, dist, floor=True):
    """Occlusion into the colours, and into `w` how much ash lies on a vertex: only what looks up and sees the sky."""
    wm.bake_ao(m, dist, floor, .88, 32)
    keep = m['c'].copy()
    m['c'] = np.ones_like(keep)
    wm.bake_ao(m, 7.0, False, 1.0, 24)
    sky = m['c'][:, 0] / 1.06
    m['c'] = keep
    m['w'] = np.clip((m['n'][:, 1] - .30) / .5, 0, 1) * np.clip((sky - .34) / .42, 0, 1)
    m['w'][m['g'] > 0] = 0
    return m


def things():
    """name → (function that builds it, reach of the occlusion, ground takes part)"""
    t = {}
    for lod in range(3):
        for k in range(len(HOUSES)):
            t[f'house{k}_{lod}'] = (lambda k=k, lod=lod: house(k, lod), 1.6, True)
        t[f'hut_{lod}'] = (lambda lod=lod: hut(lod), 1.6, True)
        t[f'barn_{lod}'] = (lambda lod=lod: barn(lod), 1.8, True)
        t[f'mill_{lod}'] = (lambda lod=lod: mill(lod), 1.8, True)
        t[f'tower_{lod}'] = (lambda lod=lod: tower(lod), 1.3, True)
        t[f'beacon_{lod}'] = (lambda lod=lod: beacon(lod), 1.4, True)
        t[f'statue_{lod}'] = (lambda lod=lod: statue(lod), .7, True)
        for v in range(3):
            t[f'grave{v}_{lod}'] = (lambda v=v, lod=lod: grave(v, lod), .5, True)
            t[f'pillar{v}_{lod}'] = (lambda v=v, lod=lod: pillar(v, lod), 1.0, True)
            t[f'stall{v}_{lod}'] = (lambda v=v, lod=lod: stall(v, lod), .9, True)
            t[f'vwall{v}_{lod}'] = (lambda v=v, lod=lod: wall_kit(v, lod), .7, True)
            t[f'pal{v}_{lod}'] = (lambda v=v, lod=lod: palisade_kit(v, lod), .7, True)
    for lod in (0, 1):
        t[f'sails_{lod}'] = (lambda lod=lod: sails(lod), .5, False)
        for s, n in ((-1, 'l'), (1, 'r')):
            t[f'wing_{n}_{lod}'] = (lambda s=s, lod=lod: barn_wing(s, lod), .5, False)
        t[f'flagpole_{lod}'] = (lambda lod=lod: flagpole(lod), .4, True)
        t[f'festlamp_{lod}'] = (lambda lod=lod: festival(lod), 0, False)
    t['tower_door'] = (tower_door, .4, False)
    t['tarp'] = (beacon_tarp, .8, False)
    for n in (*[f'plank{k}' for k in range(4)], 'stringer', 'rpost', 'hrail', 'bpillar_0', 'bpillar_1', 'abut'):
        t[n] = (lambda n=n: bridge_kit()[n], .3, False)
    return t


def finish(name, fn, dist, floor):
    r = fn()
    solid, cloth = r if isinstance(r, tuple) else (r, None)
    out = {}
    if solid.parts:
        m = clean(solid.done())                                               # before the light is worked out: twins get the same shade
        out['solid'] = shine(m, None, dist, floor) if dist else {**m, 'w': m['w'] * 0}
    if cloth is not None and cloth.parts:
        m = cloth.done()
        out['cloth'] = m
    pl = {k: [[round(float(x), 3) for x in p] for p in v] for k, v in solid.places.items() if v}
    return out, pl


if __name__ == '__main__':
    args = sys.argv[1:]
    os.makedirs(WORK, exist_ok=True)
    if 'textures' in args or not os.path.exists(OUT + 's10_d.webp'):
        tower_wall()
        shakes()
        sheet()
    want = [a for a in args if a != 'textures']
    meshes, places = {}, {}
    for n, (fn, dist, floor) in things().items():
        store = WORK + 'v_' + n + '.pkl'                                     # kept until its name is given on the command line
        if not os.path.exists(store) or any(n == w or n.startswith(w) for w in want) or 'all' in want:
            pickle.dump(finish(n, fn, dist, floor), open(store, 'wb'))
            print('built', n, {k: len(v['t']) for k, v in pickle.load(open(store, 'rb'))[0].items()}, flush=True)
        meshes[n], pl = pickle.load(open(store, 'rb'))
        if pl and (n.endswith('_0') or not n[-1].isdigit()):
            places[n.rsplit('_', 1)[0] if n[-2:] == '_0' else n] = pl
    st = write_village(OUT + 'village.glb', meshes, dict(tiles=dict(places=places, sheet={k: rect(k) for k in SHEET})))
    print('triangles', sum(a for a, b in st.values()), 'vertices', sum(b for a, b in st.values()), 'bytes', os.path.getsize(OUT + 'village.glb'))
