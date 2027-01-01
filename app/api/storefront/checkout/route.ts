import {PLAYER_BACK_FEE_ID,PLAYER_BACK_CENTS} from "@/lib/manakoa/back-print"
import {storeAllowed} from "@/lib/public/store-password"
import {NextResponse} from "next/server"
import {createAdminClient} from "@/lib/supabase/admin"
import {getShopifyConfig,shopifyGraphQL,toShopifyGid} from "@/lib/shopify/admin"

export const dynamic="force-dynamic"

type CheckoutVariant={id:string;selectedOptions:{name:string;value:string}[];price:string;inventoryQuantity:number|null;inventoryPolicy:"DENY"|"CONTINUE";product:{status:string}}
const checkoutQuery=`query ValidateCampaignCart($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on ProductVariant {
      id price inventoryQuantity inventoryPolicy selectedOptions{name value}
      product { status }
    }
  }
}`

function numericId(value:string){return value.includes("/")?(value.split("/").pop()||value):value}

export async function POST(request:Request){
  try{
    const body=await request.json()
    if(body.reward&&request.headers.get('origin')!==new URL(request.url).origin)return NextResponse.json({error:'Use your team store.'},{status:403})
    const campaignSlug=typeof body.campaignSlug==="string"?body.campaignSlug:""
    const requested=Array.isArray(body.items)?body.items:[]
    const consolidated=new Map<string,number>()
    for(const item of requested){
      const variantId=String(item?.variantId||"")
      const quantity=Number(item?.quantity)
      if(!/^\d+$/.test(variantId)||!Number.isInteger(quantity)||quantity<1||quantity>100)continue
      consolidated.set(variantId,(consolidated.get(variantId)||0)+quantity)
    }
    if(!campaignSlug||!consolidated.size)return NextResponse.json({error:"Your cart is empty or invalid."},{status:400})
    const db=createAdminClient()
    const {data:campaign,error:campaignError}=await db.from("campaigns").select("id,slug,organization_id,status,starts_at,ends_at").eq("slug",campaignSlug).maybeSingle()
    if(campaignError)throw campaignError
    const now=Date.now()
    if(!campaign||campaign.status!=="active"||(campaign.starts_at&&new Date(campaign.starts_at).getTime()>now)||(campaign.ends_at&&new Date(campaign.ends_at).getTime()<now))return NextResponse.json({error:"This fundraiser is not currently accepting orders."},{status:409})
    if(!await storeAllowed(campaign.organization_id,campaignSlug))return NextResponse.json({error:'Store password required.'},{status:403})
    const variantIds=[...consolidated.keys()]
    const {data:assigned,error:assignedError}=await db.from("campaign_products").select("shopify_variant_id,shopify_product_id").eq("campaign_id",campaign.id).eq("is_active",true).in("shopify_variant_id",variantIds)
    if(assignedError)throw assignedError
    const assignedIds=new Set((assigned||[]).map(row=>String(row.shopify_variant_id)))
    if(assignedIds.size!==variantIds.length)return NextResponse.json({error:"One or more items are no longer offered by this fundraiser. Please refresh your cart."},{status:409})
    const live=await shopifyGraphQL<{nodes:Array<CheckoutVariant|null>}>(checkoutQuery,{ids:variantIds.map(id=>toShopifyGid("ProductVariant",id))})
    const liveMap=new Map(live.nodes.filter((item):item is CheckoutVariant=>!!item).map(item=>[numericId(item.id),item]))
    for(const id of variantIds){
      const variant=liveMap.get(id)
      const quantity=consolidated.get(id)!
      const available=variant&&variant.product.status==="ACTIVE"&&(variant.inventoryPolicy==="CONTINUE"||variant.inventoryQuantity===null||variant.inventoryQuantity>=quantity)
      if(!available)return NextResponse.json({error:"An item in your cart just became unavailable. Please return to the product and choose another option."},{status:409})
    }
    const freshItems=variantIds.map(id=>({variantId:id,price:Number(liveMap.get(id)!.price)}))
    const pricesChanged=requested.some((item:any)=>{
      const fresh=liveMap.get(String(item?.variantId))
      return fresh && (!Number.isFinite(Number(item.price)) || Math.round(Number(item.price)*100)!==Math.round(Number(fresh.price)*100))
    })
    if(pricesChanged)return NextResponse.json({pricesChanged:true,items:freshItems})
    const {shopDomain}=getShopifyConfig()
    const params=new URLSearchParams()
    params.set("attributes[fundraiser_campaign_id]",campaign.id)
    params.set("attributes[fundraiser_campaign_slug]",campaign.slug)
    params.set("attributes[fundraiser_organization_id]",campaign.organization_id)
    if(['manakoa-volleyball','manakoa-flag-football'].includes(campaign.slug)){
      const {sizeOf}=await import("@/lib/manakoa/releases")
      const {issue,releaseUnissued}=await import("@/lib/manakoa/release-server")
      const {ticket,member}=await import('@/lib/manakoa/server')
      const products=new Map<string,string>((assigned||[]).map(r=>[numericId(String(r.shopify_variant_id)),numericId(String(r.shopify_product_id))]))
      const player=await member(campaign.id)
      const requestedStock=variantIds.map(id=>({product:products.get(id),size:sizeOf(liveMap.get(id)!.selectedOptions),qty:consolidated.get(id)}))
      if(requestedStock.some(x=>!x.product))return NextResponse.json({error:'Reload the collection and choose an assigned item.'},{status:409})
      const {data:hold,error:limit}=await db.rpc('mk_release_reserve',{p_store:campaign.id,p_player:player?.id||null,p_lines:requestedStock})
      if(limit){
        if(limit.code==='P0001')return NextResponse.json({error:limit.message},{status:409})
        throw limit
      }
      let issued=false
      try{
        if(hold)params.set('attributes[Manakoa release]',hold)
        if(!await ticket(campaign.id,requested,consolidated,products,params))return NextResponse.json({error:'Player personalization could not be verified. Sign in as the original player or remove the personalized items and add them again.'},{status:409})
        if(body.reward){
          const {redeem}=await import('@/lib/manakoa/redeem')
          const cents=freshItems.reduce((n,item)=>n+Math.round(item.price*100)*consolidated.get(item.variantId)!,0)+(consolidated.get(PLAYER_BACK_FEE_ID)||0)*PLAYER_BACK_CENTS
          const result=await redeem(campaign.id,params,consolidated,cents,body,hold||undefined)
          issued=!!result.checkoutUrl
          return NextResponse.json(result,{status:result.error?409:200})
        }
        if(hold){
          const result=await issue(hold,params,consolidated)
          issued=true
          return NextResponse.json(result)
        }
      }finally{if(hold&&!issued)await releaseUnissued(hold)}
    }else if(body.reward)return NextResponse.json({error:'Rewards only apply in your team store.'},{status:403})
    const lines=Array.from(consolidated,([id,quantity])=>`${id}:${quantity}`).join(",")
    params.set("utm_source","fundraiser_command")
    params.set("utm_medium","storefront")
    params.set("utm_campaign",campaign.slug)
    return NextResponse.json({checkoutUrl:`https://${shopDomain}/cart/${lines}?${params.toString()}`})
  }catch(error){
    console.error("Storefront checkout handoff failed",error)
    return NextResponse.json({error:"We could not prepare Shopify checkout. Please try again."},{status:500})
  }
}
