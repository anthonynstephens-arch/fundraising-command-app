import type {StoreProduct} from "@/lib/public/storefront"
import {authorizeCampaignAdministration} from '@/lib/portal/authorize-campaign'
import {getCampaignStorefront} from '@/lib/public/storefront'
import {stock} from '@/lib/manakoa/release-server'
import {parseRule,sizeOf} from '@/lib/manakoa/releases'
import {stores} from '@/lib/manakoa/server'
export const dynamic='force-dynamic'
const fail=(error:string,status=400)=>Response.json({error},{status})
async function handle(req:Request,save:boolean){
 const url=new URL(req.url)
 if(save&&req.headers.get('origin')!==url.origin)return fail('Use the store portal.',403)
 const body=save?await req.json():Object.fromEntries(url.searchParams)
 const {campaignId,organizationId}=body
 if(!campaignId||!organizationId)return fail('Select a club.')
 const a=await authorizeCampaignAdministration(campaignId,organizationId)
 if(!a.ok)return fail(a.error,a.status)
 if(!stores.includes(a.campaign.slug))return fail('Choose a Manakoa club.',403)
 const campaign=await getCampaignStorefront(a.campaign.slug)
 if(!campaign?.shopifyConnected||campaign.id!==campaignId)return fail('Could not load the current Shopify catalog. Retry shortly.',503)
 const releases=await stock(campaignId)
 const products=(campaign.products as StoreProduct[]).map(p=>({id:p.id,title:p.title,image:p.images[0]?.url,sizes:[...new Set(p.variants.map(v=>sizeOf(v.selectedOptions)))],release:releases.find(r=>r.product===p.id)}))
 if(!save)return Response.json({products,name:a.campaign.name},{headers:{'Cache-Control':'no-store'}})
 const p=products.find(x=>x.id===body.product)
 if(!p)return fail('This item is no longer assigned.')
 let rule
 try{rule=parseRule(body.rule,p.sizes)}catch(e){return fail((e as Error).message)}
 const rev=p.release?.revision||0
 if(body.revision!==rev)return fail('Another admin changed this release. Reload the page.',409)
 const row={product:p.id,store:campaignId,rule,revision:rev+1,actor:a.actorId,changed:new Date().toISOString()}
 const table=a.db.from('mk_releases')
 const q=rev?table.update(row).eq('store',campaignId).eq('product',p.id).eq('revision',rev):table.insert(row)
 const {error,data}=await q.select('revision').maybeSingle()
 if(error||!data)return fail('Could not save this version. Reload and try again.',409)
 return Response.json({release:(await stock(campaignId)).find(r=>r.product===p.id)})
}
export const GET=(req:Request)=>handle(req,false)
export const POST=(req:Request)=>handle(req,true)
