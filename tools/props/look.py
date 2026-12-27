"""Pictures of the finished pieces of the second pack: look.py id[:turn] ... -> .cache/animals/more.jpg"""
import sys,json,os,numpy as np; H=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[H+'/../map/plants']
from draw import draw; from PIL import Image,ImageDraw; from concurrent.futures import ProcessPoolExecutor
R=os.path.dirname(os.path.dirname(H))+'/tools/map/.cache/'; D={k:np.array(v,float).reshape(-1,3,11) for k,v in json.load(open(R+'props/build-more/done.json'))}; S=np.asarray(Image.open(R+'props/build-more/sheet.png').convert('RGBA'),float)/255; TINT=np.array([.75,.16,.14])
def one(a):
    k,yaw=(a.split(':')+['.6'])[:2]; yaw=float(yaw); d=D[k]; P=d[...,:3]; c=d[...,8:11]; c=np.where((c.min(2)>.995)[...,None],TINT,c)**(1/2.2); tl=.28; e=P.reshape(-1,3); x=e[:,0]*np.cos(yaw)-e[:,2]*np.sin(yaw); z=e[:,0]*np.sin(yaw)+e[:,2]*np.cos(yaw); y=e[:,1]*np.cos(tl)-z*np.sin(tl); s=min(440/np.ptp(x),560/np.ptp(y)); ts=S.copy(); im=0
    im,_=draw(P,d[...,6:8],np.zeros(len(P),int),[ts],(460,600),s,(x.min()+x.max())/2,y.min()-15/s,yaw=yaw,tilt=tl,N=d[...,3:6],sun=np.array([.35,.6,.72]),ss=2,K=c.mean(1,keepdims=True).repeat(3,1)); o=Image.fromarray((np.clip(im[...,:3]*im[...,3:]+(1-im[...,3:])*.8,0,1)*255).astype(np.uint8)); ImageDraw.Draw(o).text((3,3),f'{k} {np.ptp(e,0).round(2)} {len(P)}',fill='red'); return o
if __name__=='__main__':
    J=sys.argv[1:] or list(D)
    with ProcessPoolExecutor(6) as p: L=list(p.map(one,J))
    c=4; O=Image.new('RGB',(c*460,-(-len(L)//c)*600)); [O.paste(m,(i%c*460,i//c*600)) for i,m in enumerate(L)]; O.save(R+'animals/more.jpg',quality=88)
