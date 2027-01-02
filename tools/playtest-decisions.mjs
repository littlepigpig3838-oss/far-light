// Use "node tools/playtest-viewport.mjs 800x600 --decisions" with the built HTML.
import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';
export async function decisions({run,rpc,click,visible,until,dt,records,boot,entry}){
 const slot=()=>run("JSON.parse(localStorage.getItem('far-light-1-career'))");
 const expand=async(sel)=>{if(!await run('document.querySelector('+JSON.stringify(sel)+')?.closest("details")?.open'))await click('details:has('+sel+') > summary');await until(()=>visible(sel),sel)};
 await records();await click('[data-v="desk:field"]');
 await expand('#pin_0');await click('[data-v="pinPlace:0"]');await until(async()=>(await slot()).world.pins?.[0],'first candidate');
 await expand('#pin_1');const options=await run("Array.from(document.querySelector('#pin_1').options).map(o=>o.value)");
 assert.ok(options.length>=2); // A native <select> receives a normal keyboard choice, not a patched world.
 await click('#pin_1');for(const [key,code,v] of [['Home','Home',36],['ArrowDown','ArrowDown',40],['Enter','Enter',13]])for(const type of ['keyDown','keyUp'])await rpc('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:v});
 await click('[data-v="pinPlace:1"]');await until(async()=>(await slot()).world.pins?.[1],'second candidate');
 const before=(await slot()).world;assert.notDeepEqual(before.pins[0],before.pins[1]);assert.equal(before.bases.length,0);
 await click('[data-v="desk:records"]');await until(()=>visible('#clockDays'),'calendar');
 // Default is exactly 1 day; save it and actually reopen the release before advancing.
 await click('[data-v="clockCustom"]');const timer=await until(async()=>(await slot()).world.clocks?.[0],'new stop');assert.equal(timer.kind,'hands');
 await rpc('Page.navigate',{url:'about:blank'});await until(()=>run("location.href==='about:blank'"),'leave old document');await rpc('Page.navigate',{url:pathToFileURL(entry).href});await boot();await records();
 assert.deepEqual((await slot()).world.pins,before.pins);assert.deepEqual((await slot()).world.clocks,[timer]);await click('[data-h="month"]');
 await until(async()=>!(await slot()).world.clocks?.length,'consume pinned deadline');
 const end=await slot(),k=typeof end.know==='string'?JSON.parse(end.know):end.know;assert.ok(Math.abs(k.t-timer.t)<.01,'wait a month should end on an earlier 1-day pin: '+JSON.stringify([timer.t,k.t]));assert.deepEqual(end.world.pins,before.pins);console.log('PASS candidate choice and clock',JSON.stringify({candidates:before.pins,deadline:timer.t,end:k.t,world:before.id}));
}
