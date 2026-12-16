const assert = require('node:assert/strict')
const fs = require('node:fs'), vm = require('node:vm')
const swc = require('next/dist/build/swc')
const exportsObject = {}
vm.runInNewContext(swc.transformSync(fs.readFileSync('lib/orders/status.ts','utf8'),{filename:'status.ts',jsc:{parser:{syntax:'typescript'},target:'es2022'},module:{type:'commonjs'}}).code,{exports:exportsObject})
const {fulfillmentStatus:f,paymentStatus:p,orderFulfillment,awaitingFulfillment}=exportsObject
const rest=(states,extra={})=>({fulfillment_status:'fulfilled',fulfillments:states.map(s=>({status:'success',shipment_status:s})),...extra})
assert.equal(f(rest(['delivered'])),'delivered')
assert.equal(f(rest(['delivered','label_printed'])),'partially_delivered')
assert.equal(f(rest(['label_printed'])),'label_printed')
assert.equal(f(rest([null])),'fulfilled')
assert.equal(f(rest([])),'fulfilled')
assert.equal(f({...rest(['delivered']),fulfillment_status:'partial'}),'partial')
assert.equal(f({displayFulfillmentStatus:'PARTIALLY_FULFILLED'}),'partial')
assert.equal(f({displayFulfillmentStatus:'FULFILLED',fulfillments:[{status:'SUCCESS',displayStatus:'DELIVERED',deliveredAt:null}]}),'delivered')
assert.equal(f({fulfillment_status:'fulfilled',fulfillments:[{status:'cancelled',shipment_status:'confirmed'},{status:'success',shipment_status:'delivered'}]}),'delivered')
assert.equal(f({fulfillment_status:null}),'unfulfilled')
assert.equal(f({} ),undefined)
assert.equal(f(rest(['delivered'],{cancelled_at:'2026-09-25'})),'cancelled')
assert.equal(p({displayFinancialStatus:'PAID'}),'paid')
assert.equal(p({financial_status:'partially_refunded'}),'partially_refunded')
assert.equal(p({}),undefined)
assert.equal(orderFulfillment({}), 'unknown')
assert.equal(awaitingFulfillment({status:'cancelled',fulfillment_status:'unfulfilled'}),false)
assert.equal(awaitingFulfillment({fulfillment_status:'partially_fulfilled'}),true)
console.log('PASS: REST/GraphQL status mapping, split shipments, cancellations, label-only and missing-status handling')

async function checkOrderSync() {
  const rows = Array.from({length:207}, (_, i) => ({
    id: String(i+1).padStart(3, '0'), shopify_order_id: String(i+1),
    campaign_id: i === 206 ? 'unrelated' : 'selected',
    status: i < 200 ? 'pending' : 'paid', fulfillment_status: 'unfulfilled',
  }))
  rows[200].fulfillment_status = null
  rows[205].shopify_order_id = null
  const writes = [], requests = []
  let reads = 0, now = 0, firstPass = true
  function from(table) {
    assert.equal(table, 'orders')
    let limit, patch
    const filters = []
    const q = {
      select() { reads++; return q }, order() { return q }, limit(n) { limit=n; return q },
      gt(k,v) { filters.push(row => row[k] > v); return q },
      eq(k,v) { assert.notEqual(v,null); filters.push(row => row[k] === v); return q },
      is(k,v) { assert.equal(v,null); filters.push(row => row[k] === v); return q },
      update(values) { patch=values; return q },
      in(k,ids) { assert.ok(ids.length <= 100); filters.push(row => ids.includes(row[k])); return q },
      then(resolve) {
        const matched = rows.filter(row => filters.every(test => test(row)))
        if (!patch) return resolve({data: matched.slice(0,limit).map(row => ({...row}))})
        writes.push({...patch})
        matched.forEach(row => Object.assign(row,patch))
        resolve({count:matched.length})
      },
    }
    return q
  }
  const stripShopifyGid = value => value?.split('/').pop()
  async function shopifyGraphQL(_query, {ids}) {
    assert.ok(ids.length <= 20)
    requests.push(now)
    rows[0].status = 'refunded' // Newer webhook between the read and write.
    return {nodes:ids.map(id => {
      const n = Number(stripShopifyGid(id))
      assert.ok(n > 0 && n < 206)
      if (n === 201) return {id,cancelledAt:'2026-12-16'}
      if (n === 202) return {id,displayFulfillmentStatus:'PARTIALLY_FULFILLED'}
      if (n === 203) return {id,displayFulfillmentStatus:'FULFILLED',fulfillments:[{status:'SUCCESS',displayStatus:'DELIVERED'}]}
      if (n === 204) return null
      if (n === 205) return {id}
      return {id,displayFinancialStatus:n===1 && !firstPass ? 'REFUNDED' : 'PAID'}
    })}
  }
  const mocks = {
    'server-only': {}, '@/lib/supabase/admin': {createAdminClient:()=>({from})},
    './admin': {shopifyGraphQL,stripShopifyGid}, '@/lib/orders/status': exportsObject,
  }
  const file = 'lib/shopify/sync-order-status.ts', api = {}
  const code = swc.transformSync(fs.readFileSync(file,'utf8'),{filename:file,jsc:{parser:{syntax:'typescript'},target:'es2022'},module:{type:'commonjs'}}).code
  vm.runInNewContext(code,{exports:api,require:name=>mocks[name],Date:{now:()=>now},setTimeout(fn,delay){now+=delay;fn()}})
  const result = await api.syncOrderStatuses('selected')
  assert.equal(reads,2)
  assert.equal(requests.length,11)
  assert.ok(requests.slice(1).every((time,i) => time - requests[i] >= 250))
  assert.deepEqual({...result},{synced:204,updated:202})
  assert.deepEqual(writes,[
    {status:'paid'}, {status:'paid'}, {status:'cancelled',fulfillment_status:'cancelled'},
    {fulfillment_status:'partial'}, {fulfillment_status:'delivered'},
  ])
  assert.equal(rows[0].status,'refunded')
  firstPass = false
  writes.length = 0
  assert.equal((await api.syncOrderStatuses('selected')).updated,0)
  assert.equal(writes.length,0)
  console.log('PASS: paged order reconciliation, paced Shopify reads, grouped changes, concurrent webhook and zero unchanged writes')
}
checkOrderSync().catch(error=>{console.error(error);process.exitCode=1})
