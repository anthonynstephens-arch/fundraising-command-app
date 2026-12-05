import 'server-only'
import {createAdminClient} from '@/lib/supabase/admin'
import {storeAllowed} from '@/lib/public/store-password'
import {productBuilderBrand} from '@/lib/branding/product-builder'
import {shopifyGraphQL} from '@/lib/shopify/admin'

export async function designStore(slug:string) {
  const db=createAdminClient()
  const {data,error}=await db.from('campaigns').select('id,name,slug,organization_id,status,starts_at,ends_at,organizations!inner(slug,is_active)').eq('slug',slug).maybeSingle()
  if(error)throw error
  const org:any=Array.isArray(data?.organizations)?data.organizations[0]:data?.organizations
  if(!data||data.status!=='active'||!org?.is_active||!productBuilderBrand(org.slug)||!await storeAllowed(data.organization_id,slug))return null
  if((data.starts_at&&Date.parse(data.starts_at)>Date.now())||(data.ends_at&&Date.parse(data.ends_at)<Date.now()))return null
  return data
}
export async function graphicsFor(org:string) {
  const {data,error}=await createAdminClient().from('organization_graphics')
    .select('id,name,url,collection_name,placement_note,print_width_inches,garment_placement').eq('organization_id',org).eq('storefront_enabled',true).is('deleted_at',null).order('name')
  if(error)throw error
  return data||[]
}
const fee=()=>Number(process.env.CUSTOMIZER_DECORATION_LOCATION_FEE||5)
export const printedPrice=(price:string)=>Math.round((Number(price)+fee())*100)/100
const handle=()=>process.env.SHOPIFY_CUSTOMIZABLE_COLLECTION_HANDLE||'customizable-apparel'
export async function garments(cursor:string|null) {
  const data=await shopifyGraphQL(`query($handle:String!,$after:String){collectionByHandle(handle:$handle){products(first:24,after:$after){nodes{id title status featuredImage{url}} pageInfo{hasNextPage endCursor}}}}`,{handle:handle(),after:cursor})
  if(!data.collectionByHandle)throw Error('Garment catalog is unavailable.')
  const page=data.collectionByHandle.products
  return {products:page.nodes.filter((p:any)=>p.status==='ACTIVE'),cursor:page.pageInfo.hasNextPage?page.pageInfo.endCursor:null}
}
export async function garmentOptions(productId:string,locations=1) {
  if(!Number.isInteger(locations)||locations<1||locations>4)throw Error("Choose one to four print locations.")
  const lookup=await shopifyGraphQL('query($handle:String!){collectionByHandle(handle:$handle){id}}',{handle:handle()})
  const variants:any[]=[]
  let after:string|null=null,product:any
  do{
    const result:any=await shopifyGraphQL(`query($id:ID!,$collection:ID!,$after:String){product(id:$id){id title status inCollection(id:$collection) featuredImage{url} variants(first:250,after:$after){nodes{id title selectedOptions{name value} availableForSale price image{url}} pageInfo{hasNextPage endCursor}}}}`,{id:productId,collection:lookup.collectionByHandle.id,after})
    product=result.product
    if(!product?.inCollection||product.status!=='ACTIVE')throw Error('Choose a garment in this catalog.')
    variants.push(...product.variants.nodes.filter((v:any)=>v.availableForSale).map((v:any)=>({id:v.id,title:v.title,color:v.selectedOptions.find((o:any)=>/colou?r/i.test(o.name))?.value,price:Math.round((printedPrice(v.price)+(locations-1)*fee())*100)/100,image:v.image?.url||product.featuredImage?.url})))
    after=product.variants.pageInfo.hasNextPage?product.variants.pageInfo.endCursor:null
  }while(after)
  return {id:product.id,title:product.title,variants}
}
