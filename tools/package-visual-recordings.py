# Separate compressed proof recordings from the playable single HTML release.
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
from hashlib import sha256
from PIL import Image
import argparse,json
p=argparse.ArgumentParser();p.add_argument('sha');p.add_argument('intro',type=Path);p.add_argument('archive',type=Path);p.add_argument('clips',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
proof=json.loads(a.archive.read_text('utf-8-sig'));assert proof['sha']==a.sha and not(proof['errors'] or proof['consoleErrors'] or proof['net'])
records=[r for r in proof['results'] if r['id'].startswith('record-')];assert len(records)==7 and all(r['finished'] for r in records)
intro=json.loads(a.intro.read_text('utf-8'));assert intro['sha']==a.sha and 24000<=intro['wallMs']<=35000
ids=['premiere']+[r['id'][7:] for r in records]
mans=[intro]+[json.loads((Path(r['path'])/'frames.json').read_text('utf-8')) for r in records]
info=['遠方有光｜電影視覺版實錄證據','',f'同一正式遊戲 SHA256：{a.sha}','八個無聲 WebP 以 Chrome 遊戲真實即時畫格及時間戳壓縮製作；並非預先渲染動畫、補幀或宣傳替代真遊戲。','原始資料中七段代表性檔案館均自然播至結束，首映也從前奏到片名完整呈現。受控合成後期生涯只解鎖場景，不代表已真人飛完所有流程。','可用一般支援動態WebP的瀏覽器開啟。這裡不含配樂錄音；真正開啟遊戲後仍有原創即時合成聲景與靜音控制。','為方便傳送，片段有尺寸與真畫格取樣壓縮，保留實際時間差，沒有生成新畫格。遊戲本身維持完整即時畫質。','']
with ZipFile(a.output,'w',ZIP_DEFLATED,compresslevel=6) as z:
 for id,m in zip(ids,mans):
  assert m['sha']==a.sha
  f=a.clips/(id+'.webp')
  with Image.open(f) as im:
   assert im.n_frames>5 and im.n_frames<=len(m['frames']);count=im.n_frames
   im.seek(count-1);im.load()
  info += [f'{id}.webp：原始{len(m["frames"])}畫格，壓縮{count}畫格，實際{m.get("elapsedMs",m.get("wallMs"))/1000:.3f}秒，sha256 {sha256(f.read_bytes()).hexdigest()}']
  z.write(f,f.name)
 z.writestr('實錄證據說明.txt','\n'.join(info))
with ZipFile(a.output) as z:assert z.testzip() is None
print(a.output,a.output.stat().st_size,sha256(a.output.read_bytes()).hexdigest(),len(ids),'clips')
