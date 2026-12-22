"use client"
import OverviewFeatureUpdates from '@/components/updates/OverviewFeatureUpdates'
import AccessRequestNotice from './AccessRequestNotice'
import {EMMETT_SLUG,productBuilderBrand} from "@/lib/branding/product-builder"
import {storeEditorName} from '@/lib/branding/store-editor'
import { stationNavigation } from '@/lib/portal/context'
import ViewAsControls from "./ViewAsControls"
import DesignApprovalLink from "./DesignApprovalLink"
import CollectionSwitcher from "@/components/portal/CollectionSwitcher"
import Image from "next/image"
import {isDmdOrganization,DMD_LOGO,DMD_LOGIN,DMD_MONOGRAM} from "@/lib/branding/dmd"
import Link from "next/link"
import { usePathname,useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Fragment, useState } from "react"
import DepartmentPortalGate from '@/components/portal/DepartmentPortalGate'
import PortalOnboarding from '@/components/portal/PortalOnboarding'
import './portal-navigation.css'
import './partner-header.css'
import NotificationInbox from '@/components/portal/NotificationInbox'

const nav=[
  ["Overview","/portal","▦"],
  ["Orders","/portal/orders","◇"],["Products","/portal/products","⬡"],["Marketing Tools","/portal/marketing","⌁"],
  ["Sales","/portal/sales","⌑"],["Campaign Progress","/portal/progress","◎"],["Reports","/portal/reports","▤"],["Payout Engine","/portal/payouts","▣"],
  ["Agency Contacts","/portal/contacts","♙"],["Notifications","/portal/notifications","◉"],["Account Settings","/portal/settings","⚙"],["Help","/portal/help","?"],
]
const sectionLabels:Record<string,string>={"/portal/orders":"Store management","/portal/sales":"Performance","/portal/contacts":"Administration"}

export default function PortalShell({children,welcome,greetingName,departmentCheckedAt,org,campaign,campaigns,userEmail,organizationId,platform,lastSynced,pinAccess=false,collectionOnly=false,canEditCampaign=false,canReviewAccess=!['macac','play-manakoa'].includes(org?.slug)}:{children:React.ReactNode;welcome?:React.ReactNode;greetingName?:string;departmentCheckedAt?:number;org:any;campaign:any;campaigns:any[];userEmail:string;organizationId:string;platform:boolean;lastSynced?:string|null;pinAccess?:boolean;collectionOnly?:boolean;canEditCampaign?:boolean;canReviewAccess?:boolean}){
  const manakoa=org?.slug==='play-manakoa'
  const rawName=(greetingName||userEmail.split('@')[0].split(/[ ._-]/)[0]||'there')
  const displayName=rawName.charAt(0).toUpperCase()+rawName.slice(1)
  const dmd=isDmdOrganization(org)
  const plymouth=org?.slug === "plymouth-township-fire-department"
  const macac=org?.slug === "macac"
  const storeName=storeEditorName(org?.slug,campaign?.slug)
  const canEditStyle=storeName&&org.is_active&&campaign.id&&!collectionOnly&&canEditCampaign&&canReviewAccess
  const emmett=org?.slug === EMMETT_SLUG
  const builderBrand=productBuilderBrand(org?.slug)
  const path=usePathname()
  const onboardingPage=path==='/portal/onboarding'
  const router=useRouter()
  const [menuOpen,setMenuOpen]=useState(false)
  const stationMode = !collectionOnly && (org.organization_type === "detroit_fire_station" || path.startsWith("/station"))
  const stationHome = organizationId ? "/station/" + organizationId : "/station"
  const navigation = collectionOnly ? nav.filter(([,href])=>["/portal","/portal/sales","/portal/orders","/portal/products","/portal/progress","/portal/reports","/portal/help"].includes(href)) : stationMode ? (organizationId ? stationNavigation(organizationId) : []) : nav
  const storefrontHref = builderBrand ? builderBrand.storefront : campaign?.slug ? "/fundraisers/" + encodeURIComponent(campaign.slug) : "/fundraisers"
  function destination(href: string) {
    if(!stationMode || !href.startsWith('/station')) return href + q
    if(href === '/station' || href === stationHome || href.includes('#')) return href
    return href + (campaign?.id ? '?campaign=' + encodeURIComponent(campaign.id) : '')
  }
  const baseQ=new URLSearchParams({org:organizationId})
  if(campaign?.id) baseQ.set("campaign",campaign.id)
  const q="?"+baseQ.toString()

  function switchCampaign(id:string){
    const p=new URLSearchParams({org:organizationId,campaign:id})
    router.push(stationMode ? (path === stationHome ? stationHome + '/products' : path) + '?campaign=' + encodeURIComponent(id) : path + '?' + p.toString())
    router.refresh()
  }

  async function signOut(){
    await fetch("/api/pin-session",{method:"DELETE"})
    if(!pinAccess) await createClient().auth.signOut()
    router.push(plymouth ? "/stores/plymouth/login" : macac ? "/stores/macac/login" : emmett ? "/departments/" + EMMETT_SLUG + "/login" : dmd ? DMD_LOGIN : stationMode ? "/station/login" : "/login")
    router.refresh()
  }

  const brandHeader = <div role={manakoa?"banner":undefined} className={manakoa?"agency-sidebar-head partner-main-header":"agency-sidebar-head"}>
        <button className="agency-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="agency-navigation" onClick={()=>setMenuOpen(open=>!open)}><span aria-hidden="true">{menuOpen?"×":"☰"}</span> Menu</button>
        <div className="agency-wordmark">
          <strong>{manakoa ? <div className="partner-sidebar-brand">{org.logo_url?<img src={org.logo_url} alt={org.name}/>:<span>{org.name}</span>}</div> : plymouth ? <span className="plymouth-wordmark">{org.logo_url&&<img src={org.logo_url} alt=""/>}<span>PLYMOUTH TOWNSHIP<small>FIRE DEPARTMENT</small></span></span> : macac ? <span className="macac-portal-wordmark"><img src="/brand/macac/logo-white.png" alt="MACAC — Michigan Association for College Admission Counseling" className="macac-official-logo" /><small>MEMBER PORTAL</small></span> : emmett ? <span className="plymouth-wordmark">{org.logo_url&&<img src={org.logo_url} alt=""/>}<span>EMMETT TOWNSHIP<small>DEPT. OF PUBLIC SAFETY</small></span></span> : dmd ? <img className="dmd-portal-logo" src={DMD_LOGO} alt="Detroit Metropolitan Dance"/> : stationMode ? <img src="/brand/firestation-command.webp" alt="Firestation Command" style={{width:"100%",maxWidth:200,height:"auto",display:"block",marginBottom:10}} /> : <><span className="agency-desktop-wordmark"><span className="agency-brand-mark">F</span> Fundraiser Command</span><Image className="agency-mobile-wordmark" src="/brand/fundraiser-command-header.webp" alt="Fundraiser Command" width={678} height={203} priority /></>}</strong>
          {!manakoa&&!dmd && !macac && !emmett && !plymouth && <span className="agency-wordmark-byline">DETROIT DECAL & APPAREL</span>}
        </div>
        {manakoa&&<div className="partner-header-viewing"><CollectionSwitcher dropdown compact organizationId={organizationId} campaignId={campaign?.id} currentName={campaign?.name}/></div>}
        {manakoa&&!collectionOnly&&<div className="partner-brand-notifications"><NotificationInbox organizationId={organizationId}/></div>}
        {!manakoa&&<div className="agency-mobile-account"><div className="agency-avatar" title={userEmail}>{(userEmail||"U").slice(0,2).toUpperCase()}</div><button type="button" onClick={signOut}>Sign out</button></div>}
      </div>

  return <DepartmentPortalGate organizationId={organizationId} checkedAt={departmentCheckedAt}><div data-activity-organization={organizationId} data-activity-campaign={campaign?.id||''} className={"agency-shell"+(manakoa?" partner-shell":"")+(plymouth?" plymouth-theme":macac||emmett?" macac-theme":dmd?" dmd-theme":"")}>
    {manakoa&&brandHeader}
    <aside className="agency-sidebar">
      {!manakoa&&brandHeader}
      <nav id="agency-navigation" className={menuOpen?"mobile-open":""}>
        {navigation.map(([label,href,icon])=>{
          const active=href.startsWith("/station") ? path===href : href==="/portal"?path==="/portal":path.startsWith(href)
          return <Fragment key={href}>{!stationMode&&sectionLabels[href]&&<span className="portal-menu-section">{sectionLabels[href]}</span>}<Link href={destination(href)} className={active?"active":""} onClick={()=>setMenuOpen(false)}><i>{icon}</i><span>{label}</span></Link>{!collectionOnly&&dmd&&href==='/portal'&&<><Link href="/stores/dmd/private" className={path==='/stores/dmd/private'?'active':''} onClick={()=>setMenuOpen(false)}><i aria-hidden="true">✦</i><span>Private Store</span></Link><Link href={destination('/portal/proofs')} className={path==='/portal/proofs'?'active':''} onClick={()=>setMenuOpen(false)}><i aria-hidden="true">▣</i><span>PROOFS</span><span className="dmd-proofs-new">NEW</span></Link></>}{href==='/portal'&&builderBrand&&canEditCampaign&&campaign&&<DesignApprovalLink organizationId={organizationId} campaignId={campaign.id}/>}{href==='/portal/products'&&canEditStyle&&
            <Link href={destination('/portal/storefront')} prefetch={false} className={path==='/portal/storefront'?'active':''} onClick={()=>setMenuOpen(false)}>
              <i aria-hidden="true"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M10 9v11"/></svg></i><span>{manakoa?'Edit '+storeName+' store':'Edit storefront'}</span>
            </Link>}{href==='/portal/products'&&!collectionOnly&&builderBrand&&canEditCampaign&&campaign&&<>{manakoa&&canReviewAccess&&[['roster','Player Roster','♙'],['rewards','Rewards','☆']].map(([slug,name,icon])=><Link key={slug} href={destination('/portal/'+slug)} className={path==='/portal/'+slug?'active':''} onClick={()=>setMenuOpen(false)}><i aria-hidden="true">{icon}</i><span>{name}</span></Link>)}{manakoa&&canReviewAccess&&<Link href={destination('/portal/staff-orders')} className={path==='/portal/staff-orders'?'active':''} onClick={()=>setMenuOpen(false)}><i aria-hidden="true">▤</i><span>Staff Orders</span></Link>}<Link href={destination("/portal/product-builder")} className={path==="/portal/product-builder"?"active":""} onClick={()=>setMenuOpen(false)}><i aria-hidden="true">✎</i><span>{org.slug==="play-manakoa"||macac?"Apparel Designer":"Create a Product"}</span></Link>
            <Link href={destination("/portal/sticker-designer")} className={path==="/portal/sticker-designer"?"active":""} onClick={()=>setMenuOpen(false)}><i aria-hidden="true"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M21 12a9 9 0 1 0-9 9c3 0 9-6 9-9Z"/><path d="M12 21v-4a5 5 0 0 1 5-5h4"/></svg></i><span>Sticker Designer</span></Link>
            <Link href={destination("/portal/magnet-designer")} className={path==="/portal/magnet-designer"?"active":""} onClick={()=>setMenuOpen(false)}><i aria-hidden="true"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 4h5v9a3 3 0 0 0 6 0V4h5v9a8 8 0 0 1-16 0ZM4 8h5m6 0h5"/></svg></i><span>Car Magnet Designer</span></Link></>}{href==='/portal/contacts'&&!collectionOnly&&<Link className={path.endsWith("/members")?"active":""} href={stationMode?destination(stationHome+"/members"):destination("/portal/members")} onClick={()=>setMenuOpen(false)}><i aria-hidden="true">♙</i><span>Users & Access</span></Link>}</Fragment>
        })}
        {stationMode&&!collectionOnly&&<Link className={path.endsWith("/members")?"active":""} href={stationMode?destination(stationHome+"/members"):destination("/portal/members")} onClick={()=>setMenuOpen(false)}><i aria-hidden="true">♙</i><span>Users & Access</span></Link>}
        <Link className="agency-storefront-link" href={storefrontHref} target="_blank" rel="noopener noreferrer" onClick={()=>setMenuOpen(false)}><i aria-hidden="true">↗</i><span>View Storefront</span></Link>
        {manakoa&&<div className="partner-menu-account"><span className="portal-menu-section">Your account</span><strong>{displayName}</strong><span>{userEmail}</span><ViewAsControls launcher/><button type="button" onClick={()=>void signOut()}>Sign out</button></div>}
      </nav>
      <div className={"agency-side-bottom "+(menuOpen?"mobile-open":"")}>
        {!manakoa&&<div className="agency-menu-org"><div className="agency-seal">{macac?<span className="macac-mini-mark">M</span>:dmd?<img src={DMD_MONOGRAM} alt=""/>:org.logo_url?<img src={org.logo_url} alt=""/>:<span>FC</span>}</div><div><strong>{org.name}</strong><span>{dmd || macac || emmett ? "Merchandise Portal" : stationMode ? "Station Portal" : "Agency Portal"}</span></div></div>}
        <div className="agency-menu-sync"><span>↻</span><div><small>LAST CAMPAIGN SYNC</small><strong>{lastSynced?new Date(lastSynced).toLocaleString("en-US",{timeZone:"America/Detroit",timeZoneName:"short"}):(stationMode ? "Not synced yet" : "No campaign sync recorded")}</strong></div></div>
        <div className="agency-live"><b>{!lastSynced?"Sync not verified":Date.now()-new Date(lastSynced).getTime()>86400000?"Sync may be out of date":"Recent campaign sync"}</b><span>{lastSynced?"Last recorded collection sync; not a live connection check":"Open Products to check the collection and sync"}</span></div>
        {!onboardingPage&&<button type="button" className="fc-replay-tour" onClick={()=>{setMenuOpen(false);window.dispatchEvent(new Event('fc-replay-tour'))}}>↻ Guided walkthrough</button>}
        <div className="fc-mobile-bell">{!manakoa&&!collectionOnly&&<NotificationInbox organizationId={organizationId}/>}</div>
        {platform&&!manakoa&&<ViewAsControls launcher/>}
        {platform&&<Link href="/dashboard">Platform Admin ↗</Link>}
      </div>
    </aside>

    <div className="agency-workspace">
      {!manakoa&&<header className="agency-topbar">
        <div className="agency-org">
          <div className="agency-org-logo">{macac?<span className="macac-mini-mark">M</span>:dmd?<img src={DMD_MONOGRAM} alt=""/>:org.logo_url?<img src={org.logo_url} alt=""/>:<span>FC</span>}</div>
          <div><strong>{org.name}</strong><span>{dmd || macac || emmett ? "Merchandise Portal" : stationMode ? "Station Portal" : "Agency Portal"}</span></div>
        </div>
        {!manakoa&&<div className="agency-top-actions">
          {!collectionOnly&&<NotificationInbox organizationId={organizationId}/>}
          <div className="agency-avatar" title={userEmail}>{(userEmail||"U").slice(0,2).toUpperCase()}</div>
          <button type="button" className="agency-signout" onClick={signOut}>Sign out</button>
        </div>}
      </header>}
      <main className="agency-content">{(path==='/portal'||path===stationHome)&&<OverviewFeatureUpdates organizationId={organizationId}/>}{manakoa&&path==='/portal'&&<section className="partner-welcome-card" aria-label="Welcome"><div><p>Welcome back, <strong>{displayName}</strong></p><span>Here’s what’s happening in your store.</span></div><span className="partner-welcome-spark" aria-hidden="true">✦</span></section>}{welcome}{canReviewAccess&&!collectionOnly&&(path==='/portal'||path===stationHome)&&<AccessRequestNotice organizationId={organizationId} href={(stationMode?destination(stationHome+'/members'):destination('/portal/members'))+'&tab=requests'}/>}{!manakoa&&!welcome&&path!=="/portal/design-approvals"&&<CollectionSwitcher campaignId={campaign?.id}/>}{!onboardingPage&&!manakoa&&!welcome&&!dmd && path!=="/portal/design-approvals" && <p className="fc-note">Reporting period: {org.reporting_start_date || "All history"} through today · Detroit time</p>}{children}</main>
    </div>
    {!onboardingPage&&path!=="/portal/design-approvals"&&!collectionOnly&&organizationId&&<PortalOnboarding organizationId={organizationId} query={q}/>}
  </div></DepartmentPortalGate>
}

