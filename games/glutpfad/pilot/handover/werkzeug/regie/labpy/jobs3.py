import json
J=[]
def job(name,who,clip,dur,**k):
    J.append(dict(name=name,who=who,n=2,every=round(dur+.4,3),draw=False,series=True,plan=[[0,'clip',clip,{'dur':dur}],[dur,'clip','idle',{'fade':.15}]],**k))
for w,L in {'human':[('attack1',.5),('attack2',.5),('attack3',.74),('heavy',1.0),('throw',.6)],'elf':[('attack1',.36)],'dwarf':[('attack1',.5),('attack2',.5),('attack3',.72),('heavy',1.0),('throw',.5)],'haeuptling':[('attack1',1.3),('attack2',1.15),('attack3',1.3),('special1',1.25)],'wicht_speer':[('throw',.72),('attack2',.8)],'wicht':[('attack1',.8),('attack2',.8)]}.items():
    for c,d in L: job(w+'.'+c,w,c,d)
for w,sp in {'human':(1.6,3.2,5.6),'elf':(1.6,3.2,5.8),'dwarf':(1.4,3,5.0),'halfling':(1.2,2.6,4.6),'villager_elder':(.8,1.6),'villager_eldress':(1.0,1.6),'villager_f':(1.2,1.6),'villager_m':(1.2,1.6),'wicht':(1.6,3.4),'wicht_speer':(1.4,3.2),'haeuptling':(1.4,2.6,6.5)}.items():
    for v in sp: J.append(dict(name=f'{w}.move{v}',who=w,n=2,every=3,draw=False,series=True,warm=1.2,plan=[[-1.2,'move',0,v]]))
    J.append(dict(name=f'{w}.stop',who=w,n=2,every=2.6,draw=False,series=True,warm=1.2,plan=[[-1.2,'move',0,sp[-1]],[.3,'move',0,0],[1.0,'spin',2.5],[1.6,'spin',0]]))
J.append(dict(name='elf.bow',who='elf',n=2,every=1.9,draw=False,series=True,plan=[[0,'clip','bow_draw',{'dur':.62}],[.62,'clip','bow_hold'],[1.3,'clip','bow_release',{'dur':.42}],[1.7,'clip','idle',{'fade':.15}]]))
J.append(dict(name='elf.bowwalk',who='elf',n=2,every=1.9,draw=False,series=True,plan=[[-.6,'move',1.2,1.8],[0,'clip','bow_draw',{'dur':.62}],[.62,'clip','bow_hold'],[1.3,'clip','bow_release',{'dur':.42}],[1.7,'clip','idle',{'fade':.15}]]))
json.dump(J,open('j3.json','w'))
