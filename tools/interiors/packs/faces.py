"""Each cut piece seen from the front (+z) and from above, to check which way it faces. usage: faces.py out.jpg prefix..."""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
info = json.load(open(CACHE + 'items.json')); blob = open(CACHE + 'items.bin', 'rb').read()
names = [n for n in info['items'] if n.startswith(tuple(sys.argv[2:]))]
OUT = HERE + '../../../public/interiors/furn/'
tex = {t: np.asarray(Image.open(OUT + t + '.webp').convert('RGB').resize((256, 256))) for t in info['textures']}
W, H, cols = 210, 150, 4
S = Image.new('RGB', (cols * W * 2, -(-len(names) // cols) * (H + 14)), 'white'); g = ImageDraw.Draw(S)
for i, n in enumerate(names):
    it = info['items'][n]; k = it['tris']
    rec = np.frombuffer(blob, np.float32, k * 15, it['offset']).reshape(k, 15)
    slot = np.frombuffer(blob, np.uint8, k, it['offset'] + k * 60)
    P = rec[:, :9].reshape(k, 3, 3).astype(float); uv = rec[:, 9:].reshape(k, 3, 2)
    mats = {s: (tex[m['tex']] if 'tex' in m else ((m.get('tint', 0x9a9a9a) >> 16) & 255, (m.get('tint', 0x9a9a9a) >> 8) & 255, m.get('tint', 0x9a9a9a) & 255)) for s, m in enumerate(it['mats'])}
    x, y = i % cols * W * 2, i // cols * (H + 14)
    g.text((x + 2, y + 1), f"{n}  {it['size'][0]} x {it['size'][1]} x {it['size'][2]}   front | top", fill=(180, 0, 0))
    S.paste(splat(P, uv, slot, mats, W, H, 14000, yaw=0, pitch=0.12), (x, y + 14))
    S.paste(splat(P, uv, slot, mats, W, H, 14000, yaw=0, pitch=1.5707), (x + W, y + 14))
    g.rectangle([x, y, x + W * 2 - 1, y + H + 13], outline=(200, 200, 200))
S.save(sys.argv[1], quality=88)
