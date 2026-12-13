'use client'
import Image from 'next/image'
import { storeGroups, type StoreLayout } from '@/lib/public/store-sections'
import ProductGallery from './ProductGallery'
import { useEffect, useState, type ReactNode } from 'react'
import type { StoreProduct } from '@/lib/public/storefront'
import { type Campaign, useCampaignCart, CartDrawer, findVariant, selectedColorImage, garmentChoices, selectGarmentOption, campaignIsOpen, money } from '@/components/storefront/BaseStorefront'
import { FloatingProductImage } from '@/components/storefront/FloatingProductImage'
import { useDialogAccessibility } from '@/components/public/useDialogAccessibility'

function Detail({product,campaign,onClose,onAdd,club}:{product:StoreProduct;campaign:Campaign;onClose:()=>void;onAdd:ReturnType<typeof useCampaignCart>['add'];club:'volleyball'|'flag-football'}) {
  const ref=useDialogAccessibility<HTMLDivElement>(true,onClose)
  const [selected,setSelected]=useState<Record<string,string>>(()=>Object.fromEntries(product.options.filter(o=>o.values.length===1).map(o=>[o.name,o.values[0]])))
  const [quantity,setQuantity]=useState(1)
  const [message,setMessage]=useState('')
  const variant=findVariant(product,selected)
  const fitCover=selected.Fit && !selected.Color
    ? product.variants.find(v=>v.available && (v.image?.replacesFront || v.image?.views) &&
      v.selectedOptions.some(o=>o.name==='Fit' && o.value===selected.Fit))?.image : undefined
  const preview=variant?.image||selectedColorImage(product,selected)||fitCover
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
  function add(){if(!variant?.available||!canBuy)return;onAdd({productId:product.id,variantId:variant.id,productTitle:product.title,variantTitle:variant.title,image:variant.image?.url||product.images[0]?.url||'',quantity,price:variant.price,campaignId:campaign.id,organizationId:campaign.organization_id});setMessage('Added to your cart.')}
  return <div className="mk-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div className="mk-detail" ref={ref} role="dialog" aria-modal="true" aria-labelledby="mk-product-title"><button className="mk-close" onClick={onClose} aria-label="Close">×</button><ProductGallery key={preview?.url} images={product.images} variantImage={preview} title={product.title} /><div className="mk-detail-copy"><p className="mk-label">MANAKOA {club==='volleyball'?'VOLLEYBALL':'FLAG FOOTBALL'}</p><h2 id="mk-product-title">{product.title}</h2><strong>{variant?money(variant.price):`From ${money(product.minPrice)}`}</strong><p>{product.description}</p>{canBuy?<><div className="mk-options">{product.options.map(o=><fieldset key={o.name}><legend>{o.name}</legend>{garmentChoices(product,o.name,o.values,selected).map(v=><button key={v} aria-pressed={selected[o.name]===v} onClick={()=>{setSelected(current=>selectGarmentOption(product,current,o.name,v));setMessage('')}}>{v}</button>)}</fieldset>)}</div><label>Quantity <input type="number" min="1" max="100" value={quantity} onChange={e=>setQuantity(Math.min(100,Math.max(1,Number(e.target.value)||1)))}/></label><button className="mk-button mk-add" disabled={!variant?.available} onClick={add}>{!variant?'CHOOSE YOUR OPTIONS':variant.available?'ADD TO CART':'UNAVAILABLE'}</button><p role="status">{message}</p></>:<p>Ordering is currently unavailable.</p>}</div></div></div>
}
export default function Volleyball({campaign,club='volleyball',designerPromo}:{campaign:Campaign & {storefront_sections?:StoreLayout};club?:'volleyball'|'flag-football';designerPromo?:ReactNode}){
 const cart=useCampaignCart(campaign);const [open,setOpen]=useState(false);const [selected,setSelected]=useState<StoreProduct|null>(null)
 const groups=storeGroups(campaign.products,campaign.storefront_sections?.sections)
 const productGrid=(items:StoreProduct[])=><div className="mk-product-grid">{items.map(p=><article key={p.id}><button className="mk-product-art" onClick={()=>setSelected(p)} aria-label={`View ${p.title}`}><FloatingProductImage image={p.images[0]} title={p.title}/><span>VIEW DETAILS ↗</span></button><div className="mk-product-meta">{p.vendor && <span className="mk-product-brand">{p.vendor}</span>}<button onClick={()=>setSelected(p)}>{p.title}</button><strong>{p.minPrice!==p.maxPrice?'From ':''}{money(p.minPrice)}</strong></div></article>)}</div>
 return <section className="mk-products" id="volleyball"><div className="mk-products-head"><div className="mk-collection-title"><Image src="/brand/manakoa/shark-mascot.webp" width={1337} height={1176} sizes="(max-width: 700px) 64px, 100px" alt="" /><div><p className="mk-label">THE {club==='volleyball'?'VOLLEYBALL':'FLAG FOOTBALL'} COLLECTION</p><h2>THE SHARK <em>TANK.</em></h2><p>Gear for the {club==='volleyball'?'court':'field'}, the stands, and everywhere in between.</p></div></div><button className="mk-cart" onClick={()=>setOpen(true)}>CART ({cart.count}) ↗</button></div>
  {!!groups.length&&<nav className="mk-jump" id="shop-sections" aria-label="Shop by section">
    {groups.map(group=><a href={'#section-'+group.id} key={group.id}>{group.title}<span aria-hidden="true">↓</span></a>)}
  </nav>}
  {designerPromo}
  {groups.length?groups.map(group=><section className="mk-shelf" key={group.id} id={'section-'+group.id}
    aria-labelledby={'heading-'+group.id} tabIndex={-1}>
    <header><h3 id={'heading-'+group.id}>{group.title}</h3><a href="#shop-sections">All sections ↑</a></header>
    {productGrid(group.items)}
  </section>):productGrid(campaign.products)}
  {selected&&<Detail key={selected.id} product={selected} campaign={campaign} club={club} onClose={()=>setSelected(null)} onAdd={cart.add}/>}<CartDrawer campaign={campaign} cart={cart} open={open} onClose={()=>setOpen(false)}/></section>
}
