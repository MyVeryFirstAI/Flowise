"""Wichtschamane: the sculpture of the Fahlwicht on crooked bones -> pilot/assets/schamane.glb (called by build_wicht.py with the word `schamane`).
Body, rags and eyes hold geometry only and borrow the pictures of wicht.glb (extras `maps`); one atlas of his own (metal_gear_s) carries the mask of
lamp panes, the crown of roots and feathers, bones of birds and deer, the chain of snuffer cones and the staff of charred root with the cold ember.
Its emissive picture (panes, cracks of the root, ember) is what foes.js turns up while he casts."""
import json, math, os, sys
from charlib import *
from foe_gear import Gear, lathe, tube, paint_gear

#             along the bone, across, absolute turn about X (degrees, + = forward)
CROOKED = {'hips': (1.0, .90, 2), 'spine': (1.06, .86, 7), 'chest': (1.10, .92, 13), 'neck': (1.42, .74, 16), 'head': (1.12, 1.10, -3), 'shoulder': (1.06, .92, 6),
           'upperArm': (1.06, .86, 0), 'foreArm': (1.20, .84, 0), 'hand': (1.10, 1.06, 0), 'thigh': (1.02, .90, 0), 'shin': (1.04, .88, 0), 'foot': (1.04, 1.0, 0)}
CLAY = {'glass': (.35, .75, .8), 'pane': (.35, .75, .8), 'wax': (.7, .65, .5), 'brass': (.6, .45, .2), 'bone': (.74, .70, .58), 'root': (.20, .15, .12), 'rope': (.42, .36, .27), 'leather': (.2, .14, .1),
        'feather': (.09, .09, .12), 'ember': (.4, .9, 1.0), 'iron': (.3, .3, .32), 'dark': (.12, .12, .13)}


def build(g):
    B = type('NS', (), g)                                               # everything build_wicht.py has made so far
    rg = np.random.default_rng(41)
    rig, P0 = B.rig, B.P
    R, carry = B.warp(CROOKED, 'rig-wicht_schamane.json')
    i_ = R.names.index('w_snuffhook')
    drop = lambda p: (setattr(p, 'w', np.delete(p.w, i_, 1)), p)[1]
    # own coarser mesh from the same sculpture and layout: half of it lies under rags
    light = [B.body_part('skin', 0, .120 if B.ULTRA else .0465, B.detail), next(p for p in B.skin_parts if p.name == 'sockets')]
    for p in light:
        p.kind, p.morphs = p.name, {}
    skin = [carry(p) for p in light]
    for d_ in (R.J, R.R, R.P, R.parent):
        d_.pop('w_snuffhook')
    R.names.pop(i_)
    J, P = R.J, R.P
    gp = P['handR'] + (B.grip_c - P0['handR']) * 1.06
    R.add_bone_rest('w_bracketstaff', 'handR', gp)
    R.R['w_bracketstaff'] = R.R['handR']
    R._place()
    s2 = drop(Part.join('x', '', skin))
    s2.w = np.pad(s2.w, ((0, 0), (0, len(R.names) - s2.w.shape[1])))
    OUT = Surface(s2.pos, s2.tris)
    grow_w = lambda p: (setattr(p, 'w', np.pad(p.w, ((0, 0), (0, len(R.names) - p.w.shape[1])))), p)[1]
    mv = lambda ps: [grow_w(drop(carry(p))) for p in ps]
    body = mv(light + B.claws)
    eyes = mv([B.parts['eyeL'], B.parts['eyeR']])
    ih = R.names.index('head')
    hv = s2.pos[s2.w[:, ih] > .9]
    hc, top = (hv.max(0) + hv.min(0)) / 2, hv[:, 1].max()
    ec = np.concatenate([e.pos for e in eyes]).mean(0)
    log('head', hc.round(3), 'top', round(float(top), 3), 'eyes', ec.round(3), 'joint', J['head'].round(3))

    # ---- hood: the cowl of the Fahlwicht, drawn out into a bent point; long robe of rags
    hood = mv([B.HOOD])[0]
    up = np.clip((hood.pos[:, 1] - hc[1]) / (top - hc[1]), 0, 1.3)
    k = up ** 1.8
    close = smoothstep(.30, .72, up) * smoothstep(.0, .035, hood.pos[:, 2] - hc[2])               # the slit above the brow closes to a ridge
    hood.pos = hood.pos + np.outer(k, V(.022, .125, -.075)) + np.outer(k * (1 - np.clip(up - .75, 0, 1)), V(0, 0, 0))
    hood.pos[:, 0] = hood.pos[:, 0] * (1 - .97 * close)
    hood.pos[:, 2] += close * .020 * (1 - np.clip(up - .7, 0, 1) * 2)
    ycape = lerp(J['chest'][1], J['neck'][1], .62)
    long_ = np.clip(ycape - hood.pos[:, 1], 0, 1) * smoothstep(.10, -.12, hood.pos[:, 2] - J['chest'][2])
    hood.pos = hood.pos + np.c_[long_ * hood.pos[:, 0] * .5, -long_ * .75, -long_ * .22]                                # a cape that hangs down the back
    hood.nrm = fix_normals(hood)
    # skin nobody sees: the skull under the cowl
    b0 = body[0]
    c_ = b0.pos[b0.tris].mean(1)
    hid = (b0.w[b0.tris][:, :, ih].min(1) > .95) & ((c_[:, 2] < hc[2] + .012) | (c_[:, 1] > hc[1] + .066)) & (c_[:, 1] > hc[1] - .035)
    HS_, cov, push = Surface(hood.pos, hood.tris), np.zeros(len(b0.pos), bool), np.zeros(len(b0.pos))                         # and the shoulders under the cape: they would only poke through
    for i in np.nonzero(b0.pos[:, 1] > J['chest'][1] - .06)[0]:
        n_ = b0.nrm[i]
        cov[i] = all(HS_.bvh.ray_cast(tuple(b0.pos[i] - n_ * .03 + V(x, y, 0)), tuple(n_), .11)[0] is not None for x, y in ((0, 0), (0, -.085), (.05, -.04), (-.05, -.04)))
        hit = HS_.bvh.ray_cast(tuple(b0.pos[i] - n_ * .020), tuple(n_), .045)                      # the rest steps back a little, both sides of a seam alike
        push[i] = np.clip(.0085 - (hit[3] - .020), 0, .014) if hit[0] is not None else 0
    same = np.unique(np.round(b0.pos, 6), axis=0, return_inverse=True)[1].ravel()
    deep = np.zeros(same.max() + 1)
    np.maximum.at(deep, same, push)
    b0.pos = b0.pos - b0.nrm * deep[same][:, None]
    b0.tris = b0.tris[~(hid | (cov[b0.tris].all(1) & (c_[:, 2] < hc[2] - .05)))]
    HS = Surface(hood.pos, hood.tris)
    rags = mv([p for p in B.RAGS if p.name not in ('shawl', 'cord')])
    for p in rags:
        if p.name in ('skirt', 'over'):
            y0 = J['thighL'][1] + .03
            low = np.clip(y0 - p.pos[:, 1], 0, 1)
            p.pos = p.pos + np.c_[low * p.pos[:, 0] * .55, -low * .50, low * (p.pos[:, 2] - J['hips'][2]) * .55]
            p.nrm = fix_normals(p)

    G = Gear(R, 'metal_gear_s')
    head = lambda name, grid, kind, **kw: G.add(name, grid, kind, 'head', rest=False, **kw)

    # ---- mask: nine cracked panes in strips of lead, one of them gone
    mc = V(0, ec[1] - .012, hv[:, 2].max() + .004)                       # middle of the mask
    W, H, bow = .082, .092, .062

    def at(u, v, dz=0.0):                                               # u, v = -1..1 on the bent plate
        return mc + V(u * W * (1 - .10 * max(0, -v)), v * H, -bow * u * u - .018 * v * v + dz + (.012 if v < 0 else 0) * -v)
    us, vs = (-1, -.36, .34, 1), (-1, -.34, .30, 1)
    gone = (2, 1)
    for i in range(3):
        for j in range(3):
            u0, u1, v0, v1 = us[i] + .05, us[i + 1] - .05, vs[j] + .05, vs[j + 1] - .05
            dz = rg.uniform(-.003, .003, 4)
            q = [at(u0, v0, dz[0]), at(u1, v0, dz[1]), at(u1, v1, dz[2]), at(u0, v1, dz[3])]
            if (i, j) == gone:                                          # what is left of it sticks in the lead
                G.shard('left0', at(u0, v0), at(lerp(u0, u1, .7), v0), at(u0 + .05, lerp(v0, v1, .55)), .004, 'glass', 'head', rest=False)
                G.shard('left1', at(u1, v1), at(u1, lerp(v0, v1, .45)), at(lerp(u0, u1, .7), v1 - .03), .004, 'glass', 'head', rest=False)
                continue
            if (i, j) in ((0, 0), (1, 2)):                               # a corner broken out
                q[1 if i == 0 else 3] = lerp(np.mean(q, 0), q[1 if i == 0 else 3], .35)
            c, n = np.mean(q, 0), V(0, 0, 1)
            grid = np.array([[c - n * .0015] * 4, [x - n * .0015 for x in q], [x + n * .0015 for x in q], [c + n * (.0045 + .002 * rg.random())] * 4])
            head(f'pane{i}{j}', grid, 'pane', density=1.5)
    lead = lambda nm, pts, r=.0052: head(nm, tube(np.array(pts), r, 5, up=(0, 0, 1)), 'dark', density=.8)
    for i, u in enumerate(us):
        lead(f'lv{i}', [at(u + rg.uniform(-.03, .03), v, .001) for v in np.linspace(-1.04, 1.04, 5)], .0062 if i in (0, 3) else .0046)
    for i, v in enumerate(vs):
        lead(f'lh{i}', [at(u, v + rg.uniform(-.02, .02), .001) for u in np.linspace(-1.05, 1.05, 6)], .0064 if i in (0, 3) else .0046)
    for i, (u, v) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1), (.34, .30), (-.36, -.34), (-.36, .30), (.34, -.34))):
        head(f'drop{i}', lathe([(.001, -.006), (.0085, -.003), (.0085, .003), (.001, .0065)], 6, at(u, v, .002), (0, 0, 1)), 'dark', density=.6)
    for i, s in enumerate((-1, 1)):                                      # straps that hold it to the cowl
        a_, d = at(s, .62), V(s * .9, .10, -.42)
        o = V(0, a_[1] + .012, hc[2])
        e_ = HS.out(o, norm(d), .3) + norm(d) * .003
        head(f'strap{i}', tube(np.array([a_, lerp(a_, e_, .5) + V(s * .010, .004, .012), e_]), np.array([[.008, .0025]] * 3), 5, up=(0, 1, 0)), 'leather', density=.8)

    # ---- crown: a wreath of roots round the cowl, crooked ends that stand up, feathers behind
    ring = []
    for a in np.linspace(0, 2 * math.pi, 15):
        o, d = V(hc[0] + .003, hc[1] + .082 + .038 * math.cos(a), hc[2] - .004), V(math.sin(a), .12, math.cos(a))
        ring.append(HS.out(o, norm(d), .35) + norm(d) * (.007 + .004 * math.sin(a * 5) + .010 * max(0, math.cos(a)) ** 4))
    ring = np.array(ring)
    ring[-1] = ring[0]
    for _ in range(2):
        ring[1:-1] = ring[1:-1] * .6 + (ring[2:] + ring[:-2]) * .2
        ring[0] = ring[-1] = ring[0] * .6 + (ring[1] + ring[-2]) * .2
    head('wreath', tube(ring, .0115 + .003 * np.sin(np.arange(15) * 2.3), 6, up=(0, 1, 0)), 'root')
    tw = np.array([ring[i] + V(0, .010 * math.sin(i * 1.7), 0) + norm((ring[i] - hc) * [1, 0, 1]) * .007 * math.cos(i * 1.7) for i in range(15)])
    head('wreath2', tube(tw, .0062, 5, up=(0, 1, 0)), 'root', density=.8)
    on_ring = lambda a: np.array([np.interp((a % (2 * math.pi)) / (2 * math.pi) * 14, np.arange(15), ring[:, k]) for k in range(3)])
    for i, (a, L, lean) in enumerate(((.52, .145, .30), (-.50, .20, .34), (1.18, .24, .50), (-1.22, .17, .62), (1.95, .19, .62), (-2.02, .26, .46), (.02, .085, .1))):
        o, d = on_ring(a), V(math.sin(a), 0, math.cos(a))
        s_ = V(math.cos(a), 0, -math.sin(a)) * (.035 if i % 2 else -.035)
        pts = catmull([o - V(0, .014, 0), o + d * .020 * (1 + lean) + V(0, L * .30, 0), o + d * (.030 + lean * L * .5) + V(0, L * .62, 0) + s_, o + d * (.010 + lean * L * .75) + V(0, L, 0) - s_ * .4], 7)
        head(f'root{i}', tube(pts, np.interp(np.linspace(0, 1, 7), [0, .15, .6, 1], [.0105, .0115, .0070, .0012]) * (.8 + L), 5, up=(0, 0, 1)), 'root')
        if L > .16:                                                     # a fork
            b0 = pts[3]
            e0 = b0 + norm(pts[4] - pts[3]) * L * .22 + s_ * -1.5 + V(0, L * .16, 0)
            head(f'fork{i}', tube(np.array([b0, lerp(b0, e0, .5) + V(0, -.006, 0), e0]), [.0062 * (.8 + L), .0045, .0009], 4, up=(0, 0, 1)), 'root', density=.8)

    def feather(name, o, d, up_, L, wd, bone='head', rest=False, curl=.25):
        """Quill with a flat vane: a leaf bent backwards, its edge torn in two places."""
        d = norm(V(*d))
        s_ = norm(np.cross(d, V(*up_)))
        n = np.cross(s_, d)
        rows = []
        for t, w0, w1 in ((0, .06, .06), (.16, .10, .10), (.24, .62, .50), (.48, 1.0, .86), (.62, .98, .62), (.64, .70, .84), (.82, .80, .62), (.95, .34, .30), (1, .03, .03)):
            c = V(*o) + d * L * t - n * curl * L * t * t
            th = .0022 * (1 - .8 * t)
            rows.append([c + s_ * w0 * wd - n * wd * .22 * w0, c + n * th, c - s_ * w1 * wd - n * wd * .22 * w1, c - n * th])
        return G.add(name, np.array(rows), 'feather', bone, rest=rest, density=.95)
    for i, (a, L, el) in enumerate(((2.45, .20, .95), (2.85, .26, 1.1), (3.30, .22, .85), (3.75, .25, 1.0), (4.15, .17, .7))):
        o, d = on_ring(a), V(math.sin(a), 0, math.cos(a))
        feather(f'fea{i}', o + d * .002, d * .62 + V(0, el, 0), d, L, .021 + .004 * (i % 2))

    # ---- raven skull on the brow, bones of birds hanging beside the mask
    o = on_ring(0) + V(0, .014, .016)
    sk = []
    for z, y, rx, ry in ((-.030, .004, .001, .001), (-.026, .004, .014, .012), (-.010, .003, .0195, .0165), (.006, .000, .0165, .0140), (.016, -.003, .0095, .0085), (.034, -.007, .0060, .0058), (.056, -.014, .0036, .0036), (.070, -.022, .0006, .0006)):
        sk.append([o + V(math.cos(x) * rx, y + math.sin(x) * ry, z) for x in np.linspace(0, 2 * math.pi, 8, endpoint=False)])
    head('raven', np.array(sk), 'bone', density=1.3)
    for s in (-1, 1):
        head(f'rsock{s}', lathe([(.001, .0012), (.0058, .0010), (.0062, -.002), (.001, -.004)], 7, o + V(s * .0166, .004, .003), (s, .15, .35)), 'dark', density=.6)

    def longbone(name, a, b, r, bone, rest=False, **kw):
        a, b = V(*a), V(*b)
        pts = np.array([lerp(a, b, t) for t in (0, .05, .14, .26, .76, .90, .97, 1)])
        return G.add(name, tube(pts, np.array([.2, 1.5, 1.35, .68, .66, 1.45, 1.5, .3]) * r, 5), 'bone', bone, rest=rest, **kw)
    for i, (a, L) in enumerate(((1.12, .075), (1.32, .055), (-1.10, .062), (-1.32, .085))):
        o, d = on_ring(a), V(math.sin(a), 0, math.cos(a))
        b0 = o + d * .014 + V(0, -.030, 0)
        head(f'str{i}', tube(np.array([o + d * .010, b0]), .0016, 3), 'rope', density=.6)
        longbone(f'hb{i}', b0, b0 + V(.006 * (-1) ** i, -L, .004), .0052, 'head', density=.9)

    # ---- collar: ribs of a deer on a cord, chain of snuffer cones over the chest
    BODY = Surface(np.concatenate([s2.pos, hood.pos]), np.concatenate([s2.tris, hood.tris + len(s2.pos)]))
    wt = np.concatenate([s2.w, hood.w])
    wat = lambda c: wt[np.argmin(((np.concatenate([s2.pos, hood.pos]) - np.asarray(c)) ** 2).sum(1))]
    cc = lerp(J['chest'], J['neck'], .30)
    neck = []
    for a in np.linspace(-1.55, 1.55, 11):
        d = norm(V(math.sin(a), 0, math.cos(a)))
        neck.append(BODY.out(cc + V(0, -.035 * math.cos(a) + .012, 0), d, .3) + d * .006)
    neck = np.array(neck)
    G.add('cord', tube(neck, .0040, 5, up=(0, 1, 0)), 'rope', 'chest', w=np.repeat(np.array([wat(c) for c in neck]), 5, 0), rest=False)
    for i in range(8):
        t = 1.0 + i * 8 / 7
        c = np.array([np.interp(t, np.arange(11), neck[:, k]) for k in range(3)])
        d, L = norm((c - cc) * [1, 0, 1]), (.055, .078, .092, .105, .098, .090, .074, .050)[i]
        pts = np.array([c + d * .003, c + d * .012 + V(0, -L * .3, 0), c + d * .013 + V(0, -L * .7, 0), c + d * .002 + V(0, -L, 0)])
        G.add(f'rib{i}', tube(pts, np.array([[.0062, .0040], [.0058, .0036], [.0046, .0030], [.0008, .0008]]), 5, up=tuple(d)), 'bone', 'chest', rest=False, w=np.repeat(wat(c)[None], 20, 0), density=.9)
    ch = []
    for t in np.linspace(0, 1, 9):
        a = lerp(-1.05, 1.15, t)
        d = norm(V(math.sin(a), 0, math.cos(a)))
        ch.append(BODY.out(lerp(J['chest'], J['neck'], .06) + V(0, .045 - .075 * math.sin(math.pi * t), 0), d, .3) + d * .012)
    ch = np.array(ch)
    G.add('chain', tube(ch, .0034, 4, up=(0, 1, 0)), 'iron', 'chest', rest=False, w=np.repeat(np.array([wat(c) for c in ch]), 4, 0), density=.8)
    for i, t in enumerate((2, 4, 6)):
        c = ch[t]
        G.add(f'cone{i}', lathe([(.003, 0), (.007, -.006), (.019, -.046), (.021, -.050), (.017, -.049), (.003, -.018)], 8, c + V(0, -.004, .004), (.05 * (i - 1), 1, .12)), 'brass' if i != 1 else 'iron', 'chest', rest=False, w=np.repeat(wat(c)[None], 48, 0))
    # bone rings and feathers at the free forearm
    fa, fd = P['foreArmL'], norm(P['handL'] - P['foreArmL'])
    for i, t in enumerate((.58, .72)):
        c = lerp(P['foreArmL'], P['handL'], t)
        G.add(f'bangle{i}', tube([c + V(math.sin(a) * .027, .004 * math.sin(a * 2 + i), math.cos(a) * .029) for a in np.linspace(0, 2 * math.pi, 9)], .0050, 5, up=(0, 1, 0)), 'bone' if i else 'leather', 'foreArmL')
    c = lerp(P['foreArmL'], P['handL'], .60) + V(.026, 0, -.012)
    for i in range(2):
        feather(f'af{i}', c + V(0, 0, -.012 * i), V(.32, -1, -.25 - .3 * i), V(1, 0, 0), .105 - .02 * i, .014, 'foreArmL', True, .10)

    # ---- staff: a charred root. Its head bends over like the arm of a street lamp and holds the ember in four fingers
    RQ = quat_mat(R.src['weapons']['bracketstaff']['quat'])
    st = lambda name, grid, kind, **kw: G.add(name, np.asarray(grid) @ RQ.T + P['w_bracketstaff'], kind, 'w_bracketstaff', **kw)
    F = V(0, .717, .170)                                                # socket focus of the game
    key = [(.012, -.512, .010), (.004, -.40, -.012), (-.010, -.22, .006), (0, -.04, 0), (0, .06, 0), (.014, .24, -.010), (-.012, .42, -.006), (.006, .60, -.028), (.004, .76, -.040), (0, .885, .010), (0, .930, .085), (-.004, .885, .150), (0, .800, .172)]
    path = catmull(key, 27)
    t = np.linspace(0, 1, 27)
    rad = np.interp(t, [0, .05, .22, .30, .42, .55, .70, .82, 1], [.004, .017, .0145, .0128, .0128, .0175, .0190, .0165, .0085])
    grip = np.exp(-((path[:, 1] - .01) / .09) ** 2)
    sh = tube(path, rad, 8, up=(0, 0, 1))
    nz = np.array([[math.sin(r * 1.9 + c_ * 2.2) * .5 + rg.normal(0, .35) for c_ in range(8)] for r in range(27)])
    ctr = sh.mean(1, keepdims=True)
    sh = ctr + (sh - ctr) * (1 + nz[..., None] * .22 * (1 - .85 * grip[:, None, None]))
    cuts = [0, *(int(np.argmin(np.abs(path[:20, 1] - y))) for y in (.095, .52)), 26]          # three pieces for the atlas, the bindings hide the joints
    for i in range(3):
        st(f'shaft{i}', sh[cuts[i]:cuts[i + 1] + 1], 'root', density=1.0)
    for i in range(4):                                                  # fingers round the ember
        a = i * math.pi / 2 + .6
        d = V(math.cos(a), 0, math.sin(a))
        pts = catmull([F + V(0, .095, 0), F + d * .040 + V(0, .062, 0), F + d * .058 + V(0, .008, 0), F + d * .040 + V(0, -.042, 0), F + d * .016 + V(0, -.062 - .010 * (i % 2), 0)], 7)
        st(f'claw{i}', tube(pts, [.0095, .0088, .0080, .0070, .0058, .0040, .0008], 5, up=(0, 1, 0)), 'root', density=.9)
    for i, (y, a, L) in enumerate(((.47, 2.4, .11), (.66, -2.0, .15), (.30, .6, .06), (-.30, 1.9, .07), (.84, 3.6, .13))):          # side roots
        j = int(np.argmin(np.abs(path[:20, 1] - y)))
        b0, d = path[j], V(math.sin(a), 0, math.cos(a))
        up_ = 1 if y > 0 else -1
        pts = catmull([b0, b0 + d * L * .45 + V(0, up_ * L * .20, 0), b0 + d * L * .55 + V(.012, up_ * L * .62, 0), b0 + d * L * .30 + V(-.006, up_ * L, 0)], 6)
        st(f'side{i}', tube(pts, [.0120, .0095, .0075, .0055, .0035, .0007], 5, up=(0, 0, 1)), 'root', density=.9)
    r_ = np.random.default_rng(5)
    prof = [(.001, -.044), (.021, -.036), (.034, -.018), (.0375, .002), (.032, .022), (.018, .036), (.001, .043)]
    em = lathe(prof, 9, F)
    em[1:-1] = F + (em[1:-1] - F) * (1 + r_.normal(0, .09, em[1:-1].shape[:2])[..., None])
    st('ember', em, 'ember', density=2.0)
    for i, y in enumerate((.50, .075, -.085)):                           # bindings; a crow's feather, bones and a snuffer cone tied below the bend
        o = np.array([np.interp(y, path[:20, 1], path[:20, k]) for k in range(3)])
        st(f'bind{i}', tube(np.array([o, o + V(0, .006, 0), o + V(0, .040, 0), o + V(0, .046, 0)]), np.array([.013, .0205, .0200, .013]) * (1.18 if i == 0 else .92), 8), 'binding')
    o = np.array([np.interp(.52, path[:20, 1], path[:20, k]) for k in range(3)])
    for i, (x, z, L, y) in enumerate(((.024, .010, .085, -.03), (-.020, .018, .070, -.055), (.004, -.026, .095, -.02))):
        b0 = o + V(x, y, z)
        st(f'tie{i}', tube(np.array([o + V(x * .7, .010, z * .7), b0]), .0017, 3), 'rope', density=.6)
        pts = np.array([lerp(b0, b0 + V(x * .35, -L, z * .2), t_) for t_ in (0, .05, .14, .26, .76, .90, .97, 1)])
        st(f'sb{i}', tube(pts, np.array([.2, 1.5, 1.35, .68, .66, 1.45, 1.5, .3]) * .0058, 5), 'bone', density=.9)
    for i in range(3):
        G_ = len(G.parts)
        a = 2.6 + i * .7
        feather(f'sf{i}', RQ @ (o + V(math.sin(a) * .018, .004, math.cos(a) * .018)) + P['w_bracketstaff'], RQ @ V(math.sin(a) * .75, -.75, math.cos(a) * .75), RQ @ V(math.sin(a), .2, math.cos(a)), .15 - .02 * i, .018, 'w_bracketstaff', True, .12)

    n = lambda ps: sum(len(p.tris) for p in ps)
    log('schamane triangles: body', n(body), 'rags', n(rags) + n([hood]), 'gear', n(G.parts), 'eyes', n(eyes), 'ALL', n(body) + n(rags) + n([hood]) + n(G.parts) + n(eyes))
    G.pack(.0035)
    if B.GEO:
        its = [dict(v=q.pos, f=q.tris, nrm=q.nrm, color=c or CLAY.get(q.kind, (.3, .3, .3)), rough=.85) for ps, c in ((body, (.55, .54, .53)), (rags, (.22, .19, .17)), ([hood], (.26, .22, .19)), (eyes, (.3, .7, 1)), (G.parts, None)) for q in ps]
        views = {'front': ([.0, .8, 4.6], [0, .66, 0], 22), 'side': ([4.4, .9, .6], [0, .66, 0], 22), 'back': ([-2.0, 1.1, -4.0], [0, .66, 0], 22), 'face': ([.35, 1.15, 1.75], [0, .98, 0], 22), 'headb': ([-1.1, 1.35, -1.4], [0, .98, 0], 24), 'staff': ([1.9, .8, .9], [-.22, .30, .42], 32)}
        W_ = Image.new('RGB', (1500, 1300))
        for k_, (nm, v_) in enumerate(views.items()):
            render(its, B.TMP + f'sch_{nm}.png', v_, (500, 650), 8)
            W_.paste(Image.open(B.TMP + f'sch_{nm}.png').convert('RGB'), (k_ % 3 * 500, k_ // 3 * 650))
        W_.save(B.TMP + 'schamane.jpg')
        return
    texture_and_write(B, R, G, body, rags, hood, eyes, s2, OUT, F, RQ, hc, top)


def fix_normals(p):
    """Normals after a change of form; both sides of a texture seam agree."""
    _, same = np.unique(np.round(p.pos, 5), axis=0, return_inverse=True)
    same = same.ravel()
    t = p.pos[p.tris]
    fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    if (fn * p.nrm[p.tris].mean(1)).sum() < 0:
        fn = -fn
    acc = np.zeros((same.max() + 1, 3))
    for k in range(3):
        np.add.at(acc, same[p.tris[:, k]], fn)
    return norm(acc[same])


def paints(parts):
    names = np.array([q.name for q in parts])

    def more(kd, s):
        p, q, u, v, mu, mv, ki, n1, n2, n3 = (s[k] for k in ('p', 'q', 'u', 'v', 'mu', 'mv', 'ki', 'n1', 'n2', 'n3'))
        col, h, rough, em, seed = s['col'], s['h'], s['rough'], s['em'], s['seed']
        nm = names[ki]
        m = kd == 'root'                                                 # wood burnt to coal: blocks between fissures along the grain, ash on the ridges, a cold glow deep down
        if m.any():
            along, round_ = mv[m] * 34, np.stack([np.cos(u[m] * 2 * math.pi), np.sin(u[m] * 2 * math.pi)], 1)
            g1 = fbm(np.c_[round_ * 2.6, along * .35 + ki[m] * 3.0].astype(np.float32), 4, seed + 21)
            g2 = fbm(np.c_[round_ * 4.5 + 7, along * 1.7 + ki[m]].astype(np.float32), 3, seed + 22)
            fis = np.clip(1 - np.abs(g1 - .5) * 11, 0, 1) ** 1.5
            cross = np.clip(1 - np.abs(g2 - .5) * 16, 0, 1) * .7
            cut = np.maximum(fis, cross)
            c = np.array([.050, .043, .040]) * (.55 + 1.1 * n2[m])[:, None]
            c = lerp(c, np.array([.150, .100, .068]) * (.6 + .8 * n1[m])[:, None], (smoothstep(.56, .74, n1[m]) * .8)[:, None])         # bark the fire has spared
            c = lerp(c, np.array([.40, .40, .41]), (smoothstep(.55, .85, n2[m] + .3 * n3[m] - .2) * (1 - cut) * .35)[:, None])
            col[m] = c * (1 - .8 * cut)[:, None]
            h[m], rough[m] = -cut * .0030 + (n2[m] - .5) * .0016 + (n3[m] - .5) * .0007, .62 + .3 * n2[m]
            hot = np.zeros(m.sum())
            for k, a, b in (('shaft2', .25, 1.0), ('claw', -.6, .9)):
                w = np.char.startswith(nm[m].astype(str), k)
                hot[w] = smoothstep(a, b, v[m][w])
            e = cut ** 3 * hot * smoothstep(.42, .60, n1[m] + .12 * hot)
            em[m] = e[:, None] * lerp(np.array([.05, .26, .60]), np.array([.55, .85, .95]), smoothstep(.4, 1, e)[:, None])
        m = kd == 'feather'                                              # crow: barbs run out from the quill, a shimmer of blue
        if m.any():
            side = np.abs(np.mod(u[m] * 4 + .0, 2) - 1)                  # 0 at the edge … 1 at the quill
            barb = fbm(np.c_[mv[m] * 420 + side * 26, side * 2.0, ki[m] * 5.0].astype(np.float32), 3, seed + 23)
            c = np.array([.030, .032, .042]) * (.5 + 1.2 * barb)[:, None]
            c = lerp(c, np.array([.055, .085, .130]), (smoothstep(.5, .8, n1[m]) * .5)[:, None])
            q_ = smoothstep(.86, .97, side)
            c = lerp(c, np.array([.34, .30, .24]), (q_ * .8)[:, None])
            c = lerp(c, np.array([.30, .30, .31]), (smoothstep(.60, .85, n2[m]) * .30)[:, None])
            col[m], rough[m], h[m] = c, .46 + .3 * barb, (barb - .5) * .0011 + q_ * .0012
        m = kd == 'ember'
        if m.any():
            f1 = np.clip(1 - np.abs(fbm(q[m] * 46 + 3, 3, seed + 24) - .5) * 9, 0, 1)
            crust = smoothstep(.42, .60, fbm(q[m] * 30, 4, seed + 25))
            e = np.clip((1 - crust) * (.30 + .5 * n2[m]) + f1 ** 1.6 * .95, 0, 1)
            col[m] = np.array([.045, .050, .060]) * (.6 + n2[m])[:, None]
            em[m] = e[:, None] * lerp(np.array([.05, .30, .78]), np.array([.70, .95, 1.0]), smoothstep(.35, .95, e)[:, None])
            h[m], rough[m] = -f1 * .0030 + (n2[m] - .5) * .003, .85
        m = kd == 'pane'                                                 # old lamp glass, sooty and cracked, lit from behind by what looks through it
        if m.any():
            so = smoothstep(.40, .70, n1[m])
            star = np.clip(1 - np.abs(fbm(q[m] * 30 + ki[m][:, None] * 1.7, 2, seed + 26) - .5) * 26, 0, 1)
            edge = smoothstep(.58, .30, v[m])
            col[m] = (lerp(np.array([.17, .27, .28]), np.array([.035, .038, .040]), (so * .8)[:, None]) * (.8 + .5 * n2[m])[:, None]) * (1 - .4 * star)[:, None]
            rough[m], h[m] = .10 + .5 * so, -star * .0012
            base = {'pane01': 1.0, 'pane11': .30, 'pane02': .16, 'pane00': .22, 'pane10': .16}
            w = np.array([base.get(x, .07) for x in names])[ki[m]]
            c0 = np.array([p[nm == x].mean(0) if (nm == x).any() else [0, 0, 0] for x in names])[ki[m]]
            d = np.linalg.norm(p[m] - c0, axis=1)
            e = w * (.30 * (1 - .6 * so) + 1.0 * np.exp(-(d / .012) ** 2) * (w > .9) + .5 * star) * (1 - .6 * edge * 0)
            em[m] = e[:, None] * lerp(np.array([.07, .32, .62]), np.array([.65, .92, 1.0]), smoothstep(.35, 1.1, e)[:, None])
    return more


def texture_and_write(B, R, G, body, rags, hood, eyes, s2, OUT, F, RQ, hc, top):
    ULTRA, S = B.ULTRA, 512 if B.FAST else 1024
    J, P = R.J, R.P
    from_ = {'maps': 'pilot/assets/wicht.glb'}
    dims = {'height': float(top + .10), 'hipsY': float(P['hips'][1]), 'thighY': float(P['thighL'][1]), 'shinY': float(P['shinL'][1]), 'ankleY': float(P['footL'][1]), 'shoulderY': float(P['upperArmL'][1])}
    out = next((x for x in sys.argv[1:] if x.endswith('.glb')), os.path.join(GAME, 'pilot/assets', 'ultra/schamane.glb' if ULTRA else 'schamane.glb'))
    joined = lambda ps: Part.join('x', '', ps)
    if ULTRA:
        write_glb(out, R, [Part.join('m_body', 'leather_ash', body)], {'leather_ash': dict(roughness=.8)})
        return
    a_ = cached(f'schamane_ao{S}', [np.concatenate([q.pos for q in G.parts]), np.concatenate([q.uv for q in G.parts])],
                lambda: {'ao': bake(G.parts, None, S, normal=False, ao_samples=24, ao_dist=.05, occluders=[(s2.pos, s2.tris), (hood.pos, hood.tris)])['ao']})['ao']
    gj = joined(G.parts)
    M = rasterize(gj.uv, gj.tris, S, np.zeros((len(gj.pos), 1)), grow=.3)[1]
    c, n, o, e = paint_gear(G.parts, S, B.fill_ao(a_, M, .15, .95) if hasattr(B, 'fill_ao') else np.clip(np.where(M, a_, 1) * .95 + .12, 0, 1), 91, .7, paints(G.parts))
    half = lambda a, s_: np.asarray(to_img(a).resize((s_, s_), Image.LANCZOS), np.float32) / 255

    R.sockets = []
    sk = lambda n_, bone, pos: R.socket(n_, bone, pos, R.rig_socket_rot(n_))
    R.socket('weaponTip', 'w_bracketstaff', P['w_bracketstaff'] + RQ @ V(0, .937, 0))
    R.socket('focus', 'w_bracketstaff', P['w_bracketstaff'] + RQ @ F)
    sk('handR', 'handR', P['w_bracketstaff'])
    sk('handL', 'handL', P['handL'] + (P['w_bracketstaff'] - P['handR']) * [-1, 1, 1])
    rc = lambda q: R.to_rest('chest', q)
    sk('chest', 'chest', rc(OUT.out(J['chest'] + V(0, .02, 0), V(0, 0, 1)) + V(0, 0, .02)))
    sk('back', 'chest', rc(OUT.out(J['chest'] + V(0, .04, 0), V(0, 0, -1)) - V(0, 0, .02)))
    R.socket('head', 'head', R.to_rest('head', hc * [1, 0, 1] + V(0, top + .14, 0)))
    for s, x in (('L', 1), ('R', -1)):
        sk('arm' + s, 'foreArm' + s, P['foreArm' + s] + V(x * .03, -.08, 0))
        sk('hip' + s, 'hips', P['hips'] + V(x * .08, 0, 0))
    R.socket('lantern', 'lanternPivot', P['lanternPivot'] + V(0, -.05, 0))
    mesh = [Part.join('m_body', 'leather_ash', body), Part.join('m_rags', 'cloth_rags', rags + [hood]), Part.join('m_gear', 'metal_gear_s', G.parts), Part.join('m_eyes', 'glow_eyes', eyes)]
    MAT = {'leather_ash': dict(metallic=0, roughness=1, emissiveFactor=[1, 1, 1], emissiveStrength=2.1, extras={**from_, 'metres': B.uv_metres(B.skin_parts[0]), 'ultra': 'pilot/assets/ultra/schamane.glb', 'varied': True}),
           'cloth_rags': dict(factor=[.46, .48, .54, 1], metallic=0, roughness=1, alphaMode='MASK', alphaCutoff=.5, doubleSided=True, extras={**from_, 'metres': B.uv_metres(next(p for p in B.RAGS if p.name == 'shawl'))}),
           'metal_gear_s': dict(color=c, normal=n, orm=half(o, S // 2), emissive=half(e, S), emissiveFactor=[1, 1, 1], emissiveStrength=2.0, quality=87, normalQuality=84, extras={'metres': B.uv_metres(gj), 'spell': True}),
           'glow_eyes': dict(emissiveFactor=[1, 1, 1], emissiveStrength=2.2, roughness=.12, metallic=0, extras=from_)}
    write_glb(out, R, mesh, MAT, extras={'dims': dims})
    save_img(np.concatenate([c, n, e], 1), B.TMP + 'tex_schamane.jpg')
