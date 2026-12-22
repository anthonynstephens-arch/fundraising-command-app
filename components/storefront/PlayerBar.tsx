'use client'
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react'
import styles from '../portal/Players.module.css'
type Offer={id:string,title:string,cost:number,cents:number}
type Claim={id:string,title:string,state:string,cost:number,invoice?:string}
import {CartRewards} from './CartRewards'
type Member={jersey:string,last:string,id:string,products:string[],balance:number,history:{points:number,placed_at:string}[]}
const Player=createContext<Member|null>(null)
export function useBack(product:string){
 const p=useContext(Player)
 const [chosen,set]=useState('')
 const available=p?.products.includes(product)
 return {back:available&&chosen===p?.id?chosen:undefined,option:available&&p?<label className={styles.check}><input type="checkbox" checked={chosen===p.id} onChange={e=>set(e.target.checked?p.id:'')}/>Add back print · {p.last} #{p.jersey} · Included</label>:null}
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
 const claims:Claim[]=data.claims||[],offers:Offer[]=data.options||[]
 const hasOpen=claims.some(c=>c.state==='checkout'||c.state==='holding')
 return <Player.Provider value={p||null}><div className={styles.bar}>
 <div className={styles.row}><div><small>{i?.enabled?i.name:'MANAKOA • TEAM STORE'}</small>
 <strong>{p?'Welcome, #'+p.jersey+' '+p.last:(football?'Flag Football':'Volleyball')+' player access'}</strong></div>
 {p&&(i.enabled||claims.length>0)&&<button onClick={()=>show(!open)}>{p.balance.toLocaleString()} {i.currency} ▾</button>}
 {p&&<button onClick={()=>{if(!requests)void act('me');toggle(!requests)}}>My designs ({new Set(data.timeline?.map((r:any)=>r.review)).size})</button>}
 {p?<button disabled={busy} onClick={()=>act('logout')}>Sign out</button>:<button onClick={()=>{show(!open);reveal(false);ask(false);warn('')}}>{open?'Close':'Player sign in'}</button>}</div>
 {open&&!p&&<form onSubmit={e=>{e.preventDefault();act('login',Object.fromEntries(new FormData(e.currentTarget)))}}>
 <label>Last name<input name="last" autoComplete="off" autoCorrect="off" required maxLength={60}/></label><label>Birthday · MMDDYYYY<input type={visible?"text":"password"} name="dob" autoComplete="off" placeholder="MMDDYYYY" inputMode="numeric" required maxLength={16}/></label><button type="button" aria-pressed={visible} onClick={()=>reveal(!visible)}>{visible?"Hide birthday":"Show birthday"}</button>
 {jersey&&<label>Jersey #<input name="jersey" inputMode="numeric" required maxLength={4}/></label>}
 <button disabled={busy}>{busy?'Checking…':'Sign in'}</button></form>}
 {open&&p&&<div>{i.enabled&&<p>Earn {i.rate} {i.currency} per {i.basis==='purchase'?'paid order':'$1 of merchandise'} in this store.</p>}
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
 {error&&<p role="alert">{error}</p>}{open&&!p&&<p>Looking for the other team? <a style={{color:'#07534f',textDecoration:'underline'}} href={'/stores/play-manakoa/'+(football?'volleyball':'flag-football')}>Go to {football?'Volleyball':'Flag Football'}</a></p>}</div><CartRewards.Provider value={p&&i.enabled&&!hasOpen?{player:p.id,offers:offers.filter(o=>o.cents>0),balance:p.balance,currency:i.currency,store}:null}>{children}</CartRewards.Provider></Player.Provider>
}