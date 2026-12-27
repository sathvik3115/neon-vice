"""The prop packs as triangles in metres, y up. read(pack, n) -> P (n,3,3), N, U"""
import numpy as np,os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))+'/'; C=ROOT+'tools/map/.cache/props/'
def read(pack,n):
    f=f'{C}{pack}_{n}{"m" if pack=="arabic" else ""}.npz' # the Arabic Street files: z up, a tenth of a metre
    if os.path.exists(f): z=np.load(f); return z['P'],z['N'],z['U']
    V,T,M,F,Q,W=[],[],[],[],[],[]
    for l in open(f'{C}{pack}/model_{n}.obj'):
        if l[:2]=='v ': V.append(tuple(map(float,l.split()[1:4])))
        elif l[:3]=='vt ': T.append(tuple(map(float,l.split()[1:3])))
        elif l[:3]=='vn ': M.append(tuple(map(float,l.split()[1:4])))
        elif l[:2]=='f ':
            c=[[int(v or 0)-1 for v in (x.split('/')+['',''])[:3]] for x in l.split()[1:]]
            for i in range(1,len(c)-1):
                for k in (0,i,i+1): F.append(c[k][0]); Q.append(c[k][1]); W.append(c[k][2])
    V=np.array(V)/(10 if pack=='arabic' else 100); M=np.array(M) if M else M
    if pack=='arabic': V=np.stack([V[:,0],V[:,2],-V[:,1]],1); M=np.stack([M[:,0],M[:,2],-M[:,1]],1) if len(M) else M
    P=V[F].reshape(-1,3,3); U=(np.array(T)[Q] if T else np.zeros((len(F),2))).reshape(-1,3,2); N=(np.array(M)[W] if len(M) else np.zeros((len(F),3))).reshape(-1,3,3)
    a=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); l=np.linalg.norm(a,axis=1); k=l>1e-10; P,U,N,a,l=P[k],U[k],N[k],a[k],l[k]; flat=np.repeat((a/l[:,None])[:,None],3,1); N=np.where(np.linalg.norm(N,axis=2,keepdims=True)>.5,N,flat)
    np.savez(f,P=P,N=N,U=U); return P,N,U
