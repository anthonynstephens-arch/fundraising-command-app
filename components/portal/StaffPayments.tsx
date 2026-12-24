'use client'
import {useState,useEffect} from 'react'
type Money={amount:string,currencyCode:string}
type Row={id:string,name:string,draft:string,shop:string,total:Money,due:Money,status:string,mode:string,changed:string|null}
const money=(v:Money)=>Number(v.amount).toLocaleString('en-US',{style:'currency',currency:v.currencyCode})
export default function StaffPayments({agency,store,overview=false}:{agency:string,store:string,overview?:boolean}){
 const url='/api/portal/staff-orders?'+new URLSearchParams({agency,store,payments:'yes'})
 const [data,set]=useState<{editor:boolean,list:Row[]}>()
 const [busy,lock]=useState(false)
 const [error,warn]=useState('')
 const [notice,say]=useState('')
 useEffect(()=>{
  let active=true
  async function refresh(){
   try{
    const r=await fetch(url,{cache:'no-store'})
    if(!r.ok)throw Error()
    const result=await r.json()
    if(active){set(result);warn('')}
   }catch{if(active){set(undefined);warn('Unable to check staff payments. Please reload.')}}
  }
  refresh()
  window.addEventListener('focus',refresh)
  return ()=>{active=false;window.removeEventListener('focus',refresh)}
 },[url,busy])
 async function change(row:Row,mode:string){
  if(mode==='submitted'&&!confirm('Confirm you submitted ACH for '+row.name+'? This does not initiate a transfer.'))return
  lock(true);say('')
  try{
   const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payments:'yes',agency,store,id:row.id,changed:row.changed,previous:row.status,mode})})
   if(!r.ok)throw Error()
   set(undefined)
   say(mode==='submitted'?'ACH submission recorded for '+row.name+'. Awaiting verification.':'Payment setting saved for '+row.name+'.')
  }catch{say('Unable to confirm the change. Check the current status before retrying.')}
  finally{lock(false)}
 }
 const rows=data?.list.filter(x=>!overview||x.status==='unpaid')||[]
 if(overview&&!rows.length&&!notice&&!error)return null
 return <section className="agency-card" style={{padding:18,marginBottom:16,...(overview?{background:'#fff5dc',color:'#422900',borderLeft:'5px solid #db8700'}:{})}}>
 <div role="status">{error||notice}</div>
 {overview?!!rows.length&&<><h2>Payment needed for {rows.length===1?'order':'orders'} {rows.map(x=>x.name).join(', ')}</h2><p>Please submit ACH payment, then confirm each order below.</p></>:<><h2>Staff payments</h2>
 {data&&<strong>{rows.filter(x=>x.status==='paid').length} paid · {rows.filter(x=>x.status==='unpaid').length} unpaid · {rows.filter(x=>x.status==='submitted').length} awaiting verification</strong>}<p>{data?.editor?'Manual changes apply only to this portal. Select Shopify to resume automatic updates.':'Sign in with your platform admin account to edit payment status.'}</p>{!rows.length&&!error&&(data?'No completed orders.':'Checking Shopify…')}</>}
 {rows.map(x=><div key={x.id} style={{display:'flex',gap:12,alignItems:'center',flexWrap:'wrap',padding:'12px 0',borderTop:'1px solid #0002'}}>
 <strong>{x.name}</strong>
 {data?.editor&&<label>Payment status <select style={{display:'inline-block',appearance:'auto',background:'#fff',color:'#15263b',border:'2px solid #59349b',padding:'9px',borderRadius:7,minWidth:175,fontSize:16}} aria-label={'Payment status for '+x.name} disabled={busy} value={x.mode} onChange={e=>change(x,e.target.value)}>
 <option value="auto">Shopify (automatic)</option><option value="unpaid">Unpaid</option><option value="paid">Paid</option>{x.mode==='submitted'&&<option disabled value="submitted">ACH submitted</option>}
 </select></label>}
 {overview?<><span>{money(Number(x.due.amount)>0?x.due:x.total)} due</span><button disabled={busy} style={{background:'#452783',color:'white',borderRadius:8,padding:'10px 16px',cursor:'pointer'}} onClick={()=>change(x,'submitted')}>I submitted ACH for {x.name}</button></>:<>
 <span>{x.draft} · {money(x.total)} · Shopify record only · {x.shop.toLowerCase().replaceAll('_',' ')}</span>
 <strong>{x.status==='submitted'?'ACH submitted · awaiting verification':x.status.replaceAll('_',' ')}</strong>
 
 </>}
 </div>)}
 </section>
}
