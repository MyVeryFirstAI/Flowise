# largest rotation between frames of each clip per joint, in deg/s, incl. loop seam
import json,struct,numpy as np,sys
t=json.load(open('overlay/pilot/assets/motion.json'));b=open('overlay/pilot/assets/motion.bin','rb').read()
NJ=19;K=[[1,2,3],[0,2,3],[0,1,3],[0,1,2]];k=1/(16383*2**.5)
names='hips spine chest neck head shL uaL faL haL shR uaR faR haR thL snL ftL thR snR ftR'.split()
print({a:t[a] for a in t if a!='clips'})
for n,c in t['clips'].items():
    N=c['n'];Q=np.zeros((N,NJ,4))
    for f in range(N):
        for j in range(NJ):
            a,bb,d=struct.unpack_from('<3h',b,c['at']+f*t['frame']+j*6);big=(a&1)|((bb&1)<<1);v=[(a>>1)*k,(bb>>1)*k,(d>>1)*k];q=Q[f,j];q[K[big]]=v;q[big]=max(0,1-sum(x*x for x in v))**.5
    D=2*np.arccos(np.clip(np.abs((Q[1:]*Q[:-1]).sum(-1)),0,1))*57.3
    dt=c['dur']/(N-1 if c['kind']=='shot' else N)
    i=np.unravel_index(D.argmax(),D.shape);acc=0
    # single-frame outlier: distance to interpolation of neighbours
    M=Q[:-2]+Q[2:]*np.sign((Q[:-2]*Q[2:]).sum(-1,keepdims=True));M/=np.linalg.norm(M,axis=-1,keepdims=True)
    O=2*np.arccos(np.clip(np.abs((Q[1:-1]*M).sum(-1)),0,1))*57.3;o=np.unravel_index(O.argmax(),O.shape)
    print('%-9s %-5s n%3d dur %.2f  max step %5.1f deg %-5s f%-3d (%5.0f/s) | off-line %5.1f %-5s f%d'%(n,c['kind'],N,c['dur'],D.max(),names[i[1]],i[0],D.max()/dt,O.max(),names[o[1]],o[0]+1))
