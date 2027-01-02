// Smoke the actual standalone file in a disposable Chrome profile, never a player save.
import {spawn} from 'node:child_process';
import {mkdtemp,access,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join,resolve,dirname,basename} from 'node:path';import {pathToFileURL} from 'node:url';
const old=process.argv.includes('--legacy');const late=process.argv.includes('--late');const free=process.argv.includes('--free');
const candidates=[process.env.CHROME,process.env.ProgramFiles&&join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),process.env['ProgramFiles(x86)']&&join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'),'/usr/bin/chromium','/usr/bin/google-chrome'].filter(Boolean);
let exe;for(const x of candidates)try{await access(x);exe=x;break}catch{}
if(!exe)throw Error('Set CHROME to a locally installed Chromium executable');
const profile=await mkdtemp(join(tmpdir(),'far-light-smoke-')),file=resolve('release/遠方有光.html');await access(file);
const app=spawn(exe,['--headless=new','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--enable-unsafe-swiftshader','--window-size=800,600','--force-device-scale-factor=1','--autoplay-policy=no-user-gesture-required','about:blank'],{windowsHide:true,stdio:'ignore'});let ws;
const wait=ms=>new Promise(r=>setTimeout(r,ms)); const errors=[];
async function until(fn,ms=35000){const end=Date.now()+ms;let val;while(Date.now()<end){try{if(val=await fn())return val}catch{}await wait(120)}throw Error('timed out waiting for page state');}
try{
 const port=await until(async()=>+(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);
 const tab=await until(async()=>(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'));
 ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});let seq=0;const waiting=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&waiting.has(m.id)){waiting.get(m.id)(m);waiting.delete(m.id)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);};
 function rpc(method,params={}){const id=++seq;return new Promise((res,rej)=>{const timer=setTimeout(()=>{waiting.delete(id);rej(Error('CDP timeout: '+method))},120000);waiting.set(id,m=>{clearTimeout(timer);m.error?rej(Error(m.error.message)):res(m.result)});ws.send(JSON.stringify({id,method,params}));});}
 const run=async expression=>{const r=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 await rpc('Page.enable');await rpc('Runtime.enable');await rpc('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('far-light-1-nofile','1')}catch{}"});if(late||old){const f=old?await (await import('./legacy-compat.mjs')).legacyFixture():(await import('./late-fixture.mjs')).fixture();await rpc('Page.addScriptToEvaluateOnNewDocument',{source:`try{localStorage.setItem('far-light-1-career',${JSON.stringify(f.slot)});localStorage.setItem('far-light-1-career-fleet',${JSON.stringify(f.fleet)})}catch{}`});}await rpc('Page.navigate',{url:pathToFileURL(file).href});
 await until(()=>run("!!document.querySelector('#start .pick button')"));
 console.log('release title:',await run('document.title'));
 await run(`setTimeout(()=>document.querySelector('#start [data-m="${free?'free':'career'}"]').click(),0);true`);
 await until(()=>run("document.body.classList.contains('ready')&&!document.querySelector('#start')"),120000);
 await run("document.querySelector('#film button:not([data-f])')?.click()");
 const click=sel=>run(`document.querySelector(${JSON.stringify(sel)})?.click()`);
 await run("(()=>{const b=document.querySelector('#tut button');if(b?.getClientRects().length)b.click()})()");
 if(old){await click('[data-p="yard"]');await until(()=>run("!!document.querySelector('[data-v=\"desk:line\"]')"));await click('[data-v="desk:line"]');await until(()=>run("document.querySelector('#hq')?.innerText.includes('舊版實際據點')||document.querySelector('#hq')?.textContent.includes('舊版實際據點')"));console.log('PASS current release opened data serialized by historical revision 98c4f50');}
 else if(free){await click('[data-p="yard"]');await until(()=>run("!!document.querySelector('[data-v=\"desk:field\"]')"));await click('[data-v="desk:field"]');await until(()=>run("document.querySelector('#hq').textContent.includes('軌道觀測')"));await until(()=>run("!!document.querySelector('canvas')&&!document.body.classList.contains('career')"));console.log('PASS standalone free mode, same unmodified release');}
 else if(late){await click('[data-p="yard"]');await until(()=>run("!!document.querySelector('[data-v=\"desk:village\"]')"));await click('[data-v="desk:village"]');await until(()=>run("!!document.querySelector('[data-v=\"svc:b1:rescue:1\"]')"));await click('[data-v="svc:b1:rescue:1"]');
  const get=()=>JSON.parse(localStorage.getItem('far-light-1-career'));await until(()=>run(`(${get})().world.bases[0].town.service?.phase==='way'`));console.log('PASS real late-career contract booking reserves a seat');
  await click('[data-v="desk:line"]');await until(()=>run("!!document.querySelector('#goodsNb1')"));await run("document.querySelector('#goodsNb1').value=8;document.querySelector('#goodsDestb1').value='b2';document.querySelector('#goodsTypeb1').value='food'");await click('[data-v="goods:b1:"]');
  await until(()=>run("document.querySelector('#ask')?.textContent.includes('調運生活物資')"));await click('#ask [data-id="yes"]');await until(()=>run(`(${get})().world.bases[1].plant.cargo?.goods?.n===8`));console.log('PASS real cargo confirmation debits source and reserves destination');
  await click('[data-v="divert:b2:b3"]');await until(()=>run(`!!(${get})().world.bases[2].plant.cargo?.goods`));console.log('PASS actual redirect UI preserves the in-flight shipment');
  await click('[data-v="desk:line"]');await until(()=>run("!!document.querySelector('[data-v=\"drop:b2:\"]')"));await click('[data-v="drop:b2:"]');await until(()=>run("document.querySelector('#ask')?.textContent.includes('撤站留念')"));await click('#ask [data-id="yes"]');await until(()=>run(`(${get})().world.heritage?.[0]?.site.id==='b2'`));
  await click('[data-v="desk:line"]');await click('[data-v="reopen:b2"]');await until(()=>run(`(${get})().world.bases.some(b=>b.id==='b2')`));console.log('PASS decommission after diverting freight and reopen original stock');
  await run("document.querySelector('#destb1').value='b2';document.querySelector('#mixb1').value='gap';document.querySelector('#autob1-0').value=1;document.querySelector('#autob1-1').value=1;document.querySelector('#autob1-2').value=1;[0,0,800,0,0,0].forEach((n,i)=>document.querySelector('#freightb1-'+i).value=n);document.querySelector('#limitb1').value=800");
  await click('[data-v="schedule:b1:"]');await until(()=>run(`(${get})().world.bases.find(b=>b.id==='b1').plant.auto?.freight.target[2]===800`));
  await click('[data-v="industryWait:1"]');await click('#ask [data-id="all"]');await until(()=>run(`(${get})().world.bases.find(b=>b.id==='b2').plant.cargo?.kg?.join(',')==='0,0,800'`));console.log('PASS one real day auto-dispatches only the 800 kg electronics shortfall');


 }else{await click('[data-p="yard"]');await until(()=>run(`!!document.querySelector('[data-v="desk:records"]')`));await click('[data-v="desk:records"]');
 await until(()=>run("!!document.querySelector('#flOrigin')"));await run("document.querySelector('#flOrigin').value='run';document.querySelector('#flCargo').value='cam';document.querySelector('#flTier').value=4;document.querySelector('#flBudget').value='new'");await click('[data-v="setTrip"]');
 await until(()=>run("document.querySelector('#hq').textContent.includes('FL2:near:land:500:500:30:run:cam:4:new')"));console.log('PASS career HQ round-tripped custom expedition controls');
 await click('[data-v="personal:atlas"]');await until(()=>run("!!document.querySelector('[data-v=\"personal:stop\"]')"));await click('[data-v="personal:stop"]');await until(()=>run("!!document.querySelector('[data-v=\"personal:atlas\"]')"));console.log('PASS elective personal plan start and abandon');
 await click('[data-v="desk:field"]');await until(()=>run("document.querySelector('#hq').textContent.includes('軌道觀測')"));console.log('PASS exploration progress entries');
 await click('[data-v="desk:village"]');await click('[data-v="rehearse"]');await until(()=>run("document.querySelector('[data-vc]')!==null"));console.log('PASS settlement practice opens');}
 if(errors.length)throw Error(errors.join('\n'));console.log('PASS standalone boot and initial player action; no uncaught page errors');
}finally{ws?.close();app.kill();await wait(500);if(dirname(resolve(profile))===resolve(tmpdir())&&basename(profile).startsWith('far-light-smoke-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200}).catch(()=>{});}
