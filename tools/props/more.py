"""Second file of street furniture: beach pack, payphone (old bar), cafe table and chair, and the newspaper box, which is built here.
python3 -I more.py, then node simplify.mjs more -> public/props/more.{bin,webp}. Same rules as build.py: front along +Z, foot on the ground,
a corner colour of exactly 1,1,1 takes the tint of the item."""
import importlib.util,json,os,subprocess,sys
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
H_=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[H_]
import beach
from beach import read,clean,islands,SRC
ROOT=os.path.dirname(os.path.dirname(H_))+'/'; ST=ROOT+'tools/map/.cache/props/street/'; O=ROOT+'tools/map/.cache/props/build-more/'; os.makedirs(O,exist_ok=True); rng=np.random.default_rng(4)
def font(fam,n): return ImageFont.truetype(subprocess.run(['fc-match','-f','%{file}',fam],capture_output=True,text=True).stdout,int(n))
def cloud(w,h,o=5,k=4,seed=1):
    r=np.random.default_rng(seed); a=np.zeros((h,w))
    for i in range(o): s=k*2**i; a+=np.asarray(Image.fromarray(r.random((s,s)).astype(np.float32)).resize((w,h),Image.BICUBIC))/2**i
    a-=a.min(); return a/a.max()
F=lambda im:np.asarray(im.convert('RGB'),float)/255
I_=lambda a:Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8))
photo=lambda n,b:Image.open(ST+n+'_BaseColor.png').convert('RGB').crop(b)
grain=F(photo('Parking_meter',(0,60,120,1000)).resize((512,512),Image.LANCZOS)).mean(2); grain=grain/grain.mean(); rust=F(photo('Vent',(60,60,580,960)).resize((512,512),Image.LANCZOS)); rust=np.clip(rust*2.3,0,1)
def steel(w,h,seed,edge=16,amount=1.):
    """painted steel after some years at the kerb: grain, scratches, chipped edges with rust below, runs of dirt. Light, so that a tint can colour it"""
    y,x=np.mgrid[0:h,0:w]; c=cloud(w,h,5,4,seed); f=cloud(w,h,4,24,seed+7); g=np.resize(np.tile(grain,(3,3)),(1536,1536))[seed*13:seed*13+h,seed*7:seed*7+w]; a=np.repeat((.90+.10*(g-1)*1.5+.05*(c-.5))[...,None],3,2)
    d=np.minimum(np.minimum(x,w-1-x),np.minimum(y,h-1-y)).astype(float); chip=((edge*(.15+1.5*np.clip(f-.45,0,1))*amount>d)&(f>.42))|((f*c>.52)&(rng.random()<2)); chip=np.asarray(Image.fromarray((chip*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)),float)/255
    r=np.tile(rust,(3,3,1))[seed*11:seed*11+h,seed*5:seed*5+w]; halo=np.asarray(Image.fromarray((chip*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7)),float)/255; a=a*(1-halo[...,None]*np.array([.25,.42,.55])); a=a*(1-chip[...,None])+r*chip[...,None]
    im=I_(a); q=ImageDraw.Draw(im,'RGBA')
    for _ in range(int(w*h/9000)): X,Y=rng.integers(0,w),rng.integers(0,h); L=rng.integers(6,46); t=rng.normal(0,.5); q.line((X,Y,X+L*np.cos(t),Y+L*np.sin(t)),fill=(250,250,248,120) if rng.random()<.6 else (70,60,52,120),width=1)
    a=F(im); run=np.repeat(cloud(w,8,4,20,seed+3)[3:4],h,0); a*=(1-.28*np.clip(run-.55,0,1)*2*(y/h))[...,None]; a*=(1-.22*np.clip(y/h-.7,0,1)*3*f)[...,None]; return a
# ---- the picture of the newspaper box: 512 x 512
def paper():
    """the front page of our own newspaper, 512 x 512, with a photograph drawn in the dots of print"""
    W,Hh=1024,1024; im=Image.new('RGB',(W,Hh),(233,228,212)); d=ImageDraw.Draw(im); ink=(28,26,26); T=lambda x,y,s,f,c=ink,a='mm':d.text((x,y),s,font=f,fill=c,anchor=a)
    T(W/2,34,'NEONPORT, FLORIDA      SUNSET EDITION      25 CENTS',font('C059',24)); d.line((30,56,W-30,56),fill=ink,width=3); T(W/2,122,'The Neon Courier',font('C059:bold',104)); d.line((30,188,W-30,188),fill=ink,width=5); d.line((30,196,W-30,196),fill=ink,width=2)
    T(W/2,262,'PELICAN STEALS',font('Liberation Sans Narrow:bold',132)); T(W/2,372,'MAYOR\'S LUNCH',font('Liberation Sans Narrow:bold',132)); T(W/2,452,'Third time this month, no arrests, says NVPD',font('C059:italic',34))
    # photograph: sunset, palms, a pelican with a sandwich
    pw,ph=560,400; p=Image.new('L',(pw,ph)); q=ImageDraw.Draw(p)
    for y in range(ph): q.line((0,y,pw,y),fill=int(225-110*(y/ph)) if y<270 else int(95-30*np.sin(y*.9)))
    q.ellipse((330,130,490,290),fill=250); q.rectangle((0,270,pw,ph),fill=88); [q.line((0,280+i*13,pw,280+i*13),fill=122 if i%2 else 74,width=3) for i in range(9)]
    for bx,bw,bh in((0,60,90),(64,44,150),(112,70,70),(190,40,120)): q.rectangle((bx,270-bh,bx+bw,270),fill=70); [q.rectangle((bx+6+k%4*(bw//5),270-bh+8+k//4*16,bx+10+k%4*(bw//5),270-bh+16+k//4*16),fill=190) for k in range(bh//16*4)]
    q.ellipse((250,190,400,300),fill=236); q.polygon([(255,230),(215,300),(300,285)],fill=140); q.line([(378,215),(410,150),(398,118)],fill=236,width=26); q.ellipse((376,92,424,138),fill=240); q.polygon([(412,104),(540,146),(538,156),(500,196),(452,204),(416,134)],fill=168); q.line((412,112,540,150),fill=90,width=3); q.ellipse((394,106,404,116),fill=20); q.rectangle((500,136,558,168),fill=30); q.rectangle((500,128,558,142),fill=244); q.rectangle((500,162,558,176),fill=244); q.line((310,298,306,352),fill=40,width=7); q.line((340,298,342,352),fill=40,width=7); q.rectangle((230,350,430,372),fill=46)
    a=np.asarray(p.filter(ImageFilter.GaussianBlur(1.2)),float)/255; y,x=np.mgrid[0:ph,0:pw]; t=np.pi/4; u=(x*np.cos(t)+y*np.sin(t))*.78; v=(y*np.cos(t)-x*np.sin(t))*.78; dot=.5+.25*(np.cos(u)+np.cos(v)); a=np.clip((a-.5)*1.15+.5+(dot-.5)*.55,0,1)*.86+.06; im.paste(Image.fromarray((a*235).astype(np.uint8)).convert('RGB'),(34,484)); d.rectangle((34,484,34+pw,484+ph),outline=ink,width=2); T(34,900,'The suspect, last seen heading for the bay with a cubano.',font('C059:italic',21),a='lm')
    r=np.random.default_rng(2); col=lambda x,y,w,n:[d.line((x,y+i*13,x+w*(1 if i%7 else .55),y+i*13),fill=(96,92,88),width=5) for i in range(n)]
    T(620,510,'COLD FRONT:',font('Liberation Sans Narrow:bold',50),a='lm'); T(620,560,'29 DEGREES',font('Liberation Sans Narrow:bold',50),a='lm'); col(620,600,178,22); col(816,600,176,22); d.rectangle((620,896,992,1004),outline=ink,width=4); T(806,930,'MATCH TONIGHT',font('Liberation Sans Narrow:bold',40)); T(806,974,'MARLIN MEMORIAL 19:30',font('Liberation Sans Narrow:bold',30)); col(34,926,270,7); col(324,926,270,7)
    a=F(im); a*=(.93+.10*cloud(W,Hh,5,5,3))[...,None]; y=np.arange(Hh); a*=(1-.16*np.exp(-((y-540)/9.)**2)-.05*(y>540))[:,None,None]; return I_(a).resize((512,512),Image.LANCZOS)
def box_sheet():
    """left above: worn steel; right above: head with the coin slot; below: the side with lettering, and the edge of a pile of papers"""
    s=Image.new('RGB',(1024,1024)); s.paste(I_(steel(512,512,3)),(0,0))
    h=steel(384,384,9,10); c=I_(h*np.array([.80,.82,.84])); d=ImageDraw.Draw(c); f=lambda n,b='bold':font('Liberation Sans Narrow:'+b,n)
    lock=photo('Parking_meter',(330,555,470,810)).resize((92,168),Image.LANCZOS); m=Image.new('L',lock.size,0); ImageDraw.Draw(m).rounded_rectangle((6,4,86,162),10,fill=255); c.paste(lock,(272,196),m)
    d.rounded_rectangle((22,22,236,150),10,fill=(240,236,220),outline=(60,62,66),width=4); d.text((129,58),'25 CENTS',font=f(52),fill=(170,34,40),anchor='mm'); d.text((129,104),'EXACT CHANGE. PULL DOOR',font=f(17),fill=(40,42,46),anchor='mm'); d.text((129,128),'WHEN THE COIN HAS DROPPED',font=f(15),fill=(40,42,46),anchor='mm')
    d.rounded_rectangle((258,26,368,168),12,fill=(150,154,158),outline=(70,72,76),width=4); d.rounded_rectangle((304,50,322,130),6,fill=(14,14,16)); d.rounded_rectangle((300,46,326,134),8,outline=(214,216,218),width=3); d.text((313,150),'COIN',font=f(22),fill=(30,32,36),anchor='mm')
    d.ellipse((60,196,140,276),fill=(168,172,176),outline=(74,76,80),width=5); d.ellipse((78,214,122,258),fill=(120,124,128)); d.text((100,294),'COIN RETURN',font=f(20),fill=(30,32,36),anchor='mm'); d.rounded_rectangle((38,314,226,364),8,fill=(24,25,28),outline=(150,152,156),width=5); 
    for x,y in((12,12),(372,12),(12,372),(372,372)): d.ellipse((x-7,y-7,x+7,y+7),fill=(200,202,204),outline=(70,70,72)); d.line((x-4,y-3,x+4,y+3),fill=(60,60,62),width=2)
    s.paste(c.resize((512,512),Image.LANCZOS),(512,0))
    side=I_(steel(1024,300,21,12)); d=ImageDraw.Draw(side,'RGBA'); d.rectangle((0,58,1024,242),fill=(252,248,236,215)); d.text((512,150),'The Neon Courier',font=font('C059:bold',112),fill=(26,28,40,250),anchor='mm'); a=F(side); wear=np.clip((cloud(1024,300,6,8,31)-.60)*6,0,1)[...,None]; b=steel(1024,300,21,12); s.paste(I_(a*(1-wear)+b*wear),(0,512))
    e=np.zeros((212,1024,3)); r=np.random.default_rng(9)
    for y in range(212): e[y]=(.80 if y%7 else .42)+r.normal(0,.03); 
    e*=np.array([1,.97,.88])*(.85+.25*cloud(1024,212,5,9,5))[...,None]; s.paste(I_(e),(0,812)); return s.resize((512,512),Image.LANCZOS)
# ---- shapes
PHONE_TURN=np.pi*1.5; R=[]
def add(id,P,U,pic,c=.97,want=None): P=np.asarray(P,float); C=np.asarray(c,float); C=np.full((len(P),3),float(C)) if C.ndim==0 else np.tile(C,(len(P),1)) if C.ndim==1 else C; R.append(dict(id=id,P=P,U=None if U is None else np.asarray(U,float),pic=pic,c=C,want=want or len(P)))
def quad(a,b,c,d,uv=(0,0,1,1)):
    """corners from below left, anticlockwise; uv: left, bottom, right, top"""
    x0,y0,x1,y1=uv; u=[(x0,y0),(x1,y0),(x1,y1),(x0,y1)]; p=[a,b,c,d]; return [[p[i] for i in t] for t in((0,1,2),(0,2,3))],[[u[i] for i in t] for t in((0,1,2),(0,2,3))]
def box(w,h,d,x,y,z,uv,rx=0,faces='xXyYzZ',per=None):
    """per: metres of the picture's full width; every face takes a piece of `uv` of its own size"""
    P,U=[],[]; w,h,d=w/2,h/2,d/2; Q={'Z':[(-w,-h,d),(w,-h,d),(w,h,d),(-w,h,d)],'z':[(w,-h,-d),(-w,-h,-d),(-w,h,-d),(w,h,-d)],'X':[(w,-h,d),(w,-h,-d),(w,h,-d),(w,h,d)],'x':[(-w,-h,-d),(-w,-h,d),(-w,h,d),(-w,h,-d)],'Y':[(-w,h,d),(w,h,d),(w,h,-d),(-w,h,-d)],'y':[(-w,-h,-d),(w,-h,-d),(w,-h,d),(-w,-h,d)]}
    for i,k in enumerate(faces):
        q=np.array(Q[k]); a=np.linalg.norm(q[1]-q[0]); b=np.linalg.norm(q[3]-q[0]); r=uv
        if per: s=(uv[2]-uv[0])/per; ox=uv[0]+((x*3.7+z*5.3+i*.31)%1)*max(0,(uv[2]-uv[0])-a*s); oy=uv[1]+((y*2.9+i*.17)%1)*max(0,(uv[3]-uv[1])-b*s); r=(ox,oy,min(uv[2],ox+a*s),min(uv[3],oy+b*s))
        c,s_=np.cos(rx),np.sin(rx); q=np.stack([q[:,0],q[:,1]*c-q[:,2]*s_,q[:,1]*s_+q[:,2]*c],1)+[x,y,z]; p,u=quad(*q,r); P+=p; U+=u
    return np.array(P),np.array(U)
STEEL=(.01,.51,.49,.99); HEAD=(.502,.502,.998,.998); NAME=(.004,.212,.996,.496); PILE=(.004,.004,.996,.2)
def newsbox():
    T=1.; g=lambda *a,c=T,**k:(lambda q:add('newsbox',q[0],q[1],'box',c))(box(*a,per=.62,**k)); dark=(.10,.10,.11)
    g(.46,.03,.38,0,.015,0,STEEL,c=dark); [g(.045,.30,.045,x,.17,z,STEEL,c=dark,faces='xXzZ') for x in(-.18,.18) for z in(-.14,.14)]
    # the cabinet: sides, back, floor, roof; in front a frame round the window, set back by the door
    w,d,y0,y1=.50,.40,.30,.90; g(.025,y1-y0,d,-w/2+.0125,(y0+y1)/2,-.005,STEEL,faces='xXyYz'); g(.025,y1-y0,d,w/2-.0125,(y0+y1)/2,-.005,STEEL,faces='xXyYz'); g(w,y1-y0,.02,0,(y0+y1)/2,-.195,STEEL); g(w,.025,d,0,y0+.012,-.005,STEEL); g(w,.03,d+.02,0,y1-.005,0,STEEL)
    # name along both sides
    for s in(1,-1): x=s*.2512; p,u=quad((x,.42,s*.17),(x,.42,-s*.17),(x,.525,-s*.17),(x,.525,s*.17),NAME); add('newsbox',p,u,'box',T)
    # door: hinged below, with a bar to pull and a bevelled frame
    z=.198; fr=.045; wx0,wx1,wy0,wy1=-.185,.185,.47,.845
    g(.46,.115,.022,0,.395,z,STEEL); g(.46,.04,.022,0,.867,z,STEEL); [g(fr,wy1-wy0,.022,s*(.23-fr/2),(wy0+wy1)/2,z,STEEL) for s in(-1,1)]
    p,u=quad((-.2,.345,z+.0125),(.2,.345,z+.0125),(.2,.445,z+.0125),(-.2,.445,z+.0125),NAME); add('newsbox',p,u,'box',T)
    for a,b in(((wx0,wy0),(wx1,wy0)),((wx1,wy0),(wx1,wy1)),((wx1,wy1),(wx0,wy1)),((wx0,wy1),(wx0,wy0))): # rubber round the glass
        cx,cy=0,(wy0+wy1)/2; k=lambda p:(p[0]+(cx-p[0])*.055,p[1]+(cy-p[1])*.055,z-.008); p,u=quad((*a,z+.011),(*b,z+.011),k(b),k(a),STEEL); add('newsbox',p,u,'box',(.05,.05,.055))
    [g(.03,.03,.035,x,.872,z+.027,STEEL,c=(.55,.57,.6)) for x in(-.13,.13)]; g(.30,.024,.02,0,.872,z+.048,STEEL,c=(.62,.64,.67))
    [g(.05,.02,.02,x,.338,z+.012,STEEL,c=(.45,.46,.48)) for x in(-.15,.15)]
    # inside: today's front page behind the glass, a pile of papers below, dark walls
    p,u=quad((-.172,.475,.150),(.172,.475,.150),(.172,.835,.105),(-.172,.835,.105)); add('newsbox',p,u,'paper',.97); p,u=box(.40,.10,.24,0,.375,-.02,PILE,faces='xXzZ'); add('newsbox',p,u,'box',.97); p,u=quad((-.2,.426,.1),(.2,.426,.1),(.2,.426,-.14),(-.2,.426,-.14)); add('newsbox',p,u,'paper',.9)
    p,u=quad((-.225,.33,.09),(.225,.33,.09),(.225,.885,.09),(-.225,.885,.09),STEEL); add('newsbox',p,u,'box',(.035,.035,.04))
    # head with the slot, on the roof at the right, its front leaning back
    hx,hw,h0,h1=.09,.25,.90,1.08; f0,f1,b=.16,.12,-.06; A=lambda x,y,z:(hx+x*hw/2,y,z); fr=quad(A(-1,h0,f0),A(1,h0,f0),A(1,h1,f1),A(-1,h1,f1),HEAD); add('newsbox',*fr,'box',.97)
    for q in((A(1,h0,f0),A(1,h0,b),A(1,h1,b),A(1,h1,f1)),(A(-1,h0,b),A(-1,h0,f0),A(-1,h1,f1),A(-1,h1,b)),(A(1,h0,b),A(-1,h0,b),A(-1,h1,b),A(1,h1,b)),(A(-1,h1,f1),A(1,h1,f1),A(1,h1,b),A(-1,h1,b))): add('newsbox',*quad(*q,(.05,.55,.3,.72)),'box',(.72,.74,.76))
    g(.10,.035,.03,hx-.055,.918,.168,STEEL,c=(.5,.52,.54)) # cup for the coins it gives back
def linear(U,im,lift=1.):
    a=np.asarray(im.convert('RGB').resize((256,256),Image.BOX),np.float32)/255; u=U.mean(1); return np.clip(a[np.clip(((1-u[:,1]%1)*256).astype(int),0,255),np.clip((u[:,0]%1*256).astype(int),0,255)]**2.2*lift,0,1)
def fit(P,size): p=P.reshape(-1,3); lo,hi=p.min(0),p.max(0); return (P-[(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2])*(np.array(size)/(hi-lo))
def spin(P,a): c,s=np.cos(a),np.sin(a); return np.stack([P[...,0]*c+P[...,2]*s,P[...,1],P[...,2]*c-P[...,0]*s],-1)
def cut(P,f,at):
    """triangles split where f crosses a value"""
    for v in at:
        o=[]
        for t in P:
            d=np.array([f(p) for p in t])-v; k=d>0
            if k.all() or not k.any() or np.abs(d).min()<1e-5: o.append(t); continue
            a=[i for i in range(3) if k[i]!=k[(i+1)%3] and k[i]!=k[(i+2)%3]][0]; A,B,C=t[a],t[(a+1)%3],t[(a+2)%3]; x,y,z=d[a],d[(a+1)%3],d[(a+2)%3]; p=A+(B-A)*x/(x-y); q=A+(C-A)*x/(x-z); o+=[[A,p,q],[p,B,C],[p,C,q]]
        P=np.array(o)
    return P
def canopy(r,y,h,n=8,rows=7,drop=.10):
    """the pack's parasol cloth: eight fields, rings of colour that follow them, ribs below; seen from both sides"""
    A=np.arange(n)*2*np.pi/n; T=[]; sag=lambda k:h*(1-k**1.35)
    for i in range(n):
        a,b=A[i],A[(i+1)%n]; e=lambda k,t:np.array([r*k*np.sin(t),y+sag(k),r*k*np.cos(t)])
        for j in range(rows):
            k0,k1=j/rows,(j+1)/rows; c=0 if j%2==0 else 1; q=[[e(k0,a),e(k1,a),e(k1,b)]]+([[e(k0,a),e(k1,b),e(k0,b)]] if j else []); T+=[(np.array(t),c) for t in q]
        lo=lambda t:e(1,t)-[0,drop,0]; m=(e(1,a)+e(1,b))/2-[0,drop*.55,0]; T+=[(np.array(t),1) for t in([e(1,a),lo(a),m],[e(1,a),m,e(1,b)],[e(1,b),m,lo(b)])]
    P=np.array([t for t,_ in T]); c=np.array([[1.,1,1] if k==0 else [.93,.90,.82] for _,k in T]); return np.concatenate([P,P[:,::-1]]),np.concatenate([c,c*.62])
def pole(r,h,x=0,z=0,n=8,y0=0):
    P=[]; 
    for i in range(n): a,b=2*np.pi*i/n,2*np.pi*(i+1)/n; p=lambda t,y:[x+r*np.sin(t),y,z+r*np.cos(t)]; P+=[[p(a,y0),p(b,y0),p(b,h)],[p(a,y0),p(b,h),p(a,h)],[p(a,h),p(b,h),[x,h+r,z]]]
    return np.array(P)
if __name__=='__main__':
    B=Image.open(SRC+'psx-beach-environment-props-pack/Atlas texture Beach Assets 1.png').convert('RGB'); X=beach.things(); PICS={}
    newsbox(); PICS['box']=box_sheet(); PICS['paper']=paper()
    # lounger: bed at 0.36 m, a back that is not in the way of whoever lies on it, cloth in the item's colour
    P,U,N=X[43]; P=fit(P,(.70,.87,2.0)); top=P.reshape(-1,3)[P.reshape(-1,3)[:,1].argmax()]; P=spin(P,np.pi) if top[2]>0 else P; c=linear(U,B); cloth=(c.min(1)>.62)&(np.ptp(c,1)<.12); m=P.mean(1); bed=np.median(P[cloth&(m[:,2]>0)][...,1]); hin=P[cloth&(m[:,2]>0)][...,2].min(); k=.36/bed; P[...,1]*=k; bk=(P[...,2]<hin+.02)&(P[...,1]>.36); P[...,1]=np.where(bk,.36+(P[...,1]-.36)*.45,P[...,1]); C=np.where(cloth[:,None],1.,.97)*np.ones(3); print('lounger cloth',cloth.sum(),'of',len(P),'bed',bed.round(3),'hinge',hin.round(2)); add('lounger',P,U,'beach',C); add('lounger',P[cloth][:,::-1]-[0,.004,0],U[cloth][:,::-1],'beach',1.)
    P,U,N=X[48]; P=fit(P,(1.08,2.4,1.19)); add('guard',P,U,'beach',.97)
    # parasols
    for id,r,y,h,px in(('parasol',1.3,2.05,.42,0),('shade',1.35,2.35,.40,0)):
        P,c=canopy(r,y,h); add(id,P,None,None,c); add(id,pole(.026,y+h*.97,y0=.55 if id=='shade' else 0),None,None,(.86,.84,.78))
    # table of the cafe pack: marble top, turned foot
    p_='old-school-cafe-3d-motel'; T_=Image.open(SRC+p_+'/table_2_AlbedoTransparency.png').convert('RGB'); P0,_,U0,F0=read(p_,20); F0=clean(P0,F0); i=islands(P0,F0,2e3); t=F0[i==0]; q=P0[t]; mid=(q.reshape(-1,3).min(0)+q.reshape(-1,3).max(0))/2; k=np.array([np.hypot(*(P0[F0[i==j]].mean((0,1))-mid)[[0,2]])<.2 for j in range(i.max()+1)]); f=F0[k[i]]; top=P0[f]; tu=U0[f]
    P1,_,U1,F1=read(p_,19); F1=clean(P1,F1); i=islands(P1,F1,2e3); foot=P1[F1[i==0]]; fu=U1[F1[i==0]]; top=fit(top,(.92,.74,.92))+[0,.08,0]; foot=fit(foot,(.56,.13,.56)); add('table',top,tu,'table',.97,170); add('table',foot,fu,'table',(.55,.56,.58),90); print('table',len(top),len(foot))
    # chair of the old bar: tartan seat; legs shortened so that the seat is where people sit
    P0,_,U0,F0=read('old-bar',24); P0=np.stack([P0[:,0],P0[:,2],-P0[:,1]],1) if 0 else P0; F0=clean(P0,F0); I0=islands(P0,F0,50); ax=np.ptp(P0,0); lo=np.array([P0[F0[I0==j]].reshape(-1,3).min(0) for j in range(I0.max()+1)]); hi=np.array([P0[F0[I0==j]].reshape(-1,3).max(0) for j in range(I0.max()+1)]); up=1 if ax[1]<ax[2] else 2; print('old bar extent',ax.round(),'up',up)
    g=np.arange(len(lo)); 
    def root(a):
        while g[a]!=a: a=g[a]
        return a
    for a in range(len(lo)):
        for b in np.where(((lo[a]-3<hi)&(hi[a]+3>lo)).all(1))[0]: g[root(a)]=root(b)
    G=np.array([root(a) for a in range(len(lo))]); best=None
    for r in np.unique(G):
        f=F0[np.isin(I0,np.where(G==r)[0])]; e=np.ptp(P0[f].reshape(-1,3),0); 
        if e.max()>100 and e.max()<118 and (best is None or len(f)<len(best)): best=f
    P=P0[best]; e=np.ptp(P.reshape(-1,3),0); u_=e.argmax(); print('chair',len(best),e.round(1)); P=np.stack([P[...,0],P[...,2],-P[...,1]],-1) if u_==2 else P
    if P.reshape(-1,3)[:,1].argmax()>=0:
        p=P.reshape(-1,3); y=p[:,1]; hi_=p[y>y.max()-.2*np.ptp(y)].mean(0); lo_=(p.min(0)+p.max(0))/2; a=np.arctan2(hi_[0]-lo_[0],hi_[2]-lo_[2]); P=spin(P-lo_,-a+np.pi)
    P=fit(P,(.48,1.0,.52)); c=linear(U0[best],Image.open(SRC+'old-bar/c44b2f65.png')); sm=P.mean(1); n=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); n/=np.linalg.norm(n,axis=1)[:,None]+1e-9; seat=np.median(P[(n[:,1]>.9)&(np.hypot(sm[:,0],sm[:,2])<.2)][...,1]); print('seat at',seat.round(3)); P[...,1]=np.where(P[...,1]<seat,P[...,1]*.49/seat,.49+(P[...,1]-seat)*(.46/(1-seat))); add('chair',P,U0[best],'chair',.97)
    # terrace: the same table, two chairs, a parasol through the middle
    for s in(1,-1): add('cafe',spin(P,-s*np.pi/2)+[s*.86,0,0],U0[best],'chair',.97)
    add('cafe',top,tu,'table',.97,170); add('cafe',foot,fu,'table',(.55,.56,.58),90); q,c=canopy(1.35,2.35,.40); add('cafe',q,None,None,c); add('cafe',pole(.026,2.74),None,None,(.86,.84,.78))
    for x,z,h,c in((.22,.12,.10,(.8,.33,.06)),(-.2,-.13,.09,(.8,.8,.78))): p=pole(.036,h,x,z,7)+[0,.82,0]; add('cafe',p,None,None,c)
    # payphone: the unit of the old bar in our booth of worn steel
    ph=Image.open(SRC+'old-bar/_b14503d.png').convert('RGB'); P0,_,U0,F0=read('old-bar',39); F0=clean(P0,F0); P=P0[F0]; e=np.ptp(P.reshape(-1,3),0); print('phone',e.round(1)); P=np.stack([P[...,0],P[...,2],-P[...,1]],-1) if e.argmax()==2 else P; PH=P; np.savez(O+'phone.npz',P=P,U=U0[F0])
    p=P.reshape(-1,3); P=spin(P-(p.min(0)+p.max(0))/2,PHONE_TURN); P=fit(P,(.56,.86,.36))+[0,.98,-.215]; add('phone',P,U0[F0],'phone',1/1.0*.97)
    s=lambda *a,c,**k:(lambda q:add('phone',q[0],q[1],'box',c))(box(*a,STEEL,per=.62,**k)); pale=(.72,.77,.80)
    s(.95,.06,.8,0,.03,-.05,c=(.30,.32,.34)); s(.95,2.19,.05,0,1.155,-.42,c=(.55,.62,.66))
    for x in(-.45,.45): s(.08,.85,.7,x,.485,-.1,c=pale); s(.08,1.31,.07,x,1.56,.215,c=pale); s(.08,1.31,.07,x,1.56,-.36,c=pale); s(.08,.08,.7,x,2.2,-.1,c=pale)
    s(1.05,.32,.9,0,2.4,-.05,c=(.05,.18,.52)); s(.6,.035,.3,0,.965,-.25,c=(.5,.53,.56))
    for z,t in((.4015,1),(-.5015,-1)): p,u=quad((-t*.40,2.29,z),(t*.40,2.29,z),(t*.40,2.51,z),(-t*.40,2.51,z)); add('phone',p,u,'sign',.97)
    sg=I_(steel(512,140,14,8)*np.array([.92,.93,.9])); d=ImageDraw.Draw(sg); d.text((322,70),'PHONE',font=font('Inter Display:bold',92),fill=(18,60,140),anchor='mm'); d.ellipse((22,14,134,126),fill=(18,60,140)); d.arc((44,36,112,104),200,340,fill=(250,250,250),width=17); d.rounded_rectangle((36,58,62,88),7,fill=(250,250,250)); d.rounded_rectangle((94,58,120,88),7,fill=(250,250,250)); PICS['sign']=sg
    PICS.update(phone=I_(F(ph)*1.25),chair=I_(np.clip(F(Image.open(SRC+'old-bar/c44b2f65.png'))*1.25,0,1)**.72),table=T_,beach=B)
    # sheet 1024 x 1024 in cells of 256
    CELL=dict(box=(0,0,2,2),phone=(2,0,1,1),chair=(3,0,1,1),table=(2,1,1,1),beach=(0,2,2,2),paper=(2,2,2,2)); S=Image.new('RGB',(1024,1024),(255,255,255))
    for k,(x,y,w,h) in CELL.items(): S.paste(PICS[k].resize((w*256,h*256),Image.LANCZOS),(x*256,y*256))
    S.paste(PICS['sign'].resize((256,70),Image.LANCZOS),(768,256)); WHITE=(.9375,.5625) # the rest of that cell is white
    S.save(ROOT+'public/props/more.webp',quality=84,method=6); S.save(O+'sheet.png'); print('sheet',os.path.getsize(ROOT+'public/props/more.webp')//1024,'KB'); raw=bytearray(); parts=[]
    for r in R:
        n=len(r['P'])
        if r['U'] is None: U=np.tile(np.array(WHITE),(n,3,1))
        elif r['pic']=='sign': u=np.clip(r['U'],.01,.99); U=np.stack([(3+u[...,0])/4,1-(256+(1-u[...,1])*70)/1024],2)
        else: x,y,w,h=CELL[r['pic']]; u=r['U']-np.floor(r['U'].mean(1,keepdims=True)); u=np.clip(u,.002,.998); U=np.stack([(x+u[...,0]*w)/4,1-(y+(1-u[...,1])*h)/4],2)
        a=np.concatenate([r['P'].reshape(-1,3),U.reshape(-1,2),np.repeat(r['c'],3,0)],1).astype('<f4'); parts.append(dict(id=r['id'],at=len(raw),n=n*3,want=r['want'],pic=True)); raw+=a.tobytes()
    open(O+'raw.bin','wb').write(raw); json.dump(parts,open(O+'raw.json','w'))
