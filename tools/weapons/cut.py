# Takes the weapons out of 'Weapons Pack Lowpoly Pro.zip' (unpacked OBJ in ../cars/.cache/w/weapons, then `python3 ../cars/pack.py load weapons`),
# turns them into weapon space (+Z barrel or edge, +Y up or tip, metres) and splits them into loose pieces.
# cut.py: writes ../cars/.cache/w/pieces/<n>.bin   cut.py sheet out.jpg <n>...: pieces in colour with their numbers, on a grid of 5 cm
import sys,os,numpy as np
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H+'/../cars')
import pack
from PIL import Image,ImageDraw
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
GUN=[[0,0,1],[0,1,0],[-1,0,0]];MELEE=[[0,0,1],[-1,0,0],[0,-1,0]]
TURN={25:[[0,1,0],[-1,0,0],[0,0,1]]}
for n in (5,7,10,12,13,14,15,26,27,29): TURN[n]=MELEE
def weapon(n,z):
    q=z['O']==n;p=z['P'][q].astype(np.float64);p=p@np.array(TURN.get(n,GUN),float).T/100
    e=np.stack([np.linalg.norm(p[:,a]-p[:,b],axis=1) for a,b in((0,1),(1,2),(2,0))],1).max(1);A=np.linalg.norm(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]),axis=1);ok=A>1e-10;p,e,A=p[ok],e[ok],A[ok]
    thin=(e>.02)&(A/e**2<.004);_,v=np.unique(np.round(p.reshape(-1,3)*2e5).astype(np.int64),axis=0,return_inverse=True);v=v.reshape(-1,3);m=v.max()+1
    def comp(b): return connected_components(coo_matrix((np.ones(2*len(b)),(np.r_[b[:,0],b[:,1]],np.r_[b[:,1],b[:,2]])),shape=(m,m)),directed=False)[1]
    c=comp(v[~thin])[v];keep=~thin|((c[:,0]==c[:,1])&(c[:,1]==c[:,2]));p=p[keep];c=c[keep][:,0]
    u,k,cnt=np.unique(c,return_inverse=True,return_counts=True);order=np.argsort(-cnt);rank=np.empty_like(order);rank[order]=np.arange(len(order))
    s=p.reshape(-1,3);p-=[(s[:,0].min()+s[:,0].max())/2,s[:,1].min(),s[:,2].min()];return p,rank[k]
def main():
    z=np.load(pack.W+'/weapons.npz')
    if len(sys.argv)<2:
        os.makedirs(pack.W+'/pieces',exist_ok=True)
        for n in range(30):
            p,k=weapon(n,z)
            with open(f'{pack.W}/pieces/{n}.bin','wb') as f: f.write(np.int32(len(p)).tobytes()+p.astype(np.float32).tobytes()+k.astype(np.int32).tobytes())
            print(n,len(p),k.max()+1,np.ptp(p.reshape(-1,3),axis=0).round(3))
        return
    ids=[int(x) for x in sys.argv[3:]];C=3;w,h=800,430;im=Image.new('RGB',(C*w,(len(ids)+C-1)//C*h),(226,228,232));D=ImageDraw.Draw(im)
    for i,n in enumerate(ids):
        p,k=weapon(n,z);x0,y0=(i%C)*w+30,(i//C)*h+h-22;b=p.reshape(-1,3).max(0);tall=b[1]>b[2];ax=(1,2) if tall else (2,1);S=min((w-50)/b[ax[0]],(h-60)/b[ax[1]])
        q=p.copy();a=x0+q[:,:,ax[0]]*S;c=y0-q[:,:,ax[1]]*S;m=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]);m/=np.linalg.norm(m,axis=1,keepdims=True);sh=.5+.5*np.abs(m[:,0]*.8+m[:,1]*.4)
        for t in np.argsort(p[:,:,0].mean(1)): D.polygon([(a[t,j],c[t,j]) for j in range(3)],fill=tuple(int(v*sh[t]) for v in pack.COL[k[t]%12]))
        g=0
        while g<=b[ax[0]]+.001: D.line((x0+g*S,y0-b[ax[1]]*S,x0+g*S,y0),fill=(90,90,110) if round(g*100)%10==0 else (190,190,200));D.text((x0+g*S-6,y0+3),f'{g*100:.0f}',fill=(150,0,0));g+=.05
        g=0
        while g<=b[ax[1]]+.001: D.line((x0,y0-g*S,x0+b[ax[0]]*S,y0-g*S),fill=(90,90,110) if round(g*100)%10==0 else (190,190,200));D.text((x0-20,y0-g*S-6),f'{g*100:.0f}',fill=(150,0,0));g+=.05
        D.text((x0,y0-h+26),f'#{n} {len(p)}t {k.max()+1} pieces '+('(tip to the right, edge up)' if tall else ''),fill=(0,0,0))
        for j in range(min(k.max()+1,26)):
            r=p[k==j].reshape(-1,3);cc=(r.max(0)+r.min(0))/2;X,Y=x0+cc[ax[0]]*S,y0-cc[ax[1]]*S;D.text((X+1,Y+1),str(j),fill=(0,0,0));D.text((X,Y),str(j),fill=(255,255,255))
    im.save(sys.argv[2])
main()
