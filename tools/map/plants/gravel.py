"""Gravel Rally tree pack: every file holds all pieces of one material. Reads them once, joins what stands in one place."""
import numpy as np,os
from common import C
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
D=C+'gravel/'
def load(n):
    f=C+f'gravel_{n}.npz'
    if os.path.exists(f): z=np.load(f); return z['V'],z['T'],z['F'],z['U']
    V,T,F,U=[],[],[],[]
    for l in open(D+f'model_{n}.obj'):
        if l[0]=='v':
            if l[1]==' ': V.append(tuple(map(float,l.split()[1:4])))
            elif l[1]=='t': T.append(tuple(map(float,l.split()[1:3])))
        elif l[0]=='f':
            c=[x.split('/') for x in l.split()[1:]]
            for i in range(1,len(c)-1):
                F.append([int(c[j][0])-1 for j in (0,i,i+1)]); U.append([int(c[j][1])-1 for j in (0,i,i+1)] if len(c[0])>1 and c[0][1] else [0,0,0])
    V,T,F,U=np.array(V),np.array(T if T else [[0,0]]),np.array(F),np.array(U)
    a=np.linalg.norm(np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]),axis=1); k=a>1e-9*np.ptp(V,0).max()**2; F,U=F[k],U[k]
    np.savez(f,V=V,T=T,F=F,U=U); return V,T,F,U
def split(V,F):
    q=np.unique(np.round(V/ (np.ptp(V,0).max()*2e-6)).astype(np.int64),axis=0,return_inverse=True)[1].ravel()[F]; n=q.max()+1
    g=coo_matrix((np.ones(len(q)*2),(np.r_[q[:,0],q[:,1]],np.r_[q[:,1],q[:,2]])),shape=(n,n)); return np.unique(connected_components(g,directed=False)[1][q[:,0]],return_inverse=True)[1].ravel()
if __name__=='__main__':
    for n in range(17):
        V,T,F,U=load(n); l=split(V,F); u=T[U].reshape(-1,2); 
        print(n,'tris',len(F),'pieces',l.max()+1,'tris/piece',np.percentile(np.bincount(l),[5,50,95]),'box',V.min(0).round(1),V.max(0).round(1),'uv',u.min(0).round(2),u.max(0).round(2))
