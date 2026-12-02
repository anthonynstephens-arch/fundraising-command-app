'use client'
import {useEffect,useState} from 'react'
import {defaultEmailDesign,emailCategories,emailPresets,renderEmail,EmailCategory,EmailDesign} from '@/lib/portal/email-template'
export default function EmailStudio(){
 const [category,setCategory]=useState<EmailCategory>('new_sales'),[design,setDesign]=useState<EmailDesign>(defaultEmailDesign('new_sales')),[templates,setTemplates]=useState<any[]>([]),[organizations,setOrganizations]=useState<any[]>([]),[orgId,setOrgId]=useState(''),[version,setVersion]=useState(0),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[configured,setConfigured]=useState(false),[message,setMessage]=useState(''),[dirty,setDirty]=useState(false),[mobile,setMobile]=useState(false),[testEmail,setTestEmail]=useState('')
 const [historyRevision,setHistoryRevision]=useState(0)
 async function load(selected:EmailCategory=category){const r=await fetch('/api/admin/email-studio',{cache:'no-store'}),j=await r.json();if(!r.ok)throw Error(j.error);setTemplates(j.templates);setOrganizations(j.organizations);setConfigured(j.configured);setTestEmail(j.testEmail);const t=j.templates.find((t:any)=>t.category===selected);setDesign(t?.draft||defaultEmailDesign(selected));setVersion(t?.version||0);setDirty(false);setLoaded(true)}
 useEffect(()=>{load().catch(e=>setMessage(e.message))},[])
 useEffect(()=>{const prevent=(e:BeforeUnloadEvent)=>{if(dirty)e.preventDefault()};window.addEventListener('beforeunload',prevent);return()=>window.removeEventListener('beforeunload',prevent)},[dirty])
 function change(key:keyof EmailDesign,value:string){setDesign(d=>({...d,[key]:value}));setDirty(true)}
 function choose(key:EmailCategory){if(dirty&&!confirm('Discard your unsaved template changes?'))return;setCategory(key);const t=templates.find(t=>t.category===key);setDesign(t?.draft||defaultEmailDesign(key));setVersion(t?.version||0);setDirty(false);setMessage('')}
 async function action(action:string,id?:string){setBusy(true);setMessage('');try{const r=await fetch('/api/admin/email-studio',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,category,design,version,organizationId:orgId,id})}),j=await r.json();if(!r.ok)throw Error(j.error);if(['save','publish'].includes(action))await load();if(['test','retry'].includes(action))setHistoryRevision(value=>value+1);setMessage(j.message||(action==='publish'?'Published. New outgoing emails now use this design.':action==='retry'?'Queued for another delivery attempt.':'Draft saved. The live template is unchanged.'))}catch(e){setMessage(e instanceof Error?e.message:'Unable to complete action.')}finally{setBusy(false)}}
 async function upload(file:File|undefined,key:'logo'|'image'){if(!file)return;setBusy(true);try{const form=new FormData();form.set('file',file);const r=await fetch('/api/admin/email-studio/image',{method:'POST',body:form}),j=await r.json();if(!r.ok)throw Error(j.error);change(key,j.url)}catch(e){setMessage(e instanceof Error?e.message:'Upload failed.')}finally{setBusy(false)}}
 const org=organizations.find(o=>o.id===orgId),sampleTitles:Record<EmailCategory,string>={new_sales:'Your community showed up.',payout_updates:'A payout update is ready.',campaign_milestones:'50% of your goal. 100% heart.',sync_issues:'A campaign needs your attention.',access_request:'Your team is growing.',access_approved:'Welcome to your portal.'}
 let preview={html:'',subject:''};try{preview=renderEmail(design,{organization:org?.name||'Plymouth Township Fire Department',logo:org?.logo_url||'',name:'Anthony',title:sampleTitles[category],body:category==='new_sales'?'Your fundraiser received a new order. Open your portal to see the latest sales and contribution totals.':category==='campaign_milestones'?'Your campaign just crossed the halfway mark. Thank you for bringing your community together.':'Your latest update will appear here automatically, with the details and a link to your department portal.',href:'/portal',settingsHref:'/portal/notifications'})}catch{}
 const current=templates.find(t=>t.category===category)
 return <div className="es-studio"><header className="fc-page-head"><div><div className="fc-eyebrow">COMMUNICATIONS</div><h1>Email Studio</h1><p>Make every update feel like your brand. One design, every department.</p></div><span className={'es-badge '+(configured?'ready':'')}>{configured?'Email connected':'Email unavailable'}</span></header>
 <div className="es-toolbar"><button disabled={busy||!loaded} onClick={()=>action('verify')}>Check email connection</button><a href="#email-history">View email history</a><span>Test previews go to {testEmail||'your account email'}.</span></div>
 <div className="es-layout"><aside className="es-editor"><label>Email type<select disabled={busy||!loaded} value={category} onChange={e=>choose(e.target.value as EmailCategory)}>{Object.entries(emailCategories).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label><p className="es-note">{dirty?'Unsaved changes':current?.published_at?'Published '+new Date(current.published_at).toLocaleString():'Using the built-in design'} · {current&&!current.published?'Draft saved':'Live emails use the last published design'}</p>
 <fieldset disabled={busy||!loaded}><legend>01 / Choose a look</legend><div className="es-presets">{Object.entries(emailPresets).map(([key,p])=><button type="button" key={key} className={design.style===key?'selected':''} onClick={()=>{setDesign(d=>({...d,...p}));setDirty(true)}}><span style={{background:p.header,borderBottom:'4px solid '+p.accent}}/>{key==='midnight'?'Command':key==='minimal'?'Editorial':'Celebration'}</button>)}</div></fieldset>
 <fieldset disabled={busy||!loaded}><legend>02 / Make it yours</legend><div className="es-colors">{(['accent','header','background'] as const).map(key=><label key={key}>{key}<input type="color" value={design[key]} onChange={e=>change(key,e.target.value)}/></label>)}</div>{(['logo','image'] as const).map(key=><label key={key}>{key==='logo'?'Logo override':'Hero image'}<input type="url" value={design[key]} placeholder={key==='logo'?'Automatic department logo':'https://…'} onChange={e=>change(key,e.target.value)}/><input aria-label={'Upload '+key} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>upload(e.target.files?.[0],key)}/></label>)}</fieldset>
 <fieldset disabled={busy||!loaded}><legend>03 / Tell your story</legend>{([['subject','Subject line',180],['eyebrow','Small heading',80],['headline','Headline',200],['intro','Message',2400],['button','Button label',60],['footer','Footer',400]] as const).map(([key,label,max])=><label key={key}>{label}{key==='intro'||key==='footer'?<textarea maxLength={max} rows={key==='intro'?4:2} value={design[key]} onChange={e=>change(key,e.target.value)}/>:<input maxLength={max} value={design[key]} onChange={e=>change(key,e.target.value)}/>}</label>)}<p className="es-note">Personalize with {'{{organization}}'}, {'{{name}}'}, and {'{{title}}'}. Live event details and the portal link are always included.</p></fieldset>
 <div className="es-actions"><button disabled={busy||!loaded} onClick={()=>action('save')}>Save draft</button><button disabled={busy||!loaded||!configured} onClick={()=>action('test')}>Email me a preview</button><button className="es-primary" disabled={busy||!loaded} onClick={()=>action('publish')}>Publish design</button></div></aside>
 <section className="es-preview"><div className="es-preview-tools"><label>Preview department<select value={orgId} onChange={e=>setOrgId(e.target.value)}><option value="">Sample department</option>{organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label><div><button aria-pressed={!mobile} onClick={()=>setMobile(false)}>Desktop</button><button aria-pressed={mobile} onClick={()=>setMobile(true)}>Mobile</button></div></div><p className="es-subject"><b>Subject:</b> {preview.subject}</p><iframe title="Live email design preview" sandbox="" srcDoc={preview.html} style={{width:mobile?375:'100%',maxWidth:'100%',height:820}}/><p className="es-note">Preview uses sample activity. Email apps may render fonts and spacing slightly differently.</p></section></div><p className="es-feedback" role="status">{busy?'Working…':message}</p>
 <EmailHistory revision={historyRevision} busy={busy} retry={id=>action('retry',id)}/></div>
}

type Delivery = {
 id:string; source:string; category:string; recipient:string; subject:string; status:string; attempts:number;
 last_error:string|null; event_at:string;
}
const historySources:Record<string,string>={notification:'Notifications',access:'Access requests and approvals',collection:'Collection access',account:'Account and security',direct:'Invitations, previews and help'}
const historyCategories:Record<string,string>={...emailCategories,collection_access:'Collection access',member_invitation:'Member invitation',email_studio_preview:'Email Studio preview',storefront_help:'Storefront sign-in help',signup:'Email confirmation',email:'Email confirmation',invite:'Account invitation',magiclink:'Sign-in link',recovery:'Password reset',email_change:'Email change',reauthentication:'Verification code'}
const historyStatuses:Record<string,string>={sent:'Sent',queued:'Queued',sending:'Sending',skipped:'Skipped',failed:'Failed'}
const historyTime = new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',dateStyle:'medium',timeStyle:'short'})

function EmailHistory({revision,busy,retry}:{revision:number;busy:boolean;retry:(id:string)=>void}){
 const [recipient,setRecipient]=useState('')
 const [filter,setFilter]=useState({recipient:'',type:'',status:''})
 const [page,setPage]=useState(0)
 const [refresh,setRefresh]=useState(0)
 const [result,setResult]=useState<{deliveries:Delivery[];count:number}>({deliveries:[],count:0})
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 useEffect(()=>{
  let active=true
  setLoading(true);setError('')
  const params=new URLSearchParams({...filter,history:'1',page:String(page)})
  fetch('/api/admin/email-studio?'+params,{cache:'no-store'}).then(async response=>{
   const data=await response.json()
   if(!response.ok)throw Error(data.error)
   if(active)setResult({deliveries:data.deliveries??[],count:data.count??0})
  }).catch(error=>{if(active)setError(error.message||'Unable to load email history.')})
    .finally(()=>{if(active)setLoading(false)})
  return ()=>{active=false}
 },[filter,page,refresh,revision])

 return <section id="email-history" className="fc-panel es-delivery">
  <h2>Email history</h2>
  <p>All recorded Fundraiser Command messages. Times are shown in Detroit time. Sent means accepted by the email server.</p>
  <form style={{display:'flex',flexWrap:'wrap',gap:12,alignItems:'end',marginBottom:12}}
   onSubmit={event=>{event.preventDefault();setPage(0);setFilter(value=>({...value,recipient}))}}>
   <label>Recipient <input type="search" value={recipient} onChange={event=>setRecipient(event.target.value)} placeholder="Search email address"/></label>
   <label>Email type <select value={filter.type} onChange={event=>{setPage(0);setFilter({...filter,type:event.target.value})}}>
    <option value="">All email types</option>{Object.entries(historySources).map(([key,label])=><option key={key} value={key}>{label}</option>)}
   </select></label>
   <label>Delivery status <select value={filter.status} onChange={event=>{setPage(0);setFilter({...filter,status:event.target.value})}}>
    <option value="">All statuses</option>{Object.entries(historyStatuses).map(([key,label])=><option key={key} value={key}>{label}</option>)}
   </select></label>
   <button type="submit">Search</button>
   <button type="button" onClick={()=>setRefresh(value=>value+1)}>Refresh history</button>
  </form>
  {error?<p role="alert">{error}</p>:loading?<p role="status">Loading email history…</p>:result.deliveries.length===0?<p>No emails match these filters.</p>:<>
   <div style={{overflowX:'auto'}}><table><thead><tr><th>Recipient</th><th>Type</th><th>Subject or purpose</th><th>Status</th><th>Time</th><th>Action</th></tr></thead>
    <tbody>{result.deliveries.map(d=><tr key={d.source+':'+d.id}>
     <td>{d.recipient}</td><td>{historyCategories[d.category]??d.category.replaceAll('_',' ')}</td><td>{d.subject||'—'}</td>
     <td>{historyStatuses[d.status]??d.status}{d.last_error&&<small>{d.last_error}</small>}</td>
     <td><time dateTime={d.event_at}>{historyTime.format(new Date(d.event_at))}</time></td>
     <td>{d.source==='notification'&&d.status==='failed'&&<button disabled={busy} onClick={()=>retry(d.id)}>Retry</button>}</td>
    </tr>)}</tbody></table></div>
  </>}
  {!error&&!loading&&(page>0||result.count>0)&&<nav aria-label="Email history pages" style={{display:'flex',gap:12,alignItems:'center',marginTop:12}}>
   <button type="button" disabled={page===0} onClick={()=>setPage(value=>value-1)}>Newer</button>
   <span>{result.deliveries.length?page*50+1:0}–{page*50+result.deliveries.length} of {result.count}</span>
   <button type="button" disabled={(page+1)*50>=result.count} onClick={()=>setPage(value=>value+1)}>Older</button>
  </nav>}
 </section>
}
