export const STUDIO_ORIGIN = 'https://detroit-design-studio.vercel.app'
export const BUILDER_NAMESPACE = 'fundraiser_builder'
export function catalogImageUrl(value:unknown) {
  if(typeof value!=='string'||!value.trim())return null
  try { const url=new URL(value,STUDIO_ORIGIN);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null } catch { return null }
}
export function normalizeCatalogProduct(product:any) {
  const normalize=(image:any)=>{const url=catalogImageUrl(image?.url);return url?{...image,url}:null}
  return {...product,cardImage:normalize(product.cardImage),featuredImage:normalize(product.featuredImage)}
}
export function requireBuilderId(value: unknown) {
  if(typeof value !== 'string' || !/^[a-f0-9-]{36}$/i.test(value)) throw new Error('Invalid draft identifier.')
  return value
}
export function assetUrl(value: unknown) {
  if(typeof value !== 'string' || value.length>2048) throw new Error('Invalid artwork URL.')
  const url=new URL(value)
  if(url.protocol!=='https:' || url.username || url.password || !(url.hostname==='cdn.shopify.com'||url.hostname.endsWith('.supabase.co'))) throw new Error('Use artwork saved by the Design Studio.')
  return url.href
}
export function validateDesign(value:any) {
  if(!value || typeof value.designId!=='string' || !/^gid:\/\/shopify\/Product\/\d+$/.test(value.shopifyProductId||'')) throw new Error('Return a saved design from the customizer first.')
  if(JSON.stringify(value).length>500000) throw new Error('This design is too large to publish. Simplify it and try again.')
  const entries=Object.entries(value.proofImages||{})
  if(!entries.length || entries.length>4) throw new Error('Generate at least one decorated proof.')
  const allowed=new Set(['front','back','leftSleeve','rightSleeve'])
  for(const [key,url] of entries){
    if(!allowed.has(key))throw new Error('Invalid print placement.')
    assetUrl(url)
    const placement=value.placements?.[key]
    if(!Array.isArray(placement?.objects)||!placement.objects.length)throw new Error('Proof is missing its production artwork.')
    if(placement.decorationMethod!=='Printing' && placement.decorationMethod!=='Embroidery')
      throw new Error('Choose a supported decoration method for every proof.')
  }
  for(const [key,placement] of Object.entries(value.placements||{}) as [string,any][]) {
    if(placement?.objects?.some((object:any)=>object?.visible!==false) && !Object.hasOwn(value.proofImages,key))
      throw Error('Generate a proof for every decorated side.')
  }
  for(const url of value.artworkFiles||[])assetUrl(url)
  if(typeof value.garmentColor!=='string'||value.garmentColor.length>120)throw new Error('Choose a garment color.')
  return value
}
export function isHeadwear(product:{productType?:string}) {
  return /\b(?:headwear|caps?|hats?|beanies?|visors?)\b/i.test(product.productType||'')
}

export function hasHatCost(variant:any) {
  const cost=variant.inventoryItem?.unitCost
  return cost?.currencyCode==='USD' && typeof cost.amount==='string' && /^\d+(?:\.\d+)?$/.test(cost.amount) &&
    Number.isFinite(Number(cost.amount)) && Math.round(Number(cost.amount)*100)>0
}

// The embroidery charge covers the hat, even with more than one stitched side.
// Only the finished base goes into the manager quote and fundraising record.
export function embroideredHatPrice(variant:any,printedSides:number,retail:unknown,printFee:number) {
  const cost=variant.inventoryItem?.unitCost
  if(!hasHatCost(variant)) {
    throw Error('Check the Shopify unit cost for '+(variant.sku || variant.id)+'. A positive USD cost is required for embroidered hats.')
  }
  const decoration=12 + printedSides*printFee
  return contributionPrice(cost.amount,1,retail,decoration)
}

// Only native designer text qualifies for the text rate. Image lettering,
// vector groups and mixed layers count as one logo on that side.
function simpleText(placement:any) {
  return placement.decorationMethod==='Embroidery' && placement.objects.every((object:any)=>
    object?.ddType==='text' && /^(?:text|i-text|textbox)$/i.test(object.type) &&
    typeof object.text==='string' && object.text.trim().length>0 &&
    !object.src && !object.ddUrl && !object.objects)
}

export function decorationCounts(design:any) {
  const sides=Object.keys(design.proofImages).map(side=>design.placements[side])
  return {
    locations:sides.length,
    embroidered:sides.filter(p=>p.decorationMethod==='Embroidery').length,
    textOnly:sides.filter(simpleText).length,
  }
}

export function apparelPrice(variant:any,headwear:boolean,counts:ReturnType<typeof decorationCounts>,retail:unknown,printFee:number) {
  const {locations,embroidered,textOnly}=counts
  if(![locations,embroidered,textOnly].every(Number.isInteger) || locations<1 || locations>4 ||
    textOnly<0 || textOnly>embroidered || embroidered>locations)throw Error('Check your decoration locations.')
  const printed=locations-embroidered
  if(headwear && embroidered)return embroideredHatPrice(variant,printed,retail,printFee)
  const decoration=printed*printFee + textOnly*5 + (embroidered-textOnly)*9
  return contributionPrice(variant.price,1,retail,decoration)
}

export const MACAC_BASE_MULTIPLIER = 1
export function checkedGarmentProofs(design:any, variants:any[]) {
  const views=new Map<string,{fit:string;color:string;productId:string;ids:Set<string>}>()
  for(const variant of variants){
    const fit=variant.selectedOptions.find((v:any)=>v.name==='Fit')?.value
    const color=variant.selectedOptions.find((v:any)=>v.name==='Color')?.value
    const key=JSON.stringify([fit,color])
    if(!views.has(key))views.set(key,{fit,color,productId:variant.sourceProductId,ids:new Set()})
    views.get(key)!.ids.add(variant.id)
  }
  const all=Array.isArray(design.variantPreviews)?design.variantPreviews:[]
  if(views.size<2)return all.filter((row:any)=>views.has(JSON.stringify([row.fit,row.color])))
    .map((row:any)=>({fit:row.fit,color:row.color,url:assetUrl(row.url)}))
  const sides=Object.keys(design.proofImages)
  const main=sides.includes('front')?'front':sides[0]
  if(all.length!==views.size)throw Error('Return to the editor and confirm each fit and color before saving.')
  return [...views.values()].map(({fit,color,productId,ids})=>{
    const row=all.find((item:any)=>item?.fit===fit&&item.color===color&&item.productId===productId)
    if(!row?.confirmed || !ids.has(row.variantId) || Object.keys(row.proofImages||{}).length!==sides.length)
      throw Error('Confirm the placement on '+fit+' · '+color+' in the editor.')
    const proofImages:Record<string,string>={}
    for(const side of sides){
      const placement=row.placements?.[side], size=row.printDimensions?.[side]
      const sleeve=side.endsWith('Sleeve')
      if(!placement || placement.decorationMethod!==design.placements?.[side]?.decorationMethod || !Array.isArray(placement.objects)||!placement.objects.length||
        simpleText(placement)!==simpleText(design.placements[side])||
        !Number.isFinite(size?.widthIn)||!Number.isFinite(size?.heightIn)||size.widthIn<=0||size.heightIn<=0||
        size.widthIn>(sleeve?4:14)+0.001||size.heightIn>(sleeve?4:16)+0.001)
        throw Error('Check the '+side+' artwork and print size for '+fit+' · '+color+'.')
      proofImages[side]=assetUrl(row.proofImages[side])
      if(productId===design.shopifyProductId && color===design.garmentColor && proofImages[side]!==assetUrl(design.proofImages[side]))
        throw Error('The main proof has changed. Return to the editor and confirm the placement again.')
    }
    return {fit,color,url:proofImages[main],proofImages}
  })
}
export const MACAC_MARKUP_SHARE = 0.75
export function contributionPrice(blankPrice:unknown,locations:number,retailPrice:unknown,locationFee:number) {
  const blank=Number(blankPrice)
  if(!Number.isFinite(blank)||blank<0||!Number.isInteger(locations)||locations<1||!Number.isFinite(locationFee)||locationFee<0)throw new Error('Invalid product pricing.')
  const customizerCents=Math.round((blank+locations*locationFee)*100)
  const baseCents=Math.round(customizerCents*MACAC_BASE_MULTIPLIER)
  const retail=retailPrice===undefined?baseCents/100:Number(retailPrice)
  if(retailPrice===null||retailPrice===''||!Number.isFinite(retail)||retail<0||retail>10000)throw new Error('Enter a valid selling price.')
  const retailCents=Math.round(retail*100)
  if(retailCents<baseCents)throw new Error('Your selling price cannot be below the Detroit Decal base price.')
  return {customizerPrice:customizerCents/100,base:baseCents/100,price:retailCents/100,donation:Math.round((retailCents-baseCents)*MACAC_MARKUP_SHARE)/100}
}

// The catalog's variant prices already include the blank markup. Quote one
// printed location until the manager chooses a size, color and design.
export function catalogBasePrice(product:any,locationFee:number,locations=1) {
  const minimum=product.priceRange?.minVariantPrice
  const maximum=product.priceRange?.maxVariantPrice
  if(minimum?.currencyCode!=='USD' || !['string','number'].includes(typeof minimum.amount) || !String(minimum.amount).trim() ||
    !Number.isFinite(Number(minimum.amount)) || Number(minimum.amount)<0 ||
    !Number.isFinite(locationFee) || locationFee<0 || !Number.isInteger(locations) || locations<1 || locations>4)return null
  // A single unquotable garment should not prevent browsing other results.
  let base:number
  try { base=contributionPrice(minimum.amount,locations,undefined,locationFee).base }
  catch { return null }
  const varies=maximum?.currencyCode!=='USD'||Number(maximum.amount)!==Number(minimum.amount)
  return {base,varies}
}
export function builderContribution(record:any,campaignId:string,variant:{sku?:string|null;title:string;price?:string|number},allowBelowBase=false) {
  if(record?.campaignId!==campaignId&&!record?.destinations?.some((destination:{campaignId:string})=>destination.campaignId===campaignId))return null
  if(record.pricingVersion===2||record.pricingVersion===3){
    const pricing=record.pricing?.find((p:any)=>p.sku&&p.sku===variant.sku)||record.pricing?.find((p:any)=>p.title===variant.title)
    const price=variant.price===undefined?pricing?.price:Number(variant.price)
    if(!pricing||!Number.isFinite(pricing.base)||!Number.isFinite(price)||pricing.base<0||price<0)throw new Error('MACAC product is missing its saved size pricing. Review it before syncing.')
    const markupCents=Math.round(price*100)-Math.round(pricing.base*100)
    if(markupCents<0&&!allowBelowBase)throw new Error('Shopify selling price is below the saved base price.')
    return Math.round(Math.max(0,markupCents)*(record.pricingVersion===3?MACAC_MARKUP_SHARE:1))/100
  }
  return Number.isFinite(record.markup)&&record.markup>=0?record.markup:null
}

// Shopify preserves the source option order, which can put newly added sizes last.
export function apparelSizeRank(value: string | undefined) {
  const size = value?.trim().toUpperCase().replace(/\s+/g, '') || ''
  const standard = ['XXXS', 'XXS', 'XS', 'S', 'M', 'L', 'XL']
  const aliases: Record<string, string> = { XSMALL: 'XS', SMALL: 'S', MEDIUM: 'M', LARGE: 'L', XLARGE: 'XL' }
  const label = aliases[size] || size
  const rank = standard.indexOf(label)
  if (rank >= 0) return rank
  const extended = /^(\d{1,2})XL$/.exec(label)
  if (extended) return 5 + Number(extended[1])
  if (/^X{2,}L$/.test(label)) return 4 + label.length
  return 100
}
