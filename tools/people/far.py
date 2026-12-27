"""Distant bodies, step 2: python3 far.py NN in.glb far.npz picture ids outdir [size]
Colours, garment map, normals and joints come over from the original body by place. Writes nvNN_far.glb.npz parts for build.mjs:
NN.bin (positions, normals, uv, joints, weights, index), NN.json, NN.png, NN_id.png"""
import json, sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib.util
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'npc.py')).read(); ns = {'__name__': 'x'}; exec(src[:src.index('for n in [int(x)')], ns); load = ns['load']
nid, glb, npz, pic, idf, out = sys.argv[1:7]; S = int(sys.argv[7]) if len(sys.argv) > 7 else 512
P, N, UV, I, JO, WE, names, im = load(glb); im = Image.open(pic).convert('RGB') if pic != '-' else im; ids = np.asarray(Image.open(idf).convert('L')); col = np.asarray(im).astype(float)
z = np.load(npz); FP, FT, FL = z['P'].astype(float), z['T'], z['L'].astype(float)
# a dense cloud on the original skin: place, direction, colour, garment
t = P[I]; nn = N[I]; uu = UV[I]; ar = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1); rng = np.random.default_rng(1); k = rng.choice(len(I), 700000, p=ar / ar.sum()); a, b = np.sqrt(rng.random(len(k))), rng.random(len(k)); w = np.stack([1 - a, a * (1 - b), a * b], 1)
mix = lambda v: (v[k] * w[..., None]).sum(1); Q, QN, QU = mix(t), mix(nn), mix(uu); QN /= np.linalg.norm(QN, axis=1, keepdims=True) + 1e-9
def look(img, uv):
    h, wd = img.shape[:2]; x = np.clip(((uv[:, 0] % 1) * wd).astype(int), 0, wd - 1); y = np.clip(((uv[:, 1] % 1) * h).astype(int), 0, h - 1); return img[y, x]
QC, QI = look(col, QU), look(ids, QU); K = .03; tree = cKDTree(np.hstack([Q, QN * K])) # facing the same way counts, or the inside of a jacket would shine through
# corners: one for every place and picture position
key, inv = np.unique(np.hstack([FT.reshape(-1, 1), np.round(FL.reshape(-1, 2) * 8192)]).astype(int), axis=0, return_inverse=True); inv = inv.reshape(-1, 3); V = FP[key[:, 0]]; uv = np.zeros((len(key), 2)); uv[inv.ravel()] = FL.reshape(-1, 2)
fn = np.cross(FP[FT[:, 1]] - FP[FT[:, 0]], FP[FT[:, 2]] - FP[FT[:, 0]]); vn = np.zeros_like(FP); np.add.at(vn, FT.ravel(), np.repeat(fn, 3, 0)); vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-9; VN = vn[key[:, 0]]
near = cKDTree(P).query(V, k=4); W = np.zeros((len(V), len(names))); 
for i in range(4): d = 1 / (near[0][:, i] + 1e-4); [np.add.at(W, (np.arange(len(V)), JO[near[1][:, i], c]), WE[near[1][:, i], c] / 255. * d if WE.max() > 1.5 else WE[near[1][:, i], c] * d) for c in range(4)]
top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= tw.sum(1, keepdims=True)
# paint
pos = np.full((S, S, 3), np.nan); nor = np.zeros((S, S, 3)); pv = uv * S - .5
pv[:, 1] = (1 - uv[:, 1]) * S - .5
for f in inv:
    q = pv[f]; x0, y0 = np.floor(q.min(0)).astype(int); x1, y1 = np.ceil(q.max(0)).astype(int); X, Y = np.meshgrid(np.arange(max(0, x0), min(S - 1, x1) + 1), np.arange(max(0, y0), min(S - 1, y1) + 1)); d = (q[1, 1] - q[2, 1]) * (q[0, 0] - q[2, 0]) + (q[2, 0] - q[1, 0]) * (q[0, 1] - q[2, 1])
    if abs(d) < 1e-9: continue
    u = ((q[1, 1] - q[2, 1]) * (X - q[2, 0]) + (q[2, 0] - q[1, 0]) * (Y - q[2, 1])) / d; v = ((q[2, 1] - q[0, 1]) * (X - q[2, 0]) + (q[0, 0] - q[2, 0]) * (Y - q[2, 1])) / d; e = .6 / max(1, np.sqrt(abs(d))); m = (u > -e) & (v > -e) & (1 - u - v > -e); c = np.stack([u[m], v[m], 1 - u[m] - v[m]], 1); pos[Y[m], X[m]] = c @ V[f]; nor[Y[m], X[m]] = c @ VN[f]
on = ~np.isnan(pos[..., 0]); nr = nor[on]; nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-9; g = tree.query(np.hstack([pos[on] + nr * .014, nr * K]), k=15, workers=3)[1] # a little outwards, or trousers show where they lie close under a shirt
gi = QI[g]; most = np.array([np.bincount(r).argmax() for r in gi]); same = (gi == most[:, None]) * (np.cumsum(gi == most[:, None], 1) <= 5); pix = np.zeros((S, S, 3)); pix[on] = (QC[g] * same[..., None]).sum(1) / same.sum(1, keepdims=True); mp = np.zeros((S, S), 'u1'); mp[on] = most
i = ndi.distance_transform_edt(~on, return_distances=False, return_indices=True); pix = pix[tuple(i)]; mp = mp[tuple(i)]
Image.fromarray(pix.clip(0, 255).astype('u1')).save(f'{out}/{nid}.png'); Image.fromarray(mp).save(f'{out}/{nid}_id.png')
uv[:, 1] = 1 - uv[:, 1]
with open(f'{out}/{nid}.bin', 'wb') as fo:
    for q in (V.astype('<f4'), VN.astype('<f4'), uv.astype('<f4'), top.astype('u1'), tw.astype('<f4'), inv.astype('<u4')): fo.write(q.tobytes())
json.dump({'n': len(V), 't': len(inv)}, open(f'{out}/{nid}.json', 'w')); print(nid, 'corners', len(V), 'triangles', len(inv))
