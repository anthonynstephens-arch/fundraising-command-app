'use client'

import './store-artwork.css'
import {useEffect, useState, type FormEvent} from 'react'

type Graphic = {
  id: string
  name: string
  url: string
  print_width_inches: number | null
  placement_note: string | null
  garment_placement: string | null
  collection_name: string | null
  storefront_enabled: boolean
}

export default function StoreDesignerArtwork({organizationId, campaignId, refreshVersion,autoPublish}: {
  organizationId: string
  campaignId: string
  autoPublish:boolean
  refreshVersion: number
}) {
  const [uploadVersion,setUploadVersion]=useState(0)
  const [collections,setCollections]=useState<{name:string}[]>([])
  const [canDeleteCollections,setCanDeleteCollections]=useState(false)
  const [filter,setFilter]=useState<string|null>(null)
  const [graphics, setGraphics] = useState<Graphic[]>([])
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({organizationId, campaignId, 'artwork-settings': '1'})
    async function load() {
      try {
        const response = await fetch('/api/portal/product-builder?' + params, {signal: controller.signal})
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Unable to load store artwork.')
        if (!controller.signal.aborted) {
          setGraphics(data.graphics)
          setCollections(data.collections)
          setCanDeleteCollections(data.canDeleteCollections===true)
          setFilter(current=>data.collections.some((c:{name:string})=>c.name===current)?current:null)
        }
      } catch (error) {
        if (!controller.signal.aborted) setMessage((error as Error).message)
      }
    }
    void load()
    return () => controller.abort()
  }, [organizationId, campaignId, refreshVersion, uploadVersion])

  async function save(event: FormEvent<HTMLFormElement>, graphic: Graphic) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setSaving(graphic.id)
    setMessage('')
    try {
      const response = await fetch('/api/portal/product-builder', {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          organizationId,
          campaignId,
          graphicId: graphic.id,
          name: fields.get('name'),
          printWidth: Number(fields.get('width')),
          placementNote: fields.get('placementNote'),
          storefrontEnabled: fields.has('storefront'),
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to save artwork.')
      setGraphics(current => current.map(item => item.id === graphic.id ? {...item, name: String(fields.get('name')).trim()} : item))
      setMessage('Artwork settings saved.')
    } catch (error) {
      setMessage((error as Error).message)
    } finally {
      setSaving(null)
    }
  }

  async function deleteArtwork(graphic: Graphic) {
    if (!window.confirm(`Delete “${graphic.name}” from the approved artwork library? Customers will no longer be able to select it. Existing designs and orders will keep their artwork.`)) return
    setSaving(graphic.id)
    setMessage('')
    try {
      const response = await fetch('/api/portal/product-builder', {
        method: 'DELETE',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({organizationId, campaignId, graphicId: graphic.id}),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to delete artwork.')
      setGraphics(current => current.filter(item => item.id !== graphic.id))
      setMessage('Artwork deleted from the library.')
    } catch (error) {
      setMessage((error as Error).message)
    } finally {
      setSaving(null)
    }
  }

  async function editAndUpload(file:File,name:string,collectionName:string,graphicId?:string, placementNote="",printWidth=10){
    if(file.size>50*1024*1024)throw Error('Choose a file up to 50 MB.')
    const {rasterArtworkToPng}=await import('@/lib/artwork/artwork-cleanup')
    const edited=await rasterArtworkToPng(file)
    if(!edited)return false
    if(edited.size>50*1024*1024)throw Error('The edited PNG exceeds 50 MB. Reduce its dimensions and try again.')
    const endpoint='/api/portal/design-artwork?'+new URLSearchParams({organizationId,campaignId})
    async function request(body:Record<string,unknown>){
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
      const data=await response.json()
      if(!response.ok)throw Error(data.error||'Upload failed.')
      return data
    }
    setMessage('Uploading artwork…')
    const {key,url}=await request({action:'prepare'})
    const uploaded=await fetch(url,{method:'PUT',headers:{'Content-Type':'image/png'},body:edited})
    if(!uploaded.ok)throw Error('Artwork upload failed. Try again.')
    await request({action:'save',key,name,collectionName,graphicId,placementNote,printWidth})
    setUploadVersion(v=>v+1)
    return true
  }

  async function organize(action:'create-artwork-collection'|'delete-artwork-collection'|'move-artwork',collectionName:string,graphicId?:string){
    const deleting=action==='delete-artwork-collection'
    if(deleting&&(!canDeleteCollections||!window.confirm(
      `Delete “${collectionName}” from this organization's artwork library?\n\nAny artwork inside will move to Unfiled. Customer visibility, designs and orders will stay the same.`
    )))return false
    setSaving('collection')
    setMessage('')
    try{
      const response=await fetch('/api/portal/product-builder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({organizationId,campaignId,action,collectionName,graphicId})})
      const data=await response.json()
      if(deleting&&response.status===404)setUploadVersion(v=>v+1)
      if(!response.ok)throw Error(data.error||'Unable to update collection.')
      if(deleting){
        setFilter(null)
        setCollections(current=>current.filter(c=>c.name!==collectionName))
        setGraphics(current=>current.map(g=>g.collection_name===collectionName?{...g,collection_name:null}:g))
        setMessage(`Deleted “${collectionName}”. All artwork was kept.`)
      }else{
        setMessage(action==='create-artwork-collection'?'Collection created.':'Artwork moved.')
      }
      setUploadVersion(v=>v+1)
      return true
    }catch(error){setMessage((error as Error).message);return false}finally{setSaving(null)}
  }
  const options=collections.map(c=><option key={c.name} value={c.name}>{c.name}</option>)
  return <section className="agency-card mb-panel store-artwork">
    <h2>Approved artwork</h2>
    <form className="artwork-collection-form" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const name=String(new FormData(form).get('collection')||'').trim();if(await organize('create-artwork-collection',name))form.reset()}}>
      <label>New artwork collection<input name="collection" required maxLength={80} placeholder="Collection name"/></label>
      <button disabled={saving!==null}>Create collection</button>
    </form>
    <form className="artwork-upload-form" onSubmit={async event=>{
      event.preventDefault()
      const form=event.currentTarget,body=new FormData(form)
      setSaving('upload')
      try{
        if(await editAndUpload(body.get('file') as File,String(body.get('name')),String(body.get('collectionName')||''),undefined,String(body.get('placementNote')||''),Number(body.get('width')||10))){
          form.reset();setMessage(autoPublish?'Uploaded. Customers can use this artwork on any garment in your store designer.':'Uploaded to your store artwork library.')
        }else setMessage('')

      }catch(error){setMessage((error as Error).message)}finally{setSaving(null)}
    }}>
      <label>Artwork name<input required name="name" maxLength={180}/></label>
      <label>Upload to collection<select name="collectionName"><option value="">Unfiled</option>{options}</select></label>
      <label>Suggested placement (optional)<input name="placementNote" maxLength={300} placeholder="For example, this logo looks best on the left chest"/></label>
      <label className="artwork-width">Print width (in)<input name="width" type="number" min="0.25" max="24" step="0.01" defaultValue="10"/></label>
      {autoPublish&&<p>Uploading makes this artwork available on every garment in your customer designer. Customers choose the final placement.</p>}
      <label className="artwork-file">Artwork file<input required name="file" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/avif,image/gif,image/bmp"/><small>PNG, JPEG, WebP, SVG, AVIF, GIF or BMP · Up to 50 MB</small></label>
      <button disabled={saving!==null}>Edit and upload artwork</button>
    </form>
    {!graphics.length && <p>No artwork uploaded yet.</p>}
    {collections.length>0&&<div className="portal-collection-buttons" role="group" aria-label="Filter artwork collections">
      {[null,...collections.map(c=>c.name)].map(name=><button key={name??''} type="button" disabled={saving!==null} aria-pressed={name===filter} onClick={()=>{setFilter(name);setMessage('')}}>{name??'All artwork'}</button>)}
    </div>}
    {canDeleteCollections&&collections.length>0&&(filter===null
      ? <p className="artwork-collection-hint">Select a collection to see its artwork or delete the collection.</p>
      : <div className="artwork-collection-actions">
          <div><h3>{filter}</h3><p>Deleting this collection moves its artwork to Unfiled.</p></div>
          <button className="artwork-delete" type="button" disabled={saving!==null}
            onClick={()=>void organize('delete-artwork-collection',filter)}>Delete collection</button>
        </div>
    )}
    <p className="artwork-feedback" role="status" aria-live="polite">{message}</p>
    {filter&&!graphics.some(g=>g.collection_name===filter)&&<p>No artwork in this collection yet.</p>}
    {graphics.filter(g=>filter===null||g.collection_name===filter).map(graphic => <form key={graphic.id} className="artwork-card" aria-label={graphic.name+' settings'} onSubmit={event => void save(event, graphic)}>
      <div className="artwork-preview"><img src={graphic.url} alt={graphic.name} width={112} height={112} loading="lazy"/></div>
      <div className="artwork-card-body">
      <label className="artwork-name">Artwork name<input name="name" required maxLength={180} defaultValue={graphic.name} disabled={saving!==null}/></label>
      <div className="artwork-settings">
      <label>Collection<select disabled={saving!==null} value={graphic.collection_name||''} onChange={e=>void organize('move-artwork',e.target.value,graphic.id)}><option value="">Unfiled</option>{options}</select></label>
      <label className="artwork-width">Print width (in)<input name="width" type="number" required min="0.25" max="24" step="0.01" defaultValue={graphic.print_width_inches ?? ''}/></label>
      <label className="artwork-placement">Suggested placement (optional)<input name="placementNote" maxLength={300} defaultValue={graphic.placement_note??graphic.garment_placement?.replaceAll('-',' ')??''}/></label>
      </div>
      <label className="artwork-visibility"><input type="checkbox" name="storefront" defaultChecked={graphic.storefront_enabled}/><span>Available in the customer designer</span></label>
      <div className="artwork-actions">
      <button disabled={saving !== null}>{saving === graphic.id ? 'Saving…' : 'Save settings'}</button>
      <button className="artwork-secondary" type="button" disabled={saving!==null} onClick={async()=>{
        setSaving(graphic.id);setMessage('')
        try{
          const response=await fetch(graphic.url)
          if(!response.ok)throw Error('Could not load artwork.')
          const blob=await response.blob()
          if(await editAndUpload(new File([blob],graphic.name,{type:blob.type}),graphic.name,graphic.collection_name||'',graphic.id))setMessage('Artwork updated.')
        }catch(error){setMessage((error as Error).message)}finally{setSaving(null)}
      }}>Advanced artwork editor</button>
      <button className="artwork-delete" type="button" disabled={saving!==null} onClick={()=>void deleteArtwork(graphic)}>Delete artwork</button>
      </div>
      </div>
    </form>)}
  </section>
}
