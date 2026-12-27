import sys,glob
from PIL import Image
o,c,sc=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]);f=sys.argv[4:]
im=[Image.open(x).convert('RGB') for x in f];w,h=[int(v*sc) for v in im[0].size]
O=Image.new('RGB',(w*c,h*((len(f)+c-1)//c)))
for i,x in enumerate(im):O.paste(x.resize((w,h)),((i%c)*w,(i//c)*h))
O.save(o)
