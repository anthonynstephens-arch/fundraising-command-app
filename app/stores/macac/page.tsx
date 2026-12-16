import StoreFonts from '@/components/store-style/StoreFonts'
import {publicMacacStyle} from '@/lib/store-style/server'
import {designStore,graphicsFor} from '@/lib/customer-design/store'
import {campaignStoreLock} from '@/lib/public/store-password'
import StorePasswordGate from '@/components/storefront/StorePasswordGate'
import { MacacStorefront } from '@/components/storefront/MacacStorefront'
import { getCampaignStorefront } from '@/lib/public/storefront'
import './store.css'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'MACAC | The Collection',
  description: 'Apparel and everyday essentials for the Michigan Association for College Admission Counseling community.',
}

export default async function Page() {
  const lock=await campaignStoreLock('macac');if(lock)return <StorePasswordGate {...lock}/>
  // The collection remains browsable before the agency's catalog is activated.
  // Only real campaign variants can enter the existing validated checkout.
  const appearance = publicMacacStyle()
  let campaign = null
  let showDesigner = false
  try {
    campaign = await getCampaignStorefront('macac')
    if(campaign?.status==='active'&&campaign.organization?.slug==='macac'){
      const store=await designStore('macac')
      if(store&&store.id===campaign.id&&store.organization_id===campaign.organization_id){
        showDesigner=(await graphicsFor(store.organization_id)).length>0
      }
    }
  } catch (error) { console.error('Unable to load MACAC catalog or designer', error) }
  const {style,images}=await appearance
  return <><StoreFonts/><MacacStorefront campaign={campaign as any} style={style} images={images} showDesigner={showDesigner}/></>
}
