#!/usr/bin/env python3
"""Hilka Erzhand, the dwarf rune smith -> pilot/assets/hilka.glb.     <venv>/bin/python -I build_hilka.py [ultra] [fast|face|body|geo1|geo2] [info] [out.glb]
  fast = 1024 textures into the scratch folder, face = head only, body, geo1, geo2 = clay pictures of body, garments, armour, info = part list
  ultra = pilot/assets/ultra/hilka.glb: denser meshes and hair for the top tier, drawn with the pictures of the basic file (build that one first)

Everything is built 1.8 m tall (U = 4/3 times the real size), so that cloth, bakes and seam widths behave like for Kael, and is shrunk to
1.35 m just before writing. The proportions of a grown dwarf woman (short strong legs, broad back, thick forearms, a head of adult size:
six heads tall) come from affine transforms per MakeHuman bone, blended with the skin weights. Left and right limbs share their pictures."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *

ULTRA = 'ultra' in sys.argv
OUT = os.path.join(GAME, 'pilot/assets/ultra/hilka.glb' if ULTRA else 'pilot/assets/hilka.glb')
TMP = SCRATCH + '/hilka/'
os.makedirs(TMP, exist_ok=True)
HEIGHT, U = 1.35, 1.8 / 1.35
SOLE = .030                                      # thickness of the boot soles
sg = (lambda a, b: a) if ULTRA else (lambda a, b: b)
SIDES = (('L', 1), ('R', -1))

EX = 'expression/units/caucasian/'
FACE = {
    'head/head-square': .20, 'head/head-round': .40, 'head/head-fat-incr': .20, 'head/head-age-incr': .42, 'head/head-scale-horiz-incr': .18,
    'chin/chin-width-incr': .10, 'chin/chin-bones-incr': .12, 'chin/chin-prominent-incr': .22, 'chin/chin-height-decr': .15, 'chin/chin-cleft-incr': .25,
    'nose/nose-volume-incr': .55, 'nose/nose-point-width-incr': .65, 'nose/nose-scale-horiz-incr': .55, 'nose/nose-scale-vert-incr': .15, 'nose/nose-hump-incr': .15, 'nose/nose-scale-depth-incr': .45,
    'nose/nose-flaring-incr': .35, 'nose/nose-width2-incr': .20, 'nose/nose-base-up': .15,
    **both('cheek/@-cheek-bones-incr', .60, .65), **both('cheek/@-cheek-volume-incr', .38, .34), **both('cheek/@-cheek-trans-up', .25),
    **both('eyes/@-eye-bag-incr', .45, .5), **both('eyes/@-eye-eyefold-down', .10, .05), **both('eyes/@-eye-corner2-down', .10, .06), **both('eyes/@-eye-height2-incr', .45, .50), **both('eyes/@-eye-height1-incr', .15), **both('eyes/@-eye-scale-incr', .34),
    **both('eyes/@-eye-trans-out', .10), 'eyebrows/eyebrows-angle-up': .20, 'eyebrows/eyebrows-trans-up': .45, 'eyebrows/eyebrows-trans-backward': .20, 'forehead/forehead-scale-vert-decr': .10,
    'mouth/mouth-scale-horiz-incr': .30, 'mouth/mouth-laugh-lines-in': .75, 'mouth/mouth-dimples-in': .30, 'mouth/mouth-angles-up': .20, 'mouth/mouth-lowerlip-volume-incr': .45, 'mouth/mouth-upperlip-volume-incr': .40,
    'mouth/mouth-lowerlip-height-incr': .15, 'mouth/mouth-upperlip-height-incr': .15, 'mouth/mouth-cupidsbow-incr': .3, EX + 'mouth-corner-puller': .06, EX + 'eyebrows-left-up': .15,
    **both('ears/@-ear-scale-decr', .10), **both('ears/@-ear-wing-decr', .35), 'neck/neck-scale-horiz-incr': .25, 'neck/neck-scale-depth-incr': .25, 'neck/neck-double-incr': .30,
    'asym/asym-nose-1-l': .35, 'asym/asym-nose-3-r': .30, 'asym/asym-brown-1-r': .30, 'asym/asym-brown-2-l': .20, 'asym/asym-eye-2-r': .20,
    'asym/asym-cheek-1-r': .25, 'asym/asym-jaw-2-l': .30, 'asym/asym-mouth-1-l': .30, 'asym/asym-ear-1-l': .3, 'asym/asym-temple-1-l': .25}
SHAPE = {**macro(sex='female', old=.42, muscle=.66, weight=.80, proportions=.45), 'stomach/stomach-tone-decr': .45, 'stomach/stomach-pregnant-incr': .04, 'torso/torso-scale-horiz-incr': .30, 'torso/torso-scale-depth-incr': .35,
         'hip/hip-scale-horiz-incr': .25, **both('armslegs/@-upperarm-shoulder-muscle-incr', .4), **both('armslegs/@-lowerarm-muscle-incr', .7), **both('armslegs/@-upperarm-muscle-incr', .3),
         **both('armslegs/@-lowerleg-muscle-incr', .4), **both('armslegs/@-hand-fingers-diameter-incr', .5), **both('armslegs/@-hand-fingers-length-decr', .20), **FACE}


# ---- body and skeleton ------------------------------------------------------------------------------------------------
class Dwarf(Body):
    """Human body whose segments are scaled per bone; joints and helper geometry follow through their weights."""
    HEAD, HAND, FOOT, THIGH, SHIN, ARM = 1.13, 1.10, 1.12, .66, .68, .88
    WIDE = 1.19                                      # broader shoulders: collarbones and shoulder blades move outwards

    def __init__(self, targets):
        super().__init__(targets, 1.8)
        v, b = self.v, self.b
        j = lambda n: self.bone(n)
        T = {}                                           # bone -> (matrix, offset)
        about = lambda c, m, moved: (m, moved - m @ c)   # x -> moved + m (x - c)

        def along(d, k, side=1.0):
            d = norm(d)
            return np.eye(3) * side + np.outer(d, d) * (k - side)
        E = np.eye(3)
        for n in b.bone_names:
            T[n] = (E, V(0, 0, 0))
        for s in 'LR':
            hip, knee, ankle = j('upperleg01.' + s)[0], j('lowerleg01.' + s)[0], j('foot.' + s)[0]
            hip2 = hip * [1.06, 1, 1]
            m = along(knee - hip, self.THIGH, 1.08)
            knee2 = hip2 + m @ (knee - hip)
            m2 = along(ankle - knee, self.SHIN, 1.14)
            ankle2 = knee2 + m2 @ (ankle - knee)
            sh, el, wr = j('upperarm01.' + s)[0], j('lowerarm01.' + s)[0], j('wrist.' + s)[0]
            a = along(el - sh, self.ARM, 1.16)
            sh2 = sh * [self.WIDE, 1, 1]
            el2 = sh2 + a @ (el - sh)
            a2 = along(wr - el, self.ARM, 1.20)
            wr2 = el2 + a2 @ (wr - el)
            for n in b.bone_names:
                if not n.endswith('.' + s):
                    continue
                if n.startswith('upperleg'):
                    T[n] = about(hip, m, hip2)
                elif n.startswith('lowerleg'):
                    T[n] = about(knee, m2, knee2)
                elif n.startswith(('foot', 'toe')):
                    T[n] = about(ankle, E * self.FOOT, ankle2)
                elif n.startswith('upperarm'):
                    T[n] = about(sh, a, sh2)
                elif n.startswith('lowerarm'):
                    T[n] = about(el, a2, el2)
                elif n.startswith(('wrist', 'finger', 'metacarpal')):
                    T[n] = about(wr, E * self.HAND, wr2)
                elif n.startswith(('clavicle', 'shoulder01', 'breast')):
                    T[n] = (np.diag([self.WIDE if n[0] != 'b' else 1.10, 1, 1.04]), V(0, 0, 0))
                elif n.startswith('pelvis'):
                    T[n] = (np.diag([1.06, 1, 1]), V(0, 0, 0))
        for n in ('spine01', 'spine02', 'spine03'):      # broad back
            T[n] = (np.diag([self.WIDE * .97, 1, 1.05]), V(0, 0, 0))
        for n in ('spine04', 'spine05'):
            if n in T:
                T[n] = (np.diag([1.08, 1, 1.03]), V(0, 0, 0))
        nk, hd = j('neck01')[0], j('head')[0]
        short, wide = .95, 1.14                          # a short strong neck
        for n in ('neck01', 'neck02', 'neck03'):
            T[n] = about(nk, np.diag([wide, short, wide]), nk)
        hd2 = nk + np.diag([wide, short, wide]) @ (hd - nk)
        special = [n for n in b.bone_names if n.startswith(('head', 'jaw', 'levator', 'oculi', 'orbicularis', 'oris', 'risorius', 'special', 'temporalis', 'tongue', 'eye'))]
        for n in special:
            T[n] = about(hd, E * self.HEAD, hd2)
        M, O = np.stack([T[n][0] for n in b.bone_names]), np.stack([T[n][1] for n in b.bone_names])
        w = b.w
        self.v = np.einsum('vb,bij,vj->vi', w, M, v, optimize=True) + w @ O
        body_ = b.verts_of('body')
        lo, hi = self.v[body_, 1].min(), self.v[body_, 1].max()
        k = (1.8 - SOLE) / (hi - lo)
        self.v = (self.v - V(0, lo, 0)) * k + V(0, SOLE, 0)
        self.v[:, 2] -= (self.joint('l-upper-leg') + self.joint('r-upper-leg'))[2] / 2
        self.after = np.einsum('vb,b->v', w, np.array([T[n][0][0, 0] if n in special else 1 for n in b.bone_names])) * k      # local scale, for morph targets
        self.k = k

    def morph_delta(self, targets):
        return super().morph_delta(targets) * self.after[:, None]


bl_reset()
body = Dwarf(SHAPE)
B = body.b


def sheet(items, views, out, size=(520, 760), samples=6):
    """Clay pictures side by side."""
    im = Image.new('RGB', (size[0] * len(views), size[1]))
    for i, vw in enumerate(views):
        render(items, TMP + f'b{i}.png', vw, size, samples)
        im.paste(Image.open(TMP + f'b{i}.png').convert('RGB'), (i * size[0], 0))
    im.save(TMP + out)


if 'body' in sys.argv:
    ey = body.joint('l-eye')
    sheet([dict(v=body.v, f=body.f[body.faces()], color=(.72, .55, .46), rough=.55)], ['front', 'side', ([.0, ey[1] + .02, 1.5], [0, ey[1] - .03, 0], 16), ([.95, ey[1] + .02, 1.1], [0, ey[1] - .03, 0], 16), ([1.5, ey[1] + .02, .1], [0, ey[1] - .03, 0], 16)], 'body.jpg')
    v_ = body.v[B.verts_of('body')]
    print({n: body.joint(n).round(3).tolist() for n in ('l-upper-leg', 'l-knee', 'l-ankle', 'neck', 'head', 'l-shoulder', 'l-elbow', 'l-hand', 'l-eye')}, 'eye', ey)
    sys.exit()

FIST = [[.95, 1.35, .75], [1.0, 1.4, .8], [1.02, 1.42, .8], [1.05, 1.42, .8]]
for s_ in 'rl':
    body.v = body.pose_fingers(s_, FIST, thumb=(.15, .55, .55), thumb_in=.55)
rig = GameRig('rig-dwarf.json', body)
J, P = rig.J, rig.P
Y_BELT = J['thighL'][1] + .155                   # middle of the belt
Y_NECK = J['neck'][1]
KNEE = J['shinL'][1]
Y_HEM = KNEE + .075                              # hem of the skirt
Y_BOOT = KNEE - .050                             # top of the boots
Y_TOP = Y_NECK - .130                            # upper edge of the apron
bf = body.faces()
bc = body.v[body.f[bf]].mean(1)
tights = B.faces_of('helper-tights')
tc = body.v[body.f[tights]].mean(1)
tv, tf, _ = compact(body.v, body.f[tights])      # smooth full-body hull: collider and ray target
tn = vertex_normals(tv, tf)
hull = Surface(tv, tf)
log('joints', {k: J[k].round(3).tolist() for k in ('hips', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'foreArmL', 'handL', 'thighL', 'shinL', 'footL')}, 'k', round(body.k, 3))

# skirt panels: two joints each (hip, knee), the simple motion of the weaker tiers; pilot/src/cloth.js takes over where it runs
for s, sd in SIDES:
    for tag, face, follow, lim in (('F', 'front', .85, (-1.75, .35)), ('S', 'side', .45, (-1.5, .9)), ('B', 'back', .95, (-.25, 1.6))):
        rig.add_chain(f'skirt{tag}{s}', 'hips', [J['thigh' + s], lerp(J['thigh' + s], V(sd * .15, KNEE, 0), .55)], stiff=110, damp=13, drag=.04, sway=.012,
                      upright=True, minX=lim[0], maxX=lim[1], maxZ=.7, leg=s, face=face, follow=follow, roll={'F': .8, 'S': .9, 'B': .9}[tag], open={'F': .10, 'S': .06, 'B': 0}[tag])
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


# ---- quilted coat, above the belt ----------------------------------------------------------------------------------------
T_SLEEVE = 1.56                                  # the sleeves end under the bracers


def build_upper():
    hand = np.zeros(len(tc), bool)
    for s, sd in SIDES:
        hand |= (arm_param(tc, s)[0] > T_SLEEVE) & (np.sign(tc[:, 0]) == sd)
    sel = tights[(tc[:, 1] > Y_BELT - .035) & (tc[:, 1] < Y_NECK + .004) & ~hand]
    v, f, used = compact(body.v, body.f[sel])
    n = vertex_normals(v, f)
    side = np.where(v[:, 0] > 0, 1, -1)
    sleeve = np.zeros(len(v))
    for s, sd in SIDES:
        sleeve = np.maximum(sleeve, smoothstep(.05, .35, arm_param(v, s)[0]) * (side == sd))
    y = v[:, 1]
    chest = smoothstep(Y_BELT, Y_BELT + .2, y) * (1 - smoothstep(Y_NECK - .08, Y_NECK, y))
    v0 = smooth_mesh(v + n * lerp(.011 + .011 * chest, .019, sleeve)[:, None], f, 5, .5)      # padded: thick and calm
    bd = boundary(f, len(v))
    v0[bd & (y < Y_BELT + .05) & (np.abs(v[:, 0]) < .3), 1] = Y_BELT - .03
    hv, hf = subdivide(v0, f, 2)
    grow = lerp(.018, .050, sleeve)
    grow = np.concatenate([grow, grow[nearest(hv[len(v):], v0)[0][:, 0]]])
    pins = boundary(hf, len(hv)).astype(float)
    sim = cached('hilka_upper', [hv, grow, pins, 'a'], lambda: cloth_sim(hv, hf, [(tv + tn * .006, tf)], pins=pins, frames=22, stiff=16, bend=2.5, mass=.5, grow=grow, collide_dist=.004, thickness=.004))['v']
    sim = smooth_mesh(sim, hf, 3, .5)
    fv, ff = subdivide(sim, hf, 1)
    fn = vertex_normals(fv, ff)
    r_ = np.random.default_rng(11)
    disp = np.zeros(len(fv))
    for s, sd in SIDES:
        t, ax = arm_param(fv, s)
        L1, L2 = np.linalg.norm(J['foreArm' + s] - J['upperArm' + s]), np.linalg.norm(J['hand' + s] - J['foreArm' + s])
        along = np.where(t > 1, L1 + (t - 1) * L2, t * L1)
        hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
        inner = norm(np.cross(hinge, norm(J['hand' + s] - J['upperArm' + s])))
        q = fv - ax
        ang, R0, spec = np.arctan2(q @ hinge, q @ inner), .072, []
        for i in range(7):                                       # crook of the elbow: a few thick rolls
            spec.append((r_.normal(0, .02), L1 + r_.normal(0, .045), r_.normal(0, .3), r_.uniform(.10, .16), r_.uniform(.010, .015), r_.uniform(.005, .008), r_.normal(0, .4)))
        for i in range(9):
            spec.append((r_.uniform(-math.pi, math.pi) * R0, r_.uniform(.06, L1 + L2 * .5), r_.normal(0, .35), r_.uniform(.09, .16), r_.uniform(.010, .016), r_.uniform(.002, .0045), r_.normal(0, .4)))
        disp += folds(ang * R0, along, spec, wrap=2 * math.pi * R0) * smoothstep(.10, .35, t) * (np.sign(fv[:, 0]) == sd)
    disp += (fbm(fv * 18, 3, 5) - .5) * .004
    disp *= smoothstep(Y_BELT - .035, Y_BELT + .01, fv[:, 1])
    return fv + fn * disp[:, None], ff, sim[:len(v)], f, w_body[used]


up_hi, up_hf, up_v, up_f, up_w = build_upper()
SC = Surface(up_v, up_f)
ST = Surface(up_v, up_f[np.abs(up_v[up_f][:, :, 0]).max(1) < .30])      # trunk only


# ---- red skirt: one closed bell from the belt to the knees ------------------------------------------------------------------
NC, NR = 32, 9                                   # points around, points down
GC, GR = 14, 5                                   # joints of the simulated cloth
SK_TOP = Y_BELT + .015


def build_skirt():
    pts, meta = [], []
    zc = .004
    for r in range(NR):
        t = r / (NR - 1)
        y = lerp(SK_TOP, Y_HEM, t)
        for c in range(NC):
            a = 2 * math.pi * c / NC
            d = V(math.sin(a), 0, math.cos(a))
            reach = lambda y_: np.linalg.norm(hull.out(V(0, y_, zc), d) - V(0, y_, zc))
            hip = max(reach(q) for q in (J['thighL'][1] + .06, J['thighL'][1] + .02, J['thighL'][1] - .03))
            rad = lerp(reach(SK_TOP) + .012, hip + .022, min(1, t * 2.6)) + .055 * smoothstep(.25, 1, t)
            pts.append(V(0, y, zc) + d * rad)
            meta.append((a, t))
    v0, f = np.array(pts), grid_faces(NC, NR, True)
    if (vertex_normals(v0, f) * (v0 * [1, 0, 1])).sum() < 0:
        f = f[:, ::-1]
    hv, hf = subdivide(v0, f, 2)
    pins = smoothstep(Y_BELT - .055, Y_BELT - .02, hv[:, 1])
    cv, cf, _ = compact(body.v, body.f[tights[tc[:, 1] < Y_BELT + .06]])
    cv = cv + vertex_normals(cv, cf) * .012
    sim = cached('hilka_skirt', [hv, pins, cv, 'a'], lambda: cloth_sim(hv, hf, [(cv, cf)], pins=pins, frames=50, stiff=18, bend=3.0, mass=.5, damp=8, collide_dist=.004, thickness=.004))['v']
    sim = smooth_mesh(sim, hf, 3, .5)
    calm = smooth_mesh(sim, hf, 60, .5, fixed=boundary(hf, len(sim)))
    sim = lerp(calm, sim, .45)
    n_ = vertex_normals(sim, hf)
    if (n_ * (sim * [1, 0, 1])).sum() < 0:
        n_ = -n_
    r_, spec, R0 = np.random.default_rng(23), [], .24
    for a_ in np.linspace(-math.pi, math.pi, 13, endpoint=False):      # deep pleats of heavy cloth, uneven; calmer in front under the apron
        a_ += r_.normal(0, .09)
        k = lerp(.35, 1, smoothstep(.6, 1.1, abs(a_)))
        spec.append((a_ * R0, lerp(SK_TOP, Y_HEM, r_.uniform(.5, .72)), math.pi / 2 + r_.normal(0, .07), r_.uniform(.36, .5), r_.uniform(.016, .026), k * r_.uniform(.010, .018), r_.normal(0, .1)))
    sim = sim + n_ * (folds(np.arctan2(sim[:, 0], sim[:, 2]) * R0, sim[:, 1], spec, wrap=2 * math.pi * R0) * (1 - smoothstep(Y_BELT - .12, Y_BELT - .05, sim[:, 1])))[:, None]
    return sim, hf, sim[:len(v0)], f, np.array(meta), calm[:len(v0)]


sk_hi, sk_hf, sk_v, sk_f, sk_meta, sk_calm = build_skirt()
SK = sk_v.reshape(NR, NC, 3)
SKC = smooth_grid(sk_calm.reshape(NR, NC, 3), 3, .5, wrap=True)      # without the pleats: here lie the plates, and here sit the joints


def skirt_at(grid, ang, t):
    """Point on a grid of the skirt by angle (0 = front) and depth t; bilinear."""
    c, r = np.mod(ang / (2 * math.pi), 1) * NC, min(max(t, 0), 1) * (NR - 1)
    c0, r0 = int(c) % NC, min(int(r), NR - 2)
    fc, fr = c - int(c), r - r0
    return lerp(lerp(grid[r0, c0], grid[r0, (c0 + 1) % NC], fc), lerp(grid[r0 + 1, c0], grid[r0 + 1, (c0 + 1) % NC], fc), fr)


GRID = []
for r in range(GR):
    for c in range(GC):
        a = 2 * math.pi * (c + .5) / GC          # no column in the exact middle of the front: the plates lie on two of them
        turn = min(a, 2 * math.pi - a) / math.pi
        par = 'hips' if r == 0 else f"skirt{'F' if turn < .36 else 'S' if turn < .68 else 'B'}{'L' if a < math.pi else 'R'}{1 if r < 3 else 2}"
        GRID.append(rig.add_bone(f'skirt_{r}_{c}', par, skirt_at(SKC, a, r / (GR - 1))))


def skirt_weights(ang, t):
    """Four joints around every point; eased, so that the cloth is smooth across the lines of the grid."""
    ang, t = np.atleast_1d(np.asarray(ang, float)), np.atleast_1d(np.asarray(t, float))
    gc, gr = np.mod(ang / (2 * math.pi) * GC - .5, GC), np.clip(t, 0, 1) * (GR - 1)
    w = np.zeros((len(ang), len(rig.names)), np.float32)
    c0, r0 = np.floor(gc).astype(int), np.clip(np.floor(gr), 0, GR - 2).astype(int)
    fc, fr = smoothstep(0, 1, gc - c0), smoothstep(0, 1, gr - r0)
    first = rig.names.index(GRID[0])
    for dc, dr, k in ((0, 0, (1 - fc) * (1 - fr)), (1, 0, fc * (1 - fr)), (0, 1, (1 - fc) * fr), (1, 1, fc * fr)):
        np.add.at(w, (np.arange(len(ang)), first + (r0 + dr) * GC + (c0 + dc) % GC), k)
    return w


# ---- trousers: only what shows between hem and boots, and what a raised knee uncovers ------------------------------------------
def build_trousers():
    sel = tights[(tc[:, 1] < J['thighL'][1] - .10) & (tc[:, 1] > Y_BOOT - .05)]
    v, f, used = compact(body.v, body.f[sel])
    n = vertex_normals(v, f)
    v0 = smooth_mesh(v + n * .010, f, 2, .4)
    hv, hf = subdivide(v0, f, 2)
    an = np.arctan2(np.abs(hv[:, 0]) - J['shinL'][0], hv[:, 2] - J['shinL'][2])
    r_, spec = np.random.default_rng(6), []
    for i in range(18):
        spec.append((r_.uniform(-math.pi, math.pi) * .09, KNEE + r_.normal(.02, .06), r_.normal(0, .4), r_.uniform(.08, .16), r_.uniform(.008, .014), r_.uniform(.003, .006), r_.normal(0, .4)))
    hv = hv + vertex_normals(hv, hf) * folds(an * .09, hv[:, 1], spec, wrap=2 * math.pi * .09)[:, None]
    return hv, hf, hv[:len(v)], f, w_body[used]


tr_hi, tr_hf, tr_v, tr_f, tr_w = build_trousers()

# ---- things laid on the garments -----------------------------------------------------------------------------------------------
parts, NB = {}, len(rig.names)
W_UP = (up_v, up_f, up_w)


def add(name, material, grid, w, wrap=False, flip=None, **attr):
    """Register a grid patch; w = weights per grid point (or a bone name). flip=None: turned outwards by its volume or, given `out`, by that direction."""
    out = attr.pop('out', None)
    nr, nc = grid.shape[:2]
    if isinstance(w, str):
        w = rig.one(nr * nc, w)
    p = grid_part(name, material, grid, wrap, False, w)
    if out is not None:
        bad = np.einsum('ij,ij->', p.nrm, np.broadcast_to(out, p.nrm.shape) if np.ndim(out) == 1 else out[p.src] if hasattr(p, 'src') else out) < 0
    else:
        q_ = p.pos[p.tris] - p.pos.mean(0)
        bad = np.einsum('ij,ij', np.cross(q_[:, 0], q_[:, 1]), q_[:, 2]) < 0
    if bad:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    uv = grid_uv(grid, wrap).reshape(-1, 2)
    p.size = np.array([1e3 if wrap else uv[:, 0].max(), uv[:, 1].max()])
    p.param = p.uv / uv.max(0)
    p.edge = np.zeros(len(p.pos))
    for k, x in attr.items():
        setattr(p, k, x)
    parts[name] = p
    return p


def from_coat(grid):
    return transfer_weights(grid.reshape(-1, 3), *W_UP)


def rigid(n, at_):
    """One set of weights for a whole plate: metal does not bend."""
    return np.repeat(transfer_weights(np.asarray(at_)[None], *W_UP), n, 0)


def ring_dirs(n, a0=0.0, a1=2 * math.pi, end=False):
    a = np.linspace(a0, a1, n, endpoint=end)
    return a, np.stack([np.sin(a), np.zeros(n), np.cos(a)], 1)      # 0 = front, positive towards the left side (+X)


def soft_ring(r):
    return np.convolve(np.r_[r[-2:], r, r[:2]], [.1, .2, .4, .2, .1], 'valid')


def outward(G, c):
    N = grid_normals(G)
    return N if np.einsum('ijk,ijk->', N, G - c) > 0 else -N


# gorget: quilted standing collar with a leather binding
neck_c = lambda y: V(0, y, lerp(J['neck'][2], J['head'][2], (y - Y_NECK) / (J['head'][1] - Y_NECK)) - .004)
NK = Surface(tv, tf[(np.abs(tv[tf][:, :, 0]).max(1) < .15) & (tv[tf][:, :, 1].min(1) > Y_NECK - .13)])
a, d = ring_dirs(sg(36, 26))
fr_ = (np.cos(a) + 1) / 2
base_y = Y_NECK - .004 - .050 * fr_ ** 1.6
br = soft_ring(np.array([np.linalg.norm((NK.out(neck_c(y), q) - neck_c(y)) * [1, 0, 1]) for q, y in zip(d, base_y)]))
br = soft_ring(np.clip(br, .080, .118))
rc = soft_ring(np.array([np.linalg.norm((SC.out(neck_c(y), q) - neck_c(y)) * [1, 0, 1]) for q, y in zip(d, base_y)]))      # the coat below it
rows = [[SC.out(neck_c(y) - V(0, .045, 0), q) - q * .004 for q, y in zip(d, base_y)]]          # the lower end lies under the coat all around
for h, k, o in ((-.010, 0, .000), (.006, .10, .010), (.022, .55, .016), (.042, .95, .017), (.058, 1, .016), (.066, 1, .010), (.060, 1, .003), (.030, 1, .001)):
    rows.append([neck_c(y) * [1, 0, 1] + q * (lerp(r_, r, k) + o) + V(0, y + h * (1 + .25 * (1 - f_)), 0) for q, r_, r, y, f_ in zip(d, rc, br, base_y, fr_)])
G = np.array(rows)
G = smooth_grid(G, 1, .4, wrap=True)
add('collar', 'cloth_coat', G, transfer_weights(G.reshape(-1, 3), body.v, body.f[bf], w_body), wrap=True, kind='collar')
COLLAR = G

# ---- forge apron: leather over chest and belly, a flap down over the skirt, steel plates riveted on -------------------------------
AX = lambda y: V(0, y, .004)


def trunk_grid(ys, angs, gap, smooth=6, on=None):
    """Rows of heights, columns of angles: a calm shell that stays clear of the coat below it."""
    r0 = np.array([[np.linalg.norm((on or ST).out(AX(y), V(math.sin(x), 0, math.cos(x))) - AX(y)) for x in angs] for y in ys])
    r1 = smooth_grid(r0[..., None], smooth, .5)[..., 0]
    r1 = r1 + max((r0 - r1).max(), 0) * .9
    D_ = np.stack([np.sin(angs), 0 * angs, np.cos(angs)], 1)
    return np.array([[AX(y) + q * (r + gap) for q, r in zip(D_, rw)] for y, rw in zip(ys, r1)])


HALF = math.radians(52)
ys = np.linspace(Y_TOP, Y_BELT - .012, sg(9, 7))
G = trunk_grid(ys, np.linspace(-HALF, HALF, sg(15, 11)), .006, 2)
G[..., 1] -= (.030 * (np.linspace(-1, 1, G.shape[1]) ** 2)[None] * np.linspace(1, 0, G.shape[0])[:, None] ** 2)      # cut out towards the arms
APRON = G
S = shell(G, outward(G, V(0, Y_BELT + .2, 0)), .005, sink=.002)
add('apron', 'leather_metal', S, from_coat(S), kind='apron')
STA = Surface(np.concatenate([up_v, S.reshape(-1, 3)]), np.concatenate([up_f[np.abs(up_v[up_f][:, :, 0]).max(1) < .30], grid_faces(S.shape[1], S.shape[0]) + len(up_v)]))      # coat with its apron

PLATE = []                                       # (centre, normal, right, up, weights) of the plates that carry a rune


def plate(name, G, w, th=.0065, rune=False, kind='plate', centre=None):
    """A bent tile of steel from a calm grid: slightly domed, with a thickness."""
    nr_, nc_ = G.shape[:2]
    N = outward(G, V(0, G[..., 1].mean(), 0) if centre is None else centre)
    u_, v_ = np.meshgrid(np.linspace(-1, 1, nc_), np.linspace(-1, 1, nr_))
    G = G + N * (.0040 * (1 - np.maximum(np.abs(u_), np.abs(v_)) ** 3))[..., None]
    S = shell(G, N, th, sink=.001)
    p = add(name, 'leather_metal', S, np.repeat(w[:1], S.shape[0] * S.shape[1], 0), kind=kind)
    if rune:
        PLATE.append((name, G + N * (th + .0012), w[:1]))
    return p


PG = sg((6, 6), (4, 4))
rows_ = ((Y_TOP - .012, lerp(Y_TOP, Y_BELT, .47)), (lerp(Y_TOP, Y_BELT, .50), Y_BELT + .047))
for r, (y0, y1) in enumerate(rows_):
    for tag, a0, a1 in (('C', -18.5, 18.5), ('L', 20.5, 47), ('R', -47, -20.5)):
        G = trunk_grid(np.linspace(y0 - (.010 if tag != 'C' and r == 0 else 0), y1, PG[0]), np.radians(np.linspace(a0, a1, PG[1])), .0015 + (.003 if tag == 'C' else 0), 6, STA)
        plate(f'plate{r}{tag}', G, rigid(1, G.reshape(-1, 3).mean(0)), rune=tag == 'C')

# straps of the apron: over the shoulders, crossed on the back, down to the belt
for s, sd in SIDES:
    c0 = APRON[0, -2 if sd > 0 else 1]
    ctl = [c0 + V(0, -.05, .004), c0 + V(0, .02, 0), V(sd * .148, J['upperArm' + s][1] + .055, .02), V(sd * .120, Y_NECK - .09, -.13), V(0, lerp(Y_BELT, Y_NECK, .52), -.19), V(-sd * .13, Y_BELT + .02, -.16)]
    path = []
    for q in catmull(ctl, sg(22, 15)):
        c_ = V(sd * .07 * smoothstep(Y_BELT + .15, Y_NECK - .1, q[1]), min(q[1], Y_NECK - .20), 0)
        h_ = SC.out(c_, q - c_)
        n_ = SC.near(h_)[1]
        path.append((h_, n_))
    pp, nn = np.array([q[0] for q in path]), np.array([q[1] for q in path])
    for _ in range(2):
        pp[1:-1] = .5 * pp[1:-1] + .25 * (pp[:-2] + pp[2:])
        nn[1:-1] = norm(.5 * nn[1:-1] + .25 * (nn[:-2] + nn[2:]))
    pp = pp + nn * (.0080 if sd > 0 else .0110)
    tg = norm(np.gradient(pp, axis=0))
    sdv = norm(np.cross(tg, nn))
    G = np.array([[p_ + s_ * x + n_ * o for x, o in ((-.021, -.004), (-.0205, .0035), (.0205, .0035), (.021, -.004))] for p_, s_, n_ in zip(pp, sdv, nn)])
    G = SC.push_out(G.reshape(-1, 3), .0095).reshape(G.shape)
    G = smooth_grid(G, 1, .2)
    G[:, 1:3] += nn[:, None] * .0035
    G[:, [0, 3]] -= nn[:, None] * .010
    add('strap' + s, 'leather_metal', G, from_coat(G), kind='strap', out=np.repeat(nn, 4, 0))

# ---- belt and buckle ------------------------------------------------------------------------------------------------------------
hipsw = lambda G: rig.mix(G.shape[0] * G.shape[1], hips=np.full(G.shape[0] * G.shape[1], .8), spine=np.full(G.shape[0] * G.shape[1], .2))
a, d = ring_dirs(sg(40, 26))
rr = np.array([max(np.linalg.norm(STA.out(AX(Y_BELT + h), q) - AX(Y_BELT + h)) for h in (.03, .012, .0)) for q in d])
rr = soft_ring(soft_ring(rr)) + .009
G = np.array([[AX(Y_BELT + h - .008 * math.cos(x)) + q * (r + o) for q, r, x in zip(d, rr, a)] for h, o in ((.040, -.012), (.038, .0), (.034, .0040), (-.034, .0040), (-.038, .0), (-.040, -.012))])
add('belt', 'leather_metal', G, hipsw(G), wrap=True, kind='belt')


BELT_ = (np.r_[a, 2 * math.pi], np.r_[rr, rr[0]])


def on_belt(ang, h=0.0, out=0.0):
    k = np.interp(ang % (2 * math.pi), *BELT_)
    return V(math.sin(ang), 0, math.cos(ang)) * (k + out) + AX(Y_BELT + h - .008 * math.cos(ang))


def buckle(c, right, up, out, w, h, bar=.0045, th=.004, n=16):
    """Rounded rectangular frame."""
    path = []
    for i in range(n):
        cx, cy = math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)
        k = (abs(cx) ** 4 + abs(cy) ** 4) ** -.25
        path.append((c + right * cx * k * w / 2 + up * cy * k * h / 2, norm(right * cx * k * h + up * cy * k * w)))
    G = np.array([[p + s * x + out * y for x, y in ((-bar, 0), (-bar * .7, th), (bar * .7, th), (bar, 0))] for p, s in path])
    return np.concatenate([G, G[:1]], 0)


add('buckle', 'leather_metal', buckle(on_belt(0, 0, .006), V(1, 0, 0), V(0, 1, 0), norm(V(0, -.05, 1)), .098, .100, .0085, .0085), 'hips', kind='brass', out=V(0, 0, 1))
add('prong', 'leather_metal', np.array([[on_belt(0, h, o - .003 * abs(x) / .05) + V(x, 0, 0) for h, o in ((.0065, .008), (.004, .0165), (-.004, .0165), (-.0065, .008))] for x in np.linspace(-.046, .046, 4)]), 'hips', kind='brass', out=V(0, 0, 1))
for k_, ang_ in enumerate((-.52, .52)):          # brass mounts beside it
    c, o_ = on_belt(ang_, 0, .0042), V(math.sin(ang_), 0, math.cos(ang_))
    rt = norm(np.cross(V(0, 1, 0), o_))
    G = np.array([[c + rt * (x * z) + V(0, y * z, 0) + o_ * h for x, y in ((-.026, 0), (-.013, .024), (.013, .024), (.026, 0), (.013, -.024), (-.013, -.024))] for z, h in ((1, 0), (.94, .0045), (.55, .0062), (.001, .0085))])
    add(f'mount{k_}', 'leather_metal', G, 'hips', wrap=True, kind='brass')

# ---- flap of the apron and its plates, tassets on the hips: they ride on the cloth of the skirt ---------------------------------------


def skirt_patch(a0, a1, t0, t1, nr, nc, gap, taper=0.0):
    """Calm shell over the skirt; returns grid and the (angle, t) of its points."""
    A_, T_ = np.meshgrid(np.linspace(-1, 1, nc), np.linspace(0, 1, nr))
    ang = (a0 + a1) / 2 + A_ * (a1 - a0) / 2 * (1 - taper * T_)
    tt = lerp(t0, t1, T_)
    base = np.array([[skirt_at(SKC, x, t) for x, t in zip(*q)] for q in zip(ang, tt)])
    out_ = norm(base * [1, 0, 1])
    over = np.array([[np.dot(skirt_at(SK, x, t) - b, o) for x, t, b, o in zip(*q)] for q in zip(ang, tt, base, out_)])
    N = outward(base, V(0, base[..., 1].mean(), 0))
    return smooth_grid(base + N * (gap + max(over.max(), 0) * .85), 1, .4), ang, tt


G, ang, tt = skirt_patch(-.66, .66, .07, .80, sg(8, 6), sg(13, 9), .010)
S = shell(G, outward(G, V(0, G[..., 1].mean(), 0)), .005, sink=.002)
pad = lambda q: np.pad(q, 1, mode='edge').ravel()
add('flap', 'leather_metal', S, skirt_weights(pad(ang), pad(tt)) if S.shape[0] == G.shape[0] + 2 else transfer_weights(S.reshape(-1, 3), sk_calm, sk_f, skirt_weights(sk_meta[:, 0], sk_meta[:, 1])), kind='apron')
for r, (t0, t1) in enumerate(((.13, .435), (.455, .765))):
    for tag, a0, a1 in (('C', -.20, .20), ('L', .225, .60), ('R', -.60, -.225)):
        G, ang, tt = skirt_patch(a0, a1, t0, t1, PG[0], PG[1], .0175 + (.002 if tag == 'C' else 0) - .001 * r)
        plate(f'plate{r + 2}{tag}', G, skirt_weights([(a0 + a1) / 2], [(t0 + t1) / 2]), rune=tag == 'C')
for s, sd in SIDES:                              # tassets: two lames each
    for k, (t0, t1, gap) in enumerate(((.10, .44, .016), (.38, .72, .010))):
        G, ang, tt = skirt_patch(sd * 1.62 - .40, sd * 1.62 + .40, t0, t1, PG[0], PG[1] + 1, gap, .08)
        plate(f'tasset{k}{s}', G, skirt_weights([sd * 1.62], [(t0 + t1) / 2 - .06]), .0060, kind='lame')

# ---- arms: bracers, pauldrons (built on the left, mirrored; the right shoulder carries one lame more and a rune) ------------------------


def mirror(p, name):
    """Mirrored copy of a part (x -> -x, left bones -> right bones), sharing its UVs."""
    q = Part(name, p.material, p.pos * [-1, 1, 1], p.nrm * [-1, 1, 1], p.uv.copy(), p.tris[:, ::-1], p.w.copy())
    q.w = np.pad(q.w, ((0, 0), (0, len(rig.names) - q.w.shape[1])))[:, SWAP()]
    for k in ('kind', 'param', 'edge', 'size', 'metric'):
        if hasattr(p, k):
            setattr(q, k, getattr(p, k))
    q.twin = p.name
    parts[name] = q
    return q


def SWAP():
    other = lambda n: n[:-1] + {'L': 'R', 'R': 'L'}[n[-1]] if n[-1] in 'LR' and n[:-1] + {'L': 'R', 'R': 'L'}[n[-1]] in rig.names else n
    return [rig.names.index(other(n)) for n in rig.names]


def arm_ring(s, t, n, surf, gap):
    """Closed ring around the arm at arm_param t (1..2 forearm)."""
    a0, b0, c0 = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
    p, ax = (lerp(b0, c0, t - 1), norm(c0 - b0)) if t >= 1 else (lerp(a0, b0, t), norm(b0 - a0))
    fr = frame(ax, -body.palm_normal(s.lower()))
    q = np.array([fr[:, 1] * math.cos(x) + fr[:, 2] * math.sin(x) for x in np.linspace(0, 2 * math.pi, n, endpoint=False)])
    r = soft_ring(np.array([np.linalg.norm(surf.out(p, x, .16, default=p + x * .05) - p) for x in q]))
    r = np.minimum(r, np.median(r) * 1.25)
    return p + q * (r + gap)[:, None], q, p


def arm_weights(G, s):
    w = rig.one(G.shape[0] * G.shape[1], 'foreArm' + s)
    rig.split_twist(w, G.reshape(-1, 3))
    return w


SKB = Surface(body.v, body.f[bf])
n = sg(20, 14)
G = []
for t, g in ((1.36, .014), (1.355, .023), (1.385, .0245), (1.42, .020), (1.56, .0185), (1.70, .0165), (1.84, .0140), (1.92, .0150), (1.95, .0175), (1.965, .0165), (1.955, .007)):
    P_, q, c = arm_ring('L', t, n, hull, g)
    m = np.linalg.norm(P_ - c, axis=1)
    G.append(c + q * lerp(m, np.full(n, m.mean()), .45)[:, None])
BRACER = np.array(G)
add('bracerL', 'leather_metal', BRACER, arm_weights(BRACER, 'L'), wrap=True, kind='bracer')
SIDES_UP = {}


def lame(name, s, s0, s1, gap0, gap1, span, nr, bulge=.0, nc=None):
    """One bent plate of a pauldron, laid over the shoulder from s0 to s1 along the upper arm."""
    nc = nc or sg(13, 9)
    a_, b_ = J['upperArm' + s], J['foreArm' + s]
    axis = norm(b_ - a_)
    crown = norm(V(0, 1, 0) - axis * axis[1])
    front = norm(np.cross(axis, crown))
    front = front if front[2] > 0 else -front
    G = []
    for i in range(nr):
        k = i / (nr - 1)
        c = a_ + axis * lerp(s0, s1, k) - crown * .012
        D_ = np.array([norm(crown * math.cos(x) + front * math.sin(x)) for x in np.linspace(-span, span, nc)])
        r = np.array([np.linalg.norm(SC.out(c, q, .35) - c) for q in D_])
        for _ in range(3):
            r = np.convolve(np.r_[2 * r[0] - r[1], r, 2 * r[-1] - r[-2]], [.25, .5, .25], 'valid')
        G.append(c + D_ * (r + lerp(gap0, gap1, k) + bulge * math.sin(math.pi * k))[:, None])
    G = smooth_grid(np.array(G), 4, .5)
    N = outward(G, a_ + axis * (s0 + s1) / 2)
    S = shell(G, N, .0050, sink=.0)
    wv = from_coat(S)                            # follows the sleeve below it, but as one piece
    wv = .35 * wv + .65 * wv.mean(0)
    add(name, 'leather_metal', S, wv, kind='pauldron')
    SIDES_UP[name] = (G, N, wv.mean(0))


for s, big in (('R', 1), ('L', 0)):
    k = 1.0 + .10 * big
    if big:
        lame('lame3' + s, s, .150, .215, .013, .0145, 1.25, 3)
    lame('lame2' + s, s, .098, .168, .018, .0185, 1.35, 3)
    lame('lame1' + s, s, .045, .118, .0245, .0245, 1.42 * k, 3)
    lame('cap' + s, s, -.075, .066, .015, .0320 + .004 * big, 1.46 * k, sg(8, 6), bulge=.008 * k)

# ---- legs: boots with a red cuff, greaves with knee cops (left leg, mirrored) ----------------------------------------------------------------


def build_boot():
    sel = tights[(tc[:, 1] < Y_BOOT) & (tc[:, 0] > 0)]
    v, f, used = compact(body.v, body.f[sel])
    bd, n = boundary(f, len(v)), vertex_normals(v, f)
    y = v[:, 1]
    foot = 1 - smoothstep(SOLE + .10, SOLE + .17, y)
    v0 = v + n * (.012 + .005 * foot)[:, None]
    v0 = lerp(v0, smooth_mesh(v0, f, 14, .5, fixed=bd), (foot * .9)[:, None])
    toe = v[:, 2].max()
    fz = smoothstep(J['footL'][2] + .02, toe, v0[:, 2]) * foot
    v0[:, 1] = np.where(v0[:, 1] < SOLE + .012, SOLE + .001, v0[:, 1] + .014 * fz)          # a high round toe cap
    v0[bd, 1] = Y_BOOT + .004
    hv, hf = subdivide(v0, f, 3)
    hn = vertex_normals(hv, hf)
    ang = np.arctan2(hv[:, 0] - np.interp(hv[:, 1], [J['footL'][1], KNEE], [J['footL'][0], J['shinL'][0]]), hv[:, 2] - .02)
    r_, sp = np.random.default_rng(4), []
    for i in range(12):
        sp.append((r_.uniform(-math.pi, math.pi) * .065, SOLE + .115 + r_.uniform(0, .07), r_.normal(0, .28), r_.uniform(.09, .16), r_.uniform(.007, .011), r_.uniform(.003, .006), r_.normal(0, .5)))
    h = folds(ang * .065, hv[:, 1], sp, wrap=2 * math.pi * .065) * smoothstep(SOLE + .08, SOLE + .115, hv[:, 1])
    bend = np.exp(-((hv[:, 2] - (toe - .10)) / .014) ** 2) + .7 * np.exp(-((hv[:, 2] - (toe - .13)) / .010) ** 2)
    h += -.0024 * bend * smoothstep(SOLE + .02, SOLE + .05, hv[:, 1]) * (hv[:, 1] < SOLE + .12) + (fbm(hv * 40, 3, 2) - .5) * .0016
    return hv + hn * h[:, None], hf, v0, f, w_body[used]


bo_hi, bo_hf, bo_v, bo_f, bo_w = build_boot()
SB = Surface(bo_v, bo_f)
leg_c = lambda y: V(np.interp(y, [J['footL'][1], KNEE], [J['footL'][0], J['shinL'][0]]), y, np.interp(y, [J['footL'][1], KNEE], [J['footL'][2] - .005, J['shinL'][2]]))
ws = lambda G: transfer_weights(G.reshape(-1, 3), bo_v, bo_f, bo_w)


def leg_ring(y, n, gap):
    c = leg_c(y)
    an = np.linspace(0, 2 * math.pi, n, endpoint=False)
    d_ = np.stack([np.sin(an), 0 * an, np.cos(an)], 1)
    r = soft_ring(np.array([np.linalg.norm(SB.out(c, q, .25) - c) for q in d_]))
    return c + d_ * (r + gap)[:, None]


n = sg(20, 14)
top = Y_BOOT - .012
G = np.array([leg_ring(min(y, top), n, g) + V(0, y - min(y, top), 0) for y, g in ((top - .02, -.004), (top + .016, .001), (top + .022, .009), (top + .014, .014), (top - .045, .013), (top - .082, .011), (top - .085, .007), (top - .080, .001))])
add('bootcuffL', 'leather_metal', G, 'shinL', wrap=True, kind='bootcuff')
for k, y_ in enumerate((.300, .225)):             # straps of the greave run around the calf
    G = np.array([leg_ring(y_ + h, sg(18, 14), g) for h, g in ((.013, .001), (.011, .006), (-.011, .006), (-.013, .001))])
    add(f'greavestrap{k}L', 'leather_metal', G, 'shinL', wrap=True, kind='strap')
Y_G = (SOLE + .118, KNEE - .035)                  # greave: from the instep to below the knee


def shin_grid(ys, half, gap, smooth, centre=leg_c, surf=None):
    G, surf = [], surf or SB
    for y, hf_ in zip(ys, half):
        c = centre(min(y, top))
        G.append([(lambda q: surf.out(c, q, .25) + q * gap + V(0, y - min(y, top), 0))(V(math.sin(x + .10), 0, math.cos(x + .10))) for x in np.linspace(-hf_, hf_, sg(11, 7))])
    return smooth_grid(np.array(G), smooth, .5)


ys = np.linspace(Y_G[1], Y_G[0], sg(9, 6))
G = shin_grid(ys, np.interp(np.linspace(0, 1, len(ys)), [0, .5, 1], [1.05, 1.18, .95]), .0225, 4)
G[..., 2] += .010 * np.exp(-(np.linspace(-1, 1, G.shape[1]) / .30) ** 2)[None]                 # ridge along the shin
N = outward(G, leg_c(G[..., 1].mean()))
S = shell(G, N, .0055, sink=.001)
GREAVE = (G, N)
add('greaveL', 'leather_metal', S, 'shinL', kind='pauldron')
kc = V(J['shinL'][0], KNEE + .012, J['shinL'][2])  # knee cop: a dome with a fluted wing on the outside
KS_ = Surface(np.concatenate([tr_v]), tr_f)
G = []
for v_ in np.linspace(-1, 1, sg(8, 6)):
    row = []
    for u_ in np.linspace(-1, 1, sg(9, 7)):
        q = norm(V(math.sin(u_ * 1.15 + .08), .62 * v_, math.cos(u_ * 1.15 + .08)))
        row.append(kc + q * (np.linalg.norm(KS_.out(kc, q, .25) - kc) + .016 + .014 * (1 - u_ * u_) * (1 - v_ * v_)))
    G.append(row)
G = smooth_grid(np.array(G)[::-1], 3, .5)
N = outward(G, kc)
S = shell(G, N, .0055, sink=.001)
kw = rig.mix(1, thighL=np.array([.5]), shinL=np.array([.5]))
add('kneeL', 'leather_metal', S, np.repeat(kw, S.shape[0] * S.shape[1], 0), kind='pauldron')
c0, tilt = J['footL'] + V(0, -.014, .016), norm(V(0, .72, .70))
fr = frame(tilt, V(1, 0, 0))
G = smooth_grid(np.array([[SB.out(c0 + tilt * h, fr[:, 1] * math.cos(x) + fr[:, 2] * math.sin(x), .25) + (fr[:, 1] * math.cos(x) + fr[:, 2] * math.sin(x)) * g for x in np.linspace(0, 2 * math.pi, 16, endpoint=False)]
                          for h, g in ((.015, .001), (.013, .006), (-.013, .006), (-.015, .001))]), 1, .3, wrap=True)
G[..., 1] = np.maximum(G[..., 1], SOLE * .7)
add('instepL', 'leather_metal', G, ws(G), wrap=True, kind='strap')

low = bo_v[bo_v[:, 1] < SOLE + .03][:, [0, 2]]
cen, an = low.mean(0), np.linspace(0, 2 * math.pi, sg(22, 16), endpoint=False)
sup = np.array([(low @ [math.sin(x), math.cos(x)]).max() for x in an])          # support function -> convex outline
out2 = np.array([np.linalg.solve(np.array([[math.sin(x), math.cos(x)], [math.sin(x2), math.cos(x2)]]), [sup[i], sup[(i + 1) % len(an)]]) for i, (x, x2) in enumerate(zip(an, np.roll(an, -1)))])
zs = (out2[:, 1] - out2[:, 1].min()) / np.ptp(out2[:, 1])
out2[:, 0] = cen[0] + (out2[:, 0] - cen[0]) * (1 - .10 * np.exp(-((zs - .42) / .16) ** 2))
bot = .010 * np.exp(-((zs - .45) / .13) ** 2)
ring = lambda g, y: (lambda q: np.stack([q[:, 0], np.broadcast_to(y, len(q)), q[:, 1]], 1))(out2 + norm(out2 - cen) * g)
G = np.array([ring(-.006, SOLE + .010), ring(.0055, SOLE + .008), ring(.0065, SOLE * .55 + bot * .4), ring(.0030, bot), ring(-.02, bot + .0005), np.repeat(V(cen[0], .003, cen[1])[None], len(out2), 0)])
add('soleL', 'leather_metal', G, 'footL', wrap=True, kind='sole')


# ---- axe -------------------------------------------------------------------------------------------------------------------------------
def finger_line(s, fi, seg):
    """Bone line of a finger segment after the hand has been posed."""
    name = f'finger{fi}-{seg}.{s}'
    h, t = body.bone(name)
    M = body.finger_mats[name]
    return (M @ np.r_[h, 1])[:3], (M @ np.r_[t, 1])[:3], M[:3, :3]


def fist(s):
    f1, f2, f3 = ([finger_line(s, i, k) for i in (2, 3, 4, 5)] for k in (1, 2, 3))
    return np.array([(a_[0] + a_[1] + b_[1] + c_[1]) / 4 for a_, b_, c_ in zip(f1, f2, f3)])


def quat_axes(q):
    x, y, z, w = q
    R_ = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    return R_[:, 0], R_[:, 1], R_[:, 2]


rig.R['handR'] = rot_axis(V(1, 0, 0), math.radians(13)) @ rig.R['handR']        # the haft lies diagonally in a real fist
rig._place()
tun = fist('R')
src = {b['name']: np.array(b['pos']) for b in rig.src['bones']}
rig.add_bone_rest('w_axe', 'handR', rig.to_rest('handR', tun.mean(0)))
rig.R['w_axe'] = rig.R['handR']
rig._place()
Ax, Ay, Az = quat_axes(rig.src['weapons']['axe']['quat'])      # sideways, along the haft, towards the edge (rest pose)
grip_a = norm(rig.R['handR'] @ (tun[0] - tun[3]))
log('axe: haft', Ay.round(2), 'edge', Az.round(2), 'fist', grip_a.round(2), 'angle', round(math.degrees(math.acos(abs(np.dot(Ay, grip_a)))), 1))
WA = P['w_axe']
axe_at = lambda y, z=0.0, x=0.0: WA + (Ay * y + Az * z + Ax * x) * U        # y, z, x in metres of the finished file


def weapon(name, G, bone, kind, wrap=True, **kw):
    add(name, 'leather_metal', rig.to_bind(bone, np.array(G)), bone, wrap=wrap, kind=kind, **kw)


HY, TOPA = .455, .545
ns = sg(12, 8)
circ = np.linspace(0, 2 * math.pi, ns, endpoint=False)
G = [[axe_at(y, r * 1.18 * math.cos(x), r * .86 * math.sin(x)) for x in circ] for y, r in ((-.262, .0185), (-.12, .0165), (.0, .0170), (.14, .0160), (.30, .0165), (.505, .0170))]
weapon('haft', G, 'w_axe', 'haft')
G = [[axe_at(y, r * 1.18 * math.cos(x), r * .86 * math.sin(x)) for x in circ] for y, r in ((-.092, .0172), (-.090, .0205), (.078, .0200), (.080, .0168))]
weapon('axegrip', G, 'w_axe', 'grip')
G = [[axe_at(y, r * 1.1 * math.cos(x), r * .92 * math.sin(x)) for x in circ] for y, r in ((-.246, .0185), (-.248, .0225), (-.258, .0240), (-.272, .0225), (-.281, .0140), (-.284, .0004))]
weapon('axepommel', G, 'w_axe', 'brass')
G = [[axe_at(y, r * 1.1 * math.cos(x), r * .92 * math.sin(x)) for x in circ] for y, r in ((.497, .0175), (.500, .0215), (.512, .0215), (.518, .0165), (.528, .0145), (.540, .0080), (.545, .0003))]
weapon('axecap', G, 'w_axe', 'brass')
for k_, y_ in enumerate((.365, .115)):
    G = [[axe_at(y_ + h, r * 1.18 * math.cos(x), r * .9 * math.sin(x)) for x in circ] for h, r in ((-.009, .0165), (-.007, .0200), (.007, .0200), (.009, .0165))]
    weapon(f'axering{k_}', G, 'w_axe', 'brass')
SECT = [(1, 0), (.62, 1), (0, 1), (-.62, 1), (-1, 0), (-.62, -1), (0, -1), (.62, -1)]      # octagon: flat cheeks, bevelled rims
# z (towards the edge), upper end, lower end, half thickness, bulge of the edge
HEAD_ = [(-.078, .0000, -.0001, .0001, 0), (-.078, .027, -.027, .0135, 0), (-.060, .030, -.030, .0145, 0), (-.040, .024, -.026, .0165, 0), (-.020, .037, -.044, .0225, 0), (.020, .038, -.046, .0215, 0),
         (.042, .034, -.041, .0130, 0), (.070, .038, -.052, .0085, 0), (.100, .050, -.086, .0066, .002), (.135, .070, -.136, .0052, .006), (.165, .090, -.168, .0040, .011), (.188, .104, -.186, .0026, .015), (.200, .112, -.193, .0003, .017)]
if not ULTRA:
    HEAD_ = [q for i, q in enumerate(HEAD_) if i not in (2, 9)]
G = []
for z, up_, lo_, th, bulge in HEAD_:
    m, h = (up_ + lo_) / 2, (up_ - lo_) / 2
    G.append([axe_at(HY + m + h * a_, z + bulge * (1 - a_ * a_) * 1.6, th * b_) for a_, b_ in SECT])
G = np.array(G)
weapon('axehead', G, 'w_axe', 'blade')
AXE_FACE = {}
for sd in (1, -1):                               # where the runes lie on the cheeks: from the socket to the edge
    AXE_FACE[sd] = np.array([[axe_at(HY + lerp(lo_, up_, v_), z, sd * (th + .0009)) for z, up_, lo_, th in ((.050, .030, -.040, .0118), (.080, .036, -.062, .0078), (.112, .050, -.096, .0060), (.145, .066, -.132, .0048))] for v_ in (.92, .5, .08)])

# ---- round shield -------------------------------------------------------------------------------------------------------------------------
rel = src['w_shield_round'] - src['foreArmL']
kf = np.linalg.norm(P['handL'] - P['foreArmL']) / np.linalg.norm(src['handL'] - src['foreArmL'])
rig.add_bone_rest('w_shield_round', 'foreArmL', P['foreArmL'] + V(rel[0] * U + .012, rel[1] * kf, rel[2]))
rig.R['w_shield_round'] = rig.R['foreArmL']
rig._place()
WS = P['w_shield_round']
Sx, Sy, Sz = quat_axes(rig.src['weapons']['shield_round']['quat'])          # right, up, outwards
RS = .31
sh_at = lambda r, x, z: WS + (Sx * r * math.sin(x) + Sy * r * math.cos(x) + Sz * z) * U
nsh = sg(36, 26)
an = np.linspace(0, 2 * math.pi, nsh, endpoint=False)
bow = lambda r: .034 * (1 - (r / RS) ** 2) + .010                            # lightly domed
prof = [(.0002, bow(0)), (.075, bow(.075)), (.115, bow(.115)), (.160, bow(.16)), (.205, bow(.205)), (.245, bow(.245)), (.272, bow(.272))]
weapon('shieldface', [[sh_at(r, x, z) for x in an] for r, z in prof][1:], 'w_shield_round', 'shieldwood')
weapon('shieldrim', [[sh_at(r, x, z) for x in an] for r, z in sg(((.268, .0165), (.270, .0215), (.278, .0225), (.300, .0175), (.310, .0115), (.312, .0040), (.308, -.0030), (.296, -.0050), (.280, -.0010)), ((.268, .0165), (.274, .0225), (.300, .0175), (.312, .0050), (.303, -.0045), (.280, -.0010)))], 'w_shield_round', 'rim')
weapon('shieldback', [[sh_at(r, x, z) for x in an] for r, z in ((.282, -.0005), (.20, bow(.20) - .014), (.10, bow(.10) - .014), (.0002, bow(0) - .014))], 'w_shield_round', 'shieldback', out=-rig.R['w_shield_round'].T @ Sz)
nb = sg(24, 16)
ab = np.linspace(0, 2 * math.pi, nb, endpoint=False)
weapon('shieldboss', [[sh_at(r, x, z) for x in ab] for r, z in sg(((.098, .0405), (.097, .0445), (.092, .0465), (.074, .0480), (.071, .0520), (.066, .0660), (.052, .0800), (.030, .0890), (.010, .0920), (.0002, .0925)), ((.098, .0405), (.094, .0460), (.074, .0480), (.069, .0600), (.053, .0795), (.028, .0893), (.0002, .0925)))], 'w_shield_round', 'boss')
for k_, (y0, y1) in enumerate(((.055, .100), (-.105, -.060))):                 # two straps for the arm on the back
    G = [[WS + (Sx * x + Sy * y + Sz * z) * U for y, z_ in ((y0, 0), (y0, -.004), (y1, -.004), (y1, 0)) for z in (z_ + zz,)] for x, zz in ((-.075, .030), (-.066, .004), (-.050, -.050), (0, -.066), (.050, -.050), (.066, .004), (.075, .030))]
    add(f'shieldstrap{k_}', 'leather_metal', rig.to_bind('w_shield_round', np.array(G)), 'w_shield_round', kind='strap')

for n_ in ('bracerL', 'bootcuffL', 'greavestrap0L', 'greavestrap1L', 'greaveL', 'kneeL', 'instepL', 'soleL'):
    mirror(parts[n_], n_[:-1] + 'R')

# ---- sockets ---------------------------------------------------------------------------------------------------------------------------------
rig.socket('weaponTip', 'w_axe', axe_at(HY, .17))
rig.socket('handR', 'handR', P['w_axe'], rig.rig_socket_rot('handR'))
rig.socket('handL', 'handL', P['handL'] + (P['w_axe'] - P['handR']) * [-1, 1, 1], rig.rig_socket_rot('handL'))
rest_of = lambda bone, p: rig.to_rest(bone, p)
rig.socket('chest', 'chest', rest_of('chest', STA.out(J['chest'] + V(0, .02, 0), V(0, 0, 1)) + V(0, 0, .03)))
rig.socket('back', 'chest', rest_of('chest', SC.out(J['chest'] + V(0, .05, 0), V(0, 0, -1)) - V(0, 0, .030)), rig.rig_socket_rot('back'))
for n_, b_ in (('armL', 'foreArmL'), ('armR', 'foreArmR')):
    o_ = next(q for q in rig.src['sockets'] if q['name'] == n_)
    rig.socket(n_, b_, P[b_] + (np.array(o_['pos']) - src[b_]) * [U, kf, U], o_['rot'])
for n_, sd in (('hipL', 1), ('hipR', -1)):
    rig.socket(n_, 'hips', rest_of('hips', on_belt(sd * math.pi / 2, -.03, .02)))
rig.socket('lantern', 'lanternPivot', P['lanternPivot'] + (np.array(next(q for q in rig.src['sockets'] if q['name'] == 'lantern')['pos']) - src['lanternPivot']) * U)
top_y = body.v[B.verts_of('body'), 1].max()
rig.socket('head', 'head', V(0, top_y + P['head'][1] - J['head'][1] + .03, J['head'][2] - .02))

# ---- head, mouth, neck, hands, eyes ----------------------------------------------------------------------------------------------------------
EYE = (body.joint('l-eye') + body.joint('r-eye')) / 2
EY = EYE[1]
HS = abs(body.joint('l-eye')[0]) / .0335         # size of this head against a normal one; face measures below are given for a normal head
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
        for z in q[1:]:
            par[find(z)] = find(q[0])
    return np.array([find(q[0]) for q in fuv])


_isl = uv_islands(B.fuv[bf], len(B.uv))           # islands of the MakeHuman layout, told apart by their number of faces
_n = np.array([(_isl == i).sum() for i in _isl])
is_face, is_mouth, is_hand, is_trunk = (_n == k for k in (3116, 398, 1598, 3938))
head_f, mouth_f = bf[is_face], bf[is_mouth]
hand_f = {s: bf[is_hand & (np.sign(bc[:, 0]) == sd)] for s, sd in SIDES}
NECK_F = bf[is_trunk & (np.abs(bc[:, 0]) < .13) & (bc[:, 1] > Y_NECK + lerp(.022, -.045, smoothstep(.0, .06, bc[:, 2])))]
hv_all = vertex_normals(body.v, body.f[bf])
MORPH = {'blink': {EX + 'eye-left-closure': 1, EX + 'eye-right-closure': 1}, 'browUp': {EX + 'eyebrows-left-up': .40, EX + 'eyebrows-right-up': .45, EX + 'eyebrows-left-inner-up': .70, EX + 'eyebrows-right-inner-up': .75},      # the inner ends rise most: lifting the outer ones alone looks angry
         'browDown': {EX + 'eyebrows-left-down': 1, EX + 'eyebrows-right-down': .9}, 'smile': {EX + 'mouth-corner-puller': .9, EX + 'mouth-elevation': .25},
         'mouthOpen': {EX + 'mouth-open': .66, EX + 'mouth-part-later': .15}, 'mouthWide': {EX + 'mouth-retraction': .75, EX + 'mouth-part-later': .55, EX + 'mouth-open': .10},
         'mouthRound': {EX + 'mouth-pursing': .75, EX + 'mouth-protusion': .45, EX + 'mouth-open': .34},
         'fear': {EX + 'eyebrows-left-inner-up': .8, EX + 'eyebrows-right-inner-up': .95, EX + 'eyebrows-left-up': .3, EX + 'eyebrows-right-up': .25,
                  EX + 'eye-left-opened-up': .75, EX + 'eye-right-opened-up': .8, EX + 'mouth-depression-retraction': .5, EX + 'mouth-open': .14, EX + 'neck-platysma': .4}}
DELTA = {k: body.morph_delta(t) for k, t in MORPH.items()}
DELTA['blink'] += V(0, 0, .0016 * HS) * smoothstep(.001, .006, np.linalg.norm(DELTA['blink'], axis=1))[:, None]     # closed lids clear the cornea


def warp_table(focus, share, lo, hi, soft=.03):
    """Monotone 0..1 map of [lo, hi] that spends `share` of the length on the focus interval."""
    x = np.linspace(lo, hi, 600)
    a_, b_ = focus
    k = smoothstep(a_ - soft, a_ + soft, x) * (1 - smoothstep(b_ - soft, b_ + soft, x))
    c = np.cumsum(lerp((1 - share) / max(hi - lo - (b_ - a_), 1e-6), share / (b_ - a_), k))
    c = (c - c[0]) / (c[-1] - c[0])
    return lambda q: np.interp(q, x, c)


uv_h = B.uv[B.fuv[head_f]].reshape(-1, 2)
hl, hh = uv_h.min(0), uv_h.max(0)
WX, WY = warp_table((.405, .63), .58, hl[1], hh[1]), warp_table((.735, .975), .72, hl[0], hh[0])
CELLS = {'head': (.004, .004, .992, .738), 'hand': (.004, .752, .300, .244), 'neck': (.312, .752, .200, .244), 'mouth': (.520, .752, .120, .110), 'eye': (.802, .752, .194, .194)}
TCELL, GCELL = (.520, .870, .130, .062), (.660, .870, .130, .062)
box_of = lambda f: (B.uv[B.fuv[f]].reshape(-1, 2).min(0), B.uv[B.fuv[f]].reshape(-1, 2).max(0))
BOX = {'hand': box_of(hand_f['L']), 'mouth': box_of(mouth_f), 'neck': box_of(NECK_F)}


def skin_uv(uv, zone, right=False):
    if zone == 'head':
        q = np.stack([WX(uv[:, 1]), WY(uv[:, 0])], 1)
    else:
        uv = np.stack([1.124 - uv[:, 0], uv[:, 1]], 1) if right else uv
        q = np.clip((uv - BOX[zone][0]) / (BOX[zone][1] - BOX[zone][0]), 0, 1)
    x, y, w, h = CELLS[zone]
    return q * [w, h] + [x, y]


log('eye', EYE.round(3), 'head scale', HS.round(3), 'faces', len(head_f), len(mouth_f), len(NECK_F), {k: len(v) for k, v in hand_f.items()})
HAIRLINE = (np.radians([0, 14, 28, 42, 56, 68, 78, 88, 100, 112, 128, 150, 180]), np.array([.060, .062, .063, .056, .040, .026, .016, .004, -.014, -.032, -.066, -.080, -.084]))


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
for name, fs, zone, right in (('head', head_f, 'head', False), ('mouth', mouth_f, 'mouth', False), ('neck', NECK_F, 'neck', False), ('handL', hand_f['L'], 'hand', False), ('handR', hand_f['R'], 'hand', True)):
    rim_ = boundary(body.f[fs], len(body.v))
    p = Part.from_faces(name, 'skin', body.v, body.f[fs], B.fuv[fs], B.uv, w_body, normals=hv_all, morphs=DELTA if zone in ('head', 'mouth') else None)
    mh_uv, p.uv = p.uv.copy(), skin_uv(p.uv, zone, right)
    if not right:
        skin_src.append((zone, p.uv, p.tris, np.c_[p.pos, p.nrm, mh_uv]))        # full mesh, for painting
    fx, fy, fz = p.pos[:, 0] / HS, (p.pos[:, 1] - EY) / HS, (p.pos[:, 2] - HC[2]) / HS
    if zone == 'head':
        front = smoothstep(-.01, .03, fz) * smoothstep(-.135, -.10, fy) * (1 - smoothstep(.05, .075, fy))
        front = np.maximum(front, .7 * (np.abs(fx) > .070) * (np.abs(fy) < .06))
        front = np.maximum(front, np.clip(1 - smoothstep(-.105, -.09, fy), 0, 1) * (fz > 0) * .6)
        front = np.maximum(front, rim_[p.src])
        p = decimate_open(p, 1 - sg(.55, .90) * (1 - front[p.tris].mean()), front, 1.0)
        if len(p.tris) > sg(3700, 2700):
            p = decimate_open(p, sg(3700, 2700) / len(p.tris), rim_[p.src].astype(float))
    elif zone == 'mouth':
        p = mouth_lining(p, body, mouth_f, head_f, HS, ULTRA)
    elif zone == 'hand':
        p = decimate_open(p, sg(.40, .235), np.maximum(rim_[p.src], .5 * smoothstep(2.25, 2.7, arm_param(p.pos, name[-1])[0])))
    else:
        p = decimate_open(p, sg(.9, .45), rim_[p.src].astype(float))
    p.zone = name
    skin_parts.append(p)
skin_parts += mouth_parts(body, rig, mouth_f, head_f, DELTA, TCELL, GCELL, scale=HS, fine=ULTRA, drops=(.0056, .0056), lift=.0055)
EYES = {}
for s in 'LR':
    G, c, r, th = eyeball(body, s.lower(), sg(11, 8), sg(22, 14))
    p = grid_part('eye' + s, 'skin', G, wrap=True, w=rig.one(G.shape[0] * G.shape[1], 'eye' + s), uv=eye_uv(th, G.shape[1]))
    if np.dot(p.nrm.mean(0), V(0, 0, 1)) < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    p.nrm = norm(p.pos - c)
    x, y, w, h = CELLS['eye']
    p.uv = p.uv * [w, h] + [x, y]
    rig.J['eye' + s] = c
    EYES[s] = (c, r)
    p.zone = 'eye' + s
    skin_parts.append(p)
rig._place()

# ---- hair: copper, parted in the middle, combed behind the ears into two thick braids ------------------------------------------------------------
_hc = body.v[body.f[head_f]].mean(1)
smooth_head = compact(smooth_mesh(body.v, body.f[bf], 3, .5), body.f[head_f[(_hc[:, 1] > EY - .155 * HS) & ((np.abs(_hc[:, 0]) < .074 * HS) | (_hc[:, 1] > EY + .030 * HS) | (_hc[:, 2] < HC[2] - .036 * HS))]])
SCALP = Surface(smooth_head[0], smooth_head[1])
SKINS = Surface(body.v, body.f[head_f])
ev_ = body.v[np.unique(body.f[head_f])]
ev_ = ev_[(ev_[:, 0] > ev_[:, 0].max() - .012 * HS) & (np.abs(ev_[:, 1] - EY) < .06 * HS)]
EAR = (ev_.min(0) + ev_.max(0)) / 2                    # middle of the outer ear
PART_X = .004 * HS                                     # the parting is not quite in the middle
KNOT = V(EAR[0] - .010 * HS, EAR[1] - .052 * HS, EAR[2] - .036 * HS)      # here the braid begins (left; right mirrored)
r_ = np.random.default_rng(21)


OVER = V(EAR[0] - .018 * HS, EAR[1] + .043 * HS, EAR[2] - .021 * HS)          # what grows in front of the ear passes here first


def comb(p, n, t):
    """From the parting over the temple and the top of the ear back and down to the knot of the braid."""
    sd = 1 if p[0] > PART_X else -1
    q = (p - HC) / HS
    m_ = np.array([sd, 1, 1])
    via, aim = OVER * m_ - p, KNOT * m_ - p
    if np.linalg.norm(aim) < .012 * HS:
        return V(0, -1, 0)
    front = smoothstep(-.012, .010, (p[2] - OVER[2]) / HS)
    d = norm(lerp(norm(aim), norm(via), front))
    near_part = (1 - smoothstep(.008, .055, abs(p[0] - PART_X) / HS)) * smoothstep(.0, .05, q[1])
    return lerp(d, norm(V(sd * 1.0, -.15, -.45 if q[2] > -.02 else -.15)), .70 * near_part)


scalp_f = head_f[hair_height(_hc) > -.004]
hf_c = body.v[body.f[scalp_f]].mean(1)
hf_n = np.einsum('ij,ij->i', norm(np.cross(body.v[body.f[scalp_f, 1]] - body.v[body.f[scalp_f, 0]], body.v[body.f[scalp_f, 2]] - body.v[body.f[scalp_f, 0]])), norm(hf_c - HC))
near_ear = (np.abs(hf_c[:, 1] - EAR[1]) < .042 * HS) & (np.abs(hf_c[:, 2] - EAR[2]) < .034 * HS) & (np.abs(hf_c[:, 0]) > .064 * HS)
scalp_f = scalp_f[(hf_n > .35) & ~(near_ear & (hf_n < .8))]
scv, scf, scu = compact(body.v, body.f[scalp_f])
tri = tri_faces(scf)
ar = np.linalg.norm(np.cross(scv[tri[:, 1]] - scv[tri[:, 0]], scv[tri[:, 2]] - scv[tri[:, 0]]), axis=1)
cand = np.einsum('ij,ijk->ik', r_.dirichlet((1, 1, 1), 16000), scv[tri[r_.choice(len(tri), 16000, p=ar / ar.sum())]])
hh_ = hair_height(cand)


def poisson(points, radius, limit=9999):
    """Indices of points that keep their distance (radius: number or function of the index)."""
    out, P_ = [], np.empty((0, 3))
    for i, p_ in enumerate(points):
        rr_ = radius(i) if callable(radius) else radius
        if not len(P_) or ((P_ - p_) ** 2).sum(1).min() > rr_ * rr_:
            out.append(i)
            P_ = np.vstack([P_, p_])
            if len(out) >= limit:
                break
    return np.array(out, int)


at_ear = lambda P_, ry=.030, rz=.018: (np.abs(P_[..., 0]) > .055 * HS) & ((((P_[..., 1] - EAR[1] + .004 * HS) / (ry * HS)) ** 2 + ((P_[..., 2] - EAR[2]) / (rz * HS)) ** 2) < 1)
clear_of_ear = lambda q: not any(at_ear(q['p'][:-1] + q['s'][:-1] * k, .028, .015).any() for k in (-.25, .25))
HA = 2048 if ULTRA else 1024
LH = .62
LASH, BROW, WOVEN = (.0, .70, .30, .30), (.32, .66, .14, .15), (.50, .66, .50, .34)
_l = dict(width=(.75, 1.25), length=(.85, 1.0))
LANES = {       # one lane of the hair atlas per kind of lock, see charlib.hair_strands
    'dense0': dict(width=(.75, 1.25), cell=(0, 0, .125, LH), length=(.7, 1.0), clumps=7, hairs=52, stray=14, tight=.40, spread=.9, wave=.02, drift=.2, depth=.3),
    'dense1': dict(width=(.75, 1.25), cell=(.125, 0, .125, LH), length=(.7, 1.0), clumps=6, hairs=56, stray=14, tight=.50, spread=.9, wave=.03, drift=.3, depth=.3),
    'lock0': dict(_l, cell=(.25, 0, .125, LH), clumps=5, hairs=42, stray=12, tight=.60, spread=.80, wave=.04, drift=.4),
    'lock1': dict(_l, cell=(.375, 0, .125, LH), clumps=4, hairs=46, stray=12, tight=.66, spread=.78, wave=.05, drift=.5),
    'lock2': dict(_l, cell=(.5, 0, .125, LH), clumps=3, hairs=48, stray=14, tight=.70, spread=.68, wave=.06, drift=.5),
    'thin0': dict(cell=(.625, 0, .125, LH), clumps=5, hairs=8, stray=12, length=(.7, 1.0), tight=.6, spread=.8, wave=.07, drift=.8, width=(.6, 1.0), frizz=.03),
    'thin1': dict(cell=(.75, 0, .125, LH), clumps=2, hairs=6, stray=10, length=(.55, 1.0), tight=.5, spread=.9, wave=.12, drift=1.0, width=(.55, .9), frizz=.05),
    'baby': dict(cell=(.875, 0, .125, .30), clumps=0, hairs=0, stray=22, length=(.4, 1.0), wave=.10, drift=.35, width=(.55, .9), frizz=.02, root=.25),
    'brow': dict(cell=BROW, clumps=3, hairs=4, stray=7, length=(.6, 1.0), tight=.3, spread=.9, wave=.06, drift=.4, width=(.6, 1.0), frizz=.01, root=.3, depth=.2),
    'woven': dict(cell=WOVEN, clumps=62, hairs=20, stray=260, length=(1.0, 1.0), tight=.05, spread=1.8, wave=.008, drift=.8, width=(.17, .30), frizz=.02, root=.0, depth=.05, edge=.0)}
ragged = lambda n: r_.uniform(.88, 1.08, n)


def reach(p):
    """Length of the way from a root to the knot, over the round of the head."""
    out = []
    for q in p:
        m_ = np.array([1 if q[0] > PART_X else -1, 1, 1])
        k = smoothstep(-.012, .010, (q[2] - OVER[2]) / HS)
        out.append(1.08 * lerp(np.linalg.norm(KNOT * m_ - q), np.linalg.norm(OVER * m_ - q) + np.linalg.norm(KNOT - OVER), k) + .010 * HS)
    return np.array(out)


CIRC_A, _d = ring_dirs(72)
CY = lambda x: EY + (.050 + .012 * smoothstep(.3, 1.6, x) - .030 * smoothstep(1.5, 2.8, x)) * HS      # height of the circlet at the angle x from the front
CIRC_R = soft_ring(soft_ring(np.array([np.linalg.norm(SCALP.out(V(0, CY(min(x, 2 * math.pi - x)), HC[2]), q) - V(0, CY(min(x, 2 * math.pi - x)), HC[2])) for x, q in zip(CIRC_A, _d)])))
CIRC_R = CIRC_R + np.array([lerp(.0022, .0082, smoothstep(.42, .80, min(x, 2 * math.pi - x))) for x in CIRC_A]) * HS


def press(locks):
    """The circlet presses the hair down where it runs."""
    for q in locks:
        for i, p_ in enumerate(q['p']):
            r2 = p_ - V(0, p_[1], HC[2])
            x = math.atan2(r2[0], r2[2])
            dy = abs(p_[1] - CY(abs(x))) / HS
            lim = np.interp(x % (2 * math.pi), np.r_[CIRC_A, 2 * math.pi], np.r_[CIRC_R, CIRC_R[0]]) - .0012 * HS + .50 * max(0, dy - .009) * HS
            R_ = np.linalg.norm(r2)
            if dy < .04 and R_ > lim:
                q['p'][i] = p_ - r2 / R_ * (R_ - lim)
    return locks


def layer(keep, radius, lift, width, lanes, depth, start=.003, part=1.0, most=.185, **kw):
    """One layer of combed locks from their roots towards the knot."""
    i = np.nonzero(keep & (hh_ > start))[0]
    i = i[poisson(cand[i], radius * HS * sg(1, 1.35))]
    n = len(i)
    L = np.minimum(reach(cand[i]) * part, most * HS) * ragged(n)
    up_ = smoothstep(.02, .07, (cand[i][:, 1] - EY) / HS)
    H = lift * HS * r_.uniform(.55, 1.2, n) * lerp(.5, 1, up_)
    W = width * HS * r_.uniform(.8, 1.2, n) * sg(1, 1.22) * lerp(.5, 1, smoothstep(.002, .030, hh_[i]))
    c = grow_locks(SCALP, cand[i], comb, L, H, W, layer=np.clip(depth + r_.normal(0, .06, n), 0, 1), rng_=r_, grey=.10 * (np.abs(cand[i][:, 0]) > .058 * HS) * r_.random(n), gap=.0015 * HS, **kw)
    rc = [lane_rect(LANES[lanes[int(r_.integers(len(lanes)))]]['cell'], r_) for _ in c]
    press(c)
    ok = [clear_of_ear(q) for q in c]
    return [q for q, o in zip(c, ok) if o], [q for q, o in zip(rc, ok) if o]


any_ = np.ones(len(cand), bool)
off_part = np.abs(cand[:, 0] - PART_X) / HS


def part_row(gap, lift, width, lanes, depth, step, segs, most):
    """Locks that begin on both sides of the parting, from the forehead over the crown down to the nape."""
    c, rc = [], []
    for sd in (1, -1):
        ys = np.arange(np.radians(18 if gap < .003 else 20), np.radians(212), step / .10)
        for a_ in ys + r_.uniform(-.3, .3, len(ys)) * step / .10:
            root = SCALP.out(HC, V(0, math.sin(a_), math.cos(a_))) * [0, 1, 1] + V(PART_X + sd * gap * HS, 0, 0)
            if (root[1] - EY) / HS < .064 and a_ < 1.6 or hair_height(root[None])[0] < .004:
                continue
            if a_ > 2.2 and r_.random() < sg(.25, .45):
                continue
            q = grow_locks(SCALP, [root], comb, [min(most * HS, reach([root])[0]) * r_.uniform(.9, 1.08)], [lift * HS * r_.uniform(.7, 1.2)], [width * HS * r_.uniform(.85, 1.2)], layer=depth, rng_=r_, roll=.08, noise=.05, stand=.20, taper=.45, free=.9, segs=segs)
            q[0]['from'] = .32 if gap < .002 else .20          # dense from the parting on
            c += q
            rc.append(lane_rect(LANES[lanes[int(r_.integers(len(lanes)))]]['cell'], r_))
    return press(c), rc


plus = lambda a_, b_: (a_[0] + b_[0], a_[1] + b_[1])
LAYERS = [(plus(layer(any_, sg(.0147, .0138), .0030, .030, ('dense0', 'dense1'), .12, .010, segs=sg(4, 3), roll=.05, stand=.12, taper=.45, most=.105), part_row(.0012, .0025, .026, ('dense0', 'dense1'), .25, sg(.011, .014), sg(5, 4), .10)), 2),
          (plus(layer(any_, sg(.0150, .0152), .0062, .024, ('dense1', 'lock0', 'lock1'), .45, .006, segs=sg(5, 4), roll=.10, noise=.04, stand=.25, taper=.55, free=.9), part_row(.0022, .0045, .020, ('dense1', 'lock0'), .60, sg(.010, .015), sg(5, 4), .175)), 2),
          (layer(off_part < .085, sg(.0160, .0175), .0098, .021, ('lock0', 'lock1', 'lock2'), .78, .006, segs=sg(6, 5), roll=.14, noise=.06, stand=.35, taper=.55, free=.9), 2),
          (layer(any_, sg(.0240, .0270), .0090, .018, ('thin0', 'lock2'), .95, .004, segs=sg(5, 4), roll=.3, noise=.12, stand=.35, taper=.45, free=.85), 2)]
if ULTRA:
    LAYERS.append((layer(any_, .0300, .0140, .020, ('thin1', 'thin0'), 1.0, .004, segs=6, roll=.5, noise=.30, free=.7, most=.10), 2))
i_ = np.nonzero((hh_ > -.003) & (hh_ < .008))[0]      # thin short hairs along the hairline
i_ = i_[poisson(cand[i_], sg(.0050, .0085) * HS)]
c_ = [q for q in grow_locks(SCALP, cand[i_], comb, r_.uniform(.018, .040, len(i_)) * HS, r_.uniform(.001, .004, len(i_)) * HS, .012 * HS, layer=.8, segs=sg(4, 3), rng_=r_, roll=.2, stand=.25, noise=.30) if clear_of_ear(q)]
for q in c_:
    q['from'] = .35
wisp = []
for sd_, x_, h_, L_, w_ in ():      # curls that have slipped out at the temples (none: on the cheek they looked like scars)
    s0 = SCALP.out(HC * [0, 0, 1] + V(0, EY + h_ * HS, 0), V(x_, 0, .030)) - V(0, 0, .002)
    o_ = norm((s0 - HC) * [1, 0, 1])
    f_ = norm(np.cross(o_, V(0, 1, 0))) * (1 if r_.random() < .5 else -1)
    pts = catmull([s0 + (o_ * a_ + V(0, b_, 0) + f_ * c__) * HS for a_, b_, c__ in ((0, 0, 0), (.006, -.10 * L_, .002), (.011, -.35 * L_, .006), (.008, -.62 * L_, .000), (.010, -.85 * L_, -.006), (.014, -L_, .002))], sg(14, 9))
    pts = SKINS.push_out(pts, .003)
    nn_ = norm(pts - HC * [1, 0, 1] - pts * [0, 1, 0])
    wisp.append(dict(p=pts, s=norm(np.cross(nn_, norm(np.gradient(pts, axis=0)))) * w_ * HS, n=nn_, layer=.95, id=.5, grey=0.0))
LAYERS.insert(2, ((c_ + wisp, [lane_rect(LANES['baby']['cell'], r_) for _ in c_] + [lane_rect(LANES['thin1']['cell'], r_) for _ in wisp]), 2))
w_head = rig.one(1, 'head')
hair_layers = [hair_cards(f'cards{k}', 'hair', c, rc, w_head, cols=n_, bow=.10) for k, ((c, rc), n_) in enumerate(LAYERS)]
HV = np.unique(body.f[head_f])


def on_face(p):
    """Morphs of the face for things that grow on it."""
    i, d_ = nearest(p.pos, body.v[HV], 3)
    k = 1 / (d_ + 1e-4)
    k = k / k.sum(1, keepdims=True)
    p.morphs = {n_: np.einsum('ij,ijk->ik', k, d[HV][i]) for n_, d in DELTA.items()}
    return p


brow_m, lash_m = body.fit('eyebrows_eyebrow008'), body.fit('eyelashes_eyelashes02')
keep = lash_m.uv[lash_m.fuv].mean(1)[:, 1] < .5            # upper lashes only
lash_m.f, lash_m.fuv = lash_m.f[keep], lash_m.fuv[keep]
_mo = {k: body.fit('eyelashes_eyelashes02', body.v + d).v - lash_m.v for k, d in DELTA.items()}
_lo, _hi = lash_m.uv[lash_m.fuv].reshape(-1, 2).min(0), lash_m.uv[lash_m.fuv].reshape(-1, 2).max(0)
_lp = lash_m.v.copy()                            # modest lashes: the tips drawn back towards the lid
_a = np.array([SKINS.near(q)[0] for q in _lp])
lash_m.v = _a + (_lp - _a) * .52
lashes = Part.from_faces('lashes', 'hair', lash_m.v, lash_m.f, lash_m.fuv, (lash_m.uv - _lo) / (_hi - _lo) * [LASH[2], LASH[3]] + [LASH[0], LASH[1]], rig.one(len(lash_m.v), 'head'), morphs=_mo)
lashes.hair = np.tile([.9, .6, .5, 0.0], (len(lashes.pos), 1))


def brow_line(sd):
    """Inner and outer end and the middle height of a brow."""
    b_v = brow_m.v[np.sign(brow_m.v[:, 0]) == sd]
    xs_ = np.linspace(np.abs(b_v[:, 0]).min(), np.abs(b_v[:, 0]).max(), 9)
    return xs_, np.array([np.mean(b_v[np.argsort(np.abs(np.abs(b_v[:, 0]) - x_))[:6], 1]) for x_ in xs_])


def brow_cards():
    """Short tufts along the arch of the brow, upwards at the root of the nose and flatter towards the temple."""
    locks, rc = [], []
    for sd in (1, -1):
        xs_, mid_y = brow_line(sd)
        n = sg(17, 11)
        for row in range(2):
            for k in range(n):
                u = (k + r_.uniform(-.3, .3) + .5) / n
                if u > .88:                              # the thin end is only painted, single tufts there look like dots
                    continue
                x = lerp(xs_[0], xs_[-1], u)
                hgt = np.interp(u, [0, .3, .7, 1], [.0021, .0026, .0018, .0007]) * HS
                y = np.interp(x, xs_, mid_y) + hgt * lerp(-1.5, .9, (row + .5) / 2) - .0008
                p0 = SKINS.out(V(sd * x, y, HC[2]), V(sd * x * 1.5, 0, 1))
                a = lerp(1.25, .14, smoothstep(0, .5, u)) + r_.normal(0, .12) - .30 * row / 2
                L_ = np.interp(u, [0, .25, .8, 1], [.0085, .0105, .0095, .006]) * r_.uniform(.85, 1.15) * HS
                pts, nn_ = [], []
                for t in np.linspace(0, 1, 4):
                    q, n0 = SKINS.near(p0 + V(sd * math.cos(a), math.sin(a), 0) * L_ * t)
                    pts.append(q + n0 * (.0002 + .0016 * math.sin(t * 2.2)) * HS)
                    nn_.append(n0)
                pts, nn_ = np.array(pts), np.array(nn_)
                locks.append(dict(p=pts, s=norm(np.cross(nn_, norm(np.gradient(pts, axis=0)))) * .0075 * HS * np.interp(u, [0, .85, 1], [1, 1, .6]), n=nn_, **{'from': .4}, layer=.75, id=float(r_.random()), grey=0.0))
                rc.append(lane_rect(BROW, r_, pad=.002))
    return on_face(hair_cards('brows', 'hair', locks, rc, w_head, cols=2))


# the braids: three ropes of hair around a path from the knot over the collar down the breast, five joints of a spring chain and, where cloth
# runs, a ribbon of 2 x 7 joints that falls over the plates
_front = [parts[k] for k in parts if k.startswith(('plate0', 'plate1', 'apron', 'strap', 'collar', 'cap', 'belt', 'buckle'))]
_off = np.cumsum([len(up_v)] + [len(p.pos) for p in _front])
CHEST = Surface(np.concatenate([up_v] + [p.pos for p in _front]), np.concatenate([tri_faces(up_f)] + [p.tris + o for p, o in zip(_front, _off)]))
BR, BA, BB = .0150, .0185, .0110                 # radius of a rope, how far they swing sideways and in depth
over_ = lambda x, y, g: CHEST.out(V(x, y, 0), V(0, 0, 1)) + V(0, 0, g)
W_AT = .034
ctl = [KNOT + V(-.012, .022, .004), KNOT + V(.004, -.006, .010), V(KNOT[0] + .010, Y_NECK + .095, .045), V(.106, Y_NECK + .030, .108)]
ctl += [over_(x, y, W_AT) for x, y in ((.114, Y_NECK - .055), (.120, Y_TOP - .035), (.122, lerp(Y_TOP, Y_BELT, .30)), (.120, lerp(Y_TOP, Y_BELT, .58)), (.116, lerp(Y_TOP, Y_BELT, .80)))]
PATH = catmull(ctl, 90)
PATH = np.array([CHEST.push_out([q], W_AT - .006, 2)[0] if q[1] < Y_NECK + .05 else q for q in PATH])
for _ in range(12):
    PATH[1:-1] = .5 * PATH[1:-1] + .25 * (PATH[:-2] + PATH[2:])
_s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(PATH, axis=0), axis=1))]
BL = _s[-1]
path_at = lambda s_: np.stack([np.interp(s_, _s, PATH[:, i]) for i in range(3)], -1)
b_dir = lambda s_: norm(path_at(np.minimum(np.asarray(s_) + .008, BL)) - path_at(np.maximum(np.asarray(s_) - .008, 0)))


def b_frame(s_):
    """Point, tangent, outward and sideways direction on the braid (left)."""
    p, t = path_at(s_), b_dir(s_)
    o = lerp(V(.75, 0, .66), V(.12, 0, 1), smoothstep(.05, .28, np.asarray(s_) / BL)[..., None])
    o = norm(o - t * (o * t).sum(-1, keepdims=True))
    return p, t, o, np.cross(t, o)


log('braid length', BL.round(3), PATH[0].round(3), PATH[-1].round(3))
PL, BG_R = 5, 7
BRAID_BONES, BRAID_CHAIN = {}, {}
for s, sd in SIDES:
    m_ = V(sd, 1, 1)
    BRAID_CHAIN[s] = rig.add_chain(f'plait{s}', 'head', [path_at(BL * k / PL) * m_ for k in range(PL)], stiff=46, damp=6.5, drag=.07, sway=.012, upright=True, minX=-.7, maxX=.10, maxZ=.32)
    names = []
    for r in range(BG_R):
        p, t, o, si = b_frame(np.array(BL * r / (BG_R - 1)))
        for c, w_ in enumerate((-.021, .021)):
            names.append(rig.add_bone(f'braid{s}_{r}_{c}', 'head' if r == 0 else BRAID_CHAIN[s][min(int((r - .001) / (BG_R - 1) * PL), PL - 1)], (p + si * w_) * m_))
    BRAID_BONES[s] = names


def braid_weights(pts, s_):
    """Between the four nearest joints of the ribbon (left braid)."""
    w = np.zeros((len(pts), len(rig.names)), np.float32)
    first = rig.names.index(BRAID_BONES['L'][0])
    g = np.clip(np.asarray(s_) / BL, 0, 1) * (BG_R - 1)
    r0 = np.clip(np.floor(g), 0, BG_R - 2).astype(int)
    fr_ = smoothstep(0, 1, g - r0)
    p, t, o, si = b_frame(np.asarray(s_, float))
    fc = np.clip(((pts - p) * si).sum(1) / .042 + .5, 0, 1)
    for dr, a in ((0, 1 - fr_), (1, fr_)):
        for c, b in ((0, 1 - fc), (1, fc)):
            np.add.at(w, (np.arange(len(pts)), first + (r0 + dr) * 2 + c), a * b)
    return w


def braid():
    """Three ropes, each an oval tube with the woven lane along it; then the tuft below the last ring."""
    pitch, s0, s1 = .118, .0, BL * .955
    nseg, nr = int(round((s1 - s0) / pitch * sg(13, 8))), sg(8, 6)
    ps = []
    ss = np.linspace(s0, s1, nseg + 1)
    lines = []
    for k in range(3):
        ph = 2 * math.pi * (ss / pitch + k / 3)
        size = np.interp(ss / BL, [0, .06, .5, .86, .955], [1.12, 1.16, 1.02, .80, .55])
        p, t, o, si = b_frame(ss)
        c = p + si * (BA * size * np.sin(ph))[:, None] + o * (BB * size * np.sin(2 * ph))[:, None]
        lines.append((c, size))
        tg = norm(np.gradient(c, axis=0))
        o2 = norm(o - tg * (o * tg).sum(1, keepdims=True))
        s2 = np.cross(tg, o2)
        an = np.linspace(0, 2 * math.pi, nr, endpoint=False)
        G = np.array([[c[i] + (s2[i] * math.cos(x) * 1.12 + o2[i] * math.sin(x) * .92) * BR * size[i] for x in an] for i in range(len(ss))])
        x0, y0, w, h = WOVEN
        zig = np.abs(np.mod(ss / .30 + k * .37, 2) - 1)               # there and back again along the lane
        uu, vv = np.meshgrid(1 - np.abs(1 - 2 * np.linspace(0, 1, nr + 1)), zig)         # twice around: finer hairs, no seam
        q = grid_part(f'rope{k}', 'hair', G, wrap=True, w=np.repeat(braid_weights(c, ss), nr, 0), uv=np.stack([x0 + .01 + (w - .02) * uu, y0 + .02 + (h - .04) * vv], -1))
        if np.einsum('ij,ij->', q.nrm, q.pos - np.repeat(c, nr + 1, 0) if len(q.pos) == (nr + 1) * len(c) else q.nrm) < 0:
            q.tris, q.nrm = q.tris[:, ::-1], -q.nrm
        pc, _, oc, sc_ = b_frame(np.clip(np.interp(q.uv[:, 1] * 0 + np.repeat(np.arange(len(ss)), nr + 1), np.arange(len(ss)), ss), 0, BL))
        rel_ = q.pos - pc
        up_ = np.maximum((rel_ * oc).sum(1) / (BB + BR), .85 * np.abs((rel_ * sc_).sum(1)) / (BA + BR))
        q.hair = np.stack([np.full(len(q.pos), .62), np.clip(.12 + .95 * smoothstep(.1, .95, up_), 0, 1), np.full(len(q.pos), .25 + .25 * k), np.zeros(len(q.pos))], 1)
        ps.append(q)
    for k, q in enumerate(ps):                                       # what lies inside the other ropes is never seen
        m_ = q.pos[q.tris].mean(1)
        inside = np.zeros(len(m_), bool)
        for j, (c, size) in enumerate(lines):
            if j != k:
                fine_ = catmull(c, 400)
                i_, d_ = nearest(m_, fine_, 1)
                inside |= d_[:, 0] < sg(.74, .78) * BR * np.interp(i_[:, 0], np.linspace(0, 399, len(size)), size)
        q.tris = q.tris[~inside]
    locks, rc, at = [], [], []
    for i in range(sg(16, 9)):                                       # tuft
        x = 2 * math.pi * i / sg(16, 9)
        p, t, o, si = b_frame(np.array(BL * .945))
        d_ = o * math.sin(x) + si * math.cos(x)
        L_ = r_.uniform(.055, .085)
        pts = np.array([p + d_ * lerp(.008, .017 * (1 - .7 * v), v ** .5) + t * L_ * v for v in np.linspace(0, 1, 4)])
        locks.append(dict(p=pts, s=np.repeat(norm(np.cross(t, d_))[None], 4, 0) * .017, n=np.repeat(d_[None], 4, 0), layer=.7, id=float(r_.random()), grey=0.0, **{'from': .4}))
        rc.append(lane_rect(LANES['lock1' if i % 2 else 'lock2']['cell'], r_, part=(.45, 1)))
        at += [BL] * 8
    for i in range(sg(30, 12)):                                       # single hairs that have worked loose
        s_ = r_.uniform(.03, .88) * BL
        p, t, o, si = b_frame(np.array(s_))
        a_ = r_.uniform(-.4, math.pi + .4)
        d_ = o * math.sin(a_) + si * math.cos(a_)
        L_ = r_.uniform(.03, .06)
        pts = np.array([p + d_ * (.026 + .012 * math.sin(v * 2.6)) + t * L_ * v for v in np.linspace(0, 1, 4)])
        locks.append(dict(p=pts, s=np.repeat(norm(np.cross(t, d_))[None], 4, 0) * .012, n=np.repeat(d_[None], 4, 0), layer=1.0, id=float(r_.random()), grey=0.0))
        rc.append(lane_rect(LANES['baby']['cell'], r_))
        at += [s_] * 8
    q = hair_cards('tuft', 'hair', locks, rc, w_head, cols=2)
    q.w = braid_weights(q.pos, np.array(at))
    return Part.join('braidL', 'hair', ps), q


BRAID, TUFT = braid()


def mirror_hair(p, name):
    q = Part(name, 'hair', p.pos * [-1, 1, 1], p.nrm * [-1, 1, 1], p.uv.copy(), p.tris[:, ::-1], p.w.copy())
    q.w = np.pad(q.w, ((0, 0), (0, len(rig.names) - q.w.shape[1])))
    a_, b_ = ([rig.names.index(x) for x in BRAID_BONES[s]] for s in 'LR')
    q.w[:, b_], q.w[:, a_] = q.w[:, a_].copy(), 0
    q.hair = p.hair
    return q


braids = [BRAID, mirror_hair(BRAID, 'braidR'), TUFT, mirror_hair(TUFT, 'tuftR')]
_first = Part.join('fix', 'hair', [lashes, brow_cards(), *braids, hair_layers[0], hair_layers[1]])
hair_parts = [_first] + hair_layers[2:]
HAIR_STEPS = np.cumsum([len(p_.tris) for p_ in hair_parts]).tolist()
HAIR_ALL = Part.join('all', 'hair', hair_layers + braids)
log('hair layers', [len(p_.tris) for p_ in hair_layers], 'braids', len(BRAID.tris), len(TUFT.tris), 'steps', HAIR_STEPS)

# brass rings on the braids, circlet with the blue stone
for k, (u_, len_) in enumerate(((.200, .024), (.60, .018), (.945, .026))):
    G = []
    p, t, o, si = b_frame(np.array(BL * u_))
    w_, h_ = (BA + BR) * 1.0 * np.interp(u_, [.1, .6, .945], [1.03, .95, .62]), (BB + BR) * np.interp(u_, [.1, .6, .945], [1.05, .98, .75])
    for a_, g_ in sg(((-1, -.004), (-.90, .0036), (-.58, .0044), (0, .0026), (.58, .0044), (.90, .0036), (1, -.004)), ((-1, -.003), (-.80, .0040), (0, .0030), (.80, .0040), (1, -.003))):
        G.append([p + t * a_ * len_ / 2 + si * math.cos(x) * (w_ + g_) + o * math.sin(x) * (h_ + g_) for x in np.linspace(0, 2 * math.pi, sg(16, 12), endpoint=False)])
    G = np.array(G)
    add(f'ring{k}L', 'leather_metal', G, np.repeat(braid_weights(p[None], np.array([BL * u_])), G.shape[0] * G.shape[1], 0), wrap=True, kind='brass')
    q = mirror(parts[f'ring{k}L'], f'ring{k}R')
    q.w = np.pad(parts[f'ring{k}L'].w, ((0, 0), (0, len(rig.names) - parts[f'ring{k}L'].w.shape[1])))
    a_, b_ = ([rig.names.index(x) for x in BRAID_BONES[s]] for s in 'LR')
    q.w[:, b_], q.w[:, a_] = q.w[:, a_].copy(), 0
a, d = ring_dirs(sg(36, 26))
r = np.interp(a % (2 * math.pi), np.r_[CIRC_A, 2 * math.pi], np.r_[CIRC_R, CIRC_R[0]])
G = np.array([[V(0, CY(min(x, 2 * math.pi - x)) + h * (1 + .55 * math.exp(-(min(x, 2 * math.pi - x) / .22) ** 2)), HC[2]) + q * (r_i + g_) for x, q, r_i in zip(a, d, r)] for h, g_ in ((.0082, -.003), (.0080, .0015), (.0060, .0032), (-.0060, .0032), (-.0080, .0015), (-.0082, -.003))])
add('circlet', 'leather_metal', G, 'head', wrap=True, kind='circlet')
gc_ = G[2:4, 0].mean(0)
gn = norm(V(0, .16, 1))
gu = norm(np.cross(gn, V(1, 0, 0)))
gem_ring = lambda w_, h_, z: [gc_ + V(1, 0, 0) * w_ * math.sin(x) + gu * (h_ * math.cos(x) * (1.25 if math.cos(x) < 0 else 1)) + gn * z for x in np.linspace(0, 2 * math.pi, sg(16, 10), endpoint=False)]
add('gemseat', 'leather_metal', np.array([gem_ring(.0150, .0150, -.004), gem_ring(.0150, .0150, .0030), gem_ring(.0132, .0132, .0048), gem_ring(.0108, .0108, .0030)]), 'head', wrap=True, kind='brass', out=V(0, 0, 1))
GEM = np.array([gem_ring(.0112, .0112, .0028), gem_ring(.0096, .0096, .0066), gem_ring(.0058, .0058, .0088), gem_ring(.0001, .0001, .0094)])
NB = len(rig.names)

if 'geo1' in sys.argv or 'geo2' in sys.argv:
    COL = dict(collar=(.72, .55, .28), apron=(.25, .15, .1), strap=(.3, .18, .1), belt=(.3, .18, .1), brass=(.8, .6, .25), plate=(.6, .62, .66), lame=(.6, .62, .66), pauldron=(.6, .62, .66), bracer=(.6, .62, .66), blade=(.7, .72, .75), bootcuff=(.45, .14, .1),
               sole=(.12, .08, .06), haft=(.4, .26, .15), grip=(.2, .12, .08), shieldwood=(.45, .12, .09), rim=(.8, .6, .25), circlet=(.8, .6, .25), shieldback=(.4, .28, .18), boss=(.6, .62, .66))
    rest = 'geo2' in sys.argv
    pose = {'foreArmR': euler_yxz(-.9), 'foreArmL': euler_yxz(-.8), 'upperArmL': euler_yxz(-.1, 0, .15)} if rest else None
    gs = (lambda v, w: rig.skin(v, np.pad(w, ((0, 0), (0, len(rig.names) - w.shape[1]))), pose)) if rest else (lambda v, w: v)
    skw = skirt_weights(sk_meta[:, 0], sk_meta[:, 1])
    its = [dict(v=gs(up_v, up_w), f=up_f, color=(.72, .55, .28)), dict(v=gs(sk_v, skw), f=sk_f, color=(.45, .12, .09)), dict(v=gs(tr_v, tr_w), f=tr_f, color=(.3, .24, .2)),
           dict(v=gs(body.v, w_body), f=body.f[bf], color=(.72, .55, .46), rough=.55), dict(v=gs(bo_v, bo_w), f=bo_f, color=(.25, .16, .1)), dict(v=gs(bo_v * [-1, 1, 1], bo_w[:, SWAP()[:bo_w.shape[1]]] if bo_w.shape[1] == len(rig.names) else np.pad(bo_w, ((0, 0), (0, len(rig.names) - bo_w.shape[1])))[:, SWAP()]), f=bo_f[:, ::-1], color=(.25, .16, .1))]
    its += [dict(v=gs(p.pos, p.w), f=p.tris, color=COL.get(p.kind, (.5, .5, .5)), rough=.5) for p in parts.values()] + [dict(v=gs(p.pos, p.w), f=p.tris, color=(.55, .25, .1), rough=.5) for p in hair_layers[:-1] + braids]
    sheet(its, [([0, 1.15, 4.4], [0, .92, 0], 27), ([2.6, 1.3, 3.4], [0, .92, 0], 27), ([-2.6, 1.3, 3.4], [0, .92, 0], 27), ([-1.6, 1.3, -4.0], [0, .92, 0], 27)] if 'close' not in sys.argv else
          [([.35, 1.5, 1.9], [0, 1.4, 0], 25), ([-1.5, 1.45, 1.1], [-.25, 1.25, 0], 25), ([1.2, .5, 1.6], [.1, .3, 0], 22), ([-1.4, 1.0, 1.3], [-.35, .75, .3], 30)], 'geo.jpg', (620, 820), 8)
    print('upper', len(up_f) * 2, 'skirt', len(sk_f) * 2, 'trousers', len(tr_f) * 2, 'boot', len(bo_f) * 2, 'gear', sum(len(p.tris) for p in parts.values()), {p.name: len(p.tris) for p in parts.values()})
    sys.exit()


# ==== textures ==================================================================================================================================
def paint_hair():
    """Real strands (charlib.hair_lanes) in copper; the lashes come from the lash picture, the woven lane is closed: hair behind hair."""
    m = cached('hilka_hair', [json.dumps(LANES, sort_keys=True), 'c'], lambda: hair_lanes(LANES, 2048, 32))
    c_, s_ = hair_paint(m, [(.66, (.300, .108, .038), (.610, .245, .085)), (.24, (.200, .070, .028), (.420, .165, .062)), (.10, (.460, .205, .082), (.760, .400, .170))], HA, root=.66, deep=.62)
    x0, y0, w, h = [int(round(q * HA)) for q in WOVEN]
    cell = np.s_[y0:min(y0 + h, HA), x0:min(x0 + w, HA)]
    a_ = np.clip(c_[cell][..., 3:], 0, 1)
    c_[cell] = np.concatenate([lerp(np.array([.120, .042, .018]), c_[cell][..., :3], smoothstep(.1, .8, a_)), np.ones_like(a_)], -1)
    s_[cell] = lerp(np.array([.5, .30, .5]), s_[cell], smoothstep(.1, .8, a_))
    x0, y0, w, h = [int(round(q * HA)) for q in LASH]
    uu, vv = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    a_ = blur(load_img(PACKS + '/textures/eyelashes_eyelashes02.png', None, 'RGBA')[..., 3], .8)
    a_ = sample(a_[..., None], lerp(_lo[0], _hi[0], uu), lerp(_lo[1], _hi[1], vv))[..., 0]
    c_[y0:y0 + h, x0:x0 + w] = np.concatenate([np.broadcast_to(np.array([.125, .055, .030]), (h, w, 3)), np.clip(a_ * 1.35, 0, 1)[..., None]], -1)
    s_[y0:y0 + h, x0:x0 + w] = (.5, 1, .5)
    return c_.astype(np.float32), s_.astype(np.float32)


SKIN = PACKS + '/textures/skin_'


def spots_of(q, f, r0, r1, seed, keep=.8):
    """Round spots in space, one per cell of 1/f metres at most: strength 0..1 with soft uneven borders. r0, r1 = smallest and largest radius in metres."""
    g_, best = q * f, np.zeros(len(q), np.float32)
    c0 = np.floor(g_).astype(np.int64)
    wob = 1 + (fbm(q * 900, 2, seed) - .5) * .9

    def rnd(c, k):
        h_ = (c[:, 0] * 73856093 ^ c[:, 1] * 19349663 ^ c[:, 2] * 83492791 ^ (seed * 7919 + k * 104729)) & 0x7fffffff
        h_ = (h_ ^ (h_ >> 13)) * 1274126177 & 0x7fffffff
        return ((h_ ^ (h_ >> 16)) % 100003) / 100003.0
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = c0 + [dx, dy, dz]
                at_ = (c + np.stack([rnd(c, 0), rnd(c, 1), rnd(c, 2)], 1)) / f
                e_, on = rnd(c, 3), rnd(c, 4)
                rad_ = lerp(r0, r1, e_ ** 2.2)
                d_ = np.linalg.norm(q - at_, axis=1) * wob / rad_
                best = np.maximum(best, (1 - smoothstep(.45, 1.15, d_)) * (on < keep) * (.45 + .55 * rnd(c, 5)))
    return best


def paint_skin(size, ao=None):
    """Head, neck, hand, mouth and eye in one atlas: photographs of women of two ages mixed; own pores, laugh lines, freckles, blood, burns of flying sparks, soot."""
    from PIL import ImageDraw
    A, M, Zn = np.zeros((size, size, 8), np.float32), np.zeros((size, size), bool), np.zeros((size, size), np.int8)
    names = [z[0] for z in skin_src]
    for k, (name, uv_, tr_, at_) in enumerate(skin_src):
        a_, m = rasterize(uv_, tr_, size, at_)
        A[m], M[m], Zn[m] = a_[m], True, k + 1
    zone = lambda n_: Zn == names.index(n_) + 1
    p, n, mu, mv = A[..., :3], A[..., 3:6], A[..., 6], A[..., 7]
    get = lambda f: sample(load_img(SKIN + f), mu, mv)
    mid, old, yng = get('middleage_caucasian_female_bare.jpg'), get('old_caucasian_female_bare.jpg'), get('young_caucasian_female_bare.jpg')
    head, hand, neck_ = zone('head'), zone('hand'), zone('neck')
    fs = size / 2048
    col = mid * .62 + old * .26 + yng * .12
    for z in (head, hand, neck_):                # every zone gets the same mean tone
        col[z] *= np.array([.715, .495, .385]) / col[z].mean(0) * (1.0 if z is head else .97)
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
    col *= (1 + (n1 - .5) * .15)[..., None]
    col *= 1 + (n2 - .5)[..., None] * np.array([.07, .13, .15])
    col *= 1 + (n3 - .5)[..., None] * .07
    tW = arm_param(p.reshape(-1, 3).astype(float), 'L')[0].reshape(size, size)
    # blood: a face that stands at the fire
    ears = smoothstep(.070, .082, ax) * np.exp(-(fy / .05) ** 2) * head
    warm = np.clip(.70 * g(0, -.046, nose_z, .026) + .78 * (g(.048, -.038, .062, .030) + g(-.048, -.038, .062, .030)) + .40 * ears + .25 * g(0, -.10, .08, .025), 0, 1)
    warm = np.where(hand, (.30 * smoothstep(.45, .7, n1) + .22) * smoothstep(2.0, 2.3, tW), warm)
    col = lerp(col, col * np.array([1.06, .78, .73]), warm[..., None])
    # freckles: three sizes, thickest over nose and cheeks
    where = np.clip(1.1 * g(0, -.030, .085, .055) + .8 * (g(.045, -.035, .06, .035) + g(-.045, -.035, .06, .035)) + .30 * g(0, .040, .08, .05) + .42 * hand + .30 * neck_, 0, 1)
    fr_ = np.zeros((size, size), np.float32)
    on_ = where > .03
    qf = (p / HS)[on_].astype(np.float64)
    few = np.clip(where[on_] * 1.05, 0, 1)
    f1 = spots_of(qf, 190, .0004, .0017, 31) * smoothstep(.05, .55, few + (n2[on_] - .5) * .7)
    f2 = spots_of(qf, 330, .0003, .0009, 32) * smoothstep(.05, .50, few + (n1[on_] - .5) * .8) * .9
    f3 = spots_of(qf, 105, .0009, .0026, 33, .30) * smoothstep(.25, .70, few + (n1[on_] - .5) * .5) * .8
    fr_[on_] = np.maximum(np.maximum(f1, f2), f3)
    col = lerp(col, col * np.array([.80, .585, .44]), (fr_ * .85)[..., None])
    ex = abs(EYES['L'][0][0]) / HS
    tired = np.clip(np.exp(-(((ax - ex + .004) / .017) ** 2 + ((fy + .0165) / .008) ** 2)) + .6 * np.exp(-(((ax - ex + .014) / .008) ** 2 + ((fy + .004) / .012) ** 2)), 0, 1) * head * (fz > .045)
    col = lerp(col, col * np.array([.86, .73, .72]), (tired * .55)[..., None])
    # laughter: crow's feet, folds beside the mouth, lines on the brow
    cr = np.zeros((size, size), np.float32)
    ox, oy = ax - ex - .0165, fy + .0015
    rad_, an_ = np.hypot(ox, oy), np.arctan2(oy, ox)
    for a0_, l_ in ((.62, .015), (.28, .021), (-.06, .023), (-.40, .020), (-.75, .013)):
        w_ = .00070 + .001 * rad_
        cr = np.maximum(cr, np.exp(-((an_ - a0_ - .25 * np.sin(rad_ * 120 + a0_ * 9)) * rad_ / w_) ** 2) * smoothstep(.002, .007, rad_) * (1 - smoothstep(l_ * .6, l_, rad_)) * (ox > -.003))
    for sg_, k_ in ((1, .85), (-1, .75)):
        x_ = fx * sg_
        t_ = np.clip((-.040 - fy) / .040, 0, 1)
        cx_ = .0195 + .0175 * t_ ** .8 + .002 * np.sin(t_ * 5)
        cr = np.maximum(cr, k_ * np.exp(-((x_ - cx_) / (.0013 + .0008 * t_)) ** 2) * smoothstep(-.084, -.072, fy) * (1 - smoothstep(-.046, -.038, fy)))
    for y0_, a_, w0_ in ((.030, .6, .026), (.038, .8, .032)):
        yl = y0_ + .003 * np.cos(fx * 46 + y0_ * 30) + .0009 * np.sin(fx * 120 + y0_ * 900) + (n1 - .5) * .006
        cr = np.maximum(cr, a_ * .34 * np.exp(-((fy - yl) / .0012) ** 2) * (1 - smoothstep(w0_ * .7, w0_, ax)) * (.6 + .8 * n1))
    cr *= head * (fz > .02)
    col *= (1 - .26 * cr[..., None] * np.array([.8, 1.1, 1.15]))
    lips = head * smoothstep(.02, .07, (mid[..., 0] - mid[..., 1]) - .215) * np.exp(-((fx / .036) ** 4 + ((fy + .073) / .019) ** 4))
    col = lerp(col, np.array([.640, .330, .285]) * (.9 + .35 * (n2[..., None] - .5)), (lips * .72)[..., None])
    # scalp: painted hair that runs along the combing, bare along the parting
    hh2 = np.where(head, hair_height(p), -1)
    earm = (ax > .060) * (1 - smoothstep(.8, 1.1, np.hypot((p[..., 1] - EAR[1] + .003) / (.038 * HS), (p[..., 2] - EAR[2] - .004) / (.024 * HS))))
    sc_ = (1 - earm) * np.clip(smoothstep(-.004, .020, hh2 + (n3 - .5) * .022 + (n2 - .5) * .016), 0, 1) * head
    sc_ *= 1 - .75 * (1 - smoothstep(-.012, .034, fy + (n3 - .5) * .02)) * (p[..., 2] > EAR[2])      # the sideburn fades out before the ear
    way = np.linalg.norm(p - np.where(fx[..., None] * HS > PART_X, KNOT, KNOT * [-1, 1, 1]), axis=-1) / HS
    ang_ = np.arctan2(p[..., 1] - KNOT[1], p[..., 2] - KNOT[2])
    st_ = fbm(np.stack([ang_ * 42, way * 7, fx * 30], -1).reshape(-1, 3), 3, 17).reshape(size, size)
    part_ = np.exp(-((fx - PART_X / HS + (n2 - .5) * .003) / .0019) ** 2) * (fy > .04)
    strand = lerp(np.array([.230, .080, .034]), np.array([.470, .185, .070]), np.clip((st_ - .30) * 2.2, 0, 1)[..., None])
    col = lerp(col, strand, (np.clip(sc_ * 1.3 - (1 - st_) * .9 * (1 - sc_), 0, 1) * (.96 - .62 * part_))[..., None])
    # brows: painted hairs under the cards
    rr = np.random.default_rng(3)
    yx = np.argwhere(head & (np.abs(fy) < .01) & (fz > .05))
    XS = 1 if np.corrcoef(yx[:, 1], fx[yx[:, 0], yx[:, 1]])[0, 1] > 0 else -1
    im = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(im)
    dn_ = np.zeros((size, size), np.float32)
    for sd in (1, -1):
        xs_, mid_y = brow_line(sd)
        px = np.abs(p[..., 0])
        near = head & (np.sign(fx) == sd) & (px > xs_[0]) & (px < xs_[-1]) & (fz > .03)
        tt = np.interp(px, xs_, np.linspace(0, 1, 9))
        off_ = (p[..., 1] - np.interp(px, xs_, mid_y)) / HS / np.interp(tt, [0, .3, .7, 1], [.0021, .0026, .0020, .0009])
        dens = np.where(near, np.exp(-(off_ ** 2) * 1.6), 0) * np.interp(tt, [0, .12, .8, 1], [.35, 1, .9, .3])
        dn_ = np.maximum(dn_, dens)
        ys, xs = np.nonzero(dens > .32)
        for i in rr.choice(len(ys), int(3600 * fs ** 2)):
            if rr.random() > dens[ys[i], xs[i]]:
                continue
            u_, o_v = tt[ys[i], xs[i]], off_[ys[i], xs[i]]
            a_ = lerp(-1.25, -.15, min(u_ * 1.6, 1)) + .35 * o_v + rr.normal(0, .16)
            L_ = rr.uniform(8, 15) * fs
            d.line([xs[i], ys[i], xs[i] + sd * XS * math.cos(a_) * L_, ys[i] + math.sin(a_) * L_], fill=int(rr.uniform(90, 230)), width=1)
    bp = blur(np.asarray(im, np.float32) / 255, .45)
    col = lerp(col, np.array([.250, .098, .045]), np.clip(np.maximum(bp * 1.05, blur(dn_, 1.2) * .50), 0, .85)[..., None])
    # fine lines of the photographs, pores
    col *= (1 - np.clip(lines * np.where(head, 1.1, 1.3) + lines2 * 1.4, -.08, .30) * np.where(sc_ > .5, 0, 1))[..., None]
    pores = np.random.default_rng(8).random((size, size)).astype(np.float32)
    pores = np.clip(blur((pores > .972).astype(np.float32), 1.05 * fs) * 9, 0, 1)
    cheek = np.clip(g(.035, -.035, .075, .035) + g(-.035, -.035, .075, .035) + 1.2 * g(0, -.04, nose_z, .03) + .5 * g(0, .04, .085, .05), .25, 1)
    col *= (1 - pores * .08 * cheek)[..., None]
    # burns of flying sparks: small pale spots with a darker rim, a longer one over the left cheekbone, more on the back of the hands
    burns, rimb = np.zeros((size, size), np.float32), np.zeros((size, size), np.float32)
    spots = [(.054, -.030, .058, .0030), (.061, -.043, .050, .0018), (.049, -.046, .06, .0013), (-.050, -.056, .058, .0024), (-.033, .037, .080, .0019), (-.062, -.020, .046, .0014)]
    for x_, y_, z_, r__ in spots:
        d__ = np.sqrt(((fx - x_) * .75) ** 2 + ((fy - y_) * 1.15) ** 2) / r__ + (n2 - .5) * 1.3 + (n3 - .5) * .5
        on = head * (fz > .015)
        burns, rimb = np.maximum(burns, on * (1 - smoothstep(.6, 1.1, d__))), np.maximum(rimb, on * np.exp(-((d__ - 1.1) / .32) ** 2) * .45)
    sx, sy = (fx - .047) * .80 + (fy + .018) * .60, -(fx - .047) * .60 + (fy + .018) * .80
    streak = head * (fz > .02) * np.exp(-(sy / (.0013 + .0004 * n1)) ** 2) * (1 - smoothstep(.010, .014, np.abs(sx)))
    burns = np.maximum(burns, streak)
    hb_ = fbm(q * 62 + 9, 2, 44).reshape(size, size)
    burns = np.maximum(burns, hand * smoothstep(.70, .75, hb_) * .9)
    rimb = np.maximum(rimb, hand * np.exp(-((hb_ - .685) / .014) ** 2) * .8)
    col = lerp(col, np.array([.800, .585, .500]), (burns * .34)[..., None])
    col = lerp(col, col * np.array([.80, .56, .50]), (rimb * .35)[..., None])
    # soot: thumbed over the brow, in the lines of the hands
    dirt = smoothstep(.56, .82, fbm(q * 17 + 5, 4, 21).reshape(size, size))
    smear = np.exp(-(((fx + .034) * .9 + (fy - .026) * .4) / .010) ** 2 - ((-(fx + .034) * .4 + (fy - .026) * .9) / .0045) ** 2) * head * (fz > .03) * smoothstep(.35, .6, n2)
    dirt = np.where(head, dirt * .16 * (1 - lips) + smear * .75, np.where(hand, dirt * .8 + .16 + .5 * np.clip(lines, 0, .06) * 10, dirt * .3))
    col = lerp(col, col * np.array([.46, .42, .40]), np.clip(dirt * .62, 0, .85)[..., None])
    h = -np.clip(lines, 0, .08) * .0038 - np.clip(lines2, 0, .08) * .0030 - pores * .00010 * cheek + (n3 - .5) * .00010 + (n2 - .5) * .00010
    h += bp * .00020 - cr * .00075 + burns * .00022 - rimb * .00012
    h = np.where(head | hand | neck_, h, 0)
    dpx = np.linalg.norm(np.roll(p, -1, 1) - np.roll(p, 1, 1), axis=-1) / 2
    dpy = np.linalg.norm(np.roll(p, -1, 0) - np.roll(p, 1, 0), axis=-1) / 2
    ok = M & np.roll(M, 1, 0) & np.roll(M, -1, 0) & np.roll(M, 1, 1) & np.roll(M, -1, 1)
    dpx, dpy = np.where(ok, dpx, 1e-3), np.where(ok, dpy, 1e-3)
    tx = np.clip(blur(push_pull(np.sqrt(dpx * dpy)[..., None], ok)[..., 0], 4), 5e-5, 1e-2)
    nor = height_to_normal(push_pull(h[..., None], M)[..., 0], tx, 1.15)
    tz = np.clip(.8 * g(0, -.04, nose_z, .026) + .6 * g(0, .045, .088, .045) + .4 * g(0, -.105, .09, .02) + .35 * (g(.044, -.034, .066, .02) + g(-.044, -.034, .066, .02)) + .5 * tired, 0, 1)
    if ao is not None:
        ao = np.maximum(ao, .64 * sc_)             # the scalp shows between the locks: not a black hole
    rough = .57 - .15 * tz + (n2 - .5) * .12 + pores * .10 + dirt * .16 - lips * .16 + sc_ * .38 - burns * .08
    occ = np.ones((size, size), np.float32) if ao is None else ao.copy()
    x0, y0, w, _ = CELLS['eye']
    es, x_, y_ = int(round(w * size)), int(round(x0 * size)), int(round(y0 * size))
    ec, er = paint_eye(es, ((.42, .52, .42), (.165, .345, .385)), iris_r=.45, seed=5, tired=.35)        # sea green blue
    col[y_:y_ + es, x_:x_ + es], rough[y_:y_ + es, x_:x_ + es], nor[y_:y_ + es, x_:x_ + es], M[y_:y_ + es, x_:x_ + es] = ec, er, (.5, .5, 1), True
    occ[y_:y_ + es, x_:x_ + es] = np.maximum(occ[y_:y_ + es, x_:x_ + es], .80)
    mo = zone('mouth')
    rough[mo], occ[mo] = .55, .35
    col[mo] = (mid * np.array([.34, .22, .22]))[mo]
    for sl, c_ in paint_mouth(size, TCELL, GCELL):
        col[sl], rough[sl], nor[sl], M[sl], occ[sl] = c_, np.where(c_.max(-1) < .21, .95, .38), (.5, .5, 1), True, .50
    col = push_pull(np.clip(col, 0, 1), M)
    orm = push_pull(np.stack([occ, np.clip(rough, .04, .95), np.zeros_like(occ)], -1), M)
    return col, nor, orm


REAL = 1 / U                                     # back to the real size: 1.35 m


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
        p.w = np.pad(p.w, ((0, 0), (0, len(rig.names) - p.w.shape[1])))
        if p.material == 'skin':                 # vertices split by a UV seam must move together, or a slit opens in motion
            _, inv = np.unique(np.round(p.pos, 5), axis=0, return_inverse=True)
            inv = inv.ravel()
            acc_ = np.zeros((inv.max() + 1, p.w.shape[1]))
            np.add.at(acc_, inv, p.w)
            p.w = (acc_ / acc_.sum(1, keepdims=True))[inv]
    return write_glb(path, rig, mesh, mats, extras=extras)


def uv_metres(p):
    """Metres per unit of the UV layout, for the tiling detail of realMaterials.js."""
    a, b, c = (p.pos[p.tris[:, i]] * REAL for i in range(3))
    u, v, w = (p.uv[p.tris[:, i]] for i in range(3))
    s3, s2 = np.linalg.norm(np.cross(b - a, c - a), axis=1).sum(), np.abs((v - u)[:, 0] * (w - u)[:, 1] - (v - u)[:, 1] * (w - u)[:, 0]).sum()
    return round(float(math.sqrt(s3 / s2)), 4)


RICH = {} if ULTRA else {'ultra': 'pilot/assets/ultra/hilka.glb'}     # realMaterials.js puts the denser meshes in the place of the basic ones on the top tier
SKIN_EXTRA = {'metres': uv_metres(skin_parts[0]), 'eyes': [[round(float(x), 5) for x in CELLS['eye']]] * 2, 'eyeAt': [[round(float(q), 5) for q in (*((EYES[s][0] + P['head'] - J['head']) * REAL), EYES[s][1] * REAL)] for s in 'LR'], **RICH}
HAIR_MAT = lambda c_, s_: dict(color=c_, normal=s_, roughness=.6, alphaMode='MASK', alphaCutoff=.40, doubleSided=True, quality=86, normalQuality=84, extras={'hair': 2, 'layers': HAIR_STEPS, 'brow': list(BROW), **RICH})
face_y = (P['head'][1] - J['head'][1] + EY) * REAL

if 'face' in sys.argv:
    t0 = time.time()
    FS = 2048 if 'fine' in sys.argv else 1024
    c_, n_, o_ = paint_skin(FS)
    log('skin', round(time.time() - t0, 1), 's')
    hc_, hn_ = paint_hair()
    save_img(c_, TMP + 'tex_skin.jpg')
    save_img(hc_, TMP + 'tex_hair.png')
    MT = {'skin': dict(color=c_, normal=n_, orm=o_, metallic=0), 'hair': HAIR_MAT(hc_, hn_), 'brass': dict(factor=[.72, .5, .2, 1], roughness=.4, metallic=1)}
    br_ = [p for k, p in parts.items() if k.startswith(('ring', 'circlet', 'gemseat'))]
    finish(TMP + 'head.glb', [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts), Part.join('m_brass', 'brass', br_)], MT)
    sys.exit()


# ==== atlases ====================================================================================================================================
def piece_part(name, v, f, lab, down, w, ratio=1.0, kind=None):
    fuv, uv, piece = unwrap_pieces(v, f, lab, down)
    p = Part.from_faces(name, 'cloth_coat', v, f, fuv, uv, w)
    p.piece = np.zeros(len(p.pos), int)
    p.piece[p.tris.ravel()] = np.repeat(np.concatenate([piece, piece]), 3)
    if ratio < 1:
        p = decimate_part(p, ratio)
    p.kind = kind or name
    return p


def cloth_parts():
    out = []
    c = up_v[up_f].mean(1)
    n = norm(np.cross(up_v[up_f[:, 1]] - up_v[up_f[:, 0]], up_v[up_f[:, 2]] - up_v[up_f[:, 0]]))
    lab, hidden = np.where(n[:, 2] > -.05, 0, 1), c[:, 1] < Y_BELT - .022
    for s, sd, k in (('L', 1, 2), ('R', -1, 4)):
        t, ax = arm_param(c, s)
        m = (t > .17) & (np.sign(c[:, 0]) == sd)
        hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
        lab = np.where(m, np.where((c - ax) @ hinge > 0, k, k + 1), lab)
    # nobody sees the coat under the leather of the apron
    ang = np.abs(np.arctan2(c[:, 0], c[:, 2]))
    hidden |= (lab == 0) & (ang < HALF - math.radians(14)) & (c[:, 1] < Y_TOP - .06) & (c[:, 1] > Y_BELT + .02)
    f, lab = up_f[~hidden], lab[~hidden]
    dl, dr = J['handL'] - J['upperArmL'], J['handR'] - J['upperArmR']
    out.append(piece_part('upper', up_v, f, lab, {0: (0, -1, 0), 1: (0, -1, 0), 2: dl, 3: dl, 4: dr, 5: dr}, up_w, kind='quilt'))
    # skirt: outer cloth, lining, hem
    nn = vertex_normals(sk_v, sk_f)
    nn = nn if (nn * (sk_v * [1, 0, 1])).sum() > 0 else -nn
    Nn = nn.reshape(NR, NC, 3)
    ang, tt = sk_meta[:, 0], sk_meta[:, 1]
    w = skirt_weights(ang, tt)
    LEN = SK_TOP - Y_HEM
    for nm, st_ in (('skirt', 1), ('lining', 2)):
        G = SK if nm == 'skirt' else (SK - Nn * .006)[::st_, ::st_]
        I = np.arange(NR * NC).reshape(NR, NC)[::st_, ::st_].ravel()
        p = grid_part(nm, 'cloth_coat', G, wrap=True, w=w[I])
        want = 1 if nm == 'skirt' else -1
        if np.einsum('ij,ij->', p.nrm, p.pos * [1, 0, 1]) * want < 0:
            p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
        r_i = np.repeat(np.arange(G.shape[0]), G.shape[1] + 1) * st_ / (NR - 1)
        c_i = np.tile(np.arange(G.shape[1] + 1), G.shape[0]) * st_ / NC
        p.param, p.edge = np.c_[c_i, r_i], (1 - r_i) * LEN
        p.kind = nm
        out.append(p)
    ring_ = np.stack([SK[-1], SK[-1] - Nn[-1] * .006])
    p = grid_part('rim', 'cloth_coat', ring_, wrap=True, w=np.concatenate([w[-NC:], w[-NC:]]))
    if p.nrm[:, 1].mean() > 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    p.param, p.edge, p.kind = np.c_[np.tile(np.arange(NC + 1) / NC, 2), np.ones(2 * NC + 2)], np.zeros(2 * NC + 2), 'rim'
    out.append(p)
    lab = np.where(tr_v[tr_f].mean(1)[:, 0] > 0, 0, 2) + (vertex_normals(tr_v, tr_f)[tr_f].mean(1)[:, 2] < 0)
    slim = tr_v.copy()                           # nobody sees the thighs under the skirt: thinner there, so that a raised knee does not come through
    for s, sd in SIDES:
        a_, b_ = J['thigh' + s], J['shin' + s]
        t = np.clip((tr_v - a_) @ (b_ - a_) / np.dot(b_ - a_, b_ - a_), 0, 1)
        ax_ = a_ + t[:, None] * (b_ - a_)
        slim -= norm(tr_v - ax_) * (.024 * smoothstep(Y_HEM - .005, Y_HEM + .055, tr_v[:, 1]) * (np.sign(tr_v[:, 0]) == sd))[:, None]
    out.append(piece_part('trousers', slim, tr_f, lab, {k: (0, -1, 0) for k in range(4)}, tr_w, .62))
    return out + [p for p in parts.values() if p.material == 'cloth_coat']


def attr_maps(plist, size):
    """Per-texel attributes of every part: pos, normal, param, edge, metric uv, metres per texel, kind id."""
    A, M, K = np.zeros((size, size, 16), np.float32), np.zeros((size, size), bool), np.full((size, size), -1, np.int16)
    kinds_ = sorted({p.kind for p in plist})
    for k in kinds_:
        ps = [p for p in plist if p.kind == k and not getattr(p, 'twin', None)]
        for p in ps:
            p.param = getattr(p, 'param', np.zeros((len(p.pos), 2)))
            p.edge = getattr(p, 'edge', np.full(len(p.pos), .05))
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
        self.sel, self.p, self.n, self.prm, self.edge, self.mu, self.mv = sel, a[:, :3], a[:, 3:6], a[:, 6:8], a[:, 8], a[:, 9], a[:, 10]
        self.u, self.v, self.w_ = a[:, 12], a[:, 13], a[:, 15]
        m = len(a)
        self.col, self.h, self.rough, self.metal, self.alpha = np.zeros((m, 3), np.float32), np.zeros(m, np.float32), np.full(m, .8, np.float32), np.zeros(m, np.float32), np.ones(m, np.float32)
        self.det = None                          # tangent normal of the scanned material

    def noise(self, f, o=3, seed=0):
        return fbm(self.p * f, o, seed).astype(np.float32)

    def fabric(self, tex, colour, keep=1.0, turn=False):
        d, n, r = tex.at(self.mv, self.mu, colour, keep) if turn else tex.at(self.mu, self.mv, colour, keep)
        self.col, self.det, self.rough = d.copy(), n[..., [1, 0, 2]] if turn else n, r * 1.0

    def tint(self, c, k):
        self.col = self.col * lerp(np.ones(3), np.asarray(c, float), np.clip(k, 0, 1)[:, None]).astype(np.float32)

    def cover(self, c, k):
        self.col = lerp(self.col, np.asarray(c, np.float32), np.clip(k, 0, 1)[:, None]).astype(np.float32)


groove = lambda d, w: np.exp(-(d / w) ** 2)       # 0..1 line profile at distance d


def stitch(L, dist, along, depth=.0008, pitch=.0085, w=.0014, thread=None):
    """A row of stitches: thread dashes in a shallow groove."""
    on = np.mod(along / pitch, 1) < .62
    g = groove(dist, w)
    L.h += -depth * g + depth * 1.5 * g * on * groove(dist, w * .55)
    L.col *= (1 - .22 * g * ~on)[:, None]
    L.col = lerp(L.col, L.col * 1.35 + .02 if thread is None else np.asarray(thread, np.float32), (g * on * .6)[:, None])


def compose(A, M, K, kinds_, paint, size, base=None, ao=None, detail=1.0):
    col = np.zeros((size, size, 3), np.float32)
    H, Rr, Me, Al = (np.zeros((size, size), np.float32) for _ in range(4))
    Al += 1
    det = np.zeros((size, size, 3), np.float32) + np.array([.5, .5, 1], np.float32)
    for i, k in enumerate(kinds_):
        sel = K == i
        if not sel.any():
            continue
        L = Layer(A, sel)
        L.ao = np.ones(sel.sum(), np.float32) if ao is None else ao[sel]
        paint(k, L)
        col[sel], H[sel], Rr[sel], Me[sel], Al[sel] = np.clip(L.col, 0, 1), L.h, np.clip(L.rough, .05, 1), np.clip(L.metal, 0, 1), L.alpha
        if L.det is not None:
            det[sel] = L.det
    tx = push_pull(A[..., 11:12], M)[..., 0]
    nor = height_to_normal(push_pull(H[..., None], M)[..., 0], np.maximum(tx, 1e-5))
    nor = blend_normals(nor, det, detail)
    if base is not None:
        nor = blend_normals(base, nor)
    orm = np.stack([ao if ao is not None else np.ones_like(Rr), Rr, Me], -1)
    nor = np.where(M[..., None], nor, np.array([.5, .5, 1], np.float32))
    return push_pull(col, M), nor, push_pull(orm, M), Al


WOOL, LINEN, LEATHER, SCUFF = Textile('caban', .30 * U), Textile('rough_linen', .15 * U), Textile('brown_leather', .22 * U), Textile('fabric_leather_02', .5 * U)
WOOD, PLANK = Textile('rough_wood', .60 * U), Textile('weathered_brown_planks', 1.0 * U)
OCHRE, RED, BROWN, BRASS = (.410, .272, .118), (.315, .074, .054), (.150, .118, .095), (.530, .390, .190)
PITCH = .088                                     # size of the quilted diamonds


def ornament(L, x, y, h_):
    """Woven border: a row of diamonds between two lines. x along, y 0..1 across the band of height h_. Returns 0..1 where the bright thread lies."""
    per = h_ * 1.25
    u = np.abs(np.mod(x / per, 1) - .5) * 2
    v = np.abs(y - .5) * 2
    dia = np.abs(u + v - .62)
    return np.clip((dia < .13) * 1.0 + (u + v < .22) + ((v > .80) & (v < .92)) + ((1 - u) + v < .22), 0, 1).astype(np.float32)


def paint_cloth(k, L):
    n1, n2 = L.noise(7, 4, 1), L.noise(36, 3, 2)
    y = L.p[:, 1]
    if k == 'collar':
        L.ao = np.maximum(L.ao, .86)              # its lower end lies under the coat and must not darken what is seen of it
    occ = 1 - np.clip(L.ao, 0, 1)
    if k in ('quilt', 'collar'):
        L.fabric(LINEN, OCHRE, .9)
        L.rough = np.clip(.86 + (n2 - .5) * .1, 0, 1)
        L.col *= (1 + (n1 - .5) * .36 + (n2 - .5) * .16)[:, None]
        L.cover((.60, .455, .245), .30 * smoothstep(.45, .95, L.n[:, 1]) + .14 * smoothstep(.55, .8, n1))      # faded on the shoulders
        L.tint((.60, .52, .44), .55 * smoothstep(.52, .74, L.noise(12, 4, 8)))                                # stains of grease and coal
        L.tint((.46, .40, .37), occ * .75)
        sp = smoothstep(.800, .815, L.noise(95, 2, 41)) * (L.n[:, 2] > -.2)                                     # little holes burnt by sparks
        L.cover((.045, .030, .022), sp * .9)
        L.h -= sp * .0012
    if k == 'quilt':
        a_, b_ = (L.mu + L.mv * .72) / PITCH, (L.mu - L.mv * .72) / PITCH
        da, db = np.abs(np.mod(a_, 1) - .5), np.abs(np.mod(b_, 1) - .5)                                     # .5 on the seams
        puff = np.clip((1 - (2 * da) ** 2.4) * (1 - (2 * db) ** 2.4), 0, 1) ** .55
        L.h += .0072 * puff + (n2 - .5) * .0012
        L.tint((.66, .59, .52), (1 - smoothstep(.0, .42, puff)) * .62)
        for d_, al in (((.5 - da) * PITCH * .81, L.mv), ((.5 - db) * PITCH * .81, L.mv)):
            stitch(L, d_, al, .0008, .0135, .0018, (.70, .56, .34))
        L.cover((.61, .46, .25), .22 * smoothstep(.75, 1, puff) * n1)
    if k == 'collar':
        v = L.prm[:, 1]
        th = np.arctan2(L.p[:, 0], L.p[:, 2])
        ch = np.abs(np.mod(L.mu / .030, 1) - .5)                                                               # upright channels
        L.h += .0050 * (1 - (2 * ch) ** 2.2) ** .6 * (v < .72)
        L.tint((.62, .55, .48), smoothstep(.36, .5, ch) * .6)
        stitch(L, (.5 - ch) * .030, L.mv, .0008, .0125, .0016, (.70, .56, .34))
        band = (v > .66) * 1.0
        L.cover(np.array((.215, .125, .072)) * (1 + (n2[:, None] - .5) * .6), band * .97)                       # leather binding
        L.rough = np.where(band > 0, .58 + (n2 - .5) * .2, L.rough)
        L.h += .0012 * band
        stitch(L, np.abs(v - .69) * .20, L.mu, .0008, .0095, .0015, (.55, .42, .26))
    if k in ('skirt', 'rim', 'lining'):
        L.fabric(WOOL, RED if k != 'lining' else (.185, .085, .060), .55)
        L.rough = np.clip(.88 + (n2 - .5) * .1, 0, 1)
        L.col *= (1 + (n1 - .5) * .42 + (n2 - .5) * .18)[:, None]
        L.tint((.46, .42, .44), occ * .7)
        L.h += (n2 - .5) * .0007
        if k == 'lining':
            L.col *= .8
    if k == 'skirt':
        fe = L.edge
        per_ = (.062 - .016) * 1.25
        x = L.mu * per_ * round(L.mu.max() / per_) / L.mu.max()                                               # whole diamonds all around
        lo_, hi_ = .016, .062                                                                                  # woven border above the hem
        inb = ((fe > lo_) & (fe < hi_)).astype(np.float32)
        th_ = ornament(L, x, (fe - lo_) / (hi_ - lo_), hi_ - lo_)
        rib = .82 + .18 * np.sin(x * 2 * math.pi / .0042) * np.sin(fe * 2 * math.pi / .0042)
        L.cover((.105, .050, .040), inb * .85)
        L.col = lerp(L.col, np.array([.610, .440, .190], np.float32) * (rib * (1 + (n1 - .5) * .5))[:, None], (inb * th_ * .95)[:, None])
        L.h += inb * (.0011 + .0007 * th_ + .0004 * (rib - .8))
        L.rough = lerp(L.rough, .62, inb * th_)
        for e_ in (lo_ - .003, hi_ + .003, .006):
            stitch(L, np.abs(fe - e_), x, .0008, .0095, .0014, (.50, .34, .15))
        dust = (1 - smoothstep(.0, .22, fe)) * (.35 + .9 * (n1 - .3))
        L.cover((.225, .165, .115), np.clip(dust * .55, 0, .6))
        scorch = smoothstep(.66, .78, L.noise(9, 3, 55)) * (1 - smoothstep(.02, .10, fe))
        L.tint((.35, .28, .26), scorch * .8)
    if k == 'trousers':
        L.fabric(WOOL, BROWN, .7)
        L.col *= (1 + (n1 - .5) * .4 + (n2 - .5) * .15)[:, None]
        L.tint((.5, .48, .46), occ * .6)


SCR = scratches(1024, 1500)
SCRF = lambda L, t: sample(SCR, L.mu / t, L.mv / t)[:, 0]
LEATHERS = {'boot': (.150, .088, .052), 'belt': (.215, .112, .058), 'strap': (.210, .112, .058), 'apron': (.185, .102, .056), 'bootcuff': (.270, .085, .058), 'sole': (.055, .042, .036), 'grip': (.095, .058, .040), 'shieldback': (.165, .105, .068)}
STEELS = ('plate', 'lame', 'pauldron', 'bracer', 'boss', 'blade')
BRASSES = ('brass', 'rim', 'circlet')


def shield_xy(L):
    q = (rig.to_rest('w_shield_round', L.p.astype(float)) - WS) / U
    return q @ Sx, q @ Sy


def paint_gear(k, L):
    n1, n2, n3 = L.noise(10, 4, 1), L.noise(55, 3, 2), L.noise(220, 2, 3)
    wear = 1 - smoothstep(.0010, .0052, L.edge + (n2 - .5) * .005)
    occ = 1 - np.clip(L.ao, 0, 1)
    if k in LEATHERS:
        tone = LEATHERS[k]
        L.fabric(LEATHER, tone, 1.25)
        sc = luminance(SCUFF.at(L.mu, L.mv)[0])
        sc = np.clip((sc / sc.mean() - 1) * 1.6, -.6, 1.2)
        L.rough = np.clip(.62 + (n2 - .5) * .25 + .12 * n1 - .1 * sc, .36, .95)
        L.col *= (1 + (n1 - .5) * .5 + sc * .35)[:, None]
        L.cover(np.array(tone) * 2.2 + .03, wear * .70 + .35 * smoothstep(.62, .8, n2) * smoothstep(.45, .7, n1))
        L.cover(np.array(tone) * 1.9, SCRF(L, .40) * .35)
        L.tint((.45, .42, .40), occ * .8)
        L.h += (n2 - .5) * .0008 - SCRF(L, .40) * .0002
    if k == 'apron':                              # scorched by the forge
        L.tint((.42, .36, .34), smoothstep(.50, .72, L.noise(6, 4, 19)) * .8)
        sp = smoothstep(.715, .735, L.noise(48, 2, 43))
        L.cover((.040, .028, .022), sp * .9)
        L.h -= sp * .0009
        stitch(L, np.abs(L.edge - .0085), L.mu + L.mv, .0010, .0115, .0018, (.48, .34, .20))
    if k in ('belt', 'strap', 'bootcuff'):
        stitch(L, np.abs(L.edge - .0085), L.mu, .0008, .0105, .0016, (.50, .36, .22))
    if k == 'belt':                               # tooled: a running knot
        v = np.abs(L.prm[:, 1] - .5) * 2
        mid_ = (v < .52)
        kn = np.abs(np.abs(np.mod(L.mu / .085, 1) - .5) * 2 - (.5 + .5 * v / .52))
        L.h -= .0014 * groove(kn, .10) * mid_
        L.tint((.45, .42, .40), groove(kn, .10) * mid_ * .7)
    if k == 'bootcuff':
        L.tint((.55, .46, .42), smoothstep(.5, .75, n1) * .6)
    if k == 'boot':
        y, z = L.p[:, 1], L.p[:, 2]
        mud = (1 - smoothstep(SOLE + .01, .19, y + (n1 - .5) * .14)) * (.55 + .7 * (n2 - .2))
        L.cover((.215, .165, .118), mud * .80)
        L.rough = lerp(L.rough, .93, mud)
        L.h += mud * n2 * .0010
        cap_ = np.abs(z - (bo_v[:, 2].max() - .080)) + (y > SOLE + .11)
        L.h -= .0012 * groove(cap_, .0018)
        stitch(L, np.abs(cap_ - .006), L.p[:, 0], .0010, .0105, .0018)
        seam = np.where(L.n[:, 0] > .2, np.abs(z - .010 - .05 * (.14 - y).clip(0)), 1)
        L.h -= .0014 * groove(seam, .0020)
        stitch(L, np.abs(seam - .007), y, .0010, .0105, .0018)
    if k == 'sole':
        L.rough = np.clip(L.rough + .25, 0, 1)
        L.cover((.20, .155, .11), .6 * n1)
        nail = np.mod(L.mu / .030, 1)
        L.h += .0010 * (np.hypot((nail - .5) * .030, L.p[:, 1] - SOLE * .8) < .0035)
    if k == 'grip':
        fr_ = np.mod(L.mv / .0165 + L.prm[:, 0], 1)
        L.h += .0020 * (np.minimum(fr_, .25) / .25) - .0016 * groove(np.minimum(fr_, 1 - fr_), .06)
        L.tint((.45, .4, .38), groove(np.minimum(fr_, 1 - fr_), .10))
        L.rough = .55 + (n2 - .5) * .2
    if k == 'haft':
        L.fabric(WOOD, (.235, .140, .078), 1.1, turn=False)
        L.rough = np.clip(.50 + (n2 - .5) * .22, .3, .9)
        L.col *= (1 + (n1 - .5) * .4)[:, None]
        L.cover((.075, .048, .034), .7 * smoothstep(.45, .7, n1))
        L.cover((.40, .265, .155), SCRF(L, .5) * .35)
        L.h += (n3 - .5) * .0004
    if k == 'shieldback':
        L.fabric(PLANK, (.225, .150, .095), 1.0)
        L.rough[:] = .82
        L.tint((.4, .36, .33), occ * .8)
    if k == 'shieldwood':
        x, y = shield_xy(L)
        rr_, th = np.hypot(x, y), np.arctan2(x, y)
        d_, nr_, ro_ = PLANK.at(y * U, x * U, (.30, .205, .135), 1.0)
        L.col, L.det, L.rough = d_.copy(), nr_, np.clip(ro_ + .05, 0, 1)
        W_ = .0555                                                                                               # planks
        pl = np.mod(x / W_ + .5, 1) - .5
        idp = np.floor(x / W_ + .5)
        jn = (.5 - np.abs(pl)) * W_
        paint = RED * np.ones((len(x), 1), np.float32)
        ringp = ((rr_ > .172) & (rr_ < .252))
        paint = np.where(ringp[:, None], np.array([.205, .052, .042], np.float32), paint)                           # darker ring for the runes
        for r_0, w_ in ((.170, .0032), (.254, .0032)):
            paint = np.where((np.abs(rr_ - r_0) < w_)[:, None], np.array([.560, .400, .170], np.float32), paint)
        star = np.abs(np.mod(th / (math.pi / 4) + .5, 1) - .5) * (math.pi / 4) * rr_                               # eight brass rays between boss and ring
        ray = (rr_ > .098) & (rr_ < .166) & (star < .0090 * (1 - (rr_ - .098) / .070))
        paint = np.where(ray[:, None], np.array([.560, .400, .170], np.float32), paint)
        chip = smoothstep(.60, .70, L.noise(13, 5, 23) + .30 * SCRF(L, .5) + .12 * groove(jn, .004) + .10 * smoothstep(.24, .27, rr_))
        lay = 1 - chip
        grain = luminance(d_)
        L.col = lerp(L.col * .85, paint * (.62 + .9 * grain / max(grain.mean(), 1e-3) * .42)[:, None] * (1 + (n1[:, None] - .5) * .40) * (1 + .10 * np.sin(idp * 7.3))[:, None], (lay * .96)[:, None]).astype(np.float32)
        L.rough = lerp(L.rough, .56 + (n2 - .5) * .2, lay)
        L.h += lay * .0007 - .0022 * groove(jn, .0014) - SCRF(L, .35) * .0006
        L.tint((.30, .26, .25), groove(jn, .0022) * .8 + occ * .6)
        sl = np.zeros(len(x))
        for a_, o_, l_, m_ in ((.6, .07, .12, .02), (-1.1, -.10, .16, -.05), (2.0, .02, .10, .15), (.2, -.16, .08, -.12)):       # cuts of old fights
            q1, q2 = x * math.cos(a_) + y * math.sin(a_), -x * math.sin(a_) + y * math.cos(a_)
            sl = np.maximum(sl, groove(q2 - o_, .0016) * (np.abs(q1 - m_) < l_ / 2))
        L.h -= sl * .0020
        L.cover((.36, .255, .165), sl * .85)
    if k in STEELS or k in BRASSES:
        brassy = k in BRASSES
        L.metal[:] = 1
        base_ = np.array((.500, .372, .185) if brassy else (.345, .350, .362))
        L.col = np.tile(base_, (len(L.h), 1)).astype(np.float32)
        s1, s2 = SCRF(L, .30), SCRF(L, .75)
        dark_ = np.clip(smoothstep(.40, .74, n1) * .50 + occ * 1.2 + (n2 - .5) * .45, 0, 1)
        L.cover(base_ * (.30 if brassy else .33) * np.array([1.05, 1, .92]), dark_ * .85)                           # patina
        L.cover(np.clip(base_ * 1.65, 0, .92), np.clip(wear * .85 + s1 * .38 + s2 * .3, 0, 1))
        L.rough = np.clip(.40 + dark_ * .30 + (n2 - .5) * .18 - wear * .14 - s1 * .06, .16, .9)
        ham = L.noise(30, 1, 9)                                                                                  # hammer marks: her own work
        L.h += (n1 - .5) * .0016 + (ham - .5) * (.0030 if not brassy else .0012) - (s1 + s2) * .00015
        if not brassy:
            heat = smoothstep(.55, .80, L.noise(5, 3, 61))                                                       # temper colours of the forge
            L.tint((.92, .84, .98), heat * .5)
            rust = smoothstep(.66, .84, L.noise(44, 4, 13)) * smoothstep(.4, .7, n1)
            L.cover((.23, .125, .07), rust * .45)
            L.metal *= 1 - rust * .6
            L.rough = lerp(L.rough, .85, rust)
    if k in ('plate', 'lame', 'pauldron', 'bracer', 'boss'):                                                          # brass border, rivets, an engraved line inside
        wd = .0125 if k in ('plate', 'lame') else .0135
        br_ = 1 - smoothstep(wd - .0008, wd + .0006, L.edge)
        L.cover(np.array(BRASS), br_ * (1 - dark_ * .5))
        L.h += .0016 * br_
        L.h -= .0011 * groove(L.edge - wd - .0006, .0012) + .0010 * groove(L.edge - wd - .0100, .0014)
        L.tint((.36, .34, .32), groove(L.edge - wd - .0012, .0016) * .8 + groove(L.edge - wd - .0100, .0016) * .7)
        along_ = np.where(np.minimum(L.u, 9) < 1e6, L.mu, L.mu)
        side_ = (np.minimum(L.v, L.w_ - L.v) > L.edge + 1e-4)                                                     # nearer to a side than to top or bottom
        x_ = np.where(side_, L.mv, along_)
        u_ = np.mod(x_ / .046 + .5, 1) - .5
        rv = np.hypot(u_ * .046, L.edge - .0068)
        L.h += .0024 * np.sqrt(np.clip(1 - (rv / .0048) ** 2, 0, 1))
        L.cover((.62, .48, .26), (rv < .0050) * .9)
        L.tint((.35, .33, .30), groove(rv - .0060, .0014) * br_)
    if k == 'rim':
        v = L.prm[:, 1]
        kn = np.abs(np.abs(np.mod(L.prm[:, 0] * 48, 1) - .5) * 2 - np.clip((v - .30) / .25, 0, 1))
        L.h -= .0014 * groove(kn, .12) * (v > .28) * (v < .58)
        L.tint((.40, .36, .32), groove(kn, .12) * (v > .28) * (v < .58) * .8)
    if k == 'circlet':
        kn = np.abs(np.abs(np.mod(L.mu / .030, 1) - .5) * 2 - np.clip((L.prm[:, 1] - .36) / .28, 0, 1))
        L.h -= .0006 * groove(kn, .14) * (np.abs(L.prm[:, 1] - .5) < .16)
        L.tint((.40, .36, .32), groove(kn, .14) * (np.abs(L.prm[:, 1] - .5) < .16) * .8)
    if k == 'blade':
        q = (rig.to_rest('w_axe', L.p.astype(float)) - WA) / U
        yy, zz = q @ Ay - HY, q @ Az
        zb = np.array([h_[0] for h_ in HEAD_])
        up_, lo_, bu = (np.interp(zz, zb, [h_[i] for h_ in HEAD_]) for i in (1, 2, 4))
        tE = np.clip((yy - (up_ + lo_) / 2) / np.maximum((up_ - lo_) / 2, 1e-3), -1, 1)
        edge_ = .200 + .0272 * (1 - tE ** 2) - zz                                                                 # way to the cutting edge
        L.cover((.80, .80, .81), (1 - smoothstep(.018, .026, edge_ + (n2 - .5) * .004)) * .75)
        L.rough = np.where(edge_ < .020, .24 + (n2 - .5) * .1, L.rough)
        L.h -= .0012 * groove(edge_ - .024, .0012) + .0010 * groove(np.minimum(up_ - yy, yy - lo_) - .0095, .0011) * (zz > .035)
        L.tint((.36, .34, .33), (groove(edge_ - .024, .0014) + groove(np.minimum(up_ - yy, yy - lo_) - .0095, .0013) * (zz > .035)) * .7)
        nick = smoothstep(.66, .72, L.noise(40, 2, 77)) * (edge_ < .006)
        L.tint((.4, .38, .36), nick)


GLYPHS = [                                       # own rune strokes in a unit square (x right, y down)
    [[(.5, .06), (.5, .94)], [(.5, .22), (.82, .42), (.5, .60)], [(.5, .40), (.18, .60), (.5, .80)]],
    [[(.25, .08), (.25, .92)], [(.25, .30), (.75, .10)], [(.25, .55), (.75, .35), (.75, .92)]],
    [[(.5, .05), (.18, .5), (.5, .95), (.82, .5), (.5, .05)], [(.5, .30), (.5, .70)]],
    [[(.22, .08), (.78, .92)], [(.78, .08), (.22, .92)], [(.12, .5), (.40, .5)], [(.60, .5), (.88, .5)]],
    [[(.5, .06), (.5, .94)], [(.5, .10), (.84, .36)], [(.5, .10), (.16, .36)], [(.5, .50), (.80, .74)], [(.5, .50), (.20, .74)]],
    [[(.30, .06), (.30, .94)], [(.70, .06), (.70, .94)], [(.30, .30), (.70, .55)], [(.30, .55), (.70, .30)]],
    [[(.5, .06), (.5, .62)], [(.5, .94), (.20, .62), (.80, .62), (.5, .94)], [(.24, .24), (.76, .24)]],
    [[(.20, .94), (.20, .30), (.50, .06), (.80, .30), (.80, .94)], [(.20, .60), (.80, .60)]]]


def paint_glow(size=512):
    """Atlas of the light. Row 0: four signs in diamonds (plates); row 1: strip for the axe, strip for the bracers; row 2: the ring of the shield, eight signs; row 3: stone, sign of the pauldron."""
    from PIL import ImageDraw
    S = size * 2
    im = Image.new('L', (S, S), 0)
    d = ImageDraw.Draw(im)
    c = S / 4

    def glyph(g, x, y, w, h, t):
        for st_ in g:
            pts = [(x + a_ * w, y + b_ * h) for a_, b_ in st_]
            d.line(pts, fill=255, width=t, joint='curve')
            for q in pts:
                d.ellipse([q[0] - t / 2, q[1] - t / 2, q[0] + t / 2, q[1] + t / 2], fill=255)

    def frame_(x, y, w, h, t, v=210):
        d.line([(x + w / 2, y), (x + w, y + h / 2), (x + w / 2, y + h), (x, y + h / 2), (x + w / 2, y), (x + w, y + h / 2)], fill=v, width=t, joint='curve')
    for i, g in enumerate((2, 4, 6, 0)):
        frame_(c * (i + .10), c * .10, c * .80, c * .80, S // 170)
        glyph(GLYPHS[g], c * (i + .33), c * .28, c * .34, c * .44, S // 105)
    for i, g in enumerate((1, 4, 5, 7)):
        glyph(GLYPHS[g], c * (.10 + i * .47), c * 1.22, c * .30, c * .56, S // 120)
    for y in (1.10, 1.90):
        d.line([c * .06, c * y, c * 1.94, c * y], fill=190, width=S // 240)
    for i, g in enumerate((0, 3, 6, 4)):
        glyph(GLYPHS[g], c * (2.12 + i * .47), c * 1.22, c * .30, c * .56, S // 120)
    for i in range(8):
        glyph(GLYPHS[i], c * (.5 * i + .13), c * 2.14, c * .24, c * .72, S // 110)
    frame_(c * 1.08, c * 3.08, c * .84, c * .84, S // 150)
    glyph(GLYPHS[7], c * 1.32, c * 3.26, c * .36, c * .46, S // 95)
    core = np.asarray(im.resize((size, size), Image.LANCZOS), np.float32) / 255
    worn = fbm(np.stack(np.meshgrid(np.arange(size) / 21.0, np.arange(size) / 21.0, [0]), -1).reshape(-1, 3), 3, 4).reshape(size, size)
    core = core * smoothstep(.18, .40, worn)
    soft = np.clip(blur(core, size / 230) * .9 + blur(core, size / 70) * .70 + blur(core, size / 30) * .40, 0, 1)
    al = np.maximum(core, soft) * .80
    col = lerp(np.array([.05, .34, 1.0]), np.array([.50, .86, 1.0]), (core ** 2)[..., None])
    q = size // 4                                 # the stone: deep blue with a bright heart and cut faces
    y, x = np.mgrid[0:q, 0:q]
    u, v = (x + .5) / q, (y + .5) / q
    facet = .5 + .5 * np.cos(np.floor(u * 10) * 2.4 + np.floor(v * 3) * 1.7)
    stone = lerp(np.array([.010, .060, .240]), np.array([.10, .42, .95]), (smoothstep(.15, 1, v) * (.55 + .45 * facet))[..., None])
    col[3 * q:, :q], al[3 * q:, :q] = stone, 1.0
    return np.concatenate([col, al[..., None]], -1).astype(np.float32)


def glow_parts():
    out = []

    def put(name, G, uv, w, wrap=False, face=None):
        p = grid_part(name, 'glow_rune', G, wrap=wrap, uv=uv, w=np.repeat(np.pad(w, ((0, 0), (0, len(rig.names) - w.shape[1])))[:1], G.shape[0] * G.shape[1], 0) if len(w) == 1 else w)
        if np.einsum('ij,ij->', p.nrm, np.broadcast_to(face, p.nrm.shape) if np.ndim(face) == 1 else face) < 0:
            p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
        out.append(p)

    def window(G, u0, u1, v0, v1, n):
        """Part of a grid by its normalised coordinates, resampled n x n."""
        A_ = np.linspace(v0, v1, n) * (G.shape[0] - 1)
        B_ = np.linspace(u0, u1, n) * (G.shape[1] - 1)
        res = np.zeros((n, n, 3))
        for i, a_ in enumerate(A_):
            for j, b_ in enumerate(B_):
                r0, c0 = min(int(a_), G.shape[0] - 2), min(int(b_), G.shape[1] - 2)
                fr_, fc = a_ - r0, b_ - c0
                res[i, j] = lerp(lerp(G[r0, c0], G[r0, c0 + 1], fc), lerp(G[r0 + 1, c0], G[r0 + 1, c0 + 1], fc), fr_)
        return res
    square = lambda i, j, n, w=1, h=1: np.stack(np.meshgrid((i + np.linspace(.02, .98, n) * w) / 4, (j + np.linspace(.02, .98, n) * h) / 4), -1)
    for k, (name, G, w) in enumerate(PLATE):
        W_, H_ = np.linalg.norm(G[0, -1] - G[0, 0]), np.linalg.norm(G[-1, 0] - G[0, 0])
        s_ = .74 * min(W_, H_)
        put('g_' + name, window(G, .5 - s_ / W_ / 2, .5 + s_ / W_ / 2, .5 - s_ / H_ / 2, .5 + s_ / H_ / 2, 5) + V(0, 0, .0022), square(k, 0, 5), w, face=V(0, 0, 1))
    G, N, w = SIDES_UP['capR']
    G = G + N * .0066
    W_, H_ = np.linalg.norm(np.diff(G[G.shape[0] // 2], axis=0), axis=1).sum(), np.linalg.norm(np.diff(G[:, G.shape[1] // 2], axis=0), axis=1).sum()
    s_ = .66 * min(W_, H_)
    put('g_cap', window(G, .5 - s_ / W_ / 2, .5 + s_ / W_ / 2, .5 - s_ / H_ / 2, .5 + s_ / H_ / 2, 5)[:, ::-1], square(1, 3, 5), w[None], face=N[G.shape[0] // 2, G.shape[1] // 2])
    # bracers: signs around the back of the forearm
    n_ = BRACER.shape[1]
    sel = [int(round(q)) % n_ for q in np.linspace(-n_ * .20, n_ * .20, 6)]
    G = BRACER[[4, 6]][:, sel]
    G = lerp(G[0], G[1], np.linspace(.12, .88, 4)[:, None, None])
    c_ = (J['foreArmL'] + J['handL']) / 2
    ax = norm(J['handL'] - J['foreArmL'])
    rad = lambda q: norm((q - c_) - ((q - c_) @ ax)[..., None] * ax)
    G = G + rad(G) * .0022
    uv = np.stack(np.meshgrid((2 + np.linspace(.03, .97, 6) * 2) / 4, (1 + np.linspace(.02, .98, 4)) / 4), -1)
    wv = arm_weights(G, 'L')
    put('g_braceL', G, uv, wv, face=rad(G.reshape(-1, 3)))
    put('g_braceR', G * [-1, 1, 1], uv, np.pad(wv, ((0, 0), (0, len(rig.names) - wv.shape[1])))[:, SWAP()], face=rad(G.reshape(-1, 3)) * [-1, 1, 1])
    for sd in (1, -1):
        G = AXE_FACE[sd]
        uv = np.stack(np.meshgrid((np.linspace(.03, .97, 4) * 2) / 4, (1 + np.linspace(.02, .98, 3)) / 4), -1)
        put(f'g_axe{sd}', rig.to_bind('w_axe', G), uv, rig.one(1, 'w_axe'), face=rig.R['w_axe'].T @ (Ax * sd))
    n_ = sg(48, 32)
    an_ = np.linspace(0, 2 * math.pi, n_, endpoint=False)
    G = np.array([[sh_at(r_, x, bow(r_) + .0014) for x in an_] for r_ in (.247, .212, .177)])
    put('g_shield', rig.to_bind('w_shield_round', G), np.stack(np.meshgrid(np.linspace(0, 1, n_ + 1), (2 + np.array([.03, .5, .97])) / 4), -1), rig.one(1, 'w_shield_round'), wrap=True, face=rig.R['w_shield_round'].T @ Sz)
    n_ = GEM.shape[1]
    put('gem', GEM, np.stack(np.meshgrid(np.linspace(.01, .24, n_ + 1), .75 + np.array([.24, .15, .07, .01])), -1), rig.one(1, 'head'), wrap=True, face=V(0, 0, 1))
    return out


# ==== put it together ==============================================================================================================================
FAST = 'fast' in sys.argv
CS, GS, SS = (1024, 1024, 1024) if FAST else (2048, 2048, 2048)
lab = (vertex_normals(bo_v, bo_f)[bo_f].mean(1)[:, 0] > 0).astype(int)
bp = piece_part('bootL', bo_v, bo_f, lab, {0: (0, -1, 0), 1: (0, -1, 0)}, bo_w, .72, kind='boot')
bp.material = 'leather_metal'
parts['bootL'] = bp
mirror(bp, 'bootR')


def pack_same(name, plist, margin, density):
    """pack_parts that keeps the places: the basic build writes them down (WORK), the ultra build lays its denser meshes into the very same ones,
    because both are drawn with the pictures of the basic file. So: build the basic figure first, then ultra."""
    real = [p for p in plist if not getattr(p, 'twin', None)]
    f = os.path.join(WORK, f'hilka_layout_{name}.json')
    pieces = [(p, int(k), np.nonzero(getattr(p, 'piece', np.zeros(len(p.pos), int)) == k)[0]) for p in real for k in np.unique(getattr(p, 'piece', np.zeros(1, int)))]
    met = [p.uv[i].copy() for p, k, i in pieces]
    s_ = pack_parts(real, margin, density)
    if not ULTRA:
        json.dump({f'{p.name}/{k}': [float(x) for q in (m.min(0), m.max(0), p.uv[i].min(0), p.uv[i].max(0)) for x in q] for (p, k, i), m in zip(pieces, met)}, open(f, 'w'))
    else:
        if not os.path.exists(f):
            sys.exit('build the basic figure first: its atlas layout is needed')
        lay = json.load(open(f))
        assert set(lay) == {f'{p.name}/{k}' for p, k, i in pieces}, 'other pieces than in the basic figure'
        for (p, k, i), m in zip(pieces, met):
            m0, m1, u0, u1 = np.array(lay[f'{p.name}/{k}']).reshape(4, 2)
            if not hasattr(p, 'piece'):          # grids of another density: border on border. Tailored pieces are the same unwrapping
                m = (m - m.min(0)) / np.maximum(np.ptp(m, 0), 1e-9) * (m1 - m0) + m0
            p.uv[i] = (m - m0) / np.maximum(m1 - m0, 1e-9) * (u1 - u0) + u0
    by = {p.name: p for p in real}
    for p in plist:
        if getattr(p, 'twin', None):
            p.uv, p.texels, p.metric = by[p.twin].uv.copy(), by[p.twin].texels, by[p.twin].metric
    return s_


CP = cloth_parts()
pack_same('cloth', CP, .003, {'lining': .35, 'trousers': .55, 'rim': .5, 'collar': 1.15})
GP = [p for p in parts.values() if p.material == 'leather_metal']
pack_same('gear', GP, .003, {'soleL': .45, 'shieldback': .40, 'bootcuffL': .8, 'greavestrap0L': .5, 'greavestrap1L': .5, 'haft': .75, 'axehead': 1.3, 'circlet': 1.6, 'gemseat': 1.8, 'ring0L': 1.3, 'ring1L': 1.3, 'ring2L': 1.3, 'buckle': 1.2, 'shieldstrap0': .5, 'shieldstrap1': .5, 'apron': .8, 'flap': .7})
EXTRA_GEAR = {'metres': uv_metres(next(p for p in GP if p.name == 'belt')), **RICH}
if ULTRA:                                        # same atlases and skeleton as the basic file: only denser meshes and a finer picture of the hair
    hc_, hn_ = paint_hair()
    finish(next((x for x in sys.argv[1:] if x.endswith('.glb')), OUT), [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts), Part.join('m_gear', 'leather_metal', GP), Part.join('m_glow', 'glow_rune', glow_parts())],
           {'skin': dict(roughness=.6), 'hair': HAIR_MAT(hc_, hn_), 'leather_metal': dict(doubleSided=True, roughness=.6), 'glow_rune': dict(roughness=1)})
    sys.exit()

tris_of = lambda ps: Part.join('x', '', list(ps))
body_occ = (body.v, body.f[np.concatenate([head_f, hand_f['L'], hand_f['R']])])
WEAPONS = ('haft', 'axe', 'shield')
WORN = [p for p in GP if not p.name.startswith(WEAPONS)]


def bake_cloth():
    out, mask = np.zeros((CS, CS, 3), np.float32), np.zeros((CS, CS), bool)
    by = {p.name: p for p in CP}
    for nm, hi in (('upper', (up_hi, up_hf)), ('skirt', (sk_hi, sk_hf)), ('trousers', (tr_hi, tr_hf))):
        nb = bake([by[nm]], hi, CS, ao=False, extrusion=.016, ray=.034)['normal']
        m = rasterize(by[nm].uv, by[nm].tris, CS, np.zeros((len(by[nm].pos), 1)), grow=.4)[1]
        out[m], mask = nb[m], mask | m
    g_ = tris_of(WORN)
    ao_ = bake([p for p in CP if p.kind not in ('lining', 'rim')], None, CS, normal=False, ao_samples=32, ao_dist=.16, occluders=[(g_.pos, g_.tris), body_occ])['ao']
    li = tris_of([p for p in CP if p.kind in ('lining', 'rim')])
    ao_ = np.where(rasterize(li.uv, li.tris, CS, np.zeros((len(li.pos), 1)), grow=1.5)[1], .55, ao_)
    return {'n': out, 'm': mask, 'ao': ao_}


def bake_gear():
    low = [parts['bootL']]
    nb = bake(low, (bo_hi, bo_hf), GS, ao=False, extrusion=.012, ray=.024)['normal']
    m = rasterize(low[0].uv, low[0].tris, GS, np.zeros((len(low[0].pos), 1)), grow=.4)[1]
    c_ = tris_of([p for p in CP if p.kind not in ('lining', 'rim', 'skirt')])
    worn = [p for p in WORN if not getattr(p, 'twin', None)]
    ao_ = bake(worn, None, GS, normal=False, ao_samples=24, ao_dist=.10, occluders=[(c_.pos, c_.tris), body_occ])['ao']
    arms = [p for p in GP if p.name.startswith(WEAPONS)]          # by themselves: in the bind pose they stick in the body
    ab_ = bake(arms, None, GS, normal=False, ao_samples=24, ao_dist=.10)['ao']
    a_ = tris_of(arms)
    ao_ = np.where(rasterize(a_.uv, a_.tris, GS, np.zeros((len(a_.pos), 1)), grow=1.5)[1], ab_, ao_)
    return {'n': nb, 'm': m, 'ao': ao_}


def bake_skin():
    left = [p for p in skin_parts if getattr(p, 'zone', '') in ('head', 'mouth', 'neck', 'handL')]
    c_, g_ = tris_of([p for p in CP if p.kind in ('quilt', 'collar')]), tris_of([p for p in WORN if p.name.startswith(('bracer', 'circlet'))])
    return {'ao': bake(left, None, SS // 2, normal=False, ao_samples=48, ao_dist=.09, occluders=[(c_.pos, c_.tris), (g_.pos, g_.tris), (HAIR_ALL.pos, HAIR_ALL.tris)])['ao']}


jc, jg = tris_of(CP), tris_of(GP)
bk = cached(f'hilka_bake_cloth{CS}', [jc.pos, jc.uv, jc.nrm, up_hi, sk_hi, tr_hi, jg.pos, 1], bake_cloth)
bg = cached(f'hilka_bake_gear{GS}', [jg.pos, jg.uv, jg.nrm, bo_hi, jc.pos, 1], bake_gear)
sj = tris_of([p for p in skin_parts if getattr(p, 'zone', '') != 'handR'])
bs = cached(f'hilka_bake_skin{SS}', [sj.pos, sj.uv, jc.pos, HAIR_ALL.pos, 1], bake_skin)


def fill_ao(a_, M, lo=.0, k=1.0):
    return lerp(1, np.clip(push_pull(blur(a_, .7)[..., None], M)[..., 0], lo, 1), k)


t0 = time.time()
flat_n = np.array([.5, .5, 1], np.float32)
A_, M_, K_, kn_ = attr_maps(CP, CS)
cc, cn_, co_, cal = compose(A_, M_, K_, kn_, paint_cloth, CS, np.where((bk['m'] & M_)[..., None], bk['n'], flat_n), fill_ao(bk['ao'], M_, .48), .9)
log('cloth textures', round(time.time() - t0, 1), 's')
A_, M_, K_, kn_ = attr_maps(GP, GS)
gc_, gn_, go_, _ = compose(A_, M_, K_, kn_, paint_gear, GS, np.where((bg['m'] & M_)[..., None], bg['n'], flat_n), fill_ao(bg['ao'], M_, .30), .6)
log('gear textures', round(time.time() - t0, 1), 's')
aos = np.asarray(Image.fromarray(np.clip(bs['ao'], 0, 1).astype(np.float32)).resize((SS, SS), Image.BICUBIC))
skmask = rasterize(sj.uv, sj.tris, SS, np.zeros((len(sj.pos), 1)), grow=.3)[1]
sk_tex = cached(f'hilka_skin{SS}', [open(__file__).read().split('def paint_skin')[1].split('REAL = 1 / U')[0], aos, sj.uv], lambda: dict(zip('cno', paint_skin(SS, fill_ao(aos, skmask, .15, .9)))))
hc_, hn_ = paint_hair()
gl_ = paint_glow()
log('all textures', round(time.time() - t0, 1), 's')

mesh = [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts), Part.join('m_coat', 'cloth_coat', CP), Part.join('m_gear', 'leather_metal', GP), Part.join('m_glow', 'glow_rune', glow_parts())]
if 'info' in sys.argv:
    for ps in (CP, GP):                          # overlapping islands would print one part onto another
        seen = np.zeros((1024, 1024), np.int32)
        ps = [p for p in ps if not getattr(p, 'twin', None)]
        for i, p in enumerate(ps):
            for k in np.unique(getattr(p, 'piece', np.zeros(1))):
                tr_ = p.tris if not hasattr(p, 'piece') else p.tris[(p.piece[p.tris] == k).all(1)]
                m = rasterize(p.uv, tr_, 1024, np.zeros((len(p.pos), 1)), grow=0)[1]
                hit = seen[m & (seen > 0)]
                if len(hit) > 40:
                    print('overlap', p.name, k, len(hit), 'texels with', sorted({ps[(h_ - 1) // 100].name for h_ in np.unique(hit)}))
                seen[m] = i * 100 + int(k) + 1
print('triangles', {p.name: len(p.tris) for p in mesh}, 'sum', sum(len(p.tris) for p in mesh))
half_ = lambda a_, s_: np.asarray(to_img(a_).resize((s_, s_), Image.LANCZOS), np.float32) / 255
MATS = {
    'skin': dict(color=sk_tex['c'], normal=sk_tex['n'], orm=half_(sk_tex['o'], SS // 2), metallic=0, quality=88, normalQuality=82, ormQuality=78, extras=SKIN_EXTRA),
    'hair': HAIR_MAT(hc_, hn_),
    'cloth_coat': dict(color=cc, normal=cn_, orm=half_(co_, CS // 2), quality=86, normalQuality=80, ormQuality=76, extras={'metres': uv_metres(CP[0])}),
    'leather_metal': dict(doubleSided=True, color=gc_, normal=gn_, orm=half_(go_, GS // 2), quality=88, normalQuality=82, ormQuality=80, extras=EXTRA_GEAR),
    'glow_rune': dict(color=gl_, factor=[0, 0, 0, 1], emissive=gl_[..., :3], emissiveFactor=[1, 1, 1], emissiveStrength=1.5, roughness=.35, alphaMode='BLEND', quality=88, extras=RICH)}
out = TMP + 'fast.glb' if FAST else next((x for x in sys.argv[1:] if x.endswith('.glb')), OUT)
if 'tex' in sys.argv:
    for n_, a_ in (('cloth', cc), ('gear', gc_), ('skin', sk_tex['c']), ('glow', gl_), ('gearn', gn_)):
        save_img(a_, TMP + f'tex_{n_}.png')
dims = {'height': HEIGHT, 'hipsY': float(P['hips'][1]), 'thighY': float(P['thighL'][1]), 'shinY': float(P['shinL'][1]), 'ankleY': float(P['footL'][1]), 'shoulderY': float(P['upperArmL'][1])}
dims = {k: v if k == 'height' else v * REAL for k, v in dims.items()}


def limb_radius(v, a, b, t0_, t1_, q=.8):
    """How thick a limb is with its cloth: radius around the bone line, in metres of the file."""
    A_, B_ = J[a], J[b]
    t = (v - A_) @ (B_ - A_) / np.dot(B_ - A_, B_ - A_)
    m = (t > t0_) & (t < t1_) & (np.sign(v[:, 0]) == np.sign(A_[0]))
    r = v[m] - A_ - t[m][:, None] * (B_ - A_)
    return round(float(np.quantile(np.linalg.norm(r, axis=1), q)) * REAL, 4)


legs_ = np.concatenate([parts[k].pos for k in parts if k.startswith(('boot', 'greave', 'knee'))])
CLOTH = [{'name': 'skirt', 'cols': GC, 'rows': GR, 'closed': True, 'anchor': 'hips', 'bones': GRID, 'replaces': [b for c in rig.chains for b in c['bones'] if b.startswith('skirt')],
          'stiff': 1.6, 'bend': .5, 'damp': .9, 'drag': .9, 'wind': .6, 'inertia': .5, 'thickness': .012, 'capsules':
          [[a + s, b + s, limb_radius(v_, a + s, b + s, *q, q=u), limb_radius(v_, a + s, b + s, *q2, q=u)] for s in 'LR' for a, b, v_, q, q2, u in (('thigh', 'shin', tr_v, (.15, .45), (.75, 1.0), .92), ('shin', 'foot', legs_, (.0, .3), (.6, .85), .8))]
          + [['thighL', 'thighR', round(.150 * REAL, 4), round(.150 * REAL, 4)], ['hips', 'chest', round(.18 * REAL, 4), round(.19 * REAL, 4)]]}]
for s, sd in SIDES:                              # each braid: a narrow ribbon that lies on the breast plates
    CLOTH.append({'name': 'braid' + s, 'cols': 2, 'rows': BG_R, 'closed': False, 'anchor': 'head', 'bones': BRAID_BONES[s], 'replaces': BRAID_CHAIN[s], 'stiff': 1.8, 'bend': 1.0, 'damp': 2.8, 'drag': .18, 'wind': .5, 'inertia': .35, 'thickness': .020,
                  'capsules': [['spine', 'neck', round(.215 * REAL, 4), round(.150 * REAL, 4)], ['neck', 'head', round(.10 * REAL, 4), round(.10 * REAL, 4)], ['shoulder' + s, 'upperArm' + s, round(.10 * REAL, 4), round(.13 * REAL, 4)], ['upperArm' + s, 'foreArm' + s, round(.10 * REAL, 4), round(.08 * REAL, 4)]]})
log('cloth capsules', CLOTH[0]['capsules'])
info = finish(out, mesh, MATS, extras={'dims': dims, 'cloth': CLOTH})
