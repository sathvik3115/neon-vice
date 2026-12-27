"""Which plant stands where. Every record of old.py gets a kind from what it was, how high, and the place it stands in:
beach, street row, park, garden, by district. Trees of one row, and bushes of one bed, are of one kind.
Writes list.json (to read) and .cache/plants/list.bin (for pack.mjs)."""
import re,struct,collections
from common import *
from scipy import ndimage
import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): import old as OLD # its search for the ground
from scipy.spatial import cKDTree
R=np.load(C+'old.npz')['R']; INFO=json.load(open(C+'models/info.json')); KIND={e['name']:(i,e) for i,e in enumerate(INFO)}
ZONES=[(m[0],*map(float,m[1:])) for m in re.findall(r"\['([^']+)', (-?\d+), (-?\d+), (-?\d+), (-?\d+)\]",open(ROOT+'src/world/Nav.js').read())]
def zone(x,z):
    for n,a,b,c,d in ZONES:
        if a<=x<=c and b<=z<=d: return n
    return '-'
def rnd(x,z,k=0): v=np.sin(np.round(x*10)*12.9898+np.round(z*10)*78.233+k*37.719)*43758.5453; return v-np.floor(v)
near=lambda m,r: ndimage.distance_transform_edt(~m)*NAV['res']<=r
SAND,ROAD,WATER=near(surf==4,40),near((surf==1)|(surf==7),13),near(surf==255,45); HARD=near((surf==1)|(surf==2)|(surf==7),1.5)
x,z,g,top,wide,old,trunk,lx,lz,ti,n,lo,hi=R.T; iz,ix=cell(x,z); hang=lo-g; base=np.where(np.isnan(g),lo,g); H=top-base; zn=np.array([zone(a,b) for a,b in zip(x,z)])
beach=SAND[iz,ix]&(x>560); street=ROAD[iz,ix]; shore=WATER[iz,ix]
isT=trunk>0; tall=isT&(H>=21); K=np.full(len(R),'',object); NH=np.zeros(len(R)); why=np.full(len(R),'',object)
def groups(sel,reach,key):
    """neighbours of the same sort and place form one bed or one row"""
    p=np.c_[x,z][sel]; pr=cKDTree(p).query_pairs(reach,output_type='ndarray'); q=[key(i) for i in sel]; k=np.array([q[a]==q[b] for a,b in pr]) if len(pr) else np.zeros(0,bool); pr=pr[k] if len(pr) else pr
    return connected_components(coo_matrix((np.ones(len(pr)),(pr[:,0],pr[:,1])),shape=(len(sel),)*2) if len(pr) else coo_matrix((len(sel),)*2),directed=False)[1]
# ---- trees with a trunk: palms. By district: kind of the high ones in a street, of the thick ones in a street
ROWS={'Ocean Beach':('fan','date'),'Flamingo Beach':('fan','date'),'Neon Point':('coconut','date'),'Downtown':('fan','date'),'Little Havana':('fan','date_fruit'),'Little Haiti':('coconut','coconut_small'),'Pelican Island':('coconut','date'),'Palm Links':('coconut','date_fruit'),'Bayside International':('fan','date'),'Neonport':('fan','coconut_small'),'Coral Island':('coconut','date'),'Marlin Memorial Stadium':('fan','date')}
PARK=['coconut','fan','date_fruit','coconut']; T=np.where(isT)[0]; G=groups(T,32,lambda i:(bool(tall[i]),bool(beach[i]),bool(street[i]),zn[i]))
for c in range(G.max()+1):
    m=T[G==c]; i=m[0]; row=street[m].mean()>.5 and len(m)>=3; t=tall[i]; r=ROWS.get(zn[i],('coconut','date'))
    for j in m:
        q=rnd(x[j],z[j])
        if trunk[j]==1998: K[j]='tree_spread' if rnd(x[i],z[i],3)<.6 else 'tree_round'; why[j]='old broadleaf'; continue
        if beach[i]: K[j]=('coconut' if q<.86 else 'fan_curved') if t else ('coconut_small' if q<.8 else 'coconut'); why[j]='beach'
        elif row: K[j]=r[0 if t else 1]; why[j]='row'
        elif old[j]==229: K[j]='fan'; why[j]='old fan'
        elif shore[i] and not street[i]: K[j]=('coconut' if q<.8 else 'fan_curved') if t else ('coconut_small' if q<.6 else 'date'); why[j]='shore'
        elif street[i]: K[j]=r[0 if t else 1]; why[j]='street'
        else: K[j]=PARK[int(q*4)] if t else ('date' if q<.5 else 'coconut_small' if q<.8 else 'date_fruit'); why[j]='park'
NH[T]=np.where(np.isin(K[T],['tree_spread','tree_round']),np.interp(H[T],[8,14,20],[7,9,11]),np.where(tall[T],np.interp(H[T],[21,27,34,42],[11,13,15.5,18]),np.interp(H[T],[10,16,19,21],[6,8,9.2,10])))
NH[T]=np.where(K[T]=='coconut_small',np.minimum(NH[T],8),NH[T])
# ---- clumps without one. Beds: neighbours of one sort within a few metres
F=np.where(~isT&~np.isin(old,[189,1999,1998]))[0]; size=np.digitize(H,[3,6,11]); G=groups(F,9,lambda i:(old[i],size[i])); first={c:F[np.argmax(G==c)] for c in range(G.max()+1)}
# the avenues: their palms stand out over the roofs again
av=T[tall[T]&np.isin(why[T],['row','street'])]; NH[av]=np.interp(H[av],[21,27,34,42],[12.5,15.5,19,22])
trees=cKDTree(np.c_[x,z][T]); gone=collections.Counter()
for a,j in enumerate(F):
    i=first[G[a]]; q=rnd(x[i],z[i],5); h=H[j]; o=int(old[j]); I=lambda p,q_:float(np.interp(h,p,q_))
    if np.isnan(g[j]) or hang[j]>4: gone['nothing under it']+=1; continue
    if hang[j]>2.4 and o in(172,229,190):
        if trees.query([x[j],z[j]])[0]<11: gone['bough of a tree']+=1; continue
    if o==172:
        if h>=11: K[j],NH[j]=('tree_spread' if q<.45 else 'tree_round' if q<.8 else 'tree_multi'),I([11,20],[7.6,11.5])
        elif h>=6: K[j],NH[j]=('tree_multi' if q<.4 else 'tree_small' if q<.82 else 'tree_bloom'),I([6,11],[4.4,7.4])
        elif h>=3: K[j],NH[j]=('bush_tall' if q<.6 else 'bush_round'),I([3,6],[1.8,3.3])
        else: K[j],NH[j]=('bush_low' if q<.7 else 'bush_round'),I([.5,3],[.65,1.6])
    elif o==229:
        if h>=8: K[j],NH[j]=(('coconut_small' if q<.6 else 'coconut') if beach[j] or shore[j] else ('fan' if q<.3 else 'coconut' if q<.65 else 'date_fruit') if zn[j]=='Palm Links' else ('date_fruit' if q<.6 else 'coconut_small')),I([8,20],[5.6,9])
        elif h>=2.1: K[j],NH[j]='fan_shrub',I([2.1,8],[1.45,3.5])
        else: K[j],NH[j]='strapleaf',I([1,2.1],[.7,1.25])
    elif o==190:
        if h>=10: K[j],NH[j]=('tree_round' if q<.6 else 'tree_multi'),I([10,33],[7.5,12])
        elif h>=4: K[j],NH[j]='bush_tall',I([4,10],[2.2,3.4])
        else: K[j],NH[j]='bush_dense',I([.6,4],[.6,2.4])
    elif o==2235: K[j],NH[j]=('tree_bloom',I([3.4,6],[3.6,5])) if h>=3.4 else ('bush_round',I([1,3.4],[.9,2]))
    elif o==500: K[j],NH[j]=('banana',I([5.5,11],[3,4.6])) if h>=5.5 else ('monstera',I([2.5,5.5],[.95,1.6]))
    elif o==1092: K[j],NH[j]='reeds',I([1,2.5],[1.1,1.7])
    elif o==176: K[j],NH[j]='grass',I([.5,1.5],[.5,.8])
    else: K[j],NH[j]={940:'flower_red',1126:'flower_purple',1276:'flower_white',903:'flower_rose'}[o],I([.8,1.6],[.7,1.05])
    why[j]='bed'
gone['loose piece of an old trunk']+=int((~isT&np.isin(old,[189,1999,1998])).sum())
# ---- two islands that were woods: larger trees, and round a wide old clump more than one, on the ground it covered
WOODS={'Palm Links','Pelican Island'}; wood=np.array([z_ in WOODS for z_ in zn]); big=wood&np.array([k[:4]=='tree' for k in K]); NH[big]=np.minimum(NH[big]*1.36,14.5); extra=[]
stems=[(x[j],z[j]) for j in range(len(R)) if K[j] and (isT[j] or K[j][:4] in('tree','coco','date','fan_') and K[j]!='fan_shrub')]
def room(px,pz,gy,d):
    c,q=cell(px,pz)
    if surf[c,q] not in(3,5) or HARD[c,q] or min(np.hypot(px-a,pz-b) for a,b in stems)<d: return None
    y=OLD.under(px,pz); y=y[np.abs(y-gy)<1.4]; return float(y[np.argmin(np.abs(y-gy))]) if len(y) else None
for j in np.where(wood&~isT&(K!='')&(wide>=8.5)&np.isin(old,[172,190,229]))[0]:
    if NH[j]<4: continue
    rr=wide[j]/2; n=2 if wide[j]>=13.5 else 1; t0=rnd(x[j],z[j],11)*6.28; palm=K[j][:4] in('coco','date','fan'); got=0
    for i in range(7):
        if got>=n: break
        a=t0+i*2.3; d=rr*(.5+.14*rnd(x[j],z[j],20+i)); px,pz=x[j]+np.sin(a)*d,z[j]+np.cos(a)*d; y=room(px,pz,base[j],2.6)
        if y is None: continue
        kind=('fan_shrub' if got else 'coconut_small' if K[j]!='coconut_small' else 'coconut') if palm else ('tree_multi' if K[j]!='tree_multi' else 'tree_round'); extra.append((j,kind,px,pz,y,3.4 if kind=='fan_shrub' else NH[j]*(.72+.16*rnd(px,pz,3)))); got+=1
        if kind!='fan_shrub': stems.append((px,pz))
    a=t0+1.1; d=rr*.42; px,pz=x[j]+np.sin(a)*d,z[j]+np.cos(a)*d; y=room(px,pz,base[j],1.5)
    if y is not None: extra.append((j,'fan_shrub' if palm else 'bush_tall' if rnd(px,pz)<.6 else 'bush_round',px,pz,y,2.6+1.1*rnd(px,pz,2)))
# ---- size, trunk length, turn
SC=dict(coconut=1.32,coconut_small=1.25,date=1.22,date_fruit=1.2,fan=1.18,fan_curved=1.15); out=[]
used=np.where(K!='')[0]; used=used[np.argsort(-NH[used])]; pts=np.c_[x,z][used]; kd=cKDTree(pts); keep=np.ones(len(used),bool); rad=np.array([KIND[K[j]][1]['r']*NH[j]/KIND[K[j]][1]['h'] for j in used])
for a,j in enumerate(used):
    if not keep[a]: continue
    for b in kd.query_ball_point(pts[a],rad[a]*.55):
        # a bush in the middle of a like one, or the same tree written down in two tiles
        if b>a and keep[b] and ((K[used[b]]==K[j] and abs(base[used[b]]-base[j])<1.2 and np.hypot(*(pts[a]-pts[b]))<(rad[a]+rad[b])*.3) or (isT[used[b]] and isT[j] and np.hypot(*(pts[a]-pts[b]))<.6)): keep[b]=False; gone['inside a like one']+=1
keys={t['k'] for t in man['tiles']}
def put(j,kind,px,pz,by,nh,trunk_,wy,seed):
    nh=min(nh,22); k,e=KIND[kind]; s=SC.get(kind); st=0; q=lambda n:rnd(px,pz,n) if seed else rnd(x[j],z[j],n)
    if s: s*=(.93+.14*q(2))*(1+.02*max(0,nh-14)); s=min(s,3.18); st=nh-e['h']*s; lim=e['crown']*s; st=float(np.clip(st,-.4*lim,min(12.6,1.08*lim)))
    else: s=nh/e['h']
    s=min(s,3.18); yaw=q(1)*2*np.pi
    if trunk_:
        share=max(0,(by-lo[j])/max(1,hi[j]-lo[j])); px+=lx[j]*share; pz+=lz[j]*share
        if np.hypot(lx[j],lz[j])>.9: tx,_,tz=e['top']; yaw=np.arctan2(lx[j],lz[j])-np.arctan2(tx,tz) # leans the way the old one did
    c,r_=cell(px,pz); tree=kind[:4] in('tree','coco','date') or kind in('fan','fan_curved'); solid=1 if trunk_ else 2 if tree and not HARD[c,r_] else 0
    t=f'{int(np.floor(px/128))}_{int(np.floor(pz/128))}'; t=t if t in keys else man['tiles'][int(ti[j])]['k']
    out.append(dict(kind=kind,k=k,x=round(float(px),2),y=round(float(by),2),z=round(float(pz),2),h=round(float(e['h']*s+st),2),s=round(float(s),3),st=round(st,2),yaw=round(float(yaw%(2*np.pi)),3),tint=round(float(q(4)),2),solid=solid,tile=t,zone=zn[j],why=wy,old=int(old[j] or trunk[j]),oh=round(float(H[j]),1),i=int(j)))
for j in used[keep]: put(j,K[j],x[j],z[j],base[j],NH[j]*(.95+.1*rnd(x[j],z[j],9)),isT[j],why[j],0)
print('added in the woods',collections.Counter(e[1] for e in extra))
for j,kind,px,pz,y,nh in extra: put(j,kind,px,pz,y,nh,False,'wood',1)
order={t['k']:i for i,t in enumerate(man['tiles'])}; out.sort(key=lambda o:(order[o['tile']],o['k']))
json.dump(out,open(C+'list.json','w'))
b=bytearray(); idx=[]
for t in man['tiles']:
    l=[o for o in out if o['tile']==t['k']] if t['k'] in {o['tile'] for o in out} else []
    if not l: continue
    idx.append([t['k'],len(l)]); a,c=(int(v)*128-512 for v in t['k'].split('_'))
    for o in l: b+=struct.pack('<BBHHHBBbB',o['k'],int(o['solid']),round((o['x']-a)*56),round((o['z']-c)*56),round((o['y']+20)*300),round(min(255,o['s']*80)),round(o['yaw']/(2*np.pi)*256)%256,round(max(-127,min(127,o['st']*10))),round(o['tint']*255))
open(C+'list.bin','wb').write(b); json.dump(idx,open(C+'listidx.json','w'))
print(len(out),'plants in',len(idx),'tiles,',len(b),'bytes; left out',dict(gone)); print(collections.Counter(o['kind'] for o in out).most_common())
print('why',collections.Counter((o['why'],o['kind']) for o in out if o['why']!='bed').most_common(30)); print('highest',max(o['h'] for o in out),'solid',collections.Counter(o['solid'] for o in out),'stretch',np.percentile([o['st']/o['s']/KIND[o['kind']][1]['crown'] for o in out if KIND[o['kind']][1]['crown']],[0,10,50,90,100]).round(2))
for zz in sorted(set(zn)): print(zz,dict(collections.Counter(o['kind'] for o in out if o['zone']==zz).most_common(9)))
