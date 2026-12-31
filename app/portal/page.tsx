import StaffPayments from '@/components/portal/StaffPayments'
import OnboardingProgress from '@/components/portal/OnboardingProgress'
import {onboardingSummary} from '@/lib/onboarding/server'
import {viewAsIdentity} from '@/lib/portal/view-as'
import OverviewApprovalCard from '@/components/portal/OverviewApprovalCard'
import OverviewOperations, {OverviewBrief} from '@/components/portal/OverviewOperations'
import '@/components/portal/overview.css'
import {productBuilderBrand} from '@/lib/branding/product-builder'
import ReportsTool from "@/components/portal/ReportsTool"
import ManakoaCompanyOrders from '@/components/portal/ManakoaCompanyOrders'
import OrdersExplorer from "@/components/portal/OrdersExplorer"
import { redirect } from 'next/navigation'
import { orderFulfillment, statusLabel } from '@/lib/orders/status'
import Link from "next/link"
import PortalShell from "@/components/portal/PortalShell"
import PortalMetricChart from "@/components/portal/PortalMetricChart"
import CampaignGoalEditor from "@/components/portal/CampaignGoalEditor"
import { getPortalData, money, money2, portalStats, dailySeries, portalOrderRows, isTrackingOnlyCollection } from "@/lib/portal/data"
import { customerName, orderLabel } from "@/lib/orders/display"
import DmdOrdersOverview from '@/components/portal/DmdOrdersOverview'
import {getDmdPortalOrders} from '@/lib/shopify/dmd-private'
import {isDmdOrganization} from '@/lib/branding/dmd'

export const dynamic="force-dynamic"

export default async function PortalOverview({searchParams}:{searchParams:Promise<{org?:string;campaign?:string}>}){
  const {org,campaign}=await searchParams
  const d=await getPortalData(org,campaign)
  if(!d.collectionOnly&&d.org.slug==='britton-mane')redirect('/designers/britton-mane')
  const hasStudio = d.org.slug==='macac'||d.org.slug==='play-manakoa'
  const viewingAs = d.org.is_active && !d.collectionOnly && d.campaign?.id && (d.memberRole || hasStudio) && !!await viewAsIdentity()
  const canReviewAccess = (d.platform||d.memberRole==='owner'||d.memberRole==='admin') && (!hasStudio||!viewingAs)
  if(isTrackingOnlyCollection(d.campaign)){
    const stats=portalStats(d)
    const delivered=d.orders.filter((order:any)=>orderFulfillment(order)==="delivered").length
    return <PortalShell departmentCheckedAt={d.departmentCheckedAt} org={d.org} campaign={d.campaign} campaigns={d.campaigns} userEmail={d.user.email||""} organizationId={d.organizationId} platform={d.platform} lastSynced={d.lastWebhook?.created_at||null} pinAccess={!!d.pinSession} collectionOnly={!!d.collectionOnly} canEditCampaign={d.canEditCampaign} canReviewAccess={canReviewAccess}>
      <section className="agency-kpis" aria-label="Order tracking summary">
        <div><span>TOTAL ORDERS</span><strong>{d.orders.length}</strong><small>collection orders</small></div>
        <div><span>ITEMS SOLD</span><strong>{stats.units}</strong><small>collection items</small></div>
        <div><span>AWAITING FULFILLMENT</span><strong className="orange">{stats.awaiting}</strong><small>orders awaiting fulfillment</small></div>
        <div><span>ORDERS DELIVERED</span><strong className="green">{delivered}</strong><small>confirmed delivered by Shopify</small></div>
      </section>
      <OrdersExplorer rows={portalOrderRows(d)} trackingOnly/>
    </PortalShell>
  }
  // Only use the organization and collection resolved by getPortalData.
  // Onboarding is optional. A missing plan must not block the usual dashboard.
  const summary = d.org.is_active && d.memberRole && !d.collectionOnly && d.campaign?.id && !viewingAs
    ? await onboardingSummary(d.organizationId).catch(()=>null)
    : null
  const onboarding = summary && (!summary.campaignId || d.campaigns.some((c:{id:string})=>c.id===summary.campaignId))
    ? <OnboardingProgress summary={summary} organizationId={d.organizationId} campaignId={summary.campaignId||d.campaign.id}/>
    : null

  let dmdOrders:Awaited<ReturnType<typeof getDmdPortalOrders>>=[]
  let dmdOrderError=false
  if(!d.collectionOnly&&isDmdOrganization(d.org)){
    try{dmdOrders=await getDmdPortalOrders()}catch(error){console.error('DMD company orders unavailable',error);dmdOrderError=true}
  }
  const s=portalStats(d)
  const series=dailySeries(d)
  const goal=Number(d.campaign?.goal_amount||0)
  const salesGoal=Number(d.campaign?.sales_goal||0)
  const pct=goal?Math.min(100,(s.raised/goal)*100):0
  const start=d.campaign?.starts_at?new Date(d.campaign.starts_at):null
  const end=d.campaign?.ends_at?new Date(d.campaign.ends_at):null
  const daysLeft=end?Math.max(0,Math.ceil((end.getTime()-Date.now())/86400000)):0
  const metadata=d.user.user_metadata as Record<string,unknown>
  const profileName=String(metadata?.first_name||metadata?.full_name||metadata?.name||"").trim()
  const emailName=String(d.user.email||"").split("@")[0].split(/[._-]+/)[0]
  const rawFirstName=(profileName.split(/\s+/)[0]||emailName||"there").trim()
  const firstName=rawFirstName.charAt(0).toUpperCase()+rawFirstName.slice(1)

  const productTotals=new Map<string,{title:string,gross:number,raised:number,qty:number}>()
  for(const i of d.items){
    const key=String(i.shopify_product_id||i.campaign_product_id||i.title)
    const cur=productTotals.get(key)||{title:i.title,gross:0,raised:0,qty:0}
    cur.gross+=Number(i.unit_price||0)*Number(i.quantity||0)
    cur.raised+=Number(i.contribution_amount||0)-Number(i.refunded_contribution_amount||0)
    cur.qty+=Number(i.quantity||0)
    productTotals.set(key,cur)
  }
  const top=[...productTotals.values()].sort((a,b)=>b.gross-a.gross).slice(0,4)

  const ended=!!end && Number.isFinite(end.getTime()) && end.getTime()<=Date.now()
  if(ended && d.campaign?.campaign_type!=="designer"){
    const payoutDate=new Date(end!.getTime()+35*86400000)
    const remaining=Math.max(0,Math.ceil((payoutDate.getTime()-Date.now())/86400000))
    const productMap=new Map<string,any>()
    for(const i of d.items){
      const key=String(i.shopify_product_id||i.campaign_product_id||i.title)
      const row=productMap.get(key)||{title:i.title,qty:0,gross:0,raised:0}
      row.qty+=Number(i.quantity||0);row.gross+=Number(i.unit_price||0)*Number(i.quantity||0);row.raised+=Number(i.contribution_amount||0)-Number(i.refunded_contribution_amount||0)
      productMap.set(key,row)
    }
    const payoutRows=d.payouts.map((p:any)=>({date:new Date(p.created_at).toLocaleDateString(),status:p.status,gross:Number(p.gross_sales||0),contribution:Number(p.contribution_amount||0),payout:Number(p.payout_amount||0)}))
    return <PortalShell departmentCheckedAt={d.departmentCheckedAt} org={d.org} campaign={d.campaign} campaigns={d.campaigns} userEmail={d.user.email||""} organizationId={d.organizationId} platform={d.platform} lastSynced={d.lastWebhook?.created_at||null} pinAccess={!!d.pinSession} collectionOnly={!!d.collectionOnly} canEditCampaign={d.canEditCampaign} canReviewAccess={canReviewAccess}>
      {onboarding}
      <section className="agency-card closeout-hero"><span className="closeout-label">CAMPAIGN COMPLETE</span><h1>{d.campaign.name}</h1><p>Thank you for bringing your community together. Here is your campaign closeout at a glance.</p></section>
      <section className="agency-kpis closeout-kpis"><div><span>FUNDRAISING PROCEEDS</span><strong className="green">{money2(s.raised)}</strong><small>Current total, subject to adjustments</small></div><div><span>TOTAL ORDERS</span><strong>{d.orders.length}</strong><small>Campaign orders, including cancelled orders</small></div><div><span>PAYOUT REVIEW</span><strong>{remaining>0?`${remaining} day${remaining===1?'':'s'}`:'Review due'}</strong><small>{remaining>0?'Until the estimated payout date': 'The estimated payout date has arrived'}</small></div></section>
      <section className="agency-card closeout-note"><h2>Payout timeline</h2><p>The estimated payout date is <b>{payoutDate.toLocaleDateString('en-US',{timeZone:'America/Detroit',month:'long',day:'numeric',year:'numeric'})}</b>, 35 days after the campaign ends. This allows time for funds to be collected and for returns or chargebacks during the 30-day window to be accounted for. These adjustments can change the final amount.</p><p>This date is an estimate, not confirmation that a transfer has been sent. Check <Link href={'/portal/payouts?org='+encodeURIComponent(d.organizationId)+'&campaign='+encodeURIComponent(d.campaign.id)}>payout activity</Link> for the actual status.</p></section>
      <ReportsTool compact org={d.org.name} campaign={d.campaign.name} orders={portalOrderRows(d)} products={[...productMap.values()]} payouts={payoutRows} totals={s}/>
      <p className="closeout-more"><Link href={'/portal/reports?org='+encodeURIComponent(d.organizationId)+'&campaign='+encodeURIComponent(d.campaign.id)}>View all reports and CSV options →</Link></p>
    </PortalShell>
  }

  if(d.org.slug==='play-manakoa'){
    let activity=''
    if(canReviewAccess&&!d.collectionOnly){
      const {data,error}=await d.db.rpc('manakoa_overview_activity',{store_ids:d.campaigns.map((c:{id:string})=>c.id)})
      if(error)activity='Store traffic is temporarily unavailable.'
      else if(data?.length)activity='Over the past 30 days, '+data.map((r:{club:string,guests:number,views:number,players:number})=>{
        const label=r.club==='manakoa-volleyball'?'Volleyball':'Flag Football'
        return label+' had '+r.guests.toLocaleString()+' guest visitor'+(r.guests===1?'':'s')+' and '+r.views.toLocaleString()+' page view'+(r.views===1?'':'s')+'. '+r.players+' player'+(r.players===1?'':'s')+' signed in.'
      }).join(' ')
    }
    const query=new URLSearchParams({org:d.organizationId,...(d.campaign?{campaign:d.campaign.id}:{})}).toString()
    const destination=(path:string)=>path+'?'+query
    const cards=[
      {label:'Awaiting fulfillment',value:String(s.awaiting),detail:'View orders awaiting production or shipment',href:'/portal/orders',tone:'blue',icon:'◇'},
      {label:'Total orders',value:String(d.orders.length),detail:'View collection orders',href:'/portal/orders',tone:'teal',icon:'▦'},
      {label:'Gross sales',value:money2(s.gross),detail:'View sales activity',href:'/portal/sales',tone:'purple',icon:'$'},
      {label:'Net eligible sales',value:money2(s.eligible),detail:'Sales after item refunds',href:'/portal/reports',tone:'blue',icon:'▥'},
      {label:'Fundraising proceeds',value:money2(s.raised),detail:'Estimated collection earnings',href:'/portal/payouts',tone:'teal',icon:'◎'},
      {label:'Available for payout',value:money2(Number(d.balance.available||0)),detail:'View balance and payout requests',href:'/portal/payouts',tone:'green',icon:'$'},
      {label:'Items sold',value:String(s.units),detail:'View products in this collection',href:'/portal/products',tone:'purple',icon:'◈'},
      {label:'Average order value',value:money2(s.avg),detail:'View sales reporting',href:'/portal/reports',tone:'blue',icon:'▥'},
    ]
    if(canReviewAccess&&!d.collectionOnly&&d.campaign&&d.canEditCampaign){
      const store=d.campaign.id
      const [club,wallet,earned,pending]=await Promise.all([
        d.db.from('mk_clubs').select('enabled,currency').eq('store',store).maybeSingle(),
        d.db.from('mk_wallet').select('balance').eq('store',store),
        d.db.from('mk_earnings').select('id',{count:'exact',head:true}).eq('store',store).gt('points',0),
        d.db.from('mk_pending').select('points').eq('store',store)
      ])
      const unavailable=!club.data||wallet.error||earned.error||pending.error
      const total=(wallet.data||[]).reduce((n:number,w:any)=>n+Number(w.balance),0)
      const waiting=(pending.data||[]).reduce((n:number,w:any)=>n+Number(w.points),0)
      cards.splice(1,0,{label:'Rewards'+(club.data?.enabled?' · Active':club.data?' · Paused':''),value:unavailable?'—':total.toLocaleString()+' '+club.data?.currency,
        detail:unavailable?'Open rewards to check balances':earned.count+' credited orders · '+pending.data?.length+' pending ('+waiting+' pts)',
        href:'/portal/rewards',tone:'purple',icon:'☆'})
    }
    return <PortalShell greetingName={firstName} departmentCheckedAt={d.departmentCheckedAt} org={d.org} campaign={d.campaign} campaigns={d.campaigns} userEmail={d.user.email||''} organizationId={d.organizationId} platform={d.platform} lastSynced={d.lastWebhook?.created_at||null} pinAccess={!!d.pinSession} collectionOnly={!!d.collectionOnly} canEditCampaign={d.canEditCampaign} canReviewAccess={canReviewAccess}>
      {onboarding}
      {canReviewAccess&&!d.collectionOnly&&d.campaign&&d.canEditCampaign&&<StaffPayments key={d.campaign.id} agency={d.organizationId} store={d.campaign.id} overview/>}
      <OverviewBrief activity={activity} organizationId={d.organizationId} campaignId={d.campaign?.id||''} orders={d.orders.length} awaiting={s.awaiting} latestOrder={d.orders[0]?orderLabel(d.orders[0].shopify_order_number):undefined} canManage={!d.collectionOnly&&d.canEditCampaign}/>
      <section className="overview-cards" aria-label="Collection overview">
        {!d.collectionOnly&&d.canEditCampaign&&d.campaign&&<OverviewApprovalCard organizationId={d.organizationId} campaignId={d.campaign.id}/>}
        {cards.map(card=><Link key={card.label} href={destination(card.href)} className={'overview-card tone-'+card.tone}>
          <div className="overview-card-top"><span>{card.label}</span><i aria-hidden="true">{card.icon}</i></div>
          <strong>{card.value}</strong><div className="overview-card-bottom"><span>{card.detail}</span><span className="overview-card-arrow" aria-hidden="true"/></div>
        </Link>)}
      </section>
      {d.showCompanyOrders&&<ManakoaCompanyOrders orders={d.companyOrders}/>}
      <section className="overview-chart-grid" aria-label="Collection activity charts">
        <PortalMetricChart data={series} title="Sales and proceeds" subtitle="Daily collection activity"/>
        <OverviewOperations organizationId={d.organizationId} campaignId={d.campaign?.id||''} awaiting={s.awaiting} completed={d.orders.filter((o:any)=>['shipped','fulfilled','delivered'].includes(orderFulfillment(o))).length}/>
      </section>
    </PortalShell>
  }

  return <PortalShell welcome={<section className="agency-hero">
      <span>Welcome back,</span><h1>{firstName}</h1>
      <div className="agency-hero-tags">
        <b>◎ Viewing Campaign: {d.campaign?.name||"No active campaign"}</b>
        <b>▣ {start&&end?("Runs "+start.toLocaleDateString()+" — "+end.toLocaleDateString()):"Campaign schedule not set"}</b>
        <em>{d.campaign?.status||"No campaign"}</em>
        <em>◉ Shopify data · last sync {d.lastWebhook?.created_at?new Date(d.lastWebhook.created_at).toLocaleString("en-US",{timeZone:"America/Detroit",timeZoneName:"short"}):"not yet received"}</em>
      </div>
    </section>} departmentCheckedAt={d.departmentCheckedAt} org={d.org} campaign={d.campaign} campaigns={d.campaigns} userEmail={d.user.email||""} organizationId={d.organizationId} platform={d.platform} lastSynced={d.lastWebhook?.created_at||null} pinAccess={!!d.pinSession} collectionOnly={!!d.collectionOnly} canEditCampaign={d.canEditCampaign} canReviewAccess={canReviewAccess}>
    {onboarding}
    {isDmdOrganization(d.org)&&<DmdOrdersOverview orders={dmdOrders} error={dmdOrderError}/>}

    <section className="agency-kpis">
      <div><span>GROSS SALES</span><strong>{money(s.gross)}</strong><small>campaign order items</small></div>
      <div><span>NET ELIGIBLE SALES</span><strong className="blue">{money(s.eligible)}</strong><small>after item refunds</small></div>
      <div><span>EST. FUNDRAISING PROCEEDS</span><strong className="orange">{money(s.raised)}</strong><small>snapshotted contribution rules</small></div>
      <div><span>ORDERS</span><strong>{d.orders.length}</strong><small>Shopify campaign orders</small></div>
      <div><span>ITEMS SOLD</span><strong>{s.units}</strong><small>campaign items</small></div>
      <div><span>AVG. ORDER VALUE</span><strong>{money(s.avg)}</strong><small>eligible campaign orders</small></div>
      <div><span>AVAILABLE FOR PAYOUT</span><strong className="green">{money(Number(d.balance.available||0))}</strong><small>collected proceeds after the 35-day campaign hold</small></div>
      <div><span>AWAITING FULFILLMENT</span><strong className="orange">{s.awaiting}</strong><small>Shopify fulfillment status</small></div>
    </section>
    {!d.collectionOnly&&d.canEditCampaign&&d.campaign&&productBuilderBrand(d.org.slug)&&<OverviewApprovalCard organizationId={d.organizationId} campaignId={d.campaign.id}/>}

    {d.canEditCampaign&&d.campaign&&<CampaignGoalEditor campaignId={d.campaign.id} organizationId={d.organizationId} goalAmount={goal} salesGoalAmount={salesGoal}/>}

    <section className="agency-grid-2">
      <PortalMetricChart data={series}/>
      <article className="agency-card">
        <header><div><h2>Fundraising Goal</h2><p>Progress toward your campaign target</p></div></header>
        <div className="agency-goal-ring" style={{"--pct":pct+"%"} as React.CSSProperties}><div><strong>{pct.toFixed(1)}%</strong><span>of goal</span></div></div>
        <div className="agency-goal-list"><div><span>Raised</span><b className="green">{money(s.raised)}</b></div><div><span>Goal</span><b>{money(goal)}</b></div><div><span>Remaining</span><b>{money(Math.max(0,goal-s.raised))}</b></div><div><span>Days left</span><b className="orange">{daysLeft}</b></div></div>
      </article>
    </section>

    <section className="agency-grid-2">
      <article className="agency-card">
        <header><div><h2>Campaign Snapshot</h2><p>Key campaign configuration</p></div></header>
        <div className="agency-detail-list">
          <div><span>Start date</span><b>{start?start.toLocaleDateString():"—"}</b></div>
          <div><span>End date</span><b>{end?end.toLocaleDateString():"—"}</b></div>
          <div><span>Store status</span><b className="agency-pill active">{d.campaign?.status||"—"}</b></div>
          <div><span>Storefront</span><b>{d.campaign?.public_store_url?"Connected":"Not set"}</b></div>
        </div>
      </article>
      <article className="agency-card">
        <header><div><h2>Top Products</h2><p>Best-selling items this campaign</p></div><span>Based on gross sales</span></header>
        <div className="agency-product-ranks">{top.length?top.map((p,i)=><div key={p.title}><div className="agency-prod-thumb">{i+1}</div><div><strong>{i+1}. {p.title}</strong><small>{p.qty} sold · <b className="green">{money(p.raised)} raised</b></small><div className="agency-bar"><i style={{width:(top[0]?Math.max(8,(p.gross/top[0].gross)*100):0)+"%"}}/></div></div><b>{money(p.gross)}</b></div>):<div className="agency-empty">No product sales yet.</div>}</div>
      </article>
    </section>

    <section className="agency-grid-2">
      <article className="agency-card">
        <header><div><h2>Recent Orders</h2><p>Latest Shopify orders from this campaign</p></div><Link href={"/portal/orders?org="+d.organizationId+"&campaign="+(d.campaign?.id||"")}>View all →</Link></header>
        <div className="agency-table-wrap"><table className="agency-table"><thead><tr><th>ORDER</th><th>DATE</th><th>CUSTOMER</th><th>TOTAL</th><th>FUNDRAISING</th><th>PAYMENT</th><th>FULFILLMENT / DELIVERY</th></tr></thead><tbody>{d.orders.slice(0,5).map((o:any)=>{
          const oi=d.items.filter((i:any)=>i.order_id===o.id)
          const raised=oi.reduce((a:number,i:any)=>a+Number(i.contribution_amount||0)-Number(i.refunded_contribution_amount||0),0)
          return <tr key={o.id}><td><b>{orderLabel(o.shopify_order_number)}</b></td><td>{o.placed_at?new Date(o.placed_at).toLocaleDateString():"—"}</td><td>{customerName(o)}</td><td>{money(Number(o.total||0))}</td><td className="green"><b>{money(raised)}</b></td><td><span className="agency-pill active">{statusLabel(o.status)}</span></td><td><span className="agency-pill">{statusLabel(orderFulfillment(o))}</span></td></tr>
        })}</tbody></table></div>
      </article>
      <article className="agency-card">
        <header><div><h2>Data Source</h2><p>What this dashboard is reading</p></div></header>
        <div className="agency-detail-list"><div><span>Commerce</span><b>Shopify</b></div><div><span>Order sync</span><b>Shopify webhooks</b></div><div><span>Campaign accounting</span><b>Supabase snapshots</b></div><div><span>Last campaign collection sync</span><b>{d.lastWebhook?.created_at?new Date(d.lastWebhook.created_at).toLocaleString("en-US",{timeZone:"America/Detroit",timeZoneName:"short"}):"—"}</b></div></div>
      </article>
    </section>

    {d.canManage&&<section className="agency-card">
      <header><div><h2>Dashboard Access</h2><p>Accounts with access to this department&apos;s portal</p></div><Link href={"/portal/members?org="+d.organizationId}>Manage access →</Link></header>
      <div className="agency-table-wrap"><table className="agency-table"><thead><tr><th>MEMBER</th><th>ROLE</th><th>SIGN-IN</th><th>PAYMENT</th><th>FULFILLMENT / DELIVERY</th></tr></thead><tbody>
        {d.members.map((m:any)=><tr key={"email:"+m.id}><td><b>{d.userMap.get(m.user_id)||m.user_id}</b></td><td><span className="agency-pill">{m.role}</span></td><td><span className="agency-pill">Email</span></td><td><span className="agency-pill active">Active</span></td></tr>)}
        {d.pinMembers.map((m:any)=><tr key={"pin:"+m.id}><td><b>{m.display_name}</b></td><td><span className="agency-pill">{m.role}</span></td><td><span className="agency-pill">PIN</span></td><td><span className={"agency-pill "+(m.active?"active":"")}>{m.active?"Active":"Disabled"}</span></td></tr>)}
      </tbody></table></div>
    </section>}
  </PortalShell>
}
