'use client'
import {useEffect,useState} from 'react'
import {placements} from '@/lib/artwork/placement'
import Proof from '@/components/storefront/CustomerDesignProof'
export default function Designer({slug,graphics}:{slug:string;graphics:any[]}){
 const [products,P]=useState<any[]>([]),[cursor,C]=useState(''),[options,O]=useState<any>(null),[variantId,V]=useState(''),[graphicId,G]=useState(graphics[0]?.id||''),[qty,Q]=useState(1)
 const [token,T]=useState(''),[row,R]=useState<any>(null),[busy,B]=useState(false),[error,E]=useState(''),[checkout,H]=useState<any>(null)
 const [choice,setChoice]=useState('')
 const [width,setWidth]=useState<string|null>(null)
 const source=graphics.find(g=>g.id===graphicId)
 const widthInput=width??String(source?.print_width_inches??'')
 const inches=Number(widthInput)
 const validWidth=inches>=0.25&&inches<=24&&Math.round(inches*100)/100===inches
 const graphic=source?{...source,print_width_inches:validWidth?inches:source.print_width_inches,garment_placement:choice||source.garment_placement||'full-front'}:null
 const variant=options?.variants.find((v:any)=>v.id===variantId)
 async function request(params:string,body?:any){
   const response=await fetch('/api/customer-design?'+new URLSearchParams({slug})+params,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,...body})}:{cache:'no-store'})
   const data=await response.json();if(!response.ok)throw Error(data.error);return data
 }
 async function run(fn:()=>Promise<void>){B(true);E('');try{await fn()}catch(e){E((e as Error).message)}finally{B(false)}}
 async function loadProducts(after=''){const d=await request(after?'&cursor='+encodeURIComponent(after):'');P(old=>after?[...old,...d.products]:d.products);C(d.cursor)}
 async function status(t:string){const d=await request('',{token:t,action:'status'});R(d);G(d.proof.graphic.id);setChoice(d.proof.graphic.garment_placement);setWidth(String(d.proof.graphic.print_width_inches))}
 useEffect(()=>{const t=new URLSearchParams(location.hash.slice(1)).get('review')||'';T(t);void run(async()=>{if(t)await status(t);else if(graphics.length)await loadProducts()})},[slug])
 const artwork=<><label>Approved artwork <select value={graphicId} onChange={e=>{G(e.target.value);setChoice('');setWidth(null)}}>{graphics.map(g=><option key={g.id} value={g.id}>{g.name} · {g.print_width_inches}″</option>)}</select></label>
 {source&&<div><label>Print width (inches) <input type="number" min="0.25" max="24" step="0.01" value={widthInput} onChange={e=>setWidth(e.target.value)} aria-invalid={!validWidth}/></label>
 <button type="button" disabled={inches===Number(source.print_width_inches)} onClick={()=>setWidth(null)}>Use suggested width ({source.print_width_inches}″)</button>
 {!validWidth&&<p role="alert">Enter 0.25 to 24 inches, with up to two decimal places.</p>}</div>}
 {source?.placement_note&&<p>Store suggestion: {source.placement_note}</p>}
 <label>Your placement <select value={graphic?.garment_placement||'full-front'} onChange={e=>setChoice(e.target.value)}>{Object.entries(placements).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></>
 return <div style={{display:'grid',gap:18}}>{error&&<p role="alert">{error}</p>}
 {token ? row&&<><h2>Your design review</h2><strong>{row.status.replaceAll('_',' ')}</strong>
 <p>{row.proof.garment} · {row.proof.variant} · Quantity {row.quantity}</p>
 {row.status==='revision_requested'&&<><p>Requested changes: {row.revision_note}</p>{artwork}</>}
 <Proof proof={row.status==='revision_requested'?{...row.proof,graphic}:row.proof}/>
 {row.status==='revision_requested'&&<button disabled={busy||!graphic||!validWidth} onClick={()=>void run(async()=>{await request('',{token,action:'resubmit',graphicId,printWidth:inches,placement:graphic?.garment_placement,revision:row.revision});await status(token)})}>Resubmit proof for approval</button>}</>
 : !graphics.length ? <p>The store hasn’t released artwork for custom orders yet.</p>
 : checkout ? <><h2>Your proof is ready</h2><p>Save your review link to see the decision or submit a revision after payment.</p><a href={checkout.reviewUrl}>Your design review link</a><a href={checkout.checkoutUrl}>Continue to Shopify checkout</a></>
 : <><p>Choose a garment and approved artwork. You pay at checkout. Production begins after your store admin approves the proof.</p>
 <label>Garment <select disabled={busy} value={options?.id||''} onChange={e=>{const id=e.target.value;void run(async()=>{O(null);V('');if(id){const d=await request('&product='+encodeURIComponent(id));O(d);V(d.variants[0]?.id||'')}})}}><option value="">Choose a garment</option>{products.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
 {cursor&&<button disabled={busy} onClick={()=>void run(()=>loadProducts(cursor))}>Load more garments</button>}
 {options&&<label>Color and size <select value={variantId} onChange={e=>V(e.target.value)}>{options.variants.map((v:any)=><option key={v.id} value={v.id}>{v.title} · ${v.price.toFixed(2)}</option>)}</select></label>}
 {artwork}{variant&&<Proof proof={{graphic,garment:options.title,image:variant.image}}/>}
 <label>Quantity <input type="number" min={1} max={100} value={qty} onChange={e=>Q(Number(e.target.value))}/></label>
 <button disabled={busy||!variant||!graphic||!validWidth||qty<1||qty>100} onClick={()=>void run(async()=>H(await request('',{productId:options.id,variantId,graphicId,printWidth:inches,placement:graphic?.garment_placement,quantity:qty,price:variant.price})))}>Prepare checkout{variant?' · $'+(qty*variant.price).toFixed(2):''}</button></>}
 </div>
}
