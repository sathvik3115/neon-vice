"""Wall and floor pictures from the bar packs, as pictures a room can use with c.pm (fork "upg"). usage: python3 surfaces_upg.py"""
import os, json
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
SRC = os.path.expanduser('~/Downloads/neon-vice-wave2/src/')
OUT = HERE + '../../../public/interiors/furn/'
PICS = {'upg_barwall': 'old-bar/_fe3d3eb.png', 'upg_barplank': 'old-bar/ea08ec9a.png', 'upg_bartiles': 'old-bar/_fbb14af.png',
        'upg_goodold': 'old-bar/_9e307cd.png', 'upg_fbfloor': 'food-bar/fc3ff06a.png', 'upg_fbstone': 'food-bar/_1a59136.png'}
meta = {}
for name, path in PICS.items():
    im = Image.open(SRC + path).convert('RGB').resize((512, 512), Image.LANCZOS)
    im.save(OUT + name + '.webp', quality=80, method=6)
    a = (np.asarray(im).astype(float) / 255) ** 2.2
    meta[name] = {'avg': [round(float(v), 3) for v in a.mean((0, 1))], 'cut': False}
json.dump(meta, open(HERE + 'extra_upg.json', 'w'))
print(len(meta), 'pictures')
