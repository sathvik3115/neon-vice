# The packs of assets-rr as numpy: rr.py load; rr.py list: which models belong to which car, by position
import sys,os,glob,json,numpy as np
H=os.path.dirname(os.path.abspath(__file__));W=H+'/.cache/w/rr/';S=os.path.expanduser('~/Downloads/neon-vice-wave2/src/rr-')
PACKS=['full','hyper','wrecked','traffic']
def parse(f):
    v,vt,vn,idx=[],[],[],[]
    for l in open(f):
        if l[:2]=='v ': v.append(l.split()[1:4])
        elif l[:3]=='vt ': vt.append(l.split()[1:3])
        elif l[:3]=='vn ': vn.append(l.split()[1:4])
        elif l[0]=='f':
            p=[x.split('/') for x in l.split()[1:]];assert all(len(set(y for y in q if y))==1 for q in p)
            p=[int(q[0])-1 for q in p];idx+= [(p[0],p[i-1],p[i]) for i in range(2,len(p))]
    return np.array(v,np.float32),np.array(vt,np.float32),np.array(vn,np.float32),np.array(idx,np.int32)
def load():
    for p in PACKS:
        o={}
        for f in glob.glob(S+p+'/model_*.obj'):
            n=int(f.split('_')[-1][:-4]);v,t,m,i=parse(f);o[f'v{n}']=v;o[f't{n}']=t;o[f'n{n}']=m;o[f'i{n}']=i
        np.savez(W+p+'.npz',**o);print(p,len(o)//4)
def cars(p):
    z=np.load(W+p+'.npz');M=[];n=sum(1 for k in z.files if k[0]=='v')
    for k in range(n):
        v=z[f'v{k}'];lo,hi=v.min(0),v.max(0);M.append((k,(lo+hi)/2,hi-lo,len(z[f'i{k}'])))
    # x along, y across, z up in the files? the vertical is the smallest extent of the whole pack
    A=np.concatenate([z[f'v{k}'] for k in range(n)]);up=int(np.argmin(np.ptp(A,0)));pl=[a for a in range(3) if a!=up]
    one=[m for m in M if max(m[2][pl])<24 and max(m[2][pl])>8];C=[]
    for m in sorted(one,key=lambda m:-m[3]):
        c=next((c for c in C if np.hypot(*(c['c']-m[1][pl]))<2.6),None)
        if c: c['m'].append(m)
        else: C.append({'c':m[1][pl],'m':[m]})
    many=[m for m in M if not any(m is q for c in C for q in c['m'])]
    return C,many,up,z
if __name__=='__main__':
    if sys.argv[1]=='load': load()
    if sys.argv[1]=='list':
        for p in PACKS:
            C,many,up,z=cars(p);print('==',p,len(C),'cars, up',up,' shared:',[m[0] for m in many])
            for c in sorted(C,key=lambda c:tuple(c['c'])): print('  at',c['c'].round(0),' '.join(f"{m[0]}({m[3]})" for m in c['m']))
