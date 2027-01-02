# QA contact sheet from an immutable capture report. No edits to screenshots.
import argparse,json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps
p=argparse.ArgumentParser();p.add_argument('report',type=Path);p.add_argument('out',type=Path);p.add_argument('--labels',default='');args=p.parse_args()
e=json.loads(args.report.read_text(encoding='utf-8-sig'));w,h=e['viewport'];shots=e['screens'];requested=set(args.labels.split(',')) if args.labels else None
if requested: shots=[x for x in shots if x['label'] in requested]
assert len(shots)>0
columns=3 if w>=h else 4;tw=520 if w>=h else 300;th=round(tw*h/w);gap=20;label=34
font=ImageFont.load_default(size=20);im=Image.new('RGB',((tw+gap)*columns+gap,90+(th+label+gap)*((len(shots)+columns-1)//columns)),'#08121D');draw=ImageDraw.Draw(im)
draw.text((gap,14),f'FAR LIGHT | Actual browser captures | {w}x{h}',font=font,fill='#E9E2D2');draw.text((gap,42),f'SHA256 {e["sha"]} | '+('fixture archive, not a continuous career' if e['syntheticArchive'] else 'fresh presentation'),font=font,fill='#E7A553')
for i,s in enumerate(shots):
 x=gap+(i%columns)*(tw+gap);y=80+(i//columns)*(th+label+gap);draw.text((x,y),s['label'],font=font,fill='#E9E2D2')
 arm=ImageOps.contain(Image.open(s['path']).convert('RGB'),(tw,th));im.paste(arm,(x+(tw-arm.width)//2,y+label))
im.save(args.out);print(args.out,len(shots))

