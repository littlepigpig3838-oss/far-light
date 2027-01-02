// Shortage localization must open the affected station's real food supply, not visitor quotes.
import assert from 'node:assert/strict';
export async function board({run,click,visible,until,records,dt}){
 const snap=async()=>{const s=await run("JSON.parse(localStorage.getItem('far-light-1-career'))");return {funds:JSON.parse(s.career).funds,b:s.world.bases.map(b=>({id:b.id,food:b.town?.food,flight:b.town?.flight,passage:b.town?.service}))}};
 await records();await click('[data-v="desk:network"]');await until(()=>visible('[data-v="boardLocate:b3:supply"]'),'real shortage warning for third station');const before=await snap();await click('[data-v="boardLocate:b3:supply"]');
 const food='#village [data-vc="flight2"]';await until(()=>visible(food),'one click opens actual supply where 20 rations can be ordered',15000);
 const opened=await snap();assert.deepEqual(opened,before,'navigating to the right quotation must not mutate stock or charge');
 const label=await run("document.querySelector('#village [data-vc=flight2]').closest('article').innerText");assert.match(label,/二十份乾糧/);assert.match(label,/24/);await click(food);
 const booked=await until(async()=>{const s=await snap();return s.b.find(b=>b.id==='b3')?.flight?.kind===2?s:null},'actual order bound to third station');
 assert.equal(booked.funds,before.funds-24);for(const b of booked.b){const a=before.b.find(x=>x.id===b.id);assert.equal(b.food,a.food,'in-transit food must not be credited');if(b.id!=='b3')assert.deepEqual(b,a);}
 assert.equal(booked.b.find(b=>b.id==='b3').flight.left,3);await click('#village [data-vc=recall]');await until(async()=>!(await snap()).b.find(b=>b.id==='b3').flight,'cancel the unarrived contract');assert.deepEqual(await snap(),before,'cancel should return exactly the single deposit, without materializing a shipment');
 await click('#village [data-vc=close]');await until(()=>visible('[data-v="desk:network"]'),'back to network');await click('[data-v="desk:network"]');await until(()=>visible('[data-v="boardLocate:b3:power"]'),'third-site power warning');await click('[data-v="boardLocate:b3:power"]');await until(()=>run("document.querySelector('#village [data-vc=power]')?.classList.contains('on')"),'power warning opens the electrical grid');assert.match(await run("document.querySelector('#village header strong').innerText"),/檢驗三站/);assert.deepEqual(await snap(),before);console.log('PASS refund and power grid locator');
 console.log('PASS real shortage -> third station food shuttle -> 20 rations pending 3d, no premature stock or unrequested visitor booking',JSON.stringify({quote:label,funds:booked.funds,bases:booked.b}));
}
