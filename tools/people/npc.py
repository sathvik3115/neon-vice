"""Pictures and garment maps for the people rigged in ~/Downloads/neon-vice-npcs: python3 tools/people/npc.py [ids]
Every texel knows where on the body it lies, so brands are found by place and colour, and badges are drawn in metres.
Writes paint/nvNN.png, paint/nvNN_id.png (garment * 20) and paint/nvNN.json next to the rigs.
Garments: 1 skin 2 hair or hat 3 top 4 under it or sleeves 5 legs 6 shoes 0 leave alone"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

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
    pos = np.full((S, S, 3), np.nan); nor = np.zeros((S, S, 3)); bone = np.full((S, S), -1)
    for t in I:
        a = (UV[t] % 1.0000001) * S - .5; x0, y0 = np.floor(a.min(0)).astype(int) - 1; x1, y1 = np.ceil(a.max(0)).astype(int) + 1
        if x1 - x0 > S / 2 or y1 - y0 > S / 2: continue
        X, Y = np.meshgrid(np.arange(max(x0, 0), min(x1, S - 1) + 1), np.arange(max(y0, 0), min(y1, S - 1) + 1)); d = (a[1, 1] - a[2, 1]) * (a[0, 0] - a[2, 0]) + (a[2, 0] - a[1, 0]) * (a[0, 1] - a[2, 1])
        if abs(d) < 1e-9: continue
        u = ((a[1, 1] - a[2, 1]) * (X - a[2, 0]) + (a[2, 0] - a[1, 0]) * (Y - a[2, 1])) / d; v = ((a[2, 1] - a[0, 1]) * (X - a[2, 0]) + (a[0, 0] - a[2, 0]) * (Y - a[2, 1])) / d; w = 1 - u - v
        m = (u > -.03) & (v > -.03) & (w > -.03)
        if not m.any(): continue
        y, x = Y[m], X[m]; k = np.stack([u[m], v[m], w[m]], 1); pos[y, x] = k @ P[t]; nor[y, x] = k @ N[t]; bone[y, x] = np.bincount(dom[t]).argmax()
    return pos, nor, bone

def fill(a, m):
    """masked texels take what lies around them"""
    if not m.any(): return a
    i = ndi.distance_transform_edt(m, return_distances=False, return_indices=True); o = a[tuple(i)]
    b = ndi.gaussian_filter(o, (3, 3, 0)); o[m] = b[m]; return o

def star(x, y, r, points=5, inner=.45):
    a = np.arctan2(x, y); s = np.pi / points; f = np.abs(((a / s) % 2) - 1); return np.hypot(x, y) < r * (inner + (1 - inner) * f ** 1.6)

for n in [int(x) for x in sys.argv[1:]] or [1, 2, 3, 5, 10, 12, 16, 18, 19, 20]:
    P, N, UV, I, JO, WE, names, im = load(f'{D}rig/nv{n:02d}.glb'); dom = JO[np.arange(len(P)), WE.argmax(1)]; H = P[:, 1].max()
    a = np.asarray(im.resize((S, S), Image.LANCZOS)).astype(float) / 255; pos, nor, bone = raster(P, N, UV, I, dom); on = bone >= 0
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
    ids[on] = ndi.median_filter(ids, 5)[on]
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
