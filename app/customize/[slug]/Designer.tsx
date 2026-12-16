'use client'
import {useEffect,useRef,useState} from 'react'
import {STUDIO_ORIGIN} from '@/lib/portal/product-builder'
import { isManakoaDesigner, MANAKOA_DESIGNER_NAME } from '@/lib/branding/manakoa-designer'
import PrintStudio from '@/components/prints/PrintStudio'
import type {PrintKind} from '@/lib/prints/spec'
import Proof from '@/components/storefront/CustomerDesignProof'

export default function Designer({slug,storeName,graphics,initialProduct,featuredProductIds,approvedArtworkOnly}:{approvedArtworkOnly:boolean;slug:string;storeName:string;graphics:any[];initialProduct:string;featuredProductIds:string[]}){
  const designerName = isManakoaDesigner(slug) ? MANAKOA_DESIGNER_NAME : storeName + ' Designer'
  const [mode,setMode]=useState<'apparel'|PrintKind>(graphics.length&&initialProduct?'apparel':'sticker')
  const [opened,setOpened]=useState<Set<string>>(new Set())
  function changeMode(next:'apparel'|PrintKind){
    setMode(next)
    setOpened(old=>new Set([...old,mode,next]))
  }
  const backUrl=slug==='macac'?'/stores/macac':isManakoaDesigner(slug)?'/stores/play-manakoa/'+slug.replace('manakoa-',''):'/fundraisers/'+slug
  const frame=useRef<HTMLIFrameElement>(null)
  const [target,setTarget]=useState<{url:string;nonce:string}|null>(null)
  const [error,setError]=useState('')
  const [review,setReview]=useState<any>(null)
  const [loading,setLoading]=useState(true)
  const token=useRef(''),context=useRef<any>(null),locked=useRef(false)
  useEffect(()=>{
    let alive=true
    async function start(){
      token.current=new URLSearchParams(location.hash.slice(1)).get('review')||''
      const requested=new URLSearchParams(location.search).get('designer')
      if(!token.current&&(requested==='magnet'||requested==='sticker'))changeMode(requested)
      let productId=initialProduct
      if(token.current){
        const response=await fetch('/api/customer-design',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,token:token.current,action:'status'})})
        const row=await response.json()
        if(!response.ok)throw Error(row.error)
        if(!alive)return
        setReview(row)
        if(row.status!=='revision_requested'){setLoading(false);return}
        if(row.proof.design?.printSpec){
          changeMode(row.proof.design.printSpec.kind);setLoading(false);return
        }
        setMode('apparel')
        context.current={design:row.proof.design,legacyGraphic:row.proof.design?null:row.proof.graphic,garmentColor:row.garmentColor,revision:row.revision,note:row.revision_note}
        productId=row.proof.design?.shopifyProductId||row.productId||initialProduct
      }
      const nonce=crypto.randomUUID()
      const url=new URL('/design',STUDIO_ORIGIN)
      url.search=new URLSearchParams({product:productId,fundraiserOrigin:location.origin,fundraiserNonce:nonce,fundraiserStoreName:storeName,storeCustomer:'1'}).toString()
      if(isManakoaDesigner(slug))url.searchParams.set('storeBrand','my-manakoa-fit')
      if(alive){setTarget({url:url.href,nonce});setLoading(false)}
    }
    void start().catch(e=>{if(alive){setError(e.message);setLoading(false)}})
    return()=>{alive=false}
  },[slug,initialProduct,storeName])
  useEffect(()=>{
    if(!target)return
    function send(data:any){frame.current?.contentWindow?.postMessage({...data,nonce:target!.nonce},STUDIO_ORIGIN)}
    async function receive(event:MessageEvent){
      if(event.origin!==STUDIO_ORIGIN||event.source!==frame.current?.contentWindow)return
      if(event.data?.type==='fc:store-back'){location.assign(backUrl);return}
      if(event.data?.nonce!==target!.nonce)return
      if(event.data.type==='fc:graphics-request'){send({type:'fc:graphics',graphics,featuredProductIds,customerContext:context.current});return}
      if(event.data.type==='fc:customer-cards'){
        const {requestId,productIds,locations}=event.data
        try{
          if(!Array.isArray(productIds)||!productIds.length||productIds.length>48||
            !productIds.every((id:unknown)=>typeof id==='string'&&/^gid:\/\/shopify\/Product\/\d+$/.test(id)))throw Error('Invalid product list.')
          const query=new URLSearchParams({slug,cards:productIds.map((id:string)=>id.split('/').pop()).join(','),locations:String(locations),embroidered:String(event.data.embroidered??0)})
          const response=await fetch('/api/customer-design?'+query,{cache:'no-store'})
          if(!response.ok)throw Error('Preview unavailable.')
          const {prices}=await response.json()
          send({type:'fc:customer-cards-result',requestId,prices})
        }catch{send({type:'fc:customer-cards-result',requestId,prices:{}})}
        return
      }
      if(event.data.type==='fc:customer-quote'){
        try{
          const query=new URLSearchParams({slug,product:event.data.productId,locations:String(event.data.locations),embroidered:String(event.data.embroidered??0)})
          const response=await fetch('/api/customer-design?'+query,{cache:'no-store'})
          const quote=await response.json()
          if(!response.ok)throw Error(quote.error)
          send({type:'fc:customer-quote-result',requestId:event.data.requestId,quote})
        }catch(e){send({type:'fc:customer-quote-result',requestId:event.data.requestId,error:(e as Error).message})}
      }
      if(event.data.type==='fc:customer-checkout'){
        if(locked.current)return
        locked.current=true
        try{
          const body=token.current?{slug,token:token.current,action:'resubmit',revision:context.current.revision,design:event.data.design}:{slug,design:event.data.design,lines:event.data.lines}
          const response=await fetch('/api/customer-design',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
          const result=await response.json()
          if(!response.ok)throw Error(result.error)
          send({type:'fc:customer-checkout-result',requestId:event.data.requestId,result})
        }catch(e){send({type:'fc:customer-checkout-result',requestId:event.data.requestId,error:(e as Error).message})}
        finally{locked.current=false}
      }
    }
    window.addEventListener('message',receive)
    return()=>window.removeEventListener('message',receive)
  },[target,graphics,slug,featuredProductIds,backUrl])
  if(loading)return <main className="custom-apparel"><p role="status">Opening your store designer…</p></main>
  if(error)return <main className="custom-apparel"><h1>{designerName}</h1><p role="alert">{error}</p></main>
  if(review&&review.status!=='revision_requested')return <main className="custom-apparel"><h1>Your design review</h1><p>{review.proof.garment} · {review.proof.variant} · Quantity {review.quantity}</p><strong>{review.status.replaceAll('_',' ')}</strong>{review.revision_note&&<p>{review.revision_note}</p>}<Proof proof={review.proof}/></main>
  if(approvedArtworkOnly&&!graphics.length)return <main className="custom-apparel"><h1>{designerName}</h1><p>There are no approved logos available right now.</p><a href={backUrl}>Back to store</a></main>
  const apparel=target&&initialProduct&&graphics.length>0?<iframe ref={frame} title={designerName} src={target.url} className="store-studio-frame" allow="clipboard-write"/>:<div className="custom-apparel"><p>The apparel designer is unavailable for this store.</p></div>
  if(review&&!review.proof.design?.printSpec)return <main className="store-studio">{apparel}</main>
  return <main className="store-studio studio-shell">
    {!review&&<nav className="studio-rail" aria-label="Choose a product">
      <a href={backUrl} aria-label="Back to store">
        <svg viewBox="0 0 24 24"><path d="M4 11v10h16V11M3 10l2-7h14l2 7a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM10 21v-6h4v6"/></svg>Store
      </a>
      {initialProduct&&graphics.length>0&&<button type="button" aria-pressed={mode==='apparel'} onClick={()=>changeMode('apparel')}>
        <svg viewBox="0 0 24 24"><path d="M9 3a3 3 0 0 0 6 0l4 1 3 5-4 2v10H6V11L2 9l3-5Z"/></svg>Apparel
      </button>}
      <button type="button" aria-pressed={mode==='sticker'} onClick={()=>changeMode('sticker')}>
        <svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 0-9 9c3 0 9-6 9-9ZM12 21v-4a5 5 0 0 1 5-5h4"/></svg>Stickers
      </button>
      <button type="button" aria-pressed={mode==='magnet'} onClick={()=>changeMode('magnet')}>
        <svg viewBox="0 0 24 24"><path d="M4 4h5v9a3 3 0 0 0 6 0V4h5v9a8 8 0 0 1-16 0ZM4 8h5m6 0h5"/></svg>Car Magnets
      </button>
    </nav>}
    <div className="studio-workspace" key="workspace">
      <div hidden={mode!=='apparel'} className="studio-apparel"><h1 className="store-studio-title">{designerName}</h1>{apparel}</div>
      {(['sticker','magnet'] as const).map(kind=>(mode===kind||opened.has(kind))&&<div hidden={mode!==kind} key={kind} className="studio-prints">
        <header><p>{designerName}</p><h1>{kind==='sticker'?'Sticker Designer':'Car Magnet Designer'}</h1></header>
        <PrintStudio kind={kind} storeName={storeName} buyer={{slug,graphics,review,token:token.current,approvedArtworkOnly}}/>
      </div>)}
    </div>
  </main>
}
