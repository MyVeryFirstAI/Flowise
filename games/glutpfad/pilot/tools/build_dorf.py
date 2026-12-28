#!/usr/bin/env python3
"""The people of Distelgrund -> pilot/assets/{henna,veit,grete,jost}.glb and Veit's hat with the wick scissors -> pilot/assets/things.glb.
    <venv>/bin/python -I build_dorf.py henna|veit|grete|jost|things [fast|body|geo|face] [info] [tex] [out.glb]
  body = clay pictures of the bare body, geo = of body, clothes and hair, face = head only (1024), fast = 1024 pictures into the scratch folder

One recipe, four people: every table below has an entry per person, everything else is common. Henna is the donor: her file carries the pictures of
hair and leather for all four (`maps` in the extras of the material, see realMaterials.js), so build her first and all others after a change of LANES or gear.
Real sizes from the start (1.60 to 1.77 m), nothing is shrunk at the end."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *

WHO = next((a for a in sys.argv[1:] if a in ('henna', 'veit', 'grete', 'jost', 'things')), None) or sys.exit(__doc__)
MODE = next((a for a in sys.argv[1:] if a in ('fast', 'body', 'geo', 'face')), 'full')
OUT = next((a for a in sys.argv[1:] if a.endswith('.glb')), os.path.join(GAME, f'pilot/assets/{WHO}.glb'))
TMP = os.path.join(SCRATCH, WHO) + '/'
os.makedirs(TMP, exist_ok=True)
os.makedirs(WORK, exist_ok=True)
SIDES = (('L', 1), ('R', -1))
EX = 'expression/units/caucasian/'
DONOR = 'pilot/assets/henna.glb'
SOLE = .026                                      # thickness of the soles
if WHO == 'things':
    import runpy
    runpy.run_path(os.path.join(TOOLS, 'build_dorf_things.py'), {'OUT': OUT, 'TMP': TMP}, '__main__')
    sys.exit()

pair = lambda n, a, b=None: both(n, a, b)
WOMAN, RIG, HEIGHT = {'henna': (True, 'villager_eldress', 1.60), 'veit': (False, 'villager_elder', 1.68), 'grete': (True, 'villager_f', 1.66), 'jost': (False, 'villager_m', 1.77)}[WHO]
FACE = {
    'henna': {      # upright and dry: long face, high cheekbones, straight strong nose, firm narrow mouth, level brows
        'head/head-oval': .55, 'head/head-rectangular': .10, 'head/head-age-incr': .50, 'head/head-fat-decr': .30, 'head/head-scale-vert-incr': .18,
        'chin/chin-prominent-incr': .25, 'chin/chin-height-incr': .08, 'chin/chin-bones-incr': .10, 'chin/chin-width-decr': .55,
        'nose/nose-greek-incr': .35, 'nose/nose-hump-incr': .35, 'nose/nose-scale-vert-incr': .25, 'nose/nose-scale-depth-incr': .22, 'nose/nose-point-down': .12,
        **pair('cheek/@-cheek-bones-incr', .75, .70), **pair('cheek/@-cheek-volume-decr', .45, .50), **pair('cheek/@-cheek-inner-decr', .25),
        **pair('eyes/@-eye-bag-incr', .40, .45), **pair('eyes/@-eye-eyefold-down', .45, .60), **pair('eyes/@-eye-push1-in', .20), **pair('eyes/@-eye-corner2-down', .20, .28), **pair('eyes/@-eye-height2-incr', .35), **pair('eyes/@-eye-scale-incr', .22),
        'eyebrows/eyebrows-trans-forward': .20, 'eyebrows/eyebrows-angle-up': .10, 'eyebrows/eyebrows-trans-down': .10, 'forehead/forehead-scale-vert-incr': .25,
        'mouth/mouth-scale-horiz-decr': .10, 'mouth/mouth-laugh-lines-in': .60, 'mouth/mouth-upperlip-volume-decr': .15, 'mouth/mouth-upperlip-height-decr': .25, 'mouth/mouth-angles-down': .12, EX + 'mouth-compression': .12,
        **pair('ears/@-ear-lobe-incr', .35), **pair('ears/@-ear-scale-incr', .12), 'neck/neck-scale-horiz-decr': .25, 'neck/neck-scale-depth-decr': .15, EX + 'neck-platysma': .25,
        EX + 'eyebrows-left-up': .22, 'asym/asym-nose-1-r': .30, 'asym/asym-brown-1-l': .30, 'asym/asym-eye-2-l': .25, 'asym/asym-cheek-1-r': .25, 'asym/asym-jaw-2-r': .30, 'asym/asym-mouth-1-r': .35, 'asym/asym-temple-1-l': .25},
    'veit': {       # a thin old man who has looked into flames all his life: sunken cheeks, long bony nose, large ears, tired warm eyes
        'head/head-rectangular': .15, 'head/head-triangular': .10, 'head/head-oval': .25, 'head/head-age-incr': .80, 'head/head-fat-decr': .55, 'head/head-scale-horiz-decr': .10,
        'chin/chin-width-decr': .20, 'chin/chin-prominent-incr': .30, 'chin/chin-bones-incr': .15, 'chin/chin-height-decr': .12,
        'nose/nose-hump-incr': .55, 'nose/nose-scale-vert-incr': .40, 'nose/nose-scale-depth-incr': .30, 'nose/nose-point-down': .22, 'nose/nose-volume-incr': .25, 'nose/nose-point-width-incr': .35, 'nose/nose-nostrils-width-incr': .20, 'nose/nose-width2-decr': .15,
        **pair('cheek/@-cheek-bones-incr', .55, .60), **pair('cheek/@-cheek-volume-decr', .85, .80), **pair('cheek/@-cheek-inner-decr', .30),
        **pair('eyes/@-eye-bag-incr', .85, .75), **pair('eyes/@-eye-bag-out', .25), **pair('eyes/@-eye-eyefold-down', .55, .70), **pair('eyes/@-eye-eyefold-angle-down', .45), **pair('eyes/@-eye-corner2-down', .55, .50), **pair('eyes/@-eye-push1-in', .30), **pair('eyes/@-eye-height2-incr', .30), **pair('eyes/@-eye-scale-incr', .30),
        'eyebrows/eyebrows-angle-up': .55, 'eyebrows/eyebrows-trans-forward': .35, 'eyebrows/eyebrows-trans-up': .15, 'forehead/forehead-scale-vert-incr': .25, 'forehead/forehead-temple-decr': .45,
        EX + 'eyebrows-left-inner-up': .45, EX + 'eyebrows-right-inner-up': .40, EX + 'eye-left-closure': .12, EX + 'eye-right-closure': .15,
        'mouth/mouth-scale-horiz-incr': .15, 'mouth/mouth-laugh-lines-in': .90, 'mouth/mouth-dimples-in': .30, 'mouth/mouth-upperlip-volume-decr': .55, 'mouth/mouth-upperlip-height-decr': .35, 'mouth/mouth-lowerlip-volume-decr': .15, EX + 'mouth-corner-puller': .16,
        **pair('ears/@-ear-scale-incr', .55, .50), **pair('ears/@-ear-lobe-incr', .60), **pair('ears/@-ear-wing-incr', .35, .45), 'neck/neck-scale-horiz-decr': .40, 'neck/neck-scale-depth-decr': .30, EX + 'neck-platysma': .45,
        'asym/asym-nose-1-l': .45, 'asym/asym-nose-3-r': .35, 'asym/asym-brown-1-r': .40, 'asym/asym-brown-2-l': .25, 'asym/asym-eye-2-r': .30, 'asym/asym-cheek-1-l': .35, 'asym/asym-jaw-2-r': .35, 'asym/asym-mouth-1-l': .45, 'asym/asym-ear-1-r': .4, 'asym/asym-temple-1-r': .3},
    'grete': {      # broad and warm: round cheeks, short wide nose, wide mouth, a dimple, weather in the skin
        'head/head-round': .55, 'head/head-fat-incr': .40, 'head/head-age-incr': .30, 'head/head-scale-horiz-incr': .18, 'head/head-scale-vert-decr': .10,
        'chin/chin-width-incr': .25, 'chin/chin-height-decr': .25, 'chin/chin-cleft-incr': .35, 'chin/chin-prominent-incr': .12,
        'nose/nose-scale-vert-decr': .35, 'nose/nose-point-up': .40, 'nose/nose-point-width-incr': .50, 'nose/nose-scale-horiz-incr': .35, 'nose/nose-volume-incr': .30, 'nose/nose-flaring-incr': .25, 'nose/nose-curve-concave': .20,
        **pair('cheek/@-cheek-volume-incr', .55, .60), **pair('cheek/@-cheek-bones-incr', .25), **pair('cheek/@-cheek-trans-up', .15),
        **pair('eyes/@-eye-bag-incr', .35, .30), **pair('eyes/@-eye-eyefold-down', .25, .20), **pair('eyes/@-eye-corner2-down', .10), **pair('eyes/@-eye-height2-incr', .45, .48), **pair('eyes/@-eye-scale-incr', .32), **pair('eyes/@-eye-trans-out', .15),
        'eyebrows/eyebrows-trans-up': .30, 'eyebrows/eyebrows-angle-up': .35, 'eyebrows/eyebrows-trans-backward': .10, EX + 'eyebrows-right-up': .18,
        'mouth/mouth-scale-horiz-incr': .55, 'mouth/mouth-laugh-lines-in': .55, 'mouth/mouth-dimples-in': .55, 'mouth/mouth-lowerlip-volume-incr': .45, 'mouth/mouth-upperlip-volume-incr': .15, 'mouth/mouth-angles-up': .30, 'mouth/mouth-philtrum-volume-incr': .2, EX + 'mouth-corner-puller': .14,
        **pair('ears/@-ear-scale-decr', .15), 'neck/neck-double-incr': .50, 'neck/neck-scale-horiz-incr': .25, 'neck/neck-scale-depth-incr': .20,
        'asym/asym-nose-1-r': .35, 'asym/asym-nose-3-l': .25, 'asym/asym-brown-1-r': .35, 'asym/asym-eye-2-l': .20, 'asym/asym-cheek-1-l': .30, 'asym/asym-jaw-2-l': .25, 'asym/asym-mouth-1-l': .40, 'asym/asym-temple-1-r': .25},
    'jost': {       # square and heavy: broad jaw, thick nose that was broken once, small eyes under a heavy brow
        'head/head-square': .22, 'head/head-rectangular': .12, 'head/head-round': .25, 'head/head-fat-incr': .30, 'head/head-age-incr': .35, 'head/head-scale-horiz-incr': .18,
        'chin/chin-width-incr': .45, 'chin/chin-bones-incr': .40, 'chin/chin-prominent-incr': .15, 'chin/chin-height-incr': .15, 'chin/chin-jaw-drop-incr': .15,
        'nose/nose-volume-incr': .45, 'nose/nose-point-width-incr': .65, 'nose/nose-scale-horiz-incr': .50, 'nose/nose-width2-incr': .40, 'nose/nose-hump-incr': .25, 'nose/nose-flaring-incr': .35, 'nose/nose-nostrils-width-incr': .35, 'nose/nose-scale-depth-incr': .10,
        **pair('cheek/@-cheek-volume-incr', .20, .25), **pair('cheek/@-cheek-bones-incr', .30), **pair('cheek/@-cheek-trans-down', .20),
        **pair('eyes/@-eye-bag-incr', .55, .60), **pair('eyes/@-eye-eyefold-down', .50, .40), **pair('eyes/@-eye-push1-in', .25), **pair('eyes/@-eye-height2-incr', .25), **pair('eyes/@-eye-scale-incr', .16), **pair('eyes/@-eye-trans-in', .10), **pair('eyes/@-eye-corner2-down', .15),
        'eyebrows/eyebrows-trans-forward': .55, 'eyebrows/eyebrows-trans-down': .15, 'forehead/forehead-nubian-incr': .15, EX + 'eyebrows-left-up': .15,
        'mouth/mouth-scale-horiz-incr': .25, 'mouth/mouth-laugh-lines-in': .50, 'mouth/mouth-lowerlip-volume-incr': .25, EX + 'mouth-corner-puller': .10,
        **pair('ears/@-ear-scale-incr', .20), **pair('ears/@-ear-wing-incr', .40, .30), 'neck/neck-scale-horiz-incr': .55, 'neck/neck-scale-depth-incr': .45, 'neck/neck-double-incr': .30,
        'asym/asym-nose-1-l': .65, 'asym/asym-nose-2-r': .30, 'asym/asym-nose-3-r': .40, 'asym/asym-brown-1-l': .35, 'asym/asym-brown-2-r': .30, 'asym/asym-eye-2-l': .25, 'asym/asym-cheek-1-r': .30, 'asym/asym-jaw-2-l': .30, 'asym/asym-mouth-1-r': .35, 'asym/asym-ear-1-l': .4, 'asym/asym-temple-1-l': .3}}[WHO]
SHAPE = {
    'henna': {**macro(sex='female', old=.80, muscle=.45, weight=.42, proportions=.5), 'stomach/stomach-tone-decr': .2, **pair('armslegs/@-hand-fingers-diameter-incr', .15)},
    'veit': {**macro(sex='male', old=.95, muscle=.36, weight=.30, proportions=.45), 'stomach/stomach-tone-decr': .5, 'torso/torso-scale-horiz-decr': .25, **pair('armslegs/@-hand-fingers-diameter-incr', .30), **pair('armslegs/@-hand-fingers-length-incr', .15)},
    'grete': {**macro(sex='female', old=.45, muscle=.62, weight=.74, proportions=.45), 'stomach/stomach-tone-decr': .4, **pair('armslegs/@-lowerarm-muscle-incr', .4), **pair('armslegs/@-lowerarm-fat-incr', .2), **pair('armslegs/@-hand-fingers-diameter-incr', .35), 'torso/torso-scale-horiz-incr': .10},
    'jost': {**macro(sex='male', old=.45, muscle=.72, weight=.78, proportions=.45), 'stomach/stomach-tone-decr': .6, 'stomach/stomach-pregnant-incr': .22, 'torso/torso-scale-horiz-incr': .30, **pair('armslegs/@-lowerarm-muscle-incr', .5),
             **pair('armslegs/@-hand-fingers-diameter-incr', .50), **pair('armslegs/@-hand-scale-incr', .15)}}[WHO]


# ---- body and skeleton ------------------------------------------------------------------------------------------------
bl_reset()
body = Body({**SHAPE, **FACE}, HEIGHT - SOLE * .8, lift=SOLE * .8)
B = body.b


def sheet(items, views, out, size=(520, 760), samples=6):
    """Clay pictures side by side."""
    im = Image.new('RGB', (size[0] * len(views), size[1]))
    for i, vw in enumerate(views):
        render(items, TMP + f'b{i}.png', vw, size, samples)
        im.paste(Image.open(TMP + f'b{i}.png').convert('RGB'), (i * size[0], 0))
    im.save(TMP + out)


ey_ = body.joint('l-eye')[1]
HEADVIEWS = [([.0, ey_ + .02, 1.5], [0, ey_ - .03, 0], 14), ([.95, ey_ + .02, 1.1], [0, ey_ - .03, 0], 14), ([1.5, ey_ + .02, .1], [0, ey_ - .03, 0], 14)]
if MODE == 'body':
    sheet([dict(v=body.v, f=body.f[body.faces()], color=(.72, .55, .46), rough=.55)], [([0, .95, 5.2], [0, .88, 0], 22), ([5.2, .95, 0], [0, .88, 0], 22)] + HEADVIEWS, 'body.jpg', (420, 620), 8)
    sys.exit()

RELAX = {'henna': [[.18, .34, .20], [.26, .42, .24], [.32, .46, .26], [.38, .46, .28]], 'veit': [[.34, .58, .34], [.42, .66, .38], [.50, .68, .40], [.56, .66, .40]],      # an old man's hands no longer open quite
         'grete': [[.20, .38, .22], [.28, .46, .26], [.36, .50, .28], [.42, .50, .30]], 'jost': [[.28, .48, .28], [.36, .56, .32], [.44, .60, .34], [.52, .60, .36]]}[WHO]
for s_ in 'lr':
    k_ = 1.0 if s_ == 'l' else 1.12
    body.v = body.pose_fingers(s_, np.array(RELAX) * k_, spread=.035, thumb=(.08, .22, .24), thumb_in=.18)
rig = GameRig(f'rig-{RIG}.json', body)
J, P = rig.J, rig.P
HK = HEIGHT / 1.8                                # measures below that are given for a man of 1.80 m
Y_NECK, KNEE, HIP = J['neck'][1], J['shinL'][1], J['thighL'][1]
Y_BELT = HIP + {'henna': .175, 'veit': .125, 'grete': .165, 'jost': .110}[WHO] * HK
Y_BOOT = KNEE - .110 * HK                        # top of the boots
Y_HEM = {'henna': .105, 'veit': KNEE - .015, 'grete': .235, 'jost': None}[WHO]
SKIRT = Y_HEM is not None
CAPE = WHO in ('henna', 'veit')
bf = body.faces()
bc = body.v[body.f[bf]].mean(1)
tights = B.faces_of('helper-tights')
tc = body.v[body.f[tights]].mean(1)
tv, tf, _ = compact(body.v, body.f[tights])      # smooth full-body hull: collider and ray target
tn = vertex_normals(tv, tf)
hull = Surface(tv, tf)
log(WHO, {k: J[k].round(3).tolist() for k in ('hips', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'foreArmL', 'handL', 'thighL', 'shinL', 'footL')}, 'belt', round(Y_BELT, 3))
if SKIRT:                                        # two joints per panel for weaker tiers; pilot/src/cloth.js takes over where it runs
    for s, sd in SIDES:
        for tag, face, follow, lim in (('F', 'front', .85, (-1.6, .35)), ('S', 'side', .45, (-1.4, .8)), ('B', 'back', .95, (-.25, 1.4))):
            rig.add_chain(f'skirt{tag}{s}', 'hips', [J['thigh' + s], lerp(J['thigh' + s], V(sd * .13, Y_HEM, 0), .52)], stiff=110, damp=13, drag=.04, sway=.012,
                          upright=True, minX=lim[0], maxX=lim[1], maxZ=.7, leg=s, face=face, follow=follow, roll={'F': .8, 'S': .9, 'B': .9}[tag], open={'F': .10, 'S': .06, 'B': 0}[tag])
if CAPE:
    back_ = lambda y: hull.out(V(0, y, 0), V(0, 0, -1))[2]
    for n_, y_ in (('cape1', Y_NECK - .20 * HK), ('cape2', Y_NECK - .36 * HK)):
        rig.J[n_] = V(0, y_, back_(Y_NECK - .20 * HK) - .03)
    rig._place()
    rig.chains += [dict(c) for c in rig.src['chains'] if c['bones'][0].startswith('cape')]
w_body = rig.body_weights(body)
pad_w = lambda w: np.pad(w, ((0, 0), (0, len(rig.names) - w.shape[1])))


def arm_param(p, s):
    """Position along the whole arm: 0 shoulder, 1 elbow, 2 wrist; plus the axis point."""
    a, b, c = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
    t1 = ((p - a) @ (b - a)) / np.dot(b - a, b - a)
    t2 = ((p - b) @ (c - b)) / np.dot(c - b, c - b)
    k = (t2 > 0) & (t1 > .8)
    t = np.where(k, 1 + np.maximum(t2, 0), np.minimum(t1, 1))
    ax = np.where(k[:, None], b + np.maximum(t2, 0)[:, None] * (c - b), a + np.minimum(t1, 1)[:, None] * (b - a))
    away = np.linalg.norm(p - ax, axis=1) > lerp(.088, .118, smoothstep(.7, 1.1, t))        # sides, hips and legs lie "beside" the arm, too, but do not belong to it
    return np.where(away & (t < 1.95), -1.0, t), ax


def arm_folds(fv, spec_of, r0=.066):
    """Height of sculpted folds on both sleeves. spec_of(random, L1, L2, r0, side) -> list for charlib.folds."""
    disp = np.zeros(len(fv))
    for s, sd in SIDES:
        r_ = np.random.default_rng(11 + (sd < 0) * 7)
        t, ax = arm_param(fv, s)
        L1, L2 = np.linalg.norm(J['foreArm' + s] - J['upperArm' + s]), np.linalg.norm(J['hand' + s] - J['foreArm' + s])
        along = np.where(t > 1, L1 + (t - 1) * L2, t * L1)
        hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
        inner = norm(np.cross(hinge, norm(J['hand' + s] - J['upperArm' + s])))
        q = fv - ax
        ang = np.arctan2(q @ hinge, q @ inner)
        disp += folds(ang * r0, along, spec_of(r_, L1, L2, r0, sd), wrap=2 * math.pi * r0) * smoothstep(-.02, .22, t) * (np.sign(fv[:, 0]) == sd)
    return disp


# ---- shirt, or the upper half of the dress --------------------------------------------------------------------------------
T_CUFF = {'henna': 1.90, 'veit': 1.88, 'grete': 1.42, 'jost': 1.38}[WHO]      # where the sleeve ends (2 = wrist)
ROLLED = WHO in ('grete', 'jost')
WIDE = {'henna': .055, 'veit': .11, 'grete': .13, 'jost': .12}[WHO]           # fullness of the sleeves
Y_LOW = Y_BELT - .035 if SKIRT else HIP - .03


def build_upper():
    hand = np.zeros(len(tc), bool)
    for s, sd in SIDES:
        hand |= (arm_param(tc, s)[0] > T_CUFF + .06) & (np.sign(tc[:, 0]) == sd)
    sel = tights[(tc[:, 1] > Y_LOW) & (tc[:, 1] < Y_NECK + .004) & ~hand]
    v, f, used = compact(body.v, body.f[sel])
    n = vertex_normals(v, f)
    side = np.where(v[:, 0] > 0, 1, -1)
    sleeve = np.zeros(len(v))
    for s, sd in SIDES:
        sleeve = np.maximum(sleeve, smoothstep(.05, .35, arm_param(v, s)[0]) * (side == sd))
    y = v[:, 1]
    v0 = smooth_mesh(v + n * lerp(.007, .010 + .10 * WIDE, sleeve)[:, None], f, 4, .45)
    bd = boundary(f, len(v))
    for s, sd in SIDES:                          # a clean ring at the cuff
        t, ax = arm_param(v0, s)
        i = np.nonzero(bd & (t > 1.1) & (side == sd) & (np.linalg.norm(v0 - ax, axis=1) < .13))[0]
        c, d = lerp(J['foreArm' + s], J['hand' + s], T_CUFF - 1), norm(J['hand' + s] - J['foreArm' + s])
        q = v0[i] - c
        q = q - (q @ d)[:, None] * d
        v0[i] = c + norm(q) * np.linalg.norm(q, axis=1).mean() * (.92 if ROLLED else .84)
    hv, hf = subdivide(v0, f, 2)
    grow = lerp(.02, WIDE, sleeve)
    grow = np.concatenate([grow, grow[nearest(hv[len(v):], v0)[0][:, 0]]])
    pins = boundary(hf, len(hv)).astype(float)
    sim = cached(WHO + '_upper', [hv, grow, pins, 'b'], lambda: cloth_sim(hv, hf, [(tv + tn * .004, tf)], pins=pins, frames=24, stiff=13, bend=.5, mass=.35, grow=grow * .8, collide_dist=.003, thickness=.003))['v']
    sim = smooth_mesh(sim, hf, 2, .5)
    if CAPE:                                     # flat under the edge of the cloak, or raised arms push the sleeve through it
        for s, sd in SIDES:
            t, ax = arm_param(sim, s)
            k = smoothstep(.12, .30, t) * (1 - smoothstep(.50, .72, t)) * (np.sign(sim[:, 0]) == sd)
            sim = ax * (.14 * k)[:, None] + sim * (1 - .14 * k)[:, None]
        k = (np.max([arm_param(sim, s)[0] for s in 'LR'], 0) < .05) * smoothstep(.42, .70, np.abs(np.arctan2(sim[:, 0], sim[:, 2]))) * smoothstep(Y_NECK - .42 * HK, Y_NECK - .34 * HK, sim[:, 1]) * (1 - smoothstep(Y_NECK - .14 * HK, Y_NECK - .08 * HK, sim[:, 1]))
        sim[:, [0, 2]] *= (1 - .07 * k)[:, None]
    fv, ff = subdivide(sim, hf, 1)
    fn = vertex_normals(fv, ff)
    lo_ = lambda r_, a, b: r_.uniform(a, b)

    def spec(r_, L1, L2, R0, sd):
        out, k = [], (.65 if WHO == 'henna' else 1.0)
        for i in range(9):                       # crook of the elbow
            out.append((r_.normal(0, .025), L1 + r_.normal(0, .04), r_.normal(0, .35), lo_(r_, .09, .16), lo_(r_, .008, .013), k * lo_(r_, .005, .008), r_.normal(0, .5)))
        for i in range(12):                      # fullness gathered at the shoulder seam and above the cuff
            out.append((lo_(r_, -math.pi, math.pi) * R0, lo_(r_, .03, .08), math.pi / 2 + r_.normal(0, .2), lo_(r_, .09, .15), lo_(r_, .008, .012), k * lo_(r_, .003, .006), r_.normal(0, .3)))
            out.append((lo_(r_, -math.pi, math.pi) * R0, L1 + L2 * (T_CUFF - 1.12), math.pi / 2 + r_.normal(0, .3), lo_(r_, .08, .15), lo_(r_, .007, .011), k * lo_(r_, .003, .007), r_.normal(0, .3)))
        for i in range(12):
            out.append((lo_(r_, -math.pi, math.pi) * R0, lo_(r_, .08, L1 + L2 * (T_CUFF - 1.1)), (1 if (i % 3) else -1) * sd * lo_(r_, .25, .75), lo_(r_, .12, .20), lo_(r_, .010, .016), k * lo_(r_, .003, .006), r_.normal(0, .4)))
        return out
    d_ = arm_folds(fv, spec) + (fbm(fv * 20, 3, 5) - .5) * .004
    return fv + fn * d_[:, None], ff, sim[:len(v)], f, w_body[used]


up_hi, up_hf, up_v, up_f, up_w = build_upper()
_t = np.max([arm_param(up_v[up_f].mean(1), s_)[0] * (np.sign(up_v[up_f].mean(1)[:, 0]) == g_) for s_, g_ in SIDES], 0)
_arm = up_w[:, [i for i, n_ in enumerate(rig.names[:up_w.shape[1]]) if n_.startswith(('upperArm', 'foreArm', 'hand'))]].sum(1)[up_f].mean(1)
UP_BODY = ((_t < .42) & (up_v[up_f].mean(1)[:, 1] > J['chest'][1])) | (_arm < .5)
UP_BODY &= (up_v[up_f].mean(1)[:, 1] > J['foreArmL'][1]) | (np.abs(up_v[up_f].mean(1)[:, 0]) < .80 * J['foreArmL'][0])                              # faces of the trunk
SC = Surface(up_v, up_f)
ST = Surface(up_v, up_f[UP_BODY])
TRUNK = (up_v, up_f[UP_BODY], up_w)

# ---- bodice of Grete, leather waistcoat of Jost -----------------------------------------------------------------------------
VEST = {'grete': dict(low=Y_NECK - .190 * HK, wide=.098, hem=Y_BELT - .008, back=.022, arm=.205), 'jost': dict(low=Y_NECK - .330 * HK, wide=.090, hem=HIP + .015, back=.030, arm=.235)}.get(WHO)


def arm_cut(p, s, k=.026):
    """Signed distance to the armhole with a round bottom, positive inside the opening."""
    sd = 1 if s == 'L' else -1
    a = (p - J['upperArm' + s]) @ norm(norm(J['foreArm' + s] - J['upperArm' + s]) * .40 + V(sd * .80, .10, 0)) + VEST['back']
    b = p[..., 1] - (Y_NECK - VEST['arm'] * HK)
    return -k * np.logaddexp(-a / k, -b / k)


def on_arm(p, s, r=.095, t0=.32):
    t, ax = arm_param(p, s)
    return (np.sign(p[:, 0]) == (1 if s == 'L' else -1)) & (t > t0) & (np.linalg.norm(p - ax, axis=1) < r)


def neckline(p):
    """Signed distance to the neckline, positive inside the opening: a V for Jost, a deep round one for Grete."""
    y, lo = p[..., 1], VEST['low']
    if WHO == 'grete':
        half = VEST['wide'] * np.sqrt(np.clip((y - lo) / (.075 * HK), 0, 1)) + .004 * np.clip((y - lo) / .1, 0, 1)
    else:
        half = np.interp(y, [lo, lo + .20 * HK, Y_NECK - .05, Y_NECK + .05], [.012, .058, .092, .100])
        half = np.where(y < lo, .012 - (y - lo) * .16, half)                                          # hangs open below, too: nothing closes over this belly
    d = (half - np.abs(p[..., 0] - .004)) * .82
    return np.where(p[..., 2] > 0, np.where((y > lo) | (WHO == 'jost'), d, (y - lo)), y - (Y_NECK - .016))


def build_vest():
    keep = np.linalg.norm(tc * [1, 0, .8], axis=1) < np.interp(tc[:, 1], [Y_NECK - .36 * HK, Y_NECK - .20 * HK], [.30, .40])
    for s, sd in SIDES:
        keep &= ~((np.sign(tc[:, 0]) == sd) & (arm_cut(tc, s) > .050)) & ~on_arm(tc, s)
    sel = tights[(tc[:, 1] > VEST['hem'] - .05) & (tc[:, 1] < Y_NECK + .015) & keep]
    v, f, used = compact(body.v, body.f[sel])
    n, y = vertex_normals(v, f), v[:, 1]
    v0 = smooth_mesh(v + n * (.013 + .012 * (1 - smoothstep(Y_BELT - .09, Y_BELT, y)) * (WHO == 'jost'))[:, None], f, 6, .5, fixed=boundary(f, len(v)))
    v0 = SC.push_out(v0, .008, 2)
    v0 = SC.push_out(smooth_mesh(v0, f, 1, .4), .007, 2)
    if WHO == 'grete':
        v0 = v0 - n * (.006 * np.exp(-((y - Y_BELT) / .04) ** 2))[:, None]
    hv, hf = subdivide(v0, f, 3)
    hn = vertex_normals(hv, hf)
    r_, RT, sp = np.random.default_rng(15), .19, []
    th, y_ = np.arctan2(hv[:, 0], hv[:, 2]), hv[:, 1]
    for i in range(20):                          # gathered at the waist
        L_ = r_.uniform(.07, .16)
        sp.append((r_.uniform(-math.pi, math.pi) * RT, Y_BELT + L_ * .42, math.pi / 2 + r_.normal(0, .2), L_, r_.uniform(.008, .014), r_.uniform(.002, .005), r_.normal(0, .25)))
    for i in range(6 if WHO == 'grete' else 3):  # pulled towards the lacing
        for sd in (1, -1):
            sp.append((sd * .060 + r_.normal(0, .01), Y_BELT + .03 + i * .034 + r_.normal(0, .008), sd * r_.normal(-.12, .14), r_.uniform(.08, .13), r_.uniform(.007, .010), r_.uniform(.002, .004), r_.normal(0, .3)))
    for sd in (1, -1):
        for i in range(4):
            sp.append((sd * (1.15 + r_.normal(0, .1)) * RT, Y_NECK - .24 * HK - i * .035, sd * r_.uniform(.5, .9), r_.uniform(.10, .16), r_.uniform(.009, .013), r_.uniform(.003, .005), r_.normal(0, .3)))
    d_ = folds(th * RT, y_, sp, wrap=2 * math.pi * RT) + (fbm(hv * 20, 3, 6) - .5) * .003
    return hv + hn * d_[:, None], hf, v0, f, w_body[used]


if VEST:
    ve_hi, ve_hf, ve_v, ve_f, ve_w = build_vest()
    _c = ve_v[ve_f].mean(1)
    gone = (np.max([arm_cut(_c, s) for s in 'LR'], 0) > .022) | on_arm(_c, 'L') | on_arm(_c, 'R') | (neckline(_c) > .026) | (_c[:, 1] < VEST['hem'] - .045)
    VE_F = ve_f[~gone]
    TRUNK = (np.concatenate([ve_v, up_v]), np.concatenate([VE_F, up_f[UP_BODY] + len(ve_v)]), np.concatenate([ve_w, up_w]))
    ST = Surface(TRUNK[0], TRUNK[1])

# ---- skirt: one closed bell from the belt down -------------------------------------------------------------------------------
NC, NR = 32, {'henna': 10, 'grete': 9}.get(WHO, 7)      # points around, points down
GC, GR = 14, {'henna': 6, 'grete': 6}.get(WHO, 5)       # joints of the simulated cloth
SK_TOP = Y_BELT + .012
AX = lambda y: V(0, y, .004)
FLARE = {'henna': .085, 'grete': .100, 'veit': .050}.get(WHO)


def build_skirt():
    pts, meta = [], []
    _a = np.max([arm_param(tv[tf].mean(1), s_)[0] * (np.sign(tv[tf].mean(1)[:, 0]) == g_) for s_, g_ in SIDES], 0)
    bare = Surface(tv, tf[_a < .35])             # without the arms
    reach = lambda y_, d: np.linalg.norm(bare.out(AX(y_), d) - AX(y_))
    for r in range(NR):
        t = r / (NR - 1)
        y = lerp(SK_TOP, Y_HEM, t)
        drop = (SK_TOP - y) / HK
        for c in range(NC):
            a = 2 * math.pi * c / NC
            d = V(math.sin(a), 0, math.cos(a))
            hip = max(reach(HIP + q, d) for q in (.06, .02, -.03))
            pts.append(AX(y) + d * (lerp(reach(SK_TOP, d) + .012, hip + .020, min(1, drop / .20)) + FLARE * smoothstep(.10, 1, t)))
            meta.append((a, t))
    v0, f = np.array(pts), grid_faces(NC, NR, True)
    if (vertex_normals(v0, f) * (v0 * [1, 0, 1])).sum() < 0:
        f = f[:, ::-1]
    hv, hf = subdivide(v0, f, 2)
    pins = smoothstep(Y_BELT - .055, Y_BELT - .02, hv[:, 1])
    cv, cf, _ = compact(body.v, body.f[tights[tc[:, 1] < Y_BELT + .06]])
    cv = cv + vertex_normals(cv, cf) * .012
    sim = cached(WHO + '_skirt', [hv, pins, cv, 'a'], lambda: cloth_sim(hv, hf, [(cv, cf)], pins=pins, frames=45, stiff=18, bend=2.5, mass=.5, damp=8, collide_dist=.004, thickness=.004))['v']
    sim = smooth_mesh(sim, hf, 3, .5)
    calm = smooth_mesh(sim, hf, 60, .5, fixed=boundary(hf, len(sim)))
    sim = lerp(calm, sim, .45)
    n_ = vertex_normals(sim, hf)
    n_ = -n_ if (n_ * (sim * [1, 0, 1])).sum() < 0 else n_
    r_, sp, R0, LN = np.random.default_rng({'henna': 23, 'grete': 29, 'veit': 31}[WHO]), [], .22, SK_TOP - Y_HEM
    for a_ in np.linspace(-math.pi, math.pi, {'henna': 15, 'grete': 16, 'veit': 10}[WHO], endpoint=False):      # deep uneven pleats of heavy wool; calmer in front under an apron
        a_ += r_.normal(0, .09)
        k = lerp(.10, 1, smoothstep(.85, 1.25, abs(a_))) if WHO != 'henna' else 1
        sp.append((a_ * R0, lerp(SK_TOP, Y_HEM, r_.uniform(.48, .70)), math.pi / 2 + r_.normal(0, .05), r_.uniform(.85, 1.15) * LN, r_.uniform(.014, .024), k * r_.uniform(.010, .018), r_.normal(0, .05)))
    sim = sim + n_ * (folds(np.arctan2(sim[:, 0], sim[:, 2]) * R0, sim[:, 1], sp, wrap=2 * math.pi * R0) * (1 - smoothstep(Y_BELT - .12, Y_BELT - .05, sim[:, 1])))[:, None]
    if WHO == 'henna':                           # she stands with the pelvis tipped forward (14 degrees): cut so that the hem hangs under her then, with room for the knees
        for g_ in (sim, calm):
            t = np.clip((SK_TOP - g_[:, 1]) / LN, 0, 1)
            g_[:, 2] += t * .120 + .045 * t * np.clip(g_[:, 2] / .20, -1, 1)
    return sim, hf, sim[:len(v0)], f, np.array(meta), calm[:len(v0)]


def skirt_at(grid, ang, t):
    """Point on a grid of the skirt by angle (0 = front) and depth t; bilinear."""
    c, r = np.mod(ang / (2 * math.pi), 1) * NC, min(max(t, 0), 1) * (NR - 1)
    c0, r0 = int(c) % NC, min(int(r), NR - 2)
    fc, fr = c - int(c), r - r0
    return lerp(lerp(grid[r0, c0], grid[r0, (c0 + 1) % NC], fc), lerp(grid[r0 + 1, c0], grid[r0 + 1, (c0 + 1) % NC], fc), fr)


GRID = []
if SKIRT:
    sk_hi, sk_hf, sk_v, sk_f, sk_meta, sk_calm = build_skirt()
    SK = sk_v.reshape(NR, NC, 3)
    SKC = smooth_grid(sk_calm.reshape(NR, NC, 3), 3, .5, wrap=True)      # without the pleats: here lies the apron, and here sit the joints
    for r in range(GR):
        for c in range(GC):
            a = 2 * math.pi * (c + .5) / GC
            turn = min(a, 2 * math.pi - a) / math.pi
            par = 'hips' if r == 0 else f"skirt{'F' if turn < .36 else 'S' if turn < .68 else 'B'}{'L' if a < math.pi else 'R'}{1 if r <= GR // 2 else 2}"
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


# ---- trousers; under the skirts only woollen stockings ------------------------------------------------------------------------
def build_trousers():
    y1 = HIP + .06 if WHO == 'jost' else (HIP - .10 if WHO == 'veit' else min(KNEE + .08, Y_HEM + .30))
    sel = tights[(tc[:, 1] < y1) & (tc[:, 1] > Y_BOOT - .05)]
    v, f, used = compact(body.v, body.f[sel])
    n = vertex_normals(v, f)
    leg = 1 - smoothstep(HIP - .10, HIP + .04, v[:, 1])
    v0 = smooth_mesh(v + n * (.005 + (.004 if WHO in ('henna', 'grete') else .015) * leg)[:, None], f, 2, .4)
    hv, hf = subdivide(v0, f, 2)
    r_ = np.random.default_rng(6)
    d_ = np.zeros(len(hv))
    for s, sd in SIDES:
        an = np.arctan2(hv[:, 0] - J['shin' + s][0], hv[:, 2] - J['shin' + s][2])
        sp = []
        for i in range(14):
            sp.append((r_.uniform(-math.pi, math.pi) * .085, KNEE + r_.normal(.02, .06), r_.normal(0, .4), r_.uniform(.08, .16), r_.uniform(.008, .014), r_.uniform(.003, .007), r_.normal(0, .4)))
            sp.append((r_.uniform(-math.pi, math.pi) * .085, Y_BOOT + r_.uniform(.02, .07), r_.normal(0, .3), r_.uniform(.10, .16), r_.uniform(.009, .014), r_.uniform(.004, .008), r_.normal(0, .3)))
        for i in range(8):
            sp.append((r_.uniform(-1.4, 1.4) * .085, r_.uniform(KNEE + .1, HIP - .02), -sd * r_.uniform(.2, .8), r_.uniform(.12, .20), r_.uniform(.010, .016), r_.uniform(.003, .006), r_.normal(0, .4)))
        d_ += folds(an * .085, hv[:, 1], sp, wrap=2 * math.pi * .085) * (np.sign(hv[:, 0]) == sd) * (.4 if WHO in ('henna', 'grete') else 1)
    return hv + vertex_normals(hv, hf) * d_[:, None], hf, hv[:len(v)], f, w_body[used]


tr_hi, tr_hf, tr_v, tr_f, tr_w = build_trousers()

# ---- things laid on the garments -----------------------------------------------------------------------------------------------
parts = {}


def add(name, material, grid, w, wrap=False, **attr):
    """Register a grid patch; w = weights per grid point (or a bone name). Turned outwards by its volume or, given `out`, by that direction."""
    out = attr.pop('out', None)
    nr, nc = grid.shape[:2]
    w = rig.one(nr * nc, w) if isinstance(w, str) else w
    p = grid_part(name, material, grid, wrap, False, w)
    if out is not None:
        bad = np.einsum('ij,j->', p.nrm, np.asarray(out, float)) < 0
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


on_trunk = lambda G: transfer_weights(np.asarray(G).reshape(-1, 3), *TRUNK)
soft_ring = lambda r: np.convolve(np.r_[r[-2:], r, r[:2]], [.1, .2, .4, .2, .1], 'valid')


def ring_dirs(n, a0=0.0, a1=2 * math.pi, end=False):
    a = np.linspace(a0, a1, n, endpoint=end)
    return a, np.stack([np.sin(a), np.zeros(n), np.cos(a)], 1)      # 0 = front, positive towards the left side (+X)


def outward(G, c):
    N = grid_normals(G)
    return N if np.einsum('ijk,ijk->', N, G - c) > 0 else -N


# collar of the dress or band of the shirt
neck_c = lambda y: V(0, y, lerp(J['neck'][2], J['head'][2], (y - Y_NECK) / (J['head'][1] - Y_NECK)) - .004)
NK = Surface(tv, tf[(np.abs(tv[tf][:, :, 0]).max(1) < .15) & (tv[tf][:, :, 1].min(1) > Y_NECK - .13)])
a_n, d_n = ring_dirs(22)
fr_ = (np.cos(a_n) + 1) / 2
base_y = Y_NECK - .004 - {'henna': .038, 'veit': .045, 'grete': .060, 'jost': .050}[WHO] * HK * fr_ ** 1.6
_nk = bf[(np.abs(bc[:, 0]) < .10 * HK) & (bc[:, 1] > Y_NECK - .02) & (bc[:, 1] < Y_NECK + .055 * HK) & (np.hypot(bc[:, 0], bc[:, 2] - J['neck'][2]) < .085)]
NKS = Surface(body.v, body.f[_nk])               # the bare neck itself, above the shoulders
br = np.array([[np.linalg.norm((NKS.out(neck_c(y), q, .3) - neck_c(y)) * [1, 0, 1]) for q in d_n] for y in Y_NECK + np.array([.012, .024, .036]) * HK])
br = soft_ring(np.clip(np.where(br > .03, br, np.nan_to_num(np.nanmedian(np.where(br > .03, br, np.nan)), nan=.058)).max(0), .042, .072))
br = br + .010 * (1 - fr_)
rc_ = soft_ring(np.array([np.linalg.norm((SC.out(neck_c(y), q) - neck_c(y)) * [1, 0, 1]) for q, y in zip(d_n, base_y)]))
HIGH = {'henna': .046, 'veit': .026, 'grete': .012, 'jost': .022}[WHO]
rows = [[SC.out(neck_c(y) - V(0, .032, 0), q) - q * .003 for q, y in zip(d_n, base_y)]]
for h, k, o in ((-.006, .1, .000), (.004, .35, .006), (.45 * HIGH, .9, .008), (HIGH, 1, .008), (HIGH + .002, 1, .003), (.4 * HIGH, 1, .000)):
    rows.append([neck_c(y) * [1, 0, 1] + q * (lerp(r_, r, k) + o) + V(0, y + h, 0) for q, r_, r, y in zip(d_n, rc_, br, base_y)])
G = smooth_grid(np.array(rows), 1, .3, wrap=True)
add('collar', 'cloth_dorf', G, transfer_weights(G.reshape(-1, 3), body.v, body.f[bf], w_body), wrap=True, kind='collar')


def arm_ring(s, t, n, surf, gap):
    """Closed ring around the arm at arm_param t."""
    a0, b0, c0 = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
    p, ax = (lerp(b0, c0, t - 1), norm(c0 - b0)) if t >= 1 else (lerp(a0, b0, t), norm(b0 - a0))
    fr = frame(ax, -body.palm_normal(s.lower()))
    q = np.array([fr[:, 1] * math.cos(x) + fr[:, 2] * math.sin(x) for x in np.linspace(0, 2 * math.pi, n, endpoint=False)])
    r = np.array([np.linalg.norm(surf.out(p, d, .16, default=p + d * .045) - p) for d in q])
    r = np.minimum(soft_ring(r), np.median(r) * 1.2)
    return p + q * (r + gap)[:, None]


def arm_weights(G, s):
    w = rig.one(G.shape[0] * G.shape[1], 'foreArm' + s)
    rig.split_twist(w, G.reshape(-1, 3))
    return w


for s, sd in SIDES:
    if ROLLED:                                   # rolled-up sleeve: two soft turns
        prof = [(T_CUFF + .005, -.003), (T_CUFF + .03, .003), (T_CUFF, .0115), (T_CUFF - .06, .0140), (T_CUFF - .105, .0115), (T_CUFF - .115, .0145), (T_CUFF - .18, .0155), (T_CUFF - .23, .002)]
    else:                                        # a narrow cuff
        prof = [(T_CUFF - .10, .000), (T_CUFF - .10, .0055), (T_CUFF + .035, .0040), (T_CUFF + .045, .0015), (T_CUFF + .025, -.0060)]
    G = np.array([arm_ring(s, t, 12, hull, g + .002) for t, g in prof])
    if ROLLED:
        i_, j_ = np.mgrid[0:len(prof), 0:12]
        c = G.mean(1, keepdims=True)
        G = c + (G - c) * (1 + .045 * np.sin(j_ * 2.4 + i_ * .9 + sd) * (i_ > 1) + .03 * np.sin(j_ * 1.1 - i_))[..., None]
    add('cuff' + s, 'cloth_dorf', G, arm_weights(G, s), wrap=True, kind='roll' if ROLLED else 'cuff')

# ---- aprons: Veit's of leather with a bib, Grete's of linen from the waist; the lower part rides on the skirt ---------------------


def trunk_grid(ys, angs, gap, smooth=6, on=None):
    """Rows of heights, columns of angles: a calm shell that stays clear of what is below it."""
    r0 = np.array([[np.linalg.norm((on or ST).out(AX(y), V(math.sin(x), 0, math.cos(x))) - AX(y)) for x in angs] for y in ys])
    r1 = smooth_grid(r0[..., None], smooth, .5)[..., 0]
    r1 = r1 + max((r0 - r1).max(), 0) * .9
    D_ = np.stack([np.sin(angs), 0 * angs, np.cos(angs)], 1)
    return np.array([[AX(y) + q * (r + gap) for q, r in zip(D_, rw)] for y, rw in zip(ys, r1)])


def skirt_patch(a0, a1, t0, t1, nr, nc, gap, taper=0.0):
    """Calm shell over the skirt; returns grid and the (angle, t) of its points."""
    A_, T_ = np.meshgrid(np.linspace(-1, 1, nc), np.linspace(0, 1, nr))
    ang, tt = (a0 + a1) / 2 + A_ * (a1 - a0) / 2 * (1 - taper * T_), lerp(t0, t1, T_)
    base = np.array([[skirt_at(SKC, x, t) for x, t in zip(*q)] for q in zip(ang, tt)])
    out_ = norm(base * [1, 0, 1])
    over = np.array([[np.dot(skirt_at(SK, x, t) - b, o) for x, t, b, o in zip(*q)] for q in zip(ang, tt, base, out_)])
    N = outward(base, V(0, base[..., 1].mean(), 0))
    lift = smooth_grid(np.maximum(over, 0)[..., None], 2, .5)
    return smooth_grid(base + N * (gap + np.maximum(over[..., None], lift)), 1, .4), ang, tt


pad = lambda q: np.pad(q, 1, mode='edge').ravel()
if WHO in ('veit', 'grete'):
    wide_, t1_, th_ = (.86, .93, .0045) if WHO == 'veit' else (.98, .86, .0035)
    G, ang, tt = skirt_patch(-wide_, wide_, .0, t1_, 8, 11, .005 if WHO == 'veit' else .004, -.10)
    if WHO == 'grete':                           # soft folds of its own, falling from the band
        G += norm(G * [1, 0, 1]) * (.006 * np.sin(ang * 9 + .7) * np.linspace(0, 1, 8)[:, None] ** .7 * (1 + .4 * np.sin(ang * 4)))[..., None]
    def clear(G, gap):
        """The corners of a patch move out until the skirt lies below it everywhere, not only at the corners."""
        sk_ = Surface(sk_v, sk_f)
        for _ in range(8):
            fine = np.array([[lerp(lerp(G[r, c], G[r, c + 1], u), lerp(G[r + 1, c], G[r + 1, c + 1], u), v) for c in range(G.shape[1] - 1) for u in (0, .33, .67, 1)] for r in range(G.shape[0] - 1) for v in (0, .5, 1)])
            o = norm(fine * [1, 0, 1])
            hit = np.array([[sk_.out(AX(p[1]), q, .5) for p, q in zip(*rw)] for rw in zip(fine, o)])
            lack = gap - ((fine - hit) * o).sum(-1)
            if lack.max() < .001:
                break
            for r in range(G.shape[0]):
                for c in range(G.shape[1]):
                    k = max(lack[max(3 * (r - 1), 0):3 * r + 3, max(4 * (c - 1), 0):4 * c + 4].max(), 0)
                    G[r, c] += norm(G[r, c] * [1, 0, 1]) * k * .7
        return G
    G = clear(G, .0055)
    S = shell(G, outward(G, V(0, G[..., 1].mean(), 0)), th_, sink=.001, sides='blr')
    pa, pt = np.pad(ang, ((0, 1), (1, 1)), mode='edge').ravel(), np.pad(tt, ((0, 1), (1, 1)), mode='edge').ravel()
    add('apron', 'cloth_dorf', S, skirt_weights(pa, pt), kind='apron', out=V(0, 0, 1))
if WHO == 'veit':
    ys = np.linspace(Y_NECK - .165 * HK, Y_BELT - .004, 6)
    G = trunk_grid(ys, np.linspace(-.80, .80, 9), .005, 2)
    G = V(0, 0, 0) + G * np.stack([np.interp(np.linspace(0, 1, 6), [0, .55, 1], [.62, .86, 1])[:, None].repeat(9, 1), np.ones((6, 9)), np.ones((6, 9))], -1)      # narrower towards the top
    G = ST.push_out(G.reshape(-1, 3), .006, 2).reshape(G.shape)
    S = shell(G, outward(G, V(0, Y_BELT + .2, 0)), .0040, sink=.002, sides='tlr')
    add('bib', 'cloth_dorf', S, on_trunk(S), kind='apron', out=V(0, 0, 1))
    BIB = G

# ---- belt or band at the waist --------------------------------------------------------------------------------------------------
ON = Surface(np.concatenate([TRUNK[0], *([sk_v] if SKIRT else []), *([parts[k].pos for k in ('apron', 'bib') if k in parts])]),
             np.concatenate([tri_faces(TRUNK[1]), *([tri_faces(sk_f) + len(TRUNK[0])] if SKIRT else [])] + [parts[k].tris + len(TRUNK[0]) + len(sk_v) + (len(parts['apron'].pos) if k == 'bib' else 0) for k in ('apron', 'bib') if k in parts]))
hipsw = lambda G: rig.mix(G.shape[0] * G.shape[1], hips=np.full(G.shape[0] * G.shape[1], .8), spine=np.full(G.shape[0] * G.shape[1], .2))
BW = {'henna': .021, 'veit': .016, 'grete': .022, 'jost': .024}[WHO]           # half the width of the belt
a_b, d_b = ring_dirs(26)
rr = np.array([max(np.linalg.norm(ON.out(AX(Y_BELT + h), q) - AX(Y_BELT + h)) for h in (BW, .6 * BW, 0, -.6 * BW, -BW)) for q in d_b])
rr = np.maximum(soft_ring(rr), rr - .002) + (.0045 if WHO == 'jost' else .0015)
dip = {'jost': .014, 'henna': .006}.get(WHO, .003)
G = np.array([[AX(Y_BELT + h - dip * math.cos(x)) + q * (r + o) for q, r, x in zip(d_b, rr, a_b)] for h, o in ((BW, -.008), (BW * .92, .0030), (-BW * .92, .0030), (-BW, -.008))])
add('belt', 'cloth_dorf' if WHO == 'grete' else 'leather_metal', G, hipsw(G), wrap=True, kind='band' if WHO == 'grete' else 'belt')


def on_belt(ang, h=0.0, out=0.0):
    k = np.interp(ang % (2 * math.pi), np.r_[a_b, 2 * math.pi], np.r_[rr, rr[0]])
    return V(math.sin(ang), 0, math.cos(ang)) * (k + .003 + out) + AX(Y_BELT + h - dip * math.cos(ang))


def buckle(c, right, up, out, w, h, bar=.0040, th=.004, n=12):
    """Rounded rectangular frame."""
    path = []
    for i in range(n):
        cx, cy = math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)
        k = (abs(cx) ** 4 + abs(cy) ** 4) ** -.25
        path.append((c + right * cx * k * w / 2 + up * cy * k * h / 2, norm(right * cx * k * h + up * cy * k * w)))
    G = np.array([[p + s * x + out * y for x, y in ((-bar, 0), (-bar * .6, th), (bar * .6, th), (bar, 0))] for p, s in path])
    return np.concatenate([G, G[:1]], 0)


def cord(pts, nrm, r, seg=4, closed=False, flat=1.0):
    """Round string along points; nrm = outward directions."""
    pts, nrm = np.asarray(pts, float), np.asarray(nrm, float)
    t = norm(np.roll(pts, -1, 0) - np.roll(pts, 1, 0)) if closed else norm(np.gradient(pts, axis=0))
    s = norm(np.cross(t, nrm))
    o = np.cross(s, t)
    r = np.broadcast_to(np.asarray(r, float), (len(pts),))
    an = np.linspace(0, 2 * math.pi, seg, endpoint=False) + math.pi / seg
    G = np.array([pts + (s * math.cos(x) + o * math.sin(x) * flat) * r[:, None] for x in an]).transpose(1, 0, 2)
    return np.concatenate([G, G[:1]], 0) if closed else G


if WHO in ('jost', 'henna', 'veit'):
    c_, o_ = on_belt(0 if WHO != 'veit' else .55), norm(V(0, -.05, 1)) if WHO != 'veit' else norm(V(math.sin(.55), 0, math.cos(.55)))
    r_x = norm(np.cross(V(0, 1, 0), o_))
    add('buckle', 'leather_metal', buckle(c_, r_x, V(0, 1, 0), o_, BW * 2.5, BW * 2.7), 'hips', kind='iron' if WHO == 'jost' else 'brass', out=o_)
if WHO == 'henna':                               # the keys of the village on an iron ring at her left hip
    ka = .92
    kc, ko = on_belt(ka, -.030, .010), V(math.sin(ka), 0, math.cos(ka))
    kr = norm(np.cross(V(0, 1, 0), ko))
    an = np.linspace(0, 2 * math.pi, 10, endpoint=False)
    G = cord([kc + (kr * math.sin(x) + V(0, 1, 0) * math.cos(x)) * .024 + ko * .004 for x in an], np.repeat(ko[None], 10, 0), .0022, 4, True)
    add('keyring', 'leather_metal', G, 'hips', kind='iron', out=ko)
    for i, (dx, L_, tilt) in enumerate(((-.014, .105, -.16), (.002, .125, .02), (.016, .095, .20))):
        ax_ = norm(V(0, -1, 0) + kr * tilt)
        sd_ = np.cross(ax_, ko)
        o0 = kc + kr * dx - V(0, .022, 0) + ko * (.004 + .004 * i)
        add(f'bow{i}', 'leather_metal', cord([o0 + ax_ * .012 + (sd_ * math.sin(x) + ax_ * math.cos(x)) * .0125 for x in np.linspace(0, 2 * math.pi, 7, endpoint=False)], np.repeat(ko[None], 7, 0), .0026, 3, True), 'hips', kind='iron', out=ko)
        add(f'shank{i}', 'leather_metal', cord([o0 + ax_ * .024, o0 + ax_ * L_], np.repeat(ko[None], 2, 0), .0030, 4), 'hips', kind='iron')
        q0 = o0 + ax_ * (L_ - .020)
        add(f'bit{i}', 'leather_metal', np.array([[q0 + sd_ * y + ax_ * x + ko * z for x, z in ((0, -.0015), (0, .0015), (.018, .0015), (.018, -.0015))] for y in (.001, .015 + .003 * i)]), 'hips', wrap=True, kind='iron')
if WHO == 'veit':                                # straps of the bib around the neck, tie of the apron
    for s, sd in SIDES:
        top = BIB[0, 7 if sd > 0 else 1]
        way = [top - V(0, .012, 0)]
        for y, x in ((Y_NECK - .09 * HK, .074), (Y_NECK - .035 * HK, .070), (Y_NECK + .004, .062)):
            way.append(ST.out(V(sd * x, y, -.01), V(0, .25, 1)) + V(0, 0, .003))
        way.append(neck_c(Y_NECK + .010) + V(sd * .066, .012, -.030))
        q = catmull(way, 9)
        G = cord(q, norm(q - V(0, Y_NECK - .15, -.03)), .0085, 4, flat=.25)
        add('strap' + s, 'leather_metal', G, on_trunk(G), kind='strap')
        p_ = parts['strap' + s]                  # under the cloak nobody sees them, and at the neck they would only poke through
        m_ = p_.pos[p_.tris].mean(1)
        p_.tris = p_.tris[(m_[:, 2] > J['neck'][2] + .030) & (m_[:, 1] < Y_NECK - .035 * HK)]
# fmt: buttons and lacing
if WHO == 'grete':                               # laced bodice: a cord that crosses between two rows of eyelets
    ys = np.linspace(Y_BELT + .040, VEST['low'] - .012, 6)
    eye = [[ST.out(V(sd * lerp(.012, .024, i / 5), y, 0), V(0, 0, 1)) + V(0, 0, .0035) for sd in (1, -1)] for i, y in enumerate(ys)]
    for k in (0, 1):
        q = [eye[i][(i + k) % 2] for i in range(6)]
        G = cord(q, np.repeat(V(0, 0, 1)[None], 6, 0), .0024, 4)
        add(f'lace{k}', 'leather_metal', G, on_trunk(G), kind='cord')
if WHO == 'jost':
    for i in range(4):                           # wooden buttons of the waistcoat, none of them closed
        y = lerp(Y_BELT + .05, VEST['low'] - .005, i / 3)
        c = ST.out(V(-.040 - (y < VEST['low']) * (VEST['low'] - y) * .16, y, 0), V(0, 0, 1))
        G = np.array([[c + V(math.cos(x) * r_, math.sin(x) * r_, z) for x in np.linspace(0, 2 * math.pi, 7, endpoint=False)] for r_, z in ((.0105, .000), (.0100, .0045), (.0055, .0060), (.0001, .0050))])
        add(f'button{i}', 'leather_metal', G, np.repeat(on_trunk(c[None]), 28, 0), wrap=True, kind='horn', out=V(0, 0, 1))


# ---- shawl and short cloak: in the pose of rest, hung over shoulders and arms as a cloth hangs, then taken back into the bind pose ------
def unskin(v, w, pose=None):
    M = rig.world(pose)
    S = np.stack([M[n] @ rig.ibm(n) for n in rig.names])
    A = np.einsum('vb,bij->vij', pad_w(w), S)
    return np.linalg.solve(A, np.concatenate([v, np.ones((len(v), 1))], 1)[..., None])[:, :3, 0]


def cape_weights(v, t):
    """Yoke on chest and shoulders; over the arms partly on them; the back on the cape chain."""
    x, yr = np.abs(v[:, 0]), v[:, 1]
    side = smoothstep(.095, .175, x)
    low = smoothstep(P['upperArmL'][1] - .02, P['upperArmL'][1] - .20, yr)
    arm = side * lerp(.60, .97, low)
    bk = (1 - side) * smoothstep(.02, -.03, v[:, 2]) * smoothstep(P['cape1'][1] + .10, P['cape1'][1] - .04, yr)
    k2 = smoothstep(P['cape1'][1], P['cape2'][1] - .02, yr)
    sg = v[:, 0] > 0
    sh = arm * (1 - low) * .5
    return rig.mix(len(v), chest=(1 - arm - bk) * lerp(1, .6, low * (v[:, 2] > 0)), spine=(1 - arm - bk) * .4 * low * (v[:, 2] > 0), shoulderL=sh * sg, shoulderR=sh * ~sg, upTwistL=(arm - sh) * sg * .5, upTwistR=(arm - sh) * ~sg * .5,
                   upperArmL=(arm - sh) * sg * .5, upperArmR=(arm - sh) * ~sg * .5, cape1=bk * (1 - k2), cape2=bk * k2)


CNC, CNR = 31, 11
CS_ = {'henna': dict(open=.13, top=.030, len=lambda a: .30 + .30 * np.exp(-((math.pi - np.abs(a)) / .62) ** 2) + .16 * np.exp(-((np.abs(a) - .30) / .30) ** 2), pleats=13, deep=.021),
       'veit': dict(open=.34, top=.022, len=lambda a: .345 + .03 * np.sin(a * 3 + 1) + .02 * np.cos(a), pleats=9, deep=.021)}.get(WHO)


def build_cape():
    src_ = [(up_v, up_f, up_w)] + [(parts[k].pos, parts[k].tris, parts[k].w) for k in ('strapL', 'strapR', 'bib') if k in parts]
    vs, fs, n0 = [], [], 0
    for v, f, w in src_:
        vs.append(rig.skin(v, pad_w(w)))
        fs.append(tri_faces(f) + n0)
        n0 += len(v)
    hs = Surface(np.concatenate(vs), np.concatenate(fs))
    dy = P['neck'][1] - J['neck'][1]
    y_top = Y_NECK + dy + CS_['top'] * HK
    al = np.linspace(CS_['open'], 2 * math.pi - CS_['open'], CNC)
    al = np.where(al > math.pi, al - 2 * math.pi, al)              # 0 = front, left positive
    ys = np.linspace(y_top, y_top - .66 * HK, 45)
    c0 = lambda y: V(0, y, lerp(J['neck'][2] - .006, J['chest'][2] + .010, smoothstep(y_top - .02, y_top - .14, y)))
    R_ = np.array([[np.linalg.norm(hs.out(c0(y), V(math.sin(a), 0, math.cos(a)), .5, default=c0(y) + V(math.sin(a), 0, math.cos(a)) * .055) - c0(y)) for a in al] for y in ys])
    for i in range(1, len(R_)):                                    # it hangs from the widest place above and sinks back towards the body below it: heavy wool, no bell
        R_[i] = np.maximum(R_[i] + .004, R_[i - 1] - (.30 if WHO == 'henna' else .12) * abs(ys[i] - ys[i - 1]))
    for _ in range(3):
        R_[:, 1:-1] = np.maximum(R_[:, 1:-1], (R_[:, :-2] + 2 * R_[:, 1:-1] + R_[:, 2:]) / 4) * .5 + ((R_[:, :-2] + 2 * R_[:, 1:-1] + R_[:, 2:]) / 4) * .5
    R_ = R_ + .006 + (.004 if WHO == 'henna' else .012) * smoothstep(.05, .5, np.linspace(0, 1, 45))[:, None]
    pts, meta = np.zeros((CNR, CNC, 3)), np.zeros((CNR, CNC, 2))
    for c, a in enumerate(al):
        d = V(math.sin(a), 0, math.cos(a))
        line = np.array([c0(y) + d * r for y, r in zip(ys, R_[:, c])])
        s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
        t_ = np.linspace(0, 1, CNR) ** .9
        L_ = min(CS_['len'](a) * HK, s_[-1])
        for j in range(3):
            pts[:, c, j] = np.interp(t_ * L_, s_, line[:, j])
        meta[:, c] = np.stack([np.full(CNR, c / (CNC - 1)), t_], 1)
    pts = smooth_grid(pts, 2, .45)
    v0, f = pts.reshape(-1, 3), grid_faces(CNC, CNR)
    if (vertex_normals(v0, f) * (v0 - c0(y_top - .1))).sum() < 0:
        f = f[:, ::-1]
    hv, hf = subdivide(v0, f, 2)
    m0 = subdivide(np.c_[meta.reshape(-1, 2), np.zeros(len(v0))], f, 2, simple=True)[0]
    n_ = vertex_normals(hv, hf)
    u_, t_ = m0[:, 0], m0[:, 1]
    r_, h = np.random.default_rng(5), np.zeros(len(hv))
    for i, c_ in enumerate(np.linspace(.03, .97, CS_['pleats']) + r_.normal(0, .015, CS_['pleats'])):      # folds that fall from the shoulders and open towards the hem
        t0, w_, H_ = r_.uniform(.12, .38), r_.uniform(.018, .030), CS_['deep'] * r_.uniform(.7, 1.3)
        x_ = u_ - c_ - .010 * np.sin(t_ * 5 + i)
        ww = w_ * (.75 + .7 * t_)
        h += H_ * smoothstep(t0, t0 + .4, t_) * (np.exp(-(x_ / ww) ** 2) - .5 * np.exp(-((np.abs(x_) - 1.8 * ww) / ww) ** 2))
    hv = hv + n_ * (h + (fbm(hv * 18, 3, 5) - .5) * .004)[:, None]
    k = len(v0)
    w, wh = cape_weights(hv[:k], t_[:k]), cape_weights(hv, t_)
    lo_ = hs.push_out(hv[:k], .017 if WHO == 'henna' else .014, 2)
    return unskin(hv, wh), hf, unskin(lo_, w), f, np.c_[u_, t_][:k], w, lo_


if CAPE:
    ck_hi, ck_hf, ck_v, ck_f, ck_m, ck_w, ck_rest = build_cape()
    CK = ck_rest.reshape(CNR, CNC, 3)
    if WHO == 'henna':                           # brass clasp where the shawl meets
        c = (CK[2, 0] + CK[2, -1]) / 2
        o_ = norm(V(0, .12, 1))
        c = V(c[0], c[1], max(CK[2, 0][2], CK[2, -1][2]) + .003)
        CLASP = c
        for nm, r0, prof_, kd in (('clasp', .0265, ((1.0, -.002), (.97, .0030), (.80, .0046), (.70, .0030), (.45, .0040), (.001, .0056)), 'brass'),):
            G = np.array([[c + V(1, 0, 0) * math.cos(x) * r0 * r_ + norm(np.cross(o_, V(1, 0, 0))) * math.sin(x) * r0 * r_ + o_ * z for x in np.linspace(0, 2 * math.pi, 14, endpoint=False)] for r_, z in prof_])
            w_ = rig.one(G.shape[0] * 14, 'chest')
            add(nm, 'leather_metal', unskin(G.reshape(-1, 3), w_).reshape(G.shape), w_, wrap=True, kind=kd, out=o_)
    else:                                        # a cord with two wooden toggles holds the cloak
        a_, b_ = CK[1, 0], CK[1, -1]
        m_ = (a_ + b_) / 2 + V(0, -.022, .012)
        q = catmull([a_ + V(0, 0, .004), m_, b_ + V(0, 0, .004)], 7)
        w_ = rig.one(7 * 4, 'chest')
        G = cord(q, np.repeat(V(0, 0, 1)[None], 7, 0), .0032, 4)
        add('cloakcord', 'leather_metal', unskin(G.reshape(-1, 3), w_).reshape(G.shape), w_, kind='cord')
        for nm, c in (('toggleA', a_), ('toggleB', b_)):
            G = np.array([[c + V(0, h, .006) + V(math.cos(x) * r_, 0, math.sin(x) * r_) for x in np.linspace(0, 2 * math.pi, 6, endpoint=False)] for h, r_ in ((.019, .002), (.014, .0065), (-.014, .0065), (-.019, .002))])
            w_ = rig.one(24, 'chest')
            add(nm, 'leather_metal', unskin(G.reshape(-1, 3), w_).reshape(G.shape), w_, wrap=True, kind='horn')

# ---- neckerchief: Jost's of ochre wool ----------------------------------------------------------------------------------------------
nf_ = bf[(np.abs(bc[:, 0]) < .15) & (bc[:, 1] > Y_NECK - .08)]
if WHO == 'jost':
    a, d = ring_dirs(20)
    SN_ = Surface(body.v, body.f[nf_])
    C0 = V(0, 0, J['neck'][2] + .004)
    RN = np.minimum(soft_ring(np.array([np.linalg.norm(SN_.out(C0 + V(0, Y_NECK - .012, 0), dd, .22, default=C0 + V(0, Y_NECK - .012, 0) + dd * .085) - C0 - V(0, Y_NECK - .012, 0)) for dd in d])), .110) - .004
    fr2, rows = (np.cos(a) + 1) / 2, []
    for k, (h, o) in enumerate(((.034, -.012), (.042, -.002), (.036, .010), (.018, .019), (-.004, .025), (-.026, .030), (-.042, .022), (-.050, .008))):
        wob = .004 * np.sin(a * 3 + k * .8) + .003 * np.sin(a * 5 + 1.3 * k)
        y = Y_NECK + h * (1 - .20 * fr2) - .046 * fr2 ** 2 - .006 + .005 * np.sin(a * 2 + .6)
        rows.append(C0 + d * (RN + o + wob + .010 * fr2 * (h < 0))[:, None] + np.stack([0 * a, y, 0 * a], 1))
    G = smooth_grid(np.array(rows), 1, .25, wrap=True)
    add('scarf', 'cloth_dorf', G, transfer_weights(G.reshape(-1, 3), body.v, body.f[bf], w_body), wrap=True, kind='scarf')
    kc = G[4, 0] + V(.012, -.012, .004)
    G = np.array([[kc + V(math.cos(x) * r_ * .95, y_ + .006 * math.sin(x * 2), math.sin(x) * r_ * .72) for x in np.linspace(0, 2 * math.pi, 8, endpoint=False)] for y_, r_ in ((.022, .005), (.016, .017), (.000, .0225), (-.014, .017), (-.020, .006))])
    add('knot', 'cloth_dorf', G, np.repeat(on_trunk((kc - V(0, .05, .02))[None]), 40, 0), wrap=True, kind='scarf')
    for i, (dx, L_, w_) in enumerate(((-.026, .085, .040), (.024, .105, .044))):
        rows = []
        for r in range(5):
            t = r / 4
            cx, yy = kc[0] + dx * (.25 + .95 * t), kc[1] - .010 - L_ * t
            rows.append([ST.out(V(cx + (c_ / 3 - .5) * w_ * (.40 + .75 * t), yy - abs(c_ / 3 - .5) * -.02 * t, 0), V(0, 0, 1)) + V(0, 0, .012 * (1 - t) + .006 + (.004 if c_ in (1, 2) else 0) + .004 * math.sin(c_ * 2 + i)) for c_ in range(4)])
        G = np.array(rows)
        G[0, :, 2] = np.minimum(G[0, :, 2], kc[2])
        add(f'end{i}', 'cloth_dorf', G, on_trunk(G), kind='scarf_end', out=V(0, 0, 1))


# ---- boots: one last for the whole village; the cut (which faces, which pieces) is always Henna's, so that all share one picture -------------
def build_boot():
    f_ = os.path.join(WORK, 'dorf_bootsel.npz')
    if WHO == 'henna':
        sel = tights[(tc[:, 1] < Y_BOOT) & (tc[:, 0] > 0)]
    else:
        sel = np.load(f_)['sel'] if os.path.exists(f_) else sys.exit('build henna first: the boots are cut after hers')
    v, f, used = compact(body.v, body.f[sel])
    bd, n, y = boundary(f, len(v)), vertex_normals(v, f), v[:, 1]
    foot = 1 - smoothstep(SOLE + .09, SOLE + .16, y)
    v0 = v + n * (.009 + .005 * foot)[:, None]
    v0 = lerp(v0, smooth_mesh(v0, f, 14, .5, fixed=bd), (foot * .9)[:, None])
    toe = v[:, 2].max()
    v0[:, 1] = np.where(v0[:, 1] < SOLE + .012, SOLE + .001, v0[:, 1] + .008 * smoothstep(J['footL'][2] + .02, toe, v0[:, 2]) * foot)
    v0[bd, 1] = v0[bd, 1].mean()
    hv, hf = subdivide(v0, f, 3)
    hn = vertex_normals(hv, hf)
    ang = np.arctan2(hv[:, 0] - np.interp(hv[:, 1], [J['footL'][1], KNEE], [J['footL'][0], J['shinL'][0]]), hv[:, 2] - .02)
    r_, sp = np.random.default_rng(4), []
    for i in range(16):
        sp.append((r_.uniform(-math.pi, math.pi) * .055, SOLE + .105 + r_.uniform(0, .10), r_.normal(0, .28), r_.uniform(.09, .15), r_.uniform(.006, .010), r_.uniform(.003, .006), r_.normal(0, .5)))
    h = folds(ang * .055, hv[:, 1], sp, wrap=2 * math.pi * .055) * smoothstep(SOLE + .07, SOLE + .10, hv[:, 1])
    bend = np.exp(-((hv[:, 2] - (toe - .085)) / .012) ** 2) + .7 * np.exp(-((hv[:, 2] - (toe - .110)) / .009) ** 2)
    h += -.0024 * bend * smoothstep(SOLE + .02, SOLE + .04, hv[:, 1]) * (hv[:, 1] < SOLE + .11) + (fbm(hv * 40, 3, 2) - .5) * .0014
    return hv + hn * h[:, None], hf, v0, f, w_body[used], sel


bo_hi, bo_hf, bo_v, bo_f, bo_w, bo_sel = build_boot()
if WHO == 'henna':
    np.savez(os.path.join(WORK, 'dorf_bootsel.npz'), sel=bo_sel)
SB = Surface(bo_v, bo_f)
leg_c = lambda y: V(np.interp(y, [J['footL'][1], KNEE], [J['footL'][0], J['shinL'][0]]), y, np.interp(y, [J['footL'][1], KNEE], [J['footL'][2] - .005, J['shinL'][2]]))
top_b = bo_v[boundary(bo_f, len(bo_v)), 1].mean()


def leg_ring(y, n, gap):
    c = leg_c(y)
    _, d_ = ring_dirs(n)
    return c + d_ * (soft_ring(np.array([np.linalg.norm(SB.out(c, q, .25) - c) for q in d_])) + gap)[:, None]


def SWAP():
    """Left and right joints exchanged (columns of a weight table)."""
    o = {'L': 'R', 'R': 'L'}
    return [rig.names.index(m) if (m := n[:-1] + o.get(n[-1], n[-1])) in rig.names else i for i, n in enumerate(rig.names)]


def mirror(p, name):
    q = Part(name, p.material, p.pos * [-1, 1, 1], p.nrm * [-1, 1, 1], p.uv.copy(), p.tris[:, ::-1], pad_w(p.w)[:, SWAP()])
    for k in ('kind', 'param', 'edge', 'size', 'piece', 'metric', 'texels'):
        if hasattr(p, k):
            setattr(q, k, getattr(p, k))
    q.twin = p.name
    parts[name] = q
    return q


ws = lambda G: transfer_weights(G.reshape(-1, 3), bo_v, bo_f, bo_w)
yt = top_b - .012
G = np.array([leg_ring(min(y, yt), 14, g) + V(0, y - min(y, yt), 0) for y, g in ((yt - .02, -.004), (yt + .012, .000), (yt + .017, .008), (yt + .010, .0135), (yt - .030, .0115), (yt - .034, .001))])
add('bootcuffL', 'leather_metal', G, ws(G), wrap=True, kind='strap')
_s = bo_v[bo_v[:, 1] < SOLE + .03]               # sole with a heel: outline of the foot
an_, dd_ = ring_dirs(22)
cs = V((_s[:, 0].min() + _s[:, 0].max()) / 2, 0, (_s[:, 2].min() + _s[:, 2].max()) / 2)
q2 = (_s - cs) * [1, 0, 1]
rad = soft_ring(np.array([max((q2 @ x).max() if (m := (q2 @ x) > .85 * np.linalg.norm(q2, axis=1)).sum() == 0 else (q2[m] @ x).max(), .02) for x in dd_]))
rows = []
for h, k, o in ((SOLE + .006, 1, -.004), (SOLE + .004, 1, .004), (.004, 1, .003), (.0, 1, -.003), (.0, .02, 0)):
    rows.append([cs + q * (r * k + o) + V(0, h, 0) for q, r in zip(dd_, rad)])
G = np.array(rows)
add('soleL', 'leather_metal', G, ws(G * [1, 0, 1] + V(0, SOLE + .02, 0)), wrap=True, kind='sole')
for n_ in ('bootcuffL', 'soleL'):
    mirror(parts[n_], n_[:-1] + 'R')
if WHO in ('henna', 'grete'):                     # their skirts hide the tops of the boots
    del parts['bootcuffL'], parts['bootcuffR']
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
OPEN = {'henna': -.030, 'veit': -.050, 'grete': -.110, 'jost': -.060}[WHO]     # how far down the throat shows in front
NECK_F = bf[is_trunk & (np.abs(bc[:, 0]) < .13) & (bc[:, 1] > Y_NECK + lerp(.022, OPEN, smoothstep(-.02, .05, bc[:, 2])))]
arm_f = {}
if ROLLED:                                       # bare forearms below the rolled sleeves; they lie on the island of the trunk
    for s, sd in SIDES:
        t_ = arm_param(bc, s)[0]
        arm_f[s] = bf[is_trunk & (np.sign(bc[:, 0]) == sd) & (t_ > T_CUFF - .20) & (np.abs(bc[:, 0]) > .28)]     # (feet lie in line with the arms, too)
hv_all = vertex_normals(body.v, body.f[bf])
MORPH = {'blink': {EX + 'eye-left-closure': 1, EX + 'eye-right-closure': 1}, 'browUp': {EX + 'eyebrows-left-up': .9, EX + 'eyebrows-right-up': 1},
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
CELLS = {'head': (.004, .004, .992, .738), 'hand': (.004, .752, .300, .244), 'neck': (.312, .752, .200, .244), 'arm': (.645, .752, .150, .110), 'mouth': (.520, .752, .120, .110), 'eye': (.802, .752, .194, .194)}
TCELL, GCELL = (.520, .870, .130, .062), (.660, .870, .130, .062)
box_of = lambda f: (B.uv[B.fuv[f]].reshape(-1, 2).min(0), B.uv[B.fuv[f]].reshape(-1, 2).max(0))
BOX = {'hand': box_of(hand_f['L']), 'mouth': box_of(mouth_f), 'neck': box_of(NECK_F), **({'arm': box_of(arm_f['L'])} if ROLLED else {})}
ARM_SUM = box_of(arm_f['L'])[0][0] + box_of(arm_f['R'])[1][0] if ROLLED else 0


def skin_uv(uv, zone, right=False):
    if zone == 'head':
        q = np.stack([WX(uv[:, 1]), WY(uv[:, 0])], 1)
    else:
        uv = np.stack([(ARM_SUM if zone == 'arm' else 1.124) - uv[:, 0], uv[:, 1]], 1) if right else uv
        q = np.clip((uv - BOX[zone][0]) / (BOX[zone][1] - BOX[zone][0]), 0, 1)
    x, y, w, h = CELLS[zone]
    return q * [w, h] + [x, y]


log('eye', EYE.round(3), 'head scale', HS.round(3), 'faces', len(head_f), len(mouth_f), len(NECK_F), {k: len(v) for k, v in hand_f.items()})
HAIRLINE = (np.radians([0, 14, 28, 42, 56, 68, 78, 88, 100, 112, 128, 150, 180]), np.array({
    'henna': [.064, .066, .068, .062, .044, .028, .016, .004, -.012, -.030, -.064, -.078, -.082], 'grete': [.056, .058, .060, .054, .038, .024, .014, .002, -.014, -.032, -.066, -.080, -.084],
    'veit': [.080, .084, .094, .092, .070, .044, .012, .012, .020, -.026, -.056, -.062, -.064], 'jost': [.062, .064, .074, .074, .054, .030, .002, .012, .020, -.030, -.060, -.068, -.070]}[WHO]))


def hair_height(p):
    """Height above the hairline (normal head size, negative = bare skin)."""
    az = np.arctan2(np.abs(p[..., 0]), p[..., 2] - HC[2])
    return (p[..., 1] - EY) / HS - np.interp(az, *HAIRLINE)


HEAD_TRIS = 2580 if WHO == 'jost' else 2650
skin_parts, skin_src = [], []
for name, fs, zone, right in (('head', head_f, 'head', False), ('mouth', mouth_f, 'mouth', False), ('neck', NECK_F, 'neck', False), ('handL', hand_f['L'], 'hand', False), ('handR', hand_f['R'], 'hand', True), *((('armL', arm_f['L'], 'arm', False), ('armR', arm_f['R'], 'arm', True)) if ROLLED else ())):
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
        p = thin_open(p, 1 - .90 * (1 - front[p.tris].mean()), front, 1.0)
        if len(p.tris) > HEAD_TRIS:
            p = thin_open(p, HEAD_TRIS / len(p.tris), rim_[p.src].astype(float))
    elif zone == 'mouth':
        p = mouth_lining(p, body, mouth_f, head_f, HS)
    elif zone == 'hand':
        p = decimate_part(p, .20, np.maximum(rim_[p.src], .5 * smoothstep(2.25, 2.7, arm_param(p.pos, name[-1])[0])))
    else:
        p = decimate_part(p, .45, rim_[p.src].astype(float))
    p.zone = name
    skin_parts.append(p)
skin_parts += mouth_parts(body, rig, mouth_f, head_f, DELTA, TCELL, GCELL, scale=HS, fine=False, drops=(.0058, .0058) if WHO in ('grete', 'jost') else (.0036, .0016), lift=.0055 if WHO in ('grete', 'jost') else .0035)
EYES = {}
for s in 'LR':
    G, c, r, th = eyeball(body, s.lower(), 8, 14)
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

# ---- hair: one set of strands for all, almost white; the material of each person tints it -----------------------------------------------------
_hc = body.v[body.f[head_f]].mean(1)
smooth_head = compact(smooth_mesh(body.v, body.f[bf], 3, .5), body.f[head_f[(_hc[:, 1] > EY - .155 * HS) & ((np.abs(_hc[:, 0]) < .074 * HS) | (_hc[:, 1] > EY + .030 * HS) | (_hc[:, 2] < HC[2] - .036 * HS))]])
SCALP = Surface(smooth_head[0], smooth_head[1])
SKINS = Surface(body.v, body.f[head_f])
ev_ = body.v[np.unique(body.f[head_f])]
ev_ = ev_[(ev_[:, 0] > ev_[:, 0].max() - .012 * HS) & (np.abs(ev_[:, 1] - EY) < .06 * HS)]
EAR = (ev_.min(0) + ev_.max(0)) / 2                    # middle of the outer ear
CROWN = HC + V(.010, .10, -.035) * HS
r_ = np.random.default_rng({'henna': 21, 'veit': 22, 'grete': 23, 'jost': 24}[WHO])
HAIR = {'henna': (.500, .488, .475), 'veit': (.600, .580, .545), 'grete': (.300, .185, .110), 'jost': (.215, .150, .105)}[WHO]      # tint (sRGB)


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
HA = 1024
LH = .56
LASH, BROW, WOVEN = (.0, .70, .30, .30), (.32, .60, .14, .15), (.50, .60, .50, .40)
_l = dict(width=(.75, 1.25), length=(.85, 1.0))
LANES = {       # one lane of the hair picture per kind of lock, see charlib.hair_strands
    'dense0': dict(width=(.75, 1.25), cell=(0, 0, .125, LH), length=(.7, 1.0), clumps=7, hairs=52, stray=14, tight=.40, spread=.9, wave=.03, drift=.25, depth=.3, root=.24),
    'dense1': dict(width=(.75, 1.25), cell=(.125, 0, .125, LH), length=(.7, 1.0), clumps=6, hairs=56, stray=14, tight=.50, spread=.9, wave=.04, drift=.35, depth=.3, root=.26),
    'lock0': dict(_l, cell=(.25, 0, .125, LH), clumps=5, hairs=42, stray=12, tight=.60, spread=.80, wave=.05, drift=.4, root=.26),
    'lock1': dict(_l, cell=(.375, 0, .125, LH), clumps=4, hairs=46, stray=12, tight=.66, spread=.78, wave=.06, drift=.5, root=.30),
    'thin0': dict(cell=(.50, 0, .125, LH), clumps=5, hairs=8, stray=12, length=(.7, 1.0), tight=.6, spread=.8, wave=.08, drift=.8, width=(.6, 1.0), frizz=.03, root=.3),
    'thin1': dict(cell=(.625, 0, .125, LH), clumps=2, hairs=6, stray=10, length=(.55, 1.0), tight=.5, spread=.9, wave=.12, drift=1.0, width=(.55, .9), frizz=.05, root=.3),
    'bd0': dict(cell=(.75, 0, .125, .28), clumps=7, hairs=26, stray=20, length=(.7, 1.0), tight=.40, spread=1.0, wave=.05, drift=.5, width=(.8, 1.3), root=.16),
    'bd1': dict(cell=(.75, .28, .125, .28), clumps=5, hairs=30, stray=18, length=(.7, 1.0), tight=.52, spread=.95, curl=.02, wave=.06, drift=.6, width=(.8, 1.3), root=.18),
    'baby': dict(cell=(.875, 0, .125, .28), clumps=0, hairs=0, stray=22, length=(.4, 1.0), wave=.10, drift=.35, width=(.55, .9), frizz=.02, root=.25),
    'stub': dict(cell=(.875, .28, .125, .28), clumps=0, hairs=0, stray=30, length=(.35, 1.0), wave=.12, drift=.9, width=(.9, 1.5), frizz=.02, root=.10),
    'brow': dict(cell=BROW, clumps=3, hairs=4, stray=8, length=(.6, 1.0), tight=.3, spread=.9, wave=.06, drift=.4, width=(.6, 1.0), frizz=.01, root=.3, depth=.2),
    'woven': dict(cell=WOVEN, clumps=50, hairs=20, stray=220, length=(1.0, 1.0), tight=.05, spread=1.8, wave=.010, drift=.8, width=(.17, .30), frizz=.02, root=.0, depth=.05, edge=.0)}
w_head = rig.one(1, 'head')
HV = np.unique(body.f[head_f])


def on_face(p):
    """Morphs of the face for things that grow on it."""
    i, d_ = nearest(p.pos, body.v[HV], 3)
    k = 1 / (d_ + 1e-4)
    k = k / k.sum(1, keepdims=True)
    p.morphs = {n_: np.einsum('ij,ijk->ik', k, d[HV][i]) for n_, d in DELTA.items()}
    return p


# the braid that Henna wears around her head
RING_Y = lambda a: (.103 - .060 * (1 - np.cos(a)) / 2 + .004 * np.sin(a + .6)) * HS + EY


def ring_at(a):
    """Points on the scalp under the braid and the directions out of it; a = 0 in front."""
    a = np.atleast_1d(a)
    p, n = [], []
    for x in a:
        q = SCALP.out(V(0, RING_Y(x) - .012 * HS, HC[2] - .010 * HS), V(math.sin(x), .12, math.cos(x)))
        p.append(q)
        n.append(norm(norm(q - (HC - V(0, .010, 0) * HS)) + V(0, .15, 0)))
    return np.array(p), np.array(n)


def comb(p, n, t):
    q = (p - HC) / HS
    if WHO == 'henna':                           # from the edge straight up to the braid, inside it smoothly back
        a = math.atan2(p[0], p[2] - HC[2])
        up = RING_Y(a) - p[1]
        if up > -.002 * HS:
            return norm(V(-q[0] * 1.4, 1.0, -.35 - .5 * max(q[2], 0) * 8 * (abs(q[0]) < .05)))
        return V(q[0] * .8, -.1, -1.0)
    if WHO == 'grete':                           # parted in the middle, over the temples back under the scarf
        sd = 1 if p[0] > .003 * HS else -1
        return norm(V(sd * lerp(1.0, .25, smoothstep(.01, .06, abs(q[0]))), lerp(.05, -.75, smoothstep(.015, .06, abs(q[0]))), -.35 - 6 * abs(q[0])))
    c = (p - CROWN) / HS
    d = V(c[0] * 1.6, -.25 - 1.5 * max(0, .06 - c[1]), c[2] * 1.4 + .015)
    sw = V(-c[2], 0, c[0]) * (.8 if WHO == 'veit' else 1.5)
    e_ = (p - EAR) / HS                              # above and before the ear it is combed back around it
    near_ = math.exp(-(e_[2] / .034) ** 2 - ((e_[1] - .035) / .032) ** 2) if abs(p[0]) > .04 * HS else 0
    return lerp(d + sw, V(0, .1 if e_[1] < .045 else -.25, -1.0) * .3, min(1, 1.3 * near_))


def rim_y(a):
    """Front edge of Grete's headscarf: height over the eyes (head units) at the azimuth a."""
    return np.interp(np.abs(a), np.radians([0, 20, 40, 60, 78, 92, 105, 120, 140, 160, 180]), [.072, .070, .063, .050, .038, .033, .024, -.004, -.044, -.070, -.078])


def keep_for(q):
    """Where cards grow at all: under a scarf nobody looks."""
    if WHO == 'grete':
        a = np.arctan2(q[:, 0], q[:, 2] - EAR[2])
        return ((q[:, 1] - EY) / HS < rim_y(a) + .006) & (np.abs(a) < 1.45) & ((np.abs(a) < 1.0) | (q[:, 1] > EY - .004 * HS))
    return np.ones(len(q), bool)


def round_off(locks, centre, lean, share=.75):
    """Light as from a full head of hair, not from single leaves."""
    for q in locks:
        o_ = norm(norm(q['p'] - centre) + lean * norm(q['n']))
        q['n'] = norm(share * o_ + (1 - share) * norm(q['n']))
    return locks


in_face = lambda P_: ((np.abs(P_[..., 0]) < .062 * HS) & (P_[..., 1] < EY + .044 * HS) & (P_[..., 2] > HC[2] + .03 * HS)).any()


def layer(radius, length, lift, width, lanes, depth, start=.003, share=None, **kw):
    """One layer of locks. length = (from, to) or a function of the roots."""
    i = np.nonzero(keep_for(cand) & (hh_ > start) & (r_.random(len(cand)) < (1 if share is None else share(cand))))[0]
    i = i[poisson(cand[i], radius * HS)]
    n = len(i)
    L = (length(cand[i]) if callable(length) else r_.uniform(*length, n) * HS)
    side = smoothstep(.055, .010, (cand[i][:, 1] - EY) / HS) if WHO in ('veit', 'jost') else 0
    c = grow_locks(SCALP, cand[i], comb, L * (1 - .35 * side), r_.uniform(*lift, n) * HS * (1 - .5 * side), width * HS * r_.uniform(.8, 1.2, n), layer=np.clip(depth + r_.normal(0, .06, n), 0, 1), rng_=r_, gap=.0012 * HS, **kw)
    for q in c:
        q['from'] = .15
    rc = [lane_rect(LANES[lanes[int(r_.integers(len(lanes)))]]['cell'], r_) for _ in c]
    ok = [clear_of_ear(q) and not in_face(q['p']) for q in c]
    return round_off([q for q, o in zip(c, ok) if o], HC, .35, .45), [q for q, o in zip(rc, ok) if o]


plus = lambda a_, b_: (a_[0] + b_[0], a_[1] + b_[1])


def edge_hairs(radius, lo, hi):
    """Thin short hairs along the hairline."""
    i_ = np.nonzero((hh_ > -.003) & (hh_ < .008) & keep_for(cand))[0]
    i_ = i_[poisson(cand[i_], radius * HS)]
    c = [q for q in grow_locks(SCALP, cand[i_], comb, r_.uniform(lo, hi, len(i_)) * HS, r_.uniform(.001, .0035, len(i_)) * HS, .012 * HS, layer=.8, segs=2, rng_=r_, roll=.2, stand=.25, noise=.30) if clear_of_ear(q)]
    for q in c:
        q['from'] = .35
    return c, [lane_rect(LANES['baby']['cell'], r_) for _ in c]


if WHO == 'henna':
    def to_ring(p):
        a = np.arctan2(p[:, 0], p[:, 2] - HC[2])
        up = RING_Y(a) - p[:, 1]
        return np.where(up > 0, np.clip(up * 1.12 + .004 * HS, .016 * HS, .13 * HS), .060 * HS) * r_.uniform(.92, 1.08, len(p))
    LAYERS = [plus(layer(.0185, to_ring, (.0012, .0026), .036, ('dense0', 'dense1'), .30, .008, segs=3, roll=.05, stand=.12, taper=.45), edge_hairs(.0110, .018, .036)),
              layer(.0205, to_ring, (.0030, .0055), .030, ('dense1', 'lock0', 'lock1'), .65, .006, segs=3, roll=.12, noise=.05, stand=.25, taper=.55, free=.9),
              layer(.0400, (.030, .060), (.0060, .0100), .020, ('thin0', 'thin1'), 1.0, .004, segs=3, roll=.4, noise=.25, stand=.45, taper=.4, free=.8)]
elif WHO == 'grete':
    LAYERS = [plus(layer(.0100, (.040, .060), (.0015, .0030), .026, ('dense0', 'dense1'), .35, .006, segs=3, roll=.05, stand=.12, taper=.45), edge_hairs(.0070, .018, .036)),
              layer(.0125, (.040, .066), (.0035, .0060), .020, ('lock0', 'lock1', 'dense1'), .75, .004, segs=3, roll=.14, noise=.08, stand=.30, taper=.55, free=.9),
              layer(.0190, (.030, .056), (.0050, .0100), .016, ('thin0', 'thin1'), 1.0, .001, segs=4, roll=.4, noise=.45, stand=.45, taper=.4, free=.75, sag=.4)]
elif WHO == 'veit':
    bald = lambda q: 1 - .88 * np.exp(-(np.linalg.norm((q - CROWN) / HS * [1, .5, .8], axis=-1) / .046) ** 2) - .35 * smoothstep(.055, .085, (q[:, 1] - EY) / HS) * smoothstep(-.02, .05, (q[:, 2] - HC[2]) / HS)
    # long thin strands: locks as wide as they are long lay on his head like scales
    LAYERS = [plus(layer(.0168, (.048, .066), (.0010, .0022), .023, ('dense0', 'dense1'), .22, .003, bald, segs=3, roll=.06, noise=.08, stand=.10, taper=.55), edge_hairs(.0105, .014, .030)),
              layer(.0172, (.050, .076), (.0022, .0050), .0140, ('lock0', 'thin0', 'lock1'), .62, .002, bald, segs=3, roll=.16, noise=.22, stand=.26, taper=.62, free=.85),
              layer(.0235, (.040, .072), (.0036, .0080), .0115, ('thin0', 'thin1'), .95, .000, segs=3, roll=.35, noise=.42, stand=.40, taper=.6, free=.7)]
else:
    LAYERS = [plus(layer(.0175, (.036, .050), (.0016, .0034), .040, ('dense0', 'dense1'), .25, .003, segs=3, roll=.10, noise=.10, stand=.14, taper=.35), edge_hairs(.0110, .014, .028)),
              layer(.0180, (.040, .058), (.0050, .0095), .030, ('lock0', 'lock1', 'dense1'), .65, .003, segs=3, roll=.28, noise=.30, stand=.45, taper=.4, free=.85),
              layer(.0330, (.034, .058), (.0080, .0135), .022, ('lock1', 'thin0', 'thin1'), .95, .000, segs=4, roll=.5, noise=.55, stand=.55, taper=.4, free=.75, sag=.2)]

# ---- beard: stubble is painted (paint_skin), Jost's moustache grows ----------------------------------------------------------------------
CHEEK = ([0, .010, .020, .034, .048, .060, .070, .080], [-.0480, -.0482, -.050, -.064, -.062, -.046, -.010, .030])


def beard_field(fx, fy, fz, n1=.5):
    """0..1: where the beard grows."""
    ax = np.abs(fx)
    b = smoothstep(.010, -.010, fy - np.interp(ax, *CHEEK) - (n1 - .5) * .020)
    b *= 1 - np.exp(-((fx / .0275) ** 4 + ((fy + .0735) / .0092) ** 4))              # lips
    b *= 1 - .55 * np.exp(-(((ax - .017) / .006) ** 2 + ((fy + .088) / .006) ** 2))
    ez_ = (EAR[2] - HC[2]) / HS
    return b * smoothstep(-.165, -.130, fy) * smoothstep(ez_ + .008, ez_ + .020, fz)


def beard_flow(p, n, t):
    x, y = p[0] / HS, (p[1] - EY) / HS
    lip = smoothstep(-.070, -.063, y) * (1 - smoothstep(.026, .036, abs(x)))
    d = V(-x * 2.0, -1.0, .30 * smoothstep(-.09, -.12, y))
    return lerp(d, V(math.copysign(1.0, x + .0005) * (.5 + 18 * abs(x)), -1.0, .1), lip)


BEARD = ([], [])
if WHO == 'jost':                                # a full moustache in rows that run outwards from the groove under the nose and hang over the lip
    for row, (y0_, n_, ly_) in enumerate(((-.0600, 9, .35), (-.0560, 9, .6), (-.0525, 9, .85))):
        for sg in (1, -1):
            for x_ in np.linspace(.0018, .0310, n_):
                x_ = x_ + r_.normal(0, .0008)
                q = SKINS.out(V(sg * x_, y0_ - 9.0 * max(x_ - .012, 0) ** 1.6 + r_.normal(0, .0006), .02) * HS + V(0, EY, HC[2]), V(0, 0, 1))
                t_ = r_.normal(0, .14)
                c = grow_locks(SKINS, [q], lambda p, n, t: V(math.copysign(1.0, p[0]) * (.40 + t_ + 20 * abs(p[0]) / HS), -1.0 - .7 * t, .1), [r_.uniform(.0150, .0200) * HS * (1 + 15 * x_)], [r_.uniform(.0025, .0055) * HS], [r_.uniform(.0110, .0140) * HS],
                               layer=ly_, segs=3, rng_=r_, roll=.12, stand=.45, taper=.35)
                c[0]['from'] = .12
                BEARD[0].extend(c)
                BEARD[1].append(lane_rect(LANES[('bd0', 'bd1')[int(r_.integers(2))]]['cell'], r_, .003))
    round_off(BEARD[0], HC + V(0, -.06, 0) * HS, .8, .6)
near_v = HV


def move_along(p, roots, counts):
    """Every tuft moves with the skin it grows from."""
    root_ = near_v[nearest(np.array(roots), body.v[near_v])[0][:, 0]]
    p.morphs = {k: np.repeat(q[root_], counts, 0) for k, q in DELTA.items()}
    return p


hair_layers = [hair_cards(f'cards{k}', 'hair', c, rc, w_head, cols=2, bow=.12, round_=.55) for k, (c, rc) in enumerate(LAYERS)]
beard_part = [move_along(hair_cards('beard', 'hair', *BEARD, w_head, cols=2, bow=.12, round_=.5), [q['p'][0] for q in BEARD[0]], [2 * len(q['p']) for q in BEARD[0]])] if BEARD[0] else []


BUSHY = {'henna': .95, 'veit': 1.55, 'grete': 1.05, 'jost': 1.45}[WHO]
brow_m, lash_m = body.fit('eyebrows_eyebrow008' if WOMAN else 'eyebrows_eyebrow010'), body.fit('eyelashes_eyelashes02')
keep = lash_m.uv[lash_m.fuv].mean(1)[:, 1] < .5            # upper lashes only
lash_m.f, lash_m.fuv = lash_m.f[keep], lash_m.fuv[keep]
_mo = {k: body.fit('eyelashes_eyelashes02', body.v + d).v - lash_m.v for k, d in DELTA.items()}
_lo, _hi = lash_m.uv[lash_m.fuv].reshape(-1, 2).min(0), lash_m.uv[lash_m.fuv].reshape(-1, 2).max(0)
_lp = lash_m.v.copy()                            # modest lashes: the tips drawn back towards the lid
_a = np.array([SKINS.near(q)[0] for q in _lp])
lash_m.v = _a + (_lp - _a) * .68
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
        n = 11
        for row in range(2):
            for k in range(n):
                u = (k + r_.uniform(-.3, .3) + .5) / n
                if u > .88:                              # the thin end is only painted, single tufts there look like dots
                    continue
                x = lerp(xs_[0], xs_[-1], u)
                hgt = np.interp(u, [0, .3, .7, 1], [.0021, .0026, .0018, .0007]) * HS * BUSHY
                y = np.interp(x, xs_, mid_y) + hgt * lerp(-1.5, .9, (row + .5) / 2) - .0008
                p0 = SKINS.out(V(sd * x, y, HC[2]), V(sd * x * 1.5, 0, 1))
                a = lerp(1.25, .14, smoothstep(0, .5, u)) + r_.normal(0, .12) - .30 * row / 2
                L_ = BUSHY * np.interp(u, [0, .25, .8, 1], [.0085, .0105, .0095, .006]) * r_.uniform(.85, 1.15) * HS
                pts, nn_ = [], []
                for t in np.linspace(0, 1, 4):
                    q, n0 = SKINS.near(p0 + V(sd * math.cos(a), math.sin(a), 0) * L_ * t)
                    pts.append(q + n0 * (.0002 + .0016 * BUSHY ** 2 * math.sin(t * 2.2)) * HS)
                    nn_.append(n0)
                pts, nn_ = np.array(pts), np.array(nn_)
                locks.append(dict(p=pts, s=norm(np.cross(nn_, norm(np.gradient(pts, axis=0)))) * .0075 * HS * np.interp(u, [0, .85, 1], [1, 1, .6]), n=nn_, **{'from': .4}, layer=.75, id=float(r_.random()), grey=0.0))
                rc.append(lane_rect(BROW, r_, pad=.002))
    return on_face(hair_cards('brows', 'hair', locks, rc, w_head, cols=2))


def crown_braid():
    """Three ropes, plaited, laid around the head; the woven lane runs along each."""
    n, nr, pitch = 60, 5, 2 * math.pi / 7
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    p, o = ring_at(a)
    p, o = (np.stack([soft_ring(q[:, j]) for j in range(3)], 1) for q in (p, o))
    o = norm(o)
    t = norm(np.roll(p, -1, 0) - np.roll(p, 1, 0))
    o = norm(o - t * (o * t).sum(1, keepdims=True))
    si = np.cross(t, o)
    BA, BB, BR = .0125 * HS, .0062 * HS, .0108 * HS
    lines, ps = [], []
    size = 1 - .06 * np.cos(a)
    for k in range(3):
        ph = a / pitch * 2 * math.pi + k * 2 * math.pi / 3
        lines.append(p + o * (.0120 * HS + BB * size * np.sin(2 * ph))[:, None] + si * (BA * size * np.sin(ph))[:, None])
    for k, c in enumerate(lines):
        tg = norm(np.roll(c, -1, 0) - np.roll(c, 1, 0))
        o2 = norm(o - tg * (o * tg).sum(1, keepdims=True))
        s2 = np.cross(tg, o2)
        an = np.linspace(0, 2 * math.pi, nr, endpoint=False)
        G = np.array([[c[i] + (s2[i] * math.cos(x) * 1.10 + o2[i] * math.sin(x) * .92) * BR * size[i] for x in an] for i in range(n)])
        G = np.concatenate([G, G[:1]], 0)
        x0, y0, w, h = WOVEN
        zig = np.abs(np.mod(np.linspace(0, 4, n + 1) + k * .37, 2) - 1)
        uu, vv = np.meshgrid(1 - np.abs(1 - 2 * np.linspace(0, 1, nr + 1)), zig)
        q = grid_part(f'rope{k}', 'hair', G, wrap=True, w=rig.one(G.shape[0] * nr, 'head'), uv=np.stack([x0 + .01 + (w - .02) * uu, y0 + .02 + (h - .04) * vv], -1))
        axis_ = c[nearest(q.pos, c)[0][:, 0]]
        if np.einsum('ij,ij->', q.nrm, q.pos - axis_) < 0:
            q.tris, q.nrm = q.tris[:, ::-1], -q.nrm
        i_ = nearest(q.pos, p)[0][:, 0]
        up_ = np.maximum(((q.pos - p[i_]) * o[i_]).sum(1) / (.0120 * HS + BB + BR), .85 * np.abs(((q.pos - p[i_]) * si[i_]).sum(1)) / (BA + BR))
        q.hair = np.stack([np.full(len(q.pos), .62), np.clip(.15 + .95 * smoothstep(.2, .95, up_), 0, 1), np.full(len(q.pos), .25 + .25 * k), np.zeros(len(q.pos))], 1)
        ps.append(q)
    for k, q in enumerate(ps):                   # what lies inside the other ropes or in the head is never seen
        m_ = q.pos[q.tris].mean(1)
        inside = np.zeros(len(m_), bool)
        for j, c in enumerate(lines):
            if j != k:
                fine_ = catmull(np.concatenate([c, c[:1]]), 400)
                inside |= nearest(m_, fine_)[1][:, 0] < .84 * BR
        i_ = nearest(m_, p)[0][:, 0]
        inside |= ((m_ - p[i_]) * o[i_]).sum(1) < .0005
        q.tris = q.tris[~inside]
    return Part.join('crownbraid', 'hair', ps)


# ---- headscarf of Grete: knotted at the nape --------------------------------------------------------------------------------------------------------
def build_headscarf():
    na, nr = 30, 9
    c0 = V(0, EY + .012 * HS, EAR[2] - .008 * HS)                               # middle of the skull
    top = c0 + V(0, .10, -.012) * HS
    G, ths = np.zeros((nr, na, 3)), np.linspace(0, 2 * math.pi, na, endpoint=False)
    for c, a in enumerate(ths):
        a2 = a if a <= math.pi else a - 2 * math.pi
        rim = SCALP.out(V(0, EY + rim_y(a2) * HS, c0[2]), V(math.sin(a2), 0, math.cos(a2)))
        d1 = norm(rim - (c0))
        d0 = norm(top - (c0))
        for r in range(nr):
            t = r / (nr - 1)
            d = norm(lerp(d0, d1, t))
            lift = .0085 + .0060 * smoothstep(.55, .85, t) * (1 - smoothstep(1.2, 2.4, abs(a2))) + .004 * smoothstep(2.2, 3.1, abs(a2)) * smoothstep(.3, .7, t)
            G[r, c] = SCALP.out(c0, d) + d * lift * HS
    G = smooth_grid(G, 2, .4, wrap=True)
    f = grid_faces(na, nr, True)
    if (vertex_normals(G.reshape(-1, 3), f) * (G.reshape(-1, 3) - c0)).sum() < 0:
        f = f[:, ::-1]
    hv, hf = subdivide(G.reshape(-1, 3), f, 3)
    hv = SKINS.push_out(hv, .0050 * HS, 2)
    n_ = vertex_normals(hv, hf)
    knot = SCALP.out(V(0, EY - .062 * HS, c0[2]), V(0, 0, -1)) + V(0, 0, -.010 * HS)
    az, r_k = np.arctan2(hv[:, 0], hv[:, 2] - c0[2]), np.linalg.norm(hv - knot, axis=1) / HS
    ang = np.arctan2(hv[:, 0] - knot[0], hv[:, 1] - knot[1])                      # tension folds that fan out from the knot
    d_ = .0022 * np.sin(ang * 13 + 2.2 * np.sin(ang * 3)) * smoothstep(.02, .06, r_k) * (1 - smoothstep(.10, .20, r_k)) + .0014 * np.sin(ang * 23 + 1) * (1 - smoothstep(.05, .12, r_k)) + (fbm(hv * 45, 3, 5) - .5) * .0022
    hv = hv + n_ * (d_ * HS)[:, None]
    return hv, hf, hv[:na * nr], f, G, knot, ths


if WHO == 'grete':
    ks_hi, ks_hf, ks_v, ks_f, KS, knot_, _ = build_headscarf()
    G = np.array([[knot_ + V(math.cos(x) * r0 * 1.25, y_, math.sin(x) * r0 * .8 - .004) * HS + V(0, 0, 0) for x in np.linspace(0, 2 * math.pi, 7, endpoint=False)] for y_, r0 in ((.016, .003), (.010, .0125), (-.002, .0150), (-.012, .0110), (-.017, .003))])
    G = knot_ + (G - knot_)
    add('hsknot', 'cloth_dorf', G, 'head', wrap=True, kind='kopftuch')
    for i, sd in enumerate((1, -1)):             # two short ends that hang on the neck
        rows = []
        for t in np.linspace(0, 1, 5):
            c = knot_ + V(sd * (.006 + .026 * t), -.010 - .075 * t, -.006 - .006 * math.sin(t * 3)) * HS
            rows.append([c + V((k / 2 - .5) * (.018 + .030 * t) * HS, (abs(k / 2 - .5) - .25) * -.02 * t * HS, (.004 * (k == 1)) * HS) for k in range(3)])
        G = np.array(rows)
        add(f'hsend{i}', 'cloth_dorf', G, rig.mix(15, head=np.interp(np.arange(15) // 3, [0, 4], [1, .45]), neck=np.interp(np.arange(15) // 3, [0, 4], [0, .55])), kind='kopftuch', out=V(0, .1, -1))
braids = [crown_braid()] if WHO == 'henna' else []
_first = Part.join('fix', 'hair', [lashes, brow_cards(), *braids, *beard_part, hair_layers[0], hair_layers[1]])
hair_parts = [_first, hair_layers[2]]            # weak devices leave out the last layer
HAIR_STEPS = np.cumsum([len(p_.tris) for p_ in hair_parts]).tolist()
HAIR_ALL = Part.join('all', 'hair', hair_layers + braids + beard_part)
log('hair', [len(p_.tris) for p_ in hair_layers + braids + beard_part], 'steps', HAIR_STEPS)
if WHO == 'jost':                                # straws that he has carried home from the barn
    for i, (x_, y_, z_, dx, dy, dz, L_) in enumerate(((.040, .098, .035, .8, .25, -.5, .060), (-.028, .118, .010, -.5, .3, .8, .050), (-.058, .070, -.040, -.3, -.6, -.7, .055))):
        c = SCALP.out(HC, norm(V(x_, y_ - .035, z_))) + norm(V(x_, y_ - .035, z_)) * .012 * HS
        d = norm(V(dx, dy, dz))
        q = np.array([c - d * L_ * .5 * HS, c + V(0, .003, 0), c + d * L_ * .5 * HS])
        add(f'straw{i}', 'leather_metal', cord(q, np.repeat(norm(c - HC)[None], 3, 0), .0013, 3), 'head', kind='straw')


# ---- sockets -------------------------------------------------------------------------------------------------------------------------------------------
src_ = {b['name']: np.array(b['pos'], float) for b in rig.src['bones']}
sock_ = {q['name']: q for q in rig.src['sockets']}
for s, sd in SIDES:
    palm = body.palm_normal(s.lower())
    k3 = (body.bone(f'finger3-1.{s}')[0] + body.bone(f'finger4-1.{s}')[0]) / 2
    rig.socket('hand' + s, 'hand' + s, rig.to_rest('hand' + s, k3 + palm * .022), rig.rig_socket_rot('hand' + s))
    rig.socket('hip' + s, 'hips', rig.to_rest('hips', on_belt(sd * math.pi / 2, -.03, .02)))
    rig.socket('arm' + s, 'foreArm' + s, P['foreArm' + s] + np.array(sock_['arm' + s]['pos']) - src_['foreArm' + s], sock_['arm' + s].get('rot', [0, 0, 0]))
rig.socket('chest', 'chest', rig.to_rest('chest', ST.out(J['chest'] + V(0, .02, 0), V(0, 0, 1)) + V(0, 0, .03)))
rig.socket('back', 'chest', rig.to_rest('chest', ST.out(J['chest'] + V(0, .05, 0), V(0, 0, -1)) - V(0, 0, .035)), rig.rig_socket_rot('back'))
if 'lanternPivot' in rig.names and 'lantern' in sock_:
    rig.socket('lantern', 'lanternPivot', P['lanternPivot'] + np.array(sock_['lantern']['pos']) - src_['lanternPivot'])
top_y = body.v[B.verts_of('body'), 1].max()
rig.socket('head', 'head', V(0, top_y + P['head'][1] - J['head'][1] + .012, HC[2]))
log('head top', round(top_y + P['head'][1] - J['head'][1], 3), 'eye', EYE.round(3), 'head size', round(HS, 3), 'crown radius', np.round([np.linalg.norm(SCALP.out(V(0, EY + .07 * HS, HC[2]), V(math.sin(a), 0, math.cos(a))) - V(0, EY + .07 * HS, HC[2])) for a in (0, math.pi / 2, math.pi)], 3))

if MODE == 'geo':
    KC = dict(belt=(.3, .18, .1), strap=(.25, .15, .1), sole=(.1, .08, .06), iron=(.4, .4, .42), brass=(.8, .6, .25), horn=(.5, .4, .25), cord=(.5, .42, .3), straw=(.8, .65, .3), apron={'veit': (.3, .19, .11), 'grete': (.75, .7, .6)}.get(WHO, (.5, .5, .5)), kopftuch=(.5, .13, .09), scarf=(.6, .42, .15), scarf_end=(.6, .42, .15),
              roll=(.8, .76, .66), cuff=(.8, .76, .66), collar=(.8, .76, .66), band=(.7, .65, .55))
    top_ = {'henna': (.25, .32, .40), 'veit': (.55, .40, .2), 'grete': (.8, .76, .66), 'jost': (.35, .45, .47)}[WHO]
    for what in [x for x in ('all', 'close', 'pose') if x in sys.argv] or ('all', 'close'):
        pose = {'foreArmR': euler_yxz(-1.2), 'foreArmL': euler_yxz(-.5), 'upperArmL': euler_yxz(-.15, 0, .10), 'upperArmR': euler_yxz(-.5, 0, -.12), 'thighL': euler_yxz(-.3), 'shinL': euler_yxz(.3)} if what == 'pose' else None
        gs = lambda v, w: rig.skin(v, pad_w(w), pose)
        its = [dict(v=gs(up_v, up_w), f=up_f, color=top_), dict(v=gs(tr_v, tr_w), f=tr_f, color=(.3, .24, .2)), dict(v=gs(body.v, w_body), f=body.f[np.concatenate([head_f, NECK_F, hand_f['L'], hand_f['R']])], color=(.72, .55, .46), rough=.55),
               dict(v=gs(bo_v, bo_w), f=bo_f, color=(.25, .16, .1)), dict(v=gs(bo_v * [-1, 1, 1], pad_w(bo_w)[:, SWAP()]), f=bo_f[:, ::-1], color=(.25, .16, .1))]
        if SKIRT:
            its.append(dict(v=gs(sk_v, skirt_weights(sk_meta[:, 0], sk_meta[:, 1])), f=sk_f, color={'henna': (.25, .32, .40), 'veit': (.55, .40, .2), 'grete': (.45, .28, .33)}[WHO]))
        if VEST:
            its.append(dict(v=gs(ve_v, ve_w), f=VE_F, color={'grete': (.45, .28, .33), 'jost': (.35, .22, .13)}[WHO]))
        if CAPE:
            its.append(dict(v=gs(ck_v, ck_w), f=ck_f, color={'henna': (.5, .22, .16), 'veit': (.25, .42, .40)}[WHO]))
        if WHO == 'grete':
            its.append(dict(v=gs(ks_v, rig.one(len(ks_v), 'head')), f=ks_f, color=(.5, .13, .09)))
        its += [dict(v=gs(p.pos, p.w), f=p.tris, color=KC.get(p.kind, (.5, .5, .5)), rough=.5) for p in parts.values()]
        its += [dict(v=gs(p.pos, p.w), f=p.tris, color=HAIR, rough=.6) for p in hair_layers[:2] + braids + beard_part]
        dy_ = P['head'][1] - J['head'][1]
        e = EY + dy_
        vws = [([0, 1.0, 5.0], [0, .86, 0], 21), ([3.2, 1.1, 3.8], [0, .86, 0], 21), ([-2.2, 1.3, -4.4], [0, .86, 0], 21)] if what != 'close' else [([.0, e, 1.6], [0, e - .05, 0], 17), ([1.0, e, 1.2], [0, e - .05, 0], 17), ([-.8, e + .2, -1.3], [0, e - .05, 0], 17)]
        sheet(its, vws, f'geo_{what}.jpg', (520, 860) if what != 'close' else (620, 620), 8)
    print('upper', len(up_f) * 2, 'skirt', len(sk_f) * 2 if SKIRT else 0, 'trousers', len(tr_f) * 2, 'boot', len(bo_f) * 2, 'cape', len(ck_f) * 2 if CAPE else 0, 'vest', len(VE_F) * 2 if VEST else 0, {p.name: len(p.tris) for p in parts.values()})
    sys.exit()


# ==== textures ==================================================================================================================================
def paint_hair():
    """Real strands (charlib.hair_lanes), almost white: the material tints them; the lashes come from the lash picture, the woven lane is closed: hair behind hair."""
    m = cached('dorf_hair', [json.dumps(LANES, sort_keys=True), 'a'], lambda: hair_lanes(LANES, 2048, 28))
    c_, s_ = hair_paint(m, [(.62, (.60, .58, .56), (.93, .92, .90)), (.24, (.44, .42, .40), (.78, .76, .73)), (.14, (.80, .79, .77), (1.0, 1.0, .99))], HA, root=.74, deep=.66)
    x0, y0, w, h = [int(round(q * HA)) for q in WOVEN]
    cell = np.s_[y0:min(y0 + h, HA), x0:min(x0 + w, HA)]
    a_ = np.clip(c_[cell][..., 3:], 0, 1)
    c_[cell] = np.concatenate([lerp(np.array([.30, .28, .26]), c_[cell][..., :3], smoothstep(.1, .8, a_)), np.ones_like(a_)], -1)
    s_[cell] = lerp(np.array([.5, .30, .5]), s_[cell], smoothstep(.1, .8, a_))
    x0, y0, w, h = [int(round(q * HA)) for q in LASH]
    uu, vv = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    a_ = blur(load_img(PACKS + '/textures/eyelashes_eyelashes02.png', None, 'RGBA')[..., 3], .8)
    a_ = sample(a_[..., None], lerp(_lo[0], _hi[0], uu), lerp(_lo[1], _hi[1], vv))[..., 0]
    c_[y0:y0 + h, x0:x0 + w] = np.concatenate([np.broadcast_to(np.array([.34, .30, .27]), (h, w, 3)), np.clip(a_ * 1.35, 0, 1)[..., None]], -1)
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


SKINS_ = {
    'henna': dict(mix=(.42, .50, .08), tone=(.610, .435, .340), hand=.94, nose=.45, cheek=.50, freckles=0.0, tired=.50, folds=.95, brow=.42, lines=.32, lips=(.560, .330, .295), lip=.55, scalp=(.48, .86), stubble=None, browc=.62, fine=1.9, age=.55, grime=.4, deep=.00095,
                  eye=((.52, .57, .58), (.27, .35, .40)), eyered=.40),
    'veit': dict(mix=(.30, .66, .04), tone=(.580, .395, .300), hand=.92, nose=.72, cheek=.52, freckles=0.0, tired=.80, folds=1.15, brow=.55, lines=.38, lips=(.560, .350, .310), lip=.45, scalp=(.55, .88), stubble=(.86, .84, .80), shade=(.93, .92, .92), browc=.80, fine=2.4, age=.75, grime=1.0, deep=.00115,
                 eye=((.62, .43, .20), (.36, .215, .10)), eyered=.62),
    'grete': dict(mix=(.64, .24, .12), tone=(.625, .405, .300), hand=.93, nose=.75, cheek=.95, freckles=.62, tired=.40, folds=.80, brow=.34, lines=.27, lips=(.610, .315, .270), lip=.66, scalp=(.55, 1.0), stubble=None, browc=.72, fine=1.4, age=0.0, grime=.9, deep=.00075,
                  eye=((.47, .43, .22), (.25, .27, .15)), eyered=.35),
    'jost': dict(mix=(.66, .28, .06), tone=(.590, .390, .292), hand=.93, nose=.85, cheek=.66, freckles=.25, tired=.55, folds=.90, brow=.46, lines=.30, lips=(.560, .325, .275), lip=.50, scalp=(.55, 1.05), stubble=(.17, .125, .095), shade=(.80, .80, .80), browc=.70, fine=1.8, age=.20, grime=1.0, deep=.00090,
                 eye=((.47, .55, .60), (.22, .30, .37)), eyered=.45)}
K = SKINS_[WHO]


def paint_skin(size, ao=None):
    """Head, neck, hand, mouth and eye in one atlas: photographs of three ages mixed; own pores, folds, blood, spots of age, stubble, scars and dirt per person."""
    from PIL import ImageDraw
    A, M, Zn = np.zeros((size, size, 8), np.float32), np.zeros((size, size), bool), np.zeros((size, size), np.int8)
    names = [z[0] for z in skin_src]
    for k, (name, uv_, tr_, at_) in enumerate(skin_src):
        a_, m = rasterize(uv_, tr_, size, at_)
        A[m], M[m], Zn[m] = a_[m], True, k + 1
    zone = lambda n_: Zn == (names.index(n_) + 1 if n_ in names else -1)
    p, n, mu, mv = A[..., :3], A[..., 3:6], A[..., 6], A[..., 7]
    get = lambda f: sample(load_img(SKIN + f), mu, mv)
    sx_ = 'female' if WOMAN else 'male'
    mid, old, yng = get(f'middleage_caucasian_{sx_}_bare.jpg'), get(f'old_caucasian_{sx_}_bare.jpg'), get('young_caucasian_female_bare.jpg' if WOMAN else 'young_caucasian_male2_bare.jpg')
    head, hand, neck_ = zone('head'), zone('hand') | zone('arm'), zone('neck')
    fs = size / 2048
    col = mid * K['mix'][0] + old * K['mix'][1] + yng * K['mix'][2]
    for z in (head, hand, neck_):                # every zone gets the same mean tone
        col[z] *= np.array(K['tone']) / col[z].mean(0) * (1.0 if z is head else .97 if z is neck_ else K['hand'])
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
    # blood
    ears = smoothstep(.070, .082, ax) * np.exp(-(fy / .05) ** 2) * head
    warm = np.clip(K['nose'] * g(0, -.046, nose_z, .026) + K['cheek'] * (g(.048, -.038, .062, .030) + g(-.048, -.038, .062, .030)) + .40 * ears + .25 * g(0, -.10, .08, .025), 0, 1)
    warm = np.where(hand, (.30 * smoothstep(.45, .7, n1) + .22) * smoothstep(2.0, 2.3, tW), warm)
    col = lerp(col, col * np.array([1.06, .78, .73]), warm[..., None])
    # freckles: three sizes, thickest over nose and cheeks
    where = K['freckles'] * np.clip(1.1 * g(0, -.030, .085, .055) + .8 * (g(.045, -.035, .06, .035) + g(-.045, -.035, .06, .035)) + .30 * g(0, .040, .08, .05) + .42 * hand + .30 * neck_, 0, 1)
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
    col = lerp(col, col * np.array([.86, .73, .72]), (tired * K['tired'])[..., None])
    lid = head * (fz > .035) * (1 - smoothstep(.013, .020, np.abs(ax - ex))) * smoothstep(-.001, .003, fy) * (1 - smoothstep(.010, .016, fy))      # folded away while the eye is open, in full light when it closes
    col = lerp(col, np.array(K['tone']) * (.88 + .3 * (n2[..., None] - .5)), (lid * .50)[..., None])
    # laughter: crow's feet, folds beside the mouth, lines on the brow
    cr = np.zeros((size, size), np.float32)
    ox, oy = ax - ex - .0165, fy + .0015
    rad_, an_ = np.hypot(ox, oy), np.arctan2(oy, ox)
    for a0_, l_ in ((.62, .015), (.28, .021), (-.06, .023), (-.40, .020), (-.75, .013)):
        w_ = .00070 + .001 * rad_
        cr = np.maximum(cr, np.exp(-((an_ - a0_ - .25 * np.sin(rad_ * 120 + a0_ * 9)) * rad_ / w_) ** 2) * smoothstep(.002, .007, rad_) * (1 - smoothstep(l_ * .6, l_, rad_)) * (ox > -.003))
    for sg_, k_ in ((1, 1.0 * K['folds']), (-1, .85 * K['folds'])):
        x_ = fx * sg_
        t_ = np.clip((-.040 - fy) / .040, 0, 1)
        cx_ = .0195 + .0175 * t_ ** .8 + .002 * np.sin(t_ * 5)
        cr = np.maximum(cr, k_ * np.exp(-((x_ - cx_) / (.0013 + .0008 * t_)) ** 2) * smoothstep(-.084, -.072, fy) * (1 - smoothstep(-.046, -.038, fy)))
    for y0_, a_, w0_ in ((.024, .55, .024), (.032, .9, .031), (.041, 1.0, .036), (.051, .8, .032)):
        yl = y0_ + .003 * np.cos(fx * 46 + y0_ * 30) + .0009 * np.sin(fx * 120 + y0_ * 900) + (n1 - .5) * .006
        cr = np.maximum(cr, a_ * K['brow'] * np.exp(-((fy - yl) / .0012) ** 2) * (1 - smoothstep(w0_ * .7, w0_, ax)) * (.6 + .8 * n1))
    cr *= head * (fz > .02)
    col *= (1 - K['lines'] * cr[..., None] * np.array([.8, 1.1, 1.15]))
    lips = head * smoothstep(.02, .07, (mid[..., 0] - mid[..., 1]) - (.215 if WOMAN else .235)) * np.exp(-((fx / .036) ** 4 + ((fy + .073) / .019) ** 4))
    col = lerp(col, np.array(K['lips']) * (.9 + .35 * (n2[..., None] - .5)), (lips * K['lip'])[..., None])
    # scalp: painted hair that runs along the combing, bare along the parting
    hh2 = np.where(head, hair_height(p), -1)
    earm = (ax > .060) * (1 - smoothstep(.8, 1.1, np.hypot((p[..., 1] - EAR[1] + .003) / (.038 * HS), (p[..., 2] - EAR[2] - .004) / (.024 * HS))))
    sc_ = (1 - earm) * np.clip(smoothstep(-.004, .020, hh2 + (n3 - .5) * .022 + (n2 - .5) * .016), 0, 1) * head
    sc_ *= 1 - .75 * (1 - smoothstep(-.012, .034, fy + (n3 - .5) * .02)) * (p[..., 2] > EAR[2])      # the sideburn fades out before the ear
    st_ = fbm(np.stack([np.arctan2(fx, fz + .02) * 34, fy * 26, fz * 40], -1).reshape(-1, 3), 3, 17).reshape(size, size)
    if WHO == 'veit':                            # thin on top: skin shines through
        sc_ = sc_ * np.clip(1 - .75 * np.exp(-(np.linalg.norm((p - CROWN) / HS * [1, .5, .8], axis=-1) / .050) ** 2) - .30 * smoothstep(.055, .085, fy) * smoothstep(-.02, .05, fz), 0, 1)
    hd_ = np.array(HAIR)
    strand = lerp(hd_ * K['scalp'][0], hd_ * K['scalp'][1], np.clip((st_ - .30) * 2.2, 0, 1)[..., None])
    part_ = np.exp(-((fx - .003 + (n2 - .5) * .003) / .0019) ** 2) * (fy > .04) * (WHO == 'grete')
    col = lerp(col, strand, (np.clip(sc_ * 1.3 - (1 - st_) * .9 * (1 - sc_), 0, 1) * (.92 - .60 * part_))[..., None])
    # stubble
    rr = np.random.default_rng(3)
    stub_h = np.zeros((size, size), np.float32)
    if K['stubble']:
        bf_ = beard_field(fx, fy, fz, n1) * head
        ti_ = np.unravel_index(np.argmax(np.where(head & (ax < .012), fz, -1)), fz.shape)       # no beard on the nose and none on the lobes of the ears
        bf_ = bf_ * smoothstep(.75, 1.05, np.sqrt((fx / .026) ** 2 + ((fy - fy[ti_] - .006) / .021) ** 2 + ((fz - fz[ti_]) / .036) ** 2))
        bf_ = bf_ * (1 - (ax > .062) * (1 - smoothstep(1.0, 1.25, np.hypot((p[..., 1] - EAR[1] + .003) / (.044 * HS), (p[..., 2] - EAR[2] - .004) / (.026 * HS)))))
        im = Image.new('L', (size, size), 0)
        d = ImageDraw.Draw(im)
        ys, xs = np.nonzero(bf_ > .06)
        for i in rr.choice(len(ys), int(60000 * fs ** 2)):
            if rr.random() > bf_[ys[i], xs[i]]:
                continue
            a_, L_ = math.pi / 2 + rr.normal(0, .5), rr.uniform(3, 7) * fs
            d.line([xs[i], ys[i], xs[i] + math.cos(a_) * L_, ys[i] + math.sin(a_) * L_], fill=int(rr.uniform(90, 255)), width=1)
        stub_h = blur(np.asarray(im, np.float32) / 255, .35) * M
        col = lerp(col, col * np.array(K['shade']), (bf_ * .85)[..., None])
        col = lerp(col, np.array(K['stubble']), np.clip(stub_h * .85, 0, 1)[..., None])
    # brows: painted hairs under the cards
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
        off_ = (p[..., 1] - np.interp(px, xs_, mid_y)) / HS / np.interp(tt, [0, .3, .7, 1], np.array([.0021, .0026, .0020, .0009]) * BUSHY)
        dens = np.where(near, np.exp(-(off_ ** 2) * 1.6), 0) * np.interp(tt, [0, .12, .8, 1], [.35, 1, .9, .3])
        dn_ = np.maximum(dn_, dens)
        ys, xs = np.nonzero(dens > .1)
        for i in rr.choice(len(ys), int(3600 * fs ** 2)):
            if rr.random() > dens[ys[i], xs[i]]:
                continue
            u_, o_v = tt[ys[i], xs[i]], off_[ys[i], xs[i]]
            a_ = lerp(-1.25, -.15, min(u_ * 1.6, 1)) + .35 * o_v + rr.normal(0, .16)
            L_ = rr.uniform(8, 15) * fs
            d.line([xs[i], ys[i], xs[i] + sd * XS * math.cos(a_) * L_, ys[i] + math.sin(a_) * L_], fill=int(rr.uniform(90, 230)), width=1)
    bp = blur(np.asarray(im, np.float32) / 255, .45)
    col = lerp(col, np.array(HAIR) * K['browc'], np.clip(np.maximum(bp * 1.05, blur(dn_, 1.2) * .50), 0, .85)[..., None])
    # fine lines of the photographs, pores
    col *= (1 - np.clip(lines * K['fine'] + lines2 * K['fine'], -.08, .30) * np.where(sc_ > .5, 0, 1))[..., None]
    pores = np.random.default_rng(8).random((size, size)).astype(np.float32)
    pores = np.clip(blur((pores > .972).astype(np.float32), 1.05 * fs) * 9, 0, 1)
    cheek = np.clip(g(.035, -.035, .075, .035) + g(-.035, -.035, .075, .035) + 1.2 * g(0, -.04, nose_z, .03) + .5 * g(0, .04, .085, .05), .25, 1)
    col *= (1 - pores * .08 * cheek)[..., None]
    # spots of age
    on_ = (head | hand) & (sc_ < .6)
    if K['age']:
        qa_ = (p / HS)[on_].astype(np.float64)
        sp_ = spots_of(qa_, 62, .0010, .0042, 51, .34) * np.where(hand[on_], 1.0, np.clip(smoothstep(-.01, .04, np.abs(fy[on_] - .01)) * .7 + (ax[on_] > .045) * .5, 0, 1))
        ag_ = np.zeros((size, size), np.float32)
        ag_[on_] = sp_
        col = lerp(col, col * np.array([.72, .56, .46]), (blur(ag_, .8 * fs) * K['age'])[..., None])
    burns, rimb = np.zeros((size, size), np.float32), np.zeros((size, size), np.float32)
    if WHO == 'veit':                            # fifty years of wicks: burnt finger tips, scars on the fingers
        tips = np.array([(np.append(body.bone(f'finger{k}-3.L')[1], 1) @ body.finger_mats[f'finger{k}-3.L'].T)[:3] for k in range(1, 6)])
        dt = np.min([np.linalg.norm(p - q_, axis=-1) for q_ in tips], 0) + (n1 - .5) * .016 + (n2 - .5) * .006
        burnt = hand * (1 - smoothstep(.012, .034, dt))
        col = lerp(col, col * np.array([.62, .40, .33]), (burnt * .80)[..., None])
        black = hand * (1 - smoothstep(.004, .019, dt + (n3 - .5) * .008))
        col = lerp(col, np.array([.085, .060, .050]), (black * .72)[..., None])
        hb_ = fbm(q * 62 + 9, 2, 44).reshape(size, size)
        burns = hand * smoothstep(.66, .72, hb_) * smoothstep(.09, .03, dt)
        rimb = hand * np.exp(-((hb_ - .65) / .014) ** 2) * smoothstep(.09, .03, dt)
        col = lerp(col, np.array([.800, .600, .520]), (burns * .45)[..., None])
        col = lerp(col, col * np.array([.80, .56, .50]), (rimb * .4)[..., None])
    if WHO in ('henna', 'veit'):                 # veins and sinews on the backs of old hands
        vn = np.abs(fbm(np.stack([p[..., 0] * 60, p[..., 1] * 28, p[..., 2] * 60], -1).reshape(-1, 3), 2, 61).reshape(size, size) - .5)
        col = lerp(col, col * np.array([.86, .90, .98]), (hand * np.exp(-(vn / .02) ** 2) * .45 * (tW < 2.5))[..., None])
    # earth, flour, soot
    dirt = smoothstep(.56, .82, fbm(q * 17 + 5, 4, 21).reshape(size, size))
    dirt = np.where(head, dirt * .20 * (1 - lips), np.where(hand, dirt * .7 + .12 + K['grime'] * np.clip(lines, 0, .06) * 14 + K['grime'] * .3 * smoothstep(2.35, 2.75, tW), dirt * .3))
    col = lerp(col, col * np.array([.50, .43, .37]), np.clip(dirt * .62, 0, .85)[..., None])
    if WHO == 'grete':                           # flour on the hands and a thumbed streak on one cheek
        fl = hand * smoothstep(.50, .74, fbm(q * 34 + 2, 4, 71).reshape(size, size)) * .55
        sx, sy = (fx + .050) * .85 + (fy + .030) * .53, -(fx + .050) * .53 + (fy + .030) * .85
        fl = np.maximum(fl, head * (fz > .02) * np.exp(-(sy / .0052) ** 2 - (sx / .014) ** 2) * smoothstep(.30, .62, n2) * .55)
        col = lerp(col, np.array([.86, .82, .75]), fl[..., None])
    ash = head * smoothstep(.52, .80, fbm(q * 13 + 8, 4, 81).reshape(size, size)) * smoothstep(.2, .9, n[..., 1]) * .25      # a breath of ash on brow and cheekbones
    col = lerp(col, np.array([.52, .50, .48]), ash[..., None])
    h = -np.clip(lines, 0, .08) * .0038 - np.clip(lines2, 0, .08) * .0030 - pores * .00010 * cheek + (n3 - .5) * .00010 + (n2 - .5) * .00010
    h += bp * .00020 + stub_h * .00016 - cr * K['deep'] + burns * .00022 - rimb * .00012
    h = np.where(head | hand | neck_, h, 0)
    dpx = np.linalg.norm(np.roll(p, -1, 1) - np.roll(p, 1, 1), axis=-1) / 2
    dpy = np.linalg.norm(np.roll(p, -1, 0) - np.roll(p, 1, 0), axis=-1) / 2
    ok = M & np.roll(M, 1, 0) & np.roll(M, -1, 0) & np.roll(M, 1, 1) & np.roll(M, -1, 1)
    dpx, dpy = np.where(ok, dpx, 1e-3), np.where(ok, dpy, 1e-3)
    tx = np.clip(blur(push_pull(np.sqrt(dpx * dpy)[..., None], ok)[..., 0], 4), 5e-5, 1e-2)
    nor = height_to_normal(push_pull(h[..., None], M)[..., 0], tx, 1.15)
    tz = np.clip(.8 * g(0, -.04, nose_z, .026) + .6 * g(0, .045, .088, .045) + .4 * g(0, -.105, .09, .02) + .35 * (g(.044, -.034, .066, .02) + g(-.044, -.034, .066, .02)) + .5 * tired, 0, 1)
    if ao is not None:
        ao = np.maximum(ao, .85 * lid)
        ao = np.maximum(ao, .40 * sc_)             # the scalp shows between the locks: not a black hole
    rough = .57 - .15 * tz + (n2 - .5) * .12 + pores * .10 + dirt * .16 - lips * .16 + sc_ * .38 - burns * .08
    occ = np.ones((size, size), np.float32) if ao is None else ao.copy()
    x0, y0, w, _ = CELLS['eye']
    es, x_, y_ = int(round(w * size)), int(round(x0 * size)), int(round(y0 * size))
    ec, er = paint_eye(es, K['eye'], iris_r=.45, seed=5, tired=K['eyered'])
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

def finish(path, mesh, mats, extras=None):
    """Close the seams of the skin and write the file: first beside its place, so that a file on disk always loads."""
    for p in mesh:
        p.w = pad_w(p.w)
        if p.material == 'skin':                 # vertices split by a UV seam must move together, or a slit opens in motion
            _, inv = np.unique(np.round(p.pos, 5), axis=0, return_inverse=True)
            inv = inv.ravel()
            acc_ = np.zeros((inv.max() + 1, p.w.shape[1]))
            np.add.at(acc_, inv, p.w)
            p.w = (acc_ / acc_.sum(1, keepdims=True))[inv]
    info = write_glb(path + '.part', rig, mesh, mats, extras=extras)
    os.replace(path + '.part', path)
    return info


def uv_metres(p):
    """Metres per unit of the UV layout, for the tiling detail of realMaterials.js."""
    a, b, c = (p.pos[p.tris[:, i]] for i in range(3))
    u, v, w = (p.uv[p.tris[:, i]] for i in range(3))
    s3, s2 = np.linalg.norm(np.cross(b - a, c - a), axis=1).sum(), np.abs((v - u)[:, 0] * (w - u)[:, 1] - (v - u)[:, 1] * (w - u)[:, 0]).sum()
    return round(float(math.sqrt(s3 / s2)), 4)


SKIN_EXTRA = {'metres': uv_metres(skin_parts[0]), 'eyes': [[round(float(x), 5) for x in CELLS['eye']]] * 2, 'eyeAt': [[round(float(q), 5) for q in (*(EYES[s][0] + P['head'] - J['head']), EYES[s][1])] for s in 'LR']}


def hair_mat():
    """Henna's file carries the pictures; the others name her file and only bring their tint."""
    m = dict(factor=[*[float(x) for x in srgb_lin(np.array(HAIR))], 1], roughness=.6, metallic=0, alphaMode='MASK', alphaCutoff=.40, doubleSided=True, extras={'hair': 2, 'layers': HAIR_STEPS, 'brow': list(BROW)})
    if WHO == 'henna' or MODE == 'face' or 'own' in sys.argv:
        c_, s_ = paint_hair()
        return dict(m, color=c_, normal=s_, quality=80, normalQuality=80)
    m['extras']['maps'] = DONOR
    return m


if MODE == 'face':
    c_, n_, o_ = paint_skin(2048 if 'fine' in sys.argv else 1024)
    save_img(c_, TMP + 'tex_skin.jpg')
    MT = {'skin': dict(color=c_, normal=n_, orm=o_, metallic=0, extras=SKIN_EXTRA), 'hair': hair_mat(), 'cloth_x': dict(factor=[.25, .05, .04, 1], roughness=.9)}
    more = [Part.from_faces('scarf', 'cloth_x', ks_v, ks_f, ks_f, np.zeros((len(ks_v), 2)), rig.one(len(ks_v), 'head'))] if WHO == 'grete' else []
    finish(TMP + 'head.glb', [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts)] + more, MT)
    sys.exit()


# ==== atlases ====================================================================================================================================
def piece_part(name, v, f, lab, down, w, ratio=1.0, kind=None):
    fuv, uv, piece = unwrap_pieces(v, f, lab, down)
    p = Part.from_faces(name, 'cloth_dorf', v, f, fuv, uv, w)
    p.piece = np.zeros(len(p.pos), int)
    p.piece[p.tris.ravel()] = np.repeat(np.concatenate([piece, piece]), 3)
    if ratio < 1:
        p = decimate_part(p, ratio)
    p.kind = kind or name
    return p


# The leather and metal of all four is one picture, made like a sheet of trims: pieces of boots on top, below them strips that run around endlessly
# (belts, straps, soles, cord) and small squares of brass, iron, horn and straw. (y, height) or (x, y, size) in shares of the picture, metres of its width.
STRIP = {'belt': (.455, .075, .80, .050), 'strap': (.535, .040, .80, .028), 'sole': (.580, .035, .80, .030), 'cord': (.620, .025, .20, .016)}
CELL = {'brass': (.005, .660, .19, .10), 'iron': (.205, .660, .19, .10), 'horn': (.405, .660, .19, .06), 'straw': (.605, .660, .19, .07)}
BOOT_H = .445


def boot_part():
    f_ = os.path.join(WORK, 'dorf_boot.npz')
    if WHO == 'henna':
        lab = (vertex_normals(bo_v, bo_f)[bo_f].mean(1)[:, 0] > 0).astype(int)
        fuv, uv, piece = unwrap_pieces(bo_v, bo_f, lab, {0: (0, -1, 0), 1: (0, -1, 0)})
        x0, boxes = 0.0, []
        for k in np.unique(piece):               # side by side in the upper strip of the picture
            i = np.unique(fuv[piece == k])
            uv[i] = uv[i] - uv[i].min(0) + [x0, 0]
            boxes.append(uv[i].max(0))
            x0 = uv[i].max(0)[0] + .012
        s_ = min(.990 / (x0 - .012), (BOOT_H - .010) / max(b[1] for b in boxes))
        uv = uv * s_ + .005
        np.savez(f_, sel=bo_sel, fuv=fuv, uv=uv, piece=piece, s=s_)
        log('boot scale', round(float(s_), 2))
    d = np.load(f_)
    p = Part.from_faces('bootL', 'leather_metal', bo_v, bo_f, d['fuv'], d['uv'], bo_w)
    p.piece = np.zeros(len(p.pos), int)
    p.piece[p.tris.ravel()] = np.repeat(np.concatenate([d['piece'], d['piece']]), 3)
    p = decimate_part(p, .50)
    p.kind, p.texels, p.metric = 'boot', np.full(len(p.pos), float(d['s'])), p.uv / float(d['s'])
    return p


def gear_uv(p):
    uv, run = p.uv.copy(), p.kind == 'cord' or p.name in ('strapL', 'strapR')      # cords are built along their rows
    if p.kind in STRIP:
        y, h, tile, _ = STRIP[p.kind]
        a, b = (uv[:, 1], uv[:, 0]) if run else (uv[:, 0], uv[:, 1])
        p.uv = np.stack([a / tile, y + h * (.02 + .96 * b / max(b.max(), 1e-6))], 1)
    elif p.kind in CELL:
        x, y, s_, m_ = CELL[p.kind]
        c = (uv.max(0) + uv.min(0)) / 2
        p.uv = np.clip((uv - c) / m_ + .5, .02, .98) * s_ + [x, y]


parts['bootL'] = boot_part()
mirror(parts['bootL'], 'bootR')
for p in list(parts.values()):
    if p.material == 'leather_metal' and p.kind != 'boot' and not getattr(p, 'twin', None):
        gear_uv(p)
for p in parts.values():
    if getattr(p, 'twin', None) and p.material == 'leather_metal':
        p.uv = parts[p.twin].uv.copy()


def cloth_parts():
    out = []
    c = up_v[up_f].mean(1)
    n = norm(np.cross(up_v[up_f[:, 1]] - up_v[up_f[:, 0]], up_v[up_f[:, 2]] - up_v[up_f[:, 0]]))
    lab, hidden, down = np.where(n[:, 2] > -.05, 0, 1), c[:, 1] < (Y_BELT - .024 if SKIRT else HIP - .01), {0: (0, -1, 0), 1: (0, -1, 0)}
    for s, sd, k in (('L', 1, 2), ('R', -1, 4)):
        t, ax = arm_param(c, s)
        m = (t > .17) & (np.sign(c[:, 0]) == sd)
        hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
        lab = np.where(m, np.where((c - ax) @ hinge > 0, k, k + 1), lab)
        down[k] = down[k + 1] = J['hand' + s] - J['upperArm' + s]
        if CAPE:                                 # under the cloak; when the arm goes up nothing can come through
            hidden |= m & (t < .32)
        hidden |= m & (t > T_CUFF + .01) & (np.linalg.norm(c - ax, axis=1) < .12)
    if VEST:                                     # nobody sees the shirt under the waistcoat
        hidden |= UP_BODY & (neckline(c) < -.022) & (np.max([arm_cut(c, s) for s in 'LR'], 0) < -.040) & (c[:, 1] > VEST['hem'] + .03)
    if WHO == 'veit':                            # nor behind the leather of the bib
        hidden |= UP_BODY & (np.abs(np.arctan2(c[:, 0], c[:, 2])) < .48) & (c[:, 1] < Y_NECK - .205 * HK) & (c[:, 1] > Y_BELT + .015)
    out.append(piece_part('upper', up_v, up_f[~hidden], lab[~hidden], down, up_w, {'henna': .50, 'veit': .56, 'grete': .62, 'jost': .60}[WHO], kind='dress' if WHO == 'henna' else 'shirt'))
    if VEST:
        c = ve_v[VE_F].mean(1)
        nz = norm(np.cross(ve_v[VE_F[:, 1]] - ve_v[VE_F[:, 0]], ve_v[VE_F[:, 2]] - ve_v[VE_F[:, 0]]))[:, 2]
        out.append(piece_part('vest', ve_v, VE_F, np.where(nz > -.05, np.where(c[:, 0] > .004, 0, 1), 2), {k: (0, -1, 0) for k in range(3)}, ve_w, .45, kind='vest'))
    if SKIRT:                                    # outer cloth, lining, hem
        nn = vertex_normals(sk_v, sk_f)
        nn = nn if (nn * (sk_v * [1, 0, 1])).sum() > 0 else -nn
        Nn = nn.reshape(NR, NC, 3)
        w = skirt_weights(sk_meta[:, 0], sk_meta[:, 1])
        rs_ = np.r_[np.arange(NR // 2, NR - 1, 2), NR - 1]           # the lining begins where one can look under the hem
        for nm in ('skirt', 'lining'):
            rows_, cs_ = (np.arange(NR), np.arange(NC)) if nm == 'skirt' else (rs_, np.arange(0, NC, 2))
            G = SK if nm == 'skirt' else (SK - Nn * .006)[np.ix_(rows_, cs_)]
            I = np.arange(NR * NC).reshape(NR, NC)[np.ix_(rows_, cs_)].ravel()
            p = grid_part(nm, 'cloth_dorf', G, wrap=True, w=w[I])
            if np.einsum('ij,ij->', p.nrm, p.pos * [1, 0, 1]) * (1 if nm == 'skirt' else -1) < 0:
                p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
            r_i, c_i = np.repeat(rows_, len(cs_) + 1) / (NR - 1), np.tile(np.r_[cs_, NC] / NC, len(rows_))
            p.param, p.edge, p.kind = np.c_[c_i, r_i], (1 - r_i) * (SK_TOP - Y_HEM), nm
            out.append(p)
        rr_ = np.stack([SK[-1], SK[-1] - Nn[-1] * .006])
        p = grid_part('rim', 'cloth_dorf', rr_, wrap=True, w=np.concatenate([w[-NC:], w[-NC:]]))
        if p.nrm[:, 1].mean() > 0:
            p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
        p.param, p.edge, p.kind = np.c_[np.tile(np.arange(NC + 1) / NC, 2), np.ones(2 * NC + 2)], np.zeros(2 * NC + 2), 'rim'
        out.append(p)
    if CAPE:
        nn = vertex_normals(ck_v, ck_f)
        t = ck_m[:, 1]
        dm = np.minimum(np.minimum(ck_m[:, 0], 1 - ck_m[:, 0]) * 1.1, 1 - t)
        inner = ck_v - nn * (.0065 * smoothstep(0, .06, dm))[:, None]          # meets the cloth at its edges
        uvg = grid_uv(CK)
        LEN_ = uvg[..., 1].max()
        for nm, V_, N_ in (('cape', ck_v, nn), ('capelining', inner, -nn)):
            I = np.arange(CNC * CNR).reshape(CNR, CNC)
            if nm == 'capelining':
                I = I[np.ix_(np.r_[4, 6, 8, CNR - 1], np.r_[np.arange(0, CNC, 2)])]
            ff, fu = I.ravel()[grid_faces(I.shape[1], I.shape[0])], grid_faces(I.shape[1], I.shape[0])
            a_, b_, c__ = V_[ff[20, 0]], V_[ff[20, 1]], V_[ff[20, 2]]
            if np.dot(np.cross(b_ - a_, c__ - a_), N_[ff[20, 0]]) < 0:
                ff, fu = ff[:, ::-1], fu[:, ::-1]
            q = Part.from_faces(nm, 'cloth_dorf', V_, ff, fu, uvg.reshape(-1, 2)[I.ravel()], ck_w, normals=N_)
            q.kind, q.param, q.edge = nm, ck_m[q.src].copy(), np.minimum((1 - ck_m[q.src, 1]) * LEN_, np.minimum(ck_m[q.src, 0], 1 - ck_m[q.src, 0]) * uvg[..., 0].max())
            out.append(q)
        if WHO == 'henna':                       # fringe of the shawl
            I = np.arange(CNC * CNR).reshape(CNR, CNC)[-1]
            low = ck_rest[I] + V(0, -.036, 0) + norm(ck_rest[I] * [1, 0, 1]) * .004
            G = np.stack([ck_v[I], unskin(low, ck_w[I])])
            q = grid_part('fringe', 'cloth_dorf', G, w=np.concatenate([ck_w[I], ck_w[I]]), uv=np.stack([np.stack([uvg[-1, :, 0], np.full(CNC, h)], 1) for h in (0, .038)]))
            if (q.nrm * np.tile(nn[I], (2, 1))[q.src]).sum() < 0:
                q.tris, q.nrm = q.tris[:, ::-1], -q.nrm
            q.kind, q.param, q.edge = 'fringe', np.c_[q.uv[:, 0], q.uv[:, 1] / .038], np.full(len(q.pos), .05)
            out.append(q)
    c = tr_v[tr_f].mean(1)
    lab = np.where(c[:, 0] > 0, 0, 2) + (vertex_normals(tr_v, tr_f)[tr_f].mean(1)[:, 2] < 0)
    out.append(piece_part('trousers', tr_v, tr_f, lab, {k: (0, -1, 0) for k in range(4)}, tr_w, .50 if WHO == 'jost' else .40))
    if WHO == 'grete':
        a_ = np.arctan2(*(ks_v[ks_f].mean(1) - HC)[:, [0, 2]].T)
        out.append(piece_part('kopftuch', ks_v, ks_f, np.where(np.abs(a_) < 1.45, 0, 1), {0: (0, 0, -1), 1: (0, -1, 0)}, rig.one(len(ks_v), 'head'), .72, kind='kopftuch'))
        rim_ = KS[-1]                            # the edge is turned in
        G = np.stack([rim_, rim_ * .0 + HC * [1, 0, 1] + V(0, 1, 0) * rim_[:, 1:2] + (rim_ - HC) * [1, 0, 1] * .93])
        add('ksrim', 'cloth_dorf', G, 'head', wrap=True, kind='kopftuch', out=V(0, 0, 0))
        q = parts['ksrim']
        if (q.nrm[:, 1]).mean() > 0:
            q.tris, q.nrm = q.tris[:, ::-1], -q.nrm
    return out + [p for p in parts.values() if p.material == 'cloth_dorf']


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


WOOL, LINEN, CORD, SACK, HERR = Textile('caban', .26), Textile('rough_linen', .16), Textile('ribbed_corduroy', .20), Textile('hessian_230', .16), Textile('poly_wool_herringbone', .34)
LEATHER, SCUFF = Textile('brown_leather', .20), Textile('fabric_leather_02', .40)
COL = {'henna': dict(dress=(.200, .226, .272), cape=(.360, .150, .110), stocking=(.17, .155, .15), trim=(.56, .42, .20)),
       'veit': dict(shirt=(.560, .510, .415), skirt=(.430, .305, .155), cape=(.178, .205, .180), apron=(.245, .150, .090), trousers=(.235, .205, .170)),
       'grete': dict(shirt=(.640, .595, .500), vest=(.340, .190, .235), skirt=(.345, .205, .245), apron=(.585, .535, .440), kopftuch=(.400, .125, .090), stocking=(.30, .26, .21)),
       'jost': dict(shirt=(.315, .385, .400), vest=(.300, .195, .118), scarf=(.500, .335, .120), trousers=(.255, .220, .172))}[WHO]
COL.setdefault('skirt', COL.get('dress'))
if WHO == 'veit':
    COL['smock'] = COL['skirt']
# patches: garment, centre and half size in metres (cape: along the hem and down, in shares), turn, colour, cloth, side (1 front, -1 back)
PATCH = {'henna': [('cape', .30, .55, .046, .040, .15, (.30, .215, .13), SACK, 0), ('skirt', .115, .42, .050, .058, -.12, (.185, .215, .285), WOOL, 1)],
         'veit': [('cape', .24, .60, .052, .046, .2, (.36, .27, .15), SACK, 0), ('cape', .68, .42, .046, .060, -.15, (.165, .245, .260), WOOL, 0), ('cape', .86, .72, .038, .036, .1, (.40, .345, .25), LINEN, 0), ('apron', .085, .70, .044, .048, .12, (.165, .100, .062), LEATHER, 1), ('skirt', -.13, .78, .045, .045, .1, (.28, .24, .17), SACK, 1)],
         'grete': [('skirt', .165, .52, .048, .060, .1, (.235, .170, .205), HERR, 1), ('apron', -.075, .47, .040, .044, -.1, (.52, .47, .37), LINEN, 1), ('skirt', -.10, .60, .055, .050, -.2, (.30, .235, .20), SACK, -1)],
         'jost': [('trousers', .125, KNEE + .02, .050, .062, .08, (.205, .195, .185), WOOL, 1), ('trousers', -.09, HIP - .16, .045, .055, -.1, (.29, .235, .16), SACK, 1), ('vest', -.10, Y_NECK - .22, .040, .045, .1, (.235, .150, .092), LEATHER, -1)]}[WHO]


def sew_patch(L, inside_of, colour, tex, seed):
    """Another cloth, sewn on with coarse stitches. inside_of = signed distance to its border (negative inside)."""
    e = inside_of + (L.noise(60, 2, seed) - .5) * .006
    m = 1 - smoothstep(-.0008, .0008, e)
    if m.max() <= 0:
        return
    d, n, r = tex.at(L.mv, L.mu, colour, 1.1)
    n1 = L.noise(14, 3, seed + 5)
    L.col = lerp(L.col, d * (1 + (n1 - .5) * .5)[:, None], (m * .97)[:, None]).astype(np.float32)
    L.det = lerp(L.det, n, m[:, None]).astype(np.float32) if L.det is not None else n
    L.h += .0016 * m
    L.tint((.42, .36, .32), np.exp(-(e / .0022) ** 2) * .85)
    along = np.arctan2(L.mv, L.mu) * .6 + L.mu * .7 + L.mv * .7
    on = np.mod(along / .0125, 1) < .55
    g = np.exp(-((e + .0045) / .0022) ** 2) * on
    L.h += .0009 * g
    L.col = lerp(L.col, np.array([.52, .46, .36], np.float32), (g * .75)[:, None]).astype(np.float32)


def ash(L, k=1.0, up=None):
    """It has been snowing ash over the village for days: grey on everything that looks at the sky."""
    u = smoothstep(.35, .92, L.n[:, 1] if up is None else up)
    n = smoothstep(.34, .78, L.noise(17, 4, 91)) * .42 + smoothstep(.55, .80, L.noise(150, 3, 92)) * .22
    L.cover((.430, .412, .385), np.clip(u * n * k, 0, .55))
    L.rough = np.clip(L.rough + .08 * u * n * k, 0, 1)


def paint_cloth(k, L):
    n1, n2 = L.noise(8, 4, 1), L.noise(42, 3, 2)
    x, y, z = L.p[:, 0], L.p[:, 1], L.p[:, 2]
    v = L.prm[:, 1]
    occ = 1 - np.clip(L.ao, 0, 1)

    def base(tex, colour, keep=1.0, vary=.32, stain=(.62, .52, .43), k_=.5, turn=False):
        L.fabric(tex, colour, keep, turn)
        L.rough = np.clip(.88 + (n2 - .5) * .1, 0, 1)
        L.col *= (1 + (n1 - .5) * vary + (n2 - .5) * vary * .45)[:, None]
        L.tint(stain, k_ * .75 * smoothstep(.40, .85, L.noise(9, 5, 8)))
        L.tint((.50, .44, .40), occ * .70)
        L.h += (n2 - .5) * .0009
    seams = np.full(len(x), 1.0)
    if k in ('dress', 'shirt', 'collar', 'cuff', 'roll'):
        body_ = COL.get('dress', COL.get('shirt'))
        if WHO == 'veit' and k == 'shirt':       # the trunk of the smock, the sleeves of the shirt below it
            t = np.max([arm_param(L.p.astype(float), s)[0] * (np.sign(x) == sd) for s, sd in SIDES], 0)
            base(HERR, COL['smock'], .8)
            c1, d1, h1 = L.col.copy(), L.det.copy(), L.h.copy()
            L.h[:] = 0
            base(LINEN, COL['shirt'])
            m = smoothstep(.262, .258, t + (n1 - .5) * .01)
            L.col, L.det, L.h = lerp(L.col, c1, m[:, None]).astype(np.float32), lerp(L.det, d1, m[:, None]).astype(np.float32), lerp(L.h, h1 + .0030, m)
            L.tint((.45, .38, .32), np.exp(-((t - .264) / .010) ** 2) * .8)
            stitch(L, np.abs(t - .235) * .28, x * .7 + y)
        else:
            base(WOOL if WHO == 'henna' else LINEN, body_, .8 if WHO == 'henna' else 1.0)
        if k in ('dress', 'shirt'):
            for s, sd in SIDES:
                t, ax = arm_param(L.p.astype(float), s)
                m = np.sign(x) == sd
                hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
                sm = np.where(m & (t > .1), np.abs((L.p - ax) @ hinge), 1)
                L.h -= .0012 * groove(sm, .0020)
                L.tint((.60, .50, .42), smoothstep(1.2, 1.85, t) * m * .40)                                   # greyer towards the hands
                el = J['foreArm' + s] + norm(J['foreArm' + s] - (J['upperArm' + s] + J['hand' + s]) / 2) * .055      # elbows: worn, patched
                de = np.linalg.norm(L.p - el, axis=1)
                if WHO in ('veit', 'jost') and (WHO == 'veit' or sd > 0):
                    sew_patch(L, np.where(m, de - .050, 1), {'veit': (.42, .36, .26), 'jost': (.225, .265, .290)}[WHO], SACK if WHO == 'veit' else WOOL, 61 + (sd > 0))
                else:
                    L.cover(np.minimum(np.array(body_) * 1.45, .8), np.where(m, .35 * np.exp(-(de / .05) ** 2), 0) * n1 * 1.6)
            pl = np.where((z > 0) & (np.abs(x) < .06) & (y > Y_NECK - .20), np.abs(x - .003), 1)              # slit with a lace
            L.h -= .0022 * groove(pl, .0022)
            L.tint((.40, .33, .28), groove(pl, .0028) * .8)
            stitch(L, np.abs(pl - .011), y)
        else:
            stitch(L, np.abs(np.where(np.isfinite(v), v, 0) - .80) * .05, L.mu, thread=(.50, .42, .30))
            if k == 'roll':
                L.h += .0020 * np.sin(v * 95 + 3 * n1)
            if WHO == 'henna':                   # woven border on collar and cuffs
                b_ = np.exp(-((v - .62) / .13) ** 4)
                th = ((np.abs(np.mod(L.mu / .012, 1) - .5) * 2 + np.abs(v - .62) / .13) < .8)
                L.cover(np.array(COL['trim']) * .42, b_ * .85)
                L.cover(COL['trim'], b_ * th * .85)
                L.h += .0009 * b_
        ash(L, .75)
    if k == 'vest':
        base(LEATHER if WHO == 'jost' else WOOL, COL['vest'], 1.2 if WHO == 'jost' else .8)
        if WHO == 'jost':
            L.rough = np.clip(.66 + (n2 - .5) * .22, 0, 1)
            L.cover((.46, .335, .225), .55 * smoothstep(.56, .82, L.noise(18, 4, 33)) * smoothstep(.2, .8, n2))
        p_ = L.p.astype(float)
        dn, dh, da = neckline(p_), y - (VEST['hem'] + .010 * np.cos(np.arctan2(x, z) * 2)), np.maximum(arm_cut(p_, 'L'), arm_cut(p_, 'R'))
        dn = np.where((WHO == 'jost') | (y > VEST['low'] - .01) | (z < 0), dn, -1)
        L.alpha = np.where((dn > 0) | (dh < 0) | (da > 0), 0, 1).astype(np.float32)
        for d_ in (-dn, dh, -da):
            e = np.exp(-(np.clip(d_, 0, 1) / .0065) ** 4)                                                      # bound edge
            L.cover(np.array(COL['vest']) * (.62 if WHO == 'jost' else .50), e * .9)
            L.h += .0014 * e
            stitch(L, np.abs(d_ - .0105), x + y + z, thread=(.50, .40, .26))
        if WHO == 'grete':                       # front seams, eyelets
            for i in range(6):
                yy, xx = lerp(Y_BELT + .040, VEST['low'] - .012, i / 5), lerp(.012, .024, i / 5)
                hole = np.where(z > 0, np.hypot(np.abs(x) - xx, y - yy), 1)
                L.cover((.10, .07, .05), groove(hole, .0030))
                L.cover((.42, .32, .20), np.exp(-((hole - .0048) / .0014) ** 2) * .8)
            d_c = np.where((z > 0) & (y < VEST['low']), np.abs(x) - np.interp(y, [Y_BELT, VEST['low']], [.003, .012]), 1)
            L.tint((.30, .24, .22), (d_c < 0) * .8)
            stitch(L, np.abs(d_c - .004), y, thread=(.55, .42, .25))
            dart = np.where(z > 0, np.abs(np.abs(x) - .070 - (y - Y_BELT) * .10), 1)
            L.h -= .0014 * groove(dart, .0022)
        else:
            for sd in (1, -1):                   # flap pockets
                px, py = x - sd * .125, y - (Y_BELT - .035)
                e = np.where(z > 0, np.maximum(np.abs(px) - .042, np.abs(py) - .022), 1)
                L.h += .0024 * (1 - smoothstep(-.001, .0015, e))
                L.tint((.42, .36, .31), groove(e - .001, .0024) * .9)
                stitch(L, np.abs(e + .004), x + y, thread=(.50, .40, .26))
        sd_ = np.abs(np.abs(np.arctan2(x, z)) - 1.62) * .19
        L.h -= .0014 * groove(sd_, .0024)
        ash(L, .9)
    if k in ('skirt', 'rim', 'lining'):
        base(HERR if WHO == 'veit' else WOOL, np.array(COL['skirt']) * (.55 if k == 'lining' else 1), .8, .42)
    if k == 'skirt':
        fe = L.edge
        for e_ in (.007, .017):
            stitch(L, np.abs(fe - e_), L.mu, .0008, .0095, .0014, (.42, .34, .24))
        if WHO == 'henna':                       # a narrow border of ochre wool, worn away in places
            inb = np.exp(-((fe - .050) / .013) ** 6)
            per = L.mu.max() / max(round(L.mu.max() / .030), 1)
            zz = np.abs(np.mod(L.mu / per, 1) - .5) * 2
            th = np.clip(((np.abs(zz - np.abs(fe - .050) / .013) < .28) * 1.0 + (np.abs(np.abs(fe - .050) - .0115) < .0022)), 0, 1)
            L.cover((.115, .125, .160), inb * .75)
            L.cover(COL['trim'], inb * th * .85 * smoothstep(.25, .45, n1))
            L.h += .0010 * inb
        if WHO == 'grete':
            for e_ in (.046, .062):
                L.cover((.52, .43, .33), np.exp(-((fe - e_) / .0045) ** 6) * .8)
        dust = (1 - smoothstep(.0, .30, fe + (n1 - .5) * .22))
        L.cover((.270, .220, .165), np.clip(dust * .62, 0, .66))
        if WHO == 'veit':                        # holes and brown spots of sparks
            sp = smoothstep(.790, .805, L.noise(80, 2, 41)) * (z > 0)
            L.cover((.055, .038, .028), sp * .9)
    if k == 'apron':
        if WHO == 'veit':
            base(LEATHER, COL['apron'], 1.3, .45, (.50, .42, .36), .6)
            L.rough = np.clip(.62 + (n2 - .5) * .25, 0, 1)
            L.cover((.42, .30, .19), .50 * smoothstep(.55, .85, L.noise(16, 4, 33)) * smoothstep(.3, .8, n2))   # scuffed light
            n4 = fbm(np.stack([x * 26, y * 7, z * 3], 1), 4, 17)                                             # resin that has run down and hardened: dark amber, shiny
            rs = smoothstep(.60, .67, n4) + .9 * smoothstep(.70, .74, L.noise(34, 2, 18))
            rs = np.clip(rs, 0, 1)
            L.cover((.150, .070, .022), rs * .82)
            L.cover((.38, .20, .055), smoothstep(.60, .64, n4) * (1 - smoothstep(.64, .69, n4)) * .5)
            L.rough = lerp(L.rough, .22, rs * .9)
            L.h += .0012 * rs
            sp = smoothstep(.790, .805, L.noise(90, 2, 43))
            L.cover((.040, .030, .025), sp * .9)
        else:
            base(LINEN, COL['apron'], 1.0, .26)
            fl = smoothstep(.52, .74, L.noise(9, 4, 71)) * smoothstep(.0, .25, .95 - v)
            for hx, hy, a_ in ((.095, .30, .5), (-.105, .34, -.4)):                                        # wiped hands
                u_, w_ = (x - hx) * math.cos(a_) + (y - (lerp(SK_TOP, Y_HEM, hy))) * math.sin(a_), -(x - hx) * math.sin(a_) + (y - (lerp(SK_TOP, Y_HEM, hy))) * math.cos(a_)
                fl = np.maximum(fl, np.exp(-(u_ / .055) ** 2 - (w_ / .030) ** 2) * (.55 + .45 * np.sin(w_ * 420 + n1 * 9)) * 1.2)
            L.cover((.84, .81, .745), np.clip(fl, 0, 1) * .62)
            er = smoothstep(.50, .75, L.noise(10, 4, 72)) * smoothstep(.35, .95, v)
            L.cover((.300, .215, .140), np.clip(er, 0, 1) * .60)
        for d_ in (.0065,):
            stitch(L, np.abs(L.edge - d_), L.mu + L.mv, thread=(.52, .44, .32))
        ash(L, .35)
    if k == 'band':
        base(LINEN, np.array(COL['apron']) * .92)
        stitch(L, np.abs(v - .25) * .044, L.mu)
        stitch(L, np.abs(v - .75) * .044, L.mu)
    if k in ('cape', 'capelining', 'fringe'):
        c_ = np.array(COL['cape']) * (.62 if k == 'capelining' else 1)
        base(SACK if WHO == 'henna' else WOOL, c_, 1.15 if WHO == 'henna' else .85, .40, turn=WHO == 'henna')
        fe = L.edge
        if WHO == 'henna' and k != 'capelining':
            hem_ = (1 - v) * L.mv.max() if k == 'cape' else np.zeros(len(x))
            chk = np.clip((np.mod(L.mu / .052, 1) < .10) * 1.0 + (np.mod(L.mv / .052, 1) < .10), 0, 1)
            L.cover(c_ * .58, chk * .60)
            for e_, w__ in ((.022, .0060), (.040, .0035)):
                L.cover((.545, .400, .185), np.exp(-((hem_ - e_) / w__) ** 4) * .80 * (k == 'cape'))
        elif k == 'cape':
            stitch(L, np.abs(fe - .008), L.mu + L.mv, thread=(.42, .40, .30))
            L.cover(c_ * .60, np.exp(-(fe / .0045) ** 2) * .8)
        if k == 'cape':
            ash(L, 1.25, np.clip(1.15 - v * 1.25, 0, 1))
    if k == 'fringe':
        ph = L.mu / .0085 + .25 * np.sin(L.mu * 90)
        thr = np.abs(np.mod(ph, 1) - .5) * 2
        L.alpha = np.where((thr < .74 - .42 * v) & (v < .86 + .3 * np.mod(np.floor(ph) * .618, 1)), 1, 0).astype(np.float32)
        L.col *= (1.15 - .5 * thr)[:, None]
    if k in ('scarf', 'scarf_end'):
        base(HERR, COL['scarf'], .9, .40)
        L.h += .0009 * np.sin(v * 34 + 9 * n1)
        L.tint((.55, .47, .40), smoothstep(.45, .75, n1) * .5)
        ash(L, .5)
    if k == 'kopftuch':
        base(LINEN, COL['kopftuch'], 1.15, .30)
        q = (L.p - HC) / HS                      # small dots, printed by hand, faded
        dd = np.hypot(np.mod(L.mu / .026 + .5 * (np.floor(L.mv / .026) % 2), 1) - .5, np.mod(L.mv / .026, 1) - .5)
        L.cover((.62, .52, .40), (1 - smoothstep(.10, .15, dd + (n2 - .5) * .10)) * .72)
        L.cover((.55, .30, .25), .35 * smoothstep(.45, .9, L.n[:, 1]))
        L.rough = np.clip(L.rough - .05, 0, 1)
        ash(L, .85)
    if k == 'trousers':
        base(CORD if WHO == 'jost' else WOOL, COL.get('trousers', COL.get('stocking')), .9, .38)
        L.cover(np.minimum(np.array(COL.get('trousers', COL.get('stocking'))) * 1.7, .8), .5 * np.exp(-((y - KNEE - .03) / .07) ** 2) * (L.n[:, 2] > .2) * n1 * 1.5 * (WHO in ('jost', 'veit')))
        L.cover((.290, .230, .165), .60 * (1 - smoothstep(Y_BOOT, Y_BOOT + .30, y + (n1 - .5) * .2)))
        sm = np.abs(L.n[:, 2])
        L.h -= .0010 * groove(sm, .05)
    for i, (kd, px, py, w_, h_, a_, c_, tex, side) in enumerate(PATCH):
        if kd != k:
            continue
        if kd == 'cape':
            u_, v_ = L.mu - px * L.mu.max(), L.mv - py * L.mv.max()
        elif kd in ('skirt', 'apron'):
            yy = lerp(SK_TOP, Y_HEM, py)
            u_, v_ = np.where(np.sign(z) == side, x - px, 9), y - yy
        else:
            u_, v_ = np.where(np.sign(z) == side, x - px, 9), y - py
        u2, v2 = u_ * math.cos(a_) + v_ * math.sin(a_), -u_ * math.sin(a_) + v_ * math.cos(a_)
        sew_patch(L, np.maximum(np.abs(u2) - w_, np.abs(v2) - h_), c_, tex, 100 + i)


def paint_gear(size):
    """The sheet of trims. Returns colour, normal, occlusion/roughness/metal."""
    col, nor, orm = np.zeros((size, size, 3), np.float32) + .1, np.zeros((size, size, 3), np.float32) + np.array([.5, .5, 1], np.float32), np.zeros((size, size, 3), np.float32) + np.array([1, .7, 0], np.float32)

    def put(x, y, w, h, mw, mh, fn, ring=False):
        x0, y0, x1, y1 = (int(round(q * size)) for q in (x, y, x + w, y + h))
        a, b = np.meshgrid((np.arange(x1 - x0) + .5) / (x1 - x0), (np.arange(y1 - y0) + .5) / (y1 - y0))
        u, v = a * mw, b * mh
        R = mw / 2 / math.pi
        q = np.stack([np.cos(a * 2 * math.pi) * R, np.sin(a * 2 * math.pi) * R, v] if ring else [u, v, 0 * u], -1).reshape(-1, 3)      # endless strips: noise on a ring
        noise = lambda f, o=3, s=0: fbm(q * f, o, s).reshape(u.shape)
        c, h_, r, m, d = fn(u, v, a, b, noise)
        n = height_to_normal(np.pad(h_, ((0, 0), (4, 4)), mode='wrap') if ring else h_, mw / (x1 - x0), 1.0)
        n = n[:, 4:-4] if ring else n
        n = blend_normals(n, d, .8) if d is not None else n
        s = np.s_[y0:y1, x0:x1]
        col[s], nor[s], orm[s] = np.clip(c, 0, 1), n, np.stack([np.ones_like(r), np.clip(r, .08, 1), np.broadcast_to(m, r.shape)], -1)

    def strap(colour, stitches, hh):
        def fn(u, v, a, b, noise):
            d, n, r = LEATHER.at(u, v, colour, 1.2)
            n1, n2 = noise(30, 4, 1), noise(160, 3, 2)
            c = d * (1 + (n1 - .5) * .5 + (n2 - .5) * .3)[..., None]
            e = np.minimum(b, 1 - b) * hh
            worn = np.exp(-(e / .0030) ** 2) * smoothstep(.35, .65, n1)
            c = lerp(c, np.array([.42, .29, .18]), (worn * .7)[..., None])
            h = .0016 * (1 - np.exp(-(e / .0022) ** 2)) + (n2 - .5) * .0005
            if stitches:
                on = np.mod(u / .008, 1) < .6
                g = np.exp(-((e - .0055) / .0011) ** 2)
                h += -.0008 * g + .0012 * g * on
                c = lerp(c * (1 - .35 * g)[..., None], np.array([.50, .40, .26]), (g * on * .75)[..., None])
            return c, h, .60 + (n2 - .5) * .25, 0, n
        return fn

    def sole(u, v, a, b, noise):
        n1, n2 = noise(24, 4, 3), noise(140, 3, 4)
        lay = np.mod(b * 4, 1)
        c = np.array([.105, .072, .050]) * (1 + (n1 - .5) * .7)[..., None]
        c = lerp(c, np.array([.30, .245, .18]), (smoothstep(.45, .8, n1) * .6)[..., None])
        return c * (.6 + .4 * smoothstep(0, .15, lay))[..., None], .0006 * smoothstep(0, .2, lay) + (n2 - .5) * .0008, .85 + (n2 - .5) * .1, 0, None

    def twine(u, v, a, b, noise):
        n2 = noise(300, 3, 5)
        w = np.abs(np.sin((u / .010 + b * 1.0) * math.pi))
        return np.array([.46, .375, .255]) * (.42 + .68 * w ** .6 + (n2 - .5) * .4)[..., None], .0016 * w ** .7, np.full(u.shape, .9), 0, None

    def metal(colour, dark, rough, k):
        def fn(u, v, a, b, noise):
            n1, n2, n3 = noise(60, 4, 6), noise(240, 3, 7), noise(20, 3, 8)
            c = np.array(colour) * (1 + (n1 - .5) * .35)[..., None]
            t = smoothstep(.45, .70, n1) * .75
            return lerp(c, np.array(dark), t[..., None]), (n1 - .5) * .0010 + (n2 - .5) * .0004, rough + (n2 - .5) * .3 + t * .22, k * (1 - t * .8), None
        return fn

    def horn(u, v, a, b, noise):
        n1 = noise(40, 3, 9)
        rr = np.hypot(a - .5, b - .5)
        g = np.sin((u * .3 + v) * 900 + n1 * 14)
        c = np.array([.33, .225, .135]) * (1 + .22 * g + (n1 - .5) * .5)[..., None]
        for sx in (.44, .56):
            c = c * (1 - .85 * np.exp(-((np.hypot(a - sx, b - .5)) / .022) ** 4))[..., None]
        return c, .0003 * g, np.full(u.shape, .62), 0, None

    def straw(u, v, a, b, noise):
        n1 = noise(80, 3, 10)
        return np.array([.66, .53, .28]) * (.75 + .5 * n1 + .2 * np.sin(u * 2600))[..., None], .0003 * np.sin(u * 2600), np.full(u.shape, .72), 0, None
    for nm, fn in (('belt', strap((.215, .118, .062), True, .050)), ('strap', strap((.190, .108, .062), True, .028)), ('sole', sole), ('cord', twine)):
        y, h, tile, hh = STRIP[nm]
        put(0, y, 1, h, tile, hh, fn, True)
    for nm, fn in (('brass', metal((.60, .43, .20), (.17, .115, .06), .42, 1)), ('iron', metal((.36, .345, .33), (.115, .085, .070), .52, 1)), ('horn', horn), ('straw', straw)):
        x, y, s_, m_ = CELL[nm]
        put(x, y, s_, s_, m_, m_, fn)
    # boots: painted on their own cut, creases baked from the fine mesh
    bp = parts['bootL']
    A, M, Kd, kn = attr_maps([bp], size)
    bk_ = cached(f'dorf_bake_boot{size}', [bp.pos, bp.uv, bo_hi, 1], lambda: bake([bp], (bo_hi, bo_hf), size, normal=True, ao=True, extrusion=.012, ray=.024, ao_samples=16, ao_dist=.10))

    def boot(k, L):
        n1, n2 = L.noise(14, 4, 1), L.noise(80, 3, 2)
        y = L.p[:, 1]
        L.fabric(LEATHER, (.165, .100, .062), 1.2)
        L.rough = np.clip(.58 + (n2 - .5) * .3, 0, 1)
        L.col *= (1 + (n1 - .5) * .6)[:, None]
        L.cover((.33, .235, .155), .55 * smoothstep(.55, .85, L.noise(22, 4, 5)) * smoothstep(.3, .7, n2))
        L.tint((.45, .40, .37), (1 - L.ao) * .7)
        mud = 1 - smoothstep(SOLE + .01, SOLE + .085, y + (n1 - .5) * .07)
        L.cover((.300, .240, .175), mud * .72)
        L.rough = lerp(L.rough, .93, mud * .8)
        L.h += mud * (n2 - .3) * .0016
        toe_ = np.abs(L.p[:, 2] - (bo_v[:, 2].max() - .078) - .2 * (L.p[:, 0] - J['footL'][0]) ** 2 / .05) + (y > SOLE + .075)
        L.h += .0008 * (L.p[:, 2] > bo_v[:, 2].max() - .078)
        stitch(L, np.abs(toe_ - .004), L.p[:, 0], .0008, .0075, .0014, (.46, .37, .24))
        sd_ = np.abs(L.n[:, 0]) * .1
        L.h -= .0012 * groove(np.where(y > SOLE + .06, np.abs(L.n[:, 0]) * .06, 1), .0022)
    Lc, Ln, Lo, _ = compose(A, M, Kd, kn, boot, size, np.where(M[..., None], bk_['normal'], np.array([.5, .5, 1], np.float32)), np.clip(push_pull(blur(bk_['ao'], .7)[..., None], M)[..., 0], .3, 1), .7)
    yb = int(BOOT_H * size)
    col[:yb], nor[:yb], orm[:yb] = Lc[:yb], Ln[:yb], Lo[:yb]
    return col, nor, orm


# ==== put it together ==============================================================================================================================
FAST = MODE == 'fast'
CS, SS, GS = (1024, 1024, 1024) if FAST else (2048, 2048, 2048)
CP = cloth_parts()
pack_parts(CP, .003, {'lining': .30, 'capelining': .30, 'rim': .5, 'collar': 1.2, 'cuffL': 1.1, 'cuffR': 1.1, 'trousers': .55 if WHO in ('henna', 'grete') else .8, 'fringe': 1.2, 'skirt': .85 if WHO in ('henna', 'grete') else .95, 'kopftuch': 1.25, 'hsknot': .9, 'ksrim': .6, 'scarf': 1.1, 'knot': 1.1, 'end0': 1.1, 'end1': 1.1})
GP = [p for p in parts.values() if p.material == 'leather_metal']
tris_of = lambda ps: Part.join('x', '', list(ps))
body_occ = (body.v, body.f[np.concatenate([head_f, hand_f['L'], hand_f['R'], NECK_F])])
HI = {'upper': (up_hi, up_hf), 'trousers': (tr_hi, tr_hf), **({'skirt': (sk_hi, sk_hf)} if SKIRT else {}), **({'vest': (ve_hi, ve_hf)} if VEST else {}), **({'cape': (ck_hi, ck_hf)} if CAPE else {}), **({'kopftuch': (ks_hi, ks_hf)} if WHO == 'grete' else {})}
INNER = ('lining', 'rim', 'capelining', 'fringe')


def bake_cloth():
    S_ = 1024
    out, mask = np.zeros((S_, S_, 3), np.float32), np.zeros((S_, S_), bool)
    by = {p.name: p for p in CP}
    for nm, hi in HI.items():
        nb = bake([by[nm]], hi, S_, ao=False, extrusion=.018, ray=.038)['normal']
        m = rasterize(by[nm].uv, by[nm].tris, S_, np.zeros((len(by[nm].pos), 1)), grow=.4)[1]
        out[m], mask = nb[m], mask | m
    g_ = tris_of([p for p in GP if not (SKIRT and p.name.startswith(('boot', 'sole')))])
    cape_ = [p for p in CP if p.kind == 'cape']
    rest_ = [p for p in CP if p.kind not in INNER + ('cape',)]                  # in the bind pose the cloak stands off with the arms: it only shades itself
    for i, p in enumerate(rest_):                # what alpha cuts away must not throw shade
        if p.kind == 'vest':
            m_ = p.pos[p.tris].mean(1)
            on_ = (np.max([arm_cut(m_, s) for s in 'LR'], 0) < .002) & (m_[:, 1] > VEST['hem'] - .004) & ((neckline(m_) < .002) | ((WHO == 'grete') & (m_[:, 2] > 0) & (m_[:, 1] < VEST['low'])))
            rest_[i] = Part('vest', p.material, p.pos, p.nrm, p.uv, p.tris[on_], p.w)
    ao_ = bake(rest_, None, S_, normal=False, ao_samples=24, ao_dist=.14, occluders=[(g_.pos, g_.tris), body_occ])['ao']
    if cape_:
        ab_ = bake(cape_, None, S_, normal=False, ao_samples=24, ao_dist=.08)['ao']
        ao_ = np.where(rasterize(cape_[0].uv, cape_[0].tris, S_, np.zeros((len(cape_[0].pos), 1)), grow=1.5)[1], ab_, ao_)
    li = [p for p in CP if p.kind in INNER]
    if li:
        li = tris_of(li)
        ao_ = np.where(rasterize(li.uv, li.tris, S_, np.zeros((len(li.pos), 1)), grow=1.5)[1], .6, ao_)
    return {'n': out, 'm': mask, 'ao': ao_}


def bake_skin():
    left = [p for p in skin_parts if getattr(p, 'zone', '') in ('head', 'mouth', 'neck', 'handL', 'armL')]
    c_ = tris_of([p for p in CP if p.kind not in INNER + ('cape',)])
    return {'ao': bake(left, None, 1024, normal=False, ao_samples=40, ao_dist=.09, occluders=[(c_.pos, c_.tris), (HAIR_ALL.pos, HAIR_ALL.tris)])['ao']}


def zoom(a_, s_):
    if a_.shape[0] == s_:
        return a_
    a_ = np.asarray(a_, np.float32)
    ch = [np.asarray(Image.fromarray(a_ if a_.ndim == 2 else a_[..., i]).resize((s_, s_), Image.LANCZOS if s_ < a_.shape[0] else Image.BICUBIC)) for i in range(1 if a_.ndim == 2 else a_.shape[2])]
    return np.clip(ch[0] if a_.ndim == 2 else np.stack(ch, -1), 0, 1)


def fill_ao(a_, M, lo=.0, k=1.0):
    return lerp(1, np.clip(push_pull(blur(a_, .7)[..., None], M)[..., 0], lo, 1), k)


jc = tris_of(CP)
bk = cached(f'{WHO}_bake_cloth', [jc.pos, jc.uv, jc.nrm, *[h[0] for h in HI.values()], 1], bake_cloth)
sj = tris_of([p for p in skin_parts if getattr(p, 'zone', '') not in ('handR', 'armR')])
bs = cached(f'{WHO}_bake_skin', [sj.pos, sj.uv, jc.pos, HAIR_ALL.pos, 1], bake_skin)
t0 = time.time()
flat_n = np.array([.5, .5, 1], np.float32)
A_, M_, K_, kn_ = attr_maps(CP, CS)
ms_ = np.asarray(Image.fromarray(bk['m']).resize((CS, CS), Image.NEAREST))
cc, cn_, co_, cal = compose(A_, M_, K_, kn_, paint_cloth, CS, np.where((ms_ & M_)[..., None], zoom(push_pull(bk['n'], bk['m']), CS), flat_n), fill_ao(zoom(bk['ao'], CS), M_, .28), .9)
log('cloth textures', round(time.time() - t0, 1), 's')
aos = zoom(bs['ao'], SS)
skmask = rasterize(sj.uv, sj.tris, SS, np.zeros((len(sj.pos), 1)), grow=.3)[1]
sk_tex = cached(f'{WHO}_skin{SS}', [open(os.path.abspath(sys.argv[0])).read().split('def paint_skin')[1].split('def finish(')[0], repr(K), aos, sj.uv], lambda: dict(zip('cno', paint_skin(SS, fill_ao(aos, skmask, .15, .9)))))
gear = dict(doubleSided=True, roughness=1, metallic=1, extras={'metres': .75, 'maps': DONOR})
if WHO == 'henna' or 'own' in sys.argv:
    gc_, gn_, go_ = paint_gear(GS)
    gear = dict(doubleSided=True, color=gc_, normal=zoom(gn_, 1024), orm=zoom(go_, 512), quality=80, normalQuality=76, ormQuality=74, extras={'metres': .75})
log('all textures', round(time.time() - t0, 1), 's')
mesh = [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts), Part.join('m_cloth', 'cloth_dorf', CP), Part.join('m_gear', 'leather_metal', GP)]
print('triangles', {p.name: len(p.tris) for p in mesh}, 'sum', sum(len(p.tris) for p in mesh), {p.name: len(p.tris) for p in CP}, 'hair', HAIR_STEPS, {p.zone if hasattr(p, 'zone') else p.name: len(p.tris) for p in skin_parts})
cut_ = VEST is not None or WHO == 'henna'        # open edges: alpha
MATS = {
    'skin': dict(color=sk_tex['c'], normal=zoom(sk_tex['n'], 1024), orm=zoom(sk_tex['o'], 512), metallic=0, quality=80, normalQuality=78, ormQuality=74, extras=SKIN_EXTRA),
    'hair': hair_mat(),
    'cloth_dorf': dict(color=np.concatenate([cc, cal[..., None]], -1) if cut_ else cc, normal=zoom(cn_, 1024), orm=zoom(co_, 512), quality=76, normalQuality=76, ormQuality=72, extras={'metres': uv_metres(tris_of([p for p in CP if p.kind not in INNER]))}, **(dict(alphaMode='MASK', alphaCutoff=.5) if cut_ else {})),
    'leather_metal': gear}
if 'tex' in sys.argv:
    for n_, a_ in (('cloth', cc), ('skin', sk_tex['c']), ('clothn', cn_), *([('gear', gc_), ('gearn', gn_)] if 'color' in gear else [])):
        save_img(zoom(a_, 1024), TMP + f'tex_{n_}.jpg')


def limb_radius(v, a, b, t0_, t1_, q=.8):
    """How thick a limb is with its cloth: radius around the bone line."""
    A_, B_ = J[a], J[b]
    t = (v - A_) @ (B_ - A_) / np.dot(B_ - A_, B_ - A_)
    m = (t > t0_) & (t < t1_) & (np.sign(v[:, 0]) == np.sign(A_[0]))
    r = v[m] - A_ - t[m][:, None] * (B_ - A_)
    return round(float(np.quantile(np.linalg.norm(r, axis=1), q)), 4) if m.any() else .06


CLOTH = []
if SKIRT:
    legs_ = body.v[np.unique(body.f[tights])]
    legs_ = legs_[legs_[:, 1] < HIP]
    CLOTH.append({'name': 'skirt', 'cols': GC, 'rows': GR, 'closed': True, 'anchor': 'hips', 'bones': GRID, 'replaces': [b for c in rig.chains for b in c['bones'] if b.startswith('skirt')],
                  'stiff': .7, 'bend': .6, 'damp': .9, 'drag': .9, 'wind': .6, 'inertia': .5, 'thickness': .012, 'capsules':
                  [[a + s, b + s, limb_radius(legs_, a + s, b + s, *q, q=.9) + more, limb_radius(legs_, a + s, b + s, *q2, q=.9) + more] for s in 'LR' for a, b, q, q2, more in (('thigh', 'shin', (.15, .45), (.75, 1.0), .010), ('shin', 'foot', (.0, .3), (.6, .85), .072))]     # (the pelvis tips forward when they stand: much room, or the boots come through in front)
                  + [['thighL', 'thighR', round(.115 * HK, 4), round(.115 * HK, 4)], ['hips', 'chest', round(.13 * HK, 4), round(.14 * HK, 4)]]})
    log('capsules', CLOTH[0]['capsules'])
dims = {'height': HEIGHT, 'hipsY': float(P['hips'][1]), 'thighY': float(P['thighL'][1]), 'shinY': float(P['shinL'][1]), 'ankleY': float(P['footL'][1]), 'shoulderY': float(P['upperArmL'][1])}
out = TMP + 'fast.glb' if FAST else OUT
finish(out, mesh, MATS, extras={'dims': dims, 'cloth': CLOTH})
print(out, os.path.getsize(out))
