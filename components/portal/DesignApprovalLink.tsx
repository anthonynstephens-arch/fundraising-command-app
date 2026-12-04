'use client'
import {useEffect,useState} from 'react'
import './design-reviews.css'
import Link from 'next/link'
export default function DesignApprovalLink({organizationId,campaignId}:{organizationId:string;campaignId:string}){
 const [count,setCount]=useState(0)
 useEffect(()=>{
   const controller=new AbortController()
   async function refresh(){
     if(document.hidden)return
     try{
       const r=await fetch('/api/portal/design-reviews?'+new URLSearchParams({organizationId,campaignId,count:'1'}),{cache:'no-store',signal:controller.signal})
       if(r.ok)setCount((await r.json()).count)
     }catch{}
   }
   setCount(0);void refresh()
   const timer=setInterval(refresh,60000)
   window.addEventListener('design-reviews-updated',refresh)
   return()=>{clearInterval(timer);controller.abort();window.removeEventListener('design-reviews-updated',refresh)}
 },[organizationId,campaignId])
 return <Link href={'/portal/design-approvals?'+new URLSearchParams({org:organizationId,campaign:campaignId})} className="approval-nav-link"><i aria-hidden="true">✓</i><span>Design approvals</span>{count>0&&<span className="approval-nav-count" aria-label={count+' designs need approval'}>{count}</span>}</Link>
}
