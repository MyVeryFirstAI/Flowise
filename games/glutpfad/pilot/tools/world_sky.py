# Sky from a scanned dusk: graded picture for the dome, soft light coefficients (SH) and a small reflection picture.
#   python -I world_sky.py
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from world_common import *

SRC = 'polyhaven-hdris-pure-skies/%s_puresky/%s_puresky_1k.hdr'


def read_hdr(path):
    d = open(path, 'rb').read()
    i = d.index(b'\n\n') + 2
    j = d.index(b'\n', i)
    _, h, _, w = d[i:j].split()
    h, w, p = int(h), int(w), j + 1
    b = np.frombuffer(d, 'u1')
    out = np.zeros((h, w, 4), 'u1')
    for y in range(h):
        p += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(b[p])
                if n > 128:
                    out[y, x:x + n - 128, c] = b[p + 1]
                    x += n - 128
                    p += 2
                else:
                    out[y, x:x + n, c] = b[p + 1:p + 1 + n]
                    x += n
                    p += n + 1
    e = np.ldexp(1.0, out[..., 3].astype(int) - 136)
    return out[..., :3] * e[..., None]


# ---- the sky that is used
NAME, W, RANGE = 'industrial_sunset', 2048, 2.2        # RANGE: linear value of white in the picture
LUM = np.array([.2126, .7152, .0722])


def main():
    a = read_hdr(CC0 + (SRC % (NAME, NAME)).replace('_1k', '_2k'))
    h = a.shape[0]
    up = a[:h // 2]
    l = up @ LUM
    el = (np.pi / 2) * (1 - (np.arange(h // 2) + .5) / (h // 2))
    # sombre grade: less blue, deeper clouds, glow kept only around the sun
    u = (np.arange(W) + .5) / W
    d = np.abs((u - .601 + .5) % 1 - .5) * 2
    warm = np.exp(-(d[None] / .30) ** 2) * np.exp(-(el[:, None] / .42) ** 2)
    sat = .42 + .75 * warm
    g = l[..., None] + (up - l[..., None]) * sat[..., None]
    g = np.maximum(g, 0)
    g *= np.array([1.02, 1.0, 1.0]) * (1 - warm[..., None]) + np.array([1.22, .96, .66]) * warm[..., None]
    k = .56
    m = np.median(l)
    g = (g / m) ** 1.32 * k
    l = g @ LUM
    g = g * (np.minimum(l, 1.3 + np.log1p(np.maximum(l - 1.3, 0)) * .55) / np.maximum(l, 1e-6))[..., None]      # the disc itself is drawn by the shader
    dark = .72 + .28 * warm
    g *= dark[..., None] * (1 - .30 * np.clip((el[:, None] - .5) / 1.0, 0, 1))[..., None]
    t = np.clip(g / RANGE, 0, 1)
    s = np.where(t <= .0031308, t * 12.92, 1.055 * np.maximum(t, 1e-9) ** (1 / 2.4) - .055)
    s = s + np.random.default_rng(1).uniform(-.5, .5, s.shape) / 255
    Image.fromarray((np.clip(s, 0, 1) * 255 + .5).astype('u1')).save(OUT + 'sky.webp', quality=93, method=6)
    w = np.cos(el)[:, None]
    up_light = (g * w[..., None] * np.sin(el)[:, None, None]).sum((0, 1)) / (w * np.sin(el)[:, None] * np.ones((1, W))).sum()
    ring = g[(el > .02) & (el < .16)]
    print('sun u .601 elevation 4; light from above', up_light.round(3), 'horizon', ring.mean((0, 1)).round(3), 'bytes', os.path.getsize(OUT + 'sky.webp'))


if __name__ == '__main__':
    main()
