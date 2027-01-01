import type { Path } from '../sim/net.ts'; import type { Base } from '../sim/outpost.ts';
import { natOf, NCOL as NATC, NNAME } from '../sim/nation.ts'; import * as T from 'three';
import { BODIES, BODY, HOMEB, RING, RINGS, SUN, type Body } from '../sim/bodies.ts'; import { atlas } from './globe.ts';
import { pointAt } from '../sim/orbit.ts';
import { afterBurn, onPath, timeTo, type Patch } from '../sim/patch.ts';
import { Knowledge, LEVEL_NAME, type Survey } from '../sim/knowledge.ts';
import type { Vessel } from '../sim/vessel.ts';
import { MARK } from '../ui/icons.ts';
const esc = (t: string) => t.replace(/[&<>]/g, '');
const U = 1e-5, Y = new T.Vector3(0, 1, 0), SEG = 360;
const COL = [0x4fb4ff, 0xffa347, 0xc88bff, 0x62d6a0], NCOL = [0xffd24a, 0xff8a5c, 0xe58bff, 0x8ff0c0];
/** 一顆天體的星圖外觀：沒測繪過的地方只有經緯格 */
class Globe {
  mesh: T.Mesh; mat: T.ShaderMaterial; private mask: T.DataTexture; private maskV = -1; private map; ring: T.Mesh | null = null;
  constructor(readonly b: Body, private know: Survey) {
    this.map = atlas(b.id); this.mask = new T.DataTexture(new Uint8Array(Knowledge.W * Knowledge.H), Knowledge.W, Knowledge.H, T.RedFormat); this.mask.unpackAlignment = 1; this.mask.wrapS = T.RepeatWrapping; this.mask.magFilter = this.mask.minFilter = T.LinearFilter;
    this.mat = new T.ShaderMaterial({ uniforms: { uC: { value: this.map.tex }, uM: { value: this.mask }, uSun: { value: new T.Vector3() }, uRim: { value: b.atm ? 1 : 0 }, uAll: { value: b.gas ? 1 : 0 } }, vertexShader: 'varying vec2 u; varying vec3 n, v; void main() { u = uv; n = mat3(modelMatrix) * normal; v = cameraPosition - (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 u; varying vec3 n, v; uniform sampler2D uC, uM; uniform vec3 uSun; uniform float uRim, uAll; void main() { float m = max(uAll, smoothstep(.3, .7, texture2D(uM, u).r)); vec3 N = normalize(n); float l = max(0., dot(N, uSun)), rim = pow(1. - max(0., dot(N, normalize(v))), 3.);
      vec2 g = vec2(u.x * 24., u.y * 12.), f = abs(fract(g - .5) - .5) / fwidth(g); float grid = 1. - min(1., min(f.x, f.y)); vec3 unk = vec3(.012, .019, .032) + vec3(.05, .085, .13) * grid; vec3 c = texture2D(uC, u).rgb; ${b.id === 'deep' ? 'c = pow(dot(c, vec3(.33)), .55) * vec3(.1, .27, .62);' : ''} c *= l * 2.4 + .07; vec3 o = mix(unk, c, m) + vec3(.9, .55, .22) * smoothstep(.0, .5, m) * smoothstep(1., .5, m) * .35; o += mix(vec3(.12), vec3(.16, .34, .7), uRim) * rim * (.12 + l * uRim); gl_FragColor = vec4(o, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    this.mesh = new T.Mesh(new T.SphereGeometry(b.radius * U, 128, 80), this.mat); if (b === RING) { this.ring = new T.Mesh(new T.RingGeometry(RINGS[0] * U, RINGS[1] * U, 160).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false, vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 p; float h(float x) { return fract(sin(x * 91.7) * 4731.3); } float n(float x) { float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.), f * f * (3. - 2. * f)); } void main() { float k = (length(p) - ${(RINGS[0] * U).toFixed(3)}) / ${((RINGS[1] - RINGS[0]) * U).toFixed(3)}, a = (n(k * 9.) * .5 + n(k * 37.) * .3 + n(k * 140.) * .2) * smoothstep(0., .04, k) * smoothstep(1., .97, k) * (1. - .9 * smoothstep(.014, .009, abs(k - .62))); gl_FragColor = vec4(vec3(.56, .47, .36), a * .8); }` })); this.mesh.add(this.ring); }
  }
  sync(sun: T.Vector3) { this.mat.uniforms.uSun.value.copy(sun); if (this.maskV === this.know.version) return; this.maskV = this.know.version; const d = this.mask.image.data as Uint8Array; for (let i = 0; i < d.length; i++) d[i] = this.know.mapped[i] * 255; this.mask.needsUpdate = true; }
}
interface Dot { t: number; p: T.Vector3 }
const HANDLES: ['pro' | 'nor' | 'rad', number, string, string][] = [['pro', 1, 'prograde', '順行：加速'], ['pro', -1, 'retrograde', '逆行：減速'], ['nor', 1, 'normal', '法向'], ['nor', -1, 'antinormal', '反法向'], ['rad', 1, 'radial', '徑向外'], ['rad', -1, 'antiradial', '徑向內']];
/** 星圖（慣性座標）。天體一律取自 Knowledge.bodies() */
export class StarMap {
  scene = new T.Scene(); cam = new T.PerspectiveCamera(45, 1, .01, 6000); yaw = .7; pitch = .85; dist = 26; focus: string = 'home'; places: () => { b: string; d: T.Vector3; n: string }[] = () => [];
  private globes = new Map<Body, Globe>(); /** 畫面原點：焦點在母星座標裡的位置（公尺） */ private org = new T.Vector3(); private stars: T.Points; private sunM: T.Mesh; private lines: T.Line[]; private plan: T.Line[]; private ship: T.Mesh; private used: [number, number][] = []; private labels = new Map<string, HTMLElement>(); private rings = new Map<string, T.Line>(); private dots: Dot[] = []; private s: Vessel | null = null;
  private gizmo: HTMLElement; private grab: { k: 'pro' | 'nor' | 'rad'; g: number; x: number; y: number; dx: number; dy: number; amt: number } | 'move' | null = null; private dirs = new Map<string, T.Vector2>(); private nodeP = new T.Vector3(); private hover: HTMLElement; private hot: Dot | null = null;
  flags: { d: number[]; name: string; b?: string }[] = []; /** 其他還在運作的載具 */ fleet: { id: number; name: string; v: Vessel }[] = []; pick: (id: number) => void = () => {}; private craft = new Map<number, { o: T.Mesh; l: T.Line; at: number }>(); private spots: { id: number; x: number; y: number }[] = [];
  private know: Knowledge; private box: HTMLElement;
  constructor(know: Knowledge, box: HTMLElement) {
    this.know = know; this.box = box;
    const mk = (c: number, dash: boolean) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array((SEG + 1) * 3), 3)); const l = new T.Line(g, dash ? new T.LineDashedMaterial({ color: c }) : new T.LineBasicMaterial({ color: c })); l.frustumCulled = false; l.visible = false; this.scene.add(l); return l; };
    this.lines = COL.map(c => mk(c, false)); this.plan = NCOL.map(c => mk(c, true));
    this.ship = new T.Mesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial({ color: 0xffe3b8 })); this.scene.add(this.ship);
    const sp = new Float32Array(1500 * 3); for (let i = 0; i < 1500; i++) new T.Vector3().randomDirection().multiplyScalar(4500).toArray(sp, i * 3); const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3)); this.stars = new T.Points(sg, new T.PointsMaterial({ color: 0x59636f, size: 1.3, sizeAttenuation: false, depthWrite: false })); this.stars.frustumCulled = false; this.stars.renderOrder = -5; this.scene.add(this.stars); this.sunM = new T.Mesh(new T.SphereGeometry(1, 48, 32), new T.MeshBasicMaterial({ color: 0xffdf9a })); this.scene.add(this.sunM); this.scene.background = new T.Color(0x04060a);
    this.gizmo = document.createElement('div'); this.gizmo.id = 'giz'; this.gizmo.innerHTML = '<button class="mid" title="拖曳可沿軌道移動" aria-label="機動點"></button>' + HANDLES.map(([k, g, m, n]) => `<button data-k="${k}" data-g="${g}" title="${n}" aria-label="${n}">${MARK[m]}<em>${n.split('：').pop()}</em></button>`).join(''); box.append(this.gizmo);
    this.hover = document.createElement('div'); this.hover.id = 'hov'; box.append(this.hover);
    this.gizmo.addEventListener('pointerdown', e => { const b = (e.target as HTMLElement).closest('button'); if (!b || e.button || this.s?.node?.rem) return; this.onEdit(); e.preventDefault(); e.stopPropagation(); if (b.className === 'mid') this.grab = 'move'; else { const d = this.dirs.get(b.dataset.k! + b.dataset.g)!; this.grab = { k: b.dataset.k as 'pro', g: +b.dataset.g!, x: e.clientX, y: e.clientY, dx: d.x, dy: d.y, amt: 0 }; } });
    addEventListener('pointermove', e => { const g = this.grab; if (!g || !this.s?.node) return; if (g === 'move') { const q = this.near(e.clientX, e.clientY, 1e9); if (q) this.s.node.t = q.t; } else g.amt = (e.clientX - g.x) * g.dx + (e.clientY - g.y) * g.dy; });
    addEventListener('pointerup', () => { this.grab = null; });
    // 滾輪在把手上：微調
    this.gizmo.addEventListener('wheel', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k]'), n = this.s?.node; if (!b || !n || n.rem) return; e.stopPropagation(); n[b.dataset.k as 'pro'] += +b.dataset.g! * (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? .1 : 1); }, { passive: true });
  }
  /** 委託指定的軌道 */ aim: { ap: number; pe: number } | null = null; private aimL: T.Line | null = null;
  /** 目標軌道：和現在的軌道同一個面，虛線 */
  private goal(s: Vessel) { const a = this.aim, on = !!a && s.body === HOMEB && s.phase === 'fly' && s.orbit.e < 1; if (!on) { if (this.aimL) this.aimL.visible = false; this.label('aimA', '', null, 'aimt'); this.label('aimP', '', null, 'aimt'); return; } if (!this.aimL) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(241 * 3), 3)); this.aimL = new T.Line(g, new T.LineDashedMaterial({ color: 0x7fe08a, transparent: true, opacity: .8 })); this.aimL.frustumCulled = false; this.scene.add(this.aimL); } const o = s.orbit, R = HOMEB.radius, ra = R + a!.ap, rp = R + a!.pe, e = (ra - rp) / (ra + rp), p = rp * (1 + e), A = this.aimL.geometry.attributes.position as T.BufferAttribute, b = this.at(HOMEB, s.t), at = (n: number) => tV.copy(o.P).multiplyScalar(Math.cos(n)).addScaledVector(o.Q, Math.sin(n)).multiplyScalar(p / (1 + e * Math.cos(n)) * U).add(b); for (let k = 0; k <= 240; k++) { at(k / 240 * Math.PI * 2); A.setXYZ(k, tV.x, tV.y, tV.z); } A.needsUpdate = true; this.aimL.computeLineDistances(); const m = this.aimL.material as T.LineDashedMaterial, d = this.cam.position.distanceTo(b) * .02; m.dashSize = d; m.gapSize = d * .6; this.aimL.visible = true; this.label('aimA', `目標 ${(a!.ap / 1000).toLocaleString()} km`, at(Math.PI).clone(), 'aimt'); this.label('aimP', e > .01 ? `目標 ${(a!.pe / 1000).toLocaleString()} km` : '', e > .01 ? at(0).clone() : null, 'aimt'); }
  shipName = ''; /** 要動機動點了 */ onEdit = () => {};
  get dragging() { return !!this.grab; }
  /** 軌道上離游標最近的一點 */
  private near(x: number, y: number, lim: number): Dot | null { let b: Dot | null = null, bd = lim; const q = new T.Vector3(); for (const d of this.dots) { q.copy(d.p).project(this.cam); if (q.z > 1) continue; const dd = Math.hypot((q.x + 1) / 2 * innerWidth - x, (1 - q.y) / 2 * innerHeight - y); if (dd < bd) { bd = dd; b = d; } } return b; }
  /** 滑鼠移過軌道：顯示時間 */
  move(x: number, y: number, tm: (s: number) => string) { this.hot = this.grab ? null : this.near(x, y, 16); this.hover.style.display = this.hot && !this.s?.node ? '' : 'none'; if (this.hot && this.s) { this.hover.style.transform = `translate(${x + 14}px,${y - 10}px)`; this.hover.textContent = `${tm(this.hot.t - this.s.t)}後 · 點一下新增機動點`; } }
  /** 點軌道：新增機動點 */
  click(x: number, y: number) { for (const c of this.spots) if (Math.hypot(c.x - x, c.y - y) < 14) { this.pick(c.id); return true; } const s = this.s, q = this.near(x, y, 16); if (!s || !q || s.node || s.phase !== 'fly') return false; this.onEdit(); s.node = { t: Math.max(s.t + 5, q.t), pro: 0, nor: 0, rad: 0, rem: null }; this.hover.style.display = 'none'; return true; }
  /** 切到某個焦點，順便給一個看得清楚的距離 */
  /** 在空氣裡打開星圖：先看附近這一小段，而不是整顆星球 */
  private close = false;
  local(s: Vessel) { if (s.phase !== 'fly' || s.alt > s.body.radius * .12) { if (this.close) this.look(s.body.id); return; } if (this.focus !== 'ship' && this.focus !== s.body.id) return; const r = s.r; this.look('ship'); this.close = true; this.dist = Math.max(.12, s.alt * U * 7); this.yaw = Math.atan2(r.z, r.x) + 1; this.pitch = Math.max(.15, Math.asin(r.y / r.length()) + .2); }
  /** 走過的路，跟著星球一起轉 */ private past: T.Vector3[] = []; private pastOf: Vessel | null = null; private pastL: T.Line | null = null; private rot = new T.Quaternion();
  trace(s: Vessel) {
    if (this.pastOf !== s || s.phase === 'pad') { this.past = []; this.pastOf = s; } if (s.phase !== 'fly' || s.alt > s.body.radius * .12) return; const p = s.r.clone().applyQuaternion(this.rot.setFromAxisAngle(Y, s.body.phase + s.body.spin * s.t).invert()), l = this.past[this.past.length - 1];
    if (!l || l.distanceTo(p) > 30 + s.alt * .01) { this.past.push(p); if (this.past.length > 400) this.past = this.past.filter((_, i) => i % 2 === 0 || i > 380); }
  }
  private trail(s: Vessel) {
    const G = this.globes.get(s.body), on = !!G && this.past.length > 1 && this.dist < s.body.radius * U; if (!this.pastL) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(402 * 3), 3)); this.pastL = new T.Line(g, new T.LineBasicMaterial({ color: 0xf2b65a })); this.pastL.frustumCulled = false; this.scene.add(this.pastL); } this.pastL.visible = on; if (!on) return;
    const A = this.pastL.geometry.attributes.position as T.BufferAttribute; let n = 0; for (const p of this.past) { if (n > 400) break; const q = tV.copy(p).applyQuaternion(G!.mesh.quaternion).multiplyScalar(U).add(G!.mesh.position); A.setXYZ(n++, q.x, q.y, q.z); } A.setXYZ(n++, this.ship.position.x, this.ship.position.y, this.ship.position.z); A.needsUpdate = true; this.pastL.geometry.setDrawRange(0, n);
  }
  look(id: string) { this.close = false; this.focus = id; this.pan.set(0, 0, 0); const b = BODY[id]; this.dist = b === SUN ? 330_000 : b ? b.radius * U * 4.4 : 4; }
  /** 自由拖移：離焦點多遠（公尺）。併進座標原點，拖得再遠也不會抖 */ pan = new T.Vector3(); /** 左鍵拖曳改成旋轉（給觸控板與觸控螢幕） */ spin = false;
  drag(dx: number, dy: number) { const k = 2 * this.dist * Math.tan(this.cam.fov * Math.PI / 360) / innerHeight / U, e = this.cam.matrixWorld.elements; this.pan.addScaledVector(tV.set(e[0], e[1], e[2]), -dx * k).addScaledVector(tV.set(e[4], e[5], e[6]), dy * k).clampLength(0, 4e11); }
  /** 看整個星系 */
  wide() { this.look('sun'); this.dist = Math.max(HOMEB.a, ...this.know.bodies().filter(b => b.body.parent === SUN && this.know.known(b.body.id)).map(b => b.body.a)) * U * 2.4; this.pitch = Math.max(.6, Math.abs(this.pitch)); }
  private craftOf() { return this.focus.startsWith('c:') ? this.fleet.find(f => 'c:' + f.id === this.focus && f.v.phase !== 'dead') : undefined; }
  get title() { return this.focus === 'ship' ? '飛船' : this.craftOf()?.name ?? BODY[this.focus]?.name ?? '飛船'; }
  /** 現在能當中心的東西：飛船、已經定軌的天體、太陽 */
  spotsOf() { return ['ship', ...this.fleet.filter(f => f.v.phase !== 'dead').map(f => 'c:' + f.id), 'home', ...this.know.bodies().filter(b => this.know.known(b.body.id)).map(b => b.body.id), 'sun']; }
  cycle(d = 1) { const L = this.spotsOf(); this.look(L[(L.indexOf(this.focus) + d + L.length) % L.length]); return this.title; }
  private label(id: string, text: string, p: T.Vector3 | null, cls = '') {
    let e = this.labels.get(id); if (!e) { e = document.createElement('div'); e.className = 'tag ' + cls; this.box.append(e); this.labels.set(id, e); }
    if (!p) { e.style.display = 'none'; return; } const s = p.clone().project(this.cam); e.style.display = s.z < 1 ? '' : 'none'; e.style.opacity = this.occluded(p) ? '.25' : '1'; e.style.transform = `translate(${((s.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - s.y) / 2 * innerHeight).toFixed(1)}px)`; if (e.dataset.h !== text) { e.innerHTML = text; e.dataset.h = text; } const x = (s.x + 1) / 2 * innerWidth, y = (1 - s.y) / 2 * innerHeight, hit = s.z < 1 && this.used.some(u => Math.abs(u[0] - x) < 132 && Math.abs(u[1] - y) < 36); e.classList.toggle('mini', hit); if (!hit && s.z < 1) this.used.push([x, y]);
  }
  private occluded(p: T.Vector3) { const d = p.clone().sub(this.cam.position), L = d.length(); d.divideScalar(L); for (const [B, G] of this.globes) { const m = G.mesh, r = B.radius * U; if (!m.visible || r < L * .004) continue; const o = this.cam.position.clone().sub(m.position), b = o.dot(d), q = b * b - o.lengthSq() + (r * .995) ** 2; if (q > 0 && b < 0 && -b - Math.sqrt(q) < L - r * .01) return true; } return false; }
  private at(b: Body, t: number, out = new T.Vector3()) { return b.pos(t, out).sub(this.org).multiplyScalar(U); }
  private base(p: Patch) { return this.at(p.body, this.s!.t); }
  /** 畫出一段段軌道；dots 有給就順便收集可以點的點 */
  private draw(ps: Patch[], L: T.Line[], dots?: Dot[]) {
    const v = new T.Vector3(); L.forEach((l, i) => { const p = ps[i]; l.visible = !!p; if (!p) return; const A = l.geometry.attributes.position as T.BufferAttribute, o = p.o, b = this.base(p), n0 = o.nu; let n1 = n0 + Math.PI * 2;
      if (p.end !== 'loop') { const r = onPath([p], p.t1).r; n1 = Math.atan2(r.dot(o.Q), r.dot(o.P)); if (n1 < n0) n1 += Math.PI * 2; }
      for (let k = 0; k <= SEG; k++) { const nu = n0 + (n1 - n0) * k / SEG; pointAt(o, nu, v).multiplyScalar(U).add(b); A.setXYZ(k, v.x, v.y, v.z); if (dots && k < SEG) { let t = p.t0 + timeTo(o, Math.atan2(Math.sin(nu), Math.cos(nu))); if (k === 0) t = p.t0; dots.push({ t, p: v.clone() }); } }
      A.needsUpdate = true; if (L === this.plan) { l.computeLineDistances(); const m = l.material as T.LineDashedMaterial, q = this.cam.position.distanceTo(b) * .012; m.dashSize = q; m.gapSize = q * .7; } });
  }
  private marks(ps: Patch[], pre: string, km: (m: number) => string, tm: (s: number) => string, now: number) {
    for (let i = 0; i < 4; i++) { const p = ps[i], o = p?.o, v = new T.Vector3(); let ap = '', pe = '', x = ''; if (p && (p.body === SUN || p.end !== 'loop' || o.ap * U > this.dist * .02)) { const inT = (t: number) => t <= p.t1 + 1; const nx = (t: number) => p.end === 'loop' && t < now ? t + Math.ceil((now - t) / o.period) * o.period : t, tA = nx(p.t0 + o.tAp), tP = nx(p.t0 + o.tPe);
        if (o.e < 1 && inT(tA) && o.ap > p.body.radius + 1000) ap = `${p.body.ap} ${km(o.ap - p.body.radius)}<br><small>${tm(tA - now)}後</small>`; if (o.pe > p.body.radius && isFinite(tP) && inT(tP)) pe = `${p.body.pe} ${km(o.pe - p.body.radius)}<br><small>${tm(tP - now)}後</small>`;
        if (p.end === 'in' || p.end === 'out') x = `${p.end === 'in' ? `進入${p.to!.name}引力圈` : `離開${p.body.name}引力圈`}<br><small>${tm(p.t1 - now)}後</small>`; else if (p.end === 'impact') x = `撞上${p.body.name}<br><small>${tm(p.t1 - now)}後</small>`; }
      const at = (nu: number) => pointAt(o, nu, v).multiplyScalar(U).add(this.base(p)).clone(); this.label(pre + 'ap' + i, ap, ap ? at(Math.PI) : null, pre + 'ap'); this.label(pre + 'pe' + i, pe, pe ? at(0) : null, pre + 'pe'); this.label(pre + 'x' + i, x, x ? onPath([p], p.t1).r.multiplyScalar(U).add(this.base(p)) : null, pre + 'x'); }
  }
  update(s: Vessel, km: (m: number) => string, tm: (s: number) => string, dt: number) {
    this.s = s; const cf = this.craftOf(); if (!cf && this.focus !== 'ship' && !BODY[this.focus]) this.look('ship'); const fb = BODY[this.focus] ?? s.body, free = this.pan.lengthSq() > 0, shp = s.body.pos(s.t, new T.Vector3()).add(s.r); if (cf) cf.v.body.pos(s.t, this.org).add(cf.v.r); else if (this.focus === 'ship') this.org.copy(shp); else fb.pos(s.t, this.org); this.org.add(this.pan);
    for (const b of BODIES) { if (b === SUN) continue; const see = b === HOMEB || this.know.known(b.id); let g = this.globes.get(b); if (!g) { if (!see) continue; g = new Globe(b, this.know.of(b.id)); this.globes.set(b, g); this.scene.add(g.mesh); } g.mesh.visible = see; this.at(b, s.t, g.mesh.position); g.mesh.quaternion.setFromAxisAngle(Y, b.phase + b.spin * s.t); g.sync(SUN.pos(s.t, tV).sub(b.pos(s.t, tW)).normalize()); }
    this.at(SUN, s.t, this.sunM.position); const sp = shp.sub(this.org).multiplyScalar(U);
    this.dist = Math.min(4e6, Math.max(this.close ? .06 : free || cf || this.focus === 'ship' ? .4 : fb.radius * U * 1.35, this.dist)); this.cam.aspect = innerWidth / innerHeight; this.cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .09, innerWidth, innerHeight); this.cam.position.set(Math.cos(this.pitch) * Math.cos(this.yaw), Math.sin(this.pitch), Math.cos(this.pitch) * Math.sin(this.yaw)).multiplyScalar(this.dist); if (free || cf) for (const [B, G] of this.globes) { const r = B.radius * U * 1.03; tW.copy(this.cam.position).sub(G.mesh.position); if (G.mesh.visible && tW.length() < r) this.cam.position.copy(G.mesh.position).addScaledVector(tW.normalize(), r); } /* 別鑽進星球裡 */ this.cam.near = this.dist * .004; this.cam.far = Math.max(6000, this.dist * 60, 1.4e6); this.cam.updateProjectionMatrix(); this.cam.lookAt(ZERO); this.cam.updateMatrixWorld(); this.stars.position.copy(this.cam.position); this.stars.scale.setScalar(this.cam.far * .9 / 4500); this.sunM.scale.setScalar(Math.max(SUN.radius * U, this.cam.position.distanceTo(this.sunM.position) * .009)); this.label('sun', SUN.name, this.dist > 4000 || this.focus === 'sun' ? this.sunM.position : null, 'body');
    this.goal(s);
    this.ship.position.copy(sp); this.ship.scale.setScalar(this.cam.position.distanceTo(sp) * .006); this.used = []; this.trail(s); const vs = s.v.dot(s.r) / s.r.length(); this.label('ship', esc(this.shipName || s.design.name) + (s.phase === 'fly' && s.alt < s.body.radius * .12 ? `<br><small>${vs > 1 ? '↑ 上升' : vs < -1 ? '↓ 下降' : '→ 平飛'}　${km(s.alt)}</small>` : ''), this.dist > 2500 && s.body !== SUN ? null : sp, 'ship');
    const fly = s.phase === 'fly', ps = fly ? s.path() : []; this.dots = []; this.draw(ps, this.lines, this.dots); this.node(s, ps, km, tm, dt); this.marks(ps, '', km, tm, s.t);
    this.others(s); this.links(s); this.posts(); this.sky(s, tm);
    { const P = this.places(); for (let i = 0; i < 6; i++) { const q = P[i], G = q && this.globes.get(BODY[q.b]); this.label('z' + i, q?.n ?? '', q && G?.mesh.visible && this.cam.position.distanceTo(G.mesh.position) < G.b.radius * U * 15 ? q.d.clone().applyQuaternion(G.mesh.quaternion).multiplyScalar(G.b.radius * U * 1.004).add(G.mesh.position) : null, 'light'); } }
    for (let i = 0; i < 12; i++) { const f = this.flags[i], FG = f && this.globes.get(BODY[f.b ?? 'near']); this.label('f' + i, f ? esc(f.name) : '', f && FG?.mesh.visible && this.cam.position.distanceTo(FG.mesh.position) < FG.b.radius * U * 15 ? new T.Vector3(...f.d as [number, number, number]).applyQuaternion(FG.mesh.quaternion).multiplyScalar(FG.b.radius * U * 1.004).add(FG.mesh.position) : null, 'flag'); }
  }
  /** 天體的軌道與名字：每顆都畫出來 */
  private sky(s: Vessel, tm: (s: number) => string) {
    void tm; const here = (b: Body) => this.dist < 2500 ? 0 : [s, ...this.fleet.map(f => f.v)].filter(v => v.phase !== 'dead' && v.phase !== 'pad' && (v.body === b || b.parent === SUN && v.body.parent === b)).length; const near = this.dist < 2500 && this.focus !== 'sun', list: { body: Body; level: string }[] = [{ body: HOMEB, level: 'explored' }, ...this.know.bodies()];
    for (const [id, l] of this.rings) l.visible = this.know.known(id) || id === 'home';
    for (const { body: b, level } of list) {
      const P = b.parent!, big = P === SUN; const where: T.Vector3 | null = this.at(b, s.t);
      { let l = this.rings.get(b.id); if (!l) { const n = big ? 1024 : 256, pts: T.Vector3[] = []; for (let i = 0; i <= n; i++) pts.push(b.rel(i / n * 2 * Math.PI / b.n, new T.Vector3()).multiplyScalar(U)); l = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: big ? 0x6b86a0 : 0x5f7488 })); l.frustumCulled = false; this.scene.add(l); this.rings.set(b.id, l); } l.visible = !(big && near); this.at(P, s.t, l.position); }
      const show = !!where && (b.id === this.focus ? this.dist > b.radius * U * 7 : big ? !near || level !== 'explored' && this.dist > 900 : this.dist < b.a * U * 14 && this.dist > b.a * U * .02);
      this.label('b' + b.id, `${esc(b.name)}${b === HOMEB ? '' : `<br><small>${LEVEL_NAME[level as 'orbit']}</small>`}${here(b) ? `<br><small class="has">載具 ${here(b)}</small>` : ''}`, show ? where : null, 'body');
    }
  }
  /** 通訊路徑：實線通、虛線斷，旁邊寫字 */
  net: Path | null = null; bases: Base[] = []; private netL: T.Line | null = null;
  private links(s: Vessel) {
    if (!this.netL) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(24), 3)); this.netL = new T.Line(g, new T.LineDashedMaterial({ color: 0x8fd0c0, dashSize: 1, gapSize: 0 })); this.netL.frustumCulled = false; this.scene.add(this.netL); } const L = this.netL, n = this.net; L.visible = !!n; if (!n) return this.label('net', '', null);
    const P = [this.at(s.body, s.t).clone().add(s.r.clone().multiplyScalar(U)), ...n.hops.slice(0, 6).map(h => this.at(h.v.body, s.t).clone().add(h.v.r.clone().multiplyScalar(U))), this.at(HOMEB, s.t).clone()], A = L.geometry.attributes.position as T.BufferAttribute; P.forEach((p, i) => A.setXYZ(i, p.x, p.y, p.z)); A.needsUpdate = true; L.geometry.setDrawRange(0, P.length); L.computeLineDistances(); const D = P[0].distanceTo(P[P.length - 1]), m = L.material as T.LineDashedMaterial; m.color.setHex(n.ok ? 0x8fd0c0 : 0xd98a66); m.dashSize = D / 40; m.gapSize = n.ok ? 0 : D / 40; this.label('net', n.ok ? `通訊通暢<br><small>${n.hops.length ? '經 ' + esc(n.hops.map(h => h.name).join('、')) : '直接連線'}</small>` : `通訊中斷<br><small>${n.why}</small>`, P[0].clone().lerp(P[1], .3), 'light');
  }
  /** 據點 */
  private posts() { for (let i = 0; i < 8; i++) { const b = this.bases.filter(b => !b.air)[i], G = b && this.globes.get(BODY[b.body]); this.label('bs' + i, b ? '▲ ' + esc(b.name) : '', b && G?.mesh.visible && this.cam.position.distanceTo(G.mesh.position) < G.b.radius * U * 15 ? new T.Vector3(...b.dir).applyQuaternion(G.mesh.quaternion).multiplyScalar(G.b.radius * U * 1.004).add(G.mesh.position) : null, 'light'); } }
  /** 其他載具：小方塊加一圈淡色軌道，點一下就切過去 */
  private others(s: Vessel) {
    this.spots = []; const v3 = new T.Vector3(), live = new Set<number>(); for (const { id, name, v } of this.fleet) {
      if (v.phase === 'dead') continue; live.add(id); let c = this.craft.get(id); if (!c) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(129 * 3), 3)); c = { o: new T.Mesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial({ color: natOf(v) ? NATC[natOf(v)!] : 0x9fd0b8 })), l: new T.Line(g, new T.LineBasicMaterial({ color: natOf(v) ? NATC[natOf(v)!] : 0x4d7a66, transparent: true, opacity: natOf(v) ? .45 : 1 })), at: -1e9 }; c.l.frustumCulled = false; this.scene.add(c.o, c.l); this.craft.set(id, c); }
      const b = this.at(v.body, s.t); c.o.visible = true; const nc = natOf(v); (c.o.material as T.MeshBasicMaterial).color.set(nc ? NATC[nc] : 0x9fd0b8); (c.l.material as T.LineBasicMaterial).color.set(nc ? NATC[nc] : 0x4d7a66); c.o.position.copy(v.r).multiplyScalar(U).add(b); c.o.scale.setScalar(this.cam.position.distanceTo(c.o.position) * .005); const o = v.phase === 'fly' ? v.orbit : null; c.l.visible = !!o && o.e < 1; c.l.position.copy(b);
      if (o && o.e < 1 && Math.abs(s.t - c.at) > 20) { c.at = s.t; const A = c.l.geometry.attributes.position as T.BufferAttribute; for (let k = 0; k <= 128; k++) { pointAt(o, k / 128 * Math.PI * 2, v3).multiplyScalar(U); A.setXYZ(k, v3.x, v3.y, v3.z); } A.needsUpdate = true; }
      const far = v.body === s.body && v.r.distanceTo(s.r) * U < this.cam.position.distanceTo(c.o.position) * .02; this.label('c' + id, esc(name) + (v.feats.has('help') ? '<br><small class="sos">等待救援</small>' : '') + (natOf(v) ? `<br><small style="color:${NATC[natOf(v)!]}">${NNAME[natOf(v)!]}</small>` : ''), far || this.dist > 2500 && v.body !== SUN ? null : c.o.position, 'craft'); const q = v3.copy(c.o.position).project(this.cam); if (q.z < 1 && !far) this.spots.push({ id, x: (q.x + 1) / 2 * innerWidth, y: (1 - q.y) / 2 * innerHeight });
    } for (const [id, c] of this.craft) if (!live.has(id)) { this.scene.remove(c.o, c.l); for (const x of [c.o, c.l]) { x.geometry.dispose(); (x.material as T.Material).dispose(); } this.craft.delete(id); this.label('c' + id, '', null); }
  }
  private node(s: Vessel, ps: Patch[], km: (m: number) => string, tm: (s: number) => string, dt: number) {
    const n = s.node, g = this.grab; if (!n || !ps.length) { this.gizmo.style.display = 'none'; this.grab = null; this.plan.forEach(l => l.visible = false); this.marks([], 'n', km, tm, s.t); return; }
    if (g && g !== 'move' && !n.rem) { const a = g.amt; n[g.k] += g.g * Math.sign(a) * Math.min(400, (Math.abs(a) / 22) ** 2.4) * dt; }      // 拖越遠加越快
    if (n.rem) { this.plan.forEach(l => l.visible = false); this.marks([], 'n', km, tm, s.t); } else { const np = afterBurn(ps, n, 4), on = Math.hypot(n.pro, n.nor, n.rad) > .05; this.draw(on ? np : [], this.plan); this.marks(on ? np : [], 'n', km, tm, s.t); }
    const { p, r, v } = onPath(ps, Math.max(n.t, s.t)), P = v.clone().normalize(), N = r.clone().cross(v).normalize(), O = P.clone().cross(N), at = this.nodeP.copy(r).multiplyScalar(U).add(this.base(p)), scr = (q: T.Vector3) => { const a = q.clone().project(this.cam); return new T.Vector2((a.x + 1) / 2 * innerWidth, (1 - a.y) / 2 * innerHeight); }, c = scr(at), k = this.cam.position.distanceTo(at) * .05, behind = at.clone().project(this.cam).z > 1;
    this.gizmo.style.display = behind ? 'none' : ''; this.gizmo.style.transform = `translate(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px)`; this.gizmo.classList.toggle('busy', !!n.rem);
    for (const b of this.gizmo.querySelectorAll<HTMLElement>('[data-k]')) { const D = b.dataset.k === 'pro' ? P : b.dataset.k === 'nor' ? N : O, G = +b.dataset.g!, q = scr(at.clone().addScaledVector(D, k * G)).sub(c), L = q.length(); if (L < 12) q.set(G * (b.dataset.k === 'nor' ? 0 : 1), G * (b.dataset.k === 'nor' ? -1 : 0)); q.normalize(); this.dirs.set(b.dataset.k! + b.dataset.g, q.clone()); const len = Math.max(34, Math.min(66, L * 1.1)), ext = g && g !== 'move' && g.k === b.dataset.k && g.g === G ? Math.max(-20, Math.min(46, g.amt)) : 0; b.style.transform = `translate(${(q.x * (len + ext)).toFixed(1)}px,${(q.y * (len + ext)).toFixed(1)}px)`; }
  }
}
const ZERO = new T.Vector3(), tV = new T.Vector3(), tW = new T.Vector3();
