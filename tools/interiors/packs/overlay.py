"""Draws each model's UV layout on a candidate texture, to check which texture is whose. usage: overlay.py pack out.jpg id=texture..."""
import sys, os
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
pack, out = sys.argv[1], sys.argv[2]
pairs = [a.split('=', 1) for a in sys.argv[3:]]
C, cols = 300, 6
S = Image.new('RGB', (cols * C, -(-len(pairs) // cols) * (C + 14)), 'white'); d = ImageDraw.Draw(S)
for i, (m, tex) in enumerate(pairs):
    V, T, F, FT = read(SRC + pack + f'/model_{m}.obj')
    x, y = i % cols * C, i // cols * (C + 14)
    im = Image.open(SRC + pack + '/' + tex).convert('RGB').resize((C, C)); g = ImageDraw.Draw(im)
    for t in FT[::max(1, len(FT) // 1500)]:
        if (t < 0).any(): continue
        p = [((T[j, 0] % 1.0001) * C, (1 - T[j, 1] % 1.0001) * C) for j in t]
        g.line(p + [p[0]], fill=(255, 0, 255))
    S.paste(im, (x, y)); d.text((x + 2, y + C + 1), f'm{m} {tex[:36]}', fill='black')
S.save(out, quality=85)
