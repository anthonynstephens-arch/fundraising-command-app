'use client'

import {useEffect,useState} from 'react'
import MacacProductBuilder from '@/components/portal/MacacProductBuilder'
import type {Workspace} from '@/lib/onboarding/types'
import './merchandise.css'

type Price={base:number;price:number;donation:number}
type Draft={
 id:string;title:string;image?:string;status:string;revision:string
 record:{campaignId:string;organizationId:string;onboarding?:boolean;pricing:Price[]
  design:{garmentColor:string;proofImages:Record<string,string>}}
}
const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
function range(rows:Price[],field:keyof Price){
 const values=rows.map(row=>Number(row[field]))
 const low=Math.min(...values),high=Math.max(...values)
 return money.format(low)+(high===low?'':' – '+money.format(high))
}

export default function MerchandiseStudio({data,editable,onSummary}:{
 data:Workspace;editable:boolean;onSummary:(summary:string)=>void
}){
 const organizationId=data.org.id,campaignId=data.plan.campaignId
 const [items,setItems]=useState<Draft[]>([])
 const [builder,setBuilder]=useState<{product?:Draft}|null>(null)
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [refresh,setRefresh]=useState(0)
 const [recent,setRecent]=useState('')
 const manager=data.admin||data.actor.role==='manager'
 useEffect(()=>{
  if(!campaignId||!manager)return
  const controller=new AbortController()
  const {signal}=controller
  async function read(){
   setLoading(true);setError('')
   try{
    const url='/api/portal/product-builder?'+new URLSearchParams({organizationId,campaignId})
    // The Shopify tag index can lag behind a successful draft save.
    for(let attempt=0;attempt<4;attempt++){
     const response=await fetch(url,{signal,cache:'no-store'})
     const result=await response.json()
     if(!response.ok||!Array.isArray(result.products))throw Error(result.error||'Unable to load saved products.')
     if(signal.aborted)return
     const rows:Draft[]=result.products.filter((p:Draft)=>p.record?.onboarding===true&&
      p.record.organizationId===organizationId&&p.record.campaignId===campaignId&&
      p.record.design?.proofImages&&p.record.pricing?.length)
     if(!recent||rows.some(p=>p.id===recent)){
      setItems(rows)
      onSummary(rows.length?'Review the saved MACAC designs and variant pricing in this step.':'')
      return
     }
     if(attempt<3)await new Promise(resolve=>setTimeout(resolve,800*(attempt+1)))
    }
    setError('Shopify saved the product. Refresh the list before creating another copy.')
   }catch(e){if(!signal.aborted)setError((e as Error).message)}
   finally{if(!signal.aborted)setLoading(false)}
  }
  void read()
  return ()=>controller.abort()
 },[organizationId,campaignId,manager,refresh,recent,onSummary])

 return <section className="ob-merch" aria-label="MACAC collection">
  <div className="om-heading">
   <h3>Design your collection</h3>
   {manager&&campaignId&&<strong role="status">{loading?'Checking drafts…':items.length>=2?items.length+' products saved':items.length+' of 2 saved'}</strong>}
  </div>
  <p>Design at least two products. Choose a garment, add artwork and confirm the proofs. Set your prices and save each draft here. You can add more products at any time during this step.</p>
  <div className="om-terms">
   <b>How pricing works</b>
   <p>The base includes the garment and decoration. You choose the selling price for each size and color. MACAC earns 75% of the amount above base. Detroit Decal &amp; Apparel keeps the base plus 25% of the markup.</p>
   <small>For example, a $20 base and a $30 selling price earn MACAC $7.50 per sale. Detroit Decal &amp; Apparel receives the other $2.50 of markup.</small>
  </div>
  {!campaignId?<p role="alert">Choose the MACAC campaign under Customize before designing.</p>:!manager?
   <p>A MACAC campaign manager or administrator can create drafts here.</p>:<>
   {error&&<p role="alert">{error}</p>}
   {!!items.length&&<div className="om-items">{items.map(p=>{
    const rows=p.record.pricing
    const proof=Object.values(p.record.design.proofImages)[0]||p.image
    return <article key={p.id}>
     {proof&&<img src={proof} alt={p.title+' proof'}/>}
     <div><small>{p.status==='DRAFT'?'Draft':'Active'} · {rows.length} {rows.length===1?'variant':'variants'}</small>
      <b>{p.title}</b></div>
     <dl>{([['Base','base'],['Selling price','price'],['MACAC earns','donation']] as const).map(([label,key])=>
      <div key={key}><dt>{label}</dt><dd>{range(rows,key)}</dd></div>)}</dl>
     {editable&&p.status==='DRAFT'&&<button className="ob-btn" type="button" disabled={loading||!!error}
      onClick={()=>setBuilder({product:p})}>{data.admin?'Edit draft':'Review draft & pricing'}</button>}
    </article>
   })}</div>}
   <div className="ob-row">
    {editable&&<button type="button" className="ob-btn ob-primary" disabled={loading||!!error} onClick={()=>setBuilder({})}>
     {items.length===0?'Design first product':items.length===1?'Design second product':'+ Design another product'}
    </button>}
    <button type="button" className="ob-btn" disabled={loading} onClick={()=>{setRecent('');setRefresh(v=>v+1)}}>Refresh products</button>
   </div>
   <small>Saving a product creates a private Shopify draft. Submitting this step for review does not publish it.</small>
   {builder&&<MacacProductBuilder organizationId={organizationId} campaignId={campaignId} storeName="MACAC" canSetPricing={data.admin}
    onboarding={{product:builder.product,onClose:()=>setBuilder(null),onSaved:id=>{
     setBuilder(null);setLoading(true);setRecent(id);setRefresh(v=>v+1)
    }}}/>}
  </>}
 </section>
}
