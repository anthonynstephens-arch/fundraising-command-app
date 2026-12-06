'use client'

import { useEffect, useRef, useState } from 'react'
import type { StoreImage } from '@/lib/public/storefront'

function photoLabel(image: StoreImage, index: number) {
  const filename = image.url.split(/[?#]/)[0].split('/').at(-1) ?? ''
  const view = (image.altText ?? '').match(/(?:^|[—–-]\s*)(front|back|left sleeve|right sleeve)(?: view)?$/i)?.[1]
    ?? filename.match(/(?:^|[-_])(front|back)(?:[-_.]|$)/i)?.[1]
  return view ? view[0].toUpperCase() + view.slice(1).toLowerCase() : `Photo ${index + 1}`
}

export default function ProductGallery({ title, images, variantImage }: {
  title: string
  images: StoreImage[]
  variantImage?: StoreImage | null
}) {
  const photos = Array.from(new Map([...images, ...(variantImage ? [variantImage] : [])].filter(image => image.url)
    .map(image => [image.url, image] as const)).values())
  const [selectedUrl, setSelectedUrl] = useState(variantImage?.url)
  const [zoomed, setZoomed] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  const photo = photos.find(image => image.url === selectedUrl) ?? photos[0]

  useEffect(() => {
    const area = viewport.current
    if (area && zoomed) {
      area.scrollLeft = (area.scrollWidth - area.clientWidth) / 2
      area.scrollTop = (area.scrollHeight - area.clientHeight) / 2
    }
  }, [zoomed, selectedUrl])

  if (!photo) return <div className="mk-detail-art" />
  return (
    <section className="mk-product-gallery" aria-label="Product photos">
      <div ref={viewport} className={zoomed ? 'mk-photo is-zoomed' : 'mk-photo'}
        tabIndex={zoomed ? 0 : undefined} aria-label={zoomed ? 'Zoomed product image. Scroll to pan.' : undefined}>
        <img src={photo.url} alt={photo.altText || title + ' · ' + photoLabel(photo, photos.indexOf(photo))} />
      </div>
      <div className="mk-photo-tools">
        {photos.length > 1 && <div className="mk-photo-options" role="group" aria-label="Choose product photo">
          {photos.map((image, index) => (
            <button key={image.url} type="button" aria-pressed={image.url === photo.url}
              onClick={() => { setSelectedUrl(image.url); setZoomed(false) }}>
              {photoLabel(image, index)}
            </button>
          ))}
        </div>}
        <button type="button" aria-pressed={zoomed} onClick={() => setZoomed(!zoomed)}>
          {zoomed ? 'Zoom out' : 'Zoom in'}
        </button>
      </div>
    </section>
  )
}
