'use client'
import {useCallback,useEffect,useState,useRef} from 'react'
import Proof from '@/components/storefront/CustomerDesignProof'
import './design-reviews.css'
export default function CustomerDesignReviews({organizationId,campaignId,initialReviewId}:{organizationId:string;campaignId:string;initialReviewId?:string}){
 const [rows,setRows]=useState<any[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState<string|null>(null),[loading,setLoading]=useState(true)
 const initialOpened=useRef(false)
 const [view,setView]=useState('active')
 const [revisionId,setRevisionId]=useState<string|null>(null),[note,setNote]=useState('')
 const endpoint='/api/portal/design-reviews?'+new URLSearchParams({organizationId,campaignId})
 const refresh=useCallback(async()=>{
   const r=await fetch(endpoint,{cache:'no-store'}),d=await r.json()
   if(!r.ok)throw Error(d.error)
   setRows(d.reviews)
   if(initialReviewId&&!initialOpened.current){
     const requested=d.reviews.find((row:any)=>row.id===initialReviewId)
     if(requested){initialOpened.current=true;if(requested.status==='approved'&&requested.hold_released)setView('approved')}
   }
   if(d.customerWarning)setMessage('Some customer details could not be refreshed. Try refreshing again.')
   if(d.missingScopes?.length)setMessage('Store connection needs permission to release production holds.')
   setLoading(false)
 },[endpoint,initialReviewId])
 useEffect(()=>{
   setRows([]);setLoading(true)
   void refresh().catch(e=>{setMessage(e.message);setLoading(false)})
   const timer=setInterval(()=>{if(!document.hidden)void refresh().catch(()=>{})},60000)
   return()=>clearInterval(timer)
 },[refresh])
 async function decide(row:any,action:string,changes=''){
   setBusy(row.id);setMessage('')
   try{
     const r=await fetch(endpoint,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({organizationId,campaignId,id:row.id,revision:row.revision,action,note:changes})}),d=await r.json()
     if(!r.ok)throw Error(d.error)
     setMessage(action==='approve'?'Design approved for production.':'Revision requested. Production stays on hold.')
     setRevisionId(null);setNote('')
     if(action==='approve')setView('active')
     await refresh();window.dispatchEvent(new Event('design-reviews-updated'))
   }catch(e){setMessage((e as Error).message)}finally{setBusy(null)}
 }
 const pending=rows.filter(r=>r.status==='pending_review').length
 const archived=(row:any)=>row.status==='approved'&&row.hold_released
 const visibleRows=rows.filter(row=>view==='approved'?archived(row):!archived(row))
 const sorted=[...visibleRows].sort((a,b)=>Number(b.id===initialReviewId)-Number(a.id===initialReviewId)||Number(b.status==='pending_review')-Number(a.status==='pending_review'))
 return <section className="agency-card design-reviews" id="design-approvals">
 <header className="reviews-heading"><div><div className="reviews-eyebrow">PRODUCTION APPROVALS</div><h2>Custom design reviews {pending>0&&<span className="review-alert" aria-label={pending+' designs need approval'}><span aria-hidden="true">●</span> {pending} awaiting approval</span>}</h2><p>Review the customer’s artwork before it moves into production.</p></div><button className="review-refresh" disabled={!!busy||loading} onClick={()=>{setLoading(true);void fetch(endpoint,{method:'POST'}).then(async r=>{if(!r.ok)throw Error((await r.json()).error);await refresh()}).catch(e=>{setMessage(e.message);setLoading(false)})}}>↻ Refresh</button></header>
 <nav className="review-view-tabs" aria-label="Approval views"><button type="button" aria-pressed={view==='active'} onClick={()=>setView('active')}>Needs review <span>{rows.filter(row=>!archived(row)).length}</span></button><button type="button" aria-pressed={view==='approved'} onClick={()=>setView('approved')}>Approved history <span>{rows.filter(archived).length}</span></button></nav>
 {message&&<p className="review-feedback" role="status">{message}</p>}
 {loading&&!rows.length&&<p className="review-empty" role="status">Loading design reviews…</p>}
 {!loading&&!visibleRows.length&&<div className="review-empty"><strong>{view==='approved'?'No approved designs yet':'You’re all caught up'}</strong><p>{view==='approved'?'Completed approvals are saved here for reference.':'Paid custom orders will appear here when they’re ready for review.'}</p></div>}
 <div className="review-list">{sorted.map(row=>{
 const customer=row.customer
 const actionable=row.status==='pending_review'||(row.status==='approved'&&!row.hold_released)
 return <details className="review-card" key={row.id} open={row.id===initialReviewId||row.status==='pending_review'}>
 <summary><div className="review-order"><strong>{row.order_name||'Custom order'}</strong><span>{customer?.name||'Customer details unavailable'}</span></div><div className="review-summary-right"><span className={'review-status '+row.status}>{row.status==='pending_review'?'Needs approval':row.status==='revision_requested'?'Waiting for revision':row.hold_released?'Approved':'Release pending'}</span><span className="review-version">Version {row.revision}</span><span aria-hidden="true">⌄</span></div></summary>
 <div className="review-content">
 <div className="review-proof"><Proof proof={row.proof}/><div className="review-files">{(row.proof.graphics||[row.proof.graphic]).filter(Boolean).map((g:any)=><a key={g.id||g.url} href={g.url} target="_blank" rel="noreferrer">↗ {g.name} · Original artwork</a>)}</div></div>
 <aside className="review-information"><section><h3>Customer</h3><strong>{customer?.name||'Customer details unavailable'}</strong>{customer?.email&&<a href={'mailto:'+customer.email}>{customer.email}</a>}{customer?.phone&&<a href={'tel:'+customer.phone.replace(/[^+0-9]/g,'')}>{customer.phone}</a>}{customer?.address&&<address>{[customer.address.address1,customer.address.address2,[customer.address.city,customer.address.province,customer.address.zip].filter(Boolean).join(' '),customer.address.country].filter(Boolean).map((line:string)=><div key={line}>{line}</div>)}</address>}</section>
 <section><h3>Order details</h3><strong>{row.proof.garment}</strong><dl><div><dt>{row.proof.design?.printSpec?'Size / cut':'Color / size'}</dt><dd>{row.proof.variant}</dd></div><div><dt>Quantity</dt><dd>{row.quantity}</dd></div>{row.designer_pricing&&<><div><dt>Markup per item</dt><dd>${(row.designer_pricing.markupCents/100).toFixed(2)}</dd></div><div><dt>Store share before refunds</dt><dd>${(row.designer_pricing.shareCents*row.quantity/100).toFixed(2)}</dd></div></>}<div><dt>Production</dt><dd>{row.hold_released?'Released':'On hold'}</dd></div></dl></section>
 {row.revision_note&&<section className="review-note"><h3>Requested changes</h3><p>{row.revision_note}</p></section>}
 </aside></div>
 {actionable&&<footer className="review-action-area">
 {revisionId===row.id&&<form id={'revision-'+row.id} className="review-revision-form" onSubmit={e=>{e.preventDefault();void decide(row,'request_revision',note)}}><label htmlFor={'note-'+row.id}>What should the customer change?</label><textarea id={'note-'+row.id} value={note} onChange={e=>setNote(e.target.value)} required maxLength={2000} placeholder="Describe the artwork, size, or placement changes needed."/><button className="review-cancel" type="button" onClick={()=>setRevisionId(null)}>Cancel revision</button></form>}
 <p>{row.status==='approved'?'Approval saved. Release the production hold to continue.':'Approve this proof or send the customer clear revision instructions.'}</p>
 <div className="review-actions">{row.status==='pending_review'&&(revisionId===row.id?<button className="review-secondary" type="submit" form={'revision-'+row.id} disabled={!!busy||!note.trim()}>Send revision request</button>:<button className="review-secondary" type="button" disabled={!!busy} onClick={()=>{setRevisionId(row.id);setNote('')}}>Request revision</button>)}<button className="review-approve" type="button" disabled={!!busy} onClick={()=>void decide(row,'approve')}>{busy===row.id?'Saving…':row.status==='approved'?'Release for production':'✓ Approve for production'}</button></div></footer>}
 </details>})}</div></section>
}
