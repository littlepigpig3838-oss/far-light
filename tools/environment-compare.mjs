// Compare the same shipped file/settings with isolated Chromium profiles. No player data.
import {spawn} from 'node:child_process';
import {mkdtemp,access,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join,resolve,basename,dirname} from 'node:path';import {pathToFileURL} from 'node:url';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=120000){const deadline=Date.now()+ms;while(Date.now()<deadline){const v=await fn().catch(()=>false);if(v)return v;await sleep(140)}throw Error('page state timed out')}
const args=process.argv.slice(2),file=resolve(args.find(x=>!x.startsWith('--'))??'release/遠方有光.html');
const options=[process.env.CHROME,process.env.ProgramFiles&&join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),process.env['ProgramFiles(x86)']&&join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'),'/usr/bin/chromium'].filter(Boolean);
let exe;for(const x of options){try{await access(x);exe=x;break}catch{}}
if(!exe)throw Error('Set CHROME to an installed Chromium executable');await access(file);
const output=await mkdtemp(join(tmpdir(),'far-light-env-shots-')),profile=join(output,'profile'),app=spawn(exe,['--headless=new','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--enable-unsafe-swiftshader','--force-device-scale-factor=1','--window-size=800,600','about:blank'],{windowsHide:true,stdio:'ignore'});let ws;
try{
 const port=await until(async()=>+(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);
 const target=await until(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'));
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej});let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(x=>x.value??x.description).join(' '))};
 function rpc(method,params={}){return new Promise((res,rej)=>{const id=++seq,tm=setTimeout(()=>{pending.delete(id);rej(Error('timeout: '+method))},180000);pending.set(id,m=>{clearTimeout(tm);m.error?rej(Error(m.error.message)):res(m.result)});ws.send(JSON.stringify({method,params,id}))})}
 async function ev(expression){const r=await rpc('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
 const click=s=>ev('document.querySelector('+JSON.stringify(s)+')?.click()');
 await rpc('Runtime.enable');await rpc('Page.enable');await rpc('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});await rpc('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('far-light-1-nofile','1')}catch{}"});

 const {fixture}=await import('./late-fixture.mjs'),{Vessel}=await import('../src/sim/vessel.ts'),{pack}=await import('../src/sim/fleet.ts'),{SAMPLES,clone}=await import('../src/sim/design.ts'),{NEAR,FAR,HOMEB,SUN,DAY}=await import('../src/sim/bodies.ts'),{Vector3}=await import('three'),{createHash}=await import('node:crypto');
 const f=fixture(),slot=JSON.parse(f.slot),t=20*DAY,ships=[];
 slot.world.bases=[];const Y=new Vector3(0,1,0),sun=SUN.pos(t,new Vector3()).sub(NEAR.pos(t,new Vector3())).normalize(),cross=Y.clone().cross(sun).normalize();
 for(const [name,ill] of [['日照月面',.58],['無太陽夜面',-.84]]){
  const d=clone(SAMPLES.find(d=>d.name==='拓荒者'));const v=new Vessel(d);v.body=NEAR;v.t=t;v.phase='landed';v.gear=true;v.board([]);
  const inertial=sun.clone().multiplyScalar(ill).addScaledVector(cross,Math.sqrt(1-ill*ill)).normalize();v.restDir.copy(v.toFixed(inertial));v.restQ.setFromUnitVectors(Y,v.restDir);v.restR=NEAR.radius+NEAR.height(v.restDir)+3;v.r.copy(inertial).multiplyScalar(v.restR);v.advance(.000001);v.restR=NEAR.radius+NEAR.height(v.restDir)+v.bottom()+.04;v.advance(.000001);ships.push(pack(name,d,v));
 }
 if(args.some(a=>a.startsWith('--scenes=')&&a.slice(9).split(',').includes('other-vacuum-night'))){
  // Optional controlled check of the generic WorldGround shader, not the special NEAR shader.
  // Do not alter the standard four-scene performance fixture when this option is absent.
  const body=FAR;if(body.atm||body.gas)throw Error('generic vacuum fixture selected non-vacuum body');
  const d=clone(SAMPLES.find(d=>d.name==='拓荒者')),v=new Vessel(d);v.body=body;v.t=t;v.phase='landed';v.gear=true;v.board([]);
  const S=SUN.pos(t,new Vector3()).sub(body.pos(t,new Vector3())).normalize(),E=Y.clone().cross(S).normalize(),dir=S.clone().multiplyScalar(-.84).addScaledVector(E,Math.sqrt(1-.84*.84)).normalize();
  v.restDir.copy(v.toFixed(dir));v.restQ.setFromUnitVectors(Y,v.restDir);v.restR=body.radius+body.height(v.restDir)+3;v.r.copy(dir).multiplyScalar(v.restR);v.advance(.000001);v.restR=body.radius+body.height(v.restDir)+v.bottom()+.04;v.advance(.000001);
  ships.push(pack('遠月真空低光',d,v));const known=JSON.parse(slot.know);known.level[body.id]='explored';slot.know=JSON.stringify(known);console.log('generic fixture',JSON.stringify({body:body.id,atmosphere:!!body.atm,sunCos:dir.dot(S),radar:v.radar(),phase:v.phase}));
 }
 const d=clone(SAMPLES.find(d=>d.name==='織星'));const v=new Vessel(d);v.body=HOMEB;v.t=t;v.phase='fly';v.orbited=true;v.board([]);const rr=HOMEB.radius+130000,up=SUN.pos(t,new Vector3()).sub(HOMEB.pos(t,new Vector3())).normalize().multiplyScalar(.5).addScaledVector(Y,.866).normalize();v.r.copy(up).multiplyScalar(rr);v.v.copy(Y.clone().cross(up).normalize()).multiplyScalar(Math.sqrt(HOMEB.mu/rr));v.q.setFromUnitVectors(Y,v.v.clone().normalize());v.setPanels(true);ships.push(pack('低軌道',d,v));
 const injected="try{localStorage.setItem('far-light-1-career',"+JSON.stringify(JSON.stringify(slot))+");localStorage.setItem('far-light-1-career-fleet',"+JSON.stringify(JSON.stringify(ships))+");localStorage.setItem('far-light-visual-v1',JSON.stringify({quality:'balanced',motion:'reduced'}));}catch{};window.__frameDraw={draw:0,tris:0};if(globalThis.WebGL2RenderingContext)for(const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){const proto=WebGL2RenderingContext.prototype,f=proto[key];if(typeof f==='function')proto[key]=function(...a){window.__frameDraw.draw++;if(a[0]===4)window.__frameDraw.tris+=Math.floor((key.startsWith('drawElements')?a[1]:a[2])/3)*(key.endsWith('Instanced')?a[key.startsWith('drawElements')?4:3]:1);return f.apply(this,a);}}";
 await rpc('Page.addScriptToEvaluateOnNewDocument',{source:injected});

 const gpu=await ev("(()=>{const c=document.createElement('canvas'),g=c.getContext('webgl2');if(!g)return 'no WebGL2';const e=g.getExtension('WEBGL_debug_renderer_info'),r=e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER);g.getExtension('WEBGL_lose_context')?.loseContext();return r})()");
 const sizeArg=args.find(x=>x.startsWith('--size='))?.slice(7)??'1280x800',[width,height]=sizeArg.split('x').map(Number);
 const frames=Number(args.find(x=>x.startsWith('--frames='))?.slice(9)??180),rounds=Number(args.find(x=>x.startsWith('--rounds='))?.slice(9)??3),only=args.find(x=>x.startsWith('--variants='))?.slice(11).split(',')??['before','after'],select=args.find(x=>x.startsWith('--scenes='))?.slice(9).split(',')??['home-base','moon-day','moon-night','orbit'];
 if(![width,height,frames,rounds].every(x=>Number.isInteger(x)&&x>0))throw Error('invalid frame measurement arguments');
 await rpc('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
 const variants=[['before',resolve('release/遠方有光-玩法驗收基準.html')],['after',file]].filter(([id])=>only.includes(id)),report={frames,rounds,viewport:sizeArg,gpu,synthetic:true,variants:{}};
 const scenes=[['home-base',null],['moon-day','日照月面'],['moon-night','無太陽夜面'],['orbit','低軌道'],['other-vacuum-night','遠月真空低光']].filter(([name])=>select.includes(name));
 for(const [phase,path] of variants){await access(path);const bytes=await readFile(path),sha=createHash('sha256').update(bytes).digest('hex'),entry=join(output,phase+'.html');await writeFile(entry,bytes);report.variants[phase]={sha,scenes:{}};errors.length=0;
  console.log(phase,sha);
  const boot=async(label)=>{const stage=join(output,phase+'-'+label+'.html');await writeFile(stage,bytes);console.log('boot',phase,label);await rpc('Page.navigate',{url:pathToFileURL(stage).href});await until(()=>ev("!!document.querySelector('#start [data-m=career]')"),180000);
    await ev("document.querySelector('#start [data-f=skip],#start [data-premiere-skip],#start [data-skip-premiere]')?.click()");await ev("setTimeout(()=>document.querySelector('#start [data-m=career]').click(),0);true");
    await until(()=>ev("document.body.classList.contains('ready')&&!document.querySelector('#start')"),180000);console.log('ready',phase,label);await ev("document.querySelector('#film button:not([data-f])')?.click();document.querySelector('#tut button')?.click()");};
  const measure=async label=>{await sleep(3500);await ev("document.querySelector('#film button:not([data-f])')?.click();if(document.querySelector('#tut button')?.getClientRects().length)document.querySelector('#tut button').click()");await sleep(350);
    const r=await rpc('Page.captureScreenshot',{format:'png',fromSurface:true});const path=join(output,phase+'-'+label+'.png');await writeFile(path,Buffer.from(r.data,'base64'));const rows=[];
    for(let j=0;j<rounds;j++){const stats=await ev(`new Promise(resolve=>{let a=[],draw=[],tris=[],last=performance.now(),p={...window.__frameDraw};function run(now){if(now>last){a.push(now-last);draw.push(window.__frameDraw.draw-p.draw);tris.push(window.__frameDraw.tris-p.tris);p={...window.__frameDraw};}last=now;if(a.length<${frames})requestAnimationFrame(run);else{a.sort((x,y)=>x-y);const avg=x=>x.reduce((n,i)=>n+i,0)/x.length;resolve({p50:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],frames:a.length,mean:avg(a),over50:a.filter(x=>x>50).length,drawCalls:avg(draw),trianglesApprox:avg(tris),heap:performance.memory?.usedJSHeapSize??null})}}requestAnimationFrame(run)})`);rows.push(stats);}
    const cue=await ev("!!document.querySelector('#lowlight')&&!document.querySelector('#lowlight').hidden");report.variants[phase].scenes[label]={path,rows,lowLightCue:cue};if(label==='other-vacuum-night'&&phase==='after'&&!cue)errors.push('Generic vacuum fixture did not activate its low-light camera cue');report.variants[phase].errors=[...errors];await writeFile(join(output,'report.json'),JSON.stringify(report,null,2));console.log(label,JSON.stringify(rows),path,errors.length?'errors '+errors.length:'no errors');};
  for(const [label,name] of scenes){if(phase==='before'&&label==='home-base'&&args.includes('--skip-before-home'))continue;await boot(label);if(name){
    await ev("if(document.querySelector('#ships').hidden)document.querySelector('[data-b=ships]').click()");await until(()=>ev(`Array.from(document.querySelectorAll('#ships .row')).some(x=>x.textContent.includes(${JSON.stringify(name)}))`));
    await ev(`Array.from(document.querySelectorAll('#ships .row')).find(x=>x.textContent.includes(${JSON.stringify(name)})).querySelector('button').click()`);
    await until(()=>ev("document.querySelector('#menu').style.display==='none'&&document.querySelector('#hud').style.visibility!=='hidden'"));
   }
   await measure(label);
   if(name){await ev("document.querySelector('#menub')?.click();document.querySelector('#pause [data-a=photo]')?.click()");await sleep(450);if(await ev("document.body.classList.contains('lensing')")){const r=await rpc('Page.captureScreenshot',{format:'png',fromSurface:true});const p=join(output,phase+'-'+label+'-photo.png');await writeFile(p,Buffer.from(r.data,'base64'));report.variants[phase].scenes[label].photo=p;if(label==='other-vacuum-night'&&phase==='after'&&!await ev("document.querySelector('#lens').textContent.includes('低光相機影像')"))errors.push('Generic vacuum photo missing low-light camera cue');}else {console.log(label,'photo view not reached; regular gameplay capture retained');if(label==='other-vacuum-night'&&phase==='after')errors.push('Generic vacuum fixture could not enter photo view');}}
  }
  report.variants[phase].errors=[...errors];await writeFile(join(output,'report.json'),JSON.stringify(report,null,2));if(errors.length)console.error('Runtime/shader errors',errors);
 }
 console.log('environment comparison',output);if(Object.values(report.variants).some(x=>x.errors.length))process.exitCode=1;
}finally{ws?.close();app.kill();await sleep(500);if(dirname(resolve(profile))===resolve(output)&&basename(profile)==='profile'&&basename(output).startsWith('far-light-env-shots-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200}).catch(()=>{});}



