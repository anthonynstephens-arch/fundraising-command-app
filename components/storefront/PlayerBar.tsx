'use client'
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react'
import styles from '../portal/Players.module.css'
type Offer={id:string,title:string,cost:number,cents:number}
type Claim={id:string,title:string,state:string,cost:number,invoice?:string}
export const CartRewards=createContext<{player:string,offers:Offer[],balance:number,currency:string,store:string}|null>(null)
type Member={jersey:string,last:string,id:string,products:string[],balance:number,history:{points:number,placed_at:string}[]}
const Player=createContext<Member|null>(null)
export function useBack(product:string){
 const p=useContext(Player)
 const [chosen,set]=useState('')
 const available=p?.products.includes(product)
 return {back:available&&chosen===p?.id?chosen:undefined,option:available&&p?<label className={styles.check}><input type="checkbox" checked={chosen===p.id} onChange={e=>set(e.target.checked?p.id:'')}/>Add back print · {p.last} #{p.jersey} · Included</label>:null}
}
export default function PlayerBar({store,children}:{store:string,children:ReactNode}){
 const [data,set]=useState<any>({}),[open,show]=useState(false),[check,verify]=useState(false),[busy,wait]=useState(false),[error,warn]=useState('')
 const [pending,confirm]=useState(''),[notice,say]=useState('')
 const [requests,toggle]=useState(false)
 const p:Member=data.player,i=data.info
 async function act(action:string,body={}){
  wait(true);warn('')
  try{
   const r=await fetch('/api/manakoa/player',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,store,...body})})
   const d=await r.json()
   if(!r.ok)throw Error(d.error||'Sign-in unavailable.')
   if(d.check)verify(true)
   else if(action==='me')set(d)
   else if(action==='pickup'||action==='cancel'){confirm('');say(action==='pickup'?'Prize reserved. Collect it from your team.':'Checkout updated.');await act('me')}
   else{confirm('');say('');set({});show(false);verify(false);await act('me')}
  }catch(e){warn(e instanceof Error?e.message:'Try again.')}
  finally{wait(false)}
 }
 useEffect(()=>{const reload=()=>{void act('me')};reload();window.addEventListener('pageshow',reload);return ()=>window.removeEventListener('pageshow',reload)},[store])
 const claims:Claim[]=data.claims||[],offers:Offer[]=data.options||[]
 const hasOpen=claims.some(c=>c.state==='checkout'||c.state==='holding')
 return <Player.Provider value={p||null}><div className={styles.bar}>
 <div className={styles.row}><div><small>{i?.enabled?i.name:'MANAKOA • TEAM STORE'}</small>
 <strong>{p?'Welcome, #'+p.jersey+' '+p.last:'Player access'}</strong></div>
 {p&&(i.enabled||claims.length>0)&&<button onClick={()=>show(!open)}>{p.balance.toLocaleString()} {i.currency} ▾</button>}
 {p&&<button onClick={()=>{if(!requests)void act('me');toggle(!requests)}}>My designs ({new Set(data.timeline?.map((r:any)=>r.review)).size})</button>}
 {p?<button disabled={busy} onClick={()=>act('logout')}>Sign out</button>:<button onClick={()=>{show(!open);verify(false);warn('')}}>{open?'Close':'Player sign in'}</button>}</div>
 {open&&!p&&<form key={String(check)} onSubmit={e=>{e.preventDefault();act(check?'verify':'login',Object.fromEntries(new FormData(e.currentTarget)))}}>
 {check?<><p>If matched, a code was sent to the parent email. Check your spam folder or try again with your jersey number if you share a name and birthday.</p><label>Parent verification<input name="code" autoComplete="one-time-code" inputMode="numeric" required pattern="[0-9]{6}"/></label><button type="button" onClick={()=>verify(false)}>Start over</button></>:<>
 <label>Last name<input name="last" required maxLength={60}/></label><label>Birthday<input name="dob" autoComplete="off" placeholder="MMDDYYYY" inputMode="numeric" required pattern="[0-9]{6,8}"/></label>
 <label>Jersey # (optional)<input name="jersey" inputMode="numeric" maxLength={4}/></label></>}
 <button disabled={busy}>{busy?'Checking…':check?'Verify':'Sign in'}</button></form>}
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
 {error&&<p role="alert">{error}</p>}</div><CartRewards.Provider value={p&&i.enabled&&!hasOpen?{player:p.id,offers:offers.filter(o=>o.cents>0),balance:p.balance,currency:i.currency,store}:null}>{children}</CartRewards.Provider></Player.Provider>
}