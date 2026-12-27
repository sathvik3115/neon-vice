"""The beach pack, whose things all sit in one model: cut apart by distance. python3 -I beach.py draws them by number."""
import sys,os,numpy as np
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path[:0]=[R+'/animals',R+'/map/plants']
from packs import read,clean,islands,C,SRC
def things(gap=9.,n=0):
    """list of (P n,3,3 in metres y up, U) sorted from left to right; the pack's units are centimetres"""
    P,N,U,F=read('psx-beach-environment-props-pack',n); F=clean(P,F); I=islands(P,F,1e2); m=I.max()+1; lo=np.array([P[F[I==i]].reshape(-1,3).min(0) for i in range(m)]); hi=np.array([P[F[I==i]].reshape(-1,3).max(0) for i in range(m)]); par=np.arange(m)
    def r(i):
        while par[i]!=i: i=par[i]
        return i
    for i in range(m):
        k=np.where(((lo[i]-gap<hi)&(hi[i]+gap>lo)).all(1))[0]
        for j in k: par[r(i)]=r(j)
    g=np.array([r(i) for i in range(m)]); out=[]
    for x in np.unique(g): k=np.isin(I,np.where(g==x)[0]); out.append((P[F[k]]/100,U[F[k]],N[F[k]]))
    return sorted(out,key=lambda q:(round(q[0][...,2].mean()/6),q[0][...,0].mean()))
if __name__=='__main__':
    from draw import draw; from PIL import Image,ImageDraw; from concurrent.futures import ProcessPoolExecutor
    t=np.asarray(Image.open(SRC+'psx-beach-environment-props-pack/Atlas texture Beach Assets 1.png').convert('RGBA'),float)/255
    def one(a):
        i,(P,U,N)=a; p=P.reshape(-1,3); lo,hi=p.min(0),p.max(0); q=P-(lo+hi)/2; yaw=.6; tl=.35; e=q.reshape(-1,3); x=e[:,0]*np.cos(yaw)-e[:,2]*np.sin(yaw); z=e[:,0]*np.sin(yaw)+e[:,2]*np.cos(yaw); y=e[:,1]*np.cos(tl)-z*np.sin(tl); s=min(200/max(np.ptp(x),.05),170/max(np.ptp(y),.05)); tt=t.copy(); im,_=draw(q,U,np.zeros(len(P),int),[tt],(220,200),s,(x.min()+x.max())/2,y.min()-.03/s*200*.3,yaw=yaw,tilt=tl,cut=.3,ss=2); o=Image.fromarray((np.clip(im[...,:3]*im[...,3:]+(1-im[...,3:])*.8,0,1)*255).astype(np.uint8)); ImageDraw.Draw(o).text((3,3),f'{i} '+'x'.join(f'{v:.2f}' for v in hi-lo)+f' {len(P)}t',fill='red'); return o
    T=things(); print(len(T)); 
    with ProcessPoolExecutor(6) as p: L=list(p.map(one,enumerate(T[:117])))
    c=9; S=Image.new('RGB',(c*220,-(-len(L)//c)*200),'white'); [S.paste(m,(i%c*220,i//c*200)) for i,m in enumerate(L)]; S.save(C+'beach.jpg',quality=88); print(S.size)
