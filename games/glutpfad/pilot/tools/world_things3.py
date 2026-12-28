# Things of chapter 3 "Die Sümpfe von Moorwacht" (assets/world/things3.glb) and those that chapters 3 and 4 share (things34.glb): plank ways,
# docks, watchtowers, lanterns, ruins. Pictures: the layers s0…s17 that are there already.
#   python -I world_things3.py [name …]        CC0_DIR  see world_common.py      OBJECTS_OUT  other target folder (tests)
#   Built parts are kept in WORLD_WORK/t3_*.pkl; the names given (beginnings of names) are built anew, 'all' builds everything.
# The fifth value of a corner means, as the name of the thing asks: number of the loose piece (Schott, winch, lock), place along the way of the
# fire (rinne_bed, moorturm_bed, *_burn), or light from within (moss).
import os, pickle, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import world_common as wc
import world_objects as wo
import world_things2 as t2
from world_things2 import *
from world_village import cone_roof, rounds, SHAKE
import world_village as wv
import world_models as wm

Mesh.lod = 0

WET, WETDARK, SILVER = (.70, .66, .60), (.48, .45, .40), (.98, .97, .92)
MOSSY = (.72, .82, .56)
PEAT = (.135, .098, .072)
SPLINT = (1.30, 1.22, 1.10)


def creeper(M, base, wall, height, r=.032, seed=0, wob=.16):
    """Bare creeper on a wall: base is the point at its foot, wall(s, y) gives the point on the wall s metres beside it at height y."""
    rng = np.random.default_rng(seed + 500)
    n = max(5, int(height / .38))
    s = np.cumsum(rng.normal(0, wob, n)) * .75
    y = np.linspace(0, height, n)
    P = [np.asarray(base, float)] + [wall(a, b) for a, b in zip(s[1:], y[1:])]
    limb(M, P, np.linspace(r, r * .18, n), 5, BARK, (.70, .66, .58), .7, .13, seed=seed, moss=.8, seg=.45)
    for k in range(2, n - 1):
        if rng.random() < .75:
            d, L = rng.choice([-1, 1]), rng.uniform(.4, .95)
            Q = [wall(s[k] + d * t * L * .8, y[k] + (t + t * t * .6) * L * .6) for t in (0, .35, .7, 1)]
            limb(M, Q, np.linspace(r * .5, .004, 4), 4, BARK, (.70, .66, .58), .7, .13, seed=seed + k, moss=.8, seg=.45)


def ring(n, r, y, turn=0.0):
    a = (np.arange(n) + turn) / n * TAU
    return a, np.stack([np.sin(a) * r, np.full(n, float(y)), np.cos(a) * r], 1)


def pole(M, a, b, r, tint=WET, layer=PINEBARK, n=8, seed=0, wob=.03, tip=.85, cut=True, seg=.8, moss=.0):
    """Round timber from a to b, a little crooked."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    rng = np.random.default_rng(seed + 77)
    L = np.linalg.norm(b - a)
    m = a + (b - a) * .5 + rng.normal(0, wob, 3) * min(1, L / 2)
    limb(M, [a, m, b], [r, r * (1 + tip) / 2, r * tip], n, layer, tint, .7, .07, seed=seed, seg=seg, cut=cut, moss=moss)


def lashing(M, at, r, axis=(0, 1, 0), turns=4, th=.016):
    """Rope wound round a timber."""
    at, d = np.asarray(at, float), unit(np.asarray(axis, float))
    x = unit(np.cross(d, (0, 0, 1)) if abs(d[2]) < .8 else np.cross(d, (1, 0, 0)))
    y = np.cross(d, x)
    t = np.linspace(0, turns, turns * 7 + 1)
    P = at + np.outer(np.cos(t * TAU) * (r + th * .6), x) + np.outer(np.sin(t * TAU) * (r + th * .6), y) + np.outer((t - turns / 2) * th * 2.0, d)
    tube(M, P, th, 4, THATCH, (1.25, 1.05, .80))


def chain(M, a, b, r=.036, bar=.012, tint=RUSTY):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d, L = unit(b - a), np.linalg.norm(b - a)
    x = unit(np.cross(d, (0, 0, 1)) if abs(d[2]) < .8 else np.cross(d, (1, 0, 0)))
    y = np.cross(d, x)
    n = max(2, int(L / (r * 3.0)))
    t = np.arange(8) / 8 * TAU
    for i in range(n):
        c, s = a + d * L * (i + .5) / n, (x if i % 2 else y)
        tube(M, c + np.outer(np.cos(t) * r * 1.75, d) + np.outer(np.sin(t) * r, s), bar, 4, METAL, tint, closed=True)


# ------------------------------------------------------------------ shared: ways over water, light, towers

def wplank(k):
    """Board of a plank way: 1.95 m across, 0.38 along the way, its top at y 0."""
    M = Mesh(300 + k)
    r = M.rng
    w = .355 + r.uniform(-.02, .012)
    M.beam([-.975 + r.uniform(-.06, .02), -.03, 0], [.975 + r.uniform(-.02, .06), -.03 + r.uniform(-.006, .006), r.uniform(-.02, .02)], w, .058, WOOD, wob=.010, seg=.62, cham=.14, tint=np.array(SILVER) * r.uniform(.78, 1.08), tex=1.0)
    for x in (-.80, .80):
        for z in (-.08, .08):
            rivet(M, x, .002, z, .013, 1, 1, RUSTY)
    if k == 3:                                                                       # a corner has rotted away
        p = M.parts[0]['p']
        p[:, 2] -= np.where((p[:, 0] > .5) & (p[:, 2] > .02), .10, 0)
    return M


def wpost(end):
    """Post of a plank way, outside of the boards; the rope is tied at 0.98 m."""
    M = Mesh(306 + end)
    r = .092 if end else .056
    pole(M, [0, -3.2, 0], [0, 1.34 if end else 1.07, 0], r, WET, seed=3 + end, wob=.02, tip=.88, seg=.9)
    lashing(M, [0, .98, 0], r * .92, turns=3 + end, th=.017)
    if end:
        pole(M, [.02, .15, -.55], [0, .80, -.03], .045, WET, seed=9, n=6)
    return M


def rope():
    """One metre of hand rope along +z, hanging through; the page stretches it."""
    M = Mesh(319)
    t = np.linspace(0, 1, 8)
    tube(M, np.stack([.015 * np.sin(t * 5), -.17 * 4 * t * (1 - t), t], 1), .021, 4, THATCH, (1.15, .98, .76))
    return M


def pile(v):
    """Pile of a landing stage; its top at 0.62 above the deck, or level with it."""
    M = Mesh(309 + v)
    top = .74 if v == 0 else -.02
    pole(M, [0, -5.0, 0], [0, top, 0], .145, WET, seed=5 + v, n=9, wob=.03, tip=.92, seg=1.1)
    if v == 0:
        lashing(M, [0, .30, 0], .135, turns=5, th=.022)
        q = M.parts[0]
        q['c'] = q['c'] * (1 + .5 * np.clip((q['p'][:, 1] - .6) * 9, 0, 1))[:, None]          # bleached head
    return M


def lamp_iron(M, x, y, z):
    """The lantern of the ways: iron cage, horn panes, rain hood."""
    wm.lantern(M, x, y, z, 1.35)
    tube(M, np.stack([x + np.cos(np.arange(8) / 8 * TAU) * .028, y + .285 + np.sin(np.arange(8) / 8 * TAU) * .028, np.full(8, z)], 1), .008, 4, closed=True)





def lanternpost(v):
    """Post at the way: 0 one arm forward, 1 two arms."""
    M = Mesh(312 + v)
    pole(M, [0, -.7, 0], [.03, 3.42, 0], .098, WET, seed=11 + v, n=9, wob=.045, tip=.78)
    for y in (.05,):
        stones(M, [(np.sin(a) * .22, y - .02, np.cos(a) * .22, .12) for a in np.arange(5) * 1.26], seed=v)
    arms = [(0, .75)] if v == 0 else [(-.70, 0), (.70, 0)]
    for x, z in arms:
        d = V(x, 0, z)
        M.beam(d * -.22 + V(.02, 3.10, 0), d * 1.12 + V(.02, 3.24, 0), .075, .085, WOOD, tint=WET, seg=.4, wob=.008)
        M.beam(d * .02 + V(.02, 2.58, 0), d * .62 + V(.02, 3.13, 0), .055, .06, WOOD, tint=WET, seg=.5)
        c = d * 1.0
        chain(M, [c[0], 3.18, c[2]], [c[0], 3.02, c[2]], .020, .006)
        lamp_iron(M, c[0], 2.72, c[2])
    lashing(M, [.02, 3.14, 0], .085, turns=3)
    M.beam([-.10, 3.50, 0], [.17, 3.42, 0], .30, .03, WOOD, tint=WET, seg=.2)                  # a shingle against the rain
    return M


def torchpost():
    M = Mesh(316)
    pole(M, [0, -.6, 0], [.02, 1.72, 0], .055, WET, seed=21, n=7)
    for k in range(5):
        a = k / 5 * TAU
        d = V(np.sin(a), 0, np.cos(a))
        tube(M, [d * .05 + V(0, 1.62, 0), d * .105 + V(0, 1.76, 0), d * .125 + V(0, 1.92, 0), d * .16 + V(0, 2.02, 0)], .010, 5)
    lathe_ring_y(M, 0, 1.80, 0, .115, .010, 12, 5)
    lathe_ring_y(M, 0, 1.94, 0, .130, .010, 12, 5)
    B = Mesh(317)
    for k in range(6):
        a = k / 6 * TAU + .3
        i = len(B.parts)
        wm.log(B, [np.sin(a) * .05, 1.70, np.cos(a) * .05], [np.sin(a + .5) * .07, 1.99 + .03 * (k % 3), np.cos(a + .5) * .07], .036, 6, BARK, tint=(.9, .8, .7), seg=.2)
        for q in B.parts[i:]:
            q['w'][:] = .75 + .04 * k
    return M, B


def watchtower(v):
    """Tower of poles: 0 look-out 8 m, 1 with a fire basket 10 m. Ladder on +z."""
    M, h, b, t = Mesh(320 + v), (8.0, 10.0)[v], 1.7, 1.25
    rng = M.rng
    at = lambda y: b + (t - b) * y / h
    for i, (sx, sz) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        pole(M, [sx * (b + .06), -.9, sz * (b + .06)], [sx * t, h + .1, sz * t], .155, WET, seed=30 + i, n=9, wob=.05, tip=.80, seg=1.0)
        stones(M, [(sx * b + rng.uniform(-.25, .25), .03, sz * b + rng.uniform(-.25, .25), .17) for _ in range(3)], seed=i + v)
    n = 3 + v
    for k in range(n):
        y0, y1 = .35 + k * (h - .8) / n, .35 + (k + 1) * (h - .8) / n
        f0, f1 = at(y0), at(y1)
        for j, (ax, az, bx, bz) in enumerate(((-1, 1, 1, 1), (1, 1, 1, -1), (1, -1, -1, -1), (-1, -1, -1, 1))):
            o = .10 * V(ax + bx, 0, az + bz) / 2
            if (j + k) % 2:
                ax, az, bx, bz = bx, bz, ax, az
            if not (j == 0 and k == 0):                                              # the way to the ladder is free
                pole(M, V(ax * f0, y0, az * f0) + o, V(bx * f1, y1 - .2, bz * f1) + o, .062, WET, seed=40 + k * 4 + j, n=6, seg=1.6)
            pole(M, V(ax * f1 * 1.12, y1, az * f1 * 1.12) - o * .2, V(bx * f1 * 1.12, y1, bz * f1 * 1.12) - o * .2, .070, WET, seed=60 + k * 4 + j, n=6, seg=1.6)
    for x in np.arange(-1.66, 1.7, .30):
        M.box(.285, .06, 3.62 + rng.uniform(-.12, .12), x, h - .02, rng.uniform(-.04, .04), WOOD, tint=np.array(SILVER) * rng.uniform(.75, 1.0), seg=1.2, wob=.008, cham=.12)
    for x in (-1.2, 1.2):
        pole(M, [x, h - .10, -1.9], [x, h - .10, 1.9], .085, WET, seed=70, n=7, seg=1.9)
    for i, (sx, sz) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        pole(M, [sx * 1.66, h - .2, sz * 1.66], [sx * 1.60, h + 2.35, sz * 1.60], .070, WET, seed=80 + i, n=7, seg=1.4)
    for j in range(4):
        M.push(yaw=j * np.pi / 2)
        x = -1.62
        while x < 1.55:
            w = rng.uniform(.17, .27)
            if not (j == 0 and abs(x + w / 2) < .42):
                M.beam([x + w / 2, h + .05 + rng.uniform(-.05, .02), 1.72], [x + w / 2 + rng.uniform(-.02, .02), h + 1.0 + rng.uniform(-.10, .08), 1.74], w * .96, .035, WOOD, up=(0, 0, 1), tint=np.array(SILVER) * rng.uniform(.70, 1.05), seg=1.2, wob=.006)
            x += w
        if j:
            M.beam([-1.7, h + .85, 1.68], [1.7, h + .82, 1.68], .09, .06, WOOD, up=(0, 0, 1), tint=WET, seg=1.2)
        pole(M, [-1.72, h + 2.30, 1.62], [1.72, h + 2.30, 1.62], .06, WET, seed=90 + j, n=6, seg=1.8)
        M.pop()
    M.push(0, h + 2.32, 0, np.pi / 4)
    cone_roof(M, [(.10, 1.72), (1.0, 1.12), (2.0, .48), (3.02, -.18)], 4, SHAKE, 2.0, 7 + v, jag=.05)
    M.pop()
    M.beam([0, h + 3.7, 0], [0, h + 4.35, 0], .10, .10, WOOD, tint=WET, taper=.4)
    for s in (-1, 1):
        pole(M, [s * .27, -.25, b + .62], [s * .25, h + .95, t + .42], .045, WET, seed=95 + s, n=6, seg=2)
    for y in np.arange(.35, h + .1, .36):
        z = b + .62 + (t + .42 - b - .62) * (y + .25) / (h + 1.2)
        M.beam([-.32, y + rng.uniform(-.02, .02), z], [.32, y + rng.uniform(-.02, .02), z], .05, .045, WOOD, tint=np.array(SILVER) * rng.uniform(.7, 1.0), seg=2)
    if v == 0:
        return M
    for k in range(6):
        a = k / 6 * TAU
        d = V(np.sin(a), 0, np.cos(a))
        tube(M, [d * .10 + V(0, h + .95, 0), d * .26 + V(0, h + 1.02, 0), d * .33 + V(0, h + 1.28, 0)], .016, 5)
    lathe_ring_y(M, 0, h + 1.12, 0, .29, .014, 14, 5)
    lathe_ring_y(M, 0, h + 1.28, 0, .335, .014, 14, 5)
    M.beam([0, h, 0], [0, h + .97, 0], .12, .12, WOOD, tint=WET)
    B = Mesh(330)
    for k in range(8):
        a = k * 2.4
        i = len(B.parts)
        wm.log(B, [np.sin(a) * .16, h + 1.05 + .02 * k, np.cos(a) * .16], [np.sin(a + 2.6) * .20, h + 1.24 + .03 * (k % 3), np.cos(a + 2.6) * .20], .05, 6, BARK, tint=(.9, .8, .7), seg=.3)
        for q in B.parts[i:]:
            q['w'][:] = .7 + .03 * k
    return M, B


# ------------------------------------------------------------------ shared: ruins

def rubble(M, rng, spots, lo=.28, hi=.62):
    for x, z in spots:
        block(M, rng.uniform(lo, hi), rng.uniform(lo * .7, hi * .6), rng.uniform(lo, hi * .8), x, -.10, z, rng.uniform(.66, .95), yaw=rng.uniform(0, 3), roll=rng.uniform(-.35, .35), pitch=rng.uniform(-.3, .3), cham=.22, wob=.03)


def ruinwall(v):
    """0: 6.5 m, high at its left end with a buttress · 1: 9 m with a window · 2: 6.5 m, two teeth."""
    M = Mesh(340 + v)
    rng = np.random.default_rng(70 + v)
    L, t = (6.5, 9.0, 6.5)[v], .86
    prof = (lambda x: 4.1 - 3.0 * (x / L) ** .8, lambda x: np.interp(x, [0, 1.6, 2.2, 4.2, 4.8, 6.6, 9], [3.4, 3.9, 3.7, 3.5, 2.7, 1.9, .9]), lambda x: np.interp(x, [0, 1.2, 2.4, 3.6, 4.8, 6.5], [1.2, 3.1, 1.6, 1.4, 2.6, .9]))[v]
    e, h, f = ragged(rng, L, prof)
    M.push(-L / 2, 0, 0)
    n0 = len(M.parts)
    masonry(M, L, f, t, seed=16 + v, tint=.93)
    if v == 1:                                                                       # a window: the faces open, reveals of cut stone
        x0, x1, y0, y1 = 2.35, 3.35, 1.05, 2.55
        for q in M.parts[n0:n0 + 2]:
            c = q['p'][q['t']].mean(1) - np.array([-L / 2, 0, 0])
            q['t'] = q['t'][~((c[:, 0] > x0) & (c[:, 0] < x1) & (c[:, 1] > y0) & (c[:, 1] < y1))]
        for s in (0, 1):
            for y in np.arange(y0 - .12, y1 - .05, .36):
                block(M, .30, .355, t + .10, (x0 - .02, x1 + .02)[s], y, 0, rng.uniform(.85, 1.08), cham=.12)
        block(M, 1.62, .22, t + .18, (x0 + x1) / 2, y0 - .20, 0, 1.0, cham=.14)
        for k in range(5):
            a = (k + .5) / 5 * np.pi
            M.push((x0 + x1) / 2 + np.cos(a) * .62, y1 + np.sin(a) * .42, 0, 0, 0, (a - np.pi / 2) * .8)
            M.box(.36, .42, t + .06, 0, -.2, 0, CUT, wob=.02, cham=.12, seg=.3, tint=np.ones(3) * rng.uniform(.82, 1.05), tex=1.5)
            M.pop()
    for i in range(len(h)):
        w = e[i + 1] - e[i]
        for s in (-1, 1):
            block(M, w * .97, .34, t * .50, (e[i] + e[i + 1]) / 2, h[i] - .22, s * t * .245, rng.uniform(.78, 1.1), yaw=rng.normal(0, .03), roll=rng.normal(0, .03), cham=.2, wob=.03)
        if rng.random() < .4:
            block(M, w * .6, .22, t * .5, (e[i] + e[i + 1]) / 2, h[i] + .10, rng.uniform(-.1, .1), rng.uniform(.75, 1.0), yaw=rng.uniform(-.5, .5), cham=.22, wob=.03)
    M.pop()
    if v == 0:
        for i in range(7):
            block(M, 1.15 - .05 * i, .40, 1.25 - .13 * i, -L / 2 + .55, -.35 + i * .395, .62 - .05 * i, rng.uniform(.8, 1.05), cham=.1)
    rubble(M, rng, [(rng.uniform(-L * .3, L * .48), rng.choice([-1, 1]) * rng.uniform(.72, 1.5)) for _ in range(9 + v * 2)])
    s = 1 if v != 1 else -1                                                          # ivy has taken one end
    for k in range(4):
        x = s * (L * .10 + k * .62)
        top = float(prof(np.clip(x + L / 2, 0, L)))
        creeper(M, [x, -.15, .85], lambda q, y, x=x: V(x + q, y, t / 2 + .05), top * (.98, .7, .9, .6)[k], .036 - .004 * k, seed=k + v * 5)
    return damp(M, 1.6)


def ruinarch():
    """The arch of the old dam road, whole but worn: opening 3.4 m."""
    M = Mesh(346)
    rng = np.random.default_rng(76)
    R, pier = 2.25, 1.1
    for s in (-1, 1):
        x, H = s * R, 3.0
        block(M, 1.62, 1.1, 1.72, x, -.72, 0, .85, cham=.08)
        block(M, 1.34, .26, 1.44, x, .36, 0, .95, cham=.2)
        y, k = .62, 0
        while y < H - .05:
            h = min(rng.uniform(.38, .56), H - y)
            for q in (-1, 1):
                if k % 2:
                    block(M, pier * .5, h * .99, pier + rng.uniform(-.04, .04), x + q * pier * .25, y, rng.uniform(-.015, .015), rng.uniform(.82, 1.12), cham=.10)
                else:
                    block(M, pier + rng.uniform(-.04, .04), h * .99, pier * .5, x + rng.uniform(-.015, .015), y, q * pier * .25, rng.uniform(.82, 1.12), cham=.10)
            y, k = y + h, k + 1
        block(M, 1.40, .24, 1.40, x, H, 0, .98, cham=.25)
    n = 13
    for k in range(n):
        a = (k + .5) / n * np.pi
        for q in (-1, 1):
            if (k, q) in ((9, 1), (10, 1)):
                continue
            drop = .10 if k == 6 else 0                                              # the keystone has slipped
            M.push(np.cos(a) * R, 3.24 + np.sin(a) * R - drop, q * .265, 0, 0, a - np.pi / 2)
            M.box(np.pi * R / n * rng.uniform(.96, 1.0), .66 + rng.uniform(-.04, .06), .53, 0, -.33, 0, CUT, wob=.02, cham=.11, seg=.3, tint=np.ones(3) * rng.uniform(.82, 1.1), tex=1.5)
            M.pop()
    for i, x in enumerate(np.arange(-2.6, 2.7, .74)):
        if i not in (2, 6):
            block(M, .72, .30, .96, x, 3.24 + np.sqrt(max(0, (R + .36) ** 2 - x * x)) * .99 - .06, 0, rng.uniform(.75, 1.0), roll=-x * .16, cham=.2, wob=.03)
    rubble(M, rng, [(3.4, .6), (3.0, 1.2), (-3.3, -.7), (3.7, -.5), (-1.6, 1.3), (2.2, -1.2)])
    for k, (x, h) in enumerate(((-2.65, 3.1), (-2.2, 2.4), (2.3, 2.7), (2.6, 1.8))):
        creeper(M, [x, -.15, .95], lambda q, y, x=x: V(x + np.clip(q, -.35, .35), y, .60), h, .040, seed=k + 20, wob=.10)
    return damp(M, 1.6)


def pier():
    """Square pier of the old waterworks, 6 m, with a worn capital."""
    M = Mesh(348)
    rng = np.random.default_rng(78)
    block(M, 1.5, 1.6, 1.5, 0, -1.3, 0, .82, cham=.06)
    y, k = .30, 0
    while y < 5.45:
        h = min(rng.uniform(.42, .62), 5.5 - y)
        w = 1.0 - .10 * y / 5.5
        if k % 3 == 1:
            for q in (-1, 1):
                block(M, w * .5, h * .99, w, q * w * .25, y, 0, rng.uniform(.78, 1.1), cham=.12)
        else:
            block(M, w + rng.uniform(-.03, .03), h * .99, w + rng.uniform(-.03, .03), rng.uniform(-.02, .02), y, rng.uniform(-.02, .02), rng.uniform(.78, 1.1), cham=.07)
        y, k = y + h, k + 1
    block(M, 1.20, .34, 1.20, 0, 5.48, 0, .95, cham=.22)
    block(M, 1.48, .30, 1.48, .03, 5.80, 0, .92, cham=.16, yaw=.03)
    block(M, .60, .24, .42, .3, 6.08, -.2, .8, yaw=.4, cham=.24)
    rubble(M, rng, [(.95, .5), (-.8, .9), (.4, -1.05)], .22, .42)
    for k in range(2):
        creeper(M, [(k - .5) * .5, -.15, .80], lambda q, y, k=k: V(np.clip((k - .5) * .5 + q, -.44, .44), y, .53 - .05 * y / 5.5), (4.6, 2.6)[k], .036, seed=k + 30, wob=.10)
    return damp(M, 1.4)


def ruintower():
    """Round tower broken open towards 2.2 rad: its wall stands 9 m at the back."""
    M = Mesh(350)
    rng = np.random.default_rng(80)
    R, t, gap, n = 3.1, .9, 2.2, 28
    A = np.arange(n + 1) / n * TAU
    da = lambda a: np.abs((a - gap + 3 * np.pi) % TAU - np.pi) / np.pi
    top = .6 + 7.6 * da(A[:-1] + np.pi / n) ** 1.4 * (1 + .16 * np.sin(np.arange(n) * 2.3)) + rng.uniform(-.2, .2, n)
    top[da(A[:-1] + np.pi / n) < .13] = -.4
    hgt = lambda a: top[np.clip((a % TAU / TAU * n).astype(int), 0, n - 1)]
    for s in (-1, 1):
        def face(u, v, s=s):
            a = u * TAU
            y = -1.2 + (hgt(np.minimum(a, TAU - 1e-6)) + 1.2) * v
            p = np.stack([np.sin(a) * R, y, np.cos(a) * R], 1)
            r = R + s * (t / 2 + .10 * np.clip(1 - y / 2.5, 0, 1)) + noise(p, 1.5, 3) * .06 + noise(p, 4, 5) * .025
            return np.stack([np.sin(a) * r, y, np.cos(a) * r], 1)
        M.grid(face, n * 3, 18, CUT, lambda u, v: (u * 9, -(-1.2 + (hgt(np.minimum(u * TAU, TAU - 1e-6)) + 1.2) * v) / 2.2), tint=np.array([.78, .82, .78]) * (1 if s > 0 else .8))
        q = M.parts[-1]
        out = np.stack([np.sin(q['p'][:, 0] * 0 + np.arctan2(q['p'][:, 0], q['p'][:, 2])), 0 * q['p'][:, 0], np.cos(np.arctan2(q['p'][:, 0], q['p'][:, 2]))], 1)
        if ((q['n'] * out).sum(1) * s).sum() < 0:
            q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    for i in range(n):
        if top[i] < 0:
            continue
        a = A[i] + np.pi / n
        M.push(np.sin(a) * R, 0, np.cos(a) * R, a)
        w = TAU * R / n
        for s in (-1, 1):
            block(M, w * 1.02, .36, t * .52, 0, top[i] - .24, s * t * .245, rng.uniform(.75, 1.08), roll=rng.normal(0, .03), cham=.18, wob=.03)
        for y in np.arange(top[i] - .6, max(top[i - 1], top[(i + 1) % n], -.2), -.42):       # torn ends
            pass
        lo = min(top[i - 1], top[(i + 1) % n])
        for y in np.arange(max(lo, 0) + .05, top[i] - .35, .40):
            sd = -1 if top[i - 1] <= top[(i + 1) % n] else 1
            block(M, .34, .385, t * 1.02, sd * (w / 2 - .12), y, 0, rng.uniform(.75, 1.05), cham=.16, wob=.025)
        M.pop()
    a, P = ring(20, 2.7, .10)
    M.add(np.vstack([[0, .16, 0], P]), [[0, 1 + i, 1 + (i + 1) % 20] for i in range(20)], np.vstack([[0, 0], P[:, [0, 2]] / 2]), ROCKS, tint=(.5, .52, .46), N=np.tile([0, 1, 0], (21, 1)))
    g = V(np.sin(gap), 0, np.cos(gap))
    rubble(M, rng, [tuple((g * rng.uniform(1.5, 5.0) + V(g[2], 0, -g[0]) * rng.normal(0, 1.2))[[0, 2]]) for _ in range(16)], .3, .8)
    rubble(M, rng, [tuple(rng.normal(0, 1.2, 2)) for _ in range(6)], .3, .6)
    for k in range(4):                                                               # beams of the lost floor
        a = gap + np.pi + (k - 1.5) * .42
        p = V(np.sin(a) * 2.8, 3.55, np.cos(a) * 2.8)
        M.beam(p, p - V(np.sin(gap + np.pi), 0, np.cos(gap + np.pi)) * rng.uniform(.5, 2.4) + V(0, rng.uniform(-.25, 0), 0), .24, .26, WOOD, tint=WETDARK, wob=.03)
    for k in range(4):
        a = gap + 1.9 + k * .75
        h = float(hgt(np.array([a]))[0])
        rr = lambda y: R + t / 2 + .10 * np.clip(1 - y / 2.5, 0, 1) + .08
        creeper(M, [np.sin(a) * 4.0, -.15, np.cos(a) * 4.0], lambda q, y, a=a: V(np.sin(a + q / R) * rr(y), y, np.cos(a + q / R) * rr(y)), h * (.9, .6, .8, .7)[k], .055, seed=k + 40)
    return damp(M, 2.0)


def lorry():
    """Low wagon with wooden sides for wooden rails."""
    M = Mesh(354)
    rng = M.rng
    for x in (-.42, .42):
        M.beam([x, .46, -.85], [x, .46, .85], .13, .16, WOOD, tint=WET)
    for z in (-.55, .55):
        tube(M, [[-.62, .27, z], [.62, .27, z]], .030, 6, tint=RUSTY)
        for x in (-.52, .52):
            for r, w_ in ((.27, .07), (.31, .025)):
                M.push(x + (.05 if r > .3 else 0) * np.sign(-x), .27, z, 0, 0, np.pi / 2)
                lathe(M, [(.0, -w_ / 2), (r, -w_ / 2), (r, w_ / 2), (.0, w_ / 2)], 14, METAL, tex=.6, tint=RUSTY)
                M.pop()
    for side in (-1, 1):
        for i in range(4):
            y = .58 + i * .17
            M.beam([side * (.50 + .05 * i), y, -.84], [side * (.50 + .05 * i), y + rng.uniform(-.015, .015), .84], .045, .165, WOOD, tint=np.array(WET) * rng.uniform(.8, 1.15), seg=.5, wob=.008)
            M.beam([-.52 - .05 * i, y, side * .82], [.52 + .05 * i, y, side * .82], .045, .165, WOOD, tint=np.array(WET) * rng.uniform(.8, 1.15), seg=.5, wob=.008)
        for z in (-.6, .6):
            iron(M, [V(side * .535, .50, z), V(side * .69, 1.24, z)], .05, .012, tint=RUSTY, up=(0, 0, 1))
    M.box(1.0, .06, 1.6, 0, .54, 0, WOOD, tint=WETDARK)
    return M


# ------------------------------------------------------------------ boats

def hull(z, L, hw, rise):
    """Cross-section of a flat moor punt at z: outer line from gunwale to gunwale."""
    t = np.abs(z) / (L / 2)
    w = hw * (1 - .42 * t ** 2.6)
    up = rise * t ** 2.4
    return w, up


def punt(v):
    """Irla's punts: flat bottom, square lifted ends, tarred. 0: pole and eel basket · 1: full of rain and leaves, a strake gone."""
    M = Mesh(360 + v)
    rng = M.rng
    L, hw, D = 4.7, .66, .44
    tint = np.array((.55, .50, .44) if v == 0 else (.72, .72, .66))

    def sheet(side, off, inner):
        def f(u, q):
            z = (u - .5) * (L - .06 * (off > 0))
            w, up = hull(z, L, hw, .34)
            if side == 0:
                x, y = (q * 2 - 1) * (w * .80 - off), up + off
            else:
                x, y = side * (w * (.80 + .20 * q) - off), up + (D * (1 - .10 * (np.abs(z) / L * 2) ** 2)) * q + off * (1 - q)
            return np.stack([x + 0 * z, y + .008 * np.sin(z * 5 + side), z], 1)
        gone = v == 1 and side == 1
        M.grid(f, 14, 4 if side else 3, PLANK, (lambda u, q: (u * L / 1.3, .02 + q * .35)) if side else (lambda u, q: (u * L / 1.3, .4 + q * .5)), tint=tint * (.72 if inner else 1))
        p = M.parts[-1]
        want = V(side, .15, 0) if side else V(0, -1, 0)
        if inner:
            want = -want
        if (p['n'] @ want).sum() < 0:
            p['t'], p['n'] = p['t'][:, ::-1], -p['n']
        if gone:
            c = p['p'][p['t']].mean(1)
            p['t'] = p['t'][~((c[:, 2] > .35) & (c[:, 2] < 1.75) & (c[:, 1] > .24))]
    for side in (-1, 0, 1):
        sheet(side, 0, False)
        sheet(side, .032, True)
    z = np.linspace(-L / 2, L / 2, 9)
    for s in (-1, 1):                                                                # rubbing strake
        w, up = hull(z, L, hw, .34)
        P = np.stack([s * w, up + D * (1 - .10 * (np.abs(z) / L * 2) ** 2), z], 1)
        for a, b in zip(P, P[1:]):
            if v == 1 and s > 0 and .3 < (a[2] + b[2]) / 2 < 1.7:
                continue
            M.beam(a, b + (b - a) * .02, .055, .06, WOOD, tint=tint * 1.35, seg=2, caps=False, wob=.002)
        zz = s * L / 2
        w, up = hull(np.array([zz]), L, hw, .34)
        M.beam([-w[0], up[0] + .20, zz], [w[0], up[0] + .20, zz], .05, .42, WOOD, tint=tint, seg=.4)
    for zz in (-1.35, .15, 1.45):
        w, up = hull(np.array([zz]), L, hw, .34)
        M.beam([-w[0] * .94, up[0] + .30, zz], [w[0] * .94, up[0] + .30, zz], .24, .04, WOOD, tint=tint * 1.45, seg=.5)
    for zz in (-1.9, -.6, .8, 1.95):
        w, up = hull(np.array([zz]), L, hw, .34)
        for s in (-1, 1):
            M.beam([s * w[0] * .78, up[0] + .05, zz], [s * w[0] * .96, up[0] + D - .03, zz], .05, .05, WOOD, tint=tint * 1.2, seg=2)
    lathe_ring_y(M, 0, .40 + .30, L / 2 - .06, .05, .010, 10, 4, tint=RUSTY)
    if v == 0:
        pole(M, [-.35, .52, -2.7], [.18, .66, 2.2], .026, SPLINT, WOOD, 6, seed=2, tip=.8, seg=1.2)
        t = np.linspace(0, 1, 7)
        r = np.array([.05, .13, .17, .17, .16, .13, .10])
        M.push(.12, .20, .85, .5, 0, 0)
        tube(M, np.stack([0 * t, .12 + 0 * t, t * .9 - .45], 1), r, 10, THATCH, (1.0, .85, .62))
        M.pop()
        lashing(M, [.0, .36, 1.45], .10, (1, 0, 0), 4, .018)
    else:
        w = .50
        M.quad([-w, .135, 1.5], [w, .135, 1.5], [w, .135, -1.5], [-w, .135, -1.5], METAL, uv=((0, 0), (1, 0), (1, 3), (0, 3)), tint=(.10, .12, .09), N=np.tile([0, 1, 0], (4, 1)))
    return M


def wreck():
    """What is left of a boat: keel, ribs, the lowest strakes, green all over."""
    M = Mesh(364)
    rng = M.rng
    L = 4.6
    tint = np.array(MOSSY) * .85
    M.beam([0, .02, -L / 2], [0, .02, L / 2], .14, .16, WOOD, tint=tint, wob=.02)
    for e in (-1, 1):
        limb(M, [[0, .0, e * L / 2 * .95], [0, .35, e * L / 2 * 1.06], [0, .80 + .12 * e, e * L / 2 * 1.10]], [.085, .075, .05], 7, WOOD, tint, .8, .08, cut=True, moss=.6)
    zs = np.linspace(-1.9, 1.9, 8)
    form = lambda z: .82 * (1 - (abs(z) / 2.35) ** 2.4)
    for i, z in enumerate(zs):
        for s in (-1, 1):
            k = rng.uniform(.55, 1.0)
            w = form(z)
            P = [[0, .10, z], [s * w * .55, .13, z], [s * w * .88, .30, z], [s * w * 1.0, .30 + .36 * k, z + .03]]
            limb(M, P[:4 if k > .62 else 3], [.045, .045, .04, .03][:4 if k > .62 else 3], 6, WOOD, tint * rng.uniform(.85, 1.15), .7, .1, seed=i, cut=True, moss=.7, seg=.2)
    for s, y, f, a, b in ((-1, .16, .62, -2.0, 2.0), (1, .16, .62, -2.0, 1.2), (-1, .30, .88, -1.7, 1.9), (1, .30, .88, -1.9, .2), (-1, .48, .98, -.6, 1.7)):
        z = np.linspace(a, b, 7)
        P = [V(s * (form(q) * f + .03), y + .05 * (abs(q) / 2) ** 2, q) for q in z]
        for p, q in zip(P, P[1:]):
            M.beam(p, q + (q - p) * .02, .035, .17, WOOD, tint=tint * rng.uniform(.8, 1.1), seg=2, caps=True, wob=.004)
    return M


# ------------------------------------------------------------------ chapter 3: the ferry

def winch():
    """Irla's winch at the landing: two cheeks, a drum full of rope, cranks on both sides. 0 stands, 1 turns about x at y 0.92."""
    M = Mesh(370)

    def stand():
        for s in (-1, 1):
            for z in (-.52, .52):
                M.beam([s * .62, -.35, z], [s * .60, 1.16, z * .12], .13, .15, WOOD, tint=WET, wob=.012)
            M.beam([s * .62, .22, -.50], [s * .62, .22, .50], .11, .13, WOOD, tint=WET)
            M.beam([s * .60, .84, -.20], [s * .60, .84, .20], .15, .20, WOOD, tint=(.80, .74, .66))
            M.beam([s * .62, .02, -.85], [s * .62, .02, .85], .17, .16, WOOD, tint=WETDARK)
        M.beam([-.8, .10, -.62], [.8, .10, -.62], .15, .13, WOOD, tint=WET)
        M.beam([-.8, .10, .62], [.8, .10, .62], .15, .13, WOOD, tint=WET)
        stones(M, [(-.85, .06, .8, .16), (.9, .05, -.7, .18), (.8, .05, .85, .14)], seed=2)
        for x, z, r in ((.46, .16, .10),):                                          # the bearing is stuffed with moss
            lump(M, [x, .80, z], r, PLASTER, (.20, .26, .08), seed=3, n=6, sq=(1, .6, 1))
        M.push(-1.02, .0, .35, .3)
        tube(M, np.stack([np.cos(np.linspace(0, 19, 60)) * np.linspace(.30, .20, 60), np.linspace(.02, .12, 60), np.sin(np.linspace(0, 19, 60)) * np.linspace(.30, .20, 60)], 1), .021, 5, THATCH, (1.2, 1.0, .75))
        M.pop()
    piece(M, 0, stand)

    def turns():
        M.push(0, .92, 0)
        tube(M, [[-.52, 0, 0], [-.50, 0, 0], [.50, 0, 0], [.52, 0, 0]], .13, 12, WOOD, WET)
        tube(M, [[-.98, 0, 0], [.98, 0, 0]], .032, 8, tint=RUSTY)
        for s in (-1, 1):
            M.push(s * .50, 0, 0, 0, 0, np.pi / 2)
            lathe(M, [(.0, -.025), (.29, -.025), (.29, .025), (.0, .025)], 16, WOOD, tex=.9, tint=WET)
            M.pop()
            a = 0 if s > 0 else np.pi
            d = V(0, np.cos(a), np.sin(a))
            M.beam(V(s * .92, 0, 0) - d * .06, V(s * .94, 0, 0) + d * .40, .05, .035, METAL, up=(1, 0, 0), tint=RUSTY)
            tube(M, [V(s * .90, 0, 0) + d * .37, V(s * 1.24, 0, 0) + d * .37], .026, 7, WOOD, SPLINT)
            iron(M, [V(s * .50, 0, 0) - d * .24, V(s * .50, 0, 0) + d * .24], .045, .012, tint=RUSTY, up=(1, 0, 0))
        t = np.linspace(0, 11, 11 * 9 + 1)
        r = .155 + .03 * (np.abs(((t / 5.5) % 2) - 1) < .86)
        tube(M, np.stack([-.42 + .84 * np.abs((t / 11 * 1) % 2 - 0), np.cos(t * TAU) * r, np.sin(t * TAU) * r], 1), .034, 5, THATCH, (1.25, 1.05, .8))
        M.pop()
    piece(M, 1, turns)
    return M


def raft():
    """The ferry: eight logs, boards across, a rail at three sides, lantern, eel basket. Deck at y 0.24, the water stands at y 0."""
    M = Mesh(374)
    rng = M.rng
    for i in range(8):
        x = -1.54 + i * .44
        e = rng.uniform(-.12, .12)
        pole(M, [x, -.02 + rng.uniform(-.02, .02), -2.75 + e], [x, -.02, 2.75 + e], .215, (.62, .58, .52), PINEBARK, 9, seed=100 + i, wob=.02, tip=.90, seg=1.4)
    for z in np.arange(-2.35, 2.4, .335):
        M.beam([-1.72 + rng.uniform(-.06, .06), .205, z], [1.72 + rng.uniform(-.06, .06), .205 + rng.uniform(-.01, .01), z + rng.uniform(-.015, .015)], .31, .055, WOOD, tint=np.array(SILVER) * rng.uniform(.72, 1.02), wob=.01, seg=.7, tex=1.0)
    for z in (-2.45, 2.45):
        pole(M, [-1.8, .27, z], [1.8, .27, z], .070, WET, seed=int(z) + 120, n=7, seg=1.5)
        for x in np.arange(-1.54, 1.6, .88):
            lashing(M, [x, .24, z], .10, (1, 0, 0), 2, .017)
    posts = [(-1.62, -2.1), (-1.62, 0), (-1.62, 2.1), (1.62, -2.1), (1.62, 0), (1.62, 2.1)]
    for i, (x, z) in enumerate(posts):
        pole(M, [x, .1, z], [x, 1.24, z], .052, WET, seed=130 + i, n=7)
        lashing(M, [x, 1.12, z], .048, turns=2)
    for s in (-1, 1):
        for a, b in ((-2.1, 0), (0, 2.1)):
            t = np.linspace(0, 1, 7)
            tube(M, np.stack([np.full(7, s * 1.62), 1.12 - .13 * np.sin(t * np.pi), a + (b - a) * t], 1), .022, 5, THATCH, (1.25, 1.05, .8))
    pole(M, [1.45, .2, 2.2], [1.50, 2.75, 2.25], .055, WET, seed=140, n=7)
    M.beam([1.50, 2.62, 2.25], [1.02, 2.70, 2.05], .05, .055, WOOD, tint=WET, seg=.5)
    chain(M, [1.06, 2.67, 2.07], [1.06, 2.56, 2.07], .020, .006)
    lamp_iron(M, 1.06, 2.26, 2.07)
    M.push(-1.1, .23, 1.6, .4)
    wv.basket(M, 0, 0, 0, .30, .46)
    M.pop()
    M.push(-1.05, .23, -1.75, .9)
    tube(M, np.stack([np.cos(np.linspace(0, 25, 70)) * np.linspace(.34, .18, 70), np.linspace(.02, .16, 70), np.sin(np.linspace(0, 25, 70)) * np.linspace(.34, .18, 70)], 1), .024, 5, THATCH, (1.2, 1.0, .75))
    M.pop()
    pole(M, [.9, .28, -2.6], [1.25, .33, 2.0], .030, SPLINT, WOOD, 6, seed=150, seg=2)
    return M


def sconce(M, x, y, z, front=1):
    """Iron basket on a bracket; its fire burns at y (the game's flame)."""
    f = front
    iron(M, [V(x, y - .55, z), V(x, y - .55, z + f * .12), V(x, y - .28, z + f * .20)], .05, .03, tint=RUSTY)
    for k in range(6):
        a = k / 6 * TAU
        d = V(np.sin(a), 0, np.cos(a))
        c = V(x, 0, z + f * .20)
        tube(M, [c + d * .05 + V(0, y - .30, 0), c + d * .12 + V(0, y - .20, 0), c + d * .15 + V(0, y + .02, 0)], .010, 4)
    lathe_ring_y(M, x, y - .04, z + f * .20, .15, .010, 12, 4)
    lump(M, [x, y - .14, z + f * .20], .11, PLASTER, (.05, .042, .036), seed=3, n=6, sq=(1, .8, 1))


def draw_frame():
    """Portal of a drawbridge, posts 5.7 m apart, chains over its beam; bridge towards +z."""
    M = Mesh(378)
    for s in (-1, 1):
        M.beam([s * 2.85, -1.0, 0], [s * 2.82, 4.72, 0], .27, .29, WOOD, tint=WET, wob=.02)
        M.beam([s * 2.85, -.1, -1.25], [s * 2.83, 2.5, -.10], .18, .19, WOOD, tint=WETDARK, wob=.015)
        M.beam([s * 2.78, 3.45, .02], [s * 1.95, 4.42, .02], .16, .17, WOOD, tint=WET)
        iron(M, [V(s * 2.85, 3.9, .16), V(s * 2.85, 4.75, .16)], .10, .014, tint=RUSTY)
        for dz in (-1, 1):                                                           # iron wheel for the chain
            pass
        M.push(s * 2.32, 4.98, .02, 0, 0, np.pi / 2)
        lathe(M, [(.0, -.05), (.20, -.05), (.16, 0), (.20, .05), (.0, .05)], 14, METAL, tex=.6, tint=RUSTY)
        M.pop()
        block(M, .80, .55, .80, s * 2.85, -.25, 0, .85, LICHEN)
    M.beam([-3.25, 4.60, 0], [3.25, 4.63, 0], .30, .30, WOOD, tint=WET, wob=.02)
    return M


def draw_chain():
    """Chain of one metre along +z, stretched by the page."""
    M = Mesh(379)
    chain(M, [0, 0, 0], [0, 0, 1], .050, .016)
    return M


def draw_weight():
    """Stone that pulls the bridge up, hung at y 0."""
    M = Mesh(380)
    boulderish(M, .56, .60, .46, 7, n=(5, 5, 4), disp=.05, y0=0, arch=.1)
    q = M.parts[-1]
    q['p'][:, 1] -= .95
    for a in (0, np.pi / 2):
        M.push(0, -.66, 0, a)
        t = np.linspace(0, TAU, 13)[:-1]
        tube(M, np.stack([np.cos(t) * .31, np.sin(t) * .33, 0 * t], 1), .022, 5, METAL, RUSTY, closed=True)
        M.pop()
    chain(M, [0, -.36, 0], [0, .05, 0], .045, .015)
    return M


# ------------------------------------------------------------------ chapter 3: peat cutters

def brick(M, rng, x, y, z, yaw, s=1.0, cheap=True):
    was, M.cheap = M.cheap, cheap
    c, q = np.cos(yaw), np.sin(yaw)
    l = .165 * s * rng.uniform(.88, 1.08)
    M.beam([x - c * l, y, z + q * l], [x + c * l, y + rng.uniform(-.012, .012), z - q * l], .155 * s, .115 * s, PLASTER, tint=np.array(PEAT) * rng.uniform(.70, 1.55), tex=.8)
    M.cheap = was


def peat():
    """A stack of peat set up to dry, built like a beehive, a few sods fallen off."""
    M = Mesh(384)
    rng = M.rng
    R, H = 1.55, 1.75
    rows = 13
    for i in range(rows):
        y = i * .122
        rad = lambda y: R * np.sqrt(max(0, 1 - (y / H) ** 2.3)) + .04
        r = rad(y)
        n = max(3, int(TAU * r / .345))
        for k in range(n):
            a = (k + .5 * (i % 2)) / n * TAU
            if i > 4 and rng.random() < .05:
                continue
            brick(M, rng, np.sin(a) * (r + rng.normal(0, .022)), y + .05 + rng.normal(0, .008), np.cos(a) * (r + rng.normal(0, .022)), a + rng.normal(0, .16))
        a, P = ring(14, max(.05, r - .07), y)                                           # dark heart
        if i % 2 == 0:
            Q = ring(14, max(.05, rad(y + .244) - .07), y + .244)[1]
            M.add(np.vstack([P, Q]), [t for j in range(14) for t in ([j, (j + 1) % 14, 14 + (j + 1) % 14], [j, 14 + (j + 1) % 14, 14 + j])], np.zeros((28, 2)), PLASTER, tint=(.03, .024, .02))
    for k in range(10):
        a, d = rng.uniform(0, TAU), rng.uniform(1.75, 2.3)
        brick(M, rng, np.sin(a) * d, .05, np.cos(a) * d, rng.uniform(0, 3), cheap=False)
    lump(M, [0, 1.53, 0], .55, PLASTER, (.15, .17, .08), seed=4, n=10, sq=(1.25, .45, 1.25), tex=.6)          # a lid of turf
    return M


def peatrow():
    """Sods set up in little tents, two metres of a drying row, and the spade."""
    M = Mesh(386)
    rng = M.rng
    for i in range(9):
        z = -1.0 + i * .25
        for s in (-1, 1):
            M.push(s * .085, .125, z, 0, 0, s * .52)
            brick(M, rng, 0, 0, 0, np.pi / 2 + rng.normal(0, .08), 1.05, False)
            M.pop()
        if i % 2 == 0:
            brick(M, rng, 0, .30, z + .1, np.pi / 2 + rng.normal(0, .15))
    return M


def peatspade():
    M = Mesh(387)
    pole(M, [0, .28, 0], [.02, 1.28, 0], .021, SPLINT, WOOD, 6, seed=3)
    M.beam([-.12, 1.28, 0], [.16, 1.28, 0], .045, .04, WOOD, tint=SPLINT, seg=.2)
    M.beam([0, -.06, 0], [0, .32, 0], .17, .022, METAL, up=(0, 0, 1), tint=IRON, seg=.15)
    M.beam([.10, .0, .07], [.10, .26, .07], .02, .16, METAL, tint=IRON, seg=.3)
    return M


# ------------------------------------------------------------------ chapter 3: dam and lock

def schott():
    """The bulkhead that holds the water: posts, stop planks, struts and clay, 7 m along x. Every piece can fly."""
    M = Mesh(390)
    rng = M.rng
    k = [0]

    def P(fn, *a, **kw):
        k[0] += 1
        piece(M, k[0], lambda: fn(*a, **kw))
    B = lambda a, b, w, h, t=WET, **kw: P(M.beam, a, b, w, h, WOOD, tint=np.array(t) * rng.uniform(.85, 1.15), wob=.018, cham=.16, **kw)
    for x in (-3.3, -1.1, 1.1, 3.3):
        B([x, -.5, 0], [x + rng.uniform(-.05, .05), 2.05 + rng.uniform(-.08, .12), 0], .26, .28, WETDARK)
        B([x + .02, -.15, 1.35], [x, 1.52, .12], .17, .18)
    for i in range(6):
        y = .10 + i * .315
        j = (-1.1, 1.1)[i % 2]
        for a, b in ((-3.55, j - .012), (j + .012, 3.55)):
            B([a, y, -.21], [b, y + rng.uniform(-.02, .02), -.21], .11, .305, np.array(WET) * (1 - .30 * (i < 3)) * (np.array([.75, .95, .60]) if i < 3 else 1), seg=.6)
    B([-3.7, 1.98, -.05], [3.7, 1.93, -.05], .30, .13, SILVER)
    for x, z, r in ((-2.4, -.55, .46), (-1.2, -.62, .42), (0, -.60, .50), (1.3, -.58, .44), (2.5, -.55, .47)):
        P(lump, M, [x, .12, z], r, ROCKS, (.42, .36, .28), seed=int(x * 7) + 40, n=7, sq=(1.5, .62, .8), tex=1.6)
    for x, y in ((-1.9, 1.30), (2.1, .98)):                                         # boards nailed over the leaks
        P(M.beam, [x - .75, y, -.30], [x + .7, y + .22, -.30], .045, .24, WOOD, tint=SPLINT, wob=.008, seg=.5)
    P(chain, M, [-1.0, 1.75, .18], [1.0, 1.60, .18], .05, .016)
    return M


GAP = 2.3


def lock():
    """Frame of the lock gate: two piers of worked stone, tall guides, the drum on its beam. Passage 4.6 m along z."""
    M = Mesh(394)
    rng = np.random.default_rng(84)
    for s in (-1, 1):
        x = s * 3.28
        y, k = -1.6, 0
        while y < 3.25:
            h = .52
            w, d = 1.92 - .04 * max(0, y), 2.05 - .05 * max(0, y)
            for q in (-1, 1):
                if k % 2:
                    block(M, w * .5, h * .992, d + rng.uniform(-.03, .03), x + q * w * .25, y, 0, rng.uniform(.76, 1.06), cham=.08)
                else:
                    block(M, w + rng.uniform(-.03, .03), h * .992, d * .5, x, y, q * d * .25, rng.uniform(.76, 1.06), cham=.08)
            y, k = y + h, k + 1
        block(M, 2.12, .26, 2.25, x, y, 0, .98, cham=.18)
        top = y + .26
        for z in (-.26, .26):                                                        # guides, the gate runs between them
            M.beam([s * (GAP + .12), -.8, z], [s * (GAP + .12), 7.30, z], .24, .20, WOOD, tint=WET, wob=.012)
        M.beam([s * 3.75, top - .1, 0], [s * (GAP + .22), 6.2, 0], .20, .22, WOOD, tint=WET)
        M.beam([s * (GAP + .12), 7.05, -.55], [s * (GAP + .12), 7.05, .55], .20, .24, WOOD, tint=WET)
        iron(M, [V(s * (GAP + .12), 1.2, .38), V(s * (GAP + .12), 2.4, .38)], .16, .016, tint=RUSTY)
        lathe_ring_y(M, s * 3.0, 1.5, 1.05, .10, .018, 12, 5, tint=RUSTY)
        sconce(M, s * 3.2, 3.2, .93)
    for z in (-.42, .42):
        M.beam([-3.0, 7.30, z], [3.0, 7.33, z], .22, .28, WOOD, tint=WET, wob=.02)
    M.beam([-2.35, -.75, 0], [2.35, -.75, 0], .5, 1.30, WOOD, tint=WETDARK)              # sill, level with the ground
    for x in np.arange(-2.9, 3.0, .66):                                              # small roof over the drum
        M.beam([x, 8.28, 0], [x, 7.42, .98], .07, .09, WOOD, tint=WET, seg=2)
        M.beam([x, 8.28, 0], [x, 7.42, -.98], .07, .09, WOOD, tint=WET, seg=2)
    for s in (-1, 1):
        for i in range(5):
            t0, t1 = i / 5, (i + 1.18) / 5
            y0, y1 = 8.36 - .98 * t0, 8.36 - .98 * t1 + .03
            z0, z1 = s * 1.12 * t0, s * 1.12 * t1
            u = lambda u, v: np.stack([(u - .5) * 6.5 + .02 * np.sin(v * 9), y0 + (y1 - y0) * v + .018 * np.sin(u * 23 + i * 2), z0 + (z1 - z0) * v], 1)
            M.grid(u, 9, 1, SHAKE, lambda a, b, i=i: (a * 3.25 + i * .37, i * .111 + b * .13), tint=np.array([.80, .84, .74]) * rng.uniform(.85, 1.1), flip=s < 0)
            if (M.parts[-1]['n'][:, 1]).sum() < 0:
                M.parts[-1]['t'], M.parts[-1]['n'] = M.parts[-1]['t'][:, ::-1], -M.parts[-1]['n']
        M.beam([s * 2.9, 7.30, 0], [s * 2.9, 8.30, 0], .12, .12, WOOD, tint=WET)
    M.beam([-3.3, 8.38, 0], [3.3, 8.38, 0], .20, .07, WOOD, tint=SILVER, seg=.8)
    for z in (-.99, .99):
        M.quad(*[[a, b, z * .98] for a, b in ((-3.2, 7.36), (3.2, 7.36), (3.2, 7.40), (-3.2, 7.40))][::1 if z > 0 else -1], WOOD, tint=WETDARK)
    return damp(M, 2.2)


def lock_gate():
    """0: the board that is lifted, 4.5 × 3.35 m · 1: drum and wheel, turning about x at y 6.62."""
    M = Mesh(396)
    rng = M.rng

    def board():
        for i in range(10):
            y = .02 + i * .335
            wetk = np.clip(1.25 - i * .10, 0, 1)
            M.beam([-2.36, y + .165, 0], [2.36, y + .165 + rng.uniform(-.01, .01), 0], .15, .328, WOOD, tint=(np.array(WET) * (1 - wetk) + np.array([.42, .52, .32]) * wetk) * rng.uniform(.85, 1.15), wob=.012, seg=.6, cham=.10)
        for z in (-.12, .12):
            for x in (-1.75, 0, 1.75):
                M.beam([x, .04, z], [x, 3.40, z], .20, .11, WOOD, tint=WET, seg=.8, up=(0, 0, 1))
            for y in (.55, 1.70, 2.85):
                iron(M, [V(-2.25, y, z * 1.55), V(2.25, y, z * 1.55)], .02, .10, tint=RUSTY, up=(0, 1, 0), seg=1.5)
                for x in (-1.75, 0, 1.75):
                    rivet(M, x, y, z * 1.65, .035, 2, np.sign(z), RUSTY)
        for x in (-1.2, 1.2):
            lathe_ring_y(M, x, 3.44, 0, .09, .022, 10, 5, tint=RUSTY)
        for k in range(26):                                                          # weed hangs from it
            x, y, z = rng.uniform(-2.2, 2.2), rng.uniform(.3, 1.7), rng.choice([-1, 1]) * .095
            l = rng.uniform(.18, .5)
            M.quad([x - .03, y, z], [x + .03, y, z], [x + .02, y - l, z * 1.35], [x - .015, y - l * .9, z * 1.35], PLASTER, tint=(.10, .15, .05), N=np.tile([0, .3, np.sign(z)], (4, 1)))
            M.parts[-1]['t'] = np.concatenate([M.parts[-1]['t'], M.parts[-1]['t'][:, ::-1]])
    piece(M, 0, board)

    def drum():
        M.push(0, 6.62, 0)
        tube(M, [[-2.9, 0, 0], [3.35, 0, 0]], .055, 8, tint=RUSTY)
        tube(M, [[-1.75, 0, 0], [1.75, 0, 0]], .17, 12, WOOD, WET)
        for x in (-1.2, 1.2):
            t = np.linspace(0, 4, 33)
            tube(M, np.stack([x - .16 + .08 * t, np.cos(t * TAU) * .20, np.sin(t * TAU) * .20], 1), .030, 4, tint=RUSTY)
        x, R = 3.2, .82
        n = 16
        for k in range(n):
            a, b = k / n * TAU, (k + 1.02) / n * TAU
            M.beam([x, np.cos(a) * R, np.sin(a) * R], [x, np.cos(b) * R, np.sin(b) * R], .09, .08, WOOD, up=(1, 0, 0), tint=WET, seg=2, caps=False, wob=.002)
            if k % 2 == 0:
                M.beam([x, 0, 0], [x, np.cos(a) * (R + .20), np.sin(a) * (R + .20)], .06, .055, WOOD, up=(1, 0, 0), tint=SILVER, seg=2)
        M.pop()
    piece(M, 1, drum)
    return M


def gallow():
    """Two leaning props with a beam at the lock, a lantern on a hook."""
    M = Mesh(398)
    w, h = 3.6, 3.1
    for s in (-1, 1):
        M.beam([s * (w / 2 + .14), -.8, 0], [s * w / 2, h, 0], .29, .29, WOOD, tint=WET, wob=.025)
        M.beam([s * w / 2, h - .95, 0], [s * (w / 2 - .9), h + .02, 0], .17, .18, WOOD, tint=WET)
        stones(M, [(s * (w / 2 + .3), .03, .25, .19), (s * (w / 2 - .1), .03, -.3, .16)], seed=int(s) + 3)
    M.beam([-w / 2 - .45, h + .16, 0], [w / 2 + .45, h + .18, 0], .30, .31, WOOD, tint=WET, wob=.02)
    chain(M, [w / 2 - .5, h + .02, .0], [w / 2 - .5, h - .30, .0], .030, .009)
    lamp_iron(M, w / 2 - .5, h - .60, .0)
    lashing(M, [-.6, h + .17, 0], .17, (1, 0, 0), 5, .022)
    tube(M, np.stack([np.full(9, -.6) + .02 * np.sin(np.arange(9)), np.linspace(h, 1.0, 9), np.linspace(.16, .19, 9)], 1), .020, 5, THATCH, (1.2, 1.0, .75))
    return M


# ------------------------------------------------------------------ chapter 3: the tower of Moorwacht

TOWER = dict(floor=12.15, slot=(1.05, 9.6), windows=[(1.15, 3.1), (-1.0, 3.6), (.62, 6.1), (2.35, 6.0), (-1.75, 6.5), (3.6, 3.3), (-.62, 8.0), (3.0, 8.2)])


def moorturm():
    """Half sunk in the lake: y 0 is the water. +z looks at the bank where the channel of the fire arrives. Leans a little."""
    M, W, B, F = Mesh(400), Mesh(401), Mesh(402), Mesh(403)
    rng = np.random.default_rng(90)
    lean = lambda Q: Q.push(0, 0, 0, 0, -.018, .034)
    for Q in (M, W, B, F):
        lean(Q)
    prof = [(6.45, -3.2), (6.15, -.4), (5.75, 2.0), (5.30, 5.0), (5.02, 8.0), (4.95, 9.7)]
    R = lambda y: np.interp(y, [q[1] for q in prof], [q[0] for q in prof])
    y0, y1 = TOWER['slot']
    holes = [(0.0, y0, .92, y1 - y0)] + [(a, y, .52, 1.25) for a, y in TOWER['windows']]

    def shade(A, Y):
        q = np.stack([np.sin(A) * 5, Y, np.cos(A) * 5], 1)
        streak = np.clip(noise(q * [1.2, .12, 1.2], 1.0, 5) * 1.5, 0, 1) * np.clip((Y + 1) / 7, .15, 1)
        moss = np.clip(noise(q, .42, 9) * 1.6 + .25, 0, 1) * np.clip(1.25 - Y / 7.0, 0, 1)
        return (.90 - .40 * streak[:, None]) * (1 - moss[:, None] * np.array([.36, .14, .50]))
    M.lod = 0
    rounds(M, prof, 1, CUT, 2.3, holes, .55, .10, 13, .62, shade=shade, bulge=.10)
    for a, y, w, h in holes:                                                         # dark behind every opening; a frame of cut stone
        r = R(y + h / 2)
        M.push(0, 0, 0, a)
        M.quad([-w / 2 - .05, y - .05, r - .60], [w / 2 + .05, y - .05, r - .60], [w / 2 + .05, y + h + .05, r - .66], [-w / 2 - .05, y + h + .05, r - .66], WOOD, tint=(.035, .033, .032))
        if h < 2:
            i = len(W.parts)
            W.push(0, 0, 0, a)
            W.quad([-w / 2, y, r - .54], [w / 2, y, r - .54], [w / 2, y + h, r - .58], [-w / 2, y + h, r - .58], PLASTER, uv=((0, .3), (.3, .3), (.3, 0), (0, 0)), tint=(1, .8, .5), glow=.7)
            W.pop()
            W.parts[-1]['w'][:] = TOWER['windows'].index((a, y)) / 255
            for s in (-1, 1):
                for j in range(3):
                    block(M, .26, h / 3 * .98, .40, s * (w / 2 + .11), y + j * h / 3, R(y + j * h / 3) - .09, rng.uniform(.85, 1.1), cham=.12)
            block(M, w + .62, .26, .46, 0, y + h, R(y + h) - .10, 1.0, cham=.14)
            block(M, w + .50, .16, .50, 0, y - .16, R(y) - .06, 1.0, cham=.16)
        M.pop()
    for y, th, out in ((4.55, .34, .16), (9.55, .40, .22)):                               # courses round the tower
        n = 40
        for k in range(n):
            a = (k + .5) / n * TAU
            if min(a, TAU - a) * R(y) < .62 or (y < 5 and k in (17, 18, 27)):
                continue
            M.push(0, 0, 0, a)
            block(M, TAU * R(y) / n * .99, th + rng.uniform(-.02, .02), .42, 0, y, R(y) + out - .20, rng.uniform(.78, 1.05), cham=.10, seg=.6)
            M.pop()
    hole = 2.45                                                                      # the crown has fallen in on this side
    gone = lambda a, w: abs((a - hole + np.pi) % TAU - np.pi) < w
    n = 30
    for k in range(n):                                                               # corbels, walk, parapet
        a = (k + .5) / n * TAU
        M.push(0, 0, 0, a)
        if not gone(a, .30):
            block(M, .42, .62, .95, 0, 9.92, 5.05, rng.uniform(.75, 1.0), cham=.12, seg=.5)
        if not gone(a, .42):
            block(M, TAU * 5.35 / n * .985, .42, 1.15, 0, 10.50, 5.10, rng.uniform(.75, 1.05), cham=.09, seg=.6)
        if not gone(a, .75) and k % 3 != 1:
            h = rng.uniform(.75, .95) if rng.random() > .2 else .4
            block(M, TAU * 5.45 / n * .95, h, .52, 0, 10.90, 5.38, rng.uniform(.70, 1.0), cham=.12, seg=.5, roll=rng.normal(0, .015))
        elif not gone(a, .60):
            block(M, TAU * 5.45 / n * .95, .32, .52, 0, 10.90, 5.38, rng.uniform(.70, 1.0), cham=.12, seg=.5)
        M.pop()
    a, P = ring(26, 4.9, 10.62)
    M.add(np.vstack([[0, 10.7, 0], P]), [[0, 1 + i, 1 + (i + 1) % 26] for i in range(26)], np.vstack([[0, 0], P[:, [0, 2]] / 2.2]), CUT, tint=(.42, .42, .40), N=np.tile([0, 1, 0], (27, 1)))
    for k in range(4):                                                               # horns of stone that hold the bowl; one is broken
        M.push(0, 0, 0, (k + .5) * np.pi / 2)
        pts = [V(0, y, z) for y, z in ((10.6, 4.55), (11.7, 4.95), (12.9, 4.95), (14.1, 4.45), (15.2, 3.55), (15.9, 2.55))]
        pts = pts[:4] if k == 1 else pts
        for i, (p, q) in enumerate(zip(pts, pts[1:])):
            w = .98 - .15 * i
            M.beam(p, q + (q - p) * .03, w, w * 1.05, CUT, up=(1, 0, 0), wob=.03, cham=.16, seg=.55, tint=np.ones(3) * rng.uniform(.80, .98), tex=1.9, taper=.86)
        M.beam([0, 10.62, 3.6], [0, 12.35, 4.35], .55, .60, CUT, up=(1, 0, 0), tint=(.8, .8, .78), tex=1.9, cham=.14)
        M.pop()
    f = TOWER['floor']
    lathe(M, [(1.0, 10.6), (.85, 11.2), (.95, f - .55), (1.7, f - .42), (2.9, f - .05), (3.75, f + .75), (4.05, f + 1.35), (4.18, f + 1.38), (4.14, f + 1.46), (3.92, f + 1.42), (3.55, f + .72), (2.7, f + .12), (0, f)], 40, METAL, tex=1.6, tint=(.50, .44, .38))
    for k in range(20):
        a = k / 20 * TAU
        d = V(np.sin(a), 0, np.cos(a))
        P = [d * 1.7 + V(0, f - .44, 0), d * 2.93 + V(0, f - .07, 0), d * 3.79 + V(0, f + .74, 0), d * 4.12 + V(0, f + 1.36, 0)]
        iron(M, P, .16, .045, tint=RUSTY, up=d, caps=False)
    for r, y in ((3.79, f + .74), (4.17, f + 1.34)):
        lathe_ring_y(M, 0, y, 0, r + .02, .055, 40, 5, tint=RUSTY)
    # the pyre: wet black logs of the last keeper
    for k in range(16):
        a = k / 16 * TAU + rng.uniform(-.1, .1)
        r0 = 2.7 if k % 2 else 1.7
        i = len(B.parts)
        wm.log(B, [np.sin(a) * r0, f + .25, np.cos(a) * r0], [np.sin(a + 2.7) * .35, f + 2.5 + rng.uniform(-.4, .3) + .4 * (k % 2 == 0), np.cos(a + 2.7) * .35], rng.uniform(.16, .23), 8, BARK, tint=(.62, .58, .54), seg=.9)
        for q in B.parts[i:]:
            q['w'][:] = .55 + .4 * rng.random()
    coals(B, 2.6, f + .06, 60, 5, glow=0, size=.17, rise=.25)
    for q in B.parts:
        q['w'][q['w'] == 0] = .9
    # the shaft in which the fire climbs: chute, bars, pitch
    r = lambda y: R(y) - .30
    for y in np.arange(y0 + .9, y1 - .3, 1.15):
        iron(M, [V(-.50, y, R(y) - .06), V(.50, y, R(y) - .06)], .07, .05, tint=RUSTY, up=(0, 1, 0))
    for s in (-1, 1):
        for y in np.arange(y0 - .30, y1, .62):
            block(M, .34, .61, .46, s * .62, y, R(y + .3) - .12, rng.uniform(.85, 1.08), cham=.09)
    block(M, 1.75, .46, .70, 0, y1 + .02, R(y1) - .05, 1.0, cham=.12)
    m = 34
    for i in range(m):
        y = y0 + .08 + (y1 - y0 - .2) * (i + .5) / m
        lump(F, [rng.uniform(-.16, .16), y, r(y) - .06], .20, PLASTER, (.085, .080, .076), seed=i, n=5, sq=(1.25, .95, .5), tex=.7, wind=(i + .5) / m)
    for i in range(12):                                                              # over the edge, across the walk, into the bowl
        t = (i + .5) / 12
        p = V(rng.uniform(-.1, .1), np.interp(t, [0, .25, .6, 1], [y1 + .5, 10.98, 11.3, f + 1.5]), np.interp(t, [0, .25, .6, 1], [5.35, 5.62, 4.9, 4.0]))
        lump(F, p, .17, PLASTER, (.085, .080, .076), seed=i + 50, n=5, sq=(1.2, .7, 1), tex=.7, wind=1)
    for a, z in ((-.21, .30),):
        for s in (-1, 1):
            M.beam([s * .32, 10.95, 5.75], [s * .32, f + 1.35, 4.05], .16, .22, CUT, tint=(.9, .9, .86), tex=1.6)
    M.beam([0, 10.82, 5.75], [0, f + 1.22, 4.05], .55, .14, CUT, tint=(.8, .8, .76), tex=1.6)
    # the door stands under water; only the arch over it looks out
    M.push(0, 0, 0, .52)
    for k in range(9):
        a = (k + .5) / 9 * np.pi
        M.push(np.cos(a) * 1.12, .02 + np.sin(a) * 1.05, R(.6) + .04, 0, -.07, a - np.pi / 2)
        M.box(.42, .58, .55, 0, -.28, 0, CUT, wob=.02, cham=.12, seg=.3, tint=np.ones(3) * rng.uniform(.85, 1.1), tex=1.5)
        M.pop()
    M.quad([-.95, -1.5, R(-.5) + .06], [.95, -1.5, R(-.5) + .06], [.80, .78, R(.7) + .10], [-.80, .78, R(.7) + .10], WOOD, tint=(.03, .03, .03))
    M.pop()
    for k in range(18):                                                              # what fell lies at its foot
        a = hole + rng.normal(0, .55)
        d = rng.uniform(6.4, 9.0)
        s = rng.uniform(.6, 1.4)
        block(M, s, s * .7, s * .8, np.sin(a) * d, -.75 + rng.uniform(-.1, .45) * (d < 8), np.cos(a) * d, rng.uniform(.6, .85), yaw=rng.uniform(0, 3), roll=rng.uniform(-.5, .5), pitch=rng.uniform(-.4, .4), cham=.16, wob=.04, seg=.5)
    for k in range(5):
        a = hole + (k - 2) * .16
        M.beam([np.sin(a) * 4.7, 10.2, np.cos(a) * 4.7], [np.sin(a) * (5.6 + .5 * (k % 2)), 10.0 - .5 * (k % 3), np.cos(a) * (5.6 + .5 * (k % 2))], .22, .24, WOOD, tint=WETDARK, wob=.03)
    for k, a in enumerate((1.75, 2.05, -1.35, -2.4, -2.7, .95, 2.9)):                      # creeper up the wall
        creeper(M, [np.sin(a) * R(-1), -.9, np.cos(a) * R(-1)], lambda q, y, a=a: V(np.sin(a + q / 5.5) * (R(y) + .07), y, np.cos(a + q / 5.5) * (R(y) + .07)), (7.5, 5.5, 8.6, 6.4, 4.2, 5.0, 6.8)[k], .075, seed=k + 50, wob=.22)
    return M, W, B, F


def rinne():
    """2.4 m of the stone channel along +z, its lip at y 0, on a pillar at z 0 that goes down into the water."""
    M, F = Mesh(410), Mesh(411)
    rng = M.rng
    M.beam([0, -.34, 0], [0, -.34, 2.4], .62, .17, CUT, tint=(.92, .92, .88), wob=.01, cham=.08, seg=.6, tex=1.6)
    for s in (-1, 1):
        for a, b in ((0, 1.18), (1.21, 2.4)):
            M.beam([s * .235, -.14, a], [s * .235, -.14, b], .16, .28, CUT, tint=np.ones(3) * rng.uniform(.9, 1.1), wob=.012, cham=.14, seg=.4, tex=1.5)
        iron(M, [V(s * .235, .012, 1.05), V(s * .235, .012, 1.35)], .045, .02, tint=RUSTY, up=(0, 1, 0))
    block(M, .86, .24, .62, 0, -.66, 0, .95, cham=.16)
    y, k = -.66, 0
    while y > -6.4:
        y -= .55
        block(M, .56 + .03 * (k % 2), .545, .50, rng.uniform(-.015, .015), y, 0, rng.uniform(.72, 1.0), cham=.10, seg=.6)
        k += 1
    for i in range(11):
        z = .10 + i * .22
        lump(F, [rng.uniform(-.05, .05), -.20, z], .125, PLASTER, (.085, .080, .076), seed=i, n=5, sq=(1, .6, 1.15), tex=.6, wind=(i + .5) / 11)
    return M, F


# ------------------------------------------------------------------ glowing moss

def moss(v):
    """Glutmoos on a sunken trunk (0) or a stone (1): cushions, and the ember-red capsules that are picked."""
    M, D = Mesh(420 + v), Mesh(422 + v)
    rng = np.random.default_rng(95 + v)
    if v == 0:
        limb(M, [[-.75, .02, .18], [-.2, .10, .02], [.35, .09, -.06], [.9, .0, -.02]], [.17, .18, .165, .13], 10, BARK, (.62, .56, .50), .8, .12, lobes=.05, seed=3, cut=True, moss=.9, seg=.2)
        top = lambda x, z: .05 + .20 * np.sqrt(np.clip(1 - ((z - .02) / .20) ** 2, 0, 1))
        spots = [(-.30, .02, .17), (.05, .05, .20), (.36, -.05, .16), (-.05, -.10, .13), (.20, .13, .12), (-.52, .10, .11)]
    else:
        stones(M, [(0, .02, 0, .36), (.42, .0, .16, .20), (-.36, .0, .22, .17)], seed=5)
        top = lambda x, z: .20 * np.sqrt(np.clip(1 - (x * x + z * z) / .14, 0, 1)) + .03
        spots = [(0, 0, .21), (.17, .13, .15), (-.17, .10, .15), (.06, -.17, .14), (.40, .20, .12), (-.33, .24, .11)]
    for i, (x, z, r) in enumerate(spots):
        y = float(top(np.array(x), np.array(z)))
        y -= r * .22
        lump(M, [x, y, z], r, PLASTER, (.17, .23, .06), seed=i + v * 9, n=10, sq=(1, .50, 1), tex=.35)
        lump(D, [x, y + .012, z], r * .96, PLASTER, (.72, .38, .06), seed=i + v * 9, n=10, sq=(1, .50, 1), tex=.30, wind=.30)
        n = int(26 * (r / .2) ** 1.5)
        for k in range(n):
            a, d = k * 2.4 + i, r * .84 * np.sqrt((k + .5) / n)
            p = V(x + np.sin(a) * d, y + r * .48 * np.sqrt(max(0, 1 - (d / r) ** 2)), z + np.cos(a) * d)
            o = unit(V(np.sin(a) * d / r * .8, 1, np.cos(a) * d / r * .8) + rng.normal(0, .12, 3))
            h = rng.uniform(.05, .115)
            sd = unit(np.cross(o, (1, 0, .3)))
            st, tp = .0045, p + o * h
            u = np.cross(sd, o)
            Q = np.array([p + (np.cos(b) * sd + np.sin(b) * u) * st for b in (0, 2.1, 4.2)] + [tp])
            D.add(Q, [[0, 1, 3], [1, 2, 3], [2, 0, 3]], np.zeros((4, 2)) + .3, PLASTER, tint=(.72, .36, .07), wind=.25)
            lump(D, tp, rng.uniform(.011, .019), PLASTER, (1.95, .95, .16), seed=k, n=4, sq=(1, 1.5, 1), wind=1.0)
    return M, D


# ------------------------------------------------------------------

def shared():
    t = {'watchtower0': (lambda: watchtower(0), 1.0, 1), 'watchtower1': (lambda: watchtower(1), 1.0, 1), 'torch': (torchpost, .3, 1), 'arch0': (ruinarch, 1.1, 1), 'pier': (pier, .9, 1), 'rtower': (ruintower, 1.6, 1), 'lorry': (lorry, .5, 1), 'rope': (rope, .1, 0)}
    for k in range(4):
        t[f'wplank{k}'] = (lambda k=k: wplank(k), .25, 0)
    for k in range(2):
        t[f'wpost{k}'] = (lambda k=k: wpost(k), .3, 0)
        t[f'pile{k}'] = (lambda k=k: pile(k), .3, 0)
        t[f'lantern{k}'] = (lambda k=k: lanternpost(k), .4, 1)
    for k in range(3):
        t[f'rwall{k}'] = (lambda k=k: ruinwall(k), 1.1, 1)
    return t


def marsh():
    t = {'wreck': (wreck, .5, 1), 'winch': (winch, .5, 1), 'raft': (raft, .5, 0), 'draw_frame': (draw_frame, .6, 1), 'draw_chain': (draw_chain, .2, 0), 'draw_weight': (draw_weight, .4, 0), 'peat': (peat, .5, 1), 'peatrow': (peatrow, .3, 1), 'peatspade': (peatspade, .3, 1),
         'schott': (schott, .5, 1), 'lock': (lock, .9, 1), 'lock_gate': (lock_gate, .4, 0), 'gallow': (gallow, .5, 1), 'moorturm': (moorturm, 1.6, 0), 'rinne': (rinne, .5, 0)}
    for k in range(2):
        t[f'punt{k}'] = (lambda k=k: punt(k), .5, 1)
        t[f'moss{k}'] = (lambda k=k: moss(k), .2, 1)
    return t


ENDS = dict(torch=['burn'], watchtower1=['burn'], moorturm=['win', 'burn', 'bed'], rinne=['bed'], moss=['drops'])
NUMBERED = ('winch', 'schott', 'lock_gate')


def finish(name, fn, dist, floor, ends=ENDS, numbered=NUMBERED):
    r = fn()
    whole = list(r) if isinstance(r, tuple) else [r]
    names = [''] + ['_' + e for e in next((v for k, v in ends.items() if name.startswith(k)), [])]
    out = {}
    for M, end in zip(whole, names):
        for q in M.parts:
            q['c'] = np.clip(q['c'], 0, 1.99)
            for k in ('m', 'q'):
                q.pop(k, None)
            bad = np.linalg.norm(q['n'], axis=1) < .5
            if bad.any():
                q['n'][bad] = unit(q['p'][bad] - q['p'].mean(0) + 1e-5)
        m = Mesh.done(M)
        keep, c = m['w'].copy(), m['c'].copy()
        if end not in ('_drops', '_win', '_bed'):
            m = bake_ao(m, dist, bool(floor), .9, 24)
        lit = m['g'] > .4
        m['c'][lit] = c[lit]
        m['w'] = keep if end or name in numbered else keep * 0
        out[name + end] = dict(solid=m)
    return out


def build(file, things, want, info, prefix='t3_', fin=finish):
    meshes = {}
    for n, (fn, dist, floor) in things.items():
        store = wc.WORK + prefix + n + '.pkl'
        if not os.path.exists(store) or 'all' in want or any(n.startswith(w) for w in want):
            pickle.dump(fin(n, fn, dist, floor), open(store, 'wb'))
            print('built', n, {k: len(v['solid']['t']) for k, v in pickle.load(open(store, 'rb')).items()}, flush=True)
        meshes.update(pickle.load(open(store, 'rb')))
    st = write_glb(TARGET + file, meshes, dict(info=info))
    print(file, 'triangles', sum(v['solid'][0] for v in st.values()), 'bytes', os.path.getsize(TARGET + file))


if __name__ == '__main__':
    os.makedirs(wc.WORK, exist_ok=True)
    os.makedirs(TARGET, exist_ok=True)
    build('things34.glb', shared(), sys.argv[1:], {})
    build('things3.glb', marsh(), sys.argv[1:], dict(tower=TOWER))
