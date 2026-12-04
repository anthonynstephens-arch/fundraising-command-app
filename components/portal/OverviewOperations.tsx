'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
export default function OverviewOperations({organizationId,campaignId,awaiting,completed}:{organizationId:string;campaignId:string;awaiting:number;completed:number}){
 const [pending,setPending]=useState<number|null>(null)
 useEffect(()=>{
   const controller=new AbortController()
   async function load(){
     try{const r=await fetch('/api/portal/design-reviews?'+new URLSearchParams({organizationId,campaignId,count:'1'}),{cache:'no-store',signal:controller.signal});if(r.ok)setPending((await r.json()).count)}catch{}
   }
   setPending(null);void load()
   const timer=setInterval(()=>{if(!document.hidden)void load()},60000)
   return()=>{controller.abort();clearInterval(timer)}
 },[organizationId,campaignId])
 const max=Math.max(1,pending||0,awaiting,completed)
 const query='?'+new URLSearchParams({org:organizationId,campaign:campaignId})
 const stages=[{label:'Design approval',value:pending,tone:'amber',href:'/portal/design-approvals'},{label:'Awaiting fulfillment',value:awaiting,tone:'blue',href:'/portal/orders'},{label:'Shipped / delivered',value:completed,tone:'teal',href:'/portal/orders'}]
 return <article className="agency-card overview-operations"><header><div><h2>Order activity</h2><p>Current collection workload</p></div></header><div className="overview-bars">{stages.map(stage=><Link key={stage.label} href={stage.href+query} className={'overview-stage '+stage.tone}><div><span>{stage.label}</span><strong>{stage.value??'—'}</strong></div><div className="overview-bar-track" aria-hidden="true"><span style={{width:((stage.value||0)/max*100)+'%'}}/></div></Link>)}</div><p className="overview-chart-note">Approval counts track custom designs. Fulfillment counts track collection orders.</p></article>
}
