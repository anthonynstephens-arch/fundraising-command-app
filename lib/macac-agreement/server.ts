import 'server-only'
import {createHash,createHmac,randomInt} from 'node:crypto'
import {createAdminClient} from '@/lib/supabase/admin'
import {emailSender,emailTransport} from '@/lib/portal/email-transport'
import {renderEmail,defaultEmailDesign} from '@/lib/portal/email-template'
import {version,intro,sections,consent} from './terms'
import type {SignedBy} from './pdf'

export const organization='9434cfa4-934a-40da-ac52-88be9f4cc33f'
export const terms={version,intro,sections,consent}
export const hash=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex')
export const digest=hash(JSON.stringify(terms))
export const filename='MACAC-Storefront-Agreement-Signed.pdf'

type Action='view'|'portal'|'portal_pdf'|'pdf'|'request'|'verify'|'assign'|'logout'|'sign'
type Fields=Record<string,unknown>
export async function action(name:Action,fields:Fields){
  const {data,error}=await createAdminClient().rpc('macac_agreement_action',{p_action:name,p_input:fields})
  if(error||data==null)throw Error('Agreement service unavailable')
  return data
}
export function proof(email:string,code:string){
  return createHmac('sha256',process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update('macac-code:'+version+':'+email+':'+code).digest('hex')
}

export function normalizeEmail(value:unknown){
  if(typeof value!=='string')return ''
  const email=value.trim().toLowerCase()
  if(email.length>254||email.split('@')[0].length>64||email.includes('..')||!(/^[a-z0-9_%+'-]+(?:\.[a-z0-9_%+'-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(email)))return ''
  return email
}
// Restrict the fields to printable glyphs available in the executed PDF.
export function printable(value:unknown){
  if(typeof value!=='string'||value.length>160)return ''
  const text=value.normalize('NFC').trim().replace(/ +/g,' ')
  return text.length>80||/[^\x20-\x7e\u00c0-\u00ff‘’“”–—ŒœŠšŸŽž]/u.test(text)||!/[a-zA-ZÀ-ÿŒœŠšŸŽž]/.test(text)?'':text
}
export function distinctEmail(email:string){
  const [local,domain]=email.split('@')
  const base=local.split('+')[0].replace(/\./g,'')+'@'+domain
  return base!=='adanna@wayne.edu'&&base!=='anthony@detroitdecalandapparel.com'&&!!local.split('+')[0]
}

function message(recipient:string,code?:string){
  if(!recipient||normalizeEmail(recipient)!==recipient)throw Error('Invalid address.')
  // Use only the from and reply-to fields. Never copy codes or the other signers' addresses.
  const {from,replyTo}=emailSender()
  const title=code?'Your MACAC verification code':'Signed MACAC storefront agreement'
  const design={...defaultEmailDesign('campaign_milestones'),subject:'{{title}}',eyebrow:'MACAC | THE COLLECTION',
    header:'#102449',accent:'#12617a',logo:'https://www.fundraisercommand.com/brand/macac/logo-white.png',
    intro:code?'Enter this code on the agreement page to verify your email.':
      'All three representatives have signed the fundraising partnership agreement. Your completed PDF is attached.',
    button:code?'Open agreement':'View signed agreement',footer:'Detroit Decal & Apparel, LLC'}
  const body=code?code+'\n\nThis code expires in 10 minutes and can be used once. Keep it private. If you did not request a code, you can ignore this email.':
    'A copy is saved in the MACAC portal under Onboarding, in Documents. You can also open the agreement below with your verified email.'
  return {...renderEmail(design,{organization:'MACAC',name:'',title,body,href:'/stores/macac/agreement'}),
    from,replyTo,to:{name:'',address:recipient}}
}

async function send(recipient:string,options:{code:string}|{bytes:Buffer;seat:string}){
  const transport=emailTransport()
  try{
    const mail='code' in options?message(recipient,options.code):{
      ...message(recipient),messageId:'<macac-agreement-'+version+'-'+options.seat+'@fundraisercommand.com>',
      attachments:[{filename,content:options.bytes,contentType:'application/pdf'}]
    }
    const info=await transport.sendMail(mail)
    return info.accepted.some((s:string)=>s.toLowerCase()===recipient)
  }finally{transport.close()}
}

export async function issue(email:string){
  const code=randomInt(100000,1000000).toString()
  if(await action('request',{email,proof:proof(email,code)})===true){
    if(!await send(email,{code}))throw Error('Code delivery failed')
  }
}

type Job={email:string;lease:string;seat:SignedBy['seat']}
type Archive={pdf:string;hash:string}
export function verifiedBytes(data:Archive){
  const bytes=Buffer.from(data.pdf,'base64')
  if(hash(bytes)!==data.hash||bytes.subarray(0,5).toString()!=='%PDF-')throw Error('Invalid archive.')
  return bytes
}

async function dispatch(name:'pending'|'archive'|'finish',fields:Fields={}){
  const {data,error}=await createAdminClient().rpc('macac_agreement_dispatch',{p_action:name,p_input:fields})
  if(error||!data)throw Error('Unable to confirm agreement processing.')
  return data
}

export async function finalizeAgreement(){
  let state=await dispatch('pending')
  if(state.signers){
    if(state.digest!==digest||state.signers.length!==3||
       state.signers.some((s:SignedBy&{digest:string;consent:string})=>s.digest!==digest||s.consent!==consent))
      throw Error('The signed agreement does not match this edition.')
    const {agreementPdf}=await import('./pdf')
    const bytes=agreementPdf(state.signers,digest)
    await dispatch('archive',{digest,pdf:bytes.toString('base64'),hash:hash(bytes)})
    state=await dispatch('pending')
  }
  if(!state.jobs)return {sent:0,failed:0}
  const bytes=verifiedBytes(state)
  const jobs:Job[]=state.jobs
  const answers=await Promise.allSettled(jobs.map(async job=>{
    let sent=false
    try{sent=await send(job.email,{bytes,seat:job.seat})}catch{/* The durable lease retries this recipient only. */}
    await dispatch('finish',{seat:job.seat,lease:job.lease,sent})
    return sent
  }))
  const sent=answers.filter(r=>r.status==='fulfilled'&&r.value).length
  return {sent,failed:jobs.length-sent}
}

