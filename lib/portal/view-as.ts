import 'server-only'
import type {User} from '@supabase/supabase-js'
import {cache} from 'react'
import {cookies} from 'next/headers'
import {createClient} from '@/lib/supabase/server'
import {createAdminClient} from '@/lib/supabase/admin'
export const VIEW_AS_COOKIE='fc_owner_view_as'
const OWNER_ID='4e9109ee-b524-4fbd-bc77-e31e0a97b510'
export const viewAsOwner=cache(async():Promise<User|null>=>{
 const auth=await createClient({ignoreViewAs:true})
 const {data:{user}}=await auth.auth.getUser()
 if(user?.id!==OWNER_ID)return null
 const db=createAdminClient()
 const {data,error}=await db.from('platform_admins').select('user_id').eq('user_id',user.id).eq('is_active',true).maybeSingle()
 if(error||!data)return null
 return user
})
type PreviewIdentity={kind:'pin';pin:any;user:null;name:string}|{kind:'user';pin:null;user:User;name:string}
export const viewAsIdentity=cache(async():Promise<PreviewIdentity|null>=>{
 const value=(await cookies()).get(VIEW_AS_COOKIE)?.value
 if(!value||!await viewAsOwner())return null
 const match=/^(pin|user):([0-9a-f-]{36})$/.exec(value)
 if(!match)return null
 const db=createAdminClient()
 if(match[1]==='pin'){
  const {data,error}=await db.from('portal_pin_credentials').select('id,organization_id,display_name,role,active,must_change_pin').eq('id',match[2]).eq('active',true).maybeSingle()
  if(error||!data)return null
  return {kind:'pin' as const,pin:data,user:null,name:data.display_name}
 }
 const {data:admin}=await db.from('platform_admins').select('user_id').eq('user_id',match[2]).eq('is_active',true).maybeSingle()
 if(admin)return null
 const {data,error}=await db.auth.admin.getUserById(match[2])
 if(error||!data.user)return null
 return {kind:'user' as const,pin:null,user:data.user,name:data.user.user_metadata?.full_name||data.user.email||'User'}
})
