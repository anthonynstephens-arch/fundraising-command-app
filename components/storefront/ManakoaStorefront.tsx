'use client'

import Image from 'next/image'
import {Fragment, useRef, type CSSProperties, type MouseEvent} from 'react'
import PlayerBar from './PlayerBar'
import Volleyball from '@/app/stores/play-manakoa/Volleyball'
import DesignerPromo from '@/app/stores/play-manakoa/DesignerPromo'
import {originalStyle, pageLabel, storePath, themeColors, typographyVariables,
  type Banner, type ClubAvailability, type StoreStyle} from '@/lib/store-style/model'
import type {StoreProduct} from '@/lib/public/storefront'
import type {StoreLayout} from '@/lib/public/store-sections'
import type {Campaign} from './BaseStorefront'

type Props = {
  page: 'home' | keyof ClubAvailability
  campaign?: (Campaign & {storefront_sections?:StoreLayout}) | null
  clubs?: ClubAvailability
  style: StoreStyle
  images: Record<string,string>
  showDesigner?: boolean
  preview?: boolean
}

const brand='/brand/manakoa/'
const homeUrl=storePath('home')
const clubPages=['volleyball','flag-football'] as const
const mascot=brand+'shark-mascot.webp'

// Allow section jumps within the preview frame. All outward navigation,
// including the club switcher, is disabled while editing.
function inspectLink(event:MouseEvent<HTMLDivElement>) {
  const link=(event.target as Element).closest('a')
  if(!link)return
  event.preventDefault()
  const href=link.getAttribute('href')
  if(href?.startsWith('#'))link.ownerDocument.getElementById(href.slice(1))?.scrollIntoView({block:'start'})
}

function ValuesStrip({text}:{text:string}) {
  const words=Array.from(new Set(text.split('◆').map(word=>word.trim()).filter(Boolean)))
  return <div className="mk-ticker mk-values" aria-hidden="true">
    <style>{`
      .mk-ticker.mk-values {padding-inline:0}
      .mk-values-track {display:flex;width:max-content}
      .mk-values-track span {display:flex;align-items:center}
      .mk-values-track b {margin:0 30px}
      @media(prefers-reduced-motion:no-preference){
        .mk-values-track {animation:mk-values-scroll 22s linear infinite}
        .mk-values:hover .mk-values-track {animation-play-state:paused}
        @keyframes mk-values-scroll {to{transform:translateX(-12.5%)}}
      }
      @media(prefers-reduced-motion:reduce){
        .mk-values-track {width:100%;justify-content:center}
        .mk-values-track span:not(:first-child),.mk-values-track b:last-child {display:none}
        .mk-values-track span {font-size:clamp(8px,2.3vw,13px);letter-spacing:.06em}
        .mk-values-track b {margin:0 1vw}
      }
    `}</style>
    <div className="mk-values-track">
      {/* Eight identical groups. Move exactly one group per loop. */}
      {Array.from({length:8},(_,i)=><span key={i}>{words.map(word=>
        <Fragment key={word}>{word}<b>◆</b></Fragment>
      )}</span>)}
    </div>
  </div>
}

function ClubLinks({style:s,images,clubs,preview}:Pick<Props,'style'|'images'|'clubs'|'preview'>) {
  return <nav id="clubs" data-block="collection" className="mk-shops" aria-label="Shop by club">
    <style>{`
      .mk-styled .mk-hero[data-shop=true] .mk-hero-inner {padding-block:clamp(40px,5vw,84px)}
      .mk-styled .mk-hero[data-shop=true][data-size=tall] {min-height:0}
      .mk-shops {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5%;width:min(48vw,680px);margin-top:36px;scroll-margin-top:150px}
      [data-layout=center] .mk-shops {margin-inline:auto}
      .mk-shops a {display:grid;justify-items:center;align-content:end;gap:16px;position:relative}
      .mk-shops a:focus-visible {outline:3px solid white;outline-offset:6px}
      .mk-shops img {width:100%;height:clamp(126px,13vw,200px);object-fit:contain;filter:drop-shadow(0 10px 8px #0008) drop-shadow(0 0 13px #ad96dc45)}
      .mk-shops a:nth-of-type(2) img {width:96%;object-fit:contain}
      .mk-shops span {display:flex;justify-content:center;align-items:center;gap:.65em;width:100%;min-height:48px;padding:9px 4px;text-align:center;background:var(--mk-accent);color:var(--mk-primary);font:900 clamp(11px,1.02vw,16px)/1.2 var(--mk-sport);letter-spacing:.035em}
      .mk-shops svg {flex:none;width:1em;height:1em}
      .mk-shops a:is(:hover,:focus-visible) span {background:white;color:#101014}
      @media(prefers-reduced-motion:no-preference){
        .mk-shops img {animation:mk-bob 4.6s ease-in-out infinite;transition:scale .25s}
        .mk-shops a:nth-of-type(2) img {animation-delay:-2.3s}
        .mk-shops a:is(:hover,:focus-visible) img {scale:1.06;animation-play-state:paused}
        @keyframes mk-bob {50%{transform:translateY(-9px)}}
      }
      @media(max-width:700px){
        .mk-styled .mk-hero[data-shop=true][data-layout] .mk-hero-inner {padding:46px 5% 50px;text-align:center}
        .mk-hero[data-shop=true] .mk-kicker {justify-content:center;line-height:1.5}
        .mk-hero[data-shop=true] .mk-kicker span,.mk-styled .mk-hero[data-shop=true] .mk-hero-photo[data-phone-photo=false],.mk-hero[data-shop=true] .mk-vertical {display:none}
        .mk-shops {width:100%;gap:4%}
        .mk-shops img {height:min(35vw,185px)}
        .mk-shops span {font-size:clamp(10px,2.7vw,15px);letter-spacing:0;gap:.35em}
      }
    `}</style>
    {clubPages.map((club,index)=>{
      const photo=images[index?s.footballImage:s.volleyballImage]
      const name=index?'FLAG FOOTBALL':'VOLLEYBALL'
      return <a key={club} href={preview?undefined:storePath(club)}>
        <Image src={photo||brand+club+'-clear.png'} alt="" width={444} height={index?365:438} priority unoptimized/>
        <span>{clubs?.[club]?'SHOP '+name:name+' · COMING SOON'} <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 13 13 3M3 3h10v10"/></svg></span>
      </a>
    })}
  </nav>
}

function ClubCards({style:s, images, clubs, preview}:Pick<Props,'style'|'images'|'clubs'|'preview'>) {
  return <section className="mk-clubs" id="clubs" data-block="collection">
    <div className="mk-heading">
      <div>
        {s.collectionLabel&&<p className="mk-label">{s.collectionLabel}</p>}
        <h2>{s.collectionTitle}{s.collectionAccent&&<><br/><em>{s.collectionAccent}</em></>}</h2>
      </div>
      {s.collectionNote&&<p>{s.collectionNote}</p>}
    </div>
    <div className="mk-grid">{clubPages.map((club,index)=>{
      const number='0'+(index+1)
      const title=index?s.footballTitle:s.volleyballTitle
      const description=index?s.footballText:s.volleyballText
      const caption=index?s.footballCaption:s.volleyballCaption
      const photo=images[index?s.footballImage:s.volleyballImage]
      const href=preview?undefined:storePath(club)
      const name=description||title||pageLabel(club)
      const ready=clubs?.[club]
      return <article className="mk-card" key={club}>
        <div className="mk-card-art">
          <span className="mk-card-number">{number} / MANAKOA</span>
          <a className="mk-club-logo" href={href} aria-label={'View '+name+' collection'}>
            <Image src={photo||brand+club+'-logo.png'} alt={name+' logo'} width={444} height={438} unoptimized={!!photo}/>
          </a>
        </div>
        <div className="mk-card-body">
          <p>PLAY MANAKOA / {number}</p><h3>{title}</h3>
          {description&&<span>{description}</span>}
          {caption&&<small>{caption}</small>}
          <a href={href} className={'mk-card-link'+(ready?'':' mk-soon')}>
            {ready?s.cardAction:'COLLECTION COMING SOON'} <span aria-hidden="true">↗</span>
          </a>
        </div>
      </article>
    })}</div>
  </section>
}

export function ManakoaStorefront({page,campaign,clubs,style:s,images,showDesigner=false,preview=false}:Props) {
  const home=page==='home'
  const original=originalStyle(page)
  const openProduct=useRef<((product:StoreProduct)=>void)|null>(null)
  const colors=themeColors(s)
  const variables={
    ...typographyVariables(s),
    '--mk-primary':colors.primary,'--mk-accent':colors.accent,'--mk-paper':colors.background,
    '--mk-muted':colors.muted,'--mk-deep':colors.deep,'--mk-logo':s.logoWidth+'px',
    '--mk-focus':s.heroX+'% '+s.heroY+'%','--mk-phone-focus':s.mobileX+'% '+s.mobileY+'%',
    '--mk-shade':s.shade/100,'--mk-columns':s.columns,
    '--mk-radius':s.corners==='sharp'?'0px':s.corners==='round'?'28px':'10px',
  } as CSSProperties
  const blocks=s.order.filter(id=>id==='collection'||!s.hidden.includes(id))
  const shopHero=home&&blocks.includes('hero')
  const logo=images[s.logo]
  const hero=images[s.heroImage]
  const phone=images[s.heroMobile]
  const story=images[s.storyImage]
  const collection=home?'#clubs':'#volleyball'
  const clubLink=home?'#clubs':homeUrl+'#clubs'
  const designer=showDesigner&&!home
  const promo=designer?<DesignerPromo slug={'manakoa-'+page} label={s.designerLabel} preview={preview}/>:null
  const spotlight=home?undefined:campaign?.products.find(p=>p.id===s.featureProduct)
  const featureImage=images[s.featureImage]||spotlight?.images[0]?.url
  const url=(value:string)=>preview&&!value.startsWith('#')?undefined:value

  function action(label:string,target:Banner['target'],arrow='↗') {
    if(!label)return null
    let href=collection
    if(target==='story'&&blocks.includes('story'))href='#mk-story'
    else if(target==='designer'&&designer)href='/customize/manakoa-'+page
    else if(target==='login')href='/portal'
    else if(target!=='collection')label=original.heroCta
    return <a className="mk-button" href={url(href)}>{label} <span aria-hidden="true">{arrow}</span></a>
  }

  function renderBlock(id:string) {
    if(id==='hero')return <div data-block="hero">
      <section className="mk-hero" data-shop={shopHero} data-layout={s.heroLayout} data-size={s.heroSize}
        data-native={s.heroLayout==='split'&&!hero&&s.heroTitle===original.heroTitle&&s.heroAccent===original.heroAccent&&s.headingTracking==='auto'&&s.accentTracking==='auto'&&s.headingFont==='default'&&s.accentFont==='default'}>
        <div className="mk-hero-inner">
          {s.heroLabel&&<div className="mk-kicker"><span/>{s.heroLabel}</div>}
          {(s.heroTitle||s.heroAccent)&&<h1>{s.heroTitle}{s.heroAccent&&<>{s.heroTitle&&<br/>}<em>{s.heroAccent}</em></>}</h1>}
          {shopHero?<ClubLinks style={s} images={images} clubs={clubs} preview={preview}/>:<>
          {s.heroText&&<p>{s.heroText}</p>}
          {action(s.heroCta,s.heroTarget,'↘')}
          {(s.heroNote||s.heroSubnote||s.heroCaption)&&<div className="mk-hero-bottom">
            <span>{s.heroNote}</span><span>{s.heroSubnote}</span><span>{s.heroCaption}</span>
          </div>}
          </>}
        </div>
        <picture className="mk-hero-photo" data-photo={!!hero} data-phone-photo={!!(phone||hero)}>
          {phone&&<source media="(max-width: 700px)" srcSet={phone}/>}
          <img src={hero||mascot} alt={s.heroAlt}/>
        </picture>
        {s.heroCredit&&<div className="mk-vertical">{s.heroCredit}</div>}
      </section>
      {home&&s.ticker&&s.ticker===original.ticker?<ValuesStrip text={s.ticker}/>:s.ticker&&<div className="mk-ticker" data-custom={s.ticker!==original.ticker} aria-hidden={s.ticker===original.ticker}>{s.ticker.split('◆').map((word,i)=>
        <Fragment key={i}>{i>0&&<b>◆</b>}{word.trim()}</Fragment>)}</div>}
    </div>

    if(id==='collection'){
      if(page==='home')return shopHero?null:<ClubCards style={s} images={images} clubs={clubs} preview={preview}/>
      if(campaign?.products.length)return <Volleyball campaign={campaign} club={page} style={s} images={images}
        preview={preview} designerPromo={promo} productRef={preview?undefined:openProduct}/>
      return <div data-block="collection" id="volleyball">{promo}
        <section className="mk-collection-empty">
          <p className="mk-label">{s.collectionLabel}</p><h1>COMING SOON.</h1>
          <p>Our {pageLabel(page)} collection is on its way. Check back soon for team spirit wear.</p>
          <a className="mk-button" href={url(clubLink)}>EXPLORE THE CLUBS ↗</a>
        </section>
      </div>
    }

    if(id==='story')return <section className="mk-story" data-block="story" id="mk-story" data-photo={!!story}>
      <div>
        {s.storyLabel&&<p className="mk-label">{s.storyLabel}</p>}
        {(s.storyTitle||s.storyAccent)&&<h2>{s.storyTitle}{s.storyAccent&&<>{s.storyTitle&&<br/>}<em>{s.storyAccent}</em></>}</h2>}
      </div>
      {s.storyText&&<p>{s.storyText}</p>}
      {story&&<img src={story} alt={s.storyAlt} loading="lazy"/>}
    </section>

    if(id==='feature')return <section className="mk-promotion mk-spotlight" data-block="feature" data-layout={featureImage?s.featureSide:'text'}>
      {featureImage&&<img src={featureImage} alt={s.featureAlt||spotlight?.title||''} loading="lazy"/>}
      <div>
        {s.featureLabel&&<p className="mk-label">{s.featureLabel}</p>}
        <h2>{s.featureTitle}{s.featureAccent&&<> <em>{s.featureAccent}</em></>}</h2>
        {s.featureText&&<p>{s.featureText}</p>}
        {s.featureCta&&(spotlight?
          <button className="mk-button" aria-disabled={preview} onClick={()=>openProduct.current?.(spotlight)}>{s.featureCta} ↗</button>:
          action(s.featureProduct?original.featureCta:s.featureCta,'collection'))}
      </div>
    </section>

    const banner=s.banners.find(b=>b.id===id)
    if(!banner)return null
    const image=images[banner.image]
    return <section className="mk-promotion" data-block={id} data-layout={image?banner.layout:'text'}>
      {image&&<img src={image} alt={banner.alt} loading="lazy" style={{objectPosition:banner.focusX+'% '+banner.focusY+'%'}}/>}
      <div>
        {banner.caption&&<p className="mk-label">{banner.caption}</p>}
        {banner.title&&<h2>{banner.title}</h2>}
        {banner.text&&<p>{banner.text}</p>}
        {action(banner.cta,banner.target)}
      </div>
    </section>
  }

  return <div id="mk-top" className="manakoa-store mk-styled" style={variables}
    data-palette={s.primary!==original.primary||s.accent!==original.accent||s.background!==original.background}
    data-corners={s.corners} data-spacing={s.spacing} data-ratio={s.ratio} data-columns={s.columns} data-font={s.font}
    onClickCapture={preview?inspectLink:undefined}>
    <div data-block="header">
      {s.announcement&&<div className="mk-topline">{!home?s.announcement:s.announcement.split('◆').map((part,i)=>
        <Fragment key={i}>{i>0&&<span>◆</span>}{part}</Fragment>)}</div>}
      <header className="mk-header" data-club={!home}>
        <a href={url(homeUrl)} aria-label="Play Manakoa team store home">
          <Image src={logo||brand+'logo.png'} width={220} height={79} alt={s.logoAlt} priority={!preview} unoptimized={!!logo}/>
        </a>
        <nav aria-label="Store navigation">
          {!home&&<a href={url(clubLink)}>{s.navCollection}</a>}
          {s.navStory&&<a href={url('https://playmanakoa.org')}>{s.navStory} ↗</a>}
        </nav>
      </header>
    </div>
    <main>{!home&&!preview&&campaign?<PlayerBar key={campaign.id} store={campaign.id}>{blocks.map(id=><Fragment key={id}>{renderBlock(id)}</Fragment>)}</PlayerBar>:blocks.map(id=><Fragment key={id}>{renderBlock(id)}</Fragment>)}</main>
    <footer className="mk-footer" data-block="footer">
      <div>
        <Image src={logo||brand+'logo.png'} width={200} height={72} alt={s.logoAlt} unoptimized={!!logo}/>
        {s.footerText&&<p>{s.footerText}</p>}
      </div>
      <div>
        <a href={url(clubLink)}>{home?'Our clubs':s.navCollection}</a>
        {home&&s.navStory&&<a href={url('https://playmanakoa.org')}>{s.navStory} ↗</a>}
        <a href={url('mailto:'+s.supportEmail)}>{s.supportLabel}</a>
      </div>
      <div className="mk-footer-bottom">
        <span>PLAY MANAKOA TEAM STORE</span><span>PRODUCED BY DETROIT DECAL &amp; APPAREL</span>
        {home&&<a href="#mk-top">BACK TO TOP ↑</a>}
      </div>
    </footer>
  </div>
}
