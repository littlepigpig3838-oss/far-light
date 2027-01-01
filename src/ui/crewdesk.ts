/** 太空人中心的名冊、招募、救援與紀念 */
import { applicants, HIRE, JOBN, MEDAL2, PERK, RANK, rank, TRAIN, type Person } from '../sim/people.ts'; import { open, STATE, type Case } from '../sim/rescue.ts'; import { BODY } from '../sim/bodies.ts'; import { dateOf } from '../sim/career.ts'; import type { World } from '../sim/world.ts';
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), day = (t: number) => dateOf(t).replace('新曆 ', '');
export const NATN: Record<string, string> = { north: '北礁同盟', iron: '鐵潮共和', sand: '白沙諸島' };
const HUE = ['#8a7358', '#b8743a', '#4a4d52', '#a8683f', '#7d8288', '#9a8b6c', '#5d5148', '#b59a72'];
export const badge = (p: Person) => `<i class="cb" style="--f:${HUE[p.face % HUE.length]}" aria-hidden="true">${esc(p.name[0])}</i>`;
export interface Desk { w: World; t: number; month: number; funds: number; where(p: Person): string }
const state = (d: Desk, p: Person) => p.gone ? '罹難' : p.retired ? '退休' : (p.train ?? 0) > d.t ? '訓練中' : d.where(p);
let pick = ''; export const choose = (id: string) => { pick = pick === id ? '' : id; };
export function roster(d: Desk): string {
  const L = d.w.people.filter(p => p.nation !== 'guest' && !p.gone && !p.retired), P = L.find(p => p.id === pick), free = (p: Person) => state(d, p) === '在基地', app = applicants(d.w.people, d.month), full = L.length >= 30;
  return `<section class="people"><h3>名冊 <span class="num">${L.length}</span></h3><p class="tip">做成五種不同的事就是資深。點名字看履歷。</p><div class="plist">${L.map(p => `<button data-h="who" data-v="${p.id}" class="${p.id === pick ? 'on' : ''}" aria-expanded="${p.id === pick}">${badge(p)}<b>${esc(p.name)}</b><small>${RANK[rank(p)]}${JOBN[p.job]}</small><span>${esc(state(d, p))}</span></button>`).join('')}</div>${P ? bio(d, P, free(P)) : ''}
  <h3>招募</h3><div class="hire">${app.map(j => `<article><h2>${JOBN[j]}</h2><p>${PERK[j]}</p><button data-h="hire" data-v="${j}" class="green" ${full || d.funds < HIRE ? `disabled title="${full ? '名冊滿了' : '經費不夠'}"` : ''}>錄取　${HIRE} 萬銖</button></article>`).join('')}</div></section>`;
}
function bio(d: Desk, p: Person, free: boolean) {
  const trips=p.trips.filter(x=>x.end==='home'), first=trips[0], last=trips.at(-1);
  const partners=d.w.people.filter(x=>x!==p).map(x=>({name:x.name,n:trips.filter(t=>x.trips.some(q=>q.t===t.t&&q.ship===t.ship&&q.end==='home')).length})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);
  const memory=first?`<details><summary>飛行回憶 · ${trips.length} 次平安回家</summary>
  <p>最早留存的返航紀錄是「${esc(first.ship)}」。${last&&last!==first?'最近一次搭的是「'+esc(last.ship)+'」。':''}</p>
  ${partners.slice(0,3).map(x=>`<p>與 ${esc(x.name)} 一同平安返航 ${x.n} 次${x.n>=3?' · 老搭檔':''}</p>`).join('')}
  ${p.retired&&!p.gone?'<p>現在是飛行學校的客座教官。</p>':''}</details>`:'';
  const S = p.saved.map(x => d.w.people.find(q => q.id === x)?.name).filter(Boolean);
  return `<div class="bio"><h2>${esc(p.name)}<small>${p.nation === 'me' ? '穗灣' : NATN[p.nation] ?? ''}・${RANK[rank(p)]}${JOBN[p.job]}</small></h2><p>${PERK[p.job]}</p>${memory}<dl><dt>發射</dt><dd class="num">${p.launches} 次</dd><dt>在太空</dt><dd class="num">${p.days < 1 ? `${(p.days * 24).toFixed(1)} 小時` : `${p.days.toFixed(0)} 天`}</dd><dt>最遠</dt><dd>${p.far ? BODY[p.far]?.name ?? '' : '還沒離開地面'}</dd><dt>去過</dt><dd>${p.worlds.map(b => BODY[b]?.name).filter(Boolean).join('、') || '—'}</dd>${p.moon !== undefined ? `<dt>第一次登月</dt><dd>${day(p.moon)}</dd>` : ''}${S.length ? `<dt>救過</dt><dd>${esc(S.join('、'))}</dd>` : ''}${p.by ? `<dt>被誰救回</dt><dd>${esc(p.by)}</dd>` : ''}</dl>${Object.keys(p.medals).length ? `<p class="mds">${Object.entries(p.medals).map(([k, t]) => `<span title="${day(t)}">${MEDAL2[k] ?? k}</span>`).join('')}</p>` : ''}${p.trips.length ? `<ol>${p.trips.slice(-6).reverse().map(x => `<li><small>${day(x.t)}</small>${esc(x.ship)}${x.far && BODY[x.far] ? `　${BODY[x.far].name}` : ''}${x.end === 'lost' ? '　沒有回來' : ''}</li>`).join('')}</ol>` : '<p class="tip">還沒有出過任務。</p>'}
  ${free ? `<div class="row"><button data-h="train2" data-v="${p.id}" ${p.xp.includes('train') ? 'disabled title="已經受過訓"' : d.funds < TRAIN ? 'disabled title="經費不夠"' : ''}>上一個月的課　${TRAIN} 萬銖</button><button data-h="retire" data-v="${p.id}">退休</button></div>` : ''}</div>`;
}
/** 這件求援現在能怎麼做 */
function plan(c: Case): string[] { if (c.kind === 'power') return ['帶大電池和標準對接口去，接上就能供電', '載工程師靠到 40 公尺內，修好線路', '把人接走，帶回暖汐']; const n = c.who.length, land = BODY[c.body]; return [`接人回家：船上要空 ${n} 個座位（或救援吊艙），可以分兩趟`, c.own ? `送燃料：帶滿的油箱和標準對接口${land.home || c.log.some(l => /軌道/.test(l[1])) ? '' : '，只有在軌道上才接得起來'}` : '靠到 40 公尺內，速度差低於每秒 1 公尺，再按「換船」', '靠自己：有採冰機又停在冰上，就能就地煉油'].slice(0, c.own ? 3 : 2); }
/** 往來過的國家願意幫忙接人 */
function ask(d: Desk, c: Case) { const l = d.w.lifts.find(l => l.case === c.id); if (l) return `<p class="th">${NATN[l.nation]}的船在路上，預計 ${day(l.t1)} 接到</p>`; const N = (Object.keys(NATN) as ('north' | 'iron' | 'sand')[]).filter(n => d.w.ties[n].n > 0); return N.length ? `<div class="row">${N.map(n => `<button data-h="aid" data-v="${c.id}:ask-${n}">請${NATN[n]}去接</button>`).join('')}</div>` : ''; }
export function rescues(d: Desk): string {
  const on = d.w.cases.filter(open), old = d.w.cases.filter(c => !open(c)), nm = (id: string) => d.w.people.find(p => p.id === id)?.name ?? '';
  if (!on.length && !old.length) return '';
  return `<section class="cases"><h3>救援${on.length ? ` <span class="num">${on.length}</span>` : ''}</h3>${on.map(c => `<article class="on"><small>${c.own ? '我們的人' : NATN[c.nation]}・${STATE[c.state]}</small><h2>${esc(c.ship)}</h2><p>${BODY[c.body].name}${c.body === 'home' ? '軌道' : ''}　${esc(c.who.map(nm).join('、'))}</p>${c.until ? `<p class="th">最晚 ${day(c.until)}</p>` : ''}<ul>${plan(c).map(x => `<li>${x}</li>`).join('')}</ul>${c.state === 'found' ? `<div class="row"><button data-h="aid" data-v="${c.id}:yes" class="green">我們去</button><button data-h="aid" data-v="${c.id}:other">轉交給別國</button><button data-h="aid" data-v="${c.id}:no">這次不去</button></div>` : ''}${c.own && c.state !== 'aboard' ? ask(d, c) : ''}</article>`).join('')}${old.length ? `<details><summary>過去的救援（${old.length}）</summary>${old.slice(-12).reverse().map(c => `<p><b>${esc(c.ship)}</b>　${STATE[c.state]}　<small>${day(c.log[c.log.length - 1][0])}</small></p>`).join('')}</details>` : ''}</section>`;
}
export function memorial(d: Desk): string { const L = d.w.people.filter(p => p.gone); return L.length ? `<section class="memo"><h3>紀念</h3><p class="tip">燈會一直亮著。</p>${L.map(p => `<article><i class="lamp"></i><h2>${esc(p.name)}</h2><small>${JOBN[p.job]}</small><p>${esc(p.gone!.ship)}，${day(p.gone!.t)}</p></article>`).join('')}</section>` : ''; }
