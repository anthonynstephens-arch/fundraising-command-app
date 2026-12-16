import {redirect} from 'next/navigation'
import {getPortalData} from '@/lib/portal/data'
import {viewAsIdentity} from '@/lib/portal/view-as'
import {getPortalPinSession} from '@/lib/pin-auth'
import {createClient} from '@/lib/supabase/server'
import {createAdminClient} from '@/lib/supabase/admin'
import PortalShell from '@/components/portal/PortalShell'
import CustomerDesignReviews from '@/components/portal/CustomerDesignReviews'
export const dynamic='force-dynamic'
export default async function Page({searchParams}:{searchParams:Promise<{org?:string;campaign?:string;review?:string}>}){
 const {org,campaign,review}=await searchParams
 const [pin,auth]=await Promise.all([getPortalPinSession({includeCollectionAccess:true}),createClient()])
 const {data:{user}}=await auth.auth.getUser()
 if(!pin&&!user){
   const db=createAdminClient()
   const {data:agency}=await db.from('organizations').select('slug').eq('id',org||'').eq('is_active',true).maybeSingle()
   const next='/portal/design-approvals?'+new URLSearchParams({...(org?{org}:{}),...(campaign?{campaign}:{}),...(review?{review}:{})})
   redirect((agency?'/departments/'+agency.slug+'/login':'/login')+'?next='+encodeURIComponent(next))
 }
 const d=await getPortalData(org,campaign,'product-builder')
 if(!d.canEditCampaign||!d.campaign)redirect('/portal')
 const canReviewAccess=!d.collectionOnly&&(d.platform||d.memberRole==='owner'||d.memberRole==='admin')&&!await viewAsIdentity()
 return <PortalShell departmentCheckedAt={d.departmentCheckedAt} org={d.org} campaign={d.campaign} campaigns={d.campaigns} userEmail={d.user.email||''} organizationId={d.organizationId} platform={d.platform} canEditCampaign={d.canEditCampaign} canReviewAccess={canReviewAccess} pinAccess={!!d.pinSession} collectionOnly={!!d.collectionOnly}>
 <CustomerDesignReviews key={d.campaign.id} organizationId={d.organizationId} campaignId={d.campaign.id} initialReviewId={review}/>
 </PortalShell>
}
