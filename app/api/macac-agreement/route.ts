import {randomBytes} from 'node:crypto'
import {after,NextResponse,type NextRequest} from 'next/server'
import {getOnboardingAccess} from '@/lib/onboarding/access'
import {workspace} from '@/lib/onboarding/server'
import {action,digest,distinctEmail,filename,finalizeAgreement,hash,issue,normalizeEmail,organization,printable,proof,terms,verifiedBytes} from '@/lib/macac-agreement/server'
import {emailConfigured} from '@/lib/portal/email-transport'

export const dynamic='force-dynamic'
export const runtime='nodejs'
export const maxDuration=60

const cookie='__Host-macac-agreement'
const headers={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','X-Robots-Tag':'noindex'}
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers})
const fail=(error:string,status=400)=>reply({error},status)
const unavailable=()=>fail('We couldn’t confirm the agreement status. Refresh the page before trying again.',503)
const expired=()=>fail('Verify your email again to continue.',401)
function session(req:NextRequest){
  const raw=req.cookies.get(cookie)?.value
  return raw&&/^[a-f0-9]{64}$/.test(raw)?hash(raw):''
}
function setSession(response:NextResponse,value:string){
  response.cookies.set(cookie,value,{path:'/',httpOnly:true,sameSite:'strict',secure:true,maxAge:value?1800:0})
  return response
}
function download(data:{pdf:string;hash:string}){
  const bytes=verifiedBytes(data)
  return new Response(new Uint8Array(bytes),{headers:{...headers,'Content-Type':'application/pdf',
    'Content-Disposition':'attachment; filename="'+filename+'"','Content-Length':String(bytes.length),
    'Content-Security-Policy':"sandbox; default-src 'none'; frame-ancestors 'none'"}})
}
function result(data:any){
  if(data.error==='session')return expired()
  if(data.error==='code')return fail('That code is invalid or expired. Check the latest email or request a new code.',400)
  if(data.error==='pending')return fail('The signed PDF will be available after all three signatures are recorded.',409)
  if(data.error==='email')return fail('Enter a separate work email for the second representative.')
  if(data.error==='signed')return fail('Your signature is already recorded. Refresh to see the current status.',409)
  if(data.error==='locked')return fail('This signer cannot be changed. Refresh to see the current status.',409)
  if(data.error==='fields')return fail('Check your name, position and signature, then confirm your consent.')
  if(data.error==='version'||(data.verified&&data.digest!==digest))return fail('The agreement version has changed. Refresh before signing.',409)
  if(data.error)return unavailable()
  if(data.pdf)return download(data)
  if(!data.verified)return unavailable()
  if(!data.complete&&data.count===3){
    // Always retry from the saved attestations. A failed send cannot undo a signature.
    after(async()=>{try{await finalizeAgreement()}catch{console.error('MACAC agreement processing deferred to retry.')}})
  }
  return reply({...data,...terms})
}

export async function GET(req:NextRequest){
  const query=req.nextUrl.searchParams,pdf=query.get('pdf')==='1'
  try{
    if(query.get('portal')==='1'){
      const access=await getOnboardingAccess(organization,'none')
      if(!access.ok||!access.admin||access.org.slug!=='macac')return fail('Administrator access is required.',403)
      const current=await workspace(access,false)
      if(!current?.plan.steps.some(s=>s.kind==='agreement'&&s.id==='agreement'))return fail('Document unavailable.',404)
      const data=await action(pdf?'portal_pdf':'portal',{})
      if(pdf||data.error)return result(data)
      return reply({count:data.count,complete:data.complete,sent:data.sent})
    }
    const token=session(req)
    if(!token)return pdf?expired():reply({verified:false})
    const data=await action(pdf?'pdf':'view',{token})
    if(data.error==='session'&&!pdf)return setSession(reply({verified:false}),'')
    return result(data)
  }catch{return unavailable()}
}

export async function POST(req:NextRequest){
  if(req.headers.get('origin')!==req.nextUrl.origin||req.cookies.has('fc_owner_view_as'))
    return fail('Open the agreement directly before making changes.',403)
  if(!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>4096)
    return fail('Check your submission.')
  const body=await req.json().catch(()=>null)
  if(!body||typeof body.action!=='string')return fail('Check your submission.')
  const token=session(req)
  try{
    if(body.action==='logout'){
      if(token)await action('logout',{token})
      return setSession(reply({verified:false}),'')
    }
    if(body.action==='request'||body.action==='verify'){
      const email=normalizeEmail(body.email)
      if(!email)return fail('Enter a valid email address.')
      if(body.action==='request'){
        if(!emailConfigured())return fail('Verification email is unavailable. Please try again later.',503)
        // Same response and timing for designated, unknown and throttled addresses.
        after(async()=>{try{await issue(email)}catch{console.error('MACAC verification email could not be delivered.')}})
        return reply({ok:true})
      }
      if(typeof body.code!=='string'||!/^\d{6}$/.test(body.code))return fail('Enter the six-digit code.')
      const raw=randomBytes(32).toString('hex')
      const data=await action('verify',{email,proof:proof(email,body.code),token:hash(raw)})
      const response=result(data)
      return data.verified&&response instanceof NextResponse&&response.ok?setSession(response,raw):response
    }
    if(!token)return expired()
    const signerEmail=normalizeEmail(body.signerEmail)
    if(body.action==='assign'){
      const email=normalizeEmail(body.email)
      if(!email||!distinctEmail(email))return fail('Use the second representative’s own work email address.')
      return result(await action('assign',{email,signerEmail,token}))
    }
    if(body.action==='sign'){
      const name=printable(body.name),title=printable(body.title),signature=printable(body.signature)
      if(!name||name.length<2||!title||name!==signature||body.consent!==true)
        return fail('Provide your name and position, type the same full name as your signature and check the consent box. Use Latin characters.')
      if(body.digest!==digest)return fail('Please refresh and review the current agreement.',409)
      return result(await action('sign',{token,signerEmail,name,title,signature,consent:true,statement:terms.consent,digest}))
    }
    return fail('Unknown action.')
  }catch{return unavailable()}
}

