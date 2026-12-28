#!/usr/bin/env python3
"""Fahlwicht and Speerwicht -> pilot/assets/wicht.glb, speerwicht.glb.      <venv>/bin/python -I -B build_wicht.py [ultra] [fast] [geo [name ...]] [out.glb]
  schamane = only the Wichtschamane -> pilot/assets/schamane.glb (same sculpture on crooked bones, foe_schamane.py; the other files stay untouched)
  fast = small textures into the scratch folder, geo = clay pictures of the geometry

A gaunt creature of cold ash that puts out hearths. Anatomy: MakeHuman body -> other proportions and a bent back (free-form warp along the
bones) -> own sculpture on the subdivided mesh (ribs, collarbones, sockets, tendons), baked into normal and AO maps of the light game mesh.
Stages: shape() -> sculpt() -> game mesh -> claws, teeth, eyes -> rags (cloth simulation) -> snuff hook, candle stubs -> textures -> GLB.
Materials: leather_ash (body, claws, teeth; emissive = cold light in the deepest cracks; not 'skin', whose shader lets red blood light through),
cloth_rags, metal_hook, glow_eyes, metal_gear.

One file, several Fahlwichte: three sets of rags (shawl; hood; bare back with a load of stolen lamps) and the crown of the Anführer lie in it as
meshes of their own with the materials cloth_rags_a, cloth_rags_b, metal_gear_c, metal_gear_elite (extras `variant`, all but the first `hidden`);
foes.js shows what the seed of a figure asks for. The Speerwicht is the same sculpture on other bones (warp()): longer legs, straight back, a
lamp cage over the head, spear and a bundle of spears; his file holds geometry only and borrows the pictures of wicht.glb (extras `maps`)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *
from foe_gear import Gear, lathe, paint_gear as paint_foe_gear
import foe_gear

ULTRA = 'ultra' in sys.argv                     # denser mesh and finer textures of the same figure -> pilot/assets/ultra/wicht.glb
OUT = os.path.join(GAME, 'pilot/assets/ultra/wicht.glb' if ULTRA else 'pilot/assets/wicht.glb')
beside = lambda path: os.path.join(os.path.dirname(path), os.path.basename(path).replace('wicht', 'speerwicht') if 'wicht' in os.path.basename(path) else 'speer_' + os.path.basename(path))
TMP = os.path.join(SCRATCH, 'wicht') + '/'
HEIGHT = 1.15
FAST, GEO = 'fast' in sys.argv, 'geo' in sys.argv

SHAPE = {
    **macro(old=.8, muscle=.42, weight=.0, proportions=.35),
    'head/head-age-incr': .7, 'head/head-fat-decr': 1.0, 'head/head-scale-horiz-decr': .35, 'head/head-oval': .5, 'head/head-back-scale-depth-incr': .5,
    'chin/chin-width-decr': .55, 'chin/chin-prominent-decr': .2, 'chin/chin-height-incr': .35, 'chin/chin-bones-decr': .3, 'chin/chin-jaw-drop-incr': .15,
    'nose/nose-scale-depth-decr': 1.5, 'nose/nose-scale-horiz-decr': .8, 'nose/nose-volume-decr': 1.0, 'nose/nose-point-up': .45, 'nose/nose-width3-decr': .6, 'nose/nose-flaring-decr': .6,
    'nose/nose-hump-incr': .25,
    **both('cheek/@-cheek-bones-incr', 1.0, .85), **both('cheek/@-cheek-volume-decr', 1.2, 1.35), **both('cheek/@-cheek-inner-decr', .7),
    **both('eyes/@-eye-scale-decr', .35), **both('eyes/@-eye-push2-in', .4), **both('eyes/@-eye-height2-incr', 1.1, .9), **both('eyes/@-eye-height1-incr', .8), **both('eyes/@-eye-height3-incr', .8), **both('eyes/@-eye-eyefold-up', .8), **both('eyes/@-eye-bag-incr', .3, .5), **both('eyes/@-eye-trans-out', .25),
    'eyebrows/eyebrows-trans-forward': .35, 'eyebrows/eyebrows-trans-down': .3, 'eyebrows/eyebrows-angle-up': .3,
    'forehead/forehead-temple-decr': 1.0, 'forehead/forehead-scale-vert-incr': .0,
    'mouth/mouth-scale-horiz-incr': 1.0, 'mouth/mouth-upperlip-volume-decr': 1.0, 'mouth/mouth-lowerlip-volume-decr': 1.0, 'mouth/mouth-upperlip-height-decr': 1.0,
    'mouth/mouth-lowerlip-height-decr': 1.0, 'mouth/mouth-angles-down': .5, 'mouth/mouth-laugh-lines-in': .6, 'mouth/mouth-cupidsbow-decr': .8,
    **both('ears/@-ear-scale-decr', 1.4, 1.2), **both('ears/@-ear-wing-decr', 1.0), **both('ears/@-ear-lobe-decr', 1.0),
    'asym/asym-brown-1-r': .5, 'asym/asym-eye-2-l': .35, 'asym/asym-cheek-1-r': .5, 'asym/asym-jaw-2-l': .6, 'asym/asym-mouth-1-r': .6, 'asym/asym-temple-1-l': .5,
    'asym/asym-nose-1-l': .3, 'asym/asym-ear-1-l': .4,
    'torso/torso-vshape-incr': .3, 'torso/torso-scale-depth-incr': .5, 'stomach/stomach-tone-decr': .2, 'torso/torso-muscle-pectoral-decr': 1.6, 'breast/breast-point-decr': 1.0, 'buttocks/buttocks-volume-decr': 1.0, 'hip/hip-scale-horiz-decr': .4,
    'pelvis/bulge-decr': 1.0}

# ==== shape ================================================================================================================
bl_reset()
B = base()
body = Body(SHAPE, HEIGHT)
WB = {n: i for i, n in enumerate(B.bone_names)}


bf_ = body.faces()
UVC = B.uv[B.fuv[bf_]].mean(1)                    # centre of every face in the MakeHuman texture


def mask(*stems):
    """Summed MakeHuman weight of all bones whose name starts with one of the stems."""
    return B.w[:, [i for n, i in WB.items() if n.startswith(stems)]].sum(1).astype(float)


HEAD_B = ('head', 'jaw', 'eye', 'levator', 'oculi', 'orbicularis', 'oris', 'risorius', 'special', 'temporalis', 'tongue')
M_HEAD, M_NECK = mask(*HEAD_B), mask('neck')
IS_MOUTH = (UVC[:, 1] > .862) & (UVC[:, 0] > .74) & (M_HEAD[body.f[bf_]].min(1) > .5)
IS_SOCKET = (UVC[:, 0] < .16) & (np.abs(UVC[:, 1] - .41) < .05) & (M_HEAD[body.f[bf_]].min(1) > .5)
M_HAND = {s: B.w[:, [i for n, i in WB.items() if n.endswith('.' + s) and n.startswith(('wrist', 'metacarpal', 'finger'))]].sum(1).astype(float) for s in 'LR'}
M_FORE = {s: B.w[:, [i for n, i in WB.items() if n.endswith('.' + s) and n.startswith('lowerarm')]].sum(1).astype(float) for s in 'LR'}
M_UPPER = {s: B.w[:, [i for n, i in WB.items() if n.endswith('.' + s) and n.startswith('upperarm')]].sum(1).astype(float) for s in 'LR'}
M_FOOT = {s: B.w[:, [i for n, i in WB.items() if n.endswith('.' + s) and n.startswith(('foot', 'toe'))]].sum(1).astype(float) for s in 'LR'}
M_LEG = {s: M_FOOT[s] + B.w[:, [i for n, i in WB.items() if n.endswith('.' + s) and n.startswith(('upperleg', 'lowerleg'))]].sum(1) for s in 'LR'}
M_ARM = {s: M_HAND[s] + M_FORE[s] + M_UPPER[s] for s in 'LR'}


def stretch(v, a, b, k, w):
    """Lengthen everything beyond a up to b along the segment by the factor k."""
    L = np.linalg.norm(b - a)
    d = (b - a) / L
    return v + (np.clip((v - a) @ d, 0, L) * (k - 1) * w)[:, None] * d


def radial_scale(v, a, b, prof, w):
    """Thinner or thicker about the axis a-b: prof = (t values, factors), t along the segment."""
    L2 = np.dot(b - a, b - a)
    t = ((v - a) @ (b - a)) / L2
    ax = a + t[:, None] * (b - a)
    k = np.interp(t, *prof)
    k = 1 + (k - 1) * w * smoothstep(-.12, .03, t) * (1 - smoothstep(.97, 1.12, t))
    return ax + (v - ax) * k[:, None]


def shape():
    """Proportions: short bent legs, long arms, huge hands, narrow long skull; upright (canonical) and with the bent back."""
    j = body.joint
    for s, l in (('L', 'l'), ('R', 'r')):
        v = body.v
        body.v = stretch(v, j(f'{l}-upper-leg'), j(f'{l}-knee'), .80, M_LEG[s])
        body.v = stretch(body.v, j(f'{l}-knee'), j(f'{l}-ankle'), .84, M_LEG[s])
        c = j(f'{l}-ankle')
        body.v = body.v + (body.v - c) * [.26, .12, .34] * M_FOOT[s][:, None]
        body.v = stretch(body.v, j(f'{l}-shoulder'), j(f'{l}-elbow'), 1.16 if s == 'L' else 1.14, M_ARM[s])
        body.v = stretch(body.v, j(f'{l}-elbow'), j(f'{l}-hand'), 1.30, M_ARM[s])
        c = j(f'{l}-hand')
        body.v = body.v + (body.v - c) * .56 * M_HAND[s][:, None]
        for f in range(1, 6):                    # long fingers
            for g, k in ((1, 1.22), (2, 1.26), (3, 1.22)) if f > 1 else ((2, 1.12), (3, 1.12)):
                w = sum(B.w[:, WB[f'finger{f}-{i}.{s}']] for i in range(1, 4)).astype(float)
                h, t = body.bone(f'finger{f}-{g}.{s}')
                body.v = stretch(body.v, h, t, k, w)
        # limbs: thin shafts between knobbly joints
        body.v = radial_scale(body.v, j(f'{l}-shoulder'), j(f'{l}-elbow'), ([0, .15, .5, .8, 1], [1.0, .84, .74, .82, 1.10]), M_ARM[s])
        body.v = radial_scale(body.v, j(f'{l}-elbow'), j(f'{l}-hand'), ([0, .12, .35, .7, .9, 1], [1.10, 1.0, .88, .76, .90, 1.05]), M_ARM[s])
        body.v = radial_scale(body.v, j(f'{l}-upper-leg'), j(f'{l}-knee'), ([0, .3, .6, .85, 1], [.82, .66, .64, .86, 1.08]), M_LEG[s])
        body.v = radial_scale(body.v, j(f'{l}-knee'), j(f'{l}-ankle'), ([0, .15, .4, .75, 1], [1.10, .92, .78, .80, 1.05]), M_LEG[s])
        for f in range(2, 6):                    # bony fingers: thick joints
            w = sum(B.w[:, WB[f'finger{f}-{i}.{s}']] for i in range(1, 4)).astype(float)
            for g in (1, 2, 3):
                h, t = body.bone(f'finger{f}-{g}.{s}')
                body.v = radial_scale(body.v, h, t, ([0, .25, .6, 1], [1.12, .86, .84, 1.12] if g < 3 else [1.12, .86, .78, .60]), w)
    # head: long and narrow, on a longer neck
    n0, n1 = j('neck'), j('head')
    up = np.clip(M_HEAD + M_NECK, 0, 1)
    body.v = stretch(body.v, n0, n1, 1.75, up)
    c = j('head')
    body.v = body.v + (body.v - c) * [.26, .06, .20] * M_HEAD[:, None]
    body.v = reshape_head(body.v)
    # chest a little wider, waist and belly narrow
    y = body.v[:, 1]
    trunk = np.clip(1 - M_ARM['L'] - M_ARM['R'] - M_HEAD, 0, 1) * (1 - np.clip(M_LEG['L'] + M_LEG['R'], 0, 1))
    hip, nk = j('l-upper-leg')[1], j('neck')[1]
    t = (y - hip) / (nk - hip)
    zc = np.interp(y, *zip(*sorted((j(k)[1], j(k)[2]) for k in ('pelvis', 'spine-4', 'spine-3', 'spine-2', 'spine-1', 'neck'))))
    kx = np.interp(t, [0, .12, .28, .42, .60, .80, 1], [.92, .86, .80, .90, 1.04, 1.06, 1.0])
    kz = np.interp(t, [0, .12, .28, .42, .60, .80, 1], [.94, .86, .78, .94, 1.12, 1.08, 1.0])
    d = np.stack([body.v[:, 0] * (kx - 1), 0 * y, (body.v[:, 2] - zc) * (kz - 1)], 1)
    body.v = body.v + d * trunk[:, None]
    # the bag of the mouth must stay inside the hollow cheeks
    mf, ff = body.f[bf_[IS_MOUTH]], body.f[bf_[(UVC[:, 0] > .636) & (UVC[:, 1] < .858)]]
    rim = np.intersect1d(mf, ff)
    mi = np.setdiff1d(np.unique(mf), rim)
    d = nearest(body.v[mi], body.v[rim])[1][:, 0]
    k = smoothstep(0, .006, d)
    c = body.v[rim].mean(0)
    body.v[mi] = lerp(body.v[mi], c + (body.v[mi] - c) * [.30, .60, .90] + [0, -.003, 0], k[:, None])
    canon = body.v.copy()
    bent = bend(canon, zc)
    lo, hi = bent[B.verts_of('body'), 1].min(), bent[B.verts_of('body'), 1].max()
    return canon, bent, HEIGHT / (hi - lo), lo


def reshape_head(v):
    """Receding forehead, long back of the skull, eyes sunk into deep sockets, no nose worth the name, wide jaw."""
    e = {s: v[B.verts_of(f'joint-{s}-eye')].mean(0) for s in 'lr'}
    E = (e['l'] + e['r']) / 2
    u = np.linalg.norm(e['l'] - e['r'])                                # eye distance = unit of the face
    q = (v - E) / u
    d = np.zeros_like(v)
    up_ = np.clip(q[:, 1] - .30, 0, None)
    front = smoothstep(-1.2, .3, q[:, 2])
    d[:, 2] -= .36 * up_ * front * u                                   # forehead falls back
    d[:, 1] -= .16 * up_ * u + .24 * np.clip(q[:, 1] - .55, 0, None) * u       # a low skull
    back = np.clip(-q[:, 2] - .8, 0, None)
    d[:, 2] -= .12 * back * u * smoothstep(-1.2, .2, q[:, 1])
    d[:, 1] += .10 * back * u
    ax = np.abs(q[:, 0])
    d[:, 0] -= np.sign(v[:, 0]) * .16 * u * np.exp(-((q[:, 1] - .35) / .5) ** 2) * smoothstep(.55, .95, ax) * smoothstep(-1.4, .1, q[:, 2])      # temples
    for s in 'lr':                                                     # sockets: lids and eyeball sink together
        r = np.linalg.norm((v - e[s]) / u * [1, 1.12, .55], axis=1)
        k = np.exp(-np.clip(r - .20, 0, None) ** 2 / .20 ** 2)
        d[:, 2] -= .30 * u * k * smoothstep(-.9, -.1, q[:, 2])
    # nose: only the bony bridge stays
    n = np.exp(-(q[:, 0] / .30) ** 4) * np.exp(-((q[:, 1] + .72) / .36) ** 4) * smoothstep(.1, .5, q[:, 2])
    base_ = E[2] + .36 * u
    d[:, 2] -= n * np.clip(v[:, 2] - base_, 0, None) * .80
    # broad cheekbones, long flat upper lip, wide jaw corners
    d[:, 0] += np.sign(v[:, 0]) * u * (.15 * np.exp(-((q[:, 1] + .62) / .32) ** 2) * smoothstep(.5, .9, ax) * smoothstep(-.9, .0, q[:, 2])
                                       + .15 * np.exp(-((q[:, 1] + 1.55) / .35) ** 2) * smoothstep(.35, .8, ax) * smoothstep(-1.4, -.2, q[:, 2]))
    # a wide mouth, a short chin
    mo = np.exp(-((q[:, 1] + 1.42) / .34) ** 4) * smoothstep(-.35, .15, q[:, 2]) * (1 - smoothstep(.75, 1.15, ax))
    d[:, 0] += v[:, 0] * .30 * mo
    d[:, 1] += .20 * u * np.clip(-(q[:, 1] + 1.55), 0, 1.2) * smoothstep(-1.3, .1, q[:, 2])
    v = v + d * M_HEAD[:, None]
    # ears melted down to low knobs, cheeks without the folds of an old man
    f_ = body.f[body.faces()]
    ear = {s: v[body.f[body.faces()]].reshape(-1, 3) for s in 'l'}['l']
    ear = ear[(np.abs(ear[:, 1] - E[1]) < 1.1 * u) & (ear[:, 2] < E[2] - .6 * u)]
    ex = np.abs(ear[:, 0]).max()
    q = (v - E) / u
    k = smoothstep(ex - .42 * u, ex - .22 * u, np.abs(v[:, 0])) * (np.abs(q[:, 1] + .15) < 1.1) * (q[:, 2] < -.55) * M_HEAD
    v = lerp(v, smooth_mesh(v, f_, 40, .5), (k * .88)[:, None])
    q = (v - E) / u
    ck = np.exp(-((np.abs(q[:, 0]) - .86) / .30) ** 4 - ((q[:, 1] + 1.22) / .52) ** 4) * smoothstep(-.9, -.4, q[:, 2]) * M_HEAD
    return lerp(v, smooth_mesh(v, f_, 40, .5), np.clip(ck * 1.3, 0, 1)[:, None])


def bend(v, _):
    """Bent back: every point rides on the spine curve, which leans forward up to the neck; the head looks straight ahead again."""
    j = lambda n: v[B.verts_of('joint-' + n)].mean(0)
    pts = np.array(sorted([j(k) for k in ('pelvis', 'spine-4', 'spine-3', 'spine-2', 'spine-1', 'neck', 'head')], key=lambda p: p[1]))
    y0, y1, yh = j('pelvis')[1], j('neck')[1], j('head')[1]
    s = np.linspace(y0, yh, 200)
    z = np.interp(s, pts[:, 1], pts[:, 2])
    th = np.radians(np.interp((s - y0) / (y1 - y0), [0, .18, .5, .82, 1.0, 1.08, (yh - y0) / (y1 - y0)], [0, -5, 6, 30, 42, 40, 8]))
    ds, dz = np.gradient(s), np.gradient(z)
    cy = y0 + np.cumsum(ds * np.cos(th) - dz * np.sin(th)) - ds[0]
    cz = z[0] + np.cumsum(ds * np.sin(th) + dz * np.cos(th))
    shoulder = (j('l-shoulder')[1] + j('r-shoulder')[1]) / 2
    clav = mask('clavicle', 'shoulder01') * .75 + M_ARM['L'] + M_ARM['R']
    p = np.clip(v[:, 1], y0, yh)
    p = lerp(p, shoulder, np.clip(clav, 0, 1))
    p = lerp(p, yh, smoothstep(.15, .95, M_HEAD))
    ys, zs = np.interp(p, s, z), None
    a = np.interp(p, s, th)
    ry, rz = v[:, 1] - p, v[:, 2] - ys
    a_arm = np.clip(M_ARM['L'] + M_ARM['R'], 0, 1)                    # arms are carried along, half turned
    a_ = a * (1 - .55 * a_arm)
    out = v.copy()
    out[:, 1] = np.interp(p, s, cy) + ry * np.cos(a_) - rz * np.sin(a_)
    out[:, 2] = np.interp(p, s, cz) + ry * np.sin(a_) + rz * np.cos(a_)
    return out


canon, bent, k_, lo_ = shape()
canon, bent = (canon - [0, lo_, 0]) * k_, (bent - [0, lo_, 0]) * k_
hz = (bent[B.verts_of('joint-l-upper-leg')].mean(0)[2] + bent[B.verts_of('joint-r-upper-leg')].mean(0)[2]) / 2
bent[:, 2] -= hz + .015
canon[:, 2] -= hz + .015
body.v = bent
bf = body.faces()



# ==== sculpture ============================================================================================================
class Cage:
    """Catmull-Clark subdivision of a quad mesh that carries any vertex attribute along; keeps UV corners."""
    def __init__(self, f, n, fuv=None, uv=None):
        self.f, self.n, self.fuv, self.uv = f, n, fuv, uv
        e = np.stack([f, np.roll(f, -1, 1)], -1).reshape(-1, 2)
        u, inv, cnt = np.unique(np.sort(e, 1), axis=0, return_inverse=True, return_counts=True)
        self.e, self.fe, self.border = u, inv.reshape(-1, 4), cnt == 1

    def linear(self, a):
        return np.concatenate([a, a[self.e].mean(1), a[self.f].mean(1)])

    def smooth(self, v):
        F = v[self.f].mean(1)
        mid = v[self.e].mean(1)
        s, k = np.zeros((len(self.e), 3)), np.zeros(len(self.e))
        np.add.at(s, self.fe.ravel(), np.repeat(F, 4, 0))
        np.add.at(k, self.fe.ravel(), 1)
        E = np.where(self.border[:, None], mid, (mid * 2 + s) / (2 + k)[:, None])
        val, R, Q = np.zeros(self.n), np.zeros((self.n, 3)), np.zeros((self.n, 3))
        for c in (0, 1):
            np.add.at(val, self.e[:, c], 1)
            np.add.at(R, self.e[:, c], mid)
        fc = np.zeros(self.n)
        np.add.at(Q, self.f.ravel(), np.repeat(F, 4, 0))
        np.add.at(fc, self.f.ravel(), 1)
        val_, fc = np.maximum(val, 3)[:, None], np.maximum(fc, 1)[:, None]
        V_ = (Q / fc + 2 * R / np.maximum(val, 1)[:, None] + (val_ - 3) * v) / val_
        be = self.e[self.border]
        b, nb = np.zeros((self.n, 3)), np.zeros(self.n)
        for c in (0, 1):
            np.add.at(b, be[:, c], v[be[:, 1 - c]])
            np.add.at(nb, be[:, c], 1)
        V_ = np.where((nb > 0)[:, None], v * .75 + .25 * b / np.maximum(nb, 1)[:, None], V_)
        V_ = np.where((val > 0)[:, None], V_, v)
        return np.concatenate([V_, E, F])

    def next(self):
        ne, nf = self.n + self.fe, self.n + len(self.e) + np.arange(len(self.f))
        q = np.concatenate([np.stack([self.f[:, i], ne[:, i], nf, ne[:, (i - 1) % 4]], 1) for i in range(4)])
        fuv = uv = None
        if self.fuv is not None:
            c = self.uv[self.fuv]                                      # corner UVs, one loose quad per face
            m = (c + np.roll(c, -1, 1)) / 2
            z = c.mean(1)
            uv = np.concatenate([np.stack([c[:, i], m[:, i], z, m[:, (i - 1) % 4]], 1) for i in range(4)]).reshape(-1, 2)
            uv, fuv = np.unique(np.round(uv, 6), axis=0, return_inverse=True)
            fuv = fuv.reshape(-1, 4)
        return Cage(q, self.n + len(self.e) + len(self.f), fuv, uv)


cb = Body.__new__(Body)                                              # the same body, upright
cb.__dict__.update(body.__dict__)
cb.v = canon
JC = lambda n: cb.joint(n)
CS_ = Surface(*compact(canon, body.f[bf])[:2])


def on_skin(p, d=None):
    """Point on the upright body: nearest, or the outermost along direction d."""
    return CS_.near(p)[0] if d is None else CS_.out(p, d, far=.25)


def line_dist(p, pts):
    """Distance to a polyline and the position along it (0..1)."""
    pts = np.asarray(pts, float)
    best, at_ = np.full(len(p), 1e9), np.zeros(len(p))
    n = len(pts) - 1
    for i in range(n):
        a, b = pts[i], pts[i + 1]
        t = np.clip(((p - a) @ (b - a)) / max(np.dot(b - a, b - a), 1e-12), 0, 1)
        d = np.linalg.norm(p - a - t[:, None] * (b - a), axis=1)
        m = d < best
        best[m], at_[m] = d[m], (i + t[m]) / n
    return best, at_


def sculpt(P, N):
    """Height (metres, along the normal) for points P of the upright body with normals N."""
    h = np.zeros(len(P))

    def ridge(pts, w, H, fade=.12, face=None, valley=0.0):
        nonlocal h
        lo, hi = np.min(pts, 0) - w * 4, np.max(pts, 0) + w * 4
        i = np.nonzero(((P > lo) & (P < hi)).all(1))[0]
        if not len(i):
            return
        d, t = line_dist(P[i], pts)
        k = smoothstep(0, fade, t) * (1 - smoothstep(1 - fade, 1, t)) if fade else 1
        g = np.exp(-(d / w) ** 2) - valley * np.exp(-((d - 2.1 * w) / w) ** 2)
        if face is not None:
            g = g * smoothstep(-.2, .35, N[i] @ norm(np.asarray(face, float)))
        h[i] += H * k * g

    def bump(c, r, H, face=None, p=2):
        nonlocal h
        g = np.exp(-(np.linalg.norm((P - c) / r, axis=1)) ** p)
        if face is not None:
            g = g * smoothstep(-.2, .35, N @ norm(np.asarray(face, float)))
        h += H * g
    x, y, z = P.T
    ax = np.abs(x)
    clav, sh, hip = JC('l-clavicle'), JC('l-shoulder'), JC('l-upper-leg')
    y_top, y_hip = clav[1] + .004, hip[1]
    H_ = y_top - y_hip
    sp = np.array(sorted([JC(k) for k in ('pelvis', 'spine-4', 'spine-3', 'spine-2', 'spine-1', 'neck')], key=lambda q: q[1]))
    zc = np.interp(y, sp[:, 1], sp[:, 2]) + .012
    phi = np.arctan2(ax, z - zc)                                       # 0 front, pi back
    trunk = (ax < sh[0] * 1.02) * (1 - smoothstep(sh[0] * .80, sh[0] * 1.0, ax)) * (y > y_hip - .1) * (y < y_top + .1)
    # rib cage: hoops that fall from the spine to the flank and rise again to the breastbone
    g = np.interp(phi, [0, .35, .95, 1.7, 2.6, math.pi], [.036, .046, .066, .050, .014, 0])
    margin = np.interp(phi, [0, .25, .6, 1.0, 1.5, 2.2, math.pi], [y_top - .43 * H_, y_top - .47 * H_, y_top - .62 * H_, y_top - .72 * H_, y_top - .72 * H_, y_top - .66 * H_, y_top - .62 * H_])
    pitch = .0262
    s_ = (y + g + .0016 * np.sin(phi * 9 + y * 60)) / pitch
    rib = (.5 + .5 * np.cos(2 * math.pi * s_)) ** 1.25
    cage = smoothstep(margin - .004, margin + .012, y) * (1 - smoothstep(y_top - .030, y_top - .004, y))
    vis = np.interp(phi, [0, .16, .34, 1.0, 1.9, 2.5, 2.85, math.pi], [0, .15, .85, 1.1, 1.0, .75, .45, .0])
    low_ = .55 + .45 * smoothstep(y_top - .10, y_top - .24, y) if False else np.interp((y_top - y) / H_, [0, .12, .3, .5, .75], [.55, .75, 1.0, 1.15, 1.1])
    h += trunk * cage * vis * low_ * (.0062 * rib - .0034)
    h += trunk * .0042 * np.exp(-((y - margin) / .0068) ** 2) * np.interp(phi, [0, .2, 1.3, 1.9], [.5, 1, .8, 0])                    # lower edge of the ribs
    # breastbone: narrow plate in a hollow
    st = trunk * cage * (z > zc)
    h += st * (-.0052 * np.exp(-((ax - .017) / .008) ** 2) + .0010 * np.exp(-(ax / .009) ** 4))
    h += st * .0012 * np.cos(2 * math.pi * (y + .036) / pitch) * np.exp(-(ax / .02) ** 2)
    # sunken belly and flanks
    below = 1 - smoothstep(margin - .026, margin - .002, y)
    belly = trunk * below * smoothstep(y_hip + .02, y_hip + .085, y)
    h -= belly * np.interp(phi, [0, .5, 1.1, 1.8, 2.4], [.0225, .0235, .0165, .009, 0])
    h += trunk * below * smoothstep(y_hip + .05, y_hip + .10, y) * .0014 * np.cos(ax / .012 * math.pi) * np.exp(-(ax / .022) ** 2) * (z > zc)
    # spine: knobs between two long muscles
    cz = y_top + .045 - y
    bk = trunk * (z < zc)
    knob = (.5 + .5 * np.cos(2 * math.pi * cz / .0245)) ** 1.6
    h += bk * smoothstep(y_hip - .01, y_hip + .06, y) * (1 - .75 * smoothstep(y_top + .01, y_top + .05, y)) * (.0085 * knob * np.exp(-(ax / .0085) ** 2) - .0045 * np.exp(-((ax - .017) / .009) ** 2))
    notch = on_skin(V(0, clav[1] + .004, .05), V(0, 0, 1))
    bump(notch + V(0, .010, 0), V(.013, .014, .03), -.010, (0, .3, 1))
    for s, sg in (('l', 1), ('r', -1)):
        S_ = s.upper()
        c, a, e, w = JC(f'{s}-clavicle'), JC(f'{s}-shoulder'), JC(f'{s}-elbow'), JC(f'{s}-hand')
        up = V(0, .55, 1)
        # collarbone, S-shaped, with hollows above and below
        k0 = on_skin(V(sg * .013, clav[1] - .001, 0), V(0, .1, 1))
        k3 = on_skin(a + V(-sg * .008, .012, .0), V(0, .9, .45))
        pts = [k0, on_skin(lerp(k0, k3, .33) + V(0, .001, 0), V(0, .35, 1)), on_skin(lerp(k0, k3, .68) + V(0, .005, 0), V(0, .75, .8)), k3]
        ridge(catmull(pts, 14), .0062, .0098, .05, None, .45)
        bump(on_skin(lerp(k0, k3, .50) + V(0, .018, -.012), V(0, 1, .3)), .017, -.0105)
        bump(on_skin(lerp(k0, k3, .66) - V(0, .024, 0), V(0, 0, 1)), .019, -.0070)
        bump(k3 + V(sg * .003, 0, 0), .010, .0052)                                         # tip of the shoulder
        bump(on_skin(a + V(sg * .012, -.004, .02), V(sg, 0, .5)), .014, .0035)
        # shoulder blade
        b0, b1, b2 = V(sg * .030, y_top - .050, -.2), V(sg * .040, y_top - .150, -.2), V(sg * .086, y_top - .030, -.2)
        q0, q1, q2 = (on_skin(V(q[0], q[1], np.interp(q[1], sp[:, 1], sp[:, 2])), V(0, 0, -1)) for q in (b0, b1, b2))
        ridge([q0, q2], .0085, .0085, .1, (0, .1, -1), .3)
        ridge([q0, (q0 + q1) / 2 + V(-sg * .004, 0, 0), q1], .0072, .0088, .1, (0, 0, -1), .35)
        ridge([q1, q2], .009, .0040, .15, (0, 0, -1))
        # neck tendons
        mast = on_skin(JC('head') + V(sg * .035, .018, -.012), V(sg, 0, -.1))
        ridge([mast, on_skin((mast + k0) / 2 + V(sg * .004, 0, .01), V(sg * .6, 0, 1)), k0 + V(0, .006, 0)], .0060, .0098, .08, None, .5)
        ridge([mast + V(-sg * .012, -.02, .02), on_skin((mast + k0) / 2 + V(-sg * .012, -.004, .02), V(sg * .3, 0, 1)), k0 + V(sg * .014, .010, 0)], .0040, .0050, .12, None, .3)
        # arm: point of the elbow, edge of the ulna, two tendons on the inner wrist
        hinge = norm(np.cross(e - a, w - e))
        out_ = norm(np.cross(hinge, w - a))
        out_ = out_ if np.dot(out_, e - (a + w) / 2) > 0 else -out_                         # to the outer side of the elbow
        ol = on_skin(e, out_)
        bump(ol, .012, .0060)
        ridge([ol, on_skin(lerp(e, w, .5), norm(out_ + hinge * .3 * sg)), on_skin(lerp(e, w, .93), norm(out_ + hinge * .3 * sg))], .0050, .0052, .1)
        pal = cb.palm_normal(s)
        for o in (-.35, .30):
            sd = norm(np.cross(pal, w - e))
            ridge([on_skin(lerp(e, w, .55), norm(pal + sd * o)), on_skin(lerp(e, w, .97), norm(pal + sd * o))], .0032, .0050, .2, pal)
        bump(on_skin(lerp(e, w, .97), norm(np.cross(pal, w - e)) * (1 if s == 'r' else -1)), .009, .0042)
        bump(on_skin(lerp(a, e, .45), pal), V(.018, .05, .03), -.0025)
        # back of the hand: tendons, knuckles, hollows between them
        kn = []
        for f in range(2, 6):
            b_ = cb.bone(f'finger{f}-1.{S_}')[0]
            kk = on_skin(b_, -pal)
            kn.append(kk)
            ridge([on_skin(lerp(w, b_, .10), -pal), on_skin(lerp(w, b_, .5), -pal), kk], .0032, .0060, .15, -pal)
            bump(kk, .0074, .0064, -pal)
            for g_, r_, H1 in ((2, .0058, .0050), (3, .0048, .0036)):
                bump(on_skin(cb.bone(f'finger{f}-{g_}.{S_}')[0], -pal), r_, H1, -pal)
            f1, f2 = cb.bone(f'finger{f}-1.{S_}')[0], cb.bone(f'finger{f}-2.{S_}')[0]
            bump(on_skin((f1 + f2) / 2, pal), .006, .0010, pal)
        for m0, m1 in zip(kn[:-1], kn[1:]):
            mm = (m0 + m1) / 2
            ridge([on_skin(lerp(w, mm, .45), -pal), on_skin(lerp(w, mm, .88), -pal)], .0045, -.0052, .25, -pal)
        # leg: kneecap, shin edge, ankles, tendons of the foot
        hp, kn_, an = JC(f'{s}-upper-leg'), JC(f'{s}-knee'), JC(f'{s}-ankle')
        pat = on_skin(kn_ + V(0, .004, 0), V(0, 0, 1))
        bump(pat, .0125, .0062)
        for dx in (-1, 1):
            bump(pat + V(dx * .016, -.002, -.006), .009, -.0038)
        bump(pat + V(0, -.024, -.002), .010, .0036)
        ridge([pat - V(0, .026, 0), on_skin(lerp(kn_, an, .5) + V(-sg * .003, 0, 0), V(-sg * .25, 0, 1)), on_skin(lerp(kn_, an, .92), V(-sg * .2, 0, 1))], .0058, .0048, .08)
        bump(on_skin(lerp(kn_, an, .4), V(-sg, 0, .5)), V(.03, .05, .015), -.0030)
        bump(on_skin(an + V(0, .004, 0), V(1, 0, 0)), .0095, .0048)
        bump(on_skin(an + V(0, .002, 0), V(-1, 0, 0)), .0095, .0048)
        ridge([on_skin(an + V(0, .012, 0), V(0, 0, -1)), on_skin(an + V(0, .075, 0), V(0, 0, -1))], .0055, .0036, .2)
        for t_ in range(1, 6):
            b_ = cb.bone(f'toe{t_}-1.{S_}')[0]
            ridge([on_skin(an + V(0, .0, .018), V(0, .8, .6)), on_skin(b_, V(0, 1, 0))], .0042, .0030, .25, (0, 1, .2))
            bump(on_skin(b_, V(0, 1, 0)), .0072, .0030, (0, 1, 0))
        ridge([on_skin(hp + V(sg * .012, -.02, 0), V(sg * .3, 0, 1)), on_skin(lerp(hp, kn_, .8), V(-sg * .3, 0, 1))], .010, .0030, .2)
        bump(on_skin(hp + V(sg * .016, .052, 0), V(sg * .45, 0, 1)), V(.014, .011, .02), .0062)                 # hip bone
        # face: hollow cheeks, sharp upper rim of the socket, nostril slits
        E_ = JC(f'{s}-eye')
        bump(on_skin(E_ + V(sg * .008, -1.30 * U_, 0), V(sg * .75, 0, 1)), V(.013, .018, .02), -.0105)
        ridge([on_skin(E_ + V(-sg * .55 * U_, .10 * U_, 0), V(0, 0, 1)), on_skin(E_ + V(0, .46 * U_, 0), V(0, 0, 1)), on_skin(E_ + V(sg * .46 * U_, .20 * U_, 0), V(sg * .5, 0, 1)),
               on_skin(E_ + V(sg * .50 * U_, -.22 * U_, 0), V(sg * .6, 0, 1))], .0056, .0056, .25)
        ridge([on_skin(E_ + V(sg * .40 * U_, -.55 * U_, 0), V(sg * .6, 0, 1)), on_skin(E_ + V(sg * .9 * U_, -.42 * U_, -.2 * U_), V(sg, 0, .5))], .0074, .0056, .28)
        bump(on_skin(E_ + V(sg * .75 * U_, .75 * U_, 0), V(sg, 0, .5)), V(.018, .020, .02), -.0085)               # temple
        bump(on_skin(E_ + V(0, -.02 * U_, 0), V(0, 0, 1)), V(.0135, .0105, .02), -.0060)                              # the socket itself
        ridge([on_skin(E_ + V(sg * .92 * U_, -.55 * U_, -.35 * U_), V(sg, 0, .3)), on_skin(E_ + V(sg * .80 * U_, -1.55 * U_, -.35 * U_), V(sg, 0, .4)), on_skin(E_ + V(sg * .30 * U_, -2.05 * U_, 0), V(sg * .4, -.4, 1))], .0072, .0042, .30, None, .3)      # edge of the jaw
        for k_ in range(3):                                                                                    # dried lips drawn off the teeth: folds round the mouth
            m0 = E_ * [0, 1, 1] + V(sg * (.50 + .13 * k_) * U_, (-1.16 - .02 * k_) * U_, 0)
            ridge([on_skin(m0, V(sg * .4, 0, 1)), on_skin(m0 + V(sg * .06 * U_, -.28 * U_, 0), V(sg * .5, 0, 1)), on_skin(m0 + V(-sg * .02 * U_, -.56 * U_, 0), V(sg * .4, 0, 1))], .0026, .0024 * (1 if k_ % 2 == 0 else -1), .25)
        ns = on_skin(V(sg * .085 * U_, E_[1] - .93 * U_, E_[2]), V(0, 0, 1))
        ridge([ns + V(sg * .001, .0045, 0), ns - V(0, .0045, 0)], .0032, -.0095, 0, (0, 0, 1))
    # low lumps, so that nothing is as smooth as a doll
    h += (fbm(P * 34, 3, 3) - .5) * .0036 + (fbm(P * 90, 2, 5) - .5) * .0014
    return h


U_ = np.linalg.norm(JC('l-eye') - JC('r-eye'))
smooth_f = body.f[bf]
# the old man's chest has to go before the ribs come
yc = JC('l-clavicle')[1]
flat = smoothstep(yc - .20, yc - .15, canon[:, 1]) * (1 - smoothstep(yc - .055, yc - .02, canon[:, 1])) * smoothstep(-.01, .02, canon[:, 2] - JC('spine-2')[2]) * (np.abs(canon[:, 0]) < JC('l-shoulder')[0] * .98) * (M_ARM['L'] + M_ARM['R'] < .2)
for arr in (canon, bent):
    arr[:] = lerp(arr, smooth_mesh(arr, smooth_f, 60, .5), flat[:, None])
CS_ = Surface(*compact(canon, body.f[bf])[:2])
body.v = bent
bent = body.v = body.pose_fingers('r', [[.92, 1.28, .95], [.98, 1.34, 1.0], [1.03, 1.36, 1.0], [1.10, 1.34, .95]], thumb=(.35, .75, .65), thumb_in=-.6)
bent = body.v = body.pose_fingers('l', [[-.10, .34, .36], [-.04, .40, .40], [.02, .46, .42], [.10, .50, .45]], spread=.13, thumb=(-.05, .25, .35), thumb_in=.1)
rig = GameRig('rig-wicht.json', body)
J, P = rig.J, rig.P
Y_ROPE = J['thighL'][1] + .058                    # rope round the hips
Y_HEM = J['shinL'][1] + .012                     # lower end of the longest rags
for s_, sg_ in (('L', 1), ('R', -1)):
    for tag, face, follow, lim in (('F', 'front', 1.0, (-1.75, .35)), ('B', 'back', .95, (-.35, 1.6))):
        a_ = J['thigh' + s_] + V(0, .02, 0)
        rig.add_chain(f'rag{tag}{s_}', 'hips', [a_, V(a_[0], (a_[1] + Y_HEM) / 2 - .01, a_[2])], stiff=150, damp=17, drag=.09, sway=.045,
                      upright=True, minX=lim[0], maxX=lim[1], maxZ=.8, leg=s_, face=face, follow=follow, roll=.95)
w_body = rig.body_weights(body)
cages = [Cage(smooth_f, len(canon), body.fuv[bf], body.uv)]
lv_c, lv_b = [canon], [bent]
for _ in range(1 if FAST and not GEO else 2):
    c0 = cages[-1]
    lv_c.append(c0.smooth(lv_c[-1]))
    lv_b.append(c0.smooth(lv_b[-1]))
    cages.append(c0.next())


def sculpted(lv, morph=None):
    f = cages[lv].f
    d = sculpt(lv_c[lv], vertex_normals(lv_c[lv], f))
    return lv_b[lv] + vertex_normals(lv_b[lv], f) * d[:, None]


HI = 2 if len(cages) > 2 else 1
hi_v, hi_f = sculpted(HI), cages[HI].f
part_of = np.where(IS_MOUTH, 1, np.where(IS_SOCKET, 2, 0))              # per face of the cage: skin, mouth, inside of the eye sockets
P1 = np.tile(part_of, 4)                                             # faces of the next level: four per face, in blocks

# ==== face morphs ===========================================================================================================
EX = 'expression/units/caucasian/'
JAW = (JC('l-eye') + JC('r-eye')) / 2 + V(0, -.55 * U_, -1.35 * U_)     # hinge of the jaw (upright body)


def canon_eye(s_):
    v = canon[body.b.verts_of(f'helper-{s_}-eye')]
    return (v.max(0) + v.min(0)) / 2


def deltas():
    """blink from the MakeHuman lids; mouthOpen = own jaw swing: a scream far too wide for the narrow face."""
    out = {}
    k = 1.42 * k_
    b_ = body.morph_delta({EX + 'eye-left-closure': 1.30, EX + 'eye-right-closure': 1.35}) * k * [1, 1.35, 1]
    out['blink'] = b_ + V(0, 0, .0042) * smoothstep(.0008, .005, np.linalg.norm(b_, axis=1))[:, None]
    for s_ in 'lr':                                                        # closed lids lie on the ball, not in it
        r = .0127
        t = canon - canon_eye(s_) + out['blink']
        d = np.linalg.norm(t, axis=1)
        m = (np.linalg.norm(b_, axis=1) > .0015) & (d < 1.12 * r) & (t[:, 2] > 0) & (np.sign(canon[:, 0]) == (1 if s_ == 'l' else -1))
        out['blink'][m] += (t * (1.12 * r / np.maximum(d, 1e-6) - 1)[:, None])[m]
    out['browDown'] = body.morph_delta({EX + 'eyebrows-left-down': 1, EX + 'eyebrows-right-down': .8}) * k
    # lower jaw: how far the MakeHuman target 'mouth-open' pulls a point down says what belongs to it
    d = np.zeros_like(body.v)
    i, o = target(EX + 'mouth-open')
    d[i] = o
    w = np.clip(-d[:, 1] / np.percentile(-d[bfv][:, 1], 99.7), 0, 1.0)
    a = .50 * w
    q = canon - JAW
    r = np.stack([q[:, 0], q[:, 1] * np.cos(a) - q[:, 2] * np.sin(a), q[:, 1] * np.sin(a) + q[:, 2] * np.cos(a)], 1)
    m = r - q
    m[:, 0] -= canon[:, 0] * .18 * w                                   # cheeks are drawn in
    out['mouthOpen'] = m
    th = HEAD_TILT                                                     # upright body -> bent body: the head was turned a little
    R = np.array([[1, 0, 0], [0, math.cos(th), -math.sin(th)], [0, math.sin(th), math.cos(th)]])
    return {k_n: x @ R.T for k_n, x in out.items()}


bfv = np.unique(body.f[bf])
hv = np.nonzero(M_HEAD > .98)[0]
a_, b_ = canon[hv] - canon[hv].mean(0), bent[hv] - bent[hv].mean(0)
HEAD_TILT = math.atan2((a_[:, 1] * b_[:, 2] - a_[:, 2] * b_[:, 1]).sum(), (a_[:, 1] * b_[:, 1] + a_[:, 2] * b_[:, 2]).sum())
DELTA = deltas()

HI = 2 if len(cages) > 2 else 1
hi_v, hi_f = sculpted(HI), cages[HI].f


# ==== game mesh of the body ===================================================================================================
mid_v = sculpted(1)
MID = cages[1]
DL = {n: cages[0].linear(d) for n, d in DELTA.items()}
w_mid = cages[0].linear(w_body)
EYE = (body.joint('l-eye') + body.joint('r-eye')) / 2
Y_WAIST = Y_ROPE
Y_KNEE = J['shinL'][1]
MOUTH_C = bent[np.intersect1d(body.f[bf_[IS_MOUTH]], body.f[bf_[~IS_MOUTH]])].mean(0)


def limb(v, a, b):
    """Position along a limb segment."""
    return ((v - a) @ (b - a)) / np.dot(b - a, b - a)


def detail(p):
    """How much of its triangles a point of the body keeps (0..1)."""
    d = np.full(len(p), .10)
    d = np.maximum(d, .55 * smoothstep(Y_WAIST + .12, Y_WAIST + .17, p[:, 1]) * (np.abs(p[:, 0]) < .14) * (p[:, 2] > J['chest'][2] - .02))        # ribs
    d = np.where((p[:, 1] < Y_WAIST + .02) & (p[:, 1] > Y_WAIST - .12), .03, d)                                                  # under the rags
    for s in 'LR':
        t = limb(p, J['foreArm' + s], J['hand' + s])
        d = np.where((np.sign(p[:, 0]) == (1 if s == 'L' else -1)) & (np.abs(p[:, 0]) > .2) & (t > 1.10), .80, d)
    d = np.where(p[:, 1] < J['footL'][1] + .012, .26, d)
    r = np.linalg.norm((p - EYE - [0, -.6 * U_, .3 * U_]) / [1.5 * U_, 1.75 * U_, 1.2 * U_], axis=1)
    d = np.maximum(d, .95 * (1 - smoothstep(.7, 1.25, r)))
    return d


def body_part(name, which, ratio, protect):
    keep = P1 == which
    if which == 0 and WRAPPED is not None:
        keep &= ~WRAPPED
    p = Part.from_faces(name, 'skin', mid_v, MID.f[keep], MID.fuv[keep], MID.uv, w_mid, morphs=DL)
    return decimate_part(p, ratio, protect(p.pos) if protect else None)


WRAPPED = None
RATIO = {'skin': .154, 'mouth': .20, 'sockets': .06} if ULTRA else {'skin': .0755, 'mouth': .085, 'sockets': .035}

# ==== claws, teeth, eyes ==========================================================================================================
parts = {}


def add(name, material, grid, w, wrap=False, kind=None, **attr):
    """Grid patch -> part, outside out."""
    nr, nc = grid.shape[:2]
    if isinstance(w, str):
        w = rig.one(nr * nc, w)
    p = grid_part(name, material, grid, wrap, False, w)
    q_ = p.pos[p.tris] - p.pos.mean(0)
    if wrap and np.einsum('ij,ij', np.cross(q_[:, 0], q_[:, 1]), q_[:, 2]) < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    uv = grid_uv(grid, wrap).reshape(-1, 2)
    p.param = p.uv / uv.max(0)
    p.kind = kind or name
    for k, x in attr.items():
        setattr(p, k, x)
    parts[name] = p
    return p


def tube(path, r, seg=8, up=(0, 0, 1), phase=0.0, squash=1.0):
    """Rings along a path; r = radius per point (or (rx, ry))."""
    path = np.asarray(path, float)
    tg = norm(np.gradient(path, axis=0))
    r = np.broadcast_to(np.asarray(r, float).reshape(len(path) if np.ndim(r) else 1, -1), (len(path), 2 if np.ndim(r) == 2 else 1))
    out, u0 = [], norm(np.asarray(up, float))
    a = np.linspace(0, 2 * math.pi, seg, endpoint=False) + phase
    for p, t, q in zip(path, tg, r):
        s_ = norm(np.cross(u0, t))
        u1 = np.cross(t, s_)
        u0 = u1
        rx, ry = q[0], q[-1] * squash
        out.append(p + np.outer(np.cos(a) * rx, s_) + np.outer(np.sin(a) * ry, u1))
    return np.array(out)


def finger_line(s, fi, seg):
    name = f'finger{fi}-{seg}.{s}'
    h, t = body.bone(name)
    M = body.finger_mats[name]
    return (M @ np.r_[h, 1])[:3], (M @ np.r_[t, 1])[:3], M[:3, :3]


rc = np.random.default_rng(4)
claws = []
for s in 'LR':
    pal = body.palm_normal(s.lower())
    for f in range(1, 6):
        h, t, R = finger_line(s, f, 3)
        d = norm(t - h)
        dn = norm(R @ (-pal if f > 1 else norm(np.cross(np.cross(d, pal), d)) * -1))
        dn = norm(dn - d * np.dot(dn, d))
        L = {1: .017, 2: .021, 3: .023, 4: .020, 5: .017}[f] * rc.uniform(.88, 1.1)
        tip_r = .0042 if f > 1 else .0050
        root = t - d * .0075 + dn * tip_r * .45
        pts = [root, root + d * .0085 + dn * .0010, root + d * (.0085 + L * .5) - dn * L * .02, root + d * (.0085 + L * .86) - dn * L * .26]
        G = tube(catmull(pts, 4), np.array([[tip_r * .80, tip_r * .62], [tip_r * .74, tip_r * .55], [tip_r * .48, tip_r * .40], [.0004, .0004]]), 5, up=dn, phase=math.pi / 2)
        claws.append(add(f'claw{s}{f}', 'skin', G, 'hand' + s, wrap=True, kind='claw'))
    for f in range(1, 6):
        h, t = body.bone(f'toe{f}-{2 if f == 1 else 3}.{s}')
        d = norm((t - h) * [1, 0, 1])
        L = {1: .015, 2: .013, 3: .012, 4: .011, 5: .009}[f]
        r_ = .0052 if f == 1 else .0036
        top = t + V(0, r_ * .55, 0)
        pts = [top - d * .007, top + d * .002 + V(0, .0004, 0), top + d * (.002 + L) - V(0, L * .48, 0)]
        G = tube(np.array(pts), np.array([[r_ * .85, r_ * .6], [r_ * .78, r_ * .5], [.0004, .0004]]), 5, up=(0, 1, 0), phase=math.pi / 2)
        claws.append(add(f'toeclaw{s}{f}', 'skin', G, 'foot' + s, wrap=True, kind='claw'))

rim = np.intersect1d(body.f[bf_[IS_MOUTH]], body.f[bf_[~IS_MOUTH]])
drop_ = np.linalg.norm(DELTA['mouthOpen'][rim], axis=1)
upper_r, lower_r = rim[drop_ < .3 * drop_.max()], rim[drop_ > .55 * drop_.max()]
teeth = []
for nm, ids, dy, count in (('up', upper_r, -1, 11), ('low', lower_r, 1, 10)):
    q = bent[ids]
    half = np.abs(q[:, 0]).max() * .80
    for i, x_ in enumerate(np.linspace(-half, half, count) + rc.normal(0, .0005, count)):
        if (nm, i) in {('up', 3), ('low', 6), ('low', 1)}:                       # broken out
            continue
        n_ = np.argsort(np.abs(q[:, 0] - x_))[:3]
        c = q[n_].mean(0)
        c = V(x_, c[1], c[2] - .0052)
        L = rc.uniform(.0055, .0095) * (1.0 if nm == 'up' else .85)
        wd = rc.uniform(.0019, .0026)
        lean = rc.normal(0, .0011)
        pts = [c - V(0, dy * .005, 0), c + V(lean * .5, dy * L * .45, .0004), c + V(lean, dy * L, -.0006)]
        G = tube(np.array(pts), np.array([[wd, wd * .85], [wd * .92, wd * .75], [wd * rc.uniform(.25, .7), wd * .3]]), 4, phase=math.pi / 4)
        p = add(f'tooth_{nm}{i}', 'skin', G, 'head', wrap=True, kind='tooth')
        if nm == 'low':
            p.morphs = {'mouthOpen': np.repeat(DELTA['mouthOpen'][ids[n_]].mean(0)[None], len(p.pos), 0)}
        teeth.append(p)

EYES = {}
for s in 'LR':
    G, c, r, th = eyeball(body, s.lower(), 7, 12)
    G = c + (G - c) * .97
    G[0] = G[0].mean(0)                                                # close the pole
    p = add('eye' + s, 'glow_eyes', G, 'eye' + s, wrap=True, kind='eye')
    p.uv = Part.from_faces('', '', G.reshape(-1, 3), grid_faces(12, 7, True), grid_faces(13, 7), eye_uv(th, 12).reshape(-1, 2), np.zeros((84, 1))).uv
    if np.dot(p.nrm.mean(0), V(0, 0, 1)) < 0:
        p.tris = p.tris[:, ::-1]
    p.nrm = norm(p.pos - c)
    p.uv = p.uv * [.5, 1] + [0 if s == 'L' else .5, 0]
    rig.J['eye' + s] = c
    EYES[s] = (c, r)
    # shut, the ember sinks back into the dark behind the lid
    p.morphs = {'blink': (p.pos - c) * -.35 + V(0, 0, -.016)}
rig._place()

# ==== snuff hook ==================================================================================================================
fl = [[finger_line('R', i, g) for i in (2, 3, 4, 5)] for g in (1, 2, 3)]
tun = np.array([(a_[0] + a_[1] + b_[1] + c_[1]) / 4 for a_, b_, c_ in zip(*fl)])
grip_c = rig.to_rest('handR', tun.mean(0))
grip_a = norm(rig.R['handR'] @ (tun[0] - tun[3]))
RW = quat_mat(rig.src['weapons']['snuffhook']['quat'])
KW = 1.15                                        # size of the tool in the game
# the widest free channel through the closed fist, along the direction the game holds the tool in
hv_r = rig.to_rest('handR', mid_v[np.unique(MID.f[P1 == 0])])
hv_r = hv_r[np.linalg.norm(hv_r - grip_c, axis=1) < .11]
ax0, ax1, ax2 = RW @ V(0, 1, 0), RW @ V(0, 0, 1), V(1, 0, 0)
best = (0, None)
for i_ in np.linspace(-.010, .010, 11):
    for j_ in np.linspace(-.010, .010, 11):
        q = hv_r - grip_c - ax1 * i_ - ax2 * j_
        l_ = q @ ax0
        r_ = np.minimum(np.linalg.norm(q - l_[:, None] * ax0, axis=1)[np.abs(l_) < .040], .0135).mean() - .12 * math.hypot(i_, j_)
        if r_ > best[0]:
            best = (r_, grip_c + ax1 * i_ + ax2 * j_)
grip_c = best[1]
src = {b['name']: np.array(b['pos']) for b in rig.src['bones']}
tip = np.array(next(s['pos'] for s in rig.src['sockets'] if s['name'] == 'weaponTip'))
rig.add_bone_rest('w_snuffhook', 'handR', grip_c)
rig.R['w_snuffhook'] = rig.R['handR']
rig._place()
log('grip from wrist', (grip_c - P['handR']).round(3), 'axis', grip_a.round(2), 'tool', (RW @ V(0, 1, 0)).round(2),
    'angle', round(math.degrees(math.acos(np.dot(grip_a, RW @ V(0, 1, 0)))), 1), 'tip check', (RW @ V(0, .5, .06) * KW + src['w_snuffhook'] - tip).round(3))


def tool(name, G, kind, wrap=True, **kw):
    """Grid in tool space (grip at the origin, +Y along the handle, +Z edge) -> part on w_snuffhook."""
    return add(name, 'metal_hook', rig.to_bind('w_snuffhook', np.asarray(G) @ RW.T * KW + P['w_snuffhook']), 'w_snuffhook', wrap=wrap, kind=kind, **kw)


rt = np.random.default_rng(12)
ys = np.array([-.150, -.146, -.10, -.03, .05, .13, .21, .276])
r_ = np.array([.006, .0118, .0108, .0085, .0088, .0108, .0122, .0124])
cx = np.stack([.0035 * np.sin(ys * 17), ys, .004 * np.sin(ys * 11 + 1)], 1)
tool('handle', tube(cx, r_ * 1.0, 8), 'wood')
ys = np.array([-.092, -.086, -.030, .040, .092, .098])
tool('binding', tube(np.stack([.0035 * np.sin(ys * 17), ys, .004 * np.sin(ys * 11 + 1)], 1), np.array([.0100, .0114, .0100, .0100, .0116, .0100]), 9), 'binding')
tool('socket', tube([(0, .262, -.001), (0, .264, -.001), (0, .272, 0), (0, .280, 0), (0, .330, 0), (0, .338, 0), (0, .352, 0), (0, .372, 0), (0, .378, 0)],
                    np.array([.0145, .0185, .0190, .0165, .0150, .0185, .0190, .0165, .004]), 9), 'iron')
# the snuffer: a dented iron cup that stands off the head of the tool
cc = [(0, .356, .010), (0, .356, .030), (0, .355, .048), (0, .352, .075), (0, .348, .105), (0, .345, .128), (0, .3445, .133), (0, .3448, .1305), (0, .349, .100), (0, .354, .060)]
cr = np.array([.0085, .0085, .021, .036, .0505, .0640, .0655, .0590, .0435, .0160])
G = tube(cc, cr, 14, up=(0, 1, 0))
G += np.random.default_rng(3).normal(0, .0006, G.shape)
an = np.linspace(0, 2 * math.pi, 14, endpoint=False)
G[3:9, 9:11, 0] += [.004, .003]                                                   # a dent
tool('cup', G, 'cup')
# the barbed hook: forged square bar, twisted at the foot
ph = catmull([(0, .350, -.004), (0, .400, -.022), (0, .455, -.034), (0, .512, -.018), (0, .543, .028), (0, .530, .082), (0, .488, .112), (0, .448, .108)], 15)
rh = np.interp(np.linspace(0, 1, 15), [0, .1, .45, .75, .92, 1], [.0085, .0098, .0098, .0082, .0055, .0004])
sec = tube(ph, np.stack([rh * .78, rh], 1), 4, up=(1, 0, 0), phase=math.pi / 4)
tool('hook', sec, 'iron')
tool('barb', tube([(0, .500, .100), (0, .510, .088), (0, .5135, .066)], np.array([[.0045, .0060], [.0036, .0042], [.0004, .0004]]), 4, up=(1, 0, 0), phase=math.pi / 4), 'iron')

# ==== rags ==========================================================================================================================
skin_f = MID.f[P1 == 0]
SKIN = Surface(*compact(mid_v, skin_f)[:2])
cv, cf, _ = compact(mid_v, skin_f)
trunk_f = skin_f[(np.abs(mid_v[skin_f][:, :, 0]).max(1) < .16) & (mid_v[skin_f][:, :, 1].min(1) > .30)]
TRUNK = Surface(mid_v, trunk_f)
rr_ = np.random.default_rng(31)


def soft(w, f, it=6):
    """Smooth weights over the cloth, so that it does not copy every rib."""
    return smooth_mesh(w.astype(float), f, it, .5)


def cloth(name, G, wrap, pins, key, frames=45, sub=2, **kw):
    """Grid -> simulated grid (same rows and columns) and the fine cloth for the bake."""
    nr, nc = G.shape[:2]
    f = grid_faces(nc, nr, wrap)
    hv, hf = subdivide(G.reshape(-1, 3), f, sub)
    pn = np.clip(np.interp(nearest(hv, G.reshape(-1, 3))[0][:, 0], np.arange(nr * nc), np.ravel(pins)), 0, 1) if np.ndim(pins) else pins(hv)
    sim = cached('wicht_' + name, [hv, pn, key, len(cv), cv[::37]], lambda: cloth_sim(hv, hf, [(cv, cf)], pins=pn, frames=frames, **kw))['v']
    return smooth_mesh(sim, hf, 1, .5), hf, sim[:nr * nc].reshape(G.shape)


# loincloth: the body itself, a little wider, wound with sacking
c_ = mid_v[skin_f].mean(1)
inleg = np.maximum(limb(c_, J['thighL'], J['shinL']) * (c_[:, 0] > 0), limb(c_, J['thighR'], J['shinR']) * (c_[:, 0] < 0))
sel = (c_[:, 1] < Y_ROPE + .012) & (c_[:, 1] > J['shinL'][1] + .05) & (inleg < .34) & (np.abs(c_[:, 0]) < .16)
WRAPPED = np.zeros(len(MID.f), bool)
hide = (c_[:, 1] < Y_ROPE - .006) & (inleg < .22) & (np.abs(c_[:, 0]) < .16) & (c_[:, 1] > J['shinL'][1] + .05)
WRAPPED[np.nonzero(P1 == 0)[0][hide]] = True
lv, lf, lused = compact(mid_v, skin_f[sel])
ln = vertex_normals(lv, lf)
lv2 = smooth_mesh(lv, lf, 14, .5)
ang_ = np.arctan2(lv2[:, 0], lv2[:, 2])
spec = [(rr_.uniform(-3.1, 3.1) * .09, rr_.uniform(Y_ROPE - .13, Y_ROPE - .01), rr_.normal(.25, .35), rr_.uniform(.06, .13), rr_.uniform(.004, .008), rr_.uniform(.0025, .0050), rr_.normal(0, .3)) for _ in range(46)]
loin_v = lv2 + ln * (.0055 + folds(ang_ * .09, lv2[:, 1], spec, wrap=2 * math.pi * .09))[:, None]
lab = np.where(loin_v[lf].mean(1)[:, 0] > 0, 0, 2) + (vertex_normals(loin_v, lf)[lf].mean(1)[:, 2] < 0)
lfuv, luv, lpiece = unwrap_pieces(loin_v, lf, lab, {k: (0, -1, 0) for k in range(4)})
loin = Part.from_faces('loin', 'cloth_rags', loin_v, lf, lfuv, luv, w_mid[lused])
loin.piece = np.zeros(len(loin.pos), int)
loin.piece[loin.tris.ravel()] = np.repeat(np.concatenate([lpiece, lpiece]), 3)
loin = decimate_part(loin, .10 if ULTRA else .065)
loin.kind = 'loin'
parts['loin'] = loin

# skirt of torn sacking, two layers: a long uneven one and a shorter piece over the left hip
hip_c = V(0, 0, (J['thighL'][2] + J['thighR'][2]) / 2)


def skirt(name, a0, a1, nc, nr, y_top_, y_bot, flare, wrap, key, lift=0.0, grow=0.0):
    a = np.linspace(a0, a1, nc, endpoint=not wrap)
    G = np.zeros((nr, nc, 3))
    for r in range(nr):
        t = r / (nr - 1)
        for c in range(nc):
            d = V(math.sin(a[c]), 0, math.cos(a[c]))
            o = hip_c + V(0, y_top_, 0)
            rad = np.linalg.norm((TRUNK.out(o, d) - o) * [1, 0, 1]) + .0055 + lift
            hip = np.linalg.norm((TRUNK.out(hip_c + V(0, J['thighL'][1] + .01, 0), d) - hip_c) * [1, 0, 1]) + .012 + lift
            rad = lerp(rad, max(rad, hip), min(1, t * 2.5)) + flare * t + .004 * math.sin(a[c] * 9 + r) * t
            G[r, c] = hip_c + V(0, lerp(y_top_, y_bot + hem(a[c]) * (nm == 'skirt'), t), 0) + d * rad
    hv, hf, g = cloth(name, G, wrap, lambda v: smoothstep(y_top_ - .030, y_top_ - .006, v[:, 1]), key, frames=50, stiff=14, bend=1.2, mass=.35, damp=6, collide_dist=.003, thickness=.003, grow=grow)
    return hv, hf, g, np.repeat(a[None], nr, 0)


def hem(a):
    """How much shorter the rags are at angle a (0 = front, + = left side)."""
    a = math.degrees((a + math.pi) % (2 * math.pi) - math.pi)
    return float(np.interp(a, [-180, -150, -120, -95, -70, -48, -25, 0, 18, 45, 80, 110, 140, 180], [.0, .045, .015, .085, .060, .100, .030, .010, .062, .085, .070, .020, .060, .0]))


def rag_weights(G, A_, keep_hip=.045):
    v, a = G.reshape(-1, 3), np.abs((A_.ravel() + math.pi) % (2 * math.pi) - math.pi) / math.pi
    side = smoothstep(-.035, .035, v[:, 0])
    Bk = smoothstep(.36, .64, a)
    y = v[:, 1]
    top = J['thighL'][1] + .02
    hip = smoothstep(top - keep_hip, top + .035, y)
    mid = rig.J['ragFL2'][1]
    low = 1 - smoothstep(mid - .035, mid + .045, y)
    w = {'hips': hip}
    for tag, k in (('F', 1 - Bk), ('B', Bk)):
        for s, m in (('L', side), ('R', 1 - side)):
            w[f'rag{tag}{s}1'] = k * m * (1 - hip) * (1 - low)
            w[f'rag{tag}{s}2'] = k * m * (1 - hip) * low
    return rig.mix(len(v), **w)


HIGH, GRID = [(loin_v, lf)], {}
for nm, args in (('skirt', (-math.pi, math.pi, 34, 8, Y_ROPE + .012, Y_HEM, .045, True, 'c', 0.0, .05)), ('over', (.15, 2.35, 13, 6, Y_ROPE + .014, Y_HEM + .075, .050, False, 'a', .007))):
    hv, hf, G, A_ = skirt(nm, *args)
    HIGH.append((hv, hf))
    GRID[nm] = G
    p = add(nm, 'cloth_rags', G, rag_weights(G, A_), wrap=args[7], kind=nm)
    n_ = np.einsum('ij,ij->i', p.nrm, norm((p.pos - hip_c) * [1, 0, 1])).mean()
    if n_ < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm

# shawl: an old sack over the hunched back and both shoulders, open at the breastbone
NCK = lerp(J['neck'], J['chest'], .12)
nr, nc = 8, 30
a = np.radians(np.linspace(-52, -322, nc))                          # from the right front round the back to the left front
G = np.zeros((nr, nc, 3))
long_ = np.interp(np.linspace(0, 1, nc), [0, .10, .25, .42, .60, .78, .92, 1], [.050, .070, .095, .165, .200, .205, .190, .120])
for c in range(nc):
    d = V(math.sin(a[c]), 0, math.cos(a[c]))
    r0 = np.interp(abs((a[c] + math.pi)), [0, 1.2, 2.3], [.050, .060, .054])
    for r in range(nr):
        t = r / (nr - 1)
        q = NCK + d * (r0 + long_[c] * t) * V(1.18, 1, 1)
        base_y = SKIN.bvh.ray_cast((q[0], 1.4, q[2]), (0, -1, 0))[0]
        y = max(base_y[1] if base_y is not None and base_y[1] < J['head'][1] - .02 else -9, NCK[1] - .12 * t) + .014
        G[r, c] = V(q[0], min(y, NCK[1] + .045), q[2])
G = smooth_grid(G, 2, .5)
pin_v = lambda v: 1 - smoothstep(.004, .016, nearest(v, catmull(G[0], 120))[1][:, 0])
sh_v, sh_f, G = cloth('shawl', G, False, pin_v, 'e', frames=60, grow=.10, stiff=12, bend=.35, mass=.35, damp=6, collide_dist=.003, thickness=.003)
w = soft(rig.transfer(G.reshape(-1, 3), mid_v, skin_f, w_mid), grid_faces(nc, nr), 8)
w = w / w.sum(1, keepdims=True)
HIGH.append((sh_v, sh_f))
p = add('shawl', 'cloth_rags', G, w, kind='shawl')
if (p.nrm[:, 1].mean()) < 0:
    p.tris, p.nrm = p.tris[:, ::-1], -p.nrm


def on_trunk(a_, y, gap):
    d = V(math.sin(a_), 0, math.cos(a_))
    o = hip_c + V(0, y, 0)
    return TRUNK.out(o, d) + d * gap


# rope round the hips and cord of the shawl
CLOTH = Surface(np.concatenate([HIGH[1][0], HIGH[2][0]]), np.concatenate([HIGH[1][1], HIGH[2][1] + len(HIGH[1][0])]))
loop = []
for x in np.linspace(0, 2 * math.pi, 28, endpoint=False):
    o_, d = hip_c + V(0, Y_ROPE - .004 + .005 * math.sin(x * 2 + .6), 0), V(math.sin(x), 0, math.cos(x))
    loop.append(CLOTH.out(o_, d) + d * .0025)
loop = np.array(loop)
for _ in range(3):
    loop = loop * .5 + (np.roll(loop, 1, 0) + np.roll(loop, -1, 0)) * .25


def rope(name, path, r, seg, w, closed=False):
    path = np.asarray(path)
    if closed:
        path = np.concatenate([path, path[:1]])
    tg = norm(np.gradient(path, axis=0))
    if closed:
        tg[0] = tg[-1] = norm(path[1] - path[-2])
    c = path.mean(0)
    G = []
    for q, t in zip(path, tg):
        u = norm((q - c) - np.dot(q - c, t) * t)
        s_ = np.cross(t, u)
        G.append([q + (u * math.cos(x) + s_ * math.sin(x)) * r for x in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
    G = np.array(G)
    return add(name, 'cloth_rags', G, w(G.reshape(-1, 3)) if callable(w) else w, wrap=True, kind='rope')


body_w = lambda q: rig.transfer(q, mid_v, skin_f, w_mid)
rope('belt', loop, .0068, 5, 'hips', True)
kn = loop[3] + V(.002, 0, .004)
rope('knot', catmull([kn + V(-.010, .006, -.002), kn + V(0, .009, .008), kn + V(.010, 0, .006), kn + V(.002, -.009, .008), kn + V(-.010, -.004, .002)], 7), .0060, 5, 'hips')
for i, (dx, L) in enumerate(((-.006, .085), (.010, .060))):
    q = [kn + V(dx * .4, -.004, .004), kn + V(dx, -L * .35, .012), kn + V(dx * 1.4, -L * .7, .010), kn + V(dx * 1.2, -L, .009)]
    end = rope(f'end{i}', catmull(q, 5), .0045, 5, lambda v: rig.mix(len(v), hips=smoothstep(kn[1] - .05, kn[1], v[:, 1]) + .001, ragFL1=1 - smoothstep(kn[1] - .05, kn[1], v[:, 1])))
c0, c1 = G[3, 1], G[2, -2]
cord = np.array([SKIN.out(lerp(c0, c1, t) * [1, 1, 0] + V(0, -.018 * math.sin(math.pi * t), J['chest'][2]), V(0, .15, 1)) + V(0, 0, .0045) for t in np.linspace(0, 1, 9)])
rope('cord', np.concatenate([[c0], cord[1:-1], [c1]]), .0036, 4, body_w)
for nm, s_, a_, b_, t0, t1 in (('armwrap', 'L', 'foreArm', 'hand', .30, .70), ('legwrap', 'R', 'shin', 'foot', .34, .72)):      # strips wound round a forearm and a shin
    A0, B0 = J[a_ + s_], J[b_ + s_]
    d = norm(B0 - A0)
    u = norm(np.cross(d, V(0, 0, 1)))
    w_ = np.cross(d, u)
    G = np.array([[SKIN.out(lerp(A0, B0, t0 + (t1 - t0) * r / 4 + .018 * math.sin(x + r)), u * math.cos(x) + w_ * math.sin(x), far=.06) + (u * math.cos(x) + w_ * math.sin(x)) * (.0046 + .0014 * (r % 2))
                   for x in np.linspace(0, 2 * math.pi, 10, endpoint=False)] for r in range(5)])
    add(nm, 'cloth_rags', G, body_w(G.reshape(-1, 3)), wrap=True, kind='bandage')

# hood: the same kind of sack, pulled over the head like a cowl (second set of rags)
SK_HEAD = bent[bfv][M_HEAD[bfv] > .9]
HTOP, HMID = SK_HEAD[np.argmax(SK_HEAD[:, 1])], (SK_HEAD.max(0) + SK_HEAD.min(0)) / 2 + V(0, .012, -.012)
G = np.zeros((nr, nc, 3))
a_h = np.radians(np.linspace(-41, -319, nc))
for c in range(nc):
    d = V(math.sin(a_h[c]), 0, math.cos(a_h[c]))
    front = 1 - smoothstep(.72, 1.35, abs(((a_h[c] + 2 * math.pi) + math.pi) % (2 * math.pi) - math.pi))                 # near the opening the edge stands forward like a brow
    for r in range(nr):
        if r < 4:
            el = math.radians((88.6, 52, 14, -26)[r])
            u = d * math.cos(el) + V(0, math.sin(el), 0)
            q = SKIN.out(HMID, u, .35)
            G[r, c] = q + u * (.016 + .010 * (r > 0)) + V(0, .006, .034 * front * (r in (1, 2)) + .015 * front * (r == 3))
        else:
            t = (r - 3.4) / (nr - 1 - 3.4)
            q = NCK + d * (np.interp(abs(a_h[c] + math.pi), [0, 1.2, 2.4], [.054, .062, .066]) + (.045 + .5 * long_[c]) * t) * V(1.18, 1, 1)
            base_y = SKIN.bvh.ray_cast((q[0], NCK[1] + .03, q[2]), (0, -1, 0))[0]
            G[r, c] = V(q[0], min(max(base_y[1] if base_y is not None else -9, NCK[1] - .13 * t) + .016, NCK[1] + .030), q[2])
G = smooth_grid(G, 1, .5)
pin_h = lambda v: 1 - smoothstep(.012, .040, nearest(v, np.concatenate([catmull(G[0], 60), catmull(G[1], 120)]))[1][:, 0])
hd_v, hd_f, G = cloth('hood', G, False, pin_h, 'h2', frames=55, grow=.07, stiff=14, bend=.6, mass=.3, damp=7, collide_dist=.007, thickness=.004)
w = soft(rig.transfer(G.reshape(-1, 3), mid_v, skin_f, w_mid), grid_faces(nc, nr), 6)
p = add('hood', 'cloth_rags', G, w / w.sum(1, keepdims=True), kind='shawl')
if np.einsum('ij,ij', p.nrm, p.pos - HMID) < 0:
    p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
HOOD = parts.pop('hood')                                       # wears the picture of the shawl, takes no place in the atlas

# trophies: snuffed candle stubs on a string at the left hip, on the joint the game lets swing
LP = P['lanternPivot'].copy()
hook_at = CLOTH.out(hip_c + V(0, Y_ROPE - .004, 0), norm(V(1, 0, .55)))
rig.J['lanternPivot'] = rig.J['lanternPivot'] + (rig.to_bind('hips', rig.to_rest('hips', hook_at + V(.010, -.004, .004))) - rig.J['lanternPivot'])
rig._place()
ro, q0 = np.random.default_rng(8), rig.J['lanternPivot']
for i, (dx, dz, y_, L, r) in enumerate(((.004, .012, -.030, .046, .0115), (.012, -.010, -.052, .034, .0125), (.002, .001, -.082, .028, .0100))):
    c = q0 + V(dx, y_, dz)
    tilt = V(ro.normal(0, .16), -1, ro.normal(0, .16))
    G = tube([c, c + tilt * .0005, c + tilt * .006, c + tilt * L * .5, c + tilt * L, c + tilt * (L + .001)], np.array([r * .35, r * .82, r * 1.06, r * .96, r * 1.03, r * .2]), 8, up=(0, 0, 1))
    G[1:5] += ro.normal(0, .0006, (4, 8, 3))
    add(f'stub{i}', 'metal_hook', G, 'lanternPivot', wrap=True, kind='wax')
    add(f'wick{i}', 'metal_hook', tube([q0 + V(0, -.002, 0), c + V(0, .010, 0), c - V(0, .004, 0)], .0013, 3), 'lanternPivot', wrap=True, kind='wick')
if GEO and 'shape' in sys.argv:
    u_, inv_ = np.unique(hi_f, return_inverse=True)
    its = [dict(v=hi_v[u_], f=inv_.reshape(-1, 4), color=(.62, .62, .62), rough=.6)]
    KC = dict(wax=(.6, .55, .42), rope=(.42, .36, .27), loin=(.16, .14, .13), skirt=(.22, .19, .17), over=(.3, .26, .22), shawl=(.24, .21, .19), claw=(.12, .11, .11), tooth=(.4, .38, .33), eye=(.3, .6, .9), wood=(.35, .25, .17), binding=(.3, .27, .22), iron=(.3, .3, .32), cup=(.38, .36, .34))
    if 'hood' in sys.argv:
        parts.pop('shawl'), parts.pop('cord')
        parts['hood'] = HOOD
    its += [dict(v=p.pos, f=p.tris, nrm=p.nrm, color=KC.get(p.kind, (.2, .17, .15)), rough=.85) for p in parts.values()] if 'bare' not in sys.argv else []
    if 'fine' in sys.argv:
        its = [i for i in its if i.get('rough') != .85] + [dict(v=v_, f=f_, color=(.24, .21, .19), rough=.9) for v_, f_ in HIGH] + [dict(v=p.pos, f=p.tris, color=KC.get(p.kind, (.2, .17, .15)), rough=.8) for p in parts.values() if p.kind not in ('skirt', 'over', 'shawl', 'loin')]
    F = body.joint('l-eye') * [0, 1, 1]
    H1 = body.joint('l-hand')
    CU = {'front': ('front', .64), 'side': ('side', .64), 'qb': ('qb', .64), 'face': (([F[0] + .12, F[1], F[2] + .75], [0, F[1] - .02, F[2] - .03], 20), 1), 'chest': (([.35, .85, 1.1], [0, .72, 0], 24), 1),
          'faceS': (([F[0] + .7, F[1] + .1, F[2] + .1], [0, F[1] - .02, F[2] - .05], 24), 1), 'handR': ((H1 * [-1, 1, 1] + V(.1, .05, .45), H1 * [-1, 1, 1] + V(-.02, -.05, .02), 26), 1), 'hR1': ((H1 * [-1, 1, 1] + V(.45, .1, .1), H1 * [-1, 1, 1] + V(.0, -.05, .03), 26), 1), 'hR2': ((H1 * [-1, 1, 1] + V(-.35, -.1, .3), H1 * [-1, 1, 1] + V(.0, -.05, .03), 26), 1), 'hR3': ((H1 * [-1, 1, 1] + V(.15, -.42, .1), H1 * [-1, 1, 1] + V(.0, -.05, .03), 26), 1), 'hand': ((H1 + V(.35, .25, -.05), H1 + V(.02, -.05, .02), 26), 1), 'back': ('back', .64)}
    names = [n for n in CU if n in sys.argv] or list(CU)
    if 'scream' in sys.argv:
        for k in range(HI):
            DELTA = {n: cages[k].linear(d) for n, d in DELTA.items()}
        its[0]['v'] = (hi_v + DELTA['mouthOpen'] + DELTA['blink'] )[u_]
    Wi = Image.new('RGB', (500 * min(4, len(names)), 700 * -(-len(names) // 4)))
    for k, n in enumerate(names):
        render(its, TMP + f'g{k}.png', CU[n][0], (500, 700), 8, scale=CU[n][1])
        Wi.paste(Image.open(TMP + f'g{k}.png').convert('RGB'), (k % 4 * 500, k // 4 * 700))
    Wi.save(TMP + 'shape.jpg')
    sys.exit()

# ==== game meshes ====================================================================================================================
DL['_c'] = lv_c[1]                             # the upright, unposed place of every point travels along like a morph
skin_parts = [body_part('skin', 0, RATIO['skin'], detail), body_part('mouth', 1, RATIO['mouth'], lambda p: .7 * (1 - smoothstep(.004, .012, MOUTH_C[2] + .004 - p[:, 2]))),
              body_part('sockets', 2, RATIO['sockets'], None)]
del DL['_c']
for p in skin_parts:
    p.canon = p.morphs.pop('_c')
    p.kind = p.name
# skin below the shawl steps back, so that nothing pokes through the coarse game cloth
b_, sh_ = skin_parts[0], parts['shawl']
SHB = Surface(sh_.pos, sh_.tris)
for _ in range(2):
    n_, push = vertex_normals(b_.pos, b_.tris), np.zeros(len(b_.pos))
    for i in np.nonzero((b_.pos[:, 1] > J['chest'][1] - .10) & (np.abs(b_.pos[:, 0]) < .30))[0]:
        q = b_.pos[i] - n_[i] * .020
        hit = SHB.bvh.ray_cast(tuple(q), tuple(n_[i]), .045)
        if hit[0] is not None:
            push[i] = np.clip(.0075 - (hit[3] - .020), 0, .012)
    same = np.unique(np.round(b_.pos, 6), axis=0, return_inverse=True)[1].ravel()                   # both sides of a texture seam move alike
    top_ = np.zeros(same.max() + 1)
    np.maximum.at(top_, same, push)
    b_.pos = b_.pos - n_ * top_[same][:, None]
CLAW_UV, TOOTH_UV = (.325, .730, .055, .055), (.400, .730, .050, .055)
for p in claws + teeth:
    x, y, w, h = CLAW_UV if p.kind == 'claw' else TOOTH_UV
    p.uv = p.param * [w, h] + [x, y]
RAGS = [p for p in parts.values() if p.material == 'cloth_rags']
GEAR = [p for p in parts.values() if p.material == 'metal_hook']
for p in RAGS:
    p.kind = 'loin' if p.name == 'loin' else p.kind
pack_parts(RAGS, .004, {'loin': .55, 'belt': 1.0, 'cord': .8, 'knot': .8, 'shawl': 1.15, 'legwrap': 1.0})
pack_parts(GEAR, .005, {'cup': 1.0, 'stub0': 1.3, 'stub1': 1.3, 'stub2': 1.3, 'handle': .85})
HOOD.uv = parts['shawl'].uv.copy()
log('triangles', {p.name: len(p.tris) for p in skin_parts}, 'claws', sum(len(p.tris) for p in claws), 'teeth', sum(len(p.tris) for p in teeth), 'rags', {p.name: len(p.tris) for p in RAGS},
    'gear', sum(len(p.tris) for p in GEAR), 'eyes', 2 * len(parts['eyeL'].tris),
    'ALL', sum(len(p.tris) for p in skin_parts + list(parts.values())))



# ==== Speerwicht: the same sculpture on other bones ===========================================================================================
#            along the bone, across, absolute turn about X (degrees, + = forward)
LANKY = {'hips': (1.10, .92, -2), 'spine': (1.24, .90, -7), 'chest': (1.20, .92, -17), 'neck': (1.25, .85, -20), 'head': (.90, .88, -4), 'shoulder': (1.0, .95, -15),
         'upperArm': (1.12, .92, -9), 'foreArm': (1.12, .92, -9), 'hand': (.98, .98, -9), 'thigh': (1.40, .95, 0), 'shin': (1.42, .92, 0), 'foot': (1.0, 1.0, 0)}


def warp(LANKY=LANKY, rig_file='rig-wicht_speer.json'):
    """-> rig of the Speerwicht (or of another table) and the function that carries points, normals and morphs of the Fahlwicht over to it."""
    import copy
    keep, rig.body = rig.body, None
    r2 = copy.deepcopy(rig)
    rig.body = keep
    r2.src = json.load(open(os.path.join(TOOLS, rig_file)))
    names, par = list(rig.names), rig.parent
    child = {'hips': 'spine', 'spine': 'chest', 'chest': 'neck', 'neck': 'head', 'shoulderL': 'upperArmL', 'upperArmL': 'foreArmL', 'foreArmL': 'handL', 'thighL': 'shinL', 'shinL': 'footL',
             'shoulderR': 'upperArmR', 'upperArmR': 'foreArmR', 'foreArmR': 'handR', 'thighR': 'shinR', 'shinR': 'footR'}
    S, Q, N = {}, {}, {}
    for n in names:
        key = n[:-1] if n[-1] in 'LR' and n[:-1] in LANKY else n
        if key in LANKY:
            al, ac, deg = LANKY[key]
            d = norm(rig.J[child[n]] - rig.J[n]) if n in child else V(0, 1, 0)
            S[n], Q[n] = np.eye(3) * ac + (al - ac) * np.outer(d, d), rot_axis(V(1, 0, 0), math.radians(deg))
        elif par[n]:
            S[n], Q[n] = S[par[n]], Q[par[n]]
        else:
            S[n], Q[n] = np.eye(3), np.eye(3)
        N[n] = rig.J[n].copy() if not par[n] else N[par[n]] + Q[par[n]] @ S[par[n]] @ (rig.J[n] - rig.J[par[n]])
    dy = rig.J['footL'][1] - N['footL'][1]
    for n in names:
        if par[n]:
            N[n] = N[n] + V(0, dy, 0)
        r2.J[n], r2.R[n] = N[n], rig.R[n] @ Q[n].T
    M = np.stack([Q[n] @ S[n] for n in names])
    A0, A1 = np.stack([rig.J[n] for n in names]), np.stack([N[n] for n in names])
    r2.drop = 0.0
    r2._place()
    r2.drop = r2.J['footL'][1] - r2.P['footL'][1]
    r2._place()

    def carry(p):
        full = np.pad(p.w, ((0, 0), (0, len(names) - p.w.shape[1]))) if p.w.shape[1] < len(names) else p.w
        W = full.astype(float)
        W = W / W.sum(1, keepdims=True)
        X = np.einsum('ni,ijk->njk', W, M)
        t = W @ A1 - np.einsum('ni,ij->nj', W, np.einsum('ijk,ik->ij', M, A0))
        q = Part(p.name, p.material, np.einsum('njk,nk->nj', X, p.pos) + t, norm(np.einsum('njk,nk->nj', np.linalg.inv(X).transpose(0, 2, 1), p.nrm)), p.uv, p.tris, full,
                 {k: np.einsum('njk,nk->nj', X, d) for k, d in p.morphs.items()})
        q.kind = getattr(p, 'kind', p.name)
        return q
    return r2, carry


RIG2, CARRY = warp()
if ULTRA and 'full' not in sys.argv and 'schamane' not in sys.argv:             # same atlas and skeleton as the basic file: only the denser body, put in its place by realMaterials.js on the top tier
    out = next((x for x in sys.argv[1:] if x.endswith('.glb')), OUT)
    dense = Part.join('m_body', 'leather_ash', skin_parts + claws + teeth)
    write_glb(out, rig, [dense], {'leather_ash': dict(roughness=.8)})
    write_glb(beside(out), RIG2, [CARRY(dense)], {'leather_ash': dict(roughness=.8)})
    sys.exit()

def uv_metres(p):
    """Metres per unit of the UV layout, for the tiling detail of realMaterials.js."""
    a, b, c = (p.pos[p.tris[:, i]] for i in range(3))
    u, v, w = (p.uv[p.tris[:, i]] for i in range(3))
    s3, s2 = np.linalg.norm(np.cross(b - a, c - a), axis=1).sum(), np.abs((v - u)[:, 0] * (w - u)[:, 1] - (v - u)[:, 1] * (w - u)[:, 0]).sum()
    return round(float(math.sqrt(s3 / s2)), 4)


if 'schamane' in sys.argv:
    import foe_schamane
    foe_schamane.build(globals())
    sys.exit()


# ==== bakes ==========================================================================================================================
BS, RS, GS = (1024, 1024, 512) if FAST else (2048, 2048 if ULTRA else 1024, 1024)
joined = lambda ps: Part.join('x', '', ps)
sj, rj, gj = joined(skin_parts), joined(RAGS), joined(GEAR)


def mask_of(ps, size, grow=.4):
    q = joined(ps)
    return rasterize(q.uv, q.tris, size, np.zeros((len(q.pos), 1)), grow=grow)[1]


def bake_skin():
    n = bake(skin_parts[:2], (hi_v, hi_f), BS, ao=False, extrusion=.007, ray=.016)['normal']
    cl = joined([p for p in claws + teeth])
    a = bake(skin_parts, None, BS // 2, normal=False, ao_samples=48, ao_dist=.11, occluders=[(rj.pos, rj.tris), (cl.pos, cl.tris)])['ao']
    br_ = joined([p for p in RAGS if p.name not in ('shawl', 'cord')])                             # not every one of them wears the shawl: only a hint of its shade stays
    b_ = bake(skin_parts, None, BS // 2, normal=False, ao_samples=48, ao_dist=.11, occluders=[(br_.pos, br_.tris), (cl.pos, cl.tris)])['ao']
    return {'n': n, 'ao': a * .15 + b_ * .85}


def bake_rags():
    n = np.zeros((RS, RS, 3), np.float32) + np.array([.5, .5, 1], np.float32)
    for k_n, hi in zip(('loin', 'skirt', 'over', 'shawl'), HIGH):
        ps = [parts[k_n]]
        b_ = bake(ps, hi, RS, ao=False, extrusion=.010, ray=.022)['normal']
        m = mask_of(ps, RS)
        n[m] = b_[m]
    a = bake(RAGS, None, RS, normal=False, ao_samples=32, ao_dist=.09, occluders=[(sj.pos, sj.tris), (gj.pos, gj.tris)])['ao']
    return {'n': n, 'ao': a}


bs = cached(f'wicht_bake_skin{BS}', [sj.pos, sj.uv, sj.nrm, hi_v[::97], rj.pos, 2], bake_skin)
br = cached(f'wicht_bake_rags{RS}', [rj.pos, rj.uv, rj.nrm, HIGH[1][0], HIGH[3][0], 1], bake_rags)
bg = cached(f'wicht_bake_gear{GS}', [gj.pos, gj.uv, 1], lambda: {'ao': bake(GEAR, None, GS, normal=False, ao_samples=24, ao_dist=.06)['ao']})
up2 = lambda a, n: np.asarray(Image.fromarray(np.clip(a, 0, 1).astype(np.float32)).resize((n, n), Image.BICUBIC))


# ==== textures ========================================================================================================================
def worley(p, seed=0, nrm=None):
    """Cells of broken clinker: distance to the nearest crack (in cell sizes) and a random number per cell."""
    i0 = np.floor(p).astype(np.int64)
    f1, f2, idn = np.full(len(p), 9., np.float32), np.full(len(p), 9., np.float32), np.zeros(len(p), np.float32)
    c1 = np.zeros((len(p), 3), np.float32)
    c2 = np.zeros((len(p), 3), np.float32)

    def h(q, k):
        n = (q[:, 0] * 374761393 + q[:, 1] * 668265263 + q[:, 2] * 2147483647 + (seed * 31 + k) * 1274126177) & 0xffffffff
        n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
        return ((n ^ (n >> 16)) & 0xffff) / 65535.0
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                q = i0 + [a, b, c]
                pt = (q + .5 + (np.stack([h(q, 0), h(q, 1), h(q, 2)], 1) - .5) * .74).astype(np.float32)
                d = np.sqrt(((pt - p) ** 2).sum(1)).astype(np.float32)
                near = d < f1
                f2 = np.where(near, f1, np.minimum(f2, d))
                c2 = np.where(near[:, None], c1, np.where((d <= f2)[:, None], pt, c2))
                c1 = np.where(near[:, None], pt, c1)
                idn = np.where(near, h(q, 5), idn)
                f1 = np.where(near, d, f1)
    edge = ((f2 ** 2 - f1 ** 2) / (2 * np.maximum(np.linalg.norm(c2 - c1, axis=1), 1e-3)))       # true distance to the border of the cell
    if nrm is not None:                                                    # measured along the skin: a border that runs parallel to the skin is no crack
        s_ = ((c2 - c1) * nrm).sum(1) / np.maximum(np.linalg.norm(c2 - c1, axis=1), 1e-3)
        edge = edge / np.sqrt(np.clip(1 - s_ ** 2, .02, 1)) * (1 + 3 * smoothstep(.80, .97, np.abs(s_)))
    return edge.astype(np.float32), idn.astype(np.float32), smoothstep(.14, .32, f1 + edge)                      # the last one is 0 inside tiny cells


def triplanar(tex, p, n, tile, sharp=6):
    w = np.abs(n) ** sharp
    w = w / np.maximum(w.sum(1, keepdims=True), 1e-6)
    out = 0
    for k, (a, b) in enumerate(((2, 1), (0, 2), (0, 1))):
        out = out + sample(tex, p[:, a] / tile + k * .37, -p[:, b] / tile + k * .61) * w[:, k:k + 1]
    return out


def metres_per_texel(p, M):
    dx = np.linalg.norm(np.roll(p, -1, 1) - np.roll(p, 1, 1), axis=-1) / 2
    dy = np.linalg.norm(np.roll(p, -1, 0) - np.roll(p, 1, 0), axis=-1) / 2
    ok = M & np.roll(M, 1, 0) & np.roll(M, -1, 0) & np.roll(M, 1, 1) & np.roll(M, -1, 1)
    t = np.sqrt(np.where(ok, dx, 1e-3) * np.where(ok, dy, 1e-3))
    return np.clip(blur(push_pull(t[..., None], ok)[..., 0], 4), 5e-5, 1e-2)


def paint_skin(size, nbase, ao):
    """Ash baked hard and cracked: pale crust plates, soot on hands, feet, mouth and crown, light in the deepest cracks only."""
    A, M, Zn = np.zeros((size, size, 9), np.float32), np.zeros((size, size), bool), np.zeros((size, size), np.int8)
    for k, p in enumerate(skin_parts):
        a_, m = rasterize(p.uv, p.tris, size, np.c_[p.pos, p.nrm, p.canon], grow=1.2)
        A[m], M[m], Zn[m] = a_[m], True, k + 1
    sel = M
    p, n, c = A[sel][:, :3], A[sel][:, 3:6], A[sel][:, 6:9]
    zone, occ = Zn[sel], ao[sel]
    x, y, z = c.T
    ax = np.abs(x)
    ph = lambda f: np.asarray(Image.open(PACKS + '/textures/skin_' + f).convert('RGB').resize((size, size), Image.LANCZOS), np.float32) / 255
    fine = 0
    for f, w in (('old_caucasian_male_bare.jpg', .7), ('middleage_caucasian_male_bare.jpg', .3)):
        l = luminance(ph(f))
        fine = fine + w * np.clip(l / (blur(l, size / 70) + .05) - 1, -.35, .35)                       # wrinkles, veins and pores of the photographs without their colour
    fine = fine[sel]
    q = c.astype(np.float32)
    n1, n2, n3 = fbm(q * 13, 4, 3), fbm(q * 48, 4, 7), fbm(q * 260, 3, 9)
    E_ = (JC('l-eye') + JC('r-eye')) / 2
    head = smoothstep(E_[1] - 2.6 * U_, E_[1] - 1.9 * U_, y) * (ax < .12)
    # where the soot sits
    arm = np.zeros(len(c))
    for s_, sg in (('l', 1), ('r', -1)):
        a0, a1, a2 = JC(f'{s_}-elbow'), JC(f'{s_}-hand'), cb.bone(f'finger3-3.{s_.upper()}')[1]
        d = norm(a2 - a0)
        t = ((c - a0) @ d) / np.linalg.norm(a2 - a0)
        arm = np.maximum(arm, np.where((x * sg > .16), smoothstep(.10, .86, t + (n1 - .5) * .55), 0))
    ank = JC('l-ankle')[1]
    leg = (1 - smoothstep(ank - .015, JC('l-knee')[1] - .015, y + (n1 - .5) * .14)) * (y < .4)
    mth = np.exp(-(((ax / (.72 * U_)) ** 2 + ((y - E_[1] + 1.42 * U_) / (.40 * U_)) ** 2))) * head * smoothstep(-.3 * U_, .2 * U_, z - E_[2])
    breath = np.exp(-(ax / (.42 * U_)) ** 2) * smoothstep(E_[1] - 1.55 * U_, E_[1] - 1.0 * U_, y) * (1 - smoothstep(E_[1] - 1.0 * U_, E_[1] - .75 * U_, y)) * head
    sock = np.exp(-((np.hypot((ax - U_ / 2) / (.40 * U_), (y - E_[1] - .03 * U_) / (.33 * U_))) ** 4)) * head * smoothstep(-.8 * U_, -.2 * U_, z - E_[2])
    tears = np.exp(-((ax - .50 * U_ - (n1 - .5) * .010) / (.10 * U_)) ** 2) * (1 - smoothstep(E_[1] - .3 * U_, E_[1] - .15 * U_, y)) * smoothstep(E_[1] - 1.5 * U_, E_[1] - .5 * U_, y) * head * (z > E_[2] - .8 * U_)
    crown = smoothstep(E_[1] + .85 * U_, E_[1] + 1.75 * U_, y + (n1 - .5) * .05 + (E_[2] - z) * .10) * head
    soot = np.clip(1.05 * arm ** 1.3 + .95 * leg ** 1.4 + .85 * mth + .5 * breath + 1.0 * sock + .55 * tears + .62 * crown + .34 * smoothstep(.60, .80, n1) * (.4 + n2), 0, 1)
    cav = np.clip(1 - occ, 0, 1)
    soot = np.clip(soot + smoothstep(.25, .75, cav) * .55, 0, 1)
    # cracks: big plates, small plates, hair cracks
    warp = np.stack([fbm(q * 42 + k * 9, 3, 20 + k) - .5 for k in range(3)], 1) * .0085 + np.stack([fbm(q * 170 + k * 5, 2, 30 + k) - .5 for k in range(3)], 1) * .0014
    big, id1, whole1 = worley((q + warp) / .0270, 1, n)
    big = big * .0270
    sml, id2, _ = worley((q + warp * .7) / .0105, 3, n)
    sml = sml * .0105
    face = head * smoothstep(E_[2] - 1.3 * U_, E_[2] - .6 * U_, z) * (1 - smoothstep(E_[1] + .5 * U_, E_[1] + .9 * U_, y))
    crust = np.clip(smoothstep(.40, .60, fbm(q * 10 + 40, 3, 11)) * 1.0 + .12 + .42 * (1 - head) * smoothstep(.35, .50, y) + .35 * crown - .55 * mth - .3 * sock - .25 * face, 0, 1)      # how strongly the ash is baked to plates here
    open_ = smoothstep(.38, .62, fbm(q * 31 + 21, 3, 19))                                  # a crack gapes in places and is a hair line in others
    wd = (.00026 + .00125 * open_ * crust * (.6 + .8 * n2)) * (1 - .35 * head) * whole1
    tex_ = metres_per_texel(A[..., :3], M)[sel]                                           # coarse texels get softer cracks instead of jagged ones
    k1 = (1 - smoothstep(wd * .6, wd * 1.5 + .00012 + .9 * np.minimum(tex_, .0007), big)) * smoothstep(.16, .55, crust)
    part = smoothstep(.44, .66, fbm(q * 24 + 7, 3, 13)) * crust
    k2 = (1 - smoothstep(.00015, .00060, sml)) * part
    grd = triplanar(DRY, q, n, .26)[:, 0]
    k3 = np.clip(-grd * 2.6 - .12, 0, 1) * (.25 + .60 * crust)
    lip = np.exp(-((big - wd * 2.2 - .0003) / .0011) ** 2) * smoothstep(.2, .6, crust) * (.4 + .6 * open_) + .4 * np.exp(-((sml - .0011) / .0005) ** 2) * part         # edges of the plates curl up
    # colour
    ash = np.array([.435, .432, .430])                                                             # the game's ash shader brightens it again
    col = ash * (1 + (n1 - .5) * .26 + (n2 - .5) * .22 + (n3 - .5) * .20)[:, None]
    col *= (1 + fine * .95)[:, None]
    col *= (1 + (id1 - .5) * .17 * crust + (id2 - .5) * .13 * part)[:, None]
    col *= 1 + (fbm(q * 21 + 3, 3, 15) - .5)[:, None] * np.array([.07, .02, -.06])                                       # warmer and colder ash
    col = lerp(col, np.array([.415, .400, .395]), (smoothstep(.55, .75, fbm(q * 30 + 11, 3, 17)) * .45)[:, None])
    col = lerp(col, np.array([.68, .68, .675]), np.clip(lip * .46 * (1 - soot * .6), 0, 1)[:, None])
    sc = np.array([.088, .082, .082]) * (1 + (n2 - .5) * .9 + fine * 1.0 + (n3 - .5) * .5)[:, None]
    sk = np.clip(soot * 1.12 - .10 * (n3 - .5) - lip * .28 * soot, 0, .97)
    col = lerp(col, sc, (sk ** 1.15)[:, None])
    wornk = np.clip(smoothstep(.55, .95, occ) * lip * .5 + smoothstep(.66, .82, n2) * .30, 0, 1) * soot
    col = lerp(col, np.array([.33, .32, .315]), (wornk * .7)[:, None])
    dk = np.clip(k1 * (.52 + .42 * open_) + (1 - k1) * np.maximum(k2 * .55, k3 * .42), 0, .94)
    stainc = np.exp(-(big / .0032) ** 2) * smoothstep(.3, .7, crust) * open_                # soot rubbed into the plates along the cracks
    col *= (1 - .30 * stainc)[:, None]
    col = lerp(col, np.array([.045, .042, .044]), dk[:, None])
    lb = smoothstep(.0035, 0, big) * smoothstep(.4, .8, crust) * (.35 + .65 * open_) * (1 - k1)                # heat once burnt the borders of the plates rusty
    col = lerp(col, col * np.array([1.05, .80, .64]), (lb * .55)[:, None])
    col *= (1 - .74 * smoothstep(.06, .58, cav))[:, None] * lerp(np.ones(3), np.array([.92, .97, 1.04]), np.clip(cav, 0, 1)[:, None])
    # height (metres): plates, cracks, wrinkles
    bev = (1 - np.exp(-np.maximum(big - wd, 0) / .0022)) * crust                             # plates sink towards their borders
    h = -k1 * (.0009 + .0022 * open_) - k2 * .00055 - k3 * .00026 + lip * .00050 + bev * .0011 + (id1 - .5) * .0011 * crust * smoothstep(0, .003, big) + (id2 - .5) * .00035 * part + (n3 - .5) * .00034 + (n2 - .5) * .0011 + fine * .0010
    rough = np.clip(.90 - .16 * soot + (n2 - .5) * .10 - .10 * lip, .35, 1)
    # cold light: only the bottom of the deepest cracks, mostly at the breast, the throat, the spine and the temples
    J_ = JC('l-clavicle')
    core = (1 - smoothstep(wd * .45, wd * 1.15, big)) * smoothstep(.45, .75, crust) * smoothstep(.45, .85, open_)
    zone_ = np.clip(1.0 * np.exp(-((np.linalg.norm((c - (J_ * [0, 1, 1] + V(0, -.085, 0))) / [.10, .12, .12], axis=1)) ** 2)) + .75 * np.exp(-(ax / .035) ** 2) * (n[:, 2] < 0) * (y > JC('spine-4')[1])
                    + .55 * crown + .28 * arm * (1 - arm) * 4 + .30 * smoothstep(.55, .7, n1), 0, 1)
    glow = 1.0 * core * zone_ * smoothstep(.38, .58, fbm(q * 17 + 90, 3, 23))
    seep = np.exp(-(big / .0030) ** 2) * smoothstep(.45, .75, crust) * smoothstep(.45, .85, open_) * zone_ * smoothstep(.38, .58, fbm(q * 17 + 90, 3, 23))      # what falls on the walls and lips of the crack
    glow += .26 * seep * (.6 + .8 * n2)
    for s_ in 'lr':                                                                        # a breath of light from the eyes on the rims of the sockets
        glow += .085 * np.exp(-(np.linalg.norm(c - JC(s_ + '-eye'), axis=1) / (.36 * U_)) ** 4) * (.6 + .8 * n2)
    # the inside of the mouth: soot, and far back the same cold light
    mo = zone == 2
    deep = np.clip((MOUTH_C[2] - p[:, 2]) / .055, 0, 1.4)
    if mo.any():
        col[mo] = (np.array([.105, .085, .085]) * (1 - .75 * deep[:, None]) * (1 + (n2[:, None] - .5) * .8) + .012)[mo]
        rough[mo], h[mo] = (.10 + .22 * n3)[mo], ((n2 - .5) * .0020)[mo]
        glow[mo] = (smoothstep(1.0, 1.38, deep) * (.25 + 1.0 * n2) * .26)[mo]
    wet = np.clip(np.exp(-(((ax / (.60 * U_)) ** 2 + ((y - E_[1] + 1.40 * U_) / (.12 * U_)) ** 2))) * head * smoothstep(-.3 * U_, .2 * U_, z - E_[2]) * 1.3, 0, 1) * ~mo             # black wet lips
    rough = lerp(rough, .13 + .25 * n3, wet * smoothstep(.30, .55, n2 + .2 * wet))
    col = lerp(col, np.array([.040, .030, .032]), (wet * .80)[:, None])
    so = zone == 3
    col[so], rough[so], h[so], glow[so] = (.018, .017, .020), .8, 0, 0
    grid = lambda a, ch=1: (lambda o: (o.__setitem__(sel, np.asarray(a, np.float32).reshape(len(p), -1)), o)[1])(np.zeros((size, size, ch), np.float32))
    C, H, R_, G_ = push_pull(grid(np.clip(col, 0, 1), 3), M), push_pull(grid(h), M)[..., 0], grid(rough)[..., 0], grid(glow)[..., 0]
    nor = blend_normals(nbase, height_to_normal(H, metres_per_texel(A[..., :3], M)))
    # claws and teeth
    yy, xx = np.mgrid[0:size, 0:size]
    for (x0, y0, w, h_), kind in ((CLAW_UV, 'claw'), (TOOTH_UV, 'tooth')):
        i0, i1, j0, j1 = int((y0 - .004) * size), int((y0 + h_ + .004) * size), int((x0 - .004) * size), int((x0 + w + .004) * size)
        u, v = (xx[i0:i1, j0:j1] / size - x0) / w, (yy[i0:i1, j0:j1] / size - y0) / h_
        g1 = fbm(np.stack([u * 14, v * 2.5, u * 0], -1).reshape(-1, 3), 4, 51).reshape(u.shape)
        g2 = fbm(np.stack([u * 9, v * 9, u * 0], -1).reshape(-1, 3), 4, 53).reshape(u.shape)
        if kind == 'claw':
            t = lerp(np.array([.070, .062, .060]), np.array([.30, .275, .245]), (smoothstep(.25, 1.0, v + (g2 - .5) * .7) * .75)[..., None]) * (.65 + .7 * g1)[..., None]
            r_ = .42 + .25 * g2
        else:
            t = lerp(np.array([.085, .070, .060]), np.array([.40, .365, .30]), (smoothstep(.0, .8, v) * .9)[..., None]) * (.55 + .85 * g2)[..., None]
            r_ = .40 + .25 * g1
        C[i0:i1, j0:j1], R_[i0:i1, j0:j1], M[i0:i1, j0:j1] = t, r_, True
        nor[i0:i1, j0:j1] = height_to_normal(g1.astype(np.float32) * .0010, w * .25 / (j1 - j0))
        ao[i0:i1, j0:j1] = .9
    T_ = metres_per_texel(A[..., :3], M)
    few = blur(smoothstep(3.2, 5.5, T_ / np.median(T_[M])).astype(np.float32), 3)[..., None]             # soften where the layout gives few texels (tip of the nose)
    C = push_pull(C, M)
    C = lerp(C, np.stack([blur(C[..., k_], size / 340) for k_ in range(3)], -1), few)
    nor = lerp(nor, np.array([.5, .5, 1], np.float32), few * .5)
    orm = push_pull(np.stack([ao, np.clip(R_, .05, 1), np.zeros_like(R_)], -1), M)
    halo = np.clip(G_ + blur(G_, size / 800) * .35 + blur(G_, size / 260) * .16, 0, 1)
    em = halo[..., None] * lerp(np.array([.16, .42, .90]), np.array([.62, .86, 1.0]), np.clip(G_ * 1.2, 0, 1)[..., None])
    return C, nor, orm, em.astype(np.float32)


_g = luminance(Textile('dry_ground_01').diff)
DRY = (_g / (blur(_g, 14) + .02) - 1)[..., None].astype(np.float32)            # only the cracks of the scanned dry ground
SACK = Textile('hessian_230', .19)
WOOD = Textile('rough_wood', .55)


def threads(axis):
    """Threads per tile of the scanned sacking (strongest frequency)."""
    l = luminance(SACK.diff)
    f = np.abs(np.fft.rfft(l - l.mean(axis, keepdims=True), axis=axis)).mean(1 - axis)
    return int(np.argmax(f[20:200]) + 20)


NU, NV = threads(1), threads(0)
log('threads per tile', NU, NV)


def attr_maps(plist, size):
    A, M, K = np.zeros((size, size, 13), np.float32), np.zeros((size, size), bool), np.full((size, size), -1, np.int16)
    for i, p in enumerate(plist):
        prm = getattr(p, 'param', None)
        prm = np.zeros((len(p.pos), 2)) if prm is None or len(prm) != len(p.pos) else prm
        hem_ = (1 - prm[:, 1]) * np.ptp(p.metric[:, 1])
        a_, m = rasterize(p.uv, p.tris, size, np.c_[p.pos, p.nrm, prm, p.metric - p.metric.min(0), 1 / (p.texels * size), hem_, np.zeros(len(p.pos))], grow=1.2)
        A[m], M[m], K[m] = a_[m], True, i
    return A, M, K


def paint_rags(size, nbase, ao):
    A, M, K = attr_maps(RAGS, size)
    sel = M
    a, occ = A[sel], ao[sel]
    p, n, u, v, mu, mv, tx, hd = a[:, :3], a[:, 3:6], a[:, 6], a[:, 7], a[:, 8], a[:, 9], a[:, 10], a[:, 11]
    kd = np.array([q.kind for q in RAGS])[K[sel]]
    q = p.astype(np.float32)
    n1, n2, n3 = fbm(q * 16, 4, 61), fbm(q * 60, 3, 63), fbm(q * 240, 2, 65)
    d, dn, r = SACK.at(mu, mv, (.36, .36, .36), .80)
    lum = luminance(d) / .36
    base_ = np.array([.168, .138, .112])
    tone = {'loin': .62, 'skirt': 1.0, 'over': 1.65, 'shawl': 1.35, 'bandage': 1.8, 'rope': 2.2}
    tn = np.array([tone[k] for k in kd])[:, None]
    col = base_ * tn * lum[:, None] * (1 + (n1 - .5) * .9 + (n2 - .5) * .5)[:, None]
    col *= 1 + (n1 - .5)[:, None] * np.array([.30, .05, -.22])
    alpha = np.ones(len(p), np.float32)
    h = (lum - 1) * .00055 + (n2 - .5) * .0010
    cloth_ = np.isin(kd, ('skirt', 'over', 'shawl', 'bandage'))
    # creases of old stiff sacking that the simulation is too coarse for
    big_ = np.isin(kd, ('skirt', 'over', 'shawl'))
    cr = fbm(np.stack([mu * 34 + (n1 - .5) * 1.5, mv * 7, K[sel] * 5.0], 1), 3, 93)
    cr2 = 1 - np.abs(fbm(np.stack([mu * 15 + mv * 6, mv * 13 - mu * 5, K[sel] * 3.0], 1), 3, 95) - .5) * 5
    crease = ((cr - .5) * .013 + np.clip(cr2, 0, 1) ** 2 * .0030) * big_
    h = h + crease
    col *= (1 + np.clip(crease * 95, -.45, .40))[:, None]
    # frayed hem: single warp threads of different length stay standing, long tears run up from it
    pitch = .0030 if ULTRA else .0044                                                     # single threads, waved and tangled, every one of another length
    lengthy = fbm(np.stack([mu * 26, mu * 0, mu * 0 + 3], 1), 3, 71)
    rag = np.where(kd == 'bandage', .25, 1.0)
    hole_ = (.008 + .044 * smoothstep(.40, .85, lengthy)) * rag                          # the weave ends here ...
    ed = hd + (n3 - .5) * .004
    ed = np.where(ed < hole_, np.minimum(hd, hole_ - 1e-5), ed)
    free = np.clip(hole_ - ed, 0, 1)
    sway = mu + (.10 * free) * np.sin(ed * 130 + np.floor(mu / .009) * 2.3) + .0009 * np.sin(ed * 420 + mu * 300)
    th = np.floor(sway / pitch)
    r1, r2 = (np.abs(np.sin(th * 127.1 + k_) * 43758.5453) % 1 for k_ in (3.7, 9.1))
    ph_ = np.abs(np.mod(sway / pitch, 1) - .5) * 2
    fr = hole_ * (1 - r1 ** .6 * .95)                                                    # ... and here the last threads
    alpha = np.where(cloth_ & (ed < hole_) & ((ph_ > .74 * np.clip((ed - fr) / .010, .55, 1)) | (ed < fr) | (r2 > .82)), 0, alpha)
    thread_ = cloth_ & (ed < hole_) & (alpha > 0)
    h = np.where(thread_, .0010 * np.sqrt(np.clip(1 - (ph_ / .62) ** 2, 0, 1)), h)
    col = np.where(thread_[:, None], base_ * tn * (1.25 + .5 * r1[:, None]) * (1.1 - .5 * ph_[:, None]), col)
    rs = np.random.default_rng(77)
    tear = np.full(len(p), 9., np.float32)
    for k, cnt, wide in (('skirt', 15, .0070), ('over', 5, .006), ('shawl', 8, .0060)):
        m = kd == k
        if not m.any():
            continue
        W_, L_ = mu[m].max(), hd[m].max()
        for _ in range(cnt):
            x0, ln, sl = rs.uniform(0, W_), L_ * rs.uniform(.30, .82), rs.normal(0, .12)
            half = wide * rs.uniform(.4, 1.6) * np.clip(1 - hd[m] / ln, 0, 1) ** .7
            dd = np.abs(mu[m] - x0 - sl * hd[m] - (n2[m] - .5) * .010) - half
            dd = np.where(hd[m] < ln, dd, 9)
            tear[m] = np.minimum(tear[m], dd)
        for _ in range({'skirt': 7, 'over': 2, 'shawl': 3}[k]):                         # moth and spark holes
            x0, y0, rr = rs.uniform(0, W_), rs.uniform(.12, .9) * L_, rs.uniform(.003, .0115)
            tear[m] = np.minimum(tear[m], np.hypot((mu[m] - x0) * rs.uniform(.7, 1.4), hd[m] - y0) - rr * (.55 + .9 * n2[m]))
    for k in ('over', 'shawl'):                                                              # the free sides are torn, too
        m = kd == k
        W_ = mu[m].max()
        tear[m] = np.minimum(tear[m], np.minimum(mu[m], W_ - mu[m]) - .016 * smoothstep(.35, .75, fbm(np.stack([mv[m] * 30, mv[m] * 0 + (mu[m] > W_ / 2) * 7, mv[m] * 0], 1), 3, 75)) + (n3[m] - .5) * .003)
    wv = (mv + .0012 * np.sin(mu * 260 + mv * 90)) / (pitch * 1.25)
    weft = np.abs(np.mod(wv, 1) - .5) * 2
    rw = np.abs(np.sin(np.floor(wv) * 91.7 + 1.3) * 43758.5453) % 1
    alpha = np.where(tear < 0, np.where((weft < .45) & (rw > .66) & (tear > -.0065), alpha, 0), alpha)       # a few threads still span the tear
    edge = np.minimum(np.where(cloth_, tear, 9), np.where(cloth_, ed - hole_, 9))
    worn = np.exp(-np.clip(edge, 0, 1) / .0035)
    col = lerp(col, col * 1.9 + .015, (worn * .55)[:, None])
    # soot, ash dust on everything that looks up, singed edges
    dust = smoothstep(.15, .9, n[:, 1] + (n1 - .5) * .9) * np.isin(kd, ('shawl', 'over', 'skirt')) * (.35 + .9 * n2)
    col = lerp(col, np.array([.40, .39, .38]) * lum[:, None], np.clip(dust * smoothstep(.45, .7, n1) * .30, 0, .5)[:, None])
    singe = cloth_ * smoothstep(.55, .75, fbm(q * 22 + 5, 3, 67)) * np.exp(-np.clip(edge, 0, 1) / .016)
    col = lerp(col, np.array([.022, .020, .020]) * lum[:, None], (singe * .85)[:, None])
    grime = smoothstep(.50, .78, fbm(q * 11 + 8, 4, 69))
    col *= (1 - .45 * grime)[:, None]
    ro = kd == 'rope'
    if ro.any():
        tw = np.mod(mv[ro] / .0125 + u[ro] * 1.0, 1 / 1.5) * 1.5
        st = np.abs(np.sin(tw * math.pi))
        fib = fbm(np.stack([(mv[ro] / .0125 + u[ro]) * 26, u[ro] * 9 - mv[ro] * 90, u[ro] * 0], 1), 2, 73)
        col[ro] = np.array([.235, .195, .150]) * (.35 + .75 * st + .7 * (fib - .5))[:, None] * (1 - .5 * grime[ro])[:, None]
        h[ro] = st * .0016 + (fib - .5) * .0007
        dn[ro] = (.5, .5, 1)
    ba = kd == 'bandage'
    if ba.any():                                                                       # wound: slanting overlapping edges
        s_ = np.mod(mv[ba] / .021 + u[ba], 1)
        h[ba] += .0022 * s_
        col[ba] *= (.45 + .65 * smoothstep(0, .16, s_))[:, None]
    lo = kd == 'loin'
    if lo.any():
        s_ = np.mod(p[lo][:, 1] / .024 + np.arctan2(p[lo][:, 0], p[lo][:, 2]) * .35, 1)
        h[lo] += .0020 * s_
        col[lo] *= (.45 + .65 * smoothstep(0, .14, s_))[:, None]
    col *= (1 - .45 * np.clip(1 - occ, 0, 1))[:, None]
    g = lambda x, c=1: (lambda o: (o.__setitem__(sel, np.asarray(x, np.float32).reshape(len(p), -1)), o)[1])(np.zeros((size, size, c), np.float32))
    H, T = push_pull(g(h), M)[..., 0], push_pull(g(tx), M)[..., 0]
    nor = blend_normals(height_to_normal(H, np.maximum(T, 1e-5)), np.where(M[..., None], g(dn, 3), np.array([.5, .5, 1], np.float32)), .55)
    nor = blend_normals(nbase, nor)
    orm = push_pull(np.stack([ao, g(np.clip(.86 + .1 * (n2 - .5) + .05 * r, .6, 1))[..., 0], np.zeros((size, size), np.float32)], -1), M)
    al = np.where(M, g(alpha)[..., 0], 1)
    return push_pull(g(np.clip(col, 0, 1), 3), M & (al > .5)), nor, orm, al


def paint_gear(size, ao):
    A, M, K = attr_maps(GEAR, size)
    sel = M
    a, occ = A[sel], ao[sel]
    p, n, u, v, mu, mv, tx = a[:, :3], a[:, 3:6], a[:, 6], a[:, 7], a[:, 8], a[:, 9], a[:, 10]
    kd = np.array([q.kind for q in GEAR])[K[sel]]
    q = p.astype(np.float32)
    n1, n2, n3 = fbm(q * 26, 4, 81), fbm(q * 95, 3, 83), fbm(q * 330, 2, 85)
    col, h, rough, metal = np.zeros((len(p), 3)), np.zeros(len(p)), np.full(len(p), .8), np.zeros(len(p))
    dn = np.tile(np.array([.5, .5, 1], np.float32), (len(p), 1))
    fe = np.isin(kd, ('iron', 'cup'))
    if fe.any():
        base_ = np.array([.36, .355, .36])
        edge_ = np.zeros(len(p))
        kh = K[sel] == [i for i, g_ in enumerate(GEAR) if g_.name == 'hook'][0]
        edge_[kh] = np.exp(-((np.abs(np.mod(u[kh] * 4 + .0, 1) - .5) * 2 - 1) / .16) ** 2)            # the four edges of the bar
        c_ = np.tile(base_, (len(p), 1)) * (1 + (n1 - .5) * .5)[:, None]
        dark = np.clip(smoothstep(.35, .70, n1) * .8 + (1 - occ) * 1.0, 0, 1)
        c_ = lerp(c_, np.array([.115, .108, .108]), (dark * .80)[:, None])
        rust = smoothstep(.50, .74, fbm(q * 60 + 4, 4, 87) + (1 - occ) * .18)
        c_ = lerp(c_, np.array([.235, .125, .068]) * (.6 + .9 * n2)[:, None], (rust * .72)[:, None])
        c_ = lerp(c_, np.array([.62, .61, .60]), np.clip(edge_ * .75 * (n2 > .38) + .5 * smoothstep(.72, .85, n2) * (1 - rust), 0, 1)[:, None])
        me = 1 - rust * .85
        rg = np.clip(.46 + dark * .22 + rust * .30 + (n2 - .5) * .2 - edge_ * .1, .2, .95)
        hh = (n1 - .5) * .0016 + (n2 - .5) * .0011 + rust * (n3 - .5) * .0008
        cu = kd == 'cup'
        inner = cu & (v > .60)
        lip_ = cu & (np.abs(v - .565) < .035)
        c_[inner] = (np.array([.020, .019, .020]) * (1 + n2)[:, None])[inner]
        me = np.where(inner, 0, me)
        rg = np.where(inner, .96, rg)
        stain = cu * smoothstep(.30, .56, v + (n1 - .5) * .35) * ~inner
        c_ = lerp(c_, np.array([.030, .028, .028]), (stain * .75)[:, None])
        me = me * (1 - .8 * stain)
        c_ = lerp(c_, np.array([.50, .49, .48]), (lip_ * (n2 > .42) * .6)[:, None])
        seam = cu * np.exp(-((np.abs(u - .5) * .3) / .0016) ** 2) * (v < .56)                          # riveted seam of the cup
        hh = hh - seam * .0010
        riv = cu * (np.hypot((np.abs(u - .5) - .035) * .28, np.mod(mv, .022) - .011) < .0030) * (v < .54)
        hh = hh + riv * .0012
        c_ = lerp(c_, c_ * 1.7, (riv * .7)[:, None])
        col[fe], h[fe], rough[fe], metal[fe] = c_[fe], hh[fe], rg[fe], me[fe]
    wo = kd == 'wood'
    if wo.any():
        d, dn_, r_ = WOOD.at(mv[wo], mu[wo], (.150, .112, .085), 1.3)
        gr = smoothstep(.10, .55, v[wo]) * (1 - smoothstep(.55, .85, v[wo]))
        col[wo] = d * (1 + (n1[wo] - .5) * .8)[:, None] * (1 - .45 * smoothstep(.72, .98, v[wo]))[:, None]
        col[wo] = lerp(col[wo], np.array([.030, .028, .028]), (smoothstep(.45, .7, n1[wo]) * .5)[:, None])
        rough[wo] = np.clip(.72 - .15 * gr + (n2[wo] - .5) * .2, .35, 1)
        h[wo] = (luminance(d) - .11) * .010 + (n2[wo] - .5) * .0006
        dn[wo] = np.stack([dn_[:, 1], dn_[:, 0], dn_[:, 2]], 1)
    bi = kd == 'binding'
    if bi.any():
        d, dn_, r_ = SACK.at(mu[bi], mv[bi], (.150, .125, .105), 1.4)
        s_ = np.mod(mv[bi] / .020 + u[bi], 1)
        col[bi] = d * (.4 + .7 * smoothstep(0, .16, s_))[:, None] * (1 + (n1[bi] - .5))[:, None]
        h[bi], rough[bi], dn[bi] = .0020 * s_, .9, dn_
    wa = kd == 'wax'
    if wa.any():
        run = smoothstep(.50, .66, fbm(np.stack([u[wa] * 7, v[wa] * 1.1, K[sel][wa] * 3.0], 1), 3, 91))
        col[wa] = np.array([.560, .500, .385]) * (.72 + .5 * n1[wa] + .16 * run)[:, None]
        top_ = 1 - smoothstep(.06, .34, v[wa] + (n2[wa] - .5) * .22)
        col[wa] = lerp(col[wa], np.array([.045, .040, .038]), (top_ * .85)[:, None])
        col[wa] = lerp(col[wa], np.array([.24, .20, .16]), (smoothstep(.5, .75, n2[wa]) * .5)[:, None])
        rough[wa], h[wa] = np.clip(.46 + .3 * top_ + (n2[wa] - .5) * .2, .3, .9), run * .0014 + (n2[wa] - .5) * .0006
    wi = kd == 'wick'
    col[wi] = np.array([.075, .062, .052]) * (.7 + .8 * n3[wi])[:, None]
    rough[wi] = .95
    col = col * (1 - .4 * np.clip(1 - occ, 0, 1))[:, None]
    g = lambda x, c=1: (lambda o: (o.__setitem__(sel, np.asarray(x, np.float32).reshape(len(p), -1)), o)[1])(np.zeros((size, size, c), np.float32))
    H, T = push_pull(g(h), M)[..., 0], push_pull(g(tx), M)[..., 0]
    nor = blend_normals(height_to_normal(H, np.maximum(T, 1e-5)), np.where(M[..., None], g(dn, 3), np.array([.5, .5, 1], np.float32)), .7)
    orm = push_pull(np.stack([ao, g(rough)[..., 0], g(np.clip(metal, 0, 1))[..., 0]], -1), M)
    return push_pull(g(np.clip(col, 0, 1), 3), M), nor, orm


def paint_eyes(size=256, cover=1.65):
    """Two eyes side by side: burnt out balls; only a narrow ring round the pinched pupil still shines, cold."""
    out, em = np.zeros((size, 2 * size, 3), np.float32), np.zeros((size, 2 * size, 3), np.float32)
    yy, xx = np.mgrid[0:size, 0:size]
    u, w = (xx + .5) / size * 2 - 1, 1 - (yy + .5) / size * 2
    t, a = np.hypot(u, w) * cover, np.arctan2(w, u)
    for k in (0, 1):
        n1 = fbm(np.stack([np.cos(a) * 7, np.sin(a) * 7, t * 2 + k * 9], -1).reshape(-1, 3), 3, 101).reshape(t.shape)
        n2 = fbm(np.stack([np.cos(a) * 24, np.sin(a) * 24, t * 5 + k * 9], -1).reshape(-1, 3), 3, 103).reshape(t.shape)
        crackd = smoothstep(.52, .60, n1) * (1 - smoothstep(.60, .68, n1))
        col = np.array([.050, .052, .060]) * (.6 + .9 * n1)[..., None]
        heat_ = np.exp(-(t / (.30 + .10 * (n2 - .4))) ** 2)                              # a cold ember: brightest in the middle, dying towards the edge
        heat_ = np.clip(heat_ * (.55 + .9 * n2) + .30 * crackd * np.exp(-(t / .85) ** 2) + .10 * np.exp(-(t / 1.0) ** 4), 0, 1)
        e = heat_[..., None] * lerp(np.array([.07, .30, .82]), np.array([.72, .92, 1.0]), smoothstep(.25, .85, heat_)[..., None])
        out[:, k * size:(k + 1) * size], em[:, k * size:(k + 1) * size] = col + e * .10, e
    return np.clip(out, 0, 1), np.clip(em, 0, 1)


def fill_ao(a_, M, lo=0.0, k=1.0):
    return lerp(1, np.clip(push_pull(blur(a_, .7)[..., None], M)[..., 0], lo, 1), k).astype(np.float32)


t0 = time.time()
flat_n = np.array([.5, .5, 1], np.float32)
ms = mask_of(skin_parts, BS, .3)
mb = mask_of(skin_parts[:2], BS, .4)
code = open(__file__).read()
key_ = code.split('def worley')[1].split('_g = lum')[0]
AO_S = fill_ao(up2(bs['ao'], BS), ms, .06, .95)
tex_s = cached(f'wicht_tex_skin{BS}', [key_, sj.pos, sj.uv, bs['n'], AO_S], lambda: dict(zip('cnoe', paint_skin(BS, np.where(mb[..., None], bs['n'], flat_n), AO_S.copy()))))
log('skin texture', round(time.time() - t0, 1), 's')
mr, mg = mask_of(RAGS, RS, .3), mask_of(GEAR, GS, .3)
rc_, rn_, ro_, ra_ = paint_rags(RS, np.where(mr[..., None], br['n'], flat_n), fill_ao(br['ao'], mr, .15, .95))
gc_, gn_, go_ = paint_gear(GS, fill_ao(bg['ao'], mg, .15, .95))
ec_, ee_ = paint_eyes()
log('all textures', round(time.time() - t0, 1), 's')

# ==== sockets, materials, file ============================================================================================================
wq = lambda v: RW @ (np.asarray(v, float) * KW) + P['w_snuffhook']
rig.socket('weaponTip', 'w_snuffhook', wq((0, .5, .06)))
rig.socket('handR', 'handR', P['w_snuffhook'], rig.rig_socket_rot('handR'))
rig.socket('handL', 'handL', P['handL'] + (P['w_snuffhook'] - P['handR']) * [-1, 1, 1], rig.rig_socket_rot('handL'))
OUTER = Surface(np.concatenate([mid_v, sh_v]), np.concatenate([tri_faces(skin_f), tri_faces(sh_f) + len(mid_v)]))
rest_c = lambda q: rig.to_rest('chest', q)
rig.socket('chest', 'chest', rest_c(OUTER.out(J['chest'] + V(0, .02, 0), V(0, 0, 1)) + V(0, 0, .01)), rig.rig_socket_rot('chest'))
rig.socket('back', 'chest', rest_c(OUTER.out(J['chest'] + V(0, .04, 0), V(0, 0, -1)) - V(0, 0, .02)), rig.rig_socket_rot('back'))
rig.socket('lantern', 'lanternPivot', P['lanternPivot'] + V(0, -.10, 0))
top_ = bent[bfv][np.argmax(bent[bfv][:, 1])]
rig.socket('head', 'head', rig.to_rest('head', top_ + V(0, .02, 0)))

# ==== load of stolen lamps, crown of the Anführer, gear of the Speerwicht: one atlas, painted by foe_gear.py ================================================
OUT_ = Surface(sj.pos, sj.tris)
LOAD, ELITE, SPEAR = Gear(rig), Gear(rig), Gear(RIG2)
rg = np.random.default_rng(41)
bw_ = lambda c: rig.transfer(np.asarray(c, float)[None], sj.pos, sj.tris, sj.w)[0]
# --- third set: two lanterns, a sheaf of candles, ropes over the shoulders
C0, dv = lerp(J['chest'], J['neck'], .30), norm(V(0, .35, -1))
bk = OUT_.out(C0, dv, .4)
LOAD.lantern('la', bk + V(.062, .100, -.030), .30, 'chest', 2, rest=False)
LOAD.lantern('lb', bk + V(-.066, .070, -.040), .25, 'chest', 5, rest=False)
for i in range(7):
    c = bk + V(-.055 + .018 * i + rg.normal(0, .003), -.020 + .012 * (i % 2), -.040 - .018 * (i % 3))
    r_, L_ = rg.uniform(.0095, .0125), rg.uniform(.13, .19)
    t_ = norm(V(-.05 + .3 * (i - 3) * .05, 1, -.10) + rg.normal(0, .05, 3))
    LOAD.add(f'cs{i}', lathe([(.001, -.07), (r_, -.068), (r_ * .95, L_ * .5), (r_ * 1.05, L_), (r_ * .4, L_ + .002), (.0015, L_ + .004), (.0012, L_ + .020)], 6, c, t_), 'wax', 'chest', rest=False, density=.9)
LOAD.add('tie', tube([bk + V(math.sin(a) * .085, .015, -.045 + math.cos(a) * .050) for a in np.linspace(0, 2 * math.pi, 13)], .0060, 5, up=(0, 1, 0)), 'rope', 'chest', rest=False)
for sx in (1, -1):
    pt = []
    for t in np.linspace(0, 1, 9):
        a = math.pi * (1 - t)                                                           # from the back over the shoulder to the breast and under the arm
        o = lerp(J['neck'], J['chest'], .25) + V(sx * lerp(.075, .082, t), -.010, 0)
        pt.append(OUT_.out(o, norm(V(sx * .15, math.sin(a) * 1.0 + .02, -math.cos(a) * -1 if False else math.cos(a) * 1.0)), .3))
    pt = np.array(pt)
    pt = pt + norm(pt - J['chest']) * .006
    G = tube(pt, .0062, 5, up=(sx, 0, 0))
    LOAD.add(f'strap{sx}', G, 'rope', 'chest', w=np.repeat(np.array([bw_(c) for c in pt]), 5, 0), rest=False)
# --- crown: a ring of twisted wire, ribs and long shards of lamp glass standing on it, a drop of glass on the breast
hc = HMID + V(0, .030, -.004)
ring = np.array([OUT_.out(hc, V(math.sin(a), .10 * math.cos(a), math.cos(a)), .3) + V(math.sin(a), 0, math.cos(a)) * .005 for a in np.linspace(0, 2 * math.pi, 17)])
for k in (0, 1):
    ELITE.add(f'wire{k}', tube(ring + V(0, .006 * k, 0) + .0022 * np.array([[math.sin(i * 2.4 + k * 3), math.cos(i * 2.4 + k * 3), 0] for i in range(17)]), .0052, 5, up=(0, 1, 0)), 'iron', 'head', rest=False)
for i, a in enumerate(np.radians([0, 32, -30, 66, -64, 104, -100, 145, -142, 180])):
    d = V(math.sin(a), 0, math.cos(a))
    b_ = OUT_.out(hc, d, .3) + d * .004
    L_ = (.150 if i == 0 else rg.uniform(.085, .135)) * (1 if abs(a) < 1.9 else .8)
    if i % 2 == 0:
        sd = np.cross(V(0, 1, 0), d)
        ELITE.shard(f'pane{i}', b_ + sd * .019 - V(0, .012, 0), b_ - sd * .019 - V(0, .012, 0), b_ + d * .030 + sd * rg.uniform(-.01, .01) + V(0, L_, 0), .006, 'glass', 'head', rest=False)
    else:
        q = catmull([b_ - V(0, .015, 0), b_ + d * .020 + V(0, L_ * .4, 0), b_ + d * .030 + V(0, L_ * .8, 0), b_ + d * .010 + V(0, L_ * 1.12, 0)], 7)
        ELITE.add(f'rib{i}', tube(q, [(.0095, .006), (.0085, .0050), (.0080, .0048), (.0075, .0045), (.0065, .0040), (.0050, .0032), (.0010, .0010)], 6, up=d), 'bone', 'head', rest=False)
for i, (x, L_) in enumerate(((.55, .115), (.80, .135), (1.02, .105))):                                              # three ribs over the left shoulder
    a0 = OUT_.out(J['upperArmL'], norm(V(.55, 1, -.55 + .55 * i)), .3)
    d = norm(V(.9, .45, -.35 + .35 * i))
    q = catmull([a0 - V(.030, .004, 0), a0 + V(.006, .012, 0), a0 + d * .055 + V(0, .012, 0), a0 + d * L_ - V(0, .022, 0)], 7)
    ELITE.add(f'srib{i}', tube(q, [(.007, .010), (.007, .010), (.0065, .0095), (.006, .0085), (.005, .007), (.004, .005), (.001, .001)], 6, up=(0, 1, 0)), 'bone', 'upperArmL', rest=False)
br_ = OUT_.out(lerp(J['chest'], J['neck'], .35), norm(V(0, -.15, 1)), .3) + V(0, 0, .008)
ELITE.shard('drop', br_ + V(.020, .018, 0), br_ + V(-.020, .018, .002), br_ + V(.002, -.060, .006), .012, 'glass', 'chest', rest=False)
nk = [OUT_.out(lerp(J['chest'], J['neck'], .72) + V(0, .01 - .03 * math.cos(a), 0), V(math.sin(a), 0, math.cos(a)), .3) + V(math.sin(a), 0, math.cos(a)) * .006 for a in np.linspace(.35, 2 * math.pi - .35, 11)]
ELITE.chain('neck', np.array([br_ + V(.012, .022, 0)] + nk + [br_ + V(-.012, .022, 0)]), .030, .0026, 'chest', bw_, rest=False, seg=4)

# --- Speerwicht
skin2 = [CARRY(p) for p in skin_parts]
s2 = Part.join('x', '', skin2)
OUT2 = Surface(s2.pos, s2.tris)
J2, P2 = RIG2.J, RIG2.P
gp = P2['handR'] + (grip_c - P['handR'])
i_ = RIG2.names.index('w_snuffhook')
for d_ in (RIG2.J, RIG2.R, RIG2.P, RIG2.parent):
    d_.pop('w_snuffhook')
RIG2.names.pop(i_)
drop_col = lambda p: (setattr(p, 'w', np.delete(p.w, i_, 1)), p)[1]
RIG2.add_bone_rest('w_snuffpole', 'handR', gp)
RIG2.R['w_snuffpole'] = RIG2.R['handR']
RIG2.add_bone_rest('w_polepack', 'chest', RIG2.to_rest('chest', OUT2.out(lerp(J2['chest'], J2['neck'], .35), V(0, .1, -1), .4) + V(0, -.02, -.030)))
RIG2._place()
RP = quat_mat(RIG2.src['weapons']['snuffpole']['quat'])
sp = lambda name, G, kind, **k: SPEAR.add(name, np.asarray(G) @ RP.T + P2['w_snuffpole'], kind, 'w_snuffpole', **k)
ys = np.linspace(-.616, .735, 9)
wob = np.stack([.005 * np.sin(ys * 7), ys, .006 * np.sin(ys * 5 + 1)], 1)
sp('shaft', tube(wob, [.006, .0135, .0140, .0130, .0125, .0125, .0130, .0135, .0120], 7), 'wood')
for i, y in enumerate((-.13, .11)):
    sp(f'bind{i}', tube(np.array([[0, y, 0], [0, y + .006, 0], [0, y + .045, 0], [0, y + .050, 0]]) + [.0, 0, .004], [.012, .0165, .0165, .012], 8), 'binding')
sp('foot', lathe([(.001, -.665), (.007, -.655), (.0165, -.600), (.0175, -.570), (.012, -.565)], 7), 'iron')
sp('socket', lathe([(.012, .660), (.0190, .665), (.0195, .690), (.0165, .700), (.0160, .770), (.0205, .778), (.0205, .795), (.010, .800)], 8), 'iron')
sp('cone', lathe([(.012, .690), (.0165, .700), (.030, .720), (.054, .755), (.057, .762), (.051, .762), (.028, .732), (.012, .725)][::1], 11, (0, .0, 0)), 'brass')
blade = []
for y, wx, wz in ((.785, .010, .010), (.815, .020, .008), (.850, .030, .0075), (.930, .023, .0065), (1.02, .012, .005), (1.085, .0008, .0008)):
    blade.append([V(wx, y, 0), V(0, y, wz), V(-wx, y, 0), V(0, y, -wz)])
sp('blade', np.array(blade), 'iron')
sp('hook', tube(catmull([(.018, .800, 0), (.048, .800, 0), (.075, .760, 0), (.070, .715, 0), (.055, .700, 0)], 8), [.0075, .0080, .0080, .0070, .0065, .0055, .0040, .0006], 5, up=(0, 0, 1)), 'iron')
# spare spears on the back
PQ = quat_mat(RIG2.src['weapons']['polepack']['quat'])
pk = lambda name, G, kind, **k: SPEAR.add(name, np.asarray(G) @ PQ.T + P2['w_polepack'], kind, 'w_polepack', **k)
for i in range(3):
    x, lean = (i - 1) * .034, (i - 1) * .20 + .10
    b_, e_ = V(x - lean * .25, -.42, .030 + .016 * (i % 2)), V(x + lean * .62, .60 + .05 * (i % 2), .045)
    pk(f'pole{i}', tube([b_, lerp(b_, e_, .01), lerp(b_, e_, .5) + V(.004, 0, .004), lerp(b_, e_, .99), e_], [.004, .0125, .0115, .0115, .004], 6), 'wood', density=.8)
    d = norm(e_ - b_)
    u = norm(np.cross(d, V(0, 0, 1)))
    bl_ = []
    for t_, wx, wz in ((-.012, .012, .010), (.020, .020, .008), (.055, .025, .007), (.150, .010, .005), (.215, .0008, .0008)):
        q = e_ + d * t_
        bl_.append([q + u * wx, q + V(0, 0, wz), q - u * wx, q - V(0, 0, wz)])
    pk(f'tip{i}', np.array(bl_), 'iron')
for i, y in enumerate((-.16, .13)):
    pk(f'band{i}', tube([V(math.sin(a) * .070, y + .01 * math.sin(2 * a), .034 + math.cos(a) * .030) for a in np.linspace(0, 2 * math.pi, 11)], .0085, 5, up=(0, 1, 0)), 'leather')
# strap over the right shoulder
pt = []
for t in np.linspace(0, 1, 11):
    a = lerp(-.55, 2 * math.pi * .56, t)
    o = lerp(J2['chest'], J2['neck'], .30)
    d = norm(V(-.62 * math.cos(a) + .1, .72 * math.cos(a), math.sin(a)))
    pt.append(OUT2.out(o, d, .4) + d * .006)
pt = np.array(pt)
w2 = lambda c: RIG2.transfer(np.asarray(c, float)[None], s2.pos, s2.tris, np.delete(s2.w, i_, 1))[0]
w2_ = np.array([np.r_[w2(c), np.zeros(len(RIG2.names) - len(w2(c)))] for c in pt])
SPEAR.add('strap', tube(pt, np.array([[.0115, .0035]] * len(pt)), 6, up=(1, 0, 0)), 'leather', 'chest', w=np.repeat(w2_, 6, 0), rest=False)
# the lamp cage over his head
hv2 = s2.pos[s2.w[:, rig.names.index('head')] > .9]
hc2, hr = (hv2.max(0) + hv2.min(0)) / 2, max(np.ptp(hv2[:, 0]), np.ptp(hv2[:, 2])) / 2
yb_, yt_, tilt = hv2[:, 1].min() + .012, hv2[:, 1].max() + .012, rot_axis(V(1, 0, 0), .05) @ rot_axis(V(0, 0, 1), -.06)
cg = lambda G: (np.asarray(G) - hc2) @ tilt.T + hc2
r0, r1 = hr * 1.06, hr * 1.22
at_ = V(hc2[0], 0, hc2[2] + .004)
SPEAR.add('cbase', cg(lathe([(r0 * .80, yb_ - .010), (r0 * 1.02, yb_ - .014), (r0 * 1.10, yb_ - .004), (r0 * 1.06, yb_ + .010), (r0 * .92, yb_ + .012), (r0 * .84, yb_ + .002)], 12, at_)), 'dark', 'head', rest=False)
SPEAR.add('croof', cg(lathe([(r1 * .20, yt_ - .004), (r1 * 1.02, yt_ - .012), (r1 * 1.16, yt_ - .016), (r1 * 1.18, yt_ - .006), (r1 * .86, yt_ + .030), (r1 * .46, yt_ + .062), (r1 * .34, yt_ + .066), (r1 * .32, yt_ + .092), (r1 * .46, yt_ + .100), (r1 * .30, yt_ + .122), (.001, yt_ + .130)], 12, at_)), 'brass', 'head', rest=False)
SPEAR.add('cring', cg(tube([V(0, yt_ + .150 + .024 * math.sin(a), .024 * math.cos(a)) + at_ for a in np.linspace(0, 2 * math.pi, 9)], .0045, 5, up=(1, 0, 0))), 'iron', 'head', rest=False, density=.7)
for i in range(7):
    a = (i + .5) / 7 * 2 * math.pi                                                       # no rod in front of the face
    d = V(math.sin(a), 0, math.cos(a))
    if i in (0, 6) and False:
        continue
    bow = {2: 1.16, 5: .97}.get(i, 1.06)
    SPEAR.add(f'crod{i}', cg(tube([at_ + d * r0 * 1.0 + V(0, yb_, 0), at_ + d * (r0 + r1) / 2 * bow + V(0, (yb_ + yt_) / 2, 0), at_ + d * r1 * 1.0 + V(0, yt_ - .008, 0)], .0058, 5)), 'iron', 'head', rest=False, density=.7)
    a2 = a + 2 * math.pi / 7
    e = V(math.sin(a2), 0, math.cos(a2))
    if i in (1, 2, 4, 5):
        lo_side = i % 2 == 1
        y0, y1 = (yb_ + .008, lerp(yb_, yt_, rg.uniform(.45, .75))) if lo_side else (yt_ - .012, lerp(yt_, yb_, rg.uniform(.4, .7)))
        k0 = (r0 if lo_side else r1) * .98
        SPEAR.shard(f'cpane{i}', cg(at_ + d * k0 + V(0, y0, 0)), cg(at_ + e * k0 + V(0, y0, 0)), cg(at_ + lerp(d, e, rg.uniform(.3, .7)) * (r0 + r1) / 2 + V(0, y1, 0)), .005, 'glass', 'head', rest=False)
ALLG = Gear(rig)
ALLG.parts = LOAD.parts + ELITE.parts + SPEAR.parts
ALLG.pack(.0035)
log('gear triangles', {n: sum(len(p.tris) for p in g.parts) for n, g in (('load', LOAD), ('elite', ELITE), ('spear', SPEAR))})
agj = [joined(g.parts) for g in (LOAD, ELITE, SPEAR)]
if GEO and 'foes' in sys.argv:                                  # clay picture of all the kinds side by side
    KG = {'glass': (.4, .7, .75), 'wax': (.7, .65, .5), 'brass': (.6, .45, .2), 'bone': (.7, .66, .55), 'wood': (.35, .25, .17), 'rope': (.42, .36, .27), 'leather': (.2, .14, .1)}
    sh = lambda ps, dx, c=None: [dict(v=q.pos + V(dx, 0, 0), f=q.tris, nrm=q.nrm, color=c or KG.get(q.kind, (.24, .24, .26)), rough=.85) for q in ps]
    eyes_ = [parts['eyeL'], parts['eyeR']]
    com = [q for q in RAGS if q.name not in ('shawl', 'cord')]
    its = []
    for k, ex in enumerate(([(parts['shawl'], (.24, .21, .19)), (parts['cord'], (.4, .35, .28))], [(HOOD, (.26, .22, .19))], [(q, None) for q in LOAD.parts], [(parts['shawl'], (.24, .21, .19))] + [(q, None) for q in ELITE.parts])):
        x = (k - 2) * .72
        its += sh(skin_parts + claws + teeth, x, (.55, .54, .53)) + sh(com, x, (.22, .19, .17)) + sh(GEAR, x) + sh(eyes_, x, (.3, .7, 1))
        for q, c in ex:
            its += sh([q], x, c)
    its += sh([CARRY(q) for q in skin_parts + claws + teeth], 1.55, (.55, .54, .53)) + sh([CARRY(q) for q in com if q.name != 'armwrap'], 1.55, (.22, .19, .17)) + sh(SPEAR.parts, 1.55) + sh([CARRY(q) for q in eyes_], 1.55, (.3, .7, 1))
    for n, v in {'front': ([0, .8, 6.5], [0, .72, 0], 30), 'back': ([1.2, 1.1, -6.3], [0, .72, 0], 30), 'near': ([1.55, 1.25, 1.75], [1.52, 1.12, 0], 28), 'nearb': ([-1.0, 1.05, 2.1], [-.75, .85, 0], 28), 'nearc': ([.1, .95, 2.0], [.3, .92, 0], 24), 'nearld': ([-.1, 1.2, -1.9], [.05, .85, 0], 28)}.items():
        render(its, TMP + f'foes_{n}.png', v, (1500, 560) if n in ('front', 'back') else (700, 560), 8)
    sys.exit()


def bake_foe():
    a_ = np.ones((GS, GS), np.float32)
    for g_, q, oc in ((LOAD, agj[0], sj), (ELITE, agj[1], sj), (SPEAR, agj[2], s2)):
        b_ = bake(g_.parts, None, GS, normal=False, ao_samples=24, ao_dist=.06, occluders=[(oc.pos, oc.tris)])['ao']
        m = mask_of(g_.parts, GS, 1.0)
        a_[m] = b_[m]
    return {'ao': a_}


bf2 = cached(f'wicht_bake_foe{GS}', [np.concatenate([q.pos for q in agj]), np.concatenate([q.uv for q in agj])], bake_foe)
fc_, fn_, fo_, fe_ = paint_foe_gear(ALLG.parts, GS, fill_ao(bf2['ao'], mask_of(ALLG.parts, GS, .3), .15, .95))

half = lambda a_, s_: np.asarray(to_img(a_).resize((s_, s_), Image.LANCZOS), np.float32) / 255
SHAWL = ('shawl', 'cord')
RAG_A, RAG_0 = [p for p in RAGS if p.name in SHAWL], [p for p in RAGS if p.name not in SHAWL]
eyes_ = [parts['eyeL'], parts['eyeR']]
mesh = [Part.join('m_body', 'leather_ash', skin_parts + claws + teeth), Part.join('m_rags', 'cloth_rags', RAG_0), Part.join('m_rags_a', 'cloth_rags_a', RAG_A), Part.join('m_rags_b', 'cloth_rags_b', [HOOD]),
        Part.join('m_gear', 'metal_hook', GEAR), Part.join('m_load', 'metal_gear_c', LOAD.parts), Part.join('m_elite', 'metal_gear_elite', ELITE.parts), Part.join('m_eyes', 'glow_eyes', eyes_)]
mr_ = uv_metres(next(p for p in RAGS if p.name == 'shawl'))
MATS = {
    'leather_ash': dict(color=tex_s['c'], normal=tex_s['n'], orm=half(tex_s['o'], BS // 2), emissive=half(tex_s['e'], BS // 2), emissiveFactor=[1, 1, 1], emissiveStrength=2.1, metallic=0, extras={'metres': uv_metres(skin_parts[0]), 'ultra': 'pilot/assets/ultra/wicht.glb', 'varied': True}, quality=89, normalQuality=84, ormQuality=80),
    'cloth_rags': dict(extras={'metres': mr_}, color=np.concatenate([rc_, ra_[..., None]], -1), normal=rn_, orm=half(ro_, RS // 2), metallic=0, alphaMode='MASK', alphaCutoff=.5, doubleSided=True, quality=88, normalQuality=80, ormQuality=78),
    'cloth_rags_a': dict(like='cloth_rags', extras={'metres': mr_, 'variant': 'a'}),
    'cloth_rags_b': dict(like='cloth_rags', extras={'metres': mr_, 'variant': 'b', 'hidden': True}),
    'metal_hook': dict(extras={'metres': uv_metres(joined(GEAR))}, color=gc_, normal=gn_, orm=half(go_, GS // 2), quality=90, normalQuality=88),
    'metal_gear_c': dict(extras={'metres': uv_metres(agj[0]), 'variant': 'c', 'hidden': True}, color=fc_, normal=fn_, orm=half(fo_, GS // 2), emissive=half(fe_, GS // 4), emissiveFactor=[1, 1, 1], emissiveStrength=1.3, quality=87, normalQuality=84),
    'metal_gear_elite': dict(like='metal_gear_c', extras={'metres': uv_metres(agj[1]), 'variant': 'elite', 'hidden': True}, emissiveStrength=1.3),
    'glow_eyes': dict(color=ec_, emissive=ee_, emissiveFactor=[1, 1, 1], emissiveStrength=2.2, roughness=.12, metallic=0, quality=88)}
out = next((x for x in sys.argv[1:] if x.endswith('.glb')), TMP + 'fast.glb' if FAST else OUT)
dims = {'height': HEIGHT, 'hipsY': float(P['hips'][1]), 'thighY': float(P['thighL'][1]), 'shinY': float(P['shinL'][1]), 'ankleY': float(P['footL'][1]), 'shoulderY': float(P['upperArmL'][1])}
info = write_glb(out, rig, mesh, MATS, extras={'dims': dims})

# ---- Speerwicht
from_ = {'maps': 'pilot/assets/wicht.glb'}
RIG2.sockets = []
sk2 = lambda n, bone, pos: RIG2.socket(n, bone, pos, RIG2.rig_socket_rot(n))
RIG2.socket('weaponTip', 'w_snuffpole', P2['w_snuffpole'] + RP @ V(0, 1.06, 0))
sk2('handR', 'handR', P2['w_snuffpole'])
sk2('handL', 'handL', P2['handL'] + (P2['w_snuffpole'] - P2['handR']) * [-1, 1, 1])
rc2 = lambda q: RIG2.to_rest('chest', q)
sk2('chest', 'chest', rc2(OUT2.out(J2['chest'] + V(0, .02, 0), V(0, 0, 1)) + V(0, 0, .01)))
sk2('back', 'chest', P2['w_polepack'])
RIG2.socket('head', 'head', RIG2.to_rest('head', hc2 * [1, 0, 1] + V(0, yt_ + .15, 0)))
for s, x in (('L', 1), ('R', -1)):
    sk2('arm' + s, 'foreArm' + s, P2['foreArm' + s] + V(x * .03, -.08, 0))
    sk2('hip' + s, 'hips', P2['hips'] + V(x * .08, 0, 0))
RIG2.socket('lantern', 'lanternPivot', P2['lanternPivot'] + V(0, -.05, 0))
grow_w = lambda p: (setattr(p, 'w', np.pad(p.w, ((0, 0), (0, len(RIG2.names) - p.w.shape[1])))), p)[1]
mv2 = lambda ps: [grow_w(drop_col(CARRY(p))) for p in ps]
cage_rag = [p for p in RAG_0 if p.name != 'armwrap']
mesh2 = [Part.join('m_body', 'leather_ash', mv2(skin_parts + claws + teeth)), Part.join('m_rags', 'cloth_rags', mv2(cage_rag)), Part.join('m_gear', 'metal_gear_c', SPEAR.parts), Part.join('m_eyes', 'glow_eyes', mv2(eyes_))]
full_ = dict(metallic=1, roughness=1)
MAT2 = {'leather_ash': dict(metallic=0, roughness=1, emissiveFactor=[1, 1, 1], emissiveStrength=2.1, extras={**from_, 'metres': uv_metres(skin_parts[0]), 'ultra': 'pilot/assets/ultra/speerwicht.glb', 'varied': True}),
        'cloth_rags': dict(metallic=0, roughness=1, alphaMode='MASK', alphaCutoff=.5, doubleSided=True, extras={**from_, 'metres': mr_}),
        'metal_gear_c': dict(**full_, emissiveFactor=[1, 1, 1], emissiveStrength=1.3, extras={**from_, 'metres': uv_metres(agj[2])}),
        'glow_eyes': dict(emissiveFactor=[1, 1, 1], emissiveStrength=2.2, roughness=.12, metallic=0, extras=from_)}
hgt = float(yt_ + .13)
write_glb(beside(out), RIG2, mesh2, MAT2, extras={'dims': {'height': hgt, 'hipsY': float(P2['hips'][1]), 'thighY': float(P2['thighL'][1]), 'shinY': float(P2['shinL'][1]), 'ankleY': float(P2['footL'][1]), 'shoulderY': float(P2['upperArmL'][1])}})
save_img(np.concatenate([fc_, fn_], 1), TMP + 'tex_foe.jpg')
save_img(tex_s['c'], TMP + 'tex_skin.jpg')
save_img(tex_s['e'], TMP + 'tex_glow.jpg')
save_img(np.concatenate([rc_ * ra_[..., None], rn_], 1), TMP + 'tex_rags.jpg')
save_img(np.concatenate([gc_, gn_], 1), TMP + 'tex_gear.jpg')
