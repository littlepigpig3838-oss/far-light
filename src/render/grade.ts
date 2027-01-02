import {visualPreset,type Quality} from './visual-quality.ts';
import * as T from 'three'; import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
/** 最後一道：輕微銳利、暗角、太陽眩光、抖色（夜空不會有一圈一圈的色帶） */
export class Grade {
  pass = new ShaderPass(new T.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uPx: { value: new T.Vector2() }, uS: { value: new T.Vector3() }, uA: { value: 1 }, uT: { value: 0 }, uV: { value: .07 }, uGrain:{value:.25},uSharp:{value:.25},uFlare:{value:.85},uCinema:{value:0} }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform vec2 uPx; uniform vec3 uS; uniform float uA, uT, uV, uGrain, uSharp, uFlare, uCinema;
float disc(vec2 p, vec2 c, float r) { return 1. - smoothstep(r * .82, r, length(p - c)); }
void main() { vec3 c = texture2D(tDiffuse, u).rgb; vec3 n = texture2D(tDiffuse, u + vec2(uPx.x, 0.)).rgb + texture2D(tDiffuse, u - vec2(uPx.x, 0.)).rgb + texture2D(tDiffuse, u + vec2(0., uPx.y)).rgb + texture2D(tDiffuse, u - vec2(0., uPx.y)).rgb; vec3 d = c - n * .25; c += clamp(d * uSharp, vec3(-.045), vec3(.045));
if (uS.z > .001) { vec2 p = (u - .5) * vec2(uA, 1.), s = uS.xy * vec2(uA, 1.) * .5, e = p - s; float r = length(e), a = atan(e.y, e.x); vec3 g = vec3(1., .86, .66) * .055 / (1. + r * r * 26.) + vec3(1., .8, .55) * .10 * exp(-abs(e.y) * 95.) * exp(-abs(e.x) * 3.4) + vec3(1., .9, .75) * .05 * pow(abs(sin(a * 4. + .4)), 28.) * exp(-r * 7.); g += vec3(.30, .55, .9) * .020 * disc(p, -s * .38, .05) + vec3(.9, .55, .28) * .016 * disc(p, -s * .78, .095) + vec3(.4, .85, .6) * .014 * disc(p, s * .42, .028); c = 1. - (1. - c) * (1. - min(vec3(.9), g * uS.z * uFlare)); }
vec2 q = u - .5; c *= 1. - uV * smoothstep(.12, .62, dot(q, q) * 1.35);
float lum=dot(c,vec3(.2126,.7152,.0722));
vec3 cold=vec3(.94,1.015,1.05),warm=vec3(1.04,1.01,.965);
c=mix(c,c*mix(cold,warm,smoothstep(.16,.76,lum)),uCinema*.35); float h = fract(sin(dot(gl_FragCoord.xy + uT * 7., vec2(12.9898, 78.233))) * 43758.5453); gl_FragColor = vec4(c + (h - .5) * uGrain * 4. / 255., 1.); }` }));
  quality(q:Quality,cinematic=false,engineering=false,reduced=false){const U=this.pass.uniforms,p=visualPreset(q);U.uV.value=engineering?0:cinematic?Math.min(.15,p.vignette+.025):p.vignette;U.uSharp.value=p.sharpen;U.uGrain.value=reduced?0:p.grain;U.uFlare.value=reduced?p.glare*.5:p.glare;U.uCinema.value=engineering?0:cinematic?1:.45;}
  /** 太陽在畫面上的位置與強度 */
  update(w: number, h: number, sx: number, sy: number, k: number, t: number) { const U = this.pass.uniforms; w = Math.max(1, w); h = Math.max(1, h); /* 視窗縮到最小時是 0 */ U.uPx.value.set(1 / w, 1 / h); U.uS.value.set(sx, sy, k); U.uA.value = w / h; U.uT.value = t % 60; }
}
