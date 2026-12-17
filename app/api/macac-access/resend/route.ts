import {after} from 'next/server'
import {requirePlatformAdmin} from '@/lib/admin/require-platform-admin'
import {viewAsIdentity} from '@/lib/portal/view-as'
import {createAdminClient} from '@/lib/supabase/admin'
import {deliverMacacNotices} from '@/lib/portal/macac-access-mail'

export const maxDuration=60
const reply=(error:string,status:number)=>Response.json({error},{status})
export async function POST(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')?.split(';')[0]!=='application/json')
  return reply('Use the access center to resend a review link.',403)
 try{
  const account=await requirePlatformAdmin()
  if(!account.ok||await viewAsIdentity())return reply('Platform administrator access required.',403)
  const body=await req.json().catch(()=>null)
  if(typeof body?.id!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(body.id))return reply('Invalid request.',400)
  const {data,error}=await createAdminClient().rpc('resend_macac_review',{p_id:body.id,p_admin:account.user.id})
  if(error)return reply('The link could not be reissued.',503)
  if(data==='wait')return reply('Please wait five minutes before sending another link.',429)
  if(data!=='queued')return reply('This request is no longer available for review.',409)
  after(async()=>{await deliverMacacNotices(body.id)})
  return Response.json({ok:true})
 }catch{return reply('Unable to confirm the resend. Check Activity Tracker.',503)}
}
