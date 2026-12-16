import {notFound,redirect} from 'next/navigation'
import Onboarding from '@/components/onboarding/Onboarding'
import {getOnboardingAccess} from '@/lib/onboarding/access'
import {workspace,present} from '@/lib/onboarding/server'

export const dynamic='force-dynamic'
export default async function Page({searchParams}:{searchParams:Promise<{org?:string}>}){
 const {org}=await searchParams
 if(!org)redirect('/portal')
 const a=await getOnboardingAccess(org,'platform')
 if(!a.ok){
  if(a.status===401)redirect('/login')
  if(a.status===503)return <main><h1>Onboarding is temporarily unavailable</h1><a href="/portal">Return to the portal</a></main>
  notFound()
 }
 if(a.platform)redirect('/dashboard/onboarding?org='+a.org.id)
 const data=await workspace(a)
 if(!data)notFound()
 return <main><Onboarding key={a.org.id} initial={present(data)}/></main>
}
