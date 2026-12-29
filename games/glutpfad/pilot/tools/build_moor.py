#!/usr/bin/env python3
"""build_moor - creatures of chapter 3: schrat (Moorschrat), moorkriecher, moormutter. Own sculptures, workshop in creature.py.

  . env.sh;  $PY pilot/tools/build_moor.py schrat|moorkriecher|moormutter [--clay] [--out file.glb]
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature import *

WHO = next((a for a in sys.argv[1:] if not a.startswith('-')), 'schrat')
CLAY = '--clay' in sys.argv
OUT = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else os.path.join(WORK, WHO + '.glb')
C = lambda *c: np.array(c, float)
ridge = lambda a: 1 - np.abs(2 * a - 1)


# ---- stuff all of them are made of ------------------------------------------------------------------------------------------
def bark_relief(p, amp=.018):
    q = p + (fbm(p * 5, 2, 3)[:, None] - .5) * .10
    a = ridge(fbm(q * [19, 3.4, 19], 3, 11)) ** 2.4
    b = ridge(fbm(q * [42, 9, 42], 2, 12))
    return -amp * a - amp * .30 * b + amp * .55


def wood_relief(p, amp=.007):
    q = p + (fbm(p * 7, 2, 5)[:, None] - .5) * .08
    return -amp * ridge(fbm(q * [34, 6, 34], 3, 21)) ** 1.5 + amp * .4


def moss_mask(P, where=1.0, much=.5):
    n = P.noise(3.1, 3, 31) * .6 + P.noise(14, 2, 32) * .4
    return smoothstep(1 - much, 1.18 - much, n + P.up * .42 + (.75 - P.ao) * .25) * where


def moss(P, wet=.0):
    a, b = P.noise(150, 2, 41), P.noise(46, 2, 42)
    c = lerp(C(.030, .042, .008), C(.135, .150, .030), (a * .75 + b * .25)[:, None] ** 1.5)
    c = lerp(c, C(.17, .13, .04), (smoothstep(.55, .8, P.noise(5, 2, 43)) * .45)[:, None])
    return c, .004 + .0045 * b + .0030 * a, lerp(np.full(len(a), .93), .45, wet)


def lichen(P):
    g = P.noise(70, 2, 51)
    return lerp(C(.26, .29, .21), C(.45, .47, .36), g[:, None]), .0012 + .0016 * g, np.full(len(g), .9)


def lichen_mask(P, much=.4):
    return smoothstep(.0, .05, P.noise(9, 3, 52) * .55 + P.noise(38, 2, 53) * .45 - (.76 - much * .4)) * .9


def mud(P, tone=(.040, .029, .019)):
    c, h, r = P.stuff('dry_ground_01', .55)
    k = P.noise(26, 2, 61)
    return C(*tone) * (.55 + .9 * luminance(c) / .25)[:, None] * (.8 + .4 * k)[:, None], .0015 * h + .002 * k, lerp(.22, .5, k)


def bark(P, tone=C(.78, .82, .80), tile=.85):
    c, h, r = P.stuff('pine_bark', tile)
    c = lerp(c, np.repeat(luminance(c)[:, None], 3, 1), .72) * tone
    c *= (.62 + .75 * h)[:, None]
    return c, h * .0075, lerp(.95, .72, h)


def wood(P, tone=C(.60, .52, .42), tile=.7, off=.3):
    c, h, r = P.stuff('rough_wood', tile, off)
    return c * tone * (.7 + .5 * h)[:, None], h * .0035, np.full(len(h), .74)


def curtain(cards, S, spots, lane, L, W, g, segs=3, sag=.0):
    for p, out, bones in spots:
        l = L * g.uniform(.65, 1.2)
        cards.add(V(*p) + g.normal(size=3) * .012, (g.uniform(-.12, .12), -1, g.uniform(-.12, .12)), l, W * g.uniform(.7, 1.25), lane, bones, out, segs, bow=g.uniform(.02, .10), sag=sag)


def moss_mats(size=(1024, 1024), **kw):
    a = strands_picture(size, **kw)
    return {'cloth_moss': dict(color=a, alphaMode='MASK', alphaCutoff=.42, doubleSided=True, roughness=.85, quality=74)}


def dark_moss():
    m = moss_mats()
    a = np.array(m['cloth_moss']['color'], dtype=np.float32)
    top = 255. if a.max() > 1.5 else 1.
    a[..., :3] = np.clip(a[..., :3] * [.50, .56, .50], 0, top)
    m['cloth_moss']['color'] = a.astype(np.asarray(moss_mats()['cloth_moss']['color']).dtype)
    return m


def on_surface(S, spots, pull=.6):
    """Move points onto the surface along the gradient."""
    p = np.array([V(*s) for s in spots])
    for _ in range(12):
        d = S.at(p)
        p = p - S.grad(p) * (d * pull)[:, None]
    return p, S.grad(p)


# ---- Moorschrat -------------------------------------------------------------------------------------------------------------
def schrat():
    rig = Bones('schrat', skip=r'^(lanternPivot|w_|cape|lure|lich)')
    S = Sculpt(rig)
    S.warp = lambda p: (np.stack([fbm(p * 2.6 + i * 9.1, 2, 70 + i) for i in range(3)], 1) - .5) * .13
    S.apart(.050)
    tr = spine_of(rig, .13)
    g = R_(5)
    # trunk: an old stump, ropes of root under the bark
    S.use('bark').on(tr)
    S.cone((0, .80, -.01), (0, 1.25, .0), .335, .375, k=.05, sides=False, flat=((0, 0, 1), .86))
    S.cone((0, 1.25, .0), (0, 1.76, -.03), .375, .455, k=.06, sides=False, flat=((0, 0, 1), .82))
    S.bundle((0, .76, 0), (0, 1.86, -.02), .31, .42, 13, .10, .068, k=.045, seed=3, sides=False, squash=(1, .82), belly=.10, n=6)
    S.use('root')
    S.path([(-.34, 1.72, .22), (-.27, 1.54, .33), (-.24, 1.30, .33), (-.16, 1.08, .33), (-.20, .84, .26)], .034, .020, k=.024, wob=.014, seed=8, sides=False)
    S.path([(.30, 1.74, .22), (.24, 1.50, .33), (.27, 1.22, .28), (.16, 1.00, .30), (.20, .78, .22)], .034, .020, k=.018, wob=.014, seed=9, sides=False, n=11)
    S.path([(-.20, 1.52, .35), (-.26, 1.28, .30), (-.14, 1.06, .33), (-.22, .82, .24)], .026, .014, k=.014, wob=.014, seed=12, sides=False, n=9)
    S.path([(-.30, 1.2, -.22), (.05, 1.45, -.35), (.33, 1.62, -.20)], .045, .035, k=.02, wob=.01, seed=10, sides=False)
    # shoulders, a mossy hump behind the head
    S.use('bark').on('upperArm')
    S.ball((.45, 1.86, -.02), (.21, .20, .22), k=.08)
    S.use('hump').on('chest')
    S.ball((0, 1.93, -.20), (.36, .20, .20), k=.10, sides=False)
    S.ball((.20, 2.02, -.22), (.17, .13, .15), k=.08, sides=False)
    # head: the broken top of the stump
    S.use('bark').on('head')
    S.cone((0, 1.92, .12), (0, 2.34, .08), .235, .235, k=.05, sides=False, flat=((0, 0, 1), .94))
    S.bundle((0, 1.90, .12), (0, 2.36, .08), .215, .220, 9, .05, .050, k=.03, seed=14, sides=False, n=4)
    S.use('split')
    for i in range(11):                                                # what is left of the trunk: broad jagged slabs, tallest behind and to the right
        a = 2 * math.pi * (i + g.uniform(-.25, .25)) / 11
        r, tall = .190 + g.uniform(-.015, .012), .5 - .5 * math.sin(a - .5)
        h, w = .05 + (.10 + .26 * tall) * g.uniform(.35, 1), g.uniform(.052, .078)
        c, s_ = math.cos(a), math.sin(a)
        b, side = V(c * r, 2.24, .08 + s_ * r), V(-s_, 0, c)
        S.cone(b, b + V(c * .01, h * .62, s_ * .01), w, w * .74, k=.018, sides=False, flat=((c, 0, s_), .50))
        S.cone(b + V(0, h * .5, 0) + side * w * .22, b + V(c * .015, h, s_ * .015) + side * g.uniform(.1, .5) * w, w * .55, .015, k=.010, sides=False, flat=((c, 0, s_), .55))
    S.use('in')
    S.cone((0, 2.60, .07), (0, 2.24, .07), .175, .10, k=.02, sub=True, sides=False)
    # face: two knot holes under a heavy ridge, the scar of a branch, a crack for a mouth
    S.use('bark')
    S.path([(-.25, 2.235, .18), (-.15, 2.250, .315), (-.02, 2.195, .365), (.12, 2.235, .335), (.25, 2.290, .18)], .060, .050, k=.040, sides=False, wob=.006, knots=.2, seed=3, n=14)
    S.path([(-.23, 2.10, .22), (-.19, 1.98, .30), (-.20, 1.84, .26)], .040, .030, k=.035, sides=False, seed=4)
    S.path([(.24, 2.14, .20), (.21, 2.00, .29), (.17, 1.88, .30)], .036, .030, k=.035, sides=False, seed=5)
    S.ball((-.015, 2.085, .335), (.050, .056, .045), k=.030, sides=False)
    S.path([(-.23, 1.90, .16), (-.17, 1.835, .300), (0, 1.830, .365), (.17, 1.815, .305), (.24, 1.89, .16)], .060, .064, k=.040, sides=False, seed=6, knots=.15, wob=.006)
    S.use('in')
    S.ball((.112, 2.145, .330), (.060, .040, .110), k=.012, sub=True, rot=(0, 0, 12), sides=1)
    S.ball((.106, 2.135, .330), (.046, .046, .110), k=.012, sub=True, rot=(0, 0, 8), sides=-1)
    S.ball((-.012, 2.085, .385), (.022, .028, .040), k=.008, sub=True, sides=False)

    def crack(p):
        x = p[:, 0]
        m = 1.965 - 1.75 * x * x + .012 * np.sin(x * 47 + 1) + .008 * np.sin(x * 101)
        hi = .036 * np.sqrt(np.clip(1 - (x / .195) ** 2, 0, 1)) * (1 + .35 * np.sin(x * 71 + 2))
        return np.maximum(np.maximum(np.abs(p[:, 1] - m) - hi, np.abs(x) - .195), .14 - p[:, 2]) * .8
    S.any(crack, (-.20, 1.84, .13), (.20, 2.03, .52), k=.010, sub=True, sides=False)
    S.use('eye').ball((.109, 2.142, .252), .027, k=0)
    S.use('tooth')
    for i, x in enumerate((-.140, -.088, -.036, .022, .078, .130)):
        m, z = 1.965 - 1.75 * x * x, .335 - x * x * 3
        S.cone((x, m + .050, z - .01), (x + g.uniform(-.014, .014), m + g.uniform(-.014, .006), z + .005), .016, .006, k=.008, sides=False)
        S.cone((x + .024, m - .052, z), (x + .024 + g.uniform(-.014, .014), m + g.uniform(-.008, .010), z + .012), .015, .006, k=.008, sides=False)
    # arms: thick braids of root that end in fists
    S.use('root')
    S.cone((.455, 1.84, -.01), (.445, 1.36, 0), .105, .095, k=.03, bones='upperArm')
    S.bundle((.460, 1.86, -.01), (.445, 1.33, 0), .125, .100, 7, .45, .050, 'upperArm', k=.018, seed=21, n=6)
    S.cone((.445, 1.36, 0), (.455, .86, .01), .100, .150, k=.03, bones='foreArm')
    S.bundle((.445, 1.40, 0), (.460, .82, .01), .098, .160, 8, -.40, .058, 'foreArm', k=.020, seed=22, n=7, belly=.12, taper=1.0)
    S.use('fist').on('hand')
    S.ball((.470, .700, .02), (.125, .150, .165), k=.04)
    for i, z in enumerate((.150, .062, -.028, -.112)):
        r = (.058, .064, .061, .052)[i]
        S.path([(.500, .835, z * .85), (.605, .715, z), (.590, .590, z * 1.02), (.480, .530, z), (.385, .580, z * .95), (.385, .665, z * .9)], r, r * .72, k=.012, seed=40 + i, knots=.14, wob=.005, n=11)
    S.path([(.455, .850, .115), (.415, .720, .215), (.400, .600, .185), (.415, .560, .110)], .056, .034, k=.014, seed=46, knots=.1)
    # legs: butts of roots, toes that hold on to the ground
    S.use('bark').on('thigh')
    S.cone((.195, .92, 0), (.215, .46, .01), .175, .150, k=.06)
    S.bundle((.195, .90, 0), (.215, .44, .01), .150, .135, 7, .15, .055, k=.028, seed=31, n=4)
    S.on('shin')
    S.cone((.215, .48, .01), (.225, .12, .0), .145, .165, k=.05)
    S.bundle((.215, .50, .01), (.228, .10, .0), .130, .165, 8, .12, .050, k=.025, seed=32, n=4, taper=1.05)
    S.use('root').on('foot')
    S.ball((.228, .085, .02), (.165, .095, .175), k=.05)
    for i, (a, l) in enumerate(((78, .35), (48, .33), (108, .33), (12, .28), (150, .24), (-60, .26), (-115, .24))):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        S.path([(.228 + c * .08, .16, .02 + s * .09), (.228 + c * l * .62, .085, .02 + s * l * .66), (.228 + c * l * .92, .030, .02 + s * l), (.228 + c * (l + .04), .012, .02 + s * (l + .08))], .062, .018, k=.022, seed=50 + i, wob=.006, knots=.1, n=7)
    # plates of bark over it, like shingles
    S.use('plate')
    pl = [  # centre, normal, half width/height, joint, side, tilt
        ((.50, 2.015, -.02), (.35, 1, .05), (0, .1, 1), (.17, .20), 'upperArm', True, .10), ((.630, 1.88, .02), (1, .35, .05), (0, 1, 0), (.17, .15), 'upperArm', True, .30), ((.560, 1.86, .185), (.55, .2, 1), (0, 1, 0), (.12, .14), 'upperArm', True, .22),
        ((.585, 1.66, .04), (1, .02, .15), (0, 1, 0), (.12, .15), 'upperArm', True, .25),
        ((.18, 1.62, .335), (.35, .02, 1), (.1, 1, 0), (.13, .20), 'chest', True, .16), ((-.03, 1.36, .365), (0, 0, 1), (.1, 1, 0), (.13, .16), 'spine', False, .16), ((.235, 1.30, .275), (.7, 0, 1), (0, 1, 0), (.10, .17), 'spine', True, .18),
        ((.13, 1.00, .315), (.3, 0, 1), (0, 1, 0), (.12, .16), 'hips', True, .20), ((.33, 1.08, .10), (1, 0, .3), (0, 1, 0), (.12, .20), 'hips', True, .16),
        ((.17, 1.62, -.345), (.3, 0, -1), (0, 1, 0), (.17, .21), 'chest', True, .18), ((-.02, 1.30, -.345), (0, 0, -1), (0, 1, 0), (.17, .20), 'spine', False, .20), ((.21, 1.14, -.28), (.7, 0, -1), (0, 1, 0), (.12, .18), 'spine', True, .18), ((0, .93, -.31), (0, 0, -1), (0, 1, 0), (.16, .16), 'hips', False, .22),
        ((.590, 1.12, .02), (1, .0, .1), (0, 1, 0), (.115, .20), 'foreArm', True, .16), ((.480, 1.10, .165), (.2, 0, 1), (0, 1, 0), (.10, .18), 'foreArm', True, .14), ((.500, 1.02, -.165), (.3, 0, -1), (0, 1, 0), (.10, .17), 'foreArm', True, .16),
        ((.335, .70, .05), (1, 0, .2), (0, 1, 0), (.12, .17), 'thigh', True, .15), ((.225, .68, .160), (.1, 0, 1), (0, 1, 0), (.12, .15), 'thigh', True, .15), ((.240, .33, .165), (.1, 0, 1), (0, 1, 0), (.11, .13), 'shin', True, .18), ((.375, .30, .0), (1, 0, 0), (0, 1, 0), (.11, .14), 'shin', True, .18),
        ((.0, 2.36, -.165), (0, .1, -1), (0, 1, 0), (.17, .17), 'head', False, .08), ((.225, 2.20, .03), (1, .05, .1), (0, 1, 0), (.12, .18), 'head', True, .10)]
    for i, (c, n, u, (w, h), b, sd, tl) in enumerate(pl):
        for s in ((1, -1) if sd else (0,)):
            m = V(s or 1, 1, 1)
            S.plate(V(*c) * m, V(*n) * m, V(*u) * m, (w * g.uniform(.86, 1.12), h * g.uniform(.86, 1.12), .017), b, k=.010, seed=100 + i * 2 + (s < 0), curve=2.0, sides=False, tilt=tl + g.uniform(-.05, .05), rough=.26, lump=.035)
    # dead branches out of hump and shoulder, shelves of fungus
    S.use('split').on('chest')
    S.path([(-.16, 1.98, -.24), (-.24, 2.22, -.36), (-.22, 2.46, -.40), (-.31, 2.66, -.44)], .046, .014, k=.02, sides=False, wob=.012, seed=60, knots=.1)
    S.path([(-.225, 2.40, -.39), (-.12, 2.50, -.46), (-.08, 2.60, -.46)], .022, .008, k=.01, sides=False, wob=.008, seed=61)
    S.path([(.27, 2.02, -.24), (.38, 2.20, -.34), (.40, 2.34, -.36)], .044, .026, k=.02, sides=False, wob=.01, seed=62)
    S.use('fungus')
    for i, (c, r, b, s) in enumerate((((.605, 1.52, .06), .085, 'upperArm', 1), ((.590, 1.43, .02), .060, 'upperArm', 1), ((-.30, 1.62, .27), .080, 'chest', False), ((-.335, 1.52, .22), .060, 'chest', False), ((-.23, 2.33, .16), .055, 'head', False))):
        S.ball(c, (r, r * .34, r), k=.006, bones=b, sides=s)

    def relief(p, n, T, names):
        t = np.array(names, object)[T]
        h = np.where(np.isin(t, ['bark', 'plate', 'hump']), bark_relief(p, .026), wood_relief(p, .009))
        h = np.where(np.isin(t, ['eye', 'tooth', 'fungus', 'in']), wood_relief(p, .003), h)
        up = smoothstep(.35, .8, n[:, 1]) * np.isin(t, ['bark', 'plate', 'hump', 'root'])
        return h + up * .012 * fbm(p * 22, 2, 71)
    box = (V(-.80, -.02, -.62), V(.80, 2.86, .66))
    if CLAY:
        v = lambda a, d, y, f, h=0: ((math.sin(math.radians(a)) * d, y + h, math.cos(math.radians(a)) * d), (0, y, 0), f)
        clay(S, box, .011, OUT.replace('.glb', ''), [v(0, 7, 1.35, 24), v(40, 7, 1.35, 24, .6), v(90, 7, 1.35, 24), v(180, 7, 1.35, 24), v(12, 3.2, 2.12, 20, .1), v(60, 4, .9, 24, .3)], relief)
        return sheet([OUT.replace('.glb', f'-{i}.png') for i in range(6)], OUT.replace('.glb', '-clay.jpg'))

    def paint(P):
        t = P.tag
        inside = np.clip(t('in'), 0, 1)
        w = wood(P)
        # one old trunk: dark wet bark, moss only where rain falls on it, raw wood where he strikes
        fist = np.clip(t('fist') * 1.2, 0, 1)
        raw = wood(P, C(1.50, 1.20, .84), .6)
        grey = lerp(C(.55, .47, .39), C(.72, .62, .51), smoothstep(.3, .7, P.noise(2.2, 2, 98))[:, None])
        old = bark(P)
        old = (old[0] * grey, old[1], old[2])
        col = mixed(old, (wood(P, C(.50, .39, .28), .6), t('root')), (raw, fist), (wood(P, C(1.15, .88, .58), .5), t('split')), (wood(P, C(.16, .11, .07)), inside), (wood(P, C(1.5, 1.35, 1.0), .3), t('tooth')))
        fu = P.noise(40, 2, 91)
        rings = .5 + .5 * np.sin(np.linalg.norm(P.p * [1, 0, 1] - [.55, 0, 0], axis=1) * 330)
        col = mixed(col, ((lerp(C(.30, .19, .09), C(.50, .40, .26), (rings * .6 + fu * .4)[:, None]), .001 * rings, np.full(len(fu), .8)), t('fungus')))
        solid = 1 - np.clip(t('eye', 'tooth', 'in', 'fungus') * 1.5, 0, 1)
        rain = smoothstep(.34, .74, P.up + (P.noise(4, 3, 31) - .5) * .55 + (P.noise(17, 2, 32) - .5) * .30) * smoothstep(1.0, 1.35, P.p[:, 1])
        m = moss(P)
        green = (lerp(C(.017, .026, .006), C(.070, .094, .020), (P.noise(150, 2, 41) * .7 + P.noise(30, 2, 42) * .3)[:, None] ** 1.4), m[1], m[2])
        col = mixed(col, (lichen(P), lichen_mask(P, .16) * solid * t('bark', 'plate') * .75), (green, rain * solid * (1 - fist)), (green, t('hump') * smoothstep(-.1, .5, P.up) * .85))
        low = smoothstep(.62, .05, P.p[:, 1] + (P.noise(6, 3, 95) - .5) * .55)
        col = mixed(col, (mud(P), low * .92 * solid), (mud(P), fist * smoothstep(.62, .46, P.p[:, 1] + (P.noise(9, 2, 96) - .5) * .2) * .35))
        c, h, r = col
        wet = smoothstep(.45, .7, P.noise(3.5, 2, 97)) * .35 + low * .3                          # the fen drips from him
        r = np.clip(r - wet * .45, .16, 1)
        c = c * (1 - .35 * wet * (1 - .7 * fist))[:, None]
        e = t('eye')
        glow = (C(.95, .80, .32)[None] * (e * smoothstep(.0, .5, e))[:, None]) + C(.42, .43, .13) * (inside * (.30 + .70 * smoothstep(1.98, 2.06, P.p[:, 1])) * smoothstep(2.26, 2.14, P.p[:, 1]) * smoothstep(1.78, 1.90, P.p[:, 1]) * (P.p[:, 2] > .02) * (.35 + .65 * smoothstep(.35, .65, P.noise(13, 2, 99))))[:, None]
        return lerp(c, C(.30, .25, .12), e[:, None]), h, r, glow

    cards = Cards(rig, 3)
    spots = [((.62, 1.80, .10), 'upperArm'), ((.64, 1.78, -.08), 'upperArm'), ((.56, 1.76, .19), 'upperArm'), ((.60, 1.06, .10), 'foreArm'), ((.62, 1.02, -.04), 'foreArm'), ((.50, 1.00, .20), 'foreArm'), ((.55, 1.00, -.18), 'foreArm'),
             ((.20, 1.78, .33), 'chest'), ((.30, 1.72, -.33), 'chest'), ((.10, 1.72, -.38), 'chest'), ((.36, .92, .16), 'hips'), ((.20, .86, .32), 'hips'), ((.24, .84, -.28), 'hips'), ((.08, .84, -.30), 'hips')]
    pts, bones = [], []
    for c, b in spots:
        for s in (1, -1):
            pts.append(V(*c) * [s, 1, 1])
            bones.append(b + ('L' if s > 0 else 'R') if b in ('upperArm', 'foreArm') else b)
    ps, ns = on_surface(S, pts)
    for i, (p, n, b) in enumerate(zip(ps, ns, bones)):
        lane = (0, 0, 1, 0, 1)[i % 5]
        for k in range(2 if b.startswith('upper') or b == 'chest' else i % 2):
            cards.add(p - n * .02 + g.normal(size=3) * .02 + V(0, .02, 0), (n[0] * .15 + g.uniform(-.1, .1), -1, n[2] * .15 + g.uniform(-.1, .1)), g.uniform(.26, .50), g.uniform(.16, .28), lane, b, n + g.normal(size=3) * .3, 3, bow=.05)
    for x in np.linspace(-.18, .18, 6):                                 # beard under the mouth
        cards.add((x, 1.86, .36 - x * x * 3), (x * .3, -1, .10), g.uniform(.26, .46), .15, (1, 0, 1, 1, 0, 1)[int((x + .18) / .073)], 'head', (x * 2, .1, 1), 3, bow=.04)
    for i in range(9):                                                 # sedge on the hump
        a = g.uniform(0, 6.28)
        cards.add((g.uniform(-.24, .30), 2.04, -.22 + g.uniform(-.10, .06)), (math.cos(a) * .35, 1, math.sin(a) * .3 - .1), g.uniform(.34, .58), g.uniform(.14, .22), 3, 'chest', (math.sin(a), .2, math.cos(a)), 3, bow=.10, part=(0, 1))
    dens = lambda p: 1 + .8 * ((p[:, 1] > 1.84) & (p[:, 2] > .16) & (np.abs(p[:, 0]) < .30))
    prot = lambda v: .55 * ((v[:, 1] > 1.80) & (v[:, 2] > .14) & (np.abs(v[:, 0]) < .30)) + .25 * (v[:, 1] < .9) * (np.abs(v[:, 0]) > .32)
    finish(S, OUT, box, (.0130, .0070), 10800, relief, paint, [cards.part()], dark_moss(), density=dens, protect=prot, rounds=9, soft=.016, extras={'mire': 1}, debug=OUT.replace('.glb', ''))


# ---- Moorkriecher -----------------------------------------------------------------------------------------------------------
def crawler_bones():
    """Joints of the game's crawler (beasts.js, buildCrawler)."""
    B = Bones.__new__(Bones)
    B.names, B.parent, B.P, B.sockets, B.chains, B.ix = [], {}, {}, [], [], {}
    for n, p, at in (('root', None, (0, 0, 0)), ('body', 'root', (0, .34, 0)), ('head', 'body', (0, .34, .42)), ('jaw', 'head', (0, .29, .50)), ('tail1', 'body', (0, .34, -.46)), ('tail2', 'tail1', (0, .31, -.76))):
        B.add(n, p, at)
    for i, z in enumerate((.3, 0, -.3)):
        for s, sx in (('L', 1), ('R', -1)):
            B.add(f'a{i}{s}', 'body', (sx * .22, .34, z))
            B.add(f'b{i}{s}', f'a{i}{s}', (sx * .5, .56, z * 1.35))
    for n, b, at in (('head', 'head', (0, .38, .56)), ('chest', 'body', (0, .36, 0)), ('back', 'body', (0, .56, -.05)), ('mouth', 'head', (0, .30, .70))):
        B.socket(n, b, at)
    return B


def moorkriecher():
    """Armoured louse of the bog, broad as a cartwheel: five plates grown over with moss, six jointed legs, a flat head with hooked jaws."""
    rig = crawler_bones()
    S = Sculpt(rig)
    S.warp = lambda p: (np.stack([fbm(p * 5 + i * 9.1, 2, 80 + i) for i in range(3)], 1) - .5) * .035
    S.use('flesh').on('body')
    S.cone((0, .345, .30), (0, .355, -.05), .15, .20, k=.05, sides=False, flat=((0, 1, 0), .62))
    S.cone((0, .355, -.05), (0, .340, -.42), .20, .12, k=.05, sides=False, flat=((0, 1, 0), .62))
    S.cone((.10, .33, .22), (.13, .33, -.30), .10, .10, k=.04, flat=((0, 1, 0), .6))
    S.cone((0, .420, .245), (0, .430, -.02), .185, .235, k=.05, sides=False, flat=((0, 1, 0), .62))          # it fills its shell
    S.cone((0, .430, -.02), (0, .400, -.37), .235, .150, k=.05, sides=False, flat=((0, 1, 0), .62))
    S.cone((.12, .375, .33), (0, .455, .345), .070, .085, k=.05)
    S.use('shell')
    for i, (z, wd, hh, ln) in enumerate(((.285, .285, .175, .150), (.130, .345, .215, .150), (-.035, .365, .230, .150), (-.200, .335, .210, .150), (-.350, .265, .170, .150))):
        def f(p, z=z, wd=wd, hh=hh, ln=ln, i=i):
            u = (p[:, 2] - z) / ln                                      # +1 front edge (slips under the plate before it), -1 back edge
            grow = 1.045 - .075 * u + .02 * u * u
            x, y = p[:, 0] / (wd * grow), (p[:, 1] - .335) / (hh * grow)
            side = np.clip(np.abs(x), 0, 1.2)
            r = np.sqrt(x * x + y * y + 1e-6)
            sweep = .055 * side ** 2                                       # the corners of a plate point backwards
            edge = (fbm(np.stack([p[:, 0] * 16, p[:, 1] * 9, np.full(len(p), i * 3.1)], 1), 3, 120 + i) - .5) * .045
            d = np.abs(r - 1) * min(wd, hh) - .013 - .006 * smoothstep(.3, -1, u)
            back = -(p[:, 2] + sweep - z) - ln * .80 - edge
            return smax(smax(smax(d, back, .010), (p[:, 2] - z) - ln * .95, .01), -(y + .10 + edge * 1.5) * hh, .010)
        S.any(f, (-.48, .24, z - .30), (.48, .66, z + .20), k=.006, sides=False)
        for s in (-1, 1):                                                  # a blunt thorn on every plate, worn on one side
            S.cone((s * wd * .55, .335 + hh * .86, z - .05), (s * wd * .66, .335 + hh * (1.05 if (i + s) % 3 else .96), z - .125), .030, .010, k=.028, sides=False)
        S.cone((0, .335 + hh * .98, z + .03), (0, .335 + hh * 1.13, z - .115), .034, .014, k=.035, sides=False)
    # head: a wide shield, brows over four small eyes
    S.use('shell').on('head')
    S.ball((0, .352, .500), (.215, .066, .155), k=.02, sides=False)
    S.cone((0, .372, .55), (0, .345, .675), .070, .035, k=.05, sides=False, flat=((0, 1, 0), .6))
    S.path([(.050, .392, .640), (.105, .412, .600), (.165, .398, .530), (.215, .365, .440)], .020, .016, k=.016, n=6)
    S.cone((.19, .355, .45), (.265, .345, .345), .035, .012, k=.03)
    S.use('eye').ball((.088, .392, .632), .0215, k=.003).ball((.152, .384, .572), .0155, k=.003)
    S.use('flesh').cone((0, .310, .46), (0, .305, .62), .115, .080, k=.03, sides=False, flat=((0, 1, 0), .36))
    S.use('claw').cone((.045, .305, .655), (.050, .262, .690), .012, .004, k=.006).cone((.095, .305, .625), (.105, .265, .655), .011, .004, k=.006)
    S.use('flesh').on('jaw')
    S.cone((0, .272, .47), (0, .262, .60), .100, .066, k=.02, sides=False, flat=((0, 1, 0), .30))
    S.use('claw')
    S.path([(.115, .280, .555), (.178, .272, .660), (.158, .262, .775), (.080, .255, .850), (.022, .252, .868)], .034, .007, k=.014, n=9)
    S.cone((.150, .264, .76), (.095, .262, .775), .012, .003, k=.008).cone((.172, .270, .69), (.112, .266, .715), .013, .003, k=.008)
    # tail: three rings and a fork
    S.use('shell')
    S.cone((0, .345, -.44), (0, .330, -.62), .090, .072, k=.03, bones='tail1', sides=False, flat=((0, 1, 0), .75))
    S.cone((0, .345, -.60), (0, .318, -.78), .082, .050, k=.012, bones='tail1', sides=False, flat=((0, 1, 0), .75))
    S.cone((0, .328, -.76), (0, .300, -.95), .060, .034, k=.012, bones='tail2', sides=False, flat=((0, 1, 0), .8))
    S.use('claw').path([(.012, .300, -.93), (.040, .315, -1.06), (.088, .375, -1.19)], .024, .006, 'tail2', k=.012, n=5)
    # legs
    for i, z in enumerate((.3, 0, -.3)):
        hip, knee, foot = V(.22, .34, z), V(.5, .56, z * 1.35), V(.64, 0, z * 1.6)
        S.use('leg').on(f'a{i}')
        S.cone(hip - V(.04, .02, 0), lerp(hip, knee, .30), .056, .044, k=.02)
        S.cone(lerp(hip, knee, .26), lerp(hip, knee, .94), .036, .050, k=.012)
        S.cone(lerp(hip, knee, .82) + V(0, .02, 0), knee + V(.035, .075, 0), .034, .008, k=.02)
        S.on(f'b{i}')
        a = lerp(knee, foot, .34)
        S.cone(knee, a, .036, .043, k=.010).cone(a, lerp(knee, foot, .60), .030, .027, k=.008)
        S.use('claw').cone(lerp(knee, foot, .56), lerp(knee, foot, .84), .027, .017, k=.010).cone(lerp(knee, foot, .84), foot + V(.012, 0, 0), .017, .005, k=.004)
        S.use('leg').cone(lerp(knee, foot, .30) + V(.03, 0, 0), lerp(knee, foot, .24) + V(.095, .015, 0), .014, .003, k=.012)

    def relief(p, n, T, names):
        t = np.array(names, object)[T]
        q = p * [1, 1, 1.0]
        grow = ridge(fbm(q * [22, 10, 60], 3, 61))                          # rings of growth across the plates
        pit = smoothstep(.55, .8, fbm(p * 55, 2, 62))
        h = np.where(t == 'shell', -.007 * grow ** 2 - .005 * pit + .012 * (fbm(p * 13, 2, 63) - .5), .004 * (fbm(p * 60, 2, 64) - .5))
        up = smoothstep(.45, .85, n[:, 1]) * (t == 'shell') * smoothstep(.45, .62, fbm(p * 8, 2, 65)) * (p[:, 2] < .42)
        return h + up * (.010 + .010 * fbm(p * 60, 2, 66))
    box = (V(-.82, -.02, -1.26), V(.82, .74, .92))
    if CLAY:
        v = lambda a, d, y, f, h=0, z=0: ((math.sin(math.radians(a)) * d, y + h, z + math.cos(math.radians(a)) * d), (0, y, z), f)
        clay(S, box, .0075, OUT.replace('.glb', ''), [v(35, 4, .3, 26, 1.1), v(90, 4, .32, 26, .4), v(10, 2.2, .32, 24, .35, .4), v(150, 4, .3, 26, 1.6)], relief, (760, 520))
        return sheet([OUT.replace('.glb', f'-{i}.png') for i in range(4)], OUT.replace('.glb', '-clay.jpg'), 2)

    def paint(P):
        t = P.tag
        c, h, r = P.stuff('mossy_rock', .55)
        k = P.noise(24, 3, 71)
        horn = lerp(C(.060, .050, .030), C(.215, .180, .105), (k * .7 + .3 * h)[:, None]) * (.7 + .6 * luminance(c) / .22).clip(.5, 1.5)[:, None]
        band = ridge(fbm(P.p * [22, 10, 60], 3, 61))
        horn = horn * (1.12 - .55 * band ** 2)[:, None]
        base = (horn, .0012 * h - .0015 * band, .34 + .25 * k)
        fl = lerp(C(.050, .045, .028), C(.150, .125, .075), P.noise(60, 2, 72)[:, None])
        leg = lerp(C(.040, .034, .022), C(.150, .115, .062), smoothstep(.1, .5, P.p[:, 1])[:, None]) * (.7 + .6 * P.noise(90, 2, 73))[:, None]
        cl = lerp(C(.030, .024, .018), C(.24, .19, .12), smoothstep(.35, .8, P.noise(18, 2, 74))[:, None])
        col = mixed(base, ((fl, .001 * P.noise(120, 2, 75), np.full(len(k), .30)), t('flesh')), ((leg, .0008 * k, np.full(len(k), .34)), t('leg')), ((cl, .0003 * k, np.full(len(k), .26)), t('claw')))
        sh = t('shell') * (P.p[:, 2] < .44)
        col = mixed(col, (lichen(P), lichen_mask(P, .42) * sh), (moss(P, .4), moss_mask(P, sh, .60)), (mud(P, (.050, .037, .024)), np.clip(smoothstep(.30, .02, P.p[:, 1] + (P.noise(12, 2, 76) - .5) * .25) + smoothstep(.60, .74, P.noise(6, 3, 77)) * .8 * (1 - t('eye')), 0, 1) * (1 - t('eye'))))
        e = t('eye')
        c, h, r = col
        return lerp(c, C(.34, .42, .16), e[:, None]), h * (1 - e), lerp(r, .08, e) - .06, C(.34, .52, .16) * (e ** 2)[:, None]

    g, cards = R_(7), Cards(rig, 5)
    spots = [(x, .62, z) for x, z in zip(g.uniform(-.30, .30, 16), g.uniform(-.42, .30, 16))]
    ps, ns = on_surface(S, spots)
    for i, (p, n) in enumerate(zip(ps, ns)):                               # weed that was left lying on it when it came up, hanging from the edges
        o = V(np.sign(p[0]) * (.5 + abs(p[0]) * 3), .0, g.uniform(-.8, .2))
        cards.add(p - n * .008, o + V(0, -.35, 0), g.uniform(.16, .30), g.uniform(.10, .17), (0, 0, 2, 0)[i % 4], 'body', n, 3, bow=.05, sag=.55)
    for s in (1, -1):
        for z in (.18, .02, -.14, -.30):
            cards.add((s * .355 * (1 - abs(z) * .5), .36, z), (s * .2, -1, -.1), g.uniform(.14, .24), g.uniform(.12, .20), (0, 2)[int(g.random() > .6)], 'body', (s, .2, 0), 2)
    dens = lambda p: 1 + .5 * (p[:, 2] > .42) - .25 * (p[:, 1] < .26)
    prot = lambda v: .4 * (v[:, 2] > .46) + .3 * (np.abs(v[:, 0]) > .40)
    finish(S, OUT, box, (.0082, .0042), 5300, relief, paint, [cards.part()], moss_mats((512, 512)), size=1536, density=dens, protect=prot, rounds=3, soft=.006, ao_dist=.18, extras={'mire': 1}, debug=OUT.replace('.glb', ''))


# ---- Die Moormutter ----------------------------------------------------------------------------------------------------------
def moormutter():
    """The old heart of the fen: a stooped old woman grown out of drowned oak. Roots for a gown, ribs of root around a small light, hair of moss."""
    rig = Bones('moormutter', skip=r'^(lanternPivot|w_|cape|lich|mbeard)')
    S = Sculpt(rig)
    S.warp = lambda p: (np.stack([fbm(p * 2.2 + i * 9.1, 2, 90 + i) for i in range(3)], 1) - .5) * .12
    S.apart(.045)
    g = R_(11)
    tr = spine_of(rig, .14)

    def gown(v):
        """The gown hangs from the hips; its hem goes with the feet, half of it with each."""
        low, x = smoothstep(1.25, .25, v[:, 1]), smoothstep(-.34, .34, v[:, 0])
        return {'hips': 1 - low, 'shinL': low * x, 'shinR': low * (1 - x)}
    # core of the trunk: a bent back, a hollow breast
    S.use('oak').on(tr)
    S.cone((0, 1.42, -.03), (0, 1.86, -.05), .21, .155, k=.06, sides=False, flat=((0, 0, 1), .84))
    S.cone((0, 1.84, -.07), (0, 2.34, -.14), .130, .115, k=.06, sides=False)
    S.cone((0, 2.32, -.15), (0, 2.86, -.12), .125, .150, k=.06, sides=False, flat=((0, 0, 1), .8))
    S.bundle((0, 1.40, -.03), (0, 2.02, -.07), .20, .135, 11, .22, .040, k=.028, seed=3, sides=False, squash=(1, .8), n=5)
    S.path([(0, 1.70, -.18), (.01, 2.05, -.235), (0, 2.40, -.285), (-.01, 2.70, -.27), (0, 2.93, -.17)], .040, .050, k=.030, sides=False, knots=.25, seed=5, n=14)
    # ribs of root, open in front
    S.use('root')
    for i, y in enumerate((2.70, 2.60, 2.50, 2.395, 2.29, 2.185)):
        w, dp = (.240, .262, .268, .255, .225, .185)[i], (.150, .185, .200, .190, .160, .120)[i]
        for s in (1, -1):
            j = g.uniform(-.018, .018, 5)
            end = .30 if (i + (s > 0)) % 4 == 1 else .055                       # some are broken off
            S.path([(s * .03, y + .10, -.22), (s * w * .72, y + .085 + j[0], -.19), (s * w, y + .02 + j[1], -.02), (s * w * .80, y - .055 + j[2], dp * .75), (s * lerp(w * .8, end * 1.0, .75), y - .085 + j[3], dp)],
                   .031, .017, 'chest' if y > 2.42 else tr, k=.014, sides=False, knots=.18, seed=20 + i * 2 + (s > 0), wob=.004, n=11)
    S.path([(.01, 2.74, .165), (-.015, 2.56, .205), (.012, 2.38, .20), (-.02, 2.20, .145)], .030, .014, 'chest', k=.018, sides=False, knots=.2, seed=36, wob=.006, n=9)
    S.path([(-.16, 2.70, .10), (-.05, 2.52, .15), (.09, 2.34, .14), (.14, 2.12, .08)], .016, .010, 'chest', k=.010, sides=False, knots=.2, seed=37, wob=.008, n=9)
    # the light in her breast
    S.use('heart').on('chest')
    S.ball((.0, 2.46, .035), (.078, .095, .072), k=.0, sides=False)
    # shoulders, neck
    S.use('oak').on('chest')
    S.path([(0, 2.90, -.15), (.15, 2.93, -.10), (.29, 2.865, -.05), (.41, 2.80, -.02)], .100, .070, k=.06, n=8)
    S.path([(0, 3.02, -.08), (.12, 2.97, -.07), (.27, 2.90, -.03), (.39, 2.82, .01)], .055, .040, k=.05, n=8, wob=.006, seed=6)
    S.path([(.025, 2.71, .165), (.13, 2.78, .13), (.26, 2.83, .07), (.38, 2.81, .02)], .024, .026, k=.03, n=8, wob=.008, knots=.2, seed=7)
    S.path([(.05, 2.62, -.22), (.20, 2.70, -.20), (.36, 2.76, -.08)], .050, .045, k=.05, n=6, wob=.006, seed=8)
    S.on('upperArm').ball((.435, 2.800, -.01), (.088, .115, .092), k=.07)
    S.on('neck')
    S.cone((0, 2.80, -.13), (0, 3.08, -.01), .088, .070, k=.04, sides=False)
    S.path([(.10, 2.84, .03), (.055, 2.98, .05), (.05, 3.10, .02)], .022, .018, k=.02, n=5)
    # head: an old face in black oak
    S.use('face').on('head')
    S.ball((0, 3.265, -.010), (.128, .150, .150), k=.03, sides=False)
    S.ball((0, 3.150, .055), (.092, .130, .105), k=.05, sides=False)
    S.cone((0, 3.075, .108), (0, 3.045, .128), .036, .026, k=.045, sides=False)                          # chin
    S.cone((.050, 3.190, .118), (.098, 3.215, .050), .026, .022, k=.030)                                   # cheek bone
    S.path([(.012, 3.268, .150), (.052, 3.288, .143), (.098, 3.262, .092)], .021, .017, k=.018, n=6)       # brow, sorrowful: high inside
    S.path([(0, 3.262, .146), (-.004, 3.205, .176), (0, 3.166, .190)], .016, .020, k=.018, sides=False, n=5)
    S.ball((.014, 3.160, .172), (.013, .011, .015), k=.012)
    S.cone((.0, 3.112, .150), (.030, 3.106, .138), .014, .009, k=.012).cone((.0, 3.086, .146), (.026, 3.084, .134), .013, .009, k=.012)
    S.path([(.030, 3.168, .152), (.054, 3.120, .128), (.050, 3.070, .108)], .008, .007, k=.012, n=5)       # folds
    S.path([(.062, 3.200, .120), (.080, 3.140, .080), (.070, 3.080, .060)], .010, .008, k=.016, n=5)
    S.use('in')
    S.ball((.047, 3.232, .156), (.034, .024, .044), k=.012, sub=True, rot=(0, 0, -12))
    S.ball((.066, 3.140, .120), (.026, .050, .024), k=.030, sub=True)
    S.cone((-.032, 3.097, .165), (.032, 3.097, .165), .0065, .0065, k=.006, sub=True, sides=False)
    S.use('eye').ball((.046, 3.231, .124), .021, k=.002)
    S.use('face').path([(.020, 3.238, .143), (.047, 3.247, .148), (.076, 3.232, .124)], .0110, .0100, k=.010, n=7)     # heavy lids
    # crown: roots that turn up into twigs
    S.use('root')
    for i in range(11):
        a = math.pi * (.0 + i / 10) + g.uniform(-.1, .1)
        c, s_ = math.cos(a), -math.sin(a)
        b = V(c * .125, 3.325 + .02 * abs(s_), -.01 + s_ * .115)
        l = g.uniform(.20, .42) * (.75 + .5 * abs(s_))
        S.path([b - V(c, 0, s_) * .02, b + V(c * .07, .06, s_ * .08), b + V(c * (.10 + l * .25), l * .65, s_ * (.10 + l * .2)), b + V(c * (.12 + l * .5) + g.uniform(-.04, .04), l, s_ * (.12 + l * .35))], .024, .006, k=.018, sides=False, knots=.15, wob=.006, seed=60 + i, n=8)
    # three long twigs from her back, each with a seed of light
    for i, x in enumerate((-.215, 0, .215)):
        P_ = [rig.P[f'lure{i}_{k}'] for k in (1, 2, 3)]
        nm = [f'lure{i}_{k}' for k in (1, 2, 3)]
        S.path([V(x * .5, 2.76, -.24), P_[0] + V(0, .02, 0), lerp(P_[0], P_[1], .5) + V(0, 0, -.05), P_[1]], .046, .028, [nm[0]] * 4, k=.024, sides=False, knots=.15, wob=.008, seed=80 + i, n=8)
        S.path([P_[1], lerp(P_[1], P_[2], .5) + V(0, .08, 0), P_[2]], .028, .017, [nm[1]] * 3, k=.012, sides=False, knots=.15, wob=.006, seed=84 + i, n=6)
        d = V(0, -.36, .55)
        S.path([P_[2], P_[2] + d * .45 + V(0, .06, 0), P_[2] + d * .9 + V(0, .0, 0)], .017, .007, [nm[2]] * 3, k=.008, sides=False, seed=88 + i, n=6)
        S.use('seed').ball(P_[2] + d * .92 + V(0, -.055, 0), (.034, .052, .034), bones=nm[2], k=.006, sides=False)
        S.use('root')
        S.path([lerp(P_[0], P_[1], .6), lerp(P_[0], P_[1], .8) + V(x * .6 + .06, .10, -.10), lerp(P_[0], P_[1], .9) + V(x + .10, .28, -.16)], .016, .005, nm[0], k=.012, sides=False, wob=.006, seed=92 + i, n=6)
    # arms: long and thin, fingers like roots that look for water
    S.cone((.435, 2.82, 0), (.43, 2.02, .0), .062, .050, k=.02, bones='upperArm')
    S.bundle((.435, 2.84, 0), (.43, 1.98, .0), .068, .052, 5, .55, .028, 'upperArm', k=.012, seed=41, n=8)
    S.ball((.43, 1.985, -.012), (.064, .070, .068), k=.03, bones='foreArm')
    S.cone((.43, 2.0, 0), (.43, 1.24, .0), .052, .050, k=.02, bones='foreArm')
    S.bundle((.43, 2.02, 0), (.43, 1.20, .0), .055, .058, 6, -.50, .027, 'foreArm', k=.011, seed=42, n=8, belly=.18, taper=.9)
    S.on('hand')
    S.ball((.425, 1.12, .010), (.045, .110, .085), k=.03)
    for i, (z, l) in enumerate(((.075, .47), (.028, .54), (-.022, .52), (-.070, .43))):
        S.path([(.430, 1.20, z * .6), (.440, 1.06, z), (.462, 1.05 - l * .42, z * 1.55), (.440, 1.05 - l * .78, z * 1.8 + .008), (.395, 1.05 - l, z * 1.85 + .02)], .033, .0125, k=.016, knots=.24, wob=.004, seed=45 + i, n=11)
    S.path([(.420, 1.18, .055), (.392, 1.06, .125), (.372, .94, .165), (.385, .84, .170)], .033, .013, k=.016, knots=.2, seed=50, n=8)
    # gown of roots
    S.use('oak').on(gown)
    S.cone((0, 1.50, -.03), (0, .92, -.02), .215, .285, k=.06, sides=False)
    S.cone((0, .95, -.02), (0, .02, -.02), .285, .430, k=.06, sides=False)
    S.use('root')
    n = 27
    for i in range(n):
        a = 2 * math.pi * (i + g.uniform(-.3, .3)) / n
        c, s_ = math.cos(a), math.sin(a)
        R, r0 = g.uniform(.58, .86), g.uniform(.040, .064)
        tw = g.uniform(-.35, .35)
        at = lambda R_2, da: V(math.cos(a + tw * da) * R_2, 0, math.sin(a + tw * da) * R_2 - .02)
        y0 = g.uniform(1.58, 1.98)
        S.path([V(c * .150, y0, s_ * .125 - .05), V(c * .205, y0 * .55 + .62, s_ * .180 - .04), at(.250, .15) + V(0, 1.22, 0), at(.330, .45) + V(0, .72, 0), at(.430, .75) + V(0, .28, 0), at(R * .82, .95) + V(0, .065, 0), at(R, 1.05) + V(0, .018, 0)],
               r0 * .75, r0 * .42, k=.028, sides=False, knots=.2, wob=.008, seed=120 + i, n=13)
        if i % 2:                                                          # threads that let go of the bundle
            S.path([at(.300, .3) + V(0, 1.05, 0), at(.40, .1) + V(0, .82, 0), at(.44, -.2) + V(0, .52, 0), at(.47, -.3) + V(0, .30, 0)], .016, .006, k=.010, sides=False, wob=.010, seed=160 + i, n=7)
    S.use('shelf')
    for c, r in (((.27, 1.12, .17), .075), ((.33, .96, .14), .062), ((-.28, .84, .24), .070), ((-.36, .66, .20), .08)):
        S.ball(c, (r, r * .36, r), k=.006, bones='hips', sides=False)

    def relief(p, n, T, names):
        t = np.array(names, object)[T]
        h = wood_relief(p, .011)
        h = np.where(t == 'face', wood_relief(p * 1.7, .0045), h)
        h = np.where(np.isin(t, ['eye', 'seed', 'heart']), (fbm(p * 40, 2, 72) - .5) * .006, h)
        up = smoothstep(.35, .8, n[:, 1]) * np.isin(t, ['oak', 'root']) * (p[:, 1] < 2.95)
        return h + up * .012 * fbm(p * 24, 2, 71)
    box = (V(-1.0, -.03, -1.0), V(1.0, 4.12, 1.18))
    if CLAY:
        v = lambda a, d, y, f, h=0: ((math.sin(math.radians(a)) * d, y + h, math.cos(math.radians(a)) * d), (0, y, 0), f)
        clay(S, box, .0125, OUT.replace('.glb', ''), [v(0, 10, 2.0, 25), v(40, 10, 2.0, 25, .6), v(180, 10, 2.0, 25, .4), v(15, 3, 3.18, 16, .05), v(20, 3.4, 2.5, 24, .1), v(60, 4, 1.0, 28, .5)], relief)
        return sheet([OUT.replace('.glb', f'-{i}.png') for i in range(6)], OUT.replace('.glb', '-clay.jpg'))

    def paint(P):
        t = P.tag
        y = P.p[:, 1]
        base = wood(P, C(.33, .265, .19), .62)                                                     # drowned oak: nearly black, brown where it was rubbed
        col = mixed(base, (wood(P, C(.66, .56, .42), .5, .1), t('root') * .8), (wood(P, C(.20, .15, .10), .5), t('in')))
        f = wood(P, C(.92, .82, .66), .30, .55)
        fc = lerp(f[0], np.repeat(luminance(f[0])[:, None], 3, 1) * C(1.05, .98, .84), .5)
        col = mixed(col, ((fc * lerp(.45, 1.15, smoothstep(.35, .9, P.ao))[:, None], f[1] * .6, np.full(len(y), .52)), t('face')))
        fu = P.noise(40, 2, 91)
        col = mixed(col, ((lerp(C(.26, .17, .09), C(.46, .38, .26), fu[:, None]), .001 * fu, np.full(len(fu), .8)), t('shelf')))
        bright = np.clip(t('eye', 'seed', 'heart'), 0, 1)
        solid = 1 - np.clip(bright * 1.5 + t('in', 'shelf'), 0, 1)
        col = mixed(col, (lichen(P), lichen_mask(P, .45) * solid * (1 - .75 * t('face'))), (moss(P, .3), moss_mask(P, solid * (1 - .85 * t('face')) * smoothstep(3.6, 3.2, y), .57)))
        low = smoothstep(.75, .05, y + (P.noise(5, 3, 95) - .5) * .6)
        col = mixed(col, (mud(P), low * .85 * solid))
        c, h, r = col
        run = smoothstep(.52, .70, fbm(P.p * [16, 1.6, 16], 3, 98))                                  # water runs down her everywhere
        wet = np.clip(run * .8 + low * .5, 0, 1) * (1 - bright)
        r = np.clip(r - .42 * wet, .14, 1)
        c = c * (1 - .42 * wet)[:, None]
        k = P.noise(34, 2, 99)
        inner = t('in', 'root', 'oak') * smoothstep(.30, .05, np.linalg.norm((P.p - [0, 2.46, .03]) * [1, .8, 1], axis=1))              # her ribs are lit from within
        glow = C(.78, .92, .38) * (t('eye') * .9 + t('seed') * (.55 + .45 * k) + t('heart') * (.35 + .65 * smoothstep(.35, .7, k)))[:, None] + C(.24, .26, .08) * (inner ** 1.5 * .9)[:, None]
        return lerp(c, C(.42, .46, .22), bright[:, None]), h * (1 - bright), r, glow

    cards = Cards(rig, 8)
    # hair of moss down to the hips, thin over the face
    for i in range(34):
        a = math.pi * (-.12 + 1.24 * (i % 17) / 16) + g.uniform(-.08, .08)
        c, s_ = math.cos(a), -math.sin(a)
        l = g.uniform(.62, 1.15) * (.60 + .55 * abs(s_)) * (1 if i < 17 else .75)
        o = V(c * (.118 if i < 17 else .10), 3.30 if i < 17 else 3.345, s_ * .135 - .015)
        back = max(0, s_)
        cards.add(o, (c * .34, -1, s_ * .55), l, g.uniform(.13, .20), (0, 0, 1)[i % 3], ['head', 'head', 'chest'] if l > .7 else ['head', 'head'], (c, .25, s_), 5, bow=.10, sag=-.05)
    # mantle over the shoulders, hanging from the arms
    pts, bn = [], []
    for s in (1, -1):
        for x, z in ((.16, -.24), (.28, -.18), (.40, -.12), (.52, -.05), (.54, .06), (.42, .12), (.28, .13)):
            pts.append((s * x, 2.92, z)); bn.append('chest' if x < .38 else 'upperArm' + ('L' if s > 0 else 'R'))
        for y in (2.62, 2.42, 2.22, 1.86, 1.68, 1.50, 1.34):
            pts.append((s * (.43 + g.uniform(-.03, .06)), y, g.uniform(-.09, -.03))); bn.append(('upperArm' if y > 2.0 else 'foreArm') + ('L' if s > 0 else 'R'))
    ps, ns = on_surface(S, pts)
    for i, (p, n_, b) in enumerate(zip(ps, ns, bn)):
        sh = p[1] > 2.7
        for k in range(2):
            cards.add(p + g.normal(size=3) * .02 - n_ * .01, (n_[0] * .18, -1, n_[2] * .25), g.uniform(.45, .85) if sh else g.uniform(.28, .50), g.uniform(.17, .26) if sh else g.uniform(.12, .20), (0, 1, 0, 2)[(i + k) % 4], b, V(*n_) * [1, .3, 1] + V(0, .2, .05), 4 if sh else 3, bow=.05)
    for i in range(18):                                                    # tatters on the gown
        a = g.uniform(0, 6.28)
        c, s_ = math.cos(a), math.sin(a)
        y = g.uniform(.75, 1.45)
        R = float(np.interp(y, [.3, .72, 1.22, 1.5], [.45, .36, .28, .21]))
        cards.add((c * R, y, s_ * R - .02), (c * .28, -1, s_ * .28), g.uniform(.35, .62), g.uniform(.17, .28), (0, 2, 0, 1)[i % 4], 'hips', (c, .2, s_), 3, bow=.05)
    for i in range(13):                                                    # sedge on her bent back
        a = g.uniform(0, 6.28)
        cards.add((g.uniform(-.26, .26), 2.90, -.20 + g.uniform(-.07, .05)), (math.cos(a) * .4, 1, math.sin(a) * .3 - .25), g.uniform(.34, .62), g.uniform(.14, .22), 3, 'chest', (math.sin(a), .2, math.cos(a)), 3, bow=.12)
    dens = lambda p: 1 + 1.6 * ((p[:, 1] > 3.0) & (p[:, 1] < 3.36) & (p[:, 2] > .02) & (np.abs(p[:, 0]) < .13)) + .15 * (p[:, 1] > 2.0) - .15 * (p[:, 1] < .5)
    prot = lambda v: .75 * ((v[:, 1] > 3.02) & (v[:, 1] < 3.34) & (v[:, 2] > .05) & (np.abs(v[:, 0]) < .13)) + .30 * ((v[:, 1] < 1.2) & (np.abs(v[:, 0]) > .33) & (v[:, 1] > .45))
    rig.socket('lure', 'lure1_3', rig.P['lure1_3'] + V(0, -.36, .51))
    rig.socket('heart', 'chest', (0, 2.46, .04))
    finish(S, OUT, box, (.0140, .0070), 17600, relief, paint, [cards.part()], moss_mats(), density=dens, protect=prot, rounds=8, soft=.012, count=150, extras={'mire': 1}, debug=OUT.replace('.glb', ''),
           lod=dict(tris=27000, out=OUT.replace('.glb', '-ultra.glb'), path='pilot/assets/ultra/moormutter.glb'))


if __name__ == '__main__':
    {'schrat': schrat, 'moorkriecher': moorkriecher, 'moormutter': moormutter}[WHO]()
