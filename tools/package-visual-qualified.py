# Freeze a separate cinematic edition without touching gameplay-baseline HTML/ZIP.
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import argparse,json,re
from hashlib import sha256
from shutil import copyfile
p=argparse.ArgumentParser()
p.add_argument('qa',type=Path);p.add_argument('tap',type=Path);p.add_argument('--evidence',type=Path,action='append',default=[]);p.add_argument('--visual-qa',type=Path,action='append',required=True);p.add_argument('--performance',type=Path,required=True);p.add_argument('--intro-manifest',type=Path,required=True)
a=p.parse_args();root=Path(__file__).resolve().parents[1];release=root/'release';game=release/'遠方有光.html';sha=sha256(game.read_bytes()).hexdigest()
baseline=release/'遠方有光-玩法驗收基準.html'
assert sha256(baseline.read_bytes()).hexdigest()=='155be81b08aa2a20852c440e2adde8d17e8969b371982393b0a0f8148cb81979','Baseline changed'
assert sha!='155be81b08aa2a20852c440e2adde8d17e8969b371982393b0a0f8148cb81979','Visual not built'
prior=release/'遠方有光-燈塔計畫-完整驗收版.zip'
assert sha256(prior.read_bytes()).hexdigest()=='1e9cc9365d9e98744900822d924370cc5d67af42c6f471f23fef12589885c7e3','Earlier release ZIP changed'
q=json.loads(a.qa.read_text(encoding='utf-8-sig'));tests=a.tap.read_text(encoding='utf-8-sig')
count={k:int(v) for k,v in re.findall(r'^# (tests|pass|fail|skipped|cancelled|todo) (\d+)\s*$',tests,re.M)}
assert count.get('tests',0)>=464 and count.get('tests')==count.get('pass') and count.get('fail')==0 and count.get('skipped')==0,'Full suite incomplete'
assert q.get('sha')==sha and len(q.get('results',[]))>=12 and all(x.get('passed') for x in q['results']),'Frozen UI qualification incomplete'
visualReports=[json.loads(f.read_text(encoding='utf-8-sig')) for f in a.visual_qa]
for r in visualReports:
 assert r.get('sha')==sha and not r.get('errors') and not r.get('consoleErrors') and not r.get('net'),'Visual UI report differs or contains errors'
 assert r.get('results'),'Visual UI report lacks results'
archive=next((r for r in visualReports if len(r['results'])>=94),None)
assert archive is not None,'Full cinematic archive report absent'
archiveIds={r['id'] for r in archive['results'] if r.get('method') and r['id'] not in ('optional-visual-cue','end-first','end-reload')}
assert len(archiveIds)==93 and any(r['id']=='end-reload' for r in archive['results']),'Not all 94 cinematic IDs passed'
recs=[r for r in archive['results'] if r['id'].startswith('record-')]
assert len(recs)==7 and all(r['finished'] for r in recs),'Incomplete representative actual clips'
intro=json.loads(a.intro_manifest.read_text(encoding='utf-8-sig'))
assert intro.get('sha')==sha and 24000<=intro.get('wallMs',0)<=35000 and len(intro.get('frames',[]))>5,'Actual intro recording was not final version'
perf=a.performance.read_text(encoding='utf-8-sig')
assert sha in perf and '受控主樣本' in perf,'Performance report not final hash'
frames=int(re.search(r'受控主樣本：(\d[\d,]*)',perf).group(1).replace(',',''))
assert frames>=33480,'Controlled comparison samples incomplete'

visual=root/'GAMEPLAY-VISUAL-TODO.md';s=visual.read_text(encoding='utf-8')
done=len(re.findall(r'^- \[x\] \*\*VIS-',s,re.M|re.I));left=len(re.findall(r'^- \[ \] \*\*VIS-',s,re.M))
assert done+left==41
readme=release/'電影版開始遊玩.txt'
readme.write_text('遠方有光｜電影視覺版\n解壓後用 Chrome 或 Edge 開啟「遠方有光.html」，不需安裝或連網。首次開場可隨時跳過，仍可立即選生涯／自由。首頁、基地和暫停畫面有畫質與減少動態。\n\n保留舊檔：請先備份既有存檔；若沿用同一瀏覽器設定檔、原遊戲 HTML 路徑，可讀舊資料。這個 ZIP 不含私人進度。\n\n真玩法、裝備、資源結算與原回收規則保留。新里程碑影像只從實際結果解鎖，回基地可選擇觀看。原五項真人長期驗收限制與視覺清單詳見各索引。\n',encoding='utf-8')
result=release/'電影版驗收結果.md'
result.write_text('\n'.join(['# 遠方有光｜電影版驗收結果','',f'HTML SHA-256: {sha}',f'HTML: {game.stat().st_size:,} bytes',f'全部回歸：{count["pass"]}/{count["tests"]}（未通過、略過均0）',f'同一固定版瀏覽器路徑：{len(q["results"])}/{len(q["results"])}',f'實際首映錄製：{intro["wallMs"]/1000:.3f} 秒、{len(intro["frames"])} 實際影格',f'正式驗收影片／觸控報告：{len(visualReports)} 組，全部同一 SHA、無例外/外網',f'同一成品的劇情檔案館：94/94，代表性完整動作7/7，真實截圖{len(archive["screens"])}張',f'同設備原新比較：{frames:,}個受控主樣本影格（詳效能報告）',f'視覺驗收清單：{done}/41，剩 {left} 格依原文字要求保留。','',*[f'- {x["label"]}：通過（{x["elapsedSec"]}秒）' for x in q['results']],'','具體畫面、效能與未驗範圍見 GAMEPLAY-VISUAL-STATUS.md。程序化風格化即時 3D，不冒稱照片級商業大片。隔離測試存檔與快轉不能作真人長小時的證明。','']),encoding='utf-8')
film=release/'遠方有光-電影視覺版.html'
copyfile(game,film);assert sha256(film.read_bytes()).hexdigest()==sha
zipname=release/'遠方有光-燈塔計畫-電影視覺版.zip'
sources=[game,readme,result,visual,root/'GAMEPLAY-VISUAL-STATUS.md',root/'GAMEPLAY-TODO.md',root/'GAMEPLAY-STATUS.md',root/'GAMEPLAY-PACING-TODO.md',root/'GAMEPLAY-ENGAGEMENT-REVIEW.md']
with ZipFile(zipname,'w',ZIP_DEFLATED,compresslevel=8) as z:
 for x in sources:z.write(x,x.name)
 for f in a.evidence:
  if f.suffix.lower() not in ('.jpg','.png','.webp','.md','.json'):raise SystemExit('Invalid evidence file')
  z.write(f,'畫面驗收/'+f.name)
with ZipFile(zipname) as z:assert z.testzip() is None and sha256(z.read(game.name)).hexdigest()==sha
print('HTML SHA256',sha,'bytes',film.stat().st_size);print('ZIP SHA256',sha256(zipname.read_bytes()).hexdigest(),'bytes',zipname.stat().st_size);print('visual checks',done,left,'unit',count,'UI',len(q['results']))
