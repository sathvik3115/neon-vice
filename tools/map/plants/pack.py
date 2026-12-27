"""First half of the packing: sheets of textures (512 and 256 px a layer) and the raw numbers for pack.mjs."""
import math
from common import *
import models as M
O=C+'models/'; P=ROOT+'public/plants/'; import os; os.makedirs(P,exist_ok=True)
info=json.load(open(O+'info.json')); pics=np.load(O+'pics.npz'); S=512; L=[np.asarray(Image.open(O+f'layer_{n}.png'),np.float32)/255 for n in M.LAYER]; cur=None
for e in info:
    if 'pic' not in e: continue
    i=e['pic']; 
    if i%4==0: cur=np.zeros((S,S,4),np.float32); L.append(cur)
    im=pics[e['name']]; al=im[...,3]>.12; rows=[]
    # how wide the picture is at each height: three panes that follow it leave out most of what is empty
    w=[(np.where(r)[0].min(),np.where(r)[0].max()+1) if r.any() else None for r in al]; top=next(i for i,r in enumerate(w) if r); cut=[256]
    y=e['crown'] or e['h']*.42; cb=int(np.clip(256-(y*.8-e['py'])/e['px']*256,top+30,240)); c2=int(np.clip(256-(e['crown']-e['py'])/e['px']*256,top+12,cb-6)) if e['crown'] else (cb+top)//2; bands=[(cb,256),(c2,cb),(top,c2)]
    for a,b in bands: q=[r for r in w[a:b] if r]; rows.append([1-b/256,1-a/256,(min(r[0] for r in q)-1.5)/256,(max(r[1] for r in q)+1.5)/256] if q else [1-b/256,1-a/256,.45,.55])
    e['panes']=[[round(float(v),4) for v in r] for r in rows]; im=np.dstack([M.dilate(im[...,:3],im[...,3],.35),im[...,3]]); cur[i%4//2*256:i%4//2*256+256,i%2*256:i%2*256+256]=im; e['pl']=len(L)-1; e['pu']=i%2*.5; e['pv']=.5-i%4//2*.5
cols=6
# a browser's canvas forgets the colour of clear pixels, so nothing is quite clear: alpha starts at a tenth (plants/material.js)
for size,name,q in ((512,'sheet',80),(256,'sheet_lo',78)):
    W=Image.new('RGBA',(cols*size,-(-len(L)//cols)*size),(60,80,30,26))
    for i,l in enumerate(L):
        c=l.copy(); c[...,3]=.1+.9*np.clip(c[...,3],0,1); im=Image.fromarray((np.clip(c,0,1)*255+.5).astype(np.uint8),'RGBA')
        if size!=512:
            a=np.asarray(im,np.float32).reshape(size,2,size,2,4); w=np.clip((a[...,3:]-26)/229,.02,1); al=a[...,3].mean((1,3)); rgb=(a[...,:3]*w).sum((1,3))/w.sum((1,3)); al=26+np.clip((al-26)*1.12,0,229); im=Image.fromarray(np.dstack([rgb,al]).clip(0,255).astype(np.uint8),'RGBA')
        W.paste(im,(i%cols*size,i//cols*size))
    W.save(P+name+'.webp',quality=q,alpha_quality=80,method=6,exact=True); print(name,W.size,os.path.getsize(P+name+'.webp')//1024,'KB')
def ring(P,y):
    """middle and half width of the trunk at one height"""
    q=[]
    for a,b in ((0,1),(1,2),(2,0)):
        u,v=P[:,a],P[:,b]; k=(u[:,1]-y)*(v[:,1]-y)<0; t=((y-u[k,1])/(v[k,1]-u[k,1]))[:,None]; q.append(u[k]+(v[k]-u[k])*t)
    q=np.concatenate(q)
    if len(q)<4: return None
    c=(q[:,[0,2]].min(0)+q[:,[0,2]].max(0))/2; return [float(c[0]),y,float(c[1]),float(np.median(np.hypot(*(q[:,[0,2]]-c).T)))]
for e in info:
    if not (e['crown'] or e['name'][:4]=='tree'): continue
    z=np.load(O+e['name']+'_0.npz'); P=z['P'][z['F']==0]; e['trunk']=[r for r in (ring(P,y) for y in (.5,2.4,(e['crown'] or e['h']*.42)*.96)) if r]; t=e['trunk']; t[:]=[t[0]]+[r for r in t[1:] if r[3]<t[0][3]*(1.7 if e['name'][:4]=='tree' else 9) and r[1]>1]
    if len(t)==1: t.append([t[0][0],e['h']*.34,t[0][2],t[0][3]])
    print(e['name'],np.round(e['trunk'],2).tolist())
raw=bytearray(); parts=[]
for e in info:
    for i in range(2):
        if f't{i}' not in e: continue
        z=np.load(O+f"{e['name']}_{i}.npz"); n=len(z['P']); a=np.concatenate([z['P'].reshape(-1,3),z['N'].reshape(-1,3),z['U'].reshape(-1,2),np.repeat(z['T'],3)[:,None],np.repeat(z['F'],3)[:,None],z['K'].reshape(-1,1)],1).astype('<f4'); parts.append(dict(name=e['name'],v=i,at=len(raw),n=n*3)); raw+=a.tobytes()
open(C+'raw.bin','wb').write(raw); json.dump(dict(info=info,parts=parts,layers=len(L),cols=cols),open(C+'raw.json','w')); print('layers',len(L),'triangles',sum(p['n'] for p in parts)//3)
