"""Summarize controlled renderer measurements, keeping exact version rather than pooling candidates."""
from pathlib import Path
import argparse,json,statistics,re
p=argparse.ArgumentParser();p.add_argument('--before',required=True);p.add_argument('--after',required=True);p.add_argument('--output',type=Path,required=True);p.add_argument('reports',type=Path,nargs='+');a=p.parse_args()
data={};gpus=set();notes=[];drawSamples={};boot={};heapSamples={}
def put(sha,size,name,rows,frames,quality='balanced'):
 if sha not in (a.before,a.after):return
 key=(size,quality,name,sha)
 normalized=[]
 for r in rows:
  normalized.append(dict(p50=float(r.get('p50',r.get('medianMs',0))),p95=float(r.get('p95',r.get('p95Ms',0))),over50=r.get('over50'),draw=r.get('drawCalls'),tris=r.get('trianglesApprox'),heap=r.get('heap',r.get('jsHeapBytes')),frames=int(r.get('frames',frames))))
 # Preserve the complete report; do not pool drafts or duplicates to manufacture three rounds.
 if key not in data or len(normalized)>len(data[key]):data[key]=normalized
 if normalized and all(r['draw'] is not None for r in normalized):drawSamples[key]=normalized
 if normalized and all(r['heap'] is not None for r in normalized):heapSamples[key]=statistics.median(r['heap'] for r in normalized)
for f in a.reports:
 j=json.loads(f.read_text(encoding='utf-8-sig'))
 if j.get('gpu'):gpus.add(str(j['gpu'].get('renderer',j['gpu']) if isinstance(j['gpu'],dict) else j['gpu']))
 if 'variants' in j:
  for v in j['variants'].values():
   for name,rows in v.get('scenes',{}).items():
    put(v.get('sha'),j['viewport'],'環境 '+name,rows['rows'],j.get('frames',0))
   if v.get('errors'):notes.append('環境 '+str(v.get('sha',''))[:8]+': '+str(v['errors'])[:150])
 elif 'samples' in j:
  size='x'.join(str(x) for x in j['viewport'][:2]);by={}
  if j.get('frameCount',0)>=180:boot[(size,'夜城開局及讀檔',j['sha'])]=[j.get('bootMs'),j.get('villageOpenMs'),j.get('parseMs')]
  for r in j['samples']:by.setdefault(r['name'],[]).append(r)
  for name,rows in by.items():put(j.get('sha'),size,'千人十站夜城 '+name,rows,j['frameCount'],j.get('quality','balanced'))
  if j.get('errors'):notes.append('千人夜城 '+str(j.get('sha',''))[:8]+' 有錯誤記錄')
 elif 'scenes' in j:
  size=str(j['width'])+'x'+str(j['height'])
  if j.get('quality')=='balanced':boot[(size,'遊戲首頁首畫',j['sha'])]=[j.get('startupMs'),None,None]
  for name,rows in j['scenes'].items():put(j.get('sha'),size,'實際遊戲 '+name,rows,j.get('frames',0),j.get('quality','balanced'))
  if j.get('errors') or j.get('offlineRequests'):notes.append('實際遊戲 '+str(j.get('sha',''))[:8]+' 有錯誤或外部請求記錄')
  if j.get('ascent'):notes.append(size+' '+str(j.get('sha',''))[:8]+': '+str(j['ascent']))
 elif 'results' in j and any(r.get('id')=='ending-perf' for r in j['results']):
  size='x'.join(map(str,j['viewport'][:2]))
  rows=[dict(r,frames=r.get('n',180)) for r in j['results'] if r.get('id')=='ending-perf']
  put(j.get('sha'),size,'結局 archive',rows,180,'balanced')
  if j.get('errors') or j.get('consoleErrors') or j.get('net'):notes.append('結局 '+str(j.get('sha',''))[:8]+' 有錯誤紀錄')
 elif 'rows' in j:
  size=str(j.get('viewport',j.get('size','')))
  if isinstance(j.get('viewport'),list):size='x'.join(map(str,j['viewport'][:2]))
  put(j.get('sha'),size,'結局 '+str(j.get('scene','end')),j['rows'],j.get('frames',180),j.get('quality','balanced'))
def med(rows,k='p95'):return statistics.median(x[k] for x in rows)
def rlist(rows,k='p95'):return '/'.join(f'{r[k]:.1f}' for r in rows)
def proven(rows):return len(rows)>=3 and all(x['frames']>=180 for x in rows)
keys=sorted(set(x[:3] for x in data));frameTotal=sum(r['frames'] for rows in data.values() for r in rows);out=['# 同設備視覺效能對照','',f'原版 {a.before}',f'新版 {a.after}',f'受控主樣本：{frameTotal:,} 幀（非補抽樣）',f'GPU：{"；".join(sorted(gpus))}','','180幀/3輪，每輪 P95 依序列出（毫秒）；比較閾值取25ms或原版三輪 P95 中位數×1.15之較寬者。單一尖峰另列，不能把平均值當每一輪均通過。draw/triangle為WebGL呼叫推算；heap為Chrome粗略 JS heap，不代表全顯存。','', '|解析度／畫質|場景|原 P95三輪|新 P95三輪|新 P50中位|新draw／tris|判定|','|--|--|--:|--:|--:|--:|--|'];flags=[]
for size,qual,name in keys:
 b=data.get((size,qual,name,a.before),[]);c=data.get((size,qual,name,a.after),[])
 if not c:continue
 d=med(c,'draw') if all(x['draw'] is not None for x in c) else None;t=med(c,'tris') if all(x['tris'] is not None for x in c) else None
 draw=f'{d:.0f} / {t/1e6:.3f}M' if d is not None and t is not None else '—'
 if qual=='balanced':
  if not proven(b) or not proven(c):note='未滿規定輪數'
  else:
   gate=max(25,med(b)*1.15)
   note=('三輪均達' if max(r['p95'] for r in c)<=gate else '中位達，個別長尾' if med(c)<=gate else '超過比較閾值')+f' (≤{gate:.1f})'
 else:
  gate=50 if qual=='cinema' else 33.34
  note=('達' if med(c)<=gate else '未達')+f' 中位P95 {gate:.1f}ms參考線' if proven(c) else '未滿規定輪數'
 flags.append((size,qual,name,note))
 out.append(f'|{size} / {qual}|{name}|{rlist(b) if b else "—"}|{rlist(c)}|{med(c,"p50"):.1f}|{draw}|{note}|')
out+=['','## 每場景長尾、P50 與 JS heap','長尾指每輪超過50ms的 frame interval 個數；heap 粗估為三輪中位數，JS heap 不是全顯存。無測量顯示 —。','','|解析度／畫質|場景|原／新 P50中位 (ms)|原／新 >50ms（3輪合計）|原／新 JS heap MB|','|--|--|--:|--:|--:|']
def fm(rows,k,fn,style):
 vals=[r[k] for r in rows if r[k] is not None]
 return format(fn(vals),style) if vals else '—'
for size,qual,name in keys:
 b=data.get((size,qual,name,a.before),[]);c=data.get((size,qual,name,a.after),[])
 if not c:continue
 p50=' / '.join(fm(r,'p50',statistics.median,'.1f') for r in (b,c))
 spikes=' / '.join(fm(r,'over50',lambda v:int(sum(v)),'d') for r in (b,c))
 heap=' / '.join(fm(r,'heap',lambda v:statistics.median(v)/1e6,'.0f') for r in (b,c))
 out.append(f'|{size} / {qual}|{name}|{p50}|{spikes}|{heap}|')
out+=['','## 千人夜城 draw/triangle 短／主抽樣','基準 draw/triangle 部分為近/中/遠各24幀另抽樣；新版若主樣本已量 render calls 則採主樣本，不用短抽樣取代180幀×3。','','|解析度|視角|原draw / tris|新draw / tris|原／新JS heap MB|','|--|--|--:|--:|--:|']
for size,qual,name in keys:
 if not name.startswith('千人十站夜城'):continue
 b=drawSamples.get((size,qual,name,a.before));c=drawSamples.get((size,qual,name,a.after))
 if b and c:
  out.append(f'|{size}|{name.removeprefix("千人十站夜城 ")}|{med(b,"draw"):.0f} / {med(b,"tris")/1e6:.3f}M|{med(c,"draw"):.0f} / {med(c,"tris")/1e6:.3f}M|{med(b,"heap")/1e6:.0f} / {med(c,"heap")/1e6:.0f}|')
out+=['','## 首畫／讀入','單位毫秒，隔離測試世界；含啟動頁、資產初始化、實際頁面動作。不是純磁碟讀取基準。','','|解析度|測試|原 首畫/城市開啟/解析|新 首畫/城市開啟/解析|','|--|--|--:|--:|']
for size,kind in sorted(set(x[:2] for x in boot)):
 b=boot.get((size,kind,a.before));c=boot.get((size,kind,a.after))
 fmt=lambda r:' / '.join('—' if v is None else str(round(v,2)) for v in r) if r else '—'
 out.append(f'|{size}|{kind}|{fmt(b)}|{fmt(c)}|')
out+=['','補充：VAB／基地／發射台的原版及新版以隔離實際生涯 UI 進入；地表與軌道使用標示合成場景，夜城使用明確千人十站測試存檔。原始數據不等同所有玩家硬體性能。']
if notes:out+=['','附加觀測或工具例外：',*[f'- {n}' for n in notes]]
a.output.write_text('\n'.join(out)+'\n',encoding='utf-8')
print('compared',len(flags),'scene/tier/size rows')
for row in flags:
 if '未' in row[-1] or '超' in row[-1]:print(row)
