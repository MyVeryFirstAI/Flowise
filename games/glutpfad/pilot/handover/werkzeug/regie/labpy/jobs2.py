import json
J=[]
def job(name,who,clip,dur,n=12,cam=1.2,loop=False,**k):
    J.append(dict(name=name,who=who,n=n,cols=12,every=round((dur+.15)/n,3),size=[165,200],plan=[[0,'clip',clip,{'dur':dur}]]+([] if loop else [[dur,'clip','idle',{'fade':.15}]]),cam=dict(angle=cam,dist=3.9),**k))
for c,d in(('attack1',.5),('attack2',.5),('attack3',.72),('heavy',1.0),('block',.9),('bash',.6),('dodge_step',.38),('cast',.5),('throw',.5),('hit',.36),('stagger',.85)): job('d_'+c,'dwarf',c,d,loop=c=='block')
for c,d in(('attack1',1.3),('attack2',1.15),('attack3',1.3),('special1',1.25),('special2',1.7),('special3',1.0),('roar',1.7),('stagger',1.2),('death',1.6)): job('k_'+c,'haeuptling',c,d,loop=c in('special3','death'))
for c,d in(('throw',.72),('attack2',.8),('hit',.36),('death',1.5)): job('s_'+c,'wicht_speer',c,d,loop=c=='death')
json.dump(J,open('j2.json','w'))
