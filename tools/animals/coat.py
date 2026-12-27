"""Coats. Six dogs and the cats have theirs in the pack; the others came with a mask of fur strokes only, or with nothing, and are
painted here: on the picture's own layout, from the place on the body each point belongs to."""
import numpy as np
from PIL import Image
from rig import *
from view import DOGS
S=1024
def bake(P,N,U,F,I,K,W):
    """for every point of the picture: place, direction, bone weights and piece"""
    pos=np.zeros((S,S,3),np.float32); nor=np.zeros((S,S,3),np.float32); wt=np.zeros((S,S,len(BONES)),np.float32); pc=np.full((S,S),-1,int); full=np.zeros((len(P),len(BONES))); np.put_along_axis(full,K,W,1); hit=0
    x=U[:,0]*S; y=(1-U[:,1])*S
    for t in np.argsort(-I):
        a,b,c=F[t]; X=x[[a,b,c]]; Y=y[[a,b,c]]; x0,x1,y0,y1=int(max(0,X.min()-1)),int(min(S-1,X.max()+1)),int(max(0,Y.min()-1)),int(min(S-1,Y.max()+1)); d=(Y[1]-Y[2])*(X[0]-X[2])+(X[2]-X[1])*(Y[0]-Y[2])
        if abs(d)<1e-6 or x1<x0 or y1<y0: continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); u=((Y[1]-Y[2])*(gx-X[2])+(X[2]-X[1])*(gy-Y[2]))/d; v=((Y[2]-Y[0])*(gx-X[2])+(X[0]-X[2])*(gy-Y[2]))/d; w=1-u-v; k=(u>=-.02)&(v>=-.02)&(w>=-.02)
        if not k.any(): continue
        B_=np.stack([u,v,w],-1)[k]; s=(slice(y0,y1+1),slice(x0,x1+1)); hit+=((pc[s][k]>=0)&(np.linalg.norm(pos[s][k]-B_@P[[a,b,c]],axis=1)>.03)).sum(); pos[s][k]=B_@P[[a,b,c]]; nor[s][k]=B_@N[[a,b,c]]; wt[s][k]=B_@full[[a,b,c]]; pc[s][k]=I[t]
    return pos,nor,wt,pc,hit
_r=np.random.default_rng(5).random((64,64,64)).astype(np.float32)
def noise(q):
    i=np.floor(q).astype(int); f=(q-i).astype(np.float32); f=f*f*(3-2*f); o=0
    for a in(0,1):
        for b in(0,1):
            for c in(0,1): o=o+_r[(i[...,0]+a)&63,(i[...,1]+b)&63,(i[...,2]+c)&63]*(f[...,0] if a else 1-f[...,0])*(f[...,1] if b else 1-f[...,1])*(f[...,2] if c else 1-f[...,2])
    return o
def fbm(q,n=3): return sum(noise(q*2**k+k*17.3)/2**k for k in range(n))/sum(1/2**k for k in range(n))
def step(a,b,x): t=np.clip((x-a)/(b-a+1e-9),0,1); return t*t*(3-2*t)
def hexc(h): return np.array([int(h[i:i+2],16) for i in(0,2,4)],np.float32)/255
C_=dict(white='ece8e0',cream='e6d2ae',yellow='d9b984',tan='b5763c',red='b8642c',rust='9a5226',black='1d1b1d',grey='6f7278',dgrey='3a3b40',fawn='c79a63',choc='5a3420',sable='8c6238',pink='c98a86',mouth='7a3a3c',tongue='c76a72',tooth='e9e0c8')
C_={k:hexc(v) for k,v in C_.items()}
def paint(kind,P,F,I,J,m,b):
    pos,nor,wt,pc,_=b; H=J['H']; q=pos/H; n=nor/(np.linalg.norm(nor,axis=2,keepdims=True)+1e-6); g=lambda *a:sum(wt[...,B[x]] for x in a); side=np.sign(pos[...,0])
    A,E=table(J); zf,zh=J['fl'][1][2],J['hl'][0][2]; cy=J['chestY']; s=(pos[...,2]-zh)/(zf-zh)+.22*((pos[...,1]-cy)/(H-cy)-.5)+.45*(fbm(q*5+31)-.5); cy=J['chestY']; v=(pos[...,1]-cy)/(H-cy) # along and up the trunk
    wob=(fbm(q*9)-.5); wob2=(fbm(q*26+9)-.5); v_=v+wob*.35+wob2*.12; head=g('head','jaw'); tail=g('tail1','tail2','tail3'); fl=g('fl_up','fl_low','fl_paw','fr_up','fr_low','fr_paw'); hl=g('hl_up','hl_low','hl_foot','hl_toe','hr_up','hr_low','hr_foot','hr_toe'); neck=g('neck')
    low=1-step(.75,1.05,pos[...,1]/cy+wob*.25) # legs under the trunk
    eye=J['eye']; nose=J['nose']; mz=np.clip((pos[...,2]-eye[2])/(nose[2]-eye[2]),-3,1.2)+wob*.3 # 0 at the eyes, 1 at the nose
    cap=(pos[...,1]-m.y(pos[...,2]))/H+wob*.05; mid=np.abs(pos[...,0])/H+wob*.02; ears=head*step(.02,.07,(pos[...,1]-eye[1])/H)*step(-.02,-.07,(pos[...,2]-eye[2])/H); under=step(.15,.75,-n[...,1])
    if J.get('drop'): ears=head*step(.055,.08,np.abs(pos[...,0])/H)*step(-.03,-.08,(pos[...,2]-eye[2])/H)
    mix=lambda a,c,t: a*(1-t[...,None])+(C_[c] if isinstance(c,str) else c)*t[...,None]
    hd=step(.35,.65,head+wob*.3); col=np.zeros((S,S,3),np.float32)
    def base(c): col[...]=C_[c] if isinstance(c,str) else c
    def saddle(c,h=.35,front=1.05,tone=1): nonlocal col; col=mix(col,c,step(h,h+.12,v_)*(1-hd)*step(front+.08,front-.05,s+wob*.2)*tone)
    def mask(c,a=.0,b_=.35,t=1): nonlocal col; col=mix(col,c,hd*step(a,b_,mz)*t)
    def white(neckring=False,chest=True,legs=True,blaze=True,muzzle=True,c='white'):
        nonlocal col
        if chest: col=mix(col,c,np.maximum(step(.62,.35,v_)*step(.2,.6,under+step(.9,1.1,s)*.6),step(.95,1.12,s+wob*.5+(v-.4)*.12)*step(.95,.6,v_)*step(-.05,.45,n[...,2]+wob*.8))*(1-hd))
        if legs: col=mix(col,c,low)
        if neckring: col=mix(col,c,step(.35,.6,neck+wob*.4)*(1-hd))
        if muzzle: col=mix(col,c,hd*step(.30,.45,mz)*step(.10,.06,cap)); 
        if blaze: col=mix(col,c,hd*step(.035,.02,mid)*step(-1.2,-.8,mz)*step(1.0,.8,mz)*step(.0,.03,cap)); col=mix(col,c,hd*step(.05,.02,cap)*step(-1.5,-.5,mz))
    def points(c): # the tan marks of black dogs
        nonlocal col
        col=mix(col,c,hd*step(.12,.3,mz)*step(.075,.045,cap)); col=mix(col,c,hd*step(.022,.012,np.hypot(np.abs(pos[...,0])-abs(eye[0])*.75,pos[...,1]-eye[1]-.045*H)/H+wob*.02)*step(-.2,.1,mz+.2)); col=mix(col,c,step(.6,.42,pos[...,1]/cy+wob*.2)*(1-hd)); col=mix(col,c,step(.10,.06,np.hypot(np.abs(pos[...,0])/H-.07,(v-.42)*.4)+wob*.05)*step(.95,1.08,s)*(1-hd)); col=mix(col,c,under*tail)
    k=kind
    if k=='beagle': base('white'); saddle('black',.42,.95); col=mix(col,'tan',step(.35,.55,v_)*(1-hd)*step(.80,.95,s+wob*.2)); col=mix(col,'tan',step(.62,.9,v_)*0+step(.5,.8,hl+0)*step(.5,.9,v_)*.75); col=mix(col,'tan',hd); white(chest=False,legs=False); col=mix(col,'black',tail*step(.2,.5,g('tail1','tail2'))); col=mix(col,'white',step(.55,.8,g('tail3')))
    elif k=='corgi': base('red'); white(neckring=True); col=mix(col,'white',step(.35,.1,v_)*(1-hd)*.9)
    elif k=='dalmatian':
        base('white'); c=q*17; i=np.floor(c); best=np.full((S,S),9.,np.float32)
        for a in range(-1,2):
            for e in range(-1,2):
                for h in range(-1,2):
                    j=i+[a,e,h]; r=[_r[(j[...,0].astype(int)*7+t)&63,(j[...,1].astype(int)*13+t*5)&63,(j[...,2].astype(int)*3+t*11)&63] for t in range(4)]; d=np.sqrt((j[...,0]+r[0]-c[...,0])**2+(j[...,1]+r[1]-c[...,1])**2+(j[...,2]+r[2]-c[...,2])**2)/(.22+.36*r[3]); best=np.minimum(best,d)
        col=mix(col,'black',step(1.08,.88,best+wob2*.4)); col=mix(col,'black',ears*step(.35,.55,fbm(q*7+3)))
    elif k=='frenchie': base('fawn'); saddle('sable',.6,1.1,.45); mask('black',.05,.45,.92); col=mix(col,'dgrey',ears*.75); col=mix(col,'white',step(1.0,1.15,s)*step(.75,.45,v_)*step(.1,.6,n[...,2])*(1-hd)*.85)
    elif k=='husky': base('white'); saddle('dgrey',.30,1.3); col=mix(col,'grey',step(.12,.35,v_)*step(.45,.25,v_)*(1-hd)*.6); col=mix(col,'dgrey',hd*step(.085,.115,cap+.03*step(.0,-1,mz))*step(.55,.2,mz)); col=mix(col,'white',hd*step(.03,.015,np.hypot(np.abs(pos[...,0])-abs(eye[0])*.7,pos[...,1]-eye[1]-.04*H)/H)); col=mix(col,'dgrey',tail*step(.3,-.3,-n[...,1])*.9)
    elif k=='jack': base('white'); col=mix(col,'tan',hd*step(.42,.25,mz)); white(chest=False,legs=False,muzzle=True); col=mix(col,'black',step(.60,.66,fbm(q*3.1+2.2)+.12*v)*(1-hd)*(1-low)); col=mix(col,'tan',tail*step(.4,.8,g('tail1')))
    elif k=='labrador': base('yellow'); col=mix(col,'cream',step(.45,.1,v_)*.7); col=mix(col,'tan',ears*.45)
    elif k=='pug': base('fawn'); col=mix(col,'cream',step(.5,.1,v_)*.5); mask('black',-.05,.35,.95); col=mix(col,'black',ears*.93); saddle('sable',.85,1.2,.4)
    elif k=='rottweiler': base('black'); points('rust')
    elif k in('shepherd','gsd','gsdpup'):
        base('tan'); col=mix(col,'cream',step(.4,.0,v_)*.35); h=.46 if k!='gsdpup' else .15; saddle('black',h,1.25,.96); col=mix(col,'black',step(.3,.7,neck)*step(.75,1.0,v_)*(1-hd)); mask('black',.1,.7,.93); col=mix(col,'dgrey',hd*step(.10,.14,cap)*step(.3,-.4,mz)*.75); col=mix(col,'dgrey',ears*.7); col=mix(col,'black',tail*step(.2,-.4,-n[...,1])*.85); 
        if k=='gsdpup': col=mix(col,'black',(1-hd)*(1-low)*.35)
    elif k in('shiba','spitzred','spitzpup'): base('red' if k!='spitzpup' else 'tan'); saddle('sable',.75,1.2,.3); white(chest=True,legs=False,blaze=False,c='cream'); col=mix(col,'cream',step(.45,.15,v_)*(1-hd)*.8); col=mix(col,'cream',low*step(.7,.35,pos[...,1]/cy)); col=mix(col,'cream',hd*step(.05,.02,cap)); col=mix(col,'cream',tail*under)
    elif k=='spitz': base('white'); col=mix(col,'cream',step(.5,.9,v_)*.35+ears*.4)
    elif k=='toy': base('black'); points('tan'); col=mix(col,'tan',ears*.4)
    elif k in('malinois','malpup'): base('fawn' if k=='malinois' else 'tan'); saddle('sable',.45,1.2,.65); col=mix(col,'cream',step(.35,.05,v_)*.5); mask('black',-.05,.5,.95); col=mix(col,'black',ears*.85); col=mix(col,'black',step(.4,.9,g('tail3'))*.8)
    elif k in('hound','houndpup'): base('choc'); col=mix(col,'white',step(1.0,1.15,s)*step(.75,.45,v_)*step(.1,.6,n[...,2])*(1-hd)*.9); col=mix(col,'white',step(.22,.12,pos[...,1]/cy+wob*.15)*.85)
    else: raise SystemExit(kind)
    # fur: strokes along the body, down the legs; a little dirt and shade below
    ax=np.where((low>.5)[...,None],[95,16,95],[95,70,17]).astype(np.float32); fur=noise(q*ax+wob[...,None]*2)*.6+noise(q*ax*1.9+7)*.4; sh=1+(fur-.5)*(.34 if k in('husky','shepherd','gsd','spitz','corgi','shiba') else .22)+wob*.10
    sh*=1-.22*under*(1-hd)-.10*step(.35,.05,pos[...,1]/cy); lum=col.mean(2); col=col*sh[...,None]+((fur-.35)*.05*(lum<.2))[...,None]
    # ears inside, rims of eyes, lips, nose
    inn=ears*step(.25,.7,n[...,2])*(0 if J.get('drop') else 1); col=mix(col,C_['pink']*.8,inn*.55)
    ed=np.minimum(np.linalg.norm(pos-eye,axis=2),np.linalg.norm(pos-eye*[-1,1,1],axis=2)); col=mix(col,'black',step(m.er*1.55,m.er*1.1,ed)*.9*(pc==0))
    lip=np.abs(pos[...,1]-m.y(pos[...,2]))/H; T=np.unique(F[I==m.tongue]); tq=P[T]; tx=np.abs(tq[:,0]).max(); inside=(pc==0)&(pos[...,2]>m.z0-.02*H)&(np.abs(pos[...,1]-m.y(pos[...,2]))<.055*H)&(np.abs(pos[...,0])<tx*2.1)&(((m.y(pos[...,2])-.01*H-pos[...,1])*n[...,1]-pos[...,0]*n[...,0]*1.0)>.0)
    col=np.where(inside[...,None],C_['mouth'],col); col=mix(col,'black',(pc==0)*(~inside)*step(.022,.008,lip)*step(m.z0+.34*(m.z1-m.z0),m.z0+.5*(m.z1-m.z0),pos[...,2])*.8)
    zn=nose[2]-J.get('noseL',.03)*H; col=mix(col,'black',step(zn-.006*H,zn+.004*H,pos[...,2])*(cap>.012)*step(.045,.035,np.abs(pos[...,0])/H))
    # eyes, tongue, teeth
    for p in range(1,I.max()+1):
        k_=pc==p
        if not k_.any(): continue
        if p in m.eyes:
            q_=P[np.unique(F[I==p])]; c=(q_.min(0)+q_.max(0))/2; d=(pos[k_]-c); d/=np.linalg.norm(d,axis=1,keepdims=True)+1e-9; look=np.array([np.sign(c[0])*(.75 if J['H']>.0 else .5),.05,.70]); look/=np.linalg.norm(look); t=np.degrees(np.arccos(np.clip(d@look,-1,1))); iris=C_['tan']*.75 if kind!='husky' else hexc('9cc3dc'); e=np.where((t<17)[:,None],[.02,.02,.02],np.where((t<44)[:,None],iris,hexc('b9aca0')*.6)); hi=np.array([np.sign(c[0])*.5,.55,.65]); hi/=np.linalg.norm(hi); e=np.where((np.degrees(np.arccos(np.clip(d@hi,-1,1)))<9)[:,None],[1,1,1],e); col[k_]=e
        elif p==m.tongue: col[k_]=C_['tongue']*(1+(fur[k_][:,None]-.5)*.15)
        else: q_=P[np.unique(F[I==p])]; col[k_]=C_['tooth'] if np.ptp(q_,0).max()<.06*H else C_['mouth']*1.25
    return spread(col,pc>=0)
def spread(col,k):
    """colour runs over the borders of the layout, for smaller versions of the picture"""
    col=col.copy(); k=k.copy()
    for _ in range(12):
        a=np.zeros_like(col); c=np.zeros(k.shape,np.float32)
        for d in((0,1),(0,-1),(1,0),(-1,0)): a+=np.roll(col*k[...,None],d,(0,1)); c+=np.roll(k,d,(0,1))
        e=~k&(c>0); col[e]=(a/np.maximum(c,1)[...,None])[e]; k|=e
    col[~k]=col[k].mean(0); return np.clip(col,0,1)
# name, pack, number, coat (None: the pack's own), weight of the eye's drop ears
LIST=[('beagle','b',0,'beagle'),('collie','b',1,None),('boxer','b',2,None),('bullterrier','b',3,None),('corgi','b',4,'corgi'),('dalmatian','b',5,'dalmatian'),('doberman','b',6,None),('frenchie','b',7,'frenchie'),('husky','b',8,'husky'),('jack','b',9,'jack'),('labrador','b',10,'labrador'),('pitbull','b',11,None),('pug','b',12,'pug'),('retriever','b',13,None),('rottweiler','b',14,'rottweiler'),('shepherd','b',15,'shepherd'),('shiba','b',16,'shiba'),('spitz','b',17,'spitz'),('toy','b',18,'toy'),
 ('basenji','f',0,'spitzred'),('basenji_p','f',1,'spitzpup'),('malinois','f',2,'malinois'),('malinois_p','f',3,'malpup'),('hound_p','f',4,'houndpup'),('hound','f',5,'hound'),('gsd','f',6,'gsd'),('gsd_p','f',7,'gsdpup'),('cat','c',13,None)]
PK=dict(b='dogs-big-pack-v2',f='dogs-family-packs',c='cartoon-cats-pack'); DROP={'beagle','labrador','dalmatian','pug','rottweiler','hound','hound_p','jack'}
def coat(e):
    name,p,n,kind=e; pack=PK[p]; P,N,U,F,I,J,m,K,W=rig(pack,n); J['drop']=name in DROP
    if kind: b=bake(P,N,U,F,I,K,W); im=Image.fromarray((paint(kind,P,F,I,J,m,b)*255).astype(np.uint8)); hit=int(b[4])
    else: im=Image.open(f'{SRC}{pack}/'+(DOGS[n]+'.png' if p=='b' else f'Cat_color_{n+1}.png')).convert('RGB').resize((S,S),Image.LANCZOS); hit=0
    im.save(f'{C}coat_{name}.png'); T,E=table(J); np.savez(f'{C}rigged_{name}.npz',P=P,N=N,U=U,F=F,I=I,K=K,W=W,A=T,E=E,H=J['H'],chest=J['chestY']); return name,hit,len(F)
if __name__=='__main__':
    import sys; from concurrent.futures import ProcessPoolExecutor
    sys.path.insert(0,ROOT+'tools/map/plants')
    from draw import draw; from PIL import ImageDraw
    pick=[e for e in LIST if len(sys.argv)<2 or e[0] in sys.argv[1].split(',')]
    def show(e):
        r=coat(e); z=np.load(f'{C}rigged_{e[0]}.npz'); P,N,U,F=z['P'],z['N'],z['U'],z['F']; t=np.asarray(Image.open(f'{C}coat_{e[0]}.png').convert('RGBA'),float)/255; out=[]
        for yaw,w in((-np.pi/2,400),(-.45,240)):
            x=P[:,2] if w==400 else P[:,0]*np.cos(yaw)-P[:,2]*np.sin(yaw); s=min((w-20)/np.ptp(x),285/np.ptp(P[:,1])); im,_=draw(P[F],U[F],np.zeros(len(F),int),[t],(w,310),s,(x.min()+x.max())/2,-.01,yaw=yaw,N=N[F],sun=np.array([.65,.65,.4]),ss=2); out.append(Image.fromarray((np.clip(im[...,:3]*im[...,3:]+(1-im[...,3:])*.92,0,1)*255).astype(np.uint8)))
        o=Image.new('RGB',(640,310)); o.paste(out[0],(0,0)); o.paste(out[1],(400,0)); ImageDraw.Draw(o).text((3,3),f'{r}',fill='red'); return o
    with ProcessPoolExecutor(6) as p: L=list(p.map(show,pick))
    c=3; O=Image.new('RGB',(c*640,-(-len(L)//c)*310)); [O.paste(q,(i%c*640,i//c*310)) for i,q in enumerate(L)]; O.save(C+'coats.jpg',quality=88)
