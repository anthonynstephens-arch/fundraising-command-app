import {types,type Step,type Context,type Workspace,type Plan,type Kind,type Attachment} from './types'

export class InputError extends Error {}
function check(ok:unknown,message:string):asserts ok{if(!ok)throw new InputError(message)}
// MACAC's signed document belongs to a separate three-signer workflow. Checklist
// permissions only allow discussion, never a signature or a replacement PDF.
const macacOrgId='9434cfa4-934a-40da-ac52-88be9f4cc33f'
export const macacSigningPath='/stores/macac/agreement'
export function isMacacAgreement(orgId:string,step:Pick<Step,'kind'>){
 return orgId===macacOrgId&&step.kind==='agreement'
}
export function executedMacacAgreement(orgId:string,step:Step){
 return isMacacAgreement(orgId,step)&&step.state==='approved'&&
  'executedAgreement' in step&&step.executedAgreement==='MACAC-2026-12-17'
}
function str(v:unknown,max=100,required=false){
 check(typeof v==='string'&&v.trim().length<=max&&!v.includes('\0'),'Check the length and format of each field.')
 check(!required||v.trim(),'Fill in the required fields.')
 return v.trim()
}
export function day(v:unknown){
 const s=str(v,10)
 if(!s)return ''
 const d=new Date(s+'T12:00:00Z')
 check(/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s,'Enter a valid date.')
 return s
}
export function canRead(data:Context,s:Step){
 return data.admin||data.platform||s.assigneeId===data.actor.id||!['team','finance','profile','agreement','funding'].includes(s.kind)
}
export function canWork(data:Context,s:Step){
 if(isMacacAgreement(data.org.id,s))return false
 return data.admin||data.platform||s.assigneeId===data.actor.id||
  (!s.assigneeId&&data.actor.role==='manager'&&canRead(data,s))
}
export function progress(plan:Plan){
 const required=plan.steps.filter(s=>s.required)
 const counted=required.length?required:plan.steps
 const approved=counted.filter(s=>s.state==='approved').length
 const review=plan.steps.filter(s=>s.state==='review').length
 const next=counted.find(s=>s.state==='changes')||counted.find(s=>s.state==='open')||counted.find(s=>s.state==='review')
 return {approved,total:counted.length,review,phase:plan.launchedAt?'Launched':!next?'Ready for launch':review?'In review':'In progress',
 next:plan.launchedAt?'Your launch is recorded.':next?(next.state==='review'?'Awaiting review · ':'Up next · ')+next.title:'The required steps are approved. Confirm the launch with Detroit Decal & Apparel.'}
}
export function clearReview(s:Step){
 s.state='open'
 delete s.submittedAt;delete s.submittedBy;delete s.approvedAt;delete s.approvedBy;delete s.signature
 if(s.kind==='agreement')s.answers={}
}
function configure(data:Context,b:any){
 check(data.platform,'Only platform administrators can customize onboarding.')
 const p=data.plan
 check(Array.isArray(b.steps)&&b.steps.length>0&&b.steps.length<=40&&typeof b.enabled==='boolean','Choose 1 to 40 tasks.')
 const campaignId=str(b.campaignId,40)
 check(!campaignId||data.campaigns.some(c=>c.id===campaignId),'Choose a campaign for this organization.')
 check(!p.launchedAt||p.campaignId===campaignId,'This checklist has already launched for a different campaign.')
 const ids=new Set<string>(),kinds=new Set<string>()
 const updated:Step[]=b.steps.map((v:any)=>{
  check(v&&typeof v==='object'&&Object.hasOwn(types,v.kind)&&typeof v.kind==='string','Invalid task type.')
  const id=str(v.id,100,true),kind:Kind=v.kind
  check(/^[\w-]+$/.test(id)&&!ids.has(id)&&(kind==='custom'||!kinds.has(kind)),'Each built-in task may only be added once.')
  ids.add(id);kinds.add(kind)
  const old=p.steps.find(s=>s.id===id)
  check(!old||old.kind===kind,'Task types cannot be changed in place.')
  const link=str(v.link,500)
  if(link){
   check(!/[\s\\]/.test(link)&&(!link.startsWith('/')||/^\/(?!\/)/.test(link)),'Check the task link.')
   if(!link.startsWith('/')||kind==='finance'){
    let u:URL
    try{u=new URL(link)}catch{throw new InputError('Enter an HTTPS link.')}
    check(/^https:\/\/[^/]/i.test(link)&&u.protocol==='https:'&&!u.username&&!u.password&&(kind!=='finance'||!/[?#]/.test(link)),'Use an HTTPS link without credentials. Payment links cannot include query parameters.')
   }
  }
  const assigneeId=str(v.assigneeId,100)
  const assigned=data.participants.find(a=>a.id===assigneeId)
  check(!assigneeId||assigned,'Select an active member of this organization.')
  check(typeof v.required==='boolean','Choose whether the task is required.')
  const spec={id,kind,title:str(v.title,100,true),instructions:str(v.instructions,1500),link,due:day(v.due),required:v.required,assignee:str(v.assignee,100)||assigned?.name||'',assigneeId}
  if(!old)return {...spec,state:'open',files:[],answers:{},comments:[]}
  const s={...old,...spec}
  // Edits to a checklist label do not change the agreement terms or invalidate signatures.
  if(isMacacAgreement(data.org.id,s))return s
  if(old.title!==s.title||old.instructions!==s.instructions||old.link!==s.link||
    (p.campaignId!==campaignId&&['merchandise','preview','launch','funding'].includes(kind)))clearReview(s)
  return s
 })
 if(data.org.id===macacOrgId){
  const agreement=updated.find(s=>s.kind==='agreement')
  check(agreement?.id==='agreement'&&agreement.required,'Keep the MACAC agreement as a required step. All three signatures are needed before launch.')
  check(!agreement.link||[macacSigningPath,'https://www.fundraisercommand.com'+macacSigningPath].includes(agreement.link),'MACAC uses the built-in signing page. Leave the agreement link blank.')
 }
 for(const old of p.steps)if(!ids.has(old.id))check(old.state==='open'&&!old.files.length&&!old.comments.length&&!Object.keys(old.answers).length&&!old.signature&&!old.submittedAt,'Keep tasks that have activity. Make them optional if no longer required.')
 p.title=str(b.title,100,true);p.welcome=str(b.welcome,500);p.launchDate=day(b.launchDate);p.enabled=b.enabled;p.steps=updated;p.campaignId=campaignId
}
const fields:Record<Kind,string>={
 profile:'contact email phone website',team:'contacts',domain:'vanity backup',artwork:'guidance existing',designer:'choice logoNotes',merchandise:'selection',funding:'terms',
 finance:'paymentContact paymentEmail frequency',conference:'scope',agreement:'signer consent',preview:'decision',launch:'preferredDate',custom:'response'
}
const required:Record<Kind,string>={
 profile:'contact email',team:'contacts',domain:'vanity',artwork:'',designer:'choice',merchandise:'selection',funding:'terms',
 finance:'paymentContact paymentEmail frequency',conference:'scope',agreement:'signer consent',preview:'decision',launch:'preferredDate',custom:'response'
}
// Apply the same restriction to drafts, submissions and discussion. A phone
// number or order reference alone isn't a banking instruction.
function checkPaymentDetails(text:string){
 const value=text.normalize('NFKC').replace(/[\u2010-\u2015]/g,'-').replace(/\s+/g,' ')
 const labeled=/\b(?:routing|aba|account|acct\.?|checking|savings|card)\s*(?:number|no\.?|num\.?)?\s*(?:is\s+)?[:#=-]?\s*\d(?:[ -]?\d){4}/i
 const securityCode=/\b(?:cvv2?|cvc2?|card security code)\s*(?:code|number)?\s*(?:is\s+)?[:#=-]?\s*\d{3,4}\b/i
 const iban=/\biban\s*[:#=-]?\s*[a-z]{2}\d{2}(?:[ -]?[a-z0-9]){10,30}/i
 const card=/(?:^|[\s(:,])(?:\d{15,19}|\d{4}(?:[ -]\d{4}){3}|\d{4}[ -]\d{6}[ -]\d{5})\b/
 check(![labeled,securityCode,iban,card].some(pattern=>pattern.test(value)),'Keep banking details in Payment Preferences.')
}
function answers(s:Step,raw:any,submit:boolean){
 check(raw&&typeof raw==='object'&&!Array.isArray(raw),'Enter your response.')
 const a:Record<string,string>={}
 const keys=fields[s.kind].split(' ')
 if(!['agreement','finance'].includes(s.kind))keys.push('notes')
 for(const k of keys)if(raw[k]){
  a[k]=str(raw[k],2000)
  checkPaymentDetails(a[k])
 }
 if(submit)for(const key of required[s.kind].split(' ').filter(Boolean))check(a[key],'Complete each required field before submitting.')
 for(const key of ['email','paymentEmail'])if(a[key])check(a[key].length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a[key]),'Enter a valid contact email.')
 if(a.website)check(/^https?:\/\/[^/\s]+/i.test(a.website),'Include https:// in the website address.')
 for(const k of ['vanity','backup'])if(a[k]){
  a[k]=a[k].toLowerCase()
  check(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(a[k]),'Choose up to 63 letters, numbers or hyphens, starting and ending with a letter or number.')
 }
 check(!a.backup||a.backup!==a.vanity,'Choose a different backup address.')
 if(a.choice)check(['yes','no','discuss'].includes(a.choice),'Choose a designer preference.')
 if(a.decision)check(['approve','changes'].includes(a.decision),'Choose a storefront decision.')
 if(submit&&a.decision==='changes')check(a.notes,'Describe the changes you want before submitting.')
 if(a.frequency)check(['monthly','quarterly','other'].includes(a.frequency),'Choose a reporting schedule.')
 if(a.paymentContact)check(a.paymentContact.length<=100&&!/\d/.test(a.paymentContact),'Enter a contact name only. Use Payment Preferences for banking details.')
 if(a.preferredDate)day(a.preferredDate)
 if(s.kind==='artwork'&&submit)check(a.existing==='yes'||s.files.length,'Upload your logo or confirm that your artwork is on file.')
 if(s.kind==='agreement')check(submit&&a.consent==='yes'&&a.signer.length>=2&&a.signer.length<=120,'Review the agreement, type your name and confirm your consent.')
 return a
}
export function changePlan(data:Workspace,action:string,b:any,file?:Attachment){
 const p=data.plan,now=new Date().toISOString(),by=data.actor.name
 check(data.platform||p.enabled,'This checklist is private.')
 let message='',stepId=''
 if(action==='configure'){
  configure(data,b);message='Updated the onboarding checklist'
 }else if(action==='publish'){
  check(data.platform&&p.enabled&&!p.launchedAt&&p.campaignId&&b.confirm===p.campaignId,'Confirm the selected store before launch.')
  if(data.org.id===macacOrgId)check(p.steps.some(s=>executedMacacAgreement(data.org.id,s)),'Collect all three signatures on the MACAC agreement before launch.')
  check(progress(p).approved===progress(p).total,'Finish all required approvals before launch.')
  check(data.campaigns.some(c=>c.id===p.campaignId&&['draft','active'].includes(c.status))&&data.catalog.length,'Select a draft or active campaign with merchandise.')
  check(p.designer!=='enabled'||data.logoCount>0,'At least one approved logo is required to launch with the designer.')
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Detroit'}).format(new Date())
  check(!p.launchDate||p.launchDate<=today,'The target launch date is in the future. Update the date before launching early.')
  p.launchedAt=now;message='Confirmed storefront launch'
 }else{
  const s=p.steps.find(t=>t.id===b.stepId)
  check(s&&canRead(data,s),'This task is restricted to its assigned team.')
  check(!isMacacAgreement(data.org.id,s)||action==='comment','Use the MACAC signing page to review and sign the agreement.')
  stepId=s.id
  const writable=canWork(data,s)
  if(action==='comment'||action==='changes'){
   check(action==='comment'||(data.platform&&['review','approved'].includes(s.state)),'Only a reviewer can return this task.')
   const body=str(b.body,1500,true)
   check(s.comments.length<150,'The discussion is full. Add a follow-up task.')
   checkPaymentDetails(body)
   s.comments.push({id:crypto.randomUUID(),at:now,body,by})
   if(action==='changes'){
    clearReview(s);s.state='changes';message='Requested changes'
   }else message='Added a comment'
  }else if(action==='upload'){
   check(writable&&file&&s.kind!=='finance'&&s.files.length<16,'File upload is unavailable on this step.')
   check(s.kind!=='agreement'||(data.platform&&file.type==='application/pdf'),'Only the platform team can supply the agreement PDF.')
   check(data.platform||['open','changes'].includes(s.state),'Request a revision before replacing a submitted file.')
   s.files.push(file)
   if(s.state==='approved'||s.state==='review')clearReview(s)
   message=s.kind==='agreement'?'Provided an agreement for signature':'Added a document'
  }else if(action==='save'||action==='submit'){
   check(writable&&['open','changes'].includes(s.state),'This task is read-only until reopened.')
   const a=answers(s,b.answers,action==='submit')
   if(s.kind==='domain'&&(a.vanity!==s.answers.vanity||a.backup!==s.answers.backup)){p.domainChoice='';p.domainStatus='requested'}
   if(s.kind==='agreement'){
    const pdf=[...s.files].reverse().find(f=>f.official&&f.type==='application/pdf')
    check(!data.platform&&data.admin&&pdf&&pdf.id===b.fileId,'An organization owner or admin must review the current agreement PDF before signing.')
    s.signature={by,name:a.signer,fileId:pdf.id,actor:data.actor.id,at:now}
   }
   if(s.kind==='preview')check(!data.platform,'A member of the organization must make the storefront decision.')
   s.answers=a
   if(action==='submit'){
    s.submittedBy=by;s.submittedAt=now;s.state='review'
    message=s.signature?'Signed and submitted the agreement':'Submitted for review'
   }else message='Saved a draft'
  }else if(action==='domain'){
   check(data.platform&&s.kind==='domain'&&(s.state==='review'||s.state==='approved')&&['available','unavailable','connected'].includes(b.status),'Submit the address for review first.')
   check(b.choice&&[s.answers.vanity,s.answers.backup].includes(b.choice),'Select one of the requested names.')
   if(s.state==='approved')check(b.status==='connected'&&b.choice===p.domainChoice,'Reopen the task to change the selected name.')
   p.domainChoice=b.choice;p.domainStatus=b.status;message='Recorded domain status · '+b.status
  }else if(action==='approve'){
   check(data.platform&&s.state==='review','This task is not awaiting platform review.')
   if(s.kind==='agreement')check(s.signature,'The current agreement must be signed first.')
   if(s.kind==='preview')check(s.answers.decision==='approve','Resolve the requested changes and return this task for approval.')
   if(s.kind==='domain')check(p.domainChoice&&['available','connected'].includes(p.domainStatus),'Record the reviewed domain name and availability first.')
   if(s.kind==='designer'){
    check(s.answers.choice!=='discuss','Discuss the options and request a final choice before approval.')
    if(s.answers.choice==='yes'){
     check(data.logoCount>0,'Approve at least one customer logo in the artwork library first.')
     check(['macac','play-manakoa','emmett-township-dept-of-public-safety'].includes(data.org.slug),'This organization needs a connected customer designer before activation.')
    }
    p.designer=s.answers.choice==='yes'?'enabled':'disabled'
   }
   if(s.kind==='launch'&&!p.launchDate)p.launchDate=s.answers.preferredDate
   s.state='approved';s.approvedAt=now;s.approvedBy=by
   message='Approved'
  }else throw new InputError('Unknown onboarding action.')
  message+=' · '+s.title
 }
 p.events.unshift({id:crypto.randomUUID(),by,at:now,message,stepId})
 p.events=p.events.slice(0,200)
 check(JSON.stringify(p).length<=600000,'The checklist is too large. Shorten the latest entry.')
 return p
}
