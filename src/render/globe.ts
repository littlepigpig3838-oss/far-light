import { keep } from './free.ts';
import * as T from 'three';
import { type Body, BODY } from '../sim/bodies.ts'; import { Rows } from '../sim/tiles.ts'; import { able, rows } from './jobs.ts'; import { world } from './forge.ts';
/** 每顆天體一張經緯度地圖，分幀畫好。天空裡遠看的星球和星圖共用 */
export class Atlas {
  readonly W: number; readonly H: number; tex: T.Texture; private px: Uint8Array<ArrayBuffer> | null = null; private row = 0; private sent = 0; private own: Rows | null = null;
  constructor(readonly b: Body) { this.W = b.radius < 1e5 ? 512 : 1024; this.H = this.W / 2; if (b.gas) { this.tex = world('bands'); this.row = this.H; return; } this.px = new Uint8Array(this.W * this.H * 4); const t = this.tex = new T.DataTexture(this.px, this.W, this.H); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.magFilter = t.minFilter = T.LinearFilter; t.anisotropy = 8; }
  get done() { return this.row >= this.H; } get part() { return this.row / this.H; }
  private updateTexture(){if(this.done){this.tex.generateMipmaps=true;this.tex.minFilter=T.LinearMipmapLinearFilter;}this.tex.needsUpdate=true;}
  bake(ms: number) {
    if (this.done) return false; const { W, H } = this, px = this.px!;
    // 背景畫：平常一次幾列，等著要看的時候（過場的黑幕）一次多送一些
    if (able()) { const most = ms > 50 ? 128 : 12, n = ms > 50 ? 16 : 12; while (this.sent < H && this.sent - this.row < most) { const a = this.sent, b = this.sent = Math.min(H, a + n); rows(this.b.id, W, H, a, b, d => { px.set(d, a * W * 4); this.row = b; this.updateTexture(); }); } return true; }
    this.own ??= new Rows(this.b.id, W, H, px); const t0 = performance.now(); while (this.row < H && performance.now() - t0 < ms) this.own.row(this.row++);
    this.updateTexture(); return true;
  }
}
const all = new Map<string, Atlas>();
export const atlas = (id: string) => { let a = all.get(id); if (!a) { all.set(id, a = new Atlas(BODY[id])); keep(a.tex); } return a; };
/** 把已經要用到的地圖往下畫一點 */
export function bakeAtlases(ms: number) { for (const a of all.values()) if (a.bake(ms)) return; }
