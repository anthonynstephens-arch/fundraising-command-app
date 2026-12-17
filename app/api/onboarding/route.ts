import {revalidatePath} from 'next/cache'
import {getOnboardingAccess,notifyOnboarding} from '@/lib/onboarding/access'
import {workspace,present,onboardingCatalog} from '@/lib/onboarding/server'
import {canRead,canWork,changePlan,InputError,isMacacAgreement} from '@/lib/onboarding/workflow'
import {downloadDocument,storeDocument,removeDocument} from '@/lib/onboarding/documents'
import type {Attachment} from '@/lib/onboarding/types'

export const dynamic='force-dynamic'
export const runtime='nodejs'
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const fail=(error:string,status=400)=>reply({error},status)
const conflict='Another person saved changes. Reload the checklist before trying again.'

export async function GET(req:Request){
 try{
  const params=new URL(req.url).searchParams
  const id=params.get('document')
  const a=await getOnboardingAccess(params.get('organizationId')||'',id?'none':'platform')
  if(!a.ok)return fail(a.error,a.status)
  const data=await workspace(a,!id)
  if(!data)return fail('Checklist unavailable.',404)
  if(!id)return reply({data:present(data)})
  const step=data.plan.steps.find(s=>s.id===params.get('stepId'))
  const file=step?.files.find(f=>f.id===id)
  if(!step||!file||!canRead(data,step)||isMacacAgreement(a.org.id,step))return fail('Document unavailable.',404)
  return await downloadDocument(a.db,a.org.id,step.id,file)
 }catch{return fail('Unable to load the requested information. Try again shortly.',503)}
}
export async function POST(req:Request){
 const url=new URL(req.url)
 if(req.headers.get('origin')!==url.origin)return fail('Use the onboarding page to make changes.',403)
 const form=req.headers.get('content-type')?.startsWith('multipart/form-data')
 if(Number(req.headers.get('content-length')||0)>(form?4380000:400000))return fail('This upload is too large. Choose a file under 4 MB.',413)
 let b:any
 try{b=form?Object.fromEntries(await req.formData()):await req.json()}catch{return fail('Check your submission and try again.')}
 if(!b||typeof b.action!=='string'||form!==(b.action==='upload'))return fail('Invalid request.')
 const action=b.action
 const a=await getOnboardingAccess(b.organizationId,'platform')
 if(!a.ok)return fail(a.error,a.status)
 const {db,org}=a
 let saved:Attachment|undefined
 try{
  const data=await workspace(a,action==='publish')
  if(!data)return fail('This checklist is not available.',404)
  if(data.revision!==(form?Number(b.revision):b.revision))return fail(conflict,409)
  if(data.revision===0&&action!=='configure')return fail('Save the organization’s checklist first.')
  if(action==='upload'){
   const step=data.plan.steps.find(s=>s.id===b.stepId)
   if(!step||isMacacAgreement(a.org.id,step)||!canWork(data,step)||!canRead(data,step)||step.kind==='finance'||(step.kind==='agreement'&&!data.platform))return fail('Uploads are restricted on this task.',403)
   if(!(b.file instanceof File))return fail('Choose a file.')
   if(step.kind==='agreement'&&b.file.type!=='application/pdf')return fail('The agreement must be a PDF.')
   if(step.files.length>=16||(!data.platform&&!['open','changes'].includes(step.state)))return fail('This task is not accepting uploads.')
   try{
    const file=await storeDocument(db,org.id,step.id,b.file)
    saved={...file,id:crypto.randomUUID(),by:a.actor.name,official:a.platform,at:new Date().toISOString()}
   }catch(e){return fail(e instanceof Error?e.message:'Unable to store the file.')}
  }
  const previousCampaign=data.plan.campaignId
  const plan=changePlan(data,action,b,saved)
  if(action==='configure'&&plan.campaignId!==previousCampaign){
   data.catalog=await onboardingCatalog(db,data.campaigns,plan.campaignId)
  }
  const {data:revision,error}=await db.rpc('save_store_onboarding',{p_org:org.id,p_expected:data.revision,p_plan:plan,p_actor:a.actor.id,p_publish:action==='publish'})
  if(error){
   if(error.message?.includes('Campaign is not launchable'))return fail('Check your active organization, approved details, launch window and priced Shopify variants before publishing.',422)
   // If the connection failed after commit, keep the referenced file intact.
   return fail('Save could not be confirmed. Reload before trying again.',503)
  }
  if(!revision){
   if(saved)await removeDocument(db,org.id,b.stepId,saved.path).catch(()=>{})
   return fail(conflict,409)
  }
  data.revision=revision
  if(action==='publish'){
   const campaign=data.campaigns.find(c=>c.id===plan.campaignId)
   if(campaign)campaign.status='active'
   data.plan.launchedAt=plan.launchedAt
  }
  if(['approve','publish'].includes(action))for(const campaign of data.campaigns)revalidatePath(campaign.url)
  if(plan.enabled&&action!=='save'){
   const event:Record<string,string>={configure:'Your store checklist has been updated.',comment:'A new comment is ready to read.',submit:'A task was submitted for review.',changes:'A task needs changes.',approve:'A task was approved.',upload:'A document has been added.',domain:'The address review has an update.',publish:'Your store launch has been confirmed.'}
   await notifyOnboarding(a,'Storefront onboarding',event[action]||'Review your onboarding checklist.')
  }
  return reply({data:present(data),notice:plan.events[0].message})
 }catch(error){
  if(error instanceof InputError){
   if(saved)await removeDocument(db,org.id,b.stepId,saved.path).catch(()=>{})
   return fail(error.message)
  }
  return fail('Unable to confirm the change. Refresh before trying again.',503)
 }
}
