"""Package only the exact offline release tested by the multi-route QA harness.
Run from anywhere: python tools/package-qualified.py <summary.json> <full-suite.tap>
No user saves, temporary profiles, third-party binaries or old packages are included.
"""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256
import argparse, json, re
base=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('summary',type=Path)
p.add_argument('tap',type=Path)
args=p.parse_args()
game=base/'release'/'遠方有光.html'
digest=sha256(game.read_bytes()).hexdigest()
qa=json.loads(args.summary.read_text(encoding='utf-8-sig'))
if qa.get('sha')!=digest:
    raise SystemExit('Frozen browser QA hash does not match release HTML')
required=['01-earned-first-flight','02-earned-field','03-earned-rocket1','04-first-crash-and-retry','05-investigation-and-deadline','06-real-archived-save-upgrade','07-three-station-settlement','08-shortage-to-correct-supply','09-old-earned-save-migration','10-pacing-first-viewport','11-qualified-work-choice','12-lunar-field-real-pointer']
names=['新生涯首飛與回收','從親自賺得的資料走野外儀器分支','同一進度換探空火箭與傘降快進','漏備傘事故與修正重飛','實際選址與期限停表','歷史發行存檔在新版續玩','三站聚落、接駁與有限履約','缺糧警示定位、買糧與取消','舊版實飛進度遷移','小螢幕首屏捷徑不自動簽約','新科技的自選委託與存讀','月面車真實移動並以滑鼠完成雙點實測']
labels=dict(zip(required,names))
rows=qa['results']
if not set(required).issubset({r['label'] for r in rows}) or not all(r.get('passed') is True for r in rows):
    raise SystemExit('Frozen browser QA incomplete or failed')
tap=args.tap.read_text(encoding='utf-8-sig')
counts={k:int(v) for k,v in re.findall(r'^# (tests|pass|fail|skipped|cancelled|todo) (\d+)\s*$',tap,re.M)}
if not counts.get('tests') or counts.get('tests')!=counts.get('pass') or counts.get('fail')!=0 or re.search(r'^not ok\b',tap,re.M):
    raise SystemExit('Full test suite incomplete or failed')
paths=[game,base/'release'/'本版開始遊玩.txt',*[base/n for n in ('GAMEPLAY-TODO.md','GAMEPLAY-STATUS.md','GAMEPLAY-PACING-TODO.md','GAMEPLAY-ENGAGEMENT-REVIEW.md')]]
todo=paths[2].read_text(encoding='utf-8-sig')
pacing=paths[4].read_text(encoding='utf-8-sig')
paceflags=re.findall(r'^\s*\|\s*\[([ xX])\]\s*P\d+',pacing,re.M)
if len(paceflags)<7 or any(x.lower()!='x' for x in paceflags):
    raise SystemExit('Pacing acceptance checklist is incomplete')
checks=[len(re.findall(r'^\s*- \['+x+r'\]',todo,re.M|re.I)) for x in ('x',' ')]
report='\n'.join(['# 遠方有光｜發行驗收結果','',f'正式 HTML SHA-256：{digest}',f'未壓縮 HTML：{game.stat().st_size:,} bytes',f'全庫：{counts["pass"]}/{counts["tests"]} 通過；未通過 0。',f'原單：{checks[0]}/{sum(checks)} 勾選。未勾原因請見 GAMEPLAY-STATUS.md。',f'節奏單：{len(paceflags)}/{len(paceflags)}；逐項證據見 GAMEPLAY-PACING-TODO.md。','','以下是隔離瀏覽器在同一正式 HTML 的實際遊戲操作。前段從空白生涯出發；需要三站等場景以測試用存檔重現。秒數指該驗收腳本實際耗時，不代表真人遊玩時數。','',*[f'- {labels.get(r["label"],r["label"])}：通過（{r["elapsedSec"]} 秒）' for r in rows],'','不把遊戲年、並行測試或重開次數換算為 1／5／10／20 小時真人生涯，也不以通過測試保證沒有未發現的問題。',''])
if qa.get('attempts') or any(r.get('attempts') for r in rows):
    report+='\n同一版留有重跑紀錄。未通過的初次嘗試沒有刪除，原始資料與後續通過的結果分開。\n'
rp=base/'release'/'本版驗收結果.md'
rp.write_text(report,encoding='utf-8')
out=base/'release'/'遠方有光-燈塔計畫-完整驗收版.zip'
with ZipFile(out,'w',compression=ZIP_DEFLATED,compresslevel=8) as z:
    for f in [*paths,rp]:
        z.write(f,f.name)
with ZipFile(out) as z:
    if z.testzip() is not None or sha256(z.read(game.name)).hexdigest()!=digest:
        raise SystemExit('Archive verification failed')
print('html sha256',digest)
print('zip sha256',sha256(out.read_bytes()).hexdigest(), 'bytes',out.stat().st_size)
print('tests',counts,'browser routes',len(rows))
