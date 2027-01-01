/** 其他國家：每一項計畫一筆紀錄，新聞、星圖和實體船都看同一筆。操控權永遠是他們的 */
import { Quaternion, Vector3 } from 'three'; import { BODY, DAY } from './bodies.ts'; import { make, type Design } from './design.ts'; import { orbit } from './school.ts'; import { Vessel } from './vessel.ts'; import type { World } from './world.ts'; import { landSpot } from './nspot.ts';
export type Nid = 'north' | 'iron' | 'sand'; export const NIDS: Nid[] = ['north', 'iron', 'sand'];
export type Kind = 'sat' | 'ship' | 'station' | 'lander' | 'probe' | 'cargo';
export interface Far { id: string; nation: Nid; name: string; kind: Kind; body: string; /** 發射、抵達 */ t0: number; t1: number; state: 'way' | 'here' | 'gone'; /** 哪一項里程碑 */ mile?: string; crew: string[]; /** 准不准靠近做事 */ ok: boolean; /** 玩家到過 */ met: number; /** 太空站蓋到第幾段 */ part?: number }
export interface Tie { /** 往來次數 */ n: number; log: [number, string][]; /** 已經談成的事 */ deal: string[]; /** 上一次邀請 */ ask: number }
export interface Mail { id: string; from: string; t: number; title: string; text: string; read: boolean }
/** 請別國去接我們的人 */ export interface Lift { case: string; nation: Nid; t1: number }
export const newTies = (): Record<Nid, Tie> => ({ north: { n: 0, log: [], deal: [], ask: -1 }, iron: { n: 0, log: [], deal: [], ask: -1 }, sand: { n: 0, log: [], deal: [], ask: -1 } });
export const NNAME: Record<Nid, string> = { north: '北礁同盟', iron: '鐵潮共和', sand: '白沙諸島' }, NCOL: Record<Nid, string> = { north: '#d9694f', iron: '#8fa6b8', sand: '#d8c27a' };
const NM: Record<Nid, Record<Kind, string>> = { north: { sat: '極光', ship: '長夜', station: '永夜站', lander: '白牙', probe: '遠嚎', cargo: '雪橇' }, iron: { sat: '鉚釘', ship: '重錨', station: '鐵砧站', lander: '熔爐', probe: '長煙', cargo: '駁船' }, sand: { sat: '潮標', ship: '白帆', station: '貝殼站', lander: '拾貝', probe: '紙船', cargo: '竹筏' } };
/** 里程碑變成什麼船、停在哪裡、路上飛幾天 */
const WHAT: Record<string, [Kind, string, number]> = { sat: ['sat', 'home', 0], crewOrbit: ['ship', 'home', 0], nearBy: ['probe', 'near', 9], dock: ['cargo', 'home', 2], nearLand: ['lander', 'near', 10], nearWalk: ['lander', 'near', 12], rust: ['probe', 'rust', 260], rustLand: ['lander', 'rust', 280], mist: ['probe', 'mist', 190], station: ['station', 'home', 0], ring: ['probe', 'ring', 700] };
const H = (s: number, k: number) => { const x = Math.sin(s * .618 + k * 91.7) * 15731.743; return x - Math.floor(x); };
export const natOf = (v: Vessel): Nid | null => { for (const n of NIDS) if (v.feats.has('of:' + n)) return n; return null; }, /** 不歸我們管的船：外國的，或正在求援的外國船。接上來以後，只要還有我們的艙段就算我們的 */ alien = (v: Vessel) => { if (natOf(v)) return true; for (const f of v.feats) if (f.startsWith('wreck:')) { const T = v.aero.insts.map(i => v.tags.get(i.u)).filter(x => x !== undefined); return T.length ? T.every(x => x === f.slice(6)) : !v.feats.has('dock'); /* 接上我們的船以後再分出來、沒掛名字的，是我們自己的 */ } return false; }, farId = (v: Vessel) => { for (const f of v.feats) if (f.startsWith('nid:')) return f.slice(4); return ''; };
const add = (w: World, n: Nid, kind: Kind, body: string, t0: number, t1: number, mile?: string): Far => { const c = w.far.filter(f => f.nation === n && f.kind === kind).length + 1, f: Far = { id: `${n[0]}${w.far.length + 1}`, nation: n, name: NM[n][kind] + (kind === 'station' && c === 1 ? '' : ` ${c} 號`), kind, body, t0, t1, state: t1 > t0 ? 'way' : 'here', mile, crew: [], ok: false, met: 0, part: kind === 'station' ? 1 : undefined }; w.far.push(f); return f; };
export interface Deed { n: string; m: string; t: number }
/** 對手做到一項里程碑：抵達了才會公布，所以船已經在那裡 */
export function deed(w: World, d: Deed): Far | null { const W = WHAT[d.m]; if (!W || !NIDS.includes(d.n as Nid) || w.far.some(f => f.nation === d.n && f.mile === d.m)) return null; const f = add(w, d.n as Nid, W[0], W[1], d.t - W[2] * DAY, d.t, d.m); f.state = 'here'; return f; }
/** 每個月的例行往來：鐵潮蓋站、白沙補衛星、北礁換班。t 是那個月的月初 */
export function traffic(w: World, month: number, t: number, say: (n: Nid, text: string, id?: string) => void) {
  const has = (n: Nid, k: Kind) => w.far.filter(f => f.nation === n && f.kind === k && f.state !== 'gone'), any = (n: Nid, m: string) => w.far.some(f => f.nation === n && f.mile === m);
  for (const f of w.far) if (f.state === 'way' && t >= f.t1) { f.state = 'here'; if (f.kind === 'cargo') { const st = has(f.nation, 'station')[0]; if (st) { const grew = (st.part ?? 1) < 4; st.part = Math.min(4, (st.part ?? 1) + 1); say(f.nation, `${f.name}靠上了${st.name}${grew ? '，站體又長了一段' : ''}。`, f.id); } } else say(f.nation, `${f.name}抵達${BODY[f.body].name}。`, f.id); }
  for (const f of w.far) if (f.state === 'here' && f.kind === 'cargo' && !f.mile && t - f.t1 > 60 * DAY || f.state === 'here' && f.kind === 'ship' && t - f.t1 > 90 * DAY) { f.state = 'gone'; if (f.kind === 'ship') say(f.nation, `${f.name}的組員平安回家了。`); }
  if (month % 4 === 1 && has('iron', 'station').length) { const f = add(w, 'iron', 'cargo', 'home', t, t + 12 * DAY); say('iron', `${f.name}升空，載著下一段艙體去${has('iron', 'station')[0].name}。`, f.id); }
  if (month % 5 === 2 && any('sand', 'sat') && has('sand', 'sat').length < 4) { const f = add(w, 'sand', 'sat', 'home', t, t + 2 * DAY); say('sand', `${f.name}升空，衛星編隊多了一顆。`, f.id); }
  if (month % 7 === 3 && any('north', 'crewOrbit') && !has('north', 'ship').length) { const f = add(w, 'north', 'ship', 'home', t, t + 2 * DAY); say('north', `有一枚很大的火箭升空，北礁只說它叫${f.name}。`, f.id); }
}
/** 公開的計畫。北礁不說 */
export function plans(w: World, month: number): { n: Nid; text: string; mon: number }[] { const L: { n: Nid; text: string; mon: number }[] = [], nx = (a: number, b: number) => ((b - month % a) + a - 1) % a + 1; if (w.far.some(f => f.nation === 'iron' && f.kind === 'station')) L.push({ n: 'iron', text: '送補給船去鐵砧站', mon: nx(4, 1) }); if (w.far.some(f => f.nation === 'sand' && f.mile === 'sat') && w.far.filter(f => f.nation === 'sand' && f.kind === 'sat').length < 4) L.push({ n: 'sand', text: '補一顆編隊衛星', mon: nx(5, 2) }); return L; }
export const shape = (f: Far): Design => {
  const D = (nose: string[], core: unknown[]) => make(f.name, nose, core as never), side = (p: string, n: number, y = 0, a = 0) => ({ p, y, a, n });
  if (f.kind === 'sat') return D([], [['core', side('panelX', 2), side('batS', 2, 0, Math.PI / 2)], ['bat', side('dishS', 1, 0, 1)]]); if (f.kind === 'probe') return D([], [['core', side('dishS', 1, 0, 1)], ['bat', side('panelX', 2)], f.nation === 'north' ? 'tank4' : 'tank1', 'night']);
  if (f.kind === 'lander') return D([], [['core', side('dishS', 1, 0, 1)], ['bat', side('panelX', 2)], [f.nation === 'sand' ? 'tank1' : 'tank2', side('leg', 4, -.1, Math.PI / 4)], 'night']);
  if (f.kind === 'cargo') return D([], ['dock', ['core', side('panelX', 2)], 'store', f.nation === 'iron' ? 'tank4' : 'tank1', 'night']); if (f.kind === 'ship') return D(['chute'], [f.nation === 'north' ? 'pod3' : 'pod', ['bat', side('panelX', 2)], f.nation === 'north' ? 'tank4' : 'tank2', 'night']);
  const seg: unknown[] = []; for (let i = 0; i < (f.part ?? 1); i++) seg.push(i % 2 ? 'cabin' : 'tank4', ['batL', side('panelX', 2, 0, i * Math.PI / 2)]); return D([], ['dock', 'pod', ...seg]);
};
/** 補給船靠的是哪座站 */ export const hostOf = (w: World, f: Far) => f.kind === 'cargo' && f.state === 'here' ? w.far.find(x => x.nation === f.nation && x.kind === 'station') : undefined;
/** 每艘船固定的軌道或停放處，由編號推算；at 是要停在旁邊（或原地接替）的船 */
export function place(w: World, f: Far, t: number, at?: { v: Vessel; gap: number }): Vessel {
  const v = new Vessel(shape(f)), k = +f.id.slice(1), B = BODY[f.state === 'way' ? 'home' : f.body]; v.t = t; const st = hostOf(w, f);
  if (f.kind === 'lander' && f.state === 'here') { const n = landSpot(B, w.seed + k); v.body = B; v.phase = 'landed'; v.gear = true; v.rebuild(); /* 腳架先放下，才知道船底有多高 */ v.restDir.copy(n); v.restR = B.radius + B.height(n) + v.com.y - v.agg.minY + .02; v.restQ.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), n)); }
  else { const q = st ? +st.id.slice(1) : k, top = B.home ? 230_000 + (st || f.kind === 'station' ? 60_000 : 18_000 * (q % 9)) : B.radius * (.35 + .04 * (q % 5)); v.phase = 'fly'; orbit(v, B, top, top * .985, H(q, 4) * 6.28, H(q, 5) * 6.28 + (st ? 250 / (B.radius + top) : 0)); if (at && at.v.phase === 'fly' && at.v.body === B) { const a = at.gap / at.v.r.length(), n = at.v.r.clone().cross(at.v.v).normalize(); v.r.copy(at.v.r).applyAxisAngle(n, a); v.v.copy(at.v.v).applyAxisAngle(n, a); } }
  if (v.capE) v.charge = v.capE; v.feats.clear(); v.feats.add('of:' + f.nation).add('nid:' + f.id); v.events.length = 0; v.sas = 'hold'; v.throttle = 0; v.board([]); v.rebuild(); if (v.phase === 'fly' && v.hasPanels) v.setPanels(true); v.advance(1e-6); return v;
}
export const where = (f: Far, known: (b: string) => boolean) => f.state === 'gone' ? '已經回家' : !known(f.body) ? '位置沒有公開' : f.state === 'way' ? `往${BODY[f.body].name}的路上` : f.kind === 'lander' ? `停在${BODY[f.body].name}` : `${BODY[f.body].name}軌道`;
export const tie = (w: World, n: Nid, t: number, x: string) => { const T = w.ties[n]; T.n++; T.log.push([t, x]); if (T.log.length > 20) T.log.shift(); };
export function mail(w: World, id: string, from: string, t: number, title: string, text: string) { if (w.mail.some(m => m.id === id)) return false; w.mail.unshift({ id, from, t, title, text, read: false }); if (w.mail.length > 60) w.mail.pop(); return true; }
/** 能提出的合作邀請：往來過的國家才會開口 */
export function offer(w: World, n: Nid, t: number): { title: string; text: string; opts: [string, string][] } | null {
  const T = w.ties[n]; if (T.deal.some(d => d !== 'solo') || T.ask >= 0 && t - T.ask < 90 * DAY || T.n < 1 || !T.log.length || t - T.log[0][0] < 30 * DAY) return null;
  return n === 'north' ? { title: '北礁願意拿出測量資料', text: '他們的遠航船量過沿途的軌道。共享以後，「出發時機」會多一列中途修正的估計。', opts: [['share', '共享資料'], ['swap', '只交換樣本（知識 +30）'], ['solo', '維持獨立研究']] } : n === 'iron' ? { title: '鐵潮想一起用鐵砧站', text: '答應以後，靠到鐵砧站旁邊就能加油，每個月一次。', opts: [['share', '共用太空站'], ['swap', '只交換工具（知識 +30）'], ['solo', '各用各的']] } : { title: '白沙想交換中繼時段', text: '答應以後，他們的編隊衛星也會幫我們轉傳訊號。', opts: [['share', '共用中繼'], ['swap', '只交換地圖（知識 +30）'], ['solo', '維持自己的通訊']] };
}
export const shared = (w: World, n: Nid) => w.ties[n].deal.includes('share');
