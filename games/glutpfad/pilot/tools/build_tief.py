#!/usr/bin/env python3
"""build_tief - creatures of chapter 5 (Tiefenhall): russling, steinling, schlackenwaechter, aschenschuetze. Own sculptures, workshop in creature.py.

  . env.sh;  $PY pilot/tools/build_tief.py russling|steinling|schlackenwaechter|aschenschuetze [--clay] [--out file.glb]
The emissive picture holds heat only (grey 0..1); creatureLooks.js (slag) colours it, lets it breathe and go out.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature import *
from build_moor import C, ridge, wood_relief, on_surface, CLAY, OUT, WHO


def veins(p, f, wide=.035, seed=0, o=3):
    """Fine lines that run through the body, 0..1."""
    q = p + (fbm(p * f * 1.7, 2, 200 + seed)[:, None] - .5) * .30 / f
    return 1 - smoothstep(0, wide, np.abs(fbm(q * f, o, 210 + seed) - .5))


def rock(S, c, r, seed=0, bones=None, k=.02, faces=13, sides=True, round_=.030, deep=.70):
    """Boulder: a ball cut flat by planes, edges worn."""
    g = R_(seed + 900)
    c, r = V(*c), V(*r) if np.ndim(r) else V(r, r, r)
    n = norm(g.normal(size=(faces, 3)))
    d = g.uniform(deep, .97, faces)
    m = float(min(r))

    def f(p):
        q = (p - c) / r
        l = np.linalg.norm(q, axis=1)
        out = (l - 1.05) * m
        i = np.nonzero(l < 1.35)[0]
        x = q[i] @ n.T - d
        soft = np.log(np.exp(np.clip(x / round_, -40, 40)).sum(1)) * round_
        out[i] = np.maximum(soft, l[i] - 1.0) * m * .9
        return out
    return S.any(f, c - r * 1.08 - k, c + r * 1.08 + k, k=k, bones=bones, sides=sides)


def stone(P, name='rock_07', tile=.8, tone=C(1, 1, 1), grey=.5):
    c, h, r = P.stuff(name, tile)
    l = luminance(c)
    c = lerp(c, np.repeat(l[:, None], 3, 1), grey) * tone
    return c * (.65 + .6 * h)[:, None], .0045 * h, np.clip(r, .5, 1)


def iron(P, f=26, seed=0):
    """Old plate: scale, rust in the seams, bare where things rub. -> colour, height, roughness; metal goes to P.metal"""
    a, b, c = P.noise(f, 3, 300 + seed), P.noise(f * .22, 3, 310 + seed), P.noise(150, 2, 320 + seed)
    rust = smoothstep(.46, .64, a * .5 + b * .5 + (.72 - P.ao) * .5)
    bare = smoothstep(.55, .72, b * .6 + c * .4) * (1 - rust)
    col = lerp(C(.045, .042, .042), C(.16, .155, .15), bare[:, None])
    col = lerp(col, lerp(C(.080, .030, .012), C(.23, .095, .035), c[:, None]), rust[:, None])
    return col, .0006 * a + .0009 * rust * c, lerp(lerp(.62, .40, bare), .92, rust), (1 - rust) * .85


def soot(P):
    k, g = P.noise(70, 3, 330), P.noise(9, 3, 331)
    return lerp(C(.010, .009, .0085), C(.050, .045, .042), (k * .7 + g * .3)[:, None]), .0035 * k, .86 + .12 * k


def pipe(line, r, n):
    """Tube along a line of points -> points, quads, uv."""
    line = np.asarray(line, float)
    v, uv, f = [], [], []
    for i, c in enumerate(line):
        t = i / (len(line) - 1)
        d = norm(line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)])
        fr = frame(d, (1, 0, 0) if abs(d[0]) < .8 else (0, 1, 0))
        for j in range(n):
            a = 2 * math.pi * j / n
            v.append(c + (fr[:, 1] * math.cos(a) + fr[:, 2] * math.sin(a)) * r(t))
            uv.append((j / n, t))
            if i:
                k = (j + 1) % n
                f.append([(i - 1) * n + j, (i - 1) * n + k, i * n + k, i * n + j])
    return np.array(v), np.array(f), np.array(uv)


def view(a, d, y, f, h=0, z=0):
    a = math.radians(a)
    return ((math.sin(a) * d, y + h, z + math.cos(a) * d), (0, y, z), f)


def look(S, box, h, views, relief, size=(560, 620), cols=3, extra=()):
    clay(S, box, h, OUT.replace('.glb', ''), views, relief, size, extra)
    return sheet([OUT.replace('.glb', f'-{i}.png') for i in range(len(views))], OUT.replace('.glb', '-clay.jpg'), cols)


SKIP = r'^(lanternPivot|w_|cape)'


# ---- Russling ---------------------------------------------------------------------------------------------------------------
def russling():
    """A cinder that got up: a lump of clinker with a fire inside, holes for eyes, a split for a mouth, arms like burnt twigs."""
    rig = Bones('russling', skip=SKIP)
    S = Sculpt(rig)
    S.warp = lambda p: (np.stack([fbm(p * 9 + i * 9.1, 2, 70 + i) for i in range(3)], 1) - .5) * .05
    S.apart(0.017)
    S.use('clinker').on('head')
    rock(S, (.005, .575, .01), (.205, .195, .180), 3, k=.03, faces=15, sides=False)
    rock(S, (-.10, .690, -.03), (.100, .090, .095), 5, k=.02, sides=False)
    rock(S, (.095, .705, .01), (.075, .110, .070), 6, k=.018, sides=False)
    rock(S, (.02, .755, -.06), (.060, .085, .055), 8, k=.015, sides=False)
    rock(S, (.145, .555, .06), (.075, .080, .080), 9, k=.02, sides=False)
    rock(S, (-.150, .520, .05), (.070, .085, .080), 10, k=.02, sides=False)
    S.path([(-.150, .640, .125), (-.055, .618, .182), (.02, .605, .190), (.075, .630, .175), (.145, .655, .110)], .026, .024, k=.02, sides=False, seed=2, wob=.004)
    S.use('in')
    S.ball((.078, .585, .175), (.036, .028, .060), k=.008, sub=True, sides=1, rot=(0, 0, 14))
    S.ball((.072, .580, .178), (.030, .034, .060), k=.008, sub=True, sides=-1, rot=(0, 0, 4))
    for x, y, z, r in ((-.02, .74, .07, .018), (.135, .72, .06, .014), (-.165, .60, .10, .016), (.04, .52, -.165, .022), (-.09, .62, -.15, .02), (.17, .60, -.03, .016)):
        S.ball((x, y, z), r, k=.006, sub=True, sides=False)

    def grin(p):
        x = p[:, 0]
        m = .497 + 1.7 * x * x + .010 * np.sin(x * 60)
        return np.maximum(np.maximum(np.abs(p[:, 1] - m) - .020 * np.sqrt(np.clip(1 - (x / .125) ** 2, 0, 1)) * (1 + .4 * np.sin(x * 97)), np.abs(x) - .125), .075 - p[:, 2]) * .8
    S.any(grin, (-.13, .46, .07), (.13, .55, .24), k=.006, sub=True, sides=False)
    S.use('clinker')
    for i, x in enumerate((-.080, -.030, .022, .070)):
        S.cone((x, .520 + 1.7 * x * x, .155 - x * x * 3), (x + .004, .492 + 1.7 * x * x, .160 - x * x * 3), .010, .004, k=.005, sides=False)
    S.use('core').on('chest')
    S.ball((0, .345, 0), (.105, .095, .090), k=.02, sides=False)
    S.use('clinker')
    rock(S, (0, .375, -.02), (.135, .080, .115), 12, 'chest', k=.02, sides=False)
    rock(S, (.055, .300, .055), (.075, .070, .062), 13, 'spine', k=.010, sides=False)
    rock(S, (-.060, .285, .045), (.070, .072, .066), 14, 'spine', k=.010, sides=False)
    rock(S, (0, .235, -.02), (.115, .060, .090), 15, 'hips', k=.014, sides=False)
    # arms: twigs of coke, hands like rakes
    S.use('coke')
    S.path([(.115, .335, -.01), (.165, .325, -.01), (.190, .250, -.02), (.172, .172, -.005)], .034, .024, ['chest', 'upperArm', 'upperArm', 'upperArm'], k=.012, n=7, knots=.25, seed=20, wob=.003)
    S.path([(.172, .176, -.005), (.182, .110, .012), (.172, .050, .008)], .030, .028, 'foreArm', k=.010, n=6, knots=.25, seed=21, wob=.003)
    rock(S, (.172, .040, .010), (.036, .038, .042), 22, 'hand', k=.012)
    for i, (z, l) in enumerate(((.040, .085), (.010, .100), (-.022, .085))):
        S.path([(.176, .035, z * .8), (.200, -.005, z * 1.3 + .008), (.176, .035 - l, z * 1.5 + .022)], .015, .004, 'hand', k=.008, n=5, seed=23 + i, knots=.15)
    S.path([(.160, .040, .040), (.140, .005, .066), (.142, -.030, .070)], .014, .004, 'hand', k=.008, n=4, seed=27)
    # legs
    S.path([(.072, .235, -.005), (.092, .185, .012), (.080, .135, .012)], .044, .034, 'thigh', k=.014, n=5, knots=.2, seed=30)
    S.path([(.080, .140, .012), (.086, .090, .0), (.080, .045, -.005)], .034, .030, 'shin', k=.010, n=5, knots=.2, seed=31)
    rock(S, (.084, .030, .025), (.050, .034, .075), 32, 'foot', k=.010)
    for i, x in enumerate((.055, .088, .118)):
        S.cone((x, .022, .070), (x * 1.05 + .002, .010, .118), .015, .005, 'foot', k=.008)

    def relief(p, n, T, names):
        t = np.array(names, object)[T]
        pore = smoothstep(.58, .74, fbm(p * 46, 2, 63)) * .010 + smoothstep(.60, .72, fbm(p * 22, 2, 64)) * .014
        v = veins(p, 7, .05, 1)
        return np.where(t == 'in', 0, -pore - .010 * v * (t == 'clinker') + .008 * (fbm(p * 30, 2, 65) - .5))
    box = (V(-.30, -.03, -.26), V(.30, .90, .30))
    if CLAY:
        return look(S, box, .0048, [view(15, 2, .42, 28, .1), view(60, 2, .42, 28, .2), view(180, 2, .42, 28, .2)], relief)

    def paint(P):
        t = P.tag
        k = P.noise(60, 2, 72)
        c, h, r = stone(P, 'rock_09', .35, C(.30, .27, .26), .8)
        base = (c * (.5 + .9 * k)[:, None], h * .6, np.clip(.62 + .3 * k, 0, 1))
        col = mixed(base, (soot(P), t('coke') * .8), (soot(P), smoothstep(.50, .66, P.noise(6, 3, 73)) * .8))
        d = np.linalg.norm((P.p - [0, .54, 0]) * [1, .8, 1], axis=1)
        v = veins(P.p, 7, .036, 1) * smoothstep(.34, .10, np.abs(d - .10)) + veins(P.p, 15, .03, 2) * smoothstep(.55, .75, P.noise(5, 2, 74)) * .5
        hole = np.clip(t('in', 'core') * 1.3, 0, 1)
        deep = smoothstep(.40, .16, P.ao) * .55
        heat = np.clip(np.maximum(hole * (.75 + .35 * k), np.maximum(v * .85, deep)), 0, 1) * (1 - t('coke') * .8)
        heat = np.maximum(heat, t('coke') * veins(P.p, 13, .03, 5) * .5)
        c, h, r = col
        ash = smoothstep(.45, .8, P.up) * smoothstep(.45, .6, P.noise(20, 2, 76)) * .5
        c = lerp(c, C(.20, .19, .185), ash[:, None])
        return c * (1 - .7 * heat)[:, None], h - .001 * v, r, np.repeat(heat[:, None], 3, 1)
    dens = lambda p: 1 + .35 * ((p[:, 1] > .44) & (p[:, 2] > .05))
    finish(S, OUT, box, (.0056, .0029), 4900, relief, paint, [], None, size=1024, density=dens, protect=lambda v: .4 * ((v[:, 1] > .46) & (v[:, 1] < .64) & (v[:, 2] > .08)), rounds=4, soft=.008, ao_dist=.10, count=60, debug=OUT.replace('.glb', ''))


# ---- Steinling --------------------------------------------------------------------------------------------------------------
def steinling():
    """Boulders that found a middle: a block of a chest, fists as big as anvils, a small head sunk between the shoulders, amber in the gaps."""
    rig = Bones('steinling', skip=SKIP)
    S = Sculpt(rig)
    S.warp = lambda p: (np.stack([fbm(p * 5 + i * 9.1, 2, 70 + i) for i in range(3)], 1) - .5) * .05
    S.apart(0.03)
    S.use('amber').on('chest')
    S.ball((0, .86, 0), (.25, .22, .19), k=.01, sides=False)
    S.ball((0, .62, 0), (.185, .16, .145), 'spine', k=.01, sides=False)
    S.cone((.36, 1.00, 0), (.43, .72, 0), .070, .058, 'upperArm', k=.01)
    S.cone((.43, .74, 0), (.45, .40, .02), .058, .062, 'foreArm', k=.01)
    S.cone((.19, .48, 0), (.195, .27, 0), .066, .056, 'thigh', k=.01)
    S.cone((.195, .27, 0), (.20, .10, .01), .056, .055, 'shin', k=.01)
    S.use('rock')
    rock(S, (-.02, .955, -.05), (.385, .275, .285), 40, 'chest', faces=16, sides=False, k=.012, deep=.62)
    rock(S, (-.06, .930, .17), (.260, .170, .125), 41, 'chest', sides=False, k=.006, deep=.62)
    rock(S, (.215, .850, .13), (.150, .160, .150), 42, 'chest', sides=False, k=.006)
    rock(S, (-.20, .765, .15), (.150, .100, .125), 71, 'chest', sides=False, k=.006)
    rock(S, (.03, .755, .20), (.120, .085, .090), 72, 'chest', sides=False, k=.006)
    rock(S, (.10, 1.12, -.19), (.235, .150, .170), 43, 'chest', sides=False, k=.010)
    rock(S, (-.17, 1.08, -.20), (.190, .170, .165), 44, 'chest', sides=False, k=.010)
    rock(S, (.02, .660, .115), (.165, .105, .130), 45, 'spine', sides=False, k=.008)
    rock(S, (.17, .650, -.02), (.130, .110, .165), 46, 'spine', sides=1, k=.008)
    rock(S, (.17, .640, -.03), (.135, .100, .160), 47, 'spine', sides=-1, k=.008)
    rock(S, (0, .660, -.14), (.180, .120, .120), 48, 'spine', sides=False, k=.008)
    rock(S, (0, .500, 0), (.260, .110, .200), 49, 'hips', sides=False, k=.012, faces=14)
    # head: one stone with a ledge, no neck
    S.on('head')
    rock(S, (.0, 1.165, .115), (.145, .125, .150), 50, sides=False, k=.010, faces=14)
    rock(S, (.005, 1.235, .165), (.150, .050, .110), 51, sides=False, k=.012)
    rock(S, (-.005, 1.075, .195), (.105, .058, .085), 52, sides=False, k=.010)
    S.use('in').ball((.060, 1.172, .262), (.034, .024, .050), k=.006, sub=True)
    S.use('eye').ball((.058, 1.170, .226), .024, k=.002)
    # arms
    S.use('rock')
    rock(S, (.445, 1.035, -.01), (.175, .165, .180), 53, 'upperArm', k=.012, faces=14)
    rock(S, (.440, .840, .0), (.115, .120, .125), 54, 'upperArm', k=.008)
    rock(S, (.445, .640, .01), (.150, .135, .155), 55, 'foreArm', k=.008)
    rock(S, (.500, .560, .02), (.100, .090, .130), 56, 'foreArm', k=.010)
    rock(S, (.440, .370, .03), (.165, .150, .175), 57, 'hand', k=.010, faces=14)
    for i, z in enumerate((.155, .055, -.045)):
        rock(S, (.505, .335 - .01 * i, z), (.085, .080, .058), 58 + i, 'hand', k=.006)
        rock(S, (.415, .265, z), (.085, .050, .055), 62 + i, 'hand', k=.006)
    rock(S, (.350, .400, .165), (.060, .085, .070), 66, 'hand', k=.006)
    # legs
    rock(S, (.195, .400, .0), (.150, .120, .155), 67, 'thigh', k=.010)
    rock(S, (.200, .225, .015), (.125, .115, .130), 68, 'shin', k=.008)
    rock(S, (.205, .065, .045), (.145, .080, .185), 69, 'foot', k=.008, faces=14)
    # crystals that grew in the dark
    S.use('crystal')
    g = R_(77)
    for c, d, l, r, b in (((.24, 1.17, -.16), (.5, 1, -.3), .19, .042, 'chest'), ((.17, 1.20, -.22), (.1, 1, -.4), .25, .046, 'chest'), ((.11, 1.18, -.28), (-.2, .9, -.7), .17, .036, 'chest'), ((-.55, 1.12, -.03), (-.7, 1, -.1), .16, .036, 'upperArmR'), ((-.50, 1.15, -.09), (-.3, 1, -.4), .12, .030, 'upperArmR'), ((.56, .60, -.08), (1, .5, -.4), .11, .028, 'foreArmL')):
        c, d = V(*c), norm(V(*d))
        fr = frame(d, (0, 0, 1))
        nn = [fr[:, 1] * math.cos(a) + fr[:, 2] * math.sin(a) for a in np.arange(6) * math.pi / 3]

        def f(p, c=c, d=d, l=l, r=r, nn=np.array(nn)):
            q = p - c
            a = q @ d
            side = (q @ nn.T).max(1)
            return np.maximum(np.maximum(side - r, (side + (a - l) * .75) * .8), -a - .06)
        S.any(f, c - l - .07, c + l + .07, k=.004, bones=b, sides=False)

    def relief(p, n, T, names):
        t = np.array(names, object)[T]
        h = -.012 * ridge(fbm(p * 7, 3, 61)) ** 5 - .010 * veins(p, 5, .03, 8) + .014 * (fbm(p * 16, 3, 62) - .5) + .005 * (fbm(p * 60, 2, 63) - .5)
        return np.where(t == 'rock', h, 0)
    box = (V(-.72, -.03, -.50), V(.72, 1.50, .46))
    if CLAY:
        return look(S, box, .008, [view(15, 5, .66, 21, .3), view(80, 5, .66, 21, .3), view(180, 5, .66, 21, .3)], relief)

    def paint(P):
        t = P.tag
        a, b = stone(P, 'rock_face_02', .75, C(.80, .78, .76), .55), stone(P, 'rock_07', .55, C(.58, .58, .60), .6)
        col = mixed(a, (b, smoothstep(.42, .60, P.noise(3, 3, 80))))
        k = P.noise(50, 2, 81)
        dust = smoothstep(.55, .95, P.up) * smoothstep(.38, .6, P.noise(9, 3, 82))
        c, h, r = mixed(col, ((lerp(C(.20, .185, .165), C(.33, .31, .28), k[:, None]), .001 * k, np.full(len(k), .95)), dust * .75))
        c = c * lerp(.45, 1, smoothstep(.10, .55, P.p[:, 1] + (P.noise(8, 2, 83) - .5) * .3))[:, None]                    # feet black from the coal dust of the halls
        e = np.clip(t('amber') * 1.2, 0, 1)
        gap = veins(P.p, 6, .10, 9) * .55 + .45 * smoothstep(.55, .25, P.ao)
        cr = t('crystal')
        tip = np.clip(.35 + .65 * k, 0, 1)
        c = lerp(lerp(c, C(.16, .085, .03), e[:, None]), lerp(C(.40, .17, .04), C(.62, .34, .10), k[:, None]), cr[:, None])
        r = lerp(lerp(r, .4, e), .12, cr)
        v = veins(P.p, 5, .022, 8) * t('rock') * smoothstep(.50, .66, P.noise(2.6, 2, 84))
        heat = np.clip(np.maximum(np.maximum(e * (.10 + .85 * gap), cr * .16 * tip), np.maximum(v * .45, t('eye') * 1.1)), 0, 1)
        P.metal = np.zeros(len(k))
        return c, h * (1 - np.maximum(e, cr)), r, np.repeat(heat[:, None], 3, 1)
    dens = lambda p: 1 + .5 * ((p[:, 1] > 1.05) & (p[:, 2] > .08))
    finish(S, OUT, box, (.0095, .0050), 9600, relief, paint, [], None, size=2048, density=dens, protect=lambda v: .3 * ((v[:, 1] > 1.1) & (v[:, 2] > .16) & (np.abs(v[:, 0]) < .14)), rounds=2, soft=.006, ao_dist=.22, count=140, quality=72, normal_quality=74, debug=OUT.replace('.glb', ''))


# ---- Der Schlackenwaechter --------------------------------------------------------------------------------------------------
def shell(S, a, b, ra, rb, arc, mid, t, bones, k=.004, sides=True, lap=0.0, squash=1.0, rim=.0):
    """Curved plate around the line a-b: arc = half angle (rad), mid = direction of its middle (vector)."""
    a, b = V(*a), V(*b)
    d = norm(b - a)
    m = V(*mid)
    m = norm(m - d * (m @ d))
    s = np.cross(d, m)
    L = np.linalg.norm(b - a)

    def f(p):
        q = p - a
        u, x, y = q @ d, q @ m, q @ s / squash
        R = np.hypot(x, y)
        an = np.arctan2(y, x)
        r = lerp(ra, rb, np.clip(u / L, 0, 1))
        e = np.maximum((np.abs(an) - arc) * r, np.maximum(-u, u - L))
        th = t * (1 + rim * smoothstep(-.05, -.015, e))
        return np.maximum(np.abs(R - r) - th, e) * .85
    R = max(ra, rb) * max(1, squash) + t * (1 + rim)
    lo, hi = np.minimum(a, b) - R, np.maximum(a, b) + R
    S.any(f, lo, hi, k=k, bones=bones, sides=sides)
    return lambda u, an: a + d * (u * L) + (m * math.cos(an) + s * math.sin(an) * squash) * (lerp(ra, rb, u) + t)


def rivets(S, at, n, bones, r=.017, sides=True, us=(.12, .88), arc=.9):
    for u in us:
        for an in np.linspace(-arc, arc, n):
            S.ball(tuple(at(u, an)), r, bones=bones, k=.003, sides=sides)


def schlackenwaechter():
    """A hauling engine of the old forge: a boiler full of a fire it was told to keep, plates riveted over plates, slag that ran down and set."""
    rig = Bones('schlackenwaechter', skip=SKIP)
    S = Sculpt(rig)
    S.warp = lambda p: (np.stack([fbm(p * 2.4 + i * 9.1, 2, 70 + i) for i in range(3)], 1) - .5) * .06
    S.apart(0.045)
    tr = spine_of(rig, .10)
    # the fire box: a hollow boiler with a grate in front
    S.use('iron').on('chest')
    S.cone((0, 2.18, 0), (0, 2.78, -.02), .52, .56, k=.06, sides=False, flat=((0, 0, 1), .88))
    S.any(lambda p: np.maximum(np.maximum(np.hypot(p[:, 0], (p[:, 2] + .03) / .90) - lerp(.585, .30, np.clip((p[:, 1] - 2.70) / .36, 0, 1)), p[:, 1] - 3.04), 2.66 - p[:, 1]) * .8, (-.62, 2.64, -.60), (.62, 3.08, .56), k=.05, sides=False)
    S.use('in')
    S.cone((0, 2.34, .22), (0, 2.66, .22), .26, .27, k=.02, sub=True, sides=False)
    S.cone((0, 2.36, .20), (0, 2.64, .62), .24, .24, k=.02, sub=True, sides=False, flat=((0, 0, 1), .9))
    S.use('fire')
    g = R_(12)
    for i in range(26):
        rock(S, (g.uniform(-.23, .23), 2.24 + abs(g.normal(0, .06)), g.uniform(.02, .40)), g.uniform(.05, .09), 100 + i, k=.004, faces=9, sides=False)
    S.ball((0, 2.42, .10), (.20, .22, .13), k=.02, sides=False)
    S.use('iron')
    # frame and bars of the grate, one bar bent out
    S.path([(-.27, 2.23, .50), (-.30, 2.46, .52), (-.23, 2.73, .50), (0, 2.80, .52), (.23, 2.73, .50), (.30, 2.46, .52), (.27, 2.23, .50), (0, 2.17, .53), (-.27, 2.23, .50)], .036, .036, k=.012, sides=False, n=24)
    for i, x in enumerate((-.175, -.09, 0, .09, .18)):
        b = .055 if i == 3 else 0
        S.path([(x, 2.18, .535), (x + b * .5, 2.40, .560 + b), (x + b * .3, 2.58, .560 + b * .6), (x, 2.78, .530)], .017, .017, k=.004, sides=False, n=6)
    S.path([(-.29, 2.47, .545), (0, 2.475, .575), (.29, 2.47, .545)], .015, .015, k=.004, sides=False, n=6)
    # plates over the breast and the back
    P1 = shell(S, (0, 2.74, -.02), (0, 2.97, -.05), .60, .42, 1.25, (0, 0, 1), .020, 'chest', sides=False, squash=1.04, rim=.35)
    rivets(S, P1, 11, 'chest', sides=False, arc=1.15)
    P2 = shell(S, (0, 2.10, -.02), (0, 2.56, -.02), .528, .562, 1.15, (.92, 0, -.28), .020, 'chest', sides=True, rim=.35)
    rivets(S, P2, 7, 'chest', arc=1.0)
    P3 = shell(S, (0, 2.14, -.02), (0, 2.80, -.04), .535, .585, .85, (0, 0, -1), .026, 'chest', sides=False, rim=.35)
    rivets(S, P3, 6, 'chest', sides=False, us=(.08, .5, .92), arc=.75)
    # belly: rings of slag between waist bands
    S.use('slag').on(tr)
    S.cone((0, 1.44, 0), (0, 2.20, 0), .36, .42, k=.05, sides=False, flat=((0, 0, 1), .85))
    for i in range(13):
        a = i / 13 * 6.283 + g.uniform(-.2, .2)
        y = g.uniform(1.62, 2.12)
        rock(S, (math.cos(a) * .37, y, math.sin(a) * .31), (g.uniform(.11, .17), g.uniform(.09, .15), .12), 130 + i, tr, k=.018, sides=False)
    S.use('iron')
    P4 = shell(S, (0, 1.66, 0), (0, 1.80, 0), .435, .455, 3.2, (0, 0, 1), .020, 'spine', sides=False, squash=1.0, rim=.4)
    rivets(S, P4, 17, 'spine', sides=False, us=(.5,), arc=2.95)
    # hips: a heavy girdle, plates like an apron
    S.on('hips')
    S.use('slag').cone((-.13, 1.42, 0), (.13, 1.42, 0), .31, .31, k=.06, sides=False)
    S.use('iron')
    P5 = shell(S, (0, 1.36, 0), (0, 1.54, 0), .435, .425, 3.2, (0, 0, 1), .026, 'hips', sides=False, squash=1.0, rim=.4)
    rivets(S, P5, 15, 'hips', sides=False, us=(.5,), arc=2.9, r=.020)
    S.plate((0, 1.16, .43), (0, .12, 1), (0, 1, 0), (.17, .24, .016), 'hips', rough=.10, curve=.6, sides=False, seed=3)
    S.plate((.27, 1.18, .33), (.55, .12, 1), (0, 1, 0), (.13, .19, .015), 'hips', rough=.12, curve=.8, seed=4)
    # chimneys: bent pipes out of the back
    for s, x, h, lean in ((1, .26, 3.86, .10), (-1, .30, 3.62, .16)):
        S.path([(s * x, 2.80, -.40), (s * (x + .02), 3.10, -.46), (s * (x + lean * .6), 3.40, -.46), (s * (x + lean), h - .06, -.50)], .115, .100, k=.02, sides=False, n=9, bones='chest')
        a_, b_ = V(s * (x + lean * .92), h - .14, -.495), V(s * (x + lean * 1.02), h, -.505)
        S.cone(a_, b_, .128, .134, k=.004, sides=False, bones='chest')
        S.use('in').cone(a_ - V(0, .06, 0), b_ + V(0, .06, 0), .082, .090, k=.004, sub=True, sides=False, bones='chest')
        S.use('iron')
    # head: a hood of plate with a slit, a jaw like a stove lid
    S.on('head')
    S.cone((0, 3.12, .10), (0, 3.36, .08), .175, .150, k=.03, sides=False)
    S.ball((0, 3.38, .07), (.158, .100, .160), k=.03, sides=False)
    H = shell(S, (0, 3.22, .09), (0, 3.44, .06), .190, .172, 1.9, (0, 0, 1), .014, 'head', sides=False, rim=.4)
    rivets(S, H, 7, 'head', sides=False, us=(.88,), arc=1.6, r=.011)
    S.cone((-.17, 3.335, .245), (.17, 3.335, .245), .026, .026, k=.012, sides=False)
    S.use('in')
    S.any(lambda p: np.maximum(np.maximum(np.abs(p[:, 1] - 3.285 + .12 * np.abs(p[:, 0])) - .024, np.abs(p[:, 0]) - .135), .10 - p[:, 2]) * .9, (-.15, 3.23, .09), (.15, 3.33, .36), k=.004, sub=True, sides=False)
    for x in (-.075, -.025, .025, .075):
        S.any(lambda p, x=x: np.maximum(np.maximum(np.abs(p[:, 1] - 3.150) - .040, np.abs(p[:, 0] - x) - .009), .16 - p[:, 2]) * .9, (x - .03, 3.09, .15), (x + .03, 3.20, .36), k=.003, sub=True, sides=False)
    S.use('fire').ball((.062, 3.278, .175), .030, k=.0).ball((0, 3.18, .12), (.09, .07, .08), k=.0, sides=False)
    # shoulders: domes of plate, slag has run over them
    S.use('slag')
    rock(S, (.64, 2.98, -.01), (.33, .29, .31), 160, 'upperArm', k=.03, faces=14)
    rock(S, (.70, 3.17, .03), (.24, .17, .23), 161, 'upperArm', k=.03, sides=1)
    rock(S, (.52, 3.20, -.10), (.19, .15, .20), 162, 'upperArm', k=.03, sides=1)
    rock(S, (.86, 2.99, .06), (.15, .17, .19), 163, 'upperArm', k=.03, sides=1)
    S.use('iron')
    P6 = shell(S, (.40, 3.04, -.01), (.80, 2.98, -.01), .315, .345, 1.45, (0, 1, 0), .026, 'upperArm', rim=.35, sides=-1)
    rivets(S, P6, 8, 'upperArm', arc=1.3, us=(.10, .90), r=.021, sides=-1)
    S.use('slag').cone((.44, 3.00, -.01), (.78, 2.95, -.01), .255, .285, 'upperArm', k=.03, sides=-1)
    S.use('iron')
    shell(S, (.62, 2.72, 0), (.61, 2.50, 0), .245, .235, 1.5, (.8, 0, .5), .024, 'upperArm', rim=.35, sides=1)
    # arms: slag set around rods, bands of iron
    S.use('slag')
    S.cone((.61, 2.98, 0), (.60, 2.26, 0), .205, .175, 'upperArm', k=.03)
    for i in range(6):
        a = i * 2.4
        rock(S, (.605 + math.cos(a) * .10, 2.82 - i * .085, math.sin(a) * .11), (.12, .12, .12), 170 + i, 'upperArm', k=.018)
    S.cone((.60, 2.28, 0), (.60, 1.62, .01), .165, .230, 'foreArm', k=.03)
    for i in range(9):
        a = i * 2.4
        rock(S, (.60 + math.cos(a) * .15, 2.14 - i * .058, math.sin(a) * .16), (.14, .13, .14), 180 + i, 'foreArm', k=.018)
    S.use('iron')
    S.use('slag').cone((.60, 2.06, 0), (.60, 1.80, .01), .225, .252, 'foreArm', k=.03).cone((.29, .44, 0), (.29, .26, 0), .232, .248, 'shin', k=.03).cone((.615, 2.66, 0), (.61, 2.54, 0), .215, .21, 'upperArm', k=.03, sides=1)
    S.use('iron')
    P8 = shell(S, (.60, 2.10, .0), (.60, 1.78, .01), .255, .285, 1.9, (.85, 0, .3), .026, 'foreArm', rim=.35)
    rivets(S, P8, 8, 'foreArm', arc=1.5)
    # fists
    S.use('slag')
    rock(S, (.63, 1.40, .02), (.300, .270, .320), 200, 'hand', k=.02, faces=14)
    for i, z in enumerate((.225, .085, -.055, -.185)):
        rock(S, (.76, 1.29, z * 1.12), (.150, .140, .098), 201 + i, 'hand', k=.010)
        rock(S, (.60, 1.155, z * 1.12), (.150, .092, .092), 206 + i, 'hand', k=.010)
    rock(S, (.46, 1.42, .24), (.095, .135, .110), 211, 'hand', k=.012)
    # legs: pillars
    S.cone((.27, 1.40, 0), (.285, .74, .01), .215, .200, 'thigh', k=.04)
    for i in range(6):
        a = i * 2.4 + 1
        rock(S, (.28 + math.cos(a) * .12, 1.22 - i * .085, math.sin(a) * .13), (.13, .13, .13), 220 + i, 'thigh', k=.02)
    S.cone((.285, .74, .01), (.29, .16, .0), .195, .230, 'shin', k=.04)
    for i in range(7):
        a = i * 2.4 + 2
        rock(S, (.29 + math.cos(a) * .15, .60 - i * .062, math.sin(a) * .16), (.13, .13, .13), 230 + i, 'shin', k=.02)
    S.use('iron')
    P9 = shell(S, (.285, .86, .01), (.285, .60, .01), .214, .226, .95, (0, 0, 1), .024, 'shin', rim=.35)
    rivets(S, P9, 5, 'shin', arc=.8)
    P10 = shell(S, (.29, .48, .0), (.29, .24, .0), .262, .280, 2.2, (.3, 0, 1), .026, 'shin', rim=.35)
    rivets(S, P10, 8, 'shin', arc=1.8, us=(.5,))
    rock(S, (.30, .10, .08), (.28, .125, .36), 240, 'foot', k=.02, faces=14)
    S.use('slag')
    for i, x in enumerate((.17, .30, .43)):
        rock(S, (x, .075, .38), (.080, .078, .110), 241 + i, 'foot', k=.012)
    for i, (x, y, z, a, b, c) in enumerate(((.30, 2.06, .42, .17, .14, .10), (-.12, 2.02, .47, .20, .11, .10), (-.38, 2.12, .36, .13, .17, .12), (.10, 1.98, .46, .14, .10, .10), (-.34, 2.86, .36, .19, .12, .10), (-.46, 2.70, .28, .12, .17, .11), (.30, 2.10, -.42, .22, .20, .13), (-.22, 2.05, -.44, .24, .16, .13), (.05, 2.92, -.44, .26, .15, .12), (.42, 2.84, -.28, .17, .18, .15), (-.42, 2.86, -.26, .19, .17, .16))):
        rock(S, (x, y, z), (a, b, c), 260 + i, 'chest', k=.03, sides=False)
    # drips of slag over the edges of the plates
    for i, (x, y, z, l, b) in enumerate(((.38, 2.94, .33, .30, 'chest'), (.20, 2.98, .42, .16, 'chest'), (-.30, 2.95, .38, .22, 'chest'), (-.44, 2.90, .25, .34, 'chest'), (.10, 2.90, -.60, .32, 'chest'), (-.18, 2.92, -.58, .22, 'chest'))):
        S.path([(x * .85, y + .06, z * .85), (x * 1.06, y - l * .25, z * 1.10), (x * 1.10, y - l * .7, z * 1.13), (x * 1.09, y - l, z * 1.12)], .050, .028, b, k=.02, sides=False, n=6, knots=.2, seed=250 + i)
    # on a chain around the neck: the brass tally of the last shift
    S.use('brass')
    S.path([(-.20, 2.99, .37), (-.10, 2.90, .535), (0, 2.86, .565), (.10, 2.90, .535), (.20, 2.99, .37)], .0095, .0095, k=.002, sides=False, n=14, bones='chest')
    S.any(lambda p: np.maximum(np.hypot(p[:, 0], p[:, 1] - 2.79) - .066, np.abs(p[:, 2] - .592 + (p[:, 1] - 2.79) * .1) - .008), (-.08, 2.71, .56), (.08, 2.87, .62), k=.003, bones='chest', sides=False)

    def relief(p, n, T, names):
        t = np.array(names, object)[T]
        drip = p * [1, .45, 1]
        sl = -.018 * ridge(fbm(drip * 6, 3, 61)) ** 4 - .016 * veins(p, 3.4, .035, 3) + .022 * (fbm(drip * 11, 3, 62) - .5) - .012 * smoothstep(.62, .74, fbm(p * 21, 2, 63))
        ir = .008 * (fbm(p * 4, 2, 64) - .5) + .003 * (fbm(p * 40, 2, 65) - .5)
        return np.where(t == 'slag', sl, np.where(np.isin(t, ['iron', 'brass']), ir * (t == 'iron'), 0))
    box = (V(-1.02, -.03, -.80), V(1.02, 3.92, .76))
    if CLAY:
        return look(S, box, .0125, [view(0, 11, 1.95, 22), view(35, 11, 1.95, 22, .5), view(180, 11, 1.95, 22, .4), view(18, 3.6, 3.05, 22, .1), view(10, 4, 2.4, 24), view(60, 4, .8, 30, .5)], relief)

    def paint(P):
        t = P.tag
        k, b = P.noise(40, 2, 80), P.noise(2.4, 3, 83)
        s1 = stone(P, 'rock_09', .9, C(.40, .37, .36), .75)
        glass = smoothstep(.56, .68, P.noise(5, 3, 81))                                         # slag is half stone, half black glass
        s1 = mixed(s1, ((lerp(C(.012, .012, .015), C(.05, .055, .065), k[:, None]), .001 * k, np.full(len(k), .22)), glass * .75))
        ci, hi, ri, mi = iron(P)
        col = mixed(s1, ((ci, hi, ri), t('iron')))
        br = (lerp(C(.30, .19, .06), C(.55, .39, .15), k[:, None]), .0004 * k, .34 + .25 * k)
        col = mixed(col, (br, t('brass')), (soot(P), np.clip(t('in') + smoothstep(3.3, 3.8, P.p[:, 1]) * .7, 0, 1)))
        c, h, r = col
        # soot above the grate, ash on what lies flat, everything black towards the feet
        above = smoothstep(.42, .10, np.abs(P.p[:, 0])) * smoothstep(2.70, 2.86, P.p[:, 1]) * smoothstep(3.25, 2.95, P.p[:, 1]) * (P.p[:, 2] > .2)
        c = c * (1 - .7 * above * (1 - t('brass')))[:, None]
        ash = smoothstep(.55, .95, P.up) * smoothstep(.36, .6, P.noise(7, 3, 82)) * (1 - t('fire', 'in', 'brass'))
        c = lerp(c, lerp(C(.16, .15, .145), C(.28, .27, .26), k[:, None]), (ash * .7)[:, None])
        r = lerp(r, .95, ash * .8)
        P.metal = np.clip(t('iron') * mi * (1 - ash) * (1 - above * .8) + t('brass') * .9, 0, 1)
        # heat: the box, slits, seams where slag meets iron, cracks that thin out towards hands and feet
        d = np.linalg.norm((P.p - [0, 2.42, .1]) * [1, .8, 1], axis=1)
        near = smoothstep(2.2, .35, d)
        v = veins(P.p, 3.4, .026, 3) * (.35 + .75 * near) * smoothstep(.40, .56, b) + veins(P.p, 8, .022, 4) * near * .5 * smoothstep(.5, .62, P.noise(3, 2, 85))
        fist = smoothstep(1.60, 1.25, P.p[:, 1]) * (np.abs(P.p[:, 0]) > .38) * (P.p[:, 1] > .95)
        v = np.maximum(v, veins(P.p, 5, .032, 6) * fist * .9)
        deep = smoothstep(.34, .12, P.ao) * near * .5
        box_ = t('in') * smoothstep(.55, .28, np.linalg.norm((P.p - [0, 2.45, .2]) * [1, .8, .7], axis=1))
        head = t('in') * (P.p[:, 1] > 3.05) * (P.p[:, 1] < 3.40)
        heat = np.clip(np.maximum.reduce([t('fire') * (.62 + .5 * k), v * t('slag') * .8, deep * t('slag'), box_ * .55, head * .7]), 0, 1)
        P.metal *= 1 - heat
        return c * (1 - .7 * heat)[:, None], h, r, np.repeat(heat[:, None], 3, 1)
    dens = lambda p: 1 + .9 * ((p[:, 1] > 3.05) & (p[:, 2] > .0) & (np.abs(p[:, 0]) < .22)) + .35 * ((p[:, 1] > 2.1) & (p[:, 2] > .3) & (np.abs(p[:, 0]) < .36))
    prot = lambda v: .55 * ((v[:, 1] > 3.05) & (v[:, 1] < 3.50) & (v[:, 2] > .05) & (np.abs(v[:, 0]) < .22)) + .35 * ((v[:, 1] > 2.14) & (v[:, 1] < 2.9) & (v[:, 2] > .42) & (np.abs(v[:, 0]) < .34))
    rig.socket('heart', 'chest', (0, 2.44, .22))
    rig.socket('pipeL', 'chest', (.36, 3.88, -.50))
    rig.socket('pipeR', 'chest', (-.46, 3.64, -.50))
    finish(S, OUT, box, (.0145, .0072), 17800, relief, paint, [], None, density=dens, protect=prot, rounds=2, soft=.008, ao_dist=.40, count=170, quality=74, normal_quality=76, debug=OUT.replace('.glb', ''),
           lod=dict(tris=28000, out=OUT.replace('.glb', '-ultra.glb'), path='pilot/assets/ultra/schlackenwaechter.glb'))


# ---- Aschenschuetze ---------------------------------------------------------------------------------------------------------
def rag_picture(size=(512, 512), seed=9):
    """Four lanes of burnt cloth: hem eaten away, edge still glowing a little."""
    W, H = size
    y, x = np.mgrid[0:H, 0:W] / [[[H]], [[W]]]
    lane, u = np.floor(x * 4), (x * 4) % 1
    P = np.stack([x.ravel() * 9, y.ravel() * 9, lane.ravel() * 5.1], 1)
    n = (fbm(P * .8, 4, 401) * .6 + fbm(P * 3, 2, 402) * .4).reshape(H, W)
    end = .72 + .22 * np.sin(lane * 2.1) + (n - .5) * .55
    side = np.minimum(u, 1 - u) - .035 - .16 * smoothstep(.35, 1, y) * (n > .5) * n
    hole = smoothstep(.70, .66, (fbm(P * 1.6 + 3, 3, 403).reshape(H, W)) + .10 * y)
    a = smoothstep(0, .02, end - y) * smoothstep(0, .02, side) * hole
    weave = .75 + .25 * np.sin(x * W * 1.6) * np.sin(y * H * 1.6)
    tone = lerp(C(.080, .055, .042), C(.036, .030, .027), smoothstep(.25, .75, n)[..., None]) * weave[..., None]
    burn = smoothstep(.16, .0, end - y) + smoothstep(.05, .0, side) * y
    tone = lerp(tone, np.zeros(3) + .008, np.clip(burn, 0, 1)[..., None])
    return np.concatenate([np.clip(lin_srgb(tone), 0, 1), a[..., None]], 2).astype(np.float32)


def aschenschuetze():
    """An archer of the guard of Aldenthal, burnt out years ago: plate and quilted cloth keep the shape of a man, inside there is only heat."""
    rig = Bones('aschenschuetze', skip=r'^(lanternPivot|cape)')
    S = Sculpt(rig)
    S.warp = lambda p: (np.stack([fbm(p * 6 + i * 9.1, 2, 70 + i) for i in range(3)], 1) - .5) * .018
    S.apart(0.022)
    tr = spine_of(rig, .06)
    # quilted coat
    S.use('quilt').on(tr)
    S.cone((0, .97, -.005), (0, 1.16, -.005), .150, .128, k=.04, sides=False, flat=((0, 0, 1), .80))
    S.cone((0, 1.16, -.005), (0, 1.38, -.015), .128, .165, k=.05, sides=False, flat=((0, 0, 1), .74))
    S.cone((.06, 1.41, -.01), (.165, 1.415, -.01), .078, .070, 'chest', k=.05)
    S.cone((.195, 1.425, 0), (.21, 1.14, 0), .070, .056, 'upperArm', k=.03)
    S.cone((.21, 1.14, 0), (.21, .90, .0), .054, .042, 'foreArm', k=.02)
    def hem(v):
        low, x = smoothstep(.93, .55, v[:, 1]), smoothstep(-.10, .10, v[:, 0])
        return {'hips': 1 - low, 'thighL': low * x, 'thighR': low * (1 - x)}
    def skirt(p):
        y = np.clip((1.02 - p[:, 1]) / .44, 0, 1)
        an = np.arctan2(p[:, 0], p[:, 2])
        R = .148 + .085 * y + .010 * np.sin(an * 11 + 2 * y) * y
        r = np.hypot(p[:, 0], (p[:, 2] + .005) / (.84 + .10 * y))
        end = .585 + .05 * np.sin(an * 7) + .03 * np.sin(an * 17 + 1)
        slit = .010 + .055 * y - np.abs(p[:, 0]) if False else np.where(p[:, 2] > 0, (.008 + .060 * y) - np.abs(p[:, 0] - .01), -1)
        return np.maximum(np.maximum(np.abs(r - R) - .0085, end - p[:, 1]), np.maximum(p[:, 1] - 1.04, slit)) * .8
    S.any(skirt, (-.30, .52, -.28), (.30, 1.05, .28), k=.012, bones=hem, sides=False)
    # legs in cloth, greaves, boots of iron
    S.cone((.093, .93, 0), (.097, .50, .005), .082, .058, 'thigh', k=.03)
    S.cone((.097, .50, .005), (.097, .10, -.008), .055, .042, 'shin', k=.02)
    S.use('iron')
    shell(S, (.097, .455, -.002), (.097, .13, -.008), .066, .055, 1.75, (.1, 0, 1), .0065, 'shin', rim=.4)
    S.ball((.097, .492, .040), (.050, .050, .036), 'shin', k=.012)
    S.ball((.097, .070, .015), (.046, .052, .065), 'foot', k=.02)
    S.cone((.099, .042, .02), (.104, .032, .155), .042, .030, 'foot', k=.02, flat=((0, 1, 0), .8))
    for z in (.04, .08, .12):
        S.cone((.065, .066 - z * .15, z), (.140, .066 - z * .15, z), .013, .013, 'foot', k=.004)
    # breastplate, dented, a gap over the heart
    B = shell(S, (0, 1.115, -.005), (0, 1.40, -.010), .142, .176, 1.35, (0, 0, 1), .0075, 'chest', sides=False, squash=1.0, rim=.4)
    S.cone((0, 1.40, .145), (0, 1.14, .150), .016, .012, 'chest', k=.03, sides=False)
    S.path([(.115, 1.375, .118), (.118, 1.445, .075), (.112, 1.478, .0), (.112, 1.45, -.085), (.105, 1.375, -.135)], .019, .019, 'chest', k=.008, n=8, flat=None)
    shell(S, (0, 1.13, -.02), (0, 1.40, -.03), .136, .165, 1.2, (0, 0, -1), .007, 'chest', sides=False, rim=.4)
    S.use('in').ball((.075, 1.335, .165), (.034, .013, .05), 'chest', k=.003, sub=True, sides=1, rot=(0, 0, 34)).ball((.040, 1.275, .165), (.022, .008, .05), 'chest', k=.003, sub=True, sides=1, rot=(0, 0, -20))
    S.use('belt')
    S.any(lambda p: np.maximum(np.abs(np.hypot(p[:, 0], (p[:, 2] + .005) / .84) - .158) - .010, np.abs(p[:, 1] - 1.03 - .05 * p[:, 0]) - .020), (-.18, .98, -.16), (.18, 1.08, .16), k=.004, bones='hips', sides=False)
    S.use('iron').any(lambda p: np.maximum(np.maximum(np.abs(p[:, 0] + .01), np.abs(p[:, 1] - 1.03)) - .024, np.abs(p[:, 2] - .140) - .008), (-.05, .99, .12), (.04, 1.07, .16), k=.003, bones='hips', sides=False)
    # gorget and helmet: tall, flared at the neck, three slits; behind them nothing but coals
    shell(S, (0, 1.40, -.01), (0, 1.505, -.005), .098, .074, 3.2, (0, 0, 1), .008, 'neck', sides=False, rim=.5)
    S.on('head')
    S.cone((0, 1.585, .012), (0, 1.735, .005), .106, .098, k=.03, sides=False)
    S.ball((0, 1.752, .003), (.098, .085, .100), k=.03, sides=False)
    S.path([(0, 1.835, .06), (0, 1.848, 0), (0, 1.80, -.085), (0, 1.70, -.115)], .010, .012, k=.012, sides=False, n=6)
    def flare(p):
        y = np.clip((1.60 - p[:, 1]) / .085, 0, 1)
        R = .112 + .050 * y ** 1.6
        an = np.abs(np.arctan2(p[:, 0], p[:, 2]))
        return np.maximum(np.maximum(np.abs(np.hypot(p[:, 0], p[:, 2] - .008) - R) - .0065, np.maximum(p[:, 1] - 1.61, 1.515 + .035 * smoothstep(1.2, .4, an) - p[:, 1])), 0 * y - 1) * .75
    S.any(flare, (-.18, 1.49, -.17), (.18, 1.62, .19), k=.010, sides=False)
    S.cone((0, 1.775, .105), (0, 1.590, .124), .010, .012, k=.012, sides=False)
    S.use('in')
    S.ball((0, 1.66, .0), (.082, .105, .084), k=.004, sub=True, sides=False)
    for i, y in enumerate((1.718, 1.683, 1.648)):
        S.any(lambda p, y=y, w=.074 - .010 * i: np.maximum(np.maximum(np.abs(p[:, 1] - y - .10 * np.abs(p[:, 0])) - .0065, np.abs(np.abs(p[:, 0]) - w * .5 - .006) - w * .5), .03 - p[:, 2]) * .9, (-.09, y - .02, .02), (.09, y + .03, .16), k=.002, sub=True, sides=False)
    S.cone((0, 1.50, .0), (0, 1.62, .0), .072, .080, k=.004, sub=True, sides=False)
    S.use('fire')
    g = R_(4)
    for i in range(9):
        rock(S, (g.uniform(-.05, .05), 1.60 + g.uniform(0, .10), g.uniform(-.03, .055)), g.uniform(.022, .034), 300 + i, k=.004, faces=9, sides=False)
    S.cone((0, 1.46, 0), (0, 1.60, 0), .040, .045, 'neck', k=.004, sides=False)
    # left shoulder in three lames, right only a cap; bracers
    S.use('iron').on('upperArm')
    for i in range(3):
        a = .30 + i * .42
        c = V(.185 + .050 * math.sin(a), 1.415 + .040 * math.cos(a) - i * .022, 0)
        shell(S, c + V(-.035, .010 - .010 * i, 0), c + V(.032, -.022 - .014 * i, 0), .088 - i * .004, .096 - i * .004, 1.45, (.35 + .4 * i, 1, 0), .006, 'upperArm', sides=1, rim=.5)
    shell(S, (.160, 1.43, 0), (.250, 1.385, 0), .074, .084, 1.35, (.4, 1, 0), .006, 'upperArm', sides=-1, rim=.5)
    shell(S, (.21, 1.085, .0), (.21, .905, .0), .058, .047, 2.3, (1, 0, .3), .006, 'foreArm', rim=.5)
    S.use('belt')
    for y in (1.05, .945):
        S.any(lambda p, y=y: np.maximum(np.abs(np.hypot(p[:, 0] - .21, p[:, 2]) - lerp(.050, .062, (y - .905) / .18)) - .006, np.abs(p[:, 1] - y) - .009), (.13, y - .02, -.08), (.29, y + .02, .08), k=.002, bones='foreArm')
    # gloves: the left closed around the bow, the right with fingers for the string
    S.use('glove').on('hand')
    S.cone((.21, .875, 0), (.21, .815, .004), .036, .042, k=.012, flat=((1, 0, 0), .72))
    for i, z in enumerate((.034, .012, -.010, -.031)):
        S.path([(.222, .825, z), (.238, .790, z), (.224, .762, z), (.196, .768, z), (.186, .790, z)], .0125, .0105, k=.004, n=6, sides=1)
        S.path([(.214, .820, z), (.222, .775, z), (.214, .738, z * .95), (.200, .712 + abs(z) * .3, z * .9)], .0125, .0095, k=.004, n=6, sides=-1)
    S.path([(.200, .845, .034), (.186, .810, .046), (.196, .780, .040)], .0135, .0105, k=.006, n=5)
    # quiver on the hip, straps
    S.use('belt')
    q0, q1 = V(-.185, .99, -.10), V(-.235, .62, -.20)
    S.cone(q0, q1, .052, .044, 'hips', k=.006, sides=False)
    S.use('in').cone(q0 + (q0 - q1) * .15, q0 - (q0 - q1) * .10, .043, .043, 'hips', k=.003, sub=True, sides=False)
    S.use('iron').cone(lerp(q0, q1, .02), lerp(q0, q1, .08), .056, .055, 'hips', k=.003, sides=False)
    S.use('shaft')
    ax = norm(q0 - q1)
    for i in range(6):
        a = i * 2.4
        o = V(math.cos(a), 0, math.sin(a)) * .022
        S.cone(q0 + o - ax * .06, q0 + o * 1.4 + ax * (.10 + .02 * (i % 3)), .0052, .0052, 'hips', k=.002, sides=False)
        S.cone(q0 + o * 1.3 + ax * (.055 + .02 * (i % 3)), q0 + o * 1.4 + ax * (.105 + .02 * (i % 3)), .0120, .0110, 'hips', k=.002, sides=False, flat=((math.cos(a * 2), 0, math.sin(a * 2)), .25))

    def relief(p, n, T, names):
        t = np.array(names, object)[T]
        an = np.arctan2(p[:, 0], p[:, 2] + 1e-5)
        q = -.0045 * smoothstep(.55, 1, np.abs(np.sin(np.where(np.abs(p[:, 0]) > .15, np.arctan2(p[:, 2], np.abs(p[:, 0]) - .21), an) * 9))) ** 2
        return np.where(t == 'quilt', q + .005 * (fbm(p * [9, 26, 9], 3, 61) - .5), np.where(t == 'iron', .0035 * (fbm(p * 13, 2, 62) - .5) - .003 * smoothstep(.66, .74, fbm(p * 17, 2, 63)), 0))
    # the bow lies on its own joints
    def bow_parts():
        cuts = []
        W = lambda n, *bw: sum(rig.one(n, b) * np.asarray(w)[:, None] for b, w in bw)
        x = .21
        prof = catmull([V(x, .925 - .012, -.735), V(x, .880, -.66), V(x, .822, -.46), V(x, .800, -.22), V(x, .795, 0), V(x, .800, .22), V(x, .822, .46), V(x, .880, .66), V(x, .925 - .012, .735)], 25)
        v, f, uv = pipe(prof, lambda t: .0135 * (1 - .60 * abs(2 * t - 1) ** 2.2) + .0035 * (abs(2 * t - 1) < .10), 7)
        z = v[:, 2]
        up, lo = smoothstep(.12, .42, z), smoothstep(-.12, -.42, z)
        cuts.append(('bow', v, f, uv, W(len(v), ('w_bow', 1 - up - lo), ('w_bow_tipU', up), ('w_bow_tipL', lo)), 0))
        sp = np.array([V(x, .925 - .012 * (abs(t) > .98), .735 * t) for t in np.linspace(-1, 1, 13)])
        v, f, uv = pipe(sp, lambda t: .0026, 3)
        u = np.clip(v[:, 2] / .735, -1, 1)
        cuts.append(('string', v, f, uv, W(len(v), ('w_bow_string', 1 - np.abs(u)), ('w_bow_tipU', np.maximum(u, 0)), ('w_bow_tipL', np.maximum(-u, 0))), 1))
        ap = np.array([V(x, .925 - .74 * t, .004) for t in np.linspace(0, 1, 5)])
        v, f, uv = pipe(ap, lambda t: .0042, 5)
        cuts.append(('arrow', v, f, uv, W(len(v), ('w_bow_arrow', np.ones(len(v)))), 2))
        hv = np.array([V(x, .925 - .80, .004), V(x + .011, .925 - .72, .004), V(x - .011, .925 - .72, .004), V(x, .925 - .72, .009), V(x, .925 - .72, -.001)])
        hf = np.array([[0, 1, 3], [0, 3, 2], [0, 2, 4], [0, 4, 1], [1, 2, 3], [1, 4, 2]])
        cuts.append(('arrow', hv, hf, np.zeros((5, 2)) + .5, W(5, ('w_bow_arrow', np.ones(5))), 3))
        for a in range(3):
            c, s = math.cos(a * 2.094), math.sin(a * 2.094)
            fv = np.array([V(x + c * r, .925 - y, .004 + s * r) for r, y in ((.003, .02), (.024, .035), (.022, .10), (.003, .13))])
            cuts.append(('arrow', fv, np.array([[0, 1, 2], [0, 2, 3], [0, 2, 1], [0, 3, 2]]), np.zeros((4, 2)) + .5, W(4, ('w_bow_arrow', np.ones(4))), 4))
        parts = []
        for nm, v, f, uv, w, col in cuts:
            f = tri_faces(np.asarray(f))
            n = vertex_normals(v, f if col < 4 else f[:2])                       # feathers have two faces: their normals would cancel out
            parts.append(Part('gear', 'metal_bow', v, n, np.stack([(col + .5 + 0 * uv[:, 0]) / 5, np.clip(uv[:, 1], .02, .98)], 1), f, w))
        return Part.join('bow', 'metal_bow', parts)
    box = (V(-.42, -.03, -.34), V(.42, 1.92, .30))
    bow = bow_parts()
    if CLAY:
        return look(S, box, .0072, [view(12, 6, .95, 21), view(60, 6, .95, 21, .3), view(180, 6, .95, 21, .2), view(18, 1.6, 1.66, 22, .05), view(10, 2.4, 1.25, 22), view(-60, 3, .8, 24, .1)], relief, extra=[bow])

    def paint(P):
        t = P.tag
        k = P.noise(60, 2, 80)
        c, h, r = P.stuff('hessian_230', .30)
        l = luminance(c)
        q = lerp(C(.050, .038, .034), C(.165, .115, .088), np.clip(l * 1.5, 0, 1)[:, None])
        base = (q, .0008 * h, np.full(len(l), .93))
        ci, hi, ri, mi = iron(P, 40, 5)
        lc = lerp(C(.035, .024, .018), C(.105, .068, .045), k[:, None])
        col = mixed(base, ((ci * 1.25, hi, ri), t('iron')), ((lc, .0005 * k, .62 + .2 * k), t('belt')), ((lc * .8, .0005 * k, .60 + .2 * k), t('glove')), ((C(.20, .17, .15) * (.6 + .6 * k)[:, None], .0003 * k, np.full(len(k), .85)), t('shaft')), (soot(P), t('in')))
        c, h, r = col
        # burnt from below and at the seams, grey ash in the folds
        burn = np.clip(smoothstep(.86, .60, P.p[:, 1] + (P.noise(9, 3, 86) - .5) * .28) * t('quilt') + smoothstep(.60, .74, P.noise(6, 3, 87)) * .8 * t('quilt'), 0, 1)
        c = lerp(c, C(.012, .011, .010), (burn * .88)[:, None])
        ash = np.clip(smoothstep(.45, .9, P.up) * .55 + smoothstep(.80, .45, P.ao) * .30, 0, 1) * smoothstep(.36, .60, P.noise(14, 3, 88)) * (1 - t('in', 'fire'))
        c = lerp(c, C(.27, .26, .25), (ash * .6)[:, None])
        r = lerp(r, .95, ash * .7)
        P.metal = np.clip(t('iron') * mi * (1 - ash * .8), 0, 1)
        edge = smoothstep(.10, .5, burn) * smoothstep(.95, .55, burn)
        gap = veins(P.p, 9, .030, 7) * smoothstep(.54, .66, P.noise(4, 2, 89)) * (t('quilt') * .75)
        inner = t('in') * ((P.p[:, 1] > 1.10) & ((np.abs(P.p[:, 0]) < .14)))
        heat = np.clip(np.maximum.reduce([t('fire') * (.60 + .5 * k), inner * .62, gap, edge * veins(P.p, 22, .06, 9) * .5]), 0, 1)
        return c * (1 - .7 * heat)[:, None], h, r, np.repeat(heat[:, None], 3, 1)
    cards = Cards(rig, 5)
    cards.P = []
    for i, (x, y, z, l, w, b) in enumerate(((.10, .72, .19, .40, .17, 'thighL'), (-.11, .70, .19, .34, .16, 'thighR'), (.21, .72, .05, .38, .18, 'thighL'), (-.21, .72, .04, .42, .18, 'thighR'), (.13, .72, -.18, .46, .19, 'thighL'), (-.12, .72, -.18, .40, .19, 'thighR'), (.0, .74, -.21, .48, .18, 'hips'), (.02, 1.40, -.185, .62, .22, 'chest'), (-.10, 1.40, -.170, .50, .16, 'chest'))):
        cards.add((x, y, z), (x * .35, -1, z * .35), l, w, i % 4, [b, 'hips'][::-1] if b == 'thighL' and False else b, (x, .1, z), 4, bow=.04)
    rags = cards.part('rags')
    rags.material = 'cloth_rags'
    pal = np.zeros((8, 40, 3), np.float32)
    for i, c in enumerate(((.050, .028, .018), (.26, .23, .19), (.15, .11, .08), (.34, .20, .12), (.28, .26, .24))):
        pal[:, i * 8:i * 8 + 8] = lin_srgb(C(*c))
    dens = lambda p: 1 + .9 * (p[:, 1] > 1.50) + .25 * ((p[:, 1] > 1.1) & (p[:, 2] > 0))
    prot = lambda v: .55 * ((v[:, 1] > 1.50) & (v[:, 2] > -.02)) + .30 * ((v[:, 1] < .90) & (np.abs(v[:, 0]) > .15) & (v[:, 1] > .70))
    finish(S, OUT, box, (.0080, .0040), 10900, relief, paint, [bow, rags], {'metal_bow': dict(color=pal, roughness=.6, metallic=.0), 'cloth_rags': dict(color=rag_picture(), alphaMode='MASK', alphaCutoff=.45, doubleSided=True, roughness=.95)},
           density=dens, protect=prot, rounds=4, soft=.008, ao_dist=.16, count=170, quality=76, debug=OUT.replace('.glb', ''))


if __name__ == '__main__':
    {'russling': russling, 'steinling': steinling, 'schlackenwaechter': schlackenwaechter, 'aschenschuetze': aschenschuetze}[WHO]()
