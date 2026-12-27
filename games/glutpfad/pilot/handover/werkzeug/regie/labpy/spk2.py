import sys,os;sys.argv=['x'];sys.path.insert(0,'SCRATCH/k1/bewegung/py')
os.environ['CMU_MOCAP']='QUELLEN/una-dinosauria/cmu-mocap'
import importlib.util,numpy as np
sp=importlib.util.spec_from_file_location('bm','SCRATCH/k1/bewegung/py/build_motion.py');m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)
for o in('talk3','shift','ape','talk1','talk2','lever','haul','chop'):
    c=m.CLIPS[o];t=m.Take.get(c['take']);a,b=(c['a'],c['b']) if 'a' in c else (min(k[1] for k in c['knots']),max(k[1] for k in c['knots']))
    L=m.local(t.Q)[a:b];D=2*np.degrees(np.arccos(np.clip(np.abs((L[1:]*L[:-1]).sum(-1)),0,1)))
    G=t.Q[a:b];DG=2*np.degrees(np.arccos(np.clip(np.abs((G[1:]*G[:-1]).sum(-1)),0,1)))
    print(o,a,b)
    for f,j in np.argwhere(D>9)[:14]: print('   f%d %s local %.0f global %.0f'%(a+f,m.JOINTS[j],D[f,j],DG[f,j]))
