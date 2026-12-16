import 'server-only'
import {customerDesignerChoice} from '@/lib/onboarding/public'
import {apparelPrice,isHeadwear,hasHatCost} from '@/lib/portal/product-builder'
import {designerBreakdown} from '@/lib/customer-design/pricing'
import type {PricingRule} from '@/lib/customer-design/pricing'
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
  // Resolve the organization from the authorized campaign, not the URL or client payload.
  const choice=await customerDesignerChoice(org.slug)
  if(choice==='disabled')return null
  return {...data,approvedArtworkOnly:choice==='enabled'}
}
export async function graphicsFor(org:string) {
  const {data,error}=await createAdminClient().from('organization_graphics')
    .select('id,name,url,collection_name,placement_note,print_width_inches,garment_placement').eq('organization_id',org).eq('storefront_enabled',true).is('deleted_at',null).order('name')
  if(error)throw error
  return data||[]
}
const fee=()=>Number(process.env.CUSTOMIZER_DECORATION_LOCATION_FEE||5)
const handle=()=>process.env.SHOPIFY_CUSTOMIZABLE_COLLECTION_HANDLE||'customizable-apparel'
export async function garments(cursor:string|null) {
  const data=await shopifyGraphQL(`query($handle:String!,$after:String){collectionByHandle(handle:$handle){products(first:24,after:$after){nodes{id title status featuredImage{url}} pageInfo{hasNextPage endCursor}}}}`,{handle:handle(),after:cursor})
  if(!data.collectionByHandle)throw Error('Garment catalog is unavailable.')
  const page=data.collectionByHandle.products
  return {products:page.nodes.filter((p:any)=>p.status==='ACTIVE'),cursor:page.pageInfo.hasNextPage?page.pageInfo.endCursor:null}
}
export async function garmentOptions(productId:string,locations=1,embroidered=0) {
  if(!Number.isInteger(locations)||locations<1||locations>4||!Number.isInteger(embroidered)||embroidered<0||embroidered>locations)throw Error("Choose one to four decoration locations.")
  const costFields=embroidered?'inventoryItem{unitCost{amount currencyCode}}':''
  const lookup=await shopifyGraphQL('query($handle:String!){collectionByHandle(handle:$handle){id}}',{handle:handle()})
  const variants:any[]=[]
  let after:string|null=null,product:any
  do{
    const result:any=await shopifyGraphQL(`query($id:ID!,$collection:ID!,$after:String){product(id:$id){id title status productType inCollection(id:$collection) featuredImage{url} variants(first:250,after:$after){nodes{id title selectedOptions{name value} availableForSale price image{url} ${costFields}} pageInfo{hasNextPage endCursor}}}}`,{id:productId,collection:lookup.collectionByHandle.id,after})
    product=result.product
    if(!product?.inCollection||product.status!=='ACTIVE')throw Error('Choose a garment in this catalog.')
    const hat=isHeadwear(product)
    variants.push(...product.variants.nodes.filter((v:any)=>v.availableForSale&&(!hat||!embroidered||hasHatCost(v))).map((v:any)=>({id:v.id,title:v.title,color:v.selectedOptions.find((o:any)=>/colou?r/i.test(o.name))?.value,price:apparelPrice(v,hat,{locations,embroidered,textOnly:0},undefined,fee()).base,image:v.image?.url||product.featuredImage?.url})))
    after=product.variants.pageInfo.hasNextPage?product.variants.pageInfo.endCursor:null
  }while(after)
  return {id:product.id,title:product.title,variants}
}

// One request per page of customer-facing cards. Do not send store settings or
// the private base/markup breakdown to the embedded designer.
export async function customerCardPrices(ids:string[],locations:number,rule:PricingRule,embroidered=0) {
  if(!ids.length||ids.length>48||ids.some(id=>!/^gid:\/\/shopify\/Product\/\d+$/.test(id))||
    !Number.isInteger(locations)||locations<1||locations>4||!Number.isInteger(embroidered)||embroidered<0||embroidered>locations)throw Error('Invalid catalog request.')
  const lookup=await shopifyGraphQL('query($handle:String!){collectionByHandle(handle:$handle){id}}',{handle:handle()})
  const result=await shopifyGraphQL(`query CustomerCards($ids:[ID!]!,$collection:ID!){
    nodes(ids:$ids){... on Product{id status productType inCollection(id:$collection) priceRangeV2{minVariantPrice{amount currencyCode}}}}
  }`,{ids,collection:lookup.collectionByHandle.id})
  const prices:Record<string,number>={}
  for(const product of result.nodes){
    const min=product?.priceRangeV2?.minVariantPrice
    if(!product?.inCollection||product.status!=='ACTIVE'||min?.currencyCode!=='USD'||min.amount==null)continue
    // A hat's minimum selling price does not identify its lowest blank cost.
    if(embroidered && isHeadwear(product))continue
    prices[product.id]=designerBreakdown(apparelPrice({price:min.amount},false,{locations,embroidered,textOnly:0},undefined,fee()).base,rule).priceCents/100
  }
  return prices
}
