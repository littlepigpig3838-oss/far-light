import {uses,civicName,installCivic,clearCivic,type CivicMode} from '../sim/civic-uses.ts'
import {catalog,capacity,type Town,type Lot} from '../sim/town.ts'
export function civicMenu(t:Town,l:Lot,send:(key:string,label:string)=>string,c=capacity(t)){
 if(!l.id||l.left||l.build?.pending||!t.study)return ''
 const modes=Object.entries(uses).filter(([,u])=>(u.k as readonly number[]).includes(l.k))
 if(!modes.length)return ''
 const fit=l.civic;const powered=fit&&c.civic.installed.includes(l.id);
 return '<details><summary>共用設施用途 · '+(fit?civicName(l):catalog[l.k][0])+'</summary>'+(fit?'<p>'+(fit.left>0?'剩餘 '+fit.left+' 技師工日（須通電與在職工程師）':fit.ready>t.age?'驗收待次日啟用':powered||fit.mode==='shelter'?'✓ 已驗收用途':'⌛ 等人力／供電／需求')+'</p>'+send('civicClear','恢復原用途（已用材料不退）'):'')+modes.map(([id,u])=>'<article><b>'+u.name+'</b><small>'+u.note+'</small>'+send('civic:'+id,(fit?.mode===id?'已選':'改裝')+' · '+u.kg.join('／')+' kg · '+u.days+' 日 · 額外 '+u.power+' 電')+'</article>').join('')+'</details>'
}
export function civicChoose(t:Town,kg:number[],l:Lot,key:string){return key==='civicClear'?clearCivic(t,l):installCivic(t,kg,l,key.slice('civic:'.length) as CivicMode)}
