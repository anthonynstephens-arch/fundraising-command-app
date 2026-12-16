'use client'

import Image from 'next/image'
import { useState, type CSSProperties, type MouseEvent } from 'react'
import { defaultStyle, typographyVariables, themeColors, type StoreStyle, type Banner } from '@/lib/store-style/model'
import { useDialogAccessibility } from '@/components/public/useDialogAccessibility'
import { storeGroups, type StoreLayout } from '@/lib/public/store-sections'
import type { StoreProduct } from '@/lib/public/storefront'
import { type Campaign, useCampaignCart, CartDrawer, findVariant, selectedColorImage, garmentChoices, selectGarmentOption, campaignIsOpen, money } from './BaseStorefront'

const collection = [
  { key: 'polo', name: 'The signature polo', category: 'Apparel', color: 'Navy', description: 'A clean, professional staple. The navy polo pairs a classic silhouette with the MACAC mark at the chest.' },
  { key: 'quarter-zip', name: 'The everyday quarter-zip', category: 'Apparel', color: 'White', description: 'A fresh layer for the office, the conference, and everywhere in between. Finished with the MACAC mark in navy.' },
  { key: 'crewneck', name: 'The community crewneck', category: 'Apparel', color: 'Heather gray', description: 'An easygoing essential with a bold MACAC graphic. A little more comfort, with the same sense of community.' },
  { key: 'cap', name: 'The classic cap', category: 'Accessories', color: 'Navy', description: 'The finishing touch. A navy cap with the MACAC mark in crisp white.' },
  { key: 'bottle', name: 'The daily bottle', category: 'Drinkware', color: 'Navy', description: 'Bring MACAC along for the day. A navy insulated bottle with a carry handle and a clean white mark.' },
]
type Item = typeof collection[number] & { product?: StoreProduct }
const imageFor = (item: Item) => item.product?.images[0]?.url || `/brand/macac/${item.key}.webp`
const draft: Campaign = { id:'macac-preview', slug:'macac', name:'MACAC', description:null, status:'draft', starts_at:null, ends_at:null, storefront_eyebrow:null, storefront_supporting_text:null, storefront_header_message:null, goalAmount:0, organization_id:'', organization:{name:'MACAC',slug:'macac',logoUrl:null}, stats:{netRaised:0,progress:0},products:[],shopifyConnected:false }

function ProductDetails({ item, campaign, onClose, onAdd }: { item: Item; campaign: Campaign; onClose: () => void; onAdd: ReturnType<typeof useCampaignCart>['add'] }) {
  const ref = useDialogAccessibility<HTMLDivElement>(true, onClose)
  const product = item.product
  const [selected, setSelected] = useState<Record<string,string>>(() => Object.fromEntries((product?.options || []).filter(o=>o.values.length===1).map(o=>[o.name,o.values[0]])))
  const [quantity, setQuantity] = useState(1)
  const [message,setMessage] = useState('')
  const variant = product ? findVariant(product,selected) : null
  const canBuy = !!product && campaign.shopifyConnected && campaignIsOpen(campaign)
  function add() {
    if (!product || !variant?.available || !canBuy) return
    onAdd({ productId:product.id,variantId:variant.id,productTitle:product.title,variantTitle:variant.title,image:variant.image?.url||imageFor(item),quantity,price:variant.price,campaignId:campaign.id,organizationId:campaign.organization_id })
    setMessage('Added to your cart.')
  }
  return <div className="macac-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div ref={ref} className="macac-detail" role="dialog" aria-modal="true" aria-labelledby="macac-product-title">
    <button className="macac-close" onClick={onClose} aria-label="Close product details">×</button>
    <div className="macac-detail-image"><Image src={variant?.image?.url||(product&&selectedColorImage(product,selected)?.url)||imageFor(item)} alt={item.name} fill sizes="(max-width: 700px) 100vw, 50vw" unoptimized /></div>
    <div className="macac-detail-copy"><p className="macac-label">MACAC / {item.category}</p><h2 id="macac-product-title">{product?.title||item.name}</h2><p>{product?.description||item.description}</p><p className="macac-color">{item.color}</p>
      {product && <strong className="macac-price">{variant?money(variant.price):`From ${money(product.minPrice)}`}</strong>}
      {canBuy ? <><div className="macac-options">{product!.options.map(option=><fieldset key={option.name}><legend>{option.name}</legend>{garmentChoices(product!,option.name,option.values,selected).map(value=><button key={value} aria-pressed={selected[option.name]===value} onClick={()=>{setSelected(current=>selectGarmentOption(product!,current,option.name,value));setMessage('')}}>{value}</button>)}</fieldset>)}</div><label className="macac-quantity">Quantity <input type="number" min="1" max="100" value={quantity} onChange={e=>setQuantity(Math.min(100,Math.max(1,Number(e.target.value)||1)))}/></label><button className="macac-cta" disabled={!variant?.available} onClick={add}>{!variant?'Choose your options':variant.available?'Add to cart':'Selection unavailable'}</button><p role="status">{message}</p></> : <div className="macac-availability"><strong>{product?'Ordering is currently unavailable':'Coming soon'}</strong><p>{product?'Please check back for ordering availability.':'Pricing and available options will be announced when the collection opens.'}</p></div>}
    </div></div></div>
}

type Props = {
  campaign?: (Campaign & {storefront_sections?: StoreLayout}) | null
  style?: StoreStyle
  images?: Record<string, string>
  preview?: boolean
  showDesigner?: boolean
}

// The editor renders the same sections as the storefront. Never open its cart
// or read/write the merchant's shopping session while adjusting a design.
export function MacacStorefront(props: Props) {
  return props.preview ? <StoreView {...props}/> : <ShoppingView {...props}/>
}

function ShoppingView(props: Props) {
  const cart = useCampaignCart(props.campaign || draft)
  return <StoreView {...props} cart={cart}/>
}

function previewClick(event: MouseEvent<HTMLDivElement>) {
  const link = (event.target as Element).closest('a')
  if (!link) return
  event.preventDefault()
  const href = link.getAttribute('href')
  if (href?.startsWith('#')) link.ownerDocument.getElementById(href.slice(1))?.scrollIntoView({block:'start'})
}

const itemId = (item: Item) => item.product?.id || item.key

function StoreView({campaign, style = defaultStyle, images = {}, preview = false, showDesigner = false, cart}: Props & {cart?: ReturnType<typeof useCampaignCart>}) {
  const active = campaign || draft
  const [cartOpen,setCartOpen] = useState(false)
  const [filter,setFilter] = useState('All pieces')
  const [selected,setSelected] = useState<Item|null>(null)
  const items: Item[] = campaign?.products.length ? campaign.products.map(product=>{
    const title=product.title.toLowerCase()
    const base=collection.find(i=>i.key==='quarter-zip'?/quarter|1\/4|zip/.test(title):i.key==='crewneck'?/crew|sweatshirt/.test(title):i.key==='cap'?/cap|hat/.test(title):i.key==='bottle'?/bottle|tumbler/.test(title):/polo/.test(title))
    return {...(base||{key:product.handle,name:product.title,category:'Apparel',color:'',description:product.description}),product}
  }) : collection
  const filters = ['All pieces', ...new Set(items.map(item=>item.category))]
  const currentFilter = style.showFilters && filters.includes(filter) ? filter : 'All pieces'
  const visible = items.filter(item=>currentFilter==='All pieces'||item.category===currentFilter)
  const sections=storeGroups(
    visible.flatMap(item=>item.product?[{id:item.product.id,item}]:[]),
    campaign?.storefront_sections?.sections
  )
  const colors = themeColors(style)
  const variables = {
    ...typographyVariables(style),
    '--navy': colors.primary, '--ink': colors.ink, '--blue': colors.accent, '--paper': colors.background,
    '--muted': colors.muted, '--deep': colors.deep, '--logo-width': style.logoWidth+'px',
    '--desktop-focus': style.heroX+'% '+style.heroY+'%', '--mobile-focus': style.mobileX+'% '+style.mobileY+'%',
    '--shade': style.shade/100, '--columns': style.columns,
  } as CSSProperties
  const blocks = style.order.filter(id=>id==='collection'||!style.hidden.includes(id))
  const hasStory = blocks.includes('story')
  const logo = images[style.logo]
  const hero = images[style.heroImage]
  const mobile = images[style.heroMobile]
  const story = images[style.storyImage]
  const featured = items.find(i=>itemId(i)===style.featureProduct || (style.featureProduct==='bottle'&&i.key==='bottle'))
  const featurePhoto = images[style.featureImage]
  const featureItem = featured || items[0]
  const featureCaption = !featured && style.featureProduct && style.featureCta ? defaultStyle.heroCta : style.featureCta
  const navImage = <>
    <Image src={logo||'/brand/macac/logo-white.png'} alt={style.logoAlt||'MACAC'} width={240} height={77} unoptimized={!!logo}/>
    {style.wordmark&&<span>{style.wordmark}</span>}
  </>

  function action(label:string, target:Banner['target'], light=true) {
    if (!label) return null
    let href = '#macac-collection'
    if(target==='story' && hasStory) href='#macac-story'
    else if(target==='login') href='/stores/macac/login'
    else if(target==='designer' && showDesigner) href='/customize/macac'
    else if(target!=='collection') label=defaultStyle.heroCta
    return <a className={'macac-cta'+(light?' macac-cta-light':'')} href={preview&&!href.startsWith('#')?undefined:href}>
      {label} <span aria-hidden="true">↗</span>
    </a>
  }

  function renderGrid(rows:Item[]) {
    return <div className="macac-grid">{rows.map((item,index)=>{
      const key = itemId(item)
      const tile = style.tiles.find(tile=>tile.id===key)
      const photo = tile && images[tile.image]
      const title = item.product?.title || item.name
      const open = () => {if (!preview) setSelected(item)}
      return <article className="macac-card" key={key}>
        <button className="macac-card-photo" data-cover={!!photo} onClick={open} aria-disabled={preview} aria-label={'View '+title}>
          <Image src={photo||imageFor(item)} alt={photo&&tile?.alt||title} fill sizes="(max-width: 400px) 100vw, (max-width: 1000px) 50vw, 33vw" unoptimized={!!item.product||!!photo}/>
          {style.showNumbers&&<span className="macac-card-index">{(index+1).toString().padStart(2,'0')}</span>}
          {style.cardAction&&<span className="macac-card-action">{style.cardAction} <span aria-hidden="true">↗</span></span>}
        </button>
        <div className="macac-card-meta">
          <div><small>{item.category} / {item.color||'MACAC'}</small><button onClick={open} aria-disabled={preview}>{title}</button></div>
          <span>{item.product?(item.product.minPrice!==item.product.maxPrice?'From ':'')+money(item.product.minPrice):'Coming soon'}</span>
        </div>
      </article>
    })}</div>
  }

  function block(id:string) {
    if (id==='hero') {
      const caption = hero && style.heroCaption===defaultStyle.heroCaption ? '' : style.heroCaption
      const credit = hero && style.heroCredit===defaultStyle.heroCredit ? '' : style.heroCredit
      const hideOnMobile = !!mobile && caption===defaultStyle.heroCaption && credit===defaultStyle.heroCredit
      return <section key={id} data-block={id} className="macac-hero macac-bridge-hero" data-layout={style.heroLayout} data-size={style.heroSize} aria-labelledby="macac-title">
        <div className="macac-bridge-backdrop" data-bridge={!hero}>
          <picture>
            {mobile&&<source media="(max-width: 740px)" srcSet={mobile}/>}
            <Image src={hero||'/brand/macac/mackinac-bridge.jpg'}
              alt={(hero||mobile)&&style.heroAlt===defaultStyle.heroAlt?'':style.heroAlt}
              fill priority={!mobile} loading={mobile?'eager':undefined} sizes="100vw" unoptimized={!!hero}/>
          </picture>
        </div>
        <div className="macac-hero-copy">
          {style.heroLabel&&<p className="macac-label">{style.heroLabel}</p>}
          <h1 id="macac-title" className={style.heroTitle||style.heroAccent?undefined:'macac-visually-hidden'}>{style.heroTitle||(!style.heroAccent?'MACAC':'')}{style.heroAccent&&<><br/><em>{style.heroAccent}</em></>}</h1>
          {style.heroText&&<p className="macac-lead">{style.heroText}</p>}
          {action(style.heroCta,style.heroTarget)}
          {(style.heroNote||style.heroSubnote)&&<div className="macac-hero-note">
            {style.heroNote&&<span>{style.heroNote}</span>}{style.heroSubnote&&<span>{style.heroSubnote}</span>}
          </div>}
        </div>
        {(caption||credit)&&<div className="macac-bridge-caption" data-hide-mobile={hideOnMobile}>
          {caption&&<span>{caption}</span>}{credit&&<span>{credit}</span>}
        </div>}
      </section>
    }
    if (id==='story') return <section key={id} data-block={id} className="macac-intro" id="macac-story" data-picture={!!story}>
      {style.storyLabel&&<p className="macac-label">{style.storyLabel}</p>}
      <h2>{style.storyTitle}{style.storyAccent&&<><br/><span>{style.storyAccent}</span></>}</h2>
      {style.storyText&&<p className="macac-story-text">{style.storyText}</p>}
      {story&&<div className="macac-story-photo"><img src={story} alt={style.storyAlt} loading="lazy"/></div>}
    </section>
    if (id==='collection') return <section key={id} data-block={id} className="macac-collection" id="macac-collection" data-ratio={style.ratio}>
      <div className="macac-section-head">
        <div>{style.collectionLabel&&<p className="macac-label">{style.collectionLabel}</p>}<h2>{style.collectionTitle}</h2></div>
        {style.collectionNote&&<span>{items.length.toString().padStart(2,'0')} {style.collectionNote}</span>}
      </div>
      {(style.showFilters||showDesigner)&&<div className="macac-filters" aria-label="Filter collection">
        {style.showFilters&&filters.map(name=><button key={name} aria-pressed={currentFilter===name} onClick={()=>setFilter(name)}>{name}</button>)}
        {showDesigner&&<a className="macac-design-link" href={preview?undefined:'/customize/macac'}>{style.designerLabel} <span aria-hidden="true">↗</span></a>}
      </div>}
      {sections.length ? <>
        <nav className="macac-section-nav" aria-label="Shop by section">
          {sections.map(section=><a key={section.id} href={'#macac-group-'+section.id}>{section.title}</a>)}
        </nav>
        {sections.map(section=><section className="macac-group" key={section.id} id={'macac-group-'+section.id} aria-labelledby={'macac-heading-'+section.id} tabIndex={-1}>
          <h3 id={'macac-heading-'+section.id}>{section.title}</h3>
          {renderGrid(section.items.map(row=>row.item))}
        </section>)}
      </> : renderGrid(visible)}
    </section>
    if (id==='feature') {
      if (!featurePhoto && !featured && style.featureProduct==='bottle') return null
      const image = featurePhoto || imageFor(featureItem)
      const alt = style.featureAlt===defaultStyle.featureAlt && (featurePhoto || featureItem.key!=='bottle')
        ? featurePhoto ? '' : featureItem.product?.title || featureItem.name
        : style.featureAlt
      return <section key={id} data-block={id} className="macac-feature" data-side={style.featureSide}>
        <div className="macac-feature-image" data-custom={!!featurePhoto}><Image src={image} alt={alt} fill sizes="(max-width: 700px) 100vw, 50vw" unoptimized={!!featurePhoto||!!featureItem.product}/></div>
        <div className="macac-feature-copy">
          {style.featureLabel&&<p className="macac-label">{style.featureLabel}</p>}
          <h2>{style.featureTitle}{style.featureAccent&&<><br/><em>{style.featureAccent}</em></>}</h2>
          {style.featureText&&<p>{style.featureText}</p>}
          {featureCaption&&(featured ?
            <button className="macac-cta macac-cta-light" aria-disabled={preview} onClick={()=>{if (!preview) setSelected(featured)}}>
              {featureCaption} <span aria-hidden="true">↗</span>
            </button> : action(featureCaption,'collection'))}
        </div>
      </section>
    }
    const banner=style.banners.find(b=>b.id===id)
    if (!banner) return null
    const photo=images[banner.image]
    return <section key={id} data-block={id} className="macac-banner" data-layout={photo?banner.layout:'text'}>
      {photo&&<div className="macac-banner-photo">
        <img src={photo} alt={banner.alt} style={{objectPosition:banner.focusX+'% '+banner.focusY+'%'}} loading="lazy"/>
      </div>}
      <div className="macac-banner-copy">
        {banner.caption&&<p className="macac-label">{banner.caption}</p>}
        <h2>{banner.title}</h2>
        {banner.text&&<p>{banner.text}</p>}
        {action(banner.cta,banner.target,banner.layout==='full'&&!!photo)}
      </div>
    </section>
  }

  const loginHref = preview ? undefined : '/stores/macac/login'
  const showBridgeCredit = blocks.includes('hero') && !hero
  return <div className="macac-store" id="macac-top" style={variables}
    data-font={style.font} data-corners={style.corners} data-spacing={style.spacing}
    onClickCapture={preview?previewClick:undefined}>
    <a className="macac-skip" href="#macac-collection">Skip to collection</a>
    <div data-block="header">
      {style.announcement&&<div className="macac-announcement">{style.announcement}</div>}
      <header className="macac-header">
        <a href={preview?'#macac-top':'/stores/macac'} className="macac-wordmark" aria-label="MACAC store home">{navImage}</a>
        <nav aria-label="Store navigation">
          <a href="#macac-collection">{style.navCollection}</a>
          {hasStory&&style.navStory&&<a href="#macac-story">{style.navStory}</a>}
          {showDesigner&&<a href={preview?undefined:'/customize/macac'}>{style.designerLabel}</a>}
        </nav>
        <a className="macac-member-login" href={loginHref}>{style.loginLabel}</a>
        <button className="macac-bag" aria-disabled={preview} onClick={()=>{if (cart) setCartOpen(true)}}>
          Cart <span>{(cart?.count||0).toString().padStart(2,'0')}</span>
        </button>
      </header>
    </div>
    <main>
      {!blocks.includes('hero')&&<h1 className="macac-visually-hidden">{style.wordmark||'MACAC'}</h1>}
      {blocks.map(block)}
    </main>
    <footer data-block="footer" className="macac-footer">
      <div>
        <a className="macac-wordmark" href="#macac-top">{navImage}</a>
        {style.footerText&&<p>{style.footerText}</p>}
      </div>
      <div>
        <a href={loginHref}>{style.loginLabel}</a>
        <a href="#macac-collection">{style.heroCta&&style.heroTarget==='collection'?style.heroCta:style.navCollection}</a>
        <a href={preview?undefined:'mailto:'+style.supportEmail}>{style.supportLabel}</a>
      </div>
      <div className="macac-footer-bottom">
        <span>Produced by Detroit Decal & Apparel</span>
        <a href={preview?undefined:'/apply'}>Start your own Fundraiser ↗</a>
        {showBridgeCredit&&<span className="macac-photo-credit">
          Bridge photo: <a href={preview?undefined:'https://commons.wikimedia.org/wiki/File:Drone_at_Mackinac_bridge_-_Flickr_-_Nick_damico.jpg'}>Nick Damico</a> / <a href={preview?undefined:'https://creativecommons.org/licenses/by/2.0/'}>CC BY 2.0</a> · displayed with crop &amp; color overlay
        </span>}
        <a href="#macac-top">Back to top ↑</a>
      </div>
    </footer>
    {cart&&selected&&<ProductDetails key={itemId(selected)} item={selected} campaign={active} onClose={()=>setSelected(null)} onAdd={cart.add}/>}
    {cart&&<CartDrawer campaign={active} cart={cart} open={cartOpen} onClose={()=>setCartOpen(false)}/>}
  </div>
}
