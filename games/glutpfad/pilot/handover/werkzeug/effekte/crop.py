import sys
from PIL import Image
o=[]
for s in sys.argv[2:]:
    f,x0,y0,x1,y1,k=s.split(':'); i=Image.open(f); i=i.crop(tuple(map(int,(x0,y0,x1,y1)))); k=float(k); o.append(i.resize((int(i.width*k),int(i.height*k)),3))
W=max(i.width for i in o); r=Image.new('RGB',(W,sum(i.height+4 for i in o))); y=0
for i in o: r.paste(i,(0,y)); y+=i.height+4
r.save(sys.argv[1],quality=90)
