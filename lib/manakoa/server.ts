import {createAdminClient} from '@/lib/supabase/admin'
import {cookies} from 'next/headers'
import {createHash} from 'node:crypto'
import {defaults,type Program} from './players'
export const stores=['manakoa-volleyball','manakoa-flag-football']
export const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
export const cookie=(id:string)=>'__Host-mk-'+id
export const opts={secure:true,httpOnly:true,path:'/',sameSite:'lax' as const}
export async function member(store:string){
 const token=(await cookies()).get(cookie(store))?.value
 if(!token)return null
 const db=createAdminClient()
 const {data,error}=await db.from('mk_tokens').select('player').eq('token',digest(token)).eq('purpose','login').gt('expires',new Date().toISOString()).maybeSingle()
 if(error)throw error
 if(!data)return null
 const r=await db.from('mk_players').select('*').eq('store',store).eq('active',true).eq('id',data.player).maybeSingle()
 if(r.error)throw r.error
 return r.data
}
export async function plan(store:string):Promise<Program>{
 const {data,error}=await createAdminClient().from('mk_clubs').select('*').eq('store',store).maybeSingle()
 if(error)throw error
 return data||defaults
}
export async function ticket(store:string,items:any[],choices:Map<string,number>,products:Map<string,string>,params:URLSearchParams){
 const p=await member(store)
 const backs:Record<string,number>={}
 for(const item of items)if(item.back){
  const id=String(item.variantId)
  if(!p||p.id!==item.back||!p.graphic||!choices.has(id)||!Number.isInteger(item.quantity)||item.quantity<1)return false
  backs[id]=(backs[id]||0)+item.quantity
 }
 if(!p)return true
 const config=await plan(store)
 const ids=Object.keys(backs)
 if(ids.some(id=>backs[id]>choices.get(id)!||!config.products.includes(products.get(id)||'')))return false
 if(!config.enabled&&!ids.length)return true
 const {data,error}=await createAdminClient().from('mk_tickets').insert({player:p.id,store,rate:config.enabled?config.rate:0,basis:config.basis,
  variants:Object.fromEntries(choices),backs,graphic:ids.length?p.graphic:null}).select('id').single()
 if(error)throw error
 params.set('attributes[Manakoa reference]',data.id)
 if(ids.length)params.set('attributes[Player back print]',ids.map(id=>id+' x '+backs[id]).join(', '))
 return true
}
export function playerActor(p:{id:string,jersey:string,last_name:string},token:string){
 const h=digest('activity:'+token)
 return {actor_id:'player:'+p.id,actor_name:'#'+p.jersey+' '+p.last_name,auth_type:'storefront_badge',
 session:[h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20,32)].join('-')}
}
export async function activeActor(store:string){
 const p=await member(store)
 const token=(await cookies()).get(cookie(store))?.value
 return p&&token?playerActor(p,token):null
}
