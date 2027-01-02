// Qualitative input for a pacing review, never a substitute for a long human playtest.
// Three established stations and two crews are a synthetic midpoint/late-game fixture.
import assert from 'node:assert/strict';
export async function pacing({run,click,visible,until,records,dt}){
 const summarize=async(k,root='#hq')=>{const q=await run('('+((sel)=>{const r=document.querySelector(sel),m=r.querySelector('main')??r;
 const open=e=>!e.disabled&&e.getClientRects().length>0&&!e.closest('details:not([open])');
 const all=[...m.querySelectorAll('button,input,select,textarea')],openControls=all.filter(open);
 const vp=e=>{const b=e.getBoundingClientRect();if(!b.width||!b.height)return false;let x=b.x+b.width/2,y=b.y+b.height/2;return x>=0&&y>=0&&x<innerWidth&&y<innerHeight&&e.contains(document.elementFromPoint(x,y))};
 const headings=[...m.querySelectorAll('h2,h3,h4,summary')];return {controlsTotal:all.length,expandedControls:openControls.length,firstView:openControls.filter(vp).length,pageHeights:Math.round(10*m.scrollHeight/Math.max(m.clientHeight,1))/10,headings:headings.map(a=>a.innerText?.trim()).filter(Boolean).slice(0,22),firstChoices:openControls.filter(vp).slice(0,10).map(e=>e.innerText||e.getAttribute('aria-label')||e.value),fact:m.innerText?.slice(0,260)};}).toString()+')('+JSON.stringify(root)+')');console.log(k,JSON.stringify(q));return q;};
 await records();const rec=await summarize('optional endgame projects');await click('[data-v="desk:field"]');await summarize('exploration/map');
 await click('[data-v="desk:village"]');await until(()=>visible('[data-v="svc:b1:rescue:1"]'),'service offer');const v=await summarize('three settlements/services');
 const offerChain=await run("(()=>{const el=[...document.querySelectorAll('[data-v]')].find(x=>x.dataset.v==='svc:b1:rescue:1'), chain=[];for(let d=el?.parentElement;d;d=d.parentElement)if(d.tagName==='DETAILS'&&!d.open){const i=Array.from(document.querySelectorAll('#hq details')).indexOf(d);chain.unshift(i)}return chain})()");for(const idx of offerChain){const selector=await run('(()=>{const d=document.querySelectorAll(\'#hq details\')['+idx+'];d.dataset.qaOffer=\"'+idx+'\";return \'details[data-qa-offer=\"'+idx+'\"] > summary\'})()');await click(selector);}await click('[data-v="svc:b1:rescue:1"]');await until(()=>run("JSON.parse(localStorage.getItem('far-light-1-career')).world.bases[0].town.service?.phase==='way'"),'visit booking');await click('[data-v="desk:line"]');
 const l=await summarize('production/freight');await click('[data-v="desk:records"]');await summarize('clock after service booking');
 assert.ok(l.controlsTotal>0&&v.controlsTotal>0&&rec.controlsTotal>0);console.log('Measured page heights and control counts at actual 800x600, not time to complete a real campaign.');
}


