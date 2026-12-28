# Things of chapter 1 that open, burn, break or roll: models (assets/world/objects.glb) and their three picture layers
# (s13 metal, s14 scanned things, s15 lichen stone). Same formats as world_models.py / world_tex.py.
#   python -I world_objects.py [textures] [models] [name …] [blaze [quick]]
#   blaze     film of the great fire (blaze.webp, blaze_v.png), about an hour on one core; blaze_pack only packs it again
#   CC0_DIR   folder with the Poly Haven mirror (see world_common.py)       OBJECTS_OUT  other target folder (tests)
# The fifth value of a corner ("wind" elsewhere) means here: number of the loose piece it belongs to (barricade, wood pile,
# wheels, logs) or, in parts called *_burn, how well it burns (0 … 1).
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
import world_common as wc
from world_models import *
import world_tex as wt

METAL, SCAN, LICHEN = 13, 14, 15
TARGET = os.environ.get('OBJECTS_OUT', OUT)
LIGHTING, CLOTH = 'polyhaven-models-lighting/', 'polyhaven-textures-textiles-and-leather-2/'
IRON, RUSTY, BRASS, GOLD = (.42, .41, .42), (.50, .40, .33), (1.85, 1.12, .37), (1.98, 1.42, .48)
OLD, FRESH, PALE = (.80, .74, .68), (1.35, 1.18, .98), (1.75, 1.45, 1.10)
HAY = (1.98, 1.66, 1.02)
V = lambda *a: np.array(a, float)


# ------------------------------------------------------------------ pictures

def value(f, seed, px=1024):
    a = np.random.default_rng(seed).random((f, f))
    return np.asarray(Image.fromarray(np.tile(a, (3, 3)).astype('f4')).resize((px * 3, px * 3), Image.BICUBIC))[px:2 * px, px:2 * px]


def fbm(f, seed, n=4):
    return sum(value(f * 2 ** k, seed + k) * .5 ** k for k in range(n)) / sum(.5 ** k for k in range(n))


def textures():
    wt.OUT = TARGET
    # metal, neutral: hammer marks, scratches, rust in the hollows. Colour comes from the tint (iron, brass).
    px = 1024
    rng = np.random.default_rng(13)
    y, x = np.mgrid[0:px, 0:px] / px
    H = np.zeros((px, px))
    n = 26                                                                  # overlapping blows of the hammer
    P = (np.stack(np.meshgrid(np.arange(n), np.arange(n), indexing='ij'), -1) + rng.uniform(.1, .9, (n, n, 2))) / n
    P, R = P.reshape(-1, 2), rng.uniform(.030, .052, n * n)
    d1 = np.full((px, px), 9.0)
    for (cx, cy), r in zip(P, R):
        i0, i1, j0, j1 = int((cy - .06) * px), int((cy + .06) * px), int((cx - .06) * px), int((cx + .06) * px)
        ii, jj = np.arange(i0, i1), np.arange(j0, j1)
        d = ((ii[:, None] / px - cy) ** 2 + (jj[None] / px - cx) ** 2) / r ** 2
        a, b = np.ix_(ii % px, jj % px)
        d1[a, b] = np.minimum(d1[a, b], d)
    H += np.clip(d1, 0, 1.2) * .55
    pit = np.clip((fbm(60, 5, 3) - .58) * 5, 0, 1)
    H -= pit * .35
    H += (fbm(8, 9) - .5) * .5
    rust = np.clip((fbm(7, 21, 5) - .52) * 5 + pit * .5, 0, 1)
    scratch = np.zeros((px, px))
    for k in range(150):
        a, l, p = rng.uniform(0, 3.14), int(rng.uniform(40, 260)), rng.random(2) * px
        t = np.arange(l)
        scratch[(p[0] + np.sin(a) * t).astype(int) % px, (p[1] + np.cos(a) * t).astype(int) % px] = rng.uniform(.3, 1)
    grey = .46 + .16 * (fbm(5, 40) - .5) + .10 * (d1.clip(0, 1) - .5) + .10 * scratch
    c = np.stack([grey, grey * .985, grey * .97], 2)
    c = c * (1 - rust[..., None] * .55) + np.array([.42, .24, .13]) * rust[..., None] * .55 * (.6 + .8 * fbm(40, 77, 2)[..., None])
    gx, gy = (np.roll(H, 1, 1) - np.roll(H, -1, 1)) * 5.5, (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 5.5
    s = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1)
    wt.save_layer('s13', np.clip(c, 0, 1), gx * s * .5 + .5, gy * s * .5 + .5, np.clip(.36 + .5 * rust + .2 * pit - .15 * scratch, 0, 1), q=78, npx=512, nq=84)

    # four scanned things, half size each
    def scan(folder, base, mean, sat, tint=(1, 1, 1), con=1.0):
        b = CC0 + folder + '/1k/textures/' + base + '_'
        g = lambda k: np.asarray(Image.open(b + k + '_1k.jpg').convert('RGB').resize((512, 512), Image.LANCZOS)).astype('f4') / 255
        arm, n = g('arm'), g('nor_gl')
        return wt.grade(g('diff'), mean, sat, tint, con, ao=arm[..., 0] ** .7), np.stack([n[..., 0], n[..., 1], arm[..., 1]], 2)
    chest, basket = (scan(STORE + a, a, *r) for a, r in (('treasure_chest', (.070, .62, (1, .97, .95), 1.1)), ('wicker_basket_02', (.13, .72))))
    h = CLOTH + 'hessian_230/1k/'                                          # waxed canvas: the weave of sacking, large folds and stains of its own
    w = np.asarray(Image.fromarray((wt.img(h, 'diff', 1024) * 255).astype('u1')).resize((512, 512), Image.LANCZOS)).astype('f4') / 255
    n = np.asarray(Image.fromarray((wt.img(h, 'nor', 1024) * 255).astype('u1')).resize((512, 512), Image.LANCZOS)).astype('f4') / 255
    st = np.clip(fbm(4, 60, 5)[::2, ::2] * 1.6 - .3, 0, 1)
    F = (fbm(6, 80, 3) + .5 * np.abs(fbm(5, 90, 3) - .5))[::2, ::2]
    fx, fy = (np.roll(F, 1, 1) - np.roll(F, -1, 1)) * 14, (np.roll(F, -1, 0) - np.roll(F, 1, 0)) * 14
    lum = wt.lin(w) @ wt.LUM
    c = np.array([.62, .55, .43]) * (.62 + .55 * lum / lum.mean() * .5 + .3 * st)[..., None] * (1 - .3 * np.clip(st - .6, 0, 1)[..., None] * np.array([.6, .9, 1.4]))
    canvas = wt.grade(np.clip(c, 0, 1), .20, .85), np.stack([np.clip(n[..., 0] * .5 + .25 + fx * .5, 0, 1), np.clip(n[..., 1] * .5 + .25 + fy * .5, 0, 1), np.full((512, 512), .95)], 2)
    Q = (chest, basket, straw_picture(), canvas)
    N = wt.quad([q[1] for q in Q])
    wt.save_layer('s14', wt.quad([q[0] for q in Q]), N[..., 0], N[..., 1], N[..., 2], q=82, npx=1024, nq=80)

    src = wt.S2 + 'mossy_rock/1k/'                                          # standing stones: grey under its lichen
    arm, n = wt.img(src, 'arm', 1024), wt.img(src, 'nor', 1024)
    wt.save_layer('s15', wt.grade(wt.img(src, 'diff', 1024), .115, .42, (1.02, 1, .97), 1.0, arm[..., 0], .5), n[..., 0], n[..., 1], arm[..., 1], q=76, npx=512, nq=84)
    for k in (13, 14, 15):
        print(f's{k}', os.path.getsize(TARGET + f's{k}_d.webp'), os.path.getsize(TARGET + f's{k}_n.jpg'))


# ------------------------------------------------------------------ tools

def straw_picture(px=512):
    """Hay: thousands of stalks laid over each other, combed downwards by the rain. Colour and (normal, roughness)."""
    from PIL import ImageDraw, ImageFilter
    rng, S = np.random.default_rng(12), px * 2
    col, hgt = Image.new('RGB', (S, S), (30, 22, 11)), Image.new('L', (S, S), 0)
    dc, dh = ImageDraw.Draw(col), ImageDraw.Draw(hgt)
    n = 15000
    for k in range(n):
        t = k / n                                                                            # the later the higher
        a = rng.normal(0, .42) if rng.random() < .72 else rng.uniform(-1.57, 1.57)
        l, w = rng.uniform(50, 240), rng.choice([2, 3, 3, 4, 5, 7], p=[.2, .25, .2, .2, .1, .05])
        x, y, bend = *rng.uniform(-60, S + 60, 2), rng.normal(0, .25)
        q = np.linspace(0, 1, 5)
        P = [(x + np.sin(a + bend * u) * l * u, y + np.cos(a + bend * u) * l * u) for u in q]
        c = np.array([214, 176, 102.]) * rng.uniform(.62, 1.12) * (.30 + .70 * t ** .8)
        c *= (1, 1, 1) if rng.random() < .7 else (.80, .92, .82) if rng.random() < .6 else (1.0, .84, .66)
        dc.line(P, tuple(int(min(v * .62, 255)) for v in c), int(w))
        dc.line([(p[0] - .5, p[1]) for p in P], tuple(int(min(v, 255)) for v in c), max(1, int(w) - 2))
        dh.line(P, int(40 + 190 * t), int(w))
        dh.line(P, int(62 + 190 * t), max(1, int(w) - 2))
    rgb = np.asarray(col.resize((px, px), Image.LANCZOS)).astype('f4') / 255
    H = np.asarray(hgt.filter(ImageFilter.GaussianBlur(.8)).resize((px, px), Image.LANCZOS)).astype('f4') / 255
    gx, gy = (np.roll(H, 1, 1) - np.roll(H, -1, 1)) * 2.6, (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 2.6
    s = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1)
    return wt.grade(rgb, .185, .92), np.stack([gx * s * .5 + .5, gy * s * .5 + .5, np.full((px, px), .92)], 2)


def quarter(k):
    """Corner mapping of a quarter of the scan layer for decimate()."""
    return (.5, (k % 2) * .5, (k // 2) * .5)


def piece(M, n, fn, *a, **kw):
    """Everything fn builds belongs to loose piece n."""
    at = len(M.parts)
    fn(*a, **kw)
    for q in M.parts[at:]:
        q['w'][:] = n / 255
    return M


def iron(M, pts, w=.03, h=None, tint=IRON, tex=.6, seg=3, up=(0, 0, 1), wob=.002, caps=True):
    """Forged bar along points."""
    for a, b in zip(pts, pts[1:]):
        M.beam(a, b, w, h or w, METAL, up=up, tint=tint, seg=seg, wob=wob, tex=tex, cham=.22, caps=caps)


def tube(M, path, r, n=8, layer=METAL, tint=IRON, tex=.6, closed=False, uv=None):
    """Round bar or rope along a path; r may be a list. Smooth."""
    P = np.asarray(path, float)
    m = len(P)
    r = np.broadcast_to(np.asarray(r, float), (m,))
    D = unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)) if closed else unit(np.gradient(P, axis=0))
    ref = V(0, 1, 0) if abs(D[:, 1]).mean() < .8 else V(1, 0, 0)
    X = unit(np.cross(D, ref))
    Y = np.cross(X, D)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    k = m + (1 if closed else 0)
    if closed:
        L = np.r_[L, L[-1] + np.linalg.norm(P[0] - P[-1])]
    a = np.linspace(0, TAU, n + 1)
    Q, uvs = [], []
    for i in range(k):
        j = i % m
        Q.append(P[j] + (np.cos(a)[:, None] * X[j] + np.sin(a)[:, None] * Y[j]) * r[j])
        uvs.append(np.stack([a / TAU * max(1, round(TAU * r.max() / tex)), np.full(n + 1, L[i] / tex)], 1))
    N = np.concatenate([np.cos(a)[:, None] * X[i % m] + np.sin(a)[:, None] * Y[i % m] for i in range(k)])
    T = [t for i in range(k - 1) for j in range(n) for t in ([i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1], [i * (n + 1) + j, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j])]
    M.add(np.concatenate(Q), np.array(T)[:, ::-1], np.concatenate(uvs) if uv is None else np.concatenate(uvs) * uv, layer, tint=tint, N=N)


def rivet(M, x, y, z, r=.022, axis=2, s=1, tint=IRON):
    """Flat round nail head looking along an axis."""
    n = 6
    a = np.arange(n) / n * TAU
    e = np.eye(3)
    u, v, w = e[(axis + 1) % 3], e[(axis + 2) % 3], e[axis] * s
    c = V(x, y, z)
    ring = c + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v) * r
    P = np.vstack([c + w * r * .6, ring])
    T = np.array([[0, 1 + i, 1 + (i + 1) % n] for i in range(n)])
    N = np.vstack([w, unit((ring - c) / r + w * .5)])
    M.add(P, T if s > 0 else T[:, ::-1], np.c_[P[:, 0], P[:, 1]] * 1.5, METAL, tint=tint, N=N)


def lump(M, c, r, layer=PLASTER, tint=(.1, .1, .1), glow=0, seed=0, n=5, sq=(1, 1, 1), tex=1.0, wind=0, rough=.25):
    """Irregular lump (coal, clod, sack)."""
    c = np.asarray(c, float)

    def fn(u, v):
        a, b = u * TAU, (v - .5) * np.pi
        d = np.stack([np.cos(b) * np.sin(a), np.sin(b), np.cos(b) * np.cos(a)], 1)
        k = 1 + noise(d + seed * 3.7, 1.6, seed) * rough
        return c + d * k[:, None] * r * np.array(sq)
    M.grid(fn, n + 1, n - 1, layer, lambda u, v: (u * TAU * r / tex + seed * .37, v * np.pi * r / tex), tint=tint, glow=glow, wind=wind)


def straws(M, pts, nor, rng, ln=(.10, .32), wd=.006, tint=HAY, droop=.5, wind=0, spread=.9):
    """Loose stalks sticking out of a surface: thin two-sided blades."""
    P, T, uv, N, C = [], [], [], [], []
    for p, n in zip(pts, nor):
        d = unit(n * rng.uniform(.2, .9) + rng.normal(0, spread, 3) + V(0, -droop, 0) * rng.random())
        if d @ n < .12:
            d = unit(d + n * (.25 - d @ n))
        s = unit(np.cross(d, rng.normal(0, 1, 3))) * wd * rng.uniform(.6, 1.4)
        l = rng.uniform(*ln)
        i, m = len(P), p + d * l * .55
        e = p + d * l + V(0, -.18 * l * droop, 0)
        P += [p - s, p + s, m - s, m + s, e]
        T += [[i, i + 1, i + 3], [i, i + 3, i + 2], [i + 2, i + 3, i + 4], [i + 1, i, i + 3], [i + 3, i, i + 2], [i + 3, i + 2, i + 4]]
        u0, k = rng.random(), rng.uniform(.7, 1.15)
        uv += [(u0, 0), (u0 + .02, 0), (u0, .1), (u0 + .02, .1), (u0 + .01, .2)]
        N += [unit(n + V(0, .4, 0))] * 5
        C += [np.array(tint) * k * q for q in (.55, .55, .9, .9, 1.1)]
    M.add(P, T, uv, PLASTER, N=N, col=np.minimum(np.array(C) * (.52, .45, .30), 1.99), wind=wind)


def surface(q, n, rng, keep=None):
    """n random points with normals on the triangles of a mesh part."""
    P, T, N = q['p'], q['t'], q['n']
    a = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)
    if keep is not None:
        a = a * keep(P[T].mean(1), N[T].mean(1))
    f = rng.choice(len(T), n, p=a / a.sum())
    b = rng.dirichlet((1, 1, 1), n)[..., None]
    return (P[T[f]] * b).sum(1), unit((N[T[f]] * b).sum(1))


def hay(M, fn, nu, nv, n, rng, tint=HAY, wind=0, ln=(.10, .30), flip=False, tex=1.5):
    """A body of hay: displaced surface and loose stalks on it."""
    wave = lambda t: np.abs(t % 2 - 1)                                                       # the picture is mirrored from field to field, borders on the lines of the grid
    M.grid(fn, nu, nv, SCAN, lambda u, v: (.012 + .476 * wave(u * nu / 4), .512 + .476 * wave(v * nv / 8 if nv > 8 else v * nv / 4)), tint=(1, 1, 1), wind=wind, flip=flip)
    q = M.parts[-1]
    q['n'][:nv + 1] = q['n'][-nv - 1:] = unit(q['n'][:nv + 1] + q['n'][-nv - 1:])
    q['c'] = np.clip(q['c'] * (.86 + .30 * noise(q['p'], 3.0, 5) + .16 * noise(q['p'], 9.0, 6))[:, None], 0, 1.99)
    if n:
        p, nn = surface(q, n, rng)
        straws(M, p, nn, rng, ln=ln, wind=wind, tint=tint)


def boulderish(M, w, h, d, seed, layer=LICHEN, tex=1.4, n=(10, 14, 4), disp=.045, tint=(1, 1, 1), arch=0.0, lean=0.0, y0=-.35, flat=0.0, edge=5.0):
    """Standing stone: rounded slab h high (from y0 below ground) with an arched top of height `arch`; front (+Z) kept `flat`."""
    nx, ny, nz = n
    P, T = [], []

    def face(o, a, b, na, nb):
        i0 = len(P)
        for i in range(na + 1):
            for j in range(nb + 1):
                P.append(o + a * (i / na) + b * (j / nb))
        for i in range(na):
            for j in range(nb):
                p = i0 + i * (nb + 1) + j
                q = p + nb + 1
                T.extend([[p, q, q + 1], [p, q + 1, p + 1]])
    X, Y, Z = V(2, 0, 0), V(0, 1, 0), V(0, 0, 2)
    face(V(-1, 0, 1), X, Y, nx, ny)
    face(V(1, 0, -1), -X, Y, nx, ny)
    face(V(1, 0, 1), -Z, Y, nz, ny)
    face(V(-1, 0, -1), Z, Y, nz, ny)
    face(V(-1, 1, 1), X, -Z, nx, nz)
    P, T = np.array(P), np.array(T)
    y = P[:, 1]
    yy = y0 + (h - y0) * y
    straight = h - arch
    k = np.where(yy > straight, np.sqrt(np.maximum(1 - ((yy - straight) / max(arch, 1e-6)) ** 2, 0)) if arch else 1, 1)
    k = .10 + .90 * k if arch else k
    # round the edges: pull the corners of the cross section in
    ax, az = np.abs(P[:, 0]) ** edge, np.abs(P[:, 2]) ** edge
    r = (ax + az + 1e-9) ** (-1 / edge)
    r = np.where((np.abs(P[:, 0]) > .999) | (np.abs(P[:, 2]) > .999), np.minimum(r, 1), 1)
    foot = 1 + .10 * np.clip(1 - np.maximum(yy, 0) / (h * .5), 0, 1)
    Q = np.stack([P[:, 0] * r * w / 2 * k * foot, yy, P[:, 2] * r * d / 2 * foot * (1 - .18 * np.clip(yy / h, 0, 1)) * (.55 + .45 * k)], 1)
    c = Q - V(0, h * .45, 0)
    dirn = unit(c * V(1 / w, .4 / h, 1 / d))
    ds = noise(Q, 1.5, seed) * disp * 1.3 + noise(Q, 4.0, seed + 1) * disp * .7 + noise(Q, 9.0, seed + 2) * disp * .3
    front = np.clip((P[:, 2] - .6) / .4, 0, 1) * flat * np.clip((yy - .28) / .15, 0, 1) * np.clip((.86 - np.abs(P[:, 0])) / .14, 0, 1)
    Q = Q + dirn * (ds * (1 - .85 * front))[:, None]
    Q[:, 2] += lean * np.maximum(Q[:, 1], 0)
    key = np.round(Q, 4)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    fn = np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]])
    acc = np.zeros((inv.max() + 1, 3))
    for j in range(3):
        np.add.at(acc, inv[T[:, j]], fn)
    N = unit(acc)[inv]
    a = np.abs(N)
    uv = np.where((a[:, 1] > np.maximum(a[:, 0], a[:, 2]))[:, None], Q[:, [0, 2]], np.where((a[:, 0] > a[:, 2])[:, None], np.stack([Q[:, 2], -Q[:, 1]], 1), np.stack([Q[:, 0], -Q[:, 1]], 1)))
    # one direction per triangle for the picture, or it smears where the direction changes
    t = T.ravel()
    fa = np.abs(fn).argmax(1).repeat(3)
    q = Q[t]
    uv = np.where((fa == 1)[:, None], q[:, [0, 2]], np.where((fa == 0)[:, None], np.stack([q[:, 2], -q[:, 1]], 1), np.stack([q[:, 0], -q[:, 1]], 1)))
    M.add(q, np.arange(len(t)).reshape(-1, 3), uv / tex + seed * .31, layer, tint=tint, N=N[t])


# ------------------------------------------------------------------ gate

GATE_HALF, LEAF_H = 2.3, 3.95


def gate():
    M = Mesh(31)
    for s in (-1, 1):
        M.push(s * 3.2, 0, 0)
        shell(M, 1.62, 1.62, -1.2, 1.2, STONE, 1.9, .30, .05, r=.12, bulge=.03, seed=4 + s)
        shell(M, 1.46, 1.46, 1.15, 4.62, STONE, 1.9, .34, .035, r=.10, bulge=.02, seed=8 + s)
        for k, (y, w) in enumerate(((1.16, 1.70), (4.60, 1.76))):                          # string course and cap
            for i in range(4):
                M.push(yaw=i * np.pi / 2)
                M.box(w, .15 if k == 0 else .20, .36, 0, y, w / 2 - .18, STONE, wob=.015, cham=.2, seg=.35, tex=1.5, tint=(.92, .92, .9))
                M.pop()
        M.quad([-.8, 4.78, .8], [.8, 4.78, .8], [.8, 4.78, -.8], [-.8, 4.78, -.8], STONE, tint=(.7, .7, .7))
        # torch: ring and foot of iron, a stake wrapped in tarred cloth
        iron(M, [V(0, 2.62, .70), V(0, 2.66, .98)], .035)
        iron(M, [V(0, 3.02, .70), V(0, 3.04, .92)], .035)
        lathe_ring_y(M, 0, 3.03, .955, .052, .014)
        rivet(M, 0, 2.60, .755, .05)
        rivet(M, 0, 3.02, .755, .05)
        M.beam([0, 2.58, .97], [0, 3.10, .95], .055, .055, WOOD, tint=OLD, seg=3)
        lathe_xyz(M, 0, 3.06, .95, [(.045, 0), (.085, .05), (.095, .14), (.07, .22), (0, .25)], 8, THATCH, (.16, .13, .11))
        M.pop()
    # threshold and lintel
    M.box(4.9, .12, .7, 0, -.09, 0, STONE, wob=.02, seg=.5, tex=1.5, tint=(.8, .8, .78))
    for z in (-.30, .30):
        M.beam([-3.9, 4.86, z * 1.6], [3.9, 4.86, z * 1.6], .30, .30, WOOD, tint=OLD, wob=.02, seg=.8)
    M.beam([-2.5, 4.30, .22], [2.5, 4.30, .22], .34, .42, WOOD, tint=OLD, wob=.015, seg=.6)
    for s in (-1, 1):
        M.beam([s * 2.42, -.1, .22], [s * 2.42, 4.2, .22], .22, .26, WOOD, tint=OLD, wob=.012, seg=.6)
        M.beam([s * 2.32, 3.35, .22], [s * 1.55, 4.12, .22], .16, .18, WOOD, tint=OLD)
        for y in (.75, 3.2):                                                                 # pintles that carry the leaves
            iron(M, [V(s * 2.44, y, .06), V(s * 2.30, y, .02)], .09, .07)
    # walk
    rng = M.rng
    for z in np.arange(-.98, 1.0, .245):
        M.beam([-4.05 + rng.uniform(-.06, .06), 5.04, z], [4.05 + rng.uniform(-.06, .06), 5.04 + rng.uniform(-.01, .01), z], .232, .06, PLANK, tint=(1.1, 1.05, 1.0), wob=.008, seg=1.1, tex=1.0)
    for s in (-1, 1):
        for x in (-3.9, -1.3, 1.3, 3.9):
            M.beam([x, 4.55 if abs(x) > 3 else 4.98, s * 1.0], [x, 6.02 if abs(x) < 3 else 7.05, s * 1.0], .15, .15, WOOD, tint=OLD, wob=.012)
        M.beam([-4.0, 5.95, s * 1.0], [4.0, 5.95, s * 1.0], .13, .10, WOOD, tint=OLD)
        for k in range(15):
            x = -3.75 + k * .535
            M.beam([x, 5.08, s * 1.04], [x + rng.uniform(-.02, .02), 5.78 + rng.uniform(-.05, .06), s * 1.04], .38, .045, PLANK, up=(0, 0, 1), tint=(.95, .9, .86), wob=.006, seg=2, tex=.9)
        M.beam([-4.15, 7.08, s * 1.0], [4.15, 7.08, s * 1.0], .17, .17, WOOD, tint=OLD, wob=.015)
        for x in (-3.9, 3.9):
            M.beam([x * .985, 6.35, s * 1.0], [x * .80, 7.02, s * 1.0], .10, .10, WOOD, tint=OLD)
            M.beam([x, 6.35, s * 1.0], [x, 7.02, s * .45], .10, .10, WOOD, tint=OLD)
    for x in (-3.9, 0, 3.9):
        M.beam([x, 7.10, -1.2], [x, 7.10, 1.2], .14, .14, WOOD, tint=OLD)
    thatch(M, 8.2, 2.3, 7.10, 1.25, over=.32, thick=.26, sag=.10, seed=3)
    return M


def lathe_xyz(M, x, y, z, prof, n, layer, tint, tex=.6, glow=0):
    M.push(x, y, z)
    lathe(M, prof, n, layer, tex=tex, tint=tint)
    M.parts[-1]['g'][:] = glow
    M.pop()


def lathe_ring_y(M, x, y, z, R, r, n=14, m=6, tint=IRON, layer=METAL):
    a = np.arange(n) / n * TAU
    tube(M, np.stack([x + np.sin(a) * R, np.full(n, y), z + np.cos(a) * R], 1), r, m, layer, tint, closed=True)


def leaf():
    """One leaf of the gate: hinge at x = 0, runs to +x; both faces are seen."""
    M = Mesh(33)
    rng, W = M.rng, GATE_HALF - .05
    n = 8
    for k in range(n):
        x = (k + .5) * W / n + .01
        M.beam([x, .06 + rng.uniform(0, .03), 0], [x, LEAF_H - rng.uniform(0, .05), 0], W / n * .985, .085, PLANK, up=(0, 0, 1), tint=np.array([.74, .76, .76]) * rng.uniform(.88, 1.1), wob=.004, seg=.9, cham=.14, tex=1.0)
    for y in (.42, 2.05, 3.55):
        M.beam([.02, y, -.085], [W - .02, y, -.085], .24, .09, WOOD, up=(0, 0, 1), tint=OLD, wob=.006, seg=.8)
    M.beam([.12, .55, -.085], [W - .12, 1.93, -.085], .20, .075, WOOD, up=(0, 0, 1), tint=OLD, wob=.006)
    M.beam([.12, 2.18, -.085], [W - .12, 3.43, -.085], .20, .075, WOOD, up=(0, 0, 1), tint=OLD, wob=.006)
    for y in (.75, 3.2):                                                                     # long hinge straps with split ends, both sides
        for z, s in ((.052, 1), (-.137, -1)):
            M.beam([-.03, y, z], [W * .74, y, z], .105, .018, METAL, up=(0, 0, 1), tint=IRON, wob=.003, seg=.6, tex=.6, taper=.72)
            for e in (-1, 1):
                a = np.linspace(0, 1, 7)
                tube(M, np.stack([W * .73 + a * .20, y + e * (np.sin(a * 2.7) * .10), np.full(7, z + s * .004)], 1), .017 * (1 - .5 * a), 6)
            for k in range(7):
                rivet(M, .10 + k * .235, y, z + s * .008, .024, 2, s)
        tube(M, [V(-.03, y - .09, -.02), V(-.03, y + .09, -.02)], .05, 9)
    for y in (.06, LEAF_H - .06):                                                            # iron shoes
        for z, s in ((.050, 1), (-.052, -1)):
            M.beam([.0, y + .03, z], [W, y + .03, z], .10, .012, METAL, up=(0, 0, 1), tint=RUSTY, wob=.002, seg=1, tex=.6)
    for k in range(4):                                                                       # nails of the ledgers
        for y in (.42, 2.05, 3.55):
            for d in (-.05, .06):
                rivet(M, .16 + k * .60 + d, y + d * .7, .044, .02)
    x = W - .26
    lathe_xyz(M, x, 1.32, .06, [(.0, .0)], 3, METAL, IRON) if False else None
    M.beam([x, 1.22, .056], [x, 1.52, .056], .15, .014, METAL, up=(0, 0, 1), tint=IRON, seg=3, tex=.5)
    a = np.arange(16) / 16 * TAU
    tube(M, np.stack([x + np.sin(a) * .095, 1.33 + np.cos(a) * .095, np.full(16, .088) + np.cos(a) * -.012], 1), .014, 7, closed=True)
    tube(M, [V(x, 1.42, .05), V(x, 1.43, .10)], .018, 6)
    M.beam([x - .5, 1.70, -.15], [W - .01, 1.70, -.15], .13, .10, WOOD, tint=OLD, seg=2)       # the bar behind
    return M


# ------------------------------------------------------------------ lever, chest

def lever_base():
    M = Mesh(41)
    boulderish(M, .74, .54, .62, 11, n=(6, 6, 5), disp=.035, y0=-.3, edge=4, tint=(.95, .95, .95), layer=LICHEN, tex=.9)
    M.box(.46, .035, .40, 0, .535, 0, METAL, seg=.3, tint=RUSTY, tex=.5, wob=.003)
    for s in (-1, 1):
        M.beam([s * .085, .55, 0], [s * .085, .74, 0], .045, .16, METAL, tint=IRON, seg=2, tex=.5)
        rivet(M, s * .108, .62, 0, .038, 0, s)
        for z in (-.15, .15):
            rivet(M, s * .18, .57, z, .024, 1)
    a = np.linspace(-.85, .85, 12)                                                           # toothed arc the lever clicks along
    P = np.stack([np.zeros(12), .62 + np.cos(a) * .24, np.sin(a) * .24], 1)
    tube(M, P, .014, 6)
    for p in P[1:-1]:
        M.beam(p, p + unit(p - V(0, .62, 0)) * .035, .02, .02, METAL, tint=IRON, seg=3)
    t = np.linspace(0, 1, 9)                                                                 # chain into the ground
    for i in range(7):
        c = V(-.20 - i * .055, .50 - i * .085 - .006 * i * i, .05)
        b = np.arange(8) / 8 * TAU
        A = np.stack([np.sin(b) * .022, np.cos(b) * .042, 0 * b], 1) if i % 2 else np.stack([0 * b, np.cos(b) * .042, np.sin(b) * .022], 1)
        tube(M, c + A, .0075, 5, closed=True)
    return M


def lever_arm():
    """Pivot at the origin, stands upright."""
    M = Mesh(42)
    M.beam([0, -.07, 0], [0, .62, 0], .05, .072, METAL, tint=IRON, seg=.3, tex=.5, taper=.8)
    M.beam([0, .55, 0], [0, 1.08, 0], .062, .062, WOOD, tint=(1.0, .82, .66), seg=.25, cham=.35, tex=.5, wob=.004)
    for y in (.56, .80, 1.04):
        lathe_ring_y(M, 0, y, 0, .036, .010, 12, 6)
    lathe_xyz(M, 0, 1.07, 0, [(.035, 0), (.05, .03), (.045, .07), (0, .095)], 10, METAL, RUSTY)
    tube(M, [V(-.10, 0, 0), V(.10, 0, 0)], .028, 8)
    return M


def chest(part, brass):
    src = {p['node'].replace('treasure_chest_', ''): p for p in read_gltf(STORE + 'treasure_chest/1k/treasure_chest_1k.gltf')}
    M = Mesh(43)
    s = 1.16
    t = (.66, .52, .41) if not brass else (.80, .62, .42)
    if part == 'base':
        d = decimate(src['bottom'], 3600, SCAN, quarter(0))
        M.push(0, .02, 0, s=s)
        d['pos'] = d['pos'] + src['bottom']['T']
        M.mesh(d, tint=t)
        for h in ('handle_left', 'handle_right'):
            e = decimate(src[h], 220, SCAN, quarter(0))
            e['pos'] = e['pos'] + src[h]['T']
            M.mesh(e, tint=t)
        M.pop()
        # what lies inside
        rng = np.random.default_rng(5)
        f = lambda u, v: np.stack([(u - .5) * .90, .24 + .14 * np.sin(u * np.pi) * np.sin(v * np.pi) + noise(np.stack([u * 9, v * 5, u * 0], 1), 1, 3) * .018, (v - .5) * -.46], 1)
        M.grid(f, 10, 6, SCAN, lambda u, v: (.53 + u * .44, .53 + v * .3), tint=(.42, .26, .20))
        for k in range(110):                                                                 # coins
            u, v = rng.beta(2.2, 2.2), rng.beta(2, 2)
            p = f(np.array([u]), np.array([v]))[0] + V(0, .008 + .02 * rng.random(), 0)
            M.push(*p, yaw=rng.uniform(0, 6), pitch=rng.normal(0, .35), roll=rng.normal(0, .35))
            a = np.arange(9) / 9 * TAU
            r = rng.uniform(.017, .024)
            Q = np.vstack([[0, .003, 0], np.stack([np.sin(a) * r, 0 * a + .003, np.cos(a) * r], 1), np.stack([np.sin(a) * r * 1.02, 0 * a - .002, np.cos(a) * r * 1.02], 1)])
            T = [[0, 1 + i, 1 + (i + 1) % 9] for i in range(9)] + [t2 for i in range(9) for t2 in ([1 + i, 10 + i, 10 + (i + 1) % 9], [1 + i, 10 + (i + 1) % 9, 1 + (i + 1) % 9])]
            M.add(Q, T, np.c_[Q[:, 0], Q[:, 2]] * 3 + rng.random(2), METAL, tint=np.array(GOLD) * rng.uniform(.7, 1.05), wind=1)
            M.pop()
        bottle(M, -.27, .36, .06, .9, roll=1.2, yaw=.5)
        bottle(M, .24, .35, -.07, .85, roll=-1.35, yaw=-.4)
    else:                                                                                    # lid, hinge at the origin
        t = tuple(np.array(t) * (.90, .94, .98))
        d = decimate(src['lid'], 2900, SCAN, quarter(0))
        M.push(0, 0, 0, s=s)
        M.mesh(d, tint=t)
        e = decimate(src['lock'], 420, SCAN, quarter(0))
        e['pos'] = e['pos'] + src['lock']['T'] - src['lid']['T']
        M.mesh(e, tint=t)
        M.pop()
    return M


def bottle(M, x, y, z, s=1.0, roll=0, yaw=0, col=(.55, .09, .05)):
    """Small healing potion: thick glass, wax, cord."""
    M.push(x, y, z, yaw, 0, roll, s=s)
    lathe(M, [(0, 0), (.040, .002), (.050, .02), (.052, .055), (.040, .085), (.018, .102), (.015, .130)], 12, METAL, tex=.5, tint=col)
    M.parts[-1]['w'][:] = 1
    lathe(M, [(.022, .126), (.023, .140), (.017, .142), (.017, .160), (0, .163)], 9, PLASTER, tex=.3, tint=(.45, .10, .07))
    lathe(M, [(.0185, .104), (.022, .108), (.0185, .114)], 9, THATCH, tex=.2, tint=(1.6, 1.3, .9))
    M.pop()


# ------------------------------------------------------------------ fire bowls

def coals(M, r, y, n, seed, glow=.45, size=.075, rise=.10):
    """Bed of coals and ash: `glow` is the strength when burning; the page scales it."""
    rng = np.random.default_rng(seed)

    def bed(u, v):
        a, q = u * TAU, v * r
        return np.stack([np.sin(a) * q, y + rise * (1 - v ** 2) + .012 * np.sin(a * 7 + v * 9), np.cos(a) * q], 1)
    M.grid(bed, 16, 4, PLASTER, lambda u, v: (np.sin(u * TAU) * v * r * 1.6, np.cos(u * TAU) * v * r * 1.6), tint=(.13, .12, .115))
    q = M.parts[-1]
    q['g'] = np.tile(np.interp(np.linspace(0, 1, 5), [0, .6, 1], [glow, glow * .8, 0]), 17)
    for k in range(n):
        a, d = rng.uniform(0, TAU), np.sqrt(rng.random()) * r * .92
        s = size * rng.uniform(.6, 1.35)
        lump(M, [np.sin(a) * d, y + rise * (1 - (d / r) ** 2) + s * .25, np.cos(a) * d], s, tint=np.array([.10, .095, .09]) * rng.uniform(.6, 1.6), glow=glow * rng.uniform(.25, 1) * (1 - .5 * (d / r) ** 3), seed=int(rng.integers(1, 99)), n=4, tex=.35, rough=.4)


def billets(M, r, y, n, seed, ln, rad, stand=.6):
    """Split wood leaning together over the coals; burns from the middle outwards."""
    rng = np.random.default_rng(seed)
    for k in range(n):
        a = k / n * TAU + rng.uniform(-.2, .2)
        b = V(np.sin(a) * r, y + rng.uniform(0, .03), np.cos(a) * r)
        t = V(np.sin(a + 2.6) * r * .18, y + ln * stand * rng.uniform(.85, 1.1), np.cos(a + 2.6) * r * .18)
        t = b + unit(t - b) * ln * rng.uniform(.85, 1.1)
        at = len(M.parts)
        if rng.random() < .55:
            log(M, b, t, rad * rng.uniform(.8, 1.15), 8, BARK, tint=(1.15, 1.08, 1.0), seg=ln / 4, wob=.08)
        else:
            M.beam(b, t, rad * 1.8, rad * 1.5, WOOD, tint=PALE, wob=.01, seg=ln / 4, cham=.3, tex=.9)
        for q in M.parts[at:]:
            h = np.clip((q['p'] - b) @ unit(t - b) / ln, 0, 1)
            q['w'] = np.clip(.35 + .75 * h, 0, 1)


def brazier(kind):
    M = Mesh(51 + kind)
    if kind == 0:                                                                            # iron tripod, for places without masons
        for k in range(3):
            a = k / 3 * TAU + .3
            d = V(np.sin(a), 0, np.cos(a))
            t = np.linspace(0, 1, 9)
            r = .56 - .30 * np.sin(t * np.pi * .9) + .10 * t
            tube(M, d * r[:, None] + V(0, 1, 0) * (-.05 + 1.36 * t)[:, None], .027, 8)
            tube(M, d * (.56 + .05 * np.sin(t * 5))[:, None] + V(0, 1, 0) * (.0 + .06 * np.sin(t * 3.1))[:, None] + d * (t * .10)[:, None], .022, 6)
        lathe_ring_y(M, 0, .52, 0, .275, .016, 18)
        prof = [(.10, .98), (.30, 1.02), (.47, 1.12), (.56, 1.27), (.585, 1.36), (.60, 1.375), (.575, 1.38), (.54, 1.28), (.42, 1.14), (.0, 1.10)]
        lathe(M, prof, 22, METAL, tex=.7, tint=IRON)
        for k in range(12):
            a = (k + .5) / 12 * TAU
            M.push(yaw=a)
            rivet(M, 0, 1.315, .578, .02)
            M.pop()
        for k in range(3):                                                                   # cage of the bowl
            a = k / 3 * TAU + .3
            iron(M, [V(np.sin(a) * .60, 1.30, np.cos(a) * .60), V(np.sin(a) * .66, 1.52, np.cos(a) * .66)], .04, .02)
        lathe_ring_y(M, 0, 1.50, 0, .655, .013, 22)
        top = 1.20
    elif kind == 1:                                                                          # stone foot with an iron bowl
        shell(M, 1.06, 1.06, -.5, .16, LICHEN, 1.2, .22, .03, r=.10, seed=3)
        for i in range(4):
            M.push(yaw=i * np.pi / 2)
            M.beam([-.50, .17, .40], [.50, .17, .40], .24, .08, LICHEN, tint=(.95, .95, .95), wob=.012, seg=.25, tex=1.2)
            M.pop()
        shell(M, .70, .70, .14, .92, LICHEN, 1.2, .16, .018, r=.09, seed=5)
        for i in range(4):
            M.push(yaw=i * np.pi / 2)
            M.beam([-.46, .98, .36], [.46, .98, .36], .20, .15, LICHEN, tint=(1.05, 1.05, 1.02), wob=.012, seg=.22, tex=1.2, cham=.25)
            M.pop()
        M.quad([-.4, 1.05, .4], [.4, 1.05, .4], [.4, 1.05, -.4], [-.4, 1.05, -.4], LICHEN, tint=(.5, .5, .5))
        prof = [(.16, 1.03), (.30, 1.06), (.50, 1.14), (.61, 1.27), (.645, 1.38), (.67, 1.40), (.64, 1.415), (.59, 1.31), (.44, 1.18), (.0, 1.14)]
        lathe(M, prof, 26, METAL, tex=.8, tint=IRON)
        for k in range(4):
            a = (k + .5) / 4 * TAU
            d, n = V(np.sin(a), 0, np.cos(a)), 7
            t = np.linspace(0, 1, n)
            tube(M, d * np.interp(t, [0, .5, 1], [.40, .56, .66])[:, None] + V(0, 1, 0) * np.interp(t, [0, .5, 1], [1.03, 1.13, 1.42])[:, None], .024, 6)
            M.push(yaw=a)
            b = np.arange(12) / 12 * TAU
            tube(M, np.stack([np.sin(b) * .06, 1.27 - .06 + np.cos(b) * .06, np.full(12, .665)], 1), .010, 6, closed=True)
            M.pop()
        top = 1.24
    else:                                                                                    # the glow of the hearths: a brass bowl on a worked stone
        shell(M, 1.0, 1.0, -.5, .14, LICHEN, 1.2, .2, .02, r=.08, seed=13)
        lathe(M, [(.44, .13), (.45, .20), (.36, .26), (.30, .34), (.275, .60), (.30, .80), (.38, .88), (.46, .93), (.46, 1.02), (.0, 1.03)], 24, LICHEN, tex=1.1, tint=(1.15, 1.12, 1.05), wob=.008)
        prof = [(.12, 1.00), (.17, 1.03), (.15, 1.07), (.27, 1.10), (.45, 1.16), (.57, 1.27), (.605, 1.38), (.655, 1.405), (.655, 1.425), (.60, 1.43), (.565, 1.32), (.43, 1.20), (.0, 1.15)]
        lathe(M, prof, 40, METAL, tex=.9, tint=BRASS)
        for y, r in ((1.355, .603), (1.23, .545)):
            lathe_ring_y(M, 0, y, 0, r, .0085, 36, 5, tint=GOLD)
        for k in range(24):                                                                  # embossed flames around the bowl
            a = k / 24 * TAU
            d, u, sd = V(np.sin(a), 0, np.cos(a)), V(0, 1, 0), V(np.cos(a), 0, -np.sin(a))
            t = np.linspace(0, 1, 6)
            rr = np.interp(t, [0, 1], [.553, .602]) + .004
            tube(M, d * rr[:, None] + u * (1.245 + .095 * t)[:, None] + sd * (.016 * np.sin(t * 5))[:, None], .010 * np.sin(np.pi * (.25 + .75 * t)) + .001, 5, tint=GOLD)
        for s in (-1, 1):
            b = np.linspace(-.2, np.pi + .2, 12)
            tube(M, np.stack([s * (.62 + np.sin(b) * .10), 1.30 + np.cos(b) * .075, 0 * b], 1), .016, 7, tint=BRASS)
        top = 1.25
    return M, top


def brazier_fire(kind, top):
    M = Mesh(55 + kind)
    r = (.46, .50, .48)[kind]
    coals(M, r, top - .02, 26 if kind < 2 else 30, 9 + kind, rise=.09)
    if kind < 2:
        billets(M, r * .72, top + .06, 5, 3 + kind, .46, .042, .7)
    else:                                                                                    # always tended: small coal, two short billets
        billets(M, r * .62, top + .06, 3, 6, .34, .036, .5)
    return M


def festfeuer():
    """Fire place of the feast: ring of stones, seats; the wood is stacked and dry until it burns."""
    peb = []
    R = {p['node'][-6:]: p for p in read_gltf(NATURE5 + 'rock_moss_set_02/1k/rock_moss_set_02_1k.gltf')}
    for k in ('rock08', 'rock09', 'rock12', 'rock10'):
        d = decimate(R[k], 150, ROCKS)
        d['pos'] = (d['pos'] - d['pos'].mean(0)) / np.abs(d['pos']).max() * .22
        peb.append(d)
    M = Mesh(61)
    rng = M.rng
    for k in range(12):
        a, r = k / 12 * TAU + rng.uniform(-.08, .08), rng.uniform(.85, 1.2)
        M.push(np.sin(a) * .86, .05, np.cos(a) * .86, rng.uniform(0, 6), rng.uniform(-.2, .2), 0, r)
        M.mesh(peb[k % 4], tint=(.70, .68, .67))
        M.pop()
    for (x, z, yaw, l, r) in ((1.95, .4, .5, .95, .215), (-1.45, 1.55, -.8, .85, .20)):
        M.push(x, r - .02, z, yaw)
        log(M, [-l, 0, 0], [l, .02, 0], r, 12, seg=.4, wob=.05)
        M.pop()
    B = Mesh(62)
    coals(B, .72, .02, 34, 21, rise=.10, size=.07)
    rng = np.random.default_rng(8)
    n = 11
    for k in range(n):                                                                       # tent of logs
        a = k / n * TAU + rng.uniform(-.12, .12)
        b, t = V(np.sin(a) * .60, .05, np.cos(a) * .60), V(np.sin(a + 2.4) * .07, 1.08 + rng.uniform(-.10, .12), np.cos(a + 2.4) * .07)
        at = len(B.parts)
        if k % 3:
            log(B, b, t, rng.uniform(.05, .072), 9, BARK if k % 2 else FIRBARK, tint=(1.1, 1.05, 1.0), seg=.25, wob=.07)
        else:
            B.beam(b, t, .13, .10, WOOD, tint=PALE, wob=.012, seg=.25, cham=.3, tex=.9)
        for q in B.parts[at:]:
            h = np.clip((q['p'][:, 1] - .05) / 1.0, 0, 1)
            q['w'] = np.clip(.30 + .8 * h, 0, 1)
    for k in range(4):                                                                       # square stack inside
        for s in (-1, 1):
            at = len(B.parts)
            y = .16 + k * .115
            a, b = (V(-.33, y, s * .19), V(.33, y, s * .19)) if k % 2 else (V(s * .19, y, -.33), V(s * .19, y, .33))
            B.beam(a, b, .085, .085, WOOD, tint=FRESH, wob=.01, seg=.3, cham=.3)
            for q in B.parts[at:]:
                q['w'][:] = .95
    return M, B


# ------------------------------------------------------------------ the beacon

def beacon_burn():
    """What lies in the great bowl: coals, and dry wood stacked to a point (top about 8.9 m)."""
    M = Mesh(72)
    coals(M, 1.72, 6.92, 46, 31, rise=.22, size=.15)
    rng = np.random.default_rng(4)

    def share(at, lo=.35):
        for q in M.parts[at:]:
            r, h = np.hypot(q['p'][:, 0], q['p'][:, 2]), q['p'][:, 1]
            q['w'] = np.clip(lo + .45 * np.clip((h - 7.0) / 1.6, 0, 1) + .35 * np.clip(1 - r / 1.3, 0, 1), 0, 1)
    for ring, (n, r, h, rad) in enumerate(((17, 1.42, 8.72, .105), (11, .92, 8.95, .095))):
        for k in range(n):
            a = (k + ring * .5) / n * TAU + rng.uniform(-.08, .08)
            b = V(np.sin(a) * r, 7.12 + rng.uniform(-.03, .05), np.cos(a) * r)
            t = V(np.sin(a + 2.2) * .13, h + rng.uniform(-.22, .22), np.cos(a + 2.2) * .13)
            at = len(M.parts)
            if (k + ring) % 4 == 3:
                M.beam(b, t, .21, .16, WOOD, tint=PALE, wob=.015, seg=.4, cham=.3, tex=1.1)
            else:
                log(M, b, t, rad * rng.uniform(.8, 1.2), 9, BARK if k % 2 else FIRBARK, tint=(1.12, 1.06, 1.0), seg=.4, wob=.06)
            share(at)
    for k in range(9):                                                                       # brushwood between the logs
        a = k / 9 * TAU + .2
        c = V(np.sin(a) * 1.05, 7.35, np.cos(a) * 1.05)
        at = len(M.parts)
        for i in range(9):
            d = unit(V(np.sin(a) * rng.uniform(.0, .8) + rng.normal(0, .3), rng.uniform(.3, 1.1), np.cos(a) * rng.uniform(.0, .8) + rng.normal(0, .3)))
            l = rng.uniform(.5, .95)
            t = np.linspace(0, 1, 4)
            tube(M, c + rng.normal(0, .05, 3) + d * (t * l)[:, None] + np.sin(t * 3)[:, None] * rng.normal(0, .04, 3), .013 * (1 - .6 * t), 4, BARK, (1.0, .92, .85))
        share(at, .8)
    return M


# ------------------------------------------------------------------ barricade, wood pile

def barricade():
    """Beams, planks and household goods wedged across the road, 7 m along x, 1.5 deep, 1.9 high. Every piece can fly on its own."""
    M = Mesh(81)
    rng = M.rng
    k = [0]

    def P(fn, *a, **kw):
        k[0] += 1
        piece(M, k[0], fn, *a, **kw)
    B = lambda a, b, w, h=None, t=OLD, **kw: P(M.beam, a, b, w, h or w, WOOD, tint=np.array(t) * rng.uniform(.85, 1.15), wob=.02, cham=.2, **kw)
    # carrying beams that lean on each other
    for x, l in ((-3.0, 1), (-1.75, -1), (-.45, 1), (.85, -1), (2.05, 1), (3.1, -1)):
        B([x - .55 * l, -.12, .62], [x + .50 * l, 1.95 + rng.uniform(-.1, .15), -.30], .20, .18, (1.0, .93, .86))
        B([x + .45 * l, -.12, -.62], [x - .35 * l, 1.72 + rng.uniform(-.1, .1), .30], .17, .17)
    # long ones on top and in front
    B([-3.7, .42, .36], [1.2, .62, .52], .24, .22, (1.05, .98, .9))
    B([-.8, 1.22, .18], [3.75, .82, .48], .23, .20)
    B([-3.45, 1.52, -.10], [.9, 1.40, .10], .20, .18, (.95, .88, .8))
    B([-.2, 1.72, -.05], [3.4, 1.55, .05], .19, .19)
    B([-3.5, .30, -.55], [3.4, .42, -.52], .22, .20)
    for x0, y0, x1, y1, z in ((-2.6, .25, -.9, 1.35, .66), (.4, 1.25, 2.1, .20, .70), (1.9, .55, 3.5, 1.32, .60), (-1.2, .75, .7, .95, .74)):       # planks nailed across
        P(M.beam, [x0, y0, z], [x1, y1, z + .03], .24, .045, PLANK, up=(0, 0, 1), tint=(1.35, 1.28, 1.2), wob=.008, seg=.5)
    for x in (-3.3, -2.2, -1.1, .15, 1.45, 2.7):                                              # sharpened stakes towards the enemy
        b, t = V(x, -.15, -.25), V(x + rng.uniform(-.2, .2), 1.28 + rng.uniform(-.1, .15), 1.18)

        def stake(b=b, t=t):
            log(M, b, t, .062, 8, BARK, tint=(1.05, 1.0, .95), seg=.5)
            e = t + unit(t - b) * .26
            n = 8
            a = np.arange(n + 1) / n * TAU
            f = unit(t - b)
            p = unit(np.cross(f, (0, 1, .01)))
            q = np.cross(p, f)
            R = t + (np.cos(a)[:, None] * p + np.sin(a)[:, None] * q) * .062
            Q = np.vstack([R, np.tile(e, (n + 1, 1))])
            M.add(Q, [[i, i + 1, n + 1 + i] for i in range(n)], np.stack([np.r_[a, a] / 9, np.r_[a * 0, a * 0 + .25]], 1), WOOD, tint=PALE)
        P(stake)
    barrel = [decimate(p, max(40, 520 * len(p['tri']) / 10820), MISC, (0, 0, .5)) for p in read_gltf(STORE + 'wine_barrel_01/1k/wine_barrel_01_1k.gltf')]

    def cask(x, y, z, yaw, roll, s):
        M.push(x, y, z, yaw, 0, roll, s=s)
        for b in barrel:
            M.mesh(b, tint=(.80, .77, .74))
        M.pop()
    P(cask, -2.45, .42, -.15, .3, 1.45, .95)
    P(crate, M, 1.55, .02, -.05, .72, .3)

    def wheel_():
        M.push(-.35, .02, .80, .1, -.22)
        wheel(M, .52)
        M.pop()
    P(wheel_)
    P(lambda: tube(M, np.stack([np.linspace(-.9, 1.4, 14), 1.45 - .12 * np.sin(np.linspace(0, 3.1, 14)) + .02 * np.sin(np.linspace(0, 20, 14)), np.full(14, .36)], 1), .018, 6, THATCH, (1.7, 1.4, 1.0)))
    return M


def pile():
    """The wood Milo stacks for the great fire: two stakes at each end, five layers. Piece number = order in which it is laid."""
    S = Mesh(83)
    for x in (-.98, .98):
        for z in (-.62, .62):
            S.beam([x, -.4, z], [x + np.sign(x) * .05, 1.28, z], .075, .075, WOOD, tint=OLD, wob=.012, seg=.4, taper=.8)
    for z in (-.3, .3):
        S.beam([-1.05, .05, z], [1.05, .05, z], .12, .10, WOOD, tint=OLD, seg=.5)
    M = Mesh(84)
    rng, k = np.random.default_rng(6), 0
    y = .10
    for row in range(6):
        r = .098
        n = 8 - (row % 2)
        for i in range(n):
            k += 1
            x = (i - (n - 1) / 2) * r * 2.06 + rng.uniform(-.006, .006)
            rr = r * rng.uniform(.86, 1.02)
            a, b = V(x, y + r, -.60 + rng.uniform(-.06, .06)), V(x + rng.uniform(-.02, .02), y + r + rng.uniform(-.01, .01), .60 + rng.uniform(-.06, .06))
            if rng.random() < .3:
                piece(M, k, M.beam, a, b, rr * 1.8, rr * 1.7, WOOD, tint=FRESH, wob=.008, seg=.6, cham=.3)
            else:
                piece(M, k, log, M, a, b, rr, 9, BARK if rng.random() < .6 else FIRBARK, tint=(1.1, 1.05, 1), seg=.6, wob=.05)
        y += r * 1.76
    return S, M, k


# ------------------------------------------------------------------ carts, hay, boat, small things

def cart(v, bare=False):
    """Body 1.5 × 2.7 on two wheels, shafts to +z. Wheels are pieces 1 and 2 (axle at y .6, z −.2). bare: without its load (world_things2.py brings another)."""
    M = Mesh(90 + v)
    rng = M.rng
    T = np.array([1.05, .98, .90])
    y = .78
    for s in (-1, 1):
        M.beam([s * .52, y - .07, -1.35], [s * .47, y - .10, 1.30], .11, .13, WOOD, tint=T * .9, wob=.01, seg=.6)
        a = V(s * .47, y - .10, 1.25)
        M.beam(a, [s * .42, .62, 3.30], .085, .085, WOOD, tint=T, wob=.02, seg=.4, taper=.75)
        iron(M, [V(s * .47, y - .035, 1.28), V(s * .455, y - .055, 1.62)], .05, .012)
    for z in (-1.15, -.2, .75, 1.22):
        M.beam([-.72, y - .02, z], [.72, y - .02, z], .10, .07, WOOD, tint=T * .85, seg=.7)
    for i in range(7):
        x = -.63 + i * .21
        M.beam([x, y + .03, -1.36 + rng.uniform(-.02, .02)], [x, y + .03, 1.33 + rng.uniform(-.02, .02)], .20, .035, PLANK, tint=np.array([1.25, 1.18, 1.1]) * rng.uniform(.85, 1.1), wob=.005, seg=.9)
    M.beam([-.95, .60, -.2], [.95, .60, -.2], .12, .12, WOOD, tint=T * .8, seg=.6)
    for s in (-1, 1):
        M.beam([s * .48, .62, -.2], [s * .50, y - .10, -.2], .12, .30, WOOD, tint=T * .8, seg=3)
    sides = v != 1
    for s in (-1, 1):                                                                        # sides: ladder rails for hay, boards for the covered one
        if sides:
            M.beam([s * .76, y + .12, -1.38], [s * .90, y + .50, 1.36 - 2.74], .06, .06, WOOD, tint=T, seg=2)
            for z in np.linspace(-1.30, 1.25, 7):
                M.beam([s * .74, y - .05, z], [s * .90, y + .52, z], .05, .05, WOOD, tint=T, seg=2, wob=.004)
            M.beam([s * .905, y + .52, -1.42], [s * .905, y + .52, 1.38], .065, .065, WOOD, tint=T, seg=.6, wob=.012)
            M.beam([s * .815, y + .24, -1.38], [s * .815, y + .24, 1.33], .05, .05, WOOD, tint=T, seg=.6, wob=.012)
        else:
            for yy in (.14, .36):
                M.beam([s * .76, y + yy, -1.36], [s * .76, y + yy, 1.33], .205, .035, PLANK, up=(1, 0, 0), tint=(1.2, 1.12, 1.05), seg=.9, wob=.005)
            for z in (-1.2, 0, 1.18):
                M.beam([s * .79, y - .08, z], [s * .79, y + .50, z], .06, .045, WOOD, tint=T, seg=2)
    if not sides:
        for z, h in ((1.33, .48), (-1.36, .48)):
            for yy in (.14, .36):
                M.beam([-.74, y + yy, z], [.74, y + yy, z], .205, .035, PLANK, up=(0, 0, 1), tint=(1.2, 1.12, 1.05), seg=.9, wob=.005)
        for z in (-1.22, -.41, .41, 1.20):                                                    # hoops
            a = np.linspace(0, np.pi, 13)
            tube(M, np.stack([np.cos(a) * .77, y + .42 + np.sin(a) * .86, np.full(13, z)], 1), .018, 6, WOOD, T)

        def cover(u, v2):
            a = np.pi * (1.06 * u - .03)
            z = (v2 - .5) * 2.78
            hoop = np.abs(((z + 1.22) / .81 + .5) % 1 - .5)
            sag = 1 - .055 * np.sin(np.clip(1 - 2 * hoop, 0, 1) * np.pi / 2) * -1 * -1
            r = .80 * sag + .012 * noise(np.stack([u * 9, z * 2, 0 * u], 1), 1, 3)
            P = np.stack([np.cos(a) * r, y + .42 + np.sin(a) * r * 1.09, z], 1)
            hem = np.clip((np.abs(u - .5) - .46) / .04, 0, 1)
            P[:, 0] += np.sign(P[:, 0]) * hem * .03 * np.sin(z * 9)
            P[:, 1] -= hem * .05 * (1 + np.sin(z * 7 + 1))
            return P
        for flip in (False, True):
            M.grid(cover, 16, 20, SCAN, lambda u, v2: (.505 + u * .49, .505 + v2 * .49), flip=flip, tint=(1.0, .98, .95) if flip else (.55, .52, .48))
        for x, z, s in ((-.35, .75, .20), (.05, .60, .23), (.38, .78, .19)):                      # sacks behind the open front
            lump(M, [x, y + .05 + s, z], s, SCAN, (.9, .85, .8), seed=int(z * 50), n=7, sq=(1, 1.05, .8), tex=3, rough=.12)
            q = M.parts[-1]
            q['uv'] = .52 + np.clip(q['uv'], 0, 1) * .4
        bk = [decimate(p, 700, SCAN, quarter(1)) for p in read_gltf(STORE + 'wicker_basket_02/1k/wicker_basket_02_1k.gltf')[:1]]
        M.push(-.42, y + .05, 1.02, .4, s=1.3)
        for b in bk:
            M.mesh(b)
        M.pop()
    if sides and not bare:
        r2 = np.random.default_rng(3 + v)
        top = .95 if v == 0 else .55

        def load(u, w):
            a, b = u * TAU, w * np.pi / 2
            sq = lambda t, e: np.sign(t) * np.abs(t) ** e
            P = np.stack([sq(np.sin(a), .6) * np.cos(b) ** .5 * .90, y + .06 + np.sin(b) * top, sq(np.cos(a), .6) * np.cos(b) ** .5 * 1.42], 1)
            P[:, 0] *= 1 + .16 * np.sin(np.minimum(b * 2, np.pi))
            n = unit(P - V(0, y, 0))
            return P + n * (noise(P, 2.2, 5) * .07 + noise(P, 6, 6) * .025)[:, None]
        hay(M, load, 24, 8, 900 if v == 0 else 700, r2)
        if v == 0:                                                                            # rope over the load, fork
            for z in (-.6, .55):
                a = np.linspace(-.1, np.pi + .1, 13)
                tube(M, np.stack([np.cos(a) * 1.02, y + .30 + np.sin(a) * (top - .16), np.full(13, z)], 1), .014, 5, THATCH, (1.4, 1.1, .8))
    for i, s in enumerate((-1, 1)):
        def w_(s=s):
            M.push(s * .98, 0, -.2, yaw=np.pi / 2 * s)
            wheel(M, .60)
            a = np.arange(24) / 24 * TAU
            tube(M, np.stack([np.sin(a) * .632, .60 + np.cos(a) * .632, 0 * a], 1), .017, 5, closed=True)     # iron tyre
            lathe_ring(M, 0, .60, 0, .01, .01) if False else None
            M.pop()
        if v == 2 and s > 0:                                                                  # this one came off
            M.push(1.95, .06, .60, 0, -np.pi / 2 + .05)
            M.push(0, -.60, 0)
            piece(M, 3, w_wheel, M)
            M.pop()
            M.pop()
        else:
            piece(M, i + 1, w_)
    return M


def w_wheel(M):
    wheel(M, .60)
    a = np.arange(24) / 24 * TAU
    tube(M, np.stack([np.sin(a) * .632, .60 + np.cos(a) * .632, 0 * a], 1), .017, 5, closed=True)


def haystack(v):
    M = Mesh(95 + v)
    rng = np.random.default_rng(9 + v)
    if v == 0:
        r, h = 1.72, 2.45
        prof = np.array([[0, 1.0], [.12, 1.05], [.30, 1.03], [.48, .92], [.65, .72], [.80, .48], [.92, .24], [1, .02]])
    else:
        r, h = 1.30, 1.42
        prof = np.array([[0, 1.15], [.15, 1.12], [.35, 1.0], [.55, .82], [.75, .56], [.90, .30], [1, .02]])

    def fn(u, w):
        a = u * TAU
        t = w
        q = np.interp(t, prof[:, 0], prof[:, 1]) * r
        P = np.stack([np.sin(a) * q, -.12 + (h + .12) * t, np.cos(a) * q], 1)
        n = np.stack([np.sin(a), .4 + 0 * a, np.cos(a)], 1)
        return P + n * (noise(P, 1.4, 5 + v) * .11 + noise(P, 4.5, 6) * .035)[:, None] * np.clip(q / r * 2, 0, 1)[:, None]
    hay(M, fn, 40, 16, 1500 if v == 0 else 1000, rng, flip=False, ln=(.10, .34))
    q = M.parts[0]
    q['c'] *= np.interp(q['p'][:, 1], [-.1, .35, 1.2], [.50, .85, 1.0])[:, None]
    for k in range(300 if v == 0 else 260):                                                  # what has slid down around the foot
        a, d = rng.uniform(0, TAU), r * rng.uniform(.95, 1.5)
        straws(M, [V(np.sin(a) * d, .015, np.cos(a) * d)], [V(0, .25, 0) + V(np.sin(a), 0, np.cos(a))], rng, ln=(.12, .3), droop=.8, spread=.5)
    if v == 0:
        M.beam([0, h - .5, 0], [.03, h + .16, .02], .06, .06, WOOD, tint=OLD, seg=.4)
    else:                                                                                    # a hay fork in it
        M.push(.55, .55, .62, .6, -.35)
        M.beam([0, -.2, 0], [0, 1.45, 0], .04, .04, WOOD, tint=FRESH, seg=.4, cham=.35)
        for s in (-1, 0, 1):
            t = np.linspace(0, 1, 6)
            tube(M, np.stack([s * .11 * np.sin(np.minimum(t * 2, 1) * 1.57), 1.42 + t * .36, .06 * np.sin(t * 3.1)], 1), .011 * (1 - .5 * t), 5)
        M.pop()
    return M


def boat(v):
    M = Mesh(98)
    L, n = 4.4, 16
    T = np.array([.95, .92, .88])

    def ring(t, w):
        """Point of the hull: t along the keel, w from keel (0) to gunwale (1)."""
        z = (t - .5) * L
        k = np.sin(np.clip(t, .0, 1) * np.pi)
        hw = .04 + .78 * k ** .62
        up = .34 * np.abs(t - .5) ** 2.2 * 4.6
        x = hw * np.sin(w * 1.45) ** .85
        y = .05 + up * (.45 + .55 * w) + .60 * (1 - np.cos(w * 1.45)) / (1 - np.cos(1.45))
        return np.stack([x, y, z + (t - .5) * .5 * w], -1)
    st = 5
    for s in (-1, 1):
        for k in range(st):                                                                  # clinker planks, each laps over the one below
            a, b = k / st, (k + 1.12) / st
            for inside in (False, True):
                o = .0 if inside else .022

                def plank(u, w, a=a, b=b, s=s, o=o, inside=inside):
                    q = ring(u, np.clip(a + (b - a) * w, 0, 1))
                    q[:, 0] += o * (1.15 - w) + (.0 if inside else .010)
                    q[:, 0] *= s
                    return q
                M.grid(plank, n, 2, PLANK, lambda u, w, k=k: (w * .22 + k * .27, u * L / 1.05), flip=(s > 0) == inside, tint=T * (1.0 if not inside else .72) * M.rng.uniform(.86, 1.1))
        rail = np.array([ring(np.array([t]), np.array([1.]))[0] * V(s, 1, 1) for t in np.linspace(.01, .99, 15)])
        for a, b in zip(rail, rail[1:]):
            M.beam(a, b, .07, .055, WOOD, tint=OLD, seg=3, caps=False, wob=.002)
        for t in np.linspace(.14, .86, 9):                                                    # ribs
            P = np.array([ring(np.array([t]), np.array([w]))[0] * V(s, 1, 1) for w in np.linspace(0, 1, 6)]) * V(.975, 1, 1) + V(0, .015, 0)
            for a, b in zip(P, P[1:]):
                M.beam(a, b, .05, .04, WOOD, tint=OLD, seg=3, caps=False, wob=.002)
    for z0, z1 in ((-L / 2 - .02, -L / 2 - .30), (L / 2 + .02, L / 2 + .30)):                      # stems
        M.beam([0, .24, z0 * .97], [0, 1.18, z1 * .99], .09, .12, WOOD, tint=OLD, seg=.3)
    M.beam([0, .05, -L / 2 * .93], [0, .05, L / 2 * .93], .09, .10, WOOD, tint=OLD, seg=.6)
    for t in (.28, .53, .76):                                                                # thwarts
        w = ring(np.array([t]), np.array([.72]))[0]
        M.beam([-w[0], w[1], w[2]], [w[0], w[1], w[2]], .26, .04, PLANK, tint=(1.3, 1.22, 1.15), seg=.6)
    M.grid(lambda u, w: np.stack([(w - .5) * .62 * np.sin(np.pi * (.08 + .84 * u)) ** .6, .145 + .03 * np.abs(u - .5) ** 2 * 4, (u - .5) * L * .72], 1), 8, 2, PLASTER, tint=(.05, .055, .06), flip=True)      # rain water
    if v == 0:
        M.beam([-.9, .72, -.6], [.35, .60, 1.9], .045, .045, WOOD, tint=FRESH, seg=.5)
    # net and rope
    for k in range(3):
        a = np.linspace(0, TAU, 22)
        tube(M, np.stack([.05 + np.sin(a) * (.16 + k * .012), .27 + k * .028 + .006 * np.sin(a * 3), -1.25 + np.cos(a) * (.15 + k * .01)], 1), .014, 5, THATCH, (1.35, 1.15, .9))
    return M


def lorestone(v):
    M = Mesh(110 + v)
    boulderish(M, 1.14, 2.04, .36, 20 + v * 9, arch=.60, flat=1.0, n=(16, 26, 5), disp=.040, y0=-.4, edge=4.5, tex=1.35, tint=(1.06, 1.05, 1.02), lean=0)
    q = M.parts[-1]
    low = np.clip(1 - q['p'][:, 1] / .55, 0, 1)[:, None]                                       # damp and moss at the foot
    q['c'] = q['c'] * (1 - low * np.array([.52, .34, .60]))
    R = {p['node'][-6:]: p for p in read_gltf(NATURE5 + 'rock_moss_set_02/1k/rock_moss_set_02_1k.gltf')}
    rng = np.random.default_rng(7 + v)
    for k, (x, z, s) in enumerate(((-.62, .16, .20), (.58, .22, .16), (.30, -.30, .22), (-.40, .34, .12), (.76, -.10, .12))):
        d = decimate(R[('rock08', 'rock09', 'rock12', 'rock10')[(k + v) % 4]], 160, ROCKS)
        d['pos'] = (d['pos'] - d['pos'].mean(0)) / np.abs(d['pos']).max()
        M.push(x, s * .35, z, rng.uniform(0, 6), s=s)
        M.mesh(d, tint=(.85, .85, .8))
        M.pop()
    return M


def signpost3():
    """Weather-beaten post with three boards (variant 1) at the heights of the game; boards with carved letters."""
    return signpost()


def pot():
    """Grete's good pot: iron belly, three feet, lid askew, on a ring of stones with a spoon in it."""
    M = Mesh(120)
    lathe(M, [(0, .06), (.12, .065), (.19, .10), (.225, .17), (.222, .24), (.195, .295), (.18, .31), (.198, .325), (.20, .335), (.182, .336), (.175, .31), (.19, .24), (.17, .14), (0, .11)], 26, METAL, tex=.5, tint=(.30, .29, .29))
    for k in range(3):
        a = k / 3 * TAU + .5
        M.beam([np.sin(a) * .15, .10, np.cos(a) * .15], [np.sin(a) * .185, 0, np.cos(a) * .185], .03, .03, METAL, tint=IRON, seg=3)
    a = np.linspace(-.25, np.pi + .25, 15)
    tube(M, np.stack([np.cos(a) * .215, .30 + np.sin(a) * .20, np.sin(a) * .05], 1), .008, 6)
    for s in (-1, 1):
        b = np.arange(10) / 10 * TAU
        tube(M, np.stack([0 * b + s * .212, .285 + np.sin(b) * .025, np.cos(b) * .025], 1), .008, 5, closed=True)
    M.push(.02, .335, -.015, 0, .10, .08)
    lathe(M, [(.19, 0), (.18, .012), (.10, .035), (.02, .042), (.016, .06), (.026, .072), (0, .082)], 22, METAL, tex=.5, tint=(.34, .33, .33))
    M.pop()
    return M


# ------------------------------------------------------------------ projectiles (point along +z, middle at the origin)

def fletch(M, z0, l, h, n=3, tint=(1.5, 1.4, 1.25)):
    for k in range(n):
        a = k / n * TAU + .2
        d = V(np.cos(a), np.sin(a), 0)
        s = V(-np.sin(a), np.cos(a), 0)
        m = 5
        t = np.linspace(0, 1, m)
        hh = h * np.interp(t, [0, .12, .6, 1], [.55, 1, .75, .05])
        lo = np.stack([d * .005 + V(0, 0, z0 + l * q) for q in t])
        hi = np.stack([d * (.006 + w) + V(0, 0, z0 + l * q - w * .6) for q, w in zip(t, hh)])
        P = np.vstack([lo, hi])
        T = np.array([x for i in range(m - 1) for x in ([i, i + 1, m + i + 1], [i, m + i + 1, m + i])])
        uv = np.stack([np.r_[t, t] * .15, np.r_[t * 0, hh / h * .05]], 1)
        for f in (1, -1):
            M.add(P, T[:, ::f], uv, PLASTER, N=np.tile(s * f, (2 * m, 1)), col=np.vstack([np.ones((m, 3)) * .5, np.ones((m, 3))]) * np.array(tint))


def head(M, z, l, w, tint=(.75, .75, .78), t=.35):
    """Leaf-shaped point with a ridge."""
    P = V(*[0, 0, 0]) + np.array([[0, 0, l], [w, 0, l * .32], [0, w * t, l * .30], [-w, 0, l * .32], [0, -w * t, l * .30], [0, 0, 0]]) + V(0, 0, z)
    T = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1], [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4]]
    p = P[np.array(T).ravel()]
    n = np.repeat(unit(np.cross(p[1::3] - p[0::3], p[2::3] - p[0::3])), 3, 0)
    M.add(p, np.arange(24).reshape(-1, 3), p[:, [0, 2]] * 4, METAL, tint=tint, N=n)


def arrow():
    M = Mesh(130)
    tube(M, [V(0, 0, -.40), V(0, 0, 0), V(0, 0, .36)], .0048, 7, WOOD, (1.7, 1.45, 1.15), tex=.4)
    tube(M, [V(0, 0, .335), V(0, 0, .375)], [.0062, .0055], 7, THATCH, (1.0, .8, .6), tex=.2)
    head(M, .365, .062, .0125)
    fletch(M, -.385, .115, .020, 3, (1.55, 1.50, 1.42))
    fletch(M, -.385, .115, .0201, 1, (.55, .22, .14))
    tube(M, [V(0, 0, -.405), V(0, 0, -.39)], [.0062, .0056], 7, PLASTER, (.5, .45, .4), tex=.2)
    return M


def spear():
    M = Mesh(131)
    t = np.linspace(-.70, .60, 9)
    tube(M, np.stack([.007 * np.sin(t * 6), .006 * np.sin(t * 5 + 1), t], 1), np.linspace(.0125, .0155, 9), 8, BARK, (1.25, 1.15, 1.05), tex=.5)
    for k in range(6):                                                                       # sinew
        z = .56 + k * .012
        a = np.arange(10) / 10 * TAU
        tube(M, np.stack([np.sin(a) * .018, np.cos(a) * .018, 0 * a + z + .004 * np.sin(a)], 1), .0045, 5, THATCH, (1.5, 1.25, .95), closed=True)
    head(M, .585, .20, .036, (.60, .57, .52), .30)
    for k in range(3):                                                                       # tuft of grey feathers
        fletch(M, .40 + k * .015, -.13, .034, 3, (.62, .60, .58))
    return M


def axe():
    """Hilka's thrown axe: grip along y, edge to +z, as the game's."""
    M = Mesh(132)
    M.beam([0, -.40, 0], [0, .40, .0], .030, .042, WOOD, tint=(1.05, .82, .62), seg=.2, cham=.35, tex=.5, wob=.004)
    for y in (-.36, -.18, .02):
        lathe_ring_y(M, 0, y, 0, .021, .006, 10, 5, tint=BRASS)
    for s in (1, -1):                                                                        # blade
        n = 9
        a = np.linspace(-.78, .72, n)
        inner = np.stack([np.full(n, s * .022), .27 + np.linspace(-.055, .06, n), np.full(n, .02)], 1)
        mid = np.stack([np.full(n, s * .013), .27 + np.linspace(-.085, .10, n), np.full(n, .13)], 1)
        edge = np.stack([np.full(n, s * .0012), .27 + np.sin(a) * .215, .06 + np.cos(a) * .215], 1)
        P = np.vstack([inner, mid, edge])
        T = np.array([x for r in range(2) for i in range(n - 1) for x in ([r * n + i, r * n + i + 1, (r + 1) * n + i + 1], [r * n + i, (r + 1) * n + i + 1, (r + 1) * n + i])])
        M.add(P, T[:, ::-s], P[:, [1, 2]] * 2.2, METAL, col=np.vstack([np.full((n, 3), .6), np.full((n, 3), .85), np.full((n, 3), 1.5)]) * np.array([1, 1, 1.03]))
    M.beam([0, .27, -.085], [0, .27, .05], .05, .10, METAL, tint=(.7, .7, .72), seg=2)
    return M


def pebble():
    M = Mesh(133)
    lump(M, [0, 0, 0], .30, LICHEN, (1, 1, 1), seed=5, n=9, rough=.22, sq=(1, .75, .9), tex=.8)
    return M


def thorn():
    """A shoot of briar that breaks out of the ground, 1 m along z."""
    M = Mesh(134)
    t = np.linspace(-.5, .5, 13)
    c = lambda t: np.stack([.085 * np.sin(t * 5.2) + .10 * (t + .5) ** 2, .06 * np.sin(t * 6.1 + 1), t], -1)
    r = lambda t: .021 * (1 - .78 * (t + .5))
    tube(M, c(t), r(t), 8, BARK, (1.0, .92, .72), tex=.5)
    rng = np.random.default_rng(3)
    for k in range(16):
        u = -.42 + k * .056
        a, p = k * 2.4 + rng.uniform(-.3, .3), c(np.array(u))
        o = V(np.cos(a), np.sin(a), .25)
        tube(M, np.array([p + o * r(u) * .6, p + o * (r(u) + .022), p + o * (r(u) + .042) + V(0, 0, -.014)]), [.0085, .0045, .0006], 5, WOOD, (1.35, .95, .70), tex=.3)
    for k in range(3):
        u = -.1 + k * .2
        p = c(np.array(u))
        a = k * 2.1
        s = np.linspace(0, 1, 6)
        tube(M, p + np.stack([np.cos(a) * s * .16 + .03 * np.sin(s * 5), np.sin(a) * s * .16, s * .17], 1), .0085 * (1 - .85 * s), 5, BARK, (1.0, .95, .70), tex=.4)
    return M


# ------------------------------------------------------------------ the great fire

BLAZE = dict(n=40, over=12, cols=8, w=256, h=384, height=7.2)


def blaze_sim(quick=False):
    """A stack of logs as wide as a cart in full fire: 3D flow in a box 7.2 m high (solver of build_fx.py), 40 pictures that loop."""
    import time
    import build_fx as fx
    F, smooth = fx.F, fx.smooth
    ny, nw = (96, 64) if quick else (208, 144)
    H, dt, every, n, over = BLAZE['height'], 1 / 60, 3, BLAZE['n'], BLAZE['over']
    h = H / ny
    S = fx.Fluid(ny, nw, nw, h, 11)
    fuel, heat = np.zeros(S.n, F), np.zeros(S.n, F)
    Y, Z, X = [(g + .5) * h for g in S.grid]
    X, Z = X - nw * h / 2, Z - nw * h / 2
    rng = np.random.default_rng(5)
    spots = [(a, r, rng.uniform(0, 6.28), rng.uniform(2.2, 5.5), rng.uniform(.22, .36)) for r, k in ((.12, 2), (.62, 6), (1.12, 9)) for a in (np.arange(k) / k * TAU + rng.uniform(0, 1))]
    top, low = 1 - smooth(H * .84, H * .985, Y), smooth(0, .22, Y)
    warm, total = 130, 130 + (n + over) * every
    pics, t0 = [], time.time()
    for step in range(total):
        t, src = step * dt, 0
        for i, (a, r, ph, w, rad) in enumerate(spots):
            k = np.clip(.50 + .65 * np.sin(t * w + ph) * np.sin(t * w * .41 + ph * 2), .05, 1) * (1.05 - .38 * r)
            q = rad * (.75 + .5 * k)
            y0 = .45 + .75 * max(0, 1 - r / 1.2)                                                # the stack is higher in the middle
            src = src + k * np.exp(-(((X - r * np.cos(a + .15 * np.sin(t + i))) ** 2 + (Z - r * np.sin(a)) ** 2) / q ** 2) - ((Y - y0) / .26) ** 2)
        src = np.clip(src * 1.6, 0, 1)
        S.trace(dt)
        S.v = [S.read(a) for a in S.v]
        fuel, heat = S.sharp(fuel, S.read(fuel), .35), S.sharp(heat, S.read(heat), .15)
        fuel, heat = np.maximum(fuel, src), np.maximum(heat, src)
        burn = np.minimum(fuel, dt * (1.05 + 1.7 * (1 - fuel)))
        fuel = fuel - burn
        heat = np.clip(heat + burn * 1.1, 0, 1)
        cool = np.where(fuel > .02, .35, 3.0)
        heat = np.maximum(0, heat - dt * cool * (.25 + heat * heat)) * top
        fuel = fuel * top
        S.v[0] += dt * 8.5 * heat
        g, g2 = S.gust(ny / 8, .32), S.gust(ny / 22, .22)
        for i in range(3):
            S.v[i] += (g[i] + g2[i]) * smooth(.02, .3, heat)
        S.curl_force(6.0, dt)
        for i in range(3):
            S.v[i] *= (.4 + .6 * top) * low * (1 - .15 * dt)
        S.project((burn / dt) * 1.0)
        if step >= warm and (step - warm) % every == every - 1:
            e = smooth(0, .20, fuel) * (1 - .55 * smooth(.45, .95, fuel)) * smooth(.05, .5, Y)
            temp = .14 + .66 * smooth(0, .6, fuel) * heat
            tau = np.cumsum(e, 1) * h * 1.9
            img = (fx.fire_color(temp) * (e * np.exp(-tau))[..., None]).sum(1) * h * 6 * 3.2
            w = e * np.exp(-tau)
            m = w.sum(1) + 1e-5
            mv = np.stack([(w * S.v[2]).sum(1) / m, (w * S.v[0]).sum(1) / m], -1)
            pics.append((img[::-1].copy(), mv[::-1].copy(), (m[::-1] * h).copy()))
        if step % 20 == 0:
            print('blaze', step, total, round(time.time() - t0), 's  v', round(float(np.abs(S.v[0]).max()), 2), 'heat', round(float(heat.mean()), 4), flush=True)
    np.savez_compressed(wc.WORK + 'blaze.npz', img=np.array([p[0] for p in pics], np.float16), mv=np.array([p[1] for p in pics], np.float16), m=np.array([p[2] for p in pics], np.float16), h=h, fps=60 / every)


def blaze_pack():
    import build_fx as fx
    d, n, over = np.load(wc.WORK + 'blaze.npz'), BLAZE['n'], BLAZE['over']
    h, fps, F = float(d['h']), float(d['fps']), fx.F
    img, m = fx.loop(d['img'].astype(F), n, over), fx.loop(d['m'].astype(F), n, over)
    mv = fx.loop(d['mv'].astype(F) * d['m'].astype(F)[..., None], n, over) / (m[..., None] + 1e-6)
    ny, nx = img.shape[1:3]
    s = np.linspace(0, 1, nx)
    edge, up = fx.smooth(0, .07, s) * fx.smooth(0, .07, 1 - s), fx.smooth(0, .06, np.linspace(0, 1, ny))[:, None]
    peak = float(np.quantile(img.max(-1)[img.max(-1) > .05], .995))
    img = img * (edge * up)[..., None]
    print('peak', peak)
    tiles = [np.sqrt(np.clip(fx.resize(f, BLAZE['w'], BLAZE['h']), 0, peak) / peak) for f in img]
    Image.fromarray((fx.grid(tiles, BLAZE['cols']) * 255 + .5).astype('u1')).save(TARGET + 'blaze.webp', quality=84, method=6)
    vec = []
    for v, w in zip(mv, m):
        w = w + 1e-6
        num = [fx.resize(v * w[..., None], 32, 48), fx.resize(w[..., None], 32, 48)]
        for _ in range(3):
            num = [sum(np.roll(np.roll(a, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1)) / 9 + a * .6 for a in num]
        q = num[0] / np.maximum(num[1], 1e-7)
        vec.append(np.stack([q[..., 0] / (nx * h) / fps, q[..., 1] / (ny * h) / fps, q[..., 0] * 0], -1))
    print('largest step', np.abs(np.array(vec)).max((0, 1, 2)))
    Image.fromarray((np.clip(fx.grid(vec, BLAZE['cols']) / .5 + .5, 0, 1) * 255 + .5).astype('u1')).save(TARGET + 'blaze_v.png', optimize=True)
    beat = np.array([(t * t).sum() for t in tiles])
    print('beat', [round(float(x), 2) for x in beat / beat.mean()], os.path.getsize(TARGET + 'blaze.webp'))


# ------------------------------------------------------------------

def build(only=()):
    out, info = {}, {}

    def put(name, M, ao=1.0, floor=True, strength=.9, spp=24):
        for q in M.parts:                                                                    # poles of turned shapes have no direction of their own
            bad = np.linalg.norm(q['n'], axis=1) < .5
            if bad.any():
                q['n'][bad] = unit(q['p'][bad] - q['p'].mean(0) + 1e-5)
        if only and not any(name.startswith(o) for o in only):
            return
        m = M.done()
        m = bake_ao(m, ao, floor, strength, spp) if ao else m
        if name.startswith('haystack'):                                                      # two of three stalks are only drawn close by
            far = (m['l'][m['t'][:, 0]] != PLASTER) | (np.arange(len(m['t'])) // 6 % 3 == 0)
            out[name + '_fine'] = dict(solid={**m, 't': m['t'][~far]})
            m = {**m, 't': m['t'][far]}
        out[name] = dict(solid=m)
    want = lambda *n: not only or any(a.startswith(o) or o.startswith(a) for a in n for o in only)
    if want('gate'):
        put('gate', gate(), 1.4)
        put('gate_leaf', leaf(), .5, False)
    if want('lever'):
        put('lever_base', lever_base(), .5)
        put('lever_arm', lever_arm(), .2, False, .5)
    if want('chest'):
        for b in (0, 1):
            put(f'chest{b}_base', chest('base', b), .5)
            put(f'chest{b}_lid', chest('lid', b), .3, False, .6)
    if want('brazier'):
        for k in range(3):
            M, top = brazier(k)
            put(f'brazier{k}', M, .6)
            put(f'brazier{k}_burn', brazier_fire(k, top), .25, False, .8)
    if want('fest'):
        A, B = festfeuer()
        put('fest', A, .6)
        put('fest_burn', B, .4, True, .85)
    if want('beacon'):
        put('beacon_burn', beacon_burn(), .6, False, .85)
    if want('barricade'):
        put('barricade', barricade(), .9)
    if want('pile'):
        S, M, n = pile()
        put('pile_rack', S, .5)
        put('pile', M, .35)
        info['pile'] = n
    for v in range(3):
        if want(f'cart{v}'):
            put(f'cart{v}', cart(v), .9)
    for v in range(2):
        if want(f'haystack{v}'):
            put(f'haystack{v}', haystack(v), .8)
        if want(f'lorestone{v}'):
            put(f'lorestone{v}', lorestone(v), .8)
    if want('boat1'):
        put('boat1', boat(1), .7)
    if want('pot'):
        put('pot', pot(), .3)
    for n, f in (('arrow', arrow), ('spear', spear), ('axe', axe), ('pebble', pebble), ('thorn', thorn)):
        if want(n):
            put(n, f(), 0)
    return out, info


if __name__ == '__main__':
    os.makedirs(wc.WORK, exist_ok=True)
    os.makedirs(TARGET, exist_ok=True)
    words = sys.argv[1:]
    STEPS = ('textures', 'models', 'blaze', 'blaze_pack', 'quick')
    steps = [w for w in words if w in STEPS] or list(STEPS[:3])
    only = [w for w in words if w not in STEPS]
    if 'textures' in steps:
        textures()
    if 'blaze' in steps:
        blaze_sim('quick' in steps)
    if 'blaze' in steps or 'blaze_pack' in steps:
        blaze_pack()
    if 'models' in steps:
        m, info = build(only)
        st = write_glb(TARGET + 'objects.glb', m, dict(info=info))
        for k, v in st.items():
            print(k, v['solid'])
        print('triangles', sum(v['solid'][0] for v in st.values()), 'bytes', os.path.getsize(TARGET + 'objects.glb'))
