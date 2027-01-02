// Continue the legitimately earned rocket research route, using only the game's own
// available design catalogue and ordinary flight controls, not edited/unlocked parts.
import assert from 'node:assert/strict';
export async function nextFlight({run,rpc,click,visible,until,dt}){
 const career=async()=>JSON.parse((await run("JSON.parse(localStorage.getItem('far-light-1-career'))")).career),start=await career();
 assert.ok(start.tech.includes('rocket1'));await until(async()=>{if(await visible('#vab [data-a=load]'))return true;if(await visible('#tut button'))await click('#tut button',true);await click('[data-p=build]',true);await dt(200);return await visible('#vab [data-a=load]')},'new designs after research',24000);
 await click('#vab [data-a=load]');const sample=await until(()=>run("Array.from(document.querySelectorAll('[data-a=open]')).find(e=>e.querySelector('b')?.innerText==='小哨兵')?.dataset.v"),'affordable unlocked 小哨兵 design');await click('[data-a=open][data-v="'+sample+'"]');
 await click('#vab [data-a=receipt]');const offer=await run("document.querySelector('#ask').innerText"),fee=Number(offer.match(/本次現付\s*(\d+)/)?.[1]);assert.ok(fee>0&&fee<=start.funds);await click('#ask [data-id]');await click('#vab [data-a=launch]');await until(async()=>(await career()).launches===start.launches+1,'new non-balloon mission');const pad=await career();assert.equal(pad.funds,start.funds-fee);
 const seen=new Set(),accelerated=new Set(),log=[],coasts=[],nearTouch=[];const wall=Date.now();while(Date.now()-wall<9*60000){
 if(await visible('#end h2'))break;if(await visible('#tut button'))await click('#tut button',true);
 const q=await run("({hint:document.querySelector('#hint')?.innerText,keys:[...document.querySelectorAll('#hint [data-k]')].filter(e=>e.getClientRects().length).map(e=>e.dataset.k),p:document.querySelector('[data-k=PaceCoach]')?.innerText,met:document.querySelector('#met')?.innerText})");
 const agl=Number((q.hint||'').match(/離地\s*(\d+)\s*公尺/)?.[1]);if(coasts.length&&Number.isFinite(agl)&&agl<=25&&nearTouch.length<8)nearTouch.push({agl,met:q.met,hasAuto:!!q.p?.includes('恢復')});
 const st=(q.hint||'').match(/第\s*(\d+)\s*步/)?.[1]||(q.hint||'').split('\n')[0],k=q.keys.find(s=>['KeyO','Space','KeyK'].includes(s));if(k&&!seen.has(st+':'+k)){seen.add(st+':'+k);const key=k==='Space'?' ':k.slice(-1).toLowerCase(),n=k==='Space'?32:key.toUpperCase().charCodeAt(0);
 for(const type of ['keyDown','keyUp'])await rpc('Input.dispatchKeyEvent',{type,code:k,key,windowsVirtualKeyCode:n,nativeVirtualKeyCode:n});log.push([st,k,q.met]);console.log('new-craft action',st,k,q.met);}
 else if(!k&&q.p?.includes('快到')&&!accelerated.has(st)){accelerated.add(st);coasts.push({step:st,at:q.met,hint:q.hint.slice(0,130)});await click('[data-k=PaceCoach]');console.log('optional safe return',JSON.stringify(coasts.at(-1)));}
 await dt(450);}
 await until(()=>visible('#end h2'),'second craft landed',12000);const title=await run("document.querySelector('#end h2').innerText"),done=await career();assert.match(title,/平安著陸|平安濺落/);
 assert.ok(done.depot.some(d=>d.name==='小哨兵'));if(process.argv.includes('--expect-passive-skip')){assert.ok(coasts.length>=1,'new craft safely coasts');assert.ok(coasts.every(x=>/落地|緩降|著陸/.test(x.hint)),'must only skip a passive landing stage: '+JSON.stringify(coasts));if(nearTouch.length)assert.ok(nearTouch.every(n=>!n.hasAuto),'must release speed near ground');}assert.ok(log.filter(a=>a[1]==='Space').length>=2);console.log('PASS genuinely unlocked second craft',JSON.stringify({title,fee,savedFunds:done.funds,science:done.rp,groundToRecoverySec:Math.round((Date.now()-wall)/1000),manualActions:log,coasts,nearTouch}));
}
