'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import Image from 'next/image'
import css from './agreement.module.css'

const api = '/api/macac-agreement'
const seats = ['president', 'representative', 'owner'] as const
type Seat = typeof seats[number]
const labels = {
  president: 'MACAC president',
  representative: 'MACAC representative',
  owner: 'Detroit Decal & Apparel',
}
type Agreement = {
  verified: true
  seat: Seat
  email: string
  secondEmail: string
  signed: { seat: Seat; name: string; title: string; signedAt: string }[]
  complete: boolean
  digest: string
  version: string
  intro: string
  sections: { heading: string; paragraphs: string[]; bullets?: boolean }[]
  consent: string
}

const date = (timestamp: string) => new Date(timestamp).toLocaleDateString('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Detroit',
})
const normalize = (value: string) => value.trim().replace(/\s+/g, ' ')
type Action = 'request' | 'verify' | 'logout' | 'assign' | 'sign' | 'refresh'
type Run = (action: Action, data?: Record<string, unknown>) => Promise<boolean>

function Mark() {
  return <Image className={css.mark} src="/brand/macac/logo-white.png" alt="MACAC, Michigan Association for College Admission Counseling" width={240} height={77} unoptimized priority />
}

function Lock() {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M7 10V7a5 5 0 0 1 10 0v3M12 15v2" /><rect x="4" y="10" width="16" height="11" rx="2.5"/>
  </svg>
}

function ErrorNote({message}: {message: string}) {
  const note = useRef<HTMLParagraphElement>(null)
  useEffect(() => { if (message) note.current?.focus() }, [message])
  return message ? <p tabIndex={-1} className={css.error} role="alert" ref={note}>{message}</p> : null
}

function Verification({run, busy, error}: {run: Run; busy: Action | null; error: string}) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [wait, setWait] = useState(0)
  const codeInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (wait <= 0) return
    const timeout = window.setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(timeout)
  }, [wait])
  async function requestCode() {
    if (await run('request', {email: email.trim()})) {
      setSent(true)
      setCode('')
      setWait(60)
      requestAnimationFrame(() => codeInput.current?.focus())
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (sent) void run('verify', {email: email.trim(), code})
    else void requestCode()
  }
  return <main className={css.entry}>
    <div className={css.spread}>
      <div className={css.cover}>
        <Mark />
        <div>
          <p className={css.kicker}>The Collection</p>
          <h1>Fundraising <br/>partnership <br/><em>agreement</em></h1>
          <p>Michigan Association for College Admission Counseling<br/>and Detroit Decal &amp; Apparel, LLC</p>
        </div>
      </div>
      <div className={css.gate}>
        <p className={css.kicker}><Lock /> Private agreement</p>
        <h2>{sent ? 'Check your email' : 'Verify your email'}</h2>
        <p>{sent ? <>If <strong>{email.trim()}</strong> is authorized, you’ll receive a six-digit code. It expires in 10 minutes.</> : 'Enter the email address designated for signing. We’ll send a six-digit code to open the agreement.'}</p>
        <form onSubmit={submit} aria-busy={!!busy}>
          {sent ? <label>Verification code
            <input ref={codeInput} className={css.code} autoComplete="one-time-code" inputMode="numeric" maxLength={6} pattern="[0-9]{6}" required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))} readOnly={!!busy}/>
          </label> : <label>Email address
            <input type="email" autoComplete="email" inputMode="email" autoCapitalize="none" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} readOnly={!!busy}/>
          </label>}
          <ErrorNote message={error}/>
          <button className={css.primary} disabled={!!busy}>
            {busy === 'request' ? 'Sending code…' : busy === 'verify' ? 'Verifying…' : sent ? 'Open agreement' : 'Send verification code'}
          </button>
          {sent ? <div className={css.row}>
            <button type="button" className={css.link} disabled={!!busy || !!wait} onClick={requestCode}>Resend code{wait ? ' (' + wait + 's)' : ''}</button>
            <button type="button" className={css.link} disabled={!!busy} onClick={()=>{setSent(false);setCode('')}}>Change email</button>
          </div> : <p className={css.note}>The MACAC president or Detroit Decal owner can designate the second MACAC signer after verification.</p>}
        </form>
      </div>
    </div>
  </main>
}

function LinkedText({text}: {text: string}) {
  return <>{text.split(/(Fundraiser Command Terms of Service|www\.fundraisercommand\.com\/stores\/macac)/g).map((part,i) =>
    i % 2 ? <a key={i} href={part.startsWith('www.')?'/stores/macac':'/terms'} target="_blank" rel="noopener noreferrer">{part}</a> : part
  )}</>
}

function Terms({agreement}: {agreement: Agreement}) {
  return <article className={css.document} aria-labelledby="agreement-title">
    <p className={css.kicker}>MACAC &nbsp; | &nbsp; The Collection</p>
    <h1 id="agreement-title">Fundraising partnership agreement</h1>
    <p className={css.intro}>{agreement.intro}</p>
    {agreement.sections.map(({heading, paragraphs, bullets})=><section key={heading}>
      <h2>{heading}</h2>
      {bullets ? <ul>{paragraphs.map((item,i)=><li key={i}><LinkedText text={item}/></li>)}</ul> :
        paragraphs.map((item,i)=><p key={i} className={/payouts/i.test(heading) && (i===1||i===2) ? css.split : undefined}><LinkedText text={item}/></p>)}
    </section>)}
  </article>
}

function Assign({agreement,run,busy,error}: {agreement: Agreement; run: Run; busy: Action | null; error: string}) {
  const [email,setEmail] = useState(agreement.secondEmail || '')
  const [saved, setSaved] = useState(false)
  useEffect(()=>{ setEmail(agreement.secondEmail || '') },[agreement.secondEmail])
  const [copy,setCopy] = useState('')
  const [fallback,setFallback] = useState('')
  async function copyLink() {
    const url = window.location.origin + '/stores/macac/agreement'
    try { await navigator.clipboard.writeText(url); setCopy('Link copied') }
    catch { setFallback(url) }
  }
  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaved(false)
    if (await run('assign', {signerEmail:agreement.email,email: email.trim()})) {
      setSaved(true)
      setCopy('')
    }
  }
  return <div className={css.assign}>
    {!agreement.signed.some(s=>s.seat==='representative') && <form onSubmit={assign}>
      <h3>Second MACAC signer</h3>
      <p>Designate the other authorized representative. Only the selected email can sign in this role.</p>
      <label>Representative’s email
        <input type="email" required autoComplete="off" inputMode="email" autoCapitalize="none" maxLength={254} value={email} readOnly={!!busy} onChange={event=>{setSaved(false);setEmail(event.target.value)}}/>
      </label>
      <ErrorNote message={error}/>
      <button className={css.secondary} disabled={!!busy || !email.trim() || email.trim().toLowerCase()===agreement.secondEmail}>
        {busy === 'assign' ? 'Saving…' : agreement.secondEmail ? 'Change signer' : 'Save signer'}
      </button>
      {saved && <p role="status">Signer saved.</p>}
    </form>}
    <p>Share this link with the other signers. Invitations aren’t sent automatically.</p>
    <button type="button" className={css.link} onClick={copyLink}>{copy || 'Copy signing link'}</button>
    {fallback && <input type="text" aria-label="Signing link" readOnly value={fallback} onFocus={e=>e.currentTarget.select()}/>}
  </div>
}

function Sign({agreement,run,busy,error}: {agreement: Agreement; run: Run; busy: Action | null; error: string}) {
  const identity = agreement.seat === 'president' ? ['Adanna N. Smith','President'] :
    agreement.seat === 'owner' ? ['Anthony Stephens','Owner'] : ['','']
  const [name,setName] = useState(identity[0])
  const [title,setTitle] = useState(identity[1])
  const [signature,setSignature] = useState('')
  const [consent,setConsent] = useState(false)
  const [message,setMessage] = useState('')
  const input = useRef<HTMLInputElement>(null)
  async function sign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !consent) return
    if (!normalize(signature) || normalize(signature) !== normalize(name)) {
      setMessage('Type your full name exactly as it appears above.')
      input.current?.focus()
      return
    }
    setMessage('')
    if (await run('sign',{signerEmail:agreement.email,name:normalize(name),title:normalize(title),signature:normalize(signature),consent,digest:agreement.digest})) {
      requestAnimationFrame(()=>document.getElementById('signature-status')?.focus())
    }
  }
  return <form className={css.sign} id="sign-agreement" onSubmit={sign} aria-busy={!!busy}>
    <p className={css.kicker}>{labels[agreement.seat]}</p>
    <h2>Sign the agreement</h2>
    <p>Signing as <strong>{agreement.email}</strong>. Your signature and the date will be recorded when you submit.</p>
    <div className={css.fields}>
      <label>Full name
        <input required readOnly={!!busy} autoComplete="name" value={name} maxLength={80} onChange={event=>{setName(event.target.value);setMessage('')}}/>
      </label>
      <label>Position or title
        <input required readOnly={!!busy} autoComplete="organization-title" value={title} maxLength={80} onChange={event=>setTitle(event.target.value)}/>
      </label>
    </div>
    <label>Electronic signature
      <input ref={input} className={css.signature} required readOnly={!!busy} placeholder="Type your full name" autoComplete="off" spellCheck={false} value={signature} maxLength={80} onChange={event=>{setSignature(event.target.value);setMessage('')}}/>
    </label>
    <label className={css.consent}>
      <input required type="checkbox" disabled={!!busy} checked={consent} onChange={e=>setConsent(e.target.checked)}/>
      <span>{agreement.consent}</span>
    </label>
    <ErrorNote message={message||error}/>
    <button className={css.primary} disabled={!!busy}>{busy==='sign'?'Recording signature…':'Sign agreement'}</button>
  </form>
}

type Failure = {action: Action; message: string}

function Workspace({agreement,run,busy,failure}: {agreement: Agreement; run: Run; busy: Action | null; failure: Failure | null}) {
  const signed = agreement.signed.some(s=>s.seat===agreement.seat)
  const processing = agreement.signed.length===3 && !agreement.complete
  return <main className={css.review}>
    <header className={css.bar}>
      <div className={css.row}>
        <Mark/>
        <button type="button" disabled={!!busy} className={css.link} onClick={()=>run('logout')}>Sign out</button>
      </div>
    </header>
    <div className={css.workspace}>
      <aside className={css.status} id="signature-status" tabIndex={-1} aria-labelledby="status-heading">
        <p className={css.kicker}><Lock/> Verified signer</p>
        <p>{agreement.email}</p>
        <h2 id="status-heading">{agreement.complete ? 'Agreement complete' : processing ? 'Preparing your PDF' : signed ? 'Your signature is recorded' : 'Signature status'}</h2>
        <ul>
          {seats.map(seat=>{
            const record = agreement.signed.find(s=>s.seat===seat)
            return <li key={seat}>
              <span className={css.dot} data-signed={!!record} aria-hidden="true">{record ? '✓' : ''}</span>
              <div>
                <strong>{labels[seat]}{seat===agreement.seat ? ' (you)' : ''}</strong>
                <span>{record ? record.name + ' · Signed ' + date(record.signedAt) :
                  seat==='representative' && !agreement.secondEmail && agreement.seat!=='representative' ? 'Awaiting designation' : 'Awaiting signature'}</span>
              </div>
            </li>
          })}
        </ul>
        {agreement.complete ? <>
          <p>All three signers receive a PDF by email. A copy is saved in the MACAC portal.</p>
          <a className={css.primary} href={api+'?pdf=1'} download="MACAC-Signed-Agreement.pdf">Download signed PDF</a>
        </> : <>
          <p>{processing ? 'All three signatures are recorded. Refresh to check for your completed copy.' : 'Once all three sign, each signer receives a PDF by email and a copy is saved in the MACAC portal.'}</p>
          {!signed && <a className={css.primary} href="#sign-agreement">Go to signature</a>}
          <button type="button" className={css.link} disabled={!!busy} onClick={()=>run('refresh')}>{busy==='refresh'?'Refreshing…':'Refresh status'}</button>
        </>}
        {failure && !['sign','assign'].includes(failure.action) && <ErrorNote message={failure.message}/>}
        {!agreement.complete && !processing && agreement.seat!=='representative' && <Assign agreement={agreement} run={run} busy={busy} error={failure?.action==='assign'?failure.message:''}/>}
      </aside>
      <div className={css.sheet}>
        <Terms agreement={agreement}/>
        {!signed && <Sign run={run} agreement={agreement} busy={busy} error={failure?.action==='sign'?failure.message:''}/>}
      </div>
    </div>
  </main>
}

export default function Signing() {
  const [agreement,setAgreement] = useState<Agreement|null>(null)
  const [busy,setBusy] = useState<Action|null>('refresh')
  const [failure,setFailure] = useState<Failure|null>(null)
  async function run(action: Action, data: Record<string,unknown> = {}) {
    setBusy(action)
    setFailure(null)
    try {
      const response = await fetch(api, {
        credentials: 'same-origin',
        cache: 'no-store',
        ...(action==='refresh' ? {} : {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})}),
      })
      const payload = await response.json()
      if (!response.ok) {
        if (response.status===401 && action!=='verify') setAgreement(null)
        setFailure({action, message: payload.error || 'Please try again.'})
        return false
      }
      if (action==='logout' || payload.verified===false) setAgreement(null)
      else if (payload.verified) setAgreement(payload)
      else if (action!=='request') throw Error()
      if (action==='verify' || action==='logout') window.scrollTo(0,0)
      return true
    } catch {
      setFailure({action,message:action==='sign'?'We couldn’t confirm your signature. Refresh the status before trying again.':'The agreement service isn’t responding. Please try again.'})
      return false
    } finally { setBusy(null) }
  }

  useEffect(()=>{
    void run('refresh')
    const restore = (event: PageTransitionEvent) => {if(event.persisted) void run('refresh')}
    window.addEventListener('pageshow',restore)
    return ()=>window.removeEventListener('pageshow',restore)
  },[])
  const signer = agreement?.email
  useEffect(()=>{
    if (!signer) return
    const timeout = window.setTimeout(()=>{ setAgreement(null); setFailure({action:'refresh',message:'Your session expired. Verify your email again.'}) },30*60*1000)
    return ()=>clearTimeout(timeout)
  }, [signer])

  return agreement ? <Workspace key={agreement.email + agreement.digest} agreement={agreement} run={run} busy={busy} failure={failure}/> :
    <Verification run={run} busy={busy} error={failure?.message||''}/>
}
