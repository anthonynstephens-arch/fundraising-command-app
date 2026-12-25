import 'server-only'
export type CompanyOrder = {
  shopify_order_id:string;order_number:string;placed_at:string;currency:string;
  original_total:number|string;current_total:number|string|null;
  financial_status:string;fulfillment_status:string;
  line_items:{id:string;title:string;variant?:string|null;sku?:string|null;quantity:number;current_quantity:number;unit_price:number|string}[]
}
export async function loadManakoaCompanyOrders(db:any,organizationId:string):Promise<CompanyOrder[]> {
  const rows=new Map<string,CompanyOrder>()
  for(let offset=0;;offset+=500){
    const {data,error}=await db.from('manakoa_company_orders')
      .select('shopify_order_id,order_number,placed_at,currency,original_total,current_total,financial_status,fulfillment_status,line_items,payment_mode')
      .eq('organization_id',organizationId).order('shopify_order_id').range(offset,offset+499)
    if(error)throw error
    for(const row of data||[])rows.set(String(row.shopify_order_id),{...row,financial_status:row.payment_mode!=='auto'&&!['voided','refunded'].includes(row.financial_status)?row.payment_mode:row.financial_status})
    if((data||[]).length<500)break
  }
  // Support historical Shopify imports that predate receipt of an order webhook.
  for(let offset=0;;offset+=500){
    const {data,error}=await db.from('orders')
      .select('shopify_order_id,shopify_order_number,placed_at,currency,total,status,fulfillment_status,order_items(id,title,variant_title,sku,quantity,unit_price)')
      .eq('organization_id',organizationId).eq('is_company_order',true).order('id').range(offset,offset+499)
    if(error)throw error
    for(const order of data||[]){
      const key=String(order.shopify_order_id)
      if(rows.has(key))continue
      rows.set(key,{shopify_order_id:key,order_number:order.shopify_order_number||key,
        placed_at:order.placed_at||'',currency:order.currency||'USD',original_total:order.total,current_total:null,
        financial_status:order.status,fulfillment_status:order.fulfillment_status,
        line_items:(order.order_items||[]).map((line:any)=>({...line,variant:line.variant_title,current_quantity:line.quantity}))})
    }
    if((data||[]).length<500)break
  }
  const overrides=await db.from('manakoa_staff_orders').select('shop_order,payment_mode,campaigns!inner(organization_id)').eq('campaigns.organization_id',organizationId).neq('payment_mode','auto')
  if(overrides.error)throw overrides.error
  for(const item of overrides.data||[]){
    const order=rows.get(String(item.shop_order))
    if(order&&!['refunded','voided'].includes(order.financial_status))order.financial_status=item.payment_mode
  }
  return [...rows.values()].sort((a,b)=>String(b.placed_at).localeCompare(String(a.placed_at)))
}
