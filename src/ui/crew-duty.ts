import {BODY,DAY} from '../sim/bodies.ts';import type {World} from '../sim/world.ts';import type {Base} from '../sim/outpost.ts';
import {roles,minor} from '../sim/town.ts';import {JOBN} from '../sim/people.ts';
import {crewStatus,shipStay,stationDuty,type BackupTown,type FleetEntry} from '../sim/crew-duty.ts';
const esc=(s:unknown)=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const d=(n:number)=>Number.isFinite(n)?(Math.floor(10*n)/10).toString():'未測';
function backups(t:BackupTown,id:string){
 const available=t.cats.filter(a=>a.role>=0&&!minor(t,a)&&!a.locked),safe=esc(id);
 if(!available.length)return '';
 return '<details><summary>設定職務替補</summary><p>先在聚落開啟自動派工。只有已承諾的服務缺員時才換班；鎖定、上課、另一合約最後一位職員都不調動。</p>'+roles.map((role,i)=>'<label>'+role+' <select id="backup_'+safe+'_'+i+'"><option value="">不指定</option>'+available.map(a=>'<option value="'+a.id+'" '+(a.id===t.dutyBackups?.[i]?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select></label> <button data-h="yard" data-v="backup:'+safe+':'+i+'">儲存'+role+'替補</button><br>').join('')+'</details>';
}
export function crewDutyPage(w:World,fleet:FleetEntry[],now:number,light:(b:Base)=>number[]){
 const rows=crewStatus(w,fleet,now);
 const opening='<h3>第一次派遣：先選想帶回什麼</h3><p>保持無人｜不占床也不吃糧，不需買乘客票；用現有探測器做儀器觀測，不產生雙人現地校驗。</p><p>派兩人考察｜自有船不另買乘客票；整船採購、整備和補助依裝配間同一張圖報價，不是免費發射。帶兩席、一種便攜科學儀器、足量隨船口糧。外星地表停穩後做實驗，與組員交叉量測，每顆天體只有第一次能拿新知識。無連線時須保留資料帶回或恢復通訊。</p><p>常駐｜居民移民班次固定 12 萬銖，兩人同班預付往返合計 44 萬銖；這是居民接駁，不是具名太空人機票。常住兩人每日基本消耗 2 份，檢查新增床位、供水、穩定日糧與最差供電。無穩定供應時改短住，不把節食或未送達的物資算作產能。</p>';
 const headers=rows.map(({p,status})=>'<details><summary>'+esc(p.name)+' · '+JOBN[p.job]+' · '+esc(status)+'</summary><p>已回航 '+p.launches+' 趟；累計 '+d(p.days)+' 日。'+(p.trips.length?'最近：'+esc(p.trips.at(-1)!.ship)+'。':'尚無任務紀錄。')+(p.care?.map(q=>'第 '+d(q.at/DAY)+' 日 '+esc(q.cause)+'，至第 '+d(q.until/DAY)+' 日。').join('')??'')+'</p></details>').join('');
 const section=(b:Base)=>{const s=stationDuty(w,b,fleet,now,b.town?light(b):[]),t=b.town,report=s.room;
 const shipRows=s.ships.map(({name,v})=>{const q=shipStay(v,Math.max(2,v.crew),w,now),roster=(v.aboard??[]).slice(0,v.crew).map(id=>w.people.find(p=>p.id===id)?.name??id);return '<p><b>'+esc(name)+'</b> · '+v.seats+' 座，船員 '+v.crew+' 位'+(roster.length?'（'+roster.map(esc).join('、')+'）':'')+'。'+(q.kit?'已搭科學儀器':'缺科學儀器')+'。依 '+Math.max(2,v.crew)+' 人同船、現有 '+d(q.food)+' 份試算，正常 '+d(q.regular)+' 日／'+(q.med?'醫官緊急上限 '+d(q.emergency)+' 日':'未配置醫官，無延長')+'。'+(q.trip===null?'回程時長未測。':'返航估 '+q.trip+' 日；'+(q.deadline!==null&&q.deadline>=Math.floor(now/DAY)?'正常口糧下最晚約第 '+q.deadline+' 日開始接回。':'正常口糧已不敷估計回程。'))+(v.seats<2?'不是兩人返航船：座位不足。':q.margin<0?'此船估計返航速度增量不足，不能當作已備妥的回程船。':'返航速度增量帳面足夠；仍需實飛，未自動訂票。')+'</p>';}).join('');
 return '<details><summary>'+esc(b.name)+' · '+esc(BODY[b.body]?.name??b.body)+'</summary>'+ (shipRows||'<p>未連到可確認的飛船。缺返航座位、船上糧量與航程，不能報最晚接回日。</p>')+'<p>暖汐可派替班：'+(s.relief.map(esc).join('、')||'無')+'。人要真正抵達才開工。</p>'+(t&&report?'<p>正常常駐容量 '+report.support+'，扣除已住與預約可再收 '+report.remaining+' 位；限制：'+report.limits.join('、')+'。</p><p>站內居民 '+t.cats.length+'（幼年 '+s.young+'，成年待訓 '+s.untrained+'）。在地職業：'+s.residents.map((n,i)=>n?roles[i]+' '+n:'').filter(Boolean).join('、')+'。訪客 '+s.visitors+'；在途／候轉 '+s.transit+' 人另計。具名船員不佔居民工作位。</p><p>新派一人的效益：'+(s.vacancies.length?s.vacancies.map(q=>roles[q.role]+'：'+q.gain).join('；'):'目前沒有可用職缺')+'。</p>'+backups(t,b.id):'<p>本站尚無聚落職位。雙人現地校驗不要求先蓋城市。</p>')+'</details>';};
 return '<section class="wide mill">'+(w.first||w.bases.length?opening:'<h3>人員派遣</h3><p>首次外星登陸後可比較無人、短期考察及常駐。現在不需預先錄取或買票。</p>')+(w.first?'<p>首個登陸點：'+esc(BODY[w.first.body]?.name??w.first.body)+'。'+(!w.bases.length?'尚未立站，未取得返航船／現地糧量，暫不能給出最晚接回日。':'')+'</p>':'')+w.bases.map(section).join('')+'<details><summary>具名太空人名冊 · '+rows.length+' 位</summary>'+headers+'</details></section>';
}
