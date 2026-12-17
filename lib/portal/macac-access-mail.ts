import 'server-only'
import {createAdminClient} from '@/lib/supabase/admin'
import {emailSender,emailTransport} from './email-transport'
import {defaultEmailDesign,renderEmail} from './email-template'

type Notice={
 job_id:string;lease_id:string;kind:'review'|'request_copy'|'approved'|'decision_copy'
 recipient:string;display_name:string;email:string;position_title:string;permissions:string[]
 role_granted:string|null;link_secret:string|null;request_id:string
}
const reviewer='adanna@wayne.edu'
const owner='anthony@detroitdecalandapparel.com'
const signIn='/stores/macac/login'
const history='/dashboard/activity?organization=9434cfa4-934a-40da-ac52-88be9f4cc33f&kind=request&detail=MACAC+access'
const titles={
 review:'MACAC access request for review',
 request_copy:'MACAC access request · Owner copy',
 approved:'Your MACAC access is approved',
 decision_copy:'MACAC access decision',
}

export function macacMessage(job:Notice){
 const review=job.kind==='review',applicant=job.kind==='approved'
 const expected=review?reviewer:applicant?job.email:owner
 if(job.recipient!==expected||!expected||/[\r\n,;<>]/.test(expected))throw Error('Invalid recipient.')
 if(review&&!/^[a-f0-9]{64}$/.test(job.link_secret||''))throw Error('Review link unavailable.')
 const role=job.role_granted
 const details=[
  'Applicant · '+job.display_name+' ('+job.email+')',
  'Role / Position · '+job.position_title,
  'Requested permissions · '+job.permissions.join(', '),
 ].join('\n')
 const welcome='Hi '+job.display_name+',\n\nYour MACAC access has been approved. Your portal role is '+role+'. Sign in with the PIN you chose when you requested access.'
 let intro:string,body:string,href:string,button:string
 if(review){
  intro='Adanna, please review this request for MACAC | The Collection.'
  body=details+'\n\nChoose a role to approve access or deny the request. Opening the link does not grant access. This private link expires after seven days. Please do not forward it.'
  href='/stores/macac/review-access#review='+job.link_secret
  button='Review this request'
 }else if(applicant){
  intro='Welcome to MACAC | The Collection.'
  body=welcome
  href=signIn
  button='Sign in to MACAC'
 }else{
  intro=job.kind==='request_copy'?'A request was routed to Adanna Smith at '+reviewer+'.':
   'Decision from Adanna Smith’s review link · '+(role?'Approved as '+role:'Denied')
  body=details+(job.kind==='request_copy'?'\n\nThe PIN stays inactive until approval.':
    role?'\n\nApproval email for the applicant\n\n'+welcome+'\nhttps://www.fundraisercommand.com'+signIn:
    '\n\nAccess remains disabled. No approval email was sent.')+'\n\nRequest ID · '+job.request_id
  href=history
  button='Open Activity Tracker'
 }
 const title=titles[job.kind]+(job.kind==='decision_copy'?(role?' · Approved':' · Denied'):'')
 const design={...defaultEmailDesign(applicant?'access_approved':'access_request'),subject:'{{title}}',
   eyebrow:'MACAC | THE COLLECTION',intro,button,accent:'#5576a2',header:'#102449',
   logo:'https://www.fundraisercommand.com/brand/macac/logo-white.png',footer:'Detroit Decal & Apparel · Fundraiser Command'}
 const message=renderEmail(design,{organization:'MACAC',name:job.display_name,title,body,href})
 // Deliver owner copies independently. Never BCC the private review link.
 const {from,replyTo}=emailSender()
 return {...message,from,replyTo,to:{name:'',address:expected},messageId:'<macac-access-'+job.job_id+'@fundraisercommand.com>'}
}

export async function deliverMacacNotices(id?:string){
 const db=createAdminClient()
 const {data,error}=await db.rpc('claim_macac_notices',{p_id:id||null})
 if(error)throw Error('Could not load MACAC notices.')
 const jobs:Notice[]=data||[]
 const results=await Promise.all(jobs.map(async job=>{
  let transport:ReturnType<typeof emailTransport>|undefined
  let accepted=false,subject:string=titles[job.kind]
  try{
   const message=macacMessage(job)
   subject=message.subject
   transport=emailTransport()
   const info=await transport.sendMail(message)
   accepted=info.accepted.some((address:string)=>address.toLowerCase()===job.recipient.toLowerCase())
  }catch{
   // The durable queue schedules the next attempt. Never log the raw mail, token or SMTP diagnostics.
  }finally{transport?.close()}
  const result=await db.rpc('finish_macac_notice',{p_job:job.job_id,p_lease:job.lease_id,p_sent:accepted,p_subject:subject})
  if(result.error||!result.data)throw Error('Unable to confirm MACAC delivery status.')
  return accepted
 }))
 const sent=results.filter(Boolean).length
 return {sent,failed:jobs.length-sent}
}
