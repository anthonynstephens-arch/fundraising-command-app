'use client'
import {useState} from 'react'
import {salePlan} from '@/lib/portal/manakoa-sale'
export default function ManakoaSales({products,organizationId,refresh,locked}:{products:any[],organizationId:string,refresh:()=>Promise<any>,locked:boolean}){
 const [mode,choose]=useState('percent'),[amount,setAmount]=useState(''),[selected,pick]=useState<string[]>([])
 const [originals,edit]=useState<Record<string,string>>({}),[busy,working]=useState(false),[result,report]=useState<string[]>([])
 const active=products.filter(p=>p.status==='ACTIVE'&&!p.record.design?.printSpec&&p.record.pricingVersion===3)
 const eligible=active.filter(p=>!!p.record.manakoaSale===(mode==='end'))
 const targets=eligible.filter(p=>selected.includes(p.id))
 const plans=targets.map(p=>{
   try{
    const lines=salePlan(p.record,mode,amount,originals)
    return {p,lines,error:mode==='originals'&&!lines.some(x=>x.regular>x.current)?'Enter at least one higher regular price.':''}
   }catch(e){return {p,lines:[],error:(e as Error).message}}
 })
 async function apply(){
  if(!plans.length||plans.some(x=>x.error)||!confirm('Update live Shopify pricing for '+plans.length+' product(s) in all assigned stores?'))return
  working(true)
  const log:string[]=[]
  try{
   for(const {p} of plans){
    try{
     const response=await fetch('/api/portal/product-builder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'manakoa-sale',organizationId,campaignId:p.record.campaignId,draftId:p.record.draftId,productId:p.id,revision:p.revision,mode,amount,originals})})
     const data=await response.json()
     if(!response.ok||!data.ok)throw Error(data.error||'Review Shopify before retrying.')
     log.push(p.title+(data.syncPending?' · Saved, store sync pending':' · Saved'))
    }catch(e){log.push(p.title+' · Check pricing · '+(e as Error).message)}
    report([...log])
   }
   pick([]);edit({});await refresh()
  }catch{report([...log,'Reload Created products for current prices.'])}
  finally{working(false)}
 }
 return <details style={{padding:16,background:'#f3f1fc',borderRadius:14,marginBottom:18}}>
 <summary style={{cursor:'pointer',fontWeight:750}}>Quick sale · {active.filter(p=>p.record.manakoaSale).length} active</summary>
 <p>Applies to every assigned store. Preview each size before saving. End a sale to restore the saved regular prices.</p>
 <fieldset disabled={busy||locked} style={{border:0,padding:0,minWidth:0}}>
 <label>Action <select value={mode} onChange={e=>{choose(e.target.value);pick([]);edit({});setAmount('')}}>
 <option value="percent">Percent off</option><option value="dollars">Dollars off</option><option value="originals">Keep current sale prices and enter regular prices</option><option value="end">End sale</option></select></label>
 {['percent','dollars'].includes(mode)&&<label> {mode==='percent'?'Discount (%)':'Discount ($)'} <input type="number" step=".01" min=".01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>}
 <p>{eligible.length} eligible products · {targets.length} selected</p>
 {mode!=='originals'&&<button type="button" onClick={()=>pick(targets.length===eligible.length?[]:eligible.map(p=>p.id))}>{targets.length===eligible.length?'Clear selection':'Select all eligible'}</button>}
 <div style={{maxHeight:300,overflowY:'auto'}}>{eligible.map(p=><label key={p.id} style={{display:'flex',gap:10,padding:8}}>
 <input style={{width:18}} type={mode==='originals'?'radio':'checkbox'} checked={selected.includes(p.id)} onChange={e=>pick(mode==='originals'?[p.id]:e.target.checked?[...selected,p.id]:selected.filter(id=>id!==p.id))}/>
 {p.title} · {p.assignedStores.join(', ')}</label>)}</div>
 {plans.map(({p,lines,error})=><div key={p.id} style={{paddingBlock:10}}><b>{p.title}</b>
 {mode==='originals'&&p.record.pricing.map((v:any)=><label key={v.sku} style={{display:'block'}}>{v.title} · now ${Number(v.price).toFixed(2)} · regular $ <input type="number" step=".01" value={originals[v.sku]??''} onChange={e=>edit({...originals,[v.sku]:e.target.value})}/></label>)}
 {error?<p role="alert">{error}</p>:<details><summary>{lines.length} variants · {mode==='end'?'Restored':'Sale'} prices from ${Math.min(...lines.map(l=>l.next)).toFixed(2)}</summary>
 {lines.map(l=><div key={l.sku}>{l.title} · regular ${l.regular.toFixed(2)} · {mode==='end'?'current':'sale'} ${(mode==='end'?l.current:l.next).toFixed(2)}</div>)}</details>}</div>)}
 <button type="button" disabled={!plans.length||plans.some(x=>x.error)} onClick={apply}>{busy?'Saving…':mode==='end'?'End sale and restore prices':'Apply sale'}</button>
 </fieldset><div role="status">{result.map((x,i)=><p key={i}>{x}</p>)}</div>
 </details>
}
