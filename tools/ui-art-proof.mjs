/** Stage E proof: actual offline HTML, isolated profile, real pointer input.
 * node tools/ui-art-proof.mjs <HTML> 1280x800 <label>
 * Reports screenshots and 180 displayed-frame intervals; this is not a GPU lab certification. */
import {spawn} from 'node:child_process';
import {mkdtemp,access,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';import{tmpdir}from'node:os';import{pathToFileURL}from'node:url';import{createHash}from'node:crypto';import assert from 'node:assert/strict';
const exeList=[process.env.CHROME,process.env.ProgramFiles&&join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),process.env['ProgramFiles(x86)']&&join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'),'/usr/bin/chromium'].filter(Boolean);
let exe;for(const x of exeList){try{await access(x);exe=x;break}catch{}}assert.ok(exe,'Chromium unavailable');
const product=await readFile(resolve(process.argv[2]||'release/遠方有光.html'));const [width,height]=(process.argv[3]||'1280x800').split('x').map(Number);assert.ok(width>=320&&height>=320);
const lab=(process.argv[4]||'candidate').replace(/[^\w-]/g,'').slice(0,20),dir=await mkdtemp(join(tmpdir(),'far-light-art-ui-'+lab+'-')),entry=join(dir,'game.html'),profile=join(dir,'profile');await writeFile(entry,product);
const app=spawn(exe,['--headless=new',...(process.argv.includes('--no-webgl')?['--disable-webgl','--disable-3d-apis']:[]),'--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--enable-unsafe-swiftshader','--window-size='+width+','+height,'about:blank'],{windowsHide:true,stdio:'ignore'});let ws;const sleep=n=>new Promise(r=>setTimeout(r,n)),report={sha:createHash('sha256').update(product).digest('hex'),width,height,shots:[],timings:{},errors:[],clicks:[]};
async function until(f,title,ms=50000){const end=Date.now()+ms;let v;while(Date.now()<end){try{v=await f();if(v)return v}catch{}await sleep(120)}throw Error('Timeout '+title)}
try{artRun:{const port=await until(async()=>Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]),'port');const page=await until(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(t=>t.type==='page'),'page');ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((a,b)=>{ws.onopen=a;ws.onerror=b});let seq=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}else if(m.method==='Runtime.exceptionThrown'){report.errors.push(m.params.exceptionDetails.text)}};
 const rpc=(method,params={})=>new Promise((res,rej)=>{const id=++seq,tm=setTimeout(()=>rej(Error(method)),60000);pending.set(id,m=>{clearTimeout(tm);m.error?rej(Error(m.error.message)):res(m.result)});ws.send(JSON.stringify({id,method,params}))});
 const run=async expression=>{const r=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value};
 await rpc('Page.enable');await rpc('Runtime.enable');await rpc('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await rpc('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('far-light-1-nofile','1')}catch{}"});
 if(process.argv.includes('--no-webgl')){
  await rpc('Page.addScriptToEvaluateOnNewDocument',{source:'if(!sessionStorage.uiArtFallbackSeed){const c={career:JSON.stringify({seen:true,launches:0}),best:{intro:1}};localStorage.setItem("far-light-1-career",JSON.stringify(c));sessionStorage.uiArtFallbackSeed=1;}'});
 }
 if(process.argv.includes('--premiere-fail'))await rpc('Page.addScriptToEvaluateOnNewDocument',{source:"(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(type.startsWith('webgl')&&this.classList.contains('prem-canvas'))return null;return get.call(this,type,...args)}})()"});
if(process.argv.includes('--moment')){
  const {fixture}=await import('./late-fixture.mjs'),{SCENES}=await import('../src/ui/scenes.ts'),f=fixture(),slot=JSON.parse(f.slot);
  for(const id of Object.keys(SCENES))if(id!=='build_complete')slot.best['film:'+id]=1;
  slot.best['visual:build_complete']=1;
  await rpc('Page.addScriptToEvaluateOnNewDocument',{source:'if(!sessionStorage.uiArtMomentSeed){localStorage.setItem("far-light-1-career",'+JSON.stringify(JSON.stringify(slot))+');localStorage.setItem("far-light-1-career-fleet",'+JSON.stringify(f.fleet)+');sessionStorage.uiArtMomentSeed="1"}'});
 }
 const navAt=performance.now(); await rpc('Page.navigate',{url:pathToFileURL(entry).href});
 const pos=(sel)=>run('('+((s)=>{let el=[...document.querySelectorAll(s)].find(e=>e.getClientRects().length&&!e.disabled);if(!el)return null;el.scrollIntoView({block:'nearest',inline:'nearest'});let r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;let t=document.elementFromPoint(x,y);return el.contains(t)?{x,y}:null}).toString()+')('+JSON.stringify(sel)+')');
 const click=async(s,optional=false)=>{const p=optional?await pos(s):await until(()=>pos(s),s,18000);if(!p)return false;for(const type of ['mousePressed','mouseReleased'])await rpc('Input.dispatchMouseEvent',{type,...p,button:'left',clickCount:1});report.clicks.push(s);return true};
 const snap=async(k)=>{console.log(lab,k);await sleep(380);const r=await rpc('Page.captureScreenshot',{format:'png',fromSurface:true});const p=join(dir,k+'.png');await writeFile(p,Buffer.from(r.data,'base64'));report.shots.push(p)};
 const sample=async(k)=>{report.timings[k]=await run("new Promise(resolve=>{let a=[],last;function f(t){if(last!==undefined)a.push(t-last);last=t;if(a.length<180)requestAnimationFrame(f);else {a.sort((x,y)=>x-y);resolve({n:a.length,p50:a[89],p95:a[170]});}}requestAnimationFrame(f);})")};
 if(process.argv.includes('--title-only')){
  await until(()=>pos('#start [data-m=career]'),'visible career mode');
  report.modeVisibleMs=performance.now()-navAt;
  report.first=await run("(()=>{const e=document.querySelector('#start');return {playing:e.dataset.premierePlaying||'',shot:e.dataset.premiereShot||'',viewport:[innerWidth,innerHeight],title:e.querySelector('h1').textContent}})()");
  if(report.first.playing==='1'){
   // Real CDP touch, not a scripted click. Capture the first observed actual scene then the static title.
   report.firstDawn=report.first.shot==='dawn';await snap('01-first-visible');
   const p=await until(()=>pos('#start [data-premiere-replay]'),'skip button');
   await rpc('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});
   await rpc('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   report.clicks.push('touch skip');
   await until(()=>run("document.querySelector('#start').dataset.premierePlaying==='0' && document.querySelector('#start').dataset.premiereShot==='title'"),'skipped static title');
   await snap('02-skipped-menu');
   const reloadAt=performance.now();await rpc('Page.reload',{ignoreCache:true});
   await until(()=>pos('#start [data-m=career]'),'reload visible mode');
   report.reloadModeMs=performance.now()-reloadAt;
   await sleep(1000);
   report.reloaded=await run("({playing:document.querySelector('#start').dataset.premierePlaying,shot:document.querySelector('#start').dataset.premiereShot,remembered:localStorage.getItem('far-light-1-premiere-seen')})");
   assert.deepEqual(report.reloaded,{playing:'0',shot:'title',remembered:'1'});await snap('03-reloaded-static');
  }else await snap('01-baseline-title');
  assert.deepEqual(report.errors,[]);console.log('PASS title comparison',JSON.stringify(report));break artRun;
 }
 if(process.argv.includes('--no-webgl')){
  await until(()=>run("document.querySelector('#start .file').textContent.includes('遊戲需要 WebGL 2')"),'friendly graphics requirement');
  const state=()=>run("(()=>{const e=document.querySelector('#start'),c=e.querySelector('canvas'),g=c.getContext('2d'),rgb=Array.from(g.getImageData(0,0,1,1).data);return {webgl:!!document.createElement('canvas').getContext('webgl2'),canvas:c.width>0&&rgb[3]===255,modeButtons:e.querySelectorAll('[data-m]').length,buttons:[...e.querySelectorAll('.file button')].map(x=>x.textContent),save:localStorage.getItem('far-light-1-career')}})()");
  const first=await until(async()=>{const r=await state();return r.canvas&&r},'drawn 2D background');report.fallbackInitial=first;await snap('friendly-no-webgl');assert.equal(first.webgl,false);assert.ok(first.buttons.includes('重試')&&first.buttons.includes('下載生涯備份'));
  const retrySel='#start .file button:first-of-type';const p=await pos(retrySel);assert.ok(p);await click(retrySel);await until(()=>run("document.querySelector('#start .file').textContent.includes('遊戲需要 WebGL 2')"),'retry cannot lose saved career');
  const second=await state();assert.equal(first.save,second.save);assert.deepEqual(report.errors,[]);report.fallback={syntheticSave:true,before:first,after:second};console.log('PASS no WebGL',JSON.stringify(report));break artRun;
 }
 if(process.argv.includes('--premiere-fail')){
  await until(()=>run("!!document.querySelector('#start [data-m=career]') && document.querySelector('#start').classList.contains('fl-premiere') && !document.querySelector('#start .prem-canvas')"),'synthetic premiere-only failure');
  const tested=await run("(()=>{const e=document.querySelector('#start'),c=e.querySelector('canvas'),g=c.getContext('2d');return {canvas:c.style.visibility==='visible',webgl:!!document.createElement('canvas').getContext('webgl2'),modes:[...e.querySelectorAll('[data-m]')].map(x=>x.textContent),store:[...e.querySelectorAll('.file button')].map(x=>x.textContent)}})()");
  assert.ok(tested.canvas&&tested.webgl&&tested.modes.length===2&&tested.store.includes('我的存檔'));for(const sel of ['#start [data-m=career]','#start [data-m=free]','#start [data-a=mine]'])assert.ok(await pos(sel),sel+' cannot receive pointer');
  await snap('home-2d');assert.deepEqual(report.errors,[]);report.fallback={syntheticPremiereOnly:true,tested};console.log('PASS isolated premiere fallback',JSON.stringify(report));break artRun;
 }
 await until(()=>run("!!document.querySelector('#start [data-m=career]')"),'mode');
 // New premieres offer an explicit skip; do not bypass it by activating an obscured control.
 await click('#start [data-premiere-skip],#start button[aria-label*="跳過"],#premiereSkip',true);
 await click('#start [data-m=career]');await until(()=>run("document.body.classList.contains('ready')&&!document.querySelector('#start')"),'career');
 await until(async()=>{await click('#film button:not([data-f])',true);await click('#tut button',true);return !!await pos('[data-p=build]')},'base');await snap('01-base');
 report.header=await run("(()=>{const h=document.querySelector('#menu header'),r=h.getBoundingClientRect();return {h:r.height,w:r.width,offscreen:[...h.querySelectorAll('button,select,input')].filter(e=>e.getClientRects().length).filter(e=>{const r=e.getBoundingClientRect();return r.x< -1||r.right>innerWidth+1}).map(e=>e.innerText||e.outerHTML.slice(0,80))}})()");assert.deepEqual(report.header.offscreen,[],'base controls clipped');
 if(process.argv.includes('--moment')){
  const state=()=>run("(()=>{const s=JSON.parse(localStorage.getItem('far-light-1-career')),c=JSON.parse(s.career);return {funds:c.funds,launches:c.launches,rp:c.rp,stocks:s.world.bases.map(b=>b.plant.kg),played:s.best['film:build_complete']||0}})()");
  await until(()=>pos('#menu header #visualMoment'),'pending milestone header');
  assert.equal(await run("document.querySelector('#visualMoment').dataset.scene"),'build_complete');
  const before=await state();assert.equal(before.played,0);await snap('moment-before');
  await click('#menu header #visualMoment');await until(()=>run("document.body.classList.contains('film') && document.querySelector('#film .cinema-title').textContent.includes('一盞工作燈')"),'correct film');
  await snap('moment-film');await click('#film button:not([data-f])');await until(()=>run("!document.body.classList.contains('film') && document.querySelector('#visualMoment').hidden"),'finished milestone');
  const after=await state();assert.deepEqual(after,{...before,played:1});assert.deepEqual(report.errors,[]);report.milestone={synthetic:true,before,after};console.log('PASS synthetic milestone',JSON.stringify(report));break artRun;
 }
 if(process.argv.includes('--timings'))await sample('base');
 if(process.argv.includes('--settings')){
  const money=async()=>run("(()=>{const c=JSON.parse(JSON.parse(localStorage.getItem('far-light-1-career')).career);return [c.funds,c.launches]})()");
  const read=()=>run("({quality:document.documentElement.dataset.quality,motion:document.documentElement.dataset.motion,selects:[...document.querySelectorAll('[data-visual-quality]')].map(s=>s.value),checks:[...document.querySelectorAll('[data-visual-motion]')].map(s=>s.checked)})");
  const key=async(k,n)=>{for(const type of ['keyDown','keyUp'])await rpc('Input.dispatchKeyEvent',{type,key:k,code:k,windowsVirtualKeyCode:n,nativeVirtualKeyCode:n})};
  const choose=async(k,n)=>{await click('#menu [data-visual-quality]');await key(k,n);await key('Enter',13)};
  const start=await money();await choose('Home',36);await click('#menu [data-visual-motion]');let applied=await read();assert.equal(applied.quality,'low');assert.equal(applied.motion,'reduced');
  assert.ok(applied.selects.length>=2&&applied.selects.every(s=>s==='low')&&applied.checks.every(Boolean));
  await rpc('Page.reload',{ignoreCache:true});await until(()=>pos('#start [data-m=career]'),'reload picker');await click('#start [data-m=career]');await until(()=>run("document.body.classList.contains('ready')&&!document.querySelector('#start')"),'reopened saved career',120000);
  await until(async()=>{await click('#film button:not([data-f])',true);await click('#tut button',true);return !!await pos('#menu [data-visual-quality]')},'settings after reload');
  const resumed=await read(),end=await money();assert.deepEqual(applied,resumed);assert.deepEqual(start,end);report.settings={start,end,applied,resumed};console.log('persisted settings',JSON.stringify(report.settings));
  await choose('End',35);await until(()=>run("document.documentElement.dataset.quality==='cinema'"),'cinema input');await click('#menu [data-visual-motion]');await choose('Home',36);await click('#menu [data-visual-quality]');await key('ArrowDown',40);await key('Enter',13);await until(()=>run("document.documentElement.dataset.quality==='balanced'"),'back to balanced');
 }else if(await pos('#menu [data-visual-motion]')){await click('#menu [data-visual-motion]');assert.equal(await run("document.documentElement.dataset.motion"),'reduced');await click('#menu [data-visual-motion]');}
 await until(async()=>{if(await pos('#hq [data-h=menu]'))return true;await click('#tut button',true);await click('[data-p=yard]',true);await sleep(250);return await pos('#hq [data-h=menu]')},'hq');await snap('02-directorate');
 if(process.argv.includes('--timings'))await sample('hq');await click('#hq [data-h=menu]');
 await until(async()=>{if(await pos('#vab [data-a=launch]'))return true;await click('#tut button',true);await click('[data-p=build]',true);await sleep(250);return await pos('#vab [data-a=launch]')},'VAB');await snap('03-vab');await click('#vab [data-a=launch]');await until(()=>run("document.body.classList.contains('fly') && !!document.querySelector('#hud #alti')?.getClientRects().length"),'pad');await snap('04-flight');
 if(width<=740){
  await run("(()=>{window.uiArtTiming=[];const starts=new WeakMap();document.addEventListener('click',e=>{if(e.target.closest('[data-hud-page]')) starts.set(e,performance.now())},true);document.addEventListener('click',e=>{const b=e.target.closest('[data-hud-page]'),start=starts.get(e);if(!b||start===undefined)return;const key=b.dataset.hudPage,stateMs=performance.now()-start,selected=b.getAttribute('aria-pressed')==='true';requestAnimationFrame(()=>window.uiArtTiming.push({key,stateMs,paintOpportunityMs:performance.now()-start,selected}));})})()");
  for(const [i,key] of ['instruments','actions','fleet','flight'].entries()){await click('[data-hud-page='+key+']');assert.equal(await run("document.querySelector('[data-hud-page="+key+"]').getAttribute('aria-pressed')"),'true');if(i===0)await snap('05-instruments');}await until(()=>run('window.uiArtTiming.length===4'),'instrument feedback');report.hudFeedback=await run('window.uiArtTiming');assert.ok(report.hudFeedback.every(x=>x.selected&&x.stateMs<100),'selected status should update within 100 ms on the actual click');}
 assert.deepEqual(report.errors,[]);console.log('PASS',JSON.stringify(report));
}}finally{console.log('art-ui evidence',dir);ws?.close();app.kill();await writeFile(join(dir,'report.json'),JSON.stringify(report,null,2))}
