import {notFound,redirect} from 'next/navigation'
import Directory from '@/components/onboarding/Directory'
import Onboarding from '@/components/onboarding/Onboarding'
import {getOnboardingAccess,listOnboardingOrganizations} from '@/lib/onboarding/access'
import {directoryPlans,present,workspace} from '@/lib/onboarding/server'
import {progress} from '@/lib/onboarding/workflow'
import {requirePlatformAdmin} from '@/lib/admin/require-platform-admin'
import {viewAsIdentity} from '@/lib/portal/view-as'

export const dynamic='force-dynamic'
export default async function Page({searchParams}:{searchParams:Promise<{org?:string;step?:string}>}){
 const {org,step}=await searchParams
 if(!(await requirePlatformAdmin()).ok||await viewAsIdentity())redirect('/portal')
 if(!org){
  const organizations=await listOnboardingOrganizations()
  const plans=await directoryPlans()
  return <Directory entries={organizations.map(o=>{
   const p=plans.get(o.id)
   return {...o,...(p?progress(p):{approved:0,total:0,review:0}),enabled:p?.enabled||false,launchDate:p?.launchDate||'',launchedAt:p?.launchedAt||''}
  })}/>
 }
 const a=await getOnboardingAccess(org)
 if(!a.ok||!a.platform)notFound()
 const data=await workspace(a)
 if(!data)notFound()
 return <Onboarding key={a.org.id+'-'+(step||'')} initialStep={step} initial={present(data)}/>
}
