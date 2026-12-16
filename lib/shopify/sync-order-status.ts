import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { shopifyGraphQL, stripShopifyGid } from './admin'
import { fulfillmentStatus, paymentStatus } from '@/lib/orders/status'

export const orderStatusQuery = `query OrderStatuses($ids: [ID!]!) {
  nodes(ids: $ids) { ... on Order {
    id cancelledAt displayFinancialStatus displayFulfillmentStatus
    fulfillments { status displayStatus deliveredAt }
  } }
}`

type OrderRow = {
  id: string
  shopify_order_id: string | null
  status: string | null
  fulfillment_status: string | null
}

function statusPatch(payload: any, current?: OrderRow) {
  const status = paymentStatus(payload)
  const fulfillment = fulfillmentStatus(payload)
  const patch: Record<string, string> = {}
  if (status && status !== current?.status) patch.status = status
  if (fulfillment && fulfillment !== current?.fulfillment_status) patch.fulfillment_status = fulfillment
  return patch
}

// Only update existing orders: status repair must not reattribute items or recalculate payouts.
export async function saveOrderStatus(payload: any) {
  const id = stripShopifyGid(payload.id)
  if (!id) return
  const patch = statusPatch(payload)
  if (!Object.keys(patch).length) return
  const { error } = await createAdminClient().from('orders').update(patch).eq('shopify_order_id', id)
  if (error) throw error
}

const readSize = 200
const shopifyBatch = 20
const writeSize = 100 // Keep PostgREST's UUID filter comfortably below the URL limit.
const minRequestInterval = 250

export async function syncOrderStatuses(campaignId?: string) {
  const db = createAdminClient()
  let synced = 0
  let updated = 0
  let cursor: string | undefined
  let nextRequestAt = 0
  for (;;) {
    let query = db.from('orders').select('id,shopify_order_id,status,fulfillment_status').order('id').limit(readSize)
    if (cursor) query = query.gt('id', cursor)
    if (campaignId) query = query.eq('campaign_id', campaignId)
    const { data, error } = await query
    if (error) throw error
    const rows: OrderRow[] = data ?? []
    if (!rows.length) break
    cursor = rows[rows.length - 1].id

    const byGid = new Map<string, OrderRow>()
    for (const row of rows) {
      const id = stripShopifyGid(row.shopify_order_id)
      if (id) byGid.set(`gid://shopify/Order/${id}`, row)
    }
    const orderIds = [...byGid.keys()]
    const groups = new Map<string, { before: OrderRow; patch: Record<string, string>; ids: string[] }>()
    for (let offset = 0; offset < orderIds.length; offset += shopifyBatch) {
      const ids = orderIds.slice(offset, offset + shopifyBatch)
      const wait = nextRequestAt - Date.now()
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
      nextRequestAt = Date.now() + minRequestInterval
      const result = await shopifyGraphQL(orderStatusQuery, { ids })
      for (const order of result.nodes || []) {
        const row = byGid.get(order?.id)
        if (!row) continue
        synced++
        const patch = statusPatch(order, row)
        if (!Object.keys(patch).length) continue
        const key = JSON.stringify([row.status, row.fulfillment_status, patch])
        const group = groups.get(key)
        if (group) group.ids.push(row.id)
        else groups.set(key, { before: row, patch, ids: [row.id] })
      }
    }

    // Match the original state too, so a newer webhook wins during reconciliation.
    for (const { before, patch, ids } of groups.values()) {
      for (let i = 0; i < ids.length; i += writeSize) {
        let write = db.from('orders').update(patch, { count: 'exact' }).in('id', ids.slice(i, i + writeSize))
        if (campaignId) write = write.eq('campaign_id', campaignId)
        for (const field of ['status', 'fulfillment_status'] as const) {
          const value = before[field]
          write = value === null ? write.is(field, null) : write.eq(field, value)
        }
        const { error, count } = await write
        if (error) throw error
        updated += count ?? 0
      }
    }
    if (rows.length < readSize) break
  }
  return { synced, updated }
}
