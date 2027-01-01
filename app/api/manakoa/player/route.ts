import {requestMetadata} from '@/lib/activity/request-meta'
import {playerActor} from '@/lib/manakoa/server'
import {reserve,sync} from '@/lib/manakoa/redeem'
import {NextResponse} from 'next/server'
import {cookies} from 'next/headers'
import {randomBytes} from 'node:crypto'
import {createAdminClient} from '@/lib/supabase/admin'
import {storeAllowed} from '@/lib/public/store-password'
import {cookie,digest,opts,plan,member,stores} from '@/lib/manakoa/server'
import {dates,family} from '@/lib/manakoa/players'
const rand=()=>randomBytes(32).toString('hex')
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
export async function POST(req:Request){
 try{
  if(req.headers.get('origin')!==new URL(req.url).origin)return reply({},403)
  const b=await req.json(),store=String(b.store),db=createAdminClient()
  const {data:c}=await db.from('campaigns').select('slug,organization_id').eq('id',store).eq('status','active').maybeSingle()
  if(!c||!stores.includes(c.slug)||!await storeAllowed(c.organization_id,c.slug))return reply({},403)
  const jar=await cookies(),key=cookie(store)
  const tokens=()=>db.from('mk_tokens')
  const save=async (token:string,id:string,purpose:string,seconds:number)=>{
   const {error}=await tokens().insert({token:digest(token),player:id,purpose,expires:new Date(Date.now()+seconds*1000).toISOString()})
   if(error)throw error
  }
  const remove=async()=>{const t=jar.get(key)?.value;if(t)await tokens().delete().eq('token',digest(t));jar.delete(key)}
  const login=async(player:{id:string,jersey:string,last_name:string})=>{
   const id=player.id
   await remove()
   const token=rand()
   await save(token,id,'login',43200)
   const {session,...actor}=playerActor(player,token)
   const log=await db.from('portal_activity_log').insert({...actor,organization_id:c.organization_id,kind:'storefront_sign_in',path:'/stores/play-manakoa/'+c.slug.slice(8),detail:'Player signed in',context:c.slug,source:'server',request_meta:{...requestMetadata(req.headers,{sessionId:session}),campaign_id:store}})
   if(log.error)console.error('Player activity insert failed',log.error.code)
   jar.set(key,token,{...opts,maxAge:43200})
   return reply({ok:true})
  }
  if(b.action==='logout'){await remove();return reply({ok:true})}
  if(b.action==='pickup'||b.action==='cancel'){
   const p=await member(store)
   if(!p||p.id!==b.player)return reply({error:'Sign in again.'},403)
   if(b.action==='cancel'){
    if(!b.claim)return reply({},400)
    await sync(store,p.id,b.claim)
   }else if(!await reserve(store,p.id,b.reward,b.key,false))return reply({error:'Prize unavailable or insufficient balance.'},409)
   return reply({ok:true})
  }
  if(b.action==='me'){
   const p=await member(store),program=await plan(store)
   const info={name:program.program,currency:program.currency,rate:program.rate,basis:program.basis,enabled:program.enabled}
   if(!p)return reply({info})
   const {data,error}=await db.from('mk_earnings').select('points,placed_at').eq('player',p.id).eq('store',store).order('placed_at',{ascending:false})
   if(error)throw error
   const timeline=await db.from('mk_timeline').select('review,garment,variant,status,revision,feedback,created_at').eq('store',store).eq('player',p.id).order('id',{ascending:false}).limit(100)
   if(timeline.error)throw timeline.error
   await sync(store,p.id).catch(()=>{})
   const [options,claims,wallet]=await Promise.all([
    db.from('mk_rewards').select('*').eq('store',store).eq('active',true).order('cost'),
    db.from('mk_claims').select('id,cost,title,state,invoice,created_at').eq('store',store).eq('player',p.id).order('created_at',{ascending:false}),
    db.from('mk_wallet').select('balance').eq('id',p.id).eq('store',store).single()
   ])
   if(options.error||claims.error||wallet.error)throw Error()
   return reply({options:program.enabled?options.data:[],claims:claims.data,timeline:timeline.data,info,player:{id:p.id,jersey:p.jersey,last:p.last_name,hasGraphic:!!p.graphic,products:p.graphic?program.products:[],
    balance:Number(wallet.data.balance),history:data.filter(r=>r.points>0).slice(0,10)}})
  }
  const ip=req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-forwarded-for')?.split(',')[0]||'unknown'
  const limit=await db.rpc('mk_throttle',{k:digest(ip+store)})
  if(limit.error)throw limit.error
  if(!limit.data)return reply({error:'Too many attempts. Try again in 15 minutes.'},429)
  if(b.action!=='login')return reply({error:'Choose sign in.'},400)
  const dob=dates(String(b.dob).normalize('NFKC').replace(/\s/g,'')),last=family(String(b.last))
  if(!dob.length||!last||last.length>60)return reply({error:'Enter last name and birthday as MMDDYYYY.'},400)
  const {data,error}=await db.from('mk_players').select('id,jersey,last_name').eq('store',store).eq('active',true).eq('family',last).in('birthday',dob)
  if(error)throw error
  if(!data.length)return reply({error:'No active match in this store. Check the team, last name and birthday (MMDDYYYY).'},403)
  if(data.length===1)return await login(data[0])
  const jersey=String(b.jersey??'').trim()
  const matches=/^\d{1,4}$/.test(jersey)?data.filter(p=>Number(p.jersey)===Number(jersey)):[]
  if(matches.length!==1)return reply({jersey:true,error:'Enter your jersey number and all eight birthday digits to identify your account.'},403)
  return await login(matches[0])
 }catch{return reply({error:'Player access unavailable. Try again later.'},503)}
}