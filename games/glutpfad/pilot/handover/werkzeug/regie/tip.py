import json,sys,numpy as np
d=json.load(open(sys.argv[1]));H={'attack1':.4,'attack2':.4,'attack3':.5,'heavy':.66}
for n,S in d.items():
    c=n.split('.')[1];q=[s for s in S if s['clip']==c and s['u']>0];h=H[c]
    k=min(range(len(q)),key=lambda i:abs(q[i]['u']-h))
    print(n)
    for i in range(max(0,k-5),min(len(q),k+6)):
        a=q[i];t,D=np.array(a['tip']),np.array(a['dtip'])
        az=lambda v:np.degrees(np.arctan2(v[0],v[2]))
        print(('>' if i==k else ' ')+f" u {a['u']:.3f} t {a['t']:.3f} body az {az(t):6.0f} y {t[1]:.2f} r {np.hypot(t[0],t[2]):.2f} | driver az {az(D):6.0f} y {D[1]:.2f} r {np.hypot(D[0],D[2]):.2f} | {np.linalg.norm(t-D)*100:.0f} cm")
