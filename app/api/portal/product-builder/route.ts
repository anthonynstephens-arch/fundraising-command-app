import {salePlan} from '@/lib/portal/manakoa-sale'
import {storeAssignment,revisePlacement,type Club,type Listing} from '@/lib/portal/saved-products'
import {storeFeaturedProducts} from '@/lib/portal/featured-products'
import {suggestedPlacement} from '@/lib/artwork/placement'
import {productBuilderBrand} from '@/lib/branding/product-builder'
import {manakoaBlankQuery,manakoaSourcing} from '@/lib/portal/manakoa-blanks'
import {parsePrintSpec,printBase,printLabel,printSize,printFinish} from '@/lib/prints/spec'
import {checkPrintFile} from '@/lib/prints/assets'
import {NextResponse} from 'next/server'
import {revalidateTag} from 'next/cache'
import {authorizeCampaignManagement} from '@/lib/portal/authorize-campaign'
import {shopifyGraphQL,clearShopifyAccessToken} from '@/lib/shopify/admin'
import {collectionGid,syncCollection} from '@/lib/shopify/sync-collection'
import {STUDIO_ORIGIN,BUILDER_NAMESPACE,requireBuilderId,assetUrl,validateDesign,apparelPrice,decorationCounts,isHeadwear,checkedGarmentProofs,contributionPrice,MACAC_BASE_MULTIPLIER,normalizeCatalogProduct,catalogBasePrice,apparelSizeRank} from '@/lib/portal/product-builder'

export const dynamic='force-dynamic'
export const maxDuration=120
const fee=()=>Number(process.env.CUSTOMIZER_DECORATION_LOCATION_FEE||5)
const queryDraft=`query BuilderDraft($query:String!,$after:String){ products(first:20,after:$after,query:$query,sortKey:CREATED_AT,reverse:true){pageInfo{hasNextPage endCursor} nodes{id title description updatedAt handle status featuredMedia{preview{image{url}}} metafield(namespace:"fundraiser_builder",key:"record"){value compareDigest}}}}`
const setProduct=`mutation BuilderProduct($input:ProductSetInput!,$identifier:ProductSetIdentifiers!){productSet(input:$input,identifier:$identifier,synchronous:true){product{id handle status} userErrors{field message}}}`
const updateProduct=`mutation BuilderActivate($product:ProductUpdateInput!){productUpdate(product:$product){product{id status} userErrors{field message}}}`
const publishProduct=`mutation BuilderPublish($id:ID!,$input:[PublicationInput!]!){publishablePublish(id:$id,input:$input){userErrors{field message}}}`
function errors(result:any){if(result?.userErrors?.length)throw new Error(result.userErrors.map((e:any)=>e.message).join(' '));return result}
async function access(organizationId:string,campaignId:string){
  const a=await authorizeCampaignManagement(campaignId,organizationId)
  if(!a.ok)return a
  const {data:org,error}=await a.db.from('organizations').select('slug').eq('id',organizationId).eq('is_active',true).single()
  if(error)throw error
  const brand=productBuilderBrand(org?.slug)
  if(!brand)return {ok:false as const,status:403,error:'Product builder is unavailable for this organization.'}
  return {...a,brand}
}
type PublishDestination = {campaignId:string; collectionId:string}
type BuilderAccess = Extract<Awaited<ReturnType<typeof access>>, {ok:true}>

async function manakoaDestinations(a:BuilderAccess, choice:unknown, collectionId:string):Promise<PublishDestination[]> {
  if(choice!=='volleyball'&&choice!=='flag-football'&&choice!=='both'){
    throw new Error('Choose Volleyball, Flag Football, or Both stores.')
  }
  const clubs=choice==='both'?['volleyball','flag-football']:[choice]
  const destinations=[]
  for(const club of clubs){
    const slug='manakoa-'+club
    const label=club==='volleyball'?'Volleyball':'Flag Football'
    const {data:campaign,error}=await a.db.from('campaigns').select('id')
      .eq('organization_id',a.campaign.organization_id).eq('slug',slug).maybeSingle()
    if(error)throw error
    if(!campaign)throw new Error(label+' campaign is unavailable.')
    if(campaign.id!==a.campaign.id){
      const permission=await authorizeCampaignManagement(campaign.id,a.campaign.organization_id)
      if(!permission.ok)throw new Error('You need permission to manage the '+label+' store.')
    }
    const {data:links,error:linkError}=await a.db.from('campaign_shopify_collections')
      .select('shopify_collection_id,handle').eq('campaign_id',campaign.id)
    if(linkError)throw linkError
    const collection=links?.find(link=>link.handle===slug+'-club')
      ||(links?.length===1?links[0]:null)
      ||(campaign.id===a.campaign.id?links?.find(link=>collectionGid(link.shopify_collection_id)===collectionGid(collectionId)):null)
    if(!collection)throw new Error(label+' needs a linked Shopify collection.')
    destinations.push({campaignId:campaign.id,collectionId:collectionGid(collection.shopify_collection_id)})
  }
  return destinations
}

async function assignProduct(productId:string,collectionId:string){
  const assignment=await shopifyGraphQL(`query BuilderAssignment($id:ID!,$collection:ID!){product(id:$id){inCollection(id:$collection)}}`,{id:productId,collection:collectionId})
  if(!assignment.product?.inCollection)errors((await shopifyGraphQL(`mutation BuilderAssign($id:ID!,$products:[ID!]!){collectionAddProducts(id:$id,productIds:$products){userErrors{field message}}}`,{id:collectionId,products:[productId]})).collectionAddProducts)
}

function savedDestinations(record:any):PublishDestination[] {
  return record.destinations || [{campaignId:record.campaignId,collectionId:record.collectionId}]
}

async function clubCatalog(a:BuilderAccess) {
  const clubs:Club[]=[]
  const managers=new Map([[a.campaign.id,a.canRemoveProducts===true]])
  if(a.brand.slug!=='play-manakoa')return {clubs,managers}
  for(const slug of ['manakoa-volleyball','manakoa-flag-football']){
    const {data,error}=await a.db.from('campaigns').select('id,name,slug')
      .eq('organization_id',a.campaign.organization_id).eq('slug',slug).maybeSingle()
    if(error)throw error
    if(!data)continue
    const links=await a.db.from('campaign_shopify_collections').select('shopify_collection_id').eq('campaign_id',data.id)
    if(links.error)throw links.error
    clubs.push({id:data.id,name:data.name,slug,collections:(links.data||[]).map(link=>String(link.shopify_collection_id).split('/').pop()!)})
    if(!managers.has(data.id)){
      const auth=await authorizeCampaignManagement(data.id,a.campaign.organization_id)
      if(auth.ok)managers.set(data.id,auth.canRemoveProducts===true)
    }
  }
  return {clubs,managers}
}

async function liveListings(a:BuilderAccess,clubs:Club[],ids:string[]) {
  const rows:Listing[]=[]
  if(!clubs.length&&a.brand.slug!=='macac')return rows
  // Include a listing just once even when the product has many sizes.
  for(let i=0;i<ids.length;i+=40){
    const batch=ids.slice(i,i+40).map(id=>id.split('/').pop()!)
    for(let offset=0;;offset+=500){
      const {data,error}=await a.db.from('campaign_products').select('campaign_id,shopify_product_id')
        .in('campaign_id',clubs.length?clubs.map(c=>c.id):[a.campaign.id]).in('shopify_product_id',batch).eq('is_active',true)
        .order('id').range(offset,offset+499)
      if(error)throw error
      rows.push(...(data||[]))
      if(!data || data.length<500)break
    }
  }
  return rows
}

async function createdProducts(a:BuilderAccess){
  const {clubs,managers}=await clubCatalog(a)
  const products=new Map<string,any>()
  const tags=[...managers.keys()].map(id=>'tag:fc-builder-'+id).join(' OR ')
  const query='('+tags+') AND (status:active OR status:draft)'
  let after:string|undefined
  do {
    const result=await shopifyGraphQL(queryDraft,{query,after})
    for(const p of result.products.nodes){
      if(!['ACTIVE','DRAFT'].includes(p.status))continue
      const record=JSON.parse(p.metafield?.value||'{}')
      if(!managers.has(record.campaignId)||record.organizationId!==a.campaign.organization_id)continue
      products.set(p.id,{id:p.id,title:p.title,description:p.description,updatedAt:p.updatedAt,handle:p.handle,status:p.status,record,revision:p.metafield.compareDigest,
        image:record.placementUpdatedAt?record.previews[0].url:p.featuredMedia?.preview?.image?.url||record.design?.proofImages?.front,canRemove:managers.get(record.campaignId)})
    }
    const page=result.products.pageInfo
    if(!page?.hasNextPage)break
    if(!page.endCursor||page.endCursor===after)throw Error('Could not finish loading created products.')
    after=page.endCursor
  }while(after)
  const rows=await liveListings(a,clubs,[...products.keys()])
  return [...products.values()].map(p=>{
    if(a.brand.slug==='macac'){
      const listed=p.status==='ACTIVE' && rows.some(row=>String(row.shopify_product_id)===p.id.split('/').pop())
      return {...p,assignedStores:['MACAC'],liveStores:listed?['MACAC']:[],canAdjust:true}
    }
    if(!clubs.length)return {...p,assignedStores:[a.campaign.name||a.brand.name],liveStores:p.status==='ACTIVE'?[a.campaign.name||a.brand.name]:[],canAdjust:true}
    const {campaignIds,...assignment}=storeAssignment(p,p.record,clubs,rows)
    return {...p,...assignment,canAdjust:campaignIds.every(id=>managers.has(id))}
  })
}

async function getDraft(handle:string,campaignId:string){
  const data=await shopifyGraphQL(queryDraft,{query:`handle:${handle}`})
  const p=data.products.nodes.find((p:any)=>p.handle===handle)
  if(!p)return null
  const record=JSON.parse(p.metafield?.value||'{}')
  if(record.campaignId!==campaignId)throw new Error('This draft belongs to another campaign.')
  return {...p,record}
}
async function loadSource(id:string,catalogId:string,embroidery=false){
  if(!/^gid:\/\/shopify\/Product\/\d+$/.test(id))throw new Error('Choose a valid garment from the catalog.')
  const costFields=embroidery?'inventoryItem{unitCost{amount currencyCode}}':''
  const data=await shopifyGraphQL(`query BuilderSource($id:ID!,$collection:ID!,$after:String){product(id:$id){id title productType status inCollection(id:$collection) options{name} variants(first:250,after:$after){pageInfo{hasNextPage endCursor} nodes{id price selectedOptions{name value} sku ${costFields}}}}}`,{id,collection:catalogId})
  const source=data.product
  if(!source||source.status!=='ACTIVE'||!source.inCollection)throw new Error('Choose an active garment from the approved customizer catalog.')
  while(source.variants.pageInfo.hasNextPage){
    const after=source.variants.pageInfo.endCursor
    if(!after||source.variants.nodes.length>2500)throw new Error('Unable to finish loading garment sizes. Try again.')
    const more=await shopifyGraphQL(`query BuilderSourcePage($id:ID!,$after:String!){product(id:$id){variants(first:250,after:$after){pageInfo{hasNextPage endCursor} nodes{id price selectedOptions{name value} sku ${costFields}}}}}`,{id:source.id,after})
    if(!more.product||more.product.variants.pageInfo.endCursor===after)throw new Error('Unable to finish loading garment sizes. Try again.')
    source.variants.nodes.push(...more.product.variants.nodes)
    source.variants.pageInfo=more.product.variants.pageInfo
  }
  return source
}

function optionValue(variant:any,pattern:RegExp):string|undefined {
  return variant.selectedOptions.find((option:any)=>pattern.test(option.name))?.value
}

async function loadManakoaBlanks(pricing:Parameters<typeof manakoaSourcing>[0],primary:string) {
  const blanks:Parameters<typeof manakoaSourcing>[1]=[]
  for(let offset=0;offset<pricing.length;offset+=40){
    const ids=pricing.slice(offset,offset+40).map(row=>row.sourceVariantId)
    const result=await shopifyGraphQL<{nodes:typeof blanks}>(manakoaBlankQuery,{ids})
    blanks.push(...result.nodes)
  }
  return manakoaSourcing(pricing,blanks,primary)
}

async function printArtwork(a:BuilderAccess,value:unknown){
  try{return await checkPrintFile(String(value),'art',a.campaign.organization_id)}catch{
    // Older library artwork lives in the apparel studio's storage bucket.
    const url=assetUrl(value)
    const {data,error}=await a.db.from('organization_graphics').select('url')
      .eq('organization_id',a.campaign.organization_id).eq('url',url).is('deleted_at',null).maybeSingle()
    if(error)throw error
    if(data?.url!==url)throw Error('Upload your logo or choose artwork from this store.')
    return url
  }
}

export async function GET(request:Request){
  try{
    const q=new URL(request.url).searchParams
    const a=await access(q.get('organizationId')||'',q.get('campaignId')||'')
    if(!a.ok)return NextResponse.json({error:a.error},{status:a.status})
    if(q.get('featured')==='1')return NextResponse.json({products:await storeFeaturedProducts(a.db,q.get('organizationId')!)},{headers:{'Cache-Control':'no-store'}})
    if(q.get('artwork-settings')==='1'){
      const {data,error}=await a.db.from('organization_graphics')
        .select('id,name,url,collection_name,placement_note,print_width_inches,garment_placement,storefront_enabled')
        .eq('organization_id',q.get('organizationId')!).is('deleted_at',null).order('created_at',{ascending:false}).limit(500)
      if(error)throw error
      const groups=await a.db.from('store_artwork_collections').select('name').eq('organization_id',q.get('organizationId')!).order('name')
      if(groups.error)throw groups.error
      return NextResponse.json({graphics:data||[],collections:groups.data||[],canDeleteCollections:a.canDeleteArtworkCollections===true},{headers:{'Cache-Control':'no-store'}})
    }
    if(q.get('graphics')==='1'){
      const {data,error}=await a.db.from('organization_graphics').select('id,name,url,collection_name').eq('organization_id',q.get('organizationId')!).is('deleted_at',null).order('created_at',{ascending:false}).limit(500)
      if(error)throw error
      return NextResponse.json({graphics:data||[],featuredProductIds:(await storeFeaturedProducts(a.db,q.get('organizationId')!)).map(p=>p.product_id),
        catalogPricing:{locationFee:fee(),baseMultiplier:MACAC_BASE_MULTIPLIER}},{headers:{'Cache-Control':'no-store'}})
    }
    if(q.get('catalog')==='1'){
      const url=new URL('/api/shopify/collection',STUDIO_ORIGIN)
      url.searchParams.set('query',(q.get('query')||'').slice(0,100));url.searchParams.set('pageSize','24')
      for(const filter of ['category','subcategory','vendor'])url.searchParams.set(filter,(q.get(filter)||'').slice(0,100))
      if(q.get('cursor'))url.searchParams.set('cursor',q.get('cursor')!)
      const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(30000)})
      if(!response.ok)throw new Error('Unable to load the Design Studio catalog. Retry search.')
      const data=await response.json()
      const locationFee=fee()
      return NextResponse.json({...data,locationFee,products:(data.products||[]).map((product:any)=>({
        ...normalizeCatalogProduct(product),basePrice:catalogBasePrice(product,locationFee),
      }))},{headers:{'Cache-Control':'no-store'}})
    }
    if(q.get('refresh')==='1')clearShopifyAccessToken()
    const scopeData=await shopifyGraphQL(`query BuilderPermissions{currentAppInstallation{accessScopes{handle}}}`)
    const scopes=new Set(scopeData.currentAppInstallation.accessScopes.map((s:any)=>s.handle))
    const missingScopes=['write_products','read_publications','write_publications'].filter(s=>!scopes.has(s)&&!(s==='read_publications'&&scopes.has('write_publications')))
    const {data:collections,error:collectionError}=await a.db.from('campaign_shopify_collections').select('shopify_collection_id,title').eq('campaign_id',a.campaign.id)
    if(collectionError)throw collectionError
    const products=await createdProducts(a)
    return NextResponse.json({canRemoveProducts:a.canRemoveProducts===true,missingScopes,collections:collections||[],products,locationFee:fee()},{headers:{'Cache-Control':'no-store'}})
  }catch(e){console.error('Product builder read failed',e);return NextResponse.json({error:'Unable to load the product builder. Check Shopify product permissions and try again.'},{status:400})}
}
function productCopy(value:unknown) {
  if(typeof value!=='string'||value.length>4000)throw Error('Use up to 4,000 characters for the description.')
  return '<p>'+value.trim().replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/\r?\n/g,'<br>')+'</p>'
}

// Only a verified MACAC administrator may replace the design of an existing item.
// Match retained variants by their production SKU. Never trust posted Shopify IDs.
async function replaceMacacItem(a:BuilderAccess, existing:any, body:any, input:any, record:any) {
  const previous=existing.record
  if(record.collectionId!==previous.collectionId || savedDestinations(previous).some((d:any)=>d.campaignId!==a.campaign.id))
    throw Error('The collection changed. Reload this item before saving.')
  const {product}=await shopifyGraphQL(`query MacacExistingItem($id:ID!){
    product(id:$id){updatedAt status
      metafield(namespace:"fundraiser_builder",key:"record"){compareDigest}
      variants(first:250){pageInfo{hasNextPage} nodes{id sku}}
      media(first:50){pageInfo{hasNextPage} nodes{id alt}}
      metafields(first:75){pageInfo{hasNextPage} nodes{id namespace key type value}}
    }
  }`,{id:existing.id})
  if(!product||product.updatedAt!==existing.updatedAt||product.status!==existing.status||product.metafield?.compareDigest!==body.revision)
    throw Error('This item changed while you were editing. Reload Created products and try again.')
  if(product.variants.pageInfo.hasNextPage||product.media.pageInfo.hasNextPage||product.metafields.pageInfo.hasNextPage)
    throw Error('This item has additional Shopify data. It cannot be safely replaced here.')
  const ids=new Map<string,string>(product.variants.nodes.map((v:any)=>[v.sku,v.id]))
  if(!ids.size||ids.size!==product.variants.nodes.length||ids.size!==previous.pricing.length||previous.pricing.some((v:any)=>!v.sku||!ids.has(v.sku)))
    throw Error('Shopify variants changed outside the designer. Refresh this product before updating.')
  const updated={...previous,...record,createdAt:previous.createdAt,createdBy:previous.createdBy,
    previousDesignId:previous.design.designId,updatedBy:a.actorId,updatedAt:new Date().toISOString()}
  delete updated.placementUpdatedAt
  delete updated.placementUpdatedBy
  const serialized=JSON.stringify(updated)
  if(serialized.length>500000)throw Error('These proofs exceed the saved product size limit. Try fewer colors.')
  const variants=input.variants.map((v:any)=>{
    const id=ids.get(v.inventoryItem.sku)
    return id?{...v,id}:v
  })
  // Keep additional photos and non-builder product metadata when the list is replaced.
  const extraFiles=product.media.nodes.filter((m:any)=>!/ — (front|back|leftSleeve|rightSleeve)$/.test(m.alt||'')&&
    !(previous.design.printSpec&&m.alt?.startsWith(existing.title+' — '))).map((m:any)=>({id:m.id}))
  const keep=product.metafields.nodes.filter((m:any)=>!input.metafields.some((field:any)=>field.namespace===m.namespace&&field.key===m.key))
    .map((m:any)=>({id:m.id,value:m.value}))
  const metafields=input.metafields.map((m:any)=>m.key==='record'?{...m,value:serialized}:m)
  const changes={title:input.title,productOptions:input.productOptions,variants,
    files:[...input.files,...extraFiles],metafields:[...metafields,...keep],
    ...(body.description!==undefined?{descriptionHtml:productCopy(body.description)}:{}),
    ...(!record.design.printSpec?{vendor:input.vendor}:{})}
  const result=errors((await shopifyGraphQL(setProduct,{input:changes,identifier:{id:existing.id}})).productSet)
  if(result?.product?.id!==existing.id)throw Error('Shopify could not confirm this update. Refresh Created products.')
  revalidateTag('builder-proofs-'+a.campaign.organization_id,{expire:0})
  let syncPending=false
  if(existing.status==='ACTIVE'){
    try{await syncCollection(a.campaign.id,record.collectionId,a.campaign.organization_id)}
    catch{syncPending=true}
  }
  return NextResponse.json({ok:true,productId:existing.id,status:existing.status,record:updated,prices:updated.pricing,syncPending})
}

export async function POST(request:Request){
  try{
    if(request.headers.get('origin')!==new URL(request.url).origin)return NextResponse.json({error:'Invalid request origin.'},{status:403})
    if(Number(request.headers.get('content-length')||0)>600000)return NextResponse.json({error:'Design is too large.'},{status:413})
    const body=await request.json()
    const a=await access(body.organizationId||'',body.campaignId||'')
    if(!a.ok)return NextResponse.json({error:a.error},{status:a.status})
    const onboarding=body.onboarding===true
    if(onboarding&&(a.brand.slug!=='macac'||!['quote','save','update-design','update-listing','update-pricing'].includes(body.action)))
      return NextResponse.json({error:'Use the MACAC onboarding designer to save drafts only.'},{status:403})
    if(body.action==='feature-product'){
      const id=String(body.productId||'')
      if(!/^gid:\/\/shopify\/Product\/\d+$/.test(id)||typeof body.featured!=='boolean')throw Error('Choose a valid garment.')
      if(body.featured){
        const catalog=await shopifyGraphQL('query($handle:String!){collectionByHandle(handle:$handle){id}}',{handle:process.env.SHOPIFY_CUSTOMIZABLE_COLLECTION_HANDLE||'customizable-apparel'})
        if(!catalog.collectionByHandle)throw Error('Garment catalog unavailable.')
        const source=await shopifyGraphQL('query($id:ID!,$collection:ID!){product(id:$id){id title handle status inCollection(id:$collection) featuredImage{url}}}',{id,collection:catalog.collectionByHandle.id})
        const product=source.product
        if(!product||product.status!=='ACTIVE'||!product.inCollection)throw Error('Choose an active garment from the designer catalog.')
        const saved=await a.db.from('store_featured_products').upsert({organization_id:body.organizationId,product_id:id,title:product.title,image_url:product.featuredImage?.url,handle:product.handle},{onConflict:'organization_id,product_id',ignoreDuplicates:true})
        if(saved.error)throw saved.error
      }else{
        const removed=await a.db.from('store_featured_products').delete().eq('organization_id',body.organizationId).eq('product_id',id)
        if(removed.error)throw removed.error
      }
      return NextResponse.json({ok:true})
    }
    if(body.action==='delete-artwork-collection'){
      if(!a.canDeleteArtworkCollections)return NextResponse.json({error:'Only admins and owners can delete artwork collections.'},{status:403})
      const name=body.collectionName
      if(typeof name!=='string'||!name.trim()||name.trim()!==name||name.length>80){
        return NextResponse.json({error:'Select an artwork collection to delete.'},{status:400})
      }
      // The foreign key unfiles matching graphics in this same transaction, including archived ones.
      const {data,error}=await a.db.from('store_artwork_collections').delete()
        .eq('organization_id',a.campaign.organization_id).eq('name',name).select('name').maybeSingle()
      if(error){
        console.error('Artwork collection deletion failed',error)
        return NextResponse.json({error:'Unable to delete the collection. Please try again.'},{status:500})
      }
      if(!data)return NextResponse.json({error:'That artwork collection no longer exists.'},{status:404})
      return NextResponse.json({ok:true})
    }
    if(body.action==='create-artwork-collection'||body.action==='move-artwork'){
      const name=typeof body.collectionName==='string'?body.collectionName.trim():''
      if(name.length>80||(!name&&body.action==='create-artwork-collection'))return NextResponse.json({error:'Enter a collection name of 1 to 80 characters.'},{status:400})
      if(body.action==='create-artwork-collection'){
        const result=await a.db.from('store_artwork_collections').insert({organization_id:body.organizationId,name})
        if(result.error?.code==='23505')return NextResponse.json({error:'A collection with that name already exists.'},{status:409})
        if(result.error)throw result.error
      }else{
        const result=await a.db.from('organization_graphics').update({collection_name:name||null}).eq('organization_id',body.organizationId).eq('id',requireBuilderId(body.graphicId)).is('deleted_at',null).select('id').maybeSingle()
        if(result.error||!result.data)return NextResponse.json({error:'Unable to move artwork into that collection.'},{status:400})
      }
      return NextResponse.json({ok:true})
    }
    if(body.action==='save-graphic'){
      const url=assetUrl(body.url)
      if(new URL(url).hostname!=='xdlgfhoirpcivtxlxmec.supabase.co'||!new URL(url).pathname.startsWith('/storage/v1/object/public/design-assets/artwork/'))throw new Error('Use artwork uploaded through the apparel designer.')
      const name=typeof body.name==='string'?body.name.trim().slice(0,180):''
      if(!name)throw new Error('Give this artwork a name.')
      const {error}=await a.db.from('organization_graphics').upsert({organization_id:body.organizationId,name,url,storefront_enabled:a.brand.slug==='play-manakoa',print_width_inches:10,garment_placement:"full-front",placement_note:"",created_by:a.actorId},{onConflict:'organization_id,url',ignoreDuplicates:true})
      if(error)throw error
      return NextResponse.json({saved:true})
    }
    const id=requireBuilderId(body.draftId)
    const handle=`${a.brand.slug}-${a.campaign.id}-${id}`
    const existing=await getDraft(handle,a.campaign.id)
    const macac=a.brand.slug==='macac'
    if(onboarding&&existing&&(existing.status!=='DRAFT'||existing.record.onboarding!==true||
      existing.record.organizationId!==body.organizationId||existing.record.draftId!==id||
      (body.action!=='save'&&body.action!=='quote'&&(existing.id!==body.productId||existing.metafield.compareDigest!==body.revision||existing.updatedAt!==body.updatedAt))))
      return NextResponse.json({error:'This draft changed. Refresh the products in step 6 before editing.'},{status:409})
    const replaceApparel=body.action==='update-design',replacePrint=body.action==='update-print'
    const editListing=body.action==='update-listing'
    const adminEdit=replaceApparel||replacePrint||editListing||body.action==='return-to-draft'
    if(adminEdit){
      if(!macac||a.canRemoveProducts!==true)return NextResponse.json({error:'Only a MACAC administrator can change this listing.'},{status:403})
      if(!existing||existing.id!==body.productId||existing.record.organizationId!==body.organizationId||
        existing.record.draftId!==id||!['DRAFT','ACTIVE'].includes(existing.status))
        return NextResponse.json({error:'Choose a saved MACAC product.'},{status:404})
      if(!body.revision||body.revision!==existing.metafield.compareDigest||body.status!==existing.status||
        !body.updatedAt||body.updatedAt!==existing.updatedAt)
        return NextResponse.json({error:'This product changed. Reload Created products and reopen it.'},{status:409})
      if((replaceApparel&&existing.record.design?.printSpec)||(replacePrint&&(!body.spec?.kind||existing.record.design?.printSpec?.kind!==body.spec.kind)))
        throw Error('Reopen the correct designer for this product.')
      if(body.action==='return-to-draft'){
        if(existing.status!=='ACTIVE')throw Error('This product is already a draft.')
        const saved=errors((await shopifyGraphQL(updateProduct,{product:{id:existing.id,status:'DRAFT'}})).productUpdate)
        if(saved.product?.status!=='DRAFT')throw Error('Shopify did not confirm the draft.')
        revalidateTag('builder-proofs-'+body.organizationId,{expire:0})
        const hidden=await a.db.from('campaign_products').update({is_active:false}).eq('campaign_id',a.campaign.id).eq('shopify_product_id',existing.id.split('/').pop())
        return NextResponse.json({ok:true,status:'DRAFT',productId:existing.id,syncPending:!!hidden.error})
      }
      if(typeof body.title!=='string'||!body.title.trim()||body.title.trim().length>150)throw Error('Enter a product name of 1–150 characters.')
      if(body.description!==undefined)productCopy(body.description)
    }
    if(body.action==='remove-product'){
      if(!a.canRemoveProducts)return NextResponse.json({error:'Only store admins and owners can delete products.'},{status:403})
      if(!existing)return NextResponse.json({error:'Product was not found in this store.'},{status:404})
      if(existing.record.organizationId!==body.organizationId)return NextResponse.json({error:'Product does not belong to this store.'},{status:403})
      // Archive instead of destroying Shopify production metadata and order references.
      if(existing.status!=='ARCHIVED'){
        const archived=errors((await shopifyGraphQL(updateProduct,{product:{id:existing.id,status:'ARCHIVED'}})).productUpdate)
        if(archived.product?.id!==existing.id||archived.product?.status!=='ARCHIVED')throw Error('Shopify did not confirm product removal. Please retry.')
      }
      const productId=existing.id.split('/').pop()
      for(const destination of savedDestinations(existing.record)){
        const hidden=await a.db.from('campaign_products').update({is_active:false}).eq('campaign_id',destination.campaignId).eq('shopify_product_id',productId)
        if(hidden.error)throw Error('Product archived in Shopify. Store cleanup needs another attempt; select Delete product again.')
      }
      const featured=await a.db.from('store_featured_products').delete().eq('organization_id',body.organizationId).eq('product_id',existing.id)
      if(featured.error)throw Error('Product archived and removed from the store. Retry Delete product to finish designer cleanup.')
      return NextResponse.json({ok:true,productId:existing.id,status:'ARCHIVED'})
    }
    if(existing?.status==='ARCHIVED')return NextResponse.json({error:'This product has been removed from the store.'},{status:409})
    if(body.action==='update-placement'){
      if(!existing || existing.id!==body.productId || existing.record.organizationId!==body.organizationId ||
         existing.record.draftId!==id || !['ACTIVE','DRAFT'].includes(existing.status))
        return NextResponse.json({error:'Choose a saved product in this store.'},{status:404})
      if(existing.record.design?.printSpec)throw Error('The placement editor is for apparel only.')
      if(!existing.metafield.compareDigest || body.revision!==existing.metafield.compareDigest || body.status!==existing.status)
        return NextResponse.json({error:'The product changed. Reload Created products before updating the artwork.'},{status:409})
      const {clubs,managers}=await clubCatalog(a)
      const rows=await liveListings(a,clubs,[existing.id])
      const assignment=storeAssignment(existing,existing.record,clubs,rows)
      if(assignment.campaignIds.some(id=>!managers.has(id)))
        return NextResponse.json({error:'You need permission to edit this product in every assigned store.'},{status:403})
      if(clubs.length && JSON.stringify(assignment.assignedStores)!==JSON.stringify(body.stores))
        return NextResponse.json({error:'Store assignments changed. Reopen this product before saving.'},{status:409})
      const record=revisePlacement(existing.record,body,a.actorId)
      const updated=await shopifyGraphQL(`mutation BuilderPlacement($fields:[MetafieldsSetInput!]!){
        metafieldsSet(metafields:$fields){metafields{compareDigest} userErrors{field message code}}
      }`,{fields:[{ownerId:existing.id,namespace:BUILDER_NAMESPACE,key:'record',type:'json',
        compareDigest:existing.metafield.compareDigest,value:JSON.stringify(record)}]})
      const result=errors(updated.metafieldsSet)
      const revision=result?.metafields?.[0]?.compareDigest
      if(!revision)throw Error('Shopify did not confirm this update. Reload Created products before retrying.')
      revalidateTag('builder-proofs-'+body.organizationId,{expire:0})
      return NextResponse.json({ok:true,productId:existing.id,record,revision})
    }
    if(body.action==='update-destination'){
      if(a.brand.slug!=='play-manakoa'||!existing||existing.record.organizationId!==body.organizationId){
        return NextResponse.json({error:'Choose a saved Manakoa product.'},{status:404})
      }
      const record=existing.record
      const destinations=await manakoaDestinations(a,body.storeDestination,body.collectionId)
      const previous=[...savedDestinations(record),...(record.visibilityCleanup||[])] as PublishDestination[]
      const cleanup=[...new Map(previous
        .filter(item=>!destinations.some(destination=>destination.campaignId===item.campaignId&&destination.collectionId===item.collectionId))
        .map(item=>[item.campaignId+':'+item.collectionId,item])).values()]
      for(const item of cleanup){
        if(item.campaignId===a.campaign.id)continue
        const permission=await authorizeCampaignManagement(item.campaignId,body.organizationId)
        if(!permission.ok)throw new Error('You need permission to update all affected stores.')
      }
      const writeRecord=async (value:any)=>{
        const result=await shopifyGraphQL(`mutation BuilderVisibility($metafields:[MetafieldsSetInput!]!){metafieldsSet(metafields:$metafields){userErrors{field message}}}`,{
          metafields:[{ownerId:existing.id,namespace:BUILDER_NAMESPACE,key:'record',type:'json',value:JSON.stringify(value)}],
        })
        errors(result.metafieldsSet)
      }
      const active=existing.status==='ACTIVE'
      const updated={...record,collectionId:destinations[0].collectionId,destinations,storeDestination:body.storeDestination,visibilityCleanup:active?cleanup:[]}
      await writeRecord(updated)
      if(active){
        const productId=existing.id.split('/').pop()
        const selectedCollections=new Set(destinations.map(destination=>destination.collectionId))
        const selectedCampaigns=new Set(destinations.map(destination=>destination.campaignId))
        for(const item of cleanup){
          if(!selectedCampaigns.has(item.campaignId)){
            const {error}=await a.db.from('campaign_products').update({is_active:false}).eq('campaign_id',item.campaignId).eq('shopify_product_id',productId)
            if(error)throw error
          }
          if(!selectedCollections.has(item.collectionId)){
            const assignment=await shopifyGraphQL(`query BuilderAssignment($id:ID!,$collection:ID!){product(id:$id){inCollection(id:$collection)}}`,{id:existing.id,collection:item.collectionId})
            if(assignment.product?.inCollection){
              const removed=await shopifyGraphQL(`mutation BuilderRemoveAssignment($id:ID!,$products:[ID!]!){collectionRemoveProducts(id:$id,productIds:$products){job{id} userErrors{field message}}}`,{id:item.collectionId,products:[existing.id]})
              errors(removed.collectionRemoveProducts)
            }
          }
        }
        for(const destination of destinations){
          await assignProduct(existing.id,destination.collectionId)
          await syncCollection(destination.campaignId,destination.collectionId,body.organizationId)
          const {error}=await a.db.from('campaign_products').update({is_active:true}).eq('campaign_id',destination.campaignId).eq('shopify_product_id',productId)
          if(error)throw error
        }
        if(cleanup.length)await writeRecord({...updated,visibilityCleanup:[]})
      }
      return NextResponse.json({ok:true,productId:existing.id,storeDestination:body.storeDestination})
    }
    const sale=body.action==='manakoa-sale'
    if(sale||body.action==='update-pricing'||editListing){
      if(!existing)throw new Error('Save this product before updating its pricing.')
      const record=existing.record
      if(record.manakoaSale&&!sale)throw Error('End this sale before changing regular prices.')
      if(sale){
        if(a.brand.slug!=='play-manakoa'||existing.id!==body.productId||record.organizationId!==body.organizationId||existing.status!=='ACTIVE'||record.design?.printSpec||record.pricingVersion!==3)throw Error('Choose an active Manakoa apparel product with current pricing.')
        if(!body.revision||body.revision!==existing.metafield.compareDigest)throw Error('Product changed. Refresh and review prices.')
        for(const d of savedDestinations(record))if(d.campaignId!==a.campaign.id&&!(await authorizeCampaignManagement(d.campaignId,body.organizationId)).ok)throw Error('Access to all assigned stores is required.')
      }
      const plan=sale?salePlan(record,body.mode,body.amount,body.originals):null
      if(plan){
        if(body.mode==='originals'&&!plan.some(x=>x.regular>x.current))throw Error('No discounted variants.')
        body.retailPrices=Object.fromEntries(plan.map(x=>[x.source,x.next]))
      }
      const pricing=(record.pricing||[]).map((p:any)=>{
        if(!Object.prototype.hasOwnProperty.call(body.retailPrices||{},p.sourceVariantId))throw new Error('Set a selling price for every size.')
        const base=record.pricingVersion===2?p.customizerPrice:p.base
        if(!Number.isFinite(base)||base<0)throw new Error('This product needs a fresh customizer quote.')
        return {...p,...contributionPrice(base,1,body.retailPrices[p.sourceVariantId],0)}
      })
      if(!pricing.length)throw new Error('This product needs size pricing.')
      const current=await shopifyGraphQL(`query BuilderSavedVariants($id:ID!){product(id:$id){options{name} variants(first:250){pageInfo{hasNextPage} nodes{id sku price compareAtPrice selectedOptions{name value}}}}}`,{id:existing.id})
      if(!current.product||current.product.variants.pageInfo.hasNextPage||current.product.variants.nodes.length!==pricing.length)throw new Error('Shopify sizes changed. Contact Detroit Decal before updating pricing.')
      if(plan&&(new Set(plan.map(x=>x.sku)).size!==plan.length||new Set(current.product.variants.nodes.map((v:any)=>v.sku)).size!==plan.length))throw Error('Check for duplicate size SKUs before applying a sale.')
      const variants=current.product.variants.nodes.map((v:any)=>{
        const p=pricing.find((row:any)=>row.sku===v.sku)
        if(!p)throw new Error('Unable to match Shopify sizes to saved pricing.')
        const target=plan?.find(x=>x.sku===v.sku)
        if(plan){
          if(!target)throw Error('Review sizes before applying a sale.')
          const before=Number(v.price)===target.current&&Number(v.compareAtPrice||0)===(body.mode==='end'&&target.regular>target.current?target.regular:0)
          const retry=Number(v.price)===target.next&&Number(v.compareAtPrice||0)===(body.mode!=='end'&&target.regular>target.next?target.regular:0)
          if(!before&&!retry)throw Error('Shopify prices changed. Review before applying a sale.')
        }
        return {id:v.id,price:p.price.toFixed(2),...(target?{compareAtPrice:body.mode==='end'||target.regular===target.next?null:target.regular.toFixed(2)}:{}),optionValues:v.selectedOptions.map((o:any)=>({optionName:o.name,name:o.value}))}
      })
      const updated={...record,pricingVersion:3,markupShare:0.75,baseMultiplier:1,pricing,updatedAt:new Date().toISOString(),updatedBy:a.actorId}
      if(plan){
        if(body.mode==='end')delete updated.manakoaSale
        else updated.manakoaSale={regular:Object.fromEntries(plan.map(x=>[x.sku,x.regular])),startedAt:updated.updatedAt}
      }
      const pricingRecord={namespace:BUILDER_NAMESPACE,key:'record',type:'json',value:JSON.stringify(updated)}
      if(a.brand.slug==='play-manakoa'||macac){
        // A productSet containing only "record" can delete the other sourcing metafields.
        const saved=await shopifyGraphQL(`mutation ManakoaPrices($id:ID!,$variants:[ProductVariantsBulkInput!]!){
          productVariantsBulkUpdate(productId:$id,variants:$variants,allowPartialUpdates:false){
            productVariants{id} userErrors{field message}
          }
        }`,{id:existing.id,variants:variants.map(({id,price,compareAtPrice}:any)=>({id,price,...(sale?{compareAtPrice}:{})}))})
        const confirmed=errors(saved.productVariantsBulkUpdate)
        if(confirmed.productVariants?.length!==variants.length)throw Error('Shopify did not confirm every size price. Reload and retry.')
        try{
          if(editListing&&(body.title.trim()!==existing.title||body.description!==undefined)){
            const changed=errors((await shopifyGraphQL(updateProduct,{product:{id:existing.id,title:body.title.trim(),
              ...(body.description!==undefined?{descriptionHtml:productCopy(body.description)}:{})}})).productUpdate)
            if(changed.product?.id!==existing.id)throw Error('Shopify did not confirm the product details.')
          }
          const stored=await shopifyGraphQL(`mutation ManakoaPriceRecord($fields:[MetafieldsSetInput!]!){
            metafieldsSet(metafields:$fields){userErrors{field message}}
          }`,{fields:[{ownerId:existing.id,...pricingRecord,...(editListing||sale?{compareDigest:body.revision}:{})}]})
          errors(stored.metafieldsSet)
        }catch{
          if(editListing)throw Error('Shopify prices saved, but the listing update is incomplete. Reload Created products and check the details before retrying.')
          throw Error('Shopify prices saved. Retry the same prices to finish updating the fundraiser record.')
        }
      }else{
        errors((await shopifyGraphQL(setProduct,{identifier:{id:existing.id},input:{productOptions:current.product.options.map((o:any)=>({name:o.name,values:[...new Set(current.product.variants.nodes.map((v:any)=>v.selectedOptions.find((x:any)=>x.name===o.name)?.value))].map(name=>({name}))})),variants,metafields:[pricingRecord]}})).productSet)
      }
      if(macac||sale)revalidateTag('builder-proofs-'+body.organizationId,{expire:0})
      if(existing.status==='ACTIVE'){
        try{
          for(const destination of savedDestinations(record))await syncCollection(destination.campaignId,destination.collectionId,body.organizationId)
        }catch(error){
          if(!macac&&!sale)throw error
          return NextResponse.json({ok:true,productId:existing.id,prices:pricing,syncPending:true})
        }
      }
      return NextResponse.json({ok:true,productId:existing.id,prices:pricing})
    }
    if(body.action==='publish'){
      if(!existing)throw new Error('Save the Shopify draft before publishing.')
      if(existing.record.pricingVersion!==3)throw new Error('Save the updated 75% markup pricing before publishing.')
      const destinations=savedDestinations(existing.record)
      for(const destination of destinations){
        if(destination.campaignId!==a.campaign.id){
          const permission=await authorizeCampaignManagement(destination.campaignId,body.organizationId)
          if(!permission.ok)throw new Error('You need permission to publish to each selected store.')
        }
        const {data:links,error}=await a.db.from('campaign_shopify_collections').select('shopify_collection_id').eq('campaign_id',destination.campaignId)
        if(error)throw error
        if(!links?.some(link=>collectionGid(link.shopify_collection_id)===destination.collectionId)){
          throw new Error('A saved collection is no longer assigned to its campaign.')
        }
      }
      const media=await shopifyGraphQL(`query BuilderMedia($id:ID!){product(id:$id){media(first:10){nodes{status}}}}`,{id:existing.id})
      if(!media.product?.media.nodes.length||media.product.media.nodes.some((m:any)=>m.status!=='READY'))throw new Error('Shopify is still processing the proof images. Wait a moment and publish again.')
      const channels=await shopifyGraphQL(`query BuilderChannels{publications(first:50){nodes{id name}}}`)
      const channel=channels.publications.nodes.find((p:any)=>p.name==='Online Store')
      if(!channel)throw new Error('The Online Store publishing channel is unavailable.')
      errors((await shopifyGraphQL(updateProduct,{product:{id:existing.id,status:'ACTIVE'}})).productUpdate)
      try { errors((await shopifyGraphQL(publishProduct,{id:existing.id,input:[{publicationId:channel.id}]})).publishablePublish) }
      catch(error){
        if(existing.status==='DRAFT')errors((await shopifyGraphQL(updateProduct,{product:{id:existing.id,status:'DRAFT'}})).productUpdate)
        throw error
      }
      for(const destination of destinations){
        await assignProduct(existing.id,destination.collectionId)
        // Sync is retryable. If it fails, the UI retains the existing Shopify product.
        await syncCollection(destination.campaignId,destination.collectionId,body.organizationId)
      }
      if(macac){
        // Re-enable only the current variants, never obsolete sizes from an earlier design.
        const current=await shopifyGraphQL('query MacacPublishedSizes($id:ID!){product(id:$id){variants(first:250){nodes{id}}}}',{id:existing.id})
        const ids=current.product.variants.nodes.map((v:any)=>v.id.split('/').pop())
        const active=await a.db.from('campaign_products').update({is_active:true}).eq('campaign_id',a.campaign.id)
          .eq('shopify_product_id',existing.id.split('/').pop()).in('shopify_variant_id',ids)
        if(active.error)throw Error('Product published. Choose Sync with storefront to finish updating availability.')
        revalidateTag('builder-proofs-'+body.organizationId,{expire:0})
      }
      return NextResponse.json({ok:true,productId:existing.id,status:'ACTIVE',url:a.brand.storefront})
    }
    if(!replaceApparel&&!replacePrint&&!['save','quote','garment-options','save-print'].includes(body.action))throw new Error('Invalid product action.')
    if(!replacePrint&&body.action!=='save-print'&&body.design?.printSpec!==undefined)throw Error('Open the sticker or magnet designer to save this product.')
    if(existing&&body.action==='save')return NextResponse.json({ok:true,productId:existing.id,status:existing.status,existing:true})
    const title=typeof body.title==='string'?body.title.trim():''
    if(body.action!=='garment-options'&&(!title||title.length>150))throw new Error('Enter a product name of 1–150 characters.')
    const selection=a.brand.slug==='play-manakoa'?body.storeDestination:undefined
    let destinations:PublishDestination[]|undefined
    let collectionId:string|undefined
    if(selection!==undefined||(body.action==='save-print'&&a.brand.slug==='play-manakoa')){
      destinations=await manakoaDestinations(a,selection,body.collectionId)
      collectionId=destinations[0].collectionId
    }else{
      const {data:links,error}=await a.db.from('campaign_shopify_collections').select('shopify_collection_id').eq('campaign_id',a.campaign.id)
      if(error)throw error
      if(!links?.length)throw new Error('Assign a Shopify collection to this campaign before creating products.')
      const target=links.find((l:any)=>collectionGid(l.shopify_collection_id)===collectionGid(String(body.collectionId)))
      if(!target&&body.action!=='garment-options')throw new Error('Choose a collection assigned to this campaign.')
      if(target)collectionId=collectionGid(target.shopify_collection_id)
    }
    if(body.action==='save-print'||replacePrint){
      const spec=parsePrintSpec(body.spec)
      const label=printLabel(spec),size=printSize(spec),base=printBase(spec),material=printFinish(spec)
      const options=[{name:'Size',value:size},...(material?[{name:'Material',value:material}]:[])]
      const cut=spec.cut==='contour'?'Contour cut':material?'Square':'Rectangle'
      if(typeof body.retailPrice!=='number'||Math.round(body.retailPrice*100)/100!==body.retailPrice)
        throw Error('Enter a selling price in dollars and cents.')
      // No garment or print-location fee applies. Compute cost and proceeds on the server.
      const sku=`${a.brand.skuPrefix}-${spec.kind.toUpperCase()}-${id.slice(0,13)}`
      const row={sourceVariantId:'print',title:options.map(o=>o.value).join(' / '),sku,...contributionPrice(base,1,body.retailPrice,0)}
      const [proofUrl,artwork]=await Promise.all([checkPrintFile(body.proofUrl,'proof',a.campaign.organization_id),printArtwork(a,body.artworkUrl)])
      const design={designId:'FC-'+id,productTitle:label,printSpec:spec,artworkFiles:[artwork],proofImages:{front:proofUrl},
        printDimensions:{front:{widthIn:spec.width,heightIn:spec.height}}}
      if(existing&&!replacePrint){
        const saved=existing.record
        if(saved.organizationId!==body.organizationId||saved.draftId!==id||!saved.design?.printSpec)
          throw Error('This draft ID is already in use. Start a new product.')
        return NextResponse.json({ok:true,productId:existing.id,status:existing.status,record:saved,prices:saved.pricing,existing:true})
      }
      const record={campaignId:a.campaign.id,organizationId:body.organizationId,draftId:id,collectionId,destinations,storeDestination:selection,
        pricingVersion:3,markupShare:0.75,baseMultiplier:1,locationFee:0,pricing:[row],design,previews:[],
        createdBy:a.actorId,createdAt:new Date().toISOString()}
      const input={title,handle,status:'DRAFT',vendor:'Detroit Decal & Apparel',productType:label,
        tags:[`fc-${a.brand.slug}-builder`,`fc-builder-${a.campaign.id}`,`fc-${spec.kind}`],
        descriptionHtml:`<p>${material?material+' ':''}${label} · ${size} · ${cut}</p><p>Made to order for ${a.brand.name}.</p>`,
        productOptions:options.map(o=>({name:o.name,values:[{name:o.value}]})),
        variants:[{price:row.price.toFixed(2),inventoryPolicy:'CONTINUE',optionValues:options.map(o=>({optionName:o.name,name:o.value})),
          inventoryItem:{sku,tracked:false,requiresShipping:true,cost:base.toFixed(2)}}],
        files:[{originalSource:proofUrl,contentType:'IMAGE',alt:`${title} — ${material?material+' ':''}${label}, ${size}, ${cut}`}],
        metafields:[{namespace:BUILDER_NAMESPACE,key:'record',type:'json',value:JSON.stringify(record)}]}
      if(replacePrint)return await replaceMacacItem(a,existing,body,input,record)
      const result=errors((await shopifyGraphQL(setProduct,{input,identifier:{handle}})).productSet)
      if(!result.product)throw Error('Shopify did not return a product. Retry with the same draft.')
      return NextResponse.json({ok:true,productId:result.product.id,status:result.product.status,record,prices:record.pricing})
    }
    const design=validateDesign(body.design)
    const counts=decorationCounts(design)
    const embroidery=counts.embroidered>0
    const catalog=await shopifyGraphQL(`query BuilderCatalog($query:String!){collections(first:2,query:$query){nodes{id handle}}}`,{query:`handle:${process.env.SHOPIFY_CUSTOMIZABLE_COLLECTION_HANDLE||'customizable-apparel'}`})
    const catalogId=catalog.collections.nodes.find((c:any)=>c.handle===(process.env.SHOPIFY_CUSTOMIZABLE_COLLECTION_HANDLE||'customizable-apparel'))?.id
    if(!catalogId)throw new Error('The approved blank garment catalog is unavailable.')
    const source=await loadSource(design.shopifyProductId,catalogId,embroidery)
    // Resolve each blank independently, including mixed headwear/apparel listings.
    const hats=new Set<string>()
    if(isHeadwear(source))hats.add(source.id)
    const selected=source.variants.nodes.find((v:any)=>v.id===design.shopifyVariantId)
    if(!selected)throw new Error('The selected garment variant no longer exists.')
    const color=selected.selectedOptions.find((o:any)=>/colou?r/i.test(o.name))
    let variants=source.variants.nodes.filter((v:any)=>!color||v.selectedOptions.some((o:any)=>o.name===color.name&&o.value===color.value))
    if(color?.value!==design.garmentColor&&color)throw new Error('Proof color does not match the selected garment.')
    let options=source.options
    const getColor=(variant:any)=>optionValue(variant,/^colou?r$/i)
    const getSize=(variant:any)=>optionValue(variant,/^size$/i)
    if(body.action==='garment-options'){
      const garment=body.productId===source.id||!body.productId?source:await loadSource(body.productId,catalogId,embroidery)
      const colors=[...new Set(garment.variants.nodes.filter((variant:any)=>getSize(variant)).map(getColor).filter(Boolean))]
      return NextResponse.json({title:garment.title,colors})
    }
    if(body.garments!==undefined){
      if(!Array.isArray(body.garments)||!body.garments.length||body.garments.length>3)throw new Error('Choose up to three garment fits.')
      const fits=new Set<string>()
      const sourceIds=new Set<string>()
      const configured=[]
      for(const [index,selection] of body.garments.entries()){
        const {fit,productId,colors}=selection||{}
        if(!['Unisex',"Women’s",'Youth'].includes(fit)||fits.has(fit)||typeof productId!=='string'||sourceIds.has(productId)||(!index&&productId!==source.id)){
          throw new Error('Choose a different catalog garment for each fit.')
        }
        if(!Array.isArray(colors)||!colors.length||colors.length>250||colors.some(color=>typeof color!=='string')||(!index&&!colors.includes(color?.value))){
          throw new Error('Select colors for each fit and keep the original proof color.')
        }
        fits.add(fit)
        sourceIds.add(productId)
        const garment=index===0?source:await loadSource(productId,catalogId,embroidery)
        if(isHeadwear(garment))hats.add(garment.id)
        const matches=garment.variants.nodes.filter((variant:any)=>getSize(variant)&&colors.includes(getColor(variant)))
        if(colors.some(color=>!matches.some((variant:any)=>getColor(variant)===color)))throw new Error('A selected color is no longer available for this fit.')
        for(const variant of matches){
          configured.push({...variant,sourceProductId:productId,selectedOptions:[
            {name:'Fit',value:fit},
            {name:'Color',value:getColor(variant)},
            {name:'Size',value:getSize(variant)},
          ]})
        }
      }
      variants=configured
      options=[{name:'Fit'},{name:'Color'},{name:'Size'}]
      if(new Set(variants.map((variant:any)=>JSON.stringify(variant.selectedOptions))).size!==variants.length){
        throw new Error('A selected garment has multiple variants with the same fit, color, and size. Choose another blank.')
      }
    }
    if(variants.length>250)throw new Error('Select fewer colors to stay within 250 storefront variants.')

    const retailPrices=body.retailPrices||{}
    if(typeof retailPrices!=='object'||Array.isArray(retailPrices))throw new Error('Invalid selling prices.')
    const pricing=[...variants].sort((a:any,b:any)=>apparelSizeRank(getSize(a))-apparelSizeRank(getSize(b))).map((v:any)=>{
      if((replaceApparel||body.action==='save')&&!Object.prototype.hasOwnProperty.call(retailPrices,v.id))throw new Error('Set a selling price for every size before saving.')
      return {sourceVariantId:v.id,title:v.selectedOptions.map((o:any)=>o.value).join(' / '),sku:`${a.brand.skuPrefix}-${id.slice(0,8)}-${v.id.split('/').pop()}`,sourceSku:v.sku||null,sourceProductId:v.sourceProductId||source.id,...apparelPrice(v,hats.has(v.sourceProductId||source.id),counts,retailPrices[v.id],fee())}
    })
    if(body.action==='quote')return NextResponse.json({prices:pricing,baseMultiplier:MACAC_BASE_MULTIPLIER})
    if(replaceApparel){
      const prior=existing.record.design
      const unchangedProof=Object.keys(design.proofImages).some(side=>
        design.proofImages[side]===prior.proofImages?.[side] && (
          design.shopifyProductId!==prior.shopifyProductId || design.garmentColor!==prior.garmentColor ||
          JSON.stringify(design.placements[side])!==JSON.stringify(prior.placements?.[side])
        ))
      if(!design.designId||prior.designId===design.designId||unchangedProof)
        throw Error('Review the revised artwork in Design Studio to generate fresh proofs.')
    }
    if(macac&&body.garments){
      design.garments=body.garments.map((g:any)=>({fit:g.fit,productId:g.productId,colors:g.colors,
        title:design.garments?.find((row:any)=>row.productId===g.productId)?.title||g.fit}))
    }
    const previews=body.garments ? checkedGarmentProofs(design,variants) : []
    const record={...(onboarding?{onboarding:true}:{}),previews,campaignId:a.campaign.id,organizationId:body.organizationId,draftId:id,collectionId,destinations,storeDestination:selection,pricingVersion:3,markupShare:0.75,baseMultiplier:MACAC_BASE_MULTIPLIER,locationFee:fee(),pricing,design,createdBy:a.actorId,createdAt:new Date().toISOString()}
    const pricingByVariant=new Map(pricing.map((row:any)=>[row.sourceVariantId,row] as const))
    const sourcing=macac||a.brand.slug==='play-manakoa'?await loadManakoaBlanks(pricing,source.id):null
    const input={title,handle,status:'DRAFT',vendor:sourcing?.vendor??'Detroit Decal & Apparel',tags:[`fc-${a.brand.slug}-builder`,`fc-builder-${a.campaign.id}`],descriptionHtml:`<p>Made to order for ${a.brand.name}.</p>`,
      productOptions:options.map((o:any)=>({name:o.name,values:[...new Set<string>(variants.map((v:any)=>v.selectedOptions.find((s:any)=>s.name===o.name)?.value))].sort((a,b)=>/^size$/i.test(o.name)?apparelSizeRank(a)-apparelSizeRank(b):0).map(name=>({name}))})),
      variants:variants.map((v:any)=>{
        const row=pricingByVariant.get(v.id)!
        const blank=sourcing?.variants.get(v.id)
        if(sourcing&&!blank)throw Error('Unable to match a selected size to its original blank.')
        if(embroidery && hats.has(row.sourceProductId) && blank && Number(blank.cost)!==Number(v.inventoryItem.unitCost.amount))
          throw Error('The original hat cost changed. Refresh base pricing and try again.')
        return {price:row.price.toFixed(2),inventoryPolicy:'CONTINUE',optionValues:v.selectedOptions.map((o:any)=>({optionName:o.name,name:o.value})),
          inventoryItem:{sku:row.sku,tracked:false,requiresShipping:true,...(blank?.cost!=null?{cost:blank.cost}:{})},
          ...(blank?{metafields:blank.metafields}:{})}
      }),
      files:Object.entries(design.proofImages).map(([placement,url])=>({originalSource:url,contentType:'IMAGE',alt:`${title} — ${placement}`})),
      metafields:[{namespace:BUILDER_NAMESPACE,key:'record',type:'json',value:JSON.stringify(record)},...(sourcing?.metafields??[])]}
    if(replaceApparel)return await replaceMacacItem(a,existing,body,input,record)
    if(macac&&body.description?.trim())input.descriptionHtml=productCopy(body.description)
    const result=errors((await shopifyGraphQL(setProduct,{input,identifier:{handle}})).productSet)
    if(!result.product)throw new Error('Shopify did not return a product. Retry with the same draft.')
    return NextResponse.json({ok:true,productId:result.product.id,status:result.product.status})
  }catch(e){
    console.error('Product builder write failed',e)
    const message=e instanceof Error?e.message:'Unable to save this product.'
    if(/ACCESS_DENIED|access scope|Access denied/i.test(message)){clearShopifyAccessToken();return NextResponse.json({error:'The Shopify connection needs permission to create and publish products. Please contact Detroit Decal & Apparel to complete the store connection.'},{status:403})}
    return NextResponse.json({error:message},{status:400})
  }
}

const garmentPlacements = new Set(['left-chest', 'right-chest', 'full-front', 'full-back', 'left-sleeve', 'right-sleeve'])

export async function PATCH(request: Request) {
  try {
    if (request.headers.get('origin') !== new URL(request.url).origin) {
      return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
    }
    const {organizationId, campaignId, graphicId, printWidth, placement:previousPlacement, placementNote, storefrontEnabled, name} = await request.json()
    const a = await access(organizationId || '', campaignId || '')
    if (!a.ok) return NextResponse.json({error:a.error},{status:a.status})
    if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 180)) {
      return NextResponse.json({error:'Enter an artwork name of 1 to 180 characters.'},{status:400})
    }
    const note=String(placementNote??previousPlacement??'').trim().slice(0,300)
    const placement=suggestedPlacement(note)
    if (typeof printWidth !== 'number' || !Number.isFinite(printWidth) || printWidth < 0.25 || printWidth > 24 ||
        !garmentPlacements.has(placement) || typeof storefrontEnabled !== 'boolean') {
      return NextResponse.json({error:'Set a width between 0.25 and 24 inches and choose a garment placement.'},{status:400})
    }
    const {data,error} = await a.db.from('organization_graphics')
      .update({...(name === undefined ? {} : {name:name.trim()}),print_width_inches:printWidth,garment_placement:placement,placement_note:note,storefront_enabled:storefrontEnabled})
      .eq('organization_id',organizationId).eq('id',requireBuilderId(graphicId)).is('deleted_at',null).select('id').maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({error:'Artwork was not found in this store.'},{status:404})
    return NextResponse.json({ok:true})
  } catch (error) {
    console.error('Store designer artwork settings failed', error)
    return NextResponse.json({error:'Unable to save artwork settings.'},{status:400})
  }
}

// Preserve the row and original asset for paid orders and review history.
export async function DELETE(request: Request) {
  try {
    if (request.headers.get('origin') !== new URL(request.url).origin) {
      return NextResponse.json({error:'Invalid request origin.'},{status:403})
    }
    const {organizationId, campaignId, graphicId} = await request.json()
    const a = await access(organizationId || '', campaignId || '')
    if (!a.ok) return NextResponse.json({error:a.error},{status:a.status})
    const {data,error} = await a.db.from('organization_graphics')
      .update({deleted_at:new Date().toISOString(),storefront_enabled:false})
      .eq('organization_id',organizationId).eq('id',requireBuilderId(graphicId))
      .is('deleted_at',null).select('id').maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({error:'Artwork was not found in this store.'},{status:404})
    return NextResponse.json({ok:true})
  } catch (error) {
    console.error('Store designer artwork deletion failed',error)
    return NextResponse.json({error:'Unable to delete artwork.'},{status:400})
  }
}
