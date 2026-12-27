# calm windows of a take: hip yaw range, foot travel
import sys,os
B='SCRATCH/k1/bewegung/py/build_motion.py';takes=sys.argv[1:];sys.argv=['x'];os.environ['CMU_MOCAP']='QUELLEN/una-dinosauria/cmu-mocap'
import importlib.util,numpy as np
sp=importlib.util.spec_from_file_location('bm',B);m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)
for t in takes:
    T=m.Take.get(t);y=np.degrees(np.unwrap(m.yaw_of(T.Q[:,0])));n=len(y);W=720;best=[]
    for a in range(0,n-W,60):
        f=T.ankle[a:a+W,:,:][:,:,[0,2]];tr=np.abs(f-f.mean(0)).max();up=(T.hips[a:a+W,1]).std()
        hands=np.abs(np.diff(T.Q[a:a+W,[6,7,10,11]],axis=0)).sum()/W*1000
        hy=T.hips[a:a+W,1].std();best.append((np.ptp(y[a:a+W])+tr*200+(100 if hands<12 or hands>90 or hy>.03 else 0),a,np.ptp(y[a:a+W]),tr,hands))
    best.sort();print(t,n,' '.join('[%d yaw %.0f feet %.2f hands %.1f]'%b[1:] for b in best[:6]))
