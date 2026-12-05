import {NextResponse} from 'next/server'
import {authorizeCampaignManagement,authorizeCampaignStorefrontEditing} from '@/lib/portal/authorize-campaign'
import {safePublicUrl,validateBrand,validateGraphic} from '@/lib/marketing/studio'
import {randomUUID} from 'node:crypto'
const origin='https://www.fundraisercommand.com'
const share=(code:string)=>origin+'/m/'+code
const uuid=(id:unknown)=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
function fail(error:string,status=400){return NextResponse.json({error},{status})}
async function context(org:string,campaign:string,write=false){
 const a=await (write?authorizeCampaignManagement:authorizeCampaignStorefrontEditing)(campaign,org)
 if(!a.ok)return a
 const {data,error}=await a.db.from('campaigns').select('public_store_url,slug,status,organizations(slug)').eq('id',campaign).eq('organization_id',org).single()
 if(error)throw error
 const organization:any=Array.isArray(data.organizations)?data.organizations[0]:data.organizations
 const fallback=organization?.slug==='play-manakoa'?'/stores/play-manakoa/'+(data.slug==='manakoa-flag-football'?'flag-football':'volleyball'):'/fundraisers/'+data.slug
 let defaultUrl=origin+fallback;try{if(data.public_store_url)defaultUrl=safePublicUrl(data.public_store_url)}catch{}
 return {...a,defaultUrl}
}
export async function GET(req:Request){try{
 const q=new URL(req.url).searchParams,org=q.get('organizationId')||'',campaign=q.get('campaignId')||''
 const a=await context(org,campaign);if(!a.ok)return fail(a.error,a.status)
 const [links,activity,templates,settings,counts,manage]=await Promise.all([
 a.db.from('marketing_tracking_links').select('id,channel,code,label,target_url,enabled,created_at').eq('campaign_id',campaign).eq('organization_id',org).order('created_at',{ascending:false}).limit(200),
 a.db.from('marketing_activity').select('id,action,label,created_at').eq('campaign_id',campaign).order('created_at',{ascending:false}).limit(30),
 a.db.from('marketing_templates').select('id,name,kind,content,metadata,updated_at').eq('campaign_id',campaign).eq('organization_id',org).order('updated_at',{ascending:false}).limit(200),
 a.db.from('marketing_studio_settings').select('settings,updated_at').eq('campaign_id',campaign).eq('organization_id',org).maybeSingle(),
 a.db.rpc('marketing_link_counts',{p_campaign:campaign}),
 authorizeCampaignManagement(campaign,org)])
 for(const result of [links,activity,templates,settings,counts])if(result.error)throw result.error
 const totals=new Map((counts.data||[]).map((r:any)=>[r.tracking_link_id,Number(r.clicks)]))
 return NextResponse.json({links:(links.data||[]).map((l:any)=>({...l,share_url:share(l.code),clicks:totals.get(l.id)||0})),activity:activity.data||[],templates:templates.data||[],settings:settings.data?.settings||null,settingsUpdatedAt:settings.data?.updated_at||null,canEdit:manage.ok,defaultUrl:a.defaultUrl},{headers:{'Cache-Control':'no-store'}})
}catch(error){console.error('Marketing read failed',error);return fail('Unable to load marketing data. Please retry.',503)}}
export async function POST(req:Request){try{
 if(req.headers.get('origin')!==new URL(req.url).origin)return fail('Invalid request origin.',403)
 if(Number(req.headers.get('content-length')||0)>50000)return fail('Request too large.',413)
 const body=await req.json();if(JSON.stringify(body).length>50000)return fail('Request too large.',413)
 const org=String(body.organizationId||''),campaign=String(body.campaignId||'')
 const a=await context(org,campaign,true);if(!a.ok)return fail(a.error,a.status)
 const userId=a.actorId.startsWith('pin:')?null:a.actorId
 const log=async(action:string,label:string)=>{const r=await a.db.from('marketing_activity').insert({organization_id:org,campaign_id:campaign,user_id:userId,action,label,metadata:{actor:a.actorId}});if(r.error)console.error('Marketing activity not recorded')}
 if(body.action==='prepare_asset'){
  if(!['image/png','image/jpeg','image/webp'].includes(body.contentType))return fail('Upload a PNG, JPEG, or WebP image.')
  const storage=a.db.storage.from('marketing-assets'),key=org+'/'+campaign+'/'+randomUUID()+({"image/png":'.png',"image/jpeg":'.jpg',"image/webp":'.webp'} as Record<string,string>)[body.contentType]
  const result=await storage.createSignedUploadUrl(key)
  if(result.error)throw result.error
  return NextResponse.json({uploadUrl:result.data.signedUrl,url:storage.getPublicUrl(key).data.publicUrl})
 }
 if(body.action==='save_settings'){
  const settings=validateBrand(body.settings)
  const result=await a.db.from('marketing_studio_settings').upsert({campaign_id:campaign,organization_id:org,settings,updated_by:a.actorId,updated_at:new Date().toISOString()},{onConflict:'campaign_id'})
  if(result.error)throw result.error;await log('brand_saved','Updated campaign marketing brand');return NextResponse.json({ok:true,settings})
 }
 if(body.action==='tracking_link'||body.action==='update_link'){
  const channel=String(body.channel||'').toLowerCase();if(!['facebook','instagram','email','qr','sms','website','other'].includes(channel))return fail('Choose a valid channel.')
  const label=typeof body.label==='string'?body.label.trim().slice(0,100):''
  const target=safePublicUrl(body.targetUrl||a.defaultUrl),allowed=new Set([new URL(a.defaultUrl).hostname,'fundraisercommand.com','www.fundraisercommand.com','detroitdecalandapparel.com','www.detroitdecalandapparel.com'])
  if(!allowed.has(new URL(target).hostname))return fail('Use your connected store domain or a Fundraiser Command storefront.')
  if(new URL(target).pathname.startsWith('/m/'))return fail('Use a storefront or product URL, not another short link.')
  const values={channel,label:label||channel+' link',target_url:target,enabled:body.enabled!==false}
  let result
  if(body.action==='update_link'){
   if(!uuid(body.id))return fail('Choose an existing link.')
   result=await a.db.from('marketing_tracking_links').update(values).eq('id',body.id).eq('campaign_id',campaign).eq('organization_id',org).select('*').maybeSingle()
  }else{
   const custom=typeof body.code==='string'?body.code.trim().toLowerCase():''
   if(custom&&!/^[a-z0-9][a-z0-9-]{2,39}$/.test(custom))return fail('Short codes need 3–40 letters, numbers, or hyphens.')
   const limit=await a.db.from('marketing_tracking_links').select('id',{count:'exact',head:true}).eq('campaign_id',campaign);if(limit.error)throw limit.error;if((limit.count||0)>=200)return fail('This campaign has reached its 200-link limit.')
   result=await a.db.from('marketing_tracking_links').insert({...values,campaign_id:campaign,organization_id:org,code:custom||randomUUID().replaceAll('-','').slice(0,10),created_by:userId}).select('*').single()
  }
  if(result.error?.code==='23505')return fail('That short code is already in use. Choose another.',409)
  if(result.error)throw result.error;if(!result.data)return fail('Link not found in this campaign.',404)
  await log('link_saved',values.label);return NextResponse.json({ok:true,link:{...result.data,share_url:share(result.data.code)}})
 }
 if(body.action==='save_template'){
  const name=typeof body.name==='string'?body.name.trim():'',content=typeof body.content==='string'?body.content.trim():''
  if(!name||name.length>100||!content||content.length>8000)return fail('Give this post a name and up to 8,000 characters of copy.')
  const m=body.metadata||{},plannedAt=m.plannedAt?String(m.plannedAt):''
  if(plannedAt&&!Number.isFinite(Date.parse(plannedAt)))return fail('Choose a valid planned date.')
  const metadata={platform:['Facebook','Instagram','Email','SMS','LinkedIn'].includes(m.platform)?m.platform:'Facebook',status:['draft','ready','shared'].includes(m.status)?m.status:'draft',plannedAt,graphic:validateGraphic(m.graphic),brand:validateBrand(m.brand)}
  const values={name,kind:'social',content,metadata,updated_at:new Date().toISOString()}
  let result
  if(body.id){if(!uuid(body.id))return fail('Choose a saved post.');result=await a.db.from('marketing_templates').update(values).eq('id',body.id).eq('campaign_id',campaign).eq('organization_id',org).select('*').maybeSingle()}
  else result=await a.db.from('marketing_templates').insert({...values,campaign_id:campaign,organization_id:org,user_id:userId}).select('*').single()
  if(result.error)throw result.error;if(!result.data)return fail('Post not found in this campaign.',404)
  await log('post_saved',name);return NextResponse.json({ok:true,template:result.data})
 }
 if(body.action==='delete_template'){
  if(!uuid(body.id))return fail('Choose a saved post.')
  const result=await a.db.from('marketing_templates').delete().eq('id',body.id).eq('campaign_id',campaign).eq('organization_id',org).select('id').maybeSingle()
  if(result.error)throw result.error;if(!result.data)return fail('Post not found in this campaign.',404)
  await log('post_deleted','Deleted saved marketing post');return NextResponse.json({ok:true})
 }
 if(body.action==='activity'){
  await log(String(body.event||'activity').slice(0,60),String(body.label||'').slice(0,180));return NextResponse.json({ok:true})
 }
 return fail('Unknown marketing action.')
}catch(error){console.error('Marketing write failed',error);return fail(error instanceof Error&&/HTTPS|URL|public/.test(error.message)?error.message:'Unable to save this change. Please retry.',400)}}
