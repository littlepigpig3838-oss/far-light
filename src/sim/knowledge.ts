import { Vector3 } from 'three';
import { BODIES, BODY, HOMEB, SUN, type Body } from './bodies.ts';

/** 去過沒有 */
export type Level = 'orbit' | 'explored';
export const LEVEL_NAME: Record<Level, string> = { orbit: '還沒去過', explored: '已探測' };
const W = 360, H = 180;
/** 一顆天體的測繪圖：飛過哪裡，哪裡才有地形 */
export class Survey {
  mapped = new Uint8Array(W * H); version = 0; private area = 0; private total = 0; private R: number;
  constructor(R: number) { this.R = R; for (let j = 0; j < H; j++) this.total += Math.cos(((j + 0.5) / H - 0.5) * Math.PI) * W; }
  get percent() { return this.area / this.total * 100; }
  /** 測繪：d 是固定座標的方向，回傳新增格數 */
  survey(d: Vector3, alt: number, k = 1) {
    const ang = Math.min(0.17 * k, (Math.acos(this.R / (this.R + Math.max(alt, 60))) * 0.55 + 0.012) * k);
    return this.stamp(d, ang);
  }
  stamp(d: Vector3, ang: number) {
    const lat = Math.asin(Math.max(-1, Math.min(1, d.y))), lon = Math.atan2(-d.z, d.x), cosA = Math.cos(ang); let n = 0;
    const j0 = Math.max(0, Math.floor((lat - ang) / Math.PI * H + H / 2)), j1 = Math.min(H - 1, Math.floor((lat + ang) / Math.PI * H + H / 2));
    for (let j = j0; j <= j1; j++) {
      const la = ((j + 0.5) / H - 0.5) * Math.PI, c = Math.cos(la), q = (cosA - Math.sin(la) * d.y) / Math.max(1e-9, c * Math.cos(lat)), span = q <= -1 ? W / 2 : q >= 1 ? 1 : Math.min(W / 2, Math.ceil(Math.acos(q) / (2 * Math.PI) * W) + 1);   // 這一圈緯線看得到多寬；靠近極點時會看到整圈
      const ic = Math.floor((lon / (2 * Math.PI) + 0.5) * W);
      for (let k = -span; k < span; k++) {
        const i = ((ic + k) % W + W) % W, lo = ((i + 0.5) / W - 0.5) * 2 * Math.PI;
        if (this.mapped[j * W + i] || Math.sin(la) * d.y + c * Math.cos(lat) * Math.cos(lo - lon) < cosA) continue;
        this.mapped[j * W + i] = 1; this.area += c; n++;
      }
    }
    if (n) this.version++; return n;
  }
  /** 這個方向拍過了嗎 */ has(d: Vector3) { const j = Math.min(H - 1, Math.floor((Math.asin(Math.max(-1, Math.min(1, d.y))) / Math.PI + .5) * H)), i = Math.min(W - 1, Math.floor((Math.atan2(-d.z, d.x) / (2 * Math.PI) + .5) * W)); return !!this.mapped[j * W + i]; }
  pack() { let s = '', run = 0, cur = 0; for (const v of this.mapped) { if (v === cur) run++; else { s += run.toString(36) + ','; cur = v; run = 1; } } return s + run.toString(36); }
  unpack(m: string) {
    let i = 0, cur = 0; this.area = 0; this.mapped.fill(0); for (const p of m.split(',')) { const n = parseInt(p, 36); this.mapped.fill(cur, i, i + n); i += n; cur ^= 1; }
    for (let j = 0; j < H; j++) for (let k = 0; k < W; k++) if (this.mapped[j * W + k]) this.area += Math.cos(((j + 0.5) / H - 0.5) * Math.PI);
    this.version++;
  }
}
export type Evidence='flyby'|'orbited'|'surveyed'|'landed';
const evidenceBits:Record<Evidence,number>={flyby:1,orbited:2,surveyed:4,landed:8};
const DEF: Record<string, string> = Object.fromEntries(BODIES.map(b => [b.id, b.name]));
export class Knowledge {
  level: Record<string, Level> = { sun: 'explored', home: 'explored', near: 'orbit' };   // 近月肉眼可見，古人早已算出軌道
  evidence:Record<string,number>={};
  record(id:string,kind:Evidence){if(Object.hasOwn(BODY,id))this.evidence[id]=(this.evidence[id]??0)|evidenceBits[kind];}
  report(id:string){const v=this.evidence[id]??0;return ['軌道觀測',...(v&1?['已飛掠']:[]),...(v&2?['已繞行']:[]),...(v&4?['已測量']:[]),...(v&8?['已登陸']:[])].join(' · ');}
  names: Record<string, string> = {}; /** 宇宙時間：下次發射從這裡接著走 */ t = 0;
  static readonly W = W; static readonly H = H; private maps: Record<string, Survey> = {};
  constructor() { this.of('near').stamp(new Vector3(-1, 0, 0), 1.25); for (const b of BODIES) b.name = DEF[b.id]; }        // 朝著母星的那一面，從地上就看得到；背面沒有人見過
  of(id: string) { return this.maps[id] ??= new Survey(BODY[id].radius); }
  get home() { return this.of('home'); } get near() { return this.of('near'); }
  /** 星圖唯一可用的天體來源 */
  bodies(): { body: Body; level: Level }[] { return BODIES.filter(b => b !== SUN && b !== HOMEB).map(body => ({ body, level: this.lv(body.id) })); }
  /** 每顆星球一開始就在星圖上、都能去；親自到過才算「已探測」 */ lv(id: string): Level { return this.level[id] === 'explored' ? 'explored' : 'orbit'; }
  known(id: string) { return id in BODY; }
  name(id: string, n: string) { n = n.replace(/[<>&"]/g, '').trim().slice(0, 8); if (!n) return; this.names[id] = n; BODY[id].name = n; }
  private up(id: string, l: Level): Level | '' { if (this.lv(id) === l) return ''; this.level[id] = l; return l; }
  /** 自由模式：所有天體一開始就能看、能去；地表仍要自己測繪 */ open = false; unlock() { this.open = true; for (const b of BODIES) this.level[b.id] = 'explored'; }
  explore(id: string) { this.record(id,'flyby');return this.up(id, 'explored'); }
  get percent() { return this.home.percent; }
  survey(d: Vector3, alt: number, id = 'home', k = 1) { return this.of(id).survey(d, alt, k); }
  stamp(d: Vector3, ang: number) { return this.home.stamp(d, ang); }
  save() { return JSON.stringify({ evidence:this.evidence,level: this.level, names: this.names, t: this.t, map: this.home.pack(), near: this.near.pack(), maps: Object.fromEntries(Object.entries(this.maps).filter(([k, m]) => k !== 'home' && k !== 'near' && m.percent > 0).map(([k, m]) => [k, m.pack()])) }); }
  /** 倒回存檔時，先把後來多出來的觀測和測繪清掉 */ rewind(j: string) { for (const b of BODIES) delete this.level[b.id]; for (const m of Object.values(this.maps)) m.unpack(String(W * H)); for (const b of BODIES) b.name = DEF[b.id]; this.names = {}; this.evidence={}; this.load(j); if (this.open) this.unlock(); }
  load(j: string) { const o = JSON.parse(j); this.level = { ...this.level, ...o.level }; this.evidence={}; for(const b of BODIES){const v=o.evidence?.[b.id];if(Number.isInteger(v)&&v>=0&&v<=15)this.evidence[b.id]=v;else if(!this.open&&o.level?.[b.id]==='explored'&&b!==SUN&&b!==HOMEB)this.record(b.id,'flyby');} this.t = o.t ?? 0; for (const [k, n] of Object.entries(o.names ?? {})) if (BODY[k]) this.name(k, n as string); this.home.unpack(o.map); if (o.near) this.near.unpack(o.near); for (const [k, m] of Object.entries(o.maps ?? {})) if (BODY[k]) this.of(k).unpack(m as string); }
}
