import {loadManakoaCompanyOrders} from '@/lib/portal/manakoa-company-orders'
import {customerName, orderLabel} from "@/lib/orders/display"
import {assignedCampaignIds} from './collection-access'
import { isDmdSampleOrder } from '@/lib/branding/dmd'
import { awaitingFulfillment, orderFulfillment } from '@/lib/orders/status'
import { inReportingPeriod } from './reporting-period'
import { resolvePortalContext } from './context'
import { redirect, notFound } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getPortalPinSession } from "@/lib/pin-auth"

export async function getPortalData(requestedOrg?:string, requestedCampaign?:string, section="overview", pricingLink=false){
  const auth=await createClient()
  const [{data:{user}},savedPinSession]=await Promise.all([
    auth.auth.getUser(),
    getPortalPinSession({includeCollectionAccess:true})
  ])
  if(!user&&!savedPinSession){
    if(pricingLink&&section==='product-builder'&&requestedOrg&&requestedCampaign){
      const next='/portal/product-builder?'+new URLSearchParams({org:requestedOrg,campaign:requestedCampaign,tab:'customer-pricing'})
      redirect('/login?next='+encodeURIComponent(next))
    }
    redirect("/login")
  }
  const db=createAdminClient()

  const [{data:platform},{data:memberships}]=await Promise.all([
    user?db.from("platform_admins").select("role").eq("user_id",user.id).eq("is_active",true).maybeSingle():Promise.resolve({data:null}),
    user?db.from("organization_members").select("organization_id,role").eq("user_id",user.id):Promise.resolve({data:[] as any[]})
  ])

  const allowedCampaignIds=platform?null:await assignedCampaignIds(db,user?.id,savedPinSession?.credentialId)
  const {data:assigned}=allowedCampaignIds?.length ? await db.from('campaigns').select('id,organization_id').in('id',allowedCampaignIds) : {data:[]}
  const effectiveMemberships=[...(memberships||[])]
  for(const c of user?assigned||[]:[])if(!effectiveMemberships.some(m=>m.organization_id===c.organization_id))effectiveMemberships.push({organization_id:c.organization_id,role:'viewer'})
  if(!platform&&!requestedOrg&&assigned?.length)requestedOrg=savedPinSession?.organizationId||assigned[0].organization_id
  const context = resolvePortalContext(requestedOrg, !!platform, effectiveMemberships, savedPinSession)
  if(context.denied) notFound()
  const pinSession = !user ? savedPinSession : context.usePin ? savedPinSession : null
  let organizationId = context.organizationId
  if(!organizationId&&platform){
    const {data:first}=await db.from("organizations").select("id").eq("is_active",true).order("name").limit(1).maybeSingle()
    organizationId=first?.id||null
  }
  if(!organizationId) redirect("/portal/no-access")

  const {data:accessOrg,error:accessError}=await db.from('organizations').select('require_details,details_status').eq('id',organizationId).maybeSingle()
  if(accessError)throw accessError
  if(accessOrg?.require_details&&accessOrg.details_status!=='approved')redirect('/department-details?org='+organizationId)

  const departmentCheckedAt=Date.now()

  const [{data:org},{data:campaigns},{data:payouts},{data:members},{data:pinMembers},{data:allOrgs},{data:lastWebhook}]=await Promise.all([
    db.from("organizations").select("*").eq("id",organizationId).maybeSingle(),
    db.from("campaigns").select("*").eq("organization_id",organizationId).order("created_at",{ascending:false}),
    db.from("payouts").select("*").eq("organization_id",organizationId).order("created_at",{ascending:false}),
    db.from("organization_members").select("*").eq("organization_id",organizationId).order("created_at"),
    db.from("portal_pin_credentials").select("id,display_name,role,active,created_at").eq("organization_id",organizationId).order("created_at"),
    platform?db.from("organizations").select("id,name").eq("is_active",true).order("name"):Promise.resolve({data:[] as any[]}),
    db.from("webhook_events").select("created_at,processed_at,event_type").not("processed_at","is",null).order("created_at",{ascending:false}).limit(1).maybeSingle()
  ])
  if(!org) redirect("/apply")
  if(pinSession?.delegated && !org.is_active) notFound()

  const allCampaigns=(campaigns||[]).filter((c:any)=>allowedCampaignIds===null || allowedCampaignIds.includes(c.id))
  if(!platform&&!allCampaigns.length) redirect("/portal/no-access")
  if(requestedCampaign && !allCampaigns.some((c:any)=>c.id===requestedCampaign)) notFound()
  const selectedCampaign=
    (requestedCampaign&&allCampaigns.find((c:any)=>c.id===requestedCampaign))||
    (org.slug==='play-manakoa'&&allCampaigns.find((c:any)=>c.slug==='manakoa-volleyball'&&c.status==='active'))||
    allCampaigns.find((c:any)=>c.status==="active")||
    allCampaigns[0]||
    null

  const campaignId=selectedCampaign?.id||null
  const needsReports=!["members","product-builder","proofs","contacts","notifications","settings","help"].includes(section)
  const syncQuery=campaignId ? db.from('campaign_shopify_collections').select('last_synced_at').eq('campaign_id',campaignId).order('last_synced_at',{ascending:false}).limit(1).maybeSingle() : {data:null}
  async function loadProducts(){
  const products:any[]=[]
  if(campaignId && needsReports){
    for(let from=0;;from+=1000){
      const {data,error}=await db.from("campaign_products").select("*").eq("campaign_id",campaignId).order("id").range(from,from+999)
      if(error)throw error
      products.push(...(data||[]))
      if((data||[]).length<1000)break
    }
  }

  return products
  }
  async function loadItems(){
  // Scope in the database and paginate: historical imports can exceed the default row cap.
  const items:any[]=[]
  if(campaignId && needsReports){
    for(let from=0;;from+=500){
      const query=db.from("order_items")
        .select(org.organization_type==='designer'?"*,campaign_products!inner(campaign_id),orders!inner(id,placed_at,status,customer_first_name,shipping_city,shipping_province)":"*,campaign_products!inner(campaign_id),orders!inner(*)")
        .eq("campaign_products.campaign_id",campaignId)
        .eq("orders.is_company_order",false)
      const {data,error}=await query.order("id").range(from,from+499)
      if(error)throw error
      items.push(...(data||[]))
      if((data||[]).length<500)break
    }
  }
  if(campaignId&&needsReports){
    for(let from=0;;from+=100){
      const reviews=await db.from('customer_design_reviews').select('shopify_line_id').eq('campaign_id',campaignId).not('shopify_line_id','is',null).order('id').range(from,from+99)
      if(reviews.error)throw reviews.error
      const ids=(reviews.data||[]).map(r=>String(r.shopify_line_id).split('/').pop())
      if(ids.length){
        const result=await db.from('order_items').select('*,orders!inner(*)').is('campaign_product_id',null).eq('orders.campaign_id',campaignId).eq('orders.is_company_order',false).in('shopify_line_item_id',ids)
        if(result.error)throw result.error
        const existing=new Set(items.map(i=>i.id))
        for(const item of result.data||[])if(!existing.has(item.id)){items.push(item);existing.add(item.id)}
      }
      if((reviews.data||[]).length<100)break
    }
  }
  return items
  }
  const [{data:collectionSync}, productRows, items, {data:payoutRequests}, balanceResult]=await Promise.all([
    syncQuery,loadProducts(),loadItems(),
    campaignId && (section==='overview'||section==='payouts')?db.from("payout_requests").select("*").eq("campaign_id",campaignId).order("requested_at",{ascending:false}):{data:[]},
    campaignId && (section==='overview'||section==='payouts')?db.rpc('station_collection_balance',{target_campaign:campaignId}):{data:[],error:null}
  ])
  const products=productRows.filter((p:any)=>p.is_active)
  const visibleItems=items.filter((i:any)=>inReportingPeriod(i.orders.placed_at,org.reporting_start_date)&&!isDmdSampleOrder(organizationId,i.orders.shopify_order_number))
  const orderMap=new Map<string,any>()
  for(const item of visibleItems)orderMap.set(item.orders.id,item.orders)
  const campaignOrders=[...orderMap.values()].sort((a,b)=>String(b.placed_at).localeCompare(String(a.placed_at)))
  // Cancelled orders remain visible, but never contribute to sales or earnings.
  const campaignItems=visibleItems.filter((i:any)=>i.orders.status!=="cancelled").map(({orders,campaign_products,...item}:any)=>item)

  const campaignPayouts=(payouts||[]).filter((p:any)=>!campaignId||p.campaign_id===campaignId)
  if(balanceResult.error)throw balanceResult.error
  const balance=balanceResult.data?.[0]||{earned:0,available:0,pending:0,paid:0}
  const memberRole=context.role
  const canManage=!!platform||memberRole==="owner"||memberRole==="admin"||memberRole==="manager"
  const canEditCampaign=canManage
  const collectionOnly=!!pinSession?.delegated||(!platform&&!pinSession&&!memberships?.some((m:any)=>m.organization_id===organizationId))
  const canEditStorefront=!collectionOnly&&(!!platform||!!memberRole)
  // Company purchases are organization-wide financial records, not delegated collection data.
  const showCompanyOrders=org.slug==='play-manakoa'&&!collectionOnly&&canManage&&['overview','orders'].includes(section)
  const companyOrders=showCompanyOrders
    ? await loadManakoaCompanyOrders(db,organizationId)
    : []
  const canEditContributions=!!platform||memberRole==="owner"
  const userMap=new Map<string,string>()
  if(canManage && section==="overview" && members?.length){
    let page=1
    for(let i=0;i<10;i++){
      const {data}=await db.auth.admin.listUsers({page,perPage:1000})
      for(const u of data.users) userMap.set(u.id,u.email||u.id)
      if(data.users.length<1000) break
      page++
    }
  }

  const portalUser=user||{
    id:`pin:${pinSession!.credentialId}`,
    email:pinSession!.displayName,
    user_metadata:{full_name:pinSession!.displayName}
  }

  return {
    departmentCheckedAt:org.is_active ? departmentCheckedAt : undefined,db,user:portalUser,pinSession,collectionOnly,platform:!!platform,organizationId,org,campaigns:allCampaigns,campaign:selectedCampaign,
    orders:campaignOrders,items:campaignItems,products,payouts:campaignPayouts,payoutRequests:payoutRequests||[],members:members||[],pinMembers:pinMembers||[],allOrgs:allOrgs||[],
    balance,memberRole,canManage,canEditCampaign,canEditStorefront,canEditContributions,showCompanyOrders,companyOrders,userMap,lastWebhook:collectionSync?.last_synced_at ? {created_at:collectionSync.last_synced_at} : null
  }
}

export function money(v:number){
  return new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(v||0)
}

export function money2(v:number){
  return new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:2,maximumFractionDigits:2}).format(v||0)
}

export function portalStats(d:any){
  const gross=d.items.reduce((s:number,i:any)=>s+Number(i.unit_price||0)*Number(i.quantity||0),0)
  const refunds=d.items.reduce((s:number,i:any)=>s+Number(i.refunded_merchandise_amount||0),0)
  const eligible=Math.max(0,gross-refunds)
  const raised=d.items.reduce((s:number,i:any)=>s+Number(i.contribution_amount||0)-Number(i.refunded_contribution_amount||0),0)
  const units=d.items.reduce((s:number,i:any)=>s+Number(i.quantity||0),0)
  const avg=d.orders.length?gross/d.orders.length:0
  const awaiting=d.orders.filter(awaitingFulfillment).length
  const shipped=d.orders.filter((o:any)=>["fulfilled","partial","delivered","partially_delivered","in_transit","out_for_delivery","carrier_picked_up"].includes(orderFulfillment(o))).length
  return {gross,refunds,eligible,raised,units,avg,awaiting,shipped}
}

export function dailySeries(d:any){
  const byDate=new Map<string,{date:string,sales:number,orders:number,items:number,fundraising:number}>()
  for(const o of d.orders){
    const key=o.placed_at?new Date(o.placed_at).toISOString().slice(0,10):"Unknown"
    if(!byDate.has(key)) byDate.set(key,{date:key,sales:0,orders:0,items:0,fundraising:0})
    byDate.get(key)!.orders+=1
  }
  for(const i of d.items){
    const order=d.orders.find((o:any)=>o.id===i.order_id)
    if(!order?.placed_at) continue
    const key=new Date(order.placed_at).toISOString().slice(0,10)
    if(!byDate.has(key)) byDate.set(key,{date:key,sales:0,orders:0,items:0,fundraising:0})
    const row=byDate.get(key)!
    row.sales+=Number(i.unit_price||0)*Number(i.quantity||0)-Number(i.refunded_merchandise_amount||0)
    row.items+=Number(i.quantity||0)
    row.fundraising+=Number(i.contribution_amount||0)-Number(i.refunded_contribution_amount||0)
  }
  return [...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date))
}


export function isTrackingOnlyCollection(campaign: {id?: string} | null | undefined){
  return campaign?.id === "74d66d32-6b24-4e30-8446-41cd1578ac18"
}

export function portalOrderRows(d: {orders:any[];items:any[]}){
  return d.orders.map((o:any)=>{
    const oi=d.items.filter((i:any)=>i.order_id===o.id)
    const items=oi.reduce((a:number,i:any)=>a+Number(i.quantity||0),0)
    const gross=oi.reduce((a:number,i:any)=>a+Number(i.unit_price||0)*Number(i.quantity||0),0)
    const refund=oi.reduce((a:number,i:any)=>a+Number(i.refunded_merchandise_amount||0),0)
    const eligible=Math.max(0,gross-refund)
    const raised=oi.reduce((a:number,i:any)=>a+Number(i.contribution_amount||0)-Number(i.refunded_contribution_amount||0),0)
    const lines=oi.map((i:any)=>({
      id:i.id,
      title:i.title,
      variant:i.variant_title,
      sku:i.sku,
      quantity:Number(i.quantity||0),
      unitPrice:Number(i.unit_price||0),
      total:Number(i.unit_price||0)*Number(i.quantity||0),
      contribution:Number(i.contribution_amount||0)-Number(i.refunded_contribution_amount||0)
    }))
    const address=[
      o.shipping_address1,
      o.shipping_address2,
      [o.shipping_city,o.shipping_province,o.shipping_postal_code].filter(Boolean).join(", "),
      o.shipping_country
    ].filter(Boolean)
    return {id:o.id,order:orderLabel(o.shopify_order_number),date:o.placed_at?new Date(o.placed_at).toLocaleDateString():"—",customer:customerName(o),email:o.customer_email||"",phone:o.customer_phone||"",address,addressText:address.join(" "),items,gross,eligible,refund,raised,payment:o.status||"unknown",fulfillment:orderFulfillment(o),lines}
  })
}
