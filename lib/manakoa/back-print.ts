// Shared checkout and preview policy. The fee is the existing $5 Shopify
// Imprint Location Fee variant, not a new retail price on the garment.
export const PLAYER_BACK_FEE_ID='53740166644005'
export const PLAYER_BACK_CENTS=500
export const backUnitPrice=(base:number,back?:string)=>base+(back?PLAYER_BACK_CENTS/100:0)
export const norm=(value:string)=>value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'')
export const legacyBackBlank=(id:string,fit:string)=>{
 const key=['10795968004389','10797688193317','10797689864485'].includes(id)?'pc':
  ['10797679247653','10797683474725'].includes(id)?'nike':null
 const index=["mens","womens","youth"].indexOf(norm(fit))
 return key&&index>=0?({pc:['10626382430501','10626444329253','10626454585637'],nike:['10626425422117','10626277966117','10626420506917']}[key][index]):null
}
// The legacy PC55 storefront calls this Black; all three verified PC55
// fits use SanMar's Jet Black (not Black Heather).
export const legacyBackColor=(blankId:string,color:string)=>
 ['10626382430501','10626444329253','10626454585637'].includes(blankId)&&norm(color)==='black'?'Jet Black':color
export type BackPhoto={url:string;altText?:string|null}
export function canOfferPlayerBack(id:string,title:string,record:unknown,images:BackPhoto[]){
 if(/\b(sticker|magnet|decal|bag|hat|beanie|headband|cap|shorts|pants|tote|water bottle)s?\b/i.test(title))return false
 if(!legacyBackBlank(id.split('/').pop()||id,"Men's")&&!/\b(tee|t-shirt|shirt|hoodie|sweatshirt|crewneck|long sleeve|polo|jacket|pullover|tank|jersey|crew neck)s?\b/i.test(title))return false
 const r=record as {design?:{proofImages?:Record<string,unknown>;placements?:Record<string,{objects?:unknown[]}>};previews?:{proofImages?:Record<string,unknown>}[]}|null
 const hasBack=(o:Record<string,unknown>|undefined)=>Object.keys(o||{}).some(k=>/^back(?:view)?$/i.test(norm(k))&&!!o?.[k])
 if(hasBack(r?.design?.proofImages)||r?.design?.placements?.back?.objects?.length||r?.previews?.some(p=>hasBack(p.proofImages)))return false
 return !images.some(p=>/(?:^|[—–-]\s*)back(?: view)?$/i.test(p.altText||'')||/(?:^|[-_])back(?:[-_.]|$)/i.test(filename(p.url)))
}
const filename=(url:string)=>decodeURIComponent(url.split(/[?#]/)[0].split('/').pop()||'')
const numericPhoto=(name:string)=>name.match(/^(\d+)_(?:om)?(?:[fbs]_)?fm(?:_[a-f0-9-]{36})?\.[a-z]+$/i)?.[1]
export function exactBackPhoto(images:BackPhoto[],color:string,frontUrl?:string,style?:string){
 const c=norm(color)
 if(!c)return null
 const id=frontUrl?numericPhoto(filename(frontUrl)):undefined
 const matches=images.flatMap(p=>{
  const f=filename(p.url), alt=(p.altText||'').trim()
  if(!p.url.startsWith('https://cdn.shopify.com/s/files/'))return []
  const supplierBack=f.match(/^([^_]+)_(.+?)_(flat|form|model)_back(?:[_-].*)?\.[a-z]+$/i)
  const altColor=alt.match(/^back[_\s-]+(.+)$/i)?.[1]??alt.match(/·\s*([^·]+)\s*·\s*back(?: view)?$/i)?.[1]
  if(altColor&&norm(altColor)!==c)return []
  if(supplierBack&&(!style||norm(supplierBack[1])===norm(style))&&norm(supplierBack[2])===c)
   return [{...p,flat:supplierBack[3].toLowerCase()!=='model',score:supplierBack[3].toLowerCase()==='flat'?5:supplierBack[3].toLowerCase()==='form'?4:2}]
  if(!/(?:^|[_-])(?:back|(?:om)?b)(?:[_-]|\.)/i.test(f)&&!altColor)return []
  if(altColor&&norm(altColor)===c||id&&numericPhoto(f)===id)
   return [{...p,flat:/flat|form/i.test(f),score:/flat|form/i.test(f)?4:1}]
  return []
 })
 return matches.sort((a,b)=>b.score-a.score)[0]||null
}
