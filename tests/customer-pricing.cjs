const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const {stripTypeScriptTypes}=require('node:module')
const crypto=require('node:crypto')
const missing=new Set()
const storageHead=async(url,options)=>{
 assert.equal(options.method,'HEAD')
 assert.ok(url.startsWith('https://test.example/storage/v1/object/public/store-designer-artwork/org/prints/'))
 return {ok:!missing.has(url),headers:new Headers({'content-type':url.endsWith('.png')?'image/png':'image/jpeg'})}
}
const modules={'next/server':{NextResponse:{json:(value,init)=>({status:init?.status||200,value})}},'node:crypto':crypto}
function load(name){
 if(modules[name])return modules[name]
 const path=name.replace(/^@\//,'')+'.ts',out={}
 let code=stripTypeScriptTypes(fs.readFileSync(path,'utf8')).replace(/^import 'server-only'$/mg,'')
 const names=[...code.matchAll(/export (?:async )?(?:function|const) (\w+)/g)].map(m=>m[1])
 code=code.replace(/import \{([^}]+)\} from '([^']+)'/g,(_,keys,mod)=>'const {'+keys+'}=require('+JSON.stringify(mod)+')').replace(/export /g,'')
 vm.runInNewContext(code+'\nObject.assign(out,{'+names.join(',')+'})',{out,require:load,URL,Headers,URLSearchParams,fetch:storageHead,AbortSignal,crypto,console,process:{env:{CUSTOMIZER_DECORATION_LOCATION_FEE:'5',NEXT_PUBLIC_SUPABASE_URL:'https://test.example'}}},{filename:path})
 return modules[name]=out
}
const {parseMarkup,designerBreakdown,pricedVariant,designContribution,noMarkup}=load('@/lib/customer-design/pricing')
const {contributionPrice}=load('@/lib/portal/product-builder')
const copy=v=>JSON.parse(JSON.stringify(v))
const percent={kind:'percent',units:2000,campaign_product_id:'customer-credit',revision:1}
const fixed={...percent,kind:'fixed',units:500,revision:2}
assert.equal(parseMarkup('percent','12.75').units,1275)
assert.equal(parseMarkup('fixed','0.01').units,1)
for(const v of ['','0','0.001','-1','NaN','2e3','Infinity',true,null,{}])assert.equal(parseMarkup('fixed',v),null)
assert.equal(parseMarkup('stale','20'),null)
assert.equal(pricedVariant({price:30},noMarkup).pricing,null)
assert.equal(designContribution(null,2,2),null)
assert.deepEqual(copy(designerBreakdown(30,percent)),{baseCents:3000,markupCents:600,priceCents:3600,shareCents:450})
for(const value of [0.01,19.70,24.47,29.47,34.47,58.93])for(const rule of [fixed,percent,{...percent,units:1250}]){
 const q=pricedVariant({price:value},rule)
 assert.equal(q.pricing.shareCents/100,contributionPrice(value,1,q.variant.price,0).donation)
}
const graphic={id:'art',url:'https://cdn.shopify.com/photo.png',name:'Team'}
const store={id:'store',slug:'manakoa-volleyball',organization_id:'org',status:'active',organizations:{slug:'play-manakoa',is_active:true}}
const gid=(type,id)=>'gid://shopify/'+type+'/'+id
const productId=gid('Product',1),variantId=gid('ProductVariant',11),other=gid('ProductVariant',12)
const hatId=gid('Product',3),hatVariant=gid('ProductVariant',31),unpricedHat=gid('ProductVariant',32)
let rule=percent,authorized=true,stale=false
const rows=[],drafts=[],updates=[],items=[],settings=[],uploads=[]
let savedOrder=null
const db={
 from(table){
   const filters={}
   let op='read',body
   const execute=()=>{
     if(table==='customer_designer_pricing'){assert.equal(filters.campaign_id,store.id);return {data:rule}}
     if(table==='organizations')return {data:store.organizations}
     if(table==='campaigns')return {data:store}
     if(table==='organization_graphics'){
       if(op==='upsert')uploads.push({...body,id:'upload-'+uploads.length})
       return {data:filters.url?uploads.find(g=>g.url===filters.url):[graphic]}
     }
     if(table==='manakoa_staff_orders')return {data:null}
     if(table==='shopify_stores')return {data:{id:'store'}}
     if(table==='orders'){
        if(op==='upsert'){savedOrder={...body,id:'order'};return {data:savedOrder}}
        return {data:savedOrder && String(savedOrder.shopify_order_id)===String(filters.shopify_order_id)?savedOrder:null}
      }
     if(table==='customer_design_reviews'){
       if(op==='insert')rows.push(...[body].flat())
       if(op==='update')updates.push(body)
       const row=rows.find(r=>filters.customer_token_hash?r.customer_token_hash===filters.customer_token_hash:r.id===filters.id)
       if(row&&op==='update')Object.assign(row,body)
       return {data:row}
     }
     if(table==='order_items'){
       if(op==='upsert'){
         const index=items.findIndex(i=>i.shopify_line_item_id===body.shopify_line_item_id)
         if(index<0)items.push({...body,id:items.length+1});else Object.assign(items[index],body)
         return {data:null}
       }
       if(op==='update'){Object.assign(items.find(i=>i.id===filters.id),body);return {data:null}}
       return {data:filters.shopify_line_item_id?items.find(i=>i.shopify_line_item_id===filters.shopify_line_item_id):items}
     }
     throw Error('Unexpected database call '+table)
   }
   const chain={eq:(key,value)=>{filters[key]=value;return chain},select:()=>chain,is:()=>chain,not:()=>chain,in:()=>chain,order:()=>chain,
     maybeSingle:execute,single:execute,then:resolve=>resolve(execute())}
   for(const action of ['insert','update','upsert'])chain[action]=value=>{op=action;body=value;return chain}
   return chain
 },
 rpc(name,args){assert.equal(name,'save_customer_designer_pricing');settings.push(args);return {data:stale?null:3}}
}
modules['@/lib/supabase/admin']={createAdminClient:()=>db}
let designerChoice=null,unlocked=true
modules['@/lib/public/store-password']={storeAllowed:async()=>unlocked}
modules['@/lib/onboarding/public']={customerDesignerChoice:async slug=>{
 assert.equal(slug,store.organizations.slug,'The policy is scoped to the store organization')
 return designerChoice
}}
modules['@/lib/portal/authorize-campaign']={authorizeCampaignAdministration:async(id,org)=>authorized&&id===store.id&&org==='org'?{ok:true,db,campaign:store,actorId:'owner'}:{ok:false,status:403,error:'Denied'}}
modules['@/lib/artwork/placement']={placements:{}}
modules['@/lib/shopify/admin']={stripShopifyGid:id=>String(id||'').split('/').pop(),toShopifyGid:gid,shopifyGraphQL:async(query,args)=>{
 if(query.includes('draftOrderCreate(')){drafts.push(args.input);return {draftOrderCreate:{draftOrder:{id:'draft',invoiceUrl:'https://example.com/pay'}}}}
 if(query.includes('draftOrder(id:'))return {draftOrder:{order:{id:gid('Order',66)}}}
 if(query.includes('accessScopes'))return {shop:{currencyCode:'USD'},currentAppInstallation:{accessScopes:[{handle:'write_merchant_managed_fulfillment_orders'},{handle:'write_draft_orders'}]}}
 if(query.includes('collectionByHandle'))return {collectionByHandle:{id:'collection'}}
 if(query.includes('CustomerCards'))return {nodes:args.ids.map(id=>({id,status:'ACTIVE',inCollection:true,productType:id===hatId?'Caps':'T-Shirts',priceRangeV2:{minVariantPrice:{currencyCode:'USD',amount:'20'}}}))}
 const selectedOptions=[{name:'Color',value:'Black'}]
 if(query.includes('node(id:'))return {node:{product:{id:args.id===hatVariant?hatId:productId},selectedOptions}}
 if(query.includes('product(id:')){
   const hat=args.id===hatId
   if(hat){assert.match(query,/productType/);assert.match(query,/unitCost/)}
   const nodes=(hat?[hatVariant,unpricedHat]:[variantId,other]).map((id,index)=>({id,title:'Black',selectedOptions,
     availableForSale:true,price:String(20+2*index),inventoryItem:{unitCost:id===unpricedHat?null:{amount:'6.25',currencyCode:'USD'}}}))
   return {product:{id:args.id,title:hat?'Team Cap':'Tee',productType:hat?'Caps':'T-Shirts',inCollection:true,status:'ACTIVE',variants:{nodes,pageInfo:{hasNextPage:false}}}}
 }
 throw Error('Unexpected Shopify call')
}}
const api=load('app/api/customer-design/route'),admin=load('app/api/portal/customer-pricing/route')
const {importShopifyOrder,applyShopifyRefund}=load('@/lib/shopify/import-order')
const origin='https://www.fundraisercommand.com'
const req=(body={},from=origin)=>({url:origin+'/api/customer-design?slug='+store.slug,headers:new Headers({origin:from}),json:async()=>({slug:store.slug,...body})})
const design={designId:'design',shopifyProductId:productId,garmentColor:'Black',proofImages:{},placements:{},artworkFiles:[graphic.url],printDimensions:{}}
for(const side of ['front','back']){
 design.proofImages[side]='https://xdlgfhoirpcivtxlxmec.supabase.co/storage/v1/object/public/design-assets/proof/'+side+'.png'
 design.placements[side]={decorationMethod:'Printing',objects:[{ddUrl:graphic.url,src:graphic.url,ddType:'image',type:'Image',left:1,top:1,scaleX:1,scaleY:1,width:2,height:2,angle:0}]}
 design.printDimensions[side]={widthIn:10,heightIn:10}
}
;(async()=>{
 const {designStore}=load('@/lib/customer-design/store')
 assert.equal((await designStore(store.slug)).approvedArtworkOnly,false)
 designerChoice='disabled'
 assert.equal(await designStore(store.slug),null)
 assert.equal((await api.GET({url:req().url+'&product='+productId})).status,403)
 assert.equal((await api.POST(req({design}))).status,403)
 assert.equal(rows.length,0)
 designerChoice='enabled'
 unlocked=false
 assert.equal(await designStore(store.slug),null,'An enabled designer never bypasses the store password')
 unlocked=true
 assert.equal((await designStore(store.slug)).approvedArtworkOnly,true)
 const original={...store.organizations}
 store.organizations={slug:'unsupported',is_active:true}
 assert.equal(await designStore(store.slug),null)
 store.organizations={slug:'macac',is_active:true}
 assert.equal((await designStore(store.slug)).approvedArtworkOnly,true)
 store.organizations=original
 const save={organizationId:'org',campaignId:'store',kind:'percent',amount:'20',revision:2}
 authorized=false
 assert.equal((await admin.POST(req(save))).status,403)
 authorized=true
 assert.equal((await admin.POST(req({...save,campaignId:'other'}))).status,403)
 assert.equal((await admin.POST(req(save,'https://other.example'))).status,403)
 assert.equal((await admin.POST(req({...save,amount:'-20'}))).status,400)
 assert.equal(settings.length,0)
 stale=true;assert.equal((await admin.POST(req(save))).status,409)
 stale=false;assert.equal((await admin.POST(req(save))).value.revision,3)
 assert.equal(settings.at(-1).markup_units,2000)
 const quote=await api.GET({url:req().url+'&product='+productId+'&locations=2'})
 assert.deepEqual(copy(quote.value.variants.map(v=>v.price)),[36,38.4])
 assert.doesNotMatch(JSON.stringify(quote.value),/markup|Cents|campaign_product_id|designer_pricing/)
 const cards=await api.GET({url:req().url+'&cards=1&locations=2'})
 assert.equal(cards.value.prices[productId],36)
 const lines=[{quantity:2,variantId,price:36,designer_pricing:{shareCents:999999}},{quantity:1,variantId:other,price:38.40}]
 rule=fixed
 assert.equal((await api.POST(req({design,lines}))).status,409)
 assert.equal(rows.length,0);assert.equal(drafts.length,0)
 rule=percent
 assert.equal((await api.POST(req({design,lines}))).status,200)
 assert.equal(drafts[0].lineItems[0].priceOverride.amount,'36.00')
 assert.equal(drafts[0].lineItems[1].priceOverride.amount,'38.40')
 assert.equal(rows[0].designer_pricing.shareCents,450)
 assert.equal(rows[1].designer_pricing.shareCents,480)
 assert.equal(rows[0].proof.price,36)
 assert.ok(!rows[0].proof.designer_pricing)
 rule=fixed
 assert.equal((await api.POST(req({productId,variantId,graphicId:'art',quantity:2,price:30}))).status,200)
 assert.equal(drafts[1].lineItems[0].priceOverride.amount,'30.00')
 assert.equal(rows[2].designer_pricing.shareCents,375)
 const payload={id:66,financial_status:'paid',line_items:lines.map((l,i)=>({id:101+i,product_id:1,variant_id:11+i,quantity:l.quantity,price:l.price,properties:[{name:'_fc_design',value:rows[i].id}]}))}
 await importShopifyOrder(payload,'shop')
 assert.deepEqual(items.map(i=>i.contribution_amount),[9,4.8])
 assert.ok(items.every(i=>i.campaign_product_id==='customer-credit'))
 await applyShopifyRefund({order_id:66,refund_line_items:[{line_item_id:101,quantity:1}]})
 rule=null
 await importShopifyOrder(payload,'shop')
 assert.equal(items.length,2);assert.equal(items[0].contribution_amount,9);assert.equal(items[0].refunded_contribution_amount,4.5)
 await assert.rejects(importShopifyOrder({...payload,id:777},'shop'),/verified/)
 await assert.rejects(importShopifyOrder({...payload,line_items:[payload.line_items[0],payload.line_items[0]]},'shop'),/Duplicate/)
 const plain=await api.GET({url:req().url+'&product='+productId+'&locations=2'})
 assert.equal(plain.value.variants[0].price,30)
 {
   rule=percent
   const get=async(query,count)=>api.GET({url:req().url+'&'+query+'&locations=2&embroidered='+count})
   for(const query of ['product='+productId,'cards=1,3'])for(const count of [-1,0.5,3,'abc']){
     assert.equal((await get(query,count)).status,400)
   }
   const mixed=copy(design)
   mixed.placements.front.decorationMethod='Embroidery'
   const shirt=await get('product='+productId,1),cards=await get('cards=1,3',1)
   assert.deepEqual(copy(shirt.value.variants.map(v=>v.price)),[40.80,43.20])
   assert.equal(cards.value.prices[productId],40.80)
   assert.equal(cards.value.prices[hatId],undefined,'Embroidered hats require a variant-specific quote')
   const hat=await get('product='+hatId,2),mixedHat=await get('product='+hatId,1)
   assert.deepEqual(copy(hat.value.variants.map(v=>v.id)),[hatVariant],'Skip hats with no blank cost')
   assert.equal(hat.value.variants[0].price,21.90,'Two embroidered sides use one hat surcharge before markup')
   assert.equal(mixedHat.value.variants[0].price,27.90,'A separate printed side adds the print fee')
   for(const response of [shirt,cards,hat,mixedHat]){
     assert.doesNotMatch(JSON.stringify(response.value),/inventoryItem|unitCost|6\.25|markup|Cents|campaign_product_id|designer_pricing/)
   }
   const checkout=(art,id,price)=>api.POST(req({design:art,embroidered:0,lines:[{quantity:1,variantId:id,price}]}))
   const start=drafts.length
   assert.equal((await checkout(mixed,variantId,36)).status,409,'Checkout prices the design, ignoring a forged printing-only count')
   const invalid=copy(mixed)
   invalid.placements.front.objects[0].ddUrl=invalid.placements.front.objects[0].src='https://cdn.shopify.com/unapproved.png'
   assert.equal((await checkout(invalid,variantId,40.80)).status,400)
   assert.equal(drafts.length,start)
   const order=await checkout(mixed,variantId,40.80)
   assert.equal(order.status,200)
   assert.equal(drafts.at(-1).lineItems[0].priceOverride.amount,'40.80')
   assert.equal(drafts.at(-1).lineItems[0].customAttributes.find(a=>a.key==='Decoration').value,'front · Embroidery, back · Printing')
   const paid=rows.at(-1)
   assert.equal(paid.designer_pricing.shareCents,510)
   assert.equal(paid.proof.design.placements.front.decorationMethod,'Embroidery')
   paid.status='revision_requested'
   paid.revision=1
   const resubmit=art=>api.POST(req({token:order.value.reviewUrl.split('review=')[1],revision:1,design:art}))
   const stitched=copy(mixed)
   stitched.placements.back.decorationMethod='Embroidery'
   assert.ok((await resubmit(stitched)).status>=400,'A revision cannot add unpaid embroidery')
   const swapped=copy(stitched)
   swapped.placements.front.decorationMethod='Printing'
   assert.equal((await resubmit(swapped)).status,400,'A revision cannot move embroidery to another side')
   assert.equal(paid.status,'revision_requested')
   const moved=copy(mixed)
   moved.placements.front.objects[0].left=12
   assert.equal((await resubmit(moved)).status,200)
   assert.equal(paid.proof.design.placements.front.objects[0].left,12)
   assert.equal(paid.proof.price,40.80)
   const cap={...stitched,shopifyProductId:hatId}
   assert.equal((await checkout(cap,unpricedHat,21.90)).status,409)
   assert.equal((await checkout(cap,hatVariant,21.90)).status,200)
   assert.equal(drafts.at(-1).lineItems[0].priceOverride.amount,'21.90')
   assert.equal(rows.at(-1).designer_pricing.shareCents,274)
   rule=null
   console.log('PASS customer embroidery quotes, mixed checkout, private hat costs, approved art and paid revision protection.')
 }
 const sticker={kind:'sticker',width:3,height:3,cut:'contour',border:'#ffffff',removeWhite:false}
 const magnet={...sticker,kind:'magnet',width:12,height:8}
 const printQuote=async spec=>api.POST(req({action:'print-quote',spec}))
 for(const finish of ['white','clear','glitter','holographic'])
 for(const [size,price] of [[3,1.5],[4,2],[5,3]]){
   assert.deepEqual(copy((await printQuote({...sticker,width:size,height:size,finish})).value),{price})
 }
 for(const spec of [{...magnet,finish:'clear'},{...sticker,finish:'foil'},{...sticker,width:4},{...sticker,width:6,height:6},{...magnet,width:-1},{...magnet,height:0},{...magnet,cut:'free'}]){
   assert.equal((await printQuote(spec)).status,400)
 }
 assert.equal((await printQuote({...magnet,cut:'rectangle'})).value.price,24)
 assert.equal((await printQuote(magnet)).value.price,26.4)
 rule=percent
 assert.deepEqual(copy((await printQuote(magnet)).value),{price:31.68})
 const asset=(role,org='org')=>'https://test.example/storage/v1/object/public/store-designer-artwork/'+org+'/prints/'+role+'/'+crypto.randomUUID()+(role==='proof'?'.jpg':'.png')
 const purchase={action:'print-checkout',spec:magnet,quantity:2,price:31.68,graphicId:graphic.id,artworkUrl:graphic.url,proofUrl:asset('proof')}
 const unavailable=asset('proof')
 missing.add(unavailable)
 assert.equal((await api.POST(req({...purchase,proofUrl:unavailable}))).status,400)
 const count=drafts.length
 for(const invalid of [{price:26.4},{quantity:0},{quantity:101},{graphicId:'other'},{artworkUrl:'bogus'},{proofUrl:asset('art')},{graphicId:null,artworkUrl:asset('art','wrong')}]){
   assert.ok((await api.POST(req({...purchase,...invalid}))).status>=400)
 }
 assert.equal((await api.POST(req({design:{...design,printSpec:sticker},lines}))).status,400)
 assert.equal(drafts.length,count)
 assert.equal((await api.POST(req({...purchase,graphicId:null,artworkUrl:asset('art')}))).status,403)
 assert.equal(uploads.length,0,'A private print file cannot enter an approved-only customer order')
 assert.equal(drafts.length,count)
 const checkout=await api.POST(req(purchase))
 assert.equal(checkout.status,200)
 const row=rows.at(-1),cart=drafts.at(-1).lineItems[0]
 assert.equal(row.variant_id,'print:'+row.id)
 assert.equal(cart.variantId,undefined)
 assert.equal(cart.requiresShipping,true)
 assert.equal(cart.quantity,2)
 assert.deepEqual(copy(cart.originalUnitPriceWithCurrency),{amount:'31.68',currencyCode:'USD'})
 assert.equal(cart.customAttributes.find(a=>a.key==='_fc_design').value,row.id)
 assert.equal(row.designer_pricing.shareCents,396)
 assert.deepEqual(copy(row.proof.design.printSpec),magnet)
 assert.equal(row.proof.design.artworkFiles[0],graphic.url)
 assert.equal(row.proof.design.proofImages.front,purchase.proofUrl)
 const customLine={id:201,product_id:null,variant_id:null,quantity:2,price:cart.originalUnitPriceWithCurrency.amount,properties:cart.customAttributes.map(a=>({name:a.key,value:a.value}))}
 const order={id:66,line_items:[customLine]}
 await importShopifyOrder(order,'shop')
 assert.equal(items.at(-1).contribution_amount,7.92)
 await assert.rejects(importShopifyOrder({...order,id:777},'shop'),/verified/)
 await assert.rejects(importShopifyOrder({...order,line_items:[{...customLine,variant_id:11}]},'shop'),/verified/)
 await assert.rejects(importShopifyOrder({...order,line_items:[{...customLine,properties:[{name:'_fc_design',value:rows[0].id}]}]},'shop'),/verified/)
 rule=fixed
 const token=checkout.value.reviewUrl.split('review=')[1]
 const revision={...purchase,token,revision:1,spec:{...magnet,border:'#224466'}}
 row.status='revision_requested'
 row.revision=1
 assert.equal((await api.POST(req({...revision,action:'resubmit'}))).status,400)
 assert.equal((await api.POST(req({...revision,revision:2}))).status,409)
 assert.equal((await api.POST(req({...revision,quantity:1}))).status,400)
 for(const change of [{cut:'rectangle'},{width:10},{height:10},sticker]){
   assert.equal((await api.POST(req({...revision,spec:{...magnet,...change}}))).status,400)
 }
 assert.equal((await api.POST(req(revision))).status,200)
 assert.equal(row.proof.price,purchase.price)
 assert.equal(row.designer_pricing.shareCents,396)
 assert.equal(row.proof.design.printSpec.border,'#224466')
 assert.equal(row.status,'pending_review')
 assert.equal(drafts.length,count+1)
 const holoOrder={...purchase,spec:{...sticker,finish:'holographic'},price:6.5,graphicId:null,artworkUrl:asset('art')}
 assert.equal((await api.POST(req(holoOrder))).status,403)
 designerChoice=null
 const holo=await api.POST(req(holoOrder))
 assert.equal(holo.status,200)
 assert.equal(rows.at(-1).proof.design.printSpec.finish,'holographic')
 assert.ok(drafts.at(-1).lineItems[0].title.includes('Holographic'))
 assert.equal(drafts.at(-1).lineItems[0].customAttributes.find(a=>a.key==='Material').value,'Holographic')
 rows.at(-1).status='revision_requested'
 rows.at(-1).revision=1
 assert.equal((await api.POST(req({...holoOrder,token:holo.value.reviewUrl.split('review=')[1],revision:1,spec:{...sticker,finish:'glitter'}}))).status,400)
 assert.equal(uploads.at(-1).storefront_enabled,false)
 assert.ok(uploads.at(-1).deleted_at)
 assert.equal(rows.at(-1).graphic_id,uploads.at(-1).id)
 assert.equal(rows.at(-1).designer_pricing.shareCents,375)
 assert.equal(drafts.at(-1).lineItems[0].originalUnitPriceWithCurrency.amount,'6.50')
 designerChoice='enabled'
 const deniedRevision=await api.POST(req({...holoOrder,graphicId:rows.at(-1).graphic_id,token:holo.value.reviewUrl.split('review=')[1],revision:1}))
 assert.equal(deniedRevision.status,400)
 assert.equal(rows.at(-1).status,'revision_requested')
 designerChoice=null
 console.log('PASS customer designer: organization choice, locked stores, disabled checkout, approved logos, revisions and legacy defaults.')
 // Verify paid custom lines with no catalog variant enter the same review
 // and fulfillment hold flow. A garment line cannot satisfy a print review.
 const held=[],released=[],synced=[]
 let paidVariant={id:variantId}
 const paidOrder={id:gid('Order',66),displayFinancialStatus:'PAID',lineItems:{nodes:[{id:'line',customAttributes:cart.customAttributes}]}}
 const fulfillment={id:'fulfillment',lineItems:{nodes:[{id:'f-line',remainingQuantity:2,lineItem:{id:'line'}}]},fulfillmentHolds:[]}
 modules['./order-sync']={syncCustomDesignOrder:async id=>synced.push(id)}
 modules['@/lib/shopify/admin']={shopifyGraphQL:async(query,args)=>{
   if(query.includes('draftOrder(id:')){
     paidOrder.lineItems.nodes[0].variant=paidVariant
     return {draftOrder:{order:paidOrder}}
   }
   if(query.includes('fulfillmentOrders(first:'))return {order:{fulfillmentOrders:{nodes:[fulfillment]}}}
   if(query.includes('fulfillmentOrderHold(')){
     held.push(args)
     fulfillment.fulfillmentHolds.push({id:'hold',handle:args.hold.handle,heldByRequestingApp:true})
     return {fulfillmentOrderHold:{userErrors:[]}}
   }
   if(query.includes('fulfillmentOrderReleaseHold(')){
     released.push(args)
     return {fulfillmentOrderReleaseHold:{userErrors:[]}}
   }
   throw Error('Unexpected fulfillment request')
 }}
 const {reconcileDesign}=load('@/lib/customer-design/fulfillment')
 row.status='awaiting_payment'
 await assert.rejects(reconcileDesign(row),/verified/)
 assert.equal(held.length,0)
 paidVariant=null
 await reconcileDesign(row)
 assert.equal(held[0].hold.handle,'design-'+row.id)
 assert.equal(row.status,'pending_review')
 assert.equal(row.shopify_line_id,'line')
 await reconcileDesign({...row,status:'approved'})
 assert.equal(released[0].holds[0],'hold')
 assert.equal(row.hold_released,true)
 assert.ok(synced.every(id=>id===paidOrder.id))
 console.log('PASS print checkout, uploads, contour pricing, order attribution, frozen paid revisions, fulfillment hold and release.')
 console.log('PASS customer pricing: admin checks, price privacy, fixed and percentage, stale quote, both checkout paths, per-size earnings, refunds, historical and repeated imports.')
})().catch(error=>{console.error(error);process.exitCode=1})
