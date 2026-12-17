import { createHash } from 'crypto'
import { NextResponse } from 'next/server'
import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { authorizeOrganizationManagement } from '@/lib/portal/authorize-organization-management'
import { deliverAccessEmails } from '@/lib/portal/access-email'
import {deliverMacacNotices} from '@/lib/portal/macac-access-mail'
export const maxDuration=60
const macacOrg='9434cfa4-934a-40da-ac52-88be9f4cc33f'
const macacPermissions=['Full Admin','Financials','Orders','Products & Artwork','Marketing','Reports','Users & Access']

export async function POST(request:Request){
 try{
  const {name,email,pin,website,organizationSlug,position,permissions}=await request.json()
  if(website)return NextResponse.json({ok:true})
  if(typeof name!=='string'||name.trim().length<2||name.length>100||typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof pin!=='string'||!/^\d{4,8}$/.test(pin))return NextResponse.json({error:'Enter your name, valid email, and a 4–8 digit PIN.'},{status:400})
  const macac=organizationSlug==='macac'
  if(macac){
   if(/[\u0000-\u001f\u007f]/.test(name)||/[<>,;\u0000-\u001f\u007f]/.test(email))
    return NextResponse.json({error:'Enter a valid name and one email address.'},{status:400})
   if(typeof position!=='string'||!position.trim()||position.trim().length>100||/[\u0000-\u001f\u007f-\u009f]/.test(position))
    return NextResponse.json({error:'Enter your role or position at MACAC in 100 characters or fewer.'},{status:400})
   if(!Array.isArray(permissions)||permissions.length<1||permissions.length>macacPermissions.length||
      permissions.some(value=>!macacPermissions.includes(value))||new Set(permissions).size!==permissions.length||
      (permissions.includes('Full Admin')&&permissions.length!==1))
    return NextResponse.json({error:'Choose one or more permission areas, or choose Full Admin by itself.'},{status:400})
  }
  const fingerprint=createHash('sha256').update(request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()||request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'unknown').digest('hex')
  const db=createAdminClient()
  const {data:org,error:orgError}=await db.from('organizations').select('id').eq('slug',typeof organizationSlug==='string'?organizationSlug:'plymouth-township-fire-department').eq('is_active',true).eq('access_requests_enabled',true).single()
  if(orgError||!org||macac!==(org.id===macacOrg))throw new Error('Department unavailable')
  // MACAC uses a private reviewer and a separate, non-actionable owner copy.
  // Never expand its recipients from organization roles or form data.
  const owners:string[]=[]
  if(!macac){
   const {data:members,error:membersError}=await db.from('organization_members').select('user_id').eq('organization_id',org.id).in('role',['owner','admin'])
   if(membersError)throw membersError
   await Promise.all((members||[]).map(async member=>{
    const {data,error}=await db.auth.admin.getUserById(member.user_id)
    if(error)throw error
    if(data.user?.email)owners.push(data.user.email)
   }))
  }
  const input={input_org:org.id,input_name:name.trim(),input_email:email.toLowerCase().trim(),input_pin:pin,input_fingerprint:fingerprint,input_recipients:owners.filter(Boolean)}
  const {data,error}=macac
   ?await db.rpc('request_macac_access',{...input,input_position:position.trim(),input_permissions:permissions})
   :await db.rpc('request_department_access',input)
  if(error?.message.includes('Too many'))return NextResponse.json({error:'Too many requests. Please try again in an hour.'},{status:429})
  if(error)return NextResponse.json({error:error.message.includes('different PIN')?'Please choose a different PIN.':'Unable to submit your request. Please try again later.'},{status:400})
  if(data)after(async()=>{if(macac)await deliverMacacNotices(data);else await deliverAccessEmails(data)})
  return NextResponse.json({ok:true})
 }catch{return NextResponse.json({error:'Unable to submit your request.'},{status:400})}
}
export async function PATCH(request:Request){
 try{
  const {id,decision='approve',role='viewer'}=await request.json()
  if(!['approve','deny'].includes(decision)||!['owner','admin','manager','viewer'].includes(role))return NextResponse.json({error:'Invalid decision or role.'},{status:400})
  if(typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:'Invalid request.'},{status:400})
  const db=createAdminClient()
  const {data:credential,error}=await db.from('portal_pin_credentials').select('organization_id').eq('id',id).maybeSingle()
  if(error||!credential)return NextResponse.json({error:'Request not found.'},{status:404})
  const auth=await authorizeOrganizationManagement(credential.organization_id)
  if(!auth.ok||(!auth.platform&&!['owner','admin'].includes(auth.role||'')))return NextResponse.json({error:'Only an owner or admin can approve access.'},{status:403})
  if(credential.organization_id===macacOrg)return NextResponse.json({error:'Adanna Smith reviews MACAC requests from her private email link.'},{status:403})
  if(role==='owner'&&!auth.platform&&auth.role!=='owner')return NextResponse.json({error:'Only an owner can assign another owner.'},{status:403})
  const {data:changed,error:reviewError}=await db.rpc('review_portal_access',{input_id:id,input_org:credential.organization_id,input_decision:decision,input_role:role})
  if(reviewError)return NextResponse.json({error:'Unable to review this request.'},{status:400})
  if(!changed)return NextResponse.json({error:'This request has already been reviewed. Refresh to see its status.'},{status:409})
  if(decision==='approve')after(async()=>{await deliverAccessEmails(id)})
  return NextResponse.json({ok:true})
 }catch{return NextResponse.json({error:'Unable to approve this request.'},{status:400})}
}

export async function GET(request:Request){
 const params=new URL(request.url).searchParams
 const organizationId=params.get('organizationId')
 if(organizationId){
  const auth=await authorizeOrganizationManagement(organizationId)
  if(!auth.ok||(!auth.platform&&!['owner','admin'].includes(auth.role||'')))return NextResponse.json({error:'Not authorized.'},{status:403})
  const {count,error}=await createAdminClient().from('portal_pin_credentials').select('id',{count:'exact',head:true}).eq('organization_id',organizationId).eq('access_status','pending')
  if(error)return NextResponse.json({error:'Unable to load requests.'},{status:500})
  return NextResponse.json({pending:count||0},{headers:{'Cache-Control':'no-store'}})
 }
 const slug=params.get('slug')||''
 const {data}=await createAdminClient().from('organizations').select('access_requests_enabled').eq('slug',slug).eq('is_active',true).maybeSingle()
 return NextResponse.json({enabled:!!data?.access_requests_enabled,...(slug==='macac'&&data?.access_requests_enabled?{permissions:macacPermissions}:{})},{headers:{'Cache-Control':'no-store'}})
}
