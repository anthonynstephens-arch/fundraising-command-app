import {MACAC_MARKUP_SHARE} from '@/lib/portal/product-builder'

export type MarkupKind='off'|'percent'|'fixed'
export type Markup={kind:MarkupKind;units:number}
export type PricingRule=Markup & {revision:number;campaign_product_id:string|null}
export const noMarkup:PricingRule={kind:'off',units:0,revision:0,campaign_product_id:null}

// Keep fixed amounts in cents and percentages in basis points.
export function parseMarkup(kind:unknown,amount:unknown):Markup|null{
  if(kind==='off')return {kind,units:0}
  if((kind!=='percent'&&kind!=='fixed')||typeof amount!=='string'||!/^\d{0,5}(?:\.\d{1,2})?$/.test(amount.trim()))return null
  const units=Math.round(Number(amount)*100)
  return units>0&&units<=1000000?{kind,units}:null
}

export function designerBreakdown(base:number,rule:Markup){
  const baseCents=Math.round(base*100)
  if(!Number.isSafeInteger(baseCents)||baseCents<0||!Number.isInteger(rule.units)||rule.units<0||rule.units>1000000||
     !['off','fixed','percent'].includes(rule.kind))throw Error('Invalid designer price.')
  const markupCents=rule.kind==='percent'?Math.round(baseCents*rule.units/10000):rule.kind==='fixed'?rule.units:0
  const priceCents=baseCents+markupCents
  if(!Number.isSafeInteger(priceCents))throw Error('Invalid designer price.')
  const shareCents=Math.round(markupCents*MACAC_MARKUP_SHARE)
  return {baseCents,markupCents,priceCents,shareCents}
}

// Only these server-generated amounts are used for proceeds. Later rule changes
// and proof revisions must never reprice an open draft or a completed checkout.
export function pricedVariant<T extends {price:number}>(variant:T,rule:PricingRule){
  const amounts=designerBreakdown(variant.price,rule)
  if(rule.kind!=='off'&&!rule.campaign_product_id)throw Error('Missing designer attribution.')
  const pricing=rule.kind==='off'?null:{...amounts,kind:rule.kind,units:rule.units,revision:rule.revision,campaignProductId:rule.campaign_product_id}
  return {variant:{...variant,price:amounts.priceCents/100},pricing}
}

export function designContribution(snapshot:any,quantity:number,ordered:number){
  if(snapshot==null)return null
  if(!Number.isInteger(quantity)||quantity<1||!Number.isInteger(ordered)||ordered<1||
    !Number.isSafeInteger(snapshot.baseCents)||!Number.isSafeInteger(snapshot.shareCents)||
    !snapshot.campaignProductId||!['fixed','percent'].includes(snapshot.kind))throw Error('Invalid customer design attribution.')
  const amounts=designerBreakdown(snapshot.baseCents/100,snapshot)
  if(snapshot.markupCents!==amounts.markupCents||snapshot.priceCents!==amounts.priceCents||
     snapshot.shareCents!==amounts.shareCents)throw Error('Inconsistent customer design quote.')
  return {productId:snapshot.campaignProductId,amount:snapshot.shareCents*Math.min(ordered,quantity)/100}
}
