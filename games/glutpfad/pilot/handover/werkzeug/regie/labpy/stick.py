"""Stand-in bodies: boxes on the joints of rig-<id>.json → GLB (skinned, plain colours). stick.py rigdir outdir id…"""
import json,struct,sys,os,numpy as np
CH={'hips':'spine','spine':'chest','chest':'neck','neck':'head','shoulderL':'upperArmL','upperArmL':'foreArmL','foreArmL':'handL','shoulderR':'upperArmR','upperArmR':'foreArmR','foreArmR':'handR','thighL':'shinL','shinL':'footL','thighR':'shinR','shinR':'footR'}
W={'hips':(.30,.2),'spine':(.27,.18),'chest':(.34,.21),'neck':(.1,.1),'shoulderL':(.09,.1),'shoulderR':(.09,.1),'upperArmL':(.085,.085),'upperArmR':(.085,.085),'foreArmL':(.07,.07),'foreArmR':(.07,.07),'thighL':(.13,.14),'thighR':(.13,.14),'shinL':(.095,.1),'shinR':(.095,.1)}
def box(a,b,w,d,up=None):
    a,b=np.array(a,float),np.array(b,float);y=b-a;L=np.linalg.norm(y);y=y/L
    x=np.array([1.,0,0]) if up is None else np.array(up,float); x=x-y*np.dot(x,y)
    if np.linalg.norm(x)<1e-3: x=np.array([0,0,1.]); x-=y*np.dot(x,y)
    x/=np.linalg.norm(x); z=np.cross(x,y)
    P,N,I=[],[],[]
    def face(c,u,v,n):
        o=len(P)
        for s,t in((-1,-1),(1,-1),(1,1),(-1,1)): P.append(c+u*s+v*t);N.append(n)
        q=[o,o+1,o+2,o,o+2,o+3]
        if np.dot(np.cross(u,v),n)<0:q=[o,o+2,o+1,o,o+3,o+2]
        I.extend(q)
    m=(a+b)/2;X,Y,Z=x*w/2,y*L/2,z*d/2
    face(m+X,Y,Z,x);face(m-X,Y,Z,-x);face(m+Y,X,Z,y);face(m-Y,X,Z,-y);face(m+Z,X,Y,z);face(m-Z,X,Y,-z)
    return P,N,I
def make(rigdir,out,i):
    d=json.load(open(f'{rigdir}/rig-{i}.json'));u=d['dims']['height']/1.7;B=d['bones'];ix={b['name']:k for k,b in enumerate(B)};pos=[np.array(b['pos'],float) for b in B]
    fat=1.35 if i in('dwarf','haeuptling','villager_m') else 1
    parts={'skin_x':[], 'cloth_a':[], 'cloth_b':[], 'metal_w':[]}
    def add(mat,bone,g): parts[mat].append((ix[bone],g))
    for a,(w,dp) in W.items():
        add('cloth_b' if a.endswith('R') else 'cloth_a',a,box(pos[ix[a]],pos[ix[CH[a]]],w*u*fat,dp*u*fat))
    h=pos[ix['head']];add('skin_x','head',box(h,h+[0,.2*u,0],.15*u,.19*u));add('skin_x','head',box(h+[0,.07*u,.09*u],h+[0,.07*u,.13*u],.03*u,.04*u))
    for s in 'LR':
        f=pos[ix['foot'+s]];add('cloth_b' if s=='R' else 'cloth_a','foot'+s,box([f[0],.035*u,f[2]-.06*u],[f[0],.035*u,f[2]+.17*u],.085*u,.07*u))
        p=pos[ix['hand'+s]];add('skin_x','hand'+s,box(p,p+[0,-.11*u,.0],.04*u,.085*u));add('skin_x','hand'+s,box(p+[0,-.03*u,.03*u],p+[0,-.06*u,.07*u],.03*u,.03*u))
    socks={s['name']:s for s in d['sockets']}
    for n,w in d['weapons'].items():
        b=w['bone'];p=pos[ix[b]]
        if n=='bow':
            U,L,S=(pos[ix[x]] for x in('w_bow_tipU','w_bow_tipL','w_bow_string'))
            add('metal_w',b,box(p,U,.03,.03));add('metal_w',b,box(p,L,.03,.03));add('skin_x','w_bow_string',box(S,S+(U-S)*.96,.012,.012));add('skin_x','w_bow_string',box(S,S+(L-S)*.96,.012,.012))
            A=pos[ix['w_bow_arrow']];ax=(p-S)/np.linalg.norm(p-S);add('skin_x','w_bow_arrow',box(S,S+ax*.75,.018,.018))
        elif 'shield' in b: 
            c=np.array(socks.get('tip_shield_round',{'pos':p})['pos']);
            for k in range(1): add('metal_w',b,box(p+[.0,-.24,0],p+[.0,.24,0],.05,.48))
        else:
            t=np.array(next((s['pos'] for s in d['sockets'] if s['bone']==b and 'ip' in s['name']),p+[0,0,.5]),float);v=(t-p)
            if np.linalg.norm(v)<.1:v=np.array([0,0,.5])
            back=.45 if 'spear' in n or 'speer' in n else .18
            add('metal_w',b,box(p-v*back,p+v,.035,.035))
            if n in('axe',) or 'club' in n or 'keule' in n: add('metal_w',b,box(p+v*.75,p+v*1.02,.06 if n=='axe' else .2,.2))
    known={b for q in parts.values() for b,_ in q}
    nodes=[];
    for b in B:
        p=np.array(b['pos'],float);q=b['parent'];nodes.append({'name':b['name'],'translation':list(map(float,p-(pos[ix[q]] if q else 0))),'children':[k for k,c in enumerate(B) if c['parent']==b['name']]})
    for s in d['sockets']:
        k=len(nodes);n={'name':'sock_'+s['name'],'translation':list(map(float,np.array(s['pos'],float)-pos[ix[s['bone']]]))}
        nodes.append(n);nodes[ix[s['bone']]]['children'].append(k)
    for e,x in(('eyeL',.032),('eyeR',-.032)): nodes.append({'name':e,'translation':[x*u,.1*u,.08*u]});nodes[ix['head']]['children'].append(len(nodes)-1)
    for n in nodes:
        if not n.get('children'): n.pop('children',None)
    buf=b'';views=[];acc=[]
    def put(a,ct,ty,mm=False,target=None):
        nonlocal buf
        while len(buf)%4: buf+=b'\0'
        views.append({'buffer':0,'byteOffset':len(buf),'byteLength':a.nbytes});buf+=a.tobytes()
        o={'bufferView':len(views)-1,'componentType':ct,'count':len(a),'type':ty}
        if mm:o['min']=a.min(0).tolist();o['max']=a.max(0).tolist()
        acc.append(o);return len(acc)-1
    prims=[];mats=[]
    C={'skin_x':[.8,.62,.5],'cloth_a':[.25,.42,.75],'cloth_b':[.75,.36,.2],'metal_w':[.5,.5,.45]}
    inv=np.tile(np.eye(4,dtype='f4'),(len(B),1,1))
    for k in range(len(B)): inv[k,3,:3]=-pos[k]       # column major
    IB=put(inv.reshape(-1,16).astype('f4'),5126,'MAT4')
    for m,l in parts.items():
        if not l: continue
        P,N,I,J=[],[],[],[]
        for b,(p,n,i_) in l: o=len(P);P+=p;N+=n;I+=[o+q for q in i_];J+=[[b,0,0,0]]*len(p)
        mats.append({'name':m,'pbrMetallicRoughness':{'baseColorFactor':C[m]+[1],'metallicFactor':0,'roughnessFactor':.8}})
        prims.append({'attributes':{'POSITION':put(np.array(P,'f4'),5126,'VEC3',True),'NORMAL':put(np.array(N,'f4'),5126,'VEC3'),'TEXCOORD_0':put(np.zeros((len(P),2),'f4'),5126,'VEC2'),'JOINTS_0':put(np.array(J,'u2'),5123,'VEC4'),'WEIGHTS_0':put(np.tile(np.array([1,0,0,0],'f4'),(len(P),1)),5126,'VEC4')},'indices':put(np.array(I,'u2').reshape(-1,1),5123,'SCALAR'),'material':len(mats)-1})
    nodes.append({'name':'body','mesh':0,'skin':0})
    g={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[k for k,b in enumerate(B) if not b['parent']]+[len(nodes)-1],'extras':{'chains':[]}}],'nodes':nodes,'meshes':[{'primitives':prims}],'materials':mats,'skins':[{'joints':list(range(len(B))),'inverseBindMatrices':IB}],'bufferViews':views,'accessors':acc,'buffers':[{'byteLength':len(buf)}]}
    j=json.dumps(g).encode();j+=b' '*(-len(j)%4);buf+=b'\0'*(-len(buf)%4)
    open(f'{out}/{i}.glb','wb').write(struct.pack('<III',0x46546C67,2,12+8+len(j)+8+len(buf))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(buf),0x4E4942)+buf)
os.makedirs(sys.argv[2],exist_ok=True)
for i in sys.argv[3:]: make(sys.argv[1],sys.argv[2],i);print(i)
