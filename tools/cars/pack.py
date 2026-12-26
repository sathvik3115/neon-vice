# pack.py load <dir>: OBJ files to one npz; clusters <dir> <cell>: which triangles stand together; views
import sys,os,re,numpy as np
from PIL import Image,ImageDraw,ImageFont
W=os.path.join(os.path.dirname(os.path.abspath(__file__)),'.cache','w')
def load(d):
    P=[];T=[];N=[];O=[]
    for f in sorted([f for f in os.listdir(f'{W}/{d}') if f.endswith('.obj')],key=lambda f:int(re.sub(r'\D','',f))):
        k=int(re.sub(r'\D','',f)); v=[];vt=[];vn=[];F=[]
        for l in open(f'{W}/{d}/{f}'):
            a=l[:2]
            if a=='v ': v.append(l[2:])
            elif a=='vt': vt.append(l[3:])
            elif a=='vn': vn.append(l[3:])
            elif a=='f ': F.append(l[2:])
        num=lambda L,n:np.array(' '.join(L).split(),dtype=np.float64).reshape(len(L),-1)[:,:n] if L else np.zeros((1,n))
        v,vt,vn=num(v,3),num(vt,2),num(vn,3)
        idx=[]
        for l in F:
            c=[[int(x) if x else 1 for x in (s.split('/')+['',''])[:3]] for s in l.split()]
            for i in range(2,len(c)): idx+= [c[0],c[i-1],c[i]]
        idx=np.array(idx).reshape(-1,3,3)-1
        P.append(v[idx[:,:,0]].astype(np.float32));T.append(vt[idx[:,:,1]].astype(np.float32));N.append(vn[idx[:,:,2]].astype(np.float32));O.append(np.full(len(idx),k,np.int16))
    np.savez(f'{W}/{d}.npz',P=np.concatenate(P),T=np.concatenate(T),N=np.concatenate(N),O=np.concatenate(O))
def clusters(d,cell):
    z=np.load(f'{W}/{d}.npz');P=z['P'];c=np.floor((P[:,:,[0,2]].mean(1)-P[:,:,[0,2]].min((0,1)))/cell).astype(int)
    occ={}
    for i,k in enumerate(map(tuple,c)): occ.setdefault(k,[]).append(i)
    lab={};n=0
    for k in occ:
        if k in lab: continue
        st=[k];lab[k]=n
        while st:
            a,b=st.pop()
            for x in(-1,0,1):
                for y in(-1,0,1):
                    q=(a+x,b+y)
                    if q in occ and q not in lab: lab[q]=n;st.append(q)
        n+=1
    L=np.zeros(len(P),np.int32)
    for k,v in occ.items(): L[v]=lab[k]
    return z,L,n
COL=[(230,80,80),(80,160,230),(90,200,110),(240,190,60),(190,110,220),(70,200,200),(240,130,50),(150,150,150),(200,90,150),(120,120,230),(160,200,60),(120,80,50)]
def draw(im,box,P,col,ax=(2,1),dep=0,sgn=1,keep=None):
    a=P[:,:,ax[0]];b=P[:,:,ax[1]];x0,x1,y0,y1=a.min(),a.max(),b.min(),b.max();s=min((box[2]-box[0])/(x1-x0),(box[3]-box[1])/(y1-y0))
    X=box[0]+(a-x0)*s if sgn>0 else box[0]+(x1-a)*s;Y=box[3]-(b-y0)*s
    n=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12;sh=.45+.55*np.abs(n[:,dep]*.8+n[:,1]*.5)
    D=ImageDraw.Draw(im);o=np.argsort(P[:,:,dep].mean(1)*sgn)
    for i in o:
        D.polygon([(X[i,k],Y[i,k]) for k in range(3)],fill=tuple(int(q*sh[i]) for q in col[i]))
if __name__=='__main__':
    m=sys.argv[1]
    if m=='load':
        for d in sys.argv[2:]: load(d)
    if m=='sheet':
        d,cell,out=sys.argv[2],float(sys.argv[3]),sys.argv[4];z,L,n=clusters(d,cell);P,O=z['P'],z['O'];cnt=np.bincount(L);ids=[i for i in np.argsort(-cnt) if cnt[i]>400]
        cols=5;im=Image.new('RGB',(cols*420,(len(ids)+cols-1)//cols*330),(222,225,230));D=ImageDraw.Draw(im)
        for j,i in enumerate(ids):
            q=L==i;p=P[q];o=O[q];u=np.unique(o);bx=((j%cols)*420+8,(j//cols)*330+60,(j%cols)*420+410,(j//cols)*330+322)
            draw(im,bx,p,[COL[int(np.searchsorted(u,x))%12] for x in o])
            s=p.reshape(-1,3);e=s.max(0)-s.min(0);c=(s.max(0)+s.min(0))/2
            D.text((bx[0],bx[1]-56),f'#{i} {len(p)}t c {c[0]:.0f},{c[2]:.0f} s {e[0]:.0f},{e[1]:.0f},{e[2]:.0f}',fill=(180,0,0))
            t=' ';y=bx[1]-42;x=bx[0]
            for k,g in enumerate(u):
                w=f'{g}:{(o==g).sum()} ';D.text((x,y),w,fill=COL[k%12]);x+=6*len(w)
                if x>bx[2]-50: x=bx[0];y+=11
        im.save(out);print(len(ids),im.size)
