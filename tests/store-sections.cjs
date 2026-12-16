const assert=require('node:assert/strict')
const fs=require('node:fs')
const {stripTypeScriptTypes}=require('node:module')
const {validSections}=require('../lib/public/store-sections.ts')
const origin='https://www.fundraisercommand.com'
let slug='manakoa-volleyball',macacActive=true,admin=true
let revision=0,writes=0,allowed=true,invalidated=''
const db={
  from(table){
    const filters={}
    let update
    return {
      select(){return this},
      eq(key,value){filters[key]=value;return this},
      update(value){update=value;return this},
      async single(){return {data:{storefront_sections:{sections:[],revision}}}},
      async maybeSingle(){
        if(table==='organizations'){
          assert.deepEqual(filters,{id:'org',slug:'macac',is_active:true})
          return {data:macacActive?{id:'org'}:null}
        }
        assert.equal(table,'campaigns')
        assert.equal(filters.id,'club')
        assert.equal(filters.organization_id,'org')
        if(filters['storefront_sections->>revision']!==String(revision))return {data:null}
        revision=update.storefront_sections.revision
        writes++
        return {data:{id:'club'}}
      },
      then(resolve){
        assert.equal(table,'campaign_products')
        assert.equal(filters.is_active,true)
        assert.equal(filters.campaign_id,'club')
        resolve({data:['101','101','102'].map(id=>({title:'Shirt '+id,shopify_product_id:id}))})
      }
    }
  }
}
const api=stripTypeScriptTypes(fs.readFileSync('app/api/portal/store-sections/route.ts','utf8'))
 .replace(/^import .*$/gm,'').replace(/export const /g,'const ')
const {GET,POST}=new Function('NextResponse','revalidatePath','authorizeCampaignManagement','validSections',
  api+'\nreturn {GET,POST}')({json:(data,init)=>({data,status:init?.status||200})},
  path=>{invalidated=path},async()=>allowed?{ok:true,db,canRemoveProducts:admin,campaign:{slug,name:slug}}:{ok:false,status:403,error:'Denied'},
  validSections)
async function verify(){
  const url=origin+'/api/portal/store-sections?campaignId=club&organizationId=org'
  const save=(productIds,from=origin)=>POST({url,headers:new Headers({origin:from}),json:async()=>({
    campaignId:'club',organizationId:'org',revision:0,sections:[{id:'new',title:'Shirts',productIds}]
  })})
  allowed=false
  assert.equal((await GET({url})).status,403)
  assert.equal((await save(['101'])).status,403)
  allowed=true
  assert.equal((await GET({url})).data.products.length,2)
  assert.equal((await save(['999'])).status,400)
  assert.equal((await save(['101'],'https://other.example')).status,403)
  assert.equal(writes,0)
  assert.equal((await save(['101'])).status,200)
  assert.equal(invalidated,'/stores/play-manakoa/volleyball')
  assert.equal((await save(['102'])).status,409)
  assert.equal(writes,1)
  slug='manakoa-flag-football'
  assert.equal((await GET({url})).data.storeUrl,'/stores/play-manakoa/flag-football')
  slug='another-store'
  assert.equal((await GET({url})).status,400)
  slug='macac'
  revision=0
  admin=false
  assert.equal((await save(['101'])).status,403)
  admin=true
  macacActive=false
  assert.equal((await GET({url})).status,403)
  assert.equal((await save(['101'])).status,403)
  macacActive=true
  assert.equal((await GET({url})).data.storeUrl,'/stores/macac')
  assert.equal((await save(['999'])).status,400)
  assert.equal((await save(['101'])).status,200)
  assert.equal(invalidated,'/stores/macac')
  assert.equal((await save(['102'])).status,409)
  assert.equal(writes,2)
  console.log('PASS: MACAC section management, store links, organization scope and stale edits.')
  console.log('PASS: manager access, active club catalog, section writes, revalidation and stale edits.')
}
verify().catch(error=>{console.error(error);process.exitCode=1})
