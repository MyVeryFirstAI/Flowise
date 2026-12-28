#!/usr/bin/env python3
"""charlib - builds game characters (skinned GLB) out of the CC0 MakeHuman data for the graphics pilot.

Run every build script with   <venv>/bin/python -I build_xxx.py   (bpy 5.3, numpy, PIL; no scipy).

Conventions
  * metres, +Y up, facing +Z, the character's LEFT side is +X. Blender is used in the same axes (gravity = -Y).
  * "bind pose"  = the A-pose the MakeHuman mesh is modelled in; all geometry is made there.
    "rest pose"  = the game's rest pose (arms straight down, palms to the body). Joint nodes have identity rotation there.
    GameRig holds for every bone J (pivot in bind pose), R (bind -> rest rotation) and P (pivot in rest pose);
    the inverse bind matrix is [R | -R J], so the joint nodes stay pure translations.
  * weights are dense float arrays (vertices x rig.names).
  * all UVs have their origin at the top left (glTF, PIL); Blender helpers flip them on the way in.

Typical use (build_kael.py is the complete example)
  body = Body({**macro(old=.3, muscle=.6), 'nose/nose-hump-incr': .4, **both('eyes/@-eye-bag-incr', .4)}, height=1.78)
         targets = file names below data/targets with weights; scale {'head': f, ...} and warp(v) -> v for non-human proportions;
         lift = height of the shoe soles. body.v (metres), body.f, body.faces('body'), body.fit(pack) = any proxy (hair, lashes, teeth)
  v2   = body.pose_fingers('r', curl=..., thumb=...)     # closes a hand (sword grip) in bind pose
  rig  = GameRig('rig-human.json', body)                 # the game's bones placed in this body (any rig-*.json with these bone names)
         rig.add_bone / add_bone_rest / add_chain(prefix, parent, points, stiff=, damp=, leg=, face=, follow=) / socket(name, bone, pos)
  w    = rig.body_weights(body)                          # base mesh weights mapped onto the game's bones, incl. foreTwist / upTwist
  w2   = rig.transfer(points, body.v, faces, w)          # weights of own geometry from a skinned surface
         rig.one(n, bone), rig.mix(n, hips=.., spine=..) # the same by hand; rig.split_twist(w, v) after hand-made arm weights
Geometry -> Part (always bind pose; to_bind / to_rest convert points)
  Part.from_faces('head', 'skin', v, f, fuv, uv, w)      # splits vertices at UV seams; .morphs = {name: offsets}
  grid_part(name, material, P, wrap=, w=)                # rows x columns of points: belts, straps, plates, blades, tubes
  shell(P, N, thick)  Surface(v, f).out(o, d)            # raised plates, and laying them onto the garment
  cloth_sim(v, f, colliders, pins=, grow=)  subdivide()  folds()  smooth_mesh()  cached(name, key, fn)
  grow_hair(...) -> cards_part(...), strand_card(...)    # hair cards along a flow field, painted strands
  eyeball(body, side), eye_uv(), paint_eye()             # own eyes; joints eyeL / eyeR come from GameRig
  hair_lanes(lanes) -> maps, hair_paint(maps, tones), grow_locks(...), hair_cards(...)      # better hair, see "real strands" at the end
  decimate_part(part, ratio, protect)                    # fewer triangles, keeps UVs, islands, weights, morphs
Textures (numpy, one atlas per material)
  unwrap_pieces(v, f, labels, down) -> metric UVs; pack_parts(parts, density={name: factor}) -> atlas; part.texels = scale
  rasterize(uv, tris, size, attrs) -> map, mask          # per-texel position / normal / anything, base of all painting
  Textile('brown_leather', tile=.3).at(u, v, colour)     # scanned CC0 fabric in metres, recoloured
  bake(parts, high=(v, f), size=, occluders=)            # tangent normal map + AO (Cycles); height_to_normal, blend_normals, scratches
  push_pull(img, mask)                                   # always last: bleeds the islands, otherwise mip levels show seams
Output
  write_glb(path, rig, parts, materials, extras={...})   # own exporter; rig.chains and rig.sockets are written automatically
  render(items, path, view)                              # quick Cycles picture of loose meshes
  browser_shots(glb, [view_shot('front'), view_shot('run', 'q', pose=.., hips=.., morph=..)], 'sheet.jpg')    # the same GLB in three.js

Watch out
  * faces must look outwards: closed parts are inside out when their signed volume is negative (see add() in build_kael.py).
  * UV islands need .piece before pack_parts; without it all islands of a part move together.
  * Cloth, bakes and packs are cached by input; change the key letter when only the algorithm changes.
  * Paths: PILOT_SCRATCH, PILOT_WORK (cache), MH_DATA, MPFB_DATA, MH_PACKS, POLYHAVEN override the defaults below.
"""
import base64, functools, glob, gzip, json, math, os, struct, subprocess, sys, tempfile, time
import numpy as np
from PIL import Image, ImageFilter

# ---- places -------------------------------------------------------------------------------------------------------
TOOLS = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(TOOLS, '..', '..'))
SCRATCH = os.environ.get('PILOT_SCRATCH', os.path.join(tempfile.gettempdir(), 'glutpfad-pilot'))        # downloads, caches, test pictures
WORK = os.environ.get('PILOT_WORK', os.path.join(SCRATCH, 'work'))
MH = os.environ.get('MH_DATA', 'quellen/makehuman/data')
MPFB = os.environ.get('MPFB_DATA', 'quellen/mpfb2/data')
PACKS = os.environ.get('MH_PACKS', os.path.join(SCRATCH, 'dl/ara3d-data/package/assets'))
POLYHAVEN = os.environ.get('POLYHAVEN', 'quellen/polyhaven')


def log(*a):
    print('[charlib]', *a, flush=True)


# ---- small maths --------------------------------------------------------------------------------------------------
def V(*a):
    return np.array(a, dtype=float)


def norm(a, axis=-1):
    a = np.asarray(a, float)
    return a / np.maximum(np.linalg.norm(a, axis=axis, keepdims=True), 1e-12)


def lerp(a, b, t):
    return a + (b - a) * t


def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rot_axis(axis, ang):
    x, y, z = norm(axis)
    c, s = math.cos(ang), math.sin(ang)
    C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
                     [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def rot_between(a, b):
    """Shortest rotation that turns direction a into b."""
    a, b = norm(a), norm(b)
    v, c = np.cross(a, b), float(np.dot(a, b))
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3) if c > 0 else rot_axis(np.cross(a, [1, 0.1, 0]), math.pi)
    return rot_axis(v, math.atan2(np.linalg.norm(v), c))


def frame(main, side):
    """Orthonormal frame as columns: main, side (made perpendicular), main x side."""
    m = norm(main)
    s = norm(np.asarray(side, float) - m * np.dot(side, m))
    return np.stack([m, s, np.cross(m, s)], axis=1)


def quat_mat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def euler_yxz(x, y=0, z=0):
    """Same convention as the game's bones (rotation.order 'YXZ')."""
    return rot_axis([0, 1, 0], y) @ rot_axis([1, 0, 0], x) @ rot_axis([0, 0, 1], z)


def mat_quat(m):
    t = np.trace(m)
    if t > 0:
        s = math.sqrt(t + 1) * 2
        return [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
    i = int(np.argmax(np.diag(m)))
    j, k = (i + 1) % 3, (i + 2) % 3
    s = math.sqrt(max(1e-12, 1 + m[i, i] - m[j, j] - m[k, k])) * 2
    q = [0, 0, 0, (m[k, j] - m[j, k]) / s]
    q[i], q[j], q[k] = s / 4, (m[j, i] + m[i, j]) / s, (m[k, i] + m[i, k]) / s
    return q


def value_noise(p, seed=0):
    """Smooth 3D value noise in 0..1 for an (n,3) array."""
    p = np.asarray(p, float)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * (3 - 2 * f)

    def h(x, y, z):
        n = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1274126177) & 0xffffffff
        n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
        return ((n ^ (n >> 16)) & 0xffff) / 65535.0
    x, y, z = i[..., 0], i[..., 1], i[..., 2]
    fx, fy, fz = f[..., 0], f[..., 1], f[..., 2]
    a = lerp(lerp(h(x, y, z), h(x + 1, y, z), fx), lerp(h(x, y + 1, z), h(x + 1, y + 1, z), fx), fy)
    b = lerp(lerp(h(x, y, z + 1), h(x + 1, y, z + 1), fx), lerp(h(x, y + 1, z + 1), h(x + 1, y + 1, z + 1), fx), fy)
    return lerp(a, b, fz)


def fbm(p, octaves=4, seed=0, gain=0.5):
    p = np.asarray(p, float)
    out, amp, tot = 0, 1, 0
    for o in range(octaves):
        out = out + amp * value_noise(p * (2 ** o) + o * 17.3, seed + o)
        tot += amp
        amp *= gain
    return out / tot


# ---- MakeHuman data -----------------------------------------------------------------------------------------------
class BaseMesh:
    """The base mesh with all helper geometry: v (decimetres), uv, quads, face groups."""
    def __init__(self):
        v, uv, f, fu, g, groups, cur = [], [], [], [], [], [], None
        for line in open(os.path.join(MH, '3dobjs/base.obj')):
            t = line.split()
            if not t:
                continue
            if t[0] == 'v':
                v.append([float(x) for x in t[1:4]])
            elif t[0] == 'vt':
                uv.append([float(x) for x in t[1:3]])
            elif t[0] == 'g':
                groups.append(t[1])
                cur = len(groups) - 1
            elif t[0] == 'f':
                c = [x.split('/') for x in t[1:5]]
                if len(c) == 3:
                    c.append(c[2])
                f.append([int(x[0]) - 1 for x in c])
                fu.append([int(x[1]) - 1 if len(x) > 1 and x[1] else 0 for x in c])
                g.append(cur)
        self.v, self.uv, self.f, self.fuv = np.array(v), np.array(uv) * [1, -1] + [0, 1], np.array(f), np.array(fu)
        self.group, self.groups = np.array(g), groups
        self.meta = json.load(open(os.path.join(MPFB, 'mesh_metadata/basemesh_vertex_groups.json')))
        self.rig = json.load(open(os.path.join(MPFB, 'rigs/standard/rig.default.json')))
        w = json.load(open(os.path.join(MPFB, 'rigs/standard/weights.default.json')))['weights']
        self.bone_names = list(self.rig)
        self.w = np.zeros((len(self.v), len(self.bone_names)), np.float32)
        for name, pairs in w.items():
            if name in self.rig and pairs:
                a = np.array(pairs)
                self.w[a[:, 0].astype(int), self.bone_names.index(name)] = a[:, 1]
        self.w /= np.maximum(self.w.sum(1, keepdims=True), 1e-9)

    def verts_of(self, name):
        """Vertex indices of a metadata group ('joint-l-knee', 'helper-tights', 'body', ...)."""
        return np.concatenate([np.arange(a, b + 1) for a, b in self.meta[name]])

    def faces_of(self, name):
        return np.nonzero(self.group == self.groups.index(name))[0]


@functools.lru_cache(1)
def base():
    return BaseMesh()


@functools.lru_cache(None)
def target(name):
    """Sparse morph target -> (indices, offsets in dm). name = path below data/targets without extension."""
    p = os.path.join(MH, 'targets', name + '.target')
    if not os.path.exists(p):
        raise FileNotFoundError(p)
    a = np.array([[float(x) for x in l.split()] for l in open(p) if l.strip() and l[0] not in '#"' and len(l.split()) == 4])
    return (a[:, 0].astype(int), a[:, 1:4]) if len(a) else (np.zeros(0, int), np.zeros((0, 3)))


def macro(sex='male', race='caucasian', old=0.0, muscle=0.5, weight=0.5, height=0.5, proportions=0.5):
    """MakeHuman's macro sliders as a target dictionary (muscle/weight/height/proportions 0..1, 0.5 = average; old 0..1)."""
    out = {}

    def tri(x):
        return {'min': max(0, 1 - 2 * x), 'average': 1 - abs(2 * x - 1), 'max': max(0, 2 * x - 1)}
    for age, wa in (('young', 1 - old), ('old', old)):
        if wa <= 0:
            continue
        out[f'macrodetails/{race}-{sex}-{age}'] = wa
        for m, wm in tri(muscle).items():
            for w, ww in tri(weight).items():
                k = wa * wm * ww
                if k <= 0:
                    continue
                stem = f'{sex}-{age}-{m}muscle-{w}weight'
                out[f'macrodetails/universal-{stem}'] = k
                for folder, val, lo, hi in (('height', height, 'minheight', 'maxheight'), ('proportions', proportions, 'uncommonproportions', 'idealproportions')):
                    d = 2 * val - 1
                    if d:
                        out[f'macrodetails/{folder}/{stem}-{hi if d > 0 else lo}'] = k * abs(d)
    return out


def both(name, weight, right=None):
    """Symmetric pair of an l-/r- target ('eyes/@-eye-bag-incr'); right = other value on the right side."""
    return {name.replace('@', 'l'): weight, name.replace('@', 'r'): weight if right is None else right}


def morph(targets):
    v = base().v.copy()
    for name, k in targets.items():
        if k:
            i, d = target(name)
            v[i] += d * k
    return v


def read_pack(name):
    b = gzip.decompress(open(os.path.join(PACKS, name), 'rb').read())
    assert b[:4] == b'MHP1'
    n = struct.unpack('<I', b[4:8])[0]
    h = json.loads(b[8:8 + n])
    out = {'meta': h['meta']}
    for a in h['arrays']:
        t = getattr(np, a['type'].replace('Array', '').lower())
        out[a['name']] = np.frombuffer(b, t, a['length'], 8 + n + a['offset'])
    return out


class Mesh:
    """Loose polygon mesh: v (n,3), f (quads or triangles, triangles repeat the last index), uv, fuv."""
    def __init__(self, v, f, uv=None, fuv=None, w=None):
        self.v, self.f, self.uv, self.fuv, self.w = np.asarray(v, float), np.asarray(f, int), uv, fuv, w


class Body:
    """A morphed MakeHuman body in metres, feet on the ground, hips centred on z = 0."""
    def __init__(self, targets, height=1.8, scale=None, warp=None, lift=0.0):
        b = base()
        v = morph(targets)
        body = b.verts_of('body')
        lo, hi = v[body, 1].min(), v[body, 1].max()
        self.scale = scale or height / (hi - lo)
        hip = (v[b.verts_of('joint-l-upper-leg')].mean(0) + v[b.verts_of('joint-r-upper-leg')].mean(0)) / 2
        self.origin = np.array([0, lo, hip[2]])
        self.v = (v - self.origin) * self.scale + V(0, lift, 0)       # lift = thickness of the soles
        if warp:                       # free-form tweak of the whole mesh incl. helpers and joints: f(v) -> v
            self.v = warp(self.v)
        self.targets = targets
        self.b, self.uv, self.f, self.fuv, self.w = b, b.uv, b.f, b.fuv, b.w

    def joint(self, name):
        return self.v[self.b.verts_of('joint-' + name)].mean(0)

    def bone(self, name):
        """Head and tail of a MakeHuman bone on this body."""
        out = []
        for end in ('head', 'tail'):
            e = self.b.rig[name][end]
            if e['strategy'] == 'CUBE':
                out.append(self.joint(e['cube_name'].replace('joint-', '')))
            elif e['strategy'] == 'MEAN':
                out.append(self.v[e['vertex_indices']].mean(0))
            else:
                out.append(self.v[e['vertex_index']])
        return out

    def morph_delta(self, targets):
        """Offsets (all vertices) of extra targets, e.g. expression units for morph targets."""
        d = np.zeros_like(self.v)
        for name, k in targets.items():
            i, o = target(name)
            d[i] += o * k * self.scale
        return d

    def faces(self, group='body', where=None):
        """Face indices of a group, optionally filtered with where(face centres) -> bool."""
        i = self.b.faces_of(group)
        return i if where is None else i[where(self.v[self.f[i]].mean(1))]

    def fit(self, pack, v=None):
        """Fit a proxy of the data package ('hair_short02', 'eyebrows_eyebrow010', ...) to this body -> Mesh."""
        p = read_pack(f'proxies/{pack}.pack')
        v = self.v if v is None else v
        refs, wt, off = p['refs'].reshape(-1, 3).astype(int), p['weights'].reshape(-1, 3), p['offsets'].reshape(-1, 3)
        sc = np.array([abs(v[a, i] - v[c, i]) / d for i, (a, c, d) in enumerate(p['meta']['scale'])])
        out = (v[refs] * wt[..., None]).sum(1) + off * sc
        n = p['faceSizes'].astype(int)
        st = np.concatenate([[0], np.cumsum(n)[:-1]])
        pick = np.stack([st, st + 1, st + 2, st + np.where(n > 3, 3, 2)], 1)
        m = Mesh(out, p['faceVerts'].astype(int)[pick], p['uvs'].reshape(-1, 2) * [1, -1.0] + [0, 1], p['faceUVs'].astype(int)[pick])
        m.refs, m.ref_w, m.delete, m.meta = refs, wt, p['deleteVerts'].astype(int), p['meta']
        m.w = (self.w[refs] * wt[..., None]).sum(1)
        return m

    def pose_fingers(self, side, curl, spread=0.0, thumb=(0.4, 0.5, 0.5), thumb_in=0.3, v=None):
        """Bend the fingers of one hand ('l'/'r') of the bind mesh. curl = 3 angles (or 4 x 3: index..little finger)."""
        S = side.upper()
        v = self.v.copy() if v is None else v.copy()
        curl = np.broadcast_to(np.asarray(curl, float), (4, 3))
        wrist = self.bone(f'wrist.{S}')[0]
        k2, k5 = self.bone(f'finger2-1.{S}')[0], self.bone(f'finger5-1.{S}')[0]
        along = norm((k2 + k5) / 2 - wrist)
        across = norm(np.cross(np.cross(along, k2 - k5), along))        # little finger -> index
        palm = self.palm_normal(side)
        M = {}
        for fi in range(5):
            parent = np.eye(4)
            for seg in range(3):
                name = f'finger{fi + 1}-{seg + 1}.{S}'
                h, t = self.bone(name)
                if fi == 0:
                    ax, a = norm(np.cross(t - h, palm + along * 0.2 - across * 0.9)), thumb[seg]
                else:
                    ax, a = norm(np.cross(t - h, palm)), curl[fi - 1][seg]
                R = rot_axis(ax, a)
                if seg == 0:
                    R = rot_axis(palm, (0 if fi == 0 else (2.5 - fi) * spread) * (1 if side == 'l' else -1)) @ R
                    if fi == 0:
                        R = rot_axis(along, thumb_in * (-1 if side == 'l' else 1)) @ R
                L = np.eye(4)
                L[:3, :3], L[:3, 3] = R, h - R @ h
                parent = parent @ L
                M[name] = parent
        idx = [self.b.bone_names.index(n) for n in M]
        W = self.w[:, idx]
        rest = 1 - W.sum(1)
        hv = np.concatenate([v, np.ones((len(v), 1))], 1)
        out = v * rest[:, None]
        for j, n in enumerate(M):
            out += (hv @ M[n].T)[:, :3] * W[:, j:j + 1]
        touched = W.sum(1) > 0
        touched[self.b.verts_of('body').max() + 1:] = False          # helpers (tights) keep their wrist
        v[touched] = out[touched]
        self.finger_mats = getattr(self, 'finger_mats', {})
        self.finger_mats.update(M)
        return v

    def palm_normal(self, side):
        """Unit vector out of the palm in the bind pose."""
        S = side.upper()
        wrist = self.bone(f'wrist.{S}')[0]
        k2, k5 = self.bone(f'finger2-1.{S}')[0], self.bone(f'finger5-1.{S}')[0]
        n = norm(np.cross(k2 - wrist, k5 - wrist))
        thumb = self.bone(f'finger1-3.{S}')[1]
        return n if np.dot(n, thumb - (k2 + k5) / 2) > 0 else -n


# ---- the game's skeleton on this body -------------------------------------------------------------------------------
class GameRig:
    def __init__(self, rig_json, body, extras=True):
        path = rig_json if os.path.isabs(rig_json) else os.path.join(TOOLS, rig_json)
        self.src = json.load(open(path))
        self.body = body
        self.names, self.parent, self.J, self.R, self.P = [], {}, {}, {}, {}
        self.chains, self.sockets = [], []
        src = {b['name']: np.array(b['pos'], float) for b in self.src['bones']}
        par = {b['name']: b['parent'] for b in self.src['bones']}
        j = body.joint
        L = {'upperArm': j('l-shoulder'), 'foreArm': j('l-elbow'), 'hand': j('l-hand'), 'thigh': j('l-upper-leg'), 'shin': j('l-knee'),
             'foot': j('l-ankle'), 'shoulder': j('l-clavicle')}
        Rr = {k: j({'upperArm': 'r-shoulder', 'foreArm': 'r-elbow', 'hand': 'r-hand', 'thigh': 'r-upper-leg', 'shin': 'r-knee', 'foot': 'r-ankle',
                    'shoulder': 'r-clavicle'}[k]) for k in L}
        J = {}
        for k in L:
            J[k + 'L'], J[k + 'R'] = L[k], Rr[k]
        J['neck'], J['head'] = j('neck'), j('head')
        thigh_y, neck_y = (J['thighL'][1] + J['thighR'][1]) / 2, J['neck'][1]
        spine = np.array(sorted([list(body.joint(f'spine-{i}')) for i in (1, 2, 3, 4)] + [list(body.joint('pelvis')), list(J['neck'])], key=lambda p: p[1]))

        def on_spine(y):
            return V(0, y, np.interp(y, spine[:, 1], spine[:, 2]))
        for n in ('hips', 'spine', 'chest'):
            k = (src[n][1] - src['thighL'][1]) / (src['neck'][1] - src['thighL'][1])
            J[n] = on_spine(lerp(thigh_y, neck_y, k))
        J['hips'] = V(0, J['hips'][1], (J['thighL'][2] + J['thighR'][2]) / 2)
        J['spine'][2] = lerp(J['hips'][2], J['spine'][2], 0.6)
        J['root'] = V(0, 0, 0)
        # bind -> rest rotation of every limb segment
        R = {n: np.eye(3) for n in J}
        for s, side in (('L', 'l'), ('R', 'r')):
            sg = 1 if s == 'L' else -1
            du, df = J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]
            k3 = (body.bone(f'finger3-1.{s}')[0] + body.bone(f'finger4-1.{s}')[0]) / 2
            dh = k3 - J['hand' + s]
            hinge = np.cross(du, df)
            self.elbow_bend = math.degrees(math.asin(np.linalg.norm(np.cross(norm(du), norm(df)))))
            if np.linalg.norm(np.cross(norm(du), norm(df))) < 0.03:
                hinge = np.cross(du, [0, 0, 1])
            down, inward = V(0, -1, 0), V(-sg, 0, 0)
            R['upperArm' + s] = frame(down, V(-1, 0, 0)) @ frame(du, hinge).T
            R['foreArm' + s] = frame(down, V(-1, 0, 0)) @ frame(df, hinge).T
            R['hand' + s] = frame(down, inward) @ frame(dh, body.palm_normal(side)).T
            dt, ds = J['shin' + s] - J['thigh' + s], J['foot' + s] - J['shin' + s]
            toe = body.joint(f'{side}-toe-2-1') - J['foot' + s]
            fwd = norm(V(toe[0], 0, toe[2]))
            mid = norm(fwd + V(0, 0, 1))
            R['thigh' + s] = frame(down, V(0, 0, 1)) @ frame(dt, mid).T
            R['shin' + s] = frame(down, V(0, 0, 1)) @ frame(ds, mid).T
            R['foot' + s] = frame(V(0, 1, 0), V(0, 0, 1)) @ frame(V(0, 1, 0), fwd).T
        for n in ('lanternPivot', 'cape1', 'cape2', 'cape3'):
            if n in src:
                pj, ps = (J['hips'], src['hips']) if n == 'lanternPivot' else (J['chest'], src['chest'])
                J[n] = pj + (src[n] - ps) * (body_height(body) / self.src['height'])
                R[n] = np.eye(3)
        for b in self.src['bones']:
            if b['name'] in J:
                self._add(b['name'], par[b['name']], J[b['name']], R[b['name']])
        self.drop = 0.0
        self._place()
        self.drop = self.J['footL'][1] - self.P['footL'][1]         # straightened legs: soles stay on the ground
        self._place()
        if extras:
            for s in 'LR':
                a, c = self.J['upperArm' + s], self.J['foreArm' + s]
                swing = rot_between(c - a, V(0, -1, 0))
                self.add_bone('upTwist' + s, 'upperArm' + s, lerp(a, c, 0.02), half_rot(swing, self.R['upperArm' + s]))
                a, c = self.J['foreArm' + s], self.J['hand' + s]
                Rf = self.R['foreArm' + s]
                # half of the pure twist between forearm and hand
                side_h = self.R['hand' + s].T @ V(1, 0, 0)
                ang = signed_angle(Rf @ side_h, V(1, 0, 0), V(0, -1, 0))
                self.add_bone('foreTwist' + s, 'foreArm' + s, lerp(a, c, 0.5), rot_axis(V(0, -1, 0), ang * 0.5) @ Rf)
                self.twist = getattr(self, 'twist', {})
                self.twist[s] = math.degrees(ang)
                self.add_bone('eye' + s, 'head', body.joint(f'{s.lower()}-eye'))

    def _add(self, name, parent, J, R):
        self.names.append(name)
        self.parent[name], self.J[name], self.R[name] = parent, np.asarray(J, float), np.asarray(R, float)

    def _place(self):
        for n in self.names:
            p = self.parent[n]
            if p is None or p == 'root' and n != 'hips':
                self.P[n] = self.J[n].copy()
            elif n == 'hips':
                self.P[n] = self.J[n] + V(0, self.drop, 0)
            else:
                self.P[n] = self.P[p] + self.R[p] @ (self.J[n] - self.J[p])

    def add_bone(self, name, parent, J, R=None):
        """Extra joint at bind position J. R defaults to the parent's bind->rest rotation (moves rigidly with it at rest)."""
        self._add(name, parent, J, self.R[parent] if R is None else R)
        self._place()
        return name

    def add_bone_rest(self, name, parent, P):
        """Extra joint given by its place in the REST pose."""
        return self.add_bone(name, parent, self.J[parent] + self.R[parent].T @ (np.asarray(P, float) - self.P[parent]))

    def add_chain(self, prefix, parent, points, **spring):
        """Spring chain (cloak, coat panel): bones prefix1.. at the bind points; spring = keys of the game's DEFAULT_CHAIN."""
        names = []
        for i, p in enumerate(points):
            names.append(self.add_bone(f'{prefix}{i + 1}', parent if i == 0 else names[-1], p))
        self.chains.append({'bones': names, **spring})
        return names

    def socket(self, name, bone, rest_pos, rot=None):
        self.sockets.append({'name': 'sock_' + name, 'bone': bone, 'pos': np.asarray(rest_pos, float), 'rot': rot or [0, 0, 0]})

    def rig_socket_rot(self, name):
        return next((s.get('rot') for s in self.src['sockets'] if s['name'] == name), None) or [0, 0, 0]

    def to_rest(self, bone, p):
        """Bind-pose point(s) attached to a bone -> rest pose."""
        return (np.asarray(p, float) - self.J[bone]) @ self.R[bone].T + self.P[bone]

    def to_bind(self, bone, p):
        return (np.asarray(p, float) - self.P[bone]) @ self.R[bone] + self.J[bone]

    def one(self, n, bone):
        w = np.zeros((n, len(self.names)), np.float32)
        w[:, self.names.index(bone)] = 1
        return w

    def mix(self, n, **bones):
        """Weights from arrays per bone, normalised: rig.mix(len(v), hips=a, thighL=b)."""
        w = np.zeros((n, len(self.names)), np.float32)
        for k, x in bones.items():
            w[:, self.names.index(k)] = x
        return w / np.maximum(w.sum(1, keepdims=True), 1e-9)

    def body_weights(self, body, torso_soft=0.075, w=None, v=None):
        """MakeHuman's 163-bone weights merged onto the game's bones. Torso weights are re-split by height (soft joints)."""
        w = body.w if w is None else w
        v = body.v if v is None else v
        out = np.zeros((len(w), len(self.names)), np.float32)
        ix = {n: i for i, n in enumerate(self.names)}
        torso = np.zeros(len(w))
        for i, n in enumerate(body.b.bone_names):
            c = w[:, i]
            if not c.any():
                continue
            s = n[-1] if n[-2:] in ('.L', '.R') else ''
            stem = n[:-2] if s else n
            if stem in ('root', 'pelvis', 'breast') or stem.startswith('spine'):
                torso += c
            elif stem in ('clavicle', 'shoulder01'):
                out[:, ix['shoulder' + s]] += c
            elif stem.startswith('upperarm'):
                out[:, ix['upperArm' + s]] += c
            elif stem.startswith('lowerarm'):
                out[:, ix['foreArm' + s]] += c
            elif stem.startswith(('wrist', 'metacarpal', 'finger')):
                out[:, ix['hand' + s]] += c
            elif stem.startswith('upperleg'):
                out[:, ix['thigh' + s]] += c
            elif stem.startswith('lowerleg'):
                out[:, ix['shin' + s]] += c
            elif stem.startswith(('foot', 'toe')):
                out[:, ix['foot' + s]] += c
            elif stem.startswith('neck'):
                out[:, ix['neck']] += c
            elif stem == 'eye' and 'eyeL' in ix:
                out[:, ix['eye' + s]] += c
            else:
                out[:, ix['head']] += c
        y, k = v[:, 1], torso_soft * body_height(body) / 1.8
        a, b = smoothstep(-k, k, y - self.J['spine'][1]), smoothstep(-k, k, y - self.J['chest'][1])
        out[:, ix['hips']] += torso * (1 - a)
        out[:, ix['spine']] += torso * (a - np.minimum(a, b))
        out[:, ix['chest']] += torso * b
        self.split_twist(out, v)
        return out / np.maximum(out.sum(1, keepdims=True), 1e-9)

    def split_twist(self, w, v):
        """Move part of the arm weights onto the twist joints (upTwist near the shoulder, foreTwist towards the wrist)."""
        ix = {n: i for i, n in enumerate(self.names)}
        for s in 'LR':
            if 'upTwist' + s not in ix:
                continue
            for bone, child, tw, up in (('upperArm', 'foreArm', 'upTwist', True), ('foreArm', 'hand', 'foreTwist', False)):
                a, c = self.J[bone + s], self.J[child + s]
                t = np.clip(((v - a) @ (c - a)) / np.dot(c - a, c - a), 0, 1)
                k = 1 - smoothstep(0.05, 0.75, t) if up else smoothstep(0.25, 0.9, t)
                m = w[:, ix[bone + s]] * k
                w[:, ix[bone + s]] -= m
                w[:, ix[tw + s]] += m

    def transfer(self, pts, body_v, body_f, body_w, k=4):
        """Weights for free geometry: inverse-distance mix over the nearest points of a weighted surface."""
        return transfer_weights(pts, body_v, body_f, body_w, k)

    # -- posing
    def world(self, pose=None, hips=None):
        """Rest-pose world matrices after applying local rotations {bone: 3x3 | quaternion}."""
        pose = dict(pose or {})
        M = {}
        for n in self.names:
            p = self.parent[n]
            L = np.eye(4)
            L[:3, 3] = self.P[n] - (self.P[p] if p else 0)
            if n == 'hips' and hips is not None:
                L[:3, 3] = self.P[n] + np.asarray(hips) - np.array(next(b['pos'] for b in self.src['bones'] if b['name'] == 'hips'))
            q = pose.get(n)
            if q is None and n.startswith('foreTwist'):
                r = pose.get('hand' + n[-1])
                q = None if r is None else twist_part(r if np.ndim(r) == 2 else quat_mat(r), 0.5)
            if q is None and n.startswith('upTwist'):
                r = pose.get('upperArm' + n[-1])
                q = None if r is None else twist_part(r if np.ndim(r) == 2 else quat_mat(r), -0.5)
            if q is not None:
                L[:3, :3] = q if np.ndim(q) == 2 else quat_mat(q)
            M[n] = L if p is None else M[p] @ L
        return M

    def ibm(self, n):
        m = np.eye(4)
        m[:3, :3], m[:3, 3] = self.R[n], -self.R[n] @ self.J[n]
        return m

    def skin(self, v, w, pose=None, hips=None, normals=None):
        M = self.world(pose, hips)
        S = np.stack([M[n] @ self.ibm(n) for n in self.names])
        hv = np.concatenate([v, np.ones((len(v), 1))], 1)
        out = np.einsum('vb,bij,vj->vi', w[:, :len(self.names)], S[:, :3], hv, optimize=True)
        if normals is None:
            return out
        return out, norm(np.einsum('vb,bij,vj->vi', w, S[:, :3, :3], normals, optimize=True))


def body_height(body):
    v = body.v[body.b.verts_of('body')]
    return v[:, 1].max() - v[:, 1].min()


def signed_angle(a, b, axis):
    a = norm(a - axis * np.dot(a, axis))
    b = norm(b - axis * np.dot(b, axis))
    return math.atan2(np.dot(np.cross(a, b), axis), np.dot(a, b))


def half_rot(A, B):
    """Halfway between two rotations."""
    D = B @ A.T
    ang = math.acos(np.clip((np.trace(D) - 1) / 2, -1, 1))
    if ang < 1e-6:
        return B
    return rot_axis(V(D[2, 1] - D[1, 2], D[0, 2] - D[2, 0], D[1, 0] - D[0, 1]), ang / 2) @ A


def twist_part(m, k):
    """k times the twist of a rotation about the limb axis (Y)."""
    q = mat_quat(m)
    a = 2 * math.atan2(q[1], q[3])
    a = (a + math.pi) % (2 * math.pi) - math.pi
    return rot_axis(V(0, 1, 0), a * k)


def tri_faces(f):
    """Quads (a,b,c,d) -> triangles; degenerate quads give one triangle."""
    f = np.asarray(f, int)
    if f.shape[1] == 3:
        return f
    t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]], 0)
    return t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]


def vertex_normals(v, f):
    t = tri_faces(f)
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    out = np.zeros_like(v)
    for i in range(3):
        np.add.at(out, t[:, i], n)
    return norm(out)


def compact(v, f, *attrs):
    """Drop unused vertices -> v, f, index of the kept ones."""
    used, inv = np.unique(f, return_inverse=True)
    return v[used], inv.reshape(np.shape(f)), used


def boundary(f, n):
    """Mask of the vertices on open borders."""
    f = np.asarray(f)
    e = np.concatenate([np.stack([f[:, i], f[:, (i + 1) % f.shape[1]]], 1) for i in range(f.shape[1])])
    u, k = np.unique(np.sort(e[e[:, 0] != e[:, 1]], 1), axis=0, return_counts=True)
    m = np.zeros(n, bool)
    m[u[k == 1].ravel()] = True
    return m


def smooth_mesh(v, f, it=1, k=0.5, fixed=None):
    """Laplacian smoothing over the edges of f."""
    f = np.asarray(f)
    e = np.concatenate([np.stack([f[:, i], f[:, (i + 1) % f.shape[1]]], 1) for i in range(f.shape[1])])
    e = np.unique(np.sort(e[e[:, 0] != e[:, 1]], 1), axis=0)
    deg = np.bincount(e.ravel(), minlength=len(v)).astype(float)
    v = v.copy()
    for _ in range(it):
        s = np.zeros_like(v)
        np.add.at(s, e[:, 0], v[e[:, 1]])
        np.add.at(s, e[:, 1], v[e[:, 0]])
        d = (s / np.maximum(deg, 1).reshape((-1,) + (1,) * (v.ndim - 1)) - v) * k
        if fixed is not None:
            d[fixed] = 0
        v += d
    return v


def nearest(pts, tree_pts, k=1):
    """Indices and distances of the k nearest points (uses Blender's KD tree)."""
    from mathutils import kdtree
    t = kdtree.KDTree(len(tree_pts))
    for i, p in enumerate(tree_pts):
        t.insert(p, i)
    t.balance()
    idx, dist = np.zeros((len(pts), k), int), np.zeros((len(pts), k))
    for i, p in enumerate(pts):
        r = t.find_n(p, k)
        for j in range(k):
            idx[i, j], dist[i, j] = (r[j][1], r[j][2]) if j < len(r) else (r[-1][1], r[-1][2])
    return idx, dist


def transfer_weights(pts, v, f, w, k=4):
    """Weights at the closest surface point (barycentric)."""
    bvh = bvh_of(v, f)
    t = tri_faces(f)
    out = np.zeros((len(pts), w.shape[1]), np.float32)
    for i, p in enumerate(pts):
        loc, _, fi, _ = bvh.find_nearest(p)
        a, b, c = v[t[fi]]
        bc = barycentric(np.array(loc), a, b, c)
        out[i] = bc @ w[t[fi]]
    return out / np.maximum(out.sum(1, keepdims=True), 1e-9)


def barycentric(p, a, b, c):
    v0, v1, v2 = b - a, c - a, p - a
    d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
    den = d00 * d11 - d01 * d01
    if abs(den) < 1e-18:
        return np.array([1.0, 0, 0])
    y, z = (d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den
    r = np.clip([1 - y - z, y, z], 0, 1)
    return r / r.sum()


def bvh_of(v, f):
    from mathutils.bvhtree import BVHTree
    return BVHTree.FromPolygons([tuple(p) for p in np.asarray(v, float)], [tuple(map(int, t)) for t in tri_faces(f)])


# ---- parts (what goes into the GLB) ---------------------------------------------------------------------------------
class Part:
    """Triangles with split vertices of one material. pos, nrm, uv, tris, w (dense), morphs {name: offsets}."""
    def __init__(self, name, material, pos, nrm, uv, tris, w, morphs=None, color=None):
        self.name, self.material = name, material
        self.pos, self.nrm, self.uv = np.asarray(pos, float), np.asarray(nrm, float), np.asarray(uv, float)
        self.tris, self.w, self.morphs, self.color = np.asarray(tris, int), np.asarray(w, np.float32), dict(morphs or {}), color

    @staticmethod
    def from_faces(name, material, v, f, fuv, uv, w, normals=None, morphs=None):
        """Quads/triangles with separate UV indices -> split vertices. normals per vertex (default smooth)."""
        t, tu = tri_faces(f), None
        f, fuv = np.asarray(f), np.asarray(fuv)
        if f.shape[1] == 4:
            tt, uu = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]), np.concatenate([fuv[:, [0, 1, 2]], fuv[:, [0, 2, 3]]])
            ok = (tt[:, 0] != tt[:, 1]) & (tt[:, 1] != tt[:, 2]) & (tt[:, 0] != tt[:, 2])
            t, tu = tt[ok], uu[ok]
        else:
            tu = fuv
        n = vertex_normals(v, f) if normals is None else normals
        key = t.ravel().astype(np.int64) * (len(uv) + 1) + tu.ravel()
        u, first, inv = np.unique(key, return_index=True, return_inverse=True)
        vi, ui = t.ravel()[first], tu.ravel()[first]
        p = Part(name, material, v[vi], n[vi], uv[ui], inv.reshape(-1, 3), w[vi], {k: d[vi] for k, d in (morphs or {}).items()})
        p.src = vi
        return p

    @staticmethod
    def join(name, material, parts):
        names = [k for p in parts for k in p.morphs]
        off = np.cumsum([0] + [len(p.pos) for p in parts])
        m = {k: np.concatenate([p.morphs.get(k, np.zeros_like(p.pos)) for p in parts]) for k in dict.fromkeys(names)}
        nb = max(p.w.shape[1] for p in parts)
        w = np.concatenate([np.pad(p.w, ((0, 0), (0, nb - p.w.shape[1]))) for p in parts])
        q = Part(name, material, np.concatenate([p.pos for p in parts]), np.concatenate([p.nrm for p in parts]), np.concatenate([p.uv for p in parts]),
                 np.concatenate([p.tris + o for p, o in zip(parts, off)]), w, m)
        if any(hasattr(p, 'hair') for p in parts):          # see hair_cards()
            q.hair = np.concatenate([getattr(p, 'hair', np.tile([.5, 1, .5, 0], (len(p.pos), 1))) for p in parts])
        return q

    def remap_uv(self, x, y, w, h):
        """Squeeze the 0..1 UVs into an atlas rectangle (origin top left, like glTF)."""
        self.uv = self.uv * [w, h] + [x, y]
        return self


# ---- images and texture space ---------------------------------------------------------------------------------------
def load_img(path, size=None, mode='RGB'):
    """Image file -> float array 0..1 (h, w, c)."""
    im = Image.open(path).convert(mode)
    if size and im.size != (size, size):
        im = im.resize((size, size), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    return a if a.ndim == 3 else a[..., None]


def to_img(a):
    a = np.clip(np.asarray(a) * 255 + 0.5, 0, 255).astype(np.uint8)
    return Image.fromarray(a[..., 0] if a.ndim == 3 and a.shape[2] == 1 else a)


def save_img(a, path, **kw):
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    to_img(a).save(path, **kw)


def sample(img, u, v):
    """Bilinear lookup with wrap-around; img (h, w, c), u/v in tiles (any shape)."""
    h, w = img.shape[:2]
    x, y = np.asarray(u) * w - 0.5, np.asarray(v) * h - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[..., None].astype(np.float32), (y - y0)[..., None].astype(np.float32)
    a, b = img[y0 % h, x0 % w], img[y0 % h, (x0 + 1) % w]
    c, d = img[(y0 + 1) % h, x0 % w], img[(y0 + 1) % h, (x0 + 1) % w]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def blur(a, r):
    """Gaussian blur by r pixels (separable, edge clamped); a (h, w) or (h, w, c)."""
    if r <= 0:
        return a
    n = max(1, int(math.ceil(r * 2.5)))
    k = np.exp(-0.5 * (np.arange(-n, n + 1) / r) ** 2)
    k = (k / k.sum()).astype(np.float32)
    for ax in (0, 1):
        pad = [(0, 0)] * a.ndim
        pad[ax] = (n, n)
        b = np.pad(a, pad, mode='edge')
        out = np.zeros_like(a, dtype=np.float32)
        L = a.shape[ax]
        for i, w in enumerate(k):
            out += w * (b[i:i + L] if ax == 0 else b[:, i:i + L])
        a = out
    return a


def luminance(a):
    return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11


def srgb_lin(a):
    a = np.asarray(a, float)
    return np.where(a <= 0.04045, a / 12.92, ((np.maximum(a, 0) + 0.055) / 1.055) ** 2.4)


def lin_srgb(a):
    a = np.maximum(np.asarray(a, float), 0)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def hexrgb(h):
    return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0


def recolor(tex, colour, keep=1.0):
    """Give a photographed fabric another mean colour (0xrrggbb or rgb) but keep its texture contrast."""
    c = hexrgb(colour) if isinstance(colour, int) else np.asarray(colour, float)
    l = luminance(tex)
    l = 1 + (l / max(l.mean(), 1e-3) - 1) * keep
    return np.clip(l[..., None] * c, 0, 1).astype(np.float32)


def cached(name, key, fn):
    """Keep slow results (cloth, bakes) as WORK/<name>.npz; key = anything that identifies the inputs."""
    import hashlib
    h = hashlib.sha1()
    for k in key if isinstance(key, (list, tuple)) else [key]:
        h.update(np.round(k, 5).tobytes() if isinstance(k, np.ndarray) and k.dtype.kind == 'f' else k.tobytes() if isinstance(k, np.ndarray) else repr(k).encode())
    p = os.path.join(WORK, name + '.npz')
    if os.path.exists(p):
        d = np.load(p)
        if str(d['key']) == h.hexdigest():
            return {k: d[k] for k in d.files if k != 'key'}
    out = fn()
    out = out if isinstance(out, dict) else {'v': out}
    os.makedirs(WORK, exist_ok=True)
    np.savez(p, key=h.hexdigest(), **out)
    return out


def push_pull(a, mask):
    """Fill texels outside mask from their surroundings (UV seam bleeding for every mip level)."""
    a, m = a.astype(np.float32), mask.astype(np.float32)
    stack, A, M = [], a * m[..., None], m
    while min(M.shape) > 1:
        stack.append((A, M))
        h, w = M.shape[0] // 2, M.shape[1] // 2
        A = A[:h * 2, :w * 2].reshape(h, 2, w, 2, -1).sum((1, 3))
        M = M[:h * 2, :w * 2].reshape(h, 2, w, 2).sum((1, 3))
        k = np.maximum(M, 1)
        A, M = A / k[..., None], np.minimum(M, 1)
    fill = A / np.maximum(M, 1e-6)[..., None]
    for A, M in reversed(stack):
        up = np.asarray(fill).repeat(2, 0).repeat(2, 1)
        up = np.pad(up, ((0, M.shape[0] - up.shape[0]), (0, M.shape[1] - up.shape[1]), (0, 0)), 'edge')
        fill = A + up * (1 - M)[..., None]
    return np.where(mask[..., None], a, fill)


def rasterize(uv, tris, size, attrs, grow=0.75):
    """Interpolate vertex attributes over the UV layout. attrs (n, c) -> (map (h, w, c), mask). size = int or (w, h)."""
    W, H = (size, size) if np.isscalar(size) else size
    attrs = np.asarray(attrs, np.float32)
    out, mask = np.zeros((H, W, attrs.shape[1]), np.float32), np.zeros((H, W), bool)
    best = np.full((H, W), -1e9, np.float32)
    P = np.asarray(uv, float) * [W, H]
    for t in tris:
        a, b, c = P[t]
        d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(d) < 1e-9:
            continue
        x0, x1 = max(0, int(min(a[0], b[0], c[0]) - 1)), min(W - 1, int(max(a[0], b[0], c[0]) + 1))
        y0, y1 = max(0, int(min(a[1], b[1], c[1]) - 1)), min(H - 1, int(max(a[1], b[1], c[1]) + 1))
        if x1 < x0 or y1 < y0:
            continue
        xs, ys = np.arange(x0, x1 + 1) + 0.5, (np.arange(y0, y1 + 1) + 0.5)[:, None]
        w1 = ((xs - a[0]) * (c[1] - a[1]) - (ys - a[1]) * (c[0] - a[0])) / d
        w2 = ((b[0] - a[0]) * (ys - a[1]) - (b[1] - a[1]) * (xs - a[0])) / d
        w0 = 1 - w1 - w2
        # signed distance to the nearest edge in texels; texels up to `grow` outside are filled too
        s = abs(d)
        m = np.minimum(np.minimum(w0 * s / max(np.hypot(*(c - b)), 1e-6), w1 * s / max(np.hypot(*(c - a)), 1e-6)), w2 * s / max(np.hypot(*(b - a)), 1e-6))
        sl = (slice(y0, y1 + 1), slice(x0, x1 + 1))
        ok = (m > -grow) & (m > np.minimum(best[sl], 1e-4))
        if not ok.any():
            continue
        val = w0[..., None] * attrs[t[0]] + w1[..., None] * attrs[t[1]] + w2[..., None] * attrs[t[2]]
        out[sl][ok] = val[ok]
        best[sl][ok] = m[ok]
        mask[sl] |= ok
    return out, mask


def height_to_normal(h, texel=1.0, strength=1.0):
    """Height map (metres) -> tangent normal map 0..1 (OpenGL, green up). texel = metres per texel (number or map)."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 / texel * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 / texel * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    return (n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5).astype(np.float32)


def blend_normals(a, b, k=1.0):
    """Add the detail normal map b onto a (whiteout blending)."""
    a, b = a * 2 - 1, b * 2 - 1
    n = np.stack([a[..., 0] + b[..., 0] * k, a[..., 1] + b[..., 1] * k, a[..., 2] * lerp(1, b[..., 2], min(k, 1))], -1)
    return (n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6) * 0.5 + 0.5).astype(np.float32)


class Textile:
    """A Poly Haven fabric (or any scanned surface): Textile('brown_leather', tile=0.3) samples in metres."""
    def __init__(self, name, tile=0.25, res='1k'):
        d = next(iter(glob.glob(f'{POLYHAVEN}/polyhaven-*/{name}/{res}')), None)
        if d is None:
            raise FileNotFoundError(name)
        fs = [p for p in glob.glob(d + '/**/*', recursive=True) if p.endswith(('.jpg', '.png'))]

        def pick(*keys):
            return next((p for k in keys for p in fs if k in os.path.basename(p)), None)
        self.tile, self.name = tile, name
        self.diff = load_img(pick('_diff', '_albedo', '_col'))
        self.nor = load_img(pick('_nor_gl', '_nor'))
        arm = pick('_arm')
        self.arm = load_img(arm) if arm else None

    def at(self, u, v, colour=None, keep=1.0):
        """Fabric at metric coordinates -> (diffuse, normal map, roughness)."""
        d = sample(self.diff if colour is None else recolor(self.diff, colour, keep), u / self.tile, v / self.tile)
        n = sample(self.nor, u / self.tile, v / self.tile)
        r = sample(self.arm, u / self.tile, v / self.tile)[..., 1] if self.arm is not None else np.full(np.shape(u), 0.8, np.float32)
        return d, n, r


# ---- Blender helpers --------------------------------------------------------------------------------------------------
def bl():
    import bpy
    return bpy


def bl_reset():
    b = bl()
    b.ops.wm.read_factory_settings(use_empty=True)
    b.context.scene.world = b.data.worlds.new('w')
    return b


def bl_mesh(name, v, f, uv=None, nrm=None, smooth=True, fuv=None):
    """Numpy mesh -> Blender object (same axes). uv per vertex, or uv + fuv per corner."""
    b = bl()
    f = np.asarray(f, int)
    faces = [tuple(int(i) for i in dict.fromkeys(q)) for q in f]
    me = b.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in np.asarray(v, float)], [], faces)
    if uv is not None:
        la = me.uv_layers.new(name='uv')
        li = np.concatenate([list(dict.fromkeys(q)) for q in (f if fuv is None else fuv)]) if fuv is None else \
            np.concatenate([[u for u, _ in dict((i, (uu, i)) for i, uu in reversed(list(zip(q, qu)))).values()][::-1] for q, qu in zip(f, fuv)])
        c = np.asarray(uv)[li.astype(int)] * [1, -1] + [0, 1]
        la.data.foreach_set('uv', c.ravel().astype(np.float32))
    if smooth:
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if nrm is not None:
        me.normals_split_custom_set_from_vertices([tuple(n) for n in nrm])
    ob = b.data.objects.new(name, me)
    b.context.scene.collection.objects.link(ob)
    return ob


def bl_eval(ob):
    """Evaluated vertices and faces (quads, triangles padded) of an object with modifiers."""
    b = bl()
    dg = b.context.evaluated_depsgraph_get()
    me = ob.evaluated_get(dg).to_mesh()
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', v)
    f = [list(p.vertices) for p in me.polygons]
    f = np.array([q if len(q) == 4 else [q[0], q[1], q[2], q[2]] for q in f])
    return v.reshape(-1, 3).astype(float), f


def subdivide(v, f, levels=1, simple=False, crease=None, creased_edges=None):
    """Catmull-Clark; the coarse vertices stay the first len(v) ones. Boundary edges stay sharp corners-smooth."""
    b = bl()
    ob = bl_mesh('sub', v, f)
    m = ob.modifiers.new('s', 'SUBSURF')
    m.levels = m.render_levels = levels
    m.subdivision_type = 'SIMPLE' if simple else 'CATMULL_CLARK'
    out = bl_eval(ob)
    b.data.objects.remove(ob)
    return out


def decimate(v, f, ratio, uv=None):
    """Collapse decimation of a triangle mesh; returns v, tris (weights are easiest transferred afterwards)."""
    b = bl()
    ob = bl_mesh('dec', v, f)
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = ratio
    out_v, out_f = bl_eval(ob)
    b.data.objects.remove(ob)
    return out_v, tri_faces(out_f)


def cloth_sim(v, f, colliders=(), pins=None, frames=40, grow=0.0, gravity=9.81, mass=0.3, stiff=15, bend=0.5, damp=5, thickness=0.004,
              self_collide=False, quality=6, wind=None, friction=5, pressure=0, move_to=None, move_frames=20, collide_dist=0.004):
    """Blender cloth. pins = weight 0..1 per vertex; grow > 0 (number or per vertex) makes the cloth larger than the pattern (gives folds);
    move_to = positions the pinned vertices travel to during the first
    move_frames: start with a stretched garment and push it together -> real buckling folds. Returns the settled vertices."""
    b = bl()
    sc = b.context.scene
    sc.gravity = (0, -gravity, 0)
    obs = []
    for i, (cv, cf) in enumerate(colliders):
        c = bl_mesh(f'col{i}', cv, cf)
        c.modifiers.new('c', 'COLLISION')
        c.collision.thickness_outer = collide_dist
        c.collision.cloth_friction = friction
        obs.append(c)
    ob = bl_mesh('cloth', v, f)
    if move_to is not None:
        ob.shape_key_add(name='Basis')
        k = ob.shape_key_add(name='end')
        k.data.foreach_set('co', np.asarray(move_to, np.float32).ravel())
        for fr, val in ((1, 0.0), (move_frames, 1.0)):
            k.value = val
            k.keyframe_insert('value', frame=fr)
    m = ob.modifiers.new('cloth', 'CLOTH')
    s = m.settings
    s.quality, s.mass = quality, mass
    s.tension_stiffness = s.compression_stiffness = stiff
    s.shear_stiffness, s.bending_stiffness = stiff * 0.35, bend
    s.tension_damping = s.compression_damping = s.shear_damping = damp
    s.air_damping = 2
    if np.ndim(grow):                                            # per vertex: how much longer the cloth is there
        g = ob.vertex_groups.new(name='grow')
        top = max(float(np.max(grow)), 1e-6)
        for i, w in enumerate(np.asarray(grow, float)):
            if w > 0:
                g.add([i], w / top, 'REPLACE')
        s.vertex_group_shrink, s.shrink_min, s.shrink_max = 'grow', 0.0, -top
    else:
        s.shrink_min = -grow
    if pressure:
        s.use_pressure, s.uniform_pressure_force = True, pressure
    if pins is not None:
        g = ob.vertex_groups.new(name='pin')
        for i, w in enumerate(np.asarray(pins, float)):
            if w > 0:
                g.add([i], float(w), 'REPLACE')
        s.vertex_group_mass = 'pin'
        s.pin_stiffness = 5
    cs = m.collision_settings
    cs.use_collision, cs.distance_min, cs.collision_quality = True, thickness, 3
    cs.use_self_collision = self_collide
    if self_collide:
        cs.self_distance_min = thickness
    if wind:
        e = b.data.objects.new('wind', None)
        sc.collection.objects.link(e)
        b.context.view_layer.objects.active = e
        e.select_set(True)
        b.ops.object.forcefield_toggle()
        e.field.type, e.field.strength = 'WIND', float(np.linalg.norm(wind))
        R = rot_between(V(0, 0, 1), V(*wind))
        from mathutils import Matrix
        e.matrix_world = Matrix(R.tolist()).to_4x4()
        obs.append(e)
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    t = time.time()
    for fr in range(1, frames + 1):
        sc.frame_set(fr)
    out, _ = bl_eval(ob)
    log(f'cloth: {len(v)} verts, {frames} frames, {time.time() - t:.1f} s')
    for o in obs + [ob]:
        b.data.objects.remove(o)
    sc.frame_set(1)
    return out


def _bake_setup(samples):
    b = bl()
    sc = b.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device, sc.cycles.samples = 'CPU', samples
    sc.cycles.use_denoising = False
    return b, sc


def _bake_material(b, size):
    im = b.data.images.new('bake', size, size, alpha=False, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    mt = b.data.materials.new('bake')
    mt.use_nodes = True
    n = mt.node_tree.nodes.new('ShaderNodeTexImage')
    n.image = im
    mt.node_tree.nodes.active = n
    return im, mt


def _pixels(im, size):
    a = np.empty(size * size * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(size, size, 4)[::-1, :, :3].copy()


def bake(part, high=None, size=1024, normal=True, ao=True, extrusion=0.012, ray=0.03, ao_samples=32, ao_dist=0.25, occluders=()):
    """Bake maps for the UV layout of `part` (a Part or list of Parts sharing one atlas).
    high = (verts, faces) detailed mesh for the normal map; occluders = more meshes that cast ambient occlusion.
    Returns {'normal': (h, w, 3), 'ao': (h, w)}; texels outside the layout are undefined (use push_pull with the raster mask)."""
    bl_reset()
    b, sc = _bake_setup(1)
    p = part if isinstance(part, Part) else Part.join('bake', '', part)
    im, mt = _bake_material(b, size)
    low = bl_mesh('low', p.pos, p.tris, p.uv, p.nrm)
    low.data.materials.append(mt)
    out, tmp, t = {}, [low], time.time()

    def select(*obs):
        b.context.view_layer.update()
        for o in b.context.scene.objects:
            o.select_set(o in obs)
        b.context.view_layer.objects.active = low
    if normal and high is not None:
        hi = bl_mesh('high', *high)
        tmp.append(hi)
        select(hi, low)
        b.ops.object.bake(type='NORMAL', use_selected_to_active=True, cage_extrusion=extrusion, max_ray_distance=ray, margin=2, normal_space='TANGENT')
        out['normal'] = _pixels(im, size)
        b.data.objects.remove(hi)
        tmp.remove(hi)
    if ao:
        for i, (ov, of) in enumerate(occluders):
            tmp.append(bl_mesh(f'occ{i}', ov, of))
        sc.cycles.samples = ao_samples
        sc.world.light_settings.distance = ao_dist
        select(low)
        b.ops.object.bake(type='AO', use_selected_to_active=False, margin=2)
        out['ao'] = _pixels(im, size)[..., 0]
    for o in tmp:
        b.data.objects.remove(o)
    b.data.images.remove(im)
    log(f'bake {size}: {time.time() - t:.1f} s')
    return out


# ---- GLB ----------------------------------------------------------------------------------------------------------------
def encode(img, fmt='webp', quality=82):
    """Array / PIL image / path -> (bytes, mime)."""
    import io
    if isinstance(img, str):
        img = Image.open(img)
    if not isinstance(img, Image.Image):
        img = to_img(img)
    o = io.BytesIO()
    if fmt == 'jpeg':
        img.convert('RGB').save(o, 'JPEG', quality=quality, optimize=True, progressive=False)
    elif fmt == 'png':
        img.save(o, 'PNG', optimize=True)
    else:
        img.save(o, 'WEBP', quality=quality, method=5, **({'lossless': True} if quality >= 100 else {}))
    return o.getvalue(), 'image/' + fmt


def write_glb(path, rig, parts, materials, extras=None, morph_eps=2e-5):
    """Skinned GLB: one mesh node per part, joint nodes = pure translations in the game's rest pose.
    materials: {name: {color: img, normal: img, orm: img, emissive: img, factor: [r,g,b,a], roughness, metallic, emissiveFactor: [r,g,b],
      emissiveStrength, alphaMode, alphaCutoff, doubleSided, normalScale, format, quality, normalQuality, extras: {…} (userData in three.js)}}; images = arrays/PIL/paths."""
    blob, views, acc, js = bytearray(), [], [], {}

    def view(data, target=None, stride=None):
        while len(blob) % 4:
            blob.append(0)
        v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)}
        if target:
            v['target'] = target
        if stride:
            v['byteStride'] = stride
        blob.extend(data)
        views.append(v)
        return len(views) - 1

    def accessor(a, ctype, kind, target=None, normalized=False, stride=None, count=None, minmax=False):
        d = {'bufferView': view(a.tobytes(), target, stride), 'componentType': ctype, 'count': count or len(a), 'type': kind}
        if normalized:
            d['normalized'] = True
        if minmax:
            d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(d)
        return len(acc) - 1

    # nodes: 0 = scene root, joints, sockets, meshes
    joints = list(rig.names)
    nodes, ni = [], {}
    for n in joints:
        p = rig.parent[n]
        ni[n] = len(nodes)
        nodes.append({'name': n, 'translation': [round(float(x), 6) for x in rig.P[n] - (rig.P[p] if p else 0)]})
        if p:
            nodes[ni[p]].setdefault('children', []).append(ni[n])
    for s in rig.sockets:
        nodes.append({'name': s['name'], 'translation': [round(float(x), 6) for x in s['pos'] - rig.P[s['bone']]]})
        if any(s['rot']):
            nodes[-1]['rotation'] = [round(float(x), 6) for x in mat_quat(euler_yxz(*s['rot']))]
        nodes[ni[s['bone']]].setdefault('children', []).append(len(nodes) - 1)
    ibm = np.stack([rig.ibm(n).T for n in joints]).astype(np.float32)       # column major
    skin = {'name': 'skin', 'joints': [ni[n] for n in joints], 'skeleton': ni[joints[0]], 'inverseBindMatrices': accessor(ibm.reshape(-1, 16), 5126, 'MAT4')}

    images, textures, mats, used_webp = [], [], [], False

    def texture(img, fmt, q):
        nonlocal used_webp
        data, mime = encode(img, fmt, q)
        images.append({'bufferView': view(data), 'mimeType': mime})
        t = {'sampler': 0}
        if fmt == 'webp':
            used_webp = True
            t['extensions'] = {'EXT_texture_webp': {'source': len(images) - 1}}
        else:
            t['source'] = len(images) - 1
        textures.append(t)
        return len(textures) - 1, len(data)
    ext, mat_ix, sizes = set(), {}, {}
    for name in dict.fromkeys(p.material for p in parts):
        m = materials[name]
        fmt, q = m.get('format', 'webp'), m.get('quality', 82)
        pbr = {'baseColorFactor': [float(x) for x in m.get('factor', [1, 1, 1, 1])], 'metallicFactor': float(m.get('metallic', 1 if 'orm' in m else 0)),
               'roughnessFactor': float(m.get('roughness', 1 if 'orm' in m else 0.8))}
        g = {'name': name, 'pbrMetallicRoughness': pbr}
        if 'like' in m:                                                        # same pictures as an earlier material, other name and extras
            g = {**json.loads(json.dumps(mats[mat_ix[m['like']]])), 'name': name}
        if 'color' in m:
            t, n = texture(m['color'], fmt, q)
            pbr['baseColorTexture'] = {'index': t}
            sizes[name + '.color'] = n
        if 'orm' in m:
            t, n = texture(m['orm'], fmt, m.get('ormQuality', q))
            pbr['metallicRoughnessTexture'] = {'index': t}
            g['occlusionTexture'] = {'index': t}
            sizes[name + '.orm'] = n
        if 'normal' in m:
            t, n = texture(m['normal'], fmt, m.get('normalQuality', 88))
            g['normalTexture'] = {'index': t, 'scale': float(m.get('normalScale', 1))}
            sizes[name + '.normal'] = n
        if 'emissive' in m:
            t, n = texture(m['emissive'], fmt, q)
            g['emissiveTexture'] = {'index': t}
            sizes[name + '.emissive'] = n
        if 'emissiveFactor' in m or 'emissive' in m:
            g['emissiveFactor'] = [float(x) for x in m.get('emissiveFactor', [1, 1, 1])]
        if m.get('emissiveStrength', 1) != 1:
            g['extensions'] = {'KHR_materials_emissive_strength': {'emissiveStrength': m['emissiveStrength']}}
            ext.add('KHR_materials_emissive_strength')
        for k in ('alphaMode', 'alphaCutoff', 'doubleSided', 'extras'):
            if k in m:
                g[k] = m[k]
        mat_ix[name] = len(mats)
        mats.append(g)

    meshes, tri_count = [], 0
    for p in parts:
        W = p.w[:, :len(joints)]
        top = np.argsort(-W, 1)[:, :4]
        ww = np.take_along_axis(W, top, 1)
        ww = np.where(ww < 0.004, 0, ww)
        ww = ww / ww.sum(1, keepdims=True)
        wi = np.floor(ww * 255 + 0.5).astype(int)
        wi[:, 0] += 255 - wi.sum(1)
        top = np.where(wi > 0, top, 0)
        nr = np.zeros((len(p.nrm), 4), np.int16)
        nr[:, :3] = np.round(norm(p.nrm) * 32767)
        at = {'POSITION': accessor(p.pos.astype(np.float32), 5126, 'VEC3', 34962, minmax=True),
              'NORMAL': accessor(nr, 5122, 'VEC3', 34962, True, 8),
              'JOINTS_0': accessor(top.astype(np.uint8), 5121, 'VEC4', 34962), 'WEIGHTS_0': accessor(wi.astype(np.uint8), 5121, 'VEC4', 34962, True)}
        ext.add('KHR_mesh_quantization')
        if p.uv.min() >= 0 and p.uv.max() <= 1:
            at['TEXCOORD_0'] = accessor(np.round(p.uv * 65535).astype(np.uint16), 5123, 'VEC2', 34962, True)
        else:
            at['TEXCOORD_0'] = accessor(p.uv.astype(np.float32), 5126, 'VEC2', 34962)
        if p.color is not None:                              # linear colour per vertex, multiplied with the picture (fur of build_wolf.py)
            cl = np.concatenate([np.clip(p.color, 0, 1), np.ones((len(p.pos), 1))], 1)
            at['COLOR_0'] = accessor(np.round(cl * 65535).astype(np.uint16), 5123, 'VEC4', 34962, True)
        if hasattr(p, 'hair'):                               # custom attribute, read by realMaterials.js: root..tip, depth in the volume, id, grey
            at['_HAIR'] = accessor(np.round(np.clip(p.hair, 0, 1) * 255).astype(np.uint8), 5121, 'VEC4', 34962, True)
        ix = p.tris.ravel()
        prim = {'attributes': at, 'indices': accessor(ix.astype(np.uint16 if len(p.pos) < 65536 else np.uint32), 5123 if len(p.pos) < 65536 else 5125, 'SCALAR', 34963),
                'material': mat_ix[p.material]}
        mesh = {'name': p.name, 'primitives': [prim]}
        if p.morphs:
            prim['targets'] = []
            for k, d in p.morphs.items():
                i = np.nonzero(np.abs(d).max(1) > morph_eps)[0]
                if not len(i):
                    i = np.array([0])
                dd = d[i].astype(np.float32)
                a = {'componentType': 5126, 'count': len(p.pos), 'type': 'VEC3', 'min': np.minimum(dd.min(0), 0).tolist(), 'max': np.maximum(dd.max(0), 0).tolist(),
                     'sparse': {'count': len(i), 'indices': {'bufferView': view(i.astype(np.uint16).tobytes()), 'componentType': 5123},
                                'values': {'bufferView': view(dd.tobytes())}}}
                acc.append(a)
                prim['targets'].append({'POSITION': len(acc) - 1})
            mesh['weights'] = [0.0] * len(p.morphs)
            mesh['extras'] = {'targetNames': list(p.morphs)}
        meshes.append(mesh)
        nodes.append({'name': p.name, 'mesh': len(meshes) - 1, 'skin': 0})
        tri_count += len(p.tris)
    roots = [ni[n] for n in joints if rig.parent[n] is None] + [i for i, n in enumerate(nodes) if 'mesh' in n]
    if used_webp:
        ext.add('EXT_texture_webp')
    doc = {'asset': {'version': '2.0', 'generator': 'glutpfad charlib'}, 'scene': 0,
           'scenes': [{'name': 'character', 'nodes': roots, 'extras': {'chains': rig.chains, **(extras or {})}}],
           'nodes': nodes, 'skins': [skin], 'meshes': meshes, 'materials': mats, 'accessors': acc, 'bufferViews': views,
           'extensionsUsed': sorted(ext), 'extensionsRequired': sorted(ext & {'KHR_mesh_quantization', 'EXT_texture_webp'})}
    if images:
        doc.update(images=images, textures=textures, samplers=[{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}])
    while len(blob) % 4:
        blob.append(0)
    doc['buffers'] = [{'byteLength': len(blob)}]
    j = json.dumps(doc, separators=(',', ':'), default=float).encode()
    j += b' ' * (-len(j) % 4)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as fh:
        fh.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(j) + 8 + len(blob)))
        fh.write(struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))
    info = {'bytes': os.path.getsize(path), 'triangles': tri_count, 'vertices': sum(len(p.pos) for p in parts), 'joints': len(joints),
            'parts': {p.name: len(p.tris) for p in parts}, 'textures': sizes}
    log(json.dumps(info))
    return info


# ---- check pictures -------------------------------------------------------------------------------------------------------
VIEWS = {   # camera position, target, vertical field of view for a 1.8 m figure; scaled with `scale`
    'front': ([0, 1.15, 4.6], [0, 0.93, 0], 25), 'back': ([0, 1.15, -4.6], [0, 0.93, 0], 25), 'side': ([4.6, 1.15, 0], [0, 0.93, 0], 25),
    'side2': ([-4.6, 1.15, 0], [0, 0.93, 0], 25), 'q': ([2.6, 1.5, 3.8], [0, 0.93, 0], 25), 'q2': ([-2.6, 1.5, 3.8], [0, 0.93, 0], 25),
    'qb': ([2.8, 1.6, -3.7], [0, 0.93, 0], 25), 'qb2': ([-2.8, 1.6, -3.7], [0, 0.93, 0], 25), 'face': ([0.12, 1.68, 0.95], [0, 1.655, 0.03], 20),
    'face_q': ([0.62, 1.7, 0.75], [0, 1.655, 0.03], 20), 'face_s': ([0.95, 1.68, 0.06], [0, 1.655, 0.03], 20), 'bust': ([0.5, 1.6, 1.75], [0, 1.45, 0], 25)}


def render(items, path, view='q', size=(600, 800), samples=12, scale=1.0, env=0.9, sun=3.0, tex=None):
    """Quick Cycles picture. items: list of dicts {v, f, uv?, color (rgb or image), normal?, orm?, alpha?} already posed."""
    b = bl_reset()
    sc = b.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = samples, True, 4
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.view_settings.view_transform = 'AgX'
    sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.55, 0.62, 1)
    sc.world.node_tree.nodes['Background'].inputs[1].default_value = env
    from mathutils import Matrix

    def image(a, data):
        im = b.data.images.new('t', a.shape[1], a.shape[0], alpha=a.shape[2] == 4)
        im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        px = np.ones((a.shape[0], a.shape[1], 4), np.float32)
        px[..., :a.shape[2]] = a
        im.pixels.foreach_set(px[::-1].ravel())
        im.update()
        return im
    for k, it in enumerate(items):
        ob = bl_mesh(f'i{k}', it['v'], it['f'], it.get('uv'), it.get('nrm'), fuv=it.get('fuv'), smooth=it.get('smooth', True))
        mt = b.data.materials.new('m')
        mt.use_nodes = True
        nt = mt.node_tree
        bs = nt.nodes['Principled BSDF']
        bs.inputs['Roughness'].default_value = it.get('rough', 0.7)
        bs.inputs['Metallic'].default_value = it.get('metal', 0)
        c = it.get('color', (0.6, 0.6, 0.62))
        if isinstance(c, np.ndarray) and c.ndim == 3:
            n = nt.nodes.new('ShaderNodeTexImage')
            n.image = image(c, False)
            nt.links.new(n.outputs[0], bs.inputs['Base Color'])
            if c.shape[2] == 4:
                nt.links.new(n.outputs[1], bs.inputs['Alpha'])
        else:
            bs.inputs['Base Color'].default_value = (*[float(x) for x in srgb_lin(np.array(c))], 1)
        if it.get('normal') is not None:
            n, nm = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeNormalMap')
            n.image = image(it['normal'], True)
            nt.links.new(n.outputs[0], nm.inputs['Color'])
            nt.links.new(nm.outputs[0], bs.inputs['Normal'])
        ob.data.materials.append(mt)
    pos, look, fov = VIEWS[view] if isinstance(view, str) else view
    pos, look = np.array(pos, float) * scale, np.array(look, float) * scale
    cam = b.data.cameras.new('c')
    cam.sensor_fit, cam.angle = 'VERTICAL', math.radians(fov)
    co = b.data.objects.new('c', cam)
    sc.collection.objects.link(co)
    z = norm(pos - look)
    x = norm(np.cross([0, 1, 0], z))
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, np.cross(z, x), z, pos
    co.matrix_world = Matrix(m.tolist())
    sc.camera = co
    li = b.data.lights.new('s', 'SUN')
    li.energy, li.angle = sun, 0.1
    lo = b.data.objects.new('s', li)
    sc.collection.objects.link(lo)
    zz = norm(V(0.5, 0.75, 0.75))
    xx = norm(np.cross([0, 1, 0], zz))
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2] = xx, np.cross(zz, xx), zz
    lo.matrix_world = Matrix(m.tolist())
    sc.render.filepath = path
    t = time.time()
    b.ops.render.render(write_still=True)
    log(f'render {path} {time.time() - t:.1f} s')
    return path


# ---- the same in the browser (three.js, headless Chromium) ------------------------------------------------------------------
# drive() is the reference for the runtime: twist joints and leg-aware coat panels (extras.chains entries with a `leg` key).
VIEWER_JS = r"""
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
const canvas = document.querySelector('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion();
const twistY = (quat, k) => { let a = 2 * Math.atan2(quat.y, quat.w); a = Math.atan2(Math.sin(a), Math.cos(a)); return a * k; };
export function drive(b, chains) {
  for (const s of 'LR') {
    if (b['foreTwist' + s]) b['foreTwist' + s].rotation.set(0, twistY(b['hand' + s].quaternion, 0.5), 0);
    if (b['upTwist' + s]) b['upTwist' + s].rotation.set(0, twistY(b['upperArm' + s].quaternion, -0.5), 0);
  }
  const hipsQ = b.hips.getWorldQuaternion(new THREE.Quaternion()).invert();
  const down = new THREE.Vector3(0, -1, 0).applyQuaternion(hipsQ);          // gravity in the hips' frame
  const hang = Math.atan2(-down.z, -down.y);
  for (const c of chains) {
    if (!c.leg) continue;
    const bones = c.bones.map((n) => b[n]);
    let first = hang * (c.share?.[0] ?? 1), roll = 0, second = hang;
    for (const s of c.leg) {
      e.setFromQuaternion(b['thigh' + s].quaternion, 'YXZ');
      const dir = new THREE.Vector3(0, -1, 0).applyQuaternion(b['thigh' + s].quaternion);
      const pitch = Math.atan2(-dir.z, -dir.y), side = Math.asin(THREE.MathUtils.clamp(dir.x, -1, 1));
      const d2 = new THREE.Vector3(0, -1, 0).applyQuaternion(b['shin' + s].quaternion).applyQuaternion(b['thigh' + s].quaternion);
      const shin = Math.atan2(-d2.z, -d2.y);
      const f = c.follow ?? 1;
      if (c.face === 'front') { first = Math.min(first, pitch * f); second = Math.min(hang, Math.max(shin, first)); }
      else if (c.face === 'back') { first = Math.max(first, pitch * f); second = Math.max(hang, Math.min(shin, 1.3) * (c.kick ?? 0.8)); }
      else { first = first * (1 - f) + pitch * f; second = hang * 0.5 + first * 0.5; }
      roll = side * (c.roll ?? 0.8);
    }
    first = THREE.MathUtils.clamp(first, c.minX, c.maxX);
    bones[0].rotation.set(first, 0, THREE.MathUtils.clamp(roll, -c.maxZ, c.maxZ));
    const rest = (second - first) / (bones.length - 1);
    for (let i = 1; i < bones.length; i++) bones[i].rotation.set(rest, 0, 0);
  }
}
window.setup = async (o) => {
  renderer.setPixelRatio(1); renderer.setSize(o.size[0], o.size[1], false);
  renderer.toneMappingExposure = o.exposure ?? 1;
  const hdr = await new HDRLoader().loadAsync(o.hdr);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = hdr; scene.environmentIntensity = o.env ?? 0.9;
  if (o.bg === 'hdr') scene.background = hdr; else scene.background = new THREE.Color(o.bg ?? 0x5d6268);
  scene.environmentRotation.y = o.envRot ?? 0;
  const sun = new THREE.DirectionalLight(0xffe2c4, o.sun ?? 2.6); sun.position.set(...(o.sunDir ?? [2.4, 3.6, 3.2])); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 2.4, bottom: -1.2, near: 0.1, far: 12 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fb8e0, o.rim ?? 1.0); rim.position.set(-3, 2.5, -3); scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6b675e, roughness: 1 })); floor.receiveShadow = true; scene.add(floor);
  const g = await new GLTFLoader().loadAsync(o.glb);
  window.gltf = g; const bones = window.bones = {}; const meshes = window.meshes = [];
  g.scene.traverse((n) => { if (n.isBone) bones[n.name] = n; if (n.isMesh) { meshes.push(n); n.castShadow = n.receiveShadow = true; n.frustumCulled = false; } });
  if (o.hide) for (const m of meshes) if (o.hide.includes(m.name)) m.visible = false;
  if (o.flat) for (const m of meshes) { m.material.map = null; m.material.color.set(0x999999); m.material.metalness = 0; m.material.roughness = 0.6; m.material.metalnessMap = null; m.material.roughnessMap = null; }
  if (o.wire) for (const m of meshes) m.material.wireframe = true;
  scene.add(g.scene);
  window.rest = {}; for (const n in bones) rest[n] = bones[n].position.clone();
  return { meshes: meshes.map((m) => [m.name, m.material.name, m.geometry.index.count / 3, m.morphTargetDictionary && Object.keys(m.morphTargetDictionary)]), extras: Object.keys(g.userData ?? {}), scene: g.scene.userData.chains?.length };
};
window.shot = (s) => {
  for (const n in bones) { bones[n].quaternion.identity(); bones[n].position.copy(rest[n]); }
  for (const n in s.pose ?? {}) { const r = s.pose[n]; if (!bones[n]) continue; if (r.length === 4) bones[n].quaternion.set(...r); else bones[n].quaternion.setFromEuler(e.set(...r, 'YXZ')); }
  if (s.hips) bones.hips.position.add(new THREE.Vector3(...s.hips));
  drive(bones, gltf.scene.userData.chains ?? []);
  for (const m of meshes) if (m.morphTargetDictionary) for (const k in m.morphTargetDictionary) m.morphTargetInfluences[m.morphTargetDictionary[k]] = s.morph?.[k] ?? 0;
  const cam = new THREE.PerspectiveCamera(s.fov, canvas.width / canvas.height, 0.05, 60);
  cam.position.set(...s.cam); cam.lookAt(...s.look);
  renderer.render(scene, cam);
  return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
};
window.ready = true;
"""
RUN_JS = r"""
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const o = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const types = { '.js': 'text/javascript', '.html': 'text/html', '.glb': 'model/gltf-binary', '.json': 'application/json' };
const srv = http.createServer((rq, rs) => { const u = decodeURIComponent(rq.url.split('?')[0]);
  const f = u.startsWith('/three/') ? path.join(o.three, u.slice(7)) : u === '/' ? path.join(o.dir, 'view.html') : u === '/m.glb' ? o.glb : u === '/e.hdr' ? o.hdrFile : path.join(o.dir, u);
  fs.readFile(f, (e, d) => { if (e) { rs.writeHead(404); return rs.end(); } rs.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); rs.end(d); }); });
srv.listen(o.port, async () => { let code = 0; const br = await chromium.launch();
  try { const pg = await br.newPage({ viewport: { width: o.size[0], height: o.size[1] } });
    pg.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('  browser', m.type(), m.text().slice(0, 300)); }); pg.on('pageerror', (e) => { console.log('  pageerror', e.message); code = 1; });
    await pg.goto(`http://localhost:${o.port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 30000 });
    console.log(JSON.stringify(await pg.evaluate((x) => setup(x), { ...o.scene, size: o.size, glb: '/m.glb', hdr: '/e.hdr' })));
    for (const s of o.shots) { const r = await pg.evaluate((x) => shot(x), s); const d = await pg.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
      fs.writeFileSync(path.join(o.dir, s.name + '.png'), Buffer.from(d.split(',')[1], 'base64')); if (s === o.shots[0]) console.log(JSON.stringify(r)); }
  } catch (e) { console.log('ERR', e.message); code = 1; } await br.close(); srv.close(); process.exit(code); });
"""


def view_shot(name, view='q', pose=None, hips=None, morph=None, scale=1.0, tag=None):
    """One picture for browser_shots; view = key of VIEWS or (camera, target, fov)."""
    c, l, f = VIEWS[view] if isinstance(view, str) else view
    p = {k: (v if len(v) != 3 or np.ndim(v) == 1 else mat_quat(np.array(v))) for k, v in (pose or {}).items()}
    return {'name': tag or name, 'cam': [x * scale for x in c], 'look': [x * scale for x in l], 'fov': f, 'pose': p, 'hips': hips, 'morph': morph}


def browser_shots(glb, shots, out, port=8121, size=(480, 700), cols=4, hdr='mud_road_puresky', **scene):
    """Render the finished GLB with three.js and put all shots on one contact sheet `out` (jpg). Single files stay next to it."""
    d = os.path.splitext(out)[0] + '_shots'
    os.makedirs(d, exist_ok=True)
    three = os.path.join(GAME, 'node_modules/three')
    open(os.path.join(d, 'view.html'), 'w').write('<!doctype html><style>body{margin:0}</style><canvas></canvas><script type="importmap">'
        '{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module" src="/view.js"></script>')
    open(os.path.join(d, 'view.js'), 'w').write(VIEWER_JS)
    open(os.path.join(d, 'run.cjs'), 'w').write(RUN_JS)
    hf = next(iter(glob.glob(f'{POLYHAVEN}/polyhaven-hdris*/{hdr}/**/*.hdr', recursive=True)))
    json.dump({'three': three, 'dir': d, 'glb': os.path.abspath(glb), 'hdrFile': hf, 'port': port, 'size': list(size), 'shots': shots, 'scene': scene}, open(os.path.join(d, 'job.json'), 'w'))
    t = time.time()
    r = subprocess.run(['node', os.path.join(d, 'run.cjs'), os.path.join(d, 'job.json')], capture_output=True, text=True, timeout=240)
    print(r.stdout[-3000:], r.stderr[-1500:])
    ims = [Image.open(os.path.join(d, s['name'] + '.png')).convert('RGB') for s in shots if os.path.exists(os.path.join(d, s['name'] + '.png'))]
    cols = min(cols, len(ims))
    if ims:
        sheet = Image.new('RGB', (cols * size[0], -(-len(ims) // cols) * size[1]))
        for i, im in enumerate(ims):
            sheet.paste(im, ((i % cols) * size[0], (i // cols) * size[1]))
        sheet.save(out, quality=90)
    log(f'browser: {len(ims)} shots {time.time() - t:.1f} s -> {out}')
    return r.returncode == 0


# ---- tailoring: UV layouts, patches, tubes --------------------------------------------------------------------------------
def grid_faces(nu, nv, wrap=False):
    """Quads of a grid of nv rows x nu columns (vertex index = row * nu + column). Front side: rows down, columns to the left seen from outside."""
    out = []
    for r in range(nv - 1):
        for c in range(nu if wrap else nu - 1):
            a, b = r * nu + c, r * nu + (c + 1) % nu
            out.append([a, a + nu, b + nu, b])
    return np.array(out)


def grid_uv(P, wrap=False):
    """Metric UVs (metres, v along the rows) of a grid of points (rows, cols, 3); with wrap an extra column is returned."""
    if wrap:
        P = np.concatenate([P, P[:, :1]], 1)
    du = np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0)
    dv = np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1)
    u, v = np.concatenate([[0], np.cumsum(du)]), np.concatenate([[0], np.cumsum(dv)])
    uu, vv = np.meshgrid(u, v)
    return np.stack([uu, vv], -1)


def grid_part(name, material, P, wrap=False, flip=False, w=None, uv=None):
    """Grid of points (rows, cols, 3) -> Part with metric UVs (place it later with pack_parts). w = weights per point (rows*cols, bones)."""
    nr, nc = P.shape[:2]
    f = grid_faces(nc, nr, wrap)
    n2 = nc + 1 if wrap else nc
    uvs = grid_uv(P, wrap) if uv is None else uv
    fu = grid_faces(n2, nr)
    if flip:
        f, fu = f[:, ::-1], fu[:, ::-1]
    return Part.from_faces(name, material, P.reshape(-1, 3), f, fu, uvs.reshape(-1, 2), np.zeros((nr * nc, 1)) if w is None else w)


def unwrap_pieces(v, f, labels, down, method='ANGLE_BASED'):
    """Cut a quad mesh along the borders between face labels and flatten every piece (Blender unwrap), scaled to metres and turned so that
    the direction down[label] points down in the texture. Returns fuv, uv (metric, every piece at the origin), piece id per face."""
    b = bl()
    ob = bl_mesh('uw', v, f)
    me = ob.data
    lab = np.asarray(labels)
    edge = {}
    for pi, p in enumerate(me.polygons):
        for e in p.edge_keys:
            edge.setdefault(e, set()).add(int(lab[pi]))
    for e in me.edges:
        if len(edge.get(tuple(sorted(e.vertices)), {0})) > 1:
            e.use_seam = True
    me.uv_layers.new(name='uv')
    b.context.view_layer.objects.active = ob
    for o in b.context.view_layer.objects:
        o.select_set(o is ob)
    b.ops.object.mode_set(mode='EDIT')
    b.ops.mesh.select_all(action='SELECT')
    b.ops.uv.unwrap(method=method, margin=0.01)
    b.ops.object.mode_set(mode='OBJECT')
    co = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers[0].data.foreach_get('uv', co)
    co = co.reshape(-1, 2).astype(float) * [1, -1]
    li, fuv, loops = 0, np.zeros((len(f), 4), int), []
    for pi, p in enumerate(me.polygons):
        n = p.loop_total
        idx = {v_: p.loop_start + k for k, v_ in enumerate(p.vertices)}
        fuv[pi] = [idx[int(x)] for x in f[pi]] if n == 4 else [idx[int(x)] for x in f[pi]]
    b.data.objects.remove(ob)
    # connected pieces of faces with one label
    parent = list(range(len(f)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    em = {}
    for pi, q in enumerate(f):
        q = list(dict.fromkeys(int(x) for x in q))
        for i in range(len(q)):
            k = tuple(sorted((q[i], q[(i + 1) % len(q)])))
            if k in em and lab[em[k]] == lab[pi]:
                parent[find(pi)] = find(em[k])
            em.setdefault(k, pi)
    root = np.array([find(i) for i in range(len(f))])
    ids = {r: i for i, r in enumerate(dict.fromkeys(root))}
    piece = np.array([ids[r] for r in root])
    uv = co.copy()
    for k in range(len(ids)):
        fs = np.nonzero(piece == k)[0]
        l = np.unique(fuv[fs])
        vi = np.zeros(len(co), int)
        vi[fuv[fs].ravel()] = f[fs].ravel()
        p3, p2 = v[vi[l]], co[l]
        s = p3 @ norm(np.asarray(down[int(lab[fs[0]])], float))
        g = np.linalg.lstsq(np.c_[p2 - p2.mean(0), np.ones(len(l))], s, rcond=None)[0][:2]
        a = math.atan2(g[0], g[1])                                   # turn so that the gradient points along +v
        R = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
        q2 = (p2 - p2.mean(0)) @ R.T
        A3 = np.linalg.norm(np.cross(v[f[fs, 1]] - v[f[fs, 0]], v[f[fs, 2]] - v[f[fs, 0]]), axis=1).sum()
        full = np.zeros((len(co), 2))
        full[l] = q2
        e1, e2 = full[fuv[fs, 1]] - full[fuv[fs, 0]], full[fuv[fs, 2]] - full[fuv[fs, 0]]
        c = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]
        q2 *= math.sqrt(A3 / max(np.abs(c).sum(), 1e-12))
        uv[l] = q2 - q2.min(0)
    return fuv, uv, piece


def pack_rects(sizes, margin):
    """Pack rectangles (n, 2) into the unit square -> scale, offsets. Shelf packing, best of several shelf widths."""
    sizes = np.asarray(sizes, float)

    def attempt(s):
        off, order = np.zeros_like(sizes), np.argsort(-sizes[:, 1])
        free = []                              # skyline segments (x, y, w)
        free.append([margin, margin, 1 - 2 * margin])
        for i in order:
            w, h = sizes[i] * s + margin
            best = None
            for k in range(len(free)):
                x, y, _ = free[k]
                yy, left, j = y, w, k
                while left > 1e-9 and j < len(free):
                    yy = max(yy, free[j][1])
                    left -= free[j][2]
                    j += 1
                if left > 1e-9 or yy + h > 1:
                    continue
                if best is None or yy + h < best[0]:
                    best = (yy + h, x, yy)
            if best is None:
                return None
            _, x, y = best
            off[i] = [x, y]
            new = []
            for sx, sy, sw in free:
                a, c = max(sx, x), min(sx + sw, x + w)
                if c <= a:
                    new.append([sx, sy, sw])
                    continue
                if sx < a:
                    new.append([sx, sy, a - sx])
                if sx + sw > c:
                    new.append([c, sy, sx + sw - c])
            new.append([x, y + h, w])
            new.sort()
            free = new
        return off
    lo, hi, best = 0.01, 40.0, None
    for _ in range(40):
        m = math.sqrt(lo * hi)
        o = attempt(m)
        if o is None:
            hi = m
        else:
            lo, best = m, o
    return lo, best


def pack_parts(parts, margin=0.004, density=None, rotate=()):
    """Move the metric UVs of the parts (each part = one or more pieces with .piece ids per vertex) into one 0..1 atlas.
    density {part name: factor}. Afterwards part.texels = atlas units per metre (per vertex). Returns the common scale."""
    density = density or {}
    items = []
    for p in parts:
        pc = getattr(p, 'piece', None)
        pc = np.zeros(len(p.pos), int) if pc is None else pc
        p.metric = p.uv.copy()
        for k in np.unique(pc):
            i = np.nonzero(pc == k)[0]
            uv = p.uv[i]
            turn = p.name in rotate
            if turn:
                uv = np.stack([uv[:, 1], uv[:, 0].max() - uv[:, 0]], 1)
            items.append((p, i, (uv - uv.min(0)) * density.get(p.name, 1.0), density.get(p.name, 1.0)))
    s, off = pack_rects([it[2].max(0) for it in items], margin)
    for p in parts:
        p.texels = np.zeros(len(p.pos))
    for (p, i, uv, d), o in zip(items, off):
        p.uv[i] = uv * s + o
        p.texels[i] = s * d
    log(f'atlas: {s:.3f} of the width per metre, {len(items)} pieces')
    return s


def catmull(points, n):
    """n points on a Catmull-Rom curve through the control points (any dimension)."""
    p = np.asarray(points, float)
    p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    t = np.linspace(0, len(p) - 3 - 1e-9, n)
    i = t.astype(int)
    u = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3)


class Surface:
    """Ray casting against a mesh, to lay belts, plates, straps and collars onto a body or a finished garment."""
    def __init__(self, v, f):
        self.v, self.t = np.asarray(v, float), tri_faces(f)
        self.bvh = bvh_of(v, f)

    def out(self, o, d, far=0.6, default=None):
        """Outermost hit of the ray from o in direction d (cast from outside inwards)."""
        d = norm(d)
        o = np.asarray(o, float)
        loc = self.bvh.ray_cast(tuple(o + d * far), tuple(-d), far)[0]
        return np.array(loc) if loc is not None else (o if default is None else np.asarray(default, float))

    def near(self, p):
        loc, n, i, dist = self.bvh.find_nearest(tuple(p))
        return np.array(loc), np.array(n)

    def push_out(self, pts, gap=0.003, it=2):
        """Move points so that they are at least gap outside the surface."""
        pts = np.array(pts, float)
        for _ in range(it):
            for i, p in enumerate(pts):
                loc, n, _, _ = self.bvh.find_nearest(tuple(p))
                loc, n = np.array(loc), np.array(n)
                s = np.dot(p - loc, n)
                if s < gap:
                    pts[i] = p + n * (gap - s)
        return pts


def shell(P, N, thick, sink=0.001, sides='tblr'):
    """Turn a surface patch (rows, cols, 3) with normals N into a raised plate: the patch is lifted by `thick` (number or map) and gets a
    border row/column running down to the surface (sides: t = first row, b = last, l = first column, r = last)."""
    T = np.broadcast_to(np.asarray(thick, float), P.shape[:2])[..., None]
    top = P + N * T
    low = P - N * sink
    rows = []
    for m, src in ((top, None),):
        L, R = low[:, :1], low[:, -1:]
        body = np.concatenate(([L] if 'l' in sides else []) + [m] + ([R] if 'r' in sides else []), 1)
        lowb = np.concatenate(([L] if 'l' in sides else []) + [low] + ([R] if 'r' in sides else []), 1)
        rows = ([lowb[:1]] if 't' in sides else []) + [body] + ([lowb[-1:]] if 'b' in sides else [])
    return np.concatenate(rows, 0)


def grid_normals(P, wrap=False):
    f = grid_faces(P.shape[1], P.shape[0], wrap)
    return vertex_normals(P.reshape(-1, 3), f).reshape(P.shape)


def smooth_grid(P, it=2, k=0.5, wrap=False, fixed_rows=False):
    P = np.array(P, float)
    for _ in range(it):
        a = np.concatenate([P[:, -1:], P, P[:, :1]], 1) if wrap else np.concatenate([2 * P[:, :1] - P[:, 1:2], P, 2 * P[:, -1:] - P[:, -2:-1]], 1)
        h = (a[:, :-2] + a[:, 2:]) / 2
        b = np.concatenate([2 * P[:1] - P[1:2], P, 2 * P[-1:] - P[-2:-1]], 0)
        v = (b[:-2] + b[2:]) / 2
        Q = P + k * ((h + v) / 2 - P)
        if fixed_rows:
            Q[0], Q[-1] = P[0], P[-1]
        P = Q
    return P


def folds(x, y, specs, wrap=None):
    """Sculpted cloth folds as a height field. x, y = metric surface coordinates; every spec = (x0, y0, angle, length, width, height, bend):
    a soft asymmetric ridge along `angle` (0 = along +x), fading out at both ends, bent into an arc. wrap = period of x (sleeves).
    Neighbouring folds do not simply add up: the higher one wins, as in real cloth."""
    h = np.zeros(np.shape(x))
    for x0, y0, a, L, w, H, k in specs:
        dx, dy = x - x0, y - y0
        if wrap:
            dx = (dx + wrap / 2) % wrap - wrap / 2
        u, v_ = dx * math.cos(a) + dy * math.sin(a), -dx * math.sin(a) + dy * math.cos(a)
        v_ = v_ - k * (u * u / L - L * .08)
        t = np.clip(np.abs(u) / (L / 2), 0, 1)
        env = (1 - t * t) ** 1.5
        ww = w * (.6 + .4 * env)
        prof = np.where(v_ > 0, np.exp(-(v_ / ww) ** 2), np.exp(-(v_ / (ww * 1.8)) ** 2)) - .35 * np.exp(-((v_ - 1.7 * ww) / ww) ** 2)
        g = H * env * prof
        h = np.where(np.abs(g) > np.abs(h), g + .25 * h, h + .25 * g)
    return h


# ---- eyes and hair ---------------------------------------------------------------------------------------------------------
def eyeball(body, side, rows=9, seg=16, cover=1.65):
    """Own eyeball with corneal bulge looking along +Z -> (grid (rows, seg, 3), centre, radius, polar angles). uv: see eye_uv."""
    v = body.v[body.b.verts_of(f'helper-{side}-eye')]
    c = (v.max(0) + v.min(0)) / 2
    r = np.linalg.norm(v - c, axis=1).max() * .985
    th = np.r_[0.02, .17, .30, .42, .55, np.linspace(.75, cover, rows - 5)]
    an = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    G = np.array([[c + r * (1 + .055 * max(0, 1 - (t / .47) ** 2)) * V(math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t)) for a in an] for t in th])
    return G, c, r, th


def eye_uv(th, seg, cover=1.65):
    """Azimuthal layout: iris in the middle of the unit square, one extra column to close the ring."""
    an = np.linspace(0, 2 * math.pi, seg + 1)
    return np.array([[(.5 + .5 * t / cover * math.cos(a), .5 - .5 * t / cover * math.sin(a)) for a in an] for t in th])


def paint_eye(size, iris, cover=1.65, iris_r=.46, seed=1, pupil=.17, tired=.5):
    """Iris, limbal ring, veins and lid shadow for eye_uv. Returns colour and roughness. iris = (inner, outer) sRGB colours."""
    y, x = np.mgrid[0:size, 0:size]
    u, w = (x + .5) / size * 2 - 1, 1 - (y + .5) / size * 2
    t, a = np.hypot(u, w) * cover, np.arctan2(w, u)
    r = np.random.default_rng(seed)
    n1 = fbm(np.stack([np.cos(a) * 9, np.sin(a) * 9, t * 2.2], -1).reshape(-1, 3), 4, seed).reshape(t.shape)
    n2 = fbm(np.stack([np.cos(a) * 34, np.sin(a) * 34, t * 5], -1).reshape(-1, 3), 3, seed + 3).reshape(t.shape)
    k = t / iris_r
    fib = .55 + .9 * (n2 - .25) + .35 * (n1 - .5)
    col = lerp(np.array(iris[0]), np.array(iris[1]), smoothstep(.38, .75, k + (n1 - .5) * .35)[..., None]) * fib[..., None]
    col *= (1 - .72 * smoothstep(.80, 1.0, k))[..., None]                         # limbal ring
    col *= smoothstep(pupil * .85, pupil * 1.12, t + (n2 - .5) * .012)[..., None]
    scl = np.array([.70, .655, .615]) * (1 - .10 * (fbm(np.stack([u * 5, w * 5, u * 0], -1).reshape(-1, 3), 3, 8).reshape(t.shape))[..., None])
    im = Image.new('L', (size, size), 0)
    from PIL import ImageDraw
    d = ImageDraw.Draw(im)
    for i in range(46):                                                         # small veins from the corners
        s = 1 if i % 2 else -1
        p = np.array([s * r.uniform(.75, .98), r.normal(0, .28)])
        q = np.array([-s * .02, 0.0])
        for _ in range(int(r.integers(10, 24))):
            q = q * .8 + np.array([-s * .02, r.normal(0, .010)])
            p2 = p + q * .55
            if np.hypot(*p2) * cover < iris_r * 1.12:
                break
            d.line([tuple((p * [1, -1] * .5 + .5) * size), tuple((p2 * [1, -1] * .5 + .5) * size)], fill=int(r.uniform(60, 170)), width=max(1, size // 500))
            p = p2
    vein = blur(np.asarray(im, np.float32) / 255, size / 900)
    scl = lerp(scl, np.array([.62, .20, .16]), np.clip(vein * tired, 0, 1)[..., None])
    scl = lerp(scl, np.array([.70, .47, .40]), (smoothstep(.75, 1.15, np.abs(u) * cover) * .45)[..., None])
    e = smoothstep(.97, 1.05, k)[..., None]
    out = col * (1 - e) + scl * e
    out *= (1 - .45 * smoothstep(.12, .55, w * cover) - .15 * smoothstep(.25, .7, -w * cover))[..., None]        # shadow of the lids
    rough = lerp(.06, .16, smoothstep(.95, 1.1, k)).astype(np.float32)
    return np.clip(out, 0, 1).astype(np.float32), rough


def strand_card(w, h, count, rng_, root=.35, tip_from=.45, width=(1.0, 2.2), wave=.05, taper=.55, ss=2, root_fade=1.0, colour=((.10, .075, .06), (.22, .165, .125)), edge=.06):
    """One hair card texture (h, w, 4): single hairs from the root (top) to the tips, dark roots, thinning ends."""
    from PIL import ImageDraw
    W, H = w * ss, h * ss
    col = np.zeros((H, W, 3), np.float32)
    al = np.zeros((H, W), np.float32)
    order = np.sort(rng_.uniform(0, 1, count))
    n = 26
    for i, depth in enumerate(order):
        x0 = rng_.uniform(edge, 1 - edge)
        x1 = .5 + (x0 - .5) * rng_.uniform(taper, 1.0) + rng_.normal(0, .03)
        L = lerp(tip_from, 1.0, rng_.beta(2.2, 1.5))
        t = np.linspace(rng_.uniform(0, .16) * root_fade, 1, n)
        ph, fr = rng_.uniform(0, 6.28), rng_.uniform(2, 5)
        x = lerp(x0, x1, t ** 1.3) + wave * np.sin(ph + fr * t) * t
        pts = np.stack([np.clip(x, .01, .99) * W, t * L * H], 1)
        im = Image.new('L', (W, H), 0)
        d = ImageDraw.Draw(im)
        wd = rng_.uniform(*width) * ss
        for k in range(n - 1):
            d.line([tuple(pts[k]), tuple(pts[k + 1])], fill=255, width=max(1, int(round(wd * (1 - .7 * (k / n) ** 2) * min(1, .5 + k / 3)))))
        m = np.asarray(im, np.float32) / 255
        c = lerp(np.array(colour[0]), np.array(colour[1]), np.clip(rng_.normal(.5, .28), 0, 1)) * (.55 + .6 * depth)
        yy = np.linspace(0, 1, H)[:, None]
        shade = lerp(root, 1.0, smoothstep(0, .45, yy))
        col = col * (1 - m[..., None]) + (c[None, None] * shade[..., None]) * m[..., None]
        al = np.maximum(al, m)
    out = np.concatenate([col, al[..., None]], -1).reshape(h, ss, w, ss, 4).mean((1, 3))
    a = out[..., 3:]
    rgb = np.where(a > .02, out[..., :3] / np.maximum(a, .02), 0)
    return np.concatenate([push_pull(rgb, a[..., 0] > .25), a], -1)


def wiry(w, h, wisps, hairs, rng_, tones, amp=(.02, .06), freq=(.5, 1.5), length=(.45, 1.0), width=(1.0, 2.0), root=.60, ss=3):
    """Card texture (h, w, 4) of short wiry hair: `wisps` pointed tufts of `hairs` hairs each, with air between their tips. tones = [(share, dark, light)]."""
    from PIL import ImageDraw
    W, H = w * ss, h * ss
    col, al = np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32)
    yy, n = np.linspace(0, 1, H), 70
    t = np.linspace(0, 1, n)
    share = np.cumsum([q[0] for q in tones])
    T_ = [((j + .5) / wisps + rng_.normal(0, .25 / wisps), rng_.uniform(*length), rng_.normal(0, .5 / wisps), rng_.uniform(*amp), rng_.uniform(*freq), rng_.uniform(0, 6.3), rng_.uniform(0, 1)) for j in range(wisps)]
    jobs = sorted([(q[6] + rng_.normal(0, .3), q) for q in T_ for _ in range(hairs)], key=lambda q: q[0])
    for i, (_, (cx, wl, dr, am, f, ph, z)) in enumerate(jobs):
        depth = i / len(jobs)
        o = np.clip(rng_.normal(0, .55), -1.1, 1.1) / wisps
        L_ = wl * rng_.uniform(.70, 1.0)
        a = 2 * math.pi * f * t + ph + rng_.normal(0, .35)
        x = cx + o * (1 - .88 * t ** .8) + dr * t ** 1.5 + am * (np.sin(a) - math.sin(ph)) * smoothstep(0, .3, t)
        y = rng_.uniform(0, .10) * (1 - t) + t * L_
        pts = np.stack([np.clip(x, .02, .98) * W, np.clip(y, 0, 1) * H], 1)
        im = Image.new('L', (W, H), 0)
        d = ImageDraw.Draw(im)
        wd = rng_.uniform(*width) * ss
        for k in range(n - 1):
            d.line([tuple(pts[k]), tuple(pts[k + 1])], fill=255, width=max(1, int(round(wd * (1 - .65 * t[k] ** 2)))))
        m = np.asarray(im, np.float32) / 255
        _, c0, c1 = tones[int(np.searchsorted(share, rng_.uniform(0, share[-1])))]
        lit = np.interp(yy, y, .5 + .5 * np.cos(a))
        c = lerp(np.array(c0), np.array(c1), np.clip(rng_.normal(.5, .28), 0, 1)) * (.62 + .48 * depth)
        sh = lerp(root, 1.0, smoothstep(0, .35, yy)) * (.72 + .40 * lit)
        col = col * (1 - m[..., None]) + (c[None, None] * sh[:, None, None]) * m[..., None]
        al = np.maximum(al, m)
    out = np.concatenate([col, al[..., None]], -1).reshape(h, ss, w, ss, 4).mean((1, 3))
    a = out[..., 3:]
    rgb = np.where(a > .02, out[..., :3] / np.maximum(a, .02), 0)
    return np.concatenate([push_pull(rgb, a[..., 0] > .25), a], -1)


def grow_hair(surface, roots, flow, length, lift, width, segs=5, gravity=.0, rng_=None, twist=.12, end_curl=0.0, min_gap=.002):
    """Hair cards that follow a flow field over the scalp. roots (n, 3); flow(p, n, t) -> direction; length, lift, width per card.
    Returns a list of (centre line (segs+1, 3), side vectors, normals)."""
    out = []
    for i, p in enumerate(roots):
        L, h, w = length[i], lift[i], width[i]
        q, n = surface.near(p)
        pts, sides, nrms = [], [], []
        st = L / segs
        cur, prev = q + n * min_gap, None
        tw = rng_.normal(0, twist) if rng_ is not None else 0
        for k in range(segs + 1):
            t = k / segs
            s, n = surface.near(cur)
            gap = min_gap + h * (1 - (1 - min(t * 2.2, 1)) ** 2)
            d_ = np.dot(cur - s, n)
            if d_ < gap or t < .7:
                cur = s + n * (gap if t < .7 else max(d_, gap))
            f = norm(flow(cur, n, t) + V(0, -gravity * t, 0))
            f = norm(f - n * np.dot(f, n) * (.9 if t < .7 else .4))
            if prev is not None:
                f = norm(prev * .45 + f * .55)
            sd = norm(np.cross(n, f))
            sd = norm(sd * math.cos(tw * (1 + t)) + n * math.sin(tw * (1 + t)))
            pts.append(cur.copy())
            sides.append(sd * w * (1 - .35 * t ** 2))
            nrms.append(n.copy())
            prev = f
            cur = cur + f * st
        out.append((np.array(pts), np.array(sides), np.array(nrms)))
    return out


def cards_part(name, material, cards, rects, weights, bow=.18):
    """Cards of grow_hair -> Part. rects[i] = (x, y, w, h) cell of the hair atlas; every card is a shallow roof of 3 columns or a flat strip."""
    pos, nrm, uv, tris, off = [], [], [], [], 0
    for (p, s, n), (x, y, w, h) in zip(cards, rects):
        m = len(p)
        t = np.linspace(0, 1, m)
        for c, u in ((-.5, 0.0), (.5, 1.0)):
            pos.append(p + s * c)
            nrm.append(norm(n + norm(s) * c * 2 * bow))
            uv.append(np.stack([np.full(m, x + w * u), y + h * t], 1))
        for k in range(m - 1):
            a, b = off + k, off + m + k
            tris += [[a, a + 1, b + 1], [a, b + 1, b]]
        off += 2 * m
    pos = np.concatenate(pos)
    w = weights if isinstance(weights, np.ndarray) else np.zeros((len(pos), 1))
    return Part(name, material, pos, np.concatenate(nrm), np.concatenate(uv), tris, np.repeat(w[:1], len(pos), 0) if len(w) != len(pos) else w)


def decimate_part(p, ratio, protect=None, keep=1.0):
    """Fewer triangles, UVs kept. protect = weight 0..1 per vertex (1 = stays dense). Weights, morphs, normals and extra per-vertex
    attributes (mhuv) come from the nearest point of the original. If the part has .piece (UV islands) it is kept."""
    if hasattr(p, 'piece'):                       # islands that are not packed yet overlap in UV space: hold them apart meanwhile
        span = float(np.ceil(np.ptp(p.uv[:, 0]))) + 2
        q = Part(p.name, p.material, p.pos, p.nrm, p.uv + np.c_[p.piece * span, p.piece * 0], p.tris, p.w, p.morphs)
        lo = p.uv[:, 0].min() - 1
        q = decimate_part(q, ratio, protect, keep)
        q.piece = np.floor((q.uv[:, 0] - lo) / span).astype(int)
        q.uv[:, 0] -= q.piece * span
        return q
    b = bl()
    key = np.round(p.pos, 6)
    u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    f = inv[p.tris]
    good = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    f, ft = f[good], p.tris[good]
    me = b.data.meshes.new('d')
    me.from_pydata([tuple(x) for x in u], [], [tuple(map(int, t)) for t in f])
    la = me.uv_layers.new(name='uv')
    la.data.foreach_set('uv', p.uv[ft.ravel()].astype(np.float32).ravel())
    ob = b.data.objects.new('d', me)
    b.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = ratio
    if protect is not None:
        g = ob.vertex_groups.new(name='p')
        for i, w in enumerate(np.asarray(protect)[first]):
            g.add([i], float(1 - w), 'REPLACE')
        m.vertex_group, m.vertex_group_factor = 'p', keep
    dg = b.context.evaluated_depsgraph_get()
    e = ob.evaluated_get(dg).to_mesh()
    v = np.empty(len(e.vertices) * 3, np.float32)
    e.vertices.foreach_get('co', v)
    v = v.reshape(-1, 3).astype(float)
    e.calc_loop_triangles()
    lt = np.empty(len(e.loop_triangles) * 3, np.int32)
    e.loop_triangles.foreach_get('loops', lt)
    lv = np.empty(len(e.loops), np.int32)
    e.loops.foreach_get('vertex_index', lv)
    luv = np.empty(len(e.loops) * 2, np.float32)
    e.uv_layers[0].data.foreach_get('uv', luv)
    luv = luv.reshape(-1, 2)
    b.data.objects.remove(ob)
    uvq, ui = np.unique(np.round(luv, 5), axis=0, return_inverse=True)
    q = Part.from_faces(p.name, p.material, v, lv[lt].reshape(-1, 3), ui.reshape(-1)[lt].reshape(-1, 3), uvq.astype(float), np.zeros((len(v), 1)))
    bvh = bvh_of(p.pos, p.tris)
    idx, bc = np.zeros((len(q.pos), 3), int), np.zeros((len(q.pos), 3))
    for i, x in enumerate(q.pos):
        loc, _, fi, _ = bvh.find_nearest(tuple(x))
        idx[i] = p.tris[fi]
        bc[i] = barycentric(np.array(loc), *p.pos[idx[i]])
    tr = lambda a: np.einsum('ij,ijk->ik', bc, a[idx])
    q.w, q.nrm = tr(p.w).astype(np.float32), norm(tr(p.nrm))
    q.morphs = {k: tr(d) for k, d in p.morphs.items()}
    return q


def scratches(size=1024, count=900, seed=3, length=(.02, .16)):
    """Tiling scratch texture 0..1 (h, w, 1)."""
    from PIL import ImageDraw
    r = np.random.default_rng(seed)
    im = Image.new('F', (size, size), 0)
    acc = np.zeros((size, size), np.float32)
    for k in range(6):
        im = Image.new('L', (size, size), 0)
        d = ImageDraw.Draw(im)
        for _ in range(count // 6):
            x, y, a, L = r.uniform(0, size), r.uniform(0, size), r.normal(.5, .9), r.uniform(*length) * size
            for ox in (0, size, -size):
                d.line([x + ox, y, x + ox + math.cos(a) * L, y + math.sin(a) * L], fill=int(r.uniform(40, 255)), width=1)
        acc = np.maximum(acc, np.asarray(im, np.float32) / 255 * r.uniform(.4, 1))
    return acc[..., None]


# ---- real strands: hair and beard, second generation ------------------------------------------------------------------------
# Use:  LANES = {'dense': dict(cell=(0, 0, .125, .66), clumps=6, hairs=26, ...), ...}
#       maps = cached('x_hair', [json bytes / key], lambda: hair_lanes(LANES, 2048))                 real curves, rendered once (about a minute)
#       colour, strand = hair_paint(maps, [(share, dark, light), ...], size=1024)                    RGBA and data picture
#       cards = grow_locks(surface, roots, flow, length, lift, width, layer=.3, ...)                 one call per layer, inside first
#       part = hair_cards('cards', 'hair', cards, rects, weights)                                    rects = lane_rect(LANES['dense']['cell'], rng)
#       material: dict(color=colour, normal=strand, alphaMode='MASK', alphaCutoff=.38, doubleSided=True, extras={'hair': 2, 'layers': [...]})
# With extras.hair = 2 realMaterials.js reads the `normal` picture as strand data (R direction, G light that reaches the hair, B id), takes
# the vertex attribute _HAIR (root..tip, depth in the volume, id, grey share), and draws a soft edge in a second pass.
# extras.layers = running number of triangles after each layer (inside first): weaker tiers draw only the first ones.
def hair_strands(rng_, clumps=6, hairs=24, stray=4, length=(.7, 1.0), tight=.75, spread=.55, curl=0.0, turns=1.5, frizz=.02, drift=.25, width=(.9, 1.6), wave=.03, depth=.35, edge=.08, root=.03, n=40):
    """Strands of one lane as (n, 4) points: x 0..1 across, y 0..1 from root to tip, z depth, r radius (in 1/1000 of a lane width; see hair_lanes)."""
    t = np.linspace(0, 1, n)
    out = []
    for c in range(clumps + stray):
        lone = c >= clumps
        x0 = rng_.uniform(edge, 1 - edge) if lone else (c + .5) / clumps + rng_.normal(0, .22 / clumps)
        L, z0, dr = rng_.uniform(*length) * (1.0 if not lone else rng_.uniform(.7, 1.0)), rng_.uniform(-1, 1) * depth * (1 if not lone else 1.3), rng_.normal(0, drift) / max(clumps, 3) * 1.6
        ph, tu, cu = rng_.uniform(0, 6.283), turns * rng_.uniform(.8, 1.2), curl * rng_.uniform(.7, 1.25)
        grow = smoothstep(.0, .35, t)
        wv, wp = wave * rng_.uniform(.4, 1.2), rng_.uniform(0, 6.283)
        cx = x0 + dr * t ** 1.5 + cu * np.sin(2 * math.pi * tu * t + ph) * grow + wv * np.sin(2.2 * math.pi * t * rng_.uniform(.5, 1.1) + wp) * t
        cz = z0 + cu * np.cos(2 * math.pi * tu * t + ph) * grow
        for h in range(1 if lone else max(3, int(hairs * rng_.uniform(.7, 1.3)))):
            a, r_ = rng_.uniform(0, 6.283), math.sqrt(rng_.uniform(0, 1)) * spread / max(clumps, 1)
            hold = 1 - tight * smoothstep(.0, .85, t) * rng_.uniform(.75, 1.05)
            f1, f2 = rng_.uniform(1.5, 5), rng_.uniform(5, 13)
            fz = frizz * (np.sin(f1 * 2 * math.pi * t + rng_.uniform(0, 6.3)) + .35 * np.sin(f2 * 2 * math.pi * t + rng_.uniform(0, 6.3))) * smoothstep(0, .5, t) / max(clumps, 2) * 2.5
            Lh = L * (1 - rng_.beta(1.3, 3.2) * .55)
            x = cx + (0 if lone else math.cos(a) * r_ * hold) + fz
            z = cz + (0 if lone else math.sin(a) * r_ * hold * 1.4)
            y0 = rng_.uniform(0, root)
            wd = rng_.uniform(*width) * np.interp(t, [0, .06, .6, 1], [.7, 1, .85, .18])
            for sg in (1, -1):                               # hairs that would leave the lane bend back instead of being cut
                over = (sg * (x - .5)).max() - .475
                if over > 0:
                    x = x - sg * over * np.minimum(t / max(t[int(np.argmax(sg * x))], .15), 1) ** .8
            out.append(np.stack([np.clip(x, .015, .985), y0 + t * (Lh - y0), z, wd], 1))
    return out


def hair_lanes(lanes, size=2048, samples=48, seed=5, pad=.004):
    """Render the strands of every lane as real curves. lanes = {name: dict(cell=(x, y, w, h) in 0..1 of the atlas, arguments of hair_strands)}.
    Returns maps (size, size): a coverage, t root..tip, tone id per hair, z depth, dx dy direction (dy > 0 towards the tip), ao open sky."""
    b = bl_reset()
    sc = b.context.scene
    r_ = np.random.default_rng(seed)
    P_, N_, ID, TT, DR = [], [], [], [], []
    for name, spec in lanes.items():
        spec = dict(spec)
        x, y, w, h = spec.pop('cell')
        x, w, y, h = x + pad, w - 2 * pad, y + pad * .5, h - pad
        for q in hair_strands(r_, **spec):
            p = np.stack([x + q[:, 0] * w, 1 - (y + q[:, 1] * h), q[:, 2] * w], 1)
            P_.append(np.c_[p, q[:, 3] * w / 160])
            d = norm(np.gradient(p, axis=0))
            DR.append(d)
            N_.append(len(p))
            ID.append(r_.uniform())
            TT.append(np.linspace(0, 1, len(p)) * np.clip(q[-1, 1], 0, 1))
    hc = b.data.hair_curves.new('h')
    hc.add_curves(N_)
    P_, DR = np.concatenate(P_), np.concatenate(DR)
    hc.attributes['position'].data.foreach_set('vector', P_[:, :3].astype(np.float32).ravel())
    zz = P_[:, 2]
    zn = (zz - zz.min()) / max(np.ptp(zz), 1e-9)
    for nm, dom, dat in (('radius', 'POINT', P_[:, 3]), ('hid', 'CURVE', ID), ('ht', 'POINT', np.concatenate(TT)), ('hz', 'POINT', zn), ('hdx', 'POINT', DR[:, 0] * .5 + .5), ('hdy', 'POINT', -DR[:, 1] * .5 + .5)):
        at = hc.attributes.get(nm) or hc.attributes.new(nm, 'FLOAT', dom)
        at.data.foreach_set('value', np.asarray(dat, np.float32))
    ob = b.data.objects.new('h', hc)
    sc.collection.objects.link(ob)
    cam = b.data.cameras.new('c')
    cam.type, cam.ortho_scale = 'ORTHO', 1.0
    co = b.data.objects.new('c', cam)
    co.location = (.5, .5, 3)
    sc.collection.objects.link(co)
    sc.camera = co
    sc.render.engine = 'CYCLES'
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces, sc.cycles.pixel_filter_type, sc.cycles.filter_width = samples, False, 0, 'BLACKMAN_HARRIS', 1.3
    sc.cycles_curves.shape = 'RIBBONS'
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.view_settings.view_transform = 'Raw'
    sc.render.image_settings.file_format, sc.render.image_settings.color_mode, sc.render.image_settings.color_depth = 'OPEN_EXR', 'RGBA', '32'
    mt = b.data.materials.new('m')
    mt.use_nodes = True
    nt = mt.node_tree
    nt.nodes.clear()
    em, ou, cb = nt.nodes.new('ShaderNodeEmission'), nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(cb.outputs[0], em.inputs[0])
    nt.links.new(em.outputs[0], ou.inputs[0])
    hc.materials.append(mt)
    at = {}
    for nm in ('ht', 'hid', 'hz', 'hdx', 'hdy'):
        at[nm] = nt.nodes.new('ShaderNodeAttribute')
        at[nm].attribute_name = nm
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value, ao.samples = .05, 2
    res = []
    for k, src in enumerate(((at['ht'].outputs['Fac'], at['hid'].outputs['Fac'], at['hz'].outputs['Fac']), (at['hdx'].outputs['Fac'], at['hdy'].outputs['Fac'], ao.outputs['AO']))):
        for i, o in enumerate(src):
            nt.links.new(o, cb.inputs[i])
        f = os.path.join(tempfile.mkdtemp(), f'hair{k}.exr')
        sc.render.filepath = f
        b.ops.render.render(write_still=True)
        im = b.data.images.load(f)
        im.colorspace_settings.name = 'Non-Color'
        px = np.empty(size * size * 4, np.float32)
        im.pixels.foreach_get(px)
        res.append(px.reshape(size, size, 4)[::-1].copy())
        os.remove(f)
    a = np.clip(res[0][..., 3], 0, 1)
    un = lambda r, i: np.where(a > .004, r[..., i] / np.maximum(a, .004), 0).astype(np.float32)
    return {'a': a, 't': un(res[0], 0), 'tone': un(res[0], 1), 'z': un(res[0], 2), 'dx': un(res[1], 0) * 2 - 1, 'dy': un(res[1], 1) * 2 - 1, 'ao': un(res[1], 2)}


def hair_paint(maps, tones, size=1024, root=.55, deep=.65, gain=1.25, vary=.5):
    """Maps of hair_lanes -> (colour RGBA, strand picture RGB). tones = [(share, dark, light), ...]; root = brightness at the roots,
    deep = how dark the covered hairs get, gain = coverage boost against thinning in small mip levels."""
    a = maps['a']
    share = np.cumsum([q[0] for q in tones])
    share = share / share[-1]
    k = maps['tone']
    pick = np.searchsorted(share, np.clip(k, 0, .9999)).clip(0, len(tones) - 1)
    inner = np.modf(k * 37.77)[0]                                 # a second random number from the same id
    col = np.zeros((*a.shape, 3), np.float32)
    for i, (_, c0, c1) in enumerate(tones):
        col += (pick == i)[..., None] * lerp(np.array(c0), np.array(c1), np.clip(.5 + (inner[..., None] - .5) * 2 * vary, 0, 1))
    open_ = np.clip(maps['ao'], 0, 1) ** .8
    col = col * (lerp(root, 1.0, smoothstep(.0, .35, maps['t'])) * lerp(1 - deep, 1.0, open_))[..., None]
    ok = a > .30
    q = max(1, a.shape[0] // size)
    dn = lambda m: m.reshape(size, q, size, q, *m.shape[2:]).mean((1, 3)) if q > 1 else m
    rgb = push_pull(col.astype(np.float32), ok)                   # colour bleeds into the empty texels
    ang = maps['dx'] / np.maximum(np.hypot(maps['dx'], maps['dy']), 1e-4)
    strand = push_pull(np.stack([ang * .5 + .5, open_, k], -1).astype(np.float32), ok)
    al = np.clip(dn(a) * gain, 0, 1)
    return np.concatenate([dn(rgb), al[..., None]], -1), dn(strand)


def lane_rect(cell, rng_=None, pad=.004, part=(0, 1)):
    """Rectangle of a lane for hair_cards, mirrored at random; part = share of the length to use (short cards take the tips)."""
    x, y, w, h = cell
    x, w = x + pad, w - 2 * pad
    if rng_ is not None and rng_.random() < .5:
        x, w = x + w, -w
    return x, y + pad * .5 + (h - pad) * part[0], w, (h - pad) * (part[1] - part[0])


def grow_locks(surface, roots, flow, length, lift, width, layer=.5, segs=6, rng_=None, roll=.12, stand=.35, sag=0.0, gap=.0015, free=.72, taper=.3, noise=.0, grey=0.0, lift_at=.45):
    """Locks of hair along a flow field, for hair_cards(). length, lift, width: per lock. They leave the skin at the root (`stand` = how steeply),
    reach their height at `lift_at`, and lie down again or stay up. layer = 0 scalp .. 1 outermost (how much light gets there).
    free = share of the length that is held off the surface; behind it the lock follows its own momentum, sag pulls it down."""
    out = []
    arr = lambda x: np.broadcast_to(np.asarray(x, float), (len(roots),))
    length, lift, width, layer, grey = arr(length), arr(lift), arr(width), arr(layer), arr(grey)
    for i, p in enumerate(roots):
        cur, n = surface.near(p)
        cur = cur + n * gap * .3
        st, prev, ro, hd = length[i] / segs, None, rng_.normal(0, roll) if rng_ is not None else 0, rng_.normal(0, noise) if rng_ is not None else 0
        P_, S_, N_ = [], [], []
        for k in range(segs + 1):
            t = k / segs
            s, n = surface.near(cur)
            h = np.dot(cur - s, n)
            want = gap + lift[i] * (smoothstep(-.25, lift_at, t) - smoothstep(-.25, lift_at, 0)) / (1 - smoothstep(-.25, lift_at, 0))
            if t <= free or h < gap:
                cur = s + n * (want if t <= free else max(gap, h))
            f = norm(np.asarray(flow(cur, n, t), float) + V(0, -sag * t * t, 0))
            f = f - n * np.dot(f, n) * (1 if t <= free else .5)
            f = norm(f + np.cross(n, f) * hd * t)
            f = norm(f + n * stand * (1 - t) ** 3)
            if prev is not None:
                f = norm(prev * .5 + f * .5)
            sd = norm(np.cross(n, f))
            a = ro * (1 + t)
            sd = sd * math.cos(a) + n * math.sin(a)
            P_.append(cur.copy())
            S_.append(sd * width[i] * (1 - taper * t ** 2))
            N_.append(n.copy())
            prev = f
            cur = cur + f * st
        out.append(dict(p=np.array(P_), s=np.array(S_), n=np.array(N_), layer=float(layer[i]), id=float(rng_.random()) if rng_ is not None else .5, grey=float(grey[i])))
    return out


def hair_cards(name, material, locks, rects, weights, cols=3, bow=.16, round_=.8, crown=None):
    """Locks -> Part with the _HAIR attribute. Cards are `cols` points wide and arched (bow = height of the arch / width); the normals fan out
    by round_ so that light runs around a lock. A lock with 'from': .4 counts as cut out of longer hair: no thinned, dark roots (brows, wisps). crown = Surface or None: normals lean on the head below, so all cards shade as one volume."""
    pos, nrm, uv, tris, hair, off = [], [], [], [], [], 0
    for L, (x, y, w, h) in zip(locks, rects):
        p, s, n = L['p'], L['s'], L['n']
        m = len(p)
        t = np.linspace(0, 1, m)
        wd = np.linalg.norm(s, axis=1)
        up = norm(np.cross(norm(np.gradient(p, axis=0)), norm(s)))
        up = np.where((up * n).sum(1, keepdims=True) < 0, -up, up)
        for c in np.linspace(-.5, .5, cols):
            pos.append(p + s * c + up * (bow * wd * (1 - 4 * c * c) if cols > 2 else 0 * wd)[:, None])
            nrm.append(norm(n + norm(s) * c * 2 * round_))
            uv.append(np.stack([np.full(m, x + w * (c + .5)), y + h * t], 1))
            hair.append(np.stack([lerp(L.get('from', 0), 1, t), np.full(m, L['layer']), np.full(m, L['id']), np.full(m, L['grey'])], 1))
        for c in range(cols - 1):
            for k in range(m - 1):
                a, b = off + c * m + k, off + (c + 1) * m + k
                tris += [[a, a + 1, b + 1], [a, b + 1, b]]
        off += cols * m
    pos = np.concatenate(pos)
    q = Part(name, material, pos, np.concatenate(nrm), np.concatenate(uv), tris, np.repeat(np.asarray(weights)[:1], len(pos), 0))
    q.hair = np.concatenate(hair)
    return q


def thin_open(p, ratio, protect=None, keep=1.0):
    """decimate_part() with the mouth held open: closed lips touch, and a point of the lower lip would be joined to the upper one (a flap across the open mouth)."""
    if 'mouthOpen' not in (p.morphs or {}):
        return decimate_part(p, ratio, protect, keep)
    rest = p.pos.copy()
    p.pos = rest + p.morphs['mouthOpen']
    p.morphs = {**p.morphs, '_rest': rest - p.pos}
    q = decimate_part(p, ratio, protect, keep)
    q.pos = q.pos + q.morphs.pop('_rest')
    return q


def lip_line(body, mouth_f, head_f):
    """Where the lips meet: middle, half width and depth z(|x|) of that line."""
    rim = np.intersect1d(body.f[mouth_f], body.f[head_f])
    q = body.v[rim]
    k = np.polyfit(np.abs(q[:, 0]), q[:, 2], 3)
    half = np.abs(q[:, 0]).max()
    return q.mean(0), half, lambda x: np.polyval(k, np.minimum(np.abs(x), half))


def mouth_lining(p, body, mouth_f, head_f, scale=1.0, fine=False):
    """Of the lining of the mouth (a Part with all its faces and morphs) only the inner side of the lips stays, in its full shape; everything behind
    it is the dark hollow of mouth_parts(). A thinned lining runs right across the open mouth, in front of the teeth."""
    c, half, zl = lip_line(body, mouth_f, head_f)
    near = p.pos[:, 2] > zl(p.pos[:, 0]) - .0085 * scale
    tr = p.tris[near[p.tris].all(1)]
    used, inv = np.unique(tr, return_inverse=True)
    q = Part(p.name, p.material, p.pos[used], p.nrm[used], p.uv[used], inv.reshape(-1, 3), p.w[used], {k: d[used] for k, d in p.morphs.items()})
    if fine or len(q.tris) < 60:
        return q
    k = np.clip((q.pos[:, 2] - zl(q.pos[:, 0])) / (.0085 * scale) + 1, 0, 1)
    return thin_open(q, .52, np.maximum(k, boundary(q.tris, len(q.pos)).astype(float)))


def mouth_parts(body, rig, mouth_f, head_f, delta, teeth, tongue, scale=1.0, fine=False, material='skin', drops=(.0036, .0016), lift=.0035, sack=1.28, hide=0.0):
    """Two bows of teeth, a tongue and a dark hollow behind the closed lips, moving with the jaw of the morphs. teeth, tongue: cells (x, y, w, h) of the
    skin atlas, painted by paint_mouth(). delta = {morph: offsets of all body vertices}. Returns Parts with .zone = teethU, teethL, tongue, hollow.
    The teeth follow the inner side of the lips (2 mm behind it); use mouth_lining() for the lining, else it hangs in front of them."""
    HS_, out = scale, []
    c, half, zl = lip_line(body, mouth_f, head_f)
    low = np.unique(body.f[base().faces_of('helper-lower-teeth')])
    jaw = {k: d[low].mean(0) for k, d in delta.items()}
    inner = body.v[np.setdiff1d(body.f[mouth_f], body.f[head_f])]
    u_ = np.linspace(-1, 1, 17 if fine else 11)
    wide = half * .94
    for nm, sg_ in (('teethU', 1), ('teethL', -1)):
        # inner side of the lip in front of this row: its foremost points between 2 and 9 mm above (below) the line of the lips
        band = inner[(sg_ * (inner[:, 1] - c[1]) > .0015 * HS_) & (sg_ * (inner[:, 1] - c[1]) < .0095 * HS_) & (inner[:, 2] > zl(inner[:, 0]) - .012 * HS_)]
        zs = []
        for x_ in np.linspace(0, wide, 7):
            near = band[np.abs(np.abs(band[:, 0]) - x_) < .0045 * HS_]
            zs.append(np.quantile(near[:, 2], .15) if len(near) else zl(x_) - .005 * HS_)
        k = np.polyfit(np.linspace(0, 1, 7) ** 2, zs, 1)
        k[0] = min(k[0], -.010 * HS_)
        bow = [(u * wide, k[1] + k[0] * u * u - (.0020 if sg_ > 0 else .0034) * HS_ - .0015 * HS_ * abs(u) ** 6) for u in u_]
        drop = drops[0 if sg_ > 0 else 1] * HS_                    # the upper row shows a little under the lip, the lower one hardly above it
        G = np.array([[V(x_, c[1] - drop + sg_ * h_ * HS_ + .0014 * HS_ * sg_ * abs(u) ** 2, z_ - b_ * HS_) for u, (x_, z_) in zip(u_, bow)] for h_, b_ in ((.0125, .0030), (.0060, .0002), (-.0003, .0008))])
        vv, uu = np.meshgrid([.02, .5, .98], (u_ + 1) / 2, indexing='ij')
        p = grid_part(nm, material, G, w=rig.one(G.shape[0] * G.shape[1], 'head'), uv=np.stack([uu * teeth[2] + teeth[0], vv * teeth[3] + teeth[1]], -1))
        if p.nrm[:, 2].mean() < 0:
            p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
        # hide: lips that do not quite close would show a white line. At rest the rows stand further apart, an opening mouth brings them together
        come = {k_: V(0, -sg_ * hide * HS_ * q_, 0) for k_, q_ in (('mouthOpen', 1), ('mouthWide', 1), ('mouthRound', .6), ('fear', .5), ('smile', .4)) if k_ in jaw} if hide else {}
        p.pos = p.pos + V(0, sg_ * hide * HS_, 0)
        p.morphs = {k_: np.tile((jaw[k_] if sg_ < 0 else V(0, 0, 0)) + come.get(k_, V(0, 0, 0)), (len(p.pos), 1)) for k_ in (jaw if sg_ < 0 else come)}
        p.zone = nm
        out.append(p)
    front = out[0].pos[:, 2].max()
    n_ = (6, 10) if fine else (5, 8)
    th, al = np.meshgrid(np.linspace(.06, math.pi - .06, n_[0]), np.linspace(0, 2 * math.pi, n_[1], endpoint=False), indexing='ij')
    G = np.stack([np.sin(th) ** .7 * np.cos(al) * .0180, np.sin(th) * np.sin(al) * .0050 - .0100 + lift, -.026 - .018 * np.cos(th)], -1) * HS_ + V(c[0], c[1], front)
    uu, vv = np.meshgrid(np.linspace(0, 1, n_[1] + 1), np.linspace(0, 1, n_[0]))
    p = grid_part('tongue', material, G, wrap=True, w=rig.one(G.shape[0] * G.shape[1], 'head'), uv=np.stack([(.14 + .86 * uu) * tongue[2] + tongue[0], vv * tongue[3] + tongue[1]], -1))
    if np.einsum('ij,ij->', p.nrm, p.pos - p.pos.mean(0)) < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    p.morphs = {k_: np.tile(d * .75, (len(p.pos), 1)) for k_, d in jaw.items()}
    p.zone = 'tongue'
    out.append(p)
    # the hollow: a sack open to the front, its rim inside the flesh of the lips; the lower half goes with the jaw
    m = 20 if fine else 14
    al = np.linspace(0, 2 * math.pi, m, endpoint=False)
    G, D = [], []
    for back, size in ((0, 1.0), (.014, 1.0), (.032, .82), (.046, .45), (.050, .05)):
        x_, up = np.cos(al) * half * sack * size, np.sin(al)
        y_ = c[1] + np.where(up > 0, up * .0150, up * .0125) * HS_ * size - .001 * HS_
        G.append(np.stack([x_, y_, zl(x_) * (size == 1) + zl(0) * (size < 1) - (np.where(up > 0, .006, .009) * np.abs(up) ** .5 + .002 + .0026 * np.abs(np.cos(al)) ** 6 + back) * HS_], 1))
        D.append(smoothstep(.15, -.55, up))
    G, D = np.array(G), np.array(D).ravel()
    at = np.array([tongue[0] + tongue[2] * .05, tongue[1] + tongue[3] * .5])
    p = grid_part('hollow', material, G, wrap=True, w=rig.one(G.shape[0] * G.shape[1], 'head'), uv=np.tile(at, (G.shape[0], m + 1, 1)))
    if np.einsum('ij,ij->', p.nrm, p.pos - p.pos.mean(0)) > 0:       # seen from inside
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    d_ = np.linalg.norm(p.pos[:, None] - G.reshape(-1, 3)[None], axis=2).argmin(1)
    p.morphs = {k_: d * (.96 * D[d_])[:, None] for k_, d in jaw.items()}
    p.zone = 'hollow'
    return out + [p]


def paint_mouth(size, teeth, tongue, tooth=(.70, .645, .55), gum=(.42, .17, .15), flesh=(.42, .185, .165)):
    """Colours for mouth_parts(): yields (slice of the atlas, colour). Roughness .38, occlusion .5 suit them."""
    for cell, kind in ((teeth, 't'), (tongue, 'g')):
        x0, y0, w, h = [int(round(q * size)) for q in cell]
        a, b = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
        if kind == 't':                                               # b = 0 at the gum .. 1 at the biting edge
            q = np.abs(a - .5) * 2                                     # broad front teeth, narrower ones towards the corners
            n = np.interp(q, [0, .20, .36, .54, .70, .85, 1], [0, 1, 2, 3, 4, 5, 6])
            gap = np.abs(np.mod(n, 1) - .5) * 2
            g = smoothstep(.46, .34, b + .12 * gap ** 3)
            c = lerp(np.array(tooth), np.array(tooth) * .60, (gap ** 16)[..., None]) * (.80 + .24 * b[..., None]) * (1 - .10 * np.mod(n * .37 + .2, 1) * (n > 2))[..., None]
            c = lerp(c, np.array(gum), g[..., None]) * (1 - .60 * q[..., None] ** 1.5)
        else:                                                         # the first tenth of the cell is the dark of the hollow
            c = np.array(flesh) * (.75 + .5 * fbm(np.stack([a * 14, b * 14, a * 0], -1).reshape(-1, 3), 3, 4).reshape(h, w))[..., None]
            c = np.where(a[..., None] < .11, np.array((.200, .062, .052)), c)
        yield np.s_[y0:y0 + h, x0:x0 + w], c
