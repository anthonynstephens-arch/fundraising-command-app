'use client'

import Image from 'next/image'
import { useState } from 'react'
import { MANAKOA_DESIGNER_NAME } from '@/lib/branding/manakoa-designer'

export default function DesignerPromo({ slug }: { slug: string }) {
  const [paused, setPaused] = useState(false)

  return (
    <section className="mk-designer-promo" aria-labelledby="mk-designer-title">
      <div className="mk-designer-copy">
        <p className="mk-designer-label">CUSTOM TEAM APPAREL</p>
        <h1 id="mk-designer-title">{MANAKOA_DESIGNER_NAME}</h1>
        <p className="mk-designer-description">Pick your gear and make it yours with official Manakoa artwork.</p>
        <a className="mk-designer-action" href={'/customize/' + slug}>
          Start designing <span aria-hidden="true">↗</span>
        </a>
        <small>Pay at checkout · Club approval before production</small>
      </div>
      <div className="mk-designer-art" data-paused={paused}>
        <div className="mk-designer-current" aria-hidden="true" />
        <Image className="mk-designer-shark" src="/brand/manakoa/shark-mascot.webp" width={1337} height={1176}
          sizes="(max-width: 740px) 58vw, 340px" alt="" />
        <button type="button" className="mk-designer-motion" onClick={() => setPaused(!paused)}>
          {paused ? 'Play animation' : 'Pause animation'}
        </button>
      </div>
    </section>
  )
}
