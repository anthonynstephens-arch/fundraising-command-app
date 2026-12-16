const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {stripTypeScriptTypes} = require('node:module')
const vm = require('node:vm')

function load(filename, imports={}) {
  let source = stripTypeScriptTypes(readFileSync(filename,'utf8'))
  const names = [...source.matchAll(/^export (?:async )?(?:function|class|const) (\w+)/gm)].map(m=>m[1])
  source = source.replace(/^import 'server-only'$/gm,'')
    .replace(/^import \{([^}]+)\} from '([^']+)'/gm,'const {$1} = imports["$2"]')
    .replace(/^export /gm,'')
  return vm.runInThisContext('(function(imports){\n'+source+'\nreturn {'+names.join(',')+'}\n})',{filename})(imports)
}
const types = load('lib/onboarding/types.ts')
const template = load('lib/onboarding/template.ts')
const workflow = load('lib/onboarding/workflow.ts',{'./types':types})
const org = {id:'org-1',slug:'macac',name:'MACAC'}
const plan = template.template(org,'macac')
plan.steps.find(s=>s.id==='finance').answers = {paymentContact:'Private contact'}
const tables = {
  organization_onboarding:[{organization_id:org.id, revision:3, plan}],
  campaigns:['macac','new','empty','foreign'].map(id=>({
    organization_id:id==='foreign'?'org-2':org.id, id, slug:id, name:id, status:'draft'
  })),
  organization_graphics:[],organization_payout_profiles:[],
  campaign_products:[
    ['macac','Old tee',12], ['new','Hoodie',25], ['new','Hoodie',28],
    ['new','Retired',99,false], ['foreign','Private product',45]
  ].map(([campaign_id,title,retail_price,is_active=true])=>({
    campaign_id,title,retail_price,is_active,shopify_product_id:title
  }))
}
const reads = [], writes = [], notices = []
let catalogFailure = false
const db = {
  from(table) {
    let rows = structuredClone(tables[table])
    function result(single) {
      if (table==='campaign_products' && catalogFailure) return {error:Error('private diagnostic')}
      return {data:single ? rows[0] || null : rows, count:rows.length, error:null}
    }
    const q = {
      select:()=>q, order:()=>q, range:()=>q, is:()=>q,
      eq(k,v) {
        if (table==='campaign_products' && k==='campaign_id') reads.push(v)
        rows=rows.filter(row=>row[k]===v)
        return q
      },
      maybeSingle:async()=>result(true),
      then(resolve,reject) {return Promise.resolve(result(false)).then(resolve,reject)}
    }
    return q
  },
  rpc:async(name,args)=>{writes.push({name,args});return {data:4,error:null}}
}
const platform = {
  ok:true, db, org, actor:{id:'user:1',role:'platform',name:'Platform',email:'staff@example.test'},
  platform:true,admin:true,participants:[{id:'pin:p',name:'Member',role:'viewer',email:'private@example.test'}]
}
const pin = {...platform,platform:false,admin:false,actor:{id:'pin:p',name:'Member',role:'viewer'},pinCampaignIds:['macac']}
let account=platform
const server = load('lib/onboarding/server.ts',{
  './template':template,'./workflow':workflow,'@/lib/supabase/admin':{createAdminClient:()=>db},
  '@/lib/portal/collection-access':{assignedCampaignIds:()=>{throw Error('Unexpected second PIN lookup')}}
})
const api = load('app/api/onboarding/route.ts',{
  'next/cache':{},'@/lib/onboarding/server':server,'@/lib/onboarding/workflow':workflow,
  '@/lib/onboarding/documents':{},
  '@/lib/onboarding/access':{
    getOnboardingAccess:async id=>id===org.id?account:{ok:false,status:403,error:'Access denied'},
    notifyOnboarding:async(...args)=>notices.push(args)
  }
})
const origin='https://app.example.test'
const url=origin+'/api/onboarding?organizationId='+org.id
const configure=(campaignId,extra={},source=origin)=>api.POST(new Request(url,{
  method:'POST',headers:{origin:source,'Content-Type':'application/json'},
  body:JSON.stringify({...plan,action:'configure',revision:3,organizationId:org.id,campaignId,...extra})
}))

async function check() {
  assert.equal((await configure('new',{},'https://other.example.test')).status,403)
  assert.equal((await configure('new',{revision:2})).status,409)
  assert.equal((await configure('new',{organizationId:'org-2'})).status,403)
  assert.equal((await configure('foreign')).status,400)
  assert.deepEqual(reads,[])
  assert.deepEqual(writes,[])

  catalogFailure=true
  const failed=await configure('new')
  assert.equal(failed.status,503)
  assert.doesNotMatch(await failed.text(),/private diagnostic/)
  assert.equal(writes.length,0,'A failed catalog lookup must not commit the new campaign')
  assert.equal(notices.length,0)
  catalogFailure=false
  reads.length=0

  const changed=await configure('new')
  assert.equal(changed.status,200)
  const {data}=await changed.json()
  assert.equal(data.plan.campaignId,'new')
  assert.equal(data.revision,4)
  assert.deepEqual(data.catalog,[{title:'Hoodie',count:2,price:'$25.00 – $28.00',image:''}])
  assert.deepEqual(reads,['new'])
  assert.equal(writes[0].name,'save_store_onboarding')
  assert.equal(writes[0].args.p_org,org.id)
  assert.equal(writes[0].args.p_plan.campaignId,'new')
  assert.equal(writes[0].args.p_expected,3)
  assert.equal(notices.length,1)
  assert.deepEqual((await (await configure('empty')).json()).data.catalog,[])
  assert.deepEqual((await (await configure('')).json()).data.catalog,[])
  assert.equal((await configure('macac')).status,200)
  assert.deepEqual(reads,['new','empty'],'Unchanged and unselected campaigns do not require a product query')

  account=pin
  const member=await api.GET(new Request(url))
  assert.equal(member.status,200)
  assert.match(member.headers.get('cache-control'),/no-store/)
  const view=(await member.json()).data
  assert.deepEqual(view.campaigns.map(c=>c.id),['macac'])
  assert.equal(view.catalog[0].title,'Old tee')
  assert.doesNotMatch(JSON.stringify(view),/Private contact|private@example|pinCampaignIds|Private product/)
  assert.equal((await configure('new')).status,400)
  account={...pin,pinCampaignIds:[]}
  assert.equal((await api.GET(new Request(url))).status,404)
  account={...pin,pinCampaignIds:['foreign']}
  assert.equal((await api.GET(new Request(url))).status,404)
  assert.deepEqual(reads,['new','empty','macac'])
  console.log('Onboarding API campaign changes, catalog scoping and PIN access checks passed.')
}
check().catch(error=>{console.error(error);process.exitCode=1})
