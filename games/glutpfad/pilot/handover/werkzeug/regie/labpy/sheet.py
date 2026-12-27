import sys,os,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bvh import load
from PIL import Image,ImageDraw
BONES=[('Hips','LeftUpLeg','L'),('LeftUpLeg','LeftLeg','L'),('LeftLeg','LeftFoot','L'),('LeftFoot','LeftToeBase','L'),('LeftToeBase','END_LeftToeBase','L'),
('Hips','RightUpLeg','R'),('RightUpLeg','RightLeg','R'),('RightLeg','RightFoot','R'),('RightFoot','RightToeBase','R'),('RightToeBase','END_RightToeBase','R'),
('Hips','Spine','C'),('Spine','Spine1','C'),('Spine1','Neck1','C'),('Neck1','Head','C'),('Head','END_Head','C'),
('Spine1','LeftArm','L'),('LeftArm','LeftForeArm','L'),('LeftForeArm','LeftHand','L'),('LeftHand','END_LeftHandIndex1','L'),
('Spine1','RightArm','R'),('RightArm','RightForeArm','R'),('RightForeArm','RightHand','R'),('RightHand','END_RightHandIndex1','R')]
COL={'L':(70,130,255),'R':(255,110,60),'C':(60,60,60)}
def sheet(n,out,a=1,b=None,count=24,cols=12,view='side',cell=(110,150),local=True):
    G,P,N,ft=load(n); ix={x:i for i,x in enumerate(N)}; b=b or len(P)-1
    fs=np.linspace(a,b,count).astype(int); rows=(count+cols-1)//cols
    img=Image.new('RGB',(cols*cell[0],rows*cell[1]+14),'white');d=ImageDraw.Draw(img)
    d.text((2,1),f'{n} frames {a}-{b} of {len(P)-1}  {view}',fill='black')
    g=np.percentile(np.minimum(P[1:,ix['LeftToeBase'],1],P[1:,ix['RightToeBase'],1]),5)
    for k,f in enumerate(fs):
        p=P[f].copy(); c=p[0].copy(); 
        fw=G[f,0,:,2]; yaw=np.arctan2(fw[0],fw[2]) if local else 0
        p-=[c[0],g,c[2]]; cy,sy=np.cos(-yaw),np.sin(-yaw)
        x=p[:,0]*cy+p[:,2]*sy; z=-p[:,0]*sy+p[:,2]*cy
        u={'side':z,'front':-x*-1}[view] if view!='front' else x
        s=70; ox=(k%cols+.5)*cell[0]; oy=(k//cols+1)*cell[1]+6
        d.line([ox-50,oy,ox+50,oy],fill=(200,200,200))
        for A,B,c2 in BONES:
            i,j=ix[A],ix[B]; d.line([ox+u[i]*s,oy-p[i,1]*s,ox+u[j]*s,oy-p[j,1]*s],fill=COL[c2],width=2)
        d.text(((k%cols)*cell[0]+3,(k//cols)*cell[1]+15),str(f),fill=(0,120,0))
    img.save(out); return out
if __name__=='__main__':
    for spec in sys.argv[2:]:
        q=spec.split(':'); n=q[0]; a=int(q[1]) if len(q)>1 and q[1] else 1; b=int(q[2]) if len(q)>2 and q[2] else None; c=int(q[3]) if len(q)>3 and q[3] else 24; v=q[4] if len(q)>4 else 'side'
        print(sheet(n,f'{sys.argv[1]}/{n}-{v}{"-"+str(a) if a>1 else ""}.png',a,b,c,12,v))
