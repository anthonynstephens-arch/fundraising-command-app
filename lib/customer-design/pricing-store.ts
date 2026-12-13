import 'server-only'
import {createAdminClient} from '@/lib/supabase/admin'
import {noMarkup} from '@/lib/customer-design/pricing'
import type {PricingRule} from '@/lib/customer-design/pricing'

export async function readDesignerPricing(db:ReturnType<typeof createAdminClient>,campaignId:string):Promise<PricingRule>{
  const {data,error}=await db.from('customer_designer_pricing')
    .select('kind,units,revision,campaign_product_id').eq('campaign_id',campaignId).maybeSingle()
  if(error)throw error
  return data||noMarkup
}
