# Things of chapter 4 "Der Räuberpass" (assets/world/things4.glb): the old toll with its stripes, three gates, the pen door, the singing stones,
# the poor camp, what the children own, the shrine of the pass. What chapters 3 and 4 share is in things34.glb (world_things3.py).
#   python -I world_things4.py [name …]        see world_things3.py; built parts are kept in WORLD_WORK/t4_*.pkl
# The fifth value of a corner is the share of the wood that burns (*_burn), else nothing.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import world_common as wc
import world_objects as wo
import world_village as wv
from world_things3 import *
from world_things3 import build, finish

RED, WHITE = (1.05, .26, .19), (1.62, 1.55, 1.40)                 # what the weather left of the toll's paint
GREY, NEW = (.86, .82, .76), (1.12, .98, .82)
RAG = ((.62, .58, .50), (.44, .47, .50), (.56, .40, .33), (.40, .46, .36), (.68, .60, .42), (.36, .33, .42))


def striped(M, a, b, w, h=None, n=6, first=0, up=(0, 1, 0), wear=.12, seed=0, taper=1.0):
    """Beam in the red and white of the toll, paint worn off here and there."""
    rng = np.random.default_rng(seed + 60)
    a, b = np.asarray(a, float), np.asarray(b, float)
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        c = np.array(WHITE if (i + first) % 2 else RED) * rng.uniform(.80, 1.08)
        if rng.random() < wear:
            c = np.array(GREY) * rng.uniform(.9, 1.1)
        k = 1 + (taper - 1) * (t0 + t1) / 2
        M.beam(a + (b - a) * t0, a + (b - a) * t1, w * k, (h or w) * k, WOOD, up=up, tint=c, wob=.004, seg=2, caps=i in (0, n - 1))
        q = M.parts[-1 if i not in (0, n - 1) else -2]
        q['c'] = q['c'] * (.80 + .28 * np.clip(noise(q['p'], 6, seed), -1, 1))[:, None]


def rag(M, fn, nu, nv, tint, rep=1.0):
    cloth(M, fn, nu, nv, tint, rep)


def ringed(M, y, r, x=0, z=0, turns=3):
    lashing(M, [x, y, z], r, turns=turns)


def scales(M, x, y, z, s, tint=IRON):
    """The sign of the old toll: a pair of scales, cut from iron, face towards +z."""
    iron(M, [V(x, y - .42 * s, z), V(x, y + .30 * s, z)], .035 * s, .02, tint=tint)
    a = np.linspace(-.42, .42, 7)
    tube(M, np.stack([x + a * s, y + (.24 - .22 * a * a) * s, np.full(7, z)], 1), .020 * s, 5, tint=tint)
    lathe_ring_y(M, x, y + .33 * s, z, .045 * s, .014 * s, 8, 4, tint=tint)
    for e in (-1, 1):
        for k in (-1, 1):
            tube(M, [V(x + e * .42 * s, y + .20 * s, z), V(x + e * .42 * s + k * .13 * s, y - .10 * s, z)], .007 * s, 4, tint=tint)
        t = np.linspace(-1, 1, 7)
        tube(M, np.stack([x + e * .42 * s + t * .16 * s, y - (.10 + .08 * (1 - t * t)) * s, np.full(7, z)], 1), .020 * s, 5, tint=tint)
    iron(M, [V(x - .14 * s, y - .42 * s, z), V(x + .14 * s, y - .42 * s, z)], .04 * s, .02, tint=tint)


# ------------------------------------------------------------------ the toll

def barrier():
    """What is left of the turnpike: a striped post with its fork at the origin, the pole broken off beside it. On its nail (0, 1.22, .13) hangs the key."""
    M = Mesh(500)
    striped(M, [0, -.5, 0], [0, 1.52, 0], .21, n=6, seed=1)
    block(M, .62, .34, .62, 0, -.20, 0, .85, LICHEN)
    M.beam([0, 1.50, 0], [0, 1.58, 0], .28, .28, WOOD, tint=GREY)
    for s in (-1, 1):
        iron(M, [V(s * .10, 1.02, -.02), V(s * .12, 1.42, -.02), V(s * .12, 1.74, -.02)], .07, .016, tint=RUSTY, up=(1, 0, 0))
    tube(M, [V(-.17, 1.68, -.02), V(.17, 1.68, -.02)], .022, 7, tint=RUSTY)
    tube(M, [V(0, 1.235, .09), V(0, 1.225, .135), V(0, 1.25, .155)], .009, 5, tint=IRON)
    # the stump still sits on its pin, the stone that weighed it down hangs from it
    striped(M, [-.62, 1.60, -.02], [.55, 1.80, -.02], .125, n=4, seed=2)
    for k in range(5):
        a = k * 1.3
        M.beam([.52, 1.79, -.02], [.66 + .05 * (k % 3), 1.81 + .035 * np.sin(a), -.02 + .035 * np.cos(a)], .035, .022, WOOD, tint=SPLINT, seg=2, taper=.3)
    chain(M, [-.52, 1.56, -.02], [-.52, 1.20, -.02], .040, .012)
    boulderish(M, .34, .40, .30, 5, n=(5, 5, 4), disp=.04, y0=0)
    M.parts[-1]['p'] += [-.52, .80, -.02]
    striped(M, [1.05, .09, .55], [4.35, .13, 1.75], .125, n=9, first=1, seed=3)                        # the rest of it in the grass
    for k in range(4):
        M.beam([1.06, .09, .55], [.90 - .04 * k, .10 + .03 * (k % 2), .50 + .03 * k], .035, .022, WOOD, tint=SPLINT, seg=2, taper=.3)
    return damp(M, .8)


def key():
    """Key of the pen, a hand long; hangs from y 0."""
    M = Mesh(502)
    B = (.62, .56, .46)
    a = np.linspace(0, TAU, 17)[:-1]
    tube(M, np.stack([np.sin(a) * .052, -.050 + np.cos(a) * .046, 0 * a], 1), .0125, 6, tint=B, closed=True)
    tube(M, [V(0, -.095, 0), V(0, -.30, 0)], .0125, 8, tint=B)
    for y in (-.10, -.125, -.29):
        lathe_ring_y(M, 0, y, 0, .013, .006, 10, 4, tint=B)
    for y, w, h in ((-.225, .060, .018), (-.258, .070, .016), (-.285, .050, .014)):
        M.beam([.005, y, 0], [w, y, 0], .012, h, METAL, tint=B, seg=1, wob=.001)
    M.beam([.030, -.215, 0], [.030, -.290, 0], .012, .016, METAL, tint=B, seg=1, wob=.001)
    tube(M, np.stack([np.sin(a) * .022, .012 + np.cos(a) * .034, .012 + 0 * a], 1), .004, 4, THATCH, (1.2, 1.0, .7), closed=True)       # its string
    M.quad([-.030, -.12, .016], [.030, -.12, .016], [.026, -.05, .018], [-.026, -.05, .018], WOOD, tint=WHITE)
    return M


def tariff(M, x, y, z, w, h, seed=0):
    """Board with what everything costs: strokes and coins, for people who cannot read either."""
    rng = np.random.default_rng(seed + 9)
    n = max(3, int(w / .24))
    for i in range(n):
        d = rng.uniform(-.05, .05)
        M.beam([x + (i + .5) * w / n - w / 2, y + d, z], [x + (i + .5) * w / n - w / 2, y + h + d * .6, z], w / n * .97, .03, WOOD, up=(0, 0, 1), tint=np.array(WHITE) * rng.uniform(.62, .84), wob=.004, seg=2)
    for e in (.10, h - .12):
        M.beam([x - w / 2 - .04, y + e, z + .025], [x + w / 2 + .04, y + e + rng.uniform(-.02, .02), z + .025], .07, .03, WOOD, up=(0, 0, 1), tint=np.array(RED) * .9, seg=2)
    rows = int((h - .36) / .17)
    ink = dict(tint=(.05, .045, .04))
    for r in range(rows):
        yy, zz = y + h - .30 - r * .17, z + .019
        k = r % 4
        xx = x - w * .36
        if k == 0:                                                                 # a wheel
            a = np.arange(9) / 8 * TAU
            for i in range(8):
                p, q = V(np.sin(a[i]), np.cos(a[i]), 0) * .05, V(np.sin(a[i + 1]), np.cos(a[i + 1]), 0) * .05
                c = V(xx, yy, zz)
                M.quad(c + p * .7, c + p, c + q, c + q * .7, WOOD, **ink)
                M.parts[-1]['t'] = M.parts[-1]['t'][:, ::-1]
        elif k == 1:                                                               # a beast on four legs
            M.quad([xx - .06, yy - .01, zz], [xx + .05, yy - .01, zz], [xx + .06, yy + .035, zz], [xx - .06, yy + .035, zz], WOOD, **ink)
            for e in (-.055, -.03, .02, .042):
                M.quad([xx + e, yy - .055, zz], [xx + e + .012, yy - .055, zz], [xx + e + .012, yy, zz], [xx + e, yy, zz], WOOD, **ink)
            M.quad([xx + .05, yy + .02, zz], [xx + .085, yy + .035, zz], [xx + .08, yy + .06, zz], [xx + .045, yy + .05, zz], WOOD, **ink)
        elif k == 2:                                                               # a man
            M.quad([xx - .016, yy - .055, zz], [xx + .016, yy - .055, zz], [xx + .022, yy + .025, zz], [xx - .022, yy + .025, zz], WOOD, **ink)
            M.quad([xx - .014, yy + .03, zz], [xx + .014, yy + .03, zz], [xx + .012, yy + .058, zz], [xx - .012, yy + .058, zz], WOOD, **ink)
        else:                                                                      # a sack
            M.quad([xx - .045, yy - .05, zz], [xx + .045, yy - .05, zz], [xx + .022, yy + .03, zz], [xx - .022, yy + .03, zz], WOOD, **ink)
        for i in range(2 + (r * 5 + seed) % 5):                                    # so many coins
            p = xx + .15 + i * .062
            if p > x + w * .42:
                break
            M.quad([p, yy - .035, zz], [p + .014, yy - .035, zz], [p + .020, yy + .04, zz], [p + .005, yy + .04, zz], WOOD, tint=np.array(RED) * .7)


def tollboard():
    """The tariff on two posts, a small roof over it."""
    M = Mesh(504)
    for s in (-1, 1):
        striped(M, [s * .78, -.4, 0], [s * .76, 2.25, 0], .13, n=8, first=s > 0, seed=6 + s)
    tariff(M, 0, .78, .06, 1.36, 1.22, 1)
    for s in (-1, 1):
        for i in range(2):
            M.beam([-.98, 2.52 - i * .13, s * (.07 + i * .15)], [.98, 2.51 - i * .13, s * (.07 + i * .15)], .20, .03, WOOD, up=(0, 1, .85 * s), tint=np.array(SILVER) * .85, seg=.7, wob=.008)
    stones(M, [(-.78, .02, .16, .14), (.80, .02, -.14, .15), (.70, .01, .2, .10)], seed=2)
    return damp(M, .7)


def tolltrim():
    """What makes the long house the toll: painted corner boards, door frame and shutters, a counter with its hatch hanging down, the sign, the tariff. Front z 2.6."""
    M = Mesh(506)
    z, b = 2.66, .55
    for x in (-4.47, 4.47):
        striped(M, [x, b, z], [x, b + 2.44, z], .24, .07, n=8, first=x > 0, up=(0, 0, 1), seed=int(x) + 12)
    for s in (-1, 1):
        striped(M, [-1.6 + s * .66, b, z + .02], [-1.6 + s * .66, b + 2.06, z + .02], .15, .09, n=7, first=s > 0, up=(0, 0, 1), seed=s + 20)
    striped(M, [-2.45, b + 2.14, z + .02], [-.75, b + 2.15, z + .02], .17, .09, n=6, up=(0, 0, 1), seed=22)
    # the counter over which the coins went, its hatch hangs down from it
    for i in range(2):
        M.beam([1.95, b + .78, z + .14 + i * .25], [4.10, b + .79, z + .14 + i * .25], .24, .06, WOOD, tint=np.array(GREY) * (1 - .1 * i), wob=.01, seg=.6)
    for x in (2.1, 3.95):
        M.beam([x, b + .74, z + .42], [x, b + .22, z + .02], .08, .08, WOOD, tint=GREY)
    for i in range(3):
        c = np.array(WHITE if i % 2 else RED) * .85
        M.push(2.46, b + .72, z + .55, 0, .10, -.07)
        M.beam([0, -.12 - i * .20, 0], [1.18, -.12 - i * .20, 0], .195, .035, WOOD, up=(0, 0, 1), tint=c, seg=.6, wob=.006)
        M.pop()
    tariff(M, -3.35, b + .72, z + .05, .92, 1.30, 4)
    # the sign of the toll on its own pole, askew
    x, q = .55, z + 1.75
    striped(M, [x, -.7, q], [x + .05, 3.05, q + .03], .17, n=8, seed=24)
    M.beam([x - .10, 2.86, q + .03], [x + 1.12, 2.94, q + .03], .09, .10, WOOD, tint=GREY)
    M.beam([x + .06, 2.36, q + .03], [x + .56, 2.88, q + .03], .06, .07, WOOD, tint=GREY)
    M.push(x + .66, 2.36, q + .03, 0, 0, .10)
    M.beam([-.38, 0, 0], [.38, 0, 0], .62, .05, WOOD, up=(0, 0, 1), tint=np.array(WHITE) * .72, seg=.4)
    scales(M, 0, .04, .045, .52)
    M.push(0, 0, 0, np.pi)
    scales(M, 0, .04, .045, .52)
    M.pop()
    M.pop()
    for e in (.38, .94):
        chain(M, [x + e, 2.90, q + .03], [x + e, 2.62, q + .03], .022, .007)
    M.beam([-2.62, b - .34, z + 1.0], [-3.9, b - .34, z + 1.05], .32, .055, WOOD, tint=GREY, wob=.01)      # a bench without anybody
    for x in (-2.8, -3.7):
        M.beam([x, -.3, z + 1.02], [x, b - .36, z + 1.02], .26, .07, WOOD, up=(1, 0, 0), tint=GREY)
    return M


def tollstone():
    """The oldest till of the pass: a block with a hollow, worn by coins; three lie in it."""
    M = Mesh(508)
    boulderish(M, .78, .62, .62, 31, n=(9, 8, 7), disp=.03, y0=-.3, edge=4.5, tint=(.98, .98, .94))
    top = max(q['p'][:, 1].max() for q in M.parts)
    q = M.parts[-1]
    r = np.hypot(q['p'][:, 0], q['p'][:, 2])
    k = np.clip(1 - r / .20, 0, 1) * (q['p'][:, 1] > top - .15)
    q['p'][:, 1] -= .05 * k
    for x, z, a in ((.03, .04, .1), (-.06, -.02, -.12), (.05, -.06, .2)):
        M.push(x, top - .045, z, a * 5, a * .5, a)
        lathe(M, [(0, 0), (.026, 0), (.028, .004), (.026, .008), (0, .009)], 10, METAL, tex=.3, tint=(1.0, .50, .28))
        M.pop()
    stones(M, [(.5, 0, .2, .13), (-.44, 0, .28, .11), (.1, 0, -.45, .14)], seed=7)
    return damp(M, .6)


# ------------------------------------------------------------------ gates: opening 4.6 m, piers at x ±3.2, iron baskets at (±3.2, 3.2, .95)
W, HIGH = 2.24, 3.92


def gate_log():
    """The robbers' gate across the road: two cribs of logs filled with stones, a breastwork over the passage, the old turnpike as its lintel."""
    M = Mesh(510)
    rng = M.rng
    for s in (-1, 1):
        x0 = s * 3.24
        for ax in (-1, 1):
            for az in (-1, 1):
                pole(M, [x0 + ax * .66, -1.0, az * .66], [x0 + ax * .62, 5.55 + .2 * ax * az, az * .62], .135, GREY, seed=ax + az * 3 + 7 * s, n=8, seg=1.5, tip=.86)
        y, k = .10, 0
        while y < 4.5:
            r = rng.uniform(.105, .135)
            for e in (-1, 1):
                a, b = (V(x0 - .98, y, e * .54), V(x0 + .98, y, e * .54)) if k % 2 else (V(x0 + e * .54, y, -.98), V(x0 + e * .54, y, .98))
                if y > 2.6 or abs(e * s - 1) < .1 or k % 2 or e * s > 0:
                    pole(M, a, b, r, np.array(GREY) * rng.uniform(.85, 1.1), PINEBARK if rng.random() < .5 else BARK, 7, seed=k * 3 + e, seg=1.4)
            y, k = y + .215, k + 1
        for i in range(26):                                                       # the stones inside look out between the logs
            y = .1 + (i % 9) * .30
            e = i % 3
            p = [(rng.uniform(-.5, .5), .50), (rng.uniform(-.5, .5), -.50), (-s * .50, rng.uniform(-.5, .5))][e]
            block(M, rng.uniform(.3, .5), rng.uniform(.24, .34), rng.uniform(.3, .42), x0 + p[0], y, p[1], rng.uniform(.6, .85), LICHEN, yaw=rng.uniform(0, 3), cham=.25, seg=1)
        sconce(M, s * 3.2, 3.2, .93)
        M.beam([s * 2.40, -.4, .05], [s * 2.40, 4.25, .05], .24, .26, WOOD, tint=GREY)
        for y in (.75, 3.2):
            iron(M, [V(s * 2.44, y, -.10), V(s * 2.28, y, -.06)], .09, .07, tint=RUSTY)
    striped(M, [-2.62, 4.42, .12], [2.62, 4.45, .12], .24, n=11, seed=30)
    for z in (-.55, .55):
        pole(M, [-4.2, 4.72, z], [4.2, 4.76, z], .13, GREY, seed=int(z * 9) + 40, n=8, seg=1.8)
    for i in range(17):
        x = -4.0 + i * .50
        M.beam([x, 4.90, -.98], [x + rng.uniform(-.04, .04), 4.92, .92], .47, .07, WOOD, tint=np.array(SILVER) * rng.uniform(.65, .95), wob=.01, seg=2)
    x = -3.95
    i = 0
    while x < 4.0:                                                                # the breastwork: pointed poles, some torn out
        r = rng.uniform(.085, .115)
        h = rng.uniform(1.05, 1.45)
        if rng.random() > .10:
            pole(M, [x, 4.55, .98 + rng.uniform(-.02, .02)], [x + rng.uniform(-.05, .05), 4.92 + h, 1.0], r, np.array(GREY) * rng.uniform(.8, 1.1), PINEBARK, 7, seed=i + 60, cut=False, seg=1.2, tip=.8)
            M.push(M.parts[-1]['p'][-1][0] * 0 + x, 4.92 + h, 1.0)
            lathe(M, [(r * .82, -.02), (r * .45, .11), (0, .22)], 7, WOOD, tint=SPLINT, close=False)
            M.pop()
        x += r * 2.1
        i += 1
    pole(M, [-4.1, 5.35, .87], [4.1, 5.40, .87], .06, WET, seed=80, n=6, seg=2)

    def flag(u, v):                                                               # a cloak hangs out to dry; or it is their banner
        x = 1.1 + u * 1.5
        return np.stack([x, 5.42 - v * (1.15 + .10 * np.sin(u * 9)) , 1.13 + .05 * np.sin(u * 8 + v * 2) + .05 * v], 1)
    rag(M, flag, 9, 7, RAG[5], 1.1)
    return damp(M, 1.4)


def leaf_log():
    """Leaf of split logs with pointed heads, hinge at x 0, runs to +x."""
    M = Mesh(512)
    rng = M.rng
    n = 9
    for k in range(n):
        x, h = (k + .5) * W / n + .01, HIGH - rng.uniform(.0, .30)
        c = np.array(GREY) * rng.uniform(.78, 1.08)
        pole(M, [x, .07, 0], [x + rng.uniform(-.012, .012), h, 0], W / n * .50, c, PINEBARK if k % 3 else BARK, 7, seed=k, seg=1.3, tip=.93, cut=False)
        M.push(x, h, 0)
        lathe(M, [(W / n * .465, -.02), (W / n * .28, .13), (0, .27)], 7, WOOD, tint=SPLINT, close=False)
        M.pop()
    for z in (-1, 1):
        for y in (.62, 3.05):
            M.beam([.0, y, z * .13], [W - .02, y + .02, z * .13], .20, .08, WOOD, up=(0, 0, 1), tint=GREY, seg=.8)
            for k in range(5):
                rivet(M, .2 + k * .45, y, z * .175, .026, 2, z, RUSTY)
    M.beam([.08, .75, -.13], [W - .10, 2.95, -.13], .18, .075, WOOD, up=(0, 0, 1), tint=GREY, seg=.8)
    for y in (.75, 3.2):
        iron(M, [V(-.05, y, .185), V(1.1, y, .185)], .02, .10, tint=RUSTY, up=(0, 1, 0))
    return M


def gate_camp():
    """Gate of the camp: what one had. Two trunks with their forks, a pole over them, a wheel, tin that rattles; sheds of slats to the sides."""
    M = Mesh(514)
    rng = M.rng
    for s in (-1, 1):
        limb(M, [[s * 2.52, -.9, 0], [s * 2.50, 1.6, .03], [s * 2.46, 3.4, 0], [s * 2.44, 4.72, 0]], [.19, .165, .15, .13], 9, BARK, (.88, .82, .74), .8, .10, seed=s + 5, moss=.3, seg=.5, cut=True)
        limb(M, [[s * 2.46, 3.75, 0], [s * 2.72, 4.35, .05], [s * 2.86, 5.05, .02]], [.12, .10, .075], 8, BARK, (.88, .82, .74), .8, .10, seed=s + 8, seg=.4, cut=True)
        pole(M, [s * 3.95, -.8, 0], [s * 3.92, 3.6, 0], .115, GREY, seed=s + 90, n=8, seg=1.5)
        for y in (.55, 1.75, 2.95):
            pole(M, [s * 2.45, y, -.07], [s * 4.05, y + rng.uniform(-.06, .06), -.07], .055, GREY, seed=int(y * 9) + s, n=6, seg=2)
            for x in (2.52, 3.94):
                ringed(M, y, .16, s * x, 0)
        for i in range(8):                                                        # fence slats, all from somewhere else
            x, h = s * (2.66 + i * .165), rng.uniform(2.9, 3.6)
            c = np.array([GREY, SILVER, WHITE, RED, GREY, NEW][rng.integers(6)]) * rng.uniform(.6, .85)
            M.beam([x, .02 + rng.uniform(0, .1), .01], [x + rng.uniform(-.05, .05), h, .01], .145, .028, WOOD, up=(0, 0, 1), tint=c, wob=.006, seg=1.6)
        for z in (.55, -.85):
            pole(M, [s * 3.2, -.5, z * 1.8], [s * 3.2, 2.9, z * .1], .07, GREY, seed=int(z * 10), n=6, seg=2)
        M.beam([s * 3.2, 2.4, .02], [s * 3.2, 3.15, .02], .16, .10, WOOD, up=(0, 0, 1), tint=GREY)
        sconce(M, s * 3.2, 3.2, .93)
        iron(M, [V(s * 3.2, 2.66, .0), V(s * 3.2, 2.66, .98)], .035, tint=RUSTY)
    limb(M, [[-2.95, 4.62, 0], [-1.0, 4.80, .03], [1.0, 4.76, -.02], [2.98, 4.66, 0]], [.12, .125, .12, .10], 9, BARK, (.88, .82, .74), .8, .08, seed=3, seg=.6, cut=True)
    for s in (-1, 1):
        ringed(M, 4.63, .20, s * 2.45, 0, 4)
    M.push(0, 4.72, .16)                                            # an old wheel is their coat of arms
    n0 = len(M.parts)
    M.push(0, 0, 0, 0, 0, np.pi / 2)
    wo.w_wheel(M)
    M.pop()
    M.pop()
    P = np.concatenate([q['p'] for q in M.parts[n0:]])
    d = V(0, 4.86, .20) - (P.min(0) + P.max(0)) / 2
    for q in M.parts[n0:]:
        q['p'] += d
    for i, x in enumerate((-1.7, -1.35, 1.3, 1.62, 1.95)):                        # pots and tin: nobody comes in unheard
        y = 4.55 - .10 * (i % 3)
        tube(M, [V(x, 4.72, .05), V(x, y - .10, .05)], .006, 4, THATCH, (1.2, 1, .75))
        M.push(x, y - .36, .05, i, .1 * (i % 2))
        lathe(M, [(0, 0), (.07, .0), (.085, .06), (.08, .16), (.05, .22), (.055, .26)], 9, METAL, tint=(RUSTY, IRON, (.9, .5, .3))[i % 3])
        M.pop()
    return damp(M, 1.1)


def leaf_camp():
    """A hurdle: willow woven between stakes, a frame of poles, a patch of sailcloth where the willow has gone."""
    M = Mesh(516)
    rng = M.rng
    H = 3.30
    for x in (.08, W - .08):
        pole(M, [x, .05, 0], [x, H + (.25 if x > 1 else .4), 0], .060, GREY, seed=int(x * 9), n=7, seg=1.5)
    for y in (.32, 1.75, H - .12):
        pole(M, [0, y, .05], [W, y + .02, .05], .045, GREY, seed=int(y * 7), n=6, seg=1.5)
        for x in (.08, W - .08):
            ringed(M, y, .07, x, .02, 2)
    stakes = np.linspace(.30, W - .30, 6)
    for i, x in enumerate(stakes):
        pole(M, [x, .10, 0], [x, H - rng.uniform(.0, .15), 0], .026, SILVER, WOOD, 5, seed=i, seg=2, wob=.01)
    y, k = .40, 0
    xs = np.linspace(.10, W - .10, 13)
    while y < H - .22:
        if not (1.95 < y < 2.75 and k % 5):
            z = .034 * np.cos(np.arange(13) * np.pi / 1.0 + k * np.pi) * (np.arange(13) % 2 == 1) * 1.0
            z = .036 * np.sin((xs - .30) / (stakes[1] - stakes[0]) * np.pi + np.pi / 2 + k * np.pi)
            tube(M, np.stack([xs, y + .012 * np.sin(xs * 5 + k) + rng.uniform(-.008, .008), z], 1), rng.uniform(.021, .028), 4, WOOD, np.array([.80, .66, .50]) * rng.uniform(.65, 1.15))
        y, k = y + .068, k + 1
    rag(M, lambda u, v: np.stack([.24 + u * (W - .5) + .02 * np.sin(v * 7), 2.86 - v * 1.05, .065 + .03 * np.sin(u * 7 + v * 3)], 1), 8, 6, RAG[0], .8)
    M.beam([.10, .40, -.06], [W - .12, H - .25, -.06], .09, .05, WOOD, up=(0, 0, 1), tint=GREY, seg=1)
    return M


def gate_toll():
    """The gate of the old customs court: worked stone, a flat arch with the scales, battlements that time has eaten."""
    M = Mesh(518)
    rng = np.random.default_rng(88)
    for s in (-1, 1):
        x = s * 3.28
        block(M, 2.10, 1.5, 2.10, x, -1.25, 0, .80, cham=.06)
        block(M, 1.96, .20, 1.96, x, .24, 0, .95, cham=.22)
        y, k = .44, 0
        while y < 4.20:
            h = min(rng.uniform(.42, .56), max(.2, 4.24 - y))
            w, d = 1.72, 1.62
            for q in (-1, 1):
                if k % 2:
                    block(M, w * .5, h * .992, d + rng.uniform(-.02, .02), x + q * w * .25, y, 0, rng.uniform(.80, 1.10), cham=.07)
                else:
                    block(M, w + rng.uniform(-.02, .02), h * .992, d * .5, x, y, q * d * .25, rng.uniform(.80, 1.10), cham=.07)
            y, k = y + h, k + 1
        block(M, 1.98, .24, 1.90, x, y, 0, 1.02, cham=.22)
        sconce(M, s * 3.2, 3.2, .93)
        for y in (.75, 3.2):
            iron(M, [V(s * 2.44, y, .0), V(s * 2.26, y, .0)], .10, .08, tint=RUSTY)
        for i in range(3):                                                        # faded stripes on the inner corner stones
            block(M, .05, .46, .52, s * 2.405, .56 + i * .98, .50, np.array(RED) * .72, WOOD, cham=.05)
    y0 = 4.46
    n = 11
    for k in range(n):                                                            # flat arch, joints towards one point
        a0, a1 = (-1 + 2 * k / n), (-1 + 2 * (k + 1) / n)
        X = lambda a, up: a * (2.55 + .55 * up)
        lo, hi = -.10 + .26 * (1 - ((a0 + a1) / 2) ** 2), 1.0 + (.14 if k == n // 2 else 0)
        for q in (-1, 1):
            z0, z1 = (0, .78) if q > 0 else (-.78, 0)
            z1, z0 = z1 + (.05 if k == n // 2 and q > 0 else 0), z0
            c = np.ones(3) * rng.uniform(.82, 1.10)
            P = [V(X(a0, 0) + .008, y0 + lo, 0), V(X(a1, 0) - .008, y0 + lo, 0), V(X(a1, 1) - .008, y0 + hi, 0), V(X(a0, 1) + .008, y0 + hi, 0)]
            off = rng.random(2) * 3
            face = [V(p[0], p[1], z1 if q > 0 else z0) for p in P]
            back = [V(p[0], p[1], 0) for p in P]
            uv = np.array([[p[0], p[1]] for p in P]) / 1.5 + off
            M.quad(*face[::q], CUT, uv=uv[::q], tint=c)
            for i, j in ((0, 1), (2, 3)):
                a, b, e, f = face[i], back[i], back[j], face[j]
                M.quad(*[a, b, e, f][::q], CUT, uv=np.array([[0, 0], [0, .5], [.4, .5], [.4, 0]])[::q] + off, tint=c * .85)
    for s in (-1, 1):                                                             # the wall on which the arch leans
        block(M, 1.42, .48, 1.50, s * 3.46, 4.44, 0, .92, cham=.07)
        block(M, 1.42, .52, 1.50, s * 3.46, 4.92, 0, 1.04, cham=.07)
    # the scales over the way
    M.push(0, 0, .06)
    scales(M, 0, 4.98, .84, 1.05, tint=np.array(RUSTY) * .75)
    M.pop()
    for i, x in enumerate(np.arange(-3.9, 4.0, .60)):                             # course over it and what is left of the merlons
        block(M, .585, .26, 1.78, x, 5.44, 0, rng.uniform(.78, 1.02), cham=.16)
        if i in (0, 1, 3, 4, 8, 9, 12, 13):
            h = (.72, .66, .60, .62, .30, .55, .72, .20, .66, .70, 0, .3, .55, .78)[i]
            block(M, .57, h, .46, x, 5.69, .58, rng.uniform(.75, 1.0), cham=.12, roll=rng.normal(0, .02))
        if i in (1, 5, 6, 11):
            block(M, .57, .5, .46, x, 5.69, -.58, rng.uniform(.75, 1.0), cham=.12)
    rubble(M, rng, [(4.7, 1.1), (4.4, -1.2), (-4.6, 1.0), (-4.3, 1.5), (-4.5, -1.1)], .25, .5)
    for k, (x, h) in enumerate(((-3.7, 4.6), (-3.2, 3.2), (3.8, 2.8))):
        creeper(M, [x, -.15, 1.0], lambda q, y, x=x: V(np.clip(x + q, min(x, x) - .4, x + .4), y, .86), h, .036, seed=k + 50, wob=.10)
    return damp(M, 1.6)


def leaf_toll():
    """Old oak in crossed boards, faded stripes, straps and nails."""
    M = Mesh(520)
    rng = M.rng
    n = 8
    for k in range(n):
        x = (k + .5) * W / n + .01
        c = np.array((WHITE, RED)[k % 2]) * (.42, .62)[k % 2] * rng.uniform(.85, 1.1)
        M.beam([x, .06, .0], [x, HIGH - rng.uniform(0, .05), .0], W / n * .985, .085, PLANK, up=(0, 0, 1), tint=c, wob=.004, seg=.6)
    for q in M.parts:                                                             # the paint has gone where hands and rain were
        w = np.clip(noise(q['p'] * [2.5, .8, 1], 1.6, 3) * 1.6 + .55 - q['p'][:, 1:2].ravel() * .12, 0, 1)[:, None]
        q['c'] = q['c'] * (1 - w) + np.array([.70, .70, .68]) * w
    for y in (.42, 2.0, 3.55):
        M.beam([.02, y, -.085], [W - .02, y, -.085], .24, .09, WOOD, up=(0, 0, 1), tint=GREY, wob=.006, seg=.8)
    M.beam([.12, .55, -.085], [W - .12, 1.88, -.085], .20, .075, WOOD, up=(0, 0, 1), tint=GREY, seg=.7)
    M.beam([.12, 2.13, -.085], [W - .12, 3.43, -.085], .20, .075, WOOD, up=(0, 0, 1), tint=GREY, seg=.7)
    for y in (.75, 3.2):
        for z in (.054, -.142):
            M.beam([-.03, y, z], [W * .80, y, z], .115, .018, METAL, up=(0, 0, 1), tint=RUSTY, wob=.003, seg=.6, tex=.6, taper=.7)
    for i in range(4):
        for j in range(5):
            rivet(M, .22 + i * .60 + .28 * (j % 2) * (i < 3), .60 + j * .70, .050, .030, 2, 1, RUSTY)
    a = np.arange(16) / 16 * TAU
    tube(M, np.stack([W - .28 + np.sin(a) * .11, 1.33 + np.cos(a) * .11, np.full(16, .088)], 1), .016, 6, closed=True, tint=IRON)
    return M


def pen_frame():
    """Door of the pen: thick posts with a pole over them and slats to the palisade; opening 1.5 m."""
    M = Mesh(522)
    rng = M.rng
    for s in (-1, 1):
        pole(M, [s * .93, -.8, 0], [s * .90, 2.95, 0], .155, GREY, seed=s + 3, n=9, seg=1.2, tip=.9)
        pole(M, [s * 1.86, -.8, 0], [s * 1.84, 2.75, 0], .13, GREY, seed=s + 5, n=8, seg=1.5)
        for i in range(4):
            x = s * (1.12 + i * .20)
            pole(M, [x, -.4, .02], [x + rng.uniform(-.02, .02), rng.uniform(2.3, 2.7), .02], .092, np.array(GREY) * rng.uniform(.8, 1.05), PINEBARK, 7, seed=i + 9 * s, seg=1.5)
        for y in (.7, 1.95):
            pole(M, [s * .85, y, .14], [s * 2.0, y, .14], .05, GREY, seed=int(y * 5), n=6, seg=2)
        ringed(M, 2.62, .19, s * .91, 0, 4)
    pole(M, [-1.35, 2.64, -.17], [1.38, 2.70, -.17], .115, GREY, seed=17, n=8, seg=1.2)
    M.beam([-.90, -.06, 0], [.90, -.05, 0], .24, .14, WOOD, tint=GREY)
    iron(M, [V(.80, 1.05, .16), V(.80, 1.32, .16)], .10, .02, tint=RUSTY, up=(1, 0, 0))
    return damp(M, 1.0)


def pen_leaf():
    """Lattice door of the pen, 1.5 × 2.2 m, hinge at x 0; one looks through it at whoever is inside."""
    M = Mesh(524)
    rng = M.rng
    for x in (.09, 1.41):
        M.beam([x, .04, 0], [x, 2.22, 0], .12, .09, WOOD, up=(0, 0, 1), tint=GREY, seg=.8)
    for y in (.12, 1.12, 2.12):
        M.beam([.04, y, .0], [1.46, y, .0], .13, .08, WOOD, up=(0, 0, 1), tint=GREY, seg=.8)
    for i in range(6):
        x = .28 + i * .19
        pole(M, [x, .10, .0], [x + rng.uniform(-.01, .01), 2.14, 0], .032, np.array(SILVER) * rng.uniform(.75, 1), WOOD, 6, seed=i, seg=1.5)
    for y in (.45, 1.85):
        iron(M, [V(-.06, y, .055), V(.75, y, .055)], .02, .075, tint=RUSTY, up=(0, 1, 0))
        for k in range(3):
            rivet(M, .12 + k * .24, y, .07, .02, 2, 1, RUSTY)
    M.beam([1.25, .98, .05], [1.25, 1.26, .05], .17, .06, METAL, up=(0, 0, 1), tint=IRON, seg=2)                       # box of the lock
    M.quad([1.238, 1.05, .0815], [1.262, 1.05, .0815], [1.258, 1.14, .0815], [1.242, 1.14, .0815], METAL, tint=(.02, .02, .02))
    chain(M, [1.30, 1.34, .07], [1.52, 1.20, .07], .032, .010)
    return M


# ------------------------------------------------------------------ the singing stones

def holed(M, w, h, d, hy, hr, seed, lean=0.0, tint=(1, 1, 1), nu=44, nv=20, shoulder=.0):
    """Standing slab with a hole at height hy through which the wind sings; one closed skin round the hole. Face towards +z."""
    a = np.linspace(0, TAU, nu + 1)
    # outline as seen from the hole: how far to the edge in every direction
    def half(y):
        t = np.clip(y / h, 0, 1)
        top = np.clip((h - y) / (.75 + shoulder * 0), 0, 1) ** .55
        return w / 2 * (1 - .22 * t ** 1.6 + .05 * np.sin(y * 1.7 + seed)) * top
    far = []
    for q in a:
        dx, dy = np.sin(q), np.cos(q)
        r = np.linspace(hr, h + 1, 900)
        x, y = dx * r, hy + dy * r
        inside = (np.abs(x - shoulder * np.clip((y - h * .6) / h, 0, 1)) < half(y)) & (y > -.5) & (y < h)
        far.append(r[np.argmax(~inside)] if (~inside).any() else r[-1])
    far = np.array(far)
    far[-1] = far[0]
    far = (np.roll(far[:-1], 1) + 2 * far[:-1] + np.roll(far[:-1], -1)) / 4
    far = np.append(far, far[0])

    def skin(u, v):
        f, th = np.interp(u * TAU, a, far), v * TAU
        c, s = np.cos(th), np.sin(th)
        sq = lambda q, p: np.sign(q) * np.abs(q) ** p
        k = (1 - sq(c, .42)) / 2                                                 # 0 at the hole … 1 at the edge
        r = hr + (f - hr) * k
        x, y = np.sin(u * TAU) * r, hy + np.cos(u * TAU) * r
        z = d / 2 * sq(s, .45) * (1 - .30 * np.clip(y / h, 0, 1)) * (.80 + .20 * np.clip(k * 4, 0, 1))
        P = np.stack([x, y, z], 1)
        e = noise(P, .9, seed) * .055 + noise(P, 2.6, seed + 1) * .030 + noise(P, 7, seed + 2) * .010
        P[:, 2] += np.sign(z) * e * np.clip(np.abs(z) / d * 4, 0, 1)
        P[:, 0] += e * .8 * np.sin(u * TAU)
        P[:, 0] += lean * P[:, 1]
        return P
    M.grid(skin, nu, nv, LICHEN, lambda u, v: (0 * u, 0 * u), tint=tint)
    q = M.parts[-1]
    q['uv'] = np.stack([q['p'][:, 0] / 1.5 + .3 * np.sign(q['p'][:, 2]) + q['p'][:, 2] * .5, -q['p'][:, 1] / 1.5], 1)
    front = np.abs(q['p'][:, 2]) > d * .3
    if (q['n'][front, 2] * np.sign(q['p'][front, 2])).sum() < 0:
        q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    n = nv + 1
    q['n'][:n] = q['n'][-n:] = unit(q['n'][:n] + q['n'][-n:])
    I = np.arange(nu + 1) * n
    q['n'][I] = q['n'][I + nv] = unit(q['n'][I] + q['n'][I + nv])
    q['c'] = q['c'] * (.82 + .25 * noise(q['p'], .8, seed + 4))[:, None]


def singer(v):
    """Standing stones: 0 tall and narrow with its hole high up · 1 broad, 5.4 m · 2 leaning, 4.7 m, its hole broken open to the sky."""
    M = Mesh(530 + v)
    w, h, d, hy, hr = ((1.62, 7.4, .92, 5.75, .30), (1.95, 5.5, .88, 3.95, .42), (1.55, 5.0, .82, 3.60, .26))[v]
    holed(M, w, h, d, hy, hr, 11 + v * 5, lean=(0, .012, .055)[v], tint=((1.06, 1.05, 1.0), (.98, .98, .95), (1.02, 1.0, .94))[v], nu=(48, 44, 40)[v])
    stones(M, [(np.sin(a) * .95, .02, np.cos(a) * .80, s) for a, s in ((.5, .20), (1.9, .26), (3.0, .18), (4.2, .24), (5.4, .20))], (.82, .82, .76), seed=v)
    return damp(M, 1.8)


def table():
    """The flat stone in the middle: a slab on three feet, a bowl worn into it, what shepherds left."""
    M = Mesh(534)
    for i, (x, z, yaw) in enumerate(((-.95, .05, .1), (.92, .22, -.2), (.70, -.38, .5))):
        block(M, .46, 1.32, .78 - .2 * i, x, -.22, z, .85 + .05 * i, LICHEN, yaw=yaw, cham=.16, wob=.035)
    n0 = len(M.parts)
    boulderish(M, 2.95, .34, 1.52, 44, n=(20, 6, 12), disp=.035, y0=0, edge=5.0, tint=(1.0, 1.0, .96), tex=1.6)
    for q in M.parts[n0:]:
        q['p'][:, [0, 2]] *= (1 - .10 * np.clip((.20 - q['p'][:, 1:2]) / .20, 0, 1) ** 1.5)          # hollow below its edge
        q['p'][:, 1] += 1.06
        r = np.hypot(q['p'][:, 0] * .9, q['p'][:, 2])
        q['p'][:, 1] -= .09 * np.clip(1 - r / .34, 0, 1) ** .6 * (q['p'][:, 1] > 1.25)
        q['n'] = normals(q['p'], q['t'])
    y = 1.40
    for x, z, a in ((-.62, .28, .3), (-.70, .20, 1.2), (.78, .30, 2.0)):
        M.push(x, y - .005, z, a)
        lathe(M, [(0, 0), (.030, 0), (.032, .005), (.028, .010), (0, .010)], 9, METAL, tex=.3, tint=(1.0, .52, .30))
        M.pop()
    M.push(.55, y, -.2, .7)                                                      # a little sheep of wood
    M.beam([-.07, .085, 0], [.07, .085, 0], .06, .065, WOOD, tint=SPLINT, seg=1)
    for sx in (-.05, .05):
        for sz in (-.02, .02):
            M.beam([sx, 0, sz], [sx, .06, sz], .014, .014, WOOD, tint=SPLINT, seg=1)
    M.beam([.07, .12, 0], [.12, .125, 0], .034, .04, WOOD, tint=GREY, seg=1)
    M.pop()
    a = np.linspace(0, TAU, 13)[:-1]
    tube(M, np.stack([-.15 + np.cos(a) * .15, y + .015 + .008 * np.sin(a * 3), .42 + np.sin(a) * .13], 1), .022, 5, THATCH, (.72, .52, .62), closed=True)         # a wreath of heather
    rubble(M, np.random.default_rng(3), [(1.7, .5), (-1.65, -.5), (-1.5, .8)], .22, .4)
    return damp(M, 1.0)


# ------------------------------------------------------------------ the camp

def tent4(v):
    """0: 2.8 × 3.4 m, patched · 1: 3.6 × 4.2 m · 2: the curtain of some theatre, red with a golden hem, over a pole. Open towards +z."""
    M = Mesh(540 + v)
    rng = np.random.default_rng(18 + v)
    w, L, h = ((2.8, 3.4, 2.0), (3.6, 4.2, 2.5), (2.8, 3.4, 2.0))[v]
    base = ((.62, .57, .47), (.50, .48, .42), (.70, .085, .070))[v]

    def side(s, off=0.0):
        def f(u, x):
            z = (u - .5) * (L + .25)
            sag = .13 * np.sin(np.clip(u, 0, 1) * np.pi) + .02 * np.sin(u * 19)
            P = np.stack([s * ((w / 2 + .12) * x + .03), (h - sag * (1 - x * .6)) * (1 - x) + .02, z], 1)
            n = unit(V(s * h, w / 2, 0))
            belly = -.13 * np.sin(x * np.pi) * (.55 + .45 * np.abs(np.sin(u * np.pi * 2.0 + .4)))
            fold = .045 * np.sin(u * 46) * x if v == 2 else .025 * noise(P * [1, 1, 2.5], 2.4, 3 + s)
            P = P + n * (belly + fold + off)[:, None] if np.ndim(off) else P + n * (belly + fold)[:, None] + n * off
            P[:, 1] = np.maximum(P[:, 1], .015 + .02 * np.sin(z * 8) + off)
            return P
        return f
    for s in (-1, 1):
        rag(M, side(s), 30 if v == 2 else 14, 8, base, 1.6)
        if v == 2:
            for flip in (False, True):
                M.grid(lambda a, b, s=s: side(s, .014 if flip == (s < 0) else -.010)(a, .90 + .085 * b), 30, 1, THATCH, lambda a, b: (a * 12, b * .3), tint=(1.5, 1.05, .35), flip=flip)
            continue
        for k in range(5 if v else 6):                                            # patches, sewn on from whatever there was
            u0, x0, du, dx = rng.uniform(.08, .75), rng.uniform(.10, .66), rng.uniform(.09, .20), rng.uniform(.12, .26)
            t = np.array(RAG[rng.integers(6)]) * rng.uniform(.8, 1.15)
            if k == 0 and s > 0:
                t = np.array((.62, .13, .10))
            fn = side(s, .016)
            i = len(M.parts)
            M.grid(lambda a, b: fn(u0 + a * du + b * .02, x0 + b * dx + a * .02), 4, 4, SCAN, lambda a, b: (.52 + .4 * a, .52 + .4 * b), tint=t)
            q = M.parts[-1]
            if q['n'][:, 0].sum() * s < 0:
                q['t'], q['n'] = q['t'][:, ::-1], -q['n']
            e = np.linspace(0, 1, 6)
            rim = np.concatenate([np.c_[e, e * 0], np.c_[e * 0 + 1, e], np.c_[e[::-1], e * 0 + 1], np.c_[e * 0, e[::-1]]])
            if k < 3:
                tube(M, side(s, .024)(u0 + rim[:, 0] * du + rim[:, 1] * .02, x0 + rim[:, 1] * dx + rim[:, 0] * .02), .006, 3, THATCH, (1.4, 1.25, .95), closed=True)
    rag(M, lambda u, x: np.stack([(u - .5) * w * 1.02 * (1 - x), h * x * .97 + .01, -L / 2 - .04 - .10 * np.sin(x * np.pi) + .05 * np.sin(u * 11) * (1 - x)], 1), 8, 7, np.array(base) * .9, 1.2)
    for s, o in ((-1, .55), (1, .95)):
        def flap(u, x, s=s, o=o):
            e = (1 - x) * w / 2 * .98
            q = e * (1 - u * (.42 if o < .8 else .16) * (1 - .5 * x))
            return np.stack([s * q, h * x * .95 + .02, L / 2 + .03 + np.sin(u * 3) * .10 * o * (1 - x) + .04 * np.sin(u * 13 + x * 5) * (1 - x)], 1)
        rag(M, flap, 6, 5, np.array(base if v == 2 else RAG[(v * 2 + (s > 0)) % 6]) * .95, 1.1)
    for z in (-L / 2 - .02, L / 2 + .10):
        limb(M, [[.05, -.3, z], [.02, 1.0, z + .02], [0, h - .04, z]], [.05, .045, .04], 7, PINEBARK, GREY, .6, .1, cut=True)
        for s in (-1, 1):
            limb(M, [[0, h - .12, z], [s * .07, h + .05, z], [s * .11, h + .22, z]], [.034, .03, .024], 6, PINEBARK, GREY, .6, .1, cut=True)
    limb(M, [[0, h + .035, -L / 2 - .32], [.01, h - .03, 0], [0, h + .04, L / 2 + .42]], [.045, .042, .036], 7, PINEBARK, GREY, .6, .1, cut=True)
    for s in (-1, 1):
        for z in (-L / 2 - .02, L / 2 + .08):
            a, b = V(s * .06, h, z), V(s * (w / 2 + .75), .05, z + np.sign(z) * .5)
            t = np.linspace(0, 1, 6)[:, None]
            tube(M, a + (b - a) * t - V(0, .07, 0) * np.sin(t * np.pi), .010, 4, THATCH, (1.2, 1.0, .75))
            limb(M, [b + V(-s * .05, .12, 0), b + V(s * .04, -.15, 0)], [.022, .012], 5, WOOD, SILVER, .5, .05, cut=True)
    M.quad([-w * .43, .02, L * .47], [w * .43, .02, L * .47], [w * .43, .02, -L * .48], [-w * .43, .02, -L * .48], FIRBARK, uv=((0, 0), (2, 0), (2, 3), (0, 3)), tint=(.40, .34, .28))
    beds = ((-.55, -.35), (.60, -.45)) if v != 1 else ((-1.05, -.6), (-.05, -.75), (.98, -.5))
    for k, (x, z) in enumerate(beds):
        M.push(x, .05, z, .1 * (-1) ** k)
        M.grid(lambda u, q: np.stack([(u - .5) * .74, .13 * (1 - (2 * u - 1) ** 4) * (1 - (2 * q - 1) ** 10) + .025 * noise(np.stack([u * 4, q * 9, u * 0 + k], 1), 1, 5), (q - .5) * 1.8], 1), 6, 8, SCAN, lambda u, q: (.52 + .4 * u, .52 + .4 * q), tint=np.array(RAG[(k + v) % 6]) * .9)
        q = M.parts[-1]
        if q['n'][:, 1].mean() < 0:
            q['t'], q['n'] = q['t'][:, ::-1], -q['n']
        M.pop()
    sack(M, w * .34, .02, L * .28, .22, 3 + v, (.55, .48, .40), .4)
    for s in (-1, 1):                                                              # shoes one takes off: there are none, only foot cloths
        stones(M, [(s * (w / 2 + .12), .02, z, .11) for z in (np.linspace(-L * .4, L * .4, 3) if s > 0 else (-L * .3, L * .25))], (.7, .7, .66), seed=5 + v)
    return M


def stall4():
    """The stall of the camp: a door on two barrels under an old sail; nothing on it costs more than a button."""
    M = Mesh(546)
    rng = M.rng
    for x in (-1.12, 1.12):
        for z, h in ((-.85, 2.45), (.78, 2.05)):
            pole(M, [x * 1.25, -.4, z], [x * 1.22, h, z], .050, GREY, seed=int(x * 3 + z * 7), n=7, seg=1.4)
    for z, h in ((-.85, 2.40), (.78, 2.0)):
        pole(M, [-1.6, h, z], [1.6, h + .03, z], .042, GREY, seed=int(z * 10), n=6, seg=1.5)

    def sail(u, v):
        x, z = (u - .5) * 3.4, -1.05 + v * 2.25
        y = 2.50 - .42 * v + .03 - .16 * np.sin(np.clip((v - .08) / .80, 0, 1) * np.pi) * (.6 + .4 * np.sin(u * np.pi)) - .28 * np.clip(v - .90, 0, 1) * 4 * (.7 + .3 * np.sin(u * 22))
        return np.stack([x, y, z], 1)
    rag(M, sail, 14, 8, (.66, .60, .48), 1.8)
    for u0, v0, du, dv, t in ((.12, .3, .16, .25, RAG[1]), (.55, .45, .20, .22, (.60, .13, .10)), (.78, .15, .12, .2, RAG[3])):
        M.grid(lambda a, b: sail(u0 + a * du, v0 + b * dv) + V(0, .015, 0), 4, 4, SCAN, lambda a, b: (.52 + .4 * a, .52 + .4 * b), tint=t)
        q = M.parts[-1]
        if q['n'][:, 1].mean() < 0:
            q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    for x in (-.85, .85):                                                          # barrels
        M.push(x, 0, .25, x)
        lathe(M, [(0, -.02), (.27, 0), (.33, .22), (.345, .42), (.33, .62), (.28, .83), (.25, .83), (.25, .80), (0, .80)], 14, WOOD, tex=.9, tint=GREY)
        for y, r in ((.12, .312), (.30, .345), (.56, .345), (.74, .312)):
            lathe_ring_y(M, 0, y, 0, r, .012, 16, 4, tint=RUSTY)
        M.pop()
    for i in range(4):                                                             # somebody's front door
        M.beam([-1.32, .865, -.10 + i * .225], [1.34, .87, -.10 + i * .225], .22, .045, WOOD, tint=np.array((.42, .58, .56)) * rng.uniform(.8, 1.1), seg=.8, wob=.006)
    for x in (-.95, .9):
        M.beam([x, .915, -.18], [x, .915, .66], .10, .03, WOOD, tint=(.42, .58, .56), seg=1)
    tube(M, np.stack([.62 + np.sin(np.arange(12) / 12 * TAU) * .05, .905 + 0 * np.arange(12), .28 + np.cos(np.arange(12) / 12 * TAU) * .05], 1), .010, 5, closed=True, tint=IRON)
    M.push(-1.02, .93, .22)
    wv.basket(M, 0, 0, 0, .19, .17)
    for k in range(7):
        a = k * 2.4
        wv.ball(M, np.sin(a) * .09, .14 + .02 * (k % 2), np.cos(a) * .09, .045, (.55, .46, .30), PLASTER, 5, .8)       # turnips, small ones
    M.pop()
    for k, (x, z, c) in enumerate(((-.42, .12, RUSTY), (-.24, .30, (.9, .5, .3)), (-.52, .40, IRON))):
        M.push(x, .89, z, k)
        lathe(M, [(0, 0), (.055, 0), (.07, .03), (.065, .10), (.05, .10), (.05, .02), (0, .015)], 9, METAL, tint=c)
        M.pop()
    for k in range(5):                                                             # spoons and buttons in rows
        M.beam([.05 + k * .07, .895, .15], [.06 + k * .07, .895, .36], .018, .010, WOOD, tint=SPLINT, seg=2)
        wv.ball(M, .06 + k * .07, .898, .385, .022, SPLINT, WOOD, 5, .4)
    rag(M, lambda u, v: np.stack([.80 + (u - .5) * .42, .905 + .045 * (1 - (2 * u - 1) ** 6) + .01 * np.sin(v * 9), .22 + (v - .5) * .46], 1), 6, 5, RAG[3], .7)
    rag(M, lambda u, v: np.stack([.82 + (u - .5) * .38, .950 + .040 * (1 - (2 * u - 1) ** 6), .23 + (v - .5) * .40], 1), 6, 5, RAG[2], .7)
    for k in range(4):                                                             # onions and herbs from the pole
        x = -1.1 + k * .72
        for j in range(4):
            wv.ball(M, x + .03 * np.sin(j * 2), 1.86 - j * .075 - .1 * (k % 2), .74 + .03 * np.cos(j * 2), .042, (.80, .55, .30) if k % 2 else (.34, .40, .20), PLASTER, 5, .9)
        tube(M, [V(x, 2.0, .76), V(x, 1.5, .74)], .006, 4, THATCH, (1.2, 1, .75))
    sack(M, 1.52, 0, .35, .24, 6, (.50, .45, .38), .3)
    sack(M, 1.45, 0, -.25, .21, 9, (.44, .42, .36), 1.3)
    return M


def slats():
    """What the fire for forty lives on: fence slats, a whole gate among them, one end still painted."""
    M = Mesh(548)
    rng = np.random.default_rng(23)
    for i in range(34):
        y = .05 + .040 * (i // 3) + rng.uniform(0, .02)
        a, x, z, l = rng.normal(0, .16) + (1.45 if i % 9 == 4 else 0), rng.uniform(-.3, .3), rng.uniform(-.42, .42), rng.uniform(1.0, 1.75)
        d = V(np.cos(a), rng.uniform(-.03, .05), np.sin(a)) * l / 2
        c = np.array([GREY, SILVER, GREY, WHITE, (.55, .72, .62), RED][rng.integers(6)]) * rng.uniform(.6, .9)
        M.beam(V(x, y, z) - d, V(x, y, z) + d, .085, .022, WOOD, tint=c, seg=2, wob=.004, caps=True)
        if i % 3 == 0:                                                             # its pointed end
            e = V(x, y, z) + d
            M.beam(e, e + unit(d) * .09, .085, .022, WOOD, tint=c, seg=2, taper=.1, wob=0)
    for i in range(5):
        a = -.5 + i * .22
        M.beam([-1.05 + .05 * i, .0, .1 + .12 * i], [-1.0 + .02 * i + .25, .95 + .05 * (i % 2), -.35 + .10 * i], .085, .022, WOOD, tint=np.array((WHITE, GREY)[i % 2]) * .75, seg=2)
    limb(M, [[1.15, -.05, .35], [1.15, .42, .35]], [.23, .21], 11, BARK, (.85, .8, .74), .7, .06, seg=.3, cut=True)
    M.push(1.17, .43, .35, .5, 0, -.8)
    limb(M, [[0, .02, 0], [0, .62, 0]], [.017, .019], 6, WOOD, SPLINT, .6, .04, cut=True)
    M.beam([-.10, .035, 0], [.06, .045, 0], .085, .03, METAL, up=(0, 0, 1), tint=IRON, seg=1)
    M.pop()
    return M


def washline():
    """Six metres of line between two forked poles, along x: shirts more hole than shirt, foot cloths, one good blanket."""
    M = Mesh(550)
    for s in (-1, 1):
        pole(M, [s * 3.0, -.5, 0], [s * 3.1, 2.15, 0], .050, GREY, seed=s + 2, n=7, seg=1.2)
        limb(M, [[s * 3.08, 1.85, 0], [s * 3.2, 2.1, .05], [s * 3.24, 2.3, .06]], [.036, .03, .022], 6, PINEBARK, GREY, .6, .1, cut=True)
        tube(M, [V(s * 3.1, 2.05, 0), V(s * 4.0, .05, .15)], .010, 4, THATCH, (1.2, 1, .75))
    f = lambda x: 2.06 - .20 * (1 - (x / 3.1) ** 2)
    x = np.linspace(-3.1, 3.1, 15)
    tube(M, np.stack([x, f(x), 0 * x], 1), .010, 4, THATCH, (1.2, 1, .75))
    for k, (x0, w, h, c) in enumerate(((-2.5, .62, .80, RAG[4]), (-1.7, .30, .46, WHITE), (-1.32, .30, .42, (.9, .85, .75)), (-.75, 1.25, 1.05, (.42, .16, .14)), (.75, .66, .86, RAG[1]), (1.62, .28, .50, RAG[0]), (2.02, .55, .70, RAG[3]))):
        def g(u, v, x0=x0, w=w, h=h, k=k):
            q = x0 + u * w
            shirt = k in (0, 4, 6)
            half = np.where(shirt & (v > .32), .74, 1.0)
            q = x0 + w / 2 + (u - .5) * w * half
            return np.stack([q, f(q) + .01 - v * h * (1 - .06 * np.abs(np.sin(u * 7 + k))), .035 * np.sin(u * 8 + k) * v + .05 * v * np.sin(k)], 1)
        rag(M, g, 8, 6, np.array(c) * (.62 if k in (1, 2) else 1), .8)
        for e in (.08, .92):
            q = x0 + e * w
            M.beam([q, f(q) - .05, .012], [q, f(q) + .035, .012], .018, .016, WOOD, tint=SPLINT, seg=2)
    return M


def firepit():
    """Small fire: ring of stones, ash, and its sticks as a second model."""
    M, B = Mesh(552), Mesh(553)
    rng = np.random.default_rng(24)
    stones(M, [(np.sin(a) * .44, .03, np.cos(a) * .44, rng.uniform(.10, .14)) for a in np.linspace(0, TAU, 10)[:-1]], (.66, .64, .60), seed=3)
    M.grid(lambda u, v: np.stack([np.sin(u * TAU) * v * .40, .055 - .035 * v ** 2 + .008 * np.sin(u * 20 + v * 9), np.cos(u * TAU) * v * .40], 1), 12, 3, PLASTER, lambda u, v: (u, v), tint=(.17, .165, .16))
    q = M.parts[-1]
    if q['n'][:, 1].mean() < 0:
        q['t'], q['n'] = q['t'][:, ::-1], -q['n']
    for k in range(9):
        a = k * 2.4
        i = len(B.parts)
        wm.log(B, [np.sin(a) * .33, .07, np.cos(a) * .33], [np.sin(a + 2.8) * .07, .27 + .03 * (k % 3), np.cos(a + 2.8) * .07], rng.uniform(.020, .034), 6, BARK, tint=(.9, .8, .7), seg=.2)
        for q in B.parts[i:]:
            q['w'][:] = .55 + .4 * rng.random()
    n0 = len(B.parts)
    coals(B, .26, .06, 22, 5, glow=.42, size=.05, rise=.05)
    for q in B.parts[n0:]:
        q['w'][:] = .9
    return M, B


# ------------------------------------------------------------------ what the children own

def toys():
    """Beside the door of the children's hut (origin: before the door, things to its right along +x)."""
    M = Mesh(556)
    rng = np.random.default_rng(25)
    # a horse on wheels
    M.push(.95, .06, .55, .7)
    B = np.array(SPLINT) * .85
    M.beam([-.17, .235, 0], [.17, .235, 0], .11, .13, WOOD, tint=B, seg=1, cham=.3)
    for sx in (-.13, .13):
        for sz in (-.04, .04):
            M.beam([sx, .03, sz], [sx, .20, sz], .032, .032, WOOD, tint=B, seg=1)
        for sz in (-.075, .075):
            M.push(sx, .0, sz, 0, np.pi / 2)
            lathe(M, [(0, -.012), (.05, -.012), (.05, .012), (0, .012)], 10, WOOD, tint=RED)
            M.pop()
    M.beam([.14, .26, 0], [.25, .43, 0], .055, .09, WOOD, tint=B, seg=1)
    M.beam([.22, .43, 0], [.36, .38, 0], .05, .065, WOOD, tint=B, seg=1)
    for k in range(6):
        t = k / 5
        M.beam([.10 + .12 * t, .31 + .13 * t, 0], [.05 + .12 * t, .30 + .13 * t, .012 * (-1) ** k], .02, .05, THATCH, tint=(1.1, .8, .5), seg=1)
        M.beam([-.17, .25, 0], [-.27, .12 + .01 * k, .012 * (k - 3)], .010, .010, THATCH, tint=(1.1, .8, .5), seg=1)
    tube(M, [V(.30, .37, 0), V(.45, .15, .05), V(.62, -.045, .12), V(.85, -.05, .05)], .006, 4, THATCH, (1.2, 1, .75))
    M.pop()
    # a doll with a button eye sits on a box
    M.box(.42, .30, .34, 1.75, 0, -.12, WOOD, tint=np.array((.55, .72, .62)) * .8, seg=.5, wob=.006)
    M.push(1.76, .30, -.10, .35)
    lump(M, [0, .11, 0], .085, SCAN, (.62, .20, .16), seed=1, n=6, sq=(.9, 1.25, .75), rough=.08)
    lump(M, [0, .265, .01], .062, SCAN, (.86, .74, .58), seed=2, n=6, rough=.06)
    for s in (-1, 1):
        limb(M, [[s * .06, .16, 0], [s * .12, .10, .04], [s * .13, .03, .07]], [.022, .02, .018], 5, SCAN, (.86, .74, .58), .5, .05)
        limb(M, [[s * .035, .05, .03], [s * .045, .035, .12], [s * .05, -.04, .165]], [.026, .024, .022], 5, SCAN, (.45, .42, .5), .5, .05)
        lump(M, [s * .022, .275, .068], .009, METAL, (.03, .03, .03), seed=4, n=4, rough=0)
    for k in range(9):
        a = k / 9 * 4.2 + 1.05
        limb(M, [[np.sin(a) * .03, .325, np.cos(a) * .03], [np.sin(a) * .066, .28, np.cos(a) * .062], [np.sin(a) * .075, .19, np.cos(a) * .07]], [.012, .012, .006], 4, THATCH, (1.35, 1.0, .5), .5, .1)
    M.pop()
    # sword and shield: a lath and the lid of a barrel
    M.push(2.18, .0, -.55, -.3, -.22)
    M.push(0, .30, .03, 0, np.pi / 2)
    lathe(M, [(0, 0), (.27, 0), (.28, .015), (.27, .03), (0, .03)], 14, WOOD, tint=GREY)
    M.pop()
    M.quad([-.13, .24, .064], [.13, .24, .064], [.10, .36, .064], [-.10, .36, .064], WOOD, tint=RED)
    M.beam([.36, .0, .05], [.42, .72, -.02], .035, .014, WOOD, tint=SPLINT, seg=2, taper=.7)
    M.beam([.27, .55, .0], [.53, .53, .0], .03, .018, WOOD, tint=SPLINT, seg=2)
    M.pop()
    # shoes in a row, five and a half pairs, none alike
    for k in range(11):
        s = .8 + .05 * ((k // 2) % 4)
        c = np.array([(.30, .20, .13), (.22, .19, .17), (.36, .27, .18), (.26, .14, .10), (.33, .30, .24), (.2, .2, .22)][k // 2])
        M.push(-.72 - .125 * k - .05 * (k // 2), .0, -.34 + .02 * (k % 3), np.pi + .15 * np.sin(k * 5), 0, 0, s)
        lump(M, [0, .032, -.045], .050, SCAN, c, seed=k, n=5, sq=(.80, .75, 1.4), rough=.05)
        lump(M, [0, .062, .035], .040, SCAN, c * .8, seed=k + 20, n=5, sq=(.85, 1.2, .9), rough=.05)
        M.pop()
    # a windmill on a stick
    limb(M, [[2.75, -.15, .25], [2.76, .95, .24]], [.012, .009], 5, WOOD, SPLINT, .5, .04)
    for k in range(4):
        a = k * np.pi / 2 + .4
        d, e = V(np.sin(a), np.cos(a), 0), V(np.sin(a + .9), np.cos(a + .9), 0)
        c = V(2.76, .95, .265)
        for f in (1, -1):
            M.add([c, c + d * .17, c + e * .11 + V(0, 0, .05)], [[0, 2, 1][::f]], ((.55, .55), (.9, .55), (.9, .9)), SCAN, tint=(WHITE if k % 2 else (1.1, .22, .16)))
    # hopping squares, laid with white pebbles
    for k in range(5):
        for i in range(8):
            x, z = ((i % 4) / 3 - .5) * .44 if i < 6 else (-.22 if i == 6 else .22), .22 if i < 4 else -.22
            if i > 3 and i < 6:
                continue
            lump(M, [-.75 + x + .03 * np.sin(k * 7 + i), .012, 1.1 + k * .46 + z + .03 * np.cos(k * 5 + i * 3)], .028, PLASTER, (1.15, 1.12, 1.05), seed=k * 9 + i, n=4, sq=(1, .6, 1))
    # their own small line of washing, from the eave to a stake
    limb(M, [[3.1, -.3, 1.1], [3.12, 1.35, 1.08]], [.028, .022], 6, PINEBARK, GREY, .6, .06, cut=True)
    a, b = V(1.9, 1.92, .1), V(3.12, 1.32, 1.08)
    ln = lambda t: a + (b - a) * np.asarray(t)[..., None] - V(0, .10, 0) * np.sin(np.asarray(t)[..., None] * np.pi)
    tube(M, ln(np.linspace(0, 1, 8)), .006, 4, THATCH, (1.2, 1, .75))
    for k, (t, w, h, c) in enumerate(((.14, .17, .30, WHITE), (.40, .16, .26, (1.0, .30, .22)), (.64, .15, .22, (.55, .66, .72)), (.86, .07, .14, WHITE))):
        rag(M, lambda u, v: ln(t + (u - .5) * w) - np.stack([0 * u, v * h, .02 * np.sin(u * 6 + k) * v], 1), 5, 4, np.array(c) * .62, .5)
    # the door has a wreath, and a mat of rushes before it
    q = np.linspace(0, TAU, 15)[:-1]
    M.grid(lambda u, v: np.stack([(u - .5) * .9, .025 + .008 * np.sin(u * 40), .10 + v * .52], 1), 14, 2, THATCH, lambda u, v: (v * 1.2, u * 2), tint=(1.05, .92, .62))
    p = M.parts[-1]
    if p['n'][:, 1].mean() < 0:
        p['t'], p['n'] = p['t'][:, ::-1], -p['n']
    return M


# ------------------------------------------------------------------ the bait, the shrine

def bait():
    """What lies beside the broken cart so that somebody stops: a chest that is empty, cloth, a basket, apples."""
    M = Mesh(560)
    rng = np.random.default_rng(26)
    M.push(0, 0, 0, .3, 0, .22)
    for z in (-.22, .22):
        M.beam([-.38, .17, z], [.38, .17, z], .30, .035, WOOD, up=(0, 0, 1), tint=GREY, seg=1)
    for x in (-.38, .38):
        M.beam([x, .17, -.22], [x, .17, .22], .30, .035, WOOD, up=(1, 0, 0), tint=GREY, seg=1)
    M.beam([-.38, .03, 0], [.38, .03, 0], .44, .035, WOOD, tint=GREY, seg=1)
    M.beam([-.40, .36, -.42], [.40, .38, -.42], .46, .035, WOOD, up=(0, .35, 1), tint=GREY, seg=1)
    for x in (-.24, .24):
        iron(M, [V(x, .02, .245), V(x, .32, .245)], .05, .012, tint=RUSTY, up=(1, 0, 0))
    M.pop()
    for k, (c, x, z) in enumerate(((RAG[2], .15, .55), ((.24, .34, .46), .75, .30))):
        rag(M, lambda u, v: np.stack([x + (u - .5) * (.9 + .3 * v), .02 + np.clip(.10 * np.sin(u * 5 + k) * np.sin(v * 6) + .05 * np.sin(u * 13 + v * 7), -.005, 1) + .20 * (1 - v) ** 3 * (1 - k), z + v * .85 - .2], 1), 10, 8, c, 1.0)
    M.push(-.85, .20, .45, .4, 0, 1.35)
    wv.basket(M, 0, -.10, 0, .24, .28)
    M.pop()
    for k in range(10):
        wv.ball(M, -1.15 - rng.uniform(0, .5), .035, .5 + rng.uniform(-.35, .45), .040, (.62, .10, .06) if k % 3 else (.60, .48, .12), PLASTER, 6, .92)
    sack(M, -.35, 0, -.55, .25, 8, (.48, .44, .36), .8)
    return M


def passshrine():
    """Shrine of the pass, face +z: a pillar with a niche under a gabled stone, a lamp bowl in it (flame at y 1.55), firewood to its left."""
    M = Mesh(562)
    rng = np.random.default_rng(27)
    block(M, 1.62, .70, 1.42, 0, -.55, 0, .82, LICHEN, cham=.10)
    block(M, 1.30, .18, 1.12, 0, .15, 0, .95, LICHEN, cham=.2)
    y = .33
    for h, w in ((.32, .98), (.30, .95), (.26, .92)):
        block(M, w, h * .99, w * .84, rng.uniform(-.01, .01), y, 0, rng.uniform(.85, 1.08), LICHEN, cham=.09)
        y += h
    block(M, 1.08, .12, .94, 0, y, 0, 1.0, LICHEN, cham=.25)
    y0 = y + .12                                                                   # 1.33
    M.box(.92, .98, .14, 0, y0, -.30, LICHEN, wob=.004, cham=.05, seg=.3, tint=np.ones(3) * .72, tex=1.5)
    for s in (-1, 1):
        for k in range(3):
            block(M, .17, .32, .74, s * .385, y0 + k * .325, 0, rng.uniform(.86, 1.06), LICHEN, cham=.12)
    for s in (-1, 1):                                                              # its roof: two slabs, a ridge stone
        M.push(s * .33, y0 + 1.16, .02, 0, 0, -s * .70)
        M.box(.90, .13, 1.06, 0, -.06, 0, LICHEN, wob=.02, cham=.22, seg=.3, tint=np.ones(3) * rng.uniform(.9, 1.05), tex=1.5)
        M.pop()
    block(M, .20, .16, 1.12, 0, y0 + 1.38, .02, .95, LICHEN, cham=.3)
    M.add([[-.45, y0 + .97, .30], [.45, y0 + .97, .30], [0, y0 + 1.36, .30]], [[0, 1, 2]], ((0, 0), (.6, 0), (.3, .3)), LICHEN, tint=(.9, .9, .86))
    M.quad([-.30, y0, -.205], [.30, y0, -.205], [.30, y0 + .97, -.205], [-.30, y0 + .97, -.205], LICHEN, tint=(.16, .14, .12))         # soot of many nights
    M.push(0, y0, .02)
    lathe(M, [(0, 0), (.10, 0), (.07, .05), (.09, .10), (.19, .17), (.20, .20), (.17, .20), (.10, .13), (0, .12)], 14, LICHEN, tex=.6, tint=(1.05, 1.03, .98))
    M.pop()
    for i in range(3):                                                             # "Holz liegt links. Bitte nachlegen."
        for k in range(4 - i):
            p = V(-1.05 + (k - 1.5 + i * .5) * .125, .055 + i * .105, .02)
            limb(M, [p - V(0, 0, .30), p + V(0, 0, .30)], rng.uniform(.045, .058), 6, BARK, np.array((.9, .84, .78)) * rng.uniform(.8, 1.15), .6, .08, seed=i * 5 + k, seg=.6, cut=True)
    for x, z, a in ((.30, .33, .4), (-.24, .35, 1.0), (.36, .20, 2.0)):
        M.push(x, y0 + .002, z, a)
        lathe(M, [(0, 0), (.024, 0), (.026, .004), (.022, .008), (0, .008)], 8, METAL, tex=.3, tint=(1.0, .52, .30))
        M.pop()
    a = np.linspace(0, TAU, 12)[:-1]
    tube(M, np.stack([.62 + np.cos(a) * .13, .35 + .010 * np.sin(a * 3), .42 + np.sin(a) * .12], 1), .020, 5, THATCH, (.72, .52, .62), closed=True)
    stones(M, [(.80, .02, .50, .16), (-.78, .02, .58, .13), (.72, .02, -.55, .18), (-.70, .0, -.58, .15)], seed=6)
    return damp(M, 1.0)


def pass_():
    t = {'barrier': (barrier, .5, 1), 'key': (key, .05, 0), 'tollboard': (tollboard, .5, 1), 'tolltrim': (tolltrim, .4, 0), 'tollstone': (tollstone, .3, 1), 'gate_log': (gate_log, .8, 1), 'leaf_log': (leaf_log, .3, 0),
         'gate_camp': (gate_camp, .7, 1), 'leaf_camp': (leaf_camp, .2, 0), 'gate_toll': (gate_toll, 1.1, 1), 'leaf_toll': (leaf_toll, .3, 0), 'pen_frame': (pen_frame, .5, 1), 'pen_leaf': (pen_leaf, .2, 0),
         'table': (table, .6, 1), 'stall4': (stall4, .6, 1), 'slats': (slats, .3, 1), 'washline': (washline, .4, 0), 'firepit': (firepit, .2, 1), 'toys': (toys, .15, 1), 'bait': (bait, .3, 1), 'passshrine': (passshrine, .5, 1)}
    from world_things5 import anvil
    t['anvil4'] = (lambda: anvil(0), .5, 1)
    for k in range(3):
        t[f'singer{k}'] = (lambda k=k: singer(k), 1.2, 1)
        t[f'tent4{k}'] = (lambda k=k: tent4(k), .8, 0)
    return t


if __name__ == '__main__':
    os.makedirs(wc.WORK, exist_ok=True)
    os.makedirs(TARGET, exist_ok=True)
    build('things4.glb', pass_(), sys.argv[1:], {}, 't4_', lambda n, fn, d, f: finish(n, fn, d, f, dict(firepit=['burn']), ()))
