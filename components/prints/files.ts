export type Graphic={id?:string;name:string;url:string;file?:Blob}
export async function readResult(response:Response){
  const data=await response.json().catch(()=>null)
  if(!data||!response.ok||data.error)throw Error(data?.error||'Unable to save your changes. Please try again.')
  return data
}

export function sendJSON(url:string,body:unknown,signal?:AbortSignal){
  return fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal}).then(readResult)
}

export function encode(canvas:HTMLCanvasElement,format='image/png'){
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Unable to create a print file.')),format,.97))
}

export async function openFile(file:File){
  if(!['image/png','image/jpeg','image/webp','image/svg+xml'].includes(file.type))throw Error('Choose a PNG, JPG, WebP or SVG file.')
  if(file.size>25*1024*1024)throw Error('Choose an image of up to 25 MB.')
  const url=URL.createObjectURL(file)
  try{
    const img=new Image()
    img.src=url
    await img.decode().catch(()=>{throw Error('Unable to read this image. Please try another file.')})
    const vector=file.type==='image/svg+xml'
    const scale=vector?4096/Math.max(img.naturalWidth,img.naturalHeight):1
    const w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale))
    if(!Number.isFinite(w*h)||w*h>36000000)throw Error('Use an image of up to 36 megapixels.')
    if(!vector&&(file.size<=4000000||file.type==='image/png'))return file
    // Use SVG only as an image. Never serve executable user markup.
    const canvas=document.createElement('canvas')
    canvas.width=w;canvas.height=h
    const ctx=canvas.getContext('2d')
    if(!ctx)throw Error('Unable to open this image.')
    ctx.drawImage(img,0,0,w,h)
    const png=await encode(canvas)
    if(png.size>52428800)throw Error('Please reduce the resolution of this file.')
    return png
  }finally{URL.revokeObjectURL(url)}
}

export async function uploadPrint(params:string,role:'art'|'proof',file:Blob):Promise<string>{
  const endpoint='/api/print-assets?'+params+'&role='+role
  if(file.size>4000000&&role==='art'){
    const {key,url}=await sendJSON(endpoint+'&prepare=1',{})
    const result=await fetch(url,{method:'PUT',headers:{'Content-Type':'image/png'},body:file})
    if(!result.ok)throw Error('Artwork upload failed. Try a smaller image.')
    return (await sendJSON(endpoint+'&key='+encodeURIComponent(key),{})).url
  }
  return (await readResult(await fetch(endpoint,{method:'POST',body:file}))).url
}
