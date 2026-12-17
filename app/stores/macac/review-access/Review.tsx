'use client'

import {useEffect, useRef, useState} from 'react'

type AccessRequest={
  name:string; email:string; position:string; permissions:string[]; createdAt:string; selfRequest?:boolean
}
type Decision='approve'|'deny'
const roles={
  viewer:['Viewer','View store activity and reports.'],
  manager:['Manager','Manage products and campaigns.'],
  admin:['Admin','Manage the store, pricing and users.'],
} as const
type Role=keyof typeof roles
const date=new Intl.DateTimeFormat('en-US',{
  timeZone:'America/Detroit',month:'short',day:'numeric',year:'numeric',
  hour:'numeric',minute:'2-digit',timeZoneName:'short',
})

function post(token:string,action:'preview'|Decision,role?:Role){
  return fetch('/api/macac-access/review',{
    method:'POST',mode:'same-origin',referrerPolicy:'same-origin',redirect:'error',credentials:'omit',cache:'no-store',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({token,action,role}),
  })
}

export default function Review(){
  const token=useRef<string|null>(null)
  const busy=useRef(false)
  const [state,setState]=useState<'loading'|'invalid'|'unavailable'|'pending'|'approved'|'denied'>('loading')
  const [request,setRequest]=useState<AccessRequest|null>(null)
  const [role,setRole]=useState<Role>('viewer')
  const [confirm,setConfirm]=useState<Decision|null>(null)
  const [sending,setSending]=useState(false)
  const [error,setError]=useState('')
  const confirmation=useRef<HTMLHeadingElement>(null)

  function finish(result:'invalid'|'approved'|'denied'){
    token.current=''
    setRequest(null)
    setState(result)
  }

  async function load(){
    if(!token.current||busy.current)return
    busy.current=true
    setState('loading')
    try{
      const res=await post(token.current,'preview')
      if([400,403,404,409,410].includes(res.status)){finish('invalid');return}
      if(!res.ok)throw Error()
      const member:AccessRequest=(await res.json()).request
      if(!member?.name||!member.email||!Array.isArray(member.permissions)||!Number.isFinite(Date.parse(member.createdAt))){
        setState('unavailable')
        return
      }
      setRequest(member)
      setState('pending')
    }catch{
      setState('unavailable')
    }finally{busy.current=false}
  }

  useEffect(()=>{
    // The fragment never reaches HTTP logs. Remove it before making any request
    // and keep the credential in this component only, including in Strict Mode.
    if(token.current!==null)return
    const fragment=window.location.hash
    try{
      if(fragment||window.location.search)window.history.replaceState(window.history.state,'',window.location.pathname)
    }catch{finish('invalid');return}
    token.current=/^#review=([a-f0-9]{64})$/.exec(fragment)?.[1]||''
    if(!token.current){setState('invalid');return}
    void load()
  },[])

  useEffect(()=>{if(confirm)confirmation.current?.focus()},[confirm])

  async function decide(){
    if(!token.current||!confirm||busy.current||state!=='pending')return
    busy.current=true
    setSending(true)
    setError('')
    try{
      const res=await post(token.current,confirm,role)
      if([400,403,404,409,410].includes(res.status)){finish('invalid');return}
      if(!res.ok||!(await res.json()).ok)throw Error()
      finish(confirm==='approve'?'approved':'denied')
    }catch{
      setError('We couldn’t confirm the decision. Try again with this link. A completed decision cannot be applied twice.')
    }finally{
      busy.current=false
      setSending(false)
    }
  }

  if(state!=='pending'||!request){
    const [title,message]={
      loading:['Checking your link…','Please wait while we load this request.'],
      invalid:['Link unavailable','This link may have expired, been replaced or already been used. Open the latest review email. If the request is still pending, ask Detroit Decal & Apparel for a fresh link.'],
      unavailable:['Unable to load request','Please try again. No decision has been submitted.'],
      approved:['Access approved','The applicant can now sign in to MACAC as '+roles[role][0]+'. You can close this page.'],
      denied:['Access denied','The applicant’s PIN remains inactive. You can close this page.'],
      pending:['Review access',''],
    }[state]
    return <div className="mr-status" role="status">
      <span className="mr-kicker">MACAC member access</span>
      <h1>{title}</h1>
      <p>{message}</p>
      {state==='unavailable'&&<button type="button" onClick={load}>Try again</button>}
    </div>
  }

  return <>
    <div className="mr-summary">
      <div className="mr-meta"><span className="mr-kicker">Member access</span><time dateTime={request.createdAt}>{date.format(new Date(request.createdAt))}</time></div>
      <h1>Review <em>access</em></h1>
      <dl>
        <div><dt>Applicant</dt><dd><strong><bdi>{request.name}</bdi></strong><bdi>{request.email}</bdi></dd></div>
        <div><dt>Role / Position</dt><dd><bdi>{request.position}</bdi></dd></div>
        <div><dt>Requested permissions</dt><dd><ul>{request.permissions.map(area=><li key={area}>{area}</li>)}</ul></dd></div>
      </dl>
      {request.selfRequest&&<p className="mr-alert">Only approve a request for your own email if you submitted it yourself.</p>}
    </div>

    <div className="mr-body">
      {!confirm?<><fieldset>
        <legend>Choose a portal role</legend>
        <p>The role you select determines access. Requested permissions are for reference only.</p>
        <div className="mr-roles">{(Object.keys(roles) as Role[]).map(key=>
          <label key={key} data-selected={role===key}>
            <input type="radio" name="role" checked={role===key} value={key} onChange={()=>setRole(key)}/>
            <strong>{roles[key][0]}</strong>
            <span>{roles[key][1]}</span>
          </label>
        )}</div>
      </fieldset>
      <div className="mr-actions">
        <button type="button" className="mr-secondary" onClick={()=>setConfirm('deny')}>Deny request…</button>
        <button type="button" onClick={()=>setConfirm('approve')}>Approve as {roles[role][0]}…</button>
      </div></>:<>
        <h2 ref={confirmation} tabIndex={-1}>{confirm==='approve'?'Grant '+roles[role][0]+' access?':'Deny this request?'}</h2>
        <p>{confirm==='approve'?'This will activate the applicant’s PIN for MACAC and give ':'This will keep the PIN inactive for '}
          <strong><bdi>{request.email}</bdi></strong>{confirm==='approve'?' the '+roles[role][0]+' role.':'.'}</p>
        {error&&<p className="mr-alert" role="alert">{error}</p>}
        <div className="mr-actions">
          <button type="button" className="mr-secondary" disabled={sending} onClick={()=>{setConfirm(null);setError('')}}>Go back</button>
          <button type="button" className={confirm==='deny'?'mr-deny':''} disabled={sending} onClick={decide}>
            {sending?'Saving…':confirm==='approve'?'Confirm approval':'Confirm denial'}
          </button>
        </div>
      </>}
    </div>
  </>
}
