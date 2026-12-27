# Cliffs, outcrops and boulders from scans: cut into pieces, reduced to three levels of detail, graded to one kind of stone.
#   python -I world_rocks.py [textures] [models]      textures → r0…r3 (1k in world/, 2k in ultra/); models → rocks.npz for world_models.py
import os, sys, pickle
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from world_common import *
from world_mesh import *
from world_mesh import noise as noise3
from world_tex import grade, soft, u8, LUM

ULTRA = os.path.join(HERE, '..', 'assets', 'ultra') + os.sep
CLIFF, FACE1, FACE2, BOULD = range(4)                      # layers of the rock pictures
SRC = [(NATURE + 'coastal_cliff_02', .150, .55, (.97, 1.0, 1.02), 1.12), (NATURE5 + 'rock_face_01', .125, .34, (1.0, 1.0, .99), 1.15),
       (NATURE5 + 'rock_face_02', .120, .46, (1.0, 1.0, .98), 1.12), (NATURE5 + 'rock_moss_set_01', .120, .42, (.98, 1.0, 1.0), 1.12)]


def textures():
    os.makedirs(ULTRA, exist_ok=True)
    for i, (p, mean, sat, tint, con) in enumerate(SRC):
        n0 = p.split('/')[-1]
        g = lambda k: np.asarray(Image.open(CC0 + f'{p}/2k/textures/{n0}_{k}_2k.jpg').convert('RGB')).astype('f4') / 255
        d = g('diff')
        if os.path.exists(CC0 + f'{p}/2k/textures/{n0}_arm_2k.jpg'):
            arm = g('arm')
        else:                                              # this set has only roughness: hollows from the picture itself
            l = d @ LUM
            q = np.clip(l / np.maximum(soft(l, 14), 1e-3), .3, 1.15)
            arm = np.dstack([np.clip(q, 0, 1), g('rough')[..., 0], q * 0])
        c = grade(d, mean, sat, tint, con, arm[..., 0] ** .9, .25)
        # moss stays green where the scan was green
        green = np.clip((d[..., 1] - np.maximum(d[..., 0] * .94, d[..., 2] * 1.25)) * 9, 0, 1)[..., None]
        c = c * (1 - green * .55) + green * .55 * grade(d, mean * .75, .85, (1.0, 1.0, .8), 1.0, arm[..., 0])
        u8(c).save(ULTRA + f'world_r{i}_d.webp', quality=74, method=6)
        u8(c).resize((1024, 1024), Image.LANCZOS).save(OUT + f'r{i}_d.webp', quality=74, method=6)
        n = np.dstack([g('nor_gl')[..., :2], arm[..., 1]])
        u8(n).resize((768, 768), Image.LANCZOS).save(OUT + f'r{i}_n.jpg', quality=76, subsampling=0, optimize=True)
        print(n0, os.path.getsize(ULTRA + f'world_r{i}_d.webp') // 1024, os.path.getsize(OUT + f'r{i}_d.webp') // 1024, os.path.getsize(OUT + f'r{i}_n.jpg') // 1024, 'kB', flush=True)


def lods(pr, counts, layer, move, turn=None):
    from world_models import decimate
    out = []
    for n in counts:
        d = decimate(pr, n, layer)
        P = d['pos'] - move
        N = d['nor']
        if turn is not None:
            P, N = P @ turn.T, N @ turn.T
        d['pos'], d['nor'] = P, N
        M = Mesh()
        M.mesh(d)
        out.append(dict(solid=M.done()))
    return out


def models():
    out = {}
    c = read_gltf(NATURE + 'coastal_cliff_02/1k/coastal_cliff_02_1k.gltf')[0]
    X = c['pos'][c['tri']].mean(1)
    print('mean normal', c['nor'].mean(0).round(2), flush=True)
    cuts = [-21, -11.5, -2.6, 6.6, 14.2, 21]
    wob = noise3(np.stack([X[:, 1], X[:, 1] * 0, X[:, 1] * 0], 1), .45, 4) * 1.3
    for k in range(5):
        s = subset(c, (X[:, 0] + wob > cuts[k] - .5) & (X[:, 0] + wob < cuts[k + 1] + .5))
        lo, hi = s['pos'].min(0), s['pos'].max(0)
        move = np.array([(lo[0] + hi[0]) / 2, lo[1] + .1, np.median(s['pos'][:, 2])])
        for l, m in enumerate(lods(s, (4600, 1500, 380), CLIFF, move)):
            out[f'cliff{k}_{l}'] = m
        print('cliff', k, 'size', (hi - lo).round(1), flush=True)
    for k, (n, tilt, yaw) in enumerate((('rock_face_01', 34, 0), ('rock_face_02', 22, 0))):
        f = read_gltf(NATURE5 + f'{n}/1k/{n}_1k.gltf')[0]
        a = np.radians(tilt)                               # the scans lean back: set them upright, the lip hangs over
        R = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
        P = f['pos'] @ R.T
        lo, hi = P.min(0), P.max(0)
        move = np.array([(lo[0] + hi[0]) / 2, lo[1] + .05, np.median(P[:, 2])]) @ R
        for l, m in enumerate(lods(f, (2800, 900, 240), FACE1 + k, move, R)):
            out[f'face{k}_{l}'] = m
        print(n, 'size', (hi - lo).round(1), 'normal', (f['nor'].mean(0) @ R.T).round(2), flush=True)
    S = {p['node'][-6:]: p for p in read_gltf(NATURE5 + 'rock_moss_set_01/1k/rock_moss_set_01_1k.gltf')}
    for k, n in enumerate(('rock01', 'rock04', 'rock05', 'rock03')):
        p = S[n]
        lo, hi = p['pos'].min(0), p['pos'].max(0)
        for l, m in enumerate(lods(p, (2000, 560, 130), BOULD, np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]))):
            out[f'bould{k}_{l}'] = m
        print(n, (hi - lo).round(2), flush=True)
    pickle.dump(out, open(WORK + 'rocks.pkl', 'wb'))


if __name__ == '__main__':
    for f in (sys.argv[1:] or ['textures', 'models']):
        globals()[f]()
