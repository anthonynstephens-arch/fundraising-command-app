const assert = require('node:assert/strict')
const fs = require('node:fs')
const { stripTypeScriptTypes } = require('node:module')

// Inject the transport and clock locally so the other storefront tests can run alongside this.
const source = stripTypeScriptTypes(fs.readFileSync('lib/shopify/admin.ts', 'utf8'))
  .replace(/^export /gm, '')
const load = new Function('process', 'fetch', 'setTimeout', 'Date', source + '\nreturn { shopifyGraphQL, toShopifyGid }')
const env = { SHOPIFY_SHOP_DOMAIN: 'shop.invalid', SHOPIFY_CLIENT_ID: 'demo', SHOPIFY_CLIENT_SECRET: 'demo' }
const read = 'query Product($id: ID!) { product(id: $id) { id } }'
const write = 'mutation Save { productUpdate(product: {}) { product { id } } }'
const data = { product: { id: '123' } }
const ok = () => Response.json({ data })
const retry = (status, seconds) => new Response('Temporarily unavailable', {
  status, headers: seconds ? { 'Retry-After': seconds } : {}
})
const throttled = () => Response.json({
  errors: [{ message: 'Throttled', extensions: { code: 'THROTTLED' } }],
  extensions: { cost: { requestedQueryCost: 105, throttleStatus: { currentlyAvailable: 5, restoreRate: 50 } } }
})
const socket = code => () => { throw new TypeError('disconnected', { cause: { code } }) }

function transport(steps, tokenSteps = []) {
  const calls = [], waits = [], tokens = []
  let now = Date.UTC(2026, 11, 16, 16)
  const fetch = async (url, options) => {
    if (url.endsWith('/oauth/access_token')) {
      tokens.push(url)
      return tokenSteps.length ? tokenSteps.shift()() : Response.json({ access_token: 'token-' + tokens.length })
    }
    calls.push(options)
    assert.ok(steps.length, 'Unexpected replay')
    return steps.shift()()
  }
  const pause = (resolve, ms) => { waits.push(ms); now += ms; resolve() }
  const api = load({ env }, fetch, pause, { now: () => now, parse: Date.parse })
  return { ...api, calls, waits, tokens }
}

async function verify() {
  for (const fail of [
    socket('UND_ERR_SOCKET'), socket('ETIMEDOUT'), socket('ECONNRESET'),
    () => { throw new DOMException('Timed out', 'TimeoutError') },
    () => retry(502), () => retry(503), () => retry(504)
  ]) {
    const t = transport([fail, ok])
    assert.deepEqual(await t.shopifyGraphQL(read, { id: '123' }), data)
    assert.equal(t.calls.length, 2)
    assert.equal(t.calls[0].body, t.calls[1].body)
    assert.ok(t.calls[0].signal instanceof AbortSignal)
    assert.equal(t.waits.length, 1)
  }
  for (const fail of [
    () => retry(429, '2'), () => retry(503, 'Wed, 16 Dec 2026 16:00:02 GMT'), throttled
  ]) {
    const t = transport([fail, ok])
    assert.deepEqual(await t.shopifyGraphQL('#graphql\n' + read), data)
    assert.ok(t.waits[0] >= 2000 && t.waits[0] <= 2150)
  }

  const exhausted = transport([() => retry(503), () => retry(503), () => retry(503)])
  await assert.rejects(exhausted.shopifyGraphQL('{ shop { name } }'), {
    message: 'We couldn’t load the latest store information. Please try again in a moment.'
  })
  assert.equal(exhausted.calls.length, 3)
  assert.equal(exhausted.waits.length, 2)
  assert.ok(exhausted.waits[1] > exhausted.waits[0])

  for (const [fail, delay] of [
    [() => retry(429, '60'), '1 minute'], [throttled, '2 seconds'], [socket('ETIMEDOUT'), 'a moment']
  ]) {
    const t = transport([fail, fail, fail])
    await assert.rejects(t.shopifyGraphQL(read), {
      message: `We couldn’t load the latest store information. Please try again in ${delay}.`
    })
    assert.equal(t.calls.length, delay === '1 minute' ? 1 : 3)
  }

  for (const fail of [() => retry(403),
    () => Response.json({ errors: [{ extensions: { code: 'ACCESS_DENIED' } }] })]) {
    const t = transport([fail])
    await assert.rejects(t.shopifyGraphQL(read), /403|ACCESS_DENIED/)
    assert.equal(t.calls.length, 1)
    assert.deepEqual(t.waits, [])
  }

  const denied = transport([() => retry(401)])
  await assert.rejects(denied.shopifyGraphQL(write), /401/)
  assert.equal(denied.calls.length, 1)
  for (const fail of [() => retry(503), () => retry(429, '1'), throttled, socket('UND_ERR_SOCKET')]) {
    const t = transport([fail])
    await assert.rejects(t.shopifyGraphQL(write), {
      message: 'We couldn’t confirm your changes. Check the store before trying again.'
    })
    assert.equal(t.calls.length, 1, 'A write must never be replayed')
    assert.deepEqual(t.waits, [])
  }
  const mixed = transport([() => retry(503)])
  await assert.rejects(mixed.shopifyGraphQL(read + '\n' + write), /Check the store before trying again/)
  assert.equal(mixed.calls.length, 1)
  const auth = transport([() => retry(401), ok])
  await auth.shopifyGraphQL(read)
  assert.deepEqual(auth.calls.map(c => c.headers['X-Shopify-Access-Token']), ['token-1', 'token-2'])
  const shared = transport([ok, ok])
  await Promise.all([shared.shopifyGraphQL(read), shared.shopifyGraphQL(read)])
  assert.equal(shared.tokens.length, 1)
  const login = transport([ok], [() => retry(429, '1')])
  await login.shopifyGraphQL(read)
  assert.equal(login.tokens.length, 2)
  assert.ok(login.waits[0] >= 1000)

  // Exercise the actual cached Manakoa read after the socket closes during revalidation.
  const api = transport([socket('UND_ERR_SOCKET'), () => Response.json({ data: { nodes: [] } })])
  const storefront = stripTypeScriptTypes(fs.readFileSync('lib/public/storefront.ts', 'utf8'))
    .replace(/^import .*$/gm, '').replace(/^export /gm, '')
  const getCampaign = async () => ({organization_id: 'club', products: [{productId: '123', variants: []}]})
  const refresh = new Function('cache', 'unstable_cache', 'getPublicCampaign', 'shopifyGraphQL', 'toShopifyGid',
    storefront + '\nreturn getCampaignStorefront')(fn => fn, fn => fn, getCampaign, api.shopifyGraphQL, api.toShopifyGid)
  const campaign = await refresh('manakoa-volleyball')
  assert.equal(campaign.shopifyConnected, true)
  assert.equal(api.calls.length, 2)
  assert.deepEqual(JSON.parse(api.calls[1].body).variables.ids, ['gid://shopify/Product/123'])
  console.log('PASS: Shopify cache refresh, token sharing, bounded read retries, throttle delays and no write replays.')
}

verify().catch(error => { console.error(error); process.exitCode = 1 })
