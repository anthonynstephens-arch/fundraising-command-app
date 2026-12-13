'use client'
import {useEffect,useState} from 'react'
import {designerBreakdown,parseMarkup} from '@/lib/customer-design/pricing'
import type {MarkupKind,Markup} from '@/lib/customer-design/pricing'

type Setting=Markup & {name:string;revision:number}
const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100)
const choices:[MarkupKind,string][]=[['off','No markup'],['percent','Percentage'],['fixed','Dollars per item']]
function label({kind,units}:Markup){
  return kind==='off'?'No markup':kind==='fixed'?money(units)+' per item':(units/100)+'% per item'
}

export default function CustomerDesignerPricing({organizationId,campaignId}:{organizationId:string;campaignId:string}){
  const [saved,setSaved]=useState<Setting|null>(null)
  const [kind,setKind]=useState<MarkupKind>('off')
  const [amount,setAmount]=useState(''),[example,setExample]=useState('30.00')
  const [saving,setSaving]=useState(false),[conflict,setConflict]=useState(false)
  const [message,setMessage]=useState(''),[error,setError]=useState(''),[reload,setReload]=useState(0)
  const endpoint='/api/portal/customer-pricing'
  function apply(value:Setting){
    setSaved(value);setKind(value.kind);setAmount(value.units?(value.units/100).toFixed(2):'')
  }
  useEffect(()=>{
    const controller=new AbortController()
    async function load(){
      setError('');setSaved(null);setMessage('');setConflict(false)
      const response=await fetch(endpoint+'?'+new URLSearchParams({organizationId,campaignId}),{cache:'no-store',signal:controller.signal})
      const data=await response.json()
      if(!response.ok)throw Error(data.error||'Unable to load pricing.')
      if(!controller.signal.aborted)apply(data)
    }
    void load().catch(e=>{if(!controller.signal.aborted)setError(e.message)})
    return()=>controller.abort()
  },[campaignId,organizationId,reload])
  const draft=parseMarkup(kind,amount)
  const sampleBase=parseMarkup('fixed',example)
  const sample=draft&&sampleBase?designerBreakdown(sampleBase.units/100,draft):null
  const changed=saved&&draft&&(draft.kind!==saved.kind||draft.units!==saved.units)
  async function save(){
    if(!saved||!draft||!changed||saving||conflict)return
    setSaving(true);setError('');setMessage('')
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({organizationId,campaignId,revision:saved.revision,kind,amount})})
      const data=await response.json()
      if(!response.ok){setConflict(response.status===409);throw Error(data.error||'Could not save pricing.')}
      apply(data)
      setMessage('Customer pricing saved for '+data.name+'.')
    }catch(e){setError((e as Error).message)}finally{setSaving(false)}
  }
  return <section className="agency-card mb-panel mb-customer-pricing">
    <h2>Customer designer pricing</h2>
    {!saved&&!error&&<p role="status">Loading store pricing…</p>}
    {saved&&<>
      <p className="mb-pricing-current"><strong>{saved.name}</strong><span>Current setting · {label(saved)}</span></p>
      <p>Apply one markup to every garment customers design with your approved artwork. The base includes the selected garment and all print locations. Your store earns 75% of the markup and Detroit Decal keeps 25%.</p>
      <div className="mb-pricing-grid">
        <form onSubmit={event=>{event.preventDefault();void save()}}>
          <fieldset disabled={saving||conflict}>
            <legend>Markup per garment</legend>
            <div className="mb-pricing-method">{choices.map(([value,title])=><button type="button" aria-pressed={kind===value} key={value}
              onClick={()=>{if(kind!==value){setKind(value);setAmount(value===saved.kind&&saved.units?(saved.units/100).toFixed(2):'');setMessage('');setError('')}}}>{title}</button>)}</div>
            {kind!=='off'&&<label>{kind==='percent'?'Markup percentage (%)':'Dollar amount per garment ($)'}
              <input type="number" required step="0.01" min="0.01" max="10000" inputMode="decimal" placeholder={kind==='percent'?'20':'5.00'} value={amount}
                onChange={e=>{setAmount(e.target.value);setMessage('');setError('')}}/>
            </label>}
            {kind!=='off'&&amount!==''&&!draft&&<span role="alert">Enter a number from 0.01 to 10,000 with up to two decimal places.</span>}
            <p>Changes apply to new customer checkouts only. Existing orders, checkout links and products you created keep their prices.</p>
            <button type="submit" disabled={!changed||saving||conflict}>{saving?'Saving…':'Save customer pricing'}</button>
          </fieldset>
        </form>
        <div className="mb-pricing-example">
          <h3>Example for one garment</h3>
          <label>Example base price ($)<input type="number" min="0.01" max="10000" step="0.01" inputMode="decimal" value={example} onChange={e=>setExample(e.target.value)}/></label>
          <div aria-live="polite">{sample?<dl>
            <div><dt>Markup</dt><dd>{money(sample.markupCents)}</dd></div>
            <div><dt>Customer pays</dt><dd>{money(sample.priceCents)}</dd></div>
            <div className="mb-pricing-earnings"><dt>Your store earns</dt><dd>{money(sample.shareCents)}</dd></div>
            <div><dt>Detroit Decal’s share of markup</dt><dd>{money(sample.markupCents-sample.shareCents)}</dd></div>
          </dl>:<p>{sampleBase?'Enter a markup to see the split.':'Enter an example base price.'}</p>}</div>
        </div>
      </div>
    </>}
    {message&&<p role="status">{message}</p>}
    {error&&<p role="alert">{error}</p>}
    {error&&(!saved||conflict)&&<button type="button" onClick={()=>setReload(v=>v+1)}>Reload pricing</button>}
  </section>
}
