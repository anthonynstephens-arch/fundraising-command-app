import {unstable_cache} from 'next/cache'
import sharp from 'sharp'
import {createAdminClient} from '@/lib/supabase/admin'
import {storeAllowed} from '@/lib/public/store-password'
import {member} from '@/lib/manakoa/server'
import {canOfferPlayerBack,exactBackPhoto,legacyBackBlank,legacyBackColor,norm,type BackPhoto} from '@/lib/manakoa/back-print'
import {shopifyGraphQL,toShopifyGid} from '@/lib/shopify/admin'

export const runtime='nodejs'
export const dynamic='force-dynamic'
type Option={name:string;value:string}
type Source={id:string;product:{id:string;title:string};selectedOptions:Option[];media:{nodes:{preview?:{image?:BackPhoto}}[]}}
type Variant={id:string;title:string;selectedOptions:Option[];product:{id:string;title:string;status:string;record?:{jsonValue:any};media:{nodes:{image?:BackPhoto}[];pageInfo:{hasNextPage:boolean}}};blank?:{reference?:Source}}
const option=(options:Option[],name:RegExp)=>options.find(o=>name.test(o.name))?.value||''
const query=`query PlayerBackVariant($id:ID!){
 productVariant(id:$id){
  id title selectedOptions{name value}
  product{id title status record:metafield(namespace:"fundraiser_builder",key:"record"){jsonValue} media(first:100){nodes{... on MediaImage{image{url altText}}} pageInfo{hasNextPage}}}
  blank:metafield(namespace:"fundraiser_builder",key:"blank_variant"){reference{... on ProductVariant{id product{id title} selectedOptions{name value} media(first:1){nodes{preview{image{url altText}}}}}}}
 }
}`
const mediaFor=unstable_cache(async(id:string)=>{
 const result:BackPhoto[]=[]
 let after:string|null=null
 do{
  const page:{product:{media:{nodes:{image?:BackPhoto}[];pageInfo:{hasNextPage:boolean;endCursor:string|null}}}|null}=await shopifyGraphQL(`query PlayerBackMedia($id:ID!,$after:String){product(id:$id){media(first:100,after:$after){nodes{... on MediaImage{image{url altText}}} pageInfo{hasNextPage endCursor}}}}`,{id,after})
  if(!page.product)return []
  for(const node of page.product.media.nodes)if(node.image)result.push(node.image)
  after=page.product.media.pageInfo.hasNextPage?page.product.media.pageInfo.endCursor:null
 }while(after)
 return result
},['manakoa-player-back-media-v1'],{revalidate:3600})

const sourceFor=unstable_cache(async(id:string,productId:string,org:string)=>{
 const {productVariant:v}=await shopifyGraphQL<{productVariant:Variant|null}>(query,{id:toShopifyGid('ProductVariant',id)})
 if(!v||v.product.id!==toShopifyGid('Product',productId)||v.product.status!=='ACTIVE')return null
 const record=v.product.record?.jsonValue
 if(v.product.media.pageInfo.hasNextPage||!canOfferPlayerBack(v.product.id,v.product.title,record,v.product.media.nodes.flatMap(n=>n.image?[n.image]:[])))return null
 const color=option(v.selectedOptions,/^colou?r$/i),fit=option(v.selectedOptions,/^fit$/i)
 if(!color)return null
 const blank=v.blank?.reference
 let blankId=legacyBackBlank(productId,fit),frontUrl:string|undefined,blankTitle=v.product.title
 if(blank){
  if(norm(option(blank.selectedOptions,/^colou?r$/i))!==norm(color))return null
  const row=record?.pricing?.find((r:any)=>r.title===v.title)
  if(record?.organizationId!==org||!row||row.sourceVariantId!==blank.id||
    (row.sourceProductId&&row.sourceProductId!==blank.product.id))return null
  const garment=record.design?.garments?.find((g:any)=>g.fit===fit)
  if(garment&&garment.productId!==blank.product.id)return null
  blankId=blank.product.id.split('/').pop()||null
  frontUrl=blank.media.nodes[0]?.preview?.image?.url
  blankTitle=blank.product.title
 }
 if(!blankId)return null
 const photo=exactBackPhoto(await mediaFor(toShopifyGid('Product',blankId)!),blank?color:legacyBackColor(blankId,color),frontUrl)
 return photo?{url:photo.url,flat:photo.flat,hood:/hood/i.test(blankTitle)}:null
},['manakoa-player-back-source-v1'],{revalidate:60})

async function readImage(url:string){
 const r=await fetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)})
 if(!r.ok||!/^image\/(png|jpeg|webp)/i.test(r.headers.get('content-type')||'')||Number(r.headers.get('content-length'))>16_000_000)throw Error('Image unavailable')
 const b=Buffer.from(await r.arrayBuffer())
 if(b.length>16_000_000)throw Error('Image too large')
 return b
}
const base=unstable_cache(async(url:string,flat:boolean)=>{
 let image=sharp(await readImage(url),{limitInputPixels:40_000_000}).rotate().flatten({background:'#fff'})
 if(flat)image=image.trim({background:'#fff',threshold:5})
 const result=await image.resize(1080,1296,{fit:'inside'}).png().toBuffer({resolveWithObject:true})
 return {png:result.data.toString('base64'),width:result.info.width,height:result.info.height}
},['manakoa-player-back-base-v1'],{revalidate:86400})

export async function GET(request:Request,{params}:{params:Promise<{club:string;photo:string}>}){
 const {club,photo}=await params
 const id=photo.match(/^(\d{6,18})\.webp$/)?.[1]
 const missing=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}})
 if(!id||!['volleyball','flag-football'].includes(club))return missing()
 const personal=new URL(request.url).searchParams.get('personal')==='1'
 try{
  const db=createAdminClient()
  const {data:campaign,error}=await db.from('campaigns').select('id,organization_id,slug').eq('slug','manakoa-'+club).in('status',['active','completed']).neq('campaign_type','designer').maybeSingle()
  if(error)throw error
  if(!campaign||!await storeAllowed(campaign.organization_id,campaign.slug))return missing()
  const {data:assignment,error:assignmentError}=await db.from('campaign_products').select('shopify_product_id').eq('campaign_id',campaign.id).eq('shopify_variant_id',id).eq('is_active',true).maybeSingle()
  if(assignmentError)throw assignmentError
  if(!assignment)return missing()
  // Check the signed-in member before fetching any personal artwork.
  const player=personal?await member(campaign.id):null
  if(personal&&!player?.graphic)return missing()
  const source=await sourceFor(id,String(assignment.shopify_product_id).split('/').pop()!,campaign.organization_id)
  if(!source)return missing()
  const image=await base(source.url,source.flat)
  const left=Math.round((1200-image.width)/2),top=Math.round((1440-image.height)/2)
  const layers:{input:Buffer;left:number;top:number}[]=[{input:Buffer.from(image.png,'base64'),left,top}]
  if(personal){
   let artwork:Buffer
   const path=String(player!.graphic),prefix=campaign.id+'/'+player!.id+'/'
   const oldPrefix='https://cuzxnryslupnrlasntxl.supabase.co/storage/v1/object/public/store-designer-artwork/'+campaign.organization_id+'/'
   const isPng=(value:string)=>/^[a-f\d-]{36}\.png$/i.test(value)
   if(path.startsWith(prefix)&&isPng(path.slice(prefix.length))){
    const {data,error}=await db.storage.from('mk-private-art').download(path)
    if(error||!data||data.size>16_000_000)return missing()
    artwork=Buffer.from(await data.arrayBuffer())
   }else if(path.startsWith(oldPrefix)&&isPng(path.slice(oldPrefix.length)))artwork=await readImage(path)
   else return missing()
   // Fit to the upper back, below the neckline (or hood), not at the center of the torso.
   const art=await sharp(artwork,{limitInputPixels:40_000_000}).trim().resize(
    Math.round(image.width*(source.flat ? .40 : .34)),Math.round(image.height*.24),{fit:'inside'}
   ).png().toBuffer({resolveWithObject:true})
   layers.push({input:art.data,left:Math.round((1200-art.info.width)/2),top:Math.round(top+image.height*(source.hood ? .34 : source.flat ? .20 : .29))})
  }
  const result=await sharp({create:{width:1200,height:1440,channels:3,background:'#fff'}}).composite(layers).webp({quality:88}).toBuffer()
  return new Response(new Uint8Array(result),{headers:{'Content-Type':'image/webp','Cache-Control':personal?'private, no-store':'private, max-age=300','X-Content-Type-Options':'nosniff','Vary':'Cookie'}})
 }catch{console.error('Manakoa back preview unavailable',id);return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}})}
}
