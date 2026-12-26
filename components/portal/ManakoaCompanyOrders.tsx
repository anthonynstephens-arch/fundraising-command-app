'use client'
import {useEffect,useState} from 'react'
import StaffPayments from './StaffPayments'
import type {CompanyOrder} from '@/lib/portal/manakoa-company-orders'
import {statusLabel} from '@/lib/orders/status'

const tableMoney=(value:number|string|null,currency='USD')=>value===null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency}).format(Number(value)||0)
const date=(value:string)=>value?new Date(value).toLocaleDateString('en-US',{timeZone:'America/Detroit'}):'—'

const scope={agency:'318fccfa-17c8-49f5-aeba-7c164445414f',store:'80dc3cc3-23ef-4068-b520-9baf69a29798',companyAccounts:'yes'}
const endpoint='/api/portal/staff-orders'
function Account({order,initial}:{order:CompanyOrder,initial:string}){
 const [value,setValue]=useState(initial)
 const [status,setStatus]=useState('')
 async function save(account:string){
   setStatus('Saving…')
   try{
     const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...scope,id:String(order.shopify_order_id),account})})
     if(!res.ok||(await res.json()).account!==account)throw Error()
     setValue(account)
     setStatus('Saved')
   }catch{setStatus('Save failed. Reload to check.')}
 }
 return <><select aria-label={'Account for '+order.order_number} style={{minWidth:142,padding:'7px 9px',borderRadius:7,border:'1px solid #9caaba',background:'white',color:'#162840'}} value={value} disabled={status==='Saving…'} onChange={e=>save(e.target.value)}>
 <option value="">Unassigned</option><option>Flag Football</option><option>Volleyball</option><option>Admin</option>
 </select><small role="status" style={{display:'block'}}>{status}</small></>
}

function CompanyTable({orders,admin=false,control,isUnpaid}:{orders:CompanyOrder[];admin?:boolean;control:(id:string)=>React.ReactNode;isUnpaid:(id:string,fallback:boolean)=>boolean}){
  const [accounts,setAccounts]=useState<Record<string,string>>()
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    let active=true
    fetch(endpoint+'?'+new URLSearchParams(scope),{cache:'no-store'}).then(async r=>{
      if(!r.ok)throw Error()
      const data=await r.json()
      if(active)setAccounts(Object.fromEntries(data.accounts.map((row:{shopify_order_id:string,account:string})=>[row.shopify_order_id,row.account])))
    }).catch(()=>{if(active)setFailed(true)})
    return ()=>{active=false}
  },[])
  return <section className={admin?'fc-card':'agency-card'} aria-label="Company orders">
    <style>{`
      table tbody tr.mk-company-unpaid > td { background-color:#fff0f0 }
      @keyframes mkCompanyDue {
        0%,100% { background-color:#fff4f4 }
        50% { background-color:#ffdddd }
      }
      @media (prefers-reduced-motion:no-preference) {
        table tbody tr.mk-company-unpaid > td { animation:mkCompanyDue 2.6s ease-in-out infinite }
      }
    `}</style>
    <header className={admin?'fc-card-head':undefined}><div><h2>Company orders</h2><p>Internal Play Manakoa purchases by Kyle Nishimoto. Excluded from advertising sales, campaign metrics and fundraising proceeds.</p></div><b>{orders.length} {orders.length===1?'order':'orders'}</b></header>
    {orders.length?<div className={admin?'fc-table-scroll':'agency-table-wrap'}>
      <table className={admin?'fc-table':'agency-table'}>
        <thead><tr><th>ORDER</th><th>ACCOUNT</th><th>DATE</th><th>UNITS</th><th>ORIGINAL TOTAL</th><th>CURRENT TOTAL</th><th>PAYMENT</th><th>FULFILLMENT</th></tr></thead>
        <tbody>{orders.map(order=><tr key={order.shopify_order_id} className={isUnpaid(order.shopify_order_id,order.financial_status==='unpaid')?'mk-company-unpaid':undefined}>
          <td><details><summary style={{cursor:'pointer',fontWeight:700}}>{order.order_number}</summary>
            <div style={{minWidth:240,maxWidth:420,whiteSpace:'normal',padding:'8px 0'}}>
              {order.line_items.map((line,index)=><div key={line.id||index} style={{padding:'6px 0',borderBottom:'1px solid rgba(127,127,127,.22)'}}><b>{line.title}</b>{line.variant&&<div>{line.variant}</div>}<div>{line.current_quantity} × {tableMoney(line.unit_price,order.currency)}{line.quantity!==line.current_quantity?' (originally '+line.quantity+')':''}</div></div>)}
            </div></details></td>
          <td>{accounts?<Account order={order} initial={accounts[order.shopify_order_id]||''}/>:failed?'Unavailable · reload':'Loading…'}</td>
          <td>{date(order.placed_at)}</td><td>{order.line_items.reduce((sum,line)=>sum+Number(line.current_quantity||0),0)}</td>
          <td>{tableMoney(order.original_total,order.currency)}</td><td><b>{tableMoney(order.current_total,order.currency)}</b></td>
          <td><span className={admin?'fc-pill':'agency-pill'}>{order.financial_status==='submitted'?'ACH submitted · awaiting review':order.financial_status==='unpaid'?<b style={{color:'#b31528'}}>Unpaid</b>:statusLabel(order.financial_status)}</span>{control(order.shopify_order_id)}</td>
          <td><span className={admin?'fc-pill':'agency-pill'}>{statusLabel(order.fulfillment_status)}</span></td>
        </tr>)}</tbody>
      </table>
    </div>:<div className={admin?'fc-empty':'agency-empty'}>No company purchases recorded yet.</div>}
  </section>
}

export default function ManakoaCompanyOrders(props:{orders:CompanyOrder[],admin?:boolean}){return <StaffPayments agency='318fccfa-17c8-49f5-aeba-7c164445414f' store='80dc3cc3-23ef-4068-b520-9baf69a29798' overview company={(control,isUnpaid)=><CompanyTable {...props} control={control} isUnpaid={isUnpaid}/>}/>}