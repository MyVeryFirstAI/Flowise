import sys,os,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bvh import load
def contacts(P,ix,side,ft,hv=0.5):
    a=P[:,ix[side+'Foot']];t=P[:,ix[side+'ToeBase']]
    k=9;ker=np.ones(k)/k
    sm=lambda v:np.stack([np.convolve(np.pad(v[:,c],(4,4),'edge'),ker,'valid') for c in range(3)],1)
    out=[]
    for p in(a,t):
        q=sm(p);v=np.linalg.norm(np.gradient(q,axis=0),axis=1)/ft; h=q[:,1]-np.percentile(q[5:,1],3)
        out.append((v<hv)&(h<0.06))
    return out[0]|out[1]
def m0(r,a,b):
    return np.linalg.norm(r[b]-r[a])
def cycles(n,side='Left'):
    G,P,N,ft=load(n);ix={x:i for i,x in enumerate(N)};r=P[:,0,[0,2]]
    c=contacts(P,ix,side,ft); on=[i for i in range(2,len(c)-6) if c[i] and not c[i-1] and c[i:i+6].all()]
    on2=[]
    for i in on:
        if not on2 or i-on2[-1]>25: on2.append(i)
    res=[]
    for a,b in zip(on2[:-1],on2[1:]):
        d=(b-a)*ft
        if d>2.6 or abs(m0(r,a,b))<0.3: continue
        v=(r[b]-r[a])/d; fw=G[a:b,0,:,2].mean(0); fw=fw[[0,2]]/np.linalg.norm(fw[[0,2]])
        fwd=v@fw; sd=v@np.array([fw[1],-fw[0]]) # +left?
        y0=np.arctan2(G[a,0,0,2],G[a,0,2,2]);y1=np.arctan2(G[b,0,0,2],G[b,0,2,2]);dy=np.degrees((y1-y0+np.pi)%(2*np.pi)-np.pi)
        # pose mismatch
        m=np.degrees(np.mean([np.arccos(np.clip((np.trace((G[a,0].T@G[a,j]).T@(G[b,0].T@G[b,j]))-1)/2,-1,1)) for j in range(G.shape[1])]))
        res.append((a,b,round(d,2),round(float(fwd),2),round(float(sd),2),round(float(dy)),round(float(m),1),round(float(P[a:b,0,1].mean()),2)))
    return res
if __name__=='__main__':
    for n in sys.argv[1:]:
        print(n); 
        for r in cycles(n): print('   %d-%d T%.2f fwd %.2f side %.2f turn %d mis %.1f hipY %.2f'%r)
