// React component tests require the test runtime even when Vercel builds with NODE_ENV=production.
// This setting is isolated to this test process; the subsequent Next.js build stays in production mode.
process.env.NODE_ENV="test"
// Isolated DOM tests: these synthetic variants are test fixtures, never catalog data.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const Module=require('node:module')
const babel=require('next/dist/compiled/babel/core')
const {JSDOM}=require('jsdom')
const dom=new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>',{url:'http://localhost/'})
Object.assign(global,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage,sessionStorage:dom.window.sessionStorage,HTMLElement:dom.window.HTMLElement,CustomEvent:dom.window.CustomEvent,IS_REACT_ACT_ENVIRONMENT:true})
let scrollCalls=[]
window.scrollTo=options=>scrollCalls.push(options)
window.requestAnimationFrame=callback=>{callback();return 1}
window.cancelAnimationFrame=()=>{}
window.matchMedia=()=>({matches:true,addEventListener(){},removeEventListener(){}})
window.HTMLElement.prototype.scrollIntoView=function(){}
window.HTMLElement.prototype.getClientRects=function(){return [this.getBoundingClientRect()]}
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client')
const cache=new Map()
function load(file){
 file=path.resolve(file)
 if(cache.has(file))return cache.get(file).exports
 const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));cache.set(file,mod)
 mod.require=function(name){
  if(name.endsWith('.css'))return {}
  if(name==='server-only')return {}
  if(name==='next/cache')return {unstable_cache:fn=>fn}
  if(name==='react')return {...React,cache:fn=>fn}
  if(name==='@/lib/public/campaigns')return {getPublicCampaign:async()=>({organization_id:'org',products:[{productId:'123',variants:[{shopifyVariantId:'345'}]}]})}
  if(name==='@/lib/shopify/admin')return {toShopifyGid:(_,id)=>id,shopifyGraphQL:async()=>({nodes:[shopProduct]})}
  if(name==='./product-size-guide')return {getProductSizeGuide:()=>null,productDescriptionWithoutSizeGuide:()=>''}
  if(name==='@/lib/activity/client')return {recordActivity(){}}
  if(name==='./StoreDesignerArtwork')return {default:()=>null,__esModule:true}
  if(name==='@/components/storefront/BaseStorefront'||name==='./BaseStorefront')return {
    useCampaignCart:()=>({count:0}), CartDrawer:()=>null, money:String
  }
  if(name==='@/components/storefront/FloatingProductImage')return {FloatingProductImage:()=>null}
  if(name==='next/navigation')return {usePathname:()=>'/dashboard'}
  if(name==='next/link')return {default:({children,...props})=>React.createElement('a',props,children),__esModule:true}
  if(name==='next/image')return {default:({fill,priority,sizes,unoptimized,...props})=>React.createElement('img',props),__esModule:true}
  if(name.startsWith('@/')||name.startsWith('.')){
   const target=name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(file),name)
   for(const suffix of ['.tsx','.ts'])if(fs.existsSync(target+suffix))return load(target+suffix)
  }
  return Module.prototype.require.call(this,name)
 }
 mod._compile(babel.transformSync(fs.readFileSync(file,'utf8'),{filename:file,envName:'test',presets:[require('next/babel')],babelrc:false,configFile:false}).code,file)
 return mod.exports
}



const shopProduct={id:'123',title:'Sample tee',status:'ACTIVE',options:[{name:'color',values:['Black']}],
  variants:{nodes:[{id:'345',price:'29',inventoryPolicy:'CONTINUE',image:{url:'stale'},selectedOptions:[{name:'color',value:'Black'}]}]},
  builderRecord:{value:JSON.stringify({placementUpdatedAt:'today',previews:[
    {fit:'',color:'Black',url:'new-front',proofImages:{back:'new-back',front:'new-front'}}
  ]})},images:{nodes:[{url:'stale'}]}}
const StoreSectionsEditor=load('components/portal/StoreSectionsEditor.tsx').default
const Club=load('app/stores/play-manakoa/Volleyball.tsx').default
const products=['Polo','Tee','Hoodie'].map((title,i)=>({title,id:String(100+i),images:[],minPrice:25,maxPrice:25}))
const view={name:'Volleyball',slug:'manakoa-volleyball',storeUrl:'/stores/play-manakoa/volleyball',revision:0,sections:[],products}
const writes=[]
global.fetch=async (url,opts)=>{
  if(!opts?.body)return {ok:true,json:async()=>view}
  const body=JSON.parse(opts.body)
  writes.push(body)
  return {ok:true,json:async()=>({sections:body.sections,revision:1})}
}
const root=createRoot(document.querySelector('#app'))
const click=async el=>{assert(el);await act(async()=>{el.click()})}
const btn=label=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===label)
async function add(title,index){
  await click(btn('+ Add section'))
  const input=document.querySelector('input[type=text]')
  await act(async()=>{
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,title)
    input.dispatchEvent(new window.Event('input',{bubbles:true}))
  })
  await click(document.querySelectorAll('input[type=checkbox]')[index])
}
async function testArtworkCollections(){
  const Artwork=load('components/portal/StoreDesignerArtwork.tsx').default
  const context={organizationId:'org',campaignId:'volleyball'}
  const requests=[]
  let canDeleteCollections=false,confirmed=false,prompt=''
  let collections=[{name:'Team marks'},{name:'Empty'}]
  let graphics=[{id:'g',name:'Logo',url:'logo.png',collection_name:'Team marks',storefront_enabled:true}]
  window.confirm=message=>{prompt=message;return confirmed}
  global.fetch=async (url,opts)=>{
    if(!opts?.body)return {ok:true,json:async()=>({collections,graphics,canDeleteCollections})}
    const body=JSON.parse(opts.body)
    requests.push({url,method:opts.method,body})
    collections=collections.filter(c=>c.name!==body.collectionName)
    graphics=graphics.map(g=>g.collection_name===body.collectionName?{...g,collection_name:null}:g)
    return {ok:true,json:async()=>({ok:true})}
  }
  const render=()=>act(async()=>root.render(React.createElement(Artwork,{...context,key:String(canDeleteCollections),refreshVersion:0,autoPublish:true})))
  await render()
  await click(btn('Team marks'))
  assert.equal(btn('Delete collection'),undefined)
  canDeleteCollections=true
  await render()
  assert.equal(btn('Delete collection'),undefined)
  await click(btn('Team marks'))
  await click(btn('Delete collection'))
  assert.match(prompt,/Team marks/)
  assert.match(prompt,/Unfiled/i)
  assert.equal(requests.length,0)
  confirmed=true
  await click(btn('Delete collection'))
  assert.deepEqual(requests,[{url:'/api/portal/product-builder',method:'POST',body:{...context,action:'delete-artwork-collection',collectionName:'Team marks'}}])
  assert.equal(btn('Team marks'),undefined)
  assert.equal(btn('All artwork').getAttribute('aria-pressed'),'true')
  assert.equal(document.querySelector('.artwork-card select').value,'')
  assert.ok(document.querySelector('.artwork-card input[name=storefront]').checked)
  assert.equal(document.querySelector('option[value="Team marks"]'),null)
  await click(btn('Empty'))
  await click(btn('Delete collection'))
  assert.equal(requests[1].body.collectionName,'Empty')
  assert.equal(btn('Empty'),undefined)
  assert.ok(document.querySelector('.artwork-card img[alt=Logo]'))
  console.log('PASS: only admins can delete selected collections, cancellation, empty collections and preserved artwork.')
}
;(async()=>{
  await act(async()=>root.render(React.createElement(StoreSectionsEditor,{campaignId:'active',organizationId:'owner'})))
  await add('Shirts',1)
  await add('Warm layers',2)
  await click(document.querySelector('[aria-label="Move Warm layers up"]'))
  assert.equal(writes.length,0)
  await click(btn('Save sections'))
  assert.equal(writes.length,1)
  assert.deepEqual(writes[0].sections.map(s=>[s.title,s.productIds]),[['Warm layers',['102']],['Shirts',['101']]])
  assert.match(document.body.textContent,/Sections saved/)
  await click(btn('Remove section'))
  await click(btn('Discard changes'))
  assert.equal(writes.length,1)
  const campaign={...view,storefront_sections:writes[0]}
  await act(async()=>root.render(React.createElement(Club,{campaign,designerPromo:'Design a shirt'})))
  const links=[...document.querySelectorAll('nav[aria-label="Shop by section"] a')]
  assert.equal(links.length,3)
  assert.deepEqual(links.map(link=>document.getElementById(link.hash.slice(1)).querySelector('h3').textContent),['Warm layers','Shirts','More gear'])
  assert.deepEqual(links.map(link=>document.getElementById(link.hash.slice(1)).querySelector('.mk-product-meta button').textContent),['Hoodie','Tee','Polo'])
  await act(async()=>root.render(React.createElement(Club,{campaign:view})))
  assert.equal(document.querySelectorAll('article').length,3)
  assert.equal(document.querySelector('nav[aria-label="Shop by section"]'),null)
  const gated={...view,products:products.map((p,i)=>({...p,release:{rule:i===0?{exclusive:true}:{total:2},used:{S:2}}}))}
  await act(async()=>root.render(React.createElement(Club,{campaign:gated})))
  await click(document.querySelector('.mk-product-art'))
  assert.match(document.querySelector('[role=dialog]').textContent,/player account/)
  await click(btn('Keep shopping'))
  await click(document.querySelectorAll('.mk-product-art')[1])
  assert.match(document.querySelector('[role=dialog]').textContent,/Sold out/)
  await click(btn('Keep shopping'))
  console.log('PASS: signed-out exclusives and sold-out releases show accessible dialogs.')
  const {MacacStorefront}=load('components/storefront/MacacStorefront.tsx')
  const macac={...campaign,name:'MACAC',slug:'macac',storeUrl:'/stores/macac',
    products:[...products,{id:'103',title:'Conference cap',images:[],minPrice:20,maxPrice:20}]}
  global.fetch=async()=>({ok:true,json:async()=>macac})
  await act(async()=>root.render(React.createElement(StoreSectionsEditor,{campaignId:'macac',organizationId:'org'})))
  assert.equal(document.querySelector('a[target="_blank"]').getAttribute('href'),'/stores/macac')
  const showMacac=async campaign=>act(async()=>root.render(React.createElement(MacacStorefront,{campaign})))
  await showMacac(macac)
  const jumps=[...document.querySelectorAll('nav[aria-label="Shop by section"] a')]
  assert.deepEqual(jumps.map(a=>document.getElementById(a.hash.slice(1)).querySelector('h3').textContent),['Warm layers','Shirts','More gear'])
  const titles=()=>[...document.querySelectorAll('.macac-card-meta button')].map(b=>b.textContent)
  assert.deepEqual(titles(),['Hoodie','Tee','Polo','Conference cap'])
  await click(btn('Accessories'))
  assert.deepEqual(titles(),['Conference cap'])
  await click(btn('All pieces'))
  await showMacac({...macac,storefront_sections:{revision:2,sections:[]}})
  assert.equal(document.querySelector('nav[aria-label="Shop by section"]'),null)
  assert.deepEqual(titles(),['Polo','Tee','Hoodie','Conference cap'])
  await showMacac(null)
  assert.equal(document.querySelectorAll('.macac-card').length,0)
  assert.equal(document.querySelector('.macac-feature,.macac-bag,.macac-filters'),null)
  assert.match(document.querySelector('#macac-collection').textContent,/Collection coming soon/)
  console.log('PASS: MACAC store link, section jumps, unassigned catalog, filters and an empty prelaunch collection.')
  const Builder=load('components/portal/MacacProductBuilder.tsx').default
  const exampleRecord={campaignId:'flag',draftId:'draft',pricing:[{sourceVariantId:'v1',base:10,price:20}],pricingVersion:3,
    design:{shopifyProductId:'source',shopifyVariantId:'v1',garmentColor:'Black',proofImages:{front:'old'}}}
  const example={id:'hoodie',title:'Shared hoodie',record:exampleRecord,canAdjust:true,status:'ACTIVE',revision:'r1',image:'old',
    assignedStores:['Volleyball','Flag Football'],liveStores:['Volleyball','Flag Football'],destination:'both'}
  const goods=[example,{...example,id:'tee',status:'DRAFT',title:'Volleyball tee',assignedStores:['Volleyball'],liveStores:[],destination:'volleyball'},
    {...example,id:'extra',title:'Cap',assignedStores:[],liveStores:[],destination:''}]
  const choices=[
    {id:'blank',title:'Adult hoodie',cardImage:{url:'shirt.webp'},basePrice:{base:29.47,varies:true}},
    {id:'child',title:'Youth hoodie',featuredImage:{url:'youth.webp'},basePrice:{base:24.7,varies:false}},
    {id:'unknown',title:'No price yet',basePrice:null}
  ]
  const changes=[],sent=[],pricingWrites=[]
  global.fetch=async (url,opts)=>{
    if(url.includes('/portal/customer-pricing')){
      if(opts.body)pricingWrites.push(JSON.parse(opts.body))
      return {ok:true,json:async()=>({name:'Volleyball',kind:opts.body?'fixed':'off',units:opts.body?500:0,revision:pricingWrites.length})}
    }
    if(url.includes('catalog=1'))return {ok:true,json:async()=>({locationFee:5,products:choices,totalCount:3})}
    if(url.includes('featured=1'))return {ok:true,json:async()=>({products:[]})}
    if(!opts?.body)return {ok:true,json:async()=>({collections:[],products:goods})}
    changes.push(JSON.parse(opts.body))
    return {ok:true,json:async()=>({ok:true,revision:'r2',record:{...exampleRecord,previews:[{url:'new'}]}})}
  }
  const editor={postMessage:(data,origin)=>sent.push({data,origin})}
  let target
  window.open=url=>{target=new URL(url);return editor}
  await act(async()=>root.render(React.createElement(Builder,{campaignId:'volleyball',organizationId:'org',storeName:'Play Manakoa'})))
  const list=document.querySelectorAll('.mb-catalog:not(.mb-created) article')
  assert.equal(list.length,3)
  assert.match(list[0].querySelector('img').nextElementSibling.textContent,/Base from\s*\$29.47Includes 1 print location/)
  assert.match(list[1].querySelector('img').nextElementSibling.textContent,/Base price\s*\$24.70/)
  assert.match(list[2].textContent,/Base price unavailable/)
  assert.match(document.body.textContent,/Each additional location adds \$5.00/)
  assert.equal(target,undefined)
  await click(btn('Featured items'))
  await click(btn('Search garments'))
  assert.equal(document.querySelector('.featured-results article img').nextElementSibling.querySelector('b').textContent,'$29.47')
  assert.equal(changes.length,0)
  console.log('PASS: manager catalog and featured search display formatted base prices below photos before a product is selected.')
  assert.equal(btn('Customer pricing'),undefined)
  await act(async()=>root.render(React.createElement(Builder,{canSetPricing:true,campaignId:'volleyball',organizationId:'org',storeName:'Play Manakoa'})))
  await click(btn('Customer pricing'))
  const pricingInput=async value=>act(async()=>{
    const input=document.querySelector('.mb-pricing-grid form input')
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,value)
    input.dispatchEvent(new window.Event('input',{bubbles:true}))
  })
  await click(btn('Percentage'))
  await pricingInput('20')
  const values=()=>[...document.querySelectorAll('.mb-pricing-example dd')].map(el=>el.textContent)
  assert.deepEqual(values(),['$6.00','$36.00','$4.50','$1.50'])
  await click(btn('Dollars per item'))
  assert.ok(btn('Save customer pricing').disabled)
  await pricingInput('5')
  assert.deepEqual(values(),['$5.00','$35.00','$3.75','$1.25'])
  assert.equal(pricingWrites.length,0)
  await click(btn('Save customer pricing'))
  assert.deepEqual(pricingWrites,[{organizationId:'org',campaignId:'volleyball',revision:0,kind:'fixed',amount:'5'}])
  assert.match(document.body.textContent,/Customer pricing saved for Volleyball/)
  await click(btn('No markup'))
  assert.deepEqual(values(),['$0.00','$30.00','$0.00','$0.00'])
  console.log('PASS: customer pricing tab, admin visibility, per-garment previews and saving the selected store only.')
  await click(btn('Created products'))
  const cards=[...document.querySelectorAll('.mb-created article')]
  assert.equal(cards.length,3)
  assert.deepEqual([...cards[0].querySelectorAll('.mb-store-list span')].map(i=>i.textContent),example.assignedStores)
  assert.match(cards[1].textContent,/Draft · Assigned storeVolleyball/)
  assert.match(cards[2].textContent,/No store assigned/)
  await click(btn('Adjust artwork'))
  assert.equal(target.pathname,'/design/placement')
  const nonce=target.searchParams.get('fundraiserNonce')
  const deliver=async (data,origin=target.origin)=>act(async()=>{
    const evt=new window.Event('message')
    Object.assign(evt,{origin,source:editor,data:{nonce,...data}})
    window.dispatchEvent(evt)
  })
  await deliver({type:'fc:placement-ready'},'https://wrong.example')
  await deliver({type:'fc:placement-ready',nonce:'stale'})
  assert.equal(sent.length,0)
  await deliver({type:'fc:placement-ready'})
  assert.equal(sent[0].origin,target.origin)
  assert.equal(sent[0].data.views.length,1)
  await deliver({type:'fc:placement-save',designId:'revision',layouts:[],productId:'wrong-product'})
  assert.equal(changes.length,1)
  assert.equal(changes[0].action,'update-placement')
  assert.equal(changes[0].campaignId,'flag')
  assert.equal(changes[0].productId,'hoodie')
  assert.equal(changes[0].revision,'r1')
  assert.equal(cards[0].querySelector('img').getAttribute('src'),'new')
  assert.equal(cards[1].querySelector('img').getAttribute('src'),'old')
  assert.equal(sent.at(-1).data.ok,true)
  await deliver({type:'fc:placement-save',layouts:[]})
  assert.equal(changes.length,1)
  await click(btn('Review product'))
  assert.equal(document.querySelector('.mb-fields select').value,'both')
  console.log('PASS: created product badges, popup handoff, same-product artwork revision, card refresh and both club selection.')
  // Use the real admin component and browser handoff, with no network or Shopify writes.
  let macacAdmin=false
  const macacSaves=[]
  const item={...example,title:'Conference polo',description:'Original',updatedAt:'t1',assignedStores:['MACAC'],liveStores:['MACAC'],
    record:{...exampleRecord,collectionId:'gid://shopify/Collection/99',campaignId:'macac',design:{...exampleRecord.design,designId:'DD-old'}}}
  const reply=data=>({ok:true,json:async()=>data})
  global.fetch=async (url,opts)=>{
    if(url.includes('catalog=1'))return reply({locationFee:5,products:choices})
    if(url.includes('graphics=1'))return reply({graphics:[]})
    if(!opts?.body)return reply({canRemoveProducts:macacAdmin,products:[item],collections:[{shopify_collection_id:'99',title:'MACAC'}]})
    const write=JSON.parse(opts.body)
    macacSaves.push(write)
    if(write.action==='quote')return reply({prices:[{sourceVariantId:'v1',title:'Black / S',base:11,price:11}]})
    item.record.design=write.design
    item.title=write.title
    return reply({ok:true,productId:item.id,status:item.status})
  }
  const macacBuilder=()=>React.createElement(Builder,{key:'macac-'+macacAdmin,canSetPricing:macacAdmin,campaignId:'macac',organizationId:'org',storeName:'MACAC'})
  await act(async()=>root.render(macacBuilder()))
  await click(btn('Created products'))
  assert(!btn('Edit product')&&!btn('Store sections'))
  macacAdmin=true
  await act(async()=>root.render(macacBuilder()))
  assert(btn('Store sections')&&btn('Customer pricing'))
  await click(btn('Created products'))
  await click(btn('Edit product'))
  assert(btn('Sync with storefront')&&!btn('Publish to MACAC'))
  assert.equal(document.querySelector('.mb-fields textarea').value,'Original')
  assert.equal(document.querySelector('.mb-fields select'),null)
  await click(btn('Edit design, colors & fits'))
  assert.equal(target.searchParams.get('fundraiserEdit'),'1')
  const editNonce=target.searchParams.get('fundraiserNonce')
  await deliver({type:'fc:graphics-request',nonce:editNonce})
  assert.equal(sent.at(-1).data.savedDesign.designId,'DD-old')
  const changedDesign={...item.record.design,designId:'DD-new',proofImages:{front:'revised'}}
  await deliver({type:'fc:design-export',nonce:'wrong',design:changedDesign})
  assert.equal(macacSaves.length,0)
  await deliver({type:'fc:design-export',nonce:editNonce,design:changedDesign})
  assert.equal(macacSaves[0].action,'quote')
  assert.equal(document.querySelector('input[aria-label="Starting selling price"]').value,'20')
  assert.equal(document.querySelector('.mb-proofs img').getAttribute('src'),'revised')
  assert(btn('Sync with storefront').disabled)
  const title=document.querySelector('.mb-fields input')
  await act(async()=>{
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(title,'Annual conference polo')
    title.dispatchEvent(new window.Event('input',{bubbles:true}))
  })
  window.confirm=()=>true
  await click(btn('Save changes to active product'))
  assert.equal(macacSaves.length,2)
  assert.equal(macacSaves[1].action,'update-design')
  assert.equal(macacSaves[1].title,'Annual conference polo')
  assert.equal(macacSaves[1].productId,item.id)
  assert.equal(macacSaves[1].revision,item.revision)
  assert.equal(macacSaves[1].updatedAt,item.updatedAt)
  assert.equal(macacSaves[1].draftId,item.record.draftId)
  assert(!btn('Sync with storefront').disabled)
  console.log('PASS: MACAC admin and manager controls, saved design handoff, proof replacement, base refresh, price retention and same-product save.')
  const {getCampaignStorefront}=load('lib/public/storefront.ts')
  for(const slug of ['manakoa-volleyball','manakoa-flag-football']){
    const shop=await getCampaignStorefront(slug)
    assert.deepEqual(shop.products[0].images.map(i=>i.url),['new-front','new-back'])
    assert.equal(shop.products[0].variants[0].image.url,'new-front')
  }
  console.log('PASS: both stores show the updated cover and back for a legacy lowercase color without a Fit option.')
  await testArtworkCollections()
  await act(()=>root.unmount())
  console.log('PASS: create sections, select items, reorder, save, discard, jump links and fallback grid.')
})().catch(e=>{console.error(e);process.exitCode=1})
