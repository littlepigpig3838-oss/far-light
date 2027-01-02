import type {Base} from '../sim/outpost.ts';import type {Vessel} from '../sim/vessel.ts';
import {DAY} from '../sim/bodies.ts';
import {soundingMode,soundingModes,soundingCharge,soundingGear,soundingStart,soundingQuote,soundingRequest,soundingAbort,retrieveSurfaceSample,type Sounding} from '../sim/sounding.ts';
type B=Base&{sounding?:Sounding};
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
/** Cross-section is a schematic tied to the physically confirmed probe depth.
 * Dashes indicate target and duration remaining, never an early recovered sample. */
export function soundingDiagram(s:Sounding,t:number){
 const f=soundingModes[s.mode],ocean=s.mode==='ocean',y=(h:number)=>30+122*Math.max(0,Math.min(f.max,h))/f.max,at=y(s.depth),go=s.pending?y(s.pending.depth):at,
 need=y(f.need),name=ocean?'液層':'玄冰洞壁',tag=s.pending?'執行中：目標 '+s.pending.depth+' m':s.sample?'攜樣，尚未交接':s.results.length?'已有實收紀錄':'等待指令';
 const remaining=s.pending?Math.max(0,(s.pending.due-t)/DAY*24):0;
 return `<figure style="margin:8px 0;max-width:480px"><svg viewBox="0 0 360 174" role="img" aria-label="${esc('探頭剖面示意，已確認 '+s.depth+' 公尺；'+tag)}" style="width:100%;display:block;border:1px solid #416071;border-radius:6px">
 <rect width="360" height="174" fill="#08121D"/><rect x="14" y="30" width="190" height="124" rx="4" fill="${ocean?'#284c64':'#354958'}"/><rect x="14" y="72" width="190" height="82" fill="#0c1824" opacity=".22"/><rect x="14" y="115" width="190" height="39" fill="#0c1824" opacity=".38"/>
 ${ocean?'<path d="M14 49 Q32 45 50 49 T86 49 T122 49 T158 49 T194 49 M14 93 Q36 89 58 93 T102 93 T146 93 T190 93" stroke="#7796a5" stroke-opacity=".4" fill="none"/>':'<path d="M14 30 L62 30 54 50 71 68 57 89 75 112 52 154 14 154ZM204 30 L164 30 170 54 155 79 177 98 161 126 184 154 204 154Z" fill="#263745" stroke="#788794" stroke-width="1"/>'}
 <path d="M14 30H204 M103 30V12 M84 31L103 12 122 31" stroke="#b7c7ce" fill="none" stroke-width="2"/><circle cx="103" cy="13" r="5" fill="#E7A553" stroke="#E9E2D2"/>
 <path d="M16 ${need}H203" stroke="#E7A553" stroke-dasharray="3 4"/><text x="210" y="${need+3}" fill="#E7A553" font-size="10">${name} ${f.need}m</text>
 ${s.pending&&go!==at?`<path d="M103 ${at}V${go}" stroke="#E7A553" stroke-width="1.5" stroke-dasharray="4 4"/><circle cx="103" cy="${go}" r="6" stroke="#E7A553" stroke-dasharray="2 2" fill="none"/>`:''}
 <path d="M103 17V${at}" stroke="#E9E2D2" stroke-width="1.5"/>
 <g transform="translate(103 ${at})"><rect x="-9" y="-5" width="18" height="12" rx="4" fill="#d6dbd3" stroke="#203748" stroke-width="1.5"/><circle cx="0" cy="1" r="3" fill="${s.sample?'#E7A553':'#203748'}"/><path d="M-15 7h30" stroke="#b5cdd2"/></g>
 <g fill="#E9E2D2" font-size="10"><text x="212" y="23">地表 0m</text><text x="212" y="151">纜長 ${f.max}m</text><text x="212" y="53">已確認 ${s.depth}m</text></g></svg><figcaption style="color:#b7c7ce;font-size:.85em">剖面示意 · ${esc(tag)}${s.pending?' · 尚需 '+remaining.toFixed(2)+' 遊戲時':''} · 實收 ${s.results.length} 件（不提前計入）。</figcaption></figure>`;
}
export function soundingPanel(b:B,M:Vessel[],t:number){
 const mode=soundingMode(b);if(!mode)return '';const f=soundingModes[mode],s=b.sounding,id=esc(b.id),btn=(a:string,n:string,why='')=>'<button data-h="yard" data-v="'+a+':'+id+':" '+(why?'disabled title="'+esc(why)+'"':'')+'>'+n+'</button>'+(why?' <small>'+esc(why)+'</small>':'');
 const ops=(['lower','scan','raise','recover'] as const).map(k=>{const q=soundingQuote(b,M,k,t);return '<p>'+btn('sound'+k,{lower:'下放一段',scan:'採取深層樣品',raise:'回升一段',recover:'回收至地面'}[k],q.why)+' 預計深度 '+q.depth+' m、耗電 '+Math.round(q.energy)+'、'+((q.due-t)/DAY*24).toFixed(2)+' 遊戲時'+(q.manual?'（有人手搖）':'')+'</p>'}).join('');
 return '<details><summary>'+f.name+'實際探索</summary><p>'+f.desc+' 最高安全纜長 '+f.max+' m。本站接入儀器 '+(soundingGear(b,M)?'可用':'不足')+'；共享儲電 '+Math.round(soundingCharge(M))+'。</p>'+
 (!s?'<p>架設需金／合／電 '+f.cost.join('／')+' kg。'+btn('soundstart','購置支架與探頭')+'</p>':'<p>探頭位置：'+s.depth+' / '+f.max+' m。 '+(s.sample?'已取深層實物，未交接：'+esc(s.sample):'探頭未攜新樣本')+'。'+(s.results.length?'已實際回收：'+s.results.map(esc).join('、'):'')+'</p>'+soundingDiagram(s,t)+
  (s.pending?'<p>作業執行中：'+s.pending.kind+'，剩 '+Math.max(0,(s.pending.due-t)/DAY*24).toFixed(2)+' 遊戲小時。'+btn('soundabort','停止作業（不退電）')+'。</p><p><button data-h="yard" data-v="industryWait:1">推進遊戲時間一天</button>，或照一般操作等待；先確認其他飛船安全。</p>':ops+(s.sample&&s.depth===0?btn('soundretrieve','交接已回地表樣本'):''))+
  '<p>最近紀錄：'+s.log.slice(-5).map(([d,x])=>'第 '+(d/DAY).toFixed(2)+' 日 '+esc(x)).join('；')+'</p>')+'</details>'
}
export function soundingAction(b:B,M:Vessel[],action:string,t:number){if(action==='soundstart')return soundingStart(b,M,t);if(action==='soundabort')return soundingAbort(b,t);if(action==='soundretrieve')return retrieveSurfaceSample(b,M,t);const k=action.slice(5);return ['lower','scan','raise','recover'].includes(k)?soundingRequest(b,M,k as 'lower'|'scan'|'raise'|'recover',t):'未知探頭操作'}

