'use client'
import ManakoaSales from './ManakoaSales'
import PrintStudio from '@/components/prints/PrintStudio'
import {printBase,printSize,printFinish,type PrintKind} from '@/lib/prints/spec'
import {savedViews} from '@/lib/portal/saved-products'
import ClubReleases from '@/components/portal/ClubReleases'
import StoreSectionsEditor from './StoreSectionsEditor'
import FeaturedDesignerProducts from './FeaturedDesignerProducts'
import CustomerDesignerPricing from './CustomerDesignerPricing'
import CatalogBasePrice from './CatalogBasePrice'
import {useEffect,useRef,useState} from 'react'
import {STUDIO_ORIGIN,catalogImageUrl,catalogBasePrice} from '@/lib/portal/product-builder'
import {recordActivity} from '@/lib/activity/client'
import StoreDesignerArtwork from './StoreDesignerArtwork'
import './product-builder.css'

const fits=['Unisex','Women’s','Youth'] as const
type Fit=typeof fits[number]
type Garment={fit:Fit;productId:string;title:string;availableColors:string[];colors:string[]}

type CatalogCategory={id:string;name:string;count:number;children:{id:string;name:string;count:number}[]}
function CatalogProductImage({product}:{product:any}){
  const [index,setIndex]=useState(0)
  const sources=[...new Set([product.cardImage?.url,product.featuredImage?.url].map(catalogImageUrl).filter((url):url is string=>!!url))]
  return sources[index]?<img src={sources[index]} alt={product.title} loading="lazy" decoding="async" onError={()=>setIndex(current=>current+1)}/>:<div className="mb-image-placeholder">Image unavailable</div>
}

export default function MacacProductBuilder({organizationId,campaignId,storeName,canSetPricing=false,initialPricing=false,printKind,onboarding}:{
  onboarding?:{product?:any;onClose:()=>void;onSaved:(productId:string)=>void}
  initialPricing?:boolean;printKind?:PrintKind;organizationId:string;campaignId:string;storeName:string;canSetPricing?:boolean}){
  const [tab,setTab]=useState(canSetPricing&&initialPricing?'customer-pricing':'create')
  const [canRemoveProducts,setCanRemoveProducts]=useState(false)
  const [artworkVersion,setArtworkVersion]=useState(0)
  const [query,setQuery]=useState(''),[catalog,setCatalog]=useState<any[]>([]),[cursor,setCursor]=useState<string|null>(null)
  const [activeQuery,setActiveQuery]=useState(''),[category,setCategory]=useState(''),[subcategory,setSubcategory]=useState(''),[vendor,setVendor]=useState('')
  const [categories,setCategories]=useState<CatalogCategory[]>([]),[vendors,setVendors]=useState<string[]>([]),[totalCount,setTotalCount]=useState<number|null>(null)
  const catalogRequest=useRef<AbortController|null>(null)
  const [printFee,setPrintFee]=useState<number|null>(null)
  const [products,setProducts]=useState<any[]>([]),[collections,setCollections]=useState<any[]>([]),[collectionId,setCollectionId]=useState('')
  const isManakoa=storeName==='Play Manakoa'
  const macac=storeName==='MACAC'
  const macacAdmin=macac&&canSetPricing&&canRemoveProducts
  const [editing,setEditing]=useState<any>(null)
  const [description,setDescription]=useState('')
  const [designDirty,setDesignDirty]=useState(false)
  const [printEditing,setPrintEditing]=useState(false)
  const [productFilter,setProductFilter]=useState('')
  const [productState,setProductState]=useState('ALL')
  const [quoteRequested,setQuoteRequested]=useState(false)
  const editorSource=useRef<any>(null)
  const quoteSeed=useRef<any[]>([])
  const feedback=useRef<HTMLParagraphElement>(null)
  const [storeDestination,setStoreDestination]=useState('')
  const [destinationDirty,setDestinationDirty]=useState(false)
  const [design,setDesign]=useState<any>(null),[title,setTitle]=useState('')
  const [missingScopes,setMissingScopes]=useState<string[]>([])
  const [prices,setPrices]=useState<any[]>([])
  const [startingPriceInput,setStartingPriceInput]=useState<string|null>(null)
  const [garments,setGarments]=useState<Garment[]>([])
  const [choosingFit,setChoosingFit]=useState<Fit|null>(null)
  const [markupShare,setMarkupShare]=useState(0.75)
  const [pricingDirty,setPricingDirty]=useState(false)
  const [draftId,setDraftId]=useState(''),[saved,setSaved]=useState(false),[busy,setBusy]=useState(''),[message,setMessage]=useState(''),[waiting,setWaiting]=useState(false)
  const hasDestination=isManakoa?Boolean(storeDestination||(saved&&collectionId)):Boolean(collectionId)
  const detailsDirty=!!(macacAdmin&&editing&&(title!==editing.title||description!==(editing.description||'')))
  const unsaved=macac&&!!design&&(!saved||designDirty||pricingDirty||detailsDirty||printEditing)
  const canLeave=()=>!unsaved||window.confirm('Discard unsaved changes to this product?')
  const editTarget=editing?{productId:editing.id,revision:editing.revision,updatedAt:editing.updatedAt,status:editing.status}:{}
  const [ownerCampaign,setOwnerCampaign]=useState(campaignId)
  const placementEditor=useRef<{popup:Window;nonce:string;product:any;working:boolean}|null>(null)
  const popup=useRef<Window|null>(null),nonce=useRef('')
  const dialog=useRef<HTMLDialogElement>(null)
  const [frame,setFrame]=useState('')
  const embedded=macac&&!!onboarding
  const context=new URLSearchParams({organizationId,campaignId}).toString()
  async function json(url:string,init?:RequestInit){const r=await fetch(url,init);const data=await r.json();if(!r.ok||data.error)throw new Error(data.error||'Request failed.');return data}
  async function refresh(reconnect=false){const data=await json('/api/portal/product-builder?'+context+(reconnect?'&refresh=1':''));setCanRemoveProducts(data.canRemoveProducts===true);setMissingScopes(data.missingScopes||[]);setProducts(data.products);setCollections(data.collections);setCollectionId(c=>c||data.collections[0]?.shopify_collection_id||'');return data.products as any[]}
  useEffect(()=>{void refresh().catch(e=>setMessage(e.message))},[organizationId,campaignId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>{
    const modal=dialog.current
    if(!modal)return
    modal.showModal()
    if(onboarding?.product)reviewProduct(onboarding.product)
    return ()=>modal.close()
  },[]) // One mounted dialog per draft.
  function cancelStudio(){
    if(!window.confirm('Leave Design Studio and discard changes since the last proof?'))return
    nonce.current='';popup.current=null;editorSource.current=null
    setFrame('');setWaiting(false);setMessage('The product is unchanged.')
  }
  function closeDraft(){
    if(frame){cancelStudio();return}
    if((!busy||busy==='catalog')&&canLeave())onboarding?.onClose()
  }
  function adjustPlacement(product:any){
    try{
      savedViews(product.record)
      const token=crypto.randomUUID()
      const url=new URL('/design/placement',STUDIO_ORIGIN)
      url.searchParams.set('fundraiserOrigin',window.location.origin)
      url.searchParams.set('fundraiserNonce',token)
      url.searchParams.set('fundraiserStoreName',storeName)
      const editor=window.open(url.href,'fc-placement-editor','popup,width=1240,height=960')
      if(!editor)throw Error('Allow pop-ups and choose Adjust artwork again.')
      placementEditor.current={popup:editor,nonce:token,product,working:false}
      setMessage('Adjust the artwork in the editor, confirm your proofs, then choose Update product.')
    }catch(error){setMessage((error as Error).message)}
  }
  useEffect(()=>{
    async function receivePlacement(event:MessageEvent){
      const session=placementEditor.current
      const input=event.data
      if(!session||event.origin!==STUDIO_ORIGIN||event.source!==session.popup||input?.nonce!==session.nonce)return
      const {popup,nonce,product}=session
      const {record,assignedStores:stores}=product
      if(input.type==='fc:placement-ready'){
        popup.postMessage({type:'fc:placement-data',nonce,title:product.title,stores,draft:product.status==='DRAFT',
          views:savedViews(record),design:record.design},STUDIO_ORIGIN)
        return
      }
      if(input.type!=='fc:placement-save'||session.working)return
      session.working=true
      setBusy('placement')
      try{
        const data=await json('/api/portal/product-builder',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({organizationId,campaignId:record.campaignId,action:'update-placement',productId:product.id,
            draftId:record.draftId,revision:product.revision,status:product.status,stores,designId:input.designId,layouts:input.layouts})})
        setProducts(current=>current.map(p=>p.id===product.id?{...p,record:data.record,revision:data.revision,image:data.record.previews[0].url}:p))
        if(draftId===record.draftId){
          setDesign(data.record.design)
          if(macac){
            const rows=await refresh()
            setEditing(rows.find(row=>row.id===product.id)||null)
          }
        }
        setMessage('Artwork updated on '+product.title+'. '+(product.status==='DRAFT'?'This product is still a draft.':'Changes apply in all assigned stores.'))
        popup.postMessage({type:'fc:placement-result',nonce,ok:true},STUDIO_ORIGIN)
        if(placementEditor.current===session)placementEditor.current=null
        recordActivity('request',storeName+' artwork placement updated on '+product.title+' ('+product.id+')')
      }catch(error){
        session.working=false
        setMessage((error as Error).message)
        popup.postMessage({type:'fc:placement-result',nonce,ok:false,error:(error as Error).message},STUDIO_ORIGIN)
      }finally{setBusy('')}
    }
    window.addEventListener('message',receivePlacement)
    return ()=>window.removeEventListener('message',receivePlacement)
  },[organizationId,storeName,draftId])
  useEffect(()=>{
    async function receive(e:MessageEvent){
      if(!popup.current||!nonce.current||e.origin!==STUDIO_ORIGIN||e.source!==popup.current||e.data?.nonce!==nonce.current)return
      const editor=popup.current,sessionNonce=nonce.current,source=editorSource.current
      if(e.data?.type==='fc:graphics-request'||e.data?.type==='fc:graphic-upload'){
        try{
          if(e.data.type==='fc:graphic-upload'){
            await json('/api/portal/product-builder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({organizationId,campaignId,action:'save-graphic',url:e.data.url,name:e.data.name})})
            setArtworkVersion(version=>version+1)
          }
          const data=await json('/api/portal/product-builder?'+context+'&graphics=1')
          if(popup.current!==editor||nonce.current!==sessionNonce)return
          editor.postMessage({type:'fc:graphics',nonce:sessionNonce,...(source?{savedDesign:source}:{}),graphics:data.graphics,featuredProductIds:data.featuredProductIds,catalogPricing:data.catalogPricing},STUDIO_ORIGIN)
        }catch(error){editor.postMessage({type:'fc:graphics-error',nonce:sessionNonce,error:(error as Error).message},STUDIO_ORIGIN)}
        return
      }
      if(embedded&&e.data?.type==='fc:cancel-design'){cancelStudio();return}
      if(e.data?.type!=='fc:design-export')return
      if(macac){
        const next=e.data.design
        if(!next?.designId||!next.shopifyProductId||!next.proofImages)return
        setOwnerCampaign(campaignId);setTab('create');setChoosingFit(null);setDesign(next)
        setGarments(next.garments||[]);setStartingPriceInput(null);setMarkupShare(0.75)
        setWaiting(false);setDestinationDirty(false)
        setPricingDirty(false);setDesignDirty(!!source&&saved)
        quoteSeed.current=source?prices:[]
        setPrices([])
        if(!source){
          setEditing(null);setSaved(false);setDraftId(crypto.randomUUID())
          setTitle(('MACAC '+(next.productTitle||'Custom apparel')).slice(0,150));setDescription('')
        }
        setMessage('Review the proofs and selling prices before saving.')
        setQuoteRequested(true)
        if(embedded)setFrame('')
        else window.scrollTo({top:0,behavior:'smooth'})
      }else{
      setOwnerCampaign(campaignId);setTab('create');setStoreDestination('');setPrices([]);setStartingPriceInput(null);setGarments(e.data.design.garments||[]);setChoosingFit(null);setMarkupShare(0.75);setDesign(e.data.design);setTitle(storeName+' '+(e.data.design.productTitle||'Custom apparel'));setDraftId(crypto.randomUUID());setSaved(false);setWaiting(false);setMessage('Design received. Review the proofs, get your base pricing, and set your selling prices.')
      }
      editor.postMessage({type:'fc:design-received',nonce:sessionNonce},STUDIO_ORIGIN)
      editorSource.current=null;popup.current=null;nonce.current=''
    }
    window.addEventListener('message',receive);return()=>window.removeEventListener('message',receive)
  },[organizationId,campaignId,context,storeName,macac,saved,prices,embedded])
  useEffect(()=>{
    if(!waiting)return
    const timer=window.setInterval(()=>{
      if(popup.current?.closed){
        setWaiting(false);setMessage('Designer closed. The current product is unchanged.')
        editorSource.current=null;nonce.current='';popup.current=null
      }
    },800)
    return()=>window.clearInterval(timer)
  },[waiting])
  useEffect(()=>{
    if(!unsaved&&!frame)return
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''}
    window.addEventListener('beforeunload',warn)
    return()=>window.removeEventListener('beforeunload',warn)
  },[unsaved,frame])
  useEffect(()=>{
    if(quoteRequested&&hasDestination&&title.trim()&&!busy){
      setQuoteRequested(false)
      void action('quote')
    }
  },[quoteRequested,hasDestination,title,busy])
  useEffect(()=>{
    if(!macac||!message||busy)return
    const el=feedback.current
    if(el&&el.getBoundingClientRect().bottom<0)el.scrollIntoView({block:'nearest',behavior:'smooth'})
  },[message,busy,macac])
  async function search(more=false){
    catalogRequest.current?.abort()
    const controller=new AbortController();catalogRequest.current=controller
    setBusy('catalog');setMessage('');if(!more)setCatalog([])
    const params=new URLSearchParams({organizationId,campaignId,catalog:'1',query:activeQuery,category,subcategory,vendor})
    if(more&&cursor)params.set('cursor',cursor)
    try{
      const data=await json('/api/portal/product-builder?'+params,{signal:controller.signal})
      if(controller.signal.aborted)return
      if(data.demo)throw new Error('The customizer catalog is in demo mode. Live products are required.')
      setPrintFee(Number.isFinite(data.locationFee)?data.locationFee:null)
      setCatalog(current=>more?[...current,...data.products]:data.products);setCursor(data.nextCursor||null)
      setCategories(data.categories||[]);setVendors(data.vendors||[]);setTotalCount(data.totalCount??data.products.length)
      if(!data.products.length)setMessage('No matching garments. Try another category, subcategory, brand, or search term.')
    }catch(e){if((e as Error).name!=='AbortError')setMessage((e as Error).message)}
    finally{if(catalogRequest.current===controller)setBusy('')}
  }
  useEffect(()=>{if(printKind||onboarding?.product)return;void search();return()=>catalogRequest.current?.abort()},[organizationId,campaignId,activeQuery,category,subcategory,vendor]) // eslint-disable-line react-hooks/exhaustive-deps
  const currentCategory=categories.find(item=>item.id===category)

  function launch(product:any,existingDesign?:any){
    if(waiting&&popup.current&&!popup.current.closed){popup.current.focus();return}
    editorSource.current=existingDesign||null
    nonce.current=crypto.randomUUID()
    const url=new URL('/design',STUDIO_ORIGIN);url.searchParams.set('product',product.id);url.searchParams.set('fundraiserOrigin',window.location.origin);url.searchParams.set('fundraiserNonce',nonce.current);url.searchParams.set('fundraiserStoreName',storeName)
    if(existingDesign)url.searchParams.set('fundraiserEdit','1')
    if(embedded){
      url.searchParams.set('macacOnboarding','1')
      setFrame(url.href);setWaiting(true);setMessage('')
      return
    }
    popup.current=window.open(url.href,macac?'macac-designer-'+nonce.current:'macac-product-designer','popup,width=1440,height=1000')
    if(macac){
      setWaiting(!!popup.current)
      setMessage(popup.current?'Review each garment in Design Studio, then return the proofs here.':'Allow pop-ups for Fundraiser Command, then reopen the designer.')
      return
    }
    setWaiting(!!popup.current);setMessage(popup.current?'Use the customizer to choose a color, add artwork, and review your design. Then choose “Use in store.”':'Your browser blocked the customizer window. Allow pop-ups for this site and select Customize again.')
  }
  function changeGarments(next:Garment[]){
    setGarments(next)
    setPrices([])
    setStartingPriceInput(null)
    setPricingDirty(false)
  }
  async function chooseGarment(fit:Fit,productId:string){
    setBusy('garment-options')
    setMessage('')
    try {
      const data=await json('/api/portal/product-builder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        organizationId,campaignId,action:'garment-options',draftId,design,productId,
      })})
      if(!data.colors.length)throw new Error('Choose a blank with color and size options.')
      const primary=productId===design.shopifyProductId
      const colors=primary?[design.garmentColor]:data.colors.filter((color:string)=>garments[0]?.colors.includes(color))
      changeGarments([...garments,{fit,productId,title:data.title,availableColors:data.colors,colors}])
      setChoosingFit(null)
    } catch(error) {
      setMessage((error as Error).message)
    } finally {
      setBusy('')
    }
  }
  async function action(type:'save'|'publish'|'quote'|'update-pricing'|'update-destination'|'update-design'|'update-listing'|'return-to-draft',id=draftId){
    const editingNow=type==='update-design'||type==='update-listing'||type==='return-to-draft'
    if(editingNow&&(!macacAdmin||!editing))return
    if(type==='return-to-draft'&&!window.confirm('Move this product back to drafts? It will no longer be available for purchase.'))return
    if(type==='update-design'){
      const removed=editing.record.pricing.filter((p:any)=>!prices.some(row=>row.sourceVariantId===p.sourceVariantId))
      if((removed.length||editing.status==='ACTIVE')&&!window.confirm('Update this Shopify product with the reviewed proofs and prices?'+
        (removed.length?' This removes '+removed.length+' previous size or color options.':'')+
        (editing.status==='ACTIVE'?' Changes apply to the active listing immediately.':'')))return
    }
    setBusy(type);setMessage('')
    try{
      const data=await json('/api/portal/product-builder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({organizationId,campaignId:ownerCampaign,action:type,draftId:id,title,
        ...(embedded?{onboarding:true}:{}),...(editingNow||embedded&&saved?editTarget:{}),...(macac&&(!saved||editingNow)&&description!==(editing?.description||'')?{description}:{}),
        retailPrices:type==='quote'&&macac?{}:Object.fromEntries(prices.map(p=>[p.sourceVariantId,p.price])),collectionId,storeDestination:isManakoa?storeDestination||undefined:undefined,design,garments:garments.length?garments.map(({fit,productId,colors})=>({fit,productId,colors})):undefined})})
      if(macac&&type==='quote'){
        const previous=prices.length?prices:quoteSeed.current
        const seed=previous.find(p=>Number(p.price)>=p.base)
        const markup=seed?Math.round((Number(seed.price)-seed.base)*100):0
        setStartingPriceInput(null);setMarkupShare(0.75)
        setPrices(data.prices.map((p:any)=>{
          const match=previous.find(row=>row.sourceVariantId===p.sourceVariantId)
          return {...p,price:match?.price??(Math.round(p.base*100)+markup)/100}
        }))
        quoteSeed.current=[]
        setMessage('Review '+data.prices.length+' variant prices and MACAC proceeds before saving.')
        return
      }
      if(type==='quote'){setStartingPriceInput(null);setMarkupShare(0.75);setPrices(data.prices);setMessage('Live retail prices calculated below.');return}
      if(macac){
        recordActivity('request','MACAC product '+type+' '+data.productId)
        if(embedded&&onboarding){
          if(!data.productId||!data.ok)throw Error('Shopify could not confirm this draft. Refresh products before trying again.')
          onboarding.onSaved(data.productId)
          return
        }
        setSaved(true);setDesignDirty(false);setPricingDirty(false);setDestinationDirty(false);setStartingPriceInput(null)
        if(data.prices)setPrices(data.prices)
        setEditing(null)
        try{
          const rows=await refresh()
          const row=rows.find(p=>p.id===data.productId)
          if(!row)throw Error()
          reviewProduct(row)
        }catch{
          setMessage('Saved in Shopify. Refresh Created products and reopen this item to continue.')
          return
        }
        setMessage(data.syncPending?'Shopify saved the changes. Sync with the storefront to finish.':
          type==='publish'?'Product synced with MACAC. Ordering follows the storefront launch settings.':
          type==='return-to-draft'?'Product returned to drafts.':
          type==='save'?'Draft saved. Review the proofs and pricing, then publish when ready.':'MACAC product updated.')
        return
      }
      if(type==='save')setSaved(true)
      if(type==='save'||type==='update-destination')setDestinationDirty(false)
      if(type==='save'||type==='update-pricing'){setStartingPriceInput(null);setPricingDirty(false);if(data.prices)setPrices(data.prices)}
      recordActivity('request',`${storeName} product ${type}: ${data.productId}`)
      setMessage(type==='update-destination'?'Store visibility saved.':type==='update-pricing'?`Pricing saved. ${storeName} receives 75% of the markup on each size.`:type==='save'?'Shopify draft saved. Review the product below, then publish when ready.':`Published to the ${storeName} store. Your per-item donation is connected to fundraising reports.`)
      await refresh()
    }catch(e){setMessage((e as Error).message)}finally{setBusy('')}
  }
  async function removeProduct(product:any){
    if(!window.confirm(`Delete “${product.title}” from your created products and store? Customers will no longer be able to buy it. Past orders and production artwork will be preserved.`))return
    setBusy('remove:'+product.id);setMessage('')
    try{
      await json('/api/portal/product-builder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({organizationId,campaignId:product.record.campaignId,action:'remove-product',draftId:product.record.draftId})})
      setProducts(current=>current.filter(p=>p.id!==product.id))
      if(draftId===product.record.draftId)reset()
      setMessage('Product deleted from your created products and removed from the store.')
      recordActivity('request',`${storeName} product removed: ${product.id}`)
    }catch(error){setMessage((error as Error).message)}finally{setBusy('')}
  }
  function reset(){
    setPrintEditing(false);setEditing(null);setDescription('');setDesignDirty(false);setPricingDirty(false)
    setDestinationDirty(false);setStoreDestination('');setQuoteRequested(false);quoteSeed.current=[];editorSource.current=null
    setOwnerCampaign(campaignId);setGarments([]);setChoosingFit(null);setStartingPriceInput(null);setDesign(null);setTitle('');setDraftId('');setSaved(false);setPrices([]);setMessage('');setWaiting(false);nonce.current=''}
  function reviewProduct(p:any){
    setEditing(p);setDescription(p.description||'');setDesignDirty(false);setPrintEditing(false)
    setQuoteRequested(false);setWaiting(false);nonce.current='';popup.current=null;editorSource.current=null
    setOwnerCampaign(p.record.campaignId)
    setTab('create')
    setStoreDestination(p.destination||p.record.storeDestination||'')
    setDestinationDirty(false)
    setGarments(p.record.design?.garments||[])
    setChoosingFit(null)
    setStartingPriceInput(null)
    setMarkupShare(0.75)
    setPricingDirty(p.record.pricingVersion!==3)
    setPrices((p.record.pricing||[]).map((row:any)=>({...row,base:p.record.pricingVersion===2?row.customizerPrice:row.base})))
    setDesign(p.record.design)
    setTitle(p.title)
    setCollectionId(collections.find(c=>c.shopify_collection_id.split('/').pop()===p.record.collectionId?.split('/').pop())?.shopify_collection_id||p.record.collectionId||'')
    setDraftId(p.record.draftId)
    setSaved(true)
    if(macac&&p.record.pricingVersion===3){
      setMessage(p.status==='ACTIVE'?'Active Shopify listing. Saved changes apply immediately.':'Draft. Customers cannot order it until published.')
      if(!embedded)window.scrollTo({top:0,behavior:'smooth'})
      return
    }
    setMessage(p.record.pricingVersion===3?'Edit selling prices below, then save updated pricing before publishing.':'Pricing recalculated with the new formula. Review your selling prices and save updated pricing before publishing.')
  }
  const money=(value:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value)
  function earningsLabel(rows:any[],legacy=0,share=markupShare){
    if(!rows?.length)return money(legacy)
    const amounts=rows.map(p=>Math.round((Math.round(Number(p.price)*100)-Math.round(Number(p.base)*100))*share)/100)
    const low=Math.min(...amounts),high=Math.max(...amounts)
    return low===high?money(low):`${money(low)}–${money(high)}`
  }
  const isPrice=(value:unknown)=>/^\d+(?:\.\d{0,2})?$/.test(String(value))&&Number(value)<=10000
  function setStartingPrice(raw:string){
    setStartingPriceInput(raw)
    setPricingDirty(true)
    const startingBase=Math.min(...prices.map(p=>p.base))
    setPrices(current=>current.map(p=>({...p,price:!isPrice(raw)?'':(Math.round((p.base+Number(raw)-startingBase)*100)/100).toFixed(2)})))
  }
  const validPrices=prices.length>0&&prices.every(p=>isPrice(p.price)&&Math.round(Number(p.price)*100)>=Math.round(p.base*100))
  const starting=prices.length?prices.reduce((a,b)=>a.base<=b.base?a:b):null
  const proofs=Object.entries(design?.proofImages||{}) as [string,string][]
  const hasEmbroidery=proofs.some(([side])=>design?.placements?.[side]?.decorationMethod==='Embroidery')
  const catalogLocations=choosingFit?Math.max(1,proofs.length):1
  const confirmed=(design?.variantPreviews||[]).filter((row:any)=>row.confirmed)
  const reviewPhotos:[string,string][]=confirmed.length?confirmed.flatMap((row:any)=>
    Object.entries(row.proofImages).map(([side,url])=>{
      const dimensions=row.printDimensions[side]
      const label=[row.fit,row.color,side.replace(/([A-Z])/g,' $1').toLowerCase(),row.placements?.[side]?.decorationMethod,dimensions.widthIn.toFixed(2)+'″ × '+dimensions.heightIn.toFixed(2)+'″'].filter(Boolean).join(' · ')
      return [label,url]
    })):proofs.map(([side,url]):[string,string]=>[[side,design?.placements?.[side]?.decorationMethod].filter(Boolean).join(' · '),url])
  const shownProducts=macac?products.filter(p=>(productState==='ALL'||p.status===productState)&&
    p.title.toLowerCase().includes(productFilter.trim().toLowerCase())):products
  const editingActive=editing?.status==='ACTIVE'
  const printMode=printEditing?design?.printSpec?.kind:printKind
  const saveAction=!saved?'save':macacAdmin?(designDirty?'update-design':'update-listing'):'update-pricing'
  const canSave=validPrices&&title.trim()&&hasDestination&&!missingScopes.includes('write_products')&&
    (!saved||!!editing&&(pricingDirty||detailsDirty||designDirty))
  const saveLabel=embedded?'Save product draft':!saved?'Save Shopify draft':editingActive?'Save changes to active product':'Save draft changes'
  const locked=!!busy||waiting
  const createWorkspace=(
    <div hidden={tab!=='create'}>
    {printEditing&&<div className="mb-heading"><h2>Edit print product</h2><button className="mb-outline" onClick={()=>setPrintEditing(false)}>Cancel changes</button></div>}
    {printMode&&(!design||printEditing)&&<PrintStudio key={printEditing?draftId:printMode} kind={printMode} storeName={storeName} portal={{
      editing:printEditing?{...editTarget,draftId,title,collectionId,record:editing.record}:undefined,
      organizationId,campaignId,collections,disabled:missingScopes.includes('write_products'),getBase:printBase,
      onSaved:(result,name)=>{
        if(macac){
          setBusy('refresh');setPrintEditing(false)
          void refresh().then(rows=>{
            const item=rows.find(p=>p.id===result.productId)
            if(!item)throw Error()
            reviewProduct(item)
            setMessage(result.syncPending?'Changes saved. Sync with the storefront to finish.':printEditing?'Print product updated.':'Shopify draft saved. Review the proof, then publish when ready.')
          }).catch(()=>{reset();setTab('products');setMessage('Saved. Refresh Created products to review this item.')}).finally(()=>setBusy(''))
          return
        }
        reviewProduct({title:name,record:result.record})
        setMessage('Shopify draft saved. Review your proof, then publish when ready.')
        recordActivity('request',storeName+' print product saved: '+result.productId)
        void refresh().catch(()=>setMessage('Draft saved. Refresh Created products to see it in the list.'))
        window.scrollTo({top:0,behavior:'smooth'})
      }
    }}/>}
    {macac&&!embedded&&!design&&!printKind&&<ol className="mb-steps"><li aria-current="step">1. Choose a garment</li><li>2. Design & confirm proofs</li><li>3. Price & publish</li></ol>}
    {!macac&&!printKind&&!design?.printSpec&&<ol className="mb-steps"><li>1. Choose a garment</li><li>2. Customize & review</li><li>3. Price & publish</li></ol>}
    {!printKind&&(!design||choosingFit)&&<section className="agency-card mb-panel"><h2>{choosingFit?'Choose a '+choosingFit+' blank':'Start with a blank garment'}</h2>
      {choosingFit&&<button type="button" disabled={!!busy} onClick={()=>setChoosingFit(null)}>Back to product options</button>}
      {hasEmbroidery?<p>Embroidery is available on every garment. Review your design for exact pricing by size and color.</p>:
        <p>Catalog prices include {catalogLocations===1?'one print location':`all ${catalogLocations} print locations in your design`}.{printFee!==null&&<> Each additional location adds {money(printFee)} for printing.</>} Embroidery is available on every garment.</p>}
      <div className="mb-filters">
        <label>Category<select value={category} onChange={e=>{setCategory(e.target.value);setSubcategory('')}}><option value="">All categories</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name} ({c.count})</option>)}</select></label>
        <label>Subcategory<select value={subcategory} disabled={!category||!currentCategory?.children.length} onChange={e=>setSubcategory(e.target.value)}><option value="">{category?'All subcategories':'Choose a category first'}</option>{currentCategory?.children.map(c=><option key={c.id} value={c.id}>{c.name} ({c.count})</option>)}</select></label>
        <label>Shop by brand<select value={vendor} onChange={e=>setVendor(e.target.value)}><option value="">All brands</option>{vendors.map(name=><option key={name} value={name}>{name}</option>)}</select></label>
      </div>
      <form onSubmit={e=>{e.preventDefault();if(activeQuery===query.trim())void search();else setActiveQuery(query.trim())}} className="mb-search"><label htmlFor="mb-query">Search garments<input id="mb-query" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Garment name or style number…" maxLength={100}/></label><button disabled={!!busy}>{busy==='catalog'?'Searching…':'Search catalog'}</button><button type="button" className="mb-clear" disabled={!!busy} onClick={()=>{setQuery('');setActiveQuery('');setCategory('');setSubcategory('');setVendor('')}}>Clear filters</button></form>
      <p className="mb-result-count" role="status">{busy==='catalog'?'Loading garments…':totalCount!==null?`${totalCount.toLocaleString()} matching items · ${catalog.length} shown`:''}</p>
      {waiting&&!macac&&<button type="button" onClick={()=>popup.current?.focus()}>Return to open customizer</button>}
      <div className="mb-catalog">{catalog.map(p=><article key={p.id}>
        <CatalogProductImage product={p}/>
        {hasEmbroidery ? <div className="mb-base-unavailable">Embroidery available</div> :
          <CatalogBasePrice locations={catalogLocations} price={catalogLocations===1?p.basePrice:printFee===null?null:catalogBasePrice(p,printFee,catalogLocations)}/>}
        <small>{p.vendor}</small><strong>{p.title}</strong>
        <button type="button" disabled={!!busy||!!choosingFit&&garments.some(g=>g.productId===p.id)} onClick={()=>choosingFit?void chooseGarment(choosingFit,p.id):launch(p)}>{choosingFit?'Use this blank':'Customize'}</button>
      </article>)}</div>
      {cursor&&<button type="button" disabled={!!busy} onClick={()=>void search(true)}>Load more garments</button>}
    </section>}
    {design&&!printEditing&&!choosingFit&&<section className="agency-card mb-panel"><div className="mb-heading"><h2> {macac?(saved?editingActive?'Edit active product':'Edit draft':'Review design & pricing'):'Name and price your '+storeName+' product'}</h2>
        {!embedded&&<div className="mb-edit-actions">
          {macac&&<button type="button" className="mb-outline" disabled={locked} onClick={()=>{if(canLeave()){reset();setTab('products')}}}>Back to products</button>}
          <button type="button" onClick={()=>{if(canLeave())reset()}} disabled={locked}>Create another</button>
        </div>}</div><p>{design.productTitle} · {design.printSpec?<>{printSize(design.printSpec)} · {printFinish(design.printSpec)&&printFinish(design.printSpec)+' · '}{design.printSpec.cut==='contour'?'Contour cut':'Straight cut'} {(!design.printSpec.finish||design.printSpec.finish==='white')&&' · '+design.printSpec.border} {design.printSpec.removeWhite?' · White background removed':''}</>:<>{design.garmentColor||'Selected garment color'} · {proofs.length} decorated side{proofs.length===1?'':'s'}{hasEmbroidery && ' · Embroidery'}</>}</p>
      {macac&&(!saved||macacAdmin&&editing)&&<div className="mb-edit-tools">
        {design.printSpec?<button type="button" disabled={locked||detailsDirty||pricingDirty} onClick={()=>setPrintEditing(true)}>Edit artwork, size & finish</button>:
          <button type="button" disabled={locked} onClick={()=>launch({id:design.shopifyProductId},design)}>Edit design, colors & fits</button>}
        {design.printSpec&&(detailsDirty||pricingDirty)&&<span>Save the listing changes before editing the proof.</span>}
        {!design.printSpec&&<span>Change the artwork, placement, garment options or decoration method in Design Studio.</span>}
      </div>}
      <div className="mb-review"><div className="mb-proofs" style={design.printSpec?{gridTemplateColumns:"1fr"}:undefined}>{reviewPhotos.map(([label,url])=><figure key={label}><img loading="lazy" src={url} alt={label+' proof'}/><figcaption>{design.printSpec?'Product mockup':label}</figcaption>{!embedded&&<a href={url} target="_blank" rel="noreferrer">View full-size proof</a>}</figure>)}</div><div className="mb-fields">
        <label>What should this item be called?<input value={title} maxLength={150} disabled={(saved&&!macacAdmin)||locked} onChange={e=>setTitle(e.target.value)}/></label>
        {macacAdmin&&<label>Product description<textarea rows={3} maxLength={4000} value={description} disabled={locked} placeholder="Made to order for MACAC." onChange={e=>setDescription(e.target.value)}/></label>}
        {macac&&collections.length===1?<p className="mb-collection">Store collection <strong>{collections[0].title||'MACAC'}</strong></p>:isManakoa?<><label>Display in
          <select value={storeDestination} disabled={!!busy} onChange={event=>{setStoreDestination(event.target.value);setDestinationDirty(true)}}>
            <option value="" disabled>Choose a Manakoa store</option>
            <option value="volleyball">Manakoa Volleyball</option>
            <option value="flag-football">Manakoa Flag Football</option>
            <option value="both">Both stores</option>
          </select>
        </label>{saved&&<button type="button" disabled={!!busy||!storeDestination||missingScopes.includes('write_products')} onClick={()=>void action('update-destination')}>{busy==='update-destination'?'Saving…':'Save store visibility'}</button>}</>:<label>{storeName} collection<select value={collectionId} disabled={saved||!!busy} onChange={e=>setCollectionId(e.target.value)}>{collections.map(c=><option key={c.shopify_collection_id} value={c.shopify_collection_id}>{c.title||storeName+' collection'}</option>)}</select></label>}
        <p>Set your selling price at or above the base price. {storeName} keeps 75% of the markup and Detroit Decal receives 25%.</p>
        {macac&&!hasDestination&&<p role="alert">Connect a MACAC collection before saving this product.</p>}
        {(!saved||designDirty)&&<button disabled={!!busy||!title.trim()||!hasDestination||garments.some(garment=>!garment.colors.length)} onClick={()=>void action('quote')}>{busy==='quote'?'Calculating…':prices.length?'Refresh base pricing':'Get base pricing'}</button>}
        {starting&&<div className="mb-price-summary">
          <div><span>BASE PRICE</span><strong>{money(starting.base)}</strong></div>
          <label><span>Your starting selling price</span><input aria-label="Starting selling price" inputMode="decimal" value={startingPriceInput??starting.price} disabled={!!busy} onChange={e=>setStartingPrice(e.target.value)}/></label>
          <div className="mb-proceeds"><span>{storeName} receives per sale · {markupShare===0.75?'75% of markup':'saved pricing'}</span><strong>{validPrices?earningsLabel(prices):'Check your prices'}</strong></div>
          {!design.printSpec&&<p>Changing the starting price applies the same markup to every variant and preserves base price differences. You can also adjust individual variant prices below.</p>}
        </div>}
        {!design.printSpec&&!!prices.length&&<div className="mb-price-table"><table><caption>Customer pricing by variant</caption><thead><tr><th>Variant</th><th>Our base</th><th>Your selling price</th><th>{storeName} receives</th></tr></thead><tbody>{prices.map((p,i)=><tr key={p.sourceVariantId}><td>{p.title}</td><td>{money(p.base)}</td><td><input aria-label={p.title+' selling price'} inputMode="decimal" value={p.price} disabled={!!busy} onChange={e=>{setStartingPriceInput(null);setPricingDirty(true);setPrices(current=>current.map((row,index)=>index===i?{...row,price:e.target.value}:row))}}/></td><td>{p.price!==''&&Number(p.price)>=p.base?money(Math.round((Math.round(Number(p.price)*100)-Math.round(p.base*100))*markupShare)/100):'Below base'}</td></tr>)}</tbody></table></div>}
        {!!prices.length&&!validPrices&&<p role="alert">Each selling price must be at least the Detroit Decal base price for that size.</p>}
        {design.printSpec?<p><a href={design.artworkFiles[0]} target="_blank" rel="noreferrer">Open original artwork</a> · Your artwork, size, cut and proof are saved for production.</p>:<p>{hasEmbroidery && 'Your base price includes the selected embroidery. Printed sides are charged separately. '}Original artwork, placement details, and proofs are saved with the Shopify product for production.</p>}
        {macac?<div className="mb-save-actions">
          <button type="button" disabled={!canSave||locked} onClick={()=>void action(saveAction)}>
            {busy===saveAction?'Saving…':saveLabel}
          </button>
          {!embedded&&saved&&editing&&<>
            <button type="button" className={editingActive?'mb-outline':''} disabled={locked||!!missingScopes.length||unsaved||!validPrices} onClick={()=>void action('publish')}>
              {busy==='publish'?'Syncing…':editingActive?'Sync with storefront':'Publish to MACAC'}
            </button>
            {macacAdmin&&editingActive&&<button type="button" className="mb-outline" disabled={locked||unsaved||missingScopes.includes('write_products')} onClick={()=>void action('return-to-draft')}>Move to drafts</button>}
            {unsaved&&<p>Save your changes before {editingActive?'syncing the storefront':'publishing this draft'}.</p>}
          </>}
        </div>:<>
        <button disabled={!!busy||missingScopes.includes('write_products')||(saved&&!pricingDirty)||!validPrices||!title.trim()||(!saved&&!hasDestination)} onClick={()=>void action(saved?'update-pricing':'save')}>{busy==='save'||busy==='update-pricing'?'Saving…':saved?pricingDirty?'Save updated pricing':'Pricing saved':'Save Shopify draft'}</button>
        {saved&&<button disabled={!!busy||!!missingScopes.length||pricingDirty||destinationDirty} onClick={()=>void action('publish')}>{busy==='publish'?'Publishing…':`Publish to ${storeName} store`}</button>}
        </>}
      </div></div>
    </section>}
    </div>
  )
  if(embedded)return <dialog className="om-dialog" ref={dialog} aria-label="MACAC product designer"
    onCancel={e=>{e.preventDefault();closeDraft()}}>
    <div className="om-bar">
      <strong>MACAC · {frame?'Design Studio':design?'Proofs & pricing':'Choose a garment'}</strong>
      <button type="button" className="ob-btn" disabled={!!busy&&busy!=='catalog'} onClick={closeDraft}>
        {frame?'Cancel design':'Back to step 6'}
      </button>
    </div>
    {frame?<iframe key={frame} title="Design your MACAC product" src={frame}
      ref={el=>{popup.current=el?.contentWindow??null}}/>:
      <div className="om-scroll macac-builder" data-macac="true">
        {missingScopes.includes('write_products')&&<p role="alert">Contact Detroit Decal &amp; Apparel to restore draft access.</p>}
        <p ref={feedback} role="status" className="mb-message">{message}</p>
        {createWorkspace}
      </div>}
  </dialog>
  return <div className="macac-builder" data-macac={macac||undefined}>
    {macac?<div className="mb-macac-header"><div><span>MACAC | THE COLLECTION</span>
      <h1>{printMode==='sticker'?'Sticker Designer':printMode==='magnet'?'Car Magnet Designer':'Apparel Designer'}</h1></div>
      <a href="/stores/macac" target="_blank" rel="noreferrer">View storefront</a>
    </div>:<div className="agency-page-head"><div><h1>{printKind==='sticker'?'Sticker Designer':printKind==='magnet'?'Car Magnet Designer':'Apparel Designer'}</h1><p>{printKind?'Choose a logo or upload your own, then preview your product and set a selling price.':<>Use our Design Studio to build your artwork, then save and publish merchandise to the {storeName} store.</>}</p></div></div>}
    <nav className="mb-workspace-tabs" aria-label="Designer sections">
      {[['create',macac&&design?(saved?'Edit product':'Review design'):'Create a product'],['artwork','Approved artwork'],['products','Created products'],...(isManakoa&&canRemoveProducts?[['releases','Releases']]:[]),['featured','Featured items'],...(canSetPricing?[['customer-pricing','Customer pricing']]:[]),...(isManakoa||macacAdmin?[['sections','Store sections']]:[])].map(([id,label])=><button key={id} type="button" aria-current={tab===id?'page':undefined} onClick={()=>{if(id!==tab){setTab(id);if(!waiting)setMessage('')}}}>{label}</button>)}
    </nav>
    {!!missingScopes.length&&<div role="alert" className="mb-message"><strong>Shopify connection setup required</strong><p>Detroit Decal & Apparel needs to finish the store permissions for creating and publishing products. You can browse garments, customize designs, and calculate pricing while the connection is completed.</p><button type="button" disabled={!!busy} onClick={()=>void refresh(true).catch(e=>setMessage(e.message))}>Recheck store connection</button></div>}
    <p ref={feedback} role="status" aria-live="polite" className="mb-message">{message}</p>
    {waiting&&macac&&<button className="mb-outline" type="button" onClick={()=>popup.current?.focus()}>Return to Design Studio</button>}
    {isManakoa&&canRemoveProducts&&tab==='releases'&&<ClubReleases key={campaignId} campaignId={campaignId} organizationId={organizationId}/>}
    {(isManakoa||macacAdmin)&&tab==='sections'&&<StoreSectionsEditor key={campaignId} campaignId={campaignId} organizationId={organizationId}/>}
    {canSetPricing&&tab==='customer-pricing'&&<CustomerDesignerPricing key={campaignId} organizationId={organizationId} campaignId={campaignId}/>}
    {tab==='featured'&&<FeaturedDesignerProducts organizationId={organizationId} campaignId={campaignId}/>}
    <div hidden={tab!=='artwork'}><StoreDesignerArtwork autoPublish={storeName==="Play Manakoa"} organizationId={organizationId} campaignId={campaignId} refreshVersion={artworkVersion}/></div>
    {createWorkspace}
    <div hidden={tab!=='products'}>
      <section className="agency-card mb-panel">
        <div className="mb-heading"><h2>Your created products</h2>
          <button type="button" className="mb-outline" disabled={!!busy} onClick={()=>void refresh().catch(e=>setMessage(e.message))}>Refresh products</button>
        </div>
        {macac?<div className="mb-product-filter">
          <label>Find a product<input type="search" placeholder="Search by name" value={productFilter} onChange={e=>setProductFilter(e.target.value)}/></label>
          <label>Shopify status<select value={productState} onChange={e=>setProductState(e.target.value)}><option value="ALL">All products</option><option value="DRAFT">Drafts</option><option value="ACTIVE">Active</option></select></label>
        </div>:<p>Drafts stay off the storefront until you publish. Adjusting artwork updates the same product in every assigned store.</p>}
        {isManakoa&&<ManakoaSales products={products} organizationId={organizationId} refresh={refresh} locked={locked}/>}
        <div className="mb-catalog mb-created">
          {shownProducts.map(p=><article key={p.id}>
            {p.image&&<img src={p.image} loading="lazy" alt=""/>}
            <strong>{p.title}</strong>{p.record.manakoaSale&&<b>Sale active</b>}
            <div className="mb-store-list">
              <small>{p.status==='DRAFT'?'Draft · ':''}{p.assignedStores.length===0?'No store assigned':
                p.assignedStores.length===1?'Assigned store':'Assigned stores · '+p.assignedStores.length}</small>
              <div>{p.assignedStores.map((name:string)=>{
                const live=p.liveStores.includes(name)
                return <span key={name} data-live={live}>{name}{p.status==='ACTIVE'&&!live?' · Not live':''}</span>
              })}</div>
            </div>
            <span className="mb-product-status">{p.status==='ACTIVE'?'Active in Shopify':'Shopify draft'} · {earningsLabel(p.record.pricing,p.record.markup||0,p.record.pricingVersion===3?0.75:1)} to {storeName} per sale</span>
            {macacAdmin&&<button type="button" disabled={locked} onClick={()=>{if(canLeave())reviewProduct(p)}}>Edit product</button>}
            {!p.record.design?.printSpec&&<button type="button" className={macac?'mb-outline':undefined} disabled={locked||!!(macac&&unsaved&&p.record.draftId===draftId)||!p.canAdjust||missingScopes.includes('write_products')}
              onClick={()=>adjustPlacement(p)}>{macac?'Adjust placement':'Adjust artwork'}</button>}
            {!p.record.design?.printSpec&&!p.canAdjust&&<small>Editing artwork requires access to all assigned stores.</small>}
            {!macacAdmin&&<button type="button" className="mb-outline" disabled={locked} onClick={()=>{if(canLeave())reviewProduct(p)}}>Review product</button>}
            {canRemoveProducts&&p.canRemove&&<button type="button" className="mb-delete-product" disabled={!!busy} onClick={()=>void removeProduct(p)}>{busy==='remove:'+p.id?'Removing…':'Delete product'}</button>}
          </article>)}
        </div>
        {!shownProducts.length&&<p>{products.length?'No products match these filters.':'No products created yet.'}</p>}
      </section>
    </div>
  </div>
}
