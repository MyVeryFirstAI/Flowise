import sys,os,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bvh import load
for n in sys.argv[1:]:
    G,P,N,ft=load(n); ix={x:i for i,x in enumerate(N)}
    rel=lambda j:P[:,ix[j]]-P[:,ix['Hips']]
    out=[]
    for h in('RightHand','LeftHand'):
        v=np.linalg.norm(np.gradient(rel(h),axis=0),axis=1)/ft; v=np.convolve(v,np.ones(7)/7,'same'); v[:4]=0
        pk=[i for i in range(12,len(v)-12) if v[i]==v[i-12:i+13].max() and v[i]>2.2]
        for i in pk: 
            fw=G[i,0,:,2];yaw=np.arctan2(fw[0],fw[2]);d=np.gradient(rel(h),axis=0)[i]/ft;c,s=np.cos(-yaw),np.sin(-yaw)
            out.append((i,h[0],round(float(v[i]),1),'dir x%+.1f y%+.1f z%+.1f'%(d[0]*c+d[2]*s,d[1],-d[0]*s+d[2]*c)))
    print(n,len(P),*sorted(out),sep='\n  ')
