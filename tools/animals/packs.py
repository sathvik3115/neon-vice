"""The owner's animal packs as welded meshes in metres, y up, nose along +Z, feet on the ground, middle of the body at x 0.
load(pack, n) -> P (v,3), N, U, F (t,3). Nothing of the packs is run; run this with python3 -I."""
import numpy as np,os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))+'/'; C=ROOT+'tools/map/.cache/animals/'; SRC=os.path.expanduser('~/Downloads/neon-vice-wave2/src/')
def read(pack,n):
    f=f'{C}{pack}_{n}.npz'
    if os.path.exists(f): z=np.load(f); return z['P'],z['N'],z['U'],z['F']
    V,T,M,F=[],[],[],[]
    for l in open(f'{SRC}{pack}/model_{n}.obj',errors='replace'):
        if l[:2]=='v ': V.append(l.split()[1:4])
        elif l[:3]=='vt ': T.append(l.split()[1:3])
        elif l[:3]=='vn ': M.append(l.split()[1:4])
        elif l[:2]=='f ':
            q=[int(t.split('/')[0])-1 for t in l.split()[1:]]
            for k in range(1,len(q)-1): F.append((q[0],q[k],q[k+1]))
    V=np.array(V,float); U=np.array(T,float) if T else np.zeros((len(V),2)); M=np.array(M,float); F=np.array(F); os.makedirs(C,exist_ok=True); np.savez(f,P=V,N=M,U=U,F=F); return V,M,U,F
def turn(P,a): c,s=np.cos(a),np.sin(a); return np.stack([P[:,0]*c+P[:,2]*s,P[:,1],P[:,2]*c-P[:,0]*s],1)
def heading(P):
    """angle that brings the long axis onto z with the left and right halves alike, nose forward"""
    q=P-P.mean(0); best=None
    from math import pi
    def odd(a):
        t=turn(q,a); x=t[:,0]-(np.percentile(t[:,0],1)+np.percentile(t[:,0],99))/2; h=np.histogram2d(t[:,2],np.abs(x),bins=(24,12),range=((-1,1),(0,.4)),weights=np.sign(x))[0]; return np.abs(h).sum()/len(t)+3*np.std(t[:,0])
    A=np.linspace(0,pi,181)[:-1]; a=min(A,key=odd); a=min(np.linspace(a-.03,a+.03,25),key=odd); return a
LEFT={('dogs-big-pack-v2',n) for n in (1,2,4,5,6,11,12,14,16,17)}|{('cartoon-cats-pack',n) for n in range(13)} # stand with the nose the other way
def load(pack,n):
    P,N,U,F=read(pack,n); a=heading(P)+(np.pi if (pack,n) in LEFT else 0); c=P.mean(0); P=turn(P-c,a); N=turn(N,a); P[:,1]-=P[:,1].min()
    paws=P[P[:,1]<.03*np.ptp(P[:,1])]; P[:,0]-=(np.percentile(P[:,0],2)+np.percentile(P[:,0],98))/2; P[:,2]-=(paws[:,2].min()+paws[:,2].max())/2; return P,N,U,clean(P,F)
def clean(P,F):
    """the files are triangle strips: without their empty and double triangles"""
    a=np.linalg.norm(np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]),axis=1); F=F[a>1e-10]; _,i=np.unique(np.sort(F,1),axis=0,return_index=True); return F[np.sort(i)]
def islands(P,F,eps=5e4):
    """number of the connected piece of every triangle, largest first"""
    _,w=np.unique(np.round(P*eps),axis=0,return_inverse=True); w=w.reshape(-1); f=w[F]; par=np.arange(w.max()+1)
    for _ in range(200):
        m=par[f].min(1); q=par.copy(); np.minimum.at(q,f.reshape(-1),np.repeat(m,3)); q=q[q]
        if (q==par).all(): break
        par=q
    l=par[f[:,0]]; u,i,c=np.unique(l,return_inverse=True,return_counts=True); r=np.empty(len(u),int); r[np.argsort(-c)]=np.arange(len(u)); return r[i]
def strips(P,F,eps=5e4):
    """fur strips without a mask: small sheets with open borders that hang on the body along an edge of three triangles"""
    _,w=np.unique(np.round(P*eps),axis=0,return_inverse=True); f=w.reshape(-1)[F]; E=np.sort(f[:,[0,1,1,2,2,0]].reshape(-1,2),1); _,e,c=np.unique(E,axis=0,return_inverse=True,return_counts=True); e=e.reshape(-1,3); two=c==2
    par=np.arange(len(F)); 
    for _ in range(400):
        m=np.full(len(c),1<<40); np.minimum.at(m,e.reshape(-1),np.repeat(par,3)); q=np.minimum(par,np.where(two[e],m[e],1<<40).min(1))
        if (q==par).all(): break
        par=q
    n=np.bincount(par,minlength=len(F))[par]; o=np.zeros(len(F),bool); o[par[(c[e]==1).any(1)]]=True; return o[par]&(n<120)
