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


def save(g, name, q):
    t = np.clip(g / RANGE, 0, 1)
    s = np.where(t <= .0031308, t * 12.92, 1.055 * np.maximum(t, 1e-9) ** (1 / 2.4) - .055)
    s = s + np.random.default_rng(1).uniform(-.5, .5, s.shape) / 255
    Image.fromarray((np.clip(s, 0, 1) * 255 + .5).astype('u1')).save(OUT + name + '.webp', quality=q, method=6, use_sharp_yuv=True)          # less showed as blocks in the soft parts
    print(name, os.path.getsize(OUT + name + '.webp') // 1024, 'kB')


def smoothed(l, h):
    from PIL import Image as I
    return np.asarray(I.fromarray(np.log(l).astype('f4')).resize((64, 16), I.BOX).resize((W, h), I.BICUBIC))


def upper(name):
    """Upper half of a scan, turned until its brightest place near the horizon stands where the sun of the game stands."""
    f = CC0 + (SRC % (name, name)).replace('_1k', '_2k')
    a = read_hdr(f if os.path.exists(f) else CC0 + SRC % (name, name))
    up = np.maximum(a[:a.shape[0] // 2], 1e-5)
    if up.shape[1] != W:
        up = np.stack([np.asarray(Image.fromarray(up[..., k].astype('f4')).resize((W, W // 4), Image.BICUBIC)) for k in range(3)], 2)
        up = np.maximum(up, 1e-5)
    return up


def other(name, src, level, flat, crisp, sat, tint_up, tint_low, warm, turn=True):
    """A further evening: level = mean brightness, flat = how much of the large differences stays, crisp = the clouds, warm = glow around the sun."""
    up = upper(src)
    l = up @ LUM
    h = l.shape[0]
    if turn:
        lo = smoothed(l, h)
        x = np.argmax(np.roll(lo[h // 2:].mean(0), 0))
        up = np.roll(up, int(.604 * W) - x, 1)
        l = up @ LUM
    lo = smoothed(l, h)
    el = (np.pi / 2) * (1 - (np.arange(h) + .5) / h)[:, None]
    d = np.abs(((np.arange(W) + .5) / W - .604 + .5) % 1 - .5) * 2 * np.pi
    m = np.log(np.median(l))
    k = np.exp(m + (lo - m) * flat + (np.log(l) - lo) * crisp)
    k = k / k.mean() * level
    c = 1 + (up / l[..., None] - 1) * sat
    t = np.clip(el / .9, 0, 1)[..., None] ** .7
    g = np.maximum(c, .02) * (np.array(tint_low) * (1 - t) + np.array(tint_up) * t)
    glow = np.exp(-(d[None] / 1.0) ** 2) * np.exp(-(el / .32) ** 2) * warm
    g = g * (1 - glow[..., None]) + np.array([1.36, .90, .52]) * glow[..., None]
    g = g / (g @ LUM)[..., None] * (k * (1 + 1.2 * glow * np.exp(-(d[None] / .5) ** 2)))[..., None]
    l = g @ LUM
    g = g * (np.minimum(l, .9 + np.log1p(np.maximum(l - .9, 0)) * .8) / np.maximum(l, 1e-6))[..., None]
    save(g, name, 92)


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
    lo = smoothed(l, h // 2)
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
    save(g, 'sky', 100)
    w = np.cos(el)[:, None]
    up_light = (g * w[..., None] * np.sin(el)[:, None, None]).sum((0, 1)) / (w * np.sin(el)[:, None] * np.ones((1, W))).sum()
    ring = g[(el > .02) & (el < .16)]
    print('light from above', up_light.round(3), 'horizon', ring.mean((0, 1)).round(3), 'bytes', os.path.getsize(OUT + 'sky.webp'))
    other('sky_grey', 'overcast_soil', .34, .55, 1.25, .35, (.90, .98, 1.12), (.98, 1.0, 1.03), .16)
    other('sky_clear', 'rosendal_park_sunset', .22, .62, 1.3, .85, (.72, .92, 1.36), (1.10, .98, .92), .62)


if __name__ == '__main__':
    main()
