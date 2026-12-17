import Signing from './Signing'

export const metadata = {
  title: 'Storefront agreement | MACAC • The Collection',
  description: 'Review and sign the MACAC fundraising partnership agreement with Detroit Decal & Apparel, LLC.',
  robots: { index: false, follow: false, noarchive: true },
  referrer: 'no-referrer' as const,
}

export default function AgreementPage() {
  return <Signing />
}
