# Make a silent animated WebP from actual screencast capture frames and timestamps.
# No interpolated/fabricated frames and no external music.
from pathlib import Path
from PIL import Image,ImageOps
import argparse,json
a=argparse.ArgumentParser();a.add_argument('manifest',type=Path);a.add_argument('output',type=Path);a.add_argument('--width',type=int,default=960);a.add_argument('--quality',type=int,default=75);a.add_argument('--stride',type=int,default=1);q=a.parse_args()
m=json.loads(q.manifest.read_text(encoding='utf-8'));original=m['frames'];assert len(original)>1 and q.stride>=1
frames=original[::q.stride]
if frames[-1]!=original[-1]:frames.append(original[-1])
assert all(y['t']>=x['t'] for x,y in zip(frames,frames[1:]))
imgs=[]
for x in frames:
 with Image.open(q.manifest.parent/x['name']) as source:
  im=source.convert('RGB')
  if im.width>q.width:im=ImageOps.contain(im,(q.width,round(im.height*q.width/im.width)),Image.Resampling.LANCZOS)
  imgs.append(im)
dur=[max(1,round((y['t']-x['t'])*1000)) for x,y in zip(frames,frames[1:])]
assert max(dur)<65535
dur.append(dur[-1])
imgs[0].save(q.output,save_all=True,append_images=imgs[1:],duration=dur,loop=0,quality=q.quality,method=3)
with Image.open(q.output) as check:
 count=check.n_frames;assert count>1 and count<=len(imgs)
 for idx in (0,count//2,count-1):check.seek(idx);check.load()
print(q.output,'raw frames',len(original),'selected',len(imgs),'encoded',count,'ms',sum(dur),'source',m['sha'])
