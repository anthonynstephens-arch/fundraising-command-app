'use client'

import { useEffect, useRef, useState } from 'react'
import type { StoreImage } from '@/lib/public/storefront'

function photoLabel(image: StoreImage, index: number) {
  const filename = image.url.split(/[?#]/)[0].split('/').at(-1) ?? ''
  const view = (image.altText ?? '').match(/(?:^|[—–-]\s*)(front|back|left sleeve|right sleeve)(?: view)?$/i)?.[1]
    ?? filename.match(/(?:^|[-_])(front|back)(?:[-_.]|$)/i)?.[1]
  return view ? view[0].toUpperCase() + view.slice(1).toLowerCase() : `Photo ${index + 1}`
}

export default function ProductGallery({ title, images, variantImage, blankBack, personalBack, personalSelected, onPersonalLoad }: {
  title: string
  images: StoreImage[]
  variantImage?: StoreImage | null
  blankBack?: StoreImage
  personalBack?: StoreImage
  personalSelected?: boolean
  onPersonalLoad?: (url:string)=>void
}) {
  const gallery = variantImage?.views ?? (variantImage?.replacesFront ? [variantImage, ...images.slice(1)] : [...images, ...(variantImage ? [variantImage] : [])])
  const photos = Array.from(new Map([...gallery, ...(blankBack?[blankBack]:[]), ...(personalBack?[personalBack]:[])].filter(image => image.url)
    .map(image => [image.url, image] as const)).values())
  const [selectedUrl, setSelectedUrl] = useState(variantImage?.url)
  const [zoomed, setZoomed] = useState(false)
  const [loaded, setLoaded] = useState('')
  const [failed, setFailed] = useState('')
  const viewport = useRef<HTMLDivElement>(null)
  const previous = useRef(false)
  useEffect(()=>{
    if(personalSelected&&personalBack){setSelectedUrl(personalBack.url);setZoomed(false)}
    else if(previous.current&&blankBack){setSelectedUrl(blankBack.url);setZoomed(false)}
    previous.current=!!personalSelected
  },[personalSelected,personalBack?.url,blankBack?.url])
  const photo = photos.find(image => image.url === selectedUrl) ?? photos[0]

  useEffect(() => {
    const area = viewport.current
    if (!area || !zoomed) return
    const center = () => area.scrollTo({
      left: (area.scrollWidth - area.clientWidth) / 2,
      top: (area.scrollHeight - area.clientHeight) / 2,
      behavior: 'instant'
    })
    center()
    const observer = new ResizeObserver(center)
    observer.observe(area)
    return () => observer.disconnect()
  }, [zoomed, selectedUrl, loaded])

  if (!photo) return <div className="mk-detail-art" />
  return (
    <section className="mk-product-gallery" aria-label="Product photos">
      <div ref={viewport} className={zoomed ? 'mk-photo is-zoomed' : 'mk-photo'}
        tabIndex={zoomed ? 0 : undefined} aria-label={zoomed ? 'Zoomed product image. Scroll to pan.' : undefined}>
        {failed === photo.url ? <span role="status">Preview unavailable for this selection.</span> : <>
          {photo.replacesFront && loaded !== photo.url && <span role="status">Loading preview…</span>}
          <img key={photo.url} src={photo.url} alt={photo.altText || title + ' · ' + photoLabel(photo, photos.indexOf(photo))}
            style={photo.replacesFront ? { background: '#fff', opacity: loaded === photo.url ? 1 : 0 } : undefined}
            onLoad={() => {setLoaded(photo.url);if(photo.url===personalBack?.url)onPersonalLoad?.(photo.url)}} onError={() => setFailed(photo.url)} />
        </>}
      </div>
      <div className="mk-photo-tools">
        {photos.length > 1 && <div className="mk-photo-options" role="group" aria-label="Choose product photo">
          {photos.map((image, index) => (
            <button key={image.url} type="button" aria-pressed={image.url === photo.url}
              onClick={() => { setSelectedUrl(image.url); setZoomed(false) }}>
              {image.url===personalBack?.url?"My back +$5":image.url===blankBack?.url?"Back":photoLabel(image, index)}
            </button>
          ))}
        </div>}
        <button type="button" aria-pressed={zoomed} disabled={failed===photo.url || (photo.replacesFront && loaded!==photo.url)} onClick={() => setZoomed(!zoomed)}>
          {zoomed ? 'Zoom out' : 'Zoom in'}
        </button>
      </div>
      {photo.url===personalBack?.url&&failed!==photo.url&&<small className="mk-preview-note">Personalized preview · Upper back · +$5 per garment</small>}
    </section>
  )
}
