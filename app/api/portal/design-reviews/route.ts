import {revalidatePath} from 'next/cache'
import {syncCustomDesignOrder} from '@/lib/customer-design/order-sync'
import {shopifyGraphQL} from '@/lib/shopify/admin'
import {reconcileDesign} from '@/lib/customer-design/fulfillment'
import {NextResponse} from 'next/server'
import {authorizeCampaignManagement} from '@/lib/portal/authorize-campaign'

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const access = await authorizeCampaignManagement(query.get('campaignId') || '', query.get('organizationId') || '')
  if (!access.ok) return NextResponse.json({error:access.error}, {status:access.status})
  if(query.get('count')==='1'){
    const result=await access.db.from('customer_design_reviews').select('id',{count:'exact',head:true}).eq('campaign_id',access.campaign.id).eq('status','pending_review')
    if(result.error)return NextResponse.json({error:'Unable to load approvals.'},{status:500})
    return NextResponse.json({count:result.count||0},{headers:{'Cache-Control':'no-store'}})
  }
  const {data,error} = await access.db.from('customer_design_reviews')
    .select('id,order_name,hold_released,shopify_order_id,quantity,variant_id,designer_pricing,proof,status,revision,revision_note,updated_at')
    .eq('campaign_id', access.campaign.id)
    .in('status',['pending_review','revision_requested','approved'])
    .order('updated_at',{ascending:false})
  if (error) return NextResponse.json({error:'Unable to load design reviews.'},{status:500})
  const orderIds=[...new Set((data||[]).map(r=>r.shopify_order_id).filter(Boolean))]
  const customers=new Map<string,any>()
  let customerWarning=false
  for(let i=0;i<orderIds.length;i+=50){
    try{
      const orders=await shopifyGraphQL('query($ids:[ID!]!){nodes(ids:$ids){... on Order{id email phone shippingAddress{name address1 address2 city province zip country phone}}}}',{ids:orderIds.slice(i,i+50)})
      for(const order of orders.nodes||[])if(order)customers.set(order.id,{name:order.shippingAddress?.name||order.email||'Customer',email:order.email,phone:order.phone||order.shippingAddress?.phone,address:order.shippingAddress})
    }catch{customerWarning=true}
  }
  const reviews=(data||[]).map(row=>({...row,customer:customers.get(row.shopify_order_id)||row.proof.customer||null}))
  const scopes=await shopifyGraphQL('query{currentAppInstallation{accessScopes{handle}}}')
  const granted=new Set(scopes.currentAppInstallation.accessScopes.map((s:any)=>s.handle))
  const missingScopes=['write_draft_orders','write_merchant_managed_fulfillment_orders'].filter(s=>!granted.has(s))
  return NextResponse.json({reviews,missingScopes,customerWarning},{headers:{'Cache-Control':'no-store'}})
}

export async function PATCH(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return NextResponse.json({error:'Invalid request origin.'},{status:403})
  }
  const body = await request.json()
  const access = await authorizeCampaignManagement(body.campaignId,body.organizationId)
  if (!access.ok) return NextResponse.json({error:access.error},{status:access.status})
  if (body.action === 'approve') {
    const {data,error}=await access.db.from('customer_design_reviews').update({status:'approved',reviewed_by:access.actorId,updated_at:new Date().toISOString()})
      .eq('id',body.id).eq('campaign_id',access.campaign.id).eq('status','pending_review').eq('revision',body.revision).select('*').maybeSingle()
    if(error)return NextResponse.json({error:'Unable to save approval.'},{status:500})
    let row=data
    if(!row){
      const retry=await access.db.from('customer_design_reviews').select('*').eq('id',body.id).eq('campaign_id',access.campaign.id).eq('status','approved').eq('revision',body.revision).maybeSingle()
      row=retry.data
    }
    if(!row)return NextResponse.json({error:'Refresh to see the current proof.'},{status:409})
    try{if(!row.hold_released)await reconcileDesign(row)}
    catch{return NextResponse.json({error:'Approval saved. Retry release after Shopify finishes routing.'},{status:503})}
    return NextResponse.json({ok:true})
  }
  const note = typeof body.note === 'string' ? body.note.trim() : ''
  if (body.action !== 'request_revision' || !note || note.length > 2000 || !Number.isInteger(body.revision)) {
    return NextResponse.json({error:'Describe the changes needed for this proof.'},{status:400})
  }
  const {data,error} = await access.db.from('customer_design_reviews').update({
    status:'revision_requested',revision_note:note,reviewed_by:access.actorId,updated_at:new Date().toISOString()
  }).eq('id',body.id).eq('campaign_id',access.campaign.id).eq('status','pending_review')
    .eq('revision',body.revision).select('id').maybeSingle()
  if (error) return NextResponse.json({error:'Unable to request a revision.'},{status:500})
  if (!data) return NextResponse.json({error:'Refresh the queue to review the latest proof.'},{status:409})
  return NextResponse.json({ok:true})
}


export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return NextResponse.json({error:'Invalid request origin.'},{status:403})
 const query=new URL(request.url).searchParams
 const access=await authorizeCampaignManagement(query.get('campaignId')||'',query.get('organizationId')||'')
 if(!access.ok)return NextResponse.json({error:access.error},{status:access.status})
 const reviews=await access.db.from('customer_design_reviews').select('shopify_order_id,shopify_line_id').eq('campaign_id',access.campaign.id).not('shopify_order_id','is',null)
 if(reviews.error)return NextResponse.json({error:'Unable to load custom orders.'},{status:500})
 try{
  const existing=new Set<string>()
  const lines=(reviews.data||[]).map(r=>String(r.shopify_line_id||'').split('/').pop()).filter(Boolean)
  for(let offset=0;offset<lines.length;offset+=100){
   const items=await access.db.from('order_items').select('shopify_line_item_id').in('shopify_line_item_id',lines.slice(offset,offset+100))
   if(items.error)throw items.error
   for(const item of items.data||[])existing.add(item.shopify_line_item_id)
  }
  const ids=[...new Set((reviews.data||[]).filter(r=>!existing.has(String(r.shopify_line_id||'').split('/').pop()!)).map(r=>r.shopify_order_id))]
  for(const id of ids)await syncCustomDesignOrder(id!)
  if(ids.length)revalidatePath('/portal','layout')
  return NextResponse.json({synced:ids.length})
 }catch{return NextResponse.json({error:'Custom order sync needs another attempt. Refresh to retry.'},{status:503})}
}
