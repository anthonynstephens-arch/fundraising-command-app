import ActivityDetails from '@/components/activity/ActivityDetails'
import Link from "next/link"
import { departmentActivityPages } from "@/lib/activity/department"
import { EMMETT_SLUG } from "@/lib/branding/product-builder"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getPortalPinSession } from "@/lib/pin-auth"
import OrganizationMemberManager from "@/components/admin/OrganizationMemberManager"
import PinAccessManager from "@/components/admin/PinAccessManager"

export const dynamic="force-dynamic"

const activityLabels:Record<string,string>={sign_in:"Signed in",page_view:"Viewed page",download:"Downloaded a file",request:"Portal action",storefront_sign_in:"Signed in to storefront"}
const activityTime=new Intl.DateTimeFormat("en-US",{timeZone:"America/Detroit",dateStyle:"medium",timeStyle:"short"})

export default async function PortalMembers({searchParams}:{searchParams:Promise<{org?:string}>}){
  const {org}=await searchParams
  const auth=await createClient()
  const [{data:{user}},pinSession]=await Promise.all([auth.auth.getUser(),getPortalPinSession()])
  if(!user&&!pinSession) redirect("/login")

  const db=createAdminClient()
  const [{data:platform},{data:memberships}]=await Promise.all([
    user?db.from("platform_admins").select("role").eq("user_id",user.id).eq("is_active",true).maybeSingle():Promise.resolve({data:null}),
    user?db.from("organization_members").select("organization_id,role").eq("user_id",user.id):Promise.resolve({data:[] as any[]})
  ])

  const organizationId=org||pinSession?.organizationId||memberships?.[0]?.organization_id
  if(!organizationId) redirect("/portal")

  const own=memberships?.find((m:any)=>m.organization_id===organizationId)
  const pinRole=pinSession&&pinSession.organizationId===organizationId?pinSession.role:null
  const role=own?.role||pinRole
  const canManage=!!platform||role==="owner"||role==="admin"||role==="manager"
  const canViewActivity=!!platform||role==="owner"||role==="admin"
  if(!canManage) redirect("/portal?org="+organizationId)

  const {data:organization}=await db.from("organizations").select("id,name,slug,organization_type").eq("id",organizationId).maybeSingle()
  if(!organization) redirect("/portal")

  const [{data:members},{data:pinCredentials}]=await Promise.all([
    db.from("organization_members").select("id,user_id,role,created_at").eq("organization_id",organizationId).order("created_at"),
    db.from("portal_pin_credentials").select("id,display_name,email,access_status,role,active,created_at").eq("organization_id",organizationId).order("created_at")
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
    ?await db.from("portal_activity_log").select("id,created_at,actor_name,auth_type,kind,path,detail,context,request_meta")
      .eq("organization_id",organizationId).in("kind",Object.keys(activityLabels))
      .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(50)
    :{data:null,error:null}

  return <div className={"portal-page"+(organization.slug==="macac"?" macac-theme":"")}>
    <div className="portal-page-top">
      <div>
        <div className="portal-kicker">MEMBER ACCESS</div>
        <h1>{organization.name}</h1>
        <p>Add department users and control exactly what each role can do.</p>
      </div>
      <Link href={organization.organization_type === "detroit_fire_station" ? "/station/"+organizationId : "/portal?org="+organizationId} className="portal-secondary">Back to Overview</Link>
    </div>

    <div className="portal-card">
      <div className="portal-card-head">
        <div><span>ACCESS CONTROL</span><h2>Department Members</h2></div>
        <strong>{rows.length}</strong>
      </div>
      <OrganizationMemberManager organizationId={organizationId} members={rows}/>
    </div>

    <div className="portal-card">
      <div className="portal-card-head">
        <div><span>QUICK ACCESS</span><h2>PIN Members</h2><p>Approve requested access or create a department PIN.</p></div>
        <strong>{pins.length}</strong>
      </div>
      <PinAccessManager organizationId={organizationId} credentials={pins} canAssignCollections={!!platform} canApprove={canViewActivity} showLoginActivity={canViewActivity}/>
    </div>

    {canViewActivity&&<section className="portal-card" aria-labelledby="department-member-activity">
      <div className="portal-card-head">
        <div><h2 id="department-member-activity">Member Activity</h2><p>Up to 50 recent events for this department. Times are shown in Detroit time.</p></div>
      </div>
      {activityError?<p role="alert">Unable to load member activity. Refresh to try again.</p>
        :!activity?.length?<p>No department activity has been recorded yet.</p>
        :<div className="fc-table-scroll"><table className="fc-table">
          <thead><tr><th scope="col">When</th><th scope="col">Member</th><th scope="col">Activity</th><th scope="col">Area &amp; action</th><th scope="col">Device, network &amp; location</th></tr></thead>
          <tbody>{activity.map(event=><tr key={event.id}>
            <td><time dateTime={event.created_at}>{activityTime.format(new Date(event.created_at))}</time></td>
            <td><strong>{event.actor_name}</strong><small className="fc-member-id">{event.auth_type==="storefront_password"?"Store password":event.auth_type==="storefront_badge"?"Storefront badge":event.auth_type==="pin"?"PIN":"Account"}</small></td>
            <td>{activityLabels[event.kind]}</td><td>{pages[event.path]||event.path}<br/><small>{event.detail||event.context}</small></td><td><ActivityDetails meta={event.request_meta}/></td>
          </tr>)}</tbody>
        </table></div>}
    </section>}
  </div>
}
