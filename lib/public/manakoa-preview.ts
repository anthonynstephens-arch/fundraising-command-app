// Older builder listings saved one proof for all colors. Only reconstruct a
// simple, centered-origin print that can be reproduced from the stored canvas.
type Option = {name:string;value:string}
type Variant = {id:string;title:string;selectedOptions:Option[]}
type Print = {
  ddUrl:string;type:string;originX:string;originY:string;visible:boolean;opacity:number
  left:number;top:number;width:number;height:number;scaleX:number;scaleY:number
  angle:number;flipX:boolean;flipY:boolean;skewX:number;skewY:number
  cropX:number;cropY:number;filters?:unknown[];clipPath?:unknown
}
export type PreviewRecord = {
  updatedAt:string;organizationId:string
  previews?:unknown[]
  pricing?:{title:string;sourceVariantId:string;sourceProductId:string}[]
  design?:{
    shopifyProductId:string;garmentColor:string
    garments?:{fit:string;title?:string;productId:string;colors:string[]}[]
    placements?:{front?:{canvas:{width:number;height:number};objects:Print[]}}
  }
}

export function manakoaArtwork(record:PreviewRecord, organizationId:string) {
  const front=record?.design?.placements?.front
  if (!organizationId || record?.organizationId!==organizationId || !record.updatedAt ||
    front?.objects?.length!==1 || front.canvas?.width!==600 || front.canvas.height!==720) return
  const art=front.objects[0]
  if (art?.type!=='Image' || !art.visible || art.opacity!==1 || art.flipX || art.flipY ||
    art.angle || art.skewX || art.skewY || art.cropX || art.cropY || art.filters?.length || art.clipPath ||
    art.originX!=='center' || art.originY!=='center') return
  const prefix='https://cuzxnryslupnrlasntxl.supabase.co/storage/v1/object/public/store-designer-artwork/'+organizationId+'/'
  if (!art.ddUrl?.startsWith(prefix) || !/^[a-f\d-]+\.png$/i.test(art.ddUrl.slice(prefix.length))) return
  const width=Math.round(2*art.width*art.scaleX), height=Math.round(2*art.height*art.scaleY)
  const left=Math.round(2*art.left-width/2), top=Math.round(2*art.top-height/2)
  if (![width,height,left,top].every(Number.isSafeInteger) || width<1 || height<1 ||
    left<0 || top<0 || left+width>1200 || top+height>1440) return
  return {url:art.ddUrl,width,height,left,top}
}

export function manakoaSource(record:PreviewRecord, variant:Variant) {
  const fit=variant.selectedOptions.find(o=>o.name==='Fit')?.value
  const color=variant.selectedOptions.find(o=>o.name==='Color')?.value
  const design=record.design
  const garment=design?.garments?.find(g=>g.fit===fit)
  const row=record.pricing?.find(r=>r.title===variant.title)
  if (!design || !fit || !color || !garment?.colors?.includes(color) || !row?.sourceVariantId ||
    garment.productId!==row.sourceProductId) return
  const style=garment.title?.match(/\b(SF500B?)$/i)?.[1].toUpperCase()
  // A model shot and a flat garment have different chest coordinates. Use
  // one supplier view for the entire legacy set, including the default proof.
  const print=design.placements?.front?.objects?.[0]
  const chest=print && Math.abs(print.left-300)<=30 && print.top>=210 && print.top<=330
  const flatStyle=chest && !record.previews?.length && (style==='SF500' || style==='SF500B') ? style : undefined
  const primary=garment.productId===design.shopifyProductId && color===design.garmentColor
  if (primary && !flatStyle) return
  return {fit,color,productId:row.sourceProductId,variantId:row.sourceVariantId,flatStyle}
}

export function frontPlacement(style:string|undefined,art:{width:number;height:number;left:number;top:number}) {
  // Each flat is centered at 90% of the 1440px canvas height. These chest
  // centers account for the raised adult hood and folded youth hood.
  if (style!=='SF500' && style!=='SF500B') return {left:art.left,top:art.top}
  const centerY=72+1296*(style==='SF500' ? .456 : .345)
  return {left:Math.round((1200-art.width)/2),top:Math.round(centerY-art.height/2)}
}

export function manakoaPreviewMap(slug:string, organizationId:string, record:PreviewRecord, variants:Variant[]) {
  const urls=new Map<string,string>()
  if ((slug!=='manakoa-volleyball' && slug!=='manakoa-flag-football') ||
    !manakoaArtwork(record,organizationId) || !Array.isArray(record.pricing) ||
    !Array.isArray(record.design?.garments)) return urls
  const revision=Date.parse(record.updatedAt)
  if (!Number.isFinite(revision)) return urls
  // One request per fit and color. Selecting a size must keep the same photo.
  for (const variant of variants) {
    const source=manakoaSource(record,variant)
    if (!source) continue
    const key=JSON.stringify([source.fit,source.color])
    if (!urls.has(key)) urls.set(key,'/stores/play-manakoa/'+slug.slice(8)+'/preview/'+variant.id.split('/').pop()+'-'+revision+'.webp'+(source.flatStyle?'?view=flat-v1':''))
  }
  return urls
}
