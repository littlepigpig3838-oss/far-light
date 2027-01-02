// Two real flights from a fresh career: an omitted parachute, then a corrected retry.
import assert from 'node:assert/strict';
export async function mishap({run,rpc,click,visible,until,dt,step}){
 const state=async()=>JSON.parse((await run("JSON.parse(localStorage.getItem('far-light-1-career'))")).career);
 const press=async(code)=>{const key=code==='Space'?' ':code.slice(-1).toLowerCase(),n=code==='Space'?32:key.toUpperCase().charCodeAt(0);for(const type of ['keyDown','keyUp'])await rpc('Input.dispatchKeyEvent',{type,code,key,windowsVirtualKeyCode:n,nativeVirtualKeyCode:n});};
 await until(async()=>{if(await visible('#vab [data-a=launch]'))return true;if(await visible('#tut button'))await click('#tut button',true);await click('[data-p=build]',true);await dt(300);return await visible('#vab [data-a=launch]')},'workshop',24000);
 await click('#vab [data-a=launch]');await until(()=>visible('#next'),'first flight on the pad');
 async function fly(fail){
  let seen='',cut=false,inputs=[],paced=new Set();const start=Date.now();step(fail?'mishap airborne':'retry airborne');
  while(Date.now()-start<170000){
   if(await visible('#end h2'))break;
   if(await visible('#tut button'))await click('#tut button',true);
   const q=await run("({n:document.querySelector('#hintN')?.innerText||document.querySelector('#hint')?.innerText?.split('／')[0],hint:document.querySelector('#hint')?.innerText?.slice(0,130),keys:[...document.querySelectorAll('#hint [data-k]')].filter(e=>e.getClientRects().length).map(e=>e.dataset.k),pace:document.querySelector('[data-k=PaceCoach]')?.innerText,met:document.querySelector('#met')?.innerText})");
   const stage=(q.hint||'').match(/第\s*(\d+)\s*步/)?.[1]||'';
   if(seen!==stage){seen=stage;console.log('flight control',fail?'mishap':'retry',stage,q.met,q.keys)}
   if(fail&&cut){await dt(650);continue;}
   if(fail&&stage==='5'){await press('KeyK');inputs.push('KeyK-no-chute');cut=true;}
   else if(q.pace?.includes('快到')&&!paced.has(stage)){paced.add(stage);await click('[data-k=PaceCoach]');}
   else{const k=q.keys.find(x=>['Space','KeyO','KeyK'].includes(x));if(k&&inputs.at(-1)!==stage+':'+k){await press(k);inputs.push(stage+':'+k);}}
   await dt(600);
  }await until(()=>visible('#end h2'),'flight ended',10000);return {title:await run("document.querySelector('#end h2').innerText"),details:await run("document.querySelector('#end').innerText"),inputs,wall:Math.round((Date.now()-start)/1000),account:await state()};
 }
 const bad=await fly(true);assert.ok(!/平安著陸|平安濺落/.test(bad.title)&&bad.account.failures>0,'unarmed chute should not earn safe landing: '+bad.title);
 console.log('mishap report',bad.title,bad.details.slice(0,700),bad.inputs);assert.ok(bad.inputs.includes('KeyK-no-chute'));const oldFunds=bad.account.funds;await click('#again');
 await until(async()=>{if(await visible('#ask [data-id]')){console.log('retry confirm',await run("document.querySelector('#ask').innerText"));await click('#ask [data-id="go"],#ask button.green',true)}return !(await visible('#end h2'))&&(await state()).launches===2},'same craft can retry normally',22000);
 const retryPad=await state();assert.ok(retryPad.funds<oldFunds,'physical retry actually purchases the new craft');
 const good=await fly(false);console.log('retry report',good.title,good.inputs,good.account.rp,good.account.funds);assert.match(good.title,/平安著陸|平安濺落/);assert.equal(good.account.launches,2);assert.ok(good.account.depot.length>0);
 console.log('PASS new career crash and manual retry',JSON.stringify({bad:bad.title,retryCost:oldFunds-retryPad.funds,firstWall:bad.wall,secondWall:good.wall,good:good.title,earned:good.account.rp}));
}
