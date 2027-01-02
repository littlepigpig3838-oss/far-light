import type {World} from '../sim/world.ts';import type {Vessel} from '../sim/vessel.ts';import type {Dig} from '../sim/extras.ts';import type {Career} from '../sim/career.ts';
import {isAuto} from '../sim/career.ts';
import {relicOptions,eligibleWork,workKind,worldFieldCue as chooseField,type EngagementState} from '../sim/engagement.ts';
type W=World&{engagement?:EngagementState};const esc=(s:string)=>s.replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';');
export function relicChoices(w:W,v:Vessel,q:Dig,digs:Dig[]){
 const o=relicOptions(w,v,q,digs),s=o.methods;
 return '<details open><summary>可選不同調查方式</summary><p>本物只需選一種完成：新發現可取完整知識，重複收藏仍留紀錄；兩點調查使用地質儀器和兩個位置，實物帶回型須安全返航才收。</p>'+
 s.map(m=>'<p><button data-k="'+({excavate:'Dig',survey:'EngageScan',retrieve:'EngageRecover'})[m.method]+'" '+(m.why?'disabled title="'+esc(m.why)+'"':'')+'>'+esc(m.name)+'</button> '+(m.method==='survey'&&o.prior?'已記第一點，移動 '+o.moved.toFixed(1)+'/12 m；':'')+(m.why?esc(m.why):'完成可驗收 '+m.gain+' 知識')+'</p>').join('')+'</details>';
}
export function workChooser(c:Career){
 const list=eligibleWork(c),active=c.jobs.filter(j=>!j.done&&!isAuto(j.k)),free=active.length<6,replace=active.filter(j=>!j.on),groups=[...new Set(list.map(j=>workKind(j.k)))];
 if(!list.length)return '<section><h3>主動挑選下一個方向</h3><p>尚無其他合格工作。仍可做目前自動目標及已接委託；等到新的科技或首次成果，這裡才會增加。</p></section>';
 return '<details data-engagement="works"><summary>挑下一個方向，不用等待換單（'+list.length+'個合格選擇）</summary><p>已接的工作不動，不預先完成、不發錢。只將真正可接的工作刊入既有六格，仍最多接三張。</p><label>刊入位置 <select id="engagementReplace" aria-label="取代尚未接受的委託">'+(free?'<option value="">使用現有空位</option>':'')+replace.map(j=>'<option value="'+esc(j.id)+'">替換未接：'+esc(j.name)+'</option>').join('')+'</select></label>'+
 groups.map(g=>'<details><summary>'+g+'</summary>'+list.filter(j=>workKind(j.k)===g).map(j=>'<article><b>'+esc(j.name)+'</b><p>'+esc(j.text)+'</p><p>原有委託：經費 '+j.fund+'、知識 '+Math.round(j.rp*((c.best['job:'+j.k]??0)>0?.5:1))+'；完成證據與原相同。</p><button data-h="chooseWork" data-v="'+esc(j.k)+'" '+(!free&&!replace.length?'disabled title="僅可替換未接委託"':'')+'>刊入工作板</button></article>').join('')+'</details>').join('')+'</details>';
}

import {BODY} from '../sim/bodies.ts';import {assignment} from '../sim/expedition.ts';
export function worldFieldCue(w:World,fleet:{name:string;v:Vessel}[]){
 const q=chooseField(w,fleet);if(!q)return '<p class="tip">目前沒有停在尚未完成考察天體的己方船。可以自由選下一個目標，或回到燈塔。</p>';
 const b=BODY[q.body],[title,how]=assignment(b);
 return '<section class="wide"><h3>先做眼前的新發現</h3><p><b>'+esc(q.name)+'</b> 已在 '+esc(b.name)+'；不用再從暖汐飛一趟。'+esc(title)+'：'+esc(how)+'。已實錄 '+Math.floor(q.progress)+'/'+q.target+' 有效秒（未完成）。</p><small>提醒的是現有船與實際考察要求，不代表當前裝備與位置已符合；回基地「天上的船」接手，可選改裝或另派船。既有成果和酬報不變。</small></section>';
}
