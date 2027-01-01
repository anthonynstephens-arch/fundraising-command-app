import {PLAYER_BACK_FEE_ID,PLAYER_BACK_CENTS} from '@/lib/manakoa/back-print'
import { isManakoaCompanyBuyer } from '@/lib/shopify/manakoa-company-buyer'
import { resolveOrderCampaign } from '@/lib/shopify/resolve-order-campaign'
import { designContribution } from '@/lib/customer-design/pricing'
import { designerOrderEligible } from '@/lib/designer-tracking'
import { fulfillmentStatus, paymentStatus } from '@/lib/orders/status'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  shopifyGraphQL,
  stripShopifyGid,
  toShopifyGid,
} from '@/lib/shopify/admin'

function money(value: any) {
  const number = Number(value || 0)
  return Number.isFinite(number) ? number : 0
}

const DMD_ORGANIZATION_ID = '4eaaf553-8adf-478c-8118-5ddb9795326c'

function excludeFromFundraising(
  organizationId: string,
  firstName: unknown,
  lastName: unknown
) {
  if (organizationId !== DMD_ORGANIZATION_ID) return false
  const normalized = `${String(firstName || '').trim()} ${String(lastName || '').trim()}`
    .replace(/\s+/g, ' ')
    .toLowerCase()
  return normalized === 'allison armfield'
}

async function findCampaignProducts(
  productId: any,
  variantId: any
) {
  const supabase = createAdminClient()

  const productNumeric = stripShopifyGid(productId)
  const variantNumeric = stripShopifyGid(variantId)

  const productGid = toShopifyGid(
    'Product',
    productNumeric
  )

  const variantGid = toShopifyGid(
    'ProductVariant',
    variantNumeric
  )

  if (variantNumeric) {
    const { data: variantMatches, error: variantError } = await supabase
      .from('campaign_products')
      .select(`
        id,
        campaign_id,
        contribution_type,
        contribution_value,
        shopify_product_id,
        shopify_variant_id
      `)
      .in('shopify_variant_id', [
        variantNumeric,
        variantGid,
      ])
      .eq('is_active', true)
      .order('id')

    if (variantError) throw variantError
    if (variantMatches?.length) return variantMatches
  }

  if (productNumeric) {
    const { data: productMatches, error: productError } = await supabase
      .from('campaign_products')
      .select(`
        id,
        campaign_id,
        contribution_type,
        contribution_value,
        shopify_product_id,
        shopify_variant_id
      `)
      .in('shopify_product_id', [
        productNumeric,
        productGid,
      ])
      .is('shopify_variant_id', null)
      .eq('is_active', true)
      .order('id')

    if (productError) throw productError
    if (productMatches?.length) return productMatches
  }

  return []
}

function calculateContribution(
  campaignProduct: any,
  quantity: number,
  unitPrice: number
) {
  if (!campaignProduct) return 0

  const value = money(
    campaignProduct.contribution_value
  )

  if (
    campaignProduct.contribution_type ===
    'percentage'
  ) {
    return Number(
      (
        unitPrice *
        quantity *
        (value / 100)
      ).toFixed(2)
    )
  }

  return Number(
    (value * quantity).toFixed(2)
  )
}

export async function importShopifyOrder(
  payload: any,
  shopDomain: string
) {
  const attributes=payload.note_attributes||payload.customAttributes||[]
  if(attributes.some((a:any)=>(a.name||a.key)==='fundraiser_private_store'&&a.value==='dmd')
    &&attributes.some((a:any)=>(a.name||a.key)==='fundraiser_organization_id'&&a.value===DMD_ORGANIZATION_ID)){
    return {skipped:true,reason:'DMD private base-price purchase',campaignId:null,lineItemCount:0}
  }
  const supabase = createAdminClient()

  if(payload.id){
    const staffId=stripShopifyGid(payload.id)||String(payload.id)
    const {data:staff,error:staffError}=await supabase.from('manakoa_staff_orders').select('id').eq('shop_order',staffId).maybeSingle()
    if(staffError)throw staffError
    if(staff||String(payload.tags||'').split(',').some(tag=>tag.trim()==='Manakoa Staff'))
      return {skipped:true,reason:'Manakoa staff order',shopifyOrderId:staffId,campaignId:null,lineItemCount:(payload.line_items||payload.lineItems||[]).length}
  }
  // Verified company orders are captured by the signed webhook event trigger.
  // Only bypass campaign attribution once the durable company ledger row exists.
  if(isManakoaCompanyBuyer(payload)){
    const companyOrderId=stripShopifyGid(payload.id)||String(payload.id)
    const {data:companyOrder,error:companyError}=await supabase.from('manakoa_company_orders')
      .select('shopify_order_id').eq('shopify_order_id',companyOrderId).maybeSingle()
    if(companyError)throw companyError
    if(companyOrder)return {skipped:true,reason:'Manakoa company purchase',shopifyOrderId:companyOrderId,campaignId:null,lineItemCount:(payload.line_items||payload.lineItems||[]).length}
  }

  const { data: store } = await supabase
    .from('shopify_stores')
    .select('id,organization_id')
    .eq('admin_domain', shopDomain)
    .eq('is_active', true)
    .maybeSingle()

  if (!store) {
    throw new Error(
      `No active Shopify store mapped to ${shopDomain}`
    )
  }

  const lineItems =
    payload.line_items ||
    payload.lineItems ||
    []

  const mappedLines = []
  const seenDesigns = new Set<string>()

  for (const line of lineItems) {
    const productId =
      line.product_id ??
      line.productId ??
      stripShopifyGid(line.product?.id)

    const variantId =
      line.variant_id ??
      line.variantId ??
      stripShopifyGid(line.variant?.id)

    const properties=line.properties||line.customAttributes||[]
    const reviewId=properties.find((p:any)=>(p.name||p.key)==='_fc_design')?.value
    let designCampaignId:string|null=null
    let credit:ReturnType<typeof designContribution>=null
    if(reviewId){
      if(seenDesigns.has(reviewId))throw Error('Duplicate custom design line.')
      seenDesigns.add(reviewId)
      const {data:review,error}=await supabase.from('customer_design_reviews').select('campaign_id,variant_id,shopify_order_id,shopify_line_id,draft_order_id,designer_pricing,quantity').eq('id',reviewId).maybeSingle()
      if(error)throw error
      // Custom print lines have no Shopify variant. Their review-specific
      // identifier must agree with the private attribute and verified order.
      const print=review?.variant_id==='print:'+reviewId
      if(!review||(print?Boolean(variantId||productId):stripShopifyGid(review.variant_id)!==stripShopifyGid(variantId)))
        throw Error('Custom design order could not be verified.')
      const orderId=toShopifyGid('Order',stripShopifyGid(payload.id))
      if(review.shopify_order_id){
        if(review.shopify_order_id!==orderId||(review.shopify_line_id&&stripShopifyGid(review.shopify_line_id)!==stripShopifyGid(line.id)))throw Error('Custom design belongs to a different order.')
      }else{
        const verified=await shopifyGraphQL('query($id:ID!){draftOrder(id:$id){order{id}}}',{id:review.draft_order_id})
        if(verified.draftOrder?.order?.id!==orderId)throw Error('Custom design checkout could not be verified.')
      }
      designCampaignId=review.campaign_id
      credit=designContribution(review.designer_pricing,Number(line.quantity),review.quantity)
    }
    const campaignProducts=reviewId?[]:await findCampaignProducts(productId,variantId)

    const quantity = Number(
      line.quantity || 0
    )

    const unitPrice = money(
      line.price ??
        line.originalUnitPriceSet?.shopMoney
          ?.amount ??
        line.originalUnitPrice
    )

    mappedLines.push({
      line,
      productId,
      variantId,
      campaignProducts,
      designCampaignId,
      credit,
      quantity,
      unitPrice,
    })
  }

  const shopifyOrderId = stripShopifyGid(payload.id) || String(payload.id)
  // A checkout can share catalog variants across campaigns. Read every match
  // before deciding attribution; never use whichever row the database returns first.
  const {data: priorOrder,error: priorError} = await supabase.from('orders')
    .select('campaign_id,organization_id').eq('shopify_order_id',shopifyOrderId).maybeSingle()
  if(priorError)throw priorError
  const checkoutCampaignId=attributes.find((a:any)=>(a.name||a.key)==='fundraiser_campaign_id')?.value
  const checkoutOrganizationId=attributes.find((a:any)=>(a.name||a.key)==='fundraiser_organization_id')?.value
  const campaignId=resolveOrderCampaign(
    mappedLines.map(item=>item.designCampaignId?[item.designCampaignId]:item.campaignProducts.map((p:any)=>p.campaign_id)),
    checkoutCampaignId && checkoutOrganizationId ? String(checkoutCampaignId) : null,
    priorOrder?.campaign_id || null
  )
  if (!campaignId) {
    return {
      skipped: true,
      reason: 'No fundraiser campaign products found in order',
      shopifyOrderId,
      campaignId: null,
      lineItemCount: mappedLines.length,
    }
  }
  const resolvedLines=mappedLines.map(item=>({
    ...item,
    campaignProduct:item.campaignProducts.find((p:any)=>p.campaign_id===campaignId)||null,
  }))

  const { data: campaign, error: campaignError } =
    await supabase
      .from('campaigns')
      .select('organization_id,campaign_type,status,starts_at')
      .eq('id', campaignId)
      .single()

  if (campaignError || !campaign) {
    throw campaignError || new Error(
      `Campaign ${campaignId} was not found`
    )
  }

  // Cart attributes may be edited; they are only an attribution hint and must
  // agree with the actual catalog assignments and the campaign's organization.
  if(checkoutCampaignId===campaignId && checkoutOrganizationId &&
      String(checkoutOrganizationId)!==campaign.organization_id)
    throw Error('Checkout campaign organization does not match.')
  if(priorOrder && (priorOrder.campaign_id && priorOrder.campaign_id!==campaignId ||
     priorOrder.organization_id!==campaign.organization_id))
    throw Error('Existing order campaign attribution conflict; administrator review required.')

  // Designer commissions begin on activation, never on historical orders.
  if (!designerOrderEligible(campaign, payload.created_at || payload.createdAt)) {
    return { skipped: true, reason: 'Designer tracking has not started for this order', campaignId, lineItemCount: mappedLines.length };
  }

  const orderNumber =
    payload.name ||
    payload.order_number ||
    payload.orderNumber ||
    shopifyOrderId

  const firstName =
    payload.shipping_address?.first_name ||
    payload.shippingAddress?.firstName ||
    payload.billing_address?.first_name ||
    payload.billingAddress?.firstName ||
    payload.customer?.first_name ||
    payload.customer?.firstName ||
    null

  const lastName =
    payload.shipping_address?.last_name ||
    payload.shippingAddress?.lastName ||
    payload.billing_address?.last_name ||
    payload.billingAddress?.lastName ||
    payload.customer?.last_name ||
    payload.customer?.lastName ||
    null

  const excludeFundraising = excludeFromFundraising(
    campaign.organization_id,
    firstName,
    lastName
  )

  const address =
    payload.shipping_address ||
    payload.shippingAddress ||
    payload.billing_address ||
    payload.billingAddress ||
    {}

  const field = (snake: string, camel: string) =>
    address?.[snake] ?? address?.[camel] ?? null

  const orderRecord = {
    organization_id:
      campaign.organization_id,
    campaign_id: campaignId,
    shopify_order_id:
      shopifyOrderId,
    shopify_order_number:
      String(orderNumber),
    customer_email:
      payload.email ||
      payload.customer?.email ||
      payload.customer?.defaultEmailAddress?.emailAddress ||
      null,
    customer_first_name:
      firstName,
    customer_last_name:
      lastName,
    customer_last_initial:
      lastName
        ? `${String(lastName).trim().charAt(0).toUpperCase()}.`
        : null,
    customer_phone:
      payload.phone || field('phone', 'phone'),
    shipping_first_name: field('first_name', 'firstName'),
    shipping_last_name: field('last_name', 'lastName'),
    shipping_company: field('company', 'company'),
    shipping_address1: field('address1', 'address1'),
    shipping_address2: field('address2', 'address2'),
    shipping_city: field('city', 'city'),
    shipping_province:
      field('province', 'province') ||
      field('province_code', 'provinceCode'),
    shipping_postal_code: field('zip', 'zip'),
    shipping_country:
      field('country', 'country') ||
      field('country_code', 'countryCodeV2'),
    currency:
      payload.currency ||
      payload.currencyCode ||
      'USD',
    subtotal: money(
      payload.subtotal_price ??
        payload.current_subtotal_price ??
        payload.subtotalPriceSet
          ?.shopMoney?.amount
    ),
    total: money(
      payload.total_price ??
        payload.current_total_price ??
        payload.totalPriceSet
          ?.shopMoney?.amount
    ),
    ...(paymentStatus(payload) ? {status: paymentStatus(payload)} : {}),
    ...(fulfillmentStatus(payload) ? {fulfillment_status: fulfillmentStatus(payload)} : {}),
    placed_at:
      payload.created_at ||
      payload.createdAt ||
      new Date().toISOString(),
    updated_at:
      new Date().toISOString(),
  }

  const { data: savedOrder, error: orderError } =
    await supabase
      .from('orders')
      .upsert(orderRecord, {
        onConflict: 'shopify_order_id',
      })
      .select('id')
      .single()

  if (orderError) throw orderError

  const orderId = savedOrder.id

  const existingLineIds =
    resolvedLines
      .map(({ line }) =>
        stripShopifyGid(
          line.id ||
            line.line_item_id ||
            line.lineItemId
        )
      )
      .filter(Boolean)

  let existingItems: any[] = []

  if (existingLineIds.length) {
    const { data } = await supabase
      .from('order_items')
      .select(`
        id,
        shopify_line_item_id,
        contribution_amount,
        refunded_contribution_amount
      `)
      .eq('order_id', orderId)
      .in(
        'shopify_line_item_id',
        existingLineIds
      )

    existingItems = data || []
  }

  const existingMap = new Map(
    existingItems.map((item) => [
      item.shopify_line_item_id,
      item,
    ])
  )

  for (const item of resolvedLines) {
    const lineId =
      stripShopifyGid(
        item.line.id ||
          item.line.line_item_id ||
          item.line.lineItemId
      ) || crypto.randomUUID()

    const existing =
      existingMap.get(lineId)

    const contribution =
      excludeFundraising
        ? 0
        : existing
          ? money(
              existing.contribution_amount
            )
          : item.credit?.amount ?? calculateContribution(
              item.campaignProduct,
              item.quantity,
              item.unitPrice
            )

    const record = {
      order_id: orderId,
      campaign_product_id:
        item.credit?.productId || item.campaignProduct?.id || null,
      shopify_line_item_id:
        lineId,
      shopify_product_id:
        stripShopifyGid(
          item.productId
        ),
      shopify_variant_id:
        stripShopifyGid(
          item.variantId
        ),
      title:
        item.line.title ||
        item.line.name ||
        'Shopify item',
      variant_title:
        item.line.variant_title ||
        item.line.variantTitle ||
        null,
      sku:
        item.line.sku || null,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      contribution_amount:
        contribution,
      refunded_contribution_amount:
        excludeFundraising
          ? 0
          : existing
            ? money(
                existing.refunded_contribution_amount
              )
            : 0,
    }

    const { error } = await supabase
      .from('order_items')
      .upsert(record, {
        onConflict:
          'order_id,shopify_line_item_id',
      })

    if (error) throw error
  }

  const mkRef=attributes.find((v:any)=>(v.key||v.name)==='Manakoa reference')?.value
  if(typeof mkRef==='string'&&/^[a-f0-9-]{36}$/.test(mkRef)&&checkoutCampaignId===campaignId&&checkoutOrganizationId===campaign.organization_id){
    const {data:ticket,error}=await supabase.from('mk_tickets').select('variants,backs,created_at').eq('id',mkRef).eq('store',campaignId).is('order_id',null).maybeSingle()
    if(error)throw error
    if(ticket){
      const quantities=new Map<string,number>()
      for(const l of resolvedLines){
        const id=String(stripShopifyGid(l.variantId))
        quantities.set(id,(quantities.get(id)||0)+l.quantity)
      }
      const expectedFee=Number(ticket.variants[PLAYER_BACK_FEE_ID]||0)
      const backPieces=Object.values(ticket.backs||{}).reduce((sum:number,n)=>sum+Number(n),0)
      const validFeeLine=(l:typeof resolvedLines[number])=>expectedFee>0&&expectedFee===backPieces&&String(stripShopifyGid(l.variantId))===PLAYER_BACK_FEE_ID&&Math.round(l.unitPrice*100)===PLAYER_BACK_CENTS
      const elapsed=Date.parse(orderRecord.placed_at)-Date.parse(ticket.created_at)
      if(elapsed>=-60000&&elapsed<=7*86400000&&quantities.size===Object.keys(ticket.variants).length&&
        resolvedLines.every(l=>String(stripShopifyGid(l.variantId))===PLAYER_BACK_FEE_ID?validFeeLine(l):l.campaignProduct||l.designCampaignId===campaignId)&&[...quantities].every(([id,n])=>ticket.variants[id]===n)){
        const linked=await supabase.from('mk_tickets').update({order_id:orderId}).eq('id',mkRef).eq('store',campaignId).is('order_id',null)
        if(linked.error)throw linked.error
      }
    }
  }

  return {
    orderId,
    shopifyOrderId,
    campaignId,
    lineItemCount: mappedLines.length,
  }
}

export async function applyShopifyRefund(
  payload: any
) {
  const supabase = createAdminClient()

  const shopifyOrderId =
    stripShopifyGid(
      payload.order_id ||
      payload.orderId
    )

  if (!shopifyOrderId) {
    throw new Error(
      'Refund webhook missing order_id'
    )
  }

  const { data: order } =
    await supabase
      .from('orders')
      .select('id')
      .eq(
        'shopify_order_id',
        shopifyOrderId
      )
      .maybeSingle()

  if (!order) {
    return {
      skipped: true,
      reason: 'Order not imported yet',
    }
  }

  const refundItems =
    payload.refund_line_items || []

  for (const refundItem of refundItems) {
    const lineId =
      stripShopifyGid(
        refundItem.line_item_id ||
        refundItem.line_item?.id
      )

    if (!lineId) continue

    const { data: item } =
      await supabase
        .from('order_items')
        .select(`
          id,
          quantity,
          contribution_amount,
          refunded_contribution_amount
        `)
        .eq('order_id', order.id)
        .eq(
          'shopify_line_item_id',
          lineId
        )
        .maybeSingle()

    if (!item) continue

    const originalQuantity =
      Number(item.quantity || 0)

    if (originalQuantity <= 0) {
      continue
    }

    const refundQuantity =
      Number(
        refundItem.quantity || 0
      )

    const contributionPerUnit =
      money(
        item.contribution_amount
      ) / originalQuantity

    const additionalRefund =
      contributionPerUnit *
      refundQuantity

    const newRefundTotal =
      Math.min(
        money(
          item.contribution_amount
        ),
        money(
          item.refunded_contribution_amount
        ) + additionalRefund
      )

    const { error } =
      await supabase
        .from('order_items')
        .update({
          refunded_contribution_amount:
            Number(
              newRefundTotal.toFixed(2)
            ),
        })
        .eq('id', item.id)

    if (error) throw error
  }

  return {
    orderId: order.id,
    refundedItems:
      refundItems.length,
  }
}
