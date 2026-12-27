"""Small software renderer: triangles with cut-out textures, seen level from one side. Used for far pictures and contact sheets."""
import numpy as np
def draw(P,UV,TI,texs,size,scale,cx,y0,yaw=0,tilt=0,cut=.4,N=None,sun=None,ss=3,K=None):
    """P (n,3,3) metres y up, UV (n,3,2) v up, TI texture per triangle, texs list of float rgba arrays; returns rgba (h,w,4) and normals"""
    W,H=size[0]*ss,size[1]*ss; c,s=np.cos(yaw),np.sin(yaw); X=P[...,0]*c-P[...,2]*s; Z=P[...,0]*s+P[...,2]*c; Y=P[...,1]
    if tilt: ct,st=np.cos(tilt),np.sin(tilt); Y,Z=Y*ct-Z*st,Y*st+Z*ct
    sx=(X-cx)*scale*ss+W/2; sy=H-(Y-y0)*scale*ss; zb=np.full((H,W),-1e9); im=np.zeros((H,W,4)); nb=np.zeros((H,W,3))
    fn=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-9
    for i in range(len(P)):
        ax,bx,cx_=sx[i]; ay,by,cy=sy[i]; x0,x1=int(max(0,np.floor(min(ax,bx,cx_)))),int(min(W-1,np.ceil(max(ax,bx,cx_)))); y0_,y1=int(max(0,np.floor(min(ay,by,cy)))),int(min(H-1,np.ceil(max(ay,by,cy))))
        if x1<x0 or y1<y0_: continue
        d=(by-cy)*(ax-cx_)+(cx_-bx)*(ay-cy)
        if abs(d)<1e-9: continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0_,y1+1)+.5); u=((by-cy)*(gx-cx_)+(cx_-bx)*(gy-cy))/d; v=((cy-ay)*(gx-cx_)+(ax-cx_)*(gy-cy))/d; w=1-u-v; k=(u>=0)&(v>=0)&(w>=0)
        if not k.any(): continue
        z=u*Z[i,0]+v*Z[i,1]+w*Z[i,2]; k&=z>zb[y0_:y1+1,x0:x1+1]
        t=texs[TI[i]]; h_,w_=t.shape[:2]; tu=u*UV[i,0,0]+v*UV[i,1,0]+w*UV[i,2,0]; tv=u*UV[i,0,1]+v*UV[i,1,1]+w*UV[i,2,1]
        q=t[np.clip(((1-(tv%1))*h_).astype(int),0,h_-1),np.clip(((tu%1)*w_).astype(int),0,w_-1)]; k&=q[...,3]>cut
        if not k.any(): continue
        a=im[y0_:y1+1,x0:x1+1]; q=q.copy(); q[...,3]=1; n=fn[i] if N is None else None
        nn=np.broadcast_to(n,q.shape[:2]+(3,)) if N is None else u[...,None]*N[i,0]+v[...,None]*N[i,1]+w[...,None]*N[i,2]
        if sun is not None: q[...,:3]*= (.45+.55*np.abs(nn@sun))[...,None]
        if K is not None: q[...,:3]*=(u*K[i,0]+v*K[i,1]+w*K[i,2])[...,None] if K.ndim==2 else (u[...,None]*K[i,0]+v[...,None]*K[i,1]+w[...,None]*K[i,2])
        a[k]=q[k]; zb[y0_:y1+1,x0:x1+1][k]=z[k]; nb[y0_:y1+1,x0:x1+1][k]=nn[k]
    al=im[...,3:]; o=(im[...,:3]*al).reshape(size[1],ss,size[0],ss,3).sum((1,3)); m=al.reshape(size[1],ss,size[0],ss,1).sum((1,3)); nn=(nb*al).reshape(size[1],ss,size[0],ss,3).sum((1,3))
    return np.concatenate([o/np.maximum(m,1e-6),m/ss/ss],2),nn/np.maximum(m,1e-6)
