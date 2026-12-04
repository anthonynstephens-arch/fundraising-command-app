import {placements} from '@/lib/artwork/placement'
import {NextResponse} from 'next/server'
import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {createAdminClient} from '@/lib/supabase/admin'
import {designStore,garments,garmentOptions,graphicsFor} from '@/lib/customer-design/store'
import {shopifyGraphQL} from '@/lib/shopify/admin'
const fail=(message:string,status=400)=>NextResponse.json({error:message},{status})
const hash=(v:string)=>createHash('sha256').update(v).digest('hex')
export async function GET(req:Request){
  try{
    const q=new URL(req.url).searchParams,store=await designStore(q.get('slug')||'')
    if(!store)return fail('Store unavailable.',403)
    if(q.has('product'))return NextResponse.json(await garmentOptions(q.get('product')!))
    return NextResponse.json(await garments(q.get('cursor')))
  }catch{return fail('Unable to load garments. Please retry.',503)}
}
export async function POST(req:Request){
  try{
    if(req.headers.get('origin')!==new URL(req.url).origin)return fail('Invalid origin.',403)
    const b=await req.json(),store=await designStore(b.slug)
    if(!store)return fail('Store unavailable.',403)
    const db=createAdminClient()
    if(b.printWidth!==undefined&&(typeof b.printWidth!=='number'||!Number.isFinite(b.printWidth)||b.printWidth<0.25||b.printWidth>24||Math.round(b.printWidth*100)/100!==b.printWidth))return fail('Choose a print width between 0.25 and 24 inches, with up to two decimal places.')
    if(b.placement!==undefined&&!Object.hasOwn(placements,b.placement))return fail('Choose a valid garment placement.')
    if(b.token){
      const {data:row,error}=await db.from('customer_design_reviews').select('id,status,revision,revision_note,proof,quantity').eq('campaign_id',store.id).eq('customer_token_hash',hash(String(b.token))).maybeSingle()
      if(error)throw error
      if(!row)return fail('Review link unavailable.',404)
      if(b.action==='status')return NextResponse.json(row)
      if(row.status!=='revision_requested'||b.revision!==row.revision)return fail('Refresh to see the current proof.',409)
      const graphic=(await graphicsFor(store.organization_id)).find(g=>g.id===b.graphicId)
      if(!graphic)return fail('Choose an approved graphic.')
      if(b.printWidth!==undefined)graphic.print_width_inches=b.printWidth
    if(b.placement)graphic.garment_placement=b.placement
      const {data,error:updateError}=await db.from('customer_design_reviews').update({proof:{...row.proof,graphic},graphic_id:graphic.id,status:'pending_review',revision:row.revision+1,updated_at:new Date().toISOString()}).eq('id',row.id).eq('revision',row.revision).eq('status','revision_requested').select('id').maybeSingle()
      if(updateError)throw updateError
      return data?NextResponse.json({ok:true}):fail('Proof already updated.',409)
    }
    const graphic=(await graphicsFor(store.organization_id)).find(g=>g.id===b.graphicId)
    if(!graphic||!Number.isInteger(b.quantity)||b.quantity<1||b.quantity>100)return fail('Choose valid artwork and quantity.')
    if(b.printWidth!==undefined)graphic.print_width_inches=b.printWidth
    if(b.placement)graphic.garment_placement=b.placement
    const garment=await garmentOptions(b.productId),variant=garment.variants.find(v=>v.id===b.variantId)
    if(!variant||variant.price!==b.price)return fail('Refresh garment options to confirm the current price.',409)
    const config=await shopifyGraphQL('query{shop{currencyCode} currentAppInstallation{accessScopes{handle}}}')
    const scopes=new Set(config.currentAppInstallation.accessScopes.map((s:any)=>s.handle))
    if(!scopes.has('write_merchant_managed_fulfillment_orders')||!scopes.has('write_draft_orders'))return fail('Checkout is waiting for the shop’s fulfillment and draft order permissions.',503)
    const id=randomUUID(),token=randomBytes(32).toString('hex')
    const proof={garment:garment.title,variant:variant.title,image:variant.image,graphic,price:variant.price}
    const {error}=await db.from('customer_design_reviews').insert({id,campaign_id:store.id,graphic_id:graphic.id,variant_id:variant.id,quantity:b.quantity,proof,customer_token_hash:hash(token)})
    if(error)throw error
    const reviewUrl=new URL('/customize/'+store.slug,process.env.APP_URL||new URL(req.url).origin)
    reviewUrl.hash='review='+token
    const attrs=[{key:'_fc_design',value:id},{key:'Artwork',value:graphic.name},{key:'Print',value:graphic.print_width_inches+' in · '+graphic.garment_placement},{key:'Design review link',value:reviewUrl.href}]
    const result=await shopifyGraphQL(`mutation($input:DraftOrderInput!){draftOrderCreate(input:$input){draftOrder{id invoiceUrl} userErrors{message}}}`,{input:{tags:['Custom Design'],customAttributes:[{key:'fundraiser_campaign_id',value:store.id},{key:'fundraiser_organization_id',value:store.organization_id}],lineItems:[{variantId:variant.id,quantity:b.quantity,priceOverride:{amount:variant.price.toFixed(2),currencyCode:config.shop.currencyCode},customAttributes:attrs}]}})
    const draft=result.draftOrderCreate.draftOrder
    if(!draft)throw Error('Checkout unavailable.')
    const saved=await db.from('customer_design_reviews').update({draft_order_id:draft.id}).eq('id',id)
    if(saved.error)throw saved.error
    return NextResponse.json({checkoutUrl:draft.invoiceUrl,reviewUrl:reviewUrl.href})
  }catch(e){console.error('Custom design checkout failed',e);return fail('Unable to process this design. Please try again.',503)}
}
