import {unstable_cache} from 'next/cache'
import sharp from 'sharp'
import {createAdminClient} from '@/lib/supabase/admin'
import {storeAllowed} from '@/lib/public/store-password'
import {manakoaArtwork,manakoaSource,frontPlacement,type PreviewRecord} from '@/lib/public/manakoa-preview'
import {shopifyGraphQL,toShopifyGid} from '@/lib/shopify/admin'

export const runtime='nodejs'

const query=`query ManakoaPreview($id: ID!) {
  productVariant(id: $id) {
    id title selectedOptions { name value }
    product {
      id status
      record: metafield(namespace: "fundraiser_builder", key: "record") { jsonValue }
    }
    blank: metafield(namespace: "fundraiser_builder", key: "blank_variant") {
      reference {
        ... on ProductVariant {
          id product { id } selectedOptions { name value }
          media(first: 1) { nodes { preview { image { url } } } }
        }
      }
    }
  }
}`
type Option={name:string;value:string}
type Source={
  id:string;product:{id:string};selectedOptions:Option[]
  media:{nodes:{preview?:{image?:{url:string}}}[]}
}
type Variant={
  id:string;title:string;selectedOptions:Option[]
  product:{id:string;status:string;record?:{jsonValue:PreviewRecord}}
  blank?:{reference?:Source}
}

async function readImage(url:string) {
  const response=await fetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)})
  if (!response.ok || !/^image\/(png|jpeg|webp)/i.test(response.headers.get('content-type')||'') ||
    Number(response.headers.get('content-length'))>16_000_000) throw Error('Preview source unavailable')
  const bytes=Buffer.from(await response.arrayBuffer())
  if (bytes.length>16_000_000) throw Error('Preview source too large')
  return bytes
}

// Only cache the scaled print, never send the production artwork to the client.
const print=unstable_cache(async (url:string,width:number,height:number)=>{
  const png=await sharp(await readImage(url),{limitInputPixels:50_000_000})
    .resize(width,height,{fit:'fill'}).png().toBuffer()
  return png.toString('base64')
},['manakoa-front-print-v1'],{revalidate:86400})

// Look up only the assigned variant IDs. Rebuilding the entire store and its
// sales report for each color made a single preview take several seconds.
const assignments=unstable_cache(async (club:string)=>{
  const db=createAdminClient()
  const {data:campaign,error}=await db.from('campaigns').select('id,organization_id')
    .eq('slug','manakoa-'+club).neq('campaign_type','designer').in('status',['active','completed']).maybeSingle()
  if (error) throw error
  if (!campaign) return null
  const {data, error:assignmentError}=await db.from('campaign_products').select('shopify_product_id,shopify_variant_id')
    .eq('campaign_id',campaign.id).eq('is_active',true)
  if (assignmentError) throw assignmentError
  const products:Record<string,string>={}
  for (const row of data??[]) products[String(row.shopify_variant_id)]=String(row.shopify_product_id)
  return {organizationId:String(campaign.organization_id),products}
},['manakoa-preview-assignments-v1'],{revalidate:30})

const flatFronts=unstable_cache(async (id:string)=>{
  type Page={product:{media:{nodes:{image?:{url:string}}[];pageInfo:{hasNextPage:boolean;endCursor:string|null}}}|null}
  const fronts:Record<string,string>={}
  let after:string|null=null
  do {
    const page:Page=await shopifyGraphQL<Page>(`query ManakoaHoodieFronts($id:ID!,$after:String){
  product(id:$id){
    media(first:100,after:$after){
      nodes{...on MediaImage{image{url}}}
      pageInfo{hasNextPage endCursor}
    }
  }
}`,{id,after})
    const media=page.product?.media
    if(!media)break
    for(const {image} of media.nodes){
      const color=image?.url.match(/\/SF500_([a-z0-9_-]+)_flat_front\.jpg(?:\?|$)/i)?.[1]
      if(color && image)fronts[color.toLowerCase().replace(/[^a-z0-9]/g,'')]=image.url
    }
    after=media.pageInfo.hasNextPage ? media.pageInfo.endCursor : null
  }while(after)
  return fronts
},['manakoa-sf500-flats-v1'],{revalidate:86400})

const previewSource=unstable_cache(async (id:string,productId:string,organizationId:string)=>{
  const {productVariant:v}=await shopifyGraphQL<{productVariant:Variant|null}>(query,{id:toShopifyGid('ProductVariant',id)})
  const record=v?.product.record?.jsonValue, blank=v?.blank?.reference
  if (!v || v.product.status!=='ACTIVE' || v.product.id!==toShopifyGid('Product',productId) ||
    !record || !blank) return null
  const art=manakoaArtwork(record,organizationId), source=manakoaSource(record,v)
  const color=blank.selectedOptions.find(o=>/^colou?r$/i.test(o.name))?.value
  if (!art || !source || source.variantId!==blank.id || source.productId!==blank.product.id ||
    source.color!==color) return null
  const photo=source.flatStyle==='SF500'
    ? (await flatFronts(blank.product.id))[color.toLowerCase().replace(/[^a-z0-9]/g,'')]
    : blank.media.nodes[0]?.preview?.image?.url
  if (!photo?.startsWith('https://cdn.shopify.com/s/files/')) return null

  return {photo,art,style:source.flatStyle,revision:String(Date.parse(record.updatedAt))}
},['manakoa-preview-source-v2'],{revalidate:60})

const render=unstable_cache(async (photo:string,art:NonNullable<ReturnType<typeof manakoaArtwork>>,style?:string)=>{
  const [garment,logo]=await Promise.all([readImage(photo),print(art.url,art.width,art.height)])
  const original=sharp(garment,{limitInputPixels:30_000_000})
  const front=style
    ? await original.trim({background:'#fff',threshold:5}).resize(1080,1296,{fit:'contain',background:'#fff'}).png().toBuffer()
    : await original.resize(1200,1440,{fit:'contain',background:'#fff'}).png().toBuffer()
  const preview=await sharp({create:{width:1200,height:1440,channels:3,background:'#fff'}})
    .composite([{input:front,gravity:'center'},{input:Buffer.from(logo,'base64'),...frontPlacement(style,art)}])
    .webp({quality:88}).toBuffer()
  return preview.toString('base64')
},['manakoa-front-preview-v3'],{revalidate:86400})

export async function GET(_request:Request,{params}:{params:Promise<{club:string;photo:string}>}) {
  const {club,photo}=await params
  const match=/^(\d{6,18})-(\d{13})\.webp$/.exec(photo)
  const missing=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}})
  if (!match || (club!=='volleyball' && club!=='flag-football')) return missing()
  const [,id,revision]=match
  try {
    const clubProducts=await assignments(club)
    if (!clubProducts?.products[id] || !await storeAllowed(clubProducts.organizationId)) return missing()
    const source=await previewSource(id,clubProducts.products[id],clubProducts.organizationId)
    if (!source || source.revision!==revision) return missing()
    const preview=await render(source.photo,source.art,source.style)
    return new Response(new Uint8Array(Buffer.from(preview,'base64')),{
      headers:{'Content-Type':'image/webp','Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'}
    })
  } catch {
    console.error('Unable to render Manakoa product preview',id)
    return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}})
  }
}
