const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const {stripTypeScriptTypes}=require('node:module')
function load(path,imports){const exports={};let source=stripTypeScriptTypes(fs.readFileSync(path,'utf8'));const names=[...source.matchAll(/export (?:async )?(?:function|const) (\w+)/g)].map(m=>m[1]);source=source.replace(/^import 'server-only'$/m,'').replace(/import \{([^}]+)\} from '([^']+)'/g,(_,names,path)=>'const {'+names+'}=require('+JSON.stringify(path)+')').replace(/export /g,'')+'\n'+names.map(n=>'exports.'+n+'='+n+';').join('\n');vm.runInNewContext(source,{exports,require:name=>imports[name],process,console:{...console,error:()=>{}},URL,Headers,AbortSignal,Buffer,Error,fetch:imports.fetch||fetch});return exports}
const brands=load('lib/branding/product-builder.ts',{})
const helpers=load('lib/portal/product-builder.ts',{})
const blanks=load('lib/portal/manakoa-blanks.ts',{})
assert.equal(helpers.catalogImageUrl('/catalog-cutouts/test.webp'),'https://detroit-design-studio.vercel.app/catalog-cutouts/test.webp')
assert.equal(helpers.catalogImageUrl('https://cdn.shopify.com/test.jpg'),'https://cdn.shopify.com/test.jpg')
assert.equal(helpers.catalogImageUrl('javascript:alert(1)'),null)
const catalogRange=(min,max=min)=>({priceRange:{minVariantPrice:{amount:min,currencyCode:'USD'},maxVariantPrice:{amount:max,currencyCode:'USD'}}})
const single=helpers.catalogBasePrice(catalogRange('19.70'),5)
assert.equal(single.base,24.70)
assert.equal(single.varies,false)
const mixed=helpers.catalogBasePrice({...catalogRange('24.47','33.95'),cost:11.66},5)
assert.equal(mixed.base,29.47)
assert.equal(mixed.varies,true)
assert.equal(helpers.catalogBasePrice(catalogRange('24.47'),6.25).base,30.72)
assert.equal(helpers.catalogBasePrice(catalogRange('24.47'),5,2).base,34.47)
assert.equal(helpers.catalogBasePrice(catalogRange('19.70'),5,2).base,29.70)
for(const bad of [null,undefined,true,'',' ','N/A','-1',10000])assert.equal(helpers.catalogBasePrice(catalogRange(bad),5),null)
assert.equal(helpers.catalogBasePrice({priceRange:{minVariantPrice:{amount:'24.47',currencyCode:'CAD'}}},5),null)
const card=helpers.normalizeCatalogProduct({id:'p',cardImage:{url:'/catalog-cutouts/test.webp'},featuredImage:{url:'https://cdn.shopify.com/test.jpg'}})
assert.equal(card.cardImage.url,'https://detroit-design-studio.vercel.app/catalog-cutouts/test.webp')
assert.equal(card.featuredImage.url,'https://cdn.shopify.com/test.jpg')
assert.deepEqual(JSON.parse(JSON.stringify(helpers.contributionPrice('12',2,30,5))),{customizerPrice:22,base:22,price:30,donation:6})
assert.throws(()=>helpers.contributionPrice(12,2,21.99,5))
assert.deepEqual(JSON.parse(JSON.stringify(helpers.contributionPrice('10.24',1,20,5))),{customizerPrice:15.24,base:15.24,price:20,donation:3.57})
assert.equal(helpers.contributionPrice(10,1,15.01,5).donation,0.01,'Round the 75% share to cents')
for(const bad of [null,'',NaN,Infinity])assert.throws(()=>helpers.contributionPrice(12,2,bad,5))
assert.throws(()=>helpers.assetUrl('https://localhost/art.png'))
assert.throws(()=>helpers.assetUrl('https://cdn.shopify.com@localhost/art.png'))
assert.throws(()=>helpers.assetUrl('http://test.supabase.co/art.png'))
let denied=false,slug='macac',existing=null,savedInput=null,syncs=0,ruleUpdate=null,paginate=false,deniedWrite=false,clears=0,grantedScopes=['read_products'],catalogUrl=null,graphicSaved=null
let canRemoveProducts=true,removalWrites=[],archiveCalls=0,cleanupFailure=false
const collection='gid://shopify/Collection/99'
let syncedCampaigns=[],denyFlag=false
let liveListings=[]
function dbQuery(table){let update,deleted=false;const filters={};const q={select:()=>q,in:()=>q,range:()=>q,eq:(key,value)=>{filters[key]=value;graphicFilters.push([key,value]);return q},is:(key,value)=>{graphicFilters.push([key,value]);return q},order:()=>q,limit:()=>q,delete:()=>{deleted=true;return q},upsert:value=>{graphicSaved=value;return q},single:async()=>({data:{slug},error:null}),maybeSingle:async()=>{if(update)graphicUpdate=update;return {data:table==='campaigns'?{id:filters.slug==='manakoa-flag-football'?'flag':'campaign'}:missingGraphic?null:{slug},error:null}},update:value=>{update=value;return q},then:resolve=>{if(update)ruleUpdate=update;if(update||deleted)removalWrites.push({table,update,deleted,filters:[...graphicFilters]});if(cleanupFailure&&table==='campaign_products')return resolve({data:null,error:{message:'Database unavailable'}});resolve({data:table==='campaign_products'?liveListings:table==='campaign_shopify_collections'?[{shopify_collection_id:filters.campaign_id==='flag'?'100':'99',title:'Collection'}]:table==='organization_graphics'?[{id:'g',name:'MACAC Logo',url:'https://xdlgfhoirpcivtxlxmec.supabase.co/storage/v1/object/public/design-assets/artwork/logo.png'}]:[],error:null})}};return q}
let graphicFilters=[],graphicUpdate=null,missingGraphic=false
const db={from:dbQuery}
let changedSku=false,priceWrite=null
let placementsWritten=0,writes=0,staleSnapshot=false,externalVariant=false,syncFailure=false
const hatId='gid://shopify/Product/4'
const hatVariant=n=>'gid://shopify/ProductVariant/4'+n
const usd=amount=>({amount,currencyCode:'USD'})
let hatCost=usd('5.36')
let hatType='Caps'
async function gql(query,variables){
  if(query.includes('mutation BuilderPlacement')){
    const [field]=variables.fields
    assert.equal(field.ownerId,existing.id)
    assert.equal(field.key,'record')
    assert.equal(field.compareDigest,existing.metafield.compareDigest)
    placementsWritten++
    existing.metafield={value:field.value,compareDigest:'saved-'+placementsWritten}
    return {metafieldsSet:{metafields:[existing.metafield],userErrors:[]}}
  }
  if(query.includes('ManakoaBlanks'))return {nodes:variables.ids.slice().reverse().map(id=>{
    const n=id.split('/').pop(),youth=n==='21',women=n==='31'
    if(['41','42','43'].includes(n))return {id,product:{id:hatId,title:'Team Flex',vendor:'Nike',tags:['SanMar'],styleId:{value:'C400'}},
      sku:'CAP-'+n[1],inventoryItem:{unitCost:n==='41'?hatCost:n==='42'?usd('8.64'):usd('7.50')},
      selectedOptions:[{name:'Color',value:n==='43'?'White':'Black'},{name:'Size',value:n==='42'?'L':'M'}]}
    const product={id:'gid://shopify/Product/'+(youth?2:women?3:1),vendor:youth?'Gildan':'Nike',title:'Catalog Tee',
      supplier:{value:youth?'S&S Activewear':'Sanmar'},styleId:{value:youth?'11196':women?'DV7312':'DV7299'},
      styleName:youth?{value:'65000B'}:null,tags:['miniOrange']}
    return {id,product,sku:changedSku?'changed':(youth?'YOUTH-':women?'WOMEN-':'BLANK-')+n,
      inventoryItem:{unitCost:n==='3'?null:{amount:youth?'3.44':n==='2'?'19.26':'18.26',currencyCode:'USD'}},
      selectedOptions:[{name:'Colour',value:women||n==='3'?'White':'Black'},{name:'Size',value:youth?'YM':women?'M':n==='2'?'2XL':'S'}]}
  })}
  if(query.includes('ManakoaPrices')){
    priceWrite=variables.variants
    return {productVariantsBulkUpdate:{productVariants:priceWrite,userErrors:[]}}
  }
  if(query.includes('ManakoaPriceRecord')){
    assert.equal(variables.fields.length,1);assert.equal(variables.fields[0].key,'record')
    if(variables.fields[0].compareDigest)assert.equal(variables.fields[0].compareDigest,existing.metafield.compareDigest)
    existing.metafield.value=variables.fields[0].value
    existing.metafield.compareDigest='digest-'+(++writes)
    existing.updatedAt='time-'+writes
    return {metafieldsSet:{userErrors:[]}}
  }
  if(query.includes('BuilderPermissions'))return {currentAppInstallation:{app:{title:'Connected test app',apiKey:'public-client-id'},accessScopes:grantedScopes.map(handle=>({handle}))}}
  if(query.includes('MacacPublishedSizes')||query.includes('MacacExistingItem')){
    assert.equal(variables.id,existing.id)
    const nodes=JSON.parse(existing.metafield.value).pricing.map((p,i)=>({id:'gid://shopify/ProductVariant/'+(100+i),sku:externalVariant?'external':p.sku}))
    const pageInfo={hasNextPage:false}
    return {product:{updatedAt:staleSnapshot?'edited':existing.updatedAt,status:existing.status,metafield:existing.metafield,variants:{pageInfo,nodes},
      media:{pageInfo,nodes:[{id:'proof',alt:existing.title+' — front'},{id:'extra',alt:'Product details'}]},
      metafields:{pageInfo,nodes:[{id:'custom-id',key:'custom',namespace:'external',type:'single_line_text_field',value:'Keep me'}]}}}
  }
  if(query.includes('BuilderDraft'))return {products:{nodes:existing?[existing]:[]}}
  if(query.includes('BuilderSavedVariants'))return {product:{options:[{name:'Color'},{name:'Size'}],variants:{pageInfo:{hasNextPage:false},nodes:JSON.parse(existing.metafield.value).pricing.map((p,i)=>({id:'gid://shopify/ProductVariant/'+(100+i),sku:p.sku,selectedOptions:[{name:'Color',value:'Black'},{name:'Size',value:i?'2XL':'S'}]}))}}}
  if(query.includes('BuilderCatalog'))return {collections:{nodes:[{id:collection,handle:'customizable-apparel'}]}}
  if(query.includes('BuilderSource')&&variables.id===hatId){
    const more=!!variables.after
    assert.match(query,/unitCost/)
    if(!more)assert.match(query,/productType/)
    const variant=(n,color,size,unitCost)=>({id:hatVariant(n),sku:'CAP-'+n,price:'36.00',inventoryItem:{unitCost},
      selectedOptions:[{name:'Color',value:color},{name:'Size',value:size}]})
    return {product:{id:hatId,title:'Team Flex',productType:hatType,status:'ACTIVE',inCollection:true,options:[{name:'Color'},{name:'Size'}],
      variants:{pageInfo:{hasNextPage:!more,endCursor:more?'end':'hat-page-2'},
        nodes:more?[variant(2,'Black','L',usd('8.64')),variant(3,'White','M',usd('7.50'))]:[variant(1,'Black','M',hatCost)]}}}
  }
  if(query.includes('BuilderSourcePage'))return {product:{variants:{pageInfo:{hasNextPage:false,endCursor:'end'},nodes:[{id:'gid://shopify/ProductVariant/4',price:'14',selectedOptions:[{name:'Color',value:'Black'},{name:'Size',value:'3XL'}],sku:'BLANK-4'}]}}}
  if(query.includes('BuilderSource')&&variables.id==='gid://shopify/Product/2')return {product:{
    id:variables.id,title:'Youth Tee',productType:'T-Shirts',status:'ACTIVE',inCollection:true,options:[{name:'Colour'},{name:'Size'}],
    variants:{pageInfo:{hasNextPage:false},nodes:[{id:'gid://shopify/ProductVariant/21',price:'8',sku:'YOUTH-21',inventoryItem:{unitCost:usd('3.44')},selectedOptions:[{name:'Colour',value:'Black'},{name:'Size',value:'YM'}]}]}
  }}
  if(query.includes('BuilderSource')&&variables.id==='gid://shopify/Product/3')return {product:{
    id:variables.id,title:'Women’s Tee',status:'ACTIVE',inCollection:true,options:[{name:'Color'},{name:'Size'}],
    variants:{pageInfo:{hasNextPage:false},nodes:[{id:'gid://shopify/ProductVariant/31',price:'11',sku:'WOMEN-31',selectedOptions:[{name:'Color',value:'White'},{name:'Size',value:'M'}]}]}
  }}
  if(query.includes('BuilderSource'))return {product:{id:'gid://shopify/Product/1',title:'Tee',status:'ACTIVE',inCollection:true,options:[{name:'Color'},{name:'Size'}],variants:{pageInfo:{hasNextPage:paginate,endCursor:paginate?'next':null},nodes:[['1','Black','S',10],['2','Black','2XL',12],['3','White','S',10]].map(([id,color,size,price])=>({id:'gid://shopify/ProductVariant/'+id,price:String(price),selectedOptions:[{name:'Color',value:color},{name:'Size',value:size}],sku:'BLANK-'+id}))}}}
  if(query.includes('BuilderVisibility')){
    existing.metafield.value=variables.metafields[0].value
    return {metafieldsSet:{userErrors:[]}}
  }
  if(query.includes('BuilderProduct')){
    if(deniedWrite)throw new Error('Shopify GraphQL ACCESS_DENIED write_products access scope')
    if(variables.identifier.id)assert.equal(variables.identifier.id,existing.id)
    savedInput=variables.input
    existing={id:'gid://shopify/Product/100',handle:savedInput.handle||existing?.handle,status:existing?.status||'DRAFT',
      title:savedInput.title,description:savedInput.descriptionHtml,updatedAt:'time-'+(++writes),
      metafield:{value:savedInput.metafields[0].value,compareDigest:'digest-'+writes}}
    return {productSet:{product:existing,userErrors:[]}}
  }
  if(query.includes('BuilderMedia'))return {product:{media:{nodes:[{status:'READY'}]}}}
  if(query.includes('BuilderChannels'))return {publications:{nodes:[{id:'gid://shopify/Publication/4',name:'Online Store'}]}}
  if(query.includes('BuilderPublish'))return {publishablePublish:{userErrors:[]}}
  if(query.includes('BuilderActivate')){if(variables.product.status==='ARCHIVED')archiveCalls++;Object.assign(existing,variables.product,{updatedAt:'time-'+(++writes)});return {productUpdate:{product:{id:existing.id,status:existing.status},userErrors:[]}}}
  if(query.includes('BuilderAssignment'))return {product:{inCollection:false}}
  if(query.includes('BuilderAssign'))return {collectionAddProducts:{userErrors:[]}}
  throw new Error('Unexpected query: '+query)
}
const sales=load('lib/portal/manakoa-sale.ts',{})
const sample={pricing:[{sku:'M',title:'M',base:15,price:25,sourceVariantId:'1'}]}
assert.equal(sales.salePlan(sample,'percent','20',{})[0].next,20)
assert.equal(sales.salePlan(sample,'dollars','3',{})[0].next,22)
assert.throws(()=>sales.salePlan(sample,'percent','60',{}))
assert.equal(sales.salePlan(sample,'originals','',{M:'30'})[0].next,25)
const running={...sample,manakoaSale:{regular:{M:30}}}
assert.throws(()=>sales.salePlan(running,'percent','10',{}))
assert.equal(sales.salePlan(running,'end','',{})[0].next,30)
const route=load('app/api/portal/product-builder/route.ts',{
  '@/lib/portal/manakoa-sale':sales,
  '@/lib/prints/spec':load('lib/prints/spec.ts',{}),
  '@/lib/prints/assets':{checkPrintFile:async(url,kind,org)=>{
    if(org!=='org'||url!=='https://test.supabase.co/'+kind+'.png')throw Error('Invalid asset')
    return url
  }},
  '@/lib/portal/saved-products':load('lib/portal/saved-products.ts',{}),
  'next/cache':{revalidateTag:(tag,options)=>{assert.equal(tag,'builder-proofs-org');assert.equal(options.expire,0)}},
  '@/lib/portal/manakoa-blanks':blanks,
  '@/lib/portal/featured-products':{storeFeaturedProducts:async()=>[]},
  '@/lib/artwork/placement':load('lib/artwork/placement.ts',{}),
  fetch:async url=>{catalogUrl=new URL(url);return {ok:true,json:async()=>({products:[{id:'p',title:'Jacket',...catalogRange('24.47','33.95'),cardImage:{url:'/catalog-cutouts/jacket.webp'},featuredImage:{url:'https://cdn.shopify.com/jacket.jpg'}}],categories:[{id:'outerwear'}],vendors:['Nike'],totalCount:1})}},
  'next/server':{NextResponse:{json:(value,init)=>({value,status:init?.status||200})}},
  '@/lib/portal/authorize-campaign':{authorizeCampaignManagement:async id=>denied||denyFlag&&id==='flag'?{ok:false,status:403,error:'Denied'}:{ok:true,db,campaign:{id,organization_id:'org'},actorId:'manager',canRemoveProducts,canDeleteArtworkCollections:canRemoveProducts}},
  '@/lib/shopify/admin':{shopifyGraphQL:gql,stripShopifyGid:value=>value.split('/').pop(),clearShopifyAccessToken:()=>{clears++}},
  '@/lib/shopify/sync-collection':{collectionGid:value=>value.startsWith('gid:')?value:'gid://shopify/Collection/'+value,syncCollection:async(id)=>{if(syncFailure)throw Error('sync failed');syncs++;syncedCampaigns.push(id)}},
  '@/lib/portal/product-builder':helpers,
  '@/lib/branding/product-builder':brands,
})
let authUser={id:'user'},authPin=null,memberRole='admin',platformAdmin=false,assigned=true
const authDb={from:table=>{const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:table==='campaigns'?{id:'campaign',organization_id:'org'}:table==='platform_admins'?(platformAdmin?{user_id:'user'}:null):table==='organization_members'?{role:memberRole}:null,error:null}),single:async()=>({data:{require_details:false},error:null})};return q}}
const campaignAccess=load('lib/portal/authorize-campaign.ts',{
  './collection-access':{assignedCampaignIds:async()=>assigned?['campaign']:[]},
  '@/lib/supabase/server':{createClient:async()=>({auth:{getUser:async()=>({data:{user:authUser}})}})},
  '@/lib/supabase/admin':{createAdminClient:()=>authDb},
  '@/lib/pin-auth':{getPortalPinSession:async()=>authPin},
})
const draftId='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
const design={designId:'saved-design',shopifyProductId:'gid://shopify/Product/1',shopifyVariantId:'gid://shopify/ProductVariant/1',garmentColor:'Black',proofImages:{front:'https://test.supabase.co/proof.png'},placements:{front:{decorationMethod:'Printing',objects:[{type:'image'}]}},artworkFiles:['https://test.supabase.co/original.png']}
const base={organizationId:'org',campaignId:'campaign',draftId,title:'MACAC Tee',retailPrices:{'gid://shopify/ProductVariant/1':25,'gid://shopify/ProductVariant/2':28},collectionId:'99',design}
async function send(body,origin='https://www.fundraisercommand.com'){return route.POST({url:'https://www.fundraisercommand.com/api/portal/product-builder',headers:new Headers({origin}),json:async()=>({...base,...body})})}
;(async()=>{
  for(const role of ['owner','admin','manager']){
    memberRole=role;const access=await campaignAccess.authorizeCampaignManagement('campaign','org');assert.equal(access.ok,true);assert.equal(access.canRemoveProducts,role!=='manager');assert.equal(access.canDeleteArtworkCollections,role!=='manager')
  }
  memberRole='viewer';assert.equal((await campaignAccess.authorizeCampaignManagement('campaign','org')).ok,false)
  memberRole='admin';assigned=false;assert.equal((await campaignAccess.authorizeCampaignManagement('campaign','org')).ok,false);assigned=true
  authUser=null;
  for(const role of ['owner','admin','manager']){
    authPin={organizationId:'org',role,campaignIds:['campaign'],credentialId:'pin'};const access=await campaignAccess.authorizeCampaignManagement('campaign','org');assert.equal(access.ok,true);assert.equal(access.canRemoveProducts,role!=='manager');assert.equal(access.canDeleteArtworkCollections,role!=='manager')
  }
  authPin={organizationId:'foreign',role:'admin',campaignIds:['campaign']};assert.equal((await campaignAccess.authorizeCampaignManagement('campaign','org')).ok,false)
  authPin=null;authUser={id:'user'};memberRole='viewer';platformAdmin=true;const platformAccess=await campaignAccess.authorizeCampaignManagement('campaign','org');assert.equal(platformAccess.canRemoveProducts,true);assert.equal(platformAccess.canDeleteArtworkCollections,true);platformAdmin=false;memberRole='admin'
  const catalog=await route.GET({url:'https://www.fundraisercommand.com/api/portal/product-builder?organizationId=org&campaignId=campaign&catalog=1&category=outerwear&subcategory=vests&vendor=Nike&query=fleece'});assert.equal(catalog.status,200);assert.equal(catalogUrl.searchParams.get('category'),'outerwear');assert.equal(catalogUrl.searchParams.get('subcategory'),'vests');assert.equal(catalogUrl.searchParams.get('vendor'),'Nike');assert.equal(catalogUrl.searchParams.get('query'),'fleece');assert.equal(catalog.value.products[0].cardImage.url,'https://detroit-design-studio.vercel.app/catalog-cutouts/jacket.webp');assert.equal(catalog.value.totalCount,1)
  assert.equal(catalog.value.products[0].basePrice.base,helpers.contributionPrice('24.47',1,undefined,catalog.value.locationFee).base)
  assert.equal(catalog.value.products[0].basePrice.varies,true)
  const check=await route.GET({url:'https://www.fundraisercommand.com/api/portal/product-builder?organizationId=org&campaignId=campaign&refresh=1'});assert.equal(check.status,200);assert.equal(check.value.missingScopes.join(','),'write_products,read_publications,write_publications');assert.equal(clears,1)
  grantedScopes=['write_products','write_publications'];const writable=await route.GET({url:'https://www.fundraisercommand.com/api/portal/product-builder?organizationId=org&campaignId=campaign'});assert.equal(writable.value.missingScopes.length,0,'Write publication scope also permits publication reads');grantedScopes=['read_products']
  denied=true;assert.equal((await send({action:'save'})).status,403);denied=false
  slug='other';assert.equal((await send({action:'save'})).status,403);slug='macac'
  assert.equal((await send({action:'save'},'https://evil.example')).status,403)
  const gallery=await route.GET({url:'https://www.fundraisercommand.com/api/portal/product-builder?organizationId=org&campaignId=campaign&graphics=1'});assert.equal(gallery.value.graphics[0].name,'MACAC Logo')
  assert.equal(gallery.value.catalogPricing.locationFee,catalog.value.locationFee)
  assert.equal(gallery.value.catalogPricing.baseMultiplier,helpers.MACAC_BASE_MULTIPLIER)
  console.log('PASS catalog prices: existing quote formula, one placement, mixed sizes, fee configuration and missing prices.')
  denied=true;assert.equal((await send({action:'save-graphic',url:'https://xdlgfhoirpcivtxlxmec.supabase.co/storage/v1/object/public/design-assets/artwork/logo.png',name:'Logo'})).status,403);denied=false
  assert.equal((await send({action:'save-graphic',url:'https://cdn.shopify.com/foreign.png',name:'Wrong source'})).status,400)
  assert.equal((await send({action:'save-graphic',url:'https://xdlgfhoirpcivtxlxmec.supabase.co/storage/v1/object/public/design-assets/artwork/logo.png',name:'Uploaded logo'})).status,200);assert.equal(graphicSaved.organization_id,'org');assert.equal(graphicSaved.created_by,'manager')
  {
    const settings=()=>route.GET({url:'https://www.fundraisercommand.com/api/portal/product-builder?organizationId=org&campaignId=campaign&artwork-settings=1'})
    const remove={action:'delete-artwork-collection',collectionName:'Team logos'}
    const deletes=[]
    let failDelete=false
    db.from=table=>{
      if(table!=='store_artwork_collections')return dbQuery(table)
      const filters={}
      const q=dbQuery(table)
      q.delete=()=>{
        deletes.push(filters)
        q.eq=(key,value)=>{filters[key]=value;return q}
        q.maybeSingle=async()=>({
          data:filters.name==='Team logos'?{name:filters.name}:null,
          error:failDelete?{message:'Database error'}:null
        })
        return q
      }
      return q
    }
    slug='play-manakoa'
    canRemoveProducts=false
    assert.equal((await settings()).value.canDeleteCollections,false)
    assert.equal((await send(remove)).status,403)
    canRemoveProducts=true
    denied=true;assert.equal((await send(remove)).status,403);denied=false
    assert.equal((await send(remove,'https://evil.example')).status,403)
    assert.equal((await settings()).value.canDeleteCollections,true)
    for(const collectionName of [null,123,'','   ',' Team logos','a'.repeat(81)]){
      assert.equal((await send({...remove,collectionName})).status,400)
    }
    assert.equal(deletes.length,0)
    assert.equal((await send(remove)).status,200)
    assert.deepEqual(deletes,[{organization_id:'org',name:'Team logos'}])
    assert.equal((await send({...remove,collectionName:'Missing'})).status,404)
    failDelete=true
    assert.equal((await send(remove)).status,500)
    db.from=dbQuery
    slug='macac'
    console.log('PASS admin-only artwork collection deletion, organization scope, names and failure handling.')
  }
  const artworkBody={organizationId:'org',campaignId:'campaign',graphicId:draftId,name:'  Renamed logo  ',printWidth:3.5,placementNote:'Left chest',storefrontEnabled:true}
  async function artwork(method,body=artworkBody,origin='https://www.fundraisercommand.com') {return route[method]({url:origin==='https://evil.example'?'https://www.fundraisercommand.com/api/portal/product-builder':origin+'/api/portal/product-builder',headers:new Headers({origin}),json:async()=>body})}
  for(const method of ['PATCH','DELETE']){
    denied=true;assert.equal((await artwork(method)).status,403);denied=false
    assert.equal((await artwork(method,artworkBody,'https://evil.example')).status,403)
    assert.equal((await artwork(method,{...artworkBody,graphicId:'invalid'})).status,400)
    missingGraphic=true;assert.equal((await artwork(method)).status,404);missingGraphic=false
  }
  for(const name of ['', '   ', 'a'.repeat(181), 123])assert.equal((await artwork('PATCH',{...artworkBody,name})).status,400)
  graphicFilters=[];assert.equal((await artwork('PATCH')).status,200)
  assert.equal(graphicUpdate.name,'Renamed logo');assert.equal(graphicUpdate.print_width_inches,3.5)
  assert.ok(graphicFilters.some(([key,value])=>key==='organization_id'&&value==='org'))
  assert.ok(graphicFilters.some(([key,value])=>key==='deleted_at'&&value===null))
  graphicFilters=[];assert.equal((await artwork('DELETE')).status,200)
  assert.ok(graphicUpdate.deleted_at);assert.equal(graphicUpdate.storefront_enabled,false)
  assert.equal(graphicUpdate.url,undefined,'Deletion preserves original artwork assets')
  assert.ok(graphicFilters.some(([key,value])=>key==='organization_id'&&value==='org'))
  assert.ok(graphicFilters.some(([key,value])=>key==='id'&&value===draftId))
  const quote=await send({action:'quote'});assert.equal(quote.status,200);assert.equal(quote.value.prices.length,2);assert.equal(quote.value.prices[0].customizerPrice,15);assert.equal(quote.value.prices[0].base,15);assert.equal(quote.value.prices[0].price,25);assert.equal(quote.value.prices[0].donation,7.5);assert.equal(quote.value.prices[1].base,17);assert.equal(quote.value.prices[1].price,28);assert.equal(quote.value.prices[1].donation,8.25)
  assert.equal(savedInput,null,'Quotes must not create a product')
  {
    const logo={type:'Image',ddType:'image',left:100,top:105,scaleX:0.6,scaleY:0.6}
    const embroidered={decorationMethod:'Embroidery',objects:[logo]}
    const hat={...design,shopifyProductId:hatId,shopifyVariantId:hatVariant(1),placements:{front:embroidered}}
    assert.equal(helpers.validateDesign(hat),hat)
    assert.throws(()=>helpers.validateDesign({...hat,placements:{front:{...embroidered,decorationMethod:'Unknown'}}}),/supported decoration/)
    const retailPrices={[hatVariant(1)]:25,[hatVariant(2)]:28}
    const quoteHat=(extra={})=>send({action:'quote',design:hat,retailPrices,...extra})
    const result=await quoteHat({base:1,unitCost:0.01,locationFee:1})
    assert.equal(result.status,200,JSON.stringify(result.value))
    assert.deepEqual(Array.from(result.value.prices,p=>[p.base,p.price,p.donation]),[[17.36,25,5.73],[20.64,28,5.52]])
    assert.doesNotMatch(JSON.stringify(result.value),/unitCost|inventoryItem|5\.36|8\.64/)
    const twoSides={...hat,proofImages:{...hat.proofImages,back:'https://test.supabase.co/back.png'}}
    for(const [back,amount] of [[embroidered,17.36],[design.placements.front,22.36]]){
      const sides=await quoteHat({design:{...twoSides,placements:{front:embroidered,back}}})
      assert.equal(sides.status,200)
      assert.equal(sides.value.prices[0].base,amount,'Charge embroidery once per hat and printing per printed side')
    }
    for(const cost of [null,usd('0.00'),usd('-1.00'),usd('bad'),{amount:'5.36',currencyCode:'CAD'}]){
      hatCost=cost
      assert.equal((await quoteHat()).status,400,'Invalid unit cost must never fall back to the retail price')
    }
    hatCost=usd('5.36')
    hatType='Sweatshirts'
    const sweatshirt={...hat,productType:'Caps',productTitle:'Hat'}
    const stitched=await quoteHat({design:sweatshirt,retailPrices:{}})
    assert.equal(stitched.status,200,JSON.stringify(stitched.value))
    assert.equal(stitched.value.prices[0].base,45,'Shopify category controls pricing even if the client claims a hat')
    assert.equal((await send({action:'save',design:sweatshirt,retailPrices})).status,400,'Stale lower hat prices cannot save a sweatshirt')
    const text={type:'Text',ddType:'text',text:'Club'}
    const teeDesign={...design,placements:{front:embroidered}}
    for(const [objects,expected] of [[[text,text],15],[[logo],19],[[text,logo],19],[[{type:'Group',ddType:'word'}],19],[[{...text,src:design.artworkFiles[0]}],19]]){
      const row=await send({action:'quote',design:{...teeDesign,placements:{front:{...embroidered,objects}}}})
      assert.equal(row.status,200,JSON.stringify(row.value))
      assert.deepEqual(Array.from(row.value.prices,p=>p.base),[expected,expected+2],'Bill once per location and keep size upcharges')
    }
    const mixed={...teeDesign,proofImages:twoSides.proofImages,placements:{front:embroidered,back:design.placements.front}}
    const previousFee=process.env.CUSTOMIZER_DECORATION_LOCATION_FEE
    try{
      process.env.CUSTOMIZER_DECORATION_LOCATION_FEE='6.25'
      const order=await send({action:'quote',design:mixed,retailPrices:{}})
      assert.equal(order.status,200)
      assert.equal(order.value.prices[0].base,25.25,'Add the configured print fee to the embroidered logo')
      const twoStitched=await send({action:'quote',design:{...mixed,placements:{front:embroidered,back:{...embroidered,objects:[text]}}}})
      assert.equal(twoStitched.value.prices[0].base,24,'One embroidered logo and one embroidered text location')
    }finally{
      if(previousFee===undefined)delete process.env.CUSTOMIZER_DECORATION_LOCATION_FEE
      else process.env.CUSTOMIZER_DECORATION_LOCATION_FEE=previousFee
    }
    hatType='Headwear'
    const tee={fit:'Youth',productId:'gid://shopify/Product/2',colors:['Black'],productType:'Headwear'}
    const garments=[{fit:'Unisex',productId:hatId,colors:['Black','White']},tee]
    const youthId='gid://shopify/ProductVariant/21'
    const combined=await quoteHat({garments})
    assert.equal(combined.status,200,JSON.stringify(combined.value))
    assert.equal(combined.value.prices.find(p=>p.sourceVariantId===youthId).base,17,'Secondary tee uses its own catalog price plus logo fee')
    const views=garments[0].colors.map((color,i)=>({fit:'Unisex',color,productId:hatId,variantId:hatVariant(i?3:1),
      confirmed:true,placements:hat.placements,proofImages:{front:i?'https://test.supabase.co/white.png':hat.proofImages.front},
      printDimensions:{front:{widthIn:3,heightIn:2}}}))
    views.push({...views[0],fit:tee.fit,productId:tee.productId,variantId:youthId,proofImages:{front:'https://test.supabase.co/youth.png'}})
    const save={action:'save',garments,retailPrices:{...retailPrices,[hatVariant(3)]:26,[youthId]:25},design:{...hat,garments,variantPreviews:views}}
    assert.equal((await send({...save,design:{...save.design,variantPreviews:[views[0],{...views[1],placements:design.placements},views[2]]}})).status,400,
      'A second color cannot use a different decoration method')
    const placements={front:{...embroidered,objects:[text]}}
    const swapped=views.map(view=>view.fit==='Youth'?view:{...view,placements})
    const mismatched=await send({...save,design:{...save.design,placements,variantPreviews:swapped}})
    assert.equal(mismatched.status,400,'A secondary fit cannot insert image embroidery at the text-only rate')
    assert.match(mismatched.value.error,/Youth/)
    hatCost=usd('14.50')
    assert.equal((await send(save)).status,400,'Save checks the latest Shopify cost against the selling price')
    assert.equal(savedInput,null)
    hatCost=usd('5.36')
    const saved=await send(save)
    assert.equal(saved.status,200,JSON.stringify(saved.value))
    const record=JSON.parse(savedInput.metafields[0].value)
    assert.doesNotMatch(JSON.stringify(record),/unitCost|inventoryItem|5\.36|8\.64/)
    assert.equal(record.design.placements.front.decorationMethod,'Embroidery')
    assert.equal(record.pricing.find(p=>p.sourceVariantId===hatVariant(3)).base,19.5)
    const youth=record.pricing.find(p=>p.sourceVariantId===youthId)
    assert.deepEqual([youth.base,youth.price,youth.donation],[17,25,6])
    assert.equal(helpers.builderContribution(record,'campaign',{sku:record.pricing.find(p=>p.sourceVariantId===hatVariant(1)).sku,price:25}),5.73)
    const layouts=views.map((view,i)=>({...view,
      proofImages:{front:'https://xdlgfhoirpcivtxlxmec.supabase.co/storage/v1/object/public/design-assets/proof/2026-12-16/1234-ab'+i+'.png'},
      placements:{front:{...embroidered,objects:[{...logo,left:110+i}]}}}))
    const revised=load('lib/portal/saved-products.ts',{}).revisePlacement(record,{layouts,designId:'DD-20261216-ABCDEFFF'},'manager')
    assert.equal(revised.design.placements.front.decorationMethod,'Embroidery')
    assert.equal(revised.design.variantPreviews[1].placements.front.objects[0].left,111)
    assert.equal(revised.design.variantPreviews[2].placements.front.decorationMethod,'Embroidery')
    assert.deepEqual(revised.pricing,record.pricing)
    existing=null
    savedInput=null
    console.log('PASS embroidery pricing by product, text and logo locations, mixed printing, proofs and saved proceeds.')
  }
  {
    const handles=new Set()
    for(const id of ['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','cccccccc-cccc-cccc-cccc-cccccccccccc']){
      const input={onboarding:true,draftId:id,title:'MACAC design '+(handles.size+1)}
      assert.equal((await send({...input,action:'quote'})).value.prices.length,2)
      assert.equal((await send({...input,action:'save'})).status,200)
      handles.add(savedInput.handle)
      const draft=JSON.parse(savedInput.metafields[0].value)
      assert.equal(draft.onboarding,true)
      assert.equal(draft.draftId,id)
      assert.equal(savedInput.status,'DRAFT')
      assert.equal(savedInput.collections,undefined)
      assert.deepEqual(draft.pricing.map(row=>row.donation),[7.5,8.25])
      const before=writes
      assert.equal((await send({...input,action:'save'})).value.existing,true)
      assert.equal((await send({...input,action:'publish'})).status,403)
      assert.equal((await send({...input,action:'update-pricing',revision:'stale'})).status,409)
      existing.status='ACTIVE'
      assert.equal((await send({...input,action:'save'})).status,409)
      assert.equal(writes,before)
      existing=null;savedInput=null
    }
    assert.equal(handles.size,2,'Step 6 must keep separate drafts')
    console.log('PASS MACAC onboarding saves multiple private drafts with shared proceeds and rejects stale changes and publication.')
  }
  paginate=true;const paginated=await send({action:'quote'});assert.equal(paginated.value.prices.length,3);assert.equal(paginated.value.prices[2].base,19);assert.equal(paginated.value.prices[2].donation,0);paginate=false
  assert.equal((await send({action:'save',collectionId:'88'})).status,400)
  assert.equal((await send({action:'save',retailPrices:{}})).status,400,'Every size needs a selling price')
  assert.equal((await send({action:'save',baseMultiplier:1,retailPrices:{'gid://shopify/ProductVariant/1':14.99,'gid://shopify/ProductVariant/2':28}})).status,400,'Server must enforce the base price floor')
  deniedWrite=true;const blocked=await send({action:'save'});assert.equal(blocked.status,403);assert.match(blocked.value.error,/Shopify connection/);assert.ok(!blocked.value.error.includes('GraphQL'));deniedWrite=false
  assert.equal((await send({action:'save'})).status,200)
  assert.equal(savedInput.status,'DRAFT');assert.equal(savedInput.collections,undefined,'Drafts must remain outside live collections')
  assert.equal(savedInput.variants.length,2,'Only selected-color sizes are cloned')
  assert.equal(savedInput.variants[1].price,'28.00','Size upcharges must survive')
  assert.equal(savedInput.variants[0].inventoryItem.tracked,false,'Made-to-order stock must not consume blank inventory')
  assert.equal(savedInput.vendor,'Nike')
  assert.equal(savedInput.variants[0].inventoryItem.cost,'18.26')
  assert.equal(savedInput.variants[0].metafields.find(f=>f.key==='supplier_sku').value,'BLANK-1')
  assert.ok(!savedInput.metafields[0].value.includes('18.26'),'The portal record must not expose wholesale costs')
  const record=JSON.parse(savedInput.metafields[0].value);assert.equal(record.design.artworkFiles[0],design.artworkFiles[0]);assert.equal(record.pricingVersion,3);assert.equal(record.baseMultiplier,1);assert.equal(record.pricing[0].base,15);assert.equal(record.pricing[0].donation,7.5);assert.equal(record.pricing[1].donation,8.25);assert.equal(record.pricing[1].sourceSku,'BLANK-2')
  assert.equal(helpers.builderContribution(record,'campaign',{sku:savedInput.variants[0].inventoryItem.sku,title:'Black / S',price:'25'}),7.5)
  assert.equal(helpers.builderContribution(record,'campaign',{sku:savedInput.variants[1].inventoryItem.sku,title:'Black / 2XL',price:'28'}),8.25)
  assert.equal(helpers.builderContribution(record,'campaign',{sku:savedInput.variants[1].inventoryItem.sku,title:'Black / 2XL',price:'30'}),9.75,'Live price edits must retain the base and update MACAC proceeds')
  assert.equal(helpers.builderContribution({...record,pricingVersion:2},'campaign',{title:'Black / S',price:25}),10,'Keep existing saved pricing agreements intact')
  assert.equal(helpers.builderContribution(record,'other',{title:'Black / S'}),null)
  assert.throws(()=>helpers.builderContribution(record,'campaign',{title:'Missing size'}))
  assert.throws(()=>helpers.builderContribution(record,'campaign',{title:'Black / S',price:'14.99'}), /below the saved base/)
  assert.equal(helpers.builderContribution(record,'campaign',{title:'Black / S',price:'14.99'},true),0,'An approved below-base Shopify price earns no contribution')
  assert.throws(()=>helpers.builderContribution(record,'campaign',{title:'Missing size',price:15},true), /missing its saved size pricing/)
  assert.equal(helpers.builderContribution({campaignId:'campaign',markup:5},'campaign',{title:'Legacy'}),5)
  assert.equal((await send({action:'save',onboarding:true})).status,409,'Existing portal products stay outside onboarding')
  const previous=savedInput;assert.equal((await send({action:'save'})).value.existing,true);assert.equal(savedInput,previous,'Retries must reuse the original Shopify product')
  const legacy={...record,pricingVersion:2,pricing:record.pricing.map(p=>({...p,base:p.customizerPrice*1.2}))};existing.metafield.value=JSON.stringify(legacy)
  assert.equal((await send({action:'publish'})).status,400,'Old pricing must be upgraded before publication')
  assert.equal((await send({action:'update-pricing',retailPrices:{'gid://shopify/ProductVariant/1':14,'gid://shopify/ProductVariant/2':28}})).status,400,'Saved prices cannot go below the new base')
  const updated=await send({action:'update-pricing'});assert.equal(updated.status,200);assert.equal(updated.value.prices[0].base,15);assert.equal(updated.value.prices[0].donation,7.5);assert.equal(updated.value.prices[1].donation,8.25);assert.equal(savedInput,previous,'Pricing updates never replace the product or its source metadata');assert.equal(existing.status,'DRAFT');assert.ok(priceWrite.every(v=>v.id),'Pricing updates keep Shopify variant identities')
  assert.equal((await send({action:'publish'})).status,200);assert.equal(syncs,1);assert.equal(JSON.stringify(ruleUpdate),'{"is_active":true}','Re-enable the current sizes only, preserving per-variant proceeds')
  {
    const edit=(action,extra={})=>({action,productId:existing.id,updatedAt:existing.updatedAt,status:existing.status,revision:existing.metafield.compareDigest,...extra})
    const list=async()=>route.GET({url:'https://www.fundraisercommand.com/api/portal/product-builder?organizationId=org&campaignId=campaign'})
    const product=(await list()).value.products[0]
    assert.equal(product.updatedAt,existing.updatedAt)
    assert.equal(product.revision,existing.metafield.compareDigest)
    assert.equal(product.liveStores.length,0,'An active Shopify product still requires a synced listing')
    liveListings=[{campaign_id:'campaign',shopify_product_id:'100'}]
    assert.equal((await list()).value.products[0].liveStores.join(','),'MACAC')
    liveListings=[]
    const before=writes
    canRemoveProducts=false
    for(const action of ['update-listing','return-to-draft','update-design','update-print']){
      assert.equal((await send(edit(action))).status,403,'Managers cannot replace a listing or change its status')
    }
    canRemoveProducts=true
    for(const stale of [{updatedAt:'older'},{revision:'older'},{status:'DRAFT'}]){
      assert.equal((await send(edit('update-listing',stale))).status,409)
      assert.equal((await send(edit('update-design',stale))).status,409)
      assert.equal((await send(edit('return-to-draft',stale))).status,409)
    }
    assert.equal((await send(edit('update-listing',{productId:'other'}))).status,404)
    assert.equal((await send(edit('update-listing',{description:'x'.repeat(4001)}))).status,400)
    assert.equal((await send(edit('update-listing',{retailPrices:{[design.shopifyVariantId]:1}}))).status,400)
    assert.equal((await send(edit('update-print',{spec:{kind:'magnet'}}))).status,400)
    assert.equal((await send(edit('update-design'))).status,400,'Do not reuse a previous design')
    const redesign={...design,designId:'DD-20261216-ABCD1234',proofImages:{front:'https://test.supabase.co/fresh.png'}}
    const oldProof={...redesign,proofImages:design.proofImages,placements:{front:{...design.placements.front,objects:[{type:'image',left:45}]}}}
    assert.match((await send(edit('update-design',{design:oldProof}))).value.error,/fresh proofs/)
    const item=edit('update-design',{design:redesign,title:'MACAC staff tee'})
    assert.equal((await send({...item,retailPrices:{}})).status,400)
    assert.equal((await send({...item,collectionId:'55'})).status,400)
    staleSnapshot=true;assert.equal((await send(item)).status,400);staleSnapshot=false
    externalVariant=true;assert.equal((await send(item)).status,400);externalVariant=false
    assert.equal(writes,before,'Validation failures should not write a Shopify product')
    const changed=await send(item)
    assert.equal(changed.status,200,changed.value.error)
    assert.equal(changed.value.status,'ACTIVE')
    assert.equal(existing.id,item.productId)
    assert.equal(savedInput.status,undefined,'Do not reset an active product to draft while replacing artwork')
    assert.equal(changed.value.record.previousDesignId,design.designId)
    assert.equal(changed.value.record.design.proofImages.front,redesign.proofImages.front)
    assert.equal(changed.value.record.createdAt,record.createdAt)
    assert.equal(changed.value.record.createdBy,record.createdBy)
    assert.equal(savedInput.variants[0].id,'gid://shopify/ProductVariant/100')
    assert.equal(savedInput.variants[1].id,'gid://shopify/ProductVariant/101')
    assert.equal(savedInput.files.length,2)
    assert.equal(savedInput.files[0].originalSource,redesign.proofImages.front)
    assert.equal(savedInput.files[1].id,'extra')
    assert.equal(savedInput.metafields.at(-1).value,'Keep me')
    assert.equal(savedInput.vendor,'Nike')
    assert.equal(savedInput.variants[0].inventoryItem.cost,'18.26')
    assert.equal((await send(item)).status,409,'A saved revision cannot be replayed')
    const beforePricing=savedInput
    const changeDetails=edit('update-listing',{title:'Conference tee',description:'A & B\n<Team>',retailPrices:{...base.retailPrices,[design.shopifyVariantId]:30}})
    const revised=await send(changeDetails)
    assert.equal(revised.status,200,revised.value.error)
    assert.equal(revised.value.prices[0].donation,11.25)
    assert.equal(existing.title,'Conference tee')
    assert.equal(existing.descriptionHtml,'<p>A &amp; B<br>&lt;Team&gt;</p>')
    assert.equal(savedInput,beforePricing,'Editing the listing must not recreate variants or overwrite the design')
    assert.equal((await send(edit('return-to-draft'))).status,200)
    assert.equal(existing.status,'DRAFT')
    assert.equal(ruleUpdate.is_active,false)
    const beforeDraft=syncs
    const draftEdit=await send(edit('update-design',{design:{...design,designId:'DD-20261216-ABCD2234'}}))
    assert.equal(draftEdit.status,200,draftEdit.value.error)
    assert.equal(existing.status,'DRAFT')
    assert.equal(syncs,beforeDraft,'No publishing or syncing from a draft edit')
    assert.equal((await send({action:'publish'})).status,200)
    assert.equal(ruleUpdate.is_active,true)
    syncFailure=true
    const retry=await send(edit('update-design',{design:redesign}))
    assert.equal(retry.status,200)
    assert.equal(retry.value.syncPending,true)
    assert.equal((await send(edit('update-listing'))).value.syncPending,true)
    syncFailure=false
    console.log('PASS MACAC admin editing: full authorization, stale edits, drafts, live resync, preserved variants and metadata, title, description and price.')
  }
  existing.metafield.value=JSON.stringify({...record,campaignId:'other'});assert.equal((await send({action:'publish'})).status,400,'Cross-campaign drafts must be rejected')
  existing=null;slug=brands.EMMETT_SLUG
  assert.equal((await send({action:'save',collectionId:'88'})).status,400)
  assert.equal((await send({action:'save'})).status,200)
  assert.match(savedInput.handle,/^emmett-dps-/)
  assert.match(savedInput.variants[0].inventoryItem.sku,/^EMMETT-DPS-/)
  const emmettPublish=await send({action:'publish'})
  assert.equal(emmettPublish.status,200)
  assert.equal(emmettPublish.value.url,'/fundraisers/'+brands.EMMETT_SLUG)
  existing=null;slug='play-manakoa'
  changedSku=true;assert.equal((await send({action:'save'})).status,400,'Reject mismatched source SKUs');changedSku=false
  assert.equal((await send({action:'save',collectionId:'88'})).status,400)
  assert.equal((await send({action:'save',title:'Play Manakoa Tee'})).status,200)
  assert.match(savedInput.handle,/^play-manakoa-/)
  assert.match(savedInput.variants[0].inventoryItem.sku,/^MANAKOA-/)
  assert.equal(savedInput.vendor,'Nike')
  assert.equal(savedInput.variants[0].inventoryItem.cost,'18.26')
  assert.equal(savedInput.variants[1].inventoryItem.cost,'19.26')
  assert.equal(savedInput.variants[1].price,'28.00')
  assert.ok(!savedInput.metafields[0].value.includes('18.26'),'The portal record must not expose wholesale costs')
  assert.equal((await send({action:'update-pricing'})).status,200)
  assert.deepEqual(Object.keys(priceWrite[0]).sort(),['id','price'])
  const manakoaPublish=await send({action:'publish'})
  assert.equal(manakoaPublish.status,200)
  assert.equal(manakoaPublish.value.url,'/stores/play-manakoa')
  canRemoveProducts=false;const beforeArchive=archiveCalls;
  assert.equal((await send({action:'remove-product'})).status,403,'Managers cannot remove products');assert.equal(archiveCalls,beforeArchive)
  canRemoveProducts=true;denied=true;assert.equal((await send({action:'remove-product'})).status,403);denied=false
  assert.equal((await send({action:'remove-product'},'https://evil.example')).status,403)
  const originalRecord=existing.metafield.value;
  existing.metafield.value=JSON.stringify({...JSON.parse(originalRecord),organizationId:'foreign'});
  assert.equal((await send({action:'remove-product'})).status,403,'Never archive another organization’s product');assert.equal(archiveCalls,beforeArchive)
  existing.metafield.value=JSON.stringify({...JSON.parse(originalRecord),campaignId:'foreign'});
  assert.equal((await send({action:'remove-product'})).status,400,'Never archive another campaign’s product');assert.equal(archiveCalls,beforeArchive)
  existing.metafield.value=originalRecord;
  cleanupFailure=true;assert.equal((await send({action:'remove-product'})).status,400);assert.equal(existing.status,'ARCHIVED');assert.equal(archiveCalls,beforeArchive+1)
  cleanupFailure=false;removalWrites=[];graphicFilters=[];
  assert.equal((await send({action:'remove-product'})).status,200,'Retry finishes local cleanup for an already archived product');assert.equal(archiveCalls,beforeArchive+1,'Retry does not archive twice')
  const hidden=removalWrites.find(w=>w.table==='campaign_products');assert.equal(hidden.update.is_active,false);assert.ok(hidden.filters.some(([key,value])=>key==='campaign_id'&&value==='campaign'));assert.ok(hidden.filters.some(([key,value])=>key==='shopify_product_id'&&value==='100'))
  assert.ok(removalWrites.some(w=>w.table==='store_featured_products'&&w.deleted),'Remove stale designer featuring too')
  const removedList=await route.GET({url:'https://www.fundraisercommand.com/api/portal/product-builder?organizationId=org&campaignId=campaign'});assert.equal(removedList.value.products.length,0);assert.equal(removedList.value.canRemoveProducts,true)
  assert.equal((await send({action:'publish'})).status,409,'A stale browser cannot republish a removed product')
  existing=null;assert.equal((await send({action:'remove-product'})).status,404)
  const garments=[
    {fit:'Unisex',productId:design.shopifyProductId,colors:['Black','White']},
    {fit:'Youth',productId:'gid://shopify/Product/2',colors:['Black']},
    {fit:'Women’s',productId:'gid://shopify/Product/3',colors:['White']},
  ]
  const youthColors=await send({action:'garment-options',productId:garments[1].productId})
  assert.equal(youthColors.status,200)
  assert.equal(youthColors.value.colors.join(','),'Black')
  assert.equal((await send({action:'quote',garments:[garments[0],{...garments[1],colors:['White']}]})).status,400)
  assert.equal((await send({action:'quote',garments:[{...garments[0],colors:['White']}]})).status,400)
  const fitQuote=await send({action:'quote',garments})
  assert.equal(fitQuote.status,200)
  assert.equal(fitQuote.value.prices.length,5,'Only combinations carried by the selected blanks are sold')
  const fitPrices=Object.fromEntries(fitQuote.value.prices.map(row=>[row.sourceVariantId,row.base+10]))
  assert.equal((await send({action:'save',garments,retailPrices:fitPrices})).status,400,'Missing garment reviews must block a new multi-garment save')
  const variants=garments.flatMap(g=>g.colors.map(color=>{
    const variant=fitQuote.value.prices.find(x=>x.title.startsWith(g.fit+' / '+color+' / '))
    const front=g.fit==='Unisex'&&color==='Black'?design.proofImages.front:'https://test.supabase.co/'+variant.sourceSku+'.png'
    return {fit:g.fit,color,productId:g.productId,variantId:variant.sourceVariantId,confirmed:true,
      placements:design.placements,proofImages:{front},printDimensions:{front:{widthIn:g.fit==='Youth'?7:10,heightIn:3}}}
  }))
  const multi={...design,variantPreviews:variants}
  assert.equal((await send({action:'save',garments,design:{...multi,variantPreviews:variants.slice(1)},retailPrices:fitPrices})).status,400)
  assert.equal((await send({action:'save',garments,design:multi,retailPrices:fitPrices})).status,200)
  assert.equal(savedInput.productOptions.map(option=>option.name).join(','),'Fit,Color,Size')
  assert.equal(savedInput.variants.length,5)
  const fitRecord=JSON.parse(savedInput.metafields[0].value)
  assert.equal(fitRecord.previews.length,4)
  assert.equal(fitRecord.design.variantPreviews.find(v=>v.fit==='Youth').printDimensions.front.widthIn,7)
  assert.equal(fitRecord.previews.find(v=>v.fit==='Youth').proofImages.front,'https://test.supabase.co/YOUTH-21.png')
  assert.equal(fitRecord.pricing.find(row=>row.title==='Youth / Black / YM').sourceSku,'YOUTH-21')
  assert.equal(fitRecord.pricing.find(row=>row.title==='Women’s / White / M').price,26)
  const youth=savedInput.variants.find(v=>v.inventoryItem.sku.endsWith('-21'))
  const fields=Object.fromEntries(youth.metafields.map(f=>[f.key,f.value]))
  assert.deepEqual(fields,{original_brand:'Gildan',supplier:'S&S Activewear',supplier_sku:'YOUTH-21',
    blank_style:'65000B',blank_color:'Black',blank_size:'YM',blank_product:'gid://shopify/Product/2',blank_variant:'gid://shopify/ProductVariant/21'})
  assert.equal(youth.inventoryItem.cost,'3.44')
  assert.equal(savedInput.variants.find(v=>v.inventoryItem.sku.endsWith('-3')).inventoryItem.cost,undefined,'Do not turn missing costs into zero')
  assert.equal(savedInput.vendor,'Nike','The proof garment supplies the main vendor even for mixed fits')
  assert.equal(JSON.parse(savedInput.metafields.find(r=>r.key==='blank_products').value).length,3)
  assert.equal((await send({action:'publish'})).status,200)
  slug='play-manakoa'
  for(const [storeDestination,clubs] of [['volleyball',['campaign']],['flag-football',['flag']],['both',['campaign','flag']]]){
    existing=null
    assert.equal((await send({action:'save',storeDestination})).status,200)
    const record=JSON.parse(savedInput.metafields[0].value)
    assert.deepEqual(record.destinations.map(row=>row.campaignId),clubs)
    syncedCampaigns=[]
    assert.equal((await send({action:'publish'})).status,200)
    assert.deepEqual(syncedCampaigns,clubs)
    for(const club of clubs)assert.equal(helpers.builderContribution(record,club,{title:'Black / S',price:25}),7.5)
  }
  existing=null
  assert.equal((await send({action:'save'})).status,200)
  syncedCampaigns=[]
  assert.equal((await send({action:'update-destination',storeDestination:'both'})).status,200)
  assert.deepEqual(syncedCampaigns,[],'Editing a draft keeps it off both storefronts')
  assert.equal((await send({action:'publish'})).status,200)
  assert.deepEqual(syncedCampaigns,['campaign','flag'])
  syncedCampaigns=[]
  removalWrites=[]
  assert.equal((await send({action:'update-destination',storeDestination:'flag-football'})).status,200)
  assert.deepEqual(syncedCampaigns,['flag'])
  assert.ok(removalWrites.some(write=>write.update?.is_active===false&&write.filters.some(([key,value])=>key==='campaign_id'&&value==='campaign')))
  existing=null;denyFlag=true
  assert.equal((await send({action:'save',storeDestination:'both'})).status,400)
  denyFlag=false
  {
  const updatedArt={type:'Image',left:300,top:250,scaleX:0.5,scaleY:0.5,src:'https://example.com/our-art.png'}
  const print={decorationMethod:'Printing',objects:[updatedArt]}
  const original={...design,placements:{front:print},garments:[]}
  const proof='https://xdlgfhoirpcivtxlxmec.supabase.co/storage/v1/object/public/design-assets/proof/2026-12-13/123456-ab.png'
  const input={action:'update-placement',status:'DRAFT',stores:['Volleyball','Flag Football'],revision:'original',designId:'DD-20261213-ABCDEF01',
    productId:'gid://shopify/Product/100',layouts:[{confirmed:true,fit:'',color:'Black',productId:design.shopifyProductId,variantId:design.shopifyVariantId,
      proofImages:{front:proof},placements:{front:{...print,objects:[{...updatedArt,left:310}]}},printDimensions:{front:{widthIn:7,heightIn:5}}}]}
  assert.equal((await send({action:'save',design:original,storeDestination:'both'})).status,200)
  existing.metafield.compareDigest='original'
  const originalRecord=JSON.parse(existing.metafield.value)
  const list=async()=>route.GET({url:'https://www.fundraisercommand.com/api/portal/product-builder?organizationId=org&campaignId=campaign'})
  const draftList=await list()
  assert.equal(draftList.status,200)
  assert.equal(draftList.value.products[0].assignedStores.join(','),'Volleyball,Flag Football')
  assert.equal(draftList.value.products[0].liveStores.length,0)
  denyFlag=true
  assert.equal((await list()).value.products[0].canAdjust,false)
  assert.equal((await send(input)).status,403)
  denyFlag=false
  assert.equal((await send({...input,layouts:[]})).status,400)
  assert.equal((await send({...input,productId:'other'})).status,404)
  assert.equal((await send({...input,stores:['Volleyball']})).status,409)
  assert.equal((await send({...input,revision:'old'})).status,409)
  const wrong=structuredClone(input)
  wrong.layouts[0].placements.front.objects[0].src='https://example.com/other-art.png'
  assert.equal((await send(wrong)).status,400)
  assert.equal(placementsWritten,0)
  const revised=await send(input)
  assert.equal(revised.status,200,JSON.stringify(revised.value).slice(0,150))
  assert.equal(placementsWritten,1)
  assert.equal(existing.status,'DRAFT')
  const record=JSON.parse(existing.metafield.value)
  assert.equal(record.design.placements.front.objects[0].left,310)
  assert.equal(record.previews[0].url,proof)
  for(const key of ['pricing','collectionId','destinations','storeDestination','draftId','campaignId','organizationId'])assert.deepEqual(record[key],originalRecord[key])
  assert.equal((await send(input)).status,409)
  existing.status='ACTIVE'
  liveListings=[{campaign_id:'campaign',shopify_product_id:'100'},{campaign_id:'flag',shopify_product_id:'100'}]
  const activeProduct=(await list()).value.products[0]
  assert.equal(activeProduct.liveStores.join(','),'Volleyball,Flag Football')
  assert.equal(activeProduct.image,proof)
  const again=structuredClone(input)
  again.status='ACTIVE';again.revision='saved-1';again.designId='DD-20261213-ABCDEF02'
  again.layouts[0].placements.front.objects[0].top=280
  assert.equal((await send(again)).status,400,'A moved graphic requires its new proof')
  again.layouts[0].proofImages.front=proof.replace('123456','123457')
  assert.equal((await send(again)).status,200)
  assert.equal(existing.status,'ACTIVE')
  assert.equal(placementsWritten,2)
  console.log('PASS placement revisions: both clubs, draft, active, shared permissions, stale edits, original source, same product and pricing.')
  }
  {
    existing=null;savedInput=null;liveListings=[];syncedCampaigns=[]
    const spec={kind:'magnet',width:12,height:8,cut:'contour',border:'#ffffff',removeWhite:false}
    const input={action:'save-print',spec,retailPrice:30,title:'Shark Car Magnet',storeDestination:'both',
      artworkUrl:'https://test.supabase.co/art.png',proofUrl:'https://test.supabase.co/proof.png'}
    assert.equal((await send({action:'save',design:{...design,printSpec:spec}})).status,400)
    denied=true;assert.equal((await send(input)).status,403);denied=false
    denyFlag=true;assert.equal((await send(input)).status,400);denyFlag=false
    for(const overrides of [
      {storeDestination:undefined},{retailPrice:26.39,base:1},{retailPrice:null},{retailPrice:29.999},
      {artworkUrl:'https://foreign.supabase.co/art.png'},{proofUrl:input.artworkUrl},
      {spec:{...spec,width:-1}},{spec:{...spec,kind:'sticker'}},{spec:{...spec,cut:'other'}},
    ])assert.equal((await send({...input,...overrides})).status,400,JSON.stringify(overrides))
    assert.equal(savedInput,null)
    const saved=await send(input)
    assert.equal(saved.status,200,saved.value.error)
    assert.equal(savedInput.status,'DRAFT')
    assert.equal(savedInput.productType,'Car Magnet')
    assert.equal(savedInput.files[0].originalSource,input.proofUrl)
    assert.equal(savedInput.variants.length,1)
    assert.equal(savedInput.variants[0].inventoryItem.cost,'26.40')
    assert.equal(savedInput.variants[0].price,'30.00')
    const record=JSON.parse(existing.metafield.value)
    assert.deepEqual(record.design.printSpec,spec)
    assert.equal(record.design.artworkFiles[0],input.artworkUrl)
    assert.equal(record.design.proofImages.front,input.proofUrl)
    assert.equal(record.pricing[0].base,26.4)
    assert.equal(record.pricing[0].donation,2.7)
    for(const campaign of ['campaign','flag'])assert.equal(helpers.builderContribution(record,campaign,record.pricing[0]),2.7)
    assert.equal((await send(input)).value.existing,true)
    assert.equal((await send({action:'update-placement',productId:existing.id})).status,400)
    const products=(await route.GET({url:'https://www.fundraisercommand.com/api/portal/product-builder?organizationId=org&campaignId=campaign'})).value.products
    assert.equal(products[0].image,input.proofUrl)
    assert.equal(products[0].assignedStores.join(','),'Volleyball,Flag Football')
    assert.equal((await send({action:'update-pricing',retailPrices:{print:26.39}})).status,400)
    const repriced=await send({action:'update-pricing',retailPrices:{print:34}})
    assert.equal(repriced.value.prices[0].donation,5.7)
    assert.deepEqual(syncedCampaigns,[])
    assert.equal((await send({action:'publish'})).status,200)
    assert.deepEqual(syncedCampaigns,['campaign','flag'])
    slug='macac'
    for(const finish of ['glass',null,'constructor','__proto__']){
      existing=null
      assert.equal((await send({...input,spec:{...spec,kind:'sticker',width:3,height:3,finish}})).status,400)
    }
    for(const [finish,label] of [['white','White Vinyl'],['clear','Clear'],['glitter','Glitter'],['holographic','Holographic']])
    for(const [size,cost] of [[3,'1.50'],[4,'2.00'],[5,'3.00']]){
      existing=null
      const sticker={...input,title:'Logo sticker',retailPrice:6,spec:{...spec,kind:'sticker',width:size,height:size,finish}}
      assert.equal((await send({...sticker,collectionId:'88'})).status,400)
      assert.equal((await send(sticker)).status,200)
      assert.equal(savedInput.productType,'Sticker')
      assert.equal(savedInput.variants[0].inventoryItem.cost,cost)
      assert.equal(savedInput.productOptions[0].name,'Size')
      assert.equal(savedInput.variants[0].price,'6.00')
      assert.equal(savedInput.productOptions[1].name,'Material')
      assert.equal(savedInput.productOptions[1].values[0].name,label)
      assert.equal(savedInput.variants[0].optionValues[1].name,label)
      assert.equal(JSON.parse(existing.metafield.value).design.printSpec.finish,finish)
      assert.ok(savedInput.descriptionHtml.includes(label+' Sticker'))
    }
    {
      const change={...input,productId:existing.id,status:existing.status,revision:existing.metafield.compareDigest,updatedAt:existing.updatedAt,action:'update-print',
        spec:{kind:'sticker',width:3,height:3,finish:'clear',cut:'contour',border:'#ffffff',removeWhite:false},title:'New sticker',retailPrice:5}
      assert.equal((await send({...change,spec})).status,400,'Do not replace a sticker with a magnet')
      assert.equal((await send({...change,revision:'old'})).status,409)
      assert.equal((await send({...change,retailPrice:0.50})).status,400)
      const revised=await send(change)
      assert.equal(revised.status,200,revised.value.error)
      assert.equal(revised.value.record.design.printSpec.finish,'clear')
      assert.equal(savedInput.variants[0].inventoryItem.cost,'1.50')
      assert.equal(savedInput.variants[0].id,'gid://shopify/ProductVariant/100')
      assert.equal(existing.status,'DRAFT')
      assert.equal(existing.id,change.productId)
    }
    console.log('PASS print products: permission checks, server pricing, proofs, sticker tiers, magnet contour, draft, repricing and dual-store publication.')
  }
  console.log('PASS product builder: manager/tenant/origin gates, live quote pricing, selected color and size upcharges, draft isolation, production assets, idempotent saves, publication sync and donations.')
})().catch(e=>{console.error(e);process.exitCode=1})
