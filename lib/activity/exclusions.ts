// Verified account and the platform-bound owner PIN credential; never match a shared first name.
export const OWNER_ACTIVITY_EMAIL='anthony@detroitdecalandapparel.com'
export const OWNER_ACTIVITY_USER_ID='4e9109ee-b524-4fbd-bc77-e31e0a97b510'
export const OWNER_ACTIVITY_PIN_ID='be4c6af7-cda2-4c19-a0b5-11ad818a7efe'
export function isOwnerActivityIdentity(user:{id:string;email?:string|null}|null,pin:{credentialId:string}|null){
 return user?.id===OWNER_ACTIVITY_USER_ID||user?.email?.toLowerCase()===OWNER_ACTIVITY_EMAIL||pin?.credentialId===OWNER_ACTIVITY_PIN_ID
}
export function excludeOwnerActivity(query:any){
 return query.neq('actor_id',OWNER_ACTIVITY_USER_ID).neq('actor_id','pin:'+OWNER_ACTIVITY_PIN_ID).not('actor_name','ilike',OWNER_ACTIVITY_EMAIL)
}
