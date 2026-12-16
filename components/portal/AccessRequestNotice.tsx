'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import {createPortalPoll} from '@/lib/portal/polling'
import './access-center.css'

const watchRequests=createPortalPoll('/api/access-requests','access-requests-updated',30000,data=>{
 if(!Number.isSafeInteger(data?.pending)||data.pending<0)throw Error()
 return data.pending as number
})
export function useAccessRequestCount(organizationId:string,initial:number|null=null,enabled=true){
 const [state,setState]=useState({organizationId,initial,count:initial})
 useEffect(()=>{
  setState({organizationId,initial,count:initial})
  if(!enabled)return
  return watchRequests(organizationId,update=>{
   if('value' in update)setState({organizationId,initial,count:update.value})
   else if(update.error==='denied')setState({organizationId,initial,count:null})
  },initial!==null)
 },[organizationId,initial,enabled])
 if(!enabled)return null
 return state.organizationId===organizationId&&state.initial===initial?state.count:initial
}
export function RequestBadge({count}:{count:number}){return count>0?<span className="access-request-badge" aria-label={count+' pending access requests'}><span aria-hidden="true" className="access-request-dot"/>{count}</span>:null}
export default function AccessRequestNotice({organizationId,href}:{organizationId:string;href:string}){
 const count=useAccessRequestCount(organizationId)
 if(!count)return null
 return <Link href={href} className="access-overview-notice" role="status"><span><strong>Access requests need your review <RequestBadge count={count}/></strong><small>{count} {count===1?'person is':'people are'} waiting for portal access. Review their details and approve or deny access.</small></span><b>Review requests →</b></Link>
}
