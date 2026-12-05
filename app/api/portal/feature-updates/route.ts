import {NextResponse} from 'next/server'
import {organizationAccess} from '@/lib/portal/organization-access'
import {uuidPattern} from '@/lib/updates/feature-updates'
export const dynamic='force-dynamic'
async function access(org:unknown){
 if(typeof org!=='string'||!uuidPattern.test(org))return null
 const gate=await organizationAccess(org,true)
 if(!gate||(gate.org.require_details&&gate.org.details_status!=='approved'))return null
 return gate
}
export async function GET(request:Request){
 try{
  const org=new URL(request.url).searchParams.get('organizationId'),gate=await access(org)
  if(!gate)return NextResponse.json({error:'Not authorized.'},{status:403})
  const {data:updates,error}=await gate.db.from('platform_feature_updates').select('id,title,body,kind,published_at').eq('status','published').or('organization_id.is.null,organization_id.eq.'+org).order('published_at',{ascending:false}).limit(50)
  if(error)return NextResponse.json({error:'Unable to load feature updates.'},{status:503})
  if(!updates?.length)return NextResponse.json({updates:[]},{headers:{'Cache-Control':'no-store'}})
  const {data:dismissals,error:dismissalError}=await gate.db.from('platform_feature_update_dismissals').select('update_id').eq('identity_key',gate.actor).in('update_id',updates.map(row=>row.id))
  if(dismissalError)return NextResponse.json({error:'Unable to load your update preferences.'},{status:503})
  const dismissed=new Set((dismissals||[]).map(row=>row.update_id))
  return NextResponse.json({updates:updates.filter(row=>!dismissed.has(row.id))},{headers:{'Cache-Control':'no-store'}})
 }catch{return NextResponse.json({error:'Unable to load feature updates.'},{status:503})}
}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return NextResponse.json({error:'Invalid origin.'},{status:403})
 try{
  const {organizationId,id}=await request.json()
  if(typeof id!=='string'||!uuidPattern.test(id))return NextResponse.json({error:'Invalid update.'},{status:400})
  const gate=await access(organizationId)
  if(!gate)return NextResponse.json({error:'Not authorized.'},{status:403})
  const {data:update,error}=await gate.db.from('platform_feature_updates').select('id').eq('id',id).eq('status','published').or('organization_id.is.null,organization_id.eq.'+organizationId).maybeSingle()
  if(error)return NextResponse.json({error:'Unable to dismiss this update.'},{status:503})
  if(!update)return NextResponse.json({error:'Update not found.'},{status:404})
  const {error:saveError}=await gate.db.from('platform_feature_update_dismissals').upsert({update_id:id,identity_key:gate.actor},{onConflict:'update_id,identity_key',ignoreDuplicates:true})
  if(saveError)return NextResponse.json({error:'Unable to dismiss this update. Please try again.'},{status:503})
  return NextResponse.json({ok:true})
 }catch{return NextResponse.json({error:'Unable to dismiss this update.'},{status:400})}
}
