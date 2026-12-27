import sys, json
from PIL import Image, ImageDraw
out, cols, crop, files = sys.argv[1], int(sys.argv[2]), json.loads(sys.argv[3]), sys.argv[4:]
ims = [Image.open(f).convert('RGB') for f in files]
if crop: w, h = ims[0].size; ims = [i.crop((int(crop[0]*w), int(crop[1]*h), int(crop[2]*w), int(crop[3]*h))) for i in ims]
w, h = ims[0].size; rows = -(-len(ims)//cols)
s = Image.new('RGB', (cols*w, rows*h))
for k, i in enumerate(ims):
    s.paste(i, (k % cols*w, k//cols*h)); ImageDraw.Draw(s).text((k % cols*w+4, k//cols*h+3), str(k), fill=(255,255,0))
if s.width > 1500: s = s.resize((1500, s.height*1500//s.width), 3)
s.save(out, quality=88)
