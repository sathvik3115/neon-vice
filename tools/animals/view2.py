import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from view import *
def fins(n,P,U,F):
    """fur strips: triangles that lie on strokes of the mask"""
    t=np.asarray(Image.open(f'{SRC}dogs-big-pack-v2/{DOGS[n]}.png').convert('L').resize((512,512),Image.BOX),float)/255; b=np.array([[1/3,1/3,1/3],[.6,.2,.2],[.2,.6,.2],[.2,.2,.6],[.9,.05,.05],[.05,.9,.05],[.05,.05,.9]]); q=np.einsum('sk,tkc->tsc',b,U[F]); v=t[np.clip(((1-q[...,1])*512).astype(int),0,511),np.clip((q[...,0]*512).astype(int),0,511)]; return v.min(1)<.75
def shot(a):
    n,P,N,U,F,k=a; F=F[k]; e=max(np.ptp(P[:,2]),np.ptp(P[:,1])*1.3)
    im,_=draw(P[F],U[F],np.zeros(len(F),int),[np.full((4,4,4),.8)+[0,0,0,.2]],(400,310),380/e,(P[:,2].min()+P[:,2].max())/2,-.02*e,yaw=-np.pi/2,N=N[F],sun=np.array([.7,.6,.35]),ss=2); return Image.fromarray((np.clip(im[...,:3]*im[...,3:]+(1-im[...,3:])*.92,0,1)*255).astype(np.uint8))
if __name__=='__main__':
    J=[]; base={}
    for n in (0,4,5,7,8,9,10,12,14,15,16,17,18):
        P,N,U,F=load('dogs-big-pack-v2',n); f=fins(n,P,U,F); g=strips(P,F); print(n,'mask',f.sum(),'edges',g.sum(),'both',(f&g).sum()); base.setdefault(len(F),[]).append((n,int(f.sum()))); J.append((n,P,N,U,F,~(f|g)))
    print('masks',base)
    for n in (1,13): P,N,U,F=load('dogs-big-pack-v2',n); g=strips(P,F); print(n,len(F),g.sum()); J.append((n,P,N,U,F,~g))
    with ProcessPoolExecutor(6) as p: L=list(p.map(shot,J))
    S=Image.new('RGB',(2000,930)); [S.paste(m,(i%5*400,i//5*310)) for i,m in enumerate(L)]; S.save(C+'nofins.jpg',quality=88)
