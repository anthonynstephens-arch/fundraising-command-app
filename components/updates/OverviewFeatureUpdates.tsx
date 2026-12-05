'use client'
import {useEffect,useRef,useState} from 'react'
import FeatureUpdateCard,{type UpdateCardItem} from './FeatureUpdateCard'
export default function OverviewFeatureUpdates({organizationId}:{organizationId:string}){
 const [updates,setUpdates]=useState<UpdateCardItem[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(''),[expanded,setExpanded]=useState(false),[retry,setRetry]=useState(0)
 const writing=useRef(false),version=useRef(0)
 useEffect(()=>{
  let active=true
  setUpdates([]);setError('');setExpanded(false)
  async function load(){if(writing.current||document.hidden)return;const current=++version.current;try{const response=await fetch('/api/portal/feature-updates?organizationId='+encodeURIComponent(organizationId),{cache:'no-store'});if(!response.ok)throw Error('Feature updates could not be loaded.');const data=await response.json();if(active&&current===version.current){setUpdates(data.updates);setError('')}}catch(e){if(active&&current===version.current)setError(e instanceof Error?e.message:'Feature updates could not be loaded.')}}
  void load();const timer=setInterval(load,60000);window.addEventListener('focus',load);window.addEventListener('feature-updates-published',load);document.addEventListener('visibilitychange',load)
  return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',load);window.removeEventListener('feature-updates-published',load);document.removeEventListener('visibilitychange',load)}
 },[organizationId,retry])
 async function dismiss(id:string){
  if(writing.current)return
  writing.current=true;version.current++;setBusy(id);setError('')
  try{const response=await fetch('/api/portal/feature-updates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({organizationId,id})});const data=await response.json();if(!response.ok)throw Error(data.error||'Unable to dismiss this update.');setUpdates(items=>items.filter(item=>item.id!==id))}catch(e){setError(e instanceof Error?e.message:'Unable to dismiss this update.')}finally{writing.current=false;setBusy('')}
 }
 if(!updates.length&&!error)return null
 return <section className="overview-feature-updates" aria-label="Feature updates"><header><div><span>PLATFORM UPDATES</span><h2>What’s new</h2></div><small>News, improvements &amp; fixes</small></header>{error&&<p className="feature-update-error" role="alert">{error} <button type="button" disabled={!!busy} onClick={()=>setRetry(n=>n+1)}>Retry</button></p>}{(expanded?updates:updates.slice(0,3)).map(item=><FeatureUpdateCard key={item.id} item={item} onDismiss={()=>void dismiss(item.id)} disabled={!!busy}/>)}{updates.length>3&&<button type="button" className="feature-updates-more" onClick={()=>setExpanded(!expanded)}>{expanded?'Show fewer updates':'Show '+(updates.length-3)+' more updates'}</button>}</section>
}
