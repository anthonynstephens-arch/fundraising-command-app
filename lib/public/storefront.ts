import "server-only"
import {canOfferPlayerBack} from "@/lib/manakoa/back-print"
import {apparelSizeRank} from "@/lib/portal/product-builder"
import {cache} from "react"
import {unstable_cache} from "next/cache"
import {getProductSizeGuide, productDescriptionWithoutSizeGuide, type ProductSizeGuide} from "./product-size-guide"
import {getPublicCampaign} from "@/lib/public/campaigns"
import {manakoaPreviewMap} from "./manakoa-preview"
import {shopifyGraphQL, toShopifyGid} from "@/lib/shopify/admin"

export type StoreImage={url:string;altText:string|null;width:number|null;height:number|null;replacesFront?:boolean;views?:StoreImage[]}
export type StoreVariant={id:string;title:string;price:number;compareAtPrice?:number;available:boolean;selectedOptions:{name:string;value:string}[];image:StoreImage|null}
export type StoreProduct={release?:import("@/lib/manakoa/releases").Release;playerBackEligible?:boolean;blanks?:Blank[];vendor?:string|null;id:string;handle:string;title:string;description:string;sizeGuide?:ProductSizeGuide;images:StoreImage[];options:{name:string;values:string[]}[];variants:StoreVariant[];minPrice:number;maxPrice:number;available:boolean}

type ShopifyProduct={
  id:string;title:string;handle:string;vendor:string;description:string;descriptionHtml:string;status:string
  builderRecord?:{value:string}|null
  featuredImage:StoreImage|null
  images:{nodes:StoreImage[]}
  options:{name:string;values:string[]}[]
  variants:{nodes:Array<{id:string;title:string;price:string;compareAtPrice:string|null;inventoryQuantity:number|null;inventoryPolicy:"DENY"|"CONTINUE";selectedOptions:{name:string;value:string}[];image:StoreImage|null}>}
}

type Blank = {fit:string; title:string; details:string[]; chart:string; pdf:string}
const legacyTees:Record<string,string[]> = {
  pc:["10626382430501","10626444329253","10626454585637"],
  nike:["10626425422117","10626277966117","10626420506917"]
}
function blankSources(p:ShopifyProduct):{fit:string;productId:string}[]{
  const id=numericId(p.id)
  const key=["10795968004389","10797688193317","10797689864485"].includes(id)?"pc":
    ["10797679247653","10797683474725"].includes(id)?"nike":""
  if(key)return legacyTees[key].map((n,i)=>({fit:["Men's","Women's","Youth"][i],productId:"gid://shopify/Product/"+n}))
  try{
    const d=JSON.parse(p.builderRecord?.value||"{}").design
    const list=d?.garments?.length?d.garments:[{fit:"",productId:d?.shopifyProductId}]
    return list.filter((g:any)=>/^gid:\/\/shopify\/Product\/\d+$/.test(g?.productId))
  }catch{return []}
}
const blankQuery=`query BlankDetails($ids:[ID!]!){nodes(ids:$ids){... on Product{
 id title descriptionHtml
 code:metafield(namespace:"custom_data",key:"style_id"){value}
 name:metafield(namespace:"custom_data",key:"style_name"){value}
 sheet:metafield(namespace:"custom_data",key:"specification_sheet"){value}
 deco:metafield(namespace:"custom_data",key:"decoration_specification_sheet"){value}
}}}`
const blankCatalog=unstable_cache(async(ids:string[])=>{
  const {nodes}=await shopifyGraphQL<{nodes:any[]}>(blankQuery,{ids})
  return nodes.filter(Boolean).map(p=>{
    const code=p.code?.value||"", san=p.deco?.value?.match(/sanmar\.com\/p\/(\d+)/)?.[1]
    const style=san?code:p.name?.value
    const chart=style && (san||/^\d+$/.test(code))?new URLSearchParams({src:san?"san":"ss",id:san||code,style}).toString():""
    const pdf=/^https:\/\/docs\.companycasuals\.com\/productspecifications\//.test(p.sheet?.value)?p.sheet.value:""
    const details:string[]=p.descriptionHtml.replace(/<(?:br\b[^>]*|\/p|\/li|\/div)>/gi,"\n").replace(/<[^>]*>/g," ")
      .replace(/&nbsp;/gi," ").replace(/&amp;/g,"&").replace(/&#39;|&rsquo;/g,"’").replace(/&quot;/g,'"').replace(/&reg;/g,"®")
      .split("\n").map((v:string)=>v.replace(/\s+/g," ").trim()).filter(Boolean)
    return {id:p.id,title:p.title,details,chart,pdf}
  })
},["manakoa-blank-details-v1"],{revalidate:3600})
async function garmentInfo(nodes:(ShopifyProduct|null)[]){
  const sources=new Map(nodes.filter((p):p is ShopifyProduct=>!!p).map(p=>[p.id,blankSources(p)] as const))
  const ids=Array.from(new Set(Array.from(sources.values()).flat().map(g=>g.productId))).sort()
  const result=new Map<string,Blank[]>()
  for(let i=0;i<ids.length;i+=50){
    const blanks=await blankCatalog(ids.slice(i,i+50)).catch(()=>[])
    sources.forEach((items,id)=>items.forEach(g=>{
      const blank=blanks.find(b=>b.id===g.productId)
      if(blank)result.set(id,[...(result.get(id)||[]),{...blank,fit:g.fit||""}])
    }))
  }
  return result
}

const productQuery=`query CampaignStoreProducts($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on Product {
      id title handle vendor description descriptionHtml status
      builderRecord: metafield(namespace:"fundraiser_builder",key:"record") { value }
      featuredImage { url altText width height }
      images(first: 20) { nodes { url altText width height } }
      options { name values }
      variants(first: 250) {
        nodes {
          id title price compareAtPrice inventoryQuantity inventoryPolicy
          selectedOptions { name value }
          image { url altText width height }
        }
      }
    }
  }
}`

function numericId(value:string){return value.includes("/")?(value.split("/").pop()||value):value}

function fallbackProducts(campaign:any):StoreProduct[]{
  return campaign.products.map((product:any)=>({
    id:String(product.productId), vendor:product.vendor||null,
    handle:product.handle||String(product.productId),
    title:product.title,
    description:"",
    images:product.imageUrl?[{url:product.imageUrl,altText:product.title,width:null,height:null}]:[],
    options:[{name:"Option",values:product.variants.map((variant:any)=>variant.title)}],
    variants:product.variants.map((variant:any)=>({
      id:String(variant.shopifyVariantId),title:variant.title,price:Number(variant.price),available:true,
      selectedOptions:[{name:"Option",value:variant.title}],image:null,
    })),
    minPrice:Number(product.minPrice),maxPrice:Number(product.maxPrice),available:true,
  }))
}

// Share catalog reads across page visits; checkout still validates live pricing.
const getStoreProducts = (organizationId:string) => unstable_cache(
  async (ids:string[]) => shopifyGraphQL<{nodes:Array<ShopifyProduct|null>}>(productQuery,{ids}),
  ["public-store-products-v5",organizationId],
  {revalidate:30,tags:['builder-proofs-'+organizationId]},
)

// Metadata and the page share one request instead of loading everything twice.
export const getCampaignStorefront = cache(async (slug:string)=>{
  const campaign:any=await getPublicCampaign(slug)
  if(!campaign)return null
  if(!campaign.products.length)return {...campaign,products:[] as StoreProduct[],shopifyConnected:true}

  try{
    const ids=campaign.products.map((product:any)=>toShopifyGid("Product",product.productId)).filter(Boolean) as string[]
    const data=await getStoreProducts(campaign.organization_id)(ids)
    const info=slug.startsWith("manakoa-")?await garmentInfo(data.nodes):undefined
    const assignedVariants=new Set(campaign.products.flatMap((product:any)=>product.variants.map((variant:any)=>String(variant.shopifyVariantId))))
    const products=(data.nodes||[]).filter((node):node is ShopifyProduct=>!!node&&node.status==="ACTIVE").map(product=>{
      const assigned=product.variants.nodes.filter(variant=>assignedVariants.has(numericId(variant.id)))
      const proofs=new Map<string,StoreImage>()
      let cover:StoreImage|undefined
      if(product.builderRecord?.value){
        try{
          const record=JSON.parse(product.builderRecord.value)
          for(const proof of record.previews||[]){
            const label=product.title+" · "+[proof.fit,proof.color].filter(Boolean).join(" in ")
            const views:StoreImage[]=Object.entries(proof.proofImages||{}).flatMap(([side,url])=>
              typeof url==='string' ? [{url,altText:label+" — "+side.replace(/([A-Z])/g,' $1').toLowerCase(),width:null,height:null}] : [])
            const primary=views.find(view=>view.url===proof.url)
            const image=primary?{...primary,views:[primary,...views.filter(v=>v!==primary)]}:{url:proof.url,altText:label,width:null,height:null}
            proofs.set(JSON.stringify([proof.fit||'',proof.color]),image)
            if(record.placementUpdatedAt && primary && proof.url===record.previews[0].url)cover=image
          }
          if(product.options.some(o=>o.name==="Color" && o.values.length>1)){
            const fallback=manakoaPreviewMap(slug,campaign.organization_id,record,assigned.filter(v=>!v.image))
            for(const [key,url] of fallback){
              if(proofs.has(key))continue
              const [fit,color]=JSON.parse(key)
              proofs.set(key,{url,altText:product.title+" · "+fit+" in "+color+" — front",width:1200,height:1440,replacesFront:true})
            }
            const design=record.design
            const primary=design?.garments?.find((g:{productId:string})=>g.productId===design.shopifyProductId)
            const defaultProof=proofs.get(JSON.stringify([primary?.fit,design?.garmentColor]))
            if(defaultProof?.replacesFront)cover=defaultProof
          }
        }catch{ /* Keep the existing gallery if the listing has no valid previews. */ }
      }
      const variants=assigned.map(variant=>{
        const fit=variant.selectedOptions.find(o=>/^fit$/i.test(o.name))?.value||''
        const color=variant.selectedOptions.find(o=>/^colou?r$/i.test(o.name))?.value
        const proof=proofs.get(JSON.stringify([fit,color]))
        return {
          id:numericId(variant.id),title:variant.title,price:Number(variant.price),compareAtPrice:slug.startsWith("manakoa-")?Number(variant.compareAtPrice):0,
          available:variant.inventoryPolicy==="CONTINUE"||variant.inventoryQuantity===null||variant.inventoryQuantity>0,
          selectedOptions:variant.selectedOptions,image:proof?.replacesFront ? variant.image||proof : proof||variant.image,
        }
      })
      const gallery=product.images.nodes.length?product.images.nodes:(product.featuredImage?[product.featuredImage]:[])
      const images=cover?.views || (cover?[cover,...gallery.slice(1)]:gallery)
      const prices=variants.map(variant=>variant.price)
      const sizeGuide=getProductSizeGuide(product.descriptionHtml || "")
      let playerBackEligible=false
      if(slug.startsWith("manakoa-")){
        try{playerBackEligible=canOfferPlayerBack(product.id,product.title,JSON.parse(product.builderRecord?.value||"null"),gallery)}catch{/* no unsupported personalization */}
      }
      return {playerBackEligible,blanks:info?.get(product.id),id:numericId(product.id),handle:product.handle,title:product.title,vendor:product.vendor,description:productDescriptionWithoutSizeGuide(product.description,sizeGuide),sizeGuide,images,
        options:product.options.filter(option=>!(option.name==="Title"&&option.values.length===1&&option.values[0]==="Default Title")).map(option=>/^size$/i.test(option.name)?{...option,values:[...option.values].sort((a,b)=>apparelSizeRank(a)-apparelSizeRank(b))}:option),
        variants,minPrice:prices.length?Math.min(...prices):0,maxPrice:prices.length?Math.max(...prices):0,available:variants.some(variant=>variant.available)}
    }).filter(product=>product.variants.length)
    return {...campaign,products,shopifyConnected:true}
  }catch(error){
    console.error("Unable to refresh public Shopify product data",error)
    return {...campaign,products:fallbackProducts(campaign),shopifyConnected:false}
  }
})
