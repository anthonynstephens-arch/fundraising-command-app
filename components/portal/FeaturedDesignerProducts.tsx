'use client'
import {useEffect,useState} from 'react'
import CatalogBasePrice from './CatalogBasePrice'
type Featured={product_id:string;title:string;image_url:string|null}
export default function FeaturedDesignerProducts({organizationId,campaignId}:{organizationId:string;campaignId:string}){
 const [featured,setFeatured]=useState<Featured[]>([]),[products,setProducts]=useState<any[]>([]),[query,setQuery]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false)
 const context=new URLSearchParams({organizationId,campaignId})
 async function load(){
  const r=await fetch('/api/portal/product-builder?'+context+'&featured=1',{cache:'no-store'}),data=await r.json()
  if(!r.ok)throw Error(data.error)
  setFeatured(data.products)
 }
 useEffect(()=>{void load().catch(e=>setMessage(e.message))},[organizationId,campaignId])
 async function search(){
   setLoading(true);setMessage('')
   try{
     const r=await fetch('/api/portal/product-builder?'+context+'&catalog=1&query='+encodeURIComponent(query)),data=await r.json()
     if(!r.ok)throw Error(data.error)
     setProducts(data.products||[])
   }catch(error){setMessage((error as Error).message)}finally{setLoading(false)}
 }
 async function feature(productId:string,enabled:boolean){
   setBusy(true);setMessage('')
   try{
     const r=await fetch('/api/portal/product-builder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({organizationId,campaignId,action:'feature-product',productId,featured:enabled})}),data=await r.json()
     if(!r.ok)throw Error(data.error)
     await load();setMessage(enabled?'Featured item added. It will appear first in your store’s product chooser.':'Removed from featured items.')
   }catch(error){setMessage((error as Error).message)}finally{setBusy(false)}
 }
 return <section className="agency-card mb-panel featured-manager"><h2>Featured items</h2><p>Choose the garments customers see first when they open “Change product” in your store designer.</p>
 <div className="featured-selected">{featured.map(p=><article key={p.product_id}>{p.image_url&&<img src={p.image_url} alt="" width={64} height={64}/>}<strong>{p.title}</strong><button type="button" disabled={busy} onClick={()=>void feature(p.product_id,false)}>Remove</button></article>)}</div>{!featured.length&&<p>No featured items selected yet. Search the garment catalog below.</p>}
 <form className="mb-search" onSubmit={e=>{e.preventDefault();void search()}}><label>Find garments<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search by product, brand, or style number"/></label><button disabled={loading}>Search garments</button></form>
 {message&&<p role="status">{message}</p>}
 <div className="featured-results">{products.map(p=><article key={p.id}>
   {(p.cardImage?.url||p.featuredImage?.url)&&<img src={p.cardImage?.url||p.featuredImage?.url} alt="" loading="lazy"/>}
   <CatalogBasePrice price={p.basePrice}/>
   <small>{p.vendor}</small><h3>{p.title}</h3>
   <button type="button" disabled={busy||featured.some(f=>f.product_id===p.id)} onClick={()=>void feature(p.id,true)}>{featured.some(f=>f.product_id===p.id)?'Featured':'Add to featured'}</button>
 </article>)}</div>
 </section>
}
