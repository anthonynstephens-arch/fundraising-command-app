const assert = require('node:assert/strict')
const fs = require('node:fs')

const read = file => fs.readFileSync(file, 'utf8')
const storefront = read('components/storefront/BaseStorefront.tsx')
const campaignData = read('lib/public/storefront.ts')
const checkout = read('app/api/storefront/checkout/route.ts')
const publicCampaigns = read('lib/public/campaigns.ts')

assert.ok(storefront.includes('fundraiser-command-cart:${campaign.id}'), 'Cart storage must be scoped to one campaign')
assert.ok(storefront.includes('variantId:variant.id'), 'Cart items must store the selected Shopify variant ID')
assert.ok(storefront.includes('/api/storefront/checkout'), 'Checkout must use the validated server handoff')
assert.ok(storefront.includes('product.options.every'), 'Variant selection must match every Shopify option')
assert.ok(campaignData.includes('variants(first: 250)'), 'Live Shopify variants must be loaded for product selection')
assert.ok(campaignData.includes('inventoryPolicy'), 'Live inventory policy must control availability')
assert.ok(publicCampaigns.includes('shopifyVariantId:String(row.shopify_variant_id)'), 'Campaign products must expose real Shopify variant IDs')
assert.ok(checkout.includes('.eq("campaign_id",campaign.id).eq("is_active",true)'), 'Checkout must reject variants outside the campaign')
assert.ok(checkout.includes('inventoryQuantity>=quantity'), 'Checkout must revalidate requested inventory quantity')
assert.ok(checkout.includes('attributes[fundraiser_campaign_id]'), 'Shopify cart must retain campaign attribution')
assert.ok(checkout.includes('Array.from(consolidated,([id,quantity])=>`${id}:${quantity}`).join(",")'), 'Shopify cart permalink must preserve every variant and quantity')

console.log('PASS: storefront variants, campaign-scoped cart, inventory validation, and Shopify handoff are wired.')

const {manakoaArtwork,manakoaPreviewMap,frontPlacement}=require('../lib/public/manakoa-preview.ts')
const print={
  type:'Image',originX:'center',originY:'center',visible:true,opacity:1,
  ddUrl:'https://cuzxnryslupnrlasntxl.supabase.co/storage/v1/object/public/store-designer-artwork/org/ab-08.png',
  width:1000,height:400,scaleX:0.15,scaleY:0.15,left:320,top:275
}
const choices=[['Unisex','Black','S'],['Unisex','Charcoal','S'],['Unisex','Charcoal','M'],['Youth','Black','S'],['Youth','Charcoal','S']]
const variants=choices.map((options,i)=>({
  id:'gid://shopify/ProductVariant/90000'+i,title:options.join(' / '),
  selectedOptions:options.map((value,j)=>({name:['Fit','Color','Size'][j],value}))
}))
const record={
  updatedAt:'2026-11-01T12:00:00Z',organizationId:'org',
  pricing:variants.map((v,i)=>({title:v.title,sourceProductId:choices[i][0],sourceVariantId:'base-'+i})),
  design:{
    shopifyProductId:'Unisex',garmentColor:'Black',
    garments:['Unisex','Youth'].map(fit=>({fit,productId:fit,colors:['Black','Charcoal']})),
    placements:{front:{canvas:{width:600,height:720},objects:[print]}}
  }
}
const previews=manakoaPreviewMap('manakoa-volleyball','org',record,variants)
assert.equal(previews.size,3,'One original proof and three distinct fallback views, shared across sizes')
assert.ok(!previews.has('["Unisex","Black"]'))
assert.match(previews.get('["Unisex","Charcoal"]'),/^\/stores\/play-manakoa\/volleyball\/preview\/900001-\d+\.webp$/)
assert.notEqual(previews.get('["Unisex","Charcoal"]'),previews.get('["Youth","Charcoal"]'))
assert.equal(manakoaPreviewMap('another-store','org',record,variants).size,0)
assert.equal(manakoaPreviewMap('manakoa-volleyball','other',record,variants).size,0)
assert.deepEqual(manakoaArtwork(record,'org'),{url:print.ddUrl,width:300,height:120,left:490,top:490})
record.design.garments[0].title='Hooded Sweatshirt SF500'
record.design.garments[1].title='Youth Hooded Sweatshirt SF500B'
const fronts=manakoaPreviewMap('manakoa-volleyball','org',record,variants)
assert.equal(fronts.size,4,'The default black hoodie must also use a straight-on photo')
assert.ok([...fronts.values()].every(url=>url.endsWith('?view=flat-v1')))
const art=manakoaArtwork(record,'org')
const adult=frontPlacement('SF500',art), youth=frontPlacement('SF500B',art)
assert.equal(adult.left+art.width/2,600)
assert.equal(youth.left+art.width/2,600)
assert.ok(youth.top<adult.top,'The folded youth hood leaves a higher chest area')
assert.deepEqual(frontPlacement(undefined,art),{left:490,top:490})
assert.equal(art.left,490,'Only the preview is recentered')
print.angle=45
assert.equal(manakoaPreviewMap('manakoa-flag-football','org',record,variants).size,0)
print.angle=0
print.ddUrl='https://invalid.example/logo.png'
assert.equal(manakoaArtwork(record,'org'),undefined)
console.log('PASS: legacy Manakoa photos follow fit and color, keep the original proof and restrict artwork sources.')

const {storeGroups,validSections}=require('../lib/public/store-sections.ts')
const items=['101','102','103','104'].map(id=>({id}))
const groups=validSections([
  {id:'new',title:' New   arrivals ',productIds:['102','101','102']},
  {id:'youth',title:'Youth',productIds:['101','103']},
  {id:'hidden',title:'More to come',productIds:[]}
],new Set(items.map(p=>p.id)))
assert.equal(groups[0].title,'New arrivals')
assert.deepEqual(storeGroups(items,groups).map(g=>[g.title,g.items.map(p=>p.id)]),
  [['New arrivals',['102','101']],['Youth',['101','103']],['More gear',['104']]])
assert.deepEqual(storeGroups(items,[]),[])
assert.deepEqual(storeGroups(items,[{id:'old',title:'Retired',productIds:['999']}]),[])
assert.throws(()=>validSections(groups,new Set(['101'])),/no longer/)
assert.throws(()=>validSections([{id:'test',title:' ',productIds:[]}],new Set()),/title/)
assert.throws(()=>validSections([{id:'a',title:'Youth',productIds:[]},{id:'b',title:'youth',productIds:[]}],new Set()),/distinct/)
console.log('PASS: section order, duplicate products, stale listings and unassigned garments.')
require('./manakoa-back-print.cjs')
require('./store-sections.cjs')
require('./shopify-admin.cjs')

