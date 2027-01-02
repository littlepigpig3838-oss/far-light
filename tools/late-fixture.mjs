// Synthetic acceptance fixture only; never read or modify the player's storage.
import {newWorld} from '../src/sim/world.ts';import {Career} from '../src/sim/career.ts';import {Knowledge} from '../src/sim/knowledge.ts';import {Vessel} from '../src/sim/vessel.ts';
import {NEAR,DAY} from '../src/sim/bodies.ts';import {found} from '../src/sim/outpost.ts';import {make} from '../src/sim/design.ts';import {pack} from '../src/sim/fleet.ts';
import {newPlant} from '../src/sim/plant.ts';import {createTown} from '../src/sim/town.ts';
export function fixture(){
 const w=newWorld(),c=new Career(),k=new Knowledge(),fleet=[];w.day=20;k.t=20*DAY;c.seen=true;c.funds=4200;c.returnReserve=180;c.lifeReserve=70;c.mine.sat=1;
 for(let i=0;i<3;i++){const v=new Vessel(make('守站船'+i,[],['probe','tank4','rtg']));v.body=NEAR;v.t=k.t;v.phase='landed';v.restDir.set(Math.cos(i*.6),Math.sin(i*.6),0);v.restR=NEAR.radius+NEAR.height(v.restDir)+4;v.r.copy(v.restDir).multiplyScalar(v.restR);v.board([]);
 const b=found(w.bases,v,k.t);b.name=['檢驗一站','檢驗二站','檢驗三站'][i];b.plant=newPlant();b.plant.kg=i===0?[9000,1200,1000]:[500,500,0];const t=b.town=createTown();t.food=20;t.water=120;
 t.cats=i===1?[]:[{id:21,name:'栗子',role:3},{id:22,name:'晨光',role:8}];for(const [kind,count] of [[13,14],[2,6],[3,4],[4,8],[19,1],[8,1],[6,2]])for(let a=0;a<count;a++){const id=t.lots.length;t.lots.push({id,k:kind,x:((id%7)-3)*4,z:(Math.floor(id/7)-3)*4,r:0,left:0});}t.serial=100;
 fleet.push(pack(v.design.name,v.design,v));}
 return {slot:JSON.stringify({know:k.save(),world:w,best:{intro:1},career:c.save(),sci:{},flags:[],museum:[],quest:[],digs:[]}),fleet:JSON.stringify(fleet)};
}
