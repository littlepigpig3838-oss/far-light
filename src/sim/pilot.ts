import { Vector3 } from 'three'; import type { Vessel } from './vessel.ts'; import type { Advice } from './guide.ts'; import type { Tip } from './coach.ts'; import { FIELDS, type Field } from './terrain.ts'; import { HOME } from './universe.ts';
/** 飛機的引導：起飛、爬升、轉彎、對準跑道、降落。一次只講一件事，按鍵由玩家自己按 */
const cl = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), D = 57.2958, X = new Vector3(1, 0, 0), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** 起飛速度：重量除以翼面積決定。「海燕」大約 60 m/s */
export function liftOf(s: Vessel) { let A = 0; for (const i of s.aero.insts) if (i.def.fin && !i.def.ctrl) A += i.def.fin; return Math.round(cl(60 * Math.sqrt(s.mass / Math.max(4, A) / LOAD), 48, 95)); }
const LOAD = 134;
/** 這一段航程飛到過多高 */ const topOf = (s: Vessel) => s.legTop >= 0 ? s.legTop : s.maxAlt;
export const destOf = (s: Vessel): Field => FIELDS.find(f => f.id === s.dest) ?? FIELDS[0];
export interface Fix { /** 在跑道座標裡的東向、北向（以跑道中線為 0） */ e: number; n: number; h: number; V: number; ga: number; hd: number; bank: number; /** 現在放手的話，航跡會停在幾度 */ to: number }
export function fix(s: Vessel, F: Field = destOf(s)): Fix {
  const f = s.toFixed(s.r), fu = f.dot(F.up), fh = Math.hypot(f.dot(F.east), f.dot(F.north)), k = fu > .3 * f.length() ? HOME.radius / fu : HOME.radius * Math.atan2(fh, fu) / Math.max(1, fh), /* 在星球另一邊時改走大圓 */ up = s.up(), v = s.airVel(), V = v.length(), E = new Vector3(0, 1, 0).cross(up).normalize(), N = up.clone().cross(E), nose = s.nose(), rt = X.clone().applyQuaternion(s.q);
  const th = Math.asin(cl(nose.dot(up), -1, 1)) * D, z = v.clone().applyQuaternion(s.q.clone().invert()), al = V > 5 ? Math.atan2(-z.z, z.y) * D : 0;
  return { to: th - al / Math.max(.6, s.g), e: f.dot(F.east) * k, n: f.dot(F.north) * k - F.n, h: s.alt - F.ground, V, ga: V > 5 ? Math.asin(cl(v.dot(up) / V, -1, 1)) * D : 0, hd: Math.atan2(nose.dot(N), nose.dot(E)), bank: Math.asin(cl(-rt.dot(up), -1, 1)) * D };
}
/** 上一次提示的方向：開始提示後要修正夠了才停，才不會閃來閃去 */
const was = new WeakMap<Vessel, { y: number; p: number }>();
type Key = Tip['keys'][0];
export function planeAdvise(s: Vessel, goal = s.climb): Advice | null {
  if (!s.plane || !s.body.home || s.alt > 18_000 || s.phase !== 'pad' && s.phase !== 'fly' && !(s.phase === 'landed' && topOf(s) < 60) || !s.fromRun) return null;
  const F = destOf(s), LIFT = liftOf(s), V2 = LIFT + 12; if (s.legTop >= 0 && s.phase === 'fly') s.legTop = Math.max(s.legTop, s.radar());
  const q = fix(s, F), K: Key[] = [], out = (text: string, why: string): Advice => ({ text, dir: null, sas: 'hold', throttle: s.throttle, stage: false, warp: 1, air: { keys: K, why } });
  const M = was.get(s) ?? { y: 0, p: 0 }; was.set(s, M); const hold = (e: number, dead: number, k: 'y' | 'p') => { const g = Math.sign(e); return M[k] = Math.abs(e) > dead * (M[k] === g ? .35 : 1) ? g : 0; };
  const gas = (w: number) => { w = cl(Math.round(w * 10) / 10, 0, 1); const d = w - s.throttle; if (Math.abs(d) < .13 && !(w === 0 && s.throttle > .02)) return; K.push(w >= .95 ? { k: 'Z', code: 'KeyZ', n: '油門全開' } : w <= 0 ? { k: 'X', code: 'KeyX', n: '油門關掉' } : d > 0 ? { k: 'Shift', code: 'ShiftLeft', n: `油門推到 ${w * 100 | 0}%`, hold: true, to: w } : { k: 'Ctrl', code: 'ControlLeft', n: `油門收到 ${w * 100 | 0}%`, hold: true, to: w }); };
  const turn = (to: number, dead = 6) => { const e = wrap(to - q.hd) * D + q.bank * .22; if (hold(e, dead, 'y')) K.push(e < 0 ? { k: 'D', code: 'KeyD', n: '右轉', hold: true } : { k: 'A', code: 'KeyA', n: '左轉', hold: true }); return e; };
  const pitch = (to: number, dead = 2) => { const e = to - q.to * .75 - q.ga * .25; if (hold(e, dead, 'p')) K.push(e > 0 ? { k: 'S', code: 'KeyS', n: '抬機頭', hold: true } : { k: 'W', code: 'KeyW', n: '壓機頭', hold: true }); };
  const gear = (on: boolean) => { if (s.gear !== on) K.push({ k: 'G', code: 'KeyG', n: on ? '放下起落架' : '收起起落架' }); };
  const sas = () => { if (s.sas !== 'hold') K.push(s.sas === 'off' ? { k: 'T', code: 'KeyT', n: '打開 SAS' } : { k: 'SAS', code: 'hold', n: '改成保持方向' }); };
  if (s.phase === 'pad' || !s.ignited) { K.push({ k: '空白鍵', code: 'Space', n: '啟動引擎' }); return { ...out('按空白鍵啟動引擎', '噴射引擎要先轉起來，才推得動飛機。'), stage: true }; }
  const ground = s.phase !== 'fly' || s.airborne < .4, back = topOf(s) > 60;
  if (s.sas !== 'hold') { sas(); return out('打開 SAS，飛機才會自己保持平穩', '打開以後，放手機翼就會自動改平。'); }
  if (ground && back) {
    if (s.throttle > .02) { gas(0); return out('落地了！關掉油門', '先讓速度慢下來。'); }
    if (!s.brakes && q.V > 3) K.push({ k: 'B', code: 'KeyB', n: '煞車' }); return out(s.brakes ? '煞車中，等它停穩' : '按 B 煞車', '跑道有兩公里長，不用急。');
  }
  if (ground) {
    if (s.brakes) { K.push({ k: 'B', code: 'KeyB', n: '放開煞車' }); return out('先放開煞車', '輪子鎖著，跑不出速度。'); }
    if (s.throttle < .95) { gas(1); return out('把油門推到最大', '機翼要有風吹過才有升力，先衝出速度。'); }
    if (q.V < LIFT) return out(`加速中，等速度到 ${LIFT}（現在 ${q.V.toFixed(0)} m/s）`, '歪掉時輕點 A 或 D，就能沿著跑道走直線。');
    K.push({ k: 'S', code: 'KeyS', n: '抬機頭', hold: true }); return out('按住 S，把機頭抬起來', '速度夠了。機頭抬起來，升力就會大過重量。');
  }
  if (!back || topOf(s) < goal) {
    s.app = null; if (s.radar() > 25 && s.gear) { gear(false); return out('收起起落架', '輪子會擋風，收起來飛得比較快。'); }
    if (s.throttle < .85) { gas(1); return out('爬升時油門全開', '往上飛很費力，油門不夠會慢下來。'); }
    if (q.V < LIFT + 4 && q.ga > 3) { pitch(1); return out('速度太慢，按 W 壓低機頭', '太慢會失去升力。先用一點高度換速度。'); }
    if (q.ga < 5) K.push({ k: 'S', code: 'KeyS', n: '抬機頭', hold: true }); else if (q.ga > 19) K.push({ k: 'W', code: 'KeyW', n: '壓機頭', hold: true });
    return out(K.length ? q.ga < 5 ? '按住 S，往上爬' : '爬太陡了，按 W 壓低一點' : `爬升中，放手就會照這個角度飛（${Math.max(0, s.legTop >= 0 ? s.radar() : q.h).toFixed(0)}／${goal} 公尺）`, 'A 和 D 是轉彎：按住會傾斜，放手自動改平。可以試試看。');
  }
  // 回跑道：先飛到跑道延長線上夠遠的地方，再轉向對準
  const d = s.app?.d ?? (q.e < (F.e0 + F.e1) / 2 ? 1 : -1), aim = d > 0 ? F.e0 + 120 : F.e1 - 120, dist = (aim - q.e) * d, head = d > 0 ? 0 : Math.PI, off = q.n * d;   // off > 0：偏在前進方向的左邊
  const away = s.aero.insts.some(i => i.def.pax) ? 9500 : 6500; let inn = s.app?.in ?? false; const err = Math.abs(wrap(head - q.hd)) * D; if (!inn && dist > away) inn = true; if (inn && (dist < 1200 && (Math.abs(off) > 42 + Math.max(0, dist) * .16 || err > 35) || dist < (q.h < 16 ? -1500 : -900) || dist < 2000 && q.h > 110 + dist * .13)) inn = false; s.app = { d, in: inn };
  const far = inn && dist < 150 ? '跑道就在下面' : `跑道還有 ${((inn ? dist : Math.hypot(q.e - aim, q.n)) / 1000).toFixed(1)} 公里`;
  if (!inn) {
    const ge = aim - (away + 1500) * d, to = Math.atan2(-q.n, ge - q.e), e = turn(to, 16), Vt = 105; gas(.35 + (Vt - q.V) * .015); const wantH = 400; pitch(cl((wantH - q.h) * .02, -7, 7), 3.5);
    return out(M.y ? `按住 ${e < 0 ? 'D 右' : 'A 左'}轉，先飛離跑道一段距離` : K.some(k => /^Key[SW]$/.test(k.code)) ? `調整到 400 公尺高（現在 ${q.h.toFixed(0)}）` : '保持平飛，等一下再轉回來對準跑道', '要有一段直線距離，才來得及對準和減速。');
  }
  const low = q.h < (s.throttle < .03 ? 16 : 9) && dist < 700, want = head - cl(Math.atan2(off, 420 + Math.max(0, dist) * .1), -1, 1), e = low ? 0 : turn(want, dist < 2500 ? 3 : dist < 9000 ? 4.5 : 8), Vt = dist > 3500 ? Math.min(200, 90 + Math.max(0, dist - 6000) * .012) : V2, top = Math.max(400, s.legH), slope = cl(Math.max(0, dist) * .06, 0, top), far2 = dist > 9000;
  if (low) { if (s.throttle > .02) { gas(0); return out('快碰地了，關掉油門', '讓飛機自己慢慢沉下去。'); } if (q.ga < (q.h < 4 ? -1.6 : -2.4)) K.push({ k: 'S', code: 'KeyS', n: '輕輕抬機頭', hold: true }); return out(K.length ? '按住 S，把機頭抬起一點' : '保持住，等輪子碰地', '抬一點機頭，落地才會輕。'); }
  if (dist < 5200 && !s.gear) { gear(true); return out('放下起落架', '快到了，先把輪子放好。'); }
  if (dist > 700 && q.h < slope * .5) { K.length = 0; M.p = 0; pitch(3, 1.5); if (!K.length) gas(q.V < 85 ? .7 : .4); return out(K.some(k => k.code === 'KeyS') ? `太低了！先按住 S 拉高。${far}` : `太低了，先保持高度往前飛。${far}`, '離跑道還遠，先不用下降。'); }
  gas(.3 + (Vt - q.V) * .03); pitch(cl(-(slope < top - 1 ? 3.4 : 0) + (slope - q.h) * (dist < 6000 ? .07 : .05), Math.max(-7, -2.2 - q.h * .11), far2 ? 8 : 4), far2 ? 3 : dist < 6000 ? 1.5 : 2);
  return out(M.y ? `${e < 0 ? '按 D 往右' : '按 A 往左'}，對準跑道。${far}` : K.some(k => k.code === 'KeyS') ? `太低了，抬一點機頭。${far}` : K.some(k => k.code === 'KeyW') ? `高了一點，壓低機頭。${far}` : far2 ? `方向正確，照這樣飛。${F.name}${far}` : `對準了，保持下降。${far}`, far2 ? '路還長，可以按 . 加快時間。轉彎慢一點，乘客才坐得舒服。' : '眼睛看著跑道，小小地修正就好，按一下就放開。');
}
