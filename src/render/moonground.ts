import { morph, solidRocks } from './planet.ts';
import * as T from 'three';
import { NEAR } from '../sim/bodies.ts';
import { moonColor, moonHeight, mare } from '../sim/moon.ts';
import { Planet, type Ground } from './planet.ts';
import { LAMPLIGHT, SUN_E, shared } from './atmosphere.ts';
import { rng,materialMicro } from './textures.ts'; import { ground } from './forge.ts';
export const MOON_G: Ground = { id: 'near', tile: 8192, R: NEAR.radius, maxl: 13, shadowL: 11, fine: l => Math.min(13, Math.round(l * .92 + 1.5)), height: moonHeight, floor0: false, color: moonColor };
/** 近月地表：沒有大氣、背光面全黑，只有母星反照的微光。著色都在月面座標裡算 */
export class MoonGround extends Planet {
  /** 月面座標裡的太陽與母星方向、母星亮面比例、機身附近的塵埃吹痕 */
  private u = { uSunL: { value: new T.Vector3() }, uHomeL: { value: new T.Vector3() }, uGlow: { value: 0 }, uLowLight:{value:0}, uCamL: { value: new T.Vector3() }, uNoise: shared.uNoise, uNoiseG: shared.uNoiseG, uReg: { value: ground('regolith') } }; private rockGeo: T.BufferGeometry; private rockMat: T.MeshStandardMaterial;
  constructor() {
    super(MOON_G); this.far = 420; const mat = this.material = new T.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u); morph(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTex; attribute float aH; varying vec3 vTex, vP, vN2; uniform vec3 uCamL;').replace('#include <fog_vertex>', 'vTex = aTex + transformed - position; vN2 = mN; vP = (modelMatrix * vec4(transformed, 1.)).xyz * mat3(modelMatrix);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vTex, vP, vN2; uniform vec3 uSunL, uHomeL, uCamL; uniform float uGlow,uLowLight; uniform sampler2D uNoise, uNoiseG, uReg;
        vec2 pl(vec3 p, int a) { return a == 0 ? p.yz : a == 1 ? p.zx : p.xy; }
        vec3 lift3(vec2 g, int a) { return a == 0 ? vec3(0., g) : a == 1 ? vec3(g.y, 0., g.x) : vec3(g, 0.); }
        vec2 grad(vec2 uv, float e) { return vec2(texture2D(uNoiseG, uv + vec2(e, 0.)).r - texture2D(uNoiseG, uv - vec2(e, 0.)).r, texture2D(uNoiseG, uv + vec2(0., e)).r - texture2D(uNoiseG, uv - vec2(0., e)).r); }`)
        .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
        .replace('#include <opaque_fragment>', /* glsl */`
        float dist = length(vP); vec3 V = -vP / dist, up = normalize(uCamL + vP), N = normalize(vN2), au = abs(up); int ax = au.x > au.y && au.x > au.z ? 0 : au.y > au.z ? 1 : 2;
        float kk = exp(-dist / 5.), k0 = exp(-dist / 14.), k1 = exp(-dist / 90.), k2 = exp(-dist / 900.), k3 = exp(-dist / 9000.);
        vec2 q = pl(vTex, ax), g = vec2(0.), qm = q + (texture2D(uNoiseG, q / 4096.).rg - .5) * vec2(700., 240.) + (texture2D(uNoiseG, q / 512.).rg - .5) * 60.; float far = smoothstep(500., 3000., dist); if (kk > .004) g += grad(q * 1.8181152, .006) * kk * .75; if (k0 > .004) g += grad(q / 2., .004) * k0 * .7; if (k1 > .004) g += grad(q / 16., .004) * k1 * .8; if (k2 > .004) g += grad(qm / 128., .004) * k2 * .9; g += grad(qm / 1024., .004) * k3 * .8;
        vec3 Nn = normalize(N - lift3(g, ax) * (1.5+.23*k1));
        float macro=mix(texture2D(uNoise,qm/256.).r,texture2D(uNoise,qm/1024.).r,far);float n=(texture2D(uNoise,q*2.5).g-.5)*.55*kk+texture2D(uNoise,q/2.).g*.5*k1+(dist<700.?mix(texture2D(uNoise,q/16.).r,.5,smoothstep(90.,700.,dist)):.5)*.5+macro*.5;
        // The mare/highland color is still from moonColor. Sharpen only the mineral dust's broad
        // reflectance variations so a pale hull remains readable against realistic gray regolith.
        float mineral=mix(.72,1.13,smoothstep(.19,.81,macro));vec3 alb=vColor.rgb*(.52+.55*n+.11*(1.-k1))*mineral;
        vec3 rm = textureLod(uReg, q, 12.).rgb + .01, ra = texture2D(uReg, q / 3.0007326).rgb / rm, rb = texture2D(uReg, q.yx / 13.003175 + .31).rgb / rm;
        alb *= mix(vec3(1.), mix(rb, ra * mix(vec3(1.), rb, .5), exp(-dist / 40.)), (.2 + .8 * exp(-dist / 260.)) * (1. - smoothstep(300., 1500., dist)));
        float rl = dot(ra, vec3(.333)); Nn = normalize(Nn + (dFdx(rl) * normalize(dFdx(vP) + 1e-6) + dFdy(rl) * normalize(dFdy(vP) + 1e-6)) * -.4 * exp(-dist / 25.));
        float mu0 = max(0., dot(Nn, uSunL)), mu = max(.02, dot(Nn, V)), ph = max(0., dot(V, uSunL));
        // 月壤會往光源方向回射，正對太陽看特別亮
        float f = mix(1., 1.6 / (mu0 + mu + .25), .55) * (1. + .55 * pow(ph, 24.) + .25 * ph * ph);
        float microCavity=1.-.28*clamp(length(g)*1.65,0.,1.)*exp(-dist/36.)*(1.-.75*smoothstep(.18,.75,mu0));float lit = mu0 * f * microCavity * smoothstep(-.01, .03, dot(N, uSunL)) * getShadowMask();
        // A near-field low-light camera floor, not a second star. Deep space remains dark; no effect in sunshine.
        float lowLight=uLowLight*(1.-smoothstep(200.,1800.,dist));vec3 cameraResponse=vec3(.040,.060,.092)*lowLight*(.38+.62*clamp(alb*4.,0.,1.))*microCavity*(.60+.40*max(0.,dot(Nn,up)));
        vec3 c = alb / PI * (vec3(1., .97, .92) * ${SUN_E.toFixed(1)} * .84 * lit + vec3(.5, .68, 1.) * uGlow * max(0., dot(Nn, uHomeL)) + alb * 1.1 * max(0., dot(up, uSunL)) + .012)+cameraResponse;
        gl_FragColor = vec4(c, 1.);${LAMPLIGHT}`).replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '');
    };
    // 石塊：把二十面體敲出稜角
    const g = new T.IcosahedronGeometry(1, 2), P = g.attributes.position, r = rng(31), cut = Array.from({ length: 9 }, () => ({ n: new T.Vector3(r() - .5, r() - .5, r() - .5).normalize(), d: .55 + r() * .3 })), v = new T.Vector3();
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); for (const c of cut) { const q = v.dot(c.n) - c.d; if (q > 0) v.addScaledVector(c.n, -q); } P.setXYZ(i, v.x, v.y * .8, v.z); } g.computeVertexNormals(); this.rockGeo = g;
    const micro=materialMicro('stone',.8);this.rockMat = new T.MeshStandardMaterial({ color: 0x89837b,normalMap:micro.normal,normalScale:new T.Vector2(.52,.52),roughnessMap:micro.rough,roughness:.94,flatShading:true,envMapIntensity:.19 });
  }
  override plant(nd: Parameters<Planet['plant']>[0], pos: Float32Array, nor: Float32Array) {
    const rnd = rng(nd.f * 51237 + nd.x * 7841 + nd.y * 90533 + 3), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), out: T.Matrix4[] = [], W = 33, n = Math.floor(26 + 90 * rnd() ** 3 * (1.3 - mare(nd.dir)));
    for (let i = 0; i < n; i++) { const o = Math.floor(rnd() * 32) * W + Math.floor(rnd() * 32), a = rnd(), b = rnd(), s = .07 + .16 * rnd() + 1.1 * rnd() ** 14; for (let k = 0; k < 3; k++) v.setComponent(k, pos[o * 3 + k] + (pos[o * 3 + 3 + k] - pos[o * 3 + k]) * a * (1 - b) + (pos[(o + W) * 3 + k] - pos[o * 3 + k]) * b * (1 - a) + nor[o * 3 + k] * s * .22); out.push(new T.Matrix4().compose(v, q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6)), new T.Vector3(s, s * (.6 + rnd() * .4), s * (.7 + rnd() * .5)))); }
    const t = new T.InstancedMesh(this.rockGeo, this.rockMat, out.length); const tones=rng(nd.f*983+nd.x*5101+nd.y*3203+29),color=new T.Color();out.forEach((m,i)=>{t.setMatrixAt(i,m);const v=.74+.26*tones(),warm=tones();color.setRGB(v*(.96+.045*warm),v*(.965+.015*warm),v*(1.035-.07*warm));t.setColorAt(i,color);});if(t.instanceColor)t.instanceColor.needsUpdate=true;t.castShadow = t.receiveShadow = true; t.computeBoundingSphere(); t.visible = false; nd.trees = t; this.group.add(t); solidRocks('near', nd, this.rockGeo, out);
  }
  setLowLight(k:number){this.u.uLowLight.value=Math.min(1,Math.max(0,k));}
  /** cam／sun／home 都是月面座標；q 把月面座標轉到畫面座標 */
  place(cam: T.Vector3, sun: T.Vector3, home: T.Vector3, q: T.Quaternion, budget: number) {
    this.group.quaternion.copy(q); this.u.uSunL.value.copy(sun); this.u.uHomeL.value.copy(home); this.u.uCamL.value.copy(cam); this.u.uGlow.value = .16 * (.5 - .5 * sun.dot(home)) + .01; this.update(cam, budget);
  }
}
