# install.py ids...: from the trial folder (.cache/out) into public/cars; new ones follow the ordinary cars in cars.json. Takes the lock of build.mjs.
import json,sys,shutil,os,time,subprocess
ids=sys.argv[1:];H=os.path.dirname(os.path.abspath(__file__));O=H+'/.cache/out/';P=H+'/../../public/cars/';K=P+'.cars.lock'
for i in range(100):
    try: os.mkdir(K);break
    except FileExistsError: time.sleep(.1)
try:
    t={d['id']:d for d in json.load(open(O+'cars.json'))};L=json.load(open(P+'cars.json'));have={d['id'] for d in L}
    for i in ids: shutil.copy(O+i+'.glb',P+i+'.tmp');os.replace(P+i+'.tmp',P+i+'.glb')
    k=max((n for n,d in enumerate(L) if d['kind']=='car' and d['class']!='classic'),default=0)+1
    L=[t[d['id']] if d['id'] in ids else d for d in L];L[k:k]=[t[i] for i in ids if i not in have]
    json.dump(L,open(P+'.t','w'),indent=1,ensure_ascii=False);os.replace(P+'.t',P+'cars.json');subprocess.run(['node',H+'/first.mjs'],check=True);print(len(L),'vehicles,',sum(os.path.getsize(P+i+'.glb') for i in ids)//1024,'kB for',len(ids))
finally: os.rmdir(K)
