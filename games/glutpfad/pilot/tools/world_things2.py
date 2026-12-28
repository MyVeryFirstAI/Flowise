# Things of chapter 2 "Der Flüsterwald" made by hands: models (assets/world/things2.glb). Pictures: the layers s0…s17 that are there already.
#   python -I world_things2.py [name …]        CC0_DIR  see world_common.py      OBJECTS_OUT  other target folder (tests)
#   Built parts are kept in WORLD_WORK/t2_*.pkl; the names given (beginnings of names) are built anew, 'all' builds everything.
# The fifth value of a corner ("wind" elsewhere) means here: light from within, 0…1 (resin, glowing fungi). Parts called *_fine are only
# drawn close by. The roots that close the gate are grown by worldThings2.js, here stands what holds them.
import os, pickle, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import world_common as wc
import world_objects as wo
from world_objects import *

CUT = 10                                                                    # old masonry (world_village.py)
SOOT, COAL = (.20, .185, .175), (.075, .070, .068)
EARTH, TURF, ASHY = (.80, .62, .46), (.72, .86, .50), (.62, .60, .58)
WETWOOD, GREYWOOD = (.66, .60, .54), (.88, .86, .82)
AMBER = (1.95, .80, .10)
TEAL = (.30, 1.55, 1.15)


# ------------------------------------------------------------------ shapes that grew

def smoothed(pts, r, seg):
    """Catmull-Rom through the points, about `seg` long pieces; radius goes along."""
    P, r = np.asarray(pts, float), np.broadcast_to(np.asarray(r, float), (len(pts),))
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out, rad = [], []
    for i in range(len(P) - 1):
        a, b, c, d = Q[i:i + 4]
        k = max(1, int(round(np.linalg.norm(c - b) / seg)))
        for t in np.arange(k) / k:
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
            rad.append(r[i] + (r[i + 1] - r[i]) * t)
    return np.array(out + [P[-1]]), np.array(rad + [r[-1]])


def frames(P):
    """Directions along a path and two across it that do not twist."""
    D = unit(np.gradient(P, axis=0))
    x = np.cross(D[0], (0, 1, 0)) if abs(D[0, 1]) < .9 else np.cross(D[0], (1, 0, 0))
    X = [unit(x)]
    for d in D[1:]:
        X.append(unit(X[-1] - d * (X[-1] @ d)))
    X = np.array(X)
    return D, X, np.cross(D, X)


def limb(M, pts, r, n=8, layer=BARK, tint=(1, 1, 1), tex=.8, rough=.10, lobes=0, seed=0, seg=.25, cut=False, flat=1.0, wind=0, moss=0):
    """Root, branch or pole: round, uneven, along a smooth way. cut: sawn end instead of a tip."""
    P, R = smoothed(pts, r, seg)
    D, X, Y = frames(P)
    m = len(P)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    a = np.linspace(0, TAU, n + 1)
    ca, sa = np.cos(a), np.sin(a)
    Q = []
    for i in range(m):
        d = np.outer(ca, X[i]) + np.outer(sa, Y[i]) * flat
        k = 1 + rough * noise(P[i] + d * max(R[i], .05) * 2.2, 1.6 / max(R.max(), .08) * .35, seed) + (lobes * np.cos(a * 3 + L[i] * .8 + seed) if lobes else 0)
        k[-1] = k[0]
        Q.append(P[i] + d * (R[i] * k)[:, None])
    Q = np.concatenate(Q)
    rep = max(1, round(TAU * R.max() / tex))
    uv = np.stack([np.tile(np.linspace(0, rep, n + 1), m) + seed * .37, np.repeat(L / tex, n + 1) + seed * .21], 1)
    T = np.array([t for i in range(m - 1) for j in range(n) for t in ([i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1], [i * (n + 1) + j, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j])])
    N = normals(Q, T)
    out = np.concatenate([np.outer(ca, X[i]) + np.outer(sa, Y[i]) for i in range(m)])
    if (N * out).sum() < 0:
        T, N = T[:, ::-1], -N
    for i in range(m):
        N[i * (n + 1)] = N[i * (n + 1) + n] = unit(N[i * (n + 1)] + N[i * (n + 1) + n])
    c = np.ones((len(Q), 3)) * np.asarray(tint) * (1 + .22 * noise(Q, 1.3, seed + 5))[:, None]
    if moss:
        g = np.clip((N[:, 1] - .15) * 1.3 + noise(Q, 2.1, seed + 8) * .6, 0, 1)[:, None] * moss
        c = c * (1 - g) + c * np.array([.62, 1.05, .40]) * g
    M.add(Q, T, uv, layer, N=N, col=np.clip(c, 0, 1.99), wind=wind)
    for e, s in ((0, -1), (m - 1, 1)):
        if (cut or e == 0) and R[e] > .02:
            ring = Q[e * (n + 1):e * (n + 1) + n]
            t = np.array([[0, 1 + i, 1 + (i + 1) % n] for i in range(n)])
            f = np.cross(ring[1] - ring[0], ring[2] - ring[0]) @ D[e] * s
            M.add(np.vstack([P[e], ring]), t if f > 0 else t[:, ::-1], np.vstack([[0, 0], np.c_[ca, sa][:n] * .14]) + .4, WOOD, tint=np.array([.92, .86, .76]) * np.asarray(tint), N=np.tile(D[e] * s, (n + 1, 1)))
    return P, R


def stones(M, spots, tint=(.80, .80, .76), tris=130, seed=0):
    """Scanned moss-grown stones: (x, y, z, size)."""
    global PEB
    if 'PEB' not in globals():
        R = {p['node'][-6:]: p for p in read_gltf(NATURE5 + 'rock_moss_set_02/1k/rock_moss_set_02_1k.gltf')}
        PEB = []
        for k in ('rock08', 'rock09', 'rock12', 'rock10'):
            d = decimate(R[k], tris, ROCKS)
            d['pos'] = (d['pos'] - d['pos'].mean(0)) / np.abs(d['pos']).max()
            PEB.append(d)
    rng = np.random.default_rng(seed + 40)
    for i, (x, y, z, s) in enumerate(spots):
        M.push(x, y, z, rng.uniform(0, 6), rng.uniform(-.25, .25), rng.uniform(-.25, .25), s)
        M.mesh(PEB[(i + seed) % 4], tint=np.array(tint) * rng.uniform(.8, 1.12))
        M.pop()


def fungi(M, at, out, s, seed=0, n=3):
    """Shelf fungi one above the other on a trunk; their edge shines a little."""
    rng = np.random.default_rng(seed)
    out = unit(np.asarray(out, float) * [1, 0, 1])
    sd = np.cross([0, 1, 0], out)
    for k in range(n):
        c = np.asarray(at, float) + V(0, k * s * .95, 0) + sd * rng.uniform(-.5, .5) * s
        w = s * rng.uniform(.65, 1.1)

        def cap(u, v, c=c, w=w):
            a = (u - .5) * np.pi * 1.05
            r = v * w * (1 + .10 * np.sin(u * 17 + k))
            return c + np.outer(np.cos(a) * r * .85 - .03, out) + np.outer(np.sin(a) * r, sd) + np.outer(.16 * w * (1 - v ** 2) + .02 * np.sin(u * 23), [0, 1, 0])
        M.grid(cap, 8, 3, PLASTER, lambda u, v: (u, v * .4), tint=(.62, .70, .62), flip=True)
        q = M.parts[-1]
        v = np.tile(np.linspace(0, 1, 4), 9)
        q['w'] = v ** 3 * .30
        q['c'] = q['c'] * (.55 + .6 * v[:, None]) * (1 - v[:, None] ** 3) + np.array(TEAL) * v[:, None] ** 3
        M.grid(lambda u, v: cap(u, v) - V(0, 1, 0) * (.05 * w + .10 * w * (1 - v))[:, None], 8, 2, PLASTER, tint=np.array(TEAL) * .8, wind=.42)


def coalheap(M, x, z, r, h, n, seed, y=0):
    rng = np.random.default_rng(seed)
    M.grid(lambda u, v: np.stack([x + np.sin(u * TAU) * r * v, y - .04 + h * (1 - v ** 1.6) + .02 * np.sin(u * 19 + v * 7), z + np.cos(u * TAU) * r * v], 1), 14, 4, PLASTER, lambda u, v: (np.sin(u * TAU) * v * r, np.cos(u * TAU) * v * r), tint=COAL)
    for _ in range(n):
        a, d = rng.uniform(0, TAU), r * np.sqrt(rng.random()) * 1.12
        s = rng.uniform(.035, .085)
        M.push(x + np.sin(a) * d, y + max(0, h * (1 - (d / r) ** 1.6)) + s * .2, z + np.cos(a) * d, rng.uniform(0, 6), rng.uniform(-.8, .8), rng.uniform(-.8, .8))
        M.beam([-s, 0, 0], [s, 0, 0], s * rng.uniform(.8, 1.3), s * rng.uniform(.7, 1.2), WOOD, tint=np.array(COAL) * rng.uniform(.8, 2.0), seg=9, wob=.004, cham=.28, tex=.5)
        M.pop()


def sack(M, x, y, z, r, seed, tint=(.42, .39, .36), yaw=0, lie=0):
    """Full sack that has settled: broad foot, folds running to the tied neck, a ragged mouth."""
    prof = np.array([[0, .0, 0], [.10, .80, .0], [.22, 1.0, .16], [.42, 1.06, .62], [.60, .96, 1.12], [.74, .68, 1.50], [.84, .30, 1.70], [.90, .24, 1.80], [1, .44, 2.02]])
    M.push(x, y, z, yaw, lie)

    def f(u, v):
        a = u * TAU
        q, h = np.interp(v, prof[:, 0], prof[:, 1]) * r, np.interp(v, prof[:, 0], prof[:, 2]) * r
        P = np.stack([np.sin(a) * q * 1.04, h, np.cos(a) * q * .80], 1)
        fold = np.clip((v - .45) / .35, 0, 1)
        k = 1 + .16 * noise(P / r, 1.3, seed) + fold * (.13 * np.sin(a * 7 + seed) + .07 * np.sin(a * 13 + seed * 2)) - .05 * np.clip(np.sin(h / r * 5 + a * 2 + seed), 0, 1)
        P[:, 0] *= k
        P[:, 2] *= k
        P[:, 0] += .20 * r * np.sin(seed * 1.7) * (h / r / 2) ** 2
        P[:, 1] *= 1 - .10 * np.clip(np.sin(a + seed), 0, 1) * (v < .9)
        return P
    wave = lambda t: np.abs(t % 2 - 1)
    M.grid(f, 15, 12, SCAN, lambda u, v: (.52 + .44 * wave(u * 2), .52 + .44 * wave(v * 1.2)), tint=tint, flip=False)
    q = M.parts[-1]
    if (q['n'] * (q['p'] - q['p'].mean(0))).sum() < 0:
        q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    q['n'][:13] = q['n'][-13:] = unit(q['n'][:13] + q['n'][-13:])
    q['c'] = q['c'] * (.55 + .55 * np.clip(np.tile(np.linspace(0, 1, 13), 16) * 3, 0, 1))[:, None]
    c = f(np.linspace(0, 1, 9)[:-1], np.full(8, .87))
    tube(M, c.mean(0) + (c - c.mean(0)) * 1.12, .013, 5, THATCH, (1.1, .95, .7), closed=True)
    M.pop()


def cloth(M, fn, nu, nv, tint=(.62, .58, .52), rep=1):
    """Two-sided sheet of canvas; the picture is one quarter of the scan layer, mirrored where it repeats."""
    wave = lambda t: np.abs(t * rep % 2 - 1)
    for flip in (False, True):
        M.grid(fn, nu, nv, SCAN, lambda u, v: (.512 + .476 * wave(u), .512 + .476 * wave(v)), flip=flip, tint=np.array(tint) * (.62 if flip else 1))


# ------------------------------------------------------------------ the charcoal burners

def kiln(v):
    """Charcoal kiln that has burnt out: logs on end under turf and earth. 0: broken open on one side; 1: raked out, a low ring."""
    M = Mesh(200 + v)
    rng = np.random.default_rng(20 + v)
    r, h = (1.72, 2.35) if v == 0 else (1.36, 1.35)
    a0, gap = (.35, 1.25) if v == 0 else (-.5, 1.9)                         # the open side looks along +z
    prof = np.array([[0, 1.05], [.15, 1.04], [.35, .99], [.55, .89], [.72, .74], [.86, .53], [.95, .31], [1, .02]])
    top = 1.0 if v == 0 else .80

    def skin(u, w, off=0.0, sd=0):
        t = w * top
        gp = gap * np.sqrt(np.clip(1 - (t / (.86 if v == 0 else 1.2)) ** 2, 0, 1))        # the broken side narrows upwards, the crown still holds
        rag = (.07 * np.sin(w * 17 + u * 3) + .045 * np.sin(w * 41 + u * 5) + .03 * np.sin(w * 80)) * (gp > .3)
        a = a0 + gp / 2 + u * (TAU - gp) + rag * (np.exp(-u / .03) - np.exp(-(1 - u) / .03))
        q = np.interp(t, prof[:, 0], prof[:, 1]) * r
        edge = np.minimum(u, 1 - u) * (TAU - gp) + (gp < .05) * 9
        P = np.stack([np.sin(a) * q, -.15 + (h + .15) * t, np.cos(a) * q], 1)
        o = unit(np.stack([np.sin(a), .55 + 0 * a, np.cos(a)], 1))
        slump = np.clip(1 - edge / .5, 0, 1) * (.18 + .25 * noise(P, 2.2, 3))
        P = P + o * (noise(P, 1.3, 7 + v) * .13 + noise(P, 3.8, 8) * .11 + noise(P, 8, 9) * .06 - off)[:, None]
        P[:, 1] -= slump * w * h * .5
        return P
    nu, nv = (76, 26) if v == 0 else (64, 13)
    M.grid(skin, nu, nv, FIRBARK, lambda u, w: (u * 7, w * 2.2), tint=(1, 1, 1), flip=False)
    q = M.parts[-1]
    if (q['n'] * (q['p'] * [1, 0, 1])).sum() < 0:
        q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    burnt = np.clip(noise(q['p'], 1.1, 12) * .9 + .30 + .5 * np.clip(q['p'][:, 1] / h - .55, 0, 1), 0, 1)[:, None]
    grown = np.clip(noise(q['p'], 2.2, 31) * 1.6 + .35 - q['p'][:, 1] / h * .7, 0, 1)[:, None]
    q['c'] = (np.array(EARTH) * (1 - grown) + np.array(TURF) * .85 * grown) * (1 - burnt) + np.array([.34, .29, .26]) * burnt
    q['c'] = q['c'] * (1 + .35 * noise(q['p'], 6, 3))[:, None]
    M.grid(lambda u, w: skin(u, w, .26), nu // 2, nv // 2, PLASTER, tint=(.05, .045, .042), flip=True)        # soot inside
    q = M.parts[-1]
    if (q['n'] * (q['p'] * [1, 0, 1])).sum() > 0:
        q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    for u0, s in ((0, 1), (1, -1)):                                          # thickness of the crust where it broke
        f = lambda a, w, u0=u0: skin(np.full_like(a, u0), w) * (1 - a)[:, None] + skin(np.full_like(a, u0), w, .26) * a[:, None]
        for flip in (False, True):
            M.grid(f, 2, nv, FIRBARK, lambda a, w: (a * .4, w * 2), tint=(.40, .32, .26), flip=flip)
    # sods laid like shingles over the lower half
    for k in range(64 if v == 0 else 36):
        u, w = rng.uniform(.02, .98), rng.uniform(.0, .72 if v == 0 else .85) ** 1.2
        p, pu, pw = skin(np.array([u, u + .01, u]), np.array([w, w, w + .02]), -.012)
        n_ = unit(np.cross(pu - p, pw - p))
        n_ = n_ if n_ @ (p * [1, 0, 1] + V(0, .2, 0)) > 0 else -n_
        tx = unit(np.cross([0, 1, 0], n_) + rng.normal(0, .12, 3))
        ty = np.cross(n_, tx)
        sx, sy, sd_ = rng.uniform(.20, .32), rng.uniform(.13, .20), k

        def sod(a_, b_, p=p, n_=n_, tx=tx, ty=ty, sx=sx, sy=sy, sd_=sd_):
            c, e = a_ * TAU, b_
            rr = (np.abs(np.cos(c)) ** 5 + np.abs(np.sin(c)) ** 5) ** -.2 * (1 + .07 * np.sin(c * 5 + sd_) + .06 * np.sin(c * 11 + sd_ * 2))        # cut with the spade
            hh = .022 * (1 - e ** 3) - .05 * e ** 6 + .012 * np.sin(c * 5 + e * 9 + sd_) * e
            return p + np.outer(np.cos(c) * e * sx * rr, tx) + np.outer(np.sin(c) * e * sy * rr, ty) + np.outer(hh, n_)
        g = (np.array(TURF) if rng.random() < .5 else np.array(EARTH)) * rng.uniform(.62, .85)
        M.grid(sod, 12, 3, FIRBARK, lambda a_, b_, k=k: (np.cos(a_ * TAU) * b_ * .4 + k * .37, np.sin(a_ * TAU) * b_ * .3 + k * .13), tint=g)
        q = M.parts[-1]
        if (q['n'] @ n_).sum() < 0:
            q['t'], q['n'] = q['t'][:, ::-1], -q['n']
        q['n'] = unit(q['n'] * .35 + n_)                                     # they have grown into one skin
    # the logs inside, charred, standing round the shaft
    rows = ((1.12, 15, 1.25), (.62, 9, 1.65)) if v == 0 else ((.95, 13, .62), (.45, 6, .35))
    for q_, n, ln in rows:
        for k in range(n):
            a = k / n * TAU + rng.uniform(-.1, .1)
            da = abs((a - a0 + np.pi) % TAU - np.pi)
            l = ln * rng.uniform(.75, 1.08) * (1 if da > gap / 2 else rng.uniform(.45, .95))
            R = r * q_ / 1.72 * 1.25
            b, t = V(np.sin(a) * R, -.05, np.cos(a) * R), V(np.sin(a) * R * .60, l, np.cos(a) * R * .60)
            if v == 1 and rng.random() < .25:
                t = b + V(np.cos(a) * .3, .16, -np.sin(a) * .3) * 2.2
            limb(M, [b, (b + t) / 2 + rng.normal(0, .02, 3), t], [.095, .09, .075], 7, WOOD, np.array(COAL) * rng.uniform(.9, 2.1), .5, .14, seed=k, seg=.45, cut=True)
    g = V(np.sin(a0), 0, np.cos(a0))
    sd = V(np.cos(a0), 0, -np.sin(a0))
    c = g * (r * .98)
    coalheap(M, c[0], c[2], .80 if v == 0 else .95, .26, 54, 5 + v)
    for k in range(5):                                                       # charred ends that rolled out
        p = g * (r + rng.uniform(.2, .85)) + sd * rng.uniform(-1, 1)
        a = rng.uniform(0, 3)
        limb(M, [p + V(np.cos(a) * -.3, .06, np.sin(a) * -.3), p + V(np.cos(a) * .3, .07, np.sin(a) * .3)], .065, 7, WOOD, np.array(COAL) * 2, .5, .15, seed=k + 60, cut=True)
    M.grid(lambda u, w: np.stack([np.sin(u * TAU) * r * (.9 + .72 * w), .035 * (1 - w) - .03 + .012 * np.sin(u * 31), np.cos(u * TAU) * r * (.9 + .72 * w)], 1), 26, 2, FIRBARK, lambda u, w: (u * 9, w), tint=(.30, .28, .27), flip=True)
    q = M.parts[-1]
    if q['n'][:, 1].mean() < 0:
        q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    stones(M, [(np.sin(a) * r * 1.10, .02, np.cos(a) * r * 1.10, rng.uniform(.11, .20)) for a in a0 + gap / 2 + np.linspace(.1, TAU - gap - .1, 11 if v == 0 else 7) + rng.uniform(-.1, .1, 11 if v == 0 else 7)], (.62, .60, .56), seed=v)
    if v == 0:
        b, t = -g * 2.0 + sd * .5, -g * .55 + sd * .32 + V(0, 2.45, 0)        # climbing tree: a trunk with notched steps
        limb(M, [b, (b + t) / 2 + V(0, -.05, 0), t], [.085, .08, .06], 8, PINEBARK, WETWOOD, .7, .08, cut=True)
        for k in range(7):
            p = b + (t - b) * (.10 + k * .125)
            M.beam(p - sd * .20, p + sd * .20, .05, .045, WOOD, tint=GREYWOOD, seg=1, cham=.3)
        for s, l in ((-1, 1.9), (1, 1.75)):                                   # rake and long shovel left against it
            p, q_ = g * .4 + sd * s * 2.05, g * .15 + sd * s * 1.10 + V(0, l * .86, 0)
            limb(M, [p, q_], .018, 6, WOOD, FRESH, .6, .05, cut=True)
            if s < 0:
                d = unit(np.cross(q_ - p, g))
                M.beam(q_ - d * .26, q_ + d * .26, .05, .05, WOOD, tint=GREYWOOD, seg=1)
                for j in range(6):
                    e = q_ + d * (-.22 + j * .088)
                    M.beam(e, e + g * -.02 + V(0, .0, 0) + unit(np.cross(d, q_ - p)) * .13, .02, .02, WOOD, tint=GREYWOOD, seg=1)
            else:
                M.grid(lambda u, w: p + np.outer(u - .5, sd) * .26 + np.outer(w * .32, unit(q_ - p)) + np.outer(.05 * (2 * u - 1) ** 2, g), 4, 3, METAL, tint=RUSTY)
                M.grid(lambda u, w: p + np.outer(u - .5, sd) * .26 + np.outer(w * .32, unit(q_ - p)) + np.outer(.05 * (2 * u - 1) ** 2, g), 4, 3, METAL, tint=RUSTY, flip=True)
    return M


def hut2():
    """The burners' hut: a tent of spruce poles under bark and turf, a low door towards +z."""
    M = Mesh(210)
    rng = np.random.default_rng(31)
    r, top, door = 2.38, 4.05, .36
    R = lambda y: r * (1 - np.clip(y, 0, None) / top) ** .92 + .08
    at = lambda a, y, o=0.0: np.stack([np.sin(a) * (R(y) + o), y + 0 * a, np.cos(a) * (R(y) + o)], -1)

    def skin(u, w):
        a, y = door + u * (TAU - 2 * door), -.2 + w * (top + .08)
        P = at(a, np.clip(y, -.2, top - .12))
        return P + np.stack([np.sin(a), .5 + 0 * a, np.cos(a)], 1) * (noise(P, 2, 4) * .05)[:, None]
    for flip in (True, False):
        M.grid(skin, 40, 9, BARK, lambda u, w: (u * 14, w * 4), tint=(.40, .37, .34) if flip else (.10, .09, .085), flip=not flip)
    M.grid(lambda u, w: at(-door + u * 2 * door, 1.72 + w * (top - 1.85)), 4, 6, BARK, lambda u, w: (u * 2, w * 2), tint=(.42, .38, .35))
    for k in range(30):                                                      # ends of the poles crossing over the smoke hole
        a = k / 30 * TAU + rng.uniform(-.05, .05)
        if abs((a + np.pi) % TAU - np.pi) < door * .9:
            continue
        b, e = at(np.array([a]), np.array([.0]), -.02)[0], V(-np.sin(a + .5) * rng.uniform(.25, .45), top + rng.uniform(.25, .85), -np.cos(a + .5) * rng.uniform(.25, .45))
        mid = at(np.array([a + .05]), np.array([top * .84]), .03)[0]
        limb(M, [mid, (mid + e) / 2 + rng.normal(0, .02, 3), e], [.055, .05, .035], 6, PINEBARK, np.array(WETWOOD) * rng.uniform(.8, 1.2), .6, .08, seed=k, seg=.5, cut=True)
    rows = np.array([.62, 1.05, 1.48, 1.92, 2.36, 2.80, 3.22, 3.58])
    for i, y0 in enumerate(rows):                                            # sheets of bark, each row over the one below
        n = max(5, int(round(TAU * R(y0) / .50)))
        for k in range(n):
            a = (k + (i % 2) * .5 + rng.uniform(-.12, .12)) / n * TAU
            if abs((a + np.pi) % TAU - np.pi) * R(y0) < .62 and y0 < 1.9:
                continue
            w, h_, up = rng.uniform(.46, .66), rng.uniform(.60, .78), rng.uniform(-.05, .05)
            roll, curl = rng.normal(0, .07), rng.uniform(.03, .10)
            da = w / max(R(y0 + .3), .25)

            def sheet(u, v, a=a, y0=y0, up=up, h_=h_, da=da, roll=roll, curl=curl, k=k):
                y = np.clip(y0 + up + (v - .15) * h_ + roll * (u - .5), 0, top - .06)
                o = .055 + .045 * (1 - v) + curl * (2 * u - 1) ** 2 * (1 - .5 * v) + .015 * np.sin(u * 14 + k)
                return at(a + (u - .5) * da * (1 - .10 * np.sin(v * 9 + k)), y, o)
            birch = rng.random() < .10
            t = np.array((.55, .54, .50) if birch else (.86, .80, .74)) * rng.uniform(.62, 1.15)
            M.grid(sheet, 4, 3, BIRCHBARK if birch else (BARK if rng.random() < .6 else PINEBARK), lambda u, v, k=k: (u * .62 + k * .31, v * .75 + k * .17), tint=t)
            q = M.parts[-1]
            if (q['n'] * unit(q['p'] * [1, 0, 1])).sum() < 0:
                q['t'], q['n'] = q['t'][:, ::-1], -q['n']
            M.add(q['p'], q['t'][:, ::-1], q['uv'], BARK, N=-q['n'], tint=(.18, .16, .15))
    for k in range(11):                                                      # poles that hold the bark down
        a = (k + .5) / 11 * TAU + rng.uniform(-.08, .08)
        if abs((a + np.pi) % TAU - np.pi) < .42:
            continue
        P = [at(np.array([a + .03 * np.sin(y * 2 + k)]), np.array([y]), .17)[0] for y in (0, 1.2, 2.4, 3.5)]
        limb(M, P, [.055, .05, .045, .035], 6, PINEBARK, np.array(WETWOOD) * rng.uniform(.9, 1.35), .6, .08, seed=k + 40, seg=.6, cut=True)
    for y, n in ((1.35, 22), (2.55, 16)):                                    # withies round the whole
        a = np.linspace(door + .12, TAU - door - .12, n)
        limb(M, [at(np.array([x]), np.array([y + .05 * np.sin(x * 5)]), .215)[0] for x in a], .018, 5, WOOD, (.8, .68, .5), .5, .1, seg=9)

    def turf(u, w):
        a, y = door + .10 + u * (TAU - 2 * door - .20), -.25 + w * 1.18
        P = at(a, np.maximum(y, 0)) + V(0, 1, 0) * np.minimum(y, 0)[:, None]
        o = .42 * (1 - w) ** .8 + .05
        o = o * np.clip(np.minimum(u, 1 - u) * 26, .15, 1) * (1 + .5 * noise(P, 1.5, 21)) + .05 * noise(P, 5, 22)
        o = np.where(w > .9, -.04, o)
        return P + np.stack([np.sin(a), 0 * a, np.cos(a)], 1) * o[:, None] + V(0, 1, 0) * (noise(P, 2.4, 23) * .16 * w)[:, None]
    M.grid(turf, 56, 7, FIRBARK, lambda u, w: (u * 15, w * 1.5), tint=(1, 1, 1))
    q = M.parts[-1]
    if (q['n'] * (q['p'] * [1, 0, 1])).sum() < 0:
        q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    g = np.clip(.5 + noise(q['p'], 1.6, 2), 0, 1)[:, None]
    q['c'] = (np.array(TURF) * g + np.array(EARTH) * .7 * (1 - g)) * (.75 + .3 * noise(q['p'], 5, 3))[:, None]
    stones(M, [(np.sin(a) * 2.78, .03, np.cos(a) * 2.78, rng.uniform(.14, .26)) for a in np.linspace(.5, TAU - .5, 19)], (.70, .68, .64), seed=3)
    # the way in: posts, lintel, a bark roof over it, a door that stands ajar on the dark
    z1, h, w = 2.46, 1.62, .98
    for s in (-1, 1):
        limb(M, [[s * w / 2 + s * .06, -.3, z1], [s * w / 2 + s * .04, h * .6, z1 + .02], [s * w / 2, h + .22, z1]], [.085, .08, .07], 8, PINEBARK, WETWOOD, .6, .08, seed=s + 3, cut=True)
        M.quad(*[V(s * (w / 2 + .05), y, z) for y, z in ((-.05, z1), (-.05, 1.65), (h + .1, 1.30), (h + .1, z1))][::s], BARK, uv=((0, 0), (1, 0), (1, 1.8), (0, 1.8)), tint=(.45, .41, .38))
        M.quad(*[V(s * (w / 2 + .03), y, z) for y, z in ((-.05, z1), (-.05, 1.65), (h + .1, 1.30), (h + .1, z1))][::-s], BARK, uv=((0, 0), (1, 0), (1, 1.8), (0, 1.8)), tint=(.10, .09, .08))
        for k in range(3):                                                    # its roof of bark
            for l in range(2):
                def tile(u, v, s=s, k=k, l=l):
                    x = s * (v * .42 + l * .30)
                    return np.stack([x, h + .66 - np.abs(x) * .78 + .02 * np.sin(u * 9 + k) - l * .035 + .03, z1 + .22 - k * .42 - u * .52], 1)
                M.grid(tile, 3, 2, BARK, lambda u, v, k=k: (u * .6 + k * .3, v * .5), tint=np.array([.80, .75, .69]) * rng.uniform(.7, 1.1))
                q = M.parts[-1]
                if q['n'][:, 1].mean() < 0:
                    q['t'], q['n'] = q['t'][:, ::-1], -q['n']
                M.add(q['p'] - [0, .012, 0], q['t'][:, ::-1], q['uv'], BARK, N=-q['n'], tint=(.16, .14, .13))
    limb(M, [[-w / 2 - .2, h + .10, z1], [w / 2 + .2, h + .13, z1]], .075, 8, PINEBARK, WETWOOD, .6, .08, seed=9, cut=True)
    limb(M, [[0, h + .62, z1 + .30], [0, h + .72, 1.0]], .05, 7, PINEBARK, WETWOOD, .6, .08, seed=10, cut=True)
    M.add([[-w / 2, h + .15, z1 - .02], [w / 2, h + .15, z1 - .02], [0, h + .62, z1 - .02]], [[0, 1, 2]], ((0, 0), (1, 0), (.5, .5)), BARK, tint=(.5, .46, .42))
    M.quad([-w / 2, -.05, 1.35], [w / 2, -.05, 1.35], [w / 2, h + .2, 1.35], [-w / 2, h + .2, 1.35], PLASTER, tint=(.03, .028, .026))
    M.quad([-w / 2, .03, z1], [w / 2, .03, z1], [w / 2, .03, 1.35], [-w / 2, .03, 1.35], FIRBARK, tint=(.30, .26, .22))
    M.push(-w / 2 + .03, 0, z1 - .05, -.62)
    for k in range(4):
        M.beam([.11 + k * .225, .04 + rng.uniform(0, .04), 0], [.11 + k * .225, h + rng.uniform(-.06, .02), 0], .21, .035, PLANK, up=(0, 0, 1), tint=np.array([.42, .47, .50]) * rng.uniform(.75, 1.1), seg=.6, wob=.006)
    for y in (.38, 1.22):
        M.beam([.03, y, .035], [.86, y + .02, .035], .09, .035, WOOD, up=(0, 0, 1), tint=WETWOOD, seg=1)
        iron(M, [V(-.02, y, .06), V(.34, y, .06)], .035, .01, tint=RUSTY)
    tube(M, [[.80, .86, .03], [.80, .84, .09], [.80, .72, .09], [.80, .70, .03]], .010, 5, tint=RUSTY)
    M.pop()
    # what they left: cordwood under a sheet of bark, block and axe, sacks
    M.push(-1.75, 0, 2.30, -.62)
    for i in range(4):
        for k in range(6 - i % 2):
            p = V(-.52 + k * .20 + (i % 2) * .10, .10 + i * .165, 0)
            limb(M, [p + V(0, 0, -.42 + rng.uniform(-.05, .05)), p + V(0, 0, .42 + rng.uniform(-.05, .05))], rng.uniform(.078, .096), 7, BARK if rng.random() < .6 else PINEBARK, np.array((.9, .84, .78)) * rng.uniform(.7, 1.1), .6, .06, seed=i * 7 + k, seg=1, cut=True)
    M.pop()
    M.push(1.72, 0, 2.55, .4)
    limb(M, [[0, -.05, 0], [0, .46, 0]], [.27, .25], 12, BARK, (.85, .8, .74), .7, .06, seg=.3, cut=True)
    M.push(.05, .47, .02, .8, 0, -.95)
    M.push(0, .06, 0, 0, np.pi / 2)
    q = len(M.parts)
    M.mesh_ = None
    M.pop()
    limb(M, [[0, .02, 0], [.0, .36, .012], [0, .68, 0]], [.017, .015, .019], 6, WOOD, FRESH, .6, .04, cut=True)
    M.beam([-.10, .035, 0], [.06, .045, 0], .085, .03, METAL, up=(0, 0, 1), tint=IRON, seg=1, taper=1.0)
    M.pop()
    M.pop()
    sack(M, 1.22, 0, 2.62, .27, 4, (.30, .28, .26), .5)
    sack(M, 1.32, 0, 2.98, .24, 7, (.34, .31, .28), 1.9, .0)
    return M


# ------------------------------------------------------------------ carts

def cart_coal():
    M = wo.cart(0, bare=True)
    y = .78
    rng = np.random.default_rng(3)
    coalheap(M, 0, -.05, .62, .30, 60, 11, y + .10)
    q = M.parts
    for x, z, r, s, yaw in ((-.36, -.95, .30, 1, .3), (.34, -1.0, .29, 2, 2.0), (-.30, .90, .28, 3, 1.1), (.36, .80, .30, 4, -.6)):
        sack(M, x, y + .04, z, r, s, np.array([.30, .28, .265]) * rng.uniform(.85, 1.2), yaw, rng.uniform(-.12, .12))
    sack(M, .02, y + .30, -.55, .27, 6, (.27, .25, .24), .2, 1.35)
    for k in range(9):                                                       # sooty billets along the sides
        z = -1.15 + rng.uniform(0, .25)
        x = (-.62 + (k % 3) * .09) * (1 if k < 5 else -1)
        limb(M, [[x, y + .12 + (k // 3) * .07, z], [x + rng.uniform(-.04, .04), y + .13 + (k // 3) * .07, z + rng.uniform(1.4, 2.0)]], .045, 6, WOOD, np.array(COAL) * 2.4, .5, .12, seed=k, seg=.8, cut=True)
    limb(M, [[.70, y + .20, -1.45], [.62, y + .72, .55]], .017, 6, WOOD, FRESH, .6, .05, cut=True)            # shovel
    return M


def cart_lost():
    """The traveller's cart: a wheel is off, the load half slid down. Belongings only."""
    M = wo.cart(2, bare=True)
    y = .78
    rng = np.random.default_rng(5)

    def roll(x, yy, z, yaw, l, r, tint):
        M.push(x, yy, z, yaw)
        limb(M, [[-l, 0, 0], [0, .015, 0], [l, 0, 0]], [r, r * .94, r], 10, THATCH, tint, .4, .06, seg=.2, cut=True)
        for q in M.parts[-3:]:
            q['l'][:] = SCAN
            q['uv'] = .52 + np.abs(q['uv'] % 2 - 1) * .44
        for s in (-.5, .5):
            a = np.linspace(0, TAU, 11)[:-1]
            tube(M, np.stack([0 * a + s * l, np.sin(a) * r * 1.06, np.cos(a) * r * 1.06], 1), .012, 5, THATCH, (.7, .5, .35), closed=True)
        M.pop()
    M.push(-.25, y + .05, -.75, .25)                                         # travelling box
    M.box(.85, .42, .52, 0, 0, 0, PLANK, tint=(.62, .55, .50), wob=.006, cham=.06, seg=.4)
    for x in (-.30, .30):
        iron(M, [V(x, .01, .27), V(x, .425, .27), V(x, .43, -.27)], .05, .012, tint=RUSTY)
    M.pop()
    roll(.15, y + .20, -.15, 1.2, .42, .15, (.95, .55, .42))
    roll(-.30, y + .18, .30, .3, .38, .13, (.55, .62, .70))
    sack(M, .32, y + .04, .62, .29, 12, (.72, .66, .56), .4)
    sack(M, -.40, y + .04, .95, .25, 14, (.66, .60, .52), 1.4)

    def sheet(u, v):                                                         # canvas that slid half off the load
        x, z = -.55 + u * 1.95, -1.25 + v * 1.75
        top = y + .52 + .10 * np.sin(z * 4) * (x < .8)
        yy = np.where(x < .88, top - .10 * np.clip(x, 0, 1), top - .10 - (x - .88) * 2.0)
        hang = np.clip((x - .88) / .5, 0, 1)
        x = np.where(x < .88, x, .88 + (x - .88) * .22) + hang * (.085 * np.sin(z * 8.5 + 1) + .04 * np.sin(z * 17))      # folds where it hangs
        yy = yy + hang * (.16 * np.sin(z * 2.6 + .8) + .05 * np.sin(z * 13))
        P = np.stack([x, np.maximum(yy, .05), z * (1 - .12 * hang) + .06 * np.sin(u * 7)], 1)
        return P + V(0, 1, 0) * (noise(P, 3, 6) * .07)[:, None]
    cloth(M, sheet, 20, 26, (.60, .57, .50))
    # beside it, flat on the ground (further out than 1.3: the page leaves that level)
    roll(1.75, .13, -.55, .8, .36, .125, (.50, .56, .44))
    M.push(1.62, 0, 1.55, .5)
    lathe(M, [(.0, .16), (.09, .155), (.125, .12), (.14, .05), (.145, .03), (.25, .012), (.26, .0), (.14, .008)][::-1], 16, SCAN, tex=1.4, tint=(.42, .33, .26))     # hat
    M.parts[-1]['uv'] = .52 + np.abs(M.parts[-1]['uv'] % 2 - 1) * .44
    M.pop()
    limb(M, [[1.35, .03, -1.6], [1.9, .035, -1.1], [2.55, .03, -.75]], [.022, .018, .024], 7, WOOD, FRESH, .5, .08, cut=True)          # stick
    M.push(2.25, .10, .15, .3, 0, 1.45)                                      # his lantern, cold
    lathe(M, [(.0, .0), (.085, .0), (.09, .02), (.07, .03)], 10, METAL, tex=.4, tint=RUSTY)
    for k in range(4):
        a = k / 4 * TAU
        iron(M, [V(np.sin(a) * .07, .02, np.cos(a) * .07), V(np.sin(a) * .065, .22, np.cos(a) * .065)], .012, tint=RUSTY)
    lathe(M, [(.09, .22), (.085, .235), (.03, .30), (.0, .31)], 10, METAL, tex=.4, tint=RUSTY)
    a = np.linspace(-.1, np.pi + .1, 9)
    tube(M, np.stack([np.cos(a) * .07, .28 + np.sin(a) * .10, 0 * a], 1), .005, 4, tint=RUSTY)
    M.pop()
    return M


# ------------------------------------------------------------------ the old elven way

def block(M, w, h, d, x, y, z, tint=1.0, layer=CUT, tex=1.5, cham=.14, wob=.022, yaw=0, pitch=0, roll=0, seg=.3):
    M.push(x, y, z, yaw, pitch, roll)
    M.box(w, h, d, 0, 0, 0, layer, wob=wob, cham=cham, seg=seg, tint=np.ones(3) * tint, tex=tex)
    M.pop()


def damp(M, hi=1.2):
    """Wet and moss at the foot, streaks below what sticks out."""
    for q in M.parts:
        p = q['p']
        li = np.clip(noise(p, 1.7, 20) * 1.4 + .15, 0, 1)[:, None] * np.clip(1.2 - p[:, 1:2] / hi, .12, 1)
        q['c'] = q['c'] * (1 - .25 * np.clip(noise(p * [3, .4, 3], 1.4, 3), 0, 1))[:, None] * (1 - li * np.array([.34, .12, .50]))
    return M


def shrine(k):
    """Stone of touch, face towards +z. 0 birch: slender, young · 1 oak: broad, full · 2 dead: split, its top gone."""
    M, E = Mesh(220 + k), Mesh(230 + k)
    rng = np.random.default_rng(50 + k)
    w, h, d, arch = ((.92, 2.30, .46, .72), (1.34, 2.28, .62, .52), (1.12, 2.26, .52, .30))[k]
    boulderish(M, w, h, d, 33 + k * 7, arch=arch, flat=1.0, n=(18, 28, 6), disp=.045, y0=-.4, edge=(3.2, 4.5, 4.0)[k], tex=1.35, tint=((1.12, 1.12, 1.08), (1.0, .99, .95), (.80, .80, .82))[k])
    q = M.parts[-1]
    if k == 2:                                                               # broken: the right shoulder is gone, a crack runs down
        p = q['p']
        cut = 1.98 - .75 * np.clip((p[:, 0] + .10) / .6, 0, 1) - .10 * np.sin(p[:, 0] * 17) + .09 * noise(p * [1, 0, 1], 5, 3)
        over = p[:, 1] > cut
        p[over, 1] = cut[over] + (p[over, 1] - cut[over]) * .04
        side = np.clip(1 - np.abs(p[:, 0] - .12 - .07 * np.sin(p[:, 1] * 6)) / .05, 0, 1) * np.clip((p[:, 1] - .95) * 2, 0, 1)
        p[:, 2] -= np.sign(p[:, 2]) * side * .06
        q['c'] = q['c'] * (1 - .7 * side)[:, None]
        q['n'] = normals(p, q['t'])
        block(E, .50, .34, .40, .82, -.06, .30, .75, LICHEN, yaw=.6, roll=.25)
        block(E, .30, .22, .26, 1.02, -.05, -.16, .7, LICHEN, yaw=1.6, roll=-.3)
    damp(M, .9)
    # bed of the stone, and a shallow bowl where the hand is laid; rain stands in it
    for x, z, s in ((-.62, .14, .21), (.60, .20, .19), (.28, -.42, .24), (-.40, -.36, .20), (-.42, .62, .11), (.46, .66, .10)):
        stones(E, [(x * w, s * .25, z, s)], (.78, .78, .72), seed=int(abs(x) * 90) + k)
    bz, hb = d / 2 + .34, (.30, .36, .33)[k]
    prof = np.array([[0, .30, -.12], [.30, .33, .06], [.55, .31, hb - .06], [.70, .27, hb], [.82, .205, hb - .012], [.92, .16, hb - .05], [1, .0, hb - .075]])

    def hollow(u, v):
        a = u * TAU
        r_ = np.interp(v, prof[:, 0], prof[:, 1])
        P = np.stack([np.sin(a) * r_ * 1.18, np.interp(v, prof[:, 0], prof[:, 2]), bz + np.cos(a) * r_], 1)
        o = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
        return P + o * ((noise(P, 2.6, k + 3) * .06 + noise(P, 7, k + 4) * .02) * (v < .75))[:, None] + V(0, 1, 0) * (noise(P, 3, k + 6) * .03 * np.clip(v * 3, 0, 1))[:, None]
    E.grid(hollow, 24, 12, LICHEN, lambda u, v: (u * 1.5 + .2 * k, v * .5), tint=(1.0, 1.0, .95))
    q = E.parts[-1]
    if q['n'][-14:, 1].mean() + (q['n'] * (q['p'] - [0, 0, bz]) * [1, 0, 1]).sum() < 0:
        q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    a = np.linspace(0, TAU, 19)[:-1]
    E.add(np.vstack([[0, hb - .038, bz], np.stack([np.sin(a) * .205, 0 * a + hb - .038, bz + np.cos(a) * .17], 1)]), [[0, 1 + i, 1 + (i + 1) % 18] for i in range(18)], np.zeros((19, 2)) + .3, METAL, tint=(.10, .12, .13), N=np.tile([0, 1, 0], (19, 1)))
    damp(E, .9)
    if k == 1:
        for s, z in ((-1, .10), (1, -.05)):                                  # roots of the oak hold their stone
            limb(E, [[s * 1.25, -.1, z - .5], [s * .86, .16, z - .1], [s * .70, .48, z + .12], [s * .60, .95, z + .10], [s * .50, 1.25, z + .22]], [.12, .10, .075, .05, .012], 8, BARK, (.8, .76, .7), .7, .14, lobes=.05, seed=s + 2, moss=.8)
            limb(E, [[s * 1.1, -.1, z + .7], [s * .7, .10, z + .42], [s * .45, .30, z + .28], [s * .2, .34, z + .33]], [.08, .065, .045, .01], 7, BARK, (.8, .76, .7), .7, .14, seed=s + 5, moss=.8)
    return M, E


# way stone: half width at height y, twist at height y (the page uses the same numbers for the signs)
OB = dict(h=6.9, w0=.60, w1=.36, twist=1.35)


def obelisk():
    M, E = Mesh(240), Mesh(241)
    H, w0, w1, tw = OB['h'], OB['w0'], OB['w1'], OB['twist']

    def body(u, v):
        y = -.3 + (H + .3) * v
        t = np.clip(y / H, 0, 1)
        a = u * TAU
        c, s = np.cos(a), np.sin(a)
        k = (np.abs(c) ** 5 + np.abs(s) ** 5) ** (-1 / 5)                    # square with soft edges
        R = (w0 + (w1 - w0) * t ** .85 + .035 * np.sin(np.pi * t)) * k
        a2 = a + tw * t
        P = np.stack([np.sin(a2) * R, y, np.cos(a2) * R], 1)
        n = np.stack([np.sin(a2), 0 * a, np.cos(a2)], 1)
        e = noise(P, 1.5, 4) * .022 + noise(P, 5, 5) * .010 - .05 * np.clip(noise(P * [1, .6, 1], 1.1, 9) - .52, 0, 1) * (k > 1.08)
        return P + n * e[:, None]
    M.grid(body, 32, 44, LICHEN, lambda u, v: (u * 3, -v * 5.6), tint=(1.10, 1.12, 1.10))
    q = M.parts[-1]
    if (q['n'] * (q['p'] * [1, 0, 1])).sum() < 0:
        q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    q['n'][:45] = q['n'][-45:] = unit(q['n'][:45] + q['n'][-45:])
    # two leaves of stone close around the place where a light once hung
    for s in (-1, 1):
        t = np.linspace(0, 1, 7)
        a = tw + np.pi / 2 * 0 + (0 if s > 0 else np.pi)
        o, up = V(np.sin(a), 0, np.cos(a)), V(0, 1, 0)
        sd = np.cross(up, o)
        P = [o * x + up * (H - .15 + y) + sd * q_ * s for x, y, q_ in zip((.12, .26, .43, .49, .41, .22, .02), (0, .26, .62, 1.04, 1.46, 1.80, 2.05), (0, 0, .01, .03, .05, .05, .02))]
        P2, R2 = smoothed(P, (.28, .28, .27, .25, .20, .115, .015), .14)
        m, n = len(P2), 12
        an = np.linspace(0, TAU, n + 1)
        D = unit(np.gradient(P2, axis=0))
        Q = np.concatenate([P2[i] + np.outer(np.cos(an) * R2[i] * 1.25, sd) + np.outer(np.sin(an) * R2[i] * (.52 + .20 * np.abs(np.cos(an)) * 0), unit(np.cross(D[i], sd))) for i in range(m)])
        T = np.array([t_ for i in range(m - 1) for j in range(n) for t_ in ([i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1], [i * (n + 1) + j, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j])])
        N = normals(Q, T)
        c = np.repeat(P2, n + 1, 0)
        if (N * (Q - c)).sum() < 0:
            T, N = T[:, ::-1], -N
        M.add(Q, T, np.stack([np.tile(an / TAU, m), np.repeat(np.arange(m) * .1, n + 1)], 1), LICHEN, N=N, tint=(1.08, 1.10, 1.08))
    damp(M, 2.2)
    for k in range(8):                                                       # worn ring of steps, half sunk
        a = k / 8 * TAU + .2
        if k == 3:
            continue
        block(E, .92, .34, .55, np.sin(a) * 1.10, -.16 + .03 * np.sin(k * 5), np.cos(a) * 1.10, .85 + .2 * np.sin(k * 3), yaw=a, pitch=.05 * np.sin(k * 7), roll=.05 * np.cos(k * 4))
    for k in range(4):
        a = tw * 0 + k / 4 * TAU
        block(E, 1.22, .40, .40, np.sin(a) * .62, -.05, np.cos(a) * .62, .95, LICHEN, yaw=a)
    stones(E, [(np.sin(a) * r_, .02, np.cos(a) * r_, s) for a, r_, s in ((.4, 1.5, .16), (2.0, 1.45, .20), (3.4, 1.6, .14), (5.1, 1.42, .22))], seed=2)
    limb(E, [[1.5, -.1, .9], [.95, .22, .70], [.62, .62, .52], [.30, 1.2, .56], [-.10, 1.7, .52], [-.42, 2.3, .42]], [.085, .075, .06, .045, .03, .006], 7, BARK, (.75, .7, .64), .6, .14, seed=4, moss=.9)
    damp(E, .8)
    return M, E


def masonry(M, L, top, t, layer=CUT, tex=2.2, seed=0, st=.24, y0=-1.0, tint=1.0, batter=.08):
    """Old wall along x from 0 to L with a broken upper edge top(x); both faces and ends uneven."""
    nx, ny = int(L / st), int(3.8 / st)
    f = lambda x: np.asarray(top(x), float)
    for s in (-1, 1):
        def face(u, v, s=s):
            x = u * L
            h = f(x)
            y = y0 + (h - y0) * v
            q = np.stack([x, y, 0 * x + s * 3], 1)
            z = t / 2 + batter * np.clip(1 - y / 2.5, 0, 1) + noise(q, 1.5, seed) * .06 + noise(q, 4, seed + 2) * .025
            return np.stack([x, y, s * z], 1)
        M.grid(face, nx, ny, layer, lambda u, v: (u * L / tex + .3 * s, -(y0 + (f(u * L) - y0) * v) / tex), tint=np.array([.80, .84, .80]) * tint, flip=s < 0)
        q = M.parts[-1]
        if (q['n'][:, 2] * s).sum() < 0:
            q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    for x, s in ((0, -1), (L, 1)):
        h = float(f(np.array([x]))[0])
        for y in np.arange(-.3, h - .1, .34):
            block(M, .30, .32, t * 1.02, x - s * .12, y, 0, .85 + .2 * np.sin(y * 9 + x), layer, cham=.18)


def ragged(rng, L, base, size=.55):
    """Broken upper edge in steps of single stones."""
    n = max(2, int(round(L / size)))
    e = np.linspace(0, L, n + 1)
    h = np.array([base((e[i] + e[i + 1]) / 2) + rng.uniform(-.18, .14) for i in range(n)])
    return e, h, lambda x: h[np.clip(np.searchsorted(e, x, 'right') - 1, 0, n - 1)] - .10


def ruin_wall2():
    """6.5 m along x, highest in the middle."""
    M = Mesh(250)
    rng = np.random.default_rng(12)
    L, t = 6.5, .86
    e, h, f = ragged(rng, L, lambda x: 3.55 - 2.7 * (abs(x / L - .5) * 2) ** 1.25)
    M.push(-L / 2, 0, 0)
    masonry(M, L, f, t, seed=6, tint=.95)
    for i in range(len(h)):                                                  # what is left of each course on top
        w = e[i + 1] - e[i]
        for s in (-1, 1):
            block(M, w * .97, .34, t * .50, (e[i] + e[i + 1]) / 2, h[i] - .22, s * t * .245, rng.uniform(.78, 1.1), yaw=rng.normal(0, .03), roll=rng.normal(0, .03), cham=.2, wob=.03)
        if rng.random() < .45:
            block(M, w * .6, .22, t * .5, (e[i] + e[i + 1]) / 2, h[i] + .10, rng.uniform(-.1, .1), rng.uniform(.75, 1.0), yaw=rng.uniform(-.5, .5), cham=.22, wob=.03)
    M.pop()
    for k in range(9):
        block(M, rng.uniform(.3, .62), rng.uniform(.2, .34), rng.uniform(.28, .45), rng.uniform(-2.4, 3.0), -.09, rng.choice([-1, 1]) * rng.uniform(.72, 1.35), rng.uniform(.7, .95), yaw=rng.uniform(0, 3), roll=rng.uniform(-.35, .35), pitch=rng.uniform(-.3, .3), cham=.22, wob=.03)
    for x, s, sd in ((-1.3, 1, 3), (1.1, -1, 4)):                             # roots have come over the crown
        P = [[x - .7, -.1, s * 1.0], [x - .45, 1.0, s * .56], [x - .1, 2.2, s * .54], [x + .12, 3.0, s * .50], [x + .3, 3.45, 0], [x + .55, 2.9, -s * .52], [x + .5, 1.6, -s * .55], [x + .8, .3, -s * .62], [x + 1.1, -.1, -s * 1.0]]
        limb(M, P, [.12, .10, .085, .08, .075, .07, .055, .05, .03], 8, BARK, (.78, .73, .67), .7, .13, lobes=.05, seed=sd, moss=.9, seg=.3)
        limb(M, [P[2], [x + .3, 1.5, s * .54], [x + .55, .8, s * .57], [x + .5, .1, s * .66]], [.05, .042, .03, .012], 6, BARK, (.78, .73, .67), .7, .13, seed=sd + 9, moss=.9, seg=.35)
    return damp(M, 1.6)


def ruin_arch1():
    """The gate of the old road: one side stands with its spring, the other is broken off."""
    M = Mesh(255)
    rng = np.random.default_rng(14)
    R, pier = 2.25, 1.1
    for s in (-1, 1):
        x, H = s * R, 4.25 if s < 0 else 2.55
        block(M, 1.62, 1.0, 1.72, x, -.62, 0, .85, cham=.08)
        block(M, 1.34, .26, 1.44, x, .36, 0, .95, cham=.2)
        y, k = .62, 0
        while y < H - .05:
            h = min(rng.uniform(.38, .56), H - y)
            if k % 2:
                for q in (-1, 1):
                    block(M, pier * .5, h * .99, pier + rng.uniform(-.04, .04), x + q * pier * .25, y, rng.uniform(-.015, .015), rng.uniform(.82, 1.12), cham=.10)
            else:
                for q in (-1, 1):
                    block(M, pier + rng.uniform(-.04, .04), h * .99, pier * .5, x + rng.uniform(-.015, .015), y, q * pier * .25, rng.uniform(.82, 1.12), cham=.10)
            y, k = y + h, k + 1
        if s < 0:
            block(M, 1.40, .28, 1.40, x, H, 0, .98, cham=.25)
            for j in (0, 1):                                                 # a leaf of stone under the spring, both faces
                z = (1 if j else -1) * .60
                limb(M, [[x + .10, H - 1.15, z * .97], [x + .05, H - .70, z * 1.07], [x + .16, H - .25, z * 1.10], [x + .36, H + .02, z * 1.12]], [.02, .11, .10, .02], 8, LICHEN, (1.05, 1.05, 1.0), .9, .04, seg=.15)
        else:
            for q in range(5):
                block(M, rng.uniform(.25, .5), rng.uniform(.12, .3), rng.uniform(.25, .5), x + rng.uniform(-.28, .28), H - .06, rng.uniform(-.3, .3), rng.uniform(.75, 1), yaw=rng.uniform(0, 3), roll=rng.uniform(-.25, .25), cham=.25, wob=.03)
    n, y0 = 13, 4.53
    for k in range(n):
        a = (k + .5) / n * np.pi
        if a < np.pi * .50:
            continue
        for q in (-1, 1):
            M.push(np.cos(a) * R, y0 + np.sin(a) * R, q * .265, 0, 0, a - np.pi / 2)
            w = np.pi * R / n
            M.box(w * rng.uniform(.96, 1.0), .66 + rng.uniform(-.04, .06), .53, 0, -.33, 0, CUT, wob=.02, cham=.11, seg=.3, tint=np.ones(3) * rng.uniform(.82, 1.1), tex=1.5)
            M.pop()
    for k, (x, z, w, h, d) in enumerate(((3.6, .5, .62, .36, .50), (3.2, 1.25, .5, .34, .42), (4.0, -.55, .58, .32, .5), (2.4, 1.1, .40, .28, .36), (3.5, -1.2, .48, .3, .4), (1.2, -.95, .36, .24, .3), (3.0, -.9, .3, .2, .3))):
        block(M, w, h, d, x, -.08, z, rng.uniform(.72, .95), yaw=rng.uniform(0, 3), roll=rng.uniform(-.3, .3), pitch=rng.uniform(-.25, .25), cham=.18, wob=.03)
    T = (.80, .75, .69)                                                       # a root has taken the standing side; it alone still holds the spring
    limb(M, [[-3.9, -.15, .9], [-3.15, .45, .75], [-2.75, 1.5, .70], [-2.35, 2.7, .72], [-2.85, 3.8, .66], [-2.95, 4.7, .45], [-2.35, 5.7, .15], [-1.45, 6.75, -.05], [-.55, 7.12, .10], [.12, 6.75, .22], [.42, 6.0, .20], [.52, 5.2, .22]], [.20, .17, .15, .14, .125, .12, .11, .10, .09, .07, .045, .008], 9, BARK, T, .8, .13, lobes=.06, seed=5, moss=.9, seg=.28)
    limb(M, [[-1.4, -.12, -1.1], [-1.75, .5, -.75], [-2.2, 1.7, -.66], [-2.0, 2.9, -.70], [-2.55, 4.0, -.72], [-2.4, 5.3, -.45], [-1.5, 6.4, -.42], [-.6, 6.6, -.52], [-.2, 5.9, -.50]], [.14, .13, .11, .10, .09, .08, .07, .045, .008], 8, BARK, T, .8, .13, lobes=.05, seed=8, moss=.9, seg=.3)
    for x, y, z, l in ((-.1, 6.8, .2, 1.1), (-.75, 6.4, -.4, .9), (-1.2, 6.2, .1, .8), (.2, 6.5, .2, .7)):
        limb(M, [[x, y, z], [x + .05, y - l * .5, z + .03], [x - .02, y - l, z]], [.022, .015, .004], 5, BARK, T, .5, .1, seed=int(l * 9), seg=.3)
    return damp(M, 1.6)


def gate_wall(k):
    """2.4 m of the wall beside the root gate, along +z from 0, 3.6 m high."""
    M = Mesh(260 + k)
    rng = np.random.default_rng(16 + k)
    L = 2.4
    M.push(0, 0, 0, -np.pi / 2)
    e, h, f = ragged(rng, L, lambda x: 3.62, .60)
    nb = len(M.parts)
    masonry(M, L, lambda x: f(x) * 0 + 3.45 + 0 * x, .82, seed=k * 5 + 3, st=.30, tint=.92)
    M.parts = M.parts[:nb + 2]                                                # the ends touch the next piece
    for q in M.parts:                                                         # pieces meet without a step
        x = q['p'][:, 2]
        edge = np.clip(np.minimum(x, L - x) / .4, 0, 1)
        s = np.sign(q['p'][:, 0])
        if (q['n'][:, 0] * s).sum() < 0:
            q['t'], q['n'] = q['t'][:, ::-1], -q['n']
        q['p'][:, 0] = q['p'][:, 0] * edge + s * (.41 + .08 * np.clip(1 - q['p'][:, 1] / 2.5, 0, 1)) * (1 - edge)
    for i in range(len(h)):
        if rng.random() < .12:
            continue
        w = e[i + 1] - e[i]
        block(M, w * .97, .30, .98, (e[i] + e[i + 1]) / 2, h[i] - .27, 0, rng.uniform(.75, 1.05), yaw=rng.normal(0, .02), cham=.22, wob=.035)
    M.pop()
    if k != 1:                                                                # a root of the gate runs over it
        z = .5 + .4 * k
        for s in (1, -1):
            limb(M, [[s * 1.1, -.12, z - .8], [s * .66, .55, z - .4], [s * .50, 1.6, z], [s * .52, 2.7, z + .5], [s * .47, 3.45, z + .75], [0, 3.85, z + .95]], [.13, .11, .095, .085, .08, .075], 8, BARK, (.78, .73, .67), .8, .13, lobes=.05, seed=k + 3 + s, moss=.9, seg=.35)
        limb(M, [[.51, 1.9, z + .1], [.52, 1.35, z + .55], [.55, .7, z + .75], [.6, .05, z + 1.1]], [.055, .045, .03, .01], 6, BARK, (.78, .73, .67), .8, .13, seed=k + 13, moss=.9, seg=.4)
    stones(M, [(s * rng.uniform(.6, .95), .0, rng.uniform(.2, 2.2), rng.uniform(.13, .26)) for s in (-1, 1, 1)], seed=k)
    return damp(M, 1.8)


def pillar2():
    """Broken pillar of the way, 2.4 m, its upper drums beside it (model of world_village.py)."""
    import world_village as wv
    q = wv.pillar(0, 0).done()
    M = Mesh(265)
    M.add(q['p'], q['t'], q['uv'], 0, N=q['n'], col=q['c'] * .92)
    M.parts[-1]['l'] = q['l'].copy()
    limb(M, [[-.9, -.1, .7], [-.55, .35, .52], [-.10, .9, .53], [.35, 1.5, .38], [.48, 2.0, .05], [.36, 2.5, -.18]], [.08, .07, .055, .045, .03, .006], 7, BARK, (.78, .73, .67), .7, .13, seed=6, moss=.9)
    return damp(M, 1.4)


# ------------------------------------------------------------------ root gate: what stands

def rootgate():
    """Two old trunks, each a bundle of roots that has grown over the way and into the other. Passage 4.6 m wide, 4 m high."""
    M, F = Mesh(270), Mesh(271)
    rng = np.random.default_rng(77)
    T = np.array([.86, .80, .74])
    for s in (-1, 1):
        # heart: closes what the strands leave open
        limb(M, [[s * 3.55, -.5, 0], [s * 3.45, .8, .04], [s * 3.30, 2.2, .06], [s * 3.10, 3.4, -.04], [s * 2.55, 4.6, -.06], [s * 1.50, 5.20, s * .08], [s * .2, 5.45, s * .20], [-s * 1.2, 5.22, s * .30], [-s * 2.2, 4.75, s * .42], [-s * 3.0, 3.9, s * .50]], [1.05, .84, .70, .62, .50, .42, .36, .28, .20, .05], 16, BARK, T * .72, 1.1, .16, lobes=.07, seed=4 + s, moss=.7, seg=.32)
        n = 13
        for k in range(n):                                                    # strands winding up round it
            a0 = k / n * TAU + rng.uniform(-.2, .2)
            turn = rng.uniform(.7, 1.5) * (1 if k % 3 else -1)
            r0 = rng.uniform(.13, .25)
            end = rng.uniform(.72, 1.08)
            foot = rng.uniform(1.45, 2.15)
            fx, fz = np.sin(a0) * foot, np.cos(a0) * foot
            if (s * fx) < -.95:                                               # nothing in the way
                fx = -s * .95
                fz *= 1.25
            pts, rad = [[s * 3.5 + fx, -.35, fz], [s * 3.5 + fx * .74, .10, fz * .76]], [r0 * .62, r0 * .95]
            for t in np.linspace(.08, end, 8):
                y = t * 5.3
                c = V(s * np.interp(y, [0, 2.2, 3.4, 4.6, 5.25, 5.5], [3.5, 3.30, 3.10, 2.55, 1.50, .2]), y, 0)
                R = np.interp(y, [0, .8, 2.2, 3.4, 4.6, 5.3], [.98, .84, .72, .64, .52, .36])
                a = a0 + turn * t
                nx, nz = np.sin(a) * R, np.cos(a) * R
                if y > 3.6:                                                    # the bundle bends over: its cross-section tips with it
                    b = np.clip((y - 3.6) / 1.6, 0, 1) * 1.2
                    p = c + V(nx * np.cos(b), abs(nx) * 0 + nx * s * np.sin(b), nz)
                else:
                    p = c + V(nx, 0, nz)
                p[0] = s * max(s * p[0], 2.42) if y < 3.75 else p[0]
                pts.append(p + rng.normal(0, .035, 3))
                rad.append(r0 * np.interp(t, [0, .5, 1], [1.05, .85, .55]))
            if end > .85:                                                      # goes over to the other side
                pts.append([-s * rng.uniform(.5, 1.5), rng.uniform(4.75, 5.35), rng.uniform(-.35, .35)])
                pts.append([-s * rng.uniform(1.7, 2.6), rng.uniform(4.0, 4.7), rng.uniform(-.5, .5)])
                rad += [r0 * .42, .02]
            limb(M, pts, rad, 9, BARK if k % 4 else FIRBARK, T * rng.uniform(.75, 1.15), .85, .13, lobes=.06, seed=k + 20 * (s + 1), moss=.85, seg=.30)
        for k, (z, y1) in enumerate(((-.75, 2.9), (.72, 3.2), (.05, 3.75), (-.35, 1.6))):   # arms into the wall beside it
            limb(M, [[s * 3.5, y1 - .6, z * .5], [s * 4.1, y1 - .1, z * .8], [s * 4.9, y1 + .15, z * .72], [s * 5.8, y1 - .35, z * .75], [s * 6.5, y1 - 1.2, z * .85]], [.20, .17, .14, .10, .02], 8, BARK, T * rng.uniform(.8, 1.1), .85, .13, lobes=.05, seed=k + 70, moss=.85, seg=.32)
        # the crown broke off long ago
        c = V(s * 3.35, 3.6, .1)
        limb(M, [c, c + V(s * .50, .9, .25), c + V(s * .80, 1.6, .35), c + V(s * .85, 2.15, .15)], [.46, .40, .33, .28], 12, BARK, T * .9, 1.0, .16, lobes=.07, seed=80 + s, moss=.8, seg=.28)
        e = c + V(s * .85, 2.15, .15)
        for k in range(13):                                                     # splinters
            a = k / 13 * TAU * 2
            p = e + V(np.sin(a), 0, np.cos(a)) * (.24 if k < 7 else .12) - V(0, .10, 0)
            M.beam(p, p + V(np.sin(a) * .03, rng.uniform(.12, .62), np.cos(a) * .03), .12, .07, WOOD, tint=(1.1, .95, .8), seg=.3, taper=.15, caps=False)
        limb(M, [c + V(s * .55, 1.1, .3), c + V(s * 1.05, 1.35, .7), c + V(s * 1.35, 1.8, 1.0)], [.16, .12, .085], 8, BARK, T * .9, .8, .13, seed=90 + s, moss=.6, cut=True)
        for k in range(5):                                                     # thin roots over the ground
            a = rng.uniform(0, TAU)
            d = V(np.sin(a), 0, np.cos(a))
            if s * d[0] < -.35:
                d[0] = -d[0]
            p = V(s * 3.5, 0, 0) + d * 1.3
            limb(M, [p + V(0, .16, 0), p + d * .6 + V(.1, .05, 0), p + d * 1.2 + V(0, .03, .12), p + d * 1.9 + V(.05, -.10, -.05)], [.09, .07, .05, .015], 6, BARK, T * .85, .7, .14, seed=k + 100, moss=.85, seg=.35)
        for (y, z, sz, n_) in ((1.15, -.80, .15, 3), (2.35, -.66, .12, 3), (1.7, .78, .14, 3), (3.3, -.60, .10, 2), (.7, .92, .12, 2)):
            x = s * np.interp(y, [0, 2.2, 3.4], [3.35, 3.05, 2.85])
            fungi(F, [x, y, z * 1.10], [-s * .5, 0, np.sign(z)], sz, int(y * 31) + s, n_)
    for k in range(26):                                                        # hanging ends under the arch
        x = rng.uniform(-2.2, 2.2)
        y = np.interp(abs(x), [0, 1.5, 2.6], [5.15, 4.85, 4.2])
        z, l = rng.uniform(-.42, .42), rng.uniform(.30, .95) * (1 if y > 4.6 else .5)
        limb(F, [[x, y + .1, z], [x + rng.uniform(-.08, .08), y - l * .5, z + rng.uniform(-.08, .08)], [x + rng.uniform(-.14, .14), y - l, z + rng.uniform(-.1, .1)]], [.026, .016, .003], 5, BARK, T * .9, .4, .1, seed=k, seg=.28)
    for q in M.parts:                                                          # moss and wet from below
        p = q['p']
        k = np.clip(1.15 - p[:, 1:2] / 1.4, 0, 1) * np.clip(.4 + noise(p, 1.4, 6)[:, None], 0, 1)
        q['c'] = q['c'] * (1 - k * np.array([.40, .05, .55]))
    return M, F


# ------------------------------------------------------------------ the poachers

def tent():
    """Canvas over a ridge pole, 2.8 × 3.4 m, open towards +z."""
    M = Mesh(280)
    rng = np.random.default_rng(18)
    w, L, h = 2.8, 3.4, 2.0

    def side(s):
        def f(u, v):
            z = (u - .5) * (L + .25)
            sag = .11 * np.sin(np.clip(u, 0, 1) * np.pi) + .02 * np.sin(u * 19)
            x = (w / 2 + .12) * v + .03
            y = (h - sag * (1 - v * .6)) * (1 - v) + .02
            P = np.stack([s * x, y, z], 1)
            n = unit(V(s * h, w / 2, 0))
            belly = -.13 * np.sin(v * np.pi) * (.55 + .45 * np.abs(np.sin(u * np.pi * 2.0 + .4)))
            P = P + n * (belly + .025 * noise(P * [1, 1, 2.5], 2.4, 3 + s))[:, None]
            P[:, 1] = np.maximum(P[:, 1], .015 + .02 * np.sin(z * 8))
            return P
        return f
    for s in (-1, 1):
        cloth(M, side(s), 20, 12, (.50, .50, .44), 1.6)
    cloth(M, lambda u, v: np.stack([(u - .5) * w * 1.02 * (1 - v), h * v * .97 + .01, -L / 2 - .04 - .10 * np.sin(v * np.pi) + .05 * np.sin(u * 11) * (1 - v)], 1), 8, 8, (.44, .44, .39), 1.2)
    for s, o in ((-1, .55), (1, .95)):                                        # flaps, tied back
        def flap(u, v, s=s, o=o):
            e = (1 - v) * w / 2 * .98
            x = e * (1 - u * (.42 if o < .8 else .16) * (1 - .5 * v))
            return np.stack([s * x, h * v * .95 + .02, L / 2 + .03 + np.sin(u * 3) * .10 * o * (1 - v) + .04 * np.sin(u * 13 + v * 5) * (1 - v)], 1)
        cloth(M, flap, 7, 8, (.48, .48, .42), 1.1)
    for z in (-L / 2 - .02, L / 2 + .10):                                     # forked sticks
        limb(M, [[.05, -.3, z], [.02, 1.0, z + .02], [0, h - .04, z]], [.05, .045, .04], 7, PINEBARK, WETWOOD, .6, .1, cut=True)
        for s in (-1, 1):
            limb(M, [[0, h - .12, z], [s * .07, h + .05, z], [s * .11, h + .22, z]], [.034, .03, .024], 6, PINEBARK, WETWOOD, .6, .1, cut=True)
    limb(M, [[0, h + .035, -L / 2 - .32], [.01, h - .03, 0], [0, h + .04, L / 2 + .42]], [.045, .042, .036], 7, PINEBARK, WETWOOD, .6, .1, cut=True)
    for s in (-1, 1):
        for z in (-L / 2 - .02, 0, L / 2 + .08):
            a, b = V(s * (w / 2 * .55 if z == 0 else .06), (h * .44 if z == 0 else h), z), V(s * (w / 2 + .75), .05, z + np.sign(z) * .5)
            t = np.linspace(0, 1, 7)[:, None]
            tube(M, a + (b - a) * t - V(0, .07, 0) * np.sin(t * np.pi), .010, 4, THATCH, (1.2, 1.0, .75))
            limb(M, [b + V(-s * .05, .12, 0), b + V(s * .04, -.15, 0)], [.022, .012], 5, WOOD, GREYWOOD, .5, .05, cut=True)
    M.quad([-1.2, .02, 1.6], [1.2, .02, 1.6], [1.2, .02, -1.65], [-1.2, .02, -1.65], FIRBARK, uv=((0, 0), (2, 0), (2, 3), (0, 3)), tint=(.40, .34, .28))
    for x, z, yaw, tint in ((-.55, -.35, .08, (.55, .42, .32)), (.60, -.45, -.12, (.42, .44, .48))):                         # two beds
        M.push(x, .05, z, yaw)
        for flip in (False,):
            M.grid(lambda u, v: np.stack([(u - .5) * .78, .13 * (1 - (2 * u - 1) ** 4) * (1 - (2 * v - 1) ** 10) + .025 * noise(np.stack([u * 4, v * 9, u * 0], 1), 1, 5), (v - .5) * 1.9], 1), 8, 12, SCAN, lambda u, v: (.52 + u * .4, .52 + v * .45), tint=tint, flip=True)
        q = M.parts[-1]
        if q['n'][:, 1].mean() < 0:
            q['t'], q['n'] = q['t'][:, ::-1], -q['n']
        M.pop()
    sack(M, .95, .02, .95, .22, 3, (.55, .48, .40), .4)
    stones(M, [(s * (w / 2 + .12), .02, z, .10) for s in (-1, 1) for z in (-1.3, -.5, .45, 1.35)], (.7, .7, .66), seed=5)
    # drying line of cord snares over the front, a rolled net
    tube(M, np.stack([-1.65 + .03 * np.sin(np.linspace(0, 6, 9)), np.linspace(.12, .14, 9), np.linspace(.2, 1.3, 9)], 1), [.03, .10, .13, .14, .13, .14, .13, .10, .03], 8, THATCH, (.72, .66, .52))
    return M


def cage():
    """Iron cage for large game, 1.7 m square, its door open; the hoist it was lowered from stands over it."""
    M = Mesh(285)
    rng = np.random.default_rng(19)
    s, h, T = .85, 2.05, np.array(RUSTY) * .9
    for y in (.05, 1.05, h):
        for k in range(4):
            if k == 0 and y == 1.05:
                continue
            M.push(yaw=k * np.pi / 2)
            iron(M, [V(-s - .02, y, s), V(s + .02, y, s)], .055, .05, tint=T, seg=.6, wob=.006)
            M.pop()
    for k in range(4):
        M.push(yaw=k * np.pi / 2)
        iron(M, [V(-s, 0, s), V(-s, h + .03, s)], .07, .07, tint=T, seg=.7, wob=.004)
        for i in range(1, 8):
            x = -s + i * s / 4
            if k == 0 and abs(x) < .5:
                continue
            bend = rng.normal(0, .012) + (.10 if (k, i) == (1, 4) else 0)
            tube(M, [[x, .05, s], [x + bend, h * .5, s + bend], [x, h, s]], .014, 6, tint=T * rng.uniform(.85, 1.15))
        M.pop()
    for x in np.linspace(-s, s, 8)[1:-1]:
        tube(M, [[x, h, -s], [x, h + .01, s]], .014, 6, tint=T)
    for i in range(6):
        M.beam([-s + .05, .075, -s + .16 + i * .275], [s - .05, .075, -s + .16 + i * .275], .25, .04, PLANK, tint=np.array([.55, .55, .55]) * rng.uniform(.8, 1.1), seg=.6, wob=.006)
    M.push(-.50, 0, s + .03, -1.05)                                           # door
    for y in (.12, .75, 1.38):
        iron(M, [V(0, y, 0), V(.98, y, 0)], .045, .02, tint=T)
    for x in (0, .24, .49, .74, .98):
        tube(M, [[x, .08, 0], [x, 1.42, 0]], .015, 6, tint=T)
    M.box(.14, .16, .05, .92, .68, .03, METAL, tint=IRON, cham=.15)
    M.pop()
    iron(M, [V(-.52, 1.46, s), V(.52, 1.46, s)], .05, .045, tint=T)
    top = V(0, h + .62, 0)
    for a in range(4):
        q = V(np.sin(a * np.pi / 2 + .785) * s * 1.38, h, np.cos(a * np.pi / 2 + .785) * s * 1.38)
        tube(M, [q, q * V(.5, 1, .5) + V(0, .26, 0), top], .016, 6, tint=T)
    ring = lambda c, yaw, r, th: tube(M, np.stack([c[0] + np.cos(b_) * r * .62 * np.cos(yaw), c[1] + np.sin(b_) * r, c[2] + np.cos(b_) * r * .62 * np.sin(yaw)], 1), th, 5, tint=T, closed=True)
    b_ = np.linspace(0, TAU, 9)[:-1]
    peak = 4.35
    n = int((peak - .25 - top[1]) / .125)
    for k in range(n):
        ring(top + V(.012 * np.sin(k), .04 + k * .125, 0), k * np.pi / 2 + .2, .085, .013)
    for k in range(3):                                                         # three poles, bound at the top
        a = k / 3 * TAU + .55
        d = V(np.sin(a), 0, np.cos(a))
        limb(M, [d * 1.62 + V(0, -.25, 0), d * .80 + V(0, peak * .52, 0), -d * .22 + V(0, peak + .45, 0)], [.085, .078, .055], 8, PINEBARK, WETWOOD, .7, .08, seed=k, cut=True, moss=.5, seg=.5)
    for y in (peak - .13, peak - .08, peak - .03, peak + .02):
        a = np.linspace(0, TAU, 13)[:-1]
        tube(M, np.stack([np.sin(a) * .135, y + .02 * np.sin(a * 3), np.cos(a) * .135], 1), .016, 5, THATCH, (1.0, .85, .6), closed=True)
    stones(M, [(1.3, .0, .5, .16), (-1.2, .0, -.7, .19), (.4, 0, -1.25, .13)], seed=1)
    return M


# ------------------------------------------------------------------ resin

def resin(v):
    """Stump of a young tree that broke in a storm, knee high; resin has run from the wound. Bark and resin are parts of their own."""
    M, A = Mesh(290 + v), Mesh(295 + v)
    rng = np.random.default_rng(60 + v)
    T, lay = np.array((.82, .76, .70) if v == 0 else (.74, .74, .70)), PINEBARK if v == 0 else BARK
    r, h, n, m = (.19, .46, 26, 11) if v == 0 else (.22, .38, 26, 10)
    torn = lambda a: h + .15 * np.cos(a - 2.6) + .05 * np.sin(a * 5 + v) + .035 * np.sin(a * 9 + 2)            # higher on the side that held longest
    flare = lambda a: .5 + .5 * np.cos(a * 5 + v + .5 * np.sin(a * 2))

    def R(a, y):
        k = np.exp(-np.clip(y, 0, None) / .11)
        return r * (1 + .05 * np.sin(a * 3 + 1) + .035 * np.sin(a * 7 + y * 6)) + k * (.05 + .17 * flare(a) ** 2)

    def bark(u, w):
        a = u * TAU
        y = -.12 + (torn(a) + .12) * w
        q = R(a, y) + .012 * noise(np.stack([np.sin(a), y * 2, np.cos(a)], 1), 6, v)
        return np.stack([np.sin(a) * q, y, np.cos(a) * q], 1)
    M.grid(bark, n, m, lay, lambda u, w: (u * 2, w * .9), tint=T)
    q = M.parts[-1]
    if (q['n'] * (q['p'] * [1, 0, 1])).sum() < 0:
        q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    q['n'][:m + 1] = q['n'][-m - 1:] = unit(q['n'][:m + 1] + q['n'][-m - 1:])

    def wound(u, w):                                                          # raw wood, sunk and fibrous
        a = u * TAU
        q = R(a, torn(a)) * (1 - w)
        y = torn(a) * (1 - w) + (h - .05) * w - .03 * np.sin(w * np.pi) + .03 * np.sin(a * 11 + w * 9) * w * (1 - w) * 4
        return np.stack([np.sin(a) * q, y, np.cos(a) * q], 1)
    M.grid(wound, n, 4, WOOD, lambda u, w: (np.sin(u * TAU) * (1 - w) * .4, np.cos(u * TAU) * (1 - w) * .4), tint=(1.30, 1.05, .78))
    q = M.parts[-1]
    if q['n'][:, 1].sum() < 0:
        q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    for k in range(20):                                                       # splinters, longest where it held
        a = 2.6 + rng.normal(0, .75) if k < 14 else rng.uniform(0, TAU)
        d = rng.uniform(.45, .93)
        p = np.array([np.sin(a) * r * d, torn(a) - .10, np.cos(a) * r * d])
        M.beam(p, p + V(rng.normal(0, .015), rng.uniform(.10, .30) if k < 14 else rng.uniform(.08, .15), rng.normal(0, .015)), rng.uniform(.03, .065), rng.uniform(.012, .022), WOOD, tint=np.array([1.35, 1.10, .82]) * rng.uniform(.55, 1), seg=.2, taper=.15, caps=False)
    for k in range(5):                                                        # roots go into the ground
        a = (k * TAU - v) / 5 + rng.normal(0, .08)
        o = V(np.sin(a), 0, np.cos(a))
        limb(M, [o * r * .9 + V(0, .10, 0), o * (r + .16) + V(0, .035, 0), o * (r + .36) + V(.04, -.01, .03), o * (r + .60) + V(.07, -.10, -.03)], [.075, .055, .035, .012], 8, lay, T * .95, .6, .14, seed=k, moss=.8, seg=.12)
    for k in range(26):                                                       # beads along the wound, runs down the bark
        a = rng.uniform(0, TAU) if k % 4 else rng.uniform(1.6, 3.6)
        y = torn(np.array(a)) - rng.uniform(.0, .06) - (rng.uniform(.03, .22) if k % 2 else 0)
        f = V(np.sin(a), 0, np.cos(a))
        c = f * (R(np.array(a), y) + .004) + V(0, y, 0)
        s_ = rng.uniform(.016, .032) * (1.5 if k < 5 else 1)
        run = 1 + 1.8 * (k % 3) * rng.uniform(.5, 1)

        def drop(u, w, c=c, f=f, s_=s_, run=run):
            a_, b = u * TAU, (w - .5) * np.pi
            x, y_, z = np.cos(b) * np.sin(a_), np.sin(b), np.cos(b) * np.cos(a_)
            up = np.where(y_ > 0, y_ * run, y_ * 1.1)
            thin = np.where(y_ > 0, 1 - .55 * y_, 1)
            return c + np.outer(x * s_ * thin, np.cross([0, 1, 0], f)) + np.outer(up * s_, [0, 1, 0]) + np.outer(z * s_ * .75 * thin, f)
        A.grid(drop, 8, 6, PLASTER, lambda u, w: (u * .1, w * .1), tint=np.array(AMBER) * rng.uniform(.8, 1.02), wind=rng.uniform(.62, 1))
        q = A.parts[-1]
        if (q['n'] * (q['p'] - q['p'].mean(0))).sum() < 0:
            q['t'], q['n'] = q['t'][:, ::-1], -q['n']
        q['n'][:7] = q['n'][-7:] = unit(q['n'][:7] + q['n'][-7:])
    return M, A


# ------------------------------------------------------------------

def things():
    """name → (what builds it, reach of the occlusion, ground takes part)"""
    t = {'kiln0': (lambda: kiln(0), .8, 1), 'kiln1': (lambda: kiln(1), .7, 1), 'hut2': (hut2, 1.1, 1), 'cart_coal': (cart_coal, .9, 1), 'cart_lost': (cart_lost, .9, 1),
         'obelisk': (obelisk, 1.0, 1), 'arch1': (ruin_arch1, 1.1, 1), 'rwall2': (ruin_wall2, 1.1, 1), 'pillar0': (pillar2, .9, 1), 'rootgate': (rootgate, .9, 1), 'tent': (tent, 1.0, 1), 'cage': (cage, .6, 1)}
    for k in range(3):
        t[f'shrine{k}'] = (lambda k=k: shrine(k), .7, 1)
        t[f'gwall{k}'] = (lambda k=k: gate_wall(k), 1.0, 1)
    for v in (0, 1):
        t[f'resin{v}'] = (lambda v=v: resin(v), .3, 1)
    return t


SECOND = dict(shrine='more', obelisk='more', rootgate='fine', resin='drops')


def finish(name, fn, dist, floor):
    r = fn()
    out = {}
    first, *rest = r if isinstance(r, tuple) else (r,)
    whole = [first, *rest]
    for M, end in zip(whole, ('', '_' + next((v for k, v in SECOND.items() if name.startswith(k)), 'more'))):
        for q in M.parts:
            q['c'] = np.clip(q['c'], 0, 1.99)
            bad = np.linalg.norm(q['n'], axis=1) < .5
            if bad.any():
                q['n'][bad] = unit(q['p'][bad] - q['p'].mean(0) + 1e-5)
        m = M.done()
        if name.startswith('cart'):                                          # there the value counted wheels
            m['w'][:] = 0
        keep = m['w'].copy()
        lit = m['w'] > 0
        c = m['c'].copy()
        if end not in ('_drops',):
            m = bake_ao(m, dist, bool(floor), .9, 24)
        m['c'][lit] = c[lit]
        m['w'] = keep
        out[name + end] = dict(solid=m)
    return out


if __name__ == '__main__':
    os.makedirs(wc.WORK, exist_ok=True)
    os.makedirs(TARGET, exist_ok=True)
    want, meshes = sys.argv[1:], {}
    for n, (fn, dist, floor) in things().items():
        store = wc.WORK + 't2_' + n + '.pkl'
        if not os.path.exists(store) or 'all' in want or any(n.startswith(w) for w in want):
            pickle.dump(finish(n, fn, dist, floor), open(store, 'wb'))
            print('built', n, {k: len(v['solid']['t']) for k, v in pickle.load(open(store, 'rb')).items()}, flush=True)
        meshes.update(pickle.load(open(store, 'rb')))
    st = write_glb(TARGET + 'things2.glb', meshes, dict(info=dict(obelisk=OB)))
    print('triangles', sum(v['solid'][0] for v in st.values()), 'bytes', os.path.getsize(TARGET + 'things2.glb'))
