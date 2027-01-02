/** Shared cinematic language. Nothing here advances the game clock or grants progress.
 * Authored scenes become a deterministic timeline; camera rigs render the actual
 * supplied model when possible, otherwise an explicitly illustrative postcard. */
import * as T from 'three';
import {mark,wipe} from './free.ts';import {materialMicro} from './textures.ts';
import {getVisualQuality,reducedMotion,visualPreset} from './visual-quality.ts';
import type {Ship} from './stage.ts';
export const CINEMA={sea:0x08121d,ink:0x203748,ivory:0xe9e2d2,amber:0xe7a553,risk:0xd36551,edge:0x88b5dc};
export type Rig='establish'|'subject'|'detail'|'limb'|'pair'|'horizon'|'after';
type Source={shot:string;s:number;t:string};
export interface CinemaCue {id:string;line:number;group:number;rig:Rig;lens:number;transition:'match'|'cut'|'dissolve';transitionS:number;seconds:number;light:'coast'|'studio'|'sun'|'warm'|'night';ease:'smoother';focus:string;audio:number[];guard:'narrative'}
export interface CinemaTake extends Source {cues:CinemaCue[];groupStart:number;groupEnd:number}
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export const ease=(x:number)=>{x=clamp(x);return x*x*x*(x*(x*6-15)+10)};
const kind=(a:string)=>a.split(':')[0];
function cueRig(a:string,j:number,last:boolean):Rig {const k=kind(a);
 if(k==='orbit')return a.endsWith(':pod')?(j===0?'establish':'detail'):a.endsWith(':2')?(j===0?'pair':j===1?'subject':'pair'):j===0?'establish':j%3===1?'subject':'limb';
 if(k==='tower')return j===0?'establish':last?'after':j%2===1?'subject':'detail';
 if(k==='ground')return j===0?'establish':last?'horizon':j%2===1?'subject':'detail';
 if(['launch','return'].includes(k))return j===0?'establish':last?'after':'detail';
 if(['desk','bench','stone','kit','radar','cabin','mess','depot'].includes(k))return j===0?'establish':last?'after':j%2===1?'detail':'subject';
 return j===0?'establish':last?'after':j%2===1?'subject':'horizon';
}
function lighting(shot:string):CinemaCue['light'] {const k=kind(shot);return k==='ground'||k==='orbit'||k==='tower'?'sun':['war','lost'].includes(k)?'night':['desk','stone','kit','radar','bench','cabin','mess','depot'].includes(k)?'studio':k==='return'?'warm':'coast'}
const lens:Record<Rig,number>={establish:32,subject:47,detail:55,limb:35,pair:41,horizon:35,after:43};
export function buildCinemaTimeline(scene:string,source:Source[],at='near'):CinemaTake[]{
 const lines=source.map(l=>({...l,shot:l.shot.replace('~',at),s:Math.max(.5,Number.isFinite(l.s)?l.s:.5)}));
 return lines.map((line,i)=>{
  let start=i,end=i+1;while(start>0&&lines[start-1].shot===line.shot)start--;while(end<lines.length&&lines[end].shot===line.shot)end++;
  const j=i-start,last=i===end-1,rig=cueRig(line.shot,j,last),previous=lines[i-1]?.shot;
  const c=(r:Rig,n:number,seconds:number):CinemaCue=>({id:scene+':'+i+':'+n,line:i,group:start,rig:r,lens:lens[r],transition:n?'cut':!previous?'dissolve':previous===line.shot?'cut':kind(previous)===kind(line.shot)?'match':'dissolve',transitionS:n?.12:previous===line.shot?.16:.32,seconds,light:lighting(line.shot),ease:'smoother',focus:r==='establish'||r==='limb'?'環境尺度':r==='detail'?'裝置／人物動作':r==='pair'?'雙船尺度':r==='after'?'事件餘韻':'實際主體',audio:n||scene==='open'?[]:j===0&&i>0?[523,784]:[],guard:'narrative'});
  // Only when the first/sole caption is long enough to read, reveal a second establishing detail.
  // The same text remains on screen across a cut; total authored display time is unchanged.
  const split=j===0&&line.s>=5.4&&['orbit','ground','tower','launch','return','depot'].includes(kind(line.shot));
  const cues=split?[c(rig,0,line.s*.56),c(line.shot.endsWith(':pod')?'detail':line.shot.includes(':2')?'subject':kind(line.shot)==='orbit'?'limb':kind(line.shot)==='launch'||kind(line.shot)==='return'?'detail':'subject',1,line.s*.44)]:[c(rig,0,line.s)];
  return {...line,cues,groupStart:start,groupEnd:end};
 });
}
export interface CinemaFrame {cue:CinemaCue;progress:number;motion:number;fade:number;reduced:boolean;local:number;whole:number;line:number;shot:string}
export function cinemaFrame(t: CinemaTake[],index:number,seconds:number,reduce=false):CinemaFrame{
 const line=t[index];if(!line)throw Error('Invalid cinematic index');
 const time=Number.isFinite(seconds)?Math.min(line.s,Math.max(0,seconds)):0;let elapsed=time,cue=line.cues[0];for(let j=0;j<line.cues.length;j++){cue=line.cues[j];if(elapsed<cue.seconds||j===line.cues.length-1)break;elapsed-=cue.seconds;}
 const local=time===line.s?1:clamp(elapsed/cue.seconds),previous=t.slice(line.groupStart,index).reduce((n,x)=>n+x.s,0),total=t.slice(line.groupStart,line.groupEnd).reduce((n,x)=>n+x.s,0);
 const fade=reduce?0:cue.transition==='dissolve'?Math.max(0,.46*(1-elapsed/cue.transitionS)) : cue.transition==='match'?Math.max(0,.22*(1-elapsed/cue.transitionS)):0;
 return {cue,progress:local,motion:reduce?.5:ease(local),fade,reduced:reduce,local,whole:index===line.groupEnd-1&&time===line.s?1:clamp((previous+time)/total),line:index,shot:line.shot}
}
export function cinematicManifest(scenes:Record<string,{n:string;l:Source[]}>,at='near'){return Object.fromEntries(Object.entries(scenes).map(([id,s])=>[id,{title:s.n,seconds:s.l.reduce((n,x)=>n+x.s,0),takes:buildCinemaTimeline(id,s.l,at)}]))}
export function finishCamera(c:T.PerspectiveCamera,fov:number,far:number,aspect=c.aspect,portraitExtra=14){c.aspect=Math.max(.1,aspect);c.fov=T.MathUtils.clamp(fov+(c.aspect<1?portraitExtra:0),24,72);c.far=far;c.updateProjectionMatrix();}
export function sceneFill(s:T.Scene,strength:number,near=1){const edge=new T.DirectionalLight(CINEMA.edge,strength),bounce=new T.DirectionalLight(CINEMA.ivory,strength*.34);edge.position.set(3*near,1.5*near,-4*near);bounce.position.set(-1*near,.4*near,4*near);s.add(edge,bounce);return {edge,bounce}}
/** Stylized exterior reconstruction, never used as the physics scene. Geometry entirely authored here.
 * A real provided craft graph is used and disposed through its normal owner. */
export class CinematicFlight{
 private since=mark();scene=new T.Scene();expo=1.12;ready=true;private shipRoot=new T.Group();private flame=new T.Group();private smoke:T.InstancedMesh;private droplets:T.InstancedMesh;private floorLight:T.PointLight;private t=0;private returnMode:boolean;private launchSite=new T.Group();private rings:T.Mesh[]=[];private sky:T.Mesh;
 constructor(name:'launch'|'return',env:T.Texture,ship:Ship|null){
  this.returnMode=name==='return';const s=this.scene;s.background=new T.Color(CINEMA.sea);s.environment=env;s.environmentIntensity=.36;
  // Direction of dawn, viewport-independent sky gradient with layered cloud strata.
  this.sky=new T.Mesh(new T.SphereGeometry(3600,40,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{sun:{value:new T.Vector3(-.53,.19,-.82).normalize()}},vertexShader:'varying vec3 d; void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 d; uniform vec3 sun;
  float f(vec2 p){return sin(p.x*8.+sin(p.y*7.))*sin(p.y*18.+p.x*6.)*.5+sin(p.x*24.+p.y*12.)*.17;}
  void main(){vec3 n=normalize(d);float h=max(0.,n.y);vec3 col=mix(vec3(.18,.24,.33),vec3(.014,.045,.10),pow(h,.52));
  float a=pow(max(0.,dot(n,sun)),8.);col+=vec3(.66,.29,.10)*a*exp(-h*4.);
  float m=smoothstep(.12,.8,f(n.xz/(h+.19)));col=mix(col,vec3(.23,.34,.46),m*.25*smoothstep(.10,.21,h)*(1.-smoothstep(.42,.66,h)));
  float disk=smoothstep(.9993,.99985,dot(n,sun));col+=disk*vec3(2.0,1.4,.74);
  gl_FragColor=vec4(col,1.);}`}));
  s.add(this.sky);
  const water=new T.Mesh(new T.PlaneGeometry(5200,5200).rotateX(-Math.PI/2),new T.ShaderMaterial({uniforms:{time:{value:0}},vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 p; uniform float time;
   float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
   float noise(vec2 p0){vec2 u=floor(p0),v=fract(p0);v=v*v*(3.-2.*v);return mix(mix(hash(u),hash(u+vec2(1,0)),v.x),mix(hash(u+vec2(0,1)),hash(u+1.),v.x),v.y);}
   float wave(vec2 q){float f=noise(q*.13);return sin(q.x*.22+q.y*.35+time*.32+f*6.)*.34+sin(q.x*.38-q.y*.27+f*9.+time*.52)*.22+(noise(q*vec2(.65,1.3)+time*.18)-.5)*.5;}
   void main(){vec2 q=p.xz;vec3 eye=vec3(cameraPosition.x,cameraPosition.y,cameraPosition.z),v=normalize(eye-p);float d=length(eye-p);float atten=1.-smoothstep(0.2,1.8,max(fwidth(q.x),fwidth(q.y)));float f=wave(q)*atten;float slope=wave(q+vec2(.15,0))-wave(q-vec2(.15,0));float sy=wave(q+vec2(0,.15))-wave(q-vec2(0,.15));vec3 n=normalize(vec3(-slope*.4*atten,1.,-sy*.4*atten));float fres=pow(1.-max(0.,dot(v,n)),4.);vec3 light=normalize(vec3(-.53,.19,-.82));float spec=pow(max(0.,dot(reflect(-light,n),v)),56.)*atten;vec3 c=mix(vec3(.015,.038,.054),vec3(.109,.169,.22),.25+fres*.62+f*.13);c+=vec3(.66,.39,.20)*spec*.72;float fog=1.-exp(-d*.00125);c=mix(c,vec3(.15,.19,.23),fog*.92);gl_FragColor=vec4(c,1.);}`}));
  water.name='cinemaWater';water.position.y=-.2;s.add(water);
  const concrete=materialMicro('stone',.25),metal=materialMicro('metal',.6);const steel=new T.MeshStandardMaterial({color:0x536b7b,metalness:.45,roughness:.58,normalMap:metal.normal,roughnessMap:metal.rough,normalScale:new T.Vector2(.26,.26)}),deck=new T.MeshStandardMaterial({color:0x76828a,metalness:.08,roughness:.94,normalMap:concrete.normal,roughnessMap:concrete.rough,normalScale:new T.Vector2(.38,.38)}),ivory=new T.MeshStandardMaterial({color:CINEMA.ivory,roughness:.42,metalness:.3}),amber=new T.MeshStandardMaterial({color:0xc17b35,metalness:.38,roughness:.5}),light=new T.MeshStandardMaterial({color:CINEMA.amber,emissive:CINEMA.amber,emissiveIntensity:1.8});
  const box=(g:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;g.add(o);return o};
  const bar=(g:T.Group,a:T.Vector3,b:T.Vector3,r:number,m:T.Material)=>{const d=new T.Vector3().subVectors(b,a),o=new T.Mesh(new T.CylinderGeometry(r,r,d.length(),7),m);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());o.castShadow=true;g.add(o)};
  const pad=this.launchSite;s.add(pad);
  // Low coastal headlands and breakwater silhouettes break the artificial flat horizon.
  for(let layer=0;layer<2;layer++){const verts:number[]=[],indices:number[]=[];for(let i=0;i<=48;i++){const x=-900+i*37.5,z=-280-layer*240,h=12+layer*13+20*Math.max(0,Math.sin(i*.33+layer*2))+11*Math.sin(i*.71+layer*.9)**2;verts.push(x,-2,z,x,h,z-15+Math.sin(i*.57)*24);if(i<48){const a=i*2;indices.push(a,a+1,a+2,a+2,a+1,a+3);}}const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(indices);geo.computeVertexNormals();const hill=new T.Mesh(geo,new T.MeshBasicMaterial({color:layer?0x3d4b56:0x273c4a,side:T.DoubleSide}));s.add(hill);}
  if(!this.returnMode){box(pad,0,.45,0,70,.9,64,deck);box(pad,-13,.32,-148,11,.64,238,deck);for(let z=-30;z>-258;z-=13)for(const x of [-18.2,-7.8])box(pad,x,.9,z,.18,.5,.18,light);
   for(const x of [-28,-20,20,28]){box(pad,x,.96,9,4.5,.12,.17,steel);box(pad,x,.96,-9,4.5,.12,.17,steel);}for(const x of [-30,30])for(let z=-25;z<=25;z+=10)box(pad,x,.8,z,.27,.9,.27,light);box(pad,0,1,0,24,1.4,24,steel);
   for(const z of [-10,10])for(let x=-22;x<=22;x+=4)box(pad,x,1.9,z,.26,.12,1.8,amber);
   for(const x of [-12,12])for(const z of [-12,12])box(pad,x,1.8,z,.5,.8,.5,light);
   // Four-column service tower with real bracing and catwalk openings.
   const tower=new T.Group();tower.position.set(-11,1.7,-5);pad.add(tower);
   for(const x of [-2.1,2.1])for(const z of [-2.1,2.1])bar(tower,new T.Vector3(x,0,z),new T.Vector3(x,36,z),.22,steel);
   for(let y=0;y<=36;y+=4){for(const z of [-2.1,2.1]){bar(tower,new T.Vector3(-2.1,y,z),new T.Vector3(2.1,y,z),.14,steel);if(y<36)bar(tower,new T.Vector3(-2.1,y,z),new T.Vector3(2.1,y+4,z),.11,steel)}for(const x of [-2.1,2.1]){bar(tower,new T.Vector3(x,y,-2.1),new T.Vector3(x,y,2.1),.14,steel);if(y<36)bar(tower,new T.Vector3(x,y,-2.1),new T.Vector3(x,y+4,2.1),.11,steel)}if(y%8===0){box(tower,0,y+.08,0,5,.16,5,deck);box(tower,2.9,y+.55,0,.1,.9,4.8,amber)}}
   box(tower,5,25,0,10,.55,1.1,ivory);box(tower,6,26,0,.4,1.6,.4,light);
  }else{box(pad,-15,.25,4,11.5,.5,5,steel);box(pad,-15,.72,5.8,2.6,.8,1.8,ivory);box(pad,-15,1.25,5.8,.38,.45,.38,light);box(pad,20,.2,-8,6,.4,3,steel);box(pad,20,.8,-8,.46,1,.46,light)}
  let h=24;if(ship){ship.root.position.sub(ship.c);this.shipRoot.add(ship.root);this.shipRoot.scale.setScalar(h/Math.max(4,ship.h));this.shipRoot.traverse(o=>{if((o as T.Mesh).isMesh){o.castShadow=true;o.receiveShadow=true}})}else{
   // Fallback graphical model; no known actual craft to reconstruct.
   const body=new T.Mesh(new T.CylinderGeometry(1.75,1.75,18,24),ivory);this.shipRoot.add(body);const nose=new T.Mesh(new T.ConeGeometry(1.75,6,24),ivory);nose.position.y=12;this.shipRoot.add(nose);h=24;
  }this.shipRoot.userData.height=h;s.add(this.shipRoot);
  for(let i=0;i<3;i++){const m=new T.Mesh(new T.ConeGeometry(1.7-i*.35,6+i*2,20,1,true).rotateZ(Math.PI),new T.MeshBasicMaterial({color:[0xda7d39,0xffbd60,0xffebbd][i],transparent:true,opacity:.28+i*.24,depthWrite:false,blending:T.AdditiveBlending}));m.position.y=-2.4-i*.4;this.flame.add(m)}s.add(this.flame);
  const puffG=new T.SphereGeometry(1,10,7),puffM=new T.MeshStandardMaterial({color:0x987e63,roughness:1,transparent:true,opacity:.44,depthWrite:false});this.smoke=new T.InstancedMesh(puffG,puffM,getVisualQuality()==='low'?34:70);this.smoke.frustumCulled=false;s.add(this.smoke);
  const dripG=new T.SphereGeometry(1,6,4),dripM=new T.MeshBasicMaterial({color:0xb8dce8,transparent:true,opacity:.70,depthWrite:false});this.droplets=new T.InstancedMesh(dripG,dripM,56);this.droplets.frustumCulled=false;s.add(this.droplets);
  for(let i=0;i<3;i++){const q=new T.Mesh(new T.RingGeometry(1,1.10,72).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xb1d4e1,side:T.DoubleSide,transparent:true,opacity:.5,depthWrite:false}));q.position.y=.01+i*.008;s.add(q);this.rings.push(q)}
  const sun=new T.DirectionalLight(0xffddbd,3.2);sun.position.set(-54,19,-82);sun.target.position.set(0,8,0);sun.castShadow=getVisualQuality()!=='low';const size=visualPreset(getVisualQuality()).shadow;sun.shadow.mapSize.set(size,size);Object.assign(sun.shadow.camera,{left:-44,right:44,top:44,bottom:-44,near:1,far:180});sun.shadow.normalBias=.05;s.add(sun,sun.target,new T.HemisphereLight(0xa9cee6,0x5a5045,1.05));sceneFill(s,1.18,12);const key=new T.DirectionalLight(0xb1ceeb,1.1);key.position.set(65,40,60);s.add(key);
  this.floorLight=new T.PointLight(CINEMA.amber,0,45,1.5);this.floorLight.position.set(0,6,0);s.add(this.floorLight);
 }
 update(dt:number,k:number,cam:T.PerspectiveCamera,frame?:CinemaFrame){
  this.t+=dt;const reduce=frame?.reduced??reducedMotion(),x=clamp(k),m=frame?.motion??ease(x),rig=frame?.cue.rig??'establish';
  const H=this.shipRoot.userData.height as number;
  // Staged, explicitly illustrative silhouette flight/recovery. No vessel state is touched.
  if(this.returnMode){const desc=Math.max(0,1-x/.70);this.shipRoot.position.set(8*desc*desc,(H*.5)+70*desc*desc,-5*desc);this.shipRoot.rotation.set(0,0,.1*desc)}
  else{const launch=Math.max(0,(x-.18)/.82);this.shipRoot.position.set(3*launch*launch,H*.5+1.7+180*launch*launch,-8*launch*launch);this.shipRoot.rotation.z=-.035*launch}
  this.flame.position.copy(this.shipRoot.position);this.flame.position.y-=H*.5;const fire=this.returnMode?x<.69:x>.12;this.flame.visible=fire;this.flame.scale.setScalar(fire?.75+Math.sin(this.t*13)*.06:0);this.floorLight.intensity=fire?80*(1-Math.min(1,this.shipRoot.position.y/200)):0;
  const target=this.shipRoot.position,pose=new T.Object3D(),phase=this.returnMode?Math.max(0,x-.62):Math.max(0,x-.15);
  let j=0;const count=this.smoke.instanceMatrix.count;for(let i=0;i<count;i++){const born=(i/count)*.8,a=(phase-born)*2;if(a<.025||a>1.1)continue;const theta=i*2.399963,r=2.6+a*27;pose.position.set(Math.cos(theta)*r,1.1+a*7.7+Math.sin(i*3)*.4,Math.sin(theta)*r);pose.scale.setScalar(1.8+a*6.4);pose.updateMatrix();this.smoke.setMatrixAt(j++,pose.matrix)}
  this.smoke.count=j;this.smoke.instanceMatrix.needsUpdate=true;
  const wet=this.returnMode&&x>.67;let d=0;for(let i=0;i<56&&wet;i++){const a=(x-.67)*3.4,theta=i*2.399963,r=3+a*(7+(i%5));if(a>1.3)continue;pose.position.set(Math.cos(theta)*r,.18+Math.sin(Math.min(1,a)*Math.PI)*(1+(i%7)*.3),Math.sin(theta)*r);pose.scale.set(.07,.3,.07);pose.updateMatrix();this.droplets.setMatrixAt(d++,pose.matrix)}this.droplets.count=d;this.droplets.instanceMatrix.needsUpdate=true;
  this.rings.forEach((o,i)=>{o.visible=wet;const r= Math.max(.05,(x-.67-i*.03)*55);o.scale.set(r,r,r);(o.material as T.MeshBasicMaterial).opacity=.42*(1-clamp((x-.67)*2.2))});
  const water=this.scene.getObjectByName('cinemaWater') as T.Mesh|undefined;if(water)(water.material as T.ShaderMaterial).uniforms.time.value=this.t;
  if(rig==='detail'){cam.position.set(28-m*6,Math.max(3,target.y-H*.32+2),32-m*5);cam.lookAt(target.x,target.y-H*.24,target.z)}
  else if(rig==='subject'||rig==='after'){cam.position.set(38-m*8,Math.max(5,target.y*.72+3),39+m*5);cam.lookAt(target.x,target.y,target.z)}
  else{cam.position.set(48-m*9,Math.max(7,target.y*.48+2),61-m*9);cam.lookAt(-4,target.y*.82+2,target.z)}
  if(reduce){cam.position.set(125,75,170);cam.lookAt(0,this.returnMode?40:85,0)}
  finishCamera(cam,reduce?52:rig==='detail'?43:rig==='establish'?34:38,5000)
 }
 void(){wipe(this.scene,this.since)}
}
