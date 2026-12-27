"""Splits packs into pieces and draws them numbered. usage: split.py pack [pack...]"""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import spec

os.makedirs(CACHE, exist_ok=True)
for pack in sys.argv[1:]:
    V, uv, F, M = load(pack, spec.SKIP.get(pack, ()))
    item = pieces(V, F, M, spec.GAP.get(pack, 0.002), spec.BIG.get(pack, 0.3))
    P = V[F]
    n = item.max() + 1
    lo = np.full((n, 3), np.inf); hi = np.full((n, 3), -np.inf)
    np.minimum.at(lo, item, P.min(1)); np.maximum.at(hi, item, P.max(1))
    ext = hi - lo
    tri = np.bincount(item, minlength=n)
    # biggest first; crumbs (screws, papers) are left out of the sheet
    order = sorted(range(n), key=lambda k: -np.linalg.norm(ext[k]))
    order = [k for k in order if tri[k] >= 8]
    np.savez_compressed(CACHE + pack + '.npz', V=V.astype(np.float32), uv=uv, F=F.astype(np.int32), M=M.astype(np.int16), item=item.astype(np.int32), order=np.array(order))
    tex = {m: texture(SRC + pack + '/' + f) for m, f in spec.textures(pack).items()}
    pal = {int(m): tex.get(int(m), PALETTE[int(m) % len(PALETTE)]) for m in np.unique(M)}
    cols, W, H = 8, 190, 170
    show = order[:int(os.environ.get('NV_MAX', 160))]
    S = Image.new('RGB', (cols * W, -(-len(show) // cols) * (H + 26)), 'white')
    g = ImageDraw.Draw(S)
    for i, k in enumerate(show):
        x, y = i % cols * W, i // cols * (H + 26)
        q = item == k
        S.paste(splat(P[q], uv[q], M[q], pal, W - 4, H, 14000), (x + 2, y + 26))
        g.text((x + 3, y + 2), f'#{i}  {ext[k][0]:.4g} x {ext[k][1]:.4g} x {ext[k][2]:.4g}', fill=(200, 0, 0))
        g.text((x + 3, y + 13), f'{tri[k]}t m{",".join(str(m) for m in sorted(set(M[q]))[:6])}', fill=(80, 80, 80))
        g.rectangle([x, y, x + W - 1, y + H + 25], outline=(210, 210, 210))
    S.save(CACHE + pack + '.jpg', quality=88)
    print(pack, 'pieces', len(order), 'tris', len(F), 'sheet', S.size)
