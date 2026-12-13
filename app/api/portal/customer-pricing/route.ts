import {NextResponse} from 'next/server'
import {authorizeCampaignAdministration} from '@/lib/portal/authorize-campaign'
import {productBuilderBrand} from '@/lib/branding/product-builder'
import {parseMarkup} from '@/lib/customer-design/pricing'
import {readDesignerPricing} from '@/lib/customer-design/pricing-store'

export const dynamic='force-dynamic'
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})

async function settings(req:Request,write:boolean){
  try{
    const url=new URL(req.url)
    if(write&&req.headers.get('origin')!==url.origin)return reply({error:'Save pricing from your store portal.'},403)
    const input=write?await req.json():Object.fromEntries(url.searchParams)
    const {organizationId,campaignId}=input
    if(!organizationId||!campaignId||typeof organizationId!=='string'||typeof campaignId!=='string')return reply({error:'Select a store.'},400)
    const access=await authorizeCampaignAdministration(campaignId,organizationId)
    if(!access.ok)return reply({error:access.error},access.status)
    const {db,campaign,actorId}=access
    const {data:org,error}=await db.from('organizations').select('slug').eq('id',organizationId).eq('is_active',true).maybeSingle()
    if(error)throw error
    if(!org||!productBuilderBrand(org.slug))return reply({error:'Customer designer unavailable.'},403)
    const name=campaign.name
    if(!write){
      const {kind,units,revision}=await readDesignerPricing(db,campaign.id)
      return reply({name,kind,units,revision})
    }
    const rule=parseMarkup(input.kind,input.amount)
    if(!rule||!Number.isSafeInteger(input.revision)||input.revision<0)return reply({error:'Enter a positive markup with up to two decimal places or turn it off.'},400)
    const {data:revision,error:saveError}=await db.rpc('save_customer_designer_pricing',{
      target_campaign:campaign.id,expected_revision:input.revision,markup_kind:rule.kind,markup_units:rule.units,actor_id:actorId,
    })
    if(saveError)throw saveError
    if(revision===null)return reply({error:'Another admin changed pricing. Reload the saved setting before editing.'},409)
    return reply({name,...rule,revision})
  }catch{return reply({error:'Unable to access customer pricing. Please try again.'},503)}
}
export function GET(req:Request){return settings(req,false)}
export function POST(req:Request){return settings(req,true)}
