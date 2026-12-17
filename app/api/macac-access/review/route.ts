import {createHash} from 'node:crypto'
import {after} from 'next/server'
import {createAdminClient} from '@/lib/supabase/admin'
import {deliverMacacNotices} from '@/lib/portal/macac-access-mail'

export const maxDuration=60
const reply=(data:object,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}})
export async function POST(req:Request){
 const origin=req.headers.get('origin')
 if(origin!==new URL(req.url).origin&&!(origin==='null'&&req.headers.get('sec-fetch-site')==='same-origin'))
  return reply({error:'Open your private review link.'},403)
 if(req.headers.get('content-type')?.split(';')[0]!=='application/json'||Number(req.headers.get('content-length'))>2048)
  return reply({error:'Invalid review request.'},400)
 const body=await req.json().catch(()=>null)
 const token=body?.token,action=body?.action
 const role=action==='approve'?body?.role:'viewer'
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||!['preview','approve','deny'].includes(action)||!['viewer','manager','admin'].includes(role))
  return reply({error:'Invalid review request.'},400)
 try{
  const {data,error}=await createAdminClient().rpc('decide_macac_access',{
   p_digest:createHash('sha256').update(token).digest('hex'),p_action:action,p_role:role
  })
  if(error)return reply({error:'Unable to check this request. Try again shortly.'},503)
  if(!data)return reply({error:'This review link is expired or has already been used.'},410)
  if(action==='preview')return reply({request:data})
  if(data.ok!==true||!data.id)return reply({error:'Could not confirm your decision.'},503)
  after(async()=>{await deliverMacacNotices(data.id)})
  return reply({ok:true})
 }catch{return reply({error:'Unable to check this request. Try again shortly.'},503)}
}
