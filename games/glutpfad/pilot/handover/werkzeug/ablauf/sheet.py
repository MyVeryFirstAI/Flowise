import sys
from PIL import Image
# sheet.py out cols scale files…
out,cols,sc=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]); fs=sys.argv[4:]
im=[Image.open(f).convert('RGB') for f in fs]; w,h=[int(x*sc) for x in im[0].size]
r=(len(im)+cols-1)//cols; S=Image.new('RGB',(w*cols,h*r))
for i,m in enumerate(im): S.paste(m.resize((w,h),Image.LANCZOS),((i%cols)*w,(i//cols)*h))
S.save(out)
