import {NextResponse} from 'next/server'
import {createHash,randomBytes,randomUUID} from 'node:crypto'
import type {createAdminClient} from '@/lib/supabase/admin'
import {shopifyGraphQL} from '@/lib/shopify/admin'
import {graphicsFor} from '@/lib/customer-design/store'
import {pricedVariant} from '@/lib/customer-design/pricing'
import {readDesignerPricing} from '@/lib/customer-design/pricing-store'
import {parsePrintSpec,printBase,printLabel,printSize,printFinish} from '@/lib/prints/spec'
import {checkPrintFile} from '@/lib/prints/assets'

type Database=ReturnType<typeof createAdminClient>
type Store={id:string;organization_id:string;slug:string;approvedArtworkOnly:boolean}
const fail=(error:string,status=400)=>NextResponse.json({error},{status})

// A review requires a graphic reference. Keep customer uploads outside every
// shared artwork picker, including portal pickers, from the moment of insertion.
async function uploadedGraphic(db:Database,org:string,url:string){
  const graphics=db.from('organization_graphics')
  const result=await graphics.upsert({
    organization_id:org,name:'Customer artwork',url,storefront_enabled:false,
    deleted_at:new Date().toISOString()
  },{onConflict:'organization_id,url',ignoreDuplicates:true})
  if(result.error)throw result.error
  const saved=await db.from('organization_graphics').select('id,name,url').eq('organization_id',org)
    .eq('url',url).eq('storefront_enabled',false).not('deleted_at','is',null).single()
  if(saved.error||!saved.data)throw saved.error||Error('Artwork unavailable.')
  return saved.data
}

export async function printOrder(req:Request,body:any,store:Store,db:Database,paid?:any){
  const org=store.organization_id
  let spec:ReturnType<typeof parsePrintSpec>
  try{spec=parsePrintSpec(body.spec)}
  catch{return fail('Choose a valid product, size and cut.')}

  // Revisions stay on the paid order and retain its pricing snapshot, even
  // when the store changes the markup between payment and review.
  let price:number,pricing=null
  if(paid){
    const prior=paid.proof.design?.printSpec
    if(paid.variant_id!=='print:'+paid.id||!prior||prior.kind!==spec.kind||
       prior.width!==spec.width||prior.height!==spec.height||prior.cut!==spec.cut||printFinish(prior)!==printFinish(spec)||
       (body.quantity!==undefined&&paid.quantity!==body.quantity))
      return fail('Keep the product, dimensions, cut and quantity from the paid order.')
    price=paid.proof.price
  }else{
    const rule=await readDesignerPricing(db,store.id)
    const quoted=pricedVariant({price:printBase(spec)},rule)
    price=quoted.variant.price
    pricing=quoted.pricing
    if(body.action==='print-quote')return NextResponse.json({price},{headers:{'Cache-Control':'private, no-store'}})
    if(!Number.isInteger(body.quantity)||body.quantity<1||body.quantity>100)return fail('Choose 1 to 100 items.')
    if(body.price!==price)return fail('Pricing has changed. Refresh to confirm the current total.',409)
  }

  let proofUrl:string,upload:string|undefined
  // In approved-only mode, verify the selected logo against today's catalog on
  // every checkout and revision. A private upload or an old proof is insufficient.
  if(store.approvedArtworkOnly&&!body.graphicId)return fail('Choose a logo approved by this store.',403)
  const previous=store.approvedArtworkOnly?undefined:paid?.proof.graphic
  let graphic=previous?.url===body.artworkUrl&&previous?.id===body.graphicId?previous:null
  try{
    ;[proofUrl,upload]=await Promise.all([
      checkPrintFile(body.proofUrl,'proof',org),
      !graphic&&!body.graphicId?checkPrintFile(body.artworkUrl,'art',org):undefined
    ])
  }catch{return fail('Upload the artwork and proof again.')}
  if(!graphic&&!upload){
    graphic=(await graphicsFor(org)).find((g:{id:string;url:string})=>g.id===body.graphicId&&g.url===body.artworkUrl)
    if(!graphic)return fail(store.approvedArtworkOnly?'Choose a logo approved by this store.':'Choose an available logo or upload your own artwork.')
  }

  if(!paid){
    const config=await shopifyGraphQL('query{shop{currencyCode} currentAppInstallation{accessScopes{handle}}}')
    const scopes=new Set(config.currentAppInstallation.accessScopes.map((s:any)=>s.handle))
    if(config.shop.currencyCode!=='USD'||!scopes.has('write_merchant_managed_fulfillment_orders')||!scopes.has('write_draft_orders'))
      return fail('Custom checkout is awaiting store configuration.',503)
  }
  if(upload)graphic=await uploadedGraphic(db,org,upload)

  const id=paid?.id||randomUUID()
  const garment=printLabel(spec)
  const material=printFinish(spec)
  const variant=[printSize(spec),material,spec.cut==='contour'?'Contour cut':material?'Square':'Rectangle'].filter(Boolean).join(' · ')
  const design={
    designId:id,printSpec:spec,artworkFiles:[graphic.url],proofImages:{front:proofUrl},
    printDimensions:{front:{widthIn:spec.width,heightIn:spec.height}}
  }
  const proof={...paid?.proof,garment,variant,image:proofUrl,graphic,graphics:[graphic],design,price}
  const reviews=db.from('customer_design_reviews')
  if(paid){
    const updated=await reviews.update({
      proof,graphic_id:graphic.id,status:'pending_review',revision:paid.revision+1,updated_at:new Date().toISOString()
    }).eq('id',id).eq('campaign_id',store.id).eq('revision',paid.revision)
      .eq('status','revision_requested').select('id').maybeSingle()
    if(updated.error)throw updated.error
    return updated.data?NextResponse.json({ok:true}):fail('Proof already updated.',409)
  }

  const token=randomBytes(32).toString('hex')
  const reviewUrl=new URL('/customize/'+store.slug,new URL(req.url).origin)
  reviewUrl.hash='review='+token
  const inserted=await reviews.insert({
    id,campaign_id:store.id,graphic_id:graphic.id,variant_id:'print:'+id,
    quantity:body.quantity,designer_pricing:pricing,proof,
    customer_token_hash:createHash('sha256').update(token).digest('hex')
  })
  if(inserted.error)throw inserted.error
  // Custom physical line items have no catalog variant. The private design
  // reference and the verified draft order bind them to a specific proof.
  const input={
    tags:['Custom Design',garment],
    customAttributes:[{key:'fundraiser_campaign_id',value:store.id},{key:'fundraiser_organization_id',value:org}],
    lineItems:[{
      title:'Custom '+garment+' · '+variant,quantity:body.quantity,requiresShipping:true,taxable:true,
      originalUnitPriceWithCurrency:{amount:price.toFixed(2),currencyCode:'USD'},
      customAttributes:[
        {key:'_fc_design',value:id},{key:'Artwork',value:graphic.name.slice(0,250)},
        ...(material?[{key:'Material',value:material}]:[]),{key:'Design ID',value:id},{key:'Design review link',value:reviewUrl.href}
      ]
    }]
  }
  const result=await shopifyGraphQL('mutation($input:DraftOrderInput!){draftOrderCreate(input:$input){draftOrder{id invoiceUrl} userErrors{message}}}',{input})
  const draft=result.draftOrderCreate.draftOrder
  if(!draft?.id||!draft.invoiceUrl||result.draftOrderCreate.userErrors?.length)throw Error('Custom print checkout unavailable.')
  const saved=await db.from('customer_design_reviews').update({draft_order_id:draft.id}).eq('id',id)
  if(saved.error)throw saved.error
  return NextResponse.json({checkoutUrl:draft.invoiceUrl,reviewUrl:reviewUrl.href})
}
