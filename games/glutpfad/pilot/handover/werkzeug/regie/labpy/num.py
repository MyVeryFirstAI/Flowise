import json,sys,numpy as np
d=json.load(open(sys.argv[1])); H={'attack1':.4,'attack2':.4,'attack3':.5,'heavy':.56,'throw':.47}
HB={'attack1':.56,'attack2':.54,'attack3':.56,'special1':.66}
def seg(a,b,p):
    a,b,p=map(np.array,(a,b,p));t=np.clip(np.dot(p-a,b-a)/max(1e-9,np.dot(b-a,b-a)),0,1);return np.linalg.norm(a+(b-a)*t-p)
for n,S in d.items():
    w,c=n.split('.',1); T=np.array([s['t'] for s in S]);
    if 'move' in c or c=='stop':
        # planted foot: speed of ball while contact both frames
        v=[];lift=[];pop=[]
        for f in (0,1):
            for a,b in zip(S[:-1],S[1:]):
                if a['con'][f] and b['con'][f]: v.append(np.hypot(b['foot'][f][0][0]-a['foot'][f][0][0],b['foot'][f][0][2]-a['foot'][f][0][2])/(b['t']-a['t'])); lift.append(min(b['foot'][f][0][1],b['foot'][f][1][1]))
        h=np.array([s['head'] for s in S]);hp=np.array([s['hips'] for s in S]);acc=np.diff(hp,2,axis=0)*3600
        con=np.array([s['con'] for s in S]);sw=np.diff(con[:,0]);steps=(sw==1).sum()/(T[-1]-T[0])
        hip=np.ptp(hp[:,1]); v=np.array(v or [0])
        print(f'{n:26s} slide mean {v.mean()*100:5.1f} cm/s p95 {np.percentile(v,95)*100:5.1f}  under {min(lift or [0])*100:+.1f} cm  both down {(con.sum(1)==2).mean():.2f} none {(con.sum(1)==0).mean():.2f}  strides/s {steps:.2f} legs {(np.diff(con,axis=0)==1).sum()/2/(T[-1]-T[0]):.1f} hip bob {hip*100:.1f} cm acc99 {np.percentile(np.abs(acc[:,1]),99):.0f}')
    elif c.startswith('bow'):
        g=[(s['t'],s['clip'],np.linalg.norm(np.subtract(s['fingers'],s['nock'])),s['draw'],s['arrow'],np.degrees(np.arccos(min(1,np.dot(s['aimdir'],s['ddir']))))) for s in S if 'fingers' in s]
        on=[x for x in g if (x[1]=='bow_draw' and x[0]>.2) or x[1]=='bow_hold']; print(n,'hand to nock max %.1f cm mean %.1f; aim error max %.1f deg'%(max(x[2] for x in on)*100,np.mean([x[2] for x in on])*100,max(x[5] for x in on))); r=[x for x in g if x[1]=='bow_release'][:5]; print('  release',[(round(x[0],3),round(x[2]*100),round(x[3],2),x[4]) for x in r])
    else:
        hit=(HB if w=='haeuptling' else H).get(c,.4) if not(w=='wicht_speer' and c=='attack2') else .5
        q=[s for s in S if s['clip']==c and s['u']>0]; k=min(range(len(q)),key=lambda i:abs(q[i]['u']-hit)); a=q[k]
        near=[q[i] for i in range(max(0,k-4),min(len(q),k+5))]
        if 'tip' in a and 'dtip' in a:
            D=lambda x,y:np.linalg.norm(np.subtract(x,y)); print(f"{n:26s} tip at hit {D(a['tip'],a['dtip'])*100:5.1f} cm, nearest within 4 frames {min(seg(x['tip'],y['tip'],a['dtip']) for x,y in zip(near[:-1],near[1:]))*100:5.1f}  reach body {np.hypot(a['tip'][0],a['tip'][2]):.2f} driver {np.hypot(a['dtip'][0],a['dtip'][2]):.2f}")
