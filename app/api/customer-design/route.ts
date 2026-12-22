import {printOrder} from '@/lib/customer-design/print-order'
import {pricedVariant} from '@/lib/customer-design/pricing'
import {readDesignerPricing} from '@/lib/customer-design/pricing-store'
import {approvedStudioDesign} from '@/lib/customer-design/studio-design'
import {placements} from '@/lib/artwork/placement'
import {NextResponse} from 'next/server'
import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {createAdminClient} from '@/lib/supabase/admin'
import {designStore,garments,garmentOptions,graphicsFor,customerCardPrices} from '@/lib/customer-design/store'
import {shopifyGraphQL} from '@/lib/shopify/admin'
const fail=(message:string,status=400)=>NextResponse.json({error:message},{status})
const hash=(v:string)=>createHash('sha256').update(v).digest('hex')
export async function GET(req:Request){
  try{
    const q=new URL(req.url).searchParams,store=await designStore(q.get('slug')||'')
    if(!store)return fail('Store unavailable.',403)
    if(q.has('product')||q.has('cards')){
      const locations=q.has('locations')?Number(q.get('locations')):1
      const embroidered=Number(q.get('embroidered')||0)
      if(!Number.isInteger(locations)||locations<1||locations>4||!Number.isInteger(embroidered)||embroidered<0||embroidered>locations)return fail('Check your decoration locations.')
      const rule=await readDesignerPricing(createAdminClient(),store.id)
      const headers={'Cache-Control':'private, no-store'}
      if(q.has('cards')){
        const ids=q.get('cards')!.split(',').map(id=>'gid://shopify/Product/'+id)
        return NextResponse.json({prices:await customerCardPrices(ids,locations,rule,embroidered)},{headers})
      }
      const garment=await garmentOptions(q.get('product')!,locations,embroidered)
      const variants=garment.variants.map(variant=>pricedVariant(variant,rule).variant)
      return NextResponse.json({...garment,variants},{headers})
    }
    return NextResponse.json(await garments(q.get('cursor')))
  }catch{return fail('Unable to load garments. Please retry.',503)}
}
export async function POST(req:Request){
  try{
    if(req.headers.get('origin')!==new URL(req.url).origin)return fail('Invalid origin.',403)
    if(Number(req.headers.get('content-length')||0)>600000)return fail('Design is too large.',413)
    const b=await req.json(),store=await designStore(b.slug)
    if(!store)return fail('Store unavailable.',403)
    const db=createAdminClient()
    const mkStoreId=store.id
    const mk=store.slug.startsWith('manakoa-')&&req.headers.get('cookie')?.includes('__Host-mk-')?await import('@/lib/manakoa/server'):null
    const owner=mk?await mk.member(store.id):null
    async function credit(lines:{id:string,quantity:number}[]){
      if(!owner||!mk)return []
      const params=new URLSearchParams(),choices=new Map<string,number>()
      for(const l of lines){const id=String(l.id).split('/').pop()!;choices.set(id,(choices.get(id)||0)+l.quantity)}
      await mk.ticket(mkStoreId,[],choices,new Map(),params)
      return Array.from(params,([key,value])=>({key:key.slice(11,-1),value}))
    }
    if(b.design?.printSpec!==undefined)return fail('Use the sticker or car magnet designer for this product.')
    const printing=b.action==='print-checkout'||b.action==='print-quote'
    if(printing&&!b.token)return await printOrder(req,b,store,db)
    if(b.printWidth!==undefined&&(typeof b.printWidth!=='number'||!Number.isFinite(b.printWidth)||b.printWidth<0.25||b.printWidth>24||Math.round(b.printWidth*100)/100!==b.printWidth))return fail('Choose a print width between 0.25 and 24 inches, with up to two decimal places.')
    if(b.placement!==undefined&&!Object.hasOwn(placements,b.placement))return fail('Choose a valid garment placement.')
    if(b.token){
      const {data:row,error}=await db.from('customer_design_reviews').select('id,status,revision,revision_note,proof,quantity,variant_id').eq('campaign_id',store.id).eq('customer_token_hash',hash(String(b.token))).maybeSingle()
      if(error)throw error
      if(!row)return fail('Review link unavailable.',404)
      if(b.action==='status'){
        if(row.status==='revision_requested'&&!row.proof.design){
          const legacy=await shopifyGraphQL('query($id:ID!){node(id:$id){... on ProductVariant{product{id} selectedOptions{name value}}}}',{id:row.variant_id})
          return NextResponse.json({...row,productId:legacy.node?.product.id,garmentColor:legacy.node?.selectedOptions.find((o:any)=>/colou?r/i.test(o.name))?.value})
        }
        return NextResponse.json(row)
      }
      if(row.status!=='revision_requested'||b.revision!==row.revision)return fail('Refresh to see the current proof.',409)
      if(row.variant_id==='print:'+row.id||printing){
        if(b.action!=='print-checkout')return fail('Open the original designer to revise this product.')
        return await printOrder(req,b,store,db,row)
      }
      if(b.design){
        const graphics=await graphicsFor(store.organization_id)
        let checked
        try{checked=approvedStudioDesign(b.design,graphics)}
        catch{return fail('Use approved store artwork and review a new proof for each decorated side.')}
        const paidVariant=await shopifyGraphQL('query($id:ID!){node(id:$id){... on ProductVariant{product{id} selectedOptions{name value}}}}',{id:row.variant_id})
        if(!paidVariant.node||checked.design.shopifyProductId!==paidVariant.node.product.id)return fail('Keep the garment from your paid order.')
        const paidColor=paidVariant.node.selectedOptions.find((o:any)=>/colou?r/i.test(o.name))?.value
        if(paidColor&&checked.design.garmentColor!==paidColor)return fail('Keep the garment color from your paid order.')
        const paidSides=Object.keys(row.proof.design?.proofImages||{front:1})
        const paidEmbroidery=paidSides.filter(side=>row.proof.design?.placements?.[side]?.decorationMethod==='Embroidery')
        if(checked.design.shopifyProductId!==row.proof.design?.shopifyProductId && row.proof.design) return fail('Keep the garment from your paid order.')
        if(row.proof.design&&checked.design.garmentColor!==row.proof.design.garmentColor)return fail('Keep the garment color from your paid order.')
        if(checked.locations>paidSides.length||checked.embroidered!==paidEmbroidery.length||
          paidEmbroidery.some(side=>!checked.design.proofImages[side]||checked.design.placements[side]?.decorationMethod!=='Embroidery'))
          return fail('Keep the embroidery and number of locations included in your paid order.')
        const proof={...row.proof,graphic:checked.graphics[0],graphics:checked.graphics,design:checked.design}
        const updated=await db.from('customer_design_reviews').update({proof,graphic_id:checked.graphics[0].id,status:'pending_review',revision:row.revision+1,updated_at:new Date().toISOString()}).eq('id',row.id).eq('revision',row.revision).eq('status','revision_requested').select('id').maybeSingle()
        if(updated.error)throw updated.error
        return updated.data?NextResponse.json({ok:true}):fail('Proof already updated.',409)
      }
      if(row.proof.design)return fail('Open the original designer to revise this garment.')
      const graphic=(await graphicsFor(store.organization_id)).find(g=>g.id===b.graphicId)
      if(!graphic)return fail('Choose an approved graphic.')
      if(b.printWidth!==undefined)graphic.print_width_inches=b.printWidth
    if(b.placement)graphic.garment_placement=b.placement
      const {data,error:updateError}=await db.from('customer_design_reviews').update({proof:{...row.proof,graphic},graphic_id:graphic.id,status:'pending_review',revision:row.revision+1,updated_at:new Date().toISOString()}).eq('id',row.id).eq('revision',row.revision).eq('status','revision_requested').select('id').maybeSingle()
      if(updateError)throw updateError
      return data?NextResponse.json({ok:true}):fail('Proof already updated.',409)
    }
    if(b.design){
      const graphics=await graphicsFor(store.organization_id)
      let checked
      try{checked=approvedStudioDesign(b.design,graphics)}
      catch{return fail('Use approved store artwork and review a new proof for each decorated side.')}
      if(!Array.isArray(b.lines)||!b.lines.length||b.lines.length>30)return fail('Enter quantities for your sizes.')
      if(new Set(b.lines.map((l:any)=>l.variantId)).size!==b.lines.length)return fail('Combine quantities for each size.')
      const [garment,rule]=await Promise.all([
        garmentOptions(checked.design.shopifyProductId,checked.locations,checked.embroidered),readDesignerPricing(db,store.id)
      ])
      const lines=[]
      for(const line of b.lines){
        const blank=garment.variants.find(v=>v.id===line.variantId)
        if(!blank||(blank.color&&blank.color!==checked.design.garmentColor)||!Number.isInteger(line.quantity)||line.quantity<1||line.quantity>100)return fail('Refresh your sizes and prices.',409)
        const {variant,pricing}=pricedVariant(blank,rule)
        if(variant.price!==line.price)return fail('Pricing has changed. Reopen the review to confirm the new total.',409)
        lines.push({variantId:variant.id,quantity:line.quantity,variant,pricing})
      }
      if(lines.reduce((n:number,l:any)=>n+l.quantity,0)>100)return fail('Choose up to 100 garments per checkout.')
      const config=await shopifyGraphQL('query{shop{currencyCode} currentAppInstallation{accessScopes{handle}}}')
      const scopes=new Set(config.currentAppInstallation.accessScopes.map((s:any)=>s.handle))
      if(!scopes.has('write_merchant_managed_fulfillment_orders')||!scopes.has('write_draft_orders'))return fail('Custom checkout is awaiting store connection permissions.',503)
      const records=lines.map((line:any)=>{
        const id=randomUUID(),token=randomBytes(32).toString('hex')
        const reviewUrl=new URL('/customize/'+store.slug,new URL(req.url).origin)
        reviewUrl.hash='review='+token
        return {id,token,reviewUrl:reviewUrl.href,line}
      })
      const rows=records.map((r:any)=>({id:r.id,campaign_id:store.id,...(owner?{mk_player:owner.id}:{}),graphic_id:checked.graphics[0].id,variant_id:r.line.variantId,quantity:r.line.quantity,designer_pricing:r.line.pricing,proof:{garment:garment.title,variant:r.line.variant.title,image:r.line.variant.image,graphic:checked.graphics[0],graphics:checked.graphics,design:checked.design,price:r.line.variant.price},customer_token_hash:hash(r.token)}))
      const insert=await db.from('customer_design_reviews').insert(rows)
      if(insert.error)throw insert.error
      const result=await shopifyGraphQL(`mutation($input:DraftOrderInput!){draftOrderCreate(input:$input){draftOrder{id invoiceUrl} userErrors{message}}}`,{input:{tags:['Custom Design'],customAttributes:[...await credit(records.map((r:any)=>({id:r.line.variantId,quantity:r.line.quantity}))),{key:'fundraiser_campaign_id',value:store.id},{key:'fundraiser_organization_id',value:store.organization_id}],lineItems:records.map((r:any)=>({variantId:r.line.variantId,quantity:r.line.quantity,priceOverride:{amount:r.line.variant.price.toFixed(2),currencyCode:config.shop.currencyCode},customAttributes:[{key:'_fc_design',value:r.id},{key:'Artwork',value:checked.graphics.map(g=>g.name).join(', ').slice(0,250)},{key:'Design ID',value:checked.design.designId},{key:'Decoration',value:Object.keys(checked.design.proofImages).map(side=>side+' · '+checked.design.placements[side].decorationMethod).join(', ')},{key:'Print dimensions',value:JSON.stringify(checked.design.printDimensions).slice(0,250)},{key:'Design review link',value:r.reviewUrl}]}))}})
      const draft=result.draftOrderCreate.draftOrder
      if(!draft)throw Error('Checkout unavailable.')
      const saved=await db.from('customer_design_reviews').update({draft_order_id:draft.id}).in('id',records.map((r:any)=>r.id))
      if(saved.error)throw saved.error
      return NextResponse.json({checkoutUrl:draft.invoiceUrl,reviewUrl:records[0].reviewUrl})
    }
    const graphic=(await graphicsFor(store.organization_id)).find(g=>g.id===b.graphicId)
    if(!graphic||!Number.isInteger(b.quantity)||b.quantity<1||b.quantity>100)return fail('Choose valid artwork and quantity.')
    if(b.printWidth!==undefined)graphic.print_width_inches=b.printWidth
    if(b.placement)graphic.garment_placement=b.placement
    const [garment,rule]=await Promise.all([garmentOptions(b.productId),readDesignerPricing(db,store.id)])
    const blank=garment.variants.find(v=>v.id===b.variantId)
    if(!blank)return fail('Refresh garment options to confirm the current price.',409)
    const {variant,pricing}=pricedVariant(blank,rule)
    if(variant.price!==b.price)return fail('Refresh garment options to confirm the current price.',409)
    const config=await shopifyGraphQL('query{shop{currencyCode} currentAppInstallation{accessScopes{handle}}}')
    const scopes=new Set(config.currentAppInstallation.accessScopes.map((s:any)=>s.handle))
    if(!scopes.has('write_merchant_managed_fulfillment_orders')||!scopes.has('write_draft_orders'))return fail('Checkout is waiting for the shop’s fulfillment and draft order permissions.',503)
    const id=randomUUID(),token=randomBytes(32).toString('hex')
    const proof={garment:garment.title,variant:variant.title,image:variant.image,graphic,price:variant.price}
    const {error}=await db.from('customer_design_reviews').insert({id,campaign_id:store.id,...(owner?{mk_player:owner.id}:{}),graphic_id:graphic.id,variant_id:variant.id,quantity:b.quantity,designer_pricing:pricing,proof,customer_token_hash:hash(token)})
    if(error)throw error
    const reviewUrl=new URL('/customize/'+store.slug,new URL(req.url).origin)
    reviewUrl.hash='review='+token
    const attrs=[{key:'_fc_design',value:id},{key:'Artwork',value:graphic.name},{key:'Print',value:graphic.print_width_inches+' in · '+graphic.garment_placement},{key:'Design review link',value:reviewUrl.href}]
    const result=await shopifyGraphQL(`mutation($input:DraftOrderInput!){draftOrderCreate(input:$input){draftOrder{id invoiceUrl} userErrors{message}}}`,{input:{tags:['Custom Design'],customAttributes:[...await credit([{id:variant.id,quantity:b.quantity}]),{key:'fundraiser_campaign_id',value:store.id},{key:'fundraiser_organization_id',value:store.organization_id}],lineItems:[{variantId:variant.id,quantity:b.quantity,priceOverride:{amount:variant.price.toFixed(2),currencyCode:config.shop.currencyCode},customAttributes:attrs}]}})
    const draft=result.draftOrderCreate.draftOrder
    if(!draft)throw Error('Checkout unavailable.')
    const saved=await db.from('customer_design_reviews').update({draft_order_id:draft.id}).eq('id',id)
    if(saved.error)throw saved.error
    return NextResponse.json({checkoutUrl:draft.invoiceUrl,reviewUrl:reviewUrl.href})
  }catch(e){console.error('Custom design checkout failed',e);return fail('Unable to process this design. Please try again.',503)}
}
