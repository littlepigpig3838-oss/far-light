import { Vector3 } from 'three'; import { BODY, HOMEB, eastOf, floor, type Body } from './bodies.ts'; import { make } from './design.ts'; import { Vessel } from './vessel.ts'; import { orbit } from './school.ts';
/** 救援：沒有燃料、等人來接的小艇 */
export const LOST: Record<string, { n: string; b: string; ap: number; pe: number; who: string }> = {
  resc: { n: '失聯小艇', b: 'home', ap: 165_000, pe: 150_000, who: '對岸來的試飛員' }, resc2: { n: '近月的燈', b: 'near', ap: 42_000, pe: 36_000, who: '兩個禮拜沒睡好的測量員' },
};
export function lostBoat(k: string, t: number): Vessel { const L = LOST[k], v = new Vessel(make(L.n, ['chute'], ['pod', 'dec', 'tank2', 'night'])); v.t = t; v.next(); v.throttle = 0; orbit(v, BODY[L.b], L.ap, L.pe, 1.2, 2.2); v.fuel = v.fuel.map(() => 0); v.feats.clear(); v.feats.add('sos').add('sos:' + k); v.events.length = 0; v.sas = 'hold'; v.rebuild(); return v; }
export const isLost = (v: Vessel) => v.feats.has('sos');
/** 救援吊艙還有幾個空位 */
export const berths = (s: Vessel) => s.aero.insts.reduce((a, i) => a + (i.def.save ?? 0), 0) - s.guests;
/** 現在能不能把人接過來；不能的話說原因 */
export function pickup(s: Vessel, m: Vessel | null): { ok: boolean; why: string } | null { if (!m || !isLost(m) || m.body !== s.body || s.phase !== 'fly') return null; const D = m.r.distanceTo(s.r), V = m.v.distanceTo(s.v); if (D > 300) return null; if (berths(s) < 1) return { ok: false, why: '船上沒有空的救援吊艙' }; return D > 40 ? { ok: false, why: `再靠近一點，還有 ${D.toFixed(0)} 公尺` } : V > 1 ? { ok: false, why: `太快了，速度差 ${V.toFixed(1)} m/s，要低於 1` } : { ok: true, why: '' }; }

/** 埋在地下的東西 */
export interface Dig { site?:string;foundAt?:number;ship?:string;b: string; d: [number, number, number]; got: boolean; n: number }
const FIND: Record<string, string[]> = {
  home: ['戰時的懷錶，停在燈塔熄滅的那一分鐘', '一盒沒寄出去的信，收件人是「海的另一邊」', '生鏽的潛水鐘，裡面有誰刻了一顆星星', '孩子埋的鐵盒：三顆彈珠、一張火箭的畫', '老燈塔的銅齒輪，齒數是十一的倍數'],
  any: ['一片很薄的金屬，敲一下會響十一秒', '玻璃珠，裡面有一小撮不是這裡的沙', '磨圓的石柱，底部有十一道刻痕', '像鑰匙的東西，但沒有哪一扇門', '六個孔的石笛，吹起來是主題曲的前三個音', '疊得很整齊的十一塊黑石頭', '一段纜線，斷口是很久以前剪開的', '空的燈座，大小和舊燈塔的一樣', '印在泥岩上的腳印，只有三根腳趾', '破掉的鏡片，拼起來剛好看得見一顆星', '刻著小船的陶片，船上坐著誰，已經磨平了', '一顆還溫溫的金屬球', '舊探測器的環形天線，銘牌還能辨讀', '有微弱熱流的裂隙，冰粒在縫邊重新凝結', '被小石覆蓋的勘查儀，外殼留著三道防塵圈'],
};
/** 在著陸點附近埋三樣東西 */
export function bury(B: Body, at: Vector3, seed: number, ok: (d: Vector3) => boolean = () => true): Dig[] { const o: Dig[] = [], E = eastOf(at), M = at.clone().cross(E); let s = (seed * 9301 + 49297) % 233280 || 7; const R = () => (s = (s * 9301 + 49297) % 233280) / 233280; const used = new Set<number>(); for (let k = 0, g = 0; k < 3 && g < 300; g++) { const a = R() * 6.283, L = [150, 380, 700][k] + R() * 130, d = at.clone().addScaledVector(E, Math.cos(a) * L / B.radius).addScaledVector(M, Math.sin(a) * L / B.radius).normalize(), h = floor(B, d); if ((B.sea || B.home) && h < 3 || !ok(d)) continue; let sl = 0; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sl = Math.max(sl, Math.abs(floor(B, d.clone().addScaledVector(E, x * 12 / B.radius).addScaledVector(M, y * 12 / B.radius).normalize()) - h) / 12); if (sl > .3 && g < 200) continue; let n = Math.floor(R() * (FIND[B.id] ?? FIND.any).length); while (used.has(n)) n = (n + 1) % (FIND[B.id] ?? FIND.any).length; used.add(n); o.push({ b: B.id, d: d.toArray() as [number, number, number], got: false, n }); k++; } return o; }
/** Set a permanent survey cell before choosing any targets, independent of arrival order. Old precise coordinates are never relocated. */
export function digCell(B:Body,dir:Vector3,seed:number,old:Dig[],ok?:(d:Vector3)=>boolean){
 const d=dir.clone().normalize(),rows=Math.max(4,Math.ceil(Math.PI*B.radius/1300)),lat=Math.asin(Math.max(-1,Math.min(1,d.y)));
 const row=Math.min(rows-1,Math.max(0,Math.floor((lat/Math.PI+.5)*rows))),phi=((row+.5)/rows-.5)*Math.PI;
 const cols=Math.max(1,Math.round(2*Math.PI*B.radius*Math.cos(phi)/1300)),lon=Math.atan2(d.z,d.x),col=((Math.floor((lon/(2*Math.PI)+.5)*cols)%cols)+cols)%cols,site=B.id+':'+row+':'+col;
 if(old.some(q=>q.site===site))return [];
 const lam=((col+.5)/cols-.5)*2*Math.PI,center=new Vector3(Math.cos(phi)*Math.cos(lam),Math.sin(phi),Math.cos(phi)*Math.sin(lam));
 let salt=seed>>>0;for(const c of site)salt=(Math.imul(salt,31)+c.charCodeAt(0))>>>0;
 return bury(B,center,salt,ok).filter(a=>!old.some(b=>b.b===a.b&&new Vector3(...b.d).angleTo(new Vector3(...a.d))*B.radius<25)).map(q=>({...q,site}));
}
export const relic = (q: Dig) => (FIND[q.b] ?? FIND.any)[q.n];
/** 回音儀聽到的：最近的一個、距離、強度 0～1、要轉幾度（右正） */
export function listen(s: Vessel, digs: Dig[]) { let best: Dig | null = null, D = 1e9; const p = s.toFixed(s.r, new Vector3()), v = new Vector3(); for (const q of digs) if (!q.got && q.b === s.body.id) { const d = v.set(...q.d).multiplyScalar(p.length()).distanceTo(p); if (d < D) { D = d; best = q; } } if (!best || D > 2500) return null; const u = p.clone().normalize(), to = v.set(...best.d).multiplyScalar(p.length()).sub(p); to.addScaledVector(u, -to.dot(u)); const h = s.toFixed(s.wheels > 1 ? s.heading(new Vector3()) : new Vector3(0, 0, 1).applyQuaternion(s.q), new Vector3()); h.addScaledVector(u, -h.dot(u)); return { q: best, d: D, k: Math.max(.02, 1 / (1 + (D / 110) ** 1.5)), turn: -Math.atan2(h.clone().cross(to).dot(u), h.dot(to)) * 57.2958 }; }

/** 指定軌道的委託：高度（公尺）與容許誤差 */
export interface Aim { ap: number; pe: number; tol: number }
export const onAim = (s: Vessel, a: Aim) => s.phase === 'fly' && s.body === HOMEB && s.thrustNow <= 0 && s.orbit.e < 1 && Math.abs(s.orbit.ap - HOMEB.radius - a.ap) < a.tol && Math.abs(s.orbit.pe - HOMEB.radius - a.pe) < a.tol;
export interface Say { n: string; t: string; why: string; key?: { k: string; code: string; n: string; hold?: boolean }[]; bar?: [number, string] }
const km = (m: number) => `${Math.round(m / 1000).toLocaleString()} 公里`;
/** 一步一步把軌道改到委託要的樣子 */
export function aimSay(s: Vessel, a: Aim, map: boolean): Say | null {
  if (s.phase !== 'fly' || s.body !== HOMEB || s.node || s.orbit.e >= 1 || s.orbit.pe - HOMEB.radius < 70_000) return null; const R = HOMEB.radius, ap = s.orbit.ap - R, pe = s.orbit.pe - R, A = Math.abs(ap - a.ap) < a.tol, P = Math.abs(pe - a.pe) < a.tol, M = [{ k: 'M', code: 'KeyM', n: '打開星圖' }];
  if (A && P) return { n: '完成', t: '軌道和委託要的一樣了', why: '關掉引擎，等一下就會收到回報。' };
  // 新軌道會讓高低點對調時，先改另一邊
  const first = !A && (P || a.ap >= pe), t = first ? `把遠地點設成 ${km(a.ap)}` : `把近地點設成 ${km(a.pe)}`;
  return { n: `第 ${A || P ? 2 : 1} 步／共 2 步`, t: map ? t : '打開星圖', why: map ? `在「軌道規劃」面板填數字，按「設定」。星圖上的虛線圈就是目標。容許誤差 ${km(a.tol)}。` : `${t}。要改軌道，先看星圖。`, key: map ? undefined : M };
}
/** 找東西：跟著訊號走 */
export function seekSay(s: Vessel, h: NonNullable<ReturnType<typeof listen>>, left: number): Say {
  const pct = Math.round(h.k * 100), V = s.airVel().length(), bar: [number, string] = [h.k, `訊號 ${pct}%`], n = `地下還有 ${left} 樣東西`, car = s.wheels > 1; if (h.d < 9) return V > .5 ? { n, t: '就在這裡，停車', why: '按 B 煞車，停穩才能挖。', key: [{ k: 'B', code: 'KeyB', n: '煞車', hold: true }], bar } : { n, t: '挖出來看看', why: '不知道是誰、什麼時候埋的。', key: [{ k: 'J', code: 'Dig', n: '開挖' }], bar };
  if (!car) return { n, t: `訊號來自${dirOf(h.turn)}，大約 ${Math.round(h.d / 10) * 10} 公尺`, why: '這艘船不會走路。下次把回音儀裝在探測車上，開過去挖。', bar };
  const sharp = Math.abs(h.turn) > 25; if (V > (h.d < 60 ? 4 : sharp ? 5 : 10)) { const r = h.turn > 0; return { n, t: sharp ? '先慢下來，才轉得過去' : h.d < 60 ? '快到了，放慢一點' : '太快了，煞一下車', why: sharp ? '開太快會一直繞圈，也容易翻車。' : '慢慢開，才不會錯過。', key: [sharp ? { k: `B ${r ? 'D' : 'A'}`, code: 'KeyB', n: `邊煞車邊${r ? '右' : '左'}轉`, hold: true } : { k: 'B', code: 'KeyB', n: '煞車', hold: true }], bar }; }
  if (Math.abs(h.turn) > 18) { const r = h.turn > 0; return { n, t: `往${r ? '右' : '左'}轉，訊號在${dirOf(h.turn)}`, why: '慢慢轉，太快會翻車。', key: [{ k: `W ${r ? 'D' : 'A'}`, code: r ? 'KeyD' : 'KeyA', n: r ? '前進右轉' : '前進左轉', hold: true }], bar }; }
  return { n, t: h.d < 60 ? '很近了，開慢一點' : '方向對了，往前開', why: '訊號越強，離它越近。', key: [{ k: 'W', code: 'KeyW', n: '前進', hold: true }], bar };
}
const dirOf = (a: number) => { const b = Math.abs(a); return b <= 18 ? '正前方' : b > 150 ? '後面' : `${a > 0 ? '右' : '左'}${b < 65 ? '前方' : b < 115 ? '邊' : '後方'}`; };
/** 救援：靠近以後怎麼做 */
export function rescueSay(s: Vessel, m: Vessel): Say | null { const p = pickup(s, m); if (!p) return null; return p.ok ? { n: '救援', t: '夠近了，把船員接過來', why: '對方會穿著太空衣飄過來，坐進救援吊艙。', key: [{ k: 'E', code: 'KeyE', n: '接人' }] } : null; }
