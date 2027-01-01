import * as T from 'three';
import { solidsNear, touch } from '../sim/solid.ts';
import { BODY, NEAR, floor, type Body } from '../sim/bodies.ts';
import { mare } from '../sim/moon.ts';
import type { Vessel } from '../sim/vessel.ts';
import { canvas, rng } from './textures.ts';
/** 出艙：第一人稱在近月上走路、跳、插旗、撿石頭。座標都是月面座標（原點在近月中心） */
export interface Flag { d: number[]; yaw: number; name: string; /** 在哪個天體上 */ b?: string }
const Y = new T.Vector3(0, 1, 0), EYE = 1.62;
type Kind = { n: string; c: number; sea: number };
const OTHER: Record<string, Kind[]> = {
  rust: [{ n: '紅砂岩', c: 0x9a4d2c, sea: .5 }, { n: '赤鐵礦小球', c: 0x5b3a36, sea: .5 }, { n: '石膏晶片', c: 0xd9cdbb, sea: .5 }, { n: '古河床礫石', c: 0x8a6f5a, sea: .5 }],
  mist: [{ n: '柱狀玄武岩', c: 0x2c2d31, sea: .5 }, { n: '覆苔碎石', c: 0x5d5a22, sea: .5 }, { n: '硫磺結晶', c: 0xc9b23c, sea: .5 }, { n: '海蝕浮石', c: 0x77766f, sea: .5 }],
  rime: [{ n: '透明古冰', c: 0xbfd9e6, sea: .5 }, { n: '含鹽冰', c: 0xb08a72, sea: .5 }, { n: '霜殼', c: 0xf0f4f7, sea: .5 }, { n: '冰裡的黑砂', c: 0x3c4046, sea: .5 }],
  ember: [{ n: '焦黑橄欖岩', c: 0x3a352e, sea: .5 }, { n: '石墨片', c: 0x232326, sea: .5 }, { n: '衝擊玻璃', c: 0x4a5a44, sea: .5 }, { n: '硫化鐵', c: 0x8a7a44, sea: .5 }],
  skip: [{ n: '紅褐碎石', c: 0x7a5544, sea: .5 }, { n: '赭原飛來的石頭', c: 0xa85a34, sea: .5 }, { n: '鬆散角礫', c: 0x6a5a50, sea: .5 }],
  glow: [{ n: '硫磺花', c: 0xd8c040, sea: .5 }, { n: '新凝的熔岩', c: 0x1c1a1a, sea: .5 }, { n: '二氧化硫霜', c: 0xe8e6da, sea: .5 }, { n: '紅硫塊', c: 0xa84420, sea: .5 }],
  veil: [{ n: '圓潤的水冰卵石', c: 0xc9a070, sea: .5 }, { n: '有機沙', c: 0x6a4426, sea: .5 }, { n: '蠟狀結晶', c: 0xd0b060, sea: .5 }, { n: '湖岸鹽殼', c: 0xd8c8a8, sea: .5 }],
  hoar: [{ n: '噴泉雪', c: 0xf2f8fa, sea: .5 }, { n: '青色古冰', c: 0x86c4cc, sea: .5 }, { n: '氨冰', c: 0xcfe0d8, sea: .5 }, { n: '二氧化矽砂', c: 0xb0b4b0, sea: .5 }],
  lamp: [{ n: '紅色有機霜', c: 0x9a4a34, sea: .5 }, { n: '氮冰', c: 0xe4e0dc, sea: .5 }, { n: '加工過的金屬片', c: 0xb0b8bc, sea: .5 }, { n: '會發微光的砂', c: 0x9fd0c0, sea: .5 }],
  salt: [{ n: '鹽晶簇', c: 0xf0ece4, sea: .5 }, { n: '蘇打殼', c: 0xd8dcdc, sea: .5 }, { n: '含水黏土', c: 0x6a625a, sea: .5 }, { n: '夾著氣泡的古鹽', c: 0xbfd4d8, sea: .5 }],
  plume: [{ n: '彗星的黑殼', c: 0x24211f, sea: .5 }, { n: '鬆得像雪的冰', c: 0xdcebf2, sea: .5 }, { n: '星際塵團', c: 0x6b6660, sea: .5 }],
  comb: [{ n: '蜂窩岩', c: 0xb89a6a, sea: .5 }, { n: '空心石', c: 0xa07c50, sea: .5 }, { n: '坑底黑粉', c: 0x2a241e, sea: .5 }],
  glass: [{ n: '夜璃碎片', c: 0x141824, sea: .5 }, { n: '帶虹彩的薄片', c: 0x3a4a6a, sea: .5 }, { n: '冰藍玻璃珠', c: 0x7ab0c4, sea: .5 }],
  herd: [{ n: '環上掉下來的冰粒', c: 0xe6ddc8, sea: .5 }, { n: '壓成塊的環塵', c: 0xb8a888, sea: .5 }, { n: '圓冰珠', c: 0xdfe8ee, sea: .5 }],
  dusk: [{ n: '黑面的焦油塵', c: 0x2a201a, sea: .5 }, { n: '白面的老冰', c: 0xe8e6e0, sea: .5 }, { n: '高牆的碎角', c: 0x8c8276, sea: .5 }, { n: '半黑半白的石頭', c: 0x77706a, sea: .5 }],
  tide: [{ n: '藍冰', c: 0x4a90c8, sea: .5 }, { n: '崖底的白霜', c: 0xe2eef6, sea: .5 }, { n: '一層藍一層白的冰', c: 0x8cb8d8, sea: .5 }, { n: '擠碎的角礫', c: 0x567088, sea: .5 }],
  reef: [{ n: '粉紅色的霜枝', c: 0xd88a80, sea: .5 }, { n: '曬紅的甲烷冰', c: 0xa84c40, sea: .5 }, { n: '白氮冰', c: 0xeee2de, sea: .5 }, { n: '空心的小塔', c: 0xc07068, sea: .5 }],
  moss: [{ n: '發光絨的根石', c: 0x3c6a62, sea: .5 }, { n: '紫色絨塊', c: 0x6a4478, sea: .5 }, { n: '湖邊圓石', c: 0x75727a, sea: .5 }, { n: '空的孢子殼', c: 0xcfc4b0, sea: .5 }],
  'hidden-1': [{ n: '碳質碎塊', c: 0x26231f, sea: .5 }, { n: '鎳鐵碎片', c: 0x8c8880, sea: .5 }, { n: '有機暗岩', c: 0x3a2622, sea: .5 }, { n: '水合礦物', c: 0x4c5556, sea: .5 }],
};
const KINDS: Kind[] = [{ n: '玄武岩', c: 0x35343a, sea: 1 }, { n: '斜長岩', c: 0xc9c5bb, sea: 0 }, { n: '角礫岩', c: 0x7e776d, sea: .5 }, { n: '橘色火山玻璃', c: 0xb0622a, sea: 1 }, { n: '橄欖石碎塊', c: 0x6c7650, sea: .6 }];
interface Rock { m: T.Mesh; n: string; p: T.Vector3 }
export const kindsOf = (b: Body) => OTHER[b.id] ?? KINDS;
export class Eva {
  b: Body = NEAR;
  group = new T.Group(); on = false; yaw = 0; pitch = -.05; p = new T.Vector3(); v = new T.Vector3(); ground = true; flags: Flag[] = []; rocks: Rock[] = []; prompt = ''; act: 'rock' | 'ship' | 'climb' | '' = ''; /** 正在爬：離艙門底多遠（往下為正） */ climb: number | null = null; ladder = true; private rope: T.Mesh; stepped = 0;
  private flagObjs: { f: Flag; o: T.Group; p: T.Vector3 }[] = []; private body: T.Group; private prints: T.InstancedMesh; private pi = 0; private printP: T.Vector3[] = []; private printQ: T.Quaternion[] = []; private pick: Rock | null = null; private cloth: T.Texture; private rockG: T.BufferGeometry;
  constructor() {
    // 影子用的太空人（自己看不到自己，但看得到影子）
    const inv = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), b = this.body = new T.Group(), add = (g: T.BufferGeometry, x: number, y: number, z = 0) => { const m = new T.Mesh(g, inv); m.position.set(x, y, z); m.castShadow = true; b.add(m); };
    add(new T.SphereGeometry(.2, 16, 12), 0, 1.68); add(new T.CapsuleGeometry(.25, .42, 6, 12), 0, 1.2); add(new T.BoxGeometry(.5, .68, .3), 0, 1.3, .3); for (const s of [-1, 1]) { add(new T.CapsuleGeometry(.1, .66, 4, 8), s * .14, .44); add(new T.CapsuleGeometry(.08, .5, 4, 8), s * .37, 1.16); } this.group.add(b);
    const tex = canvas(64, 128, (g, W, H) => { g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(20,18,16,.85)'; g.beginPath(); g.ellipse(32, 38, 21, 32, 0, 0, 7); g.ellipse(32, 98, 17, 24, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(150,145,138,.55)'; for (let y = 12; y < 122; y += 10) g.fillRect(12, y, 40, 3); });
    this.prints = new T.InstancedMesh(new T.PlaneGeometry(.15, .34).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 240); this.prints.count = 0; this.prints.frustumCulled = false; this.group.add(this.prints);
    // 旗面：海平線上一點光
    this.cloth = canvas(384, 256, (g, W, H) => { const k = g.createLinearGradient(0, 0, 0, H); k.addColorStop(0, '#0e2038'); k.addColorStop(.66, '#2c5674'); k.addColorStop(.67, '#12304a'); k.addColorStop(1, '#0b1c2e'); g.fillStyle = k; g.fillRect(0, 0, W, H); const q = g.createRadialGradient(W * .62, H * .4, 0, W * .62, H * .4, 74); q.addColorStop(0, '#fff6dc'); q.addColorStop(.12, '#ffd37a'); q.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(255,214,140,.7)'; for (let i = 0; i < 7; i++) g.fillRect(W * .62 - 26 + i * 3, H * .7 + i * 9, 52 - i * 6, 2.5); });
    this.rope = new T.Mesh(new T.CylinderGeometry(.012, .012, 1, 8), new T.MeshStandardMaterial({ color: 0xc8b48a, roughness: 1 })); this.rope.visible = false; this.rope.castShadow = true; this.group.add(this.rope);
    const ig = new T.IcosahedronGeometry(1, 1), P = ig.attributes.position, r = rng(9), v = new T.Vector3(), seen = new Map<string, number>(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = v.toArray().map(x => x.toFixed(3)).join(); if (!seen.has(k)) seen.set(k, .72 + r() * .4); v.multiplyScalar(seen.get(k)!); P.setXYZ(i, v.x, v.y * .75, v.z); } ig.computeVertexNormals(); this.rockG = ig;
  }
  private groundR(d: T.Vector3) { return this.b.radius + floor(this.b, d); }
  private frame(up: T.Vector3) { const e = Y.clone().cross(up); if (e.lengthSq() < 1e-10) e.set(1, 0, 0).addScaledVector(up, -up.x); /* 南北極：東方沒有定義，挑一個 */ e.normalize(); return { e, n: up.clone().cross(e) }; }
  /** 站到地面上的物件：y 軸朝天頂 */
  private stand(o: T.Object3D, p: T.Vector3, yaw: number) { const up = p.clone().normalize(), { e, n } = this.frame(up); o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(e, up, n.negate())).multiply(new T.Quaternion().setFromAxisAngle(Y, yaw)); }
  private near(p: T.Vector3, east: number, north: number) { const up = p.clone().normalize(), { e, n } = this.frame(up), d = p.clone().addScaledVector(e, east).addScaledVector(n, north).normalize(); return d.multiplyScalar(this.groundR(d)); }
  /** 著陸後，在船的四周放幾塊值得帶走的石頭 */
  scatter(s: Vessel) {
    this.b = s.body; this.clearRocks(); const c = s.toFixed(s.r), sea = s.body === NEAR ? mare(c.clone().normalize()) : .5, r = rng(Math.floor(Math.abs(c.x * 7 + c.y * 13 + c.z * 3)) + 5); const pool = [...kindsOf(s.body)].sort((a, b) => Math.abs(a.sea - sea) + r() * .7 - Math.abs(b.sea - sea) - r() * .7);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + r() * 1.2, L = 7 + r() * 16, p = this.near(c, Math.cos(a) * L, Math.sin(a) * L), k = pool[i % pool.length], m = new T.Mesh(this.rockG, new T.MeshStandardMaterial({ color: k.c, roughness: /玻璃|古冰|結晶/.test(k.n) ? .35 : .95, flatShading: true, envMapIntensity: .3 })); m.scale.setScalar(.13 + r() * .07); m.castShadow = m.receiveShadow = true; this.stand(m, p, r() * 6); this.group.add(m); this.rocks.push({ m, n: k.n, p: p.addScaledVector(p.clone().normalize(), .06) }); }
  }
  clearRocks() { for (const r of this.rocks) { this.group.remove(r.m); (r.m.material as T.Material).dispose(); } this.rocks = []; this.prints.count = 0; this.pi = 0; this.printP = []; this.printQ = []; }
  start(s: Vessel) { this.b = s.body; const c = s.toFixed(s.r), up = c.clone().normalize(), sun = s.toFixed(s.sun), { e, n } = this.frame(up), a = Math.atan2(sun.dot(n), sun.dot(e)) + .5; if (!this.rocks.length) this.scatter(s); this.p.copy(this.near(c, Math.cos(a) * 5.2, Math.sin(a) * 5.2)); this.v.set(0, 0, 0); this.on = true; this.ground = true; this.yaw = Math.atan2(Math.cos(a), Math.sin(a)) + Math.PI; this.pitch = .05; this.climb = null; const w = this.route(s); if (w && w.L > 1.9) { this.climb = 0; this.p.copy(w.at(0)); this.face(w.out.negate()); this.pitch = -.35; } }
  private face(d: T.Vector3) { const { e, n } = this.frame(this.p.clone().normalize()); this.yaw = Math.atan2(d.dot(e), d.dot(n)); }
  /** 艙門到地面的攀爬路線（地表座標）：k 是從艙門往下的距離。船倒得太斜就不用爬 */
  route(s: Vessel) {
    const c = s.toFixed(s.r), nose = s.toFixed(s.nose()).normalize(), up = c.clone().normalize(); if (nose.dot(up) < .72 || !s.crew) return null; const I = s.aero.insts, hatch = I.find(i => (i.def.crew ?? 0) > 0) ?? s.cmd, rungs = I.filter(i => i.def.ladder), top = hatch.c.y - .25;
    const lad = rungs.filter(i => i.y < top + 1.2).sort((a, b) => b.y - a.y)[0], a = lad ? Math.atan2(lad.x, lad.z) : Math.atan2(hatch.c.x, hatch.c.z) || 0; let R = 0; for (const i of I) if (i.y < top + 1 && !i.def.side) R = Math.max(R, i.r0, i.r1); if (lad) R = Math.max(R, Math.hypot(lad.x, lad.z)); R += .38; const q = new T.Quaternion().setFromAxisAngle(Y, -s.spinAngle).multiply(s.q), at = (k: number) => new T.Vector3(Math.sin(a) * R, top - k, Math.cos(a) * R).sub(s.com).applyQuaternion(q).add(c);
    let L = 0; while (L < 60) { const p = at(L), d = p.clone().normalize(); if (p.length() <= this.b.radius + floor(this.b, d) + .03) break; L += .05; } const cover = (k: number) => rungs.some(i => Math.abs(Math.atan2(Math.sin(Math.atan2(i.x, i.z) - a), Math.cos(Math.atan2(i.x, i.z) - a))) < .3 && top - k > i.y - 1.5 && top - k < i.y + i.def.h + .3); return { at, L, cover, out: new T.Vector3(Math.sin(a), 0, Math.cos(a)).applyQuaternion(q) };
  }
  heading() { const up = this.p.clone().normalize(), { e, n } = this.frame(up); return { up, e, f: n.clone().multiplyScalar(Math.cos(this.yaw)).addScaledVector(e, Math.sin(this.yaw)), r: e.clone().multiplyScalar(Math.cos(this.yaw)).addScaledVector(n, -Math.sin(this.yaw)) }; }
  look() { const { up, f } = this.heading(); return f.multiplyScalar(Math.cos(this.pitch)).addScaledVector(up, Math.sin(this.pitch)); }
  eye(out: T.Vector3) { return out.copy(this.p).addScaledVector(out.clone().normalize(), EYE); }
  update(s: Vessel, dt: number, mx: number, my: number, run: boolean) {
    const way = this.route(s); if (!way) this.climb = null; /* 船歪了，梯子搆不著：放手落地 */ if (this.climb !== null && way) {
      const fast = this.ladder = way.cover(this.climb), v = my * (fast ? 1.15 : .4) * (run ? 1.5 : 1); this.climb = Math.max(0, this.climb - v * dt); this.p.copy(way.at(this.climb)).addScaledVector(this.p.clone().normalize(), Math.abs(Math.sin(this.climb * 10)) * .02); this.v.set(0, 0, 0); this.ground = false; if (this.climb >= way.L) { this.climb = null; this.ladder = true; const d = this.p.addScaledVector(way.out, .35).normalize(); this.p.copy(d.multiplyScalar(this.groundR(d.clone().normalize()))); this.ground = true; } else { this.act = this.climb < .25 ? 'ship' : ''; this.pick = null; this.prompt = this.climb < .25 ? my < 0 ? '' : '回艙' : ''; this.hang(way, s); return; }
    }
    this.hang(way, s);
    const { up, f, r } = this.heading(), want = f.multiplyScalar(my).addScaledVector(r, mx); if (want.lengthSq() > 1) want.normalize(); want.multiplyScalar(run ? 4.2 : 2.1); const vu = this.v.dot(up), h = this.v.clone().addScaledVector(up, -vu); h.lerp(want, 1 - Math.exp(-dt * (this.ground ? 6 : .5))); this.v.copy(h).addScaledVector(up, vu - this.b.g * dt); this.p.addScaledVector(this.v, dt);
    // 岩石與燈塔：膝、腰、頭三個高度往外推，站得上去的就站上去
    let perch = false; { const U = this.p.clone().normalize(), L = solidsNear(this.b.id, this.p, 3); if (L.length) for (let k = 0; k < 2; k++) for (const h of [.32, .95, 1.5]) { const t = touch(L, this.p.clone().addScaledVector(U, h), .32); if (!t) continue; const top = t.n.dot(U); if (h < .5 && top > .5) { this.p.addScaledVector(U, Math.min(.5, t.pen / top)); perch = true; } else this.p.addScaledVector(t.n, Math.min(.5, t.pen)); const q = this.v.dot(t.n); if (q < 0) this.v.addScaledVector(t.n, -q); } }
    const c = s.toFixed(s.r), ax = s.toFixed(s.nose()), rel = this.p.clone().addScaledVector(up, 1).sub(c), al = rel.dot(ax), out = rel.addScaledVector(ax, -al), L = out.length(); if (L < 1.7 && Math.abs(al) < 8) this.p.addScaledVector(out.divideScalar(L || 1), 1.7 - L);
    const d = this.p.clone().normalize(), g = this.groundR(d), R = this.p.length(); if (R <= g + .02) { this.p.setLength(g); const q = this.v.dot(d); if (q < 0) this.v.addScaledVector(d, -q); this.ground = true; } else if (R > g + .12) this.ground = false; else if (this.ground) this.p.setLength(g); if (perch) this.ground = true;
    if (this.ground) { this.stepped += h.length() * dt; if (this.stepped > .72) { this.stepped = 0; const k = this.pi++ % 240, side = k & 1 ? .13 : -.13; this.printP[k] = this.p.clone().addScaledVector(r, side).addScaledVector(d, .015); const o = new T.Object3D(); this.stand(o, this.p, -this.yaw); this.printQ[k] = o.quaternion.clone(); this.prints.count = Math.min(240, this.pi); } }
    // 眼前能做什麼
    const eye = this.eye(new T.Vector3()), lk = this.look(); this.pick = null; let bd = 3.1; for (const q of this.rocks) { const t = q.p.clone().sub(eye), D = t.length(); if (D < bd && t.divideScalar(D).dot(lk) > .8) { bd = D; this.pick = q; } } const ds = c.distanceTo(this.p); const foot = way && way.L > 1.9 ? way.at(way.L) : null, near = foot ? foot.distanceTo(this.p) < 2.2 : ds < 8; this.act = this.pick ? 'rock' : near ? foot ? 'climb' : 'ship' : ''; this.prompt = this.pick ? `撿起${this.pick.n}` : near ? foot ? way!.cover(way!.L) ? '爬上梯子' : '拉繩子爬上去' : '回艙' : '';
  }
  /** 沒有梯子的地方垂一條繩子 */
  private hang(w: ReturnType<Eva['route']>, s: Vessel) { void s; this.rope.visible = false; if (!w || w.L <= 1.9) return; let k0 = -1; for (let k = 0; k < w.L; k += .3) if (!w.cover(k)) { k0 = k; break; } if (k0 < 0) return; this.rope.visible = true; this.rope.userData.a = w.at(Math.max(0, k0 - .5)).addScaledVector(w.out, -.2); this.rope.userData.b = w.at(w.L).addScaledVector(w.out, -.2); }
  grab(s: Vessel) { const w = this.route(s); if (!w) return; this.climb = w.L - .06; this.p.copy(w.at(this.climb)); this.face(w.out.negate()); this.pitch = .3; }
  jump() { if (this.climb !== null) { this.climb = null; const u = this.p.clone().normalize(), f = this.heading().f; this.v.copy(f).multiplyScalar(-1.1).addScaledVector(u, .3); this.ladder = true; return; } if (this.ground) { this.v.addScaledVector(this.p.clone().normalize(), Math.min(3, 1.5 + this.b.g * .25)); this.ground = false; } }
  /** 撿起眼前那塊，回傳名稱 */
  take() { const q = this.pick; if (!q) return ''; this.group.remove(q.m); (q.m.material as T.Material).dispose(); this.rocks = this.rocks.filter(x => x !== q); this.pick = null; return q.n; }
  setFlags(f: Flag[]) { for (const q of this.flagObjs) { this.group.remove(q.o); q.o.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); o.material.dispose(); } }); } this.flagObjs = []; this.flags = f; f.forEach(x => this.build(x)); }
  private build(f: Flag) {
    const o = new T.Group(), met = new T.MeshStandardMaterial({ color: 0xcfd3d6, roughness: .35, metalness: .9 }), pole = new T.Mesh(new T.CylinderGeometry(.016, .016, 2.1, 10), met), bar = new T.Mesh(new T.CylinderGeometry(.011, .011, 1.2, 8).rotateZ(Math.PI / 2), met), g = new T.PlaneGeometry(1.16, .77, 30, 16), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, (Math.sin(x * 15 + y * 2) * .022 + Math.sin(x * 7 - y * 5) * .028) * (1.1 - (y + .385) * .9)); } g.computeVertexNormals();
    const c = new T.Mesh(g, new T.MeshStandardMaterial({ map: this.cloth, side: T.DoubleSide, roughness: .8 })); pole.position.y = 1; bar.position.set(.6, 2.02, 0); c.position.set(.6, 1.63, 0); for (const m of [pole, bar, c]) { m.castShadow = m.receiveShadow = true; o.add(m); } const d = new T.Vector3(...f.d as [number, number, number]).normalize(), B = BODY[f.b ?? 'near'] ?? NEAR, p = d.clone().multiplyScalar(B.radius + floor(B, d)); this.stand(o, p, f.yaw); this.group.add(o); this.flagObjs.push({ f, o, p });
  }
  /** 在眼前（或船旁邊）插一面旗 */
  plant(s: Vessel, name: string) { this.b = s.body; const at = this.on ? this.p.clone().addScaledVector(this.heading().f, 1.7) : this.near(s.toFixed(s.r), 6, 3), d = at.normalize(), sun = s.toFixed(s.sun), { e, n } = this.frame(d), yaw = this.on ? -this.yaw : Math.atan2(sun.dot(n), sun.dot(e)) - Math.PI / 2, f = { d: d.toArray(), yaw, name, b: s.body.id }; this.flags.push(f); if (this.flags.length > 12) this.setFlags(this.flags.slice(-12)); else this.build(f); }
  /** 依攝影機（月面座標）擺放 */
  place(cam: T.Vector3, q: T.Quaternion, active: boolean, body: Body) {
    if (active && body !== this.b) { this.clearRocks(); this.b = body; }
    this.group.quaternion.copy(q); this.group.visible = active; if (!active) return; for (const r of this.rocks) r.m.position.copy(r.p).sub(cam); for (const f of this.flagObjs) { f.o.position.copy(f.p).sub(cam); f.o.visible = (f.f.b ?? 'near') === body.id && f.o.position.lengthSq() < 9e6; }
    if (this.rope.visible) { const a = this.rope.userData.a as T.Vector3, b = this.rope.userData.b as T.Vector3, d = b.clone().sub(a), L = d.length(); this.rope.position.copy(a).add(b).multiplyScalar(.5).sub(cam); this.rope.scale.y = L; this.rope.quaternion.setFromUnitVectors(Y, d.divideScalar(L || 1)); }
    this.body.visible = this.on; if (this.on) { this.body.position.copy(this.p).sub(cam); this.stand(this.body, this.p, -this.yaw); } const m = new T.Matrix4(), one = new T.Vector3(1, 1, 1), v = new T.Vector3(); for (let i = 0; i < this.prints.count; i++) this.prints.setMatrixAt(i, m.compose(v.copy(this.printP[i]).sub(cam), this.printQ[i], one)); this.prints.instanceMatrix.needsUpdate = true;
  }
}
