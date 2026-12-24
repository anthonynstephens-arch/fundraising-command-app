import {emmettStoreMember} from '@/lib/public/emmett-access'
import {EMMETT_SLUG} from '@/lib/branding/product-builder'
import {NextResponse} from 'next/server'
import {createAdminClient} from '@/lib/supabase/admin'
import {createClient} from '@/lib/supabase/server'
import {getPortalPinSession} from '@/lib/pin-auth'
import {storeVisitScope} from '@/lib/activity/store-visitors'
import {requestMetadata} from '@/lib/activity/request-meta'
import {isOwnerActivityIdentity} from '@/lib/activity/exclusions'
import {createHash} from 'node:crypto'
const reply=(status:number)=>new NextResponse(null,{status,headers:{'Cache-Control':'no-store'}})
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin)return reply(403)
 if(Number(request.headers.get('content-length')||0)>6000)return reply(413)
 const body=await request.json()
 if(JSON.stringify(body).length>6000||!['view','action'].includes(body.kind)||typeof body.path!=='string'||body.path.length>500||typeof body.visitorId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.visitorId))return reply(400)
 const scope=storeVisitScope(body.path);if(!scope)return reply(400)
 const auth=await createClient(),[{data:{user}},pin]=await Promise.all([auth.auth.getUser(),getPortalPinSession()])
 if(isOwnerActivityIdentity(user,pin))return reply(204)
 const db=createAdminClient()
 let organizationId:string|null=null,campaignId:string|null=null
 if(scope.organizationSlug){const {data,error}=await db.from('organizations').select('id').eq('slug',scope.organizationSlug).eq('is_active',true).maybeSingle();if(error)throw error;organizationId=data?.id||null}
 else {const {data,error}=await db.from('campaigns').select('id,organization_id,organizations!inner(is_active)').eq('slug',scope.campaignSlug!).in('status',['active','completed']).eq('organizations.is_active',true).maybeSingle();if(error)throw error;organizationId=data?.organization_id||null;campaignId=data?.id||null}
 if(!organizationId)return reply(404)
 const meta=requestMetadata(request.headers,{...body.client,sessionId:body.visitorId})
 const client=createHash('sha256').update('store-visitors:'+(meta.ip||'unknown')).digest('hex')
 const {data:attempts,error:rateError}=await db.rpc('count_store_password_attempt',{p_org:organizationId,p_client:client,p_bucket:Math.floor(Date.now()/900000)})
 if(rateError)throw rateError;if(Number(attempts)>300)return reply(429)
 const utm=Object.fromEntries(['utm_source','utm_medium','utm_campaign'].map(k=>[k,typeof body.utm?.[k]==='string'?body.utm[k].slice(0,120):'']))
 const badgeName=scope.campaignSlug===EMMETT_SLUG?await emmettStoreMember():null
 const player=campaignId&&['manakoa-volleyball','manakoa-flag-football'].includes(scope.campaignSlug||'')?await (await import('@/lib/manakoa/server')).activeActor(campaignId):null
 const actor=player?{actor_name:player.actor_name,actor_id:player.actor_id,auth_type:player.auth_type}:badgeName?{actor_id:'emmett-storefront:'+badgeName,actor_name:badgeName,auth_type:'storefront_badge'}:user?{actor_id:user.id,actor_name:user.email||'Account visitor',auth_type:'account'}:pin?{actor_id:'pin:'+pin.credentialId,actor_name:pin.displayName||'PIN visitor',auth_type:'pin'}:{actor_id:'visitor:'+body.visitorId,actor_name:'Visitor '+body.visitorId.slice(0,8),auth_type:'visitor'}
 const {error}=await db.from('portal_activity_log').insert({...actor,organization_id:organizationId,kind:body.kind==='view'?'storefront_view':'storefront_action',path:body.path.split('?')[0],detail:player&&body.kind==='action'?'Player interaction':body.kind==='view'?scope.area:typeof body.detail==='string'?body.detail.slice(0,300):'Store interaction',context:scope.campaignSlug||scope.organizationSlug||'',source:'browser',request_meta:{...meta,session_id:player?.session??meta.session_id,campaign_id:campaignId,utm}})
 return reply(error?503:204)
}catch{return reply(400)}}
