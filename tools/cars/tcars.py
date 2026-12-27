# The detailed vehicles of the Traffic Cars pack (unpacked in .cache/w/tcars, `pack.py load tcars` first), written as models of a
# pack of their own for process.mjs: .cache/tcars/model_<4n + 0 body, 1 other parts, 2 glass and lamps, 3 tyres>.obj and one
# picture of plain colours. tcars.py [grid <out.jpg> <id>...] draws them on a 10 cm grid instead.
import sys,os,numpy as np
from PIL import Image,ImageDraw
import pack,bikes
W=pack.W;OUT=os.path.join(os.path.dirname(W),'tcars');bikes.FOLDER=W+'/tcars/gltf_embedded_'
# objects and their picture; at: place in the scene; box: x and z half size; paint, glass, tyre: objects with one meaning
CARS={
 'monteverde':dict(len=4.25,obs={55:58},at=(-13.6,-33.6),box=(1.1,2.3),grain=.03),
 'micromar':dict(len=3.6,obs={40:43},at=(-10.8,-46.3),box=(1.25,2.3)),
 'pajarito':dict(len=3.75,obs={22:None,23:None,3:None,20:71,66:None,72:None,78:None},at=(-10.9,-33.8),box=(1.3,2.45),paint=[23],lamp=[20],tyre=[72,78]),
 'caravela':dict(len=4.75,obs={7:None,9:None,28:None,68:None,15:None},at=(-16.1,-33.6),box=(1.1,2.3),paint=[9],lamp=[68],tyre=[28]),
 'estrella':dict(len=4.55,obs={32:None,9:None,15:None,68:None},at=(-19.1,-33.7),box=(1.2,2.5),paint=[32],lamp=[68],tyre=[15]),
 'colonia':dict(len=6.7,obs={25:27,71:27},at=(-7.5,-35.3),grain=0,box=(1.45,3.7)),
}
def take(k):
    z=np.load(W+'/tcars.npz');P,T,N,O=z['P'],z['T'],z['N'],z['O'];c=CARS[k];f=lambda q:np.stack([-q[...,0],q[...,1],q[...,2]],-1)
    X=np.stack([-P[...,0]*13-(-c['at'][0]),P[...,1]*13,P[...,2]*13-c['at'][1]],-1).astype(np.float64)
    # which way is up and forward is settled by the pack: y up, front to +z
    w=np.isin(O,list(c['obs']))&(np.abs(X[:,:,0]).max(1)<c['box'][0])&(np.abs(X[:,:,2]).max(1)<c['box'][1]);X,T,N,O=X[w],T[w],N[w].astype(np.float64),O[w];N[...,0]*=-1
    e=np.stack([np.linalg.norm(X[:,a]-X[:,b],axis=1) for a,b in((0,1),(1,2),(2,0))],1).max(1);A=np.linalg.norm(np.cross(X[:,1]-X[:,0],X[:,2]-X[:,0]),axis=1)
    w=(A>1e-8)&~((e>.12)&(A/np.maximum(e,1e-9)**2<.004));X,T,N,O=X[w],T[w],N[w],O[w]
    return X-[0,X[...,1].min(),0],T.astype(np.float64),N,O
def coloured(k):
    X,T,N,O=take(k);pic={o:f'{p}.png' for o,p in CARS[k]['obs'].items() if p is not None};g=CARS[k].get('grain',.014)
    if pic and g: X,T,N,O=bikes.finer(X,T,N,O,pic,g)
    return X,T,N,O,bikes.colour(X,T,O,pic)
def grid(out,ids):
    S=300;w,h=1500,int(S*3.4);im=Image.new('RGB',(w*2+300,h*len(ids)),(232,235,238));D=ImageDraw.Draw(im)
    for r,k in enumerate(ids):
        X,T,N,O,C=coloured(k);C=np.where(C.sum(1,keepdims=True)>0,C*.85+25,np.array(pack.COL)[np.searchsorted(np.unique(O),O)%12])
        print(k,len(X),'min',X.min((0,1)).round(2),'max',X.max((0,1)).round(2))
        n=np.cross(X[:,1]-X[:,0],X[:,2]-X[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12
        for ax,x0,sg,dep,ds,half in((0,480,-1,2,1,1.5),(0,1440,1,2,-1,1.5),(2,2500,1,0,1,3.1 if k=='colonia' else 2.4)):
            s=S if ax==0 or k!='colonia' else 220;y0=r*h+h-30;a=x0+X[:,:,ax]*s*sg;b=y0-X[:,:,1]*s;sh=.55+.45*np.abs(n[:,dep]*.7+n[:,1]*.5)
            for i in np.argsort(ds*X[:,:,dep].mean(1)): D.polygon([(a[i,j],b[i,j]) for j in range(3)],fill=tuple(int(q*sh[i]) for q in C[i]))
            for g in range(int(-half*10),int(half*10)+1):
                x=x0+g*s/10*sg;D.line((x,r*h+10,x,y0),fill=(255,60,60) if g%5==0 else (150,150,165));D.text((x-8,y0+4),f'{g/10:.1f}',fill=(180,0,0))
            for g in range(0,int(3.2*S/s*10)+1):
                y=y0-g*s/10
                if y>r*h+10: D.line((x0-half*s,y,x0+half*s,y),fill=(255,60,60) if g%5==0 else (150,150,165));D.text((x0-half*s-2,y-6),f'{g/10:.1f}',fill=(180,0,0))
    im.save(out,quality=88)
# panes that the pack leaves open: outlines seen from the front, the back (x, y) or the side (z, y; both sides)
PANES={
 'pajarito':dict(front=[(-.68,1.24),(-.58,1.73),(.52,1.73),(.63,1.24)],back=[(-.68,1.25),(-.61,1.71),(.53,1.71),(.61,1.25)],side=[[(-.40,1.25),(-.42,1.70),(-.1,1.69),(.15,1.64),(.4,1.52),(.6,1.38),(.76,1.23)],[(-1.47,1.28),(-1.47,1.52),(-1.4,1.63),(-1.27,1.69),(-.65,1.70),(-.6,1.27)]]),
 'caravela':dict(front=[(-.62,1.07),(-.56,1.51),(.62,1.51),(.69,1.07)],back=[(-.41,1.05),(-.41,1.5),(.63,1.5),(.63,1.05)],side=[[(.24,1.10),(.22,1.53),(.5,1.52),(.72,1.42),(.93,1.28),(1.2,1.07)],[(-.8,1.10),(-.8,1.54),(.09,1.54),(.12,1.10)],[(-1.65,1.12),(-1.78,1.25),(-1.68,1.52),(-.93,1.53),(-.93,1.11)]]),
 'estrella':dict(front=[(-.72,.99),(-.57,1.35),(.54,1.35),(.7,.99)],back=[(-.72,.95),(-.57,1.35),(.56,1.35),(.7,.95)],side=[[(-.62,.91),(-.57,1.35),(-.02,1.35),(.1,1.29),(.3,1.12),(.6,.91)],[(-1.48,.92),(-1.0,1.28),(-.9,1.33),(-.68,1.34),(-.77,.92)]]),
 'colonia':dict(front=[(-.97,1.86),(-.89,2.58),(.89,2.58),(.98,1.86)],side=[[(1.96,1.93),(1.96,2.47),(2.55,2.47),(2.62,2.4),(2.68,1.89)]]),
}
WHEELS={'monteverde':((-.95,1.42),.345,.24,.5),'micromar':((-1.265,1.22),.355,.25,.6),'pajarito':((-1.6,1.35),.335,.0,.55),'colonia':((-2.15,-1.06,1.8),.475,.29,.3)}
def panes(k,X):
    V=X.reshape(-1,3);out=[]
    def pane(poly,ax,dep,sg):
        L=[]
        for a,b in poly:
            d=np.hypot(V[:,ax]-a,V[:,1]-b);w=(d<.075)&(V[:,dep]*sg>0)
            if not w.any(): w=(V[:,dep]*sg>0);w&=d<=d[w].min()+.01
            p=np.zeros(3);p[ax]=a;p[1]=b;p[dep]=np.percentile(V[w,dep]*sg,80)*sg-.012*sg;L.append(p)
        L=np.array(L);c=L.mean(0);n=len(L)
        for i in range(n):
            a,b=L[i],L[(i+1)%n];t=np.array([c,a,b]);nn=np.cross(t[1]-t[0],t[2]-t[0]);out.append(t if nn[dep]*sg>0 else t[[0,2,1]])
    q=PANES.get(k,{})
    if 'front' in q: pane(q['front'],0,2,1)
    if 'back' in q: pane(q['back'],0,2,-1)
    for s in q.get('side',[]): pane(s,2,0,1);pane(s,2,0,-1)
    return np.array(out).reshape(-1,3,3)
def sort(k,X,O,C):
    """0 body colour, 1 other part with its colour, 2 glass and lamps, 3 tyre, -1 leave out"""
    c=X.mean(1);x,y,z=np.abs(c[:,0]-X[...,0].mean()*0),c[:,1],c[:,2];C=C.astype(np.float64);l=C@[.3,.59,.11];R=np.ones(len(X),int);b=CARS[k]
    n=np.cross(X[:,1]-X[:,0],X[:,2]-X[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12
    for o in b.get('paint',[]): R[O==o]=0
    for o in b.get('lamp',[]): R[O==o]=2
    for o in b.get('tyre',[]): R[O==o]=3
    rad=np.full(len(X),9.)
    if k in WHEELS:
        zs,r,rim,x0=WHEELS[k]
        for w in zs: rad=np.minimum(rad,np.where(x>x0,np.sqrt(((X[:,:,2]-w)**2+(X[:,:,1]-r)**2).max(1)),9))
    if k=='monteverde':
        side=(np.abs(n[:,0])>.55)&(x>.62)&(y>.5)&(y<1.08)&(z>-1.62)&(z<1.6);R[(l>90)|side]=0
        R[(l<60)&(y>1.09)&(y<1.53)&(z>-1.66)&(np.abs(c[:,0]+.03)<.78)&~((z<-1.45)&(np.hypot(c[:,0]-.08,y-1.03)<.36))]=2
        R[(z<-1.6)&(np.hypot(c[:,0]-.08,y-1.03)<.36)]=1
        m=c[:,0]+.035;R[(z>1.55)&(np.abs(m)>.45)&(np.abs(m)<.78)&(y>.7)&(y<.93)]=0
        R[(z<-1.5)&(np.abs(m)>.56)&(y>.62)&(y<.89)]=0
        g=(z>1.6)&(np.abs(m)<.16)&(y>.72)&(y<.93)&(n[:,2]>0)&(R!=0);C[g]=24;R[(z>1.6)&(np.abs(m)<.14)&(y>.74)&(y<.9)&(R==0)]=1;C[(z>1.6)&(np.abs(m)<.14)&(y>.74)&(y<.9)]=24
        R[(rad<.42)&(rad>.345)&(l<110)]=1
    if k=='micromar':
        red=(C[:,0]-C[:,1]>35)&(C[:,0]>60);R[red]=0;R[(y>1.17)&(x<.87)&(np.abs(c[:,0])<.87)]=0
        R[(np.abs(n[:,0])>.6)&(y>.95)&(y<1.17)&(z<-.6)&(z>-1.88)]=0;R[(z<-1.7)&(y>1.04)&(y<1.16)&(x>.4)]=0
        R[(z>1.7)&(y>1.08)&(y<1.18)&(np.abs(c[:,0])<.25)]=0;w=(np.abs(z)>1.65)&(R==1)&(((z>0)&(y>.76)&(y<1.17))|((z<0)&(y>.8)&(y<1.16)&(x<.6)));C[w]=30
    if k=='pajarito':
        C[O==22]=26;C[O==3]=42;C[O==66]=190;R[(O==3)&(rad<9)&(rad<.36)]=3;R[(O==19)]=-1;R[(O==22)&(rad<.36)]=1
    if k=='caravela': C[O==7]=26
    if k=='estrella': C[O==9]=195
    if k=='colonia':
        blue=(C[:,2]-C[:,0]>45);cab=(y>1.12)&(z>1.1)&(x<1.02);snorkel=(c[:,0]>.66)&(z<1.75)&~blue&((z<1.2)|(y>2.55))
        C[:]=np.where(l[:,None]>170,110,46);R[cab&~snorkel]=0
    if k in WHEELS and WHEELS[k][2]:
        r,rim=WHEELS[k][1:3];w=rad<r*1.03;R[w]=np.where(rad[w]>rim,3,1)
    return R,C
def write(k):
    n=list(CARS).index(k);X,T,N,O,C=coloured(k);R,C=sort(k,X,O,C);G=panes(k,X);ty=R==3;b=(X if k=='colonia' else X[R==0]).reshape(-1,3);v=X[R>=0].reshape(-1,3)
    xc=(np.percentile(b[:,0],.5)+np.percentile(b[:,0],99.5))/2;w=X[ty].reshape(-1,3);xw=(w[:,0].min()+w[:,0].max())/2 if len(w) else xc
    print(k,'scale',round(CARS[k]['len']/np.ptp(b[:,2]),4),'z',round((b[:,2].min()+b[:,2].max())/2,3),'x body',round(xc,3),'wheels',round(xw,3),'parts',[(R==i).sum() for i in range(4)],'panes',len(G))
    X=X-[xc,0,0];G=G-[xc,0,0]
    whl=np.isin(R,[3]) if k in WHEELS else np.isin(O,CARS[k].get('tyre',[])+([9] if k=='estrella' else []))
    X[whl]+=[xc-xw,0,0]
    os.makedirs(OUT,exist_ok=True);q=(np.clip(C,0,255)//8).astype(int)
    for i in range(4):
        w=R==i;p,m,c=X[w],N[w],q[w]
        if i==2 and len(G): e=np.cross(G[:,1]-G[:,0],G[:,2]-G[:,0]);e/=np.linalg.norm(e,axis=1,keepdims=True);p=np.concatenate([p,G]);m=np.concatenate([m,np.repeat(e[:,None],3,1)]);c=np.concatenate([c,np.zeros((len(G),3),int)])
        u=np.stack([(c[:,0]*32+c[:,1]+.5)/1024,1-(c[:,2]+.5)/32],1) # picture: red and green along, blue down
        # shared corners stay shared: the panels of process.mjs are joined over them
        key=np.concatenate([np.round(p.reshape(-1,3),5),np.round(m.reshape(-1,3),2),np.repeat(u,3,0)],1);_,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);P=p.reshape(-1,3)[first];M=m.reshape(-1,3)[first];U=np.repeat(u,3,0)[first];I=inv.reshape(-1,3)+1
        with open(f'{OUT}/model_{4*n+i}.obj','w') as f:
            f.writelines(f'v {a[2]:.5f} {a[0]:.5f} {a[1]:.5f}\n' for a in P);f.writelines(f'vt {a[0]:.6f} {a[1]:.6f}\n' for a in U);f.writelines(f'vn {a[2]:.4f} {a[0]:.4f} {a[1]:.4f}\n' for a in M);f.writelines(f'f {a}/{a}/{a} {b}/{b}/{b} {c}/{c}/{c}\n' for a,b,c in I)
def picture():
    a=np.zeros((32,1024,3),np.uint8);g=np.arange(32)*8+4;a[...,0]=np.repeat(g,32)[None];a[...,1]=np.tile(g,32)[None];a[...,2]=g[:,None];Image.fromarray(a).save(OUT+'/plain_diff.png')
if __name__=='__main__':
    if len(sys.argv)>2 and sys.argv[1]=='grid': grid(sys.argv[2],sys.argv[3:] or list(CARS))
    else:
        for k in sys.argv[1:] or CARS: write(k)
        picture()
