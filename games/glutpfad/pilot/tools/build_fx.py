# Own flipbooks for the effects of the realistic look, computed from nothing but numpy (all original, CC0):
#   python -I -B pilot/tools/build_fx.py [flame|burst|puff|things|all] [--quick]
# flame  a small open fire, 3D fluid simulation, 32 pictures that loop, plus the movement between them
# burst  a ball of fire that turns into soot, 32 pictures
# puff   a cloud of dust or ash, 64 pictures, each lit from the left, from above and from the right (so it can be lit in the game)
# things small bits (leaves, blades of grass, chip, flake, gnat, seed) and marks on the ground (scorch, cracks, prints)
# Raw pictures stay in $PILOT_SCRATCH/fx, finished ones go to pilot/assets/fx.
import os, sys, time, tempfile
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'assets', 'fx')
RAW = os.path.join(os.environ.get('PILOT_SCRATCH', os.path.join(tempfile.gettempdir(), 'glutpfad-pilot')), 'fx')
F = np.float32


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Fluid:
    """Collocated grid (y, z, x) in metres; pressure solved in Fourier space, periodic sides, soft floor and open top."""

    def __init__(self, ny, nz, nx, h, seed=1):
        self.n = (ny, nz, nx); self.h = h
        self.rng = np.random.default_rng(seed)
        self.v = [np.zeros(self.n, F) for _ in range(3)]            # vy, vz, vx
        k = [2 * np.pi * np.fft.fftfreq(ny).astype(F), 2 * np.pi * np.fft.fftfreq(nz).astype(F), 2 * np.pi * np.fft.rfftfreq(nx).astype(F)]
        self.k = np.meshgrid(*k, indexing='ij')
        k2 = sum(a * a for a in self.k); k2[0, 0, 0] = 1
        self.ik2 = (1 / k2).astype(F)
        self.grid = np.meshgrid(*[np.arange(n, dtype=F) for n in self.n], indexing='ij')
        self.t = 0.0

    def trace(self, dt):
        """Where each cell's content came from (midpoint rule): base index and weights for eight reads."""
        s = dt / self.h
        mid = [self.grid[i] - 0.5 * s * self.v[i] for i in range(3)]
        self.aim(mid)
        w = [self.read(a) for a in self.v]
        self.aim([self.grid[i] - s * w[i] for i in range(3)])

    def aim(self, p):
        ny, nz, nx = self.n
        y = np.clip(p[0], 0, ny - 1.001)
        z = np.mod(p[1], nz - 0.001); x = np.mod(p[2], nx - 0.001)
        y0 = y.astype(np.int32); z0 = z.astype(np.int32); x0 = x.astype(np.int32)
        self.fy = y - y0; self.fz = z - z0; self.fx = x - x0
        z1 = (z0 + 1) % nz; x1 = (x0 + 1) % nx
        a = y0 * nz
        self.i = [((a + z0) * nx + x0), ((a + z0) * nx + x1), ((a + z1) * nx + x0), ((a + z1) * nx + x1)]
        self.up = nz * nx

    def read(self, a):
        r = a.ravel()
        out = 0
        for dy, wy in ((0, 1 - self.fy), (self.up, self.fy)):
            lo = np.take(r, self.i[0] + dy) * (1 - self.fx) + np.take(r, self.i[1] + dy) * self.fx
            hi = np.take(r, self.i[2] + dy) * (1 - self.fx) + np.take(r, self.i[3] + dy) * self.fx
            out = out + wy * (lo * (1 - self.fz) + hi * self.fz)
        return out.astype(F)

    def sharp(self, a, moved, k=0.9):
        """Bring back part of what the reading blurred (unsharp mask, kept inside the range of the neighbours)."""
        b = (np.roll(moved, 1, 0) + np.roll(moved, -1, 0) + np.roll(moved, 1, 1) + np.roll(moved, -1, 1) + np.roll(moved, 1, 2) + np.roll(moved, -1, 2)) / 6
        return np.clip(moved + (moved - b) * k, 0, moved * 1.15)

    def project(self, div=None):
        f = [np.fft.rfftn(a) for a in self.v]
        d = sum(self.k[i] * f[i] for i in range(3))
        if div is not None:
            d = d + 1j * np.fft.rfftn(div * self.h)
        p = d * self.ik2
        self.v = [np.fft.irfftn(f[i] - self.k[i] * p, s=self.n).astype(F) for i in range(3)]

    def curl_force(self, eps, dt):
        d = lambda a, ax: (np.roll(a, -1, ax) - np.roll(a, 1, ax)) * 0.5
        vy, vz, vx = self.v
        wx = d(vy, 1) - d(vz, 0); wy = d(vz, 2) - d(vx, 1); wz = d(vx, 0) - d(vy, 2)          # sign is the same everywhere: only the pairing counts
        m = np.sqrt(wx * wx + wy * wy + wz * wz)
        gy, gz, gx = d(m, 0), d(m, 1), d(m, 2)
        l = np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-4
        gx, gy, gz = gx / l, gy / l, gz / l
        k = eps * dt / self.h * 0.02
        self.v[0] += k * (gz * wx - gx * wz) * -1
        self.v[1] += k * (gx * wy - gy * wx) * -1
        self.v[2] += k * (gy * wz - gz * wy) * -1

    def gust(self, size, amp):
        """Smooth random force, three components, `size` cells wide."""
        c = [max(2, int(n / size)) for n in self.n]
        out = []
        for _ in range(3):
            a = self.rng.normal(0, 1, c).astype(F)
            for ax in range(3):
                n = self.n[ax]; p = np.arange(n) * c[ax] / n; i = p.astype(int); f = (p - i).astype(F); f = f * f * (3 - 2 * f)
                sh = [1, 1, 1]; sh[ax] = n; f = f.reshape(sh)
                a = np.take(a, i % c[ax], ax) * (1 - f) + np.take(a, (i + 1) % c[ax], ax) * f
            out.append(a * amp)
        return out


def fire_color(t):
    """Glow of soot: t 0..1 (dull red … pale yellow), linear RGB with brightness."""
    t = np.clip(t, 0, 1)[..., None]
    c = np.array([1.0, 0.13, 0.008], F) * (1 - smooth(0.0, 0.55, t)) + np.array([1.0, 0.36, 0.055], F) * smooth(0.0, 0.55, t) * (1 - smooth(0.5, 1.0, t)) + np.array([1.0, 0.62, 0.21], F) * smooth(0.5, 1.0, t)
    return c * t ** 2.2


def grid(frames, cols):
    rows = [np.concatenate(frames[i:i + cols], 1) for i in range(0, len(frames), cols)]
    return np.concatenate(rows, 0)


def resize(img, w, h):
    """Float picture (h, w, c) to another size."""
    return np.stack([np.asarray(Image.fromarray(img[..., c].astype(F), 'F').resize((w, h), Image.LANCZOS)) for c in range(img.shape[-1])], -1)


def save(name, arr, quality=88, **kw):
    os.makedirs(OUT, exist_ok=True)
    p = os.path.join(OUT, name)
    Image.fromarray(np.clip(arr * 255 + 0.5, 0, 255).astype(np.uint8)).save(p, quality=quality, method=6, **kw) if name.endswith('.webp') else Image.fromarray(np.clip(arr * 255 + 0.5, 0, 255).astype(np.uint8)).save(p, quality=quality)
    print(name, arr.shape, os.path.getsize(p) // 1024, 'KB', flush=True)


# ───────────────────────────── the open fire ─────────────────────────────

def flame(quick):
    ny, nw = (96, 68) if quick else (160, 112)
    H = 1.7; h = H / ny
    S = Fluid(ny, nw, nw, h, 7)
    fuel = np.zeros(S.n, F); heat = np.zeros(S.n, F)
    Y, Z, X = [(g + 0.5) * h for g in S.grid]; X = X - nw * h / 2; Z = Z - nw * h / 2
    dt = 1 / 60; every = 4; n = 32; over = 10                    # 15 pictures per second, the last `over` run into the first
    warm = 90; total = warm + (n + over) * every
    rng = np.random.default_rng(3)
    spots = [(a, r, rng.uniform(0, 6.28), rng.uniform(5, 11)) for a, r in [(0.3, 0.02), (0.9, .17), (2.4, .20), (3.9, .16), (5.3, .22), (1.7, .27), (4.7, .27), (3.1, .29)]]
    base = np.exp(-((Y - 0.10) / 0.055) ** 2)
    top = 1 - smooth(H * 0.86, H * 0.99, Y); low = smooth(0.0, 0.05, Y)
    pics = []; t0 = time.time()
    for step in range(total):
        t = step * dt
        src = 0
        for i, (a, r, ph, w) in enumerate(spots):
            k = np.clip(0.42 + 0.7 * np.sin(t * w + ph) * np.sin(t * w * 0.37 + ph * 2), 0, 1) * (1.05 - 1.2 * r)
            rad = 0.082 * (0.7 + 0.6 * k)
            src = src + k * np.exp(-(((X - r * np.cos(a + 0.2 * np.sin(t + i))) ** 2 + (Z - r * np.sin(a)) ** 2) / rad ** 2))
        src = np.clip(src * base * 1.5, 0, 1)
        S.trace(dt)
        S.v = [S.read(a) for a in S.v]
        fuel = S.sharp(fuel, S.read(fuel), 0.55); heat = S.sharp(heat, S.read(heat), 0.35)
        fuel = np.maximum(fuel, src); heat = np.maximum(heat, src)
        burn = np.minimum(fuel, dt * (1.35 + 1.7 * (1 - fuel)))
        fuel = fuel - burn
        heat = np.clip(heat + burn * 1.1, 0, 1.0)
        cool = np.where(fuel > 0.02, 0.5, 3.4)
        heat = np.maximum(0, heat - dt * cool * (0.25 + heat * heat)) * top; fuel *= top
        S.v[0] += dt * 7.5 * heat
        g = S.gust(9, 0.055); g2 = S.gust(24, 0.05)
        for i in range(3):
            S.v[i] += (g[i] + g2[i]) * smooth(0.02, 0.3, heat)
        S.v[2] += dt * 0.35 * np.sin(t * 1.3)                      # a breath of wind
        S.curl_force(5.5, dt)
        for i in range(3):
            S.v[i] *= (0.4 + 0.6 * top) * low * (1 - 0.25 * dt)
        S.project((burn / dt) * 1.4)
        # nothing drifts away through the sides
        if step >= warm and (step - warm) % every == every - 1:
            e = smooth(0.0, 0.22, fuel) * (1 - 0.72 * smooth(0.45, 0.9, fuel)) * smooth(0.02, 0.12, Y)
            temp = 0.18 + 0.50 * smooth(0.0, 0.45, fuel) * heat
            col = fire_color(temp) * e[..., None] * 6.0
            # nearest layers cover a little of what is behind them
            tau = np.cumsum(e, 1) * h * 2.0
            img = (col * np.exp(-tau)[..., None]).sum(1) * h * 9.0
            w = e * np.exp(-tau); m = w.sum(1) + 1e-5
            mv = np.stack([(w * S.v[2]).sum(1) / m, (w * S.v[0]).sum(1) / m], -1)
            pics.append((img[::-1].copy(), mv[::-1].copy(), (m[::-1] * h).copy()))
        if step % 30 == 0:
            print('flame', step, total, round(time.time() - t0), 's  v', round(float(np.abs(S.v[0]).max()), 2), 'heat', round(float(heat.mean()), 4), flush=True)
    os.makedirs(RAW, exist_ok=True)
    np.savez_compressed(os.path.join(RAW, 'flame.npz'), img=np.array([p[0] for p in pics], np.float16), mv=np.array([p[1] for p in pics], np.float16), m=np.array([p[2] for p in pics], np.float16), h=h, n=n, over=over, fps=60 / every)


def loop(a, n, over):
    """The pictures after the last one run into the first ones."""
    out = a[:n].copy()
    for i in range(over):
        k = (i + 0.5) / over
        out[i] = a[n + i] * (1 - k) + out[i] * k
    return out


def pack_flame():
    d = np.load(os.path.join(RAW, 'flame.npz')); n, over, h, fps = int(d['n']), int(d['over']), float(d['h']), float(d['fps'])
    img = loop(d['img'].astype(F), n, over); m = loop(d['m'].astype(F), n, over)
    mv = loop(d['mv'].astype(F) * d['m'].astype(F)[..., None], n, over) / (m[..., None] + 1e-6)
    ny, nx = img.shape[1:3]
    tw, th = 128, 256
    edge = smooth(0, 0.08, np.linspace(0, 1, nx)) * smooth(0, 0.08, np.linspace(1, 0, nx)); up = smooth(0, 0.08, np.linspace(0, 1, ny))[:, None]
    img = img * (edge * up)[..., None]
    peak = 6.0
    tiles = [np.sqrt(np.clip(resize(f, tw, th), 0, peak) / peak) for f in img]
    save('flame.webp', grid(tiles, 8), 90)
    beat = np.array([(t * t).sum() for t in tiles]); print('BEAT in effects.js:', [round(float(x), 2) for x in beat / beat.mean()])
    # movement in shares of the picture per frame; 0.5 = still, spread a little beyond the flame so that its edge moves, too
    vec = []
    for v, w in zip(mv, m):
        w = w + 1e-6; num = [resize((v * w[..., None]), 32, 64), resize(w[..., None], 32, 64)]
        for _ in range(3):
            num = [sum(np.roll(np.roll(a, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1)) / 9 + a * 0.6 for a in num]
        q = num[0] / np.maximum(num[1], 1e-7)
        vec.append(np.stack([q[..., 0] / (nx * h) / fps, q[..., 1] / (ny * h) / fps, q[..., 0] * 0], -1))
    big = np.array(vec); print('largest step', np.abs(big).max((0, 1, 2)))
    save('flame_v.png', np.clip(grid(list(big), 8) / 0.5 + 0.5, 0, 1))


# ───────────────────────────── a ball of fire, a cloud of dust ─────────────────────────────

def ball(quick, kind):
    n = 64 if quick else 104
    fire = kind == 'burst'
    H = 1.0; h = H / n                                            # one unit wide, used at any size
    S = Fluid(n, n, n, h, 5 if fire else 9)
    Y, Z, X = [(g + 0.5) * h - 0.5 for g in S.grid]
    rng = np.random.default_rng(4)
    a = np.zeros(S.n, F)
    noise = sum(np.abs(g) for g in S.gust(n / 9, 1.0)) / 3 + 0.6 * sum(np.abs(g) for g in S.gust(n / 18, 1.0)) / 3
    y0 = 0.17 if fire else 0.10; lump = 0
    for _ in range(7 if fire else 9):
        c = np.clip(rng.normal(0, 0.065, 3), -0.09, 0.09) * (1, 0.8, 1); rad = rng.uniform(0.06, 0.10) * (1.15 if fire else 1)
        lump = lump + np.exp(-((X - c[0]) ** 2 + (Y + y0 - c[1] * 0.8) ** 2 + (Z - c[2]) ** 2) / rad ** 2)
    dens = np.clip(lump * (0.35 + 0.8 * noise), 0, 1.0).astype(F)
    fuel = dens.copy(); heat = dens.copy(); soot = np.zeros(S.n, F)
    R = np.sqrt(X * X + (Y + y0) ** 2 + Z * Z) + 1e-3
    push = 2.8 if fire else 1.45
    g, g2 = S.gust(n / 7, 1.0 if fire else 0.65), S.gust(n / 15, 1.5 if fire else 0.9)
    for i, c in enumerate((Y + y0, Z, X)):
        S.v[i] += (c / R * push * np.exp(-((R - 0.1) / 0.12) ** 2) + (g[i] + g2[i]) * np.exp(-(R / 0.24) ** 2)).astype(F)
    frames, dt, steps = (32, 1 / 100, 110) if fire else (64, 1 / 70, 210)
    when = [int(round(steps * (i / (frames - 1)) ** 1.55)) for i in range(frames)]          # more pictures of the quick beginning
    wall = smooth(0.5, 0.42, np.abs(X)) * smooth(0.5, 0.42, np.abs(Z)) * smooth(0.5, 0.42, np.abs(Y))
    pics = []; t0 = time.time()
    for step in range(steps + 1):
        for _ in range(when.count(step)):
            if fire:
                e = smooth(0.0, 0.2, fuel) * (1 - 0.6 * smooth(0.5, 0.95, fuel))
                col = fire_color(0.16 + 0.55 * smooth(0, 0.5, fuel) * heat) * e[..., None] * 9.0
                k = soot * 14.0 + e * 3.0
                T = np.exp(-(np.cumsum(k, 1) - k * 0.5) * h)
                img = (col * T[..., None]).sum(1) * h * 9
                al = 1 - np.exp(-(soot * 14.0).sum(1) * h)
                top = np.exp(-(np.cumsum(soot[::-1], 0)[::-1]) * h * 9)
                shade = ((soot * T) * (0.35 + 0.65 * top)).sum(1) / ((soot * T).sum(1) + 1e-5)
                pics.append(np.concatenate([img, shade[..., None], al[..., None]], -1)[::-1])
            else:
                thin = 0.10 * step / steps; k = np.maximum(dens - thin, 0) / (1 - thin) * (30.0 + 26 * step / steps)
                T = np.exp(-(np.cumsum(k, 1) - k * 0.5) * h); w = k * T; m = w.sum(1) + 1e-5
                shadow = lambda c: np.exp(-c * h * 0.75)
                left = shadow(np.cumsum(k, 2)); right = shadow(np.cumsum(k[..., ::-1], 2)[..., ::-1]); top = shadow(np.cumsum(k[::-1], 0)[::-1])
                al = 1 - np.exp(-k.sum(1) * h)
                pics.append(np.stack([(w * left).sum(1) / m, (w * top).sum(1) / m, (w * right).sum(1) / m, al], -1)[::-1])
        S.trace(dt)
        S.v = [S.read(q) for q in S.v]
        if fire:
            fuel = S.read(fuel); heat = S.read(heat); soot = S.read(soot)
            burn = np.minimum(fuel, dt * (0.55 + 1.7 * (1 - fuel)))
            fuel = (fuel - burn) * wall; soot = (soot + burn * 0.55) * wall * (1 - 0.6 * dt)
            heat = np.maximum(0, np.clip(heat + burn, 0, 1) - dt * np.where(fuel > 0.02, 0.4, 2.0) * heat) * wall
            S.v[0] += dt * 0.9 * heat
            S.curl_force(4.5, dt); div = burn / dt * 0.8
        else:
            dens = S.read(dens) * wall * (1 - 0.55 * dt)
            S.v[0] += dt * 0.10 * dens
            S.curl_force(3.0, dt); div = None
        q = S.gust(n / 14, 0.05 if fire else 0.035)
        for i in range(3):
            S.v[i] = S.v[i] * (1 - (1.6 if fire else 0.7) * dt) * (0.3 + 0.7 * wall) + q[i] * (dens if not fire else heat)
        S.project(div)
        if step % 30 == 0:
            print(kind, step, steps, round(time.time() - t0), 's', flush=True)
    np.savez_compressed(os.path.join(RAW, kind + '.npz'), img=np.array(pics, np.float16))


def pack_ball(kind):
    a = np.load(os.path.join(RAW, kind + '.npz'))['img'].astype(F)
    if kind == 'burst':
        peak = 6.0; t = 128
        tiles = [resize(f, t, t) for f in a]
        # premultiplied: light of the fire in RGB (square root), cover of the soot in A
        save('burst.webp', np.concatenate([np.sqrt(np.clip(grid([f[..., :3] for f in tiles], 8), 0, peak) / peak), np.clip(grid([f[..., 4:5] for f in tiles], 8), 0, 1)], -1), 88, exact=True)
        return
    t = 128; tiles = [resize(f, t, t) for f in a]
    c = np.abs(np.linspace(-1, 1, t, dtype=F)); win = field(t, 6, 21); rim = lambda q: smooth(1.0, 0.62, q + (win - 0.5) * 0.35)      # a cloud that reached the wall of its box fades out there
    fade = rim(c[None, :]) * rim(c[:, None])
    for f in tiles: f[..., 3] *= fade
    g = grid(tiles, 8); al = np.clip(g[..., 3:4], 0, 1)
    save('puff.webp', np.concatenate([np.clip(g[..., :3], 0, 1), al], -1), 80, exact=True)


# ───────────────────────────── small things and marks on the ground ─────────────────────────────

def field(n, cells, seed, octaves=5):
    """Tiling-free value noise, 0..1."""
    rng = np.random.default_rng(seed); out = np.zeros((n, n), F); amp = 1.0; tot = 0
    for _ in range(octaves):
        a = rng.random((cells + 3, cells + 3)).astype(F); p = np.arange(n) / n * cells; i = p.astype(int); f = (p - i).astype(F); f = f * f * (3 - 2 * f)
        A = a[i][:, i] * (1 - f) + a[i][:, i + 1] * f; B = a[i + 1][:, i] * (1 - f) + a[i + 1][:, i + 1] * f
        out += amp * (A * (1 - f[:, None]) + B * f[:, None]); tot += amp; amp *= 0.5; cells *= 2
    return out / tot


def things(quick):
    n = 256; tiles = []
    v, u = np.meshgrid(np.linspace(1, -1, n, dtype=F), np.linspace(-1, 1, n, dtype=F), indexing='ij')
    rgba = lambda c, a: np.concatenate([np.broadcast_to(np.asarray(c, F), (n, n, 3)) if np.ndim(c) == 1 else c, a[..., None]], -1)
    noise = [field(n, 5, 30 + i) for i in range(6)]; fine = [field(n, 24, 50 + i, 3) for i in range(6)]
    def leaf(k, lobes, tip, base, vein):
        x = u - 0.10 * np.sin(v * 2.2 + k); y = (v + 0.86) / 1.62
        w = np.where((y > 0) & (y < 1), np.sin(np.pi * np.clip(y, 0, 1) ** tip) ** 0.8 * 0.46, 0)
        w = w * (1 + lobes * (np.abs(np.sin(y * 13 + k)) - 0.5)) + (noise[k][..., ] - 0.5) * 0.05
        d = w - np.abs(x); a = smooth(0, 0.03, d) + smooth(0.018, 0.006, np.abs(x)) * (v > -0.98) * (v < 0)
        ribs = smooth(0.025, 0.0, np.abs(x)) + 0.55 * smooth(0.12, 0.0, np.abs(((y * 8.5 - np.abs(x) * 5.0) % 1) - 0.5))
        c = np.array(base, F) * (0.62 + 0.75 * noise[k + 1][..., None]) * (1 - 0.35 * smooth(0.12, 0, d)[..., None]) + np.array(vein, F) * ribs[..., None] * 0.35
        spots = smooth(0.62, 0.72, fine[k])[..., None]
        return rgba(c * (1 - 0.6 * spots), np.clip(a, 0, 1))
    tiles.append(leaf(0, 0.34, 0.85, (0.42, 0.24, 0.085), (0.5, 0.36, 0.16)))
    tiles.append(leaf(1, 0.0, 1.15, (0.46, 0.34, 0.09), (0.5, 0.42, 0.2)))
    def blades(k):
        out = np.zeros((n, n, 4), F); rng = np.random.default_rng(k)
        for _ in range(3):
            a, b, bend, wd = rng.uniform(-0.45, 0.45), rng.uniform(-0.3, 0.3), rng.uniform(-0.5, 0.5), rng.uniform(0.09, 0.15)
            x = u - a - b * v - bend * v * v; w = wd * np.clip(1 - np.abs(v) ** 2.5 * 1.3, 0, 1)
            al = smooth(0, 0.02, w - np.abs(x)); c = np.array([0.24, 0.27, 0.075], F) * (0.65 + 0.7 * noise[k][..., None]) * (1 - 0.4 * smooth(0.02, 0, np.abs(x)))[..., None]
            out = out * (1 - al[..., None]) + np.concatenate([c, al[..., None]], -1) * np.concatenate([al[..., None]] * 3 + [al[..., None] * 0 + 1], -1)
        return out
    tiles.append(blades(2))
    def chip(k, r, c):
        ang = np.arctan2(v, u); rad = r * (0.62 + 0.24 * np.cos(ang * 2 + k) + 0.14 * np.cos(ang * 5 + 2 * k) + 0.5 * (noise[k] - 0.5))
        d = rad - np.hypot(u, v); face = smooth(-0.3, 0.5, (u * 0.6 + v * 0.8) + (noise[k + 1] - 0.5) * 1.6)
        return rgba(np.array(c, F) * (0.45 + 0.75 * face[..., None]) * (0.75 + 0.5 * fine[k][..., None]), smooth(0, 0.035, d))
    tiles.append(chip(1, 0.95, (0.34, 0.29, 0.23)))
    flake = smooth(0.0, 0.16, 0.72 - np.hypot(u * 1.25, v) + (noise[4] - 0.5) * 1.3 - 0.2 * fine[1])
    tiles.append(rgba(np.array((0.52, 0.51, 0.50), F) * (0.5 + 0.8 * fine[2][..., None]), flake))
    # a gnat: body and two blurred wings
    body = smooth(1, 0.5, np.hypot(u / 0.10, v / 0.30)); wing = 0.4 * (smooth(1, 0.2, np.hypot((u - 0.42) / 0.40, (v - 0.12 - u * 0.4) / 0.16)) + smooth(1, 0.2, np.hypot((u + 0.42) / 0.40, (v - 0.12 + u * 0.4) / 0.16)))
    tiles.append(rgba(np.array((0.05, 0.045, 0.04), F) + wing[..., None] * 0.35, np.clip(body + wing, 0, 1)))
    # a fluffy seed, and a soft point
    ang = np.arctan2(v, u); rr = np.hypot(u, v)
    fluff = smooth(1.0, 0.1, rr) * (0.18 + 0.82 * smooth(0.55, 1.0, np.abs(np.cos(ang * 9 + 6 * (noise[3] - 0.5))))) * 0.75 + smooth(0.14, 0.05, rr)
    tiles.append(rgba((0.8, 0.77, 0.7), np.clip(fluff, 0, 1)))
    tiles.append(rgba((1.0, 1.0, 1.0), np.exp(-rr * rr * 7) * smooth(1, 0.8, rr)))
    for t in tiles:                                              # no white seams: colour goes on beyond the edge
        a = t[..., 3:4]; mean = (t[..., :3] * a).sum((0, 1)) / (a.sum() + 1e-6); t[..., :3] = np.where(a > 0.03, t[..., :3], mean)
    save('bits.webp', grid([np.concatenate([np.clip(t[..., :3], 0, 1) ** (1 / 2.2), t[..., 3:4]], -1) for t in [resize(t, 128, 128) for t in tiles]], 4), 86, exact=True)
    marks()


def marks():
    n = 512
    v, u = np.meshgrid(np.linspace(1, -1, n, dtype=F), np.linspace(-1, 1, n, dtype=F), indexing='ij'); r = np.hypot(u, v)
    big, mid, fine = field(n, 4, 1), field(n, 10, 2), field(n, 60, 3, 3)
    # scorched earth: soot in the middle, grey ash in flakes, ragged rim
    d = r + (big - 0.5) * 0.75 + (mid - 0.5) * 0.45
    a = smooth(0.92, 0.25, d) * (0.62 + 0.38 * smooth(0.25, 0.6, fine)) * smooth(1.0, 0.82, r)
    ash = smooth(0.56, 0.70, mid * 0.6 + fine * 0.4) * smooth(0.95, 0.3, d)
    scorch = np.concatenate([np.array((0.016, 0.013, 0.011), F) + ash[..., None] * np.array((0.15, 0.145, 0.14), F), (a * 0.93)[..., None]], -1)
    # cracks: borders of crooked cells, two sizes; R how hot, G when the front gets there, A charred border
    rng = np.random.default_rng(12); wx, wy = (field(n, 7, 5) - 0.5) * 0.30, (field(n, 7, 6) - 0.5) * 0.30
    def cells(count, seed):
        p = np.random.default_rng(seed).uniform(-1.15, 1.15, (count, 2)).astype(F)
        q = np.stack([np.hypot(u + wx - x, v + wy - y) for x, y in p]); near = np.argsort(q, 0)[:2]
        d = np.take_along_axis(q, near, 0); gap = np.hypot(*(p[near[0]] - p[near[1]]).transpose(2, 0, 1))
        return (d[1] ** 2 - d[0] ** 2) / (2 * np.maximum(gap, 0.05))         # true distance to the border between two cells
    big_c, small_c = cells(64, 3), cells(260, 4)
    width = 0.013 * (0.35 + 1.1 * mid)
    line = smooth(width, width * 0.15, big_c) + 0.75 * smooth(width * 0.6, 0.0, small_c) * smooth(0.42, 0.62, big)
    line = np.clip(line, 0, 1) * smooth(0.98, 0.55, r + (big - 0.5) * 0.7)
    halo = np.clip(smooth(0.075, 0.0, big_c) * 0.75, 0, 1) * smooth(0.98, 0.5, r + (big - 0.5) * 0.7)
    cracks = np.stack([line, np.clip(r * 0.9 + (mid - 0.5) * 0.25, 0, 1), halo, np.clip(np.maximum(line, halo * (0.5 + 0.5 * fine)), 0, 1)], -1)
    # prints: boot (left half) and bare foot (right half), pressed in: dark floor, light far rim
    def press(depth):
        gy, gx = np.gradient(depth); lit = np.clip((gx * 0.6 - gy * 0.8) * 30, -1, 1)
        al = np.clip(depth * 0.55 + np.abs(lit) * 0.25, 0, 1) * (0.35 + 1.1 * mid)
        c = np.array((0.060, 0.044, 0.030), F) + np.clip(lit, 0, 1)[..., None] * np.array((0.20, 0.155, 0.105), F)
        return np.concatenate([c, np.clip(al, 0, 0.9)[..., None]], -1)
    e = lambda cx, cy, rx, ry: smooth(1.20, 0.62, np.hypot((u + (mid - 0.5) * 0.07 - cx) / rx, (v + (fine - 0.5) * 0.05 + (big - 0.5) * 0.06 - cy) / ry))
    x0 = -0.5
    sole = np.maximum(np.maximum(e(x0, 0.32, 0.27, 0.52), e(x0 - 0.02, -0.62, 0.215, 0.27) ), e(x0 - 0.02, -0.12, 0.17, 0.42))
    gap = smooth(0.04, 0.02, np.abs(v + 0.36)) * 0.8
    tread = 1.0
    boot = sole * (1 - gap) * tread
    x1 = 0.5
    bare = np.maximum(np.maximum(e(x1, 0.20, 0.27, 0.32), e(x1 - 0.01, -0.62, 0.19, 0.25)), e(x1 + 0.09, -0.15, 0.12, 0.45) * 0.8)
    for i, (dx, dy, s) in enumerate([(-0.19, 0.66, 0.095), (-0.05, 0.75, 0.066), (0.06, 0.74, 0.060), (0.15, 0.69, 0.055), (0.23, 0.61, 0.050)]):
        bare = np.maximum(bare, e(x1 + dx, dy, s, s * 1.15))
    prints = press(np.clip(boot + bare, 0, 1) * (0.75 + 0.5 * (big - 0.5)))
    # a tuft of dust left behind by a shock: soft streaks from the middle
    ang = np.arctan2(v, u); rng = np.random.default_rng(8); st = sum(rng.uniform(0.3, 1) * np.cos(ang * k + rng.uniform(0, 6.28)) for k in range(9, 40, 3)) / 5
    blast = smooth(0.95, 0.2, r * (1 - 0.08 * st) + (mid - 0.5) * 0.7 + (big - 0.5) * 0.4) * smooth(0.05, 0.4, r) * (0.25 + 1.0 * fine * mid * 1.6)
    dust = np.concatenate([np.broadcast_to(np.array((0.30, 0.25, 0.185), F), (n, n, 3)), (blast * 0.6)[..., None]], -1)
    enc = lambda t: np.concatenate([np.clip(t[..., :3], 0, 1) ** (1 / 2.2), t[..., 3:4]], -1)
    save('marks.webp', np.concatenate([np.concatenate([enc(scorch), cracks], 1), np.concatenate([enc(prints), enc(dust)], 1)], 0), 84, exact=True)


def flame_job(quick):
    flame(quick); pack_flame()


if __name__ == '__main__':
    what = [a for a in sys.argv[1:] if not a.startswith('--')] or ['all']
    quick = '--quick' in sys.argv
    os.makedirs(RAW, exist_ok=True)
    jobs = {'flame': flame_job, 'packflame': lambda q: pack_flame(), 'burst': lambda q: (ball(q, 'burst'), pack_ball('burst')), 'puff': lambda q: (ball(q, 'puff'), pack_ball('puff')), 'things': things}
    for name, job in jobs.items():
        if name in what or 'all' in what:
            job(quick)
