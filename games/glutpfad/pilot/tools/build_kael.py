#!/usr/bin/env python3
"""Kael Rabenmark for the graphics pilot -> pilot/assets/kael.glb.      <venv>/bin/python -I build_kael.py [fast|face|geo [close]|ultra] [info] [out.glb]
  ultra = pilot/assets/ultra/kael.glb: denser head and hair for the top tier; without it the basic figure
  fast = 1024 textures into the scratch folder, face = head only, geo = clay pictures of the geometry, info = part list

Stages: body + face (MakeHuman targets) -> coat, skirt, trousers (cloth simulation) -> boots, belt, gauntlet, pauldron, sword (own
geometry laid on the garment) -> hair cards -> one atlas per material, baked normals/AO, textures composed in numpy -> GLB.
Slow steps are cached in PILOT_WORK. Materials: skin (head, right hand, eyes), hair, cloth_coat, leather_metal, glow_embers."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *

OUT = os.path.join(GAME, 'pilot/assets/ultra/kael.glb' if 'ultra' in sys.argv else 'pilot/assets/kael.glb')
SOLE = 0.022                                     # thickness of the boot soles: the bare foot stands this high
rng = np.random.default_rng(7)
ULTRA = 'ultra' in sys.argv                      # the richer figure for the top tier -> pilot/assets/ultra/kael.glb

FACE = {
    'neck/neck-scale-vert-decr': .3, 'neck/neck-scale-horiz-incr': .2,
    'head/head-oval': .25, 'head/head-rectangular': .12, 'head/head-scale-horiz-decr': .1, 'head/head-age-incr': .3, 'head/head-fat-decr': .3,
    'chin/chin-bones-incr': .22, 'chin/chin-prominent-incr': .12, 'chin/chin-cleft-incr': .25, 'chin/chin-width-decr': .1, 'chin/chin-jaw-drop-decr': .1,
    'nose/nose-hump-incr': .32, 'nose/nose-scale-vert-incr': .08, 'nose/nose-width1-decr': .1, 'nose/nose-scale-depth-decr': .12,
    'nose/nose-point-width-incr': .15, 'nose/nose-scale-horiz-incr': .12,
    **both('cheek/@-cheek-bones-incr', .4, .35), **both('cheek/@-cheek-volume-decr', .3, .38), **both('cheek/@-cheek-inner-decr', .15),
    **both('eyes/@-eye-bag-incr', .35, .45), **both('eyes/@-eye-eyefold-down', .35, .5), **both('eyes/@-eye-corner2-down', .2, .3),
    **both('eyes/@-eye-height2-decr', .1, .16), **both('eyes/@-eye-push1-in', .1), **both('eyes/@-eye-trans-in', .1),
    'eyebrows/eyebrows-trans-forward': .2, 'eyebrows/eyebrows-trans-down': .15,
    'forehead/forehead-temple-decr': .15, 'forehead/forehead-scale-vert-decr': .15,
    'mouth/mouth-scale-horiz-incr': .12, 'mouth/mouth-upperlip-volume-decr': .2, 'mouth/mouth-angles-down': .08, 'mouth/mouth-laugh-lines-in': .35,
    'mouth/mouth-scale-vert-incr': .05, **both('ears/@-ear-wing-decr', .2),
    'asym/asym-nose-1-l': .25, 'asym/asym-nose-3-r': .2, 'asym/asym-brown-1-r': .3, 'asym/asym-brown-2-l': .15, 'asym/asym-eye-2-l': .2,
    'asym/asym-cheek-1-r': .25, 'asym/asym-jaw-2-l': .3, 'asym/asym-mouth-1-r': .25, 'asym/asym-ear-1-l': .3, 'asym/asym-temple-1-l': .3}
SHAPE = {**macro(old=.28, muscle=.62, weight=.36, proportions=.62), **both('armslegs/@-upperleg-scale-vert-decr', .55),
         **both('armslegs/@-lowerleg-scale-vert-decr', .3), **FACE}

# ---- body and skeleton ------------------------------------------------------------------------------------------------
bl_reset()
body = Body(SHAPE, 1.772, lift=SOLE)
B = body.b
body.v = body.pose_fingers('r', [[.95, 1.35, .75], [1.0, 1.4, .8], [1.02, 1.42, .8], [1.05, 1.42, .8]], thumb=(.15, .55, .55), thumb_in=.55)
body.v = body.pose_fingers('l', [[.22, .38, .25], [.28, .45, .3], [.34, .5, .32], [.42, .5, .35]], thumb=(.05, .2, .2), thumb_in=.1)
rig = GameRig('rig-human.json', body)
J, P = rig.J, rig.P
Y_BELT = J['thighL'][1] + .10                    # middle of the belt
Y_NECK = J['neck'][1]
KNEE = J['shinL'][1]
Y_HEM = .27
Y_BOOT = KNEE - .055                             # top of the boots
tights = B.faces_of('helper-tights')
tc = body.v[body.f[tights]].mean(1)
tv, tf, _ = compact(body.v, body.f[tights])      # smooth full-body hull: collider and ray target
tn = vertex_normals(tv, tf)
hull = Surface(tv, tf)

# coat panels: two joints each (hip, knee); see drive() in charlib for the leg-aware motion
for s, sg in (('L', 1), ('R', -1)):
    for tag, face, follow, lim in (('F', 'front', .85, (-1.75, .35)), ('S', 'side', .45, (-1.5, .9)), ('B', 'back', .95, (-.25, 1.6))):
        rig.add_chain(f'coat{tag}{s}', 'hips', [J['thigh' + s], lerp(J['thigh' + s], V(sg * .14, KNEE, 0), 1)], stiff=110, damp=13, drag=.05, sway=.018,
                      upright=True, minX=lim[0], maxX=lim[1], maxZ=.8, leg=s, face=face, follow=follow, roll={'F': 1.0, 'S': .9, 'B': .9}[tag], open={'F': .34, 'S': .06, 'B': 0}[tag])
w_body = rig.body_weights(body)


# ---- coat: upper part ---------------------------------------------------------------------------------------------------
def arm_param(p, s):
    """Position along the whole arm: 0 shoulder, 1 elbow, 2 wrist; plus the axis point."""
    a, b, c = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
    t1 = ((p - a) @ (b - a)) / np.dot(b - a, b - a)
    t2 = ((p - b) @ (c - b)) / np.dot(c - b, c - b)
    k = (t2 > 0) & (t1 > .8)
    t = np.where(k, 1 + np.maximum(t2, 0), np.minimum(t1, 1))
    ax = np.where(k[:, None], b + np.maximum(t2, 0)[:, None] * (c - b), a + np.minimum(t1, 1)[:, None] * (b - a))
    return t, ax


def build_upper():
    hand = np.zeros(len(tc), bool)
    for s in 'LR':
        hand |= (arm_param(tc, s)[0] > 1.99) & (np.sign(tc[:, 0]) == (1 if s == 'L' else -1))
    sel = tights[(tc[:, 1] > Y_BELT - .035) & (tc[:, 1] < Y_NECK - .012) & ~hand]
    v, f, used = compact(body.v, body.f[sel])
    n = vertex_normals(v, f)
    side = np.where(v[:, 0] > 0, 1, -1)
    sleeve = np.zeros(len(v))
    for s, sg in (('L', 1), ('R', -1)):
        t, ax = arm_param(v, s)
        sleeve = np.maximum(sleeve, smoothstep(.05, .35, t) * (side == sg))
    y = v[:, 1]
    chest = smoothstep(Y_BELT, Y_BELT + .2, y) * (1 - smoothstep(Y_NECK - .08, Y_NECK, y))
    off = lerp(.009 + .009 * chest, .010, sleeve)
    v0 = smooth_mesh(v + n * off[:, None], f, 3, .4)
    bd = boundary(f, len(v))
    waist = bd & (y < Y_BELT + .05) & (np.abs(v[:, 0]) < .3)
    v0[waist, 1] = Y_BELT - .03                  # straight lower edge, hidden by the belt
    for s, sg in (('L', 1), ('R', -1)):          # wrists: a clean ring
        t, ax = arm_param(v0, s)
        i = np.nonzero(bd & (t > 1.7) & (side == sg))[0]
        c = lerp(J['foreArm' + s], J['hand' + s], .97)
        d = norm(J['hand' + s] - J['foreArm' + s])
        q = v0[i] - c
        q = q - (q @ d)[:, None] * d
        v0[i] = c + norm(q) * (.55 * np.linalg.norm(q, axis=1).mean() + .45 * .037)
    # the pattern is longer and wider than the body: more in the sleeves, little over the chest
    grow = lerp(.045 - .025 * chest, .085, sleeve)
    hv, hf = subdivide(v0, f, 2)
    grow = np.concatenate([grow, grow[nearest(hv[len(v):], v0)[0][:, 0]]])
    pins = boundary(hf, len(hv)).astype(float)
    col = (tv + tn * .004, tf)
    sim = cached('kael_upper', [hv, grow, pins, 'e'], lambda: cloth_sim(hv, hf, [col], pins=pins, frames=22, stiff=14, bend=.6, mass=.45, grow=grow * .6, collide_dist=.003, thickness=.003))['v']
    sim = smooth_mesh(sim, hf, 3, .5)
    sn_ = vertex_normals(sim, hf)
    for s, sg in (('L', 1), ('R', -1)):          # set-in sleeves lie flat over the shoulder, no puff
        t, _ = arm_param(sim, s)
        k = np.exp(-((t - .16) / .17) ** 2) * (np.sign(sim[:, 0]) == sg) * smoothstep(-.1, .5, sn_[:, 1] + .5 * sg * sn_[:, 0])
        sim = sim - sn_ * (.010 * k)[:, None]
    low = sim[:len(v)]
    # sculpted folds on the fine mesh; the coarse one keeps the calm shape, the normal map carries the folds
    fv, ff = subdivide(sim, hf, 1)
    fn = vertex_normals(fv, ff)
    r_ = np.random.default_rng(11)
    disp = np.zeros(len(fv))
    for s, sg in (('L', 1), ('R', -1)):
        t, ax = arm_param(fv, s)
        L1, L2 = np.linalg.norm(J['foreArm' + s] - J['upperArm' + s]), np.linalg.norm(J['hand' + s] - J['foreArm' + s])
        along = np.where(t > 1, L1 + (t - 1) * L2, t * L1)
        hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
        axd = norm(J['hand' + s] - J['upperArm' + s])
        inner = norm(np.cross(hinge, axd))                       # crook of the elbow
        q = fv - ax
        ang = np.arctan2(q @ hinge, q @ inner)                   # 0 = inner side
        R0, spec = .058, []
        for i in range(9):                                       # crook: short deep folds fanning out
            spec.append((r_.normal(0, .02), L1 + r_.normal(0, .045), r_.normal(0, .35), r_.uniform(.09, .15), r_.uniform(.007, .011), r_.uniform(.004, .0065), r_.normal(0, .5)))
        for i in range(16):                                      # long spirals down the forearm and up to the armpit
            y_ = r_.uniform(.05, L1 + L2 * .97)
            sl = (1 if (i % 3) else -1) * sg * r_.uniform(.25, .75)
            spec.append((r_.uniform(-math.pi, math.pi) * R0, y_, sl, r_.uniform(.10, .19), r_.uniform(.008, .014), r_.uniform(.0025, .005), r_.normal(0, .4)))
        for i in range(8):                                       # pushed together above the cuff
            spec.append((r_.uniform(-math.pi, math.pi) * R0, L1 + L2 * r_.uniform(.72, .95), r_.normal(0, .16), r_.uniform(.09, .15), r_.uniform(.006, .010), r_.uniform(.003, .005), 0))
        h = folds(ang * R0, along, spec, wrap=2 * math.pi * R0)
        disp += h * smoothstep(.02, .30, t) * (np.sign(fv[:, 0]) == sg) * (1 - smoothstep(1.93, 1.98, t))
    th, y_ = np.arctan2(fv[:, 0], fv[:, 2]), fv[:, 1]
    RT, spec = .165, []
    for i in range(30):                                          # gathered by the belt
        a_ = r_.uniform(-math.pi, math.pi)
        L_ = r_.uniform(.07, .20)
        spec.append((a_ * RT, Y_BELT + L_ * .36, math.pi / 2 + r_.normal(0, .16) - .25 * np.sign(a_) * (abs(a_) < 1.4), L_, r_.uniform(.008, .015), r_.uniform(.003, .0055), r_.normal(0, .25)))
    for sg in (1, -1):                                           # pull lines from the armpits, front and back
        for a0_, lean in ((1.0, .75), (2.1, .55)):
            for i in range(5):
                spec.append((sg * (a0_ + r_.normal(0, .14)) * RT, Y_NECK - .235 - i * .030 + r_.normal(0, .008), sg * (lean if a0_ < 1.5 else -lean) * r_.uniform(.7, 1.2), r_.uniform(.12, .19), r_.uniform(.009, .014), r_.uniform(.003, .0045), r_.normal(0, .3)))
    body_k = (1 - smoothstep(.15, .23, np.abs(fv[:, 0]))) * (1 - smoothstep(Y_NECK - .17, Y_NECK - .08, y_))
    disp += folds(th * RT, y_, spec, wrap=2 * math.pi * RT) * body_k
    disp *= 1.35
    disp += (fbm(fv * 22, 3, 5) - .5) * .0022 + (fbm(fv * 60, 2, 9) - .5) * .0007
    disp *= smoothstep(Y_BELT - .035, Y_BELT + .01, y_)
    return fv + fn * disp[:, None], ff, low, f, w_body[used], used


up_hi, up_hf, up_v, up_f, up_w, up_src = build_upper()


# ---- coat: skirt, two halves with a vent in the back -----------------------------------------------------------------------
def build_skirt():
    NC, NR, vent = 25, 15, 9
    top, bot = Y_BELT + .02, Y_HEM
    zc = .004
    idx, pts, meta = {}, [], []
    faces, half = [], []
    for h, sg in ((0, 1), (1, -1)):
        for r in range(NR):
            t = r / (NR - 1)
            y = lerp(top, bot, t)
            gap = math.radians(3 + 27 * t ** 1.4)          # cut away in front like a riding coat: the legs step out of it
            for c in range(NC):
                a = lerp(gap, math.pi, c / (NC - 1))
                if h == 1 and c == NC - 1 and r <= vent:
                    idx[h, r, c] = idx[0, r, c]
                    continue
                d = V(sg * math.sin(a), 0, math.cos(a))
                yw = min(y, top)
                o = V(0, max(yw, J['thighL'][1] + .02), zc)
                base = hull.out(o, d)
                rad = np.linalg.norm(base - o) + .014
                hip = np.linalg.norm(hull.out(V(0, J['thighL'][1] + .0, zc), d) - V(0, J['thighL'][1], zc)) + .016
                rad = max(rad, lerp(rad, hip, min(1, t * 3)))
                rad += .072 * t + .012 * math.sin(math.pi * min(t * 2, 1)) + .030 * t * smoothstep(1.6, 2.4, a)      # cut close: heavy wool hangs, it does not stand like a bell
                idx[h, r, c] = len(pts)
                pts.append(V(0, y, zc) + d * rad)
                meta.append((h, a, t))
        for r in range(NR - 1):
            for c in range(NC - 1):
                q = [idx[h, r, c], idx[h, r + 1, c], idx[h, r + 1, c + 1], idx[h, r, c + 1]]
                faces.append(q if sg > 0 else q[::-1])
                half.append(h)
    v0, f = np.array(pts), np.array(faces)
    n = vertex_normals(v0, f)
    if (n * (v0 - [0, 0, 0]) * [1, 0, 1]).sum() < 0:
        f = f[:, ::-1]
    hv, hf = subdivide(v0, f, 2)
    pins = smoothstep(Y_BELT - .055, Y_BELT - .02, hv[:, 1])
    legs = tights[tc[:, 1] < Y_BELT + .06]
    cv, cf, _ = compact(body.v, body.f[legs])
    cv = cv + vertex_normals(cv, cf) * .012
    sim = cached('kael_skirt', [hv, pins, cv, 'g'], lambda: cloth_sim(hv, hf, [(cv, cf)], pins=pins, frames=60, stiff=18, bend=3.0, mass=.5, damp=8, collide_dist=.004, thickness=.004))['v']
    sim = smooth_mesh(sim, hf, 2, .5)
    calm = smooth_mesh(sim, hf, 90, .5, fixed=boundary(hf, len(sim)))      # heavy wool: the regular pleats of the simulation mostly go ...
    sim = lerp(calm, sim, .30)
    r_ = np.random.default_rng(23)                 # ... and a few long uneven folds hang from the hips instead
    an_, sn_ = np.arctan2(sim[:, 0], sim[:, 2]), vertex_normals(sim, hf)
    if (sn_ * (sim * [1, 0, 1])).sum() < 0:
        sn_ = -sn_
    spec = []
    for a_, L_, H_ in ((.62, .46, .009), (.92, .56, .015), (1.25, .40, .010), (1.62, .60, .018), (1.95, .42, .011), (2.25, .58, .019), (2.58, .44, .012), (2.90, .56, .017)):
        for sg in (1, -1):
            spec.append((sg * (a_ + r_.normal(0, .06)) * .20, lerp(Y_BELT - .12, Y_HEM, r_.uniform(.42, .62)), math.pi / 2 + sg * r_.normal(-.10, .07), L_ * r_.uniform(.9, 1.2), r_.uniform(.015, .025), H_, r_.normal(0, .12)))
    fade_ = 1 - smoothstep(Y_BELT - .13, Y_BELT - .06, sim[:, 1])
    sim = sim + sn_ * (folds(an_ * .20, sim[:, 1], spec, wrap=2 * math.pi * .20) * fade_)[:, None]
    band = smoothstep(Y_BELT - .16, Y_BELT - .05, sim[:, 1])[:, None]      # calm the pinned rows under the belt
    sim = lerp(sim, smooth_mesh(sim, hf, 12, .5, fixed=boundary(hf, len(sim))), band)
    y = sim[:, 1]                                 # drawn in by the belt
    rad = np.linalg.norm(sim * [1, 0, 1], axis=1)
    near_belt = np.nonzero(y > Y_BELT - .13)[0]
    for i in near_belt:
        d = norm(sim[i] * [1, 0, 1])
        r_t = np.linalg.norm(waist_surf.out(V(0, max(y[i], Y_BELT - .026), 0), d) * [1, 0, 1]) + .0005
        k = smoothstep(Y_BELT - .13, Y_BELT - .044, y[i])
        sim[i, [0, 2]] *= lerp(rad[i], min(rad[i], r_t), k) / rad[i]
    m = np.array(meta)
    return sim, hf, sim[:len(v0)], f, m, np.array(half), idx, (NC, NR, vent)


waist_surf = Surface(up_v, up_f[np.abs(up_v[up_f][:, :, 0]).max(1) < .27])
sk_hi, sk_hf, sk_v, sk_f, sk_meta, sk_half, sk_idx, SKN = build_skirt()


# joints of the simulated skirt (pilot/src/cloth.js): columns from the left front edge around the back to the right front edge, a slit in the middle
GC, GR = 16, 6
_half = GC // 2


def grid_coord(ang, t, right):
    """Column (0..GC-1) and row (0..GR-1) of points of the skirt."""
    gap = np.radians(3 + 27 * np.clip(t, 0, 1) ** 1.4)
    u = np.clip((ang - gap) / (math.pi - gap), 0, 1) * (_half - 1)
    return np.where(right, GC - 1 - u, u), np.clip(t, 0, 1) * (GR - 1)


def skirt_grid():
    """One joint per crossing, on the calm shape between the folds; without the solver they ride on the old spring panels."""
    f = sk_f
    flat = smooth_mesh(sk_v, f, 24, .5, fixed=boundary(f, len(sk_v)))
    gc, gr = grid_coord(sk_meta[:, 1], sk_meta[:, 2], sk_meta[:, 0] == 1)
    names = []
    for r in range(GR):
        for c in range(GC):
            sel = np.nonzero((sk_meta[:, 0] == (c >= _half)) | (sk_meta[:, 1] > math.pi - 1e-3))[0]
            d2 = (gc[sel] - (c if c != _half else c)) ** 2 + (gr[sel] - r) ** 2
            if c in (_half - 1, _half):                       # the seam in the back belongs to both sides
                d2 = np.minimum(d2, (sk_meta[sel, 1] - math.pi) ** 2 * 50 + (gr[sel] - r) ** 2 + 10 * (sk_meta[sel, 1] < math.pi - 1e-3))
            i = sel[np.argsort(d2)[:4]]
            k = 1 / (d2[np.argsort(d2)[:4]] + 1e-3)
            pos = (flat[i] * k[:, None]).sum(0) / k.sum()
            a, sd = (c if c < _half else GC - 1 - c) / (_half - 1), 'L' if c < _half else 'R'
            par = 'hips' if r == 0 else f"coat{'F' if a < .36 else 'S' if a < .68 else 'B'}{sd}{1 if r < 4 else 2}"
            names.append(rig.add_bone(f'coat_{r}_{c}', par, pos))
    return names


GRID = skirt_grid()


def limb_radius(v, a, b, t0, t1, q=.8):
    """How thick a leg is with its cloth: radius around the bone line."""
    A_, B_ = J[a], J[b]
    t = (v - A_) @ (B_ - A_) / np.dot(B_ - A_, B_ - A_)
    m = (t > t0) & (t < t1) & (np.sign(v[:, 0]) == np.sign(A_[0]))
    r = v[m] - A_ - t[m][:, None] * (B_ - A_)
    return float(np.quantile(np.linalg.norm(r, axis=1), q))


def skirt_weights(v, ang, right):
    """Four joints around every point; eased, so that the cloth is smooth across the lines of the grid."""
    gc, gr = grid_coord(ang, sk_meta[:, 2], right)
    w = np.zeros((len(v), len(rig.names)), np.float32)
    c0, r0 = np.where(right, np.clip(np.floor(gc), _half, GC - 2), np.clip(np.floor(gc), 0, _half - 2)).astype(int), np.clip(np.floor(gr), 0, GR - 2).astype(int)
    fc, fr = smoothstep(0, 1, gc - c0), smoothstep(0, 1, gr - r0)
    first = rig.names.index(GRID[0])
    for dc, dr, k in ((0, 0, (1 - fc) * (1 - fr)), (1, 0, fc * (1 - fr)), (0, 1, (1 - fc) * fr), (1, 1, fc * fr)):
        np.add.at(w, (np.arange(len(v)), first + (r0 + dr) * GC + c0 + dc), k)
    seam = (ang > math.pi - 1e-3) & (sk_meta[:, 2] <= SKN[2] / (SKN[1] - 1) + 1e-6)      # closed above the vent: both halves pull at it
    for r in range(GR):
        i, j = first + r * GC + _half - 1, first + r * GC + _half
        m = (w[seam, i] + w[seam, j]) / 2
        w[seam, i], w[seam, j] = m, m
    return w


# ---- trousers ------------------------------------------------------------------------------------------------------------
def build_trousers():
    sel = tights[(tc[:, 1] < Y_BELT - .03) & (tc[:, 1] > Y_BOOT - .05)]
    v, f, used = compact(body.v, body.f[sel])
    n = vertex_normals(v, f)
    v0 = smooth_mesh(v + n * (.0035 - .0055 * smoothstep(Y_BELT - .12, Y_BELT - .04, v[:, 1]))[:, None], f, 2, .4)
    hv, hf = subdivide(v0, f, 2)
    pins = boundary(hf, len(hv)).astype(float)
    sim = cached('kael_trousers', [hv, 'c'], lambda: cloth_sim(hv, hf, [(tv + tn * .002, tf)], pins=pins, frames=30, stiff=14, bend=.3, mass=.4, grow=.06, collide_dist=.002, thickness=.002))['v']
    sim = smooth_mesh(sim, hf, 1, .5)
    # slimmer thighs on the hidden outer side: the coat panels swing with a delay and need the room
    for s, sg in (('L', 1), ('R', -1)):
        a, b = J['thigh' + s], J['shin' + s]
        t = (sim[:, 1] - a[1]) / (b[1] - a[1])
        r = (sim - lerp(a, b, np.clip(t, 0, 1)[:, None])) * [1, 0, 1]
        out = np.clip(sg * r[:, 0] / (np.linalg.norm(r, axis=1) + 1e-6) + .35, 0, 1)
        k = (sg * sim[:, 0] > .02) * smoothstep(-.30, .0, t) * (1 - smoothstep(.72, .98, t)) * out
        k2 = (sg * sim[:, 0] > .012) * smoothstep(-.12, .04, t) * (1 - smoothstep(.70, .95, t)) * smoothstep(.0, .5, r[:, 2] / (np.linalg.norm(r, axis=1) + 1e-6) + .3)      # and in front, under the simulated skirt
        sim = sim - r * np.maximum(.24 * k, .13 * k2)[:, None]
    return sim, hf, sim[:len(v)], f, w_body[used]


tr_hi, tr_hf, tr_v, tr_f, tr_w = build_trousers()


# ---- things laid on the garment -----------------------------------------------------------------------------------------------
coat_v = np.concatenate([up_hi, sk_hi])
coat_f = np.concatenate([up_hf, sk_hf + len(up_hi)])
SC = Surface(up_v, up_f)                       # upper coat
trunk = coat_f[np.abs(coat_v[coat_f][:, :, 0]).max(1) < .27]
SA = Surface(coat_v, trunk)                      # whole coat without sleeves
W_UP = (up_v, up_f, up_w)
parts, NB = {}, len(rig.names)


def add(name, material, grid, w, wrap=False, flip=False, **attr):
    """Register a grid patch; w = weights per grid point (or a bone name). The normalised grid position is kept for painting."""
    nr, nc = grid.shape[:2]
    if isinstance(w, str):
        w = rig.one(nr * nc, w)
    p = grid_part(name, material, grid, wrap, flip, w)
    q_ = p.pos[p.tris] - p.pos.mean(0)
    if np.einsum('ij,ij', np.cross(q_[:, 0], q_[:, 1]), q_[:, 2]) < 0:          # negative volume = inside out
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


def from_coat(grid):
    return transfer_weights(grid.reshape(-1, 3), *W_UP)


def ring_dirs(n, a0=0.0, a1=2 * math.pi, end=False):
    a = np.linspace(a0, a1, n, endpoint=end)
    return a, np.stack([np.sin(a), np.zeros(n), np.cos(a)], 1)      # 0 = front, positive towards the left side (+X)


def radial(surf, centre, dirs, rows, gap):
    """Grid of outermost hits: rows = list of (centre offset vector)."""
    return np.array([[surf.out(centre + o, d) + d * gap for d in dirs] for o in rows])


# lapels: pale facings turned back over the chest
y0, y1 = Y_BELT + .015, Y_NECK - .050
LAPEL = []
for s, sg in (('L', 1), ('R', -1)):
    t = np.linspace(0, 1, 11)
    inner = np.full(11, .013)
    wide = np.interp(t, [0, .35, .72, .88, 1], [.030, .050, .088, .094, .045])
    G = np.zeros((11, 5, 3))
    for r in range(11):
        for c in range(5):
            x = sg * (inner[r] + wide[r] * c / 4)
            y = lerp(y0, y1, t[r]) - (.012 * c / 4 if r < 10 else 0)
            G[r, c] = SC.out(V(x, y, 0), V(0, 0, 1))
    G = smooth_grid(G, 2, .4)
    N = grid_normals(G)
    if N[..., 2].mean() < 0:
        N = -N
    G = G[::-1]
    N = N[::-1]
    S = shell(G, N, .0065, sink=.002)
    LAPEL.append(S)
    add('lapel' + s, 'cloth_coat', S, from_coat(S), flip=(sg < 0), kind='facing')

neckhull = Surface(tv, tf[(np.abs(tv[tf][:, :, 0]).max(1) < .11) & (tv[tf][:, :, 1].min(1) > Y_NECK - .13)])
# collar: standing, folded over, open in front
a, d = ring_dirs(27, math.radians(13), math.radians(347), True)
front = (np.cos(a) + 1) / 2
base_y = Y_NECK - .012 - .036 * front ** 2
C0 = V(0, 0, J['neck'][2] - .006)
NECK_R = [np.linalg.norm((neckhull.out(C0 + V(0, Y_NECK, 0), q) - C0) * [1, 0, 1]) for q in d]
log('neck radius', min(NECK_R), max(NECK_R))
br = np.array([np.linalg.norm((neckhull.out(C0 + V(0, y - .012, 0), q) - C0) * [1, 0, 1]) for q, y in zip(d, base_y)])
br = np.minimum(br, np.array(NECK_R) + .020)
br = smooth_grid(np.stack([br] * 3, 1)[..., None], 4)[:, 1, 0]
rows = [(-.006, .008), (.028, .012), (.056, .016), (.0595, .0205), (.056, .025), (.030, .031), (.013, .036), (.011, .032)]
G = np.array([[C0 + q * (r + o * (1 - .30 * (1 - fr)) - .004 * (1 - fr)) + V(0, y + h * (1 - .12 * fr), max(h, 0) * .45 * (1 - fr)) for q, r, y, fr in zip(d, br, base_y, front)] for h, o in rows])
w = transfer_weights(G.reshape(-1, 3), body.v, body.f[body.faces()], w_body)
add('collar', 'cloth_coat', G, w, flip=True, kind='collar')
COLLAR = G

# neck cloth, wound twice
a, d = ring_dirs(26)
rows = []
_bf = body.f[body.faces()]
_c = body.v[_bf]
NECKS = Surface(body.v, _bf[(np.abs(_c[:, :, 0]).max(1) < .10) & (_c[:, :, 1].min(1) > Y_NECK - .16) & (_c[:, :, 1].max(1) < Y_NECK + .060)])
lean = (J['head'][2] - J['neck'][2]) / (J['head'][1] - J['neck'][1])


def neck_ring(h):
    """Skin of the neck at height h over the collar line; above the larynx the last good radius is carried on."""
    hs = min(h, .018)
    o = C0 + V(0, Y_NECK + hs, 0)
    r = np.array([np.linalg.norm((NECKS.out(o, dd, .3, default=o + dd * .062) - o)) for dd in d])
    r = np.clip(r, .045, .085)
    r = np.convolve(np.r_[r[-2:], r, r[:2]], [.1, .2, .4, .2, .1], 'valid')
    return C0 + V(0, 0, max(h - hs, 0) * lean) + d * r[:, None]


for k, h in enumerate(np.linspace(-.045, .064, 8)):
    q = neck_ring(h) + np.stack([0 * a, Y_NECK + h - .012 * np.cos(a), 0 * a], 1)
    lump = .0065 + .0040 * np.sin(h * 150 + 2.2 * np.sin(a + .7) + a) - (.004 if k == 7 else 0)
    rows.append(q + d * lump[:, None])
G = smooth_grid(np.array(rows)[::-1], 1, .3, wrap=True)
add('neckcloth', 'cloth_coat', G, transfer_weights(G.reshape(-1, 3), body.v, body.f[body.faces()], w_body), wrap=True, kind='neckcloth')


def arm_ring(s, t, n, surf, gap, shape=None):
    """Closed ring around the arm at arm_param t (1..2 forearm)."""
    a0, b0, c0 = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
    p, ax = (lerp(b0, c0, t - 1), norm(c0 - b0)) if t >= 1 else (lerp(a0, b0, t), norm(b0 - a0))
    dorsal = -body.palm_normal(s.lower())
    fr = frame(ax, dorsal)
    an = np.linspace(0, 2 * math.pi, n, endpoint=False)
    out = []
    for x in an:
        q = fr[:, 1] * math.cos(x) + fr[:, 2] * math.sin(x)
        h = surf.out(p, q, .16, default=p + q * .04)
        out.append((h, q, p))
    H = np.array([o[0] for o in out])
    r = np.linalg.norm(H - p, axis=1)
    r = np.convolve(np.r_[r[-2:], r, r[:2]], [.1, .2, .4, .2, .1], 'valid')
    r = np.minimum(r, np.median(r) * 1.25)
    q = np.array([o[1] for o in out])
    return p + q * (r + gap)[:, None], q, p


def arm_weights(G, s):
    w = rig.one(G.shape[0] * G.shape[1], 'foreArm' + s)
    rig.split_twist(w, G.reshape(-1, 3))
    return w


# turned-back cuff on the right sleeve
prof = [(1.965, -.003), (1.975, .006), (1.90, .0095), (1.78, .012), (1.655, .015), (1.645, .012), (1.66, .001)]
G = np.array([arm_ring('R', t, 18, SC, g)[0] for t, g in prof])
add('cuffR', 'cloth_coat', G, arm_weights(G, 'R'), wrap=True, kind='cuff')

# ---- belt, strap, pouch, buttons ------------------------------------------------------------------------------------------
hipsw = lambda G: rig.mix(G.shape[0] * G.shape[1], hips=np.full(G.shape[0] * G.shape[1], .8), spine=np.full(G.shape[0] * G.shape[1], .2))
a, d = ring_dirs(40)
dip = -.010 * np.cos(a) - .004
G = np.array([[SA.out(V(0, Y_BELT + h + dp, 0), q) + q * .006 for q, dp in zip(d, dip)] for h in (.024, 0, -.024)])
rr = np.linalg.norm(G * [1, 0, 1], axis=2).max(0)
rr = np.convolve(np.r_[rr[-3:], rr, rr[:3]], np.ones(7) / 7, 'valid')
G = np.array([[q * r + V(0, Y_BELT + h + dp, 0) for q, r, dp in zip(d, rr, dip)] for h in (.027, .024, -.024, -.027)])
G[1:3] += (d * .0035)[None]
add('belt', 'leather_metal', G, hipsw(G), wrap=True, kind='belt')
BELT_R = rr


def on_belt(ang, h=0.0, out=0.0):
    k = np.interp(ang % (2 * math.pi), np.r_[a, 2 * math.pi], np.r_[rr, rr[0]])
    return V(math.sin(ang), 0, math.cos(ang)) * (k + out) + V(0, Y_BELT + h - .010 * math.cos(ang) - .004, 0)


def sweep(path, prof, closed=True, up=None):
    """Sweep a closed profile [(sideways, out)] along a path of (point, side dir, out dir) -> grid (path, profile)."""
    return np.array([[p + s * x + o * y for x, y in prof] for p, s, o in path])


def buckle(c, right, up, out, w, h, bar=.0045, th=.004):
    """Rounded rectangular frame."""
    path = []
    n = 16
    for i in range(n):
        x = 2 * math.pi * i / n
        cx, cy = math.cos(x), math.sin(x)
        e = 4.0
        k = (abs(cx) ** e + abs(cy) ** e) ** (-1 / e)
        path.append((c + right * cx * k * w / 2 + up * cy * k * h / 2, norm(right * cx * k * h + up * cy * k * w), out))
    pr = [(-bar, 0), (-bar * .7, th), (bar * .7, th), (bar, 0)]
    G = sweep(path, pr)
    return np.concatenate([G, G[:1]], 0)


G = buckle(on_belt(0, 0, .006), V(1, 0, 0), V(0, 1, 0), norm(V(0, -.05, 1)), .062, .066)
add('buckle', 'leather_metal', G, 'hips', kind='brass')
G = np.array([[on_belt(0, h, .012 - .004 * abs(x) / .03) + V(x, 0, 0) for h in (.0035, -.0035)] for x in np.linspace(-.03, .03, 4)])
add('prong', 'leather_metal', G, 'hips', kind='brass')

# shoulder strap: left shoulder -> right hip
A, Bp = V(.098, Y_NECK - .045, 0), V(-.165, Y_BELT + .03, 0)
C, u = (A + Bp) / 2, norm(A - Bp)
side = norm(np.cross(u, V(0, 0, 1)))
_lp = Part.join('l', '', [parts['lapelL'], parts['lapelR']])
SST = Surface(np.concatenate([coat_v, _lp.pos]), np.concatenate([tri_faces(trunk), _lp.tris + len(coat_v)]))      # coat with its facings
n = 40
an = np.linspace(0, 2 * math.pi, n, endpoint=False)
G = []
for off in (.0185, .0155, -.0155, -.0185):
    row = []
    for x in an:
        q = u * math.cos(x) + V(0, 0, 1) * math.sin(x)
        h = SST.out(C + side * off, q, .7)
        row.append(h + norm(q) * (.0055 if abs(off) < .017 else .0))
    G.append(row)
G = np.array(G)
r = np.linalg.norm(G - C, axis=2)
rs = np.array([np.convolve(np.r_[x[-2:], x, x[:2]], [.1, .2, .4, .2, .1], 'valid') for x in np.maximum(r, r.mean(0) - .004)])
G = C + (G - C) * (np.maximum(rs, r) / r)[..., None]
add('strap', 'leather_metal', G, from_coat(G), wrap=True, kind='strap')


def rounded_box(c, right, up, out, w, h, depth, n=14, taper=.9, sag=0.0):
    """Pouch-like body: superelliptic outline, bulging front. Returns grid rows from the back rim to the front centre."""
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


ang = math.radians(-58)
o_ = V(math.sin(ang), 0, math.cos(ang))
rt = norm(np.cross(V(0, 1, 0), o_))
pc = on_belt(ang, -.062, 0)
pc = SA.out(V(0, pc[1], 0), o_) + o_ * .004
G = rounded_box(pc, rt, V(0, 1, 0), o_, .105, .115, .048, sag=.15)
add('pouch', 'leather_metal', G, 'hips', wrap=True, kind='pouch')
G = []
for h, z in ((.064, .0), (.062, .030), (.054, .054), (.018, .060), (-.012, .0585), (-.018, .053)):
    G.append([pc + rt * x * (.056 if h > -.01 else .046) + V(0, 1, 0) * (h - (.010 * (1 - x * x) if h < 0 else 0)) + o_ * (z - (.010 * abs(x) ** 3 if z > 0 else 0)) for x in np.linspace(-1, 1, 7)])
G = np.array(G)
add('flap', 'leather_metal', G, 'hips', kind='flap')


def dome(c, nrm, r, h, seg=8):
    s = norm(np.cross(nrm, V(.3, 1, .1)))
    t_ = np.cross(nrm, s)
    rows = []
    for k, z in ((1.0, 0), (.92, .55), (.5, .95), (0.001, 1.05)):
        rows.append([c + (s * math.cos(x) + t_ * math.sin(x)) * r * k + nrm * h * z for x in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
    return np.array(rows)


btn = []
for s, sg, S in (('L', 1, LAPEL[0]), ('R', -1, LAPEL[1])):
    for r in (2, 4, 6, 8, 10):
        c = lerp(S[r, 4], S[r, 5], .35) if sg > 0 else lerp(S[r, 4], S[r, 5], .35)
        c, nn = Surface(S.reshape(-1, 3), grid_faces(S.shape[1], S.shape[0])).near(c)
        nn = nn if nn[2] > 0 else -nn
        btn.append((c, nn))
sn = SA.near(pc + V(0, 1, 0) * -.004 + o_ * .06)
btn = [b_ for i_, b_ in enumerate(btn) if i_ != 0]          # the first one is under the shoulder strap
for i, (c, nn) in enumerate(btn):
    G = dome(c, nn, .0098, .0055)
    add(f'button{i}', 'leather_metal', G, transfer_weights(np.repeat(c[None], G.shape[0] * G.shape[1], 0), *W_UP), wrap=True, flip=False, kind='button')
G = dome(pc + V(0, 1, 0) * -.004 + o_ * .058, o_, .0085, .006)
add('button_p', 'leather_metal', G, 'hips', wrap=True, kind='button')

# ---- boots (built on the left leg, mirrored) ------------------------------------------------------------------------------------
def mirror(p, name):
    """Mirrored copy of a part (x -> -x, left bones -> right bones), sharing its UVs."""
    q = Part(name, p.material, p.pos * [-1, 1, 1], p.nrm * [-1, 1, 1], p.uv.copy(), p.tris[:, ::-1], p.w.copy())
    swap = [rig.names.index(n[:-1] + {'L': 'R', 'R': 'L'}[n[-1]]) if n[-1] in 'LR' and n[:-1] + {'L': 'R', 'R': 'L'}[n[-1]] in rig.names else i for i, n in enumerate(rig.names)]
    q.w = np.pad(q.w, ((0, 0), (0, len(rig.names) - q.w.shape[1])))[:, swap]
    for k in ('kind', 'param', 'edge', 'size', 'metric'):
        if hasattr(p, k):
            setattr(q, k, getattr(p, k))
    q.twin = p.name
    parts[name] = q
    return q


def build_boot():
    sel = tights[(tc[:, 1] < Y_BOOT) & (tc[:, 0] > 0)]
    v, f, used = compact(body.v, body.f[sel])
    w = w_body[used]
    bd = boundary(f, len(v))
    n = vertex_normals(v, f)
    y = v[:, 1]
    foot = 1 - smoothstep(.10, .17, y)
    v0 = v + n * (.0065 + .003 * foot)[:, None]
    v0 = lerp(v0, smooth_mesh(v0, f, 10, .5, fixed=bd), (foot * .9)[:, None])
    toe = v[:, 2].max()
    # a proper last: rounded toe, flat sole
    fz = smoothstep(J['footL'][2] + .02, toe, v0[:, 2]) * foot
    v0[:, 1] = np.where(v0[:, 1] < SOLE + .012, SOLE + .001, v0[:, 1] + .006 * fz)
    v0[bd, 1] = Y_BOOT + .004
    hv, hf = subdivide(v0, f, 3)
    hn = vertex_normals(hv, hf)
    a, c = J['shinL'], J['footL']
    t = (a[1] - hv[:, 1])
    ang = np.arctan2(hv[:, 0] - np.interp(hv[:, 1], [c[1], a[1]], [c[0], a[0]]), hv[:, 2] - .02)
    r_ = np.random.default_rng(4)
    sp = []
    for i in range(14):                          # creases above the ankle
        sp.append((r_.uniform(-math.pi, math.pi) * .05, a[1] - .125 - r_.uniform(0, .13), r_.normal(0, .28), r_.uniform(.07, .15), r_.uniform(.005, .009), r_.uniform(.002, .0042), r_.normal(0, .5)))
    for i in range(7):
        sp.append((r_.uniform(-math.pi, math.pi) * .05, a[1] - r_.uniform(.25, .36), r_.normal(0, .4), r_.uniform(.08, .16), r_.uniform(.007, .012), r_.uniform(.0015, .003), r_.normal(0, .5)))
    h = folds(ang * .05, hv[:, 1], sp, wrap=2 * math.pi * .05) * smoothstep(.085, .12, hv[:, 1])
    bend = np.exp(-((hv[:, 2] - (toe - .085)) / .012) ** 2) + .7 * np.exp(-((hv[:, 2] - (toe - .11)) / .009) ** 2)
    h += -.0018 * bend * smoothstep(SOLE + .02, SOLE + .05, hv[:, 1]) * (hv[:, 1] < .12)
    h += (fbm(hv * 45, 3, 2) - .5) * .0012
    return hv + hn * h[:, None], hf, v0, f, w


bo_hi, bo_hf, bo_v, bo_f, bo_w = build_boot()
SB = Surface(bo_v, bo_f)
leg_c = lambda y: V(np.interp(y, [J['footL'][1], KNEE], [J['footL'][0], J['shinL'][0]]), y, np.interp(y, [J['footL'][1], KNEE], [J['footL'][2] - .005, J['shinL'][2]]))


def leg_ring(y, n, gap, a0=0.0):
    c = leg_c(y)
    an = a0 + np.linspace(0, 2 * math.pi, n, endpoint=False)
    H = np.array([SB.out(c, V(math.sin(x), 0, math.cos(x)), .2) for x in an])
    r = np.linalg.norm(H - c, axis=1)
    r = np.convolve(np.r_[r[-2:], r, r[:2]], [.1, .2, .4, .2, .1], 'valid')
    return c + np.stack([np.sin(an), 0 * an, np.cos(an)], 1) * (r + gap)[:, None]


# folded cuff at the top, a strap below it and one over the instep, soles
top = Y_BOOT - .012
prof = [(top - .050, .0015), (top - .052, .006), (top - .025, .0085), (top + .012, .0095), (top + .016, .007), (top + .012, .001), (top - .02, -.004)]
G = np.array([leg_ring(min(y, top), 18, g) + V(0, y - min(y, top), 0) for y, g in prof[::-1]])
ws = lambda G: transfer_weights(G.reshape(-1, 3), bo_v, bo_f, bo_w)
add('bootcuffL', 'leather_metal', G, ws(G), wrap=True, kind='bootcuff')
prof = [(.0095, .001), (.008, .0045), (-.008, .0045), (-.0095, .001)]
G = np.array([leg_ring(Y_BOOT - .095 + h, 18, g) for h, g in prof])
add('bootstrapL', 'leather_metal', G, ws(G), wrap=True, kind='strap')
q0 = leg_c(Y_BOOT - .095)
o_ = norm(V(1, 0, .55))
G = buckle(SB.out(q0, o_, .2) + o_ * .004, norm(np.cross(V(0, 1, 0), o_)), V(0, 1, 0), o_, .026, .030, .0028, .003)
add('bootbuckleL', 'leather_metal', G, 'shinL', kind='steel')
c0 = J['footL'] + V(0, -.012, .012)
tilt = norm(V(0, .72, .70))
fr = frame(tilt, V(1, 0, 0))
G = []
for h, g in ((.0105, .001), (.009, .0048), (-.009, .0048), (-.0105, .001)):
    ring = []
    for x in np.linspace(0, 2 * math.pi, 18, endpoint=False):
        d_ = fr[:, 1] * math.cos(x) + fr[:, 2] * math.sin(x)
        ring.append(SB.out(c0 + tilt * h, d_, .2) + d_ * g)
    G.append(ring)
G = smooth_grid(np.array(G), 1, .3, wrap=True)
G[..., 1] = np.maximum(G[..., 1], SOLE * .7)
add('instepL', 'leather_metal', G, ws(G), wrap=True, kind='strap')

low = bo_v[bo_v[:, 1] < SOLE + .03][:, [0, 2]]
cen = low.mean(0)
pts = low
hull2 = []
an = np.linspace(0, 2 * math.pi, 26, endpoint=False)
sup = np.array([(pts @ [math.sin(x), math.cos(x)]).max() for x in an])          # support function -> convex outline
for i, x in enumerate(an):
    x2 = an[(i + 1) % len(an)]
    A2 = np.array([[math.sin(x), math.cos(x)], [math.sin(x2), math.cos(x2)]])
    hull2.append(np.linalg.solve(A2, [sup[i], sup[(i + 1) % len(an)]]))
hull2 = np.array(hull2)
zs = (hull2[:, 1] - hull2[:, 1].min()) / np.ptp(hull2[:, 1])
waist_ = np.exp(-((zs - .42) / .16) ** 2)
cx = cen[0]
hull2[:, 0] = cx + (hull2[:, 0] - cx) * (1 - .13 * waist_)
grow2 = lambda g: hull2 + norm(hull2 - cen) * g
bot = np.where(zs < .40, 0.0, .0) + .008 * np.exp(-((zs - .45) / .13) ** 2)
ring = lambda g, y: np.stack([grow2(g)[:, 0], np.broadcast_to(y, len(hull2)), grow2(g)[:, 1]], 1)
G = np.array([ring(-.006, SOLE + .008), ring(.0035, SOLE + .0065), ring(.0042, SOLE * .55 + bot * .4), ring(.0015, bot), ring(-.02, bot + .0005),
              np.repeat(V(cen[0], .003, cen[1])[None], len(hull2), 0)])
add('soleL', 'leather_metal', G, 'footL', wrap=True, flip=True, kind='sole')

# ---- hands --------------------------------------------------------------------------------------------------------------------
bf = body.faces()
bc = body.v[body.f[bf]].mean(1)


def hand_faces(s, t_from):
    sg = 1 if s == 'L' else -1
    t, _ = arm_param(bc, s)
    return bf[(np.sign(bc[:, 0]) == sg) & (np.abs(bc[:, 0]) > .3) & (t > t_from)]


glove_f = bf[(lambda u: (u[:, 0] > .35) & (u[:, 0] < .78) & (u[:, 1] > .79))(B.uv[B.fuv[bf]].mean(1)) & (bc[:, 0] > 0)]
hv_all = vertex_normals(body.v, body.f[bf])
gl_v = body.v + hv_all * .0016
SH = Surface(*compact(gl_v, body.f[glove_f])[:2])
SHW = Surface(*compact(gl_v, body.f[bf[bc[:, 0] > .30]])[:2])      # hand and forearm


def finger_line(s, fi, seg):
    """Bone line of a finger segment after the hand has been posed."""
    name = f'finger{fi}-{seg}.{s}'
    h, t = body.bone(name)
    M = body.finger_mats[name]
    return (M @ np.r_[h, 1])[:3], (M @ np.r_[t, 1])[:3], M[:3, :3]


# ---- gauntlet: flared vambrace of three lames, back plate, finger plates ----------------------------------------------------------
n = 20
rows, step = [], .0022
ts = [(1.36, .0040, 0), (1.352, .0100, 0), (1.375, .0105, 0), (1.46, .0100, 1), (1.55, .0100, 1), (1.555, .0078, 2), (1.66, .0072, 2), (1.75, .0068, 2),
      (1.755, .0048, 3), (1.86, .0050, 3), (1.945, .0066, 3), (1.955, .0040, 3)]
G = []
for t, g, _ in ts:
    P_, q, c = arm_ring('L', t, n, hull, g + .005)
    m = np.linalg.norm(P_ - c, axis=1)
    m = lerp(m, np.full(n, np.mean(m)), .55)
    G.append(c + q * m[:, None])
G = np.array(G)
VAMB = G
add('vambrace', 'leather_metal', G, arm_weights(G, 'L'), wrap=True, kind='steel')

# what shows between sleeve and hand: glove shaft on the left, linen shirt cuff on the right
SB = Surface(body.v, body.f[bf])


def wrist_tube(name, s, material, prof, kind):
    G = np.array([arm_ring(s, t, 14, SB, g)[0] for t, g in prof])
    add(name, material, G, transfer_weights(G.reshape(-1, 3), body.v, body.f[bf], w_body), wrap=True, kind=kind)


wrist_tube('gloveshaft', 'L', 'leather_metal', [(1.74, .003), (1.88, .0034), (1.96, .0026), (2.02, .0016)], 'glove')
wrist_tube('shirtcuff', 'R', 'cloth_coat', [(1.74, .006), (1.90, .0062), (2.035, .0064), (2.045, .0046), (2.03, .0015)], 'shirt')
palm = body.palm_normal('l')
dors = -palm
wr = J['handL']
kn = [finger_line('L', i, 1)[0] for i in (2, 3, 4, 5)]
along = norm((kn[1] + kn[2]) / 2 - wr)
acr = norm(np.cross(dors, along))
if np.dot(acr, kn[0] - kn[3]) < 0:
    acr = -acr
G = []
hw = np.linalg.norm(kn[0] - kn[3]) / 2 + .012
for i, u_ in enumerate(np.linspace(-.02, 1.0, 7)):
    row = []
    for c_ in np.linspace(-1, 1, 7):
        kx = np.interp(c_, [-1, 0, 1], [np.linalg.norm(kn[3] - wr), np.linalg.norm((kn[1] + kn[2]) / 2 - wr), np.linalg.norm(kn[0] - wr)]) + .006
        b_ = wr + along * kx * u_ + acr * c_ * lerp(.027, hw, max(u_, 0)) - dors * .012
        row.append(SHW.out(b_, norm(dors + acr * c_ * .75), .08) + dors * (.0022 + .0030 * (1 - min(max(u_, 0) * 2.2, 1))))
    G.append(row)
G = smooth_grid(np.array(G), 3, .5)
N = grid_normals(G)
N = N if (N @ dors).mean() > 0 else -N
BACK_G, BACK_N = G, N
S = shell(G, N, .0036, sink=.0015)
fl = np.dot(np.cross(S[3, 4] - S[3, 3], S[2, 3] - S[3, 3]), dors) < 0
add('backplate', 'leather_metal', S, 'handL', flip=bool(fl), kind='steel')

for fi in (2, 3, 4, 5, 1):
    for seg in ((1, 2, 3) if fi > 1 else (2, 3)):
        h, t, M = finger_line('L', fi, seg)
        ax = norm(t - h)
        up_ = M @ dors if fi > 1 else M @ norm(dors * .4 + acr * .9)
        up_ = norm(up_ - ax * np.dot(up_, ax))
        si = np.cross(ax, up_)
        L_ = np.linalg.norm(t - h)
        G = []
        for u_ in ((.02, .5, .94) if seg < 3 else (.05, .55, 1.12)):
            row = []
            for x in np.linspace(-1.35, 1.35, 5):
                d_ = up_ * math.cos(x) + si * math.sin(x)
                p0 = lerp(h, t, u_)
                hit = SH.out(p0, d_, .05)
                r = min(np.linalg.norm(hit - p0), .0125)
                row.append(p0 + d_ * r)
            G.append(row)
        G = np.array(G)
        Nn = np.array([[norm(p - lerp(h, t, .5) - ax * np.dot(p - lerp(h, t, .5), ax)) for p in r] for r in G])
        S = shell(G, Nn, .0021 if seg > 1 else .0027, sink=.0008, sides='tb')
        fl = np.dot(np.cross(S[2, 1] - S[1, 1], S[1, 2] - S[1, 1]), Nn[1, 1]) < 0
        add(f'finger{fi}{seg}', 'leather_metal', S, 'handL', flip=bool(fl), kind='steel')

# ---- layered shoulder plate on the right --------------------------------------------------------------------------------------------
aR, bR = J['upperArmR'], J['foreArmR']
axR = norm(bR - aR)
crown = norm(V(0, 1, 0) - axR * axR[1])
frontR = norm(np.cross(axR, crown))
if frontR[2] < 0:
    frontR = -frontR


def lame(name, s0, s1, gap0, gap1, span, nr, w, bulge=.0, nc=11):
    G = []
    for i in range(nr):
        k = i / (nr - 1)
        s_ = lerp(s0, s1, k)
        c = aR + axR * s_ - crown * .01
        sp = span * (1 - .10 * (1 - k)) if name == 'cap' else span
        row = []
        for x in np.linspace(-sp, sp, nc):
            d_ = norm(crown * math.cos(x) + frontR * math.sin(x))
            row.append(SC.out(c, d_, .3) + d_ * (lerp(gap0, gap1, k) + bulge * math.sin(math.pi * k)))
        G.append(row)
    G = smooth_grid(np.array(G), 5, .5)
    N = grid_normals(G)
    c = aR + axR * (s0 + s1) / 2
    if np.einsum('ijk,ijk->', N, G - c) < 0:
        N = -N
    S = shell(G, N, .0032, sink=.0)
    m = S[len(S) // 2, nc // 2]
    fl = np.dot(np.cross(S[3, 5] - S[2, 5], S[2, 6] - S[2, 5]), N[1, 5]) < 0
    wv = from_coat(S)                            # follows the sleeve below it, so that it never sinks in, but bends less
    wm = rig.mix(len(wv), **{k: np.full(len(wv), v) for k, v in w.items()})[:, :wv.shape[1]]
    wv = .55 * wv + .30 * wv.mean(0) + .15 * wm
    add(name, 'leather_metal', S, wv, flip=bool(fl), kind='pauldron')


lame('lame3', .108, .160, .0085, .0095, 1.30, 4, {'upTwistR': .7, 'upperArmR': .3})
lame('lame2', .066, .118, .0120, .0125, 1.40, 4, {'upTwistR': 1.0})
lame('lame1', .022, .076, .0165, .0165, 1.48, 4, {'upTwistR': .96, 'shoulderR': .04})
lame('cap', -.062, .038, .012, .0215, 1.50, 7, {'upTwistR': .88, 'shoulderR': .12}, bulge=.004)

# the grip lies diagonally in a real fist: tilt the hand a little towards the blade
rig.R['handR'] = rot_axis(V(1, 0, 0), math.radians(13)) @ rig.R['handR']
rig._place()
# ---- sword ----------------------------------------------------------------------------------------------------------------------------
f1 = [finger_line('R', i, 1) for i in (2, 3, 4, 5)]
f2 = [finger_line('R', i, 2) for i in (2, 3, 4, 5)]
f3 = [finger_line('R', i, 3) for i in (2, 3, 4, 5)]
tun = np.array([(a_[0] + a_[1] + b_[1] + c_[1]) / 4 for a_, b_, c_ in zip(f1, f2, f3)])
grip_c = rig.to_rest('handR', tun.mean(0))
grip_a = norm(rig.R['handR'] @ (tun[0] - tun[3]))
src = {b['name']: np.array(b['pos']) for b in rig.src['bones']}
tip = np.array(next(s['pos'] for s in rig.src['sockets'] if s['name'] == 'weaponTip'))
D = norm(tip - src['w_sword'])
log('grip centre from wrist', (grip_c - P['handR']).round(3), 'axis', grip_a.round(2), 'sword', D.round(2), 'angle', round(math.degrees(math.acos(np.dot(D, grip_a))), 1))
rig.add_bone_rest('w_sword', 'handR', grip_c)

rig.R['w_sword'] = rig.R['handR']
rig._place()
EDGE, FLAT = norm(np.cross(V(1, 0, 0), D)), V(1, 0, 0)
WS = P['w_sword']
at = lambda d_, e=0.0, x=0.0: WS + D * d_ + EDGE * e + FLAT * x


def sword_part(name, G, kind, wrap=True, flip=False):
    add(name, 'leather_metal', rig.to_bind('w_sword', G), 'w_sword', wrap=wrap, flip=flip, kind=kind)


L0, L1 = .078, float(np.linalg.norm(tip - src['w_sword']))
G = []
for d_, w_, t_ in ((L0, .0255, .0036), (L0 + .02, .025, .0036), (.35, .0225, .0031), (.62, .0200, .0027), (.86, .0165, .0022), (L1 - .05, .0115, .0018), (L1, .0006, .0004)):
    sec = [(1, 0), (.62, .80), (.30, .62), (-.30, .62), (-.62, .80), (-1, 0), (-.62, -.80), (-.30, -.62), (.30, -.62), (.62, -.80)]
    G.append([at(d_, w_ * a_, t_ * b_) for a_, b_ in sec])
sword_part('blade', np.array(G), 'blade')
G = []
for e_, r1, r2, back in ((-.104, .002, .002, .016), (-.102, .0085, .0075, .0155), (-.088, .0078, .0065, .0105), (-.05, .0062, .0056, .0035), (-.018, .0095, .0085, 0), (0, .0105, .012, 0), (.018, .0095, .0085, 0),
                       (.05, .0062, .0056, .0035), (.088, .0078, .0065, .0105), (.102, .0085, .0075, .0155), (.104, .002, .002, .016)):
    G.append([at(L0 - .004 + back + r1 * math.cos(x), e_, r2 * math.sin(x)) for x in np.linspace(0, 2 * math.pi, 8, endpoint=False)])
sword_part('guard', np.array(G), 'brass_dark', flip=True)
G = []
for d_, r in ((L0 - .008, .0125), (.066, .0122), (.03, .0135), (-.02, .0142), (-.06, .0128), (-.088, .0112)):
    G.append([at(d_, r * 1.12 * math.cos(x), r * .88 * math.sin(x)) for x in np.linspace(0, 2 * math.pi, 10, endpoint=False)])
sword_part('grip', np.array(G), 'grip', flip=True)
G = []
for d_, r in ((-.086, .0115), (-.0905, .0135), (-.098, .0215), (-.110, .0240), (-.121, .0190), (-.127, .0085), (-.128, .0003)):
    G.append([at(d_, r * math.cos(x), r * .82 * math.sin(x)) for x in np.linspace(0, 2 * math.pi, 12, endpoint=False)])
sword_part('pommel', np.array(G), 'steel', flip=True)

# ---- scabbard on his back: stays there when the sword is drawn, lies along the line on which the game hangs the sheathed sword -------------
STOW_Q = np.array([.4841563, .1608723, .2711979, .8161890])              # turn of the sheathed sword against the chest (x y z w, weapons.js 'sword'.stow in the slot 'back')
STOW_AT = np.array([-.160, .165])                                        # its grip beside and above the chest joint (m)
_qv = lambda v: v + 2 * np.cross(STOW_Q[:3], np.cross(STOW_Q[:3], v) + STOW_Q[3] * v)
SD, SE, SF = (_qv(x) for x in (D, EDGE, FLAT))
_coat = Surface(rig.to_rest('chest', coat_v), tri_faces(trunk))
_line = [np.r_[P['chest'][:2] + STOW_AT, 0] + SD * d_ for d_ in np.linspace(L0, L1, 30)]
_gap = []
for q_ in _line:                                                         # how far behind the joint the coat reaches along that line
    if q_[1] > Y_BELT + .02 and abs(q_[0]) < .17:
        _gap.append(_coat.out(V(q_[0], q_[1], P['chest'][2]), V(0, 0, -1), .5)[2] - q_[2])
STOW_Z = min(_gap) - .013 - P['chest'][2]
SO = P['chest'] + V(*STOW_AT, STOW_Z)
log('sheathed sword: along', SD.round(2), 'behind the chest', round(float(STOW_Z), 3), 'coat', np.round(_gap, 3).tolist())
sat = lambda d_, e=0.0, x=0.0: SO + SD * d_ + SE * e + SF * x


def tube(rows, n=8, pow_=.8):
    """Flat oval tube: rows of (place along the sword, half width, half thickness)."""
    c_ = [2 * math.pi * k / n for k in range(n)]
    return np.array([[sat(d_, w_ * math.copysign(abs(math.cos(x)) ** pow_, math.cos(x)), t_ * math.copysign(abs(math.sin(x)) ** pow_, math.sin(x))) for x in c_] for d_, w_, t_ in rows])


def on_back(name, G, kind, flip=False):
    add(name, 'leather_metal', rig.to_bind('chest', G), 'chest', wrap=True, flip=flip, kind=kind)


on_back('sheath', tube([(L0 + .012, .0265, .0050), (L0 + .012, .0315, .0085), (.35, .0290, .0080), (.62, .0262, .0074), (.86, .0225, .0066), (L1 - .03, .0170, .0058), (L1 + .012, .0085, .0045), (L1 + .015, .001, .001)]), 'strap')
on_back('sheath_mouth', tube([(L0 + .010, .0300, .0070), (L0 + .010, .0338, .0106), (L0 + .046, .0332, .0102), (L0 + .046, .0300, .0076)]), 'brass_dark')
on_back('sheath_tip', tube([(L1 - .075, .0165, .0055), (L1 - .075, .0210, .0085), (L1 - .02, .0180, .0078), (L1 + .016, .0095, .0062), (L1 + .021, .001, .001)]), 'brass_dark')
for k_, d_ in enumerate((.24, .40)):                                     # two loops of the shoulder strap hold it
    on_back(f'sheath_loop{k_}', tube([(d_ - .014, .0300, .0080), (d_ - .013, .0345, .0125), (d_ + .013, .0342, .0122), (d_ + .014, .0300, .0080)]), 'belt')

# ---- sockets -----------------------------------------------------------------------------------------------------------------------------
rig.socket('weaponTip', 'w_sword', at(L1))
rig.socket('handR', 'handR', P['w_sword'], rig.rig_socket_rot('handR'))
rig.socket('handL', 'handL', P['handL'] + (P['w_sword'] - P['handR']) * [-1, 1, 1], rig.rig_socket_rot('handL'))
scale = P['neck'][1] / src['neck'][1]
for n_, b_ in (('back', 'chest'), ('chest', 'chest'), ('lantern', 'lanternPivot')):
    sk_ = next(s for s in rig.src['sockets'] if s['name'] == n_)
    o_ = (np.array(sk_['pos']) - src[b_]) * scale
    if n_ == 'chest':
        o_ = SC.out(P['chest'] + V(0, .02, 0), V(0, 0, 1)) - P['chest'] + V(0, 0, .01)
    if n_ == 'back':
        o_ = SC.out(P['chest'] + V(0, .05, 0), V(0, 0, -1)) - P['chest'] - V(0, 0, .02)
        log('socket back', o_.round(4))
        o_ = V(o_[0], o_[1], STOW_Z + .030)
    rig.socket(n_, b_, P[b_] + o_, sk_.get('rot'))
top_y = body.v[B.verts_of('body'), 1].max()
rig.socket('head', 'head', V(0, top_y + P['head'][1] - J['head'][1] + .02, J['head'][2] - .02))

# ---- head, right hand, eyes -----------------------------------------------------------------------------------------------------------------
EYE = (body.joint('l-eye') + body.joint('r-eye')) / 2
EY = EYE[1]
HC = V(0, EY + .035, body.v[B.verts_of('body')][body.v[B.verts_of('body'), 1] > EY][:, 2].mean())      # centre of the skull
fuvc = B.uv[B.fuv[bf]].mean(1)                    # centre of every body face in the MakeHuman texture
is_face = (fuvc[:, 0] > .636) & (fuvc[:, 1] < .862)
is_mouth = (fuvc[:, 0] > .74) & (fuvc[:, 1] > .862)
is_hand = (fuvc[:, 0] > .35) & (fuvc[:, 0] < .78) & (fuvc[:, 1] > .79)
head_f = bf[(bc[:, 1] > Y_NECK + .004) & (np.abs(bc[:, 0]) < .13) & is_face]
mouth_f = bf[is_mouth]
hand_f = bf[is_hand & (bc[:, 0] < 0)]
UNIT = 'expression/units/caucasian'
MORPH = {'blink': {'expression/units/caucasian/eye-left-closure': 1, 'expression/units/caucasian/eye-right-closure': 1},
         'browUp': {f'{UNIT}/eyebrows-left-up': .50, f'{UNIT}/eyebrows-right-up': .60, f'{UNIT}/eyebrows-left-inner-up': .55, f'{UNIT}/eyebrows-right-inner-up': .60},
         'browDown': {'expression/units/caucasian/eyebrows-left-down': 1, 'expression/units/caucasian/eyebrows-right-down': .9},
         'smile': {'expression/units/caucasian/mouth-corner-puller': .8, 'expression/units/caucasian/mouth-elevation': .2},
         'mouthOpen': {'expression/units/caucasian/mouth-open': .8},
         'mouthWide': {f'{UNIT}/mouth-retraction': .75, f'{UNIT}/mouth-part-later': .55, f'{UNIT}/mouth-open': .10},                 # E, I, S
         'mouthRound': {f'{UNIT}/mouth-pursing': .75, f'{UNIT}/mouth-protusion': .45, f'{UNIT}/mouth-open': .34},                    # O, U
         'fear': {f'{UNIT}/eyebrows-left-inner-up': .8, f'{UNIT}/eyebrows-right-inner-up': .95, f'{UNIT}/eyebrows-left-up': .3, f'{UNIT}/eyebrows-right-up': .25,
                  f'{UNIT}/eye-left-opened-up': .8, f'{UNIT}/eye-right-opened-up': .85, f'{UNIT}/mouth-depression-retraction': .5, f'{UNIT}/mouth-open': .14, f'{UNIT}/neck-platysma': .4}}
DELTA = {k: body.morph_delta(t) for k, t in MORPH.items()}
DELTA['blink'] += V(0, 0, .0016) * smoothstep(.001, .006, np.linalg.norm(DELTA['blink'], axis=1))[:, None]     # closed lids clear the cornea


def warp_table(focus, share, lo, hi, soft=.03):
    """Monotone 0..1 map of [lo, hi] that spends `share` of the length on the focus interval."""
    x = np.linspace(lo, hi, 600)
    a_, b_ = focus
    d_in, d_out = share / (b_ - a_), (1 - share) / max(hi - lo - (b_ - a_), 1e-6)
    k = smoothstep(a_ - soft, a_ + soft, x) * (1 - smoothstep(b_ - soft, b_ + soft, x))
    c = np.cumsum(lerp(d_out, d_in, k))
    c = (c - c[0]) / (c[-1] - c[0])
    return lambda q: np.interp(q, x, c)


uv_h, uv_r = B.uv[B.fuv[head_f]].reshape(-1, 2), B.uv[B.fuv[hand_f]].reshape(-1, 2)
hl, hh = uv_h.min(0), uv_h.max(0)
WX, WY = warp_table((.405, .63), .60, hl[1], hh[1]), warp_table((.735, .975), .74, hl[0], hh[0])
mt = B.uv[B.fuv[mouth_f]].reshape(-1, 2)
SKIN_HEAD, SKIN_HAND = (.004, .004, .992, .786), (.004, .796, .50, .20)
SKIN_MOUTH, SKIN_TEETH, SKIN_TONGUE = (.512, .798, .09, .096), (.512, .902, .09, .042), (.512, .952, .09, .040)
SKIN_EYE = {'L': (.612, .798, .192, .192), 'R': (.806, .798, .192, .192)}


def skin_uv(uv, hand):
    if hand == 'mouth':
        q = (uv - mt.min(0)) / np.ptp(mt, axis=0)
        x, y, w, h = SKIN_MOUTH
    elif hand:
        q = (uv - uv_r.min(0)) / (uv_r.max(0) - uv_r.min(0))
        x, y, w, h = SKIN_HAND
    else:
        q = np.stack([WX(uv[:, 1]), WY(uv[:, 0])], 1)
        x, y, w, h = SKIN_HEAD
    return q * [w, h] + [x, y]


log('faces: head', len(head_f), 'mouth', len(mouth_f), 'hand', len(hand_f))
HAIRLINE = (np.radians([0, 14, 28, 42, 56, 68, 78, 88, 100, 112, 128, 150, 180]), np.array([.061, .062, .066, .061, .047, .033, .021, .004, -.014, -.030, -.066, -.080, -.084]))


def hair_height(p):
    """Height above the hairline (metres, negative = bare skin)."""
    az = np.arctan2(np.abs(p[..., 0]), p[..., 2] - HC[2])
    return p[..., 1] - EY - np.interp(az, *HAIRLINE)


ear_v = np.zeros(len(body.v), bool)
scalp_f = head_f[hair_height(bc[np.isin(bf, head_f)]) > -.004]
hf_c = body.v[body.f[scalp_f]].mean(1)
hf_n = np.einsum('ij,ij->i', norm(np.cross(body.v[body.f[scalp_f, 1]] - body.v[body.f[scalp_f, 0]], body.v[body.f[scalp_f, 2]] - body.v[body.f[scalp_f, 0]])), norm(hf_c - HC))
ear_z = np.abs(hf_c[:, 0]) > np.interp(hf_c[:, 1] - EY, [-.05, .03, .06], [.070, .078, .09])
near_ear = (np.abs(hf_c[:, 1] - EY + .005) < .045) & (np.abs(hf_c[:, 2] - HC[2]) < .035) & (np.abs(hf_c[:, 0]) > .066)
scalp_f = scalp_f[(hf_n > .35) & ~(near_ear & (hf_n < .8))]
scv, scf, scu = compact(body.v, body.f[scalp_f])
skin_parts, skin_src = [], []
for name, fs, hand in (('head', head_f, False), ('mouth', mouth_f, 'mouth'), ('handR', hand_f, True)):
    p = Part.from_faces(name, 'skin', body.v, body.f[fs], B.fuv[fs], B.uv, w_body, normals=hv_all, morphs=None if hand is True else DELTA)
    mh_uv, p.uv = p.uv.copy(), skin_uv(p.uv, hand)
    skin_src.append((name, p.uv, p.tris, np.c_[p.pos, p.nrm, mh_uv]))        # full mesh, for painting
    # denser where it counts: the face; the scalp, neck and the inside of the mouth may lose triangles
    if name == 'head':
        front = smoothstep(HC[2] - .01, HC[2] + .03, p.pos[:, 2]) * smoothstep(EY - .135, EY - .10, p.pos[:, 1]) * (1 - smoothstep(EY + .05, EY + .075, p.pos[:, 1]))
        front = np.maximum(front, .75 * (np.abs(p.pos[:, 0]) > .072) * (np.abs(p.pos[:, 1] - EY) < .06))          # ears
        neck_ = np.clip(1 - smoothstep(EY - .095, EY - .075, p.pos[:, 1]), 0, 1)
        front = np.maximum(front, neck_)                                   # the open edge of the neck must not be pulled out of the neckcloth
        p = thin_open(p, 1 - .86 * (1 - front[p.tris].mean()), front, 1.0) if not ULTRA else p
    else:
        p = mouth_lining(p, body, mouth_f, head_f, 1.0, ULTRA) if name == 'mouth' else decimate_part(p, .38 * (2 if ULTRA else 1))
    p.zone = name
    skin_parts.append(p)
skin_parts += mouth_parts(body, rig, mouth_f, head_f, DELTA, SKIN_TEETH, SKIN_TONGUE, fine=ULTRA, drops=(.0036, .0042), hide=.0034)
EYES = {}
for s in 'LR':
    G, c, r, th = eyeball(body, s.lower(), *((11, 24) if ULTRA else (8, 14)))
    u_ = eye_uv(th, G.shape[1])
    p = grid_part('eye' + s, 'skin', G, wrap=True, w=rig.one(G.shape[0] * G.shape[1], 'eye' + s), uv=u_)
    fl = np.dot(p.nrm.mean(0), V(0, 0, 1)) < 0
    if fl:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    p.nrm = norm(p.pos - c)
    x, y, w, h = SKIN_EYE[s]
    p.uv = p.uv * [w, h] + [x, y]
    rig.J['eye' + s] = c
    EYES[s] = (c, r)
    skin_parts.append(p)
rig._place()

# ---- hair -------------------------------------------------------------------------------------------------------------------------------------
smooth_head = compact(smooth_mesh(body.v, body.f[bf], 3, .5), body.f[head_f[(body.v[body.f[head_f]].mean(1)[:, 1] > EY - .155) & (np.abs(body.v[body.f[head_f]].mean(1)[:, 0]) < .078)]])
SCALP = Surface(smooth_head[0], smooth_head[1])

def comb(p, n, t):
    """Combed back from the forehead, over the ears down to the nape."""
    q = p - HC
    side = smoothstep(.030, .066, abs(q[0]))
    back = 1 - smoothstep(-.085, -.01, q[2])
    top = V(q[0] * 1.2, .25 * (1 - back) * (1 - side), -1.0)
    low = V(q[0] * .8, -.62, -.85)
    nape = V(q[0] * -1.5, -1.0, -.12)
    d = lerp(top, low, side)
    burn_ = side * smoothstep(.012, .030, q[2]) * (1 - smoothstep(EY + .004, EY + .034, p[1]))      # sideburns grow straight down
    d = lerp(d, V(0, -1, -.10), burn_)
    return lerp(d, nape, back * (1 - smoothstep(.0, .085, p[1] - EY)))


# roots: spread evenly over the scalp
r_ = np.random.default_rng(21)
tri = tri_faces(scf)
ar = np.linalg.norm(np.cross(scv[tri[:, 1]] - scv[tri[:, 0]], scv[tri[:, 2]] - scv[tri[:, 0]]), axis=1)
cand = tri[r_.choice(len(tri), 14000, p=ar / ar.sum())]
bcr = r_.dirichlet((1, 1, 1), 14000)
cand = np.einsum('ij,ijk->ik', bcr, scv[cand])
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


ev_ = body.v[np.unique(body.f[head_f])]
ev_ = ev_[(ev_[:, 0] > ev_[:, 0].max() - .012) & (np.abs(ev_[:, 1] - EY) < .06)]
EAR = (ev_.min(0) + ev_.max(0)) / 2                    # middle of the outer ear


def at_ear(P_, ry=.030, rz=.020):
    return (np.abs(P_[..., 0]) > .055) & ((((P_[..., 1] - EAR[1] + .004) / ry) ** 2 + ((P_[..., 2] - EAR[2]) / rz) ** 2) < 1)


def clear_of_ear(q):
    return not any(at_ear(q['p'] + q['s'] * k).any() for k in (-.8, 0, .8))


HA = 2048 if ULTRA else 1024
LH = .62
LASH, BROW = (.0, .70, .30, .30), (.32, .66, .14, .15)
_l = dict(width=(.75, 1.25), length=(.72, 1.0), root=.16)
LANES = {       # one lane of the hair atlas per kind of lock, see charlib.hair_strands
    'dense0': dict(width=(.75, 1.25), cell=(0, 0, .125, LH), length=(.5, 1.0), root=.16, clumps=7, hairs=52, stray=14, tight=.45, spread=.9, wave=.02, drift=.2, depth=.3),
    'dense1': dict(width=(.75, 1.25), cell=(.125, 0, .125, LH), length=(.5, 1.0), root=.16, clumps=6, hairs=56, stray=14, tight=.55, spread=.9, wave=.03, drift=.3, depth=.3),
    'lock0': dict(_l, cell=(.25, 0, .125, LH), clumps=5, hairs=40, stray=12, tight=.70, spread=.78, wave=.05, drift=.5),
    'lock1': dict(_l, cell=(.375, 0, .125, LH), clumps=4, hairs=44, stray=12, tight=.76, spread=.75, wave=.06, drift=.6),
    'lock2': dict(_l, cell=(.5, 0, .125, LH), clumps=3, hairs=46, stray=14, tight=.78, spread=.66, wave=.07, drift=.6),
    'thin0': dict(cell=(.625, 0, .125, LH), clumps=5, hairs=8, stray=12, length=(.6, 1.0), tight=.6, spread=.8, wave=.06, drift=.8, width=(.6, 1.0), frizz=.02),
    'thin1': dict(cell=(.75, 0, .125, LH), clumps=2, hairs=6, stray=10, length=(.55, 1.0), tight=.5, spread=.9, wave=.09, drift=1.0, width=(.55, .9), frizz=.035),
    'baby': dict(cell=(.875, 0, .125, .30), clumps=0, hairs=0, stray=22, length=(.4, 1.0), wave=.08, drift=.35, width=(.55, .9), frizz=.01, root=.25),
    'brow': dict(cell=BROW, clumps=3, hairs=3, stray=6, length=(.5, 1.0), tight=.3, spread=.9, wave=.06, drift=.5, width=(.5, .9), frizz=.01, root=.3, depth=.2)}
side_ = np.abs(cand[:, 0]) > .058
burn_z = (np.abs(cand[:, 0]) > .05) & (cand[:, 2] > HC[2] + .008) & (cand[:, 1] < EY + .034)
nape_ = (cand[:, 1] < EY - .005) & (cand[:, 2] < HC[2])
behind = (cand[:, 1] < EAR[1] - .004) & (cand[:, 2] > EAR[2] - .034) & ~burn_z            # bare skin below and right behind the ear
front_ = smoothstep(.02, .085, cand[:, 2] - HC[2]) * (np.abs(cand[:, 0]) < .062)
up_ = smoothstep(EY + .03, EY + .075, cand[:, 1])
ragged = lambda n: r_.uniform(.75, 1.2, n)
lock_grey = lambda R: np.exp(-((R[:, 0] - .027) / .0065) ** 4) * (R[:, 2] - HC[2] > .010) * r_.uniform(.15, .48, len(R)) + .10 * (np.abs(R[:, 0]) > .06) * r_.random(len(R))       # share of white hairs


def layer(keep, radius, length, lift, width, lanes, depth, start=.003, short=(.5, .36), **kw):
    """One layer of locks: which roots, how far apart, size, texture lanes. short = length at the sides / at the nape."""
    i = np.nonzero(keep & (hh_ > start - .004 + .016 * r_.random(len(hh_)) ** 1.5) & ~behind)[0]        # no straight edge: some roots stand before the others
    i = i[poisson(cand[i], radius * (1 if ULTRA else 1.56))]
    n = len(i)
    L = length * ragged(n) * np.where(side_[i], short[0], 1) * np.where(nape_[i], short[1], 1) * np.where(burn_z[i], .42, 1)
    H = lift * r_.uniform(.45, 1.25, n) * lerp(.34, 1, up_[i]) * (1 + .8 * front_[i])
    W = width * r_.uniform(.8, 1.2, n) * (1 if ULTRA else 1.22) * np.where(burn_z[i], .5, 1) * lerp(.42, 1, smoothstep(.004, .034, hh_[i]))      # narrow at the edge, else the wide cards end like a comb
    c = grow_locks(SCALP, cand[i], comb, L, H, W, layer=np.clip(depth + r_.normal(0, .06, n), 0, 1), rng_=r_, grey=lock_grey(cand[i]), **kw)
    rc = [lane_rect(LANES[lanes[int(r_.integers(len(lanes)))]]['cell'], r_) for _ in c]
    ok = [clear_of_ear(q) for q in c]
    return [q for q, o in zip(c, ok) if o], [q for q, o in zip(rc, ok) if o]


any_ = np.ones(len(cand), bool)
top_ = cand[:, 1] > EY + .032
sg = (lambda a, b: a) if ULTRA else (lambda a, b: b)
LAYERS = [         # combed back with the fingers: every lock lies on the ones below it, only the outermost thin hairs stand off a little
    (layer(~burn_z, .0120, .074, .0040, .026, ('dense0', 'dense1'), .10, .011, segs=sg(4, 3), roll=.05, stand=.25, free=1.0), 2),
    (layer(~burn_z, .0135, .096, .0085, .023, ('dense1', 'lock0', 'lock1'), .42, .009, segs=sg(6, 4), roll=.08, noise=.08, free=1.0, taper=.5, stand=.5), sg(3, 2)),
    (layer((top_ | ~nape_) & ~burn_z, .0145, .118, .0110, .020, ('lock0', 'lock1', 'lock2'), .72, .009, segs=sg(6, 5), roll=.10, noise=.11, free=1.0, taper=.6, stand=.6), sg(3, 2)),
    (layer((top_ | ~nape_) & ~burn_z, .0165, .122, .0130, .019, ('thin0', 'lock2'), .92, .006, segs=sg(6, 5), roll=.16, noise=.18, free=1.0, taper=.6, stand=.6), 2)]
if ULTRA:
    LAYERS.append((layer(~burn_z, .0180, .104, .0148, .022, ('thin1', 'thin0'), 1.0, .004, segs=6, roll=.25, noise=.32, free=.9, taper=.5, stand=.6), 2))
# thin short hairs along the hairline, three wisps that have slipped onto the brow
i_ = np.nonzero((hh_ > -.004 + .004 * r_.random(len(hh_))) & ((hh_ < .013) | burn_z) & ~nape_)[0]
i_ = i_[poisson(cand[i_], sg(.0040, .0062))]
c_ = [q for q in grow_locks(SCALP, cand[i_], comb, r_.uniform(.018, .046, len(i_)), r_.uniform(.001, .004, len(i_)), .012, layer=.55, segs=sg(4, 3), rng_=r_, roll=.2, stand=.25, noise=.30, grey=lock_grey(cand[i_])) if clear_of_ear(q)]
for q in c_:
    q['from'] = .35
wisp = []
for x_, h_, L_, sd_ in ((.026, .068, .040, 1), (.018, .069, .028, 1), (-.036, .068, .032, -1)):
    s0 = SCALP.out(V(x_, EY + h_, HC[2]), V(x_ * .6, .1, 1)) + V(0, -.001, -.006)
    pts = catmull([s0, s0 + V(sd_ * .003, .004, .010), s0 + V(sd_ * .008, -.004, .016), s0 + V(sd_ * .013, -L_ * .5, .014), s0 + V(sd_ * .017, -L_, .008)], 8)
    pts = SCALP.push_out(pts, .003)
    nn_ = norm(pts - HC)
    wisp.append(dict(p=pts, s=norm(np.cross(nn_, norm(np.gradient(pts, axis=0)))) * .014, n=nn_, layer=.95, id=.5, grey=0.0))
LAYERS.insert(2, ((c_ + wisp, [lane_rect(LANES['baby']['cell'], r_) for _ in c_] + [lane_rect(LANES['thin1']['cell'], r_) for _ in wisp]), 2))
w_head = rig.one(1, 'head')
hair_layers = [hair_cards(f'cards{k}', 'hair', c, rc, w_head, cols=n_, bow=.10) for k, ((c, rc), n_) in enumerate(LAYERS)]
hair_cards_ = Part.join('cards', 'hair', hair_layers)
log('hair layers', [len(p_.tris) for p_ in hair_layers])
SKINS = Surface(body.v, body.f[head_f])


def on_face(p):
    """Morphs of the face for things that grow on it."""
    i, d_ = nearest(p.pos, body.v[HV], 3)
    k = 1 / (d_ + 1e-4)
    k = k / k.sum(1, keepdims=True)
    p.morphs = {n_: np.einsum('ij,ijk->ik', k, d[HV][i]) for n_, d in DELTA.items()}
    return p


HV = np.unique(body.f[head_f])
brow_m, lash_m = body.fit('eyebrows_eyebrow010'), body.fit('eyelashes_eyelashes01')


def face_proxy(name, m, pack, cell, lift=0.0):
    n_ = vertex_normals(m.v, m.f)
    mo = {k: body.fit(pack, body.v + d).v - m.v for k, d in DELTA.items()}
    lo, hi = m.uv[m.fuv].reshape(-1, 2).min(0), m.uv[m.fuv].reshape(-1, 2).max(0)
    uv_ = (m.uv - lo) / (hi - lo) * [cell[2], cell[3]] + [cell[0], cell[1]]
    p = Part.from_faces(name, 'hair', m.v + V(0, 0, lift), m.f, m.fuv, uv_, rig.one(len(m.v), 'head'), morphs=mo)
    p.src_box = (lo, hi)
    return p


keep = lash_m.uv[lash_m.fuv].mean(1)[:, 1] < .5            # upper lashes only; the lower ones read as a black fence
lash_m.f, lash_m.fuv = lash_m.f[keep], lash_m.fuv[keep]


lashes = face_proxy('lashes', lash_m, 'eyelashes_eyelashes01', LASH)


def brow_cards():
    """Short tufts along the arch of the brow, upwards at the root of the nose and flatter towards the temple."""
    locks, rc = [], []
    for sd in (1, -1):
        b_v = brow_m.v[np.sign(brow_m.v[:, 0]) == sd]
        lo_x, hi_x = np.abs(b_v[:, 0]).min(), np.abs(b_v[:, 0]).max()
        xs_ = np.linspace(lo_x, hi_x, 9)
        mid_y = np.array([np.mean(b_v[np.argsort(np.abs(np.abs(b_v[:, 0]) - x_))[:6], 1]) for x_ in xs_])
        n = sg(17, 11)
        for row in range(2):
            for k in range(n):
                u = (k + r_.uniform(-.3, .3) + .5) / n
                if u > .90 or (row == 0 and (u > .72 or u < .06)):       # the thin end is only painted, single tufts there look like dots
                    continue
                x = lerp(lo_x, hi_x, u)
                hgt = np.interp(u, [0, .3, .7, 1], [.0030, .0034, .0024, .0008])
                y = np.interp(x, xs_, mid_y) + hgt * lerp(-1.5, .9, (row + .5) / 2) - .0008
                p0 = SKINS.out(V(sd * x, y, HC[2]), V(sd * x * 1.5, 0, 1))
                a = lerp(1.25, .16, smoothstep(0, .5, u)) + r_.normal(0, .12) - .30 * row / 2
                L_ = np.interp(u, [0, .25, .8, 1], [.0085, .0105, .0095, .006]) * r_.uniform(.85, 1.15)
                pts, nn_ = [], []
                for t in np.linspace(0, 1, 4):
                    q, n0 = SKINS.near(p0 + V(sd * math.cos(a), math.sin(a), 0) * L_ * t)
                    pts.append(q + n0 * (.0002 + .0016 * math.sin(t * 2.2)))
                    nn_.append(n0)
                pts, nn_ = np.array(pts), np.array(nn_)
                locks.append(dict(p=pts, s=norm(np.cross(nn_, norm(np.gradient(pts, axis=0)))) * .0066 * np.interp(u, [0, .15, .85, 1], [.75, 1, .9, .6]), n=nn_, **{'from': .4}, layer=.75, id=float(r_.random()), grey=float(r_.random() < .08) * .4))
                rc.append(lane_rect(BROW, r_, pad=.002))
    return on_face(hair_cards('brows', 'hair', locks, rc, w_head, cols=2))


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
        d = comb(p[y, x], None, 0)
        d = d / np.linalg.norm(d) * rr.uniform(.004, .010) * (.35 + .65 * dens[y, x])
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


def tail(ps):
    """Running number of triangles after each layer: what a weaker tier may leave out comes last."""
    return np.cumsum([len(p_.tris) for p_ in ps]).tolist()


lashes.hair = np.c_[np.full((len(lashes.pos), 1), .9), np.full((len(lashes.pos), 1), .6), np.full((len(lashes.pos), 1), .5), np.zeros((len(lashes.pos), 1))]
_first = Part.join('fix', 'hair', [lashes, brow_cards(), hair_layers[0], hair_layers[1]])
hair_parts = [_first] + hair_layers[2:]
HAIR_STEPS = tail(hair_parts)
hair_cards_part = hair_cards_


# ==== textures ==================================================================================================================================
def paint_hair():
    """Real strands (charlib.hair_lanes) in Kael's colours; the lashes come from the lash picture."""
    m = cached('kael_hair', [json.dumps(LANES, sort_keys=True), 'c'], lambda: hair_lanes(LANES, 2048, 32))
    c_, s_ = hair_paint(m, [(.97, (.042, .030, .025), (.185, .130, .097)), (.03, (.26, .24, .22), (.46, .43, .39))], HA, root=.60, deep=.60)
    x0, y0, w, h = [int(round(q * HA)) for q in LASH]
    uu, vv = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    lo, hi = lashes.src_box
    a_ = blur(load_img(PACKS + '/textures/eyelashes_eyelashes01.png', None, 'RGBA')[..., 3], .8)
    a_ = sample(a_[..., None], lerp(lo[0], hi[0], uu), lerp(lo[1], hi[1], vv))[..., 0]
    c_[y0:y0 + h, x0:x0 + w] = np.concatenate([np.broadcast_to(np.array([.035, .026, .022]), (h, w, 3)), np.clip(a_ * 1.35, 0, 1)[..., None]], -1)
    s_[y0:y0 + h, x0:x0 + w] = (.5, 1, .5)
    return c_.astype(np.float32), s_.astype(np.float32)


SKIN = PACKS + '/textures/skin_'


def paint_skin(size, ao=None):
    """Head, hand, mouth and eyes in one atlas: photographs of three ages mixed, own pores, lines, stubble, warmth and dirt."""
    from PIL import ImageDraw
    A, M, Zn = np.zeros((size, size, 8), np.float32), np.zeros((size, size), bool), np.zeros((size, size), np.int8)
    for k, (name, uv_, tr_, at_) in enumerate(skin_src):
        a_, m = rasterize(uv_, tr_, size, at_)
        A[m], M[m], Zn[m] = a_[m], True, k + 1
    p, n, mu, mv = A[..., :3], A[..., 3:6], A[..., 6], A[..., 7]
    get = lambda f: sample(load_img(SKIN + f), mu, mv)
    mid, old, yng = get('middleage_caucasian_male_bare.jpg'), get('old_caucasian_male_bare.jpg'), get('young_caucasian_male2_bare.jpg')
    hand = Zn == 3
    head = Zn == 1
    fsize = size / 2048
    col = mid * .62 + old * .38
    tone = (mid * .62 + old * .38)[M].mean(0)
    # deep lines of the old skin, taken from its fine contrast
    lo_ = push_pull(old, M)
    lum = luminance(lo_)
    lines = np.clip(blur(lum, 8 * fsize) - blur(lum, 2.0 * fsize), -.03, .10)
    lm = luminance(push_pull(mid, M))
    lines2 = np.clip(blur(lm, 7 * fsize) - blur(lm, 1.8 * fsize), -.03, .10)
    fy, fx, fz = p[..., 1] - EY, p[..., 0], p[..., 2] - HC[2]
    yx = np.argwhere(head & (np.abs(fy) < .01) & (fz > .05))
    XS = 1 if np.corrcoef(yx[:, 1], fx[yx[:, 0], yx[:, 1]])[0, 1] > 0 else -1
    g = lambda cx_, cy_, cz_, r: np.exp(-(((fx - cx_) ** 2 + (fy - cy_) ** 2 + (fz - cz_) ** 2) / r ** 2))
    nose_z = p[head][:, 2].max() - HC[2]
    # overall grade: weathered, a little tanned, less pink than the photograph
    col = col / tone * np.array([.640, .492, .412])
    q = p.reshape(-1, 3)
    n1 = fbm(q * 28, 4, 3).reshape(size, size)
    n2 = fbm(q * 95, 3, 7).reshape(size, size)
    n3 = fbm(q * 420, 2, 9).reshape(size, size)
    col *= (1 + (n1 - .5) * .20)[..., None]
    col *= 1 + (n2 - .5)[..., None] * np.array([.07, .11, .12])
    col *= 1 + (n3 - .5)[..., None] * .04
    # blood: nose, cheeks, ears, knuckles
    ears = smoothstep(.068, .082, np.abs(fx)) * np.exp(-(fy / .05) ** 2) * head
    warm = np.clip(.48 * g(0, -.045, nose_z, .024) + .38 * (g(.048, -.045, .062, .030) + g(-.048, -.045, .062, .030)) + .34 * ears + .15 * g(0, -.10, .08, .025), 0, 1) * head
    col = lerp(col, col * np.array([1.06, .86, .82]), warm[..., None])
    # tired eyes: bluish brown hollows
    ex = abs(EYES['L'][0][0])
    tired = np.clip(np.exp(-(((np.abs(fx) - ex + .006) / .017) ** 2 + ((fy + .016) / .0085) ** 2)) + .6 * np.exp(-(((np.abs(fx) - ex + .014) / .008) ** 2 + ((fy + .004) / .012) ** 2)), 0, 1) * head * (fz > .05)
    col = lerp(col, col * np.array([.76, .66, .72]), (tired * .75)[..., None])
    # lips: dry, little red
    lips = head * smoothstep(.02, .07, (mid[..., 0] - mid[..., 1]) - .235) * np.exp(-((fx / .032) ** 4 + ((fy + .073) / .017) ** 4))
    col = lerp(col, np.array([.50, .315, .270]) * (.9 + .35 * (n2[..., None] - .5)), (lips * .55)[..., None])
    # stubble: thousands of short hairs, thicker on chin, lip and jaw
    ax = np.abs(fx)
    beard = np.clip(1 - smoothstep(-.066, -.036, fy - .20 * np.maximum(ax - .030, 0) - .35 * smoothstep(.045, .075, ax) * .06), 0, 1)
    beard *= 1 - .92 * np.exp(-((fx / .026) ** 4 + ((fy + .073) / .0088) ** 4))            # lips
    beard *= 1 - .55 * np.exp(-(((ax - .036) / .012) ** 2 + ((fy + .058) / .014) ** 2))    # thinner beside the mouth
    beard *= 1 - .62 * smoothstep(.036, .066, ax + (n1 - .5) * .020) * smoothstep(-.105, -.050, fy)      # thins out over the cheek towards the ear: an even patch looked like soot
    beard *= smoothstep(EY - .175, EY - .125, p[..., 1]) * (1 - smoothstep(.0, .02, -fz - .005)) * head
    beard *= .62 + .38 * np.clip(g(0, -.105, .085, .045) + g(0, -.052, .10, .022), 0, 1) + (n1 - .5) * .5
    beard = np.clip(beard, 0, 1)
    rr = np.random.default_rng(3)
    im = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(im)
    ys, xs = np.nonzero(beard > .05)
    pick = rr.choice(len(ys), int(150000 * fsize ** 2) if len(ys) else 0)
    for i in pick:
        y_, x_ = ys[i], xs[i]
        if rr.random() > beard[y_, x_] ** 1.2:
            continue
        L_, a_ = rr.uniform(3, 7.5) * fsize, math.pi / 2 + rr.normal(0, .45) + (x_ / size - .5) * 1.2
        d.line([x_, y_, x_ + math.cos(a_) * L_, y_ + math.sin(a_) * L_], fill=int(rr.uniform(60, 210)), width=1)
    hairs = np.asarray(im, np.float32) / 255
    col = lerp(col, col * np.array([.80, .82, .87]), (beard * .40)[..., None])
    grey = .35 * g(0, -.108, .09, .02) * (n2 > .5)
    col = lerp(col, lerp(np.array([.115, .085, .068]), np.array([.55, .52, .48]), grey[..., None]), (hairs * .72)[..., None])
    # shaved shadow at the hairline and under the hair
    hh2 = np.where(head, hair_height(p), -1)
    earm = (np.abs(fx) > .060) * (1 - smoothstep(.8, 1.1, np.hypot((p[..., 1] - EAR[1] + .003) / .038, (p[..., 2] - EAR[2] - .004) / .024)))
    sc_ = (1 - earm) * np.clip(smoothstep(-.005, .026, hh2 + (n2 - .5) * .022), 0, 1)
    st_, cover_ = comb_paint(p, smoothstep(.12, .75, sc_) * M, fsize)
    whl = np.exp(-((fx - .031) / .007) ** 4) * smoothstep(.03, .05, fz) * (fy > .04)
    strand = lerp(np.array([.045, .033, .027]), np.array([.19, .138, .105]), st_[..., None])
    strand = lerp(strand, np.array([.44, .42, .385]) * (.3 + .9 * st_[..., None]), (whl * .20 * smoothstep(.3, .6, st_))[..., None])
    root_ = np.maximum(cover_, smoothstep(.55, 1.0, sc_))                  # at the edge single hairs, further in the shadow of all of them
    deep_ = smoothstep(.75, 1.0, sc_)                                     # under the hair: dark and dull, else it shines grey between the locks
    col = lerp(col, strand * (1 - .5 * deep_)[..., None], (root_ * .93)[..., None])
    # brows: painted hairs under the cards
    im = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(im)
    for part_, sgn in ((1, 1), (-1, 1)):
        b_v = brow_m.v[np.sign(brow_m.v[:, 0]) == part_]
        lo_x, hi_x = np.abs(b_v[:, 0]).min(), np.abs(b_v[:, 0]).max()
        xs_ = np.linspace(lo_x, hi_x, 9)
        mid_y = np.array([np.mean(b_v[np.argsort(np.abs(np.abs(b_v[:, 0]) - x_))[:6], 1]) for x_ in xs_])
        near = head & (np.sign(fx) == part_) & (np.abs(fx) > lo_x) & (np.abs(fx) < hi_x) & (fz > .03)
        tt = np.interp(np.abs(fx), xs_, np.linspace(0, 1, 9))
        off_ = (p[..., 1] - np.interp(np.abs(fx), xs_, mid_y)) / np.interp(tt, [0, .3, .7, 1], [.0032, .0036, .0027, .0011])
        dens = np.where(near, np.exp(-(off_ ** 2) * 1.1), 0) * np.interp(tt, [0, .12, .8, 1], [.35, 1, .9, .3])
        ys, xs = np.nonzero(dens > .1)
        for i in rr.choice(len(ys), int(3300 * fsize ** 2)):
            if rr.random() > dens[ys[i], xs[i]]:
                continue
            u_, o_v = tt[ys[i], xs[i]], off_[ys[i], xs[i]]
            a_ = lerp(-1.25, -.15, min(u_ * 1.6, 1)) + (.35 * o_v) + rr.normal(0, .16)              # upwards at the root, outwards along the arch
            L_ = rr.uniform(9, 19) * fsize
            # the head texture shows the face upright: +x in space = +x in the picture for the left side
            d.line([xs[i], ys[i], xs[i] + part_ * XS * math.cos(a_) * L_, ys[i] + math.sin(a_) * L_], fill=int(rr.uniform(90, 230)), width=1)
    browp = blur(np.asarray(im, np.float32) / 255, .45)
    col = lerp(col, np.array([.075, .056, .045]), np.clip(browp * .95, 0, .66)[..., None])
    # lines, pores
    col *= (1 - np.clip(lines * 1.9 + lines2 * .5, -.08, .35) * np.where(sc_ > .5, 0, 1))[..., None]
    pores = np.random.default_rng(8).random((size, size)).astype(np.float32)
    pores = np.clip(blur((pores > .972).astype(np.float32), 1.05 * fsize) * 9, 0, 1)
    cheek = np.clip(g(.035, -.035, .075, .035) + g(-.035, -.035, .075, .035) + 1.2 * g(0, -.04, nose_z, .03) + .5 * g(0, .04, .085, .05), .25, 1)
    col *= (1 - pores * .10 * cheek)[..., None]
    # an old burn at the left jaw and a thin scar through the right cheekbone
    d_ = np.hypot((fx - .052) / .020, (fy + .072) / .030)
    burn = head * (1 - smoothstep(.55, 1.15, d_ + (n2 - .5) * .9)) * smoothstep(-.02, .025, fz) * (1 - smoothstep(.065, .085, fz))
    col = lerp(col, np.array([.66, .475, .405]) * (1 + (n2[..., None] - .5) * .35), (burn * .42)[..., None])
    sx = (fx + .050) * .55 + (fy + .030) * .84
    sy = -(fx + .050) * .84 + (fy + .030) * .55 + .004 * np.sin(sx * 90)
    scar = head * (fz > .02) * np.exp(-(sy / .0011) ** 2) * (1 - smoothstep(.014, .021, np.abs(sx)))
    col = lerp(col, np.array([.74, .53, .46]), (scar * .55)[..., None])
    # soot and road dust
    dirt = smoothstep(.55, .78, fbm(q * 17 + 5, 4, 21).reshape(size, size)) * (.5 + .5 * (n[..., 1] < .3))
    dirt = np.where(hand, dirt * 1.3 + .18, dirt * .62 * (1 - lips))
    col = lerp(col, col * np.array([.62, .57, .52]), np.clip(dirt * .55, 0, 1)[..., None])
    # height for the normal map (metres)
    h = -np.clip(lines, 0, .08) * .0032 - np.clip(lines2, 0, .08) * .0013 - pores * .00008 * cheek + (n3 - .5) * .00003 + (n2 - .5) * .00003
    h += hairs * .00011 + scar * .00035 + burn * (n2 - .5) * .0009
    h = np.where(head | hand, h, 0)
    dpx = np.linalg.norm(np.roll(p, -1, 1) - np.roll(p, 1, 1), axis=-1) / 2
    dpy = np.linalg.norm(np.roll(p, -1, 0) - np.roll(p, 1, 0), axis=-1) / 2
    ok = M & np.roll(M, 1, 0) & np.roll(M, -1, 0) & np.roll(M, 1, 1) & np.roll(M, -1, 1)
    dpx, dpy = np.where(ok, dpx, 1e-3), np.where(ok, dpy, 1e-3)
    tx = np.clip(blur(push_pull(np.sqrt(dpx * dpy)[..., None], ok)[..., 0], 4), 5e-5, 1e-2)
    nor = height_to_normal(push_pull(h[..., None], M)[..., 0], tx, 1.0)
    # roughness: oily forehead, nose and lids; dry cheeks, matt stubble
    tz = np.clip(.8 * g(0, -.04, nose_z, .026) + .75 * g(0, .045, .088, .045) + .4 * g(0, -.105, .09, .02) + .5 * tired, 0, 1)
    rough = .56 - .15 * tz * head + (n2 - .5) * .12 + pores * .10 + dirt * .10 + beard * .06 - lips * .10 + sc_ * .15 + hand * .02
    occ = np.ones((size, size), np.float32) if ao is None else ao
    occ = np.maximum(occ, .80 * smoothstep(-.030, -.004, hh2) * (1 - earm)).astype(np.float32)          # no red glow of folds along the hairline
    occ, rough = occ * (1 - .55 * deep_).astype(np.float32), lerp(rough, .95, deep_)
    # eyes
    es = int(round(SKIN_EYE['L'][2] * size))
    for k, s in enumerate('LR'):
        ec, er = paint_eye(es, ((.60, .52, .34), (.31, .345, .33)), iris_r=.47, seed=3 + k, tired=.65)
        x_, y_ = int(round(SKIN_EYE[s][0] * size)), int(round(SKIN_EYE[s][1] * size))
        col[y_:y_ + es, x_:x_ + es], rough[y_:y_ + es, x_:x_ + es] = ec, er
        nor[y_:y_ + es, x_:x_ + es] = (.5, .5, 1)
        M[y_:y_ + es, x_:x_ + es] = True
        occ = occ.copy()
        occ[y_:y_ + es, x_:x_ + es] = np.maximum(occ[y_:y_ + es, x_:x_ + es], .75)
    for sl_, c_ in paint_mouth(size, SKIN_TEETH, SKIN_TONGUE):
        col[sl_], rough[sl_], nor[sl_], M[sl_], occ[sl_] = c_, np.where(c_.max(-1) < .21, .95, .38), (.5, .5, 1), True, .50
    mo = Zn == 2
    rough[mo], occ = .55, occ.copy()
    occ[mo] = .35
    col[mo] = (get('middleage_caucasian_male_bare.jpg') * np.array([.22, .105, .095]))[mo]
    col = push_pull(np.clip(col, 0, 1), M)
    orm = push_pull(np.stack([occ, np.clip(rough, .04, .95), np.zeros_like(occ)], -1), M)
    return col, nor, orm



# ==== coat atlas =================================================================================================================================
def drop_faces(f, v, test):
    c = v[f].mean(1)
    return f[~test(c)]


def cloth_parts():
    out, tr_f_all = [], globals()['tr_f']
    tr_f = tr_f_all
    # upper coat: tailored pieces (front left/right, back, two-piece sleeves)
    c = up_v[up_f].mean(1)
    n = norm(np.cross(up_v[up_f[:, 1]] - up_v[up_f[:, 0]], up_v[up_f[:, 2]] - up_v[up_f[:, 0]]))
    lab = np.where(n[:, 2] > -.05, np.where(c[:, 0] > 0, 0, 1), 2)
    hidden = c[:, 1] < Y_BELT - .022
    for s, sg, k in (('L', 1, 3), ('R', -1, 5)):
        t, ax = arm_param(c, s)
        m = (t > .17) & (np.sign(c[:, 0]) == sg)
        hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
        lab = np.where(m, np.where((c - ax) @ hinge > 0, k, k + 1), lab)
        hidden |= m & (t > (1.60 if s == 'L' else 1.75))
    f, lab = up_f[~hidden], lab[~hidden]
    dl, dr = J['handL'] - J['upperArmL'], J['handR'] - J['upperArmR']
    fuv, uv, piece = unwrap_pieces(up_v, f, lab, {0: (0, -1, 0), 1: (0, -1, 0), 2: (0, -1, 0), 3: dl, 4: dl, 5: dr, 6: dr})
    p = Part.from_faces('upper', 'cloth_coat', up_v, f, fuv, uv, up_w)
    # piece per split vertex: through the triangles (same order as tri_faces)
    tp = np.concatenate([piece, piece])
    p.piece = np.zeros(len(p.pos), int)
    p.piece[p.tris.ravel()] = np.repeat(tp, 3)
    p.kind = 'wool'
    out.append(p)
    # skirt: outer cloth, lining, edges
    NC, NR, vent = SKN
    ang, tt, right = sk_meta[:, 1], sk_meta[:, 2], sk_meta[:, 0] == 1
    w = skirt_weights(sk_v, ang, right)
    nn = vertex_normals(sk_v, sk_f)
    if (nn * (sk_v * [1, 0, 1])).sum() < 0:
        nn = -nn
    inner = sk_v - nn * (.0045 * smoothstep(0, .12, tt))[:, None]
    for h, sg in ((0, 1), (1, -1)):
        I = np.array([[sk_idx[h, r, c_] for c_ in range(NC)] for r in range(NR)])
        G = sk_v[I]
        fg = grid_faces(NC, NR)
        fl = np.dot(np.cross(G[1, 0] - G[0, 0], G[0, 1] - G[0, 0]), nn[I[0, 0]]) < 0
        for nm, V_, N_, kd in (('skirt', sk_v, nn, 'wool_skirt'), ('lining', inner, -nn, 'lining')):
            st_ = 2 if nm == 'lining' else 1                  # the lining needs half the rows and columns
            uvg = grid_uv(G[::st_, ::st_])
            fu = grid_faces(uvg.shape[1], uvg.shape[0])
            ff = I[::st_, ::st_].ravel()[fu]
            flip = fl != (nm == 'lining')
            if flip:
                ff, fu = ff[:, ::-1], fu[:, ::-1]
            q = Part.from_faces(nm + 'LR'[h], 'cloth_coat', V_, ff, fu, uvg.reshape(-1, 2), w, normals=N_)
            q.kind = kd
            q.param = np.c_[ang[q.src] / math.pi, tt[q.src]]
            e_front = np.linalg.norm(q.pos - sk_v[I[:, 0]][np.clip(np.round(tt[q.src] * (NR - 1)).astype(int), 0, NR - 1)], axis=1)
            q.edge = np.minimum(e_front, (1 - tt[q.src]) * (Y_BELT - Y_HEM))
            out.append(q)
        # edge strip: front edge down, hem round, vent up
        loop = [I[r, 0] for r in range(2, NR)] + [I[NR - 1, c_] for c_ in range(1, NC)] + [I[r, NC - 1] for r in range(NR - 2, vent - 1, -1)]
        lo_ = np.array(loop)
        ps = np.concatenate([sk_v[lo_], inner[lo_]])
        m = len(lo_)
        ff = np.array([[i, i + 1, m + i + 1, m + i] for i in range(m - 1)])
        e_n = np.cross(sk_v[lo_[5]] - sk_v[lo_[4]], inner[lo_[4]] - sk_v[lo_[4]])
        outw = sk_v[lo_[4]] - sk_v[I[6, 3]]
        if np.dot(e_n, outw) < 0:
            ff = ff[:, ::-1]
        U = np.concatenate([np.c_[np.arange(m) * .012, np.zeros(m)], np.c_[np.arange(m) * .012, np.full(m, .006)]])
        q = Part.from_faces('rim' + 'LR'[h], 'cloth_coat', ps, ff, ff, U, w[np.r_[lo_, lo_]])
        q.kind = 'rim'
        q.param = np.c_[ang[np.r_[lo_, lo_][q.src]] / math.pi, tt[np.r_[lo_, lo_][q.src]]]
        q.edge = np.zeros(len(q.pos))
        out.append(q)
    c = tr_v[tr_f].mean(1)
    # nobody sees the seat and the outer hips under the coat; in a deep lunge they would poke through it
    turn, up_ = np.arctan2(np.abs(c[:, 0]), c[:, 2]), c[:, 1] - J['thighL'][1]
    seat = (up_ > -.05) & (turn > np.radians(lerp(34, 14, smoothstep(0, .1, up_))))
    outer = (up_ > -.17) & (np.abs(c[:, 0]) > .10) & (turn > np.radians(36))
    tr_f = tr_f_all[~(seat | outer)]
    c = tr_v[tr_f].mean(1)
    lab = np.where(c[:, 0] > 0, 0, 2) + (vertex_normals(tr_v, tr_f)[tr_f].mean(1)[:, 2] < 0)
    fuv, uv, piece = unwrap_pieces(tr_v, tr_f, lab, {k: (0, -1, 0) for k in range(4)})
    p = Part.from_faces('trousers', 'cloth_coat', tr_v, tr_f, fuv, uv, tr_w)
    p.piece = np.zeros(len(p.pos), int)
    p.piece[p.tris.ravel()] = np.repeat(np.concatenate([piece, piece]), 3)
    p = decimate_part(p, .47)
    p.kind = 'trousers'
    out.append(p)
    return out + [p for p in parts.values() if p.material == 'cloth_coat']


def layout(plist, density, margin=.003, rotate=()):
    real = [p for p in plist if not getattr(p, 'twin', None)]
    s = pack_parts(real, margin, density, rotate)
    by = {p.name: p for p in real}
    for p in plist:
        if getattr(p, 'twin', None):
            p.uv, p.texels, p.metric = by[p.twin].uv.copy(), by[p.twin].texels, by[p.twin].metric
    return s


def attr_maps(plist, size):
    """Per-texel attributes of every part: pos, normal, param, edge, metric uv, metres per texel, kind id."""
    A, M, K = np.zeros((size, size, 16), np.float32), np.zeros((size, size), bool), np.full((size, size), -1, np.int16)
    kinds_ = sorted({p.kind for p in plist})
    for k in kinds_:
        ps = [p for p in plist if p.kind == k and not getattr(p, 'twin', None)]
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


def stitch(L, dist, along, depth=.0006, pitch=.0055):
    """A row of stitches: thread dashes in a shallow groove."""
    on = (np.mod(along / pitch, 1) < .62)
    g = groove(dist, .0011)
    L.h += -depth * g + depth * 1.5 * g * on * groove(dist, .0006)
    L.col *= (1 - .22 * g * ~on)[:, None]
    L.col = lerp(L.col, L.col * 1.35 + .02, (g * on * .6)[:, None])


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
SLATE, PALE, LINING, TROUSER, WINE = (.218, .232, .246), (.400, .352, .280), (.260, .220, .170), (.205, .180, .145), (.230, .075, .062)


def burnt(L, amount=1.0):
    """The hem is charred: ragged edge with holes, black, then brown, then soot. Returns the charring 0..1."""
    dist = L.p[:, 1] - Y_HEM + .018
    n_ = fbm(L.p * [34, 12, 34], 4, 31)
    m_ = fbm(L.p * [130, 90, 130], 3, 33)
    reach = .020 + .085 * smoothstep(.40, .78, n_)
    d_ = dist - reach
    char = 1 - smoothstep(-.012, .030, d_ + (m_ - .5) * .02)
    brown = 1 - smoothstep(.0, .11, d_ + (n_ - .5) * .05)
    L.tint((.40, .31, .25), brown * .85 * amount)
    L.cover((.022, .019, .018), char * .94 * amount)
    L.rough = lerp(L.rough, .95, char)
    L.h += -(m_ - .5) * .0016 * char
    ragged = .003 + .040 * smoothstep(.42, .80, fbm(L.p * [46, 9, 46], 3, 35)) + (m_ - .5) * .014
    L.alpha = np.where(dist < ragged, 0, 1).astype(np.float32)
    hole = (m_ + (n_ - .5) * .5 > .735) & (d_ < .025)
    L.alpha[hole] = 0
    return char


def paint_cloth(k, L):
    n1, n2 = L.noise(9, 4, 1), L.noise(48, 3, 2)
    y = L.p[:, 1]
    dust = (1 - smoothstep(Y_HEM, Y_HEM + .42, y)) * (.45 + .9 * (n1 - .3))
    if k in ('wool', 'wool_skirt', 'rim', 'collar'):
        L.fabric(WOOL, SLATE, .5)
        L.det = lerp(np.array([.5, .5, 1], np.float32), L.det, .5)                                           # the rows of the weave would stripe the back from afar
        L.rough = np.clip(.86 + (n2 - .5) * .1, 0, 1)
        L.col *= (1 + (n1 - .5) * .34 + (n2 - .5) * .16)[:, None]
        L.col *= 1 + (L.noise(5, 3, 12) - .5)[:, None] * np.array([.10, .0, -.12])
        L.cover((.31, .335, .355), .20 * smoothstep(.45, .95, L.n[:, 1]) + .10 * smoothstep(.55, .8, n1))       # sun-bleached shoulders
        L.tint((.62, .60, .58), .55 * smoothstep(.55, .75, L.noise(15, 4, 8)) * .6)                            # stains
        L.tint((.45, .45, .47), (1 - np.clip(L.ao, 0, 1)) * .55)
        L.h += (n2 - .5) * .0005
    if k == 'wool':
        sg_ = {'L': 1, 'R': -1}
        x, z = L.p[:, 0], L.p[:, 2]
        front_, trunk_ = L.n[:, 2] > 0, np.abs(x) < .16
        cb = np.where(~front_ & trunk_, np.abs(x), 1)                                                         # centre back seam
        L.h -= .0014 * groove(cb, .0016)
        stitch(L, np.abs(cb - .0045), y)
        for s in 'LR':
            t, ax = arm_param(L.p.astype(float), s)
            m = np.sign(x) == (1 if s == 'L' else -1)
            pl = (L.p - J['upperArm' + s]) @ norm(norm(J['foreArm' + s] - J['upperArm' + s]) * .45 + V(sg_[s] * .75, .10, 0)) - .004
            d_ = np.where(m & (np.abs(x) > .10), np.abs(pl), 1)                                                # armhole
            L.h += np.where(m, -.0018 * groove(d_, .0020) + .0011 * groove(np.where(m & (np.abs(x) > .10), pl - .008, 1), .0045), 0)
            hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
            sm = np.where(m & (t > .17), np.abs((L.p - ax) @ hinge), 1)                                        # sleeve seams
            L.h -= .0011 * groove(sm, .0016)
        clos = np.where(front_ & (np.abs(x) < .05) & (y < Y_NECK - .02), np.abs(x - .002), 1)                   # hooked front closure
        L.h -= .0016 * groove(clos, .0014)
        stitch(L, np.abs(np.where(front_ & (y < Y_NECK - .02), np.abs(x), 1) - .0105), y)
    if k in ('wool_skirt', 'rim'):
        L.cover((.235, .195, .150), np.clip(dust * .95, 0, .75))                                               # dried mud from the road
        fe = L.edge
        L.h += .0006 * (1 - smoothstep(.020, .024, fe))
        stitch(L, np.abs(fe - .0215), y + L.p[:, 0])
        ab = L.prm[:, 0]
        for a_ in (.30, .70):                                                                                 # side seams
            L.h -= .0011 * groove((ab - a_) * .9, .0022)
        L.char = burnt(L)
    if k == 'collar':
        v = L.prm[:, 1]
        inner_ = v < .30
        L.cover(np.array(PALE) * .9, np.where(inner_, .85, 0))
        L.cover(np.array(PALE), (1 - smoothstep(.0035, .005, L.edge)) * .85)
        stitch(L, np.abs(L.edge - .0085), L.mu)
    if k in ('facing', 'cuff'):
        L.fabric(LINEN, PALE, 1.0)
        L.rough = .84 + (n2 - .5) * .12
        L.col *= (1 + (n1 - .5) * .30 + (n2 - .5) * .14)[:, None]
        L.tint((.62, .54, .44), smoothstep(.40, .80, L.noise(20, 4, 5)) * .45)
        L.tint((.55, .47, .39), (1 - smoothstep(.0, .016, L.edge)) * .55)                                      # grubby edges
        L.tint((.5, .46, .42), (1 - np.clip(L.ao, 0, 1)) * .6)
        stitch(L, np.abs(L.edge - .0095), L.mu + L.mv)
        L.h += (n2 - .5) * .0007 + (L.noise(16, 3, 6) - .5) * .0030
    if k == 'shirt':
        L.fabric(LINEN, (.60, .56, .49), 1.0)
        L.col *= (1 + (n1 - .5) * .3)[:, None]
        L.tint((.5, .43, .36), smoothstep(.45, .7, L.noise(40, 3, 5)) * .7)
        stitch(L, np.abs(L.edge - .012), L.mu)
    if k == 'neckcloth':
        turn_ = 2 * np.sin(np.arctan2(L.p[:, 0], L.p[:, 2] - C0[2]) + .6)                                       # closes round the neck
        L.fabric(LINEN, WINE, .9)
        L.col *= (.72 + .75 * (n1 - .2))[:, None]
        L.tint((.45, .42, .42), (1 - np.clip(L.ao, 0, 1)) * .8)
        L.h += .0030 * np.sin(L.mv * 330 + 5 * n1 + turn_) + (n2 - .5) * .001
        L.col *= (1 + .16 * np.sin(L.mv * 330 + 5 * n1 + turn_))[:, None]
    if k == 'lining':
        L.fabric(LINEN, LINING, 1.0)
        L.col *= (.75 + .7 * (n1 - .25))[:, None]
        L.tint((.55, .47, .38), dust)
        burnt(L)
    if k == 'trousers':
        L.fabric(CORD, TROUSER, .8)
        L.col *= (1 + (n1 - .5) * .4 + (n2 - .5) * .15)[:, None]
        L.tint((.5, .48, .46), (1 - np.clip(L.ao, 0, 1)) * .6)
        L.cover((.37, .335, .275), .5 * np.exp(-((y - KNEE - .03) / .06) ** 2) * (L.n[:, 2] > .3) * n1 * 1.6)


SCR = scratches(1024, 1500)
SCRF = lambda L, t: sample(SCR, L.mu / t, L.mv / t)[:, 0]


def paint_gear(k, L):
    n1, n2, n3 = L.noise(14, 4, 1), L.noise(75, 3, 2), L.noise(300, 2, 3)
    wear = 1 - smoothstep(.0008, .0042, L.edge + (n2 - .5) * .004)
    occ = 1 - np.clip(L.ao, 0, 1)
    if k in ('boot', 'belt', 'strap', 'pouch', 'flap', 'bootcuff', 'glove', 'sole', 'grip'):
        tone = {'boot': (.098, .068, .050), 'belt': (.205, .118, .070), 'strap': (.190, .112, .068), 'pouch': (.175, .100, .058), 'flap': (.200, .115, .066), 'bootcuff': (.170, .105, .068),
                'glove': (.075, .058, .047), 'sole': (.055, .042, .036), 'grip': (.085, .055, .040)}[k]
        L.fabric(LEATHER, tone, 1.25)
        sc = luminance(SCUFF.at(L.mu, L.mv)[0])
        sc = np.clip((sc / sc.mean() - 1) * 1.6, -.6, 1.2)
        L.rough = np.clip(.52 + (n2 - .5) * .25 + .12 * n1 - .1 * sc, .28, .9)
        L.col *= (1 + (n1 - .5) * .5 + sc * .35)[:, None]
        L.cover(np.array(tone) * 2.3 + .03, (wear * .75 + .35 * smoothstep(.62, .8, n2) * smoothstep(.45, .7, n1)) * (k != 'glove'))
        L.cover(np.array(tone) * 1.9, SCRF(L, .30) * .35)
        L.tint((.45, .42, .40), occ * .8)
        L.h += (n2 - .5) * .0006 - SCRF(L, .30) * .00015
    if k == 'boot':
        y = L.p[:, 1]
        mud = (1 - smoothstep(SOLE + .01, .17, y + (n1 - .5) * .13)) * (.55 + .7 * (n2 - .2))
        L.cover((.215, .165, .118), mud * .85)
        L.rough = lerp(L.rough, .93, mud)
        L.h += mud * n2 * .0008
        z = L.p[:, 2]
        fwd = np.where((L.n[:, 2] > .2), np.abs(L.p[:, 0] - leg_c(.3)[0]), 1)
        seam = np.where(L.n[:, 0] > .2, np.abs(z - .008 - .05 * (.12 - y).clip(0)), 1)
        L.h -= .0012 * groove(seam, .0016)
        stitch(L, np.abs(seam - .005), y)
        cap_ = np.abs(z - (bo_v[:, 2].max() - .062)) + (y > .10)
        L.h += -.0009 * groove(cap_, .0014)
        stitch(L, np.abs(cap_ - .004), L.p[:, 0])
    if k == 'sole':
        L.rough = np.clip(L.rough + .25, 0, 1)
        L.cover((.20, .155, .11), .6 * n1)
    if k in ('belt', 'strap', 'flap', 'bootcuff', 'pouch'):
        stitch(L, np.abs(L.edge - .0052), L.mu + (L.mv if k in ('flap',) else 0), .0005, .0065)
    if k == 'glove':
        L.h += (n1 - .5) * .002
    if k == 'grip':
        sp = L.mv / .0125 + L.prm[:, 0]
        fr_ = np.mod(sp, 1)
        L.h += .0016 * (np.minimum(fr_, .25) / .25) - .0012 * groove(np.minimum(fr_, 1 - fr_), .06)
        L.tint((.45, .4, .38), groove(np.minimum(fr_, 1 - fr_), .10))
        L.rough = .55 + (n2 - .5) * .2
    if k in ('steel', 'pauldron', 'blade', 'brass', 'brass_dark', 'button'):
        L.metal[:] = 1
        brassy = k in ('brass', 'brass_dark', 'button')
        base_ = np.array((.47, .365, .205) if brassy else (.40, .405, .415))
        L.col = np.tile(base_, (len(L.h), 1)).astype(np.float32)
        s1, s2 = SCRF(L, .22), SCRF(L, .55)
        dark_ = np.clip(smoothstep(.40, .72, n1) * .55 + occ * 1.2 + (n2 - .5) * .5, 0, 1)
        L.cover(base_ * (.30 if brassy else .33) * np.array([1.05, 1, .92]), dark_ * .85)                      # patina
        L.cover(np.clip(base_ * 1.65, 0, .92), np.clip(wear * .85 + s1 * .40 + s2 * .3, 0, 1))
        L.rough = np.clip(.42 + dark_ * .30 + (n2 - .5) * .18 - wear * .14 - s1 * .06, .16, .9)
        dents = L.noise(38, 2, 9)
        L.h += (n1 - .5) * .0015 + (dents - .5) * .0016 - (s1 + s2) * .00012
        rust = smoothstep(.62, .82, L.noise(60, 4, 13)) * smoothstep(.4, .7, n1) * (not brassy)
        L.cover((.23, .125, .07), rust * .55)
        L.metal *= 1 - rust * .7
        L.rough = lerp(L.rough, .85, rust)
    if k in ('steel', 'pauldron'):
        rim = groove(L.edge - .0062, .0030)
        if k == 'pauldron':                                                                                  # brass border and rivets
            br_ = 1 - smoothstep(.0085, .0095, L.edge)
            L.cover((.44, .335, .185), br_ * (1 - dark_ * .5))
            L.h += .0009 * br_
            u_ = np.mod(L.mu / .052 + .5, 1) - .5
            rv = np.hypot(u_ * .052, L.edge - .0165)
            L.h += .0016 * np.sqrt(np.clip(1 - (rv / .0042) ** 2, 0, 1))
            L.cover((.58, .46, .27), (rv < .0044) * .9)
            L.tint((.35, .33, .30), groove(rv - .0052, .0012))
            L.h -= .0008 * groove(L.edge - .0092, .0010)
        else:
            L.h += .0008 * rim
    if k == 'blade':
        a_, ln = L.prm[:, 0], L.mv
        L.col = lerp(L.col, np.full(3, .56, np.float32), .55)
        L.rough = np.clip(.27 + (n1 - .5) * .18 + SCRF(L, .22) * .2 + dark_ * .12, .15, .7)
        e_ = np.abs(np.mod(a_ * 2, 1) - .0)
        ed = np.minimum(e_, 1 - e_)                                                                           # 0 at the cutting edges
        L.cover((.80, .80, .80), (1 - smoothstep(.02, .10, ed)) * .7)
        L.rough = np.where(ed < .06, .22, L.rough)
        ful = np.abs(ed - .5) * 2                                                                             # 0 in the fuller
        L.h += -.0009 * (1 - smoothstep(.22, .34, ful)) * (ln < .60)
        L.tint((.42, .36, .34), .6 * smoothstep(.5, .75, n1) * (1 - smoothstep(.1, .5, ln)))
        L.h *= .55


GLYPHS = [                                       # own rune strokes in a unit square (x right, y down)
    [[(.5, .06), (.5, .94)], [(.5, .22), (.82, .42), (.5, .60)], [(.5, .40), (.18, .60), (.5, .80)]],
    [[(.25, .08), (.25, .92)], [(.25, .30), (.75, .10)], [(.25, .55), (.75, .35), (.75, .92)]],
    [[(.5, .05), (.18, .5), (.5, .95), (.82, .5), (.5, .05)], [(.5, .30), (.5, .70)]],
    [[(.22, .08), (.78, .92)], [(.78, .08), (.22, .92)], [(.12, .5), (.40, .5)], [(.60, .5), (.88, .5)]]]


def paint_glow(size=512):
    """Emissive atlas: big sign for the back of the hand, a strip of runes for the vambrace, embers for the hem. Alpha = strength."""
    from PIL import ImageDraw
    im = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(im)
    S = size

    def glyph(g, x, y, w, h, t):
        for st_ in g:
            pts = [(x + a_ * w, y + b_ * h) for a_, b_ in st_]
            d.line(pts, fill=255, width=t, joint='curve')
            for q in pts:
                d.ellipse([q[0] - t / 2, q[1] - t / 2, q[0] + t / 2, q[1] + t / 2], fill=255)
    h2 = S // 2
    d.ellipse([S * .045, S * .045, S * .455, S * .455], outline=255, width=max(2, S // 110))
    d.ellipse([S * .075, S * .075, S * .425, S * .425], outline=130, width=max(1, S // 250))
    glyph(GLYPHS[2], S * .15, S * .12, S * .20, S * .26, max(3, S // 75))
    for i in range(4):
        glyph(GLYPHS[[0, 1, 3, 2][i]], S * (.53 + i * .118), S * .10, S * .085, S * .30, max(3, S // 95))
    d.line([S * .51, S * .055, S * .99, S * .055], fill=200, width=max(2, S // 180))
    d.line([S * .51, S * .445, S * .99, S * .445], fill=200, width=max(2, S // 180))
    core = np.asarray(im, np.float32) / 255
    worn = fbm(np.stack(np.meshgrid(np.arange(S) / 21.0, np.arange(S) / 21.0, [0]), -1).reshape(-1, 3), 3, 4).reshape(S, S)
    core *= smoothstep(.22, .42, worn)
    soft = np.clip(blur(core, S / 230) * .9 + blur(core, S / 60) * .75 + blur(core, S / 26) * .5, 0, 1)
    al = np.maximum(core, soft) * .72
    # hem: smouldering line and specks (lower half, tiles in x by mirroring)
    yy, xx = np.mgrid[0:h2, 0:S]
    q = np.stack([xx / S * 34, yy / h2 * 5, xx * 0], -1).reshape(-1, 3)
    a1, a2 = fbm(q, 4, 41).reshape(h2, S), fbm(q * [2.9, 2.6, 1], 3, 43).reshape(h2, S)
    line = np.exp(-((yy / h2 - .52 - (a1 - .5) * .75) / .035) ** 2) * smoothstep(.44, .62, a2)
    r = np.random.default_rng(9)
    pts = np.zeros((h2, S), np.float32)
    for _ in range(150):
        x_, y_ = int(r.uniform(3, S - 4)), int(np.clip(r.normal(.55, .17), .05, .93) * h2)
        pts[y_:y_ + 2, x_:x_ + 2] = r.uniform(.5, 1)
    hem = np.clip(line * 1.0 + blur(line, S / 90) * .5 + pts + blur(pts, S / 170) * 2.4, 0, 1)
    hem *= smoothstep(0, .12, yy / h2) * (1 - smoothstep(.86, 1, yy / h2))
    al[h2:] = hem * smoothstep(.50, .66, fbm(np.stack([xx / S * 7, yy * 0, xx * 0], -1).reshape(-1, 3), 2, 77).reshape(h2, S)) * .85
    heat = np.clip(np.maximum(core, np.r_[np.zeros((h2, S)), np.clip(line + pts, 0, 1)]), 0, 1)
    col = lerp(np.array([1.0, .17, .02]), np.array([1.0, .46, .12]), (heat ** 2)[..., None])
    return np.concatenate([col, al[..., None]], -1).astype(np.float32)


def glow_parts():
    out = []
    G = BACK_G + BACK_N * .0062
    f = grid_faces(7, 7)
    vv = np.repeat(np.linspace(0, 1, 7)[:, None], 7, 1)
    uu = np.repeat(np.linspace(0, 1, 7)[None], 7, 0)
    u_ = np.stack([.5 * uu, .5 * (.02 + .96 * vv)], -1)
    p = grid_part('g_hand', 'glow_embers', G, uv=u_, w=rig.one(49, 'handL'))
    if (p.nrm @ dors).mean() < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    out.append(p)
    # rune strip along the back of the vambrace
    rows_ = VAMB[[3, 4, 6, 7]]
    sel = [n - 2, n - 1, 0, 1, 2]
    G = rows_[:, sel].copy()
    c = (J['foreArmL'] + J['handL']) / 2
    axf = norm(J['handL'] - J['foreArmL'])
    rad = lambda q: norm((q - c) - np.einsum('...k,k->...', q - c, axf)[..., None] * axf)
    G = lerp(G[0], G[-1], np.linspace(0, 1, 9)[:, None, None])
    G = G + rad(G) * .0016
    a_, b_ = np.meshgrid(np.linspace(0, 1, 5), np.linspace(0, 1, 9))
    u_ = np.stack([.51 + .48 * b_, .5 * (.02 + .94 * a_)], -1)
    p = grid_part('g_arm', 'glow_embers', G, uv=u_, w=arm_weights(G, 'L'))
    if np.einsum('ij,ij->', p.nrm, rad(p.pos)) < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    out.append(p)
    # embers along the hem
    NC, NR, vent = SKN
    nn = vertex_normals(sk_v, sk_f)
    if (nn * (sk_v * [1, 0, 1])).sum() < 0:
        nn = -nn
    w = skirt_weights(sk_v, sk_meta[:, 1], sk_meta[:, 0] == 1)
    for h in (0, 1):
        I = np.array([[sk_idx[h, r, c_] for c_ in range(NC)] for r in (NR - 3, NR - 2, NR - 1)])
        G = sk_v[I] + nn[I] * .0022
        col_ = np.linspace(0, 1, NC)
        tri_ = np.abs(np.mod(col_ * 2.0 + .37 * h, 2) - 1)
        u_ = np.stack([np.repeat((.01 + .98 * tri_)[None], 3, 0), .5 + .5 * np.repeat(np.array([.02, .5, .98])[:, None], NC, 1)], -1)
        p = grid_part('g_hem' + 'LR'[h], 'glow_embers', G, uv=u_, w=w[I.ravel()])
        if np.einsum('ij,ij->', p.nrm, nn[I[1, 5]][None].repeat(len(p.nrm), 0)) < 0 and h == 0 or np.dot(p.nrm[len(p.nrm) // 2], nn[I[1, NC // 2]]) < 0:
            p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
        out.append(p)
    return out



def uv_metres(p):
    """Metres per unit of the UV layout, for the tiling detail of realMaterials.js."""
    a, b, c = (p.pos[p.tris[:, i]] for i in range(3))
    u, v, w = (p.uv[p.tris[:, i]] for i in range(3))
    s3, s2 = np.linalg.norm(np.cross(b - a, c - a), axis=1).sum(), np.abs((v - u)[:, 0] * (w - u)[:, 1] - (v - u)[:, 1] * (w - u)[:, 0]).sum()
    return round(float(math.sqrt(s3 / s2)), 4)


SKIN_EXTRA = {'metres': uv_metres(skin_parts[0]), 'eyes': [list(SKIN_EYE[s]) for s in 'LR'], 'eyeAt': [[round(float(q), 5) for q in (*EYES[s][0], EYES[s][1])] for s in 'LR'], **({} if ULTRA else {'ultra': 'pilot/assets/ultra/kael.glb'})}
HAIR_MAT = lambda c_, s_: dict(color=c_, normal=s_, roughness=.6, alphaMode='MASK', alphaCutoff=.40, doubleSided=True, quality=86, normalQuality=84, extras={'hair': 2, 'layers': HAIR_STEPS, 'brow': list(BROW), **({} if ULTRA else {'ultra': 'pilot/assets/ultra/kael.glb'})})

if ULTRA and 'face' not in sys.argv:             # only what gains by it: head, hand and hair. Same atlas and skeleton as the basic file, swapped in by realMaterials.js
    hc_, hn_ = paint_hair()
    out = next((x for x in sys.argv[1:] if x.endswith('.glb')), OUT)
    write_glb(out, rig, [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts)], {'skin': dict(roughness=.6), 'hair': HAIR_MAT(hc_, hn_)})
    sys.exit()

if 'face' in sys.argv:                           # quick look at the head alone
    sz = 2048
    print('decimated', [(p.name, len(p.tris)) for p in skin_parts + hair_parts])
    t0 = time.time()
    sk_ = cached('kael_face_skin', [open(__file__).read().split('def paint_skin')[1].split('# ==== coat atlas')[0], skin_src[0][1]], lambda: dict(zip('cno', paint_skin(sz))))
    c_, n_, o_ = sk_['c'], sk_['n'], sk_['o']
    log('skin', round(time.time() - t0, 1), 's')
    hc_, hn_ = paint_hair()
    os.makedirs(SCRATCH + '/kael', exist_ok=True)
    save_img(c_, SCRATCH + '/kael/tex_skin.jpg')
    save_img(hc_, SCRATCH + '/kael/tex_hair.png')
    MT = {'skin': dict(color=c_, normal=n_, orm=o_, metallic=0, extras=SKIN_EXTRA), 'hair': HAIR_MAT(hc_, hn_)}
    SKP, HP = Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts)
    write_glb(SCRATCH + '/kael/head.glb', rig, [SKP, HP], MT)
    if 'sheet' not in sys.argv:
        sys.exit()
    y = P['head'][1] - J['head'][1] + EY
    F = lambda c, l=(0, -.025, .03), f=20: ([c[0], y + c[1], c[2]], [l[0], y + l[1], l[2]], f)
    browser_shots(SCRATCH + '/kael/head.glb', [view_shot('f1', F((.0, 0, 1.05))), view_shot('f2', F((.6, .02, .85))), view_shot('f3', F((-.62, .02, .82))), view_shot('f4', F((1.05, .05, .05))),
                  view_shot('f5', F((-.5, .1, -.95))), view_shot('eye', F((.12, 0, .62), (.02, -.01, .06), 12)), view_shot('blink', F((.2, 0, 1.0)), morph={'blink': 1, 'smile': 1}),
                  view_shot('open', F((.2, 0, 1.0)), morph={'browUp': 1, 'mouthOpen': 1})], SCRATCH + '/kael/head.jpg', size=(640, 720), cols=4)
    sys.exit()


# ==== put it together ==============================================================================================================================
FAST = 'fast' in sys.argv
CS, GS, SS = (1024, 1024, 1024) if FAST else (2048, 2048, 2048)
lab = (vertex_normals(bo_v, bo_f)[bo_f].mean(1)[:, 0] > 0).astype(int)
fuv, uv, piece = unwrap_pieces(bo_v, bo_f, lab, {0: (0, -1, 0), 1: (0, -1, 0)})
bp = Part.from_faces('bootL', 'leather_metal', bo_v, bo_f, fuv, uv, bo_w)
bp.piece = np.zeros(len(bp.pos), int)
bp.piece[bp.tris.ravel()] = np.repeat(np.concatenate([piece, piece]), 3)
bp.kind = 'boot'
bp = decimate_part(bp, .46)
bp.kind = 'boot'
parts['bootL'] = bp
for n_ in ('bootL', 'bootcuffL', 'bootstrapL', 'bootbuckleL', 'instepL', 'soleL'):
    mirror(parts[n_], n_[:-1] + 'R')
gp = Part.from_faces('glove', 'leather_metal', gl_v, body.f[glove_f], B.fuv[glove_f], B.uv, w_body, normals=hv_all)
gp = decimate_part(gp, .25)
gp.uv = (gp.uv - gp.uv.min(0)) * 1.05            # MakeHuman hand layout, about 1 m per texture width there
gp.kind = 'glove'
parts['glove'] = gp
buttons = [parts.pop(k) for k in list(parts) if k.startswith('button')]
b0 = buttons[0]
for b_ in buttons:
    b_.uv = b0.uv.copy() if len(b_.uv) == len(b0.uv) else b_.uv
bj = Part.join('buttons', 'leather_metal', buttons)
bj.kind, bj.param, bj.edge = 'button', np.concatenate([b.param for b in buttons]), np.full(len(bj.pos), .02)
parts['buttons'] = bj

CP = cloth_parts()
layout(CP, {'upper': 1.0, 'liningL': .42, 'liningR': .42, 'trousers': .62, 'lapelL': 1.25, 'lapelR': 1.25, 'collar': 1.0, 'rimL': .5, 'rimR': .5})
GP = [p for p in parts.values() if p.material == 'leather_metal']
layout(GP, {'backplate': 1.8, 'vambrace': 1.25, 'blade': .9, 'belt': 1.0, 'glove': .8, 'bootL': 1.0, 'buttons': 2.0, 'soleL': .5, 'buckle': 1.5, 'guard': 1.4, 'cap': 1.2}, rotate=('blade',))
body_occ = (body.v, body.f[bf[(bc[:, 1] > Y_NECK - .05) | (np.abs(bc[:, 0]) > .45)]])
tris_of = lambda ps: Part.join('x', '', [p for p in ps])


def bake_cloth():
    low = [p for p in CP if p.kind in ('wool', 'wool_skirt', 'trousers')]
    hi = (np.concatenate([up_hi, sk_hi, tr_hi]), np.concatenate([up_hf, sk_hf + len(up_hi), tr_hf + len(up_hi) + len(sk_hi)]))
    nb = bake(low, hi, CS, ao=False, extrusion=.014, ray=.03)['normal']
    _, m = rasterize(tris_of(low).uv, tris_of(low).tris, CS, np.zeros((len(tris_of(low).pos), 1)), grow=.4)
    g_ = tris_of(GP)
    ao_ = bake([p for p in CP if p.kind not in ('lining', 'rim')], None, CS, normal=False, ao_samples=32, ao_dist=.16, occluders=[(g_.pos, g_.tris), body_occ])['ao']
    li = [p for p in CP if p.kind in ('lining', 'rim')]              # inside of the coat: a simple even shadow
    mk = rasterize(tris_of(li).uv, tris_of(li).tris, CS, np.zeros((len(tris_of(li).pos), 1)), grow=1.5)[1]
    ao_ = np.where(mk, .55, ao_)
    return {'n': nb, 'm': m, 'ao': ao_}


def bake_gear():
    low = [parts['bootL']]
    nb = bake(low, (bo_hi, bo_hf), GS, ao=False, extrusion=.010, ray=.02)['normal']
    _, m = rasterize(low[0].uv, low[0].tris, GS, np.zeros((len(low[0].pos), 1)), grow=.4)
    real = [p for p in GP if not getattr(p, 'twin', None)]
    c_ = tris_of([p for p in CP if p.kind not in ('wool_skirt', 'lining', 'rim')])      # the skirt would print its pleats onto the belt
    ao_ = bake(real, None, GS, normal=False, ao_samples=24, ao_dist=.10, occluders=[(c_.pos, c_.tris), body_occ])['ao']
    return {'n': nb, 'm': m, 'ao': ao_}


def bake_skin():
    c_, g_, h_ = tris_of(CP), tris_of(GP), tris_of([hair_cards_])
    return {'ao': bake(skin_parts, None, SS // 2, normal=False, ao_samples=48, ao_dist=.07, occluders=[(c_.pos, c_.tris), (g_.pos, g_.tris), (h_.pos, h_.tris)])['ao']}


jc, jg = tris_of(CP), tris_of(GP)
bk = cached(f'kael_bake_cloth{CS}', [jc.pos, jc.uv, jc.nrm, up_hi, sk_hi, jg.pos, 5], bake_cloth)
bg = cached(f'kael_bake_gear{GS}', [jg.pos, jg.uv, jg.nrm, bo_hi, jc.pos, 6], bake_gear)
sj = tris_of(skin_parts)
bs = cached(f'kael_bake_skin{SS}', [sj.pos, sj.uv, jc.pos, hair_cards_.pos, 4], bake_skin)


def fill_ao(a_, M, lo=.0, k=1.0):
    return lerp(1, np.clip(push_pull(blur(a_, .7)[..., None], M)[..., 0], lo, 1), k)


t0 = time.time()
A_, M_, K_, kn_ = attr_maps(CP, CS)
base_n = np.where((bk['m'] & M_)[..., None], bk['n'], np.array([.5, .5, 1], np.float32))
cc, cn_, co_, cal = compose(A_, M_, K_, kn_, paint_cloth, CS, base_n, fill_ao(bk['ao'], M_, .28), .9)
log('cloth textures', round(time.time() - t0, 1), 's')
A_, M_, K_, kn_ = attr_maps(GP, GS)
base_n = np.where((bg['m'] & M_)[..., None], bg['n'], np.array([.5, .5, 1], np.float32))
gc_, gn_, go_, _ = compose(A_, M_, K_, kn_, paint_gear, GS, base_n, fill_ao(bg['ao'], M_, .30), .6)
log('gear textures', round(time.time() - t0, 1), 's')
aos = np.asarray(Image.fromarray(np.clip(bs['ao'], 0, 1).astype(np.float32)).resize((SS, SS), Image.BICUBIC))
skmask = rasterize(sj.uv, sj.tris, SS, np.zeros((len(sj.pos), 1)), grow=.3)[1]
sk_tex = cached(f'kael_skin{SS}', [open(__file__).read().split('def paint_skin')[1].split('if \'face\'')[0].split('# ==== coat atlas')[0], aos, sj.uv], lambda: dict(zip('cno', paint_skin(SS, fill_ao(aos, skmask, .15, .9)))))
hc_, hn_ = paint_hair()
gl_ = paint_glow()
log('all textures', round(time.time() - t0, 1), 's')

mesh = [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts), Part.join('m_coat', 'cloth_coat', CP), Part.join('m_gear', 'leather_metal', GP), Part.join('m_glow', 'glow_embers', glow_parts())]
if 'info' in sys.argv:
    for ps in (CP, GP):                          # overlapping islands would print one part onto another
        seen = np.zeros((1024, 1024), np.int32)
        for i, p in enumerate([p for p in ps if not getattr(p, 'twin', None)]):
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
half = lambda a_, s_: np.asarray(to_img(a_).resize((s_, s_), Image.LANCZOS), np.float32) / 255
MATS = {
    'skin': dict(color=sk_tex['c'], normal=sk_tex['n'], orm=half(sk_tex['o'], SS // 2), metallic=0, quality=91, normalQuality=88, extras=SKIN_EXTRA),
    'hair': HAIR_MAT(hc_, hn_),
    'cloth_coat': dict(color=np.concatenate([cc, cal[..., None]], -1), normal=cn_, orm=half(co_, CS // 2), alphaMode='MASK', alphaCutoff=.5, quality=92, normalQuality=88, extras={'metres': uv_metres(CP[0])}),
    'leather_metal': dict(color=gc_, normal=gn_, orm=half(go_, GS // 2), quality=90, normalQuality=87, extras={'metres': uv_metres(parts['belt'])}),
    'glow_embers': dict(color=gl_, factor=[0, 0, 0, 1], emissive=gl_[..., :3], emissiveFactor=[1, 1, 1], emissiveStrength=1.25, roughness=1, alphaMode='BLEND', quality=88)}
if FAST:
    os.makedirs(SCRATCH + '/kael', exist_ok=True)
    out = SCRATCH + '/kael/fast.glb'
else:
    out = next((x for x in sys.argv[1:] if x.endswith('.glb')), OUT)
dims = {'height': 1.8, 'hipsY': float(P['hips'][1]), 'thighY': float(P['thighL'][1]), 'shinY': float(P['shinL'][1]), 'ankleY': float(P['footL'][1]), 'shoulderY': float(P['upperArmL'][1])}
CLOTH = {'name': 'coat', 'cols': GC, 'rows': GR, 'closed': False, 'slit': [_half, int(math.ceil(SKN[2] / (SKN[1] - 1) * (GR - 1)))], 'anchor': 'hips', 'bones': GRID, 'replaces': [b for c in rig.chains for b in c['bones'] if b.startswith('coat')],
         'stiff': 1.0, 'bend': .35, 'damp': .7, 'drag': 1.1, 'wind': 1.0, 'inertia': .6, 'thickness': .014, 'capsules':
         [[a + s, b + s, round(limb_radius(v_, a + s, b + s, *q), 4), round(limb_radius(v_, a + s, b + s, *q2), 4)] for s in 'LR' for a, b, v_, q, q2 in (('thigh', 'shin', tr_v, (.15, .4), (.8, 1.0)), ('shin', 'foot', np.concatenate([bo_v, bo_v * [-1, 1, 1]]), (.2, .45), (.6, .85)))]
         + [['thighL', 'thighR', .118, .118], ['hips', 'chest', .135, .15]]}
log('cloth capsules', CLOTH['capsules'])
info = write_glb(out, rig, mesh, MATS, extras={'dims': dims, 'cloth': CLOTH})
if 'geo' in sys.argv:
    its = [dict(v=up_hi, f=up_hf, color=(.35, .38, .43)), dict(v=sk_hi, f=sk_hf, color=(.35, .38, .43)), dict(v=tr_hi, f=tr_hf, color=(.5, .48, .42)),
           dict(v=body.v, f=body.f[body.faces()], color=(.7, .5, .4)), dict(v=bo_hi, f=bo_hf, color=(.25, .16, .1), rough=.45), dict(v=bo_hi * [-1, 1, 1], f=bo_hf[:, ::-1], color=(.25, .16, .1), rough=.45),
           dict(v=gl_v, f=body.f[glove_f], color=(.18, .12, .08))]
    COL = dict(facing=(.75, .7, .55), collar=(.4, .43, .48), neckcloth=(.45, .15, .1), cuff=(.75, .7, .55), brass=(.8, .6, .25), button=(.8, .6, .25), steel=(.6, .62, .66), glove=(.2, .15, .1), glow=(1, .4, .05), pauldron=(.6, .62, .66), sole=(.12, .08, .06))
    its += [dict(v=p.pos, f=p.tris, nrm=p.nrm, color=COL.get(p.kind, (.35, .2, .1)), rough=.5) for p in parts.values()]
    O = SCRATCH + '/kael/'
    CU = {'chest': ([.35, 1.45, 1.5], [0, 1.3, 0], 25), 'armL': ([1.2, 1.2, 1.1], [.48, 1.17, .16], 18), 'boots': ([.9, .55, 1.3], [.0, .22, 0], 22), 'shR': ([-1.2, 1.65, .9], [-.2, 1.4, 0], 20)}
    for k, vw in enumerate(('front', 'q', 'qb', 'side') if 'close' not in sys.argv else CU.values()):
        render(its, O + f'g{k}.png', vw, (520, 800), 10)
    Wi = Image.new('RGB', (2080, 800))
    for k in range(4):
        Wi.paste(Image.open(O + f'g{k}.png').convert('RGB'), (k * 520, 0))
    Wi.save(O + 's1.jpg')
    sys.exit()
