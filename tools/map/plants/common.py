import json,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
ROOT=__file__.rsplit('/tools/',1)[0]+'/'; C=ROOT+'tools/map/.cache/plants/'
man=json.load(open(C+'tiles/manifest.json')); STRIPS=man['strips']; NAV=man['nav']
ids=np.fromfile(C+'ids.bin','<i4').reshape(-1,2); tile,tex=ids[:,0],ids[:,1]
pos=np.fromfile(C+'pos.bin','<f4').reshape(-1,3,3)
T=lambda s,l:s*256+l
# trunks, crowns and all else that grows; ivy, hedges, pots and the flat patches stay
TRUNK={T(17,0):189,T(6,71):1999,T(15,75):1998}
LEAF={T(23,0):172,T(23,3):190,T(23,1):229,T(23,2):500,T(21,2):2235}
LOW={T(7,110):1092,T(21,84):176,T(10,42):940,T(10,65):1126,T(10,58):1276,T(10,52):903}
IVY={T(23,6):193}
ALL={**TRUNK,**LEAF,**LOW}
def pieces(sel):
    """connected pieces among the triangles sel (indices): label per triangle"""
    p=pos[sel]; key=np.c_[np.repeat(tex[sel],3),np.round(p.reshape(-1,3)*40).astype(np.int64)]
    q=np.unique(key,axis=0,return_inverse=True)[1].ravel().reshape(-1,3); n=q.max()+1
    g=coo_matrix((np.ones(len(q)*2),(np.r_[q[:,0],q[:,1]],np.r_[q[:,1],q[:,2]])),shape=(n,n))
    return np.unique(connected_components(g,directed=False)[1][q[:,0]],return_inverse=True)[1].ravel()
def boxes(sel,lab):
    n=lab.max()+1; lo=np.full((n,3),1e9); hi=-lo; p=pos[sel]; np.minimum.at(lo,lab,p.min(1)); np.maximum.at(hi,lab,p.max(1)); return lo,hi
from PIL import Image
_n=np.asarray(Image.open(ROOT+'public/world/nav.png').convert('RGB')).astype(int)
surf=np.where(_n[:,:,0]==255,255,_n[:,:,0]&0x3f); height=(_n[:,:,1]*256+_n[:,:,2])/NAV['yScale']-NAV['yBias']
def cell(x,z): return np.clip(((np.asarray(z)-NAV['z0'])/NAV['res']).astype(int),0,NAV['h']-1),np.clip(((np.asarray(x)-NAV['x0'])/NAV['res']).astype(int),0,NAV['w']-1)
