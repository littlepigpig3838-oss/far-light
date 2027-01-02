# Select actual CDP screencast timestamps for human review, without interpolation.
from pathlib import Path
from PIL import Image,ImageOps,ImageDraw,ImageFont
import argparse,json
p=argparse.ArgumentParser();p.add_argument('archive',type=Path);p.add_argument('intro',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
r=json.loads(a.archive.read_text('utf8'));q=json.loads(a.intro.read_text('utf8'));assert r['sha']==q['sha']
manifests=[('premiere',a.intro,q)]
for v in r['results']:
 if not v['id'].startswith('record-'):continue
 f=Path(v['path'])/'frames.json';m=json.loads(f.read_text('utf8'));assert m['finished'] and m['sha']==q['sha'];manifests.append((m['id'],f,m))
assert len(manifests)==8
w,h,margin=510,320,18;row=h+60
canvas=Image.new('RGB',(w*3+margin*4,70+row*len(manifests)),'#08121D')
d=ImageDraw.Draw(canvas);font=ImageFont.load_default(size=20)
d.text((margin,20),'FAR LIGHT | Actual uninterrupted CDP recordings | SHA '+q['sha'][:12],font=font,fill='#E9E2D2')
for n,(id,f,m) in enumerate(manifests):
 frames=m['frames'];start=frames[0]['t'];end=frames[-1]['t'];y=66+n*row
 for i,pct in enumerate([.12,.50,.88]):
  x=margin+i*(w+margin);at=start+(end-start)*pct;frame=min(frames,key=lambda pic:abs(pic['t']-at))
  d.text((x,y),f'{id} | {frame["t"]-start:.2f}s',font=font,fill='#E7A553')
  with Image.open(f.parent/frame['name']) as im:
   shot=ImageOps.contain(im.convert('RGB'),(w,h));canvas.paste(shot,(x+(w-shot.width)//2,y+28+(h-shot.height)//2))
canvas.save(a.output,quality=92)
print(a.output,'24 actual timestamped frames')
