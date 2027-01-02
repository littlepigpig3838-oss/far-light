import {visualPreset,type Quality} from './visual-quality.ts';
import * as T from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'; import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'; import { OutputShader } from 'three/addons/shaders/OutputShader.js';
import type { Grade } from './grade.ts';
interface Bloom { highPassUniforms: Record<string, T.IUniform>; threshold: number; strength: number; radius: number; nMips: number; bloomTintColors: T.Vector3[]; materialHighPassFilter: T.ShaderMaterial; compositeMaterial: T.ShaderMaterial; separableBlurMaterials: T.ShaderMaterial[]; renderTargetBright: T.WebGLRenderTarget; renderTargetsHorizontal: T.WebGLRenderTarget[]; renderTargetsVertical: T.WebGLRenderTarget[]; setSize(w: number, h: number): void }
const DX = new T.Vector2(1, 0), DY = new T.Vector2(0, 1);
/** 後製：只有畫場景那一張做 4 倍反鋸齒，之後的全螢幕步驟都用單取樣。
 *  （EffectComposer 會讓每個步驟都重做一次反鋸齒與深度解析，畫面一樣卻白花時間。） */
export class Post {
  /** 主場景與疊在上面的船艙 */ scene: T.Scene; camera: T.Camera; over: { scene: T.Scene; camera: T.Camera; on: boolean };
  readonly rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4, resolveDepthBuffer: false, depthTexture: new T.DepthTexture(4, 4, T.FloatType) }); private mid = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false });
  private bloom = new UnrealBloomPass(new T.Vector2(256, 256), .22, .5, 6) as unknown as Bloom; private q = new FullScreenQuad(); private ratio = 1; private level:Quality='balanced'; private size={w:4,h:4}; private old = new T.Color();
  private out = new T.RawShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDiffuse: { value: null }, tBloom: { value: null }, toneMappingExposure: { value: 1 } }, defines: { SRGB_TRANSFER: '', ACES_FILMIC_TONE_MAPPING: '' }, vertexShader: OutputShader.vertexShader,
    fragmentShader: OutputShader.fragmentShader.replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse, tBloom;').replace('gl_FragColor = texture2D( tDiffuse, vUv );', 'gl_FragColor = texture2D( tDiffuse, vUv ); gl_FragColor.rgb += texture2D( tBloom, vUv ).rgb;') });
  constructor(private r: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, over: { scene: T.Scene; camera: T.Camera }, private grade: Grade) { this.scene = scene; this.camera = camera; this.over = { ...over, on: false }; const B = this.bloom; /* 全螢幕步驟不看深度，也就不用每次清 */ for (const m of [B.materialHighPassFilter, B.compositeMaterial, ...B.separableBlurMaterials, grade.pass.material]) m.depthTest = m.depthWrite = false; }
  setPixelRatio(k: number) { this.ratio = k; }
  quality(q:Quality){this.level=q;const p=visualPreset(q);if(this.rt.samples!==p.samples){this.rt.dispose();this.rt.samples=p.samples;}this.bloom.strength=p.bloom;this.bloom.radius=p.radius;this.setSize(this.size.w,this.size.h);}
  setSize(w: number, h: number) { const W = Math.max(1, Math.floor(w * this.ratio)), H = Math.max(1, Math.floor(h * this.ratio)); /* 視窗縮到最小時是 0 */ this.size={w,h};this.rt.setSize(W,H);this.mid.setSize(W,H);const k=visualPreset(this.level).bloomScale;this.bloom.setSize(Math.max(1,Math.ceil(W*k)),Math.max(1,Math.ceil(H*k))); }
  private pass(m: T.Material, to: T.WebGLRenderTarget | null) { this.r.setRenderTarget(to); this.q.material = m; this.q.render(this.r); }
  drawScene() { const r = this.r; r.setRenderTarget(this.rt); r.render(this.scene, this.camera); if (this.over.on) { r.autoClear = false; r.clearDepth(); r.render(this.over.scene, this.over.camera); r.autoClear = true; } }
  /** 光暈：和 UnrealBloomPass 一樣的步驟，最後的疊加併進色調映射，少畫一次全螢幕 */
  drawBloom() {
    const B = this.bloom; B.highPassUniforms.tDiffuse.value = this.rt.texture; B.highPassUniforms.luminosityThreshold.value = B.threshold; this.pass(B.materialHighPassFilter, B.renderTargetBright);
    let src = B.renderTargetBright; for (let i = 0; i < B.nMips; i++) { const m = B.separableBlurMaterials[i], u = m.uniforms; u.colorTexture.value = src.texture; u.direction.value = DX; this.pass(m, B.renderTargetsHorizontal[i]); u.colorTexture.value = B.renderTargetsHorizontal[i].texture; u.direction.value = DY; this.pass(m, B.renderTargetsVertical[i]); src = B.renderTargetsVertical[i]; }
    const c = B.compositeMaterial.uniforms; c.bloomStrength.value = B.strength; c.bloomRadius.value = B.radius; c.bloomTintColors.value = B.bloomTintColors; this.pass(B.compositeMaterial, B.renderTargetsHorizontal[0]);
  }
  drawFinal() { const u = this.out.uniforms, g = this.grade.pass; u.tDiffuse.value = this.rt.texture; u.tBloom.value = this.bloom.renderTargetsHorizontal[0].texture; u.toneMappingExposure.value = this.r.toneMappingExposure; this.pass(this.out, this.mid); g.uniforms.tDiffuse.value = this.mid.texture; this.pass(g.material, null); }
  render(_dt = 0) { const r = this.r, a = r.getClearAlpha(); r.getClearColor(this.old); this.drawScene(); const auto = r.autoClear; r.autoClear = false; this.drawBloom(); this.drawFinal(); r.autoClear = auto; r.setClearColor(this.old, a); }
}
