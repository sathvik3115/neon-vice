# Panels of a body of assets-rr: triangles joined across soft edges only, as shut lines are sharp grooves. Pictures to check the outlines.
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import rr,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from PIL import Image,ImageDraw
def turned(z,body,length=4.5):
    v=z[f'v{body}'].astype(float);i=z[f'i{body}'];q=v[:,:2]-v[:,:2].mean(0);ev=np.linalg.eigh(q.T@q)[1][:,1]
    R=np.array([[ev[1],-ev[0],0],[ev[0],ev[1],0],[0,0,1]]);c=v.mean(0);w=(v-c)@R.T;lo,hi=w.min(0),w.max(0);o=np.array([(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]]);k=length/(hi[1]-lo[1])
    return (w-o)*k,i,lambda p:((p-c)@R.T-o)*k
def panels(w,i,ang=38,near=250):
    a,b,c=w[i[:,0]],w[i[:,1]],w[i[:,2]];N=np.cross(b-a,c-a);A=np.linalg.norm(N,axis=1);L=np.max([np.linalg.norm(a-b,axis=1),np.linalg.norm(c-b,axis=1),np.linalg.norm(a-c,axis=1)],0);ok=A/np.maximum(L,1e-9)>1.5e-4;at=np.flatnonzero(ok);i=i[ok];N=N[ok]/A[ok,None];A=A[ok]/2
    _,g=np.unique(np.round(w*2500).astype(np.int64),axis=0,return_inverse=True);g=g.ravel();k=g[i];E=np.concatenate([k[:,[0,1]],k[:,[1,2]],k[:,[2,0]]]);E.sort(1);t=np.tile(np.arange(len(i)),3);key=E[:,0]*(g.max()+1)+E[:,1];o=np.argsort(key,kind='stable');s=key[o]==np.roll(key[o],-1);s[-1]=False
    p,q=t[o][s],t[np.roll(o,-1)][s];d=np.abs((N[p]*N[q]).sum(1));
    # sharing real vertices is one piece; meeting only by place counts when the edge is soft and both lie near each other in the file
    vi=np.sort(np.concatenate([i[:,[0,1]],i[:,[1,2]],i[:,[2,0]]]),1);r=np.roll(o,-1);same=(vi[o][s]==vi[r][s]).all(1);m=(d>np.cos(np.radians(ang)))&(same|(np.abs(at[p]-at[q])<near));lab=connected_components(coo_matrix((np.ones(m.sum()),(p[m],q[m])),shape=(len(i),len(i))),directed=False)[1]
    return i,N,A,lab
V={'side':(1,2,0,1),'side-':(1,2,0,-1),'top':(0,1,2,1),'front':(0,2,1,1),'rear':(0,2,1,-1)}
def raster(w,i,view,S,ext):
    a,b,d,s=V[view];x0,x1,y0,y1=ext;W,H=int((x1-x0)*S),int((y1-y0)*S);Z=np.full((H,W),-1e9);T=np.full((H,W),-1);X=(w[:,a]-x0)*S;Y=(y1-w[:,b])*S;D=w[:,d]*s
    for n,t in enumerate(i):
        x,y,z=X[t],Y[t],D[t];ar=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
        if abs(ar)<.02: continue
        l,r,u,o=max(0,int(x.min())),min(W-1,int(x.max())+1),max(0,int(y.min())),min(H-1,int(y.max())+1)
        if l>r or u>o: continue
        gx,gy=np.meshgrid(np.arange(l,r+1),np.arange(u,o+1));p=((gx-x[0])*(y[2]-y[0])-(x[2]-x[0])*(gy-y[0]))/ar;q=((x[1]-x[0])*(gy-y[0])-(gx-x[0])*(y[1]-y[0]))/ar;k=(p>=-.01)&(q>=-.01)&(p+q<=1.01);h=z[0]+p*(z[1]-z[0])+q*(z[2]-z[0]);c=Z[u:o+1,l:r+1];k&=h>c;c[k]=h[k];T[u:o+1,l:r+1][k]=n
    return T,Z
def picture(p,body,out):
    z=np.load(rr.W+p+'.npz');w,i,_=turned(z,body);i,N,A,lab=panels(w,i);sz=np.bincount(lab,A);col=np.random.default_rng(3).integers(70,240,(len(sz),3));col[sz<.004]=(40,40,44);S=130
    ims=[]
    for v,e in (('side',(-2.4,2.4,0,1.6)),('top',(-1.15,1.15,-2.4,2.4)),('front',(-1.15,1.15,0,1.6)),('rear',(-1.15,1.15,0,1.6))):
        T,Z=raster(w,i,v,S,e);im=np.full(T.shape+(3,),235,np.uint8);k=T>=0;sh=.55+.45*np.abs(N[T[k]]@np.array([.6,.35,.72]));im[k]=(col[lab[T[k]]]*sh[:,None]).astype(np.uint8);I=Image.fromarray(im)
        if v=='top': I=I.rotate(-90,expand=True)
        ims.append(I)
    Wd=ims[0].width+ims[2].width;C=Image.new('RGB',(Wd,ims[0].height+ims[1].height),(255,255,255));C.paste(ims[0],(0,0));C.paste(ims[1],(0,ims[0].height));C.paste(ims[2],(ims[0].width,0));C.paste(ims[3],(ims[0].width,ims[0].height+30));ImageDraw.Draw(C).text((4,4),f'{p} {body}',fill=(200,0,0));C.save(out,quality=88)
if __name__=='__main__':
    for a in sys.argv[2:]: p,b=a.split(':');picture(p,int(b),f'{sys.argv[1]}/pn-{p}-{b}.jpg')
