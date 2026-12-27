#!/bin/bash
# view.sh in.jpg out.jpg cols rows idx,idx.. x0 y0 x1 y1 (fractions of a cell) scale
SCRATCH/pilot/venv/bin/python -I -B - "$@" <<'PY'
import sys
from PIL import Image
a=sys.argv[1:]; im=Image.open(a[0]); c,r=int(a[2]),int(a[3]); w,h=im.width//c,im.height//r; x0,y0,x1,y1=[float(v) for v in a[5:9]]; s=float(a[9]) if len(a)>9 else 1; k=int(a[10]) if len(a)>10 else 2
t=[im.crop((int((i%c+x0)*w),int((i//c+y0)*h),int((i%c+x1)*w),int((i//c+y1)*h))) for i in map(int,a[4].split(','))]
t=[x.resize((int(x.width*s),int(x.height*s)),3) for x in t]; W,H=t[0].size; o=Image.new('RGB',(k*W,-(-len(t)//k)*H))
for i,x in enumerate(t): o.paste(x,(i%k*W,i//k*H))
o.save(a[1],quality=88)
PY
