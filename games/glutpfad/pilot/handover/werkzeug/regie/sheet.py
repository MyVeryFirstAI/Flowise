import sys
from PIL import Image
out,cols,w,*fs=sys.argv[1:]
cols=int(cols);w=int(w);ims=[]
for f in fs:
    im=Image.open(f).convert('RGB'); ims.append(im.resize((w,round(im.height*w/im.width))))
h=max(i.height for i in ims);rows=-(-len(ims)//cols)
S=Image.new('RGB',(cols*w,rows*h))
for k,i in enumerate(ims): S.paste(i,(k%cols*w,k//cols*h))
S.save(out)
