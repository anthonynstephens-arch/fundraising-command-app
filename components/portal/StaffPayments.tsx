'use client'
import {useRouter} from 'next/navigation'
import {useState,useEffect} from 'react'
type Money={amount:string,currencyCode:string}
type Row={id:string,name:string,draft:string,shop:string,total:Money,due:Money,status:string,mode:string,changed:string|null}
const money=(v:Money)=>Number(v.amount).toLocaleString('en-US',{style:'currency',currency:v.currencyCode})
export default function StaffPayments({agency,store,overview=false}:{agency:string,store:string,overview?:boolean}){
 const router=useRouter()
 const scope=overview?'overview':'staff'
 const url='/api/portal/staff-orders?'+new URLSearchParams({agency,store,scope,payments:'yes'})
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
 const rows=data?.list||[]
 const pending=rows.filter(x=>x.status==='unpaid')
 const submitted=rows.filter(x=>x.status==='submitted')
 const names=pending.map(x=>x.name).sort().join(', ')
 const total=money({amount:String(pending.reduce((sum,x)=>sum+Math.round(Number(Number(x.due.amount)>0?x.due.amount:x.total.amount)*100),0)/100),currencyCode:pending[0]?.total.currencyCode||'USD'})
 async function change(row:Row|null,mode:string){
  lock(true);say('')
  try{
   const snapshot=pending.map(x=>[x.id,x.changed,x.name,x.due.amount,x.total.amount,x.total.currencyCode])
   const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payments:'yes',agency,store,scope,id:row?.id,changed:row?.changed,previous:row?.status,mode,snapshot})})
   if(!r.ok)throw Error()
   set(undefined)
   router.refresh()
   say(row?'Payment setting saved for '+row.name+'.':'ACH submission recorded. Awaiting review.')
  }catch{say('Unable to save. Review the refreshed balance and try again.')}
  finally{lock(false)}
 }
 const dropdown=(x:Row)=><>{data?.editor&&<label>Payment status <select style={{display:'inline-block',appearance:'auto',background:'#fff',color:'#15263b',border:'2px solid #59349b',padding:'9px',borderRadius:7,minWidth:175,fontSize:16}} aria-label={'Payment status for '+x.name} disabled={busy} value={x.mode} onChange={e=>change(x,e.target.value)}>
 <option value="auto">Shopify (automatic)</option><option value="unpaid">Unpaid</option><option value="paid">Paid</option>{x.mode==='submitted'&&<option disabled value="submitted">ACH submitted</option>}
 </select></label>}</>
 if(overview)return <>
 <style>{`@keyframes mkPayPulse{0%,100%{box-shadow:0 0 0 0 #cd14275c}60%{box-shadow:0 0 0 9px #cd142700}}@media(prefers-reduced-motion:no-preference){.mkPayAlert{animation:mkPayPulse 2s ease-in-out infinite}}`}</style>
 {(error||notice)&&<p role="status">{error||notice}</p>}
 {!!pending.length&&<section className="mkPayAlert" style={{background:'#b01127',color:'white',padding:22,borderRadius:16,marginBottom:22}}>
 <h2 style={{color:'white',margin:0}}>Payment of {total} needed for {pending.length===1?'order':'orders'} {names}</h2>
 <p style={{color:'white'}}>Please submit ACH payment, then acknowledge it below.</p>
 <button type="button" disabled={busy} style={{background:'white',color:'#920e20',fontWeight:750,padding:'12px 18px',borderRadius:9,border:0,cursor:'pointer'}} onClick={()=>change(null,'ack')}>I submitted the ACH payment</button>
 </section>}
 {!!submitted.length&&<section className="agency-card" style={{padding:18,marginBottom:18}}>
 <strong>ACH submitted · awaiting review</strong>
 {submitted.map(x=><div key={x.id}>{x.name} · {money(x.total)} {dropdown(x)}</div>)}
 </section>}
 </>
 return <section><h2>Staff payments</h2><div role="status">{error||notice}</div>
 {!rows.length&&!error&&(data?'No completed orders.':'Checking Shopify…')}
 {rows.map(x=><div key={x.id} style={{display:'flex',alignItems:'center',gap:14,flexWrap:'wrap',padding:'14px 0',borderTop:'1px solid #dae1ec'}}>
 <strong>{x.name} · {money(x.total)}</strong>
 <span>{x.draft}</span>
 <b style={{color:x.status==='unpaid'?'#b01127':'inherit'}}>{x.status==='submitted'?'ACH submitted · awaiting review':x.status.replaceAll('_',' ')}</b>
 {dropdown(x)}
 </div>)}
 </section>
}
