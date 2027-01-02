import { Vector3 } from 'three';
// 所有著色器共用的大氣散射。單位：公里，原點在星球中心。
export const shared = { uCam: { value: new Vector3() }, uSun: { value: new Vector3() }, uTime: { value: 0 }, uClouds: { value: null as any }, uNoise: { value: null as any }, /** 同一張雜訊，過濾倍率低一些，只拿來算凹凸方向：畫面差不到 2/255，但快很多 */ uNoiseG: { value: null as any } };
export const SUN_E = 20;
export interface AirP { RP: number; HR: number; HM: number; RA: number; BR: number[]; BM: number[]; AMB: number[] }
export const HOME_AIR: AirP = { RP: 600, HR: 8, HM: 1.4, RA: 670, BR: [6.4, 14.6, 33].map(x => x * .84e-3), BM: [5.5e-3, 5.5e-3, 5.5e-3], AMB: [.055, .095, .17] };
const f3 = (a: number[]) => `vec3(${a.map(x => x.toFixed(6)).join(',')})`, fl = (x: number) => x.toFixed(4);
/** 每顆有空氣的天體各產生一份，常數直接寫進著色器 */
export const atmoGLSL = (A: AirP) => /* glsl */`
uniform vec3 uCam, uSun; uniform float uTime;
const float RP = ${fl(A.RP)}, HR = ${fl(A.HR)}, HM = ${fl(A.HM)}, RA = ${fl(A.RA)};
const vec3 BR = ${f3(A.BR)}, BM = ${f3(A.BM)}, AMB = ${f3(A.AMB)}; const float SUNE = ${SUN_E.toFixed(1)};
float chap(float X, float h, float c) {
  float k = sqrt(X + h);
  if (c >= 0.) return k / (k * c + 1.) * exp(-h);
  float x0 = sqrt(max(0., 1. - c * c)) * (X + h), k0 = sqrt(x0);
  return max(0., 2. * k0 * exp(min(X - x0, 40.)) - k / (1. - k * c) * exp(-h));
}
vec3 sunT(vec3 p) {
  float l=max(length(p),.0001),c=clamp(dot(p,uSun)/l,-1.,1.),h=max(l-RP,1e-4),r=RP+h;
  // Reserve a finite solar limb. The Chapman approximation alone is singular at the anti-solar pole;
  // an explicitly occulted ray cannot illuminate night-side clouds or terrain.
  // 用離地高度算，不用兩個幾乎相等的半徑相減：剛好在海平面時會算出無效值，海面就一直閃
  float horizon=-sqrt(h*(r+RP))/r,visibility=smoothstep(horizon-.004,horizon+.004,c);
  if(visibility<.00001)return vec3(0.);
  return visibility*exp(-(BR * HR * chap(RP / HR, h / HR, c) + BM * 1.1 * HM * chap(RP / HM, h / HM, c)));
}
vec2 hitS(vec3 o, vec3 d, float r) { float b = dot(o, d), c = dot(o, o) - r * r, q = b * b - c; if (q < 0.) return vec2(1e9, -1e9); q = sqrt(q); return vec2(-b - q, -b + q); }
vec3 scatter(vec3 o, vec3 d, float tmax, int N, out vec3 T) {
  vec2 hs = hitS(o, d, RA); float a = max(hs.x, 0.), b = min(hs.y, tmax);
  T = vec3(1.); if (b <= a) return vec3(0.);
  vec3 S = vec3(0.), M = vec3(0.), MS = vec3(0.); vec2 od = vec2(0.); float prev = 0.;
  bool inside = hs.x < 0.;
  for (int i = 0; i < N; i++) {
    float u = float(i + 1) / float(N); if (inside) u = u * u;
    float dt = (u - prev) * (b - a), t = a + (prev + u) * .5 * (b - a); prev = u;
    vec3 p = o + d * t; float h = max(length(p) - RP, 0.);
    vec2 dn = vec2(exp(-h / HR), exp(-h / HM)) * dt; od += dn * .5;
    vec3 av = exp(-(BR * od.x + BM * 1.1 * od.y)), at = av * sunT(p); od += dn * .5; MS += av * (BR * dn.x + BM * dn.y) * smoothstep(-.18, .5, dot(p, uSun) / length(p));
    S += at * dn.x; M += at * dn.y;
  }
  float mu = dot(d, uSun), g = .76;
  float pr = .0597 * (1. + mu * mu), pm = .1194 * (1. - g * g) * (1. + mu * mu) / ((2. + g * g) * pow(1. + g * g - 2. * g * mu, 1.5));
  T = exp(-(BR * od.x + BM * 1.1 * od.y));
  return SUNE * (S * BR * (pr + .035) + M * BM * pm) + MS * AMB;
}`;
export const ATMO_GLSL = atmoGLSL(HOME_AIR);
function chap(X: number, h: number, c: number) {
  const k = Math.sqrt(X + h); if (c >= 0) return k / (k * c + 1) * Math.exp(-h);
  const x0 = Math.sqrt(1 - c * c) * (X + h); return Math.max(0, 2 * Math.sqrt(x0) * Math.exp(Math.min(40, X - x0)) - k / (1 - k * c) * Math.exp(-h));
}
/** CPU 版陽光穿透率，給火箭的燈光用 */
export function sunColor(altM: number, cosSun: number, A = HOME_AIR) {
  const { HR, HM, RP, BR, BM } = A, h=Math.max(0,altM/1000),r=RP+h,c=Math.min(1,Math.max(-1,cosSun));
  const horizon=-Math.sqrt(Math.max(0,1-RP*RP/(r*r))),x=Math.min(1,Math.max(0,(c-horizon+.004)/.008)),visibility=x*x*(3-2*x);
  if(visibility<.00001)return [0,0,0];const a=HR*chap(RP/HR,h/HR,c),b=HM*chap(RP/HM,h/HM,c);
  return BR.map((x,i)=>visibility*Math.exp(-(x*a+BM[i]*1.1*b)));
}

/** 探照燈照在地面上：地面自己算光，要另外把這盞燈加進去。接在 gl_FragColor 後面，用得到 alb（地面顏色） */
export const LAMPLIGHT = /* glsl */`
        #if NUM_SPOT_LIGHTS > 0
        { vec3 lv = spotLights[0].position + vViewPosition; float ld = length(lv); lv /= max(ld, .01); float sp = getSpotAttenuation(spotLights[0].coneCos, spotLights[0].penumbraCos, dot(lv, spotLights[0].direction));
          if (sp > 0.) gl_FragColor.rgb += alb / PI * spotLights[0].color * sp * getDistanceAttenuation(max(ld, 2.), spotLights[0].distance, spotLights[0].decay) * clamp(dot(normal, lv) * .85 + .1, 0., 1.); }
        #endif`;
