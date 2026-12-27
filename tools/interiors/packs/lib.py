"""Reads the interior packs (OBJ without material files) and splits them into single pieces of furniture."""
import os, re, glob
import numpy as np
from PIL import Image, ImageDraw
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

SRC = os.path.expanduser('~/Downloads/neon-vice-wave2/src/')
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
CACHE = HERE + '.cache/'
UP = {'policestation': 'y', 'old-bar': 'z', 'food-bar': 'z', 'garage': 'z', 'hospital-furnitures-collection': 'y',
      'clothing-store': 'y', 'simple-indoor-assets-pack': 'y', 'simple-shops-interiors-demo-scene': 'y',
      'old-school-cafe-3d-motel': 'y', '60-s-office-props': 'z', 'retro-office-pack': 'z'}

def read(path):
    """positions, uvs, triangles (vertex ids), triangle uv ids (-1 = none)."""
    V, T, F, FT = [], [], [], []
    with open(path, errors='replace') as h:
        for l in h:
            if l.startswith('v '): V.append(l.split()[1:4])
            elif l.startswith('vt '): T.append(l.split()[1:3])
            elif l.startswith('f '):
                c = [q.split('/') for q in l.split()[1:]]
                v = [int(q[0]) for q in c]
                t = [int(q[1]) if len(q) > 1 and q[1] else 0 for q in c]
                for k in range(1, len(c) - 1):
                    F.append((v[0], v[k], v[k + 1])); FT.append((t[0], t[k], t[k + 1]))
    V = np.array(V, np.float64).reshape(-1, 3)
    T = np.array(T, np.float32).reshape(-1, 2)
    F = np.array(F, np.int64).reshape(-1, 3); FT = np.array(FT, np.int64).reshape(-1, 3)
    F = np.where(F > 0, F - 1, F + len(V))
    FT = np.where(FT > 0, FT - 1, np.where(FT < 0, FT + len(T), -1))
    return V, T, F, FT

def load(pack, skip=()):
    """The whole pack as one soup: V (Y up), corner uvs (n,3,2), tris, model id per tri. Zero-area stitching tris dropped."""
    files = sorted(glob.glob(SRC + pack + '/model_*.obj'), key=lambda f: int(re.findall(r'(\d+)\.obj', f)[0]))
    Vs, Us, Fs, Ms, base = [], [], [], [], 0
    for f in files:
        mid = int(re.findall(r'(\d+)\.obj', f)[0])
        if mid in skip: continue
        V, T, F, FT = read(f)
        if not len(F): continue
        uv = np.zeros((len(F), 3, 2), np.float32)
        if len(T):
            ok = (FT >= 0).all(1); uv[ok] = T[FT[ok]]
        Vs.append(V); Us.append(uv); Fs.append(F + base); Ms.append(np.full(len(F), mid)); base += len(V)
    V = np.concatenate(Vs); uv = np.concatenate(Us); F = np.concatenate(Fs); M = np.concatenate(Ms)
    if UP[pack] == 'z': V = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1)
    span = np.ptp(V, axis=0).max()
    P = V[F]
    area = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1)
    keep = area > (span * 3e-6) ** 2
    return V, uv[keep], F[keep], M[keep]

def pieces(V, F, M, gap=0.004, big=0.3):
    """Item id per triangle: connected parts, then parts whose boxes touch (gap as a share of the pack's size)."""
    span = np.ptp(V, axis=0).max()
    key = np.round(V / (span * 2e-5)).astype(np.int64)
    _, weld = np.unique(key, axis=0, return_inverse=True)
    W = weld[F]; n = W.max() + 1
    i = np.concatenate([W[:, 0], W[:, 1]]); j = np.concatenate([W[:, 1], W[:, 2]])
    _, lab = connected_components(coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)), directed=False)
    c = lab[W[:, 0]]; u, c = np.unique(c, return_inverse=True); k = len(u)
    P = V[F]
    lo = np.full((k, 3), np.inf); hi = np.full((k, 3), -np.inf)
    np.minimum.at(lo, c, P.min(1)); np.maximum.at(hi, c, P.max(1))
    g = span * gap
    wide = (hi - lo)[:, [0, 2]].max(1) > span * big   # walls and floors: each on its own, they would join everything
    order = np.argsort(lo[:, 0])
    par = np.arange(k)
    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]; a = par[a]
        return a
    lo_s, hi_s = lo[order], hi[order]
    for a in range(k):
        end = np.searchsorted(lo_s[:, 0], hi_s[a, 0] + g, side='right')
        if end <= a + 1: continue
        if wide[order[a]]: continue
        m = ((lo_s[a + 1:end] <= hi_s[a] + g) & (hi_s[a + 1:end] >= lo_s[a] - g)).all(1) & ~wide[order[a + 1:end]]
        ra = find(order[a])
        for b in order[a + 1:end][m]:
            rb = find(b)
            if rb != ra: par[rb] = ra
    root = np.array([find(a) for a in range(k)])
    u, item = np.unique(root, return_inverse=True)
    return item[c]

def texture(path):
    return np.asarray(Image.open(path).convert('RGB').resize((256, 256)))

def splat(P, uv, M, textures, w, h, n=26000, yaw=0.65, pitch=0.42, seed=1):
    """Point drawing of triangles (k,3,3) with their textures; textures: {model: array or colour}."""
    rng = np.random.default_rng(seed)
    a = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1)
    if a.sum() <= 0: return Image.new('RGB', (w, h), (245, 245, 245))
    i = rng.choice(len(P), n, p=a / a.sum())
    r = rng.random((n, 2)); s = r.sum(1) > 1; r[s] = 1 - r[s]
    b = np.stack([1 - r.sum(1), r[:, 0], r[:, 1]], 1)
    X = (P[i] * b[:, :, None]).sum(1); U = (uv[i] * b[:, :, None]).sum(1)
    N = np.cross(P[i, 1] - P[i, 0], P[i, 2] - P[i, 0]); N /= np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]
    C = np.zeros((n, 3))
    for m in np.unique(M[i]):
        q = M[i] == m; t = textures.get(int(m), (200, 200, 200)) if isinstance(textures, dict) else textures
        if isinstance(t, np.ndarray):
            th, tw = t.shape[:2]
            C[q] = t[((1 - U[q, 1]) % 1 * (th - 1)).astype(int), (U[q, 0] % 1 * (tw - 1)).astype(int)]
        else: C[q] = t
    c, s_ = np.cos(yaw), np.sin(yaw); A = np.array([[c, 0, s_], [0, 1, 0], [-s_, 0, c]])
    c, s_ = np.cos(pitch), np.sin(pitch); R = np.array([[1, 0, 0], [0, c, -s_], [0, s_, c]]) @ A
    q = X @ R.T; nn = N @ R.T
    lo = q.min(0); hi = q.max(0)
    k = min((w - 8) / max(hi[0] - lo[0], 1e-9), (h - 8) / max(hi[1] - lo[1], 1e-9))
    x = ((q[:, 0] - (lo[0] + hi[0]) / 2) * k + w / 2).astype(int).clip(0, w - 2)
    y = (h / 2 - (q[:, 1] - (lo[1] + hi[1]) / 2) * k).astype(int).clip(0, h - 2)
    o = np.argsort(q[:, 2])
    sh = 0.55 + 0.45 * np.abs(nn @ np.array([0.35, 0.6, 0.72]))
    im = np.full((h, w, 3), 245, np.uint8)
    col = (C[o] * sh[o, None]).clip(0, 255).astype(np.uint8)
    for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)):
        im[y[o] + dy, x[o] + dx] = col
    return Image.fromarray(im)

PALETTE = [(214, 80, 70), (70, 140, 200), (90, 170, 90), (230, 180, 60), (150, 90, 180), (60, 180, 180), (230, 120, 160), (150, 150, 150), (170, 120, 70), (60, 70, 100)]
