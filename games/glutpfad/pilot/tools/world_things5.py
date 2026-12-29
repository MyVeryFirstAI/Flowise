# Things of chapter 5 "Tiefenhall": what dwarves left in their mine (assets/world/things5.glb). Pictures: the layers s0…s17 that are there already.
#   python -I world_things5.py [name …]        CC0_DIR  see world_common.py      OBJECTS_OUT  other target folder (tests)
#   Built parts are kept in WORLD_WORK/t5_*.pkl; the names given (beginnings of names) are built anew, 'all' builds everything.
# The fifth value of a corner ("wind" elsewhere) means here: number of the loose piece (wheels of the coal wagon: 1, 2) times 1/255.
# Parts called *_hot are what glows: metal in the crucible, coals; worldThings5.js turns them up and down.
import os, pickle, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import world_common as wc
from world_objects import *
from world_things2 import block, coalheap, limb, cloth, COAL, WETWOOD

CUT = 10
OAK, DARK = (.60, .53, .47), (.42, .37, .33)                                # pit props: old, sooty
STEEL, BLACK = (.62, .62, .66), (.24, .23, .23)
HEWN = (.74, .74, .76)


def flame_card(M, x, y, z, w=.05, h=.11, n=3):
    """The flame in a lantern: crossed cards that shine (glow above .9)."""
    for k in range(n):
        a = k / n * np.pi
        c, s = np.cos(a) * w, np.sin(a) * w
        for f in (1, -1):
            M.quad([x - c * f, y, z - s * f], [x + c * f, y, z + s * f], [x + c * f, y + h, z + s * f], [x - c * f, y + h, z - s * f], MISC, uv=((0, 0), (.1, 0), (.1, .2), (0, .2)), glow=1.0)


def coalheap(M, x, z, r, h, n, seed, y=0):
    """Black coal, broken small; a few larger lumps with bright faces."""
    rng = np.random.default_rng(seed)
    lump(M, (x, y, z), r * .98, PLASTER, tint=(.034, .034, .038), seed=seed, n=6, sq=(1, h / r, 1), rough=.10)
    for i in range(n):                                                      # a sunflower's order covers the heap evenly; every piece lies on the heap's skin
        d, a, s = np.sqrt((i + .5) / n) * .98, i * 2.39996 + rng.uniform(-.3, .3), r * rng.uniform(.75, 1.35) * 1.25 / np.sqrt(n)
        q, _ = np.linalg.qr(rng.normal(size=(3, 3)))                         # a broken cube, turned any way: flat faces that catch the light one by one
        q = q * np.sign(np.linalg.det(q))
        c = np.array((x + np.sin(a) * d * r, y + h * np.sqrt(1 - d * d) + s * .12, z + np.cos(a) * d * r))
        p = lambda u, v, w: c + q @ (np.array((u, v, w)) * k[(u > 0) * 4 + (v > 0) * 2 + (w > 0)]) * s
        k = rng.uniform(.42, .92, (8, 3))
        col = np.array((.052, .052, .060)) * rng.uniform(.55, 1.9)
        for ax in range(3):
            for e in (1, -1):
                ring = [np.roll((e, g, g2 * e), ax) for g, g2 in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                M.quad(*[p(*o) for o in ring], PLASTER, tint=col * rng.uniform(.8, 1.3), uv=((0, 0), (s, 0), (s, s), (0, s)))


_block = block


def block(M, w, h, d, x, y, z, *more, cham=.14, **kw):
    """As in chapter 2, but thin slabs keep their thickness."""
    if h > max(w, d):                                                       # upright: box() turns it about
        w, d = d, w
    return _block(M, w, h, d, x, y, z, *more, cham=min(cham, .26 * min(w, h, d)), **kw)


def lamp(chain=0, lit=True, far=False):
    """A miner's lamp: iron foot and hood, brass collar, glass between six bars, a hook. y = 0 at the foot."""
    M = Mesh(301)
    n = 5 if far else 10
    lathe_xyz(M, 0, 0, 0, [[0, 0], [.062, .0], [.068, .02], [.066, .065], [.052, .078], [.050, .085]], n, METAL, np.array(BRASS) * .60)
    if not far:
        lathe_xyz(M, 0, 0, 0, [[.045, .205], [.056, .210], [.056, .226], [.044, .240], [.036, .285], [.040, .292], [.018, .312], [0, .314]], n, METAL, np.array(IRON) * .8)
        for k in range(6):
            a = k / 6 * TAU
            tube(M, [[np.sin(a) * .052, .075, np.cos(a) * .052], [np.sin(a) * .052, .215, np.cos(a) * .052]], .0035, 4, tint=IRON)
        tube(M, [[-.05, .225, 0], [-.045, .33, 0], [0, .37, 0], [.045, .33, 0], [.05, .225, 0]], .004, 4, tint=IRON)
    else:
        lathe_xyz(M, 0, 0, 0, [[.056, .21], [.040, .25], [0, .314]], n, METAL, np.array(IRON) * .8)
    g = 1.0 if lit else 0
    P = lambda u, v: np.stack([np.sin(u * TAU) * .044, .082 + v * .125, np.cos(u * TAU) * .044], 1)
    M.grid(P, n, 1 if far else 2, MISC if lit else METAL, lambda u, v: ((.05 + .5 * (np.abs((u * 3) % 1 - .5) - .25) * .10) if lit else u * .2, .06 + v * .11 if lit else v * .2), glow=g, tint=(1, 1, 1) if lit else (.16, .17, .18))
    if chain:
        if far:
            tube(M, [[0, .31, 0], [0, .36 + chain, 0]], .006, 3, tint=BLACK)
        else:
            tube(M, [[.012 * np.sin(k * 2.4), .36 + chain * k / 14, .012 * np.cos(k * 2.4)] for k in range(15)], .006, 4, tint=BLACK)
    return M


def support(w):
    """Pit frame: two props, a cap, struts and lagging boards up to the rock."""
    M = Mesh(310 + int(w * 10))
    r, top = np.random.default_rng(int(w * 10)), 4.05
    for s in (-1, 1):
        limb(M, [[s * w / 2, -.5, 0], [s * (w / 2 - .03), 1.6, .02], [s * (w / 2 - .10), top, 0]], [.19, .175, .155], 9, WOOD, OAK, tex=.9, rough=.05, seg=.7)
        block(M, .62, .34, .56, s * w / 2, -.20, 0, HEWN, STONE, tex=1.2)
        limb(M, [[s * (w / 2 - .06), top - 1.05, .03], [s * (w / 2 - .95), top + .02, 0]], [.085, .08], 7, WOOD, DARK, rough=.04, seg=.9)
        for y in (top - .22, top - 1.10):
            lathe_ring_y(M, s * (w / 2 - .09), y, 0, .175, .016, 12, 4, tint=RUSTY)
        M.beam([s * (w / 2 - .20), top + .30, 0], [s * (w / 2 - .34), top + 1.1, .04], .18, .16, WOOD, tint=OAK, wob=.02)
    M.beam([-w / 2 - .38, top + .15, 0], [w / 2 + .38, top + .15, 0], .34, .32, WOOD, tint=OAK, wob=.028, seg=.6, cham=.22, tex=1.0)
    M.beam([0, top + .30, 0], [.05, top + 1.25, 0], .20, .18, WOOD, tint=DARK, wob=.02)
    for i in range(int(w / .42)):
        x = -w / 2 + .1 + i * .42
        if r.random() < .16:
            continue
        M.beam([x, top + .36 + r.uniform(0, .03), -.95 - r.uniform(0, .25)], [x + r.uniform(-.05, .05), top + .37, .95 + r.uniform(0, .25)], .30, .055, PLANK, tint=np.array(DARK) * r.uniform(.8, 1.2), wob=.012, seg=1.2)
    for s in (-1, 1):                                                       # wedges
        M.beam([s * w / 2 - .22, top - .03, .0], [s * w / 2 + .16, top + .0, .02], .20, .07, WOOD, tint=FRESH, wob=.004)
    return M


def bucket_cart(load):
    """Ore cart on four small wheels, sheet and bands; load: 0 empty, 1 coal, 2 ore with crystals (they come from the page)."""
    M = Mesh(320)
    b = [(-.45, -.62), (.45, -.62), (.45, .62), (-.45, .62)]
    t = [(-.68, -.86), (.68, -.86), (.68, .86), (-.68, .86)]
    for k in range(4):
        p0, p1, q0, q1 = V(b[k][0], .42, b[k][1]), V(b[(k + 1) % 4][0], .42, b[(k + 1) % 4][1]), V(t[k][0], 1.17, t[k][1]), V(t[(k + 1) % 4][0], 1.17, t[(k + 1) % 4][1])
        n = unit(np.cross(q0 - p0, p1 - p0))
        n = n if n @ (p0 + p1 - V(0, .8, 0)) > 0 else -n
        for i in range(4):                                                  # four boards on every side
            a, c = p0 + (q0 - p0) * i / 4, p1 + (q1 - p1) * i / 4
            a2, c2 = p0 + (q0 - p0) * (i + .96) / 4, p1 + (q1 - p1) * (i + .96) / 4
            M.beam((a + a2) / 2, (c + c2) / 2, .045, np.linalg.norm(a2 - a), PLANK, tint=np.array(DARK) * M.rng.uniform(.85, 1.25), up=unit(q0 - p0), wob=.005, seg=.8, cham=.10)
        for u in (.0, .33, .67, 1.0):
            a, c = p0 + (p1 - p0) * u + n * .032, q0 + (q1 - q0) * u + n * .032
            iron(M, [a, c], .07, .014, tint=RUSTY, up=n, seg=.5)
            for y in (.15, .5, .85):
                g = a + (c - a) * y + n * .010
                lump(M, g, .016, METAL, IRON, n=4, rough=0)
        iron(M, [q0, q1], .06, .05, tint=IRON, seg=.7)
    M.box(.92, .06, 1.26, 0, .37, 0, PLANK, tint=DARK)
    for s in (-1, 1):
        M.beam([s * .34, .33, -.98], [s * .34, .33, .98], .11, .13, WOOD, tint=OAK)
        for z in (-.45, .45):
            M.push(s * .56, .24, z, roll=np.pi / 2)
            lathe(M, [[0, -.045], [.06, -.05], [.07, -.03], [.18, -.02], [.20, -.045], [.245, -.045], [.24, .03], [.27, .035], [.27, .055], [.20, .055], [.18, .015], [.06, .03], [0, .03]], 16, METAL, tex=.5, tint=STEEL)
            M.pop()
    for z in (-.45, .45):
        tube(M, [[-.60, .24, z], [.60, .24, z]], .032, 7, tint=IRON)
    for s in (-1, 1):
        tube(M, [[0, .34, s * .98], [0, .33, s * 1.12], [.05, .30, s * 1.17], [0, .27, s * 1.12]], .018, 6, tint=IRON)
    if load == 1:
        M.push(0, 0, 0)
        M.parts.append
        coalheap(M, 0, 0, .74, .26, 100, 5, 1.10)
        M.pop()
    if load == 2:
        coalheap(M, 0, 0, .72, .20, 40, 7, 1.06)
        for k in range(9):
            a = k * 2.4
            lump(M, [np.sin(a) * .15 * (k % 4), 1.22 + .05 * (k % 3), np.cos(a) * .2 * (k % 3)], .17 + .05 * (k % 3), ROCKS, (.9, .86, .84), seed=k, n=6)
    return M


def wagon():
    """The coal wagon of the escort: long box on a frame, iron all round, two axles with spoked wheels, a lantern hook, coal to the brim."""
    M = Mesh(325)
    for s in (-1, 1):
        M.beam([s * .55, .62, -1.45], [s * .55, .62, 1.45], .16, .20, WOOD, tint=OAK, wob=.01)
        for i in range(4):
            M.beam([s * (.78 + i * .035), .80 + i * .21, -1.28 - i * .02], [s * (.78 + i * .035), .80 + i * .21, 1.28 + i * .02], .05, .20, PLANK, tint=np.array(DARK) * M.rng.uniform(.9, 1.3), wob=.006, seg=.9, cham=.1)
        for z in (-1.15, -.4, .4, 1.15):
            iron(M, [[s * .80, .60, z], [s * .93, 1.58, z]], .09, .022, tint=RUSTY, up=(s, 0, 0), seg=.5)
            for y in (.8, 1.05, 1.30):
                rivet(M, s * (.827 + (y - .7) * .115), y, z, .02, 0, s)
        iron(M, [[s * .92, 1.60, -1.36], [s * .92, 1.60, 1.36]], .07, .06, tint=IRON, seg=.9)
    for e in (-1, 1):
        for i in range(4):
            M.beam([-.80 - i * .03, .80 + i * .21, e * (1.26 + i * .02)], [.80 + i * .03, .80 + i * .21, e * (1.26 + i * .02)], .05, .20, PLANK, tint=np.array(DARK) * M.rng.uniform(.9, 1.3), wob=.006, cham=.1)
        for x in (-.45, .45):
            iron(M, [[x, .60, e * 1.29], [x, 1.58, e * 1.37]], .09, .022, tint=RUSTY, up=(0, 0, e), seg=.5)
        iron(M, [[-.92, 1.60, e * 1.36], [.92, 1.60, e * 1.36]], .07, .06, tint=IRON, seg=.9)
        M.beam([-.70, .60, e * 1.45], [.70, .60, e * 1.45], .16, .22, WOOD, tint=OAK)
        for x in (-.5, .5):
            lathe_ring_y(M, x, .60, e * 1.56, .06, .02, 10, 5, tint=IRON)
    M.box(1.50, .06, 2.5, 0, .70, 0, PLANK, tint=DARK)
    for n, z in ((1, -.75), (2, .75)):
        def axle():
            tube(M, [[-.66, .36, z], [.66, .36, z]], .045, 8, tint=IRON)
            for s in (-1, 1):
                M.push(s * .56, .36, z, roll=-s * np.pi / 2)
                lathe(M, [[.29, .05], [.35, .05], [.36, .03], [.36, -.03], [.41, -.045], [.41, -.065], [.29, -.06], [.29, .05]], 22, METAL, tex=.5, tint=STEEL)
                lathe(M, [[0, .09], [.07, .085], [.09, .04], [.09, -.05], [0, -.05]], 10, METAL, tex=.5, tint=IRON)
                for k in range(8):
                    a = k / 8 * TAU
                    M.beam([np.cos(a) * .07, 0, np.sin(a) * .07], [np.cos(a) * .31, 0, np.sin(a) * .31], .045, .035, METAL, tint=IRON, up=(0, 1, 0), seg=1)
                M.pop()
        piece(M, n, axle)
    coalheap(M, 0, -.55, .74, .34, 190, 5, 1.46)
    coalheap(M, 0, .55, .74, .38, 190, 8, 1.45)
    M.quad([-.84, 1.46, -1.28], [-.84, 1.46, 1.28], [.84, 1.46, 1.28], [.84, 1.46, -1.28], PLASTER, tint=COAL)
    return M


def sleeper(k):
    M = Mesh(330 + k)
    M.beam([-.78, .0, 0], [.78, .0, .0], .21, .15, WOOD, tint=np.array(DARK) * (1 + .15 * k), wob=.02, seg=.5, cham=.25, back=True)
    for s in (-1, 1):
        iron(M, [[s * .52 - .10, .085, 0], [s * .52 + .10, .085, 0]], .13, .015, tint=RUSTY)
        for d in (-1, 1):
            rivet(M, s * .52 + d * .075, .095, .04 * d, .017, 1, 1)
    return M


def rail():
    """A metre of rail along z: foot, web and a head worn bright."""
    M = Mesh(334)
    ring = np.array([[-.045, 0], [-.045, .012], [-.012, .022], [-.012, .062], [-.028, .070], [-.028, .096], [.028, .096], [.028, .070], [.012, .062], [.012, .022], [.045, .012], [.045, 0]])
    T = (RUSTY, RUSTY, RUSTY, RUSTY, RUSTY, STEEL, RUSTY, RUSTY, RUSTY, RUSTY, RUSTY)
    for i in range(11):
        a, b = ring[i], ring[i + 1]
        M.quad([a[0], a[1], 0], [a[0], a[1], 1], [b[0], b[1], 1], [b[0], b[1], 0], METAL, uv=((0, 0), (0, 1.6), (.1, 1.6), (.1, 0)), tint=np.array(T[i]) * (1.25 if i == 5 else .85))
    return M


def forge():
    """Smith's forge: hearth of stone, hood with a flue into the rock, bellows with its pole, trough, tongs."""
    M = Mesh(340)
    r = np.random.default_rng(6)
    for y, w, d in ((-.35, 2.55, 1.85), (.05, 2.46, 1.76), (.36, 2.42, 1.72), (.64, 2.50, 1.80)):
        n = 5 if y != .64 else 4
        e = np.linspace(-w / 2, w / 2, n + 1) + np.r_[0, r.uniform(-.06, .06, n - 1), 0]
        for i in range(n):
            for s in (-1, 1):
                block(M, e[i + 1] - e[i] - .015, .30 if y > 0 else .40, d / 2 - .01, (e[i] + e[i + 1]) / 2, y, s * d / 4, np.array(HEWN) * r.uniform(.82, 1.1), CUT, tex=1.5)
    for s in (-1, 1):
        block(M, .34, 1.15, .44, s * 1.02, .93, -.52, np.array(HEWN) * .9, CUT)
        block(M, .30, .30, 1.0, s * 1.06, 1.92, -.20, HEWN, CUT)
    block(M, 2.1, 1.2, .30, 0, .93, -.74, np.array(HEWN) * .55, CUT)
    hood = [(-1.22, .42, -.88), (1.22, .42, -.88)]
    for k in range(4):                                                      # hood: four sheets of iron
        a = [(-1.24, 2.08, .50), (1.24, 2.08, .50), (1.24, 2.08, -.88), (-1.24, 2.08, -.88)]
        b = [(-.34, 3.75, -.12), (.34, 3.75, -.12), (.34, 3.75, -.72), (-.34, 3.75, -.72)]
        p, q, s, t = V(*a[k]), V(*a[(k + 1) % 4]), V(*b[(k + 1) % 4]), V(*b[k])
        M.quad(p, q, s, t, METAL, uv=((0, 0), (3, 0), (2.2, 2.6), (.8, 2.6)), tint=np.array(RUSTY) * .62)
        M.quad(q, p, t, s, METAL, uv=((0, 0), (3, 0), (2.2, 2.6), (.8, 2.6)), tint=BLACK)
        iron(M, [p, q], .09, .07, tint=RUSTY, seg=.9)
        iron(M, [p, t], .05, .04, tint=IRON, seg=.9)
    for y in (3.72, 5.0, 6.3, 7.6):
        lathe_xyz(M, 0, y, -.42, [[.36, 0], [.38, .02], [.34, .06], [.33, 1.24], [.35, 1.28]], 14, METAL, np.array(RUSTY) * .60, tex=1.1)
    M.push(-1.85, .95, -.25, yaw=.18)                                       # bellows
    for s, y in ((-1, .10), (1, .52)):
        M.beam([0, y, -.62], [0, y + (.10 if s > 0 else 0), .72], .86, .055, PLANK, tint=OAK, wob=.006)
    for i in range(5):
        k = i / 4
        lathe_xyz(M, 0, .13 + .09 * i, .02, [[.40 - .05 * (i % 2), 0], [.42 + .03 * (i % 2), .045], [.40 - .05 * (i % 2), .09]], 14, SCAN, (.52, .36, .26))
    for x in (-.32, .32):
        for z in (-.5, .5):
            M.beam([x, -1.4, z], [x, .10, z * .9], .11, .11, WOOD, tint=DARK)
    limb(M, [[0, .60, .70], [0, 1.30, .9], [0, 1.55, 1.05]], [.035, .03, .03], 6, WOOD, FRESH, rough=.03)
    M.pop()
    tube(M, [[-1.45, 1.10, -.2], [-1.05, 1.02, -.3], [-.55, 1.0, -.35]], [.07, .06, .045], 9, tint=IRON)
    M.push(1.92, 0, .25)                                                    # trough
    lathe_xyz(M, 0, -.1, 0, [[.40, 0], [.42, .05], [.45, .74], [.40, .74], [.38, .60], [0, .60]], 14, WOOD, WETWOOD, tex=.9)
    for y in (.12, .52):
        lathe_ring_y(M, 0, y, 0, .445, .014, 18, 4, tint=RUSTY)
    M.pop()
    for i, x in enumerate((-.75, -.5, .55, .85)):                            # tongs and hammers on the rim
        tube(M, [[x, 1.94, .50], [x + .02, 1.60, .53], [x + .05, 1.15, .50]], .011, 5, tint=IRON)
        if i % 2:
            block(M, .16, .07, .07, x, 1.90, .53, IRON, METAL)
    hot = Mesh(341)
    hot.push(0, 0, -.12)
    coals(hot, .62, .92, 34, 12, rise=.13)
    hot.pop()
    return M, hot


def anvil(v):
    M = Mesh(345 + v)
    limb(M, [[0, -.35, 0], [0, .30, 0], [.01, .62, 0]], [.42, .36, .34], 13, BARK, OAK, rough=.05, cut=True, seg=.4)
    lathe_ring_y(M, 0, .50, 0, .365, .018, 20, 5, tint=RUSTY)
    T = np.array(STEEL) * .95
    block(M, .44, .10, .30, 0, .62, 0, T, METAL, tex=.6, wob=.003)
    M.beam([0, .70, 0], [0, .86, 0], .20, .18, METAL, tint=T, wob=.002)
    M.beam([-.36, .95, 0], [.30, .95, 0], .22, .19, METAL, tint=T, wob=.002, cham=.05, tex=.6)
    tube(M, [[.28, .955, 0], [.44, .965, 0], [.58, .985, 0], [.68, 1.01, 0]], [.095, .075, .045, .012], 10, tint=T)
    if v:
        M.beam([-.20, 1.075, .05], [.12, 1.075, -.04], .085, .075, METAL, tint=IRON, wob=.002)
        M.beam([.10, 1.075, -.04], [.52, 1.09, -.16], .032, .03, WOOD, tint=FRESH, wob=.002)
    else:
        M.beam([-.05, 1.055, .02], [.34, 1.055, .06], .04, .014, METAL, tint=RUSTY, wob=.001)
    return M


def band(M, w, y, n=6, size=.13):
    """Row of carved lozenges round a square pier, half width w."""
    for k in range(4):
        M.push(yaw=k * np.pi / 2)
        for i in range(n):
            x = (-1 + (2 * i + 1) / n) * w * .86
            a, z = size * .5, w + .012
            P = [[x - a, y, z], [x, y - a, z], [x + a, y, z], [x, y + a, z], [x, y, z + .035]]
            M.add(P, [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], np.array(P)[:, :2] / 1.4, CUT, tint=np.array(HEWN) * 1.05)
        M.pop()


def pillar(v):
    """Pier of the great hall: square and stepped (1) or round and fluted (2)."""
    M = Mesh(350 + v)
    r = np.random.default_rng(v)
    for w, h, y in ((1.62, .75, -.45), (1.40, .24, .30), (1.18, .20, .54)):
        block(M, w, h, w, 0, y, 0, np.array(HEWN) * r.uniform(.85, 1), CUT, cham=.07, seg=.5)
    if v == 1:
        for i, y in enumerate(np.arange(.74, 5.3, .92)):
            w = 1.0 - .012 * i
            block(M, w, .905, w, 0, y, 0, np.array(HEWN) * r.uniform(.84, 1.06), CUT, cham=.16, wob=.012, seg=.45)
        for y in (1.18, 4.88):
            band(M, .50, y)
    else:
        for i, y in enumerate(np.arange(.74, 5.3, .92)):
            R = .52 - .008 * i
            f = lambda u, q, y=y, R=R: np.stack([np.sin(u * TAU) * (R - .035 * np.abs(np.sin(u * TAU * 5)) ** .7), y + q * .91, np.cos(u * TAU) * (R - .035 * np.abs(np.sin(u * TAU * 5)) ** .7)], 1)
            M.grid(f, 40, 2, CUT, lambda u, q, y=y: (u * 2.2 + y, -q * .6 - y), tint=np.array(HEWN) * r.uniform(.84, 1.06))
    for w, h, y in ((1.16, .16, 5.34), (1.38, .20, 5.50), (1.66, .40, 5.70), (1.50, 1.2, 6.10)):
        block(M, w, h, w, 0, y, 0, np.array(HEWN) * r.uniform(.85, 1), CUT, cham=.07, seg=.5)
    return M


def dressed(v):
    """Four metres of wall of squared blocks along x (0…4), 3.3 m high, stones a little proud or sunk."""
    M = Mesh(360 + v)
    r = np.random.default_rng(20 + v)
    y, k = 0, 0
    while y < 3.29:
        h = .55
        e = [0] + [x + r.uniform(-.09, .09) for x in np.arange(.8 if k % 2 else .45, 3.7, .8)] + [4]
        for i in range(len(e) - 1):
            for s in (-1, 1):
                block(M, e[i + 1] - e[i] - .012, h - .012, .55, (e[i] + e[i + 1]) / 2, y, s * (.27 + r.uniform(-.018, .022)), np.array(HEWN) * r.uniform(.78, 1.08), CUT, tex=1.6, cham=.05, wob=.008, seg=.9)
        y += h
        k += 1
    return M


def gate_frame():
    """The rune door's surround, true size: jambs, stepped lintel, sill."""
    M = Mesh(365)
    r = np.random.default_rng(3)
    for s in (-1, 1):
        for y in np.arange(-.5, 4.5, .84):
            block(M, 2.38, .83, 1.60, s * 2.72, y, 0, np.array(HEWN) * r.uniform(.84, 1.06), CUT, tex=1.8, cham=.04, wob=.008, seg=.7)
        for y in np.arange(.02, 4.3, .72):
            block(M, .40, .70, 1.86, s * 1.76, y, 0, np.array(HEWN) * r.uniform(.94, 1.12), CUT, tex=1.4, cham=.06, wob=.006, seg=.6)
    for i in range(5):
        x = -3.12 + i * 1.56
        block(M, 1.54, .95, 1.70, x, 4.52, 0, np.array(HEWN) * r.uniform(.88, 1.06), CUT, tex=1.8, cham=.05, wob=.008, seg=.7)
    block(M, 8.0, .42, 1.9, 0, 5.48, 0, HEWN, CUT, tex=1.8, cham=.07, seg=.6)
    block(M, 7.8, 1.0, 1.7, 0, 5.90, 0, np.array(HEWN) * .8, CUT, tex=1.8, cham=.07, seg=.6)
    M.push(0, 5.02, .87)                                                    # an anvil and a flame over the door
    lathe_xyz(M, 0, 0, 0, [[0, 0]] * 2, 3, CUT, HEWN) if False else None
    for a, b, w in (([-.38, .02, 0], [.38, .02, 0], .14), ([0, -.18, 0], [0, .0, 0], .20), ([-.24, -.26, 0], [.24, -.26, 0], .10)):
        M.beam(a, b, .10, w, METAL, tint=np.array(BRASS) * .62, up=(0, 0, 1) if a[0] == 0 else (0, 1, 0), wob=.002)
    M.pop()
    block(M, 3.2, .30, 2.3, 0, -.22, 0, np.array(HEWN) * .8, CUT, tex=1.6, cham=.05, seg=.6)
    return M


def gate_leaf():
    """Leaf of iron and stone, 3.05 × 4.45, hinged at x = 0, front +z."""
    M = Mesh(366)
    block(M, 3.02, 4.42, .20, 1.525, .03, 0, np.array(HEWN) * .52, CUT, tex=1.9, cham=.10, wob=.004, seg=.5)
    for s in (1, -1):
        z = s * .125
        for y in (.18, 1.45, 2.95, 4.30):
            iron(M, [[.02, y, z], [3.02, y, z]], .20, .05, tint=np.array(RUSTY) * .95, seg=.8)
            for x in np.linspace(.12, 2.92, 9):
                rivet(M, x, y, z + s * .024, .034, 2, s, IRON)
        for x in (.10, 1.52, 2.94):
            iron(M, [[x, .05, z], [x, 4.42, z]], .17, .045, tint=np.array(RUSTY) * .9, up=(0, 0, 1), seg=.8)
        lathe_ring_y(M, 0, 0, 0, .001, .001, 3, 3) if False else None
        a = np.linspace(0, TAU, 33)[:-1]
        tube(M, np.stack([1.525 + np.sin(a) * .62, 2.20 + np.cos(a) * .62, np.full(32, z + s * .02)], 1), .045, 7, tint=np.array(BRASS) * .75, closed=True)
        tube(M, [[1.525 + .16 * np.sin(t), 1.02 + .16 * np.cos(t), z + s * (.10 + .03 * np.cos(t))] for t in np.linspace(0, TAU, 13)[:-1]], .026, 7, tint=IRON, closed=True)
    return M


def runeshrine():
    """Shrine of a rune: stepped foot, pedestal, a niche of three stones, a bowl of iron in it. Front +z."""
    M = Mesh(370)
    r = np.random.default_rng(8)
    for w, h, d, y in ((1.34, .55, 1.14, -.35), (1.12, .16, .94, .20), (.84, .74, .70, .36), (1.02, .16, .86, 1.10)):
        block(M, w, h, d, 0, y, 0, np.array(HEWN) * r.uniform(.9, 1.06), CUT, tex=1.3, cham=.08, wob=.008, seg=.35)
    for s in (-1, 1):
        block(M, .20, .72, .56, s * .38, 1.26, -.06, HEWN, CUT, tex=1.3, cham=.10, wob=.006)
    block(M, .60, .72, .16, 0, 1.26, -.26, np.array(HEWN) * .7, CUT, tex=1.3)
    block(M, 1.06, .20, .78, 0, 1.98, -.04, HEWN, CUT, tex=1.3, cham=.09)
    M.beam([-.46, 2.18, -.04], [.46, 2.18, -.04], .56, .16, CUT, tint=HEWN, cham=.45, tex=1.3)
    lathe_xyz(M, 0, 1.26, .06, [[.10, 0], [.12, .03], [.05, .06], [.06, .10], [.20, .18], [.235, .26], [.215, .265], [.18, .20], [0, .17]], 18, METAL, np.array(BRASS) * .66)
    return M


def crucible():
    """The crucibles of the smelting hall, true size of a brazier scaled 2.6: ring wall, iron pot 2.7 m wide with a lip, trunnions, crane."""
    M = Mesh(380)
    r = np.random.default_rng(4)
    for y, R, n in ((-.4, 1.62, 13), (.12, 1.55, 12), (.62, 1.50, 12)):
        for k in range(n):
            a = (k + .5 * (y > 0)) / n * TAU
            if y > 0 and abs(np.sin(a / 2)) < .12:
                continue                                                    # fire hole in front
            block(M, TAU * R / n * .97, .50, .60, np.sin(a) * (R - .28), y, np.cos(a) * (R - .28), np.array(HEWN) * r.uniform(.7, 1.0), STONE, tex=1.3, yaw=a, cham=.16)
    T = np.array(RUSTY) * .72
    lathe_xyz(M, 0, 1.0, 0, [[.55, 0], [.95, .16], [1.22, .55], [1.36, 1.15], [1.40, 1.85], [1.50, 1.92], [1.52, 2.05], [1.42, 2.08], [1.30, 2.02], [1.24, 1.75]], 30, METAL, T, tex=1.4)
    for y in (1.62, 2.46):
        lathe_ring_y(M, 0, y, 0, 1.31 if y < 2 else 1.41, .055, 30, 6, tint=IRON)
        for k in range(16):
            a = k / 16 * TAU
            R = (1.31 if y < 2 else 1.41) + .055
            lump(M, [np.sin(a) * R, y, np.cos(a) * R], .035, METAL, IRON, n=4, rough=0)
    M.beam([0, 2.98, 1.30], [0, 3.06, 1.86], .46, .12, METAL, tint=T, wob=.004, cham=.3)
    for s in (-1, 1):
        tube(M, [[s * 1.30, 2.25, 0], [s * 1.78, 2.25, 0]], .11, 12, tint=IRON)
        M.beam([s * 1.70, -.3, -.02], [s * 1.70, 2.12, 0], .34, .30, CUT, tint=HEWN, tex=1.3, cham=.08)
        tube(M, [[s * 1.62, 2.4, 0], [s * 1.60, 3.4, 0], [s * .7, 4.4, 0], [0, 4.8, 0]], .035, 7, tint=BLACK)
    tube(M, [[0, 4.8, 0], [0, 12.0, 0]], .05, 6, tint=BLACK)
    hot = Mesh(381)
    hot.grid(lambda u, v: np.stack([np.sin(u * TAU) * v * 1.33, 2.86 + .012 * np.sin(u * 19 + v * 9), np.cos(u * TAU) * v * 1.33], 1), 24, 5, PLASTER, lambda u, v: (np.sin(u * TAU) * v * 1.1, np.cos(u * TAU) * v * 1.1), tint=(.16, .14, .13), glow=.49)
    hot.push(0, -.62, 1.02)
    coals(hot, .55, .74, 16, 4, rise=.12)
    hot.pop()
    cold = Mesh(382)                                                        # the skin of slag that lay on it
    cold.grid(lambda u, v: np.stack([np.sin(u * TAU) * v * 1.32, 2.80 + .03 * np.sin(u * 13 + v * 7), np.cos(u * TAU) * v * 1.32], 1), 20, 4, ROCKS, lambda u, v: (.25 + .2 * np.sin(u * TAU) * v, .25 + .2 * np.cos(u * TAU) * v), tint=(.40, .36, .36))
    M.parts += cold.parts
    return M, hot


def furnace():
    """Shaft furnace at the switch: a blunt tower of stone, 4.4 m, its mouth in front (+z), bands of iron."""
    M = Mesh(385)
    r = np.random.default_rng(14)
    f = lambda y: 1.36 - .16 * y - .10 * np.clip(y - 2.6, 0, 9)
    for i, y in enumerate(np.arange(-.4, 4.2, .40)):
        R = f(max(y, 0))
        n = max(8, int(TAU * R / .62))
        for k in range(n):
            a = (k + .5 * (i % 2)) / n * TAU
            aa = (a + np.pi) % TAU - np.pi
            if .0 < y < 1.1 and abs(aa) * R < .42:
                continue
            block(M, TAU * R / n * .98, .39, .46, np.sin(a) * (R - .20), y, np.cos(a) * (R - .20), np.array((.80, .72, .68)) * r.uniform(.72, 1.05), STONE, tex=1.1, yaw=a, cham=.14, wob=.012)
    M.beam([-.62, 1.28, f(1.2) - .10], [.62, 1.28, f(1.2) - .10], .46, .30, CUT, tint=HEWN, tex=1.2, cham=.1)
    for y in (1.75, 2.95):
        lathe_ring_y(M, 0, y, 0, f(y) + .025, .035, 26, 5, tint=RUSTY)
    lathe_xyz(M, 0, 4.15, 0, [[.78, 0], [.82, .04], [.80, .16], [.62, .18], [.56, -.5]], 18, CUT, HEWN)
    lathe_xyz(M, 0, .1, 0, [[1.02, 0], [1.0, 1.3], [.6, 2.4]], 14, STONE, (.16, .14, .13))
    M.beam([-.55, .02, f(0) + .30], [.55, .02, f(0) + .30], .75, .20, STONE, tint=HEWN, tex=1.2)
    hot = Mesh(386)
    hot.push(0, 0, .78)
    coals(hot, .48, .18, 20, 9, rise=.16)
    hot.pop()
    return M, hot


def headframe():
    """Hoist over the shaft bottom: four legs, a deck, a sheave with its rope, a bucket."""
    M = Mesh(390)
    L = [[-1.7, -.5, -1.7], [1.7, -.5, -1.7], [1.7, -.5, 1.7], [-1.7, -.5, 1.7]]
    U_ = [[-1.2, 8, -1.2], [1.2, 8, -1.2], [1.2, 8, 1.2], [-1.2, 8, 1.2]]
    at = lambda k, y: V(*L[k]) + (V(*U_[k]) - V(*L[k])) * (y + .5) / 8.5
    for k in range(4):
        M.beam(L[k], U_[k], .30, .28, WOOD, tint=OAK, wob=.03, seg=.9, cham=.2)
        for y0, y1 in ((.5, 3.2), (3.2, 5.9)):
            M.beam(at(k, y0), at((k + 1) % 4, y1), .14, .12, WOOD, tint=DARK, wob=.02, seg=1.0)
        for y in (3.2, 5.9, 8.0):
            M.beam(at(k, y), at((k + 1) % 4, y), .20, .20, WOOD, tint=OAK, wob=.02, seg=.9)
    for i in range(9):
        x = -1.32 + i * .33
        if i in (4,):
            continue
        M.beam([x, 6.05, -1.4], [x, 6.05, 1.4], .30, .06, PLANK, tint=np.array(DARK) * M.rng.uniform(.8, 1.3), wob=.01, seg=1.2)
    M.push(0, 8.55, 0, roll=np.pi / 2)
    lathe(M, [[.70, .09], [.82, .09], [.72, .03], [.72, -.03], [.82, -.09], [.70, -.09], [.66, 0], [.70, .09]], 24, METAL, tex=.6, tint=IRON)
    for k in range(6):
        a = k / 6 * TAU
        M.beam([np.cos(a) * .06, 0, np.sin(a) * .06], [np.cos(a) * .70, 0, np.sin(a) * .70], .06, .05, METAL, tint=IRON, up=(0, 1, 0), seg=2)
    M.pop()
    tube(M, [[-.32, 8.55, 0], [.32, 8.55, 0]], .05, 8, tint=IRON)
    for s in (-1, 1):
        M.beam([s * .28, 8.05, -.6], [s * .28, 8.55, 0], .14, .14, WOOD, tint=OAK)
        M.beam([s * .28, 8.05, .6], [s * .28, 8.55, 0], .14, .14, WOOD, tint=OAK)
    tube(M, [[0, 8.5, .74], [0, 5.0, .74], [.02, 1.95, .74]], .022, 6, THATCH, (.9, .8, .62))
    tube(M, [[0, 8.5, -.74], [0, 4.0, -1.0], [0, .75, -1.62]], .022, 6, THATCH, (.9, .8, .62))
    M.push(.02, .95, .74)
    lathe_xyz(M, 0, 0, 0, [[.26, 0], [.30, .02], [.36, .52], [.33, .52], [.27, .06], [0, .06]], 14, WOOD, WETWOOD, tex=.8)
    for y in (.09, .42):
        lathe_ring_y(M, 0, y, 0, .335 if y > .3 else .315, .014, 16, 4, tint=RUSTY)
    tube(M, [[-.34, .48, 0], [-.18, .85, 0], [0, 1.0, 0], [.18, .85, 0], [.34, .48, 0]], .014, 5, tint=IRON)
    M.pop()
    M.push(0, .62, -1.72, roll=np.pi / 2)                                    # windlass
    lathe(M, [[.10, -.95], [.13, -.60], [.13, .60], [.10, .95]], 10, WOOD, tex=.8, tint=OAK)
    M.pop()
    return M


def banner():
    """A tall pole with a cross bar and the cloth of the smiths: dark red, a brass hem, worn below."""
    M = Mesh(395)
    limb(M, [[0, -.5, 0], [0, 2.5, .01], [0, 5.6, 0]], [.062, .05, .04], 8, WOOD, OAK, rough=.04, seg=1.2)
    tube(M, [[-.78, 4.78, .05], [.78, 4.78, .05]], .028, 8, tint=IRON)
    lathe_xyz(M, 0, 5.55, 0, [[0, 0], [.06, .02], [.035, .10], [.075, .20], [0, .42]], 8, METAL, np.array(BRASS) * .8)
    low = lambda u: 1.76 + .16 * np.abs(np.sin(u * 9)) + .10 * np.sin(u * 31)
    fold = lambda u, v: .10 + .055 * np.sin(u * 16 + v * 2) * (.3 + .7 * v) + .03 * np.sin(u * 7 - v * 3)
    def sheet(u, v, x0=0, x1=1, dz=0):
        U = x0 + (x1 - x0) * u
        return np.stack([(-.65 + 1.3 * U) * (1 - .05 * v), 4.76 + (low(U) - 4.76) * v, fold(U, v) + dz], 1)
    for flip in (False, True):
        M.grid(lambda u, v: sheet(u, v), 22, 10, SCAN, lambda u, v: (.512 + .476 * np.abs(u * 1 % 2 - 1), .512 + .476 * np.abs(v * 2 % 2 - 1)), flip=not flip, tint=np.array((1.30, .17, .10)) * (.55 if flip else 1))
    for x0, x1 in ((.03, .10), (.90, .97)):
        M.grid(lambda u, v, a=x0, b=x1: sheet(u, v * .97, a, b, .008), 2, 10, SCAN, lambda u, v: (.52 + .1 * u, .52 + .4 * v), flip=True, tint=(1.9, 1.05, .28))
    c = lambda t, r: ((.5 + np.sin(t) * r / 1.3), (4.76 - (3.55 + np.cos(t) * r)) / 2.9)
    for k in range(9):                                                      # hammer over a flame, sewn on
        t0, t1 = k / 9 * TAU, (k + .72) / 9 * TAU
        U = np.array([c(t0, .32)[0], c(t1, .32)[0], c(t1, .40)[0], c(t0, .40)[0]])
        W = np.array([c(t0, .32)[1], c(t1, .32)[1], c(t1, .40)[1], c(t0, .40)[1]])
        P = sheet(U, W, dz=.012)
        M.add(P, [[0, 2, 1], [0, 3, 2]], [[.52, .52], [.6, .52], [.6, .6], [.52, .6]], SCAN, tint=(1.9, 1.05, .28))
    for x0, x1, y0, y1 in ((-.05, .05, 3.30, 3.80), (-.20, .20, 3.62, 3.80)):
        U = .5 + np.array([x0, x1, x1, x0]) / 1.3
        P = sheet(U, (4.76 - np.array([y0, y0, y1, y1])) / 2.9, dz=.014)
        M.add(P, [[0, 1, 2], [0, 2, 3]], [[.52, .52], [.6, .52], [.6, .6], [.52, .6]], SCAN, tint=(1.9, 1.05, .28))
    return M


def torch():
    M = Mesh(397)
    limb(M, [[0, -.4, 0], [.01, .8, 0], [0, 1.62, 0]], [.055, .048, .042], 8, WOOD, OAK, rough=.05, seg=.8)
    lathe_xyz(M, 0, 1.60, 0, [[.05, 0], [.06, .02], [.13, .16], [.15, .28], [.135, .28], [.10, .16], [0, .13]], 12, METAL, np.array(IRON) * .8)
    for y in (1.45, 1.58):
        lathe_ring_y(M, 0, y, 0, .055, .012, 10, 4, tint=IRON)
    hot = Mesh(398)
    coals(hot, .12, 1.78, 8, 3, size=.045, rise=.05)
    return M, hot


def lamppost():
    """Post with a bracket; the lamp hangs from it at y 2.62, z .75."""
    M = Mesh(399)
    M.beam([0, -.5, 0], [0, 3.35, 0], .17, .17, WOOD, tint=OAK, wob=.02, seg=.8)
    block(M, .46, .34, .46, 0, -.18, 0, HEWN, STONE)
    iron(M, [[0, 3.12, .05], [0, 3.16, .55], [0, 3.10, .75]], .035, .05, tint=IRON, up=(1, 0, 0), seg=.4)
    iron(M, [[0, 2.62, .08], [0, 3.08, .48]], .025, .03, tint=IRON, up=(1, 0, 0), seg=.4)
    tube(M, [[0, 3.08, .75], [0, 2.99, .75]], .008, 5, tint=IRON)
    return M


def chain():
    """Three metres of hoist chain, y 0…3."""
    M = Mesh(401)
    for k in range(20):
        a = np.arange(8) / 8 * TAU
        y = .075 + k * .15
        x = np.sin(a) * .035
        P = np.stack([x if k % 2 else 0 * a, y + np.cos(a) * .10, 0 * a if k % 2 else x], 1)
        tube(M, P, .012, 4, tint=BLACK, closed=True)
    return M


def lampbar():
    """Two posts and three bars full of hooks: the wall where the shift hung its lamps. 3.6 m long along x; hooks every 0.36 m at y 1.15, 1.75, 2.35."""
    M = Mesh(403)
    for s in (-1, 1):
        M.beam([s * 1.8, -.4, 0], [s * 1.8, 2.75, 0], .16, .16, WOOD, tint=OAK, wob=.015)
        M.beam([s * 1.8, 1.4, -.05], [s * 1.8, -.1, -.65], .11, .11, WOOD, tint=DARK, wob=.01)
    for y in (1.62, 2.22, 2.62):
        M.beam([-1.95, y, .02], [1.95, y, .02], .10, .13, WOOD, tint=np.array(DARK) * 1.1, wob=.012, seg=.8)
        for i in range(10):
            x = -1.62 + i * .36
            tube(M, [[x, y, .08], [x, y - .02, .16], [x, y - .01, .19], [x, y + .03, .195]], .007, 4, tint=IRON)
    return M


def bench():
    """Workbench of a lamp maker: vice, tools, jars, half a lamp."""
    M = Mesh(404)
    r = np.random.default_rng(2)
    for i in range(4):
        M.beam([-1.05, .86, -.36 + i * .24], [1.05, .86, -.36 + i * .24], .235, .07, PLANK, tint=np.array(OAK) * r.uniform(.9, 1.2), wob=.006)
    for x in (-.92, .92):
        for z in (-.36, .36):
            M.beam([x, -.2, z], [x * .97, .83, z * .95], .11, .11, WOOD, tint=OAK)
        M.beam([x, .25, -.36], [x, .25, .36], .09, .09, WOOD, tint=DARK)
    M.beam([-.9, .28, -.1], [.9, .28, -.1], .5, .04, PLANK, tint=DARK)
    for k in range(7):
        x, z = -.85 + k * .22 + r.uniform(-.05, .05), -.28 + .10 * (k % 2)
        lathe_xyz(M, x, .895, z, [[0, 0], [.05, 0], [.055, .10 + .02 * (k % 3)], [.035, .13], [.04, .15], [0, .15]], 8, METAL if k % 3 else PLASTER, np.array(BRASS) * .6 if k % 3 else (.55, .40, .28))
    block(M, .16, .16, .20, .70, .895, .30, IRON, METAL, tex=.5)
    tube(M, [[.70, .98, .38], [.70, .98, .62]], .014, 6, tint=IRON)
    tube(M, [[.62, .98, .60], [.78, .98, .60]], .009, 5, tint=IRON)
    for k in range(5):
        M.beam([-.55 + .16 * k, .905, .14 + .04 * (k % 2)], [-.50 + .16 * k, .905, .40], .018, .014, METAL if k % 2 else WOOD, tint=IRON if k % 2 else FRESH, wob=.001)
    return M


def spoon():
    """A wooden spoon, long as a hand and a half, made for a halfling; hangs by its handle from y 0 downwards."""
    M = Mesh(405)
    T = (1.35, 1.02, .70)
    tube(M, [[0, .005, 0], [0, -.05, .003], [.002, -.13, .002], [0, -.20, -.002]], [.007, .0065, .006, .009], 7, WOOD, T, tex=.3)
    M.grid(lambda u, v: np.stack([np.sin(u * TAU) * .030 * np.sin(np.clip(v, .02, 1) * np.pi / 2), -.235 + np.cos(u * TAU) * .040 * np.sin(np.clip(v, .02, 1) * np.pi / 2), -.012 * np.cos(v * np.pi / 2)], 1), 14, 5, WOOD, lambda u, v: (.2 + u * .1, v * .2), tint=np.array(T) * .85)
    M.grid(lambda u, v: np.stack([np.sin(u * TAU) * .030 * np.sin(np.clip(v, .02, 1) * np.pi / 2), -.235 + np.cos(u * TAU) * .040 * np.sin(np.clip(v, .02, 1) * np.pi / 2), -.018 * np.cos(v * np.pi / 2)], 1), 14, 5, WOOD, lambda u, v: (.2 + u * .1, v * .2), tint=T, flip=True)
    tube(M, [[0, .0, 0], [.012, .05, 0], [.0, .10, 0], [-.012, .05, 0]], .0025, 4, THATCH, (1.4, 1.2, .9), closed=True)
    return M


def runestone():
    """What opens the door: a palm-sized plate of slate with a rune cut into it (the page lets it shine)."""
    M = Mesh(407)
    boulderish(M, .22, .30, .075, 3, LICHEN, .5, (6, 8, 2), .012, (.62, .68, .82), arch=.10, y0=0, flat=1.0)
    return M


def great_forge():
    """The Große Esse, true size at scale 1: a drum of masonry 3.35 → 2.45 m, 6.6 m high, twelve ribs, a niche for Milo in front (+z), a bowl of iron on top."""
    M = Mesh(410)
    r = np.random.default_rng(30)
    f = lambda y: 3.20 - .115 * y
    for i, y in enumerate(np.arange(-.6, 5.9, .62)):
        R = f(max(y, 0))
        n = int(TAU * R / 1.02)
        for k in range(n):
            a = (k + .5 * (i % 2)) / n * TAU
            aa = (a + np.pi) % TAU - np.pi
            if 0 <= y < 2.4 and abs(aa) * R < .95:
                continue
            block(M, TAU * R / n * .985, .605, .62, np.sin(a) * (R - .28), y, np.cos(a) * (R - .28), np.array(HEWN) * r.uniform(.72, 1.02), CUT, tex=1.7, yaw=a, cham=.09, wob=.012, seg=.6)
    for s in (-1, 1):                                                       # niche
        block(M, .55, 2.55, 1.0, s * 1.16, -.05, f(1) - .12, HEWN, CUT, tex=1.4, cham=.10, seg=.6)
    block(M, 3.1, .62, 1.05, 0, 2.48, f(2.5) - .12, HEWN, CUT, tex=1.5, cham=.10, seg=.5)
    lathe_xyz(M, 0, -.1, 0, [[2.05, 0], [2.05, 2.6]], 24, CUT, (.10, .09, .085))
    for k in range(12):
        a = (k + .5) / 12 * TAU
        if abs((a + np.pi) % TAU - np.pi) < .5:
            continue
        M.push(yaw=a)
        M.beam([0, -.4, f(0) + .16], [0, 6.2, f(6.2) + .16], .44, .42, CUT, tint=np.array(HEWN) * r.uniform(.85, 1.05), tex=1.5, wob=.01, seg=.8, cham=.12)
        block(M, .62, .34, .62, 0, 6.1, f(6.2) + .12, HEWN, CUT, tex=1.4)
        M.pop()
    for y in (2.95, 5.55):
        lathe_ring_y(M, 0, y, 0, f(y) + .05, .075, 48, 7, tint=np.array(BRASS) * .55)
    T = np.array(RUSTY) * .70
    lathe_xyz(M, 0, 6.05, 0, [[1.5, -.2], [2.35, .12], [2.82, .55], [3.02, 1.05], [3.10, 1.12], [3.06, 1.24], [2.88, 1.22], [2.62, .70], [1.8, .42], [0, .40]], 44, METAL, T, tex=1.6)
    for k in range(24):
        a = k / 24 * TAU
        lump(M, [np.sin(a) * 3.07, 7.10, np.cos(a) * 3.07], .055, METAL, IRON, n=4, rough=0)
    for s in (-1, 1):                                                       # blast pipes of the big bellows
        tube(M, [[s * 3.6, 1.1, -.9], [s * 3.1, 1.2, -.6], [s * 2.6, 1.25, -.4]], [.24, .22, .17], 12, tint=IRON)
    for k in range(70):                                                     # coal laid ready
        a, d = r.uniform(0, TAU), 2.35 * np.sqrt(r.random())
        s = r.uniform(.13, .30)
        M.push(np.sin(a) * d, 6.52 + .42 * (1 - (d / 2.4) ** 2) + s * .2, np.cos(a) * d, r.uniform(0, 6), r.uniform(-.8, .8), r.uniform(-.8, .8))
        M.beam([-s, 0, 0], [s, 0, 0], s * r.uniform(1, 1.5), s * r.uniform(.8, 1.3), PLASTER, tint=np.array(COAL) * r.uniform(1.0, 2.2), seg=9, wob=.006, cham=.28, tex=.8)
        M.pop()
    M.grid(lambda u, v: np.stack([np.sin(u * TAU) * v * 2.6, 6.88 - .38 * v ** 2, np.cos(u * TAU) * v * 2.6], 1), 24, 4, PLASTER, tint=COAL)
    hot = Mesh(411)                                                         # what glows: the bed above, the hearth in the niche
    hot.push(0, 0, 0)
    coals(hot, 2.45, 6.56, 90, 21, size=.20, rise=.52)
    hot.pop()
    hot.push(0, 0, 2.2)
    coals(hot, .70, .12, 26, 22, size=.10, rise=.20)
    hot.pop()
    return M, hot


def bellows():
    """One of the two great bellows beside the Esse, 3 m long, nozzle to +x."""
    M = Mesh(415)
    for y, d in ((.75, 0), (1.95, .16)):
        for i in range(5):
            z = -.72 + i * .36
            M.beam([-1.6, y + d, z * (1.0)], [1.05, y - d * 1.6, z * .55], .35, .09, PLANK, tint=np.array(OAK) * M.rng.uniform(.85, 1.15), wob=.008, seg=.9)
    for i in range(6):
        k = i / 5
        y0 = .80 + k * 1.02
        a = np.linspace(0, TAU, 25)
        R = .92 + .08 * (i % 2)
        M.push(-.45, y0, 0)
        M.grid(lambda u, v, R=R: np.stack([np.sin(u * TAU) * (1.12 * R + .07 * np.sin(v * np.pi)) + .1, v * .205, np.cos(u * TAU) * (.80 * R + .07 * np.sin(v * np.pi))], 1), 22, 3, SCAN, lambda u, v: (.52 + .44 * np.abs(u * 6 % 2 - 1), .52 + .2 * v), tint=(.55, .37, .26))
        M.pop()
    tube(M, [[1.0, 1.25, 0], [1.6, 1.2, 0], [2.3, 1.15, 0]], [.26, .20, .17], 12, tint=IRON)
    for x in (-1.5, .9):
        for z in (-.7, .7):
            M.beam([x, -.4, z], [x, 2.9 if x < 0 else .85, z], .20, .20, WOOD, tint=OAK, wob=.012)
    M.beam([-1.5, 2.85, -.9], [-1.5, 2.85, .9], .22, .22, WOOD, tint=OAK)
    M.beam([-2.4, 2.35, 0], [-.6, 3.35, 0], .16, .16, WOOD, tint=OAK)
    tube(M, [[-.7, 3.28, 0], [-.7, 2.2, 0]], .02, 5, tint=BLACK)
    return M


def things():
    """name → (what builds it, reach of the occlusion, ground takes part)"""
    t = dict(lamp=(lambda: lamp(0), .15, 0), lamp_off=(lambda: lamp(0, False), .15, 0), hang=(lambda: lamp(4.5), .15, 0), hang_off=(lambda: lamp(4.5, False), .15, 0), hang_far=(lambda: lamp(4.5, True, True), .15, 0), hang_far_off=(lambda: lamp(4.5, False, True), .15, 0),
             support0=(lambda: support(3.6), .9, 1), support1=(lambda: support(5.0), .9, 1), wagon=(wagon, .6, 1), sleeper0=(lambda: sleeper(0), .2, 1), sleeper1=(lambda: sleeper(1), .2, 1), rail=(rail, .12, 1), forge=(forge, .9, 1),
             gate_frame=(gate_frame, 1.2, 1), gate_leaf=(gate_leaf, .4, 1), runeshrine=(runeshrine, .5, 1), crucible=(crucible, 1.0, 1), furnace=(furnace, 1.0, 1), headframe=(headframe, 1.2, 1), banner=(banner, .5, 1), torch=(torch, .3, 1),
             lamppost=(lamppost, .5, 1), chain=(chain, .08, 0), lampbar=(lampbar, .4, 1), bench=(bench, .6, 1), spoon=(spoon, .04, 0), runestone=(runestone, .1, 0), great_forge=(great_forge, 1.6, 1), bellows=(bellows, .8, 1))
    for v in (0, 1, 2):
        t[f'minecart{v}'] = (lambda v=v: bucket_cart(v), .6, 1)
    for v in (0, 1):
        t[f'anvil{v}'] = (lambda v=v: anvil(v), .5, 1)
        t[f'dressed{v}'] = (lambda v=v: dressed(v), .8, 1)
        t[f'pillar{v + 1}'] = (lambda v=v: pillar(v + 1), .9, 1)
    return t


def finish(name, fn, dist, floor):
    r, out = fn(), {}
    for M, end in zip(r if isinstance(r, tuple) else (r,), ('', '_hot')):
        for q in M.parts:
            q['c'] = np.clip(q['c'], 0, 1.99)
            bad = np.linalg.norm(q['n'], axis=1) < .5
            if bad.any():
                q['n'][bad] = unit(q['p'][bad] - q['p'].mean(0) + 1e-5)
        m = M.done()
        keep, c, lit = m['w'].copy(), m['c'].copy(), m['g'] > 0
        m = bake_ao(m, dist, bool(floor), .9, 20) if not end else m
        m['c'][lit] = c[lit]
        m['w'] = keep
        out[name + end] = dict(solid=m)
    return out


if __name__ == '__main__':
    os.makedirs(wc.WORK, exist_ok=True)
    os.makedirs(TARGET, exist_ok=True)
    want, meshes = sys.argv[1:], {}
    for n, (fn, dist, floor) in things().items():
        store = wc.WORK + 't5_' + n + '.pkl'
        if not os.path.exists(store) or 'all' in want or any(n.startswith(w) for w in want):
            pickle.dump(finish(n, fn, dist, floor), open(store, 'wb'))
            print('built', n, {k: len(v['solid']['t']) for k, v in pickle.load(open(store, 'rb')).items()}, flush=True)
        meshes.update(pickle.load(open(store, 'rb')))
    st = write_glb(TARGET + 'things5.glb', meshes, dict(info={}))
    print('triangles', sum(v['solid'][0] for v in st.values()), 'bytes', os.path.getsize(TARGET + 'things5.glb'))
