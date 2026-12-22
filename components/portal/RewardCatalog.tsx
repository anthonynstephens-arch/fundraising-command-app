'use client'
import {useEffect,useState} from 'react'
import type {Player} from '@/lib/manakoa/players'
import s from './Players.module.css'
export default function RewardCatalog({team,currency,api,refresh}:{team:Player[],currency:string,api:(b:any)=>Promise<any>,refresh:()=>Promise<void>}){
 const [catalog,set]=useState<any>({rewards:[],claims:[]}),[prize,kind]=useState(false),[loading,wait]=useState(false),[error,warn]=useState('')
 async function run(body?:any,form?:HTMLFormElement){
  wait(true);warn('')
  try{
   if(body){await api(body);form?.reset();await refresh()}
   set(await api({action:'catalog'}))
  }catch(e){warn(e instanceof Error?e.message:'Refresh to retry.')}
  finally{wait(false)}
 }
 useEffect(()=>{void run()},[])
 return <section><h2>Ways to redeem</h2>
 <p>One discount per team cart. Physical prizes are collected from the team. Removing an offer keeps past claims intact.</p>
 <fieldset disabled={loading}><form className={s.row} onSubmit={e=>{
  e.preventDefault()
  const f=e.currentTarget,d=new FormData(f),cents=prize?0:Math.round(Number(d.get('amount'))*100)
  run({action:'add',title:prize?String(d.get('name')):'$'+(cents/100).toFixed(2)+' off',cost:Number(d.get('cost')),cents},f)
 }}>
 <label>Reward<select value={prize?'prize':'discount'} onChange={e=>kind(e.target.value==='prize')}><option value="discount">Order discount</option><option value="prize">Physical prize</option></select></label>
 <label>Cost in {currency}<input name="cost" required type="number" min="1" max="10000000" placeholder="500"/></label>
 {prize?<label>Prize name<input name="name" maxLength={70} placeholder="Team hoodie" required/></label>:<label>Dollars off<input name="amount" type="number" min=".01" step=".01" max="10000" placeholder="5.00" required/></label>}
 <button className={s.primary}>Add reward</button></form>
 {error&&<p role="alert">{error}</p>}
 {catalog.rewards.map((r:any)=><div key={r.id} className={s.row}><b>{r.title}</b><span>{r.cost.toLocaleString()} {currency}</span><button onClick={()=>run({action:'retire',id:r.id})}>Remove offer</button></div>)}
 <h2>Redemption history</h2>
 {!catalog.claims.length&&<p>No redemptions yet.</p>}
 {catalog.claims.map((c:any)=>{
 const p=team.find(t=>t.id===c.player)
 return <div className={s.row} key={c.id}><b>#{p?.jersey} {p?.first_name} {p?.last_name}</b><span>{c.title} · {c.cost} {currency} · {new Date(c.created_at).toLocaleDateString()}</span>
 {c.state==='pickup'?<><button className={s.primary} onClick={()=>run({action:'deliver',id:c.id})}>Mark collected</button><button onClick={()=>run({action:'return',id:c.id})}>Return points</button></>:<span>{c.state}</span>}</div>})}</fieldset></section>
}