"""Joints and weights for the dogs and cats, found from their shape: distances along the skin from the paws and the tip of
the tail give the middle line of every limb. All bones lie in planes along the body, at rest their axes are those of the world."""
import numpy as np
from scipy.sparse import coo_matrix,csgraph
from packs import *
BONES=['hips','spine','chest','neck','head','jaw','tail1','tail2','tail3','fl_up','fl_low','fl_paw','fr_up','fr_low','fr_paw','hl_up','hl_low','hl_foot','hl_toe','hr_up','hr_low','hr_foot','hr_toe']
PARENT=[-1,0,1,2,3,4,0,6,7,2,9,10,2,12,13,0,15,16,17,0,19,20,21]
B={b:i for i,b in enumerate(BONES)}
# where the shape alone does not tell: tip of the tail, and what is to be known of odd ones (fractions of the height at the withers)
TAIL={('dogs-family-packs',0):(.90,-.33),('dogs-family-packs',1):(.93,-.45)}
SKULL={('dogs-family-packs',1):.27,('dogs-family-packs',3):.27,('dogs-family-packs',4):.27,('dogs-family-packs',7):.25,('cartoon-cats-pack',13):.27,('dogs-big-pack-v2',7):.25,('dogs-big-pack-v2',12):.24,('dogs-big-pack-v2',17):.26,('dogs-big-pack-v2',18):.2}
def weld(P,eps=5e4):
    _,i,w=np.unique(np.round(P*eps),axis=0,return_index=True,return_inverse=True); return i,w.reshape(-1)
def graph(Q,f):
    e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); l=np.linalg.norm(Q[e[:,0]]-Q[e[:,1]],axis=1)+1e-9; n=len(Q); g=coo_matrix((l,(e[:,0],e[:,1])),(n,n)).tocsr(); return g.maximum(g.T)
def line(Q,g,seed,step,far):
    """rings of equal distance from the seeds along the skin: distance, middle, width of each"""
    d=csgraph.dijkstra(g,indices=np.atleast_1d(seed),min_only=True); o=[]
    for a in np.arange(0,far,step):
        k=(d>=a)&(d<a+step*1.5)
        if k.sum()>2: q=Q[k]; o.append((a,*((q.min(0)+q.max(0))/2),np.ptp(q,0).max()))
    return np.array(o),d
def joints(pack,n,P,F,I,over={}):
    i,w=weld(P); Q=P[i]; f=w[F[I==0]]; f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]; g=graph(Q,f); used=np.zeros(len(Q),bool); used[f]=True; V=np.where(used[:,None],Q,np.nan)
    J={}; cat='cat' in pack; mid=np.abs(Q[:,0])<.012*(1 if np.ptp(P[:,1])>.4 else .7)
    # belly and back over the length
    def prof(z,r=.02): k=used&(np.abs(Q[:,0])<.03*np.ptp(P[:,2]))&(np.abs(Q[:,2]-z)<r); return (Q[k,1].min(),Q[k,1].max()) if k.any() else (0,0)
    pf=used&(Q[:,1]<.02*np.ptp(P[:,1])); zf=np.median(Q[pf&(Q[:,2]>0),2]); zh=np.median(Q[pf&(Q[:,2]<0),2]); L=zf-zh
    H=prof(zf-.05*L)[1]; J['H']=H; J['L']=L
    chest=np.median([prof(zf-t*L)[0] for t in(.2,.24,.28,.32)]) if not cat else .5*H; J['chestY']=chest
    for s,x in (('l',1),('r',-1)):
        for leg,zz in (('f',zf),('h',zh)):
            k=np.where(used&(Q[:,1]<.015*H)&(Q[:,0]*x>0)&(np.abs(Q[:,2]-zz)<.35*L))[0]; R,d=line(Q,g,k,.02*H,1.0*H); y=R[:,2]; J[leg+s]=R
    # tail
    if (pack,n) in TAIL: y,z=TAIL[pack,n]; t=np.argmin(np.hypot(Q[:,1]-y*np.ptp(P[:,1]),Q[:,2]-z)+(~used)*9)
    else: t=np.argmin(np.where(used&(Q[:,1]>(.12 if pack=='dogs-family-packs' or cat else .6)*H),Q[:,2]+(0 if not cat else 0),9))
    R,d=line(Q,g,t,.02*H,1.3*H); w0=np.median(R[1:8,4]); big=np.where((R[:,4]>max(2.4*w0,.2*H))&(R[:,0]>.08*H))[0]; e=big[0] if len(big) else len(R)-1; R=R[:max(e,3)]; T=[R[-1,1:4],R[int(len(R)*.62),1:4],R[int(len(R)*.3),1:4],Q[t]]; [v.__setitem__(0,0) for v in T]; T[0]=T[0]+[0,0,.03*H]; J['tail']=T; J['tailD']=(d,R[-1,0])
    trunk=d>R[-1,0]
    fz=lambda R,y: np.array([np.interp(y,R[:,2],R[:,c]) for c in(1,2,3)])
    for s in 'lr':
        R=J['f'+s]; top=np.argmax(R[:,2]>chest*.86) or len(R); R=R[:max(top,4)]; o=np.argsort(R[:,2]); R=R[o]
        el=fz(R,chest*.9); el[1]=chest*1.0; el[2]-=.02*H; wr=fz(R,chest*.36); pa=fz(R,chest*.13); sh=np.array([el[0]*.92,chest+.52*(H-chest),el[2]+.13*H]); J['f'+s]=[sh,el,wr,pa]
        R=J['h'+s]; bel=prof(zh+.35*L)[0]; R=R[:max(np.argmax(R[:,2]>bel*.95) or len(R),4)]; R=R[np.argsort(R[:,2])]
        k=used&(Q[:,0]*(1 if s=='l' else -1)>0)&(Q[:,1]>.12*H)&(Q[:,1]<.42*H)&(Q[:,2]<zh+.15*L)&(Q[:,2]>zh-.3*L)&trunk; b=Q[k]; hock=b[b[:,2]<np.percentile(b[:,2],4)].mean(0) if not cat else b[b[:,2]<np.percentile(b[:,2],4)].mean(0)
        c=fz(R,hock[1]); hock=np.array([c[0],hock[1],hock[2]*.6+c[2]*.4]); toe=fz(R,.035*H); foot=fz(R,.06*H); bt=prof(zh)[1]
        hip=np.array([hock[0]*.8,.80*prof(zh+.12*L)[1],zh+.10*L]); kn=np.array([hock[0]*1.02,hock[1]+.52*(hip[1]-hock[1]),0]); kn[2]=hip[2]+(.085 if not cat else .15)*H; J['h'+s]=[hip,kn,hock,np.array([foot[0],.05*H,foot[2]-.0*H])]
    # trunk and head
    hip=(J['hl'][0]+J['hr'][0])/2; J['hips']=np.array([0,prof(zh+.1*L)[1]*.86,zh+.08*L]); J['spine']=np.array([0,sum(prof(zh+.48*L))*.5+.08*H,zh+.48*L]); J['chest']=np.array([0,chest+.62*(H-chest),zf-.12*L])
    eye=over.get('eye'); nose=np.array([0,0,np.nanmax(V[:,2])]); k=used&(Q[:,2]>nose[2]-.01*H); nose[1]=Q[k,1].mean()
    J['nose']=nose; J['eye']=eye; J['neck']=np.array([0,H*.93,zf+.05*L]); J['head']=np.array([0,eye[1]-.015*H,eye[2]-SKULL.get((pack,n),.17)*H]); J['jaw']=np.array([0,over['hinge'][0],over['hinge'][1]])
    return J,(i,w,Q,f,g,used)
def table(J):
    """rest place of every bone, and its far end"""
    o={'hips':(J['hips'],J['spine']),'spine':(J['spine'],J['chest']),'chest':(J['chest'],J['neck']),'neck':(J['neck'],J['head']),'head':(J['head'],J['nose']),'jaw':(J['jaw'],J['nose']-[0,.04*J['H'],0])}
    for k in range(3): o[f'tail{k+1}']=(J['tail'][k],J['tail'][k+1])
    for s in 'lr':
        a=J['f'+s]; o[f'f{s}_up']=(a[0],a[1]); o[f'f{s}_low']=(a[1],a[2]); o[f'f{s}_paw']=(a[2],a[3]-[0,a[3][1],-.03*J['H']])
        a=J['h'+s]; o[f'h{s}_up']=(a[0],a[1]); o[f'h{s}_low']=(a[1],a[2]); o[f'h{s}_foot']=(a[2],a[3]); o[f'h{s}_toe']=(a[3],a[3]+[0,-.03*J['H'],.07*J['H']])
    return np.array([o[b][0] for b in BONES]),np.array([o[b][1] for b in BONES])
def weights(P,F,I,J,M,mouth,rad):
    """M=(weld data); mouth(q)-> how much a point belongs to the lower jaw; rad: thickness of each bone in heights"""
    i,w,Q,f,g,used=M; A,E=table(J); H=J['H']; n=len(Q); D=np.zeros((n,len(BONES)))
    for b in range(len(BONES)):
        a,e=A[b],E[b]; v=e-a; t=np.clip(((Q-a)@v)/(v@v),0,1); D[:,b]=np.linalg.norm(Q-a-t[:,None]*v,axis=1)/(rad[BONES[b]]*H)
    W=1/(D+.05)**5
    side=Q[:,0]
    for b,name in enumerate(BONES):
        if name[1:2] in 'lr' and '_' in name: W[:,b]*=1/(1+np.exp(-(side if name[1]=='l' else -side)/(.008*H)))
        if name[0]=='f' and '_' in name and name[3:]!='up': W[:,b]*=1/(1+np.exp((Q[:,1]-J['chestY']*1.06)/(.02*H)))
        if name[0]=='f' and '_' in name: W[:,b]*=1/(1+np.exp((np.abs(Q[:,2]-J['fl'][1][2]-.03*H)-.20*H)/(.015*H)))
        if name[0]=='h' and '_' in name: W[:,b]*=1/(1+np.exp((Q[:,2]-J['hl'][1][2]-.10*H)/(.015*H)))
    k=1/(1+np.exp((J['head'][2]+.01*H-Q[:,2])/(.02*H)))/(1+np.exp((J['head'][1]-.16*H-Q[:,1])/(.02*H)))
    for b,name in enumerate(BONES):
        if name not in('head','jaw'): W[:,b]*=1-.97*k
    # the tail only where the skin is the tail's, the head only before the throat
    d,e=J['tailD']; k=1/(1+np.exp((d-e)/(.02*H))); 
    for b in ('tail1','tail2','tail3'): W[:,B[b]]*=k
    for b in ('hips','spine','hl_up','hr_up','hl_low','hr_low','hl_foot','hr_foot'): W[:,B[b]]*=1-.97*k
    W[:,B['jaw']]=0; W/=W.sum(1,keepdims=True)
    c=g.copy(); c.data=1/(c.data+.004*H); s=np.asarray(c.sum(1)).reshape(-1); s[s==0]=1
    for _ in range(14): W=np.where((s>0)[:,None],.45*W+.55*(c@W)/s[:,None],W)
    j=mouth(Q); W=W*(1-j)[:,None]; W[:,B['jaw']]+=j
    o=W[w]
    for p in range(1,I.max()+1): # eyes, teeth and tongue go with the head or the jaw as one piece
        v=np.unique(F[I==p]); m=mouth.piece(P[v]); o[v]=0; o[v,B['head']]=1-m; o[v,B['jaw']]=m
    k=np.argsort(-o,1)[:,:4]; q=np.take_along_axis(o,k,1); q[q<.02]=0; q[q.sum(1)==0,0]=1; return k,q/q.sum(1,keepdims=True)
class Mouth:
    """the lower jaw: everything under the line of the open mouth, before its corner"""
    def __init__(s,P,F,I,H):
        s.H=H; n=I.max()+1; C=[]
        for p in range(1,n): q=P[np.unique(F[I==p])]; C.append((p,(q.min(0)+q.max(0))/2,np.ptp(q,0),len(q)))
        E=[(a,b) for a in C for b in C if a[1][0]>.008*H and abs(a[1][0]+b[1][0])<.02*H and np.abs(a[1][1:]-b[1][1:]).max()<.012*H and np.abs(a[2]-b[2]).max()<.008*H and a[3]>60 and min(a[2][0],a[2][1])>.018*H and a[1][1]>0]
        a,b=max(E,key=lambda e:e[0][1][1]); s.eyes=(a[0],b[0]); s.eye=a[1]; s.er=max(a[2])/2
        m=[c for c in C if c[0] not in s.eyes and c[1][1]<s.eye[1] and c[1][1]>.4*H]; t=max((c for c in m if abs(c[1][0])<.01*H),key=lambda c:c[2][2]); s.tongue=t[0]; q=P[np.unique(F[I==t[0]])]; s.z0=q[:,2].min(); s.z1=q[:,2].max()
        L=[]; e=np.linspace(s.z0,s.z1,9)
        for a,b in zip(e[:-1],e[1:]):
            k=(q[:,2]>=a)&(q[:,2]<=b)
            if k.any(): L.append(((a+b)/2,q[k,1].max()))
        L=np.array(L)[1:]; s.a,s.b=np.polyfit(L[:,0],L[:,1],1); s.b+=.006*H; s.hinge=(s.a*s.z0+s.b-.01*H,s.z0-.02*H)
    def y(s,z): return s.a*z+s.b
    def __call__(s,q): f=lambda x:1/(1+np.exp(-x/(.006*s.H))); return f(s.y(q[:,2])-q[:,1])*f(q[:,2]-s.z0-.02*s.H)*(q[:,1]>s.hinge[0]-.2*s.H)
    def piece(s,q): c=(q.min(0)+q.max(0))/2; return float(c[1]<s.y(c[2]) and c[2]>s.z0-.01*s.H and np.ptp(q[:,2])>0 and c[1]<s.eye[1]-.03*s.H)
RAD=dict(hips=.17,spine=.19,chest=.21,neck=.13,head=.12,jaw=.05,tail1=.05,tail2=.045,tail3=.04)
for s in 'lr': RAD.update({f'f{s}_up':.10,f'f{s}_low':.055,f'f{s}_paw':.05,f'h{s}_up':.11,f'h{s}_low':.065,f'h{s}_foot':.045,f'h{s}_toe':.045})
def rig(pack,n):
    P,N,U,F=load(pack,n)
    if 'family' not in pack: k=strips(P,F)&(islands(P,F)==0); F=F[~k]
    I=islands(P,F); H=np.ptp(P[:,1])*(.8 if n!=17 or 'big' not in pack else .85); m=Mouth(P,F,I,H)
    if 'family' not in pack: # whiskers, and strips that hang loose at the ears
        c=np.bincount(I); top=np.array([P[F[I==p]][...,1].mean() for p in range(I.max()+1)]); k=(c[I]>=25)&((I==0)|(I==m.eyes[0])|(I==m.eyes[1])|(top[I]<m.eye[1])); F=F[k]; I=islands(P,F); m=Mouth(P,F,I,H)
    J,M=joints(pack,n,P,F,I,dict(eye=m.eye,hinge=m.hinge)); K,W=weights(P,F,I,J,M,m,RAD); return P,N,U,F,I,J,m,K,W
if __name__=='__main__':
    import sys; from concurrent.futures import ProcessPoolExecutor; from PIL import Image,ImageDraw
    sys.path.insert(0,ROOT+'tools/map/plants')
    from draw import draw
    def show(a):
        try:
            P,N,U,F,I,J,m,K,W=rig(*a); c=np.random.default_rng(3).random((len(BONES),3))*.75+.25; C_=np.einsum('vkc,vk->vc',c[K],W); e=max(np.ptp(P[:,2]),np.ptp(P[:,1])*1.3); s=760/e/2; cz=(P[:,2].min()+P[:,2].max())/2; k=np.ones(len(F),bool)
            pal=np.concatenate([c,np.ones((len(c),1))],1)[None]; tr=np.repeat(C_[F].mean(1)[:,None],3,1); T=[np.concatenate([C_[F].mean(1),np.ones((len(F),1))],1).reshape(1,-1,4)]; u=np.stack([np.repeat(((np.arange(len(F))+.5)/len(F))[:,None],3,1),np.full((len(F),3),.5)],2)
            im,_=draw(P[F],u,np.zeros(len(F),int),T,(400,310),s,cz,-.02*e,yaw=-np.pi/2,N=N[F],sun=np.array([.7,.6,.35]),ss=2); o=Image.fromarray((np.clip(im[...,:3]*im[...,3:]+(1-im[...,3:])*.92,0,1)*255).astype(np.uint8)); d=ImageDraw.Draw(o); A,E=table(J); f=lambda p:(200+(p[2]-cz)*s,310-(p[1]+.02*e)*s)
            for b in range(len(A)):
                if BONES[b][1:2]!='r': d.line([f(A[b]),f(E[b])],fill='black',width=2); x,y=f(A[b]); d.ellipse((x-3,y-3,x+3,y+3),fill='red')
            z=np.array([m.z0,m.z1]); d.line([f((0,m.y(z[0]),z[0])),f((0,m.y(z[1]),z[1]))],fill='blue'); d.text((3,3),f'{a[0][:9]} {a[1]} H{J["H"]:.2f} pieces {I.max()+1}',fill='red'); return o
        except Exception as x:
            import traceback; o=Image.new('RGB',(400,310)); ImageDraw.Draw(o).text((3,3),str(a)+traceback.format_exc()[-500:]); return o
    G=[('dogs-big-pack-v2',n) for n in range(19)]+[('dogs-family-packs',n) for n in range(8)]+[('cartoon-cats-pack',13)]
    with ProcessPoolExecutor(6) as p: L=list(p.map(show,G))
    S=Image.new('RGB',(2000,1860)); [S.paste(q,(i%5*400,i//5*310)) for i,q in enumerate(L)]; S.save(C+'rig.jpg',quality=88)
