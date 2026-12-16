'use client'

import {useEffect,useMemo,useRef,useState} from 'react'
import {artworkRatio,renderMockup} from '@/lib/prints/render'
import {magnetMax,parsePrintSpec,printLabel,printSize,stickerSizes,stickerFinishes,type StickerFinish,type PrintKind,type PrintSpec} from '@/lib/prints/spec'
import {encode,openFile,sendJSON,uploadPrint,type Graphic} from './files'
import './print-studio.css'

type Portal={
  editing?:{draftId:string;productId?:string;revision?:string;updatedAt?:string;status?:string;title:string;collectionId:string;record:any}
  organizationId:string;campaignId:string;collections:{shopify_collection_id:string;title:string}[]
  disabled:boolean;getBase:(spec:PrintSpec)=>number;onSaved:(data:any,title:string)=>void
}
type Buyer={approvedArtworkOnly?:boolean;slug:string;graphics:Graphic[];review?:any;token?:string}
type Props={kind:PrintKind;storeName:string;portal?:Portal;buyer?:Buyer}
const money=(n:number)=>'$'+n.toFixed(2)
const palette=['#ffffff','#121b30','#0d62d6','#25cbbc','#ffcb41','#ed4762']
// Prefer a club logo to an individual player name when the picker opens.
function defaultLogo(art:Graphic[]=[]){
  return art.find(g=>/\blogo\b/i.test(g.name))??art[0]??null
}
const sizes=[[6,4],[12,6],[18,12],[24,12]]

export default function PrintStudio({kind,storeName,portal,buyer}:Props){
  const magnet=kind==='magnet',manakoa=storeName==='Play Manakoa'
  const paid=buyer?.review
  const approvedOnly=buyer?.approvedArtworkOnly===true
  const paidLogo=approvedOnly
    ? buyer?.graphics.find(item=>item.id===paid?.proof.graphic?.id&&item.url===paid?.proof.graphic?.url)
    : paid?.proof.graphic
  const editing=portal?.editing
  const original:PrintSpec|undefined=editing?.record.design.printSpec??paid?.proof.design.printSpec
  const currentArtwork=editing?.record.design.artworkFiles?.[0]
  const originalLogo=currentArtwork?{url:currentArtwork,name:'Saved artwork'}:null
  const [width,setWidth]=useState(String(original?.width??(magnet?12:3)))
  const [height,setHeight]=useState(String(original?.height??(magnet?6:3)))
  const [cut,setCut]=useState<PrintSpec['cut']>(original?.cut??(magnet?'rectangle':'contour'))
  const [finish,setFinish]=useState<StickerFinish>(original?.finish??'white')
  const customColor=magnet||finish==='white'
  const [border,setBorder]=useState(original?.border??palette[0])
  const [removeWhite,setRemoveWhite]=useState(original?.removeWhite??false)
  const [graphics,setGraphics]=useState<Graphic[]>(buyer?.graphics??[])
  const [logo,setLogo]=useState<Graphic|null>(originalLogo??paidLogo??defaultLogo(buyer?.graphics))
  const [filter,setFilter]=useState('')
  const [galleryError,setGalleryError]=useState('')
  const [upload,setUpload]=useState<Graphic|null>(null)
  const [working,setWorking]=useState('')
  const [error,setError]=useState('')
  const [preview,setPreview]=useState<{key:string;src:string;file:Blob;ratio:number}|null>(null)
  const [renderError,setRenderError]=useState('')
  const [quote,setQuote]=useState<{key:string;price:number}|null>(null)
  const [quoteError,setQuoteError]=useState('')
  const [reload,setReload]=useState(0)
  const [quantity,setQuantity]=useState(String(paid?.quantity??1))
  const [name,setName]=useState<string|null>(editing?.title??null)
  const [selling,setSelling]=useState(editing?String(editing.record.pricing[0].price):'')
  const [destination,setDestination]=useState('')
  const [collection,setCollection]=useState(editing?.collectionId??'')
  const draft=useRef({key:'',id:''})
  const uploadInput=useRef<HTMLInputElement>(null),dialog=useRef<HTMLDialogElement>(null)
  const photo=magnet?'/print-car.webp':undefined
  const params=new URLSearchParams(portal?{organizationId:portal.organizationId,campaignId:portal.campaignId}:{slug:buyer!.slug}).toString()
  const spec=useMemo(()=>{
    try{return parsePrintSpec({kind,width:Number(width),height:Number(height),cut,border:customColor?border:palette[0],finish:magnet?undefined:finish,removeWhite})}
    catch{return null}
  },[kind,width,height,cut,border,removeWhite,magnet,finish,customColor])
  const source=logo?.url
  const renderKey=JSON.stringify([source,spec])
  const shown=preview?.key===renderKey&&!renderError?preview:null
  const quoteKey=spec?[kind,width,height,cut,finish].join('/'):''
  const price=paid?Number(paid.proof.price):portal&&spec?portal.getBase(spec):quote?.key===quoteKey?quote.price:null
  const title=name??[storeName,magnet?'Car Magnet':stickerFinishes[finish]+' Sticker',spec?printSize(spec):''].join(' · ')
  const sellingPrice=Number(selling)
  const invalidPrice=price===null||!/^\d+(?:\.\d{0,2})?$/.test(selling)||sellingPrice<price||sellingPrice>10000
  const collectionId=collection||portal?.collections[0]?.shopify_collection_id||''
  const ready=portal?!portal.disabled&&!invalidPrice&&title.trim()&&(manakoa?destination:collectionId):
    Number.isInteger(+quantity)&&+quantity>=1&&+quantity<=100
  const isPortal=!!portal,slug=buyer?.slug
  const logos=[...(originalLogo&&!graphics.some(g=>g.url===originalLogo.url)?[originalLogo]:[]),...(upload?[upload]:[]),...(paidLogo&&!graphics.some(g=>g.url===paidLogo.url)?[paidLogo]:[]),...graphics] as Graphic[]
  const filtered=logos.filter(g=>g.name.toLowerCase().includes(filter.trim().toLowerCase()))

  useEffect(()=>{
    if(!isPortal)return
    const controller=new AbortController()
    fetch('/api/portal/product-builder?'+params+'&graphics=1',{signal:controller.signal,cache:'no-store'})
      .then(async response=>{
        if(!response.ok)throw Error()
        const data=await response.json()
        if(controller.signal.aborted)return
        setGraphics(data.graphics)
        setLogo(current=>current??defaultLogo(data.graphics))
      }).catch(()=>{if(!controller.signal.aborted)setGalleryError('Store artwork is unavailable. You can still upload a file.')})
    return()=>controller.abort()
  },[isPortal,params])

  useEffect(()=>()=>{if(upload)URL.revokeObjectURL(upload.url)},[upload])
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview.src)},[preview])
  useEffect(()=>{
    setRenderError('');setError('')
    if(!source||!spec){setPreview(null);return}
    let active=true
    const timer=setTimeout(async()=>{
      try{
        const canvas=await renderMockup(source,spec,photo)
        if(!active)return
        const ratio=await artworkRatio(source,spec.removeWhite)
        const file=await encode(canvas,'image/jpeg')
        if(active)setPreview({key:renderKey,src:URL.createObjectURL(file),file,ratio})
      }catch(e){if(active)setRenderError((e as Error).message)}
    },120)
    return()=>{active=false;clearTimeout(timer)}
  },[renderKey,source,spec,photo])

  useEffect(()=>{
    if(!slug||paid||!quoteKey)return
    const controller=new AbortController()
    setQuoteError('');setQuote(null)
    const timer=setTimeout(()=>{
      sendJSON('/api/customer-design',{action:'print-quote',slug,spec},controller.signal)
        .then(data=>{if(!controller.signal.aborted)setQuote({key:quoteKey,price:data.price})})
        .catch(e=>{if(!controller.signal.aborted)setQuoteError(e.message)})
    },180)
    return()=>{clearTimeout(timer);controller.abort()}
    // Border and background removal have no effect on the unit price.
  },[slug,paid,quoteKey,reload])

  async function pick(file?:File){
    if(approvedOnly||!file||working)return
    setWorking('Opening file…');setError('')
    try{
      const art=await openFile(file)
      const item={url:URL.createObjectURL(art),name:file.name,file:art}
      setFilter('');setUpload(item);setLogo(item)
    }catch(e){setError((e as Error).message)}
    finally{setWorking('')}
  }
  function chooseSize(w:number,h:number){
    setWidth(String(w));setHeight(String(h))
  }
  async function submit(){
    if(working||!shown||!logo||!spec||!ready||price===null)return
    if(approvedOnly&&(!logo.id||logo.file)){setError('Choose an approved logo.');return}
    if(editing?.status==='ACTIVE'&&!window.confirm('Save the new artwork, options and price to the active product?'))return
    setWorking('Saving artwork…');setError('')
    try{
      const [artworkUrl,proofUrl]=await Promise.all([
        logo.file?uploadPrint(params,'art',logo.file):logo.url,
        uploadPrint(params,'proof',shown.file)
      ])
      const payload={spec,artworkUrl,proofUrl}
      if(portal){
        const key=JSON.stringify([renderKey,title,sellingPrice,collectionId,destination])
        if(draft.current.key!==key)draft.current={key,id:crypto.randomUUID()}
        setWorking(editing?'Updating product…':'Saving Shopify draft…')
        const data=await sendJSON('/api/portal/product-builder',{...payload,action:editing?'update-print':'save-print',title:title.trim(),
          ...(editing?{productId:editing.productId,status:editing.status,revision:editing.revision,updatedAt:editing.updatedAt}:{}),
          draftId:editing?.draftId??draft.current.id,organizationId:portal.organizationId,campaignId:portal.campaignId,retailPrice:sellingPrice,
          collectionId,storeDestination:manakoa?destination:undefined})
        portal.onSaved(data,title.trim())
        return
      }
      setWorking(paid?'Sending revision…':'Opening checkout…')
      const data=await sendJSON('/api/customer-design',{...payload,action:'print-checkout',slug,
        graphicId:logo.id,quantity:Number(quantity),price,token:buyer?.token||undefined,revision:paid?.revision})
      if(paid&&data.ok)location.reload()
      else if(data.checkoutUrl)location.assign(data.checkoutUrl)
      else throw Error('Could not open checkout. Try again.')
    }catch(e){
      setError((e as Error).message);setWorking('')
      if(slug&&!paid){setQuote(null);setReload(n=>n+1)}
    }
  }

  return <section className="print-studio" aria-label={magnet?'Car magnet designer':'Sticker designer'}>
    <div className="ps-layout">
      <div className="ps-preview">
        <div className="ps-stage" aria-busy={!!source&&!!spec&&!shown&&!renderError} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void pick(e.dataTransfer.files[0])}}>
          {preview&&source&&spec&&!renderError?<button className="ps-zoom" disabled={!shown} type="button" onClick={()=>dialog.current?.showModal()} aria-label="Enlarge mockup">
            <img src={preview.src} alt={logo?.name+' on '+(magnet?'a car door magnet':'a stack of stickers')}/>
            <span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M7 10h6M10 7v6"/></svg></span>
          </button>:<div className="ps-empty" role="status">{renderError||(!spec?'Check your dimensions.':source?'Creating mockup…':approvedOnly?'Choose an approved logo.':<button type="button" disabled={!!working} onClick={()=>uploadInput.current?.click()}>Drop your logo here or choose a file</button>)}</div>}
        </div>
        <div className="ps-caption" aria-live="polite"><strong>{!magnet&&stickerFinishes[finish]+' · '}{spec?printSize(spec):'Custom size'} · {cut==='contour'?'Contour cut':magnet?'Rectangle':'Square'}</strong>
          <span>{magnet?'Vehicle preview is illustrative.':finish==='clear'?'Clear film shown on glass.':'Preview shows a stack. Sold individually.'}</span>
        </div>
        <dialog ref={dialog} className="ps-modal" onClick={()=>dialog.current?.close()} aria-label="Enlarged mockup">
          <button type="button" onClick={()=>dialog.current?.close()}>Close</button>
          {shown&&<img src={shown.src} alt="Enlarged product preview"/>}
        </dialog>
      </div>
      <div className="ps-right">
        <fieldset disabled={!!working} className="ps-controls">
          {paid&&<div className="ps-note"><strong>Revision requested</strong><p>{paid.revision_note}</p>Your paid size, material, cut and quantity stay the same.</div>}
          <div className="ps-block">
            <div className="ps-heading"><h3>Artwork</h3>
              {!approvedOnly&&<><input ref={uploadInput} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={e=>{void pick(e.target.files?.[0]);e.target.value=''}}/>
              <button type="button" className="ps-upload" onClick={()=>uploadInput.current?.click()}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M3 15v5h18v-5"/></svg>Upload logo</button></>}
            </div>
            {logos.length>10&&<input aria-label="Search artwork" type="search" placeholder="Search artwork" value={filter} onChange={e=>setFilter(e.target.value)}/>}
            {!!logos.length&&<div className="ps-logos">{filtered.map(g=><button type="button" key={g.url} aria-pressed={logo?.url===g.url} title={g.name} onClick={()=>setLogo(g)}>
              <img src={g.url} alt={g.name} loading="lazy"/>
            </button>)}{!filtered.length&&<span>No matching artwork.</span>}</div>}
            <p className="ps-hint">{galleryError||logo?.name||(approvedOnly?'Choose an approved logo.':'PNG, JPG, WebP or SVG up to 25 MB')}</p>
            <label className="ps-check"><input type="checkbox" checked={removeWhite} onChange={e=>setRemoveWhite(e.target.checked)}/>Remove white background</label>
          </div>
          <div className="ps-block">
            {!magnet&&<>
              <h3>Sticker material</h3>
              <div className="ps-finishes">{(Object.keys(stickerFinishes) as StickerFinish[]).map(id=>
                <button type="button" key={id} aria-pressed={finish===id} disabled={!!paid} onClick={()=>setFinish(id)}>
                  <span aria-hidden="true" className={'ps-sample ps-'+id}/>{stickerFinishes[id]}
                </button>)}
              </div>
            </>}
            <h3>Cut shape</h3>
            <div className="ps-options">{(['rectangle','contour'] as const).map(value=><button type="button" key={value} disabled={!!paid} aria-pressed={cut===value} onClick={()=>setCut(value)}>
              {value==='rectangle'?magnet?'Rectangle':'Square':'Contour cut'}{value==='contour'&&magnet&&<small> +10%</small>}
            </button>)}</div>
            <div className="ps-heading"><h3>Size in inches</h3>{magnet&&shown&&!paid&&<button type="button" className="ps-text" onClick={()=>{
              const w=Math.max(1,Math.min(+width,magnetMax,magnetMax*shown.ratio))
              chooseSize(Number(w.toFixed(2)),Math.max(1,Math.min(magnetMax,Number((w/shown.ratio).toFixed(2)))))
            }}>Fit to logo</button>}</div>
            <div className="ps-options">{(magnet?sizes:stickerSizes.map(n=>[n,n])).map(([w,h])=><button type="button" key={w} disabled={!!paid} aria-pressed={+width===w&&+height===h} onClick={()=>chooseSize(w,h)}>{w} × {h}</button>)}</div>
            {magnet&&<div className="ps-numbers"><label>Width<input type="number" inputMode="decimal" min="1" max={magnetMax} step=".01" disabled={!!paid} value={width} onChange={e=>setWidth(e.target.value)}/></label>
              <label>Height<input type="number" inputMode="decimal" min="1" max={magnetMax} step=".01" disabled={!!paid} value={height} onChange={e=>setHeight(e.target.value)}/></label></div>}
            {!spec?<p className="ps-error">Use 1–{magnetMax} inches with up to two decimal places.</p>:cut==='contour'&&<p className="ps-hint">The cut follows your logo within this size. Artwork keeps its proportions.</p>}
            {customColor?<><h3>{cut==='contour'?'Border color':'Background color'}</h3>
            <div className="ps-palette">{palette.map((color,i)=><button type="button" key={color} style={{background:color}} aria-pressed={border===color} aria-label={['White','Navy','Blue','Teal','Gold','Coral'][i]} onClick={()=>setBorder(color)}/>)}
              <label className="ps-custom" title="Custom color"><span>+</span><input type="color" aria-label="Custom color" value={border} onChange={e=>setBorder(e.target.value)}/></label>
            </div></>:<p className="ps-hint">{finish==='clear'?'Transparent areas show the surface underneath.':finish==='glitter'?'The glitter catches light around the printed artwork.':'The foil reflects different colors as the light changes.'} For logos on white, try removing the background.</p>}
          </div>
          {portal?<div className="ps-block">
            <label>Product name<input value={title} maxLength={150} onChange={e=>setName(e.target.value)}/></label>
            {manakoa?<label>Display in<select value={destination} onChange={e=>setDestination(e.target.value)}>
              <option value="">Choose a store</option><option value="volleyball">Manakoa Volleyball</option><option value="flag-football">Manakoa Flag Football</option><option value="both">Both stores</option>
            </select></label>:<label>Store collection<select disabled={!!editing} value={collectionId} onChange={e=>setCollection(e.target.value)}>
              {portal.collections.map(c=><option key={c.shopify_collection_id} value={c.shopify_collection_id}>{c.title||storeName}</option>)}
            </select></label>}
            <div className="ps-numbers">
              <div><h3>Base price</h3><strong>{price===null?'—':money(price)}</strong></div>
              <label>Selling price ($)<input type="number" inputMode="decimal" min={price??0} step=".01" placeholder={price?.toFixed(2)} value={selling} onChange={e=>setSelling(e.target.value)}/></label>
            </div>
            {selling&&invalidPrice?<p className="ps-error">Enter a selling price at or above the base price.</p>:<p className="ps-hint">{price!==null&&!invalidPrice?storeName+' receives '+money(Math.round((Math.round(sellingPrice*100)-Math.round(price*100))*.75)/100)+' per sale.':'Your store receives 75% of the markup.'}</p>}
          </div>:<div className="ps-block">
            <div className="ps-quantity">
              <div><h3>{spec?printLabel(spec):'Item'}</h3><span>{price===null?'Calculating…':money(price)+' each'}</span></div>
              <label>Quantity<input disabled={!!paid} type="number" inputMode="numeric" min="1" max="100" step="1" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
              <div><h3>{paid?'Paid':'Subtotal'}</h3><strong>{price===null||!ready?'—':money(price*+quantity)}</strong></div>
            </div>
            {!ready&&<p className="ps-error">Choose 1 to 100 items.</p>}
            {!paid&&<p className="ps-hint">Your store reviews the artwork after payment and before production.</p>}
          </div>}
          {quoteError&&<p className="ps-error" role="alert">{quoteError} <button type="button" onClick={()=>setReload(n=>n+1)}>Retry</button></p>}
          {error&&<p className="ps-error" role="alert">{error}</p>}
          <button type="button" className="ps-primary" onClick={()=>void submit()} disabled={!shown||!ready||price===null||!!working}>
            {working||(editing?'Save print changes':portal?'Save Shopify draft':paid?'Submit revised design':'Continue to checkout')}
          </button>
          {portal&&!editing&&<p className="ps-hint">Review the saved proof before publishing it to your store.</p>}
        </fieldset>
      </div>
    </div>
  </section>
}
