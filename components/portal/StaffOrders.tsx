'use client'
import {useState,useEffect} from 'react'
import StaffPayments from '@/components/portal/StaffPayments'
import Link from 'next/link'
import styles from './StaffOrders.module.css'

type Item={id:string,title:string,image?:string,status?:string}
type Variant={id:string,title:string,price:string,image?:{url:string}}
type Line={id:string,title:string,product:string,variant:string,price:string,coach:string,qty:number}
type Cart={id:string,lines:Line[],note:string}
type Saved=Cart&{created_at:string,draft_name:string,status:string}
const usd=(v:number)=>v.toLocaleString('en-US',{style:'currency',currency:'USD'})
const fresh=():Cart=>({id:crypto.randomUUID(),lines:[],note:''})
async function request(url:string,body?:unknown){
 const res=await fetch(url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'})
 const data=await res.json()
 if(!res.ok)throw Error(data.error||'Please try again.')
 return data
}
export default function StaffOrders({agency,store,actor,label}:{agency:string,store:string,actor:string,label:string}){
 const base='/api/portal/staff-orders?'+new URLSearchParams({agency,store})
 const key='staff:'+agency+':'+store+':'+actor
 const [stats,metrics]=useState({paid:0,units:0,spend:0})
 const [cart,set]=useState<Cart|null>(null),[history,historySet]=useState<Saved[]>([])
 const [products,items]=useState<Item[]>([]),[designs,saved]=useState<Item[]|null>(null)
 const [studio,tab]=useState(false),[query,search]=useState(''),[item,pick]=useState<Item>(),[variants,sizes]=useState<Variant[]>([]),[id,choose]=useState('')
 const [name,coach]=useState(''),[qty,count]=useState(1),[busy,sending]=useState(false),[error,warn]=useState(''),[message,success]=useState(''),[version,reload]=useState(0)
 useEffect(()=>{
  let active=true
  request(base).then(d=>{
   if(!active)return
   metrics(d.stats);items(d.products);historySet(d.history)
   let current:Cart=fresh()
   try{current=JSON.parse(sessionStorage.getItem(key)||'null')||current}catch{}
   if(d.history.some((h:Saved)=>h.id===current.id&&h.status==='submitted'))current=fresh()
   set(current)
  }).catch(e=>active&&warn(e.message))
  return ()=>{active=false}
 },[base,key,version])
 useEffect(()=>{
  if(!studio||designs)return
  let active=true
  request(base+'&designs=1').then(d=>active&&saved(d.designs)).catch(e=>active&&warn(e.message))
  return ()=>{active=false}
 },[base,studio,designs,version])
 useEffect(()=>{
  if(!item)return
  let active=true
  request(base+'&product='+encodeURIComponent(item.id)).then(d=>{
   if(active){sizes(d.variants);choose(d.variants.length===1?d.variants[0].id:'')}
  }).catch(e=>active&&warn(e.message))
  return ()=>{active=false}
 },[base,item,version])
 function update(c:Cart){
  set(c)
  try{sessionStorage.setItem(key,JSON.stringify(c))}catch{warn('Tab storage unavailable. Keep this page open.')}
 }
 function select(i?:Item){pick(i);choose('');sizes([]);count(1);warn('')}
 const visible=((studio?designs:products)||[]).filter(p=>p.title.toLowerCase().includes(query.trim().toLowerCase()))
 const v=variants.find(x=>x.id===id)
 const lines=cart?.lines||[]
 const pending=history.some(h=>h.id===cart?.id&&h.status==='sending')
 async function submit(){
  if(!cart||busy||pending||!lines.length)return
  sending(true);warn('');success('')
  try{
   const r=await request(base,{...cart,agency,store})
   update(fresh());success('Shopify draft '+r.draft+' submitted for discount review. '+(r.warning||'No payment taken.'))
   select();coach('');reload(n=>n+1)
  }catch(e){warn(e instanceof Error?e.message:'Check recent submissions.')}
  finally{sending(false)}
 }
 return <div className={styles.wrap}>
  <small>MANAKOA / {label}</small><h1>Staff orders</h1>
  <StaffPayments agency={agency} store={store}/>
  {cart&&<section><small>STAFF ONLY · EXCLUDED FROM FUNDRAISING</small><h2>{stats.paid} Shopify-paid orders · {stats.units} pieces · {usd(stats.spend)} spent</h2></section>}
  <p>Build a team order for discount review. Coach names are packing instructions only.</p>
  {message&&<p role="status">{message}</p>}
  {error&&<p role="alert">{error} <button onClick={()=>{warn('');reload(n=>n+1)}}>Refresh</button></p>}
  {!cart?<p>Loading store…</p>:<fieldset disabled={busy||pending} className={styles.grid}>
   <section><h2>Add apparel</h2>
    <div className={styles.row}>{['Store','Saved designs'].map((t,i)=><button key={t} aria-pressed={studio===!!i} onClick={()=>{select();search('');tab(!!i)}}>{t}</button>)}</div>
    {studio&&<p>Save a garment in the <Link href={'/portal/product-builder?'+new URLSearchParams({org:agency,campaign:store})}>Apparel Designer</Link>. Publishing is optional.</p>}
    <input type="search" aria-label="Search apparel" placeholder="Search apparel" value={query} onChange={e=>search(e.target.value)}/>
    <div className={styles.list}>{visible.map(p=><button key={p.id} aria-pressed={item?.id===p.id} onClick={()=>select(p)}>
     {p.image&&<img loading="lazy" src={p.image} alt=""/>}{p.title}{p.status==='DRAFT'?' · Draft':''}</button>)}
     {!visible.length&&(studio&&!designs?'Loading designs…':'No matches in this store.')}</div>
    {item&&<><strong>{item.title}</strong>
     <label>Garment option<select value={id} onChange={e=>choose(e.target.value)}><option value="">{variants.length?'Choose size / color':'Loading options…'}</option>{variants.map(x=><option key={x.id} value={x.id}>{x.title} · {usd(+x.price)}</option>)}</select></label>
     <div className={styles.row}><label>Coach name (optional)<input maxLength={80} value={name} onChange={e=>coach(e.target.value)}/></label>
     <label>Qty<input type="number" min="1" max="99" value={qty||''} onChange={e=>count(+e.target.value)}/></label></div>
     <button className={styles.primary} disabled={!v||!Number.isInteger(qty)||qty<1||qty>99||lines.length>=100} onClick={()=>{
      if(!v)return
      update({...cart,lines:[...lines,{product:item.id,id:v.id,title:item.title,variant:v.title,price:v.price,coach:name.trim(),qty}]});coach('');count(1);success('')
     }}>Add to staff order</button></>}
   </section>
   <section><h2>Order summary · {lines.reduce((n,l)=>n+l.qty,0)} pcs</h2>
    {!lines.length&&<p>Choose a garment on the list to get started. Add a separate line for each coach.</p>}
    {lines.map((l,i)=>{
     const edit=(patch:Partial<Line>)=>update({...cart,lines:lines.map((x,j)=>i===j?{...x,...patch}:x)})
     return <article key={i}><strong>{l.title}</strong><p>{l.variant} · {usd(+l.price*l.qty)}</p>
      <div className={styles.row}><label>Coach<input maxLength={80} value={l.coach} onChange={e=>edit({coach:e.target.value})}/></label><label>Qty<input type="number" min={1} max={99} value={l.qty||''} onChange={e=>edit({qty:+e.target.value})}/></label>
      <button onClick={()=>update({...cart,lines:lines.filter((_,j)=>i!==j)})}>Remove</button></div></article>
    })}
    <label>Notes for review<textarea maxLength={500} value={cart.note} onChange={e=>update({...cart,note:e.target.value})}/></label>
    <h2>Subtotal {usd(lines.reduce((n,l)=>n+l.qty*+l.price,0))}</h2>
    <p>Before discounts, shipping and tax. Nothing is charged when you submit.</p>
    <button className={styles.primary} disabled={!lines.length||lines.some(l=>l.qty<1||l.qty>99||!Number.isInteger(l.qty))} onClick={submit}>{busy||pending?'Awaiting Shopify confirmation…':'Submit for discount review'}</button>
   </section></fieldset>}
  {!!history.length&&<section><h2>Recent submissions</h2>{history.map(h=><details key={h.id}><summary>{h.draft_name|| (h.status==='sending'?'Confirmation pending':'Submission failed')} · {new Date(h.created_at).toLocaleDateString()} · {h.lines.length} lines</summary>
   {h.lines.map((l,i)=><p key={i}>{l.qty} × {l.title} · {l.variant} · {l.coach||'Unassigned'}</p>)}{h.note}<p>Reference {h.id}</p></details>)}</section>}
 </div>
}
