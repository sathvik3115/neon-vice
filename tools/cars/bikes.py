# Takes the 24 bikes out of Bikes Pack.zip (unpacked OBJ and PNG in .cache/w/bikes) and writes them to .cache/w/bike_<id>.bin in
# metres: front to +Z, ground at 0. The pack keeps one object per material over all bikes and no material files, so each part's
# colour is read from the picture that fits it. bikes.py [grid.jpg <id>...] also draws them on a 10 cm grid.
import sys,json,numpy as np
from PIL import Image,ImageDraw
import pack
W=pack.W
FOLDER=W+'/bikes/'
R='Yamaha R15S Texture.png'
BIKES={ # objects: picture or None; own: objects of this bike only; box centre x,z and half size
 'razor':dict(len=2.0,at=(232861,-85519),half=(4500,11500),own={91:None,92:R,93:R,94:R},shared={7:None}),
 'marrow':dict(len=2.72,at=(175335,-55757),half=(6000,14500),own={37:'_auto_.png'},shared={}),
 'scooter':dict(len=1.78,at=(234538,22930),half=(4500,9200),own={13:None,38:'hero_pleasuer - RGS.png'},shared={}),
 'classic':dict(len=2.13,at=(176651,44244),half=(4200,9300),own={64:None,65:None},shared={2:None,7:None,20:None,35:None}),
 'naked':dict(len=2.02,at=(175955,-26576),half=(4700,10900),own={14:'ktguruji.png',15:'ktm_ch.png',18:None,22:None},shared={8:None,20:None,23:None,24:None,25:None}),
 'quad':dict(len=1.84,at=(234761,44627),half=(5200,7200),own={3:None,4:'Mi13.png',5:None},shared={2:None})}
# the other eighteen: everything that stands there; pic: the picture of an object, the rest has one colour for the whole object
MORE={
 'bruiser':dict(len=2.39,at=(175137,-86177),half=(4345,13779),pic={6:'bike_benelli_tnt_r160_diff.png',95:'yamaha_star_vmax_df.png'}),
 'dusty':dict(len=2.05,at=(175959,-2400),half=(5518,11832),pic={26:'aaronbody.png',32:'ban.png',33:'ktmrims.png'}),
 'brisa':dict(len=2.03,at=(176989,20870),half=(5295,13014),pic={1:'diffuse_rtr160.png'}),
 'tempest':dict(len=2.1,at=(196817,-74927),half=(5087,12155),pic={90:'bike_yamaha_fz10.png'}),
 'cinder':dict(len=2.14,at=(197228,-50822),half=(5697,12976),pic={23:'Mi13.png',24:'Mi13.png',34:'Bo13.png'}),
 'shrike':dict(len=2.07,at=(197040,-25674),half=(4286,10533),pic={48:'Kawasaki-Ninja-ZX10R-Texture.png',49:'Kawasaki-Ninja-ZX10R-Texture.png'}),
 'nightjar':dict(len=2.08,at=(197021,-2053),half=(4457,10767),pic={45:'bodi.png',46:'acc.png'}),
 'dartwing':dict(len=1.98,at=(197009,21960),half=(4412,10288),pic={42:'KTM_RC390_Base_Textures.png',43:'KTM_RC390_Base_Textures.png'}),
 'falchion':dict(len=2.05,at=(197021,44173),half=(4331,10499),pic={41:'bike_ktm_1190_df.png'}),
 'lumen':dict(len=2.45,at=(215121,-75079),half=(3396,11380),pic={}),
 'cavallo':dict(len=2.0,at=(214598,-50379),half=(4453,9909),pic={}),
 'skimmer':dict(len=2.0,at=(214467,-25100),half=(3898,9532),pic={61:'Bajaj-Pulsar-RS-200.png',62:'Bajaj-Pulsar-RS-200.png',63:'Bajaj-Pulsar-RS-200.png'}),
 'cormorant':dict(len=2.18,at=(213200,-955),half=(4005,10192),pic={39:'paint.png',40:'hanu_png 1.png'}),
 'brigand':dict(len=2.24,at=(214611,21490),half=(4289,9074),pic={12:'bike_ducati_diavel_diff.png'}),
 'specter':dict(grain=.007,len=2.3,at=(214621,43744),half=(3441,10017),pic={11:'Vehicle_Motobike_Skin_Cobra_D.png'}),
 'courier':dict(len=2.0,at=(233195,-57719),half=(6341,14039),pic={86:'super_splendor_d.png'}),
 'paseo':dict(len=1.97,at=(233716,-29546),half=(4826,13544),pic={67:'Splendor Black.png'}),
 'garza':dict(len=2.03,at=(234190,-2396),half=(5493,12351),pic={6:'bike_benelli_tnt_r160_diff.png'}),
}
def colour(P,T,O,pic):
    rgb=np.zeros((len(P),3),np.uint8)
    for g,f in pic.items():
        if not f: continue
        a=np.asarray(Image.open(FOLDER+f).convert('RGB'));w=O==g;c=np.zeros((w.sum(),3))
        for r in((1/3,1/3,1/3),(.6,.2,.2),(.2,.6,.2),(.2,.2,.6)):
            u=np.einsum('ijk,j->ik',T[w],np.array(r))%1;c+=a[((1-u[:,1])*(a.shape[0]-1)).astype(int),(u[:,0]*(a.shape[1]-1)).astype(int)]
        rgb[w]=c/4
    return rgb
def finer(P,T,N,O,pic,grain):
    """triangles over which the picture changes are cut until each has one colour; neighbours are cut along, so nothing comes apart"""
    for level in range(4 if grain>.01 else 7):
        q=np.zeros(len(P),bool);E=np.stack([np.linalg.norm(P[:,a]-P[:,b],axis=1) for a,b in((0,1),(1,2),(2,0))],1);e=E.max(1)
        for g,f in pic.items():
            a=np.asarray(Image.open(FOLDER+f).convert('RGB')).astype(int);w=np.where((O==g)&(e>grain))[0]
            if not len(w): continue
            c=[]
            for r in((1/3,1/3,1/3),(.7,.15,.15),(.15,.7,.15),(.15,.15,.7),(.45,.45,.1),(.1,.45,.45),(.45,.1,.45)):
                u=np.einsum('ijk,j->ik',T[w],np.array(r))%1;c.append(a[((1-u[:,1])*(a.shape[0]-1)).astype(int),(u[:,0]*(a.shape[1]-1)).astype(int)])
            c=np.stack(c);q[w]=(c.max(0)-c.min(0)).max(1)>60
        if not q.any(): break
        _,k=np.unique(np.round(P.reshape(-1,3)*1e4).astype(np.int64),axis=0,return_inverse=True);k=k.reshape(-1,3)
        ed=np.stack([np.sort(k[:,[a,b]],1) for a,b in((0,1),(1,2),(2,0))],1);key=ed[...,0].astype(np.int64)*(k.max()+1)+ed[...,1]
        want=np.unique(key[q][E[q]>np.maximum(grain*.7,.45*e[q][:,None])]);M=np.isin(key,want);cnt=M.sum(1)
        new=[[],[],[],[]]
        def put(w,tri): # tri: three weight rows of 3
            B=np.array(tri,float)
            for X,l in((P,0),(T,1),(N,2)): new[l].append(np.einsum('ij,njk->nik',B,X[w]))
            new[3].append(O[w])
        c0=[(1,0,0),(0,1,0),(0,0,1)];mid=lambda a,b:tuple((x+y)/2 for x,y in zip(c0[a],c0[b]))
        w=np.where(cnt==0)[0];put(w,c0)
        w=np.where(cnt==3)[0];d,f,g=mid(0,1),mid(1,2),mid(2,0)
        for t in((c0[0],d,g),(d,c0[1],f),(g,f,c0[2]),(d,f,g)): put(w,t)
        for i in range(3):
            a,b,c=i,(i+1)%3,(i+2)%3
            w=np.where((cnt==1)&M[:,i])[0];m=mid(a,b);put(w,(c0[a],m,c0[c]));put(w,(m,c0[b],c0[c]))
            w=np.where((cnt==2)&~M[:,i])[0];m,n=mid(b,c),mid(c,a);put(w,(n,m,c0[c]));put(w,(c0[a],c0[b],m));put(w,(c0[a],m,n)) # edge a-b stays whole
        P,T,N,O=[np.concatenate(x) for x in new]
    return P,T.astype(np.float32),N,O
def wheel(p,z0,R0):
    """centre and radius of the tyre: circle through the outermost points of its lower half"""
    v=p.reshape(-1,3);v=v[np.abs(v[:,0])<.12];c=np.array([z0,R0]);R=R0
    for _ in range(12):
        d=v[:,[2,1]]-c;r=np.hypot(*d.T);a=np.arctan2(d[:,1],d[:,0]);q=[]
        for k in np.linspace(-2.7,-.45,24):
            w=(np.abs(a-k)<.05)&(r<R*1.12)&(r>R*.85)
            if w.sum()>3: i=np.where(w)[0][r[w].argmax()];q.append(v[i][[2,1]])
        q=np.array(q);A=np.c_[2*q,np.ones(len(q))];s=np.linalg.lstsq(A,(q**2).sum(1),rcond=None)[0];c=s[:2];R=float(np.sqrt(s[2]+(c**2).sum()))
    return round(float(c[0]),3),round(float(c[1]),3),round(R,3)
def more(ids):
    z=np.load(W+'/bikes.npz');P,T,N,O=z['P'],z['T'],z['N'],z['O'];m=P.mean(1)
    e=np.stack([np.linalg.norm(P[:,a]-P[:,b],axis=1) for a,b in((0,1),(1,2),(2,0))],1).max(1);A=np.linalg.norm(np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]),axis=1)
    fine=(e<6000)&~((e>1200)&(A/np.maximum(e,1)**2<.004))
    for k in ids or MORE:
        b=MORE[k];q=fine&(np.abs(m[:,0]-b['at'][0])<b['half'][0])&(np.abs(m[:,2]-b['at'][1])<b['half'][1]);p,t,n,o=P[q].astype(np.float64),T[q],N[q],O[q]
        big=[g for g in np.unique(o) if (o==g).sum()>30];w=np.isin(o,big);p,t,n,o=p[w],t[w],n[w],o[w] # strays of the neighbours
        s=p.reshape(-1,3);lo,hi=np.percentile(s,.02,0),np.percentile(s,99.98,0);sc=b['len']/(hi[2]-lo[2]);p=((p-[(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2])*sc).astype(np.float32)
        p,t,n,o=finer(p,t,n,o,b['pic'],b.get('grain',.014));rgb=colour(p,t,o,b['pic'])
        p=p.astype(np.float32)
        with open(f'{W}/bike_{k}.bin','wb') as f: f.write(np.int32(len(p)).tobytes()+p.tobytes()+n.astype(np.float32).tobytes()+o.astype(np.int32).tobytes()+rgb.tobytes())
        v=p.reshape(-1,3);lowz=v[(v[:,1]<.03)&(np.abs(v[:,0])<.12),2]
        print(k,len(p),'size',((hi-lo)*sc).round(3),'rear',wheel(p,float(np.median(lowz[lowz<0])) if (lowz<0).any() else -.7,.31),'front',wheel(p,float(np.median(lowz[lowz>0])),.31))
def make():
    z=np.load(W+'/bikes.npz');P,T,N,O=z['P'],z['T'],z['N'],z['O']
    e=np.stack([np.linalg.norm(P[:,a]-P[:,b],axis=1) for a,b in((0,1),(1,2),(2,0))],1).max(1);A=np.linalg.norm(np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]),axis=1)
    fine=(e<6000)&~((e>1200)&(A/np.maximum(e,1)**2<0.004)) # shared objects string their pieces together with slivers
    real=~((e>1000)&(A/np.maximum(e,1)**2<0.003))
    m=P.mean(1)
    for k,b in BIKES.items():
        near=(np.abs(m[:,0]-b['at'][0])<b['half'][0])&(np.abs(m[:,2]-b['at'][1])<b['half'][1])
        q=near&((np.isin(O,list(b['own']))&real)|(np.isin(O,list(b['shared']))&fine))
        p,t,n,o=P[q].astype(np.float64),T[q],N[q],O[q]
        s=p.reshape(-1,3);lo,hi=np.percentile(s,.02,0),np.percentile(s,99.98,0);sc=b['len']/(hi[2]-lo[2]);c=[(lo[0]+hi[0])/2,s[:,1].min(),(lo[2]+hi[2])/2]
        pic={g:f for g,f in {**b['own'],**b['shared']}.items() if f};p,t,n,o=finer((p-c)*sc,t,n,o,pic,.014);p=p.astype(np.float32);rgb=colour(p,t,o,pic)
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
    if len(sys.argv)<3: make();more([])
    elif sys.argv[1]=='more': more(sys.argv[2:])
    else: grid(sys.argv[1],sys.argv[2:])
