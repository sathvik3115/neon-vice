# Takes six bikes out of Bikes Pack.zip (unpacked OBJ and PNG in .cache/w/bikes) and writes them to .cache/w/bike_<id>.bin in
# metres: front to +Z, ground at 0. The pack keeps one object per material over all bikes and no material files, so each part's
# colour is read from the picture that fits it. bikes.py [grid.jpg <id>...] also draws them on a 10 cm grid.
import sys,json,numpy as np
from PIL import Image,ImageDraw
import pack
W=pack.W
R='Yamaha R15S Texture.png'
BIKES={ # objects: picture or None; own: objects of this bike only; box centre x,z and half size
 'razor':dict(len=2.0,at=(232861,-85519),half=(4500,11500),own={91:None,92:R,93:R,94:R},shared={7:None}),
 'marrow':dict(len=2.72,at=(175335,-55757),half=(6000,14500),own={37:'_auto_.png'},shared={}),
 'scooter':dict(len=1.78,at=(234538,22930),half=(4500,9200),own={13:None,38:'hero_pleasuer - RGS.png'},shared={}),
 'classic':dict(len=2.13,at=(176651,44244),half=(4200,9300),own={64:None,65:None},shared={2:None,7:None,20:None,35:None}),
 'naked':dict(len=2.02,at=(175955,-26576),half=(4700,10900),own={14:'ktguruji.png',15:'ktm_ch.png',18:None,22:None},shared={8:None,20:None,23:None,24:None,25:None}),
 'quad':dict(len=1.84,at=(234761,44627),half=(5200,7200),own={3:None,4:'Mi13.png',5:None},shared={2:None})}
def make():
    z=np.load(W+'/bikes.npz');P,T,N,O=z['P'],z['T'],z['N'],z['O']
    e=np.stack([np.linalg.norm(P[:,a]-P[:,b],axis=1) for a,b in((0,1),(1,2),(2,0))],1).max(1);A=np.linalg.norm(np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]),axis=1)
    fine=(e<6000)&~((e>1200)&(A/np.maximum(e,1)**2<0.004)) # shared objects string their pieces together with slivers
    real=~((e>1000)&(A/np.maximum(e,1)**2<0.003))
    m=P.mean(1)
    for k,b in BIKES.items():
        near=(np.abs(m[:,0]-b['at'][0])<b['half'][0])&(np.abs(m[:,2]-b['at'][1])<b['half'][1])
        q=near&((np.isin(O,list(b['own']))&real)|(np.isin(O,list(b['shared']))&fine))
        p,t,n,o=P[q].astype(np.float64),T[q],N[q],O[q];rgb=np.zeros((len(p),3),np.uint8)
        for g,f in {**b['own'],**b['shared']}.items():
            if not f: continue
            a=np.asarray(Image.open(f'{W}/bikes/{f}').convert('RGB'));w=o==g;c=np.zeros((w.sum(),3))
            for r in((1/3,1/3,1/3),(.6,.2,.2),(.2,.6,.2),(.2,.2,.6)):
                u=np.einsum('ijk,j->ik',t[w],np.array(r))%1;c+=a[((1-u[:,1])*(a.shape[0]-1)).astype(int),(u[:,0]*(a.shape[1]-1)).astype(int)]
            rgb[w]=c/4
        s=p.reshape(-1,3);lo,hi=np.percentile(s,.02,0),np.percentile(s,99.98,0);sc=b['len']/(hi[2]-lo[2]);c=[(lo[0]+hi[0])/2,s[:,1].min(),(lo[2]+hi[2])/2]
        p=((p-c)*sc).astype(np.float32)
        with open(f'{W}/bike_{k}.bin','wb') as f: f.write(np.int32(len(p)).tobytes()+p.tobytes()+n.astype(np.float32).tobytes()+o.astype(np.int32).tobytes()+rgb.tobytes())
        print(k,len(p),'size',((hi-lo)*sc).round(3))
def read(k):
    b=open(f'{W}/bike_{k}.bin','rb').read();n=np.frombuffer(b,np.int32,1)[0];o=4
    P=np.frombuffer(b,np.float32,n*9,o).reshape(n,3,3);o+=n*72;O=np.frombuffer(b,np.int32,n,o);C=np.frombuffer(b,np.uint8,n*3,o+4*n).reshape(n,3);return P,O,C
def grid(out,ids):
    S=430;im=Image.new('RGB',(1230+520,620*len(ids)),(225,228,232));D=ImageDraw.Draw(im)
    for r,k in enumerate(ids):
        P,O,C=read(k);u=np.unique(O);col=[tuple(int(min(255,30+x*1.1)) for x in C[i]) if C[i].sum()>0 else pack.COL[int(np.searchsorted(u,O[i]))%12] for i in range(len(P))]
        for ax,x0,dep,span in((2,615,0,1.4),(0,1490,2,.6)):
            y0=r*620+590;a=x0+P[:,:,ax]*S*(1 if ax==2 else -1);b=y0-P[:,:,1]*S
            n=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12;sh=.45+.55*np.abs(n[:,dep]*.8+n[:,1]*.5)
            for i in np.argsort(P[:,:,dep].mean(1)): D.polygon([(a[i,j],b[i,j]) for j in range(3)],fill=tuple(int(q*sh[i]) for q in col[i]))
            for g in range(int(-span*10),int(span*10)+1):
                x=x0+g*S/10*(1 if ax==2 else -1);D.line((x,r*620+20,x,y0),fill=(255,60,60) if g%5==0 else (150,150,160));D.text((x-8,y0+4),f'{g/10:.1f}',fill=(180,0,0))
            for g in range(0,14):
                y=y0-g*S/10
                if y>r*620+20: D.line((x0-span*S,y,x0+span*S,y),fill=(255,60,60) if g%5==0 else (150,150,160));D.text((x0-span*S-2,y-6),f'{g/10:.1f}',fill=(180,0,0))
        D.text((10,r*620+4),k,fill=(0,0,0))
    im.save(out)
if __name__=='__main__':
    if len(sys.argv)<3: make()
    else: grid(sys.argv[1],sys.argv[2:])
