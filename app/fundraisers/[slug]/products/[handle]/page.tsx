import EmmettStoreGate from '@/components/storefront/EmmettStoreGate'
import {emmettStoreMember} from '@/lib/public/emmett-access'
import {EMMETT_SLUG} from '@/lib/branding/product-builder'
import {campaignStoreLock} from '@/lib/public/store-password'
import StorePasswordGate from '@/components/storefront/StorePasswordGate'
import type {Metadata} from "next"
import {notFound} from "next/navigation"
import {StorefrontProductPage} from "@/components/storefront/CampaignStorefront"
import {getCampaignStorefront} from "@/lib/public/storefront"

export const dynamic="force-dynamic"

export async function generateMetadata({params}:{params:Promise<{slug:string;handle:string}>}):Promise<Metadata>{
  const {slug,handle}=await params
  if (slug === EMMETT_SLUG) return {title:"Emmett Township DPS | Personnel Store"}
  const campaign=await getCampaignStorefront(slug)
  const product=campaign?.products.find((item:any)=>item.handle===handle)
  return product?{title:`${product.title} | ${campaign.name}`,description:product.description||`Shop ${product.title} and support ${campaign.organization.name}.`}:{title:"Product | Fundraiser Command"}
}

export default async function Page({params}:{params:Promise<{slug:string;handle:string}>}){
  const {slug,handle}=await params
  const member = slug === EMMETT_SLUG ? await emmettStoreMember() : null
  if (slug === EMMETT_SLUG) {
    if (!member) return <EmmettStoreGate/>
  } else {
    const lock = await campaignStoreLock(slug)
    if (lock) return <StorePasswordGate {...lock}/>
  }
  const campaign=await getCampaignStorefront(slug)
  if(!campaign)notFound()
  const product=campaign.products.find((item:any)=>item.handle===handle)
  if(!product)notFound()
  return <StorefrontProductPage campaign={campaign as any} product={product} welcomeName={member ?? undefined}/>
}
