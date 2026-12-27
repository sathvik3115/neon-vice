"""Pictures and garment maps for the people rigged in ~/Downloads/neon-vice-npcs: python3 tools/people/npc.py [ids]
Every texel knows where on the body it lies, so brands are found by place and colour, and badges are drawn in metres.
Writes paint/nvNN.png, paint/nvNN_id.png (garment * 20) and paint/nvNN.json next to the rigs.
Garments: 1 skin 2 hair or hat 3 top 4 under it or sleeves 5 legs 6 shoes 0 leave alone"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components

D = os.path.expanduser('~/Downloads/neon-vice-npcs/')
S = 1024
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
lum = lambda c: c @ np.array([.2126, .7152, .0722])

def load(fn):
    b = open(fn, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bn = b[28 + n:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.frombuffer(bn, t, a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
    p = j['meshes'][0]['primitives'][0]; A = p['attributes']; iv = j['bufferViews'][j['images'][0]['bufferView']]; o = iv.get('byteOffset', 0)
    names = [j['nodes'][i]['name'] for i in j['skins'][0]['joints']]
    return acc(A['POSITION']).astype(float), acc(A['NORMAL']).astype(float), acc(A['TEXCOORD_0']).astype(float), acc(p['indices']).astype(int).reshape(-1, 3), acc(A['JOINTS_0']).astype(int), acc(A['WEIGHTS_0']).astype(float), names, Image.open(io.BytesIO(bn[o:o + iv['byteLength']])).convert('RGB')

def raster(P, N, UV, I, dom):
    """where on the body each texel lies"""
    pos = np.full((S, S, 3), np.nan); nor = np.zeros((S, S, 3)); bone = np.full((S, S), -1); tri = np.full((S, S), -1)
    for ti, t in enumerate(I):
        a = (UV[t] % 1.0000001) * S - .5; x0, y0 = np.floor(a.min(0)).astype(int) - 1; x1, y1 = np.ceil(a.max(0)).astype(int) + 1
        if x1 - x0 > S / 2 or y1 - y0 > S / 2: continue
        X, Y = np.meshgrid(np.arange(max(x0, 0), min(x1, S - 1) + 1), np.arange(max(y0, 0), min(y1, S - 1) + 1)); d = (a[1, 1] - a[2, 1]) * (a[0, 0] - a[2, 0]) + (a[2, 0] - a[1, 0]) * (a[0, 1] - a[2, 1])
        if abs(d) < 1e-9: continue
        u = ((a[1, 1] - a[2, 1]) * (X - a[2, 0]) + (a[2, 0] - a[1, 0]) * (Y - a[2, 1])) / d; v = ((a[2, 1] - a[0, 1]) * (X - a[2, 0]) + (a[0, 0] - a[2, 0]) * (Y - a[2, 1])) / d; w = 1 - u - v
        m = (u > -.03) & (v > -.03) & (w > -.03)
        if not m.any(): continue
        y, x = Y[m], X[m]; k = np.stack([u[m], v[m], w[m]], 1); pos[y, x] = k @ P[t]; nor[y, x] = k @ N[t]; bone[y, x] = np.bincount(dom[t]).argmax(); tri[y, x] = ti
    return pos, nor, bone, tri

def fill(a, m):
    """masked texels take what lies around them"""
    if not m.any(): return a
    i = ndi.distance_transform_edt(m, return_distances=False, return_indices=True); o = a[tuple(i)]
    b = ndi.gaussian_filter(o, (3, 3, 0)); o[m] = b[m]; return o

def joined(n, I): return connected_components(coo_matrix((np.ones(len(I) * 2), (np.r_[I[:, 0], I[:, 1]], np.r_[I[:, 1], I[:, 2]])), shape=(n, n)), directed=False)[1]
def pieces(n, P, I):
    """which piece of clothing a triangle was sewn into: loose shells of the mesh where top and legs are two of them, else pieces of the picture"""
    if n in (1, 12): w = np.unique(np.round(P * 20000).astype(int), axis=0, return_inverse=True)[1].ravel(); return joined(w.max() + 1, w[I])[w][I[:, 0]]
    return joined(len(P), I)[I[:, 0]]
def whole(n, ids, a, like, T, head, hand, foot, arm, leg, trunk, tri, P, I, H):
    """Bones do not know where a shirt ends: thigh bones reach into its tails, hands into the cuffs, the neck into the collar. Every piece is one garment."""
    on = tri >= 0; pc = pieces(n, P, I); k = np.where(on, pc[tri], -1); m = pc.max() + 1; skin = like & (arm | leg | head)
    kind = np.zeros(ids.shape, int); kind[trunk | arm] = 1; kind[leg] = 2; kind[foot] = 3; kind[hand] = 4; kind[head] = 5
    v = np.stack([np.bincount(k[on & (kind == q)], minlength=m) for q in range(6)], 1); best = v.argmax(1); lo, hi = np.full(m, 9.), np.zeros(m); y = P[I].mean(1)[:, 1] / H; np.minimum.at(lo, pc, y); np.maximum.at(hi, pc, y)
    best[(lo < .30) & (hi > .40) & (hi < .66)] = 2; best[(lo > .40) & (hi > .66) & (best != 5) & (best != 4)] = 1; best[hi < .10] = 3
    best[(best == 5) & (hi < .925) & (lo > .8) & np.isin(n, (3, 5))] = 1 # collars hang on the neck
    b = np.where(on, best[k], 0); o = ids.copy(); armv = np.bincount(k[on & arm], minlength=m) > .55 * np.maximum(1, v.sum(1)); st = np.where(armv, 4 if n == 3 else 3, 3)
    top = (b == 1) & ~(hand & (n == 12)); far = np.linalg.norm(a - T, axis=-1) > .30
    under = (np.bincount(k[on & (ids == 4) & trunk], minlength=m) > .35 * np.maximum(1, v.sum(1)))[k] & on
    f = top & ~skin & np.isin(ids, (5, 6, 2, 1, 3, 4)) & ~((ids == 4) & trunk); o[f] = st[k][f]
    if n != 3: o[top & hand & far] = 0
    o[under & top & ~skin] = 4
    if n == 5: o[top & (head | trunk) & (lum(a) > lum(T) + .22) & (np.nan_to_num(P[I].mean(1)[tri][..., 1]) > H * .8)] = 4 # the shirt collar
    if n == 5: o[head & ~like & (np.nan_to_num(P[I].mean(1)[tri][..., 1]) < H * .885) & (lum(a) < lum(T) + .22) & on] = 3
    isl = joined(len(P), I)[I[:, 0]]; q = isl.max() + 1; e = np.where(on, isl[tri], 0); shoe = (np.bincount(e[on & foot], minlength=q) > .5 * np.maximum(1, np.bincount(e[on], minlength=q)))[e] & on
    o[(b == 2) & ~skin & ~shoe] = 5; o[(b == 3) | shoe] = 6; return o

def star(x, y, r, points=5, inner=.45):
    a = np.arctan2(x, y); s = np.pi / points; f = np.abs(((a / s) % 2) - 1); return np.hypot(x, y) < r * (inner + (1 - inner) * f ** 1.6)

for n in [int(x) for x in sys.argv[1:]] or [1, 2, 3, 5, 10, 12, 16, 18, 19, 20]:
    P, N, UV, I, JO, WE, names, im = load(f'{D}rig/nv{n:02d}.glb'); dom = JO[np.arange(len(P)), WE.argmax(1)]; H = P[:, 1].max()
    a = np.asarray(im.resize((S, S), Image.LANCZOS)).astype(float) / 255; pos, nor, bone, tri = raster(P, N, UV, I, dom); on = bone >= 0
    x, y, z = (np.nan_to_num(pos[..., k], nan=-9) for k in range(3)); part = np.array([0] * 54 + [0]); g = lambda *w: np.isin(bone, [i for i, b in enumerate(names) if any(b.startswith(q) or b[4:].startswith(q) or b[5:].startswith(q) for q in w)])
    head, hand, foot = g('Head', 'Neck'), g('Hand') & on, g('Foot', 'ToeBase'); leg = g('UpLeg', 'Leg') & ~foot; arm = g('Arm', 'ForeArm', 'Shoulder') & ~hand; trunk = g('Spine', 'Hips')
    # skin: the colour between the eyes and the mouth
    face = head & (nor[..., 2] > .5) & (abs(x) < .035) & (y > H * .90) & (y < H * .925); sk = np.median(a[face], 0) if face.sum() > 20 else np.array([.75, .55, .45])
    ch = lambda c: c / (c.sum(-1, keepdims=True) + .05); like = (np.linalg.norm(ch(a) - ch(sk), axis=-1) < .062) & (lum(a) > lum(sk) * .35) & (lum(a) < lum(sk) * 1.9)
    like = ndi.binary_opening(ndi.median_filter(like.astype('u1'), 5) > 0, iterations=1)
    bare = {10: arm | leg, 12: arm | leg, 16: arm, 19: arm, 20: arm}.get(n, np.zeros((S, S), bool)) | head | hand | (trunk & (y > H * .82)); like &= bare # who shows skin where
    T, L = np.median(a[trunk & ~like & (y > H * .62)], 0), np.median(a[leg & ~like], 0); low = trunk & (y < H * .56) & (np.linalg.norm(a - L, axis=-1) < np.linalg.norm(a - T, axis=-1))
    ids = np.zeros((S, S), 'u1'); ids[head] = 2; ids[head & like] = 1; ids[trunk | arm] = 3; ids[low | leg] = 5; ids[foot] = 6; ids[(arm | leg | trunk) & like & ((arm | leg) | (y > H * .8))] = 1; ids[hand] = 1
    if n in (12, 10): ids[arm & (abs(x) < .3) & (ids == 1) & (lum(a) < lum(sk) * .6)] = 3
    if n == 3: ids[arm & (ids == 3)] = 4
    if n in (3, 5): ids[trunk & (nor[..., 2] > .3) & (abs(x) < .07) & (np.linalg.norm(a - T, axis=-1) > .28) & (ids == 3)] = 4
    if n == 2: ids[head & (np.linalg.norm(a - T, axis=-1) < .2)] = 3 # the hood
    if n in (1, 2, 3, 5, 12): ids = whole(n, ids, a, like, T, head, hand, foot, arm, leg, trunk, tri, P, I, H)
    if n == 10: # one skin all over, but a white shirt on purple shorts
        z_ = (trunk | leg) & (y > H * .40) & (y < H * .62) & ~like; ids[z_] = np.where(np.linalg.norm(a - T, axis=-1) < np.linalg.norm(a - L, axis=-1), 3, 5)[z_]
    if n in (10, 12): ids[(leg | foot) & (y < H * .2) & (ids == 5)] = 0 # socks
    ids[on] = ndi.median_filter(ids, 5)[on]
    if n in (3, 5): back = on & (z < 0) & ((trunk | head)) & (y > H * .78) & (y < H * (.885 if n == 5 else .862)) & (lum(a) < lum(T) + .22); ids[back] = 3 # the collar, not the neck
    if n in (10, 12): # pictures in hundreds of scraps, with the black between them in every rim: rims take after the nearest clean place on the body
        core = on & (ndi.distance_transform_edt(on) > 3.5) & (head | (lum(a) > lum(sk) * .5) | (n == 12) & (ids == 3) & (lum(a) > lum(T) * .6)); c, e = np.argwhere(core)[::2], np.argwhere(on & ~core); d, q = cKDTree(pos[c[:, 0], c[:, 1]]).query(pos[e[:, 0], e[:, 1]], distance_upper_bound=.03, workers=4); ok = np.isfinite(d); e, c = e[ok], c[q[ok]]
        E, C = (e[:, 0], e[:, 1]), (c[:, 0], c[:, 1]); ok = ~head[E] & ~head[C] & (y[E] < H * .82) # on a head eyes, lips and hair are dark too
        E, C = (E[0][ok], E[1][ok]), (C[0][ok], C[1][ok]); a[E] = a[C]; ids[E] = ids[C]
    # ---- brands
    kill = np.zeros((S, S), bool); grow = lambda m, k: ndi.binary_dilation(m, iterations=k)
    if n == 12: kill = grow((ids == 3) & (lum(a) > lum(T) + .13), 3) & on
    if n in (1, 2): f = foot & on; med = np.median(a[f], 0); kill = grow(f & (np.linalg.norm(a - ndi.median_filter(a, (25, 25, 1)), axis=-1) > .10), 2) & f
    cop = n in (18, 19, 20)
    if cop:
        sh = (trunk | arm | (head & (y < H * .865))) & ~like & (y > H * .615); kill = grow(sh & (np.linalg.norm(a - T, axis=-1) > .10), 3) & sh
        cap = head & (y > H * .945) & ~like & (n == 18); C = np.median(a[cap], 0) if cap.any() else T; kill |= grow(cap & (np.linalg.norm(a - C, axis=-1) > .16), 3) & cap
    a = np.where(kill[..., None], T * (.94 + .12 * ndi.gaussian_filter(np.random.default_rng(1).random((S, S)), 1.2)[..., None]) if n == 12 else fill(a, kill), a)
    if cop:
        gold, dark, pink, teal, cream = (np.array(c) for c in ([.86, .66, .25], [.07, .09, .17], [.93, .33, .55], [.15, .62, .66], [.95, .88, .74]))
        def put(m, c, k=1.): a[m] = a[m] * (1 - k) + c * k
        front = (nor[..., 2] > .25) & trunk
        by = H * .755; u, v = x - .088, y - by; put(front & (np.hypot(u, v) < .034), dark); put(front & star(u, v, .034), gold); put(front & (np.hypot(u, v) < .010), pink)
        put(front & (abs(x + .088) < .034) & (abs(y - by + .004) < .0065), gold)
        for s in (1, -1): # a sunset over the sea on the shoulder, seen from outside when the arm hangs
            q = (nor[..., 1] > .35) & arm & ~like & (x * s > 0); cx = (abs(x) - (.285 if n == 18 else .235)); r = np.hypot(cx, z - np.nanmedian(np.where(q & (abs(cx) < .02), z, np.nan))) if (q & (abs(cx) < .02)).any() else np.full((S, S), 9.); w = z - np.nanmedian(np.where(q & (abs(cx) < .02), z, np.nan))
            put(q & (r < .043), gold); put(q & (r < .039), dark); put(q & (r < .030) & (cx < .004), pink); put(q & (np.hypot(cx - .004, w) < .015) & (cx < .004), cream); put(q & (r < .030) & (cx >= .004), teal)
        if n == 18: q = head & (nor[..., 2] > .3) & (y > H * .95); c = H * .972; put(q & (np.hypot(x, y - c) < .024), dark); put(q & star(x, y - c, .024), gold)
        ids[ids == 3] = 0; ids[ids == 5] = 0; ids[ids == 6] = 0; ids[ids == 2] = 0
    if n == 16: ids[(ids == 3) | (ids == 5) | (ids == 4)] = 0 # camouflage stays as it is
    # texels between the pieces take their neighbours', or seams would show
    out = ~on; i = ndi.distance_transform_edt(out, return_distances=False, return_indices=True); near = ndi.binary_dilation(on, iterations=6) & out
    a = np.where(near[..., None], a[tuple(i)], a); ids = np.where(near, ids[tuple(i)], ids)
    l = lum(lin(a.clip(0, 1))); med = [0] + [float(np.median(l[(ids == k) & on])) if ((ids == k) & on).sum() > 50 else .2 for k in range(1, 9)]
    os.makedirs(D + 'paint', exist_ok=True); Image.fromarray((a.clip(0, 1) * 255 + .5).astype('u1')).save(f'{D}paint/nv{n:02d}.png'); Image.fromarray(ids * 20).save(f'{D}paint/nv{n:02d}_id.png')
    json.dump({'id': f'{n:02d}', 'simple': True, 'head': round(float(H), 4), 'eye': [-.032, .032, round(H * .932, 4)], 'eh': [.012, .005], 'mouth': [0, round(H * .895, 4), .026], 'lid': [.5, .3, .25], 'fz': round(float(P[P[:, 1] > H * .9][:, 2].max()), 4), 'med': [round(m, 4) for m in med]}, open(f'{D}paint/nv{n:02d}.json', 'w'))
    print(n, 'H %.2f' % H, 'skin', (sk * 255).astype(int), 'texels', {k: int((ids == k).sum()) for k in range(7)}, 'repainted', int(kill.sum()))
