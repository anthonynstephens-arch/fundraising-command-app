'use client'

import {onboardingDestination} from '@/lib/onboarding/links'
import { CSSProperties, FormEvent, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import AccessRequestForm from '@/components/AccessRequestForm'
import {DMD_LOGO,DMD_SLUG} from '@/lib/branding/dmd'

export default function LoginForm({helpOwner=false,designer=false,branded=false,macac=false,plymouth=false,logoUrl,department}:{helpOwner?:boolean;designer?:boolean;branded?:boolean;macac?:boolean;plymouth?:boolean;logoUrl?:string;department?:{name:string;slug:string;logoUrl?:string;primary?:string}}) {
  const requestSlug=department?.slug||(plymouth?'plymouth-township-fire-department':macac?'macac':branded?DMD_SLUG:'')
  const departmentPortal=designer?'/designers/britton-mane':department?'/departments/'+encodeURIComponent(department.slug)+'/portal':null
  const [mode, setMode] = useState<'pin' | 'email'>(helpOwner?'email':'pin')
  const [pin, setPin] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  function addDigit(digit: number) {
    if (pin.length < 8) {
      setPin(pin + digit)
      setMsg('')
    }
  }

  function approvalDestination(){
    const value=new URLSearchParams(window.location.search).get('next')
    if(!value)return null
    const checklist=onboardingDestination(value,window.location.origin)
    if(checklist)return checklist
    // Only return to exact portal routes with valid store identifiers. Both
    // destinations repeat authorization after sign-in.
    try{
      const url=new URL(value,window.location.origin)
      const org=url.searchParams.get('org'),campaign=url.searchParams.get('campaign')
      const id=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
      if(url.origin===window.location.origin&&!url.username&&!url.password&&org&&campaign&&id.test(org)&&id.test(campaign)){
        const params=new URLSearchParams({org,campaign})
        if(url.pathname==='/portal/storefront'){
          if(url.searchParams.get('home')==='1')params.set('home','1')
          return '/portal/storefront?'+params
        }
        if(url.pathname==='/portal/product-builder'&&url.searchParams.get('tab')==='customer-pricing')
          return '/portal/product-builder?'+params+'&tab=customer-pricing'
      }
    }catch{return null}
    try{const url=new URL(value,window.location.origin);return url.origin===window.location.origin&&url.pathname==='/portal/design-approvals'?url.pathname+url.search+url.hash:null}catch{return null}
  }
  async function submitPin() {
    if (pin.length < 4) {
      setMsg('Enter your 4–8 digit PIN.')
      return
    }
    setBusy(true)
    setMsg('')
    try {
    const response = await fetch('/api/pin-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin, organizationSlug: requestSlug||undefined }),
    })
    const data = await response.json()
    setBusy(false)
    if (!response.ok) {
      setPin('')
      setMsg(data.error || 'Incorrect PIN.')
      return
    }
    if (data.mustChangePin) {
      window.location.assign(macac ? '/stores/macac/change-pin' : branded ? '/stores/dmd/change-pin' : '/change-pin')
      return
    }
    window.location.assign(approvalDestination()|| (departmentPortal ? departmentPortal : plymouth ? '/stores/plymouth/portal' : macac ? '/stores/macac/portal' : branded ? '/stores/dmd/portal' : data.redirectTo === '/dashboard' ? '/dashboard' : '/portal'))
    } catch { setMsg('Unable to connect. Please try again.'); setBusy(false) }
  }

  async function submitEmail(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMsg('')
    const { error } = await createClient().auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) {
      setMsg(error.message)
      return
    }
    await fetch('/api/auth/sign-in-record',{method:'POST'}).catch(()=>{})
    if(helpOwner){window.location.reload();return}
    router.push(approvalDestination()|| (departmentPortal ? departmentPortal : plymouth ? '/stores/plymouth/portal' : macac ? '/stores/macac/portal' : branded ? '/stores/dmd/portal' : '/home'))
    router.refresh()
  }

  return <main style={department?.primary?{'--department-color':department.primary} as CSSProperties:undefined} className={department?"center fc-login-page plymouth-login department-login":plymouth?"center fc-login-page plymouth-login":macac?"center fc-login-page macac-theme macac-login":branded?"center fc-login-page dmd-theme dmd-login":"center fc-login-page"}>
    {department&&<aside className="plymouth-login-brand">{department.logoUrl&&<img src={department.logoUrl} alt={department.name+" logo"}/>}<div className="eyebrow">MEMBER ACCESS</div><h1>{department.name}</h1><p>{designer?"Designer sales & commissions":"Agency portal"}</p></aside>}
    {plymouth&&<aside className="plymouth-login-brand">{logoUrl&&<img src={logoUrl} alt="Plymouth Township Fire Department emblem"/>}<div className="eyebrow">PLYMOUTH TOWNSHIP · MICHIGAN</div><h1>Fire Department</h1><p>Member portal</p><span>Campaign activity. Department access. One place.</span></aside>}
    {macac&&<aside className="macac-login-brand"><Link href="/stores/macac" className="macac-portal-wordmark"><img src="/brand/macac/logo-white.png" alt="MACAC — Michigan Association for College Admission Counseling" className="macac-official-logo" /></Link><h1>Bridging the path<br/><em>to college.</em></h1><p>Your merchandise, community, and campaign activity—all in one place.</p><Link href="/stores/macac">← Back to the collection</Link></aside>}
    {branded&&<aside className="dmd-login-brand"><Link href={"/fundraisers/"+DMD_SLUG}><img src={DMD_LOGO} alt="Detroit Metropolitan Dance"/></Link><h1>Your community.<br/><em>In motion.</em></h1><Link href={"/fundraisers/"+DMD_SLUG}>← Back to the apparel store</Link></aside>}
    <section className="card login fc-login-card">
      <div className="eyebrow">{helpOwner?'MANAKOA HELP · OWNER SIGN-IN':department?department.name:plymouth?"PLYMOUTH TOWNSHIP FIRE":macac?"MACAC MEMBER ACCESS":branded?"DMD MEMBER ACCESS":"FUNDRAISING COMMAND"}</div>
      <h2>{mode === 'pin' ? 'Enter your access PIN' : 'Welcome back'}</h2>
      <p>{mode === 'pin' ? plymouth ? 'Sign in with your approved PIN, or request access below.' : designer?'Use your approved PIN, or request access below.':'Use the PIN provided by your department or organization.' : macac?'Sign in to your MACAC merchandise portal.':branded?'Sign in to your Detroit Metropolitan Dance workspace.':'Sign in to your Fundraising Command workspace.'}</p>

      <div style={helpOwner?{display:'none'}:undefined} className="fc-login-tabs" role="tablist" aria-label="Sign-in method">
        <button type="button" className={mode === 'pin' ? 'active' : ''} onClick={() => { setMode('pin'); setMsg('') }}>PIN Login</button>
        <button type="button" className={mode === 'email' ? 'active' : ''} onClick={() => { setMode('email'); setMsg('') }}>Email Login</button>
      </div>

      {mode === 'pin' ? <>
        <div className="fc-pin-display" aria-label={`${pin.length} PIN digits entered`}>
          {Array.from({ length: Math.max(4, pin.length) }).map((_, index) =>
            <span key={index} className={index < pin.length ? 'filled' : ''}/>
          )}
        </div>
        <div className="fc-pin-pad">
          {[1,2,3,4,5,6,7,8,9].map(digit =>
            <button type="button" key={digit} onClick={() => addDigit(digit)}>{digit}</button>
          )}
          <button type="button" className="muted" onClick={() => setPin('')}>Clear</button>
          <button type="button" onClick={() => addDigit(0)}>0</button>
          <button type="button" className="muted" aria-label="Delete digit" onClick={() => setPin(pin.slice(0, -1))}>⌫</button>
        </div>
        {msg && <div className="error">{msg}</div>}
        <button type="button" className="primary fc-pin-submit" disabled={busy || pin.length < 4} onClick={submitPin}>
          {busy ? 'Checking…' : 'Open Portal'}
        </button>
        <small className="fc-pin-security">Five incorrect attempts lock the device for 15 minutes.</small>
      </> : <form className="fc-email-login" onSubmit={submitEmail}>
        <label>Email<input type="email" required value={email} onChange={event => setEmail(event.target.value)}/></label>
        <label>Password<input type="password" required value={password} onChange={event => setPassword(event.target.value)}/></label>
        {msg && <div className="error">{msg}</div>}
        <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>}
      {requestSlug&&<AccessRequestForm organizationSlug={requestSlug} designer={designer}/>}
    </section>
  </main>
}
