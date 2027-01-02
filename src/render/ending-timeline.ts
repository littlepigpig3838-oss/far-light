import type {Shot} from '../ui/scenes.ts';
export type EndingEvidence={towers:number;total:number;rescue:boolean;lost:boolean};
export function endingEvidence(best:Record<string,number>,now:EndingEvidence,first=false):EndingEvidence{
 if(best['end:snapshot'])return {total:now.total,towers:best['end:towers']??0,rescue:!!best['end:rescue'],lost:!!best['end:lost']};
 if(first){best['end:snapshot']=1;best['end:towers']=now.towers;best['end:rescue']=+now.rescue;best['end:lost']=+now.lost;}
 return {...now};
}
export function endingTimeline(base:Shot[],e:EndingEvidence):Shot[]{
 const more:string[]=[];
 if(e.towers>2)more.push(e.towers>=e.total?'六座塔都亮著。\n從這裡看過去，剛好連成一條回家的路。':`遠一點的地方，還有 ${e.towers-1} 盞燈也亮了。\n那是你走過的塔。`);
 if(e.rescue)more.push('對岸有一盞燈，亮得比別人早一點。\n是那艘小艇上的人。');
 if(e.lost)more.push('防波堤的盡頭留了一盞，沒有人站在旁邊。\n那是留給沒回來的人。');
 return [...base.slice(0,3).map(x=>({...x})),...more.map(t=>({shot:'answer',s:2.6+t.length*.115,t})),...base.slice(3).map(x=>({...x}))];
}
