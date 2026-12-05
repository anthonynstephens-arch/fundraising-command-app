'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import './access-center.css'

export function useAccessRequestCount(organizationId:string,initial:number|null=null){
 const [count,setCount]=useState<number|null>(initial)
 useEffect(()=>{setCount(initial)},[initial,organizationId])
 useEffect(()=>{
  let live=true
  async function check(){try{const response=await fetch('/api/access-requests?organizationId='+encodeURIComponent(organizationId),{cache:'no-store'});if(response.ok){const data=await response.json();if(live)setCount(data.pending)}else if(live&&(response.status===401||response.status===403))setCount(null)}catch{/* Keep the last known count on a temporary connection failure. */}}
  void check()
  const timer=setInterval(()=>{if(document.visibilityState==='visible')void check()},30000)
  window.addEventListener('access-requests-updated',check);window.addEventListener('focus',check)
  return ()=>{live=false;clearInterval(timer);window.removeEventListener('access-requests-updated',check);window.removeEventListener('focus',check)}
 },[organizationId])
 return count
}
export function RequestBadge({count}:{count:number}){return count>0?<span className="access-request-badge" aria-label={count+' pending access requests'}><span aria-hidden="true" className="access-request-dot"/>{count}</span>:null}
export default function AccessRequestNotice({organizationId,href}:{organizationId:string;href:string}){
 const count=useAccessRequestCount(organizationId)
 if(!count)return null
 return <Link href={href} className="access-overview-notice" role="status"><span><strong>Access requests need your review <RequestBadge count={count}/></strong><small>{count} {count===1?'person is':'people are'} waiting for portal access. Review their details and approve or deny access.</small></span><b>Review requests →</b></Link>
}
