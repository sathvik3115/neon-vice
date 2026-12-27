# rrshow.py <pack> <out.jpg> [models]: every vehicle of a pack that stands apart, turned lengthwise, seen from the front left
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import rr,numpy as np
from scipy.ndimage import label,binary_dilation
from PIL import Image,ImageDraw
def groups(p,ks,cell=.6,grow=1):
    z=np.load(rr.W+p+'.npz');V=[];M=[]
    for k in ks:
        t=z[f'v{k}'][z[f'i{k}']];a=np.linalg.norm(t.max(1)-t.min(1),axis=1);t=t[(a<9)&(a>1e-4)];V.append(t);M.append(np.full(len(t),k))
    V=np.concatenate(V);M=np.concatenate(M);c=V.mean(1);g=np.floor((c[:,:2]-c[:,:2].min(0))/cell).astype(int);G=np.zeros(g.max(0)+1,bool);G[g[:,0],g[:,1]]=1
    L,n=label(binary_dilation(G,iterations=grow));l=L[g[:,0],g[:,1]];o=[]
    for i in range(1,n+1):
        q=l==i
        if q.sum()>1500: o.append((V[q],M[q]))
    return sorted(o,key=lambda x:x[0][:,:,0].mean())
def draw(T,M,w=460,h=300):
    v=T.reshape(-1,3).astype(float);q=v[:,:2]-v[:,:2].mean(0);e=np.linalg.eigh(q.T@q)[1][:,1];R=np.array([[e[1],-e[0],0],[e[0],e[1],0],[0,0,1]]);u=(v-v.mean(0))@R.T
    a=np.radians(35);b=np.radians(14);X=u[:,0]*np.cos(a)-u[:,1]*np.sin(a);D=u[:,0]*np.sin(a)+u[:,1]*np.cos(a);Y=u[:,2]*np.cos(b)-D*np.sin(b);D=D*np.cos(b)+u[:,2]*np.sin(b)
    s=min((w-20)/np.ptp(X),(h-40)/np.ptp(Y));X=(X-X.min())*s+10;Y=h-10-(Y-Y.min())*s;Z=np.full((h,w),-1e9);I=np.full((h,w,3),232,np.uint8);t=u.reshape(-1,3,3);N=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12;sh=.35+.65*np.abs(N@np.array([.5,.4,.77]));pal=np.random.default_rng(5).integers(110,240,(60,3))
    for n in range(len(t)):
        x,y,d=X[3*n:3*n+3],Y[3*n:3*n+3],D[3*n:3*n+3];A=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
        if abs(A)<.02: continue
        l,r,o,p=max(0,int(x.min())),min(w-1,int(x.max())+1),max(0,int(y.min())),min(h-1,int(y.max())+1);gx,gy=np.meshgrid(np.arange(l,r+1),np.arange(o,p+1));f=((gx-x[0])*(y[2]-y[0])-(x[2]-x[0])*(gy-y[0]))/A;g=((x[1]-x[0])*(gy-y[0])-(gx-x[0])*(y[1]-y[0]))/A;k=(f>=-.01)&(g>=-.01)&(f+g<=1.01);e=d[0]+f*(d[1]-d[0])+g*(d[2]-d[0]);c=Z[o:p+1,l:r+1];k&=e>c;c[k]=e[k];I[o:p+1,l:r+1][k]=(pal[M[n]%60]*sh[n]).astype(np.uint8)
    im=Image.fromarray(I);sz=np.ptp(u,0);ImageDraw.Draw(im).text((6,4),f"{sorted(set(M.tolist()))} {len(t)}t  {sz[1]:.1f}x{sz[0]:.1f}x{sz[2]:.1f}  at {v[:,0].mean():.0f},{v[:,1].mean():.0f}",fill=(190,0,0));return im
if __name__=='__main__':
    p,out=sys.argv[1:3];ks=[int(x) for x in sys.argv[3:]] or list(range(14));G=groups(p,ks);C=4;S=Image.new('RGB',(C*460,-(-len(G)//C)*300))
    for i,(T,M) in enumerate(G): S.paste(draw(T,M),(i%C*460,i//C*300))
    S.save(out,quality=88);print(len(G))
