import {NextResponse} from 'next/server'
import {revalidatePath} from 'next/cache'
import {authorizeCampaignManagement} from '@/lib/portal/authorize-campaign'
import {validSections} from '@/lib/public/store-sections'
import type {SectionProduct,StoreLayout} from '@/lib/public/store-sections'

export const dynamic='force-dynamic'
const failure=(error:string,status=400)=>NextResponse.json({error},{status})

async function sections(request:Request,write:boolean) {
  try {
    const url=new URL(request.url)
    if(write && request.headers.get('origin')!==url.origin)return failure('Use the store portal to save your changes.',403)
    const body=write?await request.json():Object.fromEntries(url.searchParams)
    const {campaignId,organizationId}=body
    if(typeof campaignId!=='string'||typeof organizationId!=='string')return failure('Choose a store first.')
    const access=await authorizeCampaignManagement(campaignId,organizationId)
    if(!access.ok)return failure(access.error,access.status)
    const {db,campaign}=access
    const isMacac=campaign.slug==='macac'
    if(!isMacac&&!['manakoa-volleyball','manakoa-flag-football'].includes(campaign.slug))return failure('Select a store with section editing enabled.')
    if(isMacac){
      if(access.canRemoveProducts!==true)return failure('Only MACAC administrators can manage store sections.',403)
      const {data:organization,error}=await db.from('organizations').select('id')
        .eq('id',organizationId).eq('slug','macac').eq('is_active',true).maybeSingle()
      if(error)throw error
      if(!organization)return failure('MACAC storefront unavailable.',403)
    }
    const storeUrl=isMacac?'/stores/macac':'/stores/play-manakoa/'+campaign.slug.slice('manakoa-'.length)
    const {data:rows,error}=await db.from('campaign_products').select('shopify_product_id,title,image_url')
      .eq('campaign_id',campaignId).eq('is_active',true)
    if(error)throw error
    const catalog=new Map<string,SectionProduct>()
    for(const row of rows||[]){
      if(!row.shopify_product_id)continue
      const id=String(row.shopify_product_id)
      if(!catalog.has(id))catalog.set(id,{id,title:row.title,image:row.image_url||null})
    }
    if(!write){
      const {data,error:readError}=await db.from('campaigns').select('storefront_sections')
        .eq('id',campaignId).eq('organization_id',organizationId).single()
      if(readError)throw readError
      const layout:StoreLayout=data.storefront_sections
      const sections=layout.sections.map(group=>({...group,productIds:group.productIds.filter(id=>catalog.has(id))}))
      return NextResponse.json({name:campaign.name,slug:campaign.slug,storeUrl,revision:layout.revision,sections,
        products:[...catalog.values()].sort((a,b)=>a.title.localeCompare(b.title))},{headers:{'Cache-Control':'no-store'}})
    }
    if(!Number.isSafeInteger(body.revision)||body.revision<0) return failure('Reload the section list and try again.')
    let groups
    try{groups=validSections(body.sections,new Set(catalog.keys()))}catch(e){return failure((e as Error).message)}
    const layout={revision:body.revision+1,sections:groups}
    const {data,error:saveError}=await db.from('campaigns').update({storefront_sections:layout,updated_at:new Date().toISOString()})
      .eq('id',campaignId).eq('organization_id',organizationId)
      .eq('storefront_sections->>revision',String(body.revision)).select('id').maybeSingle()
    if(saveError)throw saveError
    if(!data)return failure('Another manager saved a newer layout. Reload before editing again.',409)
    revalidatePath(storeUrl)
    return NextResponse.json(layout)
  }catch(error){
    console.error('Store section request failed',error)
    return failure('Unable to access the store sections. Try again.',500)
  }
}
export const GET=(request:Request)=>sections(request,false)
export const POST=(request:Request)=>sections(request,true)
