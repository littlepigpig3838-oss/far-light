// Compare the same shipped file/settings with isolated Chromium profiles. No player data.
import {spawn} from 'node:child_process';
import {mkdtemp,access,readFile,writeFile,rm} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';import {join,resolve,basename,dirname} from 'node:path';import {pathToFileURL} from 'node:url';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=120000){const deadline=Date.now()+ms;while(Date.now()<deadline){const v=await fn().catch(()=>false);if(v)return v;await sleep(140)}throw Error('page state timed out')}
const args=process.argv.slice(2),file=resolve(args.find(x=>!x.startsWith('--'))??'release/遠方有光.html');
const dim=args.find(x=>x.startsWith('--size='))?.slice(7).split('x').map(Number),rounds=Math.min(5,Math.max(1,Number(args.find(x=>x.startsWith('--rounds='))?.slice(9))||1));
const art=args.includes('--capture')?await mkdtemp(join(tmpdir(),'far-light-visual-city-')):null,sha=createHash('sha256').update(await readFile(file)).digest('hex');

const options=[process.env.CHROME,process.env.ProgramFiles&&join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),process.env['ProgramFiles(x86)']&&join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'),'/usr/bin/chromium'].filter(Boolean);
let exe;for(const x of options){try{await access(x);exe=x;break}catch{}}
if(!exe)throw Error('Set CHROME to an installed Chromium executable');await access(file);
const profile=await mkdtemp(join(tmpdir(),'far-light-village-perf-')),app=spawn(exe,['--headless=new','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--enable-unsafe-swiftshader','--force-device-scale-factor=1','--window-size=800,600','about:blank'],{windowsHide:true,stdio:'ignore'});let ws;
try{
 const port=await until(async()=>+(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);
 const target=await until(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'));
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej});let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text)};
 function rpc(method,params={}){return new Promise((res,rej)=>{const id=++seq,tm=setTimeout(()=>{pending.delete(id);rej(Error('timeout: '+method))},180000);pending.set(id,m=>{clearTimeout(tm);m.error?rej(Error(m.error.message)):res(m.result)});ws.send(JSON.stringify({method,params,id}))})}
 async function ev(expression){const r=await rpc('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
 const click=s=>ev('document.querySelector('+JSON.stringify(s)+')?.click()');
 await rpc('Runtime.enable');await rpc('Page.enable');if(dim?.length===2&&dim.every(x=>Number.isFinite(x)&&x>0))await rpc('Emulation.setDeviceMetricsOverride',{width:dim[0],height:dim[1],deviceScaleFactor:1,mobile:false});await rpc('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('far-light-1-nofile','1')}catch{};window.__vdraw={draw:0,tris:0};for(const k of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){const proto=WebGL2RenderingContext.prototype,f=proto[k];if(typeof f==='function')proto[k]=function(...a){window.__vdraw.draw++;if(a[0]===4)window.__vdraw.tris+=Math.floor((k.startsWith('drawElements')?a[1]:a[2])/3)*(k.endsWith('Instanced')?a[k.startsWith('drawElements')?4:3]:1);return f.apply(this,a);}}"});
 const city=args.includes('--city'),residents=Number(args.find(s=>s.startsWith('--people='))?.split('=')[1]??20),night=args.includes('--night'),sources=city?10:1;
 if(!Number.isInteger(residents)||residents<0||residents>1000)throw Error('people must be 0–1000');let saveBytes=0,parseMs=0;
 if(city){
  const {fixture}=await import('./late-fixture.mjs');const f=fixture(),save=JSON.parse(f.slot),base=save.world.bases[0];
  const t=base.town;t.radius=32;t.age=44;t.sun=night?0:12;t.food=30;t.study=1;
  // Synthetic render/load stress, not a claim of ten self-sustaining ports.
  t.lots=t.lots.filter(l=>l.id===0||l.x!==0||l.z!==0);t.lots.push({id:500,k:17,x:16,z:4,r:0,left:0},{id:501,k:17,x:16,z:12,r:0,left:0});
  t.serial=502;
  if(args.includes('--construction-ui')){
   t.lots.push({id:502,k:2,x:-16,z:4,r:0,left:0,sent:550,paid:[400,100,50],build:{phase:4,pending:true,reason:'施工試車：電纜尚未接至氣閘',marks:[{stage:4,day:44}]}});
      t.lots.push({id:503,k:14,x:-14,z:-6,r:0,left:0},{id:504,k:2,x:18,z:-10,r:0,left:3,sent:0},{id:505,k:2,x:23,z:-14,r:0,left:3,sent:0});t.serial=506;
   t.portVisit={day:t.age,kind:0,cargoKg:2100};t.surfaceMelter={sample:[1,0,0],enabled:true};
  }
  if(args.includes('--new-buildings')){
   for(let k=20;k<=32;k++){const n=k-20;t.lots.push({id:600+k,k,x:n<7?-24+n*8:-24+(n-7)*8,z:n<7?-23:23,r:0,left:0,loopWater:k===26?500:undefined,charge:k===32?180:undefined})}
   t.serial=640;t.airFeed=true;t.siteG=1.6;t.upgrades=undefined;
   t.cables=[{x:0,z:2},{x:0,z:3},{x:0,z:4},{x:0,z:5},{x:0,z:6},{x:0,z:7},{x:0,z:8},{x:0,z:9},{x:0,z:10},{x:16,z:25}];
  }
  if(args.includes('--civic-ui')){
   t.lots.push({id:640,k:19,x:-22,z:8,r:0,left:0});t.serial=641;
  }
  t.cats=Array.from({length:residents},(_,i)=>({id:200+i,name:'住民'+i,role:i%5}));base.name='基準城';
  for(let i=3;i<10;i++){const b=structuredClone(save.world.bases[2]);b.id='test-b'+i;b.name='基準站 '+i;save.world.bases.push(b)}
  f.slot=JSON.stringify(save);const before=performance.now();JSON.parse(f.slot);parseMs=performance.now()-before;saveBytes=Buffer.byteLength(f.slot)+Buffer.byteLength(f.fleet);
  await rpc('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('far-light-1-career',"+JSON.stringify(f.slot)+");localStorage.setItem('far-light-1-career-fleet',"+JSON.stringify(f.fleet)+")"});
 }
 const t0=Date.now();await rpc('Page.navigate',{url:pathToFileURL(file).href});
 await until(()=>ev("!!document.querySelector('#start .pick button')"));await ev("setTimeout(()=>document.querySelector('#start [data-m=career]').click(),0);true");
 await until(()=>ev("document.body.classList.contains('ready')&&!document.querySelector('#start')"));const boot=Date.now()-t0;
 await click('#film button:not([data-f])');await ev("document.querySelector('#tut button')?.click()");
 await click('[data-p=yard]');await until(()=>ev("!!document.querySelector('[data-v=\"desk:village\"]')"));await click('[data-v="desk:village"]');
 const enter=city?'[data-v="town:b1"]':'[data-v=rehearse]';await until(()=>ev('!!document.querySelector('+JSON.stringify(enter)+')'));const t1=Date.now();await click(enter);await until(()=>ev("!!document.querySelector('#village canvas')"));const villageOpen=Date.now()-t1;
 const gpu=await ev("(()=>{const g=document.querySelector('#village canvas').getContext('webgl2'),e=g?.getExtension('WEBGL_debug_renderer_info');return {renderer:e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g?.getParameter(g.RENDERER),ua:navigator.userAgent}})()");
 const frameCount=Math.min(300,Math.max(24,Number(args.find(x=>x.startsWith('--frames='))?.split('=')[1])||24));
 const results={sha,rounds,frameCount,gpu,city,night,residents,stations:sources,saveBytes,parseMs,bootMs:boot,villageOpenMs:villageOpen,viewport:await ev('[innerWidth,innerHeight,devicePixelRatio]'),samples:[]};
 for(const [name,button,n] of [['near','in',2],['mid','out',4],['far','out',3]]){
   for(let i=0;i<n;i++)await click('[data-vc='+button+']');await sleep(400);
   for(let round=0;round<rounds;round++){const dt=await ev('new Promise(resolve=>{let p=0,a=[],d=0,t=0,z={...window.__vdraw};function f(n){if(p){a.push(n-p);d+=window.__vdraw.draw-z.draw;t+=window.__vdraw.tris-z.tris;}z={...window.__vdraw};p=n;if(a.length<'+frameCount+')requestAnimationFrame(f);else resolve({a,draw:d/a.length,tris:t/a.length})}requestAnimationFrame(f)})');
   const a=dt.a.sort((x,y)=>x-y);results.samples.push({name,round:round+1,medianMs:a[Math.floor(a.length/2)],p95Ms:a[Math.ceil(.95*a.length)-1],maxMs:a.at(-1),over50:a.filter(x=>x>50).length,drawCalls:dt.draw,trianglesApprox:dt.tris,jsHeapBytes:await ev('performance.memory?.usedJSHeapSize??null')});}
   if(art){const png=await rpc('Page.captureScreenshot',{format:'png',fromSurface:true});await writeFile(join(art,name+'.png'),Buffer.from(png.data,'base64'));}

 }
 if(args.includes('--switch')){
  const start=Date.now();for(let i=0;i<3;i++){await click('[data-vc=close]');await until(()=>ev('!document.getElementById("village")'));await click(enter);await until(()=>ev("!!document.querySelector('#village canvas')"));}
  results.threeReopensMs=Date.now()-start;}
 if(args.includes('--gate')){
  // Baseline on AMD 840M/D3D11, 778x502 DPR1. Soft thresholds target repeatable regressions, not universal FPS.
  const tooSlow=results.samples.filter(s=>s.medianMs>33.34||s.p95Ms>66.67);if(tooSlow.length)throw Error('Frame threshold exceeded: '+JSON.stringify(tooSlow));}
 if(city&&args.includes('--freight-ui')){
  await click('[data-vc=tab4]');await until(()=>ev("!!document.getElementById('vt-count')"));
  await ev("document.getElementById('vt-to').value=500;document.getElementById('vt-count').value=7;document.querySelector('[data-vc=localSend]').click()");
  const saved=()=>JSON.parse(localStorage.getItem('far-light-1-career')).world.bases.find(b=>b.id==='b1').town;
  await until(()=>ev('('+saved+')().traffic?.run?.loaded===7'));await click('[data-vc=vehicles]');
  await ev("document.getElementById('vt-to').value=501;document.querySelector('[data-vc=localRedirect]').click()");
  await until(()=>ev('('+saved+')().traffic?.run?.to===501'));const t=await ev('('+saved+')()');
  if(t.food!==23||t.lots.find(a=>a.id===501).rations||t.traffic.run.loaded!==7)throw Error('cargo did not conserve through rendered UI');results.freightUI='passed';}
 if(city&&args.includes('--construction-ui')){
  await click('[data-vc=tab0]');await until(()=>ev("!!document.querySelector('[data-vc=lot502]')"));await click('[data-vc=lot502]');
  const info=await ev("document.querySelector('#village').innerText");if(!['等待通電試車','工地實收 550 / 550 kg','電纜尚未接至氣閘','第 44 日'].every(s=>info.includes(s)))throw Error('staged construction/receipt UI missing');
  await click('[data-vc=remove]');const preview=await ev("document.querySelector('#village').innerText");if(!preview.includes('將撤銷 #502')||!preview.includes('確認拆除'))throw Error('construction impact missing');
  await click('[data-vc=tab4]');const receipt=await ev("document.querySelector('#village').innerText");if(!receipt.includes('實收 2100 kg')||!receipt.includes('表層融冰器'))throw Error('physical port/ice asset readout missing');
  await click('[data-vc=tab0]');await click('[data-vc=lot505]');await click('[data-vc=pin1]');
  const readPins=()=>JSON.parse(localStorage.getItem('far-light-1-career')).world.bases.find(b=>b.id==='b1').town.traffic?.pins;
  await until(()=>ev('('+readPins+')()?.[1]===505'));await click('[data-vc=lot504]');await click('[data-vc=pin0]');await until(()=>ev('('+readPins+')()?.[0]===504'));await click('[data-vc=lot505]');await click('[data-vc=pin1]');await until(()=>ev('('+readPins+')()?.[1]===null'));results.workPins='01/02 saved independently, 02 released';
  results.constructionUI={day:44,receiptKg:2100,blocked:'cable',demolition:'preview only'};}

 if(city&&args.includes('--new-buildings')){
  await click('[data-vc=tab0]');await click('[data-vc=home]');await click('[data-vc=in]');await click('[data-vc=in]');
  for(let k=20;k<=32;k++){await click('[data-vc=lot'+(600+k)+']');await sleep(170);if(!await ev("!!document.querySelector('#village canvas')"))throw Error('model '+k+' not shown')}
  await click('[data-vc=tab4]');await click('[data-vc=power]');const info=await ev("document.querySelector('#village').innerText");
  if(!['✓已通','×斷線','⌛待接','摺疊微電站 #620','十聯儲能陣 #632'].every(s=>info.includes(s)))throw Error('network status / new catalog name missing');
  await click('[data-vc=tab0]');await click('[data-vc=record1]');const bp=await ev("JSON.parse(localStorage.getItem('far-light.layout.1'))");if(bp?.v!==2||!bp.lots.some(l=>l.k===32))throw Error('district v2 not saved');
  results.largeModels={models:13,namedNetwork:true,blueprintVersion:bp.v};
 }

 if(city&&args.includes('--civic-ui')){
  await click('[data-vc=tab0]');await click('[data-vc=lot640]');const saved=()=>JSON.parse(localStorage.getItem('far-light-1-career')).world.bases.find(b=>b.id==='b1');
  const before=await ev('('+saved+')().plant.kg');await click('[data-vc="civic:hospital"]');await until(()=>ev('('+saved+')().town.lots.find(l=>l.id===640)?.civic?.mode==="hospital"'));
  const after=await ev('('+saved+')().plant.kg');if(after.some((v,i)=>before[i]-v!==[180,60,40][i]))throw Error('hospital refit failed exact pay');
  await click('[data-vc=lot640]');const info=await ev("document.querySelector('#village').textContent");if(!info.includes('3 技師工日'))throw Error('actual engineer days missing');
  await click('[data-vc="civic:hospital"]');const repeat=await ev('('+saved+')().plant.kg');if(repeat.some((v,i)=>v!==after[i]))throw Error('duplicate refit cost');results.civicUI={mode:'hospital',paid:before.map((v,i)=>v-after[i]), engineerDays:3};
 }

 if(art){await writeFile(join(art,'report.json'),JSON.stringify({...results,errors},null,2));console.log('visual city evidence',art)}if(errors.length)throw Error(errors.join('; '));console.log(JSON.stringify(results));
}finally{ws?.close();app.kill();await sleep(500);if(dirname(resolve(profile))===resolve(tmpdir())&&basename(profile).startsWith('far-light-village-perf-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300}).catch(()=>{})}
