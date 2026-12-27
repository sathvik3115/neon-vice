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

GAP = []; ARMS = {}; CROTCH = {8: .465, 32: .465}; LINED = {8: 'legs', 32: 'legs', 14: 'top', 19: 'sleeves', 28: 'top', 78: 'coat'} # trouser legs that touch all the way down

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
        c = c if c.any() else d < .075 * H # a hand that touches the thigh has a short way to the waist
        if c.any(): T[b] = np.where(c)[0][dw[c].argmax()]
    for n, t in T.items(): h = np.where((np.linalg.norm(wp - wp[t], axis=1) < .03) & (dw > dw[t] - .06))[0]; r[n] = (wp, dw, h, dijkstra(G, directed=False, indices=h, min_only=True))
    return r

def hang(P, S, g, I):
    H = P[:, 1].max(); J = {}
    mid = lambda a: (np.percentile(a, 3) + np.percentile(a, 97)) / 2
    def tz(y): q = S[(abs(S[:, 1] - y) < .012) & (abs(S[:, 0]) < .08)]; return mid(q[:, 2])
    J['Hips'] = [0, .532 * H, tz(.55 * H) - .008]; J['Spine'] = [0, .60 * H, tz(.60 * H) - .012]; J['Spine1'] = [0, .665 * H, tz(.665 * H) - .018]; J['Spine2'] = [0, .735 * H, tz(.735 * H) - .02]; J['Neck'] = [0, .835 * H, tz(.835 * H) - .005]; J['Head'] = [0, .88 * H, tz(.88 * H)]; J['HeadTop'] = [0, H, J['Head'][2]]
    for s, n in ((1, 'Left'), (-1, 'Right')):
        A = S[S[:, 0] * s > 0]; out = lambda y: np.percentile(A[abs(A[:, 1] - y) < .012][:, 0] * s, 99.5)
        sx = float(np.clip(out(.775 * H) - .034 * H, .085 * H, .125 * H)); sh = np.array([sx * s, .805 * H, tz(.79 * H) - .006])
        wp, dw, _, dh = g[n]; arm = np.isfinite(dh) & (dw > dh - .06 * H) & (wp[:, 0] * s > .05 * H) # rings round the arm, counted from the fingertips
        # the figures have so few corners that a ring of them may sit anywhere: slices through a dense cloud on the skin of the arm instead
        tip = wp[np.nanargmin(np.where(np.isfinite(dh), dh, np.nan))]; t3 = arm[g['wi']][I].sum(1) >= 2; Q = rig.sample(P, I[t3], 60000) if t3.sum() > 20 else A
        e = tip - sh; e /= np.linalg.norm(e); pr = (Q - sh) @ e; Q = Q[pr > -.02]; pr = pr[pr > -.02]
        def cut(c, d, reach=.095):
            for w in (.008, .016, .03):
                q = Q - c; a = q @ d; m = (abs(a) < w) & (np.linalg.norm(q - a[:, None] * d, axis=1) < reach)
                if m.sum() > 60: return np.array([mid(Q[m][:, k]) for k in range(3)])
            return c
        tc = Q[pr > np.percentile(pr, 99.7) - .010].mean(0); hl = .105 * H; d = e
        for _ in range(3): wr = cut(tc - d * hl, d); d = tc - wr; d /= np.linalg.norm(d); d = .5 * d + .5 * e; d /= np.linalg.norm(d)
        line = wr - sh; ln = np.linalg.norm(line); near = sh + line * .53; el = cut(near, line / ln); el = near + np.clip(el - near, -.035, .035); tip = tc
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
    S = rig.sample(P, I, 260000); g0 = surface(P, I); J, H = hang(P, S, g0, I); W0, nm = rig.solve(S, rig.segs(J), .011, P, .455 * H, 1); B = rig.B; W = np.zeros((len(P), len(B)))
    for i, b in enumerate(nm): W[:, rig.BI[b]] = W0[:, i]
    for n2 in ('Left', 'Right'):
        a = J[n2 + 'ForeArm']; d = J[n2 + 'Hand'] - a; t = np.clip((((P - a) @ d) / (d @ d) - .25) / .75, 0, 1); f = W[:, rig.BI[n2 + 'ForeArm']].copy(); W[:, rig.BI[n2 + 'ForeArmTwist']] = f * t; W[:, rig.BI[n2 + 'ForeArm']] = f * (1 - t)
        # fingers move as one: knuckle and middle joint
        h = J[n2 + 'HandMiddle1']; u = J[n2 + 'HandMiddle4'] - h; q = ((P - h) @ u) / (u @ u); f = W[:, rig.BI[n2 + 'Hand']].copy(); a1 = np.clip((q + .12) / .24, 0, 1); a2 = np.clip((q - .36) / .24, 0, 1); W[:, rig.BI[n2 + 'Hand']] = f * (1 - a1); W[:, rig.BI[n2 + 'HandMiddle1']] = f * a1 * (1 - a2); W[:, rig.BI[n2 + 'HandMiddle2']] = f * a2
    # arm or trunk? The skin is one piece, and below the armpit an arm hangs on the trunk only by way of the shoulder: what can be reached from
    # the fingertips without going above the armpit is arm, with sleeve, cuff and thumb
    _, wv = np.unique(np.round(P * 20000).astype(int), axis=0, return_inverse=True); wv = wv.ravel(); nw = wv.max() + 1; pw = np.zeros((nw, 3)); pw[wv] = P; ed = wv[np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]])]
    from scipy.sparse.csgraph import connected_components
    found = {}
    for n2, sg in (('Left', 1), ('Right', -1)):
        sh, hn, tp = J[n2 + 'Arm'], J[n2 + 'Hand'], J[n2 + 'HandMiddle4']; core = (abs(pw[:, 0]) < .06) & (pw[:, 1] > .45 * H) & (pw[:, 1] < .72 * H); eb = J[n2 + 'ForeArm']; ln = np.interp(pw[:, 1], [tp[1] - .02, hn[1], eb[1], sh[1]], [abs(tp[0]), abs(hn[0]), abs(eb[0]), abs(sh[0]) + .01]); seed = np.where((pw[:, 0] * sg > ln + .004) & (pw[:, 1] > tp[1] - .035) & (pw[:, 1] < .66 * H))[0]
        def reached(y):
            m = (pw[:, 1] < y); e = ed[m[ed[:, 0]] & m[ed[:, 1]]]; _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(nw, nw)), directed=False); return m & np.isin(lab, np.unique(lab[seed]))
        ya, own = 0, None
        for y in np.arange(sh[1] + .02, .5 * H, -.01):
            r = reached(y)
            if not (r & core).any() and not (r & (pw[:, 1] < .2 * H)).any(): ya, own = y, r; break
        found[n2] = (ya, own) if ya > .6 * H else (0, None)
    for n2, sg in (('Left', 1), ('Right', -1)):
        sh, hn, tp, eb = J[n2 + 'Arm'], J[n2 + 'Hand'], J[n2 + 'HandMiddle4'], J[n2 + 'ForeArm']; ya, own = found[n2]; cutting = own is None
        if cutting: # the hand is welded to the trousers: the narrowest place between what is surely arm (its outer half) and surely trunk
            ya = found['Right' if n2 == 'Left' else 'Left'][0] or .69 * H; X_ = pw[:, 0] * sg; ln = np.interp(pw[:, 1], [tp[1] - .02, hn[1], eb[1], sh[1]], [abs(tp[0]), abs(hn[0]), abs(eb[0]), abs(sh[0]) + .01]); un = pw[:, 1] < ya
            wp_, dw_, _, dh_ = g0[n2]; ok = np.isfinite(dw_) & np.isfinite(dh_); far_ = np.zeros(nw); far_[wv] = np.where(ok, dw_ - dh_, 0)[g0['wi']] / H # further from the waist than from the fingertips: a hip or a wide jacket behind the arm is not
            A_ = un & (X_ > ln + .004) & (pw[:, 1] > tp[1] - .035) & (far_ > -.03); T_ = un & ((X_ < ln - .085) | (pw[:, 1] < tp[1] - .10) | (far_ < -.12)); e = np.unique(np.sort(ed, 1), axis=0); e = e[(e[:, 0] != e[:, 1]) & un[e[:, 0]] & un[e[:, 1]]]; mx = (X_[e] - ln[e]).mean(1) + .05; cp = np.round(100 * (.35 + np.minimum(abs(mx) / .025, 3))).astype(int); a, t = np.where(A_)[0], np.where(T_)[0]
            big = 10 ** 6; row = np.r_[e[:, 0], e[:, 1], np.full(len(a), nw), t]; col = np.r_[e[:, 1], e[:, 0], a, np.full(len(t), nw + 1)]; G = coo_matrix((np.r_[cp, cp, np.full(len(a) + len(t), big)].astype(np.int32), (row, col)), shape=(nw + 2, nw + 2)).tocsr()
            from scipy.sparse.csgraph import maximum_flow, breadth_first_order
            R_ = G - maximum_flow(G, nw, nw + 1).flow; R_.data[R_.data < 0] = 0; R_.eliminate_zeros(); own = np.zeros(nw + 2, bool); own[breadth_first_order(R_, nw, return_predecessors=False)] = True; own = own[:nw] & un
        GAP.append(f'{ya / H:.2f}' + ('*' if cutting else '')); y = P[:, 1]; ax = P[:, 0] * sg
        if 1:
            own = own & (pw[:, 0] * sg > .03); mine = own[wv]; ARMS[n2] = mine & (P[:, 1] < ya - .02); near = abs(pw[:, 1] - ya) < .10; a_, t_ = pw[own & near][:, 0] * sg, pw[~own & near & (pw[:, 0] * sg > 0)][:, 0] * sg; b = float((np.percentile(a_, 10) + np.percentile(t_, 90)) / 2) if len(a_) and len(t_) else abs(sh[0]) - .03
        up = np.clip((y - ya) / max(.03, sh[1] - ya), 0, 1); lo = b - .02 - .02 * up; hi = b + .035 + .02 * up; k = np.clip((ax - lo) / (hi - lo), 0, 1); k = k * k * (3 - 2 * k); k = np.where(y < ya, mine * 1., k)
        # over the shoulder the share of the arm runs out evenly along the skin, or the bare arm inside a sleeve would stay with the trunk
        kw = np.zeros(nw); kw[wv] = k; X_ = pw[:, 0] * sg; zone = (pw[:, 1] >= ya) & (pw[:, 1] < sh[1] + .10) & (X_ > b - .045) & (X_ < abs(sh[0]) + .055); e = ed[(ed[:, 0] != ed[:, 1])]; c_ = 1 / (np.linalg.norm(pw[e[:, 0]] - pw[e[:, 1]], axis=1) + .004)
        A0 = coo_matrix((np.r_[c_, c_], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(nw, nw)).tocsr(); dg = np.asarray(A0.sum(1)).ravel() + 1e-9
        for _ in range(400): kw = np.where(zone, .1 * 0 + (A0 @ kw) / dg, kw)
        k = np.where(zone[wv], kw[wv], k)
        arm = [i for i, bn in enumerate(B) if bn.startswith(n2) and any(q in bn for q in ('Arm', 'Hand')) ]; rest = [i for i in range(len(B)) if i not in arm]; g = P[:, 0] * sg > 0; A, R = W[:, arm].sum(1), W[:, rest].sum(1); el = J[n2 + 'ForeArm']
        q = ((g & (y < sh[1] + .05)) | mine) & ((y >= ya) | mine | (y > tp[1] - .12)); W[q & (A < .02) & (y >= el[1]), rig.BI[n2 + 'Arm']] += .05; W[q & (A < .02) & (y < el[1]), rig.BI[n2 + 'ForeArm']] += .05; W[q & (R < .02), rig.BI['Spine2']] += .05; A, R = W[:, arm].sum(1), W[:, rest].sum(1); kk = k[:, None]
        for idx, tot, want in ((arm, A, kk), (rest, R, 1 - kk)): W[np.ix_(q, idx)] = W[np.ix_(q, idx)] / (tot[q][:, None] + 1e-9) * want[q]
        W[np.ix_(~g, arm)] = 0
        leg = ~mine & (P[:, 1] < hn[1] + .05); W[np.ix_(leg, arm)] = 0
        none = leg & (W.sum(1) < .02); W[none & (P[:, 1] > J[n2 + 'Leg'][1]), rig.BI[n2 + 'UpLeg']] = 1; W[none & (P[:, 1] <= J[n2 + 'Leg'][1]), rig.BI[n2 + 'Leg']] = 1
    # where the legs part: from there up there is cloth in the middle, height after height
    Sm = S[abs(S[:, 0]) < .010][:, 1]; yc = .50 * H
    while yc > .36 * H and ((Sm > yc - .012) & (Sm < yc)).sum() > 12: yc -= .012
    # each foot, shin and trouser leg to its own side; at the crotch the two legs and the hips share
    yc = CROTCH.get(n, 0) * H or yc
    LG = {n2: [i for i, b in enumerate(B) if b.startswith(n2) and any(q in b for q in ('Leg', 'Foot', 'Toe'))] for n2 in ('Left', 'Right')}
    for n2, sg in (('Left', 1), ('Right', -1)):
        other = LG[n2]; own = LG['Right' if n2 == 'Left' else 'Left']; q = (P[:, 0] * sg < -.006) & (P[:, 1] < yc - .015); W[np.ix_(q, own)] += W[np.ix_(q, other)]; W[np.ix_(q, other)] = 0
    rise = np.clip((P[:, 1] - (yc - .015)) / .08, 0, 1) * np.clip((.60 * H - P[:, 1]) / (.06 * H), 0, 1); mid_ = np.clip(1 - abs(P[:, 0]) / .085, 0, 1); hp = .55 * rise * mid_ * mid_ * (3 - 2 * mid_); tl = W[:, LG['Left'] + LG['Right']].sum(1); share = np.clip(P[:, 0] / .07 + .5, 0, 1)
    q = (P[:, 1] > yc - .015) & (P[:, 1] < .60 * H) & (tl > .01); ul, ur = rig.BI['LeftUpLeg'], rig.BI['RightUpLeg']; near = q & (abs(P[:, 0]) < .06); lft, rgt = W[:, LG['Left']].sum(1), W[:, LG['Right']].sum(1)
    W[np.ix_(near, LG['Left'] + LG['Right'])] = 0; W[near, ul] = (tl * share)[near]; W[near, ur] = (tl * (1 - share))[near]
    give = (tl * hp)[:, None]; W[:, LG['Left'] + LG['Right']] *= (1 - hp)[:, None]; W[:, rig.BI['Hips']] += give[:, 0]
    none = W.sum(1) < 1e-6; W[none, rig.BI['Spine2']] = 1 # nobody without a joint
    W /= W.sum(1, keepdims=True) + 1e-9; t = np.clip((P[:, 1] - .868 * H) / (.03 * H), 0, 1)[:, None]; hd = np.zeros(len(B)); hd[rig.BI['Head']] = 1; m = (abs(P[:, 0]) < .10 * H)[:, None]; W = np.where(m, W * (1 - t) + hd * t, W)
    # triangles from one leg to the other, from a hand to the trousers or from arm to arm would be pulled metres long. Leaving them out opens
    # holes: each side gets its own copy, whose far corners come half way and move with that side
    side = lambda n2: W[:, [i for i, b in enumerate(B) if b.startswith(n2) and any(q in b for q in ('Leg', 'Foot', 'Toe'))]].sum(1) > .5
    top_ = P[I][:, :, 1].max(1); arm_ = np.where(ARMS['Left'], 1, np.where(ARMS['Right'], 2, 0)); leg_ = np.where(side('Left'), 1, np.where(side('Right'), 2, 0)); la, ll = arm_[I], leg_[I]
    mixa = (la.min(1) != la.max(1)) & ((top_ < .60 * H) | ((la == 1).any(1) & (la == 2).any(1))); mixl = ~mixa & (ll == 1).any(1) & (ll == 2).any(1) & (top_ < yc - .02); cutn = int((mixa | mixl).sum()); new = []; ex = []; at = len(P)
    for sel, lab in ((mixa, arm_), (mixl, leg_)):
        for s_ in (0, 1, 2):
            near_ = {}
            for t in I[sel]:
                own_ = [v for v in t if lab[v] == s_]
                for v in t:
                    if own_ and lab[v] != s_: near_.setdefault(v, []).extend(own_)
            f_ = .5 if lab is arm_ else 0; pos = {v: P[v] * (1 - f_) + P[q].mean(0) * f_ for v, q in near_.items()}
            if lab is leg_ and s_:
                for v in pos: pos[v][0] = max(pos[v][0], .002) if s_ == 1 else min(pos[v][0], -.002)
            num = {}
            for t in I[sel]:
                if not any(lab[v] == s_ for v in t): continue
                q = np.array([P[v] if lab[v] == s_ else pos[v] for v in t]); long = max(np.linalg.norm(q[i] - q[i - 1]) for i in range(3))
                if long > (.13 if lab is arm_ and s_ else .30): continue # no flaps on an arm
                if lab is leg_ and (P[t, 1].max() < .25 * H or n == 32 and P[t, 1].min() < .15 * H): continue # between the feet there is nothing to close
                f = []
                for v in t:
                    if lab[v] != s_ and v not in num: num[v] = at + len(ex); ex.append((v, pos[v], W[min(near_[v], key=lambda u: np.linalg.norm(P[u] - P[v]))]))
                    f.append(v if lab[v] == s_ else num[v])
                new.append(f)
    ty = P[I][:, :, 1]; I = I[~(mixa | mixl | ((n == 32) & (ty.min(1) < .11 * H) & (ty.max(1) > .22 * H)))] # one trouser leg of 32 is sewn to the ankle
    if new: I = np.concatenate([I, np.array(new, I.dtype)]); v = [q[0] for q in ex]; P = np.concatenate([P, [q[1] for q in ex]]) if ex else P; N = np.concatenate([N, N[v]]) if ex else N; UV = np.concatenate([UV, UV[v]]) if ex else UV; W = np.concatenate([W, [q[2] for q in ex]]) if ex else W
    if n in LINED: # the pack has no inner side here, and one looks into it: a lining, the same triangles the other way round
        v_ = P[:, 1] < .56 * H if LINED[n] == 'legs' else W[:, [i for i, b in enumerate(B) if any(q in b for q in ('Arm', 'Shoulder'))]].sum(1) > .3 if LINED[n] == 'sleeves' else ((P[:, 1] > .40 * H) & (P[:, 1] < .84 * H)) | ((LINED[n] == 'top') & (ARMS['Left'] | ARMS['Right'])[np.minimum(np.arange(len(P)), len(ARMS['Left']) - 1)])
        t_ = I[v_[I].all(1)]; u_, k_ = np.unique(t_, return_inverse=True); I = np.concatenate([I, (k_.reshape(-1, 3) + len(P))[:, ::-1].astype(I.dtype)]); P, N, UV, W = np.concatenate([P, P[u_]]), np.concatenate([N, -N[u_]]), np.concatenate([UV, UV[u_]]), np.concatenate([W, W[u_]])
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
    d.text((5, 5), f'{n}', (0, 0, 200)); im.save(name + '_dbg.png'); n0 = GAP[-2:]; return f'{len(I)} {note} cut {cutn} crotch {yc / H:.2f} armpits {n0[0]} {n0[1]}'

if __name__ == '__main__':
    for n in [int(x) for x in sys.argv[1:]] or [n for n in range(1, 101) if n not in OUT]:
        try: print(n, one(n), flush=True)
        except Exception as e: print(n, 'FAILED', repr(e)[:160], flush=True)
