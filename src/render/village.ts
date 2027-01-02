import * as T from 'three'
import {material} from './forge.ts'
import {buildPart} from './rocket.ts'
import {PART} from '../sim/parts.ts'
import {buildPhase} from '../sim/construction.ts'
import type {Lot} from '../sim/town.ts'
const bone=0xe7e4cd, shell=0xfdf3dc, iron=0x384459, mint=0x4bbda9, red=0xe96738, gold=0xfaba51, glass=0x254961, warm=0xffda89
const mats=new Map<number,T.MeshStandardMaterial>()
const finish=new Map<number,string>()
for(const [type,colors] of Object.entries({
 cast_alu:[0x858e91,0xc2c6c4,0x909394,0x969a9a,0xd1d2cd,0xdadad1,0xe2e0d6],
 dark_metal:[0x292f34,0x595c5c,0x343638,0x292a2d,0x171b1e],
 fabric:[0x456372,0x5e7987,0xe9e5d7,0x47616e],
 foil_gold:[0xb18853,0xb89147]
}))for(const c of colors)finish.set(c,type)
const lampMaterial=new T.MeshStandardMaterial()
function paint(c:number){
 const type=finish.get(c)
 if(type&&!mats.has(c)){
  const m=material(type,'lingfeng',lampMaterial).clone()
  m.color.setHex(c)
  mats.set(c,m)
 }
 if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.64,metalness:.12,emissive:[warm,0x74ffec,0xf9deae,0x91dec7,0x6ce9bb].includes(c)?c:0,emissiveIntensity:.43}))
 return mats.get(c)!
}
export function tools(g:T.Group){
 const mesh=(geo:T.BufferGeometry,c:number,x:number,y:number,z:number)=>{
  const m=new T.Mesh(geo,paint(c));g.add(m);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;return m
 }
 return {
 box:(c:number,x:number,y:number,z:number,a:number,b:number,d:number)=>mesh(new T.BoxGeometry(a,b,d),c,x,y,z),
 ball:(c:number,x:number,y:number,z:number,a:number,b=a,d=a)=>{
  const m=mesh(new T.SphereGeometry(1,16,12),c,x,y,z);m.scale.set(a,b,d);return m},
 tube:(c:number,x:number,y:number,z:number,r:number,h:number,r2=r,n=16)=>mesh(new T.CylinderGeometry(r2,r,h,n),c,x,y,z)
 }
}
// Static parts sharing a material are combined once per building.
export function bake(g:T.Group){
 const groups=new Map<T.Material,{pos:number[],norm:number[]}>()
 for(const m of [...g.children])if(m instanceof T.Mesh){
  m.updateMatrix()
  const geo:T.BufferGeometry=m.geometry.index?m.geometry.toNonIndexed():m.geometry
  geo.applyMatrix4(m.matrix)
  if(!groups.has(m.material))groups.set(m.material,{pos:[],norm:[]})
  const a=groups.get(m.material)!
  for(const i of geo.attributes.position.array)a.pos.push(i)
  for(const i of geo.attributes.normal.array)a.norm.push(i)
  geo.dispose();m.geometry.dispose();g.remove(m)
 }
 for(const [mat,a] of groups){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(a.pos,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(a.norm,3))
  if(mat instanceof T.MeshStandardMaterial&&mat.map){
   // Planar UVs in metres after object scaling, sharing the flight hardware textures.
   const uv=new Float32Array(a.pos.length/3*2)
   for(let n=0,j=0;n<a.pos.length;n+=3){
    const x=Math.abs(a.norm[n]),y=Math.abs(a.norm[n+1]),z=Math.abs(a.norm[n+2])
    uv[j++]=3*a.pos[n+(x>y&&x>z?2:0)]
    uv[j++]=3*a.pos[n+(y>=x&&y>z?2:1)]
   }
   geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  }
  const m=new T.Mesh(geo,mat);m.castShadow=m.receiveShadow=true;g.add(m)
 }
 return g
}
// Use the same cached flight hardware, insulation and decals as the assembly hall.
// The meshes are visual references only, never added to vessel inventory.
export function module3(l:Lot,on=true){
 const g=new T.Group(),frame=new T.Group(),{box:B,tube:C,ball:S}=tools(frame)
 g.add(frame);g.position.set(l.x,0,l.z);g.rotation.y=l.r*Math.PI/2
 const k=l.k,al=0x909394,rail=0x595c5c,white=0xd1d2cd,carbon=0x292a2d,foil=0xb18853,orange=0xc46926
 const light=on?0xf9deae:carbon
 const hull=(id:string,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,rz=0)=>{
  const def=PART[id];if(!def)return;const part=buildPart(def,def.r0,def.r1)
  part.rotation.set(rx,0,rz)
  const bound=new T.Box3().setFromObject(part),size=bound.getSize(new T.Vector3()),mid=bound.getCenter(new T.Vector3())
  if(!isFinite(mid.y)||size.x<.001)return
  part.position.sub(mid)
  const fit=new T.Group();fit.add(part)
  fit.scale.set(w/size.x,h/size.y,d/size.z);fit.position.set(x,y,z)
  part.traverse(m=>{if(m instanceof T.Mesh){m.userData.vesselPart=true;m.castShadow=m.receiveShadow=true}})
  g.add(fit)
 }
 function brace(a:number[],b:number[],rad=.018,c=al){
  const p=new T.Vector3(...a),q=new T.Vector3(...b)
  const m=C(c,0,0,0,rad,p.distanceTo(q),rad,8)
  m.position.copy(p).lerp(q,.5)
  m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),q.sub(p).normalize())
 }
 // Build geometry shows only phases the work and its delivered inputs have reached.
 if(l.left>0||l.build?.pending){
  const s=buildPhase(l),cx=.95,cz=.81;
  for(const x of [-cx,cx])for(const z of [-cz,cz]){C(orange,x,.17,z,.038,.36);B(white,x,.36,z,.13,.04,.12)}
  if(s>=1){B(al,0,.13,0,2.04,.19,1.64);for(const x of [-.68,0,.68])B(rail,x,.23,0,.035,.035,1.72)}
  if(s>=2){for(const x of [-cx,cx])for(const z of [-cz,cz]){C(rail,x,.82,z,.048,1.35);brace([x,.3,z],[-x,1.41,z],.02,orange)}for(const x of [-cx,cx])B(rail,x,1.52,0,.075,.075,1.72)}
  if(s>=3){B(white,0,.79,-.16,1.53,.89,1.03);B(carbon,.16,.86,.42,1.03,.42,.11);B(foil,-.61,.62,.48,.22,.34,.16)}
  if(s>=4){B(rail,0,1.58,-.08,1.89,.1,1.54);B(carbon,.47,.78,.74,.35,.49,.18);B(l.build?.pending?orange:0x74ffec,.47,.85,.84,.22,.11,.025)}
  const count=Math.min(4,Math.ceil((l.sent??0)/250));for(let i=0;i<count;i++){B(i%2?al:foil,-.62+i*.36,.37,1.06,.30,.31,.37);B(carbon,-.62+i*.36,.43,1.06,.32,.03,.39)}
  if(l.hold)B(0x8b78b9,0,.7,.85,.45,.18,.08)
  bake(frame);return g
 }
 if(k===0||k===14||k===17||k===21){
  // The hoist sits idle without an actual receipt; only the suspended handling arm moves during the finite unloading replay.
  const ox=-1.06,oz=-.67;B(rail,ox,.62,oz,.31,.47,.35);C(orange,ox,1.05,oz,.10,1.15)
  const arm=new T.Group(),a=tools(arm);arm.position.set(ox,1.69,oz)
  a.box(orange,-.43,.04,0,.99,.08,.10);a.box(rail,.17,.02,0,.25,.20,.23);a.tube(carbon,-.84,-.26,0,.018,.56,.018,6);a.box(foil,-.84,-.57,0,.16,.08,.1);bake(arm);const load=new T.Group(),crate=tools(load);crate.box(foil,0,0,0,.27,.19,.23);crate.box(carbon,0,.03,0,.29,.034,.25);bake(load);load.position.set(-.84,-.70,0);load.visible=false;arm.add(load);g.add(arm);g.userData.hoist=arm;g.userData.hoistLoad=load
 }
 // Levelling jacks with footplates, diagonal braces, grated access steps.
 for(const i of [-1,1]){
  for(const j of [-1,1]){
   C(rail,i,0,j*.88,.17,.09,.145,8)
   C(al,i,.155,j*.88,.047,.29)
   C(carbon,i,.225,j*.88,.059,.096)
   brace([i,.09,j*.88],[i*.61,.38,j*.65],.03)
   brace([i,.13,j*.88],[i,.33,j*.36],.024)
  }
  B(rail,0,.32,i*.86,2.34,.124,.074)
  B(al,i*1.08,.33,0,.09,.12,1.86)
  for(let j=0;j<4;j++)brace([i*(.2+j*.24),.26,-.87],[i*(.2+j*.24),.26,.87],.024)
  for(const z of [.99,1.53])brace([i*.29,.26-(z-1)*.38,z],[i*.29,.68-(z-1)*.38,z],.013)
  brace([i*.29,.69,.99],[i*.29,.48,1.53],.015,orange)
 }
 B(rail,0,.394,0,2.27,.055,1.91)
 // Repeated procedural access stripes and a service panel give near views a visual scale cue.
 for(const x of [-.94,.94]){B(foil,x,.415,.83,.11,.018,.32);B(carbon,x,.423,.75,.115,.012,.044)}
 B(rail,.85,.51,.88,.25,.16,.08);B(on?0xf9deae:carbon,.85,.55,.93,.12,.038,.018)
 for(let a=0;a<7;a++)B(al,0,.37-a*.048,.985+a*.088,.56,.046,.081)
 if(k===24||k===25){
  // Rated accommodation is shown as stacked habitat wings, not one mesh per resident.
  const decks=k===24?2:3
  for(let j=0;j<decks;j++){
   const y=.83+j*.58;B(white,0,y,-.08,1.96,.55,1.42);B(rail,0,y+.30,-.08,2.03,.08,1.49)
   for(let i=0;i<(k===24?4:8);i++){
    const x=-.79+i*1.58/((k===24?4:8)-1);B(carbon,x,y,.655,.13,.22,.045);B(on?glass:rail,x,y,.684,.095,.145,.02)
   }
  }
  B(al,0,.64,.73,.38,.44,.19)
 }else if(k===26){
  // Ten crop aisles in a single enclosure; the irrigation gauge is derived from the saved loop.
  B(foil,0,.49,0,2.09,.14,1.71);B(glass,0,1.07,-.12,1.99,1.06,1.38)
  for(let i=0;i<10;i++){let x=(i%5-2)*.33,z=i<5?-.43:.34;B(rail,x,.62,z,.27,.13,.56);B(on?0x759451:rail,x,.72,z,.23,.11,.43)}
  for(let i=-2;i<=2;i++)B(al,i*.4,1.62,-.13,.044,.07,1.41)
  const fill=Math.max(0,Math.min(1,(l.loopWater??0)/1000));B(carbon,.83,.91,.67,.13,.69,.1);if(fill)B(0x70cddd,.83,.57+fill*.34,.73,.09,fill*.68,.024)
 }else if(k===27||k===28||k===30){
  for(let i=0;i<(k===27?10:k===28?4:2);i++){
   const cols=k===27?5:2,rows=k===30?1:2,r=k===27?.13:k===28?.26:.42,h=k===27?.69:k===28?1.12:1.65;
   const x=(i%cols-(cols-1)/2)*(k===27?.34:.87),z=(Math.floor(i/cols)-(rows-1)/2)*.7;
   C(k===27?al:k===28?0x728f95:0xb6c0c3,x,.45+h/2,z,r,h,r*.93);C(rail,x,.45+h,z,r*1.05,.07)
   if(k===27)C(orange,x,1.20,z,r*.52,.13)
  }
  B(carbon,.75,.66,.75,.29,.37,.16);B(on?0x75c7cf:carbon,.75,.74,.85,.17,.08,.02)
 }else if(k===29){
  B(white,0,1.17,-.10,2.08,1.52,1.57);B(rail,0,1.97,-.10,2.19,.15,1.65)
  for(let i=-2;i<=2;i++){B(rail,i*.39,1.19,.702,.044,1.49,.09);B(foil,i*.39,1.74,.76,.25,.08,.023)}
  B(carbon,0,.85,.775,.58,.72,.11);B(al,0,.85,.84,.43,.055,.04)
 }else if(k===31||k===32){
  const gen=k===31;
  for(let i=0;i<10;i++){
   const x=(i%5-2)*.365,z=i<5?-.47:.35;
   if(gen){C(rail,x,.62,z,.045,.34);B(al,x,.90,z,.33,.045,.73).rotation.x=-.32;B(0x273c5e,x,.93,z,.28,.025,.66).rotation.x=-.32}
   else{const filled=(l.charge??0)/360*10>i;B(al,x,.83,z,.30,.73,.65);B(carbon,x,.82,z+.34,.21,.44,.04);B(filled?0x77d6b1:carbon,x,.89,z+.37,.14,.1,.017)}
  }
 }else if(k===20){
  // Compact photovoltaic stand: visibly distinct from the two-wing generator.
  C(al,0,.66,0,.09,.55);B(rail,0,.48,0,.55,.14,.55)
  B(al,0,.98,-.06,1.28,.064,1.45).rotation.x=-.30
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)B((i+j)%2?0x243c5a:0x183149,i*.244,1.018+j*.08,j*.264-.06,.227,.024,.25).rotation.x=-.30
  B(on?0x6ddba4:carbon,0,.53,.37,.21,.12,.035)
 }else if(k===21){
  // Heavy cargo apron: empty handling lanes, protected bay and dock without fabricated loads.
  B(rail,0,.46,0,2.11,.12,1.83);for(let j=0;j<8;j++){B(j%2?carbon:orange,-.95+j*.27,.53,0,.09,.017,1.81)}
  for(const s of [-1,1]){B(al,s*.83,.79,-.46,.22,.53,.75);B(foil,s*.84,1.11,-.46,.29,.10,.80)}
  B(carbon,0,.66,.73,.74,.20,.13);B(on?0x91dec7:0x757e85,0,.71,.80,.55,.08,.025)
 }else if(k===22){
  // Civilian cargo-transfer pad; its idle state never invents a dispatched vehicle.
  B(carbon,0,.49,0,1.81,.20,1.75)
  for(const s of [-1,1]){B(al,s*.72,.66,0,.13,.21,1.71);B(foil,s*.45,.59,0,.1,.055,1.64)}
  for(let i=-3;i<=3;i++)B(rail,0,.61,i*.24,1.45,.04,.06)
  B(white,-.91,.86,-.58,.32,.65,.5);B(on?0xa2e2c2:carbon,-.91,1.10,-.29,.22,.08,.03)
 }else if(k===23){
  B(carbon,0,.53,0,1.35,.22,1.40)
  C(al,-.37,1.40,-.20,.39,1.70,.30);C(rail,-.37,.73,-.20,.47,.18);C(foil,-.37,2.24,-.20,.35,.16)
  for(let i=0;i<7;i++)B(al,.80,.66+i*.172,-.22,.30,.048,.79)
  C(white,.36,1.06,-.10,.23,1.02,.26);brace([-.25,1.94,-.2],[.37,1.53,-.1],.062,rail)
  B(carbon,.47,.76,.57,.55,.37,.17);B(on?0x6ce9bb:0x384347,.47,.83,.67,.34,.079,.018)
  const rotor=new T.Group(),a=tools(rotor);rotor.position.set(-.37,2.43,-.2);a.tube(carbon,0,0,0,.33,.07)
  for(let i=0;i<4;i++){const b=a.box(al,0,.07,0,.57,.04,.09);b.rotation.y=i*Math.PI/4}
  bake(rotor);g.add(rotor);g.userData.drive=rotor
 }else if(k===1){
  for(const i of [-1,1]){
   const pivot=i*.715
   C(rail,pivot,.81,0,.074,.86);C(al,pivot,1.05,0,.097,.2)
   brace([pivot,.56,0],[pivot,.98,-.84],.03)
   brace([pivot,.57,0],[pivot,1.56,.76],.03)
   B(al,pivot,1.25,0,1.36,.055,2.62).rotation.x=-.42
   for(let a=-2;a<=2;a++)for(let j=-4;j<=4;j++){
    const z=j*.286
    B((a+j)%2?0x1f2c48:0x28324a,pivot+a*.263,1.289+.408*z,.913*z,.254,.018,.277).rotation.x=-.42
   }
   hull('bat',pivot,.603,.57,.69,.38,.48,0,Math.PI/2)
  }
 }else if(k===15||k===16||k===17){
  for(const sign of [-1,1]){
   const x=sign*.585
   if(k===17){
    for(let j=0;j<3;j++){
     hull('storeS',x,.663+j*.49,-.1,.987,.452,1.52)
     B(rail,x,.66+j*.49,.676,.834,.134,.039)
     B(on&&j*14<(l.rations??0)?0x74ffec:carbon,x,.66+j*.49,.699,.41,.033,.01)
    }
   }else{
    hull('tankS',x,1.26,-.16,1.02,1.67,1.08)
    for(const h of [.67,1.8])C(rail,x,h,-.16,.536,.064)
    C(orange,x,1.17,.45,.04,1.34)
    B(carbon,x,1.15,.538,.115,1.23,.05)
    const fraction=k===15?Number(on):(l.fuel??0)/5000
    if(fraction)B(0x74ffec,x,.55+.6*fraction,.568,.056,1.2*fraction,.015)
    if(k===15)for(let n=0;n<10;n++)B(al,x,.628+n*.101,-.85,1,.039,.376)
   }
   C(al,sign*1.134,1.25,.76,.039,1.65)
   brace([sign*1.134,2,.76],[sign*1.134,.42,-.89])
  }
  hull(k===17?'bat':'probe',0,.67,.77,.65,.39,.34)
  B(orange,0,2.06,.76,2.32,.063,.061)
 }else if(k===14){
  for(const i of [-1,1]){
   for(const z of [-.87,.87]){
    B(rail,i*1.03,1.01,z,.117,1.31,.101)
    B(orange,i*1.03,.65,z,.126,.26,.118)
    brace([i*1.03,1.21,z],[i*.66,1.61,z],.039)
   }
   hull('bat',i*.81,.69,-.34,.351,.63,1.07)
   B(rail,i*.38,.435,0,.16,.048,1.67)
   for(let n=0;n<8;n++)B(orange,i*.38,.468,-.725+n*.205,.146,.014,.06).rotation.y=.36
   B(al,i*1.03,1.68,0,.161,.129,2.02)
   B(light,i*.74,1.53,0,.056,.036,1.46)
  }
  B(rail,0,1.71,0,2.18,.065,1.92)
  for(let n=0;n<11;n++)B(white,n*.197-.985,1.752,0,.181,.029,1.893)
  B(orange,0,1.613,.93,2.19,.15,.137)
  B(carbon,0,1.61,1.01,.424,.107,.028)
  for(const x of [-.12,0,.12])B(on?0x74ffec:rail,x,1.61,1.032,.077,.065,.024)
  hull('storeS',0,.816,-.748,1.132,.77,.312)
  C(foil,0,1.325,0,.046,.537)
  B(rail,0,1.051,0,.436,.078,.144)
 }else if(k===12){
  for(const i of [-1,1]){
   for(let j=0;j<3;j++){
    const y=.66+j*.48
    hull('bat',i*.55,y,-.04,.98,.435,1.27,0,Math.PI/2)
    B(carbon,i*.55,y,.641,.85,.17,.067)
    for(let n=0;n<6;n++)B(rail,i*.55-.31+n*.072,y,.68,.027,.098,.01)
    B(on?0x74ffec:carbon,i*.55+.282,y,.68,.127,.04,.012)
   }
   for(const z of [-.7,.7])C(rail,i*1.09,1.14,z,.044,1.51)
   B(al,i*.55,1.91,0,1.1,.062,1.49)
   brace([i*1.09,.54,.69],[i*1.09,1.84,-.69])
  }
 }else if(k===13){
  hull('rtg',0,1.21,-.15,1,1.56,1)
  for(const i of [-1,1]){
   C(al,i*.78,1.14,-.15,.076,1.47)
   for(let j=0;j<13;j++)B(rail,i*.826,.55+j*.103,-.15,.624,.028,1.52)
   brace([0,1.77,-.15],[i*.78,1.77,-.15],.055,foil)
   B(orange,i*.82,1.856,-.15,.62,.034,1.52)
  }
  hull('probe',0,.71,.641,.617,.541,.374)
 }else if(k===9){
  hull('hub',0,.77,0,.95,.72,.95)
  for(let i=0;i<3;i++){
   const a=i*2*Math.PI/3,b=a+2*Math.PI/3
   const p=(ang:number,y:number,r=.19)=>[r*Math.sin(ang),y,r*Math.cos(ang)]
   brace(p(a,.4),p(a,2.9),.029)
   brace(p(a,.4,.88),p(a,2.25),.012)
   for(let j=0;j<7;j++){
    const h=.48+j*.34
    brace(p(a,h),p(b,h+.34),.013);brace(p(b,h),p(a,h+.34),.013)
   }
  }
  hull('dish',0,3.2,0,1.6,1.14,1.6)
  C(on?0x74ffec:carbon,0,3.85,0,.049,.1)
 }else if(k===3||k===7||k===11){
  for(const i of [-1,1]){
   hull(k===11?'mineS':k===7?'rtg':'tankS',i*.59,1.11,-.19,.92,1.39,1.14)
   for(let j=0;j<4;j++){
    brace([.54*i+j*.047,.48,.82],[.54*i+j*.047,1.18,.82],.018,j===0?foil:al)
    brace([.54*i+j*.047,1.18,.82],[.54*i+j*.047,1.18,.27],.018)
   }
  }
  hull('probe',0,.76,.68,.67,.57,.48)
  for(let i=-1;i<=1;i++)B(light,i*.1,.83,.931,.053,.022,.01)
  C(rail,0,1.25,-.41,.043,1.9)
  C(white,0,2.11,-.41,.072,.18)
 }else{
  const id=k===18?'labM':k===19?'crewL':['hub','','crewL','','labG','labM','store','','cup','','labG'][k]
  const layers=k===10?2:1
  for(let j=0;j<layers;j++){
   const yy=1.12+j*1.29
   hull(id,0,yy,-.14,2.38,1.42,1.44,0,Math.PI/2)
   for(const x of [-.91,.91]){
    for(const z of [-.63,.38])brace([x,.38,z],[x,yy,z],.026)
    C(rail,x,yy,-.14,.69,.056,.69,28).rotation.z=Math.PI/2
    B(al,x,.52+j*1.29,-.14,.13,.21,1.13)
   }
  }
  const top=1.86+(layers-1)*1.29
  if(!k||k===5){
   hull(k?'dishS':'dish',-.54,top+.33,-.14,.79,.77,.78)
   C(al,.66,top+.48,-.18,.022,1.13);C(orange,.66,top+1.05,-.18,.033,.1)
  }
  if(k===18||k===19){
   for(const sign of [-1,1]){
    B(white,sign*.774,1.31,.551,.49,.474,.098)
    B(k===19?0xb44539:0x204b6e,sign*.774,1.31,.612,.344,.112,.033)
    if(k===19)B(0xb44539,sign*.774,1.31,.613,.112,.343,.034)
    else for(const dx of [-1,0,1])B(0x204b6e,sign*.774+dx*.107,1.41,.614,.065,.136,.033)
   }
  }
  if(k===8)hull('dome',0,top+.12,-.16,1.03,.55,1.03)
  if(k===6)for(const i of [-1,1])hull('storeS',i*.81,.722,.664,.6,.6,.43)
  // Pressure seal, wheel, work lights and exterior lines.
  C(rail,0,.91,.715,.422,.55,.422,24).rotation.x=Math.PI/2
  for(const [r,z,c] of [[.42,1,al],[.365,1.03,carbon],[.32,1.05,white],[.28,1.06,rail],[.258,1.07,white],[.09,1.09,glass]]){
   C(c,0,.91,z,r,.035,r,28).rotation.x=Math.PI/2
  }
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6
   C(iron,.393*Math.cos(a),.91+.393*Math.sin(a),1.034,.016,.027,.016,6).rotation.x=Math.PI/2
  }
  // Small recessed warm service strips mark powered airlocks without a per-building dynamic light.
  if(k===0||k===2||k===5||k===8||k===18||k===19){B(rail,0,1.39,.69,.76,.105,.10);B(on?light:carbon,0,1.394,.751,.59,.041,.02)}
  for(const i of [-1,1]){
   for(let j=0;j<3;j++)brace([i*.4,.48+j*.058,.69],[i*1.15,.48+j*.058,.69],.023,j===1?foil:al)
   B(carbon,i*.48,1.25,.67,.14,.095,.16);B(light,i*.48,1.25,.75,.107,.057,.018)
   if(k===4||k===10)for(let j=0;j<layers;j++){
    B(iron,i*.794,1.02+j*1.29,.61,.655,.42,.064)
    for(let n=0;n<4;n++){
     B(0x243934,i*(.566+.151*n),1.02+j*1.29,.646,.137,.36,.024)
     S(on?0x759451:rail,i*(.566+.151*n),.958+j*1.29,.661,.065,.09,.02)
    }
    B(light,i*.795,1.216+j*1.29,.646,.61,.012,.033)
   }
  }
 }
 if((k===3||k===11)&&!l.left){
  const rotor=new T.Group(),trim=tools(rotor);rotor.position.set(.69,.96,.82)
  trim.tube(al,0,0,0,.095,.85,.075,8)
  for(let n=0;n<5;n++){const vane=trim.box(orange,0,-.32+n*.14,0,.34,.06,.085);vane.rotation.y=n*.91}
  bake(rotor);g.add(rotor);g.userData.drive=rotor
 }
 bake(frame);return g
}
export function cat3(id:number,role:number){
 const root=new T.Group(),body=new T.Group();root.add(body);root.scale.setScalar(.81)
 const fur=[0xd37a38,0x80777c,0xf0bc81,0x534453,0xdba598][id%5],suit=[mint,gold,red][role]
 const {ball:S,tube:C,box:B}=tools(body)
 const eyes=new T.Group(),glints=new T.Group()
 body.add(eyes,glints);eyes.position.y=glints.position.y=.86
 S(shell,0,.41,0,.205,.24,.165);B(iron,0,.47,-.16,.24,.28,.19);B(suit,0,.45,.15,.18,.15,.06)
 C(suit,0,.62,0,.216,.078)
 S(shell,0,.86,0,.348,.325,.3);S(glass,0,.85,.09,.327,.302,.267)
 S(fur,0,.84,.147,.296,.267,.237)
 for(const i of [-1,1]){
  C(fur,i*.207,1.074,.12,.158,.263,0,4).rotation.z=-i*.28
  C(0xf2978c,i*.207,1.075,.225,.087,.169,0,3).rotation.z=-i*.28
  S(suit,i*.325,.82,0,.055,.098,.098)
  S(shell,i*.072,.765,.351,.09,.065,.04)
  tools(eyes).ball(0x211c2a,i*.119,0,.366,.029,.046,.023)
  tools(glints).ball(0xffffff,i*.116,.014,.387,.01)
  for(let j=0;j<2;j++)B(bone,i*.225,.766-j*.035,.33,.15,.009,.009).rotation.z=i*(.15-j*.25)
 }
 S(0x754451,0,.785,.394,.035,.021,.018)
 for(const i of [-1,1]){
  for(let j=0;j<3;j++)C(iron,0,.32+j*.031,0,.183,.012)
  B(iron,i*.128,.498,.12,.05,.075,.058)
  B(gold,i*.128,.498,.154,.027,.028,.012)
  C(iron,i*.125,.456,-.192,.038,.233)
 }
 bake(body);bake(eyes);bake(glints)
 const limbs=[-1,1].map(i=>{
  const arm=new T.Group(),leg=new T.Group();body.add(arm);root.add(leg)
  arm.position.set(i*.205,.54,0);leg.position.set(i*.1,.29,0)
  tools(arm).ball(shell,0,-.105,0,.073,.143,.081)
  tools(arm).ball(suit,0,-.205,0,.074)
  tools(leg).ball(bone,0,-.103,0,.079,.143,.088)
  tools(leg).ball(iron,0,-.216,.03,.094,.061,.125)
  return {arm,leg,i}
 })
 const tail=tools(body).ball(fur,-.067,.34,-.285,.062,.058,.23)
 const crate=tools(root).box(gold,0,.42,.284,.39,.3,.25)
 return {root,pose(t:number,walk:boolean,work:boolean,carry:boolean,seat=false,rest=false){
  const sin=Math.sin(t*10)
  const shut=rest||(t+id*.73)%4.7<.102
  eyes.scale.set(shut?1.14:1,shut?.13:1,1)
  glints.visible=!shut
  body.position.y=walk?.037*Math.abs(sin):.012*Math.sin(t*3)
  body.rotation.x=rest?.04*Math.sin(t*2):seat?.08+.065*Math.sin(t*2):work?.15+.15*Math.sin(t*6):0
  crate.visible=carry;tail.rotation.y=.45*Math.sin(t*3)
  for(const {arm,leg,i} of limbs){
   leg.rotation.x=seat?-1.14:walk?i*sin*.58:0
   arm.rotation.x=seat?-1.26+i*.44*Math.sin(t*2.2):rest?-.25:carry?-1.12:walk?-i*sin*.54:work?-1+.4*Math.sin(t*6+i):-.1
  }
 }}
}

// Six driven wheels with ribbed tyres, instrument mast and a hinged cargo crane.
export function worksRover(){
 const g=new T.Group(),frame=new T.Group(),cargo=new T.Group(),boom=new T.Group()
 const {box:B,tube:C}=tools(frame),wheels:T.Group[]=[]
 const metal=0x969a9a,dark=0x343638,white=0xdadad1,coat=0xbb6827
 g.add(frame,cargo,boom)
 B(dark,0,.191,0,.52,.135,.86)
 B(white,0,.278,0,.57,.081,.94)
 B(metal,0,.329,-.123,.51,.031,.58)
 B(white,0,.386,.33,.49,.156,.251)
 B(dark,0,.409,.46,.408,.078,.018)
 for(const i of [-1,1]){
  B(coat,i*.264,.32,-.12,.033,.092,.64)
  C(warm,i*.174,.412,.478,.034,.038).rotation.x=Math.PI/2
  for(const z of [-.335,0,.335]){
   C(metal,i*.267,.153,z,.032,.17).rotation.z=Math.PI/2
   const wheel=new T.Group(),t=tools(wheel)
   g.add(wheel);wheels.push(wheel);wheel.position.set(i*.33,.141,z)
   for(const [c,r,w] of [[dark,.13,.114],[metal,.092,.119],[dark,.066,.124],[coat,.042,.132]])
    t.tube(c,0,0,0,r,w,r,24).rotation.z=Math.PI/2
   for(let j=0;j<16;j++){
    const a=j*Math.PI/8
    t.box(0x505154,0,.132*Math.cos(a),.132*Math.sin(a),.115,.015,.021).rotation.x=a
   }
   bake(wheel)
  }
 }
 C(metal,-.211,.574,.263,.015,.356)
 B(dark,-.211,.751,.263,.146,.075,.085)
 for(const s of [-1,1])C(glass,-.211+s*.045,.75,.311,.024,.025).rotation.x=1.571
 C(coat,.212,.479,.222,.05,.31)
 boom.position.set(.212,.63,.222)
 const arm=tools(boom)
 arm.box(coat,0,0,-.31,.048,.056,.65)
 arm.tube(metal,0,-.047,-.29,.017,.52).rotation.x=Math.PI/2
 arm.tube(dark,0,-.06,-.605,.023,.12)
 bake(boom);bake(frame)
 const model=new T.Group()
  const hull=(id:string,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,rz=0)=>{
  const def=PART[id];if(!def)return;const part=buildPart(def,def.r0,def.r1)
  part.rotation.set(rx,0,rz)
  const bound=new T.Box3().setFromObject(part),size=bound.getSize(new T.Vector3()),mid=bound.getCenter(new T.Vector3())
  if(!isFinite(mid.y)||size.x<.001)return
  part.position.sub(mid)
  const fit=new T.Group();fit.add(part)
  fit.scale.set(w/size.x,h/size.y,d/size.z);fit.position.set(x,y,z)
  part.traverse(m=>{if(m instanceof T.Mesh){m.userData.vesselPart=true;m.castShadow=m.receiveShadow=true}})
  model.add(fit)
 }

 hull('storeS',0,.473,-.115,.426,.264,.489)
 cargo.add(model)
 return {g,pose(distance:number,loaded:boolean,lift:number){
  for(const wheel of wheels)wheel.rotation.x=distance/.14
  cargo.visible=loaded;cargo.position.y=lift*.21;boom.rotation.x=lift*.38
 }}
}

export function utilityLines(points:{x:number,z:number}[],height:(x:number,z:number)=>number,live:(p:{x:number,z:number})=>boolean,cable=false,fuel=false){
 const g=new T.Group(),{tube:C}=tools(g),set=new Set(points.map(p=>p.x*100+p.z))
 for(const p of points){
  const {x,z}=p,h=height(x,z)+.099
  const c=fuel?(live(p)?0xe99839:0xb93025):live(p)?(cable?0xd7b13f:0x318a9f):(cable?0xb93025:0xc56728)
  C(0x52575a,x,h,z,.111,.123,.111,8);C(c,x,h+.072,z,.091,.028,.091,8)
  for(const [dx,dz] of [[1,0],[0,1]])if(set.has((x+dx)*100+z+dz)){
   const dy=height(x+dx,z+dz)+.099-h
   const axis=new T.Vector3(dx,dy,dz)
   for(const [u,r,w,col] of [[.5,.068,axis.length(),cable?c:0xb3b5af],[.16,.07,.05,c],[.84,.07,.05,c]]){
    const part=C(col,x+dx*u,h+dy*u,z+dz*u,r,w,r,10)
    part.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.clone().normalize())
   }
  }
 }
 return bake(g)
}

export function disposeGroup(g:T.Object3D){g.traverse(m=>{if(m instanceof T.Mesh&&!m.userData.vesselPart)m.geometry.dispose()});g.clear()}
