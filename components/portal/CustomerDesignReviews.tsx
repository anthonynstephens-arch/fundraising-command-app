'use client'
import {useEffect,useState} from 'react'
import Proof from '@/components/storefront/CustomerDesignProof'
export default function CustomerDesignReviews({organizationId,campaignId}:{organizationId:string;campaignId:string}){
 const [rows,setRows]=useState<any[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 const endpoint='/api/portal/design-reviews?'+new URLSearchParams({organizationId,campaignId})
 async function refresh(){const r=await fetch(endpoint,{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error);setRows(d.reviews);if(d.missingScopes?.length)setMessage('Shopify connection needs these permissions before custom checkout opens: '+d.missingScopes.join(', '))}
 useEffect(()=>{setRows([]);void refresh().catch(e=>setMessage(e.message))},[endpoint])
 async function decide(row:any,action:string,note:string){
   setBusy(true)
   try{const r=await fetch(endpoint,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({organizationId,campaignId,id:row.id,revision:row.revision,action,note})}),d=await r.json()
   if(!r.ok)throw Error(d.error)
   setMessage(action==='approve'?'Approved for production.':'Revision requested. The production hold stays in place.')}
   catch(e){setMessage((e as Error).message)}
   finally{await refresh().catch(e=>setMessage(e.message));setBusy(false)}
 }
 return <section className="agency-card portal-reviews"><header><h2>Custom design reviews</h2><button onClick={()=>void refresh().catch(e=>setMessage(e.message))}>Refresh</button></header>
 {message&&<p aria-live="polite">{message}</p>}{!rows.length&&<p>No paid custom designs to review.</p>}
 {rows.map(row=><details key={row.id}><summary>{row.order_name} · {row.proof.garment} · {row.status.replaceAll('_',' ')} · version {row.revision}</summary>
 <p>{row.proof.variant} · Quantity {row.quantity}</p><Proof proof={row.proof}/><a href={row.proof.graphic.url} target="_blank" rel="noreferrer">Open original artwork</a>
 {row.revision_note&&<p>Revision notes: {row.revision_note}</p>}
 {row.status==='pending_review'&&<form onSubmit={e=>{e.preventDefault();void decide(row,'request_revision',String(new FormData(e.currentTarget).get('note')))}}><label>Changes needed<textarea name="note" required maxLength={2000}/></label><button disabled={busy}>Request revision</button></form>}
 {(row.status==='pending_review'||(row.status==='approved'&&!row.hold_released))&&<button disabled={busy} onClick={()=>void decide(row,'approve','')}>{row.status==='approved'?'Retry production release':'Approve for production'}</button>}</details>)}</section>
}
