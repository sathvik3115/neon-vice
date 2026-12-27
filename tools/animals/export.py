"""From coat.py's results to raw arrays for pack.mjs, and the pictures. Order: coat.py, export.py, pack.mjs"""
import json,os,sys
from coat import *
O=C+'raw/'; os.makedirs(O,exist_ok=True); PUB=ROOT+'public/animals/'; os.makedirs(PUB,exist_ok=True); out=[]
for name,p,n,kind in LIST:
    z=np.load(f'{C}rigged_{name}.npz'); P,N,U,F,I,K,W=[z[k] for k in 'PNUFIKW']; v=np.unique(F); new=np.zeros(len(P),int); new[v]=np.arange(len(v))
    eye=[p_ for p_ in range(1,I.max()+1)]; e=[]
    for q in eye: a=P[np.unique(F[I==q])]; e.append([q,*((a.min(0)+a.max(0))/2),np.ptp(a,0).max()])
    a=np.concatenate([P[v],N[v],U[v],K[v],W[v]],1).astype('<f4'); a.tofile(f'{O}{name}.v'); new[F].astype('<u4').tofile(f'{O}{name}.f'); I.astype('<i4').tofile(f'{O}{name}.i')
    out.append(dict(id=name,n=len(v),t=len(F),bones=z['A'].round(5).tolist(),ends=z['E'].round(5).tolist(),H=float(z['H']),chest=float(z['chest']),bone=BONES,parent=PARENT))
    if name!='cat': Image.open(f'{C}coat_{name}.png').convert('RGB').resize((512,512),Image.LANCZOS).save(PUB+name+'.webp',quality=80,method=6)
for i in range(14): Image.open(f'{SRC}cartoon-cats-pack/Cat_color_{i+1}.png').convert('RGB').resize((512,512),Image.LANCZOS).save(f'{PUB}cat_{i+1}.webp',quality=78,method=6)
json.dump(out,open(O+'raw.json','w'))
