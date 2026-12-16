import Image from 'next/image'
import { MANAKOA_DESIGNER_NAME } from '@/lib/branding/manakoa-designer'

export default function DesignerPromo({ slug, label = 'Start designing', preview }: { slug: string; label?: string; preview?: boolean }) {
  return (
    <section className="mk-designer-promo" aria-labelledby="mk-designer-title">
      <div className="mk-designer-copy">
        <p className="mk-designer-label">CUSTOM TEAM GEAR</p>
        <h1 id="mk-designer-title">
          <Image className="mk-designer-logo" src="/brand/manakoa/my-manakoa-fit.webp"
            width={840} height={287} sizes="(max-width: 740px) 80vw, 420px" alt={MANAKOA_DESIGNER_NAME} />
        </h1>
        <p className="mk-designer-description">Design apparel, stickers and car magnets with official Manakoa artwork.</p>
        <a className="mk-designer-action" href={preview ? undefined : '/customize/' + slug}>
          {label}
        </a>
        <small>Pay at checkout · Club approval before production</small>
      </div>
      <div className="mk-designer-art">
        <Image className="mk-designer-devices" src="/brand/manakoa/my-manakoa-fit-devices.webp"
          width={1280} height={771} sizes="(max-width: 740px) 90vw, (max-width: 1240px) 52vw, 640px"
          alt="MyManakoaFit on a desktop monitor and iPhone, customizing a blue Manakoa Volleyball hoodie" />
      </div>
    </section>
  )
}
