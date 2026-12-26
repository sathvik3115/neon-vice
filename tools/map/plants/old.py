"""One record for every plant of the old city: trunks with their crowns, clumps of crossed pictures. Writes .cache/plants/old.npz"""
from common import *
from scipy.spatial import cKDTree
def grounds():
    """all level faces of everything that is not a plant, in squares of 8 m"""
    s=np.where(~np.isin(tex,list(ALL)+list(IVY)))[0]; p=pos[s]; n=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]); l=np.linalg.norm(n,axis=1)+1e-9
    k=(np.abs(n[:,1])/l>.15); p=p[k]; g={}; a=np.floor(p[:,:,[0,2]].min(1)/8).astype(int); b=np.floor(p[:,:,[0,2]].max(1)/8).astype(int)
    for i in range(len(p)):
        for x in range(a[i,0],b[i,0]+1):
            for z in range(a[i,1],b[i,1]+1): g.setdefault((x,z),[]).append(i)
    return p,g
P,G=grounds()
def under(x,z):
    l=G.get((int(np.floor(x/8)),int(np.floor(z/8))))
    if not l: return np.zeros(0)
    q=P[l]; ax,az,bx,bz,cx,cz=q[:,0,0],q[:,0,2],q[:,1,0],q[:,1,2],q[:,2,0],q[:,2,2]
    d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz); d=np.where(np.abs(d)<1e-9,1e-9,d); u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d; v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d; w=1-u-v
    k=(u>-.01)&(v>-.01)&(w>-.01); return np.sort((u*q[:,0,1]+v*q[:,1,1]+w*q[:,2,1])[k])
def ground(x,z,lo,h,share):
    """what the plant stands on: the highest surface in its lower part, else the first one above that, else what is below"""
    y=under(x,z); k=y[(y>lo-1.2)&(y<lo+max(.6,h*share))]
    if len(k): return k[-1]
    k=y[(y>=lo)&(y<lo+h*.8)]
    if len(k): return k[0]
    k=y[(y<=lo)]; return k[-1] if len(k) else np.nan
rec=[] # x,z,ground,top,width,old,trunk,leanx,leanz,tile,cards
s=np.where(np.isin(tex,list(TRUNK)))[0]; l=pieces(s); lo,hi=boxes(s,l); mid=pos[s].reshape(-1,3); L3=np.repeat(l,3); N=l.max()+1
o=np.argsort(L3,kind='stable'); b=np.searchsorted(L3[o],np.arange(N+1)); tr=[]; ti=np.zeros(N,int); tx=np.zeros(N,int); ti[l]=tile[s]; tx[l]=tex[s]
for i in range(N):
    v=mid[o[b[i]:b[i+1]]]; h=hi[i,1]-lo[i,1]; w=max(hi[i,0]-lo[i,0],hi[i,2]-lo[i,2])
    f=v[v[:,1]<=lo[i,1]+max(.05,h*.08)].mean(0); t=v[v[:,1]>=hi[i,1]-max(.05,h*.08)].mean(0); tr.append((f[0],f[2],lo[i,1],hi[i,1],t[0],t[2],w,ALL[tx[i]],ti[i]))
tr=np.array(tr)
# what counts as a trunk stands up; a trunk in pieces is joined along its axis
is_t=(tr[:,3]-tr[:,2]>3)&np.isin(tr[:,7],[189,1999,1998]); print('trunks',is_t.sum(),'by old',{int(k):int(((tr[:,7]==k)&is_t).sum()) for k in (189,1999,1998)})
trunks=tr[is_t]; other=tr[~is_t]
pr=cKDTree(trunks[:,:2]).query_pairs(.35,output_type='ndarray'); print('trunks in one spot',len(pr))
drop=set()
for a,c in pr:
    if tuple(sorted((a,c))) and a not in drop and c not in drop: drop.add(c if trunks[c,3]-trunks[c,2]<=trunks[a,3]-trunks[a,2] else a)
trunks=trunks[[i for i in range(len(trunks)) if i not in drop]]
cards=[]
for t,n in {**LEAF,**LOW}.items():
    q=np.where(tex==t)[0]; l=pieces(q); a,c=boxes(q,l); m=a.shape[0]; tt=np.zeros(m,int); tt[l]=tile[q]
    for i in range(m): cards.append((*((a[i]+c[i])/2),*(c[i]-a[i]),n,tt[i]))
for r in other: cards.append(((r[0]+r[4])/2,(r[2]+r[3])/2,(r[1]+r[5])/2,r[6],r[3]-r[2],r[6],r[7],r[8]))
cards=np.array(cards); print('cards',len(cards))
top=trunks[:,[4,3,5]]; tree=cKDTree(top[:,[0,2]]); own=np.full(len(cards),-1); D=np.hypot(cards[:,3],cards[:,5])
for i,cd in enumerate(cards):
    if cd[6] not in(172,190,229,193,500,2235): continue
    best=1e9
    for k in tree.query_ball_point(cd[[0,2]],7):
        t=trunks[k]; h=t[3]-t[2]
        if cd[1]<t[2]+.5*h or cd[1]>t[3]+7: continue
        d=np.hypot(cd[0]-t[4],cd[2]-t[5])
        if d<best: best=d; own[i]=k
print('cards on trunks',(own>=0).sum(),'trunks with a crown',len(set(own[own>=0])))
for k,t in enumerate(trunks):
    c=cards[own==k]; T1=max([t[3]]+[q[1]+q[4]/2 for q in c]); W=max([0]+[np.hypot(q[3],q[5]) for q in c]); g=ground(t[0],t[1],t[2],t[3]-t[2],.45)
    rec.append((t[0],t[1],g,T1,W,c[0][6] if len(c) else 0,t[7],t[4]-t[0],t[5]-t[1],t[8],len(c),t[2],t[3]))
fr=np.where(own<0)[0]
for n in sorted(set(cards[fr,6])):
    r=fr[cards[fr,6]==n]; r=r[np.argsort(-D[r]*cards[r,4])]; kd=cKDTree(cards[r][:,[0,2]]); done=np.zeros(len(r),bool)
    for i in range(len(r)):
        if done[i]: continue
        a=cards[r[i]]; w=np.hypot(a[3],a[5]); rad=min(2.5,max(.5,.28*w)); g=[j for j in kd.query_ball_point(a[[0,2]],rad) if not done[j] and abs(cards[r[j]][1]-a[1])<max(1.5,a[4]*.6)]
        done[g]=True; c=cards[r[g]]; lo=(c[:,1]-c[:,4]/2).min(); hi=(c[:,1]+c[:,4]/2).max(); W=np.hypot(c[:,3],c[:,5]).max(); x,z=np.average(c[:,0],weights=c[:,4]),np.average(c[:,2],weights=c[:,4])
        rec.append((x,z,ground(x,z,lo,hi-lo,.4),hi,W,n,0,0,0,a[7],len(g),lo,hi))
R=np.array(rec); print('plants',len(R),'without ground',np.isnan(R[:,2]).sum()); np.savez(C+'old.npz',R=R)
H=R[:,3]-R[:,2]; t=R[:,6]>0; print('trees: crown width',np.percentile(R[t,4],[5,25,50,75,95]).round(1),'height',np.percentile(H[t&~np.isnan(H)],[1,5,25,50,75,95,99]).round(1),'foot above ground',np.histogram((R[t,11]-R[t,2]),[-60,-3,-1,0,.3,1,3,10,60]))
for n in sorted(set(R[~t,5])):
    k=(~t)&(R[:,5]==n); print(int(n),k.sum(),'h',np.nanpercentile(H[k],[5,25,50,75,95]).round(1),'w',np.percentile(R[k,4],[5,50,95]).round(1),'cards',np.percentile(R[k,10],[5,50,95]),'hang',np.nanpercentile((R[k,11]-R[k,2]),[2,50,98]).round(1))
