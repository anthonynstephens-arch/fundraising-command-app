import {syncCustomDesignOrder} from './order-sync'
import {createAdminClient} from '@/lib/supabase/admin'
import {shopifyGraphQL} from '@/lib/shopify/admin'

const holdsQuery=`query($id:ID!){order(id:$id){cancelledAt displayFinancialStatus fulfillmentOrders(first:100){nodes{id status fulfillmentHolds{id handle heldByRequestingApp} lineItems(first:100){nodes{id remainingQuantity lineItem{id}}}}}}}`
function check(result:any){
  if(result.userErrors?.length)throw Error(result.userErrors.map((e:any)=>e.message).join(' '))
}
export async function reconcileDesign(row:any){
  const db=createAdminClient()
  if(!row.draft_order_id)return
  const result=await shopifyGraphQL(`query($id:ID!){draftOrder(id:$id){order{id name email phone shippingAddress{name city province} cancelledAt displayFinancialStatus lineItems(first:10){nodes{id variant{id} customAttributes{key value}}}}}}`,{id:row.draft_order_id})
  const order=result.draftOrder?.order
  if(!order||order.cancelledAt||order.displayFinancialStatus!=='PAID'){
    if(row.status==='approved')throw Error('Order is no longer eligible for production.')
    return
  }
  const print=row.variant_id==='print:'+row.id
  const line=order.lineItems.nodes.find((l:any)=>
    (print?!l.variant:l.variant?.id===row.variant_id)&&
    l.customAttributes.some((p:any)=>p.key==='_fc_design'&&p.value===row.id))
  if(!line)throw Error('Paid design line could not be verified.')
  const data=await shopifyGraphQL(holdsQuery,{id:order.id})
  const targets=data.order.fulfillmentOrders.nodes.filter((fo:any)=>fo.lineItems.nodes.some((i:any)=>i.lineItem.id===line.id&&i.remainingQuantity>0))
  if(!targets.length)throw Error('Waiting for Shopify fulfillment routing.')
  const handle='design-'+row.id
  for(const fo of targets){
    const own=fo.fulfillmentHolds.find((h:any)=>h.heldByRequestingApp&&h.handle===handle)
    if(row.status==='approved'){
      if(own){
        const r=await shopifyGraphQL(`mutation($id:ID!,$holds:[ID!]!){fulfillmentOrderReleaseHold(id:$id,holdIds:$holds){userErrors{message}}}`,{id:fo.id,holds:[own.id]})
        check(r.fulfillmentOrderReleaseHold)
      }
    }else if(!own){
      const input:any={reason:'OTHER',reasonNotes:'Paid custom item awaiting design approval',handle}
      const pending=fo.lineItems.nodes.filter((i:any)=>i.remainingQuantity>0)
      if(pending.some((i:any)=>i.lineItem.id!==line.id))input.fulfillmentOrderLineItems=pending.filter((i:any)=>i.lineItem.id===line.id).map((i:any)=>({id:i.id,quantity:i.remainingQuantity}))
      const r=await shopifyGraphQL(`mutation($id:ID!,$hold:FulfillmentOrderHoldInput!){fulfillmentOrderHold(id:$id,fulfillmentHold:$hold){userErrors{message}}}`,{id:fo.id,hold:input})
      check(r.fulfillmentOrderHold)
    }
  }
  await syncCustomDesignOrder(order.id)
  if(row.status==='awaiting_payment'){
    const {error}=await db.from('customer_design_reviews').update({status:'pending_review',proof:{...row.proof,customer:{name:order.shippingAddress?.name||order.email||'Customer',email:order.email,phone:order.phone,address:order.shippingAddress}},shopify_order_id:order.id,shopify_line_id:line.id,order_name:order.name,updated_at:new Date().toISOString()}).eq('id',row.id).eq('status','awaiting_payment')
    if(error)throw error
  }else if(row.status==='approved'){
    const {error}=await db.from('customer_design_reviews').update({hold_released:true}).eq('id',row.id).eq('status','approved')
    if(error)throw error
  }
}
export async function processDesignOrder(payload:any){
  if(payload.financial_status!=='paid'||payload.cancelled_at)return
  const ids=(payload.line_items||[]).flatMap((l:any)=>(l.properties||[]).filter((p:any)=>p.name==='_fc_design'&&/^[0-9a-f-]{36}$/i.test(p.value)).map((p:any)=>p.value))
  if(!ids.length)return
  const {data,error}=await createAdminClient().from('customer_design_reviews').select('*').in('id',ids).eq('status','awaiting_payment')
  if(error)throw error
  for(const row of data||[])await reconcileDesign(row)
}

// Webhooks normally apply the hold. Revisit abandoned or delayed checkouts fairly
// so routing delays or a missed delivery do not drop a paid order from review.
export async function retryDesignOrders(){
  const db=createAdminClient()
  const {data,error}=await db.from('customer_design_reviews').select('*')
    .not('draft_order_id','is',null).eq('hold_released',false).in('status',['awaiting_payment','approved'])
    .order('last_checked_at',{ascending:true,nullsFirst:true}).limit(40)
  if(error)throw error
  for(const row of data||[]){
    await db.from('customer_design_reviews').update({last_checked_at:new Date().toISOString()}).eq('id',row.id)
    try{await reconcileDesign(row)}catch(error){console.error('Custom order reconciliation deferred',row.id,error)}
  }
}
