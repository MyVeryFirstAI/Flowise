"""Motion data of the realistic bodies: takes of the CMU motion capture library (BVH) → pilot/assets/motion.bin + motion.json.

  CMU_MOCAP=<folder of the takes, data/<nnn>/<take>.bvh>  python -I -B pilot/tools/build_motion.py [--list] [--out dir]

Every take starts with a T pose facing +Z. The game skeleton (pilot/tools/rig-*.json) has no rotation at rest, legs and arms
hanging straight down, so a joint's rotation is  G(t) · G(T)^-1 · A  with A = the turn from hanging arm to T-pose arm.
Sizes are taken out: heights and ways are in leg lengths (hip joint → ankle) of the actor, the runtime puts the body's own in.

Layout of motion.bin (little endian), one block per clip at `at`, frame after frame:
  19 × 3 int16  joint rotations (local, smallest three, index of the largest in the low bits of the first two)
  11 × int16    / 8192: hips x y z off the root (y 0 = straight legs), ankle L x y z, ankle R x y z (y 0 = standing), two spare
  2 × uint8     contact of the left / right foot (0…255)
motion.json: { joints, frame, clips: { name: { at, n, fps, loop, speed, side, … } } }   speed, side in leg lengths per second
"""
import json, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.environ.get('CMU_MOCAP', os.path.join(HERE, '..', '..', '..', 'cmu-mocap'))
JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'upperArmL', 'foreArmL', 'handL', 'shoulderR', 'upperArmR', 'foreArmR', 'handR',
          'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 0, 16, 17]
FROM = [('Hips',), ('LowerBack', 'Spine'), ('Spine1',), ('Neck', 'Neck1'), ('Head',),
        ('LeftShoulder',), ('LeftArm',), ('LeftForeArm',), ('LeftHand',), ('RightShoulder',), ('RightArm',), ('RightForeArm',), ('RightHand',),
        ('LeftUpLeg',), ('LeftLeg',), ('LeftFoot',), ('RightUpLeg',), ('RightLeg',), ('RightFoot',)]
SWAP = [0, 1, 2, 3, 4, 9, 10, 11, 12, 5, 6, 7, 8, 16, 17, 18, 13, 14, 15]
HZ = 120.0
METRE = 0.0254 / 0.45

# name: (take, first, last, options)
#   gait   one cycle, left foot lands at phase 0, right at 0.5; sym = share of the mirrored half cycle (evens out a limp)
#   loop   end is laid over the beginning during `fade` frames
#   shot   once; `knots` = [[share of the game's clip, source frame], …]: the driver's time decides
CLIPS = {
    # Kael
    'idle':     dict(take='77_02', a=150, b=890, kind='loop', fade=110),
    'ready':    dict(take='140_07', a=250, b=1130, kind='loop', fade=110, soft=9),
    'walk0':    dict(take='16_15', a=139, b=279, kind='gait', sym=0.5),
    'walk1':    dict(take='16_22', a=176, b=293, kind='gait', sym=0.5),
    'jog':      dict(take='16_36', a=89, b=182, kind='gait', sym=0.5),
    'run':      dict(take='35_22', a=58, b=145, kind='gait', sym=0.5),
    'back':     dict(take='143_39', a=320, b=396, kind='gait', sym=0.5),
    'sideL':    dict(take='143_40', a=267, b=348, kind='gait', sym=0.0),
    'sideR':    dict(take='143_40', a=670, b=751, kind='gait', sym=0.0),
    'strike1':  dict(take='02_08', kind='shot', knots=[[0, 168], [0.22, 196], [0.3, 209], [0.4, 224], [0.48, 237], [0.62, 262], [1, 300]], face=0),
    'strike2':  dict(take='02_07', kind='shot', knots=[[0, 1400], [0.22, 1432], [0.3, 1444], [0.4, 1462], [0.48, 1474], [0.62, 1492], [1, 1520]], face=0),
    'strike3':  dict(take='02_07', kind='shot', knots=[[0, 790], [0.3, 852], [0.4, 868], [0.5, 890], [0.56, 902], [0.72, 930], [1, 962]], face=0),
    'heavy':    dict(take='79_01', kind='shot', knots=[[0, 262], [0.2, 296], [0.46, 324], [0.55, 333], [0.66, 347], [0.72, 356], [0.84, 372], [1, 420]], face=0),
    'roll':     dict(take='127_23', kind='shot', knots=[[0, 78], [0.09, 90], [0.2, 105], [0.64, 160], [1, 208]], face=180, travel=1),
    'rollback': dict(take='127_23', kind='shot', knots=[[0, 205], [0.5, 114], [0.68, 70], [0.8, 48], [1, 28]], face=0, travel=1),
    'fall':     dict(take='90_18', kind='shot', knots=[[0, 66], [0.6, 124], [0.75, 142], [1, 200]], face=0),
    # Milo
    'wary':     dict(take='77_02', a=150, b=890, kind='loop', fade=110, mirror=True),
    'look':     dict(take='77_05', a=70, b=505, kind='loop', fade=60, mirror=True, soft=21),
    'step':     dict(take='77_28', a=1299, b=1445, kind='gait', sym=0.35),
    'tread':    dict(take='77_30', a=384, b=492, kind='gait', sym=0.35),
    'creep':    dict(take='77_31', a=1211, b=1349, kind='gait', sym=0.35),
    'scurry':   dict(take='77_10', a=215, b=287, kind='gait', sym=0.5, find=10),
    'cower':    dict(take='77_09', a=700, b=840, kind='loop', fade=40),
    'kneel':    dict(take='139_17', a=380, b=420, kind='loop', fade=15),
    # Fahlwicht
    'lurk':     dict(take='140_06', a=330, b=860, kind='loop', fade=90),
    'stalk':    dict(take='136_10', a=655, b=812, kind='gait', sym=0.2),
    'rush':     dict(take='127_30', a=52, b=125, kind='gait', sym=0.3, find=10),
    'claw':     dict(take='02_08', kind='shot', knots=[[0, 1040], [0.24, 1096], [0.3, 1118], [0.4, 1142], [0.48, 1160], [0.62, 1178], [1, 1240]], face=0),
    'crumple':  dict(take='140_01', kind='shot', knots=[[0, 545], [0.3, 400], [0.55, 250], [0.75, 140], [1, 30]], face=0, travel=0.6),
    # Chapter 1: Sylwen
    'grace':    dict(take='137_23', a=2960, b=4010, kind='loop', fade=110),
    'stroll':   dict(take='82_09', a=859, b=1025, kind='gait', sym=0.5),
    'trip':     dict(take='91_17', a=463, b=555, kind='gait', sym=0.5),
    'sprint':   dict(take='09_01', a=13, b=101, kind='gait', sym=0.5),
    'nock':     dict(take='79_86', kind='shot', knots=[[0, 306], [0.35, 340], [0.8, 396], [1, 420]], ref=450, face=-90),
    'aim':      dict(take='79_86', a=412, b=492, kind='loop', fade=30, ref=450, face=-90, soft=41),
    'loose':    dict(take='79_86', kind='shot', knots=[[0, 494], [0.12, 512], [0.5, 536], [1, 562]], ref=450, face=-90),
    # Hilka, and the big one
    'stout':    dict(take='137_41', a=240, b=1250, kind='loop', fade=110),
    'trudge':   dict(take='17_09', a=262, b=442, kind='gait', sym=0.5),
    'stomp':    dict(take='104_29', a=109, b=211, kind='gait', sym=0.5),
    'chop':     dict(take='80_71', kind='shot', knots=[[0, 566], [0.3, 606], [0.46, 622], [0.56, 646], [0.72, 657], [1, 669]], face=0, soft=9),
    'roar':     dict(take='79_46', kind='shot', knots=[[0, 590], [0.3, 664], [0.36, 685], [0.72, 737], [1, 800]], face=0),
    # the village
    'folded':   dict(take='111_28', a=1130, b=1640, kind='loop', fade=80),
    'ease':     dict(take='137_36', a=790, b=1190, kind='loop', fade=90, soft=21),       # arms hang, one leg at ease
    'shift':    dict(take='137_26', a=1190, b=1570, kind='loop', fade=80, soft=21),      # one hand on the hip, one leg at ease
    'elder':    dict(take='142_07', a=7222, b=7352, kind='gait', sym=0.35),
    'amble':    dict(take='104_19', a=316, b=462, kind='gait', sym=0.5),
    # speaking hands (the upper half is laid over whatever the legs do)
    'talk1':    dict(take='19_08', a=120, b=660, kind='loop', fade=60, soft=19, fps=24),
    'talk2':    dict(take='19_08', a=1410, b=2010, kind='loop', fade=60, soft=19, fps=24),
    'talk3':    dict(take='80_48', a=390, b=960, kind='loop', fade=60, soft=23, fps=24),
    'talk4':    dict(take='80_14', a=1040, b=1500, kind='loop', fade=60, soft=19, fps=24),
    # deeds
    'throw':    dict(take='113_24', kind='shot', knots=[[0, 742], [0.25, 794], [0.38, 838], [0.47, 862], [0.6, 880], [1, 940]], face=0, soft=7),
    'lever':    dict(take='82_16', kind='shot', knots=[[0, 1206], [0.1, 1228], [0.42, 1264], [0.58, 1277], [1, 1300]], face=0, soft=15),
    'haul':     dict(take='81_07', kind='shot', knots=[[0, 210], [0.25, 316], [0.55, 560], [1, 760]], face=0, travel=1, len=1.4, fps=36, soft=9),
    'lift':     dict(take='26_11', kind='shot', knots=[[0, 170], [0.25, 262], [0.7, 406], [1, 453]], face=0, len=1.2, fps=36),
    'raise':    dict(take='79_93', kind='shot', knots=[[0, 270], [0.75, 396], [1, 430]], face=0),
    'hold':     dict(take='79_93', a=392, b=452, kind='loop', fade=20, soft=21),
    'pick':     dict(take='69_74', kind='shot', knots=[[0, 262], [0.45, 355], [1, 470]], face=0, travel=1, len=1.2, fps=36),
    'place':    dict(take='69_74', kind='shot', knots=[[0, 690], [0.5, 800], [1, 930]], face=0, travel=1, len=1.2, fps=36),
    'hat':      dict(take='79_28', kind='shot', knots=[[0, 108], [0.3, 146], [0.7, 262], [1, 330]], face=0, mirror=True, len=1.2, fps=36),
    'weep':     dict(take='79_72', a=250, b=620, kind='loop', fade=60),
    'sit':      dict(take='82_05', a=1180, b=1560, kind='loop', fade=50),
    'drink':    dict(take='79_38', kind='shot', knots=[[0, 94], [0.3, 230], [0.5, 320], [0.72, 376], [1, 480]], face=0, len=1.2, fps=36, soft=13),
}


# ── small maths ────────────────────────────────────────────────────────────────────────────────────────────────────
def axis(c, a):
    s, k, o, i = np.sin(a), np.cos(a), np.zeros_like(a), np.ones_like(a)
    m = {'X': [[i, o, o], [o, k, -s], [o, s, k]], 'Y': [[k, o, s], [o, i, o], [-s, o, k]], 'Z': [[k, -s, o], [s, k, o], [o, o, i]]}[c]
    return np.stack([np.stack(r, -1) for r in m], -2)


def to_quat(m):
    m = np.asarray(m, float)
    t = np.stack([1 + m[..., 0, 0] - m[..., 1, 1] - m[..., 2, 2], 1 - m[..., 0, 0] + m[..., 1, 1] - m[..., 2, 2],
                  1 - m[..., 0, 0] - m[..., 1, 1] + m[..., 2, 2], 1 + m[..., 0, 0] + m[..., 1, 1] + m[..., 2, 2]], -1)
    a, b, c = m[..., 2, 1] - m[..., 1, 2], m[..., 0, 2] - m[..., 2, 0], m[..., 1, 0] - m[..., 0, 1]
    d, e, f = m[..., 0, 1] + m[..., 1, 0], m[..., 0, 2] + m[..., 2, 0], m[..., 1, 2] + m[..., 2, 1]
    q = np.stack([np.stack([t[..., 0], d, e, a], -1), np.stack([d, t[..., 1], f, b], -1), np.stack([e, f, t[..., 2], c], -1), np.stack([a, b, c, t[..., 3]], -1)], -2)
    q = np.take_along_axis(q, np.argmax(t, -1)[..., None, None], -2)[..., 0, :]
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


def mul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def conj(q): return q * np.array([-1, -1, -1, 1.0])


def turn(q, v):
    u = q[..., :3]; w = q[..., 3:]
    t = 2 * np.cross(u, v)
    return v + w * t + np.cross(u, t)


def slerp(a, b, t):
    t = np.asarray(t, float)[..., None] if np.ndim(t) else t
    d = np.sum(a * b, -1, keepdims=True)
    b = np.where(d < 0, -b, b); d = np.clip(np.abs(d), 0, 1)
    th = np.arccos(d); s = np.sin(th)
    with np.errstate(invalid='ignore', divide='ignore'):
        q = np.where(s < 1e-5, a + (b - a) * t, (np.sin((1 - t) * th) * a + np.sin(t * th) * b) / np.where(s < 1e-5, 1, s))
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


def smooth(v, k):
    if k < 2: return v
    ker = np.hanning(k + 2)[1:-1]; ker /= ker.sum()
    p = np.pad(v, [(k // 2, k - 1 - k // 2)] + [(0, 0)] * (v.ndim - 1), mode='edge')
    return np.apply_along_axis(lambda c: np.convolve(c, ker, 'valid'), 0, p)


def soften(c, k):
    """Rotations averaged over k recorded frames: takes flicks of the markers out of a take that should be calm."""
    if k > 1: c.Q = smooth(continuous(c.Q).reshape(len(c.Q), -1), k).reshape(c.Q.shape); c.Q /= np.linalg.norm(c.Q, axis=-1, keepdims=True)
    return c


def continuous(q):
    q = q.copy()
    for i in range(1, len(q)):
        flip = np.sum(q[i] * q[i - 1], -1) < 0
        q[i][flip] *= -1
    return q


# ── reading and retargeting ────────────────────────────────────────────────────────────────────────────────────────
def read_bvh(name):
    names, parent, offset, chan, stack = [], [], [], [], []
    with open(os.path.join(SOURCE, 'data', name.split('_')[0].zfill(3), name + '.bvh')) as f: lines = f.read().split('\n')
    i = 0
    while True:
        t = lines[i].split(); i += 1
        if not t: continue
        if t[0] == 'MOTION': break
        if t[0] in ('ROOT', 'JOINT', 'End'):
            names.append(t[1] if t[0] != 'End' else 'End' + names[stack[-1]]); parent.append(stack[-1] if stack else -1); offset.append(None); chan.append([]); here = len(names) - 1
        elif t[0] == '{': stack.append(here)
        elif t[0] == '}': stack.pop()
        elif t[0] == 'OFFSET': offset[stack[-1]] = [float(x) for x in t[1:4]]
        elif t[0] == 'CHANNELS': chan[stack[-1]] = t[2:]
    data = np.array([[float(x) for x in l.split()] for l in lines[i + 2:] if l.strip()])
    n, G, P, k = len(data), [], [], 0
    for j in range(len(names)):
        L, o = np.tile(np.eye(3), (n, 1, 1)), np.tile(np.array(offset[j]), (n, 1))
        if len(chan[j]) == 6: o = o + data[:, k:k + 3]
        for c in chan[j]:
            if 'rot' in c: L = L @ axis(c[0], np.radians(data[:, k]))
            k += 1
        p = parent[j]
        G.append(L if p < 0 else G[p] @ L)
        P.append(o if p < 0 else P[p] + np.einsum('fab,fb->fa', G[p], o))
    return names, np.stack(G, 1), np.stack(P, 1) * METRE


class Take:
    """One take as rotations in model space of the game skeleton (Q), and the ways of hips, ankles, toes in metres."""
    cache = {}

    def __init__(self, name):
        names, G, P = read_bvh(name)
        ix = {n: i for i, n in enumerate(names)}
        T = G[0]
        side = {5: 1, 6: 1, 7: 1, 8: 1, 9: -1, 10: -1, 11: -1, 12: -1}
        out = []
        for j, src in enumerate(FROM):
            A = axis('Z', np.array(side.get(j, 0) * np.pi / 2)) if j in (6, 7, 8, 10, 11, 12) else np.eye(3)
            qs = [to_quat(G[1:, ix[s]] @ T[ix[s]].T @ A) for s in src]
            out.append(qs[0] if len(qs) == 1 else slerp(qs[0], qs[1], 0.5))
        self.Q = np.stack(out, 1)
        self.hips, self.ankle, self.toe = P[1:, 0], P[1:, [ix['LeftFoot'], ix['RightFoot']]], P[1:, [ix['LeftToeBase'], ix['RightToeBase']]]
        self.leg = float(np.linalg.norm(P[0, ix['LeftUpLeg']] - P[0, ix['LeftLeg']]) + np.linalg.norm(P[0, ix['LeftLeg']] - P[0, ix['LeftFoot']]))
        self.stand = float(P[0, 0, 1] - P[0, ix['LeftFoot'], 1])          # hips over ankles, legs straight
        joint = np.stack([P[0, ix['LeftUpLeg']] - P[0, 0], P[0, ix['RightUpLeg']] - P[0, 0]])
        self.fore = float(joint[:, 2].mean())                             # the actor's hip joints lie before the root joint
        self.wide = np.array([P[0, ix['LeftFoot'], 0] - P[0, 0, 0], P[0, ix['RightFoot'], 0] - P[0, 0, 0]])
        self.level()

    def level(self):
        """Ground height, height of a standing ankle, and the pitch a flat foot was recorded with."""
        v = np.linalg.norm(np.gradient(smooth(self.toe, 7), axis=0), axis=-1) * HZ
        va = np.linalg.norm(np.gradient(smooth(self.ankle, 7), axis=0), axis=-1) * HZ
        low = self.toe[..., 1] < np.percentile(self.toe[..., 1], 8) + 0.05
        flat = (v < 0.25) & (va < 0.25) & low
        self.floor = np.percentile(self.toe[..., 1], 4) if flat.sum() < 20 else np.median(self.toe[..., 1][flat])
        self.rest = 0.09 if flat.sum() < 20 else np.median(self.ankle[..., 1][flat]) - self.floor
        for s, j in ((0, 15), (1, 18)):
            if flat[:, s].sum() < 20: continue
            f = turn(self.Q[flat[:, s], j], np.array([0, 0, 1.0]))
            pitch = np.median(np.arctan2(-f[:, 1], np.hypot(f[:, 0], f[:, 2])))
            self.Q[:, j] = mul(self.Q[:, j], to_quat(axis('X', np.array(-pitch))))

    @classmethod
    def get(cls, name):
        if name not in cls.cache: cls.cache[name] = cls(name)
        return cls.cache[name]

    def cut(self, a, b, pad=0):
        """Frames a…b (numbers as in the file: 0 = T pose) with `pad` more on both sides as far as they exist."""
        i = np.clip(np.arange(a - 1 - pad, b + pad), 0, len(self.Q) - 1)
        L = self.leg
        up = lambda p: (p[..., 1] - self.floor - self.rest) / L
        fore = turn(self.Q[i][:, 0], np.array([0, 0, self.fore]))
        h = self.hips[i] + fore * np.array([1, 0, 1.0])
        body = np.stack([h[:, 0] / L, (h[:, 1] - self.floor - self.rest - self.stand) / L, h[:, 2] / L], 1)     # 0 = as high as with straight legs
        feet = np.stack([self.ankle[i][..., 0] / L, up(self.ankle[i]), self.ankle[i][..., 2] / L], -1)
        toes = np.stack([self.toe[i][..., 0] / L, (self.toe[i][..., 1] - self.floor) / L, self.toe[i][..., 2] / L], -1)
        return Cut(self.Q[i].copy(), body, feet, toes)


class Cut:
    def __init__(self, Q, hip, feet, toes): self.Q, self.hip, self.feet, self.toes = Q, hip, feet, toes

    def mirror(self):
        m = np.array([-1, 1, 1.0])
        return Cut(self.Q[:, SWAP] * np.array([1, -1, -1, 1.0]), self.hip * m, self.feet[:, ::-1] * m, self.toes[:, ::-1] * m)

    def turned(self, yaw):
        q, r = to_quat(axis('Y', np.array(yaw))), axis('Y', np.array(yaw))
        return Cut(mul(np.broadcast_to(q, self.Q.shape), self.Q), self.hip @ r.T, self.feet @ r.T, self.toes @ r.T)

    def moved(self, way):
        w = np.zeros((len(self.hip), 3)); w[:, [0, 2]] = way
        return Cut(self.Q, self.hip - w, self.feet - w[:, None], self.toes - w[:, None])

    def at(self, t):
        """Resampled at fractional frames."""
        t = np.clip(t, 0, len(self.Q) - 1); i = np.minimum(t.astype(int), len(self.Q) - 2); f = t - i
        L = lambda v: v[i] + (v[i + 1] - v[i]) * f.reshape(-1, *[1] * (v.ndim - 1))
        return Cut(slerp(self.Q[i], self.Q[i + 1], np.repeat(f[:, None], len(JOINTS), 1)), L(self.hip), L(self.feet), L(self.toes))

    def blend(self, o, w):
        w = np.broadcast_to(np.asarray(w, float), (len(self.Q),)); L = lambda a, b: a + (b - a) * w.reshape(-1, *[1] * (a.ndim - 1))
        return Cut(slerp(self.Q, o.Q, np.repeat(w[:, None], len(JOINTS), 1)), L(self.hip, o.hip), L(self.feet, o.feet), L(self.toes, o.toes))


def yaw_of(q):
    f = turn(q, np.array([0, 0, 1.0])); return np.arctan2(f[..., 0], f[..., 2])


def local(Q):
    out = Q.copy()
    for j, p in enumerate(PARENT):
        if p >= 0: out[:, j] = mul(conj(Q[:, p]), Q[:, j])
    return out


# ── the three kinds of clips ───────────────────────────────────────────────────────────────────────────────────────
def contact(feet, toes, hz, moving):
    """0…1 per foot: the ball or the heel stands."""
    va = np.linalg.norm(np.gradient(smooth(feet, 5), axis=0), axis=-1) * hz; vt = np.linalg.norm(np.gradient(smooth(toes, 5), axis=0), axis=-1) * hz
    lim = 0.45 + 0.22 * moving
    on = ((vt < lim) & (toes[..., 1] < 0.075)) | ((va < lim) & (feet[..., 1] < 0.06))
    return smooth(on.astype(float), 3)


def gait(o):
    take = Take.get(o['take'])
    a, b = o['a'], o['b']
    if o.get('find'):                                            # best closing pair near a, b
        best = None
        for i in range(max(2, a - o['find']), a + o['find'] + 1):
            for k in range(b - o['find'], min(len(take.Q) - 2, b + o['find']) + 1):
                e = 1 - np.abs(np.sum(take.Q[i - 1] * take.Q[k - 1], -1)); f = 1 - np.abs(np.sum(take.Q[i] * take.Q[k], -1))
                e = float(np.sum(e) + np.sum(f))
                if best is None or e < best[0]: best = (e, i, k)
        a, b = best[1], best[2]
    c = take.cut(a, b); n = b - a
    if o.get('mirror'): c = c.mirror()
    way = c.hip[-1, [0, 2]] - c.hip[0, [0, 2]]
    side = o['take'] == '143_40'
    heading = float(np.mean(np.unwrap(yaw_of(c.Q[:, 0])))) if side else float(np.arctan2(way[0], way[1])) + (np.pi if o['take'] == '143_39' else 0)
    c = c.turned(-heading)
    if not side: c.Q = c.Q                                      # hips may swing about the line of travel
    way = c.hip[-1, [0, 2]] - c.hip[0, [0, 2]]
    s = np.arange(n + 1) / n
    drift = np.unwrap(yaw_of(c.Q[:, 0])); drift = drift[-1] - drift[0]
    c = c.moved(c.hip[0, [0, 2]] + np.outer(s, way))
    c = c.moved(np.mean(c.hip[:, [0, 2]], 0)[None])
    # close the loop: the error at the seam is spread over the cycle
    e = lambda v: v - (v[-1] - v[0]) * s.reshape(-1, *[1] * (v.ndim - 1))
    err = slerp(np.tile([0, 0, 0, 1.0], (len(JOINTS), 1)), mul(c.Q[0], conj(c.Q[-1])), 1.0)
    I = np.tile([0, 0, 0, 1.0], (n + 1, len(JOINTS), 1))
    c.Q = mul(slerp(I, np.broadcast_to(err, I.shape), np.repeat(s[:, None], len(JOINTS), 1)), c.Q)
    c.hip, c.feet, c.toes = e(c.hip), e(c.feet), e(c.toes)
    wayv = way / n * HZ                                         # leg lengths per second
    lab = lambda v: v + np.stack([np.arange(n + 1) * way[0] / n, np.zeros(n + 1), np.arange(n + 1) * way[1] / n], 1)[:, None]
    con = contact(lab(c.feet), lab(c.toes), HZ, np.hypot(*wayv)) > 0.5
    def lands(f):
        on = con[:n, f]; k = [i for i in range(n) if on[i] and not on[i - 1]]
        run = lambda i: next((m for m in range(n) if not on[(i + m) % n]), n)
        return max(k, key=run) if k else 0
    l0 = lands(0)
    wrap = lambda v, t: v[np.asarray(t) % n]
    c = Cut(c.Q[(np.arange(n + 1) + l0) % n], c.hip[(np.arange(n + 1) + l0) % n], c.feet[(np.arange(n + 1) + l0) % n], c.toes[(np.arange(n + 1) + l0) % n]); con = con[(np.arange(n + 1) + l0) % n]
    r0 = lands(1)
    if not 0.36 * n < r0 < 0.64 * n: print(f"   right foot lands at {r0 / n:.2f}, not used"); r0 = n / 2
    N = max(24, int(round(n / HZ * 48)))
    N += N % 2
    ph = np.arange(N + 1) / N
    t = np.where(ph < 0.5, ph * 2 * r0, r0 + (ph - 0.5) * 2 * (n - r0))
    ker = 5
    c = c.at(t); con = np.stack([np.interp(t, np.arange(n + 1), con[:, k].astype(float)) for k in (0, 1)], 1)
    if o.get('sym'):
        m = c.mirror(); k = (np.arange(N + 1) + N // 2) % N
        c = c.blend(Cut(m.Q[k], m.hip[k], m.feet[k], m.toes[k]), o['sym']); con = con * (1 - o['sym']) + con[k][:, ::-1] * o['sym']
    # the standing foot is on the ground
    settle(c, con)
    q = c.Q[:N]
    meta = dict(kind='gait', dur=round(n / HZ, 4), speed=round(float(wayv[1]), 4), side=round(float(wayv[0]), 4))
    return finish(c, con, slice(0, N), meta, local(c.Q), wide=wide_of(o, take))


def wide_of(o, take):
    w = take.wide / take.leg
    return -w[::-1] if o.get('mirror') else w


def settle(c, con):
    """Take the height error of the contact frames out of hips and feet (slowly varying), nothing below the ground."""
    c.feet[..., 1] = np.maximum(c.feet[..., 1], -0.01)


def finish(c, con, part, meta, loc, way=None, wide=None):
    if wide is not None: c.feet[..., 0] -= wide
    way = np.zeros((len(c.hip), 2)) if way is None else way
    ch = np.concatenate([c.hip, c.feet.reshape(len(c.hip), 6), way], 1)
    return dict(q=loc[part], ch=ch[part], con=np.clip(con[part], 0, 1), **{'meta': meta})


def loop(o):
    take = Take.get(o['take']); a, b, f = o['a'], o['b'], o['fade']
    c = soften(take.cut(a, b), o.get('soft', 1))
    if o.get('mirror'): c = c.mirror()
    head = np.mean(np.unwrap(yaw_of(c.Q[:, 0]))) if 'ref' not in o else float(yaw_of(take.Q[o['ref'] - 1, 0]))
    c = c.turned(-head + np.radians(o.get('face', 0)))
    mid = np.mean(c.feet[:, :, [0, 2]], (0, 1)); c = c.moved(mid[None])
    n = b - a + 1 - f
    w = np.zeros(n); k = np.arange(f) / f; w[:f] = 1 - k * k * (3 - 2 * k)
    idx = np.arange(n); tail = np.minimum(idx + n, b - a)
    c = Cut(c.Q[:n], c.hip[:n], c.feet[:n], c.toes[:n]).blend(Cut(c.Q[tail], c.hip[tail], c.feet[tail], c.toes[tail]), w)
    con = contact(c.feet, c.toes, HZ, 0)
    t = np.arange(0, n - 0.5, HZ / o.get('fps', 15))
    r = c.at(t); con = np.stack([np.interp(t, np.arange(n), con[:, k]) for k in (0, 1)], 1)
    return finish(r, con, slice(None), dict(kind='loop', dur=round(n / HZ, 4), speed=0, side=0), local(r.Q), wide=wide_of(o, take))


def shot(o):
    take = Take.get(o['take']); kn = np.array(o['knots'], float)
    lo, hi = int(min(kn[:, 1])), int(max(kn[:, 1]))
    c = soften(take.cut(lo, hi), o.get('soft', 1))
    if o.get('mirror'): c = c.mirror()
    fps = o.get('fps', 60); n = max(12, int(round(o.get('len', 0.7) * fps)))
    u = np.linspace(0, 1, n)
    t = np.interp(u, kn[:, 0], kn[:, 1]) - lo                    # source time by the driver's clock …
    t = smooth(t[:, None], max(3, n // 12))[:, 0]                # … without kinks
    t[0], t[-1] = kn[0, 1] - lo, kn[-1, 1] - lo
    c = c.at(t)
    c = c.turned(-float(yaw_of(c.Q[0, 0] if 'ref' not in o else take.Q[o['ref'] - 1, 0])) + np.radians(o['face']))
    mid = np.mean(c.feet[0][:, [0, 2]], 0) if not o.get('hips') else c.hip[0, [0, 2]]
    c = c.moved(mid[None])
    con = contact(c.feet, c.toes, fps, 0)
    if o.get('travel'):                                          # the game moves the figure: take that share of the way out
        w = smooth(c.hip[:, [0, 2]], max(3, n // 7)); c = c.moved(w * o['travel'])
    return finish(c, con, slice(None), dict(kind='shot', dur=0, speed=0, side=0), local(c.Q), wide=wide_of(o, take))


# ── packing ────────────────────────────────────────────────────────────────────────────────────────────────────────
def pack(clip):
    q = clip['q']; n, J = q.shape[:2]
    big = np.argmax(np.abs(q), -1)
    q = q * np.sign(np.take_along_axis(q, big[..., None], -1))
    rest = np.stack([q[..., k] for k in range(4)], -1)
    keep = np.array([[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]])[big]
    v = np.take_along_axis(rest, keep, -1) * np.sqrt(2)          # each at most 1/sqrt2
    i = np.clip(np.round(v * 16383), -16383, 16383).astype(np.int32)
    out = i * 2
    out[..., 0] |= big & 1; out[..., 1] |= (big >> 1) & 1
    ch = np.clip(np.round(clip['ch'] * 8192), -32767, 32767).astype('<i2')
    con = np.round(clip['con'] * 255).astype('u1')
    buf = bytearray()
    for f in range(n): buf += out[f].astype('<i2').tobytes() + ch[f].tobytes() + con[f].tobytes()
    return bytes(buf)


FRAME = 19 * 6 + 11 * 2 + 2


def main():
    out = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else os.path.join(HERE, '..', 'assets')
    os.makedirs(out, exist_ok=True)
    table, data = {}, b''
    for name, o in CLIPS.items():
        clip = {'gait': gait, 'loop': loop, 'shot': shot}[o['kind']](o)
        m, n = clip['meta'], len(clip['q'])
        table[name] = dict(at=len(data), n=n, **m)
        data += pack(clip)
        turnmax = np.degrees(np.max(2 * np.arccos(np.clip(np.abs(np.sum(clip['q'][1:] * clip['q'][:-1], -1)), 0, 1))))
        seam = np.degrees(np.max(2 * np.arccos(np.clip(np.abs(np.sum(clip['q'][0] * clip['q'][-1], -1)), 0, 1))))
        on = clip['con'] > 0.5; ay = clip['ch'][:, [4, 7]]
        print(f"{name:9s} {o['take']:7s} {n:4d} frames  {m['kind']:5s} {m['dur']:5.2f} s  speed {m['speed']:+.2f} side {m['side']:+.2f}  hip {clip['ch'][:, 1].min():.2f}…{clip['ch'][:, 1].max():.2f}"
              f"  stands {on[:, 0].mean():.2f}/{on[:, 1].mean():.2f}  ankle in contact {ay[on].min() if on.any() else 0:+.3f}…{ay[on].max() if on.any() else 0:+.3f}  largest step {turnmax:.0f}°  seam {seam:.0f}°")
    with open(os.path.join(out, 'motion.bin'), 'wb') as f: f.write(data)
    with open(os.path.join(out, 'motion.json'), 'w') as f: json.dump(dict(joints=JOINTS, frame=FRAME, clips=table), f, separators=(',', ':'))
    print(f'{len(table)} clips, {len(data) / 1e3:.0f} kB')


main()
