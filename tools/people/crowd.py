"""Crowd: every person once more with 256 triangles, colours at the corners, on one common skeleton. python3 tools/people/crowd.py
Writes ~/Downloads/neon-vice-npcs/crowd/crowd.bin and .json for build.mjs."""
import glob, json, os, subprocess, sys
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
D = os.path.expanduser('~/Downloads/neon-vice-npcs/'); C = os.path.expanduser('~/Downloads/neon-vice-chars/'); HERE = os.path.dirname(os.path.abspath(__file__)); W = D + 'crowd/'; os.makedirs(W, exist_ok=True)
src = open(HERE + '/npc.py').read(); ns = {'__name__': 'x'}; exec(src[:src.index('for n in [int(x)')], ns); load = ns['load']; import struct
def bones(fn): b = open(fn, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); J = j['skins'][0]['joints']; par = {c: i for i, x in enumerate(j['nodes']) for c in x.get('children', [])}; return [{'t': j['nodes'][i]['translation'], 'p': J.index(par[i]) if par.get(i) in J else -1} for i in J]
def rest(bs):
    R = np.zeros((len(bs), 3))
    for i, b in enumerate(bs): R[i] = np.array(b['t']) + (R[b['p']] if b['p'] >= 0 else 0)
    return R
def parts(fn, m):
    r = open(fn, 'rb').read(); n, t = m['n'], m['t']; o = 0; out = []
    for ty, c, k in (('<f4', 3, n), ('<f4', 3, n), ('<f4', 2, n), ('u1', 4, n), ('<f4', 4, n), ('<u4', 3, t)): z = np.frombuffer(r, ty, c * k, o).reshape(-1, c); o += z.nbytes; out.append(z)
    return out
L = []
for f in sorted(glob.glob(D + 'far/*.json')): i = os.path.basename(f)[:2]; L.append((i, *parts(f[:-5] + '.bin', json.load(open(f))), Image.open(f[:-5] + '.png'), Image.open(f[:-5] + '_id.png'), rest(bones(f'{D}rig/nv{i}.glb' if os.path.exists(f'{D}rig/nv{i}.glb') else f'{C}game0/nv{i}.glb'))))
for f in sorted(glob.glob(D + 'retro/r*.json')):
    i = os.path.basename(f)[:4]
    if int(i[1:]) in (7, 9, 16, 33, 46): continue
    m = json.load(open(f)); L.append((i, *parts(f[:-5] + '.bin', m), Image.open(f[:-5] + '.png'), None, rest(m['bones'])))
for f in glob.glob(W + '*'): os.remove(f)
for i, P, N, UV, J, Wt, I, *_ in L: # one corner for one place
    _, a, v = np.unique(np.round(P * 500).astype(int), axis=0, return_index=True, return_inverse=True); T = v.ravel()[I]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])]
    open(W + i + '.raw', 'wb').write(np.array([len(a), len(T)], '<u4').tobytes() + P[a].astype('<f4').tobytes() + T.astype('<u4').tobytes())
print(subprocess.run(['node', HERE + '/crowd_reduce.mjs', W], capture_output=True, text=True).stdout)
base = next(l for l in L if l[0] == '13'); BR = base[-1] * (1.8 / base[1][:, 1].max()); K = 768; rng = np.random.default_rng(2); lin = ns['lin']; lum = ns['lum']
pos, nor, col, ids, jo, wt, meds = [], [], [], [], [], [], []
for i, P, N, UV, J, Wt, I, im, idm, R in L:
    r = open(W + f'{i}.raw', 'rb').read(); n0 = np.frombuffer(r, '<u4', 1)[0]; V = np.frombuffer(r, '<f4', n0 * 3, 8).reshape(-1, 3).astype(float); T = np.fromfile(W + f'{i}.idx', '<u4').reshape(-1, 3)[:256].astype(int); s = 1.8 / P[:, 1].max(); P = P * s; R = R * s; V = V * s; col8 = np.asarray(im.convert('RGB')).astype(float) / 255; h, w = col8.shape[:2]; idp = np.asarray(idm) if idm else None
    t, uu, nn = P[I], UV[I], N[I]; ar = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1); k = rng.choice(len(I), 120000, p=ar / ar.sum()); a, b = np.sqrt(rng.random(len(k))), rng.random(len(k)); q = np.stack([1 - a, a * (1 - b), a * b], 1); mix = lambda v: (v[k] * q[..., None]).sum(1); Q, U, M = mix(t), mix(uu), mix(nn); M /= np.linalg.norm(M, axis=1, keepdims=True) + 1e-9
    px = lambda A: A[np.clip((U[:, 1] % 1 * A.shape[0]).astype(int), 0, A.shape[0] - 1), np.clip((U[:, 0] % 1 * A.shape[1]).astype(int), 0, A.shape[1] - 1)]
    CC = lin(px(col8)); CI = np.round(px(idp) / 20).astype(int) if idp is not None else np.zeros(len(Q), int); tree = cKDTree(np.hstack([Q, M * .05]))
    F = V[T]; fn = np.cross(F[:, 1] - F[:, 0], F[:, 2] - F[:, 0]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-9; vn = np.zeros_like(V); np.add.at(vn, T.ravel(), np.repeat(fn, 3, 0)); vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-9
    c = F.reshape(-1, 3); ce = np.repeat(F.mean(1), 3, 0); inn = c + (ce - c) * .30; g = tree.query(np.hstack([inn, np.repeat(fn, 3, 0) * .05]), k=40)[1]
    gi = CI[g]; maj = np.array([np.bincount(r, minlength=9).argmax() for r in gi]); same = (gi == maj[:, None])[..., None]; cc = (CC[g] * same).sum(1) / same.sum(1)
    nv = cKDTree(P).query(c, k=1)[1]; j2, w2 = J[nv][:, :2].astype(int), Wt[nv][:, :2].astype(float); w2 /= w2.sum(1, keepdims=True)
    fin = np.array([(15 <= x < 30) or (39 <= x < 54) for x in range(54)]); hand = np.where(np.arange(54) < 30, 10, 34); j2 = np.where(fin[j2], hand[j2], j2) # fingers move with the hand
    p = c + ((BR - R)[j2] * w2[..., None]).sum(1); med = [0] * 9
    for u in (3, 4, 5): med[u] = float(np.median(lum(CC[CI == u]))) if (CI == u).sum() > 50 else .2
    pad = K - len(p); f = lambda A, v=0: np.concatenate([A, np.full((pad,) + A.shape[1:], v, A.dtype)]); pos.append(f(p)); nor.append(f(vn[T.ravel()] * .6 + np.repeat(fn, 3, 0) * .4)); col.append(f(cc)); ids.append(f(maj)); jo.append(f(j2)); wt.append(f(w2[:, 0])); meds.append(med)
out = [np.concatenate(x) for x in (pos, nor, col, ids, jo, wt)]; g8 = lambda x: (x.clip(0, 1) ** (1 / 2.2) * 255 + .5).astype('u1')
with open(W + 'crowd.bin', 'wb') as f:
    for x in (out[0].astype('<f4'), (out[1].clip(-1, 1) * 127).round().astype('i1'), g8(out[2]), out[3].astype('u1'), out[4].astype('u1'), (out[5] * 255).round().astype('u1')): f.write(x.tobytes())
json.dump({'corners': K, 'who': [l[0] for l in L], 'med': [[round(v, 4) for v in m] for m in meds], 'rest': BR.round(5).ravel().tolist()}, open(W + 'crowd.json', 'w')); print(len(L), 'people')
