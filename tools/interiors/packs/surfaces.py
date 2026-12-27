"""Real surfaces (CC0, from ~/Downloads/neon-vice-surfaces) as pictures the rooms can use: c.pm('srf_brick', tint, {size}).
Sources and authors: that folder's textures/SOURCES.md (Poly Haven and ambientCG, CC0 1.0)."""
import os, json
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
SRC = os.path.expanduser('~/Downloads/neon-vice-surfaces/textures/')
OUT = HERE + '../../../public/interiors/furn/'
meta = {}
for name in ('asphalt', 'concrete', 'pavement', 'brick', 'plaster', 'grass', 'sand'):
    im = Image.open(SRC + name + '/basecolor.webp').convert('RGB').resize((512, 512), Image.LANCZOS)
    im.save(OUT + 'srf_' + name + '.webp', quality=80, method=6)
    a = (np.asarray(im).astype(float) / 255) ** 2.2
    meta['srf_' + name] = {'avg': [round(float(v), 3) for v in a.mean((0, 1))], 'cut': False}
json.dump(meta, open(HERE + 'extra_surfaces.json', 'w'))
print(len(meta), 'surfaces')
