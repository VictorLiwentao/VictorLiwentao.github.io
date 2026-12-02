"""Generate tileable PBR-ish textures for UIUC Simulator (numpy only). Writes WebP files into OUT.
Packed maps: *_c (albedo/pattern), *_n (normal, RGB)."""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(1867)

def noise(n, sigma, seed=None):
    r = np.random.default_rng(seed) if seed is not None else rng
    a = ndimage.gaussian_filter(r.standard_normal((n, n)), sigma, mode='wrap')
    a -= a.min(); a /= a.max() + 1e-9; return a
def fbm(n, sigmas=(64, 24, 9, 3, 1), w=(0.4, 0.25, 0.17, 0.11, 0.07), seed=None):
    s = sum(wi * noise(n, si, None if seed is None else seed + i) for i, (si, wi) in enumerate(zip(sigmas, w)))
    s -= s.min(); return s / (s.max() + 1e-9)
def normal_from_height(h, strength):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    nz = np.ones_like(h); l = np.sqrt(gx * gx + gy * gy + 1)
    n = np.stack([-gx / l, gy / l, nz / l], -1)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)
def save(a, name, q=86):
    if a.dtype != np.uint8:
        a = (np.clip(a, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(a).save(os.path.join(OUT, name + '.webp'), quality=q, method=6)
    print(name, os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'KB')

N = 1024
# ---------------------------------------------------------------- brick (running bond). Tile = 2.4 m square.
def brick():
    tile_m = 2.4; course = 0.0667; length = 0.213; mortar = 0.0095
    ppm = N / tile_m
    rows = int(round(tile_m / course)); course_px = N / rows
    bl_px = length * ppm; nper = int(round(N / bl_px)); bl_px = N / nper
    mor = mortar * ppm
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    row = np.floor(yy / course_px).astype(int)
    off = (row % 2) * bl_px * 0.5
    xb = (xx + off) % N
    col = np.floor(xb / bl_px).astype(int)
    fy = yy - row * course_px; fx = xb - col * bl_px
    dist = np.minimum.reduce([fy, course_px - fy, fx, bl_px - fx])
    m = 1 - np.clip((dist - mor * 0.5) / 1.2, 0, 1)  # mortar mask
    bid = (row * 131 + col * 17) % 9973
    rnd = np.random.default_rng(7).random(10000)
    tone = 0.62 + 0.38 * rnd[bid]  # per-brick tone
    tone2 = 0.85 + 0.3 * np.random.default_rng(8).random(10000)[bid]
    gr = fbm(N, (40, 12, 4, 1.5, 0.7), seed=11)
    lum = np.clip(tone * (0.82 + 0.3 * gr) * (0.9 + 0.1 * (fy / course_px)), 0, 1)
    edge = np.clip(dist / (mor * 2.5), 0, 1)
    lum *= 0.8 + 0.2 * edge
    # R: brick luminance, G: mortar mask, B: secondary tint (burnt/purple bricks)
    c = np.stack([lum, m, np.clip(tone2 - 0.85, 0, 1) * 2.5], -1)
    save(c, 'brick_c')
    h = (1 - m) * 0.6 + gr * 0.15 + edge * 0.25
    save(normal_from_height(h, 6.0), 'brick_n')
brick()

# ---------------------------------------------------------------- ashlar limestone. Tile = 4 m.
def stone():
    tile = 4.0; ppm = N / tile; rowh = 0.5 * ppm
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    row = np.floor(yy / rowh).astype(int); rows = int(N / rowh)
    r = np.random.default_rng(3)
    lens = [r.uniform(0.7, 1.4) * ppm for _ in range(rows + 1)]
    off = (row % 2) * 0.45 * ppm + row * 37.0
    bl = np.array(lens)[np.clip(row, 0, rows)]
    xb = (xx + off) % N
    col = np.floor(xb / bl).astype(int)
    fy = yy - row * rowh; fx = xb - col * bl
    dist = np.minimum.reduce([fy, rowh - fy, fx, bl - fx])
    j = 1 - np.clip((dist - 1.0) / 1.5, 0, 1)
    bid = (row * 97 + col * 13) % 9973
    tone = 0.86 + 0.14 * np.random.default_rng(5).random(10000)[bid]
    g = fbm(N, (60, 20, 6, 2, 0.8), seed=21)
    lum = tone * (0.85 + 0.18 * g)
    c = np.stack([lum, j, g], -1); save(c, 'stone_c')
    save(normal_from_height((1 - j) * 0.5 + g * 0.3, 4.0), 'stone_n')
stone()

# ---------------------------------------------------------------- concrete panels (modern). Tile = 6 m (panel 1.5 x 3.8 handled in shader). Plain grain.
def concrete():
    g = fbm(N, (90, 30, 10, 3, 1), seed=31)
    spots = (noise(N, 2, 33) > 0.82).astype(float) * 0.08
    lum = 0.82 + 0.16 * g - spots
    c = np.stack([lum, lum, lum], -1); save(c, 'concrete_c')
    save(normal_from_height(g * 0.6 + noise(N, 0.8, 34) * 0.4, 2.5), 'concrete_n')
concrete()

# ---------------------------------------------------------------- asphalt. Tile = 6 m.
def asphalt():
    agg = noise(N, 0.6, 41); agg2 = noise(N, 1.4, 42)
    g = fbm(N, (100, 40, 12), (0.5, 0.3, 0.2), seed=43)
    stones = (agg > 0.78).astype(float) * 0.35 + (agg < 0.2).astype(float) * -0.15
    lum = 0.30 + 0.12 * g + 0.10 * agg2 + 0.10 * stones
    # a few cracks
    img = Image.new('L', (N, N), 0); d = ImageDraw.Draw(img); r = np.random.default_rng(44)
    for _ in range(9):
        x, y = r.uniform(0, N, 2); a = r.uniform(0, math.tau)
        pts = [(x, y)]
        for k in range(30):
            a += r.normal(0, 0.35); x += math.cos(a) * 9; y += math.sin(a) * 9; pts.append((x % N, y % N))
        for p, q in zip(pts, pts[1:]):
            if abs(p[0] - q[0]) < 50 and abs(p[1] - q[1]) < 50: d.line([p, q], fill=255, width=2)
    cr = np.asarray(img.filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255
    lum = lum * (1 - 0.6 * cr)
    c = np.stack([lum, lum * 1.01, lum * 1.03], -1); save(c, 'asphalt_c')
    save(normal_from_height(agg * 0.5 + agg2 * 0.3 - cr * 0.8, 3.0), 'asphalt_n')
asphalt()

# ---------------------------------------------------------------- sidewalk concrete (u along path, v across). Tile = 3 m along, joints every 1.5 m.
def sidewalk():
    g = fbm(N, (80, 25, 8, 2.5, 1), seed=51)
    fine = noise(N, 0.7, 52)
    lum = 0.80 + 0.12 * g + 0.06 * fine
    xx = np.arange(N)[None, :].repeat(N, 0).astype(np.float32)
    j = np.zeros((N, N), np.float32)
    for k in range(2):
        cx = k * N / 2
        j = np.maximum(j, 1 - np.clip(np.abs(xx - cx) / 2.0, 0, 1))
    lum = lum * (1 - 0.35 * j)
    c = np.stack([lum, lum * 0.995, lum * 0.98], -1); save(c, 'sidewalk_c')
    save(normal_from_height(g * 0.4 + fine * 0.3 - j * 0.9, 3.0), 'sidewalk_n')
sidewalk()

# ---------------------------------------------------------------- grass. Tile = 4 m.
def grass():
    n2 = 1024
    img = np.zeros((n2, n2), np.float32); hh = np.zeros((n2, n2), np.float32)
    r = np.random.default_rng(61)
    base = fbm(n2, (120, 40, 12), (0.5, 0.3, 0.2), seed=62)
    pil = Image.new('L', (n2, n2), 0); d = ImageDraw.Draw(pil)
    for _ in range(26000):
        x, y = r.uniform(0, n2, 2); a = r.normal(-math.pi / 2, 0.5); L = r.uniform(5, 14)
        v = int(r.uniform(90, 255))
        x2, y2 = x + math.cos(a) * L, y + math.sin(a) * L
        for ox in (-n2, 0, n2):
            for oy in (-n2, 0, n2):
                d.line([(x + ox, y + oy), (x2 + ox, y2 + oy)], fill=v, width=1)
    blades = np.asarray(pil, np.float32) / 255
    lum = 0.55 + 0.25 * blades + 0.2 * base
    hue = fbm(n2, (70, 20), (0.6, 0.4), seed=63)
    rch = lum * (0.42 + 0.18 * hue); gch = lum * 0.75; bch = lum * (0.22 + 0.06 * hue)
    c = np.stack([rch, gch, bch], -1)
    c = c / c.reshape(-1, 3).mean(0) * np.array([0.32, 0.5, 0.17])  # normalise to a mid green; tinted in shader
    save(np.clip(c * 1.6, 0, 1), 'grass_c')
    save(normal_from_height(blades * 0.7 + base * 0.3, 2.0), 'grass_n')
grass()

# ---------------------------------------------------------------- roof tiles / slate rows. Tile = 3 m.
def roof():
    rowh = N / 14; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    row = np.floor(yy / rowh).astype(int); fy = (yy - row * rowh) / rowh
    w = N / 10; off = (row % 2) * w * 0.5; col = np.floor(((xx + off) % N) / w).astype(int); fx = (((xx + off) % N) - col * w) / w
    bid = (row * 31 + col * 7) % 9973
    tone = 0.75 + 0.25 * np.random.default_rng(71).random(10000)[bid]
    g = fbm(N, (40, 10, 3, 1), (0.4, 0.3, 0.2, 0.1), seed=72)
    shade = 0.65 + 0.35 * fy  # each course darker at its top edge (overlap shadow)
    gap = 1 - np.clip(np.minimum(fx, 1 - fx) * w / 1.5, 0, 1)
    lum = tone * shade * (0.85 + 0.2 * g) * (1 - 0.4 * gap)
    c = np.stack([lum, lum, lum], -1); save(c, 'roof_c')
    save(normal_from_height(fy * 0.7 + g * 0.2 - gap * 0.5, 4.0), 'roof_n')
roof()

# ---------------------------------------------------------------- flat roof membrane / gravel. Tile = 8 m.
def flat():
    g = fbm(N, (120, 30, 6, 1.5, 0.6), seed=81)
    pebbles = noise(N, 0.8, 82)
    lum = 0.6 + 0.2 * g + 0.15 * pebbles
    c = np.stack([lum, lum, lum * 0.98], -1); save(c, 'flat_c')
    save(normal_from_height(pebbles * 0.6 + g * 0.3, 2.0), 'flat_n')
flat()

# ---------------------------------------------------------------- bark. Tile around trunk (u around, v up 2 m).
def bark():
    n2 = 512
    r = np.random.default_rng(91)
    a = ndimage.gaussian_filter(r.standard_normal((n2, n2)), (14, 1.2), mode='wrap')
    b = ndimage.gaussian_filter(r.standard_normal((n2, n2)), (3, 0.6), mode='wrap')
    h = (a - a.min()) / (a.max() - a.min()) * 0.7 + (b - b.min()) / (b.max() - b.min()) * 0.3
    ridges = np.abs(np.sin(h * 9.0))
    lum = 0.35 + 0.4 * ridges
    c = np.stack([lum * 0.62, lum * 0.52, lum * 0.42], -1); save(c, 'bark_c')
    save(normal_from_height(ridges, 5.0), 'bark_n')
bark()

# ---------------------------------------------------------------- leaf cluster atlas (RGBA): 2x2 tiles: broadleaf, small leaves, needles, blossom
def leaves():
    n2 = 1024; img = Image.new('RGBA', (n2, n2), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    r = np.random.default_rng(101)
    def cluster(ox, oy, size, kind):
        cx, cy = ox + size / 2, oy + size / 2
        cnt = {0: 70, 1: 160, 2: 0, 3: 120}[kind]
        if kind == 2:
            for _ in range(46):
                a = r.uniform(0, math.tau); L = r.uniform(0.15, 0.46) * size
                x0, y0 = cx + r.normal(0, size * 0.05), cy + r.normal(0, size * 0.05)
                x1, y1 = x0 + math.cos(a) * L, y0 + math.sin(a) * L
                d.line([(x0, y0), (x1, y1)], fill=(70, 50, 35, 255), width=3)
                for k in range(26):
                    t = k / 26; px, py = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
                    for s in (-1, 1):
                        b = a + s * 0.9; l2 = size * 0.05
                        v = int(r.uniform(150, 255))
                        d.line([(px, py), (px + math.cos(b) * l2, py + math.sin(b) * l2)], fill=(v, v, v, 255), width=2)
            return
        for _ in range(cnt):
            rr = abs(r.normal(0, 0.24)) * size
            a = r.uniform(0, math.tau); x, y = cx + math.cos(a) * rr, cy + math.sin(a) * rr
            if not (ox + 10 < x < ox + size - 10 and oy + 10 < y < oy + size - 10): continue
            L = size * (0.075 if kind == 0 else 0.042 if kind == 1 else 0.035) * r.uniform(0.7, 1.3)
            ang = r.uniform(0, math.tau); v = int(r.uniform(130, 255))
            col = (v, v, v, 255) if kind != 3 else ((255, int(r.uniform(200, 240)), int(r.uniform(215, 245)), 255) if r.random() < 0.85 else (v, v, v, 255))
            pts = []
            for k in range(12):
                t = k / 11 * math.pi * 2
                px = math.cos(t) * L; py = math.sin(t) * L * 0.45 * (1 if kind != 3 else 1.8)
                pts.append((x + px * math.cos(ang) - py * math.sin(ang), y + px * math.sin(ang) + py * math.cos(ang)))
            d.polygon(pts, fill=col)
            d.line([(x, y), (x - math.cos(ang) * L * 1.3, y - math.sin(ang) * L * 1.3)], fill=(int(v * 0.6),) * 3 + (255,), width=1)
    h = n2 // 2
    cluster(0, 0, h, 0); cluster(h, 0, h, 1); cluster(0, h, h, 2); cluster(h, h, h, 3)
    a = np.asarray(img).copy()
    a[..., 3] = np.where(a[..., 3] > 0, 255, 0)
    Image.fromarray(a).save(os.path.join(OUT, 'leaves.webp'), quality=90, method=6, lossless=False)
    print('leaves', os.path.getsize(os.path.join(OUT, 'leaves.webp')) // 1024, 'KB')
leaves()

# ---------------------------------------------------------------- grass blades (RGBA) for tufts
def blades():
    w, hgt = 256, 256; img = Image.new('RGBA', (w, hgt), (0, 0, 0, 0)); d = ImageDraw.Draw(img); r = np.random.default_rng(111)
    for _ in range(70):
        x = r.uniform(20, w - 20); L = r.uniform(0.45, 0.98) * hgt; lean = r.normal(0, 22); wb = r.uniform(3, 6)
        v = int(r.uniform(150, 255))
        pts = [(x - wb / 2, hgt), (x + wb / 2, hgt), (x + lean, hgt - L)]
        d.polygon(pts, fill=(v, v, v, 255))
    a = np.asarray(img).copy(); a[..., 3] = np.where(a[..., 3] > 0, 255, 0)
    Image.fromarray(a).save(os.path.join(OUT, 'blades.webp'), quality=90, method=6)
    print('blades', os.path.getsize(os.path.join(OUT, 'blades.webp')) // 1024, 'KB')
blades()

# ---------------------------------------------------------------- brick pavers (plazas) Tile = 2 m herringbone-ish basket weave
def pavers():
    ppm = N / 2.0; u = 0.2 * ppm
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    bx = np.floor(xx / (2 * u)).astype(int); by = np.floor(yy / (2 * u)).astype(int)
    horiz = (bx + by) % 2 == 0
    fx = (xx % (2 * u)); fy = (yy % (2 * u))
    sub = np.where(horiz, np.floor(fy / u), np.floor(fx / u))
    lx = np.where(horiz, fx, fx % u); ly = np.where(horiz, fy % u, fy)
    wx = np.where(horiz, 2 * u, u); wy = np.where(horiz, u, 2 * u)
    dist = np.minimum.reduce([lx, wx - lx, ly, wy - ly])
    j = 1 - np.clip((dist - 1) / 2, 0, 1)
    bid = ((bx * 7 + by * 13) * 2 + sub.astype(int)) % 9973
    tone = 0.7 + 0.3 * np.random.default_rng(121).random(10000)[bid]
    g = fbm(N, (50, 12, 3), (0.5, 0.3, 0.2), seed=122)
    lum = tone * (0.85 + 0.2 * g)
    c = np.stack([lum, j, g], -1); save(c, 'pavers_c')
    save(normal_from_height((1 - j) * 0.6 + g * 0.2, 4.0), 'pavers_n')
pavers()

# shrink noisy normal maps (2x downsample keeps tiling)
for nm in ['concrete_n', 'asphalt_n', 'sidewalk_n', 'grass_n', 'flat_n', 'grass_c']:
    p = os.path.join(OUT, nm + '.webp'); im = Image.open(p); im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
    im.save(p, quality=82, method=6); print('shrunk', nm, os.path.getsize(p) // 1024, 'KB')
