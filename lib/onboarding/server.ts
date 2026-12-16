import 'server-only'
import {createAdminClient} from '@/lib/supabase/admin'
import {assignedCampaignIds} from '@/lib/portal/collection-access'
import type {OnboardingAccess} from './access'
import {template} from './template'
import {canRead,canWork,progress} from './workflow'
import type {Workspace,Plan,Campaign,StoreItem} from './types'

export async function onboardingSummary(organizationId:string){
 const {data,error}=await createAdminClient().from('organization_onboarding').select('plan').eq('organization_id',organizationId).maybeSingle()
 if(error)throw error
 const p=data?.plan as Plan|undefined
 return p?.enabled?{title:p.title,launchDate:p.launchDate,campaignId:p.campaignId,...progress(p)}:null
}
export async function directoryPlans(){
 const {data,error}=await createAdminClient().from('organization_onboarding').select('organization_id,plan')
 if(error)throw error
 return new Map<string,Plan>((data||[]).map(r=>[r.organization_id,r.plan]))
}
function storefront(slug:string){
 if(slug==='macac')return '/stores/macac'
 if(slug==='manakoa-volleyball'||slug==='manakoa-flag-football')return '/stores/play-manakoa/'+slug.slice(8)
 return '/fundraisers/'+encodeURIComponent(slug)
}
export async function onboardingCatalog(db:OnboardingAccess['db'],campaigns:Campaign[],campaignId:string):Promise<StoreItem[]>{
 if(!campaignId||!campaigns.some(c=>c.id===campaignId))return []
 const grouped=new Map<string,{title:string;image:string;low:number;high:number;count:number}>()
 for(let start=0;;start+=1000){
  const {data,error}=await db.from('campaign_products').select('shopify_product_id,title,image_url,retail_price').eq('campaign_id',campaignId).eq('is_active',true).order('id').range(start,start+999)
  if(error)throw error
  for(const p of data||[]){
   const key=String(p.shopify_product_id||p.title),price=Number(p.retail_price||0)
   const g=grouped.get(key)||{title:p.title||'Item',image:/^https:\/\/(?:cdn\.shopify\.com|[^/]+\.myshopify\.com)\//i.test(p.image_url||'')?p.image_url:'',low:price,high:price,count:0}
   g.low=Math.min(g.low,price);g.high=Math.max(g.high,price);g.count++;grouped.set(key,g)
  }
  if(!data||data.length<1000)break
 }
 const money=(v:number)=>v>0?'$'+v.toFixed(2):'Price pending'
 return [...grouped.values()].map(g=>({title:g.title,image:g.image,price:money(g.low)+(g.high>g.low?' – '+money(g.high):''),count:g.count})).sort((a,b)=>a.title.localeCompare(b.title))
}
// Only server actions may use the full plan. Scrub protected tasks before serialization.
export async function workspace(a:OnboardingAccess,withCatalog=true):Promise<Workspace|null>{
 const {db,org,actor,platform,admin,participants}=a
 const [row,stores,art,pay,allowed]=await Promise.all([
  db.from('organization_onboarding').select('revision,plan').eq('organization_id',org.id).maybeSingle(),
  db.from('campaigns').select('id,name,slug,status').eq('organization_id',org.id).order('created_at',{ascending:false}),
  db.from('organization_graphics').select('id',{head:true,count:'exact'}).eq('organization_id',org.id).eq('storefront_enabled',true).is('deleted_at',null),
  admin?db.from('organization_payout_profiles').select('review_status').eq('organization_id',org.id).maybeSingle():{data:null,error:null},
  platform?null:a.pinCampaignIds??assignedCampaignIds(db,actor.id.startsWith('user:')?actor.id.slice(5):null,actor.id.startsWith('pin:')?actor.id.slice(4):null)
 ])
 if(row.error||stores.error||art.error||pay.error)throw Error('Checklist data could not load.')
 if(!platform&&!row.data?.plan?.enabled)return null
 const campaigns:Campaign[]=(stores.data||[]).filter(c=>!allowed||allowed.includes(c.id)).map(c=>({...c,url:storefront(c.slug)}))
 const plan:Plan=row.data?.plan??template(org,campaigns.length===1?campaigns[0].id:'')
 if(!platform&&plan.campaignId&&!campaigns.some(c=>c.id===plan.campaignId))return null
 return {org,actor,platform,admin,participants,plan,campaigns,revision:row.data?.revision||0,logoCount:art.count||0,
  catalog:withCatalog?await onboardingCatalog(db,campaigns,plan.campaignId):[],
  payoutStatus:pay.data?.review_status||'',readable:[],editable:[]}
}
export function present(data:Workspace):Workspace{
 const readable=data.plan.steps.filter(s=>canRead(data,s)).map(s=>s.id)
 const editable=data.plan.steps.filter(s=>canWork(data,s)).map(s=>s.id)
 const steps=data.plan.steps.map(s=>readable.includes(s.id)?{
  ...s,files:s.files.map(f=>({...f,path:''})),signature:s.signature?{...s.signature,actor:''}:undefined
 }:{id:s.id,title:s.title,kind:s.kind,due:s.due,state:s.state,assignee:s.assignee,assigneeId:'',required:s.required,link:'',instructions:'',answers:{},files:[],comments:[]})
 const events=data.plan.events.filter(e=>!e.stepId||readable.includes(e.stepId))
 return {...data,participants:data.platform?data.participants:[],readable,editable,plan:{...data.plan,steps,events}}
}
