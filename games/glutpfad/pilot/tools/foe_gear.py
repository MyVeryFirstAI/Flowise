"""Gear of the Fahlwichte, shared by build_wicht.py (Speerwicht, crown of the Anführer) and build_knacker.py: small swept and turned pieces
of iron, brass, glass, wax and wood, and the painter for their common atlas. Every piece is a Part with .kind = what it is made of."""
from charlib import *

KINDS = ('iron', 'dark', 'brass', 'copper', 'enamel', 'pot', 'wood', 'binding', 'wax', 'wick', 'stone', 'glass', 'rope', 'bone', 'leather')


def tube(path, r, seg=8, up=(0, 0, 1), phase=0.0, squash=1.0):
    """Rings along a path; r = radius per point (or (rx, ry))."""
    path = np.asarray(path, float)
    tg = norm(np.gradient(path, axis=0))
    r = np.asarray(r, float)
    r = np.broadcast_to(r.reshape(len(path) if r.ndim else 1, -1), (len(path), 2 if r.ndim == 2 else 1))
    out, u0 = [], norm(np.asarray(up, float))
    a = np.linspace(0, 2 * math.pi, seg, endpoint=False) + phase
    for p, t, q in zip(path, tg, r):
        s_ = norm(np.cross(u0, t))
        u1 = np.cross(t, s_)
        u0 = u1
        out.append(p + np.outer(np.cos(a) * q[0], s_) + np.outer(np.sin(a) * q[-1] * squash, u1))
    return np.array(out)


def lathe(prof, seg=12, at=(0, 0, 0), axis=(0, 1, 0), phase=0.0, ex=1.0):
    """Turned form: prof = [(radius, height), ...] from one end to the other (go back inside for a hollow one)."""
    R = rot_between(V(0, 1, 0), V(*axis))
    a = np.linspace(0, 2 * math.pi, seg, endpoint=False) + phase
    return np.array([[V(math.cos(b) * max(r, 1e-4) * ex, y, -math.sin(b) * max(r, 1e-4)) for b in a] for r, y in prof]) @ R.T + V(*at)


class Gear:
    def __init__(self, rig, material='metal_gear'):
        self.rig, self.material, self.parts = rig, material, []

    def add(self, name, grid, kind, bone, wrap=True, rest=True, w=None, density=1.0):
        """Grid (rows, cols, 3) in the rest pose of `bone` (rest=False: already in the bind pose) -> part, outside out."""
        G = np.asarray(grid, float)
        if rest:
            G = self.rig.to_bind(bone, G)
        nr, nc = G.shape[:2]
        p = grid_part(name, self.material, G, wrap, False, self.rig.one(nr * nc, bone) if w is None else w)
        if wrap:                                                         # outside out: rings turn round their path
            c0 = G.mean(1)
            n = np.cross(G[:, 1] - G[:, 0], np.gradient(G[:, 0], axis=0)) if nr > 1 else 0
            if (n * (G[:, 0] - c0)).sum() * 1.0 > 0:
                p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
            t = p.pos[p.tris]
            fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
            if (fn * p.nrm[p.tris].mean(1)).sum() < 0:
                p.nrm = -p.nrm
        uv = grid_uv(G, wrap).reshape(-1, 2)
        p.param, p.kind, p.density = p.uv / np.maximum(uv.max(0), 1e-6), kind, density
        self.parts.append(p)
        return p

    def shard(self, name, a, b, c, thick, kind, bone, rest=True):
        """Flat broken piece: triangle-like leaf from the edge a-b to the tip c."""
        a, b, c = V(*a), V(*b), V(*c)
        n = norm(np.cross(b - a, c - a)) * thick / 2
        m1, m2 = lerp(a, c, .55) + (a - b) * .06, lerp(b, c, .45) + (b - a) * .10
        o = [a, b, m2, c, lerp(c, m1, .12), m1]
        ctr = np.mean(o, 0)
        G = np.array([[ctr - n * .6] * 6, [x - n for x in o], [x + n for x in o], [ctr + n * .6] * 6])
        return self.add(name, G, kind, bone, True, rest)

    def chain(self, name, pts, link, r, bone, w=None, kind='iron', rest=True, seg=5):
        """Links along a polyline, every second one turned."""
        pts = np.asarray(pts, float)
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
        n = max(1, int(round(d[-1] / (link * .80))))
        for i in range(n):
            s0 = d[-1] * (i + .5) / n
            c = np.array([np.interp(s0, d, pts[:, k]) for k in range(3)])
            t = norm(np.array([np.interp(min(s0 + .01, d[-1]), d, pts[:, k]) - np.interp(max(s0 - .01, 0), d, pts[:, k]) for k in range(3)]))
            s = norm(np.cross(t, V(.2, .1, 1)))
            s = s if i % 2 else np.cross(t, s)
            a = np.linspace(0, 2 * math.pi, 6, endpoint=False)
            loop = [c + t * math.cos(x) * link * .5 + s * math.sin(x) * link * .30 for x in a]
            loop = np.array(loop + loop[:1])
            nn = np.cross(t, s)
            G = []
            for k in range(7):
                tg = norm(loop[(k % 6 + 1) % 6] - loop[(k % 6 - 1) % 6])
                sd = np.cross(tg, nn)
                G.append([loop[k] + r * (math.cos(x) * nn + math.sin(x) * sd) for x in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
            ww = None if w is None else np.repeat(w(c)[None], 7 * seg, 0)
            self.add(f'{name}{i}', np.array(G), kind, bone, True, rest, ww, .6)

    def lantern(self, name, top, size, bone, seed=0, rest=True, lit=False):
        """A stolen lantern hanging from `top`: iron cage, brass cap, most panes knocked out."""
        r = np.random.default_rng(seed)
        s, t = size, V(*top)
        self.add(name + '_ring', tube([t + V(math.sin(a) * .10, math.cos(a) * .10 - .10, 0) * s for a in np.linspace(0, 2 * math.pi, 9)], .012 * s, 5, up=(0, 0, 1)), 'iron', bone, rest=rest, density=.7)
        o = t + V(0, -.20 * s, 0)
        self.add(name + '_cap', lathe([(.001, .02 * s), (.05 * s, .01 * s), (.055 * s, -.04 * s), (.10 * s, -.07 * s), (.21 * s, -.155 * s), (.245 * s, -.175 * s), (.24 * s, -.195 * s), (.05 * s, -.12 * s)], 8, o), 'brass', bone, rest=rest)
        self.add(name + '_foot', lathe([(.05 * s, -.62 * s), (.19 * s, -.62 * s), (.205 * s, -.635 * s), (.20 * s, -.675 * s), (.225 * s, -.695 * s), (.21 * s, -.72 * s), (.001, -.72 * s)], 8, o), 'brass', bone, rest=rest)
        for i in range(4):
            a = i * math.pi / 2 + .4
            d = V(math.cos(a), 0, math.sin(a)) * .185 * s
            bow = 1.0 if i != seed % 4 else 1.25
            self.add(f'{name}_rod{i}', tube([o + d + V(0, -.17 * s, 0), o + d * bow + V(0, -.40 * s, 0), o + d + V(0, -.63 * s, 0)], .013 * s, 4), 'iron', bone, rest=rest, density=.6)
            e = V(math.cos(a + math.pi / 2), 0, math.sin(a + math.pi / 2)) * .185 * s
            if i != (seed + 1) % 4:
                up_, q = r.random() > .4, r.uniform(.25, .75)
                y0, y1 = (-.62, -.62 + .36 * r.uniform(.5, 1)) if up_ else (-.19, -.19 - .30 * r.uniform(.5, 1))
                self.shard(f'{name}_pane{i}', o + d * .97 + V(0, y0 * s, 0), o + e * .97 + V(0, y0 * s, 0), o + lerp(d, e, q) * .97 + V(0, y1 * s, 0), .010 * s, 'glass', bone, rest)
        self.add(name + '_stub', lathe([(.075 * s, -.62 * s), (.080 * s, -.50 * s), (.070 * s, -.45 * s), (.03 * s, -.46 * s), (.012 * s, -.44 * s), (.010 * s, -.38 * s), (.0001, -.37 * s)], 7, o), 'wax', bone, rest=rest, density=.8)

    def pack(self, margin=.004, density=None):
        dn = {p.name: p.density for p in self.parts}
        dn.update(density or {})
        for p in self.parts:                                               # strips that are longer than wide lie down badly in shelves: stand them up
            p.uv = p.uv - p.uv.min(0)
        return pack_parts(self.parts, margin, dn)


def paint_gear(parts, size, ao, seed=81, soot=1.0, more=None):
    """-> colour, tangent normal, occlusion/roughness/metal, emissive (only lamp glass) for the packed parts."""
    A, M, K = np.zeros((size, size, 11), np.float32), np.zeros((size, size), bool), np.full((size, size), -1, np.int16)
    for i, p in enumerate(parts):
        a_, m = rasterize(p.uv, p.tris, size, np.c_[p.pos, p.nrm, p.param, p.metric - p.metric.min(0), 1 / (p.texels * size)], grow=1.2)
        A[m], M[m], K[m] = a_[m], True, i
    a, occ, ki = A[M], ao[M], K[M]
    p, n, u, v, mu, mv, tx = a[:, :3], a[:, 3:6], a[:, 6], a[:, 7], a[:, 8], a[:, 9], a[:, 10]
    kd = np.array([q.kind for q in parts])[ki]
    q = p.astype(np.float32)
    n1, n2, n3 = fbm(q * 26, 4, seed), fbm(q * 95, 3, seed + 2), fbm(q * 330, 2, seed + 4)
    N = len(p)
    col, h, rough, metal, em = np.zeros((N, 3)), np.zeros(N), np.full(N, .8), np.zeros(N), np.zeros((N, 3))
    dn = np.tile(np.array([.5, .5, 1], np.float32), (N, 1))
    rust = smoothstep(.50, .74, fbm(q * 48 + 4, 4, seed + 6) + (1 - occ) * .18)
    worn = np.clip(smoothstep(.66, .82, n2) * (1 - rust), 0, 1)

    def metal_of(k, base, dark, shine, rusty, rg, patina=None):
        m = kd == k
        if not m.any():
            return
        c = np.array(base) * (1 + (n1[m] - .5) * .5)[:, None]
        d = np.clip(smoothstep(.35, .70, n1[m]) * .8 + (1 - occ[m]), 0, 1)
        c = lerp(c, np.array(dark), (d * .75)[:, None])
        if patina is not None:
            c = lerp(c, np.array(patina), (smoothstep(.55, .75, fbm(q[m] * 38 + 9, 3, seed + 8)) * .6)[:, None])
        c = lerp(c, np.array([.255, .130, .066]) * (.6 + .9 * n2[m])[:, None], (rust[m] * rusty)[:, None])
        c = lerp(c, np.array(shine), (worn[m] * .7)[:, None])
        col[m], metal[m] = c, 1 - rust[m] * rusty - d * .15
        rough[m] = np.clip(rg + d * .20 + rust[m] * rusty * .35 + (n2[m] - .5) * .22, .2, .95)
        h[m] = (n1[m] - .5) * .0022 + (n2[m] - .5) * .0012 + rust[m] * (n3[m] - .5) * .0009
    metal_of('iron', [.36, .355, .36], [.115, .108, .108], [.62, .61, .60], .75, .46)
    metal_of('dark', [.10, .098, .10], [.03, .029, .03], [.40, .39, .38], .55, .55)
    metal_of('brass', [.56, .40, .17], [.16, .115, .06], [.80, .63, .33], .15, .38, [.22, .30, .25])
    metal_of('copper', [.30, .165, .105], [.075, .055, .050], [.70, .42, .29], .12, .42, [.17, .27, .235])
    m = kd == 'enamel'
    if m.any():
        chip = smoothstep(.57, .60, fbm(q[m] * 21, 4, seed + 11) + .12 * (np.minimum(v[m], 1 - v[m]) < .06))
        rim = np.minimum(v[m], 1 - v[m]) < .07
        c = np.where(rim[:, None], np.array([.045, .075, .17]), np.array([.50, .50, .46])) * (1 + (n1[m] - .5) * .25)[:, None]
        c = lerp(c, np.array([.10, .095, .09]), (smoothstep(.48, .75, n1[m]) * .55)[:, None])
        halo = smoothstep(.50, .57, fbm(q[m] * 21, 4, seed + 11)) * (1 - chip)
        c = lerp(c, np.array([.33, .19, .10]), (halo * .6)[:, None])
        c = lerp(c, np.array([.16, .085, .055]) * (.6 + n2[m])[:, None], chip[:, None])
        col[m], rough[m], metal[m], h[m] = c, lerp(.22, .85, chip) + smoothstep(.5, .75, n1[m]) * .25, 0, -chip * .0012 + (n1[m] - .5) * .001
    m = kd == 'pot'
    if m.any():
        g = smoothstep(.30, .36, v[m] + (fbm(np.stack([u[m] * 14, u[m] * 0, ki[m] * 3.], 1), 3, seed + 12) - .5) * .35)                     # glaze that ran down
        c = lerp(np.array([.20, .095, .045]), np.array([.42, .24, .145]), g[:, None]) * (1 + (n1[m] - .5) * .6)[:, None]
        c *= (1 - .55 * smoothstep(.45, .8, n1[m] + .3 * v[m]))[:, None]
        col[m], rough[m], h[m] = c, lerp(.22, .82, g) + (n2[m] - .5) * .15, np.sin(mv[m] * 2 * math.pi / .006) * .0003 + (1 - g) * .0006
    m = kd == 'wood'
    if m.any():
        d, dn_, r_ = Textile('rough_wood', .55).at(mv[m], mu[m], (.200, .145, .105), 1.3)
        gr = smoothstep(.10, .5, v[m]) * (1 - smoothstep(.5, .9, v[m]))
        col[m] = lerp(d * (1 + (n1[m] - .5) * .8)[:, None], np.array([.030, .028, .028]), (smoothstep(.5, .72, n1[m]) * .5 * soot)[:, None])
        rough[m], h[m] = np.clip(.75 - .15 * gr + (n2[m] - .5) * .2, .35, 1), (luminance(d) - .11) * .010
        dn[m] = np.stack([dn_[:, 1], dn_[:, 0], dn_[:, 2]], 1)
    for k, tone in (('binding', (.20, .165, .135)), ('leather', (.13, .085, .055))):
        m = kd == k
        if m.any():
            d, dn_, r_ = Textile('hessian_230' if k == 'binding' else 'brown_leather', .19).at(mu[m], mv[m], tone, 1.3)
            s_ = np.mod(mv[m] / .020 + u[m], 1) if k == 'binding' else 1
            col[m] = d * (.4 + .7 * smoothstep(0, .16, s_) if k == 'binding' else np.ones(m.sum()))[:, None] * (1 + (n1[m] - .5))[:, None]
            h[m], rough[m], dn[m] = .0020 * (s_ if k == 'binding' else 0) + (n1[m] - .5) * .001, .85, dn_
    m = kd == 'wax'
    if m.any():
        run = smoothstep(.50, .66, fbm(np.stack([u[m] * 7, v[m] * 1.1, ki[m] * 3.0], 1), 3, seed + 14))
        c = np.array([.60, .545, .43]) * (.74 + .5 * n1[m] + .16 * run)[:, None]
        tp = smoothstep(.62, .88, v[m] + (n2[m] - .5) * .2)
        c = lerp(c, np.array([.045, .040, .038]), (tp * .8)[:, None])
        col[m], rough[m], h[m] = lerp(c, np.array([.24, .20, .16]), (smoothstep(.5, .75, n2[m]) * .5)[:, None]), np.clip(.46 + .3 * tp + (n2[m] - .5) * .2, .3, .9), run * .0016
    m = kd == 'wick'
    col[m], rough[m] = np.array([.055, .048, .045]) * (.7 + .8 * n3[m])[:, None], .95
    m = kd == 'stone'
    col[m] = np.array([.30, .285, .265]) * (.55 + .9 * n1[m])[:, None] * (.8 + .4 * n2[m])[:, None]
    h[m], rough[m] = ((n1[m] - .5) * .020 + (n2[m] - .5) * .006), .92
    m = kd == 'bone'
    if m.any():
        c = np.array([.56, .50, .39]) * (.70 + .6 * n1[m])[:, None]
        cr = smoothstep(.10, .0, np.abs(fbm(q[m] * 60 * [3, .6, 3], 3, seed + 15) - .5) * 4)
        c = lerp(c, np.array([.12, .09, .065]), np.clip(cr * .8 + (1 - occ[m]) + smoothstep(.55, .8, n1[m]) * .5, 0, .85)[:, None])
        col[m], rough[m], h[m] = c, .55 + (n2[m] - .5) * .2, -cr * .0010 + (n2[m] - .5) * .0008
    m = kd == 'glass'
    if m.any():
        so = smoothstep(.42, .72, n1[m])
        edge = smoothstep(.75, .98, np.abs(v[m] - .5) * 2)
        c = lerp(np.array([.20, .33, .35]), np.array([.05, .055, .055]), (so * .7 * soot)[:, None])
        col[m], rough[m] = c * (.8 + .5 * n2[m])[:, None], .07 + .5 * so
        em[m] = np.array([.10, .30, .42]) * (.35 + .9 * edge)[:, None] * (1 - .8 * so)[:, None]
    m = kd == 'rope'
    if m.any():
        tw = np.abs(np.sin((mv[m] / .016 + u[m]) * math.pi))
        fib = fbm(np.stack([(mv[m] / .016 + u[m]) * 26, u[m] * 9 - mv[m] * 90, u[m] * 0], 1), 2, seed + 16)
        col[m] = np.array([.30, .245, .18]) * (.32 + .8 * tw + .7 * (fib - .5))[:, None] * (1 - .5 * smoothstep(.5, .8, n1[m]))[:, None]
        h[m], rough[m] = tw * .0026 + (fib - .5) * .0008, .9
    if more:                                                               # kinds only one figure has (foe_schamane.py): more(kd, namespace) writes into the arrays
        more(kd, dict(p=p, q=q, n=n, u=u, v=v, mu=mu, mv=mv, ki=ki, occ=occ, n1=n1, n2=n2, n3=n3, col=col, h=h, rough=rough, metal=metal, em=em, seed=seed))
    dust = smoothstep(.25, .95, n[:, 1] + (n1 - .5) * .8) * (.4 + .8 * n2) * (kd != 'glass') * soot
    col = lerp(col, np.array([.42, .41, .40]), np.clip(dust * .28, 0, .4)[:, None])
    rough = np.clip(rough + dust * .3, 0, 1)
    metal *= 1 - .6 * np.clip(dust, 0, 1)
    col *= (1 - .45 * np.clip(1 - occ, 0, 1))[:, None]
    g = lambda x, c=1: (lambda o: (o.__setitem__(M, np.asarray(x, np.float32).reshape(N, -1)), o)[1])(np.zeros((size, size, c), np.float32))
    H, T = push_pull(g(h), M)[..., 0], push_pull(g(tx), M)[..., 0]
    nor = blend_normals(height_to_normal(H, np.maximum(T, 1e-5)), np.where(M[..., None], g(dn, 3), np.array([.5, .5, 1], np.float32)), .7)
    orm = push_pull(np.stack([ao, g(rough)[..., 0], g(np.clip(metal, 0, 1))[..., 0]], -1), M)
    return push_pull(g(np.clip(col, 0, 1), 3), M), nor, orm, push_pull(g(np.clip(em, 0, 1), 3), M)
