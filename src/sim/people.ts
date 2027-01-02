/** 太空人名冊：每人一個固定編號。人在哪裡只看各艘船的乘員名單，這裡只記履歷，才不會同一個人出現在兩處 */
import type { Vessel } from './vessel.ts'; import { BODY, DAY, HOMEB, SUN } from './bodies.ts';
export type Job = 'pilot' | 'eng' | 'sci' | 'med'; export const JOBN: Record<Job, string> = { pilot: '機長', eng: '工程師', sci: '科學官', med: '醫官' };
export const PERK: Record<Job, string> = { pilot: '降落時報出往哪裡偏，離地 1,500 公尺內還會幫忙穩住船身', eng: '修好壞掉的降落傘和太陽能板，每趟帶一份備件', sci: '第一次測到的數據多拿四分之一知識，晚點才傳回來也算', med: '補給剩不到 10 天時，還能多撐兩成的時間' };
export interface Trip { t: number; ship: string; far: string; days: number; what: string[]; end: 'home' | 'lost' | 'left' }
export type CareEvent={caseId:string;at:number;until:number;cause:string};
/** Only on the physical return of the identified survivor; these are in-game observation periods, not random illnesses. */
export function recoverFromCase(p:Person,c:{id:string;who:string[];kind:'boat'|'stuck'|'power';ship:string;t:number},t:number){
 if(!p||p.gone||!c.who.includes(p.id)||!Number.isFinite(t)||c.t>t||p.care?.some(h=>h.caseId===c.id))return false;
 const days=c.kind==='power'?3:2,reason=c.kind==='power'?'失電求援後返航觀察':c.kind==='boat'?'救生艇接回後休養':'受困接回後休養';
 (p.care??=[]).push({caseId:c.id,at:t,until:t+days*DAY,cause:c.ship+' · '+reason});return true;
}
export const careUntil=(p:Person)=>p.care?.reduce((n,e)=>Math.max(n,e.until),0)??0;
export interface Person { care?:CareEvent[]; id: string; name: string; job: Job; nation: string; /** 長相編號 */ face: number; launches: number; days: number; worlds: string[]; far: string; moon?: number; /** 做成過哪幾種事 */ xp: string[]; medals: Record<string, number>; saved: string[]; by?: string; trips: Trip[]; firstTrip?:Trip; /** 這趟：什麼時候、搭哪艘出發 */ out?: { t: number; ship: string; /** 這趟在站上住了幾天，路上不算 */ base?: number }; /** 沒能回來 */ gone?: { t: number; ship: string; why: string }; retired?: boolean; /** 訓練到什麼時候 */ train?: number }
const NAMES = '帆野 礫安 霧晴 珊禾 汀蘭 浪平 貝穗 岬雲 灘月 洋澄 湄光 渚白 舟遙 澳青 淺夏 泊遠 沁藍 螺歌 蘆風 燕汀 星沙 雨磯 苔生 潮音 島明 溪望 礬石 鹽川 橋燈 晚汐'.split(' '), JOBS: Job[] = ['eng', 'pilot', 'sci', 'med'];
export const FAR: Record<string, string[]> = { north: ['松原', '白樺', '鹿角', '霜見', '長岬', '雪橋'], iron: ['鐵心', '鉚釘', '爐火', '重錨', '軌平', '鋼羽'], sand: ['白浪', '細沙', '風箏', '帆影', '珊島', '晴礁'] };
export const fresh = (id: string, name: string, job: Job, face: number, nation = 'me'): Person => ({ id, name, job, nation, face, launches: 0, days: 0, worlds: [], far: '', xp: [], medals: {}, saved: [], trips: [] });
/** 開局的四位，加兩位新人 */
export const START = (): Person[] => [fresh('p0', '汐嵐', 'pilot', 0), fresh('p1', '穗生', 'eng', 1), fresh('p2', '礁明', 'sci', 2), fresh('p3', '海苓', 'med', 3), fresh('p4', '帆野', 'pilot', 4), fresh('p5', '礫安', 'eng', 5)];
export const rank = (p: Person) => p.xp.length >= 5 ? 2 : p.xp.length >= 2 ? 1 : 0; export const RANK = ['新進', '合格', '資深'];
/** 別國太空人的名字：六個用完就接著取，不會重複 */
export const farName = (L: Person[], nation: string) => { const F = FAR[nation]; for (let k = 0; ; k++) for (const n of F) { const x = k ? n + ('二三四五六七八九'[k - 1] ?? k + 1) : n; if (!L.some(p => p.name === x)) return x; } };
const nextName = (L: Person[]) => { for (let k = 0; k < 9; k++) for (const n of NAMES) { const x = k ? n + '二三四五六七八九'[k - 1] : n; if (!L.some(p => p.name === x)) return x; } return '無名'; };
export function hire(L: Person[], job?: Job): Person { let k = L.length; while (L.some(p => p.id === 'p' + k)) k++; const p = fresh('p' + k, nextName(L), job ?? JOBS[k % 4], k); L.push(p); return p; }
/** 這個月來報名的兩位（還沒錄取，不佔名冊） */
export const applicants = (L: Person[], month: number): Job[] => { const n = (j: Job) => L.filter(p => p.job === j && !p.gone && !p.retired && p.nation !== 'guest').length, few = [...JOBS].sort((a, b) => n(a) - n(b)); return [few[0], JOBS[month % 4] === few[0] ? few[1] : JOBS[month % 4]]; };
export const HIRE = 15, TRAIN = 6, STUDY = 30 * DAY;
/** 名單在哪艘船上；沒有就是在基地 */
export const aboardOf = (ships: { name: string; v: Vessel }[], id: string) => ships.find(o => o.v.aboard?.includes(id) && o.v.phase !== 'dead') ?? null;
export const ready = (L: Person[], ships: { name: string; v: Vessel }[], t: number) => L.filter(p => !p.gone && !p.retired && !p.out && p.nation !== 'guest' && (p.train ?? 0) <= t && careUntil(p)<=t && !aboardOf(ships, p.id));
/** 自動派人：每種專長先各挑一位，資深的優先，累積出勤少的先上 */
export function pickCrew(R: Person[], n: number): string[] { const out: Person[] = [], S = [...R].sort((a, b) => rank(b) - rank(a) || a.launches - b.launches || a.face - b.face); for (const j of ['pilot', 'eng', 'sci', 'med'] as Job[]) { const p = S.find(x => x.job === j); if (p && out.length < n) out.push(p); } for (const p of S) if (out.length < n && !out.includes(p)) out.push(p); return out.map(p => p.id); }
export const MEDAL2: Record<string, string> = { orbit: '首次入軌', moon: '月面第一步', save: '跨船救援', hundred: '百日駐站', lamp: '遠燈回應' };
/** 這艘船的經歷換成每種成果 */
export function deeds(v: Vessel): string[] { const f = (x: string) => v.feats.has(x), L: string[] = []; if (v.orbits > 0 || f('at:home') || v.orbited) L.push('orbit'); if ([...v.feats].some(x => x.startsWith('flag:') || x === 'flag')) L.push('land'); if (f('dock')) L.push('dock'); if (f('sci')) L.push('sci'); if (f('fixed')) L.push('repair'); if (f('helped')) L.push('rescue'); if (v.stay > 20) L.push('station'); if (v.way && v.way !== 'home' && v.way !== 'near') L.push('far'); return L; }
/** 離家多遠（天體軌道差），用來比哪裡最遠 */
export const reach = (id: string) => { const b = BODY[id]; if (!b || b === HOMEB) return 0; let x = b; while (x.parent && x.parent !== SUN) x = x.parent; return x === HOMEB ? b.a : Math.abs(x.a - HOMEB.a) + (x === b ? 0 : b.a); };
/** 在站上又過了幾天：記在每個人身上，換搭別艘船回家也算得到。飛在行星之間不算駐站 */
export function serve(v: Vessel, days: number, t: number) { if (v.body === SUN || !v.aboard) return; for (const p of staff.get()) if (p.out && v.aboard.includes(p.id)) p.out.base = (p.out.base ?? Math.min(v.stay, Math.max(0, (t - p.out.t) / DAY - days))) + days; }
export function credit(p: Person, L: string[], t: number, way: string, days = 0) { for (const k of L) if (!p.xp.includes(k)) p.xp.push(k); if (L.includes('orbit')) p.medals.orbit ??= t; if (L.includes('land') && way === 'near') { p.medals.moon ??= t; p.moon ??= t; } if (L.includes('rescue')) p.medals.save ??= t; if (days >= 100) p.medals.hundred ??= t; if (way && !p.worlds.includes(way)) p.worlds.push(way); if (way && (!p.far || reach(way) > reach(p.far))) p.far = way; }
/** 平安回到基地：記履歷，人回到名冊 */
export function firstTrip(p:Person){return p.firstTrip??(p.trips.length&&p.launches===p.trips.filter(t=>t.end==='home').length?p.trips[0]:undefined);}
function logTrip(p:Person,trip:Trip,first:boolean){
  if(!p.firstTrip){const known=first?p.trips[0]??trip:undefined;if(known)p.firstTrip={...known,what:[...known.what]};}
  p.trips.push(trip);if(p.trips.length>40)p.trips.shift();
}
export function comeHome(p: Person, v: Vessel, ship: string, t: number) { const o = p.out ?? { t, ship }, days = Math.max(0, (t - o.t) / DAY); p.launches++; p.days += days; const L = deeds(v); if ((o.base ?? 0) > 20 && !L.includes('station')) L.push('station');   /* 搭別艘船輪替回來的，住站的天數記在本人身上 */ credit(p, L, t, v.way || (v.maxAlt > 70_000 ? 'home' : ''), o.base ?? Math.min(v.stay, days)); if (v.feats.has('light:lamp') && (v.feats.has('lit:' + p.id) || ![...v.feats].some(f => f.startsWith('lit:')))) p.medals.lamp ??= t; logTrip(p,{ t: o.t, ship: o.ship, far: v.way, days, what: L, end: 'home' },p.launches-1===p.trips.filter(t=>t.end==='home').length); delete p.out; }
export function lose(p: Person, ship: string, why: string, t: number) { if (p.gone) return false; p.gone = { t, ship, why }; logTrip(p,{ t: p.out?.t ?? t, ship:p.out?.ship??ship, far: '', days:Math.max(0,(t-(p.out?.t??t))/DAY), what: [], end: 'lost' },p.launches===p.trips.filter(t=>t.end==='home').length); delete p.out; return true; }
/** 有機會多拿的知識 */
export const sciBonus = (L: Person[], v: Vessel) => L.some(p => p.job === 'sci' && v.aboard?.includes(p.id)) ? 1.25 : 1;
export const has = (L: Person[], v: Vessel, j: Job) => !!v.aboard && L.some(p => p.job === j && v.aboard!.slice(0, v.crew).includes(p.id));
/** 目前這局的名冊：結算補給、穩住船身時要知道船上有誰 */
const first = START(); export const staff = { get: () => first };
export const on = (v: Vessel, j: Job) => !!v.aboard?.length && has(staff.get(), v, j);
/** 舊檔的載人船沒有名單：補上不重名的歷史組員 */
export function legacy(L: Person[], v: Vessel, ship: string, t: number) { if (v.aboard || !v.crew) return 0; const n = v.crew, ids: string[] = []; for (let k = 0; k < n; k++) { const p = hire(L); p.out = { t, ship }; ids.push(p.id); } v.board(ids); return n; }
