import {createAdminClient} from '@/lib/supabase/admin'
import {stock} from '@/lib/manakoa/release-server'
import {stores} from '@/lib/manakoa/server'
import {storeAllowed} from '@/lib/public/store-password'
export const dynamic='force-dynamic'
export async function GET(request:Request){
 const slug=new URL(request.url).searchParams.get('store')||''
 if(!stores.includes(slug))return new Response(null,{status:404})
 const {data}=await createAdminClient().from('campaigns').select('id,organization_id').eq('slug',slug).in('status',['active','completed']).neq('campaign_type','designer').maybeSingle()
 if(!data||!await storeAllowed(data.organization_id,slug))return new Response(null,{status:404})
 return Response.json(await stock(data.id),{headers:{'Cache-Control':'private,no-store'}})
}
