/** Narrow flight deck: relocate the actual panels; do not clone controls or their state. */
export const HUD_PAGES = [
 {key:'flight',label:'飛行',ids:[]},
 {key:'instruments',label:'儀表',ids:['time','orb','orbp','man','aid']},
 {key:'actions',label:'操作',ids:['acts','planb','evab','mapbar','stack']},
 {key:'fleet',label:'船隊',ids:['fleet','mate']}
] as const;
export function installNarrowHud(){
 const hud=document.querySelector<HTMLElement>('#hud');if(!hud||document.getElementById('compactFlightNav'))return;
 const style=document.createElement('style');
 style.textContent=`
 #compactFlightNav,#compactFlightTray{display:none}
 @media(max-width:740px),(max-height:540px) and (max-width:960px){
 #hud #compactFlightNav{position:fixed;display:flex;justify-content:center;gap:3px;top:68px;left:50%;transform:translateX(-50%);padding:2px;max-width:100vw;z-index:3;background:#171b1d;border-radius:4px}
 #compactFlightNav button{min-height:29px;padding:2px 9px;white-space:nowrap;font-size:13px}#compactFlightNav button[aria-pressed=true]{color:var(--warm);border-color:var(--warm)}
 #hud #compactFlightTray:not([hidden]){display:block;position:fixed;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;inset:104px 6px auto auto;max-height:calc(100dvh - 116px);width:min(350px,calc(100vw - 12px));padding:6px;z-index:4;background:#15191bf5;pointer-events:auto}
 #compactFlightTray section[hidden],#hud #compactFlightTray[hidden]{display:none!important}#compactFlightTray section>div,#compactFlightTray section>button{position:static!important;transform:none!important;zoom:1!important;inset:auto!important;width:100%;max-width:100%!important;box-sizing:border-box;margin:0 0 4px;max-height:none}
 #compactFlightTray section{min-width:0}#compactFlightTray #fleet,#compactFlightTray #aidb,#compactFlightTray #fleet .mv{max-height:45dvh;overflow:auto}#compactFlightTray #stages{max-height:32dvh;overflow:auto}#compactFlightTray #mapbar{flex-wrap:wrap}
 #hud #alti{left:6px;transform:none;top:4px;zoom:.78;max-width:calc(100vw - 116px)}#hud #bar{left:auto;right:4px;top:6px;zoom:.85}
 body #hud #nav,body.map #hud #nav{bottom:4px;left:50%;transform:translateX(-50%) scale(.48);zoom:1}#hud #chst{bottom:126px}#hud #hint{top:110px;left:50%;transform:translateX(-50%);width:calc(100vw - 22px);max-width:425px;min-width:0;box-sizing:border-box;max-height:calc(100dvh - 255px);overflow:auto}
 body:has(#compactFlightTray:not([hidden])) #hint{visibility:hidden}body #hud #warn{top:auto;bottom:130px;max-width:calc(100vw - 12px);z-index:5}#hud #toast{top:auto;bottom:165px;max-width:calc(100vw - 12px);pointer-events:none}body #hud #approach{left:4px;right:auto;top:auto;bottom:4px;transform:none;max-width:calc((100vw - 158px)/2);max-height:104px;overflow:auto;font-size:11px}
 body #faces{right:2px;bottom:2px;max-width:calc((100vw - 158px)/2);overflow:auto}#faces .face{display:none}body #tut[data-at=fly]{top:auto;bottom:2px;left:2px;max-width:calc((100vw - 135px)/2);padding:4px;flex-wrap:wrap;font-size:11px}#tut[data-at=fly] button{font-size:11px}
 #flightTrace table{display:block;max-width:100%;overflow:auto}#end>.panel{max-width:calc(100vw - 12px)}#end .b{flex-wrap:wrap}
 }`;
 document.head.append(style);
 const nav=document.createElement('nav'),tray=document.createElement('aside');nav.id='compactFlightNav';nav.setAttribute('aria-label','窄螢幕飛行儀表');nav.dataset.tut='';tray.id='compactFlightTray';tray.className='panel';tray.hidden=true;
 const slots=new Map<string,Comment>();let active='flight';
 const sections=new Map<string,HTMLElement>();
 for(const p of HUD_PAGES){
  const b=document.createElement('button');b.type='button';b.textContent=p.label;b.dataset.hudPage=p.key;b.setAttribute('aria-controls',tray.id);
  b.onclick=()=>select(active===p.key?'flight':p.key);nav.append(b);
  if(p.key==='flight')continue;const row=document.createElement('section');row.dataset.page=p.key;row.setAttribute('aria-label',p.label);row.hidden=true;sections.set(p.key,row);tray.append(row);
 }
 function select(k:string){active=k;tray.hidden=k==='flight';for(const [id,row] of sections)row.hidden=id!==k;
 for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.hudPage===k));tray.scrollTop=0;}
 const media=matchMedia('(max-width:740px), (max-height:540px) and (max-width:960px)');
 function fit(){select('flight');if(media.matches){for(const p of HUD_PAGES)for(const id of p.ids){
  if(slots.has(id))continue;const el=document.getElementById(id);if(!el||el.parentElement!==hud)continue;
  const mark=document.createComment('flight panel: '+id);el.before(mark);slots.set(id,mark);sections.get(p.key)!.append(el);
 }}else{for(const [id,mark] of slots){const el=document.getElementById(id);if(el)mark.replaceWith(el);}slots.clear();}}
 hud.append(nav,tray);media.addEventListener('change',fit);fit();
}
