import pickle,sys,numpy as np
A='SCRATCH/k1/haeuser/work/'; B='SCRATCH/k1/landschaft2/work/'
for n in ['beacon_0','beacon_1','beacon_2','tower_2','house0_2','house3_2','mill_2']:
    r=[]
    for d in (A,B):
        o=pickle.load(open(d+'v_'+n+'.pkl','rb'))[0]
        k=list(o)[0]; m=o[k]; v=np.array(m[[q for q in m if q in('v','p','P','pos')][0]]); r.append((len(m['t']),v.min(0).round(2).tolist(),v.max(0).round(2).tolist(), np.percentile(v[:,1],[10,50,90]).round(2).tolist()))
    print(n,r)
