import sys,numpy as np
sys.path.insert(0,'REPO/games/glutpfad/pilot/tools')
import world_village as V
for f in (V.beacon,V.mill,V.hut,V.tower):
    M=f(2)
    for p in M.parts:
        P=p['p']; T=np.array(p['t']).reshape(-1,3)
        if np.ptp(P[:,1])>1.4: print(f.__name__,len(T),P[:,1].min().round(2),P[:,1].max().round(2),np.hypot(P[:,0],P[:,2]).max().round(2))
