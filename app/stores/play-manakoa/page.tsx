import {campaignStoreLock} from '@/lib/public/store-password'
import StorePasswordGate from '@/components/storefront/StorePasswordGate'
import {publicStyle} from '@/lib/store-style/server'
import StoreFonts from '@/components/store-style/StoreFonts'
import {ManakoaStorefront} from '@/components/storefront/ManakoaStorefront'
import { getCampaignStorefront } from '@/lib/public/storefront'
import './store.css'
import './styled.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Play Manakoa | Team Spirit Store', description: 'Shop official Play Manakoa spirit wear for volleyball and flag football athletes, families, and fans.' }

export default async function Page() {
  const lock=(await campaignStoreLock('manakoa-volleyball'))||(await campaignStoreLock('manakoa-flag-football'));if(lock)return <StorePasswordGate {...lock}/>
  const [appearance, volleyball, football] = await Promise.all([
    publicStyle('home'),
    getCampaignStorefront('manakoa-volleyball').catch(() => null),
    getCampaignStorefront('manakoa-flag-football').catch(() => null),
  ])
  const clubs={volleyball:!!volleyball?.products.length,'flag-football':!!football?.products.length}
  return <><StoreFonts/><ManakoaStorefront page="home" clubs={clubs} {...appearance}/></>
}
