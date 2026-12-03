'use client'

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
        if (!controller.signal.aborted) {setGraphics(data.graphics);setCollections(data.collections)}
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
          printWidth: Number(fields.get('width')),
          placementNote: fields.get('placementNote'),
          storefrontEnabled: fields.has('storefront'),
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to save artwork.')
      setMessage('Artwork settings saved.')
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

  async function organize(action:string,collectionName:string,graphicId?:string){
    setSaving('collection')
    try{
      const response=await fetch('/api/portal/product-builder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({organizationId,campaignId,action,collectionName,graphicId})})
      const data=await response.json()
      if(!response.ok)throw Error(data.error||'Unable to update collection.')
      setUploadVersion(v=>v+1)
      setMessage(action==='create-artwork-collection'?'Collection created.':'Artwork moved.')
      return true
    }catch(error){setMessage((error as Error).message);return false}finally{setSaving(null)}
  }
  const options=collections.map(c=><option key={c.name} value={c.name}>{c.name}</option>)
  return <section className="agency-card mb-panel">
    <h2>Approved artwork</h2>
    <form className="mb-fields" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const name=String(new FormData(form).get('collection')||'').trim();if(await organize('create-artwork-collection',name))form.reset()}}>
      <label>New artwork collection<input name="collection" required maxLength={80} placeholder="Collection name"/></label>
      <button disabled={saving!==null}>Create collection</button>
    </form>
    <form className="mb-fields" onSubmit={async event=>{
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
      <label>Suggested print width (inches)<input name="width" type="number" min="0.25" max="24" step="0.01" defaultValue="10"/></label>
      {autoPublish&&<p>Uploading makes this artwork available on every garment in your customer designer. Customers choose the final placement.</p>}
      <label>Artwork file (PNG, JPEG, WebP, SVG, AVIF, GIF or BMP · up to 50 MB)<input required name="file" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/avif,image/gif,image/bmp"/></label>
      <button disabled={saving!==null}>Edit and upload artwork</button>
    </form>
    {!graphics.length && <p>No artwork uploaded yet.</p>}
    {collections.length>0&&<div className="portal-collection-buttons" role="group" aria-label="Filter artwork collections">{[null,...collections.map(c=>c.name)].map(name=><button key={name??'all-collections'} aria-pressed={name===filter} onClick={()=>setFilter(name)}>{name??'All artwork'}</button>)}</div>}
    {filter&&!graphics.some(g=>g.collection_name===filter)&&<p>No artwork in this collection yet.</p>}
    {graphics.filter(g=>filter===null||g.collection_name===filter).map(graphic => <form key={graphic.id} className="mb-fields" onSubmit={event => void save(event, graphic)}>
      <b>{graphic.name}</b>
      <button type="button" disabled={saving!==null} onClick={async()=>{
        setSaving(graphic.id);setMessage('')
        try{
          const response=await fetch(graphic.url)
          if(!response.ok)throw Error('Could not load artwork.')
          const blob=await response.blob()
          if(await editAndUpload(new File([blob],graphic.name,{type:blob.type}),graphic.name,graphic.collection_name||'',graphic.id))setMessage('Artwork updated.')
        }catch(error){setMessage((error as Error).message)}finally{setSaving(null)}
      }}>Advanced artwork editor</button>
      <label>Artwork collection<select disabled={saving!==null} value={graphic.collection_name||''} onChange={e=>void organize('move-artwork',e.target.value,graphic.id)}><option value="">Unfiled</option>{options}</select></label>
      <img src={graphic.url} alt={graphic.name} width={80} height={80} style={{objectFit:'contain'}} loading="lazy"/>
      <label>Print width (inches)
        <input name="width" type="number" required min="0.25" max="24" step="0.01" defaultValue={graphic.print_width_inches ?? ''}/>
      </label>
      <label>Suggested placement (optional)<input name="placementNote" maxLength={300} defaultValue={graphic.placement_note??graphic.garment_placement?.replaceAll('-',' ')??''}/></label>
      <label><span><input type="checkbox" name="storefront" defaultChecked={graphic.storefront_enabled}/> Allow in the storefront designer</span></label>
      <button disabled={saving !== null}>{saving === graphic.id ? 'Saving…' : 'Save artwork settings'}</button>
    </form>)}
    <p aria-live="polite">{message}</p>
  </section>
}
