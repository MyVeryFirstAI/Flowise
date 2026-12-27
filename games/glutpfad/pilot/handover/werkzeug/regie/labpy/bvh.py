import numpy as np, os, sys
ROOT='QUELLEN/una-dinosauria/cmu-mocap/data'
def rot(axis,a):
    c,s=np.cos(a),np.sin(a); o=np.zeros_like(a); i=np.ones_like(a)
    if axis=='X': m=[[i,o,o],[o,c,-s],[o,s,c]]
    elif axis=='Y': m=[[c,o,s],[o,i,o],[-s,o,c]]
    else: m=[[c,-s,o],[s,c,o],[o,o,i]]
    return np.stack([np.stack(r,-1) for r in m],-2)
def path(n): return f'{ROOT}/{n.split("_")[0].zfill(3)}/{n}.bvh'
def load(n):
    """world rotations G[f,j,3,3], positions P[f,j,3] (metres-ish raw units), names; frame 0 = T pose; 120 Hz"""
    c=os.path.join(os.path.dirname(os.path.abspath(__file__)),'cache',n+'.npz')
    if os.path.exists(c):
        d=np.load(c,allow_pickle=False); return d['G'],d['P'],[str(x) for x in d['names']],float(d['ft'])
    names=[];par=[];off=[];chan=[];stack=[];lines=open(path(n)).read().split('\n');i=0;end=False
    while True:
        t=lines[i].split();i+=1
        if not t: continue
        if t[0]=='MOTION':break
        if t[0] in('ROOT','JOINT'): names.append(t[1]);par.append(stack[-1] if stack else -1);off.append(None);chan.append([]);cur=len(names)-1;end=False
        elif t[0]=='End': names.append('END_'+names[stack[-1]]);par.append(stack[-1]);off.append(None);chan.append([]);cur=len(names)-1
        elif t[0]=='{': stack.append(cur)
        elif t[0]=='}': stack.pop()
        elif t[0]=='OFFSET': off[stack[-1]]=[float(x) for x in t[1:4]]
        elif t[0]=='CHANNELS': chan[stack[-1]]=t[2:]
    nf=int(lines[i].split()[1]);ft=float(lines[i+1].split()[2]);
    D=np.array([[float(x) for x in l.split()] for l in lines[i+2:i+2+nf] if l.strip()])
    nf=len(D);J=len(names);G=np.zeros((nf,J,3,3));P=np.zeros((nf,J,3));k=0
    for j in range(J):
        L=np.tile(np.eye(3),(nf,1,1));o=np.tile(np.array(off[j]),(nf,1))
        if len(chan[j])==6: o=o+D[:,k:k+3]
        for c in chan[j]:
            if 'rot' in c: L=L@rot(c[0],np.radians(D[:,k]))
            k+=1
        p=par[j]
        if p<0: G[:,j]=L;P[:,j]=o
        else: G[:,j]=G[:,p]@L;P[:,j]=P[:,p]+np.einsum('fab,fb->fa',G[:,p],o)
    P*=0.0254/0.45   # CMU units → metres
    np.savez(os.path.join(os.path.dirname(os.path.abspath(__file__)),'cache',n+'.npz'),G=G.astype('f4'),P=P.astype('f4'),names=np.array(names),ft=ft)
    return G,P,names,ft
