/** 據點的連接：沿地面鋪的管線、立柱工作燈、中央接線箱與穗灣的旗。船接上或拆下就重鋪 */
import * as T from 'three'; import { BODY, floor } from '../sim/bodies.ts'; import type { Base } from '../sim/outpost.ts'; import type { Vessel } from '../sim/vessel.ts';
const Y = new T.Vector3(0, 1, 0), steel = new T.MeshStandardMaterial({ color: 0x9a9c98, roughness: .5, metalness: .7 }), rub = new T.MeshStandardMaterial({ color: 0x2b2d2e, roughness: .85 }), white = new T.MeshStandardMaterial({ color: 0xd9d6cc, roughness: .6 }), amber = new T.MeshStandardMaterial({ color: 0xb97a35, roughness: .6 });
const disc = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.18, 'rgba(255,255,255,.62)'); r.addColorStop(.5, 'rgba(255,255,255,.16)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
const cloth = new T.MeshStandardMaterial({ color: 0x3f7f86, roughness: .9, side: T.DoubleSide }), badge = new T.MeshStandardMaterial({ color: 0xf0c15e, roughness: .8, side: T.DoubleSide });
import {registered} from '../sim/stationRegistry.ts'
import {registerStation} from '../sim/stationSolid.ts'
import {siteFrame} from '../sim/site.ts'
import {capacity,connected,autoLines,conveyor,key,relief,survey} from '../sim/town.ts'
import {gantry} from './habitat.ts'
import {module3,utilityLines} from './village.ts'
export class Camp {
  private unregister?:()=>void
  private logistics=new T.Group()
  private moves:((dt:number,time:number)=>void)[]=[]
  private pool = new T.MeshBasicMaterial({ map: disc, color: 0, transparent: true, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }); private halo = new T.SpriteMaterial({ map: disc, color: 0, transparent: true, blending: T.AdditiveBlending, depthWrite: false });
  /** 燈光照在地上的那一圈，貼著地形起伏 */
  private glow(b: Base, hub: T.Vector3, p: T.Vector3, R: number) { const g = new T.PlaneGeometry(R * 2, R * 2, 14, 14).rotateX(-Math.PI / 2), a = g.attributes.position, B = BODY[b.body]; for (let i = 0; i < a.count; i++) { const w = new T.Vector3(a.getX(i) + p.x, 0, a.getZ(i) + p.z).applyQuaternion(this.q).addScaledVector(hub, B.radius).normalize(), q = this.at(b, w, .08); a.setXYZ(i, q.x, q.y, q.z); } const o = new T.Mesh(g, this.pool); o.renderOrder = 3; this.yard.add(o); }
  /** 燈一直留在場景裡，只調亮度：開關燈會讓所有材質重新編譯，畫面會頓 */ root = new T.Group(); yard = new T.Group(); private key = ''; private bulb = new T.MeshBasicMaterial({ color: 0xffffff }); private light = new T.PointLight(0xffdca8, 0, 70, 1.6); private q = new T.Quaternion(); private o = new T.Vector3();
  constructor() { this.yard.visible = false; this.root.add(this.light, this.yard); this.light.position.set(0, 5, 0); }
  private clear() { this.unregister?.();this.unregister=undefined;this.moves=[]; for (const c of [...this.yard.children]) { this.yard.remove(c); c.traverse(x => { if (x instanceof T.Mesh&&!x.userData.vesselPart) x.geometry.dispose(); }); } }
  /** 天體固定方向 → 這裡的座標 */
  private at(b: Base, d: T.Vector3, up = 0) { const B = BODY[b.body]; return d.clone().normalize().multiplyScalar(B.radius + floor(B, d.clone().normalize()) + up).sub(this.o).applyQuaternion(this.q.clone().invert()); }
  build(b: Base, M: Vessel[]) {
    const town=b.town,r=town&&capacity(town)
    const lines=town?JSON.stringify([town.fuelLines,town.belts,town.cables,town.pipes,r!.active.map(a=>a.id),r!.farms.map(a=>a.id),r!.spare>0,town.projects]):''
    const D = M.filter(v => v.phase === 'landed').map(v => v.toFixed(v.r).normalize()), k = [b.id,b.body,lines,b.town?.lots.map(l=>[l.k,l.x,l.z,l.r,!!l.left,l.left?l.sent:0].join(',')).join(';'),b.plant?.mode,!!b.plant?.job,b.plant?.made,!!b.harvest,Math.floor((b.plant?.kg.reduce((a,n)=>a+n,0)??0)/5000)].join(':') + D.map(d => d.toArray().map(x => x.toFixed(6)).join()).join('|'); if (k === this.key) return; this.key = k; this.clear(); const B = BODY[b.body], c = new T.Vector3(...b.dir).normalize(), w = D.length ? D.reduce((a, d) => d.distanceTo(c) < a.distanceTo(c) ? d : a) : c;
    // 接線箱放在主艙旁邊 9 公尺，別埋在船底下
    const e = new T.Vector3().crossVectors(Y, w); if (e.lengthSq() < 1e-6) e.set(1, 0, 0); e.normalize(); const hub = w.clone().addScaledVector(e, 9 / B.radius).normalize(); this.q.setFromUnitVectors(Y, hub); this.o.copy(hub).multiplyScalar(B.radius + floor(B, hub));
    const add = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number, p: T.Object3D = this.yard) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
    if(b.town){
      const t=b.town,{north,east,dir:siteDir}=siteFrame(b)
      const orient=this.q.clone().invert().multiply(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(east,c,north.clone().negate())))
      for(const l of t.lots){
        const dir=siteDir(l.x,l.z)
        const g=module3(l,r!.active.includes(l))
        g.position.copy(this.at(b,dir,.06+3*(survey(t,l).base-relief(t,l.x,l.z))))
        g.scale.setScalar(3);g.quaternion.premultiply(orient)
        this.yard.add(g)
      }
      const grid=this.logistics=new T.Group()
      grid.position.copy(this.at(b,siteDir(0,0),.06))
      grid.scale.setScalar(3);grid.quaternion.copy(orient)
      const water=connected(t)
      grid.add(utilityLines(t.pipes??autoLines(t),(x,z)=>relief(t,x,z),p=>!t.pipes||water.has(key(p))))
      if(t.fuelLines?.length){
        const live=connected(t,'fuelLines')
        const net=utilityLines(t.fuelLines,(x,z)=>relief(t,x-.21,z-.21),p=>live.has(key(p)),true,true)
        net.position.set(-.21,0,-.21);grid.add(net)
      }
      if(t.cables){
        const current=connected(t,'cables')
        const net=utilityLines(t.cables,(x,z)=>relief(t,x+.21,z+.21),p=>current.has(key(p)),true)
        net.position.set(.21,0,.21);grid.add(net)
      }
      if(t.belts?.length){
        const room=60000-(b.plant?.kg.reduce((a,n)=>a+n,0)??0)-(b.plant?.cargo?.kg.reduce((a,n)=>a+n,0)??0)
        gantry(t,conveyor(t,room),grid,this.moves)
      }
      this.yard.add(grid)
      if(!registered(b))this.unregister=registerStation(b.body,t,this.o,this.q,this.yard.children.slice(0,t.lots.length))
    }
    if(b.plant||b.harvest){
      const p=b.plant, civil=!!p?.made||!!p?.job;
      const bay=(offset:number,z:number)=>{
        const g=new T.Group(), n=hub.clone().cross(e);
        const dir=hub.clone().addScaledVector(e,offset/B.radius).addScaledVector(n,z/B.radius).normalize();
        g.position.copy(this.at(b,dir));this.yard.add(g);return g;
      };
      const kiln=bay(5,3);
      add(new T.CylinderGeometry(1,1.25,2.6,16),white,0,1.35,0,kiln);
      for(const y of [.35,2,2.5])add(new T.CylinderGeometry(1.25-y*.08,1.26-y*.08,.12,16),amber,0,y,0,kiln);
      add(new T.CylinderGeometry(.14,.22,1.4,8),steel,0,3,0,kiln);
      add(new T.SphereGeometry(.14,8,6),this.bulb,0,3.75,0,kiln);
      const count=Math.min(12,Math.floor((p?.kg.reduce((a,n)=>a+n,0)??0)/5000));
      for(let i=0;i<count;i++){const g=bay(3+i%4*1.6,-3-Math.floor(i/4)*1.35);add(new T.BoxGeometry(1.45,.95,1.15),cloth,0,.5,0,g);for(const x of [-.52,.52])add(new T.BoxGeometry(.1,1,1.2),steel,x,.5,0,g);}
      if(civil){
        const g=bay(16,1);
        for(const x of [-4,4])for(const z of [-3,3]){add(new T.BoxGeometry(.45,7,.45),steel,x,3.5,z,g);add(new T.BoxGeometry(.75,1,.75),amber,x,.5,z,g);}
        for(const z of [-3,3])add(new T.BoxGeometry(9,.55,.55),amber,0,7,z,g);
        for(const x of [-4,4])add(new T.BoxGeometry(.55,.55,6),steel,x,7,0,g);
        add(new T.BoxGeometry(9,.15,7),rub,0,.12,0,g);
        if(p?.job)add(new T.CylinderGeometry(1.7,1.7,4,24),white,0,2.2,0,g);
      }
    }
    add(new T.BoxGeometry(1.5, .9, .9), white, 0, .5, 0); add(new T.BoxGeometry(1.54, .1, .94), amber, 0, .78, 0); add(new T.BoxGeometry(.5, .4, .04), rub, -.35, .42, .46); for (const x of [.2, .42, .64]) add(new T.CylinderGeometry(.07, .07, .12, 14).rotateX(Math.PI / 2), steel, x, .4, .47); for (const x of [-.65, .65]) for (const z of [-.35, .35]) add(new T.CylinderGeometry(.04, .07, .5, 8), steel, x, .02, z);
    add(new T.CylinderGeometry(.035, .05, 4.2, 10), steel, -1.5, 2.1, 0); add(new T.PlaneGeometry(1.5, .9), cloth, -.73, 3.7, 0); add(new T.CircleGeometry(.2, 28), badge, -.73, 3.7, .012);
    this.glow(b, hub, new T.Vector3(), 13); const hubP = new T.Vector3(0, .35, 0); D.forEach((d, n) => {
      const end = this.at(b, d), L = Math.hypot(end.x, end.z); if (L < 2) return; const side = new T.Vector3(-end.z / L, 0, end.x / L), N = Math.max(5, Math.min(40, Math.ceil(L / 5)));
      for (const [off, r, m] of [[0, .07, rub], [.22, .045, steel]] as const) { const P: T.Vector3[] = []; for (let i = 0; i <= N; i++) { const f = i / N, u = hub.clone().lerp(d, f).normalize(), p = this.at(b, u, r); p.addScaledVector(side, off + Math.sin(f * Math.PI) * Math.sin(f * 9 + n) * Math.min(1.6, L * .04)); if (!i) p.copy(hubP).addScaledVector(side, off); P.push(p); } const top = P[N]; top.y += .7; const g = new T.TubeGeometry(new T.CatmullRomCurve3(P), N * 5, r, 8); const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; this.yard.add(o); }
      const lamps = Math.min(8, Math.max(1, Math.floor(L / 18))); for (let i = 0; i < lamps; i++) { const f = (i + .7) / (lamps + .4), p = this.at(b, hub.clone().lerp(d, f).normalize()).addScaledVector(side, 1.6), G = new T.Group(); G.position.copy(p); this.yard.add(G); add(new T.CylinderGeometry(.03, .045, 2.6, 8), steel, 0, 1.3, 0, G); for (let j = 0; j < 3; j++) { const s = add(new T.CylinderGeometry(.018, .018, .8, 6), steel, Math.cos(j * 2.094) * .2, .3, Math.sin(j * 2.094) * .2, G); s.rotation.set(Math.sin(j * 2.094) * -.55, 0, Math.cos(j * 2.094) * .55); } add(new T.CylinderGeometry(.05, .13, .12, 14), rub, 0, 2.74, 0, G); const l = add(new T.SphereGeometry(.17, 18, 12), this.bulb, 0, 2.56, 0, G); l.castShadow = false; const h = new T.Sprite(this.halo); h.position.set(0, 2.56, 0); h.scale.setScalar(1.7); G.add(h); this.glow(b, hub, p, 10); }
    });
  }
  /** on：有沒有電；day：現在多亮 */
  place(b: Base, s: Vessel, qF: T.Quaternion, cam: T.Vector3, on: boolean, day: number) { const Q = new T.Quaternion().setFromAxisAngle(Y, s.spinAngle).premultiply(qF); this.root.position.copy(this.o).applyQuaternion(Q).add(BODY[b.body].pos(s.t, new T.Vector3()).applyQuaternion(qF)).sub(cam); this.root.quaternion.copy(Q).multiply(this.q); this.yard.visible = this.root.position.length() < 6000; this.logistics.visible=this.root.position.lengthSq()<850*850
    if(this.logistics.visible)for(const move of this.moves)move(0,s.t)
    const k = on ? 1 - .85 * day : 0; this.bulb.color.setRGB(.12 + 2.6 * k, .11 + 2.1 * k, .1 + 1.5 * k); this.pool.color.setRGB(.34 * k, .27 * k, .18 * k); this.halo.color.setRGB(1.6 * k * (1 - .8 * day), 1.2 * k * (1 - .8 * day), .7 * k * (1 - .8 * day)); this.light.intensity = on && this.yard.visible ? 90 * (1 - day) : 0; }
  hide() { if(this.unregister){this.unregister();this.unregister=undefined;this.key=''} this.yard.visible = false; this.light.intensity = 0; }
}
