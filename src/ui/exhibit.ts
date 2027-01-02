/** Local museum and surface markers use only attested, body-fixed save records. */
import * as T from 'three'
import {buildPart} from '../render/rocket.ts'
import {PART} from '../sim/parts.ts'
import {fixedObserver,surfaceOffset,cleanHull,exhibits,exhibitNames,readAngle,saveAngle,type GalleryWorld,type FlagEvidence,type Exhibit,type Angle} from '../sim/exhibit.ts'
import {Album,grab,ROOM,type Shot} from './album.ts'
import {DAY} from '../sim/bodies.ts'
const Y=new T.Vector3(0,1,0)
function dispose(obj:T.Object3D){const geos=new Set<T.BufferGeometry>(),mats=new Set<T.Material>(),maps=new Set<T.Texture>();obj.traverse(m=>{if(m.userData.exhibitShared)return;if(m instanceof T.Mesh||m instanceof T.Line||m instanceof T.Sprite){if('geometry'in m&&!(m instanceof T.Sprite))geos.add(m.geometry);for(const a of Array.isArray(m.material)?m.material:[m.material]){mats.add(a);if('map'in a&&a.map instanceof T.Texture)maps.add(a.map)}}});for(const g of geos)g.dispose();for(const m of mats)m.dispose();for(const t of maps)t.dispose();obj.clear()}
function visual(e:Exhibit,near:boolean,plaque=true,cloth=true){const g=new T.Group(),c=[0x8d9eab,0xf4e7cd,0xda9939,0x40535e,0x73bcbb],colors=c.map(color=>new T.MeshStandardMaterial({color,roughness:.72,metalness:.18}));
 const mesh=(geo:T.BufferGeometry,i:number,x:number,y:number,z:number)=>{const m=new T.Mesh(geo,colors[i]);m.position.set(x,y,z);g.add(m);return m};
 const box=(i:number,x:number,y:number,z:number,a:number,b:number,d:number)=>mesh(new T.BoxGeometry(a,b,d),i,x,y,z);
 const cyl=(i:number,x:number,y:number,z:number,r:number,h:number,r2=r)=>mesh(new T.CylinderGeometry(r,r2,h,near?12:4),i,x,y,z);
 if(!near){cyl(2,0,.45,0,.16,.9,.28);colors.forEach((m,i)=>{if(i!==2)m.dispose()});return g}
 if(e.kind==='flag'&&cloth){cyl(0,0,1.25,0,.04,2.5);box(4,.51,2.05,0,1,.68,.045);box(2,.17,2.05,.028,.15,.68,.015)}
 if(e.kind==='ship'&&e.hull&&cleanHull(e.hull)){
  const craft=new T.Group();for(const i of cleanHull(e.hull)!.parts){if(!Object.hasOwn(PART,i.key))continue;const p=buildPart(PART[i.key],i.r0,i.r1);p.position.set(i.x,i.y,i.z);p.quaternion.fromArray(i.q).normalize();p.traverse(o=>{o.userData.exhibitShared=true});craft.add(p)}
  const bound=new T.Box3().setFromObject(craft);if(!bound.isEmpty()){const size=bound.getSize(new T.Vector3()),center=bound.getCenter(new T.Vector3()),k=2.6/Math.max(.001,size.x,size.y,size.z);craft.scale.setScalar(k);craft.position.set(-center.x*k,-bound.min.y*k,-center.z*k);g.add(craft)}
 }else if(e.kind==='ship'||e.kind==='landing'){cyl(1,0,1.15,0,.52,1.1,.72);cyl(2,0,1.78,0,.18,.42,.52);for(const s of [-1,1]){box(0,s*.87,.5,0,.12,.83,.13).rotation.z=s*.3;box(3,s*.97,.12,0,.5,.09,.44);box(4,s*.96,1.23,0,.83,.055,.77)}}
 if(e.kind==='wreck'){const p=cyl(0,-.23,.46,.2,.5,1.22,.6);p.rotation.z=1.1;p.rotation.x=.28;box(3,.8,.14,-.3,.8,.2,.41).rotation.y=.5;box(2,-1.05,.15,.5,.57,.24,.51).rotation.z=-.3}
 if(e.kind==='site'){cyl(3,0,.4,0,.75,.8,.9);box(1,0,1.1,0,1.08,.87,.34);box(4,0,1.31,.19,.73,.085,.05)}
 if(e.kind==='trail'){for(let i=0;i<7;i++)for(const s of [-1,1])box(3,s*.34+i*.05,.03,(i-3)*.29,.19,.05,.13).rotation.y=.1;}
 if(plaque){const cn=document.createElement('canvas');cn.width=512;cn.height=112;const ctx=cn.getContext('2d');if(ctx){ctx.fillStyle='#16333b';ctx.fillRect(0,0,512,112);ctx.fillStyle='#ffdf9a';ctx.font='bold 34px sans-serif';ctx.fillText(exhibitNames[e.kind],14,42,485);ctx.fillStyle='#fff';ctx.font='28px sans-serif';ctx.fillText(e.name,14,89,485);const tex=new T.CanvasTexture(cn);tex.colorSpace=T.SRGBColorSpace;const a=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true}));a.position.set(0,2.94,0);a.scale.set(2.65,.58,1);g.add(a)}}
 // The meshes above share a local palette; release unused entries immediately.
 const used=new Set<T.Material>();g.traverse(m=>{if(m instanceof T.Mesh)used.add(m.material)});colors.filter(m=>!used.has(m)).forEach(m=>m.dispose());return g
}
/** A capped layer referenced to the same floating origin as the terrain. Update ~4 times/sec, not per simulation tick. */
export class SurfaceExhibits{
 root=new T.Group();private stamp='';private origin=new T.Vector3();private nextSync=0;private bodyId=''
 private fixedCam=new T.Vector3();private inverse=new T.Quaternion()
 update(w:GalleryWorld,flags:FlagEvidence[],body:{id:string,radius:number,height:(d:T.Vector3)=>number},camera:T.Vector3,bodyCenter:T.Vector3,bodyToDisplay:T.Quaternion){
  const observer=fixedObserver(camera,bodyCenter,bodyToDisplay,this.fixedCam,this.inverse),anchor=observer;
  // Work in planet-fixed coordinates; transform the small offsets into the display frame every frame, even between layer rebuilds.
  this.root.quaternion.copy(bodyToDisplay);surfaceOffset(this.origin,observer,bodyToDisplay,this.root.position);const now=performance.now();if(body.id===this.bodyId&&now<this.nextSync)return;this.nextSync=now+250;this.bodyId=body.id;
  const records=exhibits(w,flags).filter(e=>e.body===body.id).filter(e=>{const q=e.kind==='trail'&&e.points?.length?e.points.at(-1)!:e.dir;const len=observer.length();return len>0&&Math.hypot(q[0]-observer.x/len,q[1]-observer.y/len,q[2]-observer.z/len)*body.radius<2200}).map(e=>{const u=new T.Vector3(...(e.kind==='trail'&&e.points?.length?e.points.at(-1)!:e.dir)),pos=u.clone().multiplyScalar(body.radius+body.height(u)),distance=pos.distanceTo(observer);return {e,pos,u,distance}}).filter(a=>a.distance<1500).sort((a,b)=>a.distance-b.distance).slice(0,22)
  const sig=JSON.stringify([body.id,...records.map(x=>[x.e.id,x.distance<160,x.e.points?.length,x.e.points?.at(-1)])]);
  if(sig===this.stamp)return;this.stamp=sig;this.origin.copy(anchor);this.root.position.set(0,0,0);dispose(this.root);
  for(const {e,pos,u,distance} of records){const near=distance<160,liveFlag=e.kind==='flag'&&flags.some(f=>f.b===e.body&&f.d.length===3&&Math.hypot(f.d[0]-e.dir[0],f.d[1]-e.dir[1],f.d[2]-e.dir[2])<1e-8),g=visual(e,near,true,!liveFlag);g.position.copy(pos).sub(anchor);g.quaternion.setFromUnitVectors(Y,u);if(e.kind==='flag'){// The EVA layer draws the actual cloth; this marker is its nearby caption.
    g.position.addScaledVector(u,.22);g.scale.setScalar(.72)}
   if(e.kind==='trail'&&near&&e.points&&e.points.length>1){
    dispose(g);const pts=e.points.map(p=>{const v=new T.Vector3(...p);return v.multiplyScalar(body.radius+body.height(v)+.055).sub(anchor)});for(const s of [-1,1]){const edge=pts.map((v,i)=>{const d=pts[Math.min(pts.length-1,i+1)].clone().sub(pts[Math.max(0,i-1)]).normalize();return v.clone().addScaledVector(d.cross(u).normalize(),s*.33)});this.root.add(new T.Line(new T.BufferGeometry().setFromPoints(edge),new T.LineBasicMaterial({color:0x514e42})))}
   }else this.root.add(g)
  }
 }
 close(){dispose(this.root);this.stamp=''}
}
export function openExhibitHall(w:GalleryWorld,pics:Album,save:()=>void,flags:FlagEvidence[]=[]) {
 if(document.getElementById('exhibit-hall'))return;const rows=exhibits(w,flags),d=document.createElement('dialog');d.id='exhibit-hall';d.setAttribute('aria-label','實體展館');
 d.className='ex-hall'
 d.innerHTML='<header style="display:flex;justify-content:space-between;align-items:center"><div><small class="fd-overline" aria-hidden="true">FL / ARCHIVES</small><strong>遠方留痕 · 實體展館</strong></div><button type="button" data-e="close">離開</button></header><p class="ex-note"></p><label>真實館藏 <select aria-label="選擇展品" style="max-width:90%"></select></label><div class="ex-stage" style="width:100%;height:clamp(170px,45vh,420px);margin:8px 0;touch-action:none"></div><p class="ex-info"></p><div class="ex-controls" style="display:flex;flex-wrap:wrap;gap:6px"></div><p role="status" class="ex-status"></p>'
 document.body.append(d);d.showModal();const q=(s:string)=>d.querySelector<HTMLElement>(s)!,select=d.querySelector('select')!,status=q('.ex-status'),stage=q('.ex-stage')
 q('.ex-note').textContent='展台依實地紀錄呈現；有回收零件快照的船按原來配置重建，其餘展品為示意模型。未記下的年代與位置不補造。'
 function btn(k:string,label:string){const b=document.createElement('button');b.type='button';b.dataset.e=k;b.textContent=label;q('.ex-controls').append(b)}
 let cleanup=()=>{};const close=()=>{cleanup();d.close();d.remove()};d.querySelector('[data-e=close]')!.addEventListener('click',close);d.oncancel=e=>{e.preventDefault();close()}
 if(!rows.length){q('.ex-note').textContent+=' 目前沒有可展示的實地證據。實際插旗、首次登陸、駕車或留下舊址後再來。';select.disabled=true;stage.hidden=true;return}
 for(const e of rows){const o=document.createElement('option');o.value=e.id;o.textContent=exhibitNames[e.kind]+' · '+e.name;select.append(o)}
 for(const [k,n] of [['front','正面'],['side','側面'],['top','俯視'],['rotate','旋轉 30°'],['in','拉近'],['out','拉遠'],['keep','保存視角'],['photo','收入相簿']])btn(k,n)
 let renderer:T.WebGLRenderer;try{renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})}catch{q('.ex-note').textContent+=' 此環境無法開啟 3D，仍可查閱館藏記錄。';q('.ex-controls').hidden=true;stage.hidden=true;select.onchange=()=>{const e=rows[select.selectedIndex];q('.ex-info').textContent=describe(e)};select.onchange(new Event('change'));return}
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));stage.append(renderer.domElement);const scene=new T.Scene(),cam=new T.PerspectiveCamera(45,1,.03,80),group=new T.Group()
 scene.background=new T.Color(0x1c333e);scene.add(new T.HemisphereLight(0xfff0cc,0x83aac5,1.6),group);const sun=new T.DirectionalLight(0xffefd0,3);sun.position.set(3,6,3);scene.add(sun)
 const stand=new T.Mesh(new T.CylinderGeometry(1.9,2.05,.22,38),new T.MeshStandardMaterial({color:0x526a72,metalness:.45,roughness:.62}));stand.position.y=-.13;scene.add(stand)
 let item=rows[0],ang:Angle={yaw:.52,pitch:.34,distance:6},alive=true;
 function draw(){if(!alive)return;const W=Math.max(1,stage.clientWidth),H=Math.max(1,stage.clientHeight);renderer.setSize(W,H,false);renderer.domElement.style.cssText='width:100%;height:100%;display:block';cam.aspect=W/H;cam.updateProjectionMatrix();const r=ang.distance*Math.cos(ang.pitch);cam.position.set(r*Math.sin(ang.yaw),1.15+ang.distance*Math.sin(ang.pitch),r*Math.cos(ang.yaw));cam.lookAt(0,1.12,0);renderer.render(scene,cam)}
 function choose(){item=rows[select.selectedIndex]??rows[0];ang=readAngle(w,item.id)??{yaw:.52,pitch:.34,distance:6};dispose(group);group.add(visual(item,true));q('.ex-info').textContent=describe(item);status.textContent='拖曳轉動展台。';draw()}
 select.onchange=choose;const obs=new ResizeObserver(draw);obs.observe(stage);let x:number|undefined,y=0
 stage.onpointerdown=e=>{x=e.clientX;y=e.clientY;stage.setPointerCapture(e.pointerId)};stage.onpointermove=e=>{if(x===undefined)return;ang.yaw-=(e.clientX-x)*.012;ang.pitch=Math.max(.06,Math.min(1.5,ang.pitch+(e.clientY-y)*.012));x=e.clientX;y=e.clientY;draw()};stage.onpointerup=stage.onpointercancel=()=>{x=undefined}
 let busy=false;q('.ex-controls').onclick=async ev=>{const k=(ev.target as Element).closest('button')?.dataset.e;if(!k)return
  if(k==='photo'){if(busy)return;if(w.photos.length>=ROOM){status.textContent='相簿已滿；請先匯出或移除照片。';return}busy=true;const e=item
   try{draw();const {c,thumb}=grab(renderer.domElement,['實體展館 · '+exhibitNames[e.kind],e.name+' · '+e.body]),blob=await new Promise<Blob|null>(rs=>c.toBlob(rs,'image/jpeg',.9));if(!blob)throw Error('截圖失敗')
    const id='m'+crypto.randomUUID().replaceAll('-',''),ok=await pics.put(id,blob,thumb);if(w.photos.length>=ROOM){await pics.drop(id);throw Error('相簿已滿')}
    const shot:Shot={id,t:Math.max(0,w.day)*DAY,body:e.body,place:'實體展館',ship:e.name,plan:'',crew:[],ev:'展品留影 · '+exhibitNames[e.kind],cap:'',auto:false};w.photos.push(shot);save();status.textContent=ok?'已收入遊戲相簿。':'照片暫存在記憶體，請到相簿匯出。'
   }catch{status.textContent='未能存入相簿；未宣告成功。'}finally{busy=false}return}
  if(k==='keep'){status.textContent=saveAngle(w,item.id,ang)?'已記下此展品的視角。':'視角未儲存。';save();return}
  if(k==='front')ang={yaw:.05,pitch:.26,distance:6};if(k==='side')ang={yaw:1.48,pitch:.32,distance:6};if(k==='top')ang={yaw:.1,pitch:1.32,distance:6};
  if(k==='rotate')ang.yaw+=Math.PI/6;if(k==='in')ang.distance=Math.max(3,ang.distance*.82);if(k==='out')ang.distance=Math.min(18,ang.distance*1.22);draw()}
 cleanup=()=>{alive=false;obs.disconnect();dispose(scene);renderer.dispose();renderer.forceContextLoss()};choose()
}
function describe(e:Exhibit){return e.name+'　／　'+e.body+'　／　'+(Number.isFinite(e.at)?'第 '+Math.floor(e.at!/DAY)+' 個遊戲日':'日期未記載')+'　／　地表方向 '+e.dir.map(v=>v.toFixed(3)).join(', ')+(e.points?'　／　實測 '+e.points.length+' 個車輪位置':'')+(e.hull?'　／　實際回收零件 '+e.hull.parts.length+'／'+e.hull.total+' 件':'')+(e.detail?'　／　'+e.detail:'')}

