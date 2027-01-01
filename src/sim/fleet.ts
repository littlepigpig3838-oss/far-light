import { Quaternion, Vector3 } from 'three'; import { BODY, BODIES, HOMEB, type Body } from './bodies.ts'; import { Vessel } from './vessel.ts'; import { fit, type Design } from './design.ts';
/** 存成 JSON：向量、集合、天體都加標記 */
export function enc(v: unknown): unknown {
  if (v instanceof Vector3) return { $v: v.toArray() }; if (v instanceof Quaternion) return { $q: v.toArray() }; if (v instanceof Map) return { $m: [...v].map(([a, b]) => [a, enc(b)]) }; if (v instanceof Set) return { $s: [...v] }; if (BODIES.includes(v as Body)) return { $b: (v as Body).id };
  if (typeof v === 'number') return Number.isFinite(v) ? v : { $n: String(v) }; if (Array.isArray(v)) return v.map(enc); if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])); return v;
}
export function dec(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(dec); if (!v || typeof v !== 'object') return v; const o = v as Record<string, unknown>; if (o.$v) return new Vector3(...o.$v as [number, number, number]); if (o.$q) return new Quaternion(...o.$q as [number, number, number, number]); if (o.$m) return new Map((o.$m as [unknown, unknown][]).map(([a, b]) => [a, dec(b)])); if (o.$s) return new Set(o.$s as unknown[]); if (o.$b) return BODY[o.$b as string] ?? HOMEB; if (o.$n) return Number(o.$n); return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, dec(x)]));
}
export interface Saved { name: string; craft: Design; o: unknown }
export const pack = (name: string, craft: Design, v: Vessel): Saved => ({ name, craft, o: enc(v.snap()) });
export function unpack(q: Saved): Vessel { const v = new Vessel(fit(q.craft)); v.restore(dec(q.o) as Record<string, unknown>); return v; }
/** 飛行結束後值得留下來的載具：在軌道上，或停在別的天體、或是停在母星的車子 */
export const keeps = (v: Vessel) => v.phase === 'fly' ? v.alt > v.body.railAlt && v.orbit.pe - v.body.radius > v.body.railAlt : (v.phase === 'landed' || v.phase === 'splashed' && !v.body.home) && (!v.body.home || v.wheels > 1 && !v.aero.engines.length);
/** 給分離出去的載具取個看得懂的名字 */
export const kindOf = (v: Vessel) => v.crew && v.larder() ? '太空站' : v.wheels > 1 && !v.aero.engines.length ? '探測車' : v.recover || v.aero.insts.some(i => (i.def.like ?? i.def.id) === 'core') ? '推進節' : v.aero.insts.some(i => i.def.leg) ? '登陸器' : v.crew ? '飛船' : '衛星';
