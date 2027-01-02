import * as T from 'three'
import {getVisualQuality,visualPreset,reducedMotion} from './visual-quality.ts'
import {actualCrates,dockReceipts} from '../sim/construction.ts'
import {refineryVisuals} from './refinery.ts'
import {workQueue,roadTree,roadKey,tier} from '../sim/traffic.ts'
import {ground,copy} from './forge.ts'
import {cabin,gantry,habitable} from './habitat.ts'
import { radiusOf,minor,inClass,conveyor,capacity,excursion,autoLines,relief,survey,connected,key as cell,door,catalog,type Town,type Point,type Lot } from '../sim/town.ts'
import { module3,worksRover,tools as modelTools,utilityLines,bake,cat3,disposeGroup } from './village.ts'
export type ViewPose={yaw:number,pitch:number,zoom:number,tx:number,tz:number,watch:number}
export function panorama(host:HTMLElement,t:Town,click:(x:number,z:number)=>void,hover:(x:number,z:number)=>void,zones:{x:number,z:number,r:number}[]=[],room=()=>60000){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
 const quality=visualPreset(getVisualQuality());renderer.setPixelRatio(Math.min(quality.maxRatio,devicePixelRatio));renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.13
 renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.type=T.PCFSoftShadowMap
 const canvas=renderer.domElement;host.prepend(canvas)
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,140);scene.background=new T.Color(0x203748)
 let envTex:T.WebGLRenderTarget
 { const es = new T.Scene(), m = new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 p; void main() { float y = normalize(p).y; gl_FragColor = vec4(mix(mix(vec3(.75, .82, .9), vec3(.2, .36, .7), smoothstep(0., .7, y)), vec3(.2, .18, .15), smoothstep(.02, -.05, y)), 1.); }' })); es.add(m); const pm=new T.PMREMGenerator(renderer);envTex=pm.fromScene(es,.02);scene.environment=envTex.texture;pm.dispose();m.geometry.dispose();m.material.dispose(); }
 scene.environmentIntensity=.44
 const sky=new T.HemisphereLight(0xb4c8df,0x877462,.75);scene.add(sky)
 // Bounded, screen-stable approximated light spill: two emissive ground pools plus real lit windows. Avoid multiplying PBR shading cost on every building.
 const spillGeo=new T.PlaneGeometry(3.8,3.8);spillGeo.rotateX(-Math.PI/2);const spillMat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 v;void main(){float r=length((v-.5)*2.);float a=pow(max(0.,1.-r),2.0)*.65;gl_FragColor=vec4(.79,.36,.11,a);}' });
 const localLamps=Array.from({length:2},()=>{const a=new T.Mesh(spillGeo,spillMat);a.visible=false;scene.add(a);return a});const cinemaSpill=getVisualQuality()==='cinema'?new T.PointLight(0xffbe78,0,6,2):undefined;if(cinemaSpill)scene.add(cinemaSpill)
 const sun=new T.DirectionalLight(0xffe9cc,2.65);scene.add(sun)
 sun.position.set(-21,14,10);sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-23,right:23,top:24,bottom:-24,far:85})
 const shadowSize=getVisualQuality()==='cinema'?quality.shadow:getVisualQuality()==='low'?768:1536;sun.shadow.mapSize.set(shadowSize,shadowSize);sun.shadow.bias=-.00035;sun.shadow.normalBias=.016
 const terrain=new T.Group(),blocks=new T.Group(),folk=new T.Group(),cursor=new T.Group()
 const refinery=refineryVisuals();scene.add(terrain,blocks,folk,cursor,refinery.group)
 // Grounded contact shadow pool for moving actors. Static buildings still cast real directional shadows.
 const shadeGeo=new T.PlaneGeometry(1,1);shadeGeo.rotateX(-Math.PI/2);const shadeMat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 v;void main(){float a=pow(max(0.,1.-length((v-.5)*2.)),1.6)*.55;gl_FragColor=vec4(.008,.016,.026,a);}' });
 const contact=new T.InstancedMesh(shadeGeo,shadeMat,64);contact.count=0;contact.frustumCulled=false;contact.instanceMatrix.setUsage(T.DynamicDrawUsage);contact.renderOrder=2;scene.add(contact); const foot=new T.Object3D()
 const waste=new Set<T.Material>()
 function mat(c:number){const a=new T.MeshStandardMaterial({color:c,roughness:1});waste.add(a);return a}
 const soil=copy(ground('regolith')),detail=copy(ground('rock',false))
 soil.repeat.set(6,6);detail.repeat.set(25,25)
 const dust=mat(0xd4cdc2),stone=mat(0x77736f)
 dust.map=soil;dust.bumpMap=detail;dust.bumpScale=.26
 const bound=radiusOf(t),span=Math.max(130,bound*2+18);const landMesh=new T.PlaneGeometry(span,span,260,260);landMesh.rotateX(-Math.PI/2)
 const height=(x:number,z:number)=>relief(t,x,z)
 const pos=landMesh.attributes.position
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i),r=Math.max(Math.abs(x),Math.abs(z))
  const h=Math.sin(x*.41+Math.cos(z*.36))*.34+Math.sin(z*.8+x*.31)*.16+Math.sin(z*.158)*.66
  pos.setY(i,height(x,z)+(r<=bound?0:(h+.38)*Math.min(1,(r-bound)/6)+Math.max(0,r-bound-3)*(.13+.11*Math.sin(x*.08+z*.14))))
 }
 landMesh.computeVertexNormals()
 const floor=new T.Mesh(landMesh,dust);floor.receiveShadow=true;terrain.add(floor)
 const stoneMesh=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),stone,1850),pad=new T.Object3D()
 let seed=112
 const rng=()=> (seed=seed*16807%2147483647)/2147483647
 for(let i=0;i<1850;i++){
  const X=rng()*44-22,Z=rng()*44-22
  const r=(Math.max(Math.abs(X),Math.abs(Z))>16?.08+rng()**3*.61:.012+rng()**6*.068)
  pad.position.set(X,height(X,Z),Z);pad.scale.set(r,r*.56,r*.85);pad.rotation.set(rng(),X,.6);pad.updateMatrix();stoneMesh.setMatrixAt(i,pad.matrix)
 }
 stoneMesh.receiveShadow=stoneMesh.castShadow=true;terrain.add(stoneMesh)
 const warn=mat(0xe79737)
 for(const p of zones){
  const geo=new T.RingGeometry(p.r-.075,p.r,48).rotateX(-Math.PI/2)
  const verts=geo.attributes.position
  for(let i=0;i<verts.count;i++)verts.setY(i,height(p.x+verts.getX(i),p.z+verts.getZ(i))+.09)
  const ring=new T.Mesh(geo,warn);ring.position.set(p.x,0,p.z);terrain.add(ring)
 }
 const grid=new T.GridHelper(bound*2-1,bound*2-1,0xc4eced,0xe5e7ec)
 const gridPoints:T.Vector3[]=[]
 const extent=2*bound-1,steps=bound>32?1:3;
 for(let j=0;j<=extent;j++)for(let i=0;i<extent*steps;i++)for(const swap of [true,false])for(const k of [0,1]){
  const a=j-extent/2,b=(i+k)/steps-extent/2,x=swap?a:b,z=swap?b:a
  gridPoints.push(new T.Vector3(x,height(x,z)+.035,z))
 }
 grid.geometry.dispose();grid.geometry=new T.BufferGeometry().setFromPoints(gridPoints)
 grid.material.transparent=true;grid.material.opacity=.15;grid.visible=false;terrain.add(grid)
 let yaw=.47,pitch=.51,zoom=13,tx=0,tz=0,W=0,H=0
 const adjust=()=>{
  W=host.clientWidth;H=host.clientHeight;if(!W||!H)return
  if(canvas.clientWidth!==W||canvas.clientHeight!==H||canvas.width<1)renderer.setSize(W,H)
  const R=zoom*Math.max(.7,W/H)/2
  Object.assign(camera,{left:-R,right:R,top:R*H/W,bottom:-R*H/W})
  const v=48*Math.cos(pitch)
  const altitude=height(tx,tz)
  camera.position.set(tx+v*Math.sin(yaw),altitude+48*Math.sin(pitch),tz+v*Math.cos(yaw))
  camera.lookAt(tx,altitude,tz);camera.updateProjectionMatrix();camera.updateMatrixWorld()
 }
 renderer.setSize(host.clientWidth,host.clientHeight)
 const resize=new ResizeObserver(()=>{renderer.setSize(host.clientWidth,host.clientHeight);adjust()})
 resize.observe(host);adjust()
 function focus(p:Point,close=false){tx=p.x;tz=p.z;if(close)zoom=7;adjust()}
 const ray=new T.Raycaster(),land=new T.Plane(new T.Vector3(0,1,0),0),o=new T.Vector3()
 let drag:{x:number,y:number,tx:number,tz:number,yaw:number,pitch:number,turn:boolean}|undefined
 let fine=false
 function point(e:PointerEvent){
  const r=canvas.getBoundingClientRect()
  ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera)
  ray.ray.intersectPlane(land,o)
  const shift=ray.ray.direction
  for(let i=0;i<6;i++)o.addScaledVector(shift,(height(o.x,o.z)-o.y)/shift.y)
  const scale=fine?10:1
  return [Math.round(o.x*scale)/scale,Math.round(o.z*scale)/scale] as const
 }
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,tx,tz,yaw,pitch,turn:e.button===2||e.shiftKey}}
 canvas.onpointermove=e=>{
  if(!drag){hover(...point(e));return}
  const x=e.clientX-drag.x,y=e.clientY-drag.y
  if(drag.turn){yaw=drag.yaw-x*.008;pitch=T.MathUtils.clamp(drag.pitch+y*.006,.22,1.52)}
  else{
   const k=(camera.right-camera.left)/W
   tx=T.MathUtils.clamp(drag.tx-k*(x*Math.cos(yaw)+y*Math.sin(yaw)/Math.sin(pitch)),2-bound,bound-2)
   tz=T.MathUtils.clamp(drag.tz+k*(x*Math.sin(yaw)-y*Math.cos(yaw)/Math.sin(pitch)),2-bound,bound-2)
  }
  adjust()
 }
 canvas.onpointercancel=()=>drag=undefined
 canvas.onpointerup=e=>{
  if(drag&&!drag.turn&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)click(...point(e))
  drag=undefined
 }
 function wheel(n:number){zoom=T.MathUtils.clamp(zoom*n,2.65,Math.max(42,bound*2.5));adjust()}
 canvas.onwheel=e=>{e.preventDefault();wheel(Math.exp(e.deltaY*.001))}
 const good=new T.MeshBasicMaterial({color:0x52ffc7,opacity:.55,transparent:true}),bad=good.clone()
 bad.color.setHex(0xff5e54)
 let preview=''
 function ghost(l?:Lot,error=false){
  grid.visible=!!l&&!fine
  const key=l?[l.k,l.r,error].join():''
  if(key!==preview){
   disposeGroup(cursor);preview=key
   if(l){
    const g=module3({...l,x:0,z:0,left:0})
    g.traverse(m=>{if(m instanceof T.Mesh){m.material=error?bad:good;m.castShadow=false}})
    cursor.add(g)
   }
  }
  if(l)cursor.position.set(l.x,survey(t,l).base+.04,l.z)
 }
 const pavement=mat(0x6c7479),marking=mat(0xb5a995);pavement.bumpMap=detail;pavement.bumpScale=.06
 const road=new T.Group()
 const paths=new Set<string>()
 function pave(path:Point[]){
  for(const p of path){
   const key=roadKey(p)
   if(paths.has(key))continue;paths.add(key)
   const tile=new T.PlaneGeometry(.988,.988,3,3).rotateX(-Math.PI/2)
   const verts=tile.attributes.position
   for(let i=0;i<verts.count;i++)verts.setY(i,height(p.x+verts.getX(i),p.z+verts.getZ(i))+.038)
   tile.computeVertexNormals()
   const a=new T.Mesh(tile,pavement);a.position.set(p.x,0,p.z);road.add(a);if((p.x+p.z)%3===0){for(const d of [-1,1]){const edge=new T.Mesh(new T.BoxGeometry(.085,.024,.18),marking);edge.position.set(p.x+d*.38,height(p.x+d*.38,p.z)+.061,p.z);road.add(edge)}}
  }
 }
 const sketch=new T.Group();scene.add(sketch)
 function layout(points?:Point[],cable=false){
  disposeGroup(sketch);grid.visible=!!points
  if(points)sketch.add(utilityLines(points,(x,z)=>height(x,z)+.13,()=>true,cable))
 }
 let reply=-1e5
 let animate:((dt:number,time:number)=>void)[]=[],watch=0
 const hud=document.createElement('div');hud.className='vtags';host.append(hud)
 const planted=new Map<number,{m:T.Group,time:number,l:Lot,on:boolean,occupied:number,working:boolean,detail?:T.Group}>()
 let vehicleAnimation=true,viewKey='',sceneGeneration=0
 const vehicleBodies:T.Group[]=[];const districtTraffic=new T.Group();scene.add(districtTraffic)
 let farMoves:((u:number)=>void)[]=[];const lampRoad=mat(0xf2b96b),lampCrew=mat(0x9fe2d0)
 // The map symbols are solid silhouettes sharing geometry and draw calls, not thousands of miniature flight parts.
 let shells:T.InstancedMesh|undefined,roofs:T.InstancedMesh|undefined,signs:T.InstancedMesh|undefined
 const symbolStone=new T.MeshStandardMaterial({roughness:.88}),symbolRoof=new T.MeshStandardMaterial({roughness:.76})
 const symbolLight=new T.MeshBasicMaterial(),symbolPad=new T.Object3D(),tint=new T.Color(),projected=new T.Vector3()
 function releaseSymbols(){for(const mesh of [shells,roofs,signs])if(mesh){scene.remove(mesh);mesh.geometry.dispose();mesh.dispose()}}
 function symbols(n:number){releaseSymbols();shells=new T.InstancedMesh(new T.BoxGeometry(1,1,1),symbolStone,n);roofs=new T.InstancedMesh(new T.CylinderGeometry(.45,.61,1,8),symbolRoof,n);signs=new T.InstancedMesh(new T.BoxGeometry(1,1,1),symbolLight,n)
  for(const mesh of [shells,roofs,signs]){mesh.count=0;mesh.frustumCulled=false;scene.add(mesh)}
 }
 function redrawLod(){
  const key=[tx,tz,zoom,yaw,pitch,W,H,sceneGeneration,openId].join('|');if(key===viewKey||!shells||!roofs||!signs)return;viewKey=key
  const level=tier(zoom),marginX=4/Math.max(1,camera.right),marginY=4/Math.max(1,camera.top)
  refinery.sync(t,{x:tx,z:tz},Math.hypot(camera.right,camera.top/Math.max(.17,Math.sin(pitch)))+4)
  const lamps: {dist:number,l:Lot,y:number}[]=[];let count=0;for(const obj of planted.values()){
   const {m,l,on}=obj;projected.set(l.x,m.position.y+.8,l.z).project(camera)
   const inView=Math.abs(projected.x)<=1+marginX&&Math.abs(projected.y)<=1+marginY&&Math.abs(projected.z)<1.05
   const detailed=inView&&level==='near'&&openId!==l.id
   m.visible=detailed
   if(detailed&&on&&t.sun===0&&(obj.occupied>0||![1,12,13,20,31,32].includes(l.k)))lamps.push({dist:Math.hypot(l.x-tx,l.z-tz),l,y:m.position.y});
   if(detailed&&!obj.detail){obj.detail=module3({...l,x:0,z:0},on);m.add(obj.detail)}
   if(!inView||detailed||openId===l.id)continue
   const y=m.position.y+.2,h=l.left||l.build?.pending? .38 : [9,23,25].includes(l.k)?2.8:[12,16,29,30].includes(l.k)?1.85:[1,20,22,31].includes(l.k)?.55:1.1
   const angle=l.r*Math.PI/2;symbolPad.rotation.set(0,angle,0);symbolPad.position.set(l.x,y+h/2,l.z);symbolPad.scale.set(1.95,h,1.48);symbolPad.updateMatrix();shells.setMatrixAt(count,symbolPad.matrix)
   shells.setColorAt(count,tint.setHex(l.left?0xa37b45:[0xe7d9c1,0x376ca0,0xe6ded4,0x648aa4,0x63a58c,0xcbd7d7,0xaaa08e][l.k%7]))
   symbolPad.position.y=y+h+.15;symbolPad.scale.set(l.k===1?3.4:1.65,.3,l.k===1?1.1:1.5);symbolPad.updateMatrix();roofs.setMatrixAt(count,symbolPad.matrix);roofs.setColorAt(count,tint.setHex(l.k===1?0x2d526c:0x737f83))
   symbolPad.position.set(l.x+.85*Math.sin(angle),y+.22,l.z+.85*Math.cos(angle));const occupied=[2,24,25].includes(l.k)?obj.occupied:Number(on);symbolPad.scale.set(.25+.3*occupied,.25+.18*occupied,.32);symbolPad.updateMatrix();signs.setMatrixAt(count,symbolPad.matrix);signs.setColorAt(count,tint.setHex(!on?0x555e65:!occupied?0x848e8d:t.sun===0?0xffd57d:0xb5d3b6));count++
  }
  lamps.sort((a,b)=>a.dist-b.dist);for(let i=0;i<localLamps.length;i++){const light=localLamps[i],site=lamps[i];light.visible=!!site;if(site){const d=door(site.l),x=site.l.x*.35+d.x*.65,z=site.l.z*.35+d.z*.65;light.position.set(x,height(x,z)+.08,z)}}
  if(cinemaSpill){const a=lamps[0];cinemaSpill.intensity=a?4.25:0;if(a){const d=door(a.l);cinemaSpill.position.set((a.l.x+d.x)/2,a.y+1.48,(a.l.z+d.z)/2)}}
  for(const m of [shells,roofs,signs]){m.count=count;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
  // Offscreen full models are bounded even after panning an entire late-game city.
  let cached=0;for(const a of planted.values())if(a.detail)cached++
  if(cached>64)for(const a of planted.values())if(a.detail&&!a.m.visible){disposeGroup(a.detail);a.m.remove(a.detail);delete a.detail;if(--cached<=48)break}
  stoneMesh.visible=level!=='far';sun.castShadow=level==='near';renderer.shadowMap.needsUpdate=true
 }
 const labels:{x:number,y:number,w:number}[]=[]
 let visibleIds=new Set<number>()
 function track(id:number){
  expose(-1);watch=id
  if(id>0&&!visibleIds.has(id)){lastScene='';refresh()}
  if(id){pitch=.38;wheel(4.5/zoom)}
 }
 const populationPresent=()=>t.cats.length>0&&(t.food>0||capacity(t).grown>0||!!t.packed)
 let openId=-1
 const cut=new T.Group();scene.add(cut)
 function expose(id:number){
  if(openId===id)return
  const old=planted.get(openId)
  if(old)old.m.visible=true
  disposeGroup(cut);openId=-1
  const lot=t.lots.find(l=>l.id===id),obj=planted.get(id)
  if(lot&&obj&&habitable(lot)){
   const shell=cabin(lot,capacity(t).active.includes(lot),!t.blackout&&populationPresent(),t.awards)
   shell.position.y=obj.m.position.y;cut.add(shell);obj.m.visible=false;openId=id
  }
  renderer.shadowMap.needsUpdate=true
 }
 function inspect(id:number){
  if(id<0&&watch)return
  watch=0
  expose(id)
  const lot=t.lots.find(l=>l.id===openId)
  if(lot){yaw=lot.r*Math.PI/2+.22;pitch=.89;zoom=4.05;focus(lot)}
 }
 let lastScene='',receiptKey='',receiptSince=performance.now()
 function refresh(){
  const plan=conveyor(t,room())
  const state=JSON.stringify([t.refinery,t.surfaceMelter,t.portVisit,t.age,t.manifest,t.cats.filter(a=>minor(t,a)).length,t.fuelLines,t.awards,t.lesson,t.sun,t.lots,t.service?.phase,t.service?.kind,t.service?.n,t.traffic,t.belts,plan.loads.map(m=>[m.lot.id,m.inbound]),!!t.food,!!t.packed,t.cats.length,t.cats.slice(0,32),t.cats.find(a=>a.id===watch),t.pipes,t.cables,t.replay,t.visits,!!t.visitor,!!t.blackout,t.topic,t.study,capacity(t).farms.map(l=>l.id),t.visitor&&excursion(t)])
  if(state===lastScene)return
  const rk=JSON.stringify([t.age,t.manifest,t.traffic?.lastDrop]);if(rk!==receiptKey){receiptKey=rk;receiptSince=performance.now()}
  const reopen=openId
  expose(-1)
  const night=t.sun===0
  sun.color.setHex(night?0x7e9fcf:0xffe9cc);
  (scene.background as T.Color).setHex(night?0x08121d:0x203748);renderer.toneMappingExposure=night?1.18:1.09
  sun.intensity=night?.68:2.65
  sky.intensity=night?.47:.75
  scene.environmentIntensity=night?.30:.50
  lastScene=state;renderer.shadowMap.needsUpdate=true
  animate=[];farMoves=[];disposeGroup(districtTraffic);vehicleBodies.length=0;sceneGeneration++;if(watch&&watch!==-2&&watch!==-3&&!t.cats.some(c=>c.id===watch)&&!(watch===-1&&t.visitor))watch=0;hud.replaceChildren();disposeGroup(folk);paths.clear();disposeGroup(blocks)
  const r=capacity(t),hub=t.lots[0]
  const cache=new Map<string,Point[]>(),trees=new Map<number,ReturnType<typeof roadTree>>()
  function pathTo(a:Lot,b:Lot){
   const id=a.id+':'+b.id
   let path=cache.get(id)
   if(!path){
    let tree=trees.get(a.id);if(!tree){tree=roadTree(t.lots,door(a),bound);trees.set(a.id,tree)}path=tree(door(b))
    cache.set(id,path)
    if(a!==b)cache.set(b.id+':'+a.id,path.slice().reverse())
   }
   return path
  }
  for(const id of planted.keys())if(!t.lots.some(l=>l.id===id))planted.delete(id)
  symbols(t.lots.length);const active=new Set(r.active);let housed=t.cats.length+(t.visitor?1:0)
  for(const l of t.lots){
   const g=new T.Group();g.position.set(l.x,0,l.z)
   g.position.y=survey(t,l).base
   if(g.position.y!==0||height(l.x,l.z)!==0){
    for(const a of [-1,1])for(const b of [-1,1]){
     const x=l.x+(l.r%2?.88:1)*a,z=l.z+(l.r%2?1:.88)*b
     const len=Math.max(.02,g.position.y-height(x,z)+.09)
     const strut=new T.Mesh(new T.CylinderGeometry(.077,.125,len,8),stone)
     strut.position.set(x,g.position.y-len/2,z);road.add(strut)
    }
   }
   blocks.add(g);pave(t.traffic?.roads.length?[]:pathTo(hub,l))
   const beds=active.has(l)?(l.k===2?2+Number(!!l.chambers):l.k===24?8:l.k===25?24:0):0,occupied=beds?Math.min(beds,housed)/beds:0;housed-=occupied*beds
   const old=planted.get(l.id);planted.set(l.id,{m:g,l,on:active.has(l),occupied,working:active.has(l)&&(l.k===11?room()>=32:l.k===23?!!t.airFeed:l.k===3&&r.ice>0),time:old&&old.m.userData.left===l.left?old.time:performance.now()})
   g.userData.left=l.left
   if(l.k===9&&r.active.includes(l)){
    const pulse=new T.PointLight(0x78cfd4,0,3.8);pulse.position.y=2.8;g.add(pulse)
    animate.push((_,a)=>{
     const t=a-reply
     pulse.intensity=t>=0&&t<3?Math.pow(Math.sin(t*Math.PI/1.5),4)*(reducedMotion()?6:13):.65
    })
   }
  }
  if(t.traffic?.roads.length)pave(t.traffic.roads)
  if(reopen>=0)expose(reopen)
  if(t.belts?.length)gantry(t,plan,blocks,animate,receiptSince/1000)
  const homes=r.at(2),classroom=t.lesson?r.at(18)[0]??r.at(5)[0]:undefined,lab=r.at(5).slice(classroom?.k===5?1:0),farm=[...new Set(r.farms)],halls=r.at(8)
  const arrived=new Set<number>()
  let teaching=false
  const seating=new Map(halls.map(h=>[h,new Set<number>()]))
  const sites=workQueue(t)
  const network=connected(t)
  const utility=utilityLines(t.pipes??autoLines(t),height,p=>!t.pipes||network.has(cell(p)))
  utility.position.y=-.108
  blocks.add(utility)
  if(t.fuelLines?.length){
   const open=connected(t,'fuelLines')
   const net=utilityLines(t.fuelLines,(x,z)=>height(x-.21,z-.21),p=>open.has(cell(p)),true,true)
   net.position.set(-.21,-.054,-.21);blocks.add(net)
  }
  if(t.cables){
   const live=connected(t,'cables')
   const cables=utilityLines(t.cables,(x,z)=>height(x+.21,z+.21),p=>live.has(cell(p)),true)
   cables.position.set(.21,-.106,.21);blocks.add(cables)
  }
  if(t.surfaceMelter){
   const rig=new T.Group(),a=modelTools(rig);rig.name='回收式表層融冰器';const x=hub.x+2.2,z=hub.z-.9;rig.position.set(x,height(x,z)+.02,z)
   a.box(0x37454d,0,.11,0,1.10,.17,.78);a.tube(0xc7e5e3,-.21,.48,0,.27,.63,.23);a.box(t.surfaceMelter.enabled?0x58acb4:0x777677,.28,.30,0,.43,.38,.6);for(let i=0;i<4;i++)a.box(0x99cbd4,.19+i*.083,.57,0,.035,.17,.58);bake(rig);blocks.add(rig)
  }
  const port=t.portVisit
  if(port?.day===t.age){
   const shuttle=new T.Group(),a=modelTools(shuttle);shuttle.name='本日靠港實錄';const berth=t.lots.find(l=>l.id===(port.dock??0))??hub,x=berth.x+2.7,z=berth.z+2.7
   a.tube(0xeeebe1,0,.8,0,.52,1.1,.41);a.tube(0x768c97,0,1.50,0,.41,.36,.16);a.box(0x304c60,0,1.12,.39,.54,.29,.1)
   for(const s of [-1,1]){a.box(0xba854d,s*.52,.49,0,.50,.11,.5);a.tube(0x42484b,s*.68,.28,0,.06,.46);a.box(0xb1bac0,s*.68,.055,0,.34,.07,.34)}
   bake(shuttle);folk.add(shuttle);vehicleBodies.push(shuttle);animate.push(()=>{const v=(performance.now()-receiptSince)/1000,h=v<2?(2-v)**2:v<5?0:(v-5)**2;shuttle.visible=vehicleAnimation&&v<8;shuttle.position.set(x,height(x,z)+h,z)})
  }
  const depot=r.at(14)[0]
  if(!depot&&watch===-3)watch=0
  const clocks=['rover','helper'].map((_,i)=>actualCrates(t,i?'helper':'rover').map(m=>{const l=t.lots.find(l=>l.id===m.id);return l?pathTo(hub,l):[]}).filter(p=>p.length>1))
  const routes=clocks.flat(),spanOf=(way:Point[])=>2*(way.length-1)+4
  const delay=clocks[0].reduce((n,p)=>n+spanOf(p),0)
  const elapsed=()=>Math.max(0,(performance.now()-receiptSince)*.001*1.17)

  for(let slot=0;slot<(depot?2:1);slot++){
   const target=-2-slot,park=slot?door(depot):{x:-.92,z:2}
   const truck=worksRover()
   folk.add(truck.g);vehicleBodies.push(truck.g)
   animate.push(()=>{
    if(!vehicleAnimation)return
    let phase=elapsed()-(slot?delay:0),way:Point[]=[];
    for(const leg of clocks[slot]){if(phase<spanOf(leg)){way=leg;break}phase-=spanOf(leg)}
    const travelled=elapsed(),end=way.length-1,back=phase>end+2
    if(end<1||phase<0){
     const m=truck.g;m.position.set(park.x,height(park.x,park.z)+.04,park.z);m.rotation.y=Math.PI/2;truck.pose(0,false,0)
     if(watch===target&&!drag){tx=park.x;tz=park.z;pitch=.67;adjust()}return
    }
    const u=back?Math.max(0,2*end+2-phase):Math.min(end,phase)
    const a=way[Math.floor(u)],b=way[Math.ceil(u)],x=a.x+(b.x-a.x)*(u%1),z=a.z+(b.z-a.z)*(u%1)
    const m=truck.g

    m.position.set(x,height(x,z)+.057,z)
    if(a!==b)m.rotation.y=Math.atan2(b.x-a.x,b.z-a.z)+(back?Math.PI:0)
    m.rotation.x=Math.atan((height(x-.3*Math.sin(m.rotation.y),z-.3*Math.cos(m.rotation.y))-height(x+.3*Math.sin(m.rotation.y),z+.3*Math.cos(m.rotation.y)))/.6)
    truck.pose(end?travelled:0,!!end&&phase<end+1,end&&phase>end&&!back?Math.sin((phase-end)*Math.PI/2):0)
    if(watch===target&&!drag){tx=x;tz=z;pitch=.67;adjust()}
   })
  }
  // One far-view marker per occupied commuter corridor, not one mesh per inhabitant.
  const corridor=(path:Point[],i:number,material:T.Material,fixed=false)=>{
   if(!path.length)return;const mark=new T.Mesh(new T.BoxGeometry(.7,.32,.46),material);districtTraffic.add(mark)
   const arrive=(u:number)=>{const last=path.length-1,use=last?(fixed?0:Math.abs((u*.9+i*3.7)%(2*last)-last)):0,j=Math.floor(use),a=path[j],b=path[Math.min(last,j+1)],x=a.x+(b.x-a.x)*(use-j),z=a.z+(b.z-a.z)*(use-j);mark.position.set(x,height(x,z)+.25,z);if(a!==b)mark.rotation.y=Math.atan2(b.x-a.x,b.z-a.z)}
   arrive(0);if(!fixed)farMoves.push(arrive)
  }
  for(let i=0;i<Math.min(5,homes.length,Math.ceil(t.cats.length/2));i++)corridor(pathTo(homes[i],r.at(4)[i%Math.max(1,r.at(4).length)]??hub),i,lampCrew)
  for(const p of routes.slice(0,2))corridor([p.at(-1)!],0,lampRoad,true)
  const freight=t.traffic?.run;if(freight?.path[freight.at])corridor([freight.path[freight.at]],0,lampRoad,true)
  if(freight){const p=freight.path[freight.at];if(p){const truck=worksRover();truck.g.position.set(p.x,height(p.x,p.z)+.06,p.z);truck.pose(0,freight.loaded>0,0);folk.add(truck.g);vehicleBodies.push(truck.g)}}
  for(const body of vehicleBodies)body.visible=vehicleAnimation
  const service=t.service
  // An outside party appears on the ground only during its confirmed stay. These are visual representatives, not residents or additional receipts.
  if(service?.phase==='stay'&&service.n>0){
   const dest=r.at(({tour:8,lab:5,mentor:18,academy:18,rescue:19,resettle:2} as const)[service.kind])[0]??hub
   const walk=pathTo(hub,dest),len=walk.length-1
   if(len>=0){for(let i=0;i<Math.min(service.n,5);i++){
    const guest=cat3(105+i,i%3);guest.root.scale.setScalar(.73);folk.add(guest.root)
    let u=service.streak>1?len:0
    animate.push((dt,time)=>{if(tier(zoom)!=='near'){guest.root.visible=false;return}guest.root.visible=true;u=Math.min(len,u+dt*(.9+i*.04))
     const at=walk[Math.floor(u)],to=walk[Math.ceil(u)],x=at.x+(to.x-at.x)*(u%1)+.11*(i%3-1),z=at.z+(to.z-at.z)*(u%1)+.14*Math.floor(i/3)
     guest.root.position.set(x,height(x,z)+.055,z);if(at!==to)guest.root.rotation.y=Math.atan2(to.x-at.x,to.z-at.z)
     guest.pose(time+i,u<len,u===len,false,false,false)})
   }if(len>0)corridor(walk,1,lampCrew)}
  }
  const residents=t.visitor?[{name:'訪客',id:-1,role:3},...t.cats]:t.cats
  const crew=residents.slice(0,32)
  const followed=residents.find(a=>a.id===watch)
  if(followed&&!crew.includes(followed))crew[31]=followed
  visibleIds=new Set(crew.map(a=>a.id))
  const duties=[...r.at(3),...r.at(7),...r.at(1),...r.at(11),...homes]
  crew.forEach(cat=>{
   const i=residents.indexOf(cat),hall=halls[i%halls.length]
   let seat=-1
   const young=minor(t,t.cats.find(a=>a.id===cat.id)??{})
   const actor=cat3(cat.id===-1?7:cat.id,cat.id===-1?2:Math.max(0,cat.role)%3);folk.add(actor.root)
   const home=homes[Math.floor(i/2)]??hub,rank=residents.slice(0,i).filter(c=>!inClass(t,c.id)&&c.role===cat.role).length
   const tasks:{place:Lot,task:string,carry:boolean}[]=[]
   const visit=(place:Lot,task:string,carry=false)=>tasks.push({place,task,carry})
   visit(home,'換班休息')
   if(!t.blackout){
    if(cat.id===-1){
     if((t.replay??t.visits)===1&&excursion(t,r)){visit(r.at(5)[0],'比對岩芯');visit(r.at(9)[0],'交換觀測日記',true)}
     else if((t.replay??t.visits)===2&&excursion(t,r)){visit(r.at(3)[0],'收集冰樣');visit(r.at(7)[0],'測試再生水',true);visit(farm[0],'記錄新葉')}
     else {visit(hub,'參觀接駁站');if(r.at(9)[0])visit(r.at(9)[0],'拍攝信標')}
    }
    else if(inClass(t,cat.id)){
     visit(classroom??hub,classroom?t.lesson?.teacher===cat.id?'示範操作':'實作考核':'等候復課')
    }
    else if(cat.role<0){
     if(r.at(19)[0])visit(r.at(19)[0],'健康檢查')
     visit(r.at(18)[0]??home,young?'上課':'等候導師')
    }
    else if(cat.role>=3){
     const station=[19,17,18,11,0,8,3][cat.role-3]
     const target=r.at(station)[0]
     visit(target??hub,target?['執行健檢','清點冷藏糧','輔導實習','檢驗岩芯','核對航路','安排導覽','採集冰樣'][cat.role-3]:'接駁站待命')
    }
    else if(cat.role===2&&rank<(depot?2:1)&&sites[rank]){visit(hub,'領施工器材');visit(sites[rank],'組裝骨架',true)}
    else if(cat.role===1&&lab[rank]&&(!t.study||t.topic)){
     visit(hub,'取地層岩芯');visit(lab[rank],'分析樣本',true)
     if(r.at(9)[0])visit(r.at(9)[0],'校對地層訊號')
    }else if(cat.role===0&&rank<farm.length){
     visit(farm[rank],'檢查根系')
     if(plan.loads.some(m=>m.lot===farm[rank]&&m.inbound))visit(farm[rank],'核對密封貨箱')
     else visit(r.at(6)[0]??hub,'交付收成',true)
    }else{
     const duty=duties[i%Math.max(1,duties.length)]??hub
     visit(duty,duty.k===3?'檢查井壓':duty.k===7?'換濾網':duty.k===1?'巡檢供電':duty.k===11?'登記礦樣':'檢查氣閘')
    }
    visit(hall??home,hall?'一起用餐':'領取乾糧')
   }else visit(hub,'等待應急補給')
   const legs=tasks.map((a,j)=>{
    const prev=tasks[(j+tasks.length-1)%tasks.length]
    const path=pathTo(prev.place,a.place);if(!t.traffic?.roads.length)pave(path)
    return {...a,path}
   })
   const tag=document.createElement('span');hud.append(tag)
   tag.onclick=()=>{track(cat.id);focus(actor.root.position,true)}
   let j=(i*7+Math.floor(i/3))%legs.length,u=(legs[j].path.length-1)*((i*.618)%1),wait=-(i*.37%1.9)
   const v=new T.Vector3()
   animate.push((dt,time)=>{
    if(tier(zoom)==='mid'&&i>=8&&watch!==cat.id){actor.root.visible=false;tag.hidden=true;return}
    const l=legs[j],last=l.path.length-1
    if(last<0)return
    u=Math.min(last,u+dt*(1.43+i%7*.046))
    const a=l.path[Math.floor(u)],b=l.path[Math.ceil(u)]
    const m=actor.root,walk=u<last,lot=l.place
    if(!walk&&lot.k===8&&seat<0){
     const seats=seating.get(lot)
     if(seats){
      seat=[0,1,2,3].find(s=>!seats.has(s))??-1
      if(seat>=0)seats.add(seat)
     }
    }
    if(!walk&&lot===classroom&&inClass(t,cat.id)){
     arrived.add(cat.id)
     if(arrived.size===2)teaching=true
    }
    const waitForClass=!walk&&lot===classroom&&inClass(t,cat.id)&&!teaching&&
     visibleIds.has(t.lesson!.teacher)&&visibleIds.has(t.lesson!.student)
    const waiting=!walk&&lot.k===8&&seat<0
    const inside=!waiting&&!walk&&habitable(lot)&&r.active.includes(lot)&&!t.blackout
    const duration=inside?(j===0?10:8):j===0?4:3
    const progress=inside?Math.max(0,Math.min(1,wait/1.65,(duration-wait)/1.65)):0
    if(watch===cat.id){
     if(inside&&openId!==lot.id&&!drag){yaw=lot.r*Math.PI/2+.22;pitch=.89}
     expose(inside?lot.id:-1)
    }
    const hidden=progress>.32&&openId!==lot.id
    m.visible=!hidden
    m.rotation.set(0,m.rotation.y,0)
    m.scale.setScalar((.81-.21*progress)*(young?.72:1))
    m.position.set(a.x+(b.x-a.x)*(u%1),.056,a.z+(b.z-a.z)*(u%1));m.position.y+=height(m.position.x,m.position.z)
    if(walk&&a!==b)m.rotation.y=Math.atan2(b.x-a.x,b.z-a.z)
    if(!walk)m.rotation.y=Math.PI+l.place.r*Math.PI/2
    if(inside&&progress>0){
     const theta=lot.r*Math.PI/2,side=lot===classroom?(cat.id===t.lesson?.teacher?1:-1):(lot.k===8?seat:i)%2?1:-1,rest=lot.k===2&&j===0
     const destX=side*(rest?.855:lot.k===8?.61:.428)
     const destZ=rest?.19:lot.k===8?(seat<2?.41:-.41):-.18
     const at=planted.get(lot.id)!.m.position
     const t1=Math.min(1,progress*1.7),t2=Math.max(0,(progress-.588)/.412)
     // Follow the aisle first, then turn into the bunk or seat.
     const atTable=lot.k===8
     const dx=atTable?side*(.442*Math.min(1,t2/.26)+.168*Math.max(0,(t2-.84)/.16)):rest?destX*Math.max(0,(t2-.45)/.55):destX*t2
     const dz=1.02+(destZ-1.02)*(atTable?Math.min(1,Math.max(0,(t2-.26)/.58)):rest?Math.min(1,t2/.45):t2)
     m.position.lerp(v.set(at.x+dx*Math.cos(theta)+dz*Math.sin(theta),at.y+.432,at.z+dz*Math.cos(theta)-dx*Math.sin(theta)),t1)
     m.rotation.y=theta+(wait>duration-1.65?0:Math.PI)
     if(rest&&t2>.53){
      const k=(t2-.53)/.47,lay=k*k*(3-2*k)
      m.rotation.order='YXZ'
      m.rotation.y=theta+(m.rotation.y-theta)*(1-lay)
      m.rotation.x=-lay*Math.PI/2
      m.position.y+=.467*lay
     }else if(atTable&&t2>.84){
      const sit=(t2-.84)/.16
      m.position.y+=.088*sit
      m.rotation.y=theta-side*Math.PI/2
     }else if(progress>=.999&&lot.k!==5)m.rotation.y=theta+side*Math.PI/2
    }
    actor.pose(time+i,walk||inside&&progress<.999,!walk&&j!==0&&(!inside||progress>=.999),walk&&l.carry,progress>=.999&&lot.k===8,progress>=.999&&lot.k===2&&j===0)
    if(watch===cat.id&&!drag){tx=m.position.x;tz=m.position.z;adjust()}
    v.copy(m.position);v.y+=1.14-progress*(lot.k===2&&j===0?.13:.35);v.project(camera)
    const msg=cat.name+' · '+(walk?'前往'+catalog[l.place.k][0]:waiting?'等待空位':inside&&progress<.999?(wait>duration/2?'離艙':'入艙'):waitForClass?'準備教材':l.task)
    if(tag.textContent!==msg)tag.textContent=msg
    const x=Math.round((1+v.x)*W/2),y=Math.round((1-v.y)*H/2),w=msg.length*6+14
    tag.hidden=hidden||openId>=0&&openId!==lot.id||zoom>23||!!preview||grid.visible||watch!==0&&watch!==cat.id||x<w||x>W-w||y<30||y>H||
     labels.some(a=>Math.abs(a.x-x)<a.w+w&&Math.abs(a.y-y)<31)
    if(!tag.hidden){
     labels.push({x,y,w})
     tag.style.transform='translate(-50%,-100%) translate('+x+'px,'+y+'px)'
    }
    if(waitForClass&&wait>1.65)wait=1.65
    if(!waiting&&!walk&&(wait+=dt)>duration){
     if(lot===classroom){arrived.delete(cat.id);if(!arrived.size)teaching=false}
     if(seat>=0){seating.get(lot)?.delete(seat);seat=-1}
     j=(j+1)%legs.length;u=wait=0}
   })
  })
  if(getVisualQuality()!=='cinema')folk.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=false});bake(road);blocks.add(...road.children.slice())
 }
 let shadowAt=-1e5,raf=0,last=performance.now()
 function frame(now:number){
  const dt=Math.max(0,Math.min(.18,(now-last)/1000));last=now
  labels.length=0
  redrawLod();refinery.tick(reducedMotion()?0:now,tier(zoom)==='near');const live=tier(zoom)!=='far';folk.visible=live;hud.hidden=!live
  if(live)for(const fn of animate)fn(dt,now/1000)
  districtTraffic.visible=vehicleAnimation&&!live;if(districtTraffic.visible)for(const fn of farMoves)fn(now/1000)
  for(const a of planted.values())if(a.m.visible){a.m.scale.y=Math.max(.01,Math.min(1,(now-a.time)/370));const hoist=a.detail?.userData.hoist as T.Group|undefined;if(hoist){const u=(now-receiptSince)/1000;const active=vehicleAnimation&&u>=0&&u<Math.min(12,dockReceipts(t,a.l.id))*2;hoist.rotation.y=active?Math.sin(Math.PI*u)*(reducedMotion()?.27:.68):0;const load=a.detail!.userData.hoistLoad as T.Group;load.visible=active&&u%2<1}const drive=a.detail?.userData.drive as T.Group|undefined;if(drive&&a.working)drive.rotation.y=(now/1000)*(a.l.k===11?5:2.6)}
  let feet=0;if(live&&getVisualQuality()!=='cinema')for(const body of folk.children){if(!body.visible||feet>=64)continue;const {x,y,z}=body.position,ground=height(x,z);if(y-ground>1.6)continue;const big=vehicleBodies.includes(body as T.Group);foot.position.set(x,ground+.065,z);foot.rotation.y=body.rotation.y;foot.scale.set(big?1.1:.65,1,big?1.6:.66);foot.updateMatrix();contact.setMatrixAt(feet++,foot.matrix)}contact.count=feet;contact.instanceMatrix.needsUpdate=feet>0
  if(sun.castShadow&&((getVisualQuality()==='cinema'&&now-shadowAt>140)||renderer.shadowMap.needsUpdate)){renderer.shadowMap.needsUpdate=true;shadowAt=now}
  renderer.render(scene,camera);raf=requestAnimationFrame(frame)
 }
 refresh();frame(last)
 return {inspect,traffic:(enabled:boolean)=>{vehicleAnimation=enabled;for(const body of vehicleBodies)body.visible=enabled},pose:():ViewPose=>({yaw,pitch,zoom,tx,tz,watch}),
 restore:(p:ViewPose)=>{
  yaw=p.yaw;pitch=p.pitch;zoom=p.zoom;tx=p.tx;tz=p.tz
  watch=p.watch===-2||p.watch===-3&&!!capacity(t).at(14).length||p.watch===-1&&t.visitor||t.cats.some(a=>a.id===p.watch)?p.watch:0
  if(watch>0&&!visibleIds.has(watch))refresh()
  adjust()
 },fine:(enabled:boolean)=>fine=enabled,layout,refresh,focus,ghost,wheel,signal:()=>{const l=capacity(t).at(9)[0];if(l){expose(-1);watch=0;reply=performance.now()/1000;pitch=.5;focus(l,true)}},track,turn:()=>{yaw+=Math.PI/4;adjust()},
 home:()=>{expose(-1);watch=0;zoom=17;pitch=.7;focus({x:0,z:0})},
 close:()=>{cancelAnimationFrame(raf);resize.disconnect();scene.remove(contact);contact.dispose();shadeGeo.dispose();shadeMat.dispose();if(cinemaSpill)scene.remove(cinemaSpill);for(const m of localLamps)scene.remove(m);spillGeo.dispose();spillMat.dispose();refinery.dispose();releaseSymbols();symbolStone.dispose();symbolRoof.dispose();symbolLight.dispose();disposeGroup(scene);grid.dispose();stoneMesh.dispose();for(const m of waste)m.dispose();good.dispose();bad.dispose();sun.shadow.dispose();soil.dispose();detail.dispose();envTex.dispose();renderer.dispose();renderer.forceContextLoss()}}
}
