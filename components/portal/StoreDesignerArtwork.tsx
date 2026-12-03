'use client'

import {useEffect, useState, type FormEvent} from 'react'

type Graphic = {
  id: string
  name: string
  url: string
  print_width_inches: number | null
  garment_placement: string | null
  storefront_enabled: boolean
}

const placements = {
  'left-chest': 'Left chest',
  'right-chest': 'Right chest',
  'full-front': 'Full front',
  'full-back': 'Full back',
  'left-sleeve': 'Left sleeve',
  'right-sleeve': 'Right sleeve',
}

export default function StoreDesignerArtwork({organizationId, campaignId, refreshVersion}: {
  organizationId: string
  campaignId: string
  refreshVersion: number
}) {
  const [uploadVersion,setUploadVersion]=useState(0)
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
        if (!controller.signal.aborted) setGraphics(data.graphics)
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
          placement: fields.get('placement'),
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

  return <section className="agency-card mb-panel">
    <h2>Approved artwork</h2>
    <form className="mb-fields" onSubmit={async event=>{
      event.preventDefault()
      const form=event.currentTarget,body=new FormData(form)
      setSaving('upload')
      try{
        const response=await fetch('/api/portal/design-artwork?'+new URLSearchParams({organizationId,campaignId}),{method:'POST',body})
        const data=await response.json()
        if(!response.ok)throw Error(data.error||'Upload failed.')
        form.reset();setUploadVersion(v=>v+1);setMessage('Uploaded. Set the size and placement below.')
      }catch(error){setMessage((error as Error).message)}finally{setSaving(null)}
    }}>
      <label>Artwork name<input required name="name" maxLength={180}/></label>
      <label>Artwork file (PNG, JPEG or WebP, up to 4 MB)<input required name="file" type="file" accept="image/png,image/jpeg,image/webp"/></label>
      <button disabled={saving!==null}>Upload artwork</button>
    </form>
    {!graphics.length && <p>No artwork uploaded yet.</p>}
    {graphics.map(graphic => <form key={graphic.id} className="mb-fields" onSubmit={event => void save(event, graphic)}>
      <b>{graphic.name}</b>
      <img src={graphic.url} alt={graphic.name} width={80} height={80} style={{objectFit:'contain'}} loading="lazy"/>
      <label>Print width (inches)
        <input name="width" type="number" required min="0.25" max="24" step="0.01" defaultValue={graphic.print_width_inches ?? ''}/>
      </label>
      <label>Garment placement
        <select name="placement" required defaultValue={graphic.garment_placement ?? ''}>
          <option value="">Choose a placement</option>
          {Object.entries(placements).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label><span><input type="checkbox" name="storefront" defaultChecked={graphic.storefront_enabled}/> Allow in the storefront designer</span></label>
      <button disabled={saving !== null}>{saving === graphic.id ? 'Saving…' : 'Save artwork settings'}</button>
    </form>)}
    <p aria-live="polite">{message}</p>
  </section>
}
