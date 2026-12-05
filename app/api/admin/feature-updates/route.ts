import {NextResponse} from 'next/server'
import {requirePlatformAdmin} from '@/lib/admin/require-platform-admin'
import {createAdminClient} from '@/lib/supabase/admin'
import {featureUpdateInput,uuidPattern} from '@/lib/updates/feature-updates'
export const dynamic='force-dynamic'
export async function GET(){
 const gate=await requirePlatformAdmin()
 if(!gate.ok)return NextResponse.json({error:'Platform administrator access is required.'},{status:gate.status})
 const db=createAdminClient()
 const [updates,organizations]=await Promise.all([db.from('platform_feature_updates').select('*').order('created_at',{ascending:false}).limit(200),db.from('organizations').select('id,name').eq('is_active',true).order('name')])
 if(updates.error||organizations.error)return NextResponse.json({error:'Unable to load feature updates.'},{status:503})
 return NextResponse.json({updates:updates.data,organizations:organizations.data},{headers:{'Cache-Control':'no-store'}})
}
async function save(request:Request,editing:boolean){
 if(request.headers.get('origin')!==new URL(request.url).origin)return NextResponse.json({error:'Invalid origin.'},{status:403})
 const gate=await requirePlatformAdmin()
 if(!gate.ok)return NextResponse.json({error:'Platform administrator access is required.'},{status:gate.status})
 try{
  if(Number(request.headers.get('content-length')||0)>24000)return NextResponse.json({error:'Update is too long.'},{status:413})
  const input=await request.json(),fields=featureUpdateInput(input)
  if(!fields)return NextResponse.json({error:'Enter a title (up to 140 characters), message (up to 4,000 characters), update type, and audience.'},{status:400})
  const db=createAdminClient()
  if(fields.organization_id){const {data:org,error}=await db.from('organizations').select('id').eq('id',fields.organization_id).eq('is_active',true).maybeSingle();if(error||!org)return NextResponse.json({error:'Choose an active department.'},{status:400})}
  const now=new Date().toISOString()
  if(editing){
   if(typeof input.id!=='string'||!uuidPattern.test(input.id)||typeof input.expectedUpdatedAt!=='string')return NextResponse.json({error:'Invalid update.'},{status:400})
   const {data:existing,error:readError}=await db.from('platform_feature_updates').select('id,status,published_at').eq('id',input.id).maybeSingle()
   if(readError)return NextResponse.json({error:'Unable to load this update.'},{status:503})
   if(!existing)return NextResponse.json({error:'Update not found.'},{status:404})
   const {data,error}=await db.from('platform_feature_updates').update({...fields,updated_at:now,published_at:fields.status==='published'?(existing.published_at||now):existing.published_at}).eq('id',input.id).eq('updated_at',input.expectedUpdatedAt).select('*').maybeSingle()
   if(error)return NextResponse.json({error:'Unable to save this update.'},{status:503})
   if(!data)return NextResponse.json({error:'This update changed in another session. Reload it before saving.'},{status:409})
   return NextResponse.json({update:data})
  }
  const {data,error}=await db.from('platform_feature_updates').insert({...fields,created_by:gate.user.id,published_at:fields.status==='published'?now:null}).select('*').single()
  if(error)return NextResponse.json({error:'Unable to save this update.'},{status:503})
  return NextResponse.json({update:data},{status:201})
 }catch{return NextResponse.json({error:'Unable to save this update.'},{status:400})}
}
export async function POST(request:Request){return save(request,false)}
export async function PATCH(request:Request){return save(request,true)}
