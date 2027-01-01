import * as T from 'three';
/** 穗灣基地：首頁就是基地上空，點建築去不同地方。座標是發射場區域座標（+X 東、+Z 南） */
export type Place = 'build' | 'jobs' | 'tech' | 'crew' | 'race' | 'log' | 'shop' | 'hangar' | 'pad' | 'run' | 'yard' | 'museum';
export const PLACES: { id: Place; n: string; d: string; at: [number, number]; size: [number, number, number]; tag: number; career?: boolean }[] = [
  { id: 'build', n: '組裝大樓', d: '設計、拼裝火箭', at: [-262, -76], size: [66, 66, 74], tag: 72 },
  { id: 'jobs', n: '任務所', d: '挑選要做的任務', at: [-140, 26], size: [50, 27, 26], tag: 32 },
  { id: 'tech', n: '研究院', d: '用知識換新零件', at: [-215, 26], size: [64, 24, 46], tag: 29, career: true },
  { id: 'crew', n: '太空人中心', d: '認識組員、練習艙內實驗', at: [-140, 86], size: [52, 16, 44], tag: 20 },
  { id: 'shop', n: '載具廠', d: '做衛星、探測車，存起來裝上火箭', at: [-283, 92], size: [34, 15, 34], tag: 22 },
  { id: 'hangar', n: '機庫', d: '設計、改裝飛機', at: [-82, -62], size: [36, 15, 32], tag: 21 },
  { id: 'race', n: '議會廳', d: '局勢、對手與預算', at: [-215, 98], size: [56, 34, 30], tag: 45, career: true },
  { id: 'log', n: '檔案館', d: '樣本、線索與紀錄', at: [-283, 26], size: [48, 13, 38], tag: 18 },
  { id: 'yard', n: '管制中心', d: '據點、補給航線與通訊', at: [-140, -92], size: [40, 14, 28], tag: 26 },
  { id: 'museum', n: '太空博物館', d: '第一次、代表照與樣本', at: [-226, 124], size: [40, 14, 24], tag: 22, career: true },
  { id: 'pad', n: '發射台', d: '從倉庫挑一枚火箭發射', at: [0, 0], size: [48, 24, 48], tag: 34 },
  { id: 'run', n: '跑道', d: '從倉庫挑一架飛機起飛', at: [-430, -520], size: [420, 6, 70], tag: 26 },
];
export class Base {
  hot: Place | null = null; private el = document.querySelector('#base') as HTMLElement; private tags = new Map<Place, HTMLElement>(); private boxes: T.Mesh[] = []; private edge: T.LineSegments; private ray = new T.Raycaster(); private m = new T.Vector2(9, 9); private pan = new T.Vector2(); private t = 0; /** 每張標籤往上讓了多少 */ private lift = new Map<Place, number>(); root = new T.Group();
  constructor(site: T.Group, at: (x: number, z: number) => number, career: boolean, go: (p: Place) => void) {
    for (const p of PLACES) { if (p.career && !career) continue; const y = at(...p.at), b = new T.Mesh(new T.BoxGeometry(...p.size), new T.MeshBasicMaterial({ visible: false })); b.position.set(p.at[0], y + p.size[1] / 2 - .5, p.at[1]); b.userData.id = p.id; this.root.add(b); this.boxes.push(b); const e = document.createElement('button'); e.className = 'pl'; e.dataset.p = p.id; e.innerHTML = `<b>${p.n}</b><small>${p.d}</small><i></i>`; e.onclick = () => go(p.id); e.onmouseenter = () => { this.hot = p.id; }; e.onmouseleave = () => { this.hot = null; }; this.el.append(e); this.tags.set(p.id, e); }
    this.edge = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)), new T.LineBasicMaterial({ color: 0xf3e3c0, transparent: true, opacity: .8, depthWrite: false })); this.edge.visible = false; this.root.add(this.edge); this.root.visible = false; site.add(this.root);
    const cv = document.querySelector('#c') as HTMLElement; addEventListener('pointermove', e => { this.m.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); this.over = e.target === cv; }); cv.addEventListener('pointerdown', e => { this.dn = [e.clientX, e.clientY]; }); cv.addEventListener('pointerup', e => { if (e.button === 0 && this.root.visible && this.hot && Math.hypot(e.clientX - this.dn[0], e.clientY - this.dn[1]) < 5) go(this.hot); });
  }
  private tall = new Map<Place, number>(); private over = false; private dn = [0, 0];
  /** 標籤上的小字，例如「2 個進行中」 */
  note(p: Place, t: string) { const e = this.tags.get(p)?.querySelector('i'); if (e && e.textContent !== t) e.textContent = t; }
  /** 還沒蓋的建築不能點 */
  shown(p: Place, on: boolean) { const e = this.tags.get(p), b = this.boxes.find(x => x.userData.id === p); if (e) e.style.display = on ? '' : 'none'; if (b) b.scale.setScalar(on ? 1 : 1e-4); }
  /** 新手下一步該去哪裡 */
  mark(p: Place | null) { for (const [k, e] of this.tags) e.classList.toggle('want', k === p); }
  show(on: boolean) { this.root.visible = on; this.el.style.display = on ? '' : 'none'; if (!on) { this.edge.visible = false; this.hot = null; (document.querySelector('#c') as HTMLElement).style.cursor = ''; } }
  /** 攝影機位置與看的點（區域座標）；滑鼠靠邊時稍微移動視線 */
  eye(dt: number, p: T.Vector3, look: T.Vector3) { this.t += dt; const n = Math.max(1, 1.45 / (innerWidth / innerHeight)); this.pan.lerp(new T.Vector2(Math.abs(this.m.x) > 1 ? 0 : this.m.x, Math.abs(this.m.y) > 1 ? 0 : this.m.y), 1 - Math.exp(-dt * 2)); const a = Math.sin(this.t * .05) * .035 + this.pan.x * -.05; look.set(-196 + this.pan.x * 20, 12, 14 - this.pan.y * 14); p.set(-386 + a * 240, 116 + this.pan.y * 8, 214).sub(look).multiplyScalar(n).add(look); }
  update(cam: T.PerspectiveCamera) {
    if (!this.root.visible) return; this.root.updateWorldMatrix(true, true); const v = new T.Vector3(); if (this.over) { this.ray.setFromCamera(this.m, cam); this.ray.far = 5000; this.hot = (this.ray.intersectObjects(this.boxes, false)[0]?.object.userData.id as Place) ?? null; (document.querySelector('#c') as HTMLElement).style.cursor = this.hot ? 'pointer' : ''; }
    const done: { l: number; r: number; t: number; b: number }[] = [], top = (document.querySelector('#menu header')?.getBoundingClientRect().bottom ?? 50) + 6;
    const all: { p: (typeof PLACES)[0]; e: HTMLElement; x: number; y: number }[] = []; for (const p of PLACES) { const e = this.tags.get(p.id), b = this.boxes.find(x => x.userData.id === p.id); if (!e || !b || e.style.display === 'none') continue; v.set(0, p.tag - p.size[1] / 2, 0); b.localToWorld(v); v.project(cam); const x = Math.min(innerWidth - 74, Math.max(74, (v.x + 1) / 2 * innerWidth)), y = Math.min(innerHeight - 90, Math.max(92, (1 - v.y) / 2 * innerHeight)); all.push({ p, e, x, y }); e.style.visibility = v.z > 1 || v.z < -1 ? 'hidden' : ''; e.classList.toggle('hot', this.hot === p.id); }
    all.sort((a, b) => b.y - a.y); for (const { p, e, x, y } of all) {
      // 含第二行的實際大小互相避讓：近的先定位、遠的往上挪，引線跟著拉長，還是指著自己的建築
      const w = e.offsetWidth / 2 + 3, hh = (this.hot === p.id ? this.tall.get(p.id) : 0) || e.offsetHeight; if (this.hot !== p.id) this.tall.set(p.id, hh); let up = 0; for (let n = 0; n < 8; n++) { const q = done.find(q => x - w < q.r && x + w > q.l && y - up - hh < q.b && y - up > q.t); if (!q) break; up = y - q.t + 4; } if (y - up - hh < top) up = Math.max(0, y - hh - top);
      done.push({ l: x - w, r: x + w, t: y - up - hh, b: y - up }); const l0 = this.lift.get(p.id), l = l0 === undefined ? up : l0 + (up - l0) * .25; this.lift.set(p.id, l); e.style.setProperty('--ln', `${(16 + l).toFixed(1)}px`); e.style.transform = `translate(${x.toFixed(1)}px,${(y - l).toFixed(1)}px) translate(-50%,-100%)`;
    }
    const h = PLACES.find(p => p.id === this.hot), b = this.boxes.find(x => x.userData.id === this.hot); this.edge.visible = !!h; if (h && b) { this.edge.position.copy(b.position); this.edge.scale.set(...h.size); }
  }
}
