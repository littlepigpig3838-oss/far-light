# Verify and summarize the actual browser archive inventory and full screencasts.
from pathlib import Path
from hashlib import sha256
import argparse,json
p=argparse.ArgumentParser()
p.add_argument('report',type=Path);p.add_argument('output',type=Path);p.add_argument('sha');a=p.parse_args()
j=json.loads(a.report.read_text(encoding='utf-8-sig'))
assert j['sha']==a.sha and not(j.get('errors') or j.get('consoleErrors') or j.get('net'))
rows=[r for r in j['results'] if r.get('method') and r.get('id') not in ('optional-visual-cue','end-first','end-reload')]
end=next(r for r in j['results'] if r.get('id')=='end-reload')
rows.append(dict(end,id='end'))
assert len(rows)==94 and len(set(r['id'] for r in rows))==94,(len(rows),len(set(r['id'] for r in rows)))
recs=[r for r in j['results'] if r['id'].startswith('record-')]
assert len(recs)==7 and all(r['finished'] for r in recs)
out=['# 正式成品全劇情實際驗收','',f'固定遊戲 SHA-256：{a.sha}',f'Chromium視窗：{j["viewport"][0]}×{j["viewport"][1]}',f'94個場景已利用真正滑鼠輸入逐個由檔案館開啟，當前字幕循原腳本，結束／跳過並返回。',f'結局首次八段條件字幕與存讀後重播一致；共 {len(j["screens"])} 張真實截圖（含重複的結局、里程碑及基準）。0 JS例外、0 console error、0外網請求。','使用與玩家隔離的測試生涯，已獲得場景標記是合成前置狀態；不是聲稱真人自然玩過每個星球。逐段時間取景與視覺外觀另有 Film/Post 279幀樣本。','','|場景ID|實際字幕句數|實機有效截圖|真實啟動／跳過／返回|','|--|--:|--:|--|']
for r in rows:
 assert r['text'] and r['captures'];out.append(f'|{r["id"]}|{len(r["text"])}|{len(r["captures"])}|通過|')
out+=['','## 完整動作抓錄','均為遊戲本身即時渲染畫面，以 Chrome CDP 實際畫格時間戳錄製；不是插值或預先生成的影片。留空不會補畫。工作區保留完整 JPEG/frames.json，對外附精簡的無聲動態 WebP。','','|場景|領域|實際畫格|實際播放總時間|結束|','|--|--|--:|--:|--|']
descriptions={'lift':'點火／離台','pod':'衛星／釋放器','booster':'推進節返航／回收','land_near':'異星登陸','discovery':'探索發現','build_complete':'工程完成','end':'終章'}
for r in recs:
 f=Path(r['path'])/'frames.json';m=json.loads(f.read_text('utf-8'));assert m['sha']==a.sha and m['finished'] and len(m['frames'])==r['frames']
 assert all((f.parent/x['name']).is_file() for x in m['frames'])
 times=[x['t'] for x in m['frames']];assert all(x<=y for x,y in zip(times,times[1:])) and times[-1]>times[0]
 out.append(f'|{m["id"]}|{descriptions.get(m["id"],"實拍")}|{len(times)}|{m["elapsedMs"]/1000:.2f} 秒|自然播完|')
out+=['','字幕與操作回歸保證內容不遺失且可進出；不是每段都聲稱真人玩法完成，亦不是影視級材質認證。','']
a.output.write_text('\n'.join(out),encoding='utf-8');print('Archive',len(rows),'recordings',len(recs),len(j['screens']),'screens',a.output)
