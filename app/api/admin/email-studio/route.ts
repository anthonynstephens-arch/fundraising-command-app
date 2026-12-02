import {NextResponse} from 'next/server'
import {requirePlatformAdmin} from '@/lib/admin/require-platform-admin'
import {createAdminClient} from '@/lib/supabase/admin'
import {emailCategories,validateEmailDesign,renderEmail} from '@/lib/portal/email-template'
import {emailConfigured,emailSender,emailTransport,sendTrackedEmail} from '@/lib/portal/email-transport'
const response=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}})
export async function GET(request:Request){
 const gate=await requirePlatformAdmin();if(!gate.ok)return response({error:'Platform administrator access required.'},gate.status)
 const db=createAdminClient()
 const params=new URL(request.url).searchParams
 const page=Math.min(100000,Math.max(0,Math.trunc(Number(params.get('page'))||0)))
 const status=params.get('status')
 const recipient=params.get('recipient')?.trim().slice(0,254)
 const category=params.get('type')
 let history=db.from('email_delivery_history').select('*',{count:'exact'})
 if(status&&['sent','queued','sending','skipped','failed'].includes(status))history=history.eq('status',status)
 if(category&&['notification','access','collection','account','direct'].includes(category))history=history.eq('source',category)
 if(recipient)history=history.ilike('recipient','%'+recipient.replace(/[\\%_]/g,'\\$&')+'%')
 history=history.order('event_at',{ascending:false}).order('source').order('id').range(page*50,page*50+49)
 if(params.has('history')){
  const {data,error,count}=await history
  return error?response({error:'Unable to load email history.'},503):response({deliveries:data,count:count??0,page})
 }
 const [{data:templates,error},{data:organizations,error:oe}]=await Promise.all([
  db.from('portal_email_templates').select('*'),db.from('organizations').select('id,name,logo_url').eq('is_active',true).order('name')])
 if(error||oe)return response({error:'Unable to load Email Studio.'},503)
 return response({templates,organizations,configured:emailConfigured(),testEmail:gate.user.email||''})
}
export async function POST(request:Request){
 const gate=await requirePlatformAdmin();if(!gate.ok)return response({error:'Platform administrator access required.'},gate.status)
 try{
  const body=await request.json(),db=createAdminClient()
  if(body.action==='verify'){
   const transport=emailTransport();try{await transport.verify();return response({ok:true,message:'Email server connection and authentication verified.'})}finally{transport.close()}
  }
  if(body.action==='retry'){
   const {error}=await db.from('portal_notification_emails').update({status:'queued',attempts:0,lease_until:null,next_attempt_at:new Date().toISOString(),last_error:null}).eq('id',body.id).eq('status','failed');if(error)throw error;return response({ok:true})
  }
  if(!Object.hasOwn(emailCategories,body.category))return response({error:'Choose an email category.'},400)
  const design=validateEmailDesign(body.design)
  if(body.action==='test'){
   if(!gate.user.email||!gate.user.email_confirmed_at)return response({error:'A verified account email is required for test delivery.'},400)
   const {data:org}=body.organizationId?await db.from('organizations').select('name,logo_url').eq('id',body.organizationId).maybeSingle():{data:null}
   const message=renderEmail(design,{organization:org?.name||'Your department',logo:org?.logo_url||'',name:'Anthony',title:emailCategories[body.category as keyof typeof emailCategories],body:'This is a preview from Email Studio. Your design will be filled with live department activity when published.',href:'/dashboard'})
   await sendTrackedEmail(db,'email_studio_preview',{...emailSender(),to:gate.user.email,...message,subject:'[Preview] '+message.subject});return response({ok:true,message:'Preview sent to '+gate.user.email})
  }
  if(!['save','publish'].includes(body.action)||!Number.isInteger(body.version))return response({error:'Reload before saving.'},400)
  const {data:version,error}=await db.rpc('save_email_template',{input_category:body.category,input_design:design,input_version:body.version,input_publish:body.action==='publish',input_actor:gate.user.id})
  if(error)return response({error:error.message.includes('Template changed')?'This template changed in another session. Reload before saving.':'Unable to save template.'},409)
  return response({ok:true,version})
 }catch(error){return response({error:error instanceof Error&& !('code' in error)?error.message:'Email operation failed. Check the email connection and try again.'},400)}
}
