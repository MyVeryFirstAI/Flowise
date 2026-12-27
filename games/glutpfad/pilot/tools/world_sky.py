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
NAME, W, RANGE = 'belfast_sunset', 2048, 3.0        # RANGE: linear value of white in the picture (the same number stands in SKY_LOOK, worldMaterials.js)
LUM = np.array([.2126, .7152, .0722])


def main():
    a = read_hdr(CC0 + (SRC % (NAME, NAME)).replace('_1k', '_2k'))
    h = a.shape[0]
    up = a[:h // 2]
    l = up @ LUM
    el = (np.pi / 2) * (1 - (np.arange(h // 2) + .5) / (h // 2))
    u = (np.arange(W) + .5) / W
    d = np.abs((u - .604 + .5) % 1 - .5) * 2 * np.pi                     # azimuth from the sun
    m = np.median(l)
    # the wide white glare around the sun would eat the clouds: take the smooth part of it back, keep what is structure
    from PIL import Image as I
    lo = np.asarray(I.fromarray(np.log(l).astype('f4')).resize((64, 16), I.BOX).resize((W, h // 2), I.BICUBIC))
    k = np.exp(np.log(m) + (lo - np.log(m)) * .46 + (np.log(l) - lo) * 1.55)
    c = up / l[..., None]
    warm = np.exp(-(d[None] / .95) ** 2) * np.exp(-(el[:, None] / .30) ** 2)
    near = np.exp(-(d[None] / .42) ** 2) * np.exp(-(el[:, None] / .15) ** 2)
    sat = .55 + .75 * warm
    c = 1 + (c - 1) * sat[..., None]
    tint = np.array([.93, .99, 1.09]) * (1 - warm[..., None]) + np.array([1.34, .92, .56]) * warm[..., None]
    g = np.maximum(c * tint, .02)
    g = g / (g @ LUM)[..., None] * (k / m)[..., None] * .30
    g *= (1 + 1.5 * near + .35 * warm)[..., None]
    g *= (1 - .42 * np.clip((el[:, None] - .30) / 1.0, 0, 1))[..., None]              # heavier towards the top
    l = g @ LUM
    g = g * (np.minimum(l, .9 + np.log1p(np.maximum(l - .9, 0)) * .8) / np.maximum(l, 1e-6))[..., None]      # the disc itself is drawn by the shader
    t = np.clip(g / RANGE, 0, 1)
    s = np.where(t <= .0031308, t * 12.92, 1.055 * np.maximum(t, 1e-9) ** (1 / 2.4) - .055)
    s = s + np.random.default_rng(1).uniform(-.5, .5, s.shape) / 255
    Image.fromarray((np.clip(s, 0, 1) * 255 + .5).astype('u1')).save(OUT + 'sky.webp', quality=100, method=6, use_sharp_yuv=True)          # less showed as blocks in the soft parts
    w = np.cos(el)[:, None]
    up_light = (g * w[..., None] * np.sin(el)[:, None, None]).sum((0, 1)) / (w * np.sin(el)[:, None] * np.ones((1, W))).sum()
    ring = g[(el > .02) & (el < .16)]
    print('light from above', up_light.round(3), 'horizon', ring.mean((0, 1)).round(3), 'bytes', os.path.getsize(OUT + 'sky.webp'))


if __name__ == '__main__':
    main()
