/** Physically motivated visual-only light response. Direct sun direction/exposure is unchanged:
 * this computes indirect sky, ground bounce and IBL, shared by ships and terrain. */
export type RGB=[number,number,number];
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export type EnvironmentInput={home:boolean;alt:number;sunCos:number;day:number;air:number;thick:number;hasAtmosphere:boolean;sky?:readonly number[];ground?:readonly number[]};
export type EnvironmentFill={sky:RGB;ground:RGB;intensity:number;environment:number;twilight:number;lowLight:number};
export function environmentFill(p:EnvironmentInput):EnvironmentFill{
 const h=Math.max(0,p.alt),day=clamp(p.day),air=clamp(p.air),thick=clamp(p.thick),s=Math.max(-1,Math.min(1,p.sunCos));
 const dusk=p.hasAtmosphere?Math.exp(-(((s+.035)/.17)**2)):0;
 if(p.home){
  const cool=air,flat=clamp(h/60_000);
  return {sky:[.055+.32*cool+.025*dusk,.09+.46*cool+.016*dusk,.165+.72*cool],ground:[.37+.09*flat,.32+.12*flat,.27+.19*flat],intensity:.18+day*(1.65+air*.74)+dusk*.32,environment:.045+day*(.29+air*.65)+dusk*.04,twilight:dusk,lowLight:0};
 }
 const lo=Math.exp(-h/80_000),local=p.hasAtmosphere?clamp((s+.18)/.6)*thick:0,ground=p.ground??[.62,.6,.57],sky=p.sky??[.35,.48,.72];
 // In vacuum no synthetic atmosphere is added. The parent planet's directional reflected
 // light remains in the original game path; a low cold fill preserves a readable silhouette.
 const d=clamp((s+.22)/.185),lowLight=p.hasAtmosphere?0:(1-d*d*(3-2*d))*Math.exp(-h/1400);
 // Low-light camera assistance: brighten only nearby geometry with cold ambient display fill.
 // It has no directional sun component, simulation output, or effect in orbit/daylight.
 const rgb:RGB=p.hasAtmosphere?[sky[0]*(.055+local*.9),sky[1]*(.055+local*.9),sky[2]*(.065+local*.93)]:[.033+.16*lowLight,.045+.22*lowLight,.071+.32*lowLight];
 return {sky:rgb,ground:[ground[0]*lo*.89,ground[1]*lo*.89,ground[2]*lo*.88],intensity:.2+Math.max(day,local)*1.65+dusk*.22+lowLight*.46,environment:.022+day*.14+local*.45+lowLight*.075,twilight:dusk,lowLight};
}

