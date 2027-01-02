export type Books={balance:number;opening:number;in:Record<string,number>;out:Record<string,number>};
type Wallet={funds:number;books?:Books};export const newBooks=(balance:number):Books=>({opening:balance,balance,in:{},out:{}});
function mark(b:Books,label:string,n:number){if(!Number.isFinite(n)||Math.abs(n)<1e-8)return;const group=n<0?b.out:b.in;group[label]=(group[label]??0)+Math.abs(n);b.balance+=n;}
export function reconcile(w:Wallet){const b=w.books??=newBooks(w.funds);mark(b,'其他已實收／實付',w.funds-b.balance);return b;}
export function cash(w:Wallet,label:string,n:number){if(!Number.isFinite(n))return;const b=reconcile(w);w.funds+=n;mark(b,label,n);}
export function readBooks(w:Wallet){const b=w.books?structuredClone(w.books):newBooks(w.funds);mark(b,'其他已實收／實付',w.funds-b.balance);return b;}
