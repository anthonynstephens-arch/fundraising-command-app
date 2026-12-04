import './designer.css'
import {notFound} from 'next/navigation'
import {designStore,graphicsFor,garments} from '@/lib/customer-design/store'
import Designer from './Designer'
export const dynamic='force-dynamic'
export default async function Page({params}:{params:Promise<{slug:string}>}){
  const {slug}=await params
  const store=await designStore(slug)
  if(!store)notFound()
  const [graphics,catalog]=await Promise.all([graphicsFor(store.organization_id),garments(null)])
  const initialProduct=catalog.products[0]?.id
  if(!initialProduct)notFound()
  return <Designer slug={slug} storeName={store.name} graphics={graphics} initialProduct={initialProduct}/>
}
