"""Label and cloth of the molotov: public/weapons/molotov.webp, 512 x 256. Left the worn label of a rum of our own, right the
cloth (burlap from the owner's beach pack), oily below and scorched above."""
import os,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))+'/'; rng=np.random.default_rng(12); T='/usr/share/fonts/truetype/'
import subprocess
def font(fam,n): return ImageFont.truetype(subprocess.run(['fc-match','-f','%{file}',fam],capture_output=True,text=True).stdout,n)
def cloud(w,h,o=5,k=4):
    a=np.zeros((h,w))
    for i in range(o): s=k*2**i; a+=np.asarray(Image.fromarray(rng.random((s,s)).astype(np.float32)).resize((w,h),Image.BICUBIC))/2**i
    a-=a.min(); return a/a.max()
S=1024; im=Image.new('RGB',(S,S),(232,214,172)); d=ImageDraw.Draw(im); t=lambda y,s,f,c:d.text((S/2,y),s,font=f,fill=c,anchor='mm')
red=(150,32,30); ink=(44,30,24)
d.rectangle((40,40,S-40,S-40),outline=red,width=14); d.rectangle((66,66,S-66,S-66),outline=red,width=4)
t(140,'NEONPORT · FLORIDA',font('C059:bold',46),ink); 
d.pieslice((S/2-190,230,S/2+190,610),180,360,fill=(214,120,40)); 
for i in range(6): d.rectangle((S/2-200,330+i*18+i*i*2,S/2+200,330+i*18+i*i*2+4+i*2),fill=(232,214,172))
for i in range(5): d.arc((130+i*8,410+i*16,S-130-i*8,520+i*16),200,340,fill=(30,84,96),width=7)
for sx in(-1,1): # palms
    x=S/2+sx*300; d.line([(x,520),(x-sx*14,400),(x-sx*34,300)],fill=ink,width=15)
    for an in np.radians([-20,12,42,75,105,138,168,200]):
        q=[(x-sx*34+np.cos(an)*r*118,300-np.sin(an)*r*105+r*r*92) for r in np.linspace(0,1,9)]
        for k in range(8): d.line([q[k],q[k+1]],fill=ink,width=int(17-k*1.7)); d.line([q[k+1],(q[k+1][0]-np.cos(an)*6,q[k+1][1]+26-k*2)],fill=ink,width=5)
t(650,'CAYO ROJO',font('C059:bold',118),red); t(752,'DARK RUM',font('C059:bold',74),ink); d.line((210,806,S-210,806),fill=red,width=5); t(852,'AGED EIGHT SUMMERS',font('C059',40),ink); t(916,'70 cl       40% vol',font('C059',40),ink)
a=np.asarray(im,float)/255; c1=cloud(S,S); c2=cloud(S,S,6,9); fib=cloud(S,S,4,120)
a*=(.90+.16*fib)[...,None]; a*=(1-.30*np.clip(c1-.55,0,1)[...,None]*2*np.array([.6,.9,1.2])); worn=np.clip((c2-.66)*9,0,1)[...,None]; a=a*(1-worn*.65)+np.array([.86,.80,.68])*worn*.65 # faded, rubbed
yy,xx=np.mgrid[0:S,0:S]; ring=np.abs(np.hypot(xx-760,yy-300)-150)<13+c1*10; a[ring]*=np.array([.80,.70,.55]) # a wet glass stood here
run=np.clip(1-np.abs(xx-300-40*c2)/60,0,1)*(yy>300)*.35; a*=1-run[...,None]*np.array([.5,.7,.9])
for y0,s in((360,.0015),(700,-.001)): crease=np.abs(yy-y0-60*c1-s*(xx-500)**2*.3)<2.5; a[crease]=a[crease]*.5+.45 # folds
edge=np.minimum(np.minimum(xx,S-xx),np.minimum(yy,S-yy))+ (c2-.5)*60; tear=(np.hypot(xx-S,yy-S)<250*(.7+.6*c1))|(np.hypot(xx,yy)<130*(.6+.8*c2)); al=((edge>16)&~tear).astype(float); rim=np.asarray(Image.fromarray((al*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)),float)/255; a=a*(1-(rim<.8)[...,None]*.35)+(rim<.8)[...,None]*np.array([.75,.68,.55])*.35
lab=np.dstack([np.clip(a,0,1),al])
B=Image.open(os.path.expanduser('~/Downloads/neon-vice-wave2/src/psx-beach-environment-props-pack/Atlas texture Beach Assets 1.png')).convert('RGB'); s=B.width/512; k=np.asarray(B.crop([int(v*s) for v in(206,358,270,462)]).resize((S,S),Image.LANCZOS),float)/255
k=k.mean(2,keepdims=True)*np.array([1.62,1.55,1.36]); k=np.clip(k,0,1)**.9; v=yy/S; oil=np.clip((v-.45+.25*(c1-.5))*3,0,1)[...,None]; k=k*(1-oil*np.array([.45,.58,.74])); burn=np.clip((.30-v+.24*(c2-.5))*6,0,1)[...,None]; k=k*(1-burn*.95); ember=(np.abs(v-.27-.24*(c2-.5))<.02)[...,None]; k=np.where(ember,np.array([.95,.35,.08]),k)
o=np.concatenate([lab,np.dstack([np.clip(k,0,1),np.ones((S,S))])],1); Image.fromarray((o*255).astype(np.uint8)).resize((512,256),Image.LANCZOS).save(R+'public/weapons/molotov.webp',quality=84,method=6); Image.fromarray((o[...,:3]*255).astype(np.uint8)).resize((1024,512)).save(R+'tools/map/.cache/animals/molotov.jpg'); print(os.path.getsize(R+'public/weapons/molotov.webp')//1024,'KB')
