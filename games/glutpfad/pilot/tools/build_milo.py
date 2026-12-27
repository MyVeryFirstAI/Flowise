#!/usr/bin/env python3
"""Milo Distelkamm for the graphics pilot -> pilot/assets/milo.glb.     <venv>/bin/python -I build_milo.py [ultra|layout] [fast|face|body|geo1|geo2 [arm]] [info] [out.glb]
  fast = 1024 textures into the scratch folder, face = head only, body, geo1, geo2 = clay pictures of body, garments, accessories, info = part list

Everything is built 1.8 m tall (U = 12/7 times the real size), so that cloth, bakes and seam widths behave like for Kael, and is shrunk to
1.05 m just before writing. The proportions of a grown halfling (short legs, broad trunk, large head, hands and feet) come from affine
transforms per MakeHuman bone, blended with the skin weights."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *

ULTRA = 'ultra' in sys.argv                     # denser mesh and finer textures of the same figure -> pilot/assets/ultra/milo.glb
OUT = os.path.join(GAME, 'pilot/assets/ultra/milo.glb' if ULTRA else 'pilot/assets/milo.glb')
TMP = SCRATCH + '/milo/'
HEIGHT, U = 1.05, 1.8 / 1.05
rng = np.random.default_rng(7)

EXU = 'expression/units/caucasian/'
FACE = {
    'head/head-square': .06, 'head/head-round': .55, 'head/head-fat-incr': .30, 'head/head-age-incr': .30, 'head/head-scale-horiz-incr': .10, 'head/head-scale-vert-decr': .12,
    'chin/chin-width-incr': .12, 'chin/chin-bones-incr': .22, 'chin/chin-prominent-incr': .25, 'chin/chin-cleft-incr': .15,
    'nose/nose-volume-incr': .25, 'nose/nose-point-width-incr': .45, 'nose/nose-scale-horiz-incr': .35, 'nose/nose-hump-incr': .18, 'nose/nose-nostrils-width-incr': .2,
    'nose/nose-scale-depth-incr': .12, 'nose/nose-flaring-incr': .2, 'nose/nose-width2-incr': .2,
    **both('cheek/@-cheek-bones-incr', .25, .3), **both('cheek/@-cheek-volume-incr', .25, .20), **both('cheek/@-cheek-inner-decr', .1),
    **both('eyes/@-eye-bag-incr', .45, .5), **both('eyes/@-eye-eyefold-down', .2, .1), **both('eyes/@-eye-corner2-down', .25, .2), **both('eyes/@-eye-corner1-up', .1),
    **both('eyes/@-eye-height2-incr', .38, .43), **both('eyes/@-eye-height1-incr', .1), **both('eyes/@-eye-scale-incr', .42),
    'eyebrows/eyebrows-trans-forward': .08, 'eyebrows/eyebrows-angle-up': .35, 'eyebrows/eyebrows-trans-up': .35,
    'forehead/forehead-scale-vert-incr': .10, 'forehead/forehead-trans-forward': .1,
    'mouth/mouth-scale-horiz-incr': .30, 'mouth/mouth-laugh-lines-in': .60, 'mouth/mouth-dimples-in': .3, 'mouth/mouth-angles-up': .75, EXU + 'eye-left-closure': .20, EXU + 'eye-right-closure': .23, EXU + 'eyebrows-left-up': .40, EXU + 'eyebrows-right-up': .30, EXU + 'mouth-corner-puller': .22, 'mouth/mouth-lowerlip-volume-incr': .25,
    **both('ears/@-ear-scale-incr', .35, .3), **both('ears/@-ear-shape-pointed', .35), **both('ears/@-ear-wing-incr', .25, .32),
    'neck/neck-double-incr': .15, 'neck/neck-scale-horiz-incr': .35, 'neck/neck-scale-depth-incr': .3,
    'asym/asym-nose-1-r': .3, 'asym/asym-nose-3-l': .25, 'asym/asym-brown-1-l': .35, 'asym/asym-brown-2-r': .15, 'asym/asym-eye-2-r': .2,
    'asym/asym-cheek-1-l': .3, 'asym/asym-jaw-2-r': .3, 'asym/asym-mouth-1-l': .3, 'asym/asym-ear-1-r': .3, 'asym/asym-temple-1-r': .25}
SHAPE = {**macro(old=.34, muscle=.66, weight=.80, proportions=.45), 'stomach/stomach-tone-decr': .6, 'stomach/stomach-pregnant-incr': .34, **both('armslegs/@-upperarm-shoulder-muscle-incr', .60),
         'torso/torso-scale-horiz-incr': .40, 'torso/torso-scale-depth-incr': .2, **both('armslegs/@-lowerleg-muscle-incr', .8), **both('armslegs/@-lowerarm-muscle-incr', .5),
         **both('armslegs/@-hand-fingers-diameter-incr', .55), **both('armslegs/@-hand-fingers-length-decr', .15), **FACE}


# ---- body and skeleton ------------------------------------------------------------------------------------------------
class Halfling(Body):
    """Human body whose segments are scaled per bone; joints and helper geometry follow through their weights."""
    HEAD, HAND, FOOT, THIGH, SHIN, ARM = 1.13, 1.17, 1.22, .79, .76, .92
    WIDE = 1.075                                     # broader shoulders: collarbones and shoulder blades move outwards

    def __init__(self, targets):
        super().__init__(targets, 1.8)
        v, b = self.v, self.b
        j = lambda n: self.bone(n)
        T = {}                                           # bone -> (matrix, offset)

        def scale_about(c, m, moved):
            """x -> moved + m (x - c)"""
            return m, moved - m @ c

        def along(d, k, side=1.0):
            d = norm(d)
            return np.eye(3) * side + np.outer(d, d) * (k - side)
        E = np.eye(3)
        for n in b.bone_names:
            T[n] = (E, V(0, 0, 0))
        for s in 'LR':
            hip, knee, ankle = j('upperleg01.' + s)[0], j('lowerleg01.' + s)[0], j('foot.' + s)[0]
            m = along(knee - hip, self.THIGH, 1.05)
            knee2 = hip + m @ (knee - hip)
            m2 = along(ankle - knee, self.SHIN, 1.13)
            ankle2 = knee2 + m2 @ (ankle - knee)
            for n in b.bone_names:
                if n.endswith('.' + s):
                    if n.startswith('upperleg'):
                        T[n] = scale_about(hip, m, hip)
                    elif n.startswith('lowerleg'):
                        T[n] = scale_about(knee, m2, knee2)
                    elif n.startswith(('foot', 'toe')):
                        T[n] = scale_about(ankle, E * self.FOOT, ankle2)
            sh, el, wr = j('upperarm01.' + s)[0], j('lowerarm01.' + s)[0], j('wrist.' + s)[0]
            m = along(el - sh, self.ARM, 1.11)
            sh2 = sh * [self.WIDE, 1, 1]
            el2 = sh2 + m @ (el - sh)
            m2 = along(wr - el, self.ARM, 1.22)
            wr2 = el2 + m2 @ (wr - el)
            for n in b.bone_names:
                if n.endswith('.' + s):
                    if n.startswith('upperarm'):
                        T[n] = scale_about(sh, m, sh2)
                    elif n.startswith('lowerarm'):
                        T[n] = scale_about(el, m2, el2)
                    elif n.startswith(('wrist', 'finger', 'metacarpal')):
                        T[n] = scale_about(wr, E * self.HAND, wr2)
                    elif n.startswith(('clavicle', 'shoulder01')):
                        T[n] = (np.diag([self.WIDE, 1, 1.02]), V(0, 0, 0))
        for n in ('spine01', 'spine02', 'spine03'):      # broad back
            T[n] = (np.diag([self.WIDE, 1, 1.03]), V(0, 0, 0))
        nk = j('neck01')[0]
        hd = j('head')[0]
        k1 = 1.05
        for n, k in (('neck01', 1.09), ('neck02', 1.09), ('neck03', 1.09)):
            T[n] = scale_about(nk, np.diag([k, .92, k]), nk)
        hd2 = nk + np.diag([k1, .92, k1]) @ (hd - nk)
        special = [n for n in b.bone_names if n.startswith(('head', 'jaw', 'levator', 'oculi', 'orbicularis', 'oris', 'risorius', 'special', 'temporalis', 'tongue', 'eye'))]
        for n in special:
            T[n] = scale_about(hd, E * self.HEAD, hd2)
        M = np.stack([T[n][0] for n in b.bone_names])
        O = np.stack([T[n][1] for n in b.bone_names])
        w = b.w
        self.v = np.einsum('vb,bij,vj->vi', w, M, v, optimize=True) + w @ O
        body_ = b.verts_of('body')
        lo, hi = self.v[body_, 1].min(), self.v[body_, 1].max()
        k = 1.8 / (hi - lo)
        self.v = (self.v - V(0, lo, 0)) * k
        hipz = (self.joint('l-upper-leg') + self.joint('r-upper-leg'))[2] / 2
        self.v[:, 2] -= hipz
        self.after = np.einsum('vb,b->v', w, np.array([T[n][0][0, 0] if n in special else 1 for n in b.bone_names])) * k      # local scale, for morph targets
        self.k = k

    def morph_delta(self, targets):
        return super().morph_delta(targets) * self.after[:, None]


bl_reset()
body = Halfling(SHAPE)
B = body.b
if 'body' in sys.argv:
    bf = body.faces()
    its = [dict(v=body.v, f=body.f[bf], color=(.72, .55, .46), rough=.55)]
    im = Image.new('RGB', (2080, 700))
    for i, vw in enumerate(('front', 'side', 'q', ([.5, 1.72, 1.6], [0, 1.62, 0], 22))):
        render(its, TMP + f'b{i}.png', vw, (520, 700), 6)
        im.paste(Image.open(TMP + f'b{i}.png').convert('RGB'), (i * 520, 0))
    im.save(TMP + 'body.jpg')
    print({n: body.joint(n).round(3).tolist() for n in ('l-upper-leg', 'l-knee', 'l-ankle', 'neck', 'head', 'l-shoulder', 'l-elbow', 'l-hand', 'l-eye')})
    sys.exit()
body.v = body.pose_fingers('l', [[.95, 1.30, .75], [1.0, 1.35, .8], [1.02, 1.36, .8], [1.05, 1.36, .8]], thumb=(.15, .55, .55), thumb_in=.55)
body.v = body.pose_fingers('r', [[.26, .42, .28], [.32, .50, .32], [.38, .55, .34], [.46, .55, .36]], thumb=(.05, .2, .2), thumb_in=.1)
rig = GameRig('rig-halfling.json', body)
# the lantern hand is turned palm backwards at rest: with the forearm raised the palm looks down and the handle lies across the fist
PRONATE = math.radians(78)
Rf = rig.R['foreArmL']
rig.R['handL'] = rot_axis(V(0, 1, 0), -PRONATE) @ rig.R['handL']
_side = rig.R['handL'].T @ V(1, 0, 0)
_ang = signed_angle(Rf @ _side, V(1, 0, 0), V(0, -1, 0))
rig.R['foreTwistL'] = rot_axis(V(0, -1, 0), _ang * .5) @ Rf
rig._place()
rig.add_bone('w_lantern', 'lanternPivot', rig.J['lanternPivot'], np.eye(3))      # placed in the fist further down
J, P = rig.J, rig.P
Y_BELT = J['thighL'][1] + .150                   # middle of the belt at the sides
Y_NECK = J['neck'][1]
KNEE = J['shinL'][1]
Y_VEST = Y_BELT - .092                           # hem of the waistcoat
Y_CUFF = KNEE - .060                             # end of the trousers, below the knee
bf = body.faces()
bc = body.v[body.f[bf]].mean(1)
tights = B.faces_of('helper-tights')
tc = body.v[body.f[tights]].mean(1)
tv, tf, _ = compact(body.v, body.f[tights])
tn = vertex_normals(tv, tf)
hull = Surface(tv, tf)
SIDES = (('L', 1), ('R', -1))
r0 = np.random.default_rng(11)
log('hand twist', round(math.degrees(_ang)), rig.twist, 'k', round(body.k, 3), 'neck', Y_NECK.round(3), 'shoulder', J['upperArmL'].round(3))

# cloak: three joints down the back, on the surface of this body
BACK = lambda y: hull.out(V(0, y, 0), V(0, 0, -1))[2]
for n_, y_ in (('cape1', Y_NECK - .21), ('cape2', Y_NECK - .47), ('cape3', Y_NECK - .71)):
    rig.J[n_] = V(0, y_, BACK(Y_NECK - .21) - .03 - .035 * (Y_NECK - .21 - y_))
rig._place()
rig.chains += [c for c in rig.src['chains']]
GC, GR = 9, 5                                    # cloth grid of the cloak: columns (right to left), rows (0 = fixed at the shoulders)
CLOTH = [[f'capeG{r}{c}' for c in range(GC)] for r in range(GR)]
for r in range(GR):                              # without a solver they simply hang on the three old cape joints; placed once the cloak is sewn
    for c in range(GC):
        rig.add_bone(CLOTH[r][c], ('chest', 'cape1', 'cape2', 'cape3', 'cape3')[r], V(0, 1, 0), np.eye(3))
w_body = rig.body_weights(body)


def arm_param(p, s):
    """Position along the whole arm: 0 shoulder, 1 elbow, 2 wrist; plus the axis point."""
    a, b, c = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
    t1 = ((p - a) @ (b - a)) / np.dot(b - a, b - a)
    t2 = ((p - b) @ (c - b)) / np.dot(c - b, c - b)
    k = (t2 > 0) & (t1 > .8)
    t = np.where(k, 1 + np.maximum(t2, 0), np.minimum(t1, 1))
    ax = np.where(k[:, None], b + np.maximum(t2, 0)[:, None] * (c - b), a + np.minimum(t1, 1)[:, None] * (b - a))
    return t, ax


def armhole(p, s, back=.036):
    """Signed distance to the armhole seam of the waistcoat, positive towards the arm."""
    sg = 1 if s == 'L' else -1
    return (p - J['upperArm' + s]) @ norm(norm(J['foreArm' + s] - J['upperArm' + s]) * .40 + V(sg * .80, .10, 0)) + back


Y_ARM = Y_NECK - .250                            # lowest point of the armholes


def on_arm(p, s, r=.095, t0=.32):
    """Points that belong to the arm itself, not to the trunk beside it."""
    t, ax = arm_param(p, s)
    return (np.sign(p[:, 0]) == (1 if s == 'L' else -1)) & (t > t0) & (np.linalg.norm(p - ax, axis=1) < r)


def arm_cut(p, s, k=.030):
    """Signed distance to the armhole with a round bottom, positive inside the opening (soft minimum of seam plane and height)."""
    a, b = armhole(p, s), p[..., 1] - Y_ARM
    return -k * np.logaddexp(-a / k, -b / k)


Y_V = Y_NECK - .27                               # lowest point of the neckline of the waistcoat


def neckline(p):
    """Signed distance to the V-neckline, positive inside the opening (front only)."""
    y = p[..., 1]
    half = np.interp(y, [Y_V, Y_V + .12, Y_NECK - .06, Y_NECK + .05], [0, .062, .098, .105])
    d = (half - np.abs(p[..., 0] - .006)) * .82
    return np.where((p[..., 2] > .0) & (y > Y_V), d, np.where(p[..., 2] > 0, -.05, y - (Y_NECK - .012)))


# ---- shirt: linen, wide sleeves rolled up over the elbow-side of the forearm ----------------------------------------------
T_CUFF = 1.40


def build_shirt():
    hand = np.zeros(len(tc), bool)
    for s, sg in SIDES:
        hand |= (arm_param(tc, s)[0] > T_CUFF + .10) & (np.sign(tc[:, 0]) == sg)
    sel = tights[(tc[:, 1] > Y_BELT - .02) & (tc[:, 1] < Y_NECK - .004) & ~hand]
    v, f, used = compact(body.v, body.f[sel])
    n = vertex_normals(v, f)
    side = np.where(v[:, 0] > 0, 1, -1)
    sleeve = np.zeros(len(v))
    for s, sg in SIDES:
        t, ax = arm_param(v, s)
        sleeve = np.maximum(sleeve, smoothstep(.05, .35, t) * (side == sg))
    y = v[:, 1]
    v0 = smooth_mesh(v + n * lerp(.007, .022, sleeve)[:, None], f, 3, .4)
    bd = boundary(f, len(v))
    for s, sg in SIDES:                          # a clean ring where the sleeve is rolled up
        t, ax = arm_param(v0, s)
        i = np.nonzero(bd & (t > 1.2) & (side == sg) & (np.linalg.norm(v0 - ax, axis=1) < .13))[0]
        c = lerp(J['foreArm' + s], J['hand' + s], T_CUFF - 1 + .02)
        d = norm(J['hand' + s] - J['foreArm' + s])
        q = v0[i] - c
        q = q - (q @ d)[:, None] * d
        v0[i] = c + norm(q) * np.linalg.norm(q, axis=1).mean() * .92
    grow = lerp(.03, .13, sleeve)
    hv, hf = subdivide(v0, f, 2)
    grow = np.concatenate([grow, grow[nearest(hv[len(v):], v0)[0][:, 0]]])
    pins = boundary(hf, len(hv)).astype(float)
    sim = cached('milo_shirt', [hv, grow, pins, 'a'], lambda: cloth_sim(hv, hf, [(tv + tn * .004, tf)], pins=pins, frames=26, stiff=12, bend=.35, mass=.35, grow=grow * .8,
                                                                       collide_dist=.003, thickness=.003))['v']
    sim = smooth_mesh(sim, hf, 2, .5)
    fv, ff = subdivide(sim, hf, 1)
    fn = vertex_normals(fv, ff)
    r_ = np.random.default_rng(12)
    disp = np.zeros(len(fv))
    for s, sg in SIDES:
        t, ax = arm_param(fv, s)
        L1, L2 = np.linalg.norm(J['foreArm' + s] - J['upperArm' + s]), np.linalg.norm(J['hand' + s] - J['foreArm' + s])
        along = np.where(t > 1, L1 + (t - 1) * L2, t * L1)
        hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
        axd = norm(J['hand' + s] - J['upperArm' + s])
        inner = norm(np.cross(hinge, axd))
        q = fv - ax
        ang = np.arctan2(q @ hinge, q @ inner)
        R0, spec = .070, []
        for i in range(9):                       # crook of the elbow
            spec.append((r_.normal(0, .025), L1 + r_.normal(0, .04), r_.normal(0, .35), r_.uniform(.10, .17), r_.uniform(.008, .013), r_.uniform(.005, .0085), r_.normal(0, .5)))
        for i in range(12):                      # fullness gathered at the shoulder seam and above the roll
            spec.append((r_.uniform(-math.pi, math.pi) * R0, r_.uniform(.03, .08), math.pi / 2 + r_.normal(0, .2), r_.uniform(.10, .16), r_.uniform(.008, .012), r_.uniform(.004, .007), r_.normal(0, .3)))
            spec.append((r_.uniform(-math.pi, math.pi) * R0, L1 + L2 * (T_CUFF - 1.08), math.pi / 2 + r_.normal(0, .3), r_.uniform(.08, .15), r_.uniform(.007, .011), r_.uniform(.004, .008), r_.normal(0, .3)))
        for i in range(12):
            spec.append((r_.uniform(-math.pi, math.pi) * R0, r_.uniform(.08, L1 + .02), (1 if (i % 3) else -1) * sg * r_.uniform(.25, .75), r_.uniform(.12, .20), r_.uniform(.010, .016), r_.uniform(.004, .007), r_.normal(0, .4)))
        disp += folds(ang * R0, along, spec, wrap=2 * math.pi * R0) * smoothstep(-.02, .2, t) * (np.sign(fv[:, 0]) == sg)
    disp += (fbm(fv * 22, 3, 5) - .5) * .004
    return fv + fn * disp[:, None], ff, sim[:len(v)], f, w_body[used]


sh_hi, sh_hf, sh_v, sh_f, sh_w = build_shirt()
SHS = Surface(sh_v, sh_f)
_t = np.max([arm_param(sh_v[sh_f].mean(1), s_)[0] * (np.sign(sh_v[sh_f].mean(1)[:, 0]) == g_) for s_, g_ in SIDES], 0)
SH_BODY = _t < .45


# ---- waistcoat ---------------------------------------------------------------------------------------------------------------
def build_vest():
    keep = np.linalg.norm(tc * [1, 0, .8], axis=1) < np.interp(tc[:, 1], [Y_NECK - .36, Y_NECK - .20], [.27, .40])
    for s, sg in SIDES:
        keep &= ~((np.sign(tc[:, 0]) == sg) & (arm_cut(tc, s) > .050))
        keep &= ~on_arm(tc, s)
    sel = tights[(tc[:, 1] > Y_VEST - .05) & (tc[:, 1] < Y_NECK + .015) & keep]
    v, f, used = compact(body.v, body.f[sel])
    n = vertex_normals(v, f)
    y = v[:, 1]
    skirt = 1 - smoothstep(Y_BELT - .09, Y_BELT, y)
    v0 = v + n * (.013 + .012 * skirt)[:, None]
    v0 = smooth_mesh(v0, f, 6, .5, fixed=boundary(f, len(v)))
    v0 = SHS.push_out(v0, .0065, 2)
    v0 = smooth_mesh(v0, f, 1, .4)
    near_ = np.exp(-((y - Y_BELT) / .035) ** 2)                      # drawn in by the belt
    v0 = v0 - n * (.006 * near_)[:, None]
    hv, hf = subdivide(v0, f, 3)
    hn = vertex_normals(hv, hf)
    r_ = np.random.default_rng(15)
    th, y_ = np.arctan2(hv[:, 0], hv[:, 2]), hv[:, 1]
    RT, spec = .20, []
    for i in range(24):                          # gathered by the belt, up and down
        a_ = r_.uniform(-math.pi, math.pi)
        L_ = r_.uniform(.07, .16)
        spec.append((a_ * RT, Y_BELT + L_ * .40 * (1 if i % 3 else -1), math.pi / 2 + r_.normal(0, .18), L_, r_.uniform(.008, .014), r_.uniform(.003, .006), r_.normal(0, .25)))
    for i in range(6):                           # pulled towards the buttons over the belly
        for sg in (1, -1):
            spec.append((sg * .065 + r_.normal(0, .01), Y_BELT + .05 + i * .048 + r_.normal(0, .008), sg * r_.normal(-.12, .14), r_.uniform(.08, .13), r_.uniform(.007, .010), r_.uniform(.0025, .0045), r_.normal(0, .3)))
    for sg in (1, -1):
        for i in range(4):
            spec.append((sg * (1.15 + r_.normal(0, .1)) * RT, Y_NECK - .24 - i * .035, sg * r_.uniform(.5, .9), r_.uniform(.10, .16), r_.uniform(.009, .013), r_.uniform(.003, .005), r_.normal(0, .3)))
    d_ = folds(th * RT, y_, spec, wrap=2 * math.pi * RT) + (fbm(hv * 20, 3, 6) - .5) * .003
    return hv + hn * d_[:, None], hf, v0, f, w_body[used]


ve_hi, ve_hf, ve_v, ve_f, ve_w = build_vest()
SV = Surface(ve_v, ve_f)


# ---- trousers ------------------------------------------------------------------------------------------------------------------
def build_trousers():
    sel = tights[(tc[:, 1] < Y_VEST + .055) & (tc[:, 1] > Y_CUFF - .005)]
    v, f, used = compact(body.v, body.f[sel])
    n = vertex_normals(v, f)
    leg = 1 - smoothstep(J['thighL'][1] - .12, J['thighL'][1] + .04, v[:, 1])
    v0 = smooth_mesh(v + n * (.005 + .019 * leg)[:, None], f, 2, .4)
    bd = boundary(f, len(v))
    for s, sg in SIDES:
        i = np.nonzero(bd & (v[:, 1] < KNEE) & (np.sign(v[:, 0]) == sg))[0]
        c = v0[i].mean(0)
        q = (v0[i] - c) * [1, 0, 1]
        v0[i] = V(c[0], Y_CUFF, c[2]) + norm(q) * np.linalg.norm(q, axis=1).mean() * .90
    hv, hf = subdivide(v0, f, 2)
    grow = .03 + .12 * (1 - smoothstep(J['thighL'][1] - .12, J['thighL'][1] + .04, hv[:, 1]))
    pins = boundary(hf, len(hv)).astype(float)
    sim = cached('milo_trousers', [hv, grow, 'b'], lambda: cloth_sim(hv, hf, [(tv + tn * .003, tf)], pins=pins, frames=34, stiff=14, bend=.4, mass=.4, grow=grow * .8, collide_dist=.003, thickness=.003))['v']
    sim = smooth_mesh(sim, hf, 2, .5)
    fv, ff = subdivide(sim, hf, 1)
    fn = vertex_normals(fv, ff)
    r_ = np.random.default_rng(16)
    disp = np.zeros(len(fv))
    for s, sg in SIDES:
        c = lambda y: np.stack([np.interp(y, [KNEE, J['thighL'][1]], [J['shin' + s][0], J['thigh' + s][0]]), y, np.interp(y, [KNEE, J['thighL'][1]], [J['shin' + s][2], J['thigh' + s][2]])], -1)
        q = fv - c(fv[:, 1])
        ang = np.arctan2(q[:, 0], q[:, 2])
        R0, spec = .095, []
        for i in range(10):                      # behind and beside the knee
            spec.append((r_.uniform(-math.pi, math.pi) * R0, KNEE + r_.normal(.02, .05), r_.normal(0, .35), r_.uniform(.10, .17), r_.uniform(.009, .014), r_.uniform(.004, .008), r_.normal(0, .5)))
            spec.append((r_.uniform(-math.pi, math.pi) * R0, Y_CUFF + r_.uniform(.03, .07), math.pi / 2 + r_.normal(0, .3), r_.uniform(.08, .13), r_.uniform(.008, .012), r_.uniform(.004, .008), r_.normal(0, .3)))
        for i in range(8):
            spec.append((sg * r_.uniform(-1.4, 1.2) * R0, r_.uniform(KNEE + .1, J['thighL'][1] - .02), -sg * r_.uniform(.2, .8), r_.uniform(.12, .20), r_.uniform(.010, .016), r_.uniform(.003, .006), r_.normal(0, .4)))
        disp += folds(ang * R0, fv[:, 1], spec, wrap=2 * math.pi * R0) * (np.sign(fv[:, 0]) == sg)
    disp += (fbm(fv * 20, 3, 5) - .5) * .004
    return fv + fn * disp[:, None], ff, sim[:len(v)], f, w_body[used]


tr_hi, tr_hf, tr_v, tr_f, tr_w = build_trousers()


# ---- cloak: simulated in the game's rest pose with the arms swung forward, then taken back into the bind pose ------------------
def unskin(v, w, pose=None):
    M = rig.world(pose)
    S = np.stack([M[n] @ rig.ibm(n) for n in rig.names])
    A = np.einsum('vb,bij->vij', w, S)
    x = np.concatenate([v, np.ones((len(v), 1))], 1)
    return np.linalg.solve(A, x[..., None])[:, :3, 0]


Y_HEM = .50
CLOAK = (23, 16)                                 # columns, rows


def cloak_weights(v):
    """Shoulders and yoke follow the trunk, the rest the cape chain (rest pose points)."""
    yr = v[:, 1]
    a, b, c = (P[f'cape{i}'][1] for i in (1, 2, 3))
    top = smoothstep(a - .06, a + .13, yr)
    k2 = 1 - smoothstep(b - .10, b + .12, yr)
    k3 = 1 - smoothstep(c - .10, c + .12, yr)
    side = smoothstep(.13, .24, np.abs(v[:, 0])) * smoothstep(P['upperArmL'][1] - .16, P['upperArmL'][1] + .01, yr) * .55
    sg = v[:, 0] > 0
    w = {'chest': top * (1 - side), 'shoulderL': top * side * sg * .6, 'shoulderR': top * side * ~sg * .6, 'upTwistL': top * side * sg * .4, 'upTwistR': top * side * ~sg * .4,
         'cape1': (1 - top) * (1 - k2), 'cape2': (1 - top) * k2 * (1 - k3), 'cape3': (1 - top) * k3}
    return rig.mix(len(v), **w)


def cloak_folds(u_, t2):
    """Height of the deep folds at (column -1..1, length 0..1), metres."""
    rf, d_ = np.random.default_rng(44), np.zeros(len(u_))
    for i, c_ in enumerate(np.linspace(-.90, .90, 9) + rf.normal(0, .035, 9)):
        t0_, w_, H_ = rf.uniform(.20, .42), rf.uniform(.050, .080), rf.uniform(.026, .044)
        x_ = u_ - c_ * (.86 + .16 * t2) - .03 * np.sin(t2 * 5 + i)
        w_ = w_ * (.75 + .45 * t2)
        d_ += H_ * smoothstep(t0_, t0_ + .42, t2) * (np.exp(-(x_ / w_) ** 2) - .55 * np.exp(-((np.abs(x_) - 1.75 * w_) / w_) ** 2))
    return d_


def build_cloak():
    NC, NR = CLOAK
    pose = {'upperArmL': euler_yxz(-.75, 0, .10), 'upperArmR': euler_yxz(-.75, 0, -.10), 'foreArmL': euler_yxz(-.5), 'foreArmR': euler_yxz(-.5)}
    cols = []
    for v, f, w in ((sh_v, sh_f, sh_w), (ve_v, ve_f, ve_w), (tr_v, tr_f, tr_w)):
        p = rig.skin(v, w, pose)
        cols.append((p, f))
    hs = Surface(np.concatenate([c[0] for c in cols[:2]]), np.concatenate([tri_faces(cols[0][1]), tri_faces(cols[1][1]) + len(cols[0][0])]))
    dy = P['neck'][1] - J['neck'][1]
    yn = Y_NECK + dy
    c0 = V(0, yn - .20, J['neck'][2] - .01)
    pts, meta, YR = [], [], 5                                      # rows 0..YR-1 lie on the shoulders, the rest hangs from them
    for r in range(NR):
        for c in range(NC):
            u = 2 * c / (NC - 1) - 1                               # -1 right ... 1 left; 0 = middle of the back
            k = min(r / (YR - 1), 1)
            a = u * math.radians(lerp(112, 98, k))
            d = V(math.sin(a), 0, -math.cos(a))
            phi = lerp(math.radians(29 + 5 * u * u), math.radians(lerp(80, 63, abs(u) ** 1.5)), k)
            q = d * math.sin(phi) + V(0, math.cos(phi), 0)
            p = hs.out(c0, q, .7) + q * .012
            t = max(r - YR + 1, 0) / (NR - YR)                     # share of the hanging part
            if t > 0:
                a2 = u * math.radians(lerp(98, 76, min(t * 2.5, 1)))
                d2 = V(math.sin(a2), 0, -math.cos(a2))
                e = np.linalg.norm(p * [1, 0, 1])
                p = V(0, lerp(p[1], Y_HEM + dy, t), 0) + d2 * (e + .03 + .12 * t + (.044 + .034 * t) * min(t * 2.5, 1) * math.cos(u * 15 + .4 + .9 * math.sin(u * 4 + 1)) * (.75 + .25 * math.sin(u * 7 + 2)))
            pts.append(p)
            meta.append((u, r / (NR - 1)))
    v0, f = np.array(pts), grid_faces(NC, NR)
    v0 = smooth_grid(v0.reshape(NR, NC, 3), 1, .4).reshape(-1, 3)
    n = vertex_normals(v0, f)
    if (n * (v0 - c0) * [1, 0, 1]).sum() < 0:
        f = f[:, ::-1]
    hv, hf = subdivide(v0, f, 2)
    mt = np.array(meta)
    t_ = np.concatenate([mt[:, 1], mt[nearest(hv[len(v0):], v0)[0][:, 0], 1]])
    pins = t_ <= (YR - 1.4) / (NR - 1)
    sim = cached('milo_cloak', [hv, pins, cols[0][0], cols[1][0], 'e'], lambda: cloth_sim(hv, hf, [(c[0] + vertex_normals(*c) * .004, c[1]) for c in cols], pins=pins.astype(float), frames=70, grow=.06, stiff=16, bend=1.6,
                                                                                         mass=.5, damp=7, collide_dist=.006, thickness=.005, quality=7, friction=8))['v']
    sim = smooth_mesh(sim, hf, 2, .5)
    rest = [(rig.skin(v, w), f_) for v, f_, w in ((sh_v, sh_f[SH_BODY], sh_w), (ve_v, ve_f, ve_w))]           # the shoulders as they are with hanging arms
    top_ = np.nonzero(sim[:, 1] > yn - .40)[0]
    so = Surface(np.concatenate([q_[0] for q_ in rest]), np.concatenate([tri_faces(rest[0][1]), tri_faces(rest[1][1]) + len(rest[0][0])]))
    sim[top_] = so.push_out(sim[top_], .009, 2)
    sim = smooth_mesh(sim, hf, 3, .5)
    w_ = cloak_weights(sim)                                        # room for the sleeves while the arms swing: tested in a few poses
    bind, need = unskin(sim, w_), np.zeros(len(sim))
    for sw, sp, ch in ((-.9, .05, 0), (.65, .05, 0), (-.5, .45, 0), (-1.0, .1, .35), (.2, .25, .2)):
        ps = {'upperArmL': euler_yxz(sw, 0, sp), 'upperArmR': euler_yxz(sw, 0, -sp), 'foreArmL': euler_yxz(-.6), 'foreArmR': euler_yxz(-.6), 'chest': euler_yxz(ch)}
        so = Surface(np.concatenate([rig.skin(sh_v, sh_w, ps), rig.skin(ve_v, ve_w, ps)]), np.concatenate([tri_faces(sh_f[SH_BODY]), tri_faces(ve_f) + len(sh_v)]))
        q = rig.skin(bind, w_, ps)
        need = np.maximum(need, np.linalg.norm(so.push_out(q, .016, 1) - q, axis=1))
    need = np.minimum(need, .042) * smoothstep(yn - .50, yn - .32, sim[:, 1])
    need = np.maximum(need * .7, smooth_mesh(np.repeat(need[:, None], 3, 1), hf, 4, .5)[:, 0])
    log('cloak lifted by up to', need.max().round(3))
    sim = smooth_mesh(sim + vertex_normals(sim, hf) * need[:, None], hf, 2, .4)
    # deep folds that fall from the shoulders and open towards the hem; they ride on the cloth grid
    pm = subdivide(np.c_[mt, mt[:, 0] * 0], f, 2, simple=True)[0]
    d_, n_ = cloak_folds(pm[:, 0], pm[:, 1]), vertex_normals(smooth_mesh(sim, hf, 8, .5), hf)
    sim = sim + n_ * d_[:, None]
    fv, ff = subdivide(sim, hf, 1)
    fn = vertex_normals(fv, ff)
    fv = fv + fn * ((fbm(fv * 16, 3, 5) - .5) * .007)[:, None]
    return fv, ff, sim[:len(v0)], f, mt


ck_hi, ck_hf, ck_v, ck_f, ck_m = build_cloak()


NC, NR = CLOAK
if ULTRA:                                        # twice the columns and rows, laid back onto the fine cloth
    NC2, NR2 = 2 * NC - 1, 2 * NR - 1
    fine = lambda G, n: np.stack([catmull(G[:, i], n) for i in range(G.shape[1])], 1)
    G = fine(fine(ck_v.reshape(NR, NC, 3).transpose(1, 0, 2), NC2).transpose(1, 0, 2), NR2)
    mg = lambda n, k: np.linspace(0, n - 1, k)
    rr_ = np.interp(mg(NR, NR2), np.arange(NR), ck_m.reshape(NR, NC, 2)[:, 0, 1])
    cs_ = Surface(ck_hi, ck_hf)
    q_ = np.array([cs_.near(p_)[0] for p_ in G.reshape(-1, 3)])
    G = np.where(np.linalg.norm(q_ - G.reshape(-1, 3), axis=1)[:, None] < .03, q_, G.reshape(-1, 3)).reshape(G.shape)
    ck_v, NC, NR = G.reshape(-1, 3), NC2, NR2
    ck_m = np.stack(np.broadcast_arrays(np.linspace(-1, 1, NC)[None], rr_[:, None]), -1).reshape(-1, 2)
    ck_f = grid_faces(NC, NR) if np.allclose(ck_f[0], grid_faces(*CLOAK)[0]) else grid_faces(NC, NR)[:, ::-1]
CLOAK = (NC, NR)
CV = np.array([.24, .43, .62, .81, 1.0])         # rows of the cloth joints as share of the cloak's length


def cloth_place():
    G = smooth_grid(ck_v.reshape(NR, NC, 3), 3, .5, fixed_rows=True)
    vs = ck_m.reshape(NR, NC, 2)[:, 0, 1]
    for r in range(GR):
        ln = np.stack([np.interp(CV[r], vs, G[:, c, 0]) for c in range(NC)]), np.stack([np.interp(CV[r], vs, G[:, c, 1]) for c in range(NC)]), np.stack([np.interp(CV[r], vs, G[:, c, 2]) for c in range(NC)])
        for c in range(GC):
            q = V(*(np.interp(c / (GC - 1) * (NC - 1), np.arange(NC), k) for k in ln))
            rig.J[CLOTH[r][c]] = rig.to_bind('chest', q)
    rig._place()


def cloth_weights(v, m):
    """Above the first row the cloak follows shoulders and chest, below it hangs on the four nearest joints of the grid. m = (column -1..1, length 0..1)."""
    w = np.zeros((len(v), len(rig.names)), np.float32)
    top = 1 - smoothstep(CV[0] - .13, CV[0] + .015, m[:, 1])
    side = smoothstep(.13, .24, np.abs(v[:, 0])) * smoothstep(P['upperArmL'][1] - .16, P['upperArmL'][1] + .01, v[:, 1]) * .55
    k = lambda n: rig.names.index(n)
    w[:, k('chest')] = top * (1 - side)
    for s, sg in (('L', v[:, 0] > 0), ('R', v[:, 0] <= 0)):
        w[:, k('shoulder' + s)], w[:, k('upTwist' + s)] = top * side * sg * .6, top * side * sg * .4
    y, x = np.interp(m[:, 1], CV, np.arange(GR)), np.clip((m[:, 0] + 1) / 2, 0, 1) * (GC - 1)
    r0_, c0_ = np.minimum(y.astype(int), GR - 2), np.minimum(x.astype(int), GC - 2)
    fy, fx = y - r0_, x - c0_
    ix = np.array([[k(n) for n in q] for q in CLOTH])
    i = np.arange(len(v))
    for dr in (0, 1):
        for dc in (0, 1):
            np.add.at(w, (i, ix[r0_ + dr, c0_ + dc]), (1 - top) * (fy if dr else 1 - fy) * (fx if dc else 1 - fx))
    # the file keeps four joints per vertex: drop the weakest here, so that bind pose and file agree
    o = np.argsort(-w, 1)[:, 4:]
    np.put_along_axis(w, o, 0, 1)
    return w / w.sum(1, keepdims=True)


cloth_place()
_gm = Surface(ck_v, ck_f)


def cloak_param(v):
    """(column, length) of free points: from the nearest triangle of the game mesh."""
    t, out_ = tri_faces(ck_f), np.zeros((len(v), 2))
    for i, p_ in enumerate(v):
        loc, _, fi, _ = _gm.bvh.find_nearest(tuple(p_))
        out_[i] = barycentric(np.array(loc), *ck_v[t[fi]]) @ ck_m[t[fi]]
    return out_


ck_w, ck_hw = cloth_weights(ck_v, ck_m), cloth_weights(ck_hi, cached('milo_cloakparam', [ck_v, ck_hi], lambda: cloak_param(ck_hi))['v'])
ck_b, ck_hb = unskin(ck_v, ck_w), unskin(ck_hi, ck_hw)            # bind pose

if 'geo1' in sys.argv:
    rs = lambda v, w, pose=None: rig.skin(v, w, pose)
    base_i = lambda pose: [dict(v=rs(body.v, w_body, pose), f=body.f[bf], color=(.72, .55, .46), rough=.55), dict(v=rs(ve_v, ve_w, pose), f=ve_f, color=(.72, .52, .18)),
                           dict(v=rs(sh_v, sh_w, pose), f=sh_f, color=(.8, .76, .66)), dict(v=rs(tr_v, tr_w, pose), f=tr_f, color=(.2, .34, .38)), dict(v=rs(ck_b, ck_w, pose), f=ck_f, color=(.40, .22, .36))]
    im = Image.new('RGB', (2080, 700))
    for i, vw in enumerate(('front', 'side', 'qb', 'q')):
        render(base_i(None), TMP + f'b{i}.png', vw, (520, 700), 6)
        im.paste(Image.open(TMP + f'b{i}.png').convert('RGB'), (i * 520, 0))
    im.save(TMP + 'body.jpg')
    hi_ = [dict(v=ve_hi, f=ve_hf, color=(.72, .52, .18)), dict(v=sh_hi, f=sh_hf, color=(.8, .76, .66)), dict(v=tr_hi, f=tr_hf, color=(.2, .34, .38)), dict(v=body.v, f=body.f[bf], color=(.72, .55, .46))]
    for i, vw in enumerate(('front', 'side', 'qb')):
        render(hi_ if i < 2 else [dict(v=ck_hi, f=ck_hf, color=(.40, .22, .36))], TMP + f'b{i}.png', vw, (690, 900), 6)
        im = Image.new('RGB', (2080, 900)) if not i else im
        im.paste(Image.open(TMP + f'b{i}.png').convert('RGB'), (i * 690, 0))
    im.save(TMP + 'body2.jpg')
    sys.exit()


# ---- things laid on the garments ------------------------------------------------------------------------------------------------
gc3 = ve_v[ve_f].mean(1)
STR = np.concatenate([ve_v, sh_v]), np.concatenate([ve_f, sh_f[SH_BODY] + len(ve_v)])
ST = Surface(*STR)                               # trunk: waistcoat over shirt
W_TR = (STR[0], STR[1], np.concatenate([ve_w, sh_w]))
parts, NB = {}, len(rig.names)


# ultra: extra points (rows, columns) for everything round and soft
DENSE = dict(scarf=(2, 1), scarf_end=(2, 1), roll=(1, 2), band=(1, 2), puttee=(1, 1), belt=(1, 2), strap=(1, 2), pouch=(1, 2), flap=(2, 2), brass=(1, 2), lcap=(1, 2), lfoot=(1, 2), sepal=(1, 1), vial=(1, 1), loop=(1, 1),
             button=(1, 1), clasp=(1, 2), grip=(1, 2), calyx=(1, 1), floret=(1, 1), leaf=(1, 2), binding=(2, 1), wick=(1, 1))


def denser(grid, w, kind, wrap):
    """Catmull-Rom points between the given ones; weights go along linearly."""
    fr, fc = DENSE.get(kind, (1, 1))
    nr, nc = grid.shape[:2]
    a = np.concatenate([grid, w.reshape(nr, nc, -1)], 2)
    if fc > 1:
        if wrap:
            q = np.concatenate([a[:, -2:], a, a[:, :3]], 1)
            m = (-q[:, :-3] + 9 * q[:, 1:-2] + 9 * q[:, 2:-1] - q[:, 3:]) / 16               # between column k - 1 and k
            a = np.stack([a, m[:, 1:1 + nc]], 2).reshape(nr, 2 * nc, -1)
        else:
            a = np.stack([catmull(x, 2 * nc - 1) for x in a])
        nc = a.shape[1]
    if fr > 1:
        a = np.stack([catmull(a[:, j], 2 * nr - 1) for j in range(nc)], 1)
    w = np.maximum(a[..., 3:], 0).reshape(-1, a.shape[2] - 3)
    return a[..., :3], (w / np.maximum(w.sum(1, keepdims=True), 1e-9)).astype(np.float32)


def add(name, material, grid, w, wrap=False, flip=False, check=True, **attr):
    """Register a grid patch; w = weights per grid point (or a bone name). The normalised grid position is kept for painting."""
    nr, nc = grid.shape[:2]
    if isinstance(w, str):
        w = rig.one(nr * nc, w)
    if ULTRA:
        grid, w = denser(np.asarray(grid, float), w, attr.get('kind'), wrap)
        nr, nc = grid.shape[:2]
    p = grid_part(name, material, grid, wrap, flip, w)
    q_ = p.pos[p.tris] - p.pos.mean(0)
    if check and np.einsum('ij,ij', np.cross(q_[:, 0], q_[:, 1]), q_[:, 2]) < 0:          # negative volume = inside out
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    n2 = nc + 1 if wrap else nc
    uv = grid_uv(grid, wrap).reshape(-1, 2)
    p.size = np.array([1e3 if wrap else uv[:, 0].max(), uv[:, 1].max()])
    p.param = p.uv / uv.max(0)
    p.edge = np.zeros(len(p.pos))
    for k, x in attr.items():
        setattr(p, k, x)
    parts[name] = p
    return p


def on_trunk(grid):
    return transfer_weights(grid.reshape(-1, 3), *W_TR)


def ring_dirs(n, a0=0.0, a1=2 * math.pi, end=False):
    a = np.linspace(a0, a1, n, endpoint=end)
    return a, np.stack([np.sin(a), np.zeros(n), np.cos(a)], 1)      # 0 = front, positive towards the left side (+X)


def cord(pts, nrm, r, seg=4, closed=False, flat=1.0):
    """Round binding along a line on the garment -> grid (points, seg)."""
    pts, nrm = np.asarray(pts), norm(nrm)
    tg = norm(np.roll(pts, -1, 0) - np.roll(pts, 1, 0)) if closed else norm(np.gradient(pts, axis=0))
    sd = norm(np.cross(tg, nrm))
    G = np.array([pts + sd * math.cos(x) * r + nrm * math.sin(x) * r * flat for x in np.linspace(0, 2 * math.pi, seg, endpoint=False) + math.pi / seg]).transpose(1, 0, 2)
    return np.concatenate([G, G[:1]]) if closed else G


def surf_line(pts, surf, lift=.002):
    out = [surf.near(p) for p in pts]
    n = np.array([o[1] for o in out])
    n = norm(smooth_grid(n[:, None].repeat(3, 1), 2)[:, 1])
    return np.array([o[0] for o in out]) + n * lift, n


def hem_y(a):
    """Lower edge of the waistcoat by the angle from the front: two soft points beside the closure."""
    a = np.arctan2(np.sin(a), np.cos(a))
    return Y_VEST - .026 * np.exp(-((np.abs(a) - .26) / .17) ** 2) + .034 * np.exp(-((a - .03) / .09) ** 2) + .004


# bindings of the waistcoat: neckline, closure, hem, armholes
X0 = .006
half = lambda y: np.interp(y, [Y_V, Y_V + .12, Y_NECK - .06, Y_NECK + .05], [0, .062, .098, .105])
ys = np.linspace(Y_V, Y_NECK - .012, 8)
for sg, nm in ((1, 'L'), (-1, 'R')):
    q = np.array([SV.out(V(X0 + sg * half(y), y, 0), V(0, 0, 1)) for y in ys])
    q, n_ = surf_line(q, SV)
    G = cord(q, n_, .0052, 4)
    add('v' + nm, 'cloth_milo', G, on_trunk(G), kind='binding')
ys = np.linspace(Y_V, hem_y(np.array(.03)) + .002, 9)
q = np.array([SV.out(V(X0 + .012, y, 0), V(0, 0, 1)) for y in ys])
q, n_ = surf_line(q, SV)
G = cord(q, n_, .0038, 3)
add('closure', 'cloth_milo', G, on_trunk(G), kind='binding')
a = np.linspace(.03, 2 * math.pi + .03, 27, endpoint=False)
q = np.array([SV.out(V(0, hem_y(x), 0), V(math.sin(x), 0, math.cos(x))) for x in a])
n_ = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
G = cord(q + n_ * .001, n_, .0055, 4, True)
add('hem', 'cloth_milo', G, on_trunk(G), kind='binding')


def contour(v, f, d):
    """Longest closed zero line of the vertex values d on a triangle mesh, in order."""
    t = tri_faces(f)
    link = {}
    pt = {}
    for q in t[(d[t] > 0).any(1) & (d[t] <= 0).any(1)]:
        cut = []
        for i, j in ((q[0], q[1]), (q[1], q[2]), (q[2], q[0])):
            if (d[i] > 0) != (d[j] > 0):
                e = (min(i, j), max(i, j))
                pt[e] = lerp(v[i], v[j], d[i] / (d[i] - d[j]))
                cut.append(e)
        link.setdefault(cut[0], []).append(cut[1])
        link.setdefault(cut[1], []).append(cut[0])
    best = []
    while link:
        e = next(iter(link))
        line = [e]
        while True:
            n_ = [x for x in link.pop(e, []) if x in link]
            if not n_:
                break
            e = n_[0]
            line.append(e)
        best = max(best, line, key=len)
    return np.array([pt[e] for e in best])


_v2, _f2 = subdivide(ve_v, ve_f, 1, simple=True)
for s, sg in SIDES:
    d_ = np.where(np.sign(_v2[:, 0]) == sg, arm_cut(_v2, s), -1)
    q = contour(_v2, _f2, d_)
    ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[q, q[:1]], axis=0), axis=1))]
    q = np.array([[np.interp(x, ln, np.r_[q[:, j], q[:1, j]]) for j in range(3)] for x in np.linspace(0, ln[-1], 20, endpoint=False)])
    q = smooth_grid(q[:, None].repeat(3, 1).transpose(1, 0, 2), 2, .5, wrap=True)[1]
    n_ = np.array([SV.near(p_)[1] for p_ in q])
    n_ = norm(n_ * np.sign(np.einsum('ij,ij->i', n_, (q - V(0, Y_ARM, 0)) * [1, .3, 1]))[:, None])
    log('armhole', s, len(q), round(ln[-1], 2), 'y', q[:, 1].min().round(3), q[:, 1].max().round(3), Y_ARM.round(3))
    G = cord(q + n_ * .0015, n_, .0055, 4, True)
    add('arm' + s, 'cloth_milo', G, on_trunk(G), kind='binding')


def arm_ring(s, t, n, surf, gap):
    """Closed ring around the arm at arm_param t (1..2 forearm)."""
    a0, b0, c0 = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
    p, ax = (lerp(b0, c0, t - 1), norm(c0 - b0)) if t >= 1 else (lerp(a0, b0, t), norm(b0 - a0))
    fr = frame(ax, -body.palm_normal(s.lower()))
    q = np.array([fr[:, 1] * math.cos(x) + fr[:, 2] * math.sin(x) for x in np.linspace(0, 2 * math.pi, n, endpoint=False)])
    r = np.array([np.linalg.norm(surf.out(p, d, .16, default=p + d * .05) - p) for d in q])
    r = np.minimum(np.convolve(np.r_[r[-2:], r, r[:2]], [.1, .2, .4, .2, .1], 'valid'), np.median(r) * 1.2)
    return p + q * (r + gap)[:, None]


def arm_weights(G, s):
    w = rig.one(G.shape[0] * G.shape[1], 'foreArm' + s)
    rig.split_twist(w, G.reshape(-1, 3))
    return w


for s, sg in SIDES:                              # rolled-up sleeve: two soft turns
    prof = [(1.40, -.004), (1.425, .003), (1.40, .0125), (1.345, .0150), (1.30, .0125), (1.293, .0150), (1.23, .0165), (1.185, .002)]
    G = np.array([arm_ring(s, t, 13, hull, g + .003) for t, g in prof])
    i_, j_ = np.mgrid[0:len(prof), 0:13]
    c = G.mean(1, keepdims=True)
    G = c + (G - c) * (1 + .050 * np.sin(j_ * 2.4 + i_ * .9 + sg) * (i_ > 1) + .03 * np.sin(j_ * 1.1 - i_))[..., None]
    add('roll' + s, 'cloth_milo', G, arm_weights(G, s), wrap=True, kind='roll')

# bands below the knees
LEG = {s: Surface(tr_v, tr_f[np.sign(tr_v[tr_f].mean(1)[:, 0]) == sg]) for s, sg in SIDES}
SKIN_S = Surface(body.v, body.f[bf])
for s, sg in SIDES:
    c0 = lerp(J['shin' + s], J['foot' + s], (KNEE - Y_CUFF) / (KNEE - J['foot' + s][1]))
    rows = []
    a, d = ring_dirs(15)
    base_r = np.max([[np.linalg.norm(SKIN_S.out(c0 - V(0, z, 0), q, .2) - c0 + V(0, z, 0)) for q in d] for z in (0, .024)], 0) + .002
    base_r = np.convolve(np.r_[base_r[-2:], base_r, base_r[:2]], [.1, .2, .4, .2, .1], 'valid')
    for h, g in ((.018, .004), (.016, .013), (-.016, .0125), (-.020, .009), (-.017, .001)):
        rows.append(c0 + d * (base_r + g)[:, None] + V(0, h, 0))
    G = np.array(rows)
    add('band' + s, 'cloth_milo', G, transfer_weights(G.reshape(-1, 3), body.v, body.f[bf], w_body), wrap=True, kind='band')
    KB = c0 + norm(V(sg, 0, .35)) * (np.interp(math.atan2(sg, .35) % 6.283, a, base_r) + .0125)

# linen strips wound around the calves, from the ankle up to the trousers
WRAP = .122                                      # lower end above the ground
for s, sg in SIDES:
    rows, nr_ = [], 9
    a, d = ring_dirs(12)
    for i, y in enumerate(np.linspace(Y_CUFF + .012, WRAP, nr_)):
        c0 = lerp(J['shin' + s], J['foot' + s], (KNEE - y) / (KNEE - J['foot' + s][1]))
        rr_ = np.array([np.linalg.norm((SKIN_S.out(c0, q, .16) - c0) * [1, 0, 1]) for q in d])
        rr_ = np.convolve(np.r_[rr_[-2:], rr_, rr_[:2]], [.05, .2, .5, .2, .05], 'valid')
        rows.append(c0 + d * (rr_ + (.0095 if 0 < i < nr_ - 1 else .0075 if i == 0 else .0060))[:, None])
    G = np.array(rows)
    add('puttee' + s, 'cloth_milo', G, transfer_weights(G.reshape(-1, 3), body.v, body.f[bf], w_body), wrap=True, kind='puttee')

# scarf: wound twice, thick wool, a knot in front
a, d = ring_dirs(24)
nf = bf[(np.abs(bc[:, 0]) < .13) & (bc[:, 1] > Y_NECK - .14) & (bc[:, 1] < Y_NECK + .05)]
SN = Surface(np.concatenate([STR[0], body.v]), np.concatenate([STR[1], body.f[nf] + len(STR[0])]))
C0 = V(0, 0, J['neck'][2] + .004)


def neck_radius(y):
    o = C0 + V(0, y, 0)
    r = np.array([np.linalg.norm(SKIN_NECK.out(o, dd, .22, default=o + dd * .085) - o) for dd in d])
    return np.convolve(np.r_[r[-2:], r, r[:2]], [.1, .2, .4, .2, .1], 'valid')


SKIN_NECK = Surface(body.v, body.f[nf])
fr_ = (np.cos(a) + 1) / 2
RN = np.minimum(neck_radius(Y_NECK - .012), .118)
prof = [(.046, .000), (.052, .012), (.040, .028), (.018, .031), (.005, .024), (-.008, .032), (-.030, .038), (-.048, .030), (-.056, .012)]
rows = []
for k, (h, o) in enumerate(prof):
    wob = .0045 * np.sin(a * 3 + k * .8) + .0035 * np.sin(a * 5 + 1.3 * k)
    y = Y_NECK + h * (1 - .22 * fr_) - .040 * fr_ ** 2 - .006 + .006 * np.sin(a * 2 + .6)
    rows.append(C0 + d * (RN + o + wob + .012 * fr_ * (h < 0))[:, None] + np.stack([0 * a, y, 0 * a], 1))
G = smooth_grid(np.array(rows), 1, .25, wrap=True)
wn = transfer_weights(G.reshape(-1, 3), body.v, body.f[bf], w_body)
add('scarf', 'cloth_milo', G, wn, wrap=True, kind='scarf')
SCARF = G
kc = G[5, 23] + V(0, -.004, .004)                 # knot and two short ends
G = np.array([[kc + V(-.004, 0, 0) + V(math.cos(x) * r_ * .95, y_ + .006 * math.sin(x * 2), math.sin(x) * r_ * .75) for x in np.linspace(0, 2 * math.pi, 9, endpoint=False)]
              for y_, r_ in ((.026, .006), (.020, .020), (.002, .0265), (-.016, .021), (-.024, .008))])
add('knot', 'cloth_milo', G, transfer_weights(np.repeat((kc - V(0, .05, .02))[None], 45, 0), *W_TR), wrap=True, kind='scarf')
for i, (dx, L_, w_) in enumerate(((-.030, .125, .046), (.022, .095, .042))):
    rows = []
    for r in range(6):
        t = r / 5
        yy = kc[1] - .012 - L_ * t
        cx = kc[0] + dx * (.25 + .95 * t)
        row = []
        for c_ in range(4):
            x = cx + (c_ / 3 - .5) * w_ * (.45 + .55 * min(1, t * 1.8))
            s_ = ST.out(V(x, yy, 0), V(0, 0, 1))
            row.append(s_ + V(0, 0, .013 * (1 - t) + .006 + (.005 if c_ in (1, 2) else 0) + .005 * math.sin(c_ * 2 + i)))
        rows.append(row)
    G = np.array(rows)
    G[0, :, 2] = np.minimum(G[0, :, 2], kc[2])
    p = add(f'end{i}', 'cloth_milo', G, on_trunk(G), check=False, kind='scarf_end')
    if p.nrm[:, 2].mean() < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm

# ---- belt, bandolier with oil vials, pouch, buttons -----------------------------------------------------------------------------------
hipsw = lambda G: rig.mix(G.shape[0] * G.shape[1], hips=np.full(G.shape[0] * G.shape[1], .7), spine=np.full(G.shape[0] * G.shape[1], .3))
a, d = ring_dirs(34)
dip = -.016 * np.cos(a) - .002                    # sits a little lower under the belly
G = np.array([[SV.out(V(0, Y_BELT + h + dp, 0), q) + q * .003 for q, dp in zip(d, dip)] for h in (.026, 0, -.026)])
rr = np.linalg.norm(G * [1, 0, 1], axis=2).max(0)
rr = np.convolve(np.r_[rr[-3:], rr, rr[:3]], np.ones(7) / 7, 'valid')
G = np.array([[q * r + V(0, Y_BELT + h + dp, 0) for q, r, dp in zip(d, rr, dip)] for h in (.030, .027, -.027, -.030)])
G[1:3] += (d * .0042)[None]
belt_w = on_trunk(G)
add('belt', 'leather_brass', G, belt_w, wrap=True, kind='belt')
BELT = G
B_TR = (np.concatenate([BELT[1], BELT[2]]), np.array([[i, 34 + i, 34 + (i + 1) % 34, (i + 1) % 34] for i in range(34)]), belt_w[34:102])


def on_belt(ang, h=0.0, out=0.0):
    k = np.interp(ang % (2 * math.pi), np.r_[a, 2 * math.pi], np.r_[rr, rr[0]])
    return V(math.sin(ang), 0, math.cos(ang)) * (k + out) + V(0, Y_BELT + h - .016 * math.cos(ang) - .002, 0)


def buckle(c, right, up, out, w, h, bar=.0050, th=.005, n=14):
    path = []
    for i in range(n):
        x = 2 * math.pi * i / n
        cx, cy = math.cos(x), math.sin(x)
        k = (abs(cx) ** 4 + abs(cy) ** 4) ** (-1 / 4)
        path.append((c + right * cx * k * w / 2 + up * cy * k * h / 2, norm(right * cx * k * h + up * cy * k * w)))
    G = np.array([[p + s_ * x + out * y for x, y in ((-bar, 0), (-bar * .6, th), (bar * .6, th), (bar, 0))] for p, s_ in path])
    return np.concatenate([G, G[:1]], 0)


one_w = lambda G, c: np.repeat(transfer_weights(np.asarray(c)[None], *B_TR), G.shape[0] * G.shape[1], 0)
c = on_belt(.0, 0, .004)
G = buckle(c, V(1, 0, 0), V(0, 1, 0), norm(V(0, -.05, 1)), .064, .072)
add('buckle', 'leather_brass', G, one_w(G, c), kind='brass')
G = np.array([[on_belt(0, h, .012 - .004 * abs(x) / .03) + V(x, 0, 0) for h in (.0038, -.0038)] for x in np.linspace(-.031, .031, 4)])
add('prong', 'leather_brass', G, one_w(G, c), check=False, kind='brass')
if parts['prong'].nrm[:, 2].mean() < 0:
    parts['prong'].tris, parts['prong'].nrm = parts['prong'].tris[:, ::-1], -parts['prong'].nrm

# bandolier: right shoulder -> left hip
A_, B_ = V(-.125, Y_NECK - .055, 0), V(.205, Y_BELT + .012, 0)
Cs, u = (A_ + B_) / 2, norm(A_ - B_)
side = norm(np.cross(u, V(0, 0, 1)))
n = 34
an = np.linspace(0, 2 * math.pi, n, endpoint=False)
rows = []
for off in (.0215, .0185, -.0185, -.0215):
    rows.append([ST.out(Cs + side * off, u * math.cos(x) + V(0, 0, 1) * math.sin(x), .8) + norm(u * math.cos(x) + V(0, 0, 1) * math.sin(x)) * (.0065 if abs(off) < .02 else .001) for x in an])
G = np.array(rows)
r = np.linalg.norm(G - Cs, axis=2)
rs = np.array([np.convolve(np.r_[x[-2:], x, x[:2]], [.1, .2, .4, .2, .1], 'valid') for x in np.maximum(r, r.mean(0) - .004)])
G = Cs + (G - Cs) * (np.maximum(rs, r) / r)[..., None]
add('bandolier', 'leather_brass', G, on_trunk(G), wrap=True, kind='strap')
STRAP = G
mid_ = (STRAP[1] + STRAP[2]) / 2
ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(mid_, axis=0), axis=1))]
front_i = np.nonzero(mid_[:, 2] > 0)[0]
l0, l1 = ln[front_i[0]], ln[front_i[-1]]
VIAL = []
for i, k in enumerate(np.linspace(.335, .80, 5)):
    at_ = lambda A3, x: np.array([np.interp(x, ln, A3[:, j]) for j in range(3)])
    x = lerp(l0, l1, k)
    c = at_(mid_, x)
    tg = norm(at_(mid_, x + .01) - at_(mid_, x - .01))
    _, nrm_ = ST.near(c)
    nrm_ = norm(nrm_ if nrm_[2] > 0 else -nrm_)
    ax = norm(V(0, 1, 0) * .8 + norm(np.cross(nrm_, tg)) * (.45 if np.cross(nrm_, tg)[1] > 0 else -.45))
    ax = norm(ax - nrm_ * np.dot(ax, nrm_))
    sd = np.cross(ax, nrm_)
    R_ = .0145
    c = c + nrm_ * (R_ + .003) - ax * .010
    prof = [(-.040, .0001), (-.038, .0125), (.012, .0145), (.021, .0083), (.0265, .0094), (.0375, .0088), (.0375, .0001)]
    G = np.array([[c + ax * h + (sd * math.cos(y_) + nrm_ * math.sin(y_)) * r_ for y_ in np.linspace(0, 2 * math.pi, 6, endpoint=False)] for h, r_ in prof[::-1]])
    add(f'vial{i}', 'leather_brass', G, np.repeat(transfer_weights(c[None], *W_TR), G.shape[0] * 6, 0), wrap=True, kind='vial')
    G = np.array([[c + ax * h + (sd * math.cos(y_) + nrm_ * math.sin(y_)) * (R_ + g) for y_ in np.linspace(0, 2 * math.pi, 6, endpoint=False)] for h, g in ((.004, .001), (.003, .0036), (-.015, .0036), (-.016, .001))])
    add(f'loop{i}', 'leather_brass', G, np.repeat(transfer_weights(c[None], *W_TR), G.shape[0] * 6, 0), wrap=True, kind='loop')


def rounded_box(c, right, up, out, w, h, depth, n=12, taper=.9, sag=0.0):
    rows = []
    for k, (z, s) in enumerate([(0, .93), (.35, 1.02), (.75, 1.0), (.97, .86), (1.03, .45), (1.04, .0)]):
        ring = []
        for i in range(n):
            x = 2 * math.pi * i / n + math.pi / 4
            cx, cy = math.cos(x), math.sin(x)
            m = (abs(cx) ** 3.6 + abs(cy) ** 3.6) ** (-1 / 3.6)
            yy = cy * m * h / 2 * s
            ring.append(c + right * cx * m * w / 2 * s * (taper if cy > 0 else 1) + up * yy + out * depth * z * (1 + sag * (yy < 0)))
        rows.append(ring)
    return np.array(rows)


ang = math.radians(-52)
o_ = V(math.sin(ang), 0, math.cos(ang))
rt = norm(np.cross(V(0, 1, 0), o_))
pc = on_belt(ang, -.070, 0)
pc = SV.out(V(0, max(pc[1], Y_VEST + .01), 0), o_) * [1, 0, 1] + V(0, pc[1], 0) + o_ * .003
G = rounded_box(pc, rt, V(0, 1, 0), o_, .112, .122, .056, sag=.22)
add('pouch', 'leather_brass', G, one_w(G, on_belt(ang)), wrap=True, kind='pouch')
rows = []
for h, z in ((.070, .0), (.067, .036), (.056, .062), (.014, .069), (-.018, .068), (-.026, .061)):
    rows.append([pc + rt * x * (.060 if h > -.01 else .046) + V(0, 1, 0) * (h - (.012 * (1 - x * x) if h < 0 else 0)) + o_ * (z - (.010 * abs(x) ** 3 if z > 0 else 0)) for x in np.linspace(-1, 1, 6)])
G = np.array(rows)
p = add('flap', 'leather_brass', G, one_w(G, on_belt(ang)), check=False, kind='flap')
if (p.nrm @ o_).mean() < 0:
    p.tris, p.nrm = p.tris[:, ::-1], -p.nrm


def dome(c, nrm, r, h, seg=8, prof=((1.0, 0), (.94, .55), (.55, 1.0), (.001, .92))):
    s = norm(np.cross(nrm, V(.3, 1, .1)))
    t_ = np.cross(nrm, s)
    return np.array([[c + (s * math.cos(x) + t_ * math.sin(x)) * r * k + nrm * h * z for x in np.linspace(0, 2 * math.pi, seg, endpoint=False)] for k, z in prof])


BTN = [Y_V - .012 - i * .0535 for i in range(8)]
BTN = [y for y in BTN if abs(y - (Y_BELT - .018)) > .038 and y > hem_y(np.array(.0)) + .012]
i = 0
for y in BTN:
    c = SV.out(V(X0 - .004, y, 0), V(0, 0, 1))
    nn = norm(SV.near(c)[1] * [1, .6, 1])
    nn = nn if nn[2] > 0 else -nn
    G = dome(c, nn, .0115, .0062, 7)
    add(f'button{i}', 'leather_brass', G, np.repeat(transfer_weights(c[None], *W_TR), 28, 0), wrap=True, kind='button')
    i += 1
G = dome(pc + V(0, 1, 0) * -.010 + o_ * .066, o_, .0095, .007, 7)
add(f'button{i}', 'leather_brass', G, one_w(G, on_belt(ang)), wrap=True, kind='button')
for s, sg in SIDES:
    c0 = lerp(J['shin' + s], J['foot' + s], (KNEE - Y_CUFF) / (KNEE - J['foot' + s][1]))
    dd = norm(V(sg, 0, .55))
    c = Surface(parts['band' + s].pos, parts['band' + s].tris).out(c0, dd, .2)
    i += 1
    G = dome(c, dd, .0095, .006, 7)
    add(f'button{i}', 'leather_brass', G, transfer_weights(G.reshape(-1, 3), body.v, body.f[bf], w_body), wrap=True, kind='button')

# clasps of the cloak: two brass discs under the ends of the scarf, joined by a short twisted cord
CG = ck_b.reshape(NR, NC, 3)
CL = []
for k, sg in ((NC - 1, 1), (0, -1)):
    r2 = 4 if ULTRA else 2
    st_ = 2 if ULTRA else 1
    c = CG[r2, k] + (CG[r2, k] - CG[r2, k - sg * st_]) * -.35
    nn = norm(np.cross(CG[r2 + 1, k] - CG[r2, k], CG[r2, k - sg] - CG[r2, k]))   # on the cloth of the cloak
    nn = nn if nn[1] > 0 else -nn
    G = dome(c + nn * .007, nn, .021, .009, 10, ((1.0, -.6), (1.0, .25), (.78, .55), (.45, .45), (.001, .95)))
    i += 1
    add('clasp' + 'RL'[sg > 0], 'leather_brass', G, np.repeat(ck_w[r2 * NC + k][None], G.shape[0] * G.shape[1], 0), wrap=True, kind='clasp')
    CL.append(c)

# thistle at the left breast: stem, scaly head, purple tuft, two leaves
tc_ = ST.out(V(.108, Y_NECK - .205, 0), norm(V(.35, 0, 1)))
tn_ = ST.near(tc_)[1]
tn_ = norm(tn_ if tn_[2] > 0 else -tn_)
tu = norm(V(.20, 1, 0) - tn_ * np.dot(V(.20, 1, 0), tn_) + tn_ * .32)
ts = norm(np.cross(tu, tn_))
tf_ = np.cross(ts, tu)
c = tc_ + tn_ * .016
tw = lambda n_: np.repeat(transfer_weights(tc_[None], *W_TR), n_, 0)
ring = lambda h, r_, n_: [c + tu * h + (ts * math.cos(x) + tf_ * math.sin(x)) * r_ for x in np.linspace(0, 2 * math.pi, n_, endpoint=False)]
G = np.array([ring(h, r_, 8) for h, r_ in ((.015, .013), (.008, .0185), (-.004, .0195), (-.014, .014), (-.019, .004))])
add('thistle_c', 'cloth_milo', G, tw(40), wrap=True, kind='calyx')
for k, (r0_, r1_, h1_) in enumerate(((.011, .031, .044), (.007, .018, .050))):
    G = np.array([ring(h, r_, 9) for h, r_ in ((h1_, r1_), (lerp(.012, h1_, .5), lerp(r0_, r1_, .62)), (.010, r0_))])
    p = add(f'thistle_f{k}', 'cloth_milo', G, tw(27), wrap=True, check=False, kind='floret')
    out_ = (p.pos - c) - np.outer((p.pos - c) @ tu, tu)
    if np.einsum('ij,ij->', p.nrm, out_) < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    p.nrm = norm(p.nrm + tu * .8)
for k, (sx, dy_, L_) in enumerate(((1, -.020, .062), (-1, -.030, .052))):
    ax_ = norm(ts * sx * .9 - tu * .45)
    sd = norm(np.cross(ax_, tn_))
    G = np.array([[c + tu * dy_ + ax_ * L_ * t_ - tn_ * (.013 - .012 * math.sin(t_ * 3)) + sd * x_ * .016 + tn_ * abs(x_) * .004 for x_ in (-1, 0, 1)] for t_ in np.linspace(0, 1, 4)])
    p = add(f'thistle_l{k}', 'cloth_milo', G, tw(12), check=False, kind='leaf')
    if (p.nrm @ tn_).mean() < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
q = np.array([c - tu * .016, c - tu * .045 - tn_ * .006 + ts * .003, c - tu * .078 - tn_ * .012 + ts * .009])
G = cord(q, np.repeat(tn_[None], 3, 0), .0032, 4)
add('thistle_s', 'cloth_milo', G, tw(12), kind='stem')

# ---- lantern: onion lamp of the lamp wardens, built hanging straight down from the fist -----------------------------------------------
def finger_line(s, fi, seg):
    name = f'finger{fi}-{seg}.{s}'
    h, t = body.bone(name)
    M = body.finger_mats[name]
    return (M @ np.r_[h, 1])[:3], (M @ np.r_[t, 1])[:3]


tun = np.array([(finger_line('L', i, 1)[0] + finger_line('L', i, 1)[1] + finger_line('L', i, 2)[1] + finger_line('L', i, 3)[1]) / 4 for i in (2, 3, 4, 5)])
grip = rig.to_rest('handL', tun.mean(0))
gax = norm(rig.R['handL'] @ (tun[0] - tun[3]))
log('grip below the wrist', (grip - P['handL']).round(3), 'axis', gax.round(2))
turn_ = math.atan2(gax[0], gax[2]) - math.pi / 2                 # rest of the turn, so that the handle lies exactly along X
rig.R['handL'] = rot_axis(V(0, 1, 0), -math.atan2(gax[0] * np.sign(gax[0]), gax[2] * np.sign(gax[0])) + math.pi / 2) @ rig.R['handL']
rig._place()
grip = rig.to_rest('handL', tun.mean(0))
gax = norm(rig.R['handL'] @ (tun[0] - tun[3]))
log('  after', gax.round(2))
rig.J['lanternPivot'] = rig.to_bind('handL', grip)
rig.J['w_lantern'] = rig.J['lanternPivot'].copy()
rig._place()
WL = P['w_lantern']
tilt_ = math.atan2(gax[1], abs(gax[0])) * np.sign(gax[0])
LT = lambda G: rig.to_bind('w_lantern', np.asarray(G, float) + WL)


def lathe(name, prof, seg, kind, w='w_lantern', material='leather_brass', flute=0.0, nfl=0):
    a_ = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    G = np.array([[(r_ * math.sin(x), y_, r_ * math.cos(x)) for x in a_] for r_, y_ in prof])
    return add(name, material, LT(G), w, wrap=True, kind=kind)


GX = .056
G = np.array([[(x, r_ * math.cos(y_), r_ * math.sin(y_)) for y_ in np.linspace(0, 2 * math.pi, 7, endpoint=False)] for x, r_ in ((-GX - .008, .001), (-GX - .008, .010), (-GX, .0125), (0, .0140), (GX, .0125), (GX + .008, .010), (GX + .008, .001))])
G = np.einsum('ij,rcj->rci', rot_axis(V(0, 0, 1), tilt_), G)
add('grip', 'leather_brass', LT(G), 'w_lantern', wrap=True, kind='grip')
for sg in (1, -1):
    pts = catmull([(sg * (GX + .002), sg * GX * math.tan(tilt_), 0), (sg * (GX + .020), sg * GX * math.tan(tilt_) - .006, 0), (sg * .083, -.050, 0), (sg * .080, -.095, 0), (sg * .066, -.140, 0)], 9)
    G = cord(pts, np.repeat(V(0, 0, 1)[None], 9, 0), .0052, 5)
    add('bail' + 'RL'[sg > 0], 'leather_brass', LT(G), 'w_lantern', kind='brass')
    G = dome(V(sg * .074, -.140, 0), V(sg, 0, 0), .011, .007, 7, ((1, -1.6), (1, .3), (.6, 1), (.001, 1)))
    add('lug' + 'RL'[sg > 0], 'leather_brass', LT(G), 'w_lantern', wrap=True, kind='brass')
G = lathe('cap', [(.0001, -.066), (.0085, -.068), (.0125, -.076), (.0085, -.086), (.0200, -.100), (.0330, -.112), (.0520, -.121), (.0700, -.132), (.0790, -.146), (.0800, -.156), (.0740, -.160)], 14, 'lcap')
lathe('burner', [(.0001, -.279), (.012, -.278), (.015, -.284), (.022, -.292), (.024, -.305)], 7, 'brass')
lathe('wick', [(.0001, -.248), (.0042, -.249), (.0048, -.262), (.0050, -.284)], 5, 'wick')      # charred wick between the coal and the flame
lathe('foot', [(.046, -.294), (.060, -.299), (.0635, -.309), (.056, -.318), (.033, -.329), (.046, -.340), (.047, -.347), (.0001, -.3475)], 12, 'lfoot')
GLASS = [(.0615, -.157), (.0800, -.180), (.0900, -.208), (.0890, -.238), (.0760, -.268), (.0500, -.296)]
for k in range(5):                               # sepals that hold the bulb, tips curled outwards
    x0 = 2 * math.pi * k / 5 + .32
    e_o, e_s = V(math.sin(x0), 0, math.cos(x0)), V(math.cos(x0), 0, -math.sin(x0))
    path = catmull([(.050, -.302), (.074, -.279), (.0925, -.246), (.0950, -.212), (.0885, -.186), (.0960, -.170)], 7)
    wd = [.022, .021, .015, .0095, .0065, .0050, .0015]
    tgv = norm(np.gradient(path, axis=0))
    rows = []
    for (r_, y_), (tx, ty), w_ in zip(path, tgv, wd):
        c = e_o * r_ + V(0, y_, 0)
        no = e_o * ty - V(0, 1, 0) * tx
        no = no if np.dot(no, e_o) > 0 else -no
        rows.append([c - e_s * w_ - e_o * .004 * (w_ / .02), c + no * .0055, c + e_s * w_ - e_o * .004 * (w_ / .02), c - no * .0012])
    add(f'sepal{k}', 'leather_brass', LT(np.array(rows)), 'w_lantern', wrap=True, kind='sepal')
FLAME = -.226

# ---- sockets ------------------------------------------------------------------------------------------------------------------------------
src = {b['name']: np.array(b['pos']) for b in rig.src['bones']}
rig.socket('lantern', 'w_lantern', WL + V(0, FLAME, 0))
rig.socket('weaponTip', 'w_lantern', WL + V(0, FLAME, 0))
rig.socket('handL', 'handL', grip, rig.rig_socket_rot('handL'))
rig.socket('handR', 'handR', P['handR'] + (grip - P['handL']) * [-1, 1, 1], rig.rig_socket_rot('handR'))
rig.socket('chest', 'chest', ST.out(J['chest'] + V(0, .03, 0), V(0, 0, 1)) + P['chest'] - J['chest'] + V(0, 0, .01))
rig.socket('back', 'chest', ST.out(J['chest'] + V(0, .03, 0), V(0, 0, -1)) + P['chest'] - J['chest'] - V(0, 0, .05), rig.rig_socket_rot('back'))
top_y = body.v[B.verts_of('body'), 1].max()
rig.socket('head', 'head', V(0, top_y + P['head'][1] - J['head'][1] + .05, J['head'][2] - .02))

if 'geo2' in sys.argv:
    COL = dict(binding=(.42, .24, .10), roll=(.82, .78, .68), band=(.18, .30, .34), scarf=(.35, .56, .52), scarf_end=(.35, .56, .52), belt=(.3, .18, .1), brass=(.8, .6, .25), strap=(.3, .18, .1), vial=(.7, .4, .08), loop=(.25, .15, .08), pouch=(.35, .2, .1),
               flap=(.4, .24, .12), button=(.45, .27, .14), clasp=(.8, .6, .25), calyx=(.25, .4, .2), floret=(.55, .2, .6), leaf=(.25, .42, .2), stem=(.25, .4, .2), grip=(.3, .18, .1), lcap=(.8, .6, .25), lfoot=(.8, .6, .25), sepal=(.8, .6, .25), wick=(.1, .1, .1), puttee=(.6, .5, .4))
    rs = lambda v, w, pose=None: rig.skin(v, w, pose)
    pose = {'foreArmL': euler_yxz(-1.35), 'upperArmL': euler_yxz(-.3)} if 'arm' in sys.argv else None
    neck_cut = body.f[bf]
    its = [dict(v=rs(body.v, w_body, pose), f=body.f[bf], color=(.72, .55, .46), rough=.55), dict(v=rs(ve_v, ve_w, pose), f=ve_f, color=(.72, .52, .18)),
           dict(v=rs(sh_v, sh_w, pose), f=sh_f, color=(.8, .76, .66)), dict(v=rs(tr_v, tr_w, pose), f=tr_f, color=(.2, .34, .38)), dict(v=rs(ck_b, ck_w, pose), f=ck_f, color=(.40, .22, .36))]
    its += [dict(v=rs(p.pos, np.pad(p.w, ((0, 0), (0, NB - p.w.shape[1]))), pose), f=p.tris, color=COL.get(p.kind, (.5, .5, .5)), rough=.5) for p in parts.values()]
    y0 = P['neck'][1]
    CU = [([0, 1.3, 2.6], [0, 1.10, 0], 25), ([1.5, 1.4, 2.0], [0, 1.10, 0], 25), ([-1.6, 1.3, 1.9], [0, 1.10, 0], 25), ([.9, .95, 1.1], [WL[0], .82, .05] if pose is None else [.25, 1.0, .3], 25)]
    im = Image.new('RGB', (2400, 800))
    for i, vw in enumerate(CU):
        render(its, TMP + f'b{i}.png', vw, (600, 800), 6)
        im.paste(Image.open(TMP + f'b{i}.png').convert('RGB'), (i * 600, 0))
    im.save(TMP + 'body.jpg')
    for m in ('cloth_milo', 'leather_brass'):
        print(m, sum(len(p.tris) for p in parts.values() if p.material == m), {p.name: len(p.tris) for p in parts.values() if p.material == m})
    print('vest', len(ve_f) * 2, 'shirt', len(sh_f) * 2, 'trousers', len(tr_f) * 2, 'cloak', len(ck_f) * 2)
    sys.exit()

# ---- skin: head, mouth, eyes, forearms with hands, shins with feet (right limbs share the texture of the left ones) ------------------
EYE = (body.joint('l-eye') + body.joint('r-eye')) / 2
EY = EYE[1]
HS = abs(body.joint('l-eye')[0]) / .0325         # size of this head against a normal one; face measures below are given for a normal head
_top = body.v[B.verts_of('body')]
HC = V(0, EY + .035 * HS, _top[_top[:, 1] > EY][:, 2].mean())      # centre of the skull


def uv_islands(fuv, n):
    par = np.arange(n)

    def find(x):
        while par[x] != x:
            par[x] = par[par[x]]
            x = par[x]
        return x
    for q in fuv:
        r0_ = find(q[0])
        for z in q[1:]:
            par[find(z)] = r0_
    return np.array([find(q[0]) for q in fuv])


_isl = uv_islands(B.fuv[bf], len(B.uv))           # islands of the MakeHuman layout, told apart by their number of faces
_n = np.array([(_isl == i).sum() for i in _isl])
is_face, is_mouth, is_hand, is_foot, is_trunk = (_n == k for k in (3116, 398, 1598, 1072, 3938))
head_f, mouth_f = bf[is_face], bf[is_mouth]
hv_all = vertex_normals(body.v, body.f[bf])
EX = EXU
MORPH = {'blink': {EX + 'eye-left-closure': 1, EX + 'eye-right-closure': 1}, 'browUp': {EX + 'eyebrows-left-up': .9, EX + 'eyebrows-right-up': 1},
         'browDown': {EX + 'eyebrows-left-down': 1, EX + 'eyebrows-right-down': .9}, 'smile': {EX + 'mouth-corner-puller': .9, EX + 'mouth-elevation': .25},
         'mouthOpen': {EX + 'mouth-open': .62, EX + 'mouth-part-later': .15}, 'mouthWide': {EX + 'mouth-retraction': .75, EX + 'mouth-part-later': .55, EX + 'mouth-open': .10},
         'mouthRound': {EX + 'mouth-pursing': .75, EX + 'mouth-protusion': .45, EX + 'mouth-open': .34},
         'fear': {EX + 'eyebrows-left-inner-up': 1.0, EX + 'eyebrows-right-inner-up': 1.1, EX + 'eye-left-opened-up': .75, EX + 'eye-right-opened-up': .8, EX + 'mouth-depression-retraction': .55, EX + 'mouth-open': .14, EX + 'neck-platysma': .5}}
DELTA = {k: body.morph_delta(t) for k, t in MORPH.items()}
DELTA['blink'] = DELTA['blink'] * .86                # the lids already hang a little
DELTA['blink'] += V(0, 0, .0016 * HS) * smoothstep(.001, .006, np.linalg.norm(DELTA['blink'], axis=1))[:, None]     # closed lids clear the cornea


def warp_table(focus, share, lo, hi, soft=.03):
    """Monotone 0..1 map of [lo, hi] that spends `share` of the length on the focus interval."""
    x = np.linspace(lo, hi, 600)
    a_, b_ = focus
    d_in, d_out = share / (b_ - a_), (1 - share) / max(hi - lo - (b_ - a_), 1e-6)
    k = smoothstep(a_ - soft, a_ + soft, x) * (1 - smoothstep(b_ - soft, b_ + soft, x))
    c = np.cumsum(lerp(d_out, d_in, k))
    c = (c - c[0]) / (c[-1] - c[0])
    return lambda q: np.interp(q, x, c)


uv_h = B.uv[B.fuv[head_f]].reshape(-1, 2)
hl, hh = uv_h.min(0), uv_h.max(0)
WX, WY = warp_table((.405, .63), .58, hl[1], hh[1]), warp_table((.735, .975), .72, hl[0], hh[0])
CELLS = {'head': (.004, .004, .992, .738), 'hand': (.004, .752, .245, .244), 'foot': (.256, .752, .213, .204), 'shin': (.476, .752, .090, .244), 'neck': (.572, .752, .104, .244), 'fore': (.682, .752, .112, .130),
         'mouth': (.682, .890, .112, .106), 'eye': (.802, .752, .194, .194)}
MIRROR = {'hand': 1.124, 'foot': .38944, 'shin': .76106, 'fore': .76106}
LIMB = {}
for s, sg in SIDES:
    m = np.sign(bc[:, 0]) == sg
    t = arm_param(bc, s)[0]
    LIMB['hand' + s] = bf[is_hand & m]
    LIMB['fore' + s] = bf[is_trunk & m & (np.abs(bc[:, 0]) > .35) & (t > 1.22)]
    LIMB['foot' + s] = bf[is_foot & m]
    LIMB['shin' + s] = bf[is_trunk & m & (bc[:, 1] < WRAP + .045)]
BOX = {k: (B.uv[B.fuv[LIMB[k + 'L']]].reshape(-1, 2).min(0), B.uv[B.fuv[LIMB[k + 'L']]].reshape(-1, 2).max(0)) for k in MIRROR}
BOX['mouth'] = (B.uv[B.fuv[mouth_f]].reshape(-1, 2).min(0), B.uv[B.fuv[mouth_f]].reshape(-1, 2).max(0))


NECK_F = bf[is_trunk & (np.abs(bc[:, 0]) < .115) & (bc[:, 1] > Y_NECK - .035)]
BOX['neck'] = (B.uv[B.fuv[NECK_F]].reshape(-1, 2).min(0), B.uv[B.fuv[NECK_F]].reshape(-1, 2).max(0))


def skin_uv(uv, zone, right=False):
    if zone == 'head':
        q = np.stack([WX(uv[:, 1]), WY(uv[:, 0])], 1)
    else:
        if right:
            uv = np.stack([MIRROR[zone] - uv[:, 0], uv[:, 1]], 1)
        q = np.clip((uv - BOX[zone][0]) / (BOX[zone][1] - BOX[zone][0]), 0, 1)
    x, y, w, h = CELLS[zone]
    return q * [w, h] + [x, y]


log('eye', EY.round(3), 'head scale', HS.round(3), 'faces', len(head_f), len(mouth_f), {k: len(v) for k, v in LIMB.items()})
HAIRLINE = (np.radians([0, 14, 28, 42, 56, 68, 78, 88, 100, 112, 128, 150, 180]), np.array([.074, .078, .094, .092, .066, .034, .004, .014, .022, -.030, -.060, -.066, -.068]))


def hair_height(p):
    """Height above the hairline (normal head size, negative = bare skin)."""
    az = np.arctan2(np.abs(p[..., 0]), p[..., 2] - HC[2])
    return (p[..., 1] - EY) / HS - np.interp(az, *HAIRLINE)


def decimate_open(p, ratio, protect=None, keep=1.0):
    """decimate_part with the mouth held open: closed lips touch, and a point of the lower lip would take over the morphs of the upper one."""
    if 'mouthOpen' not in (p.morphs or {}):
        return decimate_part(p, ratio, protect, keep)
    rest = p.pos.copy()
    p.pos = rest + p.morphs['mouthOpen']
    p.morphs = {**p.morphs, '_rest': rest - p.pos}
    q = decimate_part(p, ratio, protect, keep)
    q.pos = q.pos + q.morphs.pop('_rest')
    return q


skin_parts, skin_src = [], []
ZONES = [('head', head_f, 'head', False), ('mouth', mouth_f, 'mouth', False), ('neck', NECK_F, 'neck', False)] + [(k, f, k[:-1], k[-1] == 'R') for k, f in LIMB.items()]
RATIO = {'hand': .32, 'fore': .8, 'foot': .43, 'shin': .6, 'mouth': .5, 'neck': .9} if ULTRA else {'hand': .195, 'fore': .40, 'foot': .26, 'shin': .30, 'mouth': .24, 'neck': .4}
HEAD_TRIS = 3600 if ULTRA else 2870
for name, fs, zone, right in ZONES:
    rim_ = boundary(body.f[fs], len(body.v))
    p = Part.from_faces(name, 'skin', body.v, body.f[fs], B.fuv[fs], B.uv, w_body, normals=hv_all, morphs=DELTA if zone in ('head', 'mouth') else None)
    mh_uv, p.uv = p.uv.copy(), skin_uv(p.uv, zone, right)
    if not right:
        skin_src.append((zone, p.uv, p.tris, np.c_[p.pos, p.nrm, mh_uv]))        # full mesh, for painting
    fx, fy, fz = p.pos[:, 0] / HS, (p.pos[:, 1] - EY) / HS, (p.pos[:, 2] - HC[2]) / HS
    if zone in ('shin', 'foot'):                 # the skin steps back under the linen strips
        p.pos = p.pos - p.nrm * (.004 * smoothstep(WRAP + .010, WRAP + .030, p.pos[:, 1]))[:, None]
    if zone == 'head':
        front = smoothstep(-.01, .03, fz) * smoothstep(-.135, -.10, fy) * (1 - smoothstep(.05, .075, fy))
        front = np.maximum(front, .7 * (np.abs(fx) > .070) * (np.abs(fy) < .06))
        front = np.maximum(front, np.clip(1 - smoothstep(-.105, -.09, fy), 0, 1) * (fz > 0) * .6)
        front = np.maximum(front, rim_[p.src])
        p = decimate_open(p, 1 - (.62 if ULTRA else .90) * (1 - front[p.tris].mean()), front, 1.0)
        if len(p.tris) > HEAD_TRIS:
            p = decimate_open(p, HEAD_TRIS / len(p.tris), rim_[p.src].astype(float))
    elif zone == 'foot':                         # toes and the inner edge stay dense, the sole does not
        k = np.maximum(smoothstep(.10, .16, p.pos[:, 2]) * (p.pos[:, 1] > .012) * .7, .55 * (1 - smoothstep(-.005, .03, p.pos[:, 2])) * (p.pos[:, 1] > .008))
        p = decimate_open(p, RATIO[zone], np.maximum(k, rim_[p.src]))
    elif RATIO[zone] < 1:
        tips_ = rim_[p.src].astype(float)
        if zone == 'hand':                       # finger tips and knuckles
            tips_ = np.maximum(tips_, .55 * smoothstep(2.35, 2.75, arm_param(p.pos, name[-1])[0]))
        lips_ = np.maximum(smoothstep(-.022 * HS, -.012 * HS, p.pos[:, 2] - p.pos[:, 2].max()), rim_[p.src]) if name == 'mouth' else tips_
        p = decimate_open(p, RATIO[zone], lips_)
    p.zone = name
    skin_parts.append(p)
TCELL, GCELL = (.806, .952, .090, .044), (.902, .952, .090, .044)
mrim_ = np.intersect1d(body.f[mouth_f], body.f[head_f])               # line of the lips
MC, mw_ = body.v[mrim_].mean(0), np.abs(body.v[mrim_][:, 0]).max()
low_ = body.v[np.unique(body.f[B.faces_of('helper-lower-teeth')])]
JAWD = {k: d[np.unique(body.f[B.faces_of('helper-lower-teeth')])].mean(0) for k, d in DELTA.items()}
for nm, sg_ in (('teethU', 1), ('teethL', -1)):  # two bows of teeth, well behind the closed lips
    u_ = np.linspace(-1, 1, 15 if ULTRA else 9)
    bow = [(u * mw_ * .92, -.017 * HS - .024 * HS * abs(u) ** 2.4 - (.002 * HS if sg_ < 0 else 0)) for u in u_]
    G = np.array([[V(x_, MC[1] - (.0025 * HS if sg_ > 0 else 0) + sg_ * h_ * HS + .0012 * HS * sg_ * abs(u) ** 2, MC[2] + .005 * HS + z_ - b_ * HS) for u, (x_, z_) in zip(u_, bow)] for h_, b_ in ((.0105, .003), (.0055, .0002), (-.0003, .0010))])
    vv_, uu_ = np.meshgrid([.02, .5, .98], (u_ + 1) / 2, indexing='ij')
    p = grid_part(nm, 'skin', G, w=rig.one(G.shape[0] * G.shape[1], 'head'), uv=np.stack([uu_ * TCELL[2] + TCELL[0], vv_ * TCELL[3] + TCELL[1]], -1))
    if p.nrm[:, 2].mean() < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    p.morphs = {k: np.tile(d * .92, (len(p.pos), 1)) for k, d in JAWD.items()} if sg_ < 0 else {}
    p.zone = nm
    skin_parts.append(p)
n_ = (6, 9) if ULTRA else (4, 6)
th_, al_ = np.meshgrid(np.linspace(.06, math.pi - .06, n_[0]), np.linspace(0, 2 * math.pi, n_[1], endpoint=False), indexing='ij')      # tongue: a flat ellipsoid on the floor of the mouth
G = np.stack([np.sin(th_) * np.cos(al_) * .0155, np.sin(th_) * np.sin(al_) * .0050 - .0095, -.040 - .018 * np.cos(th_)], -1) * HS + MC
uu_, vv_ = np.meshgrid(np.linspace(0, 1, n_[1] + 1), np.linspace(0, 1, n_[0]))
p = grid_part('tongue', 'skin', G, wrap=True, w=rig.one(G.shape[0] * G.shape[1], 'head'), uv=np.stack([uu_ * GCELL[2] + GCELL[0], vv_ * GCELL[3] + GCELL[1]], -1))
if np.einsum('ij,ij->', p.nrm, p.pos - p.pos.mean(0)) < 0:
    p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
p.morphs = {k: np.tile(d * .75, (len(p.pos), 1)) for k, d in JAWD.items()}
p.zone = 'tongue'
skin_parts.append(p)
EYES = {}
for s in 'LR':
    G, c, r, th = eyeball(body, s.lower(), 9 if ULTRA else 8, 18 if ULTRA else 14)
    G = (G - c) @ rot_axis(V(1, 0, 0), math.radians(6)).T + c     # resting gaze slightly down: he is smaller than everyone he looks at, the head tips back
    u_ = eye_uv(th, G.shape[1])
    p = grid_part('eye' + s, 'skin', G, wrap=True, w=rig.one(G.shape[0] * G.shape[1], 'eye' + s), uv=u_)
    if np.dot(p.nrm.mean(0), V(0, 0, 1)) < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    p.nrm = norm(p.pos - c)
    x, y, w, h = CELLS['eye']
    p.uv = p.uv * [w, h] + [x, y]
    rig.J['eye' + s] = c
    EYES[s] = (c, r)
    skin_parts.append(p)
rig._place()

# ---- hair: loose chestnut curls ------------------------------------------------------------------------------------------------------
_hc = body.v[body.f[head_f]].mean(1)
smooth_head = compact(smooth_mesh(body.v, body.f[bf], 3, .5), body.f[head_f[(_hc[:, 1] > EY - .155 * HS) & ((np.abs(_hc[:, 0]) < .078 * HS) | (_hc[:, 1] > EY + .012 * HS))]])                 # the whole skull, without the ears
SCALP = Surface(smooth_head[0], smooth_head[1])
scalp_f = head_f[hair_height(_hc) > -.004]
hf_c = body.v[body.f[scalp_f]].mean(1)
hf_n = np.einsum('ij,ij->i', norm(np.cross(body.v[body.f[scalp_f, 1]] - body.v[body.f[scalp_f, 0]], body.v[body.f[scalp_f, 2]] - body.v[body.f[scalp_f, 0]])), norm(hf_c - HC))
near_ear = (np.abs(hf_c[:, 1] - EY + .005) < .032 * HS) & (np.abs(hf_c[:, 2] - HC[2]) < .026 * HS) & (np.abs(hf_c[:, 0]) > .066 * HS)
scalp_f = scalp_f[(hf_n > .35) & ~(near_ear & (hf_n < .8))]
scv, scf, _ = compact(body.v, body.f[scalp_f])
r_ = np.random.default_rng(21)
tri = tri_faces(scf)
ar = np.linalg.norm(np.cross(scv[tri[:, 1]] - scv[tri[:, 0]], scv[tri[:, 2]] - scv[tri[:, 0]]), axis=1)
cand = tri[r_.choice(len(tri), 9000, p=ar / ar.sum())]
cand = np.einsum('ij,ijk->ik', r_.dirichlet((1, 1, 1), 9000), scv[cand])
cand = cand[hair_height(cand) > .003]


def poisson(points, radius, limit):
    out = []
    for i, p_ in enumerate(points):
        if all(np.dot(p_ - points[j], p_ - points[j]) > radius ** 2 for j in out):
            out.append(i)
            if len(out) >= limit:
                break
    return out


ev_ = body.v[np.unique(body.f[head_f])]
ev_ = ev_[(ev_[:, 0] > ev_[:, 0].max() - .012 * HS) & (np.abs(ev_[:, 1] - EY) < .06 * HS)]
EAR = (ev_.min(0) + ev_.max(0)) / 2
CROWN = HC + V(.012, .10, -.035) * HS


def comb(p, n, t):
    """Away from the crown in all directions, forward over the brow, down at the sides."""
    q = (p - CROWN) / HS
    d = V(q[0] * 1.6, -.25 - 1.5 * max(0, .06 - q[1]), q[2] * 1.4 + .015)
    sw = V(-q[2], 0, q[0]) * .8
    e_ = (p - EAR) / HS                              # above and before the ear it is combed back around it
    near_ = math.exp(-(e_[2] / .034) ** 2 - ((e_[1] - .035) / .032) ** 2) if abs(p[0]) > .04 * HS else 0
    return lerp(d + sw, V(0, .1 if e_[1] < .045 else -.25, -1.0) * .3, min(1, 1.3 * near_))


def thin(q):
    """1 = full hair, falling to .25 on the thinning crown and at the receding temples."""
    d = np.linalg.norm((q - CROWN) / HS * [1, .5, 1], axis=-1)
    f = 1 - .30 * np.exp(-(d / .024) ** 2)
    return f


# Loose curls as overlapping layers of strand cards, inside first. Every card shows some two hundred fine hairs in curling strands (charlib.hair_strands);
# the skin below is painted in the same colour, so that a gap reads as depth.
SG = 1 if ULTRA else 0                           # one more bend per card
few = lambda a_, b_: a_ if ULTRA else b_         # value of the rich figure, value of the basic one
LH, LB = .335, .215                              # length of the lanes of the hair and of the beard in the atlas
LASH, BROW = (.0, .70, .30, .30), (.32, .72, .14, .15)
_h = lambda i, **k: dict(dict(cell=(.125 * i, 0, .125, LH), width=(.45, .75), length=(.62, 1.0), root=.10, frizz=.022, depth=.32), **k)
_b = lambda i, **k: dict(dict(cell=(.125 * i, LH + .005, .125, LB), width=(.60, 1.0), length=(.50, 1.0), root=.12, frizz=.035, depth=.32), **k)
LANES = {'dense0': _h(0, clumps=6, hairs=44, stray=22, tight=.35, spread=1.0, wave=.05, drift=.5), 'dense1': _h(1, clumps=5, hairs=50, stray=22, tight=.42, spread=1.0, wave=.07, drift=.6, curl=.010),
         'lock0': _h(2, clumps=4, hairs=50, stray=16, tight=.56, spread=.86, curl=.026, turns=1.1, wave=.06, drift=.6), 'lock1': _h(3, clumps=3, hairs=56, stray=16, tight=.60, spread=.80, curl=.036, turns=1.3, wave=.07, drift=.6),
         'lock2': _h(4, clumps=4, hairs=46, stray=18, tight=.52, spread=.86, curl=.030, turns=1.6, wave=.08, drift=.7), 'lock3': _h(5, clumps=2, hairs=64, stray=14, tight=.62, spread=.70, curl=.050, turns=1.4, wave=.06, drift=.5),
         'thin0': _h(6, clumps=3, hairs=9, stray=14, tight=.4, spread=1.0, curl=.04, turns=1.5, wave=.12, drift=.9, frizz=.05), 'thin1': _h(7, clumps=1, hairs=6, stray=13, tight=.3, spread=1.0, curl=.05, turns=1.4, wave=.16, drift=1.0, frizz=.06),
         'bd0': _b(0, clumps=7, hairs=26, stray=22, tight=.35, spread=1.1, curl=.012, wave=.06, drift=.5), 'bd1': _b(1, clumps=6, hairs=30, stray=22, tight=.42, spread=1.1, curl=.018, turns=1.0, wave=.07, drift=.6),
         'bk0': _b(2, clumps=4, hairs=32, stray=16, tight=.58, spread=.95, curl=.034, turns=1.2, wave=.07, drift=.6), 'bk1': _b(3, clumps=3, hairs=38, stray=16, tight=.60, spread=.85, curl=.045, turns=1.4, wave=.08, drift=.6),
         'bk2': _b(4, clumps=5, hairs=26, stray=18, tight=.50, spread=1.0, curl=.028, turns=1.5, wave=.09, drift=.8), 'bthin': _b(5, clumps=2, hairs=6, stray=13, tight=.4, spread=1.0, curl=.05, turns=1.3, wave=.12, drift=1.0),
         'baby0': _b(6, clumps=0, hairs=0, stray=30, length=(.35, 1.0), wave=.10, drift=.5, root=.30), 'baby1': _b(7, clumps=0, hairs=0, stray=17, length=(.35, 1.0), wave=.16, drift=.8, root=.35),
         'brow': dict(cell=BROW, clumps=4, hairs=5, stray=9, length=(.6, 1.0), tight=.3, spread=.9, wave=.08, drift=.5, width=(.6, 1.0), frizz=.015, root=.3, depth=.2)}
ear_zone = lambda P_, ry, rz: (np.abs(P_[..., 0]) > .055 * HS) & ((((P_[..., 1] - EAR[1] + .004) / ry) ** 2 + ((P_[..., 2] - EAR[2]) / rz) ** 2) < HS * HS)
old_at = lambda q: smoothstep(.045, .062, np.abs(q[..., 0]) / HS) * (1 - smoothstep(.030, .060, (q[..., 1] - EY) / HS)) * smoothstep(-.06, .0, (q[..., 2] - HC[2]) / HS)      # grey at the temples
side_ = lambda q: np.maximum(smoothstep(.060, .015, (q[..., 1] - EY) / HS), .55 * smoothstep(.030, .058, (q[..., 2] - HC[2]) / HS))                      # clipped short at the sides and the nape
some = lambda q, k: q[r_.random(len(q)) < k(q)]
in_face = lambda P_: ((np.abs(P_[..., 0]) < .062 * HS) & (P_[..., 1] < EY + .044 * HS) & (P_[..., 2] > HC[2] + .03 * HS)).any()
on_brow = lambda P_: ((np.abs(P_[..., 0]) < .066 * HS) & (P_[..., 1] < EY + .052 * HS) & (P_[..., 2] > HC[2] + .036 * HS)).any()      # no broad sheet lies over the edge of the forehead


def flat_(q):
    """Nothing stands on end at the crown."""
    a_, n_ = SCALP.near(q['p'][-1])
    return np.dot(q['p'][-1] - a_, n_) < .020 * HS and np.dot(norm(q['p'][-1] - q['p'][0]), SCALP.near(q['p'][0])[1]) < .62


def round_off(locks, centre, lean, share=.75):
    """Light as from a full head of hair, not from single leaves."""
    for q in locks:
        o_ = norm(norm(q['p'] - centre) + lean * norm(q['n']))
        q['n'] = norm(share * o_ + (1 - share) * norm(q['n']))
    return locks


def curl(q, size, turns):
    """Bend a lock into a loose corkscrew that opens towards the tip."""
    t, ph, k = np.linspace(0, 1, len(q['p'])), r_.uniform(0, 6.283), r_.uniform(.8, 1.25) * turns
    a_ = size * r_.uniform(.7, 1.3) * smoothstep(.08, .55, t)
    q['p'] = q['p'] + norm(q['s']) * (a_ * (np.sin(2 * math.pi * k * t + ph) - math.sin(ph) * .5))[:, None] + q['n'] * (a_ * .8 * (np.cos(2 * math.pi * k * t + ph) + .75))[:, None]
    return q


def layer(roots, length, lift, width, lanes, depth, segs, grey=.22, flow=comb, side=.38, dense=.12, bend=0.0, turns=1.1, **kw):
    n_ = len(roots)
    sd_ = side_(roots)
    c = grow_locks(SCALP, roots, flow, r_.uniform(*length, n_) * HS * (1 - side * sd_), r_.uniform(*lift, n_) * HS * (1 - .55 * sd_), r_.uniform(*width, n_) * HS * (1 - .25 * sd_), layer=np.clip(depth + r_.normal(0, .06, n_), 0, 1),
                   segs=segs, rng_=r_, grey=np.clip(grey * old_at(roots) + r_.normal(.02, .05, n_), 0, 1), **kw)
    for q in c:
        q['from'] = dense                        # how closed the hair is at the root
        if bend:
            curl(q, bend * HS, turns)
    rc = [lane_rect(LANES[lanes[int(r_.integers(len(lanes)))]]['cell'], r_, .003) for _ in c]
    ok = [flat_(q) and not in_face(q['p']) and not (width[1] > .020 and any(on_brow(q['p'][1:] + q['s'][1:] * k) for k in (-.8, .8))) and not any(ear_zone(q['p'][1:] + q['s'][1:] * k, .020, .014).any() for k in (-.6, 0, .6)) for q in c]
    return round_off([q for q, o in zip(c, ok) if o], HC, .35), [q for q, o in zip(rc, ok) if o]


more = lambda a_, b_: (a_[0] + b_[0], a_[1] + b_[1])
pick_ = lambda P_, sp, lim: P_[poisson(P_, sp * HS, lim)]
R1 = some(pick_(cand, few(.0105, .0125), few(380, 350)), lambda q: .75 + .25 * thin(q))
R2 = some(pick_(cand[::-1], few(.0108, .0134), few(360, 310)), lambda q: thin(q))
R3 = some(pick_(cand[2::3], few(.0160, .0215), few(170, 130)), lambda q: thin(q))
R4 = pick_(cand[1::3], few(.0220, .0300), few(90, 60))
ed_ = cand[(hair_height(cand) < .012)]
fwd = lambda p, n, t: comb(p, n, t) if p[2] < HC[2] + .02 * HS else V(p[0] * 4 / HS, .10, -.9)
HEAD_L = [layer(R1, (.026, .038), (.0012, .0030), (.026, .034), ('dense0', 'dense1'), .15, 3, dense=.28, roll=.10, noise=.10, stand=.12, taper=.30),
          layer(R2, (.032, .048), (.0034, .0072), (.017, .024), ('dense1', 'lock0', 'lock1', 'lock2'), .55, few(5, 4), dense=.18, bend=.0026, turns=1.0, roll=.24, noise=.35, stand=.40, taper=.35, free=.85),
          more(layer(R3, (.034, .052), (.0050, .0092), (.014, .020), ('lock1', 'lock2', 'lock3'), .88, few(5, 4), bend=.0036, turns=1.25, roll=.40, noise=.50, stand=.50, taper=.40, free=.8, sag=.3),
               layer(R4, (.032, .052), (.0060, .0110), (.016, .024), ('thin0', 'thin1'), 1.0, few(4, 3), bend=.0040, turns=1.2, roll=.6, noise=.70, stand=.55, taper=.3, free=.7))]
E4 = pick_(ed_, few(.0056, .0085), few(210, 110))      # thin short hairs soften the hairline all around
c4 = layer(E4, (.012, .024), (.0010, .0035), (.013, .019), ('baby0', 'baby1'), .7, few(3, 2), side=.1, flow=fwd, roll=.25, noise=.40, stand=.25)
for q in c4[0]:
    q['from'] = .30
HEAD_L[0] = more(HEAD_L[0], c4)
E5 = pick_(cand[np.linalg.norm((cand - CROWN) / HS * [1, .5, 1], axis=1) < .026], .0075, few(22, 16))      # hair lies across the whorl, so that it is no hole
c5 = grow_locks(SCALP, E5, lambda p, n, t: V(-(p - CROWN)[0] / HS * 14 + .25, 0, -(p - CROWN)[2] / HS * 14 + .6), r_.uniform(.024, .034, len(E5)) * HS, r_.uniform(.0014, .0030, len(E5)) * HS,
                r_.uniform(.020, .028, len(E5)) * HS, layer=.42, segs=2, rng_=r_, roll=.10, noise=.25, stand=.04, taper=.35, grey=.02)
for q in c5:
    q['from'] = .45
HEAD_L[0] = more(HEAD_L[0], (round_off(c5, HC, .35), [lane_rect(LANES['dense1']['cell'], r_, .003) for _ in c5]))


# ---- a short full beard ----------------------------------------------------------------------------------------------------------------
CHEEK = ([0, .010, .020, .034, .048, .060, .070, .080], [-.0480, -.0482, -.050, -.066, -.062, -.044, -.010, .030])


def beard_field(fx, fy, fz, n1=.5):
    """0..1: where the beard grows. Cheek line from the sideburns to the corners of the mouth, free lips, down to the throat."""
    ax = np.abs(fx)
    line = np.interp(ax, *CHEEK)
    b = smoothstep(.007, -.009, fy - line - (n1 - .5) * .012)
    b *= 1 - np.exp(-((fx / .0255) ** 4 + ((fy + .0735) / .0088) ** 4))              # lips
    b *= 1 - .55 * np.exp(-(((ax - .017) / .006) ** 2 + ((fy + .088) / .006) ** 2))   # thin beside the tuft under the lip
    ez_ = (EAR[2] - HC[2]) / HS
    return b * smoothstep(-.158, -.128, fy) * smoothstep(ez_ + .010, ez_ + .020, fz)


fc_ = tri_faces(body.f[head_f])
ar = np.linalg.norm(np.cross(body.v[fc_[:, 1]] - body.v[fc_[:, 0]], body.v[fc_[:, 2]] - body.v[fc_[:, 0]]), axis=1)
cf_ = body.v[fc_].mean(1)
ar = ar * (beard_field(cf_[:, 0] / HS, (cf_[:, 1] - EY) / HS, (cf_[:, 2] - HC[2]) / HS) > .3) * (np.einsum('ij,ij->i', norm(np.cross(body.v[fc_[:, 1]] - body.v[fc_[:, 0]], body.v[fc_[:, 2]] - body.v[fc_[:, 0]])), norm(cf_ - HC)) > .1)
cb_ = np.einsum('ij,ijk->ik', r_.dirichlet((1, 1, 1), 7000), body.v[fc_[r_.choice(len(fc_), 7000, p=ar / ar.sum())]])
cb_ = cb_[beard_field(cb_[:, 0] / HS, (cb_[:, 1] - EY) / HS, (cb_[:, 2] - HC[2]) / HS) > .62]
FACE_S = Surface(body.v, body.f[head_f])


def beard_flow(p, n, t):
    x, y = p[0] / HS, (p[1] - EY) / HS
    lip = smoothstep(-.070, -.063, y) * (1 - smoothstep(.026, .036, abs(x)))          # moustache: outwards and down
    d = V(-x * 2.0, -1.0, .30 * smoothstep(-.09, -.12, y))
    return lerp(d, V(math.copysign(1.0, x + .0005) * (.5 + 18 * abs(x)), -1.0, .1), lip)


FACE_C = HC + V(0, -.075, .012) * HS


def face_layer(sp, lim, length, lift, width, lanes, depth, segs, wild, grey, edge_lanes=('bthin',), **kw):
    R_ = cb_[r_.permutation(len(cb_))]
    R_ = R_[~(((R_[:, 1] - EY) / HS > -.069) & (np.abs(R_[:, 0]) / HS < .032))]          # the moustache comes by itself
    R_ = R_[poisson(R_, sp * HS, lim)]
    y_, x_ = (R_[:, 1] - EY) / HS, np.abs(R_[:, 0]) / HS
    chin_ = smoothstep(-.085, -.110, y_) * (1 - smoothstep(.030, .055, x_))
    lipz = smoothstep(-.070, -.062, y_) * (1 - smoothstep(.022, .034, x_))
    edge = 1 - smoothstep(.0, .012, -(y_ - np.interp(x_, *CHEEK)))                    # short where the beard begins
    n_ = len(R_)
    chk_ = 1 - .30 * smoothstep(.045, .060, x_)                                     # clipped closer on the cheeks
    c = []
    for i in range(n_):
        off_ = r_.normal(0, wild, 3)
        c += grow_locks(FACE_S, R_[i:i + 1], lambda p, n, t: norm(beard_flow(p, n, t)) + off_, [r_.uniform(*length) * chk_[i] * HS * (1 + .45 * chin_[i]) * (1 - .42 * lipz[i]) * (1 - .30 * edge[i])],
                        [r_.uniform(*lift) * chk_[i] ** 2 * HS * (1 + 1.1 * chin_[i]) * (1 - .4 * lipz[i]) * (1 - .5 * edge[i])], [r_.uniform(*width) * HS * (1 - .40 * lipz[i]) * (1 - .15 * edge[i])],
                        layer=np.clip(depth + r_.normal(0, .06), 0, 1), segs=segs, rng_=r_, grey=float(np.clip(grey * chin_[i] + r_.normal(.02, .04), 0, 1)), **kw)
    rc = []
    for i in range(n_):
        ls_ = edge_lanes if edge[i] > .55 and x_[i] > .028 else lanes
        rc.append(lane_rect(LANES[ls_[int(r_.integers(len(ls_)))]]['cell'], r_, .003))
    return round_off(c, FACE_C, .6, .70), rc


def cheek_line():
    """Single short hairs where the beard thins out on the cheeks, the throat and below the lip."""
    P_ = np.einsum('ij,ijk->ik', r_.dirichlet((1, 1, 1), 9000), body.v[fc_[r_.choice(len(fc_), 9000, p=ar0 / ar0.sum())]])
    b_ = beard_field(P_[:, 0] / HS, (P_[:, 1] - EY) / HS, (P_[:, 2] - HC[2]) / HS)
    P_ = P_[(b_ > .10) & (b_ < .75)]
    P_ = P_[poisson(P_, few(.0052, .0078) * HS, few(260, 150))]
    n_ = len(P_)
    c = grow_locks(FACE_S, P_, lambda p, n, t: norm(beard_flow(p, n, t)), r_.uniform(.007, .013, n_) * HS, r_.uniform(.0004, .0018, n_) * HS, r_.uniform(.010, .015, n_) * HS, layer=.8, segs=2, rng_=r_, roll=.2, noise=.5, stand=.3, grey=.05)
    for q in c:
        q['from'] = .35
    return c, [lane_rect(LANES['baby0' if r_.random() < .6 else 'baby1']['cell'], r_, .003) for _ in c]


def moustache():
    """Rows that run outwards from the groove under the nose."""
    out, rc = [], []
    for row, (y0_, n_, ly_) in enumerate(((-.0580, few(11, 7), .35), (-.0545, few(11, 8), .6), (-.0515, few(10, 7), .85))):
        for sg in (1, -1):
            for x_ in np.linspace(.0020, .0310, n_):
                x_ = x_ + r_.normal(0, .0008)
                q = FACE_S.out(V(sg * x_, y0_ - 9.0 * max(x_ - .012, 0) ** 1.6 + r_.normal(0, .0006), .02) * HS + V(0, EY, HC[2]), V(0, 0, 1))
                t_ = r_.normal(0, .16)
                c = grow_locks(FACE_S, [q], lambda p, n, t: V(math.copysign(1.0, p[0]) * (.42 + t_ + 22 * abs(p[0]) / HS), -1.0 - .5 * t, .1), [r_.uniform(.0110, .0150) * HS * (1 + 14 * x_)], [r_.uniform(.0012, .0030) * HS], [r_.uniform(.0095, .0125) * HS],
                               layer=ly_, segs=few(4, 3), rng_=r_, roll=.12, stand=.35, taper=.4, grey=.10)
                c[0]['from'] = .15
                out += c
                rc.append(lane_rect(LANES[('bd0', 'bd1', 'bk2')[int(r_.integers(3))]]['cell'], r_, .003))
    return round_off(out, HC + V(0, -.06, 0) * HS, .8, .6), rc


ar0 = np.linalg.norm(np.cross(body.v[fc_[:, 1]] - body.v[fc_[:, 0]], body.v[fc_[:, 2]] - body.v[fc_[:, 0]]), axis=1) * (cf_[:, 2] > EAR[2]) * (np.abs(cf_[:, 1] - EY + .07 * HS) < .10 * HS)
BEARD_L = [more(face_layer(few(.0078, .0098), few(320, 310), (.013, .024), (.0006, .0022), (.016, .023), ('bd0', 'bd1'), .28, few(3, 2), .18, .20, roll=.12, stand=.25, taper=.35), cheek_line()),
           more(face_layer(few(.0084, .0108), few(380, 270), (.015, .030), (.0018, .0052), (.013, .019), ('bk0', 'bk1', 'bk2'), .78, few(3, 2), few(.48, .38), .22, roll=.36, noise=few(.6, .45), stand=.45, taper=.45, free=.8), moustache()),
           face_layer(few(.0112, .0190), few(220, 70), (.017, .032), (.0030, .0070), (.014, .020), ('bthin', 'baby1'), 1.0, few(3, 2), .55, .16, roll=.6, noise=.7, stand=.55, free=.7)]
HA = 2048 if ULTRA else 1024
near_v = np.unique(body.f[head_f])                     # every tuft moves with the skin it grows from


def move_along(p, roots, counts):
    root_ = near_v[nearest(np.array(roots), body.v[near_v])[0][:, 0]]
    p.morphs = {k: np.repeat(q[root_], counts, 0) for k, q in DELTA.items()}
    return p


hair_layers = []
for d_ in range(3):
    n_ = 2
    hair_layers.append(hair_cards(f'cards{d_}', 'hair', *HEAD_L[d_], rig.one(1, 'head'), cols=n_, bow=.12, round_=.55))
    c, rc = BEARD_L[d_]
    ok_ = [not ear_zone(q['p'], .030, .020).any() for q in c]
    c, rc = [q for q, o in zip(c, ok_) if o], [q for q, o in zip(rc, ok_) if o]
    n_ = 2
    hair_layers.append(move_along(hair_cards(f'beard{d_}', 'hair', c, rc, rig.one(1, 'head'), cols=n_, bow=.12, round_=.50), [q['p'][0] for q in c], [n_ * len(q['p']) for q in c]))
HAIR_ALL = Part.join('cards', 'hair', hair_layers)
brow_m, lash_m = body.fit('eyebrows_eyebrow010'), body.fit('eyelashes_eyelashes01')
keep = lash_m.uv[lash_m.fuv].mean(1)[:, 1] < .5            # upper lashes only
lash_m.f, lash_m.fuv = lash_m.f[keep], lash_m.fuv[keep]
_mo = {k: body.fit('eyelashes_eyelashes01', body.v + d).v - lash_m.v for k, d in DELTA.items()}
_lo, _hi = lash_m.uv[lash_m.fuv].reshape(-1, 2).min(0), lash_m.uv[lash_m.fuv].reshape(-1, 2).max(0)
lashes = Part.from_faces('lashes', 'hair', lash_m.v, lash_m.f, lash_m.fuv, (lash_m.uv - _lo) / (_hi - _lo) * [LASH[2], LASH[3]] + [LASH[0], LASH[1]], rig.one(len(lash_m.v), 'head'), morphs=_mo)
lashes.hair = np.tile([.9, .6, .5, 0.0], (len(lashes.pos), 1))


def brow_cards():
    """Bushy tufts along the arch of the brow, upwards at the root of the nose and flatter towards the temple."""
    locks, rc, first = [], [], []
    for sd in (1, -1):
        b_v = brow_m.v[np.sign(brow_m.v[:, 0]) == sd]
        xs_ = np.linspace(np.abs(b_v[:, 0]).min(), np.abs(b_v[:, 0]).max(), 9)
        mid_y = np.array([np.mean(b_v[np.argsort(np.abs(np.abs(b_v[:, 0]) - x_))[:6], 1]) for x_ in xs_])
        n = few(19, 12)
        for row in range(2):
            for k in range(n):
                u = (k + r_.uniform(-.3, .3) + .5) / n
                if u > .90:                              # the thin end is only painted, single tufts there look like dots
                    continue
                x = lerp(xs_[0], xs_[-1], u)
                y = np.interp(x, xs_, mid_y) + np.interp(u, [0, .3, .7, 1], [.0030, .0036, .0028, .0010]) * HS * lerp(-1.4, .8, (row + .5) / 2) - .0008
                p0 = FACE_S.out(V(sd * x, y, HC[2]), V(sd * x * 1.5, 0, 1))
                a = lerp(1.20, .10, smoothstep(0, .5, u)) + r_.normal(0, .16) - .30 * row / 2
                L_ = np.interp(u, [0, .25, .8, 1], [.0090, .0115, .0105, .0065]) * r_.uniform(.85, 1.20) * HS
                pts, nn_ = [], []
                for t in np.linspace(0, 1, 4):
                    q, n0 = FACE_S.near(p0 + V(sd * math.cos(a), math.sin(a), 0) * L_ * t)
                    pts.append(q + n0 * (.0002 + .0024 * math.sin(t * 2.2)) * HS)
                    nn_.append(n0)
                pts, nn_ = np.array(pts), np.array(nn_)
                locks.append({'p': pts, 's': norm(np.cross(nn_, norm(np.gradient(pts, axis=0)))) * .0080 * HS * np.interp(u, [0, .85, 1], [1, 1, .6]), 'n': nn_, 'from': .4, 'layer': .75, 'id': float(r_.random()), 'grey': .12 * float(r_.random())})
                rc.append(lane_rect(BROW, r_, pad=.002))
    return move_along(hair_cards('brows', 'hair', locks, rc, rig.one(1, 'head'), cols=2), [q['p'][0] for q in locks], [2 * len(q['p']) for q in locks])


hair_parts = [lashes, brow_cards()] + hair_layers        # inside first: weaker devices leave out the last layers
_n = np.cumsum([len(p.tris) for p in hair_parts])
HAIR_EXTRA = {'hair': 2, 'layers': [int(_n[3]), int(_n[5]), int(_n[7])], 'brow': list(BROW)}
print('hair tris', {p.name: len(p.tris) for p in hair_parts}, HAIR_EXTRA, {p.name: len(p.tris) for p in skin_parts})


# ==== textures ==================================================================================================================================
PLAIN = 'plain' in sys.argv
CH0, CH1 = (.150, .096, .062), (.400, .270, .175)      # dark brown, turning grey


def paint_hair():
    """Real strands (charlib.hair_lanes) in Milo's colours; the lashes come from the lash picture."""
    S = HA
    m = cached('milo_hair', [json.dumps(LANES, sort_keys=True), 'b'], lambda: hair_lanes(LANES, 2048, 32))
    out, nor_ = hair_paint(m, [(.62, CH0, CH1), (.24, (.115, .072, .047), (.27, .175, .115)), (.14, (.24, .125, .066), (.52, .305, .17))], S, root=.68, deep=.50)
    src_ = load_img(PACKS + '/textures/eyelashes_eyelashes01.png', None, 'RGBA')
    x0, y0, w, h = [int(round(q * S)) for q in LASH]
    uu, vv = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    a_ = sample(blur(src_[..., 3], .8)[..., None], lerp(_lo[0], _hi[0], uu), lerp(_lo[1], _hi[1], vv))[..., 0]
    out[y0:y0 + h, x0:x0 + w] = np.concatenate([np.broadcast_to(np.array((.11, .07, .048)), (h, w, 3)), np.clip(a_ * 1.35, 0, 1)[..., None]], -1)
    nor_[y0:y0 + h, x0:x0 + w] = (.5, 1, .5)
    if PLAIN:                                    # for viewers that do not know the strand picture
        nor_[:] = (.5, .5, 1)
    return out, nor_


SKIN = PACKS + '/textures/skin_'


def paint_skin(size, ao=None):
    """Head, limbs, mouth and eye in one atlas: photographs of three ages mixed, own pores, lines, stubble, warmth, body hair and dirt."""
    from PIL import ImageDraw
    A, M, Zn = np.zeros((size, size, 8), np.float32), np.zeros((size, size), bool), np.zeros((size, size), np.int8)
    names = [z[0] for z in skin_src]
    for k, (name, uv_, tr_, at_) in enumerate(skin_src):
        a_, m = rasterize(uv_, tr_, size, at_)
        A[m], M[m], Zn[m] = a_[m], True, k + 1
    zone = lambda n_: Zn == names.index(n_) + 1
    p, n, mu, mv = A[..., :3], A[..., 3:6], A[..., 6], A[..., 7]
    get = lambda f: sample(load_img(SKIN + f), mu, mv)
    mid, old, yng = get('middleage_caucasian_male_bare.jpg'), get('old_caucasian_male_bare.jpg'), get('young_caucasian_male2_bare.jpg')
    head, hand, fore, foot, shin, neck_ = (zone(z) for z in ('head', 'hand', 'fore', 'foot', 'shin', 'neck'))
    limb = hand | fore | foot | shin | neck_
    fs = size / 2048
    col = mid * .60 + old * .22 + yng * .18
    # even out the photographs: every zone gets the same mean skin tone
    for z in (head, hand, fore, foot, shin, neck_):
        col[z] *= np.array([.735, .540, .432]) / col[z].mean(0) * (1.0 if z is head else .97)
    for a_, b_ in ((foot & (p[..., 1] > .105), shin & (p[..., 1] < .17)), (hand & (arm_param(p.reshape(-1, 3).astype(float), 'L')[0].reshape(size, size) < 2.02), fore)):
        z = foot if a_ is not hand and (a_ & foot).any() else hand
        col[z] *= col[b_].mean(0) / col[a_].mean(0)                # no step in colour at ankle and wrist
    tW = arm_param(p.reshape(-1, 3).astype(float), 'L')[0].reshape(size, size)
    lo_ = push_pull(old, M)
    lum = luminance(lo_)
    lines = np.clip(blur(lum, 8 * fs) - blur(lum, 2.0 * fs), -.03, .10)
    lm = luminance(push_pull(mid, M))
    lines2 = np.clip(blur(lm, 7 * fs) - blur(lm, 1.8 * fs), -.03, .10)
    fx, fy, fz = p[..., 0] / HS, (p[..., 1] - EY) / HS, (p[..., 2] - HC[2]) / HS
    ax = np.abs(fx)
    g = lambda cx_, cy_, cz_, r: np.exp(-(((fx - cx_) ** 2 + (fy - cy_) ** 2 + (fz - cz_) ** 2) / r ** 2)) * head
    nose_z = fz[head].max()
    q = (p / HS).reshape(-1, 3)
    n1 = fbm(q * 28, 4, 3).reshape(size, size)
    n2 = fbm(q * 95, 3, 7).reshape(size, size)
    n3 = fbm(q * 420, 2, 9).reshape(size, size)
    col *= (1 + (n1 - .5) * .18)[..., None]
    col *= 1 + (n2 - .5)[..., None] * np.array([.08, .15, .17])
    col *= 1 + (n3 - .5)[..., None] * .09
    # blood: round nose, cheeks, ears, chin; knuckles, elbows, toes
    ears = smoothstep(.070, .082, ax) * np.exp(-(fy / .05) ** 2) * head
    warm = np.clip(.75 * g(0, -.046, nose_z, .024) + .62 * (g(.046, -.040, .064, .028) + g(-.046, -.040, .064, .028)) + .40 * ears + .22 * g(0, -.10, .08, .025), 0, 1)
    warm = np.where(hand, (.30 * smoothstep(.45, .7, n1) + .22) * smoothstep(2.0, 2.3, tW), warm)
    tipz = p[..., 2][foot].max()
    warm = np.where(foot, .24 * smoothstep(tipz - .09, tipz - .02, p[..., 2]) + .14 * (1 - smoothstep(.06, .11, p[..., 1])), warm)
    col = lerp(col, col * np.array([1.06, .80, .74]), warm[..., None])
    freck = smoothstep(.62, .72, fbm(q * 230 + 3, 2, 31).reshape(size, size)) * np.clip(g(0, -.035, .085, .055) + .25 * limb, 0, 1)
    col = lerp(col, col * np.array([.80, .64, .54]), (freck * .55)[..., None])
    # eyes: a little tired, warm shadow in the corners
    ex = abs(EYES['L'][0][0]) / HS
    tired = np.clip(np.exp(-(((ax - ex + .004) / .017) ** 2 + ((fy + .0165) / .008) ** 2)) + .6 * np.exp(-(((ax - ex + .014) / .008) ** 2 + ((fy + .004) / .012) ** 2)), 0, 1) * head * (fz > .045)
    col = lerp(col, col * np.array([.82, .70, .70]), (tired * .60)[..., None])
    # laughter: crow's feet, folds beside the mouth, lines on the brow
    cr = np.zeros((size, size), np.float32)
    ox, oy = ax - ex - .0165, fy + .0015
    rad_, an_ = np.hypot(ox, oy), np.arctan2(oy, ox)
    for a0_, l_ in ((.62, .016), (.28, .021), (-.06, .022), (-.40, .019), (-.75, .013)):
        w_ = .00075 + .02 * rad_ * .05
        cr = np.maximum(cr, np.exp(-((an_ - a0_ - .25 * np.sin(rad_ * 120 + a0_ * 9)) * rad_ / w_) ** 2) * smoothstep(.002, .007, rad_) * (1 - smoothstep(l_ * .6, l_, rad_)) * (ox > -.003))
    for sg_, k_ in ((1, 1.0), (-1, .85)):
        x_ = fx * sg_
        t_ = np.clip((-.040 - fy) / .040, 0, 1)
        cx_ = .0185 + .0165 * t_ ** .8 + .002 * np.sin(t_ * 5)
        cr = np.maximum(cr, k_ * np.exp(-((x_ - cx_) / (.0013 + .0008 * t_)) ** 2) * smoothstep(-.084, -.072, fy) * (1 - smoothstep(-.046, -.038, fy)))
    for y0_, a_, w0_ in ((.034, .75, .028), (.042, 1.0, .034), (.0505, .7, .028)):
        yl = y0_ + .003 * np.cos(fx * 46 + y0_ * 30) + .0009 * np.sin(fx * 120 + y0_ * 900) + (n1 - .5) * .006
        cr = np.maximum(cr, a_ * .40 * np.exp(-((fy - yl) / .0012) ** 2) * (1 - smoothstep(w0_ * .7, w0_, ax)) * (.6 + .8 * n1))
    cr *= head * (fz > .02)
    col *= (1 - .30 * cr[..., None] * np.array([.8, 1.1, 1.15]))
    # lips
    lips = head * smoothstep(.02, .07, (mid[..., 0] - mid[..., 1]) - .235) * np.exp(-((fx / .036) ** 4 + ((fy + .073) / .019) ** 4))
    col = lerp(col, np.array([.60, .335, .285]) * (.9 + .35 * (n2[..., None] - .5)), (lips * .60)[..., None])
    beard = np.clip(beard_field(fx, fy, fz, n1), 0, 1) * head                       # the skin under the beard and the stubble around it
    stub = np.clip(1 - smoothstep(-.050, -.026, fy - .25 * np.maximum(ax - .030, 0)), 0, 1) * smoothstep(-.185, -.130, fy) * smoothstep(-.02, .0, fz) * head
    stub *= 1 - .94 * np.exp(-((fx / .030) ** 4 + ((fy + .073) / .0098) ** 4))
    beard = np.maximum(beard, .30 * stub * (.6 + .8 * n1))
    ez = (EAR[2] - HC[2]) / HS
    burn = head * (ax > .045) * np.exp(-((fz - ez - .026) / .011) ** 4) * (1 - smoothstep(.02, .04, fy)) * smoothstep(-.066, -.046, fy)
    rr = np.random.default_rng(3)

    def hairs(dens, field, count, length, jitter, dark=(70, 235), width=1):
        """Draw short hairs that point along the growth of `field` in the texture."""
        f_ = push_pull(field[..., None], M)[..., 0]
        f_ = blur(f_, 3 * fs)
        gx, gy = np.roll(f_, -2, 1) - np.roll(f_, 2, 1), np.roll(f_, -2, 0) - np.roll(f_, 2, 0)
        im = Image.new('L', (size, size), 0)
        d = ImageDraw.Draw(im)
        ys, xs = np.nonzero(dens > .04)
        if not len(ys):
            return np.zeros((size, size), np.float32)
        for i in rr.choice(len(ys), int(count * fs * fs)):
            y_, x_ = ys[i], xs[i]
            if rr.random() > dens[y_, x_]:
                continue
            a_ = math.atan2(gy[y_, x_], gx[y_, x_]) + rr.normal(0, jitter)
            L_ = rr.uniform(*length) * fs
            b_ = a_ + rr.normal(0, .5)
            q1 = (x_ + math.cos(a_) * L_ * .5, y_ + math.sin(a_) * L_ * .5)
            d.line([(x_, y_), q1, (q1[0] + math.cos(b_) * L_ * .5, q1[1] + math.sin(b_) * L_ * .5)], fill=int(rr.uniform(*dark)), width=width)
        return np.asarray(im, np.float32) / 255 * M
    HB = np.array([.150, .098, .066])
    beard = np.clip(beard, 0, 1)
    hb = hairs(beard ** 1.2, -fy + .3 * ax, 170000, (3, 8), .45)
    col = lerp(col, lerp(col * np.array([.36, .30, .27]), np.array([.150, .098, .068]), .6), (np.clip(beard, 0, 1) * .86)[..., None])
    col = lerp(col, HB * (1.1 + 1.1 * (n3[..., None] > .62)), (hb * .70)[..., None])
    sb = np.maximum(hairs(np.clip(burn * 1.2, 0, 1), -fy, 30000, (8, 18), .35), blur(burn, 3) * .45)
    col = lerp(col, HB * (.75 + .9 * n2[..., None]), (sb * .85)[..., None])
    # under the curls
    hh2 = np.where(head, hair_height(p), -1)
    earm = (ax > .060) * (1 - smoothstep(.8, 1.1, np.hypot((p[..., 1] - EAR[1] + .003) / (.045 * HS), (p[..., 2] - EAR[2] - .004) / (.028 * HS))))
    tn_ = thin(p.reshape(-1, 3).astype(float)).reshape(size, size).astype(np.float32)
    sc_ = lerp(.35, 1, np.clip(tn_ * 1.25, 0, 1)) * (1 - earm) * np.clip(smoothstep(-.004, .030, hh2 + (n3 - .5) * .030 + (n2 - .5) * .020), 0, 1) * head
    st_ = fbm(np.stack([np.arctan2(fx, fz) * 60, fy * 120, fz * 90], -1).reshape(-1, 3), 3, 17).reshape(size, size)
    col = lerp(col, lerp(np.array([.170, .108, .070]), np.array([.340, .222, .145]), np.clip((st_ - .3) * 1.8, 0, 1)[..., None]), (np.clip(sc_ * 1.25 - (1 - st_) * .9 * (1 - sc_), 0, 1) * .95)[..., None])
    # brows, bushy
    dens, dirx = np.zeros((size, size), np.float32), np.zeros((size, size), np.float32)
    for part_ in (1, -1):
        b_v = brow_m.v[np.sign(brow_m.v[:, 0]) == part_]
        xs_ = np.linspace(np.abs(b_v[:, 0]).min(), np.abs(b_v[:, 0]).max(), 9)
        mid_y = np.array([np.mean(b_v[np.argsort(np.abs(np.abs(b_v[:, 0]) - x_))[:6], 1]) for x_ in xs_])
        px = np.abs(p[..., 0])
        near = head & (np.sign(fx) == part_) & (px > xs_[0]) & (px < xs_[-1]) & (fz > .03)
        tt = np.interp(px, xs_, np.linspace(0, 1, 9))
        off_ = (p[..., 1] - np.interp(px, xs_, mid_y)) / HS / np.interp(tt, [0, .3, .7, 1], [.0024, .0030, .0023, .0011])
        dens = np.where(near, np.exp(-(off_ ** 2) * 1.1) * np.interp(tt, [0, .12, .8, 1], [.4, 1, .9, .3]), dens)
        dirx = np.where(near, px / HS * smoothstep(-.1, .5, tt) + fy * (1 - smoothstep(0, .55, tt)) - .5 * fy * smoothstep(.5, 1, tt), dirx)
    bp = blur(hairs(dens, np.where(head, dirx, 0), 5600 * 3, (11, 22), .24, (80, 225), max(1, round(1.2 * fs))), .45)
    col = lerp(col, np.array([.085, .055, .038]), np.clip(np.maximum(bp * .94, blur(dens, 1.2) * .60), 0, 1)[..., None])
    # hair on forearms, shins, instep and toes
    tL = arm_param(p.reshape(-1, 3).astype(float), 'L')[0].reshape(size, size)
    bh = hairs(np.where(fore, .75 * (1 - .85 * smoothstep(1.55, 1.93, tL)), 0) + np.where(hand, .55 * smoothstep(.35, .7, -(n @ body.palm_normal('l'))) * (tL < 2.18), 0), np.where(fore | hand, tL + .10 * n1, 0), 9000, (9, 18), .30, (60, 190))
    bs_ = hairs(np.where(shin, (.8 * smoothstep(-.6, .3, n[..., 2]) + .3) * smoothstep(.09, .19, p[..., 1]), 0), np.where(shin, -p[..., 1] + .015 * n1, 0), 7500, (12, 26), .40, (60, 210))
    body_hair = np.clip(blur(bh, .5) * .26 + blur(bs_, .5) * .20, 0, 1)
    col = lerp(col, np.array([.215, .130, .080]), body_hair[..., None])
    # wrinkles from the photographs, pores
    keep_ = np.where(sc_ > .5, 0, 1)
    col *= (1 - np.clip(lines * np.where(head, 1.5, 1.6) + lines2 * 2.0, -.08, .32) * keep_)[..., None]
    pores = np.random.default_rng(8).random((size, size)).astype(np.float32)
    pores = np.clip(blur((pores > .972).astype(np.float32), 1.05 * fs) * 9, 0, 1)
    cheek = np.clip(g(.035, -.035, .075, .035) + g(-.035, -.035, .075, .035) + 1.2 * g(0, -.04, nose_z, .03) + .5 * g(0, .04, .085, .05), .25, 1)
    col *= (1 - pores * .10 * cheek)[..., None]
    # earth on the soles and between the toes, soot of the lamp on the fingers
    dirt = smoothstep(.52, .80, fbm(q * 17 + 5, 4, 21).reshape(size, size))
    dirt = np.where(head, dirt * .22 * (1 - lips), np.where(hand, dirt * lerp(.5, .9, smoothstep(2.0, 2.3, tW)) + .10 * smoothstep(2.0, 2.3, tW), np.where(fore, dirt * .5, dirt * .55)))
    sole = np.where(foot, 1 - smoothstep(.006, .050, p[..., 1] + (n1 - .5) * .035), 0)
    dirt = np.clip(dirt + sole * 1.1 + np.where(foot, .30 * smoothstep(tipz - .07, tipz - .03, p[..., 2]) * n1, 0), 0, 1.2)
    col = lerp(col, col * np.array([.52, .44, .36]), np.clip(dirt * .72, 0, .9)[..., None])
    # height for the normal map (metres)
    h = -np.clip(lines, 0, .08) * .0050 - np.clip(lines2, 0, .08) * .0040 - pores * .00012 * cheek + (n3 - .5) * .00013 + (n2 - .5) * .00012
    h += hb * .00013 + body_hair * .00016 + bp * .00020 + sb * .0002 - cr * .00085
    h = np.where(head | limb, h, 0)
    dpx = np.linalg.norm(np.roll(p, -1, 1) - np.roll(p, 1, 1), axis=-1) / 2
    dpy = np.linalg.norm(np.roll(p, -1, 0) - np.roll(p, 1, 0), axis=-1) / 2
    ok = M & np.roll(M, 1, 0) & np.roll(M, -1, 0) & np.roll(M, 1, 1) & np.roll(M, -1, 1)
    dpx, dpy = np.where(ok, dpx, 1e-3), np.where(ok, dpy, 1e-3)
    tx = np.clip(blur(push_pull(np.sqrt(dpx * dpy)[..., None], ok)[..., 0], 4), 5e-5, 1e-2)
    nor = height_to_normal(push_pull(h[..., None], M)[..., 0], tx, 1.15)
    tz = np.clip(.9 * g(0, -.04, nose_z, .026) + .7 * g(0, .045, .088, .045) + .4 * g(0, -.105, .09, .02) + .35 * (g(.044, -.034, .066, .02) + g(-.044, -.034, .066, .02)) + .5 * tired, 0, 1)
    if ao is not None:
        ao = np.maximum(ao, .66 * sc_)             # the scalp shows between the curls: not a black hole
    rough = .56 - .15 * tz + (n2 - .5) * .12 + pores * .10 + dirt * .16 + beard * .06 - lips * .13 + sc_ * .32 + body_hair * .06
    occ = np.ones((size, size), np.float32) if ao is None else ao.copy()
    x0, y0, w, _ = CELLS['eye']
    es = int(round(w * size))
    x_, y_ = int(round(x0 * size)), int(round(y0 * size))
    ec, er = paint_eye(es, ((.52, .41, .22), (.30, .335, .25)), iris_r=.45, seed=3, tired=.42)       # hazel green
    col[y_:y_ + es, x_:x_ + es], rough[y_:y_ + es, x_:x_ + es], nor[y_:y_ + es, x_:x_ + es], M[y_:y_ + es, x_:x_ + es] = ec, er, (.5, .5, 1), True
    occ[y_:y_ + es, x_:x_ + es] = np.maximum(occ[y_:y_ + es, x_:x_ + es], .78)
    mo = zone('mouth')
    rough[mo], occ[mo] = .55, .35
    col[mo] = (get('middleage_caucasian_male_bare.jpg') * np.array([.34, .22, .22]))[mo]
    for cell, kind_ in ((TCELL, 't'), (GCELL, 'g')):
        x0, y0, w, h_ = [int(round(q_ * size)) for q_ in cell]
        a_, b_ = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h_) + .5) / h_)
        if kind_ == 't':                         # b = 0 at the gum ... 1 at the biting edge
            tooth = np.abs(np.mod(a_ * 14, 1) - .5) * 2
            gum = smoothstep(.52, .40, b_ + .10 * (tooth ** 3))
            c_ = lerp(np.array([.66, .575, .435]), np.array([.40, .32, .22]), (tooth ** 7)[..., None]) * (.72 + .35 * b_[..., None])
            c_ = lerp(c_, np.array([.42, .17, .15]), gum[..., None]) * (1 - .55 * np.abs(a_ - .5)[..., None] * 2)
        else:
            c_ = np.array([.42, .185, .165]) * (.75 + .5 * fbm(np.stack([a_ * 14, b_ * 14, a_ * 0], -1).reshape(-1, 3), 3, 4).reshape(h_, w))[..., None]
        sl = np.s_[y0:y0 + h_, x0:x0 + w]
        col[sl], rough[sl], nor[sl], M[sl], occ[sl] = c_, .38, (.5, .5, 1), True, .50
    col = push_pull(np.clip(col, 0, 1), M)
    orm = push_pull(np.stack([occ, np.clip(rough, .04, .95), np.zeros_like(occ)], -1), M)
    return col, nor, orm


REAL = 1 / U                                     # back to the real size: 1.05 m


def finish(path, mesh, mats, extras=None):
    """Shrink joints, sockets and meshes to the real size and write the file (the rig is changed in place: only once, at the very end)."""
    for d in (rig.J, rig.P):
        for k in d:
            d[k] = d[k] * REAL
    for s in rig.sockets:
        s['pos'] = s['pos'] * REAL
    for p in mesh:
        p.pos = p.pos * REAL
        p.morphs = {k: x * REAL for k, x in p.morphs.items()}
        p.w = np.pad(p.w, ((0, 0), (0, NB - p.w.shape[1])))
        if p.material != 'hair':                 # vertices split by a UV seam must move together, or a slit opens in motion
            _, inv = np.unique(np.round(p.pos, 5), axis=0, return_inverse=True)
            inv = inv.ravel()
            acc_ = np.zeros((inv.max() + 1, NB))
            np.add.at(acc_, inv, p.w)
            p.w = (acc_ / acc_.sum(1, keepdims=True))[inv]
    return write_glb(path, rig, mesh, mats, extras=extras)


def uv_metres(p):
    """Metres per unit of the UV layout, for the tiling detail of realMaterials.js."""
    a, b, c = (p.pos[p.tris[:, i]] * REAL for i in range(3))
    u, v, w = (p.uv[p.tris[:, i]] for i in range(3))
    s3, s2 = np.linalg.norm(np.cross(b - a, c - a), axis=1).sum(), np.abs((v - u)[:, 0] * (w - u)[:, 1] - (v - u)[:, 1] * (w - u)[:, 0]).sum()
    return round(float(math.sqrt(s3 / s2)), 4)


def eye_at(s):
    """Centre and radius of an eyeball in the finished file (metres)."""
    p = next(p for p in skin_parts if p.name == 'eye' + s)
    q_ = p.pos[len(p.pos) // 2:]                                                      # without the bulge of the cornea
    m = np.c_[2 * q_, np.ones(len(q_))]                                        # sphere through its points
    q = np.linalg.lstsq(m, (q_ ** 2).sum(1), rcond=None)[0]
    return [round(float(x), 5) for x in (*(q[:3] * REAL), math.sqrt(q[3] + q[:3] @ q[:3]) * REAL)]


if 'face' in sys.argv:                             # only head and hair, for looking at them in the game
    t0 = time.time()
    c_, n_, o_ = paint_skin(2048 if 'fine' in sys.argv else 1024)
    log('skin', round(time.time() - t0, 1), 's')
    hc_, hn_ = paint_hair()
    save_img(c_, TMP + 'tex_skin.jpg')
    save_img(hc_, TMP + 'tex_hair.png')
    MT = {'skin': dict(color=c_, normal=n_, orm=o_, metallic=0, extras={'metres': uv_metres(skin_parts[0]), 'eyes': [[round(float(x), 5) for x in CELLS['eye']]] * 2, 'eyeAt': [eye_at(s) for s in 'LR']}),
          'hair': dict(color=hc_, normal=hn_, roughness=.74, alphaMode='MASK', alphaCutoff=.38, doubleSided=True, extras=HAIR_EXTRA)}
    finish(TMP + 'head.glb', [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts)], MT)
    sys.exit()


# ==== cloth atlas =================================================================================================================================
def piece_part(name, v, f, lab, down, w, ratio=1.0, **attr):
    """Garment cut into pieces along the borders of the labels, flattened, one UV island per piece."""
    fuv, uv, piece = unwrap_pieces(v, f, lab, down)
    p = Part.from_faces(name, 'cloth_milo', v, f, fuv, uv, w)
    p.piece = np.zeros(len(p.pos), int)
    p.piece[p.tris.ravel()] = np.repeat(np.concatenate([piece, piece]), 3)
    if ratio < 1:
        p = decimate_part(p, ratio)
    for k, x in attr.items():
        setattr(p, k, x)
    return p


def cloth_parts():
    out = []
    # waistcoat
    c = ve_v[ve_f].mean(1)
    n = norm(np.cross(ve_v[ve_f[:, 1]] - ve_v[ve_f[:, 0]], ve_v[ve_f[:, 2]] - ve_v[ve_f[:, 0]]))
    gone = np.max([arm_cut(c, s) for s in 'LR'], 0) > .024
    gone |= on_arm(c, 'L') | on_arm(c, 'R')
    gone |= (neckline(c) > .030) | (c[:, 1] < Y_VEST - .052)
    f = ve_f[~gone]
    lab = np.where(n[~gone, 2] > -.05, np.where(c[~gone, 0] > X0, 0, 1), 2)
    nv_ = vertex_normals(ve_v, ve_f)              # the back hides under the cloak: sunk in, so that swinging cloth never lies on it
    bw_ = smoothstep(.0, .45, -nv_[:, 2]) * smoothstep(Y_BELT + .02, Y_BELT + .10, ve_v[:, 1]) * (1 - .7 * smoothstep(Y_NECK - .09, Y_NECK - .03, ve_v[:, 1]))
    out.append(piece_part('vest', ve_v - nv_ * (.034 * bw_)[:, None], f, lab, {0: (0, -1, 0), 1: (0, -1, 0), 2: (0, -1, 0)}, ve_w, .69 if ULTRA else .62, kind='vest'))
    # shirt: sleeves and the breast in the neckline, everything under the waistcoat is left out
    c = sh_v[sh_f].mean(1)
    n = norm(np.cross(sh_v[sh_f[:, 1]] - sh_v[sh_f[:, 0]], sh_v[sh_f[:, 2]] - sh_v[sh_f[:, 0]]))
    lab, keep = np.zeros(len(c), int), (neckline(c) > -.035) & (c[:, 2] > 0) & (c[:, 1] > Y_V - .03)
    down = {0: (0, -1, 0)}
    for s, sg, k in (('L', 1, 1), ('R', -1, 3)):
        t, ax = arm_param(c, s)
        m = (np.sign(c[:, 0]) == sg) & ((arm_cut(c, s) > -.050) | on_arm(c, s, .16, .30)) & (t < T_CUFF - .02) & ((np.linalg.norm(c - ax, axis=1) < .16) | (c[:, 1] > Y_ARM - .08) & (t < .7))
        hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
        lab = np.where(m, np.where((c - ax) @ hinge > 0, k, k + 1), lab)
        keep |= m
        down[k] = down[k + 1] = J['handL' if s == 'L' else 'handR'] - J['upperArm' + s]
    rest, cs_ = rig.skin(sh_v, sh_w), Surface(ck_v, ck_f)          # the cap of the sleeve is tucked in where the cloak lies on it
    tuck = np.array([1 - smoothstep(.030, .055, np.linalg.norm(p_ - cs_.near(p_)[0])) if p_[1] > P['upperArmL'][1] - .14 else 0 for p_ in rest])
    sv_ = sh_v - vertex_normals(sh_v, sh_f) * (.019 * tuck)[:, None]
    out.append(piece_part('shirt', sv_, sh_f[keep], lab[keep], down, sh_w, .63 if ULTRA else .55, kind='shirt'))
    c = tr_v[tr_f].mean(1)
    f = tr_f[c[:, 1] < Y_VEST + .035]
    lab = np.where(tr_v[f].mean(1)[:, 0] > 0, 0, 2) + (vertex_normals(tr_v, tr_f)[f].mean(1)[:, 2] < 0)
    out.append(piece_part('trousers', tr_v, f, lab, {k: (0, -1, 0) for k in range(4)}, tr_w, .67 if ULTRA else .58, kind='trousers'))
    # cloak: cloth, lining, front edges
    nn = vertex_normals(ck_b, ck_f)
    if (nn * ((ck_v - V(0, 1, 0)) * [1, 0, 1])).sum() < 0:
        nn = -nn
    inner = ck_b - nn * ((.0055 + .0085 * (1 - smoothstep(.80, .92, np.abs(ck_m[:, 0]))) * smoothstep(.30, .45, ck_m[:, 1])) * smoothstep(0, .10, ck_m[:, 1]))[:, None]
    LR_ = np.r_[np.arange(0, 14), 16, 18, 21, 24, 27, NR - 1] if ULTRA else np.r_[np.arange(8), 9, 12, NR - 1]     # rows of the lining
    I = np.arange(NC * NR).reshape(NR, NC)
    G = ck_b[I]
    fl = np.dot(np.cross(G[9, 8] - G[8, 8], G[8, 9] - G[8, 8]), nn[I[8, 8]]) < 0
    for nm, V_, N_, st in (('cloak', ck_b, nn, 1), ('lining', inner, -nn, 2)):
        cs, rs_ = np.arange(NC), np.arange(NR)
        if st > 1:                               # the lining is coarser, except over the shoulders and at the front edges
            cs, rs_ = np.r_[0, 1, np.arange(2, NC - 2, 2), NC - 2, NC - 1], LR_
            cs = np.unique(cs)
        S = I[np.ix_(rs_, cs)]
        uvg, fu = grid_uv(ck_b[S]), grid_faces(len(cs), len(rs_))
        ff = S.ravel()[fu]
        if fl != (nm == 'lining'):
            ff, fu = ff[:, ::-1], fu[:, ::-1]
        q = Part.from_faces(nm, 'cloth_milo', V_, ff, fu, uvg.reshape(-1, 2), ck_w, normals=N_)
        q.kind = nm
        q.param = np.c_[ck_m[q.src, 0], ck_m[q.src, 1]]
        len_ = np.linalg.norm(np.diff(G[:, NC // 2], axis=0), axis=1).sum()
        q.edge = np.minimum((1 - np.abs(ck_m[q.src, 0])) * .5 * 1.15, (1 - ck_m[q.src, 1]) * len_)
        out.append(q)
    for h, cc in ((0, 0), (1, NC - 1)):
        lo_ = I[:, cc]
        m = len(lo_)
        in_ = np.stack([np.interp(np.arange(NR), LR_, inner[lo_[LR_], j]) for j in range(3)], 1)       # meets the coarser edge of the lining
        ps = np.concatenate([ck_b[lo_], in_])
        ff = np.array([[i, i + 1, m + i + 1, m + i] for i in range(m - 1)])
        outw = ck_b[I[8, cc]] - ck_b[I[8, cc + (1 if h == 0 else -1)]]
        if np.dot(np.cross(ps[9] - ps[8], ps[m + 8] - ps[8]), outw) < 0:
            ff = ff[:, ::-1]
        U_ = np.concatenate([np.c_[np.arange(m) * .06, np.zeros(m)], np.c_[np.arange(m) * .06, np.full(m, .006)]])
        q = Part.from_faces('rim' + 'RL'[h], 'cloth_milo', ps, ff, ff, U_, ck_w[np.r_[lo_, lo_]])
        q.kind = 'rim'
        q.param = np.c_[ck_m[np.r_[lo_, lo_][q.src]]]
        q.edge = np.zeros(len(q.pos))
        out.append(q)
    return out + [p for p in parts.values() if p.material == 'cloth_milo']


def attr_maps(plist, size):
    """Per-texel attributes of every part: pos, normal, param, edge, metric uv, metres per texel, kind id."""
    A, M, K = np.zeros((size, size, 16), np.float32), np.zeros((size, size), bool), np.full((size, size), -1, np.int16)
    kinds_ = sorted({p.kind for p in plist})
    for k in kinds_:
        ps = [p for p in plist if p.kind == k]
        for p in ps:
            if not hasattr(p, 'param'):
                p.param = np.zeros((len(p.pos), 2))
            if not hasattr(p, 'edge'):
                p.edge = np.full(len(p.pos), .05)
        at_ = np.concatenate([np.c_[p.pos, p.nrm, p.param, p.edge, p.metric, 1 / (p.texels * size), p.metric - p.metric.min(0) if hasattr(p, 'size') else np.zeros((len(p.pos), 2)), np.tile(p.size, (len(p.pos), 1)) if hasattr(p, 'size') else np.zeros((len(p.pos), 2))] for p in ps])
        off = np.cumsum([0] + [len(p.pos) for p in ps])
        a_, m = rasterize(np.concatenate([p.uv for p in ps]), np.concatenate([p.tris + o for p, o in zip(ps, off)]), size, at_, grow=1.2)
        s_ = a_[..., 14] > 0                     # patches: exact distance to the border, measured in the layout
        a_[..., 8] = np.where(s_, np.minimum(np.minimum(np.where(a_[..., 14] > 100, 9, a_[..., 12]), np.where(a_[..., 14] > 100, 9, a_[..., 14] - a_[..., 12])), np.minimum(a_[..., 13], a_[..., 15] - a_[..., 13])), a_[..., 8])
        A[m], M[m], K[m] = a_[m], True, kinds_.index(k)
    return A, M, K, kinds_


class Layer:
    """Flat arrays for the texels of one kind: read .p .n .prm .edge .mu .mv, write .col .h .rough .metal .alpha."""
    def __init__(self, A, sel):
        a = A[sel]
        self.p, self.n, self.prm, self.edge, self.mu, self.mv = a[:, :3], a[:, 3:6], a[:, 6:8], a[:, 8], a[:, 9], a[:, 10]
        m = len(a)
        self.col, self.h, self.rough, self.metal, self.alpha = np.zeros((m, 3), np.float32), np.zeros(m, np.float32), np.full(m, .8, np.float32), np.zeros(m, np.float32), np.ones(m, np.float32)
        self.det = None                          # tangent normal of the scanned material

    def noise(self, f, o=3, seed=0):
        return fbm(self.p * f, o, seed).astype(np.float32)

    def fabric(self, tex, colour, keep=1.0):
        d, n, r = tex.at(self.mu, self.mv, colour, keep)
        self.col, self.det, self.rough = d.copy(), n, r * 1.0

    def tint(self, c, k):
        self.col = self.col * lerp(np.ones(3), np.asarray(c, float), np.clip(k, 0, 1)[:, None]).astype(np.float32)

    def cover(self, c, k):
        self.col = lerp(self.col, np.asarray(c, np.float32), np.clip(k, 0, 1)[:, None]).astype(np.float32)


def groove(d, w):
    return np.exp(-(d / w) ** 2)


def stitch(L, dist, along, depth=.0008, pitch=.0085, w=.0014, thread=None):
    """A row of stitches: thread dashes in a shallow groove."""
    on = (np.mod(along / pitch, 1) < .62)
    g = groove(dist, w)
    L.h += -depth * g + depth * 1.6 * g * on * groove(dist, w * .6)
    L.col *= (1 - .25 * g * ~on)[:, None]
    k = (g * on * (.65 if thread is None else .9))[:, None]
    L.col = lerp(L.col, L.col * 1.35 + .02 if thread is None else np.asarray(thread, np.float32), k).astype(np.float32)


def compose(A, M, K, kinds_, paint, size, base=None, ao=None, detail=1.0):
    col = np.zeros((size, size, 3), np.float32)
    H, R, Me, Al = (np.zeros((size, size), np.float32) for _ in range(4))
    Al += 1
    det = np.zeros((size, size, 3), np.float32) + np.array([.5, .5, 1], np.float32)
    for i, k in enumerate(kinds_):
        sel = K == i
        if not sel.any():
            continue
        L = Layer(A, sel)
        L.ao = np.ones(sel.sum(), np.float32) if ao is None else ao[sel]
        paint(k, L)
        col[sel], H[sel], R[sel], Me[sel], Al[sel] = np.clip(L.col, 0, 1), L.h, np.clip(L.rough, .05, 1), np.clip(L.metal, 0, 1), L.alpha
        if L.det is not None:
            det[sel] = L.det
    tx = push_pull(A[..., 11:12], M)[..., 0]
    nor = height_to_normal(push_pull(H[..., None], M)[..., 0], np.maximum(tx, 1e-5))
    nor = blend_normals(nor, det, detail)
    if base is not None:
        nor = blend_normals(base, nor)
    f3 = lambda a: push_pull(a, M)
    orm = np.stack([ao if ao is not None else np.ones_like(R), R, Me], -1)
    nor = np.where(M[..., None], nor, np.array([.5, .5, 1], np.float32))
    return f3(col), nor, f3(orm), Al


# the figure is built 1.7 times too large: the weaves are stretched accordingly
WOOL, LINEN, CORD, SACK, DENIM = Textile('poly_wool_herringbone', .50), Textile('rough_linen', .26), Textile('ribbed_corduroy', .22), Textile('hessian_230', .20), Textile('denim_fabric', .30)
LEATHER, SCUFF = Textile('brown_leather', .34), Textile('fabric_leather_02', .8)
C_LINEN, C_VEST, C_BIND, C_TROUSER, C_SCARF, C_CLOAK, C_LINING, C_PUTTEE = (.430, .398, .335), (.430, .292, .128), (.205, .130, .084), (.185, .240, .258), (.165, .300, .282), (.262, .184, .204), (.180, .128, .142), (.345, .295, .225)
PATCH = [(-.115, 1.03, .085, .100, .16, (.265, .200, .110), LINEN), (.120, .74, .080, .072, -.22, (.140, .195, .185), DENIM), (.045, 1.225, .068, .062, .10, (.245, .125, .095), SACK)]      # x, y, half width, half height, turn, colour, cloth


def paint_cloth(k, L):
    n1, n2 = L.noise(9, 4, 1), L.noise(48, 3, 2)
    x, y, z = L.p[:, 0], L.p[:, 1], L.p[:, 2]
    occ = 1 - np.clip(L.ao, 0, 1)
    if k in ('shirt', 'roll'):
        L.fabric(LINEN, C_LINEN, 1.0)
        L.rough = .86 + (n2 - .5) * .1
        L.col *= (1 + (n1 - .5) * .20 + (n2 - .5) * .10)[:, None]
        L.tint((.78, .68, .54), smoothstep(.50, .76, L.noise(13, 4, 5)) * .65)
        L.tint((.62, .52, .42), occ * .65)
        L.h += (n2 - .5) * .0010 + (L.noise(17, 3, 6) - .5) * .0030
    if k == 'shirt':
        for s, sg in SIDES:
            t, ax = arm_param(L.p.astype(float), s)
            m = np.sign(x) == sg
            hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
            sm = np.where(m & (t > .1), np.abs((L.p - ax) @ hinge), 1)
            L.h -= .0012 * groove(sm, .0020)
            L.tint((.60, .50, .40), smoothstep(1.15, 1.42, t) * m * .35)
        pl = np.where((z > 0) & (np.abs(x) < .06), np.abs(x - X0), 1)                            # slit of the shirt with a lace
        L.h -= .0024 * groove(pl, .0022)
        L.tint((.45, .36, .28), groove(pl, .0028) * .8)
        stitch(L, np.abs(pl - .012), y)
    if k == 'roll':
        v = L.prm[:, 1]
        L.h += .0022 * np.sin(v * 95 + 3 * n1)
        stitch(L, np.abs(v - .52) * .16, L.mu)
        L.tint((.66, .56, .46), smoothstep(.55, .9, n1) * .6)
    if k == 'vest':
        L.fabric(WOOL, C_VEST, 1.35)
        L.rough = np.clip(.84 + (n2 - .5) * .1, 0, 1)
        L.col *= (1 + (n1 - .5) * .30 + (n2 - .5) * .14)[:, None]
        L.tint((.55, .45, .36), .60 * smoothstep(.56, .76, L.noise(12, 4, 8)))                   # oil and cooking stains
        L.tint((.50, .42, .36), occ * .65)
        L.cover((.44, .33, .17), .22 * smoothstep(.55, .85, n1))
        L.h += (n2 - .5) * .0008
        a_ = np.arctan2(x, z)
        dn = neckline(L.p.astype(float))
        dh = y - hem_y(a_)
        da = np.maximum(arm_cut(L.p.astype(float), 'L'), arm_cut(L.p.astype(float), 'R'))
        L.alpha = np.where((dn > 0) | (dh < 0) | (da > 0), 0, 1).astype(np.float32)
        front_ = z > 0
        for d_ in (np.where(front_, -dn, 1), dh, -da):
            stitch(L, np.abs(d_ - .0125), x + y + z)
            L.tint((.60, .52, .44), (1 - smoothstep(.0, .020, np.abs(d_))) * .5)
        d_c = np.where(front_ & (np.abs(x) < .06) & (y < Y_V), x - X0 - .012, 1)
        L.h -= .0030 * groove(np.where(d_c < 0, d_c, 1), .0035)
        L.tint((.42, .36, .30), groove(d_c + .003, .0045) * .7)
        stitch(L, np.abs(d_c + .040), y)
        for yb in BTN:                                                                          # button holes
            hole = np.where(front_, np.hypot((x - X0 + .004) * .55, (y - yb) * 3.2), 1)
            L.tint((.35, .28, .22), groove(hole, .0075) * .7)
        qv = np.where(y < Y_ARM + .06, a_ * .215, x) + .003 * np.sin(y * 31)                         # quilted in diamonds: wadding between two cloths
        qa, qb = (qv + y * .62) / .052 + .5, (qv - y * .62) / .052 + .5
        q_ = np.minimum(np.abs(np.mod(qa, 1) - .5), np.abs(np.mod(qb, 1) - .5)) * .052 * .85
        q_ = np.where(np.abs(d_c) < .020, 1, q_)
        puff = 1 - np.exp(-(q_ / .0085) ** 1.6)
        L.h += .0064 * puff - .0030
        pull = np.sin((qa - qb) * 2 * math.pi * 3.5 + n1 * 6) * np.exp(-q_ / .006)                   # small puckers along the seams
        L.h += .0007 * pull
        L.tint((.46, .38, .32), groove(q_, .0034) * .72)
        stitch(L, q_, x + y, depth=.0004, pitch=.0100, w=.0013, thread=(.50, .37, .19))
        L.tint((1.22, 1.19, 1.12), puff * smoothstep(.30, .7, n1) * .5)                              # rubbed on top of the wadding
        L.rough = np.clip(L.rough - .10 * puff * smoothstep(.4, .8, n1), 0, 1)
        side_ = np.where(np.abs(np.abs(a_) - 1.62) < .4, np.abs((np.abs(a_) - 1.62) * .2), 1)     # side seam, dart
        L.h -= .0014 * groove(side_, .0022)
        dart = np.where(front_ & (y < Y_NECK - .22), np.abs(np.abs(x) - .088 - (y - Y_BELT) * .06), 1)
        L.h -= .0012 * groove(dart, .0020)
        for sg in (1, -1):                                                                      # welt pockets below the belt
            px, py = x - sg * .118, y - (Y_BELT + .080) - .10 * (x * sg - .118)
            inside = np.maximum(np.abs(px) - .034, np.abs(py) - .0085)
            inside = np.where(front_, inside, 1)
            L.h += .0022 * (1 - smoothstep(-.0015, .0015, inside))
            L.tint((.45, .37, .30), groove(inside - .0015, .0022) * .9)
            stitch(L, np.abs(inside + .0030), x * 1.0)
    if k in ('binding', 'band'):
        L.fabric(LINEN if k == 'binding' else CORD, C_BIND if k == 'binding' else np.array(C_TROUSER) * .82, 1.1)
        L.rough = .80 + (n2 - .5) * .12
        L.col *= (1 + (n1 - .5) * .35 + (n2 - .5) * .2)[:, None]
        L.cover(np.array(C_BIND) * 2.0 if k == 'binding' else np.array(C_TROUSER) * 1.8, .30 * smoothstep(.62, .85, n2))
        L.tint((.5, .46, .44), occ * .7)
        if k == 'band':
            stitch(L, np.abs(L.edge - .0085), L.mu)
    if k == 'trousers':
        L.fabric(CORD, C_TROUSER, 1.0)
        L.alpha = np.where(y < Y_CUFF - .010, 0, 1).astype(np.float32)
        L.rough = np.clip(.88 + (n2 - .5) * .1, 0, 1)
        L.col *= (1 + (n1 - .5) * .34 + (n2 - .5) * .14)[:, None]
        L.tint((.55, .52, .50), occ * .65)
        L.cover((.38, .47, .475), .55 * np.exp(-((y - KNEE - .03) / .075) ** 2) * (L.n[:, 2] > .2) * n1 * 1.7)          # worn knees
        L.cover((.325, .270, .200), .55 * (1 - smoothstep(Y_CUFF, Y_CUFF + .22, y + (n1 - .5) * .2)))                  # dust of the road
        a_ = np.abs(L.n[:, 2])
        L.h -= .0014 * groove(np.where(np.abs(L.n[:, 0]) > .75, z - .01, 1), .0022)
        kn = np.where((x < 0) & (z > 0), np.maximum(np.abs(x - J['shinR'][0]) - .042, np.abs(y - KNEE - .055) - .048), 1)       # a patch on the right knee
        ins = 1 - smoothstep(-.0012, .0012, kn)
        L.cover(np.array(C_TROUSER) * [1.5, 1.05, .75] * (1 + (n2[:, None] - .5) * .3), ins * .85)
        L.h += .0020 * ins
        stitch(L, np.abs(kn + .0055), x + y, thread=(.52, .46, .36))
    if k in ('scarf', 'scarf_end'):
        L.fabric(LINEN, C_SCARF, .6)
        L.det = None
        L.rough = .93 + (n2 - .5) * .1
        u_, v_ = (L.mv, L.mu) if k == 'scarf' else (L.mu, L.mv)                                      # wales run along the length of the scarf
        gw, gh = .0165, .0125                                                                        # one plain stitch: two leaning legs of a V
        cx = np.mod(u_ / gw, 1) * 2 - 1
        leg = np.abs(cx)
        row = v_ / gh + .55 * leg + .06 * (L.noise(30, 2, 9) - .5)
        fr_ = np.mod(row, 1)
        thick = np.sqrt(np.clip(1 - ((leg - .48) / .50) ** 2, 0, 1)) * np.clip(np.sin(math.pi * np.clip(fr_ * .92 + .04, 0, 1)), 0, 1) ** .55
        ply = np.sin((leg * 2.2 - fr_ * 1.5) * 2 * math.pi)                                          # the yarn is twisted
        L.h += .0040 * thick + .0004 * ply * thick + (n1 - .5) * .003
        L.col *= (1 + (n1 - .5) * .30 + (n2 - .5) * .14)[:, None]
        L.col *= (.30 + .86 * thick + .06 * ply * thick)[:, None]
        L.cover((.40, .52, .47), .22 * smoothstep(.62, .9, L.noise(210, 2, 17)) * thick)             # fuzz of the wool
        L.tint((.45, .47, .50), occ * .7)
        fl = np.floor(row)
        L.cover(np.array([.62, .55, .38]) * (.45 + .65 * thick[:, None]), (np.mod(fl, 9 if k == 'scarf_end' else 16) < (3 if k == 'scarf_end' else 2)) * .80)
        if k == 'scarf_end':
            fr = smoothstep(.80, .815, L.prm[:, 1]) > .5                                               # fringe of twisted threads
            sw = u_ + .0022 * np.sin(v_ * 75 + np.floor(u_ / .0105) * 2.1)
            st_ = np.abs(np.mod(sw / .0105, 1) - .5) * 2
            tw_ = np.sin((sw / .0105 * 1.4 + v_ / .0065) * 2 * math.pi)
            end_ = .93 + .07 * np.sin(np.floor(sw / .0105) * 12.9)
            L.col = np.where(fr[:, None], np.array(C_SCARF) * (.85 + .28 * tw_[:, None] - .35 * st_[:, None] ** 2), L.col).astype(np.float32)
            L.h = np.where(fr, .0040 * np.sqrt(np.clip(1 - (st_ / .72) ** 2, 0, 1)) + .0006 * tw_, L.h).astype(np.float32)
            L.alpha = np.where(fr & ((st_ > .72) | (L.prm[:, 1] > end_)), 0, 1).astype(np.float32)
    if k == 'puttee':
        L.fabric(LINEN, C_PUTTEE, 1.2)
        a_, v = L.prm[:, 0], L.prm[:, 1]
        t_ = v * 7.2 + a_ * 1.0 + .10 * np.sin(a_ * 2 * math.pi * 2 + 1.3) + .10 * (n1 - .5)          # a strip wound seven times from the ankle up, each turn lies on the one below
        fr_, no = np.mod(t_, 1), np.floor(t_)
        L.h += .0052 * (1 - fr_) - .0014 * groove(fr_ - .10, .035) + .0010 * np.sin((a_ * 40 + no * 2.3 + n1 * 5)) * smoothstep(.2, .9, fr_) + (n2 - .5) * .0009
        L.col *= (1 + (n1 - .5) * .32 + (n2 - .5) * .16 + .16 * np.sin(no * 4.7))[:, None]
        L.tint((.40, .35, .31), .85 * np.exp(-(1 - fr_) / .13))
        L.cover((.55, .49, .39), .40 * groove(fr_ - .03, .035) * smoothstep(.35, .7, n2))
        stitch(L, np.abs(fr_ - .13) * .045, L.mu, depth=.0005, pitch=.0120)
        L.cover((.225, .180, .130), .72 * smoothstep(.45, 1.0, v + (n1 - .5) * .5))                   # mud of the road
        L.rough = np.clip(.90 + (n2 - .5) * .1, 0, 1)
        L.tint((.50, .46, .42), occ * .6)
    if k in ('cloak', 'rim'):
        L.fabric(WOOL, C_CLOAK, 1.5)
        L.rough = np.clip(.88 + (n2 - .5) * .1, 0, 1)
        L.col *= (1 + (n1 - .5) * .38 + (n2 - .5) * .16)[:, None]
        L.col *= 1 + (L.noise(5, 3, 12) - .5)[:, None] * np.array([.18, .0, -.10])
        L.cover((.41, .325, .345), .34 * smoothstep(.30, .95, L.n[:, 1]) + .16 * smoothstep(.58, .82, n1))              # faded shoulders
        L.tint((.45, .45, .47), occ * .55)
        q_ = L.p.astype(float) * [1, .33, 1]
        cr = np.abs(fbm(q_ * 26, 4, 23) - .5) * 2                                                     # lying creases of heavy wool
        L.h += (n2 - .5) * .0010 - .0032 * np.exp(-(cr / .10) ** 2) * smoothstep(.40, .75, L.noise(4, 2, 24))
        L.tint((.80, .78, .80), .5 * np.exp(-(cr / .08) ** 2) * smoothstep(.40, .75, L.noise(4, 2, 24)))
        stitch(L, np.abs(L.edge - .016), y + x, thread=(.50, .40, .30))
        L.h -= .0012 * groove(np.where(np.abs(L.prm[:, 0]) < .3, x, 1), .0022)                                        # centre seam
        cf_ = cloak_folds(L.prm[:, 0], L.prm[:, 1]) / .035                                         # dust and worn wool on the ridges, dark valleys
        L.tint((.40, .38, .42), np.clip(-cf_ * 1.5, 0, 1) * .85)
        L.cover((.43, .345, .345), np.clip(cf_, 0, 1) ** 2 * .22)
        if k == 'cloak':
            for cx, cy, hw, hh, tu_, col_, tex in PATCH:
                dx, dy = x - cx, y - cy
                qx, qy = dx * math.cos(tu_) + dy * math.sin(tu_), -dx * math.sin(tu_) + dy * math.cos(tu_)
                wob = .0035 * np.sin(qy * 70 + cx * 50) + .003 * np.sin(qx * 90 + cy * 40)
                d_ = np.maximum(np.abs(qx) - hw, np.abs(qy) - hh) + wob
                ins = (1 - smoothstep(-.001, .001, d_)) * (z < .02)
                c2, nn2, _ = tex.at(qx + 3, qy + 3, col_, 1.1)
                c2 = c2 * (1 + (n1 - .5) * .35 + (n2 - .5) * .15)[:, None] * (1 - .35 * groove(d_, .008))[:, None]
                L.col = lerp(L.col, c2, ins[:, None]).astype(np.float32)
                L.det = lerp(L.det, nn2, ins[:, None]).astype(np.float32)
                L.h += .0034 * ins - .0012 * groove(d_ - .001, .0030) + ins * .0010 * np.sin(qx * 150) * groove(d_, .02)
                L.tint((.35, .33, .33), groove(d_ - .002, .0040) * .75)
                along = np.where(np.abs(qx) - hw > np.abs(qy) - hh, qy, qx)                                          # big hand stitches across the border
                on = np.mod(along / .0165, 1) < .34
                th = on & (np.abs(d_ + .001) < .0075) & (z < .02)
                L.cover((.42, .37, .28), th * .85)
                L.h += .0015 * th
    if k == 'lining':
        L.fabric(LINEN, C_LINING, 1.0)
        L.col *= (.75 + .7 * (n1 - .25))[:, None]
    if k in ('cloak', 'lining', 'rim'):
        dist = (1 - L.prm[:, 1]) * 1.0
        dust = (1 - smoothstep(.02, .40, dist)) * (.45 + .9 * (n1 - .3))
        L.cover((.335, .275, .210), dust * .66)
        a_ = L.prm[:, 0]
        nx = np.interp(a_, np.linspace(-1, 1, 60), np.random.default_rng(6).uniform(0, 1, 60) ** 3)
        ragged = .006 + .060 * nx + (fbm(np.stack([a_ * 55, a_ * 0, a_ * 0], -1), 3, 35) - .4) * .030
        L.alpha = np.where(dist < ragged, 0, 1).astype(np.float32)
        L.tint((.50, .45, .42), 1 - smoothstep(0, .022, dist - ragged))
    if k == 'calyx':
        a_, v = L.prm[:, 0], L.prm[:, 1]
        sc = np.abs(np.mod(a_ * 12 + .5 * np.floor(v * 7), 1) - .5) * 2
        fr = np.mod(v * 7, 1)
        L.col = lerp(np.array([.13, .20, .085]), np.array([.36, .44, .20]), np.clip(1 - sc * .8 - fr * .3, 0, 1)[:, None]).astype(np.float32)
        L.h += .0022 * (1 - sc) * (1 - fr)
        L.cover((.60, .55, .38), (sc < .14) * (fr > .6) * .8)
        L.rough[:] = .7
    if k == 'floret':
        a_, v = L.prm[:, 0], L.prm[:, 1]
        st = fbm(np.stack([a_ * 90, v * 2, a_ * 0], -1), 2, 3)
        L.col = lerp(np.array([.80, .50, .78]), np.array([.36, .12, .42]), smoothstep(.0, .85, v)[:, None]).astype(np.float32) * (.55 + .95 * st)[:, None]
        L.alpha = np.where(v < .55 * np.abs(np.sin(a_ * 2 * math.pi * 17 + st * 3)) ** 1.5 * (.6 + .7 * st), 0, 1).astype(np.float32)
        L.h += (st - .5) * .003
        L.rough[:] = .75
    if k in ('leaf', 'stem'):
        u_, v = L.prm[:, 0] * 2 - 1, L.prm[:, 1]
        L.col = (np.array([.22, .33, .14]) * (.75 + .6 * n2)[:, None]).astype(np.float32)
        L.rough[:] = .65
        if k == 'leaf':
            wd = np.sin(math.pi * np.clip(v * .92 + .06, 0, 1)) ** .7 * (.55 + .45 * np.abs(np.sin(v * 15)))
            L.alpha = np.where(np.abs(u_) > wd, 0, 1).astype(np.float32)
            L.cover((.48, .54, .32), groove(u_, .07) * .7)
            L.h += -.001 * groove(u_, .1) + .0008 * np.sin(np.abs(u_) * 8 + v * 30)
            L.cover((.42, .40, .20), smoothstep(.65, 1, v) * .5)


SCR = scratches(1024, 1500)
SCRF = lambda L, t: sample(SCR, L.mu / t, L.mv / t)[:, 0]


def paint_gear(k, L):
    n1, n2 = L.noise(14, 4, 1), L.noise(75, 3, 2)
    wear = 1 - smoothstep(.0010, .0055, L.edge + (n2 - .5) * .005)
    occ = 1 - np.clip(L.ao, 0, 1)
    if k in ('belt', 'strap', 'pouch', 'flap', 'loop', 'grip', 'button'):
        tone = {'belt': (.215, .120, .068), 'strap': (.200, .112, .064), 'pouch': (.255, .145, .078), 'flap': (.290, .165, .088), 'loop': (.155, .086, .050), 'grip': (.120, .070, .044), 'button': (.330, .200, .110)}[k]
        L.fabric(LEATHER, tone, 1.2)
        sc = luminance(SCUFF.at(L.mu, L.mv)[0])
        sc = np.clip((sc / sc.mean() - 1) * 1.6, -.6, 1.2)
        L.rough = np.clip(.52 + (n2 - .5) * .25 + .12 * n1 - .1 * sc, .28, .9)
        L.col *= (1 + (n1 - .5) * .5 + sc * .30)[:, None]
        L.cover(np.array(tone) * 2.1 + .03, wear * .7 + .30 * smoothstep(.62, .8, n2) * smoothstep(.45, .7, n1))
        L.cover(np.array(tone) * 1.8, SCRF(L, .45) * .35)
        L.tint((.45, .42, .40), occ * .8)
        L.h += (n2 - .5) * .0008 - SCRF(L, .45) * .0002
    if k == 'wick':
        L.col = (np.array([.045, .036, .030]) * (.6 + .9 * n2)[:, None]).astype(np.float32)
        L.rough[:] = .95
    if k in ('belt', 'strap', 'flap', 'pouch'):
        stitch(L, np.abs(L.edge - .0075), L.mu + (L.mv if k == 'flap' else 0), .0007, .0095, thread=(.42, .32, .20))
    if k == 'belt':                                                                             # punched holes beside the buckle
        a_ = np.arctan2(L.p[:, 0], L.p[:, 2])
        for i in range(4):
            d_ = np.hypot((a_ - .30 - .11 * i) * .24, L.p[:, 1] - (Y_BELT - .018))
            L.tint((.12, .10, .10), 1 - smoothstep(.0030, .0045, d_))
            L.h -= .002 * (1 - smoothstep(.0028, .0050, d_))
    if k == 'grip':
        fr_ = np.mod(L.mv / .013 + L.prm[:, 0], 1)
        L.h += .0020 * (np.minimum(fr_, .25) / .25) - .0014 * groove(np.minimum(fr_, 1 - fr_), .06)
        L.tint((.45, .4, .38), groove(np.minimum(fr_, 1 - fr_), .10))
    if k == 'button':                                                                           # turned horn buttons with two holes
        L.rough = .38 + (n2 - .5) * .15
        r_n = 1 - L.prm[:, 1]
        L.tint((.55, .5, .45), groove(np.abs(r_n - .55), .08) * .8)
    if k in ('brass', 'clasp', 'lcap', 'lfoot', 'sepal'):
        L.metal[:] = 1
        base_ = np.array((.640, .455, .195))
        L.col = np.tile(base_, (len(L.h), 1)).astype(np.float32)
        s1, s2 = SCRF(L, .35), SCRF(L, .85)
        dark_ = np.clip(smoothstep(.42, .74, n1) * .45 + occ * 1.15 + (n2 - .5) * .45, 0, 1)
        L.cover(base_ * .34 * np.array([1.05, 1, .92]), dark_ * .82)                             # patina
        L.cover((.90, .72, .40), np.clip(wear * .6 + s1 * .35 + s2 * .25, 0, 1))
        green = smoothstep(.60, .80, L.noise(42, 4, 13)) * np.clip(occ * 2, .2, 1)
        L.cover((.22, .34, .26), green * .45)
        L.metal *= 1 - green * .5
        L.rough = np.clip(.34 + dark_ * .32 + (n2 - .5) * .16 - s1 * .05 + green * .2, .16, .9)
        L.h += (n1 - .5) * .0016 + (L.noise(38, 2, 9) - .5) * .0016 - (s1 + s2) * .00015
    if k == 'clasp':
        a_, v = L.prm[:, 0], L.prm[:, 1]
        L.h += .0020 * np.cos(a_ * 2 * math.pi * 8) * smoothstep(.25, .5, v) * (1 - smoothstep(.75, .95, v))
    if k == 'lcap':                                                                             # onion ribs, a ring of air holes, soot
        a_, h = np.arctan2(L.p[:, 0] - rig.J['w_lantern'][0], L.p[:, 2] - rig.J['w_lantern'][2]), L.p[:, 1] - rig.J['w_lantern'][1]
        rib = np.abs(np.cos(a_ * 8))
        k_ = smoothstep(-.090, -.105, h) * (1 - smoothstep(-.139, -.146, h))
        L.h += .0060 * rib * k_
        L.tint((.45, .40, .36), (1 - smoothstep(0, .35, rib)) * k_ * .8)
        hole = np.hypot((np.mod(a_ / (2 * math.pi) * 16 + .5, 1) - .5) * .0295, h + .1500)
        L.cover((.02, .015, .012), 1 - smoothstep(.0032, .0044, hole))
        L.metal *= smoothstep(.0032, .0044, hole)
        L.tint((.25, .22, .20), .75 * smoothstep(-.136, -.160, h) * n1 * 1.5)
        L.h -= .0014 * (groove(h + .141, .0016) + groove(h + .1185, .0014))
    if k == 'lfoot':
        a_, h = np.arctan2(L.p[:, 0] - rig.J['w_lantern'][0], L.p[:, 2] - rig.J['w_lantern'][2]), L.p[:, 1] - rig.J['w_lantern'][1]
        L.h += .0022 * np.cos(a_ * 16) * groove(h + .309, .007)
    if k == 'sepal':
        L.h += -.0022 * groove(L.prm[:, 0] - .25, .035)
    if k == 'vial':                                                                             # lamp oil in small bottles, cork on top
        s_ = L.mv
        cork = 1 - smoothstep(.0212, .0222, s_)
        lvl = smoothstep(.0385, .0405, s_)
        L.col = lerp(np.array([.42, .36, .24]), np.array([.62, .27, .035]), lvl[:, None]).astype(np.float32)
        a_ = L.prm[:, 0]
        L.col *= (.55 + .75 * np.abs(np.sin(a_ * 2 * math.pi + .9)))[:, None]
        L.cover((.90, .56, .16), groove(np.mod(a_ + .30, 1) - .5, .10) * lvl * .6)
        L.cover(np.array([.42, .30, .185]) * (.7 + .7 * n2[:, None]), cork)
        L.rough = np.where(cork > .5, .85, .12 + .10 * n1)
        L.h += (n2 - .5) * .002 * cork
        L.tint((.5, .45, .4), occ * .5)


def paint_glow(size=512):
    """Atlas of the light: left half = glass bulb, right half = flame (top) and coal (bottom). Alpha = opacity."""
    S, h2 = size, size // 2
    out = np.zeros((S, S, 4), np.float32)
    y, x = np.mgrid[0:S, 0:h2]
    u, v = (x + .5) / h2, (y + .5) / S
    per = np.stack([np.cos(u * 2 * math.pi) * 2.2, np.sin(u * 2 * math.pi) * 2.2, v * 4], -1).reshape(-1, 3)
    n1 = fbm(per, 4, 3).reshape(S, h2)
    heat = np.exp(-((v - .60) / .24) ** 2)
    soot = np.clip((1 - smoothstep(.04, .42, v + (n1 - .5) * .30)) + .7 * smoothstep(.90, 1.0, v), 0, 1)
    streak = np.exp(-((np.mod(u * 3 + .1 * v, 1) - .5) / .035) ** 2) * smoothstep(.15, .3, v) * (1 - smoothstep(.75, .9, v))
    col = lerp(np.array([.95, .30, .05]), np.array([1.0, .66, .26]), heat[..., None]) * (.30 + .95 * heat * (.75 + .5 * n1) + .25 * streak)[..., None] * (1 - .85 * soot)[..., None]
    out[:, :h2] = np.concatenate([col, np.clip(.10 + .20 * heat + .70 * soot + .10 * streak, 0, .92)[..., None]], -1)
    y, x = np.mgrid[0:h2, 0:h2]
    u, v = (x + .5) / h2 * 2 - 1, (y + .5) / h2                    # flame: v = 0 tip, 1 = wick
    nf_ = fbm(np.stack([u * 2.2, v * 3.2, u * 0], -1).reshape(-1, 3), 3, 8).reshape(h2, h2)
    bend_ = .10 * np.sin(v * 5) * (1 - v) + (nf_ - .5) * .35 * (1 - v)
    wide = .46 * np.sin(math.pi * np.clip(v, 0, 1) ** 1.55) ** .85 + .02
    d_ = np.abs(u - bend_) / wide
    body_ = 1 - smoothstep(.45, 1.0, d_)
    core = 1 - smoothstep(.10, .75, d_ + (1 - v) * .55)
    halo = np.exp(-((u / .55) ** 2 + ((v - .62) / .42) ** 2)) * .35 * (1 - smoothstep(.75, 1.0, np.abs(u))) * smoothstep(0, .12, v) * (1 - smoothstep(.92, 1, v))
    col = lerp(np.array([1.0, .30, .04]), np.array([1.0, .84, .48]), core[..., None])
    al = np.clip(np.maximum(body_ * smoothstep(0, .10, v) * (1 - smoothstep(.95, 1, v)), halo), 0, 1)
    out[:h2, h2:] = np.concatenate([col, al[..., None]], -1)
    u, v = (x + .5) / h2, (y + .5) / h2                            # coal: glowing cracks in dark crust
    per = np.stack([np.cos(u * 2 * math.pi) * 1.6, np.sin(u * 2 * math.pi) * 1.6, v * 3.2], -1).reshape(-1, 3)
    c1 = np.abs(fbm(per * 1.7, 4, 12).reshape(h2, h2) - .5) * 2
    crack = np.exp(-(c1 / .11) ** 2)
    glow = np.clip(crack + .45 * fbm(per * 1.1, 3, 22).reshape(h2, h2), 0, 1)
    out[h2:, h2:] = np.concatenate([lerp(np.array([.50, .06, .01]), np.array([1.0, .72, .30]), glow[..., None]), np.ones((h2, h2, 1))], -1)
    return out.astype(np.float32)


def glow_parts():
    """Order = drawing order: coal, flame, glass."""
    out = []

    def put(name, G, uv, wrap=False, face_out=True):
        p = grid_part(name, 'glow_ember', LT(G), wrap=wrap, uv=uv, w=rig.one(G.shape[0] * G.shape[1], 'w_lantern'))
        c = LT(V(0, FLAME, 0)[None])[0]
        if face_out and np.einsum('ij,ij->', p.nrm, p.pos - c) < 0:
            p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
        out.append(p)
    n = 9
    prof = [(.0001, -.236), (.013, -.239), (.0215, -.249), (.0225, -.262), (.0165, -.273), (.0001, -.276)]
    rr_ = np.random.default_rng(4).uniform(.86, 1.12, (6, n))
    a_ = np.linspace(0, 2 * math.pi, n, endpoint=False)
    G = np.array([[(r_ * q * math.sin(x), y_, r_ * q * math.cos(x)) for x, q in zip(a_, rr_[i])] for i, (r_, y_) in enumerate(prof)])
    uu, vv = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(.02, .98, 6))
    put('coal', G, np.stack([.505 + .49 * uu, .505 + .49 * vv], -1), True)
    for k in range(3):
        x0 = k * math.pi / 3 + .2
        d_ = V(math.sin(x0), 0, math.cos(x0))
        for back in (1, -1):
            G = np.array([[d_ * sx * .040 * back + V(0, y_, 0) for sx in (-1, 1)] for y_ in (-.170, -.264)])
            uu = np.array([[.505, .995], [.505, .995]]) if back > 0 else np.array([[.995, .505], [.995, .505]])
            put(f'flame{k}{back}', G, np.stack([uu, np.array([[.005, .005], [.495, .495]])], -1), face_out=False)
    seg = 14
    a_ = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    G = np.array([[(r_ * math.sin(x), y_, r_ * math.cos(x)) for x in a_] for r_, y_ in GLASS])
    uu, vv = np.meshgrid(np.linspace(.003, .497, seg + 1), np.linspace(.01, .99, len(GLASS)))
    put('glass', G, np.stack([uu, vv], -1), True)
    return out


# ==== put it together ==============================================================================================================================
FAST = 'fast' in sys.argv
CS, GS, SS = (1024, 1024, 1024) if FAST else (2048, 1024, 2048)
buttons = [parts.pop(k) for k in list(parts) if k.startswith('button')]
for b_ in buttons:
    b_.uv = buttons[0].uv.copy()
bj = Part.join('buttons', 'leather_brass', buttons)
bj.kind, bj.param, bj.edge = 'button', np.concatenate([b.param for b in buttons]), np.full(len(bj.pos), .02)
parts['buttons'] = bj
for pre in ('vial', 'loop'):                     # five bottles, one picture
    ps = [parts.pop(f'{pre}{i}') for i in range(5)]
    for p in ps:
        p.uv, p.param = ps[0].uv.copy(), ps[0].param
    q = Part.join(pre + 's', 'leather_brass', ps)
    q.kind, q.param, q.edge = pre, np.concatenate([p.param for p in ps]), np.full(len(q.pos), .02)
    parts[pre + 's'] = q
def pack_same(name, parts, margin, density):
    """pack_parts that keeps the places: the basic build writes them down (WORK), the ultra build lays its denser meshes into the very same ones,
    because both are drawn with the pictures of the basic file. So: build the basic figure first, then ultra."""
    f = os.path.join(WORK, f'milo_layout_{name}.json')
    pieces = [(p, int(k), np.nonzero(getattr(p, 'piece', np.zeros(len(p.pos), int)) == k)[0]) for p in parts for k in np.unique(getattr(p, 'piece', np.zeros(1, int)))]
    met = [p.uv[i].copy() for p, k, i in pieces]
    s_ = pack_parts(parts, margin, density)
    if not ULTRA:
        json.dump({f'{p.name}/{k}': [s_] + [float(x) for q in (m.min(0), m.max(0), p.uv[i].min(0), p.uv[i].max(0)) for x in q] for (p, k, i), m in zip(pieces, met)}, open(f, 'w'))
        return
    if not os.path.exists(f):
        sys.exit('build the basic figure first: its atlas layout is needed')
    lay = json.load(open(f))
    assert set(lay) == {f'{p.name}/{k}' for p, k, i in pieces}, 'other pieces than in the basic figure'
    for (p, k, i), m in zip(pieces, met):
        s_, *q = lay[f'{p.name}/{k}']
        m0, m1, u0, u1 = np.array(q).reshape(4, 2)
        if p.name not in ('vest', 'shirt', 'trousers'):      # grids of another density: border on border. Tailored pieces are the same unwrapping, only thinned out less
            m = (m - m.min(0)) / np.maximum(np.ptp(m, 0), 1e-9) * (m1 - m0) + m0
        else:
            print('layout', p.name, k, 'shift of the borders', np.abs(np.r_[m.min(0) - m0, m.max(0) - m1]).max().round(4))
        p.uv[i] = (m - m0) / np.maximum(m1 - m0, 1e-9) * (u1 - u0) + u0


CP = cloth_parts()
pack_same('cloth', CP, .003, {'cloak': 1.0, 'lining': .40, 'vest': 1.15, 'shirt': .85, 'trousers': .80, 'rimL': .5, 'rimR': .5, 'scarf': 1.05, 'putteeL': .72, 'putteeR': .72, 'thistle_c': 1.8, 'thistle_f0': 1.8, 'thistle_f1': 1.4, 'thistle_l0': 1.6, 'thistle_l1': 1.6, 'rollR': .8, 'rollL': .8, 'hem': .7, 'bandL': .8, 'bandR': .8})
GP = [p for p in parts.values() if p.material == 'leather_brass']
pack_same('gear', GP, .004, {'buttons': 1.8, 'vials': 1.8, 'loops': 1.0, 'cap': 1.5, 'foot': 1.2, 'claspL': 1.5, 'claspR': 1.5, 'buckle': 1.2, 'belt': .8, 'bandolier': .8, **{f'sepal{k}': 1.2 for k in range(5)}})

RICH = {'ultra': 'pilot/assets/ultra/milo.glb'}     # realMaterials.js puts the denser meshes in the place of the basic ones on the top tier
SKIN_EXTRA = {'metres': uv_metres(skin_parts[0]), 'eyes': [[round(float(x), 5) for x in CELLS['eye']]] * 2, 'eyeAt': [eye_at(s) for s in 'LR'], **RICH}
print('skin', SKIN_EXTRA, 'cloth', uv_metres(CP[0]), 'gear', uv_metres(GP[0]))
if 'layout' in sys.argv:
    sys.exit()
if ULTRA and 'full' not in sys.argv:             # same atlases and skeleton as the basic file: only the meshes and a finer picture of the hair
    hc_, hn_ = paint_hair()
    finish(next((x for x in sys.argv[1:] if x.endswith('.glb')), OUT), [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts), Part.join('m_cloth', 'cloth_milo', CP), Part.join('m_gear', 'leather_brass', GP)],
           {'skin': dict(roughness=.6), 'hair': dict(color=hc_, normal=hn_, roughness=.74, alphaMode='MASK', alphaCutoff=.38, doubleSided=True, quality=86, normalQuality=82, extras=HAIR_EXTRA), 'cloth_milo': dict(roughness=.9), 'leather_brass': dict(roughness=.6)})
    sys.exit()

skin_vis = np.concatenate([head_f] + list(LIMB.values()))
body_occ = (body.v, body.f[skin_vis])
tris_of = lambda ps: Part.join('x', '', list(ps))
by = {p.name: p for p in CP}


def bake_cloth():
    out, mask = np.zeros((CS, CS, 3), np.float32), np.zeros((CS, CS), bool)
    for nm, hi in (('vest', (ve_hi, ve_hf)), ('shirt', (sh_hi, sh_hf)), ('trousers', (tr_hi, tr_hf)), ('cloak', (ck_hb, ck_hf))):       # one by one: the layers lie close to each other
        nb = bake([by[nm]], hi, CS, ao=False, extrusion=.012, ray=.026)['normal']
        m = rasterize(by[nm].uv, by[nm].tris, CS, np.zeros((len(by[nm].pos), 1)), grow=.4)[1]
        out[m], mask = nb[m], mask | m
    g_ = tris_of([p for p in GP if p.kind not in ('grip', 'brass', 'lcap', 'lfoot', 'sepal')])
    ao_ = bake([p for p in CP if p.kind not in ('lining', 'rim', 'cloak')], None, CS, normal=False, ao_samples=32, ao_dist=.16, occluders=[(g_.pos, g_.tris), body_occ])['ao']
    s_ = by['scarf']                             # the cloak by itself: in the bind pose the arms stick through it
    ac = bake([by['cloak']], None, CS, normal=False, ao_samples=32, ao_dist=.16, occluders=[(s_.pos, s_.tris)])['ao']
    ao_ = np.where(rasterize(by['cloak'].uv, by['cloak'].tris, CS, np.zeros((len(by['cloak'].pos), 1)), grow=1.5)[1], ac, ao_)
    li = tris_of([p for p in CP if p.kind in ('lining', 'rim')])
    ao_ = np.where(rasterize(li.uv, li.tris, CS, np.zeros((len(li.pos), 1)), grow=1.5)[1], .55, ao_)
    return {'n': out, 'm': mask, 'ao': ao_}


def bake_gear():
    c_ = tris_of([p for p in CP if p.kind not in ('cloak', 'lining', 'rim')])
    low = [p for p in GP if p.name not in ('buttons', 'vials', 'loops')]
    for n_, k in (('buttons', 7), ('vials', 5), ('loops', 5)):               # shared pictures: bake the first copy only
        p, m = parts[n_], len(parts[n_].tris) // len(buttons if n_ == 'buttons' else range(5))
        q = Part(n_, p.material, p.pos, p.nrm, p.uv, p.tris[:m], p.w)
        low.append(q)
    return {'ao': bake(low, None, GS, normal=False, ao_samples=32, ao_dist=.10, occluders=[(c_.pos, c_.tris), body_occ])['ao']}


def bake_skin():
    left = [p for p in skin_parts if getattr(p, 'zone', '')[-1:] != 'R' and p.name not in ('eyeR', 'teethU', 'teethL', 'tongue')]
    c_, h_ = tris_of([p for p in CP if p.kind not in ('cloak', 'lining', 'rim')]), HAIR_ALL      # the cloak cuts through the arms in the bind pose
    return {'ao': bake(left, None, SS // 2, normal=False, ao_samples=48, ao_dist=.09, occluders=[(c_.pos, c_.tris), (h_.pos, h_.tris)])['ao']}


jc, jg = tris_of(CP), tris_of(GP)
bk = cached(f'milo_bake_cloth{CS}', [jc.pos, jc.uv, jc.nrm, ve_hi, sh_hi, tr_hi, ck_hb, jg.pos, 6], bake_cloth)
bg = cached(f'milo_bake_gear{GS}', [jg.pos, jg.uv, jg.nrm, jc.pos, 6], bake_gear)
sj = tris_of([p for p in skin_parts if getattr(p, 'zone', '')[-1:] != 'R'])
bs = cached(f'milo_bake_skin{SS}', [sj.pos, sj.uv, jc.pos, HAIR_ALL.pos, 5], bake_skin)


def fill_ao(a_, M, lo=.0, k=1.0):
    return lerp(1, np.clip(push_pull(blur(a_, .7)[..., None], M)[..., 0], lo, 1), k)


t0 = time.time()
A_, M_, K_, kn_ = attr_maps(CP, CS)
base_n = np.where((bk['m'] & M_)[..., None], bk['n'], np.array([.5, .5, 1], np.float32))
cc, cn_, co_, cal = compose(A_, M_, K_, kn_, paint_cloth, CS, base_n, fill_ao(bk['ao'], M_, .28), .9)
log('cloth textures', round(time.time() - t0, 1), 's')
A_, M_, K_, kn_ = attr_maps(GP, GS)
gc_, gn_, go_, _ = compose(A_, M_, K_, kn_, paint_gear, GS, None, fill_ao(bg['ao'], M_, .30), .6)
aos = np.asarray(Image.fromarray(np.clip(bs['ao'], 0, 1).astype(np.float32)).resize((SS, SS), Image.BICUBIC))
skmask = rasterize(sj.uv, sj.tris, SS, np.zeros((len(sj.pos), 1)), grow=.3)[1]
sk_tex = cached(f'milo_skin{SS}', [open(__file__).read().split('def paint_skin')[1].split('REAL = 1 / U')[0], aos, sj.uv], lambda: dict(zip('cno', paint_skin(SS, fill_ao(aos, skmask, .15, .9)))))
hc_, hn_ = paint_hair()
gl_ = paint_glow()
log('all textures', round(time.time() - t0, 1), 's')

mesh = [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts), Part.join('m_cloth', 'cloth_milo', CP), Part.join('m_gear', 'leather_brass', GP), Part.join('m_glow', 'glow_ember', glow_parts())]
if 'info' in sys.argv:
    for ps in (CP, GP):                          # overlapping islands would print one part onto another
        seen = np.zeros((1024, 1024), np.int32)
        for i, p in enumerate(ps):
            for k in np.unique(getattr(p, 'piece', np.zeros(1))):
                tr_ = p.tris if not hasattr(p, 'piece') else p.tris[(p.piece[p.tris] == k).all(1)]
                m = rasterize(p.uv, tr_, 1024, np.zeros((len(p.pos), 1)), grow=0)[1]
                hit = seen[m & (seen > 0)]
                if len(hit) > 40:
                    print('overlap', p.name, k, len(hit), 'texels with', sorted({ps[(h_ - 1) // 100].name for h_ in np.unique(hit)}))
                seen[m] = i * 100 + int(k) + 1
    for p in GP + CP + skin_parts + hair_parts + glow_parts():
        c_ = p.pos.mean(0)
        a_, b_, d_ = (p.pos[p.tris[:, i]] - c_ for i in range(3))
        print(f'{p.name:12s} {p.kind if hasattr(p, "kind") else "":10s} tris {len(p.tris):5d}  volume {np.einsum("ij,ij->i", np.cross(a_, b_), d_).sum() / 6 * 1e6:10.1f} cm3')
half_ = lambda a_, s_: np.asarray(to_img(a_).resize((s_, s_), Image.LANCZOS), np.float32) / 255
MATS = {
    'skin': dict(color=sk_tex['c'], normal=sk_tex['n'], orm=half_(sk_tex['o'], SS // 2), metallic=0, quality=90 if ULTRA else 86, normalQuality=88 if ULTRA else 80, ormQuality=84 if ULTRA else 76, extras=SKIN_EXTRA),
    'hair': dict(color=hc_, normal=hn_, roughness=.74, alphaMode='MASK', alphaCutoff=.38, doubleSided=True, quality=86, normalQuality=82, extras={**HAIR_EXTRA, **RICH}),
    'cloth_milo': dict(color=np.concatenate([cc, cal[..., None]], -1), normal=cn_, orm=half_(co_, CS // 2), alphaMode='MASK', alphaCutoff=.5, quality=91 if ULTRA else 86, normalQuality=88 if ULTRA else 80, extras={'metres': uv_metres(CP[0]), **RICH}),
    'leather_brass': dict(extras={'metres': uv_metres(GP[0]), **RICH}, color=gc_, normal=gn_, orm=half_(go_, GS // 2), quality=92, normalQuality=89),
    'glow_ember': dict(color=gl_, factor=[0, 0, 0, 1], emissive=gl_[..., :3], emissiveFactor=[1, 1, 1], emissiveStrength=2.0, roughness=.07, alphaMode='BLEND', quality=90, extras={'lamp': True})}
out = TMP + 'fast.glb' if FAST else next((x for x in sys.argv[1:] if x.endswith('.glb')), OUT)
if 'tex' in sys.argv:
    for n_, a_ in (('cloth', cc), ('gear', gc_), ('skin', sk_tex['c']), ('glow', gl_), ('clothn', cn_)):
        save_img(a_, TMP + f'tex_{n_}.png')
dims = {'height': HEIGHT, 'hipsY': float(P['hips'][1]), 'thighY': float(P['thighL'][1]), 'shinY': float(P['shinL'][1]), 'ankleY': float(P['footL'][1]), 'shoulderY': float(P['upperArmL'][1])}
dims = {k: v if k == 'height' else v * REAL for k, v in dims.items()}
CLOTH_SPEC = dict(name='cloak', cols=GC, rows=GR, closed=False, bones=[n for q in CLOTH for n in q], replaces=['cape1', 'cape2', 'cape3'], anchor='chest', stiff=2.2, bend=.45, damp=.7, drag=1.2, wind=.9, inertia=.55, thickness=.014,
                  capsules=[['thighL', 'shinL', .075, .060], ['thighR', 'shinR', .075, .060], ['shinL', 'footL', .055, .045], ['shinR', 'footR', .055, .045], ['thighL', 'thighR', .085, .085], ['hips', 'chest', .11, .12],
                            ['upperArmL', 'thighL', .095, .090], ['upperArmR', 'thighR', .095, .090], ['upperArmL', 'foreArmL', .060, .050], ['upperArmR', 'foreArmR', .060, .050]])
info = finish(out, mesh, MATS, extras={'dims': dims, 'cloth': CLOTH_SPEC})
