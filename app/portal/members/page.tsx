import {viewAsIdentity} from '@/lib/portal/view-as'
import AccessCenterTabs from '@/components/portal/AccessCenterTabs'
import AccessRequests from '@/components/portal/AccessRequests'
import PortalShell from '@/components/portal/PortalShell'
import {getPortalData} from '@/lib/portal/data'
import {excludeOwnerActivity} from '@/lib/activity/exclusions'
import ActivityDetails from '@/components/activity/ActivityDetails'
import Link from "next/link"
import { departmentActivityPages } from "@/lib/activity/department"
import { EMMETT_SLUG } from "@/lib/branding/product-builder"
import { redirect } from "next/navigation"
import OrganizationMemberManager from "@/components/admin/OrganizationMemberManager"
import PinAccessManager from "@/components/admin/PinAccessManager"

export const dynamic="force-dynamic"

const activityLabels:Record<string,string>={sign_in:"Signed in",page_view:"Viewed page",download:"Downloaded a file",request:"Portal action",storefront_sign_in:"Signed in to storefront",storefront_view:"Viewed storefront",storefront_action:"Storefront action"}
const activityTime=new Intl.DateTimeFormat("en-US",{timeZone:"America/Detroit",dateStyle:"medium",timeStyle:"short"})

export default async function PortalMembers({searchParams}:{searchParams:Promise<{org?:string;campaign?:string;tab?:string}>}){
  const {org,campaign,tab}=await searchParams
  const d=await getPortalData(org,campaign,'members')
  const {db,organizationId,platform}=d
  const organization=d.org
  if(!d.canManage||d.collectionOnly)redirect('/portal?org='+organizationId)
  const canViewActivity=platform||d.memberRole==='owner'||d.memberRole==='admin'

  const canReviewAccess=canViewActivity&&(!['macac','play-manakoa'].includes(organization.slug)||!await viewAsIdentity())
  const pinFields="id,display_name,email,access_status,role,active,created_at,reviewed_at"
  const macac=organization.slug==='macac'&&organization.id==='9434cfa4-934a-40da-ac52-88be9f4cc33f'
  const requestFields=canViewActivity&&macac?',requested_position,requested_permissions':''
  const [{data:members,error:membersError},{data:pinCredentials,error:pinError}]=await Promise.all([
    db.from("organization_members").select("id,user_id,role,created_at").eq("organization_id",organizationId).order("created_at"),
    db.from("portal_pin_credentials").select(pinFields+requestFields).eq("organization_id",organizationId).order("created_at")
  ])

  const users=new Map<string,{email:string;confirmed:boolean}>()
  let page=1
  for(let i=0;i<10;i++){
    const {data}=await db.auth.admin.listUsers({page,perPage:1000})
    for(const u of data.users) users.set(u.id,{email:u.email||u.id,confirmed:!!u.email_confirmed_at})
    if(data.users.length<1000) break
    page++
  }

  const rows=(members||[]).map((m:any)=>{const u=users.get(m.user_id);return {...m,email:u?.email||null,confirmed:!!u?.confirmed}})
  const pinIds=(pinCredentials||[]).map((credential:any)=>credential.id)
  const {data:pinEvents}=canViewActivity&&pinIds.length
    ?await db.from("portal_pin_login_events").select("credential_id,logged_in_at").in("credential_id",pinIds).order("logged_in_at",{ascending:false})
    :{data:[] as any[]}
  const pinStats=new Map<string,{loginCount:number;lastLogin:string|null}>()
  for(const event of pinEvents||[]){
    const current=pinStats.get(event.credential_id)||{loginCount:0,lastLogin:null}
    current.loginCount+=1
    current.lastLogin||=event.logged_in_at
    pinStats.set(event.credential_id,current)
  }
  const pins=(pinCredentials||[]).map((credential:any)=>({...credential,...(pinStats.get(credential.id)||{loginCount:0,lastLogin:null})}))

  const pages=departmentActivityPages(organizationId)
  if(organization.slug===EMMETT_SLUG)pages["/fundraisers/"+EMMETT_SLUG]="Personnel Storefront"
  const {data:activity,error:activityError}=canViewActivity
    ?await excludeOwnerActivity(db.from("portal_activity_log").select("id,created_at,actor_id,actor_name,auth_type,kind,path,detail,context,request_meta")
      .eq("organization_id",organizationId).in("kind",Object.keys(activityLabels)).in("auth_type",["account","pin","storefront_badge"]))
      .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(50)
    :{data:null,error:null}

  const [visitorResult,visitorSummary]=canViewActivity?await Promise.all([
    excludeOwnerActivity(db.from('portal_activity_log').select('id,created_at,actor_id,actor_name,auth_type,kind,path,detail,request_meta').eq('organization_id',organizationId).in('kind',['storefront_view','storefront_action'])).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(50),
    db.rpc('store_visitor_summary',{p_org:organizationId}),
  ]):[{data:[],error:null},{data:[],error:null}]
  const summary=visitorSummary.data?.[0]

  return <PortalShell departmentCheckedAt={d.departmentCheckedAt} org={d.org} campaign={d.campaign} campaigns={d.campaigns} userEmail={d.user.email||""} organizationId={d.organizationId} platform={d.platform} pinAccess={!!d.pinSession} canEditCampaign={d.canEditCampaign} canReviewAccess={canReviewAccess}><div className={"portal-page"+(organization.slug==="macac"?" macac-theme":"")}>
    <div className="portal-page-top">
      <div>
        <div className="portal-kicker">USERS &amp; ACCESS</div>
        <h1>{organization.name}</h1>
        <p>Track store visits, review user activity, and manage department access.</p>
      </div>
      <Link href={organization.organization_type === "detroit_fire_station" ? "/station/"+organizationId : "/portal?org="+organizationId} className="portal-secondary">Back to Overview</Link>
    </div>

    <AccessCenterTabs organizationId={organizationId} pending={pins.filter((p:any)=>p.access_status==='pending').length} canTrack={canViewActivity} initialTab={tab}>
      {canViewActivity&&<section className="portal-card" aria-labelledby="store-visitor-activity">
      <div className="portal-card-head"><div><h2 id="store-visitor-activity">Visitor tracking</h2><p>Website visitors only: storefront and customer-designer activity. Anonymous IDs identify a browser session, not a verified person.</p></div></div>
      {visitorSummary.error?<p role="alert">Visitor totals are temporarily unavailable.</p>:<div style={{display:'flex',gap:28,flexWrap:'wrap',padding:20}}><div><strong>{Number(summary?.page_views||0).toLocaleString()}</strong><small className="fc-member-id">Page views · last 7 days</small></div><div><strong>{Number(summary?.browser_sessions||0).toLocaleString()}</strong><small className="fc-member-id">Browser sessions · last 7 days</small></div><div><strong>{Number(summary?.bot_views||0).toLocaleString()}</strong><small className="fc-member-id">Recognized bot views · separate</small></div></div>}
      {visitorResult.error?<p role="alert">Unable to load visitor activity.</p>:!visitorResult.data?.length?<p>No store visits recorded yet.</p>:<div className="fc-table-scroll"><table className="fc-table"><thead><tr><th>When</th><th>Visitor</th><th>Page &amp; activity</th><th>Device, network &amp; location</th></tr></thead><tbody>{visitorResult.data.map((event:any)=><tr key={event.id}><td><time dateTime={event.created_at}>{activityTime.format(new Date(event.created_at))}</time></td><td><strong>{event.actor_name}</strong><small className="fc-member-id">{event.actor_id?.startsWith('player:')?'Players':event.auth_type==='storefront_badge'?'Badge-verified store member':event.auth_type==='visitor'?'Anonymous browser':event.auth_type==='pin'?'PIN member':'Account user'}</small></td><td><code>{event.path}</code><br/><small>{event.detail}</small>{event.request_meta?.utm?.utm_source&&<small className="fc-member-id">Campaign source: {event.request_meta.utm.utm_source}</small>}</td><td><ActivityDetails meta={event.request_meta}/></td></tr>)}</tbody></table></div>}
    </section>}
      {canViewActivity&&<section className="portal-card" aria-labelledby="department-member-activity">
      <div className="portal-card-head">
        <div><h2 id="department-member-activity">User tracking</h2><p>Up to 50 recent events from authorized PIN, email, and badge-verified store users. Times are shown in Detroit time.</p></div>
      </div>
      {activityError?<p role="alert">Unable to load member activity. Refresh to try again.</p>
        :!activity?.length?<p>No user activity has been recorded yet.</p>
        :<div className="fc-table-scroll"><table className="fc-table">
          <thead><tr><th scope="col">When</th><th scope="col">Member</th><th scope="col">Activity</th><th scope="col">Area &amp; action</th><th scope="col">Device, network &amp; location</th></tr></thead>
          <tbody>{activity.map((event:any)=><tr key={event.id}>
            <td><time dateTime={event.created_at}>{activityTime.format(new Date(event.created_at))}</time></td>
            <td><strong>{event.actor_name}</strong><small className="fc-member-id">{event.actor_id?.startsWith('player:')?'Players':event.auth_type==="storefront_password"?"Store password":event.auth_type==="storefront_badge"?"Storefront badge":event.auth_type==="pin"?"PIN":"Account"}</small></td>
            <td>{activityLabels[event.kind]}</td><td>{pages[event.path]||event.path}<br/><small>{event.detail||event.context}</small></td><td><ActivityDetails meta={event.request_meta}/></td>
          </tr>)}</tbody>
        </table></div>}
    </section>}
      {<div>{canViewActivity&&!membersError&&!pinError?<>    <div className="portal-card">
      <div className="portal-card-head">
        <div><span>ACCESS CONTROL</span><h2>Department Members</h2></div>
        <strong>{rows.length}</strong>
      </div>
      <OrganizationMemberManager organizationId={organizationId} members={rows} canAssignOwner={!!platform||d.memberRole==='owner'}/>
    </div>

    <div className="portal-card">
      <div className="portal-card-head">
        <div><span>QUICK ACCESS</span><h2>PIN Members</h2><p>Create PIN access and update roles for approved department users.</p></div>
        <strong>{pins.filter((p:any)=>p.access_status==='approved').length}</strong>
      </div>
      <PinAccessManager organizationId={organizationId} credentials={pins.filter((p:any)=>p.access_status==='approved')} canAssignOwner={!!platform||d.memberRole==='owner'} canAssignCollections={!!platform} showLoginActivity={canViewActivity}/>
    </div>

</>:<p className="fc-note" role={membersError||pinError?"alert":undefined}>{membersError||pinError?"Unable to load department access. Refresh to try again.":"An owner or admin must manage department access."}</p>}</div>}
      {canViewActivity&&(pinError?<p role="alert">Unable to load access requests. Refresh to try again.</p>:<AccessRequests key={organizationId} requests={pins} canAssignOwner={!!platform||d.memberRole==='owner'} macacReview={macac?(platform&&canReviewAccess?'platform':'readonly'):undefined}/>)}
    </AccessCenterTabs>
  </div></PortalShell>
}
