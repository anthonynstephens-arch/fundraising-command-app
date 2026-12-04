import {NextResponse} from 'next/server'
import {cookies} from 'next/headers'
import {createAdminClient} from '@/lib/supabase/admin'
import {viewAsOwner,viewAsIdentity,VIEW_AS_COOKIE} from '@/lib/portal/view-as'
export const dynamic='force-dynamic'
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}})
export async function GET(request:Request){
 if(!await viewAsOwner())return json({allowed:false},403)
 const preview=await viewAsIdentity()
 if(new URL(request.url).searchParams.get('users')!=='1')return json({allowed:true,preview:preview?{name:preview.name}:null})
 const db=createAdminClient()
 const [{data:pins,error:pe},{data:members,error:me},{data:orgs,error:oe},{data:admins,error:ae}]=await Promise.all([
 db.from('portal_pin_credentials').select('id,display_name,organization_id,role').eq('active',true).order('display_name'),
 db.from('organization_members').select('user_id,organization_id,role'),
 db.from('organizations').select('id,name').eq('is_active',true),
 db.from('platform_admins').select('user_id').eq('is_active',true)])
 if(pe||me||oe||ae)return json({error:'Unable to load users.'},500)
 const names=new Map((orgs||[]).map(o=>[o.id,o.name])),adminIds=new Set((admins||[]).map(a=>a.user_id))
 const users:Array<{id:string;name:string;organization:string;role:string;organizationId:string}>=[]
 const {data:bindings,error:be}=await db.from('platform_admin_pin_credentials').select('credential_id')
 if(be)return json({error:'Unable to verify user accounts.'},500)
 const bound=new Set((bindings||[]).map(b=>b.credential_id))
 for(const p of pins||[])if(names.has(p.organization_id)&&!bound.has(p.id))users.push({id:'pin:'+p.id,name:p.display_name,organization:String(names.get(p.organization_id)),organizationId:p.organization_id,role:p.role})
 const wanted=new Set((members||[]).filter(m=>names.has(m.organization_id)&&!adminIds.has(m.user_id)).map(m=>m.user_id))
 for(let page=1;wanted.size&&page<=20;page++){
  const {data,error}=await db.auth.admin.listUsers({page,perPage:1000})
  if(error)return json({error:'Unable to load user names.'},500)
  for(const user of data.users)if(wanted.has(user.id)){
   const grants=(members||[]).filter(m=>m.user_id===user.id&&names.has(m.organization_id))
   const first=grants[0];users.push({id:'user:'+user.id,name:user.user_metadata?.full_name||user.email||'Email user',organization:grants.map(g=>names.get(g.organization_id)).join(', '),organizationId:first.organization_id,role:first.role});wanted.delete(user.id)
  }
  if(data.users.length<1000)break
 }
 users.sort((a,b)=>a.name.localeCompare(b.name))
 return json({allowed:true,users,preview:preview?{name:preview.name}:null})
}
export async function POST(request:Request){
 if(!await viewAsOwner())return json({error:'Owner access required.'},403)
 const body=await request.json().catch(()=>null)
 if(!body||typeof body.target!=='string'||!/^(pin|user):[0-9a-f-]{36}$/.test(body.target))return json({error:'Select a user.'},400)
 // Reuse the server-generated list so a forged ID cannot select an admin or inactive account.
 const listing=await GET(new Request(new URL('/api/admin/view-as?users=1',request.url)))
 const result=await listing.json()
 const selected=result.users?.find((u:any)=>u.id===body.target)
 if(!selected)return json({error:'This user is unavailable for preview.'},403)
 const jar=await cookies()
 jar.delete('fundraiser_pin_collection')
 jar.set(VIEW_AS_COOKIE,body.target,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:1800})
 return json({url:'/portal?org='+encodeURIComponent(selected.organizationId)})
}
export async function DELETE(){
 // Clearing a preview never creates access and must remain possible after session expiry.
 const jar=await cookies();jar.delete(VIEW_AS_COOKIE);jar.delete('fundraiser_pin_collection')
 return json({url:'/dashboard'})
}
