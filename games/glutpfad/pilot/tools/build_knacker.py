#!/usr/bin/env python3
"""Knochenknacker, chieftain of the Fahlwichte -> pilot/assets/knacker.glb and, with `ultra`, the denser meshes for pilot/assets/ultra/knacker.glb.
     <venv>/bin/python -I -B build_knacker.py [ultra] [fast] [geo [view ...]] [out.glb]        fast = small textures, geo = clay pictures of the geometry

No scan and no human body: a heap of cold ash has crept into the broken crockery of a whole village. The trunk is a storage jar, the arms are
jugs, the shins chimney pots, the head is a jug that broke across, and the jagged break is his mouth. Everything is modelled here as a
distance field: vessels turned on a wheel -> broken along long cracks, some shards missing -> surface net -> light game mesh with baked relief. Some plates are parts of their own on the joints loose1..loose5: the runtime (foes.js)
throws them off when his health sinks. What lies under them and in the cracks is painted as light in three steps, one per colour channel of
the emissive picture (R always, G from two thirds, B from one third of his health), read by realMaterials.js (material extras `stages`).
Gear: torn-out street lamp, cooking pot with dead candles as a crown, lamp shades on the shoulder, stolen lanterns, pots and snuffers.
Materials: leather_clay (body and face), cloth_rags, metal_gear, glow_eyes."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *
from foe_gear import Gear, tube, lathe, paint_gear

ULTRA, FAST, GEO = 'ultra' in sys.argv, 'fast' in sys.argv, 'geo' in sys.argv
OUT = os.path.join(GAME, 'pilot/assets/ultra/knacker.glb' if ULTRA else 'pilot/assets/knacker.glb')
TMP = os.path.join(SCRATCH, 'knacker') + '/'
os.makedirs(TMP, exist_ok=True)
STEP = .0085 if FAST and GEO else .0056                        # cell of the surface net (m)

# ==== skeleton: his own, arms in the bind pose a little away from the body =================================================================
SRC = json.load(open(os.path.join(TOOLS, 'rig-haeuptling.json')))
LEAN = math.radians(24)


class Rig(GameRig):
    """The game's joints for a body that is not human: bind = rest, only the arms are lifted by LEAN."""
    def __init__(self, rest):
        self.src, self.names, self.parent, self.J, self.R, self.P, self.chains, self.sockets, self.drop = SRC, [], {}, {}, {}, {}, [], [], 0.0
        self.body = None
        par = {b['name']: b['parent'] for b in SRC['bones']}
        for b in SRC['bones']:
            n = b['name']
            if n not in rest:
                continue
            s = 1 if n.endswith('L') else -1
            arm = n[:-1] in ('upperArm', 'foreArm', 'hand') or n.startswith('w_')
            if n.startswith('w_'):
                s = -1
            R = rot_axis(V(0, 0, 1), -s * LEAN) if arm else np.eye(3)              # bind -> rest
            a = V(*rest['upperArmL' if s > 0 else 'upperArmR'])
            J = a + R.T @ (V(*rest[n]) - a) if arm else V(*rest[n])
            self._add(n, par[n], J, R)
        self._place()


side_ = {}
for k, (x, y, z) in {'shoulder': (.20, 1.46, -.03), 'upperArm': (.475, 1.445, -.02), 'foreArm': (.475, 1.075, -.02), 'hand': (.475, .745, -.02),
                     'thigh': (.195, .600, 0), 'shin': (.200, .345, .012), 'foot': (.205, .095, 0)}.items():
    side_[k + 'L'], side_[k + 'R'] = (x, y, z), (-x, y, z)
rig = Rig({'root': (0, 0, 0), 'hips': (0, .660, 0), 'spine': (0, .885, .01), 'chest': (0, 1.150, .0), 'neck': (0, 1.475, .045), 'head': (0, 1.545, .085),
           'lanternPivot': (.300, .700, .150), 'w_lamppost': (-.475, .6215, -.016), **side_})
J, P = rig.J, rig.P
HC = V(0, 1.690, .165)                                      # middle of the skull
JAW = V(0, 1.600, .115)                                     # hinge of the jaw
EYE = {'L': V(.077, 1.700, .318), 'R': V(-.074, 1.692, .318)}
for s in 'LR':
    rig.add_bone('eye' + s, 'head', EYE[s])
rig.add_bone('jaw', 'head', JAW)
TOOL = quat_mat(SRC['weapons']['lamppost']['quat'])         # tool space (length +Y) -> rest pose
GRIP = P['w_lamppost']
AX = TOOL @ V(0, 1, 0)

# ==== distance fields =====================================================================================================================
def capsule(p, a, b, r0, r1=None):
    a, b = np.asarray(a, np.float32), np.asarray(b, np.float32)
    r1 = r0 if r1 is None else r1
    t = np.clip(((p - a) @ (b - a)) / max(float((b - a) @ (b - a)), 1e-9), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * (b - a), axis=1) - (r0 + (r1 - r0) * t)


def ellipsoid(p, c, r, R=None):
    q = p - np.asarray(c, np.float32)
    if R is not None:
        q = q @ np.asarray(R, np.float32)
    r = np.asarray(r, np.float32)
    k0, k1 = np.linalg.norm(q / r, axis=1), np.linalg.norm(q / r ** 2, axis=1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def box(p, c, r, R=None, e=.012):
    q = p - np.asarray(c, np.float32)
    if R is not None:
        q = q @ np.asarray(R, np.float32)
    q = np.abs(q) - (np.asarray(r, np.float32) - e)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - e


def torus(p, c, axis, R0, r, a0=None, a1=None, ref=None):
    """Ring about `axis`; with a0, a1 (radians from `ref`) only the arc between them."""
    axis = norm(np.asarray(axis, float))
    u = norm(np.asarray(ref if ref is not None else np.cross(axis, [.3, 1, .2]), float))
    u = norm(u - axis * (u @ axis))
    w = np.cross(axis, u)
    q = p - np.asarray(c, np.float32)
    x, y, z = q @ u, q @ w, q @ axis
    if a0 is not None:
        a = np.arctan2(y, x)
        m = (a0 + a1) / 2
        a = np.clip((a - m + math.pi) % (2 * math.pi) - math.pi + m, a0, a1)
        return np.sqrt((x - R0 * np.cos(a)) ** 2 + (y - R0 * np.sin(a)) ** 2 + z ** 2) - r
    return np.hypot(np.hypot(x, y) - R0, z) - r


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def turned(p, a, b, prof, ex=1.0, ez=1.0, ref=(0, 0, 1), hollow=None):
    """A vessel off the wheel: prof = [(metres from a along a-b, radius), ...]; ex, ez = squashed across / along ref."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = norm(b - a)
    w = norm(np.asarray(ref, float) - d * (np.asarray(ref, float) @ d))
    u = np.cross(d, w)
    q = p - a.astype(np.float32)
    s, x, z = q @ d.astype(np.float32), q @ u.astype(np.float32) / ex, q @ w.astype(np.float32) / ez
    c = catmull(prof, 160)
    c = c[np.argsort(c[:, 0])]
    r = np.interp(s, c[:, 0], c[:, 1])
    g = np.interp(s, c[:, 0], np.gradient(c[:, 1], c[:, 0] + np.arange(160) * 1e-7))
    e = (np.hypot(x, z) - r) * min(ex, ez) / np.sqrt(1 + np.clip(g, -3, 3) ** 2)
    m, h = (c[0, 0] + c[-1, 0]) / 2, (c[-1, 0] - c[0, 0]) / 2
    return smax(e, np.abs(s - m) - h, .012)


ASH_, JAR, STONEWARE, BRICK, JUG, HAND = 0, 1, 2, 3, 4, 5                                # what a solid is made of


class Field:
    """List of solids with a joint and a material each: union with soft seams, and the weights that follow from the same distances."""
    def __init__(self):
        self.items = []

    def add(self, bone, fn, k=.012, sub=False, frame=None, tag=ASH_):
        self.items.append((bone, fn, k, sub, frame, tag))

    def __call__(self, p, weights=False):
        p = np.asarray(p, np.float32)
        d, W, best, tag = None, {}, None, None
        for bone, fn, k, sub, fr, tg in self.items:
            q = p if fr is None else rig.to_rest(fr, p).astype(np.float32)
            x = fn(q).astype(np.float32)
            if sub:
                d = smax(d, -x, k)
                continue
            d = x if d is None else smin(d, x, k)
            if weights:
                W[bone] = np.minimum(W[bone], x) if bone in W else x
                tag = np.full(len(p), tg) if best is None else np.where(x < best, tg, tag)
                best = x if best is None else np.minimum(best, x)
        if not weights:
            return d
        n = np.stack([W[b] for b in W], 1)
        n = np.exp(-np.clip(n - n.min(1, keepdims=True), 0, 1) / .010)
        n = n / n.sum(1, keepdims=True)
        B = dict(zip(W, n.T))
        if 'trunk' in B:                                                                 # the big jar gives way in its cracks: soft over the height
            t, y = B.pop('trunk'), p[:, 1]
            up, low = smoothstep(.98, 1.26, y), 1 - smoothstep(.66, .84, y)
            for b, w in (('hips', low), ('spine', 1 - up - low), ('chest', up)):
                B[b] = B.get(b, 0) + t * np.clip(w, 0, 1)
        return d, rig.mix(len(p), **B), tag


T0, T1 = V(0, .620, .030), V(0, 1.560, -.045)                                            # axis of the trunk
TRUNK_P = [(0, .235), (.03, .262), (.07, .262), (.16, .330), (.30, .408), (.42, .430), (.55, .425), (.68, .392), (.78, .322), (.835, .285), (.865, .283), (.89, .312), (.915, .325), (.94, .312)]


def body_field():
    F = Field()
    F.add('hips', lambda p: ellipsoid(p, (0, .665, .0), (.262, .150, .205)))
    F.add('trunk', lambda p: turned(p, T0, T1, TRUNK_P, 1.0, .86), .010, tag=JAR)
    F.add('trunk', lambda p: torus((p - T0.astype(np.float32)) / np.array([1, 1, .86], np.float32), V(0, .66, -.053), T1 - T0, .404, .021 + 0 * p[:, 0]) , .012, tag=JAR)                  # a rope of clay round the shoulder
    F.add('chest', lambda p: ellipsoid(p, (0, 1.545, .0), (.262, .110, .225)), .010, sub=True)                                            # mouth of the jar
    # its rim is broken away in front, for the chin, and stands up jagged behind the head
    F.add('chest', lambda p: np.maximum(-(p[:, 1] - 1.435 + .030 * np.sin(p[:, 0] * 31) + .018 * np.sin(p[:, 0] * 83 + 1)), -(p[:, 2] - .06 - .05 * np.sin(p[:, 0] * 23))), .008, sub=True)
    F.add('neck', lambda p: capsule(p, (0, 1.36, -.01), (0, 1.62, .06), .165, .115), .012)
    for s, x in (('L', 1), ('R', -1)):
        a, e, h = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
        big = 1.0 if s == 'L' else 1.10
        d = norm(e - a)
        F.add('shoulder' + s, lambda p, a=a, x=x: capsule(p, a + V(-x * .20, -.03, 0), a, .135, .140), .03)
        # a bowl turned upside down over the shoulder
        ax = norm(V(x * .80, .62, .06))
        F.add('upperArm' + s, lambda p, a=a, ax=ax, big=big: turned(p, a - ax * .085, a + ax * .16, [(0, .200 * big), (.012, .212 * big), (.030, .208 * big), (.06, .196 * big), (.13, .160 * big), (.19, .105 * big), (.225, .062), (.245, .058)]), .008, tag=STONEWARE)
        L = np.linalg.norm(e - a)
        F.add('upperArm' + s, lambda p, a=a, d=d, L=L: turned(p, a, a + d * L * .84, [(0, .10), (.08, .128), (.16, .138), (.24, .118), (.285, .100), (.300, .118), (L * .84, .116)]), .008, tag=BRICK)
        F.add('foreArm' + s, lambda p, e=e: ellipsoid(p, e, (.098, .098, .104)), .012)
        f = norm(h - e)
        F.add('foreArm' + s, lambda p, e=e, f=f, big=big: turned(p, e + f * .040, e + f * .315, V(1, 1) * [(0, .104), (.012, .120), (.030, .116), (.07, .140 * big), (.13, .168 * big), (.18, .166 * big), (.225, .134 * big), (.245, .126 * big), (.262, .146 * big), (.275, .148 * big)]), .008, tag=JAR if s == 'L' else STONEWARE)
        F.add('hand' + s, lambda p, h=h: ellipsoid(p, h + V(0, .0, 0), (.082, .075, .086)), .012)
        t, k, g = J['thigh' + s], J['shin' + s], J['foot' + s]
        F.add('thigh' + s, lambda p, t=t, k=k: capsule(p, t + V(0, .02, 0), k + V(0, .03, 0), .152, .112), .03)
        F.add('shin' + s, lambda p, k=k, g=g: turned(p, k + V(0, .030, 0), V(g[0], .085, g[2]), [(0, .128), (.010, .150), (.034, .150), (.048, .128), (.10, .124), (.17, .130), (.215, .148), (.235, .172), (.262, .176), (.285, .160)]), .008, tag=BRICK)
        F.add('foot' + s, lambda p, g=g, x=x: ellipsoid(p, V(g[0] + x * .012, .050, .060), (.128, .082, .180)), .02, tag=HAND)
        for i, (dx, r) in enumerate(((-.078, .064), (.008, .058), (.086, .050))):
            F.add('foot' + s, lambda p, g=g, x=x, dx=dx, r=r, i=i: ellipsoid(p, V(g[0] + x * (.012 + dx), .040, .225 - .020 * i), (r * .84, r * .86, r * 1.35), rot_axis(V(0, 1, 0), x * dx * 2)), .008, tag=HAND)
    # right hand: a fist round the post; left hand: an open claw. Rolls of clay, pressed together at the joints
    g, u = GRIP, norm(np.cross(AX, V(1, 0, 0)))
    u = u if u[1] > 0 else -u                                                          # across the post, upwards
    F.add('handR', lambda p: ellipsoid(p, g + V(-.066, .055, 0), (.060, .100, .118)), .02, frame='handR', tag=HAND)
    for i, o in enumerate((-.080, -.002, .074)):
        for a0, a1, r in ((-2.75, -1.55, .043), (-1.45, -.35, .040), (-.25, .85, .035)):
            F.add('handR', lambda p, o=o, i=i, a0=a0, a1=a1, r=r: torus(p, g + AX * o, AX, .080, r - .003 * abs(i - 1), a0, a1, ref=-u), .006, frame='handR', tag=HAND)
    F.add('handR', lambda p: capsule(p, g + V(-.02, .110, .060), g + V(.060, .080, .085), .045, .040), .012, frame='handR', tag=HAND)
    F.add('handR', lambda p: capsule(p, g + V(.090, .055, .088), g + V(.104, -.010, .078), .038, .031), .006, frame='handR', tag=HAND)
    w = P['handL']
    F.add('handL', lambda p: ellipsoid(p, w + V(.006, -.098, .008), (.064, .108, .120)), .02, frame='handL', tag=HAND)
    for i, (z, L) in enumerate(((.086, .92), (.010, 1.0), (-.066, .88))):
        a, b, c = w + V(.012, -.180, z), w + V(.006, -.180 - .085 * L, z * 1.22), w + V(-.050, -.190 - .185 * L, z * 1.28)
        F.add('handL', lambda p, a=a, b=b: capsule(p, a, b, .046, .041), .006, frame='handL', tag=HAND)
        F.add('handL', lambda p, b=b, c=c: capsule(p, lerp(b, c, .16), c, .042, .030), .006, frame='handL', tag=HAND)
    F.add('handL', lambda p: capsule(p, w + V(-.030, -.070, .085), w + V(-.068, -.130, .130), .046, .041), .012, frame='handL', tag=HAND)
    F.add('handL', lambda p: capsule(p, w + V(-.082, -.152, .136), w + V(-.112, -.215, .130), .040, .030), .006, frame='handL', tag=HAND)
    return F


H0, H1 = V(0, 1.432, .160), V(0, 1.925, .118)                                          # axis of the head: a jug that leans forward
HEAD_P = [(0, .118), (.012, .134), (.030, .134), (.075, .172), (.125, .198), (.175, .203), (.235, .192), (.300, .186), (.330, .180), (.385, .142), (.420, .122), (.455, .118), (.480, .132), (.494, .134)]


def mouth_line(p):
    """Height of the break that is his mouth: a zigzag, the corners a little up."""
    x = p[:, 0]
    tri = lambda q: np.abs((q % 1) - .5) * 4 - 1
    return 1.586 + .55 * x ** 2 + (.0135 * tri(x / .052 + .18) + .006 * tri(x / .019 + .4 + 3 * x)) * (np.abs(x) < .19) + .010 * x / .15


def jug(p):
    return turned(p, H0, H1, HEAD_P, .96, 1.05)


def hollow(p):
    c = [(max(s, .035), r - .030) for s, r in HEAD_P[1:-3]]
    return turned(p, H0, H1, c, .96, 1.05)


def is_jaw(p):
    """< 0 inside the piece that swings: in front of the hinge and below the break."""
    y = mouth_line(p)
    return np.maximum(p[:, 1] - y + .0035, .052 + .35 * (1.60 - p[:, 1]) - p[:, 2])


def skull_field():
    """The upper piece of the jug; brows, lids and jaw are parts of their own."""
    F = Field()
    F.add('head', jug, tag=JUG)
    F.add('head', lambda p: torus((p - HC.astype(np.float32)) / np.array([.96, 1, 1.05], np.float32), V(0, .068, -.030), H1 - H0, .176, .013), .010, tag=JUG)              # raised band
    for x in (1, -1):
        F.add('head', lambda p, x=x: ellipsoid(p, HC + V(x * .098, -.052, .105), (.062, .040, .060), rot_axis(V(0, 0, 1), x * .35)), .030, tag=JUG)                 # cheeks, pressed out from inside
    F.add('head', lambda p: capsule(p, HC + V(.004, .022, .150), HC + V(.010, -.022, .222), .024, .034), .014, tag=JUG)       # nose: the spout, broken off
    F.add('head', lambda p: capsule(p, HC + V(.011, -.040, .254), HC + V(.007, -.010, .190), .024, .015), .005, sub=True)
    # ear = the handle; of the other one only the stumps are left
    F.add('head', lambda p: torus(p, HC + V(.180, -.004, -.035), V(0, .15, 1), .062, .0175, -1.75, 1.75, ref=V(1, 0, 0)), .010, tag=JUG)
    for y in (.056, -.062):
        F.add('head', lambda p, y=y: capsule(p, HC + V(-.160, y, -.035), HC + V(-.208 + .012 * (y > 0), y * 1.10, -.033), .022, .018), .010, tag=JUG)
    F.add('head', hollow, .006, sub=True)
    for s, e in EYE.items():                                                             # two holes, knocked in
        F.add('head', lambda p, e=e, s=s: eye_hole(p, e, s), .006, sub=True)
    F.add('head', lambda p: np.maximum(np.maximum(p[:, 1] - mouth_line(p) - .0035, .040 + .35 * (1.60 - p[:, 1]) - p[:, 2]), -(p[:, 1] - 1.36)), .004, sub=True)
    return F


def eye_hole(p, e, s):
    """An angular hole through the wall."""
    q = p - e.astype(np.float32)
    x, y = q[:, 0] * (1 if s == 'L' else -1), q[:, 1]
    k = np.maximum.reduce([y - .024 - .10 * x, -y - .027 + .22 * x, x - .046, -x - .040, x * .7 + y * .7 - .042, -x * .75 - y * .65 - .038])
    return np.maximum(k, -(q[:, 2] + .09))


def jaw_field():
    """The lower piece."""
    F = Field()
    F.add('jaw', jug, tag=JUG)
    F.add('jaw', lambda p: ellipsoid(p, V(0, 1.492, .318), (.088, .036, .052), rot_axis(V(1, 0, 0), .25)), .035, tag=JUG)                          # chin
    F.add('jaw', hollow, .006, sub=True)
    F.add('jaw', lambda p: -is_jaw(p), .004, sub=True)
    return F


# ==== plates ==============================================================================================================================
def lattice(p, cell, seed):
    """Small cells: distance to the next border and a random number per cell (jittered grid)."""
    q = p / cell
    i0 = np.floor(q).astype(np.int32)
    f1, f2, idn = np.full(len(p), 9., np.float32), np.full(len(p), 9., np.float32), np.zeros(len(p), np.float32)

    def h(c, k):
        n = (c[:, 0].astype(np.int64) * 374761393 + c[:, 1].astype(np.int64) * 668265263 + c[:, 2].astype(np.int64) * 2147483647 + (seed * 31 + k) * 1274126177) & 0xffffffff
        n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
        return (((n ^ (n >> 16)) & 0xffff) / 65535.0).astype(np.float32)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                g = i0 + np.array([a, b, c], np.int32)
                d = np.sqrt((g[:, 0] + .1 + .8 * h(g, 0) - q[:, 0]) ** 2 + (g[:, 1] + .1 + .8 * h(g, 1) - q[:, 1]) ** 2 + (g[:, 2] + .1 + .8 * h(g, 2) - q[:, 2]) ** 2)
                near = d < f1
                f2 = np.where(near, f1, np.minimum(f2, d))
                idn = np.where(near, h(g, 5), idn)
                f1 = np.where(near, d, f1)
    return (f2 - f1) * .5 * cell, idn


class Plates:
    """Voronoi cells of freely placed seeds. Every plate has a height, a tilt and gaps of its own."""
    def __init__(self, seeds, seed, thick, gap, tilt):
        r = np.random.default_rng(seed)
        self.c, self.thick, self.gap = np.asarray(seeds, np.float32), thick, gap
        n = len(self.c)
        self.lift, self.tilt, self.wide = r.uniform(-.35, .35, n).astype(np.float32), (r.normal(0, tilt, (n, 3))).astype(np.float32), r.uniform(.45, 1.5, n).astype(np.float32)
        self.id = r.uniform(0, 1, n).astype(np.float32)
        self.gone, self.loose = np.zeros(n, bool), np.zeros(n, int)

    def near(self, p):
        """Index of the cell, distance to its border (m), index of the neighbour."""
        k, e, k2 = np.zeros(len(p), np.int32), np.zeros(len(p), np.float32), np.zeros(len(p), np.int32)
        for a in range(0, len(p), 200000):
            q = p[a:a + 200000].astype(np.float32)
            d = (q ** 2).sum(1)[:, None] - 2 * q @ self.c.T + (self.c ** 2).sum(1)[None]
            two = np.argpartition(d, 1, 1)[:, :2]
            dd = np.take_along_axis(d, two, 1)
            o = np.argsort(dd, 1)
            two, dd = np.take_along_axis(two, o, 1), np.take_along_axis(dd, o, 1)
            k[a:a + 200000], k2[a:a + 200000] = two[:, 0], two[:, 1]
            e[a:a + 200000] = (dd[:, 1] - dd[:, 0]) / (2 * np.maximum(np.linalg.norm(self.c[two[:, 0]] - self.c[two[:, 1]], axis=1), 1e-4))
        return k, e, k2

    def relief(self, p, tag):
        """Height over the smooth form (m, <= 0 in the cracks), depth 0..1 of the crack, cell, distance to the crack."""
        k, e, k2 = self.near(p)
        wide = smoothstep(.44, .66, fbm(p * 4.2, 2, 77))                                                       # most breaks are hair lines, some gape
        g = self.gap * (.35 + 2.3 * wide * self.wide[k] * self.wide[k2])
        g = np.where(tag == HAND, g * .6, g)
        up = smoothstep(g * .75, g * 1.0 + .0035, e)
        step = self.lift[k] * self.thick * .16 + np.clip(((p - self.c[k]) * self.tilt[k]).sum(1), -1, 1) * self.thick * .12          # mended badly: edges do not meet
        h = np.where(tag == HAND, 0, step) * up - self.thick * (1 - up) * np.where(tag == HAND, .3, 1)
        h = h - .0032 * np.exp(-np.maximum(e - g, 0) / .004) * (fbm(p * 60, 2, 6) > .46)                          # chipped edges
        hole = (self.gone[k] | (self.loose[k] > 0)) & (tag != ASH_)
        rim = smoothstep(0, .010, e)
        h = np.where(hole, -self.thick * (.1 + 1.45 * rim) + (fbm(p * 34, 3, 8) - .5) * .030 * rim, h)
        return h.astype(np.float32), (1 - up).astype(np.float32), k, e


def scatter(field, dist, seed, box_, n=9000):
    """Points on the surface of a field with a distance that depends on the place."""
    r = np.random.default_rng(seed)
    lo, hi = np.array(box_[0]), np.array(box_[1])
    p = r.uniform(lo, hi, (n * 40, 3)).astype(np.float32)
    d = field(p)
    p, d = p[np.abs(d) < .06], d[np.abs(d) < .06]
    for _ in range(3):
        g = grad(field, p)
        p = p - g * field(p)[:, None]
    want, kept = dist(p), np.zeros((0, 3), np.float32)
    keep = []
    for i in range(len(p)):
        if not len(keep) or (((kept - p[i]) ** 2).sum(1) > want[i] ** 2).all():
            keep.append(i)
            kept = p[keep]
    return kept


def grad(f, p, e=.004):
    x = np.stack([f(p + np.eye(3, dtype=np.float32)[i] * e) - f(p - np.eye(3, dtype=np.float32)[i] * e) for i in range(3)], 1)
    return norm(x).astype(np.float32)


# ==== surface net =========================================================================================================================
def surface(fn, lo, hi, h, band):
    """Mesh of fn = 0. fn(points) is asked near the surface only: a coarse look first (band = how far its zero may be from fn's coarse version)."""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    n = np.ceil((hi - lo) / h).astype(int) + 1
    c = 4
    nc = n // c + 2
    g = np.stack(np.meshgrid(*[np.arange(m) for m in nc], indexing='ij'), -1).reshape(-1, 3)
    dc = fn(lo + g * h * c, True).reshape(nc)
    hot = np.abs(dc) < band + h * c * 1.8
    D = np.repeat(np.repeat(np.repeat(np.where(dc > 0, 1, -1).astype(np.float32), c, 0), c, 1), c, 2)[c // 2:, c // 2:, c // 2:][:n[0], :n[1], :n[2]]
    H = np.repeat(np.repeat(np.repeat(hot, c, 0), c, 1), c, 2)[c // 2:, c // 2:, c // 2:][:n[0], :n[1], :n[2]]
    n = np.array(D.shape)
    ix = np.nonzero(H)
    pts = (lo + np.stack(ix, 1) * h).astype(np.float32)
    val = np.zeros(len(pts), np.float32)
    ask = lambda q, rough: np.concatenate([fn(q[a:a + 600000], rough) for a in range(0, len(q), 600000)]) if len(q) else np.zeros(0, np.float32)
    # second look on every second point: what is far from the finished surface there needs no third
    ev = [np.arange(0, m, 2) for m in n]
    sub = np.zeros(n, bool)
    sub[np.ix_(*ev)] = True
    sub &= H
    si = np.nonzero(sub)
    sv = ask((lo + np.stack(si, 1) * h).astype(np.float32), False)
    M = np.full(n, 9., np.float32)
    M[si] = sv
    M2 = M[np.ix_(*ev)]
    low = np.pad(np.where(M2 > 8, 9, np.abs(M2)), 1, constant_values=9)
    sgn = np.pad(np.where(M2 > 8, 0, np.sign(M2)), 1)
    clo, mx, mi = low.copy(), sgn.copy(), sgn.copy()
    for ax_ in range(3):
        clo = np.minimum(clo, np.minimum(np.roll(clo, 1, ax_), np.roll(clo, -1, ax_)))
        mx, mi = np.maximum(mx, np.maximum(np.roll(mx, 1, ax_), np.roll(mx, -1, ax_))), np.minimum(mi, np.minimum(np.roll(mi, 1, ax_), np.roll(mi, -1, ax_)))
    want = ((clo < h * 1.6) | (mx * mi < 0))[1:-1, 1:-1, 1:-1]
    up2 = lambda A: np.repeat(np.repeat(np.repeat(A, 2, 0), 2, 1), 2, 2)[:n[0], :n[1], :n[2]]
    W_ = up2(want)
    val = np.where(up2(M2)[ix] > 8, D[ix], np.sign(up2(M2)[ix]) * .02).astype(np.float32)
    fine = W_[ix]
    val[fine] = ask(pts[fine], False)
    log('  net', len(pts), 'near', int(fine.sum()), 'looked', len(sv))
    D[ix] = val
    for ax in range(3):                                                        # closed at the borders
        s = [slice(None)] * 3
        for e in (0, -1):
            s[ax] = e
            D[tuple(s)] = np.maximum(D[tuple(s)], 1e-3)
    S = D < 0
    cnt = np.zeros(n - 1, np.float32)
    acc = np.zeros((*(n - 1), 3), np.float32)
    for ax in range(3):
        o = [i for i in range(3) if i != ax]
        a = [slice(None)] * 3
        b = [slice(None)] * 3
        a[ax], b[ax] = slice(0, -1), slice(1, None)
        da, db = D[tuple(a)], D[tuple(b)]
        x = (S[tuple(a)] != S[tuple(b)])
        t = np.where(x, da / np.where(x, da - db, 1), 0)
        for i in (0, 1):
            for j in (0, 1):
                sl = [slice(None)] * 3
                sl[o[0]], sl[o[1]] = slice(i, i + n[o[0]] - 1), slice(j, j + n[o[1]] - 1)
                X, T_ = x[tuple(sl)], t[tuple(sl)]
                cnt += X
                acc[..., ax] += T_
                acc[..., o[0]] += X * i
                acc[..., o[1]] += X * j
    use = cnt > 0
    ids = np.full(use.shape, -1, np.int64)
    ids[use] = np.arange(use.sum())
    v = lo + (np.stack(np.nonzero(use), 1) + acc[use] / cnt[use][:, None]) * h
    F = []
    for ax in range(3):
        o = [(ax + 1) % 3, (ax + 2) % 3]
        a = [slice(1, -1)] * 3
        b = [slice(1, -1)] * 3
        a[ax], b[ax] = slice(0, -1), slice(1, None)
        x = S[tuple(a)] != S[tuple(b)]
        q = np.stack(np.nonzero(x), 1) + 1
        q[:, ax] -= 1
        flip = S[tuple(b)][x]
        c4 = []
        for i, j in ((0, 0), (1, 0), (1, 1), (0, 1)):
            r = q.copy()
            r[:, o[0]] -= i
            r[:, o[1]] -= j
            c4.append(ids[r[:, 0], r[:, 1], r[:, 2]])
        c4 = np.stack(c4, 1)
        F.append(np.where(flip[:, None], c4[:, ::-1], c4))
    f = np.concatenate(F)
    f = f[(f >= 0).all(1)]
    return v, f


def biggest(v, f, share=.02):
    """Drop crumbs that hang free."""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 3]]])
    lab = np.arange(len(v))
    while True:
        m = np.minimum(lab[e[:, 0]], lab[e[:, 1]])
        new = lab.copy()
        np.minimum.at(new, e[:, 0], m)
        np.minimum.at(new, e[:, 1], m)
        new = new[new]
        if (new == lab).all():
            break
        lab = new
    u, c = np.unique(lab, return_counts=True)
    good = np.isin(lab[f[:, 0]], u[c > share * c.max()])
    v, f, _ = compact(v, f[good])
    return v, f


# ==== the three clay bodies ===============================================================================================================
BODY, SKULL, JAWF = body_field(), skull_field(), jaw_field()


def dens(p):                                                 # distance between the seeds of the shards
    y, ax = p[:, 1], np.abs(p[:, 0])
    d = np.where((ax < .44) & (y > .66), .190, .125)
    hand = np.minimum(np.linalg.norm(p - GB, axis=1), np.linalg.norm(p - J['handL'] - V(.05, -.15, 0), axis=1))
    return np.where((y < .12) | (hand < .26), .11, d)


GB = J['w_lamppost']
BB = ([-1.02, .0, -.46], [1.02, 1.80, .52])
src_ = open(__file__).read()
SMOOTH = Field()                                              # the vessels alone, without the hands: where the shards are laid out
sb = cached('knacker_seeds', [src_.split('def ' + 'body_field')[1].split('H0, H1 ' + '=')[0], 7], lambda: scatter(BODY, dens, 3, BB, 5000))['v']
HB = ([-.27, 1.36, -.12], [.29, 1.95, .46])
HEADF = lambda p: jug(p)
sh = cached('knacker_seeds_h', [src_.split('H0, H1 ' + '=')[1].split('# ==== ' + 'plates')[0], 7], lambda: scatter(HEADF, lambda p: np.full(len(p), .092), 5, HB, 4000))['v']
PB, PH = Plates(sb, 11, .034, .0060, .30), Plates(sh, 12, .022, .0030, .5)
log('shards', len(sb), len(sh))


def pick(P_, c, n=1):
    return np.argsort(np.linalg.norm(P_.c - V(*c), axis=1))[:n]


for c in ((.13, 1.13, .36), (-.24, .92, .36), (.18, 1.22, -.38), (.44, .98, -.14)):          # fallen out long ago
    PB.gone[pick(PB, c)] = True
LOOSE = {1: ((-.14, 1.27, .32), 'chest'), 2: ((.27, .90, .30), 'spine'), 3: (tuple(lerp(J['foreArmR'], J['handR'], .55) + V(-.05, 0, .15)), 'foreArmR'),
         4: ((-.62, 1.50, .14), 'upperArmR'), 5: ((-.12, 1.25, -.40), 'chest')}
for i, (c, _) in LOOSE.items():
    k = [k for k in pick(PB, c, 6) if not PB.gone[k] and not PB.loose[k]][0]
    PB.loose[k] = i
STAGE = {1: 1, 2: 1, 3: 2, 4: 2, 5: 2}                                              # with which stage each one falls


def bent(p):
    """Breaks in fired clay run in long curves with sharp little jogs."""
    p = np.asarray(p, np.float32)
    return p + np.stack([fbm(p * 5.5 + 9 * k, 2, 40 + k) - .5 for k in range(3)], 1) * .110 + np.stack([fbm(p * 26 + 5 * k, 3, 50 + k) - .5 for k in range(3)], 1) * .022


def bent_h(p):
    p = np.asarray(p, np.float32)
    return p + np.stack([fbm(p * 11 + 9 * k, 2, 60 + k) - .5 for k in range(3)], 1) * .055 + np.stack([fbm(p * 50 + 5 * k, 3, 70 + k) - .5 for k in range(3)], 1) * .011


def rings(p, tag):
    """Everything was thrown on a wheel: soft grooves of the potter's fingers."""
    y = p[:, 1] + .02 * fbm(p * 4, 2, 31)
    return np.where((tag > 0) & (tag < HAND), .0016 * np.sin(y * 2 * math.pi / .026) * (.3 + 1.2 * fbm(p * 6, 2, 33)), 0)


def lumps(p, tag):
    return np.where(tag == ASH_, (fbm(p * 14, 3, 21) - .5) * .050 + (fbm(p * 45, 3, 22) - .5) * .022, np.where(tag == HAND, (fbm(p * 16, 3, 21) - .5) * .022 + (fbm(p * 50, 3, 22) - .5) * .008, (fbm(p * 5, 3, 21) - .5) * .016))


def relief(p):
    """Height over the smooth form, depth of the crack (0..1), cell, distance to the crack, material."""
    _, w, tag = BODY(p, True)
    h, cr, k, e = PB.relief(bent(p), tag)
    ash = tag == ASH_
    return np.where(ash, 0, h) + rings(p, tag) + lumps(p, tag), np.where(ash, 0, cr), k, e, tag, w


def body_fn(p, rough):
    p = np.asarray(p, np.float32)
    d = BODY(p)
    if rough:
        return d
    n = grad(BODY, p)
    q = p - n * d[:, None]                                                             # the foot of the point on the smooth form
    return np.maximum(d - relief(q)[0], .008 - p[:, 1])                                   # flat soles


def head_relief(p, F):
    h, cr, k, e = PH.relief(bent_h(p), np.ones(len(p), int))
    wall = 1 - smoothstep(.012, .024, np.abs(jug(p)))                                      # only the outer skin is broken; a wall seen from inside stays smooth
    return h * wall + (fbm(p * 10, 3, 24) - .5) * .008 * wall + .0012 * np.sin((p[:, 1] - .18 * p[:, 2]) * 2 * math.pi / .017) * wall, cr * wall, k, e


def head_fn(F):
    def fn(p, rough):
        p = np.asarray(p, np.float32)
        d = F(p)
        if rough:
            return d
        n = grad(F, p, .003)
        return d - head_relief(p - n * d[:, None], F)[0]
    return fn


def loose_fn(i):
    ks = np.nonzero(PB.loose == i)[0]

    def fn(p, rough):
        p = np.asarray(p, np.float32)
        d = BODY(p)
        if rough:
            return np.maximum(np.abs(d) - .03, np.linalg.norm(p - PB.c[ks[0]], axis=1) - .24)
        n = grad(BODY, p)
        q = p - n * d[:, None]
        k, e, k2 = PB.near(bent(q))
        tag = BODY(q, True)[2]
        e = np.where((k == ks[0]) & (tag != ASH_), e, -np.abs(e))
        top = PB.lift[ks[0]] * PB.thick * .10 + rings(q, tag) + lumps(q, tag)
        return smax(smax(d - top - .002, -(d - top + .028), .006), .0035 - e, .006)
    return fn


cut_ = lambda a, b: src_.split(a)[1].split(b)[0]
KEY_B = cut_('# ==== distance ' + 'fields', 'H0, H1 ' + '=') + cut_('class ' + 'Plates', 'def ' + 'scatter') + cut_('def ' + 'dens', 'def ' + 'bent_h') + cut_('def ' + 'rings', 'def ' + 'head_relief') + cut_('def ' + 'loose_fn', 'KEY_B ' + '=')
KEY_H = cut_('H0, H1 ' + '=', '# ==== ' + 'plates') + cut_('def ' + 'bent_h', 'def ' + 'rings') + cut_('def ' + 'head_relief', 'def ' + 'loose_fn') + cut_('def ' + 'brow_fn', 'KEY_H2 ' + '=')


def brow_fn(s):
    """A long shard over each eye, wired on: his eyebrows."""
    x = 1 if s == 'L' else -1
    R = rot_axis(V(0, 0, 1), x * .30) @ rot_axis(V(0, 1, 0), x * .20)
    c = EYE[s] + V(x * .002, .050, .022)

    def fn(p, rough):
        p = np.asarray(p, np.float32)
        q = p + (np.stack([fbm(p * 45 + 9 * k, 3, 90 + k + (x > 0) * 5) - .5 for k in range(3)], 1) * .026).astype(np.float32)
        d = box(q, c, (.058, .0165, .013), R, .004)
        return d - (0 if rough else (fbm(p * 90, 2, 95) - .5) * .004)
    return fn


KEY_H2 = 0


def build(jobs):
    def run():
        out = {}
        for nm, fn, bb, h, band in jobs:
            t = time.time()
            v, f = biggest(*surface(fn, bb[0], bb[1], h, band))
            log(nm, len(v), 'points', round(time.time() - t, 1), 's')
            out[nm + '_v'], out[nm + '_f'] = v, f
        return out
    return run


SFX = '_fast' if STEP > .006 else ''
CLAY = cached('knacker_trunk' + SFX, [KEY_B, STEP], build([('body', body_fn, BB, STEP, .06)] + [(f'loose{i}', loose_fn(i), (PB.c[PB.loose == i][0] - .20, PB.c[PB.loose == i][0] + .20), STEP, .03) for i in LOOSE]))
CLAY.update(cached('knacker_head' + SFX, [KEY_H, STEP], build([('skull', head_fn(SKULL), HB, STEP * .62, .02), ('jaw', head_fn(JAWF), HB, STEP * .62, .02)] +
            [('brow' + s, brow_fn(s), (EYE[s] + V(-.10, -.02, -.04), EYE[s] + V(.10, .12, .10)), .0028, .02) for s in 'LR'])))
# ==== end of clay
# ==== game meshes of the clay ==============================================================================================================
def nudge(name, p):
    """Where a point of a moving piece of the face goes for a full morph."""
    def turn(c, axis, deg, off=(0, 0, 0)):
        return (p - c) @ rot_axis(V(*axis), math.radians(deg)).T + c + V(*off) - p
    if name.startswith('jaw'):
        return {'mouthOpen': turn(JAW, (1, 0, 0), 17), 'mouthWide': turn(JAW, (1, 0, 0), 6, (0, 0, -.006)) + (p - JAW) * [.05, 0, 0], 'mouthRound': turn(JAW, (1, 0, 0), 9, (0, -.004, .016)),
                'smile': turn(JAW, (0, 0, 1), 5.5, (.006, 0, .004)), 'fear': turn(JAW, (1, 0, 0), 8, (-.004, 0, -.010)), 'browDown': turn(JAW, (1, 0, 0), -1.0, (0, 0, .008))}
    if name.startswith('brow'):
        s, x = EYE[name[4]], 1 if name[4] == 'L' else -1
        c = s + V(-x * .03, .045, .02)
        return {'browDown': turn(c, (0, 0, 1), x * 17, (0, -.013, .003)), 'browUp': turn(c, (0, 0, 1), -x * 10, (0, .024, .002)), 'smile': turn(c, (0, 0, 1), -x * 8 if x > 0 else 6, (0, .010 if x > 0 else -.004, 0)),
                'fear': turn(c, (0, 0, 1), -x * 26, (0, .014, 0)), 'mouthOpen': turn(c, (0, 0, 1), 0, (0, .005, 0))}
    if name.startswith('lid'):
        c = EYE[name[3]] + V(0, 0, -.034)
        return {'blink': turn(c, (1, 0, 0), 62), 'browDown': turn(c, (1, 0, 0), 9), 'fear': turn(c, (1, 0, 0), -8), 'smile': turn(c, (1, 0, 0), 10)}
    return {}


def charts(v, f, foot, nf, group):
    """Label per face: piece of the body and the side it shows to the front or the back; small islands join their neighbours."""
    c = nf[f].mean(1)
    g = np.array([np.bincount(q).argmax() for q in group[f]])
    lab = g * 2 + (c[:, 2] < 0)
    em, nb = {}, [[] for _ in f]
    for i, q in enumerate(f):
        for k in range(3):
            e = tuple(sorted((int(q[k]), int(q[(k + 1) % 3]))))
            if e in em:
                nb[i].append(em[e])
                nb[em[e]].append(i)
            em[e] = i
    for _ in range(3):
        for i in range(len(f)):
            l = [lab[j] for j in nb[i]]
            if l.count(lab[i]) <= 1 and l:
                lab[i] = max(set(l), key=l.count)
    seen, small = np.full(len(f), -1), 0
    for i in range(len(f)):
        if seen[i] >= 0:
            continue
        st, comp, rim = [i], [], []
        seen[i] = i
        while st:
            a = st.pop()
            comp.append(a)
            for j in nb[a]:
                if lab[j] != lab[a]:
                    rim.append(lab[j])
                elif seen[j] < 0:
                    seen[j] = i
                    st.append(j)
        if len(comp) < 40 and rim and len(comp) < len(f) * .2:
            lab[comp] = max(set(rim), key=rim.count)
            small += 1
    return lab


FIELD_OF = {'body': BODY, 'skull': SKULL, 'jaw': JAWF}


NET = {'body': .0150, 'skull': .0092, 'jaw': .0084}


def clay_part(name, ratio_mid, goal):
    F_ = BODY if name.startswith('loose') else FIELD_OF.get(name)
    quads = None
    if name in NET:                                                                             # a net over the smooth form, then pushed out to the shards: clean to cut and to thin out
        bb = BB if name == 'body' else HB
        foot, quads = biggest(*surface(lambda p, rough: F_(np.asarray(p, np.float32)), bb[0], bb[1], NET[name], .01))
        for _ in range(2):
            foot = foot - grad(F_, foot.astype(np.float32)) * F_(foot.astype(np.float32))[:, None]
        nf = grad(F_, foot.astype(np.float32))
        mf = tri_faces(quads)
        r_ = np.random.default_rng(4)
        hs = []
        for k in range(7):                                                                      # hair lines stay in the normal map, gaps and missing shards are real
            o = r_.normal(0, .0065 if name == 'body' else .004, foot.shape) * (k > 0)
            o = o - nf * (o * nf).sum(1, keepdims=True)
            q = (foot + o).astype(np.float32)
            hs.append(relief(q)[0] if name == 'body' else head_relief(q, F_)[0])
        mv = foot + nf * np.mean(hs, 0)[:, None]
        if name == 'body':
            mv[:, 1] = np.maximum(mv[:, 1], .008)
    else:
        mv, mf = decimate(CLAY[name + '_v'], tri_faces(CLAY[name + '_f']), ratio_mid)
    if quads is not None:
        pass
    elif F_ is not None:
        foot = mv - grad(F_, mv.astype(np.float32)) * F_(mv.astype(np.float32))[:, None]
        nf = grad(F_, foot.astype(np.float32))
    else:
        foot, nf = mv.copy(), vertex_normals(mv, mf)
    if name == 'body':
        _, w, tag = BODY(foot.astype(np.float32), True)
        g = np.unique(np.argmax(w, 1), return_inverse=True)[1]
        jar = (tag == JAR) & np.isin(np.argmax(w, 1), [rig.names.index(b) for b in ('hips', 'spine', 'chest')])
        g = np.where(jar, 60, g)
        ax_ = T0 + np.clip((foot - T0) @ norm(T1 - T0), 0, 1)[:, None] * norm(T1 - T0)
        g = np.where(jar & (((foot - ax_) * nf).sum(1) < 0), 61, g)                                  # inside of the rim
        g = np.where((tag == HAND) & (g < 60), g + 30, g)
    elif name.startswith('loose'):
        w = rig.one(len(mv), name)
        g = np.zeros(len(mv), int)
    elif name in ('skull', 'jaw'):
        w = rig.one(len(mv), 'head' if name == 'skull' else 'jaw')
        g = (jug(foot.astype(np.float32)) < -.018).astype(int)
    else:
        w, g = rig.one(len(mv), 'head'), np.zeros(len(mv), int)
    if name.startswith('loose'):                                                                 # outer face and back
        c0 = nf.mean(0)
        nl = (vertex_normals(mv, mf) @ norm(c0))
        lab = (nl[mf].mean(1) < -.2).astype(int)
    else:
        lab = charts(mv, mf, foot, nf, g)
    fuv, uv, piece = unwrap_pieces(foot if quads is not None else mv, np.c_[mf, mf[:, 2]], lab, {int(k): (0, -1, .01) for k in np.unique(lab)})
    m = nudge(name, mv)
    m['_foot'] = foot - mv
    q = Part.from_faces(name, 'leather_clay', mv, mf, fuv[:, :3], uv, w, morphs=m)
    q.piece = np.zeros(len(q.pos), int)
    q.piece[q.tris.ravel()] = np.repeat(piece, 3)
    bad = tri_area(q.uv, q.tris)
    log(name, len(mf), '->', 'charts', piece.max() + 1, 'flipped', round(float((np.sign(bad) != np.sign(np.median(bad))).mean()), 4))
    prot = None
    if name == 'body':
        hand = np.minimum(np.linalg.norm(q.pos - J['handR'], axis=1), np.linalg.norm(q.pos - J['handL'], axis=1))
        prot = .55 * (1 - smoothstep(.20, .32, hand))
    q = decimate_part(q, min(1, goal / len(q.tris)), prot, 1.0)
    q.kind = q.name = name
    return q


def tri_area(uv, t):
    a, b, c = uv[t[:, 0]], uv[t[:, 1]], uv[t[:, 2]]
    return (b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]


for i, (_, bone) in LOOSE.items():
    rig.add_bone(f'loose{i}', bone, PB.c[PB.loose == i][0].astype(float))
bl_reset()
#                 finished triangles: basic, ultra
GOAL = {'body': (5760, 14000), 'skull': (1980, 4000), 'jaw': (800, 1600), 'browL': (90, 200), 'browR': (90, 200), **{f'loose{i}': (110, 240) for i in LOOSE}}
PARTS = []
for name, (lo, hi) in GOAL.items():
    n0 = len(tri_faces(CLAY[name + '_f']))
    mid = min(1, hi * 1.7 / n0)
    want = hi if ULTRA else lo
    ck = [CLAY[name + '_v'][::53], want, mid, src_.split('def ' + 'nudge')[1].split('bl_reset' + '()')[0]]
    pt = Part(name, 'leather_clay', np.zeros((1, 3)), np.zeros((1, 3)), np.zeros((1, 2)), np.zeros((1, 3), int), np.zeros((1, 1)))

    def make():
        q = clay_part(name, mid, want)
        return dict(pos=q.pos, nrm=q.nrm, uv=q.uv, tris=q.tris, w=q.w, piece=q.piece, mn=np.array(list(q.morphs)), **{'m_' + k: d for k, d in q.morphs.items()})
    d = cached(f'knacker_part_{name}{"_u" if ULTRA else ""}{SFX}', ck, make)
    q = Part(name, 'leather_clay', d['pos'], d['nrm'], d['uv'], d['tris'], d['w'], {str(k): d['m_' + str(k)] for k in d['mn']})
    q.piece, q.kind = d['piece'], name
    PARTS.append(q)
for s in 'LR':                                                                                 # lids: a thin shell that rolls down in front of the ball
    c = EYE[s] + V(0, 0, -.034)
    th, ph = np.linspace(-.25, 1.05, 5), np.linspace(-1.25, 1.25, 9)
    sph = lambda r, t, a: c + r * V(math.sin(a) * math.cos(t), math.sin(t), math.cos(a) * math.cos(t))
    lo_, hi_ = 1.05, 2.0
    G = np.array([[sph(r, lerp(lo_, hi_, k), a) if k <= 1 else 0 for a in ph] for r, k in [(.0415, 0), (.0455, 0), (.0460, .12), (.0455, .5), (.0450, 1.0)]])
    q = grid_part('lid' + s, 'leather_clay', G, False, False, rig.one(G.shape[0] * G.shape[1], 'head'))
    if (q.nrm * (q.pos - c)).sum() < 0:
        q.tris, q.nrm = q.tris[:, ::-1], -q.nrm
    q.morphs, q.kind = nudge('lid' + s, q.pos), 'lid'
    q.morphs['_foot'] = np.zeros_like(q.pos)
    q.piece = np.zeros(len(q.pos), int)
    PARTS.append(q)
EXTRA = [k for k in ('blink', 'browUp', 'browDown', 'smile', 'mouthOpen', 'mouthWide', 'mouthRound', 'fear')]
for q in PARTS:
    q.foot = q.pos + q.morphs.pop('_foot')
    q.morphs = {k: q.morphs.get(k, np.zeros_like(q.pos)) for k in EXTRA} if q.name.startswith(('jaw', 'brow', 'lid')) else {}
# the atlas must be the same for both densities: it is laid out from the basic parts and kept
at = os.path.join(WORK, f'knacker_atlas{SFX}.npz')
DENS = {'skull': 1.55, 'jaw': 1.6, 'browL': 1.8, 'browR': 1.8, 'lidL': 1.8, 'lidR': 1.8}
if ULTRA and not os.path.exists(at):
    raise SystemExit('build the basic file first: the denser meshes use its atlas')
keep = {}
if ULTRA:
    d = np.load(at)
    for q in PARTS:
        for k in np.unique(q.piece):
            i = q.piece == k
            a_, b_ = d[f'{q.name}_{k}']
            q.uv[i] = q.uv[i] * a_ + b_
else:
    raw = [q.uv.copy() for q in PARTS]
    pack_parts(PARTS, .003, DENS)
    for q, r_ in zip(PARTS, raw):
        for k in np.unique(q.piece):
            i = np.nonzero(q.piece == k)[0]
            sc = (np.ptp(q.uv[i], 0) / np.maximum(np.ptp(r_[i], 0), 1e-9)).mean()
            keep[f'{q.name}_{k}'] = np.array([[sc, sc], (q.uv[i] - r_[i] * sc).mean(0)])
    np.savez(at, **keep)
face_ = [q for q in PARTS if q.morphs]
MESH = [Part.join('m_body', 'leather_clay', [q for q in PARTS if not q.morphs]), Part.join('m_face', 'leather_clay', face_)]
OUTFILE = next((x for x in sys.argv[1:] if x.endswith('.glb')), TMP + 'fast.glb' if FAST else OUT)
if ULTRA:
    write_glb(OUTFILE, rig, MESH, {'leather_clay': dict(roughness=.8)})
    sys.exit()

# ==== gear ==================================================================================================================================
HULL_P = PARTS[0]
arm_ = HULL_P.w[:, [i for i, n in enumerate(rig.names) if n.startswith(('upperArm', 'foreArm', 'hand', 'shoulder'))]].sum(1)
TRUNK_F = HULL_P.tris[(arm_[HULL_P.tris] < .25).all(1)]                                             # belt and sacks lie around the jar, not around the arms
HULL = Surface(HULL_P.pos, TRUNK_F)
GR = Gear(rig)
rg_ = np.random.default_rng(5)
# the lamp post
post = lambda G: np.asarray(G, float) @ TOOL.T + GRIP
club = lambda name, G, kind, **kw: GR.add(name, post(G), kind, 'w_lamppost', **kw)
ys = np.array([-.36, -.35, -.30, -.10, .15, .40, .66, .83, .87])
flute = np.where(np.arange(12) % 2, .80, 1.08)
G = np.array([[V(math.cos(a) * r * k, y, math.sin(a) * r * k) + V(.010 * math.sin(y * 4), 0, .012 * math.sin(y * 3 + 1)) for a, k in zip(np.linspace(0, 2 * math.pi, 12, endpoint=False), flute)] for y, r in zip(ys, [.02, .040, .041, .037, .036, .036, .038, .045, .02])])
club('post', G, 'iron', density=.8)
for i, (y, r) in enumerate(((-.27, .056), (.20, .052), (.56, .053), (.80, .060))):
    club(f'ring{i}', lathe([(.03, y - .028), (r, y - .026), (r * 1.08, y - .010), (r * .92, y), (r * 1.08, y + .012), (r, y + .028), (.03, y + .030)], 8, (.010 * math.sin(y * 4), 0, .012 * math.sin(y * 3 + 1))), 'iron')
G = lathe([(.03, -.130), (.049, -.125), (.052, -.06), (.047, 0), (.052, .06), (.049, .115), (.03, .120)], 10)
club('wrap', G, 'binding')
# the paving that came out with it: one big sett and a rest of its bed
r = np.random.default_rng(9)
G = lathe([(.001, -.53), (.085, -.525), (.118, -.47), (.122, -.40), (.095, -.345), (.05, -.325), (.001, -.32)], 9, (.012, 0, -.01), ex=1.2)
club('sett', G + r.normal(0, .010, G.shape), 'stone')
G = lathe([(.001, -.58), (.05, -.575), (.066, -.54), (.058, -.50), (.001, -.49)], 7, (-.055, .02, .045))
club('sett2', G + r.normal(0, .007, G.shape), 'stone')
# ladder bar with knobs
club('bar', tube([(-.215, .775, .012), (-.20, .775, .012), (0, .79, 0), (.18, .772, -.01), (.215, .755, -.014)], [.012, .018, .020, .018, .012], 7, up=(0, 1, 0)), 'iron')
for x, y in ((-.225, .775), (.225, .752)):
    club(f'knob{x}', lathe([(.001, -.036), (.022, -.028), (.034, 0), (.022, .028), (.001, .036)], 8, (x, y, .012 if x < 0 else -.014)), 'brass')
# head: the smashed lantern
yB, yT = .915, 1.275
club('seat', lathe([(.035, .83), (.052, .85), (.050, .875), (.085, .895), (.150, .912), (.156, .930), (.145, .938), (.04, .935)], 12), 'iron')
for i in range(6):
    a = i / 6 * 2 * math.pi + .2
    d = V(math.cos(a), 0, math.sin(a))
    bow = {1: .10, 4: -.07}.get(i, rg_.uniform(-.01, .02))
    club(f'bar{i}', tube([d * .140 + V(0, yB, 0), d * (.170 + bow) + V(0, lerp(yB, yT, .5), 0), d * .205 + V(0, yT, 0)], [.0125, .0125, .0125], 4), 'iron', density=.7)
    e = V(math.cos(a + math.pi / 3), 0, math.sin(a + math.pi / 3))
    for lowr in ((True, False) if i % 3 == 0 else (i % 2 == 0,)):
        y0, y1 = (yB + .01, yB + rg_.uniform(.12, .27)) if lowr else (yT - .005, yT - rg_.uniform(.10, .22))
        k0 = .140 if lowr else .200
        GR.shard(f'tooth{i}{lowr}', post(d * k0 + V(0, y0, 0)), post(e * k0 + V(0, y0, 0)), post(lerp(d, e, rg_.uniform(.25, .75)) * (.215 + .05 * rg_.random()) + V(0, y1, 0)), .012, 'glass', 'w_lamppost')
club('roof', lathe([(.001, 1.44), (.030, 1.435), (.036, 1.405), (.024, 1.385), (.060, 1.365), (.150, 1.325), (.235, 1.285), (.245, 1.265), (.232, 1.262), (.10, 1.305), (.001, 1.32)], 12, (.022, 0, .012), axis=(.10, 1, .04)), 'copper')
club('burner', lathe([(.03, .93), (.030, .965), (.052, .975), (.050, .995), (.020, 1.0), (.017, 1.05), (.001, 1.055)], 8), 'brass')
# candles in the neck of his head: the tribe's idea of a crown
up_h = norm(H1 - H0)
fr = rot_between(V(0, 1, 0), up_h)
top_c = H1 + up_h * -.02
rc_ = np.random.default_rng(23)
for i, (a, d, hgt, r) in enumerate(((.3, .062, .135, .026), (1.5, .066, .075, .023), (2.5, .064, .165, .025), (3.6, .066, .095, .027), (4.7, .062, .120, .022), (5.5, .066, .055, .024), (0, 0, .200, .029))):
    b = top_c + fr @ V(math.cos(a) * d, 0, math.sin(a) * d)
    t = norm(up_h + (fr @ V(math.cos(a), 0, math.sin(a))) * (.22 * (d > 0)) + rc_.normal(0, .05, 3))
    G = lathe([(r * 1.05, -.12), (r * 1.10, .02), (r * .98, hgt * .5), (r * 1.06, hgt * .85), (r * .98, hgt), (r * .55, hgt - .008), (.0035, hgt - .010), (.0045, hgt + .012), (.0005, hgt + .032)], 7, axis=t)
    G[2:5] += rc_.normal(0, r * .07, G[2:5].shape)
    GR.add(f'candle{i}', G + b, 'wax', 'head')
for i, a in enumerate((.9, 2.05, 3.1, 4.1, 5.15)):                                                       # broken panes stuck between them
    d = fr @ V(math.cos(a), 0, math.sin(a))
    sd = np.cross(up_h, d)
    b = top_c + d * .098
    GR.shard(f'crown{i}', b + sd * .032 - up_h * .03, b - sd * .032 - up_h * .03, b + d * .05 + sd * rc_.uniform(-.02, .02) + up_h * rc_.uniform(.10, .19), .008, 'glass', 'head')
# wire that holds his brows and the crack in the forehead
for i, (a, b) in enumerate(((V(.02, 1.80, .30), V(-.03, 1.76, .32)),)):
    pass
# belt: a rope as thick as a wrist, and what hangs from it
YB_ = .745
def girdle(a, y, gap=.0):
    d = V(math.sin(a), 0, math.cos(a))
    return HULL.out(V(0, y, .01), d, .8) + d * gap
yb = lambda a: YB_ - .040 * math.cos(a) + .010 * math.sin(3 * a)
A_ = np.linspace(0, 2 * math.pi, 25)
ring_ = np.array([girdle(a, yb(a), .016) for a in A_[:-1]])
rad = np.linalg.norm(ring_ * [1, 0, 1], axis=1)
rad = np.maximum(rad, np.minimum(np.roll(rad, 1), np.roll(rad, -1)))
ring_ = np.stack([np.sin(A_[:-1]) * rad, ring_[:, 1], np.cos(A_[:-1]) * rad], 1)
ring_ = np.concatenate([ring_, ring_[:1]])
hipw = lambda c: rig.mix(1, hips=np.array([.7]), spine=np.array([.3]))[0]
for k, dy in ((0, 0.0), (1, .034)):
    G = tube(ring_ + V(0, dy, 0) - (0 if k == 0 else 1) * V(0, 0, 0), .021, 6, up=(0, 1, 0), phase=k)
    GR.add(f'rope{k}', G, 'rope', 'hips', w=rig.mix(G.shape[0] * 6, hips=np.full(G.shape[0] * 6, .7), spine=np.full(G.shape[0] * 6, .3)), rest=False, density=.8)
hang = lambda deg, out=.03: girdle(math.radians(deg), yb(math.radians(deg)), out)
# three lanterns: one swings on the pivot of the game
LP = P['lanternPivot']
GR.lantern('lan0', LP + V(0, .01, .045), .46, 'lanternPivot', 1)
q_ = hang(-148, .055)
GR.lantern('lan1', q_, .36, 'hips', 2, rest=False)
q_ = hang(118, .05)
GR.lantern('lan2', q_ + V(0, -.02, 0), .30, 'hips', 3, rest=False)
# the good pot: the only whole thing about him
q_ = hang(-34, .085)
c = q_ + V(0, -.175, .012)
GR.add('pot', lathe([(.001, -.085), (.070, -.083), (.098, -.060), (.112, -.010), (.106, .040), (.094, .066), (.100, .080), (.092, .082), (.084, .062), (.095, .0), (.060, -.060), (.001, -.068)], 14, c), 'enamel', 'hips', rest=False, density=1.25)
GR.add('pothandle', tube([c + V(math.cos(a) * .102, .060 + math.sin(a) * .105, 0) for a in np.linspace(0, math.pi, 9)], .0055, 5, up=(0, 0, 1)), 'iron', 'hips', rest=False, density=.6)
for i, a in enumerate((.2, 2.9)):
    GR.add(f'potear{i}', lathe([(.001, -.014), (.016, -.012), (.017, .012), (.001, .014)], 6, c + V(math.cos(a) * .102, .058, math.sin(a) * .06)), 'iron', 'hips', rest=False, density=.6)
# ladle and mug
q_ = hang(62, .035)
GR.add('ladle', tube([q_ + V(0, .02, 0), q_ + V(.004, -.10, .012), q_ + V(.008, -.235, .018), q_ + V(.008, -.262, .028)], [(.012, .004), (.008, .003), (.009, .004), (.012, .005)], 5, up=(1, 0, 0)), 'brass', 'hips', rest=False, density=.8)
GR.add('ladlecup', lathe([(.001, -.040), (.030, -.032), (.045, 0), (.041, 0), (.026, -.026), (.001, -.032)], 9, q_ + V(.008, -.262, .066), axis=(0, .5, 1)), 'brass', 'hips', rest=False)
q_ = hang(178, .05)
GR.add('mug', lathe([(.001, -.17), (.050, -.168), (.058, -.12), (.047, -.05), (.052, -.03), (.044, -.032), (.040, -.10), (.001, -.15)], 10, q_), 'pot', 'hips', rest=False)
# chain of candle snuffers across the chest, trophies of one lamplighter after the other
pts = []
for t in np.linspace(0, 1, 26):
    a, y = math.radians(lerp(-62, 78, t)), lerp(1.36, .80, t ** .92) - .05 * math.sin(math.pi * t)
    pts.append(HULL.out(lerp(T0, T1, np.clip((y - T0[1]) / (T1[1] - T0[1]), 0, 1)), V(math.sin(a), 0, math.cos(a)), .8) + V(math.sin(a), 0, math.cos(a)) * .010)
pts = smooth_line = np.array(pts)
for _ in range(4):
    pts[1:-1] = np.maximum(pts[1:-1] * V(1, 1, 1), 0) * 0 + (pts[:-2] + 2 * pts[1:-1] + pts[2:]) / 4
nr_ = norm(pts * [1, 0, 1])
pts = pts + nr_ * .012
bw = lambda c: BODY(np.asarray(c, np.float32)[None], True)[1][0]
GR.chain('chain', pts, .068, .0062, 'chest', bw, rest=False, seg=3)
for i, t in enumerate((.16, .33, .50, .67, .84)):
    k = t * (len(pts) - 1)
    c = lerp(pts[int(k)], pts[int(k) + 1], k % 1) + norm(pts[int(k)] * [1, 0, 1]) * .020
    s_ = (1.0, .8, 1.15, .85, 1.0)[i]
    G = lathe([(.001, -.022), (.010, -.026), (.011, -.040), (.018, -.048), (.040, -.105), (.045, -.108), (.043, -.114), (.034, -.104), (.001, -.055)], 7, c, axis=(rc_.uniform(-.1, .1), 1, rc_.uniform(-.05, .12))) if True else None
    G = (G - c) * s_ + c
    GR.add(f'snuffer{i}', G, ('brass', 'iron', 'copper', 'iron', 'brass')[i], 'chest', w=np.repeat(bw(c)[None], G.shape[0] * 7, 0), rest=False)
# staples that hold his shards together (tinker's rivets)
def staple(name, a, b, F_, bone, thick=.0062):
    a, b = V(*a), V(*b)
    G = []
    for q0 in (a, lerp(a, b, .33), lerp(a, b, .67), b):
        q0 = q0.astype(np.float32)[None]
        g_ = grad(F_, q0)
        G.append((q0 - g_ * F_(q0)[:, None] + g_ * .006)[0])
    n0 = [grad(F_, V(*q0).astype(np.float32)[None])[0] for q0 in G]
    path = [G[0] - n0[0] * .025, G[0] + n0[0] * .004, G[1] + n0[1] * .007, G[2] + n0[2] * .007, G[3] + n0[3] * .004, G[3] - n0[3] * .025]
    GR.add(name, tube(path, thick, 4, up=n0[1]), 'iron', bone, rest=False, density=.7, w=None if bone else np.repeat(bw(lerp(a, b, .5))[None], 24, 0))
for i, (a, b) in enumerate((((-.05, 1.845, .24), (.045, 1.825, .25)), ((-.135, 1.69, .20), (-.150, 1.635, .17)), ((.05, 1.88, .20), (.085, 1.80, .22)))):
    staple(f'st{i}', a, b, SKULL, 'head', .005)
for i, (a, b) in enumerate((((.02, 1.05, .40), (.11, 1.03, .40)), ((-.02, .96, .42), (.05, .90, .42)), ((.30, 1.18, .22), (.33, 1.09, .24)), ((-.31, 1.13, .24), (-.35, 1.05, .20)))):
    staple(f'sb{i}', a, b, BODY, None, .0075)

# ==== kilt: three old sacks ====================================================================================================================
cv, cf = compact(HULL_P.pos, TRUNK_F)[:2]
def kilt(name, a0, a1, nc, nr, y_top, y_bot, flare, key, lift, wrap):
    a = np.linspace(a0, a1, nc, endpoint=not wrap)
    G = np.zeros((nr, nc, 3))
    for c, x in enumerate(a):
        d = V(math.sin(x), 0, math.cos(x))
        r0 = np.linalg.norm(girdle(x, y_top + yb(x) - YB_) * [1, 0, 1]) + .008 + lift
        r1 = max(np.linalg.norm(girdle(x, .62) * [1, 0, 1]), r0 * .9) + .012 + lift
        for r in range(nr):
            t = r / (nr - 1)
            G[r, c] = d * (lerp(r0, r1, min(1, t * 2.2)) + flare * t + .006 * math.sin(x * 11 + r) * t) + V(0, lerp(y_top + yb(x) - YB_, y_bot + .05 * math.sin(x * 3 + 1) + .03 * math.sin(x * 7), t), 0)
    f = grid_faces(nc, nr, wrap)
    hv, hf = subdivide(G.reshape(-1, 3), f, 2)
    pn = smoothstep(.055, .02, (y_top + yb(np.arctan2(hv[:, 0], hv[:, 2])[0]) - hv[:, 1]))
    top_y = np.array([y_top + yb(x) - YB_ for x in np.arctan2(hv[:, 0], hv[:, 2])])
    pn = 1 - smoothstep(.012, .05, top_y - hv[:, 1])
    sim = cached('knacker_' + name, [hv, pn, key, cv[::37]], lambda: cloth_sim(hv, hf, [(cv, cf)], pins=pn, frames=45, stiff=16, bend=2.5, mass=.45, damp=6, collide_dist=.005, thickness=.005, grow=.10))['v']
    hi = smooth_mesh(sim, hf, 1, .5)
    G = sim[:nr * nc].reshape(G.shape)
    v = G.reshape(-1, 3)
    low, sd = smoothstep(.70, .42, v[:, 1]), smoothstep(-.10, .10, v[:, 0])
    p = grid_part(name, 'cloth_rags', G, wrap, False, rig.mix(len(v), hips=1 - .62 * low, thighL=.62 * low * sd, thighR=.62 * low * (1 - sd)))
    if (p.nrm * (p.pos * [1, 0, 1])).sum() < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    p.param, p.kind = p.uv / p.uv.max(0), name
    return p, (hi, hf)


CLOTH = [kilt('kilt', -math.pi, math.pi, 40, 8, .745, .345, .045, 'b', .0, True), kilt('apron', -.75, .62, 10, 7, .755, .300, .055, 'a', .016, False)]
RAGS = [c[0] for c in CLOTH]
pack_parts(RAGS, .006, {'apron': 1.15})

# ==== eyes =====================================================================================================================================
eyes = []
COVER = 1.75
for s in 'LR':
    c = EYE[s] + V(0, 0, -.034)
    th = np.r_[.02, .22, .45, .70, .95, 1.25, 1.5, COVER]
    G = np.array([[c + .0375 * V(math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t)) for a in np.linspace(0, 2 * math.pi, 14, endpoint=False)] for t in th])
    uv = eye_uv(th, 14, COVER)
    q = grid_part('eye' + s, 'glow_eyes', G, True, False, rig.one(G.shape[0] * 14, 'eye' + s), uv=uv)
    if (q.nrm * (q.pos - c)).sum() < 0:
        q.tris, q.nrm = q.tris[:, ::-1], -q.nrm
    q.uv = q.uv * [.5, 1] + [.5 * (s == 'R'), 0]
    eyes.append(q)
GR.pack(.004, {'pot': 1.2, 'sett': .8})
rig._place()
count = {q.name: len(q.tris) for q in PARTS}
kinds_ = {}
for q in GR.parts:
    kinds_[q.name.rstrip('0123456789.-TrueFals')] = kinds_.get(q.name.rstrip('0123456789.-TrueFals'), 0) + len(q.tris)
log('gear', kinds_)
log('triangles', count, 'gear', sum(len(q.tris) for q in GR.parts), 'rags', sum(len(q.tris) for q in RAGS), 'eyes', sum(len(q.tris) for q in eyes), 'ALL', sum(len(q.tris) for q in PARTS + GR.parts + RAGS + eyes))
if GEO:
    its = [dict(v=q.pos, f=q.tris, color=c, rough=.8, **({'uv': None} if False else {})) for q, c in [(MESH[0], (.45, .33, .26)), (MESH[1], (.55, .42, .33)), *[(q, (.35, .30, .24)) for q in RAGS], *[(q, {'glass': (.4, .7, .75), 'wax': (.7, .65, .5), 'brass': (.6, .45, .2), 'enamel': (.7, .7, .7)}.get(q.kind, (.25, .25, .26))) for q in GR.parts], *[(q, (.3, .7, 1)) for q in eyes]]]
    vs = {'front': ([0, 1.1, 5.6], [0, .95, 0], 25), 'q': ([3.3, 1.5, 4.5], [0, .95, 0], 25), 'back': ([-2.8, 1.6, -4.8], [0, .95, 0], 25), 'face': ([.45, 1.74, 1.6], [0, 1.70, .10], 26)}
    W_ = Image.new('RGB', (1760, 620))
    for k, (n, v) in enumerate(vs.items()):
        render(its, TMP + f'g{k}.png', v, (440, 620), 8)
        W_.paste(Image.open(TMP + f'g{k}.png').convert('RGB'), (k * 440, 0))
    W_.save(TMP + 'geo.jpg', quality=88)
    sys.exit()

# ==== bakes ==================================================================================================================================
BS, RS, GS = (1024, 512, 512) if FAST else (2048, 1024, 1024)
joined = lambda ps: Part.join('x', '', ps)
flat_n = np.array([.5, .5, 1], np.float32)
up2 = lambda a, n: np.asarray(Image.fromarray(np.clip(a, 0, 1).astype(np.float32)).resize((n, n), Image.BICUBIC))
half = lambda a_, s_: np.asarray(to_img(a_).resize((s_, s_), Image.LANCZOS), np.float32) / 255


def mask_of(ps, size, grow=.4):
    q = joined(ps)
    return rasterize(q.uv, q.tris, size, np.zeros((len(q.pos), 1)), grow=grow)[1]


gj, rj, cj = joined(GR.parts), joined(RAGS), joined(PARTS)
STILL = [q for q in PARTS if not q.name.startswith('loose')]


def bake_clay():
    n, M = np.zeros((BS, BS, 3), np.float32) + flat_n, np.zeros((BS, BS), bool)
    for q in PARTS:
        if q.kind == 'lid':
            continue
        b_ = bake([q], (CLAY[q.name + '_v'], CLAY[q.name + '_f']), BS, ao=False, extrusion=.010 if q.name in ('body',) else .006, ray=.024 if q.name == 'body' else .014)['normal']
        m = mask_of([q], BS)
        n[m] = b_[m]
    a = np.ones((BS // 2, BS // 2), np.float32)
    for ps, occ in ((STILL, [(gj.pos, gj.tris), (rj.pos, rj.tris)]), ([q for q in PARTS if q.name.startswith('loose')], [])):
        b_ = bake(ps, None, BS // 2, normal=False, ao_samples=40, ao_dist=.16, occluders=occ)['ao']
        m = mask_of(ps, BS // 2, 1.0)
        a[m] = b_[m]
    return {'n': n, 'ao': a}


def bake_rags():
    n, a = np.zeros((RS, RS, 3), np.float32) + flat_n, np.ones((RS, RS), np.float32)
    for q, (_, hi) in zip(RAGS, CLOTH):
        b_ = bake([q], hi, RS, ao=False, extrusion=.02, ray=.045)['normal']
        m = mask_of([q], RS)
        n[m] = b_[m]
    return {'n': n, 'ao': bake(RAGS, None, RS, normal=False, ao_samples=32, ao_dist=.12, occluders=[(cj.pos, cj.tris), (gj.pos, gj.tris)])['ao']}


bc = cached(f'knacker_bake_clay{BS}', [cj.pos, cj.uv, cj.nrm, CLAY['body_v'][::97], gj.pos, 2], bake_clay)
br = cached(f'knacker_bake_rags{RS}', [rj.pos, rj.uv, CLOTH[0][1][0], 1], bake_rags)
bg = cached(f'knacker_bake_gear{GS}', [gj.pos, gj.uv, 1], lambda: {'ao': bake(GR.parts, None, GS, normal=False, ao_samples=24, ao_dist=.08)['ao']})


def fill_ao(a_, M, lo=0.0, k=1.0):
    return lerp(1, np.clip(push_pull(blur(a_, .7)[..., None], M)[..., 0], lo, 1), k).astype(np.float32)


# ==== textures ===============================================================================================================================
def tint_of(k, P_, tag, q):
    """Colour and gloss of the shard k: most are what the vessel was made of, every third comes from somewhere else in the village."""
    base = np.array([[.170, .160, .158], [.400, .195, .110], [.385, .415, .440], [.330, .140, .080], [.540, .470, .350], [.250, .165, .120]])[tag]
    id_ = P_.id[k]
    id_ = np.where(tag == JUG, np.where(id_ > .84, id_, id_ * .55), id_)                                 # the head is one jug with few mends: a face must read as a face
    c, gloss = base.copy(), np.array([0, .30, .88, .10, .80, .02])[tag]
    pot = (tag > 0) & (tag < HAND)
    for lo, hi, col, gl, w in ((.50, .58, (.105, .075, .060), .92, .9), (.58, .74, (.600, .530, .400), .86, .9), (.74, .90, (.390, .425, .455), .90, .9), (.90, 1.0, (.130, .235, .150), .95, .85)):
        m = pot & (id_ >= lo) & (id_ < hi)
        c[m], gloss[m] = lerp(c[m], np.array(col), w), gl
    c *= (1 + .34 * (P_.id[(k * 7 + 3) % len(P_.id)] - .5))[:, None]
    return c, gloss, id_


def paint_clay(size, nbase, ao):
    A, M, K = np.zeros((size, size, 10), np.float32), np.zeros((size, size), bool), np.full((size, size), -1, np.int16)
    for i, q in enumerate(PARTS):
        a_, m = rasterize(q.uv, q.tris, size, np.c_[q.pos, q.nrm, q.foot, 1 / (q.texels * size)], grow=1.2)
        A[m], M[m], K[m] = a_[m], True, i
    a, occ = A[M], ao[M]
    p, n, q, tx = a[:, :3], norm(a[:, 3:6]), a[:, 6:9].astype(np.float32), a[:, 9]
    nm = np.array([x.name for x in PARTS])[K[M]]
    N = len(p)
    trunk = np.char.startswith(nm, 'body') | np.char.startswith(nm, 'loose')
    loose = np.char.startswith(nm, 'loose')
    tag, k_, e, cr, gone, ln = np.full(N, JUG), np.zeros(N, int), np.full(N, 1., np.float32), np.zeros(N, np.float32), np.zeros(N, bool), np.zeros(N, int)
    for s0 in range(0, N, 400000):
        i = np.nonzero(trunk[s0:s0 + 400000])[0] + s0
        if len(i):
            h_, c_, kk, ee, tg, _ = relief(q[i])
            tag[i], k_[i], e[i], cr[i] = tg, kk, ee, c_
            gone[i], ln[i] = (PB.gone[kk] | (PB.loose[kk] > 0)) & (tg != ASH_) & ~loose[i], PB.loose[kk]
    head = np.isin(nm, ('skull', 'jaw'))
    i = np.nonzero(head)[0]
    _, c_, kk, ee = head_relief(q[i], None)
    k_[i], e[i], cr[i] = kk, ee, c_
    inner = np.zeros(N, bool)
    inner[i] = jug(q[i]) < -.012
    log('texels', N, round(time.time() - t0, 1), 's')
    n1, n2, n3 = fbm(p.astype(np.float32) * 9, 4, 61), fbm(p.astype(np.float32) * 38, 4, 63), fbm(p.astype(np.float32) * 170, 3, 65)
    n4 = fbm(p.astype(np.float32) * 420, 2, 66)
    col, gloss, id_ = np.zeros((N, 3)), np.zeros(N), np.zeros(N)
    for m, P_ in ((trunk, PB), (head, PH)):
        col[m], gloss[m], id_[m] = tint_of(k_[m], P_, tag[m], q[m])
    m = ~trunk & ~head
    col[m], gloss[m], id_[m], e[m] = (.36, .29, .215), .45, .3, 1
    pot = (tag > 0) & (tag < HAND)
    y = p[:, 1]
    # painted bands and leaves in cobalt on the stoneware, brown running glaze on the head
    blue = (gloss > .7) & (col[:, 2] > col[:, 0])
    s_ = y * 1.0
    line = np.exp(-((np.mod(s_, .098) - .03) / .0045) ** 2) + np.exp(-((np.mod(s_, .098) - .042) / .0025) ** 2)
    ang = np.arctan2(p[:, 0], p[:, 2])
    leaf = smoothstep(.72, .80, np.sin(ang * 13 + 2.2 * np.sin(s_ * 64)) * np.cos((np.mod(s_, .098) - .074) * 60))
    col = lerp(col, np.array([.055, .085, .235]), (blue * pot * np.clip(line + leaf, 0, 1) * (.55 + .6 * n2) * smoothstep(.32, .42, n1))[:, None])
    # slip painting on the red ware: a wavy line between two straight ones, dots; on the cream ware the same in brown
    red = pot & (id_ < .50) & np.isin(tag, (JAR, BRICK))
    cream = pot & (col[:, 0] > .50) & ~head
    ps = np.mod(s_, .150)
    slip = np.exp(-((ps - .050 - .012 * np.sin(ang * 19)) / .0050) ** 2) + np.exp(-((ps - .022) / .0032) ** 2) + np.exp(-((ps - .080) / .0032) ** 2) + smoothstep(.55, .75, np.cos(ang * 38) * np.exp(-((ps - .108) / .008) ** 2))
    slip = np.clip(slip, 0, 1) * smoothstep(.30, .40, n1) * (.6 + .5 * n2)
    col = lerp(col, np.array([.66, .57, .41]), (slip * red * .85)[:, None])
    col = lerp(col, np.array([.170, .075, .035]), (slip * cream * .85)[:, None])
    gloss = np.where(red, np.maximum(gloss, slip * .75), gloss)
    hd = head | np.isin(nm, ('browL', 'browR', 'lidL', 'lidR'))
    run = 1.800 - .16 * fbm(np.stack([ang * 5.5, ang * 0, ang * 0 + 2], 1), 3, 71) - .035 * np.abs(np.sin(ang * 9 + 2 * n1)) + .02 * p[:, 2]
    drip = hd * smoothstep(-.004, .003, y - run)
    lipd = hd * np.exp(-((y - run) / .006) ** 2)
    col = lerp(col, np.array([.150, .080, .045]) * (.8 + .7 * n2)[:, None], (drip * .92)[:, None])
    gloss = np.where(drip > .5, .85, gloss)
    col = np.where(hd[:, None], np.clip(col * 1.22, 0, .75), col)
    # clay speckle, throwing lines, fine craquelure of the glaze
    col *= (1 + (n2 - .5) * np.where(gloss > .4, .30, .60) + (n3 - .5) * np.where(gloss > .4, .16, .40))[:, None]
    crq, _ = lattice(q * np.array([1, 1, 1], np.float32), .017, 5)
    crq = np.exp(-(crq / .00055) ** 2) * (gloss > .4) * smoothstep(.40, .60, n1 + .2 * (n2 - .5))
    col *= (1 - .22 * crq)[:, None]
    # chipped glaze and broken edges show the raw fired body
    chip = smoothstep(.60, .63, fbm(q * 34, 4, 73) + .16 * np.exp(-e / .010)) * (pot | hd) * ~inner
    edge = np.exp(-np.maximum(e - .004, 0) / .0060) * (n2 > .33) * (pot | hd) * ~gone * ~inner
    raw = np.clip(chip * .9 + edge, 0, 1)
    rawc = np.where((id_ > .5)[:, None], np.array([.58, .45, .33]), np.array([.60, .32, .19]))
    col = lerp(col, rawc * (.7 + .6 * n3)[:, None], (raw * .85)[:, None])
    gloss = gloss * (1 - raw)
    # soot of the fire that made him: licks upwards from every joint and from the feet
    lick = fbm(p * np.array([15, 4.5, 15]), 4, 75)
    soot = np.clip(smoothstep(.47, .70, lick) * .85 + smoothstep(.42, .0, y) * .45 + (1 - occ) * .75, 0, 1) * np.where(hd, .55, .85)
    col = lerp(col, np.array([.040, .036, .036]) * (.7 + .8 * n2)[:, None], (soot * .62)[:, None])
    gloss = gloss * (1 - .45 * soot)
    # hands and feet: raw lumps, finger marks, caked
    # ash heart
    ash = (tag == ASH_) | gone | inner
    clk, cid = lattice(q + (n2[:, None] - .5).astype(np.float32) * .02, .034, 9)
    crumb = smoothstep(.0, .010, clk)
    ac = np.array([.150, .143, .142]) * (.45 + .75 * crumb)[:, None] * (.62 + .9 * n2)[:, None] * (.7 + .7 * cid)[:, None]
    ac = lerp(ac, np.array([.47, .46, .455]) * (.6 + .7 * n3)[:, None], (smoothstep(.46, .70, n2 + .20 * n[:, 1] + .16 * (n1 - .5)) * .62)[:, None])
    col = np.where(ash[:, None], ac, col)
    gloss = np.where(ash, 0, gloss)
    # ash dust on what looks up
    dust = smoothstep(.35, 1.0, n[:, 1] + (n1 - .5) * .9) * (.35 + .9 * n2) * ~ash
    col = lerp(col, np.array([.43, .42, .41]), np.clip(dust * .42, 0, .5)[:, None])
    gloss *= 1 - np.clip(dust * 1.1, 0, .9)
    deep = np.clip(cr, 0, 1) * ~ash * ~inner
    col = lerp(col, np.array([.022, .021, .023]), (deep * .93)[:, None])
    # ---- the light inside, in three steps
    where = fbm(q * 2.3, 2, 81)
    run_ = smoothstep(.34, .66, fbm(q * 9, 3, 83))                                                   # the light comes and goes along a crack
    vein = smoothstep(.55, 1.0, deep) ** 2 * (.10 + .75 * run_) * np.where(tag == HAND, .45, 1)
    face_f = np.where(hd, smoothstep(.02, .10, p[:, 2] - .10) * smoothstep(1.86, 1.80, y), 0)          # his face stays readable: eyes and mouth burn, the rest only when he is nearly done
    r = vein * smoothstep(.565, .62, where) * .55 * (1 - face_f)
    g = vein * smoothstep(.47, .54, where) * .75 * (1 - .8 * face_f)
    b = vein * smoothstep(.30, .42, where) * 1.0 * (1 - .55 * face_f)
    hair, _ = lattice(bent(q) + bent_h(q) * .0, .092, 13)                                              # new cracks run through the shards
    hr = np.exp(-(hair / (.0011 + .0016 * n2)) ** 2) * (pot | hd) * ~inner * ~gone
    b = np.maximum(b, hr * smoothstep(.50, .62, n1) * .55 * (1 - .8 * face_f))
    g = np.maximum(g, hr * smoothstep(.62, .70, n1) * .35 * (1 - face_f))
    col *= (1 - .28 * hr)[:, None]
    seam = np.exp(-(clk / (.0022 + .0030 * n2)) ** 2)                                                  # embers between the crumbs
    hole = gone * smoothstep(.0, .035, e)
    fire = seam ** 2 * smoothstep(.44, .66, n1) * (.25 + .9 * run_) + .045 * smoothstep(.45, .7, n1)
    st = np.array([0] + [STAGE[i] for i in LOOSE])[ln]
    r = np.where(gone, np.where(st == 0, .85, .30) * fire * hole, r)
    g = np.where(gone, np.where(st == 1, .75, .15) * fire * hole, g)
    b = np.where(gone, np.where(st == 2, .80, .25) * fire * hole, b)
    a_ = (tag == ASH_) & ~hd
    r = np.where(a_, seam ** 2 * smoothstep(.62, .76, n1) * .30, r)
    g = np.where(a_, seam ** 2 * smoothstep(.54, .68, n1) * .35, g)
    b = np.where(a_, seam ** 2 * smoothstep(.44, .60, n1) * .55, b)
    dp = np.clip((-jug(q[head]) - .012) / .03, 0, 1) if head.any() else 0
    glow_in = np.zeros(N)
    glow_in[head] = dp * (.12 + .32 * n1[head]) * (.5 + .5 * smoothstep(1.86, 1.70, y[head])) + .25 * (dp > 0) * seam[head]
    r = np.where(inner, glow_in, r)
    g, b = np.where(inner, glow_in * .35, g), np.where(inner, glow_in * .55, b)
    em = np.clip(np.stack([r, g, b], 1), 0, 1)
    # ---- fine height, gloss
    h = (n3 - .5) * .0011 * (1 - .75 * np.clip(gloss, 0, 1)) + (n4 - .5) * .0003 - crq * .00022 - chip * .0009 - hr * .0014 + drip * .0010 + lipd * .0008 + np.where(ash, (n3 - .5) * .0030 + crumb * .0030 + (n4 - .5) * .0010, 0)
    h = h + (tag == HAND) * ((n2 - .5) * .0040 + .0008 * np.sin((p[:, 0] + p[:, 2] + .5 * y) * 2 * math.pi / .0035 + 6 * n1))
    rough = np.clip(lerp(.90, .27, np.clip(gloss, 0, 1)) + (n2 - .5) * .16 + (n3 - .5) * .08, .16, 1)
    col *= (1 - .42 * np.clip(1 - occ, 0, 1))[:, None]
    G_ = lambda x, c=1: (lambda o: (o.__setitem__(M, np.asarray(x, np.float32).reshape(N, -1)), o)[1])(np.zeros((size, size, c), np.float32))
    H, T = push_pull(G_(h), M)[..., 0], push_pull(G_(tx), M)[..., 0]
    nor = blend_normals(nbase, height_to_normal(H, np.maximum(T, 1e-5)), .9)
    orm = push_pull(np.stack([ao, G_(rough)[..., 0], np.zeros((size, size), np.float32)], -1), M)
    return push_pull(G_(np.clip(col, 0, 1), 3), M), push_pull(nor, M), orm, push_pull(G_(em, 3), M)


def paint_rags(size, nbase, ao):
    A, M, K = np.zeros((size, size, 10), np.float32), np.zeros((size, size), bool), np.full((size, size), -1, np.int16)
    for i, q in enumerate(RAGS):
        a_, m = rasterize(q.uv, q.tris, size, np.c_[q.pos, q.param, q.metric - q.metric.min(0), (1 - q.param[:, 1]) * np.ptp(q.metric[:, 1]), 1 / (q.texels * size), q.pos[:, 1]], grow=1.2)
        A[m], M[m], K[m] = a_[m], True, i
    a, occ = A[M], ao[M]
    p, u, v, mu, mv, hd, tx = a[:, :3].astype(np.float32), a[:, 3], a[:, 4], a[:, 5], a[:, 6], a[:, 7], a[:, 8]
    N, ap = len(p), K[M] == 1
    n1, n2, n3 = fbm(p * 8, 4, 61), fbm(p * 34, 3, 63), fbm(p * 150, 2, 65)
    d, dn, r = Textile('hessian_230', .30).at(mu, mv, (.36, .36, .36), .85)
    lum = luminance(d) / .36
    pan = np.floor(u * 7 + .25 * np.sin(v * 5))                                               # sewn from several sacks
    pr = np.abs(np.sin(pan * 12.99 + 3.1) * 43758.5) % 1
    tone = np.where(ap[:, None], np.array([.36, .285, .20]), lerp(np.array([.235, .165, .115]), np.array([.17, .165, .175]), pr[:, None]) * (.8 + .6 * pr)[:, None])
    col = tone * lum[:, None] * (1 + (n1 - .5) * .8 + (n2 - .5) * .4)[:, None]
    seam = np.exp(-(np.abs(np.mod(u * 7 + .25 * np.sin(v * 5) + .5, 1) - .5) * 2 / .05) ** 2 * .5) * ~ap
    col *= (1 - .5 * seam)[:, None]
    # the mill's mark on the sack in front: a lantern in a ring, crossed out with soot
    cx, cy = u - .52, (v - .40) * 1.02
    W, H = np.ptp(mu[ap]) if ap.any() else 1, np.ptp(mv[ap]) if ap.any() else 1
    X_, Y_ = cx * W, (v - .42) * H
    R_ = np.hypot(X_, Y_)
    mark = np.exp(-((R_ - .098) / .0055) ** 2) + (np.abs(X_) < .030) * (np.abs(Y_ - .012) < .040) * (np.abs(np.abs(X_) - .025) < .006) + (np.abs(X_) < .036) * (np.abs(np.abs(Y_ - .012) - .040) < .005) + np.exp(-((np.hypot(X_, Y_ + .045) - .018) / .004) ** 2)
    col = lerp(col, np.array([.075, .045, .035]) * lum[:, None], (ap * np.clip(mark, 0, 1) * smoothstep(.30, .46, n2) * .85)[:, None])
    for s_ in (1, -1):
        col = lerp(col, np.array([.03, .028, .028]), (ap * np.exp(-((X_ + s_ * Y_ * .9 + (n1 - .5) * .03) / .011) ** 2) * (np.abs(X_) < .12) * smoothstep(.35, .55, n2 + .1) * .85)[:, None])
    lengthy = fbm(np.stack([mu * 13, mu * 0, mu * 0 + 3 + ap * 5], 1), 3, 71)
    hole_ = .012 + .100 * smoothstep(.38, .85, lengthy)
    pitch = .0075
    sway = mu + (.10 * np.clip(hole_ - hd, 0, 1)) * np.sin(hd * 70 + np.floor(mu / .02) * 2.3)
    th, ph_ = np.floor(sway / pitch), np.abs(np.mod(sway / pitch, 1) - .5) * 2
    r1 = np.abs(np.sin(th * 127.1 + 3.7) * 43758.5453) % 1
    fr = hole_ * (1 - r1 ** .7 * .9)
    alpha = np.where((hd < hole_) & ((ph_ > .70) | (hd < fr)), 0, 1.)
    rs, tear = np.random.default_rng(77), np.full(N, 9., np.float32)
    for w_, cnt in ((ap, 4), (~ap, 15)):
        if w_.any():
            W_, L_ = mu[w_].max(), hd[w_].max()
            for _ in range(cnt):
                x0, ln, sl = rs.uniform(0, W_), L_ * rs.uniform(.25, .7), rs.normal(0, .12)
                dd = np.abs(mu[w_] - x0 - sl * hd[w_] - (n2[w_] - .5) * .02) - .013 * rs.uniform(.4, 1.6) * np.clip(1 - hd[w_] / ln, 0, 1) ** .7
                tear[w_] = np.minimum(tear[w_], np.where(hd[w_] < ln, dd, 9))
            for _ in range(cnt // 2):
                tear[w_] = np.minimum(tear[w_], np.hypot(mu[w_] - rs.uniform(0, W_), hd[w_] - rs.uniform(.15, .85) * L_) - rs.uniform(.006, .02) * (.55 + .9 * n2[w_]))
    side = np.where(ap, np.minimum(mu, mu[ap].max() - mu) - .02 * n1, 9)
    tear = np.minimum(tear, side)
    alpha = np.where(tear < 0, 0, alpha)
    ed = np.clip(np.minimum(tear, hd - hole_), 0, 1)
    col = lerp(col, col * 1.7 + .02, (np.exp(-ed / .006) * .5)[:, None])
    singe = smoothstep(.45, .7, fbm(p * 9 + 5, 3, 67)) * np.exp(-ed / .035)
    col = lerp(col, np.array([.024, .021, .021]) * lum[:, None], (singe * .9)[:, None])
    col *= (1 - .45 * smoothstep(.50, .78, n1))[:, None]
    col *= (1 - .45 * np.clip(1 - occ, 0, 1))[:, None]
    # big stitches where the sacks meet
    st = seam * (np.mod(mv / .022, 1) < .55) * (np.abs(np.mod(u * 7 + .25 * np.sin(v * 5) + .5, 1) - .5) < .03)
    col = lerp(col, np.array([.45, .39, .29]), (st * .8)[:, None])
    h = (lum - 1) * .0011 + (n2 - .5) * .0024 + st * .002
    G_ = lambda x, c=1: (lambda o: (o.__setitem__(M, np.asarray(x, np.float32).reshape(N, -1)), o)[1])(np.zeros((size, size, c), np.float32))
    H_, T = push_pull(G_(h), M)[..., 0], push_pull(G_(tx), M)[..., 0]
    nor = blend_normals(nbase, blend_normals(height_to_normal(H_, np.maximum(T, 1e-5)), np.where(M[..., None], G_(dn, 3), flat_n), .6))
    orm = push_pull(np.stack([ao, G_(np.clip(.88 + .1 * (n2 - .5), .6, 1))[..., 0], np.zeros((size, size), np.float32)], -1), M)
    al = np.where(M, G_(alpha)[..., 0], 1)
    return push_pull(G_(np.clip(col, 0, 1), 3), M & (al > .5)), nor, orm, al


def paint_eyes(size=256):
    """Two eyes side by side: a cold flame that stands in the hollow, brightest in a small upright core."""
    out, em = np.zeros((size, 2 * size, 3), np.float32), np.zeros((size, 2 * size, 3), np.float32)
    yy, xx = np.mgrid[0:size, 0:size]
    u, w = ((xx + .5) / size * 2 - 1) * COVER, (1 - (yy + .5) / size * 2) * COVER
    for k in (0, 1):
        nn = fbm(np.stack([u * 5 + k * 9, w * 2.6, u * 0], -1).reshape(-1, 3), 4, 103).reshape(u.shape)
        core = np.exp(-((u / .17) ** 2 + ((w - .03) / .30) ** 2))
        ring = np.exp(-((np.hypot(u, w * .92) - .52 - .10 * (nn - .5)) / .13) ** 2)
        veil = np.exp(-(np.hypot(u, w) / .82) ** 4)
        heat = np.clip(core * 1.25 + ring * (.30 + .75 * nn) + veil * (.10 + .34 * smoothstep(.42, .75, nn)), 0, 1.2)
        e = heat[..., None] * lerp(np.array([.05, .24, .66]), np.array([.80, .96, 1.0]), smoothstep(.35, 1.0, heat)[..., None])
        out[:, k * size:(k + 1) * size], em[:, k * size:(k + 1) * size] = .04 + e * .10, e
    return np.clip(out, 0, 1), np.clip(em, 0, 1)


def uv_metres(p):
    a, b, c = (p.pos[p.tris[:, i]] for i in range(3))
    return round(float(math.sqrt(np.linalg.norm(np.cross(b - a, c - a), axis=1).sum() / np.abs(tri_area(p.uv, p.tris)).sum())), 4)


t0 = time.time()
mb = mask_of([q for q in PARTS if q.kind != 'lid'], BS, .4)
AO_C = fill_ao(up2(bc['ao'], BS), up2(mask_of(PARTS, BS // 2, .6).astype(np.float32), BS) > .5, .05, .95)
tc = cached(f'knacker_tex_clay{BS}', [src_.split('def ' + 'tint_of')[1].split('def ' + 'paint_rags')[0], cj.pos, cj.uv, bc['n'], AO_C], lambda: dict(zip('cnoe', paint_clay(BS, np.where(mb[..., None], bc['n'], flat_n), AO_C))))
log('clay texture', round(time.time() - t0, 1), 's')
mr, mg = mask_of(RAGS, RS, .3), mask_of(GR.parts, GS, .3)
rc_, rn_, ro_, ra_ = paint_rags(RS, np.where(mr[..., None], br['n'], flat_n), fill_ao(br['ao'], mr, .15, .95))
gc_, gn_, go_, ge_ = paint_gear(GR.parts, GS, fill_ao(bg['ao'], mg, .12, .95), soot=.8)
ec_, ee_ = paint_eyes()
log('all textures', round(time.time() - t0, 1), 's')

# ==== sockets, materials, file ================================================================================================================
sk = lambda n, bone, pos: rig.socket(n, bone, V(*pos), rig.rig_socket_rot(n) if n != 'weaponTip' else None)
rig.socket('weaponTip', 'w_lamppost', GRIP + TOOL @ V(0, 1.30, 0))
rig.socket('handR', 'handR', GRIP, rig.rig_socket_rot('handR'))
rig.socket('handL', 'handL', P['handL'] + V(-.03, -.17, .01), rig.rig_socket_rot('handL'))
sk('back', 'chest', (0, 1.30, -.42))
sk('chest', 'chest', (0, 1.20, .42))
rig.socket('head', 'head', V(0, 2.02, .10))
for s, x in (('L', 1), ('R', -1)):
    sk('arm' + s, 'foreArm' + s, P['foreArm' + s] + V(x * .16, -.15, 0))
    sk('hip' + s, 'hips', (x * .33, .72, 0))
rig.socket('lantern', 'lanternPivot', P['lanternPivot'] + V(0, -.24, .045))
MESH += [Part.join('m_rags', 'cloth_rags', RAGS), Part.join('m_gear', 'metal_gear', GR.parts), Part.join('m_eyes', 'glow_eyes', eyes)]
MATS = {
    'leather_clay': dict(color=tc['c'], normal=tc['n'], orm=half(tc['o'], BS // 2), emissive=half(tc['e'], BS // 2), emissiveFactor=[1, 1, 1], emissiveStrength=1.5, metallic=0,
                         extras={'metres': uv_metres(cj), 'ultra': 'pilot/assets/ultra/knacker.glb', 'stages': True}, quality=88, normalQuality=84, ormQuality=80),
    'cloth_rags': dict(extras={'metres': uv_metres(rj)}, color=np.concatenate([rc_, ra_[..., None]], -1), normal=rn_, orm=half(ro_, RS // 2), metallic=0, alphaMode='MASK', alphaCutoff=.5, doubleSided=True, quality=86, normalQuality=80, ormQuality=78),
    'metal_gear': dict(extras={'metres': uv_metres(gj)}, color=gc_, normal=gn_, orm=half(go_, GS // 2), emissive=half(ge_, GS // 4), emissiveFactor=[1, 1, 1], emissiveStrength=1.2, quality=88, normalQuality=86),
    'glow_eyes': dict(color=ec_, emissive=ee_, emissiveFactor=[1, 1, 1], emissiveStrength=3.0, roughness=.2, metallic=0, quality=88)}
dims = {'height': 1.93, 'hipsY': float(P['hips'][1]), 'thighY': float(P['thighL'][1]), 'shinY': float(P['shinL'][1]), 'ankleY': float(P['footL'][1]), 'shoulderY': float(P['upperArmL'][1])}
info = write_glb(OUTFILE, rig, MESH, MATS, extras={'dims': dims})
save_img(tc['c'], TMP + 'tex_clay.jpg')
save_img(tc['e'], TMP + 'tex_glow.jpg')
save_img(np.concatenate([rc_ * ra_[..., None], gc_ if GS == RS else half(gc_, RS)], 1), TMP + 'tex_rest.jpg')
