import * as T from 'three'
import {buildPart} from './rocket.ts'
import {PART} from '../sim/parts.ts'
import {catalog,type Lot} from '../sim/town.ts'
const bone=0xe7e4cd, shell=0xfdf3dc, iron=0x384459, mint=0x4bbda9, red=0xe96738, gold=0xfaba51, glass=0x254961, warm=0xffda89
const mats=new Map<number,T.MeshStandardMaterial>()
function paint(c:number){
 if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.64,metalness:.12,emissive:[warm,0x74ffec].includes(c)?c:0,emissiveIntensity:.64}))
 return mats.get(c)!
}
function tools(g:T.Group){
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
  const def=PART[id],part=buildPart(def,def.r0,def.r1)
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
 for(let a=0;a<7;a++)B(al,0,.37-a*.048,.985+a*.088,.56,.046,.081)
 if(l.left>0){
  const bill=catalog[k],completion=(l.sent??(l.left===bill[4]?0:bill[1]+bill[2]+bill[3]))/(bill[1]+bill[2]+bill[3])
  let pallets=Math.ceil(completion*4)
  for(const i of [-1,1])for(const j of [-1,1]){
   if(!completion){
    C(al,i,.56,j*.86,.021,.36);C(orange,i,.76,j*.86,.048,.085)
    B(rail,0,.45,j*.86,1.96,.041,.038)
    continue
   }
   brace([i,.38,j*.86],[i,1.64,j*.86],.029)
   brace([i,.4,j*.86],[-i,1.6,j*.86],.015)
   B(rail,0,1.6,j*.86,2,.061,.046);B(al,i,1.6,0,.05,.066,1.77)
   if(pallets-->0)hull('storeS',i*.66,.67,j*.43,.78,.5,.66)
  }
  C(orange,-1,completion?1.66:.8,.86,.043,.11)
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
  const id=['hub','','crewL','','labG','labM','store','','cup','','labG'][k]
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
 bake(frame);return g
}
export function cat3(id:number,role:number){
 const root=new T.Group(),body=new T.Group();root.add(body);root.scale.setScalar(.81)
 const fur=[0xd37a38,0x80777c,0xf0bc81,0x534453,0xdba598][id%5],suit=[mint,gold,red][role]
 const {ball:S,tube:C,box:B}=tools(body)
 S(shell,0,.41,0,.205,.24,.165);B(iron,0,.47,-.16,.24,.28,.19);B(suit,0,.45,.15,.18,.15,.06)
 C(suit,0,.62,0,.216,.078)
 S(shell,0,.86,0,.348,.325,.3);S(glass,0,.85,.09,.327,.302,.267)
 S(fur,0,.84,.147,.296,.267,.237)
 for(const i of [-1,1]){
  C(fur,i*.207,1.074,.12,.158,.263,0,4).rotation.z=-i*.28
  C(0xf2978c,i*.207,1.075,.225,.087,.169,0,3).rotation.z=-i*.28
  S(suit,i*.325,.82,0,.055,.098,.098)
  S(shell,i*.072,.765,.351,.09,.065,.04)
  S(0x211c2a,i*.119,.86,.366,.029,.046,.023)
  S(0xffffff,i*.116,.874,.387,.01)
  for(let j=0;j<2;j++)B(bone,i*.225,.766-j*.035,.33,.15,.009,.009).rotation.z=i*(.15-j*.25)
 }
 S(0x754451,0,.785,.394,.035,.021,.018)
 for(const i of [-1,1]){
  for(let j=0;j<3;j++)C(iron,0,.32+j*.031,0,.183,.012)
  B(iron,i*.128,.498,.12,.05,.075,.058)
  B(gold,i*.128,.498,.154,.027,.028,.012)
  C(iron,i*.125,.456,-.192,.038,.233)
 }
 bake(body)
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
 return {root,pose(t:number,walk:boolean,work:boolean,carry:boolean){
  const sin=Math.sin(t*10)
  body.position.y=walk?.037*Math.abs(sin):.012*Math.sin(t*3)
  body.rotation.x=work?.15+.15*Math.sin(t*6):0
  crate.visible=carry;tail.rotation.y=.45*Math.sin(t*3)
  for(const {arm,leg,i} of limbs){
   leg.rotation.x=walk?i*sin*.58:0
   arm.rotation.x=carry?-1.12:walk?-i*sin*.54:work?-1+.4*Math.sin(t*6+i):-.1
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
  const def=PART[id],part=buildPart(def,def.r0,def.r1)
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

export function utilityLines(points:{x:number,z:number}[],height:(x:number,z:number)=>number,live:(p:{x:number,z:number})=>boolean,cable=false){
 const g=new T.Group(),{tube:C}=tools(g),set=new Set(points.map(p=>p.x*100+p.z))
 for(const p of points){
  const {x,z}=p,h=height(x,z)+.099
  const c=live(p)?(cable?0xd7b13f:0x318a9f):(cable?0xb93025:0xc56728)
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
