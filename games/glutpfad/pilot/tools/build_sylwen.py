#!/usr/bin/env python3
"""Sylwen Nachtlaub, the ranger -> pilot/assets/sylwen.glb.      <venv>/bin/python -I build_sylwen.py [fast|face|geo|ultra] [info] [out.glb]
  ultra = pilot/assets/ultra/sylwen.glb: denser head, hands and hair for the top tier; without it the basic figure
  fast = 1024 textures into the scratch folder, face = head only, geo = the figure without textures, info = part list

Stages: body + face (MakeHuman targets, own warp for the long ears) -> head, hands, eyes, teeth -> hair cards and plaited braid -> shirt, trousers
(cloth simulation) -> vest, skirt, boots, bracers, belt, quiver, leaf cape, hood, two cloaks on one grid of joints -> bow, arrow, string, drop of
glass -> one atlas per material, baked normals/AO, textures composed in numpy -> GLB. Slow steps are cached in PILOT_WORK.
Materials: skin, hair, cloth (linen, wool, trousers), leather_wood (everything of leather, wood, horn, metal), glow_glass."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *

ULTRA = 'ultra' in sys.argv
OUT = os.path.join(GAME, 'pilot/assets/ultra/sylwen.glb' if ULTRA else 'pilot/assets/sylwen.glb')
RICH = 'pilot/assets/ultra/sylwen.glb'
SOLE = 0.020
TMP = SCRATCH + '/sylwen/'
os.makedirs(TMP, exist_ok=True)
SIDES = (('L', 1), ('R', -1))
UNIT = 'expression/units/caucasian'
sg = (lambda a, b: a) if ULTRA else (lambda a, b: b)

FACE = {
    'neck/neck-scale-vert-incr': .15, 'neck/neck-scale-horiz-decr': .15,
    'head/head-oval': .45, 'head/head-scale-vert-incr': .10, 'head/head-age-incr': .22, 'head/head-fat-decr': .45,
    'chin/chin-bones-incr': .16, 'chin/chin-height-incr': .10, 'chin/chin-width-decr': .18, 'chin/chin-triangle': .16, 'chin/chin-prominent-incr': .10, 'chin/chin-jaw-drop-decr': .15,
    'nose/nose-hump-incr': .22, 'nose/nose-scale-vert-incr': .16, 'nose/nose-width1-decr': .10, 'nose/nose-width3-decr': .12, 'nose/nose-point-down': .12, 'nose/nose-scale-depth-decr': .08,
    **both('cheek/@-cheek-bones-incr', .62, .56), **both('cheek/@-cheek-volume-decr', .36, .42), **both('cheek/@-cheek-inner-decr', .18),
    **both('eyes/@-eye-bag-incr', .22, .30), **both('eyes/@-eye-eyefold-down', .48, .60), **both('eyes/@-eye-corner2-up', .34, .26), **both('eyes/@-eye-height2-decr', .34, .42), **both('eyes/@-eye-height1-decr', .12), **both('eyes/@-eye-height3-decr', .15),
    **both('eyes/@-eye-trans-out', .08),
    'eyebrows/eyebrows-trans-forward': .10, 'eyebrows/eyebrows-angle-up': .18,
    'forehead/forehead-temple-decr': .10, 'forehead/forehead-scale-vert-incr': .08,
    'mouth/mouth-scale-horiz-incr': .20, 'mouth/mouth-upperlip-volume-decr': .16, 'mouth/mouth-lowerlip-volume-decr': .06, 'mouth/mouth-angles-down': .16, 'mouth/mouth-laugh-lines-in': .22,
    f'{UNIT}/eye-left-closure': .20, f'{UNIT}/eye-right-closure': .25,                          # lids that have seen enough
    **both('ears/@-ear-shape-pointed', 1.0), **both('ears/@-ear-scale-vert-incr', .35), **both('ears/@-ear-lobe-decr', .7), **both('ears/@-ear-rot-backward', .30),
    'asym/asym-nose-1-r': .20, 'asym/asym-brown-1-l': .30, 'asym/asym-eye-2-r': .22, 'asym/asym-cheek-1-l': .20, 'asym/asym-jaw-2-r': .22, 'asym/asym-mouth-1-l': .28}
RACE = {}
for race_, k_ in (('african', .42), ('asian', .20), ('caucasian', .38)):
    for t_, w_ in macro('female', race_, old=.20, muscle=.60, weight=.30, proportions=.68).items():
        if t_.startswith(f'macrodetails/{race_}'):
            RACE[t_] = w_ * k_
        else:
            RACE[t_] = w_
SHAPE = {**RACE, **both('armslegs/@-lowerarm-scale-horiz-decr', .10), **both('armslegs/@-upperleg-scale-vert-decr', .45), **both('armslegs/@-lowerleg-scale-vert-decr', .25), 'breast/BreastSize': 0, **FACE}
SHAPE.pop('breast/BreastSize')


EAR_V = {}                                       # side -> vertices of the free part of the ear


def long_ears(v):
    """The upper half of the ear runs out into a long point: up, back and a little away from the head. Only the free shell moves, not the skin round it."""
    v = v.copy()
    for s, sg_ in (('l', 1), ('r', -1)):
        i, d = target(f'ears/{s}-ear-trans-up')
        k = np.linalg.norm(d, axis=1) / np.linalg.norm(d, axis=1).max()
        x, y, z = v[i].T
        x = x * sg_
        near = (k > .12) & (k < .60)                                        # side of the head round the ear: a smooth sheet laid through it
        F = lambda y, z: np.stack([y * 0 + 1, y, z, y * y, y * z, z * z], 1)
        y0, z0 = y[near].mean(), z[near].mean()
        off = x - F(y - y0, z - z0) @ np.linalg.lstsq(F(y[near] - y0, z[near] - z0), x[near], rcond=None)[0]
        ear = k > .93
        EAR_V[s] = i[ear & (off > .002)]
        free = smoothstep(.93, .99, k) * smoothstep(.0025, .0085, off)
        lo, hi = np.quantile(y[ear], [.05, 1.0])
        t = np.clip((y - lerp(lo, hi, .42)) / (hi - lerp(lo, hi, .42)), 0, 1)
        z_mid = z[ear].mean()
        e = (free * t ** 1.6)[:, None]
        v[i] += e * V(sg_ * .016, .034, -.038) * (1.0 if s == 'l' else .96)
        v[i, 2] += e[:, 0] * -.30 * (v[i, 2] - z_mid)                       # the shell narrows towards the point
    return v


# ---- body and skeleton ------------------------------------------------------------------------------------------------
bl_reset()
SHAPE = {k: w for k, w in SHAPE.items() if w}
body = Body(SHAPE, 1.800, lift=SOLE, warp=None)
_h0 = body.v.copy()
body.v = long_ears(body.v)
B = body.b
body.v = body.pose_fingers('l', [[1.02, 1.36, .72], [1.05, 1.42, .78], [1.06, 1.44, .80], [1.08, 1.44, .80]], thumb=(.15, .50, .50), thumb_in=.55)      # round the grip of the bow
body.v = body.pose_fingers('r', [[.40, .78, .50], [.46, .84, .54], [.52, .84, .52], [.58, .80, .48]], thumb=(.10, .32, .34), thumb_in=.22)             # the drawing hand, half closed
rig = GameRig('rig-elf.json', body)
J, P = rig.J, rig.P
KNEE, Y_NECK, Y_BELT = J['shinL'][1], J['neck'][1], J['thighL'][1] + .115
bf = body.faces()
bc = body.v[body.f[bf]].mean(1)
log('body: neck', Y_NECK.round(3), 'belt', Y_BELT.round(3), 'knee', KNEE.round(3), 'shoulders', J['upperArmL'].round(3), 'chest', J['chest'].round(3))

# the braid: three joints of its own, from behind the right ear over the collar bone down to the breast
EYE = (body.joint('l-eye') + body.joint('r-eye')) / 2
EY = EYE[1]
_top = body.v[B.verts_of('body')]
HC = V(0, EY + .035, _top[_top[:, 1] > EY][:, 2].mean())      # axis of the face; the middle of the skull lies further back
MID = V(0, EY + .035, _top[_top[:, 1] > EY + .03][:, 2].min() * .5 + .5 * _top[_top[:, 1] > EY + .03][:, 2].max())
hull_all = Surface(_h0, body.f[bf])
KNOT = hull_all.out(V(0, EY - .060, MID[2]), norm(V(-.62, 0, -1))) + V(-.004, 0, -.004)                                     # where the hair is gathered
ZOPF_S = [.04, .17, .31]                         # joints of the braid along its length


def lay_braid(over):
    """The way of the braid: from the knot over the right collar bone down to the breast, on top of whatever is worn there."""
    global BRAID, _l, BRAID_L
    top_ = lambda x, z: over.out(V(x, Y_NECK - .22, z), V(0, 1, 0), .5)
    f_ = lambda x, y, up=.020: over.out(V(x, y, .0), V(0, 0, 1)) + V(0, 0, up)
    a_ = top_(-.092, J['neck'][2] - .020) + V(0, .020, 0)
    b_ = top_(-.094, J['neck'][2] + .040) + V(0, .018, .008)
    pts = catmull([KNOT, KNOT + V(-.016, -.030, -.012), lerp(KNOT, a_, .66) + V(-.014, .004, -.012), a_, b_] + [f_(-.096 + .010 * k / 4, y) for k, y in enumerate(np.linspace(min(b_[1] - .055, Y_NECK - .070), Y_NECK - .300, 5))], 60)
    for _ in range(26):
        pts[1:-1] = lerp(pts[1:-1], (pts[:-2] + pts[2:]) / 2, .5)
    BRAID = np.array([over.push_out(q_[None], .0170, 1)[0] if i_ > 6 else q_ for i_, q_ in enumerate(pts)])
    for _ in range(5):
        BRAID[1:-1] = lerp(BRAID[1:-1], (BRAID[:-2] + BRAID[2:]) / 2, .5)
    _l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(BRAID, axis=0), axis=1))]
    BRAID_L = float(_l[-1])
    # the upper end turns with the head, the part in front hangs from the chest: so it never dives into the hood when she looks round
    rig.add_chain('zopfO', 'head', [braid_at(ZOPF_S[0])], stiff=150, damp=12, drag=.04, sway=.006, minX=-.25, maxX=.15, maxZ=.20)
    rig.add_chain('zopf', 'chest', [braid_at(s) for s in ZOPF_S[1:]], stiff=95, damp=9, drag=.05, sway=.012, minX=-.55, maxX=.06, maxZ=.30)
    return build_braid(over)


braid_at = lambda s: V(*(np.interp(s, _l, BRAID[:, k]) for k in range(3)))
UPV, UPF = body.v, body.f
w_body = rig.body_weights(body)
hv_all = vertex_normals(body.v, body.f[bf])


def arm_param(p, s):
    """Position along the whole arm: 0 shoulder, 1 elbow, 2 wrist; plus the axis point."""
    a, b, c = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
    t1 = ((p - a) @ (b - a)) / np.dot(b - a, b - a)
    t2 = ((p - b) @ (c - b)) / np.dot(c - b, c - b)
    k = (t2 > 0) & (t1 > .8)
    t = np.where(k, 1 + np.maximum(t2, 0), np.minimum(t1, 1))
    ax = np.where(k[:, None], b + np.maximum(t2, 0)[:, None] * (c - b), a + np.minimum(t1, 1)[:, None] * (b - a))
    return t, ax


# ---- skin: head, mouth, neck, hands, eyes -----------------------------------------------------------------------------------
fuvc = B.uv[B.fuv[bf]].mean(1)
is_face = (fuvc[:, 0] > .636) & (fuvc[:, 1] < .862)
is_mouth = (fuvc[:, 0] > .74) & (fuvc[:, 1] > .862)
is_hand = (fuvc[:, 0] > .35) & (fuvc[:, 0] < .78) & (fuvc[:, 1] > .79) & (np.abs(bc[:, 0]) > .30)
head_f = bf[(bc[:, 1] > Y_NECK - .02) & (np.abs(bc[:, 0]) < .16) & is_face]
mouth_f = bf[is_mouth]
neck_f = bf[~is_face & ~is_mouth & ~is_hand & (np.abs(bc[:, 0]) < .085 + .03 * (bc[:, 1] > Y_NECK - .03)) & (bc[:, 1] > Y_NECK - (.020 + .150 * smoothstep(-.03, .07, bc[:, 2])))]
hand_f = {s: bf[is_hand & (np.sign(bc[:, 0]) == g)] for s, g in SIDES}
MORPH = {'blink': {f'{UNIT}/eye-left-closure': .82, f'{UNIT}/eye-right-closure': .78},
         'browUp': {f'{UNIT}/eyebrows-left-up': 1, f'{UNIT}/eyebrows-right-up': .75},                                  # the left one always climbs higher
         'browDown': {f'{UNIT}/eyebrows-left-down': .85, f'{UNIT}/eyebrows-right-down': 1},
         'smile': {f'{UNIT}/mouth-corner-puller': .70, f'{UNIT}/mouth-elevation': .15, f'{UNIT}/eye-left-slit': .10, f'{UNIT}/eye-right-slit': .14},
         'mouthOpen': {f'{UNIT}/mouth-open': .72},
         'mouthWide': {f'{UNIT}/mouth-retraction': .72, f'{UNIT}/mouth-part-later': .55, f'{UNIT}/mouth-open': .10},
         'mouthRound': {f'{UNIT}/mouth-pursing': .75, f'{UNIT}/mouth-protusion': .45, f'{UNIT}/mouth-open': .32},
         'fear': {f'{UNIT}/eyebrows-left-inner-up': .9, f'{UNIT}/eyebrows-right-inner-up': .8, f'{UNIT}/eyebrows-left-up': .25, f'{UNIT}/eye-left-opened-up': .75, f'{UNIT}/eye-right-opened-up': .7,
                  f'{UNIT}/mouth-depression-retraction': .45, f'{UNIT}/mouth-open': .12, f'{UNIT}/neck-platysma': .4}}
DELTA = {k: body.morph_delta(t) for k, t in MORPH.items()}
DELTA['blink'] += V(0, 0, .0015) * smoothstep(.001, .006, np.linalg.norm(DELTA['blink'], axis=1))[:, None]            # closed lids clear the cornea


def warp_table(focus, share, lo, hi, soft=.03):
    """Monotone 0..1 map of [lo, hi] that spends `share` of the length on the focus interval."""
    x = np.linspace(lo, hi, 600)
    a_, b_ = focus
    d_in, d_out = share / (b_ - a_), (1 - share) / max(hi - lo - (b_ - a_), 1e-6)
    k = smoothstep(a_ - soft, a_ + soft, x) * (1 - smoothstep(b_ - soft, b_ + soft, x))
    c = np.cumsum(lerp(d_out, d_in, k))
    c = (c - c[0]) / (c[-1] - c[0])
    return lambda q: np.interp(q, x, c)


box = lambda fs: (B.uv[B.fuv[fs]].reshape(-1, 2).min(0), B.uv[B.fuv[fs]].reshape(-1, 2).max(0))
hl, hh = box(head_f)
WX, WY = warp_table((.405, .63), .58, hl[1], hh[1]), warp_table((.735, .975), .70, hl[0], hh[0])
CELLS = {'head': (.004, .004, .992, .738), 'hand': (.004, .752, .245, .244), 'neck': (.256, .752, .200, .244), 'mouth': (.464, .752, .112, .116)}
TEETH, TONGUE = (.464, .876, .112, .052), (.464, .938, .112, .050)
SKIN_EYE = {'L': (.588, .752, .200, .200), 'R': (.794, .752, .200, .200)}
BOX = {'hand': box(hand_f['L']), 'neck': box(neck_f), 'mouth': box(mouth_f)}
MIRROR = 1.124                                   # the right hand shares the picture of the left one


def skin_uv(uv, zone, right=False):
    if zone == 'head':
        q = np.stack([WX(uv[:, 1]), WY(uv[:, 0])], 1)
    else:
        if right:
            uv = np.stack([MIRROR - uv[:, 0], uv[:, 1]], 1)
        q = np.clip((uv - BOX[zone][0]) / (BOX[zone][1] - BOX[zone][0]), 0, 1)
    x, y, w, h = CELLS[zone]
    return q * [w, h] + [x, y]


HAIRLINE = (np.radians([0, 14, 28, 42, 56, 68, 78, 88, 100, 112, 128, 150, 180]), np.array([.064, .065, .067, .061, .048, .034, .020, .008, .000, -.024, -.050, -.070, -.076]))


def hair_height(p):
    """Height above the hairline (metres, negative = bare skin)."""
    az = np.arctan2(np.abs(p[..., 0]), p[..., 2] - HC[2])
    return p[..., 1] - EY - np.interp(az, *HAIRLINE)


skin_parts, skin_src = [], []


def boundary_of(p):
    """1 at vertices on the open border of a part (its seams count, too): they must stay where the neighbour ends."""
    _, inv = np.unique(np.round(p.pos, 6), axis=0, return_inverse=True)
    return boundary(inv.ravel()[p.tris], inv.max() + 1)[inv.ravel()].astype(float)


for name, fs, zone in (('head', head_f, 'head'), ('mouth', mouth_f, 'mouth'), ('neck', neck_f, 'neck'), ('handL', hand_f['L'], 'hand'), ('handR', hand_f['R'], 'hand')):
    p = Part.from_faces(name, 'skin', body.v, body.f[fs], B.fuv[fs], B.uv, w_body, normals=hv_all, morphs=DELTA if zone in ('head', 'mouth', 'neck') else None)
    mh_uv, p.uv = p.uv.copy(), skin_uv(p.uv, zone, name == 'handR')
    if name != 'handR':
        skin_src.append((zone, p.uv, p.tris, np.c_[p.pos, p.nrm, mh_uv]))                     # full mesh, for painting
    rim_ = boundary(body.f[fs], len(body.v))[p.src].astype(float)
    if zone == 'head':
        front = smoothstep(HC[2] - .01, HC[2] + .03, p.pos[:, 2]) * smoothstep(EY - .135, EY - .10, p.pos[:, 1]) * (1 - smoothstep(EY + .05, EY + .075, p.pos[:, 1]))
        front = np.maximum(front, .85 * (np.abs(p.pos[:, 0]) > .068) * (np.abs(p.pos[:, 1] - EY - .01) < .08))
        p = thin_open(p, 1 - (.55 if ULTRA else .88) * (1 - np.maximum(front, rim_)[p.tris].mean()), np.maximum(front, rim_), 1.0)
        if not ULTRA and len(p.tris) > 3470:
            f2 = smoothstep(HC[2] - .01, HC[2] + .03, p.pos[:, 2]) * smoothstep(EY - .135, EY - .10, p.pos[:, 1]) * (1 - smoothstep(EY + .04, EY + .07, p.pos[:, 1]))
            p = thin_open(p, 3470 / len(p.tris), np.maximum(np.maximum(f2 * .8, .75 * (np.abs(p.pos[:, 0]) > .070) * (np.abs(p.pos[:, 1] - EY - .01) < .08)), boundary_of(p)))
    else:
        p = mouth_lining(p, body, mouth_f, head_f, 1.0, ULTRA) if name == 'mouth' else decimate_part(p, {'neck': .30, 'hand': .19}[zone] * sg(2, 1), rim_)
    p.zone = name
    skin_parts.append(p)
skin_parts += mouth_parts(body, rig, mouth_f, head_f, DELTA, TEETH, TONGUE, fine=ULTRA, drops=(.0030, .0030), lift=.0055, hide=.0034)
EYES = {}
for s in 'LR':
    G, c, r, th = eyeball(body, s.lower(), *((11, 24) if ULTRA else (8, 14)))
    G = (G - c) @ rot_axis(V(1, 0, 0), math.radians(1.5)).T + c
    p = grid_part('eye' + s, 'skin', G, wrap=True, w=rig.one(G.shape[0] * G.shape[1], 'eye' + s), uv=eye_uv(th, G.shape[1]))
    if np.dot(p.nrm.mean(0), V(0, 0, 1)) < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    p.nrm = norm(p.pos - c)
    x, y, w, h = SKIN_EYE[s]
    p.uv = p.uv * [w, h] + [x, y]
    rig.J['eye' + s] = c
    EYES[s] = (c, r)
    skin_parts.append(p)
rig._place()
log('skin', {p.name: len(p.tris) for p in skin_parts})

# ---- hair: combed back flat, gathered behind the right ear, plaited over the shoulder ------------------------------------------
_c = body.v[body.f[head_f]].mean(1)
_ear_i, _ear_d = target('ears/l-ear-trans-up')
ear_l = _ear_i[np.linalg.norm(_ear_d, axis=1) > .8 * np.linalg.norm(_ear_d, axis=1).max()]
ear_l = ear_l[np.isin(ear_l, np.unique(body.f[bf]))]
EAR = (body.v[ear_l].min(0) + body.v[ear_l].max(0)) / 2
EAR0 = (_h0[ear_l].min(0) + _h0[ear_l].max(0)) / 2
log('ear', body.v[ear_l].min(0).round(3), body.v[ear_l].max(0).round(3), 'eye', EY.round(3), 'skull', HC.round(3))
hhf = hair_height(_c)
on_ear = np.isin(body.f[head_f], np.r_[EAR_V['l'], EAR_V['r']]).any(1)
_sm = smooth_mesh(_h0, body.f[bf], 3, .5)
SCALP = Surface(*compact(_sm, body.f[head_f[(_c[:, 1] > EY - .155) & ~on_ear]])[:2])             # the skull without the ears
scalp_f = head_f[(hhf > -.004) & ~on_ear]
scv, scf, _ = compact(body.v, body.f[scalp_f])


def comb(p, n, t):
    """Back from the forehead, round the skull and down to the knot behind the right ear; at the left the hair runs along the nape."""
    q = p - MID
    away = 1 - smoothstep(-.055, .055, q[2])
    back = norm(V(q[0] * .55, .16 * (1 - smoothstep(.02, .06, abs(q[0]))) - .30 * smoothstep(.040, .070, abs(q[0])), -1.0))
    to = norm(KNOT + V(.0, .004, -.006) - p)
    low = norm(V(-.9, -.34, -.45))                                            # left: down and round the nape
    d = lerp(back, norm(lerp(low, to, 1 - smoothstep(.0, .055, q[0]))), away)
    return norm(d)


r_ = np.random.default_rng(31)
tri = tri_faces(scf)
ar = np.linalg.norm(np.cross(scv[tri[:, 1]] - scv[tri[:, 0]], scv[tri[:, 2]] - scv[tri[:, 0]]), axis=1)
cand = tri[r_.choice(len(tri), 14000, p=ar / ar.sum())]
cand = np.einsum('ij,ijk->ik', r_.dirichlet((1, 1, 1), 14000), scv[cand])
hh_ = hair_height(cand)


def poisson(points, radius, limit=9999):
    out, P_ = [], np.empty((0, 3))
    for i, p_ in enumerate(points):
        if not len(P_) or ((P_ - p_) ** 2).sum(1).min() > radius * radius:
            out.append(i)
            P_ = np.vstack([P_, p_])
            if len(out) >= limit:
                break
    return np.array(out, int)


def at_ear(P_, ry=.024, rz=.013):
    """The ear and the root of its point stay free: the hair is tucked behind it."""
    return (np.abs(P_[..., 0]) > .058) & ((((P_[..., 1] - EAR0[1] + .012) / ry) ** 2 + ((P_[..., 2] - EAR0[2] - .010) / rz) ** 2) < 1)


clear_of_ear = lambda q: not any(at_ear(q['p'] + q['s'] * k).any() for k in (-.5, 0, .5))
HA = 2048 if ULTRA else 1024
LH = .62
LASH, BROW, PLAIT = (.0, .70, .30, .30), (.32, .66, .14, .15), (.48, .66, .30, .33)
_o = dict(width=(.75, 1.2), length=(.74, 1.0), root=.14)
LANES = {
    'dense0': dict(width=(.75, 1.2), cell=(0, 0, .125, LH), length=(.55, 1.0), root=.10, clumps=7, hairs=54, stray=10, tight=.35, spread=.9, wave=.015, drift=.12, depth=.3),
    'dense1': dict(width=(.75, 1.2), cell=(.125, 0, .125, LH), length=(.55, 1.0), root=.10, clumps=6, hairs=58, stray=10, tight=.42, spread=.9, wave=.02, drift=.16, depth=.3),
    'lock0': dict(_o, cell=(.25, 0, .125, LH), clumps=5, hairs=42, stray=10, tight=.55, spread=.80, wave=.03, drift=.3),
    'lock1': dict(_o, cell=(.375, 0, .125, LH), clumps=4, hairs=46, stray=10, tight=.62, spread=.76, wave=.035, drift=.35),
    'lock2': dict(_o, cell=(.5, 0, .125, LH), clumps=3, hairs=46, stray=12, tight=.68, spread=.68, wave=.05, drift=.4),
    'thin0': dict(cell=(.625, 0, .125, LH), clumps=5, hairs=7, stray=12, length=(.6, 1.0), tight=.6, spread=.8, wave=.05, drift=.6, width=(.6, 1.0), frizz=.02, root=.1),
    'thin1': dict(cell=(.75, 0, .125, LH), clumps=2, hairs=6, stray=8, length=(.6, 1.0), tight=.5, spread=.9, wave=.09, drift=.9, width=(.55, .9), frizz=.03),
    'baby': dict(cell=(.875, 0, .125, .30), clumps=0, hairs=0, stray=20, length=(.4, 1.0), wave=.08, drift=.35, width=(.5, .85), frizz=.01, root=.25),
    'brow': dict(cell=BROW, clumps=3, hairs=3, stray=6, length=(.5, 1.0), tight=.3, spread=.9, wave=.06, drift=.5, width=(.45, .8), frizz=.01, root=.3, depth=.2),
    'plait': dict(cell=PLAIT, clumps=9, hairs=60, stray=26, length=(1.0, 1.0), tight=.10, spread=1.0, wave=.012, drift=.06, width=(.42, .75), depth=.35, root=.0, edge=.02)}
grey_ = lambda R: .6 * np.clip(.10 + .5 * np.exp(-((np.abs(R[:, 0]) - .052) / .012) ** 2) * (R[:, 2] > HC[2] + .02), 0, 1) * r_.random(len(R))              # white threads, most at the temples


def layer(keep, radius, length, lift, width, lanes, depth, start=.003, **kw):
    """One layer of locks: which roots, how far apart, size, texture lanes."""
    i = np.nonzero(keep & (hh_ > start) & ~at_ear(cand, .018, .010))[0]
    i = i[poisson(cand[i], radius * sg(1.27, 1.50))]
    n = len(i)
    away = np.linalg.norm(cand[i] - KNOT, axis=1)
    L = np.minimum(length * r_.uniform(.85, 1.15, n), away * 1.05 + .010)                       # nobody combs past the knot
    H = lift * r_.uniform(.5, 1.2, n) * (.5 + .5 * smoothstep(EY + .03, EY + .08, cand[i, 1])) * smoothstep(.015, .07, away)
    W = width * r_.uniform(.85, 1.15, n) * sg(1.12, 1.32) * lerp(.45, 1, smoothstep(.004, .034, hh_[i])) * lerp(.7, 1, smoothstep(.02, .08, away))
    c = grow_locks(SCALP, cand[i], comb, L, H, W, layer=np.clip(depth + r_.normal(0, .05, n), 0, 1), rng_=r_, grey=grey_(cand[i]), free=1.0, **kw)
    rc = [lane_rect(LANES[lanes[int(r_.integers(len(lanes)))]]['cell'], r_) for _ in c]
    ok = [clear_of_ear(q) for q in c]
    return [q for q, o in zip(c, ok) if o], [q for q, o in zip(rc, ok) if o]


any_ = np.ones(len(cand), bool)
LAYERS = [
    (layer(any_, .0115, .085, .0018, .028, ('dense0', 'dense1'), .12, .009, segs=sg(4, 3), roll=.03, stand=.15), 2),
    (layer(any_, .0135, .125, .0038, .023, ('dense1', 'lock0', 'lock1'), .45, .007, segs=sg(7, 5), roll=.05, noise=.03, taper=.45, stand=.25), sg(3, 2)),
    (layer(any_, .0150, .150, .0060, .021, ('lock0', 'lock1', 'lock2'), .75, .006, segs=sg(8, 5), roll=.06, noise=.05, taper=.5, stand=.3), sg(3, 2)),
    (layer(any_, sg(.0185, .0215), .155, .0078, .020, ('thin0', 'lock2'), .95, .005, segs=sg(8, 5), roll=.10, noise=.08, taper=.5, stand=.3), 2)]
if ULTRA:
    LAYERS.append((layer(any_, .0210, .125, .0105, .021, ('thin1', 'thin0'), 1.0, .004, segs=6, roll=.16, noise=.16, taper=.4, stand=.35), 2))
i_ = np.nonzero((hh_ > -.003) & (hh_ < .007) & ~at_ear(cand, .018, .010))[0]
i_ = i_[poisson(cand[i_], sg(.0042, .0068))]
c_ = [q for q in grow_locks(SCALP, cand[i_], comb, r_.uniform(.016, .034, len(i_)), r_.uniform(.0006, .0025, len(i_)), .012, layer=.8, segs=sg(4, 3), rng_=r_, roll=.12, stand=.18, noise=.22, grey=grey_(cand[i_])) if clear_of_ear(q)]
for q in c_:
    q['from'] = .35
wisp = []
for sd_, a_, L_, k_ in ((1, .058, .150, 1.0), (1, .061, .105, .7), (-1, .058, .120, 1.0), (-1, .061, .085, .7), (1, .045, .062, .5)):          # loose strands in front of the ears
    y_ = EY + np.interp(a_, [.045, .058, .061], [.062, .040, .030])
    s0 = hull_all.out(V(0, y_, EAR0[2] + .040 - (y_ - EY) * .2), V(sd_, 0, 0))
    pts = catmull([s0, s0 + V(sd_ * .007, -.010, .006), s0 + V(sd_ * .010, -L_ * .40, .010), s0 + V(sd_ * .007, -L_ * .75, .012), s0 + V(sd_ * .003, -L_, .018)], sg(10, 7))
    pts = hull_all.push_out(pts, .004)
    nn_ = norm((pts - HC) * [1, .3, 1])
    wisp.append(dict(p=pts, s=norm(np.cross(nn_, norm(np.gradient(pts, axis=0)))) * .013 * k_, n=nn_, layer=.95, id=float(r_.random()), grey=.25))
LAYERS.insert(2, ((c_ + wisp, [lane_rect(LANES['baby']['cell'], r_) for _ in c_] + [lane_rect(LANES['thin1']['cell'], r_) for _ in wisp]), 2))
w_head = rig.one(1, 'head')
hair_layers = [hair_cards(f'cards{k}', 'hair', c, rc, w_head, cols=n_, bow=.10) for k, ((c, rc), n_) in enumerate(LAYERS)]


def zopf_weights(s):
    """Weights along the braid: head at the root, then its three joints (the first belongs to the head, the others to the chest)."""
    k = np.interp(s, [0, ZOPF_S[0], (ZOPF_S[0] + ZOPF_S[1]) / 2 + .02, (ZOPF_S[1] + ZOPF_S[2]) / 2 + .03, BRAID_L], [0, .6, 1.5, 2.5, 3.0])
    i = np.clip(np.floor(k), 0, 2).astype(int)
    f = k - i
    w = np.zeros((len(s), len(rig.names)), np.float32)
    ix = [rig.names.index(n) for n in ('head', 'zopfO1', 'zopf1', 'zopf2')]
    np.add.at(w, (np.arange(len(s)), np.array(ix)[i]), 1 - f)
    np.add.at(w, (np.arange(len(s)), np.array(ix)[np.minimum(i + 1, 3)]), f)
    return w


def braid_frame(s, over=None):
    """Axis, sideways and outward direction of the braid at arc length s."""
    p, d = braid_at(s), norm(braid_at(min(s + .004, BRAID_L)) - braid_at(max(s - .004, 0)))
    _, n = BRAID_ON.near(p)
    side = norm(np.cross(d, n))
    return p, d, side, np.cross(side, d)


BR_R = lambda s: np.interp(s, [0, .02, .07, .22, BRAID_L - .055, BRAID_L - .03], [.0205, .0195, .0208, .0195, .0150, .0105])         # half width of the braid


def build_braid(over):
    """Three strands that swing past each other; every half turn is a leaf-shaped tube of its own with one stretch of the plait lane."""
    global BRAID_ON
    BRAID_ON = over
    pitch, end = .0620, BRAID_L - .034
    out, seg, rows = [], sg(8, 6), sg(8, 5)
    x0, y0, w0, h0 = PLAIT
    for k in range(3):
        ph = 2 * math.pi * k / 3
        s0 = -.012 - pitch * k / 3
        i = 0
        while s0 + i * pitch / 2 < end:
            a, b = s0 + i * pitch / 2 - .004, s0 + (i + 1) * pitch / 2 + .010                        # overlaps the next one, the seam lies under the crossing strand
            G, H, S = [], [], []
            for r in range(rows):
                t = r / (rows - 1)
                s = lerp(a, b, t)
                R = float(BR_R(max(s, 0)))
                p, d, side, up = braid_frame(np.clip(s, 0, BRAID_L))
                an = 2 * math.pi * s / pitch + ph
                x, z = math.sin(an) * .60 * R, math.sin(2 * an) * .36 * R
                c = p + side * x + up * z
                dc = norm(d + side * math.cos(an) * .60 * R * 2 * math.pi / pitch + up * math.cos(2 * an) * .72 * R * 2 * math.pi / pitch)
                wide = norm(np.cross(up, dc))
                hi = np.cross(dc, wide)
                k_ = math.sin(math.pi * np.clip(t * .92 + .04, 0, 1)) ** .45
                G.append([c + wide * math.cos(x_) * R * .56 * k_ + hi * math.sin(x_) * R * .46 * k_ for x_ in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
                H.append([[.35 + .3 * t, .55 + .45 * math.sin(x_) * (1 if z > -1 else 1), 0, 0] for x_ in np.linspace(0, 2 * math.pi, seg + 1)])
                S.append(np.full(seg, max(s, 0)))
            G = np.array(G)
            u0, wu = .14 * k + r_.uniform(0, .02), .66
            uu, vv = np.meshgrid(np.linspace(0, 1, seg + 1), np.linspace(.03, .97, rows))
            uu = 1 - np.abs(2 * uu - 1)                                                             # there and back again: no seam at the side
            uv = np.stack([x0 + w0 * (u0 + wu * uu * .98 + .01), y0 + h0 * vv], -1)
            p_ = grid_part('plait', 'hair', G, wrap=True, w=zopf_weights(np.concatenate(S)), uv=uv)
            if np.einsum('ij,ij->', p_.nrm, p_.pos - np.repeat(G.mean(1), seg + 1, 0)) < 0:
                p_.tris, p_.nrm = p_.tris[:, ::-1], -p_.nrm
            hh = np.array(H).reshape(-1, 4)
            hh[:, 2], hh[:, 3] = [.30, .52, .70][k] + r_.normal(0, .03), .10 + .06 * k
            q = p_.pos - np.array([braid_at(s) for s in np.repeat(np.concatenate([[max(x_[0], 0)] for x_ in S]), seg + 1)])
            hh[:, 1] = np.clip(.30 + .75 * np.linalg.norm(q, axis=1) / float(BR_R(max((a + b) / 2, 0))), 0, 1)
            p_.hair = hh
            out.append(p_)
            i += 1
    # the end below the last ring: a loose tuft
    p, d, side, up = braid_frame(BRAID_L - .034)
    c, rc = [], []
    for k in range(sg(14, 9)):
        a = r_.uniform(0, 2 * math.pi)
        o = side * math.cos(a) + up * math.sin(a)
        L_ = r_.uniform(.055, .085)
        pts = catmull([p - d * .010 + o * .004, p + d * L_ * .35 + o * .0095, p + d * L_ * .7 + o * .009 + V(0, -.004, 0), p + d * L_ + o * r_.uniform(.001, .008) + V(0, -.008, 0)], sg(6, 4))
        c.append(dict(p=pts, s=norm(np.cross(o, d))[None] * .0125 * np.array([.8, 1, .9, .5, .3, .2])[np.linspace(0, 4, len(pts)).astype(int)][:, None], n=np.tile(o, (len(pts), 1)), layer=.8, id=float(r_.random()), grey=.15, **{'from': .3}))
        rc.append(lane_rect(LANES[('lock1', 'lock2', 'thin0')[k % 3]]['cell'], r_, part=(.45, 1)))
    t_ = hair_cards('tuft', 'hair', c, rc, rig.one(1, 'zopf2'), cols=2)
    return Part.join('braid', 'hair', out + [t_])


log('hair layers', [len(p_.tris) for p_ in hair_layers])
SKINS = Surface(body.v, body.f[head_f])
HV = np.unique(body.f[head_f])
brow_m, lash_m = body.fit('eyebrows_eyebrow006'), body.fit('eyelashes_eyelashes01')


def on_face(p):
    """Morphs of the face for things that grow on it."""
    i, d_ = nearest(p.pos, body.v[HV], 3)
    k = 1 / (d_ + 1e-4)
    k = k / k.sum(1, keepdims=True)
    p.morphs = {n_: np.einsum('ij,ijk->ik', k, d[HV][i]) for n_, d in DELTA.items()}
    return p


def face_proxy(name, m, pack, cell):
    mo = {k: body.fit(pack, body.v + d).v - m.v for k, d in DELTA.items()}
    lo, hi = m.uv[m.fuv].reshape(-1, 2).min(0), m.uv[m.fuv].reshape(-1, 2).max(0)
    p = Part.from_faces(name, 'hair', m.v, m.f, m.fuv, (m.uv - lo) / (hi - lo) * [cell[2], cell[3]] + [cell[0], cell[1]], rig.one(len(m.v), 'head'), morphs=mo)
    p.src_box = (lo, hi)
    return p


keep = lash_m.uv[lash_m.fuv].mean(1)[:, 1] < .5            # upper lashes only
lash_m.f, lash_m.fuv = lash_m.f[keep], lash_m.fuv[keep]
lashes = face_proxy('lashes', lash_m, 'eyelashes_eyelashes01', LASH)


def brow_line(sd):
    b_v = brow_m.v[np.sign(brow_m.v[:, 0]) == sd]
    lo_x, hi_x = np.abs(b_v[:, 0]).min(), np.abs(b_v[:, 0]).max()
    xs_ = np.linspace(lo_x, hi_x, 9)
    return lo_x, hi_x, xs_, np.array([np.mean(b_v[np.argsort(np.abs(np.abs(b_v[:, 0]) - x_))[:6], 1]) for x_ in xs_])


def brow_cards():
    """Fine short tufts along the arch of the brow."""
    locks, rc = [], []
    for sd in (1, -1):
        lo_x, hi_x, xs_, mid_y = brow_line(sd)
        n = sg(16, 11)
        for row in range(2):
            for k in range(n):
                u = (k + r_.uniform(-.3, .3) + .5) / n
                if u > .90 or (row == 0 and (u > .66 or u < .08)):
                    continue
                x = lerp(lo_x, hi_x, u)
                hgt = np.interp(u, [0, .3, .7, 1], [.0024, .0026, .0018, .0007])
                y = np.interp(x, xs_, mid_y) + hgt * lerp(-1.3, .8, (row + .5) / 2) - .0006
                p0 = SKINS.out(V(sd * x, y, HC[2]), V(sd * x * 1.5, 0, 1))
                a = lerp(1.15, .10, smoothstep(0, .5, u)) + r_.normal(0, .10) - .28 * row / 2
                L_ = np.interp(u, [0, .25, .8, 1], [.0072, .0092, .0085, .005]) * r_.uniform(.85, 1.15)
                pts, nn_ = [], []
                for t in np.linspace(0, 1, 4):
                    q, n0 = SKINS.near(p0 + V(sd * math.cos(a), math.sin(a), 0) * L_ * t)
                    pts.append(q + n0 * (.0002 + .0013 * math.sin(t * 2.2)))
                    nn_.append(n0)
                pts, nn_ = np.array(pts), np.array(nn_)
                locks.append(dict(p=pts, s=norm(np.cross(nn_, norm(np.gradient(pts, axis=0)))) * .0056 * np.interp(u, [0, .15, .85, 1], [.75, 1, .9, .6]), n=nn_, **{'from': .4}, layer=.75, id=float(r_.random()), grey=float(r_.random() < .1) * .3))
                rc.append(lane_rect(BROW, r_, pad=.002))
    return on_face(hair_cards('brows', 'hair', locks, rc, w_head, cols=2))


lashes.hair = np.tile([.9, .6, .5, 0.0], (len(lashes.pos), 1))
brows = brow_cards()


def join_hair():
    """The parts of the hair in the order in which far away tiers leave them out."""
    global hair_parts, HAIR_STEPS, hair_all
    hair_parts = [Part.join('fix', 'hair', [lashes, brows, braid, hair_layers[0], hair_layers[1]])] + hair_layers[2:]
    HAIR_STEPS = np.cumsum([len(p_.tris) for p_ in hair_parts]).tolist()
    hair_all = Part.join('cards', 'hair', hair_layers + [braid])


if 'face' in sys.argv:
    braid = lay_braid(hull_all)
    join_hair()


def paint_hair():
    """Real strands in ash and sage; the lashes come from the lash picture, the plait lane is closed."""
    m = cached('sylwen_hair', [json.dumps(LANES, sort_keys=True), 'a'], lambda: hair_lanes(LANES, 2048, 32))
    c_, s_ = hair_paint(m, [(.60, (.160, .162, .116), (.410, .412, .310)), (.28, (.230, .230, .170), (.520, .515, .405)), (.12, (.36, .355, .30), (.64, .63, .55))], HA, root=.62, deep=.62)
    x0, y0, w, h = [int(round(q * HA)) for q in PLAIT]
    c_[y0:y0 + h, x0:x0 + w, 3] = 1
    x0, y0, w, h = [int(round(q * HA)) for q in LASH]
    uu, vv = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    lo, hi = lashes.src_box
    a_ = blur(load_img(PACKS + '/textures/eyelashes_eyelashes01.png', None, 'RGBA')[..., 3], .8)
    a_ = sample(a_[..., None], lerp(lo[0], hi[0], uu), lerp(lo[1], hi[1], vv))[..., 0]
    c_[y0:y0 + h, x0:x0 + w] = np.concatenate([np.broadcast_to(np.array([.045, .038, .028]), (h, w, 3)), np.clip(a_ * 1.05, 0, 1)[..., None]], -1)
    s_[y0:y0 + h, x0:x0 + w] = (.5, 1, .5)
    x0, y0, w, h = [int(round(q * HA)) for q in BROW]                          # the brows are darker than the hair
    c_[y0:y0 + h, x0:x0 + w, :3] *= np.array([.50, .47, .42])
    return c_.astype(np.float32), s_.astype(np.float32)


SKIN = PACKS + '/textures/skin_'


def paint_skin(size, ao=None):
    """Head, neck, hands, mouth and eyes in one atlas: photographs of several women mixed and graded to one brown, own pores, lines, warmth."""
    from PIL import ImageDraw
    A, M, Zn = np.zeros((size, size, 8), np.float32), np.zeros((size, size), bool), np.zeros((size, size), np.int8)
    names_ = [q[0] for q in skin_src]
    for k, (name, uv_, tr_, at_) in enumerate(skin_src):
        a_, m = rasterize(uv_, tr_, size, at_)
        A[m], M[m], Zn[m] = a_[m], True, k + 1
    p, n, mu, mv = A[..., :3], A[..., 3:6], A[..., 6], A[..., 7]
    get = lambda f: sample(load_img(SKIN + f), mu, mv)
    zone = lambda z: Zn == names_.index(z) + 1
    head, neck, hand = zone('head'), zone('neck'), zone('hand')
    fs = size / 2048
    # every photograph relative to its own mean, so that only its pattern counts
    rel = lambda a: a / np.maximum(a[M & ~zone('mouth')].mean(0), 1e-3)
    afr, asi, old, cau = (rel(get(f)) for f in ('middleage_african_female_bare.jpg', 'middleage_asian_female_bare.jpg', 'old_asian_female_bare.jpg', 'middleage_caucasian_female_bare.jpg'))
    mix = np.clip(afr, .45, 1.8) ** .75 * .38 + np.clip(asi, .5, 1.6) ** 1.25 * .32 + np.clip(old, .5, 1.6) * .30
    for z, k in (('head', 1), ('neck', .5), ('hand', .8)):
        q_ = zone(z)
        mix[q_] = lerp(1.0, mix[q_] / mix[q_].mean(0), k)
    BROWN = np.array([.505, .345, .245])
    col = mix * BROWN
    fy, fx, fz = p[..., 1] - EY, p[..., 0], p[..., 2] - HC[2]
    yx = np.argwhere(head & (np.abs(fy) < .01) & (fz > .05))
    XS = 1 if np.corrcoef(yx[:, 1], fx[yx[:, 0], yx[:, 1]])[0, 1] > 0 else -1
    g = lambda cx_, cy_, cz_, r: np.exp(-(((fx - cx_) ** 2 + (fy - cy_) ** 2 + (fz - cz_) ** 2) / r ** 2))
    nose_z = p[head][:, 2].max() - HC[2]
    q = p.reshape(-1, 3)
    n1, n2, n3 = (fbm(q * f_, o_, s_).reshape(size, size) for f_, o_, s_ in ((26, 4, 3), (95, 3, 7), (420, 2, 9)))
    col *= (1 + (n1 - .5) * .16)[..., None]
    col *= 1 + (n2 - .5)[..., None] * np.array([.08, .11, .12])
    col *= 1 + (n3 - .5)[..., None] * .05
    # fine contrast of the photographs: lines under the eyes, at the mouth
    lum = luminance(push_pull(np.clip(old, 0, 2) * .4, M))
    lines = np.clip(blur(lum, 8 * fs) - blur(lum, 2.0 * fs), -.03, .10)
    lum = luminance(push_pull(np.clip(asi, 0, 2) * .4, M))
    lines2 = np.clip(blur(lum, 7 * fs) - blur(lum, 1.8 * fs), -.03, .10)
    ears = head * smoothstep(.066, .080, np.abs(fx)) * smoothstep(-.05, -.03, fy) * (fz < .035)
    warm = np.clip(.40 * g(0, -.045, nose_z, .022) + .42 * (g(.046, -.040, .064, .028) + g(-.046, -.040, .064, .028)) + .45 * ears + .14 * g(0, -.10, .08, .025), 0, 1) * head
    col = lerp(col, col * np.array([1.05, .84, .78]), warm[..., None])
    # freckles of someone who has lived outdoors for two hundred years, across nose and cheeks
    fr = fbm(q * 210 + 3, 2, 23).reshape(size, size)
    band = head * np.clip(g(.030, -.028, .078, .030) + g(-.030, -.028, .078, .030) + .8 * g(0, -.022, nose_z, .022) + .35 * g(0, .045, .085, .040), 0, 1)
    col = lerp(col, col * np.array([.66, .56, .50]), (smoothstep(.60, .70, fr) * band * .60)[..., None])
    ex = abs(EYES['L'][0][0])
    tired = np.clip(np.exp(-(((np.abs(fx) - ex + .004) / .017) ** 2 + ((fy + .0165) / .0080) ** 2)) + .55 * np.exp(-(((np.abs(fx) - ex + .014) / .008) ** 2 + ((fy + .004) / .012) ** 2)), 0, 1) * head * (fz > .05)
    col = lerp(col, col * np.array([.74, .66, .72]), (tired * .62)[..., None])
    lidk = np.exp(-(((np.abs(fx) - ex) / .018) ** 2 + ((fy - .009) / .0070) ** 2)) * head * (fz > .05)
    col = lerp(col, col * np.array([.80, .70, .68]), (lidk * .55)[..., None])
    # lips from the pattern of the photographs: dull rose brown
    a_ = get('middleage_asian_female_bare.jpg')
    lips = head * smoothstep(.015, .085, (a_[..., 0] - a_[..., 1]) - .175) * np.exp(-((fx / .032) ** 4 + ((fy + .074) / .016) ** 4))
    col = lerp(col, np.array([.470, .262, .222]) * (.88 + .42 * (n2[..., None] - .3)), (lips * .74)[..., None])
    # shadow of the hair at its edge
    hh2 = np.where(head, hair_height(p), -1)
    earm = ears > .4
    sc_ = (1 - earm) * np.clip(smoothstep(-.006, .020, hh2 + (n2 - .5) * .016), 0, 1)
    st_, cover_ = comb_paint(p, smoothstep(.12, .75, sc_) * M, fs)
    strand = lerp(np.array([.185, .185, .132]), np.array([.410, .408, .300]), st_[..., None])
    root_ = np.maximum(cover_ * .9, smoothstep(.50, 1.0, sc_))
    col = lerp(col, strand, (root_ * .92)[..., None])
    # brows: painted hairs under the cards
    im = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(im)
    rr = np.random.default_rng(3)
    for sd in (1, -1):
        lo_x, hi_x, xs_, mid_y = brow_line(sd)
        near = head & (np.sign(fx) == sd) & (np.abs(fx) > lo_x) & (np.abs(fx) < hi_x) & (fz > .03)
        tt = np.interp(np.abs(fx), xs_, np.linspace(0, 1, 9))
        off_ = (p[..., 1] - np.interp(np.abs(fx), xs_, mid_y)) / np.interp(tt, [0, .3, .7, 1], [.0024, .0027, .0020, .0009])
        dens = np.where(near, np.exp(-(off_ ** 2) * 1.1), 0) * np.interp(tt, [0, .12, .8, 1], [.25, 1, .9, .3])
        ys, xs = np.nonzero(dens > .1)
        for i in rr.choice(len(ys), int(2300 * fs ** 2)):
            if rr.random() > dens[ys[i], xs[i]]:
                continue
            u_, o_v = tt[ys[i], xs[i]], off_[ys[i], xs[i]]
            a_ = lerp(-1.15, -.10, min(u_ * 1.6, 1)) + .35 * o_v + rr.normal(0, .14)
            L_ = rr.uniform(8, 17) * fs
            d.line([xs[i], ys[i], xs[i] + sd * XS * math.cos(a_) * L_, ys[i] + math.sin(a_) * L_], fill=int(rr.uniform(80, 220)), width=1)
    browp = blur(np.asarray(im, np.float32) / 255, .5)
    col = lerp(col, np.array([.165, .140, .092]), np.clip(browp * .95, 0, .66)[..., None])
    col *= (1 - np.clip(lines * 1.6 + lines2 * .5, -.07, .32) * np.where(sc_ > .5, 0, 1) * np.where(neck, .12, 1))[..., None]
    pores = np.random.default_rng(8).random((size, size)).astype(np.float32)
    pores = np.clip(blur((pores > .974).astype(np.float32), 1.0 * fs) * 9, 0, 1)
    cheek = np.clip(g(.035, -.035, .075, .035) + g(-.035, -.035, .075, .035) + 1.2 * g(0, -.04, nose_z, .03) + .5 * g(0, .04, .085, .05), .22, 1)
    col *= (1 - pores * .08 * cheek)[..., None]
    # an old thin scar through the left brow
    sx, sy = (fx - .036) * .30 + (fy - .024) * .95, -(fx - .036) * .95 + (fy - .024) * .30 + .0008 * np.sin(fy * 500)
    scar = head * (fz > .02) * np.exp(-(sy / .0008) ** 2) * (1 - smoothstep(.010, .016, np.abs(sx)))
    col = lerp(col, np.array([.70, .50, .38]), (scar * .55)[..., None])
    # palms lighter, knuckles darker, dirt of the woods
    wrist = J['handL']
    pal = hand * smoothstep(.1, .7, n @ body.palm_normal('l'))
    col = lerp(col, col * np.array([1.22, 1.20, 1.18]), (pal * .6)[..., None])
    dirt = smoothstep(.55, .78, fbm(q * 17 + 5, 4, 21).reshape(size, size))
    dirt = np.where(hand, dirt * .9 + .10, dirt * .35 * (1 - lips))
    col = lerp(col, col * np.array([.66, .62, .55]), np.clip(dirt * .5, 0, 1)[..., None])
    h = -np.clip(lines, 0, .08) * .0026 - np.clip(lines2, 0, .08) * .0011 - pores * .00007 * cheek + (n3 - .5) * .00003 + (n2 - .5) * .00003 + scar * .00030
    h = np.where(M, h, 0) * np.where(neck, .25, 1)
    dpx = np.linalg.norm(np.roll(p, -1, 1) - np.roll(p, 1, 1), axis=-1) / 2
    dpy = np.linalg.norm(np.roll(p, -1, 0) - np.roll(p, 1, 0), axis=-1) / 2
    ok = M & np.roll(M, 1, 0) & np.roll(M, -1, 0) & np.roll(M, 1, 1) & np.roll(M, -1, 1)
    dpx, dpy = np.where(ok, dpx, 1e-3), np.where(ok, dpy, 1e-3)
    tx = np.clip(blur(push_pull(np.sqrt(dpx * dpy)[..., None], ok)[..., 0], 4), 5e-5, 1e-2)
    nor = height_to_normal(push_pull(h[..., None], M)[..., 0], tx, 1.0)
    tz = np.clip(.8 * g(0, -.04, nose_z, .024) + .65 * g(0, .045, .088, .045) + .45 * (g(.040, -.022, .074, .020) + g(-.040, -.022, .074, .020)) + .5 * tired, 0, 1)
    rough = .70 - .12 * tz * head + (n2 - .5) * .12 + pores * .10 + dirt * .10 - lips * .10 + sc_ * .2 + hand * .03
    occ = np.ones((size, size), np.float32) if ao is None else ao.copy()
    es = int(round(SKIN_EYE['L'][2] * size))
    for k, s in enumerate('LR'):
        ec, er = paint_eye(es, ((.80, .52, .16), (.47, .255, .065)), iris_r=.47, seed=5 + k, tired=.45)
        x_, y_ = int(round(SKIN_EYE[s][0] * size)), int(round(SKIN_EYE[s][1] * size))
        sl = np.s_[y_:y_ + es, x_:x_ + es]
        col[sl], rough[sl], nor[sl], M[sl] = ec, er, (.5, .5, 1), True
        occ[sl] = np.maximum(occ[sl], .78)
    for sl, c_ in paint_mouth(size, TEETH, TONGUE, gum=(.36, .16, .14)):
        col[sl], rough[sl], nor[sl], M[sl], occ[sl] = c_, np.where(c_.max(-1) < .21, .95, .38), (.5, .5, 1), True, .55
    mo = zone('mouth')
    occ = np.where(sc_ > .5, np.maximum(occ, .62), occ)
    occ = np.maximum(occ, .80 * smoothstep(-.030, -.004, hh2) * (1 - earm))                        # no red glow of folds along the hairline
    rough[mo], occ[mo] = .55, .35
    col[mo] = (get('middleage_caucasian_male_bare.jpg') * np.array([.20, .095, .085]))[mo]
    col = push_pull(np.clip(col, 0, 1), M)
    orm = push_pull(np.stack([occ, np.clip(rough, .04, .95), np.zeros_like(occ)], -1), M)
    return col, nor, orm


def comb_paint(p, dens, k):
    """Short hairs of the scalp painted along the combing: p = position per texel, dens 0..1 -> (tone, cover)."""
    from PIL import Image, ImageDraw
    size = p.shape[0]
    im, cv = Image.new('L', (size * 2, size * 2), 0), Image.new('L', (size * 2, size * 2), 0)
    di, dc = ImageDraw.Draw(im), ImageDraw.Draw(cv)
    px, py = (np.roll(p, -1, 1) - np.roll(p, 1, 1)) / 2, (np.roll(p, -1, 0) - np.roll(p, 1, 0)) / 2
    ys, xs = np.nonzero(dens > .02)
    rr = np.random.default_rng(12)
    for i in rr.choice(len(ys), int(42000 * k)):
        y, x = ys[i], xs[i]
        if rr.random() > dens[y, x]:
            continue
        a, b = px[y, x], py[y, x]
        if max(np.abs(a).max(), np.abs(b).max()) > .004:
            continue                                    # seam of the atlas
        d = comb(p[y, x].astype(float), None, 0) * rr.uniform(.004, .010) * (.35 + .65 * dens[y, x])
        aa, bb, ab = a @ a, b @ b, a @ b
        det = aa * bb - ab * ab + 1e-18
        u, v = (bb * (a @ d) - ab * (b @ d)) / det, (aa * (b @ d) - ab * (a @ d)) / det
        t = rr.normal(0, .16)
        u, v = u - v * t, v + u * t
        if math.hypot(u, v) > 60 * k:
            continue
        line = [2 * x, 2 * y, 2 * (x + u), 2 * (y + v)]
        di.line(line, fill=int(rr.uniform(20, 255)), width=2)
        dc.line(line, fill=int(rr.uniform(150, 255)), width=2)
    half = lambda m: np.asarray(m.resize((size, size), Image.BOX), np.float32) / 255
    return half(im), half(cv)


def uv_metres(p):
    """Metres per unit of the UV layout, for the tiling detail of realMaterials.js."""
    a, b, c = (p.pos[p.tris[:, i]] for i in range(3))
    u, v, w = (p.uv[p.tris[:, i]] for i in range(3))
    s3, s2 = np.linalg.norm(np.cross(b - a, c - a), axis=1).sum(), np.abs((v - u)[:, 0] * (w - u)[:, 1] - (v - u)[:, 1] * (w - u)[:, 0]).sum()
    return round(float(math.sqrt(s3 / s2)), 4)


OWN = open(__file__).read()
SKIN_CODE = OWN.split('def paint_skin')[1].split('def uv_metres')[0]
_ul = {} if ULTRA else {'ultra': RICH}
SKIN_EXTRA = {'metres': uv_metres(skin_parts[0]), 'eyes': [list(SKIN_EYE[s]) for s in 'LR'], 'eyeAt': [[round(float(q), 5) for q in (*EYES[s][0], EYES[s][1])] for s in 'LR'], **_ul}
HAIR_MAT = lambda c_, s_: dict(color=c_, normal=s_, roughness=.62, alphaMode='MASK', alphaCutoff=.40, doubleSided=True, quality=86, normalQuality=84, extras={'hair': 2, 'layers': HAIR_STEPS, 'brow': list(BROW), **_ul})

if 'face' in sys.argv:                           # quick look at the head alone
    sk_ = cached('sylwen_face_skin', [SKIN_CODE, skin_src[0][1], body.v], lambda: dict(zip('cno', paint_skin(2048))))
    hc_, hn_ = paint_hair()
    save_img(sk_['c'], TMP + 'tex_skin.jpg')
    save_img(hc_, TMP + 'tex_hair.png')
    write_glb(TMP + 'head.glb', rig, [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts)],
              {'skin': dict(color=sk_['c'], normal=sk_['n'], orm=sk_['o'], metallic=0, extras=SKIN_EXTRA), 'hair': HAIR_MAT(hc_, hn_)})
    sys.exit()


# ==== clothes =======================================================================================================================
sg = lambda a, b: b                              # clothes and gear are the same in both files
Y_BOOT = KNEE - .030                             # top of the boots
Y_HEM = KNEE + .015                              # hem of the split skirt
Y_V = Y_NECK - .150                              # lowest point of the neckline
CLOTHMAT, GEARMAT = 'cloth_ranger', 'leather_wood'
tights = B.faces_of('helper-tights')
tc = body.v[body.f[tights]].mean(1)
tv, tf, _ = compact(body.v, body.f[tights])
tn = vertex_normals(tv, tf)
hull = Surface(tv, tf)
BODY_S = Surface(body.v, body.f[bf])
parts = {}
LAZY = []                                        # patches whose weights need joints that come later


def add(name, material, grid, w, wrap=False, flip=False, **attr):
    """Register a grid patch; w = weights per grid point (or a bone name). The normalised grid position is kept for painting."""
    nr, nc = grid.shape[:2]
    if isinstance(w, str):
        w = rig.one(nr * nc, w)
    p = grid_part(name, material, grid, wrap, flip, w)
    q_ = p.pos[p.tris] - p.pos.mean(0)
    if attr.pop('check', True) and np.einsum('ij,ij', np.cross(q_[:, 0], q_[:, 1]), q_[:, 2]) < 0:          # negative volume = inside out
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    uv = grid_uv(grid, wrap).reshape(-1, 2)
    p.size = np.array([1e3 if wrap else uv[:, 0].max(), uv[:, 1].max()])
    p.param = p.uv / uv.max(0)
    p.edge = np.zeros(len(p.pos))
    for k, x in attr.items():
        setattr(p, k, x)
    parts[name] = p
    return p


def ring_dirs(n, a0=0.0, a1=2 * math.pi, end=False):
    a = np.linspace(a0, a1, n, endpoint=end)
    return a, np.stack([np.sin(a), np.zeros(n), np.cos(a)], 1)      # 0 = front, positive towards the left side (+X)


def cord(pts, nrm, r, seg=4, closed=False, flat=1.0):
    """Round cord along a line -> grid (points, seg)."""
    pts, nrm = np.asarray(pts), norm(nrm)
    tg = norm(np.roll(pts, -1, 0) - np.roll(pts, 1, 0)) if closed else norm(np.gradient(pts, axis=0))
    sd = norm(np.cross(tg, nrm))
    G = np.array([pts + sd * math.cos(x) * r + nrm * math.sin(x) * r * flat for x in np.linspace(0, 2 * math.pi, seg, endpoint=False) + math.pi / seg]).transpose(1, 0, 2)
    return np.concatenate([G, G[:1]]) if closed else G


soft = lambda r: np.convolve(np.r_[r[-2:], r, r[:2]], [.1, .2, .4, .2, .1], 'valid')


def neckline(p):
    """Signed distance to the open collar of the shirt, positive inside the opening (front only)."""
    y = p[..., 1]
    half = np.interp(y, [Y_V, Y_V + .06, Y_NECK - .02, Y_NECK + .05], [0, .030, .070, .085])
    return np.where((p[..., 2] > .0) & (y > Y_V), (half - np.abs(p[..., 0])) * .85, np.where(p[..., 2] > 0, -.05, y - (Y_NECK - .004)))


def armhole(p, s, back=.030):
    """Signed distance to the armhole seam of the vest, positive towards the arm."""
    g_ = 1 if s == 'L' else -1
    return (p - J['upperArm' + s]) @ norm(norm(J['foreArm' + s] - J['upperArm' + s]) * .40 + V(g_ * .80, .10, 0)) + back


def on_arm(p, s, r=.085, t0=.30):
    t, ax = arm_param(p, s)
    return (np.sign(p[:, 0]) == (1 if s == 'L' else -1)) & (t > t0) & (np.linalg.norm(p - ax, axis=1) < r)


arm_cut = lambda p, s, k=.026: -k * np.logaddexp(-armhole(p, s) / k, -(p[..., 1] - (Y_NECK - .235)) / k)


# ---- shirt: linen, full sleeves that run into the bracers ----------------------------------------------------------------------------
def build_shirt():
    hand = np.zeros(len(tc), bool)
    for s, g_ in SIDES:
        hand |= (arm_param(tc, s)[0] > 1.92) & (np.sign(tc[:, 0]) == g_)
    v, f, used = compact(body.v, body.f[tights[(tc[:, 1] > Y_BELT - .02) & (tc[:, 1] < Y_NECK + .012) & ~hand]])
    n = vertex_normals(v, f)
    side = np.where(v[:, 0] > 0, 1, -1)
    sleeve = np.zeros(len(v))
    for s, g_ in SIDES:
        t, ax = arm_param(v, s)
        sleeve = np.maximum(sleeve, smoothstep(.05, .35, t) * (side == g_) * (1 - .55 * smoothstep(1.25, 1.5, t)))
    v0 = smooth_mesh(v + n * lerp(.005, .016, sleeve)[:, None], f, 3, .4)
    hv, hf = subdivide(v0, f, 2)
    grow = lerp(.03, .11, sleeve)
    grow = np.concatenate([grow, grow[nearest(hv[len(v):], v0)[0][:, 0]]])
    pins = boundary(hf, len(hv)).astype(float)
    sim = cached('sylwen_shirt', [hv, grow, pins, 'a'], lambda: cloth_sim(hv, hf, [(tv + tn * .003, tf)], pins=pins, frames=24, stiff=12, bend=.35, mass=.35, grow=grow * .8, collide_dist=.003, thickness=.003))['v']
    sim = smooth_mesh(sim, hf, 2, .5)
    for s, g_ in SIDES:                          # into the bracers
        t, ax = arm_param(sim, s)
        sim = lerp(sim, lerp(ax, sim, .80), (smoothstep(1.355, 1.42, t) * (np.sign(sim[:, 0]) == g_))[:, None])
    fv, ff = subdivide(sim, hf, 1)
    fn = vertex_normals(fv, ff)
    rf = np.random.default_rng(12)
    disp = np.zeros(len(fv))
    for s, g_ in SIDES:
        t, ax = arm_param(fv, s)
        L1, L2 = np.linalg.norm(J['foreArm' + s] - J['upperArm' + s]), np.linalg.norm(J['hand' + s] - J['foreArm' + s])
        along = np.where(t > 1, L1 + (t - 1) * L2, t * L1)
        hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
        inner = norm(np.cross(hinge, norm(J['hand' + s] - J['upperArm' + s])))
        q = fv - ax
        ang = np.arctan2(q @ hinge, q @ inner)
        R0, spec = .056, []
        for i in range(9):                       # crook of the elbow
            spec.append((rf.normal(0, .025), L1 + rf.normal(0, .04), rf.normal(0, .35), rf.uniform(.09, .15), rf.uniform(.007, .011), rf.uniform(.004, .0065), rf.normal(0, .5)))
        for i in range(12):                      # gathered above the bracer
            spec.append((rf.uniform(-math.pi, math.pi) * R0, L1 + L2 * .22, math.pi / 2 + rf.normal(0, .3), rf.uniform(.08, .15), rf.uniform(.006, .010), rf.uniform(.003, .006), rf.normal(0, .3)))
        for i in range(14):
            spec.append((rf.uniform(-math.pi, math.pi) * R0, rf.uniform(.06, L1 + .02), (1 if (i % 3) else -1) * g_ * rf.uniform(.25, .75), rf.uniform(.12, .20), rf.uniform(.008, .014), rf.uniform(.003, .0055), rf.normal(0, .4)))
        disp += folds(ang * R0, along, spec, wrap=2 * math.pi * R0) * smoothstep(-.02, .2, t) * (np.sign(fv[:, 0]) == g_)
    disp += (fbm(fv * 22, 3, 5) - .5) * .003
    return fv + fn * disp[:, None], ff, sim[:len(v)], f, w_body[used]


sh_hi, sh_hf, sh_v, sh_f, sh_w = build_shirt()
SHS = Surface(sh_v, sh_f)
_c2 = sh_v[sh_f].mean(1)
SH_BODY = np.max([arm_param(_c2, s_)[0] * (np.sign(_c2[:, 0]) == g_) for s_, g_ in SIDES], 0) < .45


# ---- vest: leather, laced in front ------------------------------------------------------------------------------------------------------
def build_vest():
    keep = np.linalg.norm(tc * [1, 0, .8], axis=1) < np.interp(tc[:, 1], [Y_NECK - .36, Y_NECK - .20], [.26, .36])
    for s, g_ in SIDES:
        keep &= ~((np.sign(tc[:, 0]) == g_) & (arm_cut(tc, s) > .040)) & ~on_arm(tc, s)
    v, f, used = compact(body.v, body.f[tights[(tc[:, 1] > Y_BELT - .035) & (tc[:, 1] < Y_NECK + .010) & keep]])
    n = vertex_normals(v, f)
    v0 = smooth_mesh(v + n * .0105, f, 8, .5, fixed=boundary(f, len(v)))
    v0 = SHS.push_out(v0, .0055, 2)
    v0 = smooth_mesh(v0, f, 2, .4)
    v0 = SHS.push_out(v0, .0075, 2)                                  # the linen must not come through
    v0 = v0 - n * (.004 * np.exp(-((v[:, 1] - Y_BELT) / .035) ** 2))[:, None]
    hv, hf = subdivide(v0, f, 3)
    hn = vertex_normals(hv, hf)
    rf = np.random.default_rng(15)
    th, RT, spec = np.arctan2(hv[:, 0], hv[:, 2]), .15, []
    for i in range(18):                          # gathered by the belt
        a_, L_ = rf.uniform(-math.pi, math.pi), rf.uniform(.06, .13)
        spec.append((a_ * RT, Y_BELT + L_ * .36, math.pi / 2 + rf.normal(0, .2), L_, rf.uniform(.008, .014), rf.uniform(.002, .004), rf.normal(0, .25)))
    for g_ in (1, -1):
        for i in range(5):                       # pulled from the armpit
            spec.append((g_ * (1.15 + rf.normal(0, .1)) * RT, Y_NECK - .22 - i * .035, g_ * rf.uniform(.5, .9), rf.uniform(.09, .15), rf.uniform(.008, .012), rf.uniform(.002, .004), rf.normal(0, .3)))
    d_ = folds(th * RT, hv[:, 1], spec, wrap=2 * math.pi * RT) + (fbm(hv * 24, 3, 6) - .5) * .0022
    return hv + hn * d_[:, None], hf, v0, f, w_body[used]


ve_hi, ve_hf, ve_v, ve_f, ve_w = build_vest()
SV = Surface(ve_v, ve_f)
W_TR = (np.concatenate([ve_v, sh_v]), np.concatenate([ve_f, sh_f + len(ve_v)]), np.concatenate([ve_w, sh_w]))
on_trunk = lambda G: transfer_weights(G.reshape(-1, 3), *W_TR)


# ---- skirt: leather, open in front, slit behind, one joint per crossing of a grid (pilot/src/cloth.js) -------------------------------------
def build_skirt():
    NC, NR, vent = 19, 10, 5
    top, bot, zc = Y_BELT + .018, Y_HEM, .0
    idx, pts, meta, faces = {}, [], [], []
    for h, g_ in ((0, 1), (1, -1)):
        for r in range(NR):
            t = r / (NR - 1)
            y = lerp(top, bot, t)
            gap = math.radians(4 + 16 * t ** 1.3)
            for c in range(NC):
                a = lerp(gap, math.pi, c / (NC - 1))
                if h == 1 and c == NC - 1 and r <= vent:
                    idx[h, r, c] = idx[0, r, c]
                    continue
                d = V(g_ * math.sin(a), 0, math.cos(a))
                o = V(0, max(y, J['thighL'][1] + .02), zc)
                rad = np.linalg.norm(hull.out(o, d) - o) + .011
                hip = np.linalg.norm(hull.out(V(0, J['thighL'][1], zc), d) - V(0, J['thighL'][1], zc)) + .008
                rad = max(rad, lerp(rad, hip, min(1, t * 2.4)))
                rad += .030 * t + .004 * math.sin(math.pi * min(t * 2, 1))
                idx[h, r, c] = len(pts)
                pts.append(V(0, y - .030 * t * math.sin(a) ** 2, zc) + d * rad)             # a little longer at the sides
                meta.append((h, a, t))
        for r in range(NR - 1):
            for c in range(NC - 1):
                q = [idx[h, r, c], idx[h, r + 1, c], idx[h, r + 1, c + 1], idx[h, r, c + 1]]
                faces.append(q if g_ > 0 else q[::-1])
    v0, f = np.array(pts), np.array(faces)
    n = vertex_normals(v0, f)
    if (n * v0 * [1, 0, 1]).sum() < 0:
        f = f[:, ::-1]
    hv, hf = subdivide(v0, f, 3)
    # leather: a few broad folds that fall from the hips
    rf = np.random.default_rng(23)
    an_, sn_ = np.arctan2(hv[:, 0], hv[:, 2]), vertex_normals(hv, hf)
    if (sn_ * (hv * [1, 0, 1])).sum() < 0:
        sn_ = -sn_
    spec = []
    for a_, L_, H_ in ((.50, .36, .008), (.85, .46, .014), (1.25, .36, .010), (1.62, .50, .016), (2.0, .38, .011), (2.35, .46, .016), (2.78, .42, .013)):
        for g_ in (1, -1):
            spec.append((g_ * (a_ + rf.normal(0, .07)) * .19, lerp(Y_BELT - .10, Y_HEM, rf.uniform(.5, .7)), math.pi / 2 + g_ * rf.normal(-.10, .07), L_ * rf.uniform(.9, 1.2), rf.uniform(.016, .026), H_, rf.normal(0, .12)))
    fade_ = 1 - smoothstep(Y_BELT - .12, Y_BELT - .05, hv[:, 1])
    hv = hv + sn_ * (folds(an_ * .19, hv[:, 1], spec, wrap=2 * math.pi * .19) * fade_ + (fbm(hv * 22, 3, 5) - .5) * .003)[:, None]
    rad = np.linalg.norm(hv * [1, 0, 1], axis=1)                                            # drawn in by the belt
    for i in np.nonzero(hv[:, 1] > Y_BELT - .12)[0]:
        d = norm(hv[i] * [1, 0, 1])
        r_t = np.linalg.norm(SV.out(V(0, max(hv[i, 1], Y_BELT - .022), 0), d) * [1, 0, 1]) + .0010
        hv[i, [0, 2]] *= lerp(rad[i], min(rad[i], r_t), smoothstep(Y_BELT - .12, Y_BELT - .035, hv[i, 1])) / rad[i]
    return hv, hf, hv[:len(v0)], f, np.array(meta), idx, (NC, NR, vent)


sk_hi, sk_hf, sk_v, sk_f, sk_meta, sk_idx, SKN = build_skirt()
SGC, SGR = 12, 4
_half = SGC // 2


def skirt_coord(ang, t, right):
    gap = np.radians(4 + 16 * np.clip(t, 0, 1) ** 1.3)
    u = np.clip((ang - gap) / (math.pi - gap), 0, 1) * (_half - 1)
    return np.where(right, SGC - 1 - u, u), np.clip(t, 0, 1) * (SGR - 1)


def skirt_grid():
    flat = smooth_mesh(sk_v, sk_f, 14, .5, fixed=boundary(sk_f, len(sk_v)))
    gc, gr = skirt_coord(sk_meta[:, 1], sk_meta[:, 2], sk_meta[:, 0] == 1)
    names = []
    for r in range(SGR):
        for c in range(SGC):
            sel = np.nonzero((sk_meta[:, 0] == (c >= _half)) | (sk_meta[:, 1] > math.pi - 1e-3))[0]
            d2 = (gc[sel] - c) ** 2 + (gr[sel] - r) ** 2
            if c in (_half - 1, _half):
                d2 = np.minimum(d2, (sk_meta[sel, 1] - math.pi) ** 2 * 50 + (gr[sel] - r) ** 2 + 10 * (sk_meta[sel, 1] < math.pi - 1e-3))
            o_ = np.argsort(d2)[:4]
            k = 1 / (d2[o_] + 1e-3)
            pos = (flat[sel[o_]] * k[:, None]).sum(0) / k.sum()
            s = 'L' if c < _half else 'R'
            a = (c if c < _half else SGC - 1 - c) / (_half - 1)
            names.append(rig.add_bone(f'skirt_{r}_{c}', 'hips' if r == 0 else f"rock{'F' if a < .55 else 'B'}{s}1", pos))
    return names


# without the solver the skirt hangs on four spring panels
for s, g_ in SIDES:
    for tag, face, follow, lim in (('F', 'front', .85, (-1.75, .35)), ('B', 'back', .9, (-.25, 1.6))):
        rig.add_chain(f'rock{tag}{s}', 'hips', [J['thigh' + s]], stiff=110, damp=13, drag=.05, sway=.018, upright=True, minX=lim[0], maxX=lim[1], maxZ=.8, leg=s, face=face, follow=follow, roll=.9, open={'F': .25, 'B': 0}[tag])
SKIRT_GRID = skirt_grid()


def skirt_weights():
    ang, right = sk_meta[:, 1], sk_meta[:, 0] == 1
    gc, gr = skirt_coord(ang, sk_meta[:, 2], right)
    w = np.zeros((len(sk_v), len(rig.names)), np.float32)
    c0, r0 = np.where(right, np.clip(np.floor(gc), _half, SGC - 2), np.clip(np.floor(gc), 0, _half - 2)).astype(int), np.clip(np.floor(gr), 0, SGR - 2).astype(int)
    fc, fr = smoothstep(0, 1, gc - c0), smoothstep(0, 1, gr - r0)
    first = rig.names.index(SKIRT_GRID[0])
    for dc, dr, k in ((0, 0, (1 - fc) * (1 - fr)), (1, 0, fc * (1 - fr)), (0, 1, (1 - fc) * fr), (1, 1, fc * fr)):
        np.add.at(w, (np.arange(len(sk_v)), first + (r0 + dr) * SGC + c0 + dc), k)
    seam = (ang > math.pi - 1e-3) & (sk_meta[:, 2] <= SKN[2] / (SKN[1] - 1) + 1e-6)
    for r in range(SGR):
        i, j = first + r * SGC + _half - 1, first + r * SGC + _half
        m = (w[seam, i] + w[seam, j]) / 2
        w[seam, i], w[seam, j] = m, m
    return w


# ---- trousers ------------------------------------------------------------------------------------------------------------------------------
def build_trousers():
    v, f, used = compact(body.v, body.f[tights[(tc[:, 1] < Y_BELT - .02) & (tc[:, 1] > Y_BOOT - .05)]])
    n = vertex_normals(v, f)
    v0 = smooth_mesh(v + n * (.0035 - .0045 * smoothstep(Y_BELT - .12, Y_BELT - .04, v[:, 1]))[:, None], f, 2, .4)
    hv, hf = subdivide(v0, f, 2)
    pins = boundary(hf, len(hv)).astype(float)
    sim = cached('sylwen_trousers', [hv, 'a'], lambda: cloth_sim(hv, hf, [(tv + tn * .002, tf)], pins=pins, frames=28, stiff=14, bend=.3, mass=.4, grow=.06, collide_dist=.002, thickness=.002))['v']
    sim = smooth_mesh(sim, hf, 1, .5)
    c0 = np.stack([np.interp(sim[:, 1], [J['footL'][1], KNEE], [J['foot' + s][0], J['shin' + s][0]]) if s else 0 for s in ('L',)], 1)
    ax = np.stack([c0[:, 0] * np.sign(sim[:, 0]), sim[:, 1], np.interp(sim[:, 1], [J['footL'][1], KNEE], [J['footL'][2], J['shinL'][2]])], 1)
    k = smoothstep(Y_BOOT + .012, Y_BOOT - .012, sim[:, 1])                       # tucked into the boots
    sim = lerp(sim, lerp(ax, sim, .86), k[:, None])
    return sim, hf, sim[:len(v)], f, w_body[used]


tr_hi, tr_hf, tr_v, tr_f, tr_w = build_trousers()
TR_FULL = tr_v                                                          # what the skirt is kept away from


def slim(v):
    """Thighs a little thinner under the skirt, most in front and outside: the cloth of the skirt is a coarse grid and cuts its corners."""
    v = v.copy()
    for s in 'LR':
        A_, B_ = J['thigh' + s], J['shin' + s]
        m = np.nonzero(np.sign(v[:, 0]) == np.sign(A_[0]))[0]
        t = (v[m] - A_) @ (B_ - A_) / np.dot(B_ - A_, B_ - A_)
        r = v[m] - A_ - t[:, None] * (B_ - A_)
        d = r / (np.linalg.norm(r, axis=1, keepdims=True) + 1e-6)
        way = np.maximum(smoothstep(-.35, .35, d[:, 2]), smoothstep(0, .6, d[:, 0] * np.sign(A_[0])))
        v[m] -= d * ((.005 + .015 * way) * smoothstep(-.12, .12, t) * (1 - smoothstep(.62, .92, t)))[:, None]
    return v


tr_hi, tr_v = slim(tr_hi), slim(tr_v)

# ---- belt, pouch, strap, bracers -------------------------------------------------------------------------------------------------------------
hipsw = lambda G: rig.mix(G.shape[0] * G.shape[1], hips=np.full(G.shape[0] * G.shape[1], .8), spine=np.full(G.shape[0] * G.shape[1], .2))
SA = Surface(np.concatenate([ve_v, sk_v]), np.concatenate([ve_f, sk_f + len(ve_v)]))
a, d = ring_dirs(28)
dip = -.008 * np.cos(a) - .004
rr = np.array([max(np.linalg.norm(SA.out(V(0, Y_BELT + h + dp, 0), q) * [1, 0, 1]) for h in (.018, 0, -.018)) for q, dp in zip(d, dip)]) + .0045
rr = np.convolve(np.r_[rr[-3:], rr, rr[:3]], np.ones(7) / 7, 'valid')
G = np.array([[q * r + V(0, Y_BELT + h + dp, 0) for q, r, dp in zip(d, rr, dip)] for h in (.0215, .019, -.019, -.0215)])
G[1:3] += (d * .0035)[None]
add('belt', GEARMAT, G, hipsw(G), wrap=True, kind='belt')


def on_belt(ang, h=0.0, out=0.0):
    k = np.interp(ang % (2 * math.pi), np.r_[a, 2 * math.pi], np.r_[rr, rr[0]])
    return V(math.sin(ang), 0, math.cos(ang)) * (k + out) + V(0, Y_BELT + h - .008 * math.cos(ang) - .004, 0)


def buckle(c, right, up, out, w, h, bar=.0045, th=.004, n=14):
    """Rounded rectangular frame."""
    path = []
    for i in range(n):
        x = 2 * math.pi * i / n
        cx, cy = math.cos(x), math.sin(x)
        k = (abs(cx) ** 4 + abs(cy) ** 4) ** -.25
        path.append((c + right * cx * k * w / 2 + up * cy * k * h / 2, norm(right * cx * k * h + up * cy * k * w), out))
    G = np.array([[p + s * x + o * y for x, y in [(-bar, 0), (-bar * .7, th), (bar * .7, th), (bar, 0)]] for p, s, o in path])
    return np.concatenate([G, G[:1]], 0)


G = buckle(on_belt(0, 0, .005), V(1, 0, 0), V(0, 1, 0), norm(V(0, -.05, 1)), .050, .052)
add('buckle', GEARMAT, G, 'hips', kind='brass')


def dome(c, nrm, r, h, seg=7):
    s = norm(np.cross(nrm, V(.3, 1, .1)))
    t_ = np.cross(nrm, s)
    return np.array([[c + (s * math.cos(x) + t_ * math.sin(x)) * r * k + nrm * h * z for x in np.linspace(0, 2 * math.pi, seg, endpoint=False)] for k, z in ((1.0, 0), (.92, .55), (.5, .95), (0.001, 1.05))])


def rounded_box(c, right, up, out, w, h, depth, n=12, taper=.9, sag=0.0):
    rows = []
    for k, (z, s) in enumerate([(0, .93), (.35, 1.02), (.75, 1.0), (.97, .86), (1.04, .0)]):
        ring = []
        for i in range(n):
            x = 2 * math.pi * i / n + math.pi / 4
            cx, cy = math.cos(x), math.sin(x)
            m = (abs(cx) ** 3.6 + abs(cy) ** 3.6) ** (-1 / 3.6)
            yy = cy * m * h / 2 * s
            ring.append(c + right * cx * m * w / 2 * s * (taper if cy > 0 else 1) + up * yy + out * depth * z * (1 + sag * (yy < 0)))
        rows.append(ring)
    return np.array(rows)


ang = math.radians(48)
o_ = V(math.sin(ang), 0, math.cos(ang))
rt = norm(np.cross(V(0, 1, 0), o_))
pc = on_belt(ang, -.055, 0)
pc = SA.out(V(0, pc[1], 0), o_) + o_ * .004
G = rounded_box(pc, rt, V(0, 1, 0), o_, .090, .095, .040, sag=.15)
add('pouch', GEARMAT, G, 'hips', wrap=True, kind='pouch')
G = np.array([[pc + rt * x * (.048 if h > -.01 else .040) + V(0, 1, 0) * (h - (.010 * (1 - x * x) if h < 0 else 0)) + o_ * (z - (.008 * abs(x) ** 3 if z > 0 else 0)) for x in np.linspace(-1, 1, 6)] for h, z in ((.054, .0), (.052, .026), (.045, .046), (.014, .050), (-.012, .0485), (-.017, .044))])
add('flap', GEARMAT, G, 'hips', kind='flap', check=False)
if np.dot(parts['flap'].nrm.mean(0), o_) < 0:
    parts['flap'].tris, parts['flap'].nrm = parts['flap'].tris[:, ::-1], -parts['flap'].nrm
G = dome(pc - V(0, .004, 0) + o_ * .049, o_, .0075, .005)
add('button', GEARMAT, G, 'hips', wrap=True, kind='brass')

# strap of the quiver: left shoulder -> right hip
Ap, Bp = V(.088, Y_NECK - .050, 0), V(-.150, Y_BELT + .02, 0)
C, u = (Ap + Bp) / 2, norm(Ap - Bp)
side = norm(np.cross(u, V(0, 0, 1)))
G = []
for off in (.0150, .0125, -.0125, -.0150):
    G.append([SV.out(C + side * off, u * math.cos(x) + V(0, 0, 1) * math.sin(x), .7) + norm(u * math.cos(x) + V(0, 0, 1) * math.sin(x)) * (.0050 if abs(off) < .014 else 0) for x in np.linspace(0, 2 * math.pi, 24, endpoint=False)])
G = np.array(G)
r = np.linalg.norm(G - C, axis=2)
rs = np.array([soft(x) for x in np.maximum(r, r.mean(0) - .003)])
G = C + (G - C) * (np.maximum(rs, r) / r)[..., None]
add('strap', GEARMAT, G, on_trunk(G), wrap=True, kind='strap')


def arm_ring(s, t, n, surf, gap):
    """Closed ring around the arm at arm_param t (1..2 forearm)."""
    b0, c0 = J['foreArm' + s], J['hand' + s]
    p, ax = lerp(b0, c0, t - 1), norm(c0 - b0)
    fr = frame(ax, -body.palm_normal(s.lower()))
    q = np.array([fr[:, 1] * math.cos(x) + fr[:, 2] * math.sin(x) for x in np.linspace(0, 2 * math.pi, n, endpoint=False)])
    r = np.array([np.linalg.norm(surf.out(p, d, .16, default=p + d * .04) - p) for d in q])
    r = np.minimum(soft(r), np.median(r) * 1.25)
    return p + q * (r + gap)[:, None]


def arm_weights(G, s):
    w = rig.one(G.shape[0] * G.shape[1], 'foreArm' + s)
    rig.split_twist(w, G.reshape(-1, 3))
    return w


for s, g_ in SIDES:
    G = np.array([arm_ring(s, t, 13, hull, g) for t, g in ((1.38, .002), (1.375, .0085), (1.40, .0090), (1.55, .0074), (1.72, .0064), (1.935, .0068), (1.945, -.0100))])
    add('bracer' + s, GEARMAT, G, arm_weights(G, s), wrap=True, kind='bracer')
    for k, t in enumerate((1.47, 1.82)):
        G = np.array([arm_ring(s, t + h, 12, hull, g) for h, g in ((-.030, .0070), (-.022, .0108), (.022, .0104), (.030, .0066))])
        add(f'brstrap{k}{s}', GEARMAT, G, arm_weights(G, s), wrap=True, kind='strap')


# ---- boots (built on the left leg, mirrored) -----------------------------------------------------------------------------------------------------
def mirror(p, name):
    """Mirrored copy of a part (x -> -x, left bones -> right bones), sharing its UVs."""
    q = Part(name, p.material, p.pos * [-1, 1, 1], p.nrm * [-1, 1, 1], p.uv.copy(), p.tris[:, ::-1], p.w.copy())
    other = lambda n: n[:-1] + {'L': 'R', 'R': 'L'}.get(n[-1], n[-1])
    swap = [rig.names.index(other(n)) if other(n) in rig.names else i for i, n in enumerate(rig.names)]
    q.w = np.pad(q.w, ((0, 0), (0, len(rig.names) - q.w.shape[1])))[:, swap]
    for k in ('kind', 'param', 'edge', 'size', 'metric'):
        if hasattr(p, k):
            setattr(q, k, getattr(p, k))
    q.twin = p.name
    parts[name] = q
    return q


def build_boot():
    v, f, used = compact(body.v, body.f[tights[(tc[:, 1] < Y_BOOT) & (tc[:, 0] > 0)]])
    w = w_body[used]
    bd, n, y = boundary(f, len(v)), vertex_normals(v, f), v[:, 1]
    foot = 1 - smoothstep(.10, .17, y)
    v0 = v + n * (.0060 + .0025 * foot)[:, None]
    v0 = lerp(v0, smooth_mesh(v0, f, 10, .5, fixed=bd), (foot * .9)[:, None])
    toe = v[:, 2].max()
    fz = smoothstep(J['footL'][2] + .02, toe, v0[:, 2]) * foot
    v0[:, 1] = np.where(v0[:, 1] < SOLE + .012, SOLE + .001, v0[:, 1] + .005 * fz)
    v0[bd, 1] = Y_BOOT + .004
    hv, hf = subdivide(v0, f, 3)
    hn = vertex_normals(hv, hf)
    c, a = J['footL'], J['shinL']
    ang = np.arctan2(hv[:, 0] - np.interp(hv[:, 1], [c[1], a[1]], [c[0], a[0]]), hv[:, 2] - .02)
    rf = np.random.default_rng(4)
    sp = [(rf.uniform(-math.pi, math.pi) * .05, lerp(.11, .24, rf.random()), rf.normal(0, .28), rf.uniform(.07, .15), rf.uniform(.005, .009), rf.uniform(.002, .0045), rf.normal(0, .5)) for i in range(16)]
    sp += [(rf.uniform(-math.pi, math.pi) * .05, rf.uniform(.26, Y_BOOT), rf.normal(0, .4), rf.uniform(.08, .16), rf.uniform(.007, .012), rf.uniform(.0015, .003), rf.normal(0, .5)) for i in range(8)]
    h = folds(ang * .05, hv[:, 1], sp, wrap=2 * math.pi * .05) * smoothstep(.085, .12, hv[:, 1])
    bend = np.exp(-((hv[:, 2] - (toe - .080)) / .012) ** 2) + .7 * np.exp(-((hv[:, 2] - (toe - .105)) / .009) ** 2)
    h += -.0018 * bend * smoothstep(SOLE + .02, SOLE + .05, hv[:, 1]) * (hv[:, 1] < .12) + (fbm(hv * 45, 3, 2) - .5) * .0012
    return hv + hn * h[:, None], hf, v0, f, w


bo_hi, bo_hf, bo_v, bo_f, bo_w = build_boot()
SB = Surface(bo_v, bo_f)
leg_c = lambda y: V(np.interp(y, [J['footL'][1], KNEE], [J['footL'][0], J['shinL'][0]]), y, np.interp(y, [J['footL'][1], KNEE], [J['footL'][2] - .005, J['shinL'][2]]))


def leg_ring(y, n, gap):
    c, an = leg_c(y), np.linspace(0, 2 * math.pi, n, endpoint=False)
    H = np.array([SB.out(c, V(math.sin(x), 0, math.cos(x)), .2) for x in an])
    return c + np.stack([np.sin(an), 0 * an, np.cos(an)], 1) * (soft(np.linalg.norm(H - c, axis=1)) + gap)[:, None]


ws = lambda G: transfer_weights(G.reshape(-1, 3), bo_v, bo_f, bo_w)
top = Y_BOOT - .012
G = np.array([leg_ring(min(y, top), 14, g) + V(0, y - min(y, top), 0) for y, g in ((top - .02, -.004), (top + .012, .001), (top + .016, .0075), (top + .012, .0100), (top - .030, .0088), (top - .070, .0062), (top - .068, .0015))])
an_ = np.linspace(0, 2 * math.pi, 14, endpoint=False)
G[5:, :, 1] -= (.022 * np.cos(an_) ** 2)[None]           # the turned-down cuff runs to a point in front and behind
add('bootcuffL', GEARMAT, G, ws(G), wrap=True, kind='bootcuff')
for k, y in enumerate((.150, .285)):
    G = np.array([leg_ring(y + h, 12, g) for h, g in ((.0085, .001), (.0060, .0050), (-.0060, .0050), (-.0085, .001))])
    add(f'bootstrap{k}L', GEARMAT, G, ws(G), wrap=True, kind='strap')
low = bo_v[bo_v[:, 1] < SOLE + .03][:, [0, 2]]
cen, an = low.mean(0), np.linspace(0, 2 * math.pi, 18, endpoint=False)
sup, hull2 = np.array([(low @ [math.sin(x), math.cos(x)]).max() for x in an]), []
for i, x in enumerate(an):
    x2 = an[(i + 1) % len(an)]
    hull2.append(np.linalg.solve(np.array([[math.sin(x), math.cos(x)], [math.sin(x2), math.cos(x2)]]), [sup[i], sup[(i + 1) % len(an)]]))
hull2 = np.array(hull2)
zs = (hull2[:, 1] - hull2[:, 1].min()) / np.ptp(hull2[:, 1])
hull2[:, 0] = cen[0] + (hull2[:, 0] - cen[0]) * (1 - .13 * np.exp(-((zs - .42) / .16) ** 2))
grow2 = lambda g: hull2 + norm(hull2 - cen) * g
bot = .007 * np.exp(-((zs - .45) / .13) ** 2)
ring = lambda g, y: np.stack([grow2(g)[:, 0], np.broadcast_to(y, len(hull2)), grow2(g)[:, 1]], 1)
G = np.array([ring(-.006, SOLE + .008), ring(.0032, SOLE + .006), ring(.0036, SOLE * .5 + bot * .4), ring(.001, bot), np.repeat(V(cen[0], .003, cen[1])[None], len(hull2), 0)])
add('soleL', GEARMAT, G, 'footL', wrap=True, flip=True, kind='sole')

# ---- quiver behind the right hip ---------------------------------------------------------------------------------------------------------------------
qa = math.radians(-112)
QO = V(math.sin(qa), 0, math.cos(qa))
QT = on_belt(qa, .015, .058) + V(0, .015, 0)                                                   # mouth
QD = norm(V(.02, -1.0, .30) + QO * .10)                                                        # down and forwards
QS = norm(np.cross(QD, QO))
QN = np.cross(QS, QD)
QL = .44


def lathe(name, base, axis, sx, sy, prof, seg, kind, w, flat=1.0, mat=None, **kw):
    """Turned body: prof = [(along the axis, radius)]."""
    G = np.array([[base + axis * h + (sx * math.cos(x) + sy * flat * math.sin(x)) * r for x in np.linspace(0, 2 * math.pi, seg, endpoint=False)] for h, r in prof])
    return add(name, mat or GEARMAT, G, w if isinstance(w, str) else w(G), wrap=True, kind=kind, **kw)


rig.add_chain('koecher', 'hips', [QT + QO * -.03], stiff=170, damp=14, drag=.03, sway=.006, minX=-.12, maxX=.12, maxZ=.12)
rig.add_bone('koecherU', 'koecher1', QT + QD * QL * .95)
rig.add_bone('koecherO', 'koecher1', QT - QD * .20)
Kw = 'koecher1'
lathe('quiver', QT, QD, QS, QN, [(.10, .028), (.012, .043), (.0, .0462), (-.004, .0495), (.012, .0505), (.05, .0490), (.20, .0465), (.36, .0425), (QL - .02, .0385), (QL, .034), (QL + .002, .001)], 12, 'quiver', Kw, .80)
for k, h in enumerate((.075, .33)):
    r_q = np.interp(h, [.05, .20, .36], [.0490, .0465, .0425])
    lathe(f'qband{k}', QT, QD, QS, QN, [(h - .012, r_q - .001), (h - .010, r_q + .0035), (h + .010, r_q + .0032), (h + .012, r_q - .001)], 12, 'strap', Kw, .80)


def arrow(name, nock, d, length, w, right, roll=0.0, head=True, r=.0040):
    """Shaft from the nock along d, three feathers behind it, a small leaf-shaped point."""
    s1 = norm(np.cross(d, right))
    s2 = np.cross(d, s1)
    lathe(name + '_s', nock, d, s1, s2, [(-.004, .001), (-.003, r), (length * .5, r), (length, r * .8)], 5, 'shaft', w)
    for i in range(3):
        x = roll + 2 * math.pi * i / 3
        o = s1 * math.cos(x) + s2 * math.sin(x)
        G = np.array([[nock + d * (.016 + .095 * t) + o * (r * .6 + (0 if e == 0 else h)) - d * (.010 * e) for e in (0, 1)] for t, h in ((0, .0135), (.25, .0165), (.7, .0110), (1, .001))])
        add(f'{name}_f{i}', GEARMAT, G, w, kind='fletch', check=False)
    if head:
        G = np.array([[nock + d * h + (s1 * math.cos(x) * a_ + s2 * math.sin(x) * b_) for x in np.linspace(0, 2 * math.pi, 4, endpoint=False)] for h, a_, b_ in ((length - .006, .004, .004), (length + .010, .0085, .0032), (length + .042, .0004, .0004))])
        add(name + '_p', GEARMAT, G, w, wrap=True, kind='steel')


rq = np.random.default_rng(8)
for k in range(sg(6, 5)):
    x = 2 * math.pi * k / 5 + .4
    off = (QS * math.cos(x) + QN * .7 * math.sin(x)) * .022
    arrow(f'qa{k}', QT + off * 1.45 - QD * rq.uniform(.165, .205), norm(QD - off * .9), .20, Kw, V(1, 0, 0), rq.uniform(0, 2), head=False)

# ---- bow (measures of src/entities/weapons.js) ----------------------------------------------------------------------------------------------------------
fl = lambda s, fi, seg: (lambda M, h, t: ((M @ np.r_[h, 1])[:3], (M @ np.r_[t, 1])[:3]))(body.finger_mats[f'finger{fi}-{seg}.{s}'], *body.bone(f'finger{fi}-{seg}.{s}'))
f1, f2, f3 = ([fl('L', i, k) for i in (2, 3, 4, 5)] for k in (1, 2, 3))
tun = np.array([(a_[0] + a_[1] + b_[1] + c_[1]) / 4 for a_, b_, c_ in zip(f1, f2, f3)])
GRIP = rig.to_rest('handL', tun.mean(0))
ga = norm(rig.R['handL'] @ (tun[0] - tun[3]))
log('grip', (GRIP - P['handL']).round(3), 'axis', ga.round(2), 'turned by', round(math.degrees(math.acos(abs(ga[2]))), 1))
rig.R['handL'] = rot_axis(norm(np.cross(ga, V(0, 0, 1))), .45 * math.acos(np.clip(ga[2], -1, 1))) @ rig.R['handL']              # the grip lies diagonally in a real fist
rig._place()
GRIP = rig.to_rest('handL', tun.mean(0))
rig.add_bone_rest('w_bow', 'handL', GRIP)
rig.R['w_bow'] = rig.R['handL']
rig._place()
BU, BB = V(0, 0, 1), V(0, 1, 0)                                     # along the bow; towards the string (weapon -Z)
bw = lambda y, x=0.0, z=0.0: P['w_bow'] + BU * y + V(1, 0, 0) * x - BB * z                 # point of the weapon space of the game
limb = lambda t: -.19 * t * t + .06 * t ** 6
HALF, NOCK = .81, -.13
for n_, pos in (('w_bow_tipU', bw(.34, 0, limb(.42) * 0 - .02)), ('w_bow_tipL', bw(-.34, 0, -.02)), ('w_bow_string', bw(0, 0, NOCK))):
    rig.add_bone_rest(n_, 'w_bow', pos)
    rig.R[n_] = rig.R['w_bow']
rig.add_bone_rest('w_bow_arrow', 'w_bow_string', bw(0, 0, NOCK))
rig.R['w_bow_arrow'] = rig.R['w_bow']
rig._place()


def bow_weights(y, tip=1.0):
    """Main bone at the grip, the tips further out."""
    k = np.clip((np.abs(y) / HALF - .25) / .45, 0, 1) * tip
    return rig.mix(len(y), **{'w_bow': 1 - k, 'w_bow_tipU': k * (y > 0), 'w_bow_tipL': k * (y <= 0)})


rows, ys_ = [], []
for y in np.r_[np.linspace(-HALF, -.075, sg(13, 10)), np.linspace(.075, HALF, sg(13, 10))]:
    t = abs(y) / HALF
    z = limb(t)
    dz = (-.38 * t + .36 * t ** 5) * np.sign(y) / HALF * 1.0
    tn_ = norm(V(1, dz))
    wx, wz = np.interp(t, [.09, .2, .6, .92, 1], [.0135, .0175, .0145, .0085, .0060]), np.interp(t, [.09, .2, .6, .92, 1], [.0135, .0105, .0085, .0070, .0055])
    # D-shaped section: flat towards the archer
    sec = [(1, -.55), (.6, -1), (-.6, -1), (-1, -.55), (-.82, .35), (0, .95), (.82, .35)]
    rows.append([bw(y - tn_[1] * b_ * wz, a_ * wx, z + tn_[0] * b_ * wz) for a_, b_ in sec])
    ys_.append(y)
rows, ys_ = np.array(rows), np.array(ys_)
for nm, m in (('L', ys_ < 0), ('U', ys_ > 0)):
    add('limb' + nm, GEARMAT, rig.to_bind('w_bow', rows[m]), bow_weights(np.repeat(ys_[m], 7)), wrap=True, kind='wood')
    e = -1 if nm == 'L' else 1
    G = np.array([[bw(e * y, r * math.cos(x), limb(abs(y) / HALF) + r * .9 * math.sin(x) + o_z) for x in np.linspace(0, 2 * math.pi, 6, endpoint=False)] for y, r, o_z in ((.768, .0075, 0), (.775, .0098, 0), (.800, .0086, .001), (.822, .0062, .006), (.838, .0022, .013))])
    add('horn' + nm, GEARMAT, rig.to_bind('w_bow', G), 'w_bow_tip' + nm, wrap=True, kind='horn')
G = np.array([[bw(y, r * math.cos(x), r * 1.12 * math.sin(x) - .002) for x in np.linspace(0, 2 * math.pi, 9, endpoint=False)] for y, r in ((-.088, .0135), (-.084, .0168), (-.055, .0172), (0, .0158), (.055, .0172), (.084, .0168), (.088, .0135))])
add('bowgrip', GEARMAT, rig.to_bind('w_bow', G), 'w_bow', wrap=True, kind='grip')
for nm, e in (('U', 1), ('L', -1)):                                  # string: from the notch in the horn to the nock
    A_, B_ = bw(e * .795, 0, limb(.981) - .010), bw(0, 0, NOCK)
    G = np.array([[lerp(A_, B_, t) + (V(1, 0, 0) * math.cos(x) + BB * math.sin(x)) * (.0022 if t < .93 else .0029) for x in (.5, 2.6, 4.7)] for t in (0, .35, .7, .94, 1)])
    ts = np.repeat([0, .35, .7, .94, 1], 3)
    add('string' + nm, GEARMAT, rig.to_bind('w_bow', G), rig.mix(15, **{'w_bow_tip' + nm: 1 - ts, 'w_bow_string': ts}), wrap=True, kind='string')
_n = len(parts)
AR = norm(-BB)
arrow('arrow', bw(0, .021, NOCK), AR, .76, 'w_bow_arrow', V(1, 0, 0), math.pi / 2, r=.0045)
for k in list(parts)[_n:]:                                           # the arrow was laid out in the rest pose
    q = parts[k]
    q.pos, q.nrm = rig.to_bind('w_bow_arrow', q.pos), q.nrm @ rig.R['w_bow_arrow']
# a drop of lantern glass on a cord below the grip
G = cord(np.array([bw(-.082, .012, .016), bw(-.100, .024, .020), bw(-.130, .026, .020), bw(-.160, .026, .020)]), np.tile(V(1, 0, 0), (4, 1)), .0016, 3)
add('charmcord', GEARMAT, rig.to_bind('w_bow', G), 'w_bow', kind='strap')
DROP = [bw(-.160, .026, .020), -BU, V(1, 0, 0), BB]
_g = np.array([[DROP[0] + DROP[1] * h + (DROP[2] * math.cos(x) + DROP[3] * math.sin(x)) * r for x in np.linspace(0, 2 * math.pi, 7, endpoint=False)] for h, r in ((-.004, .003), (0, .0085), (.008, .0100), (.011, .0088))])
add('charmcap', GEARMAT, rig.to_bind('w_bow', _g), 'w_bow', wrap=True, kind='brass')

# ---- sockets ------------------------------------------------------------------------------------------------------------------------------------------------
rig.socket('weaponTip', 'w_bow', bw(.814))
rig.socket('nock', 'w_bow_string', bw(0, 0, NOCK))
rig.socket('handL', 'handL', P['w_bow'], rig.rig_socket_rot('handL'))
rig.socket('handR', 'handR', P['handR'] + (P['w_bow'] - P['handL']) * [-1, 1, 1], rig.rig_socket_rot('handR'))
_pc = P['chest'] - J['chest']
rig.socket('chest', 'chest', SV.out(J['chest'] + V(0, .05, 0), V(0, 0, 1)) + _pc + V(0, 0, .01))
rig.socket('back', 'chest', SV.out(J['chest'] + V(0, .05, 0), V(0, 0, -1)) + _pc - V(0, 0, .07), rig.rig_socket_rot('back'))
for n_ in ('armL', 'armR', 'hipL', 'hipR', 'lantern'):
    sk_ = next(s for s in rig.src['sockets'] if s['name'] == n_)
    rig.socket(n_, sk_['bone'], P[sk_['bone']] + np.array(sk_['pos']) - np.array(next(b['pos'] for b in rig.src['bones'] if b['name'] == sk_['bone'])), sk_.get('rot'))


# ==== cloaks: one sheet, sewn in the game's rest pose with the arms swung forward, then taken back into the bind pose. The moss cloak and the shorter rust cape
# are cut out of it, one above the other, so that they can never cut through each other; both hang on one grid of joints. =============================
def unskin(v, w, pose=None):
    M = rig.world(pose)
    S = np.stack([M[n] @ rig.ibm(n) for n in rig.names])
    A = np.einsum('vb,bij->vij', w[:, :len(rig.names)], S)
    x = np.concatenate([v, np.ones((len(v), 1))], 1)
    return np.linalg.solve(A, x[..., None])[:, :3, 0]


DY = P['neck'][1] - J['neck'][1]
YR0 = Y_NECK + DY
moss_hem = lambda u: np.interp(u, [-1, -.55, 0, .5, 1], [.93, .86, .70, .55, .50]) + DY      # height of the hem, u = -1 right .. 1 left
rust_hem = lambda u: np.interp(u, [-1, -.6, 0, .5, 1], [.80, .84, 1.00, 1.14, 1.20]) + DY
sheet_hem = lambda u: np.minimum(moss_hem(u), rust_hem(u)) - .01
CLOAK = (23, 16)
GC, GR = 9, 5
CV = np.array([.24, .43, .62, .81, 1.0])         # rows of the cloth joints as share of the length
CLOTH = [[f'cloak_{r}_{c}' for c in range(GC)] for r in range(GR)]
for r in range(GR):                              # without a solver they simply hang on the three cape joints of the game
    for c in range(GC):
        rig.add_bone(CLOTH[r][c], ('chest', 'cape1', 'cape2', 'cape3', 'cape3')[r], V(0, 1, 0), np.eye(3))
wpad = lambda w: np.pad(w, ((0, 0), (0, len(rig.names) - w.shape[1])))
pose_v = lambda v, w, pose=None: rig.skin(v, wpad(w), pose)


def cloak_weights(v):
    yr = v[:, 1]
    a, b, c = (P[f'cape{i}'][1] for i in (1, 2, 3))
    top = smoothstep(a - .06, a + .10, yr)
    k2, k3 = 1 - smoothstep(b - .10, b + .12, yr), 1 - smoothstep(c - .10, c + .12, yr)
    side = smoothstep(.12, .22, np.abs(v[:, 0])) * smoothstep(P['upperArmL'][1] - .16, P['upperArmL'][1] + .01, yr) * .55
    sg_ = v[:, 0] > 0
    return rig.mix(len(v), **{'chest': top * (1 - side), 'shoulderL': top * side * sg_ * .6, 'shoulderR': top * side * ~sg_ * .6, 'upTwistL': top * side * sg_ * .4, 'upTwistR': top * side * ~sg_ * .4,
                              'cape1': (1 - top) * (1 - k2), 'cape2': (1 - top) * k2 * (1 - k3), 'cape3': (1 - top) * k3})


def cloak_folds(u_, t2):
    """Height of the deep folds at (column -1..1, length 0..1), metres."""
    rf, d_ = np.random.default_rng(47), np.zeros(len(u_))
    for i, c_ in enumerate(np.linspace(-.90, .90, 9) + rf.normal(0, .035, 9)):
        t0_, w_, H_ = rf.uniform(.22, .42), rf.uniform(.050, .080), rf.uniform(.022, .038)
        x_ = u_ - c_ * (.86 + .16 * t2) - .03 * np.sin(t2 * 5 + i)
        w_ = w_ * (.75 + .45 * t2)
        d_ += H_ * smoothstep(t0_, t0_ + .42, t2) * (np.exp(-(x_ / w_) ** 2) - .55 * np.exp(-((np.abs(x_) - 1.75 * w_) / w_) ** 2))
    return d_


def build_cloak():
    NC, NR = CLOAK
    pose = {'upperArmL': euler_yxz(-.75, 0, .10), 'upperArmR': euler_yxz(-.75, 0, -.10), 'foreArmL': euler_yxz(-.5), 'foreArmR': euler_yxz(-.5)}
    qv, qf = Part.join('q', '', [p for k, p in parts.items() if k.startswith(('quiver', 'qa'))]), None
    cols = [(pose_v(v, w, pose), f) for v, f, w in ((sh_v, sh_f, sh_w), (ve_v, ve_f, ve_w), (sk_v, sk_f, skirt_weights()))] + [(pose_v(qv.pos, qv.w, pose), qv.tris)]
    hs = Surface(np.concatenate([c[0] for c in cols[:2]]), np.concatenate([tri_faces(cols[0][1]), tri_faces(cols[1][1]) + len(cols[0][0])]))
    yn = YR0
    c0 = V(0, yn - .20, J['neck'][2] - .01)
    pts, meta, YR = [], [], 5                                      # rows 0..YR-1 lie on the shoulders, the rest hangs from them
    for r in range(NR):
        for c in range(NC):
            u = 2 * c / (NC - 1) - 1
            k = min(r / (YR - 1), 1)
            a = u * math.radians(lerp(116, 100, k))
            d = V(math.sin(a), 0, -math.cos(a))
            phi = lerp(math.radians(24 + 5 * u * u), math.radians(lerp(80, 63, abs(u) ** 1.5)), k)
            p = hs.out(c0, d * math.sin(phi) + V(0, math.cos(phi), 0), .7) + (d * math.sin(phi) + V(0, math.cos(phi), 0)) * .012
            t = max(r - YR + 1, 0) / (NR - YR)
            if t > 0:
                a2 = u * math.radians(lerp(100, 78 if u > 0 else 50, min(t * 2.2, 1)))
                d2 = V(math.sin(a2), 0, -math.cos(a2))
                e = np.linalg.norm(p * [1, 0, 1])
                p = V(0, lerp(p[1], sheet_hem(u), t), 0) + d2 * (e + .03 + .10 * t + (.044 + .030 * t) * min(t * 2.5, 1) * math.cos(u * 15 + .4 + .9 * math.sin(u * 4 + 1)) * (.75 + .25 * math.sin(u * 7 + 2)))
            pts.append(p)
            meta.append((u, r / (NR - 1)))
    v0, f = np.array(pts), grid_faces(NC, NR)
    v0 = smooth_grid(v0.reshape(NR, NC, 3), 1, .4).reshape(-1, 3)
    if (vertex_normals(v0, f) * (v0 - c0) * [1, 0, 1]).sum() < 0:
        f = f[:, ::-1]
    hv, hf = subdivide(v0, f, 2)
    mt = np.array(meta)
    t_ = np.concatenate([mt[:, 1], mt[nearest(hv[len(v0):], v0)[0][:, 0], 1]])
    pins = t_ <= (YR - 1.4) / (NR - 1)
    sim = cached('sylwen_cloak', [hv, pins, cols[0][0], cols[1][0], cols[2][0], cols[3][0], 'c'], lambda: cloth_sim(hv, hf, [(c[0] + vertex_normals(*c) * .004, c[1]) for c in cols], pins=pins.astype(float), frames=64, grow=.06, stiff=16, bend=1.6,
                                                                                         mass=.5, damp=7, collide_dist=.006, thickness=.005, quality=7, friction=8))['v']
    sim = smooth_mesh(sim, hf, 2, .5)
    rest = [(pose_v(v, w), f_) for v, f_, w in ((sh_v, sh_f[SH_BODY], sh_w), (ve_v, ve_f, ve_w))]
    top_ = np.nonzero(sim[:, 1] > yn - .40)[0]
    so = Surface(np.concatenate([q_[0] for q_ in rest]), np.concatenate([tri_faces(rest[0][1]), tri_faces(rest[1][1]) + len(rest[0][0])]))
    sim[top_] = so.push_out(sim[top_], .009, 2)
    sim = smooth_mesh(sim, hf, 3, .5)
    w_ = cloak_weights(sim)                                        # room for the sleeves while the arms swing: tested in a few poses
    bind, need = unskin(sim, w_), np.zeros(len(sim))
    for sw, sp, ch in ((-.9, .05, 0), (.65, .05, 0), (-.5, .45, 0), (-1.0, .1, .35), (-1.4, .35, .1)):
        ps = {'upperArmL': euler_yxz(sw, 0, sp), 'upperArmR': euler_yxz(sw, 0, -sp), 'foreArmL': euler_yxz(-.6), 'foreArmR': euler_yxz(-.6), 'chest': euler_yxz(ch)}
        so = Surface(np.concatenate([pose_v(sh_v, sh_w, ps), pose_v(ve_v, ve_w, ps)]), np.concatenate([tri_faces(sh_f[SH_BODY]), tri_faces(ve_f) + len(sh_v)]))
        q = rig.skin(bind, w_, ps)
        need = np.maximum(need, np.linalg.norm(so.push_out(q, .014, 1) - q, axis=1))
    need = np.minimum(need, .036) * smoothstep(yn - .50, yn - .32, sim[:, 1])
    need = np.maximum(need * .7, smooth_mesh(np.repeat(need[:, None], 3, 1), hf, 4, .5)[:, 0])
    need = need + .042 * (1 - smoothstep(Y_BELT - .16, Y_BELT + .06, sim[:, 1])) * smoothstep(.02, -.06, sim[:, 2])         # behind the seat: room for the skirt and the swinging legs (the solver takes its room from here)
    log('cloak lifted by up to', need.max().round(3))
    sim = smooth_mesh(sim + vertex_normals(sim, hf) * need[:, None], hf, 2, .4)
    pm = subdivide(np.c_[mt, mt[:, 0] * 0], f, 2, simple=True)[0]
    sim = sim + vertex_normals(smooth_mesh(sim, hf, 8, .5), hf) * cloak_folds(pm[:, 0], pm[:, 1])[:, None]
    return sim, hf, pm[:, :2], sim[:len(v0)], f, mt


ck_hi, ck_hf, ck_hm, ck_v, ck_f, ck_m = build_cloak()


def cloth_place():
    NC, NR = CLOAK
    G = smooth_grid(ck_v.reshape(NR, NC, 3), 3, .5, fixed_rows=True)
    vs = ck_m.reshape(NR, NC, 2)[:, 0, 1]
    for r in range(GR):
        ln = [np.stack([np.interp(CV[r], vs, G[:, c, k]) for c in range(NC)]) for k in range(3)]
        for c in range(GC):
            rig.J[CLOTH[r][c]] = rig.to_bind('chest', V(*(np.interp(c / (GC - 1) * (NC - 1), np.arange(NC), k) for k in ln)))
    rig._place()


def cloth_weights(v, m):
    """Above the first row the cloak follows shoulders and chest, below it hangs on the four nearest joints of the grid. m = (column -1..1, length 0..1)."""
    w = np.zeros((len(v), len(rig.names)), np.float32)
    top = 1 - smoothstep(CV[0] - .13, CV[0] + .015, m[:, 1])
    side = smoothstep(.12, .22, np.abs(v[:, 0])) * smoothstep(P['upperArmL'][1] - .16, P['upperArmL'][1] + .01, v[:, 1]) * .55
    k = rig.names.index
    w[:, k('chest')] = top * (1 - side)
    for s, m_ in (('L', v[:, 0] > 0), ('R', v[:, 0] <= 0)):
        w[:, k('shoulder' + s)], w[:, k('upTwist' + s)] = top * side * m_ * .6, top * side * m_ * .4
    y, x = np.interp(m[:, 1], CV, np.arange(GR)), np.clip((m[:, 0] + 1) / 2, 0, 1) * (GC - 1)
    r0_, c0_ = np.minimum(y.astype(int), GR - 2), np.minimum(x.astype(int), GC - 2)
    fy, fx = y - r0_, x - c0_
    ix, i = np.array([[k(n) for n in q] for q in CLOTH]), np.arange(len(v))
    for dr in (0, 1):
        for dc in (0, 1):
            np.add.at(w, (i, ix[r0_ + dr, c0_ + dc]), (1 - top) * (fy if dr else 1 - fy) * (fx if dc else 1 - fx))
    np.put_along_axis(w, np.argsort(-w, 1)[:, 4:], 0, 1)          # the file keeps four joints per vertex
    return w / w.sum(1, keepdims=True)


cloth_place()
_sheet = Surface(ck_hi, ck_hf)
_ct = tri_faces(ck_hf)
_cu = ck_hm


def sheet_uv(p):
    """(column, length) of a point on the fine sheet."""
    loc, _, fi, _ = _sheet.bvh.find_nearest(tuple(p))
    return barycentric(np.array(loc), *ck_hi[_ct[fi]]) @ _cu[_ct[fi]]


def cut_cloth(name, hem, cols, rows, lift, u0=-1.0, u1=1.0):
    """A cloak out of the sheet: columns u0..u1, down to its own hem, lifted off the sheet. Returns rest positions (rows, cols, 3) and their (column, length)."""
    NC, NR = CLOAK
    S = ck_v.reshape(NR, NC, 3)
    us, vs = np.linspace(-1, 1, NC), np.linspace(0, 1, NR)
    t0 = 4 / (NR - 1)
    out, mm = np.zeros((rows, cols, 3)), np.zeros((rows, cols, 2))
    at = lambda u, v: V(*(np.interp(v, vs, [np.interp(u, us, S[r, :, k]) for r in range(NR)]) for k in range(3)))
    for c, u in enumerate(np.linspace(u0, u1, cols)):
        line = np.array([at(u, v) for v in np.linspace(0, 1, 60)])
        below = np.nonzero(line[:, 1] < hem(u))[0]
        v1 = np.linspace(0, 1, 60)[below[0]] if len(below) else 1.0
        for r, v in enumerate(np.linspace(0, v1, rows)):
            q, n = _sheet.near(at(u, v))
            q = q if np.linalg.norm(q - at(u, v)) < .035 else at(u, v)
            n = n if np.dot(n, q - V(0, q[1] - .05, 0)) > 0 else -n
            out[r, c], mm[r, c] = q + n * lift * lerp(.55, 1, smoothstep(0, .25, v)), (u, v)
    return out, mm


MOSS, MOSS_M = cut_cloth('moss', moss_hem, 21, 15, 0.0)
RUST, RUST_M = cut_cloth('rust', rust_hem, 19, 11, .016)


# hood: laid back, a thick soft roll round the neck that falls into a point behind
def build_hood():
    nr, nc = 9, 26
    a, d = ring_dirs(nc)
    back = (1 - np.cos(a)) / 2
    c0 = V(0, YR0, P['neck'][2] - .004)
    body_r = pose_v(body.v, w_body)
    ne = Surface(body_r, body.f[bf[(np.abs(bc[:, 0]) < .10) & (bc[:, 1] > Y_NECK - .10) & (bc[:, 1] < Y_NECK + .06)]])
    rn = soft(np.array([np.clip(np.linalg.norm(ne.out(c0 + V(0, .012, 0), q, .3, default=c0 + q * .062) - c0 - V(0, .012, 0)), .045, .085) for q in d]))
    top_s = Surface(np.concatenate([MOSS.reshape(-1, 3), RUST.reshape(-1, 3), pose_v(ve_v, ve_w), pose_v(sh_v, sh_w)]),
                    np.concatenate([tri_faces(grid_faces(21, 15)), tri_faces(grid_faces(19, 11)) + 315, tri_faces(ve_f) + 315 + 209, tri_faces(sh_f[SH_BODY]) + 315 + 209 + len(ve_v)]))
    rows = []
    for k in range(nr):                                            # from the inside of the opening over the crest and down over the shoulders
        t = k / (nr - 1)
        h = np.interp(t, [0, .25, .45, .7, 1], [-.030, .028, .046, .004, -.040]) + back * np.interp(t, [0, .25, .45, .7, 1], [.004, .004, .000, -.040, -.115]) - (1 - back) * np.interp(t, [0, .3, .5, 1], [.030, .034, .040, .036])
        o = np.interp(t, [0, .25, .45, .7, 1], [.012, .020, .036, .066, .074]) + back ** 2 * np.interp(t, [0, .25, .45, .7, 1], [.002, .006, .018, .045, .038])
        lump = .0050 * np.sin(5 * a + 9 * t + 1.7 * np.sin(2 * a)) + .0035 * np.sin(11 * a - 7 * t)
        rows.append(c0 + d * (rn + o + lump)[:, None] + V(0, 1, 0) * (h + lump * .8)[:, None])
    G = smooth_grid(np.array(rows), 1, .3, wrap=True)
    for k in range(4, nr):
        G[k] = top_s.push_out(G[k], .008 if k < nr - 1 else .003, 2)
    G = np.concatenate([G, G[-1:] - (d * .006 + V(0, .002, 0))[None]])
    return G


HOOD = build_hood()


# leaf cape: five rows of leather leaves on the left shoulder, the bow side
def build_leaves():
    """Leaves with a ridge, laid like shingles from below upwards; returns [(rest grid, weights point, row, number)]."""
    sheet = Surface(np.concatenate([MOSS.reshape(-1, 3), RUST.reshape(-1, 3), pose_v(sh_v, sh_w), HOOD.reshape(-1, 3)]),
                    np.concatenate([tri_faces(grid_faces(21, 15)), tri_faces(grid_faces(19, 11)) + 315, tri_faces(sh_f) + 524, tri_faces(grid_faces(26, 10, True)) + 524 + len(sh_v)]))
    c0 = P['upperArmL'] + V(-.040, -.050, -.004)
    rl, out = np.random.default_rng(19), []
    axis = norm(V(.52, 1, -.02))                                    # through neck and shoulder
    ex = norm(np.cross(axis, V(0, 0, 1)))
    ex = ex if ex[0] > 0 else -ex
    ez = np.cross(ex, axis)
    ez = ez if ez[2] > 0 else -ez
    for row in range(4, -1, -1):                                    # 0 = uppermost
        n = 5 + row
        for k in range(n):
            az = lerp(-1.95, 1.95, (k + (.5 if row % 2 else .25) + rl.normal(0, .06)) / n)
            phi = math.radians(12 + 17.5 * row + rl.normal(0, 1.5))
            q = axis * math.cos(phi) + (ex * math.cos(az) + ez * math.sin(az)) * math.sin(phi)
            root = sheet.out(c0, q, .4, default=c0 + q * .12)
            L_, W_ = rl.uniform(.070, .080) * (1 + .05 * row), rl.uniform(.026, .031) * (1 + .04 * row)
            down = norm((ex * math.cos(az) + ez * math.sin(az)) * math.cos(phi) - axis * math.sin(phi) + V(0, -.45, 0))
            down = norm(down - q * np.dot(down, q) * .8 + V(0, -.12, 0))
            sd = norm(np.cross(q, down)) * (1 if rl.random() < 2 else 1)
            up = np.cross(down, sd)
            up = up if np.dot(up, q) > 0 else -up
            rows_, tw = [], rl.normal(0, .10)
            sd = norm(sd + down * tw)
            for t, w_ in ((0, .35), (.22, .90), (.50, 1.0), (.78, .62), (1.0, .02)):
                c = root + down * L_ * t + up * (.0060 + .016 * math.sin(t * 1.7) - .008 * t * t)
                near, nn = sheet.near(c)
                gap = np.dot(c - near, q)
                if gap < .007 + .003 * (4 - row) * .6:
                    c = c + q * (.007 + .003 * (4 - row) * .6 - gap)
                rows_.append([c + sd * W_ * w_ * x + up * (-.0055 * abs(x) * w_ + .0010) for x in (-1, 0, 1)])
            out.append((np.array(rows_), root, row, k))
    return out


LEAVES = build_leaves()
# everything sewn in the rest pose gets weights and goes back into the bind pose
moss_w, rust_w = cloth_weights(MOSS.reshape(-1, 3), MOSS_M.reshape(-1, 2)), cloth_weights(RUST.reshape(-1, 3), RUST_M.reshape(-1, 2))
hi_m = [(ck_hi, ck_hm)]
ck_hw = cloth_weights(ck_hi, ck_hm)
CK_HB = unskin(ck_hi, ck_hw)
_r_sh = (pose_v(sh_v, sh_w), sh_f, wpad(sh_w))
_h = HOOD.reshape(-1, 3)
hw_ = transfer_weights(_h, *_r_sh)[:, :len(rig.names)] * .35
k_ = rig.names.index
hood_w = hw_ + rig.mix(len(_h), chest=np.full(len(_h), .72), neck=np.where(np.arange(len(_h)) < 26 * 4, .28, .0)) * .65
hood_w /= hood_w.sum(1, keepdims=True)
np.put_along_axis(hood_w, np.argsort(-hood_w, 1)[:, 4:], 0, 1)
hood_w /= hood_w.sum(1, keepdims=True)
add('hood', CLOTHMAT, unskin(_h, hood_w).reshape(HOOD.shape), hood_w, wrap=True, kind='hood')
leaf_g = []
for i, (G, root, row, k) in enumerate(LEAVES):
    w1 = transfer_weights(root[None], *_r_sh)[:, :len(rig.names)]
    w2 = rig.mix(1, chest=np.array([.35]), shoulderL=np.array([.40]), upTwistL=np.array([.25]))
    w = w1 * lerp(.35, .75, row / 4) + w2 * (1 - lerp(.35, .75, row / 4))
    np.put_along_axis(w, np.argsort(-w, 1)[:, 4:], 0, 1)
    w = np.repeat(w / w.sum(1, keepdims=True), G.shape[0] * G.shape[1], 0)
    p = add(f'leaf{i}', GEARMAT, unskin(G.reshape(-1, 3), w).reshape(G.shape), w, kind='leaf', check=False)
    if np.dot(p.nrm.mean(0), unskin((G[2, 1] + (root - P['upperArmL']) * .0)[None], w[:1])[0] - J['upperArmL'] + V(.0, .05, 0)) < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    p.row, p.num = row, k
# amber brooch on the left collar bone, holds the cloaks
o_f = norm(V(.35, .25, 1))
_br = Surface(pose_v(parts['hood'].pos, parts['hood'].w), parts['hood'].tris).out(V(.045, YR0 - .040, 0), V(.10, .0, 1), .4) + o_f * .001
_bw = transfer_weights(_br[None], HOOD.reshape(-1, 3), grid_faces(26, 10, True), hood_w)
G = dome(_br, o_f, .0185, .006, 10)
add('broochrim', GEARMAT, unskin(G.reshape(-1, 3), np.repeat(_bw, 40, 0)).reshape(G.shape), np.repeat(_bw, 40, 0), wrap=True, kind='brass')
GEM = dome(_br + o_f * .0040, o_f, .0125, .0065, 10)
GEM = (unskin(GEM.reshape(-1, 3), np.repeat(_bw, 40, 0)).reshape(GEM.shape), np.repeat(_bw, 40, 0))

# ---- the braid lies over hood and vest; rings and beads in it ----------------------------------------------------------------------------------------------
_o = [(parts['hood'].pos, parts['hood'].tris), (ve_v, tri_faces(ve_f)), (body.v, tri_faces(body.f[bf]))]
braid = lay_braid(Surface(np.concatenate([o[0] for o in _o]), np.concatenate([o[1] + n for o, n in zip(_o, np.cumsum([0] + [len(o[0]) for o in _o]))])))
join_hair()
log('braid', len(braid.tris), 'length', round(BRAID_L, 3))
rig.socket('head', 'head', V(0, hair_all.pos[:, 1].max() + P['head'][1] - J['head'][1] + .03, MID[2]))
for k, s in enumerate((.018, BRAID_L * .47, BRAID_L - .036)):
    p_, d_, sd_, up_ = braid_frame(s)
    R = float(BR_R(s)) * (1.02 if k < 2 else 1.25)
    h_ = (.012, .009, .013)[k]
    lathe(f'ring{k}', p_, d_, sd_, up_, [(-h_, R * .86), (-h_ * .9, R + .0012), (-h_ * .3, R + .0026), (h_ * .3, R + .0026), (h_ * .9, R + .0012), (h_, R * .86)], 8, 'ringband', lambda G: zopf_weights(np.full(G.shape[0] * G.shape[1], s)), .90)
for k, s in enumerate((.36, .69, .76)):                                             # small beads knotted into the crossings
    p_, d_, sd_, up_ = braid_frame(s * BRAID_L)
    c_ = p_ + (up_ * .72 + sd_ * (.62 if k % 2 else -.62)) * float(BR_R(s * BRAID_L))
    G = np.array([[c_ + d_ * h + (sd_ * math.cos(x) + up_ * math.sin(x)) * r for x in np.linspace(0, 2 * math.pi, 5, endpoint=False)] for h, r in ((-.0050, .0014), (-.0028, .0044), (.0028, .0044), (.0050, .0014))])
    add(f'bead{k}', GEARMAT, G, zopf_weights(np.full(20, s * BRAID_L)), wrap=True, kind='bead')


# ==== parts, atlases, textures ====================================================================================================================
def clip(v, f, d, w, keep=None):
    """The part of a mesh where d <= 0, cut exactly along the zero line -> vertices, triangles, weights, cut edge as closed or open lines."""
    t = tri_faces(f)
    V_, W_, F_, new, cut = list(v), list(w), [], {}, []

    def mid(i, j):
        k = (min(i, j), max(i, j))
        if k not in new:
            x = np.clip(d[k[0]] / (d[k[0]] - d[k[1]]), .02, .98)
            new[k] = len(V_)
            V_.append(lerp(v[k[0]], v[k[1]], x))
            W_.append(lerp(w[k[0]], w[k[1]], x))
        return new[k]
    for q in t:
        s = [d[i] <= 0 for i in q]
        if all(s):
            F_.append(tuple(q))
        elif any(s):
            k = s.index(True) if sum(s) == 1 else s.index(False)
            a_, b_, c_ = q[k], q[(k + 1) % 3], q[(k + 2) % 3]
            m1, m2 = mid(a_, b_), mid(a_, c_)
            if sum(s) == 1:
                F_.append((a_, m1, m2))
            else:
                F_ += [(m1, b_, c_), (m1, c_, m2)]
            cut.append((m1, m2))
    F_ = np.array(F_)
    v2, f2, used = compact(np.array(V_), F_)
    back = {int(o): i for i, o in enumerate(used)}
    link = {}
    for a_, b_ in cut:
        if a_ in back and b_ in back and a_ != b_:
            link.setdefault(back[a_], set()).add(back[b_])
            link.setdefault(back[b_], set()).add(back[a_])
    lines, left = [], set(link)
    while left:
        s0 = next((i for i in left if len(link[i] & left) < 2), next(iter(left)))
        ln = [s0]
        left.discard(s0)
        while True:
            n_ = [x for x in link[ln[-1]] if x in left]
            if not n_:
                break
            ln.append(n_[0])
            left.discard(n_[0])
        lines.append((ln, len(ln) > 4 and ln[0] in link[ln[-1]]))
    return v2, f2, np.array(W_, np.float32)[used], lines


def resample(q, n, closed):
    q = np.r_[q, q[:1]] if closed else np.asarray(q)
    ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    out = np.array([[np.interp(x, ln, q[:, j]) for j in range(3)] for x in np.linspace(0, ln[-1], n, endpoint=not closed)])
    return smooth_grid(out[:, None].repeat(3, 1).transpose(1, 0, 2), 2, .5, wrap=closed)[1]


def piping(name, v, w, lines, surf, r, step, kind='binding', material=GEARMAT, longest=0.05):
    """Leather binding along the cut edges of a garment."""
    for k, (ln, closed) in enumerate(lines):
        q = v[ln]
        L_ = np.linalg.norm(np.diff(q, axis=0), axis=1).sum()
        if L_ < longest:
            continue
        q = resample(q, max(5, int(L_ / step)), closed)
        n_ = norm(smooth_grid(np.array([surf.near(x)[1] for x in q])[:, None].repeat(3, 1), 1)[:, 1])
        G = cord(q + n_ * r * .35, n_, r, 3, closed)
        add(f'{name}{k}', material, G, on_trunk(G), kind=kind)


def piece_part(name, material, v, f, lab, down, w, ratio, kind, rims=False):
    f = np.asarray(f)
    if f.shape[1] == 3:
        fuv, uv, tp = unwrap_pieces(v, np.c_[f, f[:, 2]], lab, down)
        p = Part.from_faces(name, material, v, f, fuv[:, :3], uv, w)
    else:
        fuv, uv, piece = unwrap_pieces(v, f, lab, down)
        p = Part.from_faces(name, material, v, f, fuv, uv, w)
        tp = np.concatenate([piece, piece])
    p.piece = np.zeros(len(p.pos), int)
    if len(tp) == len(p.tris):                                      # fewer when faces were degenerate
        p.piece[p.tris.ravel()] = np.repeat(tp, 3)
    if ratio < 1:
        p = decimate_part(p, ratio, boundary_of(p) if rims else None)
    p.kind = kind
    parts[name] = p
    return p


def hidden_by(c, n, surf, reach):
    """Points that have a surface close in front of them."""
    return np.array([surf.bvh.ray_cast(tuple(p + q * .0005), tuple(q), reach)[0] is not None for p, q in zip(c, n)])


rimw = lambda v, f: vertex_normals(v, f)
# vest: cut out at neck and arms, bound with cord, laced in front
d_ = np.maximum(neckline(ve_v - V(0, .0, 0)) + .012, np.maximum(arm_cut(ve_v, 'L'), arm_cut(ve_v, 'R')))
d_ = np.where((ve_v[:, 2] <= 0) & (d_ < .05), np.maximum(ve_v[:, 1] - (Y_NECK - .016), np.maximum(arm_cut(ve_v, 'L'), arm_cut(ve_v, 'R'))), d_)
vc_v, vc_f, vc_w, lines = clip(ve_v, ve_f, d_, ve_w)
lines_v = lines
piping('vbind', vc_v, vc_w, lines, SV, .0042, .030)
c = vc_v[vc_f].mean(1)
n = norm(np.cross(vc_v[vc_f[:, 1]] - vc_v[vc_f[:, 0]], vc_v[vc_f[:, 2]] - vc_v[vc_f[:, 0]]))
m = c[:, 1] > Y_BELT - .012
lab = np.where(n[:, 2] > -.05, np.where(c[:, 0] > 0, 0, 1), 2)
piece_part('vest', GEARMAT, vc_v, vc_f[m], lab[m], {k: (0, -1, 0) for k in range(3)}, vc_w, .56, 'vest', True)
ys = np.linspace(Y_V - .034, Y_BELT + .055, 9)
q = np.array([SV.out(V((.0125 if k % 2 else -.0125), y, 0), V(0, 0, 1)) for k, y in enumerate(ys)])
for nm, sgn in (('a', 1), ('b', -1)):                               # two crossing cords
    q = np.array([SV.out(V(sgn * (.0125 if k % 2 else -.0125), y, 0), V(0, 0, 1)) for k, y in enumerate(ys)])
    n_ = np.array([norm(SV.near(x)[1]) for x in q])
    G = cord(q + n_ * .0022, n_, .0021, 3)
    add('lace' + nm, GEARMAT, G, on_trunk(G), kind='lace')

# shirt: only what looks out from under the vest
d_ = np.maximum(neckline(sh_v), sh_v[:, 1] - (Y_NECK + .002))
sc_v, sc_f, sc_w, lines = clip(sh_v, sh_f, d_, sh_w)
piping('sbind', sc_v, sc_w, lines, SHS, .0030, .030, 'linen', CLOTHMAT)
c = sc_v[sc_f].mean(1)
n = norm(np.cross(sc_v[sc_f[:, 1]] - sc_v[sc_f[:, 0]], sc_v[sc_f[:, 2]] - sc_v[sc_f[:, 0]]))
VC = Surface(vc_v, vc_f)
_cutline = np.array([vc_v[i_] for ln, _ in lines_v for i_ in ln])                              # hidden = lies under the vest and not near its edge
_nr = np.array([VC.near(p_)[0] for p_ in sc_v])
vn_ = (np.linalg.norm(_nr - sc_v, axis=1) < .024) & (nearest(_nr, _cutline)[1][:, 0] > .024)
t_arm = np.max([arm_param(c, s)[0] * (np.sign(c[:, 0]) == g_) for s, g_ in SIDES], 0)
m = ~vn_[sc_f].any(1) & (t_arm < 1.50) & (c[:, 1] > Y_BELT + .02)
lab, down = np.where(n[:, 2] > -.05, np.where(c[:, 0] > 0, 0, 1), 2), {k: (0, -1, 0) for k in range(3)}
for s, g_, k in (('L', 1, 3), ('R', -1, 5)):
    t, ax = arm_param(c, s)
    hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
    lab = np.where((t > .17) & (np.sign(c[:, 0]) == g_), np.where((c - ax) @ hinge > 0, k, k + 1), lab)
    down[k] = down[k + 1] = J['hand' + s] - J['upperArm' + s]
shp = piece_part('shirt', CLOTHMAT, sc_v, sc_f[m], lab[m], down, sc_w, .52, 'shirt')

# trousers: nobody sees the seat under the skirt
c = tr_v[tr_f].mean(1)
turn, up_ = np.arctan2(np.abs(c[:, 0]), c[:, 2]), c[:, 1] - J['thighL'][1]
seat = (up_ > -.05) & (turn > np.radians(lerp(34, 3, smoothstep(-.06, .02, up_))))
f = tr_f[~seat]
c = tr_v[f].mean(1)
lab = np.where(c[:, 0] > 0, 0, 2) + (vertex_normals(tr_v, tr_f)[f].mean(1)[:, 2] < 0)
piece_part('trousers', CLOTHMAT, tr_v, f, lab, {k: (0, -1, 0) for k in range(4)}, tr_w, .48, 'trousers')

lab = (vertex_normals(bo_v, bo_f)[bo_f].mean(1)[:, 0] > 0).astype(int)
piece_part('bootL', GEARMAT, bo_v, bo_f, lab, {0: (0, -1, 0), 1: (0, -1, 0)}, bo_w, .50, 'boot')
for n_ in [k for k in parts if k.startswith(('boot', 'sole')) and k.endswith('L')]:
    mirror(parts[n_], n_[:-1] + 'R')


def skirt_parts():
    NC, NR, vent = SKN
    ang, tt, right = sk_meta[:, 1], sk_meta[:, 2], sk_meta[:, 0] == 1
    w = skirt_weights()
    nn = vertex_normals(sk_v, sk_f)
    if (nn * (sk_v * [1, 0, 1])).sum() < 0:
        nn = -nn
    inner = sk_v - nn * (.0045 * smoothstep(0, .12, tt))[:, None]
    for h, g_ in SK_SIDES:
        I = np.array([[sk_idx[h, r, c_] for c_ in range(NC)] for r in range(NR)])
        G = sk_v[I]
        fl = np.dot(np.cross(G[1, 0] - G[0, 0], G[0, 1] - G[0, 0]), nn[I[0, 0]]) < 0
        for nm, V_, N_, st_ in (('skirt', sk_v, nn, 1), ('sklining', inner, -nn, 3)):
            uvg = grid_uv(G[::st_, ::st_])
            fu = grid_faces(uvg.shape[1], uvg.shape[0])
            ff = I[::st_, ::st_].ravel()[fu]
            if fl != (st_ > 1):
                ff, fu = ff[:, ::-1], fu[:, ::-1]
            q = Part.from_faces(nm + 'LR'[h], GEARMAT, V_, ff, fu, uvg.reshape(-1, 2), w, normals=N_)
            q.kind = nm
            q.param = np.c_[ang[q.src] / math.pi, tt[q.src]]
            e_front = np.linalg.norm(q.pos - sk_v[I[:, 0]][np.clip(np.round(tt[q.src] * (NR - 1)).astype(int), 0, NR - 1)], axis=1)
            q.edge = np.minimum(e_front, (1 - tt[q.src]) * (Y_BELT - Y_HEM))
            parts[q.name] = q
        loop = [I[r, 0] for r in range(2, NR)] + [I[NR - 1, c_] for c_ in range(1, NC)] + [I[r, NC - 1] for r in range(NR - 2, vent - 1, -1)]
        rim_strip('skrim' + 'LR'[h], GEARMAT, sk_v, inner, np.array(loop), w, sk_v[I[6, 3]], 'sklining')


SK_SIDES = ((0, 1), (1, -1))


def rim_strip(name, material, V_, inner, lo_, w, inside, kind):
    """Closes the thickness of a cloth along a line of its border."""
    m = len(lo_)
    ps = np.concatenate([V_[lo_], inner[lo_]])
    ff = np.array([[i, i + 1, m + i + 1, m + i] for i in range(m - 1)])
    k = m // 3
    if np.dot(np.cross(V_[lo_[k + 1]] - V_[lo_[k]], inner[lo_[k]] - V_[lo_[k]]), V_[lo_[k]] - inside) < 0:
        ff = ff[:, ::-1]
    U = np.concatenate([np.c_[np.arange(m) * .012, np.zeros(m)], np.c_[np.arange(m) * .012, np.full(m, .006)]])
    q = Part.from_faces(name, material, ps, ff, ff, U, w[np.r_[lo_, lo_]])
    q.kind, q.edge, q.param = kind, np.zeros(len(q.pos)), np.zeros((len(q.pos), 2))
    parts[name] = q
    return q


skirt_parts()


def cloak_part(name, G, M_, w, skip):
    """Outer cloth, lining and the edges of one cloak. `where` = position in the rest pose, for painting."""
    NR, NC, w = *G.shape[:2], wpad(w)
    pos = unskin(G.reshape(-1, 3), w)
    f = grid_faces(NC, NR)
    nr_ = vertex_normals(G.reshape(-1, 3), f)
    if (nr_ * ((G.reshape(-1, 3) - V(0, 1, 0)) * [1, 0, 1])).sum() < 0:
        f, nr_ = f[:, ::-1], -nr_
    nn = vertex_normals(pos, f)
    mm = M_.reshape(-1, 2)
    v1 = M_[-1, :, 1]
    t_ = mm[:, 1] / np.tile(v1, NR)
    inner_r = G.reshape(-1, 3) - nr_ * (.0050 * smoothstep(0, .10, t_))[:, None]
    inner = unskin(inner_r, w)
    len_ = np.linalg.norm(np.diff(G, axis=0), axis=2).sum(0)
    edge = np.minimum((1 - np.abs(np.tile(np.linspace(-1, 1, NC), NR))) * .55, (1 - t_) * np.tile(len_, NR))
    for nm, V_, st, kd in ((name, pos, 1, 'cloak'), (name + '_in', inner, 2, 'cllining')):
        cs, rs = np.unique(np.r_[np.arange(0, NC, st), NC - 1]), np.unique(np.r_[np.arange(0, NR, st), NR - 1])
        S = np.arange(NR * NC).reshape(NR, NC)[np.ix_(rs, cs)]
        fu = grid_faces(len(cs), len(rs))
        flip = (f[0] != grid_faces(NC, NR)[0]).any() != (st > 1)
        fu = fu[:, ::-1] if flip else fu
        q = Part.from_faces(nm, CLOTHMAT, V_, S.ravel()[fu], fu, grid_uv(G[np.ix_(rs, cs)]).reshape(-1, 2), w, normals=nn if st == 1 else -nn)
        q.kind, q.param, q.edge, q.where = kd + '_' + name, np.c_[mm[q.src, 0], t_[q.src]], edge[q.src], G.reshape(-1, 3)[q.src]
        parts[nm] = q
    I = np.arange(NR * NC).reshape(NR, NC)
    loop = np.r_[I[skip:, 0], I[-1, 1:], I[-2:skip - 1:-1, -1]]
    q = rim_strip(name + '_rim', CLOTHMAT, pos, inner, loop, w, pos[I[NR // 2, NC // 2]], 'clrim_' + name)
    q.where = G.reshape(-1, 3)[np.r_[loop, loop]][q.src]


cloak_part('moss', MOSS, MOSS_M, moss_w, 3)
cloak_part('rust', RUST, RUST_M, rust_w, 2)
for k, p in list(parts.items()):                                    # feathers and hanging leaves are seen from both sides
    if p.kind == 'fletch' or (p.kind == 'leaf' and p.row == 4):
        p.tris = np.concatenate([p.tris, p.tris[:, ::-1]])
same = lambda a_, b_: setattr(parts[a_], 'twin', b_) if len(parts[a_].uv) == len(parts[b_].uv) else print('no twin', a_, b_)
same('limbL', 'limbU'), same('hornL', 'hornU'), same('stringL', 'stringU')
for k in parts:
    if k.startswith('qa') or (k.startswith('arrow_f') and k != 'arrow_f0'):
        same(k, 'arrow_s' if k.endswith('_s') else 'arrow_f0')
    if k.startswith('bead') and k != 'bead0':
        same(k, 'bead0')
    if k in ('bracerR', 'brstrap0R', 'brstrap1R', 'brstrap1L'):
        same(k, {'bracerR': 'bracerL'}.get(k, 'brstrap0L'))
_first = {}
for k, p in parts.items():
    if p.kind == 'leaf':
        p.kind = f'leaf{p.row}'
        i = _first.setdefault((p.row, p.num % 2), k)
        if i != k:
            same(k, i)

CP = [p for p in parts.values() if p.material == CLOTHMAT]
GP = [p for p in parts.values() if p.material == GEARMAT]


def layout(plist, density, margin=.003, rotate=()):
    real = [p for p in plist if not getattr(p, 'twin', None)]
    s = pack_parts(real, margin, density, rotate)
    by = {p.name: p for p in real}
    for p in plist:
        if getattr(p, 'twin', None):
            p.uv, p.texels, p.metric = by[p.twin].uv.copy(), by[p.twin].texels, by[p.twin].metric
    return s


layout(CP, {'moss_in': .40, 'rust_in': .40, 'trousers': .62, 'shirt': .85, 'hood': .85, 'moss_rim': .4, 'rust_rim': .4, **{k: .5 for k in parts if k.startswith('sbind')}})
layout(GP, {'vest': 1.0, 'skirtL': .78, 'skirtR': .78, 'skliningL': .3, 'skliningR': .3, 'skrimL': .4, 'skrimR': .4, 'limbU': 1.0, 'stringU': .15, 'arrow_s': .6, 'arrow_f0': 1.2, 'belt': .85, 'strap': .8, 'soleL': .5, 'buckle': 1.6, 'broochrim': 1.8, 'button': 1.6,
            **{k: 1.5 for k in parts if k.startswith(('leaf', 'ring', 'bead'))}, **{k: .5 for k in parts if k.startswith(('vbind', 'lace', 'charm'))}}, rotate=('limbU', 'stringU', 'arrow_s'))
log('cloth', sum(len(p.tris) for p in CP), {p.name: len(p.tris) for p in CP})
_t = {}
for p in GP:
    _t[p.kind] = _t.get(p.kind, 0) + len(p.tris)
log('gear', sum(len(p.tris) for p in GP), _t)


def glow_parts():
    out = []
    c0, ax, e1, e2 = DROP
    prof = ((.010, .0080), (.020, .0128), (.034, .0165), (.048, .0160), (.060, .0110), (.068, .0010))
    G = np.array([[c0 + ax * h + (e1 * math.cos(x) + e2 * math.sin(x)) * r for x in np.linspace(0, 2 * math.pi, 9, endpoint=False)] for h, r in prof])
    for nm, G_, w, (u0, u1) in (('drop', rig.to_bind('w_bow', G), 'w_bow', (0, .5)), ('gem', *GEM, (.5, 1))):
        nr, nc = G_.shape[:2]
        uu, vv = np.meshgrid(np.linspace(u0 + .02, u1 - .02, nc + 1), np.linspace(.02, .98, nr))
        p = grid_part(nm, 'glow_glass', G_, wrap=True, uv=np.stack([uu, vv], -1), w=rig.one(nr * nc, w) if isinstance(w, str) else w)
        q_ = p.pos[p.tris] - p.pos.mean(0)
        if np.einsum('ij,ij', np.cross(q_[:, 0], q_[:, 1]), q_[:, 2]) < 0:
            p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
        out.append(p)
    return out


def paint_glow(size=128):
    """Amber: dark at the rim, a slow light inside, a few bubbles."""
    v, u = np.mgrid[0:size, 0:size] / size
    q = np.stack([u * 5, v * 4, u * 0], -1).reshape(-1, 3)
    a = fbm(q, 4, 5).reshape(size, size)
    heat = np.where(u < .5, np.exp(-((v - .60) / .24) ** 2), .10 + .40 * smoothstep(.2, 1, v)) * (.55 + .9 * a)
    heat = np.clip(heat + .5 * smoothstep(.70, .78, fbm(q * 5, 2, 9).reshape(size, size)), 0, 1.2)[..., None]
    return np.clip(np.array([.62, .22, .04]) * .35 + heat * np.array([1.0, .52, .13]), 0, 1).astype(np.float32)


# ---- textures ----------------------------------------------------------------------------------------------------------------------------------------
def attr_maps(plist, size):
    """Per-texel attributes of every part: pos, normal, param, edge, metric uv, metres per texel, kind id."""
    A, M, K = np.zeros((size, size, 16), np.float32), np.zeros((size, size), bool), np.full((size, size), -1, np.int16)
    plist = [p for p in plist if not getattr(p, 'twin', None)]
    kinds_ = sorted({p.kind for p in plist})
    for k in kinds_:
        ps = [p for p in plist if p.kind == k]
        for p in ps:
            if not hasattr(p, 'param'):
                p.param = np.zeros((len(p.pos), 2))
            if not hasattr(p, 'edge'):
                p.edge = np.full(len(p.pos), .05)
        z2 = lambda p: np.zeros((len(p.pos), 2))
        at_ = np.concatenate([np.c_[getattr(p, 'where', p.pos), p.nrm, p.param, p.edge, p.metric, 1 / (p.texels * size), p.metric - p.metric.min(0) if hasattr(p, 'size') else z2(p), np.tile(p.size, (len(p.pos), 1)) if hasattr(p, 'size') else z2(p)] for p in ps])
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
    """0..1 line profile at distance d."""
    return np.exp(-(d / w) ** 2)


def stitch(L, dist, along, depth=.0006, pitch=.0055, thread=None):
    """A row of stitches: thread dashes in a shallow groove."""
    on = (np.mod(along / pitch, 1) < .62)
    g = groove(dist, .0011)
    L.h += -depth * g + depth * 1.5 * g * on * groove(dist, .0006)
    L.col *= (1 - .22 * g * ~on)[:, None]
    L.col = lerp(L.col, L.col * 1.35 + .02 if thread is None else np.asarray(thread, np.float32), (g * on * .7)[:, None])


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


WOOL, LINEN, CORD, LEATHER, SCUFF = Textile('poly_wool_herringbone', .34), Textile('rough_linen', .16), Textile('ribbed_corduroy', .14), Textile('brown_leather', .22), Textile('fabric_leather_02', .5)
C_MOSS, C_MOSS_IN, C_RUST, C_RUST_IN, C_LINEN, C_TROUSER = (.232, .248, .150), (.120, .135, .085), (.335, .172, .102), (.185, .100, .066), (.440, .385, .290), (.235, .200, .145)
C_TRIM, MUD = (.330, .165, .090), (.275, .225, .160)


def paint_cloth(k, L):
    n1, n2 = L.noise(9, 4, 1), L.noise(48, 3, 2)
    occ = 1 - np.clip(L.ao, 0, 1)
    y = L.p[:, 1]
    moss = k.endswith('_moss') or k == 'hood'
    if k in ('hood',) or k.startswith(('cloak_', 'clrim_')):
        tone, fade = (C_MOSS, (.375, .385, .255)) if moss else (C_RUST, (.440, .275, .175))
        L.fabric(WOOL, tone, 1.3)
        L.det = lerp(np.array([.5, .5, 1], np.float32), L.det, .7)
        L.rough = np.clip(.88 + (n2 - .5) * .1, 0, 1)
        L.col *= (1 + (n1 - .5) * .42 + (n2 - .5) * .18)[:, None]
        L.col *= 1 + (L.noise(5, 3, 12) - .5)[:, None] * np.array([.20, .0, -.14])
        L.cover(fade, .34 * smoothstep(.30, .95, L.n[:, 1]) + .18 * smoothstep(.58, .82, n1))                                  # sun and rain on the shoulders
        L.tint((.42, .42, .42), occ * .60)
        cr = np.abs(fbm(L.p.astype(float) * [26, 9, 26], 4, 23) - .5) * 2                                                     # lying creases
        cm = smoothstep(.40, .75, L.noise(4, 2, 24))
        L.h += (n2 - .5) * .0010 - .0028 * np.exp(-(cr / .10) ** 2) * cm
        L.tint((.78, .77, .75), .5 * np.exp(-(cr / .08) ** 2) * cm)
    if k == 'hood':
        L.h += .0030 * np.sin(L.mv * 120 + 6 * n1) * (n1 > .3)
        L.tint((.45, .44, .42), np.exp(-(L.edge / .012) ** 2) * .5)
        stitch(L, np.abs(L.edge - .012), L.mu, .0006, .008, (.52, .43, .28))
    if k.startswith('cloak_'):
        cf_ = np.clip(cloak_folds(L.prm[:, 0], L.prm[:, 1]) / .035, -1, 1)
        L.tint((.45, .44, .45), np.clip(-cf_ * 1.4, 0, 1) * .55)
        band = 1 - smoothstep(.0125, .0135, L.edge)                                                                           # turned hem, big stitches
        L.h += .0010 * band
        L.cover(np.array(C_TRIM) * (.95 if moss else .55), band * .80)
        stitch(L, np.abs(L.edge - .0155), L.mu + L.mv, .0007, .0105, (.60, .50, .32))
        u_ = np.mod(L.mu / .062, 1) - .5                                                                                      # a row of small sewn leaves above the hem
        lv = np.maximum(np.abs(u_ * .062) * 1.0 - .0095 * np.sqrt(np.clip(1 - ((L.edge - .034) / .013) ** 2, 0, 1)), np.abs(L.edge - .034) - .013)
        ring = np.exp(-(lv / .0011) ** 2) + .8 * np.exp(-(u_ * .062 / .0009) ** 2) * (np.abs(L.edge - .034) < .011)
        L.cover((.58, .47, .27) if moss else (.62, .42, .22), np.clip(ring, 0, 1) * .62 * (L.prm[:, 1] > .55) * smoothstep(.15, .45, n2 + .2))
        L.h += .0007 * np.clip(ring, 0, 1) * (L.prm[:, 1] > .55)
    if k.startswith('cllining'):
        L.fabric(LINEN, C_MOSS_IN if moss else C_RUST_IN, 1.0)
        L.col *= (.75 + .7 * (n1 - .25))[:, None]
    if k.startswith(('cloak_', 'cllining_', 'clrim_')):
        dist = L.edge if not k.startswith('clrim') else L.edge + .02
        low = 1 - smoothstep(.62, .95, y)
        dust = (1 - smoothstep(.0, .26, dist)) * (.45 + .9 * (n1 - .3)) * low
        L.cover(MUD, dust * .55)
        a_ = L.prm[:, 0]
        if not k.startswith('clrim'):
            bottom = L.prm[:, 1] > .80
            ragged = .002 + .030 * np.interp(a_, np.linspace(-1, 1, 50), np.random.default_rng(6 + moss).uniform(0, 1, 50) ** 5) + (fbm(np.stack([a_ * 45, a_ * 0, a_ * 0], -1), 3, 35) - .45) * .012
            L.alpha = np.where((dist < ragged) & bottom, 0, 1).astype(np.float32)
            L.tint((.50, .45, .42), (1 - smoothstep(0, .012, dist - ragged)) * bottom)
    if k in ('shirt', 'linen'):
        L.fabric(LINEN, C_LINEN, 1.0)
        L.rough = .84 + (n2 - .5) * .12
        L.col *= (1 + (n1 - .5) * .28 + (n2 - .5) * .12)[:, None]
        L.tint((.66, .57, .45), smoothstep(.45, .80, L.noise(20, 4, 5)) * .45)
        L.tint((.50, .44, .38), occ * .65)
        L.h += (n2 - .5) * .0006
        for s in 'LR':
            t, ax = arm_param(L.p.astype(float), s)
            m = np.sign(L.p[:, 0]) == (1 if s == 'L' else -1)
            hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
            sm = np.where(m & (t > .17), np.abs((L.p - ax) @ hinge), 1)
            L.h -= .0009 * groove(sm, .0014)
            stitch(L, np.abs(sm - .004), t * .28)
            L.tint((.72, .64, .52), np.where(m, smoothstep(1.2, 1.5, t), 0) * .5)
    if k == 'trousers':
        L.fabric(CORD, C_TROUSER, .8)
        L.col *= (1 + (n1 - .5) * .4 + (n2 - .5) * .15)[:, None]
        L.tint((.5, .48, .46), occ * .6)
        L.cover((.36, .32, .25), .5 * np.exp(-((y - KNEE - .03) / .06) ** 2) * (L.n[:, 2] > .3) * n1 * 1.6)


SCR = scratches(1024, 1500)
SCRF = lambda L, t: sample(SCR, L.mu / t, L.mv / t)[:, 0]
LEAF_IN, LEAF_OUT = np.array([.310, .168, .078]), np.array([.275, .305, .158])
TONES = {'boot': (.215, .125, .072), 'belt': (.150, .092, .058), 'strap': (.150, .092, .058), 'pouch': (.205, .115, .064), 'flap': (.235, .130, .072), 'bootcuff': (.330, .165, .090), 'sole': (.060, .045, .036), 'grip': (.260, .120, .062),
         'bracer': (.235, .130, .072), 'vest': (.300, .155, .082), 'skirt': (.225, .240, .145), 'sklining': (.120, .105, .070), 'binding': (.140, .085, .052), 'lace': (.480, .400, .270), 'quiver': (.205, .115, .066), 'ringband': (.360, .165, .080)}


def paint_gear(k, L):
    n1, n2, n3 = L.noise(14, 4, 1), L.noise(75, 3, 2), L.noise(300, 2, 3)
    wear = 1 - smoothstep(.0008, .0042, L.edge + (n2 - .5) * .004)
    occ = 1 - np.clip(L.ao, 0, 1)
    y = L.p[:, 1]
    leaf = k.startswith('leaf')
    if k in TONES or leaf:
        tone = np.array(TONES[k]) if not leaf else lerp(LEAF_IN, LEAF_OUT, int(k[4]) / 4)
        L.fabric(LEATHER, tuple(tone), 1.25)
        sc = luminance(SCUFF.at(L.mu, L.mv)[0])
        sc = np.clip((sc / sc.mean() - 1) * 1.6, -.6, 1.2)
        L.rough = np.clip(.54 + (n2 - .5) * .25 + .12 * n1 - .1 * sc, .28, .9)
        L.col *= (1 + (n1 - .5) * .45 + sc * .28)[:, None]
        L.cover(tone * 1.9 + .03, (wear * .65 + .30 * smoothstep(.62, .8, n2) * smoothstep(.45, .7, n1)) * (k not in ('sklining', 'lace')))
        L.cover(tone * 1.7, SCRF(L, .30) * .32)
        L.tint((.42, .40, .38), occ * .85)
        L.h += (n2 - .5) * .0006 - SCRF(L, .30) * .00015
    if leaf:                                                          # midrib, veins, pale tip
        x_, t_ = (L.prm[:, 0] - .5) * 2, L.prm[:, 1]
        L.h += .0009 * groove(x_, .10) - .0007 * groove(np.abs(x_) - .16, .07)
        ve = np.abs(np.mod(t_ * 7 - np.abs(x_) * 1.6, 1) - .5)
        L.h -= .0006 * np.exp(-(ve / .09) ** 2) * (np.abs(x_) > .12)
        L.tint((.62, .60, .56), np.exp(-(ve / .09) ** 2) * .5 + groove(np.abs(x_) - .16, .07) * .5)
        L.cover(tone * 1.75 + .03, smoothstep(.55, 1, t_) * .55 + groove(np.abs(x_) - 1, .14) * .5)
        L.tint((.45, .42, .40), (1 - smoothstep(0, .35, t_)) * .6)
    if k == 'vest':
        x = L.p[:, 0]
        fr_ = np.where((L.n[:, 2] > 0) & (y < Y_V + .01), np.abs(x), 1)
        L.h -= .0022 * groove(fr_, .0022)                             # closure under the lacing
        L.tint((.35, .32, .30), groove(fr_, .0040) * .8)
        eye_ = np.hypot(np.where(L.n[:, 2] > 0, np.abs(x) - .0125, 1), (np.mod((y - ys[0]) / (ys[1] - ys[0]) + .5, 1) - .5) * (ys[1] - ys[0]))
        eye_ = np.where((y < ys[0] + .005) & (y > ys[-1] - .005), eye_, 1)
        L.cover((.10, .07, .05), (eye_ < .0030) * .9)
        L.h += .0008 * groove(eye_ - .0045, .0012)
        for g_ in (1, -1):                                            # shaped seams from the armhole to the belt
            sm = np.abs(x - g_ * np.interp(y, [Y_BELT, Y_NECK - .24, Y_NECK - .12], [.062, .082, .128]))
            L.h -= .0012 * groove(sm, .0016)
            stitch(L, np.abs(sm - .0045), y, thread=(.50, .38, .22))
        cb = np.where(L.n[:, 2] < 0, np.abs(x), 1)
        L.h -= .0012 * groove(cb, .0016)
        stitch(L, np.abs(cb - .0045), y, thread=(.50, .38, .22))
        # tooled twig with leaves over the ribs, almost worn away
        a_ = np.abs(x) - .118
        tw_ = a_ - .012 * np.sin(y * 38)
        lv = np.hypot((np.mod(y / .034, 1) - .5) * .034, np.abs(tw_) - .0095) - .0062
        tool = np.exp(-(tw_ / .0011) ** 2) + np.exp(-(lv / .0010) ** 2)
        tool = np.clip(tool, 0, 1) * (L.n[:, 2] > .15) * smoothstep(Y_BELT + .02, Y_BELT + .05, y) * (1 - smoothstep(Y_NECK - .20, Y_NECK - .17, y))
        L.h -= .0011 * tool
        L.tint((.45, .40, .36), tool * .75)
    if k == 'skirt':
        band = 1 - smoothstep(.0185, .0195, L.edge)
        L.cover(np.array(C_TRIM) * (1 + (n1 - .5) * .5 + (n2 - .5) * .3)[:, None], band * .92)                                  # rust-red border
        L.h += .0010 * band
        stitch(L, np.abs(L.edge - .0155), L.mu + L.mv, thread=(.55, .44, .28))
        stitch(L, np.abs(L.edge - .0040), L.mu + L.mv, thread=(.55, .44, .28))
        ab = L.prm[:, 0]
        for a_ in (.30, .68):
            L.h -= .0011 * groove((ab - a_) * .9, .0022)
            stitch(L, np.abs((ab - a_) * .75) - .006, y, thread=(.45, .42, .28))
        dust = (1 - smoothstep(Y_HEM - .03, Y_HEM + .24, y)) * (.45 + .9 * (n1 - .3))
        L.cover(MUD, np.clip(dust * .6, 0, .6))
        L.tint((.40, .50, .34), .85 * smoothstep(.56, .74, ab))             # the back is darker, like the cloak above it
    if k == 'boot':
        mud = (1 - smoothstep(SOLE + .01, .15, y + (n1 - .5) * .13)) * (.55 + .7 * (n2 - .2))
        L.cover((.215, .165, .118), mud * .85)
        L.rough = lerp(L.rough, .93, mud)
        L.h += mud * n2 * .0008
        z = L.p[:, 2]
        seam = np.where(L.n[:, 0] > .2, np.abs(z - .008 - .05 * (.12 - y).clip(0)), 1)
        L.h -= .0012 * groove(seam, .0016)
        stitch(L, np.abs(seam - .005), y)
        cap_ = np.abs(z - (bo_v[:, 2].max() - .062)) + (y > .10)
        L.h += -.0009 * groove(cap_, .0014)
        stitch(L, np.abs(cap_ - .004), L.p[:, 0])
    if k == 'sole':
        L.rough = np.clip(L.rough + .25, 0, 1)
        L.cover((.20, .155, .11), .6 * n1)
    if k in ('belt', 'strap', 'flap', 'bootcuff', 'pouch', 'bracer', 'quiver'):
        stitch(L, np.abs(L.edge - .0052), L.mu + (L.mv if k in ('flap',) else 0), .0005, .0065, (.50, .40, .25) if k in ('flap', 'bracer', 'quiver') else None)
    if k in ('bracer', 'quiver'):                                     # tooled leaves in rows
        h_ = .046
        yy = (np.mod(L.mv / h_, 1) - .5) * h_
        xx = (np.mod(L.mu / .036 + .5 * np.mod(np.floor(L.mv / h_), 2), 1) - .5) * .036
        lv = np.abs(xx) - .010 * np.sqrt(np.clip(1 - (yy / .018) ** 2, 0, 1))
        tool = np.clip(np.exp(-(lv / .0011) ** 2) * (np.abs(yy) < .019) + np.exp(-(xx / .0009) ** 2) * (np.abs(yy) < .015), 0, 1) * (L.edge > .012)
        L.h -= .0009 * tool
        L.tint((.45, .40, .36), tool * .7)
    if k == 'lace':
        L.h += .0004 * np.sin(L.mv * 1400 + L.mu * 700)
    if k == 'grip':
        sp = L.mv / .0095 + L.prm[:, 0]
        fr_ = np.mod(sp, 1)
        L.h += .0014 * (np.minimum(fr_, .25) / .25) - .0011 * groove(np.minimum(fr_, 1 - fr_), .06)
        L.tint((.45, .4, .38), groove(np.minimum(fr_, 1 - fr_), .10))
    if k == 'ringband':
        L.h += .0006 * np.sin(L.mv * 900)
        L.cover((.58, .30, .14), wear * .5)
    if k in ('wood', 'shaft'):
        gr = fbm(np.stack([L.mu * 900, L.mv * 22, L.mu * 0], -1), 4, 3)
        base_ = np.array((.270, .150, .080) if k == 'wood' else (.440, .330, .205))
        L.col = (base_ * (1 + (gr - .5) * .9 + (n1 - .5) * .35)[:, None]).astype(np.float32)
        L.rough = np.clip(.46 + (n2 - .5) * .2, .3, .9)
        L.h += (gr - .5) * .0004
        L.tint((.45, .42, .40), occ * .6)
        if k == 'wood':                                               # sinew bindings and a burnt twig along the back
            for v0_, w_ in ((.10, .012), (.34, .010), (.60, .009)):
                b_ = np.abs(L.mv - v0_ * .75) < w_
                L.cover((.52, .44, .30), b_ * .9)
                L.h += b_ * (.0007 + .0004 * np.sin(L.mv * 3200))
            tw_ = L.mu - L.mu.mean() - .005 * np.sin(L.mv * 60)
            L.tint((.30, .26, .24), np.exp(-(tw_ / .0010) ** 2) * .8)
    if k in ('horn', 'bead'):
        gr = fbm(np.stack([L.mu * 300, L.mv * 30, L.mu * 0], -1), 3, 8)
        L.col = (np.array((.560, .490, .360) if k == 'horn' else (.46, .36, .22)) * (1 + (gr - .5) * .6 + (n2 - .5) * .25)[:, None]).astype(np.float32)
        L.rough = np.full(len(L.h), .38, np.float32)
        L.tint((.45, .40, .35), occ * .7)
    if k == 'string':
        L.col[:] = (.50, .45, .34)
        L.h += .0003 * np.sin(L.mv * 2500)
    if k == 'fletch':
        a_ = L.prm[:, 0]
        barb = fbm(np.stack([L.mu * 0, (L.mv - L.mu * .7) * 900, L.mu * 0], -1), 2, 4)
        L.col = (lerp(np.array([.60, .54, .42]), np.array([.30, .24, .16]), smoothstep(.45, .62, L.noise(30, 2, 3))[:, None]) * (.75 + .5 * barb)[:, None]).astype(np.float32)
        L.rough[:] = .75
        L.h += (barb - .5) * .0004
    if k in ('steel', 'brass'):
        L.metal[:] = 1
        base_ = np.array((.47, .355, .190) if k == 'brass' else (.40, .405, .415))
        L.col = np.tile(base_, (len(L.h), 1)).astype(np.float32)
        s1 = SCRF(L, .22)
        dark_ = np.clip(smoothstep(.40, .72, n1) * .55 + occ * 1.2 + (n2 - .5) * .5, 0, 1)
        L.cover(base_ * .32, dark_ * .85)
        L.cover(np.clip(base_ * 1.65, 0, .92), np.clip(wear * .85 + s1 * .40, 0, 1))
        L.rough = np.clip(.42 + dark_ * .30 + (n2 - .5) * .18 - wear * .14, .16, .9)
        L.h += (n1 - .5) * .0012


# ==== put it together ==============================================================================================================================
FAST = 'fast' in sys.argv
CS = GS = SS = 1024 if FAST else 2048
tris_of = lambda ps: Part.join('x', '', list(ps))
body_occ = (body.v, body.f[bf[(bc[:, 1] > Y_NECK - .05) | (np.abs(bc[:, 0]) > .45)]])
real_ = lambda ps: [p for p in ps if not getattr(p, 'twin', None)]
flat_mask = lambda ps, size: rasterize(tris_of(ps).uv, tris_of(ps).tris, size, np.zeros((len(tris_of(ps).pos), 1)), grow=.4)[1]
RUST_HI = unskin(ck_hi + vertex_normals(ck_hi, ck_hf) * (.016 if np.einsum('ij,ij->', vertex_normals(ck_hi, ck_hf), (ck_hi - V(0, 1, 0)) * [1, 0, 1]) > 0 else -.016), wpad(ck_hw))
OUTER = ('moss', 'moss_in', 'moss_rim', 'rust', 'rust_in', 'rust_rim')


def bakes(jobs, size):
    n, m = np.zeros((size, size, 3), np.float32) + np.array([.5, .5, 1], np.float32), np.zeros((size, size), bool)
    for low, hi, ext, ray in jobs:
        nb, mk = bake(low, hi, size, ao=False, extrusion=ext, ray=ray)['normal'], flat_mask(low, size)
        n[mk], m = nb[mk], m | mk
    return n, m


stack = lambda *q: (np.concatenate([x[0] for x in q]), np.concatenate([tri_faces(x[1]) + o for x, o in zip(q, np.cumsum([0] + [len(x[0]) for x in q]))]))


def bake_cloth():
    n, m = bakes([([parts['shirt'], parts['trousers']], stack((sh_hi, sh_hf), (tr_hi, tr_hf)), .014, .03), ([parts['moss']], (CK_HB, ck_hf), .010, .022), ([parts['rust']], (RUST_HI, ck_hf), .010, .022)], CS)
    inner_ = [p for p in CP if p.name in ('shirt', 'trousers') or p.kind == 'linen']
    g_ = tris_of([p for p in GP if p.kind[:4] not in ('leaf', 'wood', 'horn', 'stri', 'shaf', 'flet') and p.kind != 'steel'])
    ao_ = bake(inner_, None, CS, normal=False, ao_samples=32, ao_dist=.14, occluders=[(g_.pos, g_.tris), body_occ])['ao']
    lf = tris_of([p for p in GP if p.kind.startswith('leaf')])
    o_ = [p for p in CP if p.name in ('moss', 'rust', 'hood')]                 # in the bind pose the cloak passes through the raised arms: only its own layers count
    a2 = bake(o_, None, CS, normal=False, ao_samples=32, ao_dist=.10, occluders=[(lf.pos, lf.tris)])['ao']
    mk = flat_mask(o_, CS)
    ao_ = np.where(mk, a2, ao_)
    ao_ = np.where(flat_mask([p for p in CP if p.kind.startswith(('cllining', 'clrim'))], CS), .55, ao_)
    return {'n': n, 'm': m, 'ao': ao_}


def bake_gear():
    n, m = bakes([([parts['bootL'], parts['vest']], stack((bo_hi, bo_hf), (ve_hi, ve_hf)), .012, .026), ([parts['skirtL'], parts['skirtR']], (sk_hi, sk_hf), .012, .026)], GS)
    bow_ = ('limb', 'horn', 'string', 'arrow', 'bowgrip', 'charm')
    real = [p for p in real_(GP) if not p.name.startswith(bow_)]
    c_ = tris_of([p for p in CP if p.name in ('shirt', 'trousers')])
    ao_ = bake([p for p in real if not p.kind.startswith(('skirt', 'sklin'))], None, GS, normal=False, ao_samples=28, ao_dist=.09, occluders=[(c_.pos, c_.tris), body_occ])['ao']
    sk_ = [p for p in real if p.kind == 'skirt']
    a2 = bake(sk_, None, GS, normal=False, ao_samples=28, ao_dist=.09, occluders=[(lambda q: (q.pos, q.tris))(tris_of([parts['belt'], parts['pouch'], parts['quiver']]))])['ao']
    ao_ = np.where(flat_mask(sk_, GS), a2, ao_)
    ao_ = np.where(flat_mask([p for p in real if p.kind == 'sklining'], GS), .5, ao_)
    ao_ = np.where(flat_mask([p for p in real_(GP) if p.name.startswith(bow_)], GS), .95, ao_)
    return {'n': n, 'm': m, 'ao': ao_}


def bake_skin():
    c_, h_ = tris_of([p for p in CP if p.name in ('shirt', 'hood')] + [parts['vest']]), hair_all
    return {'ao': bake(skin_parts, None, SS // 2, normal=False, ao_samples=48, ao_dist=.07, occluders=[(c_.pos, c_.tris), (h_.pos, h_.tris)])['ao']}


def fill_ao(a_, M, lo=.0, k=1.0):
    return lerp(1, np.clip(push_pull(blur(a_, .7)[..., None], M)[..., 0], lo, 1), k)


mesh = [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts), Part.join('m_cloth', CLOTHMAT, CP), Part.join('m_gear', GEARMAT, GP), Part.join('m_glow', 'glow_glass', glow_parts())]
if 'info' in sys.argv:
    for p in GP + CP + skin_parts + hair_parts:
        c_ = p.pos.mean(0)
        print(f'{p.name:12s} {getattr(p, "kind", ""):10s} tris {len(p.tris):5d}  at {c_.round(2)}')
if ULTRA:                                        # only what gains by it: head, hands and hair, in the atlas and on the skeleton of the basic file
    hc_, hn_ = paint_hair()
    write_glb(next((x for x in sys.argv[1:] if x.endswith('.glb')), OUT), rig, mesh[:2], {'skin': dict(roughness=.6), 'hair': HAIR_MAT(hc_, hn_)})
    sys.exit()

dims = {'height': 1.85, 'hipsY': float(P['hips'][1]), 'thighY': float(P['thighL'][1]), 'shinY': float(P['shinL'][1]), 'ankleY': float(P['footL'][1]), 'shoulderY': float(P['upperArmL'][1])}


def limb_radius(v, a, b, t0, t1, q=.8):
    """How thick a limb is with its cloth: radius around the bone line."""
    A_, B_ = J[a], J[b]
    t = (v - A_) @ (B_ - A_) / np.dot(B_ - A_, B_ - A_)
    m = (t > t0) & (t < t1) & (np.sign(v[:, 0]) == np.sign(A_[0]))
    return round(float(np.quantile(np.linalg.norm(v[m] - A_ - t[m][:, None] * (B_ - A_), axis=1), q)), 4)


boots_ = np.concatenate([bo_v, bo_v * [-1, 1, 1]])
LEGS = [[a + s, b + s, limb_radius(v_, a + s, b + s, *q), limb_radius(v_, a + s, b + s, *q2)] for s in 'LR' for a, b, v_, q, q2 in (('thigh', 'shin', TR_FULL, (.15, .4), (.8, 1.0)), ('shin', 'foot', boots_, (.2, .45), (.6, .85)))]
CLOTH_SPECS = [
    {'name': 'skirt', 'cols': SGC, 'rows': SGR, 'closed': False, 'slit': [_half, int(math.ceil(SKN[2] / (SKN[1] - 1) * (SGR - 1)))], 'anchor': 'hips', 'bones': SKIRT_GRID, 'replaces': [b for c in rig.chains for b in c['bones'] if b.startswith('rock')],
     'stiff': 1.6, 'bend': .6, 'damp': .8, 'drag': .9, 'wind': .6, 'inertia': .5, 'thickness': .013, 'capsules': [[a_, b_, round(r1 + .025, 4), round(r2 + .026, 4)] for a_, b_, r1, r2 in LEGS] + [['thighL', 'thighR', .105, .105], ['hips', 'chest', .13, .14]]},
    {'name': 'cloak', 'cols': GC, 'rows': GR, 'closed': False, 'anchor': 'chest', 'bones': [n for q in CLOTH for n in q], 'replaces': ['cape1', 'cape2', 'cape3', 'capeB1', 'capeB2'],
     'stiff': 2.0, 'bend': .45, 'damp': .7, 'drag': 1.2, 'wind': 1.0, 'inertia': .55, 'thickness': .016, 'capsules':
     [['thighL', 'shinL', .186, .160], ['thighR', 'shinR', .186, .160], ['shinL', 'footL', .085, .065], ['shinR', 'footR', .085, .065], ['thighL', 'thighR', .172, .172], ['hips', 'chest', .168, .145], ['koecherO', 'koecherU', .060, .055],
      ['upperArmL', 'thighL', .105, .115], ['upperArmR', 'thighR', .105, .115], ['upperArmL', 'foreArmL', .062, .052], ['upperArmR', 'foreArmR', .062, .052]]}]
EXTRAS = {'dims': dims, 'cloth': CLOTH_SPECS}
log('capsules of the legs', LEGS)
if 'geo' in sys.argv:                            # the figure in plain colours
    TINT = {'skin': (.58, .40, .29), 'hair': (.33, .33, .22), CLOTHMAT: (.40, .40, .30), GEARMAT: (.35, .2, .12), 'glow_glass': (1, .6, .2)}
    write_glb(TMP + 'geo.glb', rig, mesh, {k: dict(factor=[*c_, 1], roughness=.8) for k, c_ in TINT.items()}, extras=EXTRAS)
    sys.exit()

jc, jg, sj = tris_of(CP), tris_of(GP), tris_of(skin_parts)
bk = cached(f'sylwen_bake_cloth{CS}', [jc.pos, jc.uv, jc.nrm, sh_hi, tr_hi, CK_HB, jg.pos, 1], bake_cloth)
bg = cached(f'sylwen_bake_gear{GS}', [jg.pos, jg.uv, jg.nrm, bo_hi, ve_hi, sk_hi, 1], bake_gear)
bs = cached(f'sylwen_bake_skin{SS}', [sj.pos, sj.uv, parts['hood'].pos, hair_all.pos, 1], bake_skin)
t0 = time.time()
A_, M_, K_, kn_ = attr_maps(CP, CS)
cc, cn_, co_, cal = compose(A_, M_, K_, kn_, paint_cloth, CS, np.where((bk['m'] & M_)[..., None], bk['n'], np.array([.5, .5, 1], np.float32)), fill_ao(bk['ao'], M_, .28), .9)
A_, M_, K_, kn_ = attr_maps(GP, GS)
gc_, gn_, go_, _ = compose(A_, M_, K_, kn_, paint_gear, GS, np.where((bg['m'] & M_)[..., None], bg['n'], np.array([.5, .5, 1], np.float32)), fill_ao(bg['ao'], M_, .30), .6)
log('cloth and gear textures', round(time.time() - t0, 1), 's')
aos = np.asarray(Image.fromarray(np.clip(bs['ao'], 0, 1).astype(np.float32)).resize((SS, SS), Image.BICUBIC))
skmask = rasterize(sj.uv, sj.tris, SS, np.zeros((len(sj.pos), 1)), grow=.3)[1]
sk_tex = cached(f'sylwen_skin{SS}', [SKIN_CODE, aos, sj.uv], lambda: dict(zip('cno', paint_skin(SS, fill_ao(aos, skmask, .15, .9)))))
hc_, hn_ = paint_hair()
gl_ = paint_glow()
half = lambda a_, s_: np.asarray(to_img(a_).resize((s_, s_), Image.LANCZOS), np.float32) / 255
MATS = {
    'skin': dict(color=sk_tex['c'], normal=sk_tex['n'], orm=half(sk_tex['o'], SS // 2), metallic=0, quality=90, normalQuality=86, extras=SKIN_EXTRA),
    'hair': HAIR_MAT(hc_, hn_),
    CLOTHMAT: dict(color=np.concatenate([cc, cal[..., None]], -1), normal=cn_, orm=half(co_, CS // 2), alphaMode='MASK', alphaCutoff=.5, quality=87, normalQuality=83, extras={'metres': uv_metres(parts['moss'])}),
    GEARMAT: dict(color=gc_, normal=gn_, orm=half(go_, GS // 2), quality=86, normalQuality=83, extras={'metres': uv_metres(parts['belt'])}),
    'glow_glass': dict(color=gl_, emissive=gl_, emissiveFactor=[1, 1, 1], emissiveStrength=.75, roughness=.22, quality=90)}
save_img(cc, TMP + 'tex_cloth.jpg'), save_img(gc_, TMP + 'tex_gear.jpg')
write_glb(TMP + 'fast.glb' if FAST else next((x for x in sys.argv[1:] if x.endswith('.glb')), OUT), rig, mesh, MATS, extras=EXTRAS)
