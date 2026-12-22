'use client'
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react'
import styles from '../portal/Players.module.css'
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
   else{set({});show(false);verify(false);await act('me')}
  }catch(e){warn(e instanceof Error?e.message:'Try again.')}
  finally{wait(false)}
 }
 useEffect(()=>{void act('me')},[store])
 return <Player.Provider value={p||null}><div className={styles.bar}>
 <div className={styles.row}><div><small>{i?.enabled?i.name:'MANAKOA • TEAM STORE'}</small>
 <strong>{p?'Welcome, #'+p.jersey+' '+p.last:'Player access'}</strong></div>
 {p&&i.enabled&&<button onClick={()=>show(!open)}>{p.balance.toLocaleString()} {i.currency} ▾</button>}
 {p&&<button onClick={()=>{if(!requests)void act('me');toggle(!requests)}}>My designs ({new Set(data.timeline?.map((r:any)=>r.review)).size})</button>}
 {p?<button disabled={busy} onClick={()=>act('logout')}>Sign out</button>:<button onClick={()=>{show(!open);verify(false);warn('')}}>{open?'Close':'Player sign in'}</button>}</div>
 {open&&!p&&<form key={String(check)} onSubmit={e=>{e.preventDefault();act(check?'verify':'login',Object.fromEntries(new FormData(e.currentTarget)))}}>
 {check?<><p>If matched, a code was sent to the parent email. Check your spam folder or try again with your jersey number if you share a name and birthday.</p><label>Parent verification<input name="code" autoComplete="one-time-code" inputMode="numeric" required pattern="[0-9]{6}"/></label><button type="button" onClick={()=>verify(false)}>Start over</button></>:<>
 <label>Last name<input name="last" required maxLength={60}/></label><label>Birthday<input name="dob" autoComplete="off" placeholder="MMDDYYYY" inputMode="numeric" required pattern="[0-9]{6,8}"/></label>
 <label>Jersey # (optional)<input name="jersey" inputMode="numeric" maxLength={4}/></label></>}
 <button disabled={busy}>{busy?'Checking…':check?'Verify':'Sign in'}</button></form>}
 {open&&p&&i.enabled&&<div><p>Earn {i.rate} {i.currency} per {i.basis==='purchase'?'paid order':'$1 of merchandise'} in this store.</p>
 {p.history.map((h,n)=><p key={n}>{new Date(h.placed_at).toLocaleDateString()} · +{h.points} {i.currency}</p>)}</div>}
 {requests&&p&&<div><h3>Custom apparel · Latest activity</h3>
 {!data.timeline?.length&&<p>Sign in before submitting a design to track it here.</p>}
 {data.timeline?.map((r:any,index:number)=><article key={index}>
 <small>{new Date(r.created_at).toLocaleString()} • {r.review.slice(0,6)} · Version {r.revision}</small>
 <p>{r.garment} · {r.variant} — <b>{({pending_review:'Awaiting approval',approved:'Approved',revision_requested:'Changes requested',released:'Released to production',pending_payment:'Awaiting payment'} as Record<string,string>)[r.status]||r.status?.replaceAll('_',' ')}</b></p>
 {r.feedback&&<p>{r.feedback}</p>}</article>)}</div>}
 {error&&<p role="alert">{error}</p>}</div>{children}</Player.Provider>
}