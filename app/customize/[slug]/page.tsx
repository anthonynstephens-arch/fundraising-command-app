import './designer.css'
import {notFound} from 'next/navigation'
import {designStore,graphicsFor} from '@/lib/customer-design/store'
import Designer from './Designer'
export const dynamic='force-dynamic'
export default async function Page({params}:{params:Promise<{slug:string}>}){
  const {slug}=await params
  const store=await designStore(slug)
  if(!store)notFound()
  return <main className="custom-apparel"><h1>{store.name} Apparel Designer</h1><Designer slug={slug} graphics={await graphicsFor(store.organization_id)}/></main>
}
