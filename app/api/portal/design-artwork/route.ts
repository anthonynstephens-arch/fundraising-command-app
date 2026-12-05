import {NextResponse} from 'next/server'
import {suggestedPlacement} from '@/lib/artwork/placement'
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
  const body=await request.json()
  const staging=access.db.storage.from('pending-store-artwork')
  if(body.action==='prepare'){
    const key=org+'/'+randomUUID()+'.png'
    const result=await staging.createSignedUploadUrl(key)
    return result.data?NextResponse.json({key,url:result.data.signedUrl}):fail('Could not start upload.',503)
  }
  const key=String(body.key||'')
  const name=String(body.name||'').trim()
  if(body.action!=='save'||!name||name.length>180||!key.startsWith(org+'/')||!/^([0-9a-f-]{36})\/([0-9a-f-]{36})\.png$/.test(key))return fail('Invalid artwork.',400)
  const note=String(body.placementNote||'').trim().slice(0,300)
  const width=Number(body.printWidth||10)
  if(!Number.isFinite(width)||width<0.25||width>24)return fail('Print width must be between 0.25 and 24 inches.',400)
  const result=await staging.download(key)
  if(!result.data)return fail('Upload missing. Try again.',400)
  const storage=access.db.storage.from('store-designer-artwork')
  const finalKey=org+'/'+randomUUID()+'.png'
  try{
    const bytes=Buffer.from(await result.data.arrayBuffer())
    if(!bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))return fail('Invalid PNG artwork.',400)
    const upload=await storage.upload(finalKey,bytes,{contentType:'image/png',upsert:false})
    if(upload.error)return fail('Unable to store artwork.',503)
    const url=storage.getPublicUrl(finalKey).data.publicUrl
    const graphics=access.db.from('organization_graphics')
    const saved=body.graphicId
      ? await graphics.update({url}).eq('organization_id',org).eq('id',body.graphicId).is('deleted_at',null).select('id').single()
      : await graphics.insert({organization_id:org,name,collection_name:body.collectionName||null,placement_note:note,garment_placement:suggestedPlacement(note),print_width_inches:width,storefront_enabled:organization.slug==='play-manakoa',url,created_by:access.actorId})
    if(saved.error){await storage.remove([finalKey]);return fail('Unable to save artwork.',400)}
    return NextResponse.json({ok:true})
  }finally{await staging.remove([key])}
}
