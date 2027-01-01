'use client'
import {useEffect,useState} from 'react'
import ReleaseBadge from '@/components/storefront/ReleaseBadge'
import {looks,colors,remaining,type Rule,type Listing} from '@/lib/manakoa/releases'
import css from './ClubReleases.module.css'

export default function ClubReleases({campaignId,organizationId}:{campaignId:string,organizationId:string}){
 const [list,setList]=useState<Listing[]>([]),[id,choose]=useState(''),[name,setName]=useState('')
 const [rule,set]=useState<Rule>({}),[busy,wait]=useState(true),[message,say]=useState(''),[filter,search]=useState('')
 const p=list.find(x=>x.id===id)
 const preview={product:id,revision:p?.release?.revision||0,rule,used:p?.release?.used||{}}
 const used=Object.values(preview.used).reduce((a,b)=>a+b,0)
 const limited=rule.total!==undefined||!!rule.sizes
 const changed=JSON.stringify(rule)!==JSON.stringify(p?.release?.rule||{})
 function select(x:Listing){choose(x.id);set(x.release?.rule||{});say('')}
 function edit(patch:Partial<Rule>){set({...rule,...patch});say('')}
 useEffect(()=>{
  const c=new AbortController()
  fetch('/api/portal/releases?'+new URLSearchParams({campaignId,organizationId}),{signal:c.signal,cache:'no-store'}).then(async r=>{
   const d=await r.json();if(!r.ok)throw Error(d.error)
   setList(d.products);setName(d.name)
   if(d.products.length)select(d.products[0]);else say('No active products yet.')
  }).catch(e=>{if(!c.signal.aborted)say(e.message)}).finally(()=>{if(!c.signal.aborted)wait(false)})
  return ()=>c.abort()
 },[campaignId,organizationId])
 async function save(){
  wait(true);say('')
  try{
   const r=await fetch('/api/portal/releases',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({campaignId,organizationId,product:id,rule,revision:preview.revision})})
   const d=await r.json();if(!r.ok)throw Error(d.error)
   setList(list.map(x=>x.id===id?{...x,release:d.release}:x));set(d.release.rule);say('Saved for '+name+'.')
  }catch(e){say((e as Error).message)}finally{wait(false)}
 }
 const sizes=(n:number)=>Object.fromEntries((p?.sizes||[]).map(s=>[s,n]))
 const input=(value:number,apply:(v:number)=>void)=><input type="number" min="0" required step="1" value={Number.isFinite(value)?value:''} onChange={e=>apply(e.target.valueAsNumber)}/>
 return <section className={css.panel}>
  <small>{name||'Manakoa'}</small><h2>Product releases</h2>
  <p>Settings apply only to this club. Other storefronts and public Shopify links stay unchanged.</p>
  {busy&&!p&&<p>Loading products…</p>}
  {p&&<form onSubmit={e=>{e.preventDefault();if(!busy&&changed)void save()}}>
   <fieldset disabled={busy}>
    <div className={css.choose}>
     <input aria-label="Filter products" type="search" placeholder="Find a product" value={filter} onChange={e=>search(e.target.value)}/>
     <select value={id} aria-label="Product" onChange={e=>{
       if(!changed||window.confirm('Discard unsaved changes to this product?'))select(list.find(x=>x.id===e.target.value)!)
     }}>{list.filter(x=>x.id===id||x.title.toLowerCase().includes(filter.trim().toLowerCase())).map(x=><option key={x.id} value={x.id}>{x.title}{x.release?.rule.exclusive?' · Players only':''}{Number.isFinite(remaining(x.release))?' · '+remaining(x.release)+' left':''}</option>)}</select>
    </div>
    <div className={css.editor}>
     <div><div className={css.preview}>{p.image&&<img src={p.image} alt=""/>}<div><ReleaseBadge release={preview}/></div></div>
      <h3>{p.title}</h3><p>{used} sold or held during limited releases{limited?' · '+remaining(preview)+' left':''}</p>
     </div>
     <div>
      <label><input type="checkbox" checked={!!rule.exclusive} onChange={e=>edit({exclusive:e.target.checked})}/> Players only</label>
      <p>Everyone sees the tile. Only signed-in players for this club can buy it.</p>
      <label><input type="checkbox" checked={limited} onChange={e=>edit({sizes:undefined,total:e.target.checked?30:undefined})}/> Special release</label>
      {limited&&<>
       <div className={css.options}>{['All sizes combined','By size'].map((title,i)=><button key={title} type="button" aria-pressed={!!rule.sizes===!!i} onClick={()=>{if(!!i!==!!rule.sizes)edit(i?{sizes:sizes(5),total:undefined}:{sizes:undefined,total:30})}}>{title}</button>)}</div>
       {rule.sizes?<><div className={css.sizes}>{p.sizes.map(s=><label key={s}>{s}{input(rule.sizes![s]??0,n=>edit({sizes:{...rule.sizes,[s]:n}}))}<small>{preview.used[s]||0} used</small></label>)}</div>
        <p>Each size shares its cap across colors and fits. Zero marks it sold out.</p></>:<label>Total units across all variants {input(rule.total!,total=>edit({total}))}</label>}
       <p>Counts start when you enable a cap. Editing or re-enabling it keeps earlier limited sales. Open checkouts hold units for about 20 minutes.</p>
      </>}
      {(limited||rule.exclusive)&&<>
       <h3>Badge style</h3><div className={css.options}>{looks.map(style=><button key={style} type="button" aria-pressed={(rule.style||'Pill')===style} onClick={()=>edit({style})}>{style}</button>)}</div>
       <div className={css.swatches}>{(Object.keys(colors) as (keyof typeof colors)[]).map(color=><button type="button" key={color} aria-label={color} title={color} style={{background:colors[color]}} aria-pressed={(rule.color||'Grape')===color} onClick={()=>edit({color})}/>)}</div>
       <label><input type="checkbox" checked={!!rule.pulse} onChange={e=>edit({pulse:e.target.checked})}/> Pulse badge</label>
      </>}
      <button className={css.save} type="submit" disabled={!changed}>{busy?'Saving…':'Save release settings'}</button>
     </div>
    </div>
   </fieldset>
  </form>}
  <div role="status">{message}</div>
 </section>
}
