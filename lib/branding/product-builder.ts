export const EMMETT_SLUG = 'emmett-township-dept-of-public-safety'
export const EMMETT_NAME = 'Emmett Township Dept. of Public Safety'

export function productBuilderBrand(slug: string) {
  if (slug === 'macac') {
    return { name: 'MACAC', slug, skuPrefix: 'MACAC', storefront: '/stores/macac' }
  }
  if (slug === EMMETT_SLUG) {
    return { name: 'Emmett Township DPS', slug: 'emmett-dps', skuPrefix: 'EMMETT-DPS', storefront: '/fundraisers/' + EMMETT_SLUG }
  }
  if (slug === 'play-manakoa') {
    return { name: 'Play Manakoa', slug, skuPrefix: 'MANAKOA', storefront: '/stores/play-manakoa' }
  }
  return null
}
