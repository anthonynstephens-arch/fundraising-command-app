'use client'
import {useRouter} from 'next/navigation'
import {useEffect,useState,useTransition} from 'react'
type Collection={id:string;name:string;organizationId:string;organizationName:string}
export default function CollectionSwitcher({campaignId,inHeader=false,currentName,organizationId,dropdown=false,compact=false}:{campaignId?:string;inHeader?:boolean;currentName?:string;organizationId?:string;dropdown?:boolean;compact?:boolean}) {
 const router=useRouter()
 const [pending,startTransition]=useTransition()
 const [collections,setCollections]=useState<Collection[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('')
 useEffect(()=>{let alive=true;fetch('/api/portal/collections',{cache:'no-store'}).then(async r=>{if(!r.ok)throw new Error('Unable to load your collections.');return r.json()}).then(d=>{if(alive)setCollections(d.collections||[])}).catch(e=>{if(alive)setError(e.message)});return()=>{alive=false}},[])
 async function change(id:string){setBusy(true);setError('');try{const r=await fetch('/api/portal/collections',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({campaignId:id})});const d=await r.json();if(!r.ok)throw new Error(d.error);startTransition(()=>router.push(d.url));setBusy(false)}catch(e){setError(e instanceof Error?e.message:'Unable to switch.');setBusy(false)}}
 if(!inHeader&&!dropdown&&collections.length<2)return error?<p role="alert">{error}</p>:null
 const visibleCollections=(inHeader||dropdown)&&organizationId?collections.filter(c=>c.organizationId===organizationId):collections
 const multipleOrganizations=new Set(visibleCollections.map(c=>c.organizationId)).size>1
 if(dropdown)return <div className="portal-collection-select">
   <label htmlFor="portal-current-collection">{compact?"Viewing":"Currently viewing"}</label>
   <select id="portal-current-collection" aria-label="Currently viewing collection" value={campaignId||''} disabled={busy||pending||!visibleCollections.length} onChange={e=>void change(e.target.value)}>
     {!visibleCollections.length&&<option value={campaignId||''}>{currentName||'Loading collections…'}</option>}
     {visibleCollections.map(c=><option key={c.id} value={c.id}>{multipleOrganizations?c.organizationName+' · ':''}{c.name}</option>)}
   </select>
   {error&&<p role="alert">{error}</p>}
 </div>
 return <section className={inHeader?"portal-collection-picker overview-collection-picker":"portal-collection-picker"} aria-label="My collections">
   <h2>{inHeader?"Your collections":"My collections"}</h2>
   {inHeader&&<p className="overview-current"><span aria-hidden="true">●</span> Currently viewing <strong>{collections.find(c=>c.id===campaignId)?.name||currentName||"Your collection"}</strong></p>}
   <div className="portal-collection-buttons" role="group" aria-label="Switch assigned collection" aria-busy={busy||pending}>
     {visibleCollections.map(c=><button key={c.id} type="button" aria-pressed={campaignId===c.id} disabled={busy||pending} onClick={()=>{if(campaignId!==c.id)void change(c.id)}}>
       {multipleOrganizations&&<small>{c.organizationName}</small>}
       <span>{c.name}</span>
       {campaignId===c.id&&<small className="collection-current-label">✓ Viewing</small>}
     </button>)}
   </div>
   {error&&<p role="alert">{error}</p>}
 </section>
}
