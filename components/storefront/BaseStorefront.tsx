"use client"
import SalePrice from './SalePrice'
import {CartRewards} from './CartRewards'
import {useContext as useCartContext} from 'react'
import styles from './EmmettStoreGate.module.css'
import {EMMETT_SLUG} from "@/lib/branding/product-builder"

import Link from "next/link"
import { LegalNotice } from "@/components/legal/LegalLinks"
import {isDmdOrganization,DMD_LOGO,DMD_LOGIN} from "@/lib/branding/dmd"
import {useEffect,useMemo,useRef,useState} from "react"
import {useDialogAccessibility} from "@/components/public/useDialogAccessibility"
import type {StoreImage,StoreProduct,StoreVariant} from "@/lib/public/storefront"

export type Campaign={id:string;slug:string;name:string;description:string|null;status:string;starts_at:string|null;ends_at:string|null;storefront_eyebrow:string|null;storefront_supporting_text:string|null;storefront_header_message:string|null;goalAmount:number;organization_id:string;organization:{name:string;slug?:string;logoUrl:string|null};stats:{netRaised:number;progress:number};products:StoreProduct[];shopifyConnected:boolean}
export type CartItem={back?:string;productId:string;variantId:string;productTitle:string;variantTitle:string;image:string|null;quantity:number;price:number;campaignId:string;organizationId:string}

export const money=(value:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(value)

export function emitStoreEvent(name:string,detail:Record<string,unknown>){
  if(typeof window==="undefined")return
  window.dispatchEvent(new CustomEvent("fundraiser-storefront",{detail:{name,...detail}}))
  const dataLayer=(window as Window&{dataLayer?:Record<string,unknown>[]}).dataLayer
  dataLayer?.push({event:name,...detail})
}

export function useCampaignCart(campaign:Campaign){
  const key=`fundraiser-command-cart:${campaign.id}`
  const [items,setItems]=useState<CartItem[]>([])
  const [ready,setReady]=useState(false)
  useEffect(()=>{
    try{let saved:string|null=null
      if(window.location?.hash==='#return-to-cart'&&campaign.slug.startsWith('manakoa-')){
        try{saved=sessionStorage.getItem(key+':checkout');sessionStorage.removeItem(key+':checkout')}catch{}
      }
      if(!saved)saved=localStorage.getItem(key)
      if(saved){const parsed=JSON.parse(saved);if(Array.isArray(parsed))setItems(parsed.filter(item=>item&&item.campaignId===campaign.id&&item.organizationId===campaign.organization_id&&typeof item.variantId==="string"&&Number.isInteger(item.quantity)&&item.quantity>0&&item.quantity<=100&&Number.isFinite(item.price)&&item.price>=0))}}catch{}
    setReady(true)
  },[key])
  useEffect(()=>{if(ready){try{localStorage.setItem(key,JSON.stringify(items))}catch{}}},[items,key,ready])
  const add=(item:CartItem)=>setItems(current=>{
    const found=current.find(existing=>existing.variantId===item.variantId&&existing.back===item.back)
    return found?current.map(existing=>existing.variantId===item.variantId&&existing.back===item.back?{...existing,quantity:Math.min(100,existing.quantity+item.quantity)}:existing):[...current,item]
  })
  const update=(variantId:string,quantity:number,back?:string)=>setItems(current=>quantity<1?current.filter(item=>item.variantId!==variantId||item.back!==back):current.map(item=>item.variantId===variantId&&item.back===back?{...item,quantity:Math.min(100,quantity)}:item))
  return {items,add,update,replacePrices:(prices:Array<{variantId:string;price:number}>)=>setItems(current=>current.map(item=>{const fresh=prices.find(p=>p.variantId===item.variantId);return fresh?{...item,price:fresh.price}:item})),clear:()=>setItems([]),count:items.reduce((sum,item)=>sum+item.quantity,0),subtotal:items.reduce((sum,item)=>sum+item.price*item.quantity,0)}
}

function StoreHeader({campaign,count,onCart,welcomeName}:{campaign:Campaign;count:number;onCart:()=>void;welcomeName?:string}){
  if(welcomeName) return <header className={`store-header ${styles.emmettHeader}`}>
    <div className="store-header-inner">
      <Link href={`/fundraisers/${campaign.slug}`} className={styles.emmettIdentity}>
        <img className={styles.patch} src="/brand/emmett/patch.webp" alt="Emmett Township Department of Public Safety" width={42} height={45}/>
        <strong>Welcome, {welcomeName}</strong>
      </Link>
      <button type="button" className={styles.emmettCart} onClick={onCart} aria-label={`Open cart with ${count} items`}>
        Cart <b aria-hidden="true">{count}</b>
      </button>
    </div>
  </header>
  const dmd=isDmdOrganization(campaign.organization)
  const supporting=campaign.storefront_supporting_text||`Supporting ${campaign.organization.name}`
  return <header className="store-header"><div className="store-header-inner"><Link href={`/fundraisers/${campaign.slug}`} className="store-identity">
    {(dmd||campaign.organization.logoUrl)?<img src={dmd?DMD_LOGO:campaign.organization.logoUrl!} alt={`${campaign.organization.name} logo`}/>:<span>{campaign.organization.name.slice(0,2).toUpperCase()}</span>}
    <div><strong>{campaign.name}</strong><small>{supporting}</small></div>
  </Link><div className="store-header-actions">{dmd&&<Link className="dmd-member-link" href={DMD_LOGIN}>Member login</Link>}<button className="store-cart-button" onClick={onCart} aria-label={`Open cart with ${count} items`}><span aria-hidden="true">Cart</span><b>{count}</b></button></div></div>{campaign.storefront_header_message&&<div className="store-header-message">{campaign.storefront_header_message}</div>}</header>
}

function StoreFooter({campaign}:{campaign:Campaign}){
  return <footer className="store-footer"><div><b>{isDmdOrganization(campaign.organization)?"Detroit Metropolitan Dance":"Fundraiser Command"}</b><span>Fulfilled by Detroit Decal &amp; Apparel</span></div><Link className="store-fundraiser-link" href="/apply">Start your own Fundraiser <span aria-hidden="true">↗</span></Link></footer>
}

export function CartDrawer({campaign,cart,open,onClose}:{campaign:Campaign;cart:ReturnType<typeof useCampaignCart>;open:boolean;onClose:()=>void}){
  const rewards=useCartContext(CartRewards)
  const [choice,selectReward]=useState({id:'',key:''})
  const selectedReward=rewards?.store===campaign.id?rewards.offers.find(o=>o.id===choice.id&&o.cost<=rewards.balance&&o.cents<=Math.round(cart.subtotal*100)):undefined
  const [checkingOut,setCheckingOut]=useState(false)
  const [error,setError]=useState("")
  const dialogRef=useDialogAccessibility<HTMLElement>(open,onClose)
  async function checkout(){
    if(!cart.items.length)return
    setCheckingOut(true);setError("")
    emitStoreEvent("checkout_started",{campaignId:campaign.id,itemCount:cart.count,value:cart.subtotal})
    try{
      const response=await fetch("/api/storefront/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({campaignSlug:campaign.slug,...(selectedReward?{reward:selectedReward.id,key:choice.key,player:rewards?.player}:{}),items:cart.items.map(item=>({variantId:item.variantId,quantity:item.quantity,back:item.back,price:item.price}))})})
      const data=await response.json()
      if(data.pricesChanged&&Array.isArray(data.items)){
        cart.replacePrices(data.items)
        setError("Prices have changed. Review the updated subtotal, then select checkout again.")
        setCheckingOut(false)
        return
      }
      if(!response.ok||!data.checkoutUrl)throw new Error(data.error||"Checkout could not be started.")
      if(['manakoa-volleyball','manakoa-flag-football'].includes(campaign.slug)){
        const key='fundraiser-command-cart:'+campaign.id
        const snapshot=JSON.stringify(cart.items)
        try{localStorage.setItem(key,snapshot)}catch{}
        try{sessionStorage.setItem(key+':checkout',snapshot)}catch{}
        const dest=new URL(data.checkoutUrl)
        if(dest.pathname.startsWith('/cart/')&&['detroitdecalandapparel.com','1d974a.myshopify.com','www.detroitdecalandapparel.com'].includes(dest.hostname)){
          const handoff=new URLSearchParams({'mk-start':campaign.slug,path:dest.pathname+dest.search,host:location.hostname})
          window.location.assign('https://detroitdecalandapparel.com/cart#'+handoff.toString())
          return
        }
      }
      window.location.assign(data.checkoutUrl)
    }catch(error){setError(error instanceof Error?error.message:"Checkout could not be started.");setCheckingOut(false)}
  }
  if(!open)return null
  return <div className="store-drawer-layer" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)onClose()}}><aside ref={dialogRef} className="store-cart" role="dialog" aria-modal="true" aria-label="Shopping cart">
    <div className="store-cart-head"><div><small>YOUR CART</small><h2>{cart.count?`${cart.count} item${cart.count===1?"":"s"}`:"Your cart is empty"}</h2></div><button onClick={onClose} aria-label="Close cart">×</button></div>
    <div className="store-cart-lines">{cart.items.map(item=><article className="store-cart-line" key={item.variantId+(item.back||'')}>{item.image?<img src={item.image} alt=""/>:<div className="store-cart-placeholder"/>}<div className="store-cart-copy"><strong>{item.productTitle}</strong><span>{item.variantTitle}{item.back?" · Player back print":""}</span><b>{money(item.price)}</b><div className="store-quantity"><button onClick={()=>cart.update(item.variantId,item.quantity-1,item.back)} aria-label={`Decrease ${item.productTitle} quantity`}>−</button><span>{item.quantity}</span><button disabled={item.quantity>=100} onClick={()=>cart.update(item.variantId,item.quantity+1,item.back)} aria-label={`Increase ${item.productTitle} quantity`}>+</button></div><button className="store-remove" onClick={()=>cart.update(item.variantId,0,item.back)}>Remove</button></div><strong>{money(item.price*item.quantity)}</strong></article>)}</div>
    {!cart.items.length&&<div className="store-cart-empty"><span>🛍️</span><p>Add fundraiser gear and it will stay here while you keep shopping.</p><button onClick={onClose}>Continue shopping</button></div>}
    {!!cart.items.length&&<div className="store-cart-footer"><div><span>Subtotal</span><strong>{money(cart.subtotal)}</strong></div>{rewards?.store===campaign.id&&rewards.offers.length>0&&<label style={{display:'block',color:'#153343',background:'#eff8f6',padding:12,borderRadius:10}}>Use rewards · {rewards.balance} {rewards.currency}
 <select style={{display:'block',width:'100%',padding:10,color:'#153343',background:'white'}} value={selectedReward?.id||''} onChange={e=>selectReward({id:e.target.value,key:crypto.randomUUID()})}>
 <option value="">Keep my balance</option>{rewards.offers.map(o=><option key={o.id} value={o.id} disabled={o.cost>rewards.balance||o.cents>Math.round(cart.subtotal*100)}>{o.title} · {o.cost} {rewards.currency}</option>)}</select>
 {selectedReward&&<strong>After reward {money(cart.subtotal-selectedReward.cents/100)}</strong>}</label>}
 <p>Shipping, taxes, and payment are handled securely by Shopify.</p>{error&&<div className="store-error" role="alert">{error}</div>}<LegalNotice action="placing an order"/><button className="store-checkout" disabled={checkingOut} onClick={checkout}>{checkingOut?"Preparing secure checkout…":"Checkout with Shopify"}</button><button className="store-continue" onClick={onClose}>Continue shopping</button></div>}
  </aside></div>
}

function ProductImage({image,title}:{image:StoreImage|undefined;title:string}){
  return image?<img src={image.url} alt={image.altText||title} loading="lazy"/>:<div className="store-image-empty">Image coming soon</div>
}

function ProductCard({campaign,product}:{campaign:Campaign;product:StoreProduct}){
  return <Link className="store-product-card" href={`/fundraisers/${campaign.slug}/products/${product.handle}`} onClick={()=>emitStoreEvent("product_view",{campaignId:campaign.id,productId:product.id})}>
    <div className="store-product-photo"><ProductImage image={product.images[0]} title={product.title}/>{!product.available&&<span className="store-sold-out">Sold out</span>}</div>
    <div className="store-product-summary"><h2>{product.title}</h2>{campaign.slug===EMMETT_SLUG&&product.vendor&&<span className={styles.vendor}>{product.vendor}</span>}<p><SalePrice product={product}/></p>{product.options.length>0&&<small>Choose your options <span aria-hidden="true">→</span></small>}</div>
  </Link>
}

const emmettPresaleStart = Date.parse("2026-12-02T00:00:00-05:00")
const emmettPresaleEnd = Date.parse("2026-12-07T00:00:00-05:00")

function EmmettPresaleNotice(){
  const [now,setNow]=useState<number|null>(null)
  useEffect(()=>{
    const tick=()=>setNow(Date.now())
    tick()
    const interval=window.setInterval(tick,1000)
    return ()=>window.clearInterval(interval)
  },[])

  const upcoming=now!==null&&now<emmettPresaleStart
  const ended=now!==null&&now>=emmettPresaleEnd
  const seconds=now===null?null:Math.max(0,Math.ceil(((upcoming?emmettPresaleStart:emmettPresaleEnd)-now)/1000))
  const countdown=seconds===null?[]:[
    [Math.floor(seconds/86400),"days"],
    [Math.floor(seconds/3600)%24,"hours"],
    [Math.floor(seconds/60)%60,"min"],
    [seconds%60,"sec"],
  ] as const

  return <section className={styles.presale} aria-labelledby="emmett-presale-title">
    <div className={styles.fallingSnow} aria-hidden="true">
      {Array.from({length:8},(_,index)=><span key={index}>{index%2===0?"❄":"✦"}</span>)}
    </div>
    <div className={styles.presaleCopy}>
      <h2 id="emmett-presale-title">{ended?"Home delivery is now available":"Five-day pre-sale"}</h2>
      {!ended&&<p className={styles.presaleDates}>December 2 at 12:00 a.m. through December 7 at 12:00 a.m. ET</p>}
      <p>{ended?"New orders ship to private residences and shipping fees apply. Pre-sale orders will be produced and shipped together in one bulk shipment to the station.":"We’ll produce all pre-sale orders after the pre-sale closes and ship them together in one bulk shipment to the station. Orders placed after the pre-sale will ship to private residences and shipping fees will apply."}</p>
    </div>
    {!ended&&countdown.length>0&&<div className={styles.presaleClock} role="timer" aria-label={upcoming?"Time until the pre-sale opens":"Time until the pre-sale closes"}>
      <span>{upcoming?"Pre-sale opens in":"Pre-sale closes in"}</span>
      <div>{countdown.map(([value,label])=><div key={label}><b>{String(value).padStart(2,"0")}</b><small>{label}</small></div>)}</div>
    </div>}
  </section>
}

function CampaignIntro({campaign}:{campaign:Campaign}){
  if(isDmdOrganization(campaign.organization)) return <section className="dmd-store-intro"><div><small>{campaign.storefront_eyebrow||"THE OFFICIAL DMD STORE"}</small><h1>Made for<br/><em>movement.</em></h1><p>{campaign.description||"Apparel for the Detroit Metropolitan Dance community."}</p></div><img src={DMD_LOGO} alt="Detroit Metropolitan Dance"/></section>

  const end=campaign.ends_at?new Date(campaign.ends_at):null
  const eyebrow=campaign.storefront_eyebrow||"OFFICIAL FUNDRAISER STORE"
  const supporting=campaign.storefront_supporting_text||`Supporting ${campaign.organization.name}`
  return <section className="store-intro"><div>{campaign.organization.logoUrl&&<img src={campaign.organization.logoUrl} alt=""/>}<div><small>{eyebrow}</small><h1>{campaign.name}</h1><p>{campaign.description||`Shop official merchandise supporting ${campaign.organization.name}.`}</p><div className="store-intro-meta"><span><b>{supporting}</b></span>{end&&<span>Ends <b>{end.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"})}</b></span>}</div></div></div>
    {campaign.goalAmount>0&&<aside><div><span>Fundraiser progress</span><b>{money(campaign.stats.netRaised)} raised</b></div><div className="store-goal"><i style={{width:`${campaign.stats.progress}%`}}/></div><small>{Math.round(campaign.stats.progress)}% of {money(campaign.goalAmount)} goal</small></aside>}
  </section>
}

export function campaignIsOpen(campaign:Campaign){
  const now=Date.now()
  return campaign.status==="active"&&(!campaign.starts_at||new Date(campaign.starts_at).getTime()<=now)&&(!campaign.ends_at||new Date(campaign.ends_at).getTime()>=now)
}

function EmmettProductSections({campaign,products}:{campaign:Campaign;products:StoreProduct[]}){
  const sections:Record<"Shirts"|"Sweatshirts"|"Youth",StoreProduct[]>={Shirts:[],Sweatshirts:[],Youth:[]}
  for(const product of products){
    const category=/\b(youth|kids?|junior)\b/i.test(product.title)
      ?"Youth"
      :/\b(hoodies?|hooded|sweatshirts?|crew[ -]?necks?|pullovers?|fleece)\b/i.test(product.title)
        ?"Sweatshirts"
        :"Shirts"
    sections[category].push(product)
  }

  const visible = Object.entries(sections).filter(([,items])=>items.length>0)
  if(!visible.length)return null
  return <>
    <nav className={styles.sectionLinks} aria-label="Shop by category">
      {visible.map(([category])=><a key={category} href={`#emmett-${category.toLowerCase()}`}>{category}</a>)}
    </nav>
    {visible.map(([category,items])=>(
    <section key={category} className={styles.productSection} aria-labelledby={`emmett-${category.toLowerCase()}`}>
      <h2 id={`emmett-${category.toLowerCase()}`}>{category}</h2>
      <div className="store-product-grid">
        {items.map(product=><ProductCard key={product.id} campaign={campaign} product={product}/>)}
      </div>
    </section>
    ))}
  </>
}

export function CampaignStorefront({campaign,welcomeName}:{campaign:Campaign;welcomeName?:string}){
  const cart=useCampaignCart(campaign)
  const [cartOpen,setCartOpen]=useState(false)
  const [sort,setSort]=useState("featured")
  const products=useMemo(()=>{
    const copy=[...campaign.products]
    if(sort==="price-low")copy.sort((a,b)=>a.minPrice-b.minPrice)
    if(sort==="price-high")copy.sort((a,b)=>b.minPrice-a.minPrice)
    return copy
  },[campaign.products,sort])
  return <main className={"store-page"+(isDmdOrganization(campaign.organization)?" dmd-theme":" fundraiser-theme")+(campaign.slug===EMMETT_SLUG?" "+styles.winterStore:"")}><StoreHeader campaign={campaign} count={cart.count} onCart={()=>setCartOpen(true)} welcomeName={welcomeName}/>{!welcomeName&&<CampaignIntro campaign={campaign}/>}
    <section className="store-products">{welcomeName&&<EmmettPresaleNotice/>}<div className="store-products-head"><div><small>SHOP THE COLLECTION</small><h2>{products.length} product{products.length===1?"":"s"}</h2></div>{products.length>5&&<label>Sort <select value={sort} onChange={event=>setSort(event.target.value)}><option value="featured">Featured</option><option value="price-low">Price: Low to High</option><option value="price-high">Price: High to Low</option></select></label>}</div>
      {!campaignIsOpen(campaign)&&<div className="store-notice">This fundraiser is not currently accepting orders. You can still browse its merchandise.</div>}
      {campaignIsOpen(campaign)&&!campaign.shopifyConnected&&<div className="store-notice">Current prices are shown. Availability will be confirmed when you check out.</div>}
      {campaign.slug===EMMETT_SLUG
        ? <EmmettProductSections campaign={campaign} products={products}/>
        : <div className="store-product-grid">{products.map(product=><ProductCard key={product.id} campaign={campaign} product={product}/>)}</div>}
      {!products.length&&<div className="store-empty"><h2>Products are coming soon</h2><p>This fundraiser&apos;s merchandise is still being prepared. Please check back shortly.</p></div>}
    </section><StoreFooter campaign={campaign}/><CartDrawer campaign={campaign} cart={cart} open={cartOpen} onClose={()=>setCartOpen(false)}/></main>
}

export function findVariant(product:StoreProduct,selected:Record<string,string>){
  if(!product.options.length)return product.variants[0]
  return product.variants.find(variant=>product.options.every(option=>variant.selectedOptions.some(selectedOption=>selectedOption.name===option.name&&selected[option.name]===selectedOption.value)))
}

const garmentOptionOrder=['Fit','Color','Size']
function garmentOptionIndex(product:StoreProduct,name:string){
  return garmentOptionOrder.every(option=>product.options.some(entry=>entry.name===option))
    ? garmentOptionOrder.indexOf(name)
    : -1
}
export function garmentChoices(product:StoreProduct,name:string,values:string[],selected:Record<string,string>){
  const index=garmentOptionIndex(product,name)
  if(index<0)return values
  return values.filter(value=>product.variants.some(variant=>variant.available&&variant.selectedOptions.every(option=>{
    const position=garmentOptionOrder.indexOf(option.name)
    if(position===index)return option.value===value
    return position>index||!selected[option.name]||selected[option.name]===option.value
  })))
}
export function selectGarmentOption(product:StoreProduct,selected:Record<string,string>,name:string,value:string){
  const index=garmentOptionIndex(product,name)
  if(index<0)return {...selected,[name]:value}
  const next={...selected,[name]:value}
  for(const optionName of garmentOptionOrder.slice(index+1)){
    const option=product.options.find(entry=>entry.name===optionName)!
    const choices=garmentChoices(product,optionName,option.values,next)
    if(!choices.includes(next[optionName]))delete next[optionName]
    if(choices.length===1)next[optionName]=choices[0]
  }
  return next
}

export function selectedColorImage(product:StoreProduct, selected:Record<string,string>){
  const color=product.options.find(option=>/^colou?r$/i.test(option.name))
  if(!color||!selected[color.name])return null
  return product.variants.find(variant=>variant.image&&
    variant.selectedOptions.some(option=>option.name===color.name&&option.value===selected[color.name])&&
    variant.selectedOptions.every(option=>option.name!=="Fit"||!selected.Fit||option.value===selected.Fit)
  )?.image
}

type ApparelBlank=NonNullable<StoreProduct["blanks"]>[number]
type Measurement={kind:string;sizes:string[];rows:{label:string;values:string[]}[]}
function fitGuide(blank:ApparelBlank):Measurement[]{
  const label=blank.title+" "+blank.fit
  if(/beanie|headband|snapback|\bcap\b/i.test(label))return []
  const [group,measure,values]=/toddler/i.test(label)?["Toddler","Height","2T:33–35|3T:36–38|4T:39–41|5/6T:42–45"]:
    /youth|kids/i.test(label)?["Youth","Chest","XS:25–26|S:26–28|M:28–30|L:30–32|XL:32–35"]:
    /women|ladies/i.test(label)?["Women’s","Bust","XS:32–34|S:35–36|M:37–38|L:39–41|XL:42–44|2XL:45–47|3XL:48–51|4XL:52–55"]:
    ["Adult / unisex","Chest","XS:32–34|S:35–37|M:38–40|L:41–43|XL:44–46|2XL:47–49|3XL:50–53|4XL:54–57|5XL:58–60|6XL:61–63"]
  const pairs=values.split("|").map(s=>s.split(":"))
  return [{kind:group,sizes:pairs.map(p=>p[0]),rows:[{label:measure,values:pairs.map(p=>p[1])}]}]
}
function BlankPanel({blank,size}:{blank:ApparelBlank;size:string}){
  const [open,setOpen]=useState(false)
  const [tables,setTables]=useState<Measurement[]|null>(null)
  useEffect(()=>{
    if(!open||tables||!blank.chart)return
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),11000)
    let active=true
    fetch("https://production.detroitdecalandapparel.com/api/apparel-size?"+blank.chart,
      {signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer"})
      .then(r=>r.ok?r.json():null).then(data=>{if(active)setTables(data?.tables||[])})
      .catch(()=>{if(active)setTables([])}).finally(()=>clearTimeout(timer))
    return ()=>{active=false;clearTimeout(timer);controller.abort()}
  },[open,tables,blank.chart])
  const displayed=tables?.length?tables:fitGuide(blank)
  const fabric=blank.details.flatMap(line=>line.split(/(?<=[.!?])\s+/))
    .filter(line=>/cotton|polyester|\bpoly\b|nylon|acrylic|spandex|elastane|rayon|viscose|wool/i.test(line)&&!(/printing process/i.test(line)))
  return <section style={{borderBlock:"1px solid #d9dee5",paddingBlock:14,marginBlock:16,lineHeight:1.5,overflowWrap:"anywhere"}}>
    <strong>{blank.title}</strong>
    {fabric.length>0&&<div style={{marginBlock:8}}><b>Fabric</b>{fabric.map((f,i)=><div key={i}>{f}</div>)}</div>}
    <details><summary style={{cursor:"pointer",paddingBlock:10,fontWeight:600}}>Product details</summary>
      {blank.details.map((d,i)=><div key={i} style={{marginBottom:6}}>{d}</div>)}
    </details>
    <details onToggle={e=>{setOpen(e.currentTarget.open);if(!e.currentTarget.open&&!tables?.length)setTables(null)}}>
      <summary style={{cursor:"pointer",paddingBlock:10,fontWeight:600}}>Size chart</summary>
      {!tables&&blank.chart?<div role="status">Loading measurements…</div>:null}{displayed.length?displayed.map((t,i)=>
        <div key={i} style={{maxWidth:"100%",overflowX:"auto"}} tabIndex={0}>
          <table style={{width:"100%",borderCollapse:"collapse",fontSize:14}}>
            <caption>{!tables?.length?t.kind+" · General fit guide · approximate body":t.kind==="fit"?"Body":t.kind==="garment"?"Garment":"Style"} measurements · inches</caption>
            <thead><tr><th scope="col">Size</th>{t.rows.map((r,j)=><th scope="col" style={{padding:8}} key={j}>{r.label}{t.kind==="garment"&&/^(chest|bust)$/i.test(r.label)?" width":""}</th>)}</tr></thead>
            <tbody>{t.sizes.map((s,j)=><tr key={j} style={{background:s.toUpperCase()===size.toUpperCase()?"#e8e1ff":undefined,borderTop:"1px solid #ddd"}}>
              <th scope="row">{s}</th>{t.rows.map((r,k)=><td style={{textAlign:"center",padding:8,whiteSpace:"nowrap"}} key={k}>{r.values[j]||"—"}</td>)}
            </tr>)}</tbody>
          </table>
          <p>{!tables?.length?"Fit varies by brand and style. Check the size selector for available sizes.":t.kind==="fit"?"Measure around your body with the tape level.":"Measure widths straight across a similar garment laid flat."}</p>
        </div>):!tables&&blank.chart?null:<p>Measurements unavailable. {blank.pdf?"See the supplier sheet below.":"Contact us for sizing help."}</p>}
      {blank.pdf&&<a target="_blank" rel="noopener noreferrer" href={blank.pdf}>Supplier measurements (PDF)</a>}
    </details>
  </section>
}
function ManakoaInfo({blanks,selected}:{blanks:ApparelBlank[];selected:Record<string,string>}){
  const option=(name:string)=>Object.entries(selected).find(([k])=>k.toLowerCase()===name)?.[1]||""
  const norm=(v:string)=>v.toLowerCase().replace(/[’']/g,"")
  const active=blanks.find(b=>norm(b.fit)===norm(option("fit")))||(blanks.length===1?blanks[0]:null)
  if(active)return <BlankPanel key={active.title+active.chart} blank={active} size={option("size")}/>
  return <div><strong>Fabric & size charts by fit</strong>{blanks.map(b=><details key={b.fit+b.title}><summary style={{paddingBlock:10,cursor:"pointer"}}>{b.fit||b.title}</summary><BlankPanel blank={b} size={option("size")}/></details>)}</div>
}

export function StorefrontProductPage({campaign,product,welcomeName}:{campaign:Campaign;product:StoreProduct;welcomeName?:string}){
  const cart=useCampaignCart(campaign)
  const [cartOpen,setCartOpen]=useState(false)
  const [selected,setSelected]=useState<Record<string,string>>(()=>Object.fromEntries(product.options.filter(option=>option.values.length===1).map(option=>[option.name,option.values[0]])))
  const [quantity,setQuantity]=useState(1)
  const [imageIndex,setImageIndex]=useState(-1)
  const [zoomed,setZoomed]=useState(false)
  const [message,setMessage]=useState("")
  const messageRef=useRef<HTMLDivElement>(null)
  const zoomRef=useDialogAccessibility<HTMLDivElement>(zoomed,()=>setZoomed(false))
  const variant=findVariant(product,selected)
  const activeImage=imageIndex >= 0 ? product.images[imageIndex]||product.images[0] : variant?.image||selectedColorImage(product,selected)||product.images[0]
  function valueAvailable(optionName:string,value:string){
    if(garmentOptionIndex(product,optionName)>=0)return garmentChoices(product,optionName,[value],selected).length>0
    return product.variants.some(candidate=>candidate.available&&candidate.selectedOptions.every(option=>option.name===optionName?option.value===value:!selected[option.name]||selected[option.name]===option.value))
  }
  function add(){
    const missing=product.options.find(option=>!selected[option.name])
    if(missing){setMessage(`Please select ${missing.name.toLowerCase()}.`);messageRef.current?.focus();return}
    if(!variant||!variant.available){setMessage("That option is unavailable. Please choose another.");return}
    cart.add({productId:product.id,variantId:variant.id,productTitle:product.title,variantTitle:variant.title,image:activeImage?.url||null,quantity,price:variant.price,campaignId:campaign.id,organizationId:campaign.organization_id})
    emitStoreEvent("add_to_cart",{campaignId:campaign.id,productId:product.id,variantId:variant.id,quantity,value:variant.price*quantity})
    setMessage(`${product.title} was added to your cart.`)
  }
  return <main className={"store-page"+(isDmdOrganization(campaign.organization)?" dmd-theme":" fundraiser-theme")+(campaign.slug===EMMETT_SLUG?" "+styles.winterStore:"")}><StoreHeader campaign={campaign} count={cart.count} onCart={()=>setCartOpen(true)} welcomeName={welcomeName}/><div className="store-product-page"><Link className="store-back" href={`/fundraisers/${campaign.slug}`}>← Back to all products</Link><div className="store-product-layout">
    <section className="store-gallery"><button className="store-main-image" onClick={()=>activeImage&&setZoomed(true)} aria-label="View larger product image"><ProductImage image={activeImage} title={product.title}/></button>{product.images.length>1&&<div className="store-thumbnails" aria-label="Product images">{product.images.map((image,index)=><button key={image.url} className={index===imageIndex?"active":""} onClick={()=>setImageIndex(index)} aria-label={`View image ${index+1}`}><ProductImage image={image} title={product.title}/></button>)}</div>}</section>
    <section className="store-product-info">{campaign.slug!==EMMETT_SLUG&&<small>SUPPORTING {campaign.organization.name.toUpperCase()}</small>}<h1>{product.title}</h1>{campaign.slug===EMMETT_SLUG&&product.vendor&&<span className={styles.vendor}>{product.vendor}</span>}<div className="store-detail-price">{campaign.slug.startsWith('manakoa-')?<SalePrice product={product} selected={variant}/>:<>{money(variant?.price??product.minPrice)}{!variant&&product.minPrice!==product.maxPrice&&<span> – {money(product.maxPrice)}</span>}</>}</div>{product.blanks?.length?<ManakoaInfo blanks={product.blanks} selected={selected}/>:product.description&&<p className="store-description">{product.description}</p>}
      {product.options.map(option=><fieldset className={message&& !selected[option.name]?"store-option missing":"store-option"} key={option.name}><legend>{option.name}{selected[option.name]&&<b>{selected[option.name]}</b>}</legend><div>{option.values.map(value=><button type="button" key={value} className={selected[option.name]===value?"selected":""} disabled={!valueAvailable(option.name,value)} aria-pressed={selected[option.name]===value} onClick={()=>{setSelected(current=>selectGarmentOption(product,current,option.name,value));setImageIndex(-1);setMessage("")}}>{value}</button>)}</div></fieldset>)}
      <label className="store-detail-quantity">Quantity <select value={quantity} onChange={event=>setQuantity(Number(event.target.value))}>{[1,2,3,4,5,6,7,8,9,10].map(value=><option key={value}>{value}</option>)}</select></label>
      <div className="store-add-area"><button className="store-add" disabled={!product.available||!campaignIsOpen(campaign)} onClick={add}>{!campaignIsOpen(campaign)?"Fundraiser unavailable":product.available?`Add to cart · ${money((variant?.price??product.minPrice)*quantity)}`:"Sold out"}</button></div><div className="store-product-message" ref={messageRef} tabIndex={-1} aria-live="polite">{message}{message.includes("added")&&<span><button onClick={()=>setCartOpen(true)}>View cart</button><Link href={`/fundraisers/${campaign.slug}`}>Continue shopping</Link></span>}</div><div className="store-secure">Secure payment, taxes, and shipping completed through Shopify.</div>
    </section></div></div><StoreFooter campaign={campaign}/><CartDrawer campaign={campaign} cart={cart} open={cartOpen} onClose={()=>setCartOpen(false)}/>
    {zoomed&&activeImage&&<div ref={zoomRef} className="store-zoom" role="dialog" aria-modal="true" aria-label="Large product image" onClick={()=>setZoomed(false)}><button aria-label="Close image">×</button><img src={activeImage.url} alt={activeImage.altText||product.title}/></div>}
  </main>
}
