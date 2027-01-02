// Replay an actually earned first-flight milestone independently (no injected currency/tech).
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
export async function replay({run,rpc,click,visible,until,boot,entry,dt,branch,checkpoint}){
 const cost={field:6,rocket1:8}[branch];assert.ok(cost);const sel=(h,v)=>'[data-h="'+h+'"][data-v="'+v+'"]';
 const career=async()=>JSON.parse((await run("JSON.parse(localStorage.getItem('far-light-1-career'))")).career);
 const bag=async()=>{const c=await career();return {funds:c.funds,rp:c.rp,tech:c.tech,depot:c.depot.map(u=>[u.name,u.id,u.uses]),jobs:c.jobs.filter(j=>j.on).map(j=>j.id||j.k),launches:c.launches};};
 const initial=await bag();assert.equal(initial.launches,1);assert.ok(initial.rp>=8);assert.equal(initial.rp,JSON.parse(checkpoint.slot.career).rp);assert.deepEqual(initial.tech,['start']);assert.equal(initial.depot.length,1);
 async function open(place,expect){await until(async()=>{if(await visible(expect))return true;if(await visible('#tut button'))await click('#tut button',true);await click('[data-p="'+place+'"]',true);await dt(250);return await visible(expect)},place,20000)}
 await open('tech',sel('sel',branch));await click(sel('sel',branch));await until(()=>visible(sel('learn',branch)),'quote the appropriate tech');
 await click(sel('learn',branch));await until(async()=>(await career()).tech.includes(branch),'research is durable');
 let researched=await bag();assert.equal(researched.rp,initial.rp-cost);assert.equal(researched.funds,initial.funds);assert.deepEqual(researched.depot,initial.depot);assert.equal(researched.tech.includes(branch==='field'?'rocket1':'field'),false);
 await click('#hq [data-h=menu]');await open('jobs','[data-h=take]');await until(()=>visible('[data-h=take]:not(:disabled)'),'available task');await click('[data-h=take]:not(:disabled)');await until(async()=>(await bag()).jobs.length>initial.jobs.length,'save mission acceptance');
 const accepted=await bag();await rpc('Page.navigate',{url:'about:blank'});await until(()=>run("location.href==='about:blank'"),'close old release');await rpc('Page.navigate',{url:pathToFileURL(entry).href});await boot();assert.deepEqual(await bag(),accepted,'career must survive reload without granting new resources');
 console.log('PASS independent career branch',JSON.stringify({branch,source:checkpoint.testedBuildHash,initial,accepted}));
}
