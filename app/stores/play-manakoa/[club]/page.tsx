import {stock} from '@/lib/manakoa/release-server'
import type {StoreProduct} from '@/lib/public/storefront'
import {customerDesignerChoice} from '@/lib/onboarding/public'
import {campaignStoreLock} from '@/lib/public/store-password'
import StorePasswordGate from '@/components/storefront/StorePasswordGate'
import {publicStyle} from '@/lib/store-style/server'
import StoreFonts from '@/components/store-style/StoreFonts'
import {ManakoaStorefront} from '@/components/storefront/ManakoaStorefront'
import { notFound } from 'next/navigation'
import { getCampaignStorefront } from '@/lib/public/storefront'
import '../store.css'
import '../../../storefront.css'
import '../styled.css'

export const dynamic = 'force-dynamic'
export default async function ClubPage({params}:{params:Promise<{club:string}>}) {
  const {club}=await params
  if(club!=='volleyball' && club!=='flag-football') notFound()
  const slug = 'manakoa-' + club
  const lock = await campaignStoreLock(slug)
  if(lock)return <StorePasswordGate {...lock}/>
  const [campaign,appearance,designer]=await Promise.all([
    getCampaignStorefront(slug).catch(()=>null), publicStyle(club), customerDesignerChoice('play-manakoa')
  ])
  if(campaign){
    const rules=await stock(campaign.id)
    campaign.products=campaign.products.map((p:StoreProduct)=>({...p,release:rules.find(r=>r.product===p.id)}))
  }
  return <><StoreFonts/><ManakoaStorefront page={club} {...appearance} campaign={campaign} showDesigner={designer!=='disabled'}/></>
}
