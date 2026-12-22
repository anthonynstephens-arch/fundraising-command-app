import {reserve,sync} from '@/lib/manakoa/redeem'
import {NextResponse} from 'next/server'
import {cookies} from 'next/headers'
import {randomBytes,randomInt} from 'node:crypto'
import {createAdminClient} from '@/lib/supabase/admin'
import {emailTransport,emailSender} from '@/lib/portal/email-transport'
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
  const jar=await cookies(),key=cookie(store),device=key+'-device'
  const tokens=()=>db.from('mk_tokens')
  const save=async (token:string,id:string,purpose:string,seconds:number)=>{
   const {error}=await tokens().insert({token:digest(token),player:id,purpose,expires:new Date(Date.now()+seconds*1000).toISOString()})
   if(error)throw error
  }
  const remove=async()=>{const t=jar.get(key)?.value;if(t)await tokens().delete().eq('token',digest(t));jar.delete(key)}
  const login=async(id:string)=>{
   await remove()
   const token=rand()
   await save(token,id,'login',43200)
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
   return reply({options:program.enabled?options.data:[],claims:claims.data,timeline:timeline.data,info,player:{id:p.id,jersey:p.jersey,last:p.last_name,products:p.graphic?program.products:[],
    balance:Number(wallet.data.balance),history:data.filter(r=>r.points>0).slice(0,10)}})
  }
  const ip=req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-forwarded-for')?.split(',')[0]||'unknown'
  const limit=await db.rpc('mk_throttle',{k:digest(ip+store)})
  if(!limit.data)return reply({error:'Too many attempts. Try again in 15 minutes.'},429)
  if(b.action==='verify'){
   const nonce=jar.get(key+'-check')?.value
   const {data}=await tokens().delete().eq('token',digest(nonce+':'+String(b.code))).eq('purpose','check').gt('expires',new Date().toISOString()).select('player').maybeSingle()
   if(!data)return reply({error:'Code incorrect or expired.'},403)
   const trust=rand()
   await save(trust,data.player,'device',2592000)
   jar.set(device,trust,{...opts,maxAge:2592000})
   jar.delete(key+'-check')
   return login(data.player)
  }
  const dob=dates(String(b.dob)),last=family(String(b.last))
  if(!dob.length||!last||last.length>60)return reply({error:'Enter last name and birthday as MMDDYYYY.'},400)
  const {data}=await db.from('mk_players').select('id,parent_email,jersey').eq('store',store).eq('active',true).eq('family',last).in('birthday',dob)
  const matches=(data||[]).filter(p=>!b.jersey||p.jersey===String(b.jersey))
  const nonce=rand()
  jar.set(key+'-check',nonce,{...opts,maxAge:600})
  if(matches.length===1){
   const p=matches[0],trust=jar.get(device)?.value
   if(trust&&(await tokens().select('player').eq('player',p.id).eq('token',digest(trust)).eq('purpose','device').gt('expires',new Date().toISOString()).maybeSingle()).data)return login(p.id)
   const code=String(randomInt(100000,1000000))
   await save(nonce+':'+code,p.id,'check',600)
   const transport=emailTransport()
   try{await transport.sendMail({from:emailSender().from,to:p.parent_email,subject:'Manakoa player access',text:'Your Manakoa verification code is '+code+'. It expires in 10 minutes. Only enter it in the team store you opened. Ignore this email if you did not request it.'})}finally{transport.close()}
  }
  return reply({check:true})
 }catch{return reply({error:'Player access unavailable. Try again later.'},503)}
}