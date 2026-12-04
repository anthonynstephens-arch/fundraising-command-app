import {validateDesign} from '@/lib/portal/product-builder'

export function approvedStudioDesign(value:any,graphics:any[]){
  const design=validateDesign(value)
  const graphicsByUrl=new Map(graphics.map(g=>[g.url,g]))
  const used=new Map<string,any>()
  const sides=Object.keys(design.proofImages)
  for(const [side,placement] of Object.entries(design.placements) as [string,any][]){
    if(!['front','back','leftSleeve','rightSleeve'].includes(side)||!Array.isArray(placement.objects)||placement.objects.length>24)throw Error('Invalid design placement.')
    if(!placement.objects.length)continue
    if(!sides.includes(side)||placement.decorationMethod!=='Printing')throw Error('Generate a printed proof for every decorated side.')
    for(const object of placement.objects){
      const graphic=graphicsByUrl.get(object.ddUrl)
      if(!graphic||object.ddType!=='image'||object.src!==graphic.url||!['Image','image'].includes(object.type))throw Error('Choose artwork approved by this store.')
      for(const key of ['left','top','scaleX','scaleY','width','height','angle'])if(typeof object[key]!=='number'||!Number.isFinite(object[key]))throw Error('Invalid artwork dimensions.')
      if(object.scaleX<=0||object.scaleY<=0||object.width<=0||object.height<=0)throw Error('Invalid artwork dimensions.')
      used.set(graphic.id,graphic)
    }
    const size=design.printDimensions?.[side]
    if(!size||![size.widthIn,size.heightIn].every(n=>Number.isFinite(n)&&n>0&&n<=24))throw Error('Artwork must fit within a 24-inch print area.')
  }
  for(const url of Object.values(design.proofImages)){
    const asset=new URL(url as string)
    if(asset.hostname!=='xdlgfhoirpcivtxlxmec.supabase.co'||!asset.pathname.startsWith('/storage/v1/object/public/design-assets/proof/'))throw Error('Save proofs through the apparel designer.')
  }
  if(!used.size)throw Error('Add approved artwork to your garment.')
  if(!Array.isArray(design.artworkFiles)||design.artworkFiles.some((url:string)=>!graphicsByUrl.has(url)))throw Error('Use approved store artwork.')
  return {design,graphics:[...used.values()],locations:sides.length}
}
