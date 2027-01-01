'use client'
import ClubRail from './ClubRail'
import SalePrice from '@/components/storefront/SalePrice'
import {useBack} from '@/components/storefront/PlayerBar'
import {backUnitPrice} from '@/lib/manakoa/back-print'
import Image from 'next/image'
import { storeGroups, type StoreLayout } from '@/lib/public/store-sections'
import ProductGallery from './ProductGallery'
import { useEffect, useImperativeHandle, useState, type ReactNode, type Ref } from 'react'
import type { StoreStyle } from '@/lib/store-style/model'
import type { StoreProduct, StoreImage } from '@/lib/public/storefront'
import { ManakoaInfo, type Campaign, useCampaignCart, CartDrawer, findVariant, selectedColorImage, garmentChoices, selectGarmentOption, campaignIsOpen, money } from '@/components/storefront/BaseStorefront'
import { FloatingProductImage } from '@/components/storefront/FloatingProductImage'
import { useDialogAccessibility } from '@/components/public/useDialogAccessibility'

function Detail({product,campaign,onClose,onAdd,club}:{product:StoreProduct;campaign:Campaign;onClose:()=>void;onAdd:ReturnType<typeof useCampaignCart>['add'];club:'volleyball'|'flag-football'}) {
  const ref=useDialogAccessibility<HTMLDivElement>(true,onClose)
  const [selected,setSelected]=useState<Record<string,string>>(()=>{
    const first=product.variants.find(v=>v.available)||product.variants[0]
    return Object.fromEntries(product.options.flatMap(o=>{
      if(o.values.length===1)return [[o.name,o.values[0]]]
      const value=first?.selectedOptions.find(v=>v.name===o.name)?.value
      return product.playerBackEligible&&/^(fit|colou?r)$/i.test(o.name)&&value?[[o.name,value]]:[]
    }))
  })
  const [quantity,setQuantity]=useState(1)
  const [message,setMessage]=useState('')
  const {option,back,player,signedIn}=useBack(!!product.playerBackEligible)
  const [readyPersonal,setReadyPersonal]=useState('')
  const variant=findVariant(product,selected)
  const fitCover=selected.Fit && !selected.Color
    ? product.variants.find(v=>v.available && (v.image?.replacesFront || v.image?.views) &&
      v.selectedOptions.some(o=>o.name==='Fit' && o.value===selected.Fit))?.image : undefined
  const representative=product.variants.find(v=>v.available&&v.selectedOptions.every(o=>!/^(fit|colou?r)$/i.test(o.name)||selected[o.name]===o.value))
  const preview=variant?.image||selectedColorImage(product,selected)||fitCover||representative?.image
  const baseUrl=product.playerBackEligible&&representative?'/stores/play-manakoa/'+club+'/back-preview/'+representative.id+'.webp':''
  const blankBack:StoreImage|undefined=baseUrl?{url:baseUrl,altText:product.title+' — Back',width:1200,height:1440,replacesFront:true}:undefined
  const personalBack:StoreImage|undefined=baseUrl&&player?{url:baseUrl+'?personal=1',altText:product.title+' — Personalized upper back',width:1200,height:1440,replacesFront:true}:undefined
  const personalKey=player&&personalBack?player.id+':'+personalBack.url:''
  const personalReady=!!(personalKey&&readyPersonal===personalKey)
  const fit=selected.Fit || product.options.find(o=>o.name==='Fit')?.values[0]
  useEffect(()=>{
    // Only warm the open product's current fit, never the whole collection.
    const connection=(navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection
    if(!fit || connection?.saveData || connection?.effectiveType?.includes('2g'))return
    const urls=new Set<string>()
    for(const item of product.variants){
      if(item.available && item.image?.replacesFront && item.selectedOptions.some(o=>o.name==='Fit' && o.value===fit)){
        urls.add(item.image.url)
      }
    }
    const queue=[...urls]
    function next(){
      const url=queue.shift()
      if(!url)return
      const image=new window.Image()
      image.fetchPriority='low'
      image.onload=image.onerror=next
      image.src=url
    }
    next()
    next()
    return ()=>{queue.length=0}
  },[product,fit])
  const canBuy=campaign.shopifyConnected&&campaignIsOpen(campaign)
  function add(){if(!variant?.available||!canBuy||(back&&!personalReady))return;onAdd({back,productId:product.id,variantId:variant.id,productTitle:product.title,variantTitle:variant.title,image:variant.image?.url||product.images[0]?.url||'',quantity,price:variant.price,campaignId:campaign.id,organizationId:campaign.organization_id});setMessage('Added to your cart.')}
  return <div className="mk-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div className="mk-detail" ref={ref} role="dialog" aria-modal="true" aria-labelledby="mk-product-title"><button className="mk-close" onClick={onClose} aria-label="Close">×</button><div style={{minWidth:0}}><ProductGallery key={(preview?.url||"")+baseUrl+(player?.id||"")} images={product.images} variantImage={preview} title={product.title} blankBack={blankBack} personalBack={personalBack} personalSelected={!!back} onPersonalLoad={()=>setReadyPersonal(personalKey)} />{product.blanks?.length?<div style={{paddingInline:20,minWidth:0}}><ManakoaInfo blanks={product.blanks} selected={selected}/></div>:null}</div><div className="mk-detail-copy" style={{minWidth:0}}><p className="mk-label">MANAKOA {club==='volleyball'?'VOLLEYBALL':'FLAG FOOTBALL'}</p><h2 id="mk-product-title">{product.title}</h2><strong><SalePrice product={product} selected={variant}/></strong>{!product.blanks?.length&&product.description&&<details><summary style={{cursor:"pointer",paddingBlock:14}}>Product details</summary><p>{product.description}</p></details>}{canBuy?<><div className="mk-options">{product.options.map(o=><fieldset key={o.name}><legend>{o.name}</legend>{garmentChoices(product,o.name,o.values,selected).map(v=><button key={v} aria-pressed={selected[o.name]===v} onClick={()=>{setSelected(current=>selectGarmentOption(product,current,o.name,v));setMessage('')}}>{v}</button>)}</fieldset>)}</div>{option}{baseUrl&&!player&&<p className="mk-preview-note">{signedIn?'No player graphic is assigned to your account yet.':'Players: sign in to preview your assigned name and number on the back for +$5.'}</p>}{back&&!personalReady&&<p className="mk-preview-note" role="status">Select My back to load your preview before adding personalization.</p>}<label>Quantity <input type="number" min="1" max="100" value={quantity} onChange={e=>setQuantity(Math.min(100,Math.max(1,Number(e.target.value)||1)))}/></label><button className="mk-button mk-add" disabled={!variant?.available||(!!back&&!personalReady)} onClick={add}>{!variant?'CHOOSE YOUR OPTIONS':variant.available?(back&&!personalReady?'LOAD PLAYER PREVIEW':('ADD TO CART · '+money(backUnitPrice(variant.price,back)*quantity))):'UNAVAILABLE'}</button><p role="status">{message}</p></>:<p>Ordering is currently unavailable.</p>}</div></div></div>
}
type ClubProps = {
  campaign: Campaign & {storefront_sections?: StoreLayout}
  club?: 'volleyball' | 'flag-football'
  designerPromo?: ReactNode
  style?: StoreStyle
  images?: Record<string,string>
  preview?: boolean
  productRef?: Ref<(item:StoreProduct)=>void>
}

// The studio uses the real club shelves, but never mounts the cart hook or
// invokes its storage, order events or checkout flow.
export default function Volleyball(props:ClubProps) {
  return props.preview ? <ClubCollection {...props}/> : <ShoppingCollection {...props}/>
}

function ShoppingCollection(props:ClubProps) {
  const cart = useCampaignCart(props.campaign)
  return <ClubCollection {...props} cart={cart}/>
}

function ClubCollection({campaign, club='volleyball', designerPromo, style, images={}, cart, productRef}:
  ClubProps & {cart?:ReturnType<typeof useCampaignCart>}) {
  const [open,setOpen]=useState(false)
  useEffect(()=>{
    if(cart&&window.location?.hash==='#return-to-cart'){
      setOpen(true)
      history.replaceState(history.state,'',location.pathname+location.search)
    }
  },[!!cart])
  const [selected,setSelected]=useState<StoreProduct|null>(null)
  useImperativeHandle(productRef,()=>setSelected,[])
  const groups=storeGroups(campaign.products,campaign.storefront_sections?.sections)
  const jumps=!!groups.length && style?.showFilters!==false
  const sport=club==='volleyball'?'VOLLEYBALL':'FLAG FOOTBALL'
  const title=style?.collectionTitle??'THE SHARK'
  const accent=style?.collectionAccent??'TANK.'
  const note=style?.collectionNote??('Gear for the '+(club==='volleyball'?'court':'field')+', the stands, and everywhere in between.')
  const label=style?.collectionLabel??('THE '+sport+' COLLECTION')
  const tiles = new Map(style?.tiles.map(tile=>[tile.id,tile]))
  const productGrid=(items:StoreProduct[])=><div className="mk-product-grid">{items.map((p,index)=>{
    const tile=tiles.get(p.id)
    const cover=tile && images[tile.image]
    const view=()=>{if(cart)setSelected(p)}
    return <article key={p.id}>
      <button className="mk-product-art" onClick={view} aria-disabled={!cart} aria-label={(style?.cardAction||'View')+' '+p.title}>
        {cover ? <img src={cover} alt={tile.alt||p.title} className="mk-custom-cover" loading="lazy"/> :
          <FloatingProductImage image={p.images[0]} title={p.title}/>}
        {style?.showNumbers&&<span className="mk-item-number">{String(index+1).padStart(2,'0')}</span>}
        <span aria-hidden="true">{style?.cardAction||'VIEW DETAILS'} ↗</span>
      </button>
      <div className="mk-product-meta">
        {p.vendor&&<span className="mk-product-brand">{p.vendor}</span>}
        <button onClick={view} aria-disabled={!cart}>{p.title}</button>
        <strong><SalePrice product={p}/></strong>
        {style&&style.cardAction!=='VIEW DETAILS'&&<button className="mk-item-action" onClick={view} aria-disabled={!cart}>
          {style.cardAction} ↗
        </button>}
      </div>
    </article>
  })}</div>
  return <section className="mk-products" id="volleyball" data-block="collection">
    <div className="mk-products-head">
      <div className="mk-collection-title">
        <Image src={'/brand/manakoa/'+club+'-clear.png'} width={444} height={club==='volleyball'?438:365} sizes="(max-width: 640px) 64px, 112px" alt={'Manakoa '+(club==='volleyball'?'Volleyball':'Flag Football')+' logo'}/>
        <div>
          {label&&<p className="mk-label">{label}</p>}
          <h2>{title}{accent&&<> <em>{accent}</em></>}</h2>
          {note&&<p>{note}</p>}
        </div>
      </div>
      {cart&&<button type="button" className="mk-cart" onClick={()=>setOpen(true)} aria-haspopup="dialog" aria-expanded={open} aria-label={'Open cart, '+cart.count+(cart.count===1?' item':' items')}>
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 3h3l2.8 12.2a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L22 7H6"/><circle cx="9" cy="20" r="1.2"/><circle cx="18" cy="20" r="1.2"/></svg>
        Cart <span aria-live="polite">{cart.count}</span>
      </button>}
    </div>
    {designerPromo}
    {jumps&&<nav className="mk-jump" id="shop-sections" aria-label="Shop by section">
      {groups.map(group=><a href={'#section-'+group.id} key={group.id}>{group.title}<span aria-hidden="true">↓</span></a>)}
    </nav>}
    {cart&&<ClubRail products={campaign.products} club={club} select={setSelected}/>}
    {groups.length?groups.map(group=><section className="mk-shelf" key={group.id} id={'section-'+group.id}
      aria-labelledby={'heading-'+group.id} tabIndex={-1}>
      <header><h3 id={'heading-'+group.id}>{group.title}</h3>{jumps&&<a href="#shop-sections">All sections ↑</a>}</header>
      {productGrid(group.items)}
    </section>):productGrid(campaign.products)}
    {cart&&selected&&<Detail key={selected.id} product={selected} campaign={campaign} club={club} onClose={()=>setSelected(null)} onAdd={cart.add}/>}
    {cart&&<CartDrawer campaign={campaign} cart={cart} open={open} onClose={()=>setOpen(false)}/>}
  </section>
}
