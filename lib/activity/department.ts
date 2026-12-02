import {stationNavigation} from '@/lib/portal/context'

const departmentPages: Record<string,string> = {
  '/portal': 'Overview',
  '/portal/sales': 'Sales',
  '/portal/orders': 'Orders',
  '/portal/products': 'Products',
  '/portal/progress': 'Campaign Progress',
  '/portal/payouts': 'Payouts',
  '/portal/reports': 'Reports',
  '/portal/marketing': 'Marketing Tools',
  '/portal/contacts': 'Agency Contacts',
  '/portal/notifications': 'Notifications',
  '/portal/help': 'Help',
  '/portal/settings': 'Settings',
  '/portal/proofs': 'Proofs',
  '/portal/members': 'Members & Access',
  '/portal/product-builder': 'Product Builder',
}

export function departmentActivityPages(organizationId: string) {
  return {...departmentPages, ...Object.fromEntries(stationNavigation(organizationId).map(([label,path])=>[path,label]))}
}

export function departmentActivityOrganization(path: string, requested: unknown) {
  const stationId = /^\/station\/([a-f0-9-]{36})(?:\/|$)/i.exec(path)?.[1]
  const id = stationId || requested
  if(typeof id!=='string'||!(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)))return null
  return Object.hasOwn(departmentActivityPages(id),path)?id:null
}
