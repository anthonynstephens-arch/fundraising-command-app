'use client'
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react'
import styles from '../portal/Players.module.css'
type Offer={id:string,title:string,cost:number,cents:number}
type Claim={id:string,title:string,state:string,cost:number,invoice?:string}
import {CartRewards} from './CartRewards'
type Member={jersey:string,last:string,id:string,products:string[],hasGraphic:boolean,balance:number,history:{points:number,placed_at:string}[]}
const Player=createContext<Member|null>(null)
export function useBack(eligible:boolean){
 const p=useContext(Player)
 const [chosen,set]=useState('')
 const available=!!(eligible&&p?.hasGraphic)
 const back=available&&chosen===p?.id?chosen:undefined
 return {back,signedIn:!!p,player:available?p:null,option:available&&p?<label className="mk-player-back-option">
  <input type="checkbox" checked={!!back} onChange={e=>set(e.target.checked?p.id:'')}/>
  <span><strong>Add my player graphic <span>+$5</span></strong><small>{p.last} #{p.jersey} · Upper back · Per garment</small></span>
 </label>:null}
}
export default function PlayerBar({store,children}:{store:string,children:ReactNode}){
 const [data,set]=useState<any>({}),[open,show]=useState(false),[busy,wait]=useState(false),[error,warn]=useState('')
 const [pending,confirm]=useState(''),[notice,say]=useState('')
 const [requests,toggle]=useState(false)
 const latest=useRef(0)
 const [visible,reveal]=useState(false)
 const [jersey,ask]=useState(false)
 const football=store==='4315e096-894e-4647-b64e-98ba100e796e'
 const p:Member=data.player,i=data.info
 async function act(action:string,body={}){
  const request=++latest.current
  wait(true);warn('')
  try{
   const r=await fetch('/api/manakoa/player',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,store,...body})})
   const d=await r.json()
   if(request!==latest.current)return
   if(action==='login')ask(!!d.jersey)
   if(!r.ok)throw Error(d.error||'Sign-in unavailable.')
   if(action==='logout'||action==='login')window.dispatchEvent(new Event('mk-help-account'))
   if(action==='me')set(d)
   else if(action==='login'){
    const session=await fetch('/api/manakoa/player',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'me',store})})
    const result=await session.json()
    if(request!==latest.current)return
    if(!session.ok)throw Error(result.error||'Unable to load player account.')
    if(!result.player)throw Error('Your browser did not keep the sign-in cookie. Open this store directly in Safari or Chrome and allow cookies.')
    set(result);show(false);reveal(false);confirm('');say('')
   }
   else if(action==='pickup'||action==='cancel'){confirm('');say(action==='pickup'?'Prize reserved. Collect it from your team.':'Checkout updated.');await act('me')}
   else{confirm('');say('');set({});show(false);await act('me')}
  }catch(e){if(request===latest.current)warn(e instanceof Error?e.message:'Try again.')}
  finally{if(request===latest.current)wait(false)}
 }
 useEffect(()=>{const reload=(event:PageTransitionEvent)=>{if(event.persisted)void act('me')};void act('me');window.addEventListener('pageshow',reload);return ()=>{latest.current++;window.removeEventListener('pageshow',reload)}},[store])
 useEffect(()=>{
  function signIn(){
   if(p)return
   toggle(false);show(true);reveal(false);ask(false);warn('')
   requestAnimationFrame(()=>{
    const field=document.querySelector<HTMLInputElement>('[data-mk-login]')
    field?.scrollIntoView({block:'center'});field?.focus({preventScroll:true})
   })
  }
  window.addEventListener('manakoa-sign-in',signIn)
  return ()=>window.removeEventListener('manakoa-sign-in',signIn)
 },[p])
 const claims:Claim[]=data.claims||[],offers:Offer[]=data.options||[]
 const hasOpen=claims.some(c=>c.state==='checkout'||c.state==='holding')
 return <Player.Provider value={p||null}><div className={styles.bar}>
 <div className={styles.row}><div className={styles.identity}>
 <span className={styles.jersey} aria-hidden="true"><svg viewBox="0 0 64 60" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"><path d="M22 4Q32 16 42 4L53 9 62 23 51 30 47 24V56H17V24L13 30 2 23 11 9Z"/><path d="M18 6Q32 23 46 6M5 18L16 25M59 18L48 25"/></svg><b>{p?p.jersey:'M'}</b></span>
 <div><small>MANAKOA / {football?'FLAG FOOTBALL':'VOLLEYBALL'}</small>
 <strong>{p?'Welcome, #'+p.jersey+' '+p.last:'Player access'}</strong>{!p&&<span>Sign in to see your designs and rewards.</span>}</div></div>
 {p&&<button className={styles.points} aria-expanded={open} onClick={()=>{toggle(false);show(!open);if(!open)void act('me')}}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3v2q0 5 5 5m9-7h4v2q0 5-5 5m-4 2v6m-5 1h10"/></svg>Rewards <span>{p.balance.toLocaleString()} {i.currency}</span></button>}
 {p&&<button onClick={()=>{show(false);if(!requests)void act('me');toggle(!requests)}}>My designs ({new Set(data.timeline?.map((r:any)=>r.review)).size})</button>}
 {p?<button disabled={busy} onClick={()=>act('logout')}>Sign out</button>:<button onClick={()=>{show(!open);reveal(false);ask(false);warn('')}}>{open?'Close':'Player sign in'}</button>}</div>
 {open&&!p&&<form onSubmit={e=>{e.preventDefault();act('login',Object.fromEntries(new FormData(e.currentTarget)))}}>
 <label>Last name<input data-mk-login name="last" autoComplete="off" autoCorrect="off" required maxLength={60}/></label><label>Birthday · MMDDYYYY<input type={visible?"text":"password"} name="dob" autoComplete="off" placeholder="MMDDYYYY" inputMode="numeric" required maxLength={16}/></label><button type="button" aria-pressed={visible} onClick={()=>reveal(!visible)}>{visible?"Hide birthday":"Show birthday"}</button>
 {jersey&&<label>Jersey #<input name="jersey" inputMode="numeric" required maxLength={4}/></label>}
 <button disabled={busy}>{busy?'Checking…':'Sign in'}</button></form>}
 {open&&p&&<div className={styles.wallet}><small>{i.name}</small><strong>{p.balance.toLocaleString()} {i.currency}</strong>
 {!i.enabled&&<p>Your team hasn’t enabled rewards yet.</p>}
 {i.enabled&&!offers.length&&<p>Your team hasn’t added any rewards to redeem yet.</p>}
 {i.enabled&&<p>Earn {i.rate} {i.currency} per {i.basis==='purchase'?'paid order':'$1 of merchandise'} in this store.</p>}
 {notice&&<p role="status">{notice}</p>}
 {offers.map(o=><div key={o.id} className={styles.reward}><b>{o.title} · {o.cost.toLocaleString()} {i.currency}</b>
 {p.balance<o.cost?<span>{o.cost-p.balance} more needed</span>:o.cents?<span>Select in your team cart</span>:pending===o.id?<><button onClick={()=>confirm('')}>Keep points</button><button disabled={busy} onClick={()=>act('pickup',{key:crypto.randomUUID(),player:p.id,reward:o.id})}>Spend {o.cost} · Confirm pickup</button></>:<button onClick={()=>confirm(o.id)}>Claim prize</button>}</div>)}
 {claims.map(c=><div className={styles.reward} key={c.id}><span>{c.title} · {c.cost} {i.currency}</span>
 {c.state==='checkout'?<><a href={c.invoice}>Resume checkout</a><button disabled={busy} onClick={()=>act('cancel',{player:p.id,claim:c.id})}>Cancel & return points</button></>:<b>{({holding:'Pending confirmation',pickup:'Awaiting team pickup',delivered:'Collected',returned:'Points returned',used:'Redeemed'} as Record<string,string>)[c.state]}</b>}</div>)}
 {p.history.map((h,n)=><p key={n}>{new Date(h.placed_at).toLocaleDateString()} · +{h.points} {i.currency}</p>)}</div>}
 {requests&&p&&<div><h3>Custom apparel · Latest activity</h3>
 {!data.timeline?.length&&<p>Sign in before submitting a design to track it here.</p>}
 {data.timeline?.map((r:any,index:number)=><article key={index}>
 <small>{new Date(r.created_at).toLocaleString()} • {r.review.slice(0,6)} · Version {r.revision}</small>
 <p>{r.garment} · {r.variant} — <b>{({pending_review:'Awaiting approval',approved:'Approved',revision_requested:'Changes requested',released:'Released to production',pending_payment:'Awaiting payment'} as Record<string,string>)[r.status]||r.status?.replaceAll('_',' ')}</b></p>
 {r.feedback&&<p>{r.feedback}</p>}</article>)}</div>}
 {error&&<p role="alert">{error}</p>}{open&&!p&&<p>Looking for the other team? <a style={{color:'#50277d',textDecoration:'underline'}} href={'/stores/play-manakoa/'+(football?'volleyball':'flag-football')}>Go to {football?'Volleyball':'Flag Football'}</a></p>}</div><CartRewards.Provider value={p&&i.enabled&&!hasOpen?{player:p.id,offers:offers.filter(o=>o.cents>0),balance:p.balance,currency:i.currency,store}:null}>{children}</CartRewards.Provider></Player.Provider>
}