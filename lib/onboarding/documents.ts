import { randomUUID } from 'node:crypto'

// Called only after the onboarding route has authorized the organization,
// step and attachment. Never issue a public URL or accept a client storage key.
type Document = {path:string;name:string;size:number;type:string}
const bucket = 'onboarding-private'
const limit = 4 * 1024 * 1024
const formats = new Map([
  ['application/pdf','pdf'], ['image/png','png'], ['image/jpeg','jpg'],
  ['image/webp','webp'], ['image/svg+xml','svg']
])

function prefix(orgId:string, stepId:string) {
  if (typeof orgId !== 'string' || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(orgId) ||
      typeof stepId !== 'string' || !/^[a-z\d_-]{1,100}$/i.test(stepId)) throw Error('Invalid document location.')
  return orgId + '/' + stepId + '/'
}

function checkPath(orgId:string, stepId:string, path:string) {
  const folder = prefix(orgId,stepId)
  if (typeof path !== 'string' || !path.startsWith(folder) ||
      !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}\.(?:jpg|png|webp|pdf|svg)$/.test(path.slice(folder.length)))
    throw Error('Invalid document location.')
}

function checkMetadata(file:Pick<Document,'name'|'type'|'size'>) {
  if (!file || !Number.isInteger(file.size) || file.size <= 0 || file.size >= limit)
    throw Error('Choose a nonempty file smaller than 4 MB.')
  if (typeof file.name !== 'string' || file.name.length > 180 || file.name.startsWith('.') ||
      file.name !== file.name.trim() || /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069/\\:]/.test(file.name))
    throw Error('Use a short filename without folders or special control characters.')
  const ext = formats.get(file.type)
  const suffix = file.name.split('.').pop()?.toLowerCase()
  if (!ext || !file.name.includes('.') || (suffix !== ext && !(ext === 'jpg' && suffix === 'jpeg')))
    throw Error('Upload a PDF, PNG, JPEG, WebP or SVG with the matching file extension.')
  return ext
}

// Accept static vector artwork only. Reject unknown markup rather than trying
// to strip scripts from an active document. Keep original bytes for production.
const svgTags = new Set(('svg g defs symbol use title desc style path rect circle ellipse line polygon polyline ' +
  'text tspan clipPath mask linearGradient radialGradient stop').split(' '))
const svgAttrs = new Set(('id class style version xmlns xmlns:xlink x y x1 x2 y1 y2 cx cy r rx ry fx fy width height ' +
  'viewBox preserveAspectRatio transform d points fill fill-rule fill-opacity stroke stroke-width stroke-opacity ' +
  'stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset opacity clip-path ' +
  'clip-rule clipPathUnits mask maskUnits maskContentUnits offset gradientUnits gradientTransform spreadMethod ' +
  'stop-color stop-opacity font-family font-size font-style font-weight letter-spacing text-anchor alignment-baseline ' +
  'dominant-baseline dx dy type href xlink:href xml:space role aria-label aria-hidden focusable vector-effect').split(' '))

function staticPaint(value:string) {
  const plain = value.replace(/url\(\s*#[a-z\d_.:-]+\s*\)/gi,'')
  return !/[\\@&<>/]|url\s*\(|expression\s*\(|(?:javascript|data|https?|file|vbscript)\s*:/i.test(plain)
}

function staticSvg(bytes:Buffer) {
  let source:string
  try { source = new TextDecoder('utf-8',{fatal:true}).decode(bytes).trim() } catch { return false }
  source = source.replace(/^<\?xml\s+version=["']1\.[01]["'](?:\s+encoding=["']utf-8["'])?(?:\s+standalone=["'](?:yes|no)["'])?\s*\?>/i,'')
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]|<\?|<!(?!--)/.test(source)) return false
  const stack:string[] = []
  const open = /<([a-zA-Z]+)(?=[\s/>])/y
  const close = /<\/([a-zA-Z]+)\s*>/y
  const attribute = /([\w:-]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y
  let root = false, i = 0
  while (i < source.length) {
    if (stack.at(-1) === 'style' && source[i] === '<' && !source.startsWith('</style',i)) return false
    if (source.startsWith('<!--',i)) {
      const end = source.indexOf('--', i+4)
      if (end === -1 || source[end+2] !== '>') return false
      i = end+3
      continue
    }
    if (source[i] !== '<') {
      const end = source.indexOf('<',i)
      const text = source.slice(i,end === -1 ? source.length : end)
      if (!stack.length && text.trim()) return false
      if (stack.at(-1) === 'style' && !staticPaint(text)) return false
      i += text.length
      continue
    }
    close.lastIndex = i
    const closing = close.exec(source)
    if (closing) {
      if (stack.pop() !== closing[1]) return false
      i = close.lastIndex
      continue
    }
    open.lastIndex = i
    const tag = open.exec(source)?.[1]
    if (!tag || !svgTags.has(tag) || stack.length >= 64 || (!stack.length && (root || tag !== 'svg'))) return false
    root = true
    i = open.lastIndex
    const seen = new Set<string>()
    for (;;) {
      while (i < source.length && /\s/.test(source[i])) i++
      if (source.startsWith('/>',i)) { i += 2; break }
      if (source[i] === '>') { i++; stack.push(tag); break }
      attribute.lastIndex = i
      const match = attribute.exec(source)
      if (!match || !svgAttrs.has(match[1]) || seen.has(match[1])) return false
      const key = match[1], value = match[2] ?? match[3]
      if (key === 'xmlns' ? value !== 'http://www.w3.org/2000/svg' :
          key === 'xmlns:xlink' ? value !== 'http://www.w3.org/1999/xlink' :
          key === 'href' || key === 'xlink:href' ? !/^#[a-z\d_.:-]+$/i.test(value) :
          key === 'type' ? value !== 'text/css' : !staticPaint(value)) return false
      seen.add(key)
      i = attribute.lastIndex
    }
  }
  return root && stack.length === 0
}

function checkContents(bytes:Buffer, ext:string, size:number) {
  if (bytes.length !== size) throw Error('The upload was incomplete. Please try again.')
  if (ext === 'svg') {
    if (!staticSvg(bytes)) throw Error('Upload a plain, static SVG without scripts, links or embedded files, or use PNG instead.')
    return
  }
  const valid = ext === 'pdf' ?
    /^%PDF-\d\.\d/.test(bytes.toString('latin1',0,8)) && /%%EOF\s*$/.test(bytes.subarray(-1024).toString('latin1')) :
    ext === 'png' ? bytes.length >= 45 && bytes.subarray(0,16).toString('hex') === '89504e470d0a1a0a0000000d49484452' &&
      bytes.subarray(-12).toString('hex') === '0000000049454e44ae426082' :
    ext === 'jpg' ? bytes.length >= 12 && bytes.readUInt16BE(0) === 0xffd8 && bytes[2] === 0xff && bytes.readUInt16BE(bytes.length-2) === 0xffd9 :
    ext === 'webp' && bytes.length >= 20 && bytes.toString('latin1',0,4) === 'RIFF' &&
      bytes.readUInt32LE(4) === size - 8 && /^WEBPVP8[ LX]$/.test(bytes.toString('latin1',8,16))
  if (!valid) throw Error('This file does not match its format. Export it again before uploading.')
}

export async function storeDocument(db:any,orgId:string,stepId:string,file:File):Promise<Document> {
  const folder = prefix(orgId,stepId)
  const ext = checkMetadata(file)
  if (typeof file.arrayBuffer !== 'function') throw Error('Choose a document to upload.')
  const data = await file.arrayBuffer().catch(() => { throw Error('This file could not be read. Choose it again.') })
  checkContents(Buffer.from(data),ext,file.size)
  const path = folder + randomUUID() + '.' + ext
  try {
    const result = await db.storage.from(bucket).upload(path,data,{contentType:file.type,upsert:false,cacheControl:'0'})
    if (result.error || result.data?.path !== path) throw Error()
  } catch { throw Error('The document could not be saved. Please try again.') }
  return {path,name:file.name,size:file.size,type:file.type}
}

export async function downloadDocument(db:any,orgId:string,stepId:string,doc:Document):Promise<Response> {
  const ext = checkMetadata(doc)
  checkPath(orgId,stepId,doc.path)
  if (!doc.path.endsWith('.'+ext)) throw Error('Invalid document format.')
  let file:Blob
  try {
    const {data,error} = await db.storage.from(bucket).download(doc.path,{}, {cache:'no-store'})
    if (error || !data || data.size !== doc.size || data.type?.split(';')[0] !== doc.type) throw Error()
    file = data
    checkContents(Buffer.from(await file.arrayBuffer()),ext,doc.size)
  } catch { throw Error('This document is unavailable. Please refresh and try again.') }
  const fallback = doc.name.replace(/[^a-z\d ._-]/gi,'_')
  const encoded = encodeURIComponent(doc.name).replace(/['()*]/g, c => '%'+c.charCodeAt(0).toString(16).toUpperCase())
  return new Response(file,{headers:{
    'Content-Type':ext === 'svg' ? 'application/octet-stream' : doc.type,
    'Content-Disposition':`attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`,
    'Content-Length':String(doc.size),
    'Cache-Control':'private, no-store, max-age=0',
    'X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"sandbox; default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    'Cross-Origin-Resource-Policy':'same-origin'
  }})
}

export async function removeDocument(db:any,orgId:string,stepId:string,path:string):Promise<void> {
  checkPath(orgId,stepId,path)
  try {
    const result = await db.storage.from(bucket).remove([path])
    if (result.error) throw Error()
  } catch { throw Error('The document could not be removed.') }
}
