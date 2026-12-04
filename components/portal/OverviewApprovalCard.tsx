'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import './overview.css'
export default function OverviewApprovalCard({organizationId,campaignId}:{organizationId:string;campaignId:string}){
 const [count,setCount]=useState<number|null>(null)
 useEffect(()=>{
   const controller=new AbortController()
   async function refresh(){
     if(document.hidden)return
     try{
       const r=await fetch('/api/portal/design-reviews?'+new URLSearchParams({organizationId,campaignId,count:'1'}),{cache:'no-store',signal:controller.signal})
       if(r.ok)setCount((await r.json()).count)
     }catch{}
   }
   setCount(null);void refresh()
   const timer=setInterval(refresh,60000)
   window.addEventListener('design-reviews-updated',refresh)
   return()=>{controller.abort();clearInterval(timer);window.removeEventListener('design-reviews-updated',refresh)}
 },[organizationId,campaignId])
 return <Link className={'overview-card tone-amber'+(count?' needs-attention':'')} href={'/portal/design-approvals?'+new URLSearchParams({org:organizationId,campaign:campaignId})}>
 <div className="overview-card-top"><span>Design approvals</span><i aria-hidden="true">!</i></div>
 <strong aria-live="polite">{count??'—'}</strong>
 <div className="overview-card-bottom"><span>{count===null?'Open the approval queue':count?'Awaiting your approval':'All caught up'}</span><span className="overview-card-arrow" aria-hidden="true"/></div>
 </Link>
}
