const SHOPIFY_API_VERSION =
  process.env.SHOPIFY_API_VERSION || '2026-07'

let cachedAccessToken: string | null = null
let accessTokenExpiresAt = 0
let pendingToken: Promise<{ token: string; expiresAt: number }> | null = null

export function clearShopifyAccessToken() {
  pendingToken = null
  cachedAccessToken = null
  accessTokenExpiresAt = 0
}

export function getShopifyConfig() {
  const shopDomain = process.env.SHOPIFY_SHOP_DOMAIN
  const clientId = process.env.SHOPIFY_CLIENT_ID
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET

  if (!shopDomain) throw new Error('SHOPIFY_SHOP_DOMAIN is missing')
  if (!clientId) throw new Error('SHOPIFY_CLIENT_ID is missing')
  if (!clientSecret) throw new Error('SHOPIFY_CLIENT_SECRET is missing')

  return {
    shopDomain: shopDomain.replace(/^https?:\/\//, '').replace(/\/$/, ''),
    clientId,
    clientSecret,
    apiVersion: SHOPIFY_API_VERSION,
  }
}

const MAX_ATTEMPTS = 3
const MAX_RETRY_WAIT_MS = 5000
const READ_BUDGET_MS = 15000

function retryAfterMs(response: Response) {
  const value = response.headers.get('Retry-After')?.trim()
  if (!value) return 0
  if (/^\d+(?:\.\d+)?$/.test(value)) return Math.ceil(Number(value) * 1000)
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) ? Math.max(0, timestamp - Date.now()) : 0
}

class TemporaryShopifyError extends Error {
  waitMs: number

  constructor(waitMs: number, read: boolean, cause: unknown) {
    const seconds = Math.ceil(waitMs / 1000)
    const minutes = Math.ceil(seconds / 60)
    const delay = seconds < 2 ? 'a moment' : seconds < 60 ? `${seconds} seconds` :
      `${minutes} minute${minutes === 1 ? '' : 's'}`
    // Keep diagnostics on the server. A lost write response doesn't mean the write failed.
    super(read
      ? `We couldn’t load the latest store information. Please try again in ${delay}.`
      : 'We couldn’t confirm your changes. Check the store before trying again.',
      { cause })
    this.waitMs = waitMs
  }
}

function isNetworkFailure(error: unknown) {
  if (!(error instanceof Error)) return false
  const code = (error.cause as { code?: string } | undefined)?.code ??
    (error as { code?: string }).code
  return error.name === 'TimeoutError' ||
    (error instanceof TypeError && error.message === 'fetch failed') ||
    !!code && /^(?:UND_ERR_(?:SOCKET|(?:CONNECT|HEADERS|BODY)_TIMEOUT)|ECONNRESET|ETIMEDOUT|EAI_AGAIN|EPIPE)$/.test(code)
}

// A throttled gateway may send plain text or HTML instead of a JSON envelope.
async function readResponse(response: Response, read = true) {
  if ([408, 429, 500, 502, 503, 504].includes(response.status)) {
    await response.body?.cancel().catch(() => {})
    throw new TemporaryShopifyError(retryAfterMs(response), read, `Shopify HTTP ${response.status}`)
  }
  try {
    return await response.json()
  } catch (error) {
    if (!response.ok) throw new Error(`Shopify API error ${response.status}`)
    throw error
  }
}

async function requestAccessToken() {
  const { shopDomain, clientId, clientSecret } = getShopifyConfig()
  const response = await fetch(
    `https://${shopDomain}/admin/oauth/access_token`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    }
  )

  const json = await readResponse(response)

  if (!response.ok || !json.access_token) {
    throw new Error(`Shopify token request failed (${response.status})`)
  }
  return {
    token: json.access_token as string,
    expiresAt: Date.now() + Number(json.expires_in || 86399) * 1000,
  }
}

// Concurrent cache refreshes in one worker should only request one token.
async function getShopifyAccessToken() {
  if (cachedAccessToken && accessTokenExpiresAt > Date.now() + 60000) {
    return cachedAccessToken
  }
  const request = pendingToken ??= requestAccessToken()
  try {
    const { token, expiresAt } = await request
    if (request === pendingToken) {
      cachedAccessToken = token
      accessTokenExpiresAt = expiresAt
    }
    return token
  } finally {
    if (request === pendingToken) pendingToken = null
  }
}

export async function shopifyGraphQL<T = any>(
  query: string,
  variables: Record<string, any> = {}
): Promise<T> {
  const { shopDomain, apiVersion } = getShopifyConfig()
  // Fail closed on ambiguous documents. Never replay a write after a lost response.
  const document = query.replace(/#[^\r\n]*/g, '').trimStart()
  const read = /^(?:query\b|\{)/.test(document) && !/\bmutation\b/i.test(query)
  const body = JSON.stringify({ query, variables })
  const deadline = Date.now() + READ_BUDGET_MS
  let refreshed = false

  for (let attempt = 1; ; attempt++) {
    try {
      const token = await getShopifyAccessToken()
      const remaining = deadline - Date.now()
      if (read && remaining <= 0) throw new TemporaryShopifyError(0, true, 'Shopify read timed out')

      const response = await fetch(
        `https://${shopDomain}/admin/api/${apiVersion}/graphql.json`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Shopify-Access-Token': token,
          },
          body,
          cache: 'no-store',
          signal: read ? AbortSignal.timeout(Math.min(6000, remaining)) : undefined,
        }
      )

      if (response.status === 401) {
        if (cachedAccessToken === token) clearShopifyAccessToken()
        await response.body?.cancel().catch(() => {})
        if (!read || refreshed || attempt >= MAX_ATTEMPTS) throw new Error('Shopify API error 401')
        refreshed = true
        continue
      }
      const json = await readResponse(response, read)
      if (!response.ok) {
        throw new Error(`Shopify API error ${response.status}: ${JSON.stringify(json)}`)
      }
      if (json.errors?.length) {
        if (Array.isArray(json.errors) && json.errors.every(
          (error: any) => ['THROTTLED', 'INTERNAL_SERVER_ERROR'].includes(error?.extensions?.code)
        )) {
          const cost = json.extensions?.cost
          const throttle = cost?.throttleStatus
          const deficit = cost?.requestedQueryCost - throttle?.currentlyAvailable
          const restoreMs = deficit > 0 && throttle?.restoreRate > 0
            ? Math.ceil(deficit * 1000 / throttle.restoreRate) : 0
          throw new TemporaryShopifyError(
            Math.max(retryAfterMs(response), restoreMs), read, json.errors[0].extensions.code
          )
        }
        throw new Error(`Shopify GraphQL error: ${JSON.stringify(json.errors)}`)
      }
      return json.data as T
    } catch (cause) {
      const error = isNetworkFailure(cause) ? new TemporaryShopifyError(0, read, cause) : cause
      if (!(error instanceof TemporaryShopifyError) || !read || attempt >= MAX_ATTEMPTS) throw error
      const required = error.waitMs
      // Respect long Retry-After values by leaving the next refresh to the cache.
      if (required > MAX_RETRY_WAIT_MS) throw error
      const backoff = Math.max(required, 300 * 2 ** (attempt - 1))
      const wait = Math.min(MAX_RETRY_WAIT_MS, backoff + Math.floor(Math.random() * 150))
      if (Date.now() + wait >= deadline) throw error
      await new Promise(resolve => setTimeout(resolve, wait))
    }
  }
}

export function stripShopifyGid(
  value?: string | number | null
) {
  if (value === null || value === undefined) return null

  const stringValue = String(value)

  return stringValue.includes('/')
    ? stringValue.split('/').pop() || stringValue
    : stringValue
}

export function toShopifyGid(
  resource: 'Product' | 'ProductVariant' | 'Order',
  value?: string | number | null
) {
  if (value === null || value === undefined) return null

  const stringValue = String(value)

  return stringValue.startsWith('gid://shopify/')
    ? stringValue
    : `gid://shopify/${resource}/${stringValue}`
}
