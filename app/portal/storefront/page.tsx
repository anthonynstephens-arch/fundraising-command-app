import {notFound,redirect} from 'next/navigation'
import {createAdminClient} from '@/lib/supabase/admin'
import {customerDesignerChoice} from '@/lib/onboarding/public'
import StoreFonts from '@/components/store-style/StoreFonts'
import {loadStudio} from '@/lib/store-style/server'
import {getCampaignStorefront,type StoreProduct} from '@/lib/public/storefront'
import {designStore,graphicsFor} from '@/lib/customer-design/store'
import type {Campaign} from '@/components/storefront/BaseStorefront'
import type {StoreLayout} from '@/lib/public/store-sections'
import Editor from '@/components/store-style/Editor'
import '@/app/stores/macac/store.css'
import '@/app/stores/play-manakoa/store.css'
import '@/app/stores/play-manakoa/styled.css'

export const dynamic='force-dynamic'
export const metadata={title:'Storefront studio | Fundraiser Command',robots:{index:false,follow:false}}

// The public sample remains available during onboarding. For design decisions,
// administrators can also preview assigned products before sales are enabled.
async function preparedCatalog(org:string,id:string):Promise<(Campaign&{storefront_sections:StoreLayout})|null>{
 const db=createAdminClient()
 const {data,error}=await db.from('campaigns').select('name,status,storefront_sections').eq('id',id).eq('organization_id',org).eq('slug','macac').single()
 if(error||!data)return null
 const products=new Map<string,StoreProduct>()
 for(let start=0;;start+=1000){
  const result=await db.from('campaign_products').select('shopify_product_id,title,image_url,retail_price')
   .eq('campaign_id',id).eq('is_active',true).order('id').range(start,start+999)
  if(result.error)return null
  for(const p of result.data||[]){
   const productId=String(p.shopify_product_id||'').split('/').pop()||''
   if(!/^[0-9]{1,24}$/.test(productId))continue
   const price=Number(p.retail_price||0)
   const entry=products.get(productId)
   if(entry){entry.minPrice=Math.min(entry.minPrice,price);entry.maxPrice=Math.max(entry.maxPrice,price);continue}
   const url=/^https:\/\/(?:cdn\.shopify\.com|[a-z\d-]+\.myshopify\.com)\//i.test(p.image_url||'')?p.image_url:'/brand/macac/logo-white.png'
   products.set(productId,{id:productId,title:p.title||'MACAC',handle:productId,description:'',available:false,options:[],variants:[],
    minPrice:price,maxPrice:price,images:[{url,altText:p.title||'MACAC',width:null,height:null}]})
  }
  if((result.data?.length||0)<1000)break
 }
 if(!products.size)return null
 return {id,slug:'macac',name:data.name,status:data.status,description:null,organization_id:org,organization:{name:'MACAC',slug:'macac',logoUrl:null},
  goalAmount:0,stats:{progress:0,netRaised:0},starts_at:null,ends_at:null,shopifyConnected:false,
  storefront_eyebrow:null,storefront_supporting_text:null,storefront_header_message:null,
  products:[...products.values()],storefront_sections:data.storefront_sections}
}
export default async function Page({searchParams}:{searchParams:Promise<{org?:string;campaign?:string;home?:string}>}){
 const {org,campaign:id,home}=await searchParams
 if(!org||!id)redirect('/portal')
 const state=await loadStudio(org,id,home==='1')
 if(!state.ok){
  if(state.status===401){
   const destination='/portal/storefront?'+new URLSearchParams({org,campaign:id,...(home==='1'?{home:'1'}:{})})
   const {data}=await createAdminClient().from('organizations').select('slug').eq('id',org).eq('is_active',true).eq('slug','macac').maybeSingle()
   redirect((data?'/stores/macac/login':'/login')+'?next='+encodeURIComponent(destination))
  }
  if(state.status===404)notFound()
  return <main style={{background:'white',color:'#142641',padding:'10vw',minHeight:'100vh'}}><h1>Storefront editor</h1><p>{state.error}</p><a href="/portal">Back to the portal</a></main>
 }
 const {page,destinations}=state
 if(page!=='macac'){
  const fields={initial:state.data,organizationId:org,campaignId:id,platform:state.platform,page,destinations}
  if(page==='home'){
   const availability=await Promise.all((['volleyball','flag-football'] as const).map(async club=>{
    const store=await getCampaignStorefront('manakoa-'+club).catch(()=>null)
    return !!(store&&store.organization_id===org&&store.products.length)
   }))
   return <><StoreFonts/><Editor key={org+'-home'} {...fields} campaign={null} showDesigner={false}
    clubs={{volleyball:availability[0],'flag-football':availability[1]}}/></>
  }
  const [store,designer]=await Promise.all([
   getCampaignStorefront('manakoa-'+page).catch(()=>null),customerDesignerChoice('play-manakoa')
  ])
  const campaign=store?.id===id&&store?.organization_id===org?store:null
  return <><StoreFonts/><Editor key={id} {...fields} campaign={campaign} showDesigner={designer!=='disabled'}/></>
 }
 const live=await getCampaignStorefront('macac').catch(()=>null)
 const scoped=live?.id===id&&live?.organization_id===org?live:null
 let showDesigner=false
 if(scoped?.status==='active'){
  try{
   const store=await designStore('macac')
   if(store?.id===id&&store.organization_id===org)showDesigner=(await graphicsFor(org)).length>0
  }catch{ /* The optional designer may be unavailable. */ }
 }
 const prepared=scoped?.products?.length?null:await preparedCatalog(org,id).catch(()=>null)
 return <><StoreFonts/><Editor key={id} initial={state.data} organizationId={org} campaignId={id}
  platform={state.platform} campaign={scoped} prepared={prepared} showDesigner={showDesigner}/></>
}
