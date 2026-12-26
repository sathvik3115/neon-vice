# look.py out.jpg [names]: the converted weapons drawn without a browser. Red cross: the grip, green: support hand, blue: muzzle, orange: magazine, as the file says
import sys,os,json,re,numpy as np
from PIL import Image,ImageDraw
H=os.path.dirname(os.path.abspath(__file__));M=json.load(open(H+'/../cars/.cache/w/weapons.json'));ids=sys.argv[2:] or list(M)
C=3;w,h=620,330;im=Image.new('RGB',(C*w,(len(ids)+C-1)//C*h),(206,210,216))
for i,n in enumerate(ids):
    m=M[n];P=np.array(m['pos']).reshape(-1,3);T=np.array(m['idx']).reshape(-1,3);col=np.array(m['col']).reshape(-1,4)[:,:3];tall=np.ptp(P[:,1])>np.ptp(P[:,2])*1.6
    a,b=(1,2) if tall else (2,1)
    if n in('pan','spade'): b=0
    d=3-a-b;lo,hi=P.min(0),P.max(0);S=min((w-40)/(hi[a]-lo[a]),(h-50)/(hi[b]-lo[b]),1500);X=20+(P[:,a]-lo[a])*S;Y=h-14-(P[:,b]-lo[b])*S
    Z=np.full((h,w),-9.);I=np.array(im.crop(((i%C)*w,(i//C)*h,(i%C+1)*w,(i//C+1)*h))).astype(float);nr=np.array(m['nor']).reshape(-1,3)
    for t in T:
        x,y,z=X[t],Y[t],P[t,d];D=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
        if abs(D)<1e-9: continue
        x0,x1,y0,y1=int(max(0,x.min())),int(min(w-1,x.max()+1)),int(max(0,y.min())),int(min(h-1,y.max()+1));gx,gy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1))
        u=((gx-x[0])*(y[2]-y[0])-(x[2]-x[0])*(gy-y[0]))/D;v=((x[1]-x[0])*(gy-y[0])-(gx-x[0])*(y[1]-y[0]))/D;q=z[0]+u*(z[1]-z[0])+v*(z[2]-z[0]);k=(u>=-.001)&(v>=-.001)&(u+v<=1.001);sub=Z[y0:y1+1,x0:x1+1];k&=q>sub
        N=nr[t].mean(0);l=.35+.5*max(0,N[d])+.45*max(0,N[b])+.25*max(0,N[d]*.8+N[b]*.5)**12;c=np.clip((col[t].mean(0)*l*1.5)**(1/2.2),0,1)*255;sub[k]=q[k];I[y0:y1+1,x0:x1+1][k]=c
    t=Image.fromarray(I.astype(np.uint8));D=ImageDraw.Draw(t)
    def cross(p,c):
        x,y=20+(p[a]-lo[a])*S,h-14-(p[b]-lo[b])*S;D.line((x-7,y,x+7,y),fill=c,width=2);D.line((x,y-7,x,y+7),fill=c,width=2)
    G=m['grip']
    cross((0,0,0),(255,0,0))
    for key,c in(('support',(0,200,0)),('muzzle',(0,60,255)),('mag',(230,150,0))):
        if G and G.get(key): cross(G[key],c)
    D.text((8,6),f'{n}  {len(T)}t',fill=(0,0,0));im.paste(t,((i%C)*w,(i//C)*h))
im.save(sys.argv[1],quality=92)
