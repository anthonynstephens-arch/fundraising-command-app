import 'server-only'
import {createAdminClient} from '@/lib/supabase/admin'

export async function customerDesignerChoice(organizationSlug:string):Promise<'enabled'|'disabled'|null>{
 try{
  const {data,error}=await createAdminClient().from('organization_onboarding')
   .select('mode:plan->>designer,organizations!inner(slug)').eq('organizations.slug',organizationSlug).maybeSingle()
  if(error)throw error
  return data?.mode==='disabled'||data?.mode==='enabled'?data.mode:null
 }catch{
  console.warn('Customer designer preference is temporarily unavailable')
  return 'disabled'
 }
}
