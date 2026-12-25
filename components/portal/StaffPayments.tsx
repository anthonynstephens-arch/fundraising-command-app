'use client'
import {useRouter} from 'next/navigation'
import {useState,useEffect} from 'react'
type Money={amount:string,currencyCode:string}
type Row={shopId:string;id:string,name:string,draft:string,shop:string,total:Money,due:Money,status:string,mode:string,changed:string|null}
const money=(v:Money)=>Number(v.amount).toLocaleString('en-US',{style:'currency',currency:v.currencyCode})
export default function StaffPayments({agency,store,overview=false,company}:{company?:(control:(id:string)=>React.ReactNode,isUnpaid:(id:string,fallback:boolean)=>boolean)=>React.ReactNode;agency:string,store:string,overview?:boolean}){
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
  if(busy)return
  refresh()
  const timer=window.setInterval(refresh,60000)
  window.addEventListener('focus',refresh)
  return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',refresh)}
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
 if(company)return <>
 <div role="status">{error||notice}</div>
 {company(id=>{
   const row=rows.find(x=>x.shopId===String(id))
   return row&&data?.editor?<div>{dropdown(row)}</div>:null
 },(id,fallback)=>data?rows.some(x=>x.shopId===String(id)&&x.status==='unpaid'):fallback)}
 </>
 if(overview)return <>
 <style>{`
 .overview-card.mkPayAlert{--accent:#914459;--tint:#fff3f5;margin-bottom:20px;gap:12px}
 .overview-card.mkPayAlert:hover{transform:none}
 .mkPayAlert .overview-card-top{justify-content:flex-start;gap:10px}
 .mkPayAlert .overview-card-top i{width:9px;height:9px;border-radius:50%;background:#c76276}
 @keyframes mkPayPulse{
  0%,100%{border-color:#ecd6db;box-shadow:0 5px 18px #15354c05}
  50%{border-color:#ce8191;box-shadow:0 0 0 4px #cc61721a,0 5px 20px #bd546426,inset 0 0 28px #dc71820d}
 }
 @media(prefers-reduced-motion:no-preference){.overview-card.mkPayAlert{animation:mkPayPulse 1.05s ease-in-out infinite}}
 .mkPayAlert .overview-card-bottom{align-items:center;flex-wrap:wrap;font-size:14px}
 .mkPayAlert button{background:white;color:#853a50;font:inherit;font-weight:700;padding:10px 16px;border:1px solid #dfb7c1;border-radius:11px;cursor:pointer}
 .mkPayAlert button:hover{background:#fff3f5}
 `}</style>
 {(error||notice)&&<p role="status">{error||notice}</p>}
 {!!pending.length&&<section className="overview-card mkPayAlert" aria-label="ACH payment needed">
 <div className="overview-card-top"><i aria-hidden="true"/><span>Payment needed for {pending.length===1?'order':'orders'} {names}</span></div>
 <strong>{total}</strong>
 <div className="overview-card-bottom"><span>Please submit ACH payment, then confirm here.</span>
 <button type="button" disabled={busy} onClick={()=>change(null,'ack')}>I submitted the ACH payment</button></div>
 </section>}
 {!!submitted.length&&<section className="agency-card" style={{padding:18,marginBottom:18}}>
 <strong>ACH submitted · awaiting review</strong>
 {submitted.map(x=><div key={x.id}>{x.name} · {money(Number(x.due.amount)>0?x.due:x.total)} {x.changed&&new Date(x.changed).toLocaleString('en-US',{timeZone:'America/Detroit'})} ET {dropdown(x)}</div>)}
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

