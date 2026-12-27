import sys
from PIL import Image,ImageDraw
a,o,W,H,c,name,*n=sys.argv[1:];W,H,c=int(W),int(H),int(c);im=Image.open(a).convert('RGB');d=ImageDraw.Draw(im)
for i,t in enumerate(n): d.text(((i%c)*W+3,(i//c)*H+2),(name+' ' if i==0 else '')+t,fill=(255,255,0),stroke_width=1,stroke_fill=(0,0,0))
im.save(o)
