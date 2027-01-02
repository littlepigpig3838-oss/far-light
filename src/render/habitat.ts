import * as T from 'three'
import {tools,bake} from './village.ts'
import {door,key,relief,type Town,type Lot,type Point,type conveyor} from '../sim/town.ts'
const steel=0x858e91,alloy=0xc2c6c4,white=0xe2e0d6,dark=0x292f34,black=0x171b1e,amber=0xbd702b,lit=0x74ffec
const y=(t:Town,p:Point)=>relief(t,p.x,p.z)+1.29
export function gantry(t:Town,plan:ReturnType<typeof conveyor>,root:T.Group,animate:((dt:number,time:number)=>void)[],receiptSince=performance.now()/1000){
 const frame=new T.Group(),{box:B,tube:C}=tools(frame)
 const cells=new Set(t.belts?.map(key))
 for(const p of t.belts??[]){
  const {x,z}=p,h=y(t,p)
  const horizontal=cells.has(key({x:x+1,z}))||cells.has(key({x:x-1,z}))
  const ox=horizontal?0:.425,oz=horizontal?.425:0
  B(steel,x+ox,h-.72,z+oz,.048,1.17,.048)
  B(dark,x+ox,h-1.22,z+oz,.14,.13,.14)
  B(amber,x+ox,h-.27,z+oz,.059,.12,.059)
  B(steel,x+ox/2,h-.136,z+oz/2,.14+ox,.058,.14+oz)
  B(dark,x,h-.061,z,.36,.125,.36)
  C(steel,x,h+.006,z,.17,.02,.17,12)
  C(plan.parent.has(key(p))?lit:0xca462c,x,h+.026,z,.046,.021,.046,10)
  for(const dx of [0,1]){
   const dz=1-dx,q={x:x+dx,z:z+dz}
   if(!cells.has(key(q)))continue
   const dy=y(t,q)-h,len=Math.hypot(1,dy)
   const rotation=new T.Quaternion().setFromEuler(new T.Euler(-Math.atan(dy),dx*Math.PI/2,0,'YXZ'))
   const pos=(o:T.Mesh,u:number,v:number,w:number)=>{
    o.quaternion.copy(rotation)
    o.position.set(u,v,w*len).applyQuaternion(rotation)
    o.position.x+=x;o.position.y+=h;o.position.z+=z
   }
   pos(B(black,0,0,0,.282,.035,len-.28),0,-.02,.5)
   for(const s of [-1,1]){
    pos(B(alloy,0,0,0,.032,.11,len),s*.162,-.025,.5)
    pos(B(amber,0,0,0,.036,.022,len),s*.162,.031,.5)
   }
   for(let j=0;j<6;j++){
    const bar=C(steel,0,0,0,.027,.277,.027,8)
    pos(bar,0,-.016,.21+j*.116)
    bar.rotateZ(Math.PI/2)
   }
  }
 }
 root.add(bake(frame))
 // One reversible trunk. Space departures at the hub and arrivals on the way back.
 // Only today's recorded shipments appear as boxes; a prospective queue is not a delivery.
 function route(l:Lot){const saved=plan.paths.get(l.id);if(saved)return saved;const end=door(l),out=[end];if(!plan.parent.has(key(end)))return [];while(true){const p=plan.parent.get(key(out[0]));if(!p||key(p)===key(out[0]))break;out.unshift(p)}return out}
 const cargo=(t.manifest??[]).flatMap(m=>{if(!['belt','save','fetch','food','ore'].includes(m.mode)||m.kg<=0)return [];const l=t.lots.find(l=>l.id===m.id);return l?[{lot:l,kg:m.kg,inbound:['fetch','food','ore'].includes(m.mode),path:route(l)}]:[]}).filter(m=>m.path.length>1).slice(0,18)
 const out=cargo.filter(m=>!m.inbound),back=cargo.filter(m=>m.inbound)
 const clearance=Math.max(0,...out.map((m,i)=>m.path.length+i*.67))
 const turn=clearance+Math.max(0,...back.map(m=>m.path.length))
 for(const m of cargo){
  const path=m.path
  const start=m.inbound?turn+back.indexOf(m)*.67-(path.length-1):out.indexOf(m)*.67
  const crate=new T.Group(),{box}=tools(crate)
  box(m.inbound?(m.lot.k===11?steel:0x557868):white,0,.107,0,.222,.167,.295)
  for(const z of [-.097,.097])box(dark,0,.109,z,.232,.179,.024)
  box(m.inbound?amber:0x406473,0,.201,0,.12,.014,.11)
  root.add(bake(crate))
  animate.push((_,time)=>{
   const end=path.length-1,f=(time-receiptSince)*1.24-start
   crate.visible=f>=0&&f<=end
   if(!crate.visible)return
   const u=m.inbound?end-f:f
   crate.scale.setScalar(Math.min(1,.45+m.kg/75)*Math.min(1,f*5,(end-f)*5))
   const j=Math.min(end-1,Math.floor(u)),a=path[j],b=path[j+1],k=u-j
   crate.position.set(a.x+(b.x-a.x)*k,y(t,a)*(1-k)+y(t,b)*k+.026,a.z+(b.z-a.z)*k)
   crate.rotation.set(-Math.atan(y(t,b)-y(t,a)),Math.atan2(b.x-a.x,b.z-a.z),0,'YXZ')
  })
 }
}
export const habitable=(l:Lot)=>!l.left&&[2,4,5,8,10,18,19].includes(l.k)
export function cabin(l:Lot,on:boolean,food:boolean,awards:Town['awards']){
 const root=new T.Group(),g=new T.Group(),{box:B,tube:C,ball:S}=tools(g)
 root.add(g);root.position.set(l.x,0,l.z);root.rotation.y=l.r*Math.PI/2
 const lamp=on?0xffda89:dark
 // Cutaway pressure shell, recessed lockers, exposed service conduits and threshold.
 B(dark,0,.303,0,2.66,.198,2.27)
 for(let i=-4;i<=4;i++)B(i%2?steel:0x929797,i*.284,.407,0,.276,.018,2.16)
 for(let i=-4;i<=4;i++){
  B(white,i*.29,1,-1.075,.282,1.22,.09)
  B(dark,i*.29,1.48,-1.013,.213,.106,.036)
  for(let j=0;j<4;j++)B(steel,i*.29,1.445+j*.022,-.991,.194,.008,.009)
  B(steel,i*.29,.59,-1,.018,.33,.075)
 }
 for(const i of [-1,1]){
  B(alloy,i*1.29,.67,0,.084,.55,2.19)
  B(steel,i*1.29,.96,0,.098,.044,2.25)
  B(dark,i*.82,.541,1.09,.88,.267,.085)
  B(amber,i*.82,.684,1.09,.88,.022,.092)
  for(let j=0;j<4;j++)C(j===1?amber:steel,i*1.216,.69+j*.054,0,.022,2.13).rotation.x=Math.PI/2
  B(steel,i*1.22,1.07,-1,.10,1.36,.15)
  B(lamp,i*.62,1.62,-.942,1.09,.036,.07)
  for(let j=0;j<4;j++)B(black,i*(.42+j*.22),.434,.974,.12,.018,.054).rotation.y=-.3
 }
 for(let j=0;j<6;j++)B(steel,0,.375-j*.057,1.13+j*.086,.665,.043,.087)
 B(dark,0,1.643,-1.023,2.68,.069,.238)
 const screen=(x:number)=>{
  B(black,x,1.12,-.934,.57,.382,.056)
  B(on?0x193645:dark,x,1.12,-.898,.525,.335,.016)
  if(on)for(let i=0;i<8;i++)B(i===0?lit:0x7ca1a7,x-.193+i*.054,1.076,-.882,.029,.04+.133*Math.abs(Math.sin(i+x)),.009)
 }
 if(l.k===19){
  screen(0)
  for(const side of [-1,1]){
   const x=side*.908
   B(steel,x,.593,0,.445,.348,1.264)
   B(0x47616e,x,.812,0,.546,.119,1.54)
   S(white,x,.891,-.481,.232,.062,.176)
   for(const end of [-1,1]){
    C(alloy,x+end*.265,1.076,-.385,.026,.544)
    C(steel,x+end*.265,.887,.17,.018,.805).rotation.x=Math.PI/2
   }
   B(white,x,1.344,-.385,.592,.104,.195)
   B(on?lit:dark,x,1.283,-.385,.492,.022,.124)
   B(white,x,1.16,-.916,.491,.412,.122)
   for(const d of [-1,1])B(0x993a32,x,1.16,-.844,d<0?.089:.293,d<0?.293:.089,.021)
  }
 }else if(l.k===18){
  screen(-.373);screen(.373)
  for(const side of [-1,1]){
   for(let j=0;j<3;j++){
    const x=side*.946,z=-.631+j*.594
    B(steel,x,.643,z,.268,.434,.457)
    B(white,x,.878,z,.477,.061,.555)
    B(black,x+side*.072,1.056,z,.048,.29,.404).rotation.z=-side*.17
    B(on?0x2a5162:dark,x+side*.044,1.052,z,.013,.231,.361).rotation.z=-side*.17
    for(let row=0;row<5;row++)B(steel,x-side*.102,.915,z-.116+row*.058,.134,.017,.04)
    if(on)for(let n=0;n<4;n++)B(n===j?lit:alloy,x+side*(.002+n*.008),1.136-n*.051,z,.015,.012,.095+n*.044)
   }
  }
 }else if(l.k===2){
  for(const i of [-1,1]){
   const x=i*.861
   B(dark,x,.495,0,.707,.145,1.755)
   B(white,x,.604,0,.68,.102,1.7)
   B(0x456372,x,.68,.204,.68,.074,1.216)
   for(let j=0;j<6;j++)B(0x5e7987,x,.72,-.33+j*.21,.677,.016,.019)
   S(0xe9e5d7,x,.695,-.611,.297,.093,.187)
   B(steel,x,1.092,-.938,.67,.491,.132)
   B(white,x,1.087,-.855,.639,.46,.041)
   B(dark,x,1.102,-.829,.161,.033,.016)
   for(const side of [-1,1]){
    B(steel,x+side*.284,1.093,-.825,.012,.415,.023)
    B(steel,x+side*.307,.746,.204,.023,.043,1.218)
   }
   B(lamp,x,1.347,-.799,.45,.024,.092)
   for(const dz of [-.21,.594]){
    B(dark,x,.733,dz,.63,.009,.044)
    B(alloy,x+.21*i,.74,dz,.063,.013,.047)
   }
  }
  screen(0)
 }else if(l.k===8){
  B(white,0,.731,0,.567,.055,1.65)
  for(const x of [-.28,.28])B(steel,x,.755,0,.012,.016,1.652)
  for(let j=0;j<5;j++)B(steel,0,.763,-.788+j*.394,.553,.009,.009)
  for(let j=0;j<5;j++){
   const x=(j<3?-.96:.44)+(j%3)*.26
   B(black,x,1.16,-.934,.207,.27,.045)
   if(!awards?.[j])continue
   B(j%2?0x32647a:0x983c2a,x,1.211,-.896,.101,.117,.023)
   C(0xb89147,x,1.125,-.87,.078,.027,.078,12).rotation.x=Math.PI/2
   C(alloy,x,1.125,-.85,.041,.012,.041,6).rotation.x=Math.PI/2
  }
  for(const i of [-1,1]){
   C(steel,0,.566,i*.59,.047,.295)
   for(const side of [-1,1]){
    const x=side*.616,z=i*.418
    B(dark,x,.52,z,.355,.19,.389)
    B(0x47616e,x,.635,z,.376,.054,.396)
    B(steel,side*.802,.708,z,.031,.375,.353).rotation.z=-side*.12
    B(0x47616e,side*.792,.795,z,.048,.213,.346).rotation.z=-side*.12
    for(const dz of [-.171,.171])B(steel,x,.666,z+dz,.296,.022,.016)
    C(alloy,side*.146,.775,z,.091,.041,.112)
    C(dark,side*.146,.796,z,.096,.004)
    if(on&&food){
     S(0xcf8945,side*.146,.805,z,.069,.028,.061)
     for(let j=0;j<4;j++)S(0x75934d,side*(.119+j*.016),.821,z+.033,.013,.01,.022)
    }
    C(white,side*.159,.819,z+.151,.036,.11)
    C(dark,side*.159,.876,z+.151,.029,.006)
    B(steel,side*.147,.773,z-.151,.151,.009,.013)
    S(alloy,side*.067,.774,z-.151,.031,.009,.019)
   }
  }
  screen(0)
 }else for(const side of [-1,1]){
  const x=side*.94
  B(alloy,x,.595,0,.517,.359,1.74)
  B(dark,x,.798,0,.552,.048,1.79)
  for(let j=0;j<5;j++){
   const z=-.683+j*.34
   B(white,x,.61,z,.522,.256,.318)
   if(l.k===5){
    C(steel,x,.902,z,.068,.159)
    C(amber,x,.996,z,.073,.039)
    C(dark,x,.952,z,.071,.012)
    B(white,x-side*.068,.91,z,.008,.053,.092)
    for(let n=0;n<4;n++)B(black,x-side*.074,.91,z-.034+n*.018,.006,.032,.007)
    B(steel,x+.161*side,.861,z,.088,.076,.212)
    B(on?lit:black,x+.161*side,.902,z,.039,.012,.025)
   }else{
    C(steel,x,.859,z,.13,.07)
    C(dark,x,.895,z,.103,.009)
    C(0x73914f,x,.94,z,.009,.108)
    for(let i=0;i<8;i++){
     const a=i*2.4+j*1.26
     const leaf=S([0x476137,0x708844,0x618342][i%3],x,.919,z,1)
     const p=leaf.geometry.attributes.position
     for(let k=0;k<p.count;k++){
      const u=p.getX(k),v=(p.getY(k)+1)/2
      p.setXYZ(k,u*.057*(.51+v),v*(.24-i*.013)-v*v*.115+.026*Math.abs(u)+.006*p.getZ(k),v*(.071+i*.016))
     }
     leaf.geometry.computeVertexNormals()
     leaf.rotation.y=a
    }
   }
  }
  if(l.k!==5){
   for(const z of [-.82,.82])C(steel,x,1.17,z,.014,.61)
   B(alloy,x,1.483,0,.196,.054,1.71)
   for(const d of [-.061,.061])B(lamp,x+d,1.45,0,.032,.013,1.64)
  }
  screen(side*.414)
 }
 bake(g)
 if(on){const fill=new T.PointLight(0xffcb89,1.22,2.95,2);fill.position.set(0,1.78,0);root.add(fill);const rim=new T.PointLight(0x91b4d1,.44,2.2,2);rim.position.set(-.83,1.37,-.70);root.add(rim)}
 return root
}
