// Exhaustive authored cinematic inventory; no renderer or game-state writes.
import test from 'node:test';import assert from 'node:assert/strict';
import {SCENES,LANDS} from '../src/ui/scenes.ts';import {BODY,BODIES} from '../src/sim/bodies.ts';import {CLUES} from '../src/sim/clue.ts';
import {buildCinemaTimeline,cinemaFrame,cinematicManifest} from '../src/render/cinema.ts';
const possible=new Set(['sea','war','radar','desk','base','pad','launch','rival','sat','answer','orbit','ground','tower','return','bench','cabin','depot','mess','kit','stone','fest']);
test('complete 94+ scenes: caption lengths and contiguous groups, deterministic camera cues, accessibility',()=>{
 const before=JSON.stringify(SCENES),m=cinematicManifest(SCENES,'rust');let takes=0,cues=0;assert.ok(Object.keys(m).length>=94);
 for(const [id,{title,seconds,takes:ts}] of Object.entries(m)){
  assert.ok(title&&seconds>0&&ts.length);assert.equal(ts.length,SCENES[id].l.length);takes+=ts.length;
  ts.forEach((l,i)=>{
   const authored=SCENES[id].l[i];assert.equal(l.t,authored.t);assert.equal(l.s,authored.s);assert.equal(l.shot,authored.shot.replace('~','rust'));
   const [kind,body]=l.shot.split(':');assert.ok(possible.has(kind),l.shot);if(body)assert.ok(BODY[body],body);
   assert.equal(l.cues.reduce((s,c)=>s+c.seconds,0).toFixed(6),l.s.toFixed(6));assert.ok(l.groupStart<=i&&i<l.groupEnd);
   for(const c of l.cues){assert.equal(c.line,i);assert.equal(c.group,l.groupStart);assert.ok(c.seconds>=.5&&c.transitionS<=.4&&c.lens>=24&&c.lens<=72&&c.focus&&c.light);assert.equal(c.guard,'narrative');cues++;}
   for(const sec of [-1,0,l.s/2,l.s,l.s+100,NaN])for(const reduced of [false,true]){
    const f=cinemaFrame(ts,i,sec,reduced);for(const x of [f.local,f.motion,f.whole,f.progress])assert.ok(Number.isFinite(x)&&x>=0&&x<=1, id+':'+i);
    assert.ok(f.fade>=0&&f.fade<=.46);if(reduced){assert.equal(f.fade,0);assert.equal(f.motion,.5);}
   }
   assert.equal(cinemaFrame(ts,i,l.s+100).local,1);
  });
 }
 assert.ok(cues>takes,'long captions have multiple separately staged shots');assert.equal(JSON.stringify(SCENES),before);console.log({scenes:Object.keys(m).length,takes,cues});
});
test('every celestial visit, landable body, ancient tower and verified event snapshot is covered',()=>{
 for(const b of BODIES.filter(b=>!b.home&&b.id!=='sun')){assert.ok(SCENES[b.id],b.id);assert.ok(SCENES[b.id].l.some(l=>l.shot==='orbit:'+b.id),b.id);}
 for(const b of BODIES.filter(b=>!b.gas&&!b.home)){assert.ok(LANDS.includes(b.id),b.id);assert.ok(SCENES['land_'+b.id].l.some(l=>l.shot==='ground:'+b.id),b.id);}
 for(const c of CLUES){assert.ok(SCENES['tower_'+c.id].l.every(l=>l.shot==='tower:'+c.body),c.id);}
 for(const id of ['build_complete','new_outpost','discovery','soundings','contract_complete','milestone_complete','personal_complete','end'])assert.ok(SCENES[id],id);
 assert.ok(SCENES.pod.l.some(l=>l.shot==='orbit:home:pod'));
});
test('return to same location starts new group; long captions cut without truncation',()=>{
 const sc=buildCinemaTimeline('test',[{shot:'orbit:near',s:8,t:'A'},{shot:'radar',s:3,t:'B'},{shot:'orbit:near',s:8,t:'C'}]);
 assert.equal(sc[2].groupStart,2);assert.equal(cinemaFrame(sc,2,0).whole,0);
 const edge=sc[0].cues[0].seconds;assert.ok(edge>0);assert.notEqual(cinemaFrame(sc,0,edge-1e-4).cue.id,cinemaFrame(sc,0,edge).cue.id);
 assert.equal(cinemaFrame(sc,0,edge).local,0);assert.equal(cinemaFrame(sc,0,8).whole,1);assert.equal(cinemaFrame(sc,0,edge+1,true).motion,.5);
});
