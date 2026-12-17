// A stable Shopify customer ID and verified company email identify Kyle even
// when shipping to another person or when the order has no campaign products.
export function isManakoaCompanyBuyer(payload:any):boolean {
  const customerId=String(payload?.customer?.id||'').split('/').pop()
  const emails=[payload?.email,payload?.customer?.email,payload?.customer?.defaultEmailAddress?.emailAddress]
  return customerId==='10558046896421'||emails.some(email=>String(email||'').trim().toLowerCase()==='kyle@manakoavbc.com')
}
