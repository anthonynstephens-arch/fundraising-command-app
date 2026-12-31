'use client'
import RewardCatalog from './RewardCatalog'
import {useEffect,useState} from 'react'
import {age,defaults,valid,rows,type Player,type Program} from '@/lib/manakoa/players'
import s from './Players.module.css'
const fields=['jersey','first_name','last_name','birthday','age','parent_email'] as const
const labels=['Jersey #','First name','Last name','Birthday','Age','Parent email']
type Event={placed_at:string,player:string,reference:string,points:number,backs:Record<string,number>,graphic:string}
export default function PlayerAdmin({org,store,label,rewards}:{org:string,store:string,label:string,rewards:boolean}){
 const [picker,pick]=useState<{store:string,target:string,images:{name:string,collection_name:string|null,id:string,url:string}[]}|null>(null)
 const [filter,findArt]=useState('')
 async function browse(target:string){
  findArt('')
  wait(true);warn('');note('')
  try{
   const {items}=await api({action:'library'})
   pick({store,target,images:items})
  }catch(e){warn(e instanceof Error?e.message:'Artwork unavailable.')}
  finally{wait(false)}
 }
 const [thumbs,setThumbs]=useState<Record<string,string>>({})
 const [pending,setPending]=useState<Pick<Event,'reference'|'points'|'placed_at'>[]>([])
 const [balances,updateBalances]=useState<Record<string,number>>({})
 const [team,set]=useState<Player[]>([]),[form,config]=useState<Program>(defaults),[ledger,events]=useState<Event[]>([]),[products,catalog]=useState<Record<string,string>>({})
 const [busy,wait]=useState(true),[msg,note]=useState(''),[error,warn]=useState(''),[draft,edit]=useState<Player[]>([]),[q,search]=useState(''),[paste,copy]=useState(''),[url,preview]=useState('')
 const path='/api/portal/players?'+new URLSearchParams({org,store})
 async function api(body:any){
  const r=await fetch(path,{method:'POST',body:body instanceof FormData?body:JSON.stringify(body)})
  const d=await r.json()
  if(!r.ok)throw Error(d.error||'Unable to save.')
  return d
 }
 async function run(body?:any){
  wait(true);warn('');note('')
  try{
   if(body){
    const r=await api(body)
    if(r.url){preview(r.url);return}
    pick(null);edit([]);copy('');note(body.action==='adjust'?(body.delta>0?'Balance updated. Parent email queued.':'Balance updated.'):'Saved successfully.')
   }
   const d=await api({action:'load'})
   setThumbs(d.thumbs||{});updateBalances(d.balances);set(d.players);config(d.program);catalog(d.products);events(d.ledger);setPending(d.pending||[])
  }catch(e){warn(e instanceof Error?e.message:'Please try again.')}
  finally{wait(false)}
 }
 useEffect(()=>{pick(null);void run()},[store])
 async function read(file:File){
  wait(true);warn('');note('')
  try{
   if(file.size>8000000)throw Error()
   const x=await import('@e965/xlsx')
   const book=x.read(await file.arrayBuffer(),{type:'array',cellDates:true,dateNF:'yyyy-mm-dd',raw:true,sheetRows:505})
   let result:Player[]=[]
   for(const name of book.SheetNames){
    const sheet=book.Sheets[name]
    if(!sheet?.['!ref'])continue
    const range=x.utils.decode_range(sheet['!ref'])
    range.s.c=0;range.e.c=Math.min(range.e.c,6);range.e.r=Math.min(range.e.r,504)
    const data=x.utils.sheet_to_json<any[]>(sheet,{header:1,raw:false,defval:'',blankrows:false,range})
    const normalized=data.map(row=>row.map(v=>String(v)))
    const raw=x.utils.sheet_to_json<any[]>(sheet,{header:1,raw:true,defval:'',blankrows:false,range})
    raw.forEach((r,i)=>r.forEach((v,j)=>{if(v instanceof Date&&normalized[i])normalized[i][j]=[v.getFullYear(),String(v.getMonth()+1).padStart(2,'0'),String(v.getDate()).padStart(2,'0')].join('-')}))
    const parsed=rows(normalized)
    if(parsed.some(valid)){result=parsed;break}
    if(parsed.length>result.length)result=parsed
   }
   if(!result.length||result.length>500)throw Error()
   edit(result)
  }catch{warn('Use a CSV, Excel or Numbers file with up to 500 rows. You can also paste cells B–G.')}
  finally{wait(false)}
 }
 const matches=(str:string)=>str.toLowerCase().includes(q.trim().toLowerCase())
 const adjustment=(p:Player)=>p.active&&p.id?<Adjustment key={store+p.id+String(balances[p.id])} player={p} balance={balances[p.id]??0} unit={form.currency} save={run}/>:null
 const points=(p:Player)=>balances[p.id!]??0
 const art=(path:string)=><button onClick={()=>run({action:'download',path})}>View PNG</button>
 const heads=<tr>{labels.map(l=><th key={l}>{l}</th>)}<th/></tr>
 const invalid=draft.filter(p=>!valid(p)).length
 const prints=ledger.filter(l=>l.graphic)
 return <div className={s.wrap}><small>PLAY MANAKOA / {label}</small><h1>{rewards?'Rewards':'Player roster'}</h1>
 {error&&<p role="alert">{error}</p>}{msg&&<p role="status">{msg}</p>}
 <fieldset disabled={busy}>
 {rewards?<><section><div className={s.row}><h2>Program settings</h2><label className={s.check}><input type="checkbox" checked={form.enabled} onChange={e=>config({...form,enabled:e.target.checked})}/>{form.enabled?'Earning enabled':'Earning paused'}</label></div>
 <div className={s.row}><label>Program name<input value={form.program} maxLength={60} onChange={e=>config({...form,program:e.target.value})}/></label>
 <label>Currency name<input value={form.currency} maxLength={24} onChange={e=>config({...form,currency:e.target.value})}/></label>
 <label>Earn<input type="number" min="0" max="10000" step=".01" value={form.rate||''} onChange={e=>config({...form,rate:+e.target.value})}/></label>
 <label>For each<select value={form.basis} onChange={e=>config({...form,basis:e.target.value as Program['basis']})}><option value="dollar">Dollar spent</option><option value="purchase">Paid purchase</option></select></label></div>
 <p>A $50 merchandise purchase earns <b>{Math.floor(form.rate*(form.basis==='purchase'?1:50))} {form.currency}</b> when enabled. Whole units only. Excludes tax, shipping and staff orders. Changes apply to new checkouts.</p>
 <button className={s.primary} onClick={()=>run({action:'program',form})}>Save rewards</button></section>
 <RewardCatalog team={team} currency={form.currency} api={api} refresh={()=>run()}/><section><h2>Purchase ledger</h2>
 <p>{ledger.filter(l=>l.points>0).length} credited · {pending.length} awaiting assignment · {pending.reduce((sum,l)=>sum+Number(l.points),0)} pending {form.currency}</p>
 <div className={s.scrollLedger}><table className={s.ledger}><thead><tr><th>Order</th><th>Purchased (ET)</th><th>Player</th><th>Status</th><th>{form.currency}</th></tr></thead>
 <tbody>{[...pending.map(l=>({...l,player:''})),...ledger].map(l=>{
 const p=team.find(p=>p.id===l.player)
 return <tr key={l.reference} className={!l.player?s.pending:undefined}><td>{l.reference}</td><td>{new Date(l.placed_at).toLocaleDateString('en-US',{timeZone:'America/Detroit'})}</td><td>{p?'#'+p.jersey+' '+p.first_name+' '+p.last_name:'—'}</td><td>{!l.player?'Pending match':l.points>0?'Credited':'No credit'}</td><td>{Number(l.points).toLocaleString()}</td></tr>
 })}</tbody></table></div></section>
 <section><h2>Player balances</h2>{team.map(p=><div key={p.id} className={s.balanceLine}><span>#{p.jersey} {p.first_name} {p.last_name}</span><b>{points(p)} {form.currency}</b>{adjustment(p)}</div>)}</section></>:<>
 <section><div className={s.row}><h2>{team.filter(p=>p.active).length} active players</h2><button onClick={()=>edit([{jersey:'',first_name:'',last_name:'',birthday:'',parent_email:''}])}>+ Add player</button>
 <label className={s.file}>Import file<input type="file" accept=".csv,.xls,.xlsx,.numbers" onChange={e=>{const f=e.target.files?.[0];if(f)read(f);e.target.value=''}}/></label></div>
 <p>CSV, Excel or Numbers · Columns B–G in the order below. Age updates from the birthday. Preview before saving.</p>
 <details><summary>Import from Google Sheets</summary><p>Copy columns B–G from your private sheet and paste here. No sharing link needed.</p>
 <textarea value={paste} onChange={e=>copy(e.target.value)} placeholder="Paste selected cells here"/><button onClick={()=>edit(rows(paste.split(/\r?\n/).map(r=>r.split('\t'))))}>Preview rows</button></details>
 {draft.length>0&&<section><h2>{draft.length} to review · {invalid} need correction</h2><p>Use MM/DD/YYYY or YYYY-MM-DD. Editing a player signs them out. Changing their number or last name detaches the previous graphic.</p>
 <div className={s.scroll}><table><thead>{heads}</thead><tbody>{draft.map((p,i)=><tr key={i} aria-invalid={!valid(p)}>{fields.map((f,j)=><td key={f}>{f==='age'?age(p.birthday):<input aria-label={labels[j]} value={p[f]} onChange={e=>edit(draft.map((r,k)=>i===k?{...r,[f]:e.target.value}:r))} onBlur={()=>{if(f==='birthday'){const d=rows([[p.jersey,p.first_name,p.last_name,p.birthday,'',p.parent_email]])[0];if(d)edit(draft.map((r,k)=>i===k?{...r,birthday:d.birthday}:r))}}}/>}</td>)}<td><button onClick={()=>edit(draft.filter((_,j)=>i!==j))}>Remove</button></td></tr>)}</tbody></table></div>
 <button disabled={!!invalid||draft.length>500} className={s.primary} onClick={()=>run({action:'save',rows:draft})}>Save roster</button> <button onClick={()=>edit([])}>Cancel</button></section>}
 <input placeholder="Search players, jerseys or email" type="search" value={q} onChange={e=>search(e.target.value)}/>
 <div className={s.scroll}><table><thead><tr><th>Back</th>{labels.map(l=><th key={l}>{l}</th>)}<th>{form.currency}</th><th>Back graphic</th><th>Account</th></tr></thead>
 <tbody>{team.filter(p=>matches([p.jersey,p.first_name,p.last_name,p.parent_email].join(' '))).map(p=><tr key={p.id}>
 <td>{p.graphic&&thumbs[p.graphic]?<button type="button" style={{padding:2,background:'#9095a3',borderRadius:6}} aria-label={'Preview back for #'+p.jersey+' '+p.last_name} onClick={()=>run({action:'download',path:p.graphic})}><img src={thumbs[p.graphic]} loading="lazy" alt="Back design" style={{display:'block',width:52,height:52,objectFit:'contain'}}/></button>:p.graphic?'Attached':'—'}</td>
 {fields.map(f=><td key={f}>{f==='age'?age(p.birthday):p[f]}</td>)}<td>{points(p)}{adjustment(p)}</td>
 <td>{p.graphic&&<>{art(p.graphic)}<button onClick={()=>run({action:'clear',id:p.id})}>Detach</button></>}
 <label className={s.file}>{p.graphic?'Replace':'Attach PNG'}<input type="file" accept="image/png" onChange={e=>{const f=e.target.files?.[0];if(!f)return;const d=new FormData();d.set('file',f);d.set('id',p.id!);run(d);e.target.value=''}}/></label>
 <button type="button" onClick={()=>browse(p.id!)}>Choose existing artwork</button>
 {picker?.target===p.id&&picker&&picker.store===store&&<dialog ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>pick(null)} style={{width:'min(850px,92vw)',maxHeight:'85vh',border:0,borderRadius:16,padding:20,color:'#232038'}}>
 <div style={{display:'flex',justifyContent:'space-between'}}><h2>Back design for #{p.jersey} {p.last_name}</h2><button type="button" onClick={()=>pick(null)}>Close</button></div>
 <input type="search" style={{width:'100%',marginBottom:16}} aria-label="Search artwork" placeholder="Search artwork name, number or collection" value={filter} onChange={e=>findArt(e.target.value)}/>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(165px,1fr))',gap:14,overflowY:'auto',maxHeight:'58vh'}}>
 {picker.images.filter(item=>filter.toLowerCase().trim().split(/\s+/).every(word=>(item.name+' '+(item.collection_name||'')).toLowerCase().includes(word))).map(item=><div key={item.id} style={{display:'grid',gap:5,whiteSpace:'normal',overflowWrap:'anywhere'}}>
 <img loading="lazy" style={{width:'100%',height:140,objectFit:'contain',background:'#888895'}} src={item.url} alt={item.name}/><strong>{item.name}</strong><small>{item.collection_name}</small>
 <button type="button" disabled={busy} onClick={()=>run({action:'assign',id:p.id,graphicId:item.id})}>Assign this design</button></div>)}
 </div>
 {!picker.images.some(item=>filter.toLowerCase().trim().split(/\s+/).every(word=>(item.name+' '+(item.collection_name||'')).toLowerCase().includes(word)))&&<p>No matching artwork.</p>}
 {error&&<p role="alert">{error}</p>}
 </dialog>}</td>
 <td><button onClick={()=>{edit([p]);window.scrollTo({top:0})}}>Edit</button><button onClick={()=>run({action:'toggle',id:p.id})}>{p.active?'Pause':'Restore'}</button></td></tr>)}</tbody></table></div>
 {!team.length&&!busy&&<p>Add a player or upload a team roster to begin.</p>}</section>
 <Garments products={products} form={form} config={config} save={()=>run({action:'garments',form})}/>
 {!!prints.length&&<section><h2>Print instructions</h2>{prints.map(l=><div className={s.row} key={l.reference}><b>{l.reference}</b><span>{Object.entries(l.backs).map(([id,n])=>'Variant '+id+' × '+n).join(' · ')}</span>{art(l.graphic)}</div>)}</section>}</>}
 </fieldset>
 {url&&<dialog open className={s.art}><button onClick={()=>preview('')}>Close</button><img alt="Back print" src={url}/><a href={url} target="_blank" rel="noreferrer">Open original PNG</a></dialog>}
 </div>
}
function Garments({products,form,config,save}:{products:Record<string,string>,form:Program,config:(v:Program)=>void,save:()=>void}){
 const [q,search]=useState('')
 return <section><h2>Player back prints · {form.products.length} garments</h2><p>Offer the player’s uploaded graphic at no extra charge on selected styles.</p>
 <input type="search" placeholder="Find a garment" value={q} onChange={e=>search(e.target.value)}/>
 <div className={s.scroll}>{Object.entries(products).filter(([,title])=>title?.toLowerCase().includes(q.toLowerCase())).map(([id,title])=><label className={s.check} key={id}><input type="checkbox" checked={form.products.includes(id)} onChange={e=>config({...form,products:e.target.checked?[...form.products,id]:form.products.filter(v=>v!==id)})}/>{title}</label>)}</div>
 <button className={s.primary} onClick={save}>Save eligible garments</button></section>
}
function Adjustment({player,balance,unit,save}:{player:Player,balance:number,unit:string,save:(body:any)=>Promise<void>}){
 const [sign,direction]=useState(1),[value,amount]=useState(''),[reason,explain]=useState('')
 const delta=sign*Number(value)
 const valid=Number(value)>0&&Number.isSafeInteger(delta)&&delta!==0&&Math.abs(delta)<=2147483647&&(sign>0||balance+delta>=0)&&!!reason.trim()
 return <details style={{whiteSpace:'normal'}}>
 <summary style={{cursor:'pointer',fontWeight:600}}>Adjust balance</summary>
 <div style={{display:'grid',gap:9,minWidth:205,padding:'12px 0'}}>
 <label>Action<select value={sign} onChange={e=>direction(Number(e.target.value))}><option value={1}>Add</option><option value={-1}>Deduct</option></select></label>
 <label>{unit}<input type="number" min="1" step="1" value={value} onChange={e=>amount(e.target.value)}/></label>
 <label>Internal reason<input maxLength={180} value={reason} onChange={e=>explain(e.target.value)}/></label>
 <strong>{balance} → {balance+delta} {unit}</strong>
 <small>{sign>0?'Emails the parent on file.':balance+delta<0?'Insufficient balance.':'No email for deductions.'}</small>
 <button type="button" className={s.primary} disabled={!valid} onClick={()=>save({action:'adjust',id:player.id,key:crypto.randomUUID(),expected:balance,delta,reason})}>Apply to #{player.jersey} {player.first_name}</button>
 </div></details>
}
