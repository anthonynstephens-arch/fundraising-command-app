'use client'
import {useEffect,useRef,useState,type ComponentProps} from 'react'
import {assetIds,originalStyle,pageLabel,storePath,validateStyle,type StorePage,type ClubAvailability,type StoreStyle,type Studio,type Banner} from '@/lib/store-style/model'
import type {MacacStorefront} from '@/components/storefront/MacacStorefront'
import Controls,{sampleProducts,titleFor} from './Controls'
import Preview from './Preview'
import './editor.css'

type Catalog=ComponentProps<typeof MacacStorefront>['campaign']
type Props={page?:StorePage;clubs?:ClubAvailability;destinations?:{page:StorePage;campaignId:string}[];organizationId:string;campaignId:string;initial:Studio;platform:boolean;campaign:Catalog;prepared?:Catalog;showDesigner:boolean}
const paths:Record<string,string>={
 theme:'M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 0-4h-1a2 2 0 0 1 0-4h6c2 0 3-1 3-3 0-4-5-7-9-7ZM7 11h.1M10 7h.1M15 7h.1',
 header:'M3 4h18v16H3z M3 10h18 M7 7h2',
 hero:'M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M16 8h.05',
 story:'M4 5h16M4 10h12M4 15h16M4 20h8',
 collection:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 feature:'M12 2l2.9 6.6L22 10l-5.3 4.7L18 22l-6-3.5L6 22l1.3-7.3L2 10l7.1-1.4z',
 footer:'M3 4h18v16H3z M3 14h18 M7 17h2',
 versions:'M3 4v6h6 M3 10a9 9 0 1 1 1.5 7 M12 7v5l3 2',
 back:'M20 12H4 M10 6l-6 6 6 6', next:'M9 6l6 6-6 6',
 undo:'M8 5l-5 5 5 5M3 10h12a6 6 0 0 1 6 6v2',redo:'M16 5l5 5-5 5M21 10H9a6 6 0 0 0-6 6v2',
 screen:'M3 4h18v13H3z M9 21h6 M12 17v4',phone:'M7 2h10v20H7z M11 18h2',
 up:'M6 15l6-6 6 6',down:'M6 9l6 6 6-6',hide:'M3 3l18 18 M9 5C14 3 19 7 22 12l-3 4M6 7l-4 5q6 10 14 6',
 show:'M2 12q10-15 20 0-10 15-20 0zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 add:'M12 4v16M4 12h16',open:'M4 8V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
 close:'M5 5l14 14M19 5L5 19',saved:'M4 12l5 5L20 6'
}
function Icon({name}:{name:string}){
 return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]||paths.hero}/></svg>
}
function stamp(value:string|null){
 if(!value)return 'Original store design'
 return new Date(value).toLocaleString('en-US',{timeZone:'America/Detroit',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})+' ET'
}
function same(a:StoreStyle,b:StoreStyle){return JSON.stringify(a)===JSON.stringify(b)}

export default function Editor({page='macac',clubs,destinations=[],initial,organizationId,campaignId,platform,campaign,prepared,showDesigner}:Props){
 const manakoa=page!=='macac',home=page==='home'
 const defaultStyle=originalStyle(page)
 const label=pageLabel(page)
 const sectionTitle=(id:string)=>home&&id==='collection'?'Club cards':home&&id==='feature'?'Club spotlight':titleFor(style,id)
 const [state,setState]=useState(initial)
 const [style,setStyle]=useState(initial.draft)
 const [images,setImages]=useState(initial.images)
 const [past,setPast]=useState<StoreStyle[]>([])
 const [future,setFuture]=useState<StoreStyle[]>([])
 const [section,setSection]=useState('')
 const [focus,setFocus]=useState({id:''})
 const [mobile,setMobile]=useState(false)
 const [full,setFull]=useState(false)
 const [showCatalog,setShowCatalog]=useState(false)
 const [busy,setBusy]=useState('')
 const [notice,setNotice]=useState('')
 const [error,setError]=useState('')
 const [stale,setStale]=useState(false)
 const locked=useRef(false)
 const last=useRef({key:'',time:0})
 const dialog=useRef<HTMLDialogElement>(null)
 const side=useRef<HTMLDivElement>(null)
 const current=showCatalog&&prepared?prepared:campaign
 const sample=!manakoa&&!current?.products.length
 const products=sample?sampleProducts:(current?.products||[]).map(p=>({id:p.id,title:p.title,url:p.images[0]?.url||''}))
 const query='?'+new URLSearchParams({org:organizationId,campaign:campaignId})
 const back=platform?'/dashboard/organizations/'+organizationId:'/portal'+query
 const dirty=!same(style,state.draft)
 const changed=!same(style,state.published)
 useEffect(()=>{
  if(!dirty)return
  const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
  window.addEventListener('beforeunload',warn)
  return ()=>window.removeEventListener('beforeunload',warn)
 },[dirty])
 const hidden=style.hidden.includes(section)
 const index=style.order.indexOf(section)
 const editable=section!=='collection'&&index>=0
 const all=['header',...style.order,'footer']
 useEffect(()=>{
  if(!dirty&&!busy)return
  function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=''}
  window.addEventListener('beforeunload',warn)
  return ()=>window.removeEventListener('beforeunload',warn)
 },[dirty,busy])
 useEffect(()=>{
  if(!notice)return
  const id=setTimeout(()=>setNotice(''),3800)
  return ()=>clearTimeout(id)
 },[notice])
 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!dialog.current?.open)setFull(false)}
  window.addEventListener('keydown',onKey)
  return ()=>window.removeEventListener('keydown',onKey)
 },[])
 function edit(next:StoreStyle,key=''){
  if(same(style,next))return
  const now=Date.now()
  if(!key||key!==last.current.key||now-last.current.time>650)setPast(p=>[...p.slice(-49),style])
  last.current={key,time:now}
  setStyle(next);setFuture([]);setNotice('');if(!stale)setError('')
 }
 function patch(change:Partial<StoreStyle>){
  const keys=Object.keys(change)
  const key=keys.length===1&&!['hidden','order','tiles','banners','logo','heroImage','featureImage','storyImage','heroMobile'].includes(keys[0])?keys[0]:''
  edit({...style,...change},key)
 }
 function undo(redo=false){
  const from=redo?future:past
  if(!from.length||locked.current)return
  last.current.key=''
  if(redo){setFuture(from.slice(0,-1));setPast([...past,style])}
  else{setPast(from.slice(0,-1));setFuture([...future,style])}
  setStyle(from[from.length-1]);setNotice('');if(!stale)setError('')
 }
 function select(id:string,scroll=true){
  if(locked.current)return
  setSection(id)
  if(scroll&&id&&id!=='versions')setFocus({id})
  side.current?.scrollTo({top:0})
 }
 function toggle(id:string){
  const hide=!style.hidden.includes(id)
  patch({hidden:hide?[...style.hidden,id]:style.hidden.filter(k=>k!==id)})
  if(!hide)setFocus({id})
 }
 function move(id:string,direction:number){
  const order=[...style.order],from=order.indexOf(id),to=from+direction
  if(from<0||to<0||to>=order.length)return
  order.splice(from,1);order.splice(to,0,id)
  patch({order});setFocus({id})
 }
 function add(){
  const id='banner-'+crypto.randomUUID()
  const b:Banner={id,image:'',alt:'',caption:'',title:home?'Team news':'New collection',text:'',cta:home?'Shop the clubs':'Explore the collection',target:'collection',layout:'left',focusX:50,focusY:50}
  const order=[...style.order]
  order.splice(order.indexOf('collection'),0,id)
  patch({banners:[...style.banners,b],order});select(id)
 }
 function remove(){
  if(!window.confirm('Remove this banner from the draft? You can undo this edit.'))return
  patch({banners:style.banners.filter(b=>b.id!==section),hidden:style.hidden.filter(id=>id!==section),order:style.order.filter(id=>id!==section)})
  select('')
 }
 function restore(next:StoreStyle){
  if(dirty&&!window.confirm('Replace the current edits in your preview? You can undo this change.'))return
  edit(next);select('');setFocus({id:''});setNotice('Loaded in preview. Publish to update the storefront.')
 }
 async function submit(action:'save'|'publish'|'upload',file?:File,onPhoto?:(id:string)=>void){
  if(locked.current||stale)return
  setError('');setNotice('')
  locked.current=true
  setBusy(file?'Uploading…':action==='save'?'Saving…':'Publishing…')
  try{
   let body:FormData|string
   if(file){
    if(!file.size||file.size>=4194304||!['image/jpeg','image/png','image/webp'].includes(file.type)){
     setError('Choose a JPG, PNG or WebP smaller than 4 MB.');return
    }
    const form=new FormData()
    form.set('action','upload');form.set('file',file);form.set('organizationId',organizationId);form.set('campaignId',campaignId);if(home)form.set('home','1');body=form
   }else{
    try{validateStyle(style)}catch(e){setError(e instanceof Error?e.message:'Check the highlighted fields.');return}
    if(assetIds(style).some(id=>!images[id])){setError('One or more photos are missing. Upload them again.');return}
    body=JSON.stringify({action,organizationId,campaignId,...(home?{home:'1'}:{}),revision:state.revision,style})
   }
   const reply=await fetch('/api/store-style',{method:'POST',headers:file?{}:{'content-type':'application/json'},body})
   const result=await reply.json().catch(()=>null)
   if(!reply.ok||!result){
    if(reply.status===409)setStale(true)
    setError(result?.error||(reply.status===429?'Please wait before trying again. Your changes are still in the preview.':'Request could not be confirmed. Your preview is unchanged.'))
    return
   }
   if(file){
    if(!result.id||!result.url)throw Error('Invalid image')
    setImages(old=>({...old,[result.id]:result.url}))
    onPhoto?.(result.id)
    setNotice('Image added to the preview.')
    return
   }
   const next:Studio=result.data
   if(!next?.draft)throw Error('Missing draft')
   setState(next);setStyle(next.draft);setImages(old=>({...old,...next.images}))
   last.current.key=''
   setNotice(action==='publish'?'Storefront design published. Ordering settings are unchanged.':'Private draft saved.')
  }catch{setError(file?'Could not confirm the upload. Please try again.':'Could not confirm the save. Check your connection before trying again.')}
  finally{setBusy('');locked.current=false}
 }
 function icon(name:string,label:string,click:()=>void,disabled=false){
  return <button type="button" className="se-icon" aria-label={label} title={label} disabled={disabled||!!busy} onClick={click}><Icon name={name}/></button>
 }
 function row(id:string){
  const idx=style.order.indexOf(id),title=sectionTitle(id),isHidden=style.hidden.includes(id)
  return <div className="se-row" data-hidden={isHidden} key={id}>
   <button type="button" className="se-row-main" onClick={()=>select(id)}><Icon name={id}/><span>{title}</span></button>
   {idx>=0&&<>
    {icon('up','Move '+title+' up',()=>move(id,-1),!idx)}
    {icon('down','Move '+title+' down',()=>move(id,1),idx===style.order.length-1)}
    {id!=='collection'&&icon(isHidden?'hide':'show',(isHidden?'Show ':'Hide ')+title,()=>toggle(id))}
   </>}
   {icon('next','Edit '+title,()=>select(id))}
  </div>
 }

 const active=section&&([...all,'theme','versions'].includes(section))?section:''
 const draftLabel=dirty?'Unsaved edits':!changed?(state.publishedAt?'Published':'Original design'):'Draft saved'
 return <div className="se-editor" data-full={full}>
  <div className="se-top">
   <div className="se-name">
    <a href={back} aria-label={platform?'Back to organization':'Back to portal'} className="se-icon"><Icon name="back"/></a>
    <div><h1>Storefront studio</h1><span>{manakoa?(home?'Play Manakoa · Home':'Manakoa · '+label):'MACAC · The Collection'}</span></div>
   </div>
   <div className="se-history">
    {icon('undo','Undo',()=>undo(),!past.length)}
    {icon('redo','Redo',()=>undo(true),!future.length)}
    <span aria-live="polite" data-dirty={dirty}>{busy||draftLabel}</span>
   </div>
   <div className="se-actions">
    <a className="se-visit" href={storePath(page)} target="_blank" rel="noopener">View store ↗</a>
    <button className="se-btn" disabled={!!busy||!dirty||stale} onClick={()=>void submit('save')}>Save draft</button>
    <button className="se-btn se-solid" disabled={!!busy||!changed||stale} onClick={()=>dialog.current?.showModal()}>Publish design</button>
   </div>
  </div>
  <div className="se-layout">
   <div className="se-sidebar" ref={side}>
    <fieldset className="se-form" disabled={!!busy}>
    {!active?<div className="se-list">
     <div className="se-intro"><h2>Store design</h2><p>Choose a section here or click it in the preview.</p></div>
     {manakoa&&destinations.length>1&&<label className="se-field se-destination">
      Editing page
      <select value={page} onChange={e=>{
       const next=destinations.find(d=>d.page===e.target.value)
       if(!next||next.page===page)return
       const params=new URLSearchParams({org:organizationId,campaign:next.campaignId})
       if(next.page==='home')params.set('home','1')
       window.location.assign('/portal/storefront?'+params)
      }}>
       {destinations.map(d=><option key={d.page} value={d.page}>{pageLabel(d.page)}</option>)}
      </select>
     </label>}
     <h3>Brand</h3>
     {row('theme')}
     <h3>Page sections</h3>
     {all.map(row)}
     <button type="button" className="se-btn se-add" disabled={style.banners.length>=4} onClick={add}><Icon name="add"/>Add banner</button>
     {style.banners.length>=4&&<small>All four additional banners are in use.</small>}
     {!home&&<>
      <h3>Customer designer</h3>
      <a className="se-pricing" target="_blank" rel="noopener" href={'/portal/product-builder'+query+'&tab=customer-pricing'}>
       <span>Customer pricing <small>Set the markup above base price</small></span><Icon name="open"/>
      </a>
     </>}
     <h3>Versions</h3>
     {row('versions')}
     <small>Save a private working draft. Only published designs appear in the store.</small>
    </div>:<>
     <div className="se-paneltitle">
      <button type="button" className="se-link" onClick={()=>select('')}><Icon name="back"/>All sections</button>
      <div className="se-line"><h2>{sectionTitle(active)}</h2>
       {editable&&icon(hidden?'hide':'show',hidden?'Show section':'Hide section',()=>toggle(active))}
      </div>
     </div>
     <div className="se-controls">
      {hidden&&<div className="se-callout">This section is hidden. <button className="se-link" type="button" onClick={()=>toggle(active)}>Show section</button></div>}
      {active==='versions'?<>
       <p>Restore a design in the preview. Your storefront stays as it is until you publish.</p>
       {([
        ['Saved draft',state.updatedAt,state.revision?state.draft:null],
        ['Currently published',state.publishedAt,state.published],
        ['Previous publication',null,state.previous],
        [label+' original',null,defaultStyle]
       ] as const).map(([name,at,next])=>next&&<div key={name} className="se-version"><strong>{name}</strong>{at&&<small>{stamp(at)}</small>}
        <button type="button" className="se-btn" disabled={same(style,next)} onClick={()=>restore(next)}>{same(style,next)?'In preview':'Load in preview'}</button>
       </div>)}
      </>:<Controls page={page} key={active+(showCatalog?'products':'store')} section={active} style={style} change={patch} images={images}
       products={products} designer={showDesigner} upload={(file,cb)=>void submit('upload',file,cb)}
       sample={sample} groupUrl={'/portal/products'+query} remove={remove} mobile={mobile}
       switchDevice={mode=>{setMobile(mode);setFocus({id:section})}}/>}
      <button className="se-btn" type="button" onClick={()=>select('')}>Done editing section</button>
     </div>
    </>}
    </fieldset>
   </div>
   <div className="se-workspace">
    <div className="se-tools">
     {prepared?<select aria-label="Preview products" value={showCatalog?'assigned':'public'} disabled={!!busy} onChange={e=>setShowCatalog(e.target.value==='assigned')}>
      <option value="public">Store sample</option><option value="assigned">Assigned products</option>
     </select>:<span>{sample?'Store sample':'Store preview'}</span>}
     <div className="se-segment">
      {[false,true].map(phone=><button key={String(phone)} aria-label={phone?'Phone preview':'Desktop preview'} type="button" aria-pressed={phone===mobile} onClick={()=>setMobile(phone)}>
       <Icon name={phone?'phone':'screen'}/><span>{phone?'Phone':'Desktop'}</span>
      </button>)}
     </div>
     <button className="se-expand" type="button" onClick={()=>setFull(!full)}><Icon name={full?'close':'open'}/>{full?'Edit':'Preview'}</button>
    </div>
    <Preview page={page} clubs={clubs} style={style} images={images} mobile={mobile} campaign={current} showDesigner={showDesigner}
     select={id=>select(id,false)} inspect={!full} focus={focus}/>
    <div className="se-note">{showCatalog?'Assigned products · Private preview':sample?'Sample items · Ordering is off':'Store preview'}<span>{full?'Shopping is disabled in previews':'Click a section to edit it'}</span></div>
   </div>
  </div>
  {(error||notice||busy)&&<div className="se-toast" role={error?'alert':'status'} data-error={!!error}>
   <span>{error||busy||notice}</span>
   {stale&&<button onClick={()=>window.location.reload()}>Reload</button>}
   {!stale&&!busy&&<button aria-label="Dismiss" onClick={()=>{setNotice('');setError('')}}><Icon name="close"/></button>}
  </div>}
  <dialog ref={dialog} className="se-dialog" aria-labelledby="se-publish">
   <h2 id="se-publish">Publish this design?</h2>
   <p>{manakoa?'This updates only the '+label+' page.':'This updates the public MACAC storefront, including its sample page.'} The current design will be available in Design history.</p>
   <p>Ordering, prices, inventory and the customer designer setting stay unchanged.</p>
   <div className="se-actions">
    <button className="se-btn" autoFocus onClick={()=>dialog.current?.close()}>Cancel</button>
    <button className="se-btn se-solid" onClick={()=>{dialog.current?.close();void submit('publish')}}>Publish to {label}</button>
   </div>
  </dialog>
 </div>
}
