"""The pieces used in rooms. Cuts each one out of its pack (run split.py first), in metres, standing on y = 0 round (0, 0),
turned to face +z. Writes .cache/items.bin + items.json for reduce.mjs, and the textures to public/interiors/furn/.
usage: python3 tools/interiors/packs/items.py"""
import os, sys, json
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import glob, importlib
from catalogue import ITEMS, SCALE, MATS
for f in sorted(glob.glob(HERE + 'catalogue_*.py')):
    c = importlib.import_module(os.path.basename(f)[:-3])
    clash = set(c.ITEMS) & set(ITEMS)
    assert not clash, f'{f}: names already taken {clash}'
    ITEMS.update(c.ITEMS); SCALE.update(getattr(c, 'SCALE', {}))
    for pack, m in getattr(c, 'MATS', {}).items(): MATS.setdefault(pack, {}).update(m)

OUT = HERE + '../../../public/interiors/furn/'
os.makedirs(OUT, exist_ok=True)
packs, mats, meta, blob = {}, {}, {}, []
offset = 0

def texname(pack, file):
    base = os.path.splitext(file)[0]
    s = ''.join(c if c.isalnum() else '_' for c in base).strip('_').lower()
    short = {'clothing-store': 'clo', 'policestation': 'pol', 'hospital-furnitures-collection': 'hos', 'simple-shops-interiors-demo-scene': 'shp', 'retro-office-pack': 'off',
             '60-s-office-props': 's60', 'old-bar': 'bar', 'food-bar': 'fbr', 'old-school-cafe-3d-motel': 'caf', 'simple-indoor-assets-pack': 'ind', 'garage': 'gar'}[pack]
    s = s.replace('standardsurface', '').replace('basecolor', '').replace('diffuse', '').replace('__', '_').strip('_')
    return (short + '_' + s)[:40]

textures = {}
def texture_info(pack, file):
    name = texname(pack, file)
    if name not in textures:
        im = Image.open(SRC + pack + '/' + file).convert('RGBA')
        im = im.resize((512, 512), Image.LANCZOS)
        a = np.asarray(im).astype(np.float32) / 255
        cut = bool((a[..., 3] < 0.5).mean() > 0.01)
        lin = a[..., :3] ** 2.2
        w = a[..., 3:] + 1e-6
        avg = (lin * w).sum((0, 1)) / w.sum((0, 1))
        if cut: im.save(OUT + name + '.webp', quality=82, method=6, exact=True)
        else: im.convert('RGB').save(OUT + name + '.webp', quality=82, method=6)
        textures[name] = {'avg': [round(float(v), 3) for v in avg], 'cut': cut}
    return name

for name, (pack, index, o) in ITEMS.items():
    if pack not in packs:
        z = np.load(CACHE + pack + '.npz')
        packs[pack] = {k: z[k] for k in z.files}
    d = packs[pack]
    V, uv, F, M, item, order = d['V'], d['uv'], d['F'], d['M'], d['item'], d['order']
    ids = [order[i] for i in ([index] if isinstance(index, int) else index)]
    q = np.isin(item, ids)
    if 'drop' in o:  # leave out some model files (a computer on a desk, a plant in the corner)
        q &= ~np.isin(M, o['drop'])
    P = V[F[q]].astype(np.float64) * o.get('scale', SCALE[pack])
    a = np.radians(o.get('rot', 0))
    c, s = np.cos(a), np.sin(a)
    P = P @ np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
    lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
    P -= np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
    U = uv[q].astype(np.float32)
    m = M[q]
    # which material each triangle takes
    slots, tri_slot = [], np.zeros(len(P), np.uint8)
    for mid in np.unique(m):
        mat = o.get('mats', {}).get(int(mid), MATS.get(pack, {}).get(int(mid)))
        if mat is None: mat = {'kit': 'white', 'tint': 0x9a9a9a}
        if isinstance(mat, str): mat = {'tex': texture_info(pack, mat)}
        elif 'tex' in mat: mat = dict(mat, tex=texture_info(pack, mat['tex']))
        if mat not in slots: slots.append(mat)
        tri_slot[m == mid] = slots.index(mat)
    rec = np.concatenate([P.reshape(-1, 9).astype(np.float32), U.reshape(-1, 6).astype(np.float32)], 1)
    blob.append(rec.tobytes()); blob.append(tri_slot.tobytes() + b'\0' * (-len(tri_slot) % 4))
    meta[name] = {'offset': offset, 'tris': len(P), 'mats': slots, 'size': [round(float(v), 3) for v in hi - lo], 'target': o.get('tris', 700), 'col': o.get('col', True)}
    offset += rec.nbytes + len(tri_slot) + (-len(tri_slot) % 4)

open(CACHE + 'items.bin', 'wb').write(b''.join(blob))
json.dump({'items': meta, 'textures': textures}, open(CACHE + 'items.json', 'w'))
print(len(meta), 'items,', len(textures), 'textures,', sum(os.path.getsize(OUT + f) for f in os.listdir(OUT)) // 1024, 'kB of pictures')
