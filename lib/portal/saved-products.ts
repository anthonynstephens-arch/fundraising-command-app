export type Club = {id:string;slug:string;name:string;collections:string[]}
export type Listing = {campaign_id:string;shopify_product_id:string}
const numeric=(id:string)=>String(id||'').split('/').pop()
const label=(club:Club)=>club.slug==='manakoa-volleyball'?'Volleyball':club.slug==='manakoa-flag-football'?'Flag Football':club.name

// Draft destinations can predate the store selector. Active products can also
// be in a second club's catalog even when they were created from the first.
export function storeAssignment(product:any,record:any,clubs:Club[],listings:Listing[]){
  const targets=record.destinations?.length?record.destinations:[{campaignId:record.campaignId,collectionId:record.collectionId}]
  const intended=clubs.filter(club=>targets.some((t:any)=>t.collectionId&&club.collections.includes(numeric(t.collectionId)!)) ||
    (!record.destinations?.length && (record.storeDestination==='both'||club.slug==='manakoa-'+record.storeDestination)))
  const active=product.status==='ACTIVE'?clubs.filter(club=>listings.some(row=>row.campaign_id===club.id&&numeric(row.shopify_product_id)===numeric(product.id))):[]
  const assigned=clubs.filter(c=>intended.includes(c)||active.includes(c))
  const destination=assigned.length===2?'both':assigned[0]?.slug.replace(/^manakoa-/,'')||''
  return {assignedStores:assigned.map(label),liveStores:active.map(label),destination,
    campaignIds:[...new Set([...assigned.map(c=>c.id),...targets.map((d:any)=>d.campaignId)].filter(Boolean))] as string[]}
}

// One saved source per fit and color, independent of the number of sizes.
// Old single-color products have no garments array and no Fit option.
export function savedViews(record:any) {
  const d=record.design
  if(!d?.shopifyProductId || !d.garmentColor || !Object.keys(d.proofImages||{}).length)
    throw Error('This product does not have its original design. Contact Detroit Decal for help.')
  const rows=d.garments?.length?d.garments:[{fit:'',productId:d.shopifyProductId,colors:[d.garmentColor]}]
  const views:Array<{fit:string;color:string;title:string;productId:string;variantId:string}>=[]
  for(const row of rows)for(const color of row.colors){
    const primary=row.productId===d.shopifyProductId && color===d.garmentColor
    const match=record.pricing?.find((v:any)=>v.sourceProductId===row.productId && v.title.startsWith(row.fit+' / '+color+' / '))
    const saved=d.variantPreviews?.find((p:any)=>p.confirmed && p.productId===row.productId && p.fit===row.fit && p.color===color)
    const variantId=saved?.variantId || (primary && d.shopifyVariantId) || match?.sourceVariantId
    if(!variantId || !record.pricing?.some((p:any)=>p.sourceVariantId===variantId && (!p.sourceProductId||p.sourceProductId===row.productId)))
      throw Error('The original variant for '+[row.fit,color].filter(Boolean).join(' · ')+' could not be found.')
    views.push({fit:row.fit,color,title:row.title || (primary?d.productTitle:row.fit),productId:row.productId,variantId})
  }
  const first=views.findIndex(v=>v.productId===d.shopifyProductId&&v.color===d.garmentColor)
  if(first<0)throw Error('The original proof does not match the saved garment.')
  views.unshift(...views.splice(first,1))
  return views
}

function moveObjects(original:any[],proposed:any[]){
  if(!Array.isArray(original)||!original.length||!Array.isArray(proposed)||proposed.length!==original.length)
    throw Error('The saved artwork layers have changed. Reopen the editor.')
  return original.map((layer,i)=>{
    const next=proposed[i]
    const {left,top,scaleX,scaleY}=next||{}
    if(![left,top,scaleX,scaleY].every(Number.isFinite) || Math.abs(left)>1200 || Math.abs(top)>1440 ||
      scaleX<=0 || scaleY<=0 || scaleX>1000 || scaleY>1000 ||
      Math.abs(scaleX*layer.scaleY-scaleY*layer.scaleX)>0.001*Math.max(1,layer.scaleX,layer.scaleY) ||
      next.type!==layer.type || next.ddUrl!==layer.ddUrl || next.src!==layer.src)
      throw Error('Only the position and proportional size of the original artwork can be changed.')
    // Never replace artwork, text, layers, source files or print methods from a browser request.
    return {...layer,left,top,scaleX,scaleY}
  })
}

export function revisePlacement(record:any, input:any, actorId:string){
  const original=record.design
  const views=savedViews(record)
  const sides=Object.keys(original.proofImages)
  if(!/^DD-\d{8}-[A-Za-z0-9]+$/.test(input.designId||'')||input.designId.length>40||input.designId===original.designId||
    !Array.isArray(input.layouts)||input.layouts.length!==views.length)
    throw Error('Save a proof for each garment before updating this product.')
  const layouts=views.map(({fit,color,productId,variantId})=>{
    const next=input.layouts.find((p:any)=>p.fit===fit&&p.color===color&&p.productId===productId&&p.variantId===variantId)
    const saved=original.variantPreviews?.find((p:any)=>p.confirmed&&p.fit===fit&&p.color===color&&p.productId===productId)
    if(!next?.confirmed || Object.keys(next.proofImages||{}).length!==sides.length)
      throw Error('Review every fit, color and decorated side before saving.')
    const proofImages:Record<string,string>={},placements:Record<string,any>={},printDimensions:Record<string,any>={}
    for(const side of sides){
      const source=saved?.placements?.[side] || original.placements?.[side]
      const url=next.proofImages[side]
      const dimensions=next.printDimensions?.[side]
      const sleeve=side.endsWith('Sleeve')
      if(!['front','back','leftSleeve','rightSleeve'].includes(side)||!['Printing','Embroidery'].includes(source?.decorationMethod)||
         (next.placements?.[side]?.decorationMethod && next.placements[side].decorationMethod!==source.decorationMethod)||
         typeof url!=='string'||!/^https:\/\/xdlgfhoirpcivtxlxmec\.supabase\.co\/storage\/v1\/object\/public\/design-assets\/proof\/[\d-]+\/[\da-f-]+\.png$/i.test(url)||
         !Number.isFinite(dimensions?.widthIn)||!Number.isFinite(dimensions?.heightIn)||dimensions.widthIn<=0||dimensions.heightIn<=0||
         dimensions.widthIn>(sleeve?4:14)+0.001||dimensions.heightIn>(sleeve?4:16)+0.001)
        throw Error('Check the saved proof and artwork dimensions for '+[fit,color,side].filter(Boolean).join(' · ')+'.')
      const objects=moveObjects(source.objects,next.placements?.[side]?.objects)
      if(saved && url===saved.proofImages[side] && (JSON.stringify(objects)!==JSON.stringify(source.objects) ||
         dimensions.widthIn!==saved.printDimensions[side].widthIn||dimensions.heightIn!==saved.printDimensions[side].heightIn))
        throw Error('Confirm the changed artwork to generate its updated proof.')
      placements[side]={...source,objects}
      proofImages[side]=url
      printDimensions[side]={widthIn:dimensions.widthIn,heightIn:dimensions.heightIn}
    }
    return {fit,color,productId,variantId,confirmed:true,proofImages,placements,printDimensions,url:proofImages.front||proofImages[sides[0]]}
  })
  const main=layouts[0]
  const design={...original,designId:input.designId,proofImages:main.proofImages,placements:main.placements,
    printDimensions:main.printDimensions,variantPreviews:layouts}
  const previews=layouts.map(({fit,color,url,proofImages})=>({fit,color,url,proofImages}))
  const result={...record,design,previews,previousDesignId:original.designId,
    placementUpdatedAt:new Date().toISOString(),placementUpdatedBy:actorId}
  if(JSON.stringify(result).length>500000)throw Error('These proofs exceed the saved product size limit. No changes were made.')
  return result
}
