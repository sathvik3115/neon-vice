"""Side views of the packs with their textures: view.py out.jpg pack n [n...]"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0,os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/map/plants')
from packs import *; from draw import draw; from PIL import Image,ImageDraw; import glob
from concurrent.futures import ProcessPoolExecutor
DOGS=['Beagle_Albedo1','BorderCollie_Albedo_1','Boxer_Albedo1','BullTerrier_Albedo1','Corgi_Albedo1','Dalmatian_Albedo1','Doberman_Albedo1','FrenchBulldog_Albedo1','Husky_Albedo1','JRTerrier_Albedo1','Labrador_Albedo1','Pitbull_Albedo1','Pug_Albedo1','Retriever_Albedo1','Rottweiler_Albedo1','Shepherd_Albedo1','ShibaInu_Albedo1','Spitz_Albedo1','ToyTerrier_Albedo1']
def tex(pack,n): 
    f=f'{SRC}{pack}/'+(DOGS[n] if 'big' in pack else f'Cat_color_{n+1}')+'.png'
    return np.asarray(Image.open(f).convert('RGBA').resize((1024,1024),Image.LANCZOS),float)/255 if os.path.exists(f) else np.full((4,4,4),.7)+[0,0,0,.3]
def side(a):
    pack,n,yaw=a; P,N,U,F=read(pack,n); P=turn(P-[P[:,0].mean(),P[:,1].min(),P[:,2].mean()],heading(P)); e=max(np.ptp(P[:,2]),np.ptp(P[:,1])*1.3); t=tex(pack,n); t[...,3]=1
    im,_=draw(P[F],U[F],np.zeros(len(F),int),[t],(400,310),380/e,(P[:,2].min()+P[:,2].max())/2 if yaw else 0,-.02*e,yaw=yaw,N=None,sun=np.array([.8,.5,.3])/1. if yaw else np.array([.2,.4,.9]),ss=2)
    o=Image.fromarray((np.clip(im[...,:3]*im[...,3:]+(1-im[...,3:])*.92,0,1)*255).astype(np.uint8)); ImageDraw.Draw(o).text((4,4),f'{pack} {n}',fill='red'); return o
if __name__=='__main__':
    J=[]; 
    for s in sys.argv[2:]: p,l=s.split(':'); J+=[(p,int(i),-np.pi/2) for i in l.split(',')]
    with ProcessPoolExecutor(6) as p: L=list(p.map(side,J))
    c=5; S=Image.new('RGB',(c*400,-(-len(L)//c)*310)); [S.paste(m,(i%c*400,i//c*310)) for i,m in enumerate(L)]; S.save(sys.argv[1],quality=88)
