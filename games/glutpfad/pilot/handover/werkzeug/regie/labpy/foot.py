import json,sys,numpy as np
S=json.load(open(sys.argv[1]))[sys.argv[2]][60:60+int(sys.argv[3])]
for a,b in zip(S[:-1],S[1:]):
    r=[]
    for f in(0,1):
        p,q=np.array(a['foot'][f]),np.array(b['foot'][f]);v=np.hypot(*(q-p)[:,[0,2]].T)*60
        r.append('%s ball v%4.0f y%5.1f heel v%4.0f y%5.1f z%5.0f'%('#' if b['con'][f] else '.',v[0]*100,q[0][1]*100,v[1]*100,q[1][1]*100,(q[0][2]-b['hips'][2])*100))
    print('%.2f '%b['t'],' | '.join(r))
