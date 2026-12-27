# Takes the other vehicles out of the packs of ~/Downloads/neon-vice-wave2/src and writes them to .cache/w/bike_<id>.bin (the same
# form as bikes.py): metres, front to +Z, left +X, ground at 0. fleet.py ids...   What each model becomes: models/fleet.mjs
import os,re,sys,numpy as np
from PIL import Image
import bikes
W=bikes.W;SRC=os.path.expanduser('~/Downloads/neon-vice-wave2/src/')
D='different-vehicles-pack';A='australian-vehicle-pack';C='construction-vehicles-pack'
# box: middle x,z and half size of the place in the pack; objs: whole objects; yaw turns the front to +Z; near: the last degrees are found
F2='Textures 2.png';F1='Textures 1.png';F4='Textures 4.png';WH='Textures Wheel.png'
def machine(objs,at,length,cabin=(),wheels=(),first=()):
    return dict(pack=C,objs=objs,len=length,yaw=float(np.degrees(np.arctan2(-at[0],at[1])))+180,near=1,panes=1,pic={o:(F4 if o in cabin else WH if o in wheels else F1 if o in first else F2) for o in objs})
ITEMS={
 'yacht':dict(pack='madiz-yacht-the-boat-with-interior',objs=[19,20,21,22,23,25,29,32,33,34,35,41],scale=1/120,shift={20:(-16,-700,-860)},pic={},plain=1),
 'firetruck':dict(pack=D,box=(82402,22064,5400,18700),len=9.6,pic={16:'FireTruck.png',17:'Mat 1.png'}),
 'dragonfly':dict(pack=D,box=(60812,38023,11800,12600),scale=8.2/19600,pic={18:'gltf_embedded_0.png'}),
 'plane':dict(pack=D,box=(39702,39200,11300,8400),len=8.3,pic={12:'_Albedo_.png'}),
 'squall':dict(pack=D,box=(78552,68922,4200,15000),len=8.6,pic={}),
 'backhoe':dict(pack=D,box=(80700,-92226,4900,11900),len=7.0,pic={20:'Backhoe_01_Base_Color_Yel',22:'BackhoeWheels_01_Base_Col',21:'BackhoeBuckets_01_Base_Co'}),
 'tuktuk':dict(pack=D,box=(60700,-69000,3800,6900),len=2.75,pic={0:'AutoBody_albedo.png',1:'AutoParts_albedo.png',2:'Seats_albedo.png'}),
 'bicycle':dict(pack=D,box=(59796,-44508,3300,8600),len=1.62,pic={}),
 'tractor':dict(pack=D,box=(82000,-55355,5300,18000),len=7.6,pic={28:'Mat.png',30:'Mat 1.png',29:'Trolly Textures_1001_Base'}),
 'flatbed':dict(pack=D,box=(40299,-70583,4500,20900),len=15.2,pic={31:'Textures Body 2.png',32:'Textures Body 3.png',33:'Texture inside_0.png',34:'Textures wheel 1.png',35:'Texture Trailer.png'}),
 'jet':dict(pack=D,box=(39918,-7716,7500,10800),len=15.0,pic={19:'gltf_embedded_0.png'}),
 'tank':dict(pack=D,box=(38253,16088,3700,9500),len=9.2,pic={27:'Tank tex 2.png'}),
 'cutter':dict(pack=A,objs=[10],len=30.0,yaw=180,pic={10:'Texture_CapeClassVessel_A'}),
 'patrol':dict(pack=A,objs=[1],len=36.0,yaw=180,pic={1:'Texture_ArmidaleClassVess'}),
 'rescue':dict(pack=A,objs=[6],len=10.4,yaw=180,pic={6:'Texture_FastResponseBoat_'}),
 'inflatable':dict(pack=A,objs=[8],len=7.4,yaw=180,pic={8:'Texture_GeminiRHIB_Albedo'}),
 'surveyor':dict(pack=A,objs=[4],len=25.0,yaw=180,pic={4:'Texture_Dash8Aircraft_Alb'}),
 'ranger':dict(pack=A,objs=[9],len=4.9,yaw=180,pic={9:'Texture_ToyotaPrado_Albed'}),
 'burrow':machine([0,1,2,3,5],(72.7,-70.8),7.6,[2],[5]),'flatfoot':machine([46,47,48],(38.1,-103.3),4.6,[48]),'barrel':machine([6,7,8,9],(88,39.6),5.8,[9],[7]),
 'ramhorn':machine([11,12,13],(112.1,-15.9),7.4,[13]),'colossus':machine([15,16,18,19],(35.8,81.4),9.2,[18],[19]),'tumbler':machine([20,21,23,24],(-102.9,-91.4),8.8,[23],[24],[20]),
 'grader':machine([25,26,28,29],(-110,45.8),9.0,[26],[29]),'terrier':machine([30,31,33],(-105,-23.5),3.6,[31],[33]),'mole':machine([34,35],(-53.6,-99.1),4.9,[35]),
 'camel':machine([37,38,40],(-75,87.3),9.6,[38],[40]),'shovel':machine([41,42,44,45],(-24.2,98.8),7.6,[42],[45]),'scraper':machine([49,50,51,52],(-4.9,-127.9),11.5,[52],[50]),
}
def pack(d):
    f=f'{W}/{d}.npz'
    if not os.path.exists(f):
        P=[];T=[];O=[]
        for n in sorted([n for n in os.listdir(SRC+d) if n.endswith('.obj')],key=lambda n:int(re.sub(r'\D','',n))):
            v=[];vt=[];idx=[]
            for l in open(SRC+d+'/'+n,errors='ignore'):
                if l[:2]=='v ': v.append(l.split()[1:4])
                elif l[:2]=='vt': vt.append(l.split()[1:3])
                elif l[:2]=='f ':
                    c=[[int(x) if x else 1 for x in (s.split('/')+['',''])[:2]] for s in l.split()[1:]]
                    for i in range(2,len(c)): idx+=[c[0],c[i-1],c[i]]
            i=np.array(idx).reshape(-1,3,2)-1;P.append(np.array(v,float)[i[:,:,0]]);T.append((np.array(vt,np.float32) if vt else np.zeros((1,2),np.float32))[i[:,:,1]]);O.append(np.full(len(i),int(re.sub(r'\D','',n)),np.int16))
        np.savez(f,P=np.concatenate(P),T=np.concatenate(T),O=np.concatenate(O))
    z=np.load(f);return z['P'],z['T'],z['O']
def turn(p,a): c,s=np.cos(a),np.sin(a);return p@np.array([[c,0,s],[0,1,0],[-s,0,c]]).T
def cut(k):
    b=ITEMS[k];P,T,O=pack(b['pack']);x=P[:,:,0];z=P[:,:,2]
    q=np.isin(O,b['objs']) if 'objs' in b else ((np.abs(x-b['box'][0])<b['box'][2])&(np.abs(z-b['box'][1])<b['box'][3])).all(1)
    for g,d in b.get('shift',{}).items(): P=P.copy();P[O==g]+=np.array(d)
    a=np.radians(b.get('yaw',0))
    if b.get('panes'): # the panes of all machines are shared objects, several times over: those inside this one's box, once
        own=turn(P[q].reshape(-1,3),a);lo,hi=own.min(0)-.5,own.max(0)+.5;g=np.where(np.isin(O,range(54,67)))[0];w=turn(P[g].reshape(-1,3),a);ok=((w>lo)&(w<hi)).all(1).reshape(-1,3).all(1)
        _,f=np.unique(np.round(P[g].mean(1),2),axis=0,return_index=True);one=np.zeros(len(g),bool);one[f]=True;q=q.copy();q[g[ok&one]]=True
    p,t,o=turn(P[q],a),T[q],O[q].copy();o[(b['pack']==C)&(o>=54)]=54
    if b.get('near'):
        v=p.reshape(-1,3)[::7];p=turn(p,min(np.radians(np.arange(-25,25.1,.25)),key=lambda a:np.ptp(np.percentile(v[:,0]*np.cos(a)+v[:,2]*np.sin(a),[1,99]))))
    s=p.reshape(-1,3);lo,hi=np.percentile(s,.005,0),np.percentile(s,99.995,0);sc=b.get('scale') or b['len']/(hi[2]-lo[2]);p=(p-[(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2])*sc
    return p,t,o
def write(k):
    b=ITEMS[k];p,t,o=cut(k);d=SRC+b['pack']+'/';pic={g:[x for x in os.listdir(d) if x.startswith(f)][0] for g,f in b['pic'].items()};bikes.FOLDER=d
    n=np.zeros_like(p)
    if not b.get('plain') and (b['pack']!=C or k=='tumbler'): p,t,n,o=bikes.finer(p,t,n,o,{g:f for g,f in pic.items()},max(.02,b.get('len',8)*.0035))
    p=p.astype(np.float32);rgb=bikes.colour(p,t,o,pic)
    with open(f'{W}/bike_{k}.bin','wb') as f: f.write(np.int32(len(p)).tobytes()+p.tobytes()+n.astype(np.float32).tobytes()+o.astype(np.int32).tobytes()+rgb.tobytes())
    print(k,len(p),np.ptp(p.reshape(-1,3),0).round(2),{int(g):int((o==g).sum()) for g in np.unique(o)},flush=True)
if __name__=='__main__':
    for k in sys.argv[1:] or ITEMS: write(k)
