import {headers} from 'next/headers'
import {requestMetadata} from '@/lib/activity/request-meta'
import {createClient} from '@/lib/supabase/server'
import {createAdminClient} from '@/lib/supabase/admin'
export async function recordSignIn(){
 const auth=await createClient(),{data:{user}}=await auth.auth.getUser();if(!user)return false
 const {data:{session}}=await auth.auth.getSession();if(!session)return false
 const claims=JSON.parse(Buffer.from(session.access_token.split('.')[1],'base64url').toString())
 if(claims.sub!==user.id||typeof claims.session_id!=='string')return false
 const db=createAdminClient()
 const {data,error}=await db.from('portal_user_sign_ins').upsert({user_id:user.id,session_id:claims.session_id},{onConflict:'session_id',ignoreDuplicates:true}).select('id').maybeSingle()
 if(error)throw error
 if(data){try{const {data:memberships}=await db.from('organization_members').select('organization_id').eq('user_id',user.id);const request_meta=requestMetadata(await headers());await db.from('portal_activity_log').insert((memberships?.length?memberships:[{organization_id:null}]).map(m=>({actor_id:user.id,actor_name:user.email||'Account user',auth_type:'account',organization_id:m.organization_id,kind:'sign_in',path:'/portal',detail:'Successful account sign-in',source:'server',request_meta})))}catch{console.error('Sign-in activity could not be recorded')}}
 return true
}
