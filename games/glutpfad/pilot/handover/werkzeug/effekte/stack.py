import sys
from PIL import Image
i=[Image.open(x) for x in sys.argv[2:]]; w=max(x.width for x in i); o=Image.new('RGB',(w,sum(x.height for x in i))); y=0
for x in i: o.paste(x,(0,y)); y+=x.height
o.save(sys.argv[1],quality=88)
