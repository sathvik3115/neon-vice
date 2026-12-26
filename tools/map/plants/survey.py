import json,re,collections,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from PIL import Image,ImageDraw
C='/home/vemula/Documents/personal/neon-vice/tools/map/.cache/'
P=json.load(open(C+'prims.json')); T={t['sha']:t for t in json.load(open(C+'textures.json'))}; I={t['sha']:t for t in json.load(open(C+'texinfo.json'))}
rx=re.compile(r'VEGETAC|IVY|FERN|PRODGRASS|WATERLIL|KBGRASS_TEST2|BOOSH|PALM|TREE|TRUNK|BARK|LEAF|LEAVES|HEDGE|SHRUB|FLOWER|ROSES|PLANT|BUSH|CACT|REED|BRANCH|FOLI|GARDEN|WEED',re.I)
sel=[s for s,t in T.items() if rx.search('|'.join(t['names']))]
mm=np.memmap(C+'geom.bin',dtype='u1',mode='r')
def geo(p):
    v=np.frombuffer(mm[p['pos']:p['pos']+p['vcount']*12].tobytes(),'<f4').reshape(-1,3); i=np.frombuffer(mm[p['idx']:p['idx']+p['icount']*4].tobytes(),'<u4').reshape(-1,3); return v,i
rows=[]; out=[]
for s in sel:
    n=0; H=[]; W=[]; tri=0; ps=[p for p in P if p['tex']==s]
    for p in ps:
        v,i=geo(p); tri+=len(i); q=np.unique(np.round(v*50).astype(int),axis=0,return_inverse=True)[1].ravel(); j=q[i]; m=q.max()+1
        g=coo_matrix((np.ones(len(j)*2),(np.r_[j[:,0],j[:,1]],np.r_[j[:,1],j[:,2]])),shape=(m,m)); k,l=connected_components(g,directed=False); lv=l[q]
        o=np.argsort(lv); b=np.searchsorted(lv[o],np.arange(k+1))
        for c in range(k):
            w=v[o[b[c]:b[c+1]]]
            if len(w)<3: continue
            a,z=w.min(0),w.max(0); n+=1; H.append(z[1]-a[1]); W.append(max(z[0]-a[0],z[2]-a[2])); out.append((T[s]['id'],*a.tolist(),*z.tolist()))
    if n: rows.append((T[s]['id'],s,'|'.join(T[s]['names'])[:44],len(ps),n,tri,np.percentile(H,[10,50,90]).round(1).tolist(),np.percentile(W,[10,50,90]).round(1).tolist(),round(I[s].get('lowA',0),2)))
rows.sort(key=lambda r:-r[5])
for r in rows: print(r[0],r[2],'prims',r[3],'pieces',r[4],'tris',r[5],'h',r[6],'w',r[7],'clear',r[8])
json.dump(out,open('/tmp/nv-plants-pieces.json','w'))
K=rows[:56]; m=Image.new('RGB',(8*200,7*215),(90,110,140)); d=ImageDraw.Draw(m)
for n,r in enumerate(K):
    im=Image.open(C+'tex/'+r[1]+'.png').convert('RGBA'); im.thumbnail((190,180)); x,y=n%8*200+4,n//8*215+4; m.paste(im,(x,y),im); d.text((x,y+182),f'{r[0]} {r[2][:26]}',fill='white'); d.text((x,y+194),f'n{r[4]} t{r[5]} h{r[6][1]}',fill='yellow')
m.save('/tmp/nv-plants-vegtex.jpg',quality=88)
