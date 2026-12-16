import {randomUUID} from 'node:crypto'
import sharp from 'sharp'
import {NextResponse} from 'next/server'
import {authorizeCampaignManagement} from '@/lib/portal/authorize-campaign'
import {createAdminClient} from '@/lib/supabase/admin'
import {designStore} from '@/lib/customer-design/store'
import {productBuilderBrand} from '@/lib/branding/product-builder'
import {printBucket} from '@/lib/prints/assets'

const fail=(error:string,status=400)=>NextResponse.json({error},{status})
export async function POST(req:Request){
  try{
    const url=new URL(req.url), q=url.searchParams
    if(req.headers.get('origin')!==url.origin)return fail('Invalid origin.',403)
    let org=''
    const db=createAdminClient()
    if(q.has('slug')){
      const store=await designStore(q.get('slug')||'')
      if(!store)return fail('Store unavailable.',403)
      if(store.approvedArtworkOnly&&q.get('role')==='art')return fail('Choose a logo approved by this store.',403)
      org=store.organization_id
    }else{
      org=q.get('organizationId')||''
      const access=await authorizeCampaignManagement(q.get('campaignId')||'',org)
      if(!access.ok)return fail(access.error,access.status)
      const {data}=await db.from('organizations').select('slug').eq('id',org).eq('is_active',true).single()
      if(!data||!productBuilderBrand(data.slug))return fail('Designer unavailable.',403)
    }
    const role=q.get('role')
    if(role!=='art'&&role!=='proof')return fail('Choose artwork or a preview.')
    const pending=db.storage.from('pending-store-artwork')
    // Large artwork bypasses the serverless request limit. Only sanitized
    // raster data is ever copied out of the private staging bucket.
    const prefix=org+'/prints/'
    if(role==='art'&&q.has('prepare')){
      const key=prefix+randomUUID()+'.png'
      const signed=await pending.createSignedUploadUrl(key)
      if(!signed.data)return fail('Unable to start the upload.',503)
      return NextResponse.json({key,url:signed.data.signedUrl})
    }
    const key=q.get('key')
    let bytes:Buffer
    if(key){
      if(role!=='art'||!key.startsWith(prefix)||!/^[a-f0-9-]{36}\.png$/.test(key.slice(prefix.length)))return fail('Invalid file.')
      const result=await pending.download(key)
      if(!result.data)return fail('Upload missing. Try again.')
      try{bytes=Buffer.from(await result.data.arrayBuffer())}
      finally{await pending.remove([key])}
    }else{
      if(Number(req.headers.get('content-length'))>4000000)return fail('Choose a smaller file.',413)
      bytes=Buffer.from(await req.arrayBuffer())
      if(bytes.length>4000000)return fail('Choose a smaller file.',413)
    }
    const proof=role==='proof'
    let output:Buffer
    try{
      const source=sharp(bytes,{limitInputPixels:proof?4000000:36000000,failOn:'error'})
      const meta=await source.metadata()
      if(!['png','jpeg','webp'].includes(meta.format)|| (meta.pages||1)>1)return fail('Choose a still PNG, JPG or WebP image.')
      if(proof&&(meta.width!==1400||meta.height!==1400))return fail('Generate a new preview.')
      output=await (proof?source.jpeg({quality:94,chromaSubsampling:'4:4:4'}):source.rotate().png()).toBuffer()
    }catch{return fail('Use a readable image of up to 36 megapixels.')}
    if(output.length>52428800)return fail('Use a smaller piece of artwork.',413)
    const path=prefix+role+'/'+randomUUID()+(proof?'.jpg':'.png')
    const bucket=db.storage.from(printBucket)
    const upload=await bucket.upload(path,output,{contentType:proof?'image/jpeg':'image/png',upsert:false,cacheControl:'31536000'})
    if(upload.error)return fail('Unable to save the print file. Try again.',503)
    return NextResponse.json({url:bucket.getPublicUrl(path).data.publicUrl})
  }catch{return fail('Unable to upload your design. Try again.',503)}
}
