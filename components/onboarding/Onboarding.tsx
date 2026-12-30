'use client'

import {useEffect,useRef,useState} from 'react'
import type {Step,Workspace,Change,Attachment} from '@/lib/onboarding/types'
import {partnerPath} from '@/lib/onboarding/links'
import {storeEditorName} from '@/lib/branding/store-editor'
import {progress,isMacacAgreement,executedMacacAgreement,macacSigningPath} from '@/lib/onboarding/workflow'
import dynamic from 'next/dynamic'
import Answers from './Answers'
import Customize from './Customize'
import './onboarding.css'

const MerchandiseStudio=dynamic(()=>import('./MerchandiseStudio'),{loading:()=> <p role="status">Loading product designer…</p>})
const stateNames={open:'To do',review:'In review',changes:'Changes requested',approved:'Approved'}
const zone='America/Detroit'
function date(value?:string){
 if(!value)return ''
 const day=value.length===10
 return new Date(day?value+'T12:00:00Z':value).toLocaleString('en-US',{timeZone:zone,month:'short',day:'numeric',year:'numeric',...(!day?{hour:'numeric',minute:'2-digit'}:{})})
}
function query(d:Workspace){
 const p=new URLSearchParams({org:d.org.id})
 if(d.plan.campaignId)p.set('campaign',d.plan.campaignId)
 return '?'+p
}
function AttachmentRow({org,step,file}:{org:string;step:Step;file:Attachment}){
 const index=step.files.findIndex(f=>f.id===file.id)
 return <div className="ob-file">
  <a download href={'/api/onboarding?'+new URLSearchParams({organizationId:org,stepId:step.id,document:file.id})}>↓ {file.name}</a>
  <small>{step.kind==='agreement'&&<>Version {index+1} · {index===step.files.length-1?'Current':'Previous'} · </>}{Math.ceil(file.size/1024)} KB · {file.by} · {date(file.at)}</small>
  {step.signature?.fileId===file.id&&<b>Signed by {step.signature.name} on {date(step.signature.at)} ET</b>}
 </div>
}
function SignedAgreementLink(){
 return <a className="ob-reference" href="/api/macac-agreement?pdf=1&portal=1" download="MACAC-Signed-Agreement.pdf">Download signed agreement (PDF)</a>
}
function MacacAgreementPanel({data,step}:{data:Workspace;step:Step}){
 const [status,setStatus]=useState<{count:number;complete:boolean;sent:number}|null>(null)
 const [unavailable,setUnavailable]=useState(false)
 const admin=data.admin||data.platform
 const archived=executedMacacAgreement(data.org.id,step)
 const complete=archived||status?.complete
 useEffect(()=>{
  if(!admin)return
  let controller:AbortController|undefined
  async function update(){
   controller?.abort()
   controller=new AbortController()
   const signal=controller.signal
   try{
    const result=await fetch('/api/macac-agreement?portal=1',{cache:'no-store',signal})
    if(!result.ok)throw Error()
    const value=await result.json()
    if(!signal.aborted){setStatus(value);setUnavailable(false)}
   }catch{if(!signal.aborted)setUnavailable(true)}
  }
  void update()
  window.addEventListener('focus',update)
  return ()=>{controller?.abort();window.removeEventListener('focus',update)}
 },[admin])
 return <div className="ob-stack">
  <div className="ob-note" aria-live="polite">
   {complete?<><strong>Signed by all three representatives</strong>{step.approvedAt&&<> · {date(step.approvedAt)} ET</>}
    {data.platform&&typeof status?.sent==='number'&&<div>{status.sent} of 3 PDF copies sent by email</div>}
    {!archived&&<p>Reload the checklist to see the updated approval and document.</p>}
   </>:<>
    {status&&<><strong>{status.count} of 3 signatures recorded</strong>
     <progress aria-label="Agreement signatures" max={3} value={status.count} style={{display:'block',margin:'10px 0',width:'100%',accentColor:'#155e75'}}/></>}
    {status?.count===3?'Preparing the signed PDF.':'Adanna Smith or Anthony Stephens can designate the second MACAC signer. Each signer opens the same link and verifies their email. No portal account is needed.'}
   </>}
   {unavailable&&!complete&&<small>Signature status is temporarily unavailable. Open the agreement to check progress.</small>}
  </div>
  {admin&&complete?<SignedAgreementLink/>:<a className="ob-reference" style={{justifySelf:'start',padding:'12px 20px',background:'var(--accent)',color:'#fff',borderRadius:9,textDecoration:'none'}} href={macacSigningPath} target="_blank" rel="noopener noreferrer">{complete?'View signed agreement':'Review and sign online'}</a>}
 </div>
}
function StoreDetails({data:d,step:s}:{data:Workspace;step:Step}){
 const c=d.campaigns.find(c=>c.id===d.plan.campaignId)
 const storeName=storeEditorName(d.org.slug,c?.slug)
 const design=['macac','play-manakoa','emmett-township-dept-of-public-safety'].includes(d.org.slug)
 const orgUrl='/dashboard/organizations/'+d.org.id
 return <>
  {s.link&&<a className="ob-reference" href={s.link} target="_blank" rel="noopener noreferrer">Open {s.kind==='finance'?'payment setup':'task resource'} ↗</a>}
  {s.kind==='team'&&d.admin&&<a className="ob-reference" href={d.platform?orgUrl+'/members':'/portal/members'+query(d)} target="_blank" rel="noopener">Review team access ↗</a>}
  {s.kind==='finance'&&d.admin&&<div className="ob-note">
   <a href={(d.platform?orgUrl:'/portal/payouts'+query(d))+'#payout-profile'} target="_blank" rel="noopener">Open Payment Preferences ↗</a>
   <div>Profile · {d.payoutStatus.replace(/_/g,' ')||'Not submitted'}</div>
  </div>}
  {(s.kind==='artwork'||s.kind==='designer')&&<div className="ob-note">
   <b>{d.logoCount} approved customer {d.logoCount===1?'logo':'logos'}</b>
   {s.kind==='designer'&&<> · Designer {d.plan.designer||'uses current store settings'}</>}
   {design&&d.admin&&c&&<div><a href={'/portal/product-builder'+query(d)} target="_blank" rel="noopener">Open the admin designer ↗</a></div>}
   {!design&&s.kind==='designer'&&<div>Requests for this store require designer setup before activation.</div>}
  </div>}
  {(s.kind==='preview'||(s.kind==='merchandise'&&d.org.slug!=='macac'))&&<div className="ob-note">
   {c&&<div className="ob-row"><b>{c.name} · {c.status}</b>{(c.status==='active'||c.url==='/stores/macac')&&<a href={c.url} target="_blank" rel="noopener">{c.status==='active'?'View store':'View store sample'} ↗</a>}</div>}
   {s.kind==='preview'&&d.admin&&storeName&&<div>
    <a href={'/portal/storefront'+query(d)} target="_blank" rel="noopener">{storeName==='MACAC'?'Edit storefront':'Edit '+storeName+' storefront'} ↗</a>
    <small>Preview and publish the design separately from opening the store for orders.</small>
   </div>}
   {d.catalog.length?<details open={s.kind==='preview'}><summary>Current products and pricing ({d.catalog.length})</summary>
    <div className="ob-products">{d.catalog.map((p,i)=><div key={i}>
     {p.image&&<img src={p.image} width="48" height="52" alt="" loading="lazy"/>}
     <span>{p.title}<small>{p.count} {p.count===1?'option':'options'}</small></span><b>{p.price}</b>
    </div>)}</div>
   </details>:<p>Our team is preparing the product list.</p>}
  </div>}
  {d.platform&&c&&['merchandise','preview','funding','launch'].includes(s.kind)&&<a className="ob-reference" href={'/dashboard/campaigns/'+c.id} target="_blank" rel="noopener">Review live campaign settings ↗</a>}
 </>
}

type Controls={data:Workspace;step:Step;change:Change;busy:boolean}
function DomainReview({data,step:s,change,busy}:Controls){
 const p=data.plan,done=s.state==='approved'
 return <div className="ob-note">
  {p.domainChoice?<b>www.{p.domainChoice}.store · {p.domainStatus}</b>:'Availability pending review'}
  {data.platform&&(s.state==='review'||(done&&p.domainStatus!=='connected'))&&<>
   <p>Check availability with your domain provider first. Record the result here. Registration and DNS setup are separate.</p>
   <form className="ob-row" onSubmit={e=>{
    e.preventDefault()
    const f=new FormData(e.currentTarget)
    void change('domain',{stepId:s.id,choice:f.get('choice'),status:f.get('status')})
   }}>
    <select aria-label="Requested address" name="choice" defaultValue={p.domainChoice||s.answers.vanity}>
     {(done?[p.domainChoice]:[s.answers.vanity,s.answers.backup]).filter(Boolean).map(slug=><option key={slug} value={slug}>www.{slug}.store</option>)}
    </select>
    <select aria-label="Verified status" key={p.domainStatus} name="status" defaultValue="" required>
     <option value="" disabled>Select result</option>
     {!done&&<><option value="available">Available</option><option value="unavailable">Unavailable</option></>}
     <option value="connected">Connected</option>
    </select>
    <button className="ob-btn" disabled={busy}>Record status</button>
   </form>
  </>}
 </div>
}
function reviewHold(d:Workspace,s:Step){
 if(s.kind==='domain'&&!['available','connected'].includes(d.plan.domainStatus))return 'Record an available or connected address, or request another name.'
 if(s.kind==='designer'){
  if(s.answers.choice==='discuss')return 'Discuss the options, then request a final decision.'
  if(s.answers.choice==='yes'&&!d.logoCount)return 'Approve at least one customer logo in the artwork library and refresh before approving.'
  if(s.answers.choice==='yes'&&!['macac','play-manakoa','emmett-township-dept-of-public-safety'].includes(d.org.slug))return 'Connect the customer designer for this organization before approval.'
 }
 if(s.kind==='preview'&&s.answers.decision==='changes')return 'Resolve the feedback and request another preview review.'
 return ''
}
function Task({data:d,step:s,change,busy,dirty}:{dirty:(value:boolean)=>void}&Controls){
 const [values,setValues]=useState(s.answers)
 const merchandise=d.org.slug==='macac'&&s.kind==='merchandise'
 const [summary,setSummary]=useState('')
 const [message,setMessage]=useState('')
 const [fileError,setFileError]=useState('')
 const [edited,setEdited]=useState(false)
 const open=['open','changes'].includes(s.state)
 const write=d.editable.includes(s.id)
 const agreement=s.kind==='agreement'
 const macacAgreement=isMacacAgreement(d.org.id,s)
 const pdf=agreement?s.files.at(-1):undefined
 const canEdit=write&&open&&(!agreement||(!d.platform&&d.admin&&!!pdf))&&!(s.kind==='preview'&&d.platform)
 const canUpload=write&&(d.platform||open)&&!['finance','domain','designer','team','profile','launch'].includes(s.kind)&&(!agreement||d.platform)&&s.files.length<16
 const canReturn=d.platform&&!open&&!macacAgreement
 const hold=reviewHold(d,s)
 const stepId=s.id
 const save=async(action:'save'|'submit')=>{
  const answers=merchandise&&summary&&!values.selection?.trim()?{...values,selection:summary}:values
  if(await change(action,{stepId,answers,fileId:pdf?.id})){setEdited(false);dirty(!!message)}
 }
 async function discuss(action:'comment'|'changes'){
  if(await change(action,{stepId,body:message})){setMessage('');dirty(edited)}
 }
 async function upload(file:File){
  setFileError('')
  if(!file.size||file.size>=4*1024*1024){setFileError('Choose a nonempty file smaller than 4 MB.');return}
  if(!open&&!window.confirm('Adding a file reopens this step and clears its current approval or signature. Continue?'))return
  if(await change('upload',{stepId},file)&&agreement){setValues({});setEdited(false);dirty(!!message)}
 }
 return <div className="ob-stack">
  <p className="ob-copy">{s.instructions}</p>
  {macacAgreement?<MacacAgreementPanel data={d} step={s}/>:<>
  {s.state==='changes'&&<div className="ob-note ob-warn">Please address the feedback in the discussion below and resubmit.</div>}
  {merchandise&&<MerchandiseStudio key={d.plan.campaignId} data={d} editable={canEdit&&!busy} onSummary={setSummary}/>}
  <StoreDetails data={d} step={s}/>
  {(!!s.files.length||canUpload)&&<div className="ob-files">
   {[...s.files].reverse().map(f=><AttachmentRow key={f.id} org={d.org.id} step={s} file={f}/>)}
   {canUpload&&<label className="ob-pick">
    <b>{agreement?'Upload agreement PDF':s.kind==='artwork'?'Attach logo or brand guide':'Attach a file'}</b>
    <small>{agreement?'PDF':'PDF, PNG, JPEG, WebP or SVG'} under 4 MB · Private to this task</small>
    <input type="file" disabled={busy} accept={agreement?'application/pdf':'application/pdf,image/png,image/jpeg,image/webp,image/svg+xml'} onChange={e=>{
     const file=e.target.files?.[0];e.target.value='';if(file)void upload(file)
    }}/>
   </label>}
   {fileError&&<p role="alert">{fileError}</p>}
  </div>}
  <form className="ob-stack" onSubmit={e=>{e.preventDefault();if(canEdit&&!busy)void save('submit')}}>
   <Answers hasDesigns={!!summary} data={d} step={s} values={open?values:s.answers} disabled={busy||!canEdit} set={(key,value)=>{
    setValues(old=>({...old,[key]:value}));setEdited(true);dirty(true)
   }}/>
   {canEdit?<div className="ob-row">
    <button className="ob-btn ob-primary" disabled={busy} type="submit">{agreement?'Sign and submit':'Submit for review'}</button>
    {!agreement&&<button className="ob-btn" disabled={busy} type="button" onClick={()=>void save('save')}>Save draft</button>}
    {edited&&<small>Unsaved changes</small>}
   </div>:open&&<div className="ob-note">{agreement?'An organization owner or admin must sign the current PDF.':s.kind==='preview'&&d.platform?'The organization makes the preview decision.':'Only the assigned team or an administrator can complete this step.'}</div>}
  </form>
  {s.kind==='domain'&&<DomainReview data={d} step={s} change={change} busy={busy}/>}
  {!open&&<div className="ob-note">
   {s.submittedAt&&<div>Submitted by {s.submittedBy} · {date(s.submittedAt)} ET</div>}
   {s.approvedAt&&<div>Approved by {s.approvedBy} · {date(s.approvedAt)} ET</div>}
   {s.state==='review'&&(d.platform?<div className="ob-stack">
    {hold?<b>{hold}</b>:<>
     {s.kind==='designer'&&<strong>Approval turns the customer designer {s.answers.choice==='yes'?'on':'off'} for this organization.</strong>}
     <button disabled={busy} className="ob-btn ob-primary" onClick={()=>{
      if(s.kind!=='designer'||window.confirm('Apply this designer choice to all storefronts for '+d.org.name+'?'))void change('approve',{stepId})
     }}>Approve step</button>
    </>}
   </div>:<small>Waiting for Detroit Decal & Apparel to review.</small>)}
  </div>}
  </>}
  <div className="ob-discussion">
   <h3>Discussion {s.comments.length>0&&'('+s.comments.length+')'}</h3>
   {s.comments.map(c=><div key={c.id}><small>{c.by} · {date(c.at)} ET</small><p className="ob-copy">{c.body}</p></div>)}
   <textarea aria-label="Discussion note" value={message} disabled={busy} maxLength={1500} rows={2} placeholder={canReturn?'Leave a comment or explain the changes needed…':'Ask a question or add a note…'} onChange={e=>{setMessage(e.target.value);dirty(!!e.target.value||edited)}}/>
   <div className="ob-row">
    <button className="ob-btn" disabled={busy||!message.trim()} onClick={()=>void discuss('comment')}>Post comment</button>
    {canReturn&&<button className="ob-btn" disabled={busy||!message.trim()} onClick={()=>void discuss('changes')}>{s.state==='approved'?'Reopen with note':'Request changes'}</button>}
   </div>
   <small>Visible to people with access to this task. Keep bank details and passwords out of the discussion.</small>
  </div>
 </div>
}

function startTask(d:Workspace){
 const choices=d.plan.steps.filter(s=>d.readable.includes(s.id))
 return (choices.find(s=>d.platform?s.state==='review':s.state==='changes'&&d.editable.includes(s.id))||
   choices.find(s=>s.state==='open'&&s.assigneeId===d.actor.id)||
   choices.find(s=>s.state==='open'&&(d.editable.includes(s.id)||isMacacAgreement(d.org.id,s)))||choices[0]||d.plan.steps[0]).id
}
export default function Onboarding({initial,initialStep}:{initial:Workspace;initialStep?:string}){
 const [data,setData]=useState(initial)
 const [active,setActive]=useState(()=>initialStep&&initial.readable.includes(initialStep)?initialStep:startTask(initial))
 const [tab,setTab]=useState(initial.revision?'Checklist':'Customize')
 const [busy,setBusy]=useState(false)
 const [dirty,setDirty]=useState(false)
 const [notice,setNotice]=useState('')
 const [error,setError]=useState('')
 const pending=useRef(false)
 const top=useRef<HTMLDivElement>(null)
 const {org,platform,plan:p}=data
 const c=data.campaigns.find(c=>c.id===p.campaignId)
 const steps=p.steps
 const step=steps.find(s=>s.id===active)??steps[0]
 const n=steps.indexOf(step)
 const stats=progress(p)
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(new Date())
 const days=p.launchDate?(Date.parse(p.launchDate)-Date.parse(today))/86400000:null
 const files=steps.filter(s=>!isMacacAgreement(org.id,s)).flatMap(step=>step.files.map(file=>({step,file}))).sort((a,b)=>b.file.at.localeCompare(a.file.at))
 const signedAgreement=(data.admin||platform)&&steps.find(s=>data.readable.includes(s.id)&&executedMacacAgreement(org.id,s))
 const documentCount=files.length+(signedAgreement?1:0)
 const signingStep=isMacacAgreement(org.id,step)
 const ready=stats.total>0&&stats.approved===stats.total
 useEffect(()=>{
  if(!dirty&&!busy)return
  function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=''}
  window.addEventListener('beforeunload',warn)
  return ()=>window.removeEventListener('beforeunload',warn)
 },[dirty,busy])
 useEffect(()=>{
  if(!notice)return
  const t=setTimeout(()=>setNotice(''),4500)
  return ()=>clearTimeout(t)
 },[notice])
 const change:Change=async(action,fields={},file)=>{
  if(pending.current)return false
  pending.current=true;setBusy(true);setError('');setNotice('')
  try{
   const payload={...fields,organizationId:org.id,revision:data.revision,action}
   const form=new FormData()
   if(file){
    for(const [key,value] of Object.entries(payload))form.set(key,String(value))
    form.set('file',file)
   }
   const response=await fetch('/api/onboarding',{method:'POST',headers:file?{}:{'Content-Type':'application/json'},body:file?form:JSON.stringify(payload)})
   const result=await response.json().catch(()=>null)
   if(!response.ok||!result?.data){
    setError(result?.error||(response.status===429?'Please wait a moment before saving again. Your input is still here.':'Save could not be confirmed. Reload before trying again.'))
    return false
   }
   const next:Workspace=result.data
   if(!next.catalog.length&&p.campaignId===next.plan.campaignId&&action!=='publish')next.catalog=data.catalog
   setData(next);setNotice(result.notice||'Saved')
   if(action==='configure'){
    setActive(startTask(next));setDirty(false)
   }
   return true
  }catch{setError('Connection interrupted. Reload to check whether the change was saved.');return false}
  finally{pending.current=false;setBusy(false)}
 }
 function navigate(view:string,id?:string){
  if(busy||(!id&&view===tab)||(id===step.id&&tab==='Checklist'))return
  if(dirty&&!window.confirm('Leave this step and discard unsaved changes?'))return
  setDirty(false);setTab(view);setError('');setNotice('')
  if(id)setActive(id)
  if(top.current&&top.current.getBoundingClientRect().top<0)top.current.scrollIntoView({block:'start'})
 }
 async function copyStep(){
  const link=signingStep?'https://www.fundraisercommand.com'+macacSigningPath:window.location.origin+partnerPath(org.id,step.id,org.slug)
  setError('')
  try{
   await navigator.clipboard.writeText(link)
   setNotice(signingStep?'Signing link copied. Each signer verifies their email.':'Step link copied. Recipients need approved access.')
  }catch{window.prompt(signingStep?'Copy this signing link. Each signer verifies their email.':'Copy this private step link. Recipients need approved access.',link)}
 }
 function launch(){
  if(!c||busy)return
  if(window.confirm((c.status==='active'?'Record launch of the already active store ':'Open this storefront to shoppers now? ')+c.name+' · '+org.name))void change('publish',{confirm:c.id})
 }
 return <div className="fc-ob">
  <div className="ob-trail">
   <a href={platform?'/dashboard/onboarding':'/portal'+query(data)}>← {platform?'All organizations':'Back to portal'}</a>
   <span>{org.name}</span>
  </div>
  <div className="ob-hero">
   <div>
    <div className="ob-kicker">Storefront onboarding · {p.enabled&&data.revision?stats.phase:'Private draft'}</div>
    <h1>{p.title}</h1><p>{p.welcome}</p>
   </div>
   <div className="ob-status">
    <div className="ob-row"><b>{stats.approved} of {stats.total} approved</b><span>{Math.round(stats.approved/stats.total*100)}%</span></div>
    <progress max={stats.total} value={stats.approved} aria-label="Required steps approved"/>
    <div>{p.launchedAt?'Launched '+date(p.launchedAt):days===null?'Launch date to be decided':(days===0?'Target today':days>0?days+' day'+(days===1?'':'s')+' to launch':'Target passed')+' · '+date(p.launchDate)}</div>
   </div>
  </div>
  <div ref={top} className="ob-tabs" role="group" aria-label="Onboarding views">
   {['Checklist','Documents','Activity',...(platform?['Customize']:[])].map(view=>
    <button key={view} aria-pressed={tab===view} disabled={busy||(!data.revision&&view!=='Customize')} onClick={()=>navigate(view)}>
     {view}{view==='Documents'&&documentCount>0?' ('+documentCount+')':''}
    </button>)}
  </div>
  {platform&&ready&&!p.launchedAt&&tab==='Checklist'&&<div className="ob-launch">
   <div><strong>Required approvals complete</strong><p>{!p.enabled?'Enable the checklist before launching.':!c?'Select the campaign under Customize.':!data.catalog.length?'Add active products before launching.':days!==null&&days>0?'Come back on the target date to open the store.':'Review '+c.name+' before confirming launch.'} Launch is manual.</p></div>
   <button className="ob-btn ob-primary" disabled={busy||!p.enabled||!c||!data.catalog.length||(days!==null&&days>0)} onClick={launch}>{c?.status==='active'?'Record launch':'Launch storefront'}</button>
  </div>}
  {tab==='Checklist'&&<div className="ob-grid">
   <div className="ob-rail">
    <div className="ob-railhead">Launch checklist <span>{steps.length}</span></div>
    <select aria-label="Choose step" value={step.id} disabled={busy} onChange={e=>navigate('Checklist',e.target.value)}>
     {steps.map((s,i)=><option key={s.id} value={s.id}>{i+1}. {s.title} · {stateNames[s.state]}</option>)}
    </select>
    {steps.map((s,i)=><button key={s.id} data-state={s.state} aria-current={step===s?'step':undefined} onClick={()=>navigate('Checklist',s.id)} disabled={busy}>
     <span>{s.state==='approved'?'✓':String(i+1).padStart(2,'0')}</span>
     <div>{s.title}<small>{!data.readable.includes(s.id)?'Restricted':s.state==='open'?(s.assignee||'Unassigned'):stateNames[s.state]}{!s.required?' · Optional':''}</small></div>
    </button>)}
   </div>
   <div className="ob-card">
    <div className="ob-row"><span className="ob-kicker">Step {n+1} of {steps.length} · {step.required?'Required':'Optional'}</span><span className="ob-pill" data-state={step.state}>{stateNames[step.state]}</span></div>
    <h2>{step.title}</h2>
    <div className="ob-row ob-meta"><span>{step.assignee||'Team task'}{step.assigneeId===data.actor.id?' · Assigned to you':''}{step.due?' · Due '+date(step.due):''}</span>
     {p.enabled&&(platform||(signingStep&&data.admin))&&<button type="button" className="ob-link-copy" disabled={busy} onClick={copyStep}>{signingStep?'Copy signing link':'Copy step link'}</button>}
    </div>
    {data.readable.includes(step.id)?<Task key={step.id} step={step} data={data} change={change} busy={busy} dirty={setDirty}/>:<div className="ob-note">This step is private to the assigned person and administrators.</div>}
    <div className="ob-foot">
     <button className="ob-btn" disabled={busy||n===0} onClick={()=>navigate('Checklist',steps[n-1].id)}>← Previous</button>
     {n<steps.length-1&&<button className="ob-btn" disabled={busy} onClick={()=>navigate('Checklist',steps[n+1].id)}>Next step →</button>}
    </div>
   </div>
  </div>}
  {tab==='Documents'&&<div className="ob-card"><h2>Documents</h2>
   {!documentCount&&<p>Attach logos, guidelines and documents to the relevant checklist step. You’ll find the files you can access here.</p>}
   {signedAgreement&&<div className="ob-entry">
    <div className="ob-file"><SignedAgreementLink/><small>MACAC | The Collection · {date(signedAgreement.approvedAt)} ET</small></div>
    <button className="ob-btn" onClick={()=>navigate('Checklist',signedAgreement.id)}>View agreement step</button>
   </div>}
   {files.map(({step:s,file})=><div className="ob-entry" key={file.id}>
    <AttachmentRow org={org.id} step={s} file={file}/><button className="ob-btn" onClick={()=>navigate('Checklist',s.id)}>{s.title} →</button>
   </div>)}
  </div>}
  {tab==='Activity'&&<div className="ob-card"><h2>Recent activity</h2>
   {!p.events.length&&<p>Drafts, feedback and approvals will appear here.</p>}
   {p.events.map(e=><div key={e.id} className="ob-entry">
    <div><strong>{e.message}</strong><small>{e.by} · {date(e.at)} ET</small></div>
    {steps.some(s=>s.id===e.stepId)&&<button className="ob-btn" onClick={()=>navigate('Checklist',e.stepId)}>View step →</button>}
   </div>)}
  </div>}
  {tab==='Customize'&&platform&&<div>
   <Customize data={data} change={change} busy={busy} onEdit={()=>setDirty(true)} onDone={saved=>{
    if(!saved&&dirty&&!window.confirm('Discard checklist edits?'))return
    if(!saved&&!data.revision){location.assign('/dashboard/onboarding');return}
    setTab('Checklist');setDirty(false);top.current?.scrollIntoView({block:'start'})
   }}/>
  </div>}
  {(busy||notice||error)&&<div className="ob-toast" data-error={!!error} role={error?'alert':'status'}>
   <span>{busy?'Saving…':error||notice}</span>
   {error&&/reload|refresh/i.test(error)&&<button onClick={()=>location.reload()}>Reload</button>}
   {!busy&&<button aria-label="Dismiss" onClick={()=>{setError('');setNotice('')}}>×</button>}
  </div>}
 </div>
}
