"""Cloth of our own: folds, seams and weave painted so that hanging things read as cloth.
public/interiors/furn/cloth_*.webp, extra_cloth.json. usage: python3 tools/interiors/packs/cloth.py
cloth_fold  white curtain cloth, four folds across (tint it); cloth_rack  eight garments of different colours on a rail,
1 m wide; cloth_dress  one white garment's folds (tint it)."""
import os, json
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
OUT = HERE + '../../../public/interiors/furn/'
S = 512
R = np.random.default_rng(5)
yy, xx = np.mgrid[0:S, 0:S] / S
meta = {}

def noise(cx, cy):
    a = R.random((cy + 2, cx + 2)).astype(np.float32)
    im = Image.fromarray((a * 255).astype(np.uint8)).resize((S + S // cx * 2, S + S // cy * 2), Image.BICUBIC)
    return np.asarray(im, np.float32)[:S, :S] / 255 - 0.5

def weave(): return 1 + 0.045 * (((np.arange(S)[None, :] // 2 + np.arange(S)[:, None] // 2) % 2) - 0.5) * 2 + noise(256, 256) * 0.06

def save(name, rgb):
    rgb = np.clip(rgb, 0, 1)
    Image.fromarray((rgb * 255).astype(np.uint8)).save(OUT + name + '.webp', quality=82, method=6)
    meta[name] = {'avg': [round(float(v), 3) for v in (rgb ** 2.2).mean((0, 1))], 'cut': False}

# curtain: deep soft folds with a sharp crease in each valley, gathered at the top
wob = noise(3, 4) * 0.5 + noise(6, 8) * 0.25
p = xx * 4 + wob * 0.18 * (0.3 + yy)
fold = np.sin(p * 2 * np.pi)
shade = 0.78 + 0.2 * fold - 0.16 * np.clip(-fold, 0, 1) ** 6 + 0.05 * np.sin(p * 6 * np.pi + 1.3)
shade *= 1 - 0.18 * np.clip((0.06 - yy) / 0.06, 0, 1)   # the gathered heading
save('cloth_fold', np.repeat((shade * weave())[..., None], 3, 2))

# one garment: looser folds that start at the shoulders and widen downwards
p = xx * 3 + noise(3, 3) * 0.6 * (0.2 + yy) + np.sin(yy * 9 + xx * 5) * 0.05
fold = np.sin(p * 2 * np.pi)
shade = 0.82 + (0.07 + 0.11 * yy) * fold - 0.1 * np.clip(-fold, 0, 1) ** 4 + noise(5, 9) * 0.12
save('cloth_dress', np.repeat((shade * weave())[..., None], 3, 2))

# a rail: eight garments, each its own colour, shaded round, with a dark gap between, collar, placket and hem
cols = [(0.86, 0.34, 0.40), (0.95, 0.92, 0.84), (0.20, 0.45, 0.62), (0.96, 0.74, 0.30), (0.20, 0.62, 0.58), (0.93, 0.56, 0.62), (0.16, 0.17, 0.22), (0.62, 0.50, 0.82)]
rgb = np.zeros((S, S, 3))
g = (xx * 8) % 1
idx = (xx * 8).astype(int) % 8
for i, c in enumerate(cols): rgb[idx == i] = c
round_ = 0.62 + 0.5 * np.sin(np.clip(g, 0, 1) * np.pi) ** 0.6
p = g * 2.5 + noise(16, 4) * 0.5 + np.sin(yy * 11 + idx * 2.1) * 0.08
folds = 1 + 0.16 * np.sin(p * 2 * np.pi) * (0.35 + 0.65 * yy)
shade = round_ * folds * (1 + noise(24, 10) * 0.16)
shade = np.where((g < 0.035) | (g > 0.965), 0.28, shade)
shade *= 1 - 0.3 * ((np.abs(g - 0.5) < 0.012) & (yy > 0.12))                      # the button line
shade *= 1 - 0.35 * ((np.abs((yy - 0.09) - np.abs(g - 0.5) * 0.16) < 0.008))       # the collar
shade *= 1 - 0.3 * ((yy > 0.93) & (yy < 0.945))                                    # the hem
save('cloth_rack', rgb * (shade * weave())[..., None])

json.dump(meta, open(HERE + 'extra_cloth.json', 'w'))
print(meta)
