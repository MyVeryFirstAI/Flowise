import pickle,numpy as np
B='SCRATCH/k1/landschaft2/work/'
for n in ['beacon_0','beacon_1','beacon_2','tower_1','tower_2','mill_2']:
    m=pickle.load(open(B+'v_'+n+'.pkl','rb'))[0]; m=m[list(m)[0]]
    if n=='beacon_0': print({k:np.array(v).shape for k,v in m.items()})
    v=np.array(m[[q for q in m if q in('v','p','P','pos')][0]]); t=np.array(m['t']).reshape(-1,3)
    a=v[t]; N=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])/2; c=a.mean(1)
    out=(N[:,0]*c[:,0]+N[:,2]*c[:,2])/np.hypot(c[:,0],c[:,2])
    for lo,hi in ((0,2),(2,4),(4,6),(6,8)):
        s=(c[:,1]>lo)&(c[:,1]<hi); print(n,lo,hi,'aussen',round(out[s&(out>0)].sum(),1),'innen',round(-out[s&(out<0)].sum(),1), end=' | ')
    print()
