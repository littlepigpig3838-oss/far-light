import { addSolid, dropSolid } from '../sim/solid.ts';
import * as T from 'three';
import { HOME } from '../sim/universe.ts';
import { FIELDS, RUN, SITE, color, height, onField } from '../sim/terrain.ts';
import { FACES, N, RIM, dirOf, tileData, type TileData, type TileJob } from '../sim/tiles.ts'; import { able, tile, width } from './jobs.ts';
import { LAMPLIGHT, ATMO_GLSL, shared } from './atmosphere.ts';
import { canvas, rng } from './textures.ts'; import { RES, SIZE, X0, Z0, mown, paved, planPixels } from '../sim/plan.site.ts'; import { noise, smooth } from '../sim/noise.ts'; import { LEAF, ground, hasGround } from './forge.ts';
const GT = { uGrass: { value: ground('grass') }, uSand: { value: ground('sand') }, uRock: { value: ground('rock') }, uDirt: { value: ground('dirt') }, uAsph: { value: ground('asphalt') }, uConc: { value: ground('concrete') }, uPlan: { value: null as T.Texture | null }, uSE: { value: SITE.east }, uSN: { value: SITE.north }, /** 鏡頭在發射場座標的位置；z 是基地看不看得到 */ uSO: { value: new T.Vector3() } };
const planTex = () => { const t = new T.DataTexture(planPixels(), RES, RES); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };

/** 貼圖座標繞回去的週期（公尺）。著色器裡每種花紋的大小都要能整除它，否則塊與塊的交界會斷成直線 */ const TILE = 16384;
/** 離塊中心幾倍邊長以內就換細的 */ const SPLIT = 2.55;
/** 換粗細不用跳的：遠到該換之前，先慢慢變成上一層的樣子；剛載入的也從上一層淡入 */
export const morphClock = { value: 0 };
export function morph(s: { vertexShader: string; uniforms: Record<string, unknown> }) { s.uniforms.uNow = morphClock; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aP2; attribute vec3 aN2, aC2; attribute vec2 aT; uniform float uNow; float mK = 0.; vec3 mN;').replace('#include <color_vertex>', `#include <color_vertex>
  if (aT.y > 0.) { float md = length((modelMatrix * vec4(position, 1.)).xyz) / aT.y; mK = max(smoothstep(3.2, 3.68, md), 1. - smoothstep(0., .8, uNow - aT.x)); vColor.rgb = mix(vColor.rgb, aC2, mK); } mN = mix(normal, aN2, mK);`).replace('#include <begin_vertex>', 'vec3 transformed = mix(position, aP2.xyz, mK);'); }
/** 一顆天體的地形來源 */
export interface Ground { id: string; /** 貼圖座標的週期（公尺） */ tile?: number; R: number; maxl: number; shadowL: number; fine(l: number): number; height(d: T.Vector3, fine?: number): number; floor0: boolean; color(d: T.Vector3, h: number, slope: number, out: number[]): unknown }
export const HOME_G: Ground = { id: 'home', R: HOME.radius, maxl: 12, shadowL: 10, fine: l => Math.min(9, l - 1), height, floor0: true, color };
const index = (() => {
  const ix: number[] = [], W = N + 1, rim = RIM;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * W + i; ix.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
  const s = W * W, L = rim.length; for (let k = 0; k < L; k++) { const a = rim[k], b = rim[(k + 1) % L], c = s + k, d = s + (k + 1) % L; ix.push(a, c, b, b, c, d); }
  return new T.BufferAttribute(new Uint16Array(ix), 1);
})();

/** 膝蓋以上的石塊才擋路，更小的一步就跨過去 */
export const tris = (g: T.BufferGeometry) => ({ pos: g.attributes.position.array, index: g.index?.array ?? null });
export function solidRocks(body: string, nd: { f: number; l: number; x: number; y: number; pos: T.Vector3; solid?: string }, g: T.BufferGeometry, out: T.Matrix4[]) { const key = `n${nd.f}:${nd.l}:${nd.x}:${nd.y}`, s = new T.Vector3(), t = new T.Vector3(), q = new T.Quaternion(); if (!g.boundingBox) g.computeBoundingBox(); const hf = g.boundingBox!.getSize(new T.Vector3()).multiplyScalar(.5); for (const m of out) { m.decompose(t, q, s); if (Math.max(s.x * hf.x, s.y * hf.y, s.z * hf.z) < .42) continue; /* 看實際有幾公尺，不看縮放倍數 */ addSolid(body, key, tris(g), new T.Matrix4().compose(t.add(nd.pos), q, s)); nd.solid = body + '|' + key; } }
function drop(this: T.BufferAttribute) { (this as { array: unknown }).array = NONE; } const NONE = new Float32Array(0);
interface Node { /** 已經收掉 */ dead?: boolean; /** 背景正在算 */ job?: boolean; solid?: string; f: number; l: number; x: number; y: number; dir: T.Vector3; /** 地表的實際中心，算遠近用 */ mid: T.Vector3; pos: T.Vector3; size: number; mesh?: T.Mesh; trees?: T.InstancedMesh; /** 最高點，算地平線遮不遮得住 */ top?: number; kids?: Node[]; seen: number }

export class Planet {
  group = new T.Group(); material: T.Material; treeMat: T.MeshLambertMaterial; private treeGeo: T.BufferGeometry;
  private roots: Node[]; private queue: { n: Node; d: number }[] = []; private got: { n: Node; d: TileData }[] = []; private busy = 0; private frame = 0; protected vis: Node[] = []; pending = 0; protected far = 3500; /** 從鏡頭到地平線多遠；全球最低的地面 */ private edge = 0; private low = 0;
  constructor(readonly G: Ground = HOME_G) {
    this.roots = FACES.map((_, f) => this.node(f, 0, 0, 0));
    const mat = this.material = new T.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, shared, GT); morph(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 aTex; attribute float aH, aD; varying vec3 vTex, vRel, vWN; varying float vH, vD;`)
        .replace('#include <fog_vertex>', 'vTex = aTex + transformed - position; vH = mix(aH, aP2.w, mK); vD = aD; vRel = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = mN;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        ${ATMO_GLSL}
        varying vec3 vTex, vRel, vWN; varying float vH, vD; uniform sampler2D uNoise, uNoiseG, uGrass, uSand, uRock, uDirt, uAsph, uConc, uPlan; uniform vec3 uSE, uSN, uSO; uniform samplerCube uClouds;
        vec2 face(vec3 p, vec3 w) { return w.x > w.y && w.x > w.z ? p.yz : w.y > w.z ? p.zx : p.xy; }
        // 貼圖相對於自己平均色的明暗與色偏：近看有細節，遠看回到原本的地形顏色
        vec3 rel(sampler2D t, vec2 u, float k, float f, vec4 g) { vec3 m = textureLod(t, u, 12.).rgb + .01, b = textureGrad(t, u.yx / 16. + .37, g.yx / 16., g.wz / 16.).rgb / m, a = b; if (k > .02) a = textureGrad(t, u / 4., g.xy / 4., g.zw / 4.).rgb / m * mix(vec3(1.), b, .45); return mix(vec3(1.), mix(b, a, k), (f - .25) / .75 * .85); }
        vec2 triG(vec3 p, vec3 w) { return texture2D(uNoiseG, w.x > w.y && w.x > w.z ? p.yz : w.y > w.z ? p.zx : p.xy).rg; }
        vec2 tri(vec3 p, vec3 w) { return texture2D(uNoise, w.x > w.y && w.x > w.z ? p.yz : w.y > w.z ? p.zx : p.xy).rg; }`)
        .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
        .replace('#include <opaque_fragment>', /* glsl */`
        vec3 p = uCam + vRel * .001, up = normalize(p), V = normalize(vRel), Nw = normalize(vWN); float dist = length(vRel);
        vec3 w = pow(abs(up), vec3(6.)); w /= w.x + w.y + w.z;
        vec2 n4 = texture2D(uNoiseG, face(vTex, w) / 4096.).rg, n3 = triG(vTex / 512. + (n4.r - .5) * .6, w), n1 = tri(vTex / 4., w), n2 = triG(vTex / mix(64., 910.222, step(2600., dist)) + (n3 - .5).xyx * .7, w); n2 = mix(n2, vec2(.5), smoothstep(700., 2600., dist) * step(dist, 2600.));
        vec3 alb = vColor.rgb; float sel = dot(uSun, up);
        vec3 sT = sunT(p); float cl = texture(uClouds, normalize(up + uSun * .02)).r; float shade = getShadowMask() * (1. - .72 * smoothstep(.42, .8, cl));
        vec3 amb = vec3(.31,.49,.81)*1.34*smoothstep(-.16,.45,sel)+vec3(.023,.036,.067);
        vec3 col;
        float land = smoothstep(-.15, .15, vH + (n2.r - .5) * 1.2);
        if (land > 0.) {
          vec2 gu = face(vTex, w); float kn = exp(-dist / 70.), kf = .25 + .75 * exp(-dist / 700.), hk = n1.r * .5 + n2.r * .5;
          float gr = smoothstep(.92, 1.2, vColor.g / (vColor.r + .001) + (hk - .5) * .35), ro = smoothstep(.93, .8, dot(Nw, up) + (hk - .5) * .12), sa = smoothstep(13., 6., vH + hk * 5.) * (1. - ro);
          vec4 gd = vec4(dFdx(gu), dFdy(gu)); vec3 det = vec3(1.); float wr = ro, ws = sa * (1. - ro), wg = gr * (1. - sa) * (1. - ro), wd = max(0., 1. - wr - ws - wg);
          if (kf > .252) { det = vec3(0.); if (wd > .01) det += wd * rel(uDirt, gu, kn, kf, gd); else det += wd; if (wg > .01) det += wg * rel(uGrass, gu, kn, kf, gd); else det += wg; if (ws > .01) det += ws * rel(uSand, gu, kn, kf, gd); else det += ws; if (wr > .01) det += wr * rel(uRock, gu, kn, kf, gd); else det += wr; }
          alb *= det; float dl0=dot(det,vec3(.333));float cavity=mix(1.,clamp(.87+.23*dl0,.76,1.06),exp(-dist/62.));alb *= (.82+.24*n3.r+.15*n2.g)*cavity; if (uSO.z > 0.) alb = mix(alb, vec3(dot(alb, vec3(.3, .59, .11))) * vec3(1.02, 1.06, .8), .3 * wg);
          // 草地：乾草與濕草成片交錯，近處零星野花
          if (wg > .01) { float dry = smoothstep(.42, .62, triG(vTex / 190.512 + (n4.r - .5) * 1.5, w).r * .6 + n3.g * .4), damp = smoothstep(.55, .7, triG(vTex / 341.333 + .37 + (n4.g - .5) * 1.2, w).r); alb = mix(alb, alb * vec3(1.55, 1.22, .92), wg * dry * .34); alb = mix(alb, alb * vec3(.62, .84, .74), wg * damp * .26); float fk = exp(-dist / 55.); if (fk > .02) { vec2 fc = gu * 2.625, fi = mod(floor(fc), 43008.), ff = fract(fc) - .5; float fh = fract(sin(dot(fi, vec2(127.1, 311.7))) * 43758.5), fz = smoothstep(.5, .66, n2.g + (n3.r - .5) * .6); vec2 fo = vec2(fract(fh * 17.3), fract(fh * 91.7)) - .5; float fl = smoothstep(.1, .05, length(ff - fo * .6)) * step(.72, fh) * fz * fk * wg; alb = mix(alb, fh > .9 ? vec3(.62, .3, .5) : fh > .81 ? vec3(.8, .62, .14) : vec3(.78, .76, .68), fl); } }
          // 基地鋪面：柏油、水泥、路緣石、踩禿的路邊，都從同一張距離圖長出來
          if (uSO.z > 0.) { vec2 sp = vec2(dot(vRel, uSE) + uSO.x, uSO.y - dot(vRel, uSN)), su = (sp - vec2(${X0}., ${Z0}.)) / ${SIZE}.; float px = max(length(dFdx(sp)), length(dFdy(sp))) * .7 + .02;
            vec3 pl = su.x > 0. && su.y > 0. && su.x < 1. && su.y < 1. ? textureGrad(uPlan, su, dFdx(sp) / ${SIZE}., dFdy(sp) / ${SIZE}.).rgb * 20. - 10. : vec3(10.); vec2 rq = abs(sp - vec2(-1100., -520.)) - vec2(1000., 24.); float rw = length(max(rq, 0.)) + min(max(rq.x, rq.y), 0.);
            float da = pl.r, dc = pl.g, dp = min(min(da, dc), rw), wob = (n1.r - .5) * 1.6 + (n2.g - .5) * 1.8;
            alb = mix(alb, alb * vec3(1.12, 1.1, .95) * (1. + .05 * sin(sp.x * .52) * exp(-dist / 260.)), smoothstep(3., -3., pl.b + wob) * wg * .8);
            float verge = smoothstep(2.6, .1, dp + wob) * .75; alb = mix(alb, vec3(.2, .165, .105) * mix(vec3(1.), rel(uDirt, gu, kn, kf, gd), .8) * (.8 + .4 * n2.r), verge);
            alb *= 1. - .22 * smoothstep(5., 0., dp + wob * .6) * (1. - verge);
            float cc = smoothstep(px, -px, dc), ca = smoothstep(px, -px, da);
            vec3 conc = vec3(.235, .228, .208) * (kf > .252 ? rel(uConc, gu * .8125, kn, kf, gd * .8125) : vec3(1.)) * (.82 + .2 * n3.g + .22 * n2.r); vec2 jt = abs(fract(sp / 6.) - .5) * 6.; float jw = max(px, .05); conc *= 1. - .35 * smoothstep(3. - jw * 2., 3., max(jt.x, jt.y)) * exp(-dist / 260.); conc *= 1. - .16 * smoothstep(-2.5, 0., dc + wob * .5);
            vec3 asp = vec3(.082, .081, .079) * (kf > .252 ? rel(uAsph, gu * 1.4375, kn, kf, gd * 1.4375) : vec3(1.)) * (.8 + .22 * n3.r + .26 * n2.g); asp = mix(asp, vec3(.15, .135, .105), smoothstep(-1.3, .1, da + wob * .4) * .45); asp *= 1. - .12 * smoothstep(.55, .1, abs(da + 2.1));
            alb = mix(alb, conc, cc); alb = mix(alb, asp, ca);
            float cu = smoothstep(.2 + px, .2, abs(da)) * smoothstep(-.1, .3, dc) + smoothstep(.2 + px, .2, abs(dc)) * smoothstep(-.1, .3, da); alb = mix(alb, vec3(.3, .29, .265) * (.85 + .3 * n1.r), clamp(cu, 0., 1.) * .85 * min(1., .4 / px));
            ro *= 1. - max(cc, ca);
          }
          float wet = smoothstep(2.2, .3, vH + n2.r); alb *= 1. - .45 * wet;
          float bump = clamp((dFdx(dl0) - dFdy(dl0)) * .3, -.15, .15) * exp(-dist / 45.);
          float dl = max(0., dot(Nw, uSun) + bump) * smoothstep(-.02, .05, sel + .02);
          col = alb / PI * (sT * SUNE * dl * shade + amb * (.6 + .4 * dot(Nw, up)) * PI * .55);
        }
        if (land < 1.) {
          float depth = -vH; vec2 a = tri(vTex / 48.0469 + uTime * .012, w) + tri(vTex / 26.9918 - uTime * .017, w) - 1., b = tri(vTex / 297.891 + uTime * .004, w) - .5;
          float k = exp(-dist / 1800.), kb = exp(-dist / 12000.); vec3 tx = normalize(cross(up, vec3(.31, .8, .52))), ty = cross(up, tx);
          vec3 Nn = normalize(up + (tx * (a.x * k * .16 + b.x * kb * .10) + ty * (a.y * k * .16 + b.y * kb * .10)));
          float F = .02 + .98 * pow(1. - clamp(dot(Nn, -V), 0., 1.), 5.); F = min(F, .62);
          vec3 Hh = normalize(uSun - V); float ro = mix(.34, .12, k), a2 = ro * ro; float nh = max(0., dot(Nn, Hh)), dd = nh * nh * (a2 - 1.) + 1.;
          float spec = a2 / (PI * dd * dd) * .25 * (.02 + .98 * pow(1. - clamp(dot(Hh, -V), 0., 1.), 5.));
          vec3 body = mix(vec3(.030, .15, .15), vec3(.004, .020, .045), smoothstep(0., 140., mix(depth, max(vD, 6.), smoothstep(3., 16., depth)))); body = mix(body, vec3(.18, .2, .15), smoothstep(5., 0., depth) * .6);
          float day = smoothstep(-.1, .3, sel); float wind = smoothstep(.36, .68, tri(vTex / 1365.333 + uTime * .0006, w).r); body *= .82 + .4 * wind; F *= .8 + .35 * wind;
          vec3 wc = body / PI * (sT * SUNE * max(0., sel) * shade + amb * 1.7) + F * vec3(.24, .4, .72) * 1.1 * day + spec * sT * SUNE * shade;
          float foam = smoothstep(2.4, .2, depth + sin(uTime * .7 + n3.r * 30.) * .5) * smoothstep(.5, .75, n1.r * .5 + tri(vTex / 14.00342 + uTime * .03, w).r * .5 + .06);
          wc = mix(wc, vec3(.75) / PI * (sT * SUNE * max(0., sel) + amb), foam * .8);
          col = mix(wc, col, land);
        }
        // 夜裡從天上看得到沿海的燈火
        if (sel < .06 && land > .5 && vH < 700. && dist > 15000.) { vec3 c1 = p / 1.7, ci = floor(c1), cf = fract(c1) - .5; float hs = fract(sin(dot(ci, vec3(12.99, 78.23, 37.72))) * 43758.5), po = texture2D(uNoise, p.xz / 210. + .3).r * .6 + texture2D(uNoise, p.yz / 63.).r * .4, near = smoothstep(700., 20., vH); po = smoothstep(.5, .68, po + near * .06); col += vec3(1.5, .82, .34) * step(1. - po * .5, hs) * smoothstep(.5, .1, length(cf)) * smoothstep(.06, -.08, sel) * near * .5 * (.4 + fract(hs * 77.)) + vec3(.05, .026, .01) * po * po * near * smoothstep(.06, -.08, sel); }
        vec3 AT; vec3 S = scatter(uCam, V, dist * .001, dist < 6000. ? 2 : 5, AT);
        gl_FragColor = vec4(col * AT + S, 1.);${LAMPLIGHT}`)
        .replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '');
    };
    // 樹：畫在畫布上的闊葉樹，兩片交叉
    const rnd = rng(77), tex = canvas(256, 256, (g, W, H) => {
      g.clearRect(0, 0, W, H); g.strokeStyle = '#4a3b2b'; g.lineWidth = 9; g.beginPath(); g.moveTo(128, 256); g.quadraticCurveTo(122, 190, 130, 130); g.stroke();
      g.lineWidth = 4; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(127, 200 - i * 9); g.lineTo(127 + (i % 2 ? 1 : -1) * (30 + rnd() * 45), 150 - i * 12); g.stroke(); }
      for (let i = 0; i < 5200; i++) {
        const c = Math.floor(rnd() * 9), cx = [128, 82, 172, 100, 156, 128, 66, 190, 128][c], cy = [60, 98, 94, 62, 58, 112, 126, 124, 34][c], a = rnd() * 6.3, d = Math.sqrt(rnd()) * 38, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * .8;
        const l = 24 + (1 - (y / 170)) * 26 + rnd() * 14 + (x - 128) * .05; g.fillStyle = `hsl(${84 + rnd() * 26},${34 + rnd() * 18}%,${l * .62}%)`; g.beginPath(); g.ellipse(x, y, 2 + rnd() * 2.6, 1.3 + rnd() * 1.5, rnd() * 3, 0, 7); g.fill();
      }
    });
    this.treeMat = new T.MeshLambertMaterial({ color: hasGround('tree') ? 0xb4d08e : 0xffffff, map: hasGround('tree') ? ground('tree') : tex, alphaTest: .45, side: T.DoubleSide }); this.treeMat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', LEAF); };
    const p: number[] = [], uv: number[] = [], nn: number[] = [], id: number[] = [];
    for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2, c = Math.cos(a) * .5, s = Math.sin(a) * .5, b = p.length / 3; p.push(-c, -.03, -s, c, -.03, s, c, 1, s, -c, 1, -s); uv.push(0, 0, 1, 0, 1, 1, 0, 1); for (let i = 0; i < 4; i++) nn.push(0, 1, 0); id.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    this.treeGeo = new T.BufferGeometry(); this.treeGeo.setAttribute('position', new T.Float32BufferAttribute(p, 3)); this.treeGeo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); this.treeGeo.setAttribute('normal', new T.Float32BufferAttribute(nn, 3)); this.treeGeo.setIndex(id);
  }
  /** 天體遠離時整組收起來，細的地形塊也還給記憶體 */ set shown(v: boolean) { if (!v && this.group.visible) { for (const r of this.roots) { r.kids?.forEach(k => this.free(k)); r.kids = undefined; } this.vis = []; } this.group.visible = v; }
  private lift(h: number) { return this.G.floor0 ? Math.max(0, h) : h; }
  private node(f: number, l: number, x: number, y: number): Node {
    const s = 2 / 2 ** l, dir = dirOf(f, -1 + (x + .5) * s, -1 + (y + .5) * s, new T.Vector3());
    return { f, l, x, y, dir, pos: dir.clone().multiplyScalar(this.G.R + this.lift(this.G.height(dir, 0))), mid: dir.clone().multiplyScalar(this.G.R + this.lift(this.G.height(dir, this.G.fine(l)))), size: this.G.R * Math.PI / 2 / 2 ** l, seen: 0 };
  }
  private job(nd: Node): TileJob { const G = this.G; return { id: G.id, f: nd.f, l: nd.l, x: nd.x, y: nd.y, fine: G.fine(nd.l), up: G.fine(Math.max(0, nd.l - 1)), R: G.R, TL: G.tile ?? TILE, floor0: G.floor0, c: [nd.pos.x, nd.pos.y, nd.pos.z], drop: nd.size * .03 }; }
  /** 算好的地形塊放進場景 */
  private attach(nd: Node, { pos, nor, col, tex, ah, ad, p2, n2, c2 }: TileData) {
    const g = new T.InstancedBufferGeometry(); g.instanceCount = 1; g.setIndex(index); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aP2', new T.BufferAttribute(p2, 4)); g.setAttribute('aN2', new T.BufferAttribute(n2, 3)); g.setAttribute('aC2', new T.BufferAttribute(c2, 3)); g.setAttribute('aT', new T.InstancedBufferAttribute(new Float32Array([1e9, nd.size]), 2)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('aTex', new T.BufferAttribute(tex, 3)); g.setAttribute('aH', new T.BufferAttribute(ah, 1)); g.setAttribute('aD', new T.BufferAttribute(ad, 1));
    { let a = -1e9, b = 1e9; for (const h of ah) { if (h > a) a = h; if (h < b) b = h; } for (let i = 3; i < p2.length; i += 4) if (p2[i] > a) a = p2[i]; nd.top = this.lift(a) + 50; this.low = Math.min(this.low, this.lift(b) - nd.size ** 2 / this.G.R / 8); }
    g.computeBoundingSphere(); g.boundingSphere!.radius += nd.size * .03; const m = new T.Mesh(g, this.material); m.receiveShadow = nd.l >= this.G.shadowL; m.visible = false; /* 地面最後畫，被建築和船擋住的地方就不用算 */ m.renderOrder = 1; nd.mesh = m; this.group.add(m);
    if (nd.l === this.G.maxl - 1) this.plant(nd, pos, nor, ah, col);
    // 送進顯示卡之後就不用再留一份在記憶體裡
    for (const k in g.attributes) if (k !== 'aT') (g.attributes[k] as T.BufferAttribute).onUpload(drop);
  }
  protected plant(nd: Node, pos: Float32Array, nor: Float32Array, ah: Float32Array, col: Float32Array) {
    const rnd = rng(nd.f * 73856 + nd.x * 19349 + nd.y * 83492 + 11), m = new T.Matrix4(), q = new T.Quaternion(), q2 = new T.Quaternion(), out: T.Matrix4[] = [], W = N + 1, Y = new T.Vector3(0, 1, 0), v = new T.Vector3(), d = new T.Vector3();
    q.setFromUnitVectors(Y, nd.dir);
    for (let i = 0; i < 900; i++) {
      const o = Math.floor(rnd() * N) * W + Math.floor(rnd() * N), r1 = rnd(), jx = rnd(), jy = rnd(), sz = rnd(), ry = rnd(); if (ah[o] < 7 || ah[o] > 1500) continue;
      const green = col[o * 3 + 1] / (col[o * 3] + .001), wood = noise((pos[o * 3] + nd.pos.x) / 290, (pos[o * 3 + 1] + nd.pos.y) / 290, (pos[o * 3 + 2] + nd.pos.z) / 290), /* 樹聚成林，林子外只零星幾棵 */ grove = .018 + 2.4 * smooth(.02, .24, wood), lush = (Math.max(0, (green - 1.05) * 1.6) + .04) * grove; if (r1 > lush || nor[o * 3] * nd.dir.x + nor[o * 3 + 1] * nd.dir.y + nor[o * 3 + 2] * nd.dir.z < .86) continue;
      const a = o, b = o + 1, c = o + W; for (let k = 0; k < 3; k++) v.setComponent(k, pos[a * 3 + k] + (pos[b * 3 + k] - pos[a * 3 + k]) * jx * .9 + (pos[c * 3 + k] - pos[a * 3 + k]) * jy * .9);
      d.copy(v).add(nd.pos); const e = d.dot(SITE.east), n = d.y; if (d.dot(SITE.up) > 0 && Math.hypot(e, n) < 1500 && (paved(e, -n) < 8 || mown(e, -n) || Math.hypot(e, n) < 190 || Math.hypot(e - 66, n + 118) < 70) || d.dot(SITE.up) > 0 && Math.abs(n - RUN.n) < 75 && e > RUN.e0 - 260 && e < RUN.e1 + 160 || FIELDS.some(f => { if (f.id === 'home' || d.dot(f.up) < .99998 * d.length()) return false; const q = onField(f, d); return Math.abs(q.n) < 175 && q.e > f.e0 - 260 && q.e < f.e1 + 260; })) continue;
      const s = 5 + sz * 7; out.push(m.clone().compose(v, q2.setFromAxisAngle(Y, ry * 6).premultiply(q), new T.Vector3(s * (.85 + jx * .4), s, s * (.85 + jx * .4))));
    }
    if (!out.length) return; const t = new T.InstancedMesh(this.treeGeo, this.treeMat, out.length); const cl = new T.Color(); out.forEach((x, i) => { t.setMatrixAt(i, x); const a = rnd(), b = rnd(); t.setColorAt(i, cl.setRGB(.62 + .34 * a + (b > .93 ? .5 : 0), .78 + .24 * a, .55 + .3 * b)); }); t.computeBoundingSphere(); t.visible = false; nd.trees = t; this.group.add(t);
  }
  private free(n: Node) { n.dead = true; if (n.solid) { const [b, k] = n.solid.split('|'); dropSolid(b, k); n.solid = undefined; } if (n.mesh) { this.group.remove(n.mesh); n.mesh.geometry.dispose(); n.mesh = undefined; } if (n.trees) { this.group.remove(n.trees); for (const c of n.trees.children) (c as T.InstancedMesh).dispose?.(); n.trees.dispose(); n.trees = undefined; } n.kids?.forEach(k => this.free(k)); n.kids = undefined; }
  private want(n: Node, d: number) { if (!n.mesh) this.queue.push({ n, d }); return !!n.mesh; }
  private visit(n: Node, cam: T.Vector3, horizon: number): boolean {
    n.seen = this.frame; const dist = Math.max(1, cam.distanceTo(n.mid) - n.size * .6);
    if (n.l < this.G.maxl && dist < n.size * (SPLIT - .6)) {
      n.kids ??= [0, 1, 2, 3].map(k => this.node(n.f, n.l + 1, n.x * 2 + (k & 1), n.y * 2 + (k >> 1)));
      let ok = true; for (const k of n.kids) ok = (k.mesh ? true : this.want(k, cam.distanceTo(k.mid))) && ok;
      if (ok) { for (const k of n.kids) this.visit(k, cam, horizon); if (n.trees) this.vis.push({ ...n, mesh: undefined }); return true; }
    } else if (n.kids && this.frame % 60 === 0) { if (dist > n.size * (SPLIT + .3)) { n.kids.forEach(k => this.free(k)); n.kids = undefined; } }
    if (!this.want(n, dist)) return false;
    if (dist < horizon + n.size * 1.2 && dist - n.size * .3 < this.edge + Math.sqrt(2 * this.G.R * Math.max(0, (n.top ?? 1e4) - this.low) + 1)) this.vis.push(n); return true;
  }
  /** cam：固定座標的攝影機位置（公尺）。budget：這一幀可以花幾毫秒建地形 */
  update(cam: T.Vector3, budget: number) {
    if (this.G.id === 'home') { const u = cam.dot(SITE.up) - HOME.radius, e = cam.dot(SITE.east), n = cam.dot(SITE.north), near = u > -4000 && Math.hypot(e, n, u) < 40_000; GT.uSO.value.set(e, -n, near ? 1 : 0); if (near) GT.uPlan.value ??= planTex(); }
    this.frame++; morphClock.value = performance.now() / 1000 % 1e5; for (const n of this.vis) { if (n.mesh) n.mesh.visible = false; if (n.trees) n.trees.visible = false; }
    this.vis = []; this.queue = []; const h = Math.max(20, cam.length() - this.G.R), horizon = Math.sqrt(2 * this.G.R * h + h * h) + 60_000;
    this.edge = Math.sqrt(Math.max(0, cam.length() ** 2 - (this.G.R + this.low) ** 2));
    for (const r of this.roots) this.visit(r, cam, horizon);
    for (const n of this.vis) { if (n.mesh) { n.mesh.visible = true; /* 第一次露面才開始淡入 */ const t = n.mesh.geometry.attributes.aT as T.BufferAttribute; if (t.array[0] > 1e8) { t.array[0] = morphClock.value; t.needsUpdate = true; } n.mesh.position.copy(n.pos).sub(cam); } if (n.trees) { n.trees.position.copy(n.pos).sub(cam); n.trees.visible = n.trees.position.length() < this.far; } }
    this.pending = this.queue.length; this.queue.sort((a, b) => a.n.l - b.n.l || a.d - b.d); const t0 = performance.now();
    if (!able()) { for (const q of this.queue) { if (performance.now() - t0 > budget) break; this.attach(q.n, tileData(this.job(q.n))); } return; }
    while (this.got.length && performance.now() - t0 < budget) { const { n, d } = this.got.shift()!; if (!n.dead && !n.mesh) this.attach(n, d); }
    const most = width() * (budget > 15 ? 8 : 4); for (const { n } of this.queue) { if (this.busy >= most) break; if (n.job) continue; n.job = true; this.busy++; tile(this.job(n), d => { this.busy--; this.got.push({ n, d }); }); }
  }
}
