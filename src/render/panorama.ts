import * as T from 'three'
import {ground,copy} from './forge.ts'
import { capacity,excursion,autoLines,relief,survey,delivery,connected,key as cell,route,door,catalog,type Town,type Point,type Lot } from '../sim/town.ts'
import { module3,worksRover,utilityLines,bake,cat3,disposeGroup } from './village.ts'
export type ViewPose={yaw:number,pitch:number,zoom:number,tx:number,tz:number,watch:number}
export function panorama(host:HTMLElement,t:Town,click:(x:number,z:number)=>void,hover:(x:number,z:number)=>void,zones:{x:number,z:number,r:number}[]=[]){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
 renderer.setPixelRatio(Math.min(1.65,devicePixelRatio))
 renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.type=T.PCFSoftShadowMap
 const canvas=renderer.domElement;host.prepend(canvas)
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,140)
 let envTex:T.WebGLRenderTarget
 { const es = new T.Scene(), m = new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 p; void main() { float y = normalize(p).y; gl_FragColor = vec4(mix(mix(vec3(.75, .82, .9), vec3(.2, .36, .7), smoothstep(0., .7, y)), vec3(.2, .18, .15), smoothstep(.02, -.05, y)), 1.); }' })); es.add(m); const pm=new T.PMREMGenerator(renderer);envTex=pm.fromScene(es,.02);scene.environment=envTex.texture;pm.dispose();m.geometry.dispose();m.material.dispose(); }
 scene.environmentIntensity=.44
 const sky=new T.HemisphereLight(0xfff2e4,0x92857a,.49);scene.add(sky)
 const sun=new T.DirectionalLight(0xfff0de,3.15);scene.add(sun)
 sun.position.set(-21,14,10);sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-23,right:23,top:24,bottom:-24,far:85})
 sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00035;sun.shadow.normalBias=.016
 const terrain=new T.Group(),blocks=new T.Group(),folk=new T.Group(),cursor=new T.Group()
 scene.add(terrain,blocks,folk,cursor)
 const waste=new Set<T.Material>()
 function mat(c:number){const a=new T.MeshStandardMaterial({color:c,roughness:1});waste.add(a);return a}
 const soil=copy(ground('regolith')),detail=copy(ground('rock',false))
 soil.repeat.set(6,6);detail.repeat.set(25,25)
 const dust=mat(0xd4cdc2),stone=mat(0x77736f)
 dust.map=soil;dust.bumpMap=detail;dust.bumpScale=.26
 const landMesh=new T.PlaneGeometry(130,130,260,260);landMesh.rotateX(-Math.PI/2)
 const height=(x:number,z:number)=>relief(t,x,z)
 const pos=landMesh.attributes.position
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i),r=Math.max(Math.abs(x),Math.abs(z))
  const h=Math.sin(x*.41+Math.cos(z*.36))*.34+Math.sin(z*.8+x*.31)*.16+Math.sin(z*.158)*.66
  pos.setY(i,height(x,z)+(r<=16?0:(h+.38)*Math.min(1,(r-16)/6)+Math.max(0,r-19)*(.13+.11*Math.sin(x*.08+z*.14))))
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
 const grid=new T.GridHelper(31,31,0xc4eced,0xe5e7ec)
 const gridPoints:T.Vector3[]=[]
 for(let j=0;j<=31;j++)for(let i=0;i<93;i++)for(const swap of [true,false])for(const k of [0,1]){
  const a=j-15.5,b=(i+k)/3-15.5,x=swap?a:b,z=swap?b:a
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
   tx=T.MathUtils.clamp(drag.tx-k*(x*Math.cos(yaw)+y*Math.sin(yaw)/Math.sin(pitch)),-14,14)
   tz=T.MathUtils.clamp(drag.tz+k*(x*Math.sin(yaw)-y*Math.cos(yaw)/Math.sin(pitch)),-14,14)
  }
  adjust()
 }
 canvas.onpointercancel=()=>drag=undefined
 canvas.onpointerup=e=>{
  if(drag&&!drag.turn&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)click(...point(e))
  drag=undefined
 }
 function wheel(n:number){zoom=T.MathUtils.clamp(zoom*n,4,42);adjust()}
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
 const pavement=mat(0x92908b);pavement.bumpMap=detail;pavement.bumpScale=.06
 const road=new T.Group()
 const paths=new Set<number>()
 function pave(path:Point[]){
  for(const p of path){
   const key=p.x+100*p.z
   if(paths.has(key))continue;paths.add(key)
   const tile=new T.PlaneGeometry(.988,.988,3,3).rotateX(-Math.PI/2)
   const verts=tile.attributes.position
   for(let i=0;i<verts.count;i++)verts.setY(i,height(p.x+verts.getX(i),p.z+verts.getZ(i))+.038)
   tile.computeVertexNormals()
   const a=new T.Mesh(tile,pavement);a.position.set(p.x,0,p.z);road.add(a)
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
 const planted=new Map<number,{m:T.Group,time:number}>()
 const labels:{x:number,y:number,w:number}[]=[]
 let visibleIds=new Set<number>()
 function track(id:number){
  watch=id
  if(id>0&&!visibleIds.has(id)){lastScene='';refresh()}
  if(id){pitch=.38;wheel(4.5/zoom)}
 }
 let lastScene=''
 function refresh(){
  const state=JSON.stringify([t.lots,t.cats.length,t.cats.slice(0,32),t.cats.find(a=>a.id===watch),t.pipes,t.cables,t.visits,!!t.visitor,!!t.blackout,t.topic,t.study,capacity(t).farms.map(l=>l.id),t.visitor&&excursion(t)])
  if(state===lastScene)return
  lastScene=state;renderer.shadowMap.needsUpdate=true
  animate=[];if(watch&&watch!==-2&&!t.cats.some(c=>c.id===watch)&&!(watch===-1&&t.visitor))watch=0;hud.replaceChildren();disposeGroup(folk);paths.clear();disposeGroup(blocks)
  const r=capacity(t),hub=t.lots[0]
  const cache=new Map<string,Point[]>()
  function pathTo(a:Lot,b:Lot){
   const id=a.id+':'+b.id
   let path=cache.get(id)
   if(!path){
    path=route(t.lots,door(a),door(b))
    cache.set(id,path)
    if(a!==b)cache.set(b.id+':'+a.id,path.slice().reverse())
   }
   return path
  }
  for(const id of planted.keys())if(!t.lots.some(l=>l.id===id))planted.delete(id)
  for(const l of t.lots){
   const g=module3(l,r.active.includes(l))
   g.position.y=survey(t,l).base
   if(g.position.y!==0||height(l.x,l.z)!==0){
    for(const a of [-1,1])for(const b of [-1,1]){
     const x=l.x+(l.r%2?.88:1)*a,z=l.z+(l.r%2?1:.88)*b
     const len=Math.max(.02,g.position.y-height(x,z)+.09)
     const strut=new T.Mesh(new T.CylinderGeometry(.077,.125,len,8),stone)
     strut.position.set(x,g.position.y-len/2,z);road.add(strut)
    }
   }
   blocks.add(g);pave(pathTo(hub,l))
   if(!planted.has(l.id)||planted.get(l.id)!.m.userData.left!==l.left){
    planted.set(l.id,{m:g,time:performance.now()})
   }else planted.get(l.id)!.m=g
   g.userData.left=l.left
   if(l.k===9&&r.active.includes(l)){
    const pulse=new T.PointLight(0x44ffef,1,4);pulse.position.y=2.8;g.add(pulse)
    animate.push((_,a)=>{
     const t=a-reply
     pulse.intensity=t>=0&&t<3?Math.pow(Math.sin(t*Math.PI/1.5),4)*50:Math.max(0,Math.sin(a*3))*2
    })
   }
  }
  const homes=r.at(2),lab=r.at(5),farm=[...new Set(r.farms)],hall=r.at(8)[0]
  const sites=t.lots.filter(l=>l.left)
  const network=connected(t)
  const utility=utilityLines(t.pipes??autoLines(t),height,p=>!t.pipes||network.has(cell(p)))
  utility.position.y=-.108
  blocks.add(utility)
  if(t.cables){
   const live=connected(t,'cables')
   const cables=utilityLines(t.cables,(x,z)=>height(x+.21,z+.21),p=>live.has(cell(p)),true)
   cables.position.set(.21,-.106,.21);blocks.add(cables)
  }
  const job=sites[0],truck=worksRover(),trip=job&&delivery(t,job)
  folk.add(truck.g)
  const way=job&&trip.load?pathTo(hub,job):[door(hub)]
  let travelled=0
  animate.push(dt=>{
   const end=way.length-1,cycle=2*end+4
   travelled+=dt*1.17
   const phase=travelled%cycle,back=phase>end+2
   const u=back?Math.max(0,2*end+2-phase):Math.min(end,phase)
   const a=way[Math.floor(u)],b=way[Math.ceil(u)],x=a.x+(b.x-a.x)*(u%1),z=a.z+(b.z-a.z)*(u%1)
   const m=truck.g
   if(!end){m.position.set(-.92,height(-.92,2)+.04,2);m.rotation.y=Math.PI/2;truck.pose(0,false,0);if(watch===-2&&!drag){tx=-.92;tz=2;pitch=.67;adjust()}return}
   m.position.set(x,height(x,z)+.057,z)
   if(a!==b)m.rotation.y=Math.atan2(b.x-a.x,b.z-a.z)+(back?Math.PI:0)
   m.rotation.x=Math.atan((height(x-.3*Math.sin(m.rotation.y),z-.3*Math.cos(m.rotation.y))-height(x+.3*Math.sin(m.rotation.y),z+.3*Math.cos(m.rotation.y)))/.6)
   truck.pose(end?travelled:0,!!end&&phase<end+1,end&&phase>end&&!back?Math.sin((phase-end)*Math.PI/2):0)
   if(watch===-2&&!drag){tx=x;tz=z;pitch=.67;adjust()}
  })
  const residents=t.visitor?[{name:'訪客',id:-1,role:3},...t.cats]:t.cats
  const crew=residents.slice(0,32)
  const followed=residents.find(a=>a.id===watch)
  if(followed&&!crew.includes(followed))crew[31]=followed
  visibleIds=new Set(crew.map(a=>a.id))
  const duties=[...r.at(3),...r.at(7),...r.at(1),...r.at(11),...homes]
  crew.forEach(cat=>{
   const i=residents.indexOf(cat)
   const actor=cat3(cat.id===-1?7:cat.id,cat.role===3?2:cat.role);folk.add(actor.root)
   const home=homes[Math.floor(i/2)]??hub,rank=residents.slice(0,i).filter(c=>c.role===cat.role).length
   const tasks:{place:Lot,task:string,carry:boolean}[]=[]
   const visit=(place:Lot,task:string,carry=false)=>tasks.push({place,task,carry})
   visit(home,'換班休息')
   if(!t.blackout){
    if(cat.role===3){
     if(t.visits===1&&excursion(t,r)){visit(lab[0],'比對岩芯');visit(r.at(9)[0],'交換觀測日記',true)}
     else if(t.visits===2&&excursion(t,r)){visit(r.at(3)[0],'收集冰樣');visit(r.at(7)[0],'測試再生水',true);visit(farm[0],'記錄新葉')}
     else {visit(hub,'參觀接駁站');if(r.at(9)[0])visit(r.at(9)[0],'拍攝信標')}
    }
    else if(cat.role===2&&rank===0&&sites.length){visit(hub,'領施工器材');visit(sites[0],'組裝骨架',true)}
    else if(cat.role===1&&lab[rank]&&(!t.study||t.topic)){
     visit(hub,'取地層岩芯');visit(lab[rank],'分析樣本',true)
     if(r.at(9)[0])visit(r.at(9)[0],'校對地層訊號')
    }else if(cat.role===0&&rank<farm.length){
     visit(farm[rank],'檢查根系')
     visit(r.at(6)[0]??hub,'交付收成',true)
    }else{
     const duty=duties[i%Math.max(1,duties.length)]??hub
     visit(duty,duty.k===3?'檢查井壓':duty.k===7?'換濾網':duty.k===1?'巡檢供電':duty.k===11?'登記礦樣':'檢查氣閘')
    }
    visit(hall??home,hall?'一起用餐':'領取乾糧')
   }else visit(hub,'等待應急補給')
   const legs=tasks.map((a,j)=>{
    const prev=tasks[(j+tasks.length-1)%tasks.length]
    const path=pathTo(prev.place,a.place);pave(path)
    return {...a,path}
   })
   const tag=document.createElement('span');hud.append(tag)
   tag.onclick=()=>{watch=cat.id;focus(actor.root.position,true)}
   let j=(i*7+Math.floor(i/3))%legs.length,u=(legs[j].path.length-1)*((i*.618)%1),wait=-(i*.37%1.9)
   const v=new T.Vector3()
   animate.push((dt,time)=>{
    const l=legs[j],last=l.path.length-1
    if(last<0)return
    u=Math.min(last,u+dt*(1.43+i%7*.046))
    const a=l.path[Math.floor(u)],b=l.path[Math.ceil(u)]
    const m=actor.root,walk=u<last
    m.position.set(a.x+(b.x-a.x)*(u%1),.056,a.z+(b.z-a.z)*(u%1));m.position.y+=height(m.position.x,m.position.z)
    if(walk&&a!==b)m.rotation.y=Math.atan2(b.x-a.x,b.z-a.z)
    if(!walk)m.rotation.y=Math.PI+l.place.r*Math.PI/2
    actor.pose(time+i,walk,!walk&&j!==0,walk&&l.carry)
    if(watch===cat.id&&!drag){tx=m.position.x;tz=m.position.z;adjust()}
    v.copy(m.position);v.y+=1.14;v.project(camera)
    const msg=cat.name+' · '+(walk?'前往'+catalog[l.place.k][0]:l.task)
    if(tag.textContent!==msg)tag.textContent=msg
    const x=Math.round((1+v.x)*W/2),y=Math.round((1-v.y)*H/2),w=msg.length*6+14
    tag.hidden=zoom>23||!!preview||grid.visible||watch!==0&&watch!==cat.id||x<w||x>W-w||y<30||y>H||
     labels.some(a=>Math.abs(a.x-x)<a.w+w&&Math.abs(a.y-y)<31)
    if(!tag.hidden){
     labels.push({x,y,w})
     tag.style.transform='translate(-50%,-100%) translate('+x+'px,'+y+'px)'
    }
    if(!walk&&(wait+=dt)>(j===0?4:3)){j=(j+1)%legs.length;u=wait=0}
   })
  })
  bake(road);blocks.add(...road.children.slice())
 }
 let shadowAt=-1e5,raf=0,last=performance.now()
 function frame(now:number){
  const dt=Math.max(0,Math.min(.18,(now-last)/1000));last=now
  labels.length=0
  for(const fn of animate)fn(dt,now/1000)
  for(const a of planted.values())a.m.scale.y=Math.max(.01,Math.min(1,(now-a.time)/370))
  if(now-shadowAt>96||renderer.shadowMap.needsUpdate){renderer.shadowMap.needsUpdate=true;shadowAt=now}
  renderer.render(scene,camera);raf=requestAnimationFrame(frame)
 }
 refresh();frame(last)
 return {pose:():ViewPose=>({yaw,pitch,zoom,tx,tz,watch}),
 restore:(p:ViewPose)=>{
  yaw=p.yaw;pitch=p.pitch;zoom=p.zoom;tx=p.tx;tz=p.tz
  watch=p.watch===-2||p.watch===-1&&t.visitor||t.cats.some(a=>a.id===p.watch)?p.watch:0
  if(watch>0&&!visibleIds.has(watch))refresh()
  adjust()
 },fine:(enabled:boolean)=>fine=enabled,layout,refresh,focus,ghost,wheel,signal:()=>{const l=capacity(t).at(9)[0];if(l){watch=0;reply=performance.now()/1000;pitch=.5;focus(l,true)}},track,turn:()=>{yaw+=Math.PI/4;adjust()},
 home:()=>{watch=0;zoom=17;pitch=.7;focus({x:0,z:0})},
 close:()=>{cancelAnimationFrame(raf);resize.disconnect();disposeGroup(scene);grid.dispose();stoneMesh.dispose();for(const m of waste)m.dispose();good.dispose();bad.dispose();sun.shadow.dispose();soil.dispose();detail.dispose();envTex.dispose();renderer.dispose();renderer.forceContextLoss()}}
}
