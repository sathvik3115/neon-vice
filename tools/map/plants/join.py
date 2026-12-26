import json,collections,numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
C='/home/vemula/Documents/personal/neon-vice/tools/map/.cache/'
A=np.array(json.load(open('/tmp/nv-plants-pieces.json'))); ID=A[:,0].astype(int); lo=A[:,1:4]; hi=A[:,4:7]
BARK={189,1999}; LEAF={172,190,229,193,500,2235}; LOW={176,1276,1092,940,1126,903,1998}
tr=np.where(np.isin(ID,list(BARK)))[0]; h=hi[tr,1]-lo[tr,1]; print('trunk pieces',len(tr)); 
print('trunk height histogram',np.histogram(h,[0,1,3,6,9,12,15,18,21,25,30,60]))
lf=np.where(np.isin(ID,list(LEAF)))[0]; c=(lo+hi)/2
# leaves whose centre lies in the upper 45 percent of a trunk or above it, within 7 m sideways
t=cKDTree(c[lf][:,[0,2]]); own=collections.Counter(); per=[]; used=set()
for k in tr:
    H=hi[k,1]-lo[k,1]
    if H<3: continue
    q=t.query_ball_point(c[k][[0,2]],7); q=[lf[i] for i in q if c[lf[i],1]>lo[k,1]+.55*H and c[lf[i],1]<hi[k,1]+6]
    used.update(q); cnt=collections.Counter(ID[q].tolist()); key=tuple(sorted(cnt)); own[key]+=1; per.append((k,H,len(q)))
print('crown texture sets on trunks',own.most_common(12)); per=np.array([(p[1],p[2]) for p in per]); print('leaf pieces per trunk pct',np.percentile(per[:,1],[0,10,50,90]))
rest=[i for i in lf if i not in used]; print('leaf pieces on trunks',len(used),'not on trunks',len(rest))
# plants without a trunk: overlapping boxes of the same texture
for tid in sorted(LEAF|LOW):
    r=np.array([i for i in np.where(ID==tid)[0] if i not in used]); 
    if not len(r): continue
    cc=c[r][:,[0,2]]; pr=cKDTree(cc).query_pairs(1.2,output_type='ndarray'); n=len(r); g=coo_matrix((np.ones(len(pr)),(pr[:,0],pr[:,1])),shape=(n,n)) if len(pr) else coo_matrix((n,n)); m,l=connected_components(g,directed=False)
    HH=[hi[r[l==j],1].max()-lo[r[l==j],1].min() for j in range(m)]; print('tex',tid,'pieces',n,'clumps',m,'height',np.percentile(HH,[10,50,90]).round(1))
# duplicates between chunks
u=np.unique(np.round(np.c_[c[tr],h]*2),axis=0); print('distinct trunks',len(u)); print('extent',lo.min(0),hi.max(0))
