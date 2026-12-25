# Draws every surface of the interior kit and writes public/interiors/kit.webp (256 px tiles, 8 across) and
# tools/interiors/kit.json (name -> layer, size in metres, gloss, mean colour).
# To replace art: change or paste a tile here (or in the sheet), rerun, then rerun build.mjs for the bounce light.
# usage: python3 tools/interiors/textures.py
import json, math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.ndimage import gaussian_filter
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/'
S = 256
R = np.random.default_rng(7)
FONT = '/usr/share/fonts/truetype/'
def font(n, s): return ImageFont.truetype(FONT + {'b': 'liberation/LiberationSans-Bold.ttf', 'n': 'liberation/LiberationSansNarrow-Bold.ttf', 'i': 'liberation/LiberationSerif-BoldItalic.ttf', 's': 'liberation/LiberationSans-BoldItalic.ttf', 'm': 'liberation/LiberationMono-Bold.ttf', 'r': 'liberation/LiberationSerif-Bold.ttf'}[n], s)
tiles = []
def add(name, img, size=1.0, gloss=0.0, alpha=None):
    if isinstance(img, np.ndarray): img = Image.fromarray(np.clip(img * 255, 0, 255).astype(np.uint8))
    img = img.convert('RGBA') if alpha is None else Image.merge('RGBA', (*img.convert('RGB').split(), alpha.convert('L')))
    tiles.append((name, img.resize((S, S)), size, gloss))
def noise(scale, amp=1.0, ax=None):
    n = R.normal(size=(S, S)); n = gaussian_filter(n, scale if ax is None else ax, mode='wrap'); return n / (n.std() + 1e-9) * amp
def grey(a): return np.repeat(np.clip(a, 0, 1)[..., None], 3, 2)
def col(a, c): return np.clip(a, 0, 1)[..., None] * np.array(c)
yy, xx = np.mgrid[0:S, 0:S]
def grid(n, w, m=None):
    p = S / n; q = S / (m or n); return ((xx % p) < w) | ((yy % q) < w)
def bevel(mask, k=1.4):
    h = gaussian_filter((~mask).astype(float), k, mode='wrap'); return (h - np.roll(h, 1, 0)) * 0.8 + (h - np.roll(h, 1, 1)) * 0.5
def canvas(c): return Image.new('RGB', (S * 2, S * 2), c)
def draw(c):
    im = canvas(c); return im, ImageDraw.Draw(im)
def text(d, xy, s, f, fill, anchor='mm'): d.text(xy, s, font=f, fill=fill, anchor=anchor)
def grad(top, bot): t = (yy / (S - 1))[..., None]; return np.array(top) * (1 - t) + np.array(bot) * t

# ---- plain surfaces, light so that a tint decides the colour ----
add('plaster', grey(0.9 + noise(1.2, 0.012) + noise(14, 0.016)), 2.4)
s = (np.floor(xx / 16) % 2); add('stripes', grey(0.84 + s * 0.12 + noise(1, 0.012) - ((xx % 16) < 1) * 0.08), 1.0)
a = np.full((S, S), 0.86)
for cy in range(0, S + 64, 64):
    for k in range(-1, 6):
        cx = k * 64 + (32 if (cy // 64) % 2 else 0)
        d = np.hypot(xx - cx, (yy % S) - cy); m = (yy <= cy) & (d < 62)
        a = np.where(m & (np.abs((d % 16) - 8) < 1.8), 0.62, np.where(m & (d < 62), np.maximum(a, 0.92) if False else a, a))
add('fans', grey(a + noise(1, 0.012)), 1.0)
g = noise(1, 1, (22, 0.8)); p = (xx % 32) < 2
add('panel', grey(0.8 + g * 0.045 - p * 0.42 + ((xx % 32) == 2) * 0.1), 1.2, 0.15)
base = np.zeros((S, S)); gap = np.zeros((S, S), bool)
for i in range(8):
    y0 = i * 32; off = int(R.integers(0, 256)); L = 128
    for k in range(2):
        x0 = (off + k * L) % S; m = (yy >= y0) & (yy < y0 + 32) & (((xx - x0) % S) < L); base[m] = 0.72 + R.uniform(-0.09, 0.09)
        gap |= (yy >= y0) & (yy < y0 + 32) & (((xx - x0) % S) < 1.5)
    gap |= (yy >= y0) & (yy < y0 + 1.5)
add('planks', grey(base + noise(1, 0.05, (0.8, 16)) - gap * 0.36), 1.6, 0.45)
add('wood', grey(0.74 + noise(1, 0.07, (1.1, 26)) + noise(1, 0.03, (0.6, 9))), 1.2, 0.3)
c = ((xx // 64 + yy // 64) % 2); ln = grid(4, 2)
add('checker', grey(0.12 + c * 0.76 + noise(6, 0.01) - ln * 0.05), 2.0, 0.75)
m = grid(4, 5); add('tile', grey(0.92 - m * 0.3 + bevel(m) * 0.5 + noise(8, 0.008)), 1.0, 0.6)
m = grid(16, 3); v = np.kron(R.uniform(-0.09, 0.07, (16, 16)), np.ones((16, 16))); add('mosaic', grey(0.84 + v - m * 0.25), 0.8, 0.5)
t = np.full((S, S, 3), 0.84) + noise(2, 0.01)[..., None]
im = Image.fromarray((np.clip(t, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
for _ in range(900):
    x, y, r = R.uniform(0, S), R.uniform(0, S), R.uniform(1, 4.2); cc = [(196, 120, 112), (120, 120, 126), (238, 232, 220), (150, 170, 160), (90, 84, 84)][int(R.integers(5))]
    pts = [(x + math.cos(q) * r * R.uniform(.6, 1.2), y + math.sin(q) * r * R.uniform(.6, 1.2)) for q in np.arange(0, 6.28, 1.05)]
    for ox in (-S, 0, S):
        for oy in (-S, 0, S): d.polygon([(px + ox, py + oy) for px, py in pts], fill=cc)
add('terrazzo', im, 1.6, 0.8)
add('carpet', grey(0.76 + noise(0.7, 0.07) + noise(5, 0.02)), 1.0)
a = np.full((S, S), 0.52)
for i in range(4):
    for j in range(4):
        dd = np.abs(xx - i * 64 - 32) + np.abs(yy - j * 64 - 32); a = np.where(np.abs(dd - 30) < 3, 0.95, np.where(dd < 12, 0.78, np.where(np.abs(dd - 20) < 1.5, 0.3, a)))
add('carpetdeco', grey(a + noise(0.7, 0.05)), 1.6)
add('concrete', grey(0.7 + noise(1, 0.025) + noise(18, 0.045) - (noise(3) > 2.4) * 0.07), 3.0, 0.12)
b = np.zeros((S, S)); mort = np.zeros((S, S), bool)
for r in range(8):
    o = 32 if r % 2 else 0
    for k in range(4): m = (yy // 32 == r) & (((xx - o) % S) // 64 == k); b[m] = R.uniform(-0.1, 0.08)
    mort |= (yy // 32 == r) & ((((xx - o) % 64) < 4) | ((yy % 32) < 4))
add('brick', grey(np.where(mort, 0.62, 0.78 + b) + bevel(mort) * 0.5 + noise(1, 0.035)), 1.4)
m = grid(2, 4); add('ceiltile', grey(0.92 - (noise(0.8) > 1.9) * 0.16 - m * 0.2 + bevel(m) * 0.4), 1.2)
add('metal', grey(0.7 + noise(1, 0.035, (0.5, 40)) + noise(20, 0.02)), 1.0, 0.7)
b = np.zeros((S, S))
for i in range(-1, 5):
    for j in range(-1, 9): b = np.maximum(b, np.exp(-((np.abs(xx - i * 64 - (32 if j % 2 else 0)) / 30) ** 2 + (np.abs(yy - j * 32) / 17) ** 2) * 1.0))
gx = np.roll(b, 2, 0) - np.roll(b, -2, 0); add('vinyl', grey(0.62 + b * 0.24 - gx * 0.6 + noise(0.6, 0.01)), 0.8, 0.45)
add('fabric', grey(0.8 + ((xx // 2 + yy // 2) % 2) * 0.06 + noise(0.7, 0.03) + noise(12, 0.02)), 0.6)
m = grid(4, 8); dd = np.minimum.reduce([xx % 64, yy % 64, 64 - xx % 64, 64 - yy % 64]); add('glassblock', np.stack([0.62 + 0.22 * np.sin(xx / 9) * np.sin(yy / 9) + (dd < 12) * 0.16 - m * 0.2] * 3, -1) * [0.88, 1.0, 1.02], 0.8, 0.8)
v = noise(9, 1) + noise(3, 0.5); a = 0.93 - np.exp(-(v * 5) ** 2) * 0.2 + noise(16, 0.02); add('marble', grey(a - grid(1, 2) * 0.2), 1.2, 0.9)
r = np.hypot(xx % 32 - 16, yy % 32 - 16); add('rubber', grey(0.6 + (r < 9) * 0.1 + ((r < 10) & (r > 7)) * (16 - yy % 32) * 0.008 + noise(0.7, 0.02)), 0.5, 0.1)
r = np.hypot(xx % 16 - 8, yy % 16 - 8); add('pegboard', grey(0.82 - (r < 2.4) * 0.6 + noise(0.8, 0.015)), 0.6)
add('shutter', grey(0.62 + 0.2 * np.sin(yy / 32 * 2 * math.pi) + noise(1, 0.015, (0.5, 12))), 0.8, 0.4)
add('vent', grey(np.where((yy % 32) < 14, 0.1, 0.66) + noise(1, 0.01)), 0.6, 0.3)
a = np.full((S, S), 0.62)
for i in range(8):
    for j in range(8):
        X, Y = xx - i * 32 - 16, yy - j * 32 - 16; k = 1 if (i + j) % 2 else -1; q, w = (X + k * Y) * .707, (X - k * Y) * .707; a += np.exp(-(q / 9) ** 4 - (w / 2.6) ** 4) * 0.22
add('tread', grey(a), 0.8, 0.5)
# ---- cut-outs ----
def leaf(kind):
    im = Image.new('RGBA', (S * 2, S * 2), (52, 92, 44, 0)); d = ImageDraw.Draw(im); C = S
    if kind:
        d.line([(C, 510), (C, 24)], fill=(120, 130, 70, 255), width=8)
        for i in range(34):
            y = 470 - i * 13; L = 210 * math.sin((i + 5) / 38 * math.pi) ** 0.6
            for s_ in (-1, 1): d.polygon([(C, y), (C + s_ * L, y - 84 + i), (C + s_ * L * .96, y - 74 + i), (C, y + 9)], fill=(58 + i * 2, 116 + int(R.integers(-14, 14)), 52, 255))
    else:
        for i in range(26):
            q = -math.pi / 2 + (i - 12.5) * 0.115; L = 300 + R.uniform(-60, 150); x, y = C + math.cos(q) * L, 500 + math.sin(q) * L; w = 17
            d.polygon([(C, 508), ((C + x) / 2 - w * math.sin(q), (500 + y) / 2 + w * math.cos(q)), (x, y), ((C + x) / 2 + w * math.sin(q), (500 + y) / 2 - w * math.cos(q))], fill=(44 + int(R.integers(0, 46)), 104 + int(R.integers(-20, 40)), 50, 255))
    return im
add('leaves', leaf(0)); add('frond', leaf(1))
# ---- shelves ----
def rows(n, fn, back=(46, 40, 38)):
    im, d = draw(back); h = 512 / n
    for i in range(n): d.rectangle([0, (i + 1) * h - 12, 512, (i + 1) * h], fill=(150, 146, 138)); fn(d, i, i * h, h - 12)
    return im
PAL = [(214, 62, 58), (240, 176, 48), (40, 120, 170), (62, 142, 92), (236, 232, 220), (232, 112, 150), (110, 70, 140), (30, 34, 44), (244, 140, 60), (90, 180, 190)]
pick = lambda: PAL[int(R.integers(len(PAL)))]
def books(d, i, y, h):
    x = 4
    while x < 500: w = R.uniform(9, 26); k = h * R.uniform(.62, .92); c = pick(); d.rectangle([x, y + h - k, x + w, y + h], fill=tuple(int(v * .7) for v in c)); d.line([(x + w / 2, y + h - k + 8), (x + w / 2, y + h - k + 24)], fill=(230, 220, 190), width=3); x += w + 1
def bottles(d, i, y, h):
    for x in range(12, 500, 34):
        c = [(70, 110, 60), (150, 84, 30), (190, 210, 214), (120, 30, 36), (206, 160, 70)][int(R.integers(5))]; k = h * R.uniform(.7, .9)
        d.rounded_rectangle([x, y + h - k * .62, x + 25, y + h], 5, fill=c); d.rectangle([x + 8, y + h - k, x + 17, y + h - k * .55], fill=c); d.rectangle([x + 2, y + h - k * .42, x + 23, y + h - k * .16], fill=(236, 226, 200)); d.line([(x + 4, y + h - k * .55), (x + 4, y + h - 5)], fill=tuple(min(255, v + 90) for v in c), width=2)
def boxes(d, i, y, h):
    x = 4
    while x < 500:
        w = R.uniform(34, 62); c = pick(); k = h * R.uniform(.66, .9); n = int(R.integers(1, 3))
        for _ in range(n):
            if x + w > 508: break
            d.rectangle([x, y + h - k, x + w, y + h], fill=c, outline=tuple(v // 2 for v in c)); d.ellipse([x + 7, y + h - k * .8, x + w - 7, y + h - k * .35], fill=(250, 244, 230)); d.rectangle([x + 7, y + h - k * .25, x + w - 7, y + h - k * .16], fill=(250, 244, 230)); x += w + 2
        if x + 34 > 508: break
def cans(d, i, y, h):
    for x0 in range(4, 500, 126):
        c = pick()
        for q in range(4):
            for lv in range(2):
                x = x0 + q * 30; b = y + h - lv * h * .44; t = b - h * .42; d.rectangle([x, t, x + 27, b], fill=c); d.rectangle([x, t, x + 27, t + 4], fill=(205, 205, 205)); d.rectangle([x, t + h * .14, x + 27, t + h * .27], fill=(250, 246, 232)); d.line([(x + 5, t + 4), (x + 5, b)], fill=tuple(min(255, v + 50) for v in c), width=3)
def mags(d, i, y, h):
    for x in range(6, 480, 72): c = pick(); d.rectangle([x, y + 8, x + 64, y + h], fill=c); d.rectangle([x + 4, y + 12, x + 60, y + 34], fill=(250, 250, 244)); d.ellipse([x + 16, y + 48, x + 48, y + h - 8], fill=pick())
add('books', rows(4, books), 1.6); add('bottles', rows(4, bottles), 1.6, 0.2); add('boxes', rows(4, boxes), 1.8); add('cans', rows(4, cans), 1.8); add('mags', rows(4, mags), 1.4)
# ---- pictures ----
g = grad((0.16, 0.08, 0.36), (1.0, 0.45, 0.35)); im = Image.fromarray((g * 255).astype(np.uint8)).resize((512, 512)); d = ImageDraw.Draw(im)
d.ellipse([146, 150, 366, 370], fill=(255, 214, 110))
for k in range(7): d.rectangle([140, 262 + k * 16, 372, 265 + k * 17], fill=(236, 92, 100))
d.rectangle([0, 340, 512, 512], fill=(48, 26, 84))
for k in range(9): d.line([(256 + (k - 4) * 14, 340), (256 + (k - 4) * 130, 512)], fill=(255, 96, 190), width=3)
for k in range(5): d.line([(0, 344 + k * k * 9), (512, 344 + k * k * 9)], fill=(255, 96, 190), width=3)
add('sunset', im)
im, d = draw((120, 214, 206)); d.rectangle([0, 330, 512, 512], fill=(250, 226, 178)); d.ellipse([320, 60, 430, 170], fill=(255, 246, 200))
d.line([(210, 420), (224, 250)], fill=(240, 120, 150), width=9); d.line([(244, 420), (234, 250)], fill=(240, 120, 150), width=9); d.ellipse([170, 180, 320, 280], fill=(250, 130, 160)); d.arc([150, 60, 240, 220], 100, 300, fill=(250, 130, 160), width=22); d.ellipse([184, 48, 236, 90], fill=(250, 130, 160)); d.polygon([(232, 62), (268, 84), (230, 82)], fill=(40, 40, 40))
add('flamingo', im)
im, d = draw((246, 240, 226)); d.rectangle([0, 0, 220, 512], fill=(250, 190, 200)); d.ellipse([250, 40, 470, 260], fill=(40, 170, 180)); d.polygon([(40, 470), (240, 220), (330, 470)], fill=(250, 200, 60)); d.line([(270, 300), (330, 350), (380, 300), (440, 350), (490, 300)], fill=(20, 20, 30), width=14)
for k in range(5):
    for j in range(5): d.ellipse([36 + k * 34, 50 + j * 34, 50 + k * 34, 64 + j * 34], fill=(20, 20, 30))
add('memphis', im)
im, d = draw((22, 26, 44)); d.arc([80, 80, 430, 430], 200, 20, fill=(255, 90, 140), width=20); d.arc([120, 130, 390, 400], 10, 200, fill=(80, 220, 230), width=20); d.rectangle([236, 90, 276, 430], fill=(250, 240, 220)); d.ellipse([200, 200, 312, 312], fill=(255, 190, 70)); add('deco', im)
im, d = draw((60, 90, 160)); d.rectangle([0, 300, 512, 512], fill=(180, 130, 80)); d.ellipse([190, 110, 320, 270], fill=(226, 178, 140)); d.rectangle([150, 260, 360, 512], fill=(40, 40, 70)); d.polygon([(230, 262), (282, 262), (256, 380)], fill=(240, 240, 240)); d.polygon([(248, 280), (264, 280), (258, 360)], fill=(200, 40, 50)); d.pieslice([184, 90, 326, 220], 180, 360, fill=(50, 34, 26)); d.rectangle([0, 420, 512, 480], fill=(200, 30, 60)); text(d, (256, 450), 'CHANNEL 6 NEWS', font('b', 44), (255, 255, 255))
t = np.asarray(im.resize((S, S))).astype(float) / 255; add('tv', t * (0.86 + 0.14 * ((yy % 4) < 2))[..., None])
im, d = draw((4, 16, 10))
for k, l in enumerate(['NVMAIN 3.1  READY', '', '> OPEN RECORDS', '  4418 FILES', '> SEARCH NAME', '  _', '', 'F1 HELP   F9 MAIL', '640K OK']): text(d, (30, 48 + k * 50), l, font('m', 34), (90, 255, 140), 'lm')
add('screen', im)
im, d = draw((26, 30, 34)); text(d, (256, 50), 'M E N U', font('i', 60), (250, 220, 120))
for k, (n_, p_) in enumerate([('Cuban sandwich', '3.50'), ('Burger & fries', '2.95'), ('Eggs any style', '1.90'), ('Key lime pie', '1.50'), ('Milkshake', '1.25'), ('Coffee', '.50')]): text(d, (40, 124 + k * 62), n_, font('b', 36), (244, 240, 230), 'lm'); text(d, (472, 124 + k * 62), p_, font('b', 36), (250, 160, 170), 'rm')
add('menu', im)
im, d = draw((232, 224, 204)); d.rectangle([0, 0, 512, 90], fill=(20, 60, 110)); text(d, (256, 46), 'RATES TODAY', font('b', 52), (255, 255, 255))
for k, (n_, p_) in enumerate([('SAVINGS', '5.50%'), ('6 MONTHS', '6.05%'), ('1 YEAR', '6.60%'), ('MORTGAGE', '10.4%'), ('AUTO LOAN', '11.9%')]): text(d, (36, 142 + k * 76), n_, font('b', 42), (30, 40, 60), 'lm'); text(d, (478, 142 + k * 76), p_, font('b', 46), (170, 40, 40), 'rm')
add('rates', im)
im, d = draw((170, 128, 84))
for k in range(8):
    x, y = 20 + (k % 4) * 122, 24 + (k // 4) * 240; d.rectangle([x, y, x + 104, y + 200], fill=(240, 232, 210)); w = k in (0, 2, 5)
    if w: text(d, (x + 52, y + 22), 'WANTED', font('n', 28), (150, 20, 20)); d.rectangle([x + 16, y + 42, x + 88, y + 130], fill=(120, 116, 110)); d.ellipse([x + 32, y + 52, x + 72, y + 100], fill=(60, 56, 54)); d.rectangle([x + 24, y + 100, x + 80, y + 130], fill=(60, 56, 54))
    for q in range(4 if w else 9): d.line([(x + 12, y + (146 if w else 26) + q * 17), (x + 90 - q % 3 * 12, y + (146 if w else 26) + q * 17)], fill=(110, 110, 116), width=4)
    d.ellipse([x + 47, y - 5, x + 57, y + 5], fill=(210, 40, 40))
add('notices', im)
# ---- the world outside ----
def city(night):
    g = grad((0.03, 0.03, 0.10), (0.30, 0.12, 0.30)) if night else grad((0.36, 0.62, 0.90), (0.86, 0.92, 0.95))
    im = Image.fromarray((g * 255).astype(np.uint8)).resize((512, 512)); d = ImageDraw.Draw(im); q = np.random.default_rng(3)
    d.rectangle([0, 330, 512, 400], fill=(20, 26, 60) if night else (60, 150, 176)); x = 0
    while x < 512:
        w, h = int(q.integers(26, 62)), int(q.integers(40, 190)); c = (24, 22, 44) if night else tuple(int(v) for v in q.choice([(236, 214, 200), (200, 214, 220), (240, 196, 186), (196, 226, 214)])); d.rectangle([x, 336 - h, x + w, 336], fill=c)
        for a_ in range(x + 5, x + w - 5, 9):
            for b_ in range(342 - h, 328, 12):
                if q.random() < (0.45 if night else 0.8): d.rectangle([a_, b_, a_ + 4, b_ + 6], fill=(255, 210, 130) if night else (120, 140, 160))
        x += w + int(q.integers(0, 14))
    d.rectangle([0, 400, 512, 512], fill=(26, 34, 34) if night else (96, 140, 80))
    for x in range(20, 512, 74):
        c = (12, 16, 20) if night else (50, 84, 48); d.line([(x, 512), (x + 6, 400)], fill=c, width=6)
        for a_ in range(0, 360, 40): d.line([(x + 6, 400), (x + 6 + math.cos(math.radians(a_)) * 34, 400 + math.sin(math.radians(a_)) * 18 + 8)], fill=c, width=7)
    return im
add('citydays', city(False)); add('citynight', city(True))
# ---- doors and machines, drawn to fill their face ----
def doorpic(glass):
    im, d = draw((206, 200, 190)); d.rectangle([0, 0, 511, 511], outline=(120, 114, 106), width=8)
    if glass: d.rectangle([90, 50, 422, 250], fill=(150, 186, 192), outline=(110, 104, 98), width=10); d.line([(120, 230), (260, 70)], fill=(210, 232, 234), width=16)
    for b_ in ([(90, 290, 422, 470)] if glass else [(76, 40, 236, 230), (276, 40, 436, 230), (76, 270, 236, 476), (276, 270, 436, 476)]): d.rectangle(b_, fill=(196, 190, 180)); d.line([(b_[0], b_[3]), (b_[0], b_[1]), (b_[2], b_[1])], fill=(130, 124, 116), width=6); d.line([(b_[2], b_[1]), (b_[2], b_[3]), (b_[0], b_[3])], fill=(238, 234, 226), width=6)
    d.ellipse([440, 246, 480, 276], fill=(200, 160, 70), outline=(110, 80, 30), width=4); return im
add('door', doorpic(0), 1, 0.25); add('doorglass', doorpic(1), 1, 0.35)
a = 0.66 + noise(1, 0.03, (40, 0.5)); a -= (np.abs(xx - 8) < 2) * 0.2 + (np.abs(xx - 248) < 2) * 0.2; add('liftdoor', grey(a), 1, 0.8)
im = rows(5, lambda d, i, y, h: cans(d, i, y, h) if i % 2 else bottles(d, i, y, h), (190, 214, 222)); d = ImageDraw.Draw(im); d.rectangle([0, 0, 511, 511], outline=(70, 76, 84), width=22); d.rectangle([455, 180, 475, 340], fill=(220, 220, 220)); add('fridge', im, 1, 0.6)
im, d = draw((196, 34, 44)); d.rectangle([24, 24, 350, 130], fill=(250, 250, 245)); text(d, (187, 77), 'COLD POP', font('s', 62), (196, 34, 44)); d.rectangle([24, 150, 350, 400], fill=(30, 34, 44))
for k in range(15): c = pick(); x, y = 40 + (k % 5) * 62, 164 + (k // 5) * 78; d.rounded_rectangle([x, y, x + 40, y + 62], 8, fill=c); d.rectangle([x, y + 20, x + 40, y + 38], fill=(250, 250, 245))
for k in range(6): d.rounded_rectangle([382, 60 + k * 44, 480, 94 + k * 44], 6, fill=(240, 236, 220))
d.rectangle([400, 350, 462, 390], fill=(20, 20, 20)); d.rectangle([40, 424, 334, 492], fill=(16, 16, 20)); add('vending', im, 1, 0.5)
im, d = draw((92, 46, 26)); d.pieslice([30, 10, 482, 420], 180, 360, fill=(255, 150, 60)); d.pieslice([70, 50, 442, 380], 180, 360, fill=(255, 236, 170)); d.rectangle([30, 214, 482, 250], fill=(220, 220, 224)); d.rectangle([60, 262, 452, 330], fill=(20, 20, 26))
for k in range(12): d.rectangle([74 + k * 31, 272, 98 + k * 31, 320], fill=pick())
d.rectangle([60, 350, 452, 500], fill=(50, 24, 16))
for k in range(10): d.line([(74 + k * 40, 354), (74 + k * 40, 496)], fill=(220, 180, 90), width=6)
for x in (8, 478): d.rectangle([x, 120, x + 26, 500], fill=(90, 230, 220))
add('jukebox', im, 1, 0.4)
im, d = draw((60, 84, 124)); d.rectangle([30, 20, 482, 96], fill=(240, 240, 240)); text(d, (256, 58), '24H CASH', font('b', 60), (30, 60, 120)); d.rectangle([80, 126, 330, 296], fill=(10, 30, 24)); text(d, (205, 180), 'INSERT', font('m', 44), (110, 255, 160)); text(d, (205, 232), 'CARD', font('m', 44), (110, 255, 160)); d.rectangle([360, 150, 460, 170], fill=(12, 12, 16))
for k in range(12): x, y = 120 + (k % 3) * 60, 322 + (k // 3) * 34; d.rectangle([x, y, x + 48, y + 26], fill=(214, 214, 210))
d.rectangle([330, 400, 480, 430], fill=(12, 12, 16)); add('atm', im, 1, 0.4)
im, d = draw((150, 164, 176)); d.rectangle([4, 4, 507, 507], outline=(80, 90, 100), width=8)
for k in range(5): d.rectangle([150, 50 + k * 22, 360, 60 + k * 22], fill=(70, 80, 90))
d.rectangle([420, 240, 450, 310], fill=(60, 66, 74)); add('locker', im, 1, 0.4)
im, d = draw((186, 184, 172)); d.rectangle([3, 3, 508, 508], outline=(96, 94, 88), width=8); d.rectangle([190, 130, 322, 200], fill=(240, 238, 226), outline=(90, 90, 86), width=6); d.rounded_rectangle([176, 270, 336, 318], 12, fill=(120, 120, 116)); add('drawer', im, 1, 0.3)
im, d = draw((232, 230, 222)); d.rectangle([0, 0, 512, 96], fill=(60, 62, 66))
for k in range(5): d.ellipse([40 + k * 94, 24, 88 + k * 94, 72], fill=(220, 220, 220))
d.rectangle([50, 150, 462, 420], fill=(26, 28, 32), outline=(150, 150, 150), width=10); d.rectangle([60, 118, 452, 134], fill=(150, 150, 154)); add('stove', im, 1, 0.5)
a = np.full((S, S, 3), 0.0)
cs = [(0.93, 0.52, 0.56), (0.95, 0.88, 0.76), (0.30, 0.66, 0.68), (0.97, 0.76, 0.44)]
for i in range(4):
    for j in range(4): X, Y = xx - i * 64, yy - j * 64; m = (X >= 0) & (X < 64) & (Y >= 0) & (Y < 64); a[m & (X > Y)] = cs[(i + j) % 4]; a[m & (X <= Y)] = cs[(i + 2 * j + 1) % 4]
add('quilt', a * (0.94 + noise(2, 0.03))[..., None] - (grid(4, 2) * 0.12)[..., None], 1.6)
im = Image.fromarray((grey(0.42 - (np.hypot(xx % 16 - 8, yy % 16 - 8) < 2) * 0.2) * 255).astype(np.uint8)).resize((512, 512)); d = ImageDraw.Draw(im)
for k in range(4):
    y = 50 + k * 122; c, w = (28, 28, 32), (112, 66, 34)
    d.rectangle([150, y + 8, 440, y + 18], fill=c); d.rectangle([130, y, 290, y + 34], fill=c); d.polygon([(130, y + 4), (30, y + 24), (30, y + 62), (136, y + 34)], fill=w); d.polygon([(178, y + 34), (200, y + 34), (184, y + 74), (162, y + 74)], fill=c if k % 2 else w)
    if k % 2: d.polygon([(226, y + 34), (256, y + 34), (276, y + 84), (248, y + 90)], fill=c)
    else: d.rectangle([290, y + 18, 380, y + 34], fill=w)
add('gunboard', im, 1, 0.1)
im, d = draw((250, 246, 236)); d.ellipse([10, 10, 502, 502], outline=(40, 40, 46), width=20)
for k in range(12): q = math.radians(k * 30); d.line([(256 + math.sin(q) * 190, 256 - math.cos(q) * 190), (256 + math.sin(q) * 222, 256 - math.cos(q) * 222)], fill=(30, 30, 34), width=12)
d.line([(256, 256), (160, 200)], fill=(20, 20, 24), width=16); d.line([(256, 256), (330, 100)], fill=(20, 20, 24), width=10); al = Image.new('L', (512, 512), 0); ImageDraw.Draw(al).ellipse([10, 10, 502, 502], fill=255); add('clock', im, 1, 0.3, al)
im, d = draw((244, 248, 248)); d.rectangle([196, 70, 316, 442], fill=(206, 40, 48)); d.rectangle([70, 196, 442, 316], fill=(206, 40, 48)); add('cross', im)
im, d = draw((20, 34, 78)); d.polygon([(256, 40), (430, 100), (410, 330), (256, 480), (102, 330), (82, 100)], fill=(212, 170, 70)); d.polygon([(256, 80), (392, 126), (376, 312), (256, 432), (136, 312), (120, 126)], fill=(28, 46, 104)); text(d, (256, 200), 'NEONPORT', font('b', 48), (250, 240, 210)); text(d, (256, 262), 'POLICE', font('b', 56), (250, 240, 210)); add('shield', im)
a = np.zeros((S, S, 3)); m = grid(4, 5); cc = [(1, .35, .7), (.3, .85, 1), (1, .8, .3), (.6, .4, 1)]
for i in range(4):
    for j in range(4): q = (xx // 64 == i) & (yy // 64 == j); a[q] = cc[(i * 3 + j) % 4]
dd = np.hypot(xx % 64 - 32, yy % 64 - 32); add('dance', np.where(m[..., None], 0.05, a * np.clip(1.15 - dd / 60, 0, 1)[..., None]), 4.0, 0.8)
im, d = draw((150, 44, 52)); d.rectangle([24, 24, 488, 488], outline=(232, 200, 140), width=12); d.rectangle([54, 54, 458, 458], outline=(40, 60, 90), width=20)
for k in range(5): q = 190 - k * 38; d.polygon([(256, 256 - q), (256 + q, 256), (256, 256 + q), (256 - q, 256)], fill=[(232, 200, 140), (40, 60, 90), (210, 110, 80), (232, 200, 140), (150, 44, 52)][k])
t = np.asarray(im.resize((S, S))).astype(float) / 255; add('rug', t + noise(0.8, 0.03)[..., None])
# ---- lettering: four strips a tile, white glow on nothing (tinted neon) or printed boards ----
def neon(lines):
    al = Image.new('L', (512, 512), 0); d = ImageDraw.Draw(al)
    for k, (l, f) in enumerate(lines): text(d, (256, 64 + k * 128), l, f, 255)
    core = np.asarray(al.resize((S, S))).astype(float) / 255; glow = gaussian_filter(core, 3); a = np.clip(core + glow * 0.9, 0, 1)
    return Image.fromarray((grey(0.75 + core * 0.25) * 255).astype(np.uint8)), Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
im, al = neon([('Cocktails', font('i', 104)), ('DINER', font('s', 112)), ('OPEN', font('s', 112)), ('Paradiso', font('i', 108))]); add('neon1', im, 1, 0, al)
im, al = neon([('PULSE', font('s', 116)), ('Café', font('i', 116)), ('BAR', font('s', 116)), ('Live Music', font('i', 92))]); add('neon2', im, 1, 0, al)
def boards(l):
    im, d = draw((0, 0, 0))
    for k, (s_, bg, fg) in enumerate(l):
        d.rectangle([0, k * 128, 512, k * 128 + 127], fill=bg); f = 84
        while ImageDraw.Draw(im).textlength(s_, font=font('b', f)) > 470: f -= 2
        text(d, (256, k * 128 + 64), s_, font('b', f), fg)
    return im
add('sign1', boards([('RECEPTION', (28, 32, 40), (250, 220, 140)), ('CASHIER', (20, 60, 110), (255, 255, 255)), ('EMERGENCY', (190, 30, 40), (255, 255, 255)), ('VAULT', (40, 42, 46), (220, 190, 110))]))
add('sign2', boards([('FITTING ROOMS', (250, 206, 214), (90, 30, 70)), ('EXIT', (14, 90, 50), (240, 255, 244)), ('LIFT', (30, 32, 40), (240, 220, 160)), ('AMMO DEPOT', (40, 50, 30), (250, 200, 60))]))
add('sign3', boards([('FRESH PRODUCE', (30, 120, 60), (255, 250, 220)), ('FROZEN', (30, 90, 160), (255, 255, 255)), ('CHECKOUT', (220, 60, 40), (255, 255, 255)), ('CELLS', (30, 34, 44), (230, 230, 230))]))
add('sign4', boards([('NO PAIN NO GAIN', (20, 20, 24), (250, 90, 60)), ('RESPRAY & REPAIR', (240, 180, 40), (20, 20, 24)), ('BIG SALE', (250, 60, 120), (255, 250, 200)), ('COFFEE  50c', (60, 36, 26), (250, 230, 190))]))
im, d = draw((236, 232, 222)); d.rectangle([0, 330, 512, 512], fill=(210, 206, 196))
for r_ in range(4):
    for k in range(13): d.rounded_rectangle([20 + k * 37, 40 + r_ * 66, 50 + k * 37, 92 + r_ * 66], 5, fill=(170, 168, 160) if (k + r_) % 5 else (120, 124, 130))
add('keyboard', im)
add('white', grey(np.full((S, S), 1.0)), 1.0)
# ---- added for the malls and the fire stations; new tiles go at the end so that the others keep their number ----
add('sign5', boards([('VOLT & WIRE', (18, 20, 34), (90, 230, 255)), ('THE GIFT CRAB', (255, 120, 90), (255, 250, 225)), ('FOOD COURT', (250, 200, 60), (120, 30, 40)), ('SOLE MATES', (44, 30, 80), (255, 170, 210))]))
add('sign6', boards([('PASTEL & CO', (255, 214, 226), (40, 120, 124)), ('PAGE ONE', (38, 70, 60), (250, 230, 180)), ('GLITTER BAY', (30, 28, 40), (240, 210, 130)), ('TOY LAGOON', (40, 170, 190), (255, 240, 90))]))
add('sign7', boards([('FIRE STATION', (190, 28, 34), (255, 250, 235)), ('WATCH ROOM', (190, 28, 34), (255, 250, 235)), ('KIT ROOM', (240, 180, 40), (20, 20, 24)), ('ESCALATORS', (30, 32, 40), (120, 240, 220))]))
im, d = draw((36, 34, 46))
for r_ in range(3):
    y = 14 + r_ * 168; d.rectangle([0, y + 142, 512, y + 154], fill=(190, 184, 172)); x = 10
    while x < 480:
        k = int(R.integers(0, 3))
        if k == 0:
            d.rounded_rectangle([x, y + 34, x + 128, y + 142], 8, fill=(44, 44, 50)); c_ = [(90, 200, 255), (255, 120, 170), (120, 255, 190)][int(R.integers(0, 3))]; d.rounded_rectangle([x + 10, y + 44, x + 96, y + 130], 14, fill=c_); d.polygon([(x + 14, y + 126), (x + 50, y + 80), (x + 92, y + 126)], fill=tuple(int(v * .5) for v in c_)); [d.ellipse([x + 104, y + 50 + q * 20, x + 118, y + 64 + q * 20], fill=(180, 180, 176)) for q in range(3)]; x += 142
        elif k == 1:
            d.rectangle([x, y + 62, x + 150, y + 142], fill=[(170, 172, 178), (200, 60, 80), (60, 120, 180)][int(R.integers(0, 3))]); [(d.ellipse([x + q, y + 78, x + q + 48, y + 126], fill=(24, 24, 28)), d.ellipse([x + q + 14, y + 92, x + q + 34, y + 112], fill=(120, 120, 124))) for q in (8, 94)]; d.rectangle([x + 60, y + 72, x + 90, y + 86], fill=(120, 240, 160)); d.rectangle([x + 20, y + 48, x + 130, y + 56], fill=(110, 110, 116)); x += 162
        else:
            [d.rectangle([x, y + 142 - (q + 1) * 26, x + 74, y + 142 - q * 26 - 3], fill=[(222, 214, 196), (70, 70, 80), (240, 170, 60), (90, 190, 200)][int(R.integers(0, 4))]) for q in range(4)]; x += 86
add('gadgets', im)

W = 8; H = math.ceil(len(tiles) / W); sheet = Image.new('RGBA', (W * S, H * S)); meta = {}
for i, (n, im, size, gloss) in enumerate(tiles):
    sheet.paste(im, (i % W * S, i // W * S)); a = np.asarray(im).astype(float) / 255; lin = a[..., :3] ** 2.2; w = a[..., 3:] + 1e-6
    meta[n] = {'i': i, 'size': size, 'gloss': gloss, 'avg': [round(float(v), 3) for v in (lin * w).sum((0, 1)) / w.sum((0, 1))], 'cut': bool(a[..., 3].min() < 0.5)}
sheet.save(ROOT + '../../public/interiors/kit.webp', quality=84, method=6, exact=True)
json.dump({'cols': W, 'rows': H, 'px': S, 'layers': meta}, open(ROOT + 'kit.json', 'w'))
sheet.convert('RGB').save(ROOT + '../preview/out/interiors-kit.jpg')
print(len(tiles), 'tiles', os.path.getsize(ROOT + '../../public/interiors/kit.webp') // 1024, 'kB')
