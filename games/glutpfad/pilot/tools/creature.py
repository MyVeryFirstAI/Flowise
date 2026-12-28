"""creature - workshop of the creatures of chapters 3 to 5 (build_moor.py, build_mine.py): own sculptures as distance fields (Field of build_wolf.py)
on the joints of the game's figure (rig-<id>.json), scanned CC0 surfaces laid over them from three sides, light baked from the fine shape.

  S = Sculpt(Bones('schrat'));  S.use('bark'); S.on('chest'); S.cone(..) S.ball(..) S.path(..) S.bundle(..) S.plate(..)
  finish(S, out, box, h=(mid, fine), tris, relief(p, n, tag) -> metres, paint(P) -> colour, roughness, height, glow, extra=[parts])

Tags name the stuff a shape is made of ('bark', 'root', 'eye' …); bones say which joint carries it: a name ('chest'), a sided name without its
side ('upperArm'), a pair (from, to along the shape) or a list of names along a path. Axes: metres, +Y up, facing +Z, left is +X.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *
import charlib
from build_wolf import Field, surface_nets, smin, smax

R_ = np.random.default_rng
if os.environ.get('SLOW'):
    import faulthandler
    faulthandler.dump_traceback_later(40, repeat=True)


def _quick_mesh(name, v, f, uv=None, nrm=None, smooth=True, fuv=None):
    """bl_mesh for big meshes without extras: arrays instead of lists."""
    f = np.asarray(f, np.int32)
    if uv is not None or nrm is not None or len(f) < 20000 or f.shape[1] == 4 and (f[:, 2] == f[:, 3]).any():
        return _bl_mesh(name, v, f, uv, nrm, smooth, fuv)
    b = bl()
    me = b.data.meshes.new(name)
    me.vertices.add(len(v))
    me.vertices.foreach_set('co', np.asarray(v, np.float32).ravel())
    me.loops.add(f.size)
    me.loops.foreach_set('vertex_index', f.ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set('loop_start', np.arange(0, f.size, f.shape[1], dtype=np.int32))
    me.update(calc_edges=True)
    if smooth:
        me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    ob = b.data.objects.new(name, me)
    b.context.scene.collection.objects.link(ob)
    return ob


_bl_mesh, charlib.bl_mesh, bl_mesh = charlib.bl_mesh, _quick_mesh, _quick_mesh


# ---- joints ---------------------------------------------------------------------------------------------------------------
class Bones:
    """Joints of the game's figure at rest = bind pose of the body. What write_glb needs."""
    def __init__(self, file, skip=r'^(lanternPivot|w_|cape)', keep=()):
        import re
        self.src = json.load(open(os.path.join(TOOLS, f'rig-{file}.json')))
        self.names, self.parent, self.P = [], {}, {}
        for b in self.src['bones']:
            if re.match(skip, b['name']) and b['name'] not in keep:
                continue
            self.names.append(b['name'])
            self.parent[b['name']], self.P[b['name']] = b['parent'], V(*b['pos'])
        self.sockets, self.chains = [], []
        for s in self.src['sockets']:
            if s['bone'] in self.P:
                self.sockets.append({'name': 'sock_' + s['name'], 'bone': s['bone'], 'pos': self.P[s['bone']] + V(*s['pos']), 'rot': [0, 0, 0]})
        self.ix = {n: i for i, n in enumerate(self.names)}

    def ibm(self, n):
        m = np.eye(4)
        m[:3, 3] = -self.P[n]
        return m

    def add(self, name, parent, pos):
        self.names.append(name)
        self.ix[name] = len(self.names) - 1
        self.parent[name], self.P[name] = parent, V(*pos)
        return name

    def chain(self, prefix, parent, points, **spring):
        names = [self.add(f'{prefix}{i + 1}', parent if i == 0 else f'{prefix}{i}', p) for i, p in enumerate(points)]
        self.chains.append({'bones': names, **spring})
        return names

    def socket(self, name, bone, pos):
        self.sockets = [s for s in self.sockets if s['name'] != 'sock_' + name] + [{'name': 'sock_' + name, 'bone': bone, 'pos': V(*pos), 'rot': [0, 0, 0]}]

    def one(self, n, bone):
        w = np.zeros((n, len(self.names)), np.float32)
        w[:, self.ix[bone]] = 1
        return w


# ---- shapes ---------------------------------------------------------------------------------------------------------------
class Sculpt(Field):
    def __init__(self, rig):
        super().__init__()
        self.rig, self.tags, self.tag, self.bone, self.warp = rig, [], 'bark', 'hips', None
        self.gap = 0.0

    def use(self, tag):
        self.tag = tag
        return self

    def on(self, bones):
        self.bone = bones
        return self

    def _done(self, tag=None):
        while len(self.tags) < len(self.items):
            self.tags.append(tag or self.tag)
        return self

    def cone(self, a, b, ra, rb, bones=None, **kw):
        return super().cone(a, b, ra, rb, bones=bones or self.bone, **kw)._done()

    def ball(self, c, r, bones=None, **kw):
        return super().ball(c, r, bones=bones or self.bone, **kw)._done()

    def any(self, f, lo, hi, bones=None, **kw):
        return super().any(f, lo, hi, bones=bones or self.bone, **kw)._done()

    def path(self, pts, r0, r1, bones=None, n=None, wob=0.0, k=.02, seed=0, sides=True, power=1.0, knots=0.0, flat=None):
        """Root or branch through points; bones = one name or a list, one per point."""
        P = catmull([V(*p) for p in pts], (n or 3 * len(pts)) + 1)
        g = R_(seed)
        if wob:
            P = P + g.normal(size=P.shape) * wob * np.r_[0, np.ones(len(P) - 2), .6][:, None]
        L = np.linspace(0, 1, len(P))
        r = lerp(r0, r1, L ** power) * (1 + knots * g.uniform(-1, 1, len(P)))
        for i in range(len(P) - 1):
            b = bones or self.bone
            if isinstance(b, list):
                b = b[min(int((L[i] + L[i + 1]) / 2 * len(b)), len(b) - 1)]
            self.cone(P[i], P[i + 1], r[i], r[i + 1], k=k, bones=b, sides=sides, flat=flat)
        return self

    def bundle(self, a, b, R0, R1, count, turns, r, bones=None, k=.02, seed=0, sides=True, n=7, belly=0.0, taper=.7, squash=(1, 1)):
        """Roots that wind around the line from a to b."""
        a, b = V(*a), V(*b)
        fr = frame(b - a, (1, 0, 0) if abs(norm(b - a)[0]) < .8 else (0, 0, 1))
        g = R_(seed)
        for i in range(count):
            ph, tw, rr = 2 * math.pi * (i + g.uniform(-.25, .25)) / count, turns * g.uniform(.7, 1.3), r * g.uniform(.7, 1.3)
            pts = []
            for t in np.linspace(-.02, 1.02, n):
                R = lerp(R0, R1, t) * (1 + belly * math.sin(math.pi * t)) * g.uniform(.92, 1.08)
                an = ph + tw * 2 * math.pi * t
                pts.append(a + (b - a) * t + fr[:, 1] * math.cos(an) * R * squash[0] + fr[:, 2] * math.sin(an) * R * squash[1])
            self.path(pts, rr, rr * taper, bones, n=n * 2 - 2, k=k, seed=seed * 31 + i, sides=sides, knots=.12)
        return self

    def plate(self, c, nrm, up, size, bones=None, k=.006, seed=0, curve=0.0, sides=True, rough=.18, tilt=0.0, lump=0.0, edge=.006, freq=9.0, bend=0.0):
        """Slab lying on the body: outline broken by noise, bent around `up` by curve (1/m) and along it by bend. size = half width, half height, half thickness."""
        c, n, u = V(*c), norm(V(*nrm)), V(*up)
        u = norm(u - n * (u @ n))
        if tilt:
            R = rot_axis(np.cross(u, n), tilt)
            u, n = R @ u, R @ n
        s = np.cross(u, n)
        w, h, t = size

        def f(p):
            q = p - c
            x, y, z = q @ s, q @ u, q @ n
            z = z + curve * x * x + bend * y * y
            far = np.maximum(np.maximum(np.abs(x) - w, np.abs(y) - h), np.abs(z) - t)
            out, i = far * .8, np.nonzero(far < 1.1 * rough * min(w, h) + lump * .5 + .012)[0]
            x, y, z = x[i], y[i], z[i]
            e = (fbm(np.stack([x, y, z * .2], 1) * freq + seed * 7.7, 3, 300 + seed) - .5) * 2 * rough * min(w, h)
            if lump:
                z = z - lump * (fbm(p[i] * freq * 1.4 + seed, 2, 400 + seed) - .5)
            d = np.stack([np.abs(x) - w - e + edge, np.abs(y) - h - e * 1.3 + edge, np.abs(z) - t + edge], 1)
            out[i] = (np.linalg.norm(np.maximum(d, 0), axis=1) + np.minimum(d.max(1), 0) - edge) * .8
            return out
        m = math.hypot(w, h) * 1.35 + t + k + abs(curve) * w * w + abs(bend) * h * h
        return self.any(f, c - m, c + m, k=k, bones=bones, sides=sides)

    # Points are looked at cube by cube: every cube asks only the shapes that reach into it.
    def cubes(self, p, more=0.0, side=.11):
        """-> (indices of points, their shapes) for every cube that holds points."""
        lo, hi = np.array([it[5] for it in self.items]) - more, np.array([it[6] for it in self.items]) + more
        both = np.array([it[4] is True for it in self.items])
        left = np.array([it[4] is not True and it[4] is not False and it[4] < 0 for it in self.items])
        lo2, hi2 = lo.copy(), hi.copy()
        lo2[left, 0], hi2[left, 0] = -hi[left, 0], -lo[left, 0]
        c = np.floor(p / side).astype(np.int64)
        m = c.min(0)
        n = c.max(0) - m + 1
        k = ((c[:, 0] - m[0]) * n[1] + c[:, 1] - m[1]) * n[2] + c[:, 2] - m[2]
        o = np.argsort(k, kind='stable')
        uk, st = np.unique(k[o], return_index=True)
        for u, a, b in zip(uk, st, [*st[1:], len(o)]):
            q = (V(u // n[2] // n[1], u // n[2] % n[1], u % n[2]) + m) * side
            e = q + side
            hit = ((lo2 < e) & (hi2 > q)).all(1)
            ax0, ax1 = (0, max(-q[0], e[0])) if q[0] < 0 < e[0] else sorted((abs(q[0]), abs(e[0])))
            hit |= both & (lo[:, 0] < ax1) & (hi[:, 0] > ax0) & (lo[:, 1:] < e[1:]).all(1) & (hi[:, 1:] > q[1:]).all(1)
            yield o[a:b], np.nonzero(hit)[0]

    def place(self, p, sides):
        return p * [sides, 1, 1] if sides is not True and sides is not False else np.concatenate([np.abs(p[:, :1]), p[:, 1:]], 1) if sides is True else p

    # Arms that hang close to the body must not grow together with it: a gap runs from below the armpit down.
    def apart(self, gap, high=.36):
        self.gap, a, b = gap, self.rig.P['upperArmL'], self.rig.P['foreArmL']
        self.pit = a[1] + (b[1] - a[1]) * high
        return self

    def group(self, t):
        b = self.items[t][2]
        b = b if isinstance(b, str) else b[0] if isinstance(b, (tuple, list)) else ''
        return 2 if b.startswith(('foreArm', 'hand', 'w_')) else 1 if b.startswith('upperArm') else 0

    def at_apart(self, p):
        d, G, g = np.full(len(p), .2), [self.group(t) for t in range(len(self.items))], self.gap
        for ii, its in self.cubes(p, g * 1.2):
            q0, E = p[ii], np.full((3, len(ii)), .4)
            for t in its:
                f, k, _, sub, sides, lo, hi, _ = self.items[t]
                s = self.place(q0, sides)
                i = np.nonzero(((s > lo - g * 1.2) & (s < hi + g * 1.2)).all(1))[0]
                if len(i):
                    v = f(s[i])
                    if sub:
                        for e in E:
                            e[i] = smax(e[i], -v, k)
                    else:
                        E[G[t]][i] = smin(E[G[t]][i], v, k)
            low = np.minimum(E[2], np.maximum(E[1], (q0[:, 1] - self.pit) * .9))
            trunk, arm = smax(E[0], g - low, .008), smin(E[1], E[2], .025)
            k = np.maximum(.045 * smoothstep(g * .9, g * 2.2, low), 1e-5)
            h = np.clip(.5 + .5 * (arm - trunk) / k, 0, 1)
            d[ii] = np.minimum(arm * (1 - h) + trunk * h - k * h * (1 - h), .2)
        return d

    def at(self, p, mirror=True):
        p = p if self.warp is None else p + self.warp(p)
        if self.gap:
            return self.at_apart(p)
        d = np.full(len(p), .2)
        for ii, its in self.cubes(p):
            q0, e = p[ii], np.full(len(ii), .2)
            for t in its:
                f, k, _, sub, sides, lo, hi, _ = self.items[t]
                s = self.place(q0, sides)
                i = np.nonzero(((s > lo) & (s < hi)).all(1))[0]
                if len(i):
                    v = f(s[i])
                    e[i] = smax(e[i], -v, k) if sub else smin(e[i], v, k)
            d[ii] = e
        return d

    def each(self, v, more=.05):
        """(indices, shapes with weight, their distances) cube by cube; v is already bent."""
        for ii, its in self.cubes(v, more):
            its = [t for t in its if not self.items[t][3]]
            if not its:
                continue
            D = np.full((len(its), len(ii)), 9.0)
            for a, t in enumerate(its):
                f, k, _, _, sides, lo, hi, _ = self.items[t]
                s = self.place(v[ii], sides)
                i = np.nonzero(((s > lo - more) & (s < hi + more)).all(1))[0]
                if len(i):
                    D[a, i] = f(s[i])
            yield ii, its, D

    def tag_at(self, v):
        names = list(dict.fromkeys(self.tags))
        no = np.array([names.index(t) for t in self.tags])
        q = v if self.warp is None else v + self.warp(v)
        out, deep = np.zeros(len(v), int), np.zeros(len(v))
        for ii, its, D in self.each(q):
            deep[ii] = D.min(0)                                    # below the skin of what was there before the cut
            out[ii] = no[np.asarray(its)[D.argmin(0)]]
        for i, it in enumerate(self.items):                       # what is cut out shows on the walls of the hole
            if it[3] and self.tags[i].startswith('in'):
                s = self.place(q, it[4])
                j = np.nonzero(((s > it[5]) & (s < it[6])).all(1))[0]
                if len(j):
                    j = j[(it[0](s[j]) < .012) & (deep[j] < -.0035)]
                    out[j[~np.isin(out[j], [names.index(x) for x in names if x in ('eye', 'tooth', 'heart')])]] = no[i]
        return out, names

    def weights(self, v, f, rounds=10, soft=.012):
        q0 = v if self.warp is None else v + self.warp(v)
        rig, n = self.rig, len(v)
        w = np.zeros((n, len(rig.names)), np.float32)
        for ii, its, D in self.each(q0):
            if self.gap:                                     # whoever is an arm there listens to arms alone
                G = np.array([self.group(t) for t in its])
                B = np.stack([D[G == k].min(0) if (G == k).any() else np.full(len(ii), 9.0) for k in range(3)])
                y = q0[ii][:, 1]
                arm, low = np.minimum(B[1], B[2]) < np.maximum(B[0], self.gap - np.minimum(B[2], np.maximum(B[1], (y - self.pit) * .9))), y < self.pit
                D = D + 9 * np.where(arm & (low | (B[2] < B[1])), G[:, None] == 0, ~arm & ((G[:, None] == 2) | (G[:, None] == 1) & low))
            e = np.exp(-np.clip(D - D.min(0), 0, .3) / soft)
            q = q0[ii]
            right = q[:, 0] < 0

            def put(name, a, sides):
                if name in rig.ix:
                    w[ii, rig.ix[name]] += a
                elif sides is not True and sides is not False:
                    w[ii, rig.ix[name + ('L' if sides == 1 else 'R')]] += a
                else:
                    w[ii, rig.ix[name + 'L']] += a * ~right
                    w[ii, rig.ix[name + 'R']] += a * right
            for a, t in zip(e, its):
                _, _, bones, _, sides, _, _, ab = self.items[t]
                if not (a > 1e-4).any():
                    continue
                if callable(bones):
                    for nm, x in bones(v[ii]).items():
                        put(nm, a * x, sides)
                elif isinstance(bones, tuple) and ab is not None:
                    d = ab[1] - ab[0]
                    x = smoothstep(.15, .85, (self.place(q, sides) - ab[0]) @ d / max(d @ d, 1e-9))
                    put(bones[0], a * (1 - x), sides)
                    put(bones[1], a * x, sides)
                else:
                    put(bones if isinstance(bones, str) else bones[0], a, sides)
        w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
        if rounds:
            f = np.asarray(f)
            e2 = np.unique(np.sort(np.concatenate([f[:, [i, (i + 1) % f.shape[1]]] for i in range(f.shape[1])]), 1), axis=0)
            e2 = e2[e2[:, 0] != e2[:, 1]]
            deg = np.maximum(np.bincount(e2.ravel(), minlength=n), 1)[:, None]
            for _ in range(rounds):
                s_ = np.zeros_like(w)
                for c in np.nonzero(w.any(0))[0]:
                    s_[:, c] = np.bincount(e2[:, 0], w[e2[:, 1], c], n) + np.bincount(e2[:, 1], w[e2[:, 0], c], n)
                w = w * .4 + .6 * s_ / deg
        return w / np.maximum(w.sum(1, keepdims=True), 1e-9)


def spine_of(rig, soft=.10, names=('hips', 'spine', 'chest')):
    """Weights of a trunk: joints change with height."""
    def g(v):
        out, left = {}, np.ones(len(v))
        for a, b in zip(names[::-1], names[::-1][1:] + (None,)):
            t = np.ones(len(v)) if b is None else smoothstep(rig.P[a][1] - soft, rig.P[a][1] + soft, v[:, 1])
            out[a] = left * t
            left = left * (1 - t)
        return out
    return g


# ---- surfaces -------------------------------------------------------------------------------------------------------------
@functools.lru_cache(None)
def scan(name, what='diff'):
    p = glob.glob(f'{POLYHAVEN}/**/{name}_{what}_1k.jpg', recursive=True)
    if not p:
        raise FileNotFoundError(f'{name} {what}')
    return load_img(p[0], mode='RGB' if what in ('diff', 'arm') else 'L')


def three(img, p, n, tile, off=0.0, sharp=5, turn=False):
    """Picture laid over the body from three sides, tile = metres. turn = the picture's upright direction runs along Z where it lies flat."""
    w = np.abs(n) ** sharp
    w = w / w.sum(1, keepdims=True)
    q = p / tile + off
    out = 0
    for i, (a, b) in enumerate(((2, 1), (0, 2), (0, 1))):
        k = w[:, i] > .02
        s = np.zeros((len(p), img.shape[2]), np.float32)
        s[k] = sample(img, q[k, a] + i * .37, -q[k, b])
        out = out + s * w[:, i:i + 1]
    return out / np.maximum((w * (w > .02)).sum(1, keepdims=True), 1e-6)


class Texels:
    """What a paint function works on: places p, directions n (of the fine shape), up, tag(name) 0..1, ao, stuff(scan, tile) -> colour, height 0..1, roughness."""
    def __init__(self, p, n, tags, names, ao):
        self.p, self.n, self.tags, self.names, self.ao = p, n, tags, names, ao
        self.up = n[:, 1]

    def tag(self, *names):
        return sum((self.tags[:, self.names.index(k)] for k in names if k in self.names), np.zeros(len(self.p), np.float32))

    def stuff(self, name, tile, off=0.0, dark=1.0):
        c = srgb_lin(three(scan(name), self.p, self.n, tile, off)) * dark
        try:
            h = three(scan(name, 'disp'), self.p, self.n, tile, off)[:, 0]
        except FileNotFoundError:
            h = luminance(c)
        r = three(scan(name, 'arm'), self.p, self.n, tile, off)[:, 1]
        lo, hi = np.percentile(h, [2, 98])
        return c, np.clip((h - lo) / max(hi - lo, 1e-3), 0, 1), r

    def noise(self, f, o=3, seed=0):
        return fbm(self.p * f, o, seed)


def charts(v, f, count, turn=5.0, rounds=7, seed=2):
    """Cut a rough mesh into `count` patches, each looking one way (grown from seeds, Lloyd's way) -> patch per face."""
    import heapq
    c = v[f].mean(1)
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    ar = np.linalg.norm(n, axis=1) + 1e-12
    ed, nb = {}, [[] for _ in f]
    for i, t in enumerate(f):
        for a in range(3):
            k = (min(int(t[a]), int(t[(a + 1) % 3])), max(int(t[a]), int(t[(a + 1) % 3])))
            if k in ed:
                nb[i].append(ed[k])
                nb[ed[k]].append(i)
            else:
                ed[k] = i
    pr = np.array([(i, j) for i, l in enumerate(nb) for j in l])
    for _ in range(5):                                                  # small bumps do not make a new patch
        m = n.copy()
        for k in range(3):
            m[:, k] += np.bincount(pr[:, 0], n[pr[:, 1], k], len(f))
        n = m * .5
    n = norm(n)
    dist = np.linalg.norm(c[pr[:, 0]] - c[pr[:, 1]], axis=1)
    near, at = [[] for _ in f], 0
    for (i, j), d in zip(pr, dist):
        near[i].append((int(j), float(d)))
    g = R_(seed)
    seeds = [int(x) for x in g.choice(len(f), count, replace=False, p=ar / ar.sum())]
    N = [n[s_] for s_ in seeds]
    for r in range(rounds):
        lab, best = np.full(len(f), -1), np.full(len(f), 1e9)
        q = [(0.0, s_, k) for k, s_ in enumerate(seeds)]
        while True:
            heapq.heapify(q)
            while q:
                d, i, k = heapq.heappop(q)
                if lab[i] >= 0:
                    continue
                lab[i], best[i] = k, d
                for j, e in near[i]:
                    if lab[j] < 0:
                        b = 1 - float(n[j] @ N[k])
                        if b < .80:
                            heapq.heappush(q, (d + e * (1 + turn * b * b * 4), j, k))
            left = np.nonzero(lab < 0)[0]
            if not len(left):
                break
            s_ = int(left[ar[left].argmax()])
            seeds.append(s_)
            N.append(n[s_])
            q = [(0.0, s_, len(seeds) - 1)]
        if r == rounds - 1:
            break
        seeds2, N2 = [], []
        for k in range(len(seeds)):
            i = np.nonzero(lab == k)[0]
            if not len(i):
                continue
            m = norm((n[i] * ar[i, None]).sum(0))
            o = np.average(c[i], axis=0, weights=ar[i])
            seeds2.append(int(i[(np.linalg.norm(c[i] - o, axis=1) * (1 + 2 * (1 - n[i] @ m))).argmin()]))
            N2.append(m)
        seeds, N = seeds2, N2
    return lab


def smart_uv(v, f, density=None, count=None, margin=.003):
    """Unwrap a thin rough triangle mesh in patches (Blender) -> uv per corner (n faces, 3, 2), 0..1, origin top left."""
    b = bl()
    lab = charts(v, f, count or int(np.clip(len(f) / 110, 40, 170)))
    ob = bl_mesh('uw', v, f, smooth=False)
    me = ob.data
    me.uv_layers.new(name='uv')
    ed = {}
    for i, t in enumerate(f):
        for a in range(3):
            ed.setdefault((min(int(t[a]), int(t[(a + 1) % 3])), max(int(t[a]), int(t[(a + 1) % 3]))), set()).add(int(lab[i]))
    for e in me.edges:
        e.use_seam = len(ed.get(tuple(sorted(e.vertices)), (0,))) > 1
    b.context.view_layer.objects.active = ob
    for o in b.context.view_layer.objects:
        o.select_set(o is ob)
    b.ops.object.mode_set(mode='EDIT')
    b.ops.mesh.select_all(action='SELECT')
    b.ops.uv.unwrap(method='ANGLE_BASED', margin=0.0)
    b.ops.object.mode_set(mode='OBJECT')
    co = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers[0].data.foreach_get('uv', co)
    co = co.reshape(-1, 3, 2).astype(float)
    # pieces: faces that share an edge with equal places in the picture
    key = {}
    parent = np.arange(len(f))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    for i, t in enumerate(f):
        for a in range(3):
            c = (a + 1) % 3
            k = tuple(sorted(((int(t[a]), *np.round(co[i, a], 5)), (int(t[c]), *np.round(co[i, c], 5)))))
            if k in key:
                parent[find(i)] = find(key[k])
            key[k] = i
    root = np.array([find(i) for i in range(len(f))])
    A3 = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1)
    e1, e2 = co[:, 1] - co[:, 0], co[:, 2] - co[:, 0]
    A2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0])
    dens = np.ones(len(f)) if density is None else density(v[f].mean(1))
    for r in np.unique(root):
        i = root == r
        s = math.sqrt(A3[i].sum() / max(A2[i].sum(), 1e-12)) * float(np.average(dens[i], weights=A3[i] + 1e-9))
        c = co[i].reshape(-1, 2).min(0)
        co[i] = (co[i] - c) * s * .1
    me.uv_layers[0].data.foreach_set('uv', co.astype(np.float32).ravel())
    b.ops.object.mode_set(mode='EDIT')
    b.ops.mesh.select_all(action='SELECT')
    b.ops.uv.select_all(action='SELECT')
    b.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE')
    b.ops.object.mode_set(mode='OBJECT')
    me.uv_layers[0].data.foreach_get('uv', q := np.empty(len(me.loops) * 2, np.float32))
    b.data.objects.remove(ob)
    q = q.reshape(-1, 3, 2).astype(float)
    e1, e2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
    used = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() / 2
    log(f'atlas: {len(np.unique(root))} pieces, {used:.0%} used, {math.sqrt(used * 2 / A3.sum()):.3f} per metre')
    return q * [1, -1] + [0, 1]


def split(name, material, v, f, co, w, nrm):
    uv, ui = np.unique(np.round(co.reshape(-1, 2), 6), axis=0, return_inverse=True)
    return Part.from_faces(name, material, v, f, ui.reshape(-1, 3), np.clip(uv, 0, 1), w, normals=nrm)


# ---- hanging things: moss, lichen, rootlets, sedge --------------------------------------------------------------------------
def strands_picture(size=(1024, 1024), seed=4, tones=None):
    """Four lanes of the width side by side: curtain of moss, beard lichen, rootlets, sedge (grows from the top edge down)."""
    from PIL import ImageDraw
    W, H = size
    ss, g = 2, R_(seed)
    tones = tones or [((.022, .029, .007), (.062, .072, .020)), ((.055, .064, .040), (.110, .122, .080)), ((.030, .020, .013), (.085, .060, .038)), ((.034, .038, .014), (.092, .084, .038))]
    im = Image.new('RGBA', (W * ss, H * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    LW = W * ss / 4

    def line(P, r0, r1, c):
        c = tuple(int(255 * x) for x in np.clip(lin_srgb(np.asarray(c)), 0, 1)) + (255,)
        for i in range(len(P) - 1):
            r = lerp(r0, r1, i / (len(P) - 1))
            d.line([tuple(P[i]), tuple(P[i + 1])], fill=c, width=max(1, int(r)))

    def strand(lane, x, y, L, wave, r, lean=0.0, n=26, branch=0.0, depth=0):
        a, b = tones[lane]
        ph, fr = g.uniform(0, 6.28), g.uniform(1.0, 2.6)
        t = np.linspace(0, 1, n)
        X = x + wave * LW * (np.sin(ph + t * fr * 6.28) - math.sin(ph)) * (.2 + t) + lean * LW * t + np.cumsum(g.normal(0, wave * LW * .05, n))
        X = np.clip(X, LW * (lane + .02), LW * (lane + .98))
        c = lerp(np.array(a), np.array(b), g.uniform(0, 1)) * g.uniform(.75, 1.2)
        P = np.stack([X, y + t * L], 1)
        if branch and depth < 2:
            for i in range(2, n - 2):
                if g.random() < branch:
                    strand(lane, X[i], P[i, 1], L * g.uniform(.10, .28) * (1 - t[i] * .5), wave * .7, r * .6, g.uniform(-.25, .25), 9, branch * .6, depth + 1)
        line(P, r, max(1, r * .35), c)
    for dark in (True, False):                                         # a dense layer behind, single strands before it
        for _ in range(150 if dark else 90):
            u, side = g.uniform(0, 1), g.integers(0, 2)                    # two fringes to a lane, thin at their sides
            edge = 1 - abs(2 * u - 1) ** 1.5
            u = (side + .10 + .80 * u) / 2
            strand(0, LW * u, 0, H * ss * (.30 + .62 * g.uniform(0, 1) ** 1.6) * (.35 + .65 * edge) * (.85 if dark else 1), .035, 7 * ss / 2)
    for _ in range(46):
        u, side = g.uniform(0, 1), g.integers(0, 2)
        strand(1, LW * (1 + (side + .14 + .72 * u) / 2), 0, H * ss * g.uniform(.35, .96) * (.35 + .65 * (1 - abs(2 * u - 1))), .05, 2.6 * ss, branch=.32)
    for _ in range(26):
        u, side = g.uniform(0, 1), g.integers(0, 2)
        strand(2, LW * (2 + (side + .14 + .72 * u) / 2), 0, H * ss * g.uniform(.4, .97) * (.35 + .65 * (1 - abs(2 * u - 1))), .07, 5.5 * ss, branch=.16)
    for _ in range(60):
        u = g.uniform(0, 1)
        strand(3, LW * (3.36 + .28 * u), 0, H * ss * g.uniform(.35, .97), .008, 6 * ss, (u - .5) * .55 + g.uniform(-.1, .1), 14)
    a = np.asarray(im.resize((W, H), Image.LANCZOS), np.float32) / 255
    al = a[..., 3]
    rgb = push_pull(np.where(al[..., None] > .02, a[..., :3] / np.maximum(al[..., None], .02), 0).clip(0, 1), al > .3)
    y = np.linspace(0, 1, H)[:, None, None]
    rgb = rgb * lerp(.62, 1.05, smoothstep(0, .5, y))                                           # roots lie in the shade of the body
    return np.concatenate([rgb, np.clip(al * 1.35, 0, 1)[..., None]], 2)


class Cards:
    """Strips that hang or stand. add(root, direction, length, width, lane 0..3, weights over the length [(name, …)], out = way the light sees)."""
    def __init__(self, rig, seed=1):
        self.rig, self.g, self.P, self.narrow = rig, R_(seed), [], .5

    def add(self, root, way, length, width, lane, bones, out, segs=3, bow=.0, part=None, sag=0.0, w=None):
        g, root, way, out = self.g, V(*root), norm(V(*way)), norm(V(*out))
        side = norm(np.cross(way, out) if np.linalg.norm(np.cross(way, out)) > .1 else V(1, 0, 0))
        out2 = norm(np.cross(side, way))
        if part is None:                                       # a narrow window of the lane: many thin fringes instead of leaves
            x0 = .5 * (g.random() < .5)
            part, width = (x0, x0 + self.narrow), width * self.narrow * 1.25
        x0, x1 = part
        x0, x1 = (x0, x1) if g.random() < .5 else (x1, x0)
        v, uv, W = [], [], []
        for i in range(segs + 1):
            t = i / segs
            c = root + way * length * t + out2 * bow * length * math.sin(t * math.pi * .5) - V(0, sag * length * t * t, 0)
            for s, x in ((-.5, x0), (.5, x1)):
                v.append(c + side * s * width * lerp(1, .85, t))
                uv.append([(lane + .02 + .96 * x) / 4, .004 + .99 * t])
                if w is not None:
                    W.append(w)
                else:
                    r = np.zeros(len(self.rig.names), np.float32)
                    b = [bones] if isinstance(bones, str) else bones
                    k = t * (len(b) - 1)
                    r[self.rig.ix[b[int(k)]]] += 1 - k % 1
                    r[self.rig.ix[b[min(int(k) + 1, len(b) - 1)]]] += k % 1
                    W.append(r)
        f = []
        for i in range(segs):
            a = i * 2
            f += [[a, a + 1, a + 3], [a, a + 3, a + 2]]
        n = norm(np.tile(out * .8 + V(0, .5, 0), (len(v), 1)))
        self.P.append(Part('c', 'cloth_moss', v, n, uv, f, np.array(W)))
        return self

    def part(self, name='moss'):
        return Part.join(name, 'cloth_moss', self.P)


# ---- all of it -------------------------------------------------------------------------------------------------------------
def clay(S, box, h, out, views, relief=None, size=(560, 620), extra=()):
    """Quick pictures of the shape alone."""
    v, f = surface_nets(S.at, *box, h, 1.6)
    log('clay', len(v))
    n = vertex_normals(v, f)
    if relief:
        T, names = S.tag_at(v)
        v = v + n * relief(v, n, T, names)[:, None]
    items = [{'v': v, 'f': f, 'color': (.55, .55, .55)}] + [{'v': p.pos, 'f': p.tris, 'color': (.35, .5, .3)} for p in extra]
    for i, view in enumerate(views):
        render(items, f'{out}-{i}.png', view, size, 6)


def finish(S, out, box, h, tris, relief, paint, extra=(), extra_mats=None, material='leather_bark', size=2048, normal_size=None, density=None, protect=None, rounds=10, soft=.012,
           props=None, quality=76, normal_quality=80, count=None, glow_size=512, ao_dist=.35, extras=None, debug=None, ratio2=None, mats=None, lod=None, metres=None):
    """Field → light mesh with pictures → GLB. `lod` = {'out': path, 'tris': n}: the same figure once more, denser, on its own atlas (ultra)."""
    t0 = time.time()
    bl_reset()
    probe = S.at(R_(3).uniform(box[0], box[1], (30000, 3)))                     # finger print of the shape: changing only colours needs no new mesh
    who = os.path.basename(out).replace('.glb', '')

    def coarse():
        v, f = surface_nets(S.at, *box, h[0], 1.6)
        return dict(v=v, f=f, T=S.tag_at(v)[0], W=S.weights(v, f, rounds, soft))

    def fine():
        v, f = surface_nets(S.at, *box, h[1], 1.6)
        return dict(v=v, f=f, T=S.tag_at(v)[0])
    names = list(dict.fromkeys(S.tags))
    a = cached(who + '-mid', ['w3', probe, h[0], rounds, soft, S.tags, [str(i[2]) for i in S.items if not callable(i[2])]], coarse)
    mv, mf, T, W = a['v'], a['f'], a['T'], a['W']
    mv2 = mv + vertex_normals(mv, mf) * relief(mv, vertex_normals(mv, mf), T, names)[:, None]
    a = cached(who + '-fine', ['w3', probe, h[1], S.tags], fine)
    hv, hf, HT = a['v'], a['f'], a['T']
    hn = vertex_normals(hv, hf)
    hv = hv + hn * relief(hv, hn, HT, names)[:, None]
    log(f'field {time.time() - t0:.0f} s: middle {len(mv)}, fine {len(hv)}')
    ratio = (lod['tris'] if lod else tris) / len(tri_faces(mf))
    if protect is not None:
        b = bl()
        ob = bl_mesh('dec', mv2, mf)
        m = ob.modifiers.new('d', 'DECIMATE')
        m.ratio = ratio
        g, k = ob.vertex_groups.new(name='p'), np.round(protect(mv2) * 20) / 20
        for x in np.unique(k):
            g.add([int(i) for i in np.nonzero(k == x)[0]], float(1 - x), 'REPLACE')
        m.vertex_group, m.vertex_group_factor = 'p', 2.5e-4
        lv, lf = bl_eval(ob)
        b.data.objects.remove(ob)
        lf = tri_faces(lf)
    else:
        lv, lf = decimate(mv2, mf, ratio)
    lf = lf[(lf[:, 0] != lf[:, 1]) & (lf[:, 1] != lf[:, 2]) & (lf[:, 0] != lf[:, 2])]
    lw = transfer_weights(lv, mv2, mf, W)
    ln = norm(vertex_normals(lv, lf))
    co = smart_uv(lv, lf, density, count)
    body = split('body', material, lv, lf, co, lw, ln)
    if lod:                                                     # the dense mesh (ultra) and the light one share one atlas
        rich = body
        body = decimate_part(rich, tris / len(rich.tris), None if protect is None else protect(rich.pos), 2.5e-4)
        os.makedirs(os.path.dirname(lod['out']), exist_ok=True)
        i = write_glb(lod['out'], S.rig, [rich] + [p for p in (lod.get('extra') or extra) if p.name != 'shade'], {material: {}, **{k: {} for k in (extra_mats or {})}}, extras=extras)
        props = {**(props or {}), 'ultra': lod['path']}
        log(f'ultra {i["bytes"] / 1e6:.2f} MB, {i["triangles"]}')
    log('thin', len(body.tris), 'tris', len(body.pos), 'corners', round(time.time() - t0), 's')
    bk = cached(who + '-bake', [body.pos, body.uv, hv, size, ao_dist], lambda: bake(body, high=(hv, hf), size=size, extrusion=h[0] * 1.6 + .006, ray=h[0] * 4 + .02, ao=True, ao_samples=32, ao_dist=ao_dist, occluders=[(p.pos, p.tris) for p in extra if p.name == 'shade']))
    bk = {k: np.asarray(v) for k, v in bk.items()}
    # what every texel lies on
    e1, e2 = body.uv[body.tris[:, 1]] - body.uv[body.tris[:, 0]], body.uv[body.tris[:, 2]] - body.uv[body.tris[:, 0]]
    A2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum()
    A3 = np.linalg.norm(np.cross(body.pos[body.tris[:, 1]] - body.pos[body.tris[:, 0]], body.pos[body.tris[:, 2]] - body.pos[body.tris[:, 0]]), axis=1).sum()
    per = math.sqrt(A2 / A3)
    nu = len(names)
    bvh_i = nearest(body.pos, hv)[0][:, 0]
    at = np.concatenate([body.pos, body.nrm, np.zeros((len(body.pos), 1))], 1)
    m, mask = rasterize(body.uv, body.tris, size, at, grow=1.0)
    q = m[mask]
    p, n = np.nan_to_num(q[:, :3].astype(float)), np.nan_to_num(q[:, 3:6].astype(float))
    n[np.linalg.norm(n, axis=1) < 1e-6] = (0, 1, 0)
    n = norm(n)
    # tags from the fine shape, softly: a coarse grid of votes is enough
    cell = h[1] * 2.2
    key = lambda x: (np.floor(x / cell).astype(np.int64) + 4000) @ np.array([1, 10000, 100000000])
    lo = {}
    one = np.eye(nu, dtype=np.float32)[HT]
    ks = key(hv)
    uk, inv = np.unique(ks, return_inverse=True)
    vote = np.zeros((len(uk), nu), np.float32)
    np.add.at(vote, inv.reshape(-1), one)
    tag = np.zeros((len(p), nu), np.float32)
    g = R_(1)
    for dx in range(4):
        kp = key(p + g.uniform(-.75, .75, p.shape) * cell)
        i = np.clip(np.searchsorted(uk, kp), 0, len(uk) - 1)
        tag += vote[i] * (uk[i] == kp)[:, None]
    none = tag.sum(1) < .5
    if none.any():
        near = np.zeros((len(body.pos), nu), np.float32)
        near[np.arange(len(body.pos)), HT[bvh_i]] = 1
        nm, _ = rasterize(body.uv, body.tris, size, near, grow=1.0)
        tag[none] = nm[mask][none] + 1e-4
    tag /= tag.sum(1, keepdims=True)
    ao = np.clip(push_pull(np.dstack([bk['ao']]), mask)[..., 0], 0, 1)
    # directions of the fine shape: tangent picture back to model space is not worth it, its height enters through ao
    P = Texels(p, n, tag, names, ao[mask])
    out4 = paint(P)
    col, hgt, rough, glow = [None if x is None else np.nan_to_num(x) for x in out4]
    back = lambda a: push_pull(_put(a, mask, size), mask)
    H = back(hgt[:, None])[..., 0]
    nf = height_to_normal(H, 1 / (per * size), 1.0)
    big = push_pull(bk['normal'], mask)
    nrm = blend_normals(big, nf, 1.0)
    color = np.clip(lin_srgb(np.clip(back(np.asarray(col)), 0, 1)), 0, 1) * lerp(.60, 1.0, smoothstep(.12, .85, ao))[..., None]
    orm = np.stack([ao, back(np.asarray(rough)[:, None])[..., 0], np.zeros_like(ao)], -1)
    if isinstance(rough, tuple):
        raise ValueError
    metal = getattr(P, 'metal', None)
    if metal is not None:
        orm[..., 2] = back(metal[:, None])[..., 0]
    mat = dict(color=color, normal=nrm, orm=_down(orm, size // 2), quality=quality, normalQuality=normal_quality, ormQuality=70, extras={'metres': metres or 1 / per, **(props or {})})
    if normal_size and normal_size != size:
        mat['normal'] = np.asarray(to_img(nrm).resize((normal_size, normal_size), Image.LANCZOS), np.float32) / 255
    if glow is not None:
        mat['emissive'] = _down(np.clip(back(np.asarray(glow)), 0, 1), glow_size)
        mat['emissiveFactor'] = [1, 1, 1]
    if debug:
        for k in ('color', 'normal'):
            save_img(mat[k], f'{debug}-{k}.jpg')
    parts = [body] + [p for p in extra if p.name != 'shade']
    info = write_glb(out, S.rig, parts, {material: mat, **(extra_mats or {})}, extras=extras)
    log(f'{os.path.basename(out)}: {info["bytes"] / 1e6:.2f} MB, {info["triangles"]} triangles, {time.time() - t0:.0f} s')
    return body


def _put(a, mask, size):
    o = np.zeros((size, size, a.shape[1]), np.float32)
    o[mask] = a
    return o


def _down(a, size):
    while a.shape[0] > size:
        h, w = a.shape[0] // 2, a.shape[1] // 2
        a = a[:h * 2, :w * 2].reshape(h, 2, w, 2, -1).mean((1, 3))
    return a


def mixed(base, *layers):
    """Lay stuff over stuff: base and layers = (colour, height in m, roughness), weight. -> colour, height, roughness"""
    c, h, r = base
    c, h, r = c.copy(), np.array(h, float), np.array(r, float)
    for (c2, h2, r2), k in layers:
        k = np.clip(k, 0, 1)
        c, h, r = lerp(c, c2, k[:, None]), lerp(h, h2, k), lerp(r, r2, k)
    return c, h, r


def sheet(files, out, cols=3):
    ims = [Image.open(f).convert('RGB') for f in files]
    w, h = ims[0].size
    o = Image.new('RGB', (w * cols, h * -(-len(ims) // cols)))
    for i, im in enumerate(ims):
        o.paste(im, (i % cols * w, i // cols * h))
    o.save(out, quality=88)
