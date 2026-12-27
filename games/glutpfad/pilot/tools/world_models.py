# Models of the world: buildings and yard things (built here), decimated scans, trees put together from baked sprays.
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from world_common import *
from world_mesh import *

TAU = 2 * np.pi


# ------------------------------------------------------------------ decimated scans

def decimate(pr, tris, layer, uvmap=None, sharp=False):
    """Collapse a scanned mesh to about `tris` triangles; keeps its unwrapping, so the scanned normal map still fits."""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # weld positions first: scans are split along their seams and would tear there
    key = np.round(pr['pos'], 5)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    me = bpy.data.meshes.new('d')
    P = pr['pos'][first]
    t = inv[pr['tri']]
    ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])
    t, src = t[ok], pr['tri'][ok]
    me.from_pydata(P.tolist(), [], t.tolist())
    uv = pr['uv'][src.ravel()].astype('f4')
    me.uv_layers.new(name='uv').data.foreach_set('uv', uv.ravel())
    o = bpy.data.objects.new('d', me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1, tris / len(t))
    m.use_collapse_triangulate = True
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    e = ev.to_mesh()
    e.calc_loop_triangles()
    n = len(e.loop_triangles)
    lt = np.empty(n * 3, 'i4')
    e.loop_triangles.foreach_get('loops', lt)
    vi = np.empty(len(e.loops), 'i4')
    e.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(e.vertices) * 3, 'f4')
    e.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    uo = np.empty(len(e.loops) * 2, 'f4')
    e.uv_layers[0].data.foreach_get('uv', uo)
    uo = uo.reshape(-1, 2)
    v, u = vi[lt], uo[lt]
    T = np.arange(n * 3).reshape(-1, 3)
    N = normals(co, v.reshape(-1, 3))[v]
    if uvmap:
        u = u * uvmap[2] + np.array(uvmap[:2])
    return dict(pos=co[v].astype(float), nor=N, uv=u, tri=T, layer=layer)


def lathe(M, prof, n, layer, tex=1.0, wob=0.0, tint=None, seed=0, close=True):
    r, y = np.array(prof, float).T
    s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(r), np.diff(y)))])
    R = max(r)
    rep = max(1, round(TAU * R / tex))

    def fn(u, v):
        k = v * (len(r) - 1)
        rr, yy = np.interp(k, range(len(r)), r), np.interp(k, range(len(r)), y)
        a = u * TAU
        P = np.stack([np.sin(a) * rr, yy, np.cos(a) * rr], 1)
        if wob:
            d = noise(np.stack([np.sin(a) * 2, yy * 2.2, np.cos(a) * 2], 1), 1.3, seed) * wob
            P[:, 0] += np.sin(a) * d
            P[:, 2] += np.cos(a) * d
        return P
    M.grid(fn, n, len(r) - 1, layer, lambda u, v: (u * rep, np.interp(v * (len(r) - 1), range(len(r)), s) / tex), tint=tint)
    q = M.parts[-1]                              # close the seam in the shading
    nv = len(r)
    q['n'][:nv] = q['n'][-nv:] = unit(q['n'][:nv] + q['n'][-nv:])


# ------------------------------------------------------------------ houses

def loop(w, d, r):
    """Rounded rectangle as function of 0…1 → x, z, outward normal, arc length."""
    pts, L = [], 0
    for (cx, cz, a0) in ((w / 2 - r, d / 2 - r, 0), (w / 2 - r, -d / 2 + r, np.pi / 2), (-w / 2 + r, -d / 2 + r, np.pi), (-w / 2 + r, d / 2 - r, 1.5 * np.pi)):
        for k in range(3):
            a = a0 + k / 2 * np.pi / 2
            pts.append((cx + np.sin(a) * r, cz + np.cos(a) * r))
    P = np.array(pts + pts[:1])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    return P, s


def shell(M, w, d, y0, y1, layer, tex, step, disp, r=.12, bulge=0.0, tint=None, seed=0, top=None):
    """Wall ring from y0 to y1, displaced by noise."""
    P, s = loop(w, d, r)
    base = np.unique(np.concatenate([s, np.arange(0, s[-1], step)]))
    base = base[np.concatenate([[True], np.diff(base) > .02])]
    base[-1] = s[-1]
    nv = max(1, int(round((y1 - y0) / step)))
    nu = len(base) - 1
    rep = round(s[-1] / tex)

    def fn(u, v):
        t = np.interp(u * nu, range(nu + 1), base)
        x, z = np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])
        q = np.stack([x, y0 + (y1 - y0) * v, z], 1)
        n = unit(np.stack([x / w, 0 * x, z / d], 1) * 1.0)
        n = np.where(np.abs(np.abs(x) - w / 2)[:, None] < .02, np.stack([np.sign(x), 0 * x, 0 * x], 1), np.where(np.abs(np.abs(z) - d / 2)[:, None] < .02, np.stack([0 * x, 0 * x, np.sign(z)], 1), n))
        k = noise(q, 1.7, seed) * disp + noise(q, .5, seed + 3) * bulge
        return q + n * k[:, None]
    M.grid(fn, nu, nv, layer, lambda u, v: (np.interp(u * nu, range(nu + 1), base) / s[-1] * rep, (y1 - (y0 + (y1 - y0) * v)) / tex), tint=tint)
    q = M.parts[-1]
    q['n'][:nv + 1] = q['n'][-nv - 1:] = unit(q['n'][:nv + 1] + q['n'][-nv - 1:])


DARK = (.62, .56, .50)          # tarred timber
WARM = (1.0, .92, .82)


def frame(M, L, h, bays, brace=True, mid=True, t=.19):
    """Timber frame in the wall plane: x along the wall, z outwards."""
    rng, z = M.rng, .035
    b = lambda a, c, w=t: M.beam([a[0], a[1], z], [c[0], c[1], z], w, .13, WOOD, up=(0, 0, 1), tint=DARK, wob=.014, seg=1.0, back=False, caps=False)
    b((-L / 2 - .02, t / 2), (L / 2 + .02, t / 2), t * 1.05)
    b((-L / 2 - .02, h - t / 2), (L / 2 + .02, h - t / 2), t * 1.05)
    xs = np.linspace(-L / 2 + t / 2, L / 2 - t / 2, bays + 1)
    for k, x in enumerate(xs):
        dx = 0 if k in (0, bays) else rng.uniform(-.06, .06)
        b((x + dx, t), (x + dx + rng.uniform(-.02, .02), h - t), t * rng.uniform(.9, 1.12))
    if mid:
        for k in range(bays):
            if rng.random() < .75:
                y = h * rng.uniform(.47, .56)
                b((xs[k] + t / 2, y), (xs[k + 1] - t / 2, y + rng.uniform(-.03, .03)), t * .8)
    if brace:
        b((xs[0] + .07, h * .12), (xs[1] - .08, h - t), t * .85)
        b((xs[-1] - .07, h * .12), (xs[-2] + .08, h - t), t * .85)


def window(M, x, y, lit, w=.62, h=.74, shut=0):
    rng = M.rng
    n = 2
    z = .03
    glass = (.95, .52, .20) if lit else (.02, .025, .035)
    M.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], PLASTER, tint=np.array(glass), glow=(.75 if lit else 0),
           uv=((0, .3), (.3, .3), (.3, 0), (0, 0)))
    f = lambda a, b, s, d=.15, o=0.05: M.beam([a[0], a[1], z + o], [b[0], b[1], z + o], s, d, WOOD, up=(0, 0, 1), tint=DARK, wob=.004, seg=3, back=False, caps=d > .16)
    f((x - w / 2 - .16, y - .06), (x + w / 2 + .16, y - .06), .11, .24, .08)
    f((x - w / 2 - .12, y + h + .05), (x + w / 2 + .12, y + h + .05), .11, .19)
    f((x - w / 2 - .05, y), (x - w / 2 - .05, y + h), .10)
    f((x + w / 2 + .05, y), (x + w / 2 + .05, y + h), .10)
    f((x, y), (x, y + h), .045, .05, .015)
    f((x - w / 2, y + h * .54), (x + w / 2, y + h * .54), .04, .05, .015)
    for s in (-1, 1):
        for k in (() if M.cheap else (2,)):                 # lead bars
            f((x + s * w * .25 - .003, y), (x + s * w * .25, y + h), .014, .02, .004)
    if shut:
        for s in (-1, 1):
            a = rng.uniform(.10, .35)
            M.push(x + s * (w / 2 + .10), y - .02, z + .07, yaw=s * a)
            M.beam([s * w * .25, 0, 0], [s * w * .25, h + .04, 0], w * .49, .035, PLANK, up=(0, 0, 1), tint=(.62, .72, .66), wob=.003, seg=3, tex=.9)
            for yy in (.12, h - .1):
                M.beam([s * .02, yy, .028], [s * w * .47, yy, .028], .07, .025, WOOD, up=(0, 0, 1), tint=DARK, wob=.002, seg=3)
            M.pop()


def door(M, x, w=1.02, h=1.95):
    n = 5
    for k in range(n):
        a = x - w / 2 + (k + .5) * w / n
        M.beam([a, .02, .05], [a, h, .05], w / n * 1.0, .06, PLANK, up=(0, 0, 1), tint=(.72, .62, .55), wob=.003, seg=3, back=False, caps=False, cham=.12, tex=.9)
    M.quad([x - w / 2, 0, .03], [x + w / 2, 0, .03], [x + w / 2, h, .03], [x - w / 2, h, .03], WOOD, tint=(.1, .1, .1))
    for y in (.35, 1.6):
        M.beam([x - w / 2 + .02, y, .095], [x + w * .33, y, .095], .06, .018, WOOD, up=(0, 0, 1), tint=(.28, .27, .28), wob=.003, seg=3)
    M.beam([x + w * .33, h * .47, .09], [x + w * .33, h * .47, .15], .05, .05, WOOD, tint=(.3, .28, .27), seg=3)
    for s in (-1, 1):
        M.beam([x + s * (w / 2 + .09), -.05, .06], [x + s * (w / 2 + .09), h + .1, .06], .17, .22, WOOD, up=(0, 0, 1), tint=DARK)
    M.beam([x - w / 2 - .28, h + .11, .07], [x + w / 2 + .28, h + .11, .07], .22, .24, WOOD, up=(0, 0, 1), tint=DARK)


def thatch(M, w, d, y, rise, over=.55, thick=.40, sag=.17, seed=0):
    """Reed roof with thickness: one skin from the ridge over the rounded eave to the inside; sagging ridge, uneven eaves."""
    rng = M.rng
    L = w + 2 * over
    run = d / 2 + over
    pitch = np.arctan2(rise, d / 2)
    ln = run / np.cos(pitch)
    sl, out = np.array([np.cos(pitch), -np.sin(pitch)]), np.array([np.sin(pitch), np.cos(pitch)])     # (z, y) along and off the slope
    ry = y + rise
    prof = [(0.0, 1.0)] + [(t, 1.0 + .10 * np.sin(t * np.pi)) for t in (.12, .26, .42, .58, .74, .88)] + [(.965, .96), (1.0, .72), (1.004, .38), (.98, .10), (.9, .0), (.5, .0), (.1, .0)]
    q = np.array([[0 + sl[0] * t * ln + out[0] * o * thick, ry + sl[1] * t * ln + out[1] * o * thick] for t, o in prof])
    q[0, 0] = 0
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    nu = int(round(L / (1.6 if M.cheap else .62)))
    for side in (1, -1):
        def fn(u, v):
            k = v * (len(q) - 1)
            z, yy = np.interp(k, range(len(q)), q[:, 0]), np.interp(k, range(len(q)), q[:, 1])
            t = np.interp(k, range(len(q)), [p[0] for p in prof])
            o = np.interp(k, range(len(q)), [p[1] for p in prof])
            x = (u - .5) * L
            ends = np.clip((np.abs(u - .5) * L - (L / 2 - .35)) / .35, 0, 1)
            s = -sag * (1 - (2 * u - 1) ** 2) * (1 - .55 * t) + .05 * ends * (1 - t)
            Q = np.stack([x, yy + s, z * side], 1)
            nn = noise(Q * [1, 1, 1], 1.1, seed) * .055 + noise(Q, 3.1, seed + 1) * .022
            eave = np.clip((t - .85) / .15, 0, 1)
            Q[:, 1] += nn * out[1] * np.clip(o, 0, 1) + eave * noise(np.stack([x, x * 0, x * 0 + side], 1), 1.9, seed + 5) * .05
            Q[:, 2] += side * nn * out[0] * np.clip(o, 0, 1)
            Q[:, 0] -= np.sign(x) * ends * .05 * (1 - np.clip(o, 0, 1))
            return Q
        nv = len(q) - 1

        def tint(P):
            return None
        M.grid(fn, nu, nv, THATCH, lambda u, v: (u * L / 2.6 + seed * .37, np.interp(v * nv, range(nv + 1), arc) / 2.6), flip=side > 0)
        pt = M.parts[-1]
        k = np.tile(np.arange(nv + 1), nu + 1)
        shade = np.array([1.12, 1.08, 1.05, 1.0, .97, .93, .88, .74, .56, .45, .36, .3, .3, .3])[k]
        moss = np.clip(noise(pt['p'], .55, 70 + seed) * 1.6 - .1, 0, 1) * np.clip(1.2 - np.abs(k - 5) / 6, 0, 1) * (.9 if side < 0 else .45)
        pt['c'] = shade[:, None] * (1 - moss[:, None] * np.array([.34, .12, .48]))
        # gable faces: cut reed ends between outer and inner skin
        for e in (0, nu):
            R = pt['p'][e * (nv + 1):(e + 1) * (nv + 1)]
            a, b = np.arange(0, 9), np.array([13, 13, 12, 12, 12, 11, 11, 10, 9])
            idx = np.concatenate([a, b])
            Q = R[idx]
            T = []
            for i in range(8):
                T += [[i, i + 1, i + 10], [i, i + 10, i + 9]]
            T = np.array(T)
            if (e == 0) == (side < 0):
                T = T[:, ::-1]
            uv = np.stack([np.concatenate([np.zeros(9), np.full(9, .16)]), np.tile(np.linspace(0, ln, 9), 2) / 1.3], 1)
            M.add(Q, T, uv, THATCH, col=np.ones((18, 3)) * np.array([.62, .58, .52]))
    if not M.cheap:                                     # single straws stick out of the eaves and the gable edges
        rng2 = np.random.default_rng(700 + seed)
        P, T, uv, C, N = [], [], [], [], []
        def straw(p, d, ln, wd, side, shade):
            i = len(P)
            P.extend([p - side * wd, p + side * wd, p + d * ln])
            T.extend([[i, i + 1, i + 2], [i, i + 2, i + 1]])
            u0 = rng2.random()
            uv.extend([(u0, 0), (u0 + .05, 0), (u0 + .025, .2)])
            C.extend([np.ones(3) * shade * k for k in (.55, .55, 1.15)])
            N.extend([unit(np.array([0, .35, 0]) + d)] * 3)
        for side in (1, -1):
            for x in np.arange(-L / 2 + .02, L / 2, .028 if L > 4 else .05):
                x = x + rng2.uniform(-.02, .02)
                t = rng2.uniform(.93, .995)
                s_ = -sag * (1 - (2 * x / L) ** 2) * (1 - .55 * t)
                o = rng2.uniform(.08, .62) * thick
                p = np.array([x, ry + sl[1] * t * ln + out[1] * o + s_, side * (sl[0] * t * ln + out[0] * o)])
                d = unit(np.array([rng2.uniform(-.25, .25), sl[1] - rng2.uniform(.0, .55), side * sl[0]]))
                straw(p, d, rng2.uniform(.07, .24), rng2.uniform(.006, .016), np.array([1., 0, 0]), rng2.uniform(.7, 1.25))
            for e in (-1, 1):
                for t in np.arange(.04, .98, .012 if L > 4 else .03):
                    o = rng2.uniform(.15, .95) * thick
                    p = np.array([e * (L / 2 - .03), ry + sl[1] * t * ln + out[1] * o, side * (sl[0] * t * ln + out[0] * o)])
                    d = unit(np.array([e * rng2.uniform(.25, .8), sl[1] * .9, side * sl[0]]))
                    straw(p, d, rng2.uniform(.05, .17), rng2.uniform(.005, .013), np.array([0., sl[1], side * sl[0]]), rng2.uniform(.6, 1.1))
        M.add(P, T, uv, THATCH, col=np.array(C), N=N)
    # ridge: a second, tighter layer with a scalloped edge held down by hazel rods
    rw = .62

    def rf(u, v):
        x = (u - .5) * (L + .12)
        a = (v - .5) * 2
        t = np.abs(a) * rw * (1 + .13 * np.abs(np.sin(x * np.pi / .55)) * (np.abs(a) > .8))
        s = -sag * (1 - (2 * u - 1) ** 2) + .02 * np.sin(u * 31)
        r = np.clip(1 - np.abs(a) * 3, 0, 1) * .06
        lift = thick * 1.02 + .085 * (np.abs(a) < .93)
        z = np.sign(a) * (sl[0] * t + out[0] * lift * np.clip(np.abs(a) * 3, 0, 1))
        return np.stack([x, ry + s + sl[1] * t + out[1] * lift + r + noise(np.stack([x, a, a * 0], 1), 2.2, seed + 8) * .02, z], 1)
    rn = 5 if M.cheap else int(L / .3)
    M.grid(rf, rn, 8, THATCH, lambda u, v: (u * L / 1.9, v * .7), flip=True, tint=(.98, .92, .80))
    pt = M.parts[-1]
    pt['c'][:] *= np.tile(np.array([.5, .85, 1, 1.05, 1.1, 1.05, 1, .85, .5]), rn + 1)[:, None]
    for sgn in (() if M.cheap else (1, -1)):
        for t in (.22, .5):
            pts = [np.array([x, ry - sag * (1 - (2 * x / L) ** 2) + sl[1] * t + out[1] * (thick + .115), sgn * (sl[0] * t + out[0] * (thick + .115))]) for x in np.linspace(-L / 2, L / 2, 6)]
            for a, b in zip(pts, pts[1:]):
                M.beam(a, b, .035, .035, WOOD, tint=(.85, .72, .58), wob=.008, seg=2, caps=False, back=False)


def gable(M, x, d, y, rise, side, lit, seed):
    """Plastered gable with king post and collar."""
    n = 7
    P, T = [], []
    z = np.linspace(-d / 2, d / 2, n)
    for k in z:
        P += [[x, y - .05, k], [x + side * .01, y + rise * (1 - abs(k) / (d / 2)) + .02, k]]
    for k in range(n - 1):
        a = 2 * k
        T += [[a, a + 1, a + 3], [a, a + 3, a + 2]] if side > 0 else [[a, a + 3, a + 1], [a, a + 2, a + 3]]
    P = np.array(P, float)
    M.add(P, T, np.stack([P[:, 2] / 2.5, -P[:, 1] / 2.5], 1), PLASTER, N=np.tile([side, 0, 0], (len(P), 1)))
    M.push(x, y, 0, yaw=side * np.pi / 2)
    b = lambda a, c, w=.18: M.beam([a[0], a[1], .035], [c[0], c[1], .035], w, .13, WOOD, up=(0, 0, 1), tint=DARK, back=False, caps=False)
    b((0, .1), (0, rise - .1))
    b((-d / 2 + .15, .1), (d / 2 - .15, .1), .2)
    b((-d * .27, rise * .47), (d * .27, rise * .47), .16)
    b((-d / 2 + .06, .02), (-.03, rise - .08), .17)
    b((d / 2 - .06, .02), (.03, rise - .08), .17)
    b((-d * .2, .15), (-.12, rise * .42), .14)
    b((d * .2, .15), (.12, rise * .42), .14)
    M.pop()


def house(variant, cheap=False):
    M = Mesh(20 + variant, cheap)
    f = 2.2 if cheap else 1
    w, d, two = (7.0, 5.4, True) if variant == 1 else (6.2, 5.0, False)
    base, hw = .55, 2.45
    shell(M, w + .30, d + .30, -1.4, base - .02, STONE, 2.0, .36 * f, .045, r=.14, bulge=.03, seed=variant)
    P, s = loop(w + .30, d + .30, .14)                                 # sloped top of the plinth
    n = len(P)
    a, b = np.c_[P[:, 0], np.full(n, base - .03), P[:, 1]], np.c_[P[:, 0] * .94, np.full(n, base + .05), P[:, 1] * .93]
    T = [t for k in range(n - 1) for t in ([k, k + 1, n + k + 1], [k, n + k + 1, n + k])]
    M.add(np.vstack([a, b]), T, np.vstack([np.c_[s / 2, s * 0], np.c_[s / 2, s * 0 + .2]]), STONE, tint=(.95, .95, .92))
    shell(M, w, d, base, base + hw, PLASTER, 2.6, .8 * f, .012, r=.05, bulge=.03, seed=9)
    top, ww, dd = base + hw, w, d
    walls = [(0, d / 2, 0, w), (0, -d / 2, np.pi, w), (w / 2, 0, np.pi / 2, d), (-w / 2, 0, -np.pi / 2, d)]
    for x, z, yaw, L in walls:
        M.push(x, base, z, yaw)
        frame(M, L, hw, max(3, round(L / 1.55)), mid=False)
        M.pop()
    M.push(0, base, d / 2)
    door(M, .4)
    window(M, -1.75, .95, True, shut=1)
    if w > 6.5:
        window(M, w / 2 - 1.25, .95, True, shut=1)
    M.pop()
    for k in range(3):                                                 # flagstones in front of the door
        M.push(.4 + (k - 1) * .52, base - .32, d / 2 + .42, yaw=M.rng.uniform(-.08, .08))
        M.box(.54, .28 + M.rng.uniform(-.02, .02), .75, 0, 0, 0, STONE, wob=.02, cham=.2, seg=.5, tint=(.8, .8, .78), tex=1.6)
        M.pop()
    for k, (x, z, yaw, L) in enumerate(walls[1:]):
        M.push(x, base, z, yaw)
        window(M, M.rng.uniform(-.2, .2) * L, .95, k != 1, shut=int(k > 0))
        M.pop()
    if two:
        ww, dd = w + .5, d + .5
        for sz in (1, -1):                                             # ends of the floor joists carry the jetty
            for x in np.arange(-w / 2 + .3, w / 2, .62):
                M.beam([x, top + .02, sz * (d / 2 - .1)], [x, top + .02, sz * (dd / 2 + .07)], .15, .17, WOOD, tint=DARK, seg=2)
        for k, (x, z, yaw, L) in enumerate(((0, dd / 2, 0, ww), (0, -dd / 2, np.pi, ww), (ww / 2, 0, np.pi / 2, dd), (-ww / 2, 0, -np.pi / 2, dd))):
            M.push(x, top + .10, z, yaw)
            M.beam([-L / 2, .08, .02], [L / 2, .08, .02], .24, .2, WOOD, up=(0, 0, 1), tint=DARK, wob=.02)
            M.pop()
        q = [[-ww / 2, top + .1, -dd / 2], [ww / 2, top + .1, -dd / 2], [ww / 2, top + .1, dd / 2], [-ww / 2, top + .1, dd / 2]]
        M.quad(*q, PLANK, uv=((0, 0), (3, 0), (3, 2), (0, 2)), tint=(.35, .33, .3))
        top += .17
        shell(M, ww, dd, top, top + 2.2, PLASTER, 2.6, .8 * f, .012, r=.05, bulge=.03, seed=14)
        for k, (x, z, yaw, L) in enumerate(((0, dd / 2, 0, ww), (0, -dd / 2, np.pi, ww), (ww / 2, 0, np.pi / 2, dd), (-ww / 2, 0, -np.pi / 2, dd))):
            M.push(x, top, z, yaw)
            frame(M, L, 2.2, max(3, round(L / 1.55)), mid=k > 1)
            if k == 0:
                window(M, -1.6, .8, True)
                window(M, 1.6, .8, False, shut=1)
            else:
                window(M, M.rng.uniform(-.15, .15) * L, .8, k == 2)
            M.pop()
        top += 2.2
    rise = dd * .70
    thatch(M, ww, dd, top + .02, rise, seed=variant)
    for sd in (1, -1):
        gable(M, sd * ww / 2, dd, top, rise, sd, False, 0)
    M.push(ww / 2, top + rise * .52, 0, np.pi / 2)
    window(M, 0, -.02, True, w=.36, h=.42)
    M.pop()
    cx, cz = ww * .24, -dd * .18                                       # chimney
    M.push(cx, 0, cz)
    shell(M, .86, .82, top + .2, top + rise + 1.05, STONE, 1.7, .3 * f, .035, r=.07, seed=31, tint=(.86, .84, .82))
    q = M.parts[-1]
    q['c'] = q['c'] * (1 - .62 * np.clip((q['p'][:, 1] - (top + rise + .15)) / .9 + noise(q['p'], 2.2, 3) * .35, 0, 1))[:, None]
    for k in range(4):
        a = k * np.pi / 2
        M.push(np.sin(a) * .36, top + rise + 1.0, np.cos(a) * .36, a)
        M.box(.98, .17, .24, 0, 0, 0, STONE, wob=.015, tint=(.34, .32, .31), seg=.5)
        M.pop()
    M.quad([-.36, top + rise + 1.08, .36], [.36, top + rise + 1.08, .36], [.36, top + rise + 1.08, -.36], [-.36, top + rise + 1.08, -.36], WOOD, tint=(.05, .05, .05))
    M.pop()
    # life around the house: stacked firewood under the eave, a bench, a lantern at the door
    M.push(-w / 2 + .1, 0, -.9 if variant else .7, -np.pi / 2)
    if cheap:
        M.beam([-1.05, .5, .45], [.9, .5, .45], 1.0, .55, BARK)
    for r in range(0 if cheap else 5):
        for k in range(8 - r % 2):
            x = -1.0 + (k + (r % 2) * .5) * .25
            rr = M.fine.uniform(.095, .125)
            log(M, [x, .02 + r * .2 + rr, .18], [x + M.fine.uniform(-.02, .02), .02 + r * .2 + rr, .72 + M.fine.uniform(-.06, .06)], rr, 6, seg=3)
    M.pop()
    M.push(-1.75 if variant == 0 else 2.2, 0, d / 2 + .55)
    M.beam([-.75, .46, 0], [.75, .46, 0], .3, .07, WOOD, tint=WARM, seg=.8)
    for x in (-.55, .55):
        M.beam([x, -.3, 0], [x, .43, 0], .24, .09, WOOD, tint=WARM, seg=2)
    M.pop()
    if not cheap:
        M.push(w / 2 + .32, .02, -.35 if variant else .9, np.pi / 2 + .06, pitch=-.16)                   # a cart wheel
        wheel(M, .56)
        M.pop()
        for k, (z, ln) in enumerate(((1.35, 1.75), (1.62, 1.6))):                                        # rake and hay fork
            z = z if variant else z - 2.6
            foot, top_ = [w / 2 + .62, .0, z], [w / 2 + .10, ln, z + .1]
            M.beam(foot, top_, .035, .035, WOOD, tint=(1.3, 1.15, .95), wob=.01, seg=.8)
            if k == 0:
                M.beam([w / 2 + .10, ln, z - .22], [w / 2 + .10, ln, z + .42], .045, .04, WOOD, tint=(1.2, 1.05, .9), seg=2)
                for q in np.arange(-.18, .42, .1):
                    M.beam([w / 2 + .10, ln, z + q], [w / 2 + .20, ln - .02, z + q], .014, .014, WOOD, tint=(1.1, 1, .85), seg=2, caps=False)
            else:
                for q in (-.07, 0, .07):
                    M.beam([w / 2 + .10, ln, z + .1], [w / 2 + .05, ln + .28, z + .1 + q], .014, .014, WOOD, tint=(.3, .29, .29), seg=2, caps=False)
        # chopping block with the axe in it and a few split logs, close to the wood stack
        bx, bz = -w / 2 - .62, (1.05 if variant else 2.35) - .4
        log(M, [bx, -.1, bz], [bx + .02, .44, bz], .21, 12, seg=.3)
        M.beam([bx + .04, .47, bz], [bx + .42, .80, bz + .30], .035, .028, WOOD, tint=(1.35, 1.15, .9), seg=2)
        M.beam([bx - .03, .40, bz - .04], [bx + .09, .52, bz + .06], .045, .15, WOOD, tint=(.42, .43, .46), seg=2)
        for k in range(5):
            a = k * 1.3 + .5
            q = np.array([bx + np.cos(a) * .42, .05, bz + np.sin(a) * .42])
            t = np.array([np.cos(a * 2.3), 0, np.sin(a * 2.3)]) * .19
            log(M, q - t, q + t, .062, 5, seg=3)
        # washing on a line along the back wall
        z0, y0 = -d / 2 - .34, base + 1.86
        for x in (-w * .36, w * .36):
            M.beam([x, y0, -d / 2 + .05], [x, y0 + .03, z0 - .03], .05, .05, WOOD, tint=WARM, seg=2)
        sagx = lambda x: y0 - .13 * (1 - (x / (w * .36)) ** 2)
        xs = np.linspace(-w * .36, w * .36, 9)
        for a, b in zip(xs[:-1], xs[1:]):
            M.beam([a, sagx(a), z0], [b, sagx(b), z0], .012, .012, WOOD, tint=(1.2, 1.1, .95), seg=3, caps=False)
        for cx_, cw, ch, tint in ((-w * .20, .95, 1.05, (1.05, 1.0, .92)), (w * .05, .62, .74, (.62, .30, .20)), (w * .24, .8, .95, (.92, .90, .86))):
            def cloth(u, v, side):
                xx = cx_ + (u - .5) * cw * (1 - .05 * v)
                fold = .035 * np.sin(u * 13 + cx_ * 5) * (.3 + v) + .05 * v * np.sin(u * 4 + cx_)
                return np.stack([xx, sagx(xx) + .01 - v * ch + .03 * v * np.sin(u * 7), z0 + fold + side * .006], 1)
            for side in (1, -1):
                M.grid(lambda u, v: cloth(u, v, side), 12, 5, PLASTER, lambda u, v: (u * .8, v * .8), tint=tint, flip=side > 0)
        lantern(M, 1.22, base + 1.72, d / 2 + .34, bracket=d / 2 + .02)
    return M


def wheel(M, R):
    """Cart wheel in the x-y plane, standing on its rim."""
    n = 14
    for k in range(n):
        a, b = k / n * TAU, (k + 1.02) / n * TAU
        M.beam([np.sin(a) * R, R + np.cos(a) * R, 0], [np.sin(b) * R, R + np.cos(b) * R, 0], .07, .06, WOOD, up=(0, 0, 1), tint=(.95, .88, .8), seg=2, wob=.002, caps=False)
    for k in range(9):
        a = k / 9 * TAU
        M.beam([np.sin(a) * .06, R + np.cos(a) * .06, 0], [np.sin(a) * R * .96, R + np.cos(a) * R * .96, 0], .04, .035, WOOD, up=(0, 0, 1), tint=(1.05, .96, .86), seg=2, wob=.003, caps=False)
    M.beam([0, R, -.10], [0, R, .12], .15, .15, WOOD, tint=(.8, .74, .66), seg=2, cham=.3)


def ivy(variant, rect):
    """Climbing plants on two walls of a house, a little off the plaster, as cards of three heights."""
    M = Mesh(500 + variant)
    rng = M.rng
    w, d = ((7.0, 5.4) if variant else (6.2, 5.0))
    spots = [(w / 2 + .10, -d * .30, np.pi / 2, 2.6, 2.9), (w / 2 + .12, -d * .12, np.pi / 2, 1.7, 1.9), (-w / 2 + .75, d / 2 + .10, 0, 1.5, 2.7), (w * .5 - .30, d / 2 + .09, 0, 1.2, 2.3 if not variant else 1.0), (-w / 2 - .10, -.6, -np.pi / 2, 2.4, 2.4), (0, -d / 2 - .1, np.pi, 3.0, 2.8)]
    for x, z, yaw, cw, h in spots:
        for layer in range(2):
            c, s_ = np.cos(yaw), np.sin(yaw)
            r, f = np.array([c, 0, -s_]), np.array([s_, 0, c])
            P, uv, N, C, W, T = [], [], [], [], [], []
            sw = 1 if rng.random() < .5 else -1
            ox, k = rng.uniform(-.25, .25) * layer, 1 - .18 * layer
            for j in range(4):
                t = j / 3
                for i in range(4):
                    u = i / 3
                    P.append(np.array([x, -.25, z]) + r * ((u - .5) * cw * k + ox) + np.array([0, t * h * k, 0]) + f * (.05 + .06 * layer + rng.uniform(-.03, .05) + .10 * (1 - t) ** 2))
                    uv.append((rect[0] + (.5 + (u - .5) * sw) * rect[2], rect[1] + (1 - t) * rect[3]))
                    N.append(unit(f + np.array([0, .45, 0]) + r * (u - .5) * .7 + rng.uniform(-.25, .25, 3)))
                    C.append(np.ones(3) * (.62 + .38 * layer) * rng.uniform(.85, 1.1))
                    W.append(.05 + .10 * layer)
            for j in range(3):
                for i in range(3):
                    a = j * 4 + i
                    T += [[a, a + 1, a + 5], [a, a + 5, a + 4]]
            M.add(P, T, uv, 0, N=N, col=np.array(C), wind=np.array(W))
    return M


def lantern(M, x, y, z, s=1.0, bracket=None):
    iron = (.30, .28, .27)
    if bracket is not None:
        M.beam([x, y + .28, bracket], [x, y + .28, z + .04], .035, .035, WOOD, tint=iron, seg=2)
        M.beam([x, y + .10, bracket], [x, y + .26, z - .06], .028, .028, WOOD, tint=iron, seg=2)
    M.beam([x, y + .2, z], [x, y + .28, z], .02, .02, WOOD, tint=iron, seg=2)
    M.box(.22 * s, .035, .22 * s, x, y - .17, z, WOOD, tint=iron, seg=3)
    lathe_at(M, x, y + .12, z, [(.155 * s, 0), (.05, .09), (0, .1)], 4, iron)
    for sx in (-1, 1):
        for sz in (-1, 1):
            M.beam([x + sx * .085 * s, y - .15, z + sz * .085 * s], [x + sx * .085 * s, y + .13, z + sz * .085 * s], .022, .022, WOOD, tint=iron, seg=3, caps=False)
    M.push(x, y, z)
    for k in range(4):
        M.push(yaw=k * np.pi / 2)
        a = .078 * s
        M.quad([-a, -.14, a], [a, -.14, a], [a, .12, a], [-a, .12, a], PLASTER, tint=(1.4, .82, .34), glow=1.0, uv=((0, .2), (.1, .2), (.1, 0), (0, 0)))
        M.pop()
    M.pop()


def lathe_at(M, x, y, z, prof, n, tint):
    M.push(x, y, z, yaw=np.pi / 4)
    lathe(M, [(r, h) for r, h in prof], n, WOOD, tint=tint)
    M.pop()


def log(M, a, b, r, n=9, layer=BARK, split=False, tint=None, seg=.7, wob=.0, char=None):
    """Round log with bark and pale cut ends."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    f = unit(b - a)
    p = unit(np.cross(f, (0, 1, .01)))
    q = np.cross(p, f)
    L = np.linalg.norm(b - a)
    k = max(1, int(round(L / seg)))
    t0 = np.array([1, 1, 1.]) if tint is None else np.array(tint, float)
    off = M.fine.random(2) * 2

    def fn(u, v):
        an = u * TAU
        rr = r * (1 + .05 * np.sin(an * 3 + off[0] * 9)) * (1 + wob * noise(np.stack([v * L * 2, np.sin(an), np.cos(an)], 1), 1.2, int(off[1] * 99)))
        return a + f * (v * L)[:, None] + p * (np.cos(an) * rr)[:, None] + q * (np.sin(an) * rr)[:, None]
    M.grid(fn, n, k, layer, lambda u, v: (u * max(1, round(TAU * r / .8)) * .8 + off[0], v * L / .9 + off[1]), tint=t0 * M.fine.uniform(.8, 1.1), flip=True)
    pt = M.parts[-1]
    pt['n'][:k + 1] = pt['n'][-k - 1:] = unit(pt['n'][:k + 1] + pt['n'][-k - 1:])
    if char is not None:
        v = np.tile(np.linspace(0, 1, k + 1), n + 1)
        pt['c'] = pt['c'] * np.interp(v, *char)[:, None]
    for e, s in ((a, -1), (b, 1)):
        an = np.arange(n) / n * TAU
        P = np.vstack([e, e + p * np.cos(an)[:, None] * r + q * np.sin(an)[:, None] * r])
        T = [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)]
        T = np.array(T)[:, ::-1 if s > 0 else 1]
        c = np.array([1.75, 1.4, 1.0]) * (t0 if char is None else t0 * np.interp(0 if s < 0 else 1, *char) * .8)
        M.add(P, T, np.stack([np.r_[.5, .5 + np.cos(an) * .1], np.r_[.5, .5 + np.sin(an) * .1]], 1), WOOD, tint=c)


def well():
    M = Mesh(5)
    lathe(M, [(1.16, -1.0), (1.15, -.3), (1.13, .1), (1.10, .4), (1.06, .74)], 28, STONE, tex=1.9, wob=.05, seed=3)
    lathe(M, [(.70, .80), (.70, .3), (.69, -.6)], 18, STONE, tex=1.9, wob=.02, seed=4, tint=(.45, .45, .47))
    n = 13
    for k in range(n):                                              # cope stones
        a, h = k / n * TAU, M.rng.uniform(.14, .19)
        M.push(yaw=a)
        M.push(0, .70, .90, yaw=M.rng.uniform(-.05, .05), pitch=M.rng.uniform(-.03, .03))
        M.box(.455, h, .46, 0, 0, 0, STONE, wob=.03, cham=.24, seg=.24, tint=np.ones(3) * M.rng.uniform(.8, 1.1), tex=1.5)
        M.pop()
        M.pop()
    M.grid(lambda u, v: np.stack([np.sin(u * TAU) * v * .69, 0 * u - .25, np.cos(u * TAU) * v * .69], 1), 12, 1, PLASTER, tint=(.03, .035, .04))
    for s in (-1, 1):
        M.beam([s * 1.0, -.2, 0], [s * 1.0, 2.72, 0], .2, .2, WOOD, tint=DARK, wob=.02, seg=.6)
        M.beam([s * .96, 2.1, 0], [s * .62, 2.62, 0], .11, .1, WOOD, tint=DARK)
        for z in (-1, 1):
            M.beam([s * 1.0, 2.62, z * .05], [s * 1.0, 2.28, z * .62], .1, .1, WOOD, tint=DARK)
    log(M, [-.98, 1.95, 0], [.98, 1.95, 0], .1, 9, WOOD, tint=(1.1, .98, .85))
    M.beam([1.0, 1.95, 0], [1.26, 1.95, 0], .05, .05, WOOD, tint=(.4, .37, .35))
    M.beam([1.24, 1.95, 0], [1.24, 1.62, .12], .05, .05, WOOD, tint=(.4, .37, .35))
    for k in range(5):
        lathe_ring(M, .06 + k * .06, 1.95, 0, .125, .024)
    M.beam([.15, .98, .11], [.15, 1.95, .11], .03, .03, THATCH, tint=(1.5, 1.3, 1.0), seg=3, caps=False)
    M.push(.15, .62, .11)
    lathe(M, [(.0, .01), (.13, .01), (.165, .30), (.15, .30), (.12, .05), (0, .05)], 11, PLANK, tex=.5, tint=(.9, .85, .8))
    M.pop()
    thatch(M, 2.35, 1.55, 2.62, .78, over=.28, thick=.2, sag=.05, seed=6)
    return M


def lathe_ring(M, x, y, z, R, r):
    def fn(u, v):
        a, b = u * TAU, v * TAU
        return np.stack([x + np.cos(b) * r, y + np.sin(a) * (R + np.sin(b) * r), z + np.cos(a) * (R + np.sin(b) * r)], 1)
    M.grid(fn, 9, 4, THATCH, tint=(1.5, 1.3, 1.0))


def signpost():
    M = Mesh(8)
    M.beam([0, -.6, 0], [.03, 2.48, .02], .15, .15, WOOD, tint=(.9, .84, .78), wob=.02, seg=.5, cham=.22)
    for k, yaw in enumerate((.5, -1.9, 2.6)):
        M.push(0, 2.17 - k * .42, 0, yaw, roll=M.rng.uniform(-.07, .07))
        L, h, t, z = 1.12, .25, .045, .10
        X = np.array([-.18, .25, .7, L, L + .24])
        up, lo = h / 2 + np.array([0, .01, -.005, 0, -h / 2]), -h / 2 + np.array([.01, 0, .008, 0, h / 2])
        for s in (1, -1):
            P = np.concatenate([np.c_[X, lo, np.full(5, z + s * t / 2)], np.c_[X, up, np.full(5, z + s * t / 2)]])
            T = [t2 for i in range(4) for t2 in ([i, i + 1, i + 6], [i, i + 6, i + 5])]
            M.add(P, np.array(T)[:, ::s], np.c_[P[:, 1] * .9 + k * .31, P[:, 0] * .9 + k * .2], WOOD, tint=(1.35, 1.2, 1.02), N=np.tile([0, 0, s], (10, 1)))
        for y in (up, lo):
            P = np.concatenate([np.c_[X, y, np.full(5, z - t / 2)], np.c_[X, y, np.full(5, z + t / 2)]])
            T = np.array([t2 for i in range(4) for t2 in ([i, i + 1, i + 6], [i, i + 6, i + 5])])
            M.add(P, T[:, ::-1] if y is up else T, np.c_[P[:, 2], P[:, 0] * .9], WOOD, tint=(.8, .7, .6))
        for x in (-.05, .06):
            M.beam([x, 0, z + t / 2], [x, 0, z + t / 2 + .012], .025, .025, WOOD, tint=(.25, .24, .24), seg=2)
        for i in range(5):                                         # weathered carving
            x = .22 + i * .15
            M.beam([x, -.05, z + t / 2 + .002], [x + M.rng.uniform(-.04, .05), .05, z + t / 2 + .002], .018, .006, WOOD, up=(0, 0, 1), tint=(.3, .25, .2), seg=2, caps=False, wob=.002)
        M.pop()
    return M


def crate(M, x, y, z, s, yaw):
    M.push(x, y, z, yaw)
    n = 4
    for k in range(4):                                             # four sides of boards
        M.push(yaw=k * np.pi / 2)
        for i in range(n):
            hh = s / n
            M.beam([-s / 2, (i + .5) * hh, s / 2 - .02], [s / 2, (i + .5) * hh, s / 2 - .02], hh * .96, .03, PLANK, up=(0, 0, 1), wob=.004, seg=3, cham=.15, tint=(1.7, 1.75, 1.7), tex=.8, caps=False)
        for sx in (-1, 1):
            M.beam([sx * (s / 2 - .05), -.01, s / 2 + .012], [sx * (s / 2 - .05), s + .01, s / 2 + .012], .10, .035, WOOD, up=(0, 0, 1), tint=(1.35, 1.25, 1.12), wob=.003, seg=3)
        M.pop()
    for i in range(n):
        q = -s / 2 + (i + .5) * s / n
        M.beam([q, s, -s / 2], [q, s, s / 2], s / n * .95, .035, PLANK, wob=.004, seg=3, cham=.15, tint=(1.75, 1.8, 1.75), tex=.8)
    M.quad([-s / 2, s - .05, s / 2], [s / 2, s - .05, s / 2], [s / 2, s - .05, -s / 2], [-s / 2, s - .05, -s / 2], WOOD, tint=(.1, .1, .1))
    M.pop()


def crates(v):
    M = Mesh(12 + v)
    crate(M, 0, -.03, 0, .92, .1)
    if v:
        crate(M, .9, -.03, .25, .74, -.3)
        crate(M, .1, .92, -.02, .5, .55)
    return M


def campfire(peb):
    M = Mesh(61)
    rng = M.rng
    for k in range(11):
        a, r = k / 11 * TAU + rng.uniform(-.1, .1), rng.uniform(.8, 1.15)
        M.push(np.sin(a) * .80, .03, np.cos(a) * .80, rng.uniform(0, 6), rng.uniform(-.2, .2), 0, r)
        M.mesh(peb[k % len(peb)], tint=(.62, .6, .6))
        M.pop()

    def ash(u, v):
        a, r = u * TAU, v * 1.05
        return np.stack([np.sin(a) * r, .055 - .05 * v ** 2 + .02 * np.sin(a * 5) * v, np.cos(a) * r], 1)
    M.grid(ash, 16, 3, PLASTER, lambda u, v: (np.sin(u * TAU) * v, np.cos(u * TAU) * v))
    v = np.tile(np.linspace(0, 1, 4), 17)
    M.parts[-1]['c'] = np.interp(v, [0, .5, .8, 1], [.30, .17, .09, .07])[:, None] * np.array([1, .96, .92])
    M.parts[-1]['g'] = np.interp(v, [0, .34, .67, 1], [.45, .40, .16, 0])       # below .5: embers
    for k in range(7):
        a = k / 7 * TAU + rng.uniform(-.2, .2)
        log(M, [np.sin(a) * .62, .07, np.cos(a) * .62], [np.sin(a + .5) * .06, .56 + rng.uniform(-.1, .1), np.cos(a + .5) * .06], rng.uniform(.05, .075), 7, char=([0, .35, .7, 1], [.8, .35, .10, .08]))
    M.push(1.95, .20, .4, .5)
    log(M, [-.95, 0, 0], [.95, .02, 0], .215, 12, seg=.4, wob=.05)
    M.pop()
    M.push(-1.35, .2, 1.45, -.8)
    log(M, [-.8, 0, 0], [.8, 0, 0], .2, 12, seg=.4, wob=.05)
    M.pop()
    return M


def fence_kit():
    out = {}
    for k in range(2):
        M = Mesh(70 + k)
        M.beam([0, -.55, 0], [.03 * (k * 2 - 1), 1.22 - .08 * k, .02], .15, .13, WOOD, wob=.025, seg=.4, cham=.26, tint=(1.05, 1, .95), taper=.85)
        out[f'post{k}'] = M
    for k in range(3):                       # split rails, one metre long; stretched to the gap between two posts
        M = Mesh(80 + k)
        M.beam([0, 0, 0], [0, 0, 1], .10, .075, WOOD, wob=.02, seg=.25, cham=.28, tint=(1.12, 1.06, 1), taper=.9, tex=2.4)
        out[f'rail{k}'] = M
    return out


def field_wall(k, peb, disp):
    """2.4 m of dry stone wall: relief from the scanned height, stones on the crown. Runs along +Z from 0."""
    M = Mesh(90 + k)
    L, H, th = 2.4, 1.38, .80
    prof = [(th / 2 + .13, -.6), (th / 2 + .10, 0)] + [(th / 2 + .10 - .10 * t, H * t) for t in (.2, .4, .6, .8)] + [(th / 2 - .04, H * .95), (th / 2 - .18, H + .03), (0, H + .07)]
    prof = np.array(prof + [(-x, y) for x, y in prof[-2::-1]])
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))])
    nu, nv = 16, 24
    n2 = np.gradient(prof, axis=0)
    n2 = np.stack([n2[:, 1], -n2[:, 0]], 1) / np.linalg.norm(n2, axis=1, keepdims=True)
    V = np.interp(np.linspace(0, 1, nv + 1), np.linspace(0, 1, len(prof)), arc)

    def fn(u, v):
        a = np.interp(v * nv, range(nv + 1), V)
        x, y = np.interp(a, arc, prof[:, 0]), np.interp(a, arc, prof[:, 1])
        nx, ny = np.interp(a, arc, n2[:, 0]), np.interp(a, arc, n2[:, 1])
        z = u * L
        tu, tv = u % 1, (a / 2.4) % 1
        N = disp.shape[0]
        h = disp[(tv * N).astype(int) % N, (tu * N).astype(int) % N] - .5
        fade = np.sin(np.pi * u) ** .6
        q = np.stack([x, y, z], 1)
        b = noise(q, 1.2, k) * .06 * fade + h * .16
        y2 = y + np.where(y > H * .7, noise(np.stack([z, z * 0, z * 0], 1), 1.6, 5 + k) * .10 * fade, 0)
        return np.stack([x + nx * b, y2 + ny * b, z], 1)
    M.grid(fn, nu, nv, DRY, lambda u, v: (u, np.interp(v * nv, range(nv + 1), V) / 2.4), flip=True)
    pt = M.parts[-1]
    y = pt['p'][:, 1]
    pt['c'] = np.clip(.55 + y / 1.1, .5, 1.12)[:, None] * np.array([1, 1, .97])
    z = .1
    while z < L - .1:
        s = M.rng.uniform(1.05, 1.75)
        M.push(M.rng.uniform(-.14, .14), H + .06, z + .12, M.rng.uniform(0, 6), M.rng.uniform(-.2, .2), M.rng.uniform(-.2, .2), s)
        M.mesh(peb[M.rng.integers(len(peb))], tint=np.ones(3) * M.rng.uniform(.95, 1.35))
        M.pop()
        z += .23 * s
    return M


# ------------------------------------------------------------------ trees

def box_uv(m, tex, layer, lean):
    """Bark coordinates from the dominant horizontal axis (the scans' trunk textures would need a layer each)."""
    P, T = m['pos'][m['tri']], None
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    xside = np.abs(n[:, 0]) > np.abs(n[:, 2])
    uv = np.where(xside[:, None, None], P[:, :, [2, 1]], P[:, :, [0, 1]]) / tex
    q = np.arange(len(P) * 3).reshape(-1, 3)
    return dict(pos=P.reshape(-1, 3), nor=m['nor'][m['tri']].reshape(-1, 3), uv=uv.reshape(-1, 2), tri=q, layer=layer)


NEW = {   # grown trees: cards near (highest tier), near, middle distance; bark
    'birch': (620, 300, 170, BIRCHBARK), 'apple': (430, 240, 130, BARK), 'pine': (560, 300, 150, PINEBARK), 'willow': (560, 330, 190, BARK)}


def grown_wood(name, lod, H):
    d = np.load(WORK + f'grow_{name}.npz')
    k = 'f' if lod == 1 else 'm'
    P, N, T, U = d[k + 'pos'], d[k + 'nor'], d[k + 'tri'], d[k + 'uv']
    if lod == 0 and len(T) > 3200:                                                 # the thinnest limbs stay with the highest tier: the cards hide them
        lab = components(T, len(P))
        tl = lab[T[:, 0]]
        X = P[T]
        area = np.bincount(tl, np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1))
        n = np.bincount(tl)
        o = np.argsort(-area)
        keep = np.zeros(len(area), bool)
        keep[o[np.cumsum(n[o]) < 3200]] = True
        T = T[keep[tl]]
        used, T = np.unique(T, return_inverse=True)
        P, N, U, T = P[used], N[used], U[used], T.reshape(-1, 3)
    y = P[:, 1]
    c = np.ones(3) * np.clip(1.08 - (.35 if name == 'birch' else .5) * y / H, .45, 1.1)[:, None]
    if name == 'pine':                                                              # red and smooth in the upper half, grey and cracked below
        up = np.clip((y - 5) / 4, 0, 1)[:, None]
        c = c * (np.array([.92, .95, 1.0]) * (1 - up) + np.array([1.36, 1.10, .88]) * up)
    if name == 'birch':
        c = c * (1 - .62 * np.clip(1 - y / 1.1, 0, 1) ** 1.3)[:, None]              # the foot is black and torn
    side = np.clip(N @ unit(np.array([.4, .5, -.8])) * 1.4 + .25, 0, 1) * np.clip(1.25 - y / (1.3 if name == 'birch' else 2.6), 0, 1)
    mos = np.clip(side + noise(P, 1.6, 9) * .55 - .10, 0, 1)[:, None] * (.6 if name == 'birch' else 1)
    c = (c * (1 - mos) + np.array([.62, .86, .30]) * (.32 if name == 'birch' else 1) * mos) * np.clip(.45 + y / .5, .45, 1)[:, None]
    W = Mesh(1)
    W.add(P, T, U * ((1, 1) if name in ('birch', 'pine') else (1 / 1.2, 1 / 1.2)), NEW[name][3], N=N, col=np.minimum(c, 1.95))
    return W.done()


def willow(atlas):
    """Curtains of hanging twigs instead of round sprays."""
    import world_trees as wt
    T, leaf, wood = wt.load('willow')
    rng = np.random.default_rng(5)
    tiles = [atlas['willow0'], atlas['willow1']]
    i = rng.choice(len(leaf['cc']), 40000, replace=False)
    cc, cw = leaf['cc'][i], leaf['cw'][i]
    H, R = cc[:, 1].max(), np.quantile(np.hypot(cc[:, 0], cc[:, 2]), .97)
    out = {}
    for lod, K in zip(('u', 0, 1), NEW['willow']):
        lab, C = kmeans(cc * [1, .42, 1], cw, K, rng)
        M = Mesh(1)
        for k in range(K):
            m = lab == k
            if m.sum() < 4:
                continue
            q = cc[m]
            mu = q.mean(0)
            top = np.quantile(q[:, 1], .97) + .12
            h = np.clip(np.quantile(q[:, 1], .97) - np.quantile(q[:, 1], .03), 1.0, 2.6) * rng.uniform(.95, 1.45)
            h = min(h, top - .25)
            w = np.clip(3.0 * np.sqrt(((q[:, [0, 2]] - mu[[0, 2]]) ** 2).mean()), .50, 1.0) * {'u': 1.0, 0: 1.12, 1: 1.3}[lod]
            r = np.hypot(mu[0], mu[2]) / R
            o = unit(np.array([mu[0], 0, mu[2]]) + 1e-4)
            ao = (.42 + .62 * np.clip(r, 0, 1) ** 1.2) * (.80 + .25 * mu[1] / H)
            hue = rng.uniform(.86, 1.14)
            for c in range(2):
                a = np.arctan2(o[0], o[2]) + (rng.uniform(-.35, .35) if c == 0 else rng.uniform(1.1, 1.9))
                rt, f = np.array([np.cos(a), 0, -np.sin(a)]), np.array([np.sin(a), 0, np.cos(a)])
                rect = tiles[rng.integers(2)]
                sw = -1 if rng.random() < .5 else 1
                n = 4 if lod == 'u' else 3
                inn = w * rng.uniform(.45, .85) * np.clip(r * 2, .3, 1)                    # they spring from further inside and fall in an arch: no straight upper edge
                P, uv, N, W = [], [], [], []
                for j in range(n + 1):
                    t = j / n
                    for e in (-1, 1):
                        arch = (1 - min(t / .38, 1)) ** 2
                        P.append(np.array([mu[0], top - h * (t - .10 * arch) - .16 * w * abs(e) * arch, mu[2]]) - o * inn * arch * (1 + .3 * e) + rt * e * w * (.30 + .20 * min(t * 3, 1)) + f * (.10 * np.sin(t * 2.4) * w))
                        uv.append((rect[0] + (e * sw * .5 + .5) * rect[2], rect[1] + t * rect[3] * .985 + .0008))
                        N.append(unit(o * .9 + np.array([0, .55, 0]) + rt * e * .35))
                        W.append(np.clip(.12 + .88 * t, 0, 1))
                tr = [t2 for j in range(n) for t2 in ([j * 2, j * 2 + 1, j * 2 + 3], [j * 2, j * 2 + 3, j * 2 + 2])]
                M.add(np.array(P), tr, np.array(uv), 0, N=np.array(N), col=np.ones((len(P), 3)) * ao * hue, wind=np.array(W))
        out[lod] = dict(leaf=M.done(), solid=grown_wood('willow', lod, H))
    return out


def tree(name, atlas):
    import world_trees as wt
    if name == 'willow':
        return willow(atlas)
    T, leaf, wood = wt.load(name)
    S = T['scale']
    fir = name.startswith('fir')
    rng = np.random.default_rng(T['seed'] + 100)
    H = leaf['pos'][:, 1].max()
    foot = wt.axis_of(wood, .15) * [1, 0, 1]
    tiles = [atlas[k] for k in atlas if k.startswith('fir' if fir else name)]
    cc, cw = leaf['cc'], leaf['cw']
    if len(cc) > 60000:
        i = rng.choice(len(cc), 60000, replace=False)
        cc, cw = cc[i], cw[i]
    mid = (cc * cw[:, None]).sum(0) / cw.sum()
    Rxz = np.quantile(np.hypot(cc[:, 0] - mid[0], cc[:, 2] - mid[2]), .97)
    Ry = (np.quantile(cc[:, 1], .98) - np.quantile(cc[:, 1], .02)) / 2
    out = {}
    # u: near trees of the highest tier, 0: near, 1: middle distance and shadows
    for lod, K, seg, trunk, br in (('u', dict(fir_a=1150, fir_b=800, fir_c=420, broad=820, oak=780, elder=900).get(name) or NEW[name][0], 2, 5200, 4200),
                                   (0, dict(fir_a=430, fir_b=330, fir_c=210, broad=260, oak=270, elder=290).get(name) or NEW[name][1], 2, 1700, 2100), (1, dict(fir_a=165, fir_b=135, fir_c=90, broad=165, oak=170, elder=185).get(name) or NEW[name][2], 1, 420, 330)):
        lab, C = kmeans(cc, cw, K, rng)
        M = Mesh(1)
        grow = {'u': .84, 0: 1.0, 1: 1.18 if fir else 1.0}[lod]
        for k in range(K):
            m = lab == k
            if m.sum() < 2:
                continue
            w = cw[m]
            mu = C[k]
            q = cc[m] - mu
            ev, vec = np.linalg.eigh((q * w[:, None]).T @ q / w.sum() + np.eye(3) * 1e-5)
            ax = wt.axis_of(wood, mu[1])
            o = unit((mu - ax) * ([1, .5, 1] if fir else [1, 1, 1]) + 1e-4)
            n = vec[:, 0] * (1 if vec[1, 0] > 0 else -1)
            if fir:
                n = unit(n + np.array([0, .8, 0]))
            u = unit(o - n * o.dot(n))
            r = np.cross(u, n)
            h = np.clip(2.25 * np.sqrt(ev[2]) * grow, .42 * T['r'], {'u': .95, 0: 1.25, 1: 1.9 if fir else 1.5}[lod] * T['r'])
            depth = np.sqrt(((mu[0] - mid[0]) / Rxz) ** 2 + ((mu[1] - mid[1]) / Ry) ** 2 + ((mu[2] - mid[2]) / Rxz) ** 2)
            if fir:
                rr = np.hypot(mu[0] - ax[0], mu[2] - ax[2]) / (Rxz * 1.05 * (1.02 - mu[1] / H) + .15)
                ao = .42 + .68 * np.clip(rr, 0, 1)
                shell_n = unit(o * .8 + np.array([0, .75, 0]))
            else:
                ao = .40 + .66 * np.clip(depth, 0, 1.05) ** 1.4
                ao *= .82 + .18 * np.clip((mu[1] - mid[1]) / Ry + .6, 0, 1)
                shell_n = unit((mu - mid) / [Rxz, Ry, Rxz] + np.array([0, .25, 0]))
            if name == 'pine':                                                      # single plates of needles, light above
                o2 = unit(np.array([mu[0] - ax[0], .35, mu[2] - ax[2]]))
                ao = .46 + .60 * np.clip(np.hypot(mu[0] - ax[0], mu[2] - ax[2]) / 1.8, 0, 1)
                shell_n = unit(o2 * .7 + np.array([0, .8, 0]))
            hue = rng.uniform(.86, 1.14)
            for c in range(2):
                if c == 0:
                    N, U, Rr = n, u, r
                else:
                    a = np.radians(rng.uniform(62, 88) * (1 if rng.random() < .5 else -1))
                    Rr = r * np.cos(a) + n * np.sin(a)
                    U = u
                    N = np.cross(Rr, U)
                rect = tiles[rng.integers(len(tiles))]
                sw = -1 if rng.random() < .5 else 1
                s = h * rng.uniform(.92, 1.1)
                gx, gy = np.meshgrid([-1, 0, 1] if seg == 2 else [-1, 1], [-1, 1], indexing='ij')
                gx, gy = gx.ravel(), gy.ravel()
                bend = (-.22 * np.abs(gx) if seg == 2 else 0 * gx) * s
                P = mu + Rr * (gx * s)[:, None] + U * (gy * s)[:, None] + N * bend[:, None]
                nn = unit(shell_n * 1.0 + N * .25 * np.sign(N.dot(shell_n) or 1) + (Rr * gx[:, None] + U * gy[:, None]) * .35)
                uv = np.stack([rect[0] + (gx * sw * .5 + .5) * rect[2] * .996 + .001, rect[1] + (.5 - gy * .5) * rect[3] * .996 + .001], 1)
                tr = [[0, 2, 3], [0, 3, 1], [2, 4, 5], [2, 5, 3]] if seg == 2 else [[0, 2, 3], [0, 3, 1]]
                P2 = (P - foot) * S
                dist = np.hypot(P2[:, 0], P2[:, 2]) / (Rxz * S)
                wind = np.clip(.10 + .5 * dist * (P2[:, 1] / (H * S)) + .25 * (gy > 0), 0, 1)
                M.add(P2, tr, uv, 0, N=nn, col=np.ones((len(P), 3)) * ao * hue, wind=wind)
        if name in NEW:
            out[lod] = dict(leaf=M.done(), solid=grown_wood(name, lod, H))
            continue
        W = Mesh(1)
        for p in wood:
            thin = 'branches' in p['mat'] or p['mat'].endswith('_bark')
            if thin:                                            # hundreds of twigs: only the stout ones stay, the cards hide the rest
                lab = components(p['tri'], len(p['pos']))
                tl = lab[p['tri'][:, 0]]
                X = p['pos'][p['tri']]
                area = np.bincount(tl, np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1))
                keep = np.zeros(len(area), bool)
                keep[np.argsort(-area)[:{'u': 200, 0: 90, 1: 16}[lod]]] = True
                p = subset(p, keep[tl])
            d = decimate(p, br if thin else trunk, BARK)
            d['pos'] = (d['pos'] - foot) * S
            d = box_uv(d, 1.5, FIRBARK if fir else BARK, 0)
            y = d['pos'][:, 1]
            t = np.array([.95, .90, .86]) if fir else np.array([1, .97, .92])
            c = t * np.clip(1.05 - .55 * y / (H * S), .4, 1.1)[:, None]
            side = np.clip(d['nor'] @ unit(np.array([.4, .5, -.8])) * 1.4 + .25, 0, 1) * np.clip(1.25 - y / 2.6, 0, 1)      # moss at the foot, on the damp side
            mos = np.clip(side + noise(d['pos'], 1.6, 9) * .55 - .10, 0, 1)[:, None]
            c = c * (1 - mos) + np.array([.62, .86, .30]) * mos
            c = c * np.clip(.45 + y / .5, .45, 1)[:, None]                                                        # the ground takes light away
            W.add(d['pos'], d['tri'], d['uv'], FIRBARK if fir else BARK, N=d['nor'], col=c)
        out[lod] = dict(leaf=M.done(), solid=W.done())
    return out


# ------------------------------------------------------------------ plants from cards

def card(M, rect, w, h, x=0, z=0, yaw=0, tilt=0, y=0, wind=1.0, ns=1, tint=(1, 1, 1), lean=.0, up=.75, base=.55):
    """Upright card; normals mostly up, so a meadow is lit like the ground it grows on; darker at the foot."""
    c, s = np.cos(yaw), np.sin(yaw)
    r, f = np.array([c, 0, -s]), np.array([s, 0, c])
    P, uv, N, C, W, T = [], [], [], [], [], []
    for j in range(ns + 1):
        t = j / ns
        for i in (0, 1):
            P.append(np.array([x, y, z]) + r * (i - .5) * w + np.array([0, h * t * np.cos(tilt), 0]) + f * (np.sin(tilt) * h * t + lean * t * t))
            uv.append((rect[0] + i * rect[2], rect[1] + (1 - t) * rect[3]))
            N.append(unit(np.array([0, up, 0]) + f * .35 + r * (i - .5) * .5))
            C.append(np.array(tint) * (base + (1 - base) * min(1, t * 1.6)))
            W.append(wind * t * t)
        if j:
            a = 2 * (j - 1)
            T += [[a, a + 1, a + 3], [a, a + 3, a + 2]]
    M.add(P, T, uv, 0, N=N, col=np.array(C), wind=np.array(W))


def tuft(seed, n, tall, strips, stalks=0, R=.22):
    """Real blades: each a bent strip of five triangles that narrows to a point; some stalks carry seed heads."""
    M = Mesh(seed)
    rng = M.rng
    rect = BLADES[0]
    for k in range(n + stalks):
        st = k >= n
        a, r = rng.uniform(0, TAU), R * rng.random() ** .6
        x, z = np.cos(a) * r, np.sin(a) * r
        h = tall * (rng.uniform(1.15, 1.6) if st else rng.uniform(.45, 1.05)) * (1 - .25 * r / R)
        w = (.0045 if st else rng.uniform(.007, .013))
        yaw = rng.uniform(0, TAU)
        out = np.array([np.cos(a), 0, np.sin(a)]) * .6 + np.array([np.cos(yaw), 0, np.sin(yaw)]) * .6
        lean = (.10 if st else rng.uniform(.18, .62)) * h
        side = np.array([-np.sin(yaw), 0, np.cos(yaw)])
        s = (5 + rng.integers(2)) if st else strips[rng.integers(len(strips))]
        u0, du = rect[0] + (s + .12) / 8 * rect[2], .76 / 8 * rect[2]
        P, uv, N, C, W = [], [], [], [], []
        shade = rng.uniform(.8, 1.2)
        for j, t in enumerate((0, .36, .72, 1)):
            c = np.array([x, -.02, z]) + np.array([0, h * (t - .16 * t * t * (not st)), 0]) + out * lean * t * t
            for e in ((-1, 1) if j < 3 else (0,)):
                P.append(c + side * e * w * (1, .92, .62, 0)[j])
                uv.append((u0 + (e * .5 + .5) * du, rect[1] + (1 - t) * rect[3]))
                N.append(unit(np.array([0, .72, 0]) + out * .45 + side * e * .3))
                C.append(np.ones(3) * shade * (.42 + .62 * t))
                W.append(t * t)
        T = [[0, 1, 3], [0, 3, 2], [2, 3, 5], [2, 5, 4], [4, 5, 6]]
        M.add(P, T, uv, 0, N=N, col=np.array(C), wind=np.array(W))
        if st:                                                                      # the seed head: small husks left and right of the stalk
            tip, dr = P[-1], unit(np.asarray(P[-1]) - np.asarray(P[-3]))
            L = h * .20
            H, HT, HU, HN = [], [], [], []
            for q in range(8):
                e = side if q % 2 else -side
                if q % 4 > 1:
                    e = np.cross(dr, e)
                p0 = tip - dr * L * (q / 8)
                H += [p0, p0 - dr * .014 + e * .0045, p0 + dr * .016 + e * .0065]
                HT.append([q * 3, q * 3 + 1, q * 3 + 2])
                HU += [(u0, rect[1] + rect[3] * .3), (u0 + du, rect[1] + rect[3] * .3), (u0 + du / 2, rect[1] + rect[3] * .1)]
                HN += [unit(np.array([0, .6, 0]) + e * .6)] * 3
            M.add(H, HT, HU, 0, N=np.array(HN), col=np.ones((24, 3)) * shade * .8, wind=np.ones(24))
    return M


BLADES = [None]
STARS = (('grass0', 'grass0', .74, 3, .62), ('grass1', 'grass1', .88, 3, .58), ('grass2', 'grass2', .80, 3, .60), ('grass3', 'grass3', .64, 3, .66), ('clover', 'clover', .56, 3, .60),
         ('flower', 'flower', .66, 3, .62), ('nettle', 'nettle', .86, 4, .55))


def plants(A):
    out = {}
    BLADES[0] = A['blades']
    top = lambda r, t=.94: [r[0], r[1] + r[3] * (1 - t), r[2], r[3] * t]
    for i, (name, key, w, n, base) in enumerate(STARS):
        for lod in ('',):
            M = Mesh(200 + i)
            m = n + 1 if lod else n
            for k in range(m):
                card(M, top(A[key], .72), w * M.rng.uniform(.92, 1.08) * (1 if k % 2 else -1), w * .72 * M.rng.uniform(.92, 1.10), *(M.rng.uniform(-.13, .13, 2)), k * np.pi / m + M.rng.uniform(-.2, .2), M.rng.uniform(-.14, .14), -.012, .9, 2 if lod else 1, base=base,
                     lean=.05 if lod else 0)
            out[name + lod] = dict(leaf=M.done())
    for k, (n, tall, strips, stalks) in enumerate(((22, .46, (0, 1, 4, 7), 1), (18, .62, (0, 2, 3, 7), 4), (18, .40, (2, 3, 5, 6), 3))):
        out[f'tuft{k}_u'] = dict(leaf=tuft(300 + k, n, tall, strips, stalks).done())
    M = Mesh(210)                                                                   # far meadow: a wide pair
    for k in range(2):
        card(M, top(A['meadow'], .40), 1.7, .72, 0, 0, k * np.pi / 2 + .3, 0, -.02, .7, 1, base=.5)
    out['grassFar'] = dict(leaf=M.done())
    for k, (key, w) in enumerate((('litter0', .95), ('litter1', 1.05))):            # fallen leaves and twigs: a sheet just above the ground, its middle a little higher
        M = Mesh(215 + k)
        r = A[key]
        gx, gy = np.meshgrid([-1, 0, 1], [-1, 0, 1], indexing='ij')
        gx, gy = gx.ravel(), gy.ravel()
        P = np.stack([gx * w / 2, .034 - .020 * np.hypot(gx, gy), gy * w / 2], 1)
        T = [t for i in range(2) for j in range(2) for t in ([i * 3 + j, i * 3 + j + 1, i * 3 + j + 4], [i * 3 + j, i * 3 + j + 4, i * 3 + j + 3])]
        M.add(P, T, np.stack([r[0] + (gx * .5 + .5) * r[2], r[1] + (gy * .5 + .5) * r[3]], 1), 0, N=np.tile([0, 1, 0], (9, 1)), wind=0)
        out[key] = dict(leaf=M.done())
    M = Mesh(220)                                                                   # fern: arching fronds
    r = A['fern']
    for k in range(9):
        a, L = k / 9 * TAU + M.rng.uniform(-.25, .25), M.rng.uniform(.62, .92)
        el = M.rng.uniform(.75, 1.15)
        d, sd = np.array([np.sin(a), 0, np.cos(a)]), np.array([np.cos(a), 0, -np.sin(a)])
        P, uv, N, C, W = [], [], [], [], []
        for j in range(4):
            t = j / 3
            hor, ver = L * (np.sin(t * 1.35) * .82), L * (np.sin(el) * t - .78 * t * t)
            for i in (-1, 0, 1):
                P.append(d * hor + np.array([0, .03 + ver, 0]) + sd * i * L * .36 + np.array([0, -.05 * abs(i) * L, 0]))
                uv.append((r[0] + (i * .5 + .5) * r[2], r[1] + (1 - t) * r[3]))
                N.append(unit(np.array([0, 1, 0]) + d * (t - .3) * .8 + sd * i * .35))
                C.append(np.ones(3) * (.55 + .5 * t))
                W.append(.8 * t * t)
        T = [t2 for j in range(3) for i in range(2) for t2 in ([j * 3 + i, j * 3 + i + 1, j * 3 + i + 4], [j * 3 + i, j * 3 + i + 4, j * 3 + i + 3])]
        M.add(P, T, uv, 0, N=N, col=np.array(C), wind=np.array(W))
    out['fern'] = dict(leaf=M.done())
    for name, key, w, h in (('bushA', 'shrubA', 1.5, 1.4), ('bushB', 'shrubB', 1.9, 1.75)):
        M = Mesh(230 + len(out))
        for k in range(6):
            a = k / 6 * TAU + M.rng.uniform(-.2, .2)
            q = 0 if k < 3 else .42
            card(M, A[key], w * (1 if k < 3 else .72), h * (1 if k < 3 else .68), np.sin(a) * q, np.cos(a) * q, a * (.5 if k < 3 else 1) + (0 if k < 3 else .4), (0 if k < 3 else .28), -.05, .5, 1, base=.38, up=.6)
        out[name] = dict(leaf=M.done())
    for lod, m in (('', 3), ('_far', 2)):                                            # reeds: one shape, two pictures
        M = Mesh(250)
        for k in range(m):
            card(M, A['reed0'], 1.9 * (1 if k % 2 else -1), 1.9, *(M.rng.uniform(-.12, .12, 2)), k * np.pi / m + M.rng.uniform(-.2, .2), M.rng.uniform(-.06, .06), -.05, .8, 2, base=.40)
        out['reed' + lod] = dict(leaf=M.done())
    M = Mesh(260)                                                                    # a swathe of cut hay, two metres long: a low back and loose stalks standing off it
    r = A['straw']
    gx, gz = np.meshgrid(np.linspace(-1, 1, 5), np.linspace(-1, 1, 7), indexing='ij')
    gx, gz = gx.ravel(), gz.ravel()
    hh = .20 * np.clip(1 - gz ** 2, 0, 1) ** .8 * (1 - .75 * np.abs(gx) ** 3) + .02 * np.sin(gx * 7) * (1 - gz ** 2)
    P = np.stack([gx * 1.05, hh + .008, gz * .62], 1)
    N = unit(np.stack([gx * .1, np.ones(35), gz * .8], 1))
    T = [t for i in range(4) for j in range(6) for t in ([i * 7 + j, i * 7 + j + 1, i * 7 + j + 8], [i * 7 + j, i * 7 + j + 8, i * 7 + j + 7])]
    M.add(P, T, np.stack([r[0] + (gx * .5 + .5) * r[2], r[1] + (gz * .5 + .5) * r[3]], 1), 0, N=N, col=np.ones((35, 3)) * (.45 + .60 * np.clip(hh / .16, 0, 1))[:, None], wind=0)
    for k in range(5):
        x = -.8 + .4 * k
        card(M, [r[0], r[1], r[2], r[3] * .55], .9 * (1 if k % 2 else -1), .24, x, M.rng.uniform(-.2, .2), M.rng.uniform(-.7, .7), M.rng.uniform(-.7, .7), .06, .12, 1, base=.6)
    out['swathe'] = dict(leaf=M.done())
    for k, key in enumerate(('weed0', 'weed1', 'dand0', 'dand1')):                  # rosettes: a shallow bowl of four leaves' height
        M = Mesh(240 + k)
        s = (.34, .28, .24, .2)[k]
        r = A[key]
        gx, gy = np.meshgrid([-1, 0, 1], [-1, 0, 1], indexing='ij')
        gx, gy = gx.ravel(), gy.ravel()
        P = np.stack([gx * s, np.hypot(gx, gy) * s * .22 + .015, gy * s], 1)
        T = [t for i in range(2) for j in range(2) for t in ([i * 3 + j, i * 3 + j + 1, i * 3 + j + 4], [i * 3 + j, i * 3 + j + 4, i * 3 + j + 3])]
        M.add(P, T, np.stack([r[0] + (gx * .5 + .5) * r[2], r[1] + (gy * .5 + .5) * r[3]], 1), 0, N=np.tile([0, 1, 0], (9, 1)), wind=np.hypot(gx, gy) * .12)
        out[key] = dict(leaf=M.done())
    return out


# ------------------------------------------------------------------ occlusion baked into the vertex tint

def bake_ao(m, dist=1.2, floor=True, strength=.9, spp=40):
    """Cycles occlusion per vertex; the ground plane takes part."""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bl_scene(16, 16, spp)
    s.render.film_transparent = False
    s.world = bpy.data.worlds.new('w')
    s.world.light_settings.distance = dist
    o = bl_mesh('m', dict(pos=np.stack([m['p'][:, 0], -m['p'][:, 2], m['p'][:, 1]], 1), tri=m['t'], uv=None))
    me = o.data
    at = me.color_attributes.new(name='ao', type='FLOAT_COLOR', domain='POINT')
    me.color_attributes.active_color = at
    mt = bpy.data.materials.new('x')
    mt.use_nodes = True
    me.materials.append(mt)
    if floor:
        bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.scene.objects:
        x.select_set(x == o)
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    a = np.empty(len(me.vertices) * 4, 'f4')
    me.color_attributes['ao'].data.foreach_get('color', a)
    ao = np.clip(a.reshape(-1, 4)[:, 0], 0, 1)
    ao = np.where(m['p'][:, 1] < -.02, np.minimum(ao, .5), ao)
    k = 1 - strength * (1 - ao)
    k = np.where(m['g'] > 0, 1, k)
    m['c'] = m['c'] * np.clip(k, .12, 1)[:, None] * 1.06
    return m


def build():
    A = json.load(open(WORK + 'plants.json'))
    out = {}
    R = {p['node'][-6:]: p for p in read_gltf(NATURE5 + 'rock_moss_set_02/1k/rock_moss_set_02_1k.gltf')}
    for i, k in enumerate(('rock09', 'rock12', 'rock10', 'rock07')):
        for lod, n in ((0, 1100), (1, 240)):
            M = Mesh()
            M.mesh(decimate(R[k], n, ROCKS))
            out[f'rock{i}_{lod}'] = dict(solid=M.done())
    peb = []
    for k in ('rock08', 'rock09', 'rock12', 'rock10'):
        d = decimate(R[k], 110, ROCKS)
        d['pos'] = (d['pos'] - d['pos'].mean(0)) / np.abs(d['pos']).max() * .20
        peb.append(d)
    q = lambda f, i: read_gltf(f)[0]
    half = {1: (.5, 0, .5), 2: (0, .5, .5), 3: (.5, .5, .5)}
    for name, f, i, n in (('stump', NATURE5 + 'tree_stump_01/1k/tree_stump_01_1k.gltf', 1, 1300), ('trunk', NATURE + 'dead_tree_trunk_02/1k/dead_tree_trunk_02_1k.gltf', 2, 1500),
                          ):
        M = Mesh()
        M.mesh(decimate(q(f, i), n, MISC, half[i]))
        out[name] = dict(solid=M.done())
    barrel = [decimate(p, max(40, 700 * len(p['tri']) / 10820), MISC, (0, 0, .5)) for p in read_gltf(STORE + 'wine_barrel_01/1k/wine_barrel_01_1k.gltf')]
    for v in range(2):
        M = Mesh(3)
        for x, z, s, yaw in ((0, 0, 1.1, 0), (.85, .2, .98, 1.3))[:v + 1]:
            M.push(x, -.03, z, yaw, s=s)
            for b in barrel:
                M.mesh(b, tint=(.72, .70, .68))
            M.pop()
        out[f'barrel{v}'] = dict(solid=bake_ao(M.done(), .8))
    disp = None
    from PIL import Image
    dp = Image.open(CC0 + 'polyhaven-textures-stone-2/mossy_stone_wall/1k/mossy_stone_wall_disp_1k.jpg')
    disp = np.asarray(dp.convert('L').resize((128, 128), Image.LANCZOS)).astype(float) / 255
    disp = np.clip((disp - np.quantile(disp, .02)) / (np.quantile(disp, .98) - np.quantile(disp, .02)), 0, 1)
    things = dict(house0=(house(0), 1.6), house1=(house(1), 1.6), house0_far=(house(0, True), 1.6), house1_far=(house(1, True), 1.6), well=(well(), 1.0), signpost=(signpost(), .5), crate0=(crates(0), .6), crate1=(crates(1), .6), campfire=(campfire(peb), .5))
    for k in range(3):
        things[f'wall{k}'] = (field_wall(k, peb, disp), .7)
    for n, m in fence_kit().items():
        things[n] = (m, .3)
    for n, (m, d) in things.items():
        out[n] = dict(solid=bake_ao(m.done(), d, floor=not n.startswith('rail')))
    M = Mesh()
    M.mesh(peb[0])
    out['pebble'] = dict(solid=M.done())
    import pickle
    out.update(pickle.load(open(WORK + 'rocks.pkl', 'rb')))
    for n in ('fir_a', 'fir_b', 'fir_c', 'broad', 'oak', 'elder', 'birch', 'willow', 'apple', 'pine'):
        store = WORK + f'tree_{n}.pkl'                              # slow to thin out: kept until the file is deleted
        if os.path.exists(store):
            t = pickle.load(open(store, 'rb'))
        else:
            t = tree(n, A)
            pickle.dump(t, open(store, 'wb'))
        for lod in t:
            out[f'{n}_{lod}'] = t[lod]
        print('tree', n, flush=True)
    out.update(plants(A))
    for v in (0, 1):
        out[f'ivy{v}'] = dict(leaf=ivy(v, A['ivy']).done())
    return out


FINE = lambda n: n.endswith('_u') or (n[:-2] in ('cliff0', 'cliff1', 'cliff2', 'cliff3', 'cliff4', 'face0', 'face1', 'bould0', 'bould1', 'bould2', 'bould3') and n.endswith('_0'))


if __name__ == '__main__':
    m = build()
    forest = json.load(open(WORK + 'forest.json'))
    YARD = lambda n: n[:5] in ('house', 'well', 'campf', 'wall0', 'wall1', 'wall2', 'ivy0', 'ivy1')               # only the small pilot scene stands these up
    st = write_glb(OUT + 'world.glb', {k: v for k, v in m.items() if not FINE(k) and not YARD(k)}, dict(forest=forest, tiles=json.load(open(WORK + 'plants.json'))))
    st.update(write_glb(OUT + 'yard.glb', {k: v for k, v in m.items() if YARD(k)}, {}))
    st.update(write_glb(os.path.join(HERE, '..', 'assets', 'ultra', 'world.glb'), {k: v for k, v in m.items() if FINE(k)}, {}))      # near details of the highest tier
    for k, v in st.items():
        print(k, v)
    print('bytes', os.path.getsize(OUT + 'world.glb'), os.path.getsize(os.path.join(HERE, '..', 'assets', 'ultra', 'world.glb')))
