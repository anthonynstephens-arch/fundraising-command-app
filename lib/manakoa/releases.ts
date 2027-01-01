export const looks=['Pill','Ticket','Pennant','Outline'] as const
export const colors={Grape:'#5826a5',Ink:'#161423',Ocean:'#0057a2',Emerald:'#00624f',Cherry:'#ab1745',Gold:'#ffce49'}
export type Rule={exclusive?:boolean,total?:number,sizes?:Record<string,number>,style?:typeof looks[number],color?:keyof typeof colors,pulse?:boolean}
export type Release={product:string,revision:number,rule:Rule,used:Record<string,number>}
export type Listing={id:string,title:string,image?:string,sizes:string[],release?:Release}
export const sizeOf=(options:{name:string,value:string}[])=>options.find(o=>/^size$/i.test(o.name))?.value||'One size'
export function remaining(r?:Release,size?:string){
 if(!r)return Infinity
 const {rule,used}=r
 if(rule.sizes){
  const left=(s:string)=>Math.max(0,(rule.sizes?.[s]||0)-(used[s]||0))
  return size?left(size):Object.keys(rule.sizes).reduce((n,s)=>n+left(s),0)
 }
 return rule.total===undefined?Infinity:Math.max(0,rule.total-Object.values(used).reduce((a,b)=>a+b,0))
}
export function parseRule(input:Rule,sizes:string[]):Rule{
 const r:Rule={}
 const count=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=2147483647
 if(input.exclusive===true)r.exclusive=true
 if(input.total!==undefined){
  if(input.sizes||!count(input.total))throw Error('Enter one whole-number stock cap.')
  r.total=input.total
 }else if(input.sizes){
  if(!sizes.length||sizes.some(s=>!count(input.sizes?.[s])))throw Error('Enter a whole number for each size. Use zero for unavailable sizes.')
  r.sizes=Object.fromEntries(sizes.map(s=>[s,input.sizes![s]]))
 }
 if(!Object.keys(r).length)return {}
 return {...r,style:looks.find(s=>s===input.style)||'Pill',color:input.color&&Object.hasOwn(colors,input.color)?input.color:'Grape',pulse:input.pulse===true}
}
