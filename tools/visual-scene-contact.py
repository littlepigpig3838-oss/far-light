# Pair unaltered actual Chrome frames with their version and scene label.
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
import argparse
p=argparse.ArgumentParser()
p.add_argument('output',type=Path)
p.add_argument('--labels',nargs=2,required=True)
p.add_argument('--scene',action='append',nargs=3,required=True,metavar=('SCENE','BEFORE','AFTER'))
a=p.parse_args();margin=22;w=760;h=475;label_height=40
im=Image.new('RGB',(2*w+3*margin,80+len(a.scene)*(h+label_height+margin)),'#08121D');d=ImageDraw.Draw(im)
font=ImageFont.load_default(size=20)
for i,txt in enumerate(a.labels):d.text((margin+i*(w+margin),20),txt,font=font,fill=['#E9E2D2','#E7A553'][i])
for n,(label,b,c) in enumerate(a.scene):
 y=60+n*(h+label_height+margin)
 for i,f in enumerate([b,c]):
  x=margin+i*(w+margin);source=Image.open(f).convert('RGB');shot=ImageOps.contain(source,(w,h));im.paste(shot,(x+(w-shot.width)//2,y+label_height+(h-shot.height)//2))
  d.text((x,y),f'{label} {source.width}x{source.height}',font=font,fill='#E9E2D2')
im.save(a.output,quality=90)
print(a.output,len(a.scene)*2,'original actual frames paired')
