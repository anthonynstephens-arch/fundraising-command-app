import {createClient} from '@/lib/supabase/server'
import {authorizeCampaignAdministration} from '@/lib/portal/authorize-campaign'
import {shopifyGraphQL as gql,toShopifyGid} from '@/lib/shopify/admin'
import {NextResponse} from 'next/server'

export const dynamic='force-dynamic'
const fail=(error:string,status=400)=>NextResponse.json({error},{status})
const fields='id title status featuredImage{url} design:metafield(namespace:"fundraiser_builder",key:"record"){jsonValue}'
const allowed=(p:any,org:string,campaign:string)=>{
  const r=p?.design?.jsonValue
  return ['ACTIVE','DRAFT'].includes(p?.status)&&r?.organizationId===org&&r.campaignId===campaign&&!r.design?.printSpec
}
async function run(req:Request,post:boolean){
 try{
  const url=new URL(req.url)
  if(post&&req.headers.get('origin')!==url.origin)return fail('Use the portal.',403)
  const b=post?await req.json():Object.fromEntries(url.searchParams)
  const {agency,store}=b
  if(typeof agency!=='string'||typeof store!=='string')return fail('Select a store.')
  const a=await authorizeCampaignAdministration(store,agency)
  if(!a.ok)return fail(a.error,a.status)
  if(!['manakoa-volleyball','manakoa-flag-football'].includes(a.campaign.slug)||
    !(await a.db.from('organizations').select('id').eq('id',agency).eq('slug','play-manakoa').eq('is_active',true).maybeSingle()).data)return fail('Manakoa admins only.',403)
  if(b.companyAccounts==='yes'){
    const accounts=()=>a.db.from('manakoa_company_order_accounts')
    if(!post){
      const {data,error}=await accounts().select('shopify_order_id,account').eq('organization_id',agency)
      return error?fail('Could not load accounts.',503):NextResponse.json({accounts:data})
    }
    const {id,account}=b
    if(typeof id!=='string'||!id||!['','Flag Football','Volleyball','Admin'].includes(account))return fail('Invalid order or account.')
    const {loadManakoaCompanyOrders}=await import('@/lib/portal/manakoa-company-orders')
    const company=await loadManakoaCompanyOrders(a.db,agency)
    if(!company.some(row=>String(row.shopify_order_id)===id))return fail('Company order unavailable.',404)
    const {error}=account
      ?await accounts().upsert({organization_id:agency,shopify_order_id:id,account,updated_by:a.actorId,updated_at:new Date().toISOString()})
      :await accounts().delete().eq('organization_id',agency).eq('shopify_order_id',id)
    return error?fail('Could not save account.',503):NextResponse.json({account})
  }
  const orders=()=>a.db.from('manakoa_staff_orders')
  if(b.payments==='yes'){
   const auth=await createClient()
   const {data:{user}}=await auth.auth.getUser()
   const editor=user?.id==='4e9109ee-b524-4fbd-bc77-e31e0a97b510'&&!!(await a.db.from('platform_admins').select('user_id').eq('user_id',user.id).eq('is_active',true).maybeSingle()).data
   const stores=[store]
   if(b.scope==='overview'){
    const clubs=await a.db.from('campaigns').select('id').eq('organization_id',agency).in('slug',['manakoa-volleyball','manakoa-flag-football'])
    if(clubs.error)throw clubs.error
    for(const c of clubs.data||[])if(c.id!==store&&(await authorizeCampaignAdministration(c.id,agency)).ok)stores.push(c.id)
   }
   const {data:rows,error}=await orders().select('id,draft_id,draft_name,shop_order,payment_mode,payment_changed').in('campaign_id',stores).eq('status','submitted').order('created_at',{ascending:false}).order('id')
   if(error)throw error
   const list=[]
   const seen=new Set<string>()
   if(b.scope==='overview'&&stores.length>=2){
    const company=await a.db.from('manakoa_company_orders').select('shopify_order_id,payment_mode,payment_changed').eq('organization_id',agency).order('shopify_order_id')
    if(company.error)throw company.error
    for(const r of company.data||[])rows.push({...r,id:'company:'+r.shopify_order_id,shop_order:r.shopify_order_id,draft_id:'',draft_name:''})
   }
   for(let i=0;i<rows.length;i+=50){
    const batch=rows.slice(i,i+50)
    const ids=batch.map(r=>r.shop_order?'gid://shopify/Order/'+r.shop_order:r.draft_id)
    const {nodes}=await gql(`query StaffPayments($ids:[ID!]!){nodes(ids:$ids){
     ... on DraftOrder {order{...Details}}
     ... on Order {...Details}
    }} fragment Details on Order {id name cancelledAt displayFinancialStatus currentTotalPriceSet{shopMoney{amount currencyCode}} totalOutstandingSet{shopMoney{amount currencyCode}}}`,{ids})
    for(const [j,row] of batch.entries()){
     const o=row.shop_order?nodes[j]:nodes[j]?.order
     if(!o||o.cancelledAt||['VOIDED','REFUNDED'].includes(o.displayFinancialStatus))continue
     if(seen.has(o.id))continue
     seen.add(o.id)
     const due=o.totalOutstandingSet.shopMoney
     const shop=o.displayFinancialStatus
     const status=row.payment_mode==='auto'?(Number(due.amount)>0?'unpaid':shop.toLowerCase()):row.payment_mode
     list.push({shopId:String(o.id).split('/').pop(),id:row.id,name:o.name,draft:row.draft_name,shop,total:o.currentTotalPriceSet.shopMoney,due,status,mode:row.payment_mode,changed:row.payment_changed})
    }
   }
   if(post){
    if(b.mode==='ack'){
     const pending=list.filter(x=>x.status==='unpaid')
     const snapshot=pending.map(x=>[x.id,x.changed,x.name,x.due.amount,x.total.amount,x.total.currencyCode])
     if(!pending.length||b.scope!=='overview'||JSON.stringify(snapshot)!==JSON.stringify(b.snapshot))return fail('Balance changed. Refresh and review.',409)
     const result=await a.db.rpc('manakoa_ack_balance',{items:pending.map(x=>({id:x.id,changed:x.changed,mode:x.mode,name:x.name,amount:Number(x.due.amount)>0?x.due.amount:x.total.amount,currency:x.total.currencyCode})),actor_key:editor&&user?user.id:a.actorId})
     if(result.error)return fail('Refresh to verify the current balance.',409)
     return NextResponse.json({ok:true})
    }
    const item=list.find(x=>x.id===b.id)
    if(!item||item.changed!==b.changed||item.status!==b.previous)return fail('Order changed. Reload to review.',409)
    if(!editor||!['auto','paid','unpaid'].includes(b.mode))return fail('Invalid payment change.',403)
    if(item.id.startsWith('company:')){
     let update=a.db.from('manakoa_company_orders').update({payment_mode:b.mode,payment_actor:user!.id,payment_changed:new Date().toISOString()}).eq('organization_id',agency).eq('shopify_order_id',item.id.slice(8))
     update=item.changed?update.eq('payment_changed',item.changed):update.is('payment_changed',null)
     const result=await update.select('shopify_order_id').maybeSingle()
     return result.data?NextResponse.json({ok:true}):fail('Order changed.',409)
    }
    let q=orders().update({payment_mode:b.mode,payment_actor:editor&&user?user.id:a.actorId,payment_changed:new Date().toISOString()}).in('campaign_id',stores).eq('id',item.id)
    q=item.changed?q.eq('payment_changed',item.changed):q.is('payment_changed',null)
    const saved=await q.select('id').maybeSingle()
    if(!saved.data)return fail('Could not save. Reload to review.',409)
    return NextResponse.json({ok:true})
   }
   return NextResponse.json({editor,list})
  }
  const {data,error}=await a.db.from('campaign_products').select('shopify_product_id,title,image_url').eq('campaign_id',store).eq('is_active',true)
  if(error)throw error
  const catalog=new Map<string,any>()
  for(const row of data||[]){
   const id=toShopifyGid('Product',row.shopify_product_id)
   if(id)catalog.set(id,{id,title:row.title,image:row.image_url})
  }
  const valid=(p:any)=>p&&((p.status==='ACTIVE'&&catalog.has(p.id))||allowed(p,agency,store))
  if(!post&&b.product){
   const variants:any[]=[]
   let after=null
   do{
    const {product:p}:any=await gql(`query StaffSizes($id:ID!,$after:String){product(id:$id){${fields} variants(first:200,after:$after){nodes{id title price image{url}} pageInfo{hasNextPage endCursor}}}}`,{id:b.product,after})
    if(!valid(p))return fail('This garment is unavailable.',404)
    variants.push(...p.variants.nodes)
    after=p.variants.pageInfo.hasNextPage?p.variants.pageInfo.endCursor:null
   }while(after)
   return NextResponse.json({variants})
  }
  if(!post&&b.designs){
   const designs:any[]=[]
   let cursor=null
   do{
    const {products}:any=await gql(`query StaffDesigns($q:String!,$cursor:String){products(first:60,query:$q,after:$cursor){nodes{${fields}} pageInfo{hasNextPage endCursor}}}`,{q:'tag:fc-builder-'+a.campaign.id,cursor})
    for(const p of products.nodes)if(allowed(p,agency,store))designs.push({id:p.id,title:p.title,image:p.featuredImage?.url,status:p.status})
    cursor=products.pageInfo.hasNextPage?products.pageInfo.endCursor:null
   }while(cursor)
   return NextResponse.json({designs})
  }
  if(!post){
   const history=await orders().select('id,created_at,draft_name,status,lines,note').eq('campaign_id',store).order('created_at',{ascending:false}).limit(20)
   if(history.error)throw history.error
   const sales=await orders().select('units,spend').eq('campaign_id',store).or('payment_mode.eq.paid,and(payment_mode.eq.auto,paid.eq.true)')
   if(sales.error)throw sales.error
   return NextResponse.json({products:[...catalog.values()],history:history.data,stats:{paid:sales.data.length,units:sales.data.reduce((n,r)=>n+r.units,0),spend:sales.data.reduce((n,r)=>n+Number(r.spend),0)}})
  }
  if(!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(b.id)||!Array.isArray(b.lines)||!b.lines.length||b.lines.length>100||
     typeof b.note!=='string'||b.note.length>500||b.lines.some((l:any)=>!/^gid:\/\/shopify\/ProductVariant\/\d+$/.test(l.id)||!Number.isInteger(l.qty)||l.qty<1||l.qty>99||typeof l.coach!=='string'||l.coach.length>80))return fail('Check quantities, names and order details.')
  const existing=async()=>{
   const {data:r}=await orders().select('draft_name,status').eq('campaign_id',store).eq('id',b.id).maybeSingle()
   if(r?.status==='submitted')return NextResponse.json({draft:r.draft_name})
   if(r?.status==='sending')return fail('Confirmation pending. Check Shopify for '+b.id+' before trying again.',409)
   return null
  }
  const prior=await existing()
  if(prior)return prior
  const {nodes,currentAppInstallation}=await gql(`query StaffCheck($ids:[ID!]!){currentAppInstallation{accessScopes{handle}} nodes(ids:$ids){... on ProductVariant{id title price product{${fields}}}}}`,{ids:[...new Set(b.lines.map((l:any)=>l.id))]})
  if(!currentAppInstallation.accessScopes.some((s:any)=>s.handle==='write_draft_orders'))return fail('Shopify needs draft order write access. Your selections are saved on this device.',403)
  const lines=[]
  for(const l of b.lines){
   const v=nodes.find((n:any)=>n?.id===l.id)
   if(!valid(v?.product)||v.price!==l.price||v.product.id!==l.product||v.title!==l.variant||v.product.title!==l.title)return fail('A garment or price changed. Remove and re-add '+l.title+'.')
   lines.push({id:v.id,title:v.product.title,variant:v.title,price:v.price,coach:l.coach.trim(),qty:l.qty})
  }
  const payload={id:b.id,campaign_id:store,actor:a.actorId,lines,note:b.note,status:'sending'}
  const lock=await orders().insert(payload)
  if(lock.error){
   if(lock.error.code!=='23505')throw lock.error
   const retry=await orders().update(payload).eq('id',b.id).eq('campaign_id',store).eq('actor',a.actorId).eq('status','blocked').select('id')
   if(!retry.data?.length)return await existing()||fail('Check your recent submissions.',409)
  }
  const input={customAttributes:[{key:'Manakoa staff ID',value:b.id}],tags:['Manakoa Staff','Discount review',a.campaign.slug],note:['Manakoa staff • '+a.campaign.name,'Review discounts before invoicing. Coach names are for distribution only.',b.note,'Reference '+b.id].join('\n'),
    lineItems:lines.map((l,i)=>({variantId:l.id,quantity:l.qty,customAttributes:[{key:'Staff line',value:String(i+1)},...(l.coach?[{key:'Coach',value:l.coach}]:[])]}))}
  const {draftOrderCreate:r}=await gql('mutation StaffOrder($input:DraftOrderInput!){draftOrderCreate(input:$input){draftOrder{id name} userErrors{message}}}',{input})
  if(!r.draftOrder&&r.userErrors.length){
   await orders().update({status:'blocked'}).eq('id',b.id)
   return fail(r.userErrors[0].message)
  }
  const saved=await orders().update({status:'submitted',draft_id:r.draftOrder.id,draft_name:r.draftOrder.name}).eq('id',b.id)
  return NextResponse.json({draft:r.draftOrder.name,warning:saved.error?'History update pending. Keep this draft number.':''})
 }catch{return fail(post?'Could not confirm submission. Reload and check recent submissions before retrying.':'Unable to load staff orders. Please retry.',503)}
}
export const GET=(req:Request)=>run(req,false)
export const POST=(req:Request)=>run(req,true)

