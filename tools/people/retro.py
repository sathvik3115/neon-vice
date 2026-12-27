"""The 100 Retro pack on the 54 joint skeleton: python3 -I tools/people/retro.py [numbers]
They stand with hanging arms, so the joints are looked for here; weights and the turn into the T-pose are those of rig.py
(~/Downloads/neon-vice-npcs/scripts). Writes retro/rNNN.bin, .json, .png for build.mjs and retro/rNNN_dbg.png."""
import importlib.util, io, json, os, re, sys, zipfile
import numpy as np
from PIL import Image, ImageDraw
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

D = os.path.expanduser('~/Downloads/neon-vice-npcs/'); spec = importlib.util.spec_from_file_location('rig', D + 'scripts/rig.py'); rig = importlib.util.module_from_spec(spec); spec.loader.exec_module(rig)
Z = zipfile.ZipFile(os.path.expanduser('~/Downloads/assets-vc/100 Retro PS1 Style Low Poly NPC Pack.zip'))
PNG = {int(re.match(r'T_PS1_(\d+)_', n).group(1)): n for n in Z.namelist() if n.endswith('.png')}
OUT = {4, 74, 55, 89, 90, 91, 92, 93, 94, 96, 97, 98, 99, 100, 42, 73, 86, 88, 85} # fantasy, laboratory, night clothes; the lead's list by name

FIXED = []
LOOSE = {14, 54, 56, 61, 87}; LONG = {14, 61}

def obj(n):
    V, T, NN, F = [], [], [], []
    for l in Z.read(f'model_{n - 1}.obj').decode('latin1').splitlines():
        p = l.split()
        if not p: continue
        if p[0] == 'v': V.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': T.append([float(x) for x in p[1:3]])
        elif p[0] == 'vn': NN.append([float(x) for x in p[1:4]])
        elif p[0] == 'f':
            c = [tuple(int(q) - 1 if q else 0 for q in (w.split('/') + ['', ''])[:3]) for w in p[1:]]
            for i in range(1, len(c) - 1): F.append([c[0], c[i], c[i + 1]])
    F = np.array(F); key, inv = np.unique(F.reshape(-1, 3), axis=0, return_inverse=True); V = np.array(V); T = np.array(T); NN = np.array(NN)
    return V[key[:, 0]], NN[key[:, 2]], np.stack([T[key[:, 1], 0], 1 - T[key[:, 1], 1]], 1), inv.reshape(-1, 3)

def surface(P, I):
    """distances along the skin: from the waist, and from the fingertips of either hand"""
    H = P[:, 1].max(); _, wi = np.unique(np.round(P * 4000).astype(int), axis=0, return_inverse=True); wi = wi.ravel(); m = wi.max() + 1; wp = np.zeros((m, 3)); wp[wi] = P; e = wi[np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]])]; e = e[e[:, 0] != e[:, 1]]
    # pieces that lie on each other but share no corner are sewn together
    from scipy.spatial import cKDTree
    from scipy.sparse.csgraph import connected_components
    L = np.linalg.norm(wp[e[:, 0]] - wp[e[:, 1]], axis=1); G = coo_matrix((L, (e[:, 0], e[:, 1])), shape=(m, m)); _, lab = connected_components(G, directed=False); big = np.bincount(lab).argmax(); add = []
    T = cKDTree(wp[lab == big]); ix = np.where(lab == big)[0]
    for c in np.unique(lab):
        if c == big: continue
        q = np.where(lab == c)[0]; d, j = T.query(wp[q]); k = np.argsort(d)[:max(2, len(q) // 4)]; add += [(q[a], ix[j[a]], d[a] + .004) for a in k if d[a] < .06]
    if add: add = np.array(add); e = np.concatenate([e, add[:, :2].astype(int)]); L = np.concatenate([L, add[:, 2]])
    G = coo_matrix((L, (e[:, 0], e[:, 1])), shape=(m, m)).tocsr(); waist = np.where((abs(wp[:, 1] - .56 * H) < .05 * H) & (abs(wp[:, 0]) < .075 * H))[0]; dw = dijkstra(G, directed=False, indices=waist, min_only=True); r = {'wi': wi}
    T = {}
    for n, s in (('Left', 1), ('Right', -1)):
        c = np.isfinite(dw) & (wp[:, 1] > .34 * H) & (wp[:, 1] < .62 * H) & (wp[:, 0] * s > .08 * H); c &= wp[:, 0] * s > .80 * (wp[c, 0] * s).max(); T[n] = np.where(c)[0][dw[c].argmax()]
    # an elbow that stands out wider than the hand passes for the fingertips: the lower side is right, the other looks in the mirrored place
    a, b = sorted(T, key=lambda n: wp[T[n], 1])
    if wp[T[b], 1] > .49 * H and wp[T[b], 1] - wp[T[a], 1] > .035 * H:
        d = np.where(np.isfinite(dw) & (wp[:, 0] * wp[T[a], 0] < 0), np.linalg.norm(wp - wp[T[a]] * [-1, 1, 1], axis=1), 9.); c = (d < .075 * H) & (dw > dw[T[b]] + .02) # further along the arm than the elbow
        T[b] = np.where(c)[0][dw[c].argmax()] if c.any() else d.argmin() # a hand that touches the thigh: the nearest to the mirrored fingertips
    for n, t in T.items(): h = np.where((np.linalg.norm(wp - wp[t], axis=1) < .03) & (dw > dw[t] - .06))[0]; r[n] = (wp, dw, h, dijkstra(G, directed=False, indices=h, min_only=True))
    return r

def hang(P, S, g):
    H = P[:, 1].max(); J = {}
    mid = lambda a: (np.percentile(a, 3) + np.percentile(a, 97)) / 2
    def tz(y): q = S[(abs(S[:, 1] - y) < .012) & (abs(S[:, 0]) < .08)]; return mid(q[:, 2])
    J['Hips'] = [0, .532 * H, tz(.55 * H) - .008]; J['Spine'] = [0, .60 * H, tz(.60 * H) - .012]; J['Spine1'] = [0, .665 * H, tz(.665 * H) - .018]; J['Spine2'] = [0, .735 * H, tz(.735 * H) - .02]; J['Neck'] = [0, .835 * H, tz(.835 * H) - .005]; J['Head'] = [0, .88 * H, tz(.88 * H)]; J['HeadTop'] = [0, H, J['Head'][2]]
    for s, n in ((1, 'Left'), (-1, 'Right')):
        A = S[S[:, 0] * s > 0]; out = lambda y: np.percentile(A[abs(A[:, 1] - y) < .012][:, 0] * s, 99.5)
        sx = float(np.clip(out(.775 * H) - .034 * H, .085 * H, .125 * H)); sh = np.array([sx * s, .805 * H, tz(.79 * H) - .006])
        wp, dw, _, dh = g[n]; arm = np.isfinite(dh) & (dw > dh - .06 * H) & (wp[:, 0] * s > .05 * H) # rings round the arm, counted from the fingertips
        def ring(t):
            for w in (.018, .03, .05, .08):
                q = wp[arm & (abs(dh - t * H) < w * H)]
                if len(q) > 5: return np.array([mid(q[:, 0]), mid(q[:, 1]), mid(q[:, 2])])
            return None
        tip = wp[np.nanargmin(np.where(np.isfinite(dh), dh, np.nan))]; L = np.linalg.norm(tip - sh); wr = ring(.105); el = ring(.105 + .5 * (L / H - .105))
        if wr is None: wr = sh + (tip - sh) * .765
        if el is None: el = sh + (wr - sh) * .54
        # so few corners that a ring may sit almost anywhere: a wrist lies a hand from the fingertips, an elbow about half way
        if not .080 * H < np.linalg.norm(tip - wr) < .135 * H: wr = sh + (tip - sh) * .765
        u1 = np.linalg.norm(el - sh); u2 = np.linalg.norm(wr - el); line = wr - sh; ln = np.linalg.norm(line)
        if not .44 < u1 / (u1 + u2) < .62 or u1 + u2 > ln * 1.12:
            t = ((A - sh) @ line) / ln ** 2; near = sh + line * .53; q = A[(abs(t - .53) < .03) & (np.linalg.norm(A - near, axis=1) < .075)]; el = np.array([mid(q[:, k]) for k in range(3)]) if len(q) > 40 else near; el = near + np.clip(el - near, -.03, .03); FIXED.append(n)
        el = el + [0, 0, -.004]
        J[n + 'Shoulder'] = [.022 * s, sh[1] + .012, J['Spine2'][2] + .02]; J[n + 'Arm'] = sh; J[n + 'ForeArm'] = el; J[n + 'Hand'] = wr; J[n + 'ForeArmTwist'] = (el + wr) / 2
        u = tip - wr; hl = np.linalg.norm(u); u /= hl; w = np.array([0, 0, 1.])
        for i, nm in enumerate(('Index', 'Middle', 'Ring', 'Pinky')):
            b = wr + u * hl * .50 + w * (.027 - .018 * i); r = hl * (.50, .52, .48, .40)[i]
            for k, t in enumerate((0, .46, .74, 1.)): J[f'{n}Hand{nm}{k + 1}'] = b + u * r * t
        tb = wr + u * hl * .16 + w * .024
        for k, t in enumerate((0, .36, .68, 1.)): J[f'{n}HandThumb{k + 1}'] = tb + (u * .75 + w * .5) * hl * .5 * t
        def lg(y): q = A[(abs(A[:, 1] - y) < .012) & (A[:, 0] * s < .13 * H)]; return np.array([mid(q[:, 0]), y, mid(q[:, 2])])
        k = lg(.285 * H); k[2] += .004; a = lg(.095 * H); a = np.array([a[0], .05 * H, a[2] - .008]); J[n + 'UpLeg'] = [.052 * H * s, .503 * H, tz(.52 * H)]; J[n + 'Leg'] = k; J[n + 'Foot'] = a
        ft = P[(P[:, 1] < .05 * H) & (P[:, 0] * s > 0)]; tp = ft[ft[:, 2] > ft[:, 2].max() - .02].mean(0); hl2 = ft[:, 2].min(); J[n + 'ToeBase'] = np.array([a[0] + (tp[0] - a[0]) * .62, .016 * H, hl2 + .70 * (tp[2] - hl2)]); J[n + 'ToeEnd'] = [tp[0], .012 * H, tp[2]]
    return {k: np.array(v, float) for k, v in J.items()}, H

def one(n):
    P, N, UV, I = obj(n); lo, hi = P.min(0), P.max(0); s = 1.78 / (hi[1] - lo[1]); P = (P - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) * s
    ft = P[P[:, 1] < .06]; an = P[(P[:, 1] > .12) & (P[:, 1] < .2)]
    if ((ft[:, 2].max() - an[:, 2].max()) < (an[:, 2].min() - ft[:, 2].min())) != (n in (10, 13)): # wide trousers hide the shoes of these two
        P[:, [0, 2]] *= -1; N[:, [0, 2]] *= -1
    P[:, 2] -= (an[:, 2].max() + an[:, 2].min()) / 2 * 0
    S = rig.sample(P, I, 260000); g0 = surface(P, I); J, H = hang(P, S, g0); W0, nm = rig.solve(S, rig.segs(J), .011, P, .455 * H, 1); B = rig.B; W = np.zeros((len(P), len(B)))
    for i, b in enumerate(nm): W[:, rig.BI[b]] = W0[:, i]
    for n2 in ('Left', 'Right'):
        a = J[n2 + 'ForeArm']; d = J[n2 + 'Hand'] - a; t = np.clip((((P - a) @ d) / (d @ d) - .25) / .75, 0, 1); f = W[:, rig.BI[n2 + 'ForeArm']].copy(); W[:, rig.BI[n2 + 'ForeArmTwist']] = f * t; W[:, rig.BI[n2 + 'ForeArm']] = f * (1 - t)
        # fingers move as one: knuckle and middle joint
        h = J[n2 + 'HandMiddle1']; u = J[n2 + 'HandMiddle4'] - h; q = ((P - h) @ u) / (u @ u); f = W[:, rig.BI[n2 + 'Hand']].copy(); a1 = np.clip((q + .12) / .24, 0, 1); a2 = np.clip((q - .36) / .24, 0, 1); W[:, rig.BI[n2 + 'Hand']] = f * (1 - a1); W[:, rig.BI[n2 + 'HandMiddle1']] = f * a1 * (1 - a2); W[:, rig.BI[n2 + 'HandMiddle2']] = f * a2
    # arm or trunk? along the surface the waist is only to be had by way of the shoulder
    wi = g0['wi']
    for n2, sg in (('Left', 1), ('Right', -1)):
        wp, dw, _, dh = g0[n2]; ok = np.isfinite(dh) & np.isfinite(dw); x = np.where(ok, dw - dh + .03 * H, 0); far = wp[:, 1] < J[n2 + 'Arm'][1] - .03; k = np.where(ok, np.clip(x / (.07 * H) + .5, 0, 1), .5)[wi]; k = k * k * (3 - 2 * k); ok = ok[wi]
        arm = [i for i, b in enumerate(B) if b.startswith(n2) and any(q in b for q in ('Arm', 'Hand')) ]; rest = [i for i in range(len(B)) if i not in arm]
        A, R = W[:, arm].sum(1), W[:, rest].sum(1); g = P[:, 0] * sg > 0
        # nothing to take from: the upper arm, or the chest
        W[ok & g & (k > .5) & (A < .02), rig.BI[n2 + 'Arm']] += .05; W[ok & g & (k <= .5) & (R < .02), rig.BI['Spine1']] += .05; A, R = W[:, arm].sum(1), W[:, rest].sum(1); q = ok & g
        low = q & (P[:, 1] < J[n2 + 'Arm'][1] - .05 * H); kk = k[:, None]
        for sel, idx, tot, want in ((low, arm, A, kk), (low, rest, R, 1 - kk)): v = W[np.ix_(sel, idx)] / (tot[sel][:, None] + 1e-9) * want[sel]; W[np.ix_(sel, idx)] = v
        if n in LOOSE: # wide short sleeves hang beside the arm without touching it: they belong to it by place
            sh, el = J[n2 + 'Arm'], J[n2 + 'ForeArm']; u = np.clip((abs(P[:, 0]) - (abs(sh[0]) - .055)) / .06, 0, 1) * np.clip((sh[1] + .07 - P[:, 1]) / .05, 0, 1); hn = J[n2 + 'Hand']; dn = np.clip((sh[1] - P[:, 1]) / (sh[1] - hn[1]), 0, 1); u *= np.where(dn > .5, abs(P[:, 0]) > abs(sh[0]) + .015 + .02 * dn, 1); q = g & (P[:, 1] > (hn[1] - .03 if n in LONG else el[1] - .02)) & (P[:, 1] < sh[1] + .07) & ((P[:, 1] > el[1] - .02) | (u > 0)); u = np.maximum(u, W[:, arm].sum(1)); A, R = W[:, arm].sum(1), W[:, rest].sum(1)
            W[q & (A < .02) & (P[:, 1] < el[1]), rig.BI[n2 + 'ForeArm']] += .05; W[q & (A < .02) & (P[:, 1] >= el[1]), rig.BI[n2 + 'Arm']] += .05; W[q & (R < .02), rig.BI['Spine2']] += .05; A, R = W[:, arm].sum(1), W[:, rest].sum(1); W[np.ix_(q, arm)] *= (u / (A + 1e-9))[q][:, None]; W[np.ix_(q, rest)] *= ((1 - u) / (R + 1e-9))[q][:, None]
        W[np.ix_(~g, arm)] = 0
    W /= W.sum(1, keepdims=True) + 1e-9; t = np.clip((P[:, 1] - .868 * H) / (.03 * H), 0, 1)[:, None]; hd = np.zeros(len(B)); hd[rig.BI['Head']] = 1; m = (abs(P[:, 0]) < .10 * H)[:, None]; W = np.where(m, W * (1 - t) + hd * t, W)
    P2, N2, Q = rig.canon(P, N, W, J); H2 = P2[:, 1].max(); reach = [(P2[:, 0] * q).max() / H2 for q in (1, -1)]; lost = int(((abs(P2[:, 0]) > .21 * H2) & (P2[:, 1] < .66 * H2)).sum()); bad = min(reach) < .36 or max(reach) > .56 or lost > 6; note = f'reach {reach[0]:.2f} {reach[1]:.2f} stray {lost}' + (' BAD' if bad else ''); top = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, top, 1); w /= w.sum(1, keepdims=True)
    name = f'{D}retro/r{n:03d}'
    with open(name + '.bin', 'wb') as f:
        for q in (P2.astype('<f4'), N2.astype('<f4'), UV.astype('<f4'), top.astype('u1'), w.astype('<f4'), I.astype('<u4')): f.write(q.tobytes())
    # the skeleton in the order of the library, each joint relative to the one above
    json.dump({'n': len(P2), 't': len(I), 'name': re.sub(r'T_PS1_\d+_(.*)_BaseColor.*', r'\1', PNG[n]), 'head': round(float(P2[:, 1].max()), 4), 'fz': .1, 'bones': [{'n': b, 'p': rig.BI[rig.PAR[b]] if rig.PAR[b] else -1, 't': [round(float(v), 5) for v in (Q[b] - (Q[rig.PAR[b]] if rig.PAR[b] else 0))]} for b in B]}, open(name + '.json', 'w'))
    Image.open(io.BytesIO(Z.read(PNG[n]))).convert('RGB').save(name + '.png')
    im = Image.new('RGB', (420, 380), 'white'); d = ImageDraw.Draw(im); q = S[::60]
    for p in q: d.point((105 + p[0] * 190, 370 - p[1] * 195), (170, 170, 170))
    for b in B:
        if rig.PAR[b]: a, c = J[rig.PAR[b]], J[b]; d.line([(105 + a[0] * 190, 370 - a[1] * 195), (105 + c[0] * 190, 370 - c[1] * 195)], (220, 0, 0), 1)
    for p in P2: d.point((310 + p[0] * 118, 370 - p[1] * 195), (0, 0, 0))
    d.text((5, 5), f'{n}', (0, 0, 200)); im.save(name + '_dbg.png'); fx = ' '.join(FIXED); FIXED.clear(); return f'{len(I)} {note} elbow set: {fx or "none"}'

if __name__ == '__main__':
    for n in [int(x) for x in sys.argv[1:]] or [n for n in range(1, 101) if n not in OUT]:
        try: print(n, one(n), flush=True)
        except Exception as e: print(n, 'FAILED', repr(e)[:160], flush=True)
