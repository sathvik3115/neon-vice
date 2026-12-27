# Takes the chosen cars out of FREE 1950s Car Variety Pack.zip (unpacked OBJ in .cache/w/fifties; `pack.py load fifties` first)
# and writes .cache/w/bike_<id>.bin in metres, front to +Z. They stand at 45 degrees and share one object per material.
import sys,numpy as np
import pack
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
W=pack.W
CARS={'siesta':8,'mirage':7,'corsair':12,'pinewood':0,'homestead':10,'dowager':6,'cadenza':3,'oldcab':4,'postjeep':14,'provider':13,'wanderer':11,'marlowe':1,'packstone':2,'hornbeam':9,'oldpolice':5,'fairhaven':15}
if len(sys.argv)>1: CARS={k:CARS[k] for k in sys.argv[1:]}
def main():
    z=np.load(W+'/fifties.npz');P,T,N,O=z['P'].astype(np.float64),z['T'],z['N'],z['O']
    e=np.stack([np.linalg.norm(P[:,a]-P[:,b],axis=1) for a,b in((0,1),(1,2),(2,0))],1).max(1);A=np.linalg.norm(np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]),axis=1)
    keep=(e<620)&~((O>84)&(O<100)) # 85 to 99 repeat the windows of 84
    P,N,O,e,A=P[keep],N[keep],O[keep],e[keep],A[keep]
    # pieces of one material are strung together by thin triangles: those that tie two pieces are dropped, thin ones within a panel stay
    thin=(e>12)&(A/np.maximum(e,1e-6)**2<0.004)
    q=np.round(P.reshape(-1,3)*20).astype(np.int64);q=np.concatenate([q,np.repeat(O,3)[:,None]],1);_,v=np.unique(q,axis=0,return_inverse=True);v=v.reshape(-1,3);n=v.max()+1
    b=v[~thin];_,c=connected_components(coo_matrix((np.ones(len(b)*2),(np.concatenate([b[:,0],b[:,1]]),np.concatenate([b[:,1],b[:,2]]))),shape=(n,n)),directed=False)
    c=c[v];keep=~thin|((c[:,0]==c[:,1])&(c[:,1]==c[:,2]));print('thin',thin.sum(),'dropped',(~keep).sum())
    P,N,O,e=P[keep],N[keep],O[keep],e[keep]
    small=e<150;np.savez(W+'/fifties_c.npz',P=P[small].astype(np.float32),T=np.zeros((small.sum(),3,2)),N=np.zeros((1,3)),O=O[small]);_,L,_=pack.clusters('fifties_c',14)
    cnt=np.bincount(L);C=P[small].mean(1)
    old=CENTRES
    a=np.radians(135);R=lambda q:np.stack([q[...,0]*np.cos(a)-q[...,2]*np.sin(a),q[...,1],q[...,0]*np.sin(a)+q[...,2]*np.cos(a)],-1)
    for k,i in CARS.items():
        c=np.array(old[i]);best=min((l for l in range(len(cnt)) if cnt[l]>3000),key=lambda l:np.abs(((P[small][L==l][:,:,[0,2]].max((0,1))+P[small][L==l][:,:,[0,2]].min((0,1)))/2-c)).sum())
        s=R(P[small][L==best]).reshape(-1,3);lo,hi=s.min(0)-1,s.max(0)+1;q=R(P);w=((q>lo)&(q<hi)).all((1,2));p=q[w];o=O[w]
        p=(p-[(lo[0]+hi[0])/2,lo[1]+1,(lo[2]+hi[2])/2])/100;p[:,:,0]*=-1;p[:,:,2]*=-1;p=p.astype(np.float32)
        with open(f'{W}/bike_{k}.bin','wb') as f: f.write(np.int32(len(p)).tobytes()+p.tobytes()+np.zeros_like(p).tobytes()+o.astype(np.int32).tobytes()+np.zeros((len(p),3),np.uint8).tobytes())
        print(k,len(p),'size',np.ptp(p.reshape(-1,3),axis=0).round(2))
CENTRES={6:(177,2558),8:(184,2),7:(841,1061),12:(2090,1036),0:(2073,1853),10:(200,1014),3:(853,1842),4:(1520,2567),14:(1509,1031),13:(880,182),11:(2278,189),1:(190,1850),2:(850,2560),9:(1515,150),5:(1515,1850),15:(2070,2580)}
main()
