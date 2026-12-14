export const printBucket = 'store-designer-artwork'
export function printAsset(value:unknown, role:'art'|'proof', orgId:string) {
  if (typeof value!=='string' || value.length>512 || !orgId) throw Error('Choose valid print files.')
  const origin=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin
  const prefix=origin+'/storage/v1/object/public/'+printBucket+'/'+orgId+'/prints/'+role+'/'
  const extension=role==='proof'?'jpg':'png'
  const name=value.slice(prefix.length)
  if(!value.startsWith(prefix) || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg)$/.test(name) || !name.endsWith('.'+extension))
    throw Error('Use artwork and previews saved through this store’s designer.')
  return value
}

// A correctly formatted path alone is not proof of a completed upload.
// Only check sanitized immutable files on this project's public storage origin.
export async function checkPrintFile(value:string,role:'art'|'proof',orgId:string) {
  const url=printAsset(value,role,orgId)
  const file=await fetch(url,{method:'HEAD',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)})
  if(!file.ok||!file.headers.get('content-type')?.startsWith(role==='art'?'image/png':'image/jpeg'))
    throw Error('This print file is unavailable. Upload it again.')
  return url
}
