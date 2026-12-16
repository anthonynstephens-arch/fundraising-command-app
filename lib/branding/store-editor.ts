// This identifies store templates, not permissions. The studio also checks the
// signed-in administrator and the exact organization and campaign IDs.
export function storeEditorName(orgSlug?: string | null, campaignSlug?: string | null) {
  if (orgSlug === 'macac' && campaignSlug === 'macac') return 'MACAC'
  if (orgSlug === 'play-manakoa') {
    if (campaignSlug === 'manakoa-volleyball') return 'Volleyball'
    if (campaignSlug === 'manakoa-flag-football') return 'Flag Football'
  }
  return null
}
