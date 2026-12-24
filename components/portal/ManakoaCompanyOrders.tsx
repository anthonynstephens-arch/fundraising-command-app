import type {CompanyOrder} from '@/lib/portal/manakoa-company-orders'
import {statusLabel} from '@/lib/orders/status'

const money=(value:number|string|null,currency='USD')=>value===null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency}).format(Number(value)||0)
const date=(value:string)=>value?new Date(value).toLocaleDateString('en-US',{timeZone:'America/Detroit'}):'—'

export default function ManakoaCompanyOrders({orders,admin=false}:{orders:CompanyOrder[];admin?:boolean}){
  return <section className={admin?'fc-card':'agency-card'} aria-label="Company orders">
    <header className={admin?'fc-card-head':undefined}><div><h2>Company orders</h2><p>Internal Play Manakoa purchases by Kyle Nishimoto. Excluded from advertising sales, campaign metrics and fundraising proceeds.</p></div><b>{orders.length} {orders.length===1?'order':'orders'}</b></header>
    {orders.length?<div className={admin?'fc-table-scroll':'agency-table-wrap'}>
      <table className={admin?'fc-table':'agency-table'}>
        <thead><tr><th>ORDER</th><th>DATE</th><th>UNITS</th><th>ORIGINAL TOTAL</th><th>CURRENT TOTAL</th><th>PAYMENT</th><th>FULFILLMENT</th></tr></thead>
        <tbody>{orders.map(order=><tr key={order.shopify_order_id}>
          <td><details><summary style={{cursor:'pointer',fontWeight:700}}>{order.order_number}</summary>
            <div style={{minWidth:240,maxWidth:420,whiteSpace:'normal',padding:'8px 0'}}>
              {order.line_items.map((line,index)=><div key={line.id||index} style={{padding:'6px 0',borderBottom:'1px solid rgba(127,127,127,.22)'}}><b>{line.title}</b>{line.variant&&<div>{line.variant}</div>}<div>{line.current_quantity} × {money(line.unit_price,order.currency)}{line.quantity!==line.current_quantity?' (originally '+line.quantity+')':''}</div></div>)}
            </div></details></td>
          <td>{date(order.placed_at)}</td><td>{order.line_items.reduce((sum,line)=>sum+Number(line.current_quantity||0),0)}</td>
          <td>{money(order.original_total,order.currency)}</td><td><b>{money(order.current_total,order.currency)}</b></td>
          <td><span className={admin?'fc-pill':'agency-pill'}>{order.financial_status==='submitted'?'ACH submitted · awaiting review':order.financial_status==='unpaid'?<b style={{color:'#b31528'}}>Unpaid</b>:statusLabel(order.financial_status)}</span></td>
          <td><span className={admin?'fc-pill':'agency-pill'}>{statusLabel(order.fulfillment_status)}</span></td>
        </tr>)}</tbody>
      </table>
    </div>:<div className={admin?'fc-empty':'agency-empty'}>No company purchases recorded yet.</div>}
  </section>
}
