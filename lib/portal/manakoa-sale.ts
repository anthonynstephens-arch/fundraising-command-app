type Line={sku:string;price:number;base:number;sourceVariantId:string;title:string}
export function salePlan(record:any,mode:string,amount:string,originals:Record<string,string>){
 const lines:Line[]=record.pricing
 if(!lines?.length||!['percent','dollars','originals','end'].includes(mode))throw Error('Choose a sale action.')
 if(Boolean(record.manakoaSale)!==(mode==='end'))throw Error('End the existing sale first or refresh products.')
 const discount=Number(amount)
 if(['percent','dollars'].includes(mode)&&(!/^\d+(\.\d{1,2})?$/.test(amount)||discount<=0||(mode==='percent'&&discount>=100)))throw Error('Enter a valid discount.')
 return lines.map(p=>{
  const current=Math.round(Number(p.price)*100)
  const raw=mode==='originals'?originals?.[p.sku]:mode==='end'?record.manakoaSale.regular[p.sku]:p.price
  const regular=Math.round(Number(raw)*100)
  const next=mode==='end'?regular:mode==='originals'?current:mode==='percent'?Math.round(current*(1-discount/100)):current-Math.round(discount*100)
  if(!p.sku||!Number.isSafeInteger(regular)||regular<=0||regular>1000000||!Number.isSafeInteger(next)||next<=0||!Number.isFinite(Number(p.base)))throw Error('Check prices for '+p.title)
  if(mode==='originals'&&(!/^\d+(\.\d{1,2})?$/.test(String(raw))||regular<current))throw Error('Enter a regular price at least as high as the current price for '+p.title)
  if(mode!=='originals'&&mode!=='end'&&next>=regular)throw Error('Discount must reduce the price.')
  if(next<Math.round(Number(p.base)*100))throw Error(p.title+' would fall below the $'+Number(p.base).toFixed(2)+' minimum.')
  return {sku:p.sku,title:p.title,current:current/100,regular:regular/100,next:next/100,source:p.sourceVariantId}
 })
}
