import sys,os,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bvh import load
for n in sys.argv[1:]:
    G,P,N,ft=load(n);ix={x:i for i,x in enumerate(N)}
    J=[ix[j] for j in ('LowerBack','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot','LeftArm','RightArm','LeftForeArm','RightForeArm')]
    R=np.einsum('fba,fjbc->fjac',G[:,0],G[:,J]).reshape(len(G),-1); yaw=np.arctan2(G[:,0,0,2],G[:,0,2,2])
    x=np.array([P[:,ix['LeftToeBase']]-P[:,0],P[:,ix['RightToeBase']]-P[:,0]]).transpose(1,0,2)
    out=[]
    for a in range(10,len(G)-70,3):
        for T in range(56,min(190,len(G)-a-2),2):
            b=a+T; d=np.linalg.norm(R[a]-R[b]); 
            if d>2.0: continue
            v=(R[a+2]-R[a-2])-(R[b+1]-R[b-3]); way=P[b,0]-P[a,0]; sp=np.hypot(way[0],way[2])/(T/120)
            dy=np.degrees((yaw[b]-yaw[a]+np.pi)%(2*np.pi)-np.pi)
            if sp<0.35 or abs(dy)>9: continue
            f=G[a:b,0,:,2].mean(0); fw=(way[0]*f[0]+way[2]*f[2])/np.hypot(way[0],way[2])
            # excursion of legs: must be a full cycle
            e=np.ptp(R[a:b],0).max()
            if e<0.4: continue
            l=x[a:b,0]@f; r=x[a:b,1]@f
            out.append((d+np.linalg.norm(v)*1.5+abs(dy)*.03,a,b,T/120,sp,fw,dy,np.ptp(l),np.ptp(r),P[a:b,0,1].mean(),np.degrees(np.arccos(np.clip(G[a:b,ix['Spine1'],1,1].mean(),-1,1)))))
    out.sort(); used=[]; print(n,len(G)-1)
    for o in out:
        if any(abs(o[1]-u)<40 for u in used): continue
        used.append(o[1]); print('  %d-%d T%.2f v%.2f fwd%.2f turn%.0f stepL%.2f R%.2f hip%.2f lean%.0f err%.2f'%(o[1],o[2],o[3],o[4],o[5],o[6],o[7],o[8],o[9],o[10],o[0]))
        if len(used)>=4: break
