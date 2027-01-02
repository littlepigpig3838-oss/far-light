export type FilmSafety={paused:boolean;practice:boolean;map:boolean;eva:boolean;inside:boolean;dialog:boolean;editing:boolean;camera:boolean;manual:boolean;auto:boolean;thrust:number;throttle:number;speed:number;phase:string;rail:boolean;warp:boolean};
export function safeFilm(state:FilmSafety,menu:boolean){
 if(state.paused||state.practice||state.map||state.eva||state.inside||state.dialog||state.editing||state.camera||state.manual)return false;
 if(menu)return true;
 if(state.thrust>1e-6||state.throttle>1e-6||state.auto||state.warp)return false;
 return state.phase==='landed'?state.speed<.4:state.phase==='fly'&&state.rail;
}
