import {storeFeaturedProducts} from '@/lib/portal/featured-products'
import {createAdminClient} from '@/lib/supabase/admin'
import './designer.css'
import {notFound} from 'next/navigation'
import {designStore,graphicsFor,garments} from '@/lib/customer-design/store'
import { isManakoaDesigner, MANAKOA_DESIGNER_NAME } from '@/lib/branding/manakoa-designer'
import Designer from './Designer'
export const dynamic='force-dynamic'
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return isManakoaDesigner((await params).slug) ? { title: MANAKOA_DESIGNER_NAME } : {}
}
export default async function Page({params}:{params:Promise<{slug:string}>}){
  const {slug}=await params
  const store=await designStore(slug)
  if(!store)notFound()
  const [graphics,catalog,featured]=await Promise.all([graphicsFor(store.organization_id),garments(null).catch(()=>({products:[]})),storeFeaturedProducts(createAdminClient(),store.organization_id).catch(()=>[])])
  const initialProduct=catalog.products[0]?.id

  return <Designer key={slug+':'+store.approvedArtworkOnly} approvedArtworkOnly={store.approvedArtworkOnly} featuredProductIds={featured.map((p:{product_id:string})=>p.product_id)} slug={slug} storeName={store.name} graphics={graphics} initialProduct={initialProduct||''}/>
}
