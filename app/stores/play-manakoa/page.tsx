import {campaignStoreLock} from '@/lib/public/store-password'
import StorePasswordGate from '@/components/storefront/StorePasswordGate'
import Image from 'next/image'
import { getCampaignStorefront } from '@/lib/public/storefront'
import './store.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Play Manakoa | Team Spirit Store', description: 'Shop official Play Manakoa spirit wear for volleyball and flag football athletes, families, and fans.' }

export default async function Page() {
  const lock=(await campaignStoreLock('manakoa-volleyball'))||(await campaignStoreLock('manakoa-flag-football'));if(lock)return <StorePasswordGate {...lock}/>
  const [volleyball, football] = await Promise.all([
    getCampaignStorefront('manakoa-volleyball').catch(() => null),
    getCampaignStorefront('manakoa-flag-football').catch(() => null),
  ])
  const clubs = [
    { number:'01', name:'VOLLEYBALL', label:'Manakoa Volleyball Club', sub:'FOR THE COURT. FOR THE OHANA.', slug:'manakoa-volleyball', campaign:volleyball },
    { number:'02', name:'FLAG FOOTBALL', label:'Manakoa Flag Football Club', sub:'FOR THE FIELD. FOR THE OHANA.', slug:'manakoa-flag-football', campaign:football },
  ]
  return <div className="manakoa-store">
    <div className="mk-topline">OAKLAND, CALIFORNIA <span>◆</span> COURAGE. CULTURE. COMMUNITY.</div>
    <header className="mk-header"><a href="/stores/play-manakoa" aria-label="Play Manakoa team store home"><Image src="/brand/manakoa/logo.png" width={220} height={79} alt="Play Manakoa" priority /></a><nav aria-label="Store navigation"><a href="#clubs">Shop the clubs</a><a href="https://playmanakoa.org">Play Manakoa ↗</a></nav><a className="mk-nav-button" href="#clubs">EXPLORE THE STORE <span>↗</span></a></header>
    <main><section className="mk-hero"><div className="mk-hero-inner"><div className="mk-kicker"><span></span> OFFICIAL PLAY MANAKOA TEAM SPIRIT STORE</div><h1>MANAKOA<br/><em>SPIRIT WEAR.</em></h1><p>Shop official Manakoa spirit wear for athletes, families, and fans. Choose your club and wear your team pride.</p><a className="mk-button" href="#clubs">SHOP YOUR CLUB <span>↘</span></a><div className="mk-hero-bottom"><span>OAKLAND, CA</span><span>BUILT FOR THE MANAKOA OHANA</span><span>01 / 02</span></div></div><div className="mk-shark-hero" aria-label="Manakoa shark logo"><img src="/brand/manakoa/shark-mascot.webp" alt="" /></div><div className="mk-vertical">PLAY WITH PURPOSE ◆ PLAY MANAKOA</div></section>
    <div className="mk-ticker" aria-hidden="true">COURAGE <b>◆</b> CULTURE <b>◆</b> COMMUNITY <b>◆</b> ONE OHANA <b>◆</b> COURAGE <b>◆</b> CULTURE <b>◆</b> COMMUNITY</div>
    <section className="mk-clubs" id="clubs"><div className="mk-heading"><div><p className="mk-label">SHOP TEAM SPIRIT WEAR / 01—02</p><h2>REP YOUR<br/><em>CLUB.</em></h2></div><p>Two clubs. One ohana.<br/>Shop your team’s spirit wear below.</p></div><div className="mk-grid">{clubs.map(club=><article className="mk-card" key={club.slug}><div className="mk-card-art"><span className="mk-card-number">{club.number} / MANAKOA</span><span className="mk-card-watermark" aria-hidden="true">{club.number}</span><a className="mk-club-logo" href={club.number === '01' ? '/stores/play-manakoa/volleyball' : '/stores/play-manakoa/flag-football'} aria-label={'View '+club.label+' collection'}><Image src={club.number === '01' ? '/brand/manakoa/volleyball-logo.png' : '/brand/manakoa/flag-football-logo.png'} alt={club.label + ' logo'} width={444} height={438} /></a><span className="mk-card-caption">{club.sub}</span></div><div className="mk-card-body"><p>PLAY MANAKOA / {club.number}</p><h3>{club.name}</h3><span>{club.label}</span>{club.campaign && club.campaign.products.length > 0 ? <a href={club.number==='01'?'/stores/play-manakoa/volleyball':'/stores/play-manakoa/flag-football'} className="mk-card-link">SHOP COLLECTION <span>↗</span></a> : <a href={club.number==='01'?'/stores/play-manakoa/volleyball':'/stores/play-manakoa/flag-football'} className="mk-card-link mk-soon">COLLECTION COMING SOON <span>↗</span></a>}</div></article>)}</div></section>
    <section className="mk-story"><div><p className="mk-label">MORE THAN A GAME</p><h2>WHERE OHANA<br/><em>MEETS EXCELLENCE.</em></h2></div><p>On game day and every day, Manakoa is about showing up for your team and your community. Wear it with pride.</p></section></main>
    <footer className="mk-footer"><div><Image src="/brand/manakoa/logo.png" width={200} height={72} alt="Play Manakoa"/><p>COURAGE. CULTURE. COMMUNITY.</p></div><div><a href="#clubs">Our clubs</a><a href="https://playmanakoa.org">Play Manakoa ↗</a><a href="mailto:info@detroitdecalandapparel.com">Order support</a></div><div className="mk-footer-bottom"><span>PLAY MANAKOA TEAM STORE</span><span>PRODUCED BY DETROIT DECAL & APPAREL</span><a href="#">BACK TO TOP ↑</a></div></footer>
  </div>
}
