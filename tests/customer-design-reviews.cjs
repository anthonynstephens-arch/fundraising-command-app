const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const {stripTypeScriptTypes} = require('node:module')

function moduleWith(path, imports) {
  const exports = {}
  const source = stripTypeScriptTypes(fs.readFileSync(path, 'utf8'))
    .replace(/import \{([^}]+)\} from '([^']+)'/g, (_, names, key) => 'const {' + names + '}=require(' + JSON.stringify(key) + ')')
    .replace(/export async function /g, 'async function ')
  vm.runInNewContext(source+'\nexports.reconcileDesign=reconcileDesign', {exports,require: key => imports[key],console,URL,Date,Set,Error})
  return exports
}

async function main() {
  const design = {id:'design-1',draft_order_id:'draft-1',variant_id:'variant-1',status:'awaiting_payment'}
  const order = {id:'order-1',name:'#example',displayFinancialStatus:'PENDING',
    lineItems:{nodes:[{id:'line-1',variant:{id:'variant-1'},customAttributes:[{key:'_fc_design',value:'design-1'}]}]}}
  const fo = {id:'fo-1',fulfillmentHolds:[],lineItems:{nodes:[
    {id:'fo-line-1',remainingQuantity:2,lineItem:{id:'line-1'}},
    {id:'fo-line-2',remainingQuantity:1,lineItem:{id:'regular-item'}}
  ]}}
  const changes = [], mutations = []
  const db = {from:()=>({update(value){changes.push(value);const q={eq:()=>q};return q}})}
  async function graphql(query, variables){
    if(query.includes('draftOrder(id:'))return {draftOrder:{order}}
    if(query.includes('fulfillmentOrders(first:'))return {order:{fulfillmentOrders:{nodes:[fo]}}}
    mutations.push(variables)
    if(query.includes('fulfillmentOrderHold(')){
      fo.fulfillmentHolds.push({heldByRequestingApp:true,handle:variables.hold.handle,id:'own'})
      return {fulfillmentOrderHold:{userErrors:[]}}
    }
    if(query.includes('fulfillmentOrderReleaseHold'))return {fulfillmentOrderReleaseHold:{userErrors:[]}}
    throw Error('Unexpected GraphQL call')
  }
  const {reconcileDesign}=moduleWith('lib/customer-design/fulfillment.ts',{
    './order-sync':{syncCustomDesignOrder:async()=>{}},
    '@/lib/supabase/admin':{createAdminClient:()=>db},'@/lib/shopify/admin':{shopifyGraphQL:graphql}
  })
  await reconcileDesign(design)
  assert.equal(mutations.length,0)
  assert.equal(changes.length,0)
  order.displayFinancialStatus='PAID'
  await reconcileDesign(design)
  assert.equal(mutations.length,1)
  assert.equal(mutations[0].hold.fulfillmentOrderLineItems.length,1)
  assert.equal(mutations[0].hold.fulfillmentOrderLineItems[0].id,'fo-line-1')
  assert.equal(changes[0].status,'pending_review')
  await reconcileDesign(design)
  assert.equal(mutations.length,1,'Repeated webhook reuses the existing hold')
  fo.fulfillmentHolds.push({id:'other',handle:'unrelated',heldByRequestingApp:true})
  await reconcileDesign({...design,status:'approved'})
  assert.equal(mutations[1].holds.join(','),'own')
  assert.equal(changes.at(-1).hold_released,true)
  console.log('PASS paid custom item hold, duplicate delivery, mixed cart isolation and selective release')
}
main().catch(error=>{console.error(error);process.exitCode=1})
