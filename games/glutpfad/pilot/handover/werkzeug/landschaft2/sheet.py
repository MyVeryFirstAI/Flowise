import sys
from PIL import Image, ImageDraw
S='SCRATCH/k1/landschaft2/out/'
out=sys.argv[1]; cols=int(sys.argv[2]); names=sys.argv[3:]
ims=[Image.open(S+n+'.png').convert('RGB') for n in names]
w,h=ims[0].size; rows=-(-len(ims)//cols)
o=Image.new('RGB',(w*cols,h*rows))
for i,(n,im) in enumerate(zip(names,ims)):
    o.paste(im.resize((w,h)),(i%cols*w,i//cols*h)); ImageDraw.Draw(o).text((i%cols*w+6,i//cols*h+4),n,fill=(255,255,0))
o.save(S+out+'.jpg',quality=90)
