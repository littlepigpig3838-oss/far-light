import type { Vessel } from './vessel.ts'; import type { Advice } from './guide.ts';
/** 飛行教練：把建議翻成「現在該按哪個鍵」。只提示，不替玩家動手 */
export interface Tip { keys: { k: string; code: string; n: string; hold?: boolean; /** 油門要停在哪裡 */ to?: number }[]; why: string; /** 機頭離目標幾度；null 表示這時不用轉 */ off: number | null; /** 船身快過熱，收油門最急 */ hot?: boolean }
const WHY: [RegExp, string][] = [
  [/充氣/, '氣球裡的氣體比空氣輕，浮力大過重量就會往上飄。'], [/上升中/, '越高空氣越稀薄，浮力越小，最後會停在某個高度。吊得越輕，停得越高。'], [/到頂|收起氣球/, '下去要靠重力，慢下來要靠降落傘。先準備好傘，再放掉浮力。'],
  [/點火升空/, '空白鍵會啟動下一節。火箭要比重力更有力，才離得開地面。'], [/垂直爬升/, '低空的空氣很濃，先往上離開，再開始轉彎。'], [/往東壓低/, '入軌靠的是橫向速度。往東飛，還能借到星球自轉的力。'], [/換下一節|拋掉/, '空的油箱只是重量，丟掉才飛得快。'], [/整流罩/, '外面幾乎沒有空氣，罩子已經用不到了。'],
  [/關閉引擎|滑行中。/, '最高點夠高了。先滑上去，在那裡加速最省燃料。'], [/地平線方向/, '在最高點橫向加速，會把軌道的另一側抬高，直到繞得過整顆星球。'], [/進入軌道|繞完一圈/, '你一直在往下掉，只是橫向夠快，所以永遠碰不到地面。'], [/減速|逆行點火/, '朝行進的反方向點火，軌道另一側就會降進大氣層。'], [/分離推進節/, '只有返回艙有隔熱盾，其他部分會在大氣裡燒掉。'],
  [/後朝機動標記點火/, '讓機頭先對準標記。時間還沒到，不用急著點火。'], [/朝機動標記加速/, '數字會越來越小，快到零時引導會叫你關引擎。'], [/滑行前往|星際滑行|正在離開|離開|返航途中/, '引擎關著也會一直往前飛，太空裡沒有空氣會讓你慢下來。'], [/後開始減速下降/, '時間到之前先維持軌道。'], [/逆行減速：水平/, '沒有空氣可以煞車，只能靠引擎把橫向速度減掉。'], [/讓腳架接住/, '一直噴火會彈來彈去，還會橫著滑。最後一小段交給腳架。'], [/引力很小/, '在這裡，從幾層樓高掉下來也只像輕輕坐下。再噴火反而會彈起來。'], [/沒有地面/, '這種行星全是氣體，越往下壓力越大。可以從「目標」選它的衛星，或觀測完就回家。'], [/飛不到。/, '燃料不夠時硬點火，只會停在半路。刪掉機動點，或回基地設計一艘油更多的船。'], [/回不到軌道/, '硬要起飛只會摔下來。留在這裡很安全，可以回基地設計一艘油更多的船。'], [/關著引擎往下滑/, '這裡的空氣很薄，但速度夠快時還是推得動船。能不用的燃料就省下來。'], [/等降落的那一面/, '在亮的地方降落，才看得清楚地面。'], [/下降到|輕輕放下/, '跟著百分比調油門，讓船慢慢往下。'], [/出艙走走/, '近處的石頭可以撿，旗子插下去會一直留著。'],
  [/靠泊中/, '輕輕點一下就好，太空裡推一次會一直飄。小點移到圓心，再慢慢往前。'], [/轉向對正/, '兩個對接口要面對面，才吸得住。'], [/靠近中/, '先把相對速度降下來，再一點一點靠過去。'], [/最靠近|會合變軌/, '在太空追人不是直直衝過去，要讓兩條軌道在同一時間碰在一起。'],
  [/隔熱盾|重返/, '用鈍的那一面擋住空氣，熱會留在盾外面。'], [/開傘/, '速度太快時開傘會被扯掉，夠慢再開。'], [/藍色|機動點|點火方向/, '先轉到藍色標記，時間到再點火。'],
];
export function coach(s: Vessel, a: Advice): Tip {
  const T: Tip = { keys: [], why: WHY.find(w => w[0].test(a.text))?.[1] ?? '', off: null, hot: s.hull > 780 && s.v.dot(s.r) > 0 }, K = T.keys; if (s.phase === 'dead') return T; if (a.air) { T.why = a.air.why; T.keys = a.air.keys; return T; }
  if (a.stage || a.drop) K.push({ k: '空白鍵', code: 'Space', n: a.drop ? /準備/.test(a.text) ? '準備投放' : '放出載具' : '啟動下一節' }); if (a.panel !== undefined) { if (/按 O/.test(a.text)) K.push({ k: 'O', code: 'KeyO', n: '做實驗' }); K.push(a.panel && s.phase === 'pad' ? { k: '空白鍵', code: 'Space', n: '氣球充氣' } : { k: 'K', code: 'KeyK', n: a.panel ? '氣球充氣' : '收起氣球' }); } else if (/按 O/.test(a.text) && s.phase === 'fly' && s.alt > 1000 && (s.body.gas || ![...s.feats].some(f => f.startsWith('sci@') && +f.slice(4) >= 1))) K.push({ k: 'O', code: 'KeyO', n: '做實驗' });
  if (a.eva && s.crew) { K.push({ k: 'E', code: 'KeyE', n: '出艙' }); return T; }
  if (a.plan && !s.node) K.push({ k: 'P', code: 'KeyP', n: '算好航線' });
  if (a.gear !== undefined && a.gear !== s.gear && s.aero.insts.some(i => i.def.leg)) K.push({ k: 'G', code: 'KeyG', n: a.gear ? '放下腳架' : '收起腳架' });
  if (a.fine && a.dir) {
    if (s.sas !== 'guide' && s.phase === 'fly') K.push(s.sas === 'off' ? { k: 'T', code: 'KeyT', n: '打開 SAS' } : { k: 'SAS', code: 'guide', n: '點「朝導引標記」' });
    const st = s.body.g < .9 ? 100 : s.radar() < 600 ? 50 : 20, want = a.throttle > (st > 50 ? .005 : 0) ? Math.max(1 / st, Math.round(a.throttle * st) / st) : 0, d = want - s.throttle, pc = `${Math.round(want * 100)}%（現在 ${Math.round(s.throttle * 100)}%）`; if (s.maxThrust() > 0 || s.phase === 'landed') { if (want <= 0 && s.throttle > 0) K.push({ k: 'X', code: 'KeyX', n: '關閉引擎' }); else if (a.throttle > .92 && d > .08) K.push({ k: 'Z', code: 'KeyZ', n: '油門全開' }); else if (Math.abs(d) > (st < 50 ? .11 : Math.max(st > 50 ? .008 : .025, want * .22))) K.push(d > 0 ? { k: 'Shift', code: 'ShiftLeft', n: `油門推到 ${pc}`, hold: true, to: want } : { k: 'Ctrl', code: 'ControlLeft', n: `油門收到 ${pc}`, hold: true, to: want }); }
    return T;
  }
  if (a.trans && s.phase === 'fly' && s.capM && !(a.throttle > 0)) {   // 靠泊：先對正，再輕推姿態噴嘴
    if (s.throttle > 0 && s.maxThrust() > 0) K.push({ k: 'X', code: 'KeyX', n: '關閉引擎' }); if (!s.rcsOn) K.push({ k: 'R', code: 'KeyR', n: '打開姿態噴嘴' }); else if (a.dir && s.sas !== 'guide') K.push(s.sas === 'off' ? { k: 'T', code: 'KeyT', n: '打開 SAS' } : { k: 'SAS', code: 'guide', n: '點「朝導引標記」' });
    const d = a.trans.clone().applyQuaternion(s.q.clone().invert()), ax = ([['L', 'J', '往右推', '往左推', d.x], ['H', 'N', '往前推', '往後推', d.y], ['K', 'I', '往上推', '往下推', d.z]] as const).slice().sort((p, q) => Math.abs(q[4]) - Math.abs(p[4]))[0]; if (Math.abs(ax[4]) > .09) { const k = ax[4] > 0 ? ax[0] : ax[1]; K.push({ k, code: 'Key' + k, n: ax[4] > 0 ? ax[2] : ax[3], hold: true }); } return T;
  }
  const th = a.throttle > .62 ? 1 : a.throttle > .35 ? .5 : a.throttle > 0 ? .25 : 0; const liquid = s.aero.engines.some(e => !e.i.def.solid && (s.lit.has(e.u) || s.phase === 'pad' && s.stages[s.stage]?.includes(e.u))); if (liquid && !s.copter && (s.phase === 'fly' || s.phase === 'pad')) { if (th === 1 && s.throttle < .95) K.push({ k: 'Z', code: 'KeyZ', n: '油門全開' }); else if (!th && s.throttle > 0 && s.maxThrust() > 0) K.push({ k: 'X', code: 'KeyX', n: '關閉引擎' }); else if (th > 0 && th < 1 && s.throttle > th + (T.hot ? .03 : .15)) K.push({ k: 'Ctrl', code: 'ControlLeft', n: th === .5 ? '油門收到一半' : '油門收到四分之一', hold: true }); else if (th > 0 && th < 1 && s.throttle < th - (T.hot ? .22 : .05)) K.push({ k: 'Shift', code: 'ShiftLeft', n: th === .5 ? '油門推到一半' : '油門推到四分之一', hold: true }); }
  if (s.phase !== 'fly' || s.hasLift && !s.aero.engines.length) return T; if (s.copter && s.sas === 'off') K.push({ k: 'T', code: 'KeyT', n: '打開 SAS，機身才穩' });
  if (a.dir && a.rest) return T;
  if (a.dir) {
    if (s.sas === 'off') K.push({ k: 'T', code: 'KeyT', n: '打開 SAS，放手也穩' }); else if (s.sas !== 'hold' && s.sas !== 'guide') K.push({ k: 'SAS', code: 'hold', n: '改成保持方向' });
    const d = a.dir.clone().applyQuaternion(s.q.clone().invert()), lim = s.throttle > 0 ? .07 : .12; T.off = Math.acos(Math.max(-1, Math.min(1, d.y))) * 57.2958; if (s.sas !== 'guide') { if (Math.abs(d.x) > lim || d.y < 0 && Math.abs(d.z) <= lim) K.push(d.x > 0 ? { k: 'D', code: 'KeyD', n: '轉向', hold: true } : { k: 'A', code: 'KeyA', n: '轉向', hold: true }); if (Math.abs(d.z) > lim) K.push(d.z < 0 ? { k: 'W', code: 'KeyW', n: '轉向', hold: true } : { k: 'S', code: 'KeyS', n: '轉向', hold: true }); }
  } else if (!a.plan && a.sas !== 'hold' && a.sas !== 'off' && a.sas !== 'guide' && s.sas !== a.sas) K.push(s.sas === 'off' ? { k: 'T', code: 'KeyT', n: '打開 SAS' } : { k: 'SAS', code: a.sas, n: ({ prograde: '點「順行」', retrograde: '點「逆行」', node: '點「機動點」', guide: '點「朝導引標記」' } as Record<string, string>)[a.sas] ?? '切換 SAS 方向' });
  return T;
}
/** 步驟框的標題要和按鍵講同一件事：該先弄油門或 SAS 時，換成那件事的說法；null 表示照原本的建議 */
export function head(k: Tip['keys'][0] | undefined): [string, string] | null {
  if (!k) return null; const c = k.code;
  if (c === 'KeyZ') return ['把油門推到最大', '油門決定引擎出多少力。力氣要大過船的重量，才會往上。']; if (c === 'KeyX') return ['關閉引擎', '這時不需要推力，把燃料留到後面。'];
  if (c === 'ControlLeft' && k.to !== undefined) return ['把油門收小一點', '按住就好，到了提示的數字會自動停住。'];
  if (c === 'ControlLeft') return ['把油門收小一點', '濃空氣裡飛太快，力氣會浪費在推開空氣。數字到了就放手。']; if (k.to !== undefined) return ['把油門推大一點', '按住就好，到了提示的數字會自動停住。']; if (c === 'ShiftLeft') return ['把油門推大一點', '推力不夠，船會慢下來。數字到了就放手。'];
  if (c === 'KeyP') return ['請電腦算好航線', '電腦會放一個藍色標記，告訴你什麼時候、往哪裡點火。點火還是你來。']; if (c === 'KeyG') return [/放下/.test(k.n) ? '放下腳架' : '收起腳架', /放下/.test(k.n) ? '腳架會吸收落地的力道，也讓船站得穩。' : '離地了，腳架先收好。'];
  if (c === 'KeyT') return ['先打開穩定輔助', 'SAS 會幫你穩住機身，放手也不會繼續轉。']; if (k.k === 'SAS') return ['讓機身自動對準方向', '按導航球左邊亮起來的那個鈕。'];
  return null;
}
/** 好幾件事同時該做時，只挑最急的一件：先油門，再穩定，再點火或分離，最後才是轉向 */
export function one(T: Tip): Tip['keys'] { const K = T.keys, g = (f: (k: Tip['keys'][0]) => boolean) => K.filter(f); for (const f of [(k: Tip['keys'][0]) => /^Key[ZX]$|^ShiftLeft$/.test(k.code) || !!T.hot && k.code === 'ControlLeft', (k: Tip['keys'][0]) => k.code === 'KeyT' || k.k === 'SAS' || k.code === 'KeyR', (k: Tip['keys'][0]) => k.code === 'KeyO' || k.code === 'KeyP' || k.code === 'KeyE' || k.code === 'KeyG', (k: Tip['keys'][0]) => k.code === 'Space' || k.code === 'KeyK', (k: Tip['keys'][0]) => /^Key[WASD]$/.test(k.code)]) { const q = g(f); if (q.length) return /^Key[WASD]$/.test(q[0].code) ? q : [q[0]]; } return K.slice(0, 1); }
