import type { Inst } from './design.ts';
/** 組裝時的任務檢查：這艘船帶齊東西了嗎。只看零件與重量，飛不飛得到要靠玩家自己試 */
export interface Pack { text: string; ok: boolean }
type Ship = { insts: Inst[]; mass: number };
type Rule = [string | ((s: Ship) => string), (s: Ship) => boolean];
const any = (s: Ship, f: (d: Inst['def']) => unknown) => s.insts.some(i => !!f(i.def)), count = (s: Ship, f: (d: Inst['def']) => unknown) => s.insts.filter(i => !!f(i.def)).length;
/** 分離後能自己運作的小載具：每一個有指揮核心的分離段算一台，扣掉母船。對稱裝的每一份都是一台 */
const headOf = (i: Inst) => { let q = i; while (q.parent && q.parent.group === i.group) q = q.parent; return q.k; };
export const kids = (s: Ship) => Math.max(0, new Set(s.insts.filter(i => i.def.command).map(headOf)).size - 1);
const SCI: Rule = ['科學儀器', s => any(s, d => d.sci)], CHUTE: Rule = ['降落傘', s => any(s, d => d.chute)], CAM: Rule = ['相機', s => any(s, d => d.cam)], CREW: Rule = ['載人艙', s => any(s, d => d.crew)], GOO: Rule = ['苔蘚瓶', s => any(s, d => d.sci === 'goo')], GAS: Rule = ['高空氣球', s => any(s, d => d.lift)],
  ROCKET: Rule = ['火箭引擎', s => any(s, d => d.engine && !d.engine.jet && !d.engine.rotor)], WHEEL: Rule = [s => `輪子 ${Math.min(3, count(s, d => d.roll && !d.roll.air))}／3`, s => count(s, d => d.roll && !d.roll.air) >= 3], FEET: Rule = ['著陸腳架或輪子', s => any(s, d => d.leg || d.roll)],
  JET: Rule = ['噴射引擎', s => any(s, d => d.engine?.jet)], GEAR: Rule = ['飛機起落架', s => any(s, d => d.roll?.air)], carry = (n: number): Rule => [s => `可獨立運作的載具 ${Math.min(n, kids(s))}／${n}`, s => kids(s) >= n];
const SEAT = (n: number): Rule => [s => n > 1 ? `旅客座位 ${s.insts.reduce((a, i) => a + (i.def.pax ?? 0), 0)}／${n}` : '旅客座位', s => s.insts.reduce((a, i) => a + (i.def.pax ?? 0), 0) >= n];
const RULE: Record<string, Rule[]> = {
  'a-ground': [SCI], 'a-lift': [GAS], 'a-read': [SCI], 'a-home': [SCI, CHUTE], 'a-diet': [GAS], 'b-fire': [ROCKET], 'b-back': [ROCKET, CHUTE], 'b-sound': [ROCKET], 'b-ten': [SCI], 'b-moss': [GOO, CHUTE], 'b-photo': [CAM, CHUTE], 'c-plane': [JET, GEAR],
  'pax-one': [SEAT(1), JET, GEAR], 'pax-cape': [SEAT(1), JET, GEAR], 'pax-round': [SEAT(1), JET, GEAR], 'pax-many': [SEAT(50), JET, GEAR], 'pax-isle': [SEAT(1), JET, GEAR], tour: [SEAT(1), ROCKET, CHUTE],
  three: [carry(3)], six: [carry(6)], stack: [carry(4)], solid: [['固態火箭', s => any(s, d => d.solid && d.engine)], ['沒有其他引擎', s => !any(s, d => d.engine && !d.solid)]], tiny: [[s => `全船不到 8 噸（現在 ${(s.mass / 1000).toFixed(1)}）`, s => s.mass < 8000]],
  soft: [ROCKET, FEET], drive: [WHEEL], moonDrive: [WHEEL], heavy: [ROCKET], home1: [['推進節電腦', s => s.insts.some(i => (i.def.like ?? i.def.id) === 'core')], ['著陸腳架', s => any(s, d => d.leg)]], high: [JET, GEAR], moss: [GOO, CHUTE], crane: [['吊索絞盤', s => any(s, d => d.rope)]], drone: [['電動旋翼', s => any(s, d => d.engine?.rotor)]],
  float: [GAS, SCI], escape: [['逃生塔', s => any(s, d => d.esc)], CREW, CHUTE], listen: [['聲音桅杆', s => any(s, d => d.sci === 'mic')], FEET], tidy: [['電動力纜', s => any(s, d => d.tether)]], hop: [['彈跳腿', s => any(s, d => d.hop)]], lantern: [['回聲燈', s => any(s, d => d.beat)], FEET], sunny: [['日光引擎', s => any(s, d => d.engine?.helio)]],
  skip: [FEET], salt: [SCI, FEET], plume: [SCI], comb: [SCI, FEET], glass: [CAM, FEET], velvet: [CREW, FEET], under: [SCI, FEET], wall: [CREW, FEET], half: [CAM, FEET], coral: [FEET], grand: [FEET], drift: [['不載人', s => !any(s, d => d.crew)]],
};
/** 缺的東西要找哪些零件。照清單上的字查 */
const WANT: [string, (d: Inst['def']) => unknown][] = [['科學儀器', d => d.sci], ['降落傘', d => d.chute], ['相機', d => d.cam], ['載人艙', d => d.crew], ['苔蘚瓶', d => d.sci === 'goo'], ['高空氣球', d => d.lift], ['火箭引擎', d => d.engine && !d.engine.jet && !d.engine.rotor], ['輪子', d => d.roll && !d.roll.air], ['著陸腳架或輪子', d => d.leg || d.roll && !d.roll.air], ['著陸腳架', d => d.leg], ['噴射引擎', d => d.engine?.jet], ['飛機起落架', d => d.roll?.air], ['可獨立運作的載具', d => d.command && !d.crew], ['旅客座位', d => d.pax], ['固態火箭', d => d.solid && d.engine], ['推進節電腦', d => (d.like ?? d.id) === 'core'], ['吊索絞盤', d => d.rope], ['電動旋翼', d => d.engine?.rotor], ['逃生塔', d => d.esc], ['聲音桅杆', d => d.sci === 'mic'], ['電動力纜', d => d.tether], ['彈跳腿', d => d.hop], ['回聲燈', d => d.beat], ['日光引擎', d => d.engine?.helio]];
export const wantOf = (text: string) => WANT.find(w => text.startsWith(w[0])) ?? null;
export const packOf = (k: string, s: Ship): Pack[] => (RULE[k] ?? []).map(([t, f]) => ({ text: typeof t === 'string' ? t : t(s), ok: f(s) }));
