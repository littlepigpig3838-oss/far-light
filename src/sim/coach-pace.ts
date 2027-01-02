import type {Vessel} from './vessel.ts';import type {Step} from './steps.ts';
export function coastLesson(v:Vessel,step:Step|undefined|null){if(!step||step.key||!v.body.home||step.done(v))return false;
 const balloon=v.hasLift&&!v.aero.engines.length;
 if(balloon)return (v.deployed&&(v.phase==='fly'||v.phase==='pad'))||v.phase==='fly'&&v.chute==='open'&&!v.deployed&&v.radar()>25;
 return step.coast==='landing'&&v.phase==='fly'&&v.crew===0&&!v.thrustLater&&v.maxThrust()<=0&&(v.chute==='armed'||v.chute==='open')&&v.airVel().dot(v.up())<0&&v.radar()>25;
}
/** Original flight integrator at its normal small timesteps, no automatic control inputs.
 * Bound work per paint and stop ahead of touchdown and any new user decision. */
export function coastBatch(v:Vessel,step:Step,wall:number,until=Infinity){const stopAt=Math.min(v.t+Math.max(0,Math.min(.05,wall))*48,until),from=v.t,t0=performance.now();
 for(let i=0;i<64&&performance.now()-t0<9&&v.t+.0001<stopAt&&coastLesson(v,step);i++){const n=v.t;v.advance(Math.min(.1,stopAt-v.t));if(v.t<=n&&i>2)break;}
 return {elapsed:v.t-from,done:!coastLesson(v,step)||v.t>=until-.001};}
