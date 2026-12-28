# Mesh builder with texture layers, plus the quantised GLB writer.
import json, struct
import numpy as np
from world_common import unit

# layers of the building textures (world_tex.py: s0…s8)
STONE, DRY, WOOD, PLANK, THATCH, PLASTER, ROCKS, MISC, BARK, FIRBARK = range(10)
BIRCHBARK, PINEBARK = 16, 17                # 10…15 belong to world_village.py and world_objects.py


def hash3(i, j, k, s):
    h = (i * 374761393 + j * 668265263 + k * 2147483629 + s * 1274126177) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffff) / 65535.0


def noise(P, f=1.0, s=0):
    """Value noise −1…1 at points P (n,3)."""
    Q = np.asarray(P, float) * f + 1000
    I = np.floor(Q).astype(np.int64)
    F = Q - I
    F = F * F * (3 - 2 * F)
    r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (F[:, 0] if a else 1 - F[:, 0]) * (F[:, 1] if b else 1 - F[:, 1]) * (F[:, 2] if c else 1 - F[:, 2])
                r = r + w * hash3(I[:, 0] + a, I[:, 1] + b, I[:, 2] + c, s)
    return r * 2 - 1


def normals(P, T):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    N = np.zeros_like(P)
    for k in range(3):
        np.add.at(N, T[:, k], n)
    return unit(N)


class Mesh:
    def __init__(self, seed=1, cheap=False):
        self.rng = np.random.default_rng(seed)           # layout
        self.fine = np.random.default_rng(seed + 999)    # surface detail, so that both detail levels stand alike
        self.cheap = cheap
        self.parts = []
        self.stack = [np.eye(4)]
        self.tint = np.array([1., 1, 1])

    # -- transforms
    def push(self, x=0, y=0, z=0, yaw=0, pitch=0, roll=0, s=1.0):
        cy, sy, cp, sp, cr, sr = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch), np.cos(roll), np.sin(roll)
        R = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
        m = np.eye(4)
        m[:3, :3] = R * s
        m[:3, 3] = (x, y, z)
        self.stack.append(self.stack[-1] @ m)
        return self

    def pop(self):
        self.stack.pop()
        return self

    def add(self, P, T, uv, layer, tint=None, N=None, glow=0, wind=0, col=None):
        P, T = np.asarray(P, float), np.asarray(T, np.int64)
        m = self.stack[-1]
        W = P @ m[:3, :3].T + m[:3, 3]
        n = normals(W, T) if N is None else unit(np.asarray(N, float) @ m[:3, :3].T)
        c = np.ones((len(P), 3)) * (self.tint * (np.ones(3) if tint is None else np.asarray(tint, float))) if col is None else np.asarray(col, float) * self.tint
        full = lambda v: np.broadcast_to(np.asarray(v, float), (len(P),)).copy()
        self.parts.append(dict(p=W, t=T, uv=np.asarray(uv, float), n=n, c=c, l=full(layer), g=full(glow), w=full(wind)))
        return self

    def grid(self, fn, nu, nv, layer, uvfn=None, flip=False, **kw):
        """Surface fn(u, v) → (n,3) over the unit square; smooth."""
        u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij')
        u, v = u.ravel(), v.ravel()
        P = np.asarray(fn(u, v), float)
        i, j = np.meshgrid(np.arange(nu), np.arange(nv), indexing='ij')
        a = (i * (nv + 1) + j).ravel()
        b, c, d = a + nv + 1, a + nv + 2, a + 1
        T = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
        if flip:
            T = T[:, ::-1]
        uv = np.stack(uvfn(u, v), 1) if uvfn else np.stack([u, v], 1)
        return self.add(P, T, uv, layer, **kw)

    def quad(self, a, b, c, d, layer, uv=((0, 0), (1, 0), (1, 1), (0, 1)), **kw):
        return self.add([a, b, c, d], [[0, 1, 2], [0, 2, 3]], uv, layer, **kw)

    def beam(self, a, b, w, h=None, layer=WOOD, wob=0.012, cham=0.18, seg=0.7, up=(0, 1, 0), tint=None, tex=1.1, caps=True, taper=1.0, back=True):
        """Hewn beam from a to b with broken edges and a slightly wandering axis."""
        a, b, h = np.asarray(a, float), np.asarray(b, float), h or w
        L = np.linalg.norm(b - a)
        f = (b - a) / L
        r = np.cross(f, up)
        if np.linalg.norm(r) < .1:
            r = np.cross(f, (0, 0, 1.))
        r = unit(r)
        q = np.cross(r, f)
        n = max(1, int(round(L / seg)))
        c = cham * min(w, h)
        x, y = w / 2, h / 2
        if self.cheap:
            return self._bar(a, b, r, q, w, h, L, layer, tint, tex, taper, back)
        ring = np.array([[x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c], [-x + c, -y], [x - c, -y]])
        per = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(ring, -1, 0) - ring, axis=1))])
        ring = np.vstack([ring, ring[:1]])
        rng = self.fine
        P, uv = [], []
        off = rng.random(2) * 3
        ph = rng.random(3) * 6
        for k in range(n + 1):
            t = k / n
            s = (1 + (taper - 1) * t) * (1 + rng.uniform(-.05, .05))
            e = np.sin(t * np.pi)
            o = r * wob * e * np.sin(t * 5 + ph[0]) * 1.6 + q * wob * e * np.sin(t * 4 + ph[1]) * 1.6
            j = rng.uniform(-1, 1, (8, 2)) * wob * .5
            j = np.vstack([j, j[:1]])
            P.append(a + f * L * t + o + (ring[:, :1] * s + j[:, :1]) * r + (ring[:, 1:] * s + j[:, 1:]) * q)
            uv.append(np.stack([off[0] + per / tex, np.full(9, off[1] + L * t / tex)], 1))
        P, uv = np.concatenate(P), np.concatenate(uv)
        if layer == PLANK:                           # the boards of that picture lie along u: grain along the beam, one board wide
            uv = np.stack([uv[:, 1], uv[:, 0] * .36], 1)
        T = []
        for k in range(n):
            for i in range(8 if back else 5):
                o, p = k * 9 + i, (k + 1) * 9 + i
                T += [[o, p + 1, o + 1], [o, p, p + 1]]
        col = np.ones((len(P), 3)) * (np.ones(3) if tint is None else np.asarray(tint)) * rng.uniform(.86, 1.12)
        nrm = normals(P, np.array(T))
        for k in range(n + 1):                       # the ring is closed: average the doubled seam
            nrm[k * 9] = nrm[k * 9 + 8] = unit(nrm[k * 9] + nrm[k * 9 + 8])
        self.add(P, T, uv, layer, N=nrm, col=col)
        if caps:
            for k, s in ((0, 1), (n, -1)):
                R = P[k * 9:k * 9 + 8]
                tt = np.array([[0, i, i + 1] for i in range(1, 7)])
                self.add(R, tt[:, ::1 if s > 0 else -1], ring[:8] / tex * .8 + off, layer, tint=col[0] * .8)
        return self

    def _bar(self, a, b, r, q, w, h, L, layer, tint, tex, taper, back):
        x, y = w / 2, h / 2
        for k, (n, t, hw, off) in enumerate(((r, q, y, x), (q, -r, x, y), (-r, -q, y, x), (-q, r, x, y))):
            if k == 3 and not back:
                continue
            P = [a + n * off - t * hw, a + n * off + t * hw, b + n * off * taper + t * hw * taper, b + n * off * taper - t * hw * taper]
            uv = np.array([[0, 0], [2 * hw / tex, 0], [2 * hw / tex, L / tex], [0, L / tex]])
            self.add(P, [[0, 2, 1], [0, 3, 2]], uv[:, ::-1] * [1, .36] if layer == PLANK else uv, layer, tint=tint, N=np.tile(n, (4, 1)))
        return self

    def box(self, w, h, d, x, y, z, layer, **kw):
        """Axis-aligned hewn block, (x, y, z) = middle of the bottom."""
        if w >= max(h, d):
            return self.beam([x - w / 2, y + h / 2, z], [x + w / 2, y + h / 2, z], d, h, layer, **kw)
        if h >= max(w, d):
            return self.beam([x, y, z], [x, y + h, z], d, w, layer, **kw)
        return self.beam([x, y + h / 2, z - d / 2], [x, y + h / 2, z + d / 2], w, h, layer, **kw)

    def mesh(self, m, layer=None, tint=None, **kw):
        """Insert a prepared mesh dict (pos, nor, uv, tri)."""
        return self.add(m['pos'], m['tri'], m['uv'], m['layer'] if layer is None else layer, tint=tint, N=m['nor'], **kw)

    def done(self):
        out, at = {k: [] for k in 'p t uv n c l g w'.split()}, 0
        for q in self.parts:
            for k in out:
                out[k].append(q[k] + at if k == 't' else q[k])
            at += len(q['p'])
        return {k: np.concatenate(v) for k, v in out.items()}


def clean(m, eps=1e-9):
    """Drop triangles without area, weld identical vertices, order triangles by first use."""
    P, T = m['p'], m['t']
    a = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)
    T = T[a > eps]
    key = np.concatenate([np.round(P, 4), np.round(m['uv'], 4), np.round(m['n'], 2), np.round(m['c'], 2), np.stack([m['l'], np.round(m['g'], 2), np.round(m['w'], 2)], 1)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    T = inv.reshape(-1)[T]
    used, tt = np.unique(T, return_inverse=True)
    sel = first[used]
    out = {k: v[sel] for k, v in m.items() if k != 't'}
    out['t'] = tt.reshape(-1, 3)
    return out


def write_glb(path, meshes, extras):
    """meshes: {name: {part: mesh dict}} → GLB with KHR_mesh_quantization. Vertex = 24 bytes:
    position 3×i16 + pad, normal 3×i8 + pad, uv 2×i16, colour 4×u8 (rgb tint, a = glow), _DATA 4×u8 (layer, wind, 0, 0)."""
    blob, views, accs, gm, nodes = bytearray(), [], [], [], []

    def view(b, target, stride=None):
        while len(blob) % 4:
            blob.append(0)
        v = dict(buffer=0, byteOffset=len(blob), byteLength=len(b), target=target)
        if stride:
            v['byteStride'] = stride
        blob.extend(b)
        views.append(v)
        return len(views) - 1
    stats = {}
    for name, parts in meshes.items():
        allp = np.concatenate([p['p'] for p in parts.values()])
        ext = float(np.abs(allp).max()) or 1.0
        q = ext / 32767
        prims, info = [], {}
        for mat, m in parts.items():
            m = clean(m)
            n = len(m['p'])
            us = max(1e-3, float(np.abs(m['uv']).max())) / 32767
            v = np.zeros(n, dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('u', '<i2', 2), ('c', 'u1', 4), ('d', 'u1', 4)])
            v['p'][:, :3] = np.round(m['p'] / q)
            v['n'][:, :3] = np.round(m['n'] * 127)
            v['u'] = np.round(m['uv'] / us)
            v['c'][:, :3] = np.clip(np.round(m['c'] * 128), 0, 255)          # 128 = untinted
            v['c'][:, 3] = np.clip(np.round(m['g'] * 255), 0, 255)
            v['d'][:, 0] = m['l']
            v['d'][:, 1] = np.clip(np.round(m['w'] * 255), 0, 255)
            vb = view(v.tobytes(), 34962, 24)
            base = len(accs)
            lo, hi = v['p'][:, :3].min(0), v['p'][:, :3].max(0)
            accs.append(dict(bufferView=vb, byteOffset=0, componentType=5122, count=n, type='VEC3', min=[int(x) for x in lo], max=[int(x) for x in hi]))
            accs.append(dict(bufferView=vb, byteOffset=8, componentType=5120, normalized=True, count=n, type='VEC3'))
            accs.append(dict(bufferView=vb, byteOffset=12, componentType=5122, count=n, type='VEC2'))
            accs.append(dict(bufferView=vb, byteOffset=16, componentType=5121, normalized=True, count=n, type='VEC4'))
            accs.append(dict(bufferView=vb, byteOffset=20, componentType=5121, count=n, type='VEC4'))
            t = m['t'].astype('<u2' if n < 65536 else '<u4')
            ib = view(t.tobytes(), 34963)
            accs.append(dict(bufferView=ib, componentType=5123 if n < 65536 else 5125, count=int(t.size), type='SCALAR'))
            prims.append(dict(attributes=dict(POSITION=base, NORMAL=base + 1, TEXCOORD_0=base + 2, COLOR_0=base + 3, _DATA=base + 4), indices=base + 5,
                              material=0 if mat == 'solid' else 1, extras=dict(uvScale=us, part=mat)))
            info[mat] = [int(len(m['t'])), n]
        gm.append(dict(name=name, primitives=prims))
        nodes.append(dict(name=name, mesh=len(gm) - 1, scale=[q, q, q]))
        stats[name] = info
    while len(blob) % 4:
        blob.append(0)
    g = dict(asset=dict(version='2.0', generator='Glutpfad world build'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'],
             scene=0, scenes=[dict(nodes=list(range(len(nodes))), extras=extras)], nodes=nodes, meshes=gm,
             materials=[dict(name='solid'), dict(name='leaf', doubleSided=True, alphaMode='MASK')], accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    j = json.dumps(g, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(blob)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A) + j)
        f.write(struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
    return stats
