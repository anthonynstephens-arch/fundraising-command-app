import 'server-only'
import {emmettStoreMember} from './emmett-access'
import {EMMETT_SLUG} from '@/lib/branding/product-builder'
import {createHmac,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto'
import {cookies} from 'next/headers'
import {createAdminClient} from '@/lib/supabase/admin'
export const cookieName=(id:string)=>'fc_store_'+id
export async function storeSettings(id:string){
 const {data,error}=await createAdminClient().from('store_password_settings').select('required,password_hash,revision').eq('organization_id',id).maybeSingle()
 if(error)throw error
 return data
}
export function hashPassword(password:string){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(password,salt,64).toString('hex')}
export function verifyPassword(password:string,hash:string){const [salt,key]=hash.split(':');if(!salt||!key)return false;const a=Buffer.from(key,'hex'),b=scryptSync(password,salt,64);return a.length===b.length&&timingSafeEqual(a,b)}
export function accessToken(id:string,settings:{password_hash:string;revision:string},expires:number){return expires+'.'+createHmac('sha256',settings.password_hash).update(id+':'+settings.revision+':'+expires).digest('hex')}
export async function storeAllowed(id:string,slug?:string){if(slug===EMMETT_SLUG)return !!await emmettStoreMember();const settings=await storeSettings(id);if(!settings?.required)return true;if(!settings.password_hash)return false;const token=(await cookies()).get(cookieName(id))?.value||'';const expires=Number(token.split('.')[0]);if(!Number.isSafeInteger(expires)||expires<=Date.now())return false;const expected=accessToken(id,{password_hash:settings.password_hash,revision:settings.revision},expires);const a=Buffer.from(token),b=Buffer.from(expected);return a.length===b.length&&timingSafeEqual(a,b)}
export async function campaignStoreLock(slug:string){const {data,error}=await createAdminClient().from('campaigns').select('organization_id,organization:organizations(name,logo_url)').eq('slug',slug).maybeSingle();if(error)throw error;if(!data||await storeAllowed(data.organization_id))return null;const org:any=Array.isArray(data.organization)?data.organization[0]:data.organization;return {slug,name:org?.name||'Private store',logo:org?.logo_url||null}}
