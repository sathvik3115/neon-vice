"""Street furniture from the prop packs: scaled to the size the game's own had, front along +Z, foot on the ground. Plain
surfaces take their colour from the texture into the corners, pictures share one sheet. Then simplify.mjs, then finish.py.
usage: build.py -> .cache/props/build/"""
import json,os,sys
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from packs import read,C,ROOT
O=C+'build/'; os.makedirs(O,exist_ok=True); FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def tex(n): return Image.open(f'{C}street/{n}_BaseColor.png').convert('RGB')
def box():
    """the post box: the marks of a real postal service go, an envelope and an invented name come"""
    im=tex('Post_box'); s=im.width/476; d=ImageDraw.Draw(im); blue=(30,30,86)
    for a,b,c,e in ((215,176,275,238),(340,336,400,398),(230,388,270,430),(345,136,408,170)): d.rectangle([v*s for v in(a,b,c,e)],fill=blue)
    for x,y in ((221,186),(347,344)):
        p=lambda u,v:((x+u*46+(1-v)*6)*s,(y+v*40)*s); d.polygon([p(0,0),p(1,0),p(1,.62),p(0,.62)],fill=(238,236,226)); d.line([p(0,0),p(.5,.36),p(1,0)],fill=(214,84,120),width=int(3*s)); d.text(p(.0,.68),'NEONPORT MAIL',fill=(238,236,226),font=ImageFont.truetype(FONT,int(5.4*s)))
    return im
def stop():
    """timetable and poster of the bus stop, both our own"""
    im=tex('BusStop_2_extra'); s=im.width/476; d=ImageDraw.Draw(im); f=lambda n:ImageFont.truetype(FONT,int(n*s)); q=lambda a,b,c,e:[v*s for v in(a,b,c,e)]
    d.rectangle(q(0,194,204,476),fill=(16,58,92))
    for i in range(12): d.rectangle(q(0,330+i*13,204,330+i*13+8),fill=(236-i*5,92+i*8,132+i*4))
    d.ellipse(q(52,250,152,350),fill=(255,190,92)); d.rectangle(q(0,352,204,476),fill=(24,86,118))
    for i in range(7): d.line(q(10+i*8,366+i*15,190-i*8,366+i*15),fill=(255,170,120),width=int(3*s))
    d.text((14*s,206*s),'SUNSET',fill=(255,244,226),font=f(38)); d.text((16*s,440*s),'NEONPORT BY BUS',fill=(255,244,226),font=f(17))
    d.rectangle(q(204,194,410,476),fill=(244,243,238)); d.rectangle(q(204,194,410,232),fill=(24,150,146)); d.text((214*s,201*s),'BAY LINE',fill=(255,255,255),font=f(22)); d.text((340*s,206*s),'7 12',fill=(255,214,90),font=f(16))
    for i,n in enumerate(('Ocean Beach','Flamingo Beach','Neon Point','Coral Island','Downtown','Little Haiti','Little Havana','Bayside','Neonport')):
        y=242+i*25; d.text((214*s,y*s),n,fill=(40,44,56),font=f(11)); d.text((330*s,y*s),f'{6+i//4}:{(i*7+5)%60:02d}  {9+i//3}:{(i*11+20)%60:02d}',fill=(90,94,106),font=f(9)); d.line(q(214,y+18,400,y+18),fill=(206,206,200),width=int(s))
    return im
def menu(P,N,U):
    """the sign board: the pack's 'valet parking' becomes the menu of a cafe"""
    im=tex('StreetSign_2'); d=ImageDraw.Draw(im); w=im.width; a=np.linalg.norm(np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]),axis=1)
    for side in (1,-1):
        k=(N[...,2].mean(1)*side>.8); i=np.where(k)[0]; i=i[a[i]>.5*a[i].max()]; u=U[i].reshape(-1,2); x0,x1=u[:,0].min()*w,u[:,0].max()*w; y0,y1=(1-u[:,1].max())*w,(1-u[:,1].min())*w; W=x1-x0; H=y1-y0; print('face',side,[round(v) for v in(x0,y0,x1,y1)])
        d.rectangle((x0,y0,x1,y1),fill=(30,34,38)); f=lambda n:ImageFont.truetype(FONT,int(W*n)); c=lambda y,t,n,col:d.text((x0+W/2,y0+H*y),t,font=f(n),fill=col,anchor='mm')
        c(.13,'CAFE',.24,(255,214,120)); c(.27,'FLAMINGO',.115,(255,140,170)); d.line((x0+W*.14,y0+H*.35,x1-W*.14,y0+H*.35),fill=(230,230,220),width=max(1,int(W*.012)))
        for j,t in enumerate(('CORTADITO  1.50','ICED TEA  1.25','KEY LIME PIE  2.75','CUBANO  3.95')): c(.45+j*.115,t,.075,(236,236,226))
        c(.92,'OPEN TILL LATE',.07,(110,214,206))
    return im
def machine():
    """front of the cash machine as one picture, seen straight on, with the name of a real bank gone from its screen"""
    im=tex('ATM'); d=ImageDraw.Draw(im); d.rectangle((822,705,962,752),fill=(4,4,214)); f=ImageFont.truetype(FONT,19); d.text((892,728),'24 HOURS',font=f,fill=(240,244,255),anchor='mm')
    sys.path.insert(0,ROOT+'tools/map/plants'); from draw import draw
    P,N,U=read('street',33); p=P.reshape(-1,3); lo,hi=p.min(0),p.max(0); a=np.asarray(im.convert('RGBA'),np.float32)/255; Q=(P-[(lo[0]+hi[0])/2,lo[1],0])/[(hi[0]-lo[0]),(hi[1]-lo[1]),1]; q,_=draw(Q,U,np.zeros(len(P),int),[a],(256,256),256,0,0,ss=3); return Image.fromarray((np.clip(q[...,:3]*1.12,0,1)*255).astype(np.uint8))
def flat_uv(P):
    """places on a picture that was taken from the front"""
    p=P.reshape(-1,3); lo,hi=p.min(0),p.max(0); return np.stack([(P[...,0]-lo[0])/(hi[0]-lo[0]),(P[...,1]-lo[1])/(hi[1]-lo[1])],2)
def signs():
    """stickers of the dumpster and the boards of the hot dog cart"""
    im=Image.new('RGB',(512,512),(30,64,36)); d=ImageDraw.Draw(im); f=lambda n:ImageFont.truetype(FONT,n); t=lambda x,y,s,n,c:d.text((x,y),s,font=f(n),fill=c,anchor='mm')
    d.rectangle((0,0,255,159),fill=(238,238,230)); d.rectangle((0,0,255,44),fill=(20,132,128)); t(128,22,'NEONPORT',34,(255,255,255)); t(128,76,'CITY CLEANING',27,(24,90,88)); t(128,116,'KEEP LID CLOSED',21,(200,60,90)); t(128,143,'Nr. 27',18,(90,96,100))
    d.rectangle((256,0,511,159),fill=(240,196,40)); d.rectangle((264,8,503,151),outline=(20,20,20),width=5); t(384,50,'NO PARKING',34,(20,20,20)); t(384,104,'IN FRONT',34,(20,20,20))
    d.rectangle((0,160,511,335),fill=(196,40,44)); d.rectangle((8,168,503,327),outline=(255,214,120),width=6); t(256,222,'HOT DOGS',84,(255,244,226)); t(256,292,'THE BEST ON THE BAY',35,(255,214,120))
    d.rectangle((0,336,511,511),fill=(255,232,170)); t(256,366,'MENU',44,(196,40,44))
    for i,(a,b) in enumerate((('CLASSIC','4'),('CHILI DOG','6'),('COLA','2'))): y=406+i*36; d.text((60,y),a,font=f(28),fill=(60,40,30),anchor='lm'); t(440,y,b,28,(60,40,30))
    return im
def quad(c,right,up,w,h,cell):
    """a board: its middle, which way is right and up, size, and [left, top, right, bottom] on the picture of signs() in parts"""
    c,r,u=np.array(c,float),np.array(right,float)*w/2,np.array(up,float)*h/2; a,b,e,g=c-r-u,c+r-u,c+r+u,c-r+u; x0,y0,x1,y1=cell; U=[[x0,1-y1],[x1,1-y1],[x1,1-y0],[x0,1-y0]]
    return np.array([[a,b,e],[a,e,g]]),np.array([[U[0],U[1],U[2]],[U[0],U[2],U[3]]])
def fit(P,size,mid=None,turn=0):
    if turn: c,s=np.cos(turn),np.sin(turn); P=np.stack([P[...,0]*c+P[...,2]*s,P[...,1],P[...,2]*c-P[...,0]*s],2)
    p=P.reshape(-1,3); lo,hi=(p.min(0),p.max(0)) if mid is None else mid; P=P-[(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2]; return P*(np.array(size)/(hi-lo))
def shades(U,im,lift=1.):
    """colour of the texture at the corners, over a small patch, in linear light"""
    a=np.asarray(im.resize((128,128),Image.BOX),np.float32)/255; u=U.mean(1); c=a[np.clip(((1-u[:,1]%1)*128).astype(int),0,127),np.clip((u[:,0]%1*128).astype(int),0,127)]; return np.clip(c**2.2*lift,0,1)
def one(P):
    """the first of several that stand apart"""
    c=P.mean(1)[:,[0,2]]; m=c[0]
    for _ in range(6): k=np.hypot(*(c-m).T)<.28; q=c[k]; m=(q.min(0)+q.max(0))/2
    return k
CART=(2.0,2.9,1.8)
R=[] # id, list of parts (P, colour per triangle or None, UV, picture), triangles wanted
def plain(id,n,t,size,want,lift=1.,turn=0,flat=None,pick=None):
    P,N,U=read('street',n)
    if pick is not None: k=pick(P); P,U=P[k],U[k]
    P=fit(P,size,turn=turn); c=np.tile(np.array(flat,float)**2.2,(len(P),1)) if flat else shades(U,t if isinstance(t,Image.Image) else tex(t),lift); return dict(id=id,P=P,c=c,U=None,pic=None,want=want)
def pictured(id,n,t,size,want,pic,turn=0,mid=None,pick=None):
    P,N,U=read('street',n)
    if pick is not None: k=pick(P); P,U=P[k],U[k]
    return dict(id=id,P=fit(P,size,mid,turn),c=np.full((len(P),3),.97),U=U,pic=pic,want=want,im=t if isinstance(t,Image.Image) else tex(t))
if __name__=='__main__':
    m=lambda n:(lambda q:(q.min(0),q.max(0)))(np.concatenate([read('street',k)[0].reshape(-1,3) for k in n])); B=m((1,72)); S=(3.95,2.68,1.72)
    R+= [plain('hydrant',14,'FireHydrant',(.40,.80,.38),420,2.6), plain('meter',34,'Parking_meter',(.2,1.34,.1),260,1.7), plain('bin',29,None,(.6,.93,.6),420,flat=(.24,.54,.48)),
      plain('postbox',41,'Post_box',(.62,1.24,.62),420,2.2,flat=(.2,.32,.66)), plain('bollard',4,'Post_barrier',(.24,.95,.24),90,1.1,pick=one),
      plain('planter',62,'Flower_bed_square',(1.05,.72,1.05),60,1.05), plain('bowl',61,'Flower_bed_pot',(1.25,.62,1.25),320,1.1),
      pictured('bench',45,'Bench_wood',(1.9,1.0,.66),520,'bench'), pictured('crate',69,'Box_4',(.66,.66,.66),40,'crate'), pictured('pallet',40,'Pallet_2',(1.16,.14,.96),220,'pallet'), pictured('board',53,menu(*read('street',53)),(.6,.87,.48),180,'board'),
      pictured('busstop',1,'BusStop_2_metal',None,800,'stop_metal',mid=B) if 0 else dict(id='busstop',P=(read('street',1)[0]-[(B[0][0]+B[1][0])/2,B[0][1],(B[0][2]+B[1][2])/2])*(np.array(S)/(B[1]-B[0])),c=np.tile(np.array([.16,.36,.34])**2.2,(len(read('street',1)[0]),1)),U=None,pic=None,want=900)]
    # the bus stop is three models: frame, roof, and bench with the timetable
    T=lambda P:(P-[(B[0][0]+B[1][0])/2,B[0][1],(B[0][2]+B[1][2])/2])*(np.array(S)/(B[1]-B[0])); P,N,U=read('street',72); P=T(P); k=P[...,1].mean(1)>2.15; print('roof',k.sum(),'walls',(~k).sum(),P[~k].reshape(-1,3).min(0).round(2),P[~k].reshape(-1,3).max(0).round(2)); R.append(dict(id='busstop',P=P[k],c=np.tile(np.array([.8,.9,.9])**2.2,(k.sum(),1)),U=None,pic=None,want=260))
    P,N,U=read('street',2); P=T(P); k=P[...,1].max(1)<.7; q=P[k].reshape(-1,3); P[k]+=np.array([-.72,0,-.33])-[(q[:,0].min()+q[:,0].max())/2,0,(q[:,2].min()+q[:,2].max())/2]; R.append(dict(id='busstop',P=P,c=np.full((len(P),3),.97),U=U,pic='stop',want=152,im=stop())); print('bench of the stop',P.reshape(-1,3).min(0).round(2),P.reshape(-1,3).max(0).round(2))
    # the envelope of the post box: two small pictures on its sides
    e=box(); e.save(O+'post.png'); s=e.width/476; art=e.crop([int(v*s) for v in(217,182,277,232)]); art.save(O+'art.png')
    q=lambda a,b,c,d:[[a,b,c],[a,c,d]]; w,h=.17,.14; pts=[]
    for sx in (1,-1): x=sx*.313; pts+=q([x,.78-h,sx*w],[x,.78-h,-sx*w],[x,.78+h,-sx*w],[x,.78+h,sx*w])
    R.append(dict(id='postbox',P=np.array(pts,float),c=np.full((4,3),.97),U=np.tile(np.array(q([0,0],[1,0],[1,1],[0,1]),float),(2,1,1)),pic='post',want=4,im=art))
    # dumpster: colours from the texture, once its real signs are painted over
    im=tex('Dumpster_base'); d=ImageDraw.Draw(im)
    for b in ((150,176,454,356),(700,38,908,136),(806,184,932,354)): d.rectangle(b,fill=(28,62,34))
    n=(31,32); S=(2.0,1.36,1.18); q=np.concatenate([read('street',k)[0].reshape(-1,3) for k in n]); mid=(q.min(0),q.max(0))
    for k,(t,l,w) in {31:(im,3.6,420),32:(tex('Dumpster_lid'),2.2,190)}.items(): P,N,U=read('street',k); R.append(dict(id='dumpster',P=fit(P,S,mid),c=shades(U,t,l),U=None,pic=None,want=w))
    for c,r,w,h,cell in (([-.45,.72,.0],[1,0,0],.56,.35,(0,0,.5,.3125)),([.5,.74,.0],[1,0,0],.42,.26,(.5,0,1,.3125))):
        front=max(p for p in np.linspace(.3,.7,41) if True); P,U=quad([c[0],c[1],.605],r,[0,1,0],w,h,cell); R.append(dict(id='dumpster',P=P,c=np.full((2,3),.97),U=U,pic='signs',want=2,im=signs()))
    # cash machine: relief from the model, picture from the front
    P,N,U=read('street',33); P=fit(P,(.78,.98,.1)); R.append(dict(id='atm',P=P,c=np.full((len(P),3),.97),U=flat_uv(P),pic='atm',want=170,im=machine()))
    # hot dog cart of Arabic Street: 67,000 triangles
    P,N,U=read('arabic',11); t=Image.open(C+'arabic/Food_Kart_02_BaseColor.1001.png').convert('RGB'); a=np.asarray(t.resize((1024,1024),Image.LANCZOS),np.float32)/255; u=U.mean(1); c=a[np.clip(((1-u[:,1]%1)*1024).astype(int),0,1023),np.clip((u[:,0]%1*1024).astype(int),0,1023)]
    P=fit(P,CART); y=P[...,1]; m=P.mean(1); ext=np.linalg.norm(P.max(1)-P.min(1),axis=1); red=(c[:,0]>c[:,2]*1.25)
    spit=(m[:,1]>1.08)&(m[:,1]<1.78)&(np.abs(m[:,2])<.12)&(m[:,0]>-.46)&(m[:,0]<-.14)&(ext<.25)&red # a hot dog stand needs no kebab
    keep=~(spit|(m[:,1]>1.9*1.2-.12)|((m[:,2]>.28)&(m[:,1]>1.55))|((np.hypot(m[:,0]-.1,m[:,2])<.09)&(m[:,1]>1.9))); P,c,m=P[keep],c[keep],m[keep]
    # a handful of clean colours instead of what a poster leaves on one triangle; white takes the vendor's colour
    hi,lo=c.max(1),c.min(1); sat=(hi-lo)/(hi+1e-3); warm=(c[:,0]>c[:,1]*1.25)&(c[:,1]>c[:,2]); k=np.tile([.66,.68,.70],(len(c),1)); k[(hi<.24)]=[.05,.05,.055]; k[(sat>.75)&warm&(hi>.45)]=[1,1,1]; k[(sat>.2)&warm&(hi>.3)&(sat<=.75)]=[.62,.47,.3]; big=(np.abs(m[:,2]+.27)<.06)&(m[:,1]>.2); k[big&(sat>.5)]=[.88,.84,.74]
    P=P*[-1,1,-1]; P[...,0]-=.22; low=P[...,1].max(1)<1.60; P,k=P[low],k[low]; R.append(dict(id='cart_hotdog',P=P,c=k,U=None,pic=None,want=1000,clean=True))
    for mid_,w,h,cell in (([.02,2.10,.50],1.12,.26,(0,.3125,1,.655)),([.3,1.24,.275],.44,.6,(0,.655,1,1)),): P,U=quad(mid_,[1,0,0],[0,1,0],w,h,cell); R.append(dict(id='cart_hotdog',P=P,c=np.full((2,3),.97),U=U,pic='signs',want=2,im=signs()))
    # the sheet: 256 px a picture, the last one white for all that has only colour
    pics=[]; 
    for r in R:
        if r['pic'] and r['pic'] not in [p for p,_ in pics]: pics.append((r['pic'],r['im']))
    sheet=Image.new('RGB',(1024,1024),(255,255,255)); cell={}
    for i,(p,im) in enumerate(pics): sheet.paste(Image.eval(im.resize((256,256),Image.LANCZOS),{'crate':lambda v:min(255,int(v*1.95)),'bench':lambda v:min(255,int(v*1.5)),'pallet':lambda v:min(255,int(v*1.45))}.get(p,lambda v:v)),(i%4*256,i//4*256)); cell[p]=(i%4,i//4)
    assert len(pics)<16,len(pics); os.makedirs(ROOT+'public/props',exist_ok=True); sheet.save(ROOT+'public/props/sheet.webp',quality=82,method=6); print('sheet',[p for p,_ in pics],os.path.getsize(ROOT+'public/props/sheet.webp')//1024,'KB')
    raw=bytearray(); parts=[]
    for r in R:
        n=len(r['P'])
        if r['U'] is None: U=np.full((n,3,2),[.875,.125])
        else: x,y=cell[r['pic']]; U=np.clip(r['U'],.004,.996); U=np.stack([(x+U[...,0])/4,1-(y+1-U[...,1])/4],2)
        a=np.concatenate([r['P'].reshape(-1,3),U.reshape(-1,2),np.repeat(r['c'],3,0)],1).astype('<f4'); parts.append(dict(id=r['id'],at=len(raw),n=n*3,want=r['want'],pic=bool(r['pic']))); raw+=a.tobytes()
    open(O+'raw.bin','wb').write(raw); json.dump(parts,open(O+'raw.json','w')); print([(p['id'],p['n']//3) for p in parts])
