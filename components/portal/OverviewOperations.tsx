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

export function OverviewBrief({activity,organizationId,campaignId,orders,awaiting,latestOrder,canManage}:{activity?:string;organizationId:string;campaignId:string;orders:number;awaiting:number;latestOrder?:string;canManage:boolean}){
 const [pending,setPending]=useState<number|null>(null)
 useEffect(()=>{if(!canManage||!campaignId)return;let active=true;const load=async()=>{try{const r=await fetch('/api/portal/design-reviews?'+new URLSearchParams({organizationId,campaignId,count:'1'}),{cache:'no-store'});if(r.ok&&active)setPending((await r.json()).count)}catch{}};void load();const timer=setInterval(()=>{if(!document.hidden)void load()},60000);return()=>{active=false;clearInterval(timer)}},[organizationId,campaignId,canManage])
 const q='?'+new URLSearchParams({org:organizationId,campaign:campaignId})
 const links=[{label:'Orders',href:'/portal/orders',icon:'▦',detail:'Track every order'},...(canManage?[{label:'Design approvals',href:'/portal/design-approvals',icon:'✓',detail:pending===null?'Review customer designs':pending+' awaiting review'}]:[]),{label:'Products',href:'/portal/products',icon:'◇',detail:'Browse store merchandise'},...(canManage?[{label:'Apparel Designer',href:'/portal/product-builder',icon:'✎',detail:'Artwork & new products'}]:[])]
 return <section className="overview-command" aria-label="Store briefing and quick actions"><div className="overview-brief"><span className="overview-brief-label">STORE BRIEFING</span><h1>Your store at a glance</h1><p>{orders===0?'Your collection is ready for its first order.':orders+' order'+(orders===1?' is':'s are')+' recorded for this collection'+(latestOrder?', with '+latestOrder+' the most recent.':'.')} {awaiting>0?awaiting+' order'+(awaiting===1?' is':'s are')+' awaiting fulfillment.':'No orders are awaiting fulfillment.'} {canManage&&pending!==null&&(pending>0?pending+' custom design'+(pending===1?' needs':'s need')+' your review before production.':'You’re caught up on design approvals.')}</p>{activity&&<p>{activity}</p>}<small>Based on collection orders and current design reviews.</small></div><nav className="overview-shortcuts" aria-label="Quick actions">{links.map(link=><Link href={link.href+q} key={link.label}><i aria-hidden="true">{link.icon}</i><span><strong>{link.label}</strong><small>{link.detail}</small></span>{link.label==='Design approvals'&&!!pending&&<b>{pending}</b>}</Link>)}</nav></section>
}
