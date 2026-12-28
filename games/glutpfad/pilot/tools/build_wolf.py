#!/usr/bin/env python3
"""build_wolf - the wolves of chapter 2: Fahlwolf (pack) and Grauzahn, der Rudelvater. Own sculpture, no scans, no foreign meshes.

  . env.sh;  $PY pilot/tools/build_wolf.py fahlwolf|grauzahn [--out dir] [--shape|--thin]

The animal is a distance field: bones and muscles as tapered capsules and lofts that melt into each other (Field), turned into a mesh
by surface nets, cut into UV pieces, thinned out, painted per texel from its own place on the body (coat pattern, hair by following
the lie of the coat through noise) and covered with locks of fur that grow along the same flow. Runtime: pilot/src/realBeast.js.
Axes: metres, +Y up, facing +Z, the animal's left is +X; same size as the game's figure (its own scale comes on top).
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *

WHO = next((a for a in sys.argv[1:] if not a.startswith('-')), 'fahlwolf')
OUT = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else WORK
BOSS = WHO == 'grauzahn'

# ---- distance field -------------------------------------------------------------------------------------------------------


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


def smax(a, b, k):
    return -smin(-a, -b, k)


def spline(xs, ys, x):
    """Catmull-Rom through keys, clamped at the ends. ys (n, c)."""
    xs, ys, x = np.asarray(xs, float), np.asarray(ys, float), np.asarray(x, float)
    ys = ys.reshape(len(xs), -1)
    i = np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2)
    t = np.clip((x - xs[i]) / (xs[i + 1] - xs[i]), 0, 1)[..., None]
    m = np.gradient(ys, xs, axis=0)
    d = (xs[i + 1] - xs[i])[..., None]
    a, b, ma, mb = ys[i], ys[i + 1], m[i] * d, m[i + 1] * d
    t2, t3 = t * t, t * t * t
    return a * (2 * t3 - 3 * t2 + 1) + ma * (t3 - 2 * t2 + t) + b * (3 * t2 - 2 * t3) + mb * (t3 - t2)


class Field:
    """List of soft shapes. Sided shapes are given for the left (+X) and mirrored."""
    def __init__(self):
        self.items = []

    def cone(self, a, b, ra, rb, k=.03, flat=None, bones=None, sub=False, sides=True):
        a, b = V(*a), V(*b)

        def f(p):
            if flat is not None:                       # flattened across an axis: (axis, factor)
                ax, s = norm(V(*flat[0])), flat[1]
                q = p - a
                q = q + ax * ((q @ ax) * (1 / s - 1))[:, None]
                d = b - a
                d = d + ax * ((d @ ax) * (1 / s - 1))
            else:
                q, d = p - a, b - a
            t = np.clip((q @ d) / max(d @ d, 1e-12), 0, 1)
            return np.linalg.norm(q - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)
        r = max(ra, rb) * (1 if flat is None else 1.02) + k + .01
        self.items.append((f, k, bones, sub, sides, np.minimum(a, b) - r, np.maximum(a, b) + r, (a, b)))
        return self

    def ball(self, c, r, k=.02, rot=None, bones=None, sub=False, sides=True):
        c, r = V(*c), np.broadcast_to(np.asarray(r, float), (3,))
        R = euler_yxz(*np.radians(rot)) if rot is not None else np.eye(3)

        def f(p):
            q = (p - c) @ R / r
            l = np.linalg.norm(q, axis=1)
            g = np.linalg.norm(q / r, axis=1)
            return np.where(g > 1e-6, l * (l - 1) / np.maximum(g, 1e-6), -r.min())
        m = r.max() + k + .01
        self.items.append((f, k, bones, sub, sides, c - m, c + m, (c, c)))
        return self

    def loft(self, zs, keys, n=2.0, k=.03, bones=None, sub=False):
        """Cross sections along z: keys (centre y, half width, up, down). Both sides at once."""
        zs, keys = np.asarray(zs, float), np.asarray(keys, float)

        def f(p):
            z = np.clip(p[:, 2], zs[0], zs[-1])
            c = spline(zs, keys, z)
            y, x = p[:, 1] - c[:, 0], np.abs(p[:, 0])
            ry = np.maximum(np.where(y > 0, c[:, 2], c[:, 3]), 1e-3)
            rx = np.maximum(c[:, 1], 1e-3)
            g = ((x / rx) ** n + (np.abs(y) / ry) ** n) ** (1 / n)
            rr = np.hypot(x, y) / np.maximum(g, 1e-6)
            d = (g - 1) * np.where(g > .05, rr, np.minimum(rx, ry)) * .9
            dz = np.abs(p[:, 2] - z)
            return np.where(d > 0, np.hypot(d, dz), np.maximum(d, 0) + np.where(dz > 0, dz, d))
        lo = V(-keys[:, 1].max(), (keys[:, 0] - keys[:, 3]).min(), zs[0]) - k - .01
        hi = V(keys[:, 1].max(), (keys[:, 0] + keys[:, 2]).max(), zs[-1]) + k + .01
        self.items.append((f, k, bones, sub, False, lo, hi, None))
        return self

    def any(self, f, lo, hi, k=.01, bones=None, sub=False, sides=True):
        self.items.append((f, k, bones, sub, sides, V(*lo), V(*hi), None))
        return self

    def at(self, p, mirror=True):
        """Distance at points (n, 3). Everything is mirrored in x unless the shape says otherwise."""
        d = np.full(len(p), .2)
        q = p.copy()
        q[:, 0] = np.abs(q[:, 0])
        for f, k, _, sub, sides, lo, hi, _ in self.items:
            s = q if sides is True else p if sides is False else p * [sides, 1, 1]            # sides = 1 / -1: only the left / right one
            i = np.nonzero(((s > lo) & (s < hi)).all(1))[0]
            if not len(i):
                continue
            v = f(s[i])
            d[i] = smax(d[i], -v, k) if sub else smin(d[i], v, k)
        return d

    def grad(self, p, e=.0015):
        g = np.stack([self.at(p + V(*(e if j == i else 0 for j in range(3)))) - self.at(p - V(*(e if j == i else 0 for j in range(3)))) for i in range(3)], 1)
        return norm(g)


def surface_nets(F, lo, hi, h, near=2.6):
    """Quad mesh of F = 0 inside a box; open where the box cuts the body."""
    n = np.ceil((np.asarray(hi) - lo) / h).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]
    # coarse pass first: only cells near the surface are evaluated finely
    s = 4
    cx = [a[::s] for a in ax]
    G = np.stack(np.meshgrid(*cx, indexing='ij'), -1).reshape(-1, 3)
    C = np.concatenate([F(g) for g in np.array_split(G, 1 + len(G) // 400000)]).reshape([len(c) for c in cx])
    full = np.repeat(np.repeat(np.repeat(C, s, 0), s, 1), s, 2)[:n[0], :n[1], :n[2]].astype(np.float32)
    close = np.abs(C) < s * h * near
    fine = np.repeat(np.repeat(np.repeat(close, s, 0), s, 1), s, 2)[:n[0], :n[1], :n[2]]
    idx = np.nonzero(fine)
    P = np.stack([ax[i][idx[i]] for i in range(3)], 1)
    full[idx] = np.concatenate([F(q) for q in np.array_split(P, 1 + len(P) // 400000)])
    D = full
    ins = D < 0
    # vertex per cell with a sign change: mean of the edge crossings
    c = np.zeros([m - 1 for m in n], np.uint8)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                c += ins[dx:n[0] - 1 + dx, dy:n[1] - 1 + dy, dz:n[2] - 1 + dz]
    act = np.nonzero((c > 0) & (c < 8))
    vid = np.full(c.shape, -1, np.int64)
    vid[act] = np.arange(len(act[0]))
    base = np.stack(act, 1)
    acc, cnt = np.zeros((len(base), 3)), np.zeros(len(base))
    for axis in range(3):
        o1, o2 = [i for i in range(3) if i != axis]
        for a in (0, 1):
            for b in (0, 1):
                q0 = base.copy()
                q0[:, o1] += a
                q0[:, o2] += b
                q1 = q0.copy()
                q1[:, axis] += 1
                d0, d1 = D[tuple(q0.T)], D[tuple(q1.T)]
                m = (d0 < 0) != (d1 < 0)
                t = d0[m] / (d0[m] - d1[m])
                x = q0[m].astype(float)
                x[:, axis] += t
                acc[m] += x
                cnt[m] += 1
    v = acc / cnt[:, None] * h + lo
    faces = []
    for axis in range(3):
        o1, o2 = [(1, 2), (2, 0), (0, 1)][axis]
        sl0 = [slice(1, m - 1) for m in n]
        sl0[axis] = slice(0, n[axis] - 1)
        sl1 = list(sl0)
        sl1[axis] = slice(1, n[axis])
        a, b = ins[tuple(sl0)], ins[tuple(sl1)]
        cr = np.stack(np.nonzero(a != b), 1)
        g = cr + [0 if i == axis else 1 for i in range(3)]
        flip = ~a[tuple(cr.T)]

        def cell(da, db):
            q = g.copy()
            q[:, o1] -= da
            q[:, o2] -= db
            return vid[tuple(q.T)]
        q = np.stack([cell(1, 1), cell(0, 1), cell(0, 0), cell(1, 0)], 1)
        q[flip] = q[flip][:, ::-1]
        faces.append(q)
    f = np.concatenate(faces)
    f = f[(f >= 0).all(1)]
    used, inv = np.unique(f, return_inverse=True)
    return v[used], inv.reshape(-1, 4)


# ---- the animal -------------------------------------------------------------------------------------------------------------
# joints (rest pose = bind pose). Trunk pivots lie where the game's figure has them, the legs have the joints of a real wolf.
J = {
    'root': (None, 0, 0, 0),
    'hips': ('root', 0, .80, -.42), 'loin': ('hips', 0, .82, -.24), 'spine': ('loin', 0, .83, -.06), 'chest': ('spine', 0, .83, .20),
    'neck': ('chest', 0, .84, .44), 'neck2': ('neck', 0, .965, .585), 'head': ('neck2', 0, 1.085, .735), 'jaw': ('head', 0, 1.062, .815),
    'tail1': ('hips', 0, .835, -.62), 'tail2': ('tail1', 0, .755, -.755), 'tail3': ('tail2', 0, .645, -.855), 'tail4': ('tail3', 0, .52, -.92),
}
for S, sx in (('L', 1), ('R', -1)):
    J.update({
        'fBlade' + S: ('chest', sx * .07, .875, .25), 'fUpper' + S: ('fBlade' + S, sx * .112, .655, .415), 'fLower' + S: ('fUpper' + S, sx * .128, .485, .262),
        'fPaw' + S: ('fLower' + S, sx * .130, .185, .300), 'fToe' + S: ('fPaw' + S, sx * .133, .040, .338),
        'hUpper' + S: ('hips', sx * .095, .765, -.475), 'hLower' + S: ('hUpper' + S, sx * .122, .500, -.315), 'hFoot' + S: ('hLower' + S, sx * .122, .270, -.575),
        'hToe' + S: ('hFoot' + S, sx * .124, .040, -.528),
        'ear' + S: ('head', sx * .055, 1.165, .785), 'eye' + S: ('head', sx * .0430, 1.126, .890),
    })
EYE, EYE_R = V(.0430, 1.126, .890), .0135
EYE_DIR = norm(V(.62, .10, .78))


def eye_frame():
    """Forward out of the socket, along the slit (inner to outer corner, which lies higher), up."""
    f = EYE_DIR
    side = norm(np.cross(V(0, 1, 0), f))                    # towards the outer corner for the left eye
    up = np.cross(f, side)
    a = math.radians(24)
    return f, norm(side * math.cos(a) + up * math.sin(a)), norm(up * math.cos(a) - side * math.sin(a))


GAUNT = .85 if BOSS else 1.0                               # how much bone shows
SKULL = [.72, .78, .83, .87, .900, .926, .962, 1.00, 1.030, 1.047, 1.058]
CORNER, LIP0 = .912, 1.052                                  # corner of the mouth, front of the slit (z)


def lip_y(z):
    return np.interp(z, [.85, .885, .912, .945, .985, 1.02, 1.05, 1.08], [1.064, 1.062, 1.056, 1.0480, 1.0465, 1.0490, 1.0535, 1.055])


SHUT = .10                                                  # the mouth is built open by this angle, so upper and lower lip never touch; realBeast.js closes it


def gap(z):
    return SHUT * np.maximum(np.asarray(z) - J['jaw'][3], 0)


def lip_m(z):
    """Between the lips: above it belongs to the head, below to the jaw."""
    return lip_y(z) - gap(z) * .5


def lip_d(p):
    """Distance to the edge of the nearer lip (height only)."""
    u = lip_y(p[:, 2])
    return np.minimum(np.abs(p[:, 1] - u), np.abs(p[:, 1] - u + gap(p[:, 2])))


def ear_shape(tip, wide, torn=False):
    base, tip = V(.054, 1.150, .782), V(*tip)
    a = tip - base
    L = np.linalg.norm(a)
    a = a / L
    n = norm(np.cross(a, V(-.62, .12, .50)))                # looks forward and out
    n = n if n[2] > 0 else -n
    n = norm(V(.42, .05, .90) - a * (V(.42, .05, .90) @ a))
    w = np.cross(a, n)

    def f(p):
        q = p - base
        u, s, d = q @ a / L, q @ w, q @ n
        uu = np.clip(u, -.2, 1)
        W = wide * np.clip(1 - np.clip(uu, 0, 1) ** 2.3, 0, 1) ** .72 * (.80 + .55 * np.clip(uu, 0, .35)) + .0015
        deep = .021 * (1 - np.clip(uu, 0, 1) ** 1.5)
        r = np.clip(np.abs(s) / np.maximum(W, .006), 0, 1.15)
        cup = -deep * (1 - r ** 2) + .010 * uu
        th = .0042 + .0036 * (1 - np.clip(uu, 0, 1))
        shell = np.abs(d - cup) / np.sqrt(1 + (2 * deep * r / np.maximum(W, .006)) ** 2) - th
        out = np.maximum((np.abs(s) - W) * lerp(.9, .5, smoothstep(.6, 1, uu)), (u - 1) * L)
        if torn:                                            # a wedge is missing and the tip is gone
            out = np.maximum(out, .012 - np.hypot((u - .60) * L, s + .026) * 1.0)
            out = np.maximum(out, (u - .80 - .10 * np.sin(s * 260)) * L)
        return smax(smax(shell, out, .005), -(u + .15) * L, .003)
    return f, base, tip


FINE = True


def animal(fine=True):
    global FINE
    FINE = fine
    F = Field()
    b = 1.10 if BOSS else 1.0
    # trunk: deep narrow chest, tucked waist
    F.loft([-.66, -.60, -.52, -.42, -.27, -.10, .08, .23, .36, .47, .55],
           [[.812, .045, .040, .055], [.805, .082, .062, .095], [.800, .104, .082, .115], [.800, .112, .094, .115], [.805, .092, .092, .130 * b], [.800, .102, .095, .168 * b],
            [.790, .122, .108, .222 * b], [.785, .132, .125, .262 * b], [.785, .118, .125, .245], [.805, .086, .095, .185], [.835, .040, .045, .085]], n=2.15, k=.03, bones='trunk')
    for i, z in enumerate(np.linspace(-.50, .16, 13)):           # spines of the vertebrae
        y = float(np.interp(z, [-.5, -.42, -.27, -.10, .08, .2], [.878, .889, .893, .892, .896, .905]))
        F.cone((0, y - .004, z), (0, y + .004 * GAUNT, z - .010), .012, .008, k=.022, bones='trunk', sides=False)
    if True:                                                   # ribs, a hint of them under the coat
        for i in range(9):
            z = -.13 + i * .047
            t = i / 8
            F.cone((.062, .860, z), (.094 + .022 * t, .74 - .02 * t, z - .035), .012, .011, k=.024, bones='trunk')
            F.cone((.094 + .022 * t, .74 - .02 * t, z - .035), (.066 + .022 * t, .630 - .055 * t, z - .005), .011, .007, k=.024, bones='trunk')
    F.cone((.075, .872, -.445), (.098, .852, -.50), .022, .018, k=.03, bones='hips')                  # hip bones stand out
    F.cone((.060, .815, -.62), (.070, .80, -.655), .020, .014, k=.03, bones='hips')
    # shoulder blade and shoulder
    F.cone((.050, .905, .215), (.098, .705, .390), .030, .036, k=.035, flat=((1, 0, 0), .75), bones='fBlade')
    F.cone((.095, .800, .250), (.112, .660, .335), .055, .055, k=.05, flat=((1, 0, 0), .6), bones='fBlade')
    F.cone((.112, .672, .412), (.128, .500, .275), .058, .050, k=.035, bones='fUpper')
    F.cone((.100, .720, .245), (.130, .520, .235), .056, .026, k=.04, flat=((1, 0, 0), .7), bones='fUpper')      # triceps
    F.ball((.129, .497, .238), .021, k=.018, bones='fUpper')                                              # elbow
    F.cone((.05, .70, .47), (.085, .62, .42), .055, .045, k=.05, bones='chest')                              # breast
    # fore leg
    F.cone((.128, .478, .265), (.130, .330, .283), .048 * b, .033 * b, k=.02, flat=((1, 0, 0), .86), bones='fLower')
    F.cone((.130, .330, .283), (.130, .200, .298), .033 * b, .0245 * b, k=.02, bones='fLower')
    F.ball((.130, .190, .301), (.0262 * b, .032, .0275 * b), k=.014, bones=('fLower', 'fPaw'))
    F.cone((.130, .175, .301), (.132, .070, .325), .0240 * b, .0250 * b, k=.014, bones='fPaw')
    F.ball((.130, .158, .278), (.010, .012, .009), k=.012, bones='fPaw')                                      # stopper pad
    # hind leg
    F.cone((.082, .770, -.470), (.112, .520, -.330), .106, .068, k=.045, flat=((1, 0, 0), .60), bones='hUpper')
    F.cone((.075, .765, -.575), (.114, .505, -.420), .074, .042, k=.045, flat=((1, 0, 0), .60), bones='hUpper')
    F.ball((.121, .512, -.303), (.027, .034, .025), k=.025, bones='hUpper')                                   # stifle
    F.cone((.121, .500, -.325), (.122, .290, -.555), .056 * b, .0235 * b, k=.03, flat=((1, 0, 0), .75), bones='hLower')
    F.cone((.121, .470, -.400), (.122, .365, -.505), .034, .014, k=.03, flat=((1, 0, 0), .75), bones='hLower')
    F.cone((.122, .400, -.500), (.122, .292, -.602), .0095, .0105, k=.012, bones='hLower')                     # tendon
    F.cone((.122, .292, -.602), (.122, .262, -.578), .0165 * b, .0200 * b, k=.012, bones='hFoot')
    F.cone((.122, .262, -.577), (.123, .075, -.540), .0240 * b, .0235 * b, k=.014, bones='hFoot')
    # paws: four long toes, big pads
    for foot, z0, x0 in (('f', .338, .133), ('h', -.528, .124)):
        w, l = (1.0, 1.0) if foot == 'f' else (.90, .95)
        F.cone((x0, .046, z0 - .018), (x0, .036, z0 + .012), .031 * w * b, .029 * w * b, k=.016, bones=(foot + 'Paw' if foot == 'f' else 'hFoot', foot + 'Toe'))
        for q, reach in ((-1.5, .044), (-.52, .066), (.52, .066), (1.5, .044)):
            dx = q * .0205 * w * b
            a, m, e = V(x0 + dx * .75, .038, z0 + .006), V(x0 + dx * 1.02, .042, z0 + reach * l * .62), V(x0 + dx * 1.10, .021, z0 + reach * l)
            F.cone(a, m, .0145 * b, .0142 * b, k=.007, bones=foot + 'Toe')
            F.cone(m, e, .0140 * b, .0125 * b, k=.005, bones=foot + 'Toe')
            F.ball((e[0], .0115, e[2] - .006), (.0105 * b, .0115, .014), k=.004, bones=foot + 'Toe')
        F.ball((x0, .016, z0 + .010), (.024 * w * b, .016, .020), k=.006, bones=foot + 'Toe')
    # neck
    t = 1.10 if BOSS else 1.0
    F.cone((0, .815, .37), (0, .930, .545), .128, .102 * t, k=.06, flat=((1, 0, 0), .80), bones=('chest', 'neck'), sides=False)
    F.cone((0, .930, .545), (0, 1.055, .705), .100 * t, .078, k=.05, flat=((1, 0, 0), .84), bones=('neck', 'neck2'), sides=False)
    F.cone((0, .985, .52), (0, 1.115, .725), .055, .046, k=.05, bones=('neck', 'neck2'), sides=False)               # crest
    # tail
    F.cone((0, .838, -.60), (0, .757, -.755), .034, .023, k=.04, bones='tail1', sides=False)
    F.cone((0, .757, -.755), (0, .645, -.855), .023, .018, k=.02, bones='tail2', sides=False)
    F.cone((0, .645, -.855), (0, .520, -.920), .018, .013, k=.02, bones='tail3', sides=False)
    F.cone((0, .520, -.920), (0, .400, -.950), .013, .006, k=.02, bones='tail4', sides=False)
    head(F)
    return F


def drop(zs, keys):
    return [[k[0] - float(gap(z)), *k[1:]] for z, k in zip(zs, keys)]


def head(F):
    F.loft(SKULL, [[1.105, .050, .050, .060], [1.108, .0610, .0560, .058], [1.106, .0625, .0560, .050], [1.100, .0570, .0480, .046], [1.0945, .0495, .0400, .0480], [1.0905, .0440, .0335, .0480],
                   [1.0865, .0405, .0310, .0465], [1.0830, .0365, .0285, .0430], [1.0805, .0315, .0250, .0375], [1.0800, .0240, .0200, .0290], [1.0800, .0135, .0130, .0180]], n=2.4, k=.02, bones='head')
    F.cone((0, 1.160, .745), (0, 1.156, .840), .010, .012, k=.045, bones='head', sides=False)               # crest of the skull
    F.cone((.020, 1.127, .892), (.052, 1.136, .872), .0095, .0100, k=.036, bones='head')                     # brow: a shelf over the eyes
    F.cone((.062, 1.096, .800), (.050, 1.097, .905), .018, .0115, k=.034, bones='head')                      # cheek bone
    F.ball((.043, 1.064, .806), (.028, .044, .066), k=.045, bones='cheek')                                   # jaw muscle
    F.cone((0, 1.020, .790), (0, .935, .660), .040, .075, k=.055, bones='neck2', sides=False)                # throat
    F.cone((.023, 1.063, .965), (.0190, 1.066, 1.030), .0125, .0115, k=.014, bones='head')                    # flews over the fangs
    F.ball((0, 1.0945, 1.0530), (.0180, .0130, .0130), k=.007, bones='head', sides=False)                   # nose
    F.ball((.0104, 1.0925, 1.0545), (.0092, .0106, .0104), k=.007, bones='head')
    # lower jaw
    F.loft([.74, .80, .86, .92, .97, 1.01, 1.032, 1.045], drop([.74, .80, .86, .92, .97, 1.01, 1.032, 1.045],
           [[1.055, .030, .020, .030], [1.043, .040, .024, .034], [1.040, .039, .024, .0305], [1.0370, .0370, .0220, .0270], [1.0350, .0315, .0165, .0225], [1.0355, .0270, .0155, .0190], [1.0375, .0230, .0150, .0170], [1.040, .0140, .0110, .0125]]),
           n=2.3, k=.012, bones='jaw')
    # mouth: a slit between the lips that opens into a hollow
    def slit(p):
        z = p[:, 2]
        u = lip_y(z)
        d = np.maximum(p[:, 1] - u - .0013, u - gap(z) - .0013 - p[:, 1])
        return np.maximum(np.maximum(d, CORNER - z), np.abs(p[:, 0]) - .06)
    F.any(slit, (-.06, 1.00, CORNER - .002), (.06, 1.075, 1.11), k=.002, sub=True, sides=False)
    zs = [.835, .87, .912, .960, 1.005, 1.032, 1.040]
    F.loft(zs, [[a, b, c, d + float(gap(z))] for z, (a, b, c, d) in zip(zs, [[1.058, .012, .008, .008], [1.058, .022, .014, .013], [1.0555, .0260, .0185, .0165], [1.0480, .0245, .0210, .0140], [1.0480, .0205, .0180, .0115], [1.0510, .0150, .0130, .0090], [1.053, .004, .003, .002]])], n=2.6, k=.003, sub=True)
    # nostrils
    if FINE:                                                  # only in the relief: the holes are smaller than the triangles
        F.cone((.0098, 1.0925, 1.0690), (.0072, 1.0940, 1.0560), .0032, .0026, k=.002, sub=True)
        F.cone((.0118, 1.0898, 1.0665), (.0176, 1.0920, 1.0575), .0020, .0010, k=.002, sub=True)
    # eyes: socket, lids around the ball, the slit
    f, s, u = eye_frame()
    F.ball(EYE + f * .001, EYE_R + .0026, k=.016, bones='head')
    F.cone(EYE + u * .0165 - s * .014 + f * .005, EYE + u * .0165 + s * .012 + f * .000, .0055, .0050, k=.012, bones='head')     # frowning lid

    def opening(p):
        q = p - EYE
        a, c, d = q @ s, q @ u, q @ f
        x = np.clip(a / .0168, -1, 1)
        top, low = .0056 * (1 - np.abs(x) ** 2.2) ** .8 + .0022 * x, -.0056 * (1 - np.abs(x) ** 2.4) ** .8
        return np.maximum(np.maximum(np.maximum(c - top, low - c), np.abs(a) - .0168), -d)
    m = .036
    F.any(opening, EYE - m, EYE + m, k=.0026, sub=True)
    F.any(lambda p: np.maximum(np.linalg.norm(p - EYE, axis=1) - EYE_R - .0004, .0015 - (p - EYE) @ f), EYE - m, EYE + m, k=.0005, sub=True)
    # ears
    e, a, t = ear_shape((.080, 1.229, .765), .031)
    lo, hi = np.minimum(a, t) - .06, np.maximum(a, t) + .06
    if BOSS:
        F.any(e, lo, hi, k=.012, bones='ear', sides=-1)
        e2, _, _ = ear_shape((.100, 1.214, .752), .031, True)
        F.any(e2, lo, hi, k=.012, bones='ear', sides=1)
    else:
        F.any(e, lo, hi, k=.012, bones='ear')


CUT = .66                                                    # head and body are two meshes that meet at this z in the fur of the neck



# ---- which joint moves what -----------------------------------------------------------------------------------------------
NAMES = list(J)
IX = {n: i for i, n in enumerate(NAMES)}
PV = {n: V(*J[n][1:]) for n in NAMES}


class Rig:
    """What write_glb needs; rest pose = bind pose."""
    def __init__(self):
        self.names, self.parent, self.P = NAMES, {n: J[n][0] for n in NAMES}, PV
        self.sockets, self.chains = [], []

    def ibm(self, n):
        m = np.eye(4)
        m[:3, 3] = -PV[n]
        return m

    def socket(self, name, bone, pos):
        self.sockets.append({'name': 'sock_' + name, 'bone': bone, 'pos': V(*pos), 'rot': [0, 0, 0]})


def weights(F, v, f, rounds, head_part):
    n = len(v)
    q = v.copy()
    side = np.where(v[:, 0] >= 0, 'L', 'R')
    q[:, 0] = np.abs(q[:, 0])
    D, B = [], []
    for g, k, bones, sub, sides, lo, hi, ab in F.items:
        if sub or bones is None:
            continue
        p = q if sides is True else v if sides is False else v * [sides, 1, 1]
        d = np.full(n, 9.0)
        i = np.nonzero(((p > lo - .06) & (p < hi + .06)).all(1))[0]
        if len(i):
            d[i] = g(p[i])
        D.append(d)
        W = np.zeros((n, len(NAMES)), np.float32)
        if bones == 'trunk':
            st = lambda b: smoothstep(PV[b][2] - .085, PV[b][2] + .085, v[:, 2])
            a, b_, c = st('loin'), st('spine'), st('chest')
            for nm, w in (('hips', 1 - a), ('loin', a * (1 - b_)), ('spine', a * b_ * (1 - c)), ('chest', a * b_ * c)):
                W[:, IX[nm]] = w
        else:
            if isinstance(bones, tuple):
                if ab is not None and np.linalg.norm(ab[1] - ab[0]) > 1e-6:
                    d_ = ab[1] - ab[0]
                    t = smoothstep(.1, .9, (p - ab[0]) @ d_ / (d_ @ d_))
                else:
                    t = smoothstep(.012, -.012, p[:, 1] - PV[bones[1] + 'L'][1])
                pairs = [(bones[0], 1 - t), (bones[1], t)]
            else:
                pairs = [(bones, np.ones(n))] if bones != 'cheek' else [('head', np.full(n, .75)), ('jaw', np.full(n, .25))]
            for nm, w in pairs:
                if nm in IX:
                    W[:, IX[nm]] += w
                else:
                    for S in 'LR':
                        W[:, IX[nm + S]] += w * (side == S)
        B.append(W)
    D = np.stack(D)
    e = np.exp(-np.clip(D - D.min(0), 0, .3) / .010)
    w = sum(e[i][:, None] * B[i] for i in range(len(B)))
    w /= w.sum(1, keepdims=True)
    if head_part:                                                  # the lower jaw: everything below the slit, soft behind the corner of the mouth
        z, y = v[:, 2], v[:, 1] - lip_m(v[:, 2])
        soft = lerp(.024, .0012, smoothstep(.872, CORNER + .002, z))
        low = smoothstep(soft, -soft, y) * smoothstep(.785, .872, z)
        own = w[:, IX['jaw']] + w[:, IX['head']]
        w[:, IX['jaw']], w[:, IX['head']] = own * low, own * (1 - low)
    # let the skin share the movement of its neighbours
    e2 = np.unique(np.sort(np.concatenate([f[:, [i, (i + 1) % f.shape[1]]] for i in range(f.shape[1])]), 1), axis=0)
    e2 = e2[e2[:, 0] != e2[:, 1]]
    deg = np.bincount(e2.ravel(), minlength=n)[:, None]
    hold = smoothstep(CORNER - .012, CORNER + .004, v[:, 2])[:, None] if head_part else 0
    for _ in range(rounds):
        s_ = np.zeros_like(w)
        np.add.at(s_, e2[:, 0], w[e2[:, 1]])
        np.add.at(s_, e2[:, 1], w[e2[:, 0]])
        w = lerp(w * .4 + .6 * s_ / np.maximum(deg, 1), w, hold)
    return w / w.sum(1, keepdims=True)


# ---- lie, length and colour of the coat -----------------------------------------------------------------------------------
LIE = {'hips': (0, -.30, -1), 'loin': (0, -.22, -1), 'spine': (0, -.22, -1), 'chest': (0, -.34, -1), 'neck': (0, -.80, -.75), 'neck2': (0, -.62, -.80), 'head': (0, .12, -1), 'jaw': (0, -.10, -1),
       'fBlade': (0, -.65, -.75), 'fUpper': (0, -.85, -.55), 'fLower': (0, -1, -.12), 'fPaw': (0, -1, .10), 'fToe': (0, -.35, 1), 'hUpper': (0, -.80, -.62), 'hLower': (0, -.72, -.75), 'hFoot': (0, -1, .10),
       'hToe': (0, -.35, 1), 'ear': (0, 1, -.15), 'eye': (0, .3, -1)}


def lie(p, w, n):
    """Direction in which the hair lies (unit, along the skin)."""
    f = np.zeros_like(p)
    for i, nm in enumerate(NAMES):
        k = nm if nm in LIE else nm[:-1]
        if nm.startswith('tail'):
            nx = {'tail1': 'tail2', 'tail2': 'tail3', 'tail3': 'tail4'}.get(nm)
            d = norm(PV[nx] - PV[nm]) if nx else norm(V(0, -.97, -.24))
        else:
            d = V(*LIE.get(k, (0, 0, -1)))
        f += w[:, [i]] * d
    trunk = w[:, [IX[b] for b in ('hips', 'loin', 'spine', 'chest')]].sum(1)
    f[:, 1] -= trunk * .55 * smoothstep(.02, .12, np.abs(p[:, 0]))                       # from the spine down over the ribs
    f[:, 0] += .25 * np.sign(p[:, 0]) * (w[:, IX['head']] + w[:, IX['neck2']]) * smoothstep(.93, .80, p[:, 2])             # whiskers stand away from the cheeks
    bend = (value_noise(p * 9, 3) - .5)[:, None] * np.cross(n, f)
    f = f + bend * .7
    f = f - n * (f * n).sum(1, keepdims=True)
    return norm(f + 1e-9)


def part_of(w):
    """Shares of the regions: trunk, neck, head, legs (upper, lower), tail, ears."""
    g = lambda *b: w[:, [IX[x] for x in b]].sum(1)
    lr = lambda *b: g(*[x + S for x in b for S in 'LR'])
    return dict(trunk=g('hips', 'loin', 'spine', 'chest') + lr('fBlade'), neck=g('neck', 'neck2'), head=g('head', 'jaw'), upper=lr('fUpper', 'hUpper'), lower=lr('fLower', 'fPaw', 'fToe', 'hFoot', 'hToe') + lr('hLower') * .7,
                paw=lr('fToe', 'hToe'), tail=g('tail1', 'tail2', 'tail3', 'tail4'), tip=g('tail4') + g('tail3') * .4, ear=lr('ear'))


C = lambda *c: np.array(c, float)
if BOSS:
    DARK, MID, PALE, WARM = C(.135, .133, .132), C(.330, .327, .318), C(.650, .647, .630), C(.38, .372, .352)
else:
    DARK, MID, PALE, WARM = C(.170, .166, .160), C(.375, .368, .350), C(.620, .615, .590), C(.41, .402, .375)
# bald places where the grey has burnt through: centre, radius (left side x > 0, one side only)
BALD = [((.13, .76, -.02), .060), ((-.12, .80, .27), .055), ((-.12, .66, -.44), .058), ((.10, .88, -.40), .036)] if not BOSS else \
       [((.14, .74, .05), .095), ((-.13, .78, .30), .085), ((.12, .64, -.44), .080), ((-.12, .82, -.16), .070), ((-.10, .90, -.47), .055), ((.11, .97, .50), .055)]


def bald(p):
    m = np.zeros(len(p))
    edge = (fbm(p * 26, 3, 5) - .5) * 1.1
    for c, r in BALD:
        d = np.linalg.norm((p - V(*c)) * [.6, 1, 1.25], axis=1) / r
        m = np.maximum(m, smoothstep(1.05, .75, d + edge))
    return m


SCARS = [((-.012, 1.158, .862), (-.052, 1.088, .925)), ((-.024, 1.165, .845), (-.064, 1.078, .900)), ((-.002, 1.128, .925), (-.040, 1.070, .985))] if BOSS else []


def scars(p):
    """Old slashes over the blind eye: distance to the nearest one -> 0..1."""
    m = np.zeros(len(p))
    for a, b in SCARS:
        a, b = V(*a), V(*b)
        t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        q = p - a - t[:, None] * (b - a)
        d = np.linalg.norm(q, axis=1) + (value_noise(p * 160, 9) - .5) * .003
        m = np.maximum(m, smoothstep(.0062, .0025, d / (.55 + .9 * np.sin(np.pi * np.clip(t, .08, .92)))))
    return m


def coat(p, n, w):
    """Colour of the coat (sRGB) at places on the body."""
    r = part_of(w)
    q = p + (np.stack([value_noise(p * 14, s_) for s_ in (11, 12, 13)], 1) - .5) * .06
    x, y, z = np.abs(p[:, 0]), q[:, 1], q[:, 2]
    mix = lambda a, b, k: a + (b - a) * np.clip(k, 0, 1)[:, None]
    body = r['trunk'] + r['neck'] + r['upper']
    top = np.interp(z, [-.66, -.42, -.1, .2, .45, .6, .75], [.83, .89, .89, .905, .95, 1.05, 1.14])
    low = np.interp(z, [-.66, -.42, -.1, .2, .45, .6, .75], [.70, .66, .63, .53, .62, .86, .98])
    h = np.clip((y - low) / (top - low), -.3, 1.2)
    c = np.tile(MID, (len(p), 1))
    c = mix(c, PALE, smoothstep(.26, -.05, h) * .8)
    cape = np.interp(z, [-.7, -.45, -.25, -.02, .12, .30, .42, .55, .72], [.84, .80, .88, .82, .70, .52, .70, .78, .84])              # how far down the dark goes: a cape over the shoulders
    c = mix(c, DARK, smoothstep(cape - .16, cape + .12, h) * .96)
    c = mix(c, PALE, smoothstep(.10, .02, np.abs(z - .10 - (h - .5) * .10)) * smoothstep(.75, .4, h) * r['trunk'] * .15)       # pale band behind the shoulder
    # legs: pale inside and behind, a dark stripe in front
    legs = np.clip(r['lower'] + r['upper'] * .8, 0, 1)
    out = n[:, 0] * np.sign(p[:, 0])
    lc = mix(np.tile(lerp(MID, WARM, .5) * 1.12, (len(p), 1)), MID, smoothstep(-.1, .8, out) * .8)
    lc = mix(lc, DARK, smoothstep(.45, .95, n[:, 2]) * smoothstep(.10, .20, p[:, 1]) * smoothstep(.50, .38, p[:, 1]) * .55)
    lc = mix(lc, WARM * .62, r['paw'] * .5)
    c = mix(c, lc, legs * smoothstep(.72, .50, p[:, 1]))
    # tail
    up = smoothstep(-.4, .7, n[:, 1] * .8 - n[:, 2] * .6)
    tc = mix(mix(np.tile(PALE * .92, (len(p), 1)), MID, up), DARK, np.clip(up * .55 + r['tip'] * 1.1 + smoothstep(.05, .01, np.abs(p[:, 1] - .79)) * .5, 0, 1))
    c = mix(c, tc, r['tail'])
    # head: grey forehead, pale cheeks and lips, dark bridge, line of the eye
    y0, z0 = p[:, 1], p[:, 2]
    k = r['head']
    hc = mix(mix(np.tile(MID * 1.12, (len(p), 1)), PALE, np.maximum(smoothstep(.90, .97, z0), smoothstep(1.062, 1.030, y0))), lerp(MID, DARK, .35), smoothstep(1.075, 1.135, y0 + (q[:, 0] - p[:, 0]) * .3 - .25 * np.maximum(x - .045, 0)))
    hc = mix(hc, DARK, smoothstep(.024, .008, x) * smoothstep(1.085, 1.10, y0) * (.65 if not BOSS else .35))                               # bridge, middle of the forehead
    if BOSS:
        hc = mix(hc, PALE * 1.08, smoothstep(.90, .97, z0) * .75)                                                                  # grey with age around the muzzle
    f_, s_, u_ = eye_frame()
    e = np.stack([x, y0, z0], 1) - EYE
    a, b = e @ s_, e @ u_
    front = (e @ f_ > -.02)
    hc = mix(hc, PALE * .9, smoothstep(.016, .007, np.hypot((a + .004) / 1.5, b - .021)) * front * .8)                            # pale spot above the eye
    hc = mix(hc, C(.045, .045, .05), smoothstep(1.38, 1.08, np.hypot(a / .0168, b / .0098)) * front)                                                 # rim of the lids
    hc = mix(hc, DARK, smoothstep(.007, .002, np.abs(b - .3 * (a - .016))) * smoothstep(.014, .02, a) * smoothstep(.062, .030, a) * .8 * (e @ f_ > -.06))
    hc = mix(hc, DARK, smoothstep(.0065, .002, np.abs(b + .55 * (a + .016))) * smoothstep(-.013, -.018, a) * smoothstep(-.045, -.022, a) * .7 * front)            # tear line
    c = mix(c, hc, k * smoothstep(.70, .80, z0))
    inner = smoothstep(.1, .6, n @ norm(V(.30, .0, .95)))
    ec = mix(np.tile(lerp(MID, DARK, .55), (len(p), 1)), lerp(PALE, WARM, .4), inner)
    c = mix(c, ec, r['ear'])
    c = c * (1 + (fbm(p * 7, 3, 21) - .5) * .35)[:, None]
    soot = smoothstep(.60, .72, fbm(p * 5.5 + 3, 3, 33))[:, None]
    return np.clip(c * (1 - .18 * soot), .02, 1)


def hair_length(p, n, w):
    """Length of the outer coat (m) at places on the body; 0 = too short for locks."""
    r = part_of(w)
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    m = 1.35 if BOSS else 1.0
    L = np.zeros(len(p))
    t = r['trunk'] + r['upper'] * smoothstep(.46, .56, y)
    L += t * (.076 + .020 * smoothstep(.72, .60, y) * smoothstep(-.45, -.3, z) + .022 * smoothstep(.10, .34, z) * m)
    ridge = smoothstep(.055, .020, x) * smoothstep(.55, .85, n[:, 1]) * smoothstep(-.60, -.40, z)
    L = np.maximum(L, ridge * np.interp(z, [-.6, -.3, 0, .2, .4, .6, .75], [.055, .075, .085, .115, .125, .115, .07]) * m)
    L = lerp(L, .108 * m, r['neck'])
    L = np.maximum(L, smoothstep(.36, .46, z) * r['trunk'] * .105 * m)
    L = lerp(L, .125, r['tail'])
    L = np.maximum(L, r['upper'] * smoothstep(.44, .54, y) * .098)
    breech = smoothstep(-.52, -.60, z) * smoothstep(.42, .52, y)
    L = np.maximum(L, breech * .080)
    L = np.maximum(L, smoothstep(.2, .7, -n[:, 2]) * r['lower'] * smoothstep(.30, .38, y) * smoothstep(.1, .2, z) * .062)                                       # feather of the fore legs
    L = np.maximum(L, smoothstep(.2, .7, -n[:, 2]) * (z < -.3) * smoothstep(.34, .40, y) * smoothstep(.62, .5, y) * .062)
    head_ = r['head'] * smoothstep(.862, .800, z) * smoothstep(.030, .045, x + (y < 1.08) * .03) * .085 * m
    L = np.where(r['head'] > .5, head_, L)
    L = np.maximum(L, r['head'] * smoothstep(.81, .775, z) * .060)
    return np.where(r['ear'] > .12, 0, L)


# ---- small hard parts -----------------------------------------------------------------------------------------------------
def spike(a, b, r, side=None, n=5, bend=0.0, rows=2):
    """Tooth or claw from a to its tip b."""
    a, b = V(*a), V(*b)
    d = norm(b - a)
    s = norm(np.cross(d, V(0, 0, 1) if abs(d[2]) < .8 else V(1, 0, 0)))
    t = np.cross(d, s)
    v, f = [], []
    r = np.broadcast_to(np.asarray(r, float), (2,))
    for i in range(rows):
        k = i / rows
        c = lerp(a, b, k) + V(0, 0, bend) * math.sin(k * math.pi)
        for j in range(n):
            an = 2 * math.pi * j / n
            v.append(c + (s * math.cos(an) * r[0] + t * math.sin(an) * r[1]) * (1 - k ** 1.6))
    v.append(b)
    for i in range(rows - 1):
        for j in range(n):
            q = [i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j]
            f += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
    for j in range(n):
        f.append([(rows - 1) * n + j, (rows - 1) * n + (j + 1) % n, len(v) - 1])
    return np.array(v), np.array(f)


def opened(v):
    a, c = V(0, *J['jaw'][2:]), (math.cos(SHUT), math.sin(SHUT))
    q = v - a
    return np.stack([q[..., 0], q[..., 1] * c[0] - q[..., 2] * c[1], q[..., 1] * c[1] + q[..., 2] * c[0]], -1) + a


def outward(v, f):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    return f if (np.cross(a - v.mean(0), b - v.mean(0)) * (c - v.mean(0))).sum() > 0 else f[:, ::-1]


def hard(name, pieces, uv_scale=1.0):
    """[(v, f, bone)] -> Part; every piece gets the same strip of texture: along v (root .. tip)."""
    P_, N_, U_, T_, W_, K, off = [], [], [], [], [], [], 0
    for k, (v, f, bone) in enumerate(pieces):
        v = opened(v) if bone == 'jaw' else v
        f = outward(v, f)
        nr = vertex_normals(v, f)
        t = np.linalg.norm(v - v[-1], axis=1)
        t = 1 - t / t.max()
        a = np.arctan2(nr[:, 0], nr[:, 2]) / (2 * math.pi) + .5
        P_.append(v); N_.append(nr); U_.append(np.stack([a * .02, t * .02], 1) * uv_scale); T_.append(f + off)
        w = np.zeros((len(v), len(NAMES)))
        w[:, IX[bone]] = 1
        W_.append(w)
        off += len(v)
    p = Part(name, 'cloth_pelt', np.concatenate(P_), np.concatenate(N_), np.concatenate(U_), np.concatenate(T_), np.concatenate(W_))
    p.piece = np.zeros(off, int)
    return p


def teeth():
    """Upper teeth sit in the head, lower ones in the jaw."""
    out = []
    age = .9 if BOSS else 1.0
    for s in (1, -1):
        out.append((*spike((s * .0172, 1.0640, 1.0215), (s * .0205, 1.0640 - .0275 * age * (.55 if BOSS and s > 0 else 1), 1.0235), (.0038, .0048), n=6, bend=.0025, rows=3), 'head'))     # the old one has a broken fang
        out.append((*spike((s * .0140, 1.0370, 1.0295), (s * .0165, 1.0600, 1.0335), (.0033, .0042), n=5, bend=.0020, rows=3), 'jaw'))
        for i in range(3):                                   # incisors
            x = s * (.0022 + i * .0043)
            out.append((*spike((x, 1.0610, 1.0385 - i * .0016), (x, 1.0500 - i * .0012, 1.0395 - i * .0016), (.0021, .0018), n=4, rows=1), 'head'))
            out.append((*spike((x * .9, 1.0400, 1.0370 - i * .0016), (x * .9, 1.0500, 1.0370 - i * .0016), (.0019, .0017), n=4, rows=1), 'jaw'))
        for i, (z, h, l) in enumerate(((1.002, .0085, .0040), (.986, .0100, .0048), (.969, .0115, .0055), (.950, .0150, .0080), (.934, .0095, .0060))):          # cheek teeth
            x = s * np.interp(z, [.93, 1.0], [.0225, .0195])
            out.append((*spike((x, 1.0625, z), (x + s * .001, 1.0625 - h, z + .001), (.0024, l), n=4, rows=1), 'head'))
            out.append((*spike((x * .93, 1.0385, z - .007), (x * .93, 1.0385 + h * .95, z - .006), (.0022, l), n=4, rows=1), 'jaw'))
    # local frame of spike(): s is across, t along the row for downward teeth
    return hard('teeth', out)


def claws():
    out = []
    b = 1.10 if BOSS else 1.0
    for S, sx in (('L', 1), ('R', -1)):
        for foot, z0, x0, w, l in (('f', .338, .133, 1.0, 1.0), ('h', -.528, .124, .90, .95)):
            for q, reach in ((-1.5, .044), (-.52, .066), (.52, .066), (1.5, .044)):
                x = x0 + q * .0205 * w * b * 1.10
                z = z0 + reach * l + .004
                out.append((*spike((sx * x, .0230, z), (sx * (x + q * .001), .0055, z + .0245 * b), (.0036 * b, .0046 * b), n=4, rows=2), foot + 'Toe' + S))
    return hard('claws', out, .6)


def tongue():
    zs = np.linspace(.885, 1.030, 7)
    rows = []
    for i, z in enumerate(zs):
        t = i / 6
        w = np.interp(t, [0, .5, .85, 1], [.0165, .0160, .0125, .0055])
        y = np.interp(z, [.885, .93, .98, 1.03], [1.0475, 1.0475, 1.0435, 1.0440])
        rows.append([(w * math.sin(a), y + .0045 * math.cos(a) - .0012 * math.exp(-(a / .35) ** 2), z) for a in np.linspace(-1.9, 1.9, 7)])
    P_ = opened(np.array(rows))
    w = np.zeros((49, len(NAMES)))
    w[:, IX['jaw']] = 1
    p = grid_part('tongue', 'cloth_pelt', P_, w=w)
    if p.nrm[21:28, 1].sum() < 0:
        p = grid_part('tongue', 'cloth_pelt', P_, w=w, flip=True)
    p.piece = np.zeros(len(p.pos), int)
    return p


def eyes():
    out = []
    f, s, u = eye_frame()
    for S, sx in (('L', 1), ('R', -1)):
        m = V(sx, 1, 1)
        v, uv, fa = [EYE + f * EYE_R], [(.5, .5)], []
        rings, seg = 5, 12
        for i in range(1, rings + 1):
            th = i / rings * math.radians(78)
            for k in range(seg):
                a = 2 * math.pi * k / seg
                bulge = EYE_R * (1 + .055 * math.exp(-(th / .42) ** 2))
                v.append(EYE + f * math.cos(th) * bulge + (s * math.cos(a) + u * math.sin(a)) * math.sin(th) * bulge)
                rr = th / math.radians(78) * .5
                uv.append((.5 + rr * math.cos(a), .5 - rr * math.sin(a)))
        for k in range(seg):
            fa.append([0, 1 + k, 1 + (k + 1) % seg])
            for i in range(rings - 1):
                a, b = 1 + i * seg + k, 1 + i * seg + (k + 1) % seg
                fa += [[a, a + seg, b + seg], [a, b + seg, b]]
        v, fa = np.array(v) * m, np.array(fa)
        c = PV['eye' + S]
        nr = norm(v - c)
        if (np.cross(v[fa[0, 1]] - v[fa[0, 0]], v[fa[0, 2]] - v[fa[0, 0]]) @ nr[0]) < 0:
            fa = fa[:, ::-1]
        w = np.zeros((len(v), len(NAMES)))
        w[:, IX['eye' + S]] = 1
        p = Part('eye' + S, 'cloth_pelt', v, nr, np.array(uv) * .03, fa, w)
        p.piece = np.zeros(len(v), int)
        out.append(p)
    return out


# ---- putting it together ------------------------------------------------------------------------------------------------------
def majority(f, lab, rounds=6, least=250):
    """Straighten the borders between the UV pieces."""
    e = {}
    for i, q in enumerate(f):
        for k in range(4):
            e.setdefault(tuple(sorted((int(q[k]), int(q[(k + 1) % 4])))), []).append(i)
    pr = np.array([x for x in e.values() if len(x) == 2])
    n = lab.max() + 1
    for _ in range(rounds):
        c = np.zeros((len(f), n))
        c[np.arange(len(f)), lab] = 1.2
        np.add.at(c, pr[:, 0], np.eye(n)[lab[pr[:, 1]]])
        np.add.at(c, pr[:, 1], np.eye(n)[lab[pr[:, 0]]])
        lab = c.argmax(1)
    # specks of a label join the piece around them
    for _ in range(3):
        root = np.arange(len(f))
        same = pr[lab[pr[:, 0]] == lab[pr[:, 1]]]
        for _ in range(4000):                                  # label propagation with pointer jumping
            lo = np.minimum(root[same[:, 0]], root[same[:, 1]])
            r2 = root.copy()
            np.minimum.at(r2, same[:, 0], lo)
            np.minimum.at(r2, same[:, 1], lo)
            r2 = r2[r2]
            if (r2 == root).all():
                break
            root = r2
        size = np.bincount(root, minlength=len(f))[root]
        c = np.zeros((len(f), n))
        a, b = pr[:, 0], pr[:, 1]
        for x, y in ((a, b), (b, a)):
            m = (size[x] < least) & (lab[x] != lab[y])
            np.add.at(c, (root[x[m]], lab[y[m]]), 1)
        few = (size < least) & (c[root].sum(1) > 0)
        if not few.any():
            break
        lab[few] = c[root[few]].argmax(1)
    return lab


def flat_part(F, name, v, f, w, labels, down):
    lab = majority(f, labels)
    fuv, uv, piece = unwrap_pieces(v, f, lab, down)
    p = Part.from_faces(name, 'cloth_pelt', v, f, fuv, uv, w, normals=F.grad(v))
    pu = np.zeros(len(uv), int)
    pu[fuv.ravel()] = np.repeat(piece, 4)
    # Part.from_faces keeps no uv index: find it again by position in the list of corners
    key = {}
    for q, u in zip(f.ravel(), fuv.ravel()):
        key[(int(q), round(float(uv[u][0]), 7), round(float(uv[u][1]), 7))] = pu[u]
    p.piece = np.array([key.get((int(s_), round(float(a), 7), round(float(b), 7)), 0) for s_, (a, b) in zip(p.src, p.uv)])
    return p


def geometry(F):
    t = time.time()
    hb = surface_nets(lambda p: np.maximum(F.at(p), p[:, 2] - CUT - .018), V(-.20, -.004, -.98), V(.20, 1.16, CUT + .036), .0045)
    hh = surface_nets(lambda p: np.maximum(F.at(p), CUT - p[:, 2]), V(-.135, .80, CUT - .010), V(.135, 1.30, 1.090), .0018)
    F = animal(False)
    bv, bf = surface_nets(lambda p: np.maximum(F.at(p), p[:, 2] - CUT - .018), V(-.20, -.004, -.98), V(.20, 1.16, CUT + .036), .0075)
    hv, hf = surface_nets(lambda p: np.maximum(F.at(p), CUT - p[:, 2]), V(-.135, .80, CUT - .010), V(.135, 1.30, 1.090), .0025)
    log('field', round(time.time() - t), 's, high', len(hb[0]), len(hh[0]), 'middle', len(bv), len(hv))
    bw, hw = weights(F, bv, bf, 14, False), weights(F, hv, hf, 10, True)
    # pieces of the body
    fw, c = bw[bf].mean(1), bv[bf].mean(1)
    fn = norm(np.cross(bv[bf[:, 2]] - bv[bf[:, 0]], bv[bf[:, 3]] - bv[bf[:, 1]]))
    g = lambda *b: fw[:, [IX[x] for x in b]].sum(1)
    lab = np.where(c[:, 0] > 0, 0, 1)
    tail = g('tail1', 'tail2', 'tail3', 'tail4') > .5
    lab[tail] = np.where(c[tail, 0] > 0, 2, 3)
    k = 4
    for foot in 'fh':
        for S, sx in (('L', 1), ('R', -1)):
            leg = (g(*[foot + x + S for x in ('Upper', 'Lower', 'Paw' if foot == 'f' else 'Foot', 'Toe')]) > .5) & (c[:, 1] < (.62 if foot == 'f' else .66))
            hx = np.interp(c[:, 1], [0, .2, .5, .7], [.133, .130, .126, .105] if foot == 'f' else [.124, .122, .118, .095])
            lab[leg] = k + (c[leg, 0] * sx < hx[leg])
            k += 2
    lab[c[:, 2] > CUT + .0165] = 12                                  # the lid where the neck is cut, never seen
    down = {12: (0, -1, 0), 0: (0, -.2, -1), 1: (0, -.2, -1), 2: (0, -.7, -.7), 3: (0, -.7, -.7), **{i: (0, -1, 0) for i in range(4, 12)}}
    body = flat_part(F, 'body', bv, bf, bw, lab, down)
    # pieces of the head
    c = hv[hf].mean(1)
    fn = norm(np.cross(hv[hf[:, 2]] - hv[hf[:, 0]], hv[hf[:, 3]] - hv[hf[:, 1]]))
    fw = hw[hf].mean(1)
    lab = np.where(c[:, 0] > 0, 0, 1)
    out = Field()
    out.items = [it for it in F.items if not it[3]]
    skin = out.at(hv)[hf].mean(1)                                     # depth below the closed skin: inside the mouth
    mouth = (skin < -.0035) & (c[:, 2] > .83) & (c[:, 1] < 1.078) & (np.abs(c[:, 0]) < .034)
    lab[mouth] = np.where(c[mouth, 1] > lip_m(c[mouth, 2]), 2, 3)
    for i, S in enumerate('LR'):
        ear = fw[:, IX['ear' + S]] > .5
        nn = norm(V(.42 * (1 if S == 'L' else -1), .05, .90))
        lab[ear] = 4 + i * 2 + (fn[ear] @ nn > .1)
    lab[c[:, 2] < CUT + .0008] = 8
    hd = {8: (0, -1, 0), 0: (0, -.1, -1), 1: (0, -.1, -1), 2: (0, 0, -1), 3: (0, 0, -1), **{i: (0, 1, 0) for i in range(4, 8)}}
    head_ = flat_part(F, 'head', hv, hf, hw, lab, hd)
    for k in np.unique(head_.piece):                              # nobody looks into the mouth for long
        i = head_.piece == k
        pp = head_.pos[i]
        if ((out.at(pp) < -.0035) & (np.abs(pp[:, 0]) < .034)).mean() > .5 or pp[:, 2].max() < CUT + .004:
            head_.uv[i] *= .42
    for k in np.unique(body.piece):
        if body.pos[body.piece == k][:, 2].min() > CUT + .012:
            body.uv[body.piece == k] *= .1
    sk = out.at(head_.pos)
    q = head_.pos
    head_.inside = ((sk < -.0022) & (q[:, 2] > .83) & (q[:, 1] < 1.078) & (np.abs(q[:, 0]) < .034)).astype(float)
    # thin out; what is looked at stays dense
    f_, s_, u_ = eye_frame()
    e = np.abs(head_.pos * [1, 1, 1] - 0)
    e = np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], 1) - EYE
    prot = np.maximum.reduce([smoothstep(.022, .015, np.linalg.norm(e, axis=1)) * .35, smoothstep(.006, .002, lip_d(q)) * (q[:, 2] > CORNER - .01) * .8, smoothstep(1.035, 1.05, q[:, 2]) * .7,
                              hw[head_.src][:, [IX['earL'], IX['earR']]].sum(1) * .15, (q[:, 1] < 1.034 - gap(q[:, 2])) * smoothstep(.80, .86, q[:, 2]) * .3, smoothstep(.84, .88, q[:, 2]) * .16, smoothstep(CUT + .01, CUT + .003, q[:, 2]) * (q[:, 2] > CUT + .001) * .5]) * (1 - .9 * head_.inside)
    nb, nh = (4300, 3700) if BOSS else (2600, 2450)
    keep_inside = head_.inside
    lo_h = decimate_part(head_, nh / len(head_.tris), prot, 2.5e-4)                    # the modifier weighs protection by edge length against squared errors in m: tiny numbers
    pb = body.pos
    prot = np.maximum.reduce([smoothstep(.12, .05, pb[:, 1]) * .8, smoothstep(.66, .5, pb[:, 1]) * .35, smoothstep(CUT, CUT + .012, pb[:, 2]) * (pb[:, 2] < CUT + .016) * .5])
    lo_b = decimate_part(body, nb / len(body.tris), prot, 2.5e-4)
    sk = out.at(lo_h.pos)
    q = lo_h.pos
    lo_h.inside = ((sk < -.0020) & (q[:, 2] > .83) & (q[:, 1] < 1.078) & (np.abs(q[:, 0]) < .034)).astype(float)
    # weights of jaw and head may not mix across the lips
    for p in (lo_h, lo_b):
        p.nrm = F.grad(p.pos)
    lo_h.w = weights_at(F, lo_h.pos, hv, hf, hw)
    log('thin', len(lo_b.tris), len(lo_h.tris))
    return lo_b, lo_h, (bv, bf, bw), (hv, hf, hw), hb, hh


def weights_at(F, p, v, f, w):
    """Weights from the nearest vertex on the same side of the lips."""
    out = np.zeros((len(p), w.shape[1]))
    up_p, up_v = p[:, 1] > lip_m(p[:, 2]), v[:, 1] > lip_m(v[:, 2])
    mouth_p, mouth_v = p[:, 2] > CORNER, v[:, 2] > CORNER
    for a in (True, False):
        i = np.nonzero(up_p == a)[0]
        j = np.nonzero((up_v == a) | ~mouth_v)[0]
        r = nearest(p[i], v[j])
        r = r[0] if isinstance(r, tuple) else r
        out[i] = w[j[np.asarray(r).reshape(len(i), -1)[:, 0]]]
    return out


def morphs(p):
    """Head: snarl (lips drawn off the teeth, nose wrinkled) and blink."""
    q = p.pos
    x, y, z, s = np.abs(q[:, 0]), q[:, 1], q[:, 2], np.sign(q[:, 0])
    up = (y > lip_m(z)) & (z > CORNER - .02)
    k = smoothstep(.918, .955, z) * smoothstep(1.066, 1.045, z) * smoothstep(1.096, 1.058, y) * up * smoothstep(.006, .016, x)
    d = np.zeros_like(q)
    d[:, 1] += k * .0125
    d[:, 0] += k * s * .0040
    wr = smoothstep(.93, .965, z) * smoothstep(1.045, 1.01, z) * smoothstep(1.075, 1.092, y)
    d[:, 1] += wr * .0040 * (.6 + .4 * np.sin(z * 420))
    d[:, 2] -= wr * .004
    corner = smoothstep(.020, .004, np.hypot(z - CORNER, y - lip_m(z))) * (x > .02)
    d[:, 2] -= corner * .007
    d[:, 1] += corner * .003 * np.where(up, 1, -.3)
    d *= 1 - .85 * p.inside[:, None]
    f_, s_, u_ = eye_frame()
    e = np.stack([x, y, z], 1) - EYE
    a, b, c, r = e @ s_, e @ u_, e @ f_, np.linalg.norm(e, axis=1)
    lid = smoothstep(.0105, .0060, r - EYE_R) * smoothstep(-.006, .002, c) * smoothstep(.0215, .0150, np.abs(a))
    top = lid * smoothstep(-.0030, .0015, b)
    ang = np.arctan2(b, c)
    want = lerp(ang, -.42, np.clip(top * smoothstep(1.35, .55, ang), 0, 1))
    m = np.hypot(b, c)
    e2 = a[:, None] * s_ + (m * np.sin(want))[:, None] * u_ + (m * np.cos(want) + .0006 * top)[:, None] * f_
    bl_ = e2 - e
    bl_[:, 0] *= np.where(s == 0, 1, s)
    return {'snarl': d, 'blink': bl_}


def fur_height(p, f, short):
    """Hair by following the lie of the coat through noise: fine hairs, tufts. All in the space of the body, so no seam shows."""
    n = len(p)
    fine, tuft, broad = np.zeros(n), np.zeros(n), np.zeros(n)
    for i, s_ in enumerate(np.linspace(-1, 1, 11)):
        q = p + f * (s_ * short)[:, None]
        fine += value_noise(q * 560, 41) + .6 * value_noise(q * 980, 42)
    for s_ in np.linspace(-1, 1, 9):
        q = p + f * (s_ * short * 1.9)[:, None]
        tuft += value_noise(q * 150, 43)
        broad += value_noise(q * 62, 44)
    st = lambda a: np.clip((a - a.mean()) / (a.std() * 2.4) * .5 + .5, 0, 1)
    return st(fine), st(tuft), st(broad)


def paint(parts, low_h, size=2048):
    """All pictures of the skin atlas."""
    J_ = Part.join('all', '', parts)
    kinds = np.concatenate([np.full(len(p.pos), {'body': 0, 'head': 0, 'teeth': 1, 'claws': 2, 'tongue': 3, 'eyeL': 4, 'eyeR': 5}[p.name]) for p in parts])
    inside = np.concatenate([getattr(p, 'inside', np.zeros(len(p.pos))) for p in parts])
    texels = np.concatenate([p.texels for p in parts])
    luv = np.concatenate([p.uv0 for p in parts])                        # 0..1 in the own rectangle (teeth, eyes)
    fur_v = kinds == 0
    fl = lie(J_.pos, J_.w, norm(J_.nrm))
    one = np.eye(6)[kinds]
    at = np.concatenate([J_.pos, norm(J_.nrm), fl, inside[:, None], texels[:, None], luv, one, J_.w], 1)
    m, mask = rasterize(J_.uv, J_.tris, size, at, grow=1.0)
    q = m[mask]
    p, n, f, ins, tx, uv, kd, w = q[:, :3].astype(float), norm(q[:, 3:6]), norm(q[:, 6:9]), q[:, 9], q[:, 10], q[:, 11:13], q[:, 13:19], q[:, 19:]
    col, rough, em, hgt = np.zeros((len(q), 3)), np.full(len(q), .92), np.zeros((len(q), 2)), np.zeros(len(q))
    r = part_of(w)
    short = lerp(.013, .0065, np.clip(r['head'] + r['lower'] + r['ear'], 0, 1)) * lerp(1, .5, smoothstep(.93, 1.0, p[:, 2]))
    fine, tuft, broad = fur_height(p, f, short)
    c = coat(p, n, w)
    long_ = 1 - np.clip(r['head'] * smoothstep(.80, .88, p[:, 2]) + r['lower'] * .8 + r['ear'], 0, 1)
    shade = (.62 + .62 * fine) * lerp(1, .74 + .42 * tuft, .35 + .65 * long_) * lerp(1, .82 + .32 * broad, long_)
    col = c * shade[:, None]
    hgt = fine * .00055 + tuft * lerp(.0004, .0026, long_) + broad * .0040 * long_
    # burnt places: charred hide with cracks of cold light
    bd = bald(p)
    cell = fbm(p * 34, 4, 71)
    line = np.abs(cell - .5) + np.abs(value_noise(p * 95, 72) - .5) * .05
    crack = smoothstep(.022, .006, line) * smoothstep(.35, .8, bd)
    halo = smoothstep(.085, .01, line) * smoothstep(.3, .8, bd)
    hide = (.075 + .085 * fbm(p * 60, 3, 73))[:, None] * C(1.0, .97, 1.0) * (1 + .5 * smoothstep(.55, .75, fbm(p * 120, 2, 74)))[:, None]
    k = smoothstep(.25, .55, bd)
    col, hgt = lerp(col, hide * (1 - .6 * crack)[:, None], k[:, None]), lerp(hgt, -.0030 - .0025 * crack + .0010 * fbm(p * 180, 2, 75), k)
    rough = lerp(rough, .62, k)
    # thin veins that glimmer between the hairs of face, shoulders and legs
    vein = np.abs(fbm(p * 11 + 5, 4, 81) - .5)
    where = smoothstep(.56, .66, fbm(p * 3.1 + 9, 2, 82)) * np.clip(r['head'] * smoothstep(.98, .93, p[:, 2]) + r['lower'] + r['upper'] + r['trunk'] * .8, 0, 1)
    thin = smoothstep(.010, .0025, vein) * where * (1 - k)
    col *= (1 - .55 * thin)[:, None]
    em[:, 0] = np.clip(crack + .14 * halo * k + thin * .45, 0, 1)
    if SCARS:
        s_ = scars(p) * r['head']
        col = lerp(col, C(.33, .26, .26) * (.8 + .4 * fine)[:, None], (s_ * .92)[:, None])
        hgt = lerp(hgt, -.0022, s_)
        rough = lerp(rough, .55, s_)
        em[:, 0] = np.maximum(em[:, 0], smoothstep(.75, 1.0, s_) * .30)
    # nose, lips, mouth
    x = np.abs(p[:, 0])
    nose = smoothstep(1.0445, 1.0480, p[:, 2]) * smoothstep(1.0785, 1.0815, p[:, 1]) * smoothstep(1.1085, 1.1060, p[:, 1]) * r['head']
    lip = smoothstep(.0052, .0026, lip_d(p)) * smoothstep(CORNER - .010, CORNER, p[:, 2]) * (r['head'] > .5)
    pores = fbm(p * 900, 2, 91)
    dark_ = np.maximum(nose, lip * .95)
    col = lerp(col, C(.050, .047, .050) * (.7 + .6 * pores)[:, None], dark_[:, None])
    hgt = lerp(hgt, .0007 * pores, dark_)
    rough = lerp(rough, .34 + .15 * pores, dark_)
    folds_ = .5 + .5 * np.sin(p[:, 2] * 1100 + 6 * value_noise(p * 90, 92))
    flesh = lerp(C(.30, .13, .13), C(.13, .06, .065), (.4 + .6 * value_noise(p * 130, 93))[:, None])
    col = lerp(col, flesh * (.75 + .25 * folds_)[:, None], ins[:, None])
    hgt = lerp(hgt, .0006 * folds_, ins)
    rough = lerp(rough, .30, ins)
    # teeth, claws, tongue
    t = uv[:, 1]
    bone = lerp(C(.42, .33, .20), C(.80, .76, .66), smoothstep(.0, .55, t)[:, None]) * (.85 + .3 * fbm(p * 420, 2, 94))[:, None]
    if BOSS:
        bone = bone * C(.92, .84, .70)
    horn = lerp(C(.13, .115, .105), C(.30, .28, .26), smoothstep(.3, 1, t)[:, None]) * (.8 + .4 * value_noise(p * 700, 95))[:, None]
    ton = C(.44, .20, .20) * (.8 + .35 * value_noise(p * 900, 96))[:, None]
    for i, (cc, rr) in enumerate(((bone, .28), (horn, .45), (ton, .30))):
        kk = kd[:, i + 1] > .5
        col[kk], rough[kk], hgt[kk], em[kk] = cc[kk], rr, 0, 0
    # eyes: brown as they were in life; the cold light lies over them in the picture of the glow (second channel)
    for i in (4, 5):
        kk = kd[:, i] > .5
        d = (uv[kk] - .5) * 2
        rad, an = np.hypot(d[:, 0], d[:, 1]), np.arctan2(d[:, 1], d[:, 0])
        fib = value_noise(np.stack([an * 9, rad * 5, rad * 0 + i], 1), 97) * .6 + value_noise(np.stack([an * 26, rad * 9, rad * 0 + i], 1), 98) * .4
        iris = lerp(C(.42, .235, .085), C(.20, .095, .035), smoothstep(.30, .52, rad)[:, None]) * (.65 + .75 * fib)[:, None]
        iris = lerp(iris, C(.035, .022, .018), smoothstep(.47, .56, rad)[:, None])
        white = lerp(C(.52, .47, .43), C(.10, .06, .055), smoothstep(.62, .85, rad)[:, None])
        cc = lerp(iris, white, smoothstep(.55, .62, rad)[:, None])
        cc = lerp(cc, C(.006, .006, .007), smoothstep(.215, .175, rad)[:, None])
        if BOSS and i == 5:                                   # blind: clouded, no light in it
            cc = lerp(C(.50, .53, .55) * (.8 + .3 * fib)[:, None], C(.33, .29, .28), smoothstep(.50, .75, rad)[:, None])
        col[kk], rough[kk], hgt[kk] = cc, .08, 0
        glow = smoothstep(.60, .50, rad) * (.45 + .55 * fib) * (1 - .70 * smoothstep(.19, .12, rad)) + .10 * smoothstep(.9, .5, rad)
        em[kk, 0], em[kk, 1] = 0, 0 if BOSS and i == 5 else glow
    back = lambda a: _spread(a, mask, size)
    H_, T_ = back(hgt[:, None])[..., 0], back(tx[:, None])[..., 0]
    nf = height_to_normal(H_, 1 / np.maximum(T_ * size, 1), 1.0)
    return dict(color=back(np.clip(col, 0, 1)), rough=back(rough[:, None])[..., 0], glow=back(em), normal=nf, mask=mask, metal=np.zeros((size, size)))


def _spread(a, mask, size):
    o = np.zeros((size, size, a.shape[1]), np.float32)
    o[mask] = a
    return push_pull(o, mask)


def half(a):
    h, w = a.shape[0] // 2, a.shape[1] // 2
    return a[:h * 2, :w * 2].reshape(h, 2, w, 2, -1).mean((1, 3))


# ---- the fur ------------------------------------------------------------------------------------------------------------------
LANES = {f'{r}{c}': dict(cell=(c * .125, r * .5, .125, .5), **o) for r, row in enumerate((
    # long guard hair, tufts that part at the tips
    [dict(clumps=5, hairs=34, stray=9, length=(.62, 1.0), tight=.80, spread=1.15, drift=.5, width=(1.5, 2.5), wave=.05, frizz=.018, depth=.35, edge=.10)] * 8,
    # dense short coat
    [dict(clumps=8, hairs=30, stray=10, length=(.55, .95), tight=.62, spread=1.35, drift=.35, width=(1.5, 2.4), wave=.03, frizz=.015, depth=.35, edge=.09)] * 6
    + [dict(clumps=3, hairs=16, stray=12, length=(.65, 1.0), tight=.85, spread=.9, drift=.7, width=(1.4, 2.3), wave=.08, frizz=.03, depth=.35, edge=.16)] * 2)) for c, o in enumerate(row)}


def fur(mid, count, seed=4, rich=1.0):
    """Locks over the whole coat: many where it is long, none on face and feet."""
    r_ = np.random.default_rng(seed)
    (bv, bf, bw), (hv, hf, hw) = mid
    v, w = np.concatenate([bv, hv]), np.concatenate([bw, hw])
    f = np.concatenate([bf, hf + len(bv)])
    keep = ~((v[f].mean(1)[:, 2] > CUT) & (np.arange(len(f)) < len(bf)))
    f = f[keep]
    S = Surface(v, f)
    t = tri_faces(f)
    a = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1) / 2
    vn = vertex_normals(v, f)
    c, cn, cw = v[t].mean(1), norm(vn[t].mean(1)), w[t].mean(1)
    L = hair_length(c, cn, cw)
    bd = bald(c)
    x = np.abs(c[:, 0])
    ridge = smoothstep(.050, .018, x) * smoothstep(.55, .85, cn[:, 1]) * smoothstep(-.60, -.45, c[:, 2]) * (1 - part_of(cw)['tail'])
    slit = smoothstep(.018, .032, lip_d(c)) + (c[:, 2] < .80)
    dens = np.where(L > .02, 1 / np.maximum(L, .03) ** 1.15, 0) * (1 - smoothstep(.15, .45, bd)) * (1 + 1.4 * ridge) * np.clip(slit, 0, 1)
    dens *= lerp(1, .45, smoothstep(.55, .25, np.abs(cn[:, 0]) + np.abs(cn[:, 1])) * 0)
    dens *= 1 + 1.6 * part_of(cw)['tail']
    dens *= np.where((cn[:, 0] * np.sign(c[:, 0]) < -.2) & (part_of(cw)['upper'] + part_of(cw)['lower'] > .5), .12, 1)                    # inside of the legs
    prob = a * dens
    prob /= prob.sum()
    pick = r_.choice(len(t), count * 5, p=prob)
    bc = r_.dirichlet((1, 1, 1), len(pick))
    P_ = np.einsum('ij,ijk->ik', bc, v[t[pick]])
    # even spacing: drop whoever comes too close to an earlier one
    space = np.clip(L[pick], .03, .14) * .20 / math.sqrt(rich)
    cell, take = {}, []
    h = .05
    for i, p in enumerate(P_):
        k = tuple((p // h).astype(int))
        if any(np.sum((P_[j] - p) ** 2) < (min(space[i], space[j]) * (.6 if ridge[pick[i]] > .5 else 1)) ** 2 for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) for j in cell.get((k[0] + dx, k[1] + dy, k[2] + dz), ())):
            continue
        cell.setdefault(k, []).append(i)
        take.append(i)
        if len(take) >= count:
            break
    take = np.array(take)
    tr, P_ = pick[take], P_[take]
    n = norm(np.einsum('ij,ijk->ik', bc[take], vn[t[tr]]))
    W = np.einsum('ij,ijk->ik', bc[take], w[t[tr]])
    len_, rg = hair_length(P_, n, W) * r_.uniform(.80, 1.20, len(take)), ridge[tr]
    len_ = np.maximum(len_, .035)
    R = part_of(W)
    order = np.argsort(P_[:, 2])
    fl0 = lambda q, nn: lie(q[None], W_near(q), nn[None])[0]
    from mathutils.kdtree import KDTree
    kd = KDTree(len(P_))
    for i, q in enumerate(P_):
        kd.insert(tuple(q), i)
    kd.balance()
    W_near = lambda q: W[[kd.find(tuple(q))[1]]]
    lift = len_ * (.13 - .05 * np.clip(R['trunk'] + R['upper'], 0, 1) * (1 - rg) + .10 * R['neck'] + .16 * R['tail'] + .05 * R['head']) + rg * len_ * (.30 if BOSS else .16)
    lay = np.clip(.55 + .25 * r_.uniform(-1, 1, len(take)) + .25 * rg, .15, 1)
    wide = (1 - .35 * R['tail']) * np.clip(len_ * lerp(.46, .30, np.clip(R['trunk'] + R['upper'], 0, 1)), .020, .042) * r_.uniform(.85, 1.2, len(take)) * (1 - .50 * rg)
    long_ = len_ > .095
    locks = []
    for sg, sel in ((3 if BOSS else 2, np.nonzero(~long_)[0]), (4 if BOSS else 3, np.nonzero(long_)[0])):
        if not len(sel):
            continue
        got = grow_locks(S, P_[sel], lambda q, nn, tt: fl0(q, nn), len_[sel], lift[sel], wide[sel], layer=lay[sel], segs=sg, rng_=r_, roll=.22, stand=.30, sag=.35, gap=.0012, free=.70, taper=.25, noise=.25, lift_at=.6)
        for i, g in zip(sel, got):
            g.update(i=i, long=bool(long_[i]), glow=float(rg[i]))
            if rg[i] > .3:                                     # the ridge stands up: tilt the lock away from the back
                up = n[i]
                k = np.linspace(0, 1, len(g['p']))[:, None]
                g['p'] = g['p'] + up * (k ** 1.1) * len_[i] * (.30 if BOSS else .22) * rg[i] * r_.uniform(.7, 1.25) + V(1, 0, 0) * k * r_.normal(0, .012)
                if r_.random() < .45:                         # turned on edge, so it can be seen from the side
                    s0 = np.linalg.norm(g['s'], axis=1, keepdims=True)
                    al = norm(np.gradient(g['p'], axis=0))
                    g['s'] = norm(np.cross(V(1, 0, 0) * 1.0 + r_.normal(0, .25, 3), al)) * s0
                    g['n'] = norm(g['n'] + V(np.sign(r_.normal()), 0, 0) * .5)
            locks.append(g)
    rects = []
    for g in locks:
        row, lanes = (0, 8) if len_[g['i']] > .045 else (1, 6)
        c_ = int(r_.integers(0, lanes)) if g['glow'] < .3 or r_.random() < .5 else 6 + int(r_.integers(0, 2))
        rects.append(lane_rect(LANES[f'{1 if c_ >= 6 and not (row == 0) else row}{c_}']['cell'], r_))
    cols = 2
    p = hair_cards('fur', 'hair_fur', locks, rects, np.zeros((1, len(NAMES))), cols=cols, round_=.55, bow=.14)
    # weights, colour and light per lock
    m = [len(g['p']) for g in locks]
    ix = np.concatenate([np.full(cols * k, i) for i, k in enumerate(m)])
    root = np.array([g['i'] for g in locks])
    p.w = W[root][ix].astype(np.float32)
    t_ = p.hair[:, 0]
    cc = coat(P_[root], n[root], W[root])
    dark_tip = smoothstep(.45, .25, luminance(cc))
    own = coat(p.pos, n[root][ix], W[root][ix])                                                   # the pattern runs on through the locks
    tone = lerp(.96, 1.10, t_)[:, None] * (.3 * cc[ix] + .7 * own) * r_.uniform(.95, 1.05, len(cc))[ix][:, None]
    tone = lerp(tone, tone * lerp(1.25, .90, t_)[:, None], dark_tip[ix][:, None])                          # dark guard hairs over a paler undercoat
    p.color = srgb_lin(np.clip(tone, 0, 1))
    veil = smoothstep(.6, .9, R['trunk'] + R['upper'] + R['lower']) * (len_ < .092) * (rg < .15)                      # the short coat of the body: drawn as a thin veil
    p.hair[:, 1] = lerp(lerp(.15, 1, p.hair[:, 1]), 0, (veil > .5)[root][ix])
    glow = np.array([g['glow'] for g in locks])
    p.hair[:, 3] = np.where(glow > .35, np.clip(glow, 0, 1), 0)[ix]
    p.nrm = norm(.18 * norm(p.nrm) + .82 * n[root][ix])                                    # lit like the body they grow on: no scales
    log('fur', len(locks), 'locks', len(p.tris), 'triangles', 'ridge', int((glow > .35).sum()))
    return p


def fur_pictures():
    m = cached('wolf-lanes', ['b', LANES], lambda: hair_lanes(LANES, size=2048, samples=32, seed=8))
    return hair_paint(m, [(.6, (.50, .50, .50), (.74, .74, .74)), (.25, (.34, .34, .35), (.52, .52, .52)), (.15, (.78, .78, .77), (.90, .90, .89))], size=1024, root=.74, deep=.74, gain=1.30, vary=.6)


def build():
    F = animal()
    body, head_, midb, midh, hb, hh = geometry(F)
    if '--thin' in sys.argv:                                     # only look at the thinned meshes
        for n in ('headside', 'headq', 'headf'):
            render([{'v': p.pos, 'f': p.tris, 'color': (.55, .55, .55), 'smooth': False} for p in (body, head_)], os.path.join(WORK, f'{WHO}-{n}.png'), n, (760, 560), 8)
        return
    head_.morphs = morphs(head_)
    parts = [body, head_, teeth(), claws(), tongue(), *eyes()]
    pack_parts(parts, margin=.004, density={'head': 2.1, 'teeth': 2.2, 'claws': 1.6, 'tongue': 1.0, 'eyeL': 3.4, 'eyeR': 3.4})
    for p in parts:
        d = p.metric - p.metric.min(0)
        p.uv0 = d / np.maximum(d.max(0), 1e-9)
    pic = paint(parts, head_)
    high = (np.concatenate([hb[0], hh[0]]), np.concatenate([hb[1], hh[1] + len(hb[0])]))
    skin = [body, head_]
    bk = bake(skin, high=high, size=2048, extrusion=.006, ray=.02, ao=True, ao_samples=24, ao_dist=.16)
    m = push_pull(np.concatenate([bk['normal'], bk['ao'][..., None]], 2), rasterize(np.concatenate([body.uv, head_.uv]), np.concatenate([body.tris, head_.tris + len(body.pos)]), 2048, np.zeros((len(body.pos) + len(head_.pos), 1)), grow=.4)[1])
    small = np.ones((2048, 2048), bool)
    hm = rasterize(np.concatenate([p.uv for p in parts[2:]]), np.concatenate([p.tris + o for p, o in zip(parts[2:], np.cumsum([0] + [len(p.pos) for p in parts[2:]]))]), 2048, np.zeros((sum(len(p.pos) for p in parts[2:]), 1)), grow=3)[1]
    m[hm] = [.5, .5, 1, .85]
    normal = blend_normals(m[..., :3], pic['normal'], 1.0)
    ao = np.clip(m[..., 3], 0, 1) ** .9
    orm = np.stack([ao, pic['rough'], np.zeros_like(ao)], -1)
    color = pic['color'] * lerp(.55, 1.0, smoothstep(.15, .85, ao))[..., None]
    glow = np.concatenate([pic['glow'], np.zeros((2048, 2048, 1), np.float32)], 2)
    skin = Part.join('pelt', 'cloth_pelt', parts)
    z, k = skin.pos[:, 2].copy(), skin.pos[:, 2] > .895                         # a wolf's muzzle: a little shorter and broader than it was modelled
    skin.pos[k, 2] = .895 + (z[k] - .895) * .90
    skin.pos[:, 0] *= 1 + .09 * smoothstep(.895, .95, z)
    hair = fur((midb, midh), 1220 if not BOSS else 1640)
    rgba, strand = fur_pictures()
    rig = Rig()
    f_, _, _ = eye_frame()
    for name, bone, pos in (('head', 'head', (0, 1.12, .84)), ('chest', 'chest', (0, .78, .28)), ('back', 'spine', (0, 1.0, -.06)), ('mouth', 'head', (0, 1.055, 1.030))):
        rig.socket(name, bone, pos)
    eye_rects = []
    for p in parts[-2:]:
        lo, hi = p.uv.min(0), p.uv.max(0)
        eye_rects.append([round(float(x), 5) for x in (*lo, *(hi - lo))])
    s2 = lambda a: half(a) if True else a
    mats = {'cloth_pelt': dict(color=color, normal=normal, orm=half(s2(orm)), emissive=s2(glow), emissiveFactor=[1, 1, 1], quality=80, normalQuality=82, ormQuality=74, extras={'eyes': eye_rects, 'metres': 1 / float(np.median(body.texels))}),
            'hair_fur': dict(color=rgba, normal=strand, alphaMode='MASK', alphaCutoff=.4, doubleSided=True, roughness=.8, quality=80, normalQuality=74, extras={'hair': 2})}
    for k, a in (('color', color), ('normal', normal), ('glow', glow), ('orm', orm), ('fur', rgba[..., :3]), ('alpha', rgba[..., 3:]), ('strand', strand)):
        save_img(a, os.path.join(WORK, f'{WHO}-{k}.png'))
    info = write_glb(os.path.join(OUT, WHO + '.glb'), rig, [skin, hair], mats, extras={'beast': 1})
    return info


PICS = {'side': ((4.4, .8, .05), (0, .66, .05), 20), 'front': ((.9, 1.0, 4.2), (0, .66, .1), 20), 'back': ((-1.8, 1.4, -3.9), (0, .62, 0), 22), 'headside': ((1.2, 1.12, .9), (0, 1.12, .88), 22),
        'headq': ((.62, 1.25, 1.75), (0, 1.12, .9), 22), 'headf': ((0, 1.10, 2.1), (0, 1.12, .9), 18)}
for n, (c, l, fov) in PICS.items():
    VIEWS[n] = (list(c), list(l), fov)

if __name__ == '__main__':
    if '--shape' in sys.argv:
        F = animal()
        bv, bf = surface_nets(lambda p: np.maximum(F.at(p), p[:, 2] - CUT - .018), V(-.20, -.004, -.98), V(.20, 1.16, CUT + .036), .005)
        hv, hf = surface_nets(lambda p: np.maximum(F.at(p), CUT - p[:, 2]), V(-.135, .80, CUT - .010), V(.135, 1.30, 1.090), .0020)
        for n in PICS:
            render([{'v': bv, 'f': bf, 'color': (.55, .55, .55)}, {'v': hv, 'f': hf, 'color': (.6, .6, .6)}], os.path.join(OUT, f'{WHO}-{n}.png'), n, (760, 560), 8)
    else:
        build()
