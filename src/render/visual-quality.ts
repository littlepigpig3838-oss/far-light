export type Quality='low'|'balanced'|'cinema';
export type Motion='normal'|'reduced';
export type VisualSettings={quality:Quality,motion:Motion};
const key='far-light-visual-v1';
export const visualPreset=(quality:Quality)=>({
 low:{samples:0,bloomScale:.55,bloom:.14,radius:.36,shadow:1024,minRatio:.55,maxRatio:1,grain:.12,sharpen:.19,glare:.65,vignette:.045,particle:.55},
 balanced:{samples:4,bloomScale:.85,bloom:.22,radius:.5,shadow:2048,minRatio:.6,maxRatio:1.5,grain:.25,sharpen:.25,glare:.85,vignette:.07,particle:1},
 cinema:{samples:4,bloomScale:1,bloom:.27,radius:.62,shadow:2048,minRatio:.7,maxRatio:1.5,grain:.38,sharpen:.22,glare:1,vignette:.11,particle:1.25}
}[quality]);
export function parseVisual(raw:string|null,preferReduced=false):VisualSettings{
 let v:Partial<VisualSettings>={};try{const a=JSON.parse(raw??'{}');if(a&&typeof a==='object')v=a;}catch{}
 return {quality:v.quality==='low'||v.quality==='cinema'?v.quality:'balanced',motion:v.motion==='reduced'||v.motion==='normal'?v.motion:preferReduced?'reduced':'normal'};
}
let config:VisualSettings=parseVisual(null);
try{config=parseVisual(globalThis.localStorage?.getItem(key)??null,globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false);}catch{}
export const visualSettings=()=>({...config});
export const getVisualQuality=()=>config.quality;
export const reducedMotion=()=>config.motion==='reduced';
export function setVisualSettings(next:Partial<VisualSettings>){
 const before=config;config=parseVisual(JSON.stringify({...config,...next}));
 try{globalThis.localStorage?.setItem(key,JSON.stringify(config))}catch{}
 if(typeof window!=='undefined'&&(before.motion!==config.motion||before.quality!==config.quality))window.dispatchEvent(new CustomEvent('far-light-visual-change',{detail:visualSettings()}));
 return visualSettings();
}
export function renderRatio(q:Quality,dpr:number,ratio:number){const p=visualPreset(q),top=Math.min(Math.max(.55,dpr),p.maxRatio);return Math.min(top,Math.max(Math.min(top,p.minRatio),ratio));}
