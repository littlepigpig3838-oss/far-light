import { keep } from './free.ts';
import {materialMicro,type SurfaceFamily} from './textures.ts';
// 各廠牌的原創零件模型：src/render/models/<廠牌>.mjs 只管形狀與材質名稱，這裡套上貼圖與廠牌漆色。
import * as T from 'three'; import { MAKERS } from '../sim/makers.ts'; import { PART, type PartDef } from '../sim/parts.ts';
type Make = (t: typeof T, d: PartDef, r0: number, r1: number) => T.Group;
const mods = import.meta.glob('./models/*.mjs', { eager: true }) as Record<string, { parts: Record<string, Make> }>, texs = import.meta.glob('./tex/*.webp', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>;
const lib = new Map<string, Make>(); for (const m of Object.values(mods)) for (const [id, f] of Object.entries(m.parts)) lib.set(id, f);
export const forged = (id: string) => lib.has(id);
/** 新廠商的零件要等模型做好才列出來 */
const LATE = new Set(['yinxing', 'xiaoxing', 'yuansheng', 'fudao', 'shayan', 'shijiang', 'weichen', 'fengling', 'heqiao', 'duniao', 'fuyun', 'fengsui', 'dieshi', 'changlan', 'tingfeng', 'lishan', 'guangbin', 'tiaosheng', 'xinghuo', 'langzhan']);
export const ready = (d: PartDef) => !LATE.has(d.maker!) || lib.has(d.like ?? d.id);
const tex = new Map<string, T.Texture>(); function map(n: string, tile: number, srgb = true) { const k = `${n}|${tile}|${srgb}`, u = texs[`./tex/${n}.webp`]; if (!u) return null; let t = tex.get(k); if (!t) { t = keep(new T.TextureLoader().load(u)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.setScalar(1 / tile); t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; tex.set(k, t); } return t; }
/** 地面貼圖；還沒有檔案時給一個中性灰點，著色器照樣能跑 */
/** 同一張圖只載一次；每個用的人拿到自己的一份設定（重複次數、邊界），底下共用同一張 */
const gs = new Map<string, { t: T.Texture; ok: boolean; wait: T.Texture[] }>();
function sheet(n: string, u: string) { let q = gs.get(n); if (!q) { const e: { t: T.Texture; ok: boolean; wait: T.Texture[] } = q = { t: null!, ok: false, wait: [] }; e.t = new T.TextureLoader().load(u, () => { e.ok = true; for (const x of e.wait.splice(0)) x.needsUpdate = true; }); gs.set(n, e); } const t = q.t.clone(); if (q.ok) t.needsUpdate = true; else { (t as { version: number }).version = 0; q.wait.push(t); } return t; }
export function ground(n: string, srgb = true): T.Texture { const u = texs[`./tex/g_${n}.webp`]; let t: T.Texture; if (u) t = sheet(n, u); else { t = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; } t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; }
/** 複製一份貼圖來改重複次數。圖還在載入時等它好了再送進顯示卡 */
export function copy(t: T.Texture): T.Texture { const q = t.clone(); let n = 0; const go = () => { if (t.image) q.needsUpdate = true; else if (n++ < 600) setTimeout(go, 50); }; if (!t.image) (q as { version: number }).version = 0; go(); return q; }
/** 外星地表材質與岩石 */
export const world = (n: string) => ground2(`w_${n}`); const gt = new Map<string, T.Texture>();
function ground2(n: string) { let t = gt.get(n); if (!t) { const u = texs[`./tex/${n}.webp`]; t = u ? new T.TextureLoader().load(u) : ground('__'); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = T.SRGBColorSpace; gt.set(n, keep(t)); } return t; }
/** 單一網格的岩石零件：幾何加材質名稱 */
export function rock(id: string): { g: T.BufferGeometry; m: string } | null { const f = lib.get(id); if (!f) return null; try { const o = f(T, {} as PartDef, 1, 1); o.updateMatrixWorld(true); let r: { g: T.BufferGeometry; m: string } | null = null; o.traverse(x => { const m = x as T.Mesh; if (m.isMesh && !r) { const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); r = { g, m: (m.material as T.Material).name }; } }); return r; } catch { return null; } }
/** 地面設施：照材質名稱上色 */
export function prop(id: string, spec: Record<string, T.Material>): T.Group | null { const f = lib.get(id); if (!f) return null; try { const g = f(T, {} as PartDef, 1, 1); g.traverse(o => { const m = o as T.Mesh; if (m.isMesh) { m.material = spec[(m.material as T.Material).name] ?? m.material; m.castShadow = m.receiveShadow = true; } }); return g; } catch (e) { console.warn('設施失敗', id, e); return null; } }
/** 植物貼片兩面都用朝上的法線受光，背面才不會全黑 */
export const LEAF = 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;';
export const hasGround = (n: string) => !!texs[`./tex/g_${n}.webp`];
/** 材質名稱 → [底色, 金屬度, 粗糙度, 貼圖, 貼圖一格幾公尺, 凹凸] */
const SPEC: Record<string, [string, number, number, string?, number?, number?]> = {
  cast_alu: ['#b9bbb8', .55, .6, 'brushed', 1.4], bare_alu: ['#b4b8ba', .9, .42, 'brushed', 1], steel: ['#a5a7a8', 1, .32, 'brushed', .8], heat_metal: ['#b9b2a8', .9, .42, 'heat', 3.2], dark_metal: ['#d6d8da', .7, .58, 'cast', 1.1], carbon: ['#25272a', .25, .45],
  foil_gold: ['#cfae6e', .92, .4, 'foil', .7, 1.2], foil_silver: ['#dcdcda', .95, .3, 'foil', .7, 1.2], ablator: ['#ffffff', 0, .95, 'ablator', .8, .8], rubber: ['#8f8f8f', 0, .92, 'rubber', .5, .6], fabric: ['#ffffff', 0, .92, 'fabric', .6, .4], glass: ['#2b4a58', .72, .07], solar: ['#ffffff', .35, .24, 'solar', .5], cable: ['#1c1d1f', 0, .7],
};
/** 新廠牌自己的金屬色 */
const OWN: Record<string, Record<string, string>> = { lingfeng: { heat_metal: '#8d949c', steel: '#9aa6a8' }, yaohe: { solar: '#a79cc8', heat_metal: '#c9c2b4', dark_metal: '#b9b4a6' }, xuansi: { cast_alu: '#8f9396' } };
/** 碳纖維斜繞的絲紋 */
let weaveT: T.CanvasTexture | null = null; function weave() { if (weaveT) return weaveT; const c = document.createElement('canvas'), n = c.width = c.height = 256, x = c.getContext('2d')!; x.fillStyle = '#8b8d90'; x.fillRect(0, 0, n, n); for (const q of [1, -1]) for (let i = -8; i < 16; i++) { const v = 118 + (i * 37 & 63); x.strokeStyle = `rgba(${v},${v + 2},${v + 5},.5)`; x.lineWidth = 9; x.beginPath(); x.moveTo(i * 32, q > 0 ? 0 : n); x.lineTo(i * 32 + n / 2, q > 0 ? n : 0); x.stroke(); x.strokeStyle = 'rgba(30,32,35,.55)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(i * 32 + 16, q > 0 ? 0 : n); x.lineTo(i * 32 + 16 + n / 2, q > 0 ? n : 0); x.stroke(); } weaveT = keep(new T.CanvasTexture(c)); weaveT.wrapS = weaveT.wrapT = T.RepeatWrapping; weaveT.repeat.setScalar(1 / .8); weaveT.anisotropy = 8; weaveT.colorSpace = T.SRGBColorSpace; return weaveT; }
const mats = new Map<string, T.MeshStandardMaterial>();
/** 發光件由外面控制亮度（探照燈） */
export function material(name: string, maker: string, lamp: T.MeshStandardMaterial) {
  if (name === 'light') return lamp; if (maker === 'haiyan' && name === 'dark_metal') name = 'cast_alu'; const paint = name === 'paint_a' || name === 'paint_b', own = OWN[maker]?.[name], k = paint || own ? `${name}|${maker}` : name; let m = mats.get(k); if (m) return m; const M = MAKERS[maker];
  if (paint) { const q = maker === 'lanting' && name === 'paint_a'; m = new T.MeshStandardMaterial({ color: name === 'paint_a' ? new T.Color(M.a).multiplyScalar(.92) : new T.Color(M.b).lerp(new T.Color(0x5a5a58), .22), metalness: .08, roughness: M.rough, map: map(q ? 'quilt' : 'paint', q ? .8 : 1.9) }); m.bumpMap = map(q ? 'quilt' : 'paint', q ? .8 : 1.9, false); m.bumpScale = q ? 2.5 : .8; if (maker === 'xuansi' && name === 'paint_a') { m.color.set('#55585d'); m.map = weave(); m.bumpMap = null; m.metalness = .2; } }
  else { const s = SPEC[name] ?? ['#ff00ff', 0, .5], t = s[3] ? map(s[3], s[4]!) : null; m = new T.MeshStandardMaterial({ color: own ?? s[0], metalness: s[1], roughness: s[2], map: t }); if (s[5] && s[3]) { m.bumpMap = map(s[3], s[4]!, false); m.bumpScale = s[5]; } if (name === 'carbon') { m.color.set('#4a4d52'); m.map = weave(); m.roughness = .38; } if (name === 'glass') { m.emissive.set(0x2c4654); m.emissiveIntensity = .1; m.envMapIntensity = 1.7; } }
  // The color atlas/baked panel seams remain; microstructure adds realistic response to light,
  // not synthetic damage. Existing embossed coatings retain their authored bump map.
  const family:SurfaceFamily|null=paint?(maker==='lanting'?'fiber':'paint'):name==='carbon'||name==='fabric'?'fiber':name==='foil_gold'||name==='foil_silver'?'foil':name==='ablator'?'ceramic':name==='solar'?'solar':name==='rubber'||name==='cable'?'rubber':name==='cast_alu'||name==='dark_metal'?'cast':name==='bare_alu'||name==='steel'||name==='heat_metal'?'metal':null;
  if(family){const d=materialMicro(family,paint?.85:.7);m.roughnessMap=d.rough;if(!m.bumpMap){m.normalMap=d.normal;const n=family==='solar'?.25:family==='metal'?.42:.6;m.normalScale.set(n,n);}}
  m.side = name === 'heat_metal' || name === 'fabric' ? T.DoubleSide : T.FrontSide; mats.set(k, keep(m)); return m;
}
export function forge(d: PartDef, r0: number, r1: number, lamp: T.MeshStandardMaterial): T.Group | null {
  const b = d.like ? PART[d.like] : d, f = lib.get(b.id); if (!f) return null; try { let g = d.k ? f(T, b, b.r0, b.r1) : f(T, d, r0, r1); if (d.k) { const o = new T.Group(); g.scale.setScalar(d.k); o.add(g); g = o; } g.traverse(o => { const m = o as T.Mesh; if (m.isMesh) { const q = m.material as T.MeshStandardMaterial; if (q.name) m.material = material(q.name, d.maker!, lamp); m.castShadow = m.receiveShadow = true; } }); return g; } catch (e) { console.warn('模型失敗', d.id, e); lib.delete(b.id); return null; }
}
