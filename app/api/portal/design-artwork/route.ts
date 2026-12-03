import {NextResponse} from 'next/server'
import {randomUUID} from 'node:crypto'
import {authorizeCampaignManagement} from '@/lib/portal/authorize-campaign'
import {productBuilderBrand} from '@/lib/branding/product-builder'

export async function POST(request:Request){
  const fail=(error:string,status:number)=>NextResponse.json({error},{status})
  if(request.headers.get('origin')!==new URL(request.url).origin)return fail('Invalid origin.',403)
  const query=new URL(request.url).searchParams
  const org=query.get('organizationId')||''
  const access=await authorizeCampaignManagement(query.get('campaignId')||'',org)
  if(!access.ok)return fail(access.error,access.status)
  const {data:organization}=await access.db.from('organizations').select('slug').eq('id',org).eq('is_active',true).single()
  if(!organization||!productBuilderBrand(organization.slug))return fail('Designer unavailable.',403)
  const form=await request.formData()
  const file=form.get('file'),name=String(form.get('name')||'').trim()
  if(!(file instanceof File)||file.size===0||file.size>4_000_000||!name||name.length>180)return fail('Choose an image under 4 MB and give it a name.',400)
  const bytes=Buffer.from(await file.arrayBuffer())
  let ext=''
  if(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))ext='png'
  if(bytes.subarray(0,3).equals(Buffer.from('ffd8ff','hex')))ext='jpeg'
  if(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP')ext='webp'
  if(!ext)return fail('Use a PNG, JPEG or WebP image.',400)
  const storage=access.db.storage.from('store-designer-artwork')
  const key=org+'/'+randomUUID()+'.'+ext
  const upload=await storage.upload(key,bytes,{contentType:'image/'+ext,upsert:false})
  if(upload.error)return fail('Artwork upload failed.',503)
  const saved=await access.db.from('organization_graphics').insert({organization_id:org,name,collection_name:String(form.get('collectionName')||'').trim()||null,url:storage.getPublicUrl(key).data.publicUrl,created_by:access.actorId})
  if(saved.error){await storage.remove([key]);return fail('Unable to save artwork.',503)}
  return NextResponse.json({ok:true})
}
