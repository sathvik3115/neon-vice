"""Pictures for the grass round the camera (src/systems/groundcover.js) from the pack's tufts and fern: red what is there,
green light and dark. Three of its four places; the flowers in the third stay drawn in code. -> public/plants/ground.webp"""
from common import *
from scipy import ndimage
S=128; im=np.asarray(Image.open(C+'models/layer_grass.png'),np.float32)/255; lab,n=ndimage.label(ndimage.binary_dilation(im[...,3]>.35,iterations=5)); box=[b for b in ndimage.find_objects(lab)]; size=[(im[b][...,3]>.4).sum() for b in box]; order=np.argsort(size)[::-1]; tufts=[box[i] for i in order[:5]]
print([(b[0].start,b[1].start,b[0].stop-b[0].start,b[1].stop-b[1].start) for b in tufts])
def cell(a,stand=1.,wide=1.):
    k=a[...,3]>.3; y=np.where(k.any(1))[0]; x=np.where(k.any(0))[0]; a=a[y[0]:y[-1]+1,x[0]:x[-1]+1]; h=int(S*.97*stand); w=min(S-4,int(h*a.shape[1]/a.shape[0]*wide)); q=np.stack([np.asarray(Image.fromarray(a[...,c]).resize((w,h),Image.LANCZOS)) for c in range(4)],2); o=np.zeros((S,S,3),np.float32); al=np.clip(q[...,3]*1.15,0,1); l=q[...,:3].mean(2); l=l/np.percentile(l[al>.5],92); x0=(S-w)//2; o[S-h:,x0:x0+w,0]=al; o[S-h:,x0:x0+w,1]=np.clip(l*.82,.2,1); return o
L=sorted(tufts,key=lambda b:-(b[0].stop-b[0].start)); tall=L[0]; rest=[b for b in tufts if b is not tall]; wide=sorted(rest,key=lambda b:-(b[1].stop-b[1].start))
O=np.concatenate([cell(im[tall],.8,.9),cell(im[wide[0]],.62),np.zeros((S,S,3),np.float32),cell(im[tall],.92,.7)],1)
Image.fromarray((O*255).clip(0,255).astype(np.uint8)).save(ROOT+'public/plants/ground.webp',quality=88,method=6); Image.fromarray((O*255).clip(0,255).astype(np.uint8)).resize((1024,256)).save(C+'env/ground.png'); import os; print(os.path.getsize(ROOT+'public/plants/ground.webp'),'bytes')
