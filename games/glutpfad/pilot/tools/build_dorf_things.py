"""Veit's felt hat and his wick scissors -> pilot/assets/things.glb. Called by build_dorf.py things [tex] [out.glb].
Two plain meshes, `hat` (origin: middle of the inner rim, front +Z) and `scissors` (origin: the grip, blades +Y), one picture for both; no skeleton.
pilot/src/things.js puts them on hands and heads. No Blender needed: the hat is a turned profile that forty years have bent out of shape."""
import json, struct, sys
from charlib import *

rng = np.random.default_rng(5)
SIZE = 1024
parts = []                                       # (mesh, kind, P grid, uv grid, flip)


def sheet_of(P, box, wrap):
    """Grid -> vertices with a seam, uv inside box = (x, y, w, h)."""
    if wrap:
        P = np.concatenate([P, P[:, :1]], 1)
    r, c = P.shape[:2]
    x, y, w, h = box
    way = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))]        # rows by their true distance, so nothing is stretched
    u, v = np.meshgrid(x + w * np.linspace(0, 1, c), y + h * way / way[-1])
    return P, np.stack([u, v], -1)


def add(mesh, kind, P, box, wrap=False, out=None):
    G, uv = sheet_of(P, box, wrap)
    r, c = G.shape[:2]
    f = tri_faces(grid_faces(c, r))
    n = vertex_normals(G.reshape(-1, 3), f)
    if out is not None and (n * out.reshape(-1, 3)).sum() < 0:
        f, n = f[:, ::-1], -n
    n = n.reshape(r, c, 3)
    if wrap:
        n[:, 0] = n[:, -1] = norm(n[:, 0] + n[:, -1])
    keep = np.linalg.norm(np.cross(G.reshape(-1, 3)[f[:, 1]] - G.reshape(-1, 3)[f[:, 0]], G.reshape(-1, 3)[f[:, 2]] - G.reshape(-1, 3)[f[:, 0]]), axis=1) > 1e-9
    parts.append((mesh, kind, G.reshape(-1, 3), n.reshape(-1, 3), uv.reshape(-1, 2), f[keep]))


# ---- the hat ---------------------------------------------------------------------------------------------------------------------------------
NA = 52
AN = np.linspace(0, 2 * math.pi, NA, endpoint=False)          # 0 = front
OVAL = np.array([.100, .118])                    # half axes of the opening: a large head, larger than Veit's


def ring(k, y, wob=0.0):
    """One ring: k = size against the opening."""
    a = AN
    p = np.stack([np.sin(a) * OVAL[0] * k, np.full(NA, float(y)), np.cos(a) * OVAL[1] * k], 1)
    return p


def bend(P, brim):
    """What time has done to it: brim: 0 crown .. 1 outer edge."""
    a = np.arctan2(P[..., 0], P[..., 2])
    up = brim ** 1.4
    P = P.copy()
    P[..., 1] += up * (-.026 * np.cos(a) - .010 + .016 * np.cos(2 * a + .3) * -1 + .009 * np.sin(3 * a + .8) + .004 * np.sin(5 * a + 2))      # hangs in front, waves
    n = fbm(P.reshape(-1, 3) * 7, 3, 2).reshape(P.shape[:-1]) - .5                                    # long bends only: a finer noise made corners in the outline of the brim
    P += norm(P * [1, .4, 1]) * (n * .009)[..., None]
    return P


outer = [(1.0, 0.004, 0), (1.01, .028, 0), (1.0, .055, 0), (.965, .085, 0), (.90, .108, 0), (.76, .124, 0), (.55, .124, 0), (.30, .112, 0), (.06, .106, 0)]      # crown, pressed in on top
brim = [(1.05, -.001, .02), (1.25, .000, .2), (1.55, .002, .5), (1.85, .003, .78), (2.08, .001, .97), (2.12, -.003, 1.0)]
rows = [ring(k, y) for k, y, _ in reversed(outer)] + [ring(k, y) for k, y, _ in brim]
lev = np.array([b for *_, b in reversed(outer)] + [b for *_, b in brim])[:, None] * np.ones(NA)
top = np.array(rows)
nc = len(outer)
c_ = top[:nc]                                    # the crease along the crown and the two dents where he took it off every evening
a_, y_ = np.arctan2(c_[..., 0], c_[..., 2]), smoothstep(.070, .118, c_[..., 1])
c_[..., 1] -= y_ * .024 * np.exp(-(c_[..., 0] / .034) ** 2)
for sd in (1, -1):
    d = np.exp(-(((c_[..., 0] - sd * .064) / .034) ** 2 + ((c_[..., 2] - .080) / .042) ** 2 + ((c_[..., 1] - .098) / .038) ** 2))
    c_ += (np.array([-sd * .020, -.004, -.013]) * d[..., None])
top[:nc] = c_
top = bend(top, lev)
under = np.array([ring(.80, .066)] + [ring(.93, .036)] + [ring(.97, .004)] + [ring(k - .01, y - .0045) for k, y, _ in brim[1:-1]] + [ring(2.12, -.003)])
lu = np.array([0, 0, .02] + [b for *_, b in brim[1:-1]] + [1.0])[:, None] * np.ones(NA)
under = bend(under, lu)
under[-1] = top[-1]
out_top = norm(np.where((lev < .02)[..., None], top - np.array([0, .03, 0]), np.array([0, 1.0, 0])))
seam = lambda q: np.concatenate([q, q[:, :1]], 1)
add('hat', 'felt', top, (0, 0, 1, .50), True, seam(out_top))
add('hat', 'under', under, (0, .51, 1, .22), True, seam(np.where((lu < .021)[..., None], -norm(under * [1, 0, 1]), np.array([0, -1.0, 0]))))
lid = np.array([ring(.80, .066), ring(.5, .072), ring(.04, .074)])         # well inside the dents
add('hat', 'under', bend(lid, np.zeros(lid.shape[:2])), (0, .505, 1, .02), True, seam(np.tile(np.array([0, -1.0, 0]), (*lid.shape[:2], 1))))
band = np.array([ring(1.030, .006), ring(1.045, .010), ring(1.045, .027), ring(1.022, .031)])
add('hat', 'band', bend(band, np.zeros(band.shape[:2])), (0, .74, 1, .055), True, seam(norm(band * [1, 0, 1])))


def tube(path, r, sides, squash=1.0, up=(0, 1, 0)):
    p = np.array(path, float)
    t = norm(np.gradient(p, axis=0))
    r = np.broadcast_to(np.asarray(r, float), (len(p),))
    s = norm(np.cross(t, np.asarray(up, float)))
    o = np.cross(s, t)
    an = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    G = np.array([[p[i] + (s[i] * math.cos(x) + o[i] * math.sin(x) * squash) * r[i] for x in an] for i in range(len(p))])
    return G, np.array([[s[i] * math.cos(x) + o[i] * math.sin(x) for x in an] for i in range(len(p))])


# a spare wick, pushed behind the band
a0 = .62
base_ = np.array([math.sin(a0) * OVAL[0] * 1.075, .004, math.cos(a0) * OVAL[1] * 1.075])
side_ = np.array([math.cos(a0), 0, -math.sin(a0)])
wick = [base_ + side_ * x + np.array([math.sin(a0), 0, math.cos(a0)]) * z + np.array([0, y, 0]) for x, y, z in ((.006, -.004, 0), (0, .014, .002), (-.008, .036, .003), (-.020, .060, .007), (-.038, .078, .013), (-.056, .084, .017))]
G, N_ = tube(wick, [.0052, .0052, .0054, .0056, .0058, .0040], 6)
add('hat', 'wick', G, (0, .81, .30, .05), True, seam(N_))

# ---- the wick scissors: two blades, a small box on one of them that catches the burnt end --------------------------------------------------------
for sd in (1, -1):
    # eye of the grip
    an = np.linspace(0, 2 * math.pi, 11)
    c = np.array([sd * .021, -.052, 0])
    pts = [c + np.array([math.sin(x) * .0165, -math.cos(x) * .0225, 0]) for x in an]
    G, N_ = tube(pts, .0030, 5, up=(0, 0, 1))
    add('scissors', 'iron', G, (0, .87, .24, .05), True, seam(N_))
    leg = [np.array([sd * .017, -.032, 0]), np.array([sd * .008, -.014, sd * .001]), np.array([0, .004, sd * .0016]), np.array([-sd * .0045, .040, sd * .0014]), np.array([-sd * .0050, .078, sd * .0010]), np.array([-sd * .0010, .108, sd * .0006])]
    G, N_ = tube(leg, [.0034, .0042, .0062, .0068, .0056, .0012], 6, .34, up=(0, 0, 1))
    add('scissors', 'iron', G, (.25, .87, .40, .05), True, seam(N_))
G, N_ = tube([[0, .004, -.0052], [0, .004, .0052]], [.0040, .0040], 7)
add('scissors', 'brass', G, (.66, .87, .1, .05), True, seam(N_))
x0, x1, y0, y1, z0, z1 = -.004, .012, .046, .082, .0024, .0125          # the little box
q = lambda *p: np.array(p, float).reshape(2, 2, 3)
for P_, o in ((q((x0, y0, z1), (x1, y0, z1), (x0, y1, z1), (x1, y1, z1)), (0, 0, 1)), (q((x0, y0, z0), (x0, y0, z1), (x0, y1, z0), (x0, y1, z1)), (-1, 0, 0)), (q((x1, y0, z0), (x1, y0, z1), (x1, y1, z0), (x1, y1, z1)), (1, 0, 0)),
              (q((x0, y0, z0), (x1, y0, z0), (x0, y0, z1), (x1, y0, z1)), (0, -1, 0)), (q((x0, y1, z0), (x1, y1, z0), (x0, y1, z1), (x1, y1, z1)), (0, 1, 0)), (q((x0, y0, z0), (x1, y0, z0), (x0, y1, z0), (x1, y1, z0)), (0, 0, -1))):
    add('scissors', 'brass', P_, (.78, .87, .1, .05), out=np.tile(np.array(o, float), (4, 1)))

# ---- the picture -----------------------------------------------------------------------------------------------------------------------------------
yy, xx = np.meshgrid((np.arange(SIZE) + .5) / SIZE, (np.arange(SIZE) + .5) / SIZE, indexing='ij')
col, h, rough, metal = np.zeros((SIZE, SIZE, 3), np.float32) + .1, np.zeros((SIZE, SIZE), np.float32), np.full((SIZE, SIZE), .9, np.float32), np.zeros((SIZE, SIZE), np.float32)
pos, mask, kind_at = np.zeros((SIZE, SIZE, 3), np.float32), np.zeros((SIZE, SIZE), bool), np.full((SIZE, SIZE), '', '<U6')
for m_, k, v, n, uv, f in parts:
    if k in ('brass',) and len(v) == 4 and mask[int(.89 * SIZE), int(.8 * SIZE)]:
        continue
    im, ms = rasterize(uv, f, SIZE, v, grow=1.5)
    pos[ms], kind_at[ms], mask[ms] = im[ms], k, True
q = pos.reshape(-1, 3).astype(float)
N = lambda f, o=3, s=0: fbm(q * f, o, s).reshape(SIZE, SIZE)
n1, n2, n3, n4 = N(22, 4, 1), N(110, 3, 2), N(420, 2, 3), N(9, 3, 4)
felt = np.isin(kind_at, ('felt', 'under'))
rad = np.hypot(pos[..., 0] / OVAL[0], pos[..., 2] / OVAL[1])
c = np.array([.250, .180, .118]) * (1 + (n1 - .5) * .55 + (n2 - .5) * .35 + (n3 - .5) * .45)[..., None]      # brown felt, bleached and greasy in turn
sun = smoothstep(.04, .12, pos[..., 1]) * .5 + smoothstep(1.3, 2.1, rad) * .35
c = lerp(c, np.array([.390, .305, .215]) * (1 + (n3 - .5) * .4)[..., None], np.clip(sun * smoothstep(.3, .7, n1) * 1.3, 0, 1)[..., None])
c = c * (1 - .45 * np.exp(-((rad - 1.06) / .10) ** 2) * (pos[..., 1] < .05))[..., None]                       # sweat above the band and at the root of the brim
grip = np.exp(-(((np.abs(pos[..., 0]) - .060) / .024) ** 2 + ((pos[..., 2] - .075) / .034) ** 2)) * (pos[..., 1] > .06)
c = c * (1 - .40 * grip)[..., None]                                                                            # shiny from two fingers and a thumb
edge = smoothstep(2.02, 2.12, rad)
c = lerp(c, np.array([.43, .345, .25]), (edge * smoothstep(.3, .6, n2) * .7)[..., None])
spark = smoothstep(.850, .865, N(125, 2, 9))
c = lerp(c, np.array([.045, .034, .028]), (spark * .9)[..., None])
ash = (kind_at == 'felt') * (smoothstep(.42, .85, N(24, 4, 12)) * .20 + smoothstep(.60, .85, N(260, 2, 13)) * .10)
c = lerp(c, np.array([.42, .39, .35]), ash[..., None])
c = np.where((kind_at == 'under')[..., None], c * .72, c)
col = np.where(felt[..., None], c, col)
h += felt * ((n3 - .5) * .0010 + (n2 - .5) * .0016 - spark * .001)
rough = np.where(felt, np.clip(.94 - .25 * grip - .1 * edge, 0, 1), rough)
bd = kind_at == 'band'
L_ = Textile('brown_leather', .2)
u_, v_ = xx * .72, (yy - .74) / .055 * .034
d, nl, _ = L_.at(u_, v_, (.150, .088, .052), 1.2)
e = np.minimum(v_, .034 - v_)
st = np.exp(-((e - .0050) / .0010) ** 2) * (np.mod(u_ / .0085, 1) < .6)
d = lerp(d * (1 + (n1 - .5) * .5)[..., None], np.array([.40, .29, .18]), (np.exp(-(e / .003) ** 2) * n1 * .8)[..., None])
d = lerp(d, np.array([.48, .39, .26]), (st * .8)[..., None])
col, rough = np.where(bd[..., None], d, col), np.where(bd, .58 + (n2 - .5) * .3, rough)
h += bd * (.0006 * st)
wk = kind_at == 'wick'
along = xx / .30
tw = np.abs(np.sin((yy / .05 * 2 + along * 14) * math.pi))
w_ = np.array([.66, .59, .455]) * (.55 + .5 * tw + (n3 - .5) * .3)[..., None]
w_ = lerp(w_, np.array([.05, .04, .035]), smoothstep(.80, .97, along)[..., None])
col, h = np.where(wk[..., None], w_, col), h + wk * tw * .0008
fe, br = kind_at == 'iron', kind_at == 'brass'
rust = smoothstep(.48, .72, N(130, 4, 21))
iron = lerp(np.array([.34, .325, .31]) * (1 + (n3 - .5) * .4)[..., None], np.array([.135, .085, .060]), (rust * .75)[..., None])
iron = lerp(iron, np.array([.035, .030, .028]), (smoothstep(.070, .105, pos[..., 1]) * .75)[..., None])      # soot of the wicks
bras = lerp(np.array([.60, .43, .20]) * (1 + (n3 - .5) * .3)[..., None], np.array([.15, .10, .055]), (rust * .7)[..., None])
col = np.where(fe[..., None], iron, np.where(br[..., None], bras, col))
rough = np.where(fe | br, np.clip(.42 + rust * .3 + (n3 - .5) * .2, 0, 1), rough)
metal = np.where(fe | br, 1 - .8 * rust * .75, 0)
nor = height_to_normal(h, .75 / SIZE, .8)
nor = np.where(bd[..., None], blend_normals(nor, nl, .8), nor)
nor[~mask] = (.5, .5, 1)
col = np.clip(push_pull(np.clip(col, 0, 1), mask), 0, 1)
ao = np.where(kind_at == 'under', lerp(.35, .95, smoothstep(1.0, 1.9, rad)), 1.0) * np.where(felt & (kind_at == 'felt'), 1 - .35 * np.exp(-((rad - 1.06) / .07) ** 2) * (pos[..., 1] < .03), 1)
orm = np.clip(np.stack([ao, rough, metal], -1), 0, 1).astype(np.float32)
half = lambda a_, k=2: a_.reshape(SIZE // k, k, SIZE // k, k, 3).mean((1, 3))
if 'tex' in sys.argv:
    save_img(col, TMP + 'tex_things.jpg')

# ---- the file -----------------------------------------------------------------------------------------------------------------------------------------
blob, views, acc = bytearray(), [], []


def view(data, target=None):
    while len(blob) % 4:
        blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), **({'target': target} if target else {})})
    blob.extend(data)
    return len(views) - 1


def accessor(a, ct, kd, target, **kw):
    acc.append({'bufferView': view(a.tobytes(), target), 'componentType': ct, 'count': len(a), 'type': kd, **kw})
    return len(acc) - 1


meshes, nodes = [], []
for name in ('hat', 'scissors'):
    ps = [p for p in parts if p[0] == name]
    off = np.cumsum([0] + [len(p[2]) for p in ps])
    v, n, uv, f = (np.concatenate(x) for x in ([p[2] for p in ps], [p[3] for p in ps], [p[4] for p in ps], [p[5] + o for p, o in zip(ps, off)]))
    v = v.astype(np.float32)
    at = {'POSITION': accessor(v, 5126, 'VEC3', 34962, min=v.min(0).tolist(), max=v.max(0).tolist()), 'NORMAL': accessor(norm(n).astype(np.float32), 5126, 'VEC3', 34962), 'TEXCOORD_0': accessor(uv.astype(np.float32), 5126, 'VEC2', 34962)}
    meshes.append({'name': name, 'primitives': [{'attributes': at, 'indices': accessor(f.astype(np.uint16).ravel(), 5123, 'SCALAR', 34963), 'material': 0}]})
    nodes.append({'name': name, 'mesh': len(meshes) - 1})
    print(name, len(f), 'triangles', 'size', (v.max(0) - v.min(0)).round(3))
ims = []
for a_, q_ in ((col, 82), (half(nor), 78), (half(orm), 74)):
    b_, mime = encode(a_, 'webp', q_)
    ims.append({'bufferView': view(b_), 'mimeType': mime})
js = {'asset': {'version': '2.0', 'generator': 'build_dorf_things.py'}, 'scene': 0, 'scenes': [{'nodes': [0, 1]}], 'nodes': nodes, 'meshes': meshes,
      'materials': [{'name': 'things', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 2}, 'metallicFactor': 1, 'roughnessFactor': 1}, 'normalTexture': {'index': 1}, 'occlusionTexture': {'index': 2}}],
      'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(3)], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
      'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'], 'images': ims, 'bufferViews': views, 'accessors': acc}
while len(blob) % 4:
    blob.append(0)
js['buffers'] = [{'byteLength': len(blob)}]
jb = json.dumps(js, separators=(',', ':')).encode()
jb += b' ' * (-len(jb) % 4)
data = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(jb) + 8 + len(blob)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
with open(OUT + '.part', 'wb') as fh:
    fh.write(data)
os.replace(OUT + '.part', OUT)
print(OUT, len(data))
