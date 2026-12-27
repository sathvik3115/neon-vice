"""All plants of the city as small meshes in two sizes, their textures as 512 px layers and a flat picture of each for afar.
Writes .cache/plants/models/ (raw arrays, layers as png); pack.mjs makes the files of the game from it. usage: models.py"""
import json,os,struct,sys
import numpy as np
from PIL import Image
from scipy import ndimage
from common import C,ROOT
import gravel
from draw import draw
sys.path.insert(0,os.path.expanduser('~/Downloads/neon-vice-surfaces/scripts')); import objlib
SURF=os.path.expanduser('~/Downloads/neon-vice-surfaces/'); TEX=SURF+'plants/tex/'; OUT=C+'models/'; os.makedirs(OUT,exist_ok=True)
S=512; rng=np.random.default_rng(5)
LAYER=['coconut','date_trunk','date_frond','fan','banana','monstera','strap','fern','grass','reeds','bush','leaf_round','leaf_ovate','leaf_small','leaf_narrow','bloom','bark','bark_smooth','flowers']
L={n:i for i,n in enumerate(LAYER)}
def noise(cell,amp,shape=(S,S)):
    a=rng.random((shape[0]//cell+3,shape[1]//cell+3)); return 1+(ndimage.zoom(a,cell,order=3)[:shape[0],:shape[1]]-.5)*2*amp
def dilate(col,a,t=.5):
    if (a>t).all(): return col
    i=ndimage.distance_transform_edt(a<=t,return_distances=False,return_indices=True); return col[i[0],i[1]]
def png(p,size=(S,S)):
    im=Image.open(p); al=np.asarray(im.convert('RGBA').split()[3],np.float32)/255 if im.mode=='RGBA' else np.ones(im.size[::-1],np.float32)
    col=dilate(np.asarray(im.convert('RGB'),np.float32)/255,al); f=Image.LANCZOS
    c=np.stack([np.asarray(Image.fromarray(col[...,k]).resize(size,f)) for k in range(3)],2); return np.clip(np.dstack([c,np.asarray(Image.fromarray(al).resize(size,f))]),0,1)
def layers():
    T={}
    for n,f in dict(coconut='trop_palm',date_trunk='date_trunk',date_frond='date_frond',banana='banana',monstera='monstera',strap='palm_plant',fern='fern',grass='grass_cards',bush='bush_alive').items(): T[n]=png(TEX+f+'.png')
    T['coconut'][...,:3]*=1.05; g=T['bush'][...,:3]; g=g*.45+g.mean(2,keepdims=True)*.55*np.array([.85,1.2,.5]); T['bush'][...,:3]=np.clip(g*.8,0,1); T['bush'][:4,:,3]=T['bush'][-4:,:,3]=0; T['bush'][:,:4,3]=T['bush'][:,-4:,3]=0; T['banana'][...,:3]*=.86
    # the fan palm: its leaf gets half of the width instead of a quarter
    f=png(TEX+'fan_palm.png',(2048,512)); T['fan']=np.concatenate([np.stack([ndimage.zoom(f[:,a:b,k],(1,w/(b-a)),order=1) for k in range(4)],2) for a,b,w in ((0,512,256),(512,1536,154),(1536,2048,102))],1)
    a=png(TEX+'reeds.png'); y,x=np.mgrid[0:S,0:S]/S; g=np.array([.36,.46,.17])*(.75+.5*(1-y))[...,None]*(noise(4,.16)*noise(60,.15)*(1+.18*np.sin(x*260)))[...,None]; head=(a[...,0]>a[...,1])[...,None]; a[...,:3]=np.where(head,np.array([.36,.22,.12])*noise(6,.25)[...,None],g); T['reeds']=a
    def leaf(file,lo,hi,rot=0):
        im=Image.open(C+'gravel/'+file+'.png').convert('L'); im=im.crop((0,0,im.width//2,im.height)).resize((S,S),Image.LANCZOS); m=np.asarray(im,np.float32)/255
        # one tone for every leaf, darker at the twig, and a vein of light where the picture is brightest
        t=np.clip(.5+(noise(9,.9)-1)+(noise(30,.6)-1)*.6,0,1)[...,None]; c=np.array(lo)*(1-t)+np.array(hi)*t; u=(np.mgrid[0:S,0:S][1]/S*2%1)[...,None]; return np.dstack([c*(.72+.4*u),np.clip(m*1.3,0,1)])
    T['leaf_round']=leaf('round leaves_5',(.13,.235,.075),(.34,.45,.14)); T['leaf_ovate']=leaf('ovate leaves_11',(.11,.21,.07),(.29,.41,.125)); T['leaf_small']=leaf('small leaves_14',(.15,.24,.075),(.35,.43,.15)); T['leaf_narrow']=leaf('narrow leaves_21',(.17,.25,.1),(.37,.44,.2))
    b=leaf('round leaves_5',(.13,.235,.075),(.32,.42,.13)); p=np.clip((noise(22,.9)*noise(7,.35)-1.02)*7,0,1)[...,None]; red=np.array([.78,.2,.055])*(.75+.5*rng.random((S,S,1))*.6); b[...,:3]=b[...,:3]*(1-p)+red*p; T['bloom']=b
    def bark(file,c,k):
        g=np.asarray(Image.open(C+'gravel/'+file+'.png').convert('L').resize((S,S),Image.LANCZOS),np.float32)/255; return np.dstack([np.array(c)*(k+(1-k)*g)[...,None],np.ones((S,S))])
    T['bark']=bark('plane bark_6',(.44,.37,.29),.35); T['bark_smooth']=bark('beech bark_9',(.45,.4,.34),.35)
    # the flower pictures of the old city came on a black ground, drawn as solid panels
    tex={t['id']:t['sha'] for t in json.load(open(ROOT+'tools/map/.cache/textures.json'))}; f=np.zeros((S,S,4))
    for i,n in enumerate((940,1126,1276,903)):
        im=Image.open(ROOT+f'tools/map/.cache/tex/{tex[n]}.png').convert('RGB').resize((256,256),Image.LANCZOS); c=np.asarray(im,np.float32)/255; m=np.clip((ndimage.gaussian_filter(c.max(2),1.1)-.2)*7,0,1); c=dilate(c,ndimage.grey_erosion(m,size=(3,3)),.95)
        c=np.clip(c*1.25+.02,0,1); m[:3]=0; m[:,:3]=0; m[:,-3:]=0; f[i//2*256:i//2*256+256,i%2*256:i%2*256+256]=np.dstack([c,m])
    T['flowers']=f
    for n,k,g in (('fan',.6,.95),('coconut',.68,.88),('banana',.7,.88),('strap',.75,.9),('fern',.75,.9),('leaf_ovate',.82,1.42),('leaf_round',.86,1.42),('leaf_small',.86,1.35),('bush',.9,1.4)): c=T[n][...,:3]; l=c.mean(2,keepdims=True); green=np.clip((c[...,1:2]-c[...,:1])*9,0,1); T[n][...,:3]=c*(1-green)+((l+(c-l)*k)*g*np.array([1.04,1,.98]))*green
    return [np.clip(T[n],0,1) for n in LAYER]

def glb(path):
    b=open(path,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]; out=[]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; t={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[a['componentType']]; k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        return np.frombuffer(B,t,a['count']*k,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k)
    for p in j['meshes'][0]['primitives']:
        q=p['attributes']; i=acc(p['indices']).ravel().astype(int).reshape(-1,3); P,N,U=acc(q['POSITION']),acc(q['NORMAL']),acc(q['TEXCOORD_0']); u=U[i].astype(float).copy(); u[...,1]=1-u[...,1]
        out.append((P[i].astype(float),N[i].astype(float),u,j['materials'][p['material']]['name'].replace('_flat','')))
    return out
NAME=dict(trop_palm='coconut',date_trunk='date_trunk',date_frond='date_frond',fan_palm='fan',banana='banana',monstera='monstera',palm_plant='strap',fern='fern',grass_cards='grass')
def fan_uv(u):
    x=u[...,0]%1; c=x.mean(-1); y=np.where(c[...,None]<.25,np.clip(x,0,.25)*2,np.where(c[...,None]<.75,.5+(np.clip(x,.25,.75)-.25)*.6,.8+(np.clip(x,.75,1)-.75)*.8)); return np.dstack([y,u[...,1]])
class M:
    """triangles: P n,3,3  N n,3,3  U n,3,2  layer n  leaf n (0 stem, 1 leaf)  shade n,3"""
    def __init__(s): s.P,s.N,s.U,s.T,s.F,s.K=[],[],[],[],[],[]
    def add(s,P,N,U,layer,leaf,shade=None):
        n=len(P); s.P.append(P); s.N.append(N); s.U.append(U); s.T.append(np.full(n,L[layer])); s.F.append(np.broadcast_to(leaf,n).astype(int)); s.K.append(np.ones((n,3)) if shade is None else shade)
    def done(s):
        s.P,s.N,s.U,s.T,s.F,s.K=(np.concatenate(a) for a in (s.P,s.N,s.U,s.T,s.F,s.K)); return s
def fn(P): n=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12; return np.repeat(n[:,None],3,1)
def soft(m,mid,up=.35,k=.75):
    """leaves answer light as the round crown they are part of, not as single cards"""
    d=m.P-np.array(mid); d/=np.linalg.norm(d,axis=2,keepdims=True)+1e-9; d[...,1]+=up; n=m.N*np.sign((m.N*d).sum(2,keepdims=True)+1e-9); s=n*(1-k)+d*k; s/=np.linalg.norm(s,axis=2,keepdims=True)+1e-9; f=m.F[:,None,None]>0; m.N=np.where(f,s,m.N)
def palm(file):
    m=M()
    for P,N,U,t in glb(SURF+'plants/'+file+'.glb'):
        l=NAME[t]
        if l=='fan': c=(U[...,0]%1).mean(1); U=fan_uv(U); leaf=(c<.25)|(c>.75)
        elif l=='coconut': leaf=np.median(U[...,0]%1,1)>.42
        elif l=='date_trunk': leaf=(np.median(U[...,0]%1,1)>.5)&(np.median(U[...,1]%1,1)<.5)
        else: leaf=np.ones(len(P),bool)
        m.add(P,N,U,l,leaf)
    m.done()
    fat={'palm_date_tall':1.75,'palm_date_fruit':1.8,'palm_coconut_small':1.45,'palm_coconut_tall':1.15}.get(file.replace('_far',''))
    if fat: # trunks in keeping with the width of the crowns
        st=m.F==0; v=m.P[st].reshape(-1,3); y=np.linspace(0,v[:,1].max(),24); ce=np.array([(q.min(0)+q.max(0))/2 if len(q:=v[np.abs(v[:,1]-t)<.5]) else [0,0,0] for t in y]); X=np.interp(v[:,1],y,ce[:,0]); Z=np.interp(v[:,1],y,ce[:,2]); v[:,0]=X+(v[:,0]-X)*fat; v[:,2]=Z+(v[:,2]-Z)*fat; m.P[st]=v.reshape(-1,3,3)
    if 'fan' in file:
        x=(m.U[...,0]).mean(1); cone=(x>.8)&(m.T==L['fan']); top=m.P[m.F>0].reshape(-1,3); y=np.percentile(top[:,1],62); c=top[np.abs(top[:,1]-y)<.6].mean(0)
        keep=~(cone&(m.P[...,1].mean(1)>y-.2))
        for k in('P','N','U','T','F','K'): setattr(m,k,getattr(m,k)[keep])
        a=obj('lowpoly-palms',46,'fan',(-.9,-1.9),.6,1.9,'Z'); b=[a.P*1.08+[c[0],y-.75,c[2]]]
        if 'far' not in file: q=a.P[...,[2,1,0]]*[.8,1.25,-.8]; b.append(q+[c[0],y-.4,c[2]])
        for q in b: m.P=np.concatenate([m.P,q]); m.N=np.concatenate([m.N,fn(q)]); m.U=np.concatenate([m.U,a.U]); m.T=np.concatenate([m.T,a.T]); m.F=np.concatenate([m.F,a.F]); m.K=np.concatenate([m.K,np.ones((len(q),3))])
    h=m.P[...,1].max()
    if file[:4]=='palm':
        c=m.P[m.F>0]; lo=np.percentile(c[...,1],50); mid=[c[...,0].mean(),lo-.1*h,c[...,2].mean()]; soft(m,mid,.5,.6)
        r=np.linalg.norm(m.P-np.array([mid[0],lo,mid[2]]),axis=2); m.K=np.where(m.F[:,None]>0,np.clip(.62+.38*r/np.percentile(r[m.F>0],70),0,1),np.clip(1.05-.45*np.clip((m.P[...,1]-lo*.8)/(h*.2),0,1),0,1))
    elif file[:6]!='ground': soft(m,[0,.2*h,0],.5,.5); m.K=np.clip(.55+.5*m.P[...,1]/h,0,1)
    else: m.N=np.zeros_like(m.N); m.N[...,1]=1; m.K=np.clip(.5+.6*m.P[...,1]/h,0,1)
    return m
_G=np.load(C+'gravel_trees.npz'); _ord=np.argsort(_G['S']); _of=np.full(len(_G['P']),-1); _of[_G['S']]=_G['L']
LEAFMAT={3:'leaf_round',7:'leaf_ovate',9:'leaf_small',14:'leaf_narrow'}
_box={}
def crop(Q,QU,layer):
    """a card only as large as the twig on it: more than half of every cell is empty, and empty costs as much as leaf"""
    if layer not in _box:
        a=TEXT[LAYER.index(layer)][...,3]>.3; h=S//2; _box[layer]={}
        for c in (0,1):
            for r in (0,1): k=a[(1-r)*h:(1-r)*h+h,c*h:c*h+h]; y=np.where(k.any(1))[0]; x=np.where(k.any(0))[0]; _box[layer][c,r]=((c*h+x[0]-2)/S,(c*h+x[-1]+3)/S,(r*h+h-y[-1]-3)/S,(r*h+h-y[0]+2)/S)
    Q2,U2=Q.copy(),QU.copy(); m=QU.mean(1)
    for i in range(len(Q)):
        x0,x1,y0,y1=_box[layer][int(m[i,0]>.5),int(m[i,1]>.5)]; u0,v0=QU[i].min(0); u1,v1=QU[i].max(0); s=np.clip([(x0-u0)/(u1-u0),(x1-u0)/(u1-u0)],0,1); t=np.clip([(y0-v0)/(v1-v0),(y1-v0)/(v1-v0)],0,1)
        for k,(a,b) in enumerate(((s[0],t[0]),(s[1],t[0]),(s[1],t[1]),(s[0],t[1]))): Q2[i,k]=(Q[i,0]*(1-a)+Q[i,1]*a)*(1-b)+(Q[i,3]*(1-a)+Q[i,2]*a)*b; U2[i,k]=(u0+(u1-u0)*a,v0+(v1-v0)*b)
    return Q2,U2
def tree(n,height,cards,twig,grow=1.,leaf=None,wide=1.,sink=0,bare=0):
    """cards: share of the leaf cards that stay; twig: branches thinner than this part of the height go"""
    s=np.where(_of==n)[0]; P,U,Mt=_G['P'][s].copy(),_G['UV'][s].copy(),_G['M'][s]; wood=np.isin(Mt,[0,2,4,6,8,11,13,15]); low=P[wood].reshape(-1,3); y0=low[:,1].min(); H=P[...,1].max()-y0; foot=low[low[:,1]<y0+.06*H]; b=(foot.min(0)+foot.max(0))/2
    P-=[b[0],y0,b[2]]; P*=height/H; P[...,[0,2]]*=wide; m=M(); r=np.random.default_rng(n)
    V=P[wood]; UU=U[wood]; q=np.unique(np.round(V.reshape(-1,3)*2000).astype(np.int64),axis=0,return_inverse=True)[1].ravel().reshape(-1,3); from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    g=coo_matrix((np.ones(len(q)*2),(np.r_[q[:,0],q[:,1]],np.r_[q[:,1],q[:,2]])),shape=(q.max()+1,)*2); l=np.unique(connected_components(g,directed=False)[1][q[:,0]],return_inverse=True)[1].ravel(); keep=np.zeros(len(V),bool)
    for i in range(l.max()+1):
        k=np.where(l==i)[0]; e=np.linalg.norm(V[k][:,1]-V[k][:,0],axis=1); a=np.linalg.norm(np.cross(V[k][:,1]-V[k][:,0],V[k][:,2]-V[k][:,0]),axis=1).sum()/2; size=np.ptp(V[k].reshape(-1,3),axis=0).max()
        if twig<1 and (a/size/6.3*2>twig*height or V[k][...,1].min()<.02*height): keep[k]=True
    if not keep.any(): V,UU=np.zeros((1,3,3)),np.zeros((1,3,2)); keep=np.ones(1,bool)
    W=V[keep]; v=W.reshape(-1,3); key=np.unique(np.round(v*2000).astype(np.int64),axis=0,return_inverse=True)[1].ravel(); n3=np.repeat(np.cross(W[:,1]-W[:,0],W[:,2]-W[:,0]),3,0); acc=np.zeros((key.max()+1,3)); np.add.at(acc,key,n3); N=acc[key]; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
    dark=np.clip(1.05-.5*np.clip((W[...,1]/height-.3)/.3,0,1),.5,1); m.add(W,N.reshape(-1,3,3),UU[keep],'bark' if n in(16,12,7,64) else 'bark_smooth',False,dark)
    for mat in sorted(set(Mt[~wood])):
        k=Mt==mat; A,B=P[k],U[k]; q=np.unique(np.round(A.reshape(-1,3)*2000).astype(np.int64),axis=0,return_inverse=True)[1].ravel().reshape(-1,3); g=coo_matrix((np.ones(len(q)*2),(np.r_[q[:,0],q[:,1]],np.r_[q[:,1],q[:,2]])),shape=(q.max()+1,)*2); l=np.unique(connected_components(g,directed=False)[1][q[:,0]],return_inverse=True)[1].ravel()
        Q,QU=[],[]; order=np.argsort(l,kind='stable'); cut=np.searchsorted(l[order],np.arange(l.max()+2))
        for i in range(l.max()+1):
            t=order[cut[i]:cut[i+1]]; p,u=A[t].reshape(-1,3),B[t].reshape(-1,2); a,c=u[:,0],u[:,1]; e=[np.argmin(a+c),np.argmax(a-c),np.argmax(a+c),np.argmin(a-c)]; Q.append(p[e]); QU.append(u[e])
        Q,QU=np.array(Q),np.array(QU); k=Q[...,1].mean(1)>bare*height; Q,QU=Q[k],QU[k]; pick=np.sort(r.permutation(len(Q))[:max(1,int(len(Q)*cards))]); Q,QU=Q[pick],QU[pick]; mid=Q.mean(1,keepdims=True); Q=mid+(Q-mid)*grow
        cell=np.clip(np.floor(QU.mean(1)[:,0]*4),0,3); QU=QU.copy(); QU[...,0]=(np.clip(QU[...,0]*4-cell[:,None],.02,.98)+(cell%2)[:,None])/2; QU[...,1]=np.clip(QU[...,1],.004,.996)
        Q,QU=crop(Q,QU,leaf or LEAFMAT[mat])
        tri=np.concatenate([Q[:,[0,1,2]],Q[:,[0,2,3]]]); tu=np.concatenate([QU[:,[0,1,2]],QU[:,[0,2,3]]]); m.add(tri,fn(tri),tu,leaf or LEAFMAT[mat],True)
    m.done(); m.P[...,1]-=sink*height; c=m.P[m.F>0]; lo,hi=np.percentile(c[...,1],[3,97]); ce=np.array([c[...,0].mean(),lo+.35*(hi-lo),c[...,2].mean()]); soft(m,ce,.45,.8); ra=np.array([np.percentile(np.abs(c[...,0]-ce[0]),95),(hi-lo)*.6,np.percentile(np.abs(c[...,2]-ce[2]),95)]); d=np.linalg.norm((m.P-ce)/ra,axis=2); m.K=np.where(m.F[:,None]>0,np.clip(.58+.36*np.clip(d,0,1.1)+.12*(m.P[...,1]-lo)/(hi-lo),0,1),m.K); return m
def obj(pack,n,layer,at,tol,height,up='Y',only=None,k=.5):
    V,T,F=objlib.load(f'{SURF}unpacked/{pack}/model_{n}.obj',up); g=objlib.cluster(V,F,objlib.parts(V,F),tol) if tol else [list(range(len(F)))]; mid=lambda c:np.mean(objlib.bbox(V,F,c),0)
    if at=='list': return [(mid(c).round(1).tolist(),objlib.tris(F,c),(objlib.bbox(V,F,c)[1]-objlib.bbox(V,F,c)[0]).round(1).tolist()) for c in g]
    c=min(g,key=lambda c:np.hypot(*(mid(c)[:2]-at))); P,U=[],[]
    for i in c:
        f,t=F[i]
        for a in range(1,len(f)-1): P.append([V[f[0]],V[f[a]],V[f[a+1]]]); U.append([T[t[0]],T[t[a]],T[t[a+1]]])
    P,U=np.array(P),np.array(U); P=np.stack([P[...,0],P[...,2],-P[...,1]],2); lo,hi=P.reshape(-1,3).min(0),P.reshape(-1,3).max(0); P-=[(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2]; P*=height/(hi[1]-lo[1])
    if layer=='fan': U=fan_uv(U)
    m=M(); m.add(P,fn(P),U,layer,True); m.done(); soft(m,[0,.15*height,0],.5,k); m.K=np.clip(.5+.55*m.P[...,1]/height,0,1); return m
def flower(i,w,h):
    m=M()
    for a in range(3):
        c,s=np.cos(a*1.047+.2)*w/2,np.sin(a*1.047+.2)*w/2; q=np.array([[-c,0,-s],[c,0,s],[c,h,s],[-c,h,-s]]); x,y=i%2*.5,.5-i//2*.5; u=np.array([[x+.01,y+.01],[x+.49,y+.01],[x+.49,y+.49],[x+.01,y+.49]]); P=np.array([q[[0,1,2]],q[[0,2,3]]]); m.add(P,np.tile([0,1.,0],(2,3,1)),np.array([u[[0,1,2]],u[[0,2,3]]]),'flowers',True)
    m.done(); m.K=np.clip(.6+.5*m.P[...,1]/h,0,1); return m
KINDS={ # name: near, middle, picture of it from afar
 'coconut':(lambda:palm('palm_coconut_tall'),lambda:palm('palm_coconut_tall_far'),1),
 'coconut_small':(lambda:palm('palm_coconut_small'),lambda:palm('palm_coconut_small_far'),1),
 'date':(lambda:palm('palm_date_tall'),lambda:palm('palm_date_tall_far'),1),
 'date_fruit':(lambda:palm('palm_date_fruit'),lambda:palm('palm_date_fruit_far'),1),
 'fan':(lambda:palm('palm_fan_tall'),lambda:palm('palm_fan_tall_far'),1),
 'fan_curved':(lambda:palm('palm_fan_curved'),lambda:palm('palm_fan_curved_far'),1),
 'banana':(lambda:palm('tropical_banana'),lambda:palm('tropical_banana_far'),1),
 'monstera':(lambda:palm('tropical_monstera'),lambda:palm('tropical_monstera_far'),1),
 'strapleaf':(lambda:palm('tropical_strapleaf'),lambda:palm('tropical_strapleaf_far'),1),
 'grass':(lambda:palm('ground_grass_tuft'),lambda:palm('ground_grass_tuft_far'),0),
 'fern':(lambda:palm('ground_fern'),lambda:palm('ground_fern_far'),0),
 'fan_shrub':(lambda:obj('lowpoly-palms',46,'fan',(-.9,-1.9),.6,1.7,'Z'),None,1),
 'reeds':(lambda:obj('vegetation',9,'reeds',(0,0),0,1.6),None,1),
 'bush_dense':(lambda:obj('vegetation',3,'bush',(-234,-483),30,1.6,k=.8),None,1),
 'tree_spread':(lambda:tree(16,10,.8,.004,1.12),lambda:tree(16,10,.27,.02,1.85),1),
 'tree_round':(lambda:tree(12,11,.8,.004,1.12,bare=.42),lambda:tree(12,11,.28,.02,1.8,bare=.42),1),
 'tree_multi':(lambda:tree(40,9,.9,.004,1.1),lambda:tree(40,9,.34,.016,1.75),1),
 'tree_small':(lambda:tree(64,5.6,.9,.005,1.1),lambda:tree(64,5.6,.34,.03,1.75),1),
 'tree_bloom':(lambda:tree(64,5.6,.9,.005,1.1,'bloom',1.1),lambda:tree(64,5.6,.34,.03,1.75,'bloom',1.1),1),
 'bush_tall':(lambda:tree(65,3.4,.7,.012,1.2,sink=.13),lambda:tree(65,3.4,.2,1,2.2,sink=.13),1),
 'bush_round':(lambda:tree(67,2.6,.7,.012,1.2,sink=.08),lambda:tree(67,2.6,.2,1,2.2,sink=.08),1),
 'bush_low':(lambda:tree(69,1.8,.6,.02,1.25,'leaf_ovate',sink=.22),lambda:tree(69,1.8,.17,1,2.3,'leaf_ovate',sink=.22),1),
 'flower_red':(lambda:flower(0,1.1,1.0),None,0),'flower_purple':(lambda:flower(1,1.2,1.05),None,0),'flower_white':(lambda:flower(2,1.2,.9),None,0),'flower_rose':(lambda:flower(3,1.1,.95),None,0)}
if __name__=='__main__':
    if 'list' in sys.argv:
        for p,n,u,t in (('lowpoly-palms',46,'Z',.6),('vegetation',9,'Y',0),('vegetation',3,'Y',6),('vegetation',8,'Y',6)): print(p,n,obj(p,n,None,'list',t,1,u))
        sys.exit()
    T=TEXT=layers(); info=[]; pics=[]
    for k,(a,b,pic) in KINDS.items():
        e=dict(name=k); ms=[a()]+([b()] if b else [])
        for i,m in enumerate(ms):
            p=m.P.reshape(-1,3); np.savez(OUT+f'{k}_{i}.npz',P=m.P,N=m.N,U=m.U,T=m.T,F=m.F,K=m.K); e[f't{i}']=len(m.P)
        m=ms[0]; p=m.P.reshape(-1,3); e['h']=float(p[:,1].max()); e['r']=float(np.percentile(np.hypot(p[:,0],p[:,2]),99)); st=m.P[m.F==0].reshape(-1,3); lf=m.P[m.F>0].reshape(-1,3)
        e['stem']=float(np.hypot(st[st[:,1]<.35*e['h']][:,0],st[st[:,1]<.35*e['h']][:,2]).max()) if len(st) and (st[:,1]<.35*e['h']).any() else 0
        e['crown']=float(st[:,1].max()*.93) if k[:4] in('coco','date','fan','fan_') and len(st) else 0
        e['top']=[float(v) for v in lf.mean(0)]
        if pic:
            m2=ms[-1] if len(ms[-1].P)>150 else ms[0]; m2=ms[0]; w=max(np.abs(p[:,0]).max()*2,p[:,1].max()); sc=250/w; tt=[t.copy() for t in T]; im,_=draw(m2.P,m2.U,m2.T,tt,(256,256),sc,0,-3/sc,cut=.42,ss=3,K=m2.K)
            e['pic']=len(pics); e['px']=float(256/sc); e['py']=float(-3/sc)
            pics.append((k,im)); 
        info.append(e); print(k,{a:(round(b,2) if isinstance(b,float) else b) for a,b in e.items() if a not in('name','top')},flush=True)
    np.savez_compressed(OUT+'pics.npz',**{k:im for k,im in pics}); json.dump(info,open(OUT+'info.json','w'))
    for n,t in zip(LAYER,T): Image.fromarray((t*255).astype(np.uint8),'RGBA').save(OUT+f'layer_{n}.png')
