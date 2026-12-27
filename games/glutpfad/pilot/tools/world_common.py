# Shared helpers of the world build scripts: numpy glTF reader, small geometry tools, Blender scene set-up.
import json, os, tempfile
import numpy as np

CC0 = os.environ.get('CC0_DIR', 'quellen/polyhaven/')
WORK = os.environ.get('WORLD_WORK', os.path.join(tempfile.gettempdir(), 'glutpfad-world') + os.sep)
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'assets', 'world') + os.sep
RAW = OUT                                # finished files go straight to the assets directory

NATURE = 'polyhaven-models-nature/'
NATURE2 = 'polyhaven-models-nature-2/'
NATURE5 = 'polyhaven-models-nature-5/'
STORE = 'polyhaven-models-containers-and-storage/'

COMP = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
NUM = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read_gltf(rel):
    """Primitives of a scanned model in metres, Y up: [{node, mat, pos, nor, uv (v down), tri, tex}]."""
    path = CC0 + rel
    g = json.load(open(path))
    base = os.path.dirname(path)
    bufs = [np.fromfile(os.path.join(base, b['uri']), dtype='u1') for b in g['buffers']]

    def acc(i):
        a = g['accessors'][i]
        bv = g['bufferViews'][a['bufferView']]
        n, t = NUM[a['type']], np.dtype(COMP[a['componentType']])
        at = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = bv.get('byteStride', 0) or n * t.itemsize
        raw = bufs[bv['buffer']][at:at + stride * (a['count'] - 1) + n * t.itemsize]
        if stride == n * t.itemsize:
            return raw.view(t).reshape(-1, n).copy()
        idx = np.arange(a['count'])[:, None] * stride + np.arange(n * t.itemsize)[None]
        return raw[idx].copy().view(t).reshape(-1, n)

    out = []
    for nd in g['nodes']:
        if 'mesh' not in nd:
            continue
        T = np.array(nd.get('translation', [0, 0, 0]), float)
        S = np.array(nd.get('scale', [1, 1, 1]), float)
        q = np.array(nd.get('rotation', [0, 0, 0, 1]), float)
        x, y, z, w = q
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                      [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        for p in g['meshes'][nd['mesh']]['primitives']:
            m = g['materials'][p['material']]
            tex = {}
            pbr = m.get('pbrMetallicRoughness', {})
            for k, t in (('diff', pbr.get('baseColorTexture')), ('nor', m.get('normalTexture')), ('arm', pbr.get('metallicRoughnessTexture'))):
                if t:
                    tex[k] = os.path.join(base, g['images'][g['textures'][t['index']]['source']]['uri'])
            a = p['attributes']
            out.append(dict(node=nd['name'], mat=m['name'], T=T, pos=(acc(a['POSITION']) * S) @ R.T, nor=acc(a['NORMAL']) @ R.T,
                            uv=(acc(a['TEXCOORD_0']) if 'TEXCOORD_0' in a else np.zeros((g['accessors'][a['POSITION']]['count'], 2))).astype('f4'), tri=acc(p['indices']).reshape(-1, 3).astype('i8'), tex=tex))
    return out


def components(tri, n):
    """Connected component label per vertex."""
    lab = np.arange(n)
    while True:
        m = lab[tri].min(1)
        new = lab.copy()
        np.minimum.at(new, tri.ravel(), np.repeat(m, 3))
        new = new[new]
        if (new == lab).all():
            break
        lab = new
    return np.unique(lab, return_inverse=True)[1]


def subset(pr, mask):
    """Primitive reduced to the triangles in `mask`."""
    t = pr['tri'][mask]
    u, inv = np.unique(t, return_inverse=True)
    return dict(pr, pos=pr['pos'][u], nor=pr['nor'][u], uv=pr['uv'][u], tri=inv.reshape(-1, 3))


def kmeans(P, W, k, rng, it=14):
    C = P[rng.choice(len(P), k, replace=len(P) < k, p=W / W.sum())].copy()
    lab = None
    for _ in range(it):
        d = np.full(len(P), 1e9)
        lab = np.zeros(len(P), int)
        for s in range(0, k, 64):
            D = ((P[:, None] - C[None, s:s + 64]) ** 2).sum(2)
            j = D.argmin(1)
            v = D[np.arange(len(P)), j]
            b = v < d
            d[b] = v[b]
            lab[b] = j[b] + s
        w = np.bincount(lab, W, k)
        for a in range(3):
            C[:, a] = np.where(w > 0, np.bincount(lab, W * P[:, a], k) / np.maximum(w, 1e-9), C[:, a])
    return lab, C


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# ------------------------------------------------------------------ Blender

def bl_scene(w, h, spp):
    import bpy
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = spp
    s.cycles.use_denoising = False
    s.cycles.use_adaptive_sampling = False
    s.render.threads_mode = 'FIXED'
    s.render.threads = 3
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.film_transparent = True
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.render.image_settings.color_depth = '16'
    s.render.filter_size = 1.0
    s.cycles.transparent_max_bounces = 48
    s.cycles.max_bounces = 1
    return s


def bl_mesh(name, pr):
    """Blender object from a Y-up primitive (coordinates are kept as they are, only the camera knows what is up)."""
    import bpy
    me = bpy.data.meshes.new(name)
    n, t = len(pr['pos']), pr['tri']
    me.vertices.add(n)
    me.vertices.foreach_set('co', pr['pos'].astype('f4').ravel())
    me.loops.add(len(t) * 3)
    me.loops.foreach_set('vertex_index', t.astype('i4').ravel())
    me.polygons.add(len(t))
    me.polygons.foreach_set('loop_start', np.arange(0, len(t) * 3, 3, dtype='i4'))
    if pr.get('uv') is not None:
        uv = pr['uv'][t.ravel()].astype('f4').copy()
        uv[:, 1] = 1 - uv[:, 1]
        me.uv_layers.new(name='uv').data.foreach_set('uv', uv.ravel())
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth', np.ones(len(t), bool))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def bake_mat(diff, mode, key=0.0, gain=1.0, ao_dist=0.5):
    """Emission material that shows albedo / world normal / ambient occlusion; `key` cuts out a black background."""
    import bpy
    m = bpy.data.materials.new('m')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out, e = nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new('ShaderNodeEmission')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(diff, check_existing=True)
    if mode == 'albedo':
        nt.links.new(tex.outputs[0], e.inputs[0])
        e.inputs[1].default_value = gain
    elif mode == 'normal':
        g = nt.nodes.new('ShaderNodeNewGeometry')
        v = nt.nodes.new('ShaderNodeVectorMath')
        v.operation = 'MULTIPLY_ADD'
        v.inputs[1].default_value = (.5, .5, .5)
        v.inputs[2].default_value = (.5, .5, .5)
        nt.links.new(g.outputs['Normal'], v.inputs[0])
        nt.links.new(v.outputs[0], e.inputs[0])
    else:
        a = nt.nodes.new('ShaderNodeAmbientOcclusion')
        a.samples = 4
        a.inputs['Distance'].default_value = ao_dist
        nt.links.new(a.outputs['AO'], e.inputs[0])
    if key:
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        mx = nt.nodes.new('ShaderNodeMath')
        mx.operation = 'GREATER_THAN'
        mx.inputs[1].default_value = key
        nt.links.new(tex.outputs[0], sep.inputs[0])
        nt.links.new(sep.outputs[1], mx.inputs[0])
        tr, mix = nt.nodes.new('ShaderNodeBsdfTransparent'), nt.nodes.new('ShaderNodeMixShader')
        nt.links.new(mx.outputs[0], mix.inputs[0])
        nt.links.new(tr.outputs[0], mix.inputs[1])
        nt.links.new(e.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs[0])
    else:
        nt.links.new(e.outputs[0], out.inputs[0])
    return m


def shoot(prims, mode, center, right, up, w, h, px, spp=12, key=0.0, ao_dist=0.5, depth=6.0):
    """Orthographic picture of primitives. Returns float RGBA (display values), alpha 0..1. Camera looks along right × up reversed."""
    import bpy
    from mathutils import Matrix, Vector
    from PIL import Image  # noqa
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ph = int(round(px * h / w))
    s = bl_scene(px, ph, spp)
    s.view_settings.view_transform = 'Standard' if mode == 'albedo' else 'Raw'
    s.world = bpy.data.worlds.new('w')
    s.world.light_settings.distance = ao_dist
    for i, p in enumerate(prims):
        o = bl_mesh(f'o{i}', p)
        o.data.materials.append(bake_mat(p['tex']['diff'], mode, key if key and p.get('keyed', True) else 0.0, ao_dist=ao_dist))
    r, u = np.array(right, float), np.array(up, float)
    f = np.cross(r, u)                   # towards the viewer
    c = bpy.data.cameras.new('c')
    c.type = 'ORTHO'
    c.ortho_scale = max(w, h)
    c.clip_start, c.clip_end = 0.001, depth * 2
    co = bpy.data.objects.new('c', c)
    e = np.array(center, float) + f * depth
    co.matrix_world = Matrix(((r[0], u[0], f[0], e[0]), (r[1], u[1], f[1], e[1]), (r[2], u[2], f[2], e[2]), (0, 0, 0, 1)))
    s.collection.objects.link(co)
    s.camera = co
    f_out = WORK + f'_shot{os.getpid()}.png'
    s.render.filepath = f_out
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(f_out)    # PIL cannot read 16 bit colour
    img.colorspace_settings.name = 'Raw' if 'Raw' in [i.identifier for i in img.colorspace_settings.bl_rna.properties['name'].enum_items] else 'Non-Color'
    img.alpha_mode = 'CHANNEL_PACKED'
    a = np.empty(px * ph * 4, 'f4')
    img.pixels.foreach_get(a)
    return a.reshape(ph, px, 4)[::-1].copy()


def down(a, k):
    """Alpha-weighted box filter by k."""
    h, w = a.shape[0] // k, a.shape[1] // k
    b = a[:h * k, :w * k].reshape(h, k, w, k, a.shape[2])
    al = b[..., 3:4]
    s = al.sum((1, 3))
    rgb = (b[..., :3] * al).sum((1, 3)) / np.maximum(s, 1e-6)
    return np.concatenate([rgb, s / (k * k)], 2)


def dilate(rgba, n=48):
    """Spread the colour of covered pixels into empty ones, so filtering never pulls in black."""
    c, a = rgba[..., :3].copy(), rgba[..., 3]
    ok = a > 0.35
    fill = np.median(c[ok], 0) if ok.any() else np.array([.3, .3, .2])
    c[~ok] = 0
    w = ok.astype(float)
    for _ in range(n):
        need = w <= 0
        if not need.any():
            break
        sc, sw = np.zeros_like(c), np.zeros_like(w)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            sc += np.roll(c * w[..., None], (dy, dx), (0, 1))
            sw += np.roll(w, (dy, dx), (0, 1))
        hit = need & (sw > 0)
        c[hit] = (sc[hit] / sw[hit][:, None])
        w[hit] = 1
    c[w <= 0] = fill
    return np.concatenate([c, rgba[..., 3:]], 2)
