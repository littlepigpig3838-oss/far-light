import {surveyedIce,deploySurfaceMelter,recoverMelter} from '../sim/icecamp.ts';
import type {ask as dialog,Choice} from './ask.ts';
import {BODY} from '../sim/bodies.ts';
import type {Vessel} from '../sim/vessel.ts';import type {World} from '../sim/world.ts';
import {memberOf,reachTo,LINK,fuelIn,fuelRoom,type Base} from '../sim/outpost.ts';
import {packs,spareJobs,replaceFieldPart,stationStock,loadFromStation,type PackageId} from '../sim/payload.ts';
import {packingPlan,openOrder,assignedOrder,departureWarnings,fuelPolicy,fuelQuote,setFuelPolicy,fillFromStation,dispatchRecovery,cancelRecovery} from '../sim/equipment-plan.ts';
type Desk={w:World;v:Vessel;base:Base|null;ships:Vessel[];now:number;online:boolean;ask:typeof dialog;save:()=>void;notify:(t:string)=>void;refueled?:(kg:number)=>void;afterRefit?:()=>void;close?:()=>void};
const esc=(s:string)=>s.replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';');
const num=(n:number)=>Math.round(n).toLocaleString('zh-TW');
export function equipmentDesk(c:Desk){const {v,w,base:b}=c,o=assignedOrder(w,v);
 const site=o?(o.site?w.bases.find(x=>x.id===o.site)??null:b&&b.body===o.body?b:null):b;
 const plan=packingPlan(v,site,c.ships),p=fuelPolicy(v),f=b?fuelQuote(b,c.ships,v):null;
 const atSite=!!b&&!b.air&&v.phase==='landed'&&reachTo(b,v)<=LINK;
 const sel=(x:string)=>esc(x);
 const head=o?'工程 #'+o.id+' · '+sel(BODY[o.body]?.name??o.body)+(site?' · '+sel(site.name):' · 待首次交貨定位'):'尚未指派工程；可保留同一編號分班送達。';
 const bits=(o?Object.entries(o.delivered):[]).map(([k,n])=>sel(packs[k as PackageId]?.name??k)+' × '+n).join('、');
 const opts:Choice[]=[{id:'assign',t:o?'選擇／沿用工程編號':'建立燃料站工程'}];
 opts.push({id:'policy',t:'設定本船燃料底線'});if(atSite&&b&&memberOf(b,v))opts.push({id:'load',t:'從本站倉庫裝船（不另收費）'});
 if(b&&atSite&&memberOf(b,v))opts.push({id:'refit',t:'外站工位：檢查／更換飛行備品'});
 if(b&&f&&atSite&&f.gap>.01&&f.source>0)opts.push({id:'localFill',t:'只用站內成品油補到指定量'});
 if(b&&!b.air&&v.phase==='landed'&&reachTo(b,v)>LINK&&!b.pickup)opts.push({id:'send',t:c.online?'派車到本船接貨':'保留待連線派車指令'});
 if(b?.pickup&&!b.pickup.cargo.length)opts.push({id:'cancel',t:'取消未取貨指令'});
 if(b&&atSite&&memberOf(b,v)){if(b.town?.surfaceMelter)opts.push({id:'reclaim',t:'回收表層融冰器'});else if(b.fieldTools?.melter)opts.push({id:'deploy',t:'部署露冰融水裝置'});}
 opts.push({id:'no',t:'關閉'});
 const warnings=b&&memberOf(b,v)?departureWarnings(b,c.ships,v):[];
 const pos=(id:string,label:string,inner:string)=>'<details id="'+id+'"><summary>'+label+'</summary>'+inner+'</details>';
 const row=(a:string,z:string)=>'<p>'+a+'：'+z+'</p>';
 const body='<p>'+head+'</p><p>以「建成一座油站」倒推；已到站的套件仍須選址施工。飛船離開時借用設備會一併離站。缺件不封鎖發射。</p>'+
 '<p><strong>'+(plan.ready?'設備齊備（仍需部署、通電與供水）':'尚有缺件')+'</strong></p>'+
 plan.rows.map(r=>row(sel(r.name),'船上 '+r.onboard+'、共享 '+r.shared+'、當地 '+r.local+'、缺 '+r.missing)).join('')+
 pos('field-bays','貨櫃通道與部署',plan.podReports.map(h=>row('櫃 '+(h.id+1),num(h.kg)+' kg／'+h.m3.toFixed(2)+' m³，'+h.direction+'，艙口 '+h.door.toFixed(2)+' m，外廓估計 '+h.width.toFixed(2)+' m')).join('')+
 row('橫向重心偏移',plan.cg.toFixed(2)+' m')+row('可用電池／裝機峰值發電',num(plan.charge)+'／'+plan.power.toFixed(2))+plan.issues.map(s=>'<p class="warn">'+sel(s)+'</p>').join(''))+
 (b?.town?.surfaceMelter?row('表層融冰器','耗電 1，同一露冰點每日最多 100 kg 直接灌溉；不能用於煉油。'):b&&atSite?row('表層露冰點',surveyedIce(w,b)?'實地已確認，可卸下融冰器。':'需在 150 公尺內實際測量確認。'):'')+
 (o?row('累計實際交貨',o.legs+' 批；'+(bits||'尚未交貨')):'')+
 pos('field-fuel','本船燃料、缺口與可外售量',row('現油／液體槽容量',num(fuelIn(v))+'／'+num(fuelIn(v)+fuelRoom(v))+' kg')+row('指定返航／另留任務',num(p.home)+'／'+num(p.next)+' kg')+row('可外供',num(Math.max(0,fuelIn(v)-p.home-p.next))+' kg')+
 (f?row('本站本次可供／別艘可分享',num(f.source)+'／'+num(f.donors)+' kg'):'')+
 (f?.gap?row('尚缺',num(f.gap)+' kg；可等煉油、下調非必要任務用量，或另派補給／救援。'):'')+(f?.oversize?row('超過本船容量',num(f.oversize)+' kg，請調整任務或改用其他船。'):'')+'<p>本站只灌普通液體槽；不補固態藥柱、單推進劑或電池。</p>')+
 (warnings.length?pos('field-depart','若本船離站',warnings.map(s=>'<p>'+sel(s)+'</p>').join('')+'<p>可先卸貨、調油或另接設備再起飛。</p>'):'')+
 (b?.pickup||b?.pickupNote?row('地面接貨',sel(b.pickupNote??'')+(b.pickup?' · '+num(b.pickup.distance)+' m · 剩 '+num(Math.max(0,b.pickup.due-c.now))+' 遊戲秒':'')):'');
 c.ask('野外工程手冊',body,opts,id=>{
  const done=(s:string)=>{c.save();c.notify(s);equipmentDesk(c);};
  if(id==='no'){c.close?.();return;}
  if(id==='assign'){
   const bodies=Object.values(BODY).filter(a=>!a.home&&!a.gas&&a.id!=='sun'),sites=w.bases.filter(x=>!x.air);
   const choices:Choice[]=[...sites.map(x=>({id:'site:'+x.id,t:'本站工程：'+x.name})),...bodies.map(a=>({id:'body:'+a.id,t:'首座工地：'+a.name})),{id:'no',t:'返回'}];
   return c.ask('選擇工地','<p>同一地面站的後續班次沿用同一編號。沒有站時先選天體，第一次實際交貨才確定其工地位置。</p>',choices,id=>{
    const site=sites.find(x=>'site:'+x.id===id),a=bodies.find(x=>'body:'+x.id===id);
    if(!site&&!a)return equipmentDesk(c);const o=openOrder(w,v,site??null,site?.body??a!.id);done('已指派工程 #'+o.id);
   });
  }
  if(id==='deploy'&&b)return done(deploySurfaceMelter(w,b)||'露冰點已占用，供電後可試種');if(id==='reclaim'&&b)return done(recoverMelter(w,b)?'已停機，設備完整返還地面倉':'沒有可回收裝置');
  if(id==='refit'&&b){const jobs=spareJobs(v,b),scrap=Object.entries(b.retiredParts??{}).map(([k,n])=>sel(packs[k as PackageId].name)+' × '+n).join('、');return c.ask('外站飛行零件工位','<p>只換本船有相容安裝位的故障件。每次扣一份同型母港備品；先用本船已開貨櫃，再用本站實際卸下的備件。</p><p>'+(jobs.length?'請選擇物理安裝位：':'本船沒有可更換的損壞件。')+'</p>'+(scrap?'<p>已拆舊件，不可當新件：'+scrap+'</p>':''),[...jobs.map(j=>({id:String(j.id),t:j.name+' #'+j.id+' · 船上 '+j.carried+'／地面 '+j.station})),{id:'no',t:'返回'}],pick=>{if(pick==='no')return equipmentDesk(c);const error=replaceFieldPart(b,v,Number(pick));if(!error)c.afterRefit?.();return done(error||'已換妥一件；相同型號才能繼續換下一處');});}
 if(id==='load'&&b){const items=(Object.keys(packs) as PackageId[]).filter(k=>stationStock(b,k)>=1);
   return c.ask('從本站倉庫裝船','<p>只列地面實存的整包。原料每包為 400／100／50 kg，糧食每包 20 份。裝船後從本站扣除，下一站必須實際著陸才能卸下。</p>'+(!items.length?'<p>本站目前沒有可分裝的貨物。</p>':''),[...items.map(k=>({id:k,t:packs[k].name+' · 可裝 '+stationStock(b,k)+' 包'})),{id:'no',t:'返回'}],which=>{
    if(which==='no')return equipmentDesk(c);return done(loadFromStation(v,b,which)||'已從地面庫存裝船，不重收購置費');});
  }
  if(id==='policy')return c.ask('本船最低用油','<label>必留返航油（kg）<input type="number" min="0" max="1000000000" step="1" data-home value="'+p.home+'"></label><label>另留下次任務（kg）<input type="number" min="0" max="1000000000" step="1" data-next value="'+p.next+'"></label><p>兩筆獨立預留，差額才准外供。已對接時顯示各艙段總額；重新設定會把新的總額指定給目前的主控艙，舊艙段額度一併取代。這不是禁止手動起飛的限制。</p>',[{id:'apply',t:'記在本船',cls:'green'},{id:'no',t:'返回'}],(id,el)=>{
   if(id==='apply'){const h=el.querySelector<HTMLInputElement>('[data-home]')?.valueAsNumber??NaN,n=el.querySelector<HTMLInputElement>('[data-next]')?.valueAsNumber??NaN;
    if(setFuelPolicy(v,h,n))return done('油量底線已保存');c.notify('請填寫有效的非負數量');}equipmentDesk(c);
  });
  if(id==='localFill'&&b&&f){const n=fillFromStation(b,c.ships,v,f.gap,true);if(n>0){v.feats.add('outpostOil');v.feats.add('groundOil:'+v.body.id);c.refueled?.(n);}return done('本站實際加注 '+num(n)+' kg');}
  if(id==='send'&&b){const error=dispatchRecovery(b,v,c.ships,c.now,c.online,o?.id);return done(error||b.pickupNote||'車隊已接單');}
  if(id==='cancel'&&b)return done(cancelRecovery(b,c.ships)?'已取消未取貨指令':'車上有實貨，不能直接取消');c.close?.();
 });
}
