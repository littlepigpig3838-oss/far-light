/** Disposable renderer-only validation. Not a flight or saved campaign. Uses production
 * Film, Stage, CraftModel, Post, Grade and deterministic source timeline. Live base/pad
 * shots cannot be reconstructed by this harness; those remain actual in-game checks. */
import * as T from 'three';
import {SCENES} from '../src/ui/scenes.ts';import {buildCinemaTimeline,cinemaFrame} from '../src/render/cinema.ts';
import {Film} from '../src/render/film.ts';import {CraftModel} from '../src/render/rocket.ts';import {make} from '../src/sim/design.ts';import {Post} from '../src/render/post.ts';import {Grade} from '../src/render/grade.ts';import {setVisualSettings,type Quality} from '../src/render/visual-quality.ts';
const C=document.createElement('canvas');document.body.append(C);
const r=new T.WebGLRenderer({canvas:C,antialias:false,logarithmicDepthBuffer:true,preserveDrawingBuffer:true});
r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.toneMapping=T.ACESFilmicToneMapping;r.setSize(360,203,false);C.style.width='360px';C.style.height='203px';
const es=new T.Scene();es.add(new T.HemisphereLight(0x9fbad9,0x51433a,1.2));const dome=new T.Mesh(new T.SphereGeometry(10,24,12),new T.MeshBasicMaterial({color:0x627b94,side:T.BackSide}));es.add(dome);const pm=new T.PMREMGenerator(r),env=pm.fromScene(es,.02);pm.dispose();dome.geometry.dispose();(dome.material as T.Material).dispose();
const source=make('電影檢測示意', ['chute'],['pod','dec',['tank2',{p:'ladder',y:-.1,a:0}],['tank4',{p:'leg',y:-.1,a:0,n:4}],'night']);
function ship(){const model=new CraftModel(source,true),box=new T.Box3().setFromObject(model.root);return {root:model.root,h:box.max.y-box.min.y,c:box.getCenter(new T.Vector3())}}
let f:Film|null=null,current='';const grade=new Grade(),post=new Post(r,new T.Scene(),new T.PerspectiveCamera(),{scene:new T.Scene(),camera:new T.Camera()},grade);post.setSize(360,203);
const scratch=document.createElement('canvas');scratch.width=360;scratch.height=203;const g=scratch.getContext('2d',{willReadFrequently:true})!;
const info=document.createElement('p');document.body.append(info);
const wait=()=>new Promise<void>(a=>setTimeout(a,20));
async function sample(id:string,pct:number,quality:Quality='low'){
 setVisualSettings({quality,motion:'normal'});grade.quality(quality,true,false,false);post.quality(quality);
 const t=buildCinemaTimeline(id,SCENES[id].l,'near'),total=t.reduce((s,l)=>s+l.s,0);let local=pct*total,i=0;while(i<t.length-1&&local>t[i].s){local-=t[i].s;i++}const l=t[i],frame=cinemaFrame(t,i,local),shot=frame.shot;
 if(shot==='base'||shot==='pad')return {id,pct,shot,live:true};
 if(current!==id||!f){f?.dispose();f=new Film(env.texture,ship);current=id;}
 const n=i-l.groupStart,of=l.groupEnd-l.groupStart;f.update(.016,shot,frame.whole,360/203,n,of,local/l.s,frame);
 let tries=0;while(!f.ready&&tries++<1800){f.update(.001,shot,frame.whole,360/203,n,of,local/l.s,frame);await wait();}
 if(!f.ready)throw Error('atlas timeout '+id+' '+shot);
 // Local time cues use the same production frame; no renderer calls until after all state updates.
 for(let j=0;j<9;j++)f.update(.12,shot,frame.whole,360/203,n,of,local/l.s,frame);
 post.scene=f.show;post.camera=f.cam;r.toneMappingExposure=f.expo;grade.update(360,203,0,0,0,pct*total);post.render(.016);
 g.drawImage(C,0,0);const d=g.getImageData(0,0,360,203).data;let light=0,dark=0,sum=0,sum2=0,min=255,max=0;for(let j=0;j<d.length;j+=4){const a=.2126*d[j]+.7152*d[j+1]+.0722*d[j+2];sum+=a;sum2+=a*a;min=Math.min(min,a);max=Math.max(max,a);if(a>36)light++;if(a<3)dark++;}
 const len=d.length/4,mean=sum/len,std=Math.sqrt(Math.max(0,sum2/len-mean*mean));info.textContent=id+' '+shot+' '+pct;return {id,pct,shot,cue:frame.cue.rig,live:false,mean,std,light:light/len,dark:dark/len,min,max,render:{...r.info.render},geometry:r.info.memory.geometries,texture:r.info.memory.textures,png:C.toDataURL('image/png')};
}
Object.assign(window,{cinemaSample:sample,cinemaDispose:()=>{f?.dispose();f=null;current='';return {...r.info.memory}}});

