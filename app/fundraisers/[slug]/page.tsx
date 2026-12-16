import {customerDesignerChoice} from '@/lib/onboarding/public'
import EmmettStoreGate from '@/components/storefront/EmmettStoreGate'
import {emmettStoreMember} from '@/lib/public/emmett-access'
import {campaignStoreLock} from '@/lib/public/store-password'
import StorePasswordGate from '@/components/storefront/StorePasswordGate'
import {EMMETT_NAME,EMMETT_SLUG} from '@/lib/branding/product-builder'
import {notFound} from "next/navigation"
import {CampaignStorefront} from "@/components/storefront/CampaignStorefront"
import {getCampaignStorefront} from "@/lib/public/storefront"

export async function generateMetadata({params}:{params:Promise<{slug:string}>}){
  const {slug}=await params
  if(slug==="detroit-metropolitan-dance")return {title:"Official Store | Detroit Metropolitan Dance",description:"The official Detroit Metropolitan Dance merchandise collection. Rooted in Detroit. Made to move."}
  if(slug===EMMETT_SLUG)return {title:EMMETT_NAME+" | Merchandise Store"}
  return {title:"Official Fundraiser Store | Fundraiser Command"}
}

export const dynamic="force-dynamic"

export default async function Page({params}:{params:Promise<{slug:string}>}){
  const {slug}=await params
  const member = slug === EMMETT_SLUG ? await emmettStoreMember() : null
  if (slug === EMMETT_SLUG && !member) return <EmmettStoreGate/>
  if (slug !== EMMETT_SLUG) {
    const lock = await campaignStoreLock(slug)
    if (lock) return <StorePasswordGate {...lock}/>
  }
  const campaign=await getCampaignStorefront(slug)
  if(!campaign)notFound()
  const showDesigner=slug===EMMETT_SLUG&&await customerDesignerChoice(EMMETT_SLUG)!=='disabled'
  return <>{showDesigner&&<a className="agency-storefront-link" href={'/customize/'+slug}>Design your apparel</a>}<CampaignStorefront campaign={campaign as any} welcomeName={member ?? undefined}/></>
}
