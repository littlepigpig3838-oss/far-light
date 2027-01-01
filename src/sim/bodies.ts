import { Vector3 } from 'three';
import { ATMO, HOME, MOONS, SUN_ELEV0, SUN_SOUTH, density, moonPos, pressureRatio } from './universe.ts';
import { SITE, height } from './terrain.ts';
import { moonHeight } from './moon.ts'; import { noise } from './noise.ts';
import { LAVA, emberHeight, farHeight, glowHeight, combHeight, glassHeight, hoarHeight, iceHeight, lampHeight, mistHeight, mossHeight, plumeHeight, saltHeight, rustHeight, skipHeight, veilHeight, herdHeight, duskHeight, tideHeight, reefHeight } from './worlds.ts';
/** 大氣：頂端高度、密度與氣壓（母星海平面為 1） */
export interface Atm { top: number; rho(h: number): number; p(h: number): number }
/** 可以飛過去的天體。座標軸都不旋轉，只有原點跟著天體走 */
export interface Body { /** 音速 */ sound?: number; /** 岩漿湖面高度 */ lava?: number; id: string; name: string; radius: number; mu: number; spin: number; phase: number; /** 是不是母星 */ home: boolean; atm: Atm | null; sea: boolean; /** 沒有地表的巨行星或恆星 */ gas: boolean; soi: number; g: number; ap: string; pe: string; railAlt: number; low: number; parent: Body | null; kids: Body[]; /** 軌道半徑與角速度（繞 parent） */ a: number; n: number;
  height(d: Vector3, fine?: number): number; /** 相對 parent 的位置、速度 */ rel(t: number, out: Vector3): Vector3; relV(t: number, out: Vector3): Vector3; /** 相對母星的位置、速度 */ pos(t: number, out: Vector3): Vector3; vel(t: number, out: Vector3): Vector3 }
const zero = (_t: number, o: Vector3) => o.set(0, 0, 0), T = new Vector3();
/** t=0 時太陽的方向：發射場是清晨 */
export const SUN0 = (() => { const el = SUN_ELEV0 * Math.PI / 180; return SITE.up.clone().multiplyScalar(Math.sin(el)).addScaledVector(SITE.east, Math.cos(el) * .8).addScaledVector(SITE.north, -SUN_SOUTH).normalize(); })();
/** 行星都在這個平面上繞太陽，法線接近北方 */
export const ECL = new Vector3(0, 1, 0).addScaledVector(SUN0, -SUN0.y).normalize();
const SUN_MU = 1e18, U0 = SUN0.clone().negate(), W0 = ECL.clone().cross(U0);
const base = (x: Partial<Body> & { id: string; radius: number; mu: number }): Body => { const b = { name: '', spin: 0, phase: 0, home: false, atm: null, sea: false, gas: false, soi: Infinity, g: x.mu / x.radius ** 2, ap: '遠點', pe: '近點', railAlt: 9000, low: 9000, parent: null, kids: [], a: 0, n: 0, height: () => 0, rel: zero, relV: zero, pos: zero, vel: zero, ...x } as Body; if (b.atm) { b.railAlt = b.atm.top; b.low = b.atm.top + 1000; } return b; };
export const SUN = base({ id: 'sun', name: '晨爐', radius: 2.4e8, mu: SUN_MU, gas: true, railAlt: 6e8, low: 6e8, ap: '遠日點', pe: '近日點' });
/** 繞太陽：半徑 a、t=0 時領先母星多少角度、軌道傾角 */
const planet = (b: Body, a: number, lead: number, incl = 0) => {
  const n = Math.sqrt(SUN_MU / a ** 3), ax = U0.clone().multiplyScalar(Math.cos(lead * 1.7)).addScaledVector(W0, Math.sin(lead * 1.7)), rot = (v: Vector3) => v.applyAxisAngle(ax, incl); b.parent = SUN; b.a = a; b.n = n; b.soi = a * (b.mu / SUN_MU) ** .4; SUN.kids.push(b);
  b.rel = (t, o) => { const c = lead + n * t; o.copy(U0).multiplyScalar(Math.cos(c) * a).addScaledVector(W0, Math.sin(c) * a); return incl ? rot(o) : o; }; b.relV = (t, o) => { const c = lead + n * t; o.copy(U0).multiplyScalar(-Math.sin(c) * a * n).addScaledVector(W0, Math.cos(c) * a * n); return incl ? rot(o) : o; };
  if (!b.home) { b.pos = (t, o) => { b.rel(t, o); return o.sub(HOMEB.rel(t, T)); }; b.vel = (t, o) => { b.relV(t, o); return o.sub(HOMEB.relV(t, T)); }; } return b;
};
/** 衛星：和近月同一種寫法，潮汐鎖定 */
const moon = (b: Body, P: Body, a: number, phase: number, incl: number) => {
  const n = Math.sqrt(P.mu / a ** 3), m = { a, phase, incl } as (typeof MOONS)[0]; b.parent = P; b.a = a; b.n = n; b.spin = n; b.phase = phase; b.soi = a * (b.mu / P.mu) ** .4; P.kids.push(b);
  b.rel = (t, o) => { moonPos(m, t, o, P.mu); return o; }; b.relV = (t, o) => { const th = phase + n * t, c = -Math.cos(th) * a * n; return o.set(-Math.sin(th) * a * n, c * Math.sin(incl), c * Math.cos(incl)); };
  const q = new Vector3(); b.pos = (t, o) => { P.pos(t, o); return o.add(b.rel(t, q)); }; b.vel = (t, o) => { P.vel(t, o); return o.add(b.relV(t, q)); }; return b;
};
const expo = (top: number, rho0: number, p0: number, H: number): Atm => { const f = (h: number) => h >= top ? 0 : Math.exp(-Math.max(0, h) / H) * Math.min(1, (top - h) / (top * .06)); return { top, rho: h => rho0 * f(h), p: h => p0 * f(h) }; };
export const HOMEB = base({ id: 'home', name: '暖汐', radius: HOME.radius, mu: HOME.mu, spin: HOME.spin, home: true, sea: true, atm: { top: ATMO.top, rho: density, p: pressureRatio }, ap: '遠地點', pe: '近地點', height }); HOMEB.low = ATMO.top + 1500; planet(HOMEB, 1.2e10, 0);
SUN.pos = (t, o) => HOMEB.rel(t, o).negate(); SUN.vel = (t, o) => HOMEB.relV(t, o).negate();
const M = MOONS[0]; export const NEAR = moon(base({ id: M.id, name: M.name, radius: M.radius, mu: M.mu, ap: '遠月點', pe: '近月點', height: moonHeight }), HOMEB, M.a, M.phase, M.incl); NEAR.g = 1.63;
export const FAR = moon(base({ id: 'hidden-1', name: '遠月', radius: MOONS[1].radius, mu: MOONS[1].mu, height: farHeight, railAlt: 12_000, low: 12_000 }), HOMEB, MOONS[1].a, MOONS[1].phase, MOONS[1].incl);
export const RUST = planet(base({ id: 'rust', name: '赭原', sound: 245, radius: 320_000, mu: 2.94 * 320_000 ** 2, spin: 2 * Math.PI / 58_000, atm: expo(48_000, .11, .075, 7600), height: rustHeight }), 1.85e10, 1.05, .012);
export const MIST = planet(base({ id: 'mist', name: '霧海', sound: 345, radius: 560_000, mu: 8 * 560_000 ** 2, spin: -2 * Math.PI / 130_000, atm: expo(88_000, 5.4, 4.2, 9200), sea: true, height: mistHeight }), 8.2e9, 2.4, .02);
export const RING = planet(base({ id: 'ring', name: '環冠', sound: 850, radius: 4_200_000, mu: 7.5 * 4_200_000 ** 2, spin: 2 * Math.PI / 32_000, atm: expo(260_000, 22, 18, 24_000), gas: true }), 4.6e10, 4.3, .015);
export const RIME = moon(base({ id: 'rime', name: '霜月', radius: 260_000, mu: 1.2 * 260_000 ** 2, height: iceHeight }), RING, 4.2e7, .8, .03);
export const EMBER = planet(base({ id: 'ember', name: '燼石', radius: 240_000, mu: 3.3 * 240_000 ** 2, spin: 2 * Math.PI / 400_000, height: emberHeight }), 4.6e9, 5.2, .05);
export const SKIP = moon(base({ id: 'skip', name: '跳石', radius: 14_000, mu: .07 * 14_000 ** 2, height: skipHeight, railAlt: 6000, low: 7000 }), RUST, 3.4e6, 2.2, .02);
export const GLOW = moon(base({ id: 'glow', name: '硫燈', lava: LAVA, radius: 200_000, mu: 1.7 * 200_000 ** 2, height: glowHeight }), RING, 1.9e7, 3.4, .01);
export const VEIL = moon(base({ id: 'veil', name: '紗月', sound: 195, radius: 340_000, mu: 1.9 * 340_000 ** 2, atm: expo(96_000, 3.4, 1.5, 13_000), sea: true, height: veilHeight }), RING, 9.5e7, 5.6, .02);
export const DEEP = planet(base({ id: 'deep', name: '靛淵', sound: 760, radius: 2_400_000, mu: 8.2 * 2_400_000 ** 2, spin: 2 * Math.PI / 46_000, atm: expo(210_000, 18, 14, 20_000), gas: true }), 8.8e10, 1.9, .01);
export const HOAR = moon(base({ id: 'hoar', name: '寒鐸', radius: 150_000, mu: .85 * 150_000 ** 2, height: hoarHeight }), DEEP, 2.8e7, 1.1, .35);
export const LAMP = planet(base({ id: 'lamp', name: '遠燈', radius: 180_000, mu: .95 * 180_000 ** 2, spin: 2 * Math.PI / 90_000, height: lampHeight }), 1.35e11, 3.1, .15);
export const SALT = planet(base({ id: 'salt', name: '鹽鏡', radius: 170_000, mu: 1.05 * 170_000 ** 2, spin: 2 * Math.PI / 33_000, height: saltHeight }), 2.9e10, 5.5, .09);
export const PLUME = planet(base({ id: 'plume', name: '白羽', radius: 9000, mu: .05 * 9000 ** 2, spin: 2 * Math.PI / 41_000, height: plumeHeight, railAlt: 5500, low: 6500 }), 1.005e10, 3.9, .12);
export const COMB = moon(base({ id: 'comb', name: '蜂月', radius: 45_000, mu: .28 * 45_000 ** 2, height: combHeight, railAlt: 11_000, low: 12_000 }), MIST, 1.5e7, 4.4, .16);
export const GLASS = moon(base({ id: 'glass', name: '夜璃', radius: 110_000, mu: .7 * 110_000 ** 2, height: glassHeight }), DEEP, 1.25e7, 5.1, .03);
export const MOSS = moon(base({ id: 'moss', name: '絨月', sound: 270, radius: 230_000, mu: 2.1 * 230_000 ** 2, atm: expo(52_000, .7, .5, 7800), sea: true, height: mossHeight }), RING, 1.75e8, 2.6, .05);
export const HERD = moon(base({ id: 'herd', name: '牧石', radius: 42_000, mu: .32 * 42_000 ** 2, height: herdHeight, railAlt: 9000, low: 10_000 }), RING, 1.13e7, 1.9, .16);
export const DUSK = moon(base({ id: 'dusk', name: '陰晴', radius: 180_000, mu: 1.15 * 180_000 ** 2, height: duskHeight, railAlt: 13_000, low: 13_000 }), RING, 3.3e8, 4.7, .44);
export const TIDE = moon(base({ id: 'tide', name: '潮痕', radius: 95_000, mu: .8 * 95_000 ** 2, height: tideHeight }), DEEP, 6.8e6, 2.9, .05);
export const REEF = moon(base({ id: 'reef', name: '紅珊', radius: 210_000, mu: 1.45 * 210_000 ** 2, height: reefHeight }), DEEP, 7.6e7, .4, .24);
/** 環的內外半徑（公尺），在巨行星的赤道面上 */ export const RINGS = [5.6e6, 9.8e6];
export const BODIES = [SUN, HOMEB, NEAR, FAR, EMBER, MIST, RUST, SKIP, RING, GLOW, RIME, VEIL, DEEP, HOAR, LAMP, SALT, PLUME, COMB, GLASS, MOSS, HERD, DUSK, TIDE, REEF], BODY: Record<string, Body> = Object.fromEntries(BODIES.map(b => [b.id, b]));
/** 走在上面才感覺得到的小丘與淺溝：有的地方平、有的地方皺 */
for (const b of BODIES) if (!b.gas && !b.home && b !== NEAR) { const h0 = b.height, R = b.radius; b.height = (d, f = 99) => { const y = h0(d, f); if (f < 8 || b.sea && y < 4 || b.lava !== undefined && y < b.lava + 60) return y; const u = R / 2600, m = Math.min(1, Math.max(0, (noise(d.x * u + 3, d.y * u, d.z * u - 7) + .15) * 2)), p = R / 110, q = R / 28; return y + (noise(d.x * p, d.y * p + 5, d.z * p) * (1 + 4.2 * m) + noise(d.x * q, d.y * q, d.z * q + 9) * (.15 + .85 * m)) * (b.sea ? Math.min(1, (y - 4) / 20) : 1); }; }
/** 太陽風停下來的地方：越過它就算離開太陽系 */ export const EDGE = 1.5e11;
/** 地表上的東方；正好在南北極時沒有東西，隨便挑一個水平方向 */
export const eastOf = (d: Vector3) => { const e = new Vector3(0, 1, 0).cross(d); return e.lengthSq() < 1e-14 ? new Vector3(1, 0, 0) : e.normalize(); };
/** 太陽在哪個方向 */
export const sunFrom = (b: Body, r: Vector3, t: number, out: Vector3) => SUN.pos(t, out).sub(b.pos(t, new Vector3())).sub(r).normalize();
/** 發射場每天同一個時刻：太陽日比自轉稍長一點 */
export const DAY = 2 * Math.PI / (HOME.spin - HOMEB.n);
/** 海上回收船的甲板：d 是地表方向，甲板高 5 m、半徑 26 m */
export const DECK = { r: 26, h: 5 }; export const decks: { d: Vector3 }[] = [];
export function deckAt(d: Vector3): number | null { for (const k of decks) if (k.d.distanceToSquared(d) < (DECK.r / HOME.radius) ** 2) return DECK.h; return null; }
/** 海平面以上算海面；沒有海的天體就是地形本身 */
export const floor = (b: Body, d: Vector3, fine?: number) => b.sea ? Math.max(0, b.height(d, fine)) : b.height(d, fine);
