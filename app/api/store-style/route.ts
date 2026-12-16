import {storePath} from '@/lib/store-style/model'
import sharp from 'sharp'
import {revalidatePath} from 'next/cache'
import {loadStudio,saveStudio,styleEditor,StudioError,uploadStyleImage} from '@/lib/store-style/server'

export const dynamic='force-dynamic'
export const runtime='nodejs'
const privateHeaders={'Cache-Control':'private, no-store'}
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:privateHeaders})
const fail=(error:string,status=400)=>reply({error},status)
const maxBytes=4*1024*1024
const sizeError='Choose an image smaller than 4 MB.'
const typeError='Choose a still PNG, JPEG or WebP image.'

async function prepareImage(file:File){
  if(!file.size||file.size>=maxBytes)throw new StudioError(413,sizeError)
  const bytes=Buffer.from(await file.arrayBuffer())
  // Reject vector markup and unsupported formats before handing content to a decoder.
  const format=bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'png':
    bytes.subarray(0,3).toString('hex')==='ffd8ff'?'jpeg':
    bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'?'webp':null
  if(!format||file.type!=='image/'+format)throw new StudioError(400,typeError)
  try{
    const source=sharp(bytes,{limitInputPixels:50000000,failOn:'warning'})
    const metadata=await source.metadata()
    if(metadata.format!==format||(metadata.pages??1)>1)throw new StudioError(400,typeError)
    // Apply EXIF orientation, then strip metadata (including location) on output.
    const convert=(edge:number,quality:number)=>source.clone().rotate()
      .resize(edge,edge,{fit:'inside',withoutEnlargement:true})
      .webp({quality,alphaQuality:100}).toBuffer()
    let output=await convert(2600,90)
    if(output.length>=maxBytes)output=await convert(2000,80)
    if(!output.length||output.length>=maxBytes)throw new StudioError(413,sizeError)
    return output
  }catch(e){
    if(e instanceof StudioError)throw e
    throw new StudioError(400,'This file could not be read. Try an image up to 50 megapixels.')
  }
}

export async function GET(req:Request){
  const params=new URL(req.url).searchParams
  const result=await loadStudio(params.get('organizationId')||'',params.get('campaignId')||'',params.get('home')==='1')
  return result.ok?reply({data:result.data}):fail(result.error,result.status)
}

export async function POST(req:Request){
  if(req.headers.get('origin')!==new URL(req.url).origin)return fail('Use the store editor to make changes.',403)
  const content=req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  const upload=content==='multipart/form-data'
  if(!upload&&content!=='application/json')return fail('Invalid submission.',415)
  const maxRequest=upload?maxBytes+100000:128000
  if(Number(req.headers.get('content-length')||0)>maxRequest)return fail(upload?sizeError:'Design submission too large.',413)
  let body
  try{
    if(upload)body=Object.fromEntries(await req.formData())
    else{
      const text=await req.text()
      if(Buffer.byteLength(text)>maxRequest)return fail('Design submission too large.',413)
      body=JSON.parse(text)
    }
  }catch{return fail('Check your submission and try again.')}
  if(!body||!(upload?body.action==='upload':body.action==='save'||body.action==='publish'))
    return fail('Unknown store editor action.')
  try{
    const editor=await styleEditor(body.organizationId,body.campaignId,body.home==='1')
    if(upload){
      if(!(body.file instanceof File))return fail(typeError)
      return reply(await uploadStyleImage(editor,await prepareImage(body.file)))
    }
    const publish=body.action==='publish'
    const data=await saveStudio(editor,body.revision,body.style,publish)
    if(publish){
      // A cache invalidation failure must never prompt a duplicate publish.
      try{revalidatePath(storePath(editor.page))}catch{console.warn('Storefront refresh was delayed.')}
    }
    return reply({data})
  }catch(e){
    if(e instanceof StudioError)return fail(e.message,e.status)
    return fail(upload?'The image could not be stored. Please try again.':'Save could not be confirmed. Reload the editor before trying again.',503)
  }
}
