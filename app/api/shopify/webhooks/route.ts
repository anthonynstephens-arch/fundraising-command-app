import {processDesignOrder} from '@/lib/customer-design/fulfillment'
import { saveOrderStatus } from '@/lib/shopify/sync-order-status'
import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { stripShopifyGid } from '@/lib/shopify/admin'
import { syncCollection } from '@/lib/shopify/sync-collection'
import {syncDmdOrder} from '@/lib/shopify/dmd-private'
import {
  importShopifyOrder,
  applyShopifyRefund,
} from '@/lib/shopify/import-order'
import { revalidatePath } from 'next/cache'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

async function syncUpdatedCollection(payload: any, shopDomain: string) {
  const collectionId = stripShopifyGid(payload?.admin_graphql_api_id || payload?.id)
  if (!collectionId) throw new Error('Collection update did not include a collection ID.')

  const db = createAdminClient()
  const { data: stores, error: storeError } = await db
    .from('shopify_stores')
    .select('id,shop_domain,admin_domain')
    .eq('is_active', true)

  if (storeError) throw storeError
  const normalizedDomain = shopDomain.toLowerCase()
  const store = (stores || []).find((row: any) =>
    row.shop_domain?.toLowerCase() === normalizedDomain ||
    row.admin_domain?.toLowerCase() === normalizedDomain
  )

  if (!store) throw new Error(`Shopify store ${shopDomain} is not active in Fundraiser Command.`)

  const { data: links, error: linkError } = await db
    .from('campaign_shopify_collections')
    .select('campaign_id')
    .eq('shopify_store_id', store.id)
    .eq('shopify_collection_id', collectionId)

  if (linkError) throw linkError

  const campaignIds = [...new Set((links || []).map((link: any) => String(link.campaign_id)))]
  const results = []
  for (const campaignId of campaignIds) {
    results.push(await syncCollection(campaignId, collectionId))
  }

  if (campaignIds.length) {
    revalidatePath('/portal', 'layout')
    revalidatePath('/station', 'layout')
    revalidatePath('/dashboard', 'layout')
    revalidatePath('/fundraisers', 'layout')
  }

  return { collectionId, campaignsSynced: campaignIds.length, results }
}

function verifyWebhook(
  rawBody: string,
  receivedHmac: string | null
) {
  const secret =
    process.env.SHOPIFY_CLIENT_SECRET

  if (!secret || !receivedHmac) {
    return false
  }

  const digest = crypto
    .createHmac('sha256', secret)
    .update(rawBody, 'utf8')
    .digest('base64')

  const expected =
    Buffer.from(digest)

  const received =
    Buffer.from(receivedHmac)

  if (
    expected.length !==
    received.length
  ) {
    return false
  }

  return crypto.timingSafeEqual(
    expected,
    received
  )
}

export async function POST(
  request: Request
) {
  const rawBody =
    await request.text()

  const hmac =
    request.headers.get(
      'x-shopify-hmac-sha256'
    )

  if (
    !verifyWebhook(rawBody, hmac)
  ) {
    return NextResponse.json(
      { error: 'Invalid webhook signature' },
      { status: 401 }
    )
  }

  const topic =
    request.headers.get(
      'x-shopify-topic'
    ) || 'unknown'

  const eventId =
    request.headers.get(
      'x-shopify-event-id'
    ) ||
    crypto
      .createHash('sha256')
      .update(
        `${topic}:${rawBody}`
      )
      .digest('hex')

  const shopDomain =
    request.headers.get(
      'x-shopify-shop-domain'
    )

  if (!shopDomain) {
    return NextResponse.json(
      {
        error:
          'Missing Shopify shop domain',
      },
      { status: 400 }
    )
  }

  let payload: any

  try {
    payload =
      JSON.parse(rawBody)
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON' },
      { status: 400 }
    )
  }

  // Run before event deduplication so Shopify can retry while routing is pending.
  if (topic === 'orders/create' || topic === 'orders/updated' || topic === 'orders/paid') {
    try { await processDesignOrder(payload) }
    catch (error) {
      console.error('Custom design fulfillment hold pending',error)
      return NextResponse.json({error:'Design hold pending.'},{status:503})
    }
  }

  const supabase =
    createAdminClient()

  const { error: eventError } =
    await supabase
      .from('webhook_events')
      .insert({
        provider: 'shopify',
        external_event_id:
          eventId,
        event_type: topic,
        payload,
      })

  if (
    eventError &&
    eventError.code === '23505'
  ) {
    return NextResponse.json({
      ok: true,
      duplicate: true,
    })
  }

  if (eventError) {
    console.error(eventError)

    return NextResponse.json(
      {
        error:
          'Unable to log webhook',
      },
      { status: 500 }
    )
  }

  try {
    let result: any = null

    if (
      topic === 'orders/create' ||
      topic === 'orders/updated' ||
      topic === 'orders/cancelled'
    ) {
      await saveOrderStatus(payload)
      result =
        await importShopifyOrder(
          payload,
          shopDomain
        )
      await syncDmdOrder(payload)
    } else if (
      topic === 'refunds/create'
    ) {
      result =
        await applyShopifyRefund(
          payload
        )
    } else if (
      topic === 'collections/update'
    ) {
      result = await syncUpdatedCollection(
        payload,
        shopDomain
      )
    }

    await supabase
      .from('webhook_events')
      .update({
        processed_at:
          new Date().toISOString(),
        error_message: null,
      })
      .eq(
        'external_event_id',
        eventId
      )

    return NextResponse.json({
      ok: true,
      topic,
      result,
    })
  } catch (error: any) {
    console.error(
      'Webhook processing failed',
      error
    )

    await supabase
      .from('webhook_events')
      .update({
        error_message:
          error?.message ||
          'Processing failed',
      })
      .eq(
        'external_event_id',
        eventId
      )

    return NextResponse.json(
      {
        error:
          error?.message ||
          'Webhook processing failed',
      },
      { status: 500 }
    )
  }
}
