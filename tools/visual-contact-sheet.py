from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
import argparse,json
p=argparse.ArgumentParser();p.add_argument('before',type=Path);p.add_argument('after',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
def info(path):
 r=json.loads((path/'report.json').read_text(encoding='utf-8'));return r
b,c=info(a.before),info(a.after)
if (b['width'],b['height'])!=(c['width'],c['height']):raise SystemExit('viewport mismatch')
shots=[x for x in sorted(a.before.glob('*.png')) if (a.after/x.name).exists()]
if not shots:raise SystemExit('no comparable frames')
tw=760; th=round(tw*b['height']/b['width']); margin=22;label=40
im=Image.new('RGB',(tw*2+margin*3,(th+label+margin)*len(shots)+70),'#08121D')
d=ImageDraw.Draw(im)
font=ImageFont.load_default(size=20)
d.text((margin,18),f'BASELINE  {b["sha"][:12]}',font=font,fill='#E9E2D2')
d.text((tw+2*margin,18),f'VISUAL  {c["sha"][:12]}',font=font,fill='#E7A553')
for i,bp in enumerate(shots):
 y=60+i*(th+label+margin);cp=a.after/bp.name
 for x,f,r in [(margin,bp,b),(tw+2*margin,cp,c)]:
  source=Image.open(f).convert('RGB');thumb=ImageOps.contain(source,(tw,th));im.paste(thumb,(x+(tw-thumb.width)//2,y+label))
  d.text((x,y),f'{bp.stem}  {r["width"]}x{r["height"]}',font=font,fill='#E9E2D2')
im.save(a.output)
print(a.output,len(shots)*2,'frames')
