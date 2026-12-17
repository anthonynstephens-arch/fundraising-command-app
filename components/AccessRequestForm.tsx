'use client'
import { LegalNotice } from "@/components/legal/LegalLinks"
import { FormEvent, useEffect, useState } from 'react'

export default function AccessRequestForm({organizationSlug,designer=false}:{organizationSlug:string;designer?:boolean}) {
 const macac=organizationSlug==='macac'
 const [enabled,setEnabled]=useState(false)
 const [choices,setChoices]=useState<string[]>([])
 const [selected,setSelected]=useState<string[]>([])
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[message,setMessage]=useState('')
 useEffect(()=>{
  let current=true
  fetch('/api/access-requests?slug='+encodeURIComponent(organizationSlug))
   .then(r=>r.json()).then(d=>{
    if(current){setEnabled(!!d.enabled);setChoices(d.permissions||[])}
   }).catch(()=>{if(current)setEnabled(false)})
  return ()=>{current=false}
 },[organizationSlug])

 function togglePermission(value:string,checked:boolean){
  setMessage('')
  setSelected(current=>{
   if(!checked)return current.filter(p=>p!==value)
   if(value==='Full Admin')return [value]
   return [...current.filter(p=>p!=='Full Admin'),value]
  })
 }

 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  const form=new FormData(e.currentTarget)
  const position=String(form.get('position')||'').trim()
  if(macac&&!position){
   setMessage('Enter your role or position at MACAC.')
   e.currentTarget.querySelector<HTMLInputElement>('[name=position]')?.focus()
   return
  }
  if(macac&&!selected.length){
   setMessage('Select at least one permission.')
   e.currentTarget.querySelector<HTMLInputElement>('[name=permissions]')?.focus()
   return
  }
  setBusy(true);setMessage('')
  try {
   const body={organizationSlug,name:form.get('name'),email:form.get('email'),pin:form.get('pin'),website:form.get('website'),
    ...(macac?{position,permissions:selected}:{})}
   const response=await fetch('/api/access-requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
   const data=await response.json()
   if(!response.ok)throw new Error(data.error||'Unable to submit your request.')
   setDone(true);setMessage(macac?'Request received for review by Adanna Smith. Your PIN will work only after approval. We’ll email you when it’s ready.':'Request received. Your PIN will work after an administrator approves your access. We’ll email you when it is ready.')
  }catch(error){setMessage(error instanceof Error?error.message:'Unable to connect. Please try again.')}finally{setBusy(false)}
 }
 if(!enabled)return null
 return <div className="plymouth-request">
  <button type="button" className="plymouth-request-toggle" aria-expanded={open} aria-controls="plymouth-request-form" onClick={()=>setOpen(!open)}>{open?'Back to sign in':'Request access'}</button>
  {open&&<div id="plymouth-request-form">
   {macac?<h2>Request access</h2>:<h3>{designer?"Request designer access":"Request department access"}</h3>}
   {!done&&<form onSubmit={submit}>
    <label>Full name<input name="name" autoComplete="name" required minLength={2} maxLength={100}/></label>
    <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
    {macac&&<>
     <label>Role / Position<input name="position" autoComplete="organization-title" placeholder="e.g. Treasurer" required maxLength={100}/></label>
     <fieldset className="macac-permissions" aria-describedby="macac-permission-help" disabled={busy}>
      <legend>Permissions requested</legend>
      <small id="macac-permission-help">Choose one or more areas, or select Full Admin for all areas. MACAC President Adanna Smith reviews each request.</small>
      <div>
       {choices.map(value=><label key={value}>
        <input type="checkbox" name="permissions" value={value} checked={selected.includes(value)}
         onChange={e=>togglePermission(value,e.target.checked)}/>
        {value}
       </label>)}
      </div>
     </fieldset>
    </>}
    <label>Choose a PIN<input name="pin" type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{4,8}" minLength={4} maxLength={8} required/></label>
    <small>Use 4–8 digits. Keep your PIN private.</small>
    <label className="access-honeypot" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off"/></label>
    <LegalNotice action="submitting an access request"/><button className="primary" disabled={busy}>{busy?'Submitting…':'Submit request'}</button>
   </form>}
   <p role={macac&&!done?'alert':'status'}>{message}</p>
  </div>}
 </div>
}
